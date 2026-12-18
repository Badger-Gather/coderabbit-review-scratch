/* The strip above a task opened from Today: back to Today, where this task sits in the list it was
 * opened from (Needs action, Waiting or Completed), and the next one in that list. For work that needed
 * action, when the task's page is redrawn after something was saved the strip asks the server whether
 * the task is done; if it is, it says so and offers the next. "Back" goes back to the same filter and,
 * unless the task is done, to the same place in the list. Kept in this page only. */

import { call } from "../lib/api.js";
import { h, clear, t, announce } from "./ui.js";
import { workTitle, iconSpan, actionOrder } from "./work-ui.js";

const state = { active: false, list: [], index: -1, filter: "action", opened: null, done: false, y: 0, back: null };
const pathOf = (href) => String(href || "").replace(/^#/, "").split("?")[0] || "/";
const slot = () => document.getElementById("task-strip");
const keep = (x) => ({ key: x.key, href: x.href, kind: x.kind, state: x.state, ref: x.ref, vars: x.vars, labels: x.labels, area: x.area });

export const trail = {
  /* Today: someone opened `it` from `list`, the items of its kind (needing action, waiting, completed)
   * in the order Today shows them. */
  start(list, it, filter) {
    state.list = list.filter((x) => x.href).map(keep);
    state.index = state.list.findIndex((x) => x.key === it.key);
    if (state.index < 0) { state.list.splice(0, 0, keep(it)); state.index = 0; }
    state.filter = filter;
    state.opened = keep(it);
    state.active = true;
    state.done = false;
    state.y = Math.round(window.scrollY);
    state.back = null;
  },

  /* Every route change. The strip stays while the page is the task's; Today ends it. */
  onRoute(path) {
    const cur = state.active ? state.list[state.index] : null;
    if (!cur || pathOf(cur.href) !== path) {
      if (path !== "/") state.opened = null;
      state.active = false;
      clear(slot());
      return;
    }
    draw();
  },

  /* A redraw of the task's page (after saving): is the task done now? */
  async onRedraw() {
    if (!state.active || state.done) return;
    const cur = state.list[state.index];
    if (!cur || cur.state !== "action") return;
    try {
      const r = await call("work.today", {}, { persistent: true });
      const now = r.items.find((x) => x.key === cur.key);
      const fresh = actionOrder(r.items).filter((x) => x.href && x.key !== cur.key).map(keep);
      if (now && now.state === "action" && now.kind === cur.kind) return;
      state.done = true;
      // The rest of the list as it is now, this task first so "next" is the one after it.
      state.list = [cur, ...fresh];
      state.index = 0;
      draw();
      const next = state.list[1];
      announce(next ? t("portal.trail.doneNext", { next: workTitle(next) }) : t("portal.trail.doneAll"));
    } catch { /* the strip is a convenience: the page itself shows what happened */ }
  },

  /* Back on Today: if the task opened from here is finished, say so and offer the next one. */
  returned(items) {
    const opened = state.opened;
    state.opened = null;
    if (!opened || opened.state !== "action") return null;
    const still = items.find((x) => x.key === opened.key && x.state === "action" && x.kind === opened.kind);
    if (still) return null;
    const order = actionOrder(items);
    const next = order.find((x) => x.href && x.key !== opened.key);
    const box = h("div", { class: "alert alert-success today-done", role: "status" },
      h("p", {}, iconSpan("check", 18), " ", t("portal.trail.done", { task: workTitle(opened) })),
      next ? h("p", { class: "today-next" }, h("span", {}, t("portal.trail.next")), " ",
        h("a", { class: "btn btn-small btn-primary", href: next.href, onclick: () => trail.start(order, next, "action") }, workTitle(next), iconSpan("arrow", 16))) : null);
    announce(box.textContent);
    return box;
  },

  /* Back on Today through the strip's "Back": where the list was scrolled to when the task was opened
   * (once). Null when Today was reached any other way. */
  returnScroll() {
    const y = state.back;
    state.back = null;
    return y;
  },
};

function draw() {
  const el = clear(slot());
  const cur = state.list[state.index];
  const next = state.list[state.index + 1];
  const total = state.list.length;
  const back = h("a", { class: "trail-back", href: state.filter === "action" ? "#/" : `#/?show=${state.filter}`, onclick: () => { state.back = state.done ? null : state.y; } },
    iconSpan("back", 16), h("span", {}, t("portal.trail.back")));
  const where = state.done
    ? h("span", { class: "trail-done" }, iconSpan("check", 16), t("portal.trail.doneShort"))
    : h("span", { class: "trail-pos" }, t("portal.trail.position", { n: String(state.index + 1), total: String(total) }));
  const nextLink = next
    ? h("a", { class: `btn btn-small ${state.done ? "btn-primary" : "btn-secondary"}`, href: next.href, onclick: () => { state.index += 1; state.opened = next; state.done = false; } },
      h("span", {}, t("portal.trail.nextTask")), iconSpan("arrow", 16))
    : null;
  el.appendChild(h("nav", { class: "task-trail", "aria-label": t("portal.trail.label") },
    back, h("span", { class: "trail-title" }, where, h("span", { class: "trail-name" }, workTitle(cur))), nextLink));
}
