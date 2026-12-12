const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GEMINI_API_KEY = 'test-key';
const { generateGemini } = require('../lib/gemini-proxy');

const response = () => ({
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
});

test('allows a normal authenticated request without exposing the provider key', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => response();
  try {
    const result = await generateGemini({ parts: [{ text: 'hello' }] }, `normal-${Date.now()}`);
    assert.deepEqual(result, { text: '{"ok":true}' });
    assert.equal(JSON.stringify(result).includes('test-key'), false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('enforces the per-user request limit with Retry-After metadata', async () => {
  const originalFetch = global.fetch;
  const originalLimit = process.env.GEMINI_USER_REQUESTS_PER_WINDOW;
  process.env.GEMINI_USER_REQUESTS_PER_WINDOW = '1';
  global.fetch = async () => response();
  try {
    const user = `limited-${Date.now()}`;
    await generateGemini({ parts: [{ text: 'hello' }] }, user);
    await assert.rejects(
      () => generateGemini({ parts: [{ text: 'hello' }] }, user),
      error => error.status === 429 && error.retryAfter > 0,
    );
  } finally {
    global.fetch = originalFetch;
    if (originalLimit === undefined) delete process.env.GEMINI_USER_REQUESTS_PER_WINDOW;
    else process.env.GEMINI_USER_REQUESTS_PER_WINDOW = originalLimit;
  }
});

test('rejects oversized embedded images before calling Gemini', async () => {
  const originalFetch = global.fetch;
  let called = false;
  global.fetch = async () => { called = true; return response(); };
  try {
    await assert.rejects(
      () => generateGemini({ parts: [{ inline_data: { mime_type: 'image/png', data: 'A'.repeat(4 * 1024 * 1024) } }] }, `image-${Date.now()}`),
      error => error.status === 413,
    );
    assert.equal(called, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('ignores unapproved client model overrides in favor of server default', async () => {
  const originalFetch = global.fetch;
  let requestedUrl = '';
  global.fetch = async (url) => { requestedUrl = String(url); return response(); };
  try {
    await generateGemini({ parts: [{ text: 'hello' }], model: 'gemini-2.5-pro' }, `model-${Date.now()}`);
    assert.match(requestedUrl, /models\/gemini-3\.5-flash-lite:generateContent$/);
  } finally {
    global.fetch = originalFetch;
  }
});

test('enforces distributed quota via Upstash REST when configured', async () => {
  const originalFetch = global.fetch;
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const originalLimit = process.env.GEMINI_USER_REQUESTS_PER_WINDOW;
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  process.env.GEMINI_USER_REQUESTS_PER_WINDOW = '1';
  global.fetch = async (url) => {
    if (String(url).startsWith('https://redis.example.test/')) {
      return { ok: true, json: async () => [{ result: 2 }, { result: 1 }, { result: 1 }, { result: 1 }] };
    }
    return response();
  };
  try {
    await assert.rejects(
      () => generateGemini({ parts: [{ text: 'hello' }] }, `dist-${Date.now()}`),
      error => error.status === 429 && error.retryAfter > 0,
    );
  } finally {
    global.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = originalUrl;
    if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
    if (originalLimit === undefined) delete process.env.GEMINI_USER_REQUESTS_PER_WINDOW;
    else process.env.GEMINI_USER_REQUESTS_PER_WINDOW = originalLimit;
  }
});
