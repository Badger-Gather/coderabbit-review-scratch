/* LEADERSHIP APPLICATIONS — THE OPENINGS PASS (the owner's direction, 22 November 2026).
 *
 * Interest may be recorded while a position's applications are closed: it is a place in
 * line, not an application (actions/advancement.mjs › advancement.interest). When the
 * position opens, the people waiting are prompted two ways:
 *
 *   TODAY — nothing to build here: the Today producer (domain/work.mjs ›
 *   myAdvancementItems) computes from state, so the moment a position stands open, a
 *   person with live interest and no started application has the "Start Your …" item.
 *
 *   EMAIL — this pass. Once per opening it queues mail kind advancement_open to every
 *   person whose interest stands and who has no open application for the position.
 *   An opening is a closed→open turn, or a new cycle / new window arriving while the
 *   position stands open; leadership_opening_notices (migration 070) is the pass's
 *   memory of the opening it last announced, and the queue's dedupe key — position,
 *   opening and person — refuses a second copy however the pass is run.
 *
 * The pass runs on the scheduler's cadence with the other tasks that queue mail
 * (worker.mjs › TASKS) — deliberately not in the five-minute intranet sync, which
 * queues no mail. */

import { audit } from "../audit.mjs";
import { enqueue } from "../mail/queue.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { firstName } from "./assignments.mjs";
import {
  LEADERSHIP_POSITIONS, OPEN_STATUSES, lifecycle, windowOpen, currentTemplate,
} from "./advancement.mjs";

/* What makes this opening itself: the cycle it belongs to and, for a dated window,
 * the days it runs. Two openings with the same key are the same opening. */
function openingKey(lc, cycle) {
  const w = lc.window || { mode: "rolling" };
  return w.mode === "window"
    ? `window:${w.opens || ""}:${w.closes || ""}:${cycle}`
    : `rolling:${cycle}`;
}

async function remember(db, position, key, wasOpen, serial, noticed) {
  await db.query(
    `INSERT INTO leadership_opening_notices (position, opening_key, was_open, serial, noticed_at)
     VALUES ($1, $2, $3, $4, ${noticed ? "NOW()" : "NULL"})
     ON CONFLICT (position) DO UPDATE SET opening_key = EXCLUDED.opening_key,
       was_open = EXCLUDED.was_open, serial = EXCLUDED.serial
       ${noticed ? ", noticed_at = NOW()" : ""}`,
    [position, key, wasOpen, serial]);
}

/* One pass over both positions: announce the openings that have happened since the
 * last pass, and remember the closed ones so their reopening announces again.
 * Returns what the pass did, for the worker's health line. */
export async function notifyAdvancementOpenings(db, { now = new Date() } = {}) {
  const out = { openings: 0, notified: 0 };
  for (const position of LEADERSHIP_POSITIONS) {
    const lc = await lifecycle(db, position);
    const { def } = await currentTemplate(db, position);
    const key = openingKey(lc, def.cycle || "");
    const open = windowOpen(lc, now);
    const { rows: [state] } = await db.query(
      `SELECT opening_key, was_open, serial FROM leadership_opening_notices WHERE position = $1`, [position]);
    const serial = state ? Number(state.serial) : 0;
    if (!open) {
      if (!state || state.was_open) await remember(db, position, key, false, serial, false);
      continue;
    }
    if (state && state.was_open && state.opening_key === key) continue;
    /* This opening's own number: a reopening after a close announces again, so the
     * dedupe key carries the serial — the same opening re-run sends nothing twice,
     * the next opening is a new key. */
    const openingId = `${key}#${serial + 1}`;

    /* An opening. The audience: interest standing, and no application standing —
     * a withdrawn application is finished, so a later cycle's opening reaches
     * that person again; a draft or a sent one means they have already started. */
    const { rows: waiting } = await db.query(
      `SELECT li.person_id, p.name, p.preferred_name
         FROM leadership_interest li JOIN people p ON p.id = li.person_id
        WHERE li.position = $1 AND li.ended_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM leadership_applications la
                           WHERE la.person_id = li.person_id AND la.position = $1
                             AND la.status = ANY($2))
        ORDER BY li.expressed_at`, [position, OPEN_STATUSES]);
    const origin = await siteOrigin(db);
    for (const person of waiting) {
      await enqueue(db, {
        kind: "advancement_open",
        dedupeKey: `advancement_open:${position}:${openingId}:${person.person_id}`,
        recipient: { kind: "person", ref: person.person_id },
        vars: {
          first_name: firstName(person),
          position_title: def.title,
          portal_link: `${origin}/portal/#/advancement/apply/${position}`,
        },
      });
      out.notified += 1;
    }
    await remember(db, position, key, true, serial + 1, true);
    await audit(db, { action: "advancement.openings_notified", targetType: "position", targetId: position,
      details: { position, opening: openingId, notified: waiting.length } });
    out.openings += 1;
  }
  return out;
}
