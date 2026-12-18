/* Editable copy in the browser. Every visible string comes through t()/md() by its registry key,
 * so an editor's published change reaches every screen without code edits. Defaults for the
 * public words live in /shared/registry-public.mjs; published overrides arrive in the public
 * bundle. The portal's internal words are not in the published files at all: after sign-in the
 * portal merges them in from the portal.content action (mergeContent below), resolved on the
 * server, and signing out drops them again (clearMerged).
 *
 * TRACING. While the on-page editor is open (or a check asks for it), every call remembers which key
 * produced which words, so a click on the words can find the key — the same idea as the intranet's
 * edit layer. Off by default; it only ever holds text the page is already showing. */

import { resolveContent, FIELD_BY_KEY } from "/shared/registry-public.mjs";
import { reasonKey } from "/shared/copy/system.mjs";
import { fill, toHtml } from "/shared/markup.mjs";

/* The page's words are composed of three layers, in order: the public words (defaults overlaid
 * with the published overrides in the bundle — or, while the on-page editor is open, with the
 * editor's whole site scope), the editor's internal values when the editor's definitions are
 * registered (below), and the portal's merged internal words. */
let C = resolveContent({});
let lastOverrides = {};
const mergedValues = new Map();
let internalDefs = null;

function compose() {
  C = resolveContent(lastOverrides);
  if (internalDefs) {
    for (const [k, v] of Object.entries(lastOverrides)) {
      const f = internalDefs[k];
      if (!f) continue;
      if (f.required && (typeof v !== "string" || !v.trim())) continue;
      C[k] = v;
    }
  }
  for (const [k, v] of mergedValues) if (!(k in C)) C[k] = v;
}

export function setContent(overrides) {
  lastOverrides = overrides || {};
  compose();
}

/* The editor's field definitions for the internal fields (lib/staff-data.js, when an editor's
 * definitions arrive): lets setContent resolve internal keys in an editor session's scope the
 * way the full registry would have, without the definitions living in the published files. */
export function registerInternalFields(map) { internalDefs = map || null; compose(); }

/* The portal's internal words, served resolved to a signed-in caller: merged over the public
 * words for as long as the person is signed in. The map is total over the internal keys (the
 * server resolves them whole), so a key the overrides never mention still has its word. */
export function mergeContent(values) {
  for (const [k, v] of Object.entries(values || {})) mergedValues.set(k, v);
  compose();
}
/* Borrowed merged words, put back afterwards (the tutorials' practice copy,
 * portal/tutorial.js): swapMerged sets the given words over the merged ones and
 * returns what they replaced, and restoreMerged puts those back, so a screen
 * drawn after the practice copy ends reads the person's own words again. A key
 * the person never held goes back to not held. */
export function swapMerged(values) {
  const prev = {};
  for (const [k, v] of Object.entries(values || {})) { prev[k] = mergedValues.get(k); mergedValues.set(k, v); }
  compose();
  return prev;
}
export function restoreMerged(prev) {
  for (const [k, v] of Object.entries(prev || {})) { if (v === undefined) mergedValues.delete(k); else mergedValues.set(k, v); }
  compose();
}
/* Signing out: the internal words go, leaving the public words the page began with. */
export function clearMerged() {
  mergedValues.clear();
  compose();
}

/* ---- tracing: rendered words → the keys that produced them ---- */

let tracing = typeof globalThis !== "undefined" && !!globalThis.__SPILL_TRACE__;
const traced = new Map();   // normalized text → Set(keys)
const usedKeys = new Set(); // every key drawn since the last reset

export const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();

export function setTracing(on) { tracing = !!on; if (!on) resetTrace(); }
/* Run fn without recording: the editor's own controls are not page text. */
export function untraced(fn) {
  const was = tracing;
  tracing = false;
  try { return fn(); } finally { tracing = was; }
}
export function isTracing() { return tracing; }
export function resetTrace() { traced.clear(); usedKeys.clear(); }
export function traceLookup(text) { return traced.get(norm(text)) || null; }
export function tracedKeys() { return new Set(usedKeys); }
// The editability check (ops/editable.mjs) turns tracing on before the page loads and reads this.
if (tracing) globalThis.__SPILL_TRACE_LOOKUP__ = traceLookup;

function remember(key, text) {
  const n = norm(text);
  if (!n) return;
  if (!traced.has(n)) traced.set(n, new Set());
  traced.get(n).add(key);
}

function rec(key, out) {
  if (!tracing) return out;
  usedKeys.add(key);
  remember(key, out);
  return out;
}

/* Formatted copy: remember the whole block and each paragraph or list item in it, so a click on one
 * paragraph of a multi-paragraph text still finds its key. */
function recHtml(key, html) {
  if (!tracing || typeof document === "undefined") return html;
  usedKeys.add(key);
  rememberHtml(key, html);
  return html;
}
function rememberHtml(key, html) {
  const box = document.createElement("div");
  box.innerHTML = html;
  remember(key, box.textContent);
  for (const el of box.querySelectorAll("p, li, h3, h4, strong, em, a")) remember(key, el.textContent);
}

