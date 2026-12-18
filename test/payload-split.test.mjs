/* The two payload giants in stamped sets (the speed fix, 26 November 2026):
 * tutorial.scenes serves one tutorial's scenes at a time and editor.definitions serves
 * the set the open screen needs, each under a version stamp that answers "unchanged"
 * while it still matches. The sets must add up to the old whole replies — every scene
 * of the fictional person a tutorial walks as, every field of the screen a tab draws —
 * and a wording publish, which moves no definition and no recording, must move neither
 * stamp: the affected thing (editor.state's published data) travels on its own call. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";

const EDITOR = "casey.kim@example.org";      // a content editor
const SUPPORTER = "alex.moreno@example.org";        // any signed-in person may open a tutorial
let db, ed, sup;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); ed = await sessionFor(EDITOR); sup = await sessionFor(SUPPORTER); });
after(async () => { await db.close(); await closeAdmin(); });

test("tutorial.scenes: one tutorial at a time, stamped", async () => {
  const full = await api("tutorial.scenes", {}, { cookie: sup });
  assert.equal(full.ok, true, JSON.stringify(full).slice(0, 200));
  assert.ok(full.version, "the whole reply carries its stamp");
  assert.ok(Object.keys(full.scenes).length > 30, "the whole recording is the old shape");

  // The SPILL tutorial's stops name these scenes (portal/tutorials.js); its person is the
  // Response Coordinator, so every scene of that person travels, and no one else's.
  const stops = ["case-screen", "case-offer", "case-track", "case-review", "case-package", "case-preview", "case-approved"];
  const one = await api("tutorial.scenes", { scenes: stops }, { cookie: sup });
  assert.equal(one.ok, true, JSON.stringify(one).slice(0, 200));
  assert.equal(one.version, full.version, "one stamp for the one recording");
  for (const id of stops) assert.ok(one.scenes[id], `the tutorial's own scene ${id} is served`);
  const roles = new Set(Object.values(one.scenes).map((s) => s.role));
  assert.deepEqual([...roles], ["rc"], "only the walked person's scenes travel");
  for (const [id, s] of Object.entries(full.scenes)) if (s.role === "rc") assert.ok(one.scenes[id], `the fallback scene ${id} is served`);
  assert.deepEqual(Object.keys(one.roles), ["rc"], "only the walked person's role travels");
  assert.equal(one.shared, undefined, "a tutorial that never opens the editor is not sent the shared answers");
  // The size guard measures this payload directly, not as a share of the whole: the
  // re-record (27 November 2026) shrank the whole recording from 4,203,773 to 1,582,507
  // bytes while this payload stayed ~437 KB, so a share of the whole moves when the
  // whole changes, not when this call sends more. The ceiling is 512 KiB: the payload
  // measured on the re-recorded set (436,787 bytes) plus about 20% headroom, and far
  // under the whole recording, so a payload that starts carrying other people's scenes
  // or the whole recording still fails here.
  const oneBytes = JSON.stringify(one).length;
  assert.ok(oneBytes < 512 * 1024, `one tutorial's payload is ${oneBytes} bytes, over the 512 KiB ceiling`);

  const again = await api("tutorial.scenes", { scenes: stops, knownVersion: one.version }, { cookie: sup });
  assert.equal(again.unchanged, true, "the held stamp is answered 'unchanged'");
  assert.equal(again.scenes, undefined, "no scenes travel with the short answer");

  const stale = await api("tutorial.scenes", { scenes: stops, knownVersion: "stale" }, { cookie: sup });
  assert.equal(stale.unchanged, undefined, "a stamp that does not match is not answered 'unchanged'");
  assert.ok(stale.scenes, "a stamp that does not match gets the set again");

  // The Website & Email tutorial walks the editor screens: the shared answers travel with it.
  const content = await api("tutorial.scenes", { scenes: ["content-site", "content-email"] }, { cookie: sup });
  assert.ok(Array.isArray(content.shared) && content.shared.length, "the editor tutorial is sent the shared answers");
});

test("editor.definitions: sets by scope, stamped, adding up to the whole", async () => {
  const all = await api("editor.definitions", {}, { cookie: ed });
  assert.equal(all.ok, true, JSON.stringify(all).slice(0, 200));
  assert.ok(all.version, "the whole set carries its stamp");
  const allKeys = new Set(all.fields.map((f) => f.key));
  assert.ok(allKeys.size > 10000, "the whole set is the old whole set");

  const base = await api("editor.definitions", { set: "base" }, { cookie: ed });
  assert.ok(base.fields.every((f) => f.key.startsWith("editor.") || f.key === "portal.close"), "the base set is the editor's own words");
  assert.ok(base.screens.length > 0, "the base set carries the screens list");
  assert.ok(JSON.stringify(base).length < JSON.stringify(all).length / 10, "the base set is a small fraction of the whole");

  const home = await api("editor.definitions", { set: "screen:home" }, { cookie: ed });
  assert.ok(home.fields.some((f) => f.key === "home.title"), "the screen's own fields travel");
  assert.ok(home.fields.some((f) => f.key === "meta.home.title.label"), "the screen's name-and-help fields travel");
  assert.ok(!home.fields.some((f) => f.key === "ops.heading"), "another screen's fields do not travel");
  assert.notEqual(home.version, base.version, "each set carries its own stamp");

  // Every screen's set together holds every field the whole set holds.
  const union = new Set(base.fields.map((f) => f.key));
  for (const s of all.screens) {
    const part = await api("editor.definitions", { set: `screen:${s.id}` }, { cookie: ed });
    assert.equal(part.ok, true, `screen ${s.id}`);
    for (const f of part.fields) union.add(f.key);
  }
  assert.deepEqual([...union].sort(), [...allKeys].sort(), "the sets add up to the whole set, nothing lost");

  const again = await api("editor.definitions", { set: "screen:home", knownVersion: home.version }, { cookie: ed });
  assert.equal(again.unchanged, true, "the held stamp is answered 'unchanged'");
  assert.equal(again.fields, undefined, "no fields travel with the short answer");

  const keys = await api("editor.definitions", { set: "keys", keys: ["home.title", "coord.case.title"] }, { cookie: ed });
  assert.equal(keys.ok, true, JSON.stringify(keys).slice(0, 200));
  assert.ok(keys.fields.some((f) => f.key === "home.title") && keys.fields.some((f) => f.key === "coord.case.title"), "the named fields travel");
  assert.ok(keys.fields.some((f) => f.key === "meta.home.title.label"), "a named field's name-and-help fields travel");
  assert.ok(!keys.fields.some((f) => f.key === "ops.heading"), "unnamed fields do not travel");

  const bad = await api("editor.definitions", { set: "screen:nope" }, { cookie: ed });
  assert.equal(bad.ok, false, "a set that names nothing is refused");
});

test("editor.metaSearch: the Field Names and Help search runs on the server (the speed fixes, 2 December 2026)", async () => {
  const meta = await api("editor.definitions", { set: "screen:meta" }, { cookie: ed });
  const allMeta = meta.fields.filter((f) => f.screen === "meta");
  assert.ok(allMeta.length > 6000, "the meta screen's fields are the giant this replaces");
  assert.ok(JSON.stringify(meta).length > 2000000, "the set the screen used to download is over 2 MB");

  const blank = await api("editor.metaSearch", { q: "" }, { cookie: ed });
  assert.equal(blank.ok, true, JSON.stringify(blank).slice(0, 200));
  assert.equal(blank.count, allMeta.length, "an empty search counts every name-and-help field");
  assert.equal(blank.fields.length, 100, "and answers at most 100 rows");
  assert.deepEqual(blank.fields.map((f) => f.key), allMeta.slice(0, 100).map((f) => f.key), "the first 100, in the registry's order");
  assert.ok(JSON.stringify(blank).length < JSON.stringify(meta).length / 20, "a search answer is a small fraction of the old set");

  const q = "home.title";
  const hits = await api("editor.metaSearch", { q }, { cookie: ed });
  const expected = allMeta.filter((f) => f.key.toLowerCase().includes(q) || String(f.label || "").toLowerCase().includes(q) || String(f.default).toLowerCase().includes(q));
  assert.equal(hits.count, expected.length, "the count is the screen's own test — key, label or default — run on the server");
  assert.deepEqual(hits.fields.map((f) => f.key), expected.slice(0, 100).map((f) => f.key), "the matches are the screen's matches");

  const none = await api("editor.metaSearch", { q: "zzz-no-such-field" }, { cookie: ed });
  assert.equal(none.count, 0);
  assert.deepEqual(none.fields, []);

  const refused = await api("editor.metaSearch", { q: "" }, { cookie: sup });
  assert.equal(refused.ok, false, "a Student Supporter may not search the definitions");
});

test("a wording publish moves neither giant's stamp", async () => {
  const defsBefore = await api("editor.definitions", { set: "base" }, { cookie: ed });
  const scenesBefore = await api("tutorial.scenes", { scenes: ["queue"] }, { cookie: sup });
  const saved = await api("editor.save", { scope: "site", changes: { "portal.nav.label": { value: "Portal Sections, Payload Test" } } }, { cookie: ed });
  assert.equal(saved.ok, true, JSON.stringify(saved).slice(0, 300));
  assert.equal(saved.published, true);
  const defsAfter = await api("editor.definitions", { set: "base", knownVersion: defsBefore.version }, { cookie: ed });
  assert.equal(defsAfter.unchanged, true, "definitions are code-level data: a publish does not re-send them");
  const scenesAfter = await api("tutorial.scenes", { scenes: ["queue"], knownVersion: scenesBefore.version }, { cookie: sup });
  assert.equal(scenesAfter.unchanged, true, "the recording did not move either");
  // The published word itself is live through the portal's words, as before.
  const words = await api("portal.content", {}, { cookie: ed });
  assert.equal(words.content["portal.nav.label"], "Portal Sections, Payload Test", "the publish itself is unaffected");
});
