/* Stage 01 of the Hydrogen audit (validated 4 December 2026 in
 * ~/workspace/NEON-AUDIT-STAGE01-VALIDATION-2026-12-04.md; fixed 5 December 2026):
 *
 * H1 — the actAs + testing.return round trip laundered a session. A backup session
 * (via_backup, barred from a short list of acts by the owner's ruling of 23 November
 * 2026) could step into a test account and come back with the mark cleared; a
 * Connect-linked master session came back with its via_connect_subject dropped; and
 * every return was minted with auth_at re-stamped to NOW(), walking straight past the
 * bulk-send step-up gate (STEP_UP_FRESH_MIN) with no proof given on the way.
 *
 * H2 — three bulk-send actions (reminders.send, applicants.emailImported,
 * member.recruitment.send) never called refuseIfBackup, so a fresh backup session
 * could send bulk mail it is barred from sending.
 *
 * This file re-runs the validation proofs and asserts every path now fails closed:
 * a backup session is refused at both step-in doors and by all three bulk sends, and
 * a legitimate round trip restores the admin's standing exactly — the freshness stamp
 * the sign-in earned, the backup mark as it was, and the Connect subject the master
 * account's link currently names. Fictional fixtures only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, cookieValue, personId, setSettingRaw } from "./helpers.mjs";
import { sha256Hex } from "../netlify/lib/crypto.mjs";

const MASTER = "fictional.master@example.org";
const MASTER_PW = "fictional-start-1";
const TEST_PW = "fictional-test-pw-1";
const ADMIN = "priya.natarajan@example.org";   // Associate Director fixture; SPILL Admin standing granted below
const COORD = "morgan.lee@example.org";        // Membership Coordinator fixture
const LINK_SUB = "conn-stage01-master";
const STAFF = "__Host-spill_staff";

let db, test1Id;

/* A session in exactly the state a sign-in path leaves, built the way helpers.sessionFor
 * builds one, with the marks the proof needs. Returns the cookie and the row's key. */
async function markedSession(email, { backup = false, staleMinutes = 0 } = {}) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { createStaffSession } = await import("../netlify/lib/sessions.mjs");
  const id = await personId(email);
  const s = await tx((d) => createStaffSession(d, id, backup ? { viaBackup: true } : {}));
  const hash = sha256Hex(s.token);
  if (staleMinutes) await sql(`UPDATE staff_sessions SET auth_at = NOW() - ($1 * INTERVAL '1 minute') WHERE token_hash = $2`, [staleMinutes, hash]);
  return { cookie: `${STAFF}=${encodeURIComponent(s.token)}`, hash };
}
const rowOf = async (hash) => (await sql(`SELECT * FROM staff_sessions WHERE token_hash = $1`, [hash]))[0];
const seconds = (d) => Math.floor(new Date(d).getTime() / 1000);

async function signInMaster() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: MASTER, password: MASTER_PW });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, STAFF);
}
const tokenOf = (cookie) => decodeURIComponent(cookie.slice(STAFF.length + 1));

before(async () => {
  process.env.SPILL_MASTER_ADMINS = MASTER;
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(MASTER, MASTER_PW);
  await setSettingRaw("intake.enabled", true);
  // SPILL Admin standing for the Associate Director fixture: the label plus its
  // confirmation, the standing buildPrincipal asks for (the deadline-enforcement pattern).
  const adminId = await personId(ADMIN);
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [adminId]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [adminId]);
  // The master account stands linked to a Connect account.
  await sql(`UPDATE master_accounts SET connect_subject = $1 WHERE account = $2`, [LINK_SUB, MASTER]);
  // Test account 1 set up and switched on, as in test/act-as-test-account.test.mjs.
  const ck = await signInMaster();
  assert.equal((await api("ops.testAccounts.password", { slot: 1, password: TEST_PW }, { cookie: ck })).ok, true);
  assert.equal((await api("ops.testAccounts.switch", { slot: 1, on: true }, { cookie: ck })).ok, true);
  test1Id = await personId("spill-test1@badgersupports.org");
  assert.ok(test1Id);
});
after(async () => { await db.close(); await closeAdmin(); });

