/* The Safety Exit button: it is in every page's shell as an ordinary link (styled by base.css), so
 * with no JavaScript at all it still goes where it points — the destination the build shipped,
 * which is the setting's default. With JavaScript, this module:
 *
 *   - aims the link at the destination the public bundle carries (the Safety Exit destination
 *     setting; the shared rule for a usable one is /shared/safety-exit.mjs), from this tab's
 *     cached bundle at once and from the fresh bundle when it lands;
 *   - on a press, or on Shift three times in quick succession, opens the destination in a new
 *     tab and replaces this page with it (location.replace), so the Back button does not come
 *     back here; it also tries to close this tab, which a browser allows only for a tab a page
 *     opened itself — the replacement is what guarantees the exit (the UHS quick-exit shape);
 *   - stands the page's unsaved-changes guards (the write-in form, the content editor) down for
 *     this one navigation, so leaving never asks first;
 *   - stays clickable over every pop-up: it is kept on top (lib/on-top.js), so while a modal
 *     dialog is open the link lives inside the topmost one — the one place a press can always
 *     land — and comes back out when the pop-up closes. No pop-up can cover it or take its press.
 *
 * Nothing about a press is sent anywhere or written down: this module reports nothing. */

import { cachedBundle, loadBundle } from "./api.js";
import { t } from "./content.js";
import { keepOnTop } from "./on-top.js";
import { safetyExitDestination } from "/shared/safety-exit.mjs";

const link = document.querySelector(".safety-exit");

/* A modal pop-up makes everything outside it inert, this link included — so the exit is kept on
 * top, over every pop-up there is (lib/on-top.js, `everywhere`): leaving never waits for a pop-up
 * to close first. */
if (link) keepOnTop(link, { everywhere: true });
let destination = safetyExitDestination(link && link.getAttribute("href"));

function aim(bundle) {
  /* The label is website text (panel.safetyExit): the shell carries the default for the
   * no-JavaScript moment, and the published words replace it whenever a bundle lands. */
  if (link) { const label = link.querySelector("span"); if (label) label.textContent = t("panel.safetyExit"); }
  if (!bundle || !bundle.safetyExit) return;
  destination = safetyExitDestination(bundle.safetyExit.url);
  if (link) link.setAttribute("href", destination);
}
aim(cachedBundle());
loadBundle().then(aim, () => {});

/* The guards speak through beforeunload's preventDefault and returnValue. Both are ignored while
 * we leave; if we are somehow still here a moment later, they are put back as they were. */
function standDownGuards() {
  const proto = Event.prototype;
  const prevent = proto.preventDefault;
  const slot = Object.getOwnPropertyDescriptor(proto, "returnValue");
  proto.preventDefault = function () {
    if (this && this.type === "beforeunload") return;
    return prevent.apply(this, arguments);
  };
  if (slot && slot.set) Object.defineProperty(proto, "returnValue", { ...slot, set() { /* leaving does not ask */ } });
  setTimeout(() => {
    proto.preventDefault = prevent;
    if (slot) Object.defineProperty(proto, "returnValue", slot);
  }, 1500);
}

let leaving = false;
function leave() {
  if (leaving) return;
  leaving = true;
  standDownGuards();
  window.open(destination, "_blank");
  window.location.replace(destination);
  try { window.close(); } catch { /* a tab the page did not open stays open — on the destination */ }
}

/* Capture phase on the window — ahead of every handler the page itself put on the click — so the
 * exit is the one thing a press on it can mean, even with a half-written SPILL on the page. */
window.addEventListener("click", (e) => {
  const a = e.target && e.target.closest ? e.target.closest("a.safety-exit") : null;
  if (!a) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  leave();
}, true);

/* Shift three times within a second, counted in the capture phase. The key is Shift, not
 * Escape, on purpose (the GOV.UK "Exit this page" choice): Escape is how menus, pop-ups and
 * dialogs close all over this site, so counting Escape would throw a person out for closing
 * things in quick succession. A bare Shift press does nothing else anywhere on the site, and
 * holding Shift down is not three presses: auto-repeat events are not counted. */
let presses = [];
window.addEventListener("keydown", (e) => {
  if (e.key !== "Shift" || e.repeat) return;
  const now = Date.now();
  presses = presses.filter((t) => now - t < 1000);
  presses.push(now);
  if (presses.length >= 3) { presses = []; leave(); }
}, true);
