/**
 * Keyboard Accessibility Tester
 *
 * axe-core inspects the DOM statically; it cannot press keys. This service
 * drives a real keyboard with Playwright and checks what a keyboard-only
 * user experiences (WCAG 2.1.1, 2.1.2, 2.4.1, 2.4.3, 2.4.7):
 *
 *   keyboard-reachable  — Tab reaches the page's interactive elements
 *   no-keyboard-trap    — focus never gets stuck on one element (2.1.2)
 *   focus-visible       — every focused element shows a visible indicator (2.4.7)
 *   skip-link           — first Tab stop is a "skip to content" link (2.4.1)
 *   no-positive-tabindex— no tabindex > 0 overriding natural order (2.4.3)
 *   focus-not-hidden    — focused elements are on screen and have a size
 */
const logger = require('../utils/logger');

const MAX_TABS = 60;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
  'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), ' +
  '[contenteditable="true"], summary';

async function runKeyboardTests(context, targetUrl) {
  const page = await context.newPage();
  const out = {
    focusableCount:   0,
    tabStops:         0,
    uniqueReached:    0,
    checks:           [],
    missingIndicator: [],
    hiddenFocus:      [],
    unreached:        [],
    positiveTabindex: 0,
    screenshot:       null,
  };

  try {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});

    // Snapshot each focusable element's resting style so we can tell whether
    // focus changes how it looks.
    const pre = await page.evaluate((sel) => {
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
      };
      const els = [...document.querySelectorAll(sel)].filter(visible);
      window.__wtqBase = new Map();
      for (const el of els) {
        const cs = getComputedStyle(el);
        window.__wtqBase.set(el, [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow,
          cs.borderColor, cs.backgroundColor, cs.color, cs.textDecorationLine].join('|'));
      }
      return {
        count: els.length,
        positiveTabindex: [...document.querySelectorAll('[tabindex]')]
          .filter((e) => parseInt(e.getAttribute('tabindex'), 10) > 0).length,
      };
    }, FOCUSABLE);
    out.focusableCount   = pre.count;
    out.positiveTabindex = pre.positiveTabindex;

    // Start from the top of the document
    await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });

    const seen = new Set();
    let first = null;
    let prevKey = null;
    let sameCount = 0;
    let trapped = null;
    const presses = Math.min(MAX_TABS, Math.max(pre.count + 3, 5));

    for (let i = 0; i < presses; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(60);

      const info = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el === document.documentElement) return null;
        const r  = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const now = [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow,
          cs.borderColor, cs.backgroundColor, cs.color, cs.textDecorationLine].join('|');
        const base = window.__wtqBase?.get(el);
        const hasOutline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
        const hasShadow  = cs.boxShadow && cs.boxShadow !== 'none';
        let path = el.tagName.toLowerCase();
        if (el.id) path += `#${el.id}`;
        else if (el.classList.length) path += `.${[...el.classList].slice(0, 2).join('.')}`;
        if (!el.__wtqKey) el.__wtqKey = Math.random().toString(36).slice(2);
        return {
          key:      el.__wtqKey,
          selector: path,
          tag:      el.tagName.toLowerCase(),
          href:     el.getAttribute('href'),
          text:     (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().slice(0, 60),
          isFrame:  el.tagName === 'IFRAME',
          indicator: hasOutline || hasShadow || (base != null && base !== now),
          onScreen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 &&
                    r.top < window.innerHeight + window.scrollY && r.left < window.innerWidth,
        };
      });

      if (!info) { prevKey = null; sameCount = 0; continue; }
      out.tabStops++;
      if (!first) first = info;

      if (info.key === prevKey && !info.isFrame) {
        sameCount++;
        if (sameCount >= 2 && !trapped) trapped = info;
      } else {
        sameCount = 0;
      }
      prevKey = info.key;

      if (seen.has(info.key)) continue;
      seen.add(info.key);

      if (!info.indicator && !info.isFrame) {
        if (out.missingIndicator.length === 0) {
          // Evidence: screenshot with the un-indicated element focused
          try {
            const buf = await page.screenshot({ fullPage: false, type: 'jpeg', quality: 70 });
            out.screenshot = {
              name: 'keyboard-focus-missing', label: `Keyboard — no focus indicator on ${info.selector}`,
              pageUrl: page.url(), status: 'accessibility', timestamp: new Date().toISOString(),
              data: buf.toString('base64'), mime: 'image/jpeg',
            };
          } catch { /* ignore */ }
        }
        out.missingIndicator.push({ selector: info.selector, text: info.text });
      }
      if (!info.onScreen) out.hiddenFocus.push({ selector: info.selector, text: info.text });
    }
    out.uniqueReached = seen.size;

    // Which visible focusable elements never received focus?
    out.unreached = await page.evaluate(() => {
      const res = [];
      for (const el of window.__wtqBase?.keys() || []) {
        if (el.__wtqKey || !el.isConnected) continue;
        let path = el.tagName.toLowerCase();
        if (el.id) path += `#${el.id}`;
        const blurs = /blur\(\)/.test(el.getAttribute('onfocus') || '');
        res.push({
          selector: path,
          text: (el.innerText || el.getAttribute('aria-label') || el.querySelector('img')?.alt || el.getAttribute('href') || '').trim().slice(0, 60),
          reason: blurs ? 'onfocus="blur()" removes focus' : null,
        });
      }
      return res;
    });

    // ── Build checks ─────────────────────────────────────────────────────────
    const add = (id, label, wcag, passed, detail, severity) =>
      out.checks.push({ id, label, wcag, passed, detail, severity: passed ? null : severity });

    const reachRatio = out.focusableCount ? out.uniqueReached / Math.min(out.focusableCount, MAX_TABS) : 1;
    add('keyboard-reachable', 'Interactive elements reachable with Tab', '2.1.1',
      out.focusableCount === 0 || (reachRatio >= 0.8 && !out.unreached.some((u) => u.reason)),
      `${out.uniqueReached} of ${out.focusableCount} focusable elements reached in ${presses} Tab presses` +
        (out.unreached.length
          ? `; not reachable: ${out.unreached.slice(0, 3).map((u) => `${u.selector}${u.text ? ` "${u.text}"` : ''}`).join(', ')}` +
            (out.unreached.length > 3 ? ` and ${out.unreached.length - 3} more` : '') +
            (out.unreached.some((u) => u.reason) ? ' (onfocus="blur()" strips focus)' : '')
          : ''),
      'serious');

    add('no-keyboard-trap', 'No keyboard trap', '2.1.2', !trapped,
      trapped ? `Focus stuck on ${trapped.selector}${trapped.text ? ` ("${trapped.text}")` : ''}` : 'Focus always moved on',
      'critical');

    const missing = out.missingIndicator.length;
    add('focus-visible', 'Focused elements show a visible focus indicator', '2.4.7', missing === 0,
      missing ? `${missing} of ${out.uniqueReached} focused elements had no visible change` : 'Every focused element was visibly highlighted',
      'serious');

    const skipText = /skip|jump|main content|to content/i;
    const hasSkip = !!first && first.tag === 'a' && (first.href || '').startsWith('#') && skipText.test(first.text);
    add('skip-link', '"Skip to main content" link is the first Tab stop', '2.4.1', hasSkip || out.focusableCount < 10,
      hasSkip ? `First stop: "${first.text}"`
        : first ? `First stop is ${first.selector}${first.text ? ` ("${first.text}")` : ''}` : 'Nothing focusable',
      'moderate');

    add('no-positive-tabindex', 'No positive tabindex values', '2.4.3', out.positiveTabindex === 0,
      out.positiveTabindex ? `${out.positiveTabindex} element(s) use tabindex > 0` : 'Natural tab order', 'moderate');

    add('focus-not-hidden', 'Focused elements are visible on screen', '2.4.11', out.hiddenFocus.length === 0,
      out.hiddenFocus.length ? `${out.hiddenFocus.length} focused element(s) were off-screen or zero-size` : 'All focus stops visible',
      'moderate');

    out.missingIndicator = out.missingIndicator.slice(0, 15);
    out.hiddenFocus      = out.hiddenFocus.slice(0, 15);
    out.unreached        = out.unreached.slice(0, 20);
    logger.info(`  Keyboard — ${out.checks.filter((c) => !c.passed).length} of ${out.checks.length} checks failed`);
  } catch (err) {
    logger.warn(`  Keyboard tests failed: ${err.message}`);
    out.error = err.message;
  } finally {
    await page.close().catch(() => {});
  }
  return out;
}

module.exports = { runKeyboardTests };
