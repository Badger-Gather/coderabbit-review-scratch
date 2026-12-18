/* The console application (multi-campus Phase 5, W1). One handler, two
 * wrappers: ops/console-server.mjs serves it on the operator's machine
 * (loopback), and console/functions/api.mjs serves it on the console's own
 * Netlify site. It speaks the instance's API shape — POST /api with
 * { action, ... } — behind its own action table: every action declares the
 * session it needs, and the handler refuses anything undeclared. Workstream
 * modules register their actions through extraActions, so the composed table
 * stays the whole list of what the console can be asked to do.
 *
 * Session levels: "public" (sign-in only), "session" (a signed-in admin,
 * including one who must still change their starting password — sign-out,
 * me and the password change itself), and "ready" (a signed-in admin whose
 * password is their own). There is no campus-facing surface and no public
 * page beyond the sign-in screen: an address that is not a console action or
 * a console page answers 404. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { ConsoleError, signIn, endSession, readSession, changePassword, listAdmins, revokeAdmin } from "./auth.mjs";
import { audit, listAudit } from "./audit.mjs";
import { refreshTexts, allTexts, txt } from "./text.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(HERE, "..", "site");
const MAX_BODY = 1024 * 1024;

const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/console.css": ["console.css", "text/css; charset=utf-8"],
  "/console.js": ["console.js", "text/javascript; charset=utf-8"],
};

export function sessionCookieName(secure) { return secure ? "__Host-centre" : "centre"; }

function cookieFrom(headers, secure) {
  const raw = headers.cookie || "";
  const names = [sessionCookieName(secure), sessionCookieName(!secure)];
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (names.includes(part.slice(0, i).trim())) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

const CORE_ACTIONS = {
  "console.signin": {
    auth: "public",
    run: async ({ db, body, ip, setCookie }) => {
      const { token, admin } = await signIn(db, { email: body.email, password: body.password, ip });
      setCookie(token);
      return { admin };
    },
  },
  "console.signout": {
    auth: "session",
    run: async ({ db, admin, token, clearCookie }) => {
      await endSession(db, token, { adminName: admin.name });
      clearCookie();
      return { signedOut: true };
    },
  },
  "console.me": {
    auth: "session",
    run: async ({ admin }) => ({ admin }),
  },
  "console.password": {
    auth: "session",
    run: async ({ db, admin, body, clearCookie }) => {
      const out = await changePassword(db, admin, { current: body.current, next: body.next });
      clearCookie();   // every session ended, this one included: sign in again with the new password
      return out;
    },
  },
  "console.audit.list": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const out = await listAudit(db, { limit: body.limit });
      await audit(db, { adminName: admin.name, action: "console.audit_viewed", details: { count: out.entries.length } });
      return out;
    },
  },
  "console.admins.list": {
    auth: "ready",
    run: async ({ db }) => listAdmins(db),
  },
  "console.admins.revoke": {
    auth: "ready",
    run: async ({ db, admin, body }) => revokeAdmin(db, admin, String(body.adminId || "")),
  },
};

export function createConsoleApp({ db, extraActions = {} }) {
  const actions = { ...CORE_ACTIONS };
  for (const [name, spec] of Object.entries(extraActions)) {
    if (actions[name]) throw new Error(`console action ${name} is already registered`);
    actions[name] = spec;
  }
  async function handle({ method, path: reqPath, headers = {}, bodyText = "", ip = "" }) {
    const secure = (headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
    const baseHeaders = {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
    };
    const json = (status, obj, extra = {}) => ({ status, headers: { ...baseHeaders, "content-type": "application/json; charset=utf-8", ...extra }, bodyText: JSON.stringify(obj) });
    try {
      await refreshTexts(db);
      if (method === "GET" && reqPath === "/texts.js") {
        /* The console's current text lines, served as a script of its own:
         * the page's content-security policy (script-src 'self') rightly
         * refuses inline script, so the lines ride their own file and the
         * sign-in screen itself is drawn with the edited wording. */
        const body = `window.__CONSOLE_TEXTS__ = ${JSON.stringify(allTexts()).replace(/</g, "\\u003c")};`;
        return { status: 200, headers: { ...baseHeaders, "content-type": "text/javascript; charset=utf-8" }, bodyText: body };
      }
      if (method === "GET" && STATIC[reqPath]) {
        const [file, type] = STATIC[reqPath];
        const body = fs.readFileSync(path.join(SITE_DIR, file), "utf8");
        return { status: 200, headers: { ...baseHeaders, "content-type": type, "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'" }, bodyText: body };
      }
      if (reqPath !== "/api" || method !== "POST") return json(404, { ok: false, code: "console.not_found", error: txt("errors.notFound") });
      if (bodyText.length > MAX_BODY) return json(413, { ok: false, code: "console.too_large", error: txt("errors.tooLarge") });
      let body;
      try { body = JSON.parse(bodyText || "{}"); } catch { return json(400, { ok: false, code: "console.bad_json", error: txt("errors.badJson") }); }
      const spec = actions[body.action];
      if (!spec) return json(404, { ok: false, code: "console.unknown_action", error: txt("errors.unknownAction") });
      let cookieHeader = null;
      const ctx = {
        db, body, ip, secure, headers,
        token: cookieFrom(headers, secure),
        setCookie: (token) => {
          cookieHeader = `${sessionCookieName(secure)}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${12 * 3600}${secure ? "; Secure" : ""}`;
        },
        clearCookie: () => {
          cookieHeader = `${sessionCookieName(secure)}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
        },
      };
      if (spec.auth !== "public") {
        ctx.admin = await readSession(db, ctx.token);
        if (!ctx.admin) return json(401, { ok: false, code: "console.signed_out", error: txt("errors.signedOut") });
        if (spec.auth === "ready" && ctx.admin.mustChange) {
          return json(403, { ok: false, code: "console.password_change_required", error: txt("errors.passwordChangeRequired") });
        }
      }
      const out = await spec.run(ctx);
      return json(200, { ok: true, ...out }, cookieHeader ? { "set-cookie": cookieHeader } : {});
    } catch (e) {
      if (e instanceof ConsoleError) return json(e.status, { ok: false, code: e.code, error: e.message, ...(e.extra || {}) });
      console.error("console error:", e);
      return json(500, { ok: false, code: "console.internal", error: txt("errors.internal") });
    }
  }
  return { handle, actions };
}
