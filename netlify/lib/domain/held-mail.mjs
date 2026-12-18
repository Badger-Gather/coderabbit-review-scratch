/* HELD MAIL — the owner, 11 October 2026: "if the portal wants you to send out a batch reminder but you just want
 * to keep things moving along and not send the emails until you reviewed them, there should be an option to send it
 * to the mail queue to be held, where you can unheld them, there should be a status marker noting that the mail was
 * held, and then the coordinators should get an email reminder if there is mail in the mail queue being held."
 *
 * Membership's actions that email (Invite, attendance, a changed session, reminders, the imported applicants' and the
 * active supporters' transition emails) can be asked to hold what they queue (lib/router.mjs › holdMail, mail/queue.mjs › holdWatch). Held mail
 * waits in the Held view — a fold of the Mail Queue for Operations, and the page at #/held for everyone else (the
 * combine, 3 December 2026; #/held is still where the morning email below links) — until someone looks at it and
 * releases it, or discards it. Releasing keeps each email's time (a reminder for next week still waits for next week)
 * and every pre-send check still runs.
 *
 * Who sees what: Operations (ops.queue) sees every held email. Membership (applicants.manage or membership.year)
 * sees held mail to applicants and Student Supporters' requirement reminders and transition emails, whoever held it, so one coordinator
 * can release what another held. Anyone sees what they held themselves.
 *
 * Each morning (from `mail.morning_hour` in Madison, 9:00 unless changed: lib/morning.mjs) everyone who held mail that is still waiting, and every Membership
 * Coordinator while any of Membership's is, gets one email saying how much is waiting and of which kinds. Mail held
 * in the last few hours waits for the next morning. Never a name, an address or what the email says. */

import { enqueue, hooks, releaseHeld, discardHeld } from "../mail/queue.mjs";
import { renderRows, recipientName } from "../mail/preview.mjs";
import { holdsRoleSql } from "../roles.mjs";
import { loadPrincipal } from "../people.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { head, effectiveSite } from "../content.mjs";
import { SpillError } from "../errors.mjs";
import { morning } from "../morning.mjs";

export const HELD_QUIET_HOURS = 4;
export const MEMBERSHIP_SCOPE = "(m.recipient_kind = 'applicant' OR m.kind IN ('requirements_reminder', 'supporter_transition'))";
const VIEW_MAX = 25;

/* The held mail this person may see and release, as a SQL condition on m. */
export function heldScope(principal) {
  if (principal.has("ops.queue")) return { where: "TRUE", params: [] };
  if (principal.has("applicants.manage") || principal.has("membership.year")) return { where: `(${MEMBERSHIP_SCOPE} OR m.held_by = $1)`, params: [principal.personId] };
  return { where: "m.held_by = $1", params: [principal.personId] };
}

export async function heldList(db, principal) {
  const { where, params } = heldScope(principal);
  const rows = (await db.query(
    `SELECT m.id, m.display_id, m.kind, m.recipient_kind, m.recipient_ref, m.created_at, m.not_before, m.held_at, m.is_test, m.held_by,
            COALESCE(NULLIF(hp.preferred_name, ''), hp.name, '') AS held_by_name
       FROM outbound_messages m LEFT JOIN people hp ON hp.id = m.held_by
      WHERE m.status = 'held' AND (${where}) ORDER BY m.held_at DESC NULLS LAST, m.created_at DESC LIMIT 500`, params)).rows;
  const out = [];
  for (const m of rows) {
    out.push({ id: m.id, displayId: m.display_id || "", kind: m.kind, recipientKind: m.recipient_kind, to: await recipientName(db, m), heldAt: m.held_at, createdAt: m.created_at,
      notBefore: m.not_before, isTest: m.is_test, heldBy: m.held_by_name, mine: m.held_by === principal.personId,
      applicantId: m.recipient_kind === "applicant" ? m.recipient_ref : null, personId: m.recipient_kind === "person" ? m.recipient_ref : null });
  }
  return { messages: out };
}

