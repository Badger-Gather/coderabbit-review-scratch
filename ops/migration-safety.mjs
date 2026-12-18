/* Migration safety — a publish may only ADD database structure.
 *
 * The rule (owner ruling, 28 November 2026, item 5 of the GitHub practices review;
 * the full text is in docs/DECISIONS.md at the same date): a publish adds tables,
 * columns and indexes and removes nothing. A removal or a rename waits at least one
 * release — the code stops using the old shape first and ships, and a later publish
 * removes it — so every publish can be undone by redeploying the code before it,
 * against the schema it leaves behind. An applied migration is never edited.
 *
 * This module carries the dangerous-operations list from Instacart's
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
 * RECORDED WAIVERS (owner ruling, 4 December 2026). A migration that has already
 * applied cannot carry the waiver line — applied migrations are never edited — so
 * a waiver granted after the fact is recorded in docs/DECISIONS.md instead, in the
 * dated entry "Migration waivers", as one machine-readable line per operation:
 *
 *   WAIVED <migration> <operation>          (portal database)
 *   WAIVED console/<migration> <operation>  (console database)
 *
 * This scan reads those lines. A finding a recorded waiver covers is reported as
 * WAIVED, naming the DECISIONS.md entry as its reference; a finding with no waiver
 * either way is reported as an open problem. A recorded waiver that matches
 * nothing the scan finds is itself reported, so the record and the tree cannot
 * quietly disagree. The 4 December 2026 entry waives five migrations that had
 * already landed without the waiver line: 078, 079, 088 and 090 in the portal
 * database, and console 009.
 *
 * THE BASELINE. Every migration that existed when the rule was adopted
 * (28 November 2026) is named below and is not scanned: those migrations are
 * applied, and applied migrations are never edited, so the rule can only bind
 * migrations added after adoption. Editing a baseline migration to add a
 * dangerous operation would evade this check; it is already forbidden by the
 * never-edit rule, and it would show in the diff. The console database carries
 * its own baseline on the same terms — console migrations 001–008, which predate
 * the rule — and console 009 is scanned because it removes a column and is the
 * migration the 4 December 2026 ruling names.
 *
 * The scan reads SQL with line comments stripped, so a waiver line or a note
 * mentioning DROP TABLE does not trip it; a dangerous operation spelled inside a
 * string literal would, and is waived the same way.
 *
 * REPORT-ONLY (owner ruling, 28 November 2026, 23:50): checks report, they
 * never block. Run directly (node ops/migration-safety.mjs) it prints its
 * findings and exits 0; the check gate imports migrationSafetyProblems() and
 * reports them the same way. Nothing here stops a landing or a publish.
 *
 * CALIBRATED 28 November 2026: no findings on the tree at adoption; a throwaway
 * planted migration carrying a DROP COLUMN was named, and the same file with
 * the waiver line reported nothing.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const BASELINE = new Set(["001_core", "002_seed", "003_legacy_import", "004_restore_purges", "005_intake_break", "006_master_testing_feedback", "007_applications_forms", "008_master_password_connect_drive", "009_portal_today", "010_two_coordinators_permissions", "011_permission_refusals", "012_six_roles", "013_admin_connect_link", "014_alumni", "015_junk", "016_admin_label", "017_ai_policy", "018_signins_bans_edits", "019_test_accounts", "020_held_mail_missed_training", "021_alerts", "022_suspend_timing", "023_profile_photos", "024_reminder_gap", "025_photos_reminders_again", "026_email_opens", "027_text_made_permanent", "028_bug_reports", "029_photo_uploads", "030_photo_links", "031_case_questions", "032_text_fixes", "033_google_signin", "034_away_dates", "035_recruitment", "036_connect_entry", "037_recruitment_choices", "038_policy_revisions", "039_view_as", "040_ai_policy_check", "041_email_oneoffs", "042_explore_page", "043_safety_exit", "044_safety_exit_google", "045_aging_alert_settings", "046_confidentiality_agreement", "047_sequential_display_ids", "048_supporter_pauses", "049_expired_status", "050_topic_map_checked_by_default", "052_instance_setup", "053_central_channel", "054_managing_director_admin", "055_advancement_foundation", "056_failed_offers_not_history", "057_advancement_onboarding", "058_form_file_checked", "059_offer_auto_resend", "060_drop_connect_method", "061_standalone_identity", "062_local_resources", "063_local_training", "064_central_disable", "065_platform_admins", "066_available_by_default", "067_check_constraint_lists", "068_quiet_days_seed", "069_aging_alert_seeds", "070_advancement_openings", "071_staff_session_idle", "072_bulk_send_fresh_proof", "073_backup_sessions", "074_welcome_dismissed", "075_outbound_and_audit_indexes", "076_feedback_test_markers", "077_settings_wizards"]);

const CONSOLE_BASELINE = new Set(["001_console_core", "002_registry", "003_shares", "004_disable", "005_releases", "006_backups", "007_onboarding", "008_console_text"]);

/* The DECISIONS.md entry the recorded waivers live in; findings covered by one
 * name it as their reference. */
