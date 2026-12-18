/* The batched workbook-row builders (buildRows) must answer exactly what the per-record
 * builder (buildRow) answers — the sync's output is unchanged, only its cost — and the batch
 * must cost a handful of queries where the per-record reads cost several per record. */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, sql } from "./helpers.mjs";
import { buildRow, buildRows } from "../netlify/lib/domain/reports.mjs";

let dbh;
before(async () => {
  const db = await freshDatabase();
  dbh = db.adapter;
  await loadApp();
  await seed();
});
after(async () => { await closeAdmin(); });

const KEY_QUERIES = {
  case_report: `SELECT id FROM cases`,
  assignment_report: `SELECT id FROM assignments`,
  supporter_report: `SELECT id FROM people`,
  practice_report: `SELECT id FROM practice_attempts`,
  membership_report: `SELECT id FROM people`,
  inbound_report: `SELECT id FROM inbound_messages`,
  applicant_report: `SELECT id FROM applicants`,
  form_application: `SELECT id FROM form_responses WHERE form_key = 'application'`,
  form_resource_form: `SELECT id FROM form_responses WHERE form_key = 'resource_form'`,
  form_topic_form: `SELECT id FROM form_responses WHERE form_key = 'topic_form'`,
};
/* Supporter and membership rows stamp "Updated At" with the moment they were built. */
const NOW_STAMPED = new Set(["supporter_report", "membership_report"]);
const norm = (topic, row) => (row && NOW_STAMPED.has(topic) ? { ...row, "Updated At": "<build-time>" } : row);

for (const [topic, q] of Object.entries(KEY_QUERIES)) {
  test(`buildRows answers what buildRow answers (${topic})`, async () => {
    const ids = (await sql(q)).map((r) => r.id);
    ids.push(crypto.randomUUID());   // a key that is not there answers null, in both
    const batch = await buildRows(dbh, topic, ids);
    for (const id of ids) {
      assert.deepEqual(norm(topic, batch.get(id)), norm(topic, await buildRow(dbh, topic, id)), `${topic} ${id}`);
    }
  });
}

test("the supporter batch costs a handful of queries, not several per person", async () => {
  const ids = (await sql(`SELECT id FROM people`)).map((r) => r.id);
  let count = 0;
  const counting = { query: async (...a) => { count++; return dbh.query(...a); } };
  await buildRows(counting, "supporter_report", ids);
  const batched = count;
  count = 0;
  for (const id of ids) await buildRow(counting, "supporter_report", id);
  assert.ok(batched <= 20, `batched supporter build took ${batched} queries`);
  assert.ok(count >= batched * 4, `per-record build took ${count} queries, batch ${batched} — the batch is not paying off`);
});
