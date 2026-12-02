const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifyFirebaseAppCheckToken } = require('../lib/app-check-token');

const projectNumber = '10955156934';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-app-check-key', alg: 'RS256', use: 'sig' };
global.fetch = async () => ({
  ok: true,
  headers: { get: () => 'public, max-age=3600' },
  json: async () => ({ keys: [jwk] }),
});

function tokenFor(claimOverrides = {}) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'RS256', typ: 'JWT', kid: jwk.kid });
  const claims = encode({
    iss: `https://firebaseappcheck.googleapis.com/${projectNumber}`,
    aud: [`projects/${projectNumber}`],
    sub: '1:10955156934:web:test-app',
    exp: Math.floor(Date.now() / 1000) + 300,
    ...claimOverrides,
  });
  const data = `${header}.${claims}`;
  return `${data}.${crypto.sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`;
}

test('accepts a correctly signed Firebase App Check token', async () => {
  assert.deepEqual(await verifyFirebaseAppCheckToken(tokenFor()), { appId: '1:10955156934:web:test-app' });
});

test('rejects wrong-project and expired App Check tokens', async () => {
  await assert.rejects(verifyFirebaseAppCheckToken(tokenFor({ aud: ['projects/other'] })), /Invalid App Check token/);
  await assert.rejects(verifyFirebaseAppCheckToken(tokenFor({ exp: 1 })), /Expired or invalid App Check token/);
});

test('rejects a token with a changed signature', async () => {
  const valid = tokenFor();
  const signatureOffset = valid.lastIndexOf('.') + 1;
  const changed = `${valid.slice(0, signatureOffset)}${valid[signatureOffset] === 'a' ? 'b' : 'a'}${valid.slice(signatureOffset + 1)}`;
  await assert.rejects(verifyFirebaseAppCheckToken(changed), /Invalid App Check token/);
});
