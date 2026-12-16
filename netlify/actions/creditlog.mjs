/* creditlog.mjs (actions) — THE ONE DOOR TO THE CREDIT LOG, KEPT FOR ONE ACCOUNT.
 * 8 December 2026.
 *
 * His direction: the log of every firing that can use credits is "viewable to only
 * me". So this action is tier `super` AND owner-checked, on the Concerns tracker's
 * pattern (netlify/actions/usage.mjs): the tier alone is not the gate, because more
 * than one account holds the super tier and the log names exactly which timers and
 * scripts fire — the map a rogue-usage hunt works from, and nobody else's business.
 *
 * THE OWNER TEST, same shape as isConcernOwner and for the same reasons:
 *   · the list holds ONE address, his live account — sinn@badgersupports.org, the
 *     account the site's own record names as his (usage.mjs's CONCERN_OWNERS and the
 *     privacy notice's "a single designated account"). The brief that commissioned
 *     this build named nicholas@badgersupports.org; that address is his Google
 *     account, not his Connect account row, and a gate resolved against an address
 *     nobody signs in with would refuse everyone including him — so the site's own
 *     record governs, and the difference is stated in the build's handoff.
 *   · it is resolved through `people.username` ONLY, never aliases (AUTHZ-3: a super
 *     admin can mint an alias for any address; a username changes only by a merge,
 *     which retires the row). A merged-away owner's door shuts rather than widening.
 *   · unlike the Concerns tracker there is NO settings override: the tracker's
 *     `concern_owner` setting exists so the organisation is not locked out of its
 *     concern records when the named person leaves. This log is operational
 *     telemetry with a 30-day life, not a record the organisation must keep — if
 *     the owner changes, the change is one line here, in a deploy, where it is
 *     reviewed like the rest of this gate.
 *   · and there is NO password step: the tracker's second password guards a list
 *     of who approached the reporting path. This log holds no person at all (the
 *     writer stores a source CLASS, never a name), so the owner test is the gate
 *     the sensitivity of the contents calls for.
 *
 * The writer is netlify/lib/creditlog.mjs; the pane is Admin › Credit Log.
 */

import { sql } from "../lib/db.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs.
   The alias is load-bearing, not style: the fold's server scan (fold_preview.py) indexes
   fmt("srv:…") call sites into the copy sheet, and a direct fmtSrv call is invisible to
   it — this file's first version called fmtSrv and its one sentence never reached the
   sheet, so it rendered but could not be edited (fresh-context review, 8 December 2026). */
import { readCreditLog } from "../lib/creditlog.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

export const CREDIT_LOG_OWNERS = ["sinn@badgersupports.org"];

async function ownerUsernames() {
  const rows = await sql`
    SELECT username FROM people WHERE lower(username) = ANY(${CREDIT_LOG_OWNERS})`;
  return new Set(rows.map((r) => String(r.username).toLowerCase()));
}

export async function isCreditLogOwner(username) {
  const who = String(username || "").toLowerCase();
  if (!who) return false;
  return (await ownerUsernames()).has(who);
}

export const creditLogRoutes = {
  /* ---------- adminCreditLog · tier `super`, owner-checked ----------
   * The last 7 days of the credit log, newest first, merged from the table and the
   * quiet store's notes by the lib's reader. Timer and service rows are the point of
   * the screen: they are the firings nobody made by hand, so the client marks them
   * plainly as not-a-person. */
  adminCreditLog: {
    tier: "super",
    async run({ session }) {
      if (!(await isCreditLogOwner(session && session.u))) {
        return no(fmt("srv:creditlog:owner-only",
          "This log is kept for {owner}. You are signed in as {who}.",
          { owner: CREDIT_LOG_OWNERS[0], who: String((session && session.u) || "") }));
      }
      const rows = await readCreditLog(7);
      return ok({ days: 7, rows });
    },
  },
};
