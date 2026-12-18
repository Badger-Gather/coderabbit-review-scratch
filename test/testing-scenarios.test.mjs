/* Scenario library (Testing Mode Sets 1, 3, 3B and 4, 24 November 2026): the one existing load
 * seeds SC-01…SC-26 at their §6 states through the real domain functions, and SC-27…SC-32
 * (practice and people scenarios) through theirs; Set 4 adds SC-33's four mail-queue states
 * and SC-34's held-back reminders through the queue's and reminders' own paths, and the
 * guided rows SC-35…SC-38, which seed nothing. Loading twice adds nothing; a spent
 * scenario resets on its own; switching testing off removes all of it — including, since
 * Set 3B, the people scenarios' seeded pauses, away dates, suspension, pending confirmation
 * and leadership applications, through the registry's own clears — except SC-27's
 * published practice scenarios, which are library content and stay (ruling D7), and any
 * state a reviewer made by hand on a fictional person, which stands.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, personId } from "./helpers.mjs";

let db, tx, testing, casesDomain, assignmentsDomain, practiceDomain, pausesDomain;
const RC = "jordan.rivera@example.org";
const FINLEY = "finley.adeyemi@example.org";
const MORGAN = "morgan.lee@example.org";
let actor, loadResult;

const scCases = async (id) => (await sql(
  `SELECT c.* FROM case_events e JOIN cases c ON c.id = e.case_id
    WHERE e.event = 'scenario_seeded' AND e.details->>'scenario' = $1 ORDER BY e.id`, [id]));
const scCase = async (id) => (await scCases(id))[0];
const asgOf = async (caseId) => sql(`SELECT * FROM assignments WHERE case_id = $1 ORDER BY slot, created_at`, [caseId]);
const originalOf = async (caseId) => (await sql(
  `SELECT body FROM case_messages WHERE case_id = $1 AND kind = 'original' ORDER BY version LIMIT 1`, [caseId]))[0].body;
const reviewOf = async (caseId) => (await sql(`SELECT * FROM leadership_reviews WHERE case_id = $1`, [caseId]))[0];
const personRow = async (email) => (await sql(`SELECT * FROM people WHERE lower(email) = $1`, [email]))[0];

before(async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  testing = await import("../netlify/lib/testing.mjs");
  casesDomain = await import("../netlify/lib/domain/cases.mjs");
  assignmentsDomain = await import("../netlify/lib/domain/assignments.mjs");
  practiceDomain = await import("../netlify/lib/domain/practice.mjs");
  pausesDomain = await import("../netlify/lib/domain/pauses.mjs");
  await setSettingRaw("mail.mode", "live");
  actor = { personId: await personId(RC) };
  await tx((t) => testing.setTesting(t, actor, true));
  loadResult = await tx((t) => testing.loadFictional(t, actor));
});

after(async () => { await db.close(); await closeAdmin(); });

test("the one load seeds the library and keeps the light load's own counts", async () => {
  assert.equal(loadResult.spills, 2, "the two long-standing fictional SPILLs, as before");
  assert.equal(loadResult.applicants, 3, "the light load's own applicant count, as before — SC-29's three more ride the scenario load, not this count");
  assert.equal(loadResult.scenarios, 69);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM people WHERE account_kind = 'fixture'`))[0].n, loadResult.people);
  assert.ok(loadResult.people >= 22, "21 fixtures plus the SC-14 supporter");
  const marked = await sql(`SELECT DISTINCT details->>'scenario' AS s FROM case_events WHERE event = 'scenario_seeded'`);
  assert.equal(marked.length, 35, "every case scenario SC-01…SC-26 seeded a case, SC-34's reminders ride one more, SC-46's suspended supporter holds one more, SC-48's answered-by-email SPILL holds one more, and SC-63…SC-68 hold one each (SC-27…SC-33, SC-35…SC-45, SC-47, SC-49…SC-62 and SC-69 seed other records or none)");
});

test("SC-01…SC-06: intake and screening states", async () => {
  const sc01 = await scCase("SC-01");
  assert.equal(sc01.status, "awaiting_screening");
  const body = await originalOf(sc01.id);
  assert.match(body, /Maya/); assert.match(body, /Sellery/); assert.match(body, /608-555-0147/);
  assert.ok(body.length > 400 && body.length < 700, `SC-01 ~550 chars, got ${body.length}`);
  assert.ok(!/fictional/i.test(body), "the body does not label itself fictional");

  const sc02 = await scCase("SC-02");
  assert.equal(sc02.status, "awaiting_screening");
  const b2 = await originalOf(sc02.id);
  assert.ok(b2.length > 20 && b2.length < 200, `SC-02 just above the 20-char minimum, got ${b2.length}`);
  assert.ok(!b2.includes("\n"), "one line");

  const sc03 = await scCase("SC-03");
  const b3 = await originalOf(sc03.id);
  assert.ok(b3.length > 4000 && b3.length <= 5000, `SC-03 near the 5,000-char maximum, got ${b3.length}`);
  assert.ok((b3.match(/\n\n/g) || []).length >= 6, "many paragraphs");

  assert.equal((await scCase("SC-04")).status, "awaiting_screening");

  const sc05 = await scCases("SC-05");
  assert.equal(sc05.length, 1, "the duplicate submission produced exactly one case");
  assert.equal(await originalOf(sc05[0].id), await originalOf(sc01.id), "SC-05 is SC-01's text");

  const sc06 = await scCase("SC-06");
  assert.equal(sc06.status, "awaiting_screening");
  assert.equal(sc06.urgency, "Uncertain");
  assert.equal(sc06.primary_topic, null);
  const screened = (await sql(`SELECT reviewed_for_identifiers FROM case_messages WHERE case_id = $1 AND kind = 'screened' ORDER BY version DESC LIMIT 1`, [sc06.id]))[0];
  assert.equal(screened.reviewed_for_identifiers, false);
  const rcPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, actor.personId)));
  await assert.rejects(
    tx((t) => casesDomain.clearCase(t, rcPrincipal, { caseId: sc06.id, version: sc06.version })),
    (e) => e.code === "case.screening_incomplete" && ["non_urgent", "primary", "reviewed"].every((m) => e.extra.missing.includes(m)),
    "Clear refuses and names the missing items");
});

test("SC-07…SC-09: flagged and leadership states", async () => {
  const sc07 = await scCase("SC-07");
  assert.equal(sc07.status, "flagged"); assert.equal(sc07.urgency, "Urgent");
  const r7 = await reviewOf(sc07.id);
  assert.equal(r7.assigned_reviewer, null);
  assert.equal(r7.consult_status, "not_started"); assert.equal(r7.soc_status, "not_started");

  const sc08 = await scCase("SC-08");
  assert.equal(sc08.status, "flagged");
  const r8 = await reviewOf(sc08.id);
  assert.equal(r8.assigned_reviewer, await personId("priya.natarajan@example.org"));
  assert.equal(r8.consult_status, "in_progress"); assert.equal(r8.soc_status, "link_opened");

  const sc09 = await scCase("SC-09");
  assert.equal(sc09.status, "closed_flagged");
  const r9 = await reviewOf(sc09.id);
  assert.ok(r9.closed_at); assert.ok(r9.disposition);
});

test("SC-10…SC-16: matching and offer states", async () => {
  const sc10 = await scCase("SC-10");
  assert.equal(sc10.status, "cleared");
  assert.equal((await asgOf(sc10.id)).length, 0);
  const stage10 = await tx((t) => casesDomain.caseStage(t, sc10));
  assert.equal(stage10, "needs_matches");

  const sc11 = await scCase("SC-11");
  const a11 = await asgOf(sc11.id);
  assert.deepEqual(a11.map((a) => a.status), ["offered", "offered", "offered"]);
  // Each deadline follows its own send under the policy the offer was approved under (G7):
  // the decision hours on, moved to the window's close when that lands in the small hours —
  // so three sends a few hours apart can share one 8:00 AM deadline.
  const { decisionDueAt } = await import("../site/shared/time.mjs");
  for (const a of a11) {
    const pol = (await sql(`SELECT * FROM deadline_policies WHERE id = $1`, [a.policy_id]))[0];
    assert.equal(new Date(a.decision_due_at).toISOString(), decisionDueAt(new Date(a.offer_sent_at), a.decision_hours, pol).toISOString(), "each deadline follows its own send");
  }

  const sc12 = await scCase("SC-12");
  const a12 = await asgOf(sc12.id);
  const byStatus = Object.groupBy(a12, (a) => a.status);
  assert.equal(byStatus.declined.length, 1);
  assert.equal(byStatus.accepted.length, 1);
  assert.equal(byStatus.offered.length, 1);
  assert.equal(byStatus.proposed.length, 1);
  assert.equal(byStatus.proposed[0].type, "Alternate");
  // The domain's stage rule reads a live proposal first: with the Alternate still proposed the
  // stage is awaiting_dispatch, whatever the audit's summary line says.
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc12)), "awaiting_dispatch");

  const sc13cases = await scCases("SC-13");
  assert.equal(sc13cases.length, 3, "two prior-decline cases plus the main case");
  const finley = await personRow(FINLEY);
  const declined = await sql(`SELECT COUNT(*)::int AS n FROM assignments WHERE person_id = $1 AND status = 'declined' AND case_id = ANY($2)`, [finley.id, sc13cases.map((x) => x.id)]);
  assert.equal(declined[0].n, 2, "two earlier declines on record");
  const main = sc13cases[sc13cases.length - 1];
  const a13 = await asgOf(main.id);
  assert.deepEqual(a13.map((a) => [a.person_id === finley.id, a.status]), [[true, "offered"]], "a fresh offer in hand");

  const sc14 = await scCase("SC-14");
  assert.equal(sc14.status, "cleared");
  assert.equal(sc14.primary_topic, "grief-and-loss");
  const eligible = await tx((t) => assignmentsDomain.eligibleSupporters(t, { caseId: sc14.id, primaryTopic: "grief-and-loss", secondaryTopic: null }));
  assert.equal(eligible.length, 0, "nobody matches: the only grief answer on file is comfort 0");
  const wren = await personRow("wren.nakamura@example.org");
  const comfort = (await sql(`SELECT score FROM topic_comfort WHERE person_id = $1 AND topic_key = 'grief-and-loss'`, [wren.id]))[0];
  assert.equal(comfort.score, 0, "the fixture addition carries a genuine comfort-0");

  const sc15 = await scCase("SC-15");
  const a15 = await asgOf(sc15.id);
  assert.equal(a15.find((a) => a.status === "expired") !== undefined, true);
  const repl = a15.find((a) => a.status === "proposed");
  assert.equal(repl.type, "Replacement");

  const sc16 = await scCase("SC-16");
  const a16 = await asgOf(sc16.id);
  assert.equal(a16.length, 1);
  assert.equal(a16[0].status, "dispatch_failed");
  assert.ok(a16[0].auto_resend_due_at, "the one automatic resend is booked");
  const failedMail = await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE assignment_id = $1 AND kind = 'assignment_offer' AND status = 'failed'`, [a16[0].id]);
  assert.equal(failedMail[0].n, 1);
});

test("SC-17…SC-21: response and review states", async () => {
  const sc17 = await scCase("SC-17");
  const a17 = await asgOf(sc17.id);
  assert.equal(a17[0].status, "accepted");
  const draft = (await sql(`SELECT * FROM response_drafts WHERE assignment_id = $1`, [a17[0].id]))[0];
  assert.equal(draft.revision, 3);
  assert.ok(draft.body.endsWith("instead of —") || draft.body.length > 600, "the draft is the long unfinished one");

  const sc18 = await scCase("SC-18");
  const a18 = await asgOf(sc18.id);
  assert.deepEqual(a18.map((a) => a.status).sort(), ["accepted", "submitted", "submitted"]);
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc18)), "awaiting_review");
  const bodies = await sql(`SELECT r.body FROM responses r JOIN assignments a ON a.id = r.assignment_id WHERE a.case_id = $1`, [sc18.id]);
  assert.ok(bodies.some((r) => r.body.length > 700), "one strong response");
  assert.ok(bodies.some((r) => r.body.length < 200), "one weak response");

  const sc19 = await scCase("SC-19");
  const a19 = await asgOf(sc19.id);
  assert.equal(a19[0].status, "revision_requested");
  const r19 = (await sql(`SELECT * FROM responses WHERE assignment_id = $1`, [a19[0].id]))[0];
  assert.equal(r19.review_status, "revision_requested");
  assert.ok(r19.review_note.length > 20, "the reviewer's note is on the response");

  const sc20 = await scCase("SC-20");
  const a20 = await asgOf(sc20.id);
  assert.equal(a20.find((a) => a.status === "not_usable") !== undefined, true);
  assert.equal(a20.find((a) => a.status === "proposed").type, "Replacement");

  const sc21 = await scCase("SC-21");
  const qs = await sql(`SELECT status FROM case_questions WHERE case_id = $1 ORDER BY asked_at`, [sc21.id]);
  assert.deepEqual(qs.map((q) => q.status), ["open", "answered"]);
});

test("SC-22…SC-26: package, sending and the SPILLer's view", async () => {
  const sc22 = await scCase("SC-22");
  const pkg22 = (await sql(`SELECT * FROM final_packages WHERE case_id = $1`, [sc22.id]))[0];
  assert.equal(pkg22.status, "draft");
  assert.equal((await asgOf(sc22.id)).filter((a) => a.status === "approved_response").length, 2);
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc22)), "final_ready");

  const sc23 = await scCase("SC-23");
  const pkg23 = (await sql(`SELECT * FROM final_packages WHERE case_id = $1`, [sc23.id]))[0];
  assert.equal(pkg23.status, "queued");
  assert.equal(sc23.status, "sending");
  const q23 = await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE package_id = $1 AND kind = 'final_response' AND status = 'queued'`, [pkg23.id]);
  assert.equal(q23[0].n, 1, "its mail waits in the Mail Queue");

  const sc24 = await scCase("SC-24");
  assert.equal(sc24.status, "sent");
  const pkg24 = (await sql(`SELECT * FROM final_packages WHERE case_id = $1`, [sc24.id]))[0];
  assert.equal(pkg24.status, "sent");
  assert.equal((await asgOf(sc24.id)).filter((a) => a.status === "included").length, 3, "three responses went out");
  assert.equal(pkg24.resources.length, 2);
  const osas = (await sql(`SELECT status FROM resource_items WHERE resource_id = 'osas'`))[0];
  assert.equal(osas.status, "withdrawn", "one resource has since been withdrawn");
  const sentMail = await sql(`SELECT COUNT(*)::int AS n FROM test_mailbox tm JOIN outbound_messages om ON om.id::text = tm.message_id WHERE om.package_id = $1 AND om.kind = 'final_response'`, [pkg24.id]);
  assert.equal(sentMail[0].n, 1, "the final mail is in the test mailbox, so the recipient link can be opened");

  const sc25 = await scCase("SC-25");
  assert.equal(sc25.status, "delivery_problem");
  const pkg25 = (await sql(`SELECT * FROM final_packages WHERE case_id = $1`, [sc25.id]))[0];
  const bounced = await sql(`SELECT delivery_status FROM outbound_messages WHERE package_id = $1 AND kind = 'final_response'`, [pkg25.id]);
  assert.equal(bounced[0].delivery_status, "bounced");

  const sc26 = await scCase("SC-26");
  assert.equal(sc26.status, "closed");
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM experience_ratings`))[0].n >= 1, "a rating was submitted");
  assert.ok((await sql(`SELECT COUNT(*)::int AS n FROM testimonial_submissions WHERE status = 'pending'`))[0].n >= 1, "a testimonial waits for moderation");
  // SC-26's feedback is a queue of its own, not one row repeated (30 November 2026): five
  // testimonials, each with its own text, spread over several months, and five ratings
  // that vary — the state the review screen is exercised against.
  const subs26 = await sql(`SELECT body, to_char(month, 'YYYY-MM') AS m FROM testimonial_submissions WHERE is_test AND status = 'pending'`);
  assert.equal(subs26.length, 5, "five test testimonials wait for moderation");
  assert.equal(new Set(subs26.map((s) => s.body)).size, 5, "each testimonial has its own text");
  assert.ok(new Set(subs26.map((s) => s.m)).size >= 3, "the testimonials are spread over several months");
  const rats26 = await sql(`SELECT rating FROM experience_ratings WHERE is_test`);
  assert.equal(rats26.length, 5, "five test ratings were submitted");
  assert.ok(new Set(rats26.map((r) => r.rating)).size >= 3, "the ratings vary");
});

test("SC-27: three more practice scenarios, published, with topics set", async () => {
  const rows = await sql(
    `SELECT s.slug, v.title, v.body, v.topics, v.published, p.account_kind AS author_kind
       FROM practice_scenarios s JOIN practice_scenario_versions v ON v.scenario_id = s.id
       LEFT JOIN people p ON p.id = v.created_by WHERE s.slug = ANY($1) ORDER BY s.slug`,
    [["academic-failure", "family-conflict", "losing-my-grandmother"]]);
  assert.equal(rows.length, 3);
  const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r]));
  for (const r of rows) {
    assert.equal(r.published, true, `${r.slug} is published`);
    assert.ok(r.topics.length >= 1, `${r.slug} carries its topics`);
    assert.equal(r.author_kind, "fixture", `${r.slug} was published under a fictional name`);
    assert.ok(!/fictional/i.test(r.body), `${r.slug} does not label itself fictional in the body`);
  }
  assert.deepEqual(bySlug["family-conflict"].topics, ["family"]);
  assert.ok(bySlug["family-conflict"].body.length > 400 && bySlug["family-conflict"].body.length < 650,
    `family conflict ~500 chars, got ${bySlug["family-conflict"].body.length}`);
  assert.deepEqual(bySlug["academic-failure"].topics, ["academic-stress"]);
  assert.ok(bySlug["academic-failure"].body.length > 150 && bySlug["academic-failure"].body.length < 350,
    `academic failure ~230 chars (short on purpose), got ${bySlug["academic-failure"].body.length}`);
  assert.ok(bySlug["losing-my-grandmother"].topics.includes("grief-and-loss"));
  assert.ok(bySlug["losing-my-grandmother"].body.length > 1100 && bySlug["losing-my-grandmother"].body.length < 1450,
    `grief ~1,250 chars, got ${bySlug["losing-my-grandmother"].body.length}`);
  assert.ok((bySlug["losing-my-grandmother"].body.match(/\n\n/g) || []).length >= 4, "grief is multiline");
  const library = await tx((t) => practiceDomain.scenarios(t));
  assert.equal(library.length, 4, "the library catalogue serves the existing scenario plus the three new ones");
});

test("SC-28: practice attempts at every stage", async () => {
  const byCommand = async (id) => (await sql(`SELECT * FROM practice_attempts WHERE command_id = $1`, [id]))[0];
  assert.equal((await byCommand("scenario-sc-28-tobi-1")).status, "dispatch_failed");
  assert.equal((await byCommand("scenario-sc-28-harper-1")).status, "expired");
  const approved = await byCommand("scenario-sc-28-harper-2");
  assert.equal(approved.status, "approved");
  const fbApproved = (await sql(`SELECT * FROM practice_feedback WHERE attempt_id = $1`, [approved.id]))[0];
  assert.equal(fbApproved.status, "approved_sent", "the approved attempt's feedback was approved and sent");
  assert.equal(fbApproved.decision, "approve");
  assert.equal((await byCommand("scenario-sc-28-indigo-1")).status, "revision_requested");
  const jules = await byCommand("scenario-sc-28-jules-1");
  assert.equal(jules.status, "submitted");
  const fbDraft = (await sql(`SELECT * FROM practice_feedback WHERE attempt_id = $1`, [jules.id]))[0];
  assert.equal(fbDraft.status, "draft", "the reviewer's feedback on the submitted attempt is still in draft");
  const noor = await byCommand("scenario-sc-28-noor-1");
  assert.equal(noor.status, "accepted");
  assert.ok((await sql(`SELECT body FROM practice_drafts WHERE attempt_id = $1`, [noor.id]))[0].body.length > 100, "the accepted attempt has a draft saved");
  assert.equal((await byCommand("scenario-sc-28-tobi-2")).status, "offered");
  const mail = await sql(
    `SELECT COUNT(*)::int AS n FROM test_mailbox tm JOIN outbound_messages om ON om.id::text = tm.message_id
      WHERE om.kind = 'practice_assignment' AND om.is_test`);
  assert.ok(mail[0].n >= 5, "practice mail to the fictional trainees was captured in the test mailbox");
});

test("SC-29: applicants at every exit, each with their own prose", async () => {
  const apps = await sql(`SELECT ref, status, attendance FROM applicants WHERE is_test ORDER BY ref`);
  assert.equal(apps.length, 9, "the six of SC-29 and the fixtures, plus SC-42's Lena Fischer, SC-43's Nadia Rahman and SC-51's Amara Diallo");
  const byRef = Object.fromEntries(apps.map((a) => [a.ref, a]));
  assert.equal(byRef["AP-FXQUINN1"].status, "applied");
  assert.equal(byRef["AP-FXREMY01"].status, "invited");
  assert.equal(byRef["AP-FXSAGE01"].attendance, "attended");
  assert.equal(byRef["AP-FXMILO01"].status, "declined");
  assert.equal(byRef["AP-FXNINA01"].status, "withdrawn");
  assert.equal(byRef["AP-FXOMAR01"].status, "invited");
  assert.equal(byRef["AP-FXOMAR01"].attendance, "no_show");
  const answers = await sql(
    `SELECT fr.answers->>'why' AS why, fr.answers->>'resource' AS resource FROM form_responses fr
      JOIN applicants a ON a.id = fr.applicant_id WHERE a.is_test AND fr.form_key = 'application'`);
  assert.equal(answers.length, 9);
  assert.equal(new Set(answers.map((a) => a.why)).size, 9, "every applicant's why answer is distinct");
  assert.equal(new Set(answers.map((a) => a.resource)).size, 9, "every applicant's resource answer is distinct");
  for (const a of answers) assert.ok(a.why.length > 175 && a.resource.length > 130, "the prose is substantive");
});

test("SC-30: paused, away, suspended", async () => {
  const { pauseState } = await import("../netlify/lib/domain/pauses.mjs");
  const { awayOf } = await import("../netlify/lib/domain/away.mjs");
  const dana = await personRow("dana.walsh@example.org");
  const danaPause = await tx((t) => pauseState(t, dana.id));
  assert.equal(danaPause.paused, true);
  assert.equal(danaPause.setBy, "system");
  assert.equal(danaPause.coordinatorClear, false, "first tier: the supporter can turn their own offers back on");
  const gray = await personRow("emery.santos@example.org");
  const grayPause = await tx((t) => pauseState(t, gray.id));
  assert.equal(grayPause.paused, true);
  assert.equal(grayPause.coordinatorClear, true, "second tier: a coordinator must clear it");
  const charlie = await personRow("wren.nakamura@example.org");
  const away = await tx((t) => awayOf(t, charlie.id));
  assert.equal(away.length, 1);
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(away[0].startsOn <= today && away[0].endsOn >= today, "the away dates cover the current week");
  const hollis = await personRow("pax.meredith@example.org");
  assert.ok(hollis.suspended_at, "a suspended record stands");
  assert.equal(hollis.intranet_active, false, "suspension ends the account's access");
  // MT-11 (the gaps build): the third set_by reading — a pause the supporter set himself.
  const own = await personRow("jamie.okafor@example.org");
  const ownPause = await tx((t) => pauseState(t, own.id));
  assert.equal(ownPause.paused, true);
  assert.equal(ownPause.setBy, "supporter", "Jamie Okafor turned his own offers off");
  assert.equal(ownPause.coordinatorClear, false, "a supporter-set pause is the supporter's to lift");
});

test("SC-31: confirmations waiting, nobody confirmed", async () => {
  const rowan = await personRow("rowan.pending@example.org");
  const rowanRow = (await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [rowan.id]))[0];
  assert.equal(rowanRow.status, "pending", "Rowan Ellis still waits unconfirmed, as the fixtures leave them");
  const casey = await personRow("casey.kim@example.org");
  const adminRow = (await sql(`SELECT status, decided_at FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id]))[0];
  assert.equal(adminRow.status, "pending", "a SPILL Admin confirmation waits pending");
  assert.equal(adminRow.decided_at, null, "nobody has decided it");
});

test("SC-32: leadership applications at every stage", async () => {
  const want = { "alex.moreno@example.org": "submitted", "blake.oneill@example.org": "under_review",
    "charlie.nguyen@example.org": "recommended", "dana.walsh@example.org": "returned",
    "emery.santos@example.org": "approved", "gray.lindqvist@example.org": "appointed" };
  const whys = new Set();
  for (const [email, status] of Object.entries(want)) {
    const p = await personRow(email);
    const app = (await sql(`SELECT * FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [p.id]))[0];
    assert.ok(app, `${email} has an application`);
    assert.equal(app.status, status, `${email} stands at ${status}`);
    assert.ok(app.answers.why.length > 150, `${email}'s answers are substantive`);
    whys.add(app.answers.why);
    const files = await sql(`SELECT COUNT(*)::int AS n FROM leadership_application_files WHERE application_id = $1`, [app.id]);
    assert.equal(files[0].n, 2, `${email} sent a resume and a cover letter`);
  }
  assert.equal(whys.size, 6, "every application's answers are distinct");
  const gray = await personRow("gray.lindqvist@example.org");
  const grayApp = (await sql(`SELECT * FROM leadership_applications WHERE person_id = $1 ORDER BY created_at DESC LIMIT 1`, [gray.id]))[0];
  const appt = (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [grayApp.appointment_id]))[0];
  assert.ok(appt, "the appointed application names its appointment");
  assert.equal(appt.activated_at, null, "the appointment waits at pending activation");
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  assert.equal(adv.stageOf(grayApp, appt), "pending_activation");
});

test("SC-39: activation day — one click away, and a refusal that names the gap", async () => {
  const { stageFor, readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
  const harper = await personRow("harper.quinn@example.org");
  const stage = await tx((t) => stageFor(t, harper.id));
  assert.equal(stage.stage, "awaiting_activation", "Harper Quinn is one click from activation");
  const sofia = await personRow("sofia.marino@example.org");
  assert.ok(sofia, "Sofia Marino stands as a scenario person");
  assert.equal(sofia.account_kind, "fixture");
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const r = await tx((t) => readinessFor(t, sofia.id, year));
  assert.deepEqual(r.missing, ["practice"], "Sofia is missing exactly Practice, so the refusal names it");
});

test("SC-40: practice — declined, cancelled, queued, and a discarded draft", async () => {
  const by = async (cmd) => (await sql(`SELECT * FROM practice_attempts WHERE command_id = $1`, [cmd]))[0];
  assert.equal((await by("scenario-sc-40-elias-1")).status, "declined");
  assert.equal((await by("scenario-sc-40-ruth-1")).status, "cancelled", "a coordinator's reassign cancelled the first attempt");
  assert.equal((await by("scenario-sc-40-ruth-2")).status, "offered", "the second SPILL stands offered in its place");
  const devon = await by("scenario-sc-40-devon-1");
  assert.equal(devon.status, "queued", "Devon's SPILL still sits queued");
  const held = (await sql(`SELECT not_before FROM outbound_messages WHERE practice_attempt_id = $1`, [devon.id]))[0];
  assert.ok(new Date(held.not_before) > new Date(Date.now() + 20 * 86400000), "its offer email is held well out of reach of any flush");
  const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
  const elias = await personRow("elias.ford@example.org");
  assert.equal((await tx((t) => stageFor(t, elias.id))).stage, "declined", "Elias's record reads Declined");
  const indigo = await by("scenario-sc-28-indigo-1");
  const discarded = (await sql(`SELECT COUNT(*)::int AS n FROM practice_feedback WHERE attempt_id = $1 AND status = 'discarded'`, [indigo.id]))[0];
  assert.ok(discarded.n >= 1, "MT-3: Indigo's record carries a discarded first feedback draft under the live one");
});

test("SC-41: renewal required — last year complete, this year outstanding", async () => {
  const greta = await personRow("greta.lindholm@example.org");
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const rows = await sql(`SELECT program_year, annual_status FROM supporter_years WHERE person_id = $1`, [greta.id]);
  const prior = rows.find((r) => r.program_year !== year);
  const current = rows.find((r) => r.program_year === year);
  assert.equal(prior.annual_status, "Active");
  assert.equal(current.annual_status, "Renewal Required");
  const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
  assert.deepEqual((await tx((t) => readinessFor(t, greta.id, prior.program_year))).missing, [], "last year reads complete");
  assert.ok((await tx((t) => readinessFor(t, greta.id, year))).missing.length > 0, "last year's evidence does not count this year");
  const forms = (await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE person_id = $1 AND is_test AND program_year = $2`, [greta.id, prior.program_year]))[0];
  assert.equal(forms.n, 2, "F-1: last year's Resource and Topics forms sit filed under last year");
});

test("SC-42: evidence that arrived early — held rows and the missed-training applicant", async () => {
  const held = await sql(`SELECT person_id, applied_at FROM readiness_events WHERE source_event_id IN ('scenario-sc-42:checkin', 'scenario-sc-42:held')`);
  assert.equal(held.length, 2);
  for (const h of held) { assert.equal(h.person_id, null); assert.equal(h.applied_at, null); }
  const remy = (await sql(`SELECT attendance FROM applicants WHERE ref = 'AP-FXREMY01'`))[0];
  assert.equal(remy.attendance, "rsvp", "the unlinked tick did not touch Remy's attendance");
  const lena = (await sql(`SELECT attendance FROM applicants WHERE ref = 'AP-FXLENA01'`))[0];
  assert.ok(lena && ["rsvp", "no_show"].includes(lena.attendance), "Lena Fischer stands armed for the missed-training pass");
});

test("SC-43: waiting for Connect", async () => {
  const nadia = await personRow("nadia.rahman@example.org");
  assert.equal(nadia.account_kind, "intranet");
  assert.equal(nadia.intranet_subject, null, "no Connect record stands behind her yet");
  const { memberView } = await import("../netlify/lib/domain/membership.mjs");
  const view = await tx((t) => memberView(t, nadia.id));
  assert.equal(view.person.waiting, true, "her Membership record reads Waiting");
  const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  assert.deepEqual((await tx((t) => readinessFor(t, nadia.id, year))).missing, ["practice"], "her forms are complete; only practice stands beyond the wait");
  const applicant = (await sql(`SELECT attendance FROM applicants WHERE ref = 'AP-FXNADIA1'`))[0];
  assert.equal(applicant.attendance, "attended");
});

test("SC-44: corrected by hand", async () => {
  const felix = await personRow("felix.wagner@example.org");
  const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
  assert.equal((await tx((t) => stageFor(t, felix.id))).stage, "awaiting_activation", "one click from activation, reached by the Correct control");
  const audit = (await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'member.edit' AND target_id = $1`, [String(felix.id)]))[0];
  assert.ok(audit.n >= 1, "the correction stands in the audit trail");
  const comfort = await sql(`SELECT score FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE '%:override:%'`, [felix.id]);
  assert.ok(comfort.length > 0, "the hand-marked Topics form wrote comfort answers");
  assert.ok(comfort.every((r) => r.score === 1), "every one stands at the form's middle default");
});

test("SC-45: confirmation declined, one seat filled, one revoked", async () => {
  const row = async (email, role) => {
    const p = await personRow(email);
    return (await sql(`SELECT status, note FROM role_confirmations WHERE person_id = $1 AND role = $2`, [p.id, role]))[0];
  };
  assert.equal((await row("sana.iqbal@example.org", "spill_admin")).status, "confirmed", "MT-10: one of the two Admin seats is filled");
  assert.equal((await row("casey.kim@example.org", "spill_admin")).status, "pending", "Casey Kim's pending row is the second seat");
  assert.equal((await row("theo.lindgren@example.org", "response_coordinator")).status, "declined");
  const june = await row("june.castellano@example.org", "spill_admin");
  assert.equal(june.status, "revoked");
  assert.match(june.note || "", /removed on the intranet/);
});

test("SC-46: suspended mid-work, and the other three off states", async () => {
  const kase = await scCase("SC-46");
  assert.ok(kase, "the suspended supporter's SPILL stands marked");
  const marco = await personRow("marco.ruiz@example.org");
  assert.ok(marco.suspended_at, "Marco Ruiz is suspended");
  const letGo = await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE case_id = $1 AND event = 'supporter_access_ended'`, [kase.id]);
  assert.ok(letGo[0].n >= 1, "the case reads let-go");
  const draft = await sql(`SELECT COUNT(*)::int AS n FROM response_drafts WHERE assignment_id IN (SELECT id FROM assignments WHERE case_id = $1 AND person_id = $2)`, [kase.id, marco.id]);
  assert.ok(draft[0].n >= 1, "his draft is frozen with the record");
  const ingrid = await personRow("ingrid.voss@example.org");
  assert.ok(ingrid.central_disabled_at, "Ingrid Voss carries the centre's disable");
  assert.equal(ingrid.central_disabled_reason, "safety");
  const tomas = await personRow("tomas.herrera@example.org");
  assert.equal(tomas.connect_active, false);
  assert.ok(tomas.suspension_changed_at && !tomas.suspension_sent_at, "Tomas Herrera reads in the lifting state");
  const carol = await personRow("carol.whitaker@example.org");
  assert.equal(carol.removed_from_spill, true, "MT-13: Carol Whitaker reads removed on Connect");
});

test("SC-47: leadership — the other half", async () => {
  const appOf = async (email) => {
    const p = await personRow(email);
    return (await sql(`SELECT * FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [p.id]))[0];
  };
  assert.equal((await appOf("kit.almeida@example.org")).status, "draft");
  assert.equal((await appOf("ruth.osei@example.org")).status, "declined");
  assert.equal((await appOf("ben.kowalski@example.org")).status, "withdrawn");
  const ana = await personRow("ana.beltran@example.org");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_interest WHERE person_id = $1`, [ana.id]))[0].n, 1, "Ana Beltran recorded interest and nothing more");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications WHERE person_id = $1`, [ana.id]))[0].n, 0);
  const chrisApp = await appOf("chris.yamada@example.org");
  const chrisAppt = (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [chrisApp.appointment_id]))[0];
  assert.equal(chrisAppt.sync_status, "confirmed");
  assert.ok(chrisAppt.activated_at, "Chris Yamada's appointment was carried to active");
  assert.ok(chrisAppt.onboarding_assigned_at);
  const chrisReqs = await sql(`SELECT completed_at FROM leadership_onboarding_requirements WHERE appointment_id = $1`, [chrisAppt.id]);
  assert.equal(chrisReqs.length, 2);
  assert.ok(chrisReqs.every((r) => r.completed_at), "both of Chris's onboarding requirements are complete");
  const chris = await personRow("chris.yamada@example.org");
  assert.ok((chris.intranet_roles || []).includes("SPILL Membership Coordinator"), "the coordinator label landed");
  const patApp = await appOf("pat.sullivan@example.org");
  const patAppt = (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [patApp.appointment_id]))[0];
  assert.equal(patAppt.sync_status, "confirmed");
  assert.equal(patAppt.activated_at, null, "Pat Sullivan's appointment waits: onboarding assigned and incomplete");
  const patReqs = await sql(`SELECT completed_at FROM leadership_onboarding_requirements WHERE appointment_id = $1`, [patAppt.id]);
  assert.ok(patReqs.length && patReqs.some((r) => !r.completed_at));
  const blakeApp = await appOf("blake.oneill@example.org");
  const notes = await sql(`SELECT COUNT(*)::int AS n FROM leadership_application_events WHERE application_id = $1 AND kind = 'note'`, [blakeApp.id]);
  assert.equal(notes[0].n, 2, "two review notes stand on Blake O'Neill's application");
});

test("per-scenario reset of the gaps scenarios: SC-45 and SC-47 come back at their seeded states", async () => {
  const { resetScenario } = await import("../ops/scenarios.mjs");
  await tx((t) => resetScenario(t, "SC-45"));
  const sana = await personRow("sana.iqbal@example.org");
  assert.equal((await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [sana.id]))[0].status, "confirmed");
  await tx((t) => resetScenario(t, "SC-47"));
  const chris = await personRow("chris.yamada@example.org");
  const app = (await sql(`SELECT * FROM leadership_applications WHERE person_id = $1 ORDER BY created_at DESC LIMIT 1`, [chris.id]))[0];
  const appt = (await sql(`SELECT * FROM leadership_appointments WHERE id = $1`, [app.appointment_id]))[0];
  assert.ok(appt.activated_at, "SC-47 reset: the appointment is carried to active again");
});

test("the catalogue serves all 69 scenarios with live state for the new kinds", async () => {
  const cat = await tx((t) => testing.catalogue(t));
  assert.equal(cat.scenarios.length, 69);
  const byId = Object.fromEntries(cat.scenarios.map((x) => [x.id, x]));
  assert.equal(byId["SC-27"].loaded, true);
  assert.equal(byId["SC-27"].liveStatus, "published");
  assert.equal(byId["SC-27"].link, "#/content?tab=practice");
  assert.equal(byId["SC-28"].liveStatus, "offered");
  assert.match(byId["SC-28"].link, /^#\/practice\/[0-9a-f-]{36}$/);
  assert.equal(byId["SC-28"].actAs.name, "Tobi Aldana");
  assert.equal(byId["SC-29"].liveStatus, "declined");
  assert.match(byId["SC-29"].link, /^#\/applicants\/[0-9a-f-]{36}$/);
  assert.equal(byId["SC-30"].liveStatus, "paused");
  assert.match(byId["SC-30"].link, /^#\/membership\/[0-9a-f-]{36}$/);
  assert.equal(byId["SC-31"].liveStatus, "pending");
  assert.equal(byId["SC-31"].link, "#/ops/roles");
  assert.equal(byId["SC-32"].liveStatus, "pending_activation");
  assert.match(byId["SC-32"].link, /^#\/advancement\/review\/coordinator\/[0-9a-f-]{36}$/);
  assert.equal(byId["SC-32"].actAs.name, "Taylor Brooks");
  // Set 4: the mail and reminder rows, and the guided rows (present, marked, no Act As).
  assert.equal(byId["SC-33"].loaded, true);
  assert.equal(byId["SC-33"].liveStatus, "held");
  assert.equal(byId["SC-33"].link, "#/mail");
  assert.equal(byId["SC-34"].loaded, true);
  assert.equal(byId["SC-34"].liveStatus, "cleared");
  assert.match(byId["SC-34"].link, /^#\/cases\/[0-9a-f-]{36}$/);
  for (const id of ["SC-35", "SC-36", "SC-37", "SC-38"]) {
    assert.equal(byId[id].guided, true, `${id} is a guided row`);
    assert.equal(byId[id].loaded, true, `${id} counts as covered by guidance`);
    assert.equal(byId[id].actAs, null, `${id} has no Act As`);
    assert.equal(byId[id].link, null, `${id} has no deep link`);
  }
});

test("SC-33: mail in trouble — held, failed, uncertain and suppressed in the queue", async () => {
  const rows = await sql(`SELECT * FROM outbound_messages WHERE dedupe_key LIKE 'scenario-sc-33:%'`);
  assert.equal(rows.length, 4, "four seeded messages");
  const byKey = Object.fromEntries(rows.map((r) => [r.dedupe_key, r]));
  assert.equal(byKey["scenario-sc-33:held"].status, "held");
  assert.equal(byKey["scenario-sc-33:held"].held_by, await personId("morgan.lee@example.org"), "held by the Membership Coordinator fixture");
  assert.ok(byKey["scenario-sc-33:held"].held_at, "the hold is stamped");
  assert.equal(byKey["scenario-sc-33:failed"].status, "failed");
  assert.ok(byKey["scenario-sc-33:failed"].attempts >= 5, "the queue's own retry rule gave up on it");
  assert.equal(byKey["scenario-sc-33:uncertain"].status, "uncertain");
  assert.equal(byKey["scenario-sc-33:suppressed"].status, "suppressed");
  assert.ok(rows.every((r) => r.is_test), "all four are test mail");
});

test("SC-34: reminders due, each held back for a different reason", async () => {
  const sc34 = await scCase("SC-34");
  assert.equal(sc34.status, "cleared");
  const { remindersView } = await import("../netlify/lib/domain/reminders.mjs");
  const rcPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, actor.personId)));
  const view = await tx((t) => remindersView(t, rcPrincipal));
  const mine = view.types.flatMap((x) => x.people).filter((x) => x.caseId === sc34.id);
  assert.equal(mine.length, 4, "four supporters wait on the scenario's SPILL");
  const holdOf = (id) => mine.find((x) => x.personId === id);
  assert.equal(holdOf(await personId("alex.moreno@example.org")).hold, "just_asked");
  assert.equal(holdOf(await personId("blake.oneill@example.org")).hold, "scheduled");
  assert.equal(holdOf(await personId("dana.walsh@example.org")).hold, "recent");
  assert.equal(holdOf(await personId("emery.santos@example.org")).hold, "away");
  assert.deepEqual(mine.map((x) => x.hold).sort(), ["away", "just_asked", "recent", "scheduled"], "all four hold reasons stand at once");
});

test("N8: an open note on a scenario's case screen counts on its catalogue row", async () => {
  const sc01 = await scCase("SC-01");
  await sql(`INSERT INTO review_notes (author_id, author_name, page, view, body) VALUES ($1, 'Jordan Rivera', $2, $3, 'The autofill missed the hall name.')`,
    [actor.personId, `/portal/#/cases/${sc01.id}`, `/cases/${sc01.id}`]);
  const cat = await tx((t) => testing.catalogue(t));
  const byId = Object.fromEntries(cat.scenarios.map((x) => [x.id, x]));
  assert.equal(byId["SC-01"].noteCount, 1, "the note left on SC-01's case counts on SC-01's row");
  assert.equal(byId["SC-02"].noteCount, 0, "and on no other row");
  assert.equal(byId["SC-35"].noteCount, 0, "guided rows carry no count: their screens are public and shared");
  // Gaps Set 2: the inbound, forms and mail rows carry their live state too.
  assert.equal(byId["SC-49"].loaded, true);
  assert.equal(byId["SC-49"].liveStatus, "standing");
  assert.equal(byId["SC-49"].link, "#/mail");
  assert.equal(byId["SC-51"].liveStatus, "invited");
  assert.match(byId["SC-51"].link, /^#\/applicants\/[0-9a-f-]{36}$/);
  assert.equal(byId["SC-52"].liveStatus, "standing");
  assert.equal(byId["SC-54"].liveStatus, "standing");
  assert.equal(byId["SC-50"].noteCount, 0, "SC-50 is guided: it seeds nothing");
  assert.equal(byId["SC-53"].noteCount, 0, "SC-53 is guided: it seeds nothing");
  // Gaps Set 3: the alumni, bugs and recruitment rows carry their live state too.
  assert.equal(byId["SC-59"].loaded, true);
  assert.equal(byId["SC-59"].liveStatus, "standing");
  assert.equal(byId["SC-59"].link, "#/membership?tab=alumni");
  assert.equal(byId["SC-60"].liveStatus, "standing");
  assert.equal(byId["SC-60"].link, "#/ops/bugs");
  assert.equal(byId["SC-61"].liveStatus, "standing");
  assert.equal(byId["SC-61"].link, "#/membership?tab=recruitment");
  assert.equal(byId["SC-55"].noteCount, 0, "SC-55 is guided: it seeds nothing");
  assert.equal(byId["SC-62"].noteCount, 0, "SC-62 is guided: it seeds nothing");
});

test("SC-63…SC-69: more cases for Today's waiting groups", async () => {
  const rcId = await personId(RC);
  // Responses to Review: SC-63's one response, claimed by the coordinator, and
  // SC-64's three, unclaimed and days old — beside SC-18's two.
  const sc63 = await scCase("SC-63");
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc63)), "awaiting_review");
  assert.equal(sc63.current_coordinator, rcId, "SC-63 stands claimed by the Response Coordinator");
  assert.equal((await asgOf(sc63.id)).filter((a) => a.status === "submitted").length, 1);
  const sc64 = await scCase("SC-64");
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc64)), "awaiting_review");
  assert.equal(sc64.current_coordinator, null, "SC-64 stands unclaimed");
  assert.equal((await asgOf(sc64.id)).filter((a) => a.status === "submitted").length, 3);
  assert.ok(new Date(sc64.received_at) < new Date(Date.now() - 3 * 86400000), "SC-64 has been waiting days");
  // Student Supporter Question: SC-65's two open questions on a claimed SPILL and
  // SC-66's one on an unclaimed SPILL — beside SC-21's one.
  const openQs = async (id) => (await sql(`SELECT COUNT(*)::int AS n FROM case_questions WHERE case_id = $1 AND status = 'open'`, [(await scCase(id)).id]))[0].n;
  assert.equal(await openQs("SC-65"), 2);
  assert.equal((await scCase("SC-65")).current_coordinator, rcId, "SC-65 stands claimed by the Response Coordinator");
  assert.equal(await openQs("SC-66"), 1);
  assert.equal((await scCase("SC-66")).current_coordinator, null, "SC-66 stands unclaimed");
  // Final Responses Ready for Approval: two more draft packages beside SC-22's.
  const sc67 = await scCase("SC-67");
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc67)), "final_ready");
  assert.equal(sc67.current_coordinator, null, "SC-67 stands unclaimed");
  const sc68 = await scCase("SC-68");
  assert.equal(await tx((t) => casesDomain.caseStage(t, sc68)), "final_ready");
  assert.equal(sc68.current_coordinator, rcId, "SC-68 stands claimed by the Response Coordinator");
  // Unmatched Email: SC-69's three exceptions beside SC-49's one.
  const rows69 = await sql(`SELECT status, classification FROM inbound_messages WHERE provider_message_id LIKE 'sc69-%'`);
  assert.equal(rows69.length, 3);
  assert.ok(rows69.every((r) => r.status === "exception" && r.classification === "unmatched"));
  // And on Today itself, read as the Response Coordinator: the four groups carry them.
  const people = await import("../netlify/lib/people.mjs");
  const work = await import("../netlify/lib/domain/work.mjs");
  const rcPrincipal = await tx((t) => people.loadPrincipal(t, rcId));
  const items = await tx((t) => work.workFor(t, rcPrincipal));
  const byKind = (kind) => items.filter((x) => x.kind === kind);
  assert.ok(byKind("case.review").length >= 3, "SC-18, SC-63 and SC-64 stand under Responses to Review");
  assert.equal(byKind("case.question").length, 4, "SC-21's, SC-65's two and SC-66's stand under Student Supporter Question");
  assert.ok(byKind("case.approve").length >= 3, "SC-22, SC-67 and SC-68 stand under Final Responses Ready for Approval");
  assert.equal(byKind("inbound").length, 4, "SC-49's and SC-69's three stand as Unmatched Email");
  // An unmatched message links to nothing, so its mark is its own row's (migration 080):
  // the rows carry it, and Today draws the pill from it.
  assert.ok(byKind("inbound").every((x) => x.test === true), "every Unmatched Email item is marked test");
  const markedRows = await sql(`SELECT is_test FROM inbound_messages WHERE provider_message_id = ANY($1)`,
    [["sc49-unmatched", "sc49-autoreply", "sc49-bounce", "sc49-flagged", "sc69-unmatched-today", "sc69-unmatched-thanks", "sc69-unmatched-joining"]]);
  assert.equal(markedRows.length, 7);
  assert.ok(markedRows.every((r) => r.is_test), "the scenario mail carries its own test marker");
});

test("loading twice adds nothing twice", async () => {
  const before = (await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE is_test`))[0].n;
  const again = await tx((t) => testing.loadFictional(t, actor));
  assert.equal(again.spills, 0, "the light load's SPILLs are not re-added");
  assert.equal(again.scenarios, 69);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE dedupe_key LIKE 'scenario-sc-33:%'`))[0].n, 4, "SC-33's four messages are not seeded twice");
  const after = (await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE is_test`))[0].n;
  assert.equal(after, before, "case count stable");
  // Set 3 kinds are stable too: nothing seeded twice, nothing re-driven.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_scenarios WHERE slug = ANY($1)`, [["family-conflict", "academic-failure", "losing-my-grandmother"]]))[0].n, 3, "the published practice scenarios are not duplicated");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_attempts WHERE command_id LIKE 'scenario-sc-28-%'`))[0].n, 7, "no attempt is sent twice");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants WHERE is_test`))[0].n, 9, "no applicant is added twice");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM testimonial_submissions WHERE is_test`))[0].n, 5, "SC-26's testimonials are not seeded twice");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM experience_ratings WHERE is_test`))[0].n, 5, "SC-26's ratings are not seeded twice");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications`))[0].n, 11, "no leadership application is started twice — SC-32's six and SC-47's five");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM supporter_pauses WHERE cleared_at IS NULL`))[0].n, 3, "the pauses stand as seeded — SC-30's two system pauses and MT-11's supporter-set one");
  const casey = await personRow("casey.kim@example.org");
  const adminRow = (await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id]))[0];
  assert.equal(adminRow.status, "pending", "the pending Admin confirmation is re-asserted, not duplicated or decided");
});

test("ruling D9: a fictional supporter's third decline on a test SPILL fires the pause", async () => {
  const finley = await personRow(FINLEY);
  const year = await tx(async (t) => (await import("../netlify/lib/settings.mjs")).currentYear(t).then((y) => y.label));
  const counts = async () => tx((t) => pausesDomain.declineCounts(t, [finley.id], year)).then((m) => m.get(finley.id));
  assert.deepEqual(await counts(), { total: 2, streak: 2 }, "the two seeded declines count in the test world");
  const before = await tx((t) => pausesDomain.declineReport(t));
  const rowBefore = before.supporters.find((s) => s.personId === finley.id);
  assert.ok(rowBefore && rowBefore.declines.total === 2 && rowBefore.paused === false, "the seeded declines already show in the Declines list, unpaused");

  // The third decline: Finley declines SC-13's fresh offer, as the reviewer would.
  const main = (await scCases("SC-13")).at(-1);
  const offered = (await asgOf(main.id))[0];
  assert.equal(offered.status, "offered");
  const finleyPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, finley.id)));
  await tx((t) => assignmentsDomain.decline(t, finleyPrincipal, { assignmentId: offered.id }));

  const state = await tx((t) => pausesDomain.pauseState(t, finley.id));
  assert.equal(state.paused, true, "the pause fired on the third counted decline");
  assert.equal(state.setBy, "system");
  assert.equal((await sql(`SELECT availability FROM supporter_years WHERE person_id = $1`, [finley.id]))[0].availability, "Unavailable", "offers are off");

  const queued = await sql(`SELECT * FROM outbound_messages WHERE kind = 'supporter_paused' AND recipient_ref = $1`, [finley.id]);
  assert.equal(queued.length, 1, "the pause email is queued");
  for (let i = 0; i < 10 && (await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [queued[0].id]))[0].status === "queued"; i++) await testing.captureMail();
  const filed = await sql(`SELECT tm.* FROM test_mailbox tm JOIN outbound_messages om ON om.id::text = tm.message_id::text WHERE om.id = $1`, [queued[0].id]);
  assert.equal(filed.length, 1, "the pause email lands in the test mailbox");

  const after = await tx((t) => pausesDomain.declineReport(t));
  const rowAfter = after.supporters.find((s) => s.personId === finley.id);
  assert.deepEqual(rowAfter.declines, { total: 3, streak: 0 }, "the Declines list shows all three; the streak reads 0 because it restarts at the pause it caused, exactly as live");
  assert.equal(rowAfter.paused, true);

  // Reset restores the seeded state: two declines, the fresh offer, no pause.
  await tx((t) => testing.resetScenario(t, actor, "SC-13"));
  const restored = await tx((t) => pausesDomain.pauseState(t, finley.id));
  assert.equal(restored.paused, false, "the reset cleared the pause the practice decline created");
  assert.deepEqual(await counts(), { total: 2, streak: 2 });
  const newMain = (await scCases("SC-13")).at(-1);
  assert.equal((await asgOf(newMain.id))[0].status, "offered", "the fresh offer is back");
});

test("per-scenario reset: a spent SC-13 comes back, other scenarios untouched", async () => {
  const sc11before = await scCase("SC-11");
  const a11before = (await asgOf(sc11before.id)).map((a) => a.id);
  const sc13cases = await scCases("SC-13");
  const main = sc13cases[sc13cases.length - 1];
  const offered = (await asgOf(main.id))[0];
  // Spend it: Finley declines the fresh offer too.
  const { decline } = assignmentsDomain;
  const finleyPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, offered.person_id)));
  await tx((t) => decline(t, finleyPrincipal, { assignmentId: offered.id }));
  assert.equal((await sql(`SELECT status FROM assignments WHERE id = $1`, [offered.id]))[0].status, "declined");
  // Ruling D9: that third decline fired the automatic pause; the reset below must clear it.
  assert.equal((await tx((t) => pausesDomain.pauseState(t, offered.person_id))).paused, true, "the third decline paused the fictional supporter");

  const out = await tx((t) => testing.resetScenario(t, actor, "SC-13"));
  assert.equal((await tx((t) => pausesDomain.pauseState(t, offered.person_id))).paused, false, "the reset cleared the pause");
  assert.equal(out.reset, true);
  const rebuilt = await scCases("SC-13");
  assert.equal(rebuilt.length, 3, "the scenario's cases are re-seeded");
  const newMain = rebuilt[rebuilt.length - 1];
  const a13 = await asgOf(newMain.id);
  assert.equal(a13.length, 1);
  assert.equal(a13[0].status, "offered", "the fresh offer is back");
  assert.equal(a13[0].person_id, offered.person_id);
  const finleyDeclines = await sql(`SELECT COUNT(*)::int AS n FROM assignments WHERE person_id = $1 AND status = 'declined' AND case_id = ANY($2)`, [offered.person_id, rebuilt.map((x) => x.id)]);
  assert.equal(finleyDeclines[0].n, 2, "the two earlier declines are back");

  const a11after = (await asgOf(sc11before.id)).map((a) => a.id);
  assert.deepEqual(a11after, a11before, "SC-11 was not touched");
});

test("per-scenario reset of a non-case scenario: SC-28's spent offer comes back, a case scenario untouched", async () => {
  const sc11before = await scCase("SC-11");
  const a11before = (await asgOf(sc11before.id)).map((a) => a.id);
  const tobi = await personRow("tobi.aldana@example.org");
  const offered = (await sql(`SELECT * FROM practice_attempts WHERE command_id = 'scenario-sc-28-tobi-2'`))[0];
  assert.equal(offered.status, "offered");
  // Spend it: Tobi accepts the offer.
  const tobiPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, tobi.id)));
  await tx((t) => practiceDomain.accept(t, tobiPrincipal, { attemptId: offered.id }));
  assert.equal((await sql(`SELECT status FROM practice_attempts WHERE id = $1`, [offered.id]))[0].status, "accepted");

  const out = await tx((t) => testing.resetScenario(t, actor, "SC-28"));
  assert.equal(out.reset, true);
  const rebuilt = (await sql(`SELECT * FROM practice_attempts WHERE command_id = 'scenario-sc-28-tobi-2'`))[0];
  assert.equal(rebuilt.status, "offered", "the offered attempt is back at its seeded state");
  assert.notEqual(rebuilt.id, offered.id, "the reset re-seeded the attempt, not restored the spent one");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_attempts WHERE command_id LIKE 'scenario-sc-28-%'`))[0].n, 7, "all seven attempts are back");
  const a11after = (await asgOf(sc11before.id)).map((a) => a.id);
  assert.deepEqual(a11after, a11before, "SC-11's case was not touched");
});

test("per-scenario reset: SC-33's released held message is held again after a reset", async () => {
  // Spend it: Morgan Lee releases what she held, through the held-mail domain's own path.
  const heldMail = await import("../netlify/lib/domain/held-mail.mjs");
  const morgan = await personRow("morgan.lee@example.org");
  const morganPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, morgan.id)));
  const heldRow = (await sql(`SELECT * FROM outbound_messages WHERE dedupe_key = 'scenario-sc-33:held'`))[0];
  const rel = await tx((t) => heldMail.release(t, morganPrincipal, { ids: [heldRow.id] }));
  assert.equal(rel.released, 1, "the held message is released");
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [heldRow.id]))[0].status, "queued");

  const out = await tx((t) => testing.resetScenario(t, actor, "SC-33"));
  assert.equal(out.reset, true);
  const rows = await sql(`SELECT * FROM outbound_messages WHERE dedupe_key LIKE 'scenario-sc-33:%'`);
  assert.equal(rows.length, 4, "all four messages are re-seeded");
  const byKey = Object.fromEntries(rows.map((r) => [r.dedupe_key, r.status]));
  assert.deepEqual(byKey, {
    "scenario-sc-33:held": "held", "scenario-sc-33:failed": "failed",
    "scenario-sc-33:uncertain": "uncertain", "scenario-sc-33:suppressed": "suppressed",
  }, "every queue state is back as seeded");
  // A guided scenario has nothing to reset, and says so.
  await assert.rejects(tx((t) => testing.resetScenario(t, actor, "SC-35")), (e) => e.code === "request.invalid");
});

test("per-scenario reset of the people scenarios: SC-32, SC-31 and SC-30 come back at their seeded states", async () => {
  // Spend each one first, through the domains where a domain path exists.
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  const taylor = await personRow("taylor.brooks@example.org");
  const alex = await personRow("alex.moreno@example.org");
  const alexApp = (await sql(`SELECT * FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [alex.id]))[0];
  await tx((t) => adv.moveApplication(t, taylor.id, alexApp, "under_review", ""));
  assert.equal((await sql(`SELECT status FROM leadership_applications WHERE id = $1`, [alexApp.id]))[0].status, "under_review", "SC-32 is spent: Alex's application moved on");
  const casey = await personRow("casey.kim@example.org");
  await sql(`UPDATE role_confirmations SET status = 'revoked' WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id]);
  const { clearPauseByCoordinator } = await import("../netlify/lib/domain/pauses.mjs");
  const morgan = await personRow("morgan.lee@example.org");
  const morganPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, morgan.id)));
  const dana = await personRow("dana.walsh@example.org");
  await tx((t) => clearPauseByCoordinator(t, morganPrincipal, { personId: dana.id }));
  const { pauseState } = await import("../netlify/lib/domain/pauses.mjs");
  assert.equal((await tx((t) => pauseState(t, dana.id))).paused, false, "SC-30 is spent: Dana's pause is cleared");

  // Reset in the order that respects the build's own constraint (SC-30's states come last).
  for (const id of ["SC-32", "SC-31", "SC-30"]) {
    const out = await tx((t) => testing.resetScenario(t, actor, id));
    assert.equal(out.reset, true, `${id} resets`);
  }
  const alexBack = (await sql(`SELECT * FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [alex.id]))[0];
  assert.equal(alexBack.status, "submitted", "SC-32 reset: Alex's application is back at submitted");
  assert.notEqual(alexBack.id, alexApp.id, "SC-32 reset: the application was re-seeded, not restored");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications`))[0].n, 11, "SC-32 reset: all six of its applications stand again, and SC-47's five were never touched");
  const caseyRow = (await sql(`SELECT status, decided_at FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id]))[0];
  assert.equal(caseyRow.status, "pending", "SC-31 reset: Casey Kim's Admin confirmation waits pending again");
  assert.equal(caseyRow.decided_at, null);
  const danaBack = await tx((t) => pauseState(t, dana.id));
  assert.equal(danaBack.paused, true, "SC-30 reset: Dana's pause is back");
  assert.equal(danaBack.setBy, "system");
  assert.equal(danaBack.coordinatorClear, false);
  const pax = await personRow("pax.meredith@example.org");
  assert.ok(pax.suspended_at, "SC-30 reset: Pax's suspension stands again");
});

test("SC-48: offers answered by email, SC-11 untouched", async () => {
  const kase = await scCase("SC-48");
  const byEmail = {};
  for (const row of await asgOf(kase.id)) {
    const p = (await sql(`SELECT email FROM people WHERE id = $1`, [row.person_id]))[0];
    byEmail[p.email] = row;
  }
  assert.equal(byEmail["owen.delgado@example.org"].status, "accepted", "the Accept reply accepted the offer");
  assert.equal(byEmail["marta.kowalska@example.org"].status, "declined", "the Decline reply declined it");
  assert.equal(byEmail["blake.oneill@example.org"].status, "proposed", "the decline prefilled a replacement proposal");
  assert.equal(byEmail["blake.oneill@example.org"].type, "Alternate");
  const replies = await sql(`SELECT provider_message_id, status, classification, assignment_id FROM inbound_messages WHERE provider_message_id LIKE 'sc48-%' ORDER BY provider_message_id`);
  assert.equal(replies.length, 2);
  assert.deepEqual([replies[0].status, replies[0].classification], ["imported", "decision_accept"]);
  assert.equal(String(replies[0].assignment_id), String(byEmail["owen.delgado@example.org"].id));
  assert.deepEqual([replies[1].status, replies[1].classification], ["imported", "decision_decline"]);
  assert.equal(String(replies[1].assignment_id), String(byEmail["marta.kowalska@example.org"].id));
  const sc11 = await scCase("SC-11");
  assert.deepEqual((await asgOf(sc11.id)).map((x) => x.status), ["offered", "offered", "offered"], "SC-11's offers stand exactly as SC-11 seeded them");
});

test("SC-49: replies and exceptions at every disposition", async () => {
  const rows = await sql(`SELECT provider_message_id, status, classification FROM inbound_messages WHERE provider_message_id LIKE 'sc49-%'`);
  assert.equal(rows.length, 4, "four rows stand; the duplicate delivery stored nothing");
  const by = Object.fromEntries(rows.map((r) => [r.provider_message_id, r]));
  assert.deepEqual([by["sc49-unmatched"].status, by["sc49-unmatched"].classification], ["exception", "unmatched"]);
  assert.deepEqual([by["sc49-autoreply"].status, by["sc49-autoreply"].classification], ["ignored", "auto_reply"]);
  assert.deepEqual([by["sc49-bounce"].status, by["sc49-bounce"].classification], ["imported", "bounce"]);
  assert.deepEqual([by["sc49-flagged"].status, by["sc49-flagged"].classification], ["triage", "flagged_case_mail"]);
  const tri = await sql(`SELECT restricted FROM triage_items t JOIN inbound_messages m ON m.id = t.inbound_id WHERE m.provider_message_id = 'sc49-flagged'`);
  assert.equal(tri.length, 1, "the flagged reply stands as one triage item");
  assert.equal(tri[0].restricted, true, "and it is restricted");
  const bounced = await sql(`SELECT delivery_status FROM outbound_messages WHERE kind = 'assignment_offer' AND recipient_ref = (SELECT id::text FROM people WHERE lower(email) = 'marta.kowalska@example.org')`);
  assert.equal(bounced[0].delivery_status, "bounced", "the delivery failure is recorded on the offer email");
});

test("SC-51: the onboarding form with its upload attached", async () => {
  const a = (await sql(`SELECT * FROM applicants WHERE ref = 'AP-FXDIAL01'`))[0];
  assert.equal(a.status, "invited");
  assert.equal(a.attendance, "attended");
  const r = (await sql(`SELECT * FROM form_responses WHERE applicant_id = $1 AND form_key = 'onboarding_form'`, [a.id]))[0];
  assert.ok(r, "the onboarding response stands filed");
  const f = await sql(`SELECT * FROM form_files WHERE response_id = $1`, [r.id]);
  assert.equal(f.length, 1, "one file rides the response");
  assert.equal(f[0].question_id, "rrr");
  assert.equal(f[0].mime, "image/png");
});

test("SC-52: a custom template, a captured send, an open", async () => {
  const { head } = await import("../netlify/lib/content.mjs");
  const pub = await tx((t) => head(t, "email"));
  const t = ((pub.data || {}).templates || {})["custom_a_note_before_break"];
  assert.ok(t && t.custom === true, "the custom template stands published in the email content");
  const sent = await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'custom_email' AND dedupe_key LIKE 'custom_email:sc52notebeforebreak:%' AND status = 'sent'`);
  assert.ok(sent[0].n > 0, "the custom send went out through the queue");
  const box = await sql(`SELECT COUNT(*)::int AS n FROM test_mailbox WHERE kind = 'custom_email'`);
  assert.ok(box[0].n > 0, "and stands captured in the test mailbox");
  const opens = await sql(`SELECT fetches FROM email_opens WHERE template_key = 'custom_a_note_before_break' AND is_test`);
  assert.equal(opens.length, 1, "one open stands against the template");
  assert.ok(opens[0].fetches >= 1);
});

test("SC-54: the portal update stands half told, and a digest stands captured", async () => {
  const membership = await import("../netlify/lib/domain/membership.mjs");
  const s = await tx((t) => membership.portalUpdateSummary(t, { testing: true }));
  assert.ok(s.open > 0 && s.told > 0 && s.open - s.told > 0, `the audience stands part-told: ${s.told} of ${s.open}`);
  const d = await sql(`SELECT recipient_ref FROM outbound_messages WHERE dedupe_key = 'scenario-sc-54:digest' AND status = 'sent'`);
  assert.equal(d.length, 1, "one digest stands sent");
  const cleo = await personRow("cleo.marchetti@example.org");
  assert.equal(String(d[0].recipient_ref), String(cleo.id), "addressed to the Membership Coordinator");
});

test("SC-59: last year's alumni stand uploaded, one hidden, the duplicate resolved to the upload", async () => {
  const alumniDomain = await import("../netlify/lib/domain/alumni.mjs");
  const ended = alumniDomain.currentStartYear() - 1;
  // The public page never names a fictional alumnus (test-marking set, 28 November 2026): the
  // page carries no mark, so the scenario's uploads stand in the staff view only, each marked.
  const pub = await tx((t) => alumniDomain.publicAlumni(t, { testing: true }));
  const publicNames = pub.years.flatMap((y) => y.people.map((p) => p.name));
  for (const n of ["Maren Solberg", "Deshawn Price", "Anouk Verhoeven", "Greta Lindholm", "Silas Berg"])
    assert.ok(!publicNames.includes(n), `${n} stays off the public page`);
  const view = await tx((t) => alumniDomain.staffView(t, { testing: true }));
  const uploads = view.people.filter((p) => p.year === ended && p.kind === "alumni");
  assert.equal(uploads.length, 5, "Membership sees all five uploads");
  assert.ok(uploads.every((p) => p.isTest), "and each upload stands marked as fictional");
  const names = view.people.filter((p) => p.year === ended).map((p) => p.name);
  for (const n of ["Maren Solberg", "Deshawn Price", "Anouk Verhoeven", "Greta Lindholm"]) assert.ok(names.includes(n), `${n} stands in the staff view`);
  assert.equal(view.people.find((p) => p.name === "Greta Lindholm" && p.year === ended).role, "Membership Coordinator", "the uploaded row's role is what shows for the duplicated name");
  assert.equal(view.signups.length, 1, "one sign-up stands");
});

test("SC-60: bug reports stand open, fixed and dismissed", async () => {
  const rows = await sql(`SELECT status, COUNT(*)::int AS n FROM bug_reports GROUP BY status`);
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.status, r.n])), { open: 1, fixed: 1, dismissed: 1 });
});

test("SC-61: the recruitment queue stands — one waiting, one handled, one draft, automation unapproved", async () => {
  const reqs = await sql(`SELECT kind, status FROM recruitment_requests WHERE is_test ORDER BY kind`);
  assert.deepEqual(reqs.map((r) => [r.kind, r.status]), [["group", "done"], ["question", "open"]]);
  const camps = await sql(`SELECT status FROM recruitment_campaigns WHERE is_test`);
  assert.deepEqual(camps.map((r) => r.status), ["draft"]);
  const rec = await import("../netlify/lib/domain/recruitment.mjs");
  assert.equal(await tx((t) => rec.automationReady(t)), false, "the automation approval stands unapproved");
});

test("per-scenario reset of the Set 2 gaps scenarios: SC-49, SC-52 and SC-54 come back", async () => {
  const { resetScenario } = await import("../ops/scenarios.mjs");
  await tx((t) => resetScenario(t, "SC-49"));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM inbound_messages WHERE provider_message_id LIKE 'sc49-%'`))[0].n, 4, "SC-49 reset: the four rows stand again");
  await tx((t) => resetScenario(t, "SC-52"));
  const { head } = await import("../netlify/lib/content.mjs");
  const pub = await tx((t) => head(t, "email"));
  assert.ok(((pub.data || {}).templates || {})["custom_a_note_before_break"], "SC-52 reset: the template stands published again");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM email_opens WHERE template_key = 'custom_a_note_before_break' AND is_test`))[0].n, 1, "SC-52 reset: the open stands again");
  await tx((t) => resetScenario(t, "SC-54"));
  const membership = await import("../netlify/lib/domain/membership.mjs");
  const s = await tx((t) => membership.portalUpdateSummary(t, { testing: true }));
  assert.ok(s.told > 0 && s.open - s.told > 0, "SC-54 reset: the audience stands half told again");
});

test("per-scenario reset of the Set 3 gaps scenarios: SC-59, SC-60 and SC-61 come back", async () => {
  const { resetScenario } = await import("../ops/scenarios.mjs");
  await tx((t) => resetScenario(t, "SC-59"));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni WHERE is_test`))[0].n, 5, "SC-59 reset: the five uploads stand again");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni_signups WHERE is_test`))[0].n, 1, "SC-59 reset: the sign-up stands again");
  await tx((t) => resetScenario(t, "SC-60"));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM bug_reports`))[0].n, 3, "SC-60 reset: the three reports stand again");
  await tx((t) => resetScenario(t, "SC-61"));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_requests WHERE is_test`))[0].n, 2, "SC-61 reset: the two requests stand again");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_campaigns WHERE is_test`))[0].n, 1, "SC-61 reset: the campaign draft stands again");
});

test("reset all scenarios: two spent scenarios come back together, the base fictional SPILLs untouched", async () => {
  // The two long-standing fictional SPILLs belong to no scenario: a reset leaves them standing.
  const baseSql = `SELECT id FROM cases WHERE is_test AND id NOT IN (SELECT case_id FROM case_events WHERE event = 'scenario_seeded') ORDER BY id`;
  const baseBefore = await sql(baseSql);
  assert.ok(baseBefore.length >= 2, "the base fictional SPILLs stand before the reset");

  // Spend SC-13: Finley declines the fresh offer, which fires the automatic pause (ruling D9).
  const sc13main = (await scCases("SC-13")).at(-1);
  const offered = (await asgOf(sc13main.id))[0];
  assert.equal(offered.status, "offered");
  const finleyPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, offered.person_id)));
  await tx((t) => assignmentsDomain.decline(t, finleyPrincipal, { assignmentId: offered.id }));
  assert.equal((await tx((t) => pausesDomain.pauseState(t, offered.person_id))).paused, true, "SC-13 is spent: the third decline paused the supporter");

  // Spend SC-33: Morgan releases the held message, through the held-mail domain's own path.
  const heldMail = await import("../netlify/lib/domain/held-mail.mjs");
  const morgan = await personRow(MORGAN);
  const morganPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, morgan.id)));
  const heldRow = (await sql(`SELECT * FROM outbound_messages WHERE dedupe_key = 'scenario-sc-33:held'`))[0];
  await tx((t) => heldMail.release(t, morganPrincipal, { ids: [heldRow.id] }));
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [heldRow.id]))[0].status, "queued", "SC-33 is spent: the held message is released");

  const out = await tx((t) => testing.resetAllScenarios(t, actor));
  assert.equal(out.reset, true);
  assert.equal(out.scenarios, 57, "every loaded scenario but the guided ones was reset (69 in the library, 11 guided, one already unseeded by an earlier test in this file)");

  // SC-13 is back: the pause the decline caused is cleared and the fresh offer stands.
  assert.equal((await tx((t) => pausesDomain.pauseState(t, offered.person_id))).paused, false, "the reset-all cleared the pause");
  const rebuilt13 = await scCases("SC-13");
  assert.equal(rebuilt13.length, 3, "SC-13's cases are re-seeded");
  const a13 = await asgOf(rebuilt13.at(-1).id);
  assert.equal(a13[0].status, "offered", "SC-13's fresh offer is back");
  assert.equal(a13[0].person_id, offered.person_id);

  // SC-33 is back: all four queue states as seeded.
  const rows33 = await sql(`SELECT * FROM outbound_messages WHERE dedupe_key LIKE 'scenario-sc-33:%'`);
  assert.equal(rows33.length, 4, "SC-33's messages are re-seeded");
  assert.deepEqual(Object.fromEntries(rows33.map((r) => [r.dedupe_key, r.status])), {
    "scenario-sc-33:held": "held", "scenario-sc-33:failed": "failed",
    "scenario-sc-33:uncertain": "uncertain", "scenario-sc-33:suppressed": "suppressed",
  }, "SC-33's queue states are back as seeded");

  // The base fictional SPILLs are the same records, untouched.
  assert.deepEqual(await sql(baseSql), baseBefore, "the base fictional SPILLs were neither removed nor re-seeded");
});

test("switch-off removes every scenario case — and the Set 3 kinds, each as verified", async () => {
  // A pause a reviewer sets by hand during the session — through the pauses domain, not
  // the library — is not the library's to remove. Finley turns their own offers off.
  const { setOwnAvailability } = await import("../netlify/lib/domain/pauses.mjs");
  const finley = await personRow(FINLEY);
  const finleyPrincipal = await tx((t) => import("../netlify/lib/people.mjs").then((m) => m.loadPrincipal(t, finley.id)));
  await tx((t) => setOwnAvailability(t, finleyPrincipal, { available: false }));
  const handPause = (await sql(`SELECT * FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL`, [finley.id]))[0];
  assert.ok(handPause && handPause.set_by === "supporter", "the hand-set pause stands before switch-off");

  const off = await tx((t) => testing.setTesting(t, actor, false));
  assert.ok(off.cleared.spills >= 28, `cleared ${off.cleared.spills} test SPILLs`);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE is_test`))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM case_events WHERE event = 'scenario_seeded'`))[0].n, 0);
  // SC-28's attempts and SC-29's test applicants are removed with the fictional data.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_attempts WHERE command_id LIKE 'scenario-sc-28-%'`))[0].n, 0, "the seeded practice attempts are removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants WHERE is_test`))[0].n, 0, "the test applicants are removed");
  // SC-27's published practice scenarios REMAIN — library content by ruling D7, not test data.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM practice_scenarios WHERE slug = ANY($1)`, [["family-conflict", "academic-failure", "losing-my-grandmother"]]))[0].n, 3, "the three practice scenarios stay in the library after switch-off");
  // Set 3B: switch-off runs the people scenarios' own clears, so the library-seeded
  // records go too — the seeded system pauses, the seeded away dates, the seeded
  // suspension, Casey Kim's seeded pending Admin confirmation, and the six seeded
  // leadership applications with their appointment.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM supporter_pauses WHERE cleared_at IS NULL AND set_by = 'system'`))[0].n, 0, "the seeded system pauses are removed");
  const yearLabel = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  for (const email of ["dana.walsh@example.org", "emery.santos@example.org"]) {
    const p = await personRow(email);
    assert.equal((await sql(`SELECT availability FROM supporter_years WHERE person_id = $1 AND program_year = $2`, [p.id, yearLabel]))[0].availability, "Available", `${email}'s seeded Unavailable is restored`);
  }
  const wren = await personRow("wren.nakamura@example.org");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM away_dates WHERE person_id = $1`, [wren.id]))[0].n, 0, "the seeded away dates are removed");
  // Set 4: SC-33's four queue rows go too (clearFictional alone would leave the failed and
  // uncertain ones standing), and SC-34's seeded away range for Emery Santos.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE dedupe_key LIKE 'scenario-sc-33:%'`))[0].n, 0, "SC-33's four messages are removed");
  const emery = await personRow("emery.santos@example.org");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM away_dates WHERE person_id = $1`, [emery.id]))[0].n, 0, "SC-34's seeded away dates are removed");
  const pax = await personRow("pax.meredith@example.org");
  assert.equal(pax.suspended_at, null, "the seeded suspension is lifted");
  const casey = await personRow("casey.kim@example.org");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id]))[0].n, 0, "Casey Kim's seeded Admin confirmation is removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications`))[0].n, 0, "the six seeded leadership applications are removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM leadership_appointments`))[0].n, 0, "the seeded appointment is removed");
  // Gaps Set 2: SC-49's inbound rows, SC-51's file, SC-52's published template and
  // open, and SC-54's portal-update mail and coordinator go too.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM inbound_messages WHERE provider_message_id LIKE 'sc49-%' OR provider_message_id LIKE 'sc48-%'`))[0].n, 0, "the seeded replies are removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_files WHERE is_test`))[0].n, 0, "SC-51's uploaded file is removed");
  const { head } = await import("../netlify/lib/content.mjs");
  const pubAfter = await tx((t) => head(t, "email"));
  assert.equal(((pubAfter.data || {}).templates || {})["custom_a_note_before_break"], undefined, "SC-52's custom template is unpublished");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM email_opens WHERE is_test`))[0].n, 0, "SC-52's open is removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'portal_update'`))[0].n, 0, "SC-54's portal-update mail is removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM people WHERE lower(email) = 'cleo.marchetti@example.org'`))[0].n, 0, "SC-54's coordinator is removed");
  // Gaps Set 3: SC-59's alumni rows and sign-up and SC-61's requests and campaign go
  // with the sweep's own is_test deletes; SC-60's bug reports go with its registry entry.
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni WHERE is_test`))[0].n, 0, "SC-59's alumni uploads are removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni_signups WHERE is_test`))[0].n, 0, "SC-59's sign-up is removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_requests WHERE is_test`))[0].n, 0, "SC-61's requests are removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM recruitment_campaigns WHERE is_test`))[0].n, 0, "SC-61's campaign draft is removed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM bug_reports`))[0].n, 0, "SC-60's bug reports are removed");
  // And only the library's rows went: Rowan Ellis's pre-existing pending confirmation is
  // fixture state, not library-seeded, and the pause Finley set by hand above is a
  // reviewer's own state — both stand, on people who are now switched off.
  const rowan = await personRow("rowan.pending@example.org");
  const rowanRow = (await sql(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [rowan.id]))[0];
  assert.equal(rowanRow.status, "pending", "Rowan Ellis's pending confirmation still stands");
  const handAfter = (await sql(`SELECT * FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL`, [finley.id]))[0];
  assert.ok(handAfter && handAfter.set_by === "supporter", "the hand-set pause still stands after switch-off");
});
