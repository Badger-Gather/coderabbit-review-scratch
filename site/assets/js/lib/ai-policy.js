/* The AI policy pop-up (the owner, 9 October 2026: "Written by students. Reviewed by students." … "It should
 * be a pop up"), opened from a quiet link on the homepage and on the private response page. Its words are the
 * editable panel.ai.* keys; "#ai-policy" in the address opens it too. */

import { t, value } from "./content.js";
import { h, openDialog, closeDialog } from "./dom.js";
import { iconSvg, ICON_KEYS } from "/shared/icons.mjs";
import { toHtml } from "/shared/markup.mjs";

let dialog = null;
let hashOpened = false;
let listening = false;   // "#ai-policy" opens it once, not on every redraw

function points() {
  const items = (value("panel.ai.points") || []).filter((it) => it && (it.title || it.text));
  return h("ul", { class: "ai-points", "data-edit-list": "panel.ai.points" }, items.map((it) => h("li", { class: "ai-point" },
    h("span", { class: "ai-point-icon", "aria-hidden": "true", html: iconSvg(ICON_KEYS.includes(it.icon) ? it.icon : "check", { size: 24, strokeWidth: 2 }) }),
    h("div", { class: "ai-point-words" },
      it.title ? h("h3", {}, it.title) : null,
      it.text ? h("div", { html: toHtml(it.text) }) : null))));
}

function build() {
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("panel.close"), html: iconSvg("close", { size: 22 }) });
  const d = h("dialog", { class: "ai-dialog", "aria-labelledby": "ai-policy-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "ai-policy-title" }, t("panel.ai.title")), close),
    h("div", { class: "dialog-body" }, points()));
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });   // a click outside the box
  document.body.appendChild(d);
  return d;
}

export function openAiPolicy(opener) {
  if (dialog) dialog.remove();   // drawn fresh, so edited words show
  dialog = build();
  openDialog(dialog, opener);
}

/* The quiet link that opens it ("Our AI policy"), styled like the links around it (owner, 10 Oct 2026: under the
 * send button beside "Is this confidential?", at the foot of the private response page, "less noticeable"). */
export function aiPolicyLink() {
  const b = h("button", { type: "button", class: "ai-link", "aria-haspopup": "dialog" }, t("panel.ai.openHint"));
  b.addEventListener("click", () => openAiPolicy(b));
  if (location.hash === "#ai-policy" && !hashOpened) { hashOpened = true; queueMicrotask(() => openAiPolicy(b)); }
  if (!listening) {
    listening = true;
    // A link to "#ai-policy" on the same page opens it too.
    window.addEventListener("hashchange", () => { if (location.hash === "#ai-policy") openAiPolicy(document.querySelector(".ai-link")); });
  }
  return b;
}
