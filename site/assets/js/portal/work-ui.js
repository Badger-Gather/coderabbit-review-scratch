/* How a piece of work reads, wherever it shows: on Today, in Updates, in search and in the strip above
 * a task opened from Today. The server sends a kind, a reference and a few values (work.mjs); every
 * word is editable copy (portal.work.*). */

import { h, t, sinceAction } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { formatLocalBrief } from "/shared/time.mjs";

export const AREA_ICON = { spills: "inbox", leadership: "flag", people: "users", mine: "user", website: "globe", ops: "pulse" };
export const AREAS = ["leadership", "spills", "people", "mine", "website", "ops"];

/* Work needing action, in the order Today draws it: the urgent band first, then area by area. The trail and
 * "next task" walk this order, so "Task 1 of 4" is the card at the top. */
export function actionOrder(items) {
  const act = items.filter((x) => x.state === "action");
  const rank = (x) => (x.urgent ? -1 : AREAS.includes(x.area) ? AREAS.indexOf(x.area) : AREAS.length);
  return act.map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([x]) => x);
}

/* The values a title needs, as text: names, counts, and labels the server names by key. */
function vars(it) {
  const v = {};
  for (const [k, x] of Object.entries(it.vars || {})) v[k] = x === null || x === undefined ? "" : String(x);
  for (const [k, key] of Object.entries(it.labels || {})) v[k] = t(key);
  // An update about finished work keeps no names: these stand in, so its title still reads.
  if (!v.name) v.name = t("portal.work.someone");
  if (!v.scope) v.scope = t("portal.work.someScope");
  if (!v.role) v.role = t("portal.work.someRole");
  if (!v.session) v.session = t("portal.work.someSession");
  if (!v.count) v.count = "0";
  v.ref = it.ref || "";
  return v;
}

export const workTitle = (it) => t(`portal.work.${it.kind}`, vars(it));
export const workAction = (it) => t(`portal.work.${it.kind}.action`, vars(it));

export function ownerText(it, me) {
  if (it.owner && me && it.owner.id === me.person.id) {
    /* An offer is not an assignment until it is accepted: the line says "Offered to you", the
     * same distinction dueText below draws for the offer's date. */
    return it.kind === "mine.offer" || it.kind === "mine.practiceOffer" ? t("portal.work.owner.offered") : t("portal.work.owner.you");
  }
  if (it.owner) return t("portal.work.owner.other", { name: it.owner.name || t("portal.work.someone") });
  return t("portal.work.owner.none");
}

export function dueText(it) {
  if (!it.due) return "";
  const when = formatLocalBrief(it.due);
  /* An offer's date is the accept-or-decline deadline, not the response deadline (that clock starts
   * at accepting): the card says which deadline it is. A late offer is still open — accepting after
   * the deadline is recorded, not refused — so the one label stays true when it is late, and the
   * is-late styling on the span carries the lateness. */
  if (it.kind === "mine.offer" || it.kind === "mine.practiceOffer") return t("portal.work.decisionDue", { when });
  return it.overdue ? t("portal.work.overdue", { when }) : t("portal.work.due", { when });
}

/* Waiting on the owner names the same person the owner line above already names, so it prints
 * nothing: the card shows the assignee once (the owner, 25 November 2026). */
export const waitingText = (it) => (it.waitingOn && it.waitingOn !== "owner" && it.state === "waiting" ? t(`portal.work.waiting.${it.waitingOn}`, { name: it.owner ? it.owner.name : "" }) : "");
export const blockerText = (it) => (it.blocker ? t(`portal.work.blocker.${it.blocker}`) : "");

/* One piece of work as a card: what it is, which SPILL or person, who has it, when it is due, what is
 * in the way, and one next step. `extra` holds the take / hand back buttons from Today. `lead`: this card's step is the
 * screen's main button; a list makes only its first action the lead, so a screen has one (see leadKey). `showRef`:
 * a screen that keeps IDs behind its "Show Email IDs" checkbox (Today) passes its state; the reference
 * is drawn only when it is set. Other screens keep the reference as they always have. `showReceived`
 * is Today's: a card says when its work was received in both of Today's orders (the owner,
 * 30 November 2026, and 3 December 2026 later: time indications on every card, so what is stale can be
 * told at a glance). No other screen passes it, so no other card changes. `idSuffix` is Today's too: urgent work stands
 * twice there (today.js), and the second showing's heading carries the suffix, so the page never
 * holds two elements with one id. */
