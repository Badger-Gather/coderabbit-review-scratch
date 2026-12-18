/* The campus seed step (multi-campus Phase 1, W2): the few starting values that differ per campus,
 * written once into a fresh database from the campus config (site/shared/campus.generated.mjs).
 *
 * The numbered migrations are one history for every campus and cannot hold a campus's own values,
 * so ops/migrate.mjs runs this after them. Every write is ON CONFLICT DO NOTHING (or, for the
 * deadline policy, touches only the untouched seed row): a value an operator has changed is never
 * overwritten, and on UW–Madison's database each value here equals what is already there, so the
 * step changes nothing. It is not a migration and alters no existing data.
 */

import { CAMPUS } from "../../site/shared/campus.generated.mjs";

/* The note migration 002 seeds deadline policy v1 with; a row still carrying it is the untouched
 * seed, whose time zone is the campus's own. A policy anyone has re-saved has a new version row
 * and is never touched here. */
const SEED_POLICY_NOTE = "Owner decision, 2026-10-07";

/* Migration 002's seeded sender: UW–Madison's own. A fresh database carries it before this step
 * runs, so the insert below never fires for another campus; the seeded value is replaced, but
 * only while it is still exactly this seed — a sender the campus has set itself is untouched. */
const SEED_SENDER = { address: "spill@badgersupports.org", name: "Badger SPILL", plus_addressing: false };

export async function seedCampusSettings(db) {
  const applied = [];
  const sender = { address: CAMPUS.mail.defaultSenderAddress, name: CAMPUS.mail.defaultSenderName, plus_addressing: false };
  const r1 = await db.query(
    `INSERT INTO settings (key, value) VALUES ('mail.sender', $1) ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify(sender)]);
  if (r1.rowCount) applied.push("mail.sender");
  else if (JSON.stringify(sender) !== JSON.stringify(SEED_SENDER)) {
    const cur = await db.query(`SELECT value FROM settings WHERE key = 'mail.sender'`);
    const rawValue = cur.rows[0]?.value;
    let current = null;
    try { current = typeof rawValue === "string" ? JSON.parse(rawValue) : rawValue; } catch { current = null; }
    if (current && current.address === SEED_SENDER.address && current.name === SEED_SENDER.name) {
      const r = await db.query(`UPDATE settings SET value = $1 WHERE key = 'mail.sender'`, [JSON.stringify(sender)]);
      if (r.rowCount) applied.push("mail.sender (seed replaced)");
    }
  }
  /* The seeded program year starts at midnight on 1 July in America/Chicago (migration 002).
   * While the current year's start is still exactly that instant, it is this campus's own
   * 1 July midnight instead; a year anyone has rolled or moved is untouched. */
  if (CAMPUS.timeZone !== "America/Chicago") {
    const { zonedInstant } = await import("../../site/shared/time.mjs");
    const start = zonedInstant("2026-07-01", "00:00", CAMPUS.timeZone);
    if (start) {
      const r = await db.query(
        `UPDATE program_years SET starts_at = $1 WHERE is_current AND label = '2026-27' AND starts_at = $2`,
        [start.toISOString(), new Date(Date.UTC(2026, 6, 1, 5, 0, 0)).toISOString()]);
      if (r.rowCount) applied.push("program_years start");
    }
  }
  const r2 = await db.query(
    `INSERT INTO settings (key, value) VALUES ('applications.email_domains', $1) ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify([...CAMPUS.applications.domains])]);
  if (r2.rowCount) applied.push("applications.email_domains");
  /* A campus whose leadership defaults are not included starts with none of UW's leadership
   * addresses: each seeded URL is cleared only while it still holds migration 002's exact seed
   * value, so a value the campus has set itself is never touched. */
  if (!CAMPUS.leadership.defaultsIncluded) {
    const SEED_URLS = {
      "leadership.soc_form_url": "https://cm.maxient.com/reportingform.php?UnivofWisconsinMadison=&layout_id=2",
      "leadership.soc_guidance_url": "https://osas.wisc.edu/report-an-issue/student-of-concern-guidance/",
      "leadership.uhs_consult_url": "https://www.uhs.wisc.edu/prevention/suicide-prevention/",
      "leadership.urgent_help_url": "https://www.uhs.wisc.edu/call-for-help/",
    };
    for (const [key, seedUrl] of Object.entries(SEED_URLS)) {
      const r = await db.query(`UPDATE settings SET value = $1 WHERE key = $2 AND value = $3`,
        [JSON.stringify(""), key, JSON.stringify(seedUrl)]);
      if (r.rowCount) applied.push(`${key} cleared`);
    }
  }
  const r3 = await db.query(
    `UPDATE deadline_policies SET time_zone = $1 WHERE version = 1 AND note = $2 AND time_zone <> $1`,
    [CAMPUS.timeZone, SEED_POLICY_NOTE]);
  if (r3.rowCount) applied.push("deadline_policies v1 time_zone");
  return { campus: CAMPUS.campus.id, applied };
}
