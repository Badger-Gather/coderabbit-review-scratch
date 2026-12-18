/* Notes mode in the browser (15 November 2026), on the home page, signed in as the seeded
 * Technical Coordinator (content.edit):
 *   · the pencil opens the on-page editor; its bar carries the Notes segment under Edit/Preview;
 *   · with Notes on, clicking the big heading drops pin 1 and opens the note editor; Save stores
 *     the note through the notes actions, with the author stamped by the server;
 *   · the pin opens the same editor, and Remove takes the note away;
 *   · after the heading's words are changed and the editor is reopened, the note has cleared
 *     itself: no pin, the panel shows "1 cleared", and the stored note is marked cleared — not
 *     deleted.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

const CASEY = "casey.kim@example.org";
let db, site, cookie;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  await setSettingRaw("intake.enabled", true);   // the home page builds its form, as on the live site
  cookie = await sessionFor(CASEY);
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

async function setWords(key, value) {
  const { digest } = await import("../netlify/lib/content.mjs");
  const state = await api("editor.state", { scope: "site" }, { cookie });
  const result = await api("editor.save", { scope: "site", changes: { [key]: { value, base: digest(state.published.data[key] ?? null) } } }, { cookie });
  assert.equal(result.ok, true, JSON.stringify(result));
}

async function openEditor(page) {
  await page.locator(".edit-fab").click();
  await page.locator(".edit-fab-item.is-primary").click();
  await page.locator(".edit-bar").waitFor();
  await page.locator(".edit-notes-segment").click();
  await page.locator(".edit-notes-box:not([hidden])").waitFor();
}

async function pinNote(page, words) {
  await page.locator('[data-copy="home.title"]').click();
  await page.locator(".note-dialog #note-text").waitFor();
  await page.locator("#note-text").fill(words);
  await page.locator(".note-dialog").getByRole("button", { name: "Save", exact: true }).click();
  await page.locator(".note-pin").waitFor();
}

test("pin, remove, and auto-clear when the words change", { skip: skipUnless("chromium"), timeout: 120000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, cookie);
    await s.context.addCookies([{ name: "spill_editor", value: "1", url: site.origin, sameSite: "Lax" }]);
    s.hooks["/api/public/bundle"] = ({ fetch }) => rewritten(fetch, (j) => { j.announcements = []; });
    s.hooks["*"] = ({ action }) => action.startsWith("/api/public/wave/") ? { status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64") } : null;
    const { page, errors } = s;
    // The form's Turnstile iframe loads from Cloudflare and cannot answer in the rig; it is the
    // one outside resource the page asks for. Local failures and page errors still count.
    const bad = [];
    page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("challenges.cloudflare.com")) bad.push(`${r.status()} ${r.url()}`); });
    await page.goto(`${site.origin}/`);
    await page.locator(".edit-fab").waitFor();
    await openEditor(page);

    await pinNote(page, "Fictional note about the heading.");
    assert.equal(await page.locator(".note-pin").textContent(), "1");
    const listed = await api("notesList", {}, { cookie });
    assert.equal(listed.notes.length, 1, JSON.stringify(listed));
    assert.equal(listed.notes[0].author, "Casey Kim");
    assert.equal(listed.notes[0].anchor.id, "home.title");
    assert.equal(listed.notes[0].anchor.el, "page heading");

    await page.locator(".note-pin").click();
    await page.locator(".note-dialog").getByRole("button", { name: "Remove", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".note-pin"));
    assert.equal((await api("notesList", {}, { cookie })).notes.length, 0);

    await pinNote(page, "Second fictional note about the heading.");
    await setWords("home.title", "Need to vent, fictional edit?");
    await page.locator(".edit-bar-exit").click();
    await page.waitForFunction(() => !document.querySelector(".edit-bar"));
    await openEditor(page);
    await page.locator(".edit-notes-cleared:not([hidden])").waitFor();
    assert.match(await page.locator(".edit-notes-cleared").textContent(), /1 cleared/);
    assert.equal(await page.locator(".note-pin").count(), 0);
    const after = await api("notesList", {}, { cookie });
    assert.equal(after.notes.length, 1, "a cleared note is marked, not deleted");
    assert.equal(after.notes[0].state, "cleared");
    assert.deepEqual(bad, []);
    assert.deepEqual(errors.filter((e) => !e.startsWith("Failed to load resource")), []);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally {
    await setWords("home.title", null).catch(() => {});
    await api("notesClear", { version: (await api("notesList", {}, { cookie })).version }, { cookie }).catch(() => {});
    await browser.close();
  }
});
