/* The door — the sign-in shell the published site serves signed-out, RUN, not read.
 *
 * WHY THIS EXISTS. Exposure fix 1, 30 November 2026: the portal's own code used to be
 * published as static files, so the whole application — every screen, action name and
 * data shape — was readable without signing in. Now the build holds those files out
 * of public/ and a function serves them behind a session (ops/publish.mjs,
 * APP_SCRIPT_FILES), and the only application script a signed-out visitor can fetch
 * is repo/assets/js/door.js: the sign-in screen's own code, carried over from app.js.
 * The failure modes are all quiet ones, and each is the kind a source-reading check
 * blesses: a default that drifts between the door's copy of the sign-in screen and
 * app.js's (the member who is signed out for a stale session would be returned to a
 * different screen than the stranger beside them); a loader that asks for the files
 * in the wrong order or without the build stamp (a stale mix, or a blank page after
 * a successful sign-in); a hand-over that never fires the application's boot. So
 * this suite holds the two files' sign-in wording to the same answers with the
 * fold's own scanner, and RUNS the door against a small fake DOM and a stubbed
 * network — the way p26 runs the code it guards — through its three arrivals: a
 * stranger (the sign-in screen paints, with the site's own words), a stored session
 * (the nine files are asked for, in order, stamped), and a Google return (the
 * session is saved exactly as the application saves it, then the files are asked
 * for).
 *
 * NO SERVER, NO BROWSER, NO DATABASE — it belongs in the source pass that runs on
 * every change. The function's own gate is readSession, the router's read, and is
 * exercised by the backend suites' session tests; the built output's side (none of
 * the nine in public/, all of them in the derived library) is auditOutput's P0 and
 * the build's own refusal, not this file's.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { APP_JS, REPO } from "./where.mjs";
import { APP_SCRIPT_FILES } from "./publish.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const DOOR_JS = path.join(REPO, "assets", "js", "door.js");
const door = fs.readFileSync(DOOR_JS, "utf8");
const indexHtml = fs.readFileSync(path.join(REPO, "index.html"), "utf8");
const fnSrc = fs.readFileSync(path.join(HERE, "..", "netlify", "functions", "app-scripts.mjs"), "utf8");
const buildSrc = fs.readFileSync(path.join(HERE, "build_public.mjs"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe door — the sign-in shell, and the application behind it\n${"=".repeat(64)}`);

/* ---------------------------------------------------------- the wording, held
   Every editable string the door carries, with its default, must be a string
   app.js carries with the SAME default: the door's screen is app.js's screen,
   and the copy index (which is built from app.js) must describe both. The
   scanner is the fold's own, so the three readers read the files one way. */
