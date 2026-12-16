/* The whole site, running on this machine, for nothing.
 *
 * Serves the built pages and routes /api to the very same function file Netlify runs, backed
 * by a Postgres that lives inside this process. No account, no deploy, no credits. Every
 * check in ops/ can be pointed at it with SITE=http://127.0.0.1:8888.
 *
 * Why it exists: a production deploy costs 15 credits and there are 300 a month on the free
 * plan, so building this by deploying after every edit spent the month in a day. Deploy
 * previews are free and production deploys are not, and neither is needed to see whether a
 * screen works.
 *
 *   node ops/dev.mjs                 build, migrate, serve
 *   node ops/dev.mjs --seed          …and create the demo accounts
 *   node ops/dev.mjs --keep          …and keep the database in .local-db/ between runs
 *   node ops/dev.mjs --no-build      …and serve the pages already in public/ instead of rebuilding
 *                                  them. ops/check.mjs passes it only after its own build step
 *                                  has just passed, so each suite stops rebuilding the same tree.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { useSyncOff } from "../netlify/lib/sync-off.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 8888);
const args = new Set(process.argv.slice(2));

process.env.BSI_LOCAL_DB = "1";
if (args.has("--keep")) process.env.BSI_LOCAL_DB_PATH = path.join(ROOT, ".local-db");
/* Local only, and it never leaves this machine. The deployed site's key is a different value
   held as a Netlify environment variable. */
process.env.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET || "local-build-key";
/* The leaders mailing list feeder's key on the rig, so ops/suite_matrix.mjs and
   ops/suite_newsletters.mjs can reach ingestNewsletter. A local constant like the one above; on the
   live site the variable is set in Netlify and nowhere else. */
process.env.NEWSLETTER_INGEST_KEY = process.env.NEWSLETTER_INGEST_KEY || "local-mail-key";
/* The email sender's key on the rig (WELCOME-EMAIL), so ops/suite_matrix.mjs and ops/suite_mail.mjs can reach
   mailTransport. Local, like the two above; the live value is a Netlify variable and nowhere else. */
process.env.MAIL_TRANSPORT_KEY = process.env.MAIL_TRANSPORT_KEY || "local-send-key";
/* The newsletter script's key on the rig (addendum 14), so ops/suite_opens.mjs can reach registerEmailSend and
   markEmailSent. Local, like the three above; the live value is a Netlify variable and nowhere else. */
process.env.EMAIL_SENDS_KEY = process.env.EMAIL_SENDS_KEY || "local-sends-key";
/* The volunteer backup workbook's key on the rig (VOLUNTEER SIGN-UPS, 20 Oct 2026), so ops/suite_matrix.mjs reaches
   volBackup. Local, like the four above; the live value is a Netlify variable and nowhere else. */
process.env.VOL_BACKUP_KEY = process.env.VOL_BACKUP_KEY || "local-backup-key";
/* The sign-in CAPTCHA's keys on the rig (CAPTCHA-GATE, 13 November 2026): Cloudflare's published
   test pair, so a challenged sign-in on the rig can be answered with any token through the stand-in
   below instead of a call to Cloudflare. Local only, like the rest; the live site key and secret
   are Netlify variables and the secret is nowhere else. An explicit environment wins, so a run can
   also point the rig at the real test endpoint or a dead address and watch the gate fail closed. */
