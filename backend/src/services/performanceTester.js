/**
 * Performance & SEO Service — Playwright-based, no Lighthouse dependency.
 *
 * Performance: loads the page in a fresh Chromium context with the cache
 * disabled and reads real browser timings:
 *   TTFB, First Contentful Paint (FCP), Largest Contentful Paint (LCP),
 *   Cumulative Layout Shift (CLS), DOMContentLoaded, full load,
 *   number of requests and total bytes transferred.
 * Each metric is rated good / needs-improvement / poor using the published
 * Core Web Vitals thresholds (web.dev) where they exist.
 *
 * SEO: on-page checks — title, meta description, viewport, lang, a single
 * <h1>, heading order, canonical link, robots noindex, Open Graph tags.
 */
const { chromium } = require('playwright');
const logger = require('../utils/logger');

// [good ≤ a, poor > b]
const THRESHOLDS = {
  ttfb:     [800, 1800],
  fcp:      [1800, 3000],
  lcp:      [2500, 4000],
  cls:      [0.1, 0.25],
  load:     [3000, 6000],
  requests: [50, 100],
  bytes:    [1_600_000, 4_000_000],
};

function rate(metric, value) {
  if (value == null) return 'unknown';
  const [good, poor] = THRESHOLDS[metric];
  if (value <= good) return 'good';
  if (value > poor)  return 'poor';
  return 'needs-improvement';
}

/** Points a metric contributes to the performance score */
const RATING_POINTS = { good: 1, 'needs-improvement': 0.5, poor: 0 };
const METRIC_WEIGHTS = { lcp: 25, fcp: 15, cls: 20, ttfb: 10, load: 10, requests: 10, bytes: 10 };

async function measurePerformance(context, targetUrl) {
  const page = await context.newPage();
  let requests = 0;
  let bytes = 0;
  const pending = [];

  page.on('request', () => { requests++; });
  page.on('requestfinished', (req) => {
    pending.push(
      req.sizes().then((s) => { bytes += (s.responseBodySize || 0) + (s.responseHeadersSize || 0); })
        .catch(() => {})
    );
  });

  // Observers must exist before the page starts painting
  await page.addInitScript(() => {
    window.__wtq = { lcp: null, cls: 0 };
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) window.__wtq.lcp = last.renderTime || last.loadTime || last.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__wtq.cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    } catch { /* older browser — metrics stay null */ }
  });

  const response = await page.goto(targetUrl, { waitUntil: 'load', timeout: 45_000 });
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
  await page.waitForTimeout(500);
  await Promise.all(pending);

  const t = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return {
      ttfb:             nav ? nav.responseStart - nav.startTime : null,
      domContentLoaded: nav ? nav.domContentLoadedEventEnd - nav.startTime : null,
      load:             nav ? nav.loadEventEnd - nav.startTime : null,
      fcp:              fcp ? fcp.startTime : null,
      lcp:              window.__wtq?.lcp ?? null,
      cls:              window.__wtq?.cls ?? null,
    };
  });
  await page.close().catch(() => {});

  const round = (v, d = 0) => (v == null ? null : Number(v.toFixed(d)));
  const raw = {
    ttfb:     round(t.ttfb),
    fcp:      round(t.fcp),
    lcp:      round(t.lcp),
    cls:      round(t.cls, 3),
    load:     round(t.load),
    requests,
    bytes,
  };

  const metrics = Object.entries(raw).map(([key, value]) => ({
    key, value, rating: rate(key, value),
  }));
  metrics.push({ key: 'domContentLoaded', value: round(t.domContentLoaded), rating: 'info' });

  let got = 0, possible = 0;
  for (const m of metrics) {
    const w = METRIC_WEIGHTS[m.key];
    if (!w || m.rating === 'unknown') continue;
    possible += w;
    got      += w * RATING_POINTS[m.rating];
  }

  return {
    httpStatus: response?.status() ?? null,
    metrics,
    score: possible ? Math.round((got / possible) * 100) : null,
  };
}

