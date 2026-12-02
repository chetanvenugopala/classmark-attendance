const test = require('node:test');
const assert = require('node:assert/strict');

const appCheckPath = require.resolve('../lib/app-check-token');
const idTokenPath = require.resolve('../lib/firebase-token');
const geminiPath = require.resolve('../lib/gemini-proxy');
const handlerPath = require.resolve('../api/gemini/generate');

function loadHandler(appCheckResult) {
  require.cache[appCheckPath] = { id: appCheckPath, filename: appCheckPath, loaded: true, exports: { checkAppCheckRequest: async () => appCheckResult } };
  require.cache[idTokenPath] = { id: idTokenPath, filename: idTokenPath, loaded: true, exports: { verifyFirebaseIdToken: async () => ({ uid: 'test-user' }) } };
  require.cache[geminiPath] = { id: geminiPath, filename: geminiPath, loaded: true, exports: { generateGemini: async () => ({ text: 'ok' }) } };
  delete require.cache[handlerPath];
  return require(handlerPath);
}

function responseRecorder() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    setHeader() {},
    json(body) { this.body = body; return this; },
  };
}

test('allows authenticated Gemini requests with valid App Check when enforcement is on', async () => {
  const old = process.env.APPCHECK_ENFORCE;
  process.env.APPCHECK_ENFORCE = 'true';
  try {
    const res = responseRecorder();
    await loadHandler({ valid: true, tokenPresent: true })({ method: 'POST', headers: { authorization: 'Bearer id-token' }, body: {} }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { text: 'ok' });
  } finally {
    if (old === undefined) delete process.env.APPCHECK_ENFORCE; else process.env.APPCHECK_ENFORCE = old;
  }
});

test('rejects Gemini requests with missing or invalid App Check when enforcement is on', async () => {
  const old = process.env.APPCHECK_ENFORCE;
  process.env.APPCHECK_ENFORCE = 'true';
  try {
    for (const result of [{ valid: false, tokenPresent: false }, { valid: false, tokenPresent: true }]) {
      const res = responseRecorder();
      await loadHandler(result)({ method: 'POST', headers: { authorization: 'Bearer id-token' }, body: {} }, res);
      assert.equal(res.statusCode, 401);
      assert.match(res.body.error, /app verification/);
    }
  } finally {
    if (old === undefined) delete process.env.APPCHECK_ENFORCE; else process.env.APPCHECK_ENFORCE = old;
  }
});
