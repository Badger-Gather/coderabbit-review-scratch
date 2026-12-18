/* Small DOM helpers. h() builds elements from data — strings become text nodes, never HTML — so a
 * value from the server can't become markup by accident. Only `html:` (used for md() output, which
 * the markup parser has already escaped) sets innerHTML. */

/* Icon motion is deliberately narrow. Only icons whose movement carries a state or an action result are
 * marked for motion; the rest stay still. A marked icon moves only on a click: each click plays the
 * single marked icon closest to the click point, and no other. Appearing on screen, moving the pointer
 * over an icon and keyboard focus never move one. Nothing moves for anyone who asks for less motion. */
const ICON_MOTION_KEYS = new Set([
  "alert", "bell", "check", "clock", "download", "eye", "eyeoff", "flag", "flask", "jug", "lock",
  "pulse", "refresh", "send", "shield", "upload",
]);
export const iconMotionAllowed = (name) => ICON_MOTION_KEYS.has(name);

const iconMotionPreference = typeof window !== "undefined" && typeof window.matchMedia === "function"
  ? window.matchMedia("(prefers-reduced-motion: reduce)")
  : null;
const iconMotionReduced = () => !!iconMotionPreference?.matches;
const iconElements = new Map();

function pruneIconElements() {
  for (const svg of iconElements.keys()) {
    if (!svg.isConnected) iconElements.delete(svg);
  }
}

function playIcon(svg) {
  const state = iconElements.get(svg);
  if (!state || iconMotionReduced()) return false;
  const turn = (state.turn || 0) + 1;
  state.turn = turn;
  const settle = () => { if (state.turn === turn) svg.classList.remove("i-press"); };
  svg.classList.remove("i-press");
  void svg.getBoundingClientRect();
  svg.classList.add("i-press");
  if (typeof svg.getAnimations !== "function") {
    svg.addEventListener("animationend", settle, { once: true });
    return true;
  }
  const moves = svg.getAnimations({ subtree: true }).filter((a) => String(a.animationName || "").startsWith("i-"));
  if (!moves.length) { settle(); return false; }
  Promise.all(moves.map((a) => a.finished.catch(() => {}))).then(settle);
  return true;
}

function registerIcon(svg) {
  if (!svg?.dataset) return;
  const name = svg.dataset.i || "";
  const state = iconElements.get(svg);
  if (state && state.name !== name) {
    iconElements.delete(svg);
    svg.classList.remove("i-press");
  }
  if (!iconMotionAllowed(name)) {
    iconElements.delete(svg);
    svg.classList.remove("i-press");
    svg.removeAttribute("data-i-motion");
    return;
  }
  if (iconElements.has(svg)) return;
  svg.setAttribute("data-i-motion", "play");
  iconElements.set(svg, { name, turn: 0 });
}

function scanIcons(root = document) {
  if (!root?.querySelectorAll) return;
  if (root.matches?.("svg[data-i]")) registerIcon(root);
  for (const svg of root.querySelectorAll("svg[data-i]")) registerIcon(svg);
}

/* Distance from a point to the nearest point of the icon's box; 0 when the point lands on the icon. */
function iconDistance(svg, x, y) {
  const r = svg.getBoundingClientRect();
  if (!r.width && !r.height) return Infinity;
  const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
  const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
  return Math.hypot(dx, dy);
}

function playClosestIcon(x, y) {
  pruneIconElements();
  let best = null;
  let bestDistance = Infinity;
  for (const svg of iconElements.keys()) {
    const d = iconDistance(svg, x, y);
    if (d < bestDistance) { bestDistance = d; best = svg; }
  }
  if (best) playIcon(best);
}

