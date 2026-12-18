/* Audit S02 (Hydrogen cross-family audit, validated 4 December 2026) — the permission
 * proofs for HIGH-2, kept as regression tests, in the standalone-roster world.
 *
 * HIGH-2a: a roster admin (the Membership Coordinator) must never set their OWN roles:
 * roles assigned on the roster stand confirmed at once, so self-assignment of a master
 * role was self-promotion with no second person anywhere. The attempt must refuse as
 * roster.self, the same refusal setActive already gives, and leave no confirmation.
 * Assigning roles to someone else is untouched.
 *
 * HIGH-2b: a set-password link from the roster is a first setup only. Before the fix a
 * link could be issued for an account that already had a password — and whoever
 * redeemed it became that account. Once an account has a password, setupLink must
 * refuse; an account with no password yet still gets its first link. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, api, loadApp } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

let db1, tx, admin;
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
  admin = await import("../netlify/lib/domain/roster-admin.mjs");
  await loadApp();
  ADMIN.personId = await addPerson("admin@example.edu", ["SPILL Membership Coordinator"], { name: "Admin" });
});
after(async () => { await db1.close(); await closeAdmin(); });

test("HIGH-2a: a roster admin cannot set their own roles; someone else's still confirm at once", async () => {
  for (const label of ["Associate Director of Badger SPILL", "SPILL Response Coordinator"]) {
    await assert.rejects(
      () => tx((db) => admin.setRoles(db, ADMIN, ADMIN.personId, [label])),
      (e) => e.code === "roster.self",
      `self-assignment of ${label} must refuse`);
  }
  const mine = (await sql(`SELECT intranet_roles FROM people WHERE id = $1`, [ADMIN.personId]))[0];
  assert.deepEqual(mine.intranet_roles, ["SPILL Membership Coordinator"], "the refused calls changed nothing");
  const confs = await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND status = 'confirmed'`, [ADMIN.personId]);
  assert.equal(confs.length, 0, "no self-confirmation was written");

  const other = await tx((db) => admin.addPerson(db, ADMIN, { email: "new@example.edu", name: "New Person", roles: ["SPILL Student Supporter"] }));
  const roled = await tx((db) => admin.setRoles(db, ADMIN, other.person.id, ["SPILL Student Supporter", "SPILL Response Coordinator"]));
  assert.deepEqual(roled.person.roles, ["SPILL Student Supporter", "SPILL Response Coordinator"]);
  const conf = await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [other.person.id]);
  assert.equal(conf.length, 1);
  assert.equal(conf[0].status, "confirmed", "another person's assignment still confirms at once");
});

test("HIGH-2b: a set-password link is a first setup only", async () => {
  const added = await tx((db) => admin.addPerson(db, ADMIN, { email: "link@example.edu", name: "Link Person", roles: ["SPILL Student Supporter"] }));
  const link = await tx((db) => admin.setupLink(db, ADMIN, added.person.id));
  assert.ok(link.url.startsWith("/portal/#/set-password?token="), "a passwordless account gets its first link");
  const token = new URLSearchParams(link.url.split("?")[1]).get("token");
  const set = await api("auth.local.set", { token, password: "a long and memorable passphrase" });
  assert.equal(set.ok, true, JSON.stringify(set));

  await assert.rejects(
    () => tx((db) => admin.setupLink(db, ADMIN, added.person.id)),
    (e) => e.code === "roster.has_password",
    "an account that already has a password gets no further link");

  const fresh = await tx((db) => admin.addPerson(db, ADMIN, { email: "fresh@example.edu", name: "Fresh Person", roles: ["SPILL Student Supporter"] }));
  const link2 = await tx((db) => admin.setupLink(db, ADMIN, fresh.person.id));
  assert.ok(link2.url.startsWith("/portal/#/set-password?token="), "the refusal is the password, not the person asking");
});
