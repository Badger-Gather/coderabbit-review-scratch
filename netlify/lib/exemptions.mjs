/* netlify/lib/exemptions.mjs — TRAINING EXEMPTIONS, the record.
 *
 * Nicholas's direction, 8 December 2026: "Exempt this year training requirements —
 * have this option to be in Settings." One row per person per programme year excuses
 * that person from every training requirement the site tracks for the year: all
 * assigned training requirements (netlify/actions/training.mjs's resolveFor stamps
 * `exempt` on each row it resolves) and RRR (netlify/actions/rrr.mjs's myRrr and the
 * joining read consult the same row through its year label).
 *
 * AN EXEMPTION IS NEVER A COMPLETION. Nothing here writes a completion record, and
 * resolveFor's `done` keeps reading the completion records exactly as before — an
 * exempt person's rows carry done:false and exempt:true, so every screen and export
 * can show the third state distinctly: not done, not missing.
 *
 * The row carries both of the site's year keys — the numeric academic year the
 * training world resolves by, and the onboarding form's year label the RRR world
 * resolves by — written together at set time, so each world reads by its own key.
 * Who set it and when are on the row; there is no reason field (he bans reason
 * prompts), and the change log records the act through the action's `_log`.
 */
import { sql } from "./db.mjs";

/* One person's row for one academic year (the training world's key), or null. */
export async function exemptionForYear(username, acadYearNum) {
  const rows = await sql`SELECT username, acad_year, year_label, set_by, created_at
                           FROM training_exemptions
                          WHERE username = ${username} AND acad_year = ${acadYearNum}`;
  return rows[0] || null;
}

/* One person's row under one year label (the RRR world's key), or null. */
export async function exemptionForLabel(username, label) {
  const rows = await sql`SELECT username, acad_year, year_label, set_by, created_at
                           FROM training_exemptions
                          WHERE username = ${username} AND year_label = ${label}`;
  return rows[0] || null;
}

/* The roster-loop read: username -> row for one academic year, fetched once the way
   planContext() batches the completion bag, so a matrix over the whole roster costs
   one query rather than one per person. */
export async function exemptionsByYear(acadYearNum) {
  const rows = await sql`SELECT username, acad_year, year_label, set_by, created_at
                           FROM training_exemptions WHERE acad_year = ${acadYearNum}`;
  return new Map(rows.map((r) => [r.username, r]));
}

/* The set of usernames exempt under one year label — the joining read's batch form. */
export async function exemptionUsernamesForLabel(label) {
  const rows = await sql`SELECT username FROM training_exemptions WHERE year_label = ${label}`;
  return new Set(rows.map((r) => r.username));
}

/* Set (or refresh) a person's exemption for a year. Both year keys are written from
   the same call, so they always name the same programme year. */
export async function setExemption(username, acadYearNum, yearLabel, setBy) {
  await sql`INSERT INTO training_exemptions(username, acad_year, year_label, set_by)
            VALUES (${username}, ${acadYearNum}, ${yearLabel}, ${setBy})
            ON CONFLICT (username, acad_year)
            DO UPDATE SET year_label = EXCLUDED.year_label, set_by = EXCLUDED.set_by, created_at = NOW()`;
  return exemptionForYear(username, acadYearNum);
}

/* Remove a person's exemption for a year. Nothing else is touched: any completions
   they hold stay exactly as recorded, and what they still owe reads outstanding
   again from the next read. */
export async function clearExemption(username, acadYearNum) {
  await sql`DELETE FROM training_exemptions WHERE username = ${username} AND acad_year = ${acadYearNum}`;
}
