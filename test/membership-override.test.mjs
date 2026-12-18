/* Correct or Override on a membership record (the owner, 17 November 2026: "I need an option to amend
 * cases like Josie where she attended a training informally, so there needs to be an override"). The
 * fixtures' newcomer is the case: a person with no application at all, nothing on record, whose
 * onboarding lives only on their membership record. Membership sets each activation requirement by
 * hand — training attended informally at a named session, the forms, a practice SPILL, their Connect
 * account — and activation then decides on the same readiness as always. Fictional people only.
 * One step moved on 24 November 2026: Practice SPILL is the Admin tier's alone now, so the practice
 * requirement's override is too — Membership is refused it below, and the Associate Director holding
 * SPILL Admin standing is the one who sets it. Every other requirement is Membership's as before. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, outbox, personId } from "./helpers.mjs";
import { DEFAULT_FORMS, COMFORT_OPTIONS, allQuestions } from "../site/shared/forms.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const AD = "priya.natarajan@example.org";   // the Associate Director; SPILL Admin standing is granted to her in the override test
const SUPPORTER = "alex.moreno@example.org";
const ROBIN = "robin.newcomer@example.org";
const JULES = "jules.bennett@example.org";
const SESSION = { id: "fx-training-9", name: "Student Supporter Training — Session 9", date: "2026-10-14", endDate: "2026-10-14",
  start: "17:30", end: "18:30", startUtc: null, endUtc: null, location: "Red Gym, Room 104", whoFor: "", description: "", signupUrl: "", full: false };
let db, ck, robin, jules, adCk;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("membership.new_requirements", { training: true, topic_form: true, resource_form: true, onboarding_form: true, rrr: true, agreement: true, practice: true });
  await sql(`INSERT INTO training_event_snapshots (source_version, events, fictional) VALUES ('fictional', $1, TRUE)`, [JSON.stringify([SESSION])]);
  ck = await sessionFor(MEMBERSHIP);
  robin = await personId(ROBIN);
  jules = await personId(JULES);
});
after(async () => { await db.close(); await closeAdmin(); });

test("the case as found: no application, nothing on record, and activation refused twice over", async () => {
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM applicants WHERE person_id = $1`, [robin]))[0].n, 0, "no applicant record to override from");
  const v = await api("member.person", { personId: robin }, { cookie: ck });
  assert.equal(v.ok, true, JSON.stringify(v));
  assert.equal(v.applicantId, null);
  assert.equal(v.readiness.readyForActivation, false);
  assert.deepEqual(v.readiness.missing.sort(), ["agreement", "onboarding_form", "practice", "resource_form", "rrr", "topic_form", "training"]);
  assert.ok(v.sessions.some((s) => s.id === SESSION.id), "the record's page is offered the sessions SPILL knows");
  // Their Connect account is not active either: activation stops there first.
  await sql(`UPDATE people SET intranet_active = FALSE WHERE id = $1`, [robin]);
  assert.equal((await api("member.activate", { personId: robin }, { cookie: ck })).code, "membership.evidence_incomplete");
  // And the override is Membership's, not everyone's.
  assert.equal((await api("member.edit", { personId: robin, changes: { requirements: { rrr: true } } }, { cookie: await sessionFor(SUPPORTER) })).code, "perm.denied");
});

test("the override covers everything activation asks for, Connect account and practice included", async () => {
  const connect = await api("member.edit", { personId: robin, changes: { requirements: { connect: true } } }, { cookie: ck });
  assert.deepEqual(connect.changed, ["requirement.connect"]);
  assert.equal((await sql(`SELECT intranet_active FROM people WHERE id = $1`, [robin]))[0].intranet_active, true);

  const trained = await api("member.edit", { personId: robin, changes: { attendance: "attended", sessionId: SESSION.id } }, { cookie: ck });
  assert.equal(trained.ok, true, JSON.stringify(trained));
  assert.deepEqual(trained.changed, ["attendance"]);
  const ev = (await sql(`SELECT kind, value, detail FROM readiness_events WHERE person_id = $1 AND kind = 'training_attendance'`, [robin]))[0];
  assert.equal(ev.value, true);
  assert.equal(ev.detail.override, true);
  assert.match(ev.detail.session, /Session 9/, "the session they came to is named in the evidence");

  const rest = await api("member.edit", { personId: robin, changes: { requirements: { rrr: true, agreement: true, topic_form: true, resource_form: true, onboarding_form: true } } }, { cookie: ck });
  assert.equal(rest.ok, true, JSON.stringify(rest));
  assert.deepEqual(rest.changed.sort(), ["requirement.agreement", "requirement.onboarding_form", "requirement.resource_form", "requirement.rrr", "requirement.topic_form"]);

  // The practice requirement is no longer Membership's to set by hand (24 November 2026): refused
  // for the Membership Coordinator, and set instead by the Admin tier — here the Associate Director
  // holding SPILL Admin standing, granted the same way the app grants it.
  assert.equal((await api("member.edit", { personId: robin, changes: { requirements: { practice: true } } }, { cookie: ck })).code, "perm.denied");
  const ad = await personId(AD);
  await sql(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin') WHERE id = $1`, [ad]);
  await sql(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note) VALUES ($1, 'spill_admin', 'confirmed', NOW(), 'fictional')`, [ad]);
  adCk = await sessionFor(AD);
  const practiceSet = await api("member.edit", { personId: robin, changes: { requirements: { practice: true } } }, { cookie: adCk });
  assert.equal(practiceSet.ok, true, JSON.stringify(practiceSet));
  assert.deepEqual(practiceSet.changed, ["requirement.practice"]);

  const v = await api("member.person", { personId: robin }, { cookie: ck });
  assert.equal(v.readiness.readyForActivation, true, JSON.stringify(v.readiness.missing));
  assert.equal(v.stage, "awaiting_activation");

  const edits = await sql(`SELECT action, details FROM audit_log WHERE action = 'member.edit' AND target_id = $1`, [robin]);
  assert.ok(edits.length >= 3, "each override kept, with who made it and when");
  assert.ok(edits.some((e) => e.details.fields.includes("requirement.practice")));

  const act = await api("member.activate", { personId: robin }, { cookie: ck });
  assert.equal(act.ok, true, JSON.stringify(act));
  assert.match(act.ssid, /^#\d{4}$/);
  await drain();
  assert.equal(outbox.filter((m) => m.to === ROBIN && m.subject === "You’re a registered Student Supporter!").length, 1);
  assert.equal((await api("member.activate", { personId: robin }, { cookie: ck })).code, "membership.already_active");
});

test("Not done takes a requirement back, and what SPILL does not know is refused", async () => {
  const on = await api("member.edit", { personId: jules, changes: { requirements: { rrr: true } } }, { cookie: ck });
  assert.equal(on.ok, true, JSON.stringify(on));
  assert.equal((await api("member.edit", { personId: jules, changes: { requirements: { practice: true } } }, { cookie: adCk })).ok, true);
  let v = await api("member.person", { personId: jules }, { cookie: ck });
  assert.deepEqual([v.readiness.requirements.rrr.done, v.readiness.requirements.practice.done], [true, true]);
  const off = await api("member.edit", { personId: jules, changes: { requirements: { rrr: false } } }, { cookie: ck });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.equal((await api("member.edit", { personId: jules, changes: { requirements: { practice: false } } }, { cookie: adCk })).ok, true);
  v = await api("member.person", { personId: jules }, { cookie: ck });
  assert.deepEqual([v.readiness.requirements.rrr.done, v.readiness.requirements.practice.done], [false, false]);
  assert.equal(v.readiness.readyForActivation, false);

  assert.equal((await api("member.edit", { personId: jules, changes: { requirements: { bogus: true } } }, { cookie: ck })).code, "request.invalid");
  assert.equal((await api("member.edit", { personId: jules, changes: { attendance: "maybe" } }, { cookie: ck })).code, "request.invalid");
  assert.equal((await api("member.edit", { personId: jules, changes: { attendance: "attended", sessionId: "no-such-session" } }, { cookie: ck })).code, "form.session");
  assert.deepEqual((await api("member.edit", { personId: jules, changes: {} }, { cookie: ck })).changed, [], "an empty save changes nothing");
});

test("a Coverage & Comfort Done with nothing underneath writes the middle of the scale on every topic", async () => {
  // The ruling (the owner, 17 November 2026): "Default every topic to the middle comfort level."
  // The form's own scale has three levels; its middle is the second.
  const middle = COMFORT_OPTIONS[Math.floor(COMFORT_OPTIONS.length / 2)];
  assert.equal(middle, "Somewhat Comfortable");
  const labels = allQuestions(DEFAULT_FORMS.topic_form).filter((q) => q.type === "matrix").flatMap((q) => q.rows.map((r) => r.label));
  assert.ok(labels.length > 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE person_id = $1`, [jules]))[0].n, 0, "Jules has no comfort answers of their own");

  const on = await api("member.edit", { personId: jules, changes: { requirements: { topic_form: true } } }, { cookie: ck });
  assert.equal(on.ok, true, JSON.stringify(on));
  const rows = await sql(`SELECT t.label, tc.response, tc.score, tc.source_event_id FROM topic_comfort tc JOIN topics t ON t.key = tc.topic_key WHERE tc.person_id = $1`, [jules]);
  assert.equal(rows.length, labels.length, "one default per topic on the form");
  assert.deepEqual(rows.map((r) => r.label).sort(), [...labels].sort());
  for (const r of rows) {
    assert.equal(r.response, "Somewhat Comfortable");
    assert.equal(r.score, 1, "the middle of the 0-2 comfort scores matching reads");
    assert.match(r.source_event_id, /:override:.*:topic_form:/, "filed under the override's own evidence, so it is known for what it is");
  }
  const ev = (await sql(`SELECT detail FROM readiness_events WHERE person_id = $1 AND kind = 'topic_form' ORDER BY occurred_at DESC LIMIT 1`, [jules]))[0];
  assert.equal(ev.detail.override, true);
  assert.deepEqual(Object.keys(ev.detail.topics).sort(), [...labels].sort(), "the defaults ride the same evidence a real submission's answers ride");
  assert.ok(Object.values(ev.detail.topics).every((v) => v === "Somewhat Comfortable"));

  // Not done takes the defaults back with it: the record returns to empty.
  const off = await api("member.edit", { personId: jules, changes: { requirements: { topic_form: false } } }, { cookie: ck });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE person_id = $1`, [jules]))[0].n, 0);
  const v = await api("member.person", { personId: jules }, { cookie: ck });
  assert.equal(v.readiness.requirements.topic_form.done, false);
});

test("a person's own comfort answers are never overwritten, topped up or taken back", async () => {
  const alex = await personId(SUPPORTER);
  const beforeRows = await sql(`SELECT topic_key, response, score, source_event_id FROM topic_comfort WHERE person_id = $1 ORDER BY topic_key`, [alex]);
  assert.ok(beforeRows.length > 0, "Alex holds real answers from before (the fixtures')");
  const on = await api("member.edit", { personId: alex, changes: { requirements: { topic_form: true } } }, { cookie: ck });
  assert.equal(on.ok, true, JSON.stringify(on));
  assert.deepEqual(await sql(`SELECT topic_key, response, score, source_event_id FROM topic_comfort WHERE person_id = $1 ORDER BY topic_key`, [alex]), beforeRows, "Done wrote no defaults over a real record");
  const ev = (await sql(`SELECT detail FROM readiness_events WHERE person_id = $1 AND kind = 'topic_form' ORDER BY occurred_at DESC LIMIT 1`, [alex]))[0];
  assert.equal(ev.detail.topics, undefined, "the override's evidence carries no answers of its own");
  const off = await api("member.edit", { personId: alex, changes: { requirements: { topic_form: false } } }, { cookie: ck });
  assert.equal(off.ok, true, JSON.stringify(off));
  assert.deepEqual(await sql(`SELECT topic_key, response, score, source_event_id FROM topic_comfort WHERE person_id = $1 ORDER BY topic_key`, [alex]), beforeRows, "Not done leaves a person's own answers exactly as they were");
});

test("a Resource Experience Done records the requirement and no resource record is invented", async () => {
  // The second ruling ("Default to the core resources covered in training") names a set nothing in
  // SPILL's own material marks — training here is the session, the RRR Canvas course and these
  // forms, and the resource catalogue is Connect's export with no core flag — so the override
  // records the requirement Done and writes no resource answers rather than inventing a list.
  const on = await api("member.edit", { personId: jules, changes: { requirements: { resource_form: true } } }, { cookie: ck });
  assert.equal(on.ok, true, JSON.stringify(on));
  const v = await api("member.person", { personId: jules }, { cookie: ck });
  assert.equal(v.readiness.requirements.resource_form.done, true);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM form_responses WHERE email = $1 AND form_key = 'resource_form'`, [JULES]))[0].n, 0, "no resource-experience answers were written for them");
});
