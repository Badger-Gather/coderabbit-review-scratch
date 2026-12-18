/* The welcome pop-up (the owner, 24 November 2026, from the previews he approved): the first thing
 * the portal shows on Today. The band holds only the logo — at the bigger size he chose — and the
 * one headline; the body leads with the person's greeting and their role's line, then one tappable
 * row for each place their role can go, each row jumping straight there and closing the pop-up.
 *
 * It shows on sign-in until the person ticks "Don't show this again" and closes it; that choice is
 * kept on their record (netlify/actions/staff.mjs › me.welcome.dismiss), not in this browser, so it
 * follows them to any device. Without the tick it may show again on a later sign-in.
 *
 * The rows are the portal's own navigation (shell.js › SECTIONS and MORE), so they follow the
 * person's real access rather than a fixed list. Two of the navigation's own items are left out, as
 * the approved previews left them out: the People overview (tucked behind ⋯ in the navigation too)
 * and My Forms — the person's own onboarding paperwork, which Today already lays out as the
 * readiness checklist. */

import { h, openDialog, closeDialog } from "../lib/dom.js";
import { t } from "../lib/content.js";
import { call } from "../lib/api.js";
import { wave } from "../lib/waves.js";
import { stageLogo } from "../lib/logo-motion.js";
import { iconSvg } from "/shared/icons.mjs";
import { SECTIONS, sectionItems, moreItems, hrefOf } from "./shell.js";

/* The picture each section item's row carries, by its copy key. The More list's items name their own. */
const ICONS = {
  "portal.nav.queue": "inbox", "portal.nav.triage": "quote", "portal.nav.leadership": "flag",
  "portal.nav.assignments": "inbox", "portal.nav.applicants": "user", "portal.nav.advancementReview": "star",
  "portal.nav.membership": "clipboard", "portal.nav.directory": "users", "portal.nav.practiceAdmin": "flask", "portal.nav.coverage": "calendar",
  "portal.nav.practice": "flask", "portal.nav.localResources": "globe", "portal.nav.trainingSessions": "calendar",
  "portal.nav.setup": "gear",
};

/* The role lines are the owner's own words (24 November 2026), one per role. A person with several
 * roles hears the highest one's — the same order the account page's role badge follows (shell.js). */
const ROLE_LINES = {
  admin: "portal.welcome.role.admin",
  associate_director: "portal.welcome.role.associate_director",
  response_coordinator: "portal.welcome.role.response_coordinator",
  membership_coordinator: "portal.welcome.role.membership_coordinator",
  operations_coordinator: "portal.welcome.role.operations_coordinator",
  technical_coordinator: "portal.welcome.role.technical_coordinator",
  supporter: "portal.welcome.role.supporter",
};
const ROLE_ORDER = ["associate_director", "response_coordinator", "membership_coordinator", "operations_coordinator", "technical_coordinator"];

export function welcomeRoleKey(me) {
  if (me.master || me.admin) return "admin";
  const roles = me.roles || [];
  for (const r of ROLE_ORDER) if (roles.includes(r)) return r;
  return "supporter";
}

/* One row per place this person can go: Today, their SPILLs and People pages in the navigation's own
 * order, then the More list, then Your Account. */
export function welcomeRows(ctx) {
  const rows = [{ label: t("portal.today.title"), href: "#/", icon: "sun" }];
  for (const s of SECTIONS) {
    if (s.id === "today") continue;
    for (const i of sectionItems(ctx, s)) {
      if (i.more || i.key === "portal.nav.myforms") continue;
      rows.push({ label: t(i.key), href: hrefOf(ctx, i), icon: ICONS[i.key] || "star" });
    }
  }
  for (const i of moreItems(ctx)) { const href = hrefOf(ctx, i); if (rows.some((r) => r.href === href)) continue; rows.push({ label: t(i.key), href, icon: i.icon || "star" }); }
  rows.push({ label: t("portal.account.page"), href: "#/account", icon: "user" });
  return rows;
}

/* Ask for the welcome pop-up. Pop-ups here are never stacked (lib/announcements.js keeps the
 * same rule for its own): if another pop-up is up when the welcome is asked for — the
 * announcements pass can open one, the Testing Mode pop-up first of all, in the moment while
 * the "Show the welcome message again" button's restore is still on its way back — the welcome
 * stands behind it and opens when it closes, one after another, instead of landing on top of
 * it and leaving it waiting underneath for when the welcome closes. A slow re-check rides
 * along in case the other pop-up ever goes without its close event being heard. */
export function showWelcome(ctx) {
  const open = document.querySelector("dialog[open]");
  if (open) {
    if (open.hasAttribute("data-welcome")) return null;   // the welcome itself is already up
    let went = false;
    const go = () => { if (!went) { went = true; showWelcome(ctx); } };
    open.addEventListener("close", go, { once: true });
    setTimeout(go, 1000);
    return null;
  }
  return drawWelcome(ctx);
}

