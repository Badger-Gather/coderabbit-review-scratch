/* callerlog.mjs (actions) — THE ONE DOOR TO THE CALLER LOG, KEPT FOR ONE ACCOUNT.
 * 11 December 2026.
 *
 * His direction: "set up a system to be able to identify calls by ID #" — the log
 * netlify/lib/callerlog.mjs keeps of every proven timer/service call, by stated ID,
 * fingerprint and cadence, with unknown callers flagged. This action is tier `super`
 * AND owner-checked, on the Concerns tracker's pattern (netlify/actions/usage.mjs):
 * the tier alone is not the gate, because more than one account holds the super tier
 * and this log is the map of which scripts fire and when — the rogue-usage hunt's
 * working paper, and nobody else's business.
 *
 * THE OWNER TEST, same shape as isConcernOwner and for the same reasons: the list
 * holds ONE address, his live account sinn@badgersupports.org (the account the
 * site's own record names as his — usage.mjs's CONCERN_OWNERS); it is resolved
 * through people.username ONLY, never aliases (AUTHZ-3); there is no settings
 * override and no password step, because this log holds no person — caller IDs,
 * fingerprints and times, 30 days — so the owner test is the gate its contents call
 * for, and the owner changes only by a code change, in a deploy, where it is reviewed.
 *
 * The pane is Admin › Caller Log; its entry is hidden from other super admins too
 * (boot carries caller_log_owner), on the credit log's ruling of 8 December 2026.
 */

import { sql } from "../lib/db.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const fmt = fmtSrv; /* The alias is load-bearing: the fold's server scan indexes
   fmt("srv:…") call sites into the copy sheet, so this sentence stays editable. */
import { readCallerLog } from "../lib/callerlog.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

export const CALLER_LOG_OWNERS = ["sinn@badgersupports.org"];

async function ownerUsernames() {
  const rows = await sql`
    SELECT username FROM people WHERE lower(username) = ANY(${CALLER_LOG_OWNERS})`;
  return new Set(rows.map((r) => String(r.username).toLowerCase()));
}

export async function isCallerLogOwner(username) {
  const who = String(username || "").toLowerCase();
  if (!who) return false;
  return (await ownerUsernames()).has(who);
}

export const callerLogRoutes = {
  /* ---------- adminCallerLog · tier `super`, owner-checked ----------
   * Every caller of the last 30 days, unknown first, then most recently seen, with
   * the registry beside them so an unregistered ID can be judged against what is
   * expected on its door. */
  adminCallerLog: {
    tier: "super",
    async run({ session }) {
      if (!(await isCallerLogOwner(session && session.u))) {
        return no(fmt("srv:callerlog:owner-only",
          "This log is kept for {owner}. You are signed in as {who}.",
          { owner: CALLER_LOG_OWNERS[0], who: String((session && session.u) || "") }));
      }
      const out = await readCallerLog(30);
      return ok(out);
    },
  },
};
