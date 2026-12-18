/* Accessibility settings — the floating button, the panel, and the device copy of the choices
 * (the owner, 30 November 2026; research: A11Y-SETTINGS-PANEL-RESEARCH-2026-11-30.md §2).
 *
 * Every page that carries the Safety Exit loads this module (it sits beside lib/safety-exit.js
 * in the page shells). It draws:
 *   - a floating button in the far bottom-LEFT corner (the Safety Exit owns the bottom right),
 *     named "Accessibility settings", on every page;
 *   - the settings panel itself, a modal dialog (lib/dom.js › openDialog: focus moves in, Tab
 *     stays in, Escape closes, focus returns to the opener). The footer's Accessibility link
 *     opens the same panel (captured here ahead of lib/policy-popup.js, which would otherwise
 *     open the statement pop-up; the statement itself is one click inside the panel).
 *
 * Choices apply at once — there is no Save button — and persist in first-party localStorage
 * under the versioned key in shared/a11y-prefs.mjs, validated on every read. They are saved
 * on this device only and are never sent anywhere: no request in this module carries them.
 *
 * The one choice that also lives on a person's account is the focus outline (migration 081;
 * netlify/actions/staff.mjs › me.focusOutline.set): ONE choice, two homes, and this panel's
 * switch is its only control (the owner, 3 December 2026: the setting lives here, not on
 * Your Account). The device value below drives body.focus-outline-on for a signed-out
 * visitor; the portal (portal/app.js) registers a sync handler (registerFocusOutlineSync)
 * and, while a person is signed in, the account value wins — renderChrome copies it into
 * the device store, and this switch writes the account through the same action and reads
 * the same value. See applyPrefs and setFocusOutline.
 */

import { h, openDialog, closeDialog } from "./dom.js";
import { t } from "./content.js";
import { loadBundle } from "./api.js";
import {
  A11Y_STORAGE_KEY, A11Y_TEXT_SIZES, A11Y_THEMES, A11Y_MOTIONS,
  validateA11yPrefs, serializeA11yPrefs, resolveA11yPrefs,
} from "/shared/a11y-prefs.mjs";

/* The standard accessibility symbol: a person, arms out, inside a circle. */
const A11Y_ICON = `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7.5 4h-15a1 1 0 1 0 0 2h5.6v3.1l-1.9 6.2a1 1 0 1 0 1.9.6l1.9-6.2 1.9 6.2a1 1 0 1 0 1.9-.6l-1.9-6.2V8h5.6a1 1 0 1 0 0-2z"/></svg>`;

let storageOk = true;
function readStored() {
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch { storageOk = false; return null; }
}
function writeStored(prefs) {
  try { localStorage.setItem(A11Y_STORAGE_KEY, serializeA11yPrefs(prefs)); }
  catch { storageOk = false; }
}
function clearStored() {
  try { localStorage.removeItem(A11Y_STORAGE_KEY); } catch { storageOk = false; }
}

export function currentA11yPrefs() { return validateA11yPrefs(readStored()); }

function systemPrefs() {
  const mq = (q) => !!(window.matchMedia && matchMedia(q).matches);
  return { dark: mq("(prefers-color-scheme: dark)"), reduceMotion: mq("(prefers-reduced-motion: reduce)"), moreContrast: mq("(prefers-contrast: more)") };
}

/* Put the resolved choices on the page: classes on <html> (the head script set the same ones
 * before first paint; base.css keys every panel effect off them), and the focus outline's
 * body class, which is the class every stylesheet's drawn-box rule already stands behind. */
let themeAppliedOnce = false;
export function applyA11yPrefs(prefs = currentA11yPrefs()) {
  const r = resolveA11yPrefs(readStored() || prefs, systemPrefs());
  const d = document.documentElement;
  /* A theme switch is instant (Q-1260, 12 December 2026; Nicholas, 10 December 2026): when the
   * dark/light choice actually changes — never on the first apply, which is the page's own
   * starting theme — transitions are suppressed for the switch itself only (base.css ›
   * html.theme-switching), so colours snap instead of cross-fading, and the class comes off
   * on the next frame so focus, hover and every other transition keep working. */
  const themeChanges = themeAppliedOnce && d.classList.contains("a11y-theme-dark") !== r.dark;
  if (themeChanges) {
    d.classList.add("theme-switching");
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => d.classList.remove("theme-switching")));
    else setTimeout(() => d.classList.remove("theme-switching"), 50);
  }
  themeAppliedOnce = true;
  for (const s of A11Y_TEXT_SIZES) d.classList.toggle(`a11y-text-${s}`, r.textSize === s && s !== 100);
  d.classList.toggle("a11y-contrast", r.contrast);
  d.classList.toggle("a11y-theme-dark", r.dark);
  d.classList.toggle("a11y-theme-light", !r.dark);
  d.dataset.a11yTheme = r.theme;
  d.classList.toggle("a11y-reduce-motion", r.reduceMotion);
  d.classList.toggle("a11y-spacing", r.spacing);
  d.classList.toggle("a11y-underline", r.underlineLinks);
  d.classList.toggle("a11y-focus", r.focusOutline);
  document.body.classList.toggle("focus-outline-on", r.focusOutline);
  return r;
}

