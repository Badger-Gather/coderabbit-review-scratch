/* The six SPILL roles (the owner's rulings, 9 October 2026): the labels the intranet sends, what each role
 * starts with, what waits for confirmation in SPILL, and how queries find the people who hold a role or a
 * permission. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, personId } from "./helpers.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const roles = () => import("../netlify/lib/roles.mjs");
const person = (labels, extra = {}) => ({ id: "p", name: "Fictional", email: "fictional@example.org", account_kind: "intranet",
  intranet_active: true, removed_from_spill: false, intranet_roles: labels, ...extra });
const confirmed = (...rs) => rs.map((role) => ({ role, status: "confirmed" }));

test("exactly six roles, one label each, matched trimmed and case-insensitive; nothing else gives anything", async () => {
  const { SPILL_LABELS, ROLES, LABEL_FOR_ROLE, ROLE_BY_LABEL, rolesFromLabels } = await roles();
  assert.deepEqual(SPILL_LABELS, ["Associate Director of Badger SPILL", "SPILL Membership Coordinator", "SPILL Operations Coordinator",
    "SPILL Response Coordinator", "SPILL Technical Coordinator", "SPILL Student Supporter"]);
  assert.deepEqual(ROLES, ["associate_director", "membership_coordinator", "operations_coordinator", "response_coordinator", "technical_coordinator", "supporter"]);
  for (const r of ROLES) assert.equal(ROLE_BY_LABEL[LABEL_FOR_ROLE[r].toLowerCase()], r);
  assert.deepEqual(rolesFromLabels(["  spill response COORDINATOR\t", "spill student supporter "]), ["response_coordinator", "supporter"]);
  assert.deepEqual(rolesFromLabels(SPILL_LABELS), ROLES);
  // The old labels and SPILL's former permission types are not roles: the intranet no longer sends them.
  assert.deepEqual(rolesFromLabels(["Student Supporter", "Response Coordinator", "Coordinator", "Trainee", "Membership Coordinator",
    "Leadership Reviewer", "Identity Mapping Purge", "SPILL Content Editor", "SPILL Technical Administrator", "Backup Response Coordinator"]), []);
  assert.deepEqual(rolesFromLabels(null), []);
});

test("what each role starts with: the rulings' areas, and confirmed Associate Directors can also handle responses", async () => {
  const { CAPABILITIES } = await roles();
  const has = (r, ...cs) => cs.every((c) => CAPABILITIES[r].includes(c));
  const lacks = (r, ...cs) => cs.every((c) => !CAPABILITIES[r].includes(c));
  // Associate Director: leadership review, identity purge, membership, the website and the technical side; not live cases.
  assert.ok(has("associate_director", "leadership.read", "leadership.act", "leadership.reveal", "purge.preview", "purge.execute",
    "membership.read", "membership.activate", "applicants.manage", "content.edit", "content.publish", "ops.audit", "ops.health", "roles.view", "roles.confirm"));
  assert.ok(has("associate_director", "case.read", "case.queue", "case.claim", "case.identity", "inbound.resolve"));
  // Leadership Applications (21 November 2026): the Associate Director and the Operations Coordinator run them.
  assert.ok(has("associate_director", "advancement.read", "advancement.review", "advancement.configure", "advancement.confirm"));
  assert.ok(has("operations_coordinator", "advancement.read", "advancement.review", "advancement.configure", "advancement.confirm"));
  // (Membership gained this area in the sunset fold, 6 December 2026 — asserted with the fold below.)
  assert.ok(has("membership_coordinator", "membership.read", "membership.activate", "applicants.read", "applicants.manage"));
  // Recruitment approval and sight of Roles & Permissions (the owner's rulings, 6 December 2026):
  // Membership drafts recruitment mail, so it approves and sends it too, and it can open the
  // permissions table to look — it was the one staff role that could not.
  assert.ok(has("membership_coordinator", "recruitment.approve", "roles.view"));
  assert.ok(lacks("membership_coordinator", "case.read", "leadership.read"));
  // The sunset fold (the owner's ruling, 6 December 2026): Membership and Response carry the
  // website, technical and Leadership Applications areas whole, the union of what the Operations
  // and Technical Coordinators hold, ahead of those two roles being retired at a later step.
  assert.ok(has("membership_coordinator", "content.edit", "content.publish", "content.test_send", "ops.health", "ops.queue", "ops.audit", "ops.sync", "ops.signins",
    "advancement.read", "advancement.review", "advancement.configure", "advancement.confirm"));
  assert.ok(has("response_coordinator", "content.edit", "content.publish", "ops.audit", "ops.sync", "advancement.read", "advancement.confirm", "settings.mail", "settings.membership"));
  // The Operations Coordinator sees the case queue — references, stages and times only (the owner's
  // ruling, 6 December 2026); Membership does not gain it, and the queue stays with Response.
  assert.ok(has("operations_coordinator", "case.queue"));
  assert.ok(lacks("membership_coordinator", "case.queue"));
  // The owner's grants of 7 December 2026 (permissions review recommendations 3-8 and 10;
  // recommendation 9 held): the Technical Coordinator reads and closes bug reports and sees
  // email-open figures (both left the master-only set for that role); the Response Coordinator
  // sees Service Metrics and manages the mail queue; Membership reads Leadership Applications
  // and the sign-in log. Supporter records stay with Membership and the Associate Director.
  assert.ok(has("technical_coordinator", "ops.bugs", "mail.opens"));
  assert.ok(has("associate_director", "ops.metrics"), "the Associate Director holds every coordinator area, the workload duty included");
  assert.ok(has("response_coordinator", "ops.metrics", "ops.queue"));
  assert.ok(has("membership_coordinator", "advancement.read", "ops.signins"));
  assert.ok(lacks("response_coordinator", "membership.read"), "recommendation 9 was held by the owner");
  assert.ok(lacks("membership_coordinator", "ops.bugs", "mail.opens"), "the site_reports duty is the Technical Coordinator's alone");
  assert.ok(lacks("operations_coordinator", "ops.bugs", "mail.opens"));
  // Operations Coordinator: the technical side, and Leadership Applications.
  assert.ok(has("operations_coordinator", "ops.health", "ops.queue", "ops.audit", "ops.sync", "settings.mail", "roles.view"));
  assert.ok(lacks("operations_coordinator", "content.edit", "membership.read", "case.read"));
  assert.ok(has("response_coordinator", "case.queue", "case.read", "case.identity", "case.claim", "inbound.resolve", "roles.view"));
  // Practice SPILL is Admin-only (the owner's ruling, 24 November 2026): no role starts with a practice permission.
  for (const r of Object.keys(CAPABILITIES)) assert.ok(lacks(r, "practice.own", "practice.send", "practice.review", "practice.library"), `${r} holds no practice permission`);
  assert.ok(lacks("response_coordinator", "leadership.read", "purge.execute", "roles.confirm"), "an Associate Director confirms roles, not a Response Coordinator");
  // Technical Coordinator: the website and its forms, and the technical side.
  assert.ok(has("technical_coordinator", "content.edit", "content.publish", "content.test_send", "ops.audit", "roles.view"));
  assert.ok(lacks("technical_coordinator", "case.read", "membership.read", "leadership.read"));
  // Student Supporter: exactly what a trainee could do, and the directory (11 October 2026); live SPILLs come with activation.
  assert.deepEqual([...CAPABILITIES.supporter].sort(), ["advancement.apply", "directory.read", "forms.own", "portal.access", "resources.browse"]);
  for (const r of Object.keys(CAPABILITIES)) assert.ok(CAPABILITIES[r].includes("directory.read"), `${r} sees the directory`);
});

test("an Associate Director's leadership and purge wait for confirmation; membership, website and technical apply at once", async () => {
  const { buildPrincipal } = await roles();
  const p = buildPrincipal({ person: person(["Associate Director of Badger SPILL"]) });
  assert.deepEqual(p.roles, ["associate_director"]);
  assert.deepEqual(p.pending, ["associate_director"]);
  for (const c of ["membership.read", "applicants.manage", "content.edit", "ops.audit", "settings.leadership", "portal.access"]) assert.ok(p.has(c), c);
  for (const c of ["case.read", "case.queue", "case.identity", "inbound.resolve", "leadership.read", "leadership.act", "leadership.reveal", "purge.preview", "purge.execute", "roles.confirm"]) assert.equal(p.has(c), false, c);
  const ok = buildPrincipal({ person: person(["Associate Director of Badger SPILL"]), confirmations: confirmed("associate_director") });
  assert.deepEqual(ok.pending, []);
  assert.ok(ok.has("leadership.reveal") && ok.has("purge.execute") && ok.has("roles.confirm"));
  // A confirmation in another role, or a declined one, is not a confirmation in this one.
  assert.equal(buildPrincipal({ person: person(["Associate Director of Badger SPILL"]), confirmations: confirmed("response_coordinator") }).has("leadership.read"), false);
  assert.equal(buildPrincipal({ person: person(["Associate Director of Badger SPILL"]), confirmations: [{ role: "associate_director", status: "declined" }] }).has("purge.execute"), false);
});

test("a Response Coordinator's SPILLs wait for confirmation, and the role's other permissions apply at once", async () => {
  const { buildPrincipal, isConfidentialCap, CAPABILITIES } = await roles();
  const p = buildPrincipal({ person: person(["SPILL Response Coordinator"]) });
  assert.deepEqual(p.pending, ["response_coordinator"]);
  for (const c of CAPABILITIES.response_coordinator) assert.equal(p.has(c), !isConfidentialCap(c), c);
  assert.ok(p.has("resources.browse") && !p.has("case.read") && !p.has("inbound.resolve") && !p.has("practice.review"));
  const ok = buildPrincipal({ person: person(["SPILL Response Coordinator"]), confirmations: confirmed("response_coordinator") });
  assert.ok(ok.has("case.read") && ok.has("case.identity"));
  assert.equal(ok.has("roles.confirm"), false, "confirmed, and still confirms nobody");
});

test("a Student Supporter not yet activated can do exactly what a trainee could; activation adds the live SPILLs", async () => {
  const { buildPrincipal, LIVE_SUPPORTER_CAPS } = await roles();
  const trainee = buildPrincipal({ person: person(["SPILL Student Supporter"]) });
  assert.deepEqual([...trainee.caps].sort(), ["advancement.apply", "directory.read", "forms.own", "portal.access", "resources.browse"]);
  assert.deepEqual(trainee.pending, []);
  assert.equal(trainee.liveSupporter, false);
  const noYear = buildPrincipal({ person: person(["SPILL Student Supporter"]), supporter: { record_status: "Active", ssid: "#9100" }, currentYearStatus: "Renewal Required" });
  assert.equal(noYear.has("assignment.own"), false, "an SSID without an Active year is not enough");
  const live = buildPrincipal({ person: person(["SPILL Student Supporter"]), supporter: { record_status: "Active", ssid: "#9100" }, currentYearStatus: "Active" });
  for (const c of LIVE_SUPPORTER_CAPS) assert.ok(live.has(c), c);
  assert.equal(live.has("case.read"), false);
  // Inactive, or removed from SPILL: nothing at all.
  assert.equal(buildPrincipal({ person: person(["SPILL Student Supporter"], { intranet_active: false }) }).caps.size, 0);
  assert.equal(buildPrincipal({ person: person(["SPILL Response Coordinator"], { removed_from_spill: true }), confirmations: confirmed("response_coordinator") }).caps.size, 0);
});

/* The owner's ruling, 9 October 2026: the intranet syncs who holds each role, an Associate Director
   confirms them, whatever the role, and a master admin is the fail-safe. */
