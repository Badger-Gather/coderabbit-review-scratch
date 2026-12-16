/* queuecounts.mjs — THE WAITING COUNTS BEHIND THE ADMIN TILES' RED CIRCLES.
 *
 * One small read, `adminQueueCounts`, that an admin section screen makes when it paints: for each
 * admin tile whose destination is a queue, the number of things waiting there now, computed from
 * that queue's own waiting state — the same state the queue's own pane counts. Nothing here keeps
 * a second copy of any queue's rule:
 *   · where the waiting state is a plain table status (issue reports open, suggestions open, wall
 *     notes waiting, form answers new, invites still open), the count is that status, counted here;
 *   · where the state is a rule of the owning module (the Compass review standings, the mail
 *     burst-hold, the Project Dashboard's pending requests and who may see them), the count comes
 *     from a helper that module exports, so the tile can never disagree with the pane.
 *
 * A key is sent ONLY for a queue the caller may see, under that queue's own permissions: the
 * super-admin queues (Issue Reports, Badger Compass, the Sending Hold) are counted only for a
 * super admin; Hiring counts only the hiring forms the caller may read (publicsite's own rule);
 * the Project Dashboard count follows its manager/admin rule; Pending Invites follows the invites
 * list's own scoping. A queue the caller may not see sends no key at all — not a zero.
 *
 * Two tiles get no count, deliberately: Problem Reports keeps a record with no waiting state
 * (nothing is ever resolved or cleared there), and Resource Use is a press log, not a queue.
 * Nothing waits in either, so neither tile carries a circle.
 *
 * Keys are pane ids, the names the admin section screen stamps on its tiles.
 */

import { sql } from "../lib/db.mjs";
import { isSuperTier } from "../lib/store.mjs";
import { HIRING_FORMS, readableForms } from "./publicsite.mjs";
import { compassWaitingCount } from "./compass.mjs";
import { burstHeldCount, mailFailedCount } from "./mail.mjs";
import { projPendingCount } from "./projects.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });

export const queueCountsRoutes = {
  /* adminQueueCounts · tier `admin` — the waiting count of every admin queue the caller may see,
     keyed by pane id. Counts only; no queue content of any kind leaves through here. */
  adminQueueCounts: {
    tier: "admin",
    async run({ session }) {
      const counts = {};
      const sup = isSuperTier(session.t);
      /* Hiring: the three website-form inboxes. `fresh` in adminPublicSubmissions is exactly the
         status-'new' count over the forms the caller may read; the same rule, summed for the tile —
         test accounts' answers are outside both counts (see TEST ANSWERS in publicsite.mjs). */
      const only = await readableForms(session);
      const forms = HIRING_FORMS.filter((f) => !only || only.includes(f));
      /* The plain counts in one statement (burn hunt round 3, 11 December 2026): seven
         sequential count statements painted the admin tiles, each a round trip holding the
         function and the database. The rules are the same statuses, counted the same way;
         the module-owned counts below still come from their owners. A super-only count is
         still only sent to a super admin — it is counted in the statement and dropped here,
         which reads nothing a count of a status could teach. */
      const rows = await sql`
        SELECT
          (SELECT count(*)::int FROM resource_suggestions WHERE status = 'open') AS suggestions,
          (SELECT count(*)::int FROM wall_of_support_notes WHERE status = 'waiting') AS wallnotes,
          (SELECT count(*)::int FROM issue_reports WHERE status = 'open') AS reports,
          (SELECT count(*)::int FROM records_requests WHERE state IN ('needs_coordinator', 'failed')) AS records,
          (SELECT count(*)::int FROM public_form_submissions
            WHERE status = 'new' AND form = ANY(${forms.length ? forms : [""]})
              AND NOT EXISTS (SELECT 1 FROM people tp WHERE COALESCE(tp.profile->>'test', '') = 'true'
                    AND (tp.username = lower(btrim(public_form_submissions.answers->>'email'))
                         OR EXISTS (SELECT 1 FROM person_alias ta WHERE ta.username = tp.username AND ta.alias = lower(btrim(public_form_submissions.answers->>'email')))))) AS hiring,
          (SELECT count(*)::int FROM account_invites
            WHERE (state = 'held' OR (state = 'sent' AND expires_at > NOW()))
              AND (${sup} OR created_by = ${session.u} OR tier = 'member')) AS invites`;
      const r = rows[0] || {};
      counts.suggestions = Number(r.suggestions) || 0;
      counts.wallnotes = Number(r.wallnotes) || 0;
      if (sup) {
        counts.reports = Number(r.reports) || 0;
        /* Records Requests: the requests waiting on the super admin — a correction to
           apply, or a purge the automation could not finish. His ruling of 6 December
           2026 routes records requests to the super admin account alone, so the count
           is the super tier's, like reports; the pane counts the same two states.
           RECORDS-REQUEST, 5 December 2026. */
        counts.records = Number(r.records) || 0;
        counts.rwcompass = await compassWaitingCount();
        /* WF265-70: the tile also carries failed pane-kind emails, so a failed
           welcome or passkey note is visible from the Admin section. MAIL-HOME,
           3 December 2026: the count is the Email tile's — the burst queue and
           the failed emails are both worked in the Email pane now, so the circle
           sits on the tile that opens the pane holding them. The two mail counts ride the
           one statement above; their rules are mail.mjs's burstHeldCount/mailFailedCount,
           restated here — a drift between them is the risk this trade carries, named. */
        counts.mail = await burstHeldCount() + await mailFailedCount();
      }
      if (forms.length) counts.hiring = Number(r.hiring) || 0;
      /* Project Dashboard content requests: null when this caller is not one of the people the
         pane itself shows the pending count to, or the board is off. */
      const pending = await projPendingCount(session);
      if (pending !== null) counts.projects = pending;
      counts.invites = Number(r.invites) || 0;
      return ok({ counts });
    },
  },
};
