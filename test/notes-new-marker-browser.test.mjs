/* The copied marker in the browser (17 November 2026): two editors on the home page.
 *   · the first editor (Casey, Technical Coordinator) pins a note;
 *   · the second editor (Priya, Associate Director) opens the editor and the note counts as new
 *     to her — "1 new" on the bar's Notes button, and a New badge on its row in the list —
 *     because her marker on the server is empty;
 *   · copying the notes from the list writes her marker (the note's id, with the hash of its
 *     words the browser computed): the count clears, and stays cleared when she reloads — the
 *     marker is on the server, not in her browser;
 *   · a note of her own never counts as new to her;
 *   · when the first editor rewords the note, it counts as new to her again — an edit keeps a
 *     note's creation time, so only its words say it changed.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw, sessionFor, api } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

const CASEY = "casey.kim@example.org";       // SPILL Technical Coordinator: content.edit
const PRIYA = "priya.natarajan@example.org"; // Associate Director: content.edit too

let db, site, casey, priya;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  await setSettingRaw("intake.enabled", true);   // the home page builds its form, as on the live site
  casey = await sessionFor(CASEY);
  priya = await sessionFor(PRIYA);
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

const wordHash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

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

const barNotesText = async (page) => (await page.locator(".edit-notes-row .edit-bar-wide").textContent()).trim();

async function barNotesTextIs(page, expected) {
  await page.waitForFunction((want) => document.querySelector(".edit-notes-row .edit-bar-wide")?.textContent.trim() === want, expected);
  return barNotesText(page);
}

async function editorPage(browser, cookie) {
  const s = await signedInPage(browser, cookie);
  await s.context.addCookies([{ name: "spill_editor", value: "1", url: site.origin, sameSite: "Lax" }]);
  s.hooks["/api/public/bundle"] = ({ fetch }) => rewritten(fetch, (j) => { j.announcements = []; });
  s.hooks["*"] = ({ action }) => action.startsWith("/api/public/wave/") ? { status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64") } : null;
  await s.page.goto(`${site.origin}/`);
  await s.page.locator(".edit-fab").waitFor();
  await openEditor(s.page);
  return s;
}

test("another editor's note is new until copied, and new again when reworded", { skip: skipUnless("chromium"), timeout: 180000 }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const a = await editorPage(browser, casey);
    await pinNote(a.page, "Fictional note from the first editor.");
    const saved = await api("notesList", {}, { cookie: casey });
    assert.equal(saved.notes.length, 1, JSON.stringify(saved));
    const noteId = saved.notes[0].id;

    const b = await editorPage(browser, priya);
    assert.equal(await barNotesTextIs(b.page, "Notes (1 · 1 new)"), "Notes (1 · 1 new)", "the bar carries the new count");
    await b.page.locator(".edit-notes-row .edit-bar-wide").click();
    await b.page.locator(".note-dialog .note-new-badge").waitFor();
    assert.equal(await b.page.locator(".note-dialog .note-new-badge").textContent(), "New");

    await b.page.locator(".note-dialog .edit-notes-copy").click();
    await b.page.waitForFunction(() => document.querySelector(".edit-notes-row .edit-bar-wide")?.textContent.trim() === "Notes (1)");
    assert.deepEqual((await api("notesList", {}, { cookie: priya })).copied,
      { [noteId]: wordHash("Fictional note from the first editor.") },
      "the copy left Priya's marker on the server: the note's id with the hash of its words");
    assert.deepEqual((await api("notesList", {}, { cookie: casey })).copied, {}, "Casey's own marker is untouched");

    await b.page.reload();
    await b.page.locator(".edit-fab").waitFor();
    await openEditor(b.page);
    assert.equal(await barNotesTextIs(b.page, "Notes (1)"), "Notes (1)", "the marker follows her across a reload");

    const mine = await api("notesSave", { note: { ...saved.notes[0], id: "ntest00000020", text: "Fictional note from the second editor." }, version: saved.version }, { cookie: priya });
    assert.equal(mine.ok, true, JSON.stringify(mine));
    await b.page.reload();
    await b.page.locator(".edit-fab").waitFor();
    await openEditor(b.page);
    assert.equal(await barNotesTextIs(b.page, "Notes (2)"), "Notes (2)", "her own note never counts as new to her");

    const list = await api("notesList", {}, { cookie: casey });
    const edited = await api("notesSave", { note: { ...list.notes.find((n) => n.id === noteId), text: "Fictional note from the first editor, reworded." }, version: list.version }, { cookie: casey });
    assert.equal(edited.ok, true, JSON.stringify(edited));
    await b.page.reload();
    await b.page.locator(".edit-fab").waitFor();
    await openEditor(b.page);
    assert.equal(await barNotesTextIs(b.page, "Notes (2 · 1 new)"), "Notes (2 · 1 new)", "reworded words count as new again");

    assert.deepEqual(a.errors.filter((e) => !e.startsWith("Failed to load resource")), []);
    assert.deepEqual(b.errors.filter((e) => !e.startsWith("Failed to load resource")), []);
    await a.context.unrouteAll({ behavior: "ignoreErrors" });
    await b.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally {
    const list = await api("notesList", {}, { cookie: casey }).catch(() => null);
    if (list) await api("notesClear", { version: list.version }, { cookie: casey }).catch(() => {});
    await browser.close();
  }
});
