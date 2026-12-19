// Editor notes (editing/notes/): an editor can attach a note to the
// selected section of the page being edited, read every note on the
// site in one list, and mark a note done; the note persists across a
// reload (the demo's working copy, seeded from content/notes.json);
// and no note ever appears on a public page.
import { test, expect } from "@playwright/test";

const EDITOR = "/sites/badger-gather/editor.html";
const NOTE_TEXT = "Replace the Connect admin screen before launch.";

test("editor notes — add to a section, list, mark done, persists", async ({ page }) => {
  await page.goto(EDITOR);
  // The preview loads the homepage; wait for its sections, then select one.
  const firstSection = page.locator(".ed-listbtn").first();
  await expect(firstSection).toBeVisible();
  await firstSection.click();
  const sectionName = await page.locator("#ed-selname").textContent();

  await page.locator("#ed-note-text").fill(NOTE_TEXT);
  await page.locator("#ed-note-add").click();

  const note = page.locator("#ed-notes li", { hasText: NOTE_TEXT });
  await expect(note).toHaveCount(1);
  await expect(note).toContainText("index.html");
  await expect(note).toContainText(sectionName.trim());

  await note.getByRole("button", { name: "Mark done" }).click();
  await expect(note).toHaveAttribute("data-done", "true");

  // Reload: the note survives (local-storage working copy), still done.
  await page.reload();
  const after = page.locator("#ed-notes li", { hasText: NOTE_TEXT });
  await expect(after).toHaveCount(1);
  await expect(after).toHaveAttribute("data-done", "true");
});

test("editor notes — never shown to visitors", async ({ page }) => {
  await page.goto(EDITOR);
  await expect(page.locator(".ed-listbtn").first()).toBeVisible();
  await page.locator("#ed-note-text").fill(NOTE_TEXT);
  await page.locator("#ed-note-add").click();
  await expect(page.locator("#ed-notes li", { hasText: NOTE_TEXT })).toHaveCount(1);

  await page.goto("/sites/badger-gather/index.html");
  await expect(page.locator("body")).not.toContainText(NOTE_TEXT);
  await expect(page.locator("#ed-notes")).toHaveCount(0);
});
