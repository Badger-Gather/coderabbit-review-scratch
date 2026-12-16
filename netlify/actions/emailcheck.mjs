/* emailcheck.mjs — THE EMAIL LIST CHECK (ENG-EMAIL-CHECK, 13 November 2026).
 *
 * WHAT THIS IS. A tool on the Engagement directorate page: a member with a list of email
 * addresses — from a form, a sign-up sheet, another tool — checks it against a population
 * Connect knows and is shown the people in that population whose address is NOT on the
 * list, so the missing people are the ones who get the next email. His words: "it will tell
 * you whose emails are not on there, and then allow you to copy those emails to send them
 * all an email".
 *
 * THE UPLOAD NEVER REACHES THIS FILE. The list a member uploads is read and compared in
 * their own browser (repo/assets/js/app.js, the EMAILCHECK section); this action is asked
 * only for the population itself — the names and addresses of the people in it — and the
 * difference is worked out on the page. Nothing a member uploads is stored, logged or sent
 * anywhere, because nothing a member uploads is transmitted at all.
 *
 * WHO MAY ASK. His ruling, 13 November 2026: the Engagement team, and any director or
 * coordinator in any directorate. The router's tiers cannot say that, so the action is
 * tier `user` and applies the rule itself, from the caller's own roster record, in
 * emailCheckAllowed() below; the card on the page is drawn by the same rule's client twin
 * and is presentation only. The mapping onto the roster's fields:
 *   · the permission tier itself — `director` or `super`;
 *   · the Director level bucket, levelOf() from netlify/actions/training.mjs — the site's
 *     one answer to "is this person a director", covering Director, Associate Director
 *     and director titles;
 *   · a Role level naming a coordinator, or a SPILL role naming a director or a
 *     coordinator (SPILL Membership Coordinator, SPILL Response Coordinator, Associate
 *     Director of Badger SPILL — those posts are directors and coordinators too);
 *   · the Engagement team: the caller's area resolves to `engagement`, by areaOf() with
 *     the exact-match Directorate fallback areaFromWord() — the resolution
 *     netlify/actions/spill.mjs already uses. Exact match only: the substring version of
 *     this question is S2, and it does not come back here.
 *
 * THE POPULATIONS are the groups the roster itself can answer for, derived on every call
 * from the active roster — nothing is stored. Inactive accounts, test accounts and SPILL
 * supporters Badger SPILL has not activated are in none of them: the same exclusions the
 * directory makes (directory, netlify/actions/content.mjs), because a person the
 * directory will not show is not a person this tool emails about. `short` marks the small
 * list the pop-up opens with — All Staff first, and preselected on the page.
 *
 * Twin: the Mock's emailCheck in repo/assets/js/app.js. ops/suite_emailcheck.mjs drives
 * both halves.
 */

import { sql } from "../lib/db.mjs";
import { AREAS, areaFromWord, areaOf, inSpill, isSpillUnlisted, isTestProfile, nameKey, shownName, spillRolesOf, isSuperTier } from "../lib/store.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { levelOf } from "./training.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
const fmt = fmtSrv;

const MSG = {
  notAllowed: () => fmt("srv:emailcheck:not-allowed", "This tool is for the Engagement team, directors and coordinators."),
  noPopulation: () => fmt("srv:emailcheck:no-population", "Unable to Check. That group is not one this tool knows."),
};

/* A person's directorate for this tool: the assigned area, else the Directorate cell when
   it names one of the six exactly. One resolver for the gate and the team populations, so
   the two can never disagree about who is on a team. */
function areaResolve(prof) {
  return areaOf(prof) || areaFromWord((prof || {}).directorate);
}

const memberTypeIs = (prof, word) => String((prof || {}).memberType || "").trim().toLowerCase() === word;
/* Coordinators, from the two places a coordinator post is written: the Role level cell and
   the SPILL role cell. A substring on a closed-set cell, the way training.mjs's bucketFor
   already reads these fields — the cells' own values are the six role levels and the six
   SPILL roles, not free prose. */
