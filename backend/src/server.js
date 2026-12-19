require('dotenv').config();
const express      = require('express');
const cors         = require('cors');
const path         = require('path');
const logger       = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');

const testRoutes     = require('./routes/testRoutes');
const resultsRoutes  = require('./routes/resultsRoutes');
const reportsRoutes  = require('./routes/reportsRoutes');
const historyRoutes  = require('./routes/historyRoutes');
const cucumberRoutes = require('./routes/cucumberRoutes');
const authRoutes     = require('./routes/authRoutes');
const { requireAuth } = require('./auth');
const store          = require('./store');

const app  = express();
const PORT = process.env.PORT || 5001;

// ── Middleware ────────────────────────────────────────────────────────────────
// Behind Render's proxy: trust one hop so req.ip is the visitor's address (rate limiting)
app.set('trust proxy', 1);
app.use(cors({ origin: ['http://localhost:3000', 'http://127.0.0.1:3000'] }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logger
app.use((req, _res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',     authRoutes);
// Everything about test runs is per account
app.use('/api/test',     requireAuth, testRoutes);
app.use('/api/results',  requireAuth, resultsRoutes);
app.use('/api/reports',  requireAuth, reportsRoutes);
app.use('/api/history',  requireAuth, historyRoutes);
app.use('/api/cucumber', cucumberRoutes);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Lets the UI show a "public demo" notice and its limits
app.get('/api/config', (_req, res) => {
  const { PUBLIC_MODE } = require('./utils/publicGuard');
  res.json({ publicDemo: PUBLIC_MODE, rateLimitPerHour: Number(process.env.RATE_LIMIT_PER_HOUR || 6) });
});

// ── Serve React build in production ──────────────────────────────────────────
// Must come BEFORE the 404 fallback below, otherwise every page request 404s.
if (process.env.NODE_ENV === 'production') {
  const buildPath = path.join(__dirname, '../../frontend/build');
  app.use(express.static(buildPath));
  app.get(/^(?!\/api(\/|$)).*/, (_req, res) => res.sendFile(path.join(buildPath, 'index.html')));
}

// ── JSON 404 for all unmatched /api/* routes ──────────────────────────────────
// Express 4 sends its own HTML 404 before middleware if no route matched.
// Override the default handler by attaching an error-first fallback:
app.use((req, res, _next) => {
  // This fires for ALL unmatched routes — return JSON for /api paths
  if (req.path.startsWith('/api/') || req.path === '/api') {
    return res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
  }
  // Non-API 404 (only reached in dev; production static serves the React app)
  res.status(404).send('Not found');
});

// ── Error Handler ─────────────────────────────────────────────────────────────
app.use(errorHandler);

// Connect storage first, so no request ever sees an uninitialised store
store.init()
  .then(() => {
    app.listen(PORT, () => {
      logger.info(`WebTestIQ backend running on http://localhost:${PORT}`);
      logger.info(`AI provider: ${process.env.AI_PROVIDER || 'none'}`);
      // Warm the demo account's summary list so the first History load is fast
      setImmediate(() => store.listResults(store.getDemoUserId()).catch(() => {}));
    });
  })
  .catch((err) => {
    logger.error(`Could not start: storage failed to initialise: ${err.message}`);
    process.exit(1);
  });

module.exports = app;
