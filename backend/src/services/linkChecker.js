/**
 * Broken-Link Checker
 *
 * Takes the links the crawler collected (internal AND external) and requests
 * each one, classifying it as:
 *   ok       — 2xx / 3xx
 *   broken   — 404, 410, other 4xx/5xx, DNS / connection failure, timeout
 *   blocked  — 401, 403, 429, 999 (the server refused an automated client;
 *              this is NOT counted as broken because a human may load it fine)
 *
 * HEAD is tried first (cheap); if the server rejects HEAD (405/501 or error)
 * we retry with GET. Responses slower than SLOW_MS are flagged as slow.
 */
const logger = require('../utils/logger');

const MAX_LINKS   = 150;
const CONCURRENCY = 8;
const TIMEOUT_MS  = 10_000;
const SLOW_MS     = 3_000;
const { checkPublicTarget } = require('../utils/publicGuard');
const USER_AGENT  = 'Mozilla/5.0 (compatible; WebTestIQ-LinkChecker/1.0)';
const BLOCKED_CODES = new Set([401, 403, 429, 999]);

async function request(url, method) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = Date.now();
  try {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      signal:   controller.signal,
      headers:  { 'User-Agent': USER_AGENT, Accept: '*/*' },
    });
    // Don't download bodies we don't need
    if (res.body) res.body.cancel().catch(() => {});
    return { code: res.status, finalUrl: res.url, ms: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

async function checkOne(link) {
  const out = { ...link, code: null, ms: null, status: 'ok', error: null };
  const target = await checkPublicTarget(link.url);
  if (!target.ok) {
    return { ...out, status: 'blocked', error: 'Skipped: private or local address (public demo)' };
  }
  try {
    let r = await request(link.url, 'HEAD').catch(() => null);
    if (!r || r.code === 405 || r.code === 501 || r.code >= 400) {
      // Some servers mishandle HEAD — confirm with a GET before judging
      r = await request(link.url, 'GET');
    }
    out.code     = r.code;
    out.ms       = r.ms;
    out.finalUrl = r.finalUrl;
    if (BLOCKED_CODES.has(r.code)) out.status = 'blocked';
    else if (r.code >= 400)        out.status = 'broken';
  } catch (err) {
    out.status = 'broken';
    out.error  = err.name === 'AbortError'
      ? `Timed out after ${TIMEOUT_MS / 1000}s`
      : (err.cause?.code || err.message || 'Request failed').toString().slice(0, 120);
  }
  out.slow = out.ms != null && out.ms > SLOW_MS;
  return out;
}

/**
 * @param {{url:string, foundOn:string, text?:string, internal:boolean}[]} links
 */
async function checkLinks(links = []) {
  const toCheck = links.slice(0, MAX_LINKS);
  const results = new Array(toCheck.length);
  let next = 0;

  async function worker() {
    while (next < toCheck.length) {
      const i = next++;
      results[i] = await checkOne(toCheck[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, toCheck.length) }, worker));

  const broken  = results.filter((r) => r.status === 'broken');
  const blocked = results.filter((r) => r.status === 'blocked');
  const slow    = results.filter((r) => r.slow && r.status === 'ok');

  logger.info(`  Links — ${results.length} checked, ${broken.length} broken, ${blocked.length} blocked, ${slow.length} slow`);

  return {
    totalFound: links.length,
    checked:    results.length,
    limited:    links.length > MAX_LINKS,
    ok:         results.filter((r) => r.status === 'ok').length,
    broken:     broken.length,
    blocked:    blocked.length,
    slow:       slow.length,
    internal:   results.filter((r) => r.internal).length,
    external:   results.filter((r) => !r.internal).length,
    results:    results.sort((a, b) => {
      const order = { broken: 0, blocked: 1, ok: 2 };
      return (order[a.status] - order[b.status]) || ((b.ms || 0) - (a.ms || 0));
    }),
  };
}

module.exports = { checkLinks };
