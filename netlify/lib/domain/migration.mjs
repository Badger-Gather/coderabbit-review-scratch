/* ONE-TIME MIGRATION FROM THE v12 WORKBOOKS — supporters and ID sequences only.
 *
 * What moves: each permanent SSID with its supporter, the current program year's status,
 * availability and response count (so the fairness ranking does not reset), and the SPILL/SSID
 * counters (so no legacy ID is ever reused). What does not move: legacy case records and any
 * SPILLer address — they stay in the workbooks as history, and the cut-over happens when no legacy
 * SPILL is open (docs/MIGRATION-AND-RECOVERY.md).
 *
 * Every call can run as a dry run, never overwrites a decision SPILL already holds, and refuses a
 * supporter it cannot link to an intranet account (sync the account feed first).
 */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { personByEmail } from "../people.mjs";
import { currentYear } from "../settings.mjs";
import { syncTouch } from "../outbox.mjs";

const ANNUAL = { active: "Active", "renewal required": "Renewal Required", inactive: "Inactive", withdrawn: "Withdrawn", onboarding: "Onboarding" };

export async function importSupporters(db, rows, { dryRun = true, keyId = "" } = {}) {
  const year = await currentYear(db);
  const out = { dryRun, year: year.label, imported: 0, alreadyImported: 0, yearRowsAdded: 0, unmatched: [], conflicts: [], invalid: [] };
  const seenSsid = new Set();
  let maxSsid = 0;
  for (const r of (rows || []).slice(0, 2000)) {
    const ssid = String(r.ssid || "").trim();
    const email = String(r.email || "").trim().toLowerCase();
    if (!/^#\d{4,6}$/.test(ssid) || !/^[^\s@]+@[^\s@]+$/.test(email) || seenSsid.has(ssid)) { out.invalid.push({ ssid, reason: seenSsid.has(ssid) ? "duplicate SSID in the import" : "SSID or address malformed" }); continue; }
    seenSsid.add(ssid);
    maxSsid = Math.max(maxSsid, Number(ssid.slice(1)));
    const person = await personByEmail(db, email);
    if (!person) { out.unmatched.push({ ssid, email }); continue; }
    const mine = (await db.query(`SELECT * FROM supporters WHERE person_id = $1`, [person.id])).rows[0];
    const taken = (await db.query(`SELECT person_id FROM supporters WHERE ssid = $1`, [ssid])).rows[0];
    if ((mine && mine.ssid !== ssid) || (taken && taken.person_id !== person.id)) { out.conflicts.push({ ssid, email, reason: mine ? `person already holds ${mine.ssid}` : "SSID held by another person" }); continue; }
    const y = r.year || {};
    const annual = ANNUAL[String(y.annualStatus || "").trim().toLowerCase()] || "Inactive";
    const availability = /^available$/i.test(String(y.availability || "").trim()) ? "Available" : "Unavailable";
    const last = y.lastResponseAt ? new Date(y.lastResponseAt) : null;
    if (mine) out.alreadyImported++; else out.imported++;
    if (dryRun) continue;
    if (!mine) {
      const start = r.originalStartDate ? new Date(r.originalStartDate) : new Date();
      await db.query(
        `INSERT INTO supporters (person_id, ssid, activated_at, original_application_at, original_training_at, permanent_status, record_status, legacy_source)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'workbook-v12')`,
        [person.id, ssid, Number.isNaN(start.getTime()) ? new Date() : start, r.originalApplicationDate ? new Date(r.originalApplicationDate) : null,
         r.originalTrainingDate ? new Date(r.originalTrainingDate) : null, String(r.permanentStatus || "Current").slice(0, 40),
         /^inactive$/i.test(String(r.recordStatus || "")) ? "Inactive" : /^test$/i.test(String(r.recordStatus || "")) ? "Test" : "Active"]);
    }
    const ins = await db.query(
      `INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at, legacy_responses, legacy_last_response_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (person_id, program_year) DO NOTHING RETURNING person_id`,
      [person.id, year.label, /^new$/i.test(String(y.participation || "")) ? "New" : "Returning", annual, availability,
       annual === "Active" ? new Date() : null, Math.max(0, Number(y.responsesThisYear) || 0), last && !Number.isNaN(last.getTime()) ? last : null]);
    if (ins.rows.length) out.yearRowsAdded++;
    await syncTouch(db, "supporter_report", person.id);
    await syncTouch(db, "membership_report", person.id);
  }
  if (!dryRun && maxSsid) {
    await db.query(`UPDATE id_sequences SET next_value = GREATEST(next_value, $1), updated_at = NOW() WHERE name = 'ssid'`, [maxSsid + 1]);
  }
  await db.query(`INSERT INTO legacy_imports (kind, dry_run, summary, key_id) VALUES ('supporters', $1, $2, $3)`,
    [dryRun, JSON.stringify({ imported: out.imported, alreadyImported: out.alreadyImported, yearRowsAdded: out.yearRowsAdded, unmatched: out.unmatched.length, conflicts: out.conflicts.length, invalid: out.invalid.length }), keyId]);
  if (!dryRun) await audit(db, { actorKind: "service", action: "migration.supporters", details: { imported: out.imported, yearRowsAdded: out.yearRowsAdded, key: keyId } });
  return out;
}

/* Carry the legacy counters forward so no SPILL ID or SSID is ever reused. Only moves forward. */
export async function setSequences(db, { spillFormat, nextSpill, nextSsid, dryRun = true, keyId = "" }) {
  const cur = Object.fromEntries((await db.query(`SELECT name, format, next_value FROM id_sequences`)).rows.map((r) => [r.name, r]));
  const plan = [];
  if (spillFormat !== undefined) {
    if (!/\{0+\}/.test(String(spillFormat))) throw new SpillError("request.invalid", "SPILL ID format needs a zero placeholder such as {0000}");
    const cases = Number((await db.query(`SELECT COUNT(*)::int AS n FROM cases WHERE NOT is_test`)).rows[0].n);
    if (cases && spillFormat !== cur.spill.format) throw new SpillError("request.invalid", "the SPILL ID format cannot change after real SPILLs exist");
    plan.push({ name: "spill", field: "format", from: cur.spill.format, to: String(spillFormat) });
  }
  for (const [name, v] of [["spill", nextSpill], ["ssid", nextSsid]]) {
    if (v === undefined || v === null) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new SpillError("request.invalid", `${name} counter must be a positive whole number`);
    plan.push({ name, field: "next_value", from: Number(cur[name].next_value), to: Math.max(n, Number(cur[name].next_value)), unchanged: n <= Number(cur[name].next_value) });
  }
  if (!dryRun) {
    for (const p of plan) {
      if (p.field === "format") await db.query(`UPDATE id_sequences SET format = $2, updated_at = NOW() WHERE name = $1`, [p.name, p.to]);
      else await db.query(`UPDATE id_sequences SET next_value = GREATEST(next_value, $2), updated_at = NOW() WHERE name = $1`, [p.name, p.to]);
    }
    await audit(db, { actorKind: "service", action: "migration.sequences", details: { plan, key: keyId } });
  }
  await db.query(`INSERT INTO legacy_imports (kind, dry_run, summary, key_id) VALUES ('sequences', $1, $2, $3)`, [dryRun, JSON.stringify(plan), keyId]);
  return { dryRun, plan };
}