const WAIVER_REF = "docs/DECISIONS.md (2026-12-04, Migration waivers)";

export function dangerousOps(sqlRaw) {
  const waived = new Set();
  for (const m of sqlRaw.matchAll(/--\s*migration-safety:\s*waive\s+([a-z][a-z-]*)/gi)) waived.add(m[1].toLowerCase());
  const sql = sqlRaw.replace(/--[^\n]*/g, "");
  const found = [];
  const add = (op, label) => { if (!waived.has(op)) found.push({ op, label }); };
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

/* The recorded waivers in docs/DECISIONS.md, as a set of "<migration>|<operation>"
 * keys (console migrations keyed "console/<migration>"), plus the keys in the
 * order the record gives them, for the stale-waiver cross-check. */
export function recordedWaivers(root = ROOT) {
  const file = path.join(root, "docs", "DECISIONS.md");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const keys = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*WAIVED\s+(\S+)\s+([a-z][a-z-]*)\s*$/);
    if (m) keys.push(`${m[1]}|${m[2].toLowerCase()}`);
  }
  return { set: new Set(keys), keys };
}

function scanTree(root, rel, baseline, keyPrefix) {
  const dir = path.join(root, ...rel);
  const dirs = fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const recordProblems = [];
  const findings = [];
  for (const d of baseline) {
    if (!dirs.includes(d)) recordProblems.push(`the baseline names ${d}, which is not in ${rel.join("/")}`);
  }
  for (const d of dirs) {
    if (baseline.has(d)) continue;
    const file = path.join(dir, d, "migration.sql");
    const sql = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    for (const o of dangerousOps(sql)) {
      findings.push({ dir: d, key: `${keyPrefix}${d}`, op: o.op, label: o.label });
    }
  }
  return { findings, recordProblems };
}

/* Every dangerous operation the scan finds, each marked waived (a recorded
 * waiver in docs/DECISIONS.md covers it) or open, plus any place where the
 * record and the tree disagree: a baseline naming a missing migration, or a
 * recorded waiver the scan finds nothing for. */
export function migrationSafetyFindings(root = ROOT) {
  const waivers = recordedWaivers(root);
  const portal = scanTree(root, ["netlify", "database", "migrations"], BASELINE, "");
  const cons = scanTree(root, ["console", "migrations"], CONSOLE_BASELINE, "console/");
  const findings = [...portal.findings, ...cons.findings].map((f) => ({
    ...f,
    waived: waivers.set.has(`${f.key}|${f.op}`),
  }));
  const recordProblems = [...portal.recordProblems, ...cons.recordProblems];
  const matched = new Set(findings.map((f) => `${f.key}|${f.op}`));
  for (const k of waivers.keys) {
    if (!matched.has(k)) {
      const [dir, op] = k.split("|");
      recordProblems.push(`${WAIVER_REF} waives ${dir} (${op}), but the scan finds no such operation — the record and the tree disagree`);
    }
  }
  return { findings, recordProblems };
}

export function migrationSafetyProblems(root = ROOT) {
  const { findings, recordProblems } = migrationSafetyFindings(root);
  const problems = findings.map((f) => f.waived
    ? `${f.key}: ${f.label} — WAIVED under the owner ruling recorded in ${WAIVER_REF}`
    : `${f.key}: ${f.label} — waive it in the migration (-- migration-safety: waive ${f.op} — <reason>), record a waiver in docs/DECISIONS.md if the migration has already applied, or split it across releases`);
  return [...problems, ...recordProblems];
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const { findings, recordProblems } = migrationSafetyFindings();
  for (const f of findings) {
    const scope = f.key.startsWith("console/") ? "console" : "migrations";
    console.log(f.waived
      ? `REPORT [${scope}] ${f.key}: ${f.label} — WAIVED under ${WAIVER_REF}`
      : `REPORT [${scope}] ${f.key}: ${f.label} — OPEN PROBLEM, no waiver recorded`);
  }
  for (const p of recordProblems) console.log(`REPORT [migrations] ${p}`);
  const waived = findings.filter((f) => f.waived).length;
  const open = findings.length - waived;
  console.log(`migration safety: ${findings.length} finding(s) reported — ${waived} waived (under ${WAIVER_REF}), ${open} open problem(s), ${recordProblems.length} record problem(s); the run continues`);
  /* Report-only: exit 0 whatever was found (ruling, 28 November 2026, 23:50). */
}
