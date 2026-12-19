// Theme accessibility: the gallery fixture runs the corporate theme,
// so theme-specific contrast failures would otherwise ship unseen —
// the union green pair measured 4.26–4.48:1 (under AA) until the
// refinement Pass 6 review scanned the demo sites. The demo sites are
// the theme fixtures: one homepage per theme, axe-scanned here.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const THEME_PAGES = [
  ["corporate — Badger Gather", "/sites/badger-gather/index.html"],
  ["choir — Lakeshore Community Choir", "/sites/lakeshore-choir/index.html"],
  ["union — Campus Cycles Collective", "/sites/campus-cycles/index.html"],
  ["harbour — Harbourview Public Library", "/sites/harbourview-library/index.html"],
  ["spill — SPILL demo", "/sites/spill-demo/product.html"],
];

for (const [name, path] of THEME_PAGES) {
  test(`theme axe — ${name}`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response.status(), `${path} must exist — a 404 page would pass axe vacuously`).toBe(200);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations, results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join("; ")}`).join("\n")).toEqual([]);
  });
}
