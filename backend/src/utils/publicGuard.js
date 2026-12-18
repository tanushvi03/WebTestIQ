/**
 * Safety limits for a publicly hosted WebTestIQ (PUBLIC_DEMO=true).
 *
 * A public instance will open any URL a stranger types, so it must not be
 * usable to reach the host's own network (SSRF) or to exhaust a small server.
 *
 *  - assertPublicTarget(url): rejects hosts that resolve to loopback, private,
 *    link-local (incl. cloud metadata 169.254.169.254), CGNAT, multicast or
 *    reserved addresses, plus "localhost"-style names.
 *  - rateLimit(ip): at most RATE_LIMIT_PER_HOUR test runs per client IP.
 *  - concurrency: one test at a time (MAX_CONCURRENT_TESTS), since every run
 *    launches Chromium and a free-tier box has ~512 MB of memory.
 */
const dns = require('dns').promises;
const net = require('net');

const PUBLIC_MODE = process.env.PUBLIC_DEMO === 'true';
const RATE_LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_PER_HOUR || 6);
const MAX_CONCURRENT_TESTS = Number(process.env.MAX_CONCURRENT_TESTS || 1);

function ipv4ToInt(ip) {
  return ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
}
const V4_BLOCKED = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
].map(([base, bits]) => [ipv4ToInt(base), bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0]);

function isBlockedIp(ip) {
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    return V4_BLOCKED.some(([base, mask]) => (n & mask) === (base & mask));
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isBlockedIp(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v.replace(/^\[|\]$/g, ''));
  }
  return true;
}

const hostCache = new Map(); // hostname -> { ok, at }

/** Resolves to { ok: true } or { ok: false, message }. Never throws. */
async function checkPublicTarget(rawUrl) {
  if (!PUBLIC_MODE) return { ok: true };
  let host;
  try { host = new URL(rawUrl).hostname.replace(/^\[|\]$/g, ''); } catch { return { ok: false, message: 'Invalid URL.' }; }
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal)$/i.test(host)) {
    return { ok: false, message: 'This public demo can only test public websites.' };
  }
  const cached = hostCache.get(host);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.result;
  let result;
  try {
    const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
    result = addrs.length && !addrs.some((a) => isBlockedIp(a.address))
      ? { ok: true }
      : { ok: false, message: 'This public demo can only test public websites.' };
  } catch {
    result = { ok: false, message: `Could not resolve ${host}.` };
  }
  hostCache.set(host, { result, at: Date.now() });
  return result;
}

const hits = new Map(); // ip -> [timestamps]
function rateLimit(ip) {
  if (!PUBLIC_MODE) return { ok: true };
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3_600_000);
  if (recent.length >= RATE_LIMIT_PER_HOUR) {
    const waitMin = Math.ceil((3_600_000 - (now - recent[0])) / 60_000);
    return { ok: false, message: `This public demo allows ${RATE_LIMIT_PER_HOUR} tests per hour. Try again in ${waitMin} min.` };
  }
  recent.push(now);
  hits.set(ip, recent);
  return { ok: true };
}

module.exports = { PUBLIC_MODE, MAX_CONCURRENT_TESTS, checkPublicTarget, rateLimit, isBlockedIp };
