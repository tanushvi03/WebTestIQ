import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 300_000, // 5 min — tests can be slow
  headers: { 'Content-Type': 'application/json' },
});

// ─── Auth token ──────────────────────────────────────────────────────────────
export const TOKEN_KEY = 'wt_token';
export const USER_KEY  = 'wt_user';
export const getToken  = () => localStorage.getItem(TOKEN_KEY);

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// An expired or invalid session anywhere sends the user back to sign in
api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url = err.config?.url || '';
    if (err.response?.status === 401 && !url.startsWith('/auth/')) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (!window.location.pathname.startsWith('/login')) window.location.assign('/login?expired=1');
    }
    return Promise.reject(err);
  }
);

/** Pull the server's message out of an axios error */
export const errorMessage = (err, fallback = 'Something went wrong.') =>
  err?.response?.data?.error || (err?.request && !err?.response ? 'Cannot reach the server. Is it running?' : fallback);

// ─── Accounts ────────────────────────────────────────────────────────────────
export const signup   = (name, email, password) => api.post('/auth/signup', { name, email, password }).then((r) => r.data);
export const login    = (email, password) => api.post('/auth/login', { email, password }).then((r) => r.data);
export const demoLogin = () => api.post('/auth/demo').then((r) => r.data);
export const getMe    = () => api.get('/auth/me').then((r) => r.data);

// ─── Test Session ────────────────────────────────────────────────────────────

/**
 * Start a new test session against a target URL.
 * @param {string} url
 * @param {object} options  e.g. { runUi, runAccessibility, runApi }
 */
export const startTest = (url, options = {}) =>
  api.post('/test/start', { url, options }).then((r) => r.data);

/**
 * Poll the status of a running test session.
 * @param {string} sessionId
 */
export const getTestStatus = (sessionId) =>
  api.get(`/test/status/${sessionId}`).then((r) => r.data);

/**
 * Fetch full results for a completed session.
 * @param {string} sessionId
 */
export const getResults = (sessionId) =>
  api.get(`/results/${sessionId}`).then((r) => r.data);

// ─── Reports ─────────────────────────────────────────────────────────────────

/** List all stored test reports */
export const listReports = () =>
  api.get('/reports').then((r) => r.data);

/** Get a single report by sessionId */
export const getReport = (sessionId) =>
  api.get(`/reports/${sessionId}`).then((r) => r.data);

/**
 * Download a standalone report (format = 'html' | 'pdf'). Fetched with the
 * sign-in token, then saved through a temporary object URL.
 */
export async function downloadReport(sessionId, format = 'html') {
  const res = await api.get(`/reports/${sessionId}/export`, { params: { format }, responseType: 'blob', timeout: 120_000 });
  const disposition = res.headers['content-disposition'] || '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] || `webtestiq-report.${format}`;
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ─── History ─────────────────────────────────────────────────────────────────

/** List test history (summary of all past sessions) */
/** Server settings, e.g. whether this is the rate-limited public demo. */
export const getConfig = () =>
  api.get('/config').then((r) => r.data).catch(() => ({ publicDemo: false }));

export const getHistory = () =>
  api.get('/history').then((r) => r.data);

// ─── Cucumber BDD Reports ────────────────────────────────────────────────────

/** List all Cucumber runs */
export const listCucumberRuns = () =>
  api.get('/cucumber/runs').then((r) => r.data);

/** Get detailed results for a single Cucumber run */
export const getCucumberRun = (runId) =>
  api.get(`/cucumber/runs/${runId}`).then((r) => r.data);

/** Build the HTML report URL for a given run */
export const getCucumberReportUrl = (runId) =>
  `/api/cucumber/runs/${runId}/report`;

/** Build the download URL for a given run and format */
export const getCucumberDownloadUrl = (runId, format = 'json') =>
  `/api/cucumber/runs/${runId}/download?format=${format}`;

/** Build the screenshot URL for a failed scenario */
export const getCucumberScreenshotUrl = (runId, filename) =>
  `/api/cucumber/runs/${runId}/screenshot/${filename}`;

export default api;
