/* Notes only in the browser (24 November 2026), on the home page. Coordinators could add notes
 * at the server from 23 November but never saw the pencil, which was gated on content.edit.
 * Since 25 November 2026 the pencil is also the short way in (the owner's direction: one click
 * on the circle, one click into notes): a notes-only person's pencil has no menu at all and
 * opens the layer with Notes already on, and an editor's menu carries a Notes entry beside
 * Edit that opens the layer the same way.
 * Signed in as the seeded Membership Coordinator (no content.edit):
 *   · the pencil shows, and one click on it opens the layer — no menu in between;
 *   · the layer it opens is Notes alone: no Edit or Preview segment, no All Text list, no
 *     publish link, no page states — and Notes is already on;
 *   · clicking the big heading drops pin 1 and opens the note editor; Save
 *     stores the note through the notes actions, stamped with her name, and the pin stays;
 *   · the notes list opens from the bar and reads the note back, with no Clear all offered;
 *   · the pin opens the note read-only: the field is disabled, with no Save and no Remove —
 *     editing and removing stay editors only.
 * And the two ends of the rule: a Student Supporter gets no pencil at all, and an editor's
 * bar is unchanged (Edit, Preview and Notes segments).
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

const MORGAN = "morgan.lee@example.org";   // SPILL Membership Coordinator: notes.add; her content caps are removed in the test (see below)
const CASEY = "casey.kim@example.org";     // SPILL Technical Coordinator: content.edit
const ALEX = "alex.moreno@example.org";    // Student Supporter: neither

let db, site, morgan, casey, alex;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  await setSettingRaw("intake.enabled", true);   // the home page builds its form, as on the live site
  morgan = await sessionFor(MORGAN); casey = await sessionFor(CASEY); alex = await sessionFor(ALEX);
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

async function pageFor(browser, cookie) {
  const s = await signedInPage(browser, cookie);
  await s.context.addCookies([{ name: "spill_editor", value: "1", url: site.origin, sameSite: "Lax" }]);
  s.hooks["/api/public/bundle"] = ({ fetch }) => rewritten(fetch, (j) => { j.announcements = []; });
  s.hooks["*"] = ({ action }) => action.startsWith("/api/public/wave/") ? { status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64") } : null;
  return s;
}

test("a coordinator gets the pencil and a notes-only layer", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  // Since the grants ruling (6 December 2026) a Membership Coordinator holds the content area
  // whole and is an editor; a notes-only coordinator is one whose content caps Operations has
  // removed, so the test removes them in the setting and restores it after.
  await setSettingRaw("roles.permissions", { membership_coordinator: { remove: ["content.edit", "content.publish"] } });
  const browser = await playwright.chromium.launch();
  try {
    const s = await pageFor(browser, morgan);
    const { page, errors } = s;
    const bad = [];
    page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("challenges.cloudflare.com")) bad.push(`${r.status()} ${r.url()}`); });
    await page.goto(`${site.origin}/`);
    await page.locator(".edit-fab").waitFor();

    // One click on the pencil opens the layer itself: no Editing menu stands in between.
    await page.locator(".edit-fab").click();
    await page.locator(".edit-bar").waitFor();
    assert.equal(await page.locator(".edit-fab-menu").count(), 0, "no Editing menu for a notes-only coordinator");

    // The bar is Notes alone: one segment, and it is the Notes segment.
    assert.equal(await page.locator(".edit-bar .segmented-btn").count(), 1, "no Edit or Preview segment");
    assert.equal(await page.locator(".edit-bar .segmented-btn.edit-notes-segment").count(), 1);
    assert.equal(await page.locator(".edit-bar .edit-bar-actions > .edit-bar-wide").count(), 0, "no All Text list button");
    assert.equal(await page.locator(".edit-bar a[href*='#/content']").count(), 0, "no publish link");
    assert.equal(await page.locator(".edit-bar .edit-bar-status").count(), 0, "no draft state line");
    assert.equal(await page.locator(".edit-bar #edit-state").count(), 0, "no page states");

    // Notes is already on, and a pin dropped on the heading.
    await page.locator(".edit-notes-box:not([hidden])").waitFor();
    assert.equal(await page.locator(".edit-notes-segment").getAttribute("aria-pressed"), "true", "Notes is on from the pencil click");
    await page.locator('[data-copy="home.title"]').click();
    await page.locator(".note-dialog #note-text").waitFor();
    await page.locator("#note-text").fill("Fictional note from the Membership Coordinator.");
    await page.locator(".note-dialog").getByRole("button", { name: "Save", exact: true }).click();
    await page.locator(".note-pin").waitFor();
    assert.equal(await page.locator(".note-pin").textContent(), "1");

    // The note is stored, stamped with her name, and she can read it back herself.
    const listed = await api("notesList", {}, { cookie: morgan });
    assert.equal(listed.notes.length, 1, JSON.stringify(listed));
    assert.equal(listed.notes[0].author, "Morgan Lee");
    assert.equal(listed.notes[0].text, "Fictional note from the Membership Coordinator.");

    // The list opens from the bar and reads the note back; Clear all is not offered.
    await page.locator(".edit-notes-box .edit-bar-wide").click();
    await page.locator(".note-dialog").waitFor();
    assert.ok((await page.locator(".note-dialog").textContent()).includes("Fictional note from the Membership Coordinator."));
    assert.equal(await page.locator(".note-dialog").getByRole("button", { name: "Clear all", exact: true }).count(), 0, "no Clear all for a notes-only reader");
    await page.locator(".note-dialog").getByRole("button", { name: "Close", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".note-dialog"));

    // The pin opens the note read-only: disabled words, no Save, no Remove — Done closes it.
    await page.locator(".note-pin").click();
    await page.locator(".note-dialog #note-text").waitFor();
    assert.equal(await page.locator("#note-text").isDisabled(), true, "an existing note is read, not edited");
    assert.equal(await page.locator("#note-text").inputValue(), "Fictional note from the Membership Coordinator.");
    assert.equal(await page.locator(".note-dialog").getByRole("button", { name: "Save", exact: true }).count(), 0);
    assert.equal(await page.locator(".note-dialog").getByRole("button", { name: "Remove", exact: true }).count(), 0);
    await page.locator(".note-dialog").getByRole("button", { name: "Done", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".note-dialog"));

    assert.deepEqual(bad, []);
    assert.deepEqual(errors.filter((e) => !e.startsWith("Failed to load resource")), []);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally {
    await api("notesClear", { version: (await api("notesList", {}, { cookie: casey })).version }, { cookie: casey }).catch(() => {});
    await browser.close();
    await setSettingRaw("roles.permissions", {});
  }
});

test("a supporter gets no pencil, and an editor's bar is unchanged", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await pageFor(browser, alex);
    await s.page.goto(`${site.origin}/`);
    // The public page asks the server (the me call editorSignedIn makes) and shows nothing.
    await s.page.waitForTimeout(2000);
    assert.ok(s.log.some((x) => x.action === "me"), "the page asked who is signed in");
    assert.equal(await s.page.locator(".edit-fab").count(), 0, "no pencil for a Student Supporter");
    await s.context.unrouteAll({ behavior: "ignoreErrors" });

    const e = await pageFor(browser, casey);
    await e.page.goto(`${site.origin}/`);
    await e.page.locator(".edit-fab").waitFor();
    // The editor's menu carries a Notes entry beside Edit, opening the layer with Notes on.
    await e.page.locator(".edit-fab").click();
    await e.page.locator(".edit-fab-menu button.edit-fab-item", { hasText: "Notes" }).click();
    await e.page.locator(".edit-bar").waitFor();
    await e.page.locator(".edit-notes-box:not([hidden])").waitFor();
    assert.equal(await e.page.locator(".edit-notes-segment").getAttribute("aria-pressed"), "true", "Notes is on from the menu's Notes entry");
    await e.page.locator(".edit-bar-exit").click();
    await e.page.waitForFunction(() => !document.querySelector(".edit-bar"));
    // The plain Edit path is unchanged.
    await e.page.locator(".edit-fab").click();
    await e.page.locator(".edit-fab-item.is-primary").click();
    await e.page.locator(".edit-bar").waitFor();
    assert.equal(await e.page.locator(".edit-bar .segmented-btn").count(), 3, "Edit, Preview and Notes, as before");
    assert.equal(await e.page.locator(".edit-bar a[href*='#/content']").count(), 1, "the publish link is still there for an editor");
    await e.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally {
    await browser.close();
  }
});