function scan(file) {
  const out = execFileSync(process.execPath, [path.join(REPO, "scripts", "scan_app_strings.mjs"), file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out);
}
const appRows = scan(APP_JS), doorRows = scan(DOOR_JS);
const appByKey = new Map();
for (const r of appRows) if (!appByKey.has(r.key)) appByKey.set(r.key, r.text);
check("the door carries sign-in wording (a scanner that finds none has gone blind)",
  doorRows.length >= 30, `scan read ${doorRows.length} rows from door.js`);
const drift = doorRows.filter((r) => !appByKey.has(r.key) || appByKey.get(r.key) !== r.text);
check("every string the door carries, app.js carries with the same default",
  drift.length === 0, drift.slice(0, 5).map((r) => `${r.key}: door ${JSON.stringify(r.text)} vs app ${JSON.stringify(appByKey.get(r.key))}`).join("; "));

/* ---------------------------------------------------------- the wiring, read
   index.html names the door and none of the nine; the function claims exactly
   the nine addresses; the door still carries its demo sentinels, without which
   the build's excision would ship the demo accounts in the one public file. */
const tags = [...indexHtml.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
check("index.html loads the door", tags.includes("assets/js/door.js"), tags.join(", "));
const named = APP_SCRIPT_FILES.filter((f) => tags.includes(f));
check("index.html names none of the application's own scripts", named.length === 0, named.join(", "));
const claimed = [...fnSrc.matchAll(/"\/(assets\/js\/[^"]+)"/g)].map((m) => m[1]);
const claimSet = new Set(claimed);
check("the function claims exactly the application's addresses",
  claimSet.size === APP_SCRIPT_FILES.length && APP_SCRIPT_FILES.every((f) => claimSet.has(f)),
  [...claimSet].join(", "));
check("the function answers the scripts private and no-cache with an ETag, so a load revalidates and unchanged bytes are answered 304 (burn hunt round 3, deliberate)",
  fnSrc.includes('"cache-control": "private, no-cache"') && fnSrc.includes("etag") && fnSrc.includes("if-none-match"));
check("the door's loader keeps the application's files in order (script async off)",
  /s\.async = false/.test(door));
check("both of the door's load paths fire the application's boot event",
  (door.match(/dispatchEvent\(new Event\("DOMContentLoaded"/g) || []).length >= 2);
check("the build's stamp is hashed over the application's scripts too",
  buildSrc.includes("appScriptBodies.get(rel)"));
check("the door keeps its demo sentinels, so the build can cut the demo accounts out of it",
  door.includes("/* BUILD:DEMO-ONLY-START") && door.includes("/* BUILD:DEMO-ONLY-END */"));

/* ---------------------------------------------------------- the fake DOM
   Only what the door touches on these three paths: a view to paint into,
   elements that absorb their wiring, storage, and a network that answers the
   three public actions. Scripts the door asks for are captured, not run —
   the application's own boot is the application's business, and what this
   suite owes is proof the door asked for the right files and fired the
   hand-over event. */
class El {
  constructor(tag) {
    this.tagName = String(tag || "div").toUpperCase();
    this.children = []; this.style = {}; this.dataset = {}; this.attributes = {};
    this.innerHTML = ""; this.textContent = ""; this.value = ""; this.checked = false;
    this.hidden = false; this.id = ""; this.className = ""; this._q = new Map();
    this.classList = { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } };
  }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === "id") this.id = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  removeAttribute(k) { delete this.attributes[k]; }
  hasAttribute(k) { return k in this.attributes; }
  insertAdjacentHTML() {}
  replaceChildren() {}
  addEventListener() {} removeEventListener() {}
  appendChild(c) { this.children.push(c); return c; }
  querySelector(sel) { if (!this._q.has(sel)) this._q.set(sel, new El("div")); return this._q.get(sel); }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() {} blur() {} click() {} remove() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
}
const storage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _map: m };
};

function runDoor({ search = "", session = null } = {}) {
  const view = new El("main"); view.id = "view";
  const scripts = [], dispatched = [];
  const head = new El("head");
  head.appendChild = (c) => { scripts.push(c); return c; };
  const byId = new Map([["view", view]]);
  const documentStub = {
    readyState: "complete", title: "", body: new El("body"), head,
    getElementById: (id) => { if (!byId.has(id)) byId.set(id, new El("div")); return byId.get(id); },
    querySelector: () => new El("div"),
    querySelectorAll: () => [],
    createElement: (tag) => new El(tag),
    addEventListener() {},
    dispatchEvent: (ev) => { dispatched.push(ev.type); return true; },
  };
  const local = storage(), sess = storage();
  if (session) sess.setItem("bsi_session", JSON.stringify(session));
  const answers = {
    safetyExitConfig: { ok: true, destination: "https://www.google.com/" },
    signinConfig: { ok: true, google: false, quotes: [], split: false, captchaSiteKey: "" },
    signinFinish: { ok: true, token: "tok-1", user: { username: "a@wisc.edu", mustChange: false }, prefs: {}, items: [], itemNotes: [] },
  };
  const sandbox = {
    console, setTimeout, clearTimeout, Promise, JSON, Math, Date, URL, URLSearchParams,
    document: documentStub,
    location: { hash: "", search, href: "https://home.badgersupports.org/", assign() {}, replace() {} },
    localStorage: local, sessionStorage: sess,
    navigator: {},
    Event: class { constructor(type) { this.type = type; } },
    fetch: (u, opts) => {
      const body = JSON.parse(opts.body);
      const res = answers[body.action] || { ok: false, error: "unknown" };
      return Promise.resolve({ headers: { get: () => "" }, json: async () => res });
    },
  };
  sandbox.addEventListener = () => {};
  sandbox.removeEventListener = () => {};
  sandbox.window = sandbox;
  sandbox.CONFIG = { API_URL: "/api", BUILD_STAMP: "vtest123" };
  vm.createContext(sandbox);
  vm.runInContext(door, sandbox, { filename: "door.js" });
  return { view, scripts, dispatched, local, sess };
}
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 10)); };

