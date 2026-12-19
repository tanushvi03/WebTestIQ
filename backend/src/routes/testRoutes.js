const express  = require('express');
const router   = express.Router();
const { startTest, getStatus, activeTests } = require('../services/testOrchestrator');
const validateUrl = require('../utils/validateUrl');
const { checkPublicTarget, rateLimit, MAX_CONCURRENT_TESTS, PUBLIC_MODE } = require('../utils/publicGuard');

/**
 * POST /api/test/start
 * Body: { url: string, options?: { runUi, runAccessibility, runApi } }
 */
router.post('/start', async (req, res) => {
  const { url, options = {} } = req.body;

  const check = validateUrl(url);
  if (!check.valid) {
    return res.status(400).json({ error: check.message });
  }

  // Public-demo safety limits (no-ops when PUBLIC_DEMO is not "true")
  const target = await checkPublicTarget(check.url);
  if (!target.ok) return res.status(400).json({ error: target.message });
  if (PUBLIC_MODE && activeTests() >= MAX_CONCURRENT_TESTS) {
    return res.status(429).json({ error: 'Another test is running on this demo server. Please try again in a minute.' });
  }
  const limit = rateLimit(req.ip);
  if (!limit.ok) return res.status(429).json({ error: limit.message });

  const result = startTest(check.url, options, req.user);
  return res.status(202).json(result);
});

/**
 * GET /api/test/status/:sessionId
 */
router.get('/status/:sessionId', (req, res) => {
  const status = getStatus(req.params.sessionId, req.user.id);
  if (!status) return res.status(404).json({ error: 'Session not found' });
  return res.json(status);
});

module.exports = router;
