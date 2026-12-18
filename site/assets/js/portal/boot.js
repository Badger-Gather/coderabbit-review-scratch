/* The portal's lean boot (speed fix, 26 November 2026).
 *
 * The portal shell used to load its whole core — every area's code — before it asked
 * the server who was signed in, so a signed-out visitor downloaded the signed-in
 * portal, was refused, and was sent to the homepage to sign in there. This boot asks
 * first, with the two small calls the answer needs (the public bundle for the words,
 * and `me`, the server's own session check — the same action, with the same session
 * rules, that the portal core has always used):
 *
 *   - signed in: the proven `me` is handed to the core (boot-me.js) and the core
 *     loads and boots exactly as it did before this change;
 *   - signed out: the visitor is sent to the homepage sign-in pop-up — the member
 *     sign-in is that pop-up (the owner, preview v6, 14 November 2026), and the
 *     core is never fetched. (An in-shell sign-in page drawn here instead was
 *     tried on 26 November 2026 and reverted the same day: the pop-up is the
 *     approved form, and without the send it never shows.)
 *
 * The master admin door (/portal/a) and the set-password page are drawn by door.js,
 * the small public module that carries just those two screens: they are the two
 * pages a signed-out visitor can reach, and the core they used to load for them is
 * served only after sign-in now (exposure fix 3, 30 November 2026). Signing in there
 * replaces the address with /portal/#/, where this boot finds the session and loads
 * the core as below.
 *
 * A boot that cannot finish never leaves the bare shell (blank-screen fixes,
 * 4 December 2026): `me` is given BOOT_CALL_TIMEOUT_MS to answer and a wait
 * past it lands on the taking-too-long state; a server fault on `me` lands on
 * the site's-trouble state, not dressed as a sign-in problem; and anything
 * else that throws — the core or the door failing to load — lands on the
 * didn't-load state (boot-screen.js). The shell's own watchdog covers the one
 * case left: this module itself never loading. */

import { call, loadBundle, BOOT_CALL_TIMEOUT_MS } from "../lib/api.js";
import { setContent } from "../lib/content.js";
import { returnTo } from "/shared/return-path.mjs";
import { setBootMe } from "./boot-me.js";

const isAdminPath = () => /^\/portal\/a\/?$/.test(location.pathname);

/* The boot failure states (boot-screen.js) are fetched only when one must be
 * drawn: this boot stays lean, and a signed-out visitor's visit fetches no
 * portal script beyond this one and boot-me.js. If even that fetch fails, the
 * shell's own watchdog draws the failed state (site/portal/index.html). */
async function showBootFailure(kind, ref = "") {
  try {
    const m = await import("./boot-screen.js");
    m.bootFailed(kind, ref);
  } catch { /* the shell's watchdog is the last resort */ }
}

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path, params: new URLSearchParams(query) };
}

(async () => {
  const bundle = await loadBundle();
  setContent(bundle.content || {});
  const { path, params } = parseHash();
  if (isAdminPath() || path === "/set-password") { await import("./door.js"); return; }
  let me = null;
  let err = null;
  try { me = await call("me", {}, { persistent: true, timeoutMs: BOOT_CALL_TIMEOUT_MS }); } catch (e) { err = e; }
  if (me) { setBootMe(me); await import("./app.js"); return; }
  if (err && err.code === "timeout") { await showBootFailure("slow", err.body && err.body.reference); return; }
  if (err && (err.code === "server.error" || err.status >= 500)) { await showBootFailure("server", err.body && err.body.reference); return; }
  /* Signed out: send the visitor to the homepage with its sign-in pop-up open,
   * carrying the error, the signed-out line and where signing in returns to —
   * the same send the portal core's sign-in route has always made (app.js ›
   * renderSignin). The sign-in route carries its own error / signed-out line;
   * any other page's refusal names its error the way the portal core always
   * has (auth.required and auth.expired carry no error line), and signing in
   * returns to the page that asked. */
  let error = "";
  let ref = "";
  let signedout = false;
  let next = returnTo(path, params);
  if (path === "/signin") {
    error = params.get("error") || "";
    ref = params.get("ref") || "";
    signedout = !!params.get("signedout");
  } else if (err && err.code && err.code !== "auth.required" && err.code !== "auth.expired") {
    error = err.code;
    ref = (err.body && err.body.reference) || "";
  }
  const q = new URLSearchParams({ signin: "1" });
  if (error) q.set("error", error);
  if (error && ref) q.set("ref", ref);
  if (signedout) q.set("signedout", "1");
  if (next) q.set("next", next);
  location.assign(`/?${q.toString()}`);
})().catch(async (e) => { console.error("portal boot failed:", e); if (!window.__spillBooted) await showBootFailure("failed"); });