async function checkSeo(context, targetUrl) {
  const page = await context.newPage();
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});

  const d = await page.evaluate(() => {
    const meta = (sel) => document.querySelector(sel)?.getAttribute('content')?.trim() || null;
    const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
      .map((h) => Number(h.tagName[1]));
    let skipped = null;
    for (let i = 1; i < headings.length; i++) {
      if (headings[i] - headings[i - 1] > 1) { skipped = `h${headings[i - 1]} → h${headings[i]}`; break; }
    }
    return {
      title:       document.title?.trim() || '',
      description: meta('meta[name="description"]'),
      viewport:    meta('meta[name="viewport"]'),
      robots:      meta('meta[name="robots"]'),
      ogTitle:     meta('meta[property="og:title"]'),
      ogImage:     meta('meta[property="og:image"]'),
      canonical:   document.querySelector('link[rel="canonical"]')?.href || null,
      lang:        document.documentElement.getAttribute('lang'),
      h1Count:     document.querySelectorAll('h1').length,
      skipped,
    };
  });
  await page.close().catch(() => {});

  const checks = [];
  const add = (id, label, passed, detail, severity = 'moderate') =>
    checks.push({ id, label, passed, detail, severity: passed ? null : severity });

  const tl = d.title.length;
  add('title', 'Page title is 10–60 characters', tl >= 10 && tl <= 60,
    tl ? `"${d.title.slice(0, 80)}" (${tl} chars)` : 'No <title>', tl ? 'minor' : 'serious');
  const dl = d.description?.length || 0;
  add('meta-description', 'Meta description is 50–160 characters', dl >= 50 && dl <= 160,
    dl ? `${dl} chars` : 'No meta description', dl ? 'minor' : 'moderate');
  add('viewport', 'Mobile viewport meta tag present', !!d.viewport,
    d.viewport || 'Missing <meta name="viewport">', 'serious');
  add('lang', '<html> has a lang attribute', !!d.lang, d.lang || 'Missing lang attribute', 'moderate');
  add('single-h1', 'Exactly one <h1>', d.h1Count === 1, `${d.h1Count} <h1> element(s)`, 'minor');
  add('heading-order', 'Heading levels are not skipped', !d.skipped,
    d.skipped ? `Skips a level: ${d.skipped}` : 'Headings in order', 'minor');
  add('indexable', 'Page is not blocked from search engines', !/noindex/i.test(d.robots || ''),
    d.robots ? `robots: ${d.robots}` : 'No robots restriction', 'serious');
  add('canonical', 'Canonical URL declared', !!d.canonical, d.canonical || 'No <link rel="canonical">', 'minor');
  add('open-graph', 'Open Graph title and image for link previews', !!(d.ogTitle && d.ogImage),
    [d.ogTitle ? 'og:title ✓' : 'og:title missing', d.ogImage ? 'og:image ✓' : 'og:image missing'].join(', '), 'minor');

  const passed = checks.filter((c) => c.passed).length;
  return { checks, passed, failed: checks.length - passed, score: Math.round((passed / checks.length) * 100) };
}

async function runPerformanceTests(targetUrl) {
  const out = { performance: null, seo: null, error: null };
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport:  { width: 1280, height: 800 },
      userAgent: 'Mozilla/5.0 (compatible; WebTestIQ/1.0; Automation Testing Platform)',
    });
    try { out.performance = await measurePerformance(context, targetUrl); }
    catch (e) { logger.warn(`  Performance measurement failed: ${e.message}`); out.error = e.message; }
    try { out.seo = await checkSeo(context, targetUrl); }
    catch (e) { logger.warn(`  SEO checks failed: ${e.message}`); out.error = out.error || e.message; }
  } catch (fatal) {
    logger.error(`Performance fatal error: ${fatal.message}`);
    out.error = fatal.message;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  logger.info(`  Performance score: ${out.performance?.score ?? 'n/a'}, SEO score: ${out.seo?.score ?? 'n/a'}`);
  return out;
}

module.exports = { runPerformanceTests, THRESHOLDS };
