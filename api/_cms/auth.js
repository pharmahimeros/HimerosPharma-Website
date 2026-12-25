// Admin login. One shared password (ADMIN_PASSWORD) and a signed cookie.
// Changing the password signs everyone out.

const crypto = require('crypto');

const COOKIE = 'hm_admin';
const HOURS = 8;
const MIN_LENGTH = 12; // on the live website; any length works with local-server.js
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

const failures = new Map(); // per running instance; see docs/ADMIN_PANEL.md for the Vercel rate limit
let cachedKey = {};

const password = () => process.env.ADMIN_PASSWORD || '';
const isLocal = () => Boolean(process.env.CMS_LOCAL_DIR) && !process.env.VERCEL;
const configured = () => password().length >= (isLocal() ? 1 : MIN_LENGTH);

function signingKey() {
  if (cachedKey.for !== password()) cachedKey = { for: password(), key: crypto.scryptSync(password(), 'himeros-admin-session', 32) };
  return cachedKey.key;
}
const sign = (value) => crypto.createHmac('sha256', signingKey()).update(value).digest('base64url');
const equal = (a, b) => {
  const hash = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
};

const clientIp = (req) => String((process.env.VERCEL && req.headers['x-real-ip']) || (req.socket && req.socket.remoteAddress) || 'unknown');
const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${seconds}${process.env.VERCEL ? '; Secure' : ''}`;

function isSignedIn(req) {
  if (!configured()) return false;
  const found = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  const [expires, signature] = found ? found.slice(COOKIE.length + 1).split('.') : [];
  return Boolean(signature) && equal(signature, sign(expires)) && Number(expires) > Date.now();
}

// Returns { status, error } or { cookie }.
function signIn(req, attempt) {
  if (!configured()) return { status: 501, error: `The admin password is not set up yet. Add ADMIN_PASSWORD${isLocal() ? ' to .env.local' : ` (at least ${MIN_LENGTH} characters)`}. See docs/ADMIN_PANEL.md.` };
  const ip = clientIp(req);
  const now = Date.now();
  for (const [key, f] of failures) if (f.until < now) failures.delete(key);
  const record = failures.get(ip) || { count: 0, until: 0 };
  if (record.count >= MAX_FAILURES) return { status: 429, error: 'Too many wrong passwords. Try again in 15 minutes.' };
  if (typeof attempt !== 'string' || !equal(attempt, password())) {
    failures.set(ip, { count: record.count + 1, until: now + LOCK_MS });
    return { status: 401, error: 'Wrong password.' };
  }
  failures.delete(ip);
  const expires = String(now + HOURS * 3600 * 1000);
  return { cookie: cookie(`${expires}.${sign(expires)}`, HOURS * 3600) };
}

const signOutCookie = () => cookie('', 0);

module.exports = { isSignedIn, signIn, signOutCookie };
