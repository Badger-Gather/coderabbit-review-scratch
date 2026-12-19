// Badger Gather backend journeys — the pay page and the register wizard
// running against the site's Netlify functions through the local harness
// (backend/harness.mjs) on the MOCK adapter: no Stripe account exists,
// and none is needed for these tests. The harness is booted here because
// the kit suite's shared web server is a static file server.
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../sites/badger-gather");
const BASE = "http://127.0.0.1:8941";
let server;

async function waitForHarness() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/billing.html`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("harness did not start");
}

test.beforeAll(async () => {
  server = spawn("node", ["backend/harness.mjs"], {
    cwd: SITE_DIR,
    env: { ...process.env, PORT: "8941" },
    stdio: "ignore",
  });
  await waitForHarness();
});

test.afterAll(() => { if (server) server.kill(); });

test("pay page — lookup finds the sample invoice and offers the hosted page", async ({ page }) => {
  await page.goto(`${BASE}/billing.html`);
  await expect(page.locator("#pay-not-live")).toBeVisible();
  await page.fill("#p-invoice", "BG-2027-0001");
  await page.fill("#p-email", "billing@badgersupports.example");
  await page.click("#pay-lookup-form button[type=submit]");
  await expect(page.locator("#pay-found")).toBeVisible();
  await expect(page.locator("[data-pay-total]")).toHaveText("$375.00");
  await expect(page.locator("[data-pay-continue]")).toHaveAttribute("href", /mock-pay\.html/);
});

test("pay page — a paid invoice stops with the already-paid state", async ({ page }) => {
  await page.goto(`${BASE}/billing.html`);
  await page.fill("#p-invoice", "BG-2026-0007");
  await page.fill("#p-email", "billing@lakeshorechoir.example");
  await page.click("#pay-lookup-form button[type=submit]");
  await expect(page.locator("#pay-paid")).toBeVisible();
});

test("pay page — an unknown pair gets the not-found state", async ({ page }) => {
  await page.goto(`${BASE}/billing.html`);
  await page.fill("#p-invoice", "BG-2027-9999");
  await page.fill("#p-email", "nobody@example.com");
  await page.click("#pay-lookup-form button[type=submit]");
  await expect(page.locator("#pay-notfound")).toBeVisible();
});

test("mock hosted page — simulate payment, then the lookup says paid", async ({ page }) => {
  await page.goto(`${BASE}/billing.html`);
  await page.fill("#p-invoice", "BG-2026-0011");
  await page.fill("#p-email", "billing@lakeshorestudentunion.example");
  await page.click("#pay-lookup-form button[type=submit]");
  await expect(page.locator("#pay-found")).toBeVisible();
  await page.click("[data-pay-continue]");
  await expect(page.locator("#mock-pay-h")).toBeVisible();
  await page.click("#mock-pay-simulate");
  await expect(page.locator("#mock-pay-done")).toBeVisible();
  await page.goto(`${BASE}/billing.html`);
  await page.fill("#p-invoice", "BG-2026-0011");
  await page.fill("#p-email", "billing@lakeshorestudentunion.example");
  await page.click("#pay-lookup-form button[type=submit]");
  await expect(page.locator("#pay-paid")).toBeVisible();
});

test("document center — sign in, see the customer's documents, download the agreement", async ({ page }) => {
  await page.goto(`${BASE}/documents.html`);
  await expect(page.locator("#docs-not-live")).toBeVisible();
  await page.fill("#d-customer", "badger-supports");
  await page.fill("#d-email", "billing@badgersupports.example");
  await page.click("#docs-signin-form button[type=submit]");
  await expect(page.locator("#docs-home")).toBeVisible();
  await expect(page.locator("[data-docs-customer]")).toHaveText("Badger Supports");
  await expect(page.locator("[data-docs-documents] li")).toHaveCount(3);
  await expect(page.locator("[data-docs-policies] li")).toHaveCount(3);
  await expect(page.locator("[data-docs-invoices] li")).toHaveCount(2);
  await expect(page.locator("[data-docs-invoices]")).toContainText("BG-2027-0001");
  await expect(page.locator("[data-docs-invoices]")).toContainText("$375.00");
  const downloadPromise = page.waitForEvent("download");
  await page.click('[data-doc-download="mou"]');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("badger-supports-mou.pdf");
  const invoiceDownloadPromise = page.waitForEvent("download");
  await page.click('[data-doc-download="invoice:BG-2027-0001"]');
  const invoiceDownload = await invoiceDownloadPromise;
  expect(invoiceDownload.suggestedFilename()).toBe("invoice-BG-2027-0001.pdf");
});

test("document center — a wrong pair gets the not-found state and no list", async ({ page }) => {
  await page.goto(`${BASE}/documents.html`);
  await page.fill("#d-customer", "badger-supports");
  await page.fill("#d-email", "wrong@example.com");
  await page.click("#docs-signin-form button[type=submit]");
  await expect(page.locator("#docs-notfound")).toBeVisible();
  await expect(page.locator("#docs-home")).toBeHidden();
});

test("document center — stored files are not reachable by a direct URL", async ({ page }) => {
  const res = await page.request.get(`${BASE}/netlify/functions/_lib/docstore/badger-supports/mou.pdf`);
  expect(res.status()).toBe(404);
});

test("register wizard — finishing records the interest and confirms", async ({ page }) => {
  await page.goto(`${BASE}/form.html`);
  await page.click("[data-wizard-open]");
  await page.fill("#r-org", "Lakeshore Community Choir");
  await page.fill("#r-name", "Priya Nair");
  await page.fill("#r-email", "priya@lakeshorechoir.example");
  await page.click("[data-wizard-next]");
  await page.click("[data-wizard-next]");
  await page.click("[data-wizard-finish]");
  await expect(page.locator("#register-sent")).toBeVisible();
});
