/* Notes mode (15 November 2026): the notes actions behind the on-page editor's Notes segment.
 *   · the list lives in the versioned settings store under editor.notes, outside the content
 *     system, and every action is gated on content.edit — a supporter is refused;
 *   · notes are shared: a second editor reads the first editor's notes;
 *   · a note's author is stamped from the sign-in, never taken from the request, and a note keeps
 *     its first author, its creation time and its creation fingerprint when it is edited — the
 *     fingerprint is what the note is checked against, so editing a note must not clear it;
 *   · every write carries the loaded version and a stale one is refused, so two editors noting at
 *     once cannot silently drop each other's notes;
 *   · a malformed note is refused; removing a note that is not there is a not_found;
 *   · marking a note cleared keeps it in the list; Clear all empties the list.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";

const CASEY = "casey.kim@example.org";      // SPILL Technical Coordinator: content.edit
const PRIYA = "priya.natarajan@example.org"; // Associate Director: content.edit too
const ALEX = "alex.moreno@example.org";      // Student Supporter: no content.edit

let db, casey, priya, alex;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  casey = await sessionFor(CASEY); priya = await sessionFor(PRIYA); alex = await sessionFor(ALEX);
});
after(async () => { await db.close(); await closeAdmin(); });

const NOTE = {
  id: "ntest00000001", site: "spill",
  page: { name: "Home", route: "/" },
  anchor: { kind: "copy-key", id: "home.title", text: "Need to vent?", el: "page heading" },
  selector: "main h1.hero-title > span",
  pos: { dx: 0.9, dy: 0.2 },
  text: "Fictional note: check this heading against the sign-in pop-up.",
  author: "Forged Name",
  createdAt: "2026-11-15T07:00:00.000Z",
  fingerprint: "0123456789abcdef",
  state: "open", clearedAt: null,
};

test("the list starts empty, and a supporter is refused", async () => {
  const empty = await api("notesList", {}, { cookie: casey });
  assert.equal(empty.ok, true, JSON.stringify(empty));
  assert.deepEqual(empty.notes, []);
  assert.equal(empty.version, 0);
  assert.equal((await api("notesList", {}, { cookie: alex })).ok, false);
  assert.equal((await api("notesSave", { note: NOTE, version: 0 }, { cookie: alex })).ok, false);
});

test("saving stamps the real author, and the note is shared", async () => {
  const saved = await api("notesSave", { note: NOTE, version: 0 }, { cookie: casey });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(saved.version, 1);
  assert.equal(saved.notes.length, 1);
  assert.equal(saved.notes[0].author, "Casey Kim", "the author is the signed-in editor, not the request's word");
  const seenByPriya = await api("notesList", {}, { cookie: priya });
  assert.equal(seenByPriya.notes.length, 1);
  assert.equal(seenByPriya.notes[0].text, NOTE.text);
});

test("editing a note keeps its author, creation time and fingerprint", async () => {
  const edited = { ...NOTE, text: "Fictional note, reworded.", author: "Someone Else", createdAt: "2027-01-01T00:00:00.000Z", fingerprint: "fedcba9876543210" };
  const r = await api("notesSave", { note: edited, version: 1 }, { cookie: priya });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.notes[0].text, "Fictional note, reworded.");
  assert.equal(r.notes[0].author, "Casey Kim");
  assert.equal(r.notes[0].createdAt, NOTE.createdAt);
  assert.equal(r.notes[0].fingerprint, NOTE.fingerprint, "a reworded note does not clear itself");
});

test("a stale version is refused, and a malformed note is refused", async () => {
  const stale = await api("notesSave", { note: { ...NOTE, id: "ntest00000002" }, version: 0 }, { cookie: casey });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, "version.conflict");
  const badPrint = await api("notesSave", { note: { ...NOTE, id: "ntest00000003", fingerprint: "not-a-fingerprint" }, version: 2 }, { cookie: casey });
  assert.equal(badPrint.ok, false);
  assert.equal(badPrint.code, "request.invalid");
  const empty = await api("notesSave", { note: { ...NOTE, id: "ntest00000004", text: "  " }, version: 2 }, { cookie: casey });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, "request.invalid");
});

test("marking cleared keeps the note; removing deletes it; clear empties the list", async () => {
  const list = await api("notesList", {}, { cookie: casey });
  const cleared = await api("notesSave", { note: { ...list.notes[0], state: "cleared", clearedAt: "2026-11-15T08:00:00.000Z" }, version: list.version }, { cookie: casey });
  assert.equal(cleared.ok, true, JSON.stringify(cleared));
  assert.equal(cleared.notes[0].state, "cleared");
  assert.ok(cleared.notes[0].clearedAt);
  const removed = await api("notesRemove", { id: NOTE.id, version: cleared.version }, { cookie: casey });
  assert.equal(removed.ok, true, JSON.stringify(removed));
  assert.deepEqual(removed.notes, []);
  const again = await api("notesRemove", { id: NOTE.id, version: removed.version }, { cookie: casey });
  assert.equal(again.ok, false);
  assert.equal(again.code, "not_found");
  await api("notesSave", { note: { ...NOTE, id: "ntest00000005" }, version: removed.version }, { cookie: casey });
  const all = await api("notesList", {}, { cookie: casey });
  assert.equal(all.notes.length, 1);
  const wiped = await api("notesClear", { version: all.version }, { cookie: priya });
  assert.equal(wiped.ok, true, JSON.stringify(wiped));
  assert.deepEqual(wiped.notes, []);
});

test("the copied marker is the caller's own, and a supporter is refused it", async () => {
  assert.equal((await api("notesMarkCopied", { copied: {} }, { cookie: alex })).ok, false);
  const start = await api("notesList", {}, { cookie: casey });
  assert.deepEqual(start.notes, []);
  assert.deepEqual(start.copied, {}, "no marker before the first copy");
  const saved = await api("notesSave", { note: { ...NOTE, id: "ntest00000010" }, version: start.version }, { cookie: casey });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const marked = await api("notesMarkCopied", { copied: { ntest00000010: "0123456789abcdef" } }, { cookie: priya });
  assert.equal(marked.ok, true, JSON.stringify(marked));
  assert.deepEqual(marked.copied, { ntest00000010: "0123456789abcdef" });
  assert.deepEqual((await api("notesList", {}, { cookie: priya })).copied, { ntest00000010: "0123456789abcdef" },
    "the marker comes back with the list, so the editor can mark what is new");
  assert.deepEqual((await api("notesList", {}, { cookie: casey })).copied, {}, "one editor's marker is never another's");
});

test("a malformed marker is refused, and a later copy replaces the marker whole", async () => {
  const badHash = await api("notesMarkCopied", { copied: { ntest00000010: "not-a-hash" } }, { cookie: priya });
  assert.equal(badHash.ok, false);
  assert.equal(badHash.code, "request.invalid");
  const notMap = await api("notesMarkCopied", { copied: ["ntest00000010"] }, { cookie: priya });
  assert.equal(notMap.ok, false);
  assert.deepEqual((await api("notesList", {}, { cookie: priya })).copied, { ntest00000010: "0123456789abcdef" },
    "a refused marker changes nothing");
  const replaced = await api("notesMarkCopied", { copied: {} }, { cookie: priya });
  assert.equal(replaced.ok, true, JSON.stringify(replaced));
  assert.deepEqual((await api("notesList", {}, { cookie: priya })).copied, {}, "copying an empty block leaves an empty marker");
  const list = await api("notesList", {}, { cookie: casey });
  await api("notesClear", { version: list.version }, { cookie: casey });
});
