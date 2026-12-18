/* The owner's rulings of 21 November 2026 and 2 December 2026: the Managing Director title is
 * the one that can grant SPILL Admin — narrowed on 2 December 2026 to the ONE Managing Director
 * Connect designates as the SPILL Admin designee, and only once a CURRENT SPILL Admin confirms
 * the grant inside SPILL.
 *
 * The title and the designation cross from Connect with the account feed (contract §4) into
 * people.intranet_title and people.intranet_admin_designee. The designee's grant waits as a
 * pending role_confirmations row (role spill_admin_title) and gives no Admin access until it is
 * confirmed; a Managing Director who is not the designee produces no grant at all. The grant is
 * kept apart from the SPILL Admin label and its confirmation, so neither grant can cancel the
 * other. ADMIN_LIMIT counts label confirmations only; the title's own limit is one confirmed
 * holder. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, cookieValue, personId } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.master@example.org";
const START = "fictional-start-1";
const AD = "priya.natarajan@example.org";      // a confirmed Associate Director
const at = (ip) => ({ "x-nf-client-connection-ip": ip });

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
});
after(async () => { await db.close(); await closeAdmin(); });

const resetLimits = () => sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
async function signInMaster(ip = "198.51.100.7") {
  await resetLimits();
  const r = await api("auth.master", { user: ACCOUNT, password: START }, { headers: at(ip) });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

async function syncPerson(rec) {
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  return tx((d) => applyIntranetPerson(d, rec, { source: "feed" }));
}

const JOSIE = { sub: "sub_fx_josie", email: "josie.fictional@example.org", name: "Josie Fictional", preferredName: "Josie",
  spillRoles: ["SPILL Student Supporter"], active: true };
const josieId = () => personId(JOSIE.email);
const titleRows = async (id) => sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin_title'`, [id]);
const labelRows = async (id) => sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [id]);
const audits = async (id, action) => (await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE target_id = $1 AND action = $2`, [id, action]))[0].n;

test("the designee's grant waits for confirmation and gives no Admin access until then", async () => {
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  const id = await josieId();
  assert.equal((await sql(`SELECT intranet_title FROM people WHERE id = $1`, [id]))[0].intranet_title, "Managing Director");
  assert.equal((await sql(`SELECT intranet_admin_designee FROM people WHERE id = $1`, [id]))[0].intranet_admin_designee, true);
  assert.equal((await titleRows(id))[0].status, "pending", "the sync opens a pending confirmation");
  assert.deepEqual(await labelRows(id), [], "the label's grant is not involved");

  const ck = await sessionFor(JOSIE.email);
  const me = await api("me", {}, { cookie: ck });
  assert.equal(me.ok, true, JSON.stringify(me));
  assert.equal(me.admin, false, "an unconfirmed grant gives no Admin access");
  assert.ok(me.pendingRoles.includes("spill_admin_title"), "she can sign in to see that it waits");
  assert.equal(me.caps.includes("roles.permissions"), false);
  assert.equal((await api("ops.permissions", {}, { cookie: ck })).ok, false, "an Admin-only area stays shut");

  // Listed under Role Confirmations as pending. A master admin may decide it; a confirmed
  // Associate Director — who confirms the ordinary roles — may not decide this one.
  const master = await signInMaster();
  const asMaster = await api("ops.roles", {}, { cookie: master });
  const rowM = asMaster.confirmations.find((x) => x.person_id === id && x.role === "spill_admin_title");
  assert.ok(rowM, "listed under Role Confirmations");
  assert.equal(rowM.status, "pending");
  assert.equal(rowM.canDecide, true, "a current SPILL Admin may decide it");
  const asAD = await api("ops.roles", {}, { cookie: await sessionFor(AD) });
  const rowA = asAD.confirmations.find((x) => x.person_id === id && x.role === "spill_admin_title");
  assert.ok(rowA, "visible to the roles screen");
  assert.equal(rowA.canDecide, false, "an Associate Director does not confirm this grant");

  assert.equal(await audits(id, "role.admin_title_designated"), 1, "the designation is audited");
});

test("a current SPILL Admin confirms the grant and the standing takes effect", async () => {
  const id = await josieId();
  const master = await signInMaster();
  const r = await api("ops.roles.decide", { personId: id, role: "spill_admin_title", decision: "confirm" }, { cookie: master });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await titleRows(id))[0].status, "confirmed");
  assert.equal(await audits(id, "role.confirmed"), 1, "the confirmation is audited");

  const me = await api("me", {}, { cookie: await sessionFor(JOSIE.email) });
  assert.equal(me.admin, true);
  assert.equal(me.pendingRoles.includes("spill_admin_title"), false, "nothing waits any more");
  for (const c of ["roles.permissions", "mail.opens", "testing.manage", "case.read", "leadership.read", "purge.execute"])
    assert.ok(me.caps.includes(c), c);
  assert.equal(me.caps.includes("master.password"), false, "the Admin account's own password stays its own");
  assert.equal(me.caps.includes("assignment.own"), false, "never matched, like the label");
  assert.equal((await api("ops.permissions", {}, { cookie: await sessionFor(JOSIE.email) })).ok, true, "an Admin-only area opens");

  // A record that omits the title and the designation leaves both in place.
  await syncPerson({ ...JOSIE });
  assert.equal((await api("me", {}, { cookie: await sessionFor(JOSIE.email) })).admin, true);
  assert.equal((await titleRows(id))[0].status, "confirmed");
});

const SECOND = { sub: "sub_fx_md_two", email: "md.two@example.org", name: "Second Director", preferredName: "Second",
  spillRoles: ["SPILL Student Supporter"], active: true };
const secondId = () => personId(SECOND.email);

test("moving the designation revokes the old grant and pends the new designee's", async () => {
  const jid = await josieId();
  await syncPerson({ ...SECOND, title: "Managing Director", spillAdminDesignee: true });
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: false });
  const sid = await secondId();

  assert.equal((await titleRows(jid))[0].status, "revoked", "the old designee's grant is revoked");
  assert.equal(await audits(jid, "role.admin_title_ended"), 1, "the ending is audited");
  assert.equal((await api("me", {}, { cookie: await sessionFor(JOSIE.email) })).admin, false, "the old designee's standing ends");

  assert.equal((await titleRows(sid))[0].status, "pending", "the new designee's grant waits");
  const meS = await api("me", {}, { cookie: await sessionFor(SECOND.email) });
  assert.equal(meS.admin, false);
  assert.ok(meS.pendingRoles.includes("spill_admin_title"));

  // The former designee is no longer an Admin, so she cannot confirm the new grant.
  const refused = await api("ops.roles.decide", { personId: sid, role: "spill_admin_title", decision: "confirm" }, { cookie: await sessionFor(JOSIE.email) });
  assert.equal(refused.ok, false, "only a current SPILL Admin confirms");

  const master = await signInMaster();
  assert.equal((await api("ops.roles.decide", { personId: sid, role: "spill_admin_title", decision: "confirm" }, { cookie: master })).ok, true);
  assert.equal((await api("me", {}, { cookie: await sessionFor(SECOND.email) })).admin, true);

  // The title's own limit is one: if a stale sync ever leaves two people designated, a second
  // confirmation is refused while one title grant stands confirmed.
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  assert.equal((await titleRows(jid))[0].status, "pending", "a re-designation re-opens the row");
  const overLimit = await api("ops.roles.decide", { personId: jid, role: "spill_admin_title", decision: "confirm" }, { cookie: master });
  assert.equal(overLimit.code, "admin.limit", "a second confirmed title grant is refused");
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: false });
  assert.equal((await titleRows(jid))[0].status, "revoked");
});

test("a Managing Director who is not the designee produces no grant at all", async () => {
  const third = { sub: "sub_fx_md_three", email: "md.three@example.org", name: "Third Director", preferredName: "Third",
    spillRoles: ["SPILL Student Supporter"], active: true };
  await syncPerson({ ...third, title: "Managing Director", spillAdminDesignee: false });
  const id = await personId(third.email);
  assert.deepEqual(await titleRows(id), [], "no confirmation row opens");
  const me = await api("me", {}, { cookie: await sessionFor(third.email) });
  assert.equal(me.admin, false);
  assert.equal(me.pendingRoles.includes("spill_admin_title"), false, "nothing waits — there is no grant");
  const roles = await api("ops.roles", {}, { cookie: await sessionFor(AD) });
  assert.equal(roles.confirmations.some((x) => x.person_id === id && x.role === "spill_admin_title"), false, "not listed");

  // Title matching is unchanged: the exact title, trimmed and case-insensitive — and the
  // designation is what turns a match into a grant.
  await syncPerson({ ...third, title: "  managing director ", spillAdminDesignee: true });
  assert.equal((await titleRows(id))[0].status, "pending", "a matching title on the designee opens the grant");
  await syncPerson({ ...third, title: "Managing Director of Badger Supports", spillAdminDesignee: true });
  assert.equal((await titleRows(id))[0].status, "revoked", "a longer title is a different title, and the grant ends");
  await syncPerson({ ...third, title: "", spillAdminDesignee: false });
});

test("the standing ends when the title goes", async () => {
  const sid = await secondId();
  assert.equal((await api("me", {}, { cookie: await sessionFor(SECOND.email) })).admin, true);
  await syncPerson({ ...SECOND, title: "", spillAdminDesignee: false });
  assert.equal((await titleRows(sid))[0].status, "revoked");
  const me = await api("me", {}, { cookie: await sessionFor(SECOND.email) });
  assert.equal(me.admin, false);
  assert.equal(me.caps.includes("roles.permissions"), false);
});

const LABELLED = { sub: "sub_fx_labeladmin", email: "label.admin@example.org", name: "Label Admin", preferredName: "Label",
  spillRoles: ["SPILL Admin"], active: true };

test("the label grant is untouched by the title grant, in both directions", async () => {
  await syncPerson({ ...LABELLED });
  const id = await personId(LABELLED.email);
  assert.equal((await labelRows(id))[0].status, "pending");
  let me = await api("me", {}, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(me.admin, false);
  assert.ok(me.pendingRoles.includes("spill_admin"));

  // The title and the designation arrive: a second, separate row opens and waits; the standing
  // does NOT take effect, and the label's row is undisturbed.
  await syncPerson({ ...LABELLED, title: "Managing Director", spillAdminDesignee: true });
  me = await api("me", {}, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(me.admin, false, "the title's grant waits for its own confirmation now");
  assert.ok(me.pendingRoles.includes("spill_admin_title"));
  assert.equal((await titleRows(id))[0].status, "pending");
  assert.equal((await labelRows(id))[0].status, "pending", "the title neither confirms nor cancels the label's row");

  // A master admin confirms the title's row only: the standing takes effect, the label still waits.
  const master = await signInMaster();
  assert.equal((await api("ops.roles.decide", { personId: id, role: "spill_admin_title", decision: "confirm" }, { cookie: master })).ok, true);
  me = await api("me", {}, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(me.admin, true);
  assert.equal((await labelRows(id))[0].status, "pending");

  // The title goes: the title's row is revoked, the label's pending state is exactly where it was.
  await syncPerson({ ...LABELLED, title: "", spillAdminDesignee: false });
  me = await api("me", {}, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(me.admin, false);
  assert.ok(me.pendingRoles.includes("spill_admin"));
  assert.equal((await titleRows(id))[0].status, "revoked");
  assert.equal((await labelRows(id))[0].status, "pending");

  // An Admin confirms the label; the title coming and going now changes nothing.
  assert.equal((await api("ops.roles.decide", { personId: id, role: "spill_admin", decision: "confirm" }, { cookie: master })).ok, true);
  await syncPerson({ ...LABELLED, title: "Managing Director", spillAdminDesignee: true });
  assert.equal((await titleRows(id))[0].status, "pending", "the title's row re-opens, still separate");
  me = await api("me", {}, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(me.admin, true, "the confirmed label stands on its own");

  // Holding Admin standing by the label does not let her confirm her own title grant.
  const own = await api("ops.roles.decide", { personId: id, role: "spill_admin_title", decision: "confirm" }, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(own.ok, false, "nobody confirms their own grant");

  await syncPerson({ ...LABELLED, title: "", spillAdminDesignee: false });
  me = await api("me", {}, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(me.admin, true, "the confirmed label stands after the title goes");
  assert.equal((await labelRows(id))[0].status, "confirmed");
});

test("the two-seat cap counts label confirmations only; the title's grant stands apart from it", async () => {
  const master = await signInMaster();
  const second = { sub: "sub_fx_labeladmin2", email: "label.admin2@example.org", name: "Label Admin Two", preferredName: "Two",
    spillRoles: ["SPILL Admin"], active: true };
  await syncPerson(second);
  const secondIdL = await personId(second.email);
  assert.equal((await api("ops.roles.decide", { personId: secondIdL, role: "spill_admin", decision: "confirm" }, { cookie: master })).ok, true,
    "the second label confirmation fills the cap");

  const third = { sub: "sub_fx_labeladmin3", email: "label.admin3@example.org", name: "Label Admin Three", preferredName: "Three",
    spillRoles: ["SPILL Admin"], active: true };
  await syncPerson(third);
  const thirdId = await personId(third.email);
  const refused = await api("ops.roles.decide", { personId: thirdId, role: "spill_admin", decision: "confirm" }, { cookie: master });
  assert.equal(refused.code, "admin.limit", "a third label confirmation is still refused");

  // With both seats taken by labels, the designated Managing Director's grant can still be
  // confirmed — by a confirmed label Admin, a current SPILL Admin who is not a master admin.
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  const jid = await josieId();
  assert.equal((await titleRows(jid))[0].status, "pending");
  const byLabelAdmin = await api("ops.roles.decide", { personId: jid, role: "spill_admin_title", decision: "confirm" }, { cookie: await sessionFor(LABELLED.email) });
  assert.equal(byLabelAdmin.ok, true, JSON.stringify(byLabelAdmin));
  const me = await api("me", {}, { cookie: await sessionFor(JOSIE.email) });
  assert.equal(me.admin, true, "the office is not locked out by the label cap");
  assert.equal((await labelRows(thirdId))[0].status, "pending");
  await syncPerson({ ...JOSIE, title: "", spillAdminDesignee: false });
});

test("a decline of the title grant sticks until the designation cycles", async () => {
  const master = await signInMaster();
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  const id = await josieId();
  assert.equal((await titleRows(id))[0].status, "pending");
  assert.equal((await api("ops.roles.decide", { personId: id, role: "spill_admin_title", decision: "decline" }, { cookie: master })).ok, true);
  assert.equal((await titleRows(id))[0].status, "declined");

  // The feed keeps asserting the same designation: the decline stands, and no standing appears.
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  assert.equal((await titleRows(id))[0].status, "declined", "a re-sync does not undo a decline");
  assert.equal((await api("me", {}, { cookie: await sessionFor(JOSIE.email) })).admin, false);

  // The designation cycles away and back: only then does the question re-open.
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: false });
  assert.equal((await titleRows(id))[0].status, "revoked");
  await syncPerson({ ...JOSIE, title: "Managing Director", spillAdminDesignee: true });
  assert.equal((await titleRows(id))[0].status, "pending", "a fresh designation re-opens the question");
  await syncPerson({ ...JOSIE, title: "", spillAdminDesignee: false });
});
