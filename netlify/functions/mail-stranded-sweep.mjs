/* The stranded-mail sweep (netlify/lib/mailsweep.mjs): the one timed exception to
 * the no-timers rule, granted by Nicholas on 13 December 2026 for stranded mail
 * only. Every thirty minutes it reads the mail wake's batch note in the quiet
 * store; a quiet run — no batch, or a batch still inside its wait — runs no
 * database statement and fires no wake. Only mail whose oldest due message has
 * waited past thirty minutes fires the normal wake, which drains it. The tick
 * is recorded in the Caller Log under the sweep's own caller ID, like every
 * service caller. The schedule lives here, in the function's own config — the
 * deploy config (netlify.toml) names no scheduled function, as the credit
 * log's checks require. */

import { classify, recordCaller } from "../lib/callerlog.mjs";
import { runStrandedMailSweep, SWEEP_CALLER_ID } from "../lib/mailsweep.mjs";

export default async () => {
  const cls = classify(SWEEP_CALLER_ID, "", SWEEP_CALLER_ID);
  await recordCaller({
    action: SWEEP_CALLER_ID, bucket: "", callerId: SWEEP_CALLER_ID, fingerprint: "",
    userAgent: "", badId: false, known: cls.known, who: cls.who, everyMin: cls.everyMin,
  });
  const result = await runStrandedMailSweep();
  return new Response(JSON.stringify({ ok: true, ...result }), { headers: { "content-type": "application/json" } });
};

export const config = { schedule: "*/30 * * * *" };
