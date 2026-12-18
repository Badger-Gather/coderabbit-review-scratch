/* Development Mode switch-off cleanup (audit stage 04 F5, stage 08 H3): deleting test
 * cases takes their check-ins (087) and strikes (090) with them instead of failing on
 * the foreign keys, and clearing the fictional world leaves no test concern (086) and
 * no form redo request (091) asked of a fictional person behind — while a real
 * person's own records stand untouched. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, sql, personId } from "./helpers.mjs";

let db;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

const count = async (text, params) => (await sql(text, params))[0].n;

test("deleteTestCases removes a test case's check-ins and strikes with it", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const testing = await import("../netlify/lib/testing.mjs");
  const supporter = await personId("alex.moreno@example.org");
  const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test)
                        VALUES ('SPILL-9101', '2026-27', 'closed', NOW(), 'fixture', TRUE) RETURNING id`))[0];
  const a = (await sql(`INSERT INTO assignments (assignment_id, case_id, person_id, ssid, slot, type, status, offer_sent_at, reply_token)
                        VALUES ('SPILL-9101-1', $1, $2, '#9101', 1, 'Initial', 'accepted', NOW(), 'tok-cleanup-1') RETURNING id`,
    [c.id, supporter]))[0];
  await sql(`INSERT INTO case_checkins (case_id, supporter_id) VALUES ($1, $2)`, [c.id, supporter]);
  await sql(`INSERT INTO supporter_strikes (person_id, case_id, assignment_id, program_year) VALUES ($1, $2, $3, '2026-27')`,
    [supporter, c.id, a.id]);
  // Before the fix this threw PostgreSQL 23503 and left every row standing.
  await tx((t) => testing.deleteTestCases(t, [c.id]));
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM cases WHERE id = $1`, [c.id]), 0);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM assignments WHERE id = $1`, [a.id]), 0);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM case_checkins WHERE case_id = $1`, [c.id]), 0);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM supporter_strikes WHERE case_id = $1`, [c.id]), 0);
});

test("clearFictional leaves no test concern and no fictional person's redo request", async () => {
  const { tx } = await import("../netlify/lib/db.mjs");
  const testing = await import("../netlify/lib/testing.mjs");
  const fixture = await personId("alex.moreno@example.org");
  await sql(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [fixture]);
  const real = (await sql(
    `INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                         removed_from_spill, profile_version, connect_active, account_kind, suspended_at, synced_at)
     VALUES ($1, $2, $3, $4, $4, '', TRUE, $5, FALSE, '', TRUE, 'intranet', NULL, NOW()) RETURNING id`,
    ["cleanup-real", "cleanup.real@example.org", [], "Cleanup Real", ["SPILL Student Supporter"]]))[0].id;
  const batch = crypto.randomUUID();
  await sql(`INSERT INTO concerns (about, description, anonymous, is_test) VALUES ('practice', 'a fictional concern', TRUE, TRUE)`);
  await sql(`INSERT INTO concerns (about, description, anonymous, is_test) VALUES ('practice', 'a real concern', TRUE, FALSE)`);
  await sql(`INSERT INTO form_redo_requests (person_id, form_key, requested_by, batch_id) VALUES ($1, 'topic_form', $2, $3)`, [fixture, real, batch]);
  await sql(`INSERT INTO form_redo_requests (person_id, form_key, requested_by, batch_id) VALUES ($1, 'topic_form', $2, $3)`, [real, fixture, batch]);
  await tx((t) => testing.clearFictional(t));
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM concerns WHERE description = 'a fictional concern'`), 0);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM concerns WHERE description = 'a real concern'`), 1);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM form_redo_requests WHERE person_id = $1`, [fixture]), 0);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM form_redo_requests WHERE person_id = $1`, [real]), 1);
});
