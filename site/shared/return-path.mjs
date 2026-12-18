/* Where signing in returns to: the page that asked for it, with the tab, filter, form or template it was showing (the
 * owner's brief, 24 October 2026: a link to a page's tab came back on its first tab). One rule for the portal, which
 * builds the address (app.js › renderSignin), and the server, which refuses any other (netlify/actions/auth.mjs).
 *
 * The address goes to the server in the sign-in link and is kept with the sign-in for ten minutes, so it carries only
 * the choices below, each a short word or ID: never typed text (a search, which can be someone's name), an address
 * (`ip`), a one-time notice (`saved=1`, `done`, `imported`, `error`) or a reload mark (`r`). */

export const RETURN_PARAMS = ["tab", "show", "form", "template", "surface", "stage", "sort", "scope", "screen", "find", "page", "days", "process", "key", "person", "session", "cap", "outcome"];
const VALUE = /^[A-Za-z0-9._-]{1,80}$/;

/* The server's rule: a portal address on this site, nothing that leaves it or climbs out of /portal/. */
export const safeNext = (n) => {
  const s = String(n || "");
  return /^\/portal\/[A-Za-z0-9/#._?=&-]*$/.test(s) && !s.includes("//") && !s.includes("..") ? s : "/portal/";
};

/* The portal page at `path` (its address after #, without the query) with what it keeps of `params`. The sign-in page
 * itself returns to Today, without its own query, so signing in never comes back to it. */
export function returnTo(path, params = new URLSearchParams()) {
  if (!path || path === "/signin") return "/portal/#/";
  const kept = new URLSearchParams();
  for (const k of RETURN_PARAMS) {
    const v = params.get(k);
    if (v !== null && VALUE.test(v)) kept.set(k, v);
  }
  const q = kept.toString();
  for (const next of [`/portal/#${path}${q ? `?${q}` : ""}`, `/portal/#${path}`]) if (safeNext(next) === next) return next;
  return "/portal/#/";
}
