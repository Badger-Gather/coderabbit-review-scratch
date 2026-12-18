/* Practice SPILL is Admin-only (the owner's ruling, 24 November 2026): the whole practice area —
 * a person's own attempts, Send Practice, Practice Review and the library — belongs to the Admin
 * tier (master accounts and SPILL Admin standing) alone. Every role holds none of the four
 * practice permissions, Roles & Permissions cannot give one to a role, the portal refuses
 * non-admins on the screens and the actions, an email reply from a non-admin is filed as an
 * exception that changes nothing, and no practice reminder goes to someone who can no longer
 * open Practice. An Admin still does all of it, and the practice data is kept. Fictional
 * accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, sessionFor, drain, outbox, service, SERVICE, setSettingRaw, personId, cookieValue, wiscAlias } from "./helpers.mjs";

const ACCOUNT = "fictional.practice.master@example.org";
const START = "fictional-start-practice";
const CAPS = ["practice.own", "practice.send", "practice.review", "practice.library"];
const SUPPORTER = "alex.moreno@example.org";
const TRAINEE = "indigo.reyes@example.org";
const ADMIN_TRAINEE = "harper.quinn@example.org";
const MEMBERSHIP = "morgan.lee@example.org";
const RESPONSE = "jordan.rivera@example.org";
const TECHNICAL = "casey.kim@example.org";
const ASSOC_DIRECTOR = "priya.natarajan@example.org";

let db; const S = {};
before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase(); await loadApp(); await seed();
  // The master account is seeded the current way (helpers › seedMasterAccount): the starting
  // password this file once set by env was retired by the master-codes change.
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("mail.mode", "live");
  for (const e of [SUPPORTER, TRAINEE, ADMIN_TRAINEE, MEMBERSHIP, RESPONSE, TECHNICAL, ASSOC_DIRECTOR]) S[e] = await personId(e);
  // Harper Quinn, a ready trainee, holds SPILL Admin standing by the confirmed label.
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [S[ADMIN_TRAINEE]]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [S[ADMIN_TRAINEE]]);
  const o = await service("practice.options", {}, SERVICE.sync);
  assert.equal(o.ok, true);
  S.scenario = o.scenarios[0].versionId;
  S.policy = o.currentPolicyVersionId;
});
after(async () => { await db.close(); await closeAdmin(); });

async function masterCookie() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

test("no role holds a practice permission; the Admin tier holds all four; overrides cannot grant one", async () => {
  const { buildPrincipal, LABEL_FOR_ROLE, ROLES } = await import("../netlify/lib/roles.mjs");
  const { addRefusal, cleanOverrides } = await import("../netlify/lib/permissions.mjs");
  const person = (labels, extra = {}) => ({ id: "p", name: "Fictional", email: "fictional@example.org", account_kind: "intranet",
    intranet_active: true, removed_from_spill: false, intranet_roles: labels, intranet_title: null, ...extra });
  const confirmedAll = ["associate_director", "response_coordinator", "spill_admin"].map((role) => ({ role, status: "confirmed" }));
  for (const label of Object.values(LABEL_FOR_ROLE)) {
    const p = buildPrincipal({ person: person([label]), confirmations: confirmedAll, hasPractice: true });
    for (const c of CAPS) assert.equal(p.has(c), false, `${label} holds ${c}`);
  }
  const master = buildPrincipal({ person: person([], { account_kind: "master" }) });
  for (const c of CAPS) assert.equal(master.has(c), true, `master holds ${c}`);
  const byLabel = buildPrincipal({ person: person(["SPILL Admin"]), confirmations: confirmedAll });
  assert.equal(byLabel.admin, true);
  for (const c of CAPS) assert.equal(byLabel.has(c), true, `SPILL Admin (label) holds ${c}`);
  // The title alone no longer grants the standing (the owner's ruling, 2 December 2026): Connect
  // must name the holder the one SPILL Admin designee, and a current SPILL Admin must confirm
  // the title grant — the same model test/roles.test.mjs pins.
  const titleAlone = buildPrincipal({ person: person([], { intranet_title: "Managing Director" }) });
  assert.equal(titleAlone.admin, false, "the title alone grants no SPILL Admin standing");
  const byTitle = buildPrincipal({ person: person([], { intranet_title: "Managing Director", intranet_admin_designee: true }),
    confirmations: [...confirmedAll, { role: "spill_admin_title", status: "confirmed" }] });
  assert.equal(byTitle.admin, true);
  for (const c of CAPS) assert.equal(byTitle.has(c), true, `SPILL Admin (title) holds ${c}`);
  for (const role of ROLES) for (const c of CAPS) assert.equal(addRefusal(role, c), "master", `${role} cannot be given ${c}`);
  assert.deepEqual(cleanOverrides({ response_coordinator: { add: ["practice.review"] }, supporter: { add: ["practice.own"] } }), {},
    "a stored grant of a practice permission does nothing");
});

test("the actions refuse a supporter, each coordinator kind, and the Associate Director", async () => {
  const supporter = await sessionFor(SUPPORTER);
  assert.equal((await api("practice.mine", {}, { cookie: supporter })).code, "perm.denied");
  const membership = await sessionFor(MEMBERSHIP);
  assert.equal((await api("practice.options", {}, { cookie: membership })).code, "perm.denied");
  assert.equal((await api("practice.send", { commandId: "adminonly-refused-1" }, { cookie: membership })).code, "perm.denied");
  const response = await sessionFor(RESPONSE);
  assert.equal((await api("practice.reviewQueue", {}, { cookie: response })).code, "perm.denied");
  assert.equal((await api("practice.feedback.draft", { attemptId: S[TRAINEE], decision: "approve", feedback: "x" }, { cookie: response })).code, "perm.denied");
  const technical = await sessionFor(TECHNICAL);
  assert.equal((await api("library.list", {}, { cookie: technical })).code, "perm.denied");
  const director = await sessionFor(ASSOC_DIRECTOR);
  assert.equal((await api("practice.reviewQueue", {}, { cookie: director })).code, "perm.denied");
  assert.equal((await api("library.list", {}, { cookie: director })).code, "perm.denied");
});

test("the portal's destinations offer Practice only to the Admin tier", async () => {
  const { loadPrincipal } = await import("../netlify/lib/people.mjs");
  const { viaPool } = await import("../netlify/lib/db.mjs");
  const { portalDestinationsFor } = await import("../netlify/lib/portal-destinations.mjs");
  const hrefs = async (email) => portalDestinationsFor(await loadPrincipal(viaPool(), S[email]), {}).map((d) => d.href);
  for (const who of [SUPPORTER, MEMBERSHIP, RESPONSE, ASSOC_DIRECTOR]) {
    const hs = await hrefs(who);
    assert.equal(hs.includes("/portal/#/practice"), false, `${who} is offered no Practice`);
    assert.equal(hs.includes("/portal/#/practice-review"), false, `${who} is offered no Practice Review`);
  }
  const admin = await hrefs(ADMIN_TRAINEE);
  assert.ok(admin.includes("/portal/#/practice"), "the Admin trainee is offered Practice");
  assert.ok(admin.includes("/portal/#/practice-review"), "the Admin trainee is offered Practice Review");
});

test("a trainee is still asked to agree to the AI Policy, which never depended on Practice", async () => {
  const me = await api("me", {}, { cookie: await sessionFor(TRAINEE) });
  assert.ok(me.aiPolicy, "the portal still asks a Student Supporter to agree to the AI Policy");
  assert.equal(typeof me.aiPolicy.agreed, "boolean");
});

test("a plain trainee's email reply is filed as an exception and changes nothing", async () => {
  const master = await masterCookie();
  const send = await api("practice.send", { commandId: "adminonly-send-0002", personRefs: [S[TRAINEE]], scenarioVersionId: S.scenario, reviewerRef: S[ADMIN_TRAINEE], policyVersionId: S.policy }, { cookie: master });
  assert.equal(send.status, "executed", JSON.stringify(send));
  await drain();
  const attempt = (await sql(`SELECT * FROM practice_attempts WHERE person_id = $1`, [S[TRAINEE]]))[0];
  assert.equal(attempt.status, "offered");
  const offerMsg = outbox.find((m) => m.to === TRAINEE && m.subject.startsWith("Your Practice SPILL"));
  const thread = (await sql(`SELECT provider_thread_id FROM outbound_messages WHERE id = $1`, [offerMsg.id]))[0].provider_thread_id;
  const r = await service("mail.inbound", { message: { gmailMessageId: "adminonly-accept-1", gmailThreadId: thread, from: await wiscAlias(TRAINEE), subject: "Re: practice",
    date: new Date().toISOString(), authenticationResults: "dmarc=pass header.from=wisc.edu", plainBody: "accept" } }, SERVICE.mail);
  assert.equal(r.disposition, "exception", JSON.stringify(r));
  const filed = (await sql(`SELECT classification, status, reason FROM inbound_messages WHERE practice_attempt_id = $1`, [attempt.id]))[0];
  assert.deepEqual([filed.classification, filed.status, filed.reason], ["refused", "exception", "practice.closed"]);
  assert.equal((await sql(`SELECT status FROM practice_attempts WHERE id = $1`, [attempt.id]))[0].status, "offered", "the attempt did not move");
  S.indigoAttempt = attempt;
});

test("no practice reminder is queued or listed for someone who can no longer open Practice", async () => {
  const { viaPool } = await import("../netlify/lib/db.mjs");
  const { loadPrincipal } = await import("../netlify/lib/people.mjs");
  const { scheduleReminders } = await import("../netlify/lib/domain/worker.mjs");
  const { remindersView } = await import("../netlify/lib/domain/reminders.mjs");
  // The Admin-tier trainee's own open attempt, sent by the master: hers is still reminded.
  const master = await masterCookie();
  const send = await api("practice.send", { commandId: "adminonly-send-0001", personRefs: [S[ADMIN_TRAINEE]], scenarioVersionId: S.scenario, reviewerRef: S[ADMIN_TRAINEE], policyVersionId: S.policy }, { cookie: master });
  assert.equal(send.status, "executed", JSON.stringify(send));
  await drain();
  const harperAttempt = (await sql(`SELECT * FROM practice_attempts WHERE person_id = $1 AND status = 'offered'`, [S[ADMIN_TRAINEE]]))[0];
  S.harperAttempt = harperAttempt;
  await scheduleReminders(viaPool(), new Date());
  const queued = async (attemptId) => (await sql(
    `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE practice_attempt_id = $1 AND kind IN ('practice_decision_reminder', 'practice_response_reminder')`, [attemptId]))[0].n;
  assert.equal(await queued(S.indigoAttempt.id), 0, "nothing queued for the plain trainee");
  assert.equal(await queued(harperAttempt.id), 1, "the Admin-tier trainee's reminder is queued");
  const masterId = (await sql(`SELECT id FROM people WHERE account_kind = 'master' LIMIT 1`))[0].id;
  const view = await remindersView(viaPool(), await loadPrincipal(viaPool(), masterId));
  const listed = view.types.flatMap((t) => t.people).filter((x) => x.who === "practice").map((x) => x.personId);
  assert.ok(listed.includes(S[ADMIN_TRAINEE]), "the Admin's reminder list names the Admin-tier trainee");
  assert.equal(listed.includes(S[TRAINEE]), false, "and never the plain trainee");
});

test("an Admin still runs the whole flow: accept, submit, review, approval — and the data stays", async () => {
  const master = await masterCookie();
  const attempt = S.harperAttempt;
  const ck = await sessionFor(ADMIN_TRAINEE);
  assert.equal((await api("practice.accept", { id: attempt.id }, { cookie: ck })).ok, true);
  assert.equal((await api("practice.submit", { id: attempt.id, body: "Fictional practice response, written by an Admin-tier trainee." }, { cookie: ck })).ok, true);
  // The master takes the review over (it was assigned to Harper), then drafts and approves feedback.
  assert.equal((await api("practice.feedback.takeover", { attemptId: attempt.id }, { cookie: master })).ok, true);
  const fb = await api("practice.feedback.draft", { attemptId: attempt.id, decision: "approve", feedback: "Well done." }, { cookie: master });
  assert.equal(fb.ok, true, JSON.stringify(fb));
  assert.equal((await api("practice.feedback.approve", { feedbackId: fb.feedbackId }, { cookie: master })).ok, true);
  await drain();
  const done = (await sql(`SELECT status FROM practice_attempts WHERE id = $1`, [attempt.id]))[0];
  assert.equal(done.status, "approved");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_responses WHERE attempt_id = $1`, [attempt.id]))[0].n, 1, "the response is kept");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_feedback WHERE attempt_id = $1 AND status = 'approved_sent'`, [attempt.id]))[0].n, 1, "the feedback is kept");
  assert.ok(outbox.some((m) => m.to === ADMIN_TRAINEE && m.subject === "Your Practice SPILL is approved"));
});

/* The revision cycle survives the closure, inside the tier: an Admin-tier trainee is sent back for
 * revision by an Admin reviewer, resubmits as a new version, and is approved. (This restores, on the
 * Admin path, the end-to-end revise flow practice.test.mjs carried before the closure.) */
