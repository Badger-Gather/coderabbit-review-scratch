/* Roles & Permissions: what a master admin can give a role or take away, the rules the server applies
 * however the change arrives, and the settings wizards' one-step save. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, cookieValue, setSettingRaw, personId } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.permissions.master@example.org";
const START = "fictional-start-permissions";

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
});
after(async () => { await db.close(); await closeAdmin(); });

async function master() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}
const caps = async (cookie) => (await api("me", {}, { cookie })).caps;

test("every capability is in exactly one group, and the confidential groups hold exactly the confidential ones", async () => {
  const { ALL_CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const { CAP_GROUPS, isConfidentialCap, catalog } = await import("../netlify/lib/permissions.mjs");
  const seen = CAP_GROUPS.flatMap((g) => g.caps);
  assert.deepEqual([...seen].sort(), [...ALL_CAPABILITIES].sort(), "every capability, once");
  assert.equal(new Set(seen).size, seen.length, "no capability in two groups");
  for (const g of CAP_GROUPS) {
    for (const c of g.caps) if (g.confidential) assert.ok(isConfidentialCap(c), `${c} sits in a confidential group`);
  }
  assert.equal(catalog().length, CAP_GROUPS.length);
});

test("the rules: any permission for any staff role, none added to Student Supporters, fixed ones never move", async () => {
  const { addRefusal, removeRefusal, refusals, cleanOverrides, effectiveCapabilities } = await import("../netlify/lib/permissions.mjs");
  // Free form: a staff role can be given anything a role can hold, confidential permissions included (they then
  // wait for each holder's confirmation in the role, roles.mjs › buildPrincipal).
  assert.equal(addRefusal("technical_coordinator", "case.read"), null);
  assert.equal(addRefusal("membership_coordinator", "leadership.read"), null);
  assert.equal(addRefusal("operations_coordinator", "purge.execute"), null);
  assert.equal(addRefusal("membership_coordinator", "case.queue"), null, "Membership does not hold the queue by default (6 December 2026: it went to Operations and Response)");
  assert.equal(addRefusal("supporter", "ops.audit"), "own_work", "Student Supporters keep to their own work");
  assert.equal(addRefusal("supporter", "membership.activate"), "own_work");
  assert.deepEqual(cleanOverrides({ supporter: { add: ["ops.audit", "membership.read"] } }), {}, "a stored grant to Student Supporters does nothing");
  assert.equal(addRefusal("supporter", "case.read"), "supporter", "never SPILL text");
  assert.equal(addRefusal("supporter", "leadership.read"), "supporter", "flagged SPILLs never return to Student Supporters");
  assert.equal(addRefusal("supporter", "roles.confirm"), "confirm");
  assert.equal(addRefusal("supporter", "assignment.own"), "live", "live access follows activation");
  assert.equal(addRefusal("technical_coordinator", "testing.manage"), "master");
  assert.equal(addRefusal("associate_director", "roles.permissions"), "master", "only a master admin changes permissions");
  assert.equal(addRefusal("operations_coordinator", "roles.confirm"), "confirm");
  assert.equal(addRefusal("technical_coordinator", "content.edit"), "already");
  assert.equal(addRefusal("nobody", "ops.audit"), "unknown");
  for (const old of ["trainee", "leadership_reviewer", "identity_purger", "content_editor", "tech_admin"]) assert.equal(addRefusal(old, "ops.audit"), "unknown", `${old} is no longer a role`);
  assert.equal(addRefusal("technical_coordinator", "made.up"), "unknown");
  assert.equal(removeRefusal("technical_coordinator", "portal.access"), "everyone");
  assert.equal(removeRefusal("supporter", "practice.own"), "master", "Practice SPILL is Admin-only (24 November 2026): it never moves");
  assert.equal(addRefusal("response_coordinator", "practice.review"), "master");
  assert.equal(addRefusal("associate_director", "practice.send"), "master");
  assert.equal(removeRefusal("associate_director", "roles.confirm"), "confirm", "who confirms whom is fixed");
  assert.equal(removeRefusal("membership_coordinator", "case.queue"), "absent");
  assert.equal(removeRefusal("technical_coordinator", "content.publish"), null);
  assert.equal(removeRefusal("associate_director", "purge.execute"), null);

  assert.deepEqual(refusals([]), [{ role: "", cap: "", change: "", reason: "shape" }]);
  assert.deepEqual(refusals({ membership_coordinator: { add: "ops.audit" } }).map((x) => x.reason), ["shape"]);
  assert.deepEqual(refusals({ membership_coordinator: { add: ["case.queue"], remove: ["case.queue"] } }).map((x) => x.reason).sort(), ["absent", "both"]);
  assert.deepEqual(refusals({ membership_coordinator: { add: ["case.queue", "case.read"], remove: ["applicants.manage"] } }), []);
  assert.deepEqual(refusals({ leadership_reviewer: { add: ["ops.audit"] } }).map((x) => x.reason), ["unknown"], "a retired permission type");

  // A value written straight into the database is filtered the same way when it is applied, and a change
  // made before 9 October 2026 to a permission type that is no longer a role no longer applies.
  const raw = { membership_coordinator: { add: ["case.queue", "case.read", "case.queue"], remove: ["portal.access", "applicants.manage"] },
    supporter: { add: ["case.read", "ops.queue"] }, tech_admin: { add: ["case.read"] }, trainee: { add: ["ops.audit"] }, nobody: { add: ["x"] } };
  assert.deepEqual(cleanOverrides(raw), {
    membership_coordinator: { add: ["case.queue", "case.read"], remove: ["applicants.manage"] },
  });
  const eff = effectiveCapabilities(raw);
  assert.ok(eff.membership_coordinator.includes("case.queue") && eff.membership_coordinator.includes("case.read") && eff.membership_coordinator.includes("portal.access"));
  assert.equal(eff.membership_coordinator.includes("applicants.manage"), false);
  assert.equal(eff.supporter.includes("case.read"), false);
  assert.equal(eff.supporter.includes("ops.queue"), false, "Student Supporters keep to their own work");
  assert.deepEqual(Object.keys(eff).sort(), ["associate_director", "membership_coordinator", "operations_coordinator", "response_coordinator", "supporter", "technical_coordinator"]);
  assert.deepEqual(effectiveCapabilities(null).operations_coordinator, effectiveCapabilities({}).operations_coordinator);
});

test("Roles & Permissions: anyone who sees roles can read the table, only a master admin can change it", async () => {
  const { ROLES } = await import("../netlify/lib/roles.mjs");
  const ops = await sessionFor("taylor.brooks@example.org");
  const r = await api("ops.permissions", {}, { cookie: ops });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.equal(r.canEdit, false);
  assert.deepEqual(r.roles.map((x) => x.role), ROLES, "the six roles, as the columns");
  assert.ok(r.roles.some((x) => x.role === "technical_coordinator" && x.defaults.includes("content.publish")));
  assert.equal(r.roles.find((x) => x.role === "technical_coordinator").locks["portal.access"], "everyone");
  assert.equal(r.roles.find((x) => x.role === "supporter").locks["case.read"], "supporter");
  assert.equal(r.roles.find((x) => x.role === "membership_coordinator").locks["case.read"], undefined, "free to add");
  // Only the roles with a confidential permission are confirmed in SPILL; Rowan's waits.
  assert.deepEqual(r.roles.filter((x) => x.confirmable).map((x) => x.role), ["associate_director", "operations_coordinator", "response_coordinator"],
    "Operations joined the confirmed roles when it gained the confidential case queue (6 December 2026)");
  const rc = r.roles.find((x) => x.role === "response_coordinator");
  assert.deepEqual([rc.holders, rc.waiting], [3, 1]);
  assert.deepEqual(r.youConfirm, [], "an Operations Coordinator confirms nobody");
  // A supporter's live-SPILL access comes with activation, not the role, and the table says so.
  assert.deepEqual(r.roles.find((x) => x.role === "supporter").live, ["assignment.own", "availability.own"]);
  assert.ok(r.roles.every((x) => x.role === "supporter" || x.live.length === 0));
  assert.equal((await api("ops.permissions.save", { value: {}, version: r.version, reason: "x" }, { cookie: ops })).code, "perm.denied");
  const jordan = await api("ops.permissions", {}, { cookie: await sessionFor("jordan.rivera@example.org") });
  assert.equal(jordan.ok, true, "a Response Coordinator reads the table (roles.view)");
  assert.deepEqual(jordan.youConfirm, [], "and no longer confirms anyone");
  assert.deepEqual((await api("ops.permissions", {}, { cookie: await sessionFor("priya.natarajan@example.org") })).youConfirm,
    ["associate_director", "operations_coordinator", "response_coordinator"], "an Associate Director confirms every role SPILL confirms");
  // The Membership Coordinator reads the table too since the owner's ruling of 6 December 2026
  // gave that role roles.view; reading is all it gets — changing the table stays master-only.
  const morganTable = await api("ops.permissions", {}, { cookie: await sessionFor("morgan.lee@example.org") });
  assert.equal(morganTable.ok, true, "a Membership Coordinator reads the table (roles.view)");
  assert.equal(morganTable.canEdit, false);
  const m = await master();
  const mine = await api("ops.permissions", {}, { cookie: m });
  assert.equal(mine.canEdit, true);
  assert.deepEqual(mine.youConfirm, ["associate_director", "operations_coordinator", "response_coordinator"]);
});

test("a change applies from the next request, is kept in the history, and never touches a master admin", async () => {
  const m = await master();
  // The example person is the Technical Coordinator and the example permission is recruitment
  // management, which that role does not hold. (The example used to be the Membership Coordinator
  // and the audit log; since the grants and sunset fold of 6 December 2026 that role holds every
  // operations permission, and every leadership permission waits for confirmation.)
  const casey = await sessionFor("casey.kim@example.org");
  const before = await caps(casey);
  assert.ok(before.includes("content.publish") && !before.includes("recruitment.manage"));
  assert.equal((await api("member.recruitment", {}, { cookie: casey })).code, "perm.denied");

  const cur = await api("ops.permissions", {}, { cookie: m });
  const value = { technical_coordinator: { add: ["recruitment.manage"], remove: ["content.publish"] } };
  const saved = await api("ops.permissions.save", { value, version: cur.version }, { cookie: m });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.deepEqual(saved.overrides, { technical_coordinator: { add: ["recruitment.manage"], remove: ["content.publish"] } });

  const after = await caps(casey);
  assert.ok(after.includes("recruitment.manage") && !after.includes("content.publish"), "the same session, on its next request");
  assert.equal((await api("member.recruitment", {}, { cookie: casey })).ok, true);
  assert.equal((await api("public.refresh", {}, { cookie: casey })).code, "perm.denied", "the server refuses what was taken away");
  const ad = await caps(await sessionFor("priya.natarajan@example.org"));
  assert.ok(ad.includes("content.publish"), "only the role changed, not the other roles with the same area");
  const masterCaps = await caps(m);
  assert.ok(masterCaps.includes("content.publish") && masterCaps.includes("roles.permissions"), "a master admin keeps everything");

  const hist = await sql(`SELECT reason, version FROM settings_history WHERE key = 'roles.permissions' ORDER BY version DESC LIMIT 1`);
  assert.equal(hist[0].reason, "", "no reason is kept with the change");
  const audited = await sql(`SELECT details FROM audit_log WHERE action = 'permissions.change' ORDER BY id DESC LIMIT 1`);
  assert.deepEqual(audited[0].details.roles, ["technical_coordinator"]);
  const table = await api("ops.permissions", {}, { cookie: m });
  const row = table.roles.find((x) => x.role === "technical_coordinator");
  assert.ok(row.effective.includes("recruitment.manage") && !row.effective.includes("content.publish"));
  assert.equal(table.history[0].reason, hist[0].reason);

  // An edit made from an old copy of the table is refused, not merged.
  assert.equal((await api("ops.permissions.save", { value: {}, version: cur.version }, { cookie: m })).code, "version.conflict");
  // Back to the standard set.
  assert.equal((await api("ops.permissions.save", { value: {}, version: saved.version }, { cookie: m })).ok, true);
  assert.ok((await caps(casey)).includes("content.publish"));
});

test("a confidential permission given to another role waits for each holder's confirmation in it", async () => {
  const m = await master();
  const morgan = await sessionFor("morgan.lee@example.org");
  const id = await personId("morgan.lee@example.org");
  const cur = await api("ops.permissions", {}, { cookie: m });
  const saved = await api("ops.permissions.save", { value: { membership_coordinator: { add: ["case.read", "case.queue"] } }, version: cur.version }, { cookie: m });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  let version = saved.version;
  try {
    const now = await caps(morgan);
    assert.equal(now.includes("case.read"), false, "waits for confirmation");
    assert.ok(now.includes("membership.read"), "the rest of the role still applies");
    assert.equal((await api("coord.queue", {}, { cookie: morgan })).code, "perm.denied");
    // The role is now one SPILL confirms, and Morgan is listed to be confirmed at once.
    const table = await api("ops.permissions", {}, { cookie: m });
    assert.ok(table.roles.find((x) => x.role === "membership_coordinator").confirmable);
    const listed = await api("ops.roles", {}, { cookie: m });
    const row = listed.confirmations.find((x) => x.person_id === id && x.role === "membership_coordinator");
    assert.equal(row && row.status, "pending", JSON.stringify(listed.confirmations.map((x) => [x.email, x.role, x.status])));
    assert.equal(row.canDecide, true);
    // A Response Coordinator confirms nobody; an Associate Director confirms every role, this one included.
    const jordan = await sessionFor("jordan.rivera@example.org");
    assert.equal((await api("ops.roles.decide", { personId: id, role: "membership_coordinator", decision: "confirm" }, { cookie: jordan })).code, "perm.denied");
    const priya = await sessionFor("priya.natarajan@example.org");
    const listedForPriya = (await api("ops.roles", {}, { cookie: priya })).confirmations.find((x) => x.person_id === id && x.role === "membership_coordinator");
    assert.equal(listedForPriya && listedForPriya.canDecide, true);
    assert.equal((await api("ops.roles.decide", { personId: id, role: "membership_coordinator", decision: "confirm" }, { cookie: priya })).ok, true);
    assert.ok((await caps(morgan)).includes("case.read"), "confirmed: in effect");
    // Taken away again: gone at once, and the role is no longer one SPILL confirms.
    const back = await api("ops.permissions.save", { value: {}, version }, { cookie: m });
    assert.equal(back.ok, true);
    version = back.version;
    assert.equal((await caps(morgan)).includes("case.read"), false);
    assert.equal((await api("ops.roles", {}, { cookie: m })).confirmations.some((x) => x.role === "membership_coordinator"), false);
  } finally {
    const cur2 = await api("ops.permissions", {}, { cookie: m });
    if (Object.keys(cur2.overrides).length) await api("ops.permissions.save", { value: {}, version: cur2.version }, { cookie: m });
    await sql(`UPDATE role_confirmations SET status = 'pending', decided_by = NULL, decided_at = NULL WHERE person_id = $1 AND role = 'membership_coordinator'`, [id]);
  }
});

test("a refused change names every refusal and saves nothing; the general settings screen can't change permissions", async () => {
  const m = await master();
  const cur = await api("ops.permissions", {}, { cookie: m });
  const bad = await api("ops.permissions.save", { value: { supporter: { add: ["case.read", "ops.queue"] }, operations_coordinator: { remove: ["portal.access"] },
    associate_director: { add: ["roles.permissions"] }, tech_admin: { add: ["ops.audit"] } }, version: cur.version }, { cookie: m });
  assert.equal(bad.code, "permissions.refused");
  assert.deepEqual(bad.refusals.map((x) => `${x.role}:${x.cap}:${x.reason}`).sort(),
    ["associate_director:roles.permissions:master", "operations_coordinator:portal.access:everyone", "supporter:case.read:supporter", "supporter:ops.queue:own_work", "tech_admin::unknown"]);
  assert.equal((await api("ops.permissions", {}, { cookie: m })).version, cur.version, "nothing saved");
  const generic = await api("ops.setting.save", { key: "roles.permissions", value: { membership_coordinator: { add: ["ops.audit"] } } }, { cookie: m });
  assert.equal(generic.ok, false);
  const bulk = await api("ops.settings.apply", { changes: [{ key: "roles.permissions", value: {} }] }, { cookie: m });
  assert.equal(bulk.ok, false);
  // A value written straight into the database still can't do what the screen refuses.
  await setSettingRaw("roles.permissions", { supporter: { add: ["case.read", "leadership.read"] }, trainee: { add: ["ops.audit"] } });
  const alex = await caps(await sessionFor("alex.moreno@example.org"));
  assert.equal(alex.includes("case.read") || alex.includes("leadership.read"), false);
  await setSettingRaw("roles.permissions", {});
});

test("settings wizards save several settings as one change, or nothing at all", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const s = await api("ops.settings", {}, { cookie: tech });
  assert.equal(s.ok, true);
  assert.equal(s.settings.some((x) => x.key === "roles.permissions"), false, "permissions have their own screen");
  const v = (key) => (s.settings.find((x) => x.key === key) || {}).version;
  assert.equal((await api("ops.settings.apply", { changes: [] }, { cookie: tech })).code, "request.invalid");
  assert.equal((await api("ops.settings.apply", { changes: [{ key: "program.mode", value: "finals" }, { key: "program.mode", value: "standard" }] }, { cookie: tech })).code, "request.invalid");
  // One bad value: neither setting changes.
  const mixed = await api("ops.settings.apply", { changes: [{ key: "program.mode", value: "finals", version: v("program.mode") }, { key: "mail.mode", value: "loud", version: v("mail.mode") }] }, { cookie: tech });
  assert.equal(mixed.code, "request.invalid");
  assert.equal((await api("ops.settings", {}, { cookie: tech })).settings.find((x) => x.key === "program.mode").version, v("program.mode"), "rolled back");
  const ok = await api("ops.settings.apply", { changes: [{ key: "program.mode", value: "finals", version: v("program.mode") }, { key: "mail.mode", value: "paused", version: v("mail.mode") }] }, { cookie: tech });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.deepEqual(Object.keys(ok.versions).sort(), ["mail.mode", "program.mode"]);
  const hist = await sql(`SELECT key, reason FROM settings_history WHERE key IN ('program.mode','mail.mode') ORDER BY version DESC`);
  assert.ok(hist.slice(0, 2).every((h) => h.reason === ""), "no reason is kept with the change");
  assert.equal((await api("ops.settings.apply", { changes: [{ key: "program.mode", value: "standard", version: v("program.mode") }] }, { cookie: tech })).code, "version.conflict");
  // A role without the setting's permission is refused for that setting. (A Student Supporter is
  // the example: since the sunset fold of 6 December 2026 every coordinator role holds settings.program.)
  const alex = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("ops.settings.apply", { changes: [{ key: "program.mode", value: "standard" }] }, { cookie: alex })).code, "perm.denied");
});
