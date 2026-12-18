/* Filter fixes (21 November 2026). Every list filter whose label promised a condition its predicate
 * did not implement: each test builds the population the label promises and shows it listed, and
 * shows the populations that were already right unchanged. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw, drain } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, offer, acceptAndRespond, approveAllPending, composeApprove, RC } from "./flow.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { importColumns, importRows } from "../site/shared/application-import.mjs";

let db; const S = {};
const MORGAN = "morgan.lee@example.org";
const FORM_KINDS = ["rrr", "agreement", "topic_form", "resource_form", "onboarding_form"];

before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
  /* A past program year has to exist before an applicant can belong to it (program_year is an FK). */
  await sql(`INSERT INTO program_years (label, starts_at) VALUES ('2024-25', '2024-07-01T05:00:00Z') ON CONFLICT DO NOTHING`);
  S.year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  S.morgan = await sessionFor(MORGAN);
  S.rc = await sessionFor(RC);
});
after(async () => { await db.close(); await closeAdmin(); });

let seq = 0;
async function mkApplicant({ name, email, status = "applied", attendance = "rsvp", person = null, year = null, session = null }) {
  const ref = `AP-FX${String(++seq).padStart(4, "0")}`;
  /* display_id is assigned by the create path in the app; a direct insert sets one the same way. */
  const row = (await sql(`INSERT INTO applicants (ref, display_id, name, email, status, attendance, person_id, program_year, is_test, training_event_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE,$9) RETURNING id`,
    [ref, `AP-9${String(seq).padStart(3, "0")}`, name, email, status, attendance, person, year || S.year, session]))[0];
  return { id: row.id, ref };
}
async function evidence(email, kind, { source = "workbook", year = null, when = null } = {}) {
  /* readiness_events has no year column: an event belongs to the program year its date falls in,
   * so a past-year event is written with a date inside that year. */
  const at = when || (year && year !== S.year ? "2025-03-01T12:00:00Z" : null);
  await sql(`INSERT INTO readiness_events (source_event_id, kind, email, value, source, occurred_at, applied_at)
             VALUES ($1,$2,$3,TRUE,$4,COALESCE($5::timestamptz, NOW()),NOW())`,
    [`fx:${email}:${kind}:${++seq}`, kind, email, source, at]);
}
async function allForms(email) { for (const k of FORM_KINDS) await evidence(email, k); }

/* ---------- Applicants: "Waiting for Connect Account" means no account linked yet ---------- */

test("the Connect filter lists everyone with no Connect account, whatever stage they are in", async () => {
  const { id: review } = await mkApplicant({ name: "Wren Review", email: "wren.review@example.org" });
  const { id: invited } = await mkApplicant({ name: "Ivy Invited", email: "ivy.invited@example.org", status: "invited" });
  const { id: forms } = await mkApplicant({ name: "Fern Forms", email: "fern.forms@example.org", status: "invited", attendance: "attended" });
  const { id: ready } = await mkApplicant({ name: "Cole Connect", email: "cole.connect@example.org", status: "invited", attendance: "attended" });
  await allForms("cole.connect@example.org");
  const { id: declined } = await mkApplicant({ name: "Dee Declined", email: "dee.declined@example.org", status: "declined" });
  const { id: withdrawn } = await mkApplicant({ name: "Walt Withdrawn", email: "walt.withdrawn@example.org", status: "withdrawn" });
  const alex = await personId("alex.moreno@example.org");
  const { id: linked } = await mkApplicant({ name: "Lena Linked", email: "lena.linked@example.org", status: "invited", attendance: "attended", person: alex });
  await allForms("lena.linked@example.org");

  const r = await api("applicants.list", { stage: "connect" }, { cookie: S.morgan });
  assert.equal(r.ok, true, JSON.stringify(r));
  const ids = r.applicants.map((x) => x.id);
  for (const id of [review, invited, forms, ready]) assert.ok(ids.includes(id), `connect filter includes ${id}`);
  for (const id of [declined, withdrawn, linked]) assert.ok(!ids.includes(id), `connect filter excludes ${id}`);

  /* The stage filters around it are unchanged: each still means exactly its stage. */
  const f = await api("applicants.list", { stage: "forms" }, { cookie: S.morgan });
  assert.ok(f.applicants.map((x) => x.id).includes(forms), "forms stage still listed under Onboarding Forms");
  assert.ok(!f.applicants.map((x) => x.id).includes(ready), "the connect-stage applicant is not in the forms filter");
  const all = await api("applicants.list", {}, { cookie: S.morgan });
  for (const id of [review, invited, forms, ready, declined, withdrawn, linked]) assert.ok(all.applicants.map((x) => x.id).includes(id), `Everyone includes ${id}`);
});

