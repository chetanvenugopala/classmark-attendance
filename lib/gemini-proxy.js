const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const WINDOW_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_USER_REQUEST_LIMIT = 10;
const DEFAULT_GLOBAL_REQUEST_LIMIT = 1000;
const userRequests = new Map();
const globalRequests = [];
let allowedModelsSource = null;
let allowedModelsCache = null;

function getAllowedModels(configuredModel) {
  const source = `${configuredModel}|${process.env.GEMINI_ALLOWED_MODELS || ''}`;
  if (source !== allowedModelsSource) {
    allowedModelsSource = source;
    allowedModelsCache = new Set(
      (process.env.GEMINI_ALLOWED_MODELS || `${configuredModel},gemini-3.5-flash-lite,gemini-2.5-flash-lite,gemini-2.5-flash`)
        .split(',').map(s => s.trim()).filter(Boolean),
    );
  }
  return allowedModelsCache;
}

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function providerFailure(status, data) {
  const message = typeof data?.error?.message === 'string'
    ? data.error.message.slice(0, 240)
    : `Gemini request failed (${status}).`;
  const keySpecific = status === 401 || data?.error?.details?.some(detail => detail.reason === 'API_KEY_INVALID') || (
    status === 403 && /api[\s_-]*key|credential|key.{0,30}(?:invalid|expired|restricted|blocked)|(?:invalid|expired|restricted|blocked).{0,30}key/i.test(message)
  );
  const transient = status === 408 || status === 429 || status >= 500;
  const error = fail(status, message);
  error.retryable = transient || keySpecific;
  return error;
}

function limitFromEnv(name, fallback) {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function prune(now) {
  while (globalRequests[0] <= now - DAY_MS) globalRequests.shift();
  for (const [uid, requests] of userRequests) {
    while (requests[0] <= now - WINDOW_MS) requests.shift();
    if (!requests.length) userRequests.delete(uid);
  }
}

async function consumeDistributedQuota(uid, userLimit, globalLimit) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;
  const now = Date.now();
  const userBucket = Math.floor(now / WINDOW_MS);
  const dayBucket = Math.floor(now / DAY_MS);
  const userKey = `cm:u:${uid}:${userBucket}`;
  const globalKey = `cm:g:${dayBucket}`;
  const response = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', userKey],
      ['EXPIRE', userKey, Math.ceil(WINDOW_MS / 1000) + 60, 'NX'],
      ['INCR', globalKey],
      ['EXPIRE', globalKey, Math.ceil(DAY_MS / 1000) + 60, 'NX'],
    ]),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return false;
  const results = await response.json();
  const userCount = Number(results?.[0]?.result || 0);
  const globalCount = Number(results?.[2]?.result || 0);
  if (userCount > userLimit) {
    const error = fail(429, 'Gemini request limit reached. Try again in a few minutes.');
    error.retryAfter = Math.max(1, Math.ceil(((userBucket + 1) * WINDOW_MS - now) / 1000));
    throw error;
  }
  if (globalCount > globalLimit) {
    const error = fail(429, 'Gemini service quota reached. Please try again tomorrow.');
    error.retryAfter = Math.max(1, Math.ceil(((dayBucket + 1) * DAY_MS - now) / 1000));
    throw error;
  }
  return true;
}

async function consumeQuota(uid) {
  const now = Date.now();
  const userLimit = limitFromEnv('GEMINI_USER_REQUESTS_PER_WINDOW', DEFAULT_USER_REQUEST_LIMIT);
  const globalLimit = limitFromEnv('GEMINI_GLOBAL_REQUESTS_PER_DAY', DEFAULT_GLOBAL_REQUEST_LIMIT);
  try {
    if (await consumeDistributedQuota(uid, userLimit, globalLimit)) return;
  } catch (error) {
    if (error.status === 429) throw error;
    // Fall back to in-memory limiting if the optional distributed store is unreachable.
  }
  prune(now);
  const requests = userRequests.get(uid) || [];
  if (requests.length >= userLimit) {
    const error = fail(429, 'Gemini request limit reached. Try again in a few minutes.');
    error.retryAfter = Math.max(1, Math.ceil((requests[0] + WINDOW_MS - now) / 1000));
    throw error;
  }
  if (globalRequests.length >= globalLimit) {
    const error = fail(429, 'Gemini service quota reached. Please try again tomorrow.');
    error.retryAfter = Math.max(1, Math.ceil((globalRequests[0] + DAY_MS - now) / 1000));
    throw error;
  }
  requests.push(now);
  userRequests.set(uid, requests);
  globalRequests.push(now);
}

