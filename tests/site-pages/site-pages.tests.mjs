// Site-page rendered proof: every page of a consumer site, rendered at
// desktop and phone widths, compared against its stored visual baseline,
// plus the mechanical overflow check (overflow.mjs) at both widths.
//
// This extends the gallery's baseline pattern (tests/gallery.spec.mjs) to
// real site pages. It is driven by the site's manifest (site-pages.json in
// the site folder) and runs under site-pages.config.mjs — see README.md
// in this folder. A page's first accepted render becomes its baseline; a
// changed render fails until the baseline is deliberately re-accepted in
// a commit naming the visual change (tests/README.md baseline governance).
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { collectOverflow, formatFindings } from "./overflow.mjs";

const manifestPath = process.env.KIT_SITE_PAGES_MANIFEST;
if (!manifestPath) {
  test("site-pages — manifest configured", () => {
    throw new Error("KIT_SITE_PAGES_MANIFEST is not set. Run via site-pages.config.mjs — see tests/site-pages/README.md.");
  });
} else {
  const { site, pages } = JSON.parse(readFileSync(manifestPath, "utf8"));

  async function settle(page, url) {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("networkidle");
  }

  for (const p of pages) {
    const slug = p.replace(/\.html$/, "").replace(/\//g, "-");
    test(`${site}/${p} — visual baseline (desktop)`, async ({ page }) => {
      await settle(page, `/${p}`);
      await expect(page).toHaveScreenshot(`${site}-${slug}-desktop.png`, { fullPage: true, maxDiffPixelRatio: 0.01 });
    });
    test(`${site}/${p} — visual baseline (mobile)`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await settle(page, `/${p}`);
      await expect(page).toHaveScreenshot(`${site}-${slug}-mobile.png`, { fullPage: true, maxDiffPixelRatio: 0.01 });
    });
    for (const [label, viewport] of [["desktop", { width: 1280, height: 900 }], ["mobile", { width: 390, height: 844 }]]) {
      test(`${site}/${p} — no overflow (${label})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await settle(page, `/${p}`);
        const findings = await collectOverflow(page);
        expect(findings, formatFindings(findings)).toEqual([]);
      });
    }
  }
}
