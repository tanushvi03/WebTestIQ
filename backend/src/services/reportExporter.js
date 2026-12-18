/**
 * Report Exporter — turns a saved result JSON into a standalone, printable
 * HTML report (inline CSS, embedded screenshots) and, via Playwright's
 * page.pdf(), into a PDF. No extra dependencies.
 */
const { chromium } = require('playwright');

const MAX_SCREENSHOTS = 8;

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const color = (score) => (score == null ? '#888' : score >= 80 ? '#1e8e5a' : score >= 50 ? '#b7791f' : '#c53030');

const METRICS = {
  ttfb:             { label: 'Time to First Byte',       fmt: (v) => `${v} ms` },
  fcp:              { label: 'First Contentful Paint',   fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  lcp:              { label: 'Largest Contentful Paint', fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  cls:              { label: 'Cumulative Layout Shift',  fmt: (v) => String(v) },
  load:             { label: 'Full page load',           fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  domContentLoaded: { label: 'DOM Content Loaded',       fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  requests:         { label: 'Requests',                 fmt: (v) => String(v) },
  bytes:            { label: 'Transferred',              fmt: (v) => `${(v / 1024 / 1024).toFixed(2)} MB` },
};

function table(headers, rows) {
  if (!rows.length) return '<p class="muted">Nothing to report.</p>';
  return `<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

const pill = (text, kind) => `<span class="pill ${kind}">${esc(text)}</span>`;
const passPill = (ok) => (ok ? pill('Pass', 'good') : pill('Fail', 'bad'));

function buildHtml(r) {
  const s = r.summary || {};
  const cats = s.categories || [];
  const a11y = r.accessibility;
  const kb = a11y?.keyboard;
  const links = r.links;
  const ai = r.aiAnalysis;

  const screenshots = [
    ...(r.ui?.screenshots || []),
    ...(a11y?.violations || []).map((v) => v.screenshot).filter(Boolean),
    ...(kb?.screenshot ? [kb.screenshot] : []),
  ].filter((x) => x?.data).slice(0, MAX_SCREENSHOTS);

  const sections = [];

  // Category scores
  sections.push(`<h2>Scores by category</h2>
<div class="cats">${cats.map((c) => `
  <div class="cat"><div class="cat-score" style="color:${color(c.score)}">${c.score}</div>
  <div class="cat-label">${esc(c.label)} <span class="muted">· weight ${c.weight}</span></div>
  <div class="muted small">${esc(c.detail)}</div></div>`).join('')}</div>`);

  if (ai) {
    sections.push(`<h2>AI analysis <span class="muted small">(${esc(ai.model || '')})</span></h2>
<p>${esc(ai.summary)}</p>
${(ai.failures || []).map((f) => `<div class="finding"><strong>${esc(f.test)}</strong><p>${esc(f.explanation)}</p>
${f.suggestion ? `<p class="fix"><strong>Suggested fix:</strong> ${esc(f.suggestion)}</p>` : ''}</div>`).join('')}
${ai.recommendations?.length ? `<h3>Recommendations</h3><ol>${ai.recommendations.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}`);
  }

  if (a11y) {
    sections.push(`<h2>Accessibility — WCAG 2.1 A/AA (axe-core, ${a11y.pagesScanned ?? 0} page(s))</h2>
${table(['Impact', 'Rule', 'Issue', 'Elements'], (a11y.violations || []).map((v) => [
      pill(v.impact || 'n/a', v.impact === 'critical' || v.impact === 'serious' ? 'bad' : 'warn'),
      `<code>${esc(v.id)}</code>`,
      `${esc(v.help || v.description)}${v.helpUrl ? ` <a href="${esc(v.helpUrl)}">docs</a>` : ''}`,
      String(v.nodes?.length ?? 0),
    ]))}`);
  }

  if (kb?.checks?.length) {
    sections.push(`<h2>Keyboard navigation</h2>
<p class="muted small">${kb.uniqueReached} of ${kb.focusableCount} focusable elements reached with Tab.</p>
${table(['Result', 'Check', 'WCAG', 'Detail'], kb.checks.map((c) => [passPill(c.passed), esc(c.label), esc(c.wcag), esc(c.detail)]))}`);
  }

  if (links) {
    const bad = (links.results || []).filter((l) => l.status !== 'ok' || l.slow);
    sections.push(`<h2>Links</h2>
<p>${links.checked} checked (${links.internal} internal, ${links.external} external): ${links.ok} OK, <strong>${links.broken} broken</strong>, ${links.blocked} blocked by the server, ${links.slow} slow (&gt;3 s).${links.limited ? ` Limited to the first ${links.checked} of ${links.totalFound}.` : ''}</p>
${table(['Status', 'Link', 'Result', 'Found on'], bad.slice(0, 40).map((l) => [
      pill(l.status === 'ok' ? 'slow' : l.status, l.status === 'broken' ? 'bad' : 'warn'),
      `<span class="url">${esc(l.url)}</span>`,
      esc(l.code ? `HTTP ${l.code}` : l.error || ''),
      `<span class="url">${esc(l.foundOn)}</span>`,
    ]))}`);
  }

  if (r.performance) {
    sections.push(`<h2>Performance</h2>
${table(['Metric', 'Value', 'Rating'], r.performance.metrics.map((m) => [
      esc(METRICS[m.key]?.label || m.key),
      m.value == null ? 'n/a' : esc(METRICS[m.key]?.fmt(m.value) ?? m.value),
      m.rating === 'info' ? '' : pill(m.rating.replace('-', ' '), m.rating === 'good' ? 'good' : m.rating === 'poor' ? 'bad' : 'warn'),
    ]))}`);
  }

  if (r.seo) {
    sections.push(`<h2>SEO</h2>
${table(['Result', 'Check', 'Detail'], r.seo.checks.map((c) => [passPill(c.passed), esc(c.label), esc(c.detail)]))}`);
  }

  if (r.ui?.tests?.length) {
    sections.push(`<h2>UI tests (Playwright)</h2>
${table(['Result', 'Test', 'Detail', 'Time'], r.ui.tests.map((t) => [passPill(t.passed), esc(t.name), esc(t.passed ? t.detail : t.error), `${t.duration ?? ''} ms`]))}`);
  }

  if (r.api?.tests?.length) {
    sections.push(`<h2>API tests (Newman)</h2>
${table(['Result', 'Request', 'Status', 'Time'], r.api.tests.map((t) => [passPill(t.passed), esc(t.name), esc(t.status ?? ''), `${t.duration ?? ''} ms`]))}`);
  }

  if (screenshots.length) {
    sections.push(`<h2>Screenshots</h2><div class="shots">${screenshots.map((ss) => `
<figure><img src="data:${esc(ss.mime || 'image/png')};base64,${ss.data}" alt="${esc(ss.label || ss.name)}">
<figcaption>${esc(ss.label || ss.name)}</figcaption></figure>`).join('')}</div>`);
  }

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WebTestIQ report — ${esc(r.url)}</title>
<style>
  *{box-sizing:border-box} body{font:14px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;margin:0;padding:32px;max-width:1000px;margin:auto}
  h1{font-size:22px;margin:0 0 4px} h2{font-size:17px;margin:28px 0 10px;padding-bottom:6px;border-bottom:1px solid #ddd;break-after:avoid} h3{font-size:14px}
  .muted{color:#666} .small{font-size:12px} code{font-size:12px;background:#f2f2f2;padding:1px 4px;border-radius:3px}
  .hero{display:flex;align-items:center;gap:24px;padding:20px;border:1px solid #ddd;border-radius:10px;margin:16px 0}
  .score{font-size:48px;font-weight:700;line-height:1} .grade{font-size:20px;font-weight:600}
  .cats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  .cat{border:1px solid #e2e2e2;border-radius:8px;padding:10px 12px;break-inside:avoid} .cat-score{font-size:26px;font-weight:700} .cat-label{font-weight:600}
  table{width:100%;border-collapse:collapse;font-size:12.5px} th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee;vertical-align:top} th{background:#fafafa}
  tr{break-inside:avoid} .url{word-break:break-all}
  .pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;text-transform:capitalize}
  .good{background:#e3f5ec;color:#1e8e5a} .bad{background:#fde8e8;color:#c53030} .warn{background:#fdf3e1;color:#975a16}
  .finding{border-left:3px solid #c53030;padding:4px 12px;margin:10px 0;break-inside:avoid} .finding p{margin:4px 0} .fix{color:#1e5e3a}
  .shots{display:grid;grid-template-columns:1fr 1fr;gap:12px} figure{margin:0;break-inside:avoid} img{width:100%;border:1px solid #ddd;border-radius:6px} figcaption{font-size:11px;color:#666}
  footer{margin-top:32px;font-size:11px;color:#888;border-top:1px solid #eee;padding-top:8px}
  @media print{body{padding:0} a{color:inherit}}
</style></head><body>
<h1>WebTestIQ quality report</h1>
<div class="muted"><span class="url">${esc(r.url)}</span> · ${esc(new Date(r.createdAt).toLocaleString('en-GB', { timeZone: 'UTC' }))} UTC</div>
<div class="hero">
  <div><div class="score" style="color:${color(s.score)}">${s.score ?? '–'}</div><div class="muted small">Quality score / 100</div></div>
  <div class="grade">Grade ${esc(s.grade || '–')}</div>
  <div class="muted">${s.passed ?? 0} checks passed · ${s.failed ?? 0} failed</div>
</div>
${sections.join('\n')}
<footer>Generated by WebTestIQ · session ${esc(r.sessionId)}</footer>
</body></html>`;
}

async function buildPdf(result) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(buildHtml(result), { waitUntil: 'load' });
    return await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' },
    });
  } finally {
    await browser.close().catch(() => {});
  }
}

module.exports = { buildHtml, buildPdf };