/* A line named inside another line's sentence (a button's name, a step's name) is quoted in
 * sentence case: its first word as it stands, the rest lowered — so the quoting line can take
 * the named line's current words and still read as one sentence. */
export const midSentence = (s) => { const v = String(s ?? ""); const i = v.indexOf(" "); return i < 0 ? v : v.slice(0, i + 1) + v.slice(i + 1).toLowerCase(); };

/* Plain text, placeholders filled. Safe to put in textContent. */
export function t(key, vars = {}) {
  if (!(key in C) && !FIELD_BY_KEY[key]) console.warn("missing copy key", key);
  const v = C[key];
  return rec(key, fill(typeof v === "string" ? v : "", vars));
}

/* Formatted text (paragraphs, lists, bold, safe links) as HTML. The markup parser escapes every
 * character before adding its own tags, so this is safe for innerHTML. */
export function md(key, vars = {}) {
  return recHtml(key, toHtml(typeof C[key] === "string" ? C[key] : "", vars));
}
export function mdInline(key, vars = {}) {
  return recHtml(key, toHtml(typeof C[key] === "string" ? C[key] : "", vars, { inlineOnly: true }));
}

/* A raw value (a picture, a switch, a list). While tracing, any words inside it (a picture's
 * description, a testimonial) are remembered against its key. */
export function value(key) {
  const v = C[key];
  if (tracing && v && typeof v === "object") {
    usedKeys.add(key);
    // Formatted words inside a list item (a card's sentence with a link) are remembered as drawn, too.
    const walk = (x) => {
      if (typeof x === "string") { remember(key, x); if (/[[*_\n]/.test(x) && typeof document !== "undefined") rememberHtml(key, toHtml(x)); }
      else if (x && typeof x === "object") Object.values(x).forEach(walk);
    };
    walk(v);
  }
  return v;
}

/* One picture element takes its field's picture. Every fixed logo is bound this way, each
 * placement its own field (S1 amendment, 5 November 2026): replacing one slot's link changes
 * that slot only; the editor's Replace Everywhere is the separate, explicit way to change all. */
export function applyImage(el, key) {
  const img = value(key);
  if (img && img.src) {
    if (el.getAttribute("src") !== img.src) { el.removeAttribute("srcset"); el.setAttribute("src", img.src); }
    el.setAttribute("alt", img.alt || "");
  }
}
export function applyImages(root = document) {
  for (const el of root.querySelectorAll("[data-img]")) applyImage(el, el.dataset.img);
}

/* A displayed part of structured copy keeps the same editable owner as its source. */
export function valuePart(key, pick) { return rec(key, pick(value(key))); }

/* Error lines that name another line — a button, a section, a page — take that line's current
 * words as a variable, so renaming the named line renames the reference too (the wording links,
 * 25 November 2026). The named line is read from the same copy the page is showing. */
const ERROR_LINKS = {
  "errors.claim.review_required": () => ({ assign: C["lead.case.assignMe"] }),
  "errors.applicant.unconfirmed": () => ({ resend: C["applicants.resend"], confirm: C["applicants.unproved.confirm"] }),
  "errors.viewas.read_only": () => ({ back: C["portal.viewas.back"] }),
  "errors.content.required": () => ({ reset: midSentence(C["editor.onpage.reset"]) }),
  "errors.advancement.not_eligible": () => ({ section: C["portal.advancement.heading"], account: C["portal.account.page"] }),
  "errors.advancement.not_interested": () => ({ section: C["portal.advancement.heading"], account: C["portal.account.page"] }),
};

export function errorText(code) {
  const k = `errors.${code}`;
  if (typeof C[k] === "string") return rec(k, ERROR_LINKS[k] ? fill(C[k], ERROR_LINKS[k]()) : C[k]);
  if (code === "network") return rec("errors.network", C["errors.network"]);
  return rec("errors.server.error", C["errors.server.error"]);
}

/* An error's words with its reference after them (the error-reference scheme, 4 December
 * 2026) — what the error pop-ups on the public pages and in the editor show, so a failure
 * met anywhere carries the same reference the portal's error box shows. An error that
 * never reached the server carries the type number alone (lib/api.js). */
export function errorTextRef(err) {
  const code = (err && err.code) || "server.error";
  const ref = err && err.body && err.body.reference ? ` ${t("portal.reference", { id: err.body.reference })}` : "";
  return errorText(code) + ref;
}

/* A reason the server recorded: an error code becomes its message, a known reason its editable
 * wording, anything else (a mail provider's own error) is shown as it came. */
export function reasonText(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^[a-z_]+\.[a-z_.]+$/.test(s) && typeof C[`errors.${s}`] === "string") return errorText(s);
  const k = reasonKey(s);
  return typeof C[k] === "string" ? rec(k, C[k]) : s;
}

export function statusLabel(group, status) {
  const k = `status.${group}.${status}`;
  return typeof C[k] === "string" ? rec(k, C[k]) : String(status || "").replace(/_/g, " ");
}
