/* The backdrop that shades identifying details behind an editor's own text, in the two tiers
 * site/shared/highlight.mjs reports: tier 1 "matched" (the warning tint) and tier 2 "might be"
 * (a lighter tint with a dashed underline) — styles in portal.css. Used by the coordinator's
 * screened-text editor and the supporter's response editor (practice included, which shares
 * that editor). The textarea is the same element with the same value, save and validation;
 * only a wrapper and a backdrop are added around and behind it, and a one-line legend naming
 * the tiers when the caller passes labels. The backdrop is aria-hidden and takes no presses;
 * screen readers read the editor, as before.
 *
 * Paints are coalesced onto the next animation frame, so a keystroke never waits on the
 * matching; the backdrop copies the editor's computed type and padding, and is kept in step
 * on scroll and on resize (these editors grow with their text, and step panels hide and
 * show them), including the narrowing when the editor grows its own scrollbar.
 *
 * A caller may pass `marks`: a function (text) => [{start, end, cls}] (or null for the
 * default tier shading) that paints its own regions instead — the auto-fill bar uses it to
 * add the kept outline and the changed style. Without it, the shading is exactly as before.
 * The return also carries `repaint`, the same coalesced schedule the input listener uses. */

import { h } from "./dom.js";
import { highlightSpans } from "/shared/highlight.mjs";

export function shadeEditor(ta, { names = [], labels = null, marks = null } = {}) {
  const inner = h("div", { class: "hl-shade-in" });
  const shade = h("div", { class: "hl-shade", "aria-hidden": "true" }, inner);
  const wrap = h("div", { class: "hl-editor" }, shade);
  ta.replaceWith(wrap);
  wrap.appendChild(ta);

  let queued = false;
  const paint = () => {
    queued = false;
    const nodes = [];
    let last = 0;
    const provided = marks ? marks(ta.value) : null;
    const list = provided || highlightSpans(ta.value, { names }).map((s) => ({ start: s.start, end: s.end, cls: `hl-${s.tier}` }));
    for (const s of list) {
      if (s.start < last) continue;
      if (s.start > last) nodes.push(document.createTextNode(ta.value.slice(last, s.start)));
      nodes.push(h("mark", { class: s.cls }, ta.value.slice(s.start, s.end)));
      last = s.end;
    }
    if (last < ta.value.length) nodes.push(document.createTextNode(ta.value.slice(last)));
    inner.replaceChildren(...nodes);
    sync();
  };
  const schedule = () => {
    if (!queued) { queued = true; requestAnimationFrame(paint); }
  };
  const sync = () => {
    const cs = getComputedStyle(ta);
    const px = (v) => parseFloat(v) || 0;
    inner.style.font = cs.font;
    inner.style.lineHeight = cs.lineHeight;
    inner.style.letterSpacing = cs.letterSpacing;
    /* The backdrop's words must land exactly under the editor's: its padding is the editor's
     * border plus padding, and when the editor grows a scrollbar its text narrows by that
     * much, so the backdrop narrows the same way. */
    const bar = Math.max(0, ta.offsetWidth - ta.clientWidth - px(cs.borderLeftWidth) - px(cs.borderRightWidth));
    inner.style.padding = `${px(cs.borderTopWidth) + px(cs.paddingTop)}px ${px(cs.borderRightWidth) + px(cs.paddingRight) + bar}px ${px(cs.borderBottomWidth) + px(cs.paddingBottom)}px ${px(cs.borderLeftWidth) + px(cs.paddingLeft)}px`;
    shade.style.height = `${ta.offsetHeight}px`;
    shade.scrollTop = ta.scrollTop;
    shade.scrollLeft = ta.scrollLeft;
  };
  ta.addEventListener("input", schedule);
  ta.addEventListener("scroll", sync);
  new ResizeObserver(() => { sync(); schedule(); }).observe(ta);
  paint();

  const legend = labels ? h("p", { class: "hl-legend small muted" },
    h("span", { class: "hl-key" }, h("span", { class: "hl-swatch hl-1" }), labels.matched),
    h("span", { class: "hl-key" }, h("span", { class: "hl-swatch hl-2" }), labels.maybe)) : null;
  return { wrap, legend, repaint: schedule };
}
