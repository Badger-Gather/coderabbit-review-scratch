/* Boot failure states (blank-screen fixes, 4 December 2026).
 *
 * boot.js and door.js ask the server who is signed in before the portal core
 * loads. Until this file, a failure on that path — the `me` call hanging, the
 * server answering 500, the core module itself failing to load — left the bare
 * shell: an empty page with nothing on it and no way forward. These are the
 * states those failures land on instead, drawn with the words bundle the boot
 * already loaded (the portal.boot.* words ship in the public bundle, beside
 * portal.loading). The wording follows the portal's failed-page pattern
 * (app.js › screenFailed): what happened, that nothing was changed, and one
 * way back in. If the bundle itself never arrived, t() still answers with the
 * registered defaults — the words are composed from them at load — so the
 * state is never drawn wordless.
 *
 * The shell carries its own watchdog for the one case this module cannot
 * cover — this module never loading at all (site/portal/index.html). */

import { h, clear } from "../lib/dom.js";
import { t } from "../lib/content.js";

const KINDS = {
  slow: ["portal.boot.slowHeading", "portal.boot.slowBody"],
  failed: ["portal.boot.failedHeading", "portal.boot.failedBody"],
  server: ["portal.boot.serverHeading", "portal.boot.serverBody"],
};

/* The portal is up: the shell's boot watchdog stands down. */
export function markBooted() {
  window.__spillBooted = true;
  if (window.__spillBootWatch) {
    clearTimeout(window.__spillBootWatch);
    window.__spillBootWatch = null;
  }
}

/* Boot could not finish: say what happened, in the portal's words, with a way
 * back in. kind: "slow" (the server never answered), "server" (the server
 * answered with a fault of its own), "failed" (anything else, including the
 * core module failing to load). */
export function bootFailed(kind, ref = "") {
  markBooted();
  const [headingKey, bodyKey] = KINDS[kind] || KINDS.failed;
  const heading = t(headingKey);
  document.body.classList.remove("is-loading");
  const status = document.getElementById("load-status");
  if (status) status.textContent = "";
  const el = document.getElementById("main");
  if (!el) return;
  el.removeAttribute("aria-busy");
  const reload = h("button", { type: "button", class: "btn btn-primary" }, t("portal.reload"));
  reload.addEventListener("click", () => location.reload());
  const title = h("h1", { id: "page-title", tabindex: "-1" }, heading);
  clear(el);
  el.append(title, h("p", {}, t(bodyKey)), h("div", { class: "btn-row" }, reload),
    ...(ref ? [h("p", {}, t("portal.reference", { id: ref }))] : []));
  document.title = `${heading} · ${t("portal.meta.title")}`;
  title.focus();
}