process.env.TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY || "1x00000000000000000000AA";
process.env.TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY || "1x0000000000000000000000000000000AA";
process.env.TURNSTILE_VERIFY_URL = process.env.TURNSTILE_VERIFY_URL || `http://127.0.0.1:${PORT}/__local/siteverify`;
/* Badger SPILL's three on the rig (netlify/lib/spill-service.mjs), so ops/suite_matrix.mjs can reach
   the signed actions and a local Badger SPILL can sign in through this rig. Local constants like the
   three above, read from ops/fixtures/demo-account.json; the live values are Netlify variables only. */
{
  const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
  process.env.SPILL_SERVICE_KEYS = process.env.SPILL_SERVICE_KEYS ||
    JSON.stringify({ [fx.SPILL_SERVICE_KEY_ID]: { secret: fx.SPILL_SERVICE_SECRET } });
  process.env.SPILL_SSO_SECRET = process.env.SPILL_SSO_SECRET || fx.SPILL_SSO_SECRET;
  /* And the public website's one (netlify/lib/public-service.mjs), 20 October 2026, so ops/suite_public.mjs
     and the matrix can reach publicEvents and publicResourceExport. Written as an `if`, not `||`: gates/portready.mjs
     reads any `process.env.<name with SITE> ||` as a check's target address, and this is a key, not a target. */
  if (!process.env.PUBLIC_SITE_SERVICE_KEYS)
    process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [fx.PUBLIC_SITE_SERVICE_KEY_ID]: { secret: fx.PUBLIC_SITE_SERVICE_SECRET } });
  process.env.SPILL_SSO_CLIENTS = process.env.SPILL_SSO_CLIENTS ||
    JSON.stringify({ "badger-spill": { redirect: ["http://localhost:8888/api/auth/callback", "http://127.0.0.1:8888/api/auth/callback"] } });
  /* And the public website's staff sign-in (netlify/actions/publicsite.mjs), 20 October 2026, so a local public site
     (its npm run dev, on 8899 or 8901) can sign a director in through this rig. Local constants like the rest. */
  process.env.PUBLIC_SSO_SECRET = process.env.PUBLIC_SSO_SECRET || fx.PUBLIC_SSO_SECRET;
  process.env.PUBLIC_SSO_CLIENTS = process.env.PUBLIC_SSO_CLIENTS ||
    JSON.stringify({ "badgersupports-public": { redirect: ["http://localhost:8899/api/auth/callback", "http://localhost:8901/api/auth/callback"] } });
}

/* THE SYNCS ON THE RIG (10 December 2026): the syncs are off in the shipped code
   (netlify/lib/sync-off.mjs — his ruling of 10 December 2026), and the rig exists so
   the suites can prove the syncs' working paths, so the rig lifts the switch in this
   process only. Rig only, like everything above: ops/dev.mjs is never deployed, the
   shipped table is what production runs, and ops/suite_quiet.mjs proves the off state
   in-process against that table. */
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });

/* --no-build, 20 October 2026: ops/check.mjs booted this file once per suite, and every boot rebuilt
   the same public/ — 28 identical builds a run, about two and a half minutes of the 815 seconds
   measured that day. The runner builds once and passes this flag only when that build passed.
   Without public/index.html there is nothing to serve, so it builds anyway rather than serve nothing. */
if (args.has("--no-build") && fs.existsSync(path.join(PUBLIC, "index.html"))) {
  console.log("serving the pages already built in public/ (--no-build)");
} else {
  console.log("building the pages…");
  execFileSync("node", [path.join(HERE, "build_public.mjs")], { stdio: "inherit" });
}

const { default: handler } = await import("../netlify/functions/api.mjs");
const { default: editorCopyHandler } = await import("../netlify/functions/editor-copy.mjs");
const { default: appScriptsHandler } = await import("../netlify/functions/app-scripts.mjs");
const { APP_SCRIPTS } = await import("../netlify/lib/builtin-appscripts.mjs");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain",
  /* the email pictures in repo/assets/email/, which the Email pane's preview draws from the rig */
  ".gif": "image/gif" };
/* Text only. A PNG or a WebP is already compressed and gzipping it costs CPU to make it
   slightly bigger, which is why no CDN does it either. */
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".svg", ".txt"]);

/* ---------- THE HEADERS THE REAL SITE SENDS, READ OUT OF THE FILE THAT DECLARES THEM ----------
   P1-A3, 5 August 2026, and the same argument A1 made about gzip: a rig that does not send what
   the CDN sends produces measurements that are wrong in one direction and look like the site
   rather than the rig. Netlify applies netlify.toml's [[headers]] blocks; this rig applied none
   of them, so a cache rule could be written, deployed and completely wrong and nothing on this
   machine would ever have said so.

   PARSED FROM netlify.toml RATHER THAN RESTATED HERE. A second copy of a cache policy is the
   defect class this repo has paid for four times; the rule keeps exactly one home and this
   reads it. The subset understood is the subset that file uses — `for = "<path>"` and a
   `[headers.values]` table of `Key = "value"` — and a block shape it does not recognise is
   skipped rather than guessed at. Matching mirrors Netlify's: an exact path, or a trailing `*`
   as a prefix. Later blocks win over earlier ones for the same header name, which is why "/*"
   sits at the top of that file and the specific rules sit below it. */
