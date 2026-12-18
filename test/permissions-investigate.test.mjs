/* Find a permission problem (netlify/lib/access.mjs): the check agrees with what every request uses, names
 * everything in the way and who can fix it, lists who can do one thing, and keeps the router's refusals.
 * Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, cookieValue, personId } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.investigate.master@example.org";
const START = "fictional-start-investigate";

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
const check = async (who, email) => (await api("ops.permissions.person", { personId: await personId(email) }, { cookie: who })).explanation;
const kinds = (x) => x.why.map((b) => b.kind);

test("the check agrees with what every request uses, for every fictional person and every permission", async () => {
  const { loadPrincipal } = await import("../netlify/lib/people.mjs");
  const { viaPool } = await import("../netlify/lib/db.mjs");
  const { ALL_CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const tech = await sessionFor("taylor.brooks@example.org");
  const people = await sql(`SELECT id, email FROM people WHERE account_kind <> 'master'`);
  assert.ok(people.length >= 20, `${people.length} people`);
  for (const p of people) {
    const pr = await loadPrincipal(viaPool(), p.id);
    const r = await api("ops.permissions.person", { personId: p.id }, { cookie: tech });
    assert.equal(r.ok, true, `${p.email}: ${JSON.stringify(r).slice(0, 200)}`);
    const e = r.explanation;
    for (const cap of ALL_CAPABILITIES) {
      assert.equal(e.caps[cap].has, pr.has(cap), `${p.email} ${cap}`);
      if (e.caps[cap].has) assert.ok(e.caps[cap].via.length, `${p.email} ${cap}: has it, so says where from`);
      else assert.ok(e.caps[cap].why.length, `${p.email} ${cap}: lacks it, so says why`);
    }
    assert.deepEqual([...new Set(e.labels.filter((l) => ["on", "partly", "waiting", "declined"].includes(l.state)).map((l) => l.role))].sort(), [...pr.roles].sort(), `${p.email} roles`);
    assert.deepEqual(e.roles, pr.roles);
    assert.deepEqual(e.waiting, pr.pending);
  }
});

test("the label the check asks for is one SPILL reads, for every role, and the table sends them", async () => {
  const { LABEL_FOR_ROLE, ROLE_BY_LABEL, ROLES } = await import("../netlify/lib/roles.mjs");
  assert.deepEqual(Object.keys(LABEL_FOR_ROLE).sort(), [...ROLES].sort());
  for (const r of ROLES) assert.equal(ROLE_BY_LABEL[LABEL_FOR_ROLE[r].toLowerCase()], r, r);
  const r = await api("ops.permissions", {}, { cookie: await sessionFor("taylor.brooks@example.org") });
  assert.deepEqual(r.labelFor, { ...LABEL_FOR_ROLE });
  assert.equal(r.confirmedBy, undefined, "who confirms is fixed: an Associate Director, or a master admin (roles.mjs › mayConfirm)");
});

test("a role whose confidential permissions wait for confirmation: says so, and the rest of the role applies", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const e = await check(tech, "rowan.pending@example.org");
  assert.deepEqual(e.labels.map((l) => [l.label, l.role, l.state, l.confirm]), [["SPILL Response Coordinator", "response_coordinator", "partly", "waiting"]]);
  assert.deepEqual(e.roles, ["response_coordinator"]);
  assert.deepEqual(e.waiting, ["response_coordinator"]);
  const q = e.caps["case.queue"];
  assert.equal(q.has, false);
  assert.equal(q.near, true);
  assert.deepEqual(q.why, [{ kind: "waiting", role: "response_coordinator", decision: null }]);
  assert.equal(e.caps["practice.review"].has, false);
  assert.deepEqual(kinds(e.caps["practice.review"]), ["master_only"], "Practice SPILL is Admin-only (24 November 2026): no role gives it");
  assert.deepEqual(e.caps["portal.access"].via, [{ kind: "role", role: "response_coordinator" }, { kind: "onboarding" }], "not an activated supporter: onboarding too");
  // A confirmed holder: where it came from, and the confirmation on record.
  const j = await check(tech, "jordan.rivera@example.org");
  assert.deepEqual(j.caps["case.queue"].via, [{ kind: "role", role: "response_coordinator" }]);
  assert.equal(j.labels[0].state, "on");
  assert.equal(j.labels[0].confirm, "confirmed");
  assert.equal(j.labels[0].decision.status, "confirmed");
  // A role with no confidential permission is never confirmed.
  const casey = await check(tech, "casey.kim@example.org");
  assert.deepEqual(casey.labels.map((l) => [l.role, l.state, l.confirm]), [["technical_coordinator", "on", null]]);
  // Declined: the rest of the role still applies.
  const id = await personId("rowan.pending@example.org");
  await sql(`UPDATE role_confirmations SET status = 'declined', decided_at = NOW(), note = 'fictional' WHERE person_id = $1 AND role = 'response_coordinator'`, [id]);
  try {
    const d = await check(tech, "rowan.pending@example.org");
    assert.deepEqual(d.labels.map((l) => [l.state, l.confirm]), [["partly", "declined"]]);
    assert.deepEqual(kinds(d.caps["case.read"]), ["declined"]);
    assert.equal(d.caps["practice.review"].has, false, "Practice SPILL is Admin-only (24 November 2026), declined or not");
  } finally {
    await sql(`UPDATE role_confirmations SET status = 'pending', decided_at = NULL, note = '' WHERE person_id = $1 AND role = 'response_coordinator'`, [id]);
  }
});

test("live SPILLs: a supporter needs an activation record and an Active year, and the check says which is missing", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const sam = await check(tech, "sam.okafor@example.org");
  assert.deepEqual(sam.live, { on: false, activated: false, recordStatus: null, yearStatus: null });
  assert.deepEqual(sam.caps["assignment.own"].why, [{ kind: "not_activated", recordStatus: null }]);
  assert.equal(sam.caps["assignment.own"].near, true);
  const alex = await check(tech, "alex.moreno@example.org");
  assert.deepEqual(alex.caps["assignment.own"].via, [{ kind: "live" }]);
  const id = await personId("alex.moreno@example.org");
  await sql(`UPDATE supporter_years SET annual_status = 'Renewal Required' WHERE person_id = $1`, [id]);
  try {
    const later = await check(tech, "alex.moreno@example.org");
    assert.deepEqual(later.caps["availability.own"].why, [{ kind: "year", yearStatus: "Renewal Required" }]);
    assert.equal(later.live.on, false);
  } finally {
    await sql(`UPDATE supporter_years SET annual_status = 'Active' WHERE person_id = $1`, [id]);
  }
  // Someone who isn't a supporter at all: the label they would need.
  const casey = await check(tech, "casey.kim@example.org");
  assert.equal(casey.live, null);
  assert.deepEqual(casey.caps["assignment.own"].why, [{ kind: "no_role", giving: ["supporter"], addable: [], refused: [] }]);
  assert.equal(casey.caps["assignment.own"].near, false);
});

test("no role that gives it: names the roles that do, and whether a master admin could add it to one of theirs", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const e = await check(tech, "morgan.lee@example.org");
  // (The example used to be ops.audit; Membership holds it since the sunset fold, 6 December 2026.)
  assert.deepEqual(e.caps["case.queue"].why, [{ kind: "no_role", giving: ["associate_director", "operations_coordinator", "response_coordinator"], addable: ["membership_coordinator"], refused: [] }]);
  assert.deepEqual(e.caps["case.read"].why, [{ kind: "no_role", giving: ["associate_director", "response_coordinator"], addable: ["membership_coordinator"], refused: [] }]);
  assert.deepEqual(e.caps["testing.manage"].why, [{ kind: "master_only" }]);
  assert.equal(e.caps["case.read"].near, false);
  // Never SPILL text for a Student Supporter, and the check says why.
  const alex = await check(tech, "alex.moreno@example.org");
  assert.deepEqual(alex.caps["case.read"].why, [{ kind: "no_role", giving: ["associate_director", "response_coordinator"], addable: [], refused: [{ role: "supporter", reason: "supporter" }] }]);
});

test("added or taken away by a master admin: which role, who and when", async () => {
  const m = await master();
  const tech = await sessionFor("taylor.brooks@example.org");
  const cur = await api("ops.permissions", {}, { cookie: m });
  // The example person is the Technical Coordinator: the change gives them recruitment management
  // and takes content publishing away. (The example used to move the audit log to the Membership
  // Coordinator; that role holds it by default since the sunset fold, 6 December 2026.)
  const saved = await api("ops.permissions.save", { value: { technical_coordinator: { add: ["recruitment.manage"], remove: ["content.publish"] } }, version: cur.version }, { cookie: m });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  try {
    const e = await check(tech, "casey.kim@example.org");
    const added = e.caps["recruitment.manage"];
    assert.equal(added.has, true);
    assert.equal(added.via[0].kind, "added");
    assert.equal(added.via[0].role, "technical_coordinator");
    assert.equal(added.via[0].change.reason, "", "no reason is kept with the change");
    assert.equal(added.via[0].change.version, saved.version);
    const taken = e.caps["content.publish"];
    assert.equal(taken.has, false);
    assert.equal(taken.near, true);
    assert.deepEqual(kinds(taken), ["taken"]);
    assert.equal(taken.why[0].role, "technical_coordinator");
    assert.equal(taken.why[0].change.version, saved.version);
  } finally {
    const back = await api("ops.permissions.save", { value: {}, version: saved.version }, { cookie: m });
    assert.equal(back.ok, true);
  }
});

test("an inactive account, one removed from SPILL, a label SPILL doesn't read, and the generic Coordinator label", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const indigo = await personId("indigo.reyes@example.org");
  const kai = await personId("kai.outsider@example.org");
  await sql(`UPDATE people SET intranet_active = FALSE WHERE id = $1`, [indigo]);
  await sql(`UPDATE people SET intranet_roles = ARRAY['Coordinator', 'Peer Mentor'] WHERE id = $1`, [kai]);
  try {
    const i = await check(tech, "indigo.reyes@example.org");
    assert.deepEqual(i.labels.map((l) => l.state), ["off"]);
    assert.deepEqual(kinds(i.caps["practice.own"]), ["master_only"], "Practice SPILL is Admin-only (24 November 2026): that is the whole answer");
    assert.equal(i.person.active, false);
    const k = await check(tech, "kai.outsider@example.org");
    assert.deepEqual(k.labels.map((l) => [l.label, l.state]), [["Coordinator", "generic"], ["Peer Mentor", "unknown"]]);
    assert.equal(k.caps["portal.access"].has, false);
    assert.equal(k.caps["portal.access"].why[0].kind, "no_role");
    await sql(`UPDATE people SET removed_from_spill = TRUE WHERE id = $1`, [indigo]);
    assert.deepEqual(kinds((await check(tech, "indigo.reyes@example.org")).caps["practice.own"]), ["master_only"]);
  } finally {
    await sql(`UPDATE people SET intranet_active = TRUE, removed_from_spill = FALSE WHERE id = $1`, [indigo]);
    await sql(`UPDATE people SET intranet_roles = '{}' WHERE id = $1`, [kai]);
  }
});

test("who can do one thing: the roles that give it, who can now and through what, who nearly can and why not", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const q = await api("ops.permissions.who", { cap: "case.queue" }, { cookie: tech });
  assert.equal(q.ok, true);
  // Operations holds the queue since the owner's ruling of 6 December 2026; its holder is not
  // confirmed in the fixtures, so the queue waits for them and they stand in "nearly".
  assert.deepEqual(q.roles.filter((r) => r.gives).map((r) => r.role), ["associate_director", "operations_coordinator", "response_coordinator"]);
  assert.equal(q.master, true);
  assert.deepEqual(q.can.map((x) => x.person.email).sort(), ["avery.chen@example.org", "jordan.rivera@example.org", "priya.natarajan@example.org", "sam.okafor@example.org"]);
  assert.deepEqual(q.nearly.map((x) => [x.person.email, x.why[0].kind]).sort(), [["rowan.pending@example.org", "waiting"], ["taylor.brooks@example.org", "waiting"]]);
  const own = await api("ops.permissions.who", { cap: "assignment.own" }, { cookie: tech });
  assert.equal(own.roles.find((r) => r.role === "supporter").live, true);
  assert.equal(own.master, false, "a master admin account has no supporter record");
  assert.equal(own.can.length, 9);   // 8 active supporters + Wren Nakamura, the SC-14 fixture addition (Testing Mode Set 1, 24 November 2026)
  assert.ok(own.can.every((x) => x.via[0].kind === "live"));
  // Student Supporters not yet activated, the trainees among them.
  assert.deepEqual(own.nearly.map((x) => [x.person.email, x.why[0].kind]).sort(), [["harper.quinn@example.org", "not_activated"],
    ["indigo.reyes@example.org", "not_activated"], ["jules.bennett@example.org", "not_activated"], ["robin.newcomer@example.org", "not_activated"], ["sam.okafor@example.org", "not_activated"]]);
  assert.equal((await api("ops.permissions.who", { cap: "no.such" }, { cookie: tech })).code, "request.invalid");
});

test("refusals: counted per person and action, named in the error, listed with whether the person can do it now", async () => {
  const m = await master();
  const tech = await sessionFor("taylor.brooks@example.org");
  const casey = await sessionFor("casey.kim@example.org");
  // The refused action is the recruitment screen and the person is the Technical Coordinator, who
  // holds no recruitment permission. (It used to be the Membership Coordinator and the audit log;
  // that role holds ops.audit since the sunset fold, 6 December 2026.)
  const first = await api("member.recruitment", {}, { cookie: casey });
  assert.equal(first.code, "perm.denied");
  assert.equal(first.status, 403);
  assert.deepEqual(first.needs, ["recruitment.manage"], "the refusal says what it needed");
  await api("member.recruitment", {}, { cookie: casey });
  const rows = await sql(`SELECT * FROM permission_refusals WHERE person_id = $1 AND action = 'member.recruitment'`, [await personId("casey.kim@example.org")]);
  assert.equal(rows.length, 1, "one row a day");
  assert.equal(rows[0].times, 2);
  assert.deepEqual(rows[0].needs, ["recruitment.manage"]);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["action", "day", "first_at", "last_at", "needs", "person_id", "times"], "nothing from the request");
  const list = await api("ops.permissions.refusals", {}, { cookie: tech });
  const row = list.refusals.find((x) => x.person.email === "casey.kim@example.org" && x.action === "member.recruitment");
  assert.ok(row, JSON.stringify(list.refusals));
  assert.equal(row.times, 2);
  assert.deepEqual(row.needs, ["recruitment.manage"]);
  assert.equal(row.canNow, false);
  // Fixed: the same row now says they can.
  const cur = await api("ops.permissions", {}, { cookie: m });
  const saved = await api("ops.permissions.save", { value: { technical_coordinator: { add: ["recruitment.manage"] } }, version: cur.version, reason: "Fictional fix." }, { cookie: m });
  try {
    const after2 = await api("ops.permissions.refusals", {}, { cookie: tech });
    assert.equal(after2.refusals.find((x) => x.person.email === "casey.kim@example.org" && x.action === "member.recruitment").canNow, true);
  } finally {
    await api("ops.permissions.save", { value: {}, version: saved.version, reason: "Fictional: back." }, { cookie: m });
  }
});

test("a page turned away in the browser is counted too, only when the server agrees", async () => {
  const morgan = await sessionFor("morgan.lee@example.org");
  const id = await personId("morgan.lee@example.org");
  // The page's needs are permissions Membership does not hold at all. (They used to be the
  // operations permissions; the sunset fold of 6 December 2026 gave Membership those.)
  const r = await api("portal.refused", { page: "/ops", needs: ["case.queue", "case.read", "leadership.read"] }, { cookie: morgan });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.counted, true);
  await api("portal.refused", { page: "/ops", needs: ["case.queue", "case.read", "leadership.read"] }, { cookie: morgan });
  const rows = await sql(`SELECT action, needs, times FROM permission_refusals WHERE person_id = $1 AND action = 'page:/ops'`, [id]);
  assert.deepEqual(rows, [{ action: "page:/ops", needs: ["case.queue", "case.read", "leadership.read"], times: 2 }]);
  // They hold one of them: nothing to count.
  assert.equal((await api("portal.refused", { page: "/membership", needs: ["membership.read"] }, { cookie: morgan })).counted, false);
  assert.equal((await sql(`SELECT count(*)::int AS n FROM permission_refusals WHERE person_id = $1 AND action = 'page:/membership'`, [id]))[0].n, 0);
  // Only a page path and permissions SPILL knows.
  assert.equal((await api("portal.refused", { page: "/practice/:id", needs: ["practice.review"] }, { cookie: morgan })).counted, true);
  for (const body of [{ page: "/Ops", needs: ["ops.audit"] }, { page: "ops", needs: ["ops.audit"] }, { page: "/ops?x=1", needs: ["ops.audit"] },
    { page: "/ops/", needs: ["ops.audit"] }, { page: "/membership/12", needs: ["ops.audit"] }, { page: "/:idx", needs: ["ops.audit"] },
    { page: "/ops", needs: [] }, { page: "/ops", needs: ["not.a.permission"] }, { page: "/ops", needs: "ops.audit" }, { page: `/${"a".repeat(61)}`, needs: ["ops.audit"] }]) {
    assert.equal((await api("portal.refused", body, { cookie: morgan })).code, "request.invalid", JSON.stringify(body));
  }
  const list = await api("ops.permissions.refusals", {}, { cookie: await sessionFor("taylor.brooks@example.org") });
  const row = list.refusals.find((x) => x.person.email === "morgan.lee@example.org" && x.action === "page:/ops");
  assert.equal(row.canNow, false);
  assert.equal(row.times, 2);
});

test("one person has a few dozen different pages counted a day at most", async () => {
  const { PAGES_PER_DAY } = await import("../netlify/lib/access.mjs");
  const supporter = await sessionFor("alex.moreno@example.org");
  const id = await personId("alex.moreno@example.org");
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const pages = Array.from({ length: PAGES_PER_DAY }, (_, i) => `page:/fictional-${letters[i % 26]}${letters[Math.floor(i / 26)]}`);
  await sql(`INSERT INTO permission_refusals (person_id, action, needs) SELECT $1, unnest($2::text[]), '{ops.audit}'`, [id, pages]);
  assert.equal((await api("portal.refused", { page: "/ops", needs: ["ops.audit"] }, { cookie: supporter })).counted, false, "a new page past the limit");
  assert.equal((await api("portal.refused", { page: pages[0].slice(5), needs: ["ops.audit"] }, { cookie: supporter })).counted, true, "a page already counted today");
  assert.equal((await sql(`SELECT times FROM permission_refusals WHERE person_id = $1 AND action = $2`, [id, pages[0]]))[0].times, 2);
  assert.equal((await sql(`SELECT count(*)::int AS n FROM permission_refusals WHERE person_id = $1 AND action = 'page:/ops'`, [id]))[0].n, 0);
  await sql(`DELETE FROM permission_refusals WHERE person_id = $1`, [id]);
});

test("find: two characters or more, names and addresses only, never a master admin account", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  const jo = await api("ops.permissions.find", { q: "jor" }, { cookie: tech });
  assert.deepEqual(jo.people.map((p) => p.email), ["jordan.rivera@example.org"]);
  assert.deepEqual(Object.keys(jo.people[0]).sort(), ["active", "email", "id", "labels", "name"]);
  assert.deepEqual((await api("ops.permissions.find", { q: "j" }, { cookie: tech })).people, []);
  assert.deepEqual((await api("ops.permissions.find", { q: "%%" }, { cookie: tech })).people, [], "a wildcard is matched as itself");
  await master();
  assert.deepEqual((await api("ops.permissions.find", { q: "fictional.investigate" }, { cookie: tech })).people, []);
  assert.equal((await api("ops.permissions.person", { personId: "not-a-person" }, { cookie: tech })).code, "not_found");
  assert.equal((await api("ops.permissions.person", { personId: "00000000-0000-0000-0000-000000000000" }, { cookie: tech })).code, "not_found");
});

test("who may use it: anyone who can read the permissions table, nobody else", async () => {
  const actions = [["ops.permissions.find", { q: "jor" }], ["ops.permissions.person", { personId: await personId("jordan.rivera@example.org") }],
    ["ops.permissions.who", { cap: "case.queue" }], ["ops.permissions.refusals", {}]];
  // Morgan Lee (Membership Coordinator) stands on the allowed side since the owner's ruling of
  // 6 December 2026 gave that role roles.view.
  for (const email of ["taylor.brooks@example.org", "jordan.rivera@example.org", "priya.natarajan@example.org", "casey.kim@example.org", "morgan.lee@example.org"]) {
    const c = await sessionFor(email);
    for (const [a, body] of actions) assert.equal((await api(a, body, { cookie: c })).ok, true, `${email} ${a}`);
  }
  const m = await master();
  for (const [a, body] of actions) assert.equal((await api(a, body, { cookie: m })).ok, true, `master ${a}`);
  for (const email of ["alex.moreno@example.org", "jules.bennett@example.org"]) {
    const c = await sessionFor(email);
    for (const [a, body] of actions) assert.equal((await api(a, body, { cookie: c })).code, "perm.denied", `${email} ${a}`);
  }
});

test("the worker drops refusals once Refused recently stops listing them (30 days)", async () => {
  const { housekeeping } = await import("../netlify/lib/domain/worker.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const id = await personId("harper.quinn@example.org");
  await sql(`INSERT INTO permission_refusals (person_id, action, needs, day) VALUES ($1, 'fictional.old', '{ops.audit}', CURRENT_DATE - 31), ($1, 'fictional.recent', '{ops.audit}', CURRENT_DATE - 30)`, [id]);
  await tx((d) => housekeeping(d));
  const left = (await sql(`SELECT action FROM permission_refusals WHERE person_id = $1 ORDER BY action`, [id])).map((r) => r.action);
  assert.deepEqual(left, ["fictional.recent"]);
});