test("who confirms: a confirmed Associate Director, every role; a master admin as the fail-safe; never a Response Coordinator", async () => {
  const { buildPrincipal, mayConfirm, confirmableRoles, CAPABILITIES, ROLES } = await roles();
  // The Operations Coordinator is confirmable since it gained the case queue (6 December 2026):
  // case.queue is confidential, so that one permission waits for the role's confirmation.
  assert.deepEqual(confirmableRoles(), ["associate_director", "operations_coordinator", "response_coordinator"]);
  const ad = buildPrincipal({ person: person(["Associate Director of Badger SPILL"]), confirmations: confirmed("associate_director") });
  for (const r of ROLES) assert.equal(mayConfirm(ad, r), true, r);
  assert.equal(mayConfirm(ad, "backup_response_coordinator"), false, "only SPILL's six roles");
  assert.equal(mayConfirm(buildPrincipal({ person: person(["Associate Director of Badger SPILL"]) }), "response_coordinator"), false,
    "not while their own confirmation as Associate Director waits");
  const rc = buildPrincipal({ person: person(["SPILL Response Coordinator"]), confirmations: confirmed("response_coordinator") });
  for (const r of ROLES) assert.equal(mayConfirm(rc, r), false, `a Response Coordinator confirms nobody: ${r}`);
  const both = buildPrincipal({ person: person(["SPILL Response Coordinator", "Associate Director of Badger SPILL"]), confirmations: confirmed("response_coordinator") });
  assert.equal(mayConfirm(both, "response_coordinator"), false, "being a confirmed Response Coordinator gives nothing here");
  assert.equal(mayConfirm(buildPrincipal({ person: person(["SPILL Technical Coordinator"]) }), "technical_coordinator"), false, "without roles.confirm");
  assert.equal(mayConfirm(buildPrincipal({ person: { ...person([]), account_kind: "master" } }), "membership_coordinator"), true);
  // A role a master admin gives a confidential permission becomes one SPILL confirms.
  assert.deepEqual(confirmableRoles({ ...CAPABILITIES, membership_coordinator: [...CAPABILITIES.membership_coordinator, "case.read"] }),
    ["associate_director", "membership_coordinator", "operations_coordinator", "response_coordinator"]);
});

