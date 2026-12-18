/* THE NOTIFICATION CENTRE — what each person has been told about the work on their Today list.
 *
 * reconcile() compares the person's work items (work.mjs) with what they were last told:
 *   - new work they can act on                  → a new unread update
 *   - the same issue changed (a new step, more responses, past a deadline, handed to them)
 *                                               → the same row, updates + 1, unread again: updates group
 *   - the work was done, or someone else took it → resolved (Today and the count of open work change too)
 * A change the person made themselves (the last event on the SPILL is theirs) is recorded without
 * marking it unread. Reading and dismissing never change the work: only doing it does.
 *
 * No email is sent from here; the reminders the worker already sends are the email side. */

const KEEP_RESOLVED_DAYS = 14;
const QUIET_IF_OLDER_MS = 24 * 3600 * 1000;

const parts = (sig) => { const [kind, state, owner, overdue, count] = String(sig || "").split("|"); return { kind, state, owner, overdue: overdue === "1", count: Number(count || 0) }; };

function reasonFor(before, after, me) {
  const a = parts(before), b = parts(after);
  if (a.kind !== b.kind) return "step";
  if (a.owner !== b.owner) return b.owner === me ? "handoff" : b.owner ? "taken" : "released";
  if (!a.overdue && b.overdue) return "overdue";
  if (b.count > a.count) return "more";
  return "changed";
}

/* items: workFor(...) for this person. Returns nothing; the rows are read back by list()/summary(). */
export async function reconcile(db, personId, items, { now = Date.now() } = {}) {
  const rows = (await db.query(`SELECT * FROM portal_notifications WHERE person_id = $1`, [personId])).rows;
  const byKey = new Map(rows.map((r) => [r.task_key, r]));
  const first = !(await db.query(`SELECT 1 FROM portal_notify_state WHERE person_id = $1`, [personId])).rows.length;
  if (first) await db.query(`INSERT INTO portal_notify_state (person_id) VALUES ($1) ON CONFLICT (person_id) DO NOTHING`, [personId]);
  const actionable = items.filter((it) => it.state === "action");
  const live = new Set(actionable.map((it) => it.key));
  for (const it of actionable) {
    const row = byKey.get(it.key);
    const count = Number(it.vars && it.vars.count) || 0;
    const quiet = it.actor === personId || (first && it.at && now - new Date(it.at).getTime() > QUIET_IF_OLDER_MS);
    if (!row) {
      await db.query(
        `INSERT INTO portal_notifications (person_id, task_key, kind, sig, ref, count, href, reason, read_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'new', CASE WHEN $8 THEN NOW() END) ON CONFLICT (person_id, task_key) DO NOTHING`,
        [personId, it.key, it.kind, it.sig, it.ref || "", count, it.href || "", quiet]);
    } else if (row.resolved_at || row.sig !== it.sig) {
      const reason = row.resolved_at ? "reopened" : reasonFor(row.sig, it.sig, personId);
      await db.query(
        `UPDATE portal_notifications SET kind = $3, sig = $4, ref = $5, count = $6, href = $7, reason = $8, updates = updates + 1, updated_at = NOW(),
                resolved_at = NULL, dismissed_at = NULL, read_at = CASE WHEN $9 THEN COALESCE(read_at, NOW()) END
          WHERE person_id = $1 AND task_key = $2`,
        [personId, it.key, it.kind, it.sig, it.ref || "", count, it.href || "", reason, quiet]);
    }
  }
  const byItem = new Map(items.map((it) => [it.key, it]));
  for (const row of rows) {
    if (row.resolved_at || live.has(row.task_key)) continue;
    // Gone from the person's actionable work: done, or someone else has it now (that is news).
    const still = byItem.get(row.task_key);
    const taken = !!(still && still.owner && still.owner.id !== personId && still.state !== "done");
    await db.query(
      `UPDATE portal_notifications SET resolved_at = NOW(), updated_at = NOW(), reason = $3,
              read_at = CASE WHEN $4 THEN NULL ELSE COALESCE(read_at, NOW()) END, dismissed_at = CASE WHEN $4 THEN NULL ELSE dismissed_at END
        WHERE person_id = $1 AND task_key = $2`,
      [personId, row.task_key, taken ? "taken" : "done", taken]);
  }
  await db.query(`DELETE FROM portal_notifications WHERE person_id = $1 AND resolved_at < NOW() - make_interval(days => $2)`, [personId, KEEP_RESOLVED_DAYS]);
}

export async function unreadCount(db, personId) {
  return (await db.query(`SELECT COUNT(*)::int AS n FROM portal_notifications WHERE person_id = $1 AND read_at IS NULL AND dismissed_at IS NULL`, [personId])).rows[0].n;
}

/* The person's updates, newest first. Each carries its issue's current item (if the person can still see
 * one) so the title, owner and deadline are today's, not a stored copy. */
export async function list(db, personId, items, { limit = 40 } = {}) {
  const rows = (await db.query(
    `SELECT id, task_key, kind, ref, count, href, reason, updates, created_at, updated_at, read_at, resolved_at FROM portal_notifications
      WHERE person_id = $1 AND dismissed_at IS NULL ORDER BY (read_at IS NULL) DESC, updated_at DESC LIMIT $2`, [personId, limit])).rows;
  const byKey = new Map(items.map((it) => [it.key, it]));
  return rows.map((r) => {
    const it = byKey.get(r.task_key);
    return { id: String(r.id), key: r.task_key, kind: it && it.state !== "done" ? it.kind : r.kind, ref: r.ref, href: (it && it.href) || r.href || null,
      reason: r.reason, updates: r.updates, unread: !r.read_at, resolved: !!r.resolved_at, at: r.updated_at,
      item: it ? { state: it.state, vars: it.vars, labels: it.labels, owner: it.owner, mine: it.mine, due: it.due, overdue: it.overdue, blocker: it.blocker, urgent: it.urgent, test: !!it.test }
        : { state: "done", vars: { count: r.count }, labels: {}, owner: null, test: false } };
  });
}

export async function markRead(db, personId, { ids = null, key = null } = {}) {
  if (key) {
    await db.query(`UPDATE portal_notifications SET read_at = COALESCE(read_at, NOW()) WHERE person_id = $1 AND task_key = $2`, [personId, String(key)]);
    return;
  }
  if (Array.isArray(ids)) {
    const clean = ids.map(String).filter((x) => /^\d{1,18}$/.test(x)).slice(0, 200);
    if (clean.length) await db.query(`UPDATE portal_notifications SET read_at = COALESCE(read_at, NOW()) WHERE person_id = $1 AND id = ANY($2::bigint[])`, [personId, clean]);
    return;
  }
  await db.query(`UPDATE portal_notifications SET read_at = COALESCE(read_at, NOW()) WHERE person_id = $1 AND read_at IS NULL`, [personId]);
}

export async function dismiss(db, personId, id) {
  if (!/^\d{1,18}$/.test(String(id || ""))) return;
  await db.query(`UPDATE portal_notifications SET dismissed_at = NOW(), read_at = COALESCE(read_at, NOW()) WHERE person_id = $1 AND id = $2`, [personId, String(id)]);
}
