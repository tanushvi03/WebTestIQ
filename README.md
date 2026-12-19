# ⚡ WebTestIQ — AI-Powered Web Quality & Accessibility Testing Platform

> B.E. Computer Science Engineering — Semester Project  
> Automation Testing · React · Node.js · Playwright · axe-core · Newman · OpenAI/Gemini

---

## What is WebTestIQ?

WebTestIQ is a self-developed, full-stack automation testing platform.  
A user enters any website URL and the platform automatically runs **UI**, **accessibility**, and **API** tests, then uses AI to explain every failure in plain language.

The project demonstrates **two levels of automation testing**:

| Level | What is tested | Tools used |
|-------|---------------|------------|
| 1 | External target websites | Playwright · axe-core · Newman |
| 2 | This platform itself | Playwright E2E suite · Newman API collection |

---

## Project Structure

```
Software testing project/
├── frontend/               React 18 app (port 3000)
│   └── src/
│       ├── pages/          LandingPage · LoginPage · DashboardPage
│       │                   TestingPage · ResultsPage · ReportsPage · HistoryPage
│       ├── components/     Layout (sidebar)
│       ├── hooks/          useAuth.js
│       └── services/       api.js (axios)
│
├── backend/                Node/Express API (port 5001)
│   └── src/
│       ├── routes/         test · results · reports · history
│       ├── services/       testOrchestrator · uiTester · accessibilityTester
│       │                   apiTester · aiAnalyzer
│       └── utils/          logger · validateUrl · storage
│
└── tests/
    ├── playwright/         Level 2 — E2E test suite for our own platform
    │   └── specs/          01-landing · 02-login · 03-dashboard · 04-url-input
    │                       05-testing-workflow · 06-results · 07-ai · 08-reports · 09-history
    └── newman/             Level 2 — API test collection for our own backend
        └── webtestiq-api-collection.json   (31 assertions across 14 requests)
```

---

## Quick Start

### 1. Install dependencies

```bash
# From the project root
npm run install:all
```

Or individually:
```bash
cd frontend  && npm install --legacy-peer-deps
cd backend   && npm install
cd tests/playwright && npm install
cd tests/newman     && npm install
```

### 2. Install Playwright browser (Chromium)

```bash
cd backend
npx playwright install chromium
```

### 3. Configure AI (optional)

Copy `backend/.env.example` to `backend/.env` and fill in your key:

```env
# Use OpenAI GPT-4o-mini
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...

# OR use Google Gemini 1.5 Flash
AI_PROVIDER=gemini
GEMINI_API_KEY=...

# OR use the built-in offline rule-based analysis (no key needed)
AI_PROVIDER=none
```

### 4. Start the backend

```bash
cd backend
npm start        # production
npm run dev      # development (nodemon auto-reload)
```

Backend runs on **http://localhost:5001**

### 5. Start the frontend

```bash
cd frontend
npm start
```

Frontend runs on **http://localhost:3000**

### 6. Open the app

Navigate to **http://localhost:3000**

Create an account with your email and a password (8+ characters), or click **Try the demo** to use the shared demo account. Each account sees only its own test runs, reports and history.

#### Accounts and storage

| Setting | What it does |
|---|---|
| `MONGODB_URI` | MongoDB connection string (e.g. a free MongoDB Atlas cluster). When set, accounts and results are stored there and survive restarts. When empty, they're kept as JSON files (`backend/data/users.json`, `backend/results/`), which is fine locally. |
| `JWT_SECRET` | Signs sign-in tokens. Set a long random value in production; without it a temporary one is used and everyone is signed out on restart. |
| `MAX_RESULTS_PER_USER` / `MAX_TOTAL_RESULTS` | MongoDB only: keep each account's newest 25 runs and 150 overall, so the free 512 MB tier doesn't fill up. |

Passwords are hashed with bcrypt; sign-in uses a 7-day JWT sent as `Authorization: Bearer …`. Screenshots are saved as JPEG and capped at about 6 MB per run (`SCREENSHOT_BUDGET_BYTES`) to stay well under MongoDB's 16 MB document limit.

---

## Deploy (Render, free plan)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/tanushvi03/WebTestIQ)