const HEADER_RULES = (() => {
  const toml = path.join(ROOT, "netlify.toml");
  if (!fs.existsSync(toml)) return [];
  const rules = [];
  let cur = null, inValues = false;
  for (const raw of fs.readFileSync(toml, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line === "[[headers]]") { cur = { for: "", values: {} }; rules.push(cur); inValues = false; continue; }
    if (line.startsWith("[")) { inValues = !!cur && line === "[headers.values]"; continue; }
    if (!cur) continue;
    const m = line.match(/^([A-Za-z0-9_-]+)\s*=\s*"(.*)"$/);
    if (!m) continue;
    if (inValues) cur.values[m[1]] = m[2];
    else if (m[1] === "for") cur.for = m[2];
  }
  return rules.filter((r) => r.for);
})();
function headersFor(pathname) {
  const applied = {};
  for (const r of HEADER_RULES) {
    const hit = r.for.endsWith("*") ? pathname.startsWith(r.for.slice(0, -1)) : pathname === r.for;
    if (hit) Object.assign(applied, r.values);
  }
  return applied;
}

/* THE SESSION COOKIE'S LOCAL SHAPE (30 November 2026). The session cookie is
   __Host-bsi_sess, and a browser will not store a __Host- cookie on plain
   http at all: with its Secure flag the prefix demands a secure origin, and
   without it the prefix demands the flag - so the Secure-strip this rig has
   always done (at /api and the Google callback, below) left the browser's
   jar empty and every later request a stranger's. That never mattered while
   the application's scripts were static files; since the door (exposure
   fix 1) they are answered by a function behind the session, so the door's
   sign-in could not complete here and the bundle gate's render half timed
   out on a sign-in form that never went away. The cookie therefore goes
   out under BOTH names: localSetCookie takes Secure off (as it always
   has) and, for the session cookie, adds a twin under the legacy name
   bsi_sess - the name the router and the editor's copy already read as
   the same session. A browser on plain http cannot store the __Host-
   twin and keeps the legacy one; the check suites, which read the
   session cookie out of Set-Cookie by its product name, keep finding
   that name (an earlier shape of this fix renamed the cookie outright,
   and ten of the sign-in suite's checks lost the session entirely).
   On the way in, functionHeaders presents a lone legacy-named cookie
   under its __Host- name, so each function is handed exactly what
   Netlify would hand it. Rig only: this file is never deployed, and
   on the live site the cookie keeps its prefix and its flag. */