/* Held emails drawn as they will arrive (private links as placeholders), for looking at before releasing. */
export async function heldView(db, principal, ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).map(String))].slice(0, VIEW_MAX);
  if (!list.length) throw new SpillError("request.invalid", "which emails?", { status: 400 });
  const { where, params } = heldScope(principal);
  const rows = (await db.query(
    `SELECT m.* FROM outbound_messages m WHERE m.status = 'held' AND (${where}) AND m.id = ANY($${params.length + 1}::text[]) ORDER BY m.held_at DESC`,
    [...params, list])).rows;
  return { previews: await renderRows(db, rows, { keepId: true }), total: rows.length };
}

/* `ids`: these, or every held email the person may release (or discard) when `all` is true. */
export async function release(db, principal, { ids = null, all = false } = {}) {
  if (!all && !(Array.isArray(ids) && ids.length)) throw new SpillError("request.invalid", "which emails?", { status: 400 });
  return releaseHeld(db, principal.personId, { ...heldScope(principal), ids: all ? null : ids });
}

export async function discard(db, principal, { ids = null, all = false } = {}) {
  if (!all && !(Array.isArray(ids) && ids.length)) throw new SpillError("request.invalid", "which emails?", { status: 400 });
  return discardHeld(db, principal.personId, { ...heldScope(principal), ...(all ? { all: true } : { ids }) });
}

/* ---------- the morning reminder ---------- */

/* Held mail one person is reminded of: what they may release that was held at least HELD_QUIET_HOURS ago. */
async function waitingFor(db, principal, now) {
  const { where, params } = heldScope(principal);
  return (await db.query(
    `SELECT m.id, m.kind, m.is_test FROM outbound_messages m
      WHERE m.status = 'held' AND (${where}) AND COALESCE(m.held_at, m.created_at) <= $${params.length + 1}::timestamptz`,
    [...params, new Date(now.getTime() - HELD_QUIET_HOURS * 3600000)])).rows;
}

/* "- 3 × Forms Reminder", one line per kind, in the portal's own names for them (Content › coord.kind.*). */
function listLines(rows, copy) {
  const by = {};
  for (const r of rows) by[r.kind] = (by[r.kind] || 0) + 1;
  return Object.entries(by).sort((a, b) => b[1] - a[1])
    .map(([kind, n]) => `- ${n} × ${copy[`coord.kind.${kind}`] || kind.replace(/_/g, " ")}`).join("\n");
}

export async function heldMailReminders(db, now = new Date()) {
  const { day, at, due } = await morning(db, now);
  if (!due) return { skipped: `before ${at}` };
  const any = (await db.query(`SELECT 1 FROM outbound_messages WHERE status = 'held' LIMIT 1`)).rows.length;
  if (!any) return { sent: 0 };
  const ids = (await db.query(
    `SELECT DISTINCT held_by AS id FROM outbound_messages WHERE status = 'held' AND held_by IS NOT NULL
     UNION SELECT id FROM people WHERE account_kind = 'intranet' AND intranet_active AND NOT removed_from_spill
        AND ${holdsRoleSql("intranet_roles", "membership_coordinator")}`)).rows.map((r) => r.id);
  const copy = effectiveSite((await head(db, "site")).data);
  const origin = await siteOrigin(db);
  let sent = 0;
  for (const id of ids) {
    const principal = await loadPrincipal(db, id);
    if (!principal || !principal.has("portal.access")) continue;
    const rows = await waitingFor(db, principal, now);
    if (!rows.length) continue;
    const r = await enqueue(db, {
      kind: "held_mail_reminder", dedupeKey: `held_mail_reminder:${id}:${day}`, recipient: { kind: "person", ref: id },
      isTest: rows.every((x) => x.is_test),
      vars: { first_name: String(principal.name || "").split(/\s+/)[0], held_count: String(rows.length), held_list: listLines(rows, copy),
        portal_link: `${origin}/portal/#/held` },
      data: { ids: rows.map((x) => x.id) },
    });
    if (r.created) sent++;
  }
  return { sent };
}

/* A reminder that waited (Sending paused) stands down once nothing it counted is still held. */
hooks.preSend.held_mail_reminder = async (db, msg) => {
  const ids = (msg.render_spec && msg.render_spec.data && msg.render_spec.data.ids) || [];
  if (!ids.length) return { suppress: "nothing held" };
  const still = (await db.query(`SELECT 1 FROM outbound_messages WHERE status = 'held' AND id = ANY($1::text[]) LIMIT 1`, [ids])).rows.length;
  return still ? null : { suppress: "no longer held" };
};
