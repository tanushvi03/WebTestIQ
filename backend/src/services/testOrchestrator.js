/**
 * Test Orchestrator
 *
 * Pipeline:
 *   URL Validation → Crawl → Link Check → UI Tests → Accessibility (+ keyboard)
 *   → Performance & SEO → API → AI Analysis → Report
 *
 * The crawl stage runs before UI/accessibility tests.  It classifies every
 * discovered page as public / auth_required / error.  Auth-required pages are
 * reported separately and do NOT count as UI test failures in the Quality Score.
 */

const { v4: uuidv4 }           = require('uuid');
const validateUrl               = require('../utils/validateUrl');
const { saveResult }            = require('../store');
const { crawlSite }             = require('./crawlerService');
const { runUiTests }            = require('./uiTester');
const { runAccessibilityTests } = require('./accessibilityTester');
const { runApiTests }           = require('./apiTester');
const { analyzeResults }        = require('./aiAnalyzer');
const { checkLinks }            = require('./linkChecker');
const { runPerformanceTests }   = require('./performanceTester');
const { computeSummary }        = require('../utils/scoring');
const logger                    = require('../utils/logger');

/** In-memory session store: sessionId → session object */
const sessions = new Map();

function createSession(url, options = {}, userId) {
  const sessionId = uuidv4();
  const session = {
    sessionId,
    userId,
    url,
    options,
    phase:     'queued',
    message:   'Test queued',
    createdAt: new Date().toISOString(),
    stages: {
      url_validation:    'pending',
      crawling:          'pending',
      link_check:        'pending',
      ui_testing:        'pending',
      accessibility:     'pending',
      performance:       'pending',
      api_testing:       'pending',
      ai_analysis:       'pending',
      report_generation: 'pending',
    },
    result: null,
  };
  sessions.set(sessionId, session);
  return session;
}

function updateStage(session, stage, status, message) {
  session.stages[stage] = status;
  session.message       = message;
  logger.info(`[${session.sessionId.slice(0, 8)}] ${stage} → ${status}`);
}

