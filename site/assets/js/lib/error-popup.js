/* Every error, one pop-up (the owner, 17 November 2026): an error used to be drawn at the top of the
 * page or in a small box near the button that was pressed, where it scrolled away or was never seen.
 * Now an error from an action — a failed call, a refused save, a form that would not send — opens
 * this pop-up instead and stays until the person confirms it. Errors queue: one at a time, in the
 * order they arrived, none dropped and none stacked. The words are the error's own, unchanged; only
 * where they appear has changed. Hints under a field stay under the field, so the field can still be
 * found once the pop-up is confirmed. */

import { h, openDialog, closeDialog, announce } from "./dom.js";
import { t } from "./content.js";

const queue = [];
let showing = false;

/* Show an error in the pop-up. `content` is the error's own words: a string, a node, or a list of
 * strings and nodes. Returns a promise that settles once this error has been confirmed; an error
 * still queued when its page is left never settles, like a call from a page that has been left. */
export function errorPopup(content) {
  return new Promise((resolve) => {
    queue.push({ content, resolve });
    if (!showing) next();
  });
}

function next() {
  const item = queue.shift();
  if (!item) { showing = false; return; }
  showing = true;
  const body = h("div", { class: "error-popup-body", id: "error-popup-body" });
  for (const c of [item.content].flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    body.appendChild(c instanceof Node ? c : h("p", {}, String(c)));
  }
  const ok = h("button", { type: "button", class: "btn btn-primary", autofocus: true }, t("home.ann.gotIt"));
  const titleEl = h("h2", { id: "error-popup-title" }, t("errors.popup.title"));
  const d = h("dialog", { class: "error-dialog", role: "alertdialog", "aria-labelledby": "error-popup-title", "aria-describedby": "error-popup-body" },
    h("div", { class: "dialog-head" }, titleEl),
    h("div", { class: "dialog-body" }, body, h("div", { class: "btn-row" }, ok)));
  /* The content editor redraws open dialogs after a publish (edit-layer.js): the frame's own
   * words are read again. The body is the error's own words, and stays as it arrived. */
  d.redraw = () => {
    titleEl.textContent = t("errors.popup.title");
    ok.textContent = t("home.ann.gotIt");
  };
  ok.addEventListener("click", () => closeDialog(d));
  document.body.appendChild(d);
  d.addEventListener("close", () => {
    d.remove();
    item.resolve();
    setTimeout(next, 60);   // a breath between one error and the next, as the announcement pop-ups take
  });
  announce(body.textContent, { assertive: true });
  openDialog(d);
}
