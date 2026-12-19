/**
 * Email + password accounts with JWT sessions.
 *
 *  - Passwords are hashed with bcrypt (cost 10); plain text is never stored or logged.
 *  - Tokens are HS256 JWTs signed with JWT_SECRET, valid for 7 days, sent as
 *    "Authorization: Bearer <token>".
 *  - requireAuth puts { id, email, name, demo } on req.user.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const logger = require('../utils/logger');

const TOKEN_TTL = '7d';
const BCRYPT_COST = 10;

let secret = process.env.JWT_SECRET;
if (!secret) {
  // A random per-process secret is still secure, but every sign-in ends when
  // the server restarts. Set JWT_SECRET (render.yaml generates one) to avoid that.
  secret = crypto.randomBytes(32).toString('hex');
  logger.warn('JWT_SECRET not set: using a temporary secret; users will be signed out on every restart.');
}

// ── Validation ───────────────────────────────────────────────────────────────
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

function normaliseEmail(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function validateSignup({ name, email, password }) {
  const errors = {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = normaliseEmail(email);
  if (!cleanName) errors.name = 'Name is required.';
  else if (cleanName.length > 60) errors.name = 'Name must be 60 characters or fewer.';
  if (!cleanEmail) errors.email = 'Email is required.';
  else if (cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail)) errors.email = 'Enter a valid email address.';
  if (typeof password !== 'string' || !password) errors.password = 'Password is required.';
  else if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (password.length > 128) errors.password = 'Password must be 128 characters or fewer.';
  return { errors, name: cleanName, email: cleanEmail };
}

// ── Passwords ────────────────────────────────────────────────────────────────
const hashPassword = (pw) => bcrypt.hash(pw, BCRYPT_COST);
// Compared even when the account doesn't exist, so response time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);
async function checkPassword(pw, hash) {
  const usable = typeof hash === 'string' && hash.startsWith('$2');
  const ok = await bcrypt.compare(typeof pw === 'string' ? pw : '', usable ? hash : DUMMY_HASH);
  return usable && ok;
}

// ── Tokens ───────────────────────────────────────────────────────────────────
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, demo: !!u.demo });

function issueToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name, demo: !!user.demo }, secret,
    { expiresIn: TOKEN_TTL, algorithm: 'HS256' });
}

function requireAuth(req, res, next) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ error: 'Please sign in.' });
  try {
    const p = jwt.verify(m[1], secret, { algorithms: ['HS256'] });
    req.user = { id: p.sub, email: p.email, name: p.name, demo: !!p.demo };
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

// ── Rate limiting (sign-up / sign-in) ────────────────────────────────────────
// Strict on the public server; generous locally so the self-test suites can run.
const PUBLIC = process.env.PUBLIC_DEMO === 'true';
function limiter({ max, windowMs, message }) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return { ok: false, message };
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 10_000) hits.clear(); // bound memory
    return { ok: true };
  };
}
const signupLimit = limiter({
  max: Number(process.env.SIGNUP_LIMIT_PER_HOUR || (PUBLIC ? 5 : 500)), windowMs: 3_600_000,
  message: 'Too many accounts created from this network. Try again in an hour.',
});
const loginLimit = limiter({
  max: Number(process.env.LOGIN_LIMIT_PER_15MIN || (PUBLIC ? 10 : 1000)), windowMs: 15 * 60_000,
  message: 'Too many sign-in attempts. Wait 15 minutes and try again.',
});

module.exports = {
  validateSignup, normaliseEmail, hashPassword, checkPassword,
  issueToken, requireAuth, publicUser, signupLimit, loginLimit,
};