/* ---------- Per-session counts follow the computed attendance, not the raw field ---------- */

test("session counts bucket an applicant by the attendance on record, in Overview and in Check-In", async () => {
  const sasha = await mkApplicant({ name: "Sasha Session", email: "sasha.session@example.org", status: "invited", attendance: "rsvp", session: "fx-training-1" });
  await evidence("sasha.session@example.org", "training_attendance");
  const ov = await api("applicants.overview", {}, { cookie: S.morgan });
  const s1 = ov.sessions.find((s) => s.id === "fx-training-1");
  assert.ok(s1, "the session is listed");
  assert.equal(s1.attended, 1, `Overview counts the attended applicant as attended, not as an RSVP (got ${JSON.stringify(s1)})`);
  assert.equal(s1.rsvp, 0);
  const tv = await api("applicants.training", {}, { cookie: S.morgan });
  const t1 = tv.sessions.find((s) => s.id === "fx-training-1");
  assert.equal(t1.attended, 1, "Check-In counts agree with Overview");
  assert.equal(t1.rsvp, 0);
  assert.ok(sasha.ref);
});

/* ---------- Check-In: a member with an application is not "here without an application" ---------- */

test("the Check-In members list leaves out a member whose application is on file under the same email", async () => {
  await mkApplicant({ name: "Jules Bennett", email: "jules.bennett@example.org", status: "invited" });
  const tv = await api("applicants.training", {}, { cookie: S.morgan });
  const emails = tv.members.map((m) => m.email);
  assert.ok(!emails.includes("jules.bennett@example.org"), "Jules has an application, so is not listed as here without one");
  assert.ok(emails.includes("robin.newcomer@example.org"), "Robin has no application and is still listed");
});

/* ---------- Training on Record: IDs are on the rows, and "no application" means this year ---------- */

test("training history rows carry the applicant's IDs, and a prior-year-only application does not count as this year's", async () => {
  const tess = await mkApplicant({ name: "Tess Record", email: "tess.record@example.org", status: "invited" });
  await evidence("tess.record@example.org", "training_attendance");
  await mkApplicant({ name: "Pru Prior", email: "pru.prior@example.org", status: "invited", year: "2024-25" });
  await evidence("pru.prior@example.org", "training_attendance");
  const tv = await api("applicants.training", {}, { cookie: S.morgan });
  const mine = tv.history.find((h) => h.email === "tess.record@example.org");
  assert.ok(mine, "the workbook tick is in the history");
  assert.equal(mine.ref, tess.ref, "the row carries the applicant ref the search promises");
  assert.ok(mine.displayId, "the row carries the display ID");
  const prior = tv.history.find((h) => h.email === "pru.prior@example.org");
  assert.ok(prior, "the prior-year applicant's tick is in the history");
  assert.equal(prior.unmatched, true, "an application from a previous program year is not an application this year");
});

/* ---------- Form Answers: the count is the true total, not the page size ---------- */

