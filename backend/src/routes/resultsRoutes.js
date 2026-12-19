const express = require('express');
const router  = express.Router();
const { loadResult } = require('../store');

/**
 * GET /api/results/:sessionId
 */
router.get('/:sessionId', async (req, res, next) => {
  try {
    const data = await loadResult(req.params.sessionId, req.user.id);
    if (!data) return res.status(404).json({ error: 'Result not found' });
    return res.json(data);
  } catch (e) { return next(e); }
});

module.exports = router;
