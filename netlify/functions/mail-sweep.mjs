/* The stranded-mail sweep (lib/mail/stranded-sweep.mjs): the one timed exception to the
 * no-timers rule, granted by Nicholas on 13 December 2026 for stranded mail only. Every
 * thirty minutes it reads the mail wake's batch note in Blobs; a quiet run — no batch,
 * or a batch still inside its wait — touches no database and fires no wake. Only mail
 * whose oldest due message has waited past thirty minutes fires the normal wake, which
 * drains it. The tick is recorded in the Caller Log under the sweep's own caller ID,
 * like every service caller; the database handle is created only on the stranded path,
 * for the drain to open the send pace's window with. In maintenance the sweep stands
 * down, as the other doors do. */

import { config as spillConfig } from "../lib/config.mjs";
import { recordCaller } from "../lib/caller-log.mjs";
import { getAdapter } from "../lib/db.mjs";
import { runStrandedMailSweep, SWEEP_CALLER_ID } from "../lib/mail/stranded-sweep.mjs";

export default async () => {
  await recordCaller({ action: "mail.sweep.tick", callerId: SWEEP_CALLER_ID, token: "", userAgent: "" });
  if (spillConfig().maintenance) return new Response("maintenance", { status: 200 });
  const result = await runStrandedMailSweep({ makeDb: () => getAdapter() });
  return new Response(JSON.stringify({ ok: true, ...result }), { headers: { "content-type": "application/json" } });
};

export const config = { schedule: "*/30 * * * *" };