test("H2: a fresh backup session is refused by all three bulk sends, and allowed none of them", async () => {
  const coord = await markedSession(COORD, { backup: true });
  assert.equal((await rowOf(coord.hash)).via_backup, true, "the session really is backup-marked");
  // The contrast the validation drew: the bar where it always stood.
  assert.equal((await api("member.emailTransition", {}, { cookie: coord.cookie })).code, "auth.backup_limited");
  assert.equal((await api("reminders.send", {}, { cookie: coord.cookie })).code, "auth.backup_limited", "reminders.send");
  assert.equal((await api("applicants.emailImported", { kind: "transition" }, { cookie: coord.cookie })).code, "auth.backup_limited", "applicants.emailImported");
  const admin = await markedSession(ADMIN, { backup: true });
  assert.equal((await api("member.recruitment.send", { preview: true }, { cookie: admin.cookie })).code, "auth.backup_limited", "member.recruitment.send");
});

test("H2 control: the same sends from an ordinary fresh session are not met by the backup bar", async () => {
  const coord = await markedSession(COORD);
  const r = await api("reminders.send", {}, { cookie: coord.cookie });
  assert.notEqual(r.code, "auth.backup_limited", JSON.stringify(r));
  assert.notEqual(r.code, "auth.stepup_required", "a fresh session passes the router's bulk gate");
});

test("H1: a backup session cannot start the bounce, at either step-in door", async () => {
  const stale = await markedSession(ADMIN, { backup: true, staleMinutes: 20 });
  // Before the bounce, both bars held (the validation's step 2): the backup bar on the
  // settings action, and the router's freshness gate on the bulk send — the stale
  // session is refused by one or the other everywhere it turns.
  assert.equal((await api("ops.permissions.save", {}, { cookie: stale.cookie })).code, "auth.backup_limited");
  assert.equal((await api("reminders.send", {}, { cookie: stale.cookie })).code, "auth.stepup_required");
  // Both step-in doors now refuse the backup session itself.
  assert.equal((await api("ops.testAccounts.actAs", { slot: 1 }, { cookie: stale.cookie })).code, "auth.backup_limited", "test-account step-in");
  assert.equal((await api("testing.actAs", { personId: test1Id }, { cookie: stale.cookie })).code, "auth.backup_limited", "fictional step-in");
});

test("H1: a master round trip restores the stamp and the Connect subject — never fresher, never unlinked", async () => {
  const ck = await signInMaster();
  const originHash = sha256Hex(tokenOf(ck));
  await sql(`UPDATE staff_sessions SET auth_at = NOW() - INTERVAL '20 minutes' WHERE token_hash = $1`, [originHash]);
  const originAuthAt = (await rowOf(originHash)).auth_at;
  const step = await api("ops.testAccounts.actAs", { slot: 1 }, { cookie: ck });
  assert.equal(step.ok, true, JSON.stringify(step));
  const actCk = cookieValue(step.setCookies, STAFF);
  // The step-in session itself carries the opener's stamp, not a fresh one.
  const fixtureRow = await rowOf(sha256Hex(tokenOf(actCk)));
  assert.equal(seconds(fixtureRow.auth_at), seconds(originAuthAt), "the step-in carries the sign-in's stamp");
  const back = await api("testing.return", {}, { cookie: actCk });
  assert.equal(back.ok, true, JSON.stringify(back));
  const backCk = cookieValue(back.setCookies, STAFF);
  const backRow = await rowOf(sha256Hex(tokenOf(backCk)));
  assert.equal(seconds(backRow.auth_at), seconds(originAuthAt), "the return is exactly as fresh as the sign-in that started it");
  assert.equal(backRow.via_connect_subject, LINK_SUB, "the returned session stands under the account's Connect link again");
  assert.equal(backRow.via_backup, false);
  // The returned session is live and usable — the link guard passes while the link stands.
  assert.equal((await api("ops.testAccounts", {}, { cookie: backCk })).ok, true);
});

test("H1: an intranet Admin's round trip keeps the stamp too, and gains no mark", async () => {
  const stale = await markedSession(ADMIN, { staleMinutes: 20 });
  const originAuthAt = (await rowOf(stale.hash)).auth_at;
  const step = await api("ops.testAccounts.actAs", { slot: 1 }, { cookie: stale.cookie });
  assert.equal(step.ok, true, JSON.stringify(step));
  const back = await api("testing.return", {}, { cookie: cookieValue(step.setCookies, STAFF) });
  assert.equal(back.ok, true, JSON.stringify(back));
  const backRow = await rowOf(sha256Hex(tokenOf(cookieValue(back.setCookies, STAFF))));
  assert.equal(seconds(backRow.auth_at), seconds(originAuthAt));
  assert.equal(backRow.via_backup, false);
  assert.equal(backRow.via_connect_subject, null);
});
