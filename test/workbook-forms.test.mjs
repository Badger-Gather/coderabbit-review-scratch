/* Workbook Sync sends the Coverage & Comfort, Resource Experience and Data Onboarding rows'
 * answers too (13.6.0; readiness.events › detail.row), and SPILL files each as a form response
 * on the account it belongs to, its answers mapped onto the form's questions — the owner,
 * 17 November 2026: the checklist ticked for those forms, but no response was ever filed, so the
 * forms showed no submissions at all. Fictional people only. */

import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, seed, sql, personId, api, sessionFor, service, SERVICE, setSettingRaw } from "./helpers.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const APPLICANT = "fictional.applicant@wisc.edu";
const AT = "2026-10-01T15:04:05.000Z";

async function send(events) { return service("readiness.events", { events }, SERVICE.sync); }

/* What Workbook Sync sends for one Applications row (Readiness.gs › formEvents_). */
function applicationEvent(email = APPLICANT, at = AT) {
  return { sourceEventId: `admin:form:Applications:row:2:${at}`, kind: "application", email, occurredAt: at, value: true,
    detail: { row: { Timestamp: at, "Preferred First & Last Name": "Fictional Applicant", Pronouns: "", "Wisc Email": email, "Grad year": "2028" } } };
}

/* What Workbook Sync 13.6.0 sends for one Coverage & Comfort row: the topics map it has always
 * sent, and now the row's answers by heading too. */
function topicEvent(email = APPLICANT, at = AT) {
  return { sourceEventId: `admin:form:Coverage & Comfort:row:2:${at}`, kind: "topic_form", email, occurredAt: at, value: true,
    detail: {
      topics: { "Academic Concerns": "Very Comfortable", "Grief and Loss": "Not Comfortable" },
      row: { Timestamp: at, "Wisc Email": email,
        "How comfortable are you responding to a Spill about Academic Concerns?": "Very Comfortable",
        "How comfortable are you responding to a Spill about Grief and Loss?": "Not Comfortable" },
    } };
}

function resourceEvent(email = APPLICANT, at = AT) {
  return { sourceEventId: `admin:form:Resource Experience:row:2:${at}`, kind: "resource_form", email, occurredAt: at, value: true,
    detail: { row: { Timestamp: at, "Wisc Email": email,
      "Academic Resources": "Accessed — I have personally used or interacted with one or more of these resources.",
      "Housing Resources": "Familiar — I know what one or more of these resources offer and how a student could access it." } } };
}

function onboardingEvent(email = APPLICANT, at = AT) {
  return { sourceEventId: `admin:form:Data Onboarding:row:2:${at}`, kind: "onboarding_form", email, occurredAt: at, value: true,
    detail: { row: { Timestamp: at, "Email Address": "personal@example.com", "Wisc Email": email,
      "Majors and certificates": "Psychology, Certificate in Public Policy",
      "T-shirt size": "M",
      "List the first 6 digits on the BACK of your Wiscard.": "123456",
      "I joined the Badger Supports WIN page.": "Yes",
      "Completion of the Recognize, Respond, Refer canvas course. Provide a screenshot here.": "https://drive.google.com/open?id=fictional-rrr" } } };
}

const responsesFor = (email) => sql(`SELECT * FROM form_responses WHERE email = $1 ORDER BY form_key`, [email]);

