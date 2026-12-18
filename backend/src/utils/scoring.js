/**
 * Quality scoring.
 *
 * Each category gets its own 0–100 score; the overall Quality Score is a
 * weighted average of the categories that actually ran (weights are
 * re-normalised, so skipping a category never drags the score down).
 *
 * Why not "passed ÷ total"? The old formula counted every axe-core rule that
 * *passed* (often 30+) as a passed test, so a page with several serious
 * accessibility violations could still score 85–90%. Severity-weighted
 * penalties make one critical issue matter more than a cosmetic one.
 */

const WEIGHTS = {
  accessibility: 30,
  ui:            20,
  performance:   20,
  links:         15,
  seo:           10,
  api:            5,
};

/** Points deducted per accessibility issue, by impact */
const IMPACT_PENALTY = { critical: 20, serious: 12, moderate: 6, minor: 3 };

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

function grade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

function accessibilityScore(a11y) {
  if (!a11y) return null;
  let penalty = 0;
  for (const v of a11y.violations || []) penalty += IMPACT_PENALTY[v.impact] ?? 6;
  for (const c of a11y.keyboard?.checks || []) if (!c.passed) penalty += IMPACT_PENALTY[c.severity] ?? 6;
  return clamp(100 - penalty);
}

function ratioScore(passed, failed) {
  const total = (passed || 0) + (failed || 0);
  return total ? clamp((passed / total) * 100) : null;
}

function linksScore(links) {
  if (!links || !links.checked) return null;
  // −10 per broken link, −2 per slow link (slow penalty capped at 10)
  return clamp(100 - links.broken * 10 - Math.min(links.slow * 2, 10));
}

/**
 * @returns {{ passed, failed, total, score, grade, categories: {key,label,score,weight,detail}[] }}
 */
function computeSummary({ ui, accessibility, api, links, perf }) {
  const categories = [];
  const push = (key, label, score, detail) => {
    if (score == null) return;
    categories.push({ key, label, score, grade: grade(score), weight: WEIGHTS[key], detail });
  };

  const a11yCount = (accessibility?.violations?.length || 0);
  const kbFailed  = (accessibility?.keyboard?.checks || []).filter((c) => !c.passed).length;
  push('accessibility', 'Accessibility', accessibilityScore(accessibility),
    `${a11yCount} WCAG violation(s), ${kbFailed} keyboard issue(s)`);
  push('ui', 'UI', ratioScore(ui?.passed, ui?.failed),
    ui ? `${ui.passed} of ${ui.passed + ui.failed} checks passed` : '');
  push('performance', 'Performance', perf?.performance?.score ?? null, 'Core Web Vitals and page weight');
  push('links', 'Links', linksScore(links),
    links ? `${links.broken} broken of ${links.checked} checked` : '');
  push('seo', 'SEO', perf?.seo?.score ?? null,
    perf?.seo ? `${perf.seo.passed} of ${perf.seo.checks.length} checks passed` : '');
  push('api', 'API', ratioScore(api?.passed, api?.failed),
    api ? `${api.passed} of ${api.passed + api.failed} endpoints healthy` : '');

  const weightSum = categories.reduce((s, c) => s + c.weight, 0);
  const score = weightSum
    ? clamp(categories.reduce((s, c) => s + c.score * c.weight, 0) / weightSum)
    : 100;

  // Individual check counts (for the Total / Passed / Failed stats)
  const passed =
    (ui?.passed || 0) + (api?.passed || 0) +
    (perf?.seo?.passed || 0) +
    (accessibility?.keyboard?.checks || []).filter((c) => c.passed).length +
    (links ? links.ok + links.blocked : 0);
  const failed =
    (ui?.failed || 0) + (api?.failed || 0) +
    (perf?.seo?.failed || 0) + kbFailed + a11yCount +
    (links?.broken || 0);

  return { passed, failed, total: passed + failed, score, grade: grade(score), categories };
}

module.exports = { computeSummary, grade, WEIGHTS, IMPACT_PENALTY };
