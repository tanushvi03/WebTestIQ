const express = require('express');
const router  = express.Router();
const store   = require('../store');
const logger  = require('../utils/logger');
const {
  validateSignup, normaliseEmail, hashPassword, checkPassword,
  issueToken, requireAuth, publicUser, signupLimit, loginLimit,
} = require('../auth');

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

/**
 * POST /api/auth/signup  { name, email, password } → 201 { token, user }
 */
router.post('/signup', wrap(async (req, res) => {
  const { errors, name, email } = validateSignup(req.body || {});
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });

  const limit = signupLimit(req.ip);
  if (!limit.ok) return res.status(429).json({ error: limit.message });

  if (email === store.DEMO_EMAIL) return res.status(409).json({ error: 'An account with this email already exists.', fields: { email: 'An account with this email already exists.' } });
  try {
    const user = await store.createUser({ email, name, passwordHash: await hashPassword(req.body.password) });
    logger.info(`New account ${user.id}`);
    return res.status(201).json({ token: issueToken(user), user: publicUser(user) });
  } catch (e) {
    if (e.code === 'DUPLICATE_EMAIL') {
      return res.status(409).json({ error: 'An account with this email already exists.', fields: { email: 'An account with this email already exists. Sign in instead.' } });
    }
    throw e;
  }
}));

/**
 * POST /api/auth/login  { email, password } → 200 { token, user }
 */
router.post('/login', wrap(async (req, res) => {
  const email = normaliseEmail(req.body?.email);
  const password = req.body?.password;
  if (!email || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const limit = loginLimit(req.ip);
  if (!limit.ok) return res.status(429).json({ error: limit.message });

  const user = await store.findUserByEmail(email);
  const ok = await checkPassword(password, user?.passwordHash);
  if (!user || !ok) return res.status(401).json({ error: 'Incorrect email or password.' });
  return res.json({ token: issueToken(user), user: publicUser(user) });
}));

/**
 * POST /api/auth/demo → 200 { token, user } for the shared demo account
 */
router.post('/demo', wrap(async (_req, res) => {
  const demo = await store.findUserById(store.getDemoUserId());
  if (!demo) return res.status(503).json({ error: 'Demo account unavailable.' });
  return res.json({ token: issueToken(demo), user: publicUser(demo) });
}));

/**
 * GET /api/auth/me → the signed-in user (also confirms the token is still valid)
 */
router.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await store.findUserById(req.user.id);
  if (!user) return res.status(401).json({ error: 'Account not found. Please sign in again.' });
  return res.json({ user: publicUser(user) });
}));

module.exports = router;
