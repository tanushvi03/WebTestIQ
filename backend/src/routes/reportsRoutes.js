const express = require('express');
const router  = express.Router();
const { listResults, loadResult } = require('../store');
const { buildHtml, buildPdf } = require('../services/reportExporter');

const SESSION_ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

/**
 * GET /api/reports
 * Returns summary list of all saved reports.
 */
router.get('/', async (req, res, next) => {
  try { return res.json(await listResults(req.user.id)); } catch (e) { return next(e); }
});

/**
 * GET /api/reports/:sessionId
 * Returns full report for one session.
 */
router.get('/:sessionId', async (req, res, next) => {
  try {
    const data = await loadResult(req.params.sessionId, req.user.id);
    if (!data) return res.status(404).json({ error: 'Report not found' });
    return res.json(data);
  } catch (e) { return next(e); }
});

/**
 * GET /api/reports/:sessionId/export?format=html|pdf
 * Downloads a standalone report (HTML with embedded screenshots, or PDF).
 */
router.get('/:sessionId/export', async (req, res, next) => {
  const { sessionId } = req.params;
  if (!SESSION_ID_RE.test(sessionId)) return res.status(400).json({ error: 'Invalid session id' });
  const data = await loadResult(sessionId, req.user.id).catch(() => null);
  if (!data) return res.status(404).json({ error: 'Report not found' });

  const format = (req.query.format || 'html').toLowerCase();
  const host = (() => { try { return new URL(data.url).hostname.replace(/[^a-z0-9.-]/gi, ''); } catch { return 'site'; } })();
  const filename = `webtestiq-${host}-${sessionId.slice(0, 8)}`;

  try {
    if (format === 'pdf') {
      const pdf = await buildPdf(data);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
      return res.send(pdf);
    }
    if (format === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.html"`);
      return res.send(buildHtml(data));
    }
    return res.status(400).json({ error: 'format must be html or pdf' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
