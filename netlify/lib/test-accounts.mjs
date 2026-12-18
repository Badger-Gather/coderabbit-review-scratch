/* TEST ACCOUNTS — the owner, 11 October 2026: "I also want you to have an option to choose 3 test accounts always
 * on, they can have email addresses spill-test1-3@badgersupports.org. Allow them to use the admin sign in", and
 * "Supporters but able to respond to real spills, I will need to do live testing. These accounts can be disabled in
 * operations".
 *
 * Each is a Student Supporter that SPILL itself keeps: a people row of account_kind 'test' holding the Student
 * Supporter label, activated with a TEST-n SSID, Active and Available in the current program year, comfortable with
 * every topic. It signs in at the Admin sign-in (/portal/a) with its address and a password an Admin sets in
 * Operations › Test Accounts; only an scrypt hash is kept, and no password is written to this repository. It can be
 * offered a real SPILL, but only by a coordinator's choice: matching lists it after every real Student Supporter,
 * marked as a test account, and never ticks it in advance. It is never reported to the workbook, synced to Connect,
 * listed in the directory or in Membership. Switching a slot off ends its sessions and takes it out of matching. */

import { SpillError } from "./errors.mjs";
import { audit } from "./audit.mjs";
import { hashPassword, verifyPassword, decoyHash, MIN_PASSWORD } from "./master.mjs";
import { LABEL_FOR_ROLE } from "./roles.mjs";
import { currentYear } from "./settings.mjs";
import { createStaffSession } from "./sessions.mjs";
import { recordSignin } from "./signins.mjs";

export const TEST_ACCOUNTS = Object.freeze([1, 2, 3].map((slot) => Object.freeze({
  slot, email: `spill-test${slot}@badgersupports.org`, name: `SPILL Test ${slot}`, ssid: `TEST-${slot}`,
})));

/* The test account an Admin sign-in names: its whole address, or the part before the @. */
export function testAccountFor(user) {
  const u = String(user || "").trim().toLowerCase();
  return TEST_ACCOUNTS.find((a) => u === a.email || u === a.email.split("@")[0]) || null;
}

const slotOf = (slot) => {
  const a = TEST_ACCOUNTS.find((x) => x.slot === Number(slot));
  if (!a) throw new SpillError("request.invalid", "no such test account");
  return a;
};

export async function listTestAccounts(db) {
  const rows = (await db.query(
    `SELECT t.slot, t.enabled, t.password_hash IS NOT NULL AS password_set, t.password_set_at, t.switched_at, p.id AS person_id, p.last_signin_at,
            (SELECT COUNT(*) FROM assignments a WHERE a.person_id = p.id AND a.status IN ('approved','offered','accepted','submitted','revision_requested'))::int AS open
       FROM test_accounts t LEFT JOIN people p ON p.id = t.person_id ORDER BY t.slot`)).rows;
  const bySlot = new Map(rows.map((r) => [r.slot, r]));
  return TEST_ACCOUNTS.map((a) => {
    const r = bySlot.get(a.slot) || {};
    return { slot: a.slot, email: a.email, name: a.name, ssid: a.ssid, personId: r.person_id || null, enabled: !!r.enabled, passwordSet: !!r.password_set,
      passwordSetAt: r.password_set_at || null, switchedAt: r.switched_at || null, lastSigninAt: r.last_signin_at || null, open: r.open || 0 };
  });
}

/* Setting a password ends the account's sessions, so whoever had the old one is signed out. */
export async function setTestPassword(db, actor, slot, password) {
  const a = slotOf(slot);
  const pw = String(password || "");
  if (pw.length < MIN_PASSWORD || pw.length > 200) throw new SpillError("master.password_short", "the password is too short", { extra: { min: MIN_PASSWORD } });
  await db.query(
    `INSERT INTO test_accounts (slot, password_hash, password_set_at, password_set_by) VALUES ($1, $2, NOW(), $3)
     ON CONFLICT (slot) DO UPDATE SET password_hash = EXCLUDED.password_hash, password_set_at = NOW(), password_set_by = EXCLUDED.password_set_by`,
    [a.slot, hashPassword(pw), actor.personId]);
  await endSessions(db, a.slot, "test account password changed");
  await audit(db, { actorId: actor.personId, action: "test_account.password", targetType: "test_account", targetId: String(a.slot) });
  return { slot: a.slot };
}

