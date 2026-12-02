const { verifyFirebaseIdToken } = require('../../lib/firebase-token');
const { checkAppCheckRequest } = require('../../lib/app-check-token');
const { generateGemini } = require('../../lib/gemini-proxy');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: 'Sign in to use Gemini features.' });
  let user;
  try { user = await verifyFirebaseIdToken(match[1]); }
  catch (error) {
    if (error.code === 'CERTS_UNAVAILABLE') return res.status(503).json({ error: error.message });
    return res.status(401).json({ error: 'Your sign-in expired. Sign in again and retry.' });
  }

  const appCheck = await checkAppCheckRequest(req);
  if (!appCheck.valid) {
    if (appCheck.unavailable && process.env.APPCHECK_ENFORCE === 'true') return res.status(503).json({ error: 'App Check verification is temporarily unavailable.' });
    if (process.env.APPCHECK_ENFORCE === 'true') return res.status(401).json({ error: 'This request did not pass app verification. Update or reopen Classmark and try again.' });
    console.warn(`[App Check observe] ${appCheck.tokenPresent ? 'invalid' : 'missing'} token on Gemini request`);
  }

  let input;
  try { input = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: 'Invalid JSON request.' }); }
  try { return res.status(200).json(await generateGemini(input, user.uid)); }
  catch (error) {
    if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
    return res.status(error.status || 500).json({ error: error.message || 'Gemini request failed.' });
  }
};