async function runSession(sessionId) {
  const session = sessions.get(sessionId);
  if (!session) return;

  session.phase = 'running';

  try {
    // ── Stage 1: URL Validation ───────────────────────────────────────────────
    updateStage(session, 'url_validation', 'running', 'Validating URL…');
    const urlCheck = validateUrl(session.url);
    if (!urlCheck.valid) {
      updateStage(session, 'url_validation', 'failed', urlCheck.message);
      session.phase = 'error';
      return;
    }
    updateStage(session, 'url_validation', 'completed', 'URL validated');

    const {
      runUi = true, runAccessibility = true, runApi = false,
      runLinks = true, runPerformance = true,
    } = session.options;

    // ── Stage 2: Crawl ────────────────────────────────────────────────────────
    updateStage(session, 'crawling', 'running', 'Crawling website…');
    logger.info(`Crawling: ${session.url}`);
    const crawlResults = await crawlSite(session.url);

    const crawlMsg =
      `Crawl: ${crawlResults.publicPages.length} public, ` +
      `${crawlResults.authPages.length} auth-required, ` +
      `${crawlResults.errorPages.length} errors`;
    updateStage(session, 'crawling', 'completed', crawlMsg);

    // ── Stage 2b: Broken-link check ──────────────────────────────────────────
    let linkResults = null;
    if (runLinks && crawlResults.links?.length) {
      updateStage(session, 'link_check', 'running', `Checking ${Math.min(crawlResults.links.length, 150)} links…`);
      linkResults = await checkLinks(crawlResults.links);
      updateStage(session, 'link_check', 'completed',
        `Links: ${linkResults.broken} broken of ${linkResults.checked}`);
    } else {
      updateStage(session, 'link_check', 'completed', runLinks ? 'No links found' : 'Skipped');
    }
    // Links now live in linkResults; don't store them twice
    delete crawlResults.links;

    // ── Stage 3: UI Testing ───────────────────────────────────────────────────
    let uiResults = null;
    if (runUi) {
      updateStage(session, 'ui_testing', 'running', 'Running UI tests…');
      logger.info(`UI testing: ${session.url}`);
      uiResults = await runUiTests(session.url);
      updateStage(session, 'ui_testing', 'completed',
        `UI: ${uiResults.passed} passed, ${uiResults.failed} failed`);
    } else {
      updateStage(session, 'ui_testing', 'completed', 'Skipped');
    }

    // ── Stage 4: Accessibility ────────────────────────────────────────────────
    let a11yResults = null;
    if (runAccessibility) {
      updateStage(session, 'accessibility', 'running', 'Running accessibility scan…');
      logger.info(`Accessibility testing: ${session.url}`);
      a11yResults = await runAccessibilityTests(session.url);
      updateStage(session, 'accessibility', 'completed',
        `A11Y: ${a11yResults.violations.length} violation(s)`);
    } else {
      updateStage(session, 'accessibility', 'completed', 'Skipped');
    }

    // ── Stage 4b: Performance & SEO ──────────────────────────────────────────
    let perfResults = null;
    if (runPerformance) {
      updateStage(session, 'performance', 'running', 'Measuring performance & SEO…');
      perfResults = await runPerformanceTests(session.url);
      updateStage(session, 'performance', 'completed',
        `Performance ${perfResults.performance?.score ?? 'n/a'}, SEO ${perfResults.seo?.score ?? 'n/a'}`);
    } else {
      updateStage(session, 'performance', 'completed', 'Skipped');
    }

    // ── Stage 5: API Testing ──────────────────────────────────────────────────
    let apiResults = null;
    if (runApi) {
      updateStage(session, 'api_testing', 'running', 'Running API tests…');
      logger.info(`API testing: ${session.url}`);
      apiResults = await runApiTests(session.url, session.options.collectionPath || null);
      updateStage(session, 'api_testing', 'completed',
        `API: ${apiResults.passed} passed, ${apiResults.failed} failed`);
    } else {
      updateStage(session, 'api_testing', 'completed', 'Skipped');
    }

    // Category scores + weighted overall Quality Score (see utils/scoring.js)
    const summary = computeSummary({
      ui: uiResults, accessibility: a11yResults, api: apiResults,
      links: linkResults, perf: perfResults,
    });

    // ── Stage 6: AI Analysis ──────────────────────────────────────────────────
    updateStage(session, 'ai_analysis', 'running', 'Running AI analysis…');
    const aiAnalysis = await analyzeResults({
      url:           session.url,
      ui:            uiResults,
      accessibility: a11yResults,
      api:           apiResults,
      crawl:         crawlResults,   // pass crawl context to AI analyser
      links:         linkResults,
      perf:          perfResults,
      summary,
    });
    updateStage(session, 'ai_analysis', 'completed', 'AI analysis complete');

    // ── Stage 7: Report Generation ────────────────────────────────────────────
    updateStage(session, 'report_generation', 'running', 'Generating report…');

    const finalResult = {
      sessionId:  session.sessionId,
      userId:     session.userId,
      url:        session.url,
      status:     'completed',
      createdAt:  session.createdAt,
      summary,
      crawl:         crawlResults,
      links:         linkResults,
      ui:            uiResults,
      accessibility: a11yResults,
      performance:   perfResults?.performance ?? null,
      seo:           perfResults?.seo ?? null,
      api:           apiResults,
      aiAnalysis,
    };

    await saveResult(finalResult);
    updateStage(session, 'report_generation', 'completed', 'Report saved');

    session.phase   = 'completed';
    session.message = 'All tests completed';

  } catch (err) {
    logger.error(`Orchestrator error: ${err.message}`);
    session.phase   = 'error';
    session.message = `Unexpected error: ${err.message}`;
  }
}

let activeCount = 0;
/** Number of test sessions currently running (used to cap load on public hosts). */
function activeTests() { return activeCount; }

function startTest(url, options = {}, user) {
  if (!user?.id) throw new Error('startTest: a signed-in user is required');
  // A public instance must never let a visitor point Newman at a file on the server.
  if (process.env.PUBLIC_DEMO === 'true') {
    const { collectionPath, ...safe } = options; // eslint-disable-line no-unused-vars
    options = safe;
  }
  const session = createSession(url, options, user.id);
  activeCount++;
  runSession(session.sessionId)
    .catch((e) => logger.error(`runSession uncaught: ${e.message}`))
    .finally(() => {
      activeCount--;
      // Keep the live status around for an hour after the run, then forget it
      setTimeout(() => sessions.delete(session.sessionId), 60 * 60_000).unref();
    });
  return { sessionId: session.sessionId };
}

function getStatus(sessionId, userId) {
  const s = sessions.get(sessionId);
  if (!s || s.userId !== userId) return null;
  return {
    sessionId: s.sessionId,
    phase:     s.phase,
    message:   s.message,
    stages:    s.stages,
  };
}

module.exports = { startTest, getStatus, activeTests };
