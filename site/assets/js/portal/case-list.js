/* THE CASE LIST, ON SCREEN — the parts of showing cases that Today and the Case Queue
 * share: the workflow stages in their order, the grouping of case work under those stages,
 * the stage names, and the take / hand-back controls a case card carries. They lived in
 * today.js alone, so the queue's own list of the same cases could not show them the same
 * way; they live here now, and each page draws them from this one place. The server half
 * of the same combine is netlify/lib/domain/case-list.mjs: one canonical list of cases
 * behind both pages. */

import { call } from "../lib/api.js";
import { t } from "./ui.js";
import { workTitle } from "./work-ui.js";

/* The case kinds that are workflow stages, in workflow order. */
export const CASE_STAGE_ORDER = ["case.screen", "case.offer", "case.dispatch", "case.decisions", "case.responses", "case.reoffer", "case.review", "case.package", "case.question", "case.approve", "case.sending", "case.delivery", "case.close"];

/* A list of case items grouped under their stages, the stages in workflow order. */
export const stageGroups = (group) => {
  const byKind = new Map();
  for (const it of group) { const arr = byKind.get(it.kind); if (arr) arr.push(it); else byKind.set(it.kind, [it]); }
  const rank = (k) => { const i = CASE_STAGE_ORDER.indexOf(k); return i === -1 ? CASE_STAGE_ORDER.length : i; };
  return [...byKind.keys()].sort((x, y) => rank(x) - rank(y)).map((kind) => ({ kind, items: byKind.get(kind) }));
};

const COUNT_KINDS = new Set(["case.dispatch", "case.review"]);

/* A stage's name: the words its cards use, read from the same copy, never written here.
 * Two stages carry a count in their card title ("Responses to Review: 2" counts that
 * SPILL's responses, not SPILLs), so their heading takes the name without its count and
 * lets the pill beside it carry the number of SPILLs. */
export const stageName = (kind, first) => {
  if (!COUNT_KINDS.has(kind)) return workTitle(first);
  return workTitle({ ...first, vars: { ...(first.vars || {}), count: " " } }).replace(/[\s:]+$/, "");
};

/* The take / take-over / hand-back button a case item carries, or null when it carries
 * none. `small` is the host page's small-button maker, so the button keeps the host's
 * busy, error and reload behaviour; `me` is the signed-in person. */
export function caseClaimButtons(it, { me, small }) {
  if (it.state === "done") return null;
  const mine = it.owner && it.owner.id === me.person.id;
  if (it.claim === "task") {
    if (mine) return small(t("portal.work.release"), () => call("work.release", { key: it.key }), t("portal.work.released"), "logout");
    if (!it.owner) return small(t("portal.work.take"), () => call("work.claim", { key: it.key }), t("portal.work.taken"), "hand");
    return small(t("portal.work.takeOver"), () => call("work.claim", { key: it.key, takeOver: true }), t("portal.work.taken"), "users");
  }
  if (it.claim === "case") {
    // Handing a SPILL back here is the SPILL page's "Stop working on this".
    const caseId = it.key.split(":")[1];
    if (mine) return small(t("portal.work.release"), () => call("coord.claim", { caseId, version: it.version, personId: null }), t("portal.work.released"), "logout");
    return small(it.owner ? t("portal.work.takeOver") : t("portal.work.take"), () => call("coord.claim", { caseId, version: it.version }), t("portal.work.taken"), it.owner ? "users" : "hand");
  }
  if (it.claim === "lead" && !mine) {
    return small(it.owner ? t("portal.work.takeOver") : t("portal.work.take"), () => call("lead.assign", { caseId: it.key.split(":")[1], version: it.version }), t("portal.work.taken"), it.owner ? "users" : "hand");
  }
  return null;
}