/* A stranger: the sign-in screen paints, with the site's own words on it. */
{
  const { view } = runDoor({});
  await flush();
  check("a stranger gets the sign-in form", view.innerHTML.includes('id="f-signin"'),
    view.innerHTML.slice(0, 200));
  check("the painted screen carries the site's own heading",
    view.innerHTML.includes('data-edit="app:signin:heading"') && view.innerHTML.includes(">Sign In<"),
    view.innerHTML.slice(0, 300));
  check("the painted screen carries the email and password fields",
    view.innerHTML.includes('id="in-user"') && view.innerHTML.includes('id="in-pass"'));
}

/* A stored session: the nine files, in order, stamped; then the hand-over. */
{
  const { scripts, dispatched } = runDoor({ session: { token: "tok-0", user: { username: "a@wisc.edu" }, prefs: {} } });
  await flush();
  const want = ["assets/js/ui/dom.js", "assets/js/ui/components.js", "assets/js/ui/router.js",
    "assets/js/ui/shell.js", "assets/js/track-index.js", "assets/js/app.js", "assets/js/icons.js",
    "assets/js/module-skills.js", "assets/js/key-aliases.js"];
  check("a stored session asks for the application's files at once",
    scripts.length === want.length, `asked for ${scripts.length}`);
  check("the files are asked for in the order index.html used to print them, with the build stamp",
    scripts.every((s, i) => s.src === want[i] + "?v=vtest123"),
    scripts.map((s) => s.src).join(", "));
  for (const s of scripts) s.onload && s.onload();
  await flush();
  check("once the files are in, the door fires the application's boot event",
    dispatched.includes("DOMContentLoaded"), dispatched.join(", "));
}

/* A Google return: the session is saved as the application saves it, and the
   files are asked for. */
{
  const { scripts, sess } = runDoor({ search: "?google=done" });
  await flush();
  const saved = JSON.parse(sess.getItem("bsi_session") || "null");
  check("a Google return saves the session the sign-in answered with",
    !!saved && saved.token === "tok-1" && saved.user && saved.user.username === "a@wisc.edu",
    JSON.stringify(saved));
  check("a Google return asks for the application's files",
    scripts.length === 9, `asked for ${scripts.length}`);
}

/* A Google return whose first load stumbles: one of the nine files refuses
   (the cold start the retry exists for), the door redraws the sign-in
   screen and retries after 1500 ms. The retry must ask ONLY for the file
   that refused, and the boot event must fire exactly once, when that file
   lands. Asking for files that already ran is what stacked the shells on
   6 December 2026: every re-run of app.js leaves another boot listener
   behind, and the retry's dispatch boots every copy, each mounting its own
   header and footer. The browser side of this same proof — the counts in a
   real page — is the rig run recorded in the build's handoff. */
{
  const { scripts, dispatched } = runDoor({ search: "?google=done" });
  await flush();
  check("a stumbled load: the first ask is still all nine files",
    scripts.length === 9, `asked for ${scripts.length}`);
  const refused = scripts.find((s) => s.src.startsWith("assets/js/icons.js"));
  for (const s of scripts) {
    if (s === refused) { s.onerror && s.onerror(); }
    else { s.onload && s.onload(); }
  }
  await flush();
  check("a stumbled load: the boot event has not fired on the failure",
    dispatched.filter((t) => t === "DOMContentLoaded").length === 0, dispatched.join(", "));
  await new Promise((r) => setTimeout(r, 1700));   /* finishSignin's retry rides a real 1500 ms timer */
  check("the retry asks only for the file that refused",
    scripts.length === 10 && scripts[9].src.startsWith("assets/js/icons.js"),
    scripts.map((s) => s.src).join(", "));
  scripts[9].onload && scripts[9].onload();
  await flush();
  check("once the refused file lands, the boot event fires exactly once",
    dispatched.filter((t) => t === "DOMContentLoaded").length === 1, dispatched.join(", "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
