/* The Safety Exit — the handler, RUN, not read; and the two halves' one validation, compared.
 *
 * WHY THIS EXISTS. CONNECT-SAFETY-EXIT, 12 November 2026: every page of Connect carries a
 * Safety Exit — one press, no confirmation, and the browser leaves for a neutral page. The
 * failure modes are all quiet ones, and each is the kind a source-reading check blesses:
 * a press that asks the editor's save-warning first is a warning the button exists to
 * outrun; a destination read through one validation on the server and another in the
 * client is two features that agree until the day they do not; an exit that phones home
 * (an analytics event, a beacon, an action call "just to count it") is a record of the
 * very act a member took to avoid being recorded, and the privacy notice promises there
 * is none. So the section between SAFETYEXIT-START and SAFETYEXIT-END in
 * repo/assets/js/app.js is lifted whole and RUN against a small fake DOM, the way p25
 * runs the code it guards, with a window whose fetch and beacon are spies that must stay
 * at zero; and seValidDestination (netlify/actions/safetyexit.mjs) is held to the same
 * table of addresses as the client's seValidUrl, answer for answer.
 *
 * NO SERVER, NO BROWSER, NO DATABASE — it belongs in the source pass that runs on every
 * change. The router's half (tiers, the save, boot carrying the address) is
 * ops/suite_safetyexit.mjs; the button really painting, at two widths, was exercised
 * against the folded preview when the feature was built and is recorded in its handoff.
 */

