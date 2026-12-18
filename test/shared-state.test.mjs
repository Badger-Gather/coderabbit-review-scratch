/* The shared-state note (netlify/lib/shared-state.mjs; Netlify credit cut, 2026-12-08). The Directory
 * and the announcement rows are the same for every reader, so they are served from one note in the
 * published store and the database is only asked again once the note is an hour old — a Netlify
 * database sleeps after five idle minutes, and these reads alone used to keep it awake. A write
 * through the site empties the note at once, so nobody sees a stale answer after a change; a write
 * made straight in the database is picked up at the hourly refresh. Nothing personal and nothing
 * about a case is ever in the note. An in-memory store and clock stand in for Netlify Blobs.
 * Fictional data only. */

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, personId } from "./helpers.mjs";
import { DEFAULT_ANNOUNCEMENTS } from "../site/shared/announcements.mjs";

const SUPPORTER = "alex.moreno@example.org";
const TECH = "casey.kim@example.org";
const HOUR = 60 * 60 * 1000;

function memoryStore() {
  const m = new Map();
  return {
    async get(key) { return m.has(key) ? JSON.parse(m.get(key)) : null; },
    async setJSON(key, value) { m.set(key, JSON.stringify(value)); return { modified: true }; },
    raw: (key) => (m.has(key) ? JSON.parse(m.get(key)) : null),
  };
}

let db, dba, directory, announcementsFor, setSetting, suspend, restore, useSharedState;
let store, clock;
const T0 = Date.parse("2026-12-08T12:00:00Z");

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  dba = await (await import("../netlify/lib/db.mjs")).getAdapter();
  ({ directory } = await import("../netlify/lib/domain/directory.mjs"));
  ({ announcementsFor } = await import("../netlify/lib/announcements.mjs"));
  ({ setSetting } = await import("../netlify/lib/settings.mjs"));
  ({ suspend, restore } = await import("../netlify/lib/domain/suspension.mjs"));
  ({ useSharedState } = await import("../netlify/lib/shared-state.mjs"));
});
beforeEach(() => {
  store = memoryStore();
  clock = T0;
  useSharedState({ store, now: () => clock });
});
after(async () => { useSharedState(); await db.close(); await closeAdmin(); });

const names = (list) => list.map((p) => p.name);
const ids = (list) => list.map((a) => a.id);

test("a held Directory stands when a row changes behind the site's back, and picks the change up at the hourly refresh", async () => {
  const first = await directory(dba);
  assert.ok(names(first).includes("Alex"), "the supporter is listed");
  // The note carries only what the Directory itself shows — no case, no readiness, nothing personal.
  const note = store.raw("shared-state");
  assert.deepEqual(Object.keys(note).sort(), ["announcements", "at", "directory", "onBreak", "schema"]);
  assert.deepEqual(Object.keys(note.directory[0]).sort(), ["email", "id", "isTest", "name", "photo", "pronouns", "roles"]);

  await sql(`UPDATE people SET name = 'Zelda Moreno', preferred_name = 'Zelda' WHERE lower(email) = $1`, [SUPPORTER]);
  const held = await directory(dba);
  assert.ok(names(held).includes("Alex") && !names(held).includes("Zelda"), "within the hour the held answer stands");
  clock += HOUR + 1;
  const refreshed = await directory(dba);
  assert.ok(names(refreshed).includes("Zelda") && !names(refreshed).includes("Alex"), "after the hour the change is picked up");
});

test("a break switched in Settings is on the very next announcement read", async () => {
  const tech = await personId(TECH);
  // The break announcement switched on, as an editor would save it before a break.
  const list = DEFAULT_ANNOUNCEMENTS.map((a) => ({ ...a, on: a.id === "on-break" ? true : a.on, link: a.link && { ...a.link } }));
  await setSetting(dba, "announcements", list, { actorId: tech, reason: "fictional break coming" });
  assert.deepEqual(ids(await announcementsFor(dba, "site")), ["in-development", "how-it-works"]);
  await setSetting(dba, "intake.break", true, { actorId: tech, reason: "fictional break" });
  assert.deepEqual(ids(await announcementsFor(dba, "site")), ["in-development", "on-break"], "no wait for the hour");
  await setSetting(dba, "intake.break", false, { actorId: tech, reason: "fictional break over" });
  assert.deepEqual(ids(await announcementsFor(dba, "site")), ["in-development", "how-it-works"]);
});

test("announcements saved in Settings are on the very next read, and each read still judges surface and audience for itself", async () => {
  const tech = await personId(TECH);
  const note = { id: "fictional-note", on: true, style: "banner", where: "portal", when: "always", look: "plain",
    who: "supporters", title: "A Fictional Note", body: "Fictional words for staff.", link: null };
  const list = [...DEFAULT_ANNOUNCEMENTS.map((a) => ({ ...a, link: a.link && { ...a.link } })), note];
  await setSetting(dba, "intake.break", false, { actorId: tech, reason: "fictional" });
  await announcementsFor(dba, "site");   // the note in the store now stands
  await setSetting(dba, "announcements", list, { actorId: tech, reason: "fictional note" });
  assert.deepEqual(ids(await announcementsFor(dba, "portal", ["supporters"])), ["fictional-note"], "the saved words, at once");
  assert.deepEqual(ids(await announcementsFor(dba, "portal", ["staff"])), [], "not for coordinators");
  assert.deepEqual(ids(await announcementsFor(dba, "site")), ["in-development", "how-it-works"], "never on the website");
});

test("a suspension takes a person out of the Directory on the very next read, and a restore puts them back", async () => {
  const actor = { personId: await personId(TECH) };
  const alex = await personId(SUPPORTER);
  assert.ok((await directory(dba)).some((p) => p.id === alex), "listed before");
  await suspend(dba, actor, alex);
  assert.ok(!(await directory(dba)).some((p) => p.id === alex), "gone at once, not at the hour");
  await restore(dba, actor, alex);
  assert.ok((await directory(dba)).some((p) => p.id === alex), "back at once");
});

test("with no store, the reads are the live reads they always were", async () => {
  useSharedState({ store: null, now: () => clock });
  await sql(`UPDATE people SET preferred_name = 'Alexandra' WHERE lower(email) = $1`, [SUPPORTER]);
  assert.ok(names(await directory(dba)).includes("Alexandra"), "a behind-the-back change shows at once");
  await sql(`UPDATE people SET preferred_name = 'Alex' WHERE lower(email) = $1`, [SUPPORTER]);
});
