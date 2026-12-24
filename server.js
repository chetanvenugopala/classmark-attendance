const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const WEB_ROOT = path.join(ROOT, 'www');
const PORT = Number(process.env.PORT || 8000);
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_BODY = 8 * 1024 * 1024;
const CSP_POLICY = require('./scripts/csp-policy.json');
const ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const WEB_ROOT_PREFIX = `${WEB_ROOT}${path.sep}`;
const INDEX_FILE = path.join(WEB_ROOT, 'index.html');

function loadEnvFile() {
  const filename = path.join(ROOT, '.env');
  if (!fs.existsSync(filename)) return;
  for (const raw of fs.readFileSync(filename, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, '').trim();
    }
    process.env[match[1]] = value;
  }
}

loadEnvFile();

const { verifyFirebaseIdToken } = require('./lib/firebase-token');
const { checkAppCheckRequest } = require('./lib/app-check-token');
const { generateGemini } = require('./lib/gemini-proxy');

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Request is too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Invalid JSON request'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

async function handleGenerate(req, res) {
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return sendJson(res, 401, { error: 'Sign in to use Gemini features.' });
  let user;
  try { user = await verifyFirebaseIdToken(match[1]); }
  catch (error) {
    if (error.code === 'CERTS_UNAVAILABLE') return sendJson(res, 503, { error: error.message });
    return sendJson(res, 401, { error: 'Your sign-in expired. Sign in again and retry.' });
  }

  const appCheck = await checkAppCheckRequest(req);
  if (!appCheck.valid) {
    if (appCheck.unavailable && process.env.APPCHECK_ENFORCE === 'true') return sendJson(res, 503, { error: 'App Check verification is temporarily unavailable.' });
    if (process.env.APPCHECK_ENFORCE === 'true') return sendJson(res, 401, { error: 'This request did not pass app verification. Update or reopen Classmark and try again.' });
    console.warn(`[App Check observe] ${appCheck.tokenPresent ? 'invalid' : 'missing'} token on Gemini request`);
  }

  let input;
  try { input = await readJson(req); }
  catch (err) { return sendJson(res, err.status || 400, { error: err.message || 'Could not read request' }); }
  try { return sendJson(res, 200, await generateGemini(input, user.uid)); }
  catch (error) {
    if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
    return sendJson(res, error.status || 500, { error: error.message || 'Gemini request failed.' });
  }
}

const server = http.createServer(async (req, res) => {
  const host = (req.headers.host || '').split(':')[0].toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) return sendJson(res, 403, { error: 'This development server only accepts local requests.' });

  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/gemini/status' && req.method === 'GET') {
    const configured = Array.from({ length: 5 }, (_, index) => process.env[`GEMINI_API_KEY_${index + 1}`]).some(Boolean) || Boolean(process.env.GEMINI_API_KEY);
    return sendJson(res, 200, { configured, model: process.env.GEMINI_MODEL || DEFAULT_MODEL });
  }
  if (url.pathname === '/api/gemini/generate' && req.method === 'POST') return handleGenerate(req, res);
  if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'API route not found.' });

  let requested;
  try { requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname); }
  catch { requested = '\0'; }
  if (requested.includes('\0')) { res.writeHead(400); return res.end('Bad request'); }
  const filename = path.resolve(WEB_ROOT, `.${requested}`);
  if (!filename.startsWith(WEB_ROOT_PREFIX) && filename !== INDEX_FILE) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.stat(filename, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      [CSP_POLICY.header]: CSP_POLICY.value,
    });
    fs.createReadStream(filename).pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Classmark running at http://localhost:${PORT}`);
  console.log(`Gemini key: ${process.env.GEMINI_API_KEY ? 'configured' : 'not configured (add it to .env)'}`);
});
