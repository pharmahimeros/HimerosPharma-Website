// Local development server — full site + working dashboard API on localhost.
// Runs the Vercel functions in api/ so the dashboard works locally.
//
// One-time: add these two lines to .env.local (values from your Vercel dashboard):
//   PRIVATE_BLOB_READ_WRITE_TOKEN=...   (private Blob store, see docs/FORMS_SETUP.md)
//   DASHBOARD_PASSWORD=...      (Settings → Environment Variables)
//
// Run:  node local-server.js   →  http://localhost:3000
//
// Submissions made locally go into the SAME store as production, so they
// appear on the live dashboard too.

const http = require('http');
const fs = require('fs');
const path = require('path');

// Load .env.local into process.env (no dependency needed)
const envFile = path.join(__dirname, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
};

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

// Runs the real Vercel functions from api/, giving them the same req/res helpers.
const API = {
  '/api/submit': require('./api/submit'),
  '/api/submissions': require('./api/submissions')
};

async function handleApi(req, res, url) {
  const handler = API[url.pathname];
  if (!handler) return false;
  let body = '';
  for await (const chunk of req) body += chunk;
  try { req.body = JSON.parse(body || '{}'); } catch { req.body = undefined; }
  req.query = Object.fromEntries(url.searchParams);
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  await handler(req, res);
  return true;
}

function serveStatic(res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  // .env.local holds live tokens: never serve dotfiles
  if (p.split(/[\\/]/).some((part) => part.startsWith('.'))) { res.writeHead(403); return res.end('Forbidden'); }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404 Not Found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  Promise.resolve(handleApi(req, res, url)).then((handled) => {
    if (!handled) serveStatic(res, url);
  }).catch((err) => json(res, 500, { ok: false, error: String(err) }));
});

server.listen(PORT, () => {
  const hasToken = !!process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
  const hasPass = !!process.env.DASHBOARD_PASSWORD;
  console.log(`Site:        http://localhost:${PORT}`);
  console.log(`Dashboard:   http://localhost:${PORT}/dashboard.html`);
  console.log(`Blob token:  ${hasToken ? 'found' : 'MISSING — add PRIVATE_BLOB_READ_WRITE_TOKEN to .env.local'}`);
  console.log(`Password:    ${hasPass ? 'found' : 'MISSING — add DASHBOARD_PASSWORD to .env.local'}`);
});
