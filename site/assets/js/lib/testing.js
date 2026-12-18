/* Testing mode in the browser (netlify/lib/testing.mjs is the server side): the notice on every page
 * while it is on, and the "Add a note" button for anyone signed in, which saves a review note with
 * the page and view it was written on. The server decides whether testing is on and who may leave a
 * note; this only draws what it is told. Nothing here is stored in the browser. */

import { call } from "./api.js";
import { t, errorText, errorTextRef } from "./content.js";
import { h, announce, openDialog, closeDialog } from "./dom.js";
import { errorPopup } from "./error-popup.js";

/* The page address without a private-link token. */
export function pageForNote() {
  return `${location.pathname}${location.hash.replace(/#t=[A-Za-z0-9_-]+/, "#t=…")}`;
}

export function noteButton(view = () => "") {
  const b = h("button", { type: "button", class: "btn btn-small btn-secondary testing-note-btn" }, t("testing.note.button"));
  b.addEventListener("click", () => openNote(b, typeof view === "function" ? view() : view));
  return b;
}

export function openNote(opener, view = "") {
  const text = h("textarea", { id: "testing-note-text", rows: 5, maxlength: 4000 });
  const out = h("div", { "aria-live": "polite" });
  const save = h("button", { type: "submit", class: "btn btn-primary" }, t("testing.note.save"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
  const form = h("form", { class: "dialog-body stack" },
    h("p", { class: "help" }, t("testing.note.help")),
    h("div", { class: "field" }, h("label", { for: "testing-note-text" }, t("testing.note.label")), text),
    h("div", { class: "btn-row btn-row-end" }, cancel, save), out);
  const d = h("dialog", { class: "testing-note", "aria-labelledby": "testing-note-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "testing-note-title" }, t("testing.note.heading"))), form);
  cancel.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!text.value.trim()) { text.focus(); return; }
    save.disabled = true;
    try {
      await call("testing.note", { text: text.value, page: pageForNote(), view: String(view || "").slice(0, 160) }, { persistent: true });
      closeDialog(d);
      announce(t("testing.note.saved"));
      if (opener) {
        const done = h("span", { class: "testing-note-done small", role: "status" }, t("testing.note.saved"));
        opener.after(done);
        setTimeout(() => done.remove(), 5000);
      }
    } catch (err) {
      errorPopup(errorTextRef(err));
    } finally { save.disabled = false; }
  });
  document.body.appendChild(d);
  openDialog(d, opener);
  text.focus();
}

/* The public pages' notice. Signed-in visitors (a master admin, or anyone with a portal session) also
 * get "Add a note" and, with testing.manage, a link to the testing tools. */
export async function publicTestingBar(bundle, { view = () => "" } = {}) {
  const old = document.getElementById("testing-bar");
  if (old) old.remove();
  if (!bundle || !bundle.testing || !bundle.testing.on) return null;
  const actions = h("span", { class: "testing-bar-actions" });
  const bar = h("div", { class: "testing-bar", id: "testing-bar", role: "note" }, h("span", { class: "testing-bar-text" }, t("testing.banner.public")), actions);
  const skip = document.querySelector(".skip-link");
  if (skip) skip.after(bar); else document.body.prepend(bar);
  try {
    const me = await call("me");
    actions.appendChild(noteButton(view));
    if ((me.caps || []).includes("testing.manage")) actions.appendChild(h("a", { class: "btn btn-small btn-secondary", href: "/portal/#/testing" }, t("testing.banner.tools")));
  } catch { /* not signed in: the notice alone */ }
  return bar;
}
