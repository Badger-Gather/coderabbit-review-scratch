/* files.mjs — THE FILES SECTION'S ONE READ, 24 November 2026.
 *
 * The Files section inside the Links page shows curated entries — a title, a purpose line
 * and a Drive address — and nothing else. Connect never opens Drive, never calls its API
 * and holds no Drive permission: the entry is a link, and the item's own sharing decides
 * who can open it once they arrive. What Connect DOES decide is who may be told an entry
 * exists, and that decision is made HERE, on the server, per reader:
 *
 *   · everyone — every signed-in member;
 *   · directorate — the members whose ASSIGNED AREA (profile.area, read by areaOf(), never
 *     the roster's free-text Directorate cell — that is the S2 rule) matches the entry's
 *     directorate, and anyone who directs;
 *   · leadership — only the people who direct: a director-tier session or a super admin,
 *     the same test content.mjs's sessionDirects() applies.
 *
 * The filtering happens before the reply is built, so a restricted entry's title, purpose
 * and address never reach a browser that may not see them — the registry itself is not
 * published either (netlify/lib/derive-builtin-files.mjs says why). The reply also carries
 * the reader's own area and whether they direct, so the page can label its bands and its
 * Quick Access pins without re-deriving a rule the server has already applied.
 *
 * There is deliberately no write action in Stage 1: curation is the registry file, edited
 * in the repo. Member adds are a later stage with their own review list.
 */

import { sql } from "../lib/db.mjs";
import { areaOf, isSuperTier } from "../lib/store.mjs";
import { FILE_ENTRIES } from "../lib/builtin-files.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });

/* sessionDirects() in netlify/actions/content.mjs is this same test, kept there unexported;
   the two must agree: a session directs when it is any tier above member, or a super tier. */
const directsOf = (session) => !!(session && (session.a || isSuperTier(session.t)));

/* THE CLASS RULE, exported so ops/suite_files.mjs can prove it against synthetic entries
   without touching the shipped registry: the shipped set is all Everyone in Stage 1, and a
   rule tested only against data that never exercises it is not tested. */
export function visibleFileEntries(entries, area, directs) {
  return (entries || []).filter((e) => {
    if (!e || e.retired) return false;
    if (e.visibility === "everyone") return true;
    if (e.visibility === "directorate") return !!directs || (!!area && area === e.directorate);
    if (e.visibility === "leadership") return !!directs;
    return false;
  });
}

export const filesRoutes = {
  filesList: {
    tier: "user",
    async run({ session }) {
      const rows = await sql`SELECT profile FROM people WHERE username = ${session.u}`;
      const area = areaOf((rows[0] && rows[0].profile) || {});
      const directs = directsOf(session);
      return ok({ entries: visibleFileEntries(FILE_ENTRIES, area, directs), area, directs });
    },
  },
};