function isCoordinator(prof) {
  if (String((prof || {}).roleLevel || "").toLowerCase().includes("coordinator")) return true;
  return spillRolesOf(prof).some((r) => /coordinator/i.test(r));
}
function spillLeads(prof) {
  return spillRolesOf(prof).some((r) => /director|coordinator/i.test(r));
}

/* THE ACCESS RULE, stated once. `person` is the caller's own people row ({ tier, profile }). */
export function emailCheckAllowed(person) {
  if (!person) return false;
  const tier = String(person.tier || "member");
  if (tier === "director" || isSuperTier(tier)) return true;
  const prof = person.profile || {};
  if (levelOf(prof) === "Director") return true;
  if (isCoordinator(prof) || spillLeads(prof)) return true;
  return areaResolve(prof) === "engagement";
}

/* THE POPULATIONS. `has` takes a roster person ({ username, name, profile }) as roster()
   below shapes one. Order is the pop-up's order: the short list first, then the rest of
   the groups, then the six teams. */
export const EMAILCHECK_POPULATIONS = [
  { id: "staff", label: "All Staff", kind: "group", short: true,
    has: (p) => memberTypeIs(p.profile, "staff") },
  { id: "volunteers", label: "All Volunteers", kind: "group", short: true,
    has: (p) => memberTypeIs(p.profile, "volunteer") },
  { id: "spill", label: "SPILL Members", kind: "group", short: true,
    has: (p) => inSpill(p.profile) },
  { id: "everyone", label: "Everyone", kind: "group", short: true,
    has: () => true },
  { id: "advisors", label: "Advisors", kind: "group",
    has: (p) => memberTypeIs(p.profile, "advisor") },
  { id: "directors", label: "Directors", kind: "group",
    has: (p) => levelOf(p.profile) === "Director" },
  { id: "coordinators", label: "Coordinators", kind: "group",
    has: (p) => isCoordinator(p.profile) },
  { id: "facilitators", label: "Peer Facilitators", kind: "group",
    has: (p) => String((p.profile || {}).peerFacilitator || "").trim().toLowerCase() === "yes" },
  ...AREAS.map((a) => ({
    id: `area:${a.id}`, label: a.title, kind: "team",
    has: (p) => areaResolve(p.profile) === a.id,
  })),
];

/* The roster this tool reads: active people, minus the accounts the directory itself
   leaves out, in the directory's order. Read fresh on every call — people are read from
   the roster every time, never stored here (the org chart's rule, netlify/actions/org.mjs). */
async function roster() {
  const rows = await sql`SELECT username, name, profile FROM people WHERE active = TRUE`;
  return rows
    .filter((p) => !isTestProfile(p.profile) && !isSpillUnlisted(p.profile))
    .map((p) => ({ username: p.username, name: shownName(p.name || p.username.split("@")[0]), profile: p.profile || {} }))
    .sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)));
}

export const emailCheckRoutes = {
  /* ---------- emailCheck · tier `user`, gated in the handler ----------
     No population named: the pop-up's opening answer — the populations and their counts,
     and no person's address. A population named: that population's people, names and
     addresses, and nothing else about them. Either way the caller's own record decides
     first, and a caller outside the rule gets the refusal and nothing else. */
  emailCheck: {
    tier: "user",
    async run({ body, session }) {
      const mine = await sql`SELECT tier, profile FROM people WHERE username = ${session.u}`;
      if (!emailCheckAllowed(mine[0])) return no(MSG.notAllowed());
      const people = await roster();
      const populations = EMAILCHECK_POPULATIONS.map((pop) => ({
        id: pop.id, label: pop.label, kind: pop.kind, short: !!pop.short,
        count: people.filter(pop.has).length,
      }));
      const want = String((body || {}).population || "");
      if (!want) return ok({ populations });
      const pop = EMAILCHECK_POPULATIONS.find((p) => p.id === want);
      if (!pop) return no(MSG.noPopulation());
      return ok({
        population: { id: pop.id, label: pop.label },
        people: people.filter(pop.has).map((p) => ({ name: p.name, email: p.username })),
      });
    },
  },
};
