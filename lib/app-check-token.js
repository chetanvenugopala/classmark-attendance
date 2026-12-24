const crypto = require('node:crypto');

const PROJECT_NUMBER = process.env.FIREBASE_PROJECT_NUMBER || '10955156934';
const JWKS_URL = 'https://firebaseappcheck.googleapis.com/v1/jwks';
let cachedKeys = null;
let keysExpireAt = 0;
const keyObjects = new Map();

async function getPublicKeys() {
  if (cachedKeys && Date.now() < keysExpireAt) return cachedKeys;
  let response;
  try { response = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10000) }); }
  catch { throw Object.assign(new Error('Firebase App Check verification is temporarily unavailable.'), { code: 'APPCHECK_KEYS_UNAVAILABLE' }); }
  if (!response.ok) throw Object.assign(new Error('Firebase App Check verification is temporarily unavailable.'), { code: 'APPCHECK_KEYS_UNAVAILABLE' });
  const body = await response.json();
  if (!Array.isArray(body.keys)) throw Object.assign(new Error('Firebase App Check keys are invalid.'), { code: 'APPCHECK_KEYS_INVALID' });
  const maxAge = Number((response.headers.get('cache-control') || '').match(/max-age=(\d+)/i)?.[1] || 21600);
  cachedKeys = body.keys;
  keyObjects.clear();
  keysExpireAt = Date.now() + Math.max(60, maxAge - 30) * 1000;
  return cachedKeys;
}

async function verifyFirebaseAppCheckToken(token) {
  if (typeof token !== 'string' || token.length > 10000) throw new Error('Missing or invalid App Check token.');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid App Check token.');
  let header, claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch { throw new Error('Invalid App Check token.'); }
  if (header.alg !== 'RS256' || header.typ !== 'JWT' || typeof header.kid !== 'string') throw new Error('Invalid App Check token.');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== `https://firebaseappcheck.googleapis.com/${PROJECT_NUMBER}` || !audiences.includes(`projects/${PROJECT_NUMBER}`)) throw new Error('Invalid App Check token.');
  if (typeof claims.sub !== 'string' || !claims.sub || typeof claims.exp !== 'number' || claims.exp <= now) throw new Error('Expired or invalid App Check token.');
  const jwk = (await getPublicKeys()).find(key => key.kid === header.kid);
  if (!jwk) throw new Error('Invalid App Check token.');
  let publicKey = keyObjects.get(header.kid);
  if (!publicKey) {
    publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    keyObjects.set(header.kid, publicKey);
  }
  const valid = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, Buffer.from(parts[2], 'base64url'));
  if (!valid) throw new Error('Invalid App Check token.');
  return { appId: claims.sub };
}

async function checkAppCheckRequest(req) {
  const token = req.headers['x-firebase-appcheck'];
  try { return { valid: !!await verifyFirebaseAppCheckToken(token), tokenPresent: !!token }; }
  catch (error) { return { valid: false, tokenPresent: !!token, unavailable: error.code === 'APPCHECK_KEYS_UNAVAILABLE' }; }
}

module.exports = { verifyFirebaseAppCheckToken, checkAppCheckRequest };
