// Site smoke test. This site's full journeys — every page's axe scan,
// the homepage composition, the showcase tabs, the register wizard, the
// pay page's no-card-fields rule, and the editor-notes feature — live in
// the kit suite: tests/badger-gather.spec.mjs and tests/notes.spec.mjs in
// the badger-gather-kit repo (run there: npx playwright test). This file
// is the site's own minimal check, kept so the site folder carries one.
//
// Rendered proof (per-page visual baselines + the overflow check) is the
// kit's site-page rig, tests/site-pages/ in the kit repo, driven by this
// site's site-pages.json — run it against this folder as part of the
// site's test pass (command in tests/site-pages/README.md).
import { test, expect } from "@playwright/test";
test("home page loads and has one h1", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator("h1")).toHaveCount(1);
});
