/**
 * SPEC 02 — Accounts: sign up, sign in, demo, sign out, privacy
 *
 * Covers:
 *  - Page structure (sign in / create account switch, demo button)
 *  - Client-side validation (empty fields, bad email, short password)
 *  - Sign up → dashboard; duplicate email rejected
 *  - Sign in with correct / wrong password; unknown email
 *  - "Try the demo" button
 *  - Session persists across reload; sign out; auth guard
 *  - API: endpoints need a token; one user cannot see another user's runs
 */
const { test, expect, API } = require('./fixtures');

// Fresh test values for every run (local dev server only)
const uniq = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const PASSWORD = 'self-test-pass-123';
const newEmail = (tag) => `selftest-${tag}-${uniq}@example.com`;

/** Create an account via the API and return { email, token } */
async function apiSignup(request, tag) {
  const email = newEmail(tag);
  const res = await request.post(`${API}/api/auth/signup`, { data: { name: `Self test ${tag}`, email, password: PASSWORD } });
  expect(res.status()).toBe(201);
  return { email, token: (await res.json()).token };
}

async function fillSignIn(page, email, password) {
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type="submit"]').click();
}

test.describe('Login Page', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  // ── Page structure ──────────────────────────────────────────────────────────

  test('should render the sign-in form', async ({ page }) => {
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toHaveText(/sign in/i);
    await expect(page.locator('#demo-login-btn')).toBeVisible();
  });

  test('should no longer show a hard-coded admin password', async ({ page }) => {
    await expect(page.locator('body')).not.toContainText('admin123');
  });

  test('should switch to the create-account form', async ({ page }) => {
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.locator('#name')).toBeVisible();
    await expect(page.locator('#password')).toHaveAttribute('autocomplete', 'new-password');
    await expect(page.locator('button[type="submit"]')).toHaveText(/create account/i);
  });

  // ── Validation ──────────────────────────────────────────────────────────────

  test('should show errors when both fields are empty', async ({ page }) => {
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('#email-err')).toBeVisible();
    await expect(page.locator('#password-err')).toBeVisible();
  });

  test('should reject a badly formed email', async ({ page }) => {
    await fillSignIn(page, 'not-an-email', PASSWORD);
    await expect(page.locator('#email-err')).toContainText(/valid email/i);
  });

  test('should require a password of at least 8 characters on sign-up', async ({ page }) => {
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.locator('#name').fill('Short');
    await fillSignIn(page, newEmail('short'), 'abc');
    await expect(page.locator('#password-err')).toContainText(/8 characters/);
  });

  // ── Sign up ─────────────────────────────────────────────────────────────────

  test('should create an account and open the dashboard', async ({ page }) => {
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.locator('#name').fill('UI Signup');
    await fillSignIn(page, newEmail('ui'), PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10_000 });
    await expect(page.locator('.user-name')).toHaveText('UI Signup');
    // A brand-new account starts with no runs
    await expect(page.getByText('No test runs yet.')).toBeVisible();
  });

  test('should refuse a second account with the same email', async ({ page, anonRequest }) => {
    const { email } = await apiSignup(anonRequest, 'dup');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.locator('#name').fill('Dup');
    await fillSignIn(page, email.toUpperCase(), PASSWORD); // emails are case-insensitive
    await expect(page.locator('#email-err')).toContainText(/already exists/i);
    await expect(page).toHaveURL(/\/login/);
  });

  // ── Sign in ─────────────────────────────────────────────────────────────────

  test('should sign in with the right password', async ({ page, anonRequest }) => {
    const { email } = await apiSignup(anonRequest, 'signin');
    await fillSignIn(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10_000 });
  });

  test('should show an error for a wrong password', async ({ page, anonRequest }) => {
    const { email } = await apiSignup(anonRequest, 'wrongpw');
    await fillSignIn(page, email, 'wrong-password');
    await expect(page.locator('.form-error-banner')).toHaveText('Incorrect email or password.');
    await expect(page).toHaveURL(/\/login/);
  });

  test('should give the same error for an unknown email', async ({ page }) => {
    await fillSignIn(page, newEmail('ghost'), PASSWORD);
    // Same message, so the form doesn't reveal which emails have accounts
    await expect(page.locator('.form-error-banner')).toHaveText('Incorrect email or password.');
  });

  // ── Demo account ────────────────────────────────────────────────────────────

  test('"Try the demo" should open the shared demo account', async ({ page }) => {
    await page.locator('#demo-login-btn').click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10_000 });
    await expect(page.locator('.user-role')).toHaveText('Shared demo account');
  });

  // ── Session ─────────────────────────────────────────────────────────────────

  test('should stay signed in across a reload', async ({ page }) => {
    await page.locator('#demo-login-btn').click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('should return to /login after logout', async ({ page }) => {
    await page.locator('#demo-login-btn').click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.locator('[aria-label="Logout"]').click();
    await expect(page).toHaveURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('wt_token'))).toBeNull();
  });

  test('should send the user to sign in again when the token is invalid', async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem('wt_token', 'not-a-real-token');
      localStorage.setItem('wt_user', JSON.stringify({ name: 'Ghost', email: 'ghost@example.com' }));
    });
    await page.goto('/history');
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  // ── Auth guard ──────────────────────────────────────────────────────────────

  test('unauthenticated user should be redirected to /login from /dashboard', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('unauthenticated user should be redirected from /test', async ({ page }) => {
    await page.goto('/test');
    await expect(page).toHaveURL(/\/login/);
  });

});

test.describe('Accounts API', () => {

  test('test, results, reports and history need a token', async ({ anonRequest }) => {
    for (const path of ['/api/history', '/api/reports', '/api/results/abc12345', '/api/test/status/abc12345']) {
      expect((await anonRequest.get(`${API}${path}`)).status(), path).toBe(401);
    }
    const start = await anonRequest.post(`${API}/api/test/start`, { data: { url: 'https://example.com' } });
    expect(start.status()).toBe(401);
  });

  test('a forged token is rejected', async ({ anonRequest }) => {
    const res = await anonRequest.get(`${API}/api/history`, { headers: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.' } });
    expect(res.status()).toBe(401);
  });

  test('sign-up validates email and password on the server', async ({ anonRequest }) => {
    const bad = await anonRequest.post(`${API}/api/auth/signup`, { data: { name: 'X', email: 'nope', password: PASSWORD } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).fields.email).toBeTruthy();
    const short = await anonRequest.post(`${API}/api/auth/signup`, { data: { name: 'X', email: newEmail('api-short'), password: 'short' } });
    expect(short.status()).toBe(400);
    expect((await short.json()).fields.password).toBeTruthy();
  });

  test('a user cannot see another user\'s runs', async ({ anonRequest, request }) => {
    // `request` is the demo account; demo history has runs from the other specs
    const demoHistory = await (await request.get(`${API}/api/history`)).json();
    test.skip(demoHistory.length === 0, 'needs at least one saved run in the demo account');
    const theirs = demoHistory[0].sessionId;

    const { token } = await apiSignup(anonRequest, 'privacy');
    const auth = { headers: { Authorization: `Bearer ${token}` } };
    expect(await (await anonRequest.get(`${API}/api/history`, auth)).json()).toEqual([]);
    expect((await anonRequest.get(`${API}/api/results/${theirs}`, auth)).status()).toBe(404);
    expect((await anonRequest.get(`${API}/api/reports/${theirs}`, auth)).status()).toBe(404);
    expect((await anonRequest.get(`${API}/api/reports/${theirs}/export?format=html`, auth)).status()).toBe(404);
  });

});