function validateParts(parts) {
  if (parts.length > 12 || parts.some(part => !part || typeof part !== 'object')) {
    throw fail(400, 'Invalid Gemini request.');
  }
  for (const part of parts) {
    const image = part.inline_data || part.inlineData;
    if (!image) continue;
    if (typeof image !== 'object' || typeof image.data !== 'string' || !/^image\/(jpeg|png|webp|gif)$/i.test(image.mime_type || image.mimeType || '')) {
      throw fail(400, 'Invalid image content.');
    }
    const imageBytes = Math.floor(image.data.length * 3 / 4);
    if (imageBytes > MAX_IMAGE_BYTES) throw fail(413, 'The uploaded image is too large. Use a smaller screenshot.');
  }
}

async function generateGemini(input, userId) {
  const apiKeys = Array.from({ length: 5 }, (_, index) => process.env[`GEMINI_API_KEY_${index + 1}`]).filter(Boolean);
  if (!apiKeys.length && process.env.GEMINI_API_KEY) apiKeys.push(process.env.GEMINI_API_KEY);
  if (!apiKeys.length) throw fail(503, 'Gemini is not configured for this deployment.');
  if (!input || typeof input !== 'object' || !Array.isArray(input.parts) || !input.parts.length) {
    throw fail(400, 'Gemini request is missing content.');
  }
  if (Buffer.byteLength(JSON.stringify(input)) > MAX_REQUEST_BYTES) throw fail(413, 'The uploaded content is too large. Use a smaller screenshot.');
  if (typeof userId !== 'string' || !userId) throw fail(401, 'Sign in to use Gemini features.');
  validateParts(input.parts);
  await consumeQuota(userId);

  const configuredModel = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const allowedModels = getAllowedModels(configuredModel);
  const requestedModel = typeof input.model === 'string' && allowedModels.has(input.model.trim())
    ? input.model.trim() : configuredModel;
  const generationConfig = { temperature: 0 };
  if (input.schema && typeof input.schema === 'object') {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = input.schema;
  }

  let lastError;
  for (const apiKey of apiKeys) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(requestedModel)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ role: 'user', parts: input.parts }], generationConfig }),
        signal: AbortSignal.timeout(120000),
      });
      let data;
      try { data = await response.json(); }
      catch {
        const error = fail(502, 'Gemini returned an unreadable response.');
        error.retryable = true;
        throw error;
      }
      if (!response.ok) throw providerFailure(response.status, data);
      const output = data.candidates?.[0]?.content?.parts;
      const text = Array.isArray(output) ? output.map(part => part.text || '').join('') : '';
      if (!text) throw fail(502, 'Gemini returned no text. Try again.');
      return { text };
    } catch (error) {
      if (error.retryable === false) throw fail(error.status || 502, error.message);
      if (!error.status) {
        error.retryable = error.name === 'TypeError' || error.name === 'AbortError' ||
          error.name === 'TimeoutError' || ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'].includes(error.code);
      }
      lastError = error;
      if (!error.retryable) throw fail(error.status || 502, error.message);
    }
  }
  if (lastError?.status === 429) throw fail(429, 'Gemini is temporarily rate-limited. Please try again later.');
  if (lastError?.status === 401 || lastError?.status === 403) {
    throw fail(503, 'Gemini rejected the configured server API keys. Update the server key configuration and try again.');
  }
  throw fail(502, 'Gemini is temporarily unavailable. Please try again later.');
}

module.exports = { generateGemini };