The repo ships a `Dockerfile` (Playwright image with Chromium, Express API and the built React app in one container) and a `render.yaml` Blueprint. Click the button, or in Render choose **New → Blueprint** and pick this repository.

The hosted copy runs with `PUBLIC_DEMO=true`, which turns on safety limits for a server that opens any URL a stranger types:

| Limit | Default | Env var |
|---|---|---|
| Only public websites (localhost, private, link-local and cloud-metadata addresses are refused, after DNS) | on | `PUBLIC_DEMO` |
| Tests running at the same time | 1 | `MAX_CONCURRENT_TESTS` |
| Tests per visitor IP per hour | 6 | `RATE_LIMIT_PER_HOUR` |
| Custom Newman `collectionPath` from the API | ignored | — |
| New accounts per IP per hour | 5 | `SIGNUP_LIMIT_PER_HOUR` |
| Sign-in attempts per IP per 15 min | 10 | `LOGIN_LIMIT_PER_15MIN` |

Notes: the free plan sleeps after ~15 min idle (the first visit then takes about a minute), has 512 MB of memory, and its disk is wiped on every restart or redeploy, so set `MONGODB_URI` (Render → service → Environment) to keep accounts and results; `JWT_SECRET` is generated by the Blueprint. AI analysis uses the offline rules unless you add `AI_PROVIDER` and an API key in Render's environment settings.

## Running Tests

### Level 2A — API Tests (Newman)

```bash
# Requires backend running on port 5001
npm run test:api
# or
node tests/newman/run-api-tests.js
```

Results are saved to `tests/newman/results/`.

```
14 requests · 31 assertions · all pass ✅
```

### Level 2B — E2E Tests (Playwright)

```bash
# Requires both backend (5001) AND frontend (3000) running
npm run test:e2e

# Run with browser window visible
npm run test:e2e:headed

# View HTML report after run
cd tests/playwright && npx playwright show-report
```

Test specs:

| File | What it covers |
|------|---------------|
| 01-landing.spec.js | Landing page, hero, feature cards, CTAs |
| 02-login.spec.js | Login validation, valid/invalid credentials, logout, auth guard |
| 03-dashboard.spec.js | Stat cards, sidebar nav, tip cards |
| 04-url-input.spec.js | URL validation, module checkboxes, disclaimer |
| 05-testing-workflow.spec.js | Full test run, stage progression, "View Results" |
| 06-results-dashboard.spec.js | Score banner, tabs, issues list |
| 07-ai-analysis.spec.js | AI Analysis tab, summary, recommendations |
| 08-reports.spec.js | Reports listing, navigation |
| 09-history.spec.js | History table, filters, row navigation |

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/api/health` | Health check |
| `POST` | `/api/auth/signup` | Create an account `{ name, email, password }` → `{ token, user }` |
| `POST` | `/api/auth/login` | Sign in `{ email, password }` → `{ token, user }` |
| `POST` | `/api/auth/demo` | Token for the shared demo account |
| `GET`  | `/api/auth/me` | The signed-in user |
| `POST` | `/api/test/start` | Start a new test session |
| `GET`  | `/api/test/status/:sessionId` | Poll test progress |
| `GET`  | `/api/results/:sessionId` | Fetch full test results |
| `GET`  | `/api/reports` | List all saved reports |
| `GET`  | `/api/reports/:sessionId` | Get one report |
| `GET`  | `/api/reports/:sessionId/export?format=html\|pdf` | Download a standalone HTML or PDF report |
| `GET`  | `/api/history` | List all test history entries |

Every endpoint under `/api/test`, `/api/results`, `/api/reports` and `/api/history` needs `Authorization: Bearer <token>` and only returns the signed-in account's runs (another account's session id gives 404).

### POST /api/test/start — Request body

```json
{
  "url": "https://example.com",
  "options": {
    "runUi":            true,
    "runAccessibility": true,
    "runLinks":         true,
    "runPerformance":   true,
    "runApi":           false
  }
}
```

### POST /api/test/start — Response (202 Accepted)

```json
{ "sessionId": "uuid-v4" }
```

---

## What each test run checks

| Stage | What it does | Tool |
|-------|--------------|------|
| Crawl | Visits up to 10 same-site pages; classifies each as public, login-required or error | Playwright |
| Broken links | Requests up to 150 links found while crawling (internal **and** external). 4xx/5xx/DNS failures = broken; 401/403/429/999 = blocked by the server (not counted as broken); >3 s = slow | Node `fetch` |
| UI | 8 checks: page load, title, links, buttons, image alt text, forms, inputs, console errors | Playwright |
| Accessibility | WCAG 2.0/2.1 A + AA and best-practice rules on up to 3 pages, with a screenshot per violation | axe-core |
| Keyboard | Presses Tab through the page like a keyboard-only user: reachability (2.1.1), keyboard traps (2.1.2), skip link (2.4.1), tab order (2.4.3), visible focus (2.4.7), focus not hidden | Playwright |
| Performance | TTFB, FCP, LCP, CLS, load time, request count and page weight, rated with Core Web Vitals thresholds | Playwright + browser Performance APIs |
| SEO | Title and meta description length, viewport, `lang`, one `<h1>`, heading order, `noindex`, canonical, Open Graph | Playwright |
| API (optional) | Smoke-tests common endpoints or a supplied Postman collection | Newman |
| AI analysis | Plain-language explanation and suggested fixes | OpenAI / Gemini / offline rules |

### Quality Score

Every category gets its own 0–100 score and a letter grade. The overall score is a weighted average of the categories that ran:

| Category | Weight | How it is scored |
|----------|--------|------------------|
| Accessibility | 30 | 100 minus a penalty per axe violation / failed keyboard check: critical 20, serious 12, moderate 6, minor 3 |
| UI | 20 | UI checks passed ÷ total |
| Performance | 20 | Weighted Web Vitals ratings (good = full points, needs improvement = half) |
| Links | 15 | 100 − 10 per broken link − 2 per slow link (max −10) |
| SEO | 10 | SEO checks passed ÷ total |
| API | 5 | Endpoints healthy ÷ total |

Grades: A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 50, F < 50.

### Demo target with known problems

`tests/fixtures/demo-site/` is a small, deliberately flawed site (broken links, a dead domain, focus-stealing link, no focus outlines, positive tabindex, missing alt text, low contrast, missing SEO tags) for demonstrating what WebTestIQ finds:

```bash
python3 -m http.server 8085 -d tests/fixtures/demo-site
# then test http://localhost:8085/index.html
```

---

## Complete Testing Workflow Demonstrated

```
BUILD PLATFORM
      ↓
INTEGRATE TOOLS  (Playwright · axe-core · Newman)
      ↓
    ┌─────────────────────┬─────────────────────┐
    ↓                     ↓
TEST OTHER WEBSITES   TEST OUR OWN PLATFORM
(Level 1)             (Level 2)
Playwright            Playwright E2E suite
axe-core              Newman API collection
Newman
    ↓                     ↓
    └─────────────────────┘
                 ↓
           TEST RESULTS
                 ↓
           AI ANALYSIS
                 ↓
       DASHBOARD + JSON REPORT
                 ↓
         BUG FIX → RETEST
```

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, React Router v6, Recharts, Axios |
| Backend | Node.js 18+, Express 4 |
| UI Automation | Playwright (Chromium headless) |
| Accessibility | axe-core + @axe-core/playwright |
| API Testing | Newman (Postman collections) |
| Keyboard, performance & SEO | Playwright (real keyboard input, browser Performance APIs) |
| Link checking | Node.js built-in `fetch` with concurrency limit |
| Report export | Standalone HTML; PDF rendered with Playwright `page.pdf()` |
| AI Analysis | OpenAI GPT-4o-mini / Google Gemini 1.5 Flash / Offline fallback |
| Accounts | bcrypt password hashes, JWT (jsonwebtoken) |
| Storage | MongoDB (production) or JSON files (local) |
| Logging | Winston |

---

## Important Notes

- The platform runs **predefined, general-purpose tests**. A URL alone cannot encode every business rule of an arbitrary website.
- For advanced scenarios, provide custom Playwright scripts, Postman collections, or test configuration.
- AI output is **advisory** — treat suggestions as starting points, not guaranteed root causes.
- Screenshots are captured on UI test failures and included in the JSON result.

---

*WebTestIQ — B.E. CSE Semester Project*