function save(patch) {
  const next = { ...currentA11yPrefs(), ...patch };
  writeStored(next);
  return applyA11yPrefs(next);
}

/* ---- the focus outline: one choice, shared with the account setting ---- */

let focusSync = null;   // (on) => Promise<boolean>: the portal's writer for me.focusOutline.set
let focusAccountValue = null;   // while signed in, the account's value; null when signed out

/* The portal registers its writer here (portal/app.js, once `me` is known). While it is
 * registered, the account is the authority: syncFocusOutlineFromAccount mirrors the account
 * value into the device store so both switches and every page agree. */
export function registerFocusOutlineSync(writer, accountValue) {
  focusSync = typeof writer === "function" ? writer : null;
  if (typeof accountValue === "boolean") syncFocusOutlineFromAccount(accountValue);
}
export function syncFocusOutlineFromAccount(on) {
  focusAccountValue = !!on;
  const next = { ...currentA11yPrefs(), focusOutline: !!on };
  writeStored(next);
  applyA11yPrefs(next);
  if (panelFocusToggle) panelFocusToggle.checked = !!on;
}
/* The device-side writer for the one choice: the device store is written either way, and
 * the account only through the portal's registered sync handler. */
export function setDeviceFocusOutline(on) {
  const next = { ...currentA11yPrefs(), focusOutline: !!on };
  writeStored(next);
  applyA11yPrefs(next);
  if (panelFocusToggle) panelFocusToggle.checked = !!on;
}

async function setFocusOutline(on, status) {
  setDeviceFocusOutline(on);
  if (focusSync) {
    try {
      const saved = await focusSync(!!on);
      focusAccountValue = !!saved;
      setDeviceFocusOutline(!!saved);
    } catch {
      /* The device choice stands; the account keeps its old value and the Account switch
       * will show it on the next sign-in. Say so, plainly. */
      if (status) status.textContent = t("panel.a11y.savedAccountFailed");
      if (panelFocusToggle) panelFocusToggle.checked = focusAccountValue ?? !!on;
      document.body.classList.toggle("focus-outline-on", focusAccountValue ?? !!on);
      return;
    }
  }
  if (status) status.textContent = t("panel.a11y.saved");
}

/* ---- the panel ---- */

let dialog = null;
let panelFocusToggle = null;

function radioGroup(name, legend, options, current, onChange) {
  const group = h("fieldset", { class: "a11y-group" }, h("legend", {}, legend));
  for (const [value, label] of options) {
    const input = h("input", { type: "radio", name, value: String(value), checked: String(current) === String(value) });
    input.addEventListener("change", () => { if (input.checked) onChange(value); });
    group.appendChild(h("label", { class: "a11y-choice" }, input, h("span", {}, label)));
  }
  return group;
}

function switchRow(id, label, current, onChange) {
  const input = h("input", { type: "checkbox", id, checked: !!current });
  input.addEventListener("change", () => onChange(input.checked, input));
  return { row: h("label", { class: "a11y-choice a11y-switch", for: id }, input, h("span", {}, label)), input };
}

