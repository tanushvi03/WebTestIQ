/**
 * File back-end: results in backend/results/<sessionId>.json, users in
 * backend/data/users.json. For local development and the self-test suites;
 * production uses MongoDB (see mongoStore.js).
 */
const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');

const ROOT        = path.resolve(__dirname, '../..');
const RESULTS_DIR = path.resolve(ROOT, process.env.RESULTS_DIR || 'results');
const USERS_FILE  = path.resolve(ROOT, 'data/users.json');

function create() {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(USERS_FILE), { recursive: true });

  // ── users ──
  const readUsers = () => {
    try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { return []; }
  };
  const writeUsers = (users) => {
    const tmp = `${USERS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(users, null, 2));
    fs.renameSync(tmp, USERS_FILE);
  };

  // ── results ──
  const resultPath = (id) => path.join(RESULTS_DIR, `${id}.json`);
  // Result files embed screenshots and can be several MB, so summaries are
  // cached by file mtime instead of re-parsing every file on each list call.
  const summaryCache = new Map();
  const { summarise } = require('./index');

  const allSummaries = () => {
    const files = fs.readdirSync(RESULTS_DIR).filter((f) => f.endsWith('.json'));
    const present = new Set(files);
    for (const k of summaryCache.keys()) if (!present.has(k)) summaryCache.delete(k);
    return files.map((f) => {
      try {
        const full = path.join(RESULTS_DIR, f);
        const { mtimeMs } = fs.statSync(full);
        const hit = summaryCache.get(f);
        if (hit && hit.mtimeMs === mtimeMs) return hit.summary;
        const data = JSON.parse(fs.readFileSync(full, 'utf8'));
        const summary = { ...summarise(data), userId: data.userId || null };
        summaryCache.set(f, { mtimeMs, summary });
        return summary;
      } catch { return null; }
    }).filter(Boolean);
  };

  return {
    kind: `files (${path.relative(process.cwd(), RESULTS_DIR) || RESULTS_DIR})`,

    async findUserByEmail(email) {
      return readUsers().find((u) => u.email === email) || null;
    },
    async findUserById(id) {
      return readUsers().find((u) => u.id === id) || null;
    },
    async createUser({ email, name, passwordHash, demo = false }) {
      const users = readUsers();
      if (users.some((u) => u.email === email)) {
        const err = new Error('duplicate email'); err.code = 'DUPLICATE_EMAIL'; throw err;
      }
      const user = { id: crypto.randomUUID(), email, name, passwordHash, demo, createdAt: new Date().toISOString() };
      users.push(user);
      writeUsers(users);
      return user;
    },

    async saveResult(result) {
      fs.writeFileSync(resultPath(result.sessionId), JSON.stringify(result, null, 2), 'utf8');
    },
    async loadResult(sessionId) {
      if (!/^[a-zA-Z0-9-]{8,64}$/.test(sessionId)) return null;
      try { return JSON.parse(fs.readFileSync(resultPath(sessionId), 'utf8')); } catch { return null; }
    },
    async listResults(userId, demoUserId) {
      return allSummaries()
        .filter((s) => (s.userId || demoUserId) === userId)
        .map(({ userId: _u, ...s }) => s)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },
    // Local files are the developer's own data: never pruned.
    async prune() {},
  };
}

module.exports = { create };