/* On: the account exists, is activated, Active and Available this year, and can sign in. Off: it can't, and it
 * leaves matching. A SPILL it already holds stays with it until a coordinator withdraws or reassigns it. */
export async function switchTestAccount(db, actor, slot, on) {
  const a = slotOf(slot);
  const row = (await db.query(`SELECT * FROM test_accounts WHERE slot = $1 FOR UPDATE`, [a.slot])).rows[0];
  if (on && !(row && row.password_hash)) throw new SpillError("test_account.no_password", "set a password first");
  if (on) {
    const personId = await ensurePerson(db, a, actor);
    await db.query(`UPDATE test_accounts SET person_id = $2, enabled = TRUE, switched_at = NOW(), switched_by = $3 WHERE slot = $1`, [a.slot, personId, actor.personId]);
  } else if (row) {
    await db.query(`UPDATE test_accounts SET enabled = FALSE, switched_at = NOW(), switched_by = $2 WHERE slot = $1`, [a.slot, actor.personId]);
    if (row.person_id) {
      await db.query(`UPDATE people SET intranet_active = FALSE, updated_at = NOW() WHERE id = $1`, [row.person_id]);
      await db.query(`UPDATE supporter_years SET availability = 'Unavailable', updated_at = NOW() WHERE person_id = $1`, [row.person_id]);
    }
    await endSessions(db, a.slot, "test account switched off");
  }
  await audit(db, { actorId: actor.personId, action: on ? "test_account.on" : "test_account.off", targetType: "test_account", targetId: String(a.slot) });
  return { slot: a.slot, enabled: !!on };
}

async function ensurePerson(db, a, actor) {
  const label = LABEL_FOR_ROLE.supporter;
  let p = (await db.query(`SELECT * FROM people WHERE lower(email) = $1 FOR UPDATE`, [a.email])).rows[0];
  if (p && p.account_kind !== "test") throw new SpillError("test_account.address_taken", "someone else already has this address");
  if (!p) {
    p = (await db.query(
      `INSERT INTO people (email, name, preferred_name, pronouns, account_kind, intranet_active, intranet_roles, profile_version)
       VALUES ($1, $2, $2, '', 'test', TRUE, $3, 'test') RETURNING *`, [a.email, a.name, [label]])).rows[0];
  } else {
    await db.query(`UPDATE people SET intranet_active = TRUE, removed_from_spill = FALSE, intranet_roles = $2, updated_at = NOW() WHERE id = $1`, [p.id, [label]]);
  }
  await db.query(
    `INSERT INTO supporters (person_id, ssid, activated_at, activated_by, record_status, legacy_source) VALUES ($1, $2, NOW(), $3, 'Active', 'test account')
     ON CONFLICT (person_id) DO UPDATE SET record_status = 'Active', updated_at = NOW()`, [p.id, a.ssid, actor.personId]);
  const year = await currentYear(db);
  await db.query(
    `INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at, activated_by)
     VALUES ($1, $2, 'Returning', 'Active', 'Available', NOW(), $3)
     ON CONFLICT (person_id, program_year) DO UPDATE SET annual_status = 'Active', availability = 'Available', updated_at = NOW()`,
    [p.id, year.label, actor.personId]);
  // Comfortable with every topic, so the topic minimum never hides it from a coordinator who wants it.
  await db.query(
    `INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id)
     SELECT $1, key, 2, 'Very Comfortable', NOW(), 'test-account:' || key FROM topics
     ON CONFLICT (person_id, topic_key) DO UPDATE SET score = 2, response = 'Very Comfortable'`, [p.id]);
  return p.id;
}

