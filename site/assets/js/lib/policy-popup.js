/* Privacy, Terms of Use and Accessibility as pop-ups over whatever page you're on (the owner, 16 October 2026: "I also
 * want the privacy, terms, and accessiblity notices to be pop ups and not their own seperate pages"). Every link to
 * one opens it here: the footers, "#privacy" in published text, /privacy/ in an email. A direct visit to
 * /privacy/ and the rest draws the policy as its own page (info.js); /#privacy on the homepage opens the
 * pop-up here, and /privacy/?edit=1 and the rest are still where their words are edited. The words are the same as before (lib/info-pages.js › policyText); the look is the announcement pop-ups':
 * the page's icon and title on a pastel band with a soft wave. A click with a modifier key opens the address, as a
 * link does. */

import { h, openDialog, closeDialog } from "./dom.js";
import { t } from "./content.js";
import { iconSvg } from "/shared/icons.mjs";
import { INFO_PAGES, infoPageForPath } from "/shared/pages.mjs";
import { wave } from "./waves.js";

export const POLICY_IDS = INFO_PAGES.filter((p) => p.policy).map((p) => p.id);

/* The policy a link leads to, or null. */
export function policyFor(a) {
  if (!a || !a.getAttribute) return null;
  const href = a.getAttribute("href") || "";
  if (href.startsWith("#")) return POLICY_IDS.includes(href.slice(1)) ? href.slice(1) : null;
  if (a.origin !== location.origin) return null;
  const p = infoPageForPath(a.pathname);
  return p && p.policy ? p.id : null;
}

export async function openPolicy(id, { opener = null } = {}) {
  if (!POLICY_IDS.includes(id)) return null;
  const { policyText, pageIcon } = await import("./info-pages.js");
  document.querySelectorAll("dialog.policy-dialog").forEach((x) => closeDialog(x));
  const close = h("button", { type: "button", class: "icon-btn policy-close", "aria-label": t("panel.policy.close"), html: iconSvg("close", { size: 22 }) });
  const title = h("h2", { id: "policy-title" }, t(`panel.${id}.title`));
  const inner = h("div", { class: "policy-inner" }, policyText(id));
  const d = h("dialog", { class: `policy-dialog policy-${id}`, "aria-labelledby": "policy-title" },
    h("div", { class: "policy-top" },
      h("div", { class: "policy-hero" },
        h("span", { class: "policy-icon", "aria-hidden": "true", html: iconSvg(pageIcon(id), { size: 26, strokeWidth: 2 }) }),
        title,
        close),
      wave("policy-wave")),
    inner);
  // The page editor draws it again with the draft (edit-layer.js › redrawPopups), so every word in it can be clicked.
  d.redraw = () => {
    title.textContent = t(`panel.${id}.title`);
    close.setAttribute("aria-label", t("panel.policy.close"));
    inner.replaceChildren(...[policyText(id)].flat());
  };
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });   // a click on the dimmed page around it
  d.addEventListener("close", () => {
    d.remove();
    if (location.hash === `#${id}`) history.replaceState(history.state, "", location.pathname + location.search);
  });
  document.body.appendChild(d);
  openDialog(d, opener);
  return d;
}

/* Every policy link on the page opens the pop-up instead (not while the page's words are being edited). Once per page. */
export function wirePolicyLinks() {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (document.body.classList.contains("edit-on")) return;
    const a = e.target.closest && e.target.closest("a[href]");
    const id = policyFor(a);
    if (!id) return;
    e.preventDefault();
    openPolicy(id, { opener: a });
  });
}

/* For the page editor: each policy as a view in its list, opening the pop-up itself (the owner, 16 October 2026: "the
 * new pop ups on the public page aren't editable"). Its words are then clicked like the page's. */
export function policyStates() {
  return POLICY_IDS.map((id) => ({ id: `policy-${id}`, labelKey: "editor.onpage.homeState.popup", labelVars: () => ({ name: t(`panel.${id}.title`) }),
    show: () => openPolicy(id) }));
}

/* An address that asks for one (/#privacy on the homepage): open it, once the page has its words. */
export function openPolicyFromAddress() {
  const id = location.hash.slice(1);
  return POLICY_IDS.includes(id) ? openPolicy(id) : null;
}
