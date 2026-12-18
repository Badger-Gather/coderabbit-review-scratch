/* The sync with the intranet (lib/domain/worker.mjs › hourlySync): accounts in and each person's status and SSID
 * out, resources and training sessions once an hour (worker.mjs › fresh), with nobody pressing "Sync now". It runs
 * every half hour from 09:00 to 21:00 Madison, and after the first run of the day only once someone has used the
 * portal since the last one (lib/quiet.mjs › syncGate; the owner, 20 October 2026: "every 30 minutes, 9am-9pm" and
 * "only happen when there is someone signed into the portal"), so the database can sleep the rest of the time. It
 * queues no mail, so it needs no scheduler: while SPILL_SCHEDULER_ENABLED is on, the five-minute worker does all
 * of this and more, and this one stands aside. It does nothing until the intranet connection is
 * configured, in maintenance, or with SPILL_HOURLY_SYNC=off. */

import { config as spillConfig } from "../lib/config.mjs";
import { hourlySync } from "../lib/domain/worker.mjs";
import { markActivity, syncGate, syncRan } from "../lib/quiet.mjs";
import { recordCaller } from "../lib/caller-log.mjs";
import { guardDbEpisode } from "../lib/db-awake-guard.mjs";

export default async () => {
  await recordCaller({ action: "sync.tick", callerId: "netlify-sync", token: "", userAgent: "" });
  const c = spillConfig();
  if (!c.hourlySync || c.maintenance) return new Response("hourly sync off", { status: 200 });
  if (c.schedulerEnabled) return new Response("the scheduler syncs", { status: 200 });
  const gate = await syncGate();
  if (!gate.run) return new Response(gate.why, { status: 200 });
  /* The database-awake guard (lib/db-awake-guard.mjs): a tick the gate let
   * through is about to run database work, so its episode is counted here,
   * Blobs only, before any statement. Over budget, the tick answers quiet and
   * the refusal is recorded in the Caller Log. */
  const guard = await guardDbEpisode("netlify-sync");
  if (!guard.allowed) {
    await recordCaller({ action: "db-awake-guard.refused", callerId: "netlify-sync", token: "", userAgent: "" });
    return new Response("db-awake guard: episode budget reached", { status: 200 });
  }
  try {
    const results = await hourlySync();
    await syncRan(gate.at);
    return new Response(JSON.stringify({ ok: true, results }), { headers: { "content-type": "application/json" } });
  } finally {
    await markActivity("connect sync");
  }
};

export const config = { schedule: "*/30 * * * *" };