test("queries find a role's holders the way rolesFromLabels does, and a permission's holders the way every request does", async () => {
  const { holdsRoleSql } = await roles();
  const { holdersOf, canUse } = await import("../netlify/lib/access.mjs");
  const { viaPool } = await import("../netlify/lib/db.mjs");
  const kai = await personId("kai.outsider@example.org");
  await sql(`UPDATE people SET intranet_roles = ARRAY['  spill MEMBERSHIP coordinator '] WHERE id = $1`, [kai]);
  try {
    const mc = (await sql(`SELECT email FROM people p WHERE ${holdsRoleSql("p.intranet_roles", "membership_coordinator")} ORDER BY email`)).map((r) => r.email);
    assert.deepEqual(mc, ["kai.outsider@example.org", "morgan.lee@example.org"]);
  } finally {
    await sql(`UPDATE people SET intranet_roles = '{}' WHERE id = $1`, [kai]);
  }
  assert.equal(holdsRoleSql("p.intranet_roles", "trainee"), "FALSE");
  const emails = async (cap) => (await holdersOf(viaPool(), cap)).map((p) => p.email).sort();
  assert.deepEqual(await emails("case.claim"), ["avery.chen@example.org", "jordan.rivera@example.org", "priya.natarajan@example.org", "sam.okafor@example.org"], "confirmed response staff; Rowan waits");
  assert.deepEqual(await emails("leadership.read"), ["avery.chen@example.org", "priya.natarajan@example.org"]);
  assert.deepEqual(await emails("practice.review"), [], "Practice SPILL is Admin-only (24 November 2026): no fixture holds Admin standing, so nobody is listed");
  // Since the sunset fold (6 December 2026) the Membership and Response Coordinators hold the
  // website area too, so their holders join the Technical Coordinator and Associate Directors here.
  assert.deepEqual(await emails("content.edit"), ["avery.chen@example.org", "casey.kim@example.org", "jordan.rivera@example.org", "morgan.lee@example.org", "priya.natarajan@example.org", "rowan.pending@example.org", "sam.okafor@example.org"]);
  assert.equal(await canUse(viaPool(), await personId("rowan.pending@example.org"), "case.claim"), false);
  assert.equal(await canUse(viaPool(), await personId("jordan.rivera@example.org"), "case.claim"), true);
});