import fs from "node:fs";
import { APP_JS, REPO } from "./where.mjs";
import path from "node:path";
import url from "node:url";
import { seValidDestination, seView, seCheck, SE_DEFAULT } from "../netlify/actions/safetyexit.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const app = fs.readFileSync(APP_JS, "utf8");
const components = fs.readFileSync(path.join(REPO, "assets", "css", "components.css"), "utf8");
const indexHtml = fs.readFileSync(path.join(REPO, "index.html"), "utf8");
const apiMjs = fs.readFileSync(path.join(HERE, "..", "netlify", "functions", "api.mjs"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe Safety Exit\n${"=".repeat(64)}`);

/* ------------------------------------------------------------------ the fake DOM
   Only what the lifted section touches: a class list, attributes, closest() by class,
   a style object and a measurable rect, and the queries the section makes
   (".safety-exit", ".safety-exit-static", "#btn-edit").
   The static pill carries the se-off class it stands down by. */
class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.ownerDocument = doc || null;
    this.children = [];
    this.parentNode = null;
    this.className = "";
    this.id = "";
    this.attributes = {};
    this.innerHTML = "";
    this.style = {};
    this._rect = null;
    const self = this;
    const set = () => new Set(self.className.split(/\s+/).filter(Boolean));
    this.classList = {
      add: (c) => { const s = set(); s.add(c); self.className = [...s].join(" "); },
      remove: (c) => { const s = set(); s.delete(c); self.className = [...s].join(" "); },
      contains: (c) => set().has(c),
      toggle: (c, force) => {
        const s = set();
        const want = force === undefined ? !s.has(c) : !!force;
        want ? s.add(c) : s.delete(c);
        self.className = [...s].join(" ");
        return want;
      },
    };
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === "id") this.id = String(v);
    if (k === "class") this.className = String(v);
  }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); if (this.ownerDocument) this.ownerDocument.register(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); if (c.parentNode === this) c.parentNode = null; return c; }
  getBoundingClientRect() { return this._rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  closest(sel) {
    let n = this;
    while (n) {
      if (sel.startsWith(".") && n.classList && n.classList.contains(sel.slice(1))) return n;
      n = n.parentNode;
    }
    return null;
  }
}
class Doc {
  constructor() {
    this.listeners = {};
    this.all = [];
    this.documentElement = new El("html", this);
    this.body = new El("body", this);
    this.register(this.documentElement);
    this.register(this.body);
  }
  register(el) { if (!this.all.includes(el)) this.all.push(el); }
  createElement(tag) { const el = new El(tag, this); this.register(el); return el; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type, ev) { (this.listeners[type] || []).slice().forEach((fn) => fn(ev)); }
  querySelectorAll(sel) {
    if (sel === ".safety-exit") return this.all.filter((el) => el.classList.contains("safety-exit"));
    return [];
  }
  querySelector(sel) {
    if (sel === ".site-actions .safety-exit") {
      return this.all.find((el) => el.classList.contains("safety-exit") && el.closest(".site-actions")) || null;
    }
    if (sel === ".safety-exit") return this.querySelectorAll(sel)[0] || null;
    if (sel === ".safety-exit-static") return this.all.find((el) => el.classList.contains("safety-exit-static")) || null;
    if (sel === "#btn-edit") return this.all.find((el) => el.id === "btn-edit") || null;
    return null;
  }
}

/* ------------------------------------------------------------------ the lift */
const start = app.indexOf("/* SAFETYEXIT-START */");
const end = app.indexOf("/* SAFETYEXIT-END */");
check("the safety-exit section is marked out in app.js", start >= 0 && end > start,
  `start ${start}, end ${end}`);
const section = start >= 0 && end > start ? app.slice(start, end) : "";

function build() {
  const doc = new Doc();
  const replaced = [];
  const opened = [];
  const events = [];
  let closes = 0;
  const calls = { fetch: 0, beacon: 0 };
  let now = 1000000;
  /* The tab's history, as the browser keeps it: a page the member was on before
     Connect, then the Connect page itself. location.replace overwrites the current
     entry rather than adding one — that is the whole point of leaving by replace —
     so after an exit the current entry is the destination and Back from there lands
     on the page before Connect, never on Connect. window.open and window.close are
     spies like fetch and the beacon: what they were called with, and in what order,
     is the behaviour under test. */
  const hist = ["https://example.org/before-connect", "https://home.badgersupports.org/#/home"];
  const win = {
    location: { replace: (u) => { replaced.push(u); events.push("replace"); hist[hist.length - 1] = u; } },
    open: (u, t) => { opened.push([u, t]); events.push("open"); return null; },
    close: () => { closes++; events.push("close"); },
    fetch: () => { calls.fetch++; return Promise.resolve({}); },
    navigator: { sendBeacon: () => { calls.beacon++; return true; } },
  };
  const FakeDate = { now: () => now };
  const fn = new Function("document", "window", "edt", "esc", "icon", "Date",
    section + `\nreturn { SE_DEFAULT, seValidUrl, safetyExitDestination, safetyExitApply, safetyExitGo, safetyExitPill, safetyExitSeat, safetyExitPlace, safetyExitPress, safetyExitKeys, safetyExitInit, safetyExitStaticWatch };`);
  const M = fn(doc, win, (k, d) => d, (s) => String(s), () => "<svg></svg>", FakeDate);
  return { doc, M, win, replaced, opened, events, hist, closes: () => closes, calls, advance: (ms) => { now += ms; } };
}
const clickEv = (target, extra = {}) => Object.assign({
  target, button: 0, defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; },
}, extra);
const keyEv = (key) => ({ key, keyCode: key === "Escape" ? 27 : 65 });

/* ------------------------------------------------------------------ static wiring */
check("boot installs the exit beside the fragment jumps, and asks for the destination before sign-in",
  /bareFragmentJumps\(\);\s*\n\s*emailCopyLinks\(\);\s*\n\s*safetyExitInit\(\);/.test(app) &&
  /api\("safetyExitConfig", \{\}\)/.test(app));
check("every shell render seats the floating pill for its session, and the pill no longer rides the header actions",
  (app.match(/safetyExitSeat\(!!SESSION\);/g) || []).length === 3 &&
  (app.match(/\[lbButton\(\), searchButton\(\), youPill\(\)\]/g) || []).length === 3 &&
  !/\[safetyExitPill\(\),/.test(app),
  `seat calls ${((app.match(/safetyExitSeat\(!!SESSION\);/g) || []).length)}`);
check("boot's answer is applied in loadServerData", /safetyExitApply\(r\.safety_exit\)/.test(app));
check("index.html prints the static pill, a real link at the default address",
  /<a id="safety-exit-static" class="safety-exit safety-exit-static" href="https:\/\/www\.google\.com\/">/.test(indexHtml));
check("the pill has its skin in components.css, the floating one has its fixed seat beside the Edit launcher, and the static one stands down behind it",
  /\.safety-exit\s*\{/.test(components) && /\.safety-exit-fab\s*\{\s*position:\s*fixed/.test(components) && /\.safety-exit-static\.se-off\s*\{\s*display:\s*none/.test(components),
    "the hide rule rides the pill's own class: a selector reaching back up to html can never match from inside components.css's :where(html) nesting");
check("the router registers the three actions and boot carries the destination",
  /\.\.\.safetyExitRoutes,/.test(apiMjs) && /safety_exit: seDest/.test(apiMjs));
check("the Mock answers all three actions and its boot carries the field",
  /action === "safetyExitConfig"/.test(app) && /action === "adminSafetyExit"/.test(app) &&
  /action === "adminSaveSafetyExit"/.test(app) && /safety_exit: seViewM\(s\.safety_exit_settings\)\.destination/.test(app));
check("the lifted section itself makes no network call of any kind",
  !/api\(|fetch\(|sendBeacon|XMLHttpRequest/.test(section));

/* ------------------------------------------------------------------ the destination, both halves */
const TABLE = [
  ["https://www.weather.gov/", "https://www.weather.gov/"],
  ["https://www.weather.gov", "https://www.weather.gov/"],
  ["  https://example.org/leave?x=1  ", "https://example.org/leave?x=1"],
  ["https://example.org", "https://example.org/"],
  ["http://example.org/", null],
  ["javascript:alert(1)", null],
  ["//example.org/", null],
  ["example.org", null],
  ["https://", null],
  ["https://user:pw@example.org/", null],
  ["", null],
  ["   ", null],
  [null, null],
  [undefined, null],
  [42, null],
  [{}, null],
];
{
  const { M } = build();
  let agree = true, why = "";
  for (const [input, want] of TABLE) {
    const sv = seValidDestination(input);
    const cv = M.seValidUrl(input);
    if (sv !== want || cv !== want) {
      agree = false;
      why += `\n         ${JSON.stringify(input)} -> server ${JSON.stringify(sv)}, client ${JSON.stringify(cv)}, expected ${JSON.stringify(want)}`;
    }
  }
  check("one validation, two halves: server and client answer the same for every address", agree, why.trim());
  check("the default is Google, on both halves", SE_DEFAULT === "https://www.google.com/" && M.SE_DEFAULT === SE_DEFAULT);
  const v1 = seView({ destination: "http://not-an-address" });
  check("a stored value that is not an https address falls back on read, and stays visible as stored",
    v1.destination === SE_DEFAULT && v1.stored === "http://not-an-address");
  check("a blank save clears back to the default; a bad one is a named problem; a good one is kept as written by the parser",
    seCheck({ destination: "" }).next && seCheck({ destination: "" }).next.destination === "" &&
    seCheck({ destination: "http://x.org/" }).problem === "invalid" &&
    seCheck({ destination: "https://example.org" }).next.destination === "https://example.org/");
}

/* ------------------------------------------------------------------ the press */
{
  const { doc, M, replaced, opened, events, hist, closes, calls } = build();
  /* the printed pill and the floating pill, as index.html and the shell renders leave them */
  const stat = doc.createElement("a");
  stat.className = "safety-exit safety-exit-static";
  stat.setAttribute("href", SE_DEFAULT);
  doc.body.appendChild(stat);
  const pill = M.safetyExitSeat(true);

  check("before any read answers, the destination is the default and the pill points at it",
    M.safetyExitDestination() === SE_DEFAULT && pill.getAttribute("href") === SE_DEFAULT);
  check("the pill is one node, returned every time, labelled Safety Exit with the exit icon",
    M.safetyExitPill() === pill && /Safety Exit/.test(pill.innerHTML) && /<svg/.test(pill.innerHTML));

  M.safetyExitApply("https://example.org/leave");
  check("a configured destination is honoured in every pill on the page, the static one included",
    M.safetyExitDestination() === "https://example.org/leave" &&
    pill.getAttribute("href") === "https://example.org/leave" &&
    stat.getAttribute("href") === "https://example.org/leave");
  M.safetyExitApply("http://insecure.example/");
  check("an invalid destination from a read falls back to the default everywhere",
    M.safetyExitDestination() === SE_DEFAULT && pill.getAttribute("href") === SE_DEFAULT);
  M.safetyExitApply("https://example.org/leave");

  M.safetyExitInit();
  const ev1 = clickEv(pill);
  doc.dispatch("click", ev1);
  check("a plain press is prevented and leaves by replace, for the configured address",
    ev1.defaultPrevented === true && replaced.length === 1 && replaced[0] === "https://example.org/leave",
    JSON.stringify(replaced));
  check("the press opens the destination in a new tab first, then replaces its own tab, then tries to close it",
    opened.length === 1 && opened[0][0] === "https://example.org/leave" && opened[0][1] === "_blank" &&
    events.join(",") === "open,replace,close" && closes() === 1,
    JSON.stringify(events));
  check("after the exit, Back cannot return to Connect: replace overwrote the Connect history entry",
    hist[hist.length - 1] === "https://example.org/leave" &&
    hist[hist.length - 2] === "https://example.org/before-connect" &&
    !hist.some((u) => u.indexOf("badgersupports") !== -1),
    JSON.stringify(hist));
  const ev2 = clickEv(pill, { ctrlKey: true });
  doc.dispatch("click", ev2);
  check("a modified press is the member's own business: not intercepted, no replace, no new tab",
    ev2.defaultPrevented === false && replaced.length === 1 && opened.length === 1);
  const span = doc.createElement("span");
  pill.appendChild(span);
  const ev3 = clickEv(span);
  doc.dispatch("click", ev3);
  check("a press on the pill's label counts as a press on the pill",
    ev3.defaultPrevented === true && replaced.length === 2 && opened.length === 2);
  const ev4 = clickEv(stat);
  doc.dispatch("click", ev4);
  check("the printed pill answers the same press the same way",
    ev4.defaultPrevented === true && replaced.length === 3 && replaced[2] === "https://example.org/leave" && opened.length === 3);
  check("three presses in, the exit has fetched nothing and beaconed nothing",
    calls.fetch === 0 && calls.beacon === 0, JSON.stringify(calls));
}

/* ------------------------------------------------------------------ the keys */
{
  const { doc, M, replaced, opened, advance } = build();
  M.safetyExitInit();
  doc.dispatch("keydown", keyEv("Escape"));
  doc.dispatch("keydown", keyEv("Escape"));
  check("two Escapes do not leave", replaced.length === 0);
  doc.dispatch("keydown", keyEv("Escape"));
  check("the third inside a second leaves by replace, for the default, the new tab opened first",
    replaced.length === 1 && replaced[0] === SE_DEFAULT && opened.length === 1 && opened[0][0] === SE_DEFAULT,
    JSON.stringify(replaced));
  doc.dispatch("keydown", keyEv("Escape"));
  doc.dispatch("keydown", keyEv("a"));
  doc.dispatch("keydown", keyEv("Escape"));
  doc.dispatch("keydown", keyEv("Escape"));
  check("another key starts the count over", replaced.length === 1);
  advance(1500);
  doc.dispatch("keydown", keyEv("Escape"));
  check("a slow count does not add up across the window", replaced.length === 1);
  doc.dispatch("keydown", keyEv("Escape"));
  doc.dispatch("keydown", keyEv("Escape"));
  check("three fresh Escapes inside the window leave again", replaced.length === 2 && opened.length === 2);
}

/* ------------------------------------------------------------------ the handover */
{
  const { doc, M } = build();
  const stat = doc.createElement("a");
  stat.className = "safety-exit safety-exit-static";
  doc.body.appendChild(stat);
  M.safetyExitInit();
  check("before a session seats the floating pill, the printed one stays up",
    !stat.classList.contains("se-off"));
  const pill = M.safetyExitSeat(true);
  check("once the floating pill is seated, the printed one stands down, so a page shows one pill",
    stat.classList.contains("se-off"));
  check("the seated pill is the body's own child and carries the floating seat's class",
    pill.parentNode === doc.body && pill.classList.contains("safety-exit-fab"));
  M.safetyExitSeat(false);
  check("when the session goes, the floating pill is taken down and the printed one returns",
    pill.parentNode !== doc.body && !stat.classList.contains("se-off"));
}

/* ------------------------------------------------------------------ the seat beside Edit */
{
  const { doc, M, win } = build();
  win.innerWidth = 1280;
  win.innerHeight = 800;
  const fab = doc.createElement("button");
  fab.id = "btn-edit";
  fab.className = "edit-fab";
  fab._rect = { left: 1168, top: 720, right: 1260, bottom: 768, width: 92, height: 48 };
  doc.body.appendChild(fab);
  const pill = M.safetyExitSeat(true);
  check("the pill floats immediately left of the Edit launcher, on the launcher's baseline",
    pill.style.right === "120px" && pill.style.bottom === "32px",
    JSON.stringify(pill.style));
  fab.classList.add("hide");
  M.safetyExitPlace();
  check("with the Edit launcher hidden, the pill clears back to the corner seat",
    pill.style.right === "" && pill.style.bottom === "",
    JSON.stringify(pill.style));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
