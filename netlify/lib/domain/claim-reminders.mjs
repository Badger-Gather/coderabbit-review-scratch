/* THE MORNING REMINDER OF WHAT YOU'RE WORKING ON — the owner, 10 October 2026: "they should get a reminder email if
 * there are things waiting on them that they have claimed."
 *
 * Once a morning (from `mail.morning_hour` in Madison, 9:00 unless changed: lib/morning.mjs), everyone working on a SPILL, a leadership review or a task they took on
 * Today, where the next step is theirs and nothing has happened on it for QUIET_HOURS, gets one email that lists
 * them, with a reminder to select Unclaim or Assign once they're done. Nothing waiting: no email.
 *
 * What "waiting on them" means is Today's own reading (work.mjs): an item that is theirs and needs action, never
 * one waiting on supporters or the system. The list names SPILLs and reviews by reference and says what's next in
 * Today's published words; it never carries SPILL text or anyone's name, so tasks about a person (an application,
 * an activation) are counted, not named. A message that waited (Sending paused) is dropped at send time if none of
 * what it lists is still waiting on that person. */

import { enqueue, hooks } from "../mail/queue.mjs";
import { loadPrincipal } from "../people.mjs";
import { head, effectiveSite } from "../content.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { fill } from "../../../site/shared/markup.mjs";
import { workFor } from "./work.mjs";
import { HOLDABLE } from "./claims.mjs";
import { morning } from "../morning.mjs";

export const QUIET_HOURS = 12;
const HOUR = 3600000;

/* What a person is holding that waits on them now (Today's items: claimed, theirs, needing action). */
export async function waitingOn(db, principal, { now = Date.now(), quietHours = QUIET_HOURS } = {}) {
  return (await workFor(db, principal, { now }))
    .filter((it) => it.claim && it.mine && it.state === "action" && (!it.at || now - new Date(it.at).getTime() >= quietHours * HOUR));
}

/* People holding anything: a SPILL someone can work on, an open review, a task taken on Today. */
async function holders(db) {
  return (await db.query(
    `SELECT current_coordinator AS id FROM cases WHERE current_coordinator IS NOT NULL AND status = ANY($1)
     UNION SELECT assigned_reviewer FROM leadership_reviews WHERE assigned_reviewer IS NOT NULL AND closed_at IS NULL
     UNION SELECT person_id FROM work_claims`, [HOLDABLE])).rows.map((r) => r.id);
}

/* The email's list, one line each: "SPILL-0009: Choose Student Supporters". */
function listLines(items, copy) {
  const label = (it) => {
    const labels = Object.fromEntries(Object.entries(it.labels || {}).map(([k, key]) => [k, copy[key] || ""]));
    return fill(copy[`portal.work.${it.kind}`] || "", { ...(it.vars || {}), ...labels }).trim();
  };
  const named = items.filter((it) => it.claim !== "task" && it.ref);
  const tasks = items.length - named.length;
  const lines = named.map((it) => `- **${it.ref}**: ${label(it)}`);
  if (tasks) lines.push(`- ${fill(copy["coord.claimReminder.tasks"] || "", { count: String(tasks) })}`);
  return lines.join("\n");
}

export async function claimReminders(db, now = new Date()) {
  const { day, at, due } = await morning(db, now);
  if (!due) return { skipped: `before ${at}` };
  const ids = await holders(db);
  if (!ids.length) return { sent: 0 };
  const copy = effectiveSite((await head(db, "site")).data);
  const origin = await siteOrigin(db);
  let sent = 0;
  for (const id of ids) {
    const principal = await loadPrincipal(db, id);
    if (!principal || !principal.has("portal.access")) continue;
    const items = await waitingOn(db, principal, { now: now.getTime() });
    if (!items.length) continue;
    const r = await enqueue(db, {
      kind: "claim_reminder", dedupeKey: `claim_reminder:${id}:${day}`, recipient: { kind: "person", ref: id },
      isTest: items.every((it) => it.test === true),
      vars: { first_name: String(principal.name || "").split(/\s+/)[0], claimed_count: String(items.length), claimed_list: listLines(items, copy),
        portal_link: `${origin}/portal/#/` },
      data: { keys: items.map((it) => it.key) },
    });
    if (r.created) sent++;
  }
  return { sent };
}

hooks.preSend.claim_reminder = async (db, msg) => {
  const keys = (msg.render_spec && msg.render_spec.data && msg.render_spec.data.keys) || [];
  const principal = await loadPrincipal(db, msg.recipient_ref);
  if (!principal) return { suppress: "person missing" };
  const still = new Set((await waitingOn(db, principal, { quietHours: 0 })).map((it) => it.key));
  return keys.some((k) => still.has(k)) ? null : { suppress: "nothing listed is still waiting on them" };
};
