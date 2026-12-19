// Site tests scaffold — copied from the kit harness pattern (tests/ in the kit).
// Journeys for THIS site's real workflows belong here; the kit's gallery
// suite covers the components. Run: npx playwright test (see kit tests/README.md).
import { test, expect } from "@playwright/test";
test("home page loads and has one h1", async ({ page }) => {
  await page.goto("/product.html");
  await expect(page.locator("h1")).toHaveCount(1);
});
