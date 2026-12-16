/* sync-off.mjs — THE SYNCS ARE BACK ON. Restored 11 December 2026.
 *
 * Nicholas's standing direction (11:52 PST 11 Dec): restore the syncs "once we
 * verify that it dropped down to zero." Verified: the 2 p.m. PST billing hour
 * read 0 GB-hours with production idle two hours, after the timer-door quiet
 * fixes (sets 15-16) removed every cadence touch. All five entries below are
 * false again; each door's quiet handler answers a nothing-changed call at
 * zero statements (ops/suite_quiet.mjs), so a restored sync does not wake the
 * database on its timer. The off switch stays, whole, for the next time.
 *
 * History — THE SYNCS ARE OFF. 10 December 2026.
 *
 * His ruling, in his words (main chat, 10 December 2026): "I need Connect to sleep",
 * and "If you need to turn off syncs completely" — given after Netlify support told
 * him something in the code keeps this site's database awake, against the same day's
 * diagnosis (CONNECT-DB-AWAKE-DIAGNOSIS-2026-12-10.md), which had found every sync
 * already answering at zero statements and pointed at the platform layer. His ruling
 * supersedes that conclusion: the syncs go off completely, in the open, so the
 * question is settled by removal rather than argued from instruments.
 *
 * WHAT "OFF" MEANS HERE. Each sync's door answers before it touches the database —
 * before its key is spent or proved against a stored row, before any settings read —
 * so a sync that is off makes ZERO database calls, not merely zero writes. The quiet
 * handlers (netlify/lib/quiet.mjs) are not the off switch and never were: they are a
 * shortcut for a working sync, and a gated sync is exactly what already shipped and
 * did not satisfy him. The code of every sync stays in place, whole — the planners,
 * the queues, the settings, the panes — so a sync can be switched back on
 * deliberately. Nothing is deleted.
 *
 * THE FIVE, AND THEIR DOORS.
 *   policy      the governing Doc poller (Badger Supports Policy Sync, every
 *               30 minutes): policySyncMappings and policySyncFromDoc in
 *               netlify/actions/policies.mjs answer "policy sync is not available",
 *               the answer an instance with no key set has always given, and the
 *               poller logs it and goes away.
 *   form        the EXEC workbook's push (Connect Form Sync, every 10 minutes):
 *               formSyncPush in netlify/actions/formsync.mjs answers its own refusal,
 *               the answer a badly signed push has always had, and the workbook
 *               keeps its rows for a retry that will now never come until the sync
 *               is back on. The pane's own Run Sync (adminFormSyncPreview /
 *               adminFormSyncApply) refuses too — a sync that is off does not run
 *               by hand either. The queue desk stays open: what already arrived can
 *               still be read, resolved or dismissed by a person.
 *   newsletter  the mailing-list feeder (Connect Newsletter Ingest, every
 *               15 minutes): ingestNewsletter in netlify/actions/newsletters.mjs
 *               answers with the feeder's own paused answers, so the feeder idles
 *               exactly as it does under an admin's pause, and its check-in is
 *               noted "paused" for Health.
 *   backup      the volunteer workbook's pull (Connect Volunteer Backup):
 *               volBackup in netlify/actions/volunteer.mjs refuses every operation
 *               before any read or stamp, so the workbook keeps the copy it has
 *               and its Dashboard keeps its last written state.
 *   identity    Identity Sync has no project in this repository — it is the SPILL
 *               repository's Apps Script, made on-demand only on 8 December 2026
 *               (IDENTITY-SYNC-ON-DEMAND-HANDOFF-2026-12-08.md) — but the roster
 *               it ultimately reads is this site's: spillAccountFeed in
 *               netlify/actions/spill.mjs, the account feed SPILL pulls. That door
 *               answers exactly as it answers an unverified caller, before its
 *               caller's nonce is spent, so SPILL keeps the roster it already has.
 *               The rest of the SPILL doors are NOT this sync and stay open:
 *               sign-in (spillSsoAuthorize / spillSsoToken) reads the roster live
 *               at the moment a person signs in, spillAccountStatus revalidates a
 *               person who is signing in, and the write-back doors move only when
 *               a person in SPILL does something. None of them fires on a clock.
 *
 * WHAT IS NOT A SYNC AND IS NOT HERE. The mail sender (mailTransport) sends this
 * site's own queued mail; it is not a sync, his instruction names it as not one,
 * and it runs exactly as before — the sweeps that ride its beats (the KnowledgeBase
 * and policy freshness checks) ride it still, as part of the sender's own run.
 * The public site's service doors are likewise a neighbour calling when it has
 * something to hand over, not a sync of this site's.
 *
 * THE PANES. A screen that shows a sync's state shows it off, never broken:
 * policySyncSettings, the form sync's syncStatus, the newsletter pane's settings
 * and backupStatus each carry `off` beside the state they already report, Health
 * lists the newsletter feeder and the backup as paused (its standing word for a
 * connection stopped on purpose, the event sweep's word), and the panes print
 * their own off lines from those fields.
 *
 * TURNING ONE BACK ON is a deliberate act in the open, never a setting: change its
 * entry below to false and publish. There is no admin switch and no saved setting
 * that can do it, so nothing can bring a sync back by accident, by a restored
 * backup or by a pane.
 *
 * Suites: useSyncOff(map) replaces the table while a suite runs — the suites that
 * prove a sync's working path lift the switch for that path and put it back; the
 * shipped table is what production runs. useSyncOff() restores it. */

export const SYNC_OFF = Object.freeze({
  policy: false,
  form: false,
  newsletter: false,
  backup: false,
  identity: false,
});

/* Suites only: the table in force while a suite has one in place. */
let seam = null;
export function useSyncOff(map) { seam = map || null; }

/* Is this sync off? An unknown name is a programming error, not a sixth sync:
   it throws, the way assertWithoutDatabase throws, rather than guessing. */
export function syncOff(name) {
  if (!Object.prototype.hasOwnProperty.call(SYNC_OFF, name)) {
    throw new Error(`syncOff: "${String(name)}" is not one of the five syncs (${Object.keys(SYNC_OFF).join(", ")})`);
  }
  if (seam) return seam[name] === true;
  return SYNC_OFF[name] === true;
}

/* Every sync's state, for a status answer that names them together. */
export function syncOffStates() {
  const out = {};
  for (const name of Object.keys(SYNC_OFF)) out[name] = syncOff(name);
  return out;
}
