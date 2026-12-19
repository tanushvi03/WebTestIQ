const express = require('express');
const router  = express.Router();
const { listResults } = require('../store');

/**
 * GET /api/history
 * Returns summary of all past sessions (same data as /api/reports but
 * with extra fields the History page needs).
 */
router.get('/', async (req, res, next) => {
  let list;
  try { list = await listResults(req.user.id); } catch (e) { return next(e); }
  const all = list.map((r) => ({
    sessionId:      r.sessionId,
    url:            r.url,
    status:         r.status,
    createdAt:      r.createdAt,
    passed:         r.summary?.passed  ?? 0,
    failed:         r.summary?.failed  ?? 0,
    score:          r.summary?.score   ?? null,
    grade:          r.summary?.grade   ?? null,
    a11yViolations: r.accessibility?.violations?.length ?? 0,
  }));
  return res.json(all);
});

module.exports = router;
