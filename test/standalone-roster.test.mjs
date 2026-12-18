/* Standalone roster (multi-campus Phase 2, W3): the campus's own people, kept in SPILL.
 * The roster provider reads the local rows back as contract records, so a session's
 * fifteen-minute revalidation — the check that failed closed while the roster was a
 * stub — now runs against the campus's own say. The roster admin (domain/roster-admin.mjs,
 * through the real router) adds people inside the campus's domains, assigns the six role
 * labels with the assignment itself confirming a master role, switches accounts off and
 * on (access ends at once), and hands out set-password links. Suspension covers local
 * rows through the existing member.suspend / member.restore. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, api, loadApp, sessionFor } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

let db1, tx, roster, admin, suspension, accounts;
const ADMIN = { personId: null };

async function addPerson(email, roles = ["SPILL Student Supporter"], extra = {}) {
  const rows = await sql(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, connect_active, account_kind)
     VALUES ($1, $2, '{}', $3, $3, '', TRUE, $4, FALSE, '', TRUE, 'local') RETURNING id`,
    [`local:${email}`, email, extra.name || "Person", roles]);
  return rows[0].id;
}

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ localAccounts: true, domains: ["example.edu"] });
  ({ tx } = await import("../netlify/lib/db.mjs"));
  roster = await import("../netlify/lib/providers/standalone-roster.mjs");
  admin = await import("../netlify/lib/domain/roster-admin.mjs");
  suspension = await import("../netlify/lib/domain/suspension.mjs");
  accounts = await import("../netlify/lib/providers/standalone-accounts.mjs");
  await loadApp();
  ADMIN.personId = await addPerson("admin@example.edu", ["SPILL Membership Coordinator"], { name: "Admin" });
});
after(async () => { await db1.close(); await closeAdmin(); });

test("accountStatus reads the campus's own rows back as contract records", async () => {
  const id = await addPerson("ada@example.edu");
  const recs = await tx((db) => roster.accountStatus(db, ["local:ada@example.edu", "local:nobody@example.edu"]));
  assert.equal(recs.length, 1);
  assert.equal(recs[0].sub, "local:ada@example.edu");
  assert.equal(recs[0].email, "ada@example.edu");
  assert.equal(recs[0].active, true);
  assert.deepEqual(recs[0].spillRoles, ["SPILL Student Supporter"]);
  await tx((db) => admin.setActive(db, ADMIN, id, false));
  const off = await tx((db) => roster.accountStatus(db, ["local:ada@example.edu"]));
  assert.equal(off[0].active, false);
  await tx((db) => admin.setActive(db, ADMIN, id, true));
});

test("a session's revalidation runs against the campus roster — and ends when it says off", async () => {
  const id = await addPerson("grace@example.edu");
  const { createStaffSession, readStaffSession } = await import("../netlify/lib/sessions.mjs");
  const s = await tx((db) => createStaffSession(db, id));
  // Age the session past the revalidation interval, then read it back.
  await sql(`UPDATE staff_sessions SET validated_at = NOW() - INTERVAL '20 minutes'`);
  const okRead = await tx((db) => readStaffSession(db, s.token));
  assert.ok(okRead && okRead.principal, "the session stands after revalidation");
  await tx((db) => admin.setActive(db, ADMIN, id, false));
  await sql(`UPDATE staff_sessions SET validated_at = NOW() - INTERVAL '20 minutes'`);
  await assert.rejects(
    () => tx((db) => readStaffSession(db, s.token)),
    (e) => ["auth.inactive", "auth.expired", "auth.required"].includes(e.code));
});

test("roster admin: add, duplicate and domain boundary, roles and confirmation", async () => {
  const added = await tx((db) => admin.addPerson(db, ADMIN, { email: "new@example.edu", name: "New Person", roles: ["SPILL Student Supporter"] }));
  assert.equal(added.person.email, "new@example.edu");
  assert.equal(added.person.active, true);
  await assert.rejects(() => tx((db) => admin.addPerson(db, ADMIN, { email: "new@example.edu", name: "Again", roles: [] })),
    (e) => e.code === "roster.duplicate");
  await assert.rejects(() => tx((db) => admin.addPerson(db, ADMIN, { email: "else@other.edu", name: "Else", roles: [] })),
    (e) => e.code === "roster.domain");
  await assert.rejects(() => tx((db) => admin.addPerson(db, ADMIN, { email: "bad", name: "Bad", roles: [] })),
    (e) => e.code === "roster.address");
  await assert.rejects(() => tx((db) => admin.setRoles(db, ADMIN, added.person.id, ["Grand Poobah"])),
    (e) => e.code === "roster.roles");
  const roled = await tx((db) => admin.setRoles(db, ADMIN, added.person.id, ["SPILL Student Supporter", "SPILL Response Coordinator"]));
  assert.deepEqual(roled.person.roles, ["SPILL Student Supporter", "SPILL Response Coordinator"]);
  const conf = await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [added.person.id]);
  assert.equal(conf.length, 1);
  assert.equal(conf[0].status, "confirmed");
  const audits = await sql(`SELECT action FROM audit_log WHERE target_id = $1`, [added.person.id]);
  assert.ok(audits.some((a) => a.action === "roster.added"));
  assert.ok(audits.some((a) => a.action === "roster.roles"));
});

test("roster admin: switching off ends sessions at once; the setup link sets a password", async () => {
  const added = await tx((db) => admin.addPerson(db, ADMIN, { email: "link@example.edu", name: "Link Person", roles: ["SPILL Student Supporter"] }));
  const link = await tx((db) => admin.setupLink(db, ADMIN, added.person.id));
  assert.ok(link.url.startsWith("/portal/#/set-password?token="));
  const token = new URLSearchParams(link.url.split("?")[1]).get("token");
  const set = await api("auth.local.set", { token, password: "a long and memorable passphrase" });
  assert.equal(set.ok, true, JSON.stringify(set));
  // The new session dies when the account is switched off.
  await tx((db) => admin.setActive(db, ADMIN, added.person.id, false));
  const sessions = await sql(`SELECT revoked_at FROM staff_sessions WHERE person_id = $1`, [added.person.id]);
  assert.ok(sessions.length >= 1 && sessions.every((s) => s.revoked_at), "every session revoked");
  const back = await tx((db) => admin.setActive(db, ADMIN, added.person.id, true));
  assert.equal(back.person.active, true);
  await assert.rejects(() => tx((db) => admin.setActive(db, ADMIN, ADMIN.personId, false)),
    (e) => e.code === "roster.self");
});

test("applicant accounts are made on the local roster", async () => {
  const created = await tx((db) => roster.applicantAccount(db, { email: "hopeful@example.edu", name: "Hopeful", pronouns: "they/them" }));
  assert.equal(created.outcome, "created");
  assert.equal(created.person.sub, "local:hopeful@example.edu");
  const again = await tx((db) => roster.applicantAccount(db, { email: "hopeful@example.edu", name: "Hopeful", pronouns: "" }));
  assert.equal(again.outcome, "existing");
  const row = (await sql(`SELECT id FROM people WHERE lower(email) = 'hopeful@example.edu'`))[0];
  await tx((db) => admin.setActive(db, ADMIN, row.id, false));
  const inactive = await tx((db) => roster.applicantAccount(db, { email: "hopeful@example.edu", name: "Hopeful", pronouns: "" }));
  assert.equal(inactive.outcome, "inactive");
  const link = await tx((db) => roster.accountSetupLink(db, "local:hopeful@example.edu"));
  assert.ok(link.url && link.url.includes("/set-password?token="));
  const notOurs = await tx((db) => roster.accountSetupLink(db, "local:ghost@example.edu"));
  assert.deepEqual(notOurs, { notOurs: true });
});

test("suspension covers local rows: a coordinator can be suspended, an Admin-label holder cannot", async () => {
  const coord = await addPerson("coord@example.edu", ["SPILL Membership Coordinator"]);
  const boss = await addPerson("boss@example.edu", ["SPILL Admin"]);
  const coordRow = (await sql(`SELECT * FROM people WHERE id = $1`, [coord]))[0];
  const bossRow = (await sql(`SELECT * FROM people WHERE id = $1`, [boss]))[0];
  assert.equal(suspension.suspendable(coordRow), true);
  assert.equal(suspension.suspendable(bossRow), false);
  const actor = { personId: ADMIN.personId };
  await tx((db) => suspension.suspend(db, actor, coord));
  const mid = (await sql(`SELECT suspended_at, intranet_active FROM people WHERE id = $1`, [coord]))[0];
  assert.ok(mid.suspended_at);
  assert.equal(mid.intranet_active, false);
  await tx((db) => suspension.restore(db, actor, coord));
  const end = (await sql(`SELECT suspended_at, intranet_active FROM people WHERE id = $1`, [coord]))[0];
  assert.equal(end.suspended_at, null);
  assert.equal(end.intranet_active, true);
});

test("the roster actions answer through the router, with membership.roster's permission", async () => {
  const cookie = await sessionFor("admin@example.edu");
  const list = await api("roster.list", {}, { cookie });
  assert.equal(list.ok, true, JSON.stringify(list));
  assert.ok(list.people.some((p) => p.email === "ada@example.edu"));
  const added = await api("roster.add", { email: "router@example.edu", name: "Router Person", roles: [] }, { cookie });
  assert.equal(added.ok, true, JSON.stringify(added));
});