const localSetCookie = (c) => {
  const stripped = c.replace(/;\s*Secure/i, "");
  if (!/^__Host-bsi_sess=/.test(stripped)) return [stripped];
  return [stripped, stripped.replace(/^__Host-bsi_sess=/, "bsi_sess=")];
};
const functionHeaders = (req) => {
  const raw = req.headers && req.headers.cookie;
  if (!raw || /__Host-bsi_sess=/.test(raw) || !/(^|;\s*)bsi_sess=/.test(raw)) return req.headers;
  return { ...req.headers, cookie: raw.replace(/(^|;\s*)bsi_sess=/, "$1__Host-bsi_sess=") };
};

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
  /* PASSKEYS, 13 November 2026 — THE ORIGIN THE BROWSER ACTUALLY USED. The function's
     cross-site check (fromAnotherSite in netlify/functions/api.mjs) compares the Origin
     header against the request URL's own origin, and this rig used to build every request
     on 127.0.0.1 whatever the browser's address bar said — so a browser visiting through
     localhost had every POST refused as cross-site. localhost matters now: it is the only
     loopback name a WebAuthn RP ID can be (Chromium refuses an IP address as an RP ID), so
     the native passkey ceremonies can only be exercised through it. The Host header is
     honoured only when it names a loopback host; anything else falls back to 127.0.0.1. */
  const hostHdr = String(req.headers.host || "");
  const selfOrigin = `http://${/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(hostHdr) ? hostHdr : `127.0.0.1:${PORT}`}`;

  /* THE OPEN-COUNT PICTURE (addendum 14): the function's own answer, byte for byte and with its own headers only —
     netlify.toml's [[headers]] do not reach a function's answer on the live site (measured on /api), so none are added
     here either. */
  /* GOOGLE-SIGNIN, 30 October 2026 — the address Google sends a browser back to, a GET answered with a 303, handed to
     the function exactly as Netlify hands it (netlify/functions/api.mjs config.path). The Set-Cookie headers are passed
     through one by one, Secure taken off as /api does below, because this rig is plain http. */
  /* CAPTCHA-GATE, 13 November 2026 — A STAND-IN SITEVERIFY, so the rig's sign-in gate can be
     exercised with no call off this machine. It answers the way Cloudflare answers for the
     published test secrets: the always-pass secret accepts any token, the always-fail secret
     refuses it, the spent secret calls it used, and any other secret is one it does not know.
     Rig only: ops/dev.mjs is never deployed. */
  if (u.pathname === "/__local/siteverify") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const form = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
    const secret = form.get("secret") || "";
    const answer =
      secret === "1x0000000000000000000000000000000AA" ? { success: true, hostname: "example.com", action: "login", "error-codes": [] }
      : secret === "3x0000000000000000000000000000000AA" ? { success: false, "error-codes": ["timeout-or-duplicate"] }
      : secret === "2x0000000000000000000000000000000AA" ? { success: false, "error-codes": ["invalid-input-response"] }
      : { success: false, "error-codes": ["invalid-input-secret"] };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(answer));
    return;
  }
  if (u.pathname === "/api/google/callback") {
    let out;
    try { out = await handler(new Request(`${selfOrigin}${u.pathname}${u.search}`, { method: req.method, headers: functionHeaders(req) })); }
    catch (e) { console.error("the function threw:", e); res.writeHead(500); res.end(); return; }
    const headers = {};
    out.headers.forEach((v, k) => { if (k.toLowerCase() !== "set-cookie") headers[k] = v; });
    const cookies = typeof out.headers.getSetCookie === "function" ? out.headers.getSetCookie() : [];
    if (cookies.length) headers["set-cookie"] = cookies.flatMap(localSetCookie);
    res.writeHead(out.status, headers);
    res.end();
    return;
  }
  if (u.pathname.startsWith("/o/") || u.pathname.startsWith("/p/")) {
    let out;
    try { out = await handler(new Request(`${selfOrigin}${u.pathname}`, { method: req.method, headers: functionHeaders(req) })); }
    catch (e) { console.error("the function threw:", e); res.writeHead(500); res.end(); return; }
    const headers = {};
    out.headers.forEach((v, k) => { headers[k] = v; });
    res.writeHead(out.status, headers);
    res.end(req.method === "HEAD" ? undefined : Buffer.from(await out.arrayBuffer()));
    return;
  }
  if (u.pathname === "/api") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    /* The function is handed a real Request and gives back a real Response — the same objects
       Netlify hands it, so nothing here is a stand-in for the thing being tested. */
    const request = new Request(`${selfOrigin}/api`, {
      method: req.method,
      headers: functionHeaders(req),
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    let out;
    try { out = await handler(request); }
    catch (e) {
      console.error("the function threw:", e);
      out = new Response(JSON.stringify({ ok: false, error: "Something went wrong. Try again.", detail: String(e && e.stack || e) }),
        { status: 200, headers: { "content-type": "application/json" } });
    }
    const body = await out.text();
    /* netlify.toml's own rules first, so /api's `Cache-Control: no-store` is on this reply here
       exactly as it is in production. The function's own headers below WIN, and they win by
       name rather than by spelling: node lower-cases nothing for you, so `Cache-Control` from
       the toml and `cache-control` from the function would both have gone out and the reply
       would have carried the header twice. */
    const headers = {};
    for (const [k, v] of Object.entries(headersFor(u.pathname))) headers[k.toLowerCase()] = v;
    let joinedSetCookie = "";
    out.headers.forEach((v, k) => {
      /* Secure cookies are dropped by a browser on plain http, and 127.0.0.1 is treated as a
         secure origin anyway — so the flag comes off here and nowhere else. Set-Cookie is
         collected on its own and set below, cookie by cookie: forEach joins repeated
         Set-Cookie headers into one string, and the twin localSetCookie adds cannot
         ride inside a joined string. */
      if (k.toLowerCase() === "set-cookie") { joinedSetCookie = v; return; }
      headers[k] = v;
    });
    const apiCookies = typeof out.headers.getSetCookie === "function" && out.headers.getSetCookie().length
      ? out.headers.getSetCookie()
      : [];
    if (apiCookies.length) headers["set-cookie"] = apiCookies.flatMap(localSetCookie);
    else if (joinedSetCookie) headers["set-cookie"] = joinedSetCookie.replace(/;\s*Secure/i, "");
    res.writeHead(out.status, headers);
    res.end(body);
    return;
  }

  /* THE EDITOR'S COPY FILES (source-exposure fixes, 15 November 2026): not static files
     any more — the fold withholds them and netlify/functions/editor-copy.mjs answers their
     addresses behind a session check, so the rig hands those two addresses to the function
     exactly as Netlify does, before the static fallthrough below would 404 them. */
  if (u.pathname === "/assets/js/copy-index.js" || u.pathname === "/assets/js/copy-text.js"
      || /^\/assets\/v\/[^/]+\/js\/(copy-index|copy-text)\.js$/.test(u.pathname)) {
    let out;
    try { out = await editorCopyHandler(new Request(`${selfOrigin}${u.pathname}${u.search}`, { method: req.method, headers: functionHeaders(req) })); }
    catch (e) { console.error("the function threw:", e); res.writeHead(500); res.end(); return; }
    const headers = {};
    out.headers.forEach((v, k) => { headers[k] = v; });
    res.writeHead(out.status, headers);
    res.end(Buffer.from(await out.arrayBuffer()));
    return;
  }

  /* THE APPLICATION SCRIPTS (source-exposure fix, 30 November 2026): not static
     files any more either — the build collects them into netlify/lib/builtin-appscripts.mjs
     and netlify/functions/app-scripts.mjs answers their addresses, at the plain address
     and under the versioned one, only behind a live session. The rig hands those
     addresses to the function exactly as Netlify does; without a session the function
     answers 403 and the sign-in screen stays a screen, here as on the live site. */
  {
    const plainKey = u.pathname.slice(1);
    const versionedTail = (u.pathname.match(/^\/assets\/v\/[^/]+\/(.+)$/) || [])[1];
    if (Object.hasOwn(APP_SCRIPTS, plainKey) || (versionedTail && Object.hasOwn(APP_SCRIPTS, "assets/" + versionedTail))) {
      let out;
      try { out = await appScriptsHandler(new Request(`${selfOrigin}${u.pathname}${u.search}`, { method: req.method, headers: functionHeaders(req) })); }
      catch (e) { console.error("the function threw:", e); res.writeHead(500); res.end(); return; }
      const headers = {};
      out.headers.forEach((v, k) => { headers[k] = v; });
      res.writeHead(out.status, headers);
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
  }

  const rel = u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname.slice(1));
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); return;
  }
  const ext = path.extname(file);
  const type = TYPES[ext] || "application/octet-stream";
  let body = fs.readFileSync(file);
  const headers = { "content-type": type, ...headersFor(u.pathname) };
  /* ---------- THE SAME BYTES THE REAL SITE PUTS ON THE WIRE ----------
     P1-A1, 5 August 2026. Netlify compresses every text response; this rig did not, so
     intranet.css went over the wire at 154 KB here and 30 KB in production. That is only ever
     invisible until somebody measures a first paint on a throttled connection — and then every
     timing taken here is wrong in the same direction, by the compression ratio, and looks like
     the site being slow rather than the rig being honest about nothing.
     Only when the browser asks for it, only for the text types, and Vary so a cache never
     serves a compressed body to a client that did not ask. Set BSI_DEV_NO_GZIP=1 to turn it
     off, which is how the two sets of numbers in that task's report were taken. */
  if (COMPRESSIBLE.has(ext) && !process.env.BSI_DEV_NO_GZIP
      && /\bgzip\b/i.test(String(req.headers["accept-encoding"] || ""))) {
    body = zlib.gzipSync(body);
    headers["content-encoding"] = "gzip";
    headers["vary"] = "Accept-Encoding";
  }
  headers["content-length"] = body.length;
  res.writeHead(200, headers);
  res.end(body);
});

await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

if (args.has("--seed")) {
  const call = (action, payload) => fetch(`http://127.0.0.1:${PORT}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  }).then((r) => r.json());

  const made = await call("bootstrap", {
    secret: process.env.BOOTSTRAP_SECRET, username: "director@wisc.edu",
    password: "local-demo-1", name: "Demo Director", tier: "super", replace: true,
  });
  console.log(made.ok ? "  seeded director@wisc.edu / local-demo-1  (super admin)"
                      : `  could not seed: ${JSON.stringify(made)}`);
}

console.log(`\n  the site is at http://127.0.0.1:${PORT}`);
console.log(`  the database is in ${process.env.BSI_LOCAL_DB_PATH ? "this folder, kept between runs" : "memory, gone when this stops"}`);
console.log(`  point any check at it:  SITE=http://127.0.0.1:${PORT} node ops/p2_accept.mjs`);
console.log(`  stop it with Ctrl-C\n`);
