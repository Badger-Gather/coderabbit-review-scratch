/* The floating ? (the owner, 19 October 2026: "add a floating question mark button on the bottom where someone can click
 * on it when they are a certain function of feature and don't know how to use it, so they can click and access the
 * related tutorial right away"). Bottom right of every signed-in page, stacked on top of the Safety Exit
 * in its corner — above the editing pencil when there is one (portal.css).
 *
 * Which tutorials go with the page is each tutorial's `pages` (tutorials.js), among those this person sees (help.js ›
 * tutorialsFor). One: pressing it starts that tutorial at once, and its label says which. Several: a short list of them.
 * None: Show Me Around and Help & Tutorials. It is gone while a tutorial runs (the practice copy is on screen), and
 * while the page's text is being edited (portal.css). Drawn by shell.js: mounted with the header, marked on every page. */

import { h, t } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { inSandbox } from "../lib/api.js";
import { tutorialsFor, startTutorial, iconOf } from "./help.js";
import { titleKey } from "./tutorials.js";

const fab = { wrap: null, btn: null, menu: null, ctx: null, related: [] };
const titleOf = (x) => (x.live ? t("help.tour.title") : t(titleKey(x)));
const icon = (name, size = 18) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(name, { size, strokeWidth: 2.2 }) });

export function mountHelpFab(ctx) {
  if (fab.wrap) fab.wrap.remove();
  fab.wrap = null;
  document.body.classList.remove("has-help-fab");
  if (!ctx.me) return;
  fab.ctx = ctx;
  fab.btn = h("button", { type: "button", class: "help-fab" }, icon("help", 26));
  fab.menu = h("div", { class: "help-fab-menu", id: "help-fab-menu", role: "group", "aria-labelledby": "help-fab-head", hidden: true });
  fab.wrap = h("div", { class: "help-fab-wrap", hidden: true }, fab.menu, fab.btn);
  fab.btn.addEventListener("click", () => {
    if (fab.related.length === 1) { close(false); startTutorial(fab.ctx, fab.related[0].id, fab.btn); return; }
    if (fab.menu.hidden) open(); else close(false);
  });
  fab.wrap.addEventListener("keydown", (e) => { if (e.key === "Escape" && !fab.menu.hidden) { e.preventDefault(); e.stopPropagation(); close(true); } });
  document.body.appendChild(fab.wrap);
  document.body.classList.add("has-help-fab");
}

/* Each page change: what the button offers here, and whether it shows at all. */
export function markHelpFab(ctx, _path) {
  if (!fab.wrap) return;
  close(false);
  const where = location.hash.replace(/^#/, "") || "/";
  fab.related = inSandbox() ? [] : tutorialsFor(ctx).filter((x) => (x.pages || []).some((re) => re.test(where)))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
  fab.wrap.hidden = inSandbox();
  const one = fab.related.length === 1;
  const label = one ? t("help.fab.one", { title: titleOf(fab.related[0]) }) : t("help.fab.label");
  fab.btn.setAttribute("aria-label", label);
  fab.btn.dataset.tip = label;
  if (one) { fab.btn.removeAttribute("aria-expanded"); fab.btn.removeAttribute("aria-controls"); }
  else { fab.btn.setAttribute("aria-expanded", "false"); fab.btn.setAttribute("aria-controls", fab.menu.id); }
}

function open() {
  const go = (x) => {
    const b = h("button", { type: "button", class: "help-fab-item" }, icon(x.live ? "compass" : iconOf(x)), h("span", {}, titleOf(x)));
    b.addEventListener("click", () => { close(false); startTutorial(fab.ctx, x.id, fab.btn); });
    return h("li", {}, b);
  };
  const tour = fab.related.some((x) => x.live) ? [] : [go({ id: "tour", live: true })];
  fab.menu.replaceChildren(
    h("p", { class: "help-fab-head", id: "help-fab-head" }, t("help.fab.label")),
    fab.related.length ? h("ul", {}, fab.related.map(go)) : h("p", { class: "help-fab-none muted small" }, t("help.fab.none")),
    h("ul", { class: "help-fab-more" }, ...tour,
      h("li", {}, h("a", { class: "help-fab-item", href: "#/help" }, icon("book"), h("span", {}, t("portal.help.center"))))));
  fab.menu.hidden = false;
  fab.btn.setAttribute("aria-expanded", "true");
  const first = fab.menu.querySelector("button, a");
  if (first) first.focus();
}

function close(focus) {
  if (!fab.menu || fab.menu.hidden) return;
  fab.menu.hidden = true;
  if (fab.btn.hasAttribute("aria-expanded")) fab.btn.setAttribute("aria-expanded", "false");
  if (focus) fab.btn.focus();
}

// A click anywhere else closes the list, and so does following its Help & Tutorials link.
document.addEventListener("click", (e) => { if (fab.wrap && (!fab.wrap.contains(e.target) || e.target.closest(".help-fab-menu a"))) close(false); });
/* A field with the keyboard up (phones, tablets): the ? steps aside, as the pencil does (portal.css). */
const typing = (e) => {
  const el = e.target;
  const field = el && el.matches && el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable]");
  document.body.classList.toggle("help-fab-typing", e.type === "focusin" && !!field);
};
document.addEventListener("focusin", typing);
document.addEventListener("focusout", typing);
