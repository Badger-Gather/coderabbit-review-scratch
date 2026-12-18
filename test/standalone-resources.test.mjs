/* Standalone resources (multi-campus Phase 2, W4): the campus's own catalogue. The
 * provider builds the Connect-shaped export from the local store, so the catalogue
 * machinery applies it unchanged — a local resource is searchable, a hidden or retired
 * one is withdrawn. The share lifecycle runs local → share_requested → shared → retired,
 * the submission package is the defined spill-resource-share format, and a distribution
 * package lands as shared rows whose retirement the instance honours and whose
 * Hidden-here flags survive. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, api, loadApp, sessionFor } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

let db1, tx, local, provider, catalogue;

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ localAccounts: true, domains: ["example.edu"] });
  ({ tx } = await import("../netlify/lib/db.mjs"));
  local = await import("../netlify/lib/domain/local-resources.mjs");
  provider = await import("../netlify/lib/providers/standalone-resources.mjs");
  catalogue = await import("../netlify/lib/domain/resources.mjs");
  await loadApp();
  await sql(`INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                                 removed_from_spill, profile_version, connect_active, account_kind)
             VALUES ('local:coord@example.edu', 'coord@example.edu', '{}', 'Coord', 'Coord', '', TRUE,
                     ARRAY['SPILL Response Coordinator'], FALSE, '', TRUE, 'local')`);
});
after(async () => { await db1.close(); await closeAdmin(); });

const actor = { personId: null };
async function theActor() {
  if (!actor.personId) actor.personId = (await sql(`SELECT id FROM people WHERE email = 'coord@example.edu'`))[0].id;
  return actor;
}

test("a local resource flows into the catalogue and is searchable; hiding withdraws it", async () => {
  const a = await theActor();
  const made = await tx((db) => local.createLocal(db, a, { name: "Campus Food Pantry", summary: "Free groceries for students.",
    categories: "Food, Essentials", primaryCategory: "Food", url: "https://example.edu/pantry", contactEmail: "pantry@example.edu" }));
  const id = made.resource.id;
  assert.ok(id.startsWith("loc-"));
  await tx((db) => catalogue.syncCatalog(db));
  const found = await tx((db) => catalogue.search(db, { q: "food pantry" }));
  assert.equal(found.total, 1);
  assert.equal(found.resources[0].name, "Campus Food Pantry");
  assert.equal(found.resources[0].source, "local");
  // Unchanged export: the same version answers unchanged.
  const v = (await tx((db) => provider.resourceExport(db, null))).catalogVersion;
  const again = await tx((db) => provider.resourceExport(db, v));
  assert.deepEqual(again, { unchanged: true, catalogVersion: v });
  // Hidden here: out of the export, out of the catalogue.
  await tx((db) => local.setHidden(db, a, id, true));
  await tx((db) => catalogue.syncCatalog(db));
  const gone = await tx((db) => catalogue.search(db, { q: "food pantry" }));
  assert.equal(gone.total, 0);
  const state = await tx((db) => catalogue.currentState(db, id));
  assert.equal(state.status, "withdrawn");
  await tx((db) => local.setHidden(db, a, id, false));
  await tx((db) => catalogue.syncCatalog(db));
  const back = await tx((db) => catalogue.search(db, { q: "food pantry" }));
  assert.equal(back.total, 1);
});

test("the share lifecycle and the submission package", async () => {
  const a = await theActor();
  const made = await tx((db) => local.createLocal(db, a, { name: "Quiet Study Rooms", summary: "Bookable rooms.", categories: "Study" }));
  const id = made.resource.id;
  await assert.rejects(() => tx((db) => local.setState(db, a, id, "markShared")), (e) => e.code === "resources.transition");
  const asked = await tx((db) => local.setState(db, a, id, "requestShare"));
  assert.equal(asked.resource.state, "share_requested");
  const pkg = await tx((db) => local.packageFor(db, id));
  assert.equal(pkg.package.schema, 1);
  assert.equal(pkg.package.kind, "spill-resource-share");
  assert.equal(pkg.package.resources.length, 1);
  assert.equal(pkg.package.resources[0].id, id);
  assert.equal(pkg.package.resources[0].name, "Quiet Study Rooms");
  const shared = await tx((db) => local.setState(db, a, id, "markShared"));
  assert.equal(shared.resource.state, "shared");
  // The origin campus still edits its shared resource.
  const edited = await tx((db) => local.updateLocal(db, a, id, { name: "Quiet Study Rooms", summary: "Bookable rooms, now with lamps.", categories: "Study" }));
  assert.equal(edited.resource.data.summary, "Bookable rooms, now with lamps.");
  const retired = await tx((db) => local.setState(db, a, id, "retire"));
  assert.equal(retired.resource.state, "retired");
  const audits = await sql(`SELECT action FROM audit_log WHERE target_id = $1`, [id]);
  for (const want of ["resources.local_created", "resources.share_requested", "resources.shared", "resources.local_retired"]) {
    assert.ok(audits.some((x) => x.action === want), want);
  }
});

test("a distribution lands as shared rows: honoured, hideable, retired by absence", async () => {
  const a = await theActor();
  const dist = { schema: 1, kind: "spill-resource-share", campus: "another-campus", exportedAt: new Date().toISOString(),
    resources: [
      { id: "shr-1", name: "Shared Legal Clinic", summary: "Free legal advice.", categories: ["Legal"], state: "shared" },
      { id: "shr-2", name: "Shared Bike Library", summary: "Borrow a bike.", categories: ["Transport"], state: "shared" },
    ] };
  const first = await tx((db) => provider.importShared(db, dist));
  assert.deepEqual(first, { applied: 2, retired: 0 });
  await tx((db) => catalogue.syncCatalog(db));
  const found = await tx((db) => catalogue.search(db, { q: "legal clinic" }));
  assert.equal(found.total, 1);
  // Hide one here; a fresh distribution must not unhide it.
  const row = (await sql(`SELECT resource_id FROM local_resources WHERE resource_id = 'shr-1'`))[0];
  await tx((db) => local.setHidden(db, a, row.resource_id, true));
  const second = await tx((db) => provider.importShared(db, { ...dist, resources: [dist.resources[0]] }));
  assert.equal(second.retired, 1);
  const states = await sql(`SELECT resource_id, state, hidden FROM local_resources WHERE origin = 'shared' ORDER BY resource_id`);
  assert.deepEqual(states.map((s) => [s.resource_id, s.state, s.hidden]), [["shr-1", "shared", true], ["shr-2", "retired", false]]);
  await tx((db) => catalogue.syncCatalog(db));
  const after = await tx((db) => catalogue.search(db, { q: "bike" }));
  assert.equal(after.total, 0);
  // A shared resource is not edited or retired from here.
  await assert.rejects(() => tx((db) => local.updateLocal(db, a, "shr-1", { name: "Nope" })), (e) => e.code === "resources.not_local");
  await assert.rejects(() => tx((db) => local.setState(db, a, "shr-1", "retire")), (e) => e.code === "resources.not_local");
  await assert.rejects(() => tx((db) => provider.importShared(db, { schema: 2, resources: [] })), (e) => e.code === "resources.unavailable");
});

test("the actions answer through the router for a coordinator", async () => {
  const cookie = await sessionFor("coord@example.edu");
  const made = await api("resources.local.create", { name: "Router Resource", summary: "Made through the router.", categories: "Study" }, { cookie });
  assert.equal(made.ok, true, JSON.stringify(made));
  const list = await api("resources.local.list", {}, { cookie });
  assert.ok(list.resources.some((r) => r.id === made.resource.id));
  const bad = await api("resources.local.create", { name: "Bad Link", url: "javascript:alert(1)" }, { cookie });
  assert.equal(bad.code, "resources.url");
});
