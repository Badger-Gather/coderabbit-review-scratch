/* Integration health bookkeeping: last success, last attempt, last error per component. The
 * operations screen reads this table; nothing here stores secrets or personal data. */

import { beatOf, withBeat } from "./quiet.mjs";

export async function markAttempt(db, component) {
  await db.query(`INSERT INTO integration_status (component, last_attempt_at) VALUES ($1, NOW())
                  ON CONFLICT (component) DO UPDATE SET last_attempt_at = NOW()`, [component]);
}

export async function markSuccess(db, component, { cursor, details } = {}) {
  await db.query(
    `INSERT INTO integration_status (component, last_success_at, last_attempt_at, cursor, details)
     VALUES ($1, NOW(), NOW(), $2, COALESCE($3::jsonb, '{}'::jsonb))
     ON CONFLICT (component) DO UPDATE SET last_success_at = NOW(), last_attempt_at = NOW(),
       cursor = COALESCE($2, integration_status.cursor),
       details = COALESCE($3::jsonb, integration_status.details)`,
    [component, cursor ?? null, details ? JSON.stringify(details) : null]);
}

export async function markFailure(db, component, err) {
  const msg = String((err && (err.code ? `${err.code}: ` : "") + (err.message || err)) || "error").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[address]").slice(0, 300);
  await db.query(
    `INSERT INTO integration_status (component, last_attempt_at, last_error_at, last_error)
     VALUES ($1, NOW(), NOW(), $2)
     ON CONFLICT (component) DO UPDATE SET last_attempt_at = NOW(), last_error_at = NOW(), last_error = $2`,
    [component, msg]);
}

/* With any newer check-in answered without the database laid over it (lib/quiet.mjs). */
export async function statusOf(db, component) {
  const r = await db.query(`SELECT * FROM integration_status WHERE component = $1`, [component]);
  return withBeat(r.rows[0] || null, component, await beatOf(component));
}
