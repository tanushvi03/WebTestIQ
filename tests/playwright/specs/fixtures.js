/**
 * Playwright fixtures for the self-test suite.
 *
 * The API now requires sign-in, so the `request` fixture used by API tests is
 * replaced with one that sends the shared demo account's token. Runs started
 * through it belong to the demo account, which is also what the UI tests sign
 * into (loginAsDemoUser), so both see the same history.
 *
 * `anonRequest` is a request context with no token, for 401 checks.
 */
const base = require('@playwright/test');

const API = 'http://localhost:5001';
let tokenPromise = null;

function demoToken(playwright) {
  if (!tokenPromise) {
    tokenPromise = (async () => {
      const ctx = await playwright.request.newContext();
      const res = await ctx.post(`${API}/api/auth/demo`);
      if (!res.ok()) throw new Error(`Could not get a demo token: HTTP ${res.status()}`);
      const { token } = await res.json();
      await ctx.dispose();
      return token;
    })();
  }
  return tokenPromise;
}

const test = base.test.extend({
  request: async ({ playwright }, use) => {
    const ctx = await playwright.request.newContext({
      extraHTTPHeaders: { Authorization: `Bearer ${await demoToken(playwright)}` },
    });
    await use(ctx);
    await ctx.dispose();
  },
  anonRequest: async ({ playwright }, use) => {
    const ctx = await playwright.request.newContext();
    await use(ctx);
    await ctx.dispose();
  },
});

module.exports = { test, expect: base.expect, demoToken, API };
