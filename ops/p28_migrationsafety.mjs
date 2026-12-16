/* Migration safety — a publish may only ADD database structure.
 *
 * The rule (owner ruling, 28 November 2026, item 5 of the GitHub practices review;
 * the full text is in docs/DECISIONS.md at the same date): a publish adds tables,
 * columns and indexes and removes nothing. A removal or a rename waits at least one
 * release — the code stops using the old shape first and ships, and a later publish
 * removes it — so every publish can be undone by redeploying the code before it,
 * against the schema it leaves behind. An applied migration is never edited.
 *
 * This check carries the dangerous-operations list from Instacart's
 * strong_migrations, ported to this repository's migration.sql files:
 *
 *   drop-table            DROP TABLE
 *   drop-column           DROP COLUMN
 *   rename-table          ALTER TABLE ... RENAME TO
 *   rename-column         RENAME COLUMN
 *   set-not-null          ALTER COLUMN ... SET NOT NULL on an existing column
 *   index-not-concurrent  CREATE INDEX or DROP INDEX without CONCURRENTLY
 *   backfill-with-alter   UPDATE of a table in the same migration that adds a
 *                         column to it (the backfill runs inside the altering
 *                         transaction and holds its locks for the whole fill)
 *
 * A dangerous operation is allowed only when the migration itself waives it, one
 * line per operation, in a comment:
 *
 *   -- migration-safety: waive drop-column — <why this is safe, and the release
 *      in which the code stopped using the column>
 *
 * The waiver is the record that the wait-a-release rule was kept; the gate cannot
 * count releases, so it demands the sentence instead.
 *
 * THE BASELINE. Every migration that existed when the rule was adopted
 * (28 November 2026) is named below and is not scanned: those migrations are
 * applied, and applied migrations are never edited, so the rule can only bind
 * migrations added after adoption. Editing a baseline migration to add a
 * dangerous operation would evade this check; it is already forbidden by the
 * never-edit rule, and it would show in the diff.
 *
 * 074_hiring_note_order joined the baseline on 29 November 2026, after it was
 * applied: it shipped in that day's publish-safety publish, before this check
 * reached main, and the assembly publish's build then proved the never-edit
 * rule the hard way — the platform rejected the file for carrying nine
 * comment lines the fix pass had added to it, and the build failed. Its
 * waiver therefore stands here instead of in the file, in the words the file
 * briefly carried: waive backfill-with-alter — seq is a new column, and the
 * UPDATE numbers the rows that already exist once, in the order readers see
 * today (created_at, then id), so no note moves on any screen, and the fill
 * could not have run in an earlier release because the column it fills is
 * created by this same migration; waive set-not-null — the fill numbers
 * every existing row and the column takes its default from the sequence
 * before SET NOT NULL runs, in this same migration, so no row can be left
 * without a value when the constraint lands; waive index-not-concurrent —
 * the index is new, on the hiring notes table, a small admin table, nothing
 * is dropped, and the create runs once at publish.
 *
 * The scan reads SQL with line comments stripped, so a waiver line or a note
 * mentioning DROP TABLE does not trip it; a dangerous operation spelled inside a
 * string literal would, and is waived the same way.
 *
 * REPORT-ONLY (owner ruling, 28 November 2026, 23:50): checks report, they
 * never block. This check names every dangerous operation it finds in its
 * output and always exits 0, so the run continues; nothing here stops a
 * landing or a publish. The finding is fixed because it was reported, not
 * because a gate held the work.
 *
 * CALIBRATED 28 November 2026: green on the tree at adoption; a throwaway
 * 074_planted migration carrying a DROP COLUMN was reported by name, and the
 * same file with the waiver line reported nothing.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const MIGRATIONS = path.join(ROOT, "netlify", "database", "migrations");

const BASELINE = new Set([
  "001_init", "002_store", "003_edits", "004_ack", "005_alias", "006_signin_geo",
  "007_signin_retention", "008_acceptance", "009_notice_versions", "010_person_area",
  "011_events", "012_reset_expiry", "013_alias_acceptance", "014_usage", "015_usage_detail",
  "016_goals", "017_goal_removed", "018_newsletters", "019_people_quiz", "020_recognition",
  "021_quiz_rounds", "022_compass", "023_shape_checks", "024_goal_icon", "025_reports",
  "026_outbox", "027_spill_integration", "028_spill_supporter_labels", "029_spill_suspension",
  "030_email_opens", "031_volunteer", "032_public_site", "033_resource_suggestions",
  "034_account_invites", "035_application_forms", "036_google_signin",
  "037_website_resource_reports", "038_wall_of_support_notes", "039_form_answer_owner",
  "040_signin_activity", "042_hiring_cycles", "043_hiring_lifecycle", "044_spill_own_forms",
  "045_report_alerts", "046_acceptance_origin_ref", "047_hiring_default_owner",
  "048_reminder_mail", "049_kb_freshness", "050_project_dashboard", "051_mail_hold",
  "052_passkeys", "053_native_passkeys", "054_session_auth_at", "055_event_end_cancel",
  "056_passkey_records", "057_policy_index", "058_web_admin_tier", "059_why_recording_removed",
  "060_problem_reports", "061_policy_sync_two_way", "062_policy_freshness",
  "063_policy_sync_doc_master", "064_public_notify", "065_form_sync",
  "066_policy_dedupe_numbering", "067_event_roster_mail", "068_hiring_missed_reminder",
  "069_onboarding_form", "070_hiring_cycle_versions", "071_hiring_notes_volunteer_import",
  "072_newsletter_staff_list", "073_session_auth_method", "074_hiring_note_order",
]);

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

function dangerousOps(sqlRaw) {
  const waived = new Set();
  for (const m of sqlRaw.matchAll(/--\s*migration-safety:\s*waive\s+([a-z][a-z-]*)/gi)) waived.add(m[1].toLowerCase());
  const sql = sqlRaw.replace(/--[^\n]*/g, "");
  const found = [];
  const add = (op, label, detail = "") => { if (!waived.has(op)) found.push({ op, label, detail }); };
  if (/\bDROP\s+TABLE\b/i.test(sql)) add("drop-table", "removes a table (DROP TABLE)");
  if (/\bDROP\s+COLUMN\b/i.test(sql)) add("drop-column", "removes a column (DROP COLUMN)");
  if (/\bALTER\s+TABLE\b[^;]*?\bRENAME\s+TO\b/i.test(sql)) add("rename-table", "renames a table (RENAME TO)");
  if (/\bRENAME\s+COLUMN\b/i.test(sql)) add("rename-column", "renames a column (RENAME COLUMN)");
  if (/\bSET\s+NOT\s+NULL\b/i.test(sql)) add("set-not-null", "sets NOT NULL on an existing column");
  for (const m of sql.matchAll(/\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?/gi)) {
    if (!m[1]) add("index-not-concurrent", "creates an index without CONCURRENTLY");
  }
  for (const m of sql.matchAll(/\bDROP\s+INDEX\s+(CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?/gi)) {
    if (!m[1]) add("index-not-concurrent", "drops an index without CONCURRENTLY");
  }
  const altered = new Set();
  for (const m of sql.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?["`]?(\w+)["`]?\s+ADD\s+COLUMN/gi)) altered.add(m[1].toLowerCase());
  const filled = new Set();
  for (const m of sql.matchAll(/\bUPDATE\s+["`]?(\w+)["`]?\b/gi)) if (altered.has(m[1].toLowerCase())) filled.add(m[1].toLowerCase());
  for (const t of filled) add("backfill-with-alter", `fills ${t} with UPDATE in the same migration that adds a column to it`);
  return found;
}

const dirs = fs.readdirSync(MIGRATIONS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

console.log(`\nMigration safety — ${dirs.length} migrations, ${BASELINE.size} at the adoption baseline\n${"=".repeat(62)}\n`);

check("the adoption baseline names only migrations that exist",
  [...BASELINE].every((d) => dirs.includes(d)),
  [...BASELINE].filter((d) => !dirs.includes(d)).join(", "));

const fresh = dirs.filter((d) => !BASELINE.has(d));
if (!fresh.length) {
  check("no migration has been added since adoption — nothing new to scan", true);
}
for (const d of fresh) {
  const file = path.join(MIGRATIONS, d, "migration.sql");
  const sql = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const ops = dangerousOps(sql);
  check(`${d}: no dangerous operation without a waiver in the migration itself`,
    ops.length === 0,
    ops.map((o) => `${o.label} — waive it in the migration (-- migration-safety: waive ${o.op} — <reason>) or split it across releases`).join("; "));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
/* Report-only: the exit code stays 0 whatever was found (ruling, 28 November
 * 2026, 23:50). The FAIL lines above are the report; the run continues. */