test("an Admin-tier trainee's practice can still be sent back for revision, and the resubmission is a new version", async () => {
  // Indigo's offered attempt from the email test above is still waiting, reviewed by Harper. Give
  // Indigo SPILL Admin standing, as Harper holds it, and the whole cycle runs inside the tier.
  const indigo = S[TRAINEE];
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [indigo]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [indigo]);
  const ck = await sessionFor(TRAINEE); const reviewer = await sessionFor(ADMIN_TRAINEE);
  const id = S.indigoAttempt.id;
  assert.equal((await api("practice.accept", { id }, { cookie: ck })).ok, true);
  assert.equal((await api("practice.submit", { id, body: "Fictional first practice response." }, { cookie: ck })).ok, true);
  const fb = await api("practice.feedback.draft", { attemptId: id, decision: "revise", feedback: "Reflect their feelings before suggesting next steps." }, { cookie: reviewer });
  assert.equal(fb.ok, true, JSON.stringify(fb));
  const pv = await api("practice.feedback.preview", { feedbackId: fb.feedbackId }, { cookie: reviewer });
  assert.ok(pv.email.text.includes("Reflect their feelings"));
  await drain();
  assert.equal(outbox.filter((m) => m.to === TRAINEE && m.subject.startsWith("Feedback on your Practice SPILL")).length, 0, "nothing sent before the reviewer approves the feedback");
  assert.equal((await api("practice.feedback.approve", { feedbackId: fb.feedbackId }, { cookie: reviewer })).ok, true);
  await drain();
  assert.equal(outbox.filter((m) => m.to === TRAINEE && m.subject.startsWith("Feedback on your Practice SPILL")).length, 1);
  assert.equal((await api("practice.submit", { id, body: "Fictional revised practice response." }, { cookie: ck })).ok, true);
  const versions = await sql(`SELECT version FROM practice_responses WHERE attempt_id = $1 ORDER BY version`, [id]);
  assert.deepEqual(versions.map((v) => v.version), [1, 2], "same attempt, history kept");
  const ok = await api("practice.feedback.draft", { attemptId: id, decision: "approve", feedback: "Well done." }, { cookie: reviewer });
  assert.equal((await api("practice.feedback.approve", { feedbackId: ok.feedbackId }, { cookie: reviewer })).ok, true);
  assert.equal((await sql(`SELECT status FROM practice_attempts WHERE id = $1`, [id]))[0].status, "approved");
});

