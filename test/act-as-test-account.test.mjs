/* Act as a test account (the owner, 21 November 2026, from the screen-library notes on Settings ·
 * More / Testing: "Have View As options for testing accounts, but actually allow a super admin to be
 * able to act as the testing account"). View As has always been offered for the three test accounts;
 * this is the step-in beside it, on the same pattern as testing.actAs for a fictional person
 * (lib/test-accounts.mjs › startActAs, actions/admin.mjs › ops.testAccounts.actAs). Fictional
 * accounts and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, setSettingRaw, sql, cookieValue, personId } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

let db;
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-1";
const TEST_PW = "fictional-test-pw-1";
const SUPPORTER = "alex.moreno@example.org";   // a real Student Supporter: never a test account
const TEST1 = "spill-test1@badgersupports.org";

let masterId, test1Id, actCk;

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("intake.enabled", true);
});
after(async () => { await db.close(); await closeAdmin(); });

async function signInMaster() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

test("setup: test account 1 is given a password and switched on", async () => {
  const ck = await signInMaster();
  masterId = (await sql(`SELECT id FROM people WHERE master_user = $1`, [ACCOUNT]))[0].id;
  assert.equal((await api("ops.testAccounts.password", { slot: 1, password: TEST_PW }, { cookie: ck })).ok, true);
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: true }, { cookie: ck })).ok, true);
  test1Id = await personId(TEST1);
  assert.ok(test1Id);
  const list = await api("ops.testAccounts", {}, { cookie: ck });
  assert.equal(list.accounts.find((a) => a.slot === 1).personId, test1Id, "the list names the account's person, for the step-in buttons");
});

test("only an admin can act as a test account: a supporter and a coordinator are refused", async () => {
  assert.equal((await api("ops.testAccounts.actAs", { slot: 1 }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
  assert.equal((await api("ops.testAccounts.actAs", { slot: 1 }, { cookie: await sessionFor(RC) })).code, "perm.denied");
});

test("acting as a real account is refused, by person as by slot", async () => {
  const ck = await signInMaster();
  const real = await api("ops.testAccounts.actAs", { personId: await personId(SUPPORTER) }, { cookie: ck });
  assert.equal(real.code, "test_account.not_test_account", JSON.stringify(real));
  const self = await api("ops.testAccounts.actAs", { personId: masterId }, { cookie: ck });
  assert.equal(self.code, "test_account.not_test_account", "the admin's own account is not a test account either");
  // The fictional step-in stays just as narrow: a test account is not a fictional person.
  const fic = await api("testing.actAs", { personId: test1Id }, { cookie: ck });
  assert.ok(["testing.off", "testing.not_allowed"].includes(fic.code), JSON.stringify(fic));
});

test("a test account with no password, or switched off, refuses the step-in", async () => {
  const ck = await signInMaster();
  assert.equal((await api("ops.testAccounts.actAs", { slot: 3 }, { cookie: ck })).code, "test_account.no_password", "slot 3 was never set up");
  assert.equal((await api("ops.testAccounts.password", { slot: 2, password: TEST_PW }, { cookie: ck })).ok, true);
  assert.equal((await api("ops.testAccounts.actAs", { slot: 2 }, { cookie: ck })).code, "test_account.off", "a password but never switched on");
  assert.equal((await api("ops.testAccounts.switch", { slot: 2, on: true }, { cookie: ck })).ok, true);
  assert.equal((await api("ops.testAccounts.switch", { slot: 2, on: false }, { cookie: ck })).ok, true);
  assert.equal((await api("ops.testAccounts.actAs", { slot: 2 }, { cookie: ck })).code, "test_account.off", "switched off again");
});

test("a master admin steps in: the session is the test account's own, and the start names both in the audit log", async () => {
  const ck = await signInMaster();
  const r = await api("ops.testAccounts.actAs", { slot: 1 }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.name, "SPILL Test 1");
  actCk = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.ok(actCk && actCk !== ck, "a new session cookie for the test account");
  assert.ok((await api("me", {}, { cookie: ck })).code, "the admin session it replaced has ended");

  const me = await api("me", {}, { cookie: actCk });
  assert.equal(me.ok, true, JSON.stringify(me));
  assert.equal(me.person.id, test1Id);
  assert.equal(me.person.name, "SPILL Test 1");
  assert.deepEqual(me.roles, ["supporter"]);
  assert.equal(me.actingFor, ACCOUNT, "the banner data names the admin who stepped in");
  assert.equal(!!me.master, false);
  for (const cap of ["testing.accounts", "testing.manage", "admin.viewas", "case.queue"]) {
    assert.equal(me.caps.includes(cap), false, `the admin's ${cap} does not carry into the test account's session`);
  }
  assert.equal((await api("ops.testAccounts", {}, { cookie: actCk })).code, "perm.denied", "the account cannot administer itself");

  const rows = await sql(`SELECT actor_id, target_id FROM audit_log WHERE action = 'testing.act_as'`);
  assert.deepEqual(rows.map((x) => [x.actor_id, x.target_id]), [[masterId, test1Id]], "the start is audited with both identities");
});

test("work done while acting is recorded with both identities: a case view names the admin and the account", async () => {
  const { caseId } = await newCase();
  await screenAndClear(caseId);
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  const p = await api("coord.propose", { caseId, version: d.case.version, personIds: [test1Id] }, { cookie: rc });
  assert.equal(p.ok, true, JSON.stringify(p));
  await sql(`UPDATE assignments SET status = 'accepted', offer_sent_at = NOW(), accepted_at = NOW() WHERE person_id = $1 AND case_id = $2`, [test1Id, caseId]);
  const asg = (await sql(`SELECT id FROM assignments WHERE person_id = $1 AND case_id = $2`, [test1Id, caseId]))[0];
  const view = await api("supporter.assignment", { id: asg.id }, { cookie: actCk });
  assert.equal(view.ok, true, JSON.stringify(view));
  assert.ok(view.message, "the test account reads the SPILL it holds, as itself");
  const ev = (await sql(`SELECT actor_id, details FROM case_events WHERE case_id = $1 AND event = 'case_viewed'`, [caseId]))
    .find((x) => x.details && x.details.actingAs === test1Id);
  assert.ok(ev, "the view is recorded as an act-as view");
  assert.equal(ev.actor_id, masterId, "recorded under the admin who stepped in");
  assert.equal(ev.details.via, "supporter");
});

test("switching back restores the admin's own session, and the end names both identities too", async () => {
  const back = await api("testing.return", {}, { cookie: actCk });
  assert.equal(back.ok, true, JSON.stringify(back));
  const ck = cookieValue(back.setCookies, "__Host-spill_staff");
  const me = await api("me", {}, { cookie: ck });
  assert.equal(me.ok, true, JSON.stringify(me));
  assert.equal(me.person.id, masterId);
  assert.equal(me.master, true);
  assert.equal(me.actingFor, undefined, "no longer acting as anyone");
  const rows = await sql(`SELECT actor_id, target_id FROM audit_log WHERE action = 'testing.act_as_end'`);
  assert.deepEqual(rows.map((x) => [x.actor_id, x.target_id]), [[masterId, test1Id]]);
});

test("switching the account off ends a live act-as session, as it ends the account's own sign-ins", async () => {
  const ck = await signInMaster();
  const r = await api("ops.testAccounts.actAs", { personId: test1Id }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  const asCk = cookieValue(r.setCookies, "__Host-spill_staff");
  assert.equal((await api("me", {}, { cookie: asCk })).ok, true);
  const admin = await signInMaster();
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: false }, { cookie: admin })).ok, true);
  const me = await api("me", {}, { cookie: asCk });
  assert.notEqual(me.ok, true, "the session is over");
  assert.ok(["auth.inactive", "auth.expired"].includes(me.code), JSON.stringify(me));
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: true }, { cookie: admin })).ok, true, "left on for the next suite");
});