export function taskCard(it, me, { extra = null, headingLevel = "h3", onOpen = null, lead = true, showRef = true, showReceived = false, idSuffix = "" } = {}) {
  const id = `task-${it.key.replace(/[^a-zA-Z0-9_-]/g, "-")}${idSuffix}`;
  const metaKids = [
    it.ref && showRef ? h("span", { class: "task-ref", "data-data": "" }, it.ref) : null,
    // Development Mode fictional work carries the portal's test pill, the same badge that stands
    // beside a SPILL's ID in the cases list (coordinator.js): the server sets `test` only while
    // the mode is on (work.mjs), and the pill stands whether or not the reference itself is shown.
    it.test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
    it.state !== "done" ? h("span", { class: `task-owner ${it.owner ? "" : "is-free"}` }, ownerText(it, me)) : null,
    it.due ? h("span", { class: `task-due ${it.overdue ? "is-late" : ""}` }, iconSpan("clock", 15), dueText(it)) : null,
    // When the work was received — a SPILL's own received time, or, for work that is not a SPILL,
    // the time it arrived (`at`): the same time the First Received order sorts by (today.js).
    it.state !== "done" && showReceived && (it.receivedAt || it.at) ? h("span", { class: "task-received" }, t("portal.work.received", { when: formatLocalBrief(it.receivedAt || it.at) })) : null,
    it.state === "done" && it.at ? h("span", { class: "task-when" }, t("portal.work.doneAt", { when: formatLocalBrief(it.at) })) : null].filter(Boolean);
  // The pieces stand apart by the row's gap alone; the words themselves carry a space
  // between each pair, so the line reads as separate words, not one joined run.
  const meta = h("p", { class: "task-meta" }, metaKids.flatMap((el, i) => (i ? [" ", el] : [el])));
  const wait = waitingText(it);
  const block = blockerText(it);
  // When someone last acted on it (the owner, 21 November 2026): the same "last action" line the
  // lists use, from the time the server read off the item's recorded events (work.mjs).
  const since = it.state !== "done" && it.lastActionAt ? sinceAction(it.lastActionAt) : null;
  const open = it.href && it.state !== "done"
    ? h("a", { class: `btn btn-small ${it.state === "action" && lead ? "btn-primary" : "btn-secondary"}`, href: it.href, "aria-describedby": id }, workAction(it), iconSpan("arrow", 16))
    : it.href ? h("a", { class: "btn btn-small btn-secondary", href: it.href, "aria-describedby": id }, t("portal.work.view")) : null;
  if (open && onOpen) open.addEventListener("click", () => onOpen(it));
  return h("article", { class: `task-card task-${it.state} ${it.urgent ? "is-urgent" : ""} ${it.overdue ? "is-overdue" : ""} ${it.mine ? "is-mine" : ""}`, "data-key": it.key },
    h("span", { class: "task-icon", html: iconSvg(it.state === "done" ? "check" : AREA_ICON[it.area] || "info", { size: 20, strokeWidth: 2 }) }),
    h("div", { class: "task-main" },
      h(headingLevel, { class: "task-title", id }, workTitle(it)),
      meta,
      block ? h("p", { class: "task-blocker" }, iconSpan("alert", 16), block) : null,
      wait ? h("p", { class: "task-wait" }, wait) : null,
      since ? h("p", { class: "task-since" }, since) : null),
    h("div", { class: "task-actions" }, open, extra));
}

/* The first task in screen order that is someone's to do: the one card whose step is the main button. */
export const leadKey = (lists) => { const x = lists.flat().find((it) => it.state === "action" && it.href); return x ? x.key : null; };

export const iconSpan = (key, size = 18) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(key, { size, strokeWidth: 2.2 }) });