test("the Hand Off picker's short titles: the highest title a person holds, a coordinator's area alone, no title for a supporter", async () => {
  const { buildPrincipal, shortTitleFor } = await roles();
  const { holdersOf } = await import("../netlify/lib/access.mjs");
  const { viaPool } = await import("../netlify/lib/db.mjs");
  const title = (labels, extra = {}, confirmations = []) => shortTitleFor(buildPrincipal({ person: person(labels, extra), confirmations }));
  // A coordinator shows the area word alone; the Associate Director shows in full.
  assert.equal(title(["SPILL Membership Coordinator"]), "Membership");
  assert.equal(title(["SPILL Operations Coordinator"]), "Operations");
  assert.equal(title(["SPILL Response Coordinator"]), "Response");
  assert.equal(title(["SPILL Technical Coordinator"]), "Technical");
  assert.equal(title(["Associate Director of Badger SPILL"]), "Associate Director");
  // The highest title wins: Associate Director over a coordinator area, Admin over both.
  assert.equal(title(["SPILL Response Coordinator", "Associate Director of Badger SPILL"]), "Associate Director");
  assert.equal(title(["SPILL Membership Coordinator"], { intranet_title: "Managing Director", intranet_admin_designee: true }, confirmed("spill_admin_title")), "Admin");
  // Two coordinator areas: the first in ROLES order, whichever order the labels arrived in.
  assert.equal(title(["SPILL Technical Coordinator", "SPILL Membership Coordinator"]), "Membership");
  // A Student Supporter has no short title; neither does a person with no SPILL role.
  assert.equal(title(["SPILL Student Supporter"]), null);
  assert.equal(title([]), null);
  // The picker list itself carries the titles, read from the same principal every request uses.
  const byEmail = Object.fromEntries((await holdersOf(viaPool(), "case.claim")).map((x) => [x.email, x.title]));
  assert.deepEqual(byEmail, { "avery.chen@example.org": "Associate Director", "jordan.rivera@example.org": "Response",
    "priya.natarajan@example.org": "Associate Director", "sam.okafor@example.org": "Response" });
  const membership = Object.fromEntries((await holdersOf(viaPool(), "membership.read")).map((x) => [x.email, x.title]));
  assert.equal(membership["morgan.lee@example.org"], "Membership");
  // The Managing Director title makes the holder an Admin in the list too, once Connect names
  // them the SPILL Admin designee and a current Admin confirms the grant (the 2 December 2026
  // narrowing); it ends with the title.
  const jordan = await personId("jordan.rivera@example.org");
  await sql(`UPDATE people SET intranet_title = 'Managing Director', intranet_admin_designee = true WHERE id = $1`, [jordan]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin_title', 'confirmed', NOW(), 'fictional')`, [jordan]);
  try {
    const now = Object.fromEntries((await holdersOf(viaPool(), "case.claim")).map((x) => [x.email, x.title]));
    assert.equal(now["jordan.rivera@example.org"], "Admin");
  } finally {
    await sql(`DELETE FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin_title'`, [jordan]);
    await sql(`UPDATE people SET intranet_title = '', intranet_admin_designee = false WHERE id = $1`, [jordan]);
  }
  // A supporter reached through a cap they hold carries no title, so the picker shows the name alone.
  const portal = Object.fromEntries((await holdersOf(viaPool(), "portal.access")).map((x) => [x.email, x.title]));
  assert.equal(portal["alex.moreno@example.org"], null);
});

test("migration 012 carries a Leadership Reviewer's confirmation over to Associate Director and keeps the old row as history", async () => {
  const fs = await import("node:fs/promises");
  const text = await fs.readFile(new URL("../netlify/database/migrations/012_six_roles/migration.sql", import.meta.url), "utf8");
  const casey = await personId("casey.kim@example.org");
  const morgan = await personId("morgan.lee@example.org");
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'leadership_reviewer', 'confirmed', NOW(), 'fictional'),
    ($1, 'identity_purger', 'confirmed', NOW(), 'fictional'), ($2, 'identity_purger', 'confirmed', NOW(), 'fictional')`, [casey, morgan]);
  try {
    // A whole migration file is many statements: through the adapter's exec where it has
    // one (PGlite refuses multi-statement text on its prepared path), as
    // profile-photos.test.mjs runs its migration files.
    const { getAdapter } = await import("../netlify/lib/db.mjs");
    const a = await getAdapter();
    for (let i = 0; i < 2; i++) await (a.exec ? a.exec(text) : a.query(text));   // safe to run again
    const rows = await sql(`SELECT person_id, role, status, note FROM role_confirmations WHERE person_id = ANY($1) ORDER BY person_id, role`, [[casey, morgan]]);
    const of = (id, role) => rows.find((r) => r.person_id === id && r.role === role) || null;
    assert.equal(of(casey, "associate_director").status, "confirmed");
    assert.equal(of(casey, "associate_director").note, "carried over from Leadership Reviewer");
    assert.equal(of(casey, "leadership_reviewer").status, "revoked");
    assert.equal(of(casey, "identity_purger").status, "revoked");
    assert.equal(of(morgan, "associate_director"), null, "a purge confirmation alone carries nothing over");
    assert.equal(of(morgan, "identity_purger").status, "revoked");
  } finally {
    await sql(`DELETE FROM role_confirmations WHERE person_id = ANY($1) AND role IN ('associate_director', 'leadership_reviewer', 'identity_purger')`, [[casey, morgan]]);
  }
});