function drawWelcome(ctx) {
  const me = ctx.me;
  const first = String((me.person && (me.person.preferredName || me.person.name)) || "").trim().split(/\s+/)[0];
  const rows = welcomeRows(ctx);
  const noshow = h("input", { type: "checkbox" });
  const closeX = h("button", { type: "button", class: "icon-btn ann-close", "aria-label": t("portal.close"), onclick: () => closeDialog(dialog) },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("close", { size: 22 }) }));
  const headlineEl = h("h2", {}, t("portal.welcome.headline"));
  const hiEl = h("p", { class: "welcome-hi" }, t("portal.welcome.greeting", { name: first }));
  const roleEl = h("p", { class: "welcome-role" }, t(ROLE_LINES[welcomeRoleKey(me)]));
  const leadinEl = h("p", { class: "welcome-leadin" }, t("portal.welcome.leadin"));
  const navEl = h("nav", { class: "welcome-list", "aria-label": t("portal.nav.label") },
    rows.map((r, i) => h("a", { class: "welcome-row", href: r.href, onclick: () => closeDialog(dialog) },
      h("span", { class: "welcome-ic tone-" + (i % 4), "aria-hidden": "true", html: iconSvg(r.icon, { size: 21, strokeWidth: 2 }) }),
      h("span", { class: "welcome-label" }, r.label),
      h("span", { class: "welcome-chev", "aria-hidden": "true", html: iconSvg("chevron", { size: 18, strokeWidth: 2.4 }) }))));
  const noshowSpan = h("span", {}, t("portal.welcome.noshow"));
  const closeBtn = h("button", { type: "button", class: "btn btn-primary", autofocus: true, onclick: () => closeDialog(dialog) }, t("portal.close"));
  const dialog = h("dialog", { class: "ann-dialog welcome-dialog" + (rows.length > 6 ? " welcome-wide" : ""), "data-welcome": "" },
    closeX,
    h("div", { class: "ann-top" },
      h("div", { class: "ann-hero" },
        h("img", { class: "ann-logo", src: "/assets/img/logo-wide-480.webp",
          srcset: "/assets/img/logo-wide-240.webp 240w, /assets/img/logo-wide-288.webp 288w, /assets/img/logo-wide-480.webp 480w, /assets/img/logo-wide-720.webp 720w",
          sizes: "200px", alt: "", width: "240", height: "164", decoding: "async" }),
        headlineEl),
      wave("ann-wave")),
    h("div", { class: "ann-inner" },
      hiEl,
      roleEl,
      leadinEl,
      navEl,
      h("div", { class: "welcome-foot" },
        h("label", { class: "welcome-noshow" }, noshow, noshowSpan),
        closeBtn)));
  /* The content editor redraws open dialogs after a publish (edit-layer.js): every line is
   * read again, the rows' labels included. The tick in the box is the person's, untouched. */
  dialog.redraw = () => {
    headlineEl.textContent = t("portal.welcome.headline");
    hiEl.textContent = t("portal.welcome.greeting", { name: first });
    roleEl.textContent = t(ROLE_LINES[welcomeRoleKey(me)]);
    leadinEl.textContent = t("portal.welcome.leadin");
    navEl.setAttribute("aria-label", t("portal.nav.label"));
    const fresh = welcomeRows(ctx);
    navEl.querySelectorAll(".welcome-label").forEach((span, i) => { if (fresh[i]) span.textContent = fresh[i].label; });
    noshowSpan.textContent = t("portal.welcome.noshow");
    closeBtn.textContent = t("portal.close");
    closeX.setAttribute("aria-label", t("portal.close"));
  };
  /* However it closes — Close, the X, Escape, a click on the backdrop, or a row taking the person
   * somewhere — a ticked box is written to their record before the pop-up goes. */
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (noshow.checked) {
      me.welcomeDismissed = true;
      call("me.welcome.dismiss").catch(() => {});
    }
  });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) closeDialog(dialog); });
  document.body.append(dialog);
  stageLogo(dialog.querySelector(".ann-logo"));
  openDialog(dialog);
  return dialog;
}

/* Shown once a visit, from Today (portal/app.js). Announcements go first: they open a moment after
 * sign-in, so the welcome waits a breath and stands aside if one is up — it will show on a later
 * sign-in instead. It also stands aside if the person has already left Today. */
export function maybeShowWelcome(ctx) {
  if (!ctx.me || ctx.me.welcomeDismissed) return;
  setTimeout(() => {
    if (ctx.me.welcomeDismissed) return;
    if ((location.hash.replace(/^#/, "") || "/").split("?")[0] !== "/") return;
    if (document.querySelector("dialog[open]")) return;
    showWelcome(ctx);
  }, 900);
}