function buildPanel() {
  const prefs = currentA11yPrefs();
  const resolved = resolveA11yPrefs(readStored() || prefs, systemPrefs());
  const status = h("p", { class: "a11y-status", "aria-live": "polite" },
    storageOk ? t("panel.a11y.savedNote") : t("panel.a11y.pageOnlyNote"));
  const saved = () => { status.textContent = storageOk ? t("panel.a11y.saved") : t("panel.a11y.savedPageOnly"); };

  const closeBtn = h("button", { type: "button", class: "icon-btn a11y-close", "aria-label": t("panel.a11y.close") }, "×");
  const title = h("h2", { id: "a11y-title" }, t("panel.a11y.title"));

  const textGroup = radioGroup("a11y-text", t("panel.a11y.textSize"),
    A11Y_TEXT_SIZES.map((s) => [s, s === 100 ? t("panel.a11y.textDefault") : `${s}%`]),
    prefs.textSize, (v) => { save({ textSize: Number(v) }); saved(); });
  const themeGroup = radioGroup("a11y-theme", t("panel.a11y.theme"),
    A11Y_THEMES.map((v) => [v, v === "system" ? t("panel.a11y.followSystem") : v === "light" ? t("panel.a11y.light") : t("panel.a11y.dark")]),
    prefs.theme, (v) => { save({ theme: v }); saved(); });
  const motionGroup = radioGroup("a11y-motion", t("panel.a11y.motion"),
    A11Y_MOTIONS.map((v) => [v, v === "system" ? t("panel.a11y.followSystem") : t("panel.a11y.reduceMotion")]),
    prefs.motion, (v) => { save({ motion: v }); saved(); });

  const contrast = switchRow("a11y-contrast", t("panel.a11y.contrast"), resolved.contrast,
    (on) => { save({ contrast: on }); saved(); });
  const spacing = switchRow("a11y-spacing", t("panel.a11y.spacing"), prefs.spacing,
    (on) => { save({ spacing: on }); saved(); });
  const underline = switchRow("a11y-underline", t("panel.a11y.underline"), prefs.underlineLinks,
    (on) => { save({ underlineLinks: on }); saved(); });
  const focus = switchRow("a11y-focus-outline", t("panel.a11y.focusOutline"), focusAccountValue ?? prefs.focusOutline,
    (on, input) => { input.disabled = true; setFocusOutline(on, status).finally(() => { input.disabled = false; }); });
  panelFocusToggle = focus.input;

  const reset = h("button", { type: "button", class: "btn btn-secondary a11y-reset" }, t("panel.a11y.reset"));
  reset.addEventListener("click", async () => {
    clearStored();
    if (focusSync && focusAccountValue) {
      try { focusAccountValue = !!await focusSync(false); } catch { /* the device reset stands */ }
    }
    applyA11yPrefs(validateA11yPrefs(null));
    /* Rebuild the panel so every control shows its default. */
    const was = dialog;
    closeDialog(was);
    was.remove();
    dialog = null;
    openA11yPanel(fab);
    const s = dialog && dialog.querySelector(".a11y-status");
    if (s) s.textContent = t("panel.a11y.resetDone");
  });

  const statement = h("a", { href: "/accessibility/", class: "a11y-statement-link" }, t("panel.a11y.statement"));
  statement.addEventListener("click", async (e) => {
    e.preventDefault();
    closeDialog(dialog);
    try {
      const { openPolicy } = await import("./policy-popup.js");
      const d = await openPolicy("accessibility");
      if (!d) location.href = "/accessibility/";
    } catch { location.href = "/accessibility/"; }
  });
  /* The address the site's own accessibility statement names for concerns and requests
   * (site/shared/copy/public.mjs › panel.accessibility.statement: accessibility@badgersupports.org). */
  const feedback = h("a", { href: "mailto:accessibility@badgersupports.org" }, t("panel.a11y.report"));

  const d = h("dialog", { class: "a11y-dialog", "aria-labelledby": "a11y-title" },
    h("div", { class: "dialog-head a11y-head" }, title, closeBtn),
    h("div", { class: "a11y-body" },
      textGroup, themeGroup, motionGroup,
      h("div", { class: "a11y-group" }, contrast.row, spacing.row, underline.row, focus.row),
      reset, status,
      h("p", { class: "a11y-links" }, statement, " · ", feedback)));
  d._a11yClose = closeBtn;
  closeBtn.addEventListener("click", () => closeDialog(d));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });
  return d;
}

export function openA11yPanel(opener) {
  if (dialog && dialog.open) { closeDialog(dialog); return; }
  if (dialog) dialog.remove();
  dialog = buildPanel();
  document.body.appendChild(dialog);
  openDialog(dialog, opener || document.querySelector(".a11y-fab"));
}

/* ---- the floating button and the footer link ---- */

const fab = h("button", {
  type: "button", class: "a11y-fab", "aria-label": t("panel.a11y.button"), title: t("panel.a11y.button"),
  html: A11Y_ICON,
});
/* The button is drawn before the published words land; name it again from them when they do,
 * so an edited name reaches the button on pages where the panel is never opened. */
loadBundle().then(() => { fab.setAttribute("aria-label", t("panel.a11y.button")); fab.title = t("panel.a11y.button"); }, () => {});
fab.addEventListener("click", () => openA11yPanel(fab));
document.body.appendChild(fab);

/* The footer's Accessibility link opens the panel (capture phase, ahead of the policy
 * pop-up's own handler). A modified click still follows the link, as a link should. The
 * panel's own statement link is inside the dialog and is not a footer link, so it is
 * never caught here. */
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target && e.target.closest ? e.target.closest('a[data-copy="home.footer.accessibility"]') : null;
  if (!a) return;
  e.preventDefault();
  e.stopPropagation();
  openA11yPanel(a);
}, true);

applyA11yPrefs();
