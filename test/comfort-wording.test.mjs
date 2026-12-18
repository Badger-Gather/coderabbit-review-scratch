/* Comfort answers are read loosely on purpose: a workbook cell that says "very comfortable"
 * in any casing counts. But a cell whose wording matches none of the three comfort levels is
 * not an answer at all (the owner, 3 December 2026): it must file nothing, so the topic reads
 * as not answered — never as a real "Not Comfortable", which is what the ingest used to write
 * for anything it did not recognize. The two other readers of the same cells (the workbook
 * form filer and the form-answers upload) already worked this way. The event itself is still
 * kept whole, raw cell text included, so a stored answer can always be traced and re-applied.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, loadApp, seed, api, sessionFor, sql, personId, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";

let dbx;
before(async () => { dbx = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); });
after(async () => { await dbx.close(); });

const { tx } = await import("../netlify/lib/db.mjs");
const { ingestEvents, applyPersonEvents } = await import("../netlify/lib/domain/readiness.mjs");

const ingest = (email, topics, sid) => tx((db) => ingestEvents(db, [{
  sourceEventId: sid, kind: "topic_form", email,
  occurredAt: "2026-10-01T15:04:05.000Z", value: true, detail: { topics },
}], { source: "workbook" }));

const comfortRows = async (email) => {
  const pid = await personId(email);
  const rows = await sql(`SELECT topic_key, score, response FROM topic_comfort WHERE person_id = $1 ORDER BY topic_key`, [pid]);
  return Object.fromEntries(rows.map((r) => [r.topic_key, r]));
};

const year = async () => (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;

/* A form_responses row in exactly the shape the workbook import files (workbookFormResponses). */
async function importedResourceResponse(email) {
  const pid = await personId(email);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
             VALUES ($1,'resource_form',1,$2,NULL,$3,$4,$5,FALSE,$6)`,
    [`F-CW-${pid.slice(0, 8)}`, await year(), pid, email,
     JSON.stringify({ experience: { academic: "Accessed" } }), new Date(Date.now() - 86400000).toISOString()]);
}

const propose = async (caseId, personIds) => {
  const rc = await sessionFor(RC);
  const d = await caseDetail(caseId, rc);
  return api("coord.propose", { caseId, version: d.case.version, personIds, manual: true }, { cookie: rc });
};
async function clearedCase() {
  const c = await newCase();
  await screenAndClear(c.caseId);
  return c.caseId;
}

test("an unrecognized or blank workbook cell files no comfort row; a genuine answer files as before", async () => {
  const pid = await personId(CHARLIE);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [pid]);
  await sql(`DELETE FROM readiness_events WHERE person_id = $1 AND kind = 'topic_form'`, [pid]);

  const [r] = await ingest(CHARLIE, {
    "Academic Concerns": "Very Comfortable",
    "Grief and Loss": "Not Comfortable",
    "Loneliness and isolation": "Unsure",
    "Friendship": "Comfortable",
    "Family": "",
  }, "workbook:charlie:comfort-wording");
  assert.equal(r.status, "applied", JSON.stringify(r));

  const rows = await comfortRows(CHARLIE);
  assert.deepEqual(rows["academic-concerns"], { topic_key: "academic-concerns", score: 2, response: "Very Comfortable" });
  assert.deepEqual(rows["grief-and-loss"], { topic_key: "grief-and-loss", score: 0, response: "Not Comfortable" },
    "a genuine Not Comfortable still files, scoring 0");
  assert.equal(rows["loneliness-and-isolation"], undefined, "unrecognized wording files nothing");
  assert.equal(rows["friendship"], undefined, "a bare 'Comfortable' names no level and files nothing");
  assert.equal(rows["family"], undefined, "a blank cell files nothing");

  // The event is not dropped with the answer: the raw cell text is kept, so the record stays
  // identifiable and can be re-applied once wording like this is understood.
  const ev = (await sql(`SELECT detail FROM readiness_events WHERE source_event_id = $1`, ["workbook:charlie:comfort-wording"]))[0];
  assert.equal(ev.detail.topics["Loneliness and isolation"], "Unsure");
  assert.equal(ev.detail.topics["Friendship"], "Comfortable");

  // Re-applying the stored events (the repair path) changes nothing either way.
  await tx((db) => applyPersonEvents(db, pid));
  const after = await comfortRows(CHARLIE);
  assert.deepEqual(Object.keys(after).sort(), Object.keys(rows).sort());
  assert.equal(after["grief-and-loss"].response, "Not Comfortable");
});

test("a supporter whose only workbook answers are unrecognized counts as not having filed Coverage & Comfort", async () => {
  const pid = await personId(DANA);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [pid]);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [pid]);

  await ingest(DANA, { "Grief and Loss": "Unsure", "Academic Concerns": "Comfortable" }, "workbook:dana:comfort-wording");
  assert.deepEqual(await comfortRows(DANA), {}, "no comfort rows at all");

  await importedResourceResponse(DANA);
  const caseId = await clearedCase();
  const p = await propose(caseId, [pid]);
  assert.equal(p.ok, false, JSON.stringify(p));
  assert.deepEqual(p.ineligible.map((b) => [b.name, b.reason]), [["Dana", "forms_coverage"]],
    "matching's coverage gate sees no filed form, exactly as if nothing had arrived");

  const list = await api("myforms.list", {}, { cookie: await sessionFor(DANA) });
  assert.deepEqual(list.matching.missing, ["topic_form"], "the supporter's own prompt names the form as missing");
});

test("genuine answers, Not Comfortable included, still satisfy the coverage gate and match as before", async () => {
  const pid = await personId(EMERY);
  await sql(`DELETE FROM topic_comfort WHERE person_id = $1`, [pid]);
  await sql(`DELETE FROM form_responses WHERE person_id = $1`, [pid]);

  await ingest(EMERY, { "Adjusting to college": "Very Comfortable", "Loneliness and isolation": "Not Comfortable" },
    "workbook:emery:comfort-wording");
  const rows = await comfortRows(EMERY);
  assert.equal(rows["adjusting-to-college"].score, 2);
  assert.equal(rows["loneliness-and-isolation"].score, 0);
  assert.equal(rows["loneliness-and-isolation"].response, "Not Comfortable");

  await importedResourceResponse(EMERY);
  const list = await api("myforms.list", {}, { cookie: await sessionFor(EMERY) });
  assert.deepEqual(list.matching.missing, [], "nothing missing: the genuine answers are on file");

  const caseId = await clearedCase();
  const p = await propose(caseId, [pid]);
  assert.equal(p.ok, true, JSON.stringify(p), "proposed on the strength of the recognized answers, as before");
});
