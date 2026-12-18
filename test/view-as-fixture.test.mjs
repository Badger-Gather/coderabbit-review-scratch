/* View-As on a Development Mode account: while Development Mode is on, an Admin may take the
 * read-only View-As route to a fictional person — the same view, on the Admin's own session,
 * that a real member gets — instead of only the write-capable Act As. While the mode is off,
 * a fictional target stays refused, and a master target stays refused always. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, cookieValue } from "./helpers.mjs";

let db;

// Fictional values only. The account name is an address, as the owner's is.
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-1";
const ALEX = "alex.moreno@example.org";   // a fictional Student Supporter once the fictional data is loaded

let masterCk, masterId, alexFixtureId, viewPair;
const both = () => `${masterCk}; ${viewPair}`;

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  process.env.SPILL_TESTING_ALLOWED = "1";   // the deployment half of Development Mode (testing-flag.mjs)
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  const m = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(m.ok, true, JSON.stringify(m));
  masterCk = cookieValue(m.setCookies, "__Host-spill_staff");
  masterId = (await api("me", {}, { cookie: masterCk })).person.id;
  const on = await api("testing.set", { on: true }, { cookie: masterCk });
  assert.equal(on.ok, true, JSON.stringify(on));
  const load = await api("testing.load", {}, { cookie: masterCk });
  assert.equal(load.ok, true, JSON.stringify(load));
  alexFixtureId = (await sql(`SELECT id FROM people WHERE email = $1 AND account_kind = 'fixture'`, [ALEX]))[0].id;
  assert.ok(alexFixtureId, "the fictional load created the fixture account");
});

after(async () => { delete process.env.SPILL_TESTING_ALLOWED; await db.close(); await closeAdmin(); });

test("view-as fixture: with Development Mode on, a view of a fictional account opens on the Admin's own session", async () => {
  const r = await api("admin.viewas.start", { personId: alexFixtureId }, { cookie: masterCk });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.viewAs.name, "Alex Moreno");
  viewPair = cookieValue(r.setCookies, "__Host-spill_viewas");
  assert.ok(viewPair, "a view cookie is set");
  assert.ok(!r.setCookies.some((c) => c.startsWith("__Host-spill_staff=")), "the Admin's own session cookie is never replaced");

  const asAlex = await api("me", {}, { cookie: both() });
  assert.equal(asAlex.person.id, alexFixtureId);
  assert.equal(asAlex.admin, false, "the view runs under the fictional member's standing, never the Admin's");
  assert.deepEqual(asAlex.viewAs, { name: "Alex Moreno", adminName: ACCOUNT });

  // The view is read-only for a fictional target exactly as for a real one.
  const photo = await api("me.photo.set", { dataUrl: "data:image/png;base64,iVBORw0KGgo=" }, { cookie: both() });
  assert.deepEqual([photo.ok, photo.code], [false, "viewas.read_only"]);

  // Start and stop are audited, naming the Admin and the fictional account.
  const end = await api("admin.viewas.end", {}, { cookie: both() });
  assert.equal(end.ok, true, JSON.stringify(end));
  const rows = await sql(`SELECT action, actor_id, target_id FROM audit_log WHERE action IN ('viewas.start', 'viewas.stop') AND target_id = $1 ORDER BY at, id`, [alexFixtureId]);
  assert.deepEqual(rows.map((x) => x.action), ["viewas.start", "viewas.stop"]);
  assert.ok(rows.every((x) => x.actor_id === masterId));
});

test("view-as fixture: a master target is refused while the mode is on, and a fictional target is refused once it is off", async () => {
  // The mode is still on here (the previous test ended its view, nothing more): the fixture
  // exception must not widen to master accounts in the very state it opens.
  const otherMaster = (await sql(`INSERT INTO people (email, name, account_kind) VALUES ('fictional.master2@example.org', 'Fictional Master Two', 'master') RETURNING id`))[0];
  const asMaster = await api("admin.viewas.start", { personId: otherMaster.id }, { cookie: masterCk });
  assert.deepEqual([asMaster.ok, asMaster.code], [false, "viewas.target"], "a master account is never a view target, even while Development Mode is on");
  const off = await api("testing.set", { on: false, confirm: "END" }, { cookie: masterCk });
  assert.equal(off.ok, true, JSON.stringify(off));
  const fixture = await api("admin.viewas.start", { personId: alexFixtureId }, { cookie: masterCk });
  assert.deepEqual([fixture.ok, fixture.code], [false, "viewas.target"], "off, a fictional account is a switched-off account");
});