/* The membership record and the practice setting follow the same closure: a person's attempts are
 * off their record for Membership, the practice override takes the Admin tier, and the default
 * practice reviewer is a practice setting now, not a workflow one. */
test("the membership record and the practice setting follow the same closure", async () => {
  const robin = await personId("robin.newcomer@example.org");
  const membership = await sessionFor(MEMBERSHIP);
  const asMembership = await api("member.person", { personId: robin }, { cookie: membership });
  assert.equal(asMembership.ok, true, JSON.stringify(asMembership));
  assert.equal(asMembership.attempts, null, "no attempts list on the record for a Membership Coordinator");
  const master = await masterCookie();
  const asAdmin = await api("member.person", { personId: robin }, { cookie: master });
  assert.equal(asAdmin.ok, true, JSON.stringify(asAdmin));
  assert.ok(Array.isArray(asAdmin.attempts), "the Admin tier still reads the attempts on the record");
  assert.equal((await api("member.edit", { personId: robin, changes: { requirements: { practice: true } } }, { cookie: membership })).code, "perm.denied",
    "Membership can no longer mark the practice requirement by hand");
  const set = await api("member.edit", { personId: robin, changes: { requirements: { practice: true } } }, { cookie: master });
  assert.equal(set.ok, true, JSON.stringify(set));
  const after = await api("member.person", { personId: robin }, { cookie: membership });
  assert.equal(after.readiness.requirements.practice.done, true, "the Admin tier's override stands on the record");
  assert.equal((await api("ops.setting.save", { key: "practice.default_reviewer", value: null }, { cookie: await sessionFor(TECHNICAL) })).code, "perm.denied",
    "a workflow-settings holder can no longer set the default practice reviewer");
  const saved = await api("ops.setting.save", { key: "practice.default_reviewer", value: null }, { cookie: master });
  assert.equal(saved.ok, true, JSON.stringify(saved));
});
