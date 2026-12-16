/* CHANGE HISTORY VIEWS — CH-2 and CH-4, his addendum of 4 October 2026.
 *
 * His words: "only the important stuff is shown to me, but I can still access all of the change
 * history … all of these options and levers should be adjustable, like what I view is important,
 * what sort of changes."
 *
 * What a viewer may keep about HOW they read Change History, and what an organization default may
 * hold. Both are STATED preferences — somebody chose them — never anything observed (site rule 5).
 * The rules change what a view shows, never what the log holds: nothing here is read when a row is
 * written, so no setting can stop a change being recorded or remove one that was.
 *
 * Bounded by shape here, once. Twin: elogCleanRules / elogCleanView in repo/assets/js/app.js,
 * which the demo's savePrefObject and adminSetEditLogDefaults use and the screen normalises
 * through, so a stored view reads the same in both halves.
 */

export const ELOG_AREAS = ["people", "training", "resources", "recognition", "events", "challenges", "goals", "settings"];
export const ELOG_KINDS = ["create", "edit", "delete", "import", "bulk", "publish", "role", "award", "config", "download"];
export const ELOG_ACTORS = ["member", "admin", "automated"];
export const ELOG_WIDGETS = ["important", "areas", "kinds", "actors", "recent", "bulk", "followed", "published"];
const LANDINGS = ["important", "all", "dashboard"];
const ACTION = /^[a-zA-Z][a-zA-Z0-9]{0,59}$/;
const FOLLOW = /^(who|target|area|action):[^\s].{0,119}$/;
const VIEW_KEYS = ["landing", "rules", "views", "widgets", "sort", "group", "reviewedAt"];

/* A list of known words, once each, in the order given. */
function pick(v, allowed, cap) {
  const out = [];
  for (const x of Array.isArray(v) ? v : []) {
    const s = String(x);
    if (allowed.includes(s) && !out.includes(s)) out.push(s);
    if (out.length >= cap) break;
  }
  return out;
}
function listOf(v, re, cap) {
  const out = [];
  for (const x of Array.isArray(v) ? v : []) {
    const s = String(x == null ? "" : x).trim();
    if (re.test(s) && !out.includes(s)) out.push(s);
    if (out.length >= cap) break;
  }
  return out;
}
function whole(v, lo, hi) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
}

/** The rules a view applies. Every field has a default, so `{}` is the shipped behaviour. */
export function cleanElogRules(r) {
  const x = r && typeof r === "object" && !Array.isArray(r) ? r : {};
  return {
    areasOff: pick(x.areasOff, ELOG_AREAS, ELOG_AREAS.length),
    kindsOff: pick(x.kindsOff, ELOG_KINDS, ELOG_KINDS.length),
    actorsOff: pick(x.actorsOff, ELOG_ACTORS, ELOG_ACTORS.length),
    own: x.own !== false,
    scope: ["all", "bulk", "single"].includes(x.scope) ? x.scope : "all",
    level: x.level === "normal" ? "normal" : "important",
    routine: x.routine === true,
    minRecords: whole(x.minRecords, 0, 10000),
    minPoints: whole(x.minPoints, 0, 100000),
    always: listOf(x.always, ACTION, 40),
    allOnly: listOf(x.allOnly, ACTION, 40),
    follow: listOf(x.follow, FOLLOW, 30),
  };
}

/** One viewer's whole stored view, or why it was refused: `{ error: "object" }` or `{ error: "carries", name }`.
    The sentences are the caller's, through the copy system (srv:prefs:elogview-object / -carries). */
export function cleanElogView(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return { error: "object" };
  for (const k of Object.keys(v)) {
    if (!VIEW_KEYS.includes(k)) return { error: "carries", name: String(k).slice(0, 40) };
  }
  const w = v.widgets && typeof v.widgets === "object" ? v.widgets : {};
  return {
    view: {
      landing: LANDINGS.includes(v.landing) ? v.landing : "important",
      /* null means "the organization's default, or the shipped one" — what Reset to defaults leaves */
      rules: v.rules && typeof v.rules === "object" ? cleanElogRules(v.rules) : null,
      views: (Array.isArray(v.views) ? v.views : []).slice(0, 4)
        .map((x) => ({ name: String((x && x.name) || "").trim().slice(0, 40), rules: cleanElogRules(x && x.rules) }))
        .filter((x) => x.name),
      widgets: { order: pick(w.order, ELOG_WIDGETS, ELOG_WIDGETS.length), hidden: pick(w.hidden, ELOG_WIDGETS, ELOG_WIDGETS.length) },
      sort: v.sort === "old" ? "old" : "new",
      group: v.group !== false,
      /* a personal marker the viewer sets by pressing a button — never set by opening anything */
      reviewedAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(String(v.reviewedAt || "")) ? String(v.reviewedAt) : "",
    },
  };
}