async function endSessions(db, slot, reason) {
  await db.query(
    `UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = $2
      WHERE revoked_at IS NULL AND person_id = (SELECT person_id FROM test_accounts WHERE slot = $1)`, [slot, reason]);
}

/* The Admin sign-in for a test account (actions/master.mjs). The same one refusal whatever went wrong, and the
 * password is always checked, so the time taken says nothing about which. */
export async function testSignin(db, a, password, { ip = "", req = null } = {}) {
  const row = (await db.query(`SELECT * FROM test_accounts WHERE slot = $1 FOR UPDATE`, [a.slot])).rows[0];
  const ok = verifyPassword(String(password || ""), row && row.password_hash ? row.password_hash : decoyHash());
  if (!row || !row.password_hash || !ok || !row.enabled || !row.person_id) {
    const reason = !row || !row.password_hash ? "not set up" : !ok ? "wrong password" : "switched off";
    await audit(db, { actorKind: "system", action: "auth.test_refused", outcome: "refused", details: { slot: a.slot, reason } });
    await recordSignin(db, { personId: row ? row.person_id : null, method: "test", outcome: "refused", reason, ip, req });
    return { refused: true };
  }
  const session = await createStaffSession(db, row.person_id);
  await audit(db, { actorId: row.person_id, action: "auth.signin", details: { method: "test" } });
  await recordSignin(db, { personId: row.person_id, method: "test", ip, req });
  return { session };
}

/* Act as a test account (actions/admin.mjs › ops.testAccounts.actAs): a holder of the testing.accounts
 * capability — a master account or a SPILL Admin — steps into the account exactly as testing.actAs steps
 * into a fictional person. The session is the account's own (its roles, nothing of the admin's), it
 * remembers who opened it (acting_for), and the start is written to the audit log with both identities,
 * as the fictional start is. Only one of the three test accounts can ever be named: a real person's
 * account is refused, never stepped into. The account's own switch governs the session — switched off,
 * or no password set yet, refuses the start — and the session reader (lib/sessions.mjs) ends the session
 * the moment the account is switched off, as it does the account's own sign-ins. */
export async function startActAs(db, actor, { slot = null, personId = null, session = null } = {}) {
  let row = null;
  if (slot !== null && slot !== undefined && slot !== "") {
    row = (await db.query(`SELECT * FROM test_accounts WHERE slot = $1`, [slotOf(slot).slot])).rows[0] || null;
  } else if (personId) {
    row = (await db.query(`SELECT * FROM test_accounts WHERE person_id = $1`, [String(personId)])).rows[0] || null;
  }
  if (!row) {
    // Naming a person who is not one of the test accounts is the refusal that matters: acting as a real
    // account is never on offer. A slot nobody has set up yet has no password, which is its own refusal.
    if (personId) throw new SpillError("test_account.not_test_account", "only a test account can be acted as", { status: 400 });
    throw new SpillError("test_account.no_password", "set a password first");
  }
  if (!row.person_id) throw new SpillError("test_account.off", "that test account is switched off", { status: 400 });
  const p = (await db.query(`SELECT id, name, account_kind, intranet_active FROM people WHERE id = $1`, [row.person_id])).rows[0];
  if (!p || p.account_kind !== "test") {
    throw new SpillError("test_account.not_test_account", "only a test account can be acted as", { status: 400 });
  }
  if (p.id === actor.personId) throw new SpillError("test_account.self", "you cannot act as your own account", { status: 400 });
  if (!row.password_hash) throw new SpillError("test_account.no_password", "set a password first");
  // Switching off also puts the person inactive (switchTestAccount), so both are the one refusal: off.
  if (!row.enabled || !p.intranet_active) throw new SpillError("test_account.off", "that test account is switched off", { status: 400 });
  const minted = await createStaffSession(db, p.id, { actingFor: actor.personId, authAt: session ? session.auth_at : undefined });
  await audit(db, { actorId: actor.personId, action: "testing.act_as", targetType: "person", targetId: p.id });
  return { session: minted, personId: p.id, name: p.name };
}
