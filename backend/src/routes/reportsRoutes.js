const express = require('express');
const router  = express.Router();
const { listResults, loadResult } = require('../utils/storage');
const { buildHtml, buildPdf } = require('../services/reportExporter');

const SESSION_ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

/**
 * GET /api/reports
 * Returns summary list of all saved reports.
 */
router.get('/', (_req, res) => {
  const reports = listResults();
  return res.json(reports);
});

/**
 * GET /api/reports/:sessionId
 * Returns full report for one session.
 */
router.get('/:sessionId', (req, res) => {
  const data = loadResult(req.params.sessionId);
  if (!data) return res.status(404).json({ error: 'Report not found' });
  return res.json(data);
});

/**
 * GET /api/reports/:sessionId/export?format=html|pdf
 * Downloads a standalone report (HTML with embedded screenshots, or PDF).
 */
router.get('/:sessionId/export', async (req, res, next) => {
  const { sessionId } = req.params;
  if (!SESSION_ID_RE.test(sessionId)) return res.status(400).json({ error: 'Invalid session id' });
  const data = loadResult(sessionId);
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
