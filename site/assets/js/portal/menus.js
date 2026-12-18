/* Fewer things along the top of a page (the owner, 11 October 2026: "only have the super necessary and frequent ones
 * showed in navigating, move the rest into icons, or filters, or into the more tools options, things like alumni don't
 * need to always be there").
 *
 *   pageMenu   a small button (an icon, or a word and a down chevron) whose panel holds links and actions used now and then.
 *   tabsMore   a row of tabs, the everyday ones shown and the rest behind ⋯; the tab you are on is always shown.
 *
 * Both sit in the same row as the page's other buttons (the button-row rule, ops/a11y.mjs › buttonRows). The panels
 * are the header's own pop-ups (popover.js): Escape closes one, a click outside closes it. */

import { h, t } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { popover } from "./popover.js";

let seq = 0;
const icon = (name, size = 18) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(name, { size, strokeWidth: 2.2 }) });

/* Opens under its button, toward whichever side has room, never past the edge of the screen. */
function fit(panel) {
  panel.style.left = "0"; panel.style.right = "auto";
  const gap = 8, r = panel.getBoundingClientRect();
  if (r.right > innerWidth - gap) { panel.style.left = "auto"; panel.style.right = "0"; }
  const r2 = panel.getBoundingClientRect();
  if (r2.left < gap) { panel.style.right = "auto"; panel.style.left = `${gap - panel.parentElement.getBoundingClientRect().left}px`; }
}

/* items: [{ label, href } | { label, run(btn) } | null], each with an optional icon and `current`. */
export function pageMenu({ label, items, icon: iconName = "dots", text = "", cls = "" }) {
  const id = `page-menu-${++seq}`;
  const btn = text
    ? h("button", { type: "button", class: `btn btn-secondary btn-small menu-btn ${cls}` }, iconName ? icon(iconName, 16) : null, h("span", {}, text), h("span", { class: "menu-caret", "aria-hidden": "true", html: iconSvg("chevronDown", { size: 14, strokeWidth: 2.4 }) }))
    : h("button", { type: "button", class: `tool-btn menu-btn ${cls}`, "aria-label": label, "data-tip": label }, icon(iconName, 20));
  const list = items.filter(Boolean);
  const panel = h("div", { class: "popover menu-panel page-menu", id, role: "group", "aria-label": label },
    h("ul", {}, list.map((it) => h("li", {}, it.href
      ? h("a", { class: "menu-item", href: it.href, "aria-current": it.current ? "page" : undefined }, it.icon ? icon(it.icon) : null, h("span", {}, it.label))
      : h("button", { type: "button", class: "menu-item", "data-run": "" }, it.icon ? icon(it.icon) : null, h("span", {}, it.label))))));
  const ctl = popover(panel, [btn], { onOpen: () => { fit(panel); const f = panel.querySelector("a, button"); if (f) f.focus(); } });
  panel.addEventListener("click", (e) => {
    const el = e.target.closest("a, button");
    if (!el) return;
    ctl.close(!el.matches("a"));
    if (el.matches("button")) {
      const it = list[[...panel.querySelectorAll(".menu-item")].indexOf(el)];
      if (it && it.run) it.run(btn);
    }
  });
  if (list.some((it) => it.current)) btn.classList.add("is-here");
  return h("div", { class: "tool page-menu-wrap" }, btn, panel);
}

/* tabs: [{ id, label, href, more?: true }]. The ones marked `more` go behind ⋯ unless one of them is the current tab.
 * A page's views (the owner, 16 October 2026: "This 3 tier set up doesn't feel cohesive enough, and not intentionally
 * designed"): one strip of underlined words on the band, straight under the title, so the section's places, the title
 * and the page's views read top to bottom as one heading. `extra` (Send Reminders, Upload ▾, the test SPILL) sits at
 * the strip's far end; `moreItems` (menu items, as pageMenu takes them) join the hidden tabs behind ⋯. Put the strip
 * first among page()'s children; ui.js › fitBand ends the band under it. */
export function tabsMore({ label, tabs, active, cls = "tab-bar", extra = [], moreItems = [] }) {
  const shown = tabs.filter((x) => !x.more || x.id === active);
  const rest = [...tabs.filter((x) => x.more && x.id !== active).map((x) => ({ label: x.label, href: x.href })), ...moreItems.filter(Boolean)];
  const tools = extra.filter(Boolean);
  return h("div", { class: "tabs-row view-tabs" },
    h("nav", { class: cls, "aria-label": label },
      h("ul", {}, shown.map((x) => h("li", {}, h("a", { href: x.href, "aria-current": x.id === active ? "page" : undefined }, x.label))))),
    rest.length ? pageMenu({ label: t("portal.menu.moreTabs", { what: label }), items: rest }) : null,
    tools.length ? h("div", { class: "view-tabs-tools" }, tools) : null);
}
