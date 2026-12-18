/** Letter grade for a 0–100 score (matches backend/src/utils/scoring.js). */
export function gradeFor(score) {
  if (score == null) return null;
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

/** good | ok | bad tone used for score colouring */
export function scoreTone(score) {
  if (score == null) return 'muted';
  return score >= 80 ? 'good' : score >= 50 ? 'ok' : 'bad';
}

export function hostOf(url) {
  try { return new URL(url).host; } catch { return url || ''; }
}

export function pathOf(url) {
  try {
    const u = new URL(url);
    const p = u.pathname + u.search;
    return p === '/' ? '' : p;
  } catch { return ''; }
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d ago` : formatDateTime(iso);
}