if (typeof document !== "undefined" && !document.documentElement.hasAttribute("data-icon-motion")) {
  document.documentElement.setAttribute("data-icon-motion", "");
  const mutations = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") registerIcon(record.target);
      for (const node of record.addedNodes || []) if (node.nodeType === 1) scanIcons(node);
    }
    pruneIconElements();
  });
  mutations.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-i"],
  });
  document.addEventListener("click", (e) => playClosestIcon(e.clientX, e.clientY));
  iconMotionPreference?.addEventListener?.("change", () => {
    if (!iconMotionReduced()) return;
    for (const svg of iconElements.keys()) svg.classList.remove("i-press");
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => scanIcons(), { once: true });
  else scanIcons();
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/* One polite live region per page for status updates screen readers should hear. */
let live = null;
export function announce(text, { assertive = false } = {}) {
  if (!live) {
    live = h("div", { class: "visually-hidden", "aria-live": "polite", "aria-atomic": "true" });
    document.body.appendChild(live);
  }
  live.setAttribute("aria-live", assertive ? "assertive" : "polite");
  live.textContent = "";
  setTimeout(() => { live.textContent = text; }, 30);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* Modal dialogs on the native <dialog> element: focus moves in, Tab stays in, Escape closes, and
 * focus returns to whatever opened it — or, if that has gone (a prompt that removed itself), to the
 * page heading, so focus never falls back to the top of the document. */
export function openDialog(dialog, opener) {
  const returnTo = opener || document.activeElement;
  /* A reopen inside the exit window: the exit timer is the dialog's own (_exitTimer), and it
   * is cancelled and the leaving dialog closed first, so the stale timer cannot close the
   * new showing and showModal is not asked to show a dialog that is still open. */
  if (dialog._exitTimer) {
    clearTimeout(dialog._exitTimer); dialog._exitTimer = null;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }
  dialog.classList.remove("is-dialog-leaving");
  dialog.addEventListener("close", () => {
    const shown = (el) => el && el !== document.body && el.isConnected && el.getClientRects().length > 0 && el.focus;
    const to = shown(returnTo) ? returnTo : document.getElementById("page-title");
    if (to && to.focus) to.focus();
  }, { once: true });
  /* Escape (Q-1260, corrected at the set-21 gate): a dialog's own Escape policy — the
   * discard guards, the AI-policy pop-up whose Escape must not clear it — registers its
   * cancel handler before this one and claims the key with preventDefault; when it has,
   * this handler stands down. When no one has claimed it, Escape closes at once, as it did
   * before the exit motion: a modal dialog holds the focus until it closes, so a deferred
   * close strands the focus inside a leaving dialog and returns it to the opener late. The
   * animated exit belongs to the closes closeDialog drives (buttons, backdrops, code).
   * Wired once per dialog; a programmatic close never fires cancel, so this cannot loop. */
  if (!dialog.dataset.exitWired) {
    dialog.dataset.exitWired = "1";
    dialog.addEventListener("cancel", (e) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (dialog._exitTimer) { clearTimeout(dialog._exitTimer); dialog._exitTimer = null; }
      dialog.classList.remove("is-dialog-leaving");
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    });
  }
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  const first = dialog.querySelector("[autofocus]") || dialog.querySelector(FOCUSABLE);
  if (first) first.focus();
}

/* Dialog entrance/exit (Q-1260, 12 December 2026; house values ruled by Nicholas, 10 December
 * 2026): base.css grows an opened dialog from scale(.95) over 200ms ease-out; the exit runs
 * about 20% shorter (160ms, .is-dialog-leaving) toward scale(.95) before the dialog actually
 * closes, so focus return and the close event still happen, just at the end of the exit.
 * Under reduced motion the dialog closes at once, exactly as before. */
export function closeDialog(dialog) {
  const now = () => {
    dialog._exitTimer = null;
    dialog.classList.remove("is-dialog-leaving");
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  };
  if (!dialog.open || dialog.classList.contains("is-dialog-leaving")) return;
  const reduced = document.documentElement.classList.contains("a11y-reduce-motion") ||
    !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (reduced) { now(); return; }
  dialog.classList.add("is-dialog-leaving");
  dialog._exitTimer = setTimeout(now, 165);
}

export function button(label, onClick, { kind = "primary", type = "button", disabled = false, attrs = {} } = {}) {
  return h("button", { type, class: `btn btn-${kind}`, onclick: onClick, disabled, ...attrs }, label);
}

/* Disable a button while an async action runs, and re-enable it afterwards. */
export async function busy(btn, fn, busyLabel) {
  const old = [...btn.childNodes];
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  if (busyLabel) btn.textContent = busyLabel;
  try { return await fn(); }
  finally { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); }
}
