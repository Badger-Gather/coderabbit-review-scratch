/* What the browser tests (test/*-browser.test.mjs) share: the site and the API on one local port, as ops/dev-server.mjs
 * serves them, and a signed-in page. WebKit keeps no Secure cookie on http://localhost, so the session goes on each API
 * call instead. Playwright is optional: `installed(name)` is false for a browser it hasn't installed, and the tests skip.
 * A skip is not a pass (audit S06, 4 December 2026): every browser found missing is named on a NOT-RUN line here and
 * left as a note in the trace dir, and ops/test.mjs reports the file as not-run — in its lane lines and in the map —
 * until the browser exists and the cases have actually run. */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { infoPageForPath } from "../site/shared/pages.mjs";

// SPILL_SITE_DIR=dist runs the same browser tests against the built site (npm run build › ops/artifact.mjs).
const SITE = path.resolve(import.meta.dirname, "..", process.env.SPILL_SITE_DIR || "site");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };

export let playwright = null;
try { playwright = await import("playwright"); } catch { /* not installed: every browser test skips */ }
export const installed = (name) => { try { return !!playwright && fs.existsSync(playwright[name].executablePath()); } catch { return false; } };
const missingBrowsers = new Set();
export const skipUnless = (name) => {
  if (installed(name)) return false;
  if (!missingBrowsers.has(name)) {
    missingBrowsers.add(name);
    console.log(`NOT-RUN  ${name} isn't installed for Playwright — the cases needing it will be reported as not run, not as passed`);
  }
  return `${name} isn't installed for Playwright`;
};
/* The runner's note (see the header): ops/test.mjs reads the notes in <trace>/notrun/ after the
   run and reports this file from the one naming it. Written here because this module is the one
   that knows. */
const TRACE_DIR = process.env.SPILL_TEST_TRACE;
if (TRACE_DIR) process.on("exit", () => {
  if (!missingBrowsers.size) return;
  try {
    const own = /\.test\.mjs$/.test(process.argv[1] || "")
      ? path.relative(path.resolve(import.meta.dirname, ".."), path.resolve(process.argv[1])).split(path.sep).join("/")
      : null;
    fs.mkdirSync(path.join(TRACE_DIR, "notrun"), { recursive: true });
    fs.writeFileSync(path.join(TRACE_DIR, "notrun", `${process.pid}.json`), JSON.stringify({ test: own, missing: [...missingBrowsers] }));
  } catch { /* the printed NOT-RUN line above still stands */ }
});

/* Serves `site/` and hands /api to `handle` (loadApp's). Returns { origin, close }. */
export async function serveSite(handle) {
  let origin;
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, origin);
    if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      const r = await handle(new Request(u, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      const out = {}; r.headers.forEach((v, k) => { if (k !== "set-cookie") out[k] = v; });
      res.writeHead(r.status, out); res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    let rel = decodeURIComponent(u.pathname);
    if (rel.startsWith("/portal") && !path.extname(rel)) rel = "/portal/index.html";
    // The homepage and the information pages, as ops/dev-server.mjs and netlify.toml route them.
    if (rel === "/embed" || rel === "/embed/") rel = "/embed/index.html";
    if (rel === "/") rel = "/index.html";
    else if (infoPageForPath(rel)) rel = "/info/index.html";
    const file = path.normalize(path.join(SITE, rel));
    if (!file.startsWith(SITE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://localhost:${server.address().port}`;
  return { origin, close: () => new Promise((r) => server.close(r)) };
}

/* A page signed in with `cookie` (helpers.mjs › sessionFor), collecting script errors in `errors`, on the program's
 * clock. Every API call is recorded in `log` ({ action, body }) and passes through `hooks[action]` (or `hooks["*"]`)
 * when one is set: given { action, body, route, fetch }, it returns a response to use instead (route.fulfill's
 * options), "handled" once it has answered itself (route.abort), or nothing to let the call through. */
export async function signedInPage(browser, cookie, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, locale: "en-US", timezoneId: "America/Chicago" });
  const hooks = {}, log = [];
  await context.route((u) => u.pathname === "/api" || u.pathname.startsWith("/api/"), async (route) => {
    const req = route.request();
    let body = {};
    try { body = JSON.parse(req.postData() || "{}"); } catch { /* not JSON */ }
    const action = body.action || new URL(req.url()).pathname;
    log.push({ action, body });
    const fetch = () => route.fetch({ headers: { ...req.headers(), cookie } });
    try {
      const hook = hooks[action] || hooks["*"];
      const out = hook ? await hook({ action, body, route, fetch }) : null;
      if (out === "handled") return;
      await route.fulfill(out || { response: await fetch() });
    } catch (e) { if (!/closed|disposed|Target/.test(String(e))) throw e; }   // the page went first
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Turnstile's own blob resource cannot load in Playwright's WebKit (a console error located at
  // blob:https://challenges.cloudflare.com); the widget still completes, so that one error is the
  // browser's, not the page's, and is not collected.
  page.on("console", (m) => { if (m.type() === "error" && !(m.location().url || "").startsWith("blob:https://challenges.cloudflare.com")) errors.push(m.text()); });
  return { context, page, errors, hooks, log };
}

/* The welcome pop-up (portal/welcome.js, 24 November 2026) greets a first sign-in on Today a
 * moment after the page draws — sometimes after the announcement pass a test already made. A test
 * that starts on Today closes it before driving the page: wait for its moment, Escape it, and wait
 * for it to be gone. A page it never comes to (any other page, or a person who dismissed it for
 * good) costs the wait only. */
export async function dismissWelcome(page, timeout = 12000) {
  const d = page.locator("dialog.welcome-dialog[open]");
  await d.waitFor({ state: "visible", timeout }).catch(() => {});
  if (await d.count()) {
    await page.keyboard.press("Escape");
    await d.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
  }
}

/* A JSON answer from the server with `fn(json)` applied, for a hook to return. */
export async function rewritten(fetch, fn) {
  const r = await fetch();
  const json = await r.json();
  fn(json);
  return { status: r.status(), headers: r.headers(), body: JSON.stringify(json) };
}
