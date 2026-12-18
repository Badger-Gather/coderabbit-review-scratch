/* The browser's one door to the backend. Same-origin POST with the X-SPILL-Request header (which a
 * cross-site form cannot send), JSON in and out, and a stable error `code` the page turns into
 * editable text with errorText(). Nothing here stores anything in browser storage. */

import { applyTheme } from "./theme.js";
import { errorNumberFor } from "/shared/error-registry.mjs";

export class ApiError extends Error {
  constructor(code, body, status) {
    super(code);
    this.code = code;
    this.body = body || {};
    this.status = status || 0;
    /* A failure the browser itself names (a timeout, no connection, the tutorial's
     * practice copy refusing) never reached the server, so there is no incident to look
     * up: its reference is the type number alone (the error-reference scheme, 4 December
     * 2026). A server error arrives with the full reference already on its body. */
    if (!this.body.reference) {
      const n = errorNumberFor(code);
      if (n) this.body.reference = `E${n}`;
    }
  }
}

/* Navigation guard (the portal's router moves it on). A request belongs to the page it was made from:
 * if the person has gone to another page by the time it answers, it never settles, so a slow answer
 * can't draw over the newer page. Requests from things that outlive a page (the header's search and
 * updates, the editing tools) pass { persistent: true }. */
let navigation = 0;
export function navigationStarted() {
  navigation += 1;
  open.clear();   // an earlier page's requests never settle (above)
  return navigation;
}
export const currentNavigation = () => navigation;

/* The page's own requests still on their way, by the page they belong to. A press being answered holds a page that
 * keeps itself current (portal/app.js › liveBusy): drawing the page again then would leave the answer nowhere to land. */
const open = new Map();
export const callsPending = () => (open.get(navigation) || 0) > 0;

/* Which publish of SPILL answered (the server's X-SPILL-Build). The portal keeps its scripts for as long as a
 * tab stays open, so when a later publish answers, the page says so and offers a reload (portal/app.js). */
let build = null;
let newBuild = null;
export function onNewBuild(fn) { newBuild = fn; }
function noteBuild(res) {
  const b = res.headers.get("x-spill-build");
  if (!b) return;
  if (build === null) { build = b; return; }
  if (b !== build && newBuild) { const fn = newBuild; newBuild = null; fn(); }
}

/* The tutorials' practice copy (portal/tutorial.js): while one runs, every call is answered from its fictional
 * recording, never the server, so a tutorial can show any screen and save or send nothing. Null when none runs.
 * `real`: the one exception, the on-page editor's own draft (lib/edit-layer.js), so a content editor can change a
 * tutorial's words while it is open. That is real work on the real words, not the practice copy's. */
let sandbox = null;
export function setSandbox(fn) { sandbox = fn || null; }
export const inSandbox = () => !!sandbox;

/* How long the boot's `me` call may take before the boot says so on screen
 * instead of leaving a blank page (blank-screen fixes, 4 December 2026).
 * Timeouts are opt-in per call — see call() — never a default. */
export const BOOT_CALL_TIMEOUT_MS = 20000;
const BUNDLE_TIMEOUT_MS = 15000;

export async function call(action, payload = {}, { persistent = false, real = false, timeoutMs = 0 } = {}) {
  const owner = persistent ? 0 : navigation;
  if (!owner) return ask(action, payload, owner, real, timeoutMs);
  open.set(owner, (open.get(owner) || 0) + 1);
  try { return await ask(action, payload, owner, real, timeoutMs); }
  finally {
    const n = (open.get(owner) || 1) - 1;
    if (n) open.set(owner, n); else open.delete(owner);
  }
}

async function ask(action, payload, owner, real, timeoutMs = 0) {
  const stale = () => owner !== 0 && owner !== navigation;
  if (sandbox && !real) {
    const out = await sandbox(action, payload);
    if (stale()) return new Promise(() => {});
    if (!out || out.ok !== true) throw new ApiError((out && out.code) || "tutorial.unavailable", out, 200);
    return out;
  }
  let res;
  let timedOut = false;
  let timer = null;
  let ctl = null;
  if (timeoutMs > 0) {
    ctl = new AbortController();
    timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs);
  }
  try {
    res = await fetch("/api", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-spill-request": "1" },
      body: JSON.stringify({ action, ...payload }),
      ...(ctl ? { signal: ctl.signal } : {}),
    });
  } catch {
    if (timer) clearTimeout(timer);
    if (stale()) return new Promise(() => {});
    if (timedOut) throw new ApiError("timeout", {}, 0);
    throw new ApiError("network", {}, 0);
  }
  noteBuild(res);
  let body = null;
  // The timer runs until the body is in: a reply whose headers arrive but whose
  // body stalls is past the caller's limit just the same (the abort ends the
  // body read, and that rejection lands as "timeout" below).
  try { body = await res.json(); } catch {
    if (timer) clearTimeout(timer);
    if (timedOut) throw new ApiError("timeout", {}, 0);
    body = null;
  }
  if (timer) clearTimeout(timer);
  if (stale()) return new Promise(() => {});
  if (!body || body.ok !== true) throw new ApiError((body && body.code) || "server.error", body, res.status);
  return body;
}

let bundlePromise = null;
/* The last bundle this tab loaded (sessionStorage: this tab only, public words and settings only), so the next page
 * can draw at once while the fresh one loads, then draw again if anything changed (info.js). Null when there is none. */
const BUNDLE_KEY = "spill-bundle";
function keepBundle(b) { try { sessionStorage.setItem(BUNDLE_KEY, JSON.stringify(b)); } catch { /* storage off or full: no head start */ } }
export function cachedBundle() {
  try { const b = JSON.parse(sessionStorage.getItem(BUNDLE_KEY) || "null"); if (b && b.ok) { applyTheme(b.theme); return b; } return null; } catch { return null; }
}

export function loadBundle() {
  if (!bundlePromise) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), BUNDLE_TIMEOUT_MS);
    bundlePromise = fetch("/api/public/bundle", { credentials: "same-origin", signal: ctl.signal })
      .then((r) => r.json())
      .then((b) => { if (b && b.ok) { keepBundle(b); applyTheme(b.theme); } return b; })
      .then((b) => (b && b.ok ? b : { content: {}, theme: {}, intake: { open: false } }))
      .catch(() => ({ content: {}, theme: {}, intake: { open: false }, offline: true }))
      .finally(() => clearTimeout(timer));
  }
  return bundlePromise;
}