test("the three forms are filed as responses, on the applicant the same sync made", async () => {
  await freshDatabase(); await seed(); await setSettingRaw("applications.review", "auto");
  // The form rows come first in the batch on purpose: the application is made before any
  // response is filed, so a form that arrived with its application still lands on it.
  const r = await send([topicEvent(), resourceEvent(), onboardingEvent(), applicationEvent()]);
  assert.equal(r.responses, 3);
  const rows = await responsesFor(APPLICANT);
  assert.deepEqual(rows.map((x) => x.form_key), ["application", "onboarding_form", "resource_form", "topic_form"]);
  const byKey = Object.fromEntries(rows.map((x) => [x.form_key, x]));
  const applicantId = byKey.application.applicant_id;
  assert.ok(applicantId);
  for (const key of ["topic_form", "resource_form", "onboarding_form"]) {
    assert.equal(byKey[key].applicant_id, applicantId, `${key} filed on the same applicant`);
    assert.equal(byKey[key].program_year, "2026-27");
    assert.equal(new Date(byKey[key].submitted_at).toISOString(), AT, "dated by the form's own timestamp");
  }
  assert.deepEqual(byKey.topic_form.answers.comfort, { academic: "Very Comfortable", grief: "Not Comfortable" });
  assert.deepEqual(byKey.resource_form.answers.experience, {
    academic: "Accessed — I have personally used or interacted with one or more of these resources.",
    housing: "Familiar — I know what one or more of these resources offer and how a student could access it.",
  });
  const onb = byKey.onboarding_form.answers;
  assert.equal(onb.majors, "Psychology, Certificate in Public Policy");
  assert.equal(onb.tshirt, "M");
  assert.equal(onb.wiscard, "123456");
  assert.equal(onb.win, true);
  assert.equal(onb.rrr, undefined, "an upload question gets no answer: the cell holds a link, not the file");
  assert.ok(Object.entries(onb).some(([k, v]) => k.startsWith("workbook:") && v.includes("fictional-rrr")), "the upload's link is kept under its own heading");
  // The evidence SPILL keeps still holds none of the answers.
  const ev = (await sql(`SELECT detail FROM readiness_events WHERE kind = 'topic_form' AND email = $1`, [APPLICANT]))[0];
  assert.deepEqual(Object.keys(ev.detail), ["topics"]);
  // And the applicant's page shows all three beside the application.
  const d = await api("applicants.detail", { id: applicantId }, { cookie: await sessionFor(MEMBERSHIP) });
  for (const key of ["application", "topic_form", "resource_form", "onboarding_form"]) {
    assert.ok(d.responses.some((x) => x.form_key === key), `${key} shows on the applicant's page`);
  }
});

test("the same rows sent again file nothing twice", async () => {
  await freshDatabase(); await seed(); await setSettingRaw("applications.review", "auto");
  await send([applicationEvent(), topicEvent(), resourceEvent(), onboardingEvent()]);
  const r = await send([topicEvent(), resourceEvent(), onboardingEvent()]);
  assert.equal(r.responses, 0);
  assert.equal((await responsesFor(APPLICANT)).length, 4, "the application and one response per form");
});

test("a row for an address SPILL does not know waits, and is filed once the application arrives", async () => {
  await freshDatabase(); await seed(); await setSettingRaw("applications.review", "auto");
  const LATER = "fictional.later@wisc.edu";
  const first = await send([topicEvent(LATER)]);
  assert.equal(first.responses, 0, "no applicant and no person: the response waits as evidence");
  assert.equal((await responsesFor(LATER)).length, 0);
  const second = await send([applicationEvent(LATER), topicEvent(LATER)]);
  assert.equal(second.responses, 1);
  const rows = await responsesFor(LATER);
  assert.equal(rows.find((x) => x.form_key === "topic_form").applicant_id, rows.find((x) => x.form_key === "application").applicant_id);
});

test("a supporter's form is filed on their person", async () => {
  await freshDatabase(); await seed();
  const r = await send([topicEvent(SUPPORTER)]);
  assert.equal(r.responses, 1);
  /* The topic form only: the fixtures also seed a filed Resource Experience response for this
   * supporter (the matching gate reads it, 17 November 2026), so the supporter's responses do
   * not start empty — the sync must add exactly the one topic form, and file nothing twice. */
  const rows = (await responsesFor(SUPPORTER)).filter((x) => x.form_key === "topic_form");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].form_key, "topic_form");
  assert.equal(rows[0].person_id, await personId(SUPPORTER));
  assert.deepEqual(rows[0].answers.comfort, { academic: "Very Comfortable", grief: "Not Comfortable" });
});
