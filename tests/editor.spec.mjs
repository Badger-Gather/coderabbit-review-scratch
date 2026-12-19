// Edit-layer workout: the kit's Tier 2 engine is the port of SPILL's
// production on-page editor (editing/edit-layer/), so this suite exercises
// the port the way the gallery suite exercises components — against a
// fixture page (tests/fixtures/edit-layer.html) whose backend is a route
// stub answering the contract in editing/EDIT-LAYER-CONTRACT.md.
//
// Assertions check RENDERED state, not just DOM presence: the failure this
// suite exists to never repeat is an editor that "works" in the DOM while
// rendering blank or spilling out of its panel (the retired demonstration,
// October 2026 — found by screenshot review, then by the site's owner).
// The panel's geometry and the page's own text staying visible are asserted
// outright, and a visual baseline pins the open panel.
import { test, expect } from "@playwright/test";

const PAGE = "/tests/fixtures/edit-layer.html";

/* The contract's endpoint, stubbed: saves publish live, except
   fixture-draft (held in the draft) and fixture-conflict (a stale
   baseVersion is answered 409 with the current text, until the save is
   retried against it). */
async function stubEndpoint(page) {
  await page.route("**/api/edit", async (route) => {
    const body = JSON.parse(route.request().postData() || "{}");
    if (body.action === "publish") return route.fulfill({ json: { published: true } });
    if (body.key === "fixture-conflict" && body.baseVersion !== "v2")
      return route.fulfill({ status: 409, json: { current: "Someone else’s words", version: "v2" } });
    if (body.key === "fixture-draft")
      return route.fulfill({ json: { version: "v2", state: "draft" } });
    return route.fulfill({ json: { version: "v2", state: "live" } });
  });
}

async function openEditor(page) {
  await page.goto(PAGE);
  await page.locator(".edit-fab").click();
  await page.locator(".edit-fab-item.is-primary").click();
  await expect(page.locator(".edit-bar")).toBeVisible();
}

test.beforeEach(async ({ page }) => { await stubEndpoint(page); });

test("edit layer — the pencil and its menu carry SPILL's words", async ({ page }) => {
  await page.goto(PAGE);
  const fab = page.locator(".edit-fab");
  await expect(fab).toBeVisible();
  await expect(fab).toHaveAttribute("aria-label", "Edit This Site");
  await fab.click();
  const menu = page.locator(".edit-fab-menu");
  await expect(menu).toBeVisible();
  await expect(menu.locator(".edit-fab-head")).toHaveText("Editing");
  await expect(menu.locator(".edit-fab-item.is-primary")).toContainText("Edit");
  await expect(menu.locator(".edit-fab-sub")).toHaveText("More Editing Tools");
  await expect(menu.locator("a.edit-fab-item")).toContainText("Website text");
});

test("edit layer — the panel renders, and the page under it stays rendered", async ({ page }) => {
  await openEditor(page);
  const bar = page.locator(".edit-bar");
  await expect(bar.locator(".edit-bar-title")).toHaveText("Editing Text");
  await expect(bar.locator(".edit-bar-status")).toHaveText("Draft: Nothing Unpublished");
  await expect(bar.getByRole("button", { name: "All Text (6)" })).toBeVisible();
  await expect(bar.locator(".edit-bar-help summary")).toHaveText("How This Works");
  /* Rendered geometry: the panel is a real box inside the viewport, and
     the page's own heading is still on screen beside it — the two halves
     of the October blank-preview failure. */
  const box = await bar.boundingBox();
  expect(box, "the panel must render as a box").not.toBeNull();
  expect(box.width).toBeGreaterThanOrEqual(300);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1280);
  const h1 = page.locator("h1");
  await expect(h1).toBeVisible();
  expect(await h1.boundingBox()).not.toBeNull();
  await expect(page).toHaveScreenshot("editor-panel-desktop.png", { maxDiffPixelRatio: 0.01 });
});

test("edit layer — click a text, change it, save: it is live", async ({ page }) => {
  await openEditor(page);
  await page.locator("h1").click();
  const dialog = page.locator(".edit-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("h2")).toHaveText("Change This Text");
  await expect(dialog).toContainText("Where: Home page");
  await expect(dialog).toContainText("fixture-title");
  await expect(dialog.locator(".badge")).toHaveText("Must have wording: a label, button or important information can’t be left empty.");
  const field = dialog.locator("#edit-value");
  await expect(field).toHaveValue("Websites and member systems");
  await field.fill("Websites, member systems, and support");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("h1")).toHaveText("Websites, member systems, and support");
  await expect(page.locator(".edit-sr-only")).toContainText("Saved and published");
});

