// Badger Gather corporate site (built through the builder from the
// approved homepage study, 2026-12-04): every page loads with one h1
// and a clean axe scan; the homepage's composition pieces are present;
// the showcase tabs switch; the register wizard advances; the pay page
// asks for an invoice number and a billing email and carries no card
// fields — card numbers never pass through any site the kit builds.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const SITE = "/sites/badger-gather";
const PAGES = [
  "index.html", "products.html", "connect.html", "public-websites.html",
  "spill.html", "plans.html", "about.html", "form.html", "billing.html",
  "contact.html", "legal-centre.html", "terms.html", "privacy.html",
  "billing-terms.html", "documents.html",
];

for (const p of PAGES) {
  test(`badger-gather/${p} — loads, one h1, axe clean`, async ({ page }) => {
    await page.goto(`${SITE}/${p}`);
    await expect(page.locator("h1")).toHaveCount(1);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`).join("\n")).toEqual([]);
  });
}

test("badger-gather homepage — the approved composition is present", async ({ page }) => {
  await page.goto(`${SITE}/index.html`);
  await expect(page.locator(".k-hero-field__panel")).toHaveCount(1); // the red colour field
  await expect(page.locator(".k-board .k-pin")).toHaveCount(3); // the noticeboard
  await expect(page.locator(".k-numsteps__item")).toHaveCount(5); // how it works
  await expect(page.locator(".k-plan")).toHaveCount(2); // Standard + Extended
  await expect(page.locator(".k-cta--sunken")).toHaveCount(1); // the closing ask
});

test("badger-gather homepage — showcase tabs switch products", async ({ page }) => {
  await page.goto(`${SITE}/index.html`);
  await expect(page.locator("#show-panel-1")).toBeVisible();
  await page.locator("#show-tab-3").click();
  await expect(page.locator("#show-panel-3")).toBeVisible();
  await expect(page.locator("#show-panel-1")).toBeHidden();
});

test("badger-gather register — the wizard advances to its finish", async ({ page }) => {
  await page.goto(`${SITE}/form.html`);
  await page.getByRole("button", { name: "Start Wizard: Register Interest" }).click();
  await expect(page.locator("#register-wizard")).toBeVisible();
  await page.locator("[data-wizard-next]").click();
  await expect(page.locator('.k-wizard__panel[data-step="2"]')).toBeVisible();
  await page.locator("[data-wizard-next]").click();
  await expect(page.locator('.k-wizard__panel[data-step="3"]')).toBeVisible();
  await expect(page.locator("[data-wizard-finish]")).toBeVisible();
});

test("badger-gather pay — invoice number + billing email, no card fields", async ({ page }) => {
  await page.goto(`${SITE}/billing.html`);
  await expect(page.locator("#p-invoice")).toBeVisible();
  await expect(page.locator("#p-email")).toBeVisible();
  const cardish = page.locator('input[name*="card" i], input[id*="card" i], input[name*="cvc" i], input[autocomplete*="cc-"]');
  await expect(cardish).toHaveCount(0);
});
