import { h } from "./dom.js";
/* Decorative shapes accompany a real status; they never claim measured progress or receive focus. */
export const loadingState = (text, tag = "p", cls = "") => h(tag, { class:`loading-state ${cls}`, role:"status" },
  h("span", {}, text), h("span", {class:"loading-shape","aria-hidden":"true"}));

/* A list on its way: the status item first (its words are the announcement), then shape-only items of
 * the same size, so the list holds about the height of the first screen of what is coming instead of
 * one item's height. The shapes say nothing and are hidden from assistive technology. */
export const loadingItems = (text, count = 3, tag = "li") => {
  const items = [loadingState(text, tag)];
  for (let i = 1; i < count; i++) items.push(h(tag, { class: "loading-state is-shape", "aria-hidden": "true" },
    h("span", { class: "loading-shape", "aria-hidden": "true" })));
  return items;
};
