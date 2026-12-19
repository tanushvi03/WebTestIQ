/**
 * Persistence for users and test results.
 *
 *  - MONGODB_URI set  → MongoDB (production; survives restarts and redeploys)
 *  - otherwise        → JSON files under backend/ (local development and tests)
 *
 * Both back-ends expose the same async interface. Every result belongs to a
 * user (result.userId); reads are always scoped to the requesting user.
 *
 * Results written before accounts existed have no userId; they are treated
 * as belonging to the shared demo account.
 */
const logger = require('../utils/logger');
const { limitScreenshots } = require('./limitScreenshots');

const DEMO_EMAIL = 'demo@webtestiq.app';
const MAX_RESULTS_PER_USER = Number(process.env.MAX_RESULTS_PER_USER || 25);
const MAX_TOTAL_RESULTS    = Number(process.env.MAX_TOTAL_RESULTS || 150);

let backend = null;

async function init() {
  if (backend) return backend;
  backend = process.env.MONGODB_URI
    ? await require('./mongoStore').create(process.env.MONGODB_URI)
    : require('./fileStore').create();
  logger.info(`Storage: ${backend.kind}`);
  if (!process.env.MONGODB_URI && process.env.NODE_ENV === 'production') {
    logger.warn('MONGODB_URI not set: accounts and results are kept on local disk and are lost when the server restarts.');
  }
  await ensureDemoUser();
  return backend;
}

function db() {
  if (!backend) throw new Error('Store not initialised: call store.init() first');
  return backend;
}

// ── Users ────────────────────────────────────────────────────────────────────
let demoUserId = null;

async function ensureDemoUser() {
  let demo = await backend.findUserByEmail(DEMO_EMAIL);
  if (!demo) {
    // Nobody can sign in to the demo account with a password: it is only
    // reachable through POST /api/auth/demo.
    demo = await backend.createUser({ email: DEMO_EMAIL, name: 'Demo user', passwordHash: '!', demo: true });
  }
  demoUserId = demo.id;
}

const getDemoUserId   = () => demoUserId;
const findUserByEmail = (email) => db().findUserByEmail(email);
const findUserById    = (id) => db().findUserById(id);
const createUser      = (u) => db().createUser(u);

// ── Results ──────────────────────────────────────────────────────────────────
const ownerOf = (r) => r.userId || demoUserId;

async function saveResult(result) {
  if (!result.userId) throw new Error('saveResult: result.userId is required');
  const { result: slim, omitted } = limitScreenshots(result);
  if (omitted) logger.warn(`[${result.sessionId.slice(0, 8)}] ${omitted} screenshot(s) dropped to fit the size budget`);
  await db().saveResult(slim);
  await db().prune({ userId: result.userId, perUser: MAX_RESULTS_PER_USER, total: MAX_TOTAL_RESULTS })
    .catch((e) => logger.warn(`Pruning old results failed: ${e.message}`));
}

/** Full result, or null if it doesn't exist or belongs to someone else. */
async function loadResult(sessionId, userId) {
  const r = await db().loadResult(sessionId);
  if (!r || ownerOf(r) !== userId) return null;
  return r;
}

/** Summaries (no screenshots) of one user's results, newest first. */
const listResults = (userId) => db().listResults(userId, demoUserId);

/** Summary fields shared by both back-ends (keeps lists small). */
function summarise(data) {
  return {
    sessionId:     data.sessionId,
    url:           data.url,
    status:        data.status,
    createdAt:     data.createdAt,
    summary:       data.summary,
    accessibility: data.accessibility
      ? { violations: (data.accessibility.violations || []).map(({ id, impact, description }) => ({ id, impact, description })) }
      : null,
  };
}

module.exports = {
  init, DEMO_EMAIL, getDemoUserId,
  findUserByEmail, findUserById, createUser,
  saveResult, loadResult, listResults, summarise,
};
