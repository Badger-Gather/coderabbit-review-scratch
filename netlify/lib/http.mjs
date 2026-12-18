/* Request and response helpers shared by the API router and the worker. */

import crypto from "node:crypto";
import { config } from "./config.mjs";
import { newIncidentCode } from "./refcode.mjs";

export const STAFF_COOKIE = "__Host-spill_staff";
export const RECIPIENT_COOKIE = "__Host-spill_rcpt";
export const RIGHTS_COOKIE = "__Host-spill_rights";
export const JOIN_COOKIE = "__Host-spill_join";
export const AUTH_COOKIE = "__Host-spill_auth";
/* An Admin's view-as token (lib/sessions.mjs): a second cookie beside the staff one, so entering
 * or leaving a view never ends or replaces the Admin's own session. */
export const VIEWAS_COOKIE = "__Host-spill_viewas";
export const PLATFORM_COOKIE = "__Host-spill_platform";

/* One incident code per request (lib/refcode.mjs): the checked Crockford code an error's
 * reference names, the x-request-id header's value, and the server logs' prefix for the
 * request. It replaced a 32-bit hex string when the error-reference scheme landed
 * (4 December 2026): same wiring, a format a person can read aloud and type back. */
export function requestId() {
  return newIncidentCode();
}

/* The sender's network address. Netlify's edge writes x-nf-client-connection-ip itself; X-Forwarded-For's first entry is
 * whatever the sender wrote, so production never reads it (abuse audit, 25 October 2026): a missing Netlify header
 * gives "", one shared bucket, rather than an allowance the sender chooses. Off Netlify (dev server, tests) it serves. */
export function clientIp(req) {
  const edge = req.headers.get("x-nf-client-connection-ip");
  if (edge || config().isProduction) return edge || "";
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
}

export function readCookie(req, name) {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

/* __Host- cookies must be Secure, Path=/ and carry no Domain. On http://localhost the browser
 * refuses Secure cookies from non-secure origins except localhost, which Chromium and Firefox allow. */
export function cookie(name, value, { maxAge, sameSite = "Lax" } = {}) {
  const parts = [`${name}=${encodeURIComponent(value || "")}`, "Path=/", "HttpOnly", "Secure", `SameSite=${sameSite}`];
  if (maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  return parts.join("; ");
}

export function clearCookie(name) {
  return cookie(name, "", { maxAge: 0 });
}

/* EDITOR_HINT tells the public pages to ask whether a content editor is signed in (and show the editing
 * pencil if the server says so). It is readable by the page on purpose and holds nothing: "1". The
 * session itself stays in the HttpOnly staff cookie. */
export const EDITOR_HINT = "spill_editor";
export function hintCookie(on, maxAge = 12 * 3600) {
  return [`${EDITOR_HINT}=${on ? "1" : ""}`, "Path=/", "Secure", "SameSite=Lax", `Max-Age=${on ? maxAge : 0}`].join("; ");
}

/* PORTAL_HINT: someone is signed in to the portal on this browser, so the website's login icon says "Back to
 * the Portal". Readable by the page, holds only "1"; it grants nothing (the portal still checks the session).
 * It never outlives the session it hints at: its span is the staff session's own length, so the two end
 * together instead of the hint surviving on its own (the stale-hint fix, 5 December 2026). */
export const PORTAL_HINT = "spill_portal";
export function portalHintCookie(on, maxAge = config().staffSessionHours * 3600) {
  return [`${PORTAL_HINT}=${on ? "1" : ""}`, "Path=/", "Secure", "SameSite=Lax", `Max-Age=${on ? maxAge : 0}`].join("; ");
}

const BASE_HEADERS = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

export function json(body, { status = 200, cookies = [], headers = {}, rid = "" } = {}) {
  const h = new Headers({ "content-type": "application/json; charset=utf-8", ...BASE_HEADERS, ...headers });
  for (const c of cookies) h.append("set-cookie", c);
  if (rid) h.set("x-request-id", rid);
  return new Response(JSON.stringify(body), { status, headers: h });
}

export function redirect(location, { cookies = [], rid = "" } = {}) {
  const h = new Headers({ location, ...BASE_HEADERS });
  for (const c of cookies) h.append("set-cookie", c);
  if (rid) h.set("x-request-id", rid);
  return new Response(null, { status: 303, headers: h });
}

export function text(body, { status = 200, type = "text/plain; charset=utf-8", headers = {} } = {}) {
  return new Response(body, { status, headers: { "content-type": type, ...headers } });
}

/* A browser POST must come from this site. Absence of both headers (scripts, tests) is allowed for
 * service calls only; the staff/recipient API additionally requires the X-SPILL-Request header,
 * which a cross-site form cannot send without a CORS preflight this API never grants. */
export function fromAnotherSite(req) {
  const site = String(req.headers.get("sec-fetch-site") || "").toLowerCase();
  if (site === "cross-site" || site === "same-site") return true;
  const origin = String(req.headers.get("origin") || "");
  if (!origin) return false;
  let here = "";
  try { here = new URL(req.url).origin; } catch { here = ""; }
  return origin !== here;
}

export const BODY_LIMIT = 256 * 1024;
// An upload action's body: a 3 MB form file (site/shared/forms.mjs FILE_MAX_BYTES) base64-encoded,
// plus its JSON. Each upload action still checks its own decoded size.
export const UPLOAD_LIMIT = 4 * 1024 * 1024 + 128 * 1024;

/* Reading stops as soon as the body passes `limit`, whether or not it declared a length: a body sent in chunks with no
 * length used to be read to its end before its size was checked (abuse audit, 25 October 2026). */
export async function readBody(req, limit = BODY_LIMIT) {
  const len = Number(req.headers.get("content-length") || 0);
  if (len && len > limit) return { tooLarge: true };
  if (!req.body) return { buf: Buffer.alloc(0), text: "" };
  const reader = req.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { reader.cancel().catch(() => {}); return { tooLarge: true }; }
    chunks.push(value);
  }
  const buf = Buffer.concat(chunks);
  return { buf, text: buf.toString("utf8") };
}

/* JSON.parse keeps "__proto__" as an own key; refuse any body that carries a prototype name. */
export function hasPrototypeKey(value, depth = 0) {
  if (depth > 32 || value === null || typeof value !== "object") return false;
  for (const k of Object.keys(value)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") return true;
    if (hasPrototypeKey(value[k], depth + 1)) return true;
  }
  return false;
}
