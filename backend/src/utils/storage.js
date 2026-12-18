/**
 * Simple JSON file storage for test session results.
 * All results are stored in backend/results/<sessionId>.json
 */
const fs   = require('fs');
const path = require('path');

const RESULTS_DIR = path.resolve(
  __dirname, '../../',
  process.env.RESULTS_DIR || 'results'
);

// Ensure the results directory exists
if (!fs.existsSync(RESULTS_DIR)) {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
}

function resultPath(sessionId) {
  return path.join(RESULTS_DIR, `${sessionId}.json`);
}

/** Save (create/overwrite) a session result */
function saveResult(sessionId, data) {
  fs.writeFileSync(resultPath(sessionId), JSON.stringify(data, null, 2), 'utf8');
}

/** Load a single session result. Returns null if not found. */
function loadResult(sessionId) {
  const p = resultPath(sessionId);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Summary cache: filename → { mtimeMs, summary }.
 * Result files embed base64 screenshots and can be 5–20 MB each, so parsing
 * every file on each /api/reports or /api/history call gets slow as results
 * accumulate. A file is only re-parsed when its modification time changes.
 */
const summaryCache = new Map();

function summarise(data) {
  return {
    sessionId:      data.sessionId,
    url:            data.url,
    status:         data.status,
    createdAt:      data.createdAt,
    summary:        data.summary,
    accessibility:  data.accessibility
      ? { violations: (data.accessibility.violations || []).map(({ id, impact, description }) => ({ id, impact, description })) }
      : null,
  };
}

/** List all saved session results (summary only) */
function listResults() {
  if (!fs.existsSync(RESULTS_DIR)) return [];
  const files = fs.readdirSync(RESULTS_DIR).filter((f) => f.endsWith('.json'));
  const present = new Set(files);
  for (const key of summaryCache.keys()) if (!present.has(key)) summaryCache.delete(key);

  return files
    .map((f) => {
      try {
        const full = path.join(RESULTS_DIR, f);
        const { mtimeMs } = fs.statSync(full);
        const hit = summaryCache.get(f);
        if (hit && hit.mtimeMs === mtimeMs) return hit.summary;
        const summary = summarise(JSON.parse(fs.readFileSync(full, 'utf8')));
        summaryCache.set(f, { mtimeMs, summary });
        return summary;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

module.exports = { saveResult, loadResult, listResults };