test("form responses report their real total alongside a capped page of rows", async () => {
  const harper = await personId("harper.quinn@example.org");
  for (let i = 1; i <= 3; i++) {
    await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, email, answers, is_test, submitted_at, person_id)
               VALUES ($1, 'resource_form', 1, $2, $3, '{}', FALSE, NOW(), $4)`,
      [`F-FX-TOTAL-${i}`, S.year, `total${i}@example.org`, harper]);
  }
  const { responsesFor } = await import("../netlify/lib/domain/forms.mjs");
  const r = await responsesFor(db.adapter, "resource_form", { limit: 2 });
  assert.equal(r.rows.length, 2, "the page is capped as asked");
  assert.ok(r.total >= 3, `the total counts every response, not just the page (got ${r.total})`);
  const viaApi = await api("applicants.forms", { form: "resource_form" }, { cookie: S.morgan });
  assert.equal(viaApi.total, r.total, "the action passes the total through");
});

/* ---------- Imported applicants: "still on their way" means still on their way ---------- */

test("imported applicants who finished onboarding, or who belong to a past year, are not counted as still on their way", async () => {
  await setSettingRaw("applications.email_domains", ["wisc.edu", "example.org"]);
  const csv = "Timestamp,Name,WISC Email,Pronouns\n10/1/2026 9:00:00,On Their Way,on.way@example.org,they/them\n10/2/2026 9:00:00,All Done,all.done@example.org,she/her\n";
  const table = parseTable(csv);
  const rows = importRows(table, importColumns(table.headers));
  const pv = await api("applicants.import.preview", { rows }, { cookie: S.morgan });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  const im = await api("applicants.import", { rows, hash: pv.hash }, { cookie: S.morgan });
  assert.equal(im.ok, true, JSON.stringify(im));
  await mkApplicant({ name: "Old Import", email: "old.import@example.org", status: "invited", year: "2024-25" });
  await evidence("old.import@example.org", "application", { year: "2024-25", when: "2025-03-01T12:00:00Z" });

  let s = await api("applicants.imported", {}, { cookie: S.morgan });
  assert.equal(s.open, 2, "both current-year imports are on their way; the past year's is not counted");

  await sql(`UPDATE applicants SET status = 'invited', attendance = 'attended' WHERE email = 'all.done@example.org'`);
  await allForms("all.done@example.org");
  await evidence("all.done@example.org", "training_attendance");
  s = await api("applicants.imported", {}, { cookie: S.morgan });
  assert.equal(s.open, 1, "the finished import is no longer counted as on their way");

  const sent = await api("applicants.emailImported", { kind: "transition" }, { cookie: S.morgan });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  assert.equal(sent.queued, 1, "the transition email goes to the one still on their way, not the one who finished");
  await drain();
});

/* ---------- Membership onboarding: a review-stage applicant belongs in the pipeline ---------- */

test("the Membership onboarding list includes an applicant still waiting for review", async () => {
  const rae = await mkApplicant({ name: "Rae Review", email: "rae.review@example.org" });
  const p = await api("member.pipeline", {}, { cookie: S.morgan });
  assert.equal(p.ok, true, JSON.stringify(p));
  const row = p.applicants.find((a) => a.applicantId === rae.id);
  assert.ok(row, "the review-stage applicant is in the onboarding list");
  assert.equal(row.stage, "review");
});

/* ---------- Queue tabs: Final Responses and Overdue mean what they say ---------- */

test("the queue's Final Responses tab lists a SPILL whose responses are ready to compile, and only those", async () => {
  const c = await newCase({ email: "final.tab@wisc.edu" });
  await screenAndClear(c.caseId);
  const asg = await offer(c.caseId, 5);
  for (const a of asg.slice(0, 3)) await acceptAndRespond(a);
  await approveAllPending(c.caseId);
  /* Ready to compile, final reply not yet composed: already a Final Responses SPILL. */
  let fin = await api("coord.queue", { tab: "final" }, { cookie: S.rc });
  assert.ok(fin.cases.some((x) => x.id === c.caseId), "the ready-to-compile SPILL is under Final Responses");
  const act = await api("coord.queue", { tab: "active" }, { cookie: S.rc });
  assert.ok(act.cases.some((x) => x.id === c.caseId), "the ready-to-compile SPILL is still in the active queue");
  const plain = await newCase({ email: "plain.cleared@wisc.edu" });
  await screenAndClear(plain.caseId);
  fin = await api("coord.queue", { tab: "final" }, { cookie: S.rc });
  assert.ok(!fin.cases.some((x) => x.id === plain.caseId), "a SPILL still needing responses is not under Final Responses");
  await composeApprove(c.caseId);
  fin = await api("coord.queue", { tab: "final" }, { cookie: S.rc });
  assert.ok(fin.cases.some((x) => x.id === c.caseId), "with the final reply drafted, the SPILL stays under Final Responses");
});

test("the queue's Overdue tab lists a SPILL that has waited too long for screening", async () => {
  const c = await newCase({ email: "slow.screen@wisc.edu" });
  await sql(`UPDATE cases SET received_at = NOW() - INTERVAL '10 days' WHERE id = $1`, [c.caseId]);
  const od = await api("coord.queue", { tab: "overdue" }, { cookie: S.rc });
  assert.ok(od.cases.some((x) => x.id === c.caseId), "the long-waiting unscreened SPILL is overdue");
  const fresh = await newCase({ email: "fresh.screen@wisc.edu" });
  const od2 = await api("coord.queue", { tab: "overdue" }, { cookie: S.rc });
  assert.ok(!od2.cases.some((x) => x.id === fresh.caseId), "a just-arrived SPILL is not overdue");
});

/* ---------- Manual override: the wider list is wider by score only, never by missing forms ---------- */

test("the manual-override list adds below-minimum supporters but never supporters missing their forms", async () => {
  const c = await newCase({ email: "manual.list@wisc.edu" });
  await screenAndClear(c.caseId);
  const base = await api("coord.recommend", { caseId: c.caseId }, { cookie: S.rc });
  assert.ok(base.candidates.length > 0, "the standard list has candidates");
  const first = base.candidates[0];
  await sql(`DELETE FROM form_responses WHERE person_id = $1 AND form_key = 'resource_form'`, [first.personId]);
  const manual = await api("coord.recommend", { caseId: c.caseId, manual: true }, { cookie: S.rc });
  assert.ok(!manual.candidates.some((x) => x.personId === first.personId),
    "a supporter missing the Resource Experience form is not in the manual list either");
  await setSettingRaw("matching.minimum_topic_score", 2);
  const strict = await api("coord.recommend", { caseId: c.caseId }, { cookie: S.rc });
  const wide = await api("coord.recommend", { caseId: c.caseId, manual: true }, { cookie: S.rc });
  const added = wide.candidates.filter((x) => !strict.candidates.some((y) => y.personId === x.personId));
  assert.ok(added.length > 0, "the manual list is wider than the standard list at a higher minimum");
  assert.ok(added.every((x) => Number(x.primaryScore) < 2), "everyone it adds is below the topic minimum, as its label says");
});

/* ---------- Coverage: an empty matching pool is not an empty roster ---------- */

test("coverage still reports its weeks and its active-and-available count when nobody currently matches", async () => {
  const base = await api("coord.coverage", {}, { cookie: S.rc });
  assert.ok(base.pool > 0, "the seeded pool matches");
  await sql(`DELETE FROM topic_comfort`);
  const r = await api("coord.coverage", {}, { cookie: S.rc });
  assert.equal(r.pool, 0, "with no comfort answers on record, nobody matches");
  assert.ok(r.activeAvailable > 0, `supporters are still Active and Available (got ${r.activeAvailable})`);
  assert.ok(Array.isArray(r.weeks) && r.weeks.length > 0, "the week-by-week cover is still reported");
});

/* ---------- Practice: readiness with nothing required is still readiness ---------- */

test("a trainee whose requirements are all not-required is ready to practise, and Today's count agrees with the Send list", async () => {
  const { readyTrainees } = await import("../netlify/lib/domain/practice.mjs");
  await setSettingRaw("membership.new_requirements", {});
  const ready = await readyTrainees(db.adapter);
  assert.ok(ready.some((t) => t.email === "robin.newcomer@example.org"),
    "Robin, who has nothing on record and nothing required, is ready");
  await sql(`DELETE FROM settings WHERE key = 'membership.new_requirements'`);

  const harper = await personId("harper.quinn@example.org");
  await sql(`UPDATE people SET intranet_active = FALSE WHERE id = $1`, [harper]);
  const readyNow = await readyTrainees(db.adapter);
  assert.ok(!readyNow.some((t) => t.personRef === harper), "an inactive account is not on the Send list");
  // The count agrees with the Send list on the Today of someone who can send. Since Practice SPILL
  // closed to the Admin tier (24 November 2026) that is an Admin's Today — here the Associate
  // Director holding SPILL Admin standing — and a coordinator's Today carries no practice items.
  const adId = await personId("priya.natarajan@example.org");
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [adId]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [adId]);
  const today = await api("work.today", {}, { cookie: await sessionFor("priya.natarajan@example.org") });
  const practiceItems = today.items.filter((i) => i.kind === "person.practice");
  assert.equal(practiceItems.length, readyNow.length,
    "Today's practise count is the Send list's count, no more and no less");
  const rcToday = await api("work.today", {}, { cookie: S.rc });
  assert.equal(rcToday.items.filter((i) => i.kind === "person.practice").length, 0,
    "a Response Coordinator's Today holds no practice items since the closure");
});

/* ---------- My Forms: a form nobody requires is not "Sent" ---------- */

test("a form that is not required this year reads Not Needed, not Sent, when it was never sent", async () => {
  const { formsChecklist } = await import("../netlify/lib/domain/forms.mjs");
  const none = Object.fromEntries(["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"]
    .map((k) => [k, { required: false, done: false }]));
  const list = await formsChecklist(db.adapter, none);
  assert.ok(list.length > 0, "the checklist has forms");
  assert.ok(list.every((f) => f.done === false), "no form is marked Sent when nothing was sent and nothing is required");
  const some = { ...none, resource_form: { required: true, done: false } };
  const list2 = await formsChecklist(db.adapter, some);
  const res = list2.find((f) => f.key === "resource_form");
  assert.equal(res.required, true); assert.equal(res.done, false, "a required, unsent form is still not done");
});

/* ---------- My Assignments: held is paused, not past; ended offers are past ---------- */

test("my assignments: an expired or withdrawn offer is under Past; a held one stays in the open list", async () => {
  const alex = await personId("alex.moreno@example.org");
  const mkA = async (spillId, status, caseStatus = "cleared") => {
    const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref) VALUES ($1, $2, $3, NOW(), 'ff@example.org') RETURNING id`, [spillId, S.year, caseStatus]))[0];
    const a = (await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, reply_token)
       VALUES ($1, $2, $3, '9001', 1, 'Initial', $4, NOW(), $5) RETURNING id`,
      [`${spillId}-1`, c.id, alex, status, `tok-${spillId}`]))[0];
    return a.id;
  };
  const ids = {
    expired: await mkA("SP-FFA-1", "expired"),
    withdrawn: await mkA("SP-FFA-2", "withdrawn_proposal"),
    failed: await mkA("SP-FFA-3", "dispatch_failed"),
    held: await mkA("SP-FFA-4", "offered", "flagged"),
  };
  const ck = await sessionFor("alex.moreno@example.org");
  const r = await api("supporter.assignments", {}, { cookie: ck });
  const by = new Map(r.assignments.map((x) => [x.id, x]));
  assert.equal(by.get(ids.expired).past, true, "an expired offer is past");
  assert.equal(by.get(ids.withdrawn).past, true, "a withdrawn offer is past");
  assert.equal(by.get(ids.failed).past, true, "an offer that could not be sent is past");
  assert.equal(by.get(ids.held).past, false, "a held assignment is paused for review, not finished");
});

/* ---------- Purge: junk is not a completed SPILL ---------- */

test("the purge's completed-only preview leaves junk out and keeps finished SPILLs in", async () => {
  const av = await sessionFor("avery.chen@example.org");
  const junk = await newCase({ email: "junk.case@wisc.edu" });
  await sql(`UPDATE cases SET status = 'junk' WHERE id = $1`, [junk.caseId]);
  const done = await newCase({ email: "done.case@wisc.edu" });
  await sql(`UPDATE cases SET status = 'closed', closed_at = NOW() WHERE id = $1`, [done.caseId]);
  const completed = await api("purge.preview", { selection: { completedOnly: true } }, { cookie: av });
  assert.ok(!completed.items.some((x) => x.spillId === junk.spillId), "a junk SPILL is not a completed SPILL");
  assert.ok(completed.items.some((x) => x.spillId === done.spillId), "a closed SPILL is a completed SPILL");
  const everything = await api("purge.preview", { selection: { completedOnly: false } }, { cookie: av });
  assert.ok(everything.items.some((x) => x.spillId === junk.spillId), "with the box unticked, junk is still listed");
});

/* ---------- Testing: the fictional-people count counts every fictional person ---------- */

test("testing status counts fictional people whether or not their accounts are active", async () => {
  const testing = await import("../netlify/lib/testing.mjs");
  const beforeStatus = await testing.status(db.adapter);
  const peopleBefore = await testing.fictionalPeople(db.adapter);
  assert.equal(beforeStatus.counts.people, peopleBefore.length, "the count and the load list agree before the change");
  await sql(`UPDATE people SET intranet_active = FALSE WHERE email = 'rowan.pending@example.org'`);
  const afterStatus = await testing.status(db.adapter);
  assert.equal(afterStatus.counts.people, beforeStatus.counts.people,
    "deactivating a fictional account does not shrink the fictional-people count");
  const peopleAfter = await testing.fictionalPeople(db.adapter);
  assert.equal(afterStatus.counts.people, peopleAfter.length,
    "the count and the list on the same screen agree");
});
