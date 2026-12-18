import { h } from "./dom.js";
import { toHtml } from "/shared/markup.mjs";
import { iconSvg, ICON_KEYS } from "/shared/icons.mjs";
import { collectionSvg } from "./process-vector.js";
import { installMotion } from "./process-motion.js";
const disposers = new WeakMap();
export function disposeProcess(body) { disposers.get(body)?.(); disposers.delete(body); }
/* Every editable list entry retains its order and icon; only a five-entry list has the delivery illustration. */
export function mountProcess(body, { steps, safetyHtml }) {
  const items = (Array.isArray(steps) ? steps : []).filter(it => it && (it.title || it.text));
  const root = h("div", { class: "how-a how-a-original", "data-edit-list": "home.process.steps" });
  const split = items.length === 5 && items.every((it,i) => it.icon === ["send","shield","users","star","mail"][i]);
  const list = h("ol", { class: "a-process panel-cards panel-steps" }, items.slice(0, split ? 4 : items.length).map((step,i) =>
    h("li", { class: `a-stage panel-card tone-${i%4}` },
      h("span", { class: "panel-card-icon", "aria-hidden": "true", html: iconSvg(ICON_KEYS.includes(step.icon) ? step.icon : "star", { size:24,strokeWidth:2 }) }),
      step.title ? h("h2", { class:"panel-card-title" }, step.title) : null,
      step.text ? h("div", { class:"a-original-text",html:toHtml(step.text) }) : null)));
  if (items.length) root.append(list);
  if (split) {
    const final=items[4];
    root.append(h("ol", { class:"a-delivery-list",start:5 }, h("li", { class:"a-delivery" },
      h("div", { class:"a-delivery-words" },h("div", { class:"a-delivery-heading" },
        h("span", { class:"a-final-number","aria-hidden":"true" },"5"),
        final.title ? h("h2", {}, final.title) : null),
        final.text ? h("div",{class:"a-original-text",html:toHtml(final.text)}) : null),
      h("div", {class:"a-collection","aria-hidden":"true",html:collectionSvg()}))));
  }
  body.append(root);
  if (safetyHtml) body.append(h("aside", {class:"how-uhs"},
    h("span",{class:"how-uhs-mark","aria-hidden":"true"},
      h("span",{class:"how-uhs-icon how-uhs-peers",html:iconSvg("users",{size:24,strokeWidth:2})}),
      h("span",{class:"how-uhs-icon how-uhs-heart",html:iconSvg("heart",{size:24,strokeWidth:2})})),
    h("div",{class:"how-uhs-words","data-md":"home.process.safety",html:safetyHtml})));
  disposers.set(body,installMotion(body));
}
