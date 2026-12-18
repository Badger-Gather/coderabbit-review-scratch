/* The console's audit log (multi-campus Phase 5, W1; control decision 2: every
 * action under the admin's own name). Every sign-in, every view of an instance
 * record, and every act lands here, under the acting admin's name. The log is
 * append-only: this module exposes record and read, and nothing anywhere
 * updates or deletes a row. Details carry facts and hashes — never a secret,
 * never case content (the console holds none). */

export async function audit(db, { adminName, action, target = null, details = {} }) {
  await db.query(
    `INSERT INTO console_audit (admin_name, action, target, details) VALUES ($1, $2, $3, $4)`,
    [String(adminName || "unknown").slice(0, 200), String(action).slice(0, 120), target ? String(target).slice(0, 200) : null, JSON.stringify(details || {})]);
}

export async function listAudit(db, { limit = 100 } = {}) {
  const n = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const r = await db.query(`SELECT id, admin_name, action, target, details, at FROM console_audit ORDER BY id DESC LIMIT $1`, [n]);
  return { entries: r.rows };
}
