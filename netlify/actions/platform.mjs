/* The platform-admin doors (multi-campus Phase 2, W8). Like the other sign-in doors
 * they are public in the router's sense and banned from the public site surface;
 * the credential is the emailed one-time link, and the session cookie is its own
 * (__Host-spill_platform), never a staff session. platform.me and platform.signout
 * read that cookie directly; staff actions pick the session up in the router. */

import { SpillError } from "../lib/errors.mjs";
import { requestPlatformLink, exchangePlatformLink, readPlatformSession, endPlatformSession } from "../lib/domain/platform.mjs";
import { cookie, clearCookie, PLATFORM_COOKIE, readCookie } from "../lib/http.mjs";

export const platformActions = {
  "platform.request": {
    auth: "public", rate: ["platform.request.ip"],
    run: async ({ db, body }) => requestPlatformLink(db, body.email),
  },
  "platform.exchange": {
    auth: "public", rate: ["platform.exchange.ip"],
    run: async ({ db, body, setCookie }) => {
      const s = await exchangePlatformLink(db, body.token);
      setCookie(cookie(PLATFORM_COOKIE, s.token, { maxAge: 12 * 3600 }));
      return { name: s.name, email: s.email };
    },
  },
  "platform.me": {
    auth: "public", rate: ["platform.me.ip"],
    run: async ({ db, req }) => {
      const me = await readPlatformSession(db, readCookie(req, PLATFORM_COOKIE));
      if (!me) throw new SpillError("auth.required", "no platform session", { status: 401 });
      return me;
    },
  },
  "platform.signout": {
    auth: "public", rate: ["platform.me.ip"],
    run: async ({ db, req, setCookie }) => {
      await endPlatformSession(db, readCookie(req, PLATFORM_COOKIE));
      setCookie(clearCookie(PLATFORM_COOKIE));
      return { signedOut: true };
    },
  },
};