test("edit layer — required wording cannot be emptied", async ({ page }) => {
  await openEditor(page);
  await page.locator("h1").click();
  const dialog = page.locator(".edit-dialog");
  await dialog.locator("#edit-value").fill("");
  await expect(dialog.locator(".field-error")).toContainText("Must have wording");
  await expect(dialog.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
});

test("edit layer — a conflict is shown, and their version can be taken", async ({ page }) => {
  await openEditor(page);
  await page.locator('[data-edit-key="fixture-conflict"]').click();
  const dialog = page.locator(".edit-dialog");
  await dialog.locator("#edit-value").fill("My newer words");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toContainText("Someone else changed this text while you were editing it. Their version:");
  await expect(dialog).toContainText("Someone else’s words");
  await dialog.getByRole("button", { name: "Use Their Version" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-edit-key="fixture-conflict"]')).toHaveText("Someone else’s words");
});

test("edit layer — keeping my version after a conflict saves against theirs", async ({ page }) => {
  await openEditor(page);
  await page.locator('[data-edit-key="fixture-conflict"]').click();
  const dialog = page.locator(".edit-dialog");
  await dialog.locator("#edit-value").fill("My newer words");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await dialog.getByRole("button", { name: "Keep My Version" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-edit-key="fixture-conflict"]')).toHaveText("My newer words");
});

test("edit layer — All Text lists what is not on screen too, and filters", async ({ page }) => {
  await openEditor(page);
  await page.locator(".edit-bar").getByRole("button", { name: "All Text (6)" }).click();
  const dialog = page.locator(".edit-dialog");
  await expect(dialog.locator("h2")).toHaveText("All Text");
  await expect(dialog).toContainText("Showing on the Page Now (5)");
  await expect(dialog).toContainText("A message that is not on the page right now");
  await dialog.locator("#edit-filter").fill("Hidden message");
  await expect(dialog.locator("li[data-search]:visible")).toHaveCount(1);
  await dialog.locator("#edit-filter").fill("");
  const row = dialog.locator("li[data-search]", { hasText: "Headline" });
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(page.locator(".edit-dialog h2")).toHaveText("Change This Text");
  await expect(page.locator(".edit-dialog #edit-value")).toHaveValue("Websites and member systems");
});

test("edit layer — a draft save counts in the panel until it is published", async ({ page }) => {
  await openEditor(page);
  await page.locator('[data-edit-key="fixture-draft"]').click();
  const dialog = page.locator(".edit-dialog");
  await dialog.locator("#edit-value").fill("A line whose saves wait in the draft, edited");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  const bar = page.locator(".edit-bar");
  await expect(bar.locator(".edit-bar-status")).toHaveText("Draft: 1 Unpublished Change(s)");
  await bar.getByRole("button", { name: /Review and Publish/ }).click();
  await expect(bar.locator(".edit-bar-status")).toHaveText("Draft: Nothing Unpublished");
});

test("edit layer — Preview mode uses the page; Stop Editing puts it away", async ({ page }) => {
  await openEditor(page);
  const bar = page.locator(".edit-bar");
  await bar.getByRole("button", { name: "Preview" }).click();
  await expect(page.locator("body")).toHaveClass(/edit-use/);
  await page.locator("h1").click();
  await expect(page.locator(".edit-dialog")).toHaveCount(0);
  await bar.getByRole("button", { name: /Stop Editing/ }).click();
  await expect(page.locator(".edit-bar")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/edit-on/);
});

test("edit layer — Notes mode annotates through the kit notes store", async ({ page }) => {
  await openEditor(page);
  const bar = page.locator(".edit-bar");
  await bar.getByRole("button", { name: "Notes" }).click();
  await expect(bar.locator(".edit-notes-box")).toBeVisible();
  await page.locator('[data-edit-key="fixture-lede"]').click();
  const dialog = page.locator(".edit-dialog");
  await expect(dialog.locator("h2")).toHaveText("Note 1");
  await dialog.locator("#note-text").fill("Check this paragraph with the owner.");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(bar.locator(".edit-notes-row")).toContainText("Notes (1)");
});

test("edit layer — on a phone the panel opens folded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);
  const bar = page.locator(".edit-bar");
  await expect(bar).toHaveClass(/is-min/);
  await expect(bar.locator(".edit-bar-body")).toBeHidden();
  await expect(bar.locator(".edit-bar-status")).toHaveText("Draft: Nothing Unpublished");
});
