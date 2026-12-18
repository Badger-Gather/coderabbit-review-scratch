/* Admin view-as: an Admin sees the portal exactly as a member account sees it, read-only, with a
 * banner, an audit record, and their own session untouched throughout. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, cookieValue } from "./helpers.mjs";

let db;

// Fictional values only. The account name is an address, as the owner's is.
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-1";
const ALEX = "alex.moreno@example.org";       // a Student Supporter: the viewed member
const JORDAN = "jordan.rivera@example.org";   // a coordinator: not an Admin
const PRIYA = "priya.natarajan@example.org";  // made a confirmed SPILL Admin below

let masterCk, masterId, alexId, viewPair;
const both = () => `${masterCk}; ${viewPair}`;

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  alexId = (await sql(`SELECT id FROM people WHERE email = $1`, [ALEX]))[0].id;
});

after(async () => { await db.close(); await closeAdmin(); });

async function signInMaster() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

test("view-as: the entry point is an Admin's capability, and the server refuses everyone else", async () => {
  masterCk = await signInMaster();
  const masterMe = await api("me", {}, { cookie: masterCk });
  masterId = masterMe.person.id;
  // The directory and the sign-in log draw their View as button from this capability alone.
  assert.ok(masterMe.caps.includes("admin.viewas"), "an Admin holds the view-as capability");
  const jordanCk = await sessionFor(JORDAN);
  const jordanMe = await api("me", {}, { cookie: jordanCk });
  assert.equal(jordanMe.admin, false);
  assert.ok(!jordanMe.caps.includes("admin.viewas"), "a member never holds it, so never sees the button");
  // However the start is called, the server refuses a non-Admin.
  const refused = await api("admin.viewas.start", { personId: alexId }, { cookie: jordanCk });
  assert.deepEqual([refused.ok, refused.code], [false, "perm.denied"]);
  const anon = await api("admin.viewas.start", { personId: alexId });
  assert.equal(anon.ok, false, "signed out is refused too");
  // The directory hands the client the ids the button needs, for members and Admins alike.
  const dir = await api("people.directory", {}, { cookie: jordanCk });
  assert.ok(dir.people.some((p) => p.id === alexId), "directory rows carry person ids");
});

test("view-as: starting keeps the Admin's own session and shows the member's portal, not the Admin's", async () => {
  const r = await api("admin.viewas.start", { personId: alexId }, { cookie: masterCk });
  assert.equal(r.ok, true, JSON.stringify(r));
  viewPair = cookieValue(r.setCookies, "__Host-spill_viewas");
  assert.ok(viewPair, "a view cookie is set");
  assert.ok(!r.setCookies.some((c) => c.startsWith("__Host-spill_staff=")), "the Admin's own session cookie is never replaced");

  const asAlex = await api("me", {}, { cookie: both() });
  assert.equal(asAlex.person.id, alexId);
  assert.equal(asAlex.person.name, "Alex Moreno");
  assert.equal(asAlex.admin, false, "the view runs under the member's standing, never the Admin's");
  assert.ok(!asAlex.caps.includes("admin.viewas") && !asAlex.caps.includes("ops.audit"));
  // The banner is drawn from this field alone: who is being viewed, by which Admin.
  assert.deepEqual(asAlex.viewAs, { name: "Alex Moreno", adminName: ACCOUNT });

  // Reads answer as the member: the directory opens, an Admin-only page refuses.
  assert.equal((await api("people.directory", {}, { cookie: both() })).ok, true);
  const ops = await api("ops.signins", {}, { cookie: both() });
  assert.deepEqual([ops.ok, ops.code], [false, "perm.denied"], "the member's permissions, not the Admin's");

  // The Admin's own session, on its own, is exactly as it was.
  const own = await api("me", {}, { cookie: masterCk });
  assert.equal(own.person.id, masterId);
  assert.equal(own.viewAs, undefined);
});

test("view-as: every change is refused server-side, including signing out and a second view", async () => {
  const photo = await api("me.photo.set", { dataUrl: "data:image/png;base64,iVBORw0KGgo=" }, { cookie: both() });
  assert.deepEqual([photo.ok, photo.code], [false, "viewas.read_only"]);
  const out = await api("auth.signout", {}, { cookie: both() });
  assert.deepEqual([out.ok, out.code], [false, "viewas.read_only"], "signing out from inside a view is refused");
  const chain = await api("admin.viewas.start", { personId: masterId }, { cookie: both() });
  assert.equal(chain.ok, false, "a view cannot start another view");
  // Nothing was written as the member, and the refused sign-out really did not happen.
  const own = await api("me", {}, { cookie: masterCk });
  assert.equal(own.person.id, masterId, "the Admin's session survives every refused change");
});

test("view-as: exit ends only the view and restores the Admin's own portal exactly", async () => {
  const end = await api("admin.viewas.end", {}, { cookie: both() });
  assert.equal(end.ok, true, JSON.stringify(end));
  assert.ok(end.setCookies.some((c) => c.startsWith("__Host-spill_viewas=") && c.includes("Max-Age=0")), "the view cookie is cleared");
  const own = await api("me", {}, { cookie: masterCk });
  assert.equal(own.person.id, masterId);
  assert.equal(own.viewAs, undefined);
  // Replaying the ended view token changes nothing.
  const replay = await api("me", {}, { cookie: both() });
  assert.equal(replay.person.id, masterId);
  assert.equal(replay.viewAs, undefined);
  const again = await api("admin.viewas.end", {}, { cookie: masterCk });
  assert.deepEqual([again.ok, again.code], [false, "viewas.none"], "ending with no view running says so");
});

test("view-as: start and stop are in the audit log — who, whom, when, and no content", async () => {
  const rows = await sql(`SELECT * FROM audit_log WHERE action IN ('viewas.start', 'viewas.stop') ORDER BY at, id`);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.action), ["viewas.start", "viewas.stop"]);
  for (const r of rows) {
    assert.equal(r.actor_id, masterId, "the Admin who viewed");
    assert.equal(r.target_type, "person");
    assert.equal(r.target_id, alexId, "the account viewed");
    assert.ok(r.at, "when it happened");
    assert.ok(!JSON.stringify(r.details || {}).includes("@"), "no address or content in the record");
  }
  // And they are visible where Admins already read the log.
  const log = await api("ops.audit", { page: 1 }, { cookie: masterCk });
  assert.ok((log.rows || []).some((r) => r.action === "viewas.start" && r.target_id === alexId));
});

test("view-as: self, Admin and fictional targets are refused politely", async () => {
  const self = await api("admin.viewas.start", { personId: masterId }, { cookie: masterCk });
  assert.deepEqual([self.ok, self.code], [false, "viewas.self"]);
  const fixture = (await sql(`INSERT INTO people (email, name, account_kind) VALUES ('fictional.fixture@example.org', 'Fictional Fixture', 'fixture') RETURNING id`))[0];
  const asFixture = await api("admin.viewas.start", { personId: fixture.id }, { cookie: masterCk });
  assert.deepEqual([asFixture.ok, asFixture.code], [false, "viewas.target"], "fictional accounts keep the testing tools");
  const nobody = await api("admin.viewas.start", { personId: "00000000-0000-0000-0000-000000000000" }, { cookie: masterCk });
  assert.equal(nobody.ok, false);
});

test("view-as: a confirmed SPILL Admin (not the master account) can view, and only as an Admin", async () => {
  const priyaId = (await sql(`SELECT id FROM people WHERE email = $1`, [PRIYA]))[0].id;
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [priyaId]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, observed_at, decided_by, decided_at, note)
             VALUES ($1, 'spill_admin', 'confirmed', NOW(), $2, NOW(), '')`, [priyaId, masterId]);
  const priyaCk = await sessionFor(PRIYA);
  const me = await api("me", {}, { cookie: priyaCk });
  assert.equal(me.admin, true);
  assert.ok(me.caps.includes("admin.viewas"), "a confirmed SPILL Admin holds the capability");
  const r = await api("admin.viewas.start", { personId: alexId }, { cookie: priyaCk });
  assert.equal(r.ok, true, JSON.stringify(r));
  const end = await api("admin.viewas.end", {}, { cookie: `${priyaCk}; ${cookieValue(r.setCookies, "__Host-spill_viewas")}` });
  assert.equal(end.ok, true);
  // Another Admin's account is not a member's view.
  const asAdmin = await api("admin.viewas.start", { personId: priyaId }, { cookie: masterCk });
  assert.deepEqual([asAdmin.ok, asAdmin.code], [false, "viewas.target"]);
});

test("view-as: if the view ends underneath, the Admin falls back to their own portal", async () => {
  const r = await api("admin.viewas.start", { personId: alexId }, { cookie: masterCk });
  assert.equal(r.ok, true);
  const pair = cookieValue(r.setCookies, "__Host-spill_viewas");
  await sql(`UPDATE view_as_sessions SET ended_at = NOW() WHERE target_id = $1 AND ended_at IS NULL`, [alexId]);
  const me = await api("me", {}, { cookie: `${masterCk}; ${pair}` });
  assert.equal(me.person.id, masterId, "never the member's portal once the view no longer stands");
  assert.equal(me.viewAs, undefined);
});
