/* Display-ID allocation. One UPDATE … RETURNING inside the caller's transaction, so concurrent
 * intakes can never be given the same SPILL ID, and an ID that already exists (for example from a
 * migrated record) is skipped rather than reused. */

import { renderSequence, randomCode } from "./crypto.mjs";

export async function nextId(db, name, existsSql) {
  for (let guard = 0; guard < 1000; guard++) {
    const r = await db.query(
      `UPDATE id_sequences SET next_value = next_value + 1, updated_at = NOW() WHERE name = $1 RETURNING format, next_value - 1 AS value`, [name]);
    if (!r.rows.length) throw new Error(`id sequence ${name} missing`);
    const id = renderSequence(r.rows[0].format, Number(r.rows[0].value));
    if (!existsSql) return id;
    const clash = await db.query(existsSql, [id]);
    if (!clash.rows.length) return id;
  }
  throw new Error(`id sequence ${name} exhausted`);
}

export const newSpillId = (db) => nextId(db, "spill", `SELECT 1 FROM cases WHERE spill_id = $1`);
/* Test SPILLs draw from their own sequence (SPILL-TEST-0001…), apart from the real one: a test case
 * must never carry a number that reads as a real submission, and seeding test data must not burn
 * real numbers (owner ruling, 8 December 2026; the sequence is created by migration 099). Same
 * clash guard, same cases table — the two sequences simply never share a counter. */
export const newTestSpillId = (db) => nextId(db, "spill_test", `SELECT 1 FROM cases WHERE spill_id = $1`);
export const newPracticeId = (db) => nextId(db, "practice", `SELECT 1 FROM practice_attempts WHERE practice_id = $1`);
export const newSsid = (db) => nextId(db, "ssid", `SELECT 1 FROM supporters WHERE ssid = $1`);

/* The sequential numbers people see and cite — AP-0001… for an applicant, OM-0001… for an
 * email — allocated by nextId like the SPILL IDs, beside the random IDs, which stay the stored
 * keys: an email's random ID is printed on the email itself, and an applicant's random ref is
 * the workbook's and Connect's reference for them. */
export const newApplicantDisplayId = (db) => nextId(db, "applicant", `SELECT 1 FROM applicants WHERE display_id = $1`);
export const newOutboundDisplayId = (db) => nextId(db, "outbound", `SELECT 1 FROM outbound_messages WHERE display_id = $1`);

export const newOutboundId = () => `OM-${randomCode(10)}`;
export const newReplyToken = () => randomCode(12).toLowerCase();

/* Legacy-compatible assignment IDs: "<SPILL ID>-<slot>" for initial offers, and
 * "<SPILL ID>-R1" / "-A1" / "-M1" for replacements, alternates and manual overrides. */
export async function newAssignmentId(db, spillId, type, slot) {
  if (type === "Initial") {
    const id = `${spillId}-${slot}`;
    const clash = await db.query(`SELECT 1 FROM assignments WHERE assignment_id = $1`, [id]);
    if (!clash.rows.length) return id;
  }
  const code = type === "Alternate" ? "A" : type === "Manual Override" ? "M" : "R";
  for (let n = 1; n < 1000; n++) {
    const id = `${spillId}-${code}${n}`;
    const clash = await db.query(`SELECT 1 FROM assignments WHERE assignment_id = $1`, [id]);
    if (!clash.rows.length) return id;
  }
  throw new Error("assignment id space exhausted");
}
