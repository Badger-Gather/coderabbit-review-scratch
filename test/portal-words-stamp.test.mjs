/* The portal words stamp carries the registry digest (30 November 2026): the set
 * portal.content serves is the published data resolved against the registry's defaults,
 * so a code publish that adds a word or changes a starting value changes the set without
 * moving the published version. On the version alone the stamp stood still and a browser
 * holding the older set was answered "unchanged" — the testing-mode announcement
 * rendered empty in production (29 November 2026). The stamp is now the version and a
 * digest of the code's half of the set, so a registry change moves it the way a publish
 * does, and a copy held from before the fold is never answered "unchanged". */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";
import { portalContentStamp, portalContentVersion } from "../netlify/lib/content.mjs";
import { defaults, internalOnly } from "../site/shared/registry.mjs";

const STAFF = "casey.kim@example.org";
let db, ck;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); ck = await sessionFor(STAFF); });
after(async () => { await db.close(); await closeAdmin(); });

test("a registry change moves the stamp, with no publish involved", () => {
  const words = internalOnly(defaults());
  const base = portalContentStamp("107");
  assert.equal(portalContentStamp("107", words), base, "the stamp is stable for the registry as it stands");
  assert.match(base, /^107\.[0-9a-f]{16}$/, "the stamp is the version and the registry digest");

  const added = { ...words, "portal.future.word": "A word a later code publish adds" };
  assert.notEqual(portalContentStamp("107", added), base, "a word added to the registry moves the stamp");

  const someKey = Object.keys(words)[0];
  const changed = { ...words, [someKey]: "A starting value a later code publish changes" };
  assert.notEqual(portalContentStamp("107", changed), base, "a changed starting value moves the stamp");

  const removed = { ...words };
  delete removed[someKey];
  assert.notEqual(portalContentStamp("107", removed), base, "a word removed from the registry moves the stamp");

  assert.notEqual(portalContentStamp("108", words), base, "a publish still moves the stamp by its version");
});

test("the served stamp is the folded stamp, and a pre-fold copy is never answered 'unchanged'", async () => {
  const first = await api("portal.content", {}, { cookie: ck });
  assert.equal(first.ok, true, JSON.stringify(first).slice(0, 200));
  assert.match(first.version, /^\d+\.[0-9a-f]{16}$/, "the served stamp carries the digest");
  assert.equal(first.version, await portalContentVersion(db.adapter), "the served stamp is portalContentVersion's stamp");

  const bare = first.version.split(".")[0];
  const old = await api("portal.content", { knownVersion: bare }, { cookie: ck });
  assert.equal(old.unchanged, undefined, "a copy held from before the fold is not answered 'unchanged'");
  assert.equal(old.version, first.version);
  assert.ok(old.content && Object.keys(old.content).length > 100, "the whole set travels instead");

  const again = await api("portal.content", { knownVersion: first.version }, { cookie: ck });
  assert.equal(again.unchanged, true, "the folded stamp is answered 'unchanged' while nothing has moved");
});
