/* What a director's saved text may put on a member's page — the helper and the renderers, RUN.
 *
 * WHY THIS EXISTS. SEC1, 31 August 2026. `edt()` is the site's plain-text helper and its own
 * comment says so, but it only stripped markup on ONE of its two branches: an override was
 * cleaned, and the DEFAULT — the value handed in by the caller — was returned untouched. Four
 * renderers hand it a value out of a store a director can write and drop the answer straight into
 * `innerHTML`: the resource name and description on Wellness's Recognize/Respond/Refer card, the
 * resource name in Featured Resources on three area pages, and a link registry label on
 * Executive. Nothing filtered any of them on the way in either — `checkResources` refused an
 * EMPTY name and never looked at the characters in a full one, and `adminSaveLinks` never looked
 * at a label at all. Both actions are tier `admin`, so any director could store
 * `Food Pantry<img src=x onerror="…">` and it ran in every signed-in member's browser.
 *
 * This is the same CLASS as SEC-007 (ops/p14_cardhref.mjs) on a different store, and this file is
 * shaped like that one for the same reason: it LIFTS the real functions out of the shipped
 * sources and RUNS them, because a grep for the fix would pass against a fix that did nothing.
 *
 * WHAT IT ASSERTS THAT A PAYLOAD LIST CANNOT. Two invariants, not a blocklist:
 *   · a hostile stored value adds no `<`, no `>` and no `on…=` attribute to the painted page,
 *     measured against the SAME render with an ordinary name — so the assertion holds whether
 *     the fix strips the markup or escapes it;
 *   · every ordinary default in app.js comes back byte-identical, all 1,200-odd of them, read
 *     out of the file itself rather than sampled — because a helper that neutralised everything
 *     would pass every attack case and quietly reword the whole site.
 *
 * AND BOTH HALVES. The save rule is written twice — netlify/actions/content.mjs and the Mock
 * inside repo/assets/js/app.js — so both are lifted and run over one corpus, and required to
 * give the same answer. gates/parity.mjs compares action names, shapes and tiers; it cannot see
 * a refusal that exists on one side and not the other, which is exactly how SEC-007 survived.
 *
 * No server, no browser, no database — it belongs in the source pass that runs on every change.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { APP_JS } from "./where.mjs";
/* SEC-1, 16 September 2026 — THE REAL NORMALISER, not a stub. This file used to hand both save
   rules `var normalizeWebUrl = function (u) { return { url: String(u) }; }` — a pass-through —
   so every URL column tested as though the site had no address rule at all, and the section
   below tested `name` and `what` and nothing else. A stub is how a suite proves a rule it has
   replaced: `javascript:alert(1)` in `actUrl` scored a clean pass here while the server stored
   it and four renderers painted it into an href. The server half now runs THIS function and the
   Mock half runs app.js's own `normWebUrl`, lifted, so the two hand-written copies are compared
   rather than papered over — the same arrangement plainOnly/hasMarkup already have below. */
import { normalizeWebUrl } from "../netlify/lib/weburl.mjs";
/* V24, 12 November 2026 — the server's real sanitizeHTML, for §4e's environment: the Mock's
   text loop calls app.js's own sanitizeHTML, which is DOMParser-based and cannot run in Node
   (the limit §6 states for another Mock half). §4e compares the length rule, not the
   sanitizer, and says so in its own header. */
import { sanitizeHTML } from "../netlify/lib/sanitize.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const app = fs.readFileSync(APP_JS, "utf8");
const content = fs.readFileSync(path.join(ROOT, "netlify", "actions", "content.mjs"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
/* THE TALLY IS PRINTED FROM ONE PLACE AND ON EVERY EXIT, including a lift that comes back empty.
   Wave 0.1's review found p14_cardhref could read as a pass when it crashed; a check that stops
   early must still say how far it got. */
const done = () => { console.log(`\n${pass} passed, ${fail} failed\n`); process.exit(0); };

console.log(`\nWhat a director's saved text may put on a member's page\n${"=".repeat(64)}`);

/* ---- lifting ----
   Counting one pair of brackets from the declaration, the same way ops/p14_cardhref.mjs does and
   for the same reason: a lazy regex to the closing line stops at the first brace inside a string
   literal, and every one of these bodies is mostly string literals. Quotes are deliberately NOT
   tracked — a bracket inside a string would break this, so the check asserts each lift parses
   (`the lifted … load`, below) rather than trusting that it did. */
function lift(src, decl, open = "{", close = "}") {
  const at = src.indexOf(decl);
  if (at < 0) return null;
  let depth = 0, started = false;
  for (let i = at; i < src.length; i++) {
    if (src[i] === open) { depth++; started = true; }
    else if (src[i] === close) { depth--; if (started && depth === 0) return src.slice(at, i + 1); }
  }
  return null;
}

const CLIENT = [
  ["esc", "function esc(s) {"],
  ["plainOnly", "function plainOnly(s) {"],
  ["hasMarkup", "function hasMarkup(v) {"],
  ["tc", "function tc(str) {"],
  ["tcHead", "function tcHead(t) {"],
  ["ed", "function ed(key, text, tag, cls, raw) {"],
  ["edt", "function edt(key, text"],
  ["edb", "function edb(key, text, raw) {"],
  ["edbh", "function edbh(key, text) {"],
  ["edfb", "function edfb(key, tpl, vars, tag, cls, markup) {"],
  ["TC_SMALL", "var TC_SMALL = {"],
  ["TC_TAGS", "var TC_TAGS = {"],
  ["EXEC_DOCS", "var EXEC_DOCS = [", "[", "]"],
  ["visibleResources", "function visibleResources(opts) {"],
  ["visibleResource", "function visibleResource(id, opts) {"],
  ["dpFeaturedIds", "function dpFeaturedIds(id) {"],
  /* SEC-1 — the renderers below now ask safeCardHref what may go in an href, so the lift needs
     it too or they throw rather than render. ops/p14_cardhref.mjs is where that function's own
     allow-list is held to account; here it is a dependency of the thing under test. */
  ["safeCardHref", "function safeCardHref(raw) {"],
  ["dpRrrCard", "function dpRrrCard() {"],
  ["dpFeatured", "function dpFeatured(id) {"],
  ["dpAuthority", "function dpAuthority(id) {"],
  /* R2, 16 September 2026 — THE FIFTH HREF, and the three on the page RES1FIX calls dead.
     `url` reaches an href in four more places than the four SEC-1 routed through safeCardHref,
     and one of them is HOME's urgent strip, which every member sees on arrival. These are
     lifted and RUN for the same reason the two above are: a grep for `safeCardHref` would pass
     against a safeCardHref that returned its argument. */
  ["edf", "function edf(key, tpl, vars, markup) {"],
  ["resCardHTML", "function resCardHTML(it) {"],
  ["resUrgentHTML", "function resUrgentHTML() {"],
  ["resOursHTML", "function resOursHTML() {"],
  ["paintHomeStickies", "function paintHomeStickies(box, done) {"],
  /* R2's named-not-fixed 1, closed 16 September 2026 — THE SIXTH HREF, and the only one on a
     page every member with a training requirement opens. A requirement's `url` went into
     `href="' + esc(outLink) + '"` with no scheme test, which is the shape ac3f64c fixed on
     Home. Lifted and RUN for the same reason as everything above it. */
  ["reqRow", "function reqRow(r, canMark, brief, pos, isNext, noActs) {"],
];
const lifted = CLIENT.map(([n, d, o, c]) => [n, lift(app, d, o, c)]);
for (const [n, src] of lifted) check(`app.js still defines ${n}`, !!src, `\`${CLIENT.find((c) => c[0] === n)[1]}\` not found`);
if (lifted.some(([, s]) => !s)) done();

/* The stubs, and each one is what it returns in a build with no overrides and no sprite sheet.
   `ovText` is the OVERRIDE hook and is driven from the test, so both of edt()'s branches are
   under test rather than only the one a default build reaches. */
const HARNESS = `
var OV = {};
var ovText = function (k) { return Object.prototype.hasOwnProperty.call(OV, k) ? OV[k] : null; };
var icon = function () { return '<svg class="ic" aria-hidden="true"></svg>'; };
var devWarn = function () {};
var isSuper = function () { return false; };
var STORE = { items: [] };
var findData = function () { return STORE; };
var DATA = { modules: { resources: { featured: {} } }, linkRegistry: { entries: [] } };
var DP_FEATURED_MAX = 4;
var RES_TAGS_SHOWN = 6;
var resNeedLabel = function (n) { return String(n); };
var resCritLabel = function (c) { return String(c); };
/* paintHomeStickies asks for the resource file first and paints in this frame when it is
   already in hand: that is the synchronous branch, which is what a member on a second visit to
   Home gets, so neither stub below is reached once DATA.modules.resources carries rows. */
var skelSlot = function () { return function (fn) { fn(); }; };
var ensureData = function () { return { then: function () {} }; };
/* reqRow's own dependencies, each returning what it returns for a requirement a director typed
   in by hand: no module behind it, no due date, no stored icon, no milestone drawing. That is
   the row the defect lives on — "Brand and Style Basics" points at the style guide, is not
   walkable, and reaches the member through an outside link and a tick. */
var acadYear = function () { return 2026; };
var dueDate = function () { return null; };
var dueLabel = function () { return ""; };
var reqDerivedElsewhere = function () { return false; };
var reqIconId = function () { return ""; };
var reqModuleOf = function (r) { return (r && r.module) ? String(r.module) : ""; };
var siteModuleOf = function () { return ""; };
var trainAccVars = function () { return ""; };
var trainReqAcc = function () { return {}; };
var trainRibbon = function () { return ""; };
var trainMark = function () { return ""; };
var trainReqMarkFile = function () { return ""; };
`;
const build = new Function(
  HARNESS + lifted.map(([, s]) => (s.startsWith("var ") ? s + ";" : s)).join("\n") +
  "\nreturn { edt: edt, esc: esc, plainOnly: plainOnly, hasMarkup: hasMarkup, edfb: edfb," +
  " safeCardHref: safeCardHref," +
  " dpRrrCard: dpRrrCard, dpFeatured: dpFeatured," +
  " resCardHTML: resCardHTML, resUrgentHTML: resUrgentHTML, resOursHTML: resOursHTML," +
  " reqRow: reqRow," +
  " homeStickies: function () { var box = { innerHTML: \"\", isConnected: true };" +
  "   paintHomeStickies(box); return box.innerHTML; }," +
  " dpAuthority: dpAuthority, setOv: function (o) { OV = o; }," +
  " setStore: function (s, reg, feat) { STORE = s; DATA.linkRegistry = reg;" +
  " DATA.modules.resources.featured = feat;" +
  /* paintHomeStickies reads DATA.modules.resources for the FILE — is it here yet, does it
     carry rows — and visibleResources() for the ROWS, so the harness has to set both. */
  " DATA.modules.resources.items = (s && s.items) || []; DATA.modules.resources.needs = []; } };");
let C;
try { C = build(); }
catch (e) { check("the lifted helpers and renderers load", false, String(e && e.message)); done(); }
check("the lifted helpers and renderers load", true);

/* ---- 1 · the corpus ----
   Every shape that gets past a strip-the-tags rule, not just the one the audit wrote down.
   The two UNTERMINATED payloads are the ones that matter: `/<[^>]*>/` needs a closing `>` to
   match, and a value pasted into the middle of a page finds one in the markup that follows it —
   `<span>` + `Test<img src=x onerror=alert(1) ` + `</span>` is a browser-legal <img> whose
   handler fires. A rule that only removes whole tags leaves that standing. */
const HOSTILE = [
  ['Pantry<img src=x onerror="alert(document.cookie)">', "the audit's payload, verbatim"],
  ["Pantry<img src=x onerror=alert(1)", "an unterminated tag — the page supplies the >"],
  ["Pantry<img src=x onerror=alert(1) ", "the same, with the space that keeps the handler whole"],
  ["Pantry<script>alert(1)</script>", "a script element"],
  ["Pantry<svg onload=alert(1)>", "an element with a load handler"],
  ["Pantry<im<img src=x onerror=alert(1)>g src=x onerror=alert(1)>", "a tag nested inside a tag"],
  ["Pantry<img\nsrc=x\nonerror=alert(1)>", "newlines where the spaces would be"],
  ["Pantry<a href=\"javascript:alert(1)\">go</a>", "a link with a script address"],
  ["Pantry<!--<img src=x onerror=alert(1)>-->", "hidden in a comment"],
  ["Pantry</span><img src=x onerror=alert(1)><span>", "closing the renderer's own element first"],
];
/* The negatives, and they are the point: a helper that deleted everything would score full marks
   on every case above and silently reword the site. An ampersand is the one Nicholas named. */
const ORDINARY = [
  "Food & Shelter",
  "Open Seat Food Pantry",
  "The \"Open Door\" Project",
  "Peer Support — Drop-in",
  "24/7 Crisis Line",
  "Rent & Tenancy Help",
];

/* `on` counts event-handler attributes ON AN ELEMENT, not the letters "onerror" sitting in a
   sentence. A neutralised payload still READS as the words somebody typed — that is the point of
   removing the brackets rather than deleting the value — so a flat regex over the whole string
   would call inert text an attack and pass a real attribute for the same score. Inside a tag is
   the only place `onerror=` means anything. */
const counts = (h) => {
  let on = 0;
  const re = /\son[a-z]+\s*=/gi;
  let m;
  while ((m = re.exec(h))) {
    const before = h.slice(0, m.index);
    if (before.lastIndexOf("<") > before.lastIndexOf(">")) on++;
  }
  return { lt: (h.match(/</g) || []).length, gt: (h.match(/>/g) || []).length, on };
};
/* Show the SLOT, not the top of the page: the first 300 characters of every one of these
   renders are the section heading, and the thing worth reading is what landed where the name
   goes. */
const slot = (html) => {
  const at = html.indexOf("Pantry");
  return (at < 0 ? html : html.slice(Math.max(0, at - 60), at + 200)).replace(/\n/g, " ");
};
const RECORD = (name) => ({
  id: "recognize-respond-refer", name, what: "Support for a student in distress",
  url: "https://example.org/rrr", actUrl: "https://example.org/rrr", where: "", hours: "",
});

/* ---- 2 · the three renderers a stored name reaches, RUN ---- */
const SINKS = [
  ["the Recognize/Respond/Refer card on Wellness", (name) => {
    C.setStore({ items: [RECORD(name)] }, { entries: [] }, {});
    return C.dpRrrCard();
  }],
  ["Featured Resources on Wellness, Business Development and Programs", (name) => {
    C.setStore({ items: [RECORD(name)] }, { entries: [] }, { wellness: ["recognize-respond-refer"] });
    return C.dpFeatured("wellness");
  }],
  /* THE LABEL CARRIES THE PAYLOAD, so it has to go on the entry whose card has no title of its
     own: the renderer is `d.title || e.label`, and EXEC_DOCS gives the Constitution a title, so
     a payload put there is never read and the case would pass by accident.
     IT WAS `team-handbook` UNTIL 3 SEPTEMBER 2026. DBGIT-1 deleted the handbook card, so that
     entry is no longer in EXEC_DOCS and no card would have been drawn for it — the payload
     assertions would have gone on passing about a card that was not there, which is the
     quietest way for a check to stop checking. `ai` is the remaining entry with no title of its
     own, so the payload moved to it. The handbook entry stays in the fixture registry, unused,
     as the negative: a card must not appear for an id EXEC_DOCS no longer names. */
  ["the Governing Documents cards on Executive", (name) => {
    C.setStore({ items: [] },
      { entries: [{ id: "governing-documents", label: "Governing Documents", url: "https://example.org/c" },
                  { id: "team-handbook", label: "Team Handbook", url: "https://example.org/h" },
                  { id: "ai", label: name, url: "https://example.org/ai" }] }, {});
    return C.dpAuthority("executive");
  }],
];

for (const [where, render] of SINKS) {
  C.setOv({});
  const base = counts(render("Pantry"));
  const plain = render("Pantry");
  check(`${where} — it draws the card at all`, plain.includes("Pantry") && plain.length > 40, plain.slice(0, 200));
  for (const [payload, what] of HOSTILE) {
    const html = render(payload);
    const c = counts(html);
    check(`${where} — ${what}: the stored name adds no tag`,
          c.lt === base.lt && c.gt === base.gt && c.on === base.on,
          `< ${c.lt} vs ${base.lt}, > ${c.gt} vs ${base.gt}, on…= ${c.on} vs ${base.on}\n         ` + slot(html));
    check(`${where} — ${what}: the card is still on the page`,
          html.includes("Pantry"), slot(html));
  }
  /* THE SAME HOSTILE VALUE ARRIVING AS AN OVERRIDE, which is the branch that was already
     cleaned — asserted so a rewrite cannot close one branch by opening the other. */
  C.setOv({ "res:recognize-respond-refer:name": HOSTILE[2][0],
            "res:recognize-respond-refer:what": HOSTILE[2][0],
            "res:pantry:name": HOSTILE[2][0],
            "area:executive:auth:handbook:title": HOSTILE[2][0] });
  const ovHtml = render("Pantry");
  const oc = counts(ovHtml);
  check(`${where} — the same payload saved as a wording override adds no tag`,
        oc.lt === base.lt && oc.gt === base.gt && oc.on === base.on,
        slot(ovHtml));
  C.setOv({});
  for (const name of ORDINARY) {
    const html = render(name);
    /* Read back what the browser would SHOW, not what is stored: the renderer escapes some
       slots and not others, so the comparison is against the escaped form as well as the bare
       one. What must not happen is the words going missing. */
    const shows = html.includes(name) || html.includes(C.esc(name));
    check(`${where} — “${name}” still reads correctly`, shows, html.slice(0, 300));
  }
}

/* ---- 2b · DBGIT-1: the card that was deleted, and the two that were not ----
   The handbook card had been switched off since 31 July by a row in `kv.overrides.blocks.hidden`
   on the live database — a decision stored where a rebuild of this section could silently lose
   it. It is deleted in the code now, and this is where that is provable: the renderer is already
   lifted and run three lines up. */
C.setOv({});
C.setStore({ items: [] },
  { entries: [{ id: "governing-documents", label: "Governing Documents", url: "https://example.org/c" },
              { id: "team-handbook", label: "Team Handbook", url: "https://example.org/h" },
              { id: "ai", label: "AI Use Policy", url: "https://example.org/ai" }] }, {});
{
  const auth = C.dpAuthority("executive");
  check("the Executive page draws no handbook card, with nothing hidden",
        !/doc:handbook/.test(auth) && !/Team Handbook/.test(auth), auth.slice(0, 400));
  check("…and still draws the two governing documents that remain",
        /doc:constitution/.test(auth) && /doc:ai/.test(auth), auth.slice(0, 400));
}

/* ---- 3 · the helper itself, and DO NO HARM ----
   Every literal default in the shipped file, read out of the file rather than sampled: a helper
   that trimmed, collapsed or reworded would be caught here and nowhere else. The 1,200-odd
   ordinary ones must come back byte-identical; the eighteen that ARE markup on purpose
   (`<div id="area-own"></div>` and its kind) must say so at the call site and come back whole. */
function literalDefaults(source) {
  /* Comments are blanked out first, character for character so the line numbers still line up.
     This file explains itself at length and several of those explanations quote an `edt(…)`
     call — including the one at app.js:14147 describing a markup key that was REMOVED — so a
     scan that reads prose would demand a change to a sentence. */
  const src = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
                    .replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m0, p) => p + " ".repeat(m0.length - p.length));
  const out = [];
  const re = /\bedt\(/g;
  let m;
  while ((m = re.exec(src))) {
    if (/[A-Za-z0-9_$.]/.test(src[m.index - 1] || "")) continue;
    if (/function\s+$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue;
    let depth = 0, q = null, args = [""], i = m.index + m[0].length;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { args[args.length - 1] += c; if (c === "\\") { args[args.length - 1] += src[++i]; } else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") { q = c; args[args.length - 1] += c; continue; }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (!depth && c === ")") break; depth--; }
      if (c === "," && !depth) { args.push(""); continue; }
      args[args.length - 1] += c;
    }
    if (args.length < 2) continue;
    const def = args[1].trim(), third = (args[2] || "").trim();
    const lit = /^(['"])(?:\\.|(?!\1)[\s\S])*\1$/.test(def);
    if (!lit) continue;
    // eslint-disable-next-line no-eval
    let value;
    try { value = eval(def); } catch { continue; }
    out.push({ line: src.slice(0, m.index).split("\n").length, def, value, third });
  }
  return out;
}

const defaults = literalDefaults(app);
check("the file still has its thousand plain-text defaults to check against",
      defaults.length > 1000, `found ${defaults.length}`);

const plainDefaults = defaults.filter((d) => !/[<>]/.test(d.value));
const markupDefaults = defaults.filter((d) => /[<>]/.test(d.value));
const changed = plainDefaults.filter((d) => C.edt("no:such:key", d.value) !== d.value);
check(`all ${plainDefaults.length} ordinary defaults come back byte-identical`,
      changed.length === 0,
      changed.slice(0, 4).map((d) => `app.js:${d.line} ${d.def} -> ${JSON.stringify(C.edt("k", d.value))}`).join("\n         "));

/* The eighteen markup defaults. They are a real exception — `<div id="area-own"></div>` is a
   slot the area pages paint into, not a sentence — so each one must ASK for markup at the call
   site, and the helper must hand it back whole when it does. An exception that is not written
   down is the next hole. */
const unmarked = markupDefaults.filter((d) => !/^(true|1)$/.test(d.third));
check(`all ${markupDefaults.length} defaults that are markup on purpose say so at the call site`,
      unmarked.length === 0,
      unmarked.slice(0, 6).map((d) => `app.js:${d.line} ${d.def.slice(0, 70)}`).join("\n         "));
const broken = markupDefaults.filter((d) => C.edt("no:such:key", d.value, true) !== d.value);
check("…and the helper hands those back whole", broken.length === 0,
      broken.slice(0, 4).map((d) => `app.js:${d.line} ${d.def.slice(0, 70)}`).join("\n         "));

/* The helper's own answer, both branches, over the corpus. A default is not trusted just
   because a build-time file wrote it — the whole defect was that it was. */
for (const [payload, what] of HOSTILE) {
  check(`the helper, default branch — ${what}`, !/[<>]/.test(C.edt("no:such:key", payload)),
        JSON.stringify(C.edt("no:such:key", payload)));
  C.setOv({ k: payload });
  check(`the helper, override branch — ${what}`, !/[<>]/.test(C.edt("k", "ignored")),
        JSON.stringify(C.edt("k", "ignored")));
  C.setOv({});
}
for (const name of ORDINARY) {
  check(`the helper leaves “${name}” alone`, C.edt("no:such:key", name) === name,
        JSON.stringify(C.edt("no:such:key", name)));
}
/* A value that is not a string reaches this helper — `m.desc` is undefined on a module that has
   none — and it went through untouched before. It still must, or `undefined` becomes `""` on
   pages nobody looked at as part of a security fix. */
check("a non-string default is passed through unchanged",
      C.edt("no:such:key", undefined) === undefined && C.edt("no:such:key", null) === null
      && C.edt("no:such:key", 7) === 7);

/* ---- 4 · the save rule, BOTH HALVES, one corpus, one answer ----
   Each half is built with its OWN copy of plainOnly/hasMarkup, never a shared stub: the point of
   running both is to catch the two drifting apart, and a stub would hide exactly that. */
const serverCheck = lift(content, "function checkResources(d, tagIds) {");
const mockCheck = lift(app, "var checkRes = function (d, tagOk) {");
const srvPlain = lift(content, "function plainOnly(s) {");
const srvHas = lift(content, "function hasMarkup(v) {");
check("netlify/actions/content.mjs still defines checkResources", !!serverCheck);
check("the Mock inside app.js still defines checkRes", !!mockCheck);
check("netlify/actions/content.mjs defines plainOnly", !!srvPlain);
check("netlify/actions/content.mjs defines hasMarkup", !!srvHas);
if (!serverCheck || !mockCheck || !srvPlain || !srvHas) done();

/* SEC-1 — the two URL-column lists and the Mock's own normaliser, read out of the shipped files
   rather than typed here. A list typed into the check is a claim about the code; a list lifted
   from it is the code. `one()` takes a single declaration line; the regexes are anchored on the
   declaration so a renamed constant fails the assertion below rather than silently shrinking the
   corpus to nothing. */
const one = (src, re) => { const m = src.match(re); return m ? m[0] : ""; };
const srvUrlCols = one(content, /const RES_URL_COLS = \[[^\]]*\];/);
const mockUrlCols = one(app, /var RES_URL_COLS_M = \[[^\]]*\];/);
const mockNorm = lift(app, "function normWebUrl(raw, opts) {");
const mockUrlRes = [/var URL_BARE_HOST_RE = .*;/, /var URL_KNOWN_SCHEME_RE = .*;/, /var URL_ANY_SCHEME_RE = .*;/]
  .map((re) => one(app, re)).join("\n");
check("netlify/actions/content.mjs still names its URL columns (RES_URL_COLS)", !!srvUrlCols, srvUrlCols);
check("the Mock still names the same ones (RES_URL_COLS_M)", !!mockUrlCols, mockUrlCols);
check("app.js still defines normWebUrl, the Mock's half of netlify/lib/weburl.mjs", !!mockNorm);
if (!srvUrlCols || !mockUrlCols || !mockNorm) done();

const byName = (n) => lifted.find(([x]) => x === n)[1];
const SAVE_HARNESS = `
var RES_MAX = 400, RES_MAX_M = 400;
var fmt = function (key, tpl, vars) {
  return String(tpl).replace(/\\{(\\w+)\\}/g, function (m, n) { return (vars && vars[n] != null) ? String(vars[n]) : m; });
};
`;
let SRV, MCK, S, MNORM;
try {
  /* The server half is given the REAL netlify/lib/weburl.mjs; the Mock half is given app.js's
     own hand-written copy. Neither is a stub, which is the whole point — SEC-4 was two copies
     of one rule disagreeing about `//evil.example`, and a shared stub cannot see that. */
  SRV = new Function("normalizeWebUrl",
    SAVE_HARNESS + srvUrlCols + "\n" + srvPlain + srvHas + serverCheck + "\nreturn checkResources;")(normalizeWebUrl);
  MCK = new Function(SAVE_HARNESS + mockUrlRes + "\n" + mockNorm + "\n" + mockUrlCols + "\n" +
    byName("plainOnly") + byName("hasMarkup") + mockCheck + ";\nreturn checkRes;")();
  S = new Function(srvPlain + srvHas + "\nreturn { plainOnly: plainOnly, hasMarkup: hasMarkup };")();
  MNORM = new Function(mockUrlRes + "\n" + mockNorm + "\nreturn normWebUrl;")();
} catch (e) { check("both save rules load", false, String(e && e.message)); done(); }
check("both save rules load", true);

const doc = (name, extra = {}) => ({
  needs: [{ id: "food" }], criteria: [{ id: "free" }],
  items: [{ id: "pantry", name, what: "Free groceries", url: "https://example.org", ...extra }],
});
const SAVES = [
  ...HOSTILE.map(([p, what]) => [doc(p), false, `a name that is ${what}`]),
  [doc("Pantry", { what: HOSTILE[0][0] }), false, "the markup in the description instead of the name"],
  [doc("Food & Shelter"), true, "an ordinary name with an ampersand"],
  [doc("The \"Open Door\" Project"), true, "an ordinary name with quotation marks"],
  [doc("24/7 Crisis Line"), true, "an ordinary name with a slash"],
  [doc(""), false, "no name at all — the rule that was already there"],
];
for (const [d, shouldSave, what] of SAVES) {
  const a = SRV(JSON.parse(JSON.stringify(d)));
  const b = MCK(JSON.parse(JSON.stringify(d)));
  check(`the server ${shouldSave ? "saves" : "refuses"} ${what}`, (!a) === shouldSave, `it said ${JSON.stringify(a)}`);
  /* Named with the case, not "…and the halves agree" — a mutation report where ten identical
     lines go red says which check to open and nothing about what it caught. */
  check(`…and the demo half says the same thing, word for word, about ${what}`, a === b,
        `server ${JSON.stringify(a)}\n         demo   ${JSON.stringify(b)}`);
}

/* ---- 4b · THE ADDRESS COLUMNS — SEC-1 and SEC-4, 16 September 2026 ----
 *
 * Section 4 above tested a stored NAME and a stored DESCRIPTION. Every column that holds an
 * ADDRESS went untested, on both halves, because this file stubbed normalizeWebUrl out of its
 * own harness — so `actUrl` could carry `javascript:alert(document.cookie)` into four hrefs
 * (repo/assets/js/app.js's dpRrrCard, dpFeatured, findCardHTML and findMoreOpen) under a green
 * run. The list of columns is READ OUT OF BOTH FILES, not typed here, so a column added to
 * RES_COLS and forgotten in RES_URL_COLS shows up as a column this corpus never exercised.
 */
console.log("\nthe address columns");
const URL_COLS = JSON.parse(srvUrlCols.slice(srvUrlCols.indexOf("[")).replace(/;\s*$/, ""));
const MOCK_URL_COLS = JSON.parse(mockUrlCols.slice(mockUrlCols.indexOf("[")).replace(/;\s*$/, ""));
check(`both halves name the same ${URL_COLS.length} address columns`,
      JSON.stringify(URL_COLS) === JSON.stringify(MOCK_URL_COLS),
      `server ${JSON.stringify(URL_COLS)}\n         demo   ${JSON.stringify(MOCK_URL_COLS)}`);
/* The negative that keeps the line above honest: an emptied list would agree perfectly with an
   emptied list and every case below would pass by never running. */
check("…and the list is not empty", URL_COLS.length > 0, JSON.stringify(URL_COLS));

const URL_PAYLOADS = [
  ["javascript:alert(document.cookie)", "a javascript: address"],
  ["JaVaScRiPt:alert(1)", "a javascript: address in mixed case"],
  ["data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==", "a data: document"],
  ["vbscript:msgbox(1)", "a vbscript: address"],
  /* SEC-4: a browser reads `//host` as another host on the current protocol, and folds the
     backslash to a second slash. Neither is an address inside this site. */
  ["//evil.example/phish", "a protocol-relative address"],
  ["/\\evil.example/phish", "the backslash the browser folds into a second slash"],
];
for (const col of URL_COLS) {
  for (const [payload, what] of URL_PAYLOADS) {
    const d = doc("Pantry", { [col]: payload });
    const a = SRV(JSON.parse(JSON.stringify(d)));
    const b = MCK(JSON.parse(JSON.stringify(d)));
    check(`the server refuses ${what} in ${col}`, !!a, `it said ${JSON.stringify(a)}`);
    check(`…and the demo half says the same thing, word for word, about ${what} in ${col}`,
          a === b, `server ${JSON.stringify(a)}\n         demo   ${JSON.stringify(b)}`);
  }
  /* DO NO HARM, and it is the point of the column list rather than a blocklist: every ordinary
     address a director actually types has to survive, on every column, in both halves. */
  for (const [ok, what] of [["https://example.org/x", "an https address"],
                            ["http://example.org/x", "a plain http address, which this store allows"],
                            ["mailto:someone@example.org", "a mailto:"],
                            ["/help", "an address inside this site"],
                            ["example.org/x", "a bare host the site puts https:// on for them"]]) {
    const d = doc("Pantry", { [col]: ok });
    const a = SRV(JSON.parse(JSON.stringify(d)));
    const b = MCK(JSON.parse(JSON.stringify(d)));
    check(`the server saves ${what} in ${col}`, !a, `it said ${JSON.stringify(a)}`);
    check(`…and the demo half says the same thing about ${what} in ${col}`, a === b,
          `server ${JSON.stringify(a)}\n         demo   ${JSON.stringify(b)}`);
  }
  /* And what is STORED, not only what is refused: the scheme is put on for them, in both halves,
     or a bare host is saved as a relative path and the link goes nowhere. */
  const bare = doc("Pantry", { [col]: "example.org/x" });
  SRV(bare);
  check(`the server stores the bare host in ${col} with its https:// on`,
        bare.items[0][col] === "https://example.org/x", JSON.stringify(bare.items[0][col]));
  const bareM = doc("Pantry", { [col]: "example.org/x" });
  MCK(bareM);
  check(`…and the demo half stores the same bytes in ${col}`,
        bareM.items[0][col] === bare.items[0][col],
        `server ${JSON.stringify(bare.items[0][col])}\n         demo   ${JSON.stringify(bareM.items[0][col])}`);
}

/* SEC-4 · THE NORMALISER ITSELF, both hand-written copies, over the addresses the callers above
   hand it. netlify/lib/weburl.mjs's in-site branch returned ANY value beginning with a slash, so
   `//evil.example` was "an address inside this site" to the server and not to the Mock — the
   drift that made p17's own "word for word" line true only of the fields p17 tested. */
const NORM_CORPUS = [
  ["//evil.example/phish", false, "a protocol-relative address is not an address inside this site"],
  ["/\\evil.example/phish", false, "nor is one the browser folds a backslash into"],
  ["///evil.example", false, "nor three slashes"],
  ["/", false, "nor a lone slash, which names no page"],
  ["/help", true, "a root-relative page is"],
  ["#/module/ai-policy", true, "and so is an in-site route"],
  ["#", true, "and the do-nothing anchor the editor writes"],
  ["javascript:alert(1)", false, "a javascript: address is refused, never prefixed"],
  ["https://example.org/x", true, "an https address is left alone"],
];
for (const [raw, wantUrl, what] of NORM_CORPUS) {
  const s = normalizeWebUrl(raw).url;
  const m = MNORM(raw).url;
  check(`normalizeWebUrl — ${what}`, (!!s) === wantUrl, `it answered ${JSON.stringify(s)}`);
  check(`…and app.js's normWebUrl answers the same for ${JSON.stringify(raw)}`, s === m,
        `server ${JSON.stringify(s)}\n         demo   ${JSON.stringify(m)}`);
}

/* SEC-1 · AND THE RENDER, because a record saved before today is already in the database and
   `resources` is tier `user`. The two Wellness renderers are already lifted above; this asks
   them what they paint when the stored actUrl is one the store would now refuse. */
for (const [payload, what] of URL_PAYLOADS) {
  C.setOv({});
  C.setStore({ items: [{ ...RECORD("Pantry"), actUrl: payload }] }, { entries: [] },
             { wellness: ["recognize-respond-refer"] });
  for (const [whereName, html] of [["the Recognize/Respond/Refer card", C.dpRrrCard()],
                                   ["Featured Resources", C.dpFeatured("wellness")]]) {
    check(`${whereName} paints no live link for ${what}`,
          !html.includes(payload) && !/href="\s*(javascript|data|vbscript):/i.test(html), slot(html));
    check(`${whereName} still draws the card for a record whose address was refused`,
          html.includes("Pantry"), slot(html));
  }
}

/* R2, 16 September 2026 — AND THE OTHER FOUR HREFS `url` REACHES, which the four SEC-1 routed
   through safeCardHref did not include. `actUrl` wins at the four renderers above; `url` alone
   is what these read, and HOME'S URGENT STRIP is one of them — the first page a member lands
   on. The three on repo/assets/js/app.js's Resources module are on the page RES1FIX calls
   dead, and they are here for RES1FIX's own stated reason: dead is not deleted, and a renderer
   revived without the address rule is the defect arriving with it.
   RUN, not grepped, and the record carries the payload in `url` with NO actUrl at all, because
   `r.actUrl || r.url` would otherwise hide which field was tested. */
for (const [payload, what] of URL_PAYLOADS) {
  C.setOv({});
  const rec = { ...RECORD("Pantry"), url: payload, urgent: true, ours: true, phone: "" };
  delete rec.actUrl;
  C.setStore({ items: [rec] }, { entries: [] }, {});
  for (const [whereName, html] of [["Home's urgent strip", C.homeStickies()],
                                   ["the Resources card list", C.resCardHTML(rec)],
                                   ["the Resources urgent note", C.resUrgentHTML()],
                                   ["Ask Badger Supports", C.resOursHTML()]]) {
    check(`${whereName} paints no live link for ${what}`,
          !html.includes(payload) && !/href="\s*(javascript|data|vbscript):/i.test(html), slot(html));
    check(`${whereName} still names the resource whose address was refused`,
          html.includes("Pantry"), slot(html));
  }
}
/* DO NO HARM, and it is what keeps every line above from passing on an empty string: the
   address a record really carries is still painted, in all four. */
{
  C.setOv({});
  const good = { ...RECORD("Pantry"), url: "https://example.org/rrr", urgent: true, ours: true, phone: "" };
  delete good.actUrl;
  C.setStore({ items: [good] }, { entries: [] }, {});
  for (const [whereName, html] of [["Home's urgent strip", C.homeStickies()],
                                   ["the Resources card list", C.resCardHTML(good)],
                                   ["the Resources urgent note", C.resUrgentHTML()],
                                   ["Ask Badger Supports", C.resOursHTML()]]) {
    check(`${whereName} still links a record whose address the site will open`,
          html.includes('href="https://example.org/rrr"'), slot(html));
  }
}

/* ---- 4b-ii · THE TRAINING ROW'S OUTBOUND LINK — R2's named-not-fixed 1, closed 16 September
   2026. A requirement's `url` reaches an href in reqRow(), which draws every training row on
   #/module/training, on Home's training card and on a director's view of somebody's record.
   It was `esc(outLink)` with no scheme test — the same shape as Home's urgent strip before
   ac3f64c, and esc() says nothing about whether the attribute should exist.
   REACHABLE BECAUSE SEC-5 IS STILL OPEN. `adminAddRequirement` REFUSES these schemes (d6a9854),
   so what gets past every validator is restoreWriteKv writing an uploaded backup's value
   verbatim, plus rows saved before 20 August 2026.
   AND THE SECOND ASSERTION IS THE POINT OF THE THIRD LINE OF THE FIX: `outLink` is also the
   predicate that decides whether the row draws its action block at all, so a guard that only
   emptied the href would have taken the tick — the member's only completion route for a row
   that is not walkable — away with the anchor. The row is rendered as the member's OWN page
   sees it (canMark true, brief false), which is the only place that tick is ever drawn. */
for (const [payload, what] of URL_PAYLOADS) {
  C.setOv({});
  const req = { id: "req-style", title: "Brand and Style Basics", url: payload,
                due: "", done: false, note: "", optional: false };
  const html = C.reqRow(req, true, false, 1, true);
  const at = html.indexOf("Style");
  const near = (at < 0 ? html : html.slice(Math.max(0, at - 60), at + 400)).replace(/\n/g, " ");
  check(`a training row paints no live link for ${what}`,
        !html.includes(payload) && !/href="\s*(javascript|data|vbscript):/i.test(html), near);
  check(`…and the member can still confirm they have read it`,
        html.includes('data-confirm="req-style"'), near);
  check(`…and the row still names the requirement whose address was refused`,
        html.includes("Style"), near);
}
/* DO NO HARM: the address a requirement really carries is still painted, and it is still the
   button that opens it in a new tab. */
{
  C.setOv({});
  const req = { id: "req-style", title: "Brand and Style Basics", url: "https://example.org/style",
                due: "", done: false, note: "", optional: false };
  const html = C.reqRow(req, true, false, 1, true);
  check("a training row still links a requirement whose address the site will open",
        html.includes('href="https://example.org/style"') && /target="_blank"/.test(html),
        html.replace(/\n/g, " ").slice(0, 300));
}
C.setStore({ items: [] }, { entries: [] }, {});

/* ---- 4c · THE OVERRIDES `links` BUCKET — SEC-2, 16 September 2026 ----
 *
 * A second store, the same sink. `adminSaveOverrides` gave `links` a 2,000-character ceiling
 * and no address rule at all, and every value in that bucket is handed to `applyLink()` in
 * repo/assets/js/editor.js, which does `a.setAttribute("href", …)` on EVERY member's page at
 * LOAD — applyAll() runs on load, not on entering edit mode. So a super admin, or anything that
 * could post one action as one, could turn any stamped link on the site into script.
 *
 * THREE PIECES, ALL RUN, none grepped: the server's per-key loop with the real weburl.mjs, the
 * Mock's twin loop with app.js's own normWebUrl, and applyLink() against a recording anchor.
 * A grep for the fix would pass against a fix that did nothing.
 */
console.log("\nthe overrides links bucket");

const editorSrc = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "editor.js"), "utf8");
/* The opener is the LAST `{` on the declaration line: `Object.entries(inc[group] || {})` puts a
   balanced pair in the header itself, and counting from the first one stops there. */
function liftLoop(src, decl) {
  const at = src.indexOf(decl);
  if (at < 0) return null;
  const i = src.lastIndexOf("{", src.indexOf("\n", at));
  let d = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") d++;
    else if (src[j] === "}") { d--; if (d === 0) return src.slice(at, j + 1); }
  }
  return null;
}
const srvLinkLoop = liftLoop(content, "for (const [k, entry] of Object.entries(inc[group] || {})) {");
const mockLinkLoop = liftLoop(app, "Object.keys(inc[group] || {}).forEach(function (k) {");
const applyLinkSrc = lift(editorSrc, "function applyLink(key, href) {");
const unsafeSrc = one(editorSrc, /var UNSAFE_URL = .*;/);
/* R2, 16 September 2026 — AND THE FUNCTION THAT TESTS IT. `UNSAFE_URL` alone was read on the
   raw text, and the URL parser does not read the raw text: it removes tab, newline and carriage
   return from anywhere in an address and strips leading C0 controls before it takes the scheme.
   So `java<TAB>script:` and `<NUL>javascript:` parse as `javascript:` and RUN — measured in
   Chromium — and the regex matched neither. applyLink asks unsafeUrl() now, and so do the
   editor's input box and its Open-link button. */
const unsafeFnSrc = lift(editorSrc, "function unsafeUrl(v) {");
check("adminSaveOverrides still has its per-key links loop", !!srvLinkLoop);
check("the Mock still has the twin loop", !!mockLinkLoop);
check("repo/assets/js/editor.js still defines applyLink", !!applyLinkSrc);
check("…and still declares UNSAFE_URL, the scheme test applyLink now shares with its panel",
      !!unsafeSrc, unsafeSrc);
check("…and unsafeUrl(), which is what reads it — on what the URL parser will see, not the raw text",
      !!unsafeFnSrc, "function unsafeUrl(v) { not found in repo/assets/js/editor.js");
if (!srvLinkLoop || !mockLinkLoop || !applyLinkSrc || !unsafeSrc || !unsafeFnSrc) done();

const KEY = "module:resources:publicCta";
let SRVLINK, MCKLINK, APPLY;
try {
  SRVLINK = new Function("normalizeWebUrl", `
    var dropped = [], groupIn = {}, group = "links";
    var isChangeEntry = function (e) { return e && typeof e === "object" && !Array.isArray(e) && ("value" in e); };
    return function (v) { dropped = []; groupIn = {}; var inc = { links: { ${JSON.stringify(KEY)}: v } };
    ${srvLinkLoop}
    return { stored: groupIn[${JSON.stringify(KEY)}], dropped: dropped }; };`)(normalizeWebUrl);
  MCKLINK = new Function(`${mockUrlRes}
    ${mockNorm}
    var dropped = [], groupIn = {}, group = "links";
    var ovIsChangeEntry = function (e) { return e && typeof e === "object" && !Array.isArray(e) && ("value" in e); };
    return function (v) { dropped = []; groupIn = {}; var inc = { links: { ${JSON.stringify(KEY)}: v } };
    ${mockLinkLoop});
    return { stored: groupIn[${JSON.stringify(KEY)}], dropped: dropped }; };`)();
  APPLY = new Function(`${unsafeSrc}
    ${unsafeFnSrc}
    var SET = [];
    var anchor = { setAttribute: function (k, v) { SET.push([k, v]); } };
    var state = { data: { links: {} } };
    function keyFor(k) { return k; }
    function inDomText() { return true; }
    function findAllText() { return [anchor]; }
    function anchorFor() { return anchor; }
    ${applyLinkSrc}
    return function (href) { SET = []; applyLink(${JSON.stringify(KEY)}, href); return SET; };`)();
} catch (e) { check("the two links loops and applyLink load", false, String(e && e.message)); done(); }
check("the two links loops and applyLink load", true);

/* The schemes that EXECUTE have to be stopped at both ends — the store and the apply. The
   protocol-relative one only has to be stopped at the store: it navigates, it does not run, and
   the apply's own test is the editor panel's, kept as one sentence rather than two. */
const LINK_EXEC = [
  ["javascript:alert(document.cookie)", "a javascript: address"],
  ["JaVaScRiPt:alert(1)", "a javascript: address in mixed case"],
  ["data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==", "a data: document"],
  ["vbscript:msgbox(1)", "a vbscript: address"],
];
for (const [payload, what] of [...LINK_EXEC, ["//evil.example/phish", "a protocol-relative address"]]) {
  const srv = SRVLINK(payload);
  const mck = MCKLINK(payload);
  check(`the server refuses ${what} in the links bucket`,
        srv.dropped.length === 1 && srv.stored === undefined, JSON.stringify(srv));
  check(`…and names it as an address, not as too long — ${what}`,
        srv.dropped[0] === `linkaddr:${KEY}`, JSON.stringify(srv.dropped));
  check(`…and the demo half does exactly the same for ${what}`,
        JSON.stringify(mck) === JSON.stringify(srv),
        `server ${JSON.stringify(srv)}\n         demo   ${JSON.stringify(mck)}`);
}
for (const [payload, what] of LINK_EXEC) {
  check(`applyLink puts nothing in an href for ${what}`, APPLY(payload).length === 0,
        JSON.stringify(APPLY(payload)));
}
/* R2, 16 September 2026 — THE SHAPES A DENY-LIST MISSES AND A BROWSER DOES NOT.
   The URL parser removes tab, newline and carriage return from ANYWHERE in an address and
   strips leading C0 controls before it reads the scheme, so every one of these parses as
   `javascript:` and RAN when measured in Chromium — `a.protocol` came back "javascript:" and
   the click fired the script. The store refuses all of them (normalizeWebUrl takes neither a
   scheme it does not know nor a value with whitespace inside it), so the ONLY way one reaches
   this sink is a value already in the store — which is exactly what applyLink's guard is for,
   and exactly what a site restore writes past every validator.
   THE CHARACTER IS SPELLED, never typed: a literal tab in a source line is invisible to the
   next reader and the first reformat deletes it. */
const TAB = String.fromCharCode(9), LF = String.fromCharCode(10), CR = String.fromCharCode(13);
const NUL = String.fromCharCode(0);
const LINK_OBFUSCATED = [
  [`java${TAB}script:alert(1)`, "a javascript: address with a tab inside the scheme"],
  [`java${LF}script:alert(1)`, "a javascript: address with a newline inside the scheme"],
  [`java${CR}script:alert(1)`, "a javascript: address with a carriage return inside the scheme"],
  [`${NUL}javascript:alert(1)`, "a javascript: address behind a NUL, which is not whitespace"],
  [`${NUL}${TAB}javascript:alert(1)`, "a javascript: address behind a NUL and a tab"],
  [`vb${TAB}script:msgbox(1)`, "a vbscript: address with a tab inside the scheme"],
];
for (const [payload, what] of LINK_OBFUSCATED) {
  check(`applyLink puts nothing in an href for ${what}`, APPLY(payload).length === 0,
        JSON.stringify(APPLY(payload)));
  const srv = SRVLINK(payload);
  const mck = MCKLINK(payload);
  check(`the server refuses ${what} in the links bucket`,
        srv.dropped.length === 1 && srv.stored === undefined, JSON.stringify(srv));
  check(`…and the demo half does exactly the same for ${what}`,
        JSON.stringify(mck) === JSON.stringify(srv),
        `server ${JSON.stringify(srv)}\n         demo   ${JSON.stringify(mck)}`);
}
/* DO NO HARM: a helper that stripped the characters and then refused everything would score
   full marks above. An address a director writes still applies, tab-free and otherwise. */
for (const [payload, what] of [
  ["https://example.org/ok", "an https address"],
  ["#/module/help", "an in-site route"],
  ["mailto:someone@example.org", "a mailto:"],
  ["https://example.org/a-javascript-primer", "an https address whose PATH says javascript"],
]) {
  check(`applyLink still applies ${what}`, APPLY(payload).length === 1,
        JSON.stringify(APPLY(payload)));
}
/* R2, 16 September 2026 — AND A VALUE THAT IS NOT A STRING AT ALL.
   The server stringifies first (`String(raw)`, the line DATA-001 put there) and then judges, so
   42, true, [1,2] and {a:1} are all refused by name. The Mock tested `typeof rawL === "string"`
   and stored every one of them RAW — a number in the demo, a refusal live, on the half every
   browser gate drives. ops/suite_safety.mjs's W01-10 cases are the server's half of this and
   they are what found it. */
for (const [payload, what] of [
  [42, "a link sent as a number"],
  [true, "a link sent as a boolean"],
  [{ a: 1 }, "a link sent as an object"],
  [[1, 2], "a link sent as an array"],
]) {
  const srv = SRVLINK(payload);
  const mck = MCKLINK(payload);
  check(`the server refuses ${what}, by name`,
        srv.dropped.length === 1 && srv.dropped[0] === `linkaddr:${KEY}` && srv.stored === undefined,
        JSON.stringify(srv));
  check(`…and the demo half does exactly the same for ${what}`,
        JSON.stringify(mck) === JSON.stringify(srv),
        `server ${JSON.stringify(srv)}\n         demo   ${JSON.stringify(mck)}`);
}

/* DO NO HARM, at both ends: the addresses a director actually stores still land, and the scheme
   is still put on for them. A guard that refused everything would score full marks above. */
for (const [payload, want, what] of [
  ["https://example.org/ok", "https://example.org/ok", "an https address"],
  ["mailto:someone@example.org", "mailto:someone@example.org", "a mailto:"],
  ["#/module/help", "#/module/help", "an in-site route"],
  ["forms.gle/abc", "https://forms.gle/abc", "a bare host, which gets its https:// put on"],
]) {
  const srv = SRVLINK(payload);
  const mck = MCKLINK(payload);
  check(`the server stores ${what} in the links bucket`,
        srv.dropped.length === 0 && srv.stored === want, JSON.stringify(srv));
  check(`…and the demo half stores the same bytes for ${what}`,
        JSON.stringify(mck) === JSON.stringify(srv),
        `server ${JSON.stringify(srv)}\n         demo   ${JSON.stringify(mck)}`);
  check(`applyLink still applies ${what}`, APPLY(payload).length === 1, JSON.stringify(APPLY(payload)));
}
/* The new-shape `{base, value}` entry goes through the same rule as the bare one, or the editor's
   own save shape is the way round it. */
{
  const srv = SRVLINK({ base: null, value: "javascript:alert(1)" });
  const mck = MCKLINK({ base: null, value: "javascript:alert(1)" });
  check("a per-key change entry is judged too, not only a bare value",
        srv.dropped[0] === `linkaddr:${KEY}` && srv.stored === undefined, JSON.stringify(srv));
  check("…and the demo half agrees about the change entry",
        JSON.stringify(mck) === JSON.stringify(srv),
        `server ${JSON.stringify(srv)}\n         demo   ${JSON.stringify(mck)}`);
}
/* And the toast that reads `dropped` has a sentence for this kind — the SMALL-A lesson: an
   address refused under the length message tells a director to shorten a paragraph that was
   never the problem. */
check("app.js's saveFn splits linkaddr: out of the dropped list and says something true about it",
      /linkaddr:/.test(app) && app.includes("Unable to Save {n} Link(s). That kind of address is not allowed."),
      "app:edit:dropped-link not found in repo/assets/js/app.js");


/* ---- 4e · THE OVERRIDES LENGTH RULES — V24, 12 November 2026 ----
 *
 * The same handler (§4c's), a quieter divergence. The server's adminSaveOverrides sanitizes a
 * text value and TRUNCATES it at 20,000 — and, until the S4 bundle of 13 November 2026, never
 * reported text in `dropped` (P1-A4's own finding: text alone silently truncated; F21's fix
 * names the cut `text:<key>` in both halves, and §4e below now holds them to reporting it);
 * links, icons, styles and theme values are refused
 * by name in `dropped` over 2,000, measured on the form that would be stored. The Mock
 * REFUSED text over 6,000 — a refusal that existed only in the Mock — dropped a key over 160,
 * and capped nothing else at all, so the demo rejected wording production stores and accepted
 * values production refuses, in the one handler every edit-layer save passes through.
 *
 * Both halves' loops are lifted and run over one corpus, the §4c arrangement. ONE ENVIRONMENT
 * SUBSTITUTION, NAMED: the Mock's text loop calls app.js's own sanitizeHTML, DOMParser-based,
 * which cannot run in Node; the Mock half therefore runs with the server's real sanitizeHTML
 * (netlify/lib/sanitize.mjs) as its environment. What is compared is the length rule —
 * ceiling, truncation, stored form, the contents of `dropped` — not the sanitizer, whose
 * copies are separate jobs by the site's own account and are this file's subject elsewhere.
 * The legacy blank reading (the Mock skips a blank legacy value; the server stores it) is
 * C5-1's recorded ground, is not a length rule, and is not exercised here.
 */
console.log("\nthe overrides length rules");

const srvTextLoop = liftLoop(content, "for (const [k, entry] of Object.entries(inc.text || {})) {");
const mockTextLoop = liftLoop(app, "Object.keys(inc.text || {}).forEach(function (k) {");
const srvThemeLoop = liftLoop(content, "for (const [k, v] of Object.entries(inc.theme || {})) {");
const mockThemeLoop = liftLoop(app, "Object.keys(inc.theme || {}).forEach(function (k) {");
const ovMaxMatch = app.match(/var OV_TEXT_MAX = (\d+);/);
check("adminSaveOverrides still has its text loop on the server", !!srvTextLoop);
check("the Mock still has its twin text loop", !!mockTextLoop);
check("both halves still have their theme loops", !!srvThemeLoop && !!mockThemeLoop);
check("app.js declares OV_TEXT_MAX, and it is the server's 20,000",
      !!ovMaxMatch && Number(ovMaxMatch[1]) === 20000, ovMaxMatch && ovMaxMatch[0]);
if (!srvTextLoop || !mockTextLoop || !srvThemeLoop || !mockThemeLoop || !ovMaxMatch) done();

const TKEY = "app:home:intro";
let SRVTEXT, MCKTEXT, SRVTHEME, MCKTHEME, SRVGROUP, MCKGROUP;
try {
  SRVTEXT = new Function("sanitizeHTML", `
    var textIn = {}, dropped = [];
    var isChangeEntry = function (e) { return e && typeof e === "object" && !Array.isArray(e) && ("value" in e); };
    return function (k, v) { textIn = {}; dropped = []; var inc = { text: {} }; inc.text[k] = v;
    ${srvTextLoop}
    return { stored: textIn[k], dropped: dropped }; };`)(sanitizeHTML);
  MCKTEXT = new Function("sanitizeHTML", `
    var textIn = {}, dropped = [];
    var OV_TEXT_MAX = ${Number(ovMaxMatch[1])};
    var ovIsChangeEntry = function (e) { return e && typeof e === "object" && !Array.isArray(e) && ("value" in e); };
    return function (k, v) { textIn = {}; dropped = []; var inc = { text: {} }; inc.text[k] = v;
    ${mockTextLoop});
    return { stored: textIn[k], dropped: dropped }; };`)(sanitizeHTML);
  SRVTHEME = new Function(`
    var incThemeRaw = {}, dropped = [];
    return function (k, v) { incThemeRaw = {}; dropped = []; var inc = { theme: {} }; inc.theme[k] = v;
    ${srvThemeLoop}
    return { stored: incThemeRaw[k], dropped: dropped }; };`)();
  MCKTHEME = new Function(`
    var themeIn = {}, dropped = [];
    return function (k, v) { themeIn = {}; dropped = []; var inc = { theme: {} }; inc.theme[k] = v;
    ${mockThemeLoop});
    return { stored: themeIn[k], dropped: dropped }; };`)();
  SRVGROUP = (group) => new Function("normalizeWebUrl", `
    var dropped = [], groupIn = {}, group = ${JSON.stringify(group)};
    var isChangeEntry = function (e) { return e && typeof e === "object" && !Array.isArray(e) && ("value" in e); };
    return function (k, v) { dropped = []; groupIn = {}; var inc = {}; inc[group] = {}; inc[group][k] = v;
    ${srvLinkLoop}
    return { stored: groupIn[k], dropped: dropped }; };`)(normalizeWebUrl);
  MCKGROUP = (group) => new Function(`${mockUrlRes}
    ${mockNorm}
    var dropped = [], groupIn = {}, group = ${JSON.stringify(group)};
    var ovIsChangeEntry = function (e) { return e && typeof e === "object" && !Array.isArray(e) && ("value" in e); };
    return function (k, v) { dropped = []; groupIn = {}; var inc = {}; inc[group] = {}; inc[group][k] = v;
    ${mockLinkLoop});
    return { stored: groupIn[k], dropped: dropped }; };`)();
} catch (e) { check("the length-rule loops load", false, String(e && e.message)); done(); }
check("the length-rule loops load", true);

const long7 = "x".repeat(7000), long25 = "y".repeat(25000);
{
  const s7 = SRVTEXT(TKEY, long7);
  check("the server stores a 7,000-character text value whole, and reports nothing",
        s7.stored === long7 && s7.dropped.length === 0, JSON.stringify(s7.dropped));
}
{
  const m = MCKTEXT(TKEY, long7);
  check("…and the demo does too now — the 6,000 refusal existed only in the Mock",
        m.stored === long7 && m.dropped.length === 0, JSON.stringify(m.dropped));
}
{
  const s25 = SRVTEXT(TKEY, long25);
  check("the server truncates a 25,000-character text value at 20,000",
        s25.stored.length === 20000, `stored ${s25.stored && s25.stored.length}`);
  check("S4/F21: …and the cut is REPORTED in dropped, under the text bucket's own name",
        JSON.stringify(s25.dropped) === JSON.stringify(["text:" + TKEY]), JSON.stringify(s25.dropped));
}
{
  const m = MCKTEXT(TKEY, long25);
  check("…and the demo truncates at the same ceiling and reports the cut the same way",
        m.stored.length === 20000 && JSON.stringify(m.dropped) === JSON.stringify(["text:" + TKEY]),
        `stored ${m.stored && m.stored.length}, dropped ${JSON.stringify(m.dropped)}`);
}
{
  const s = SRVTEXT(TKEY, { base: null, value: long25 }), m = MCKTEXT(TKEY, { base: null, value: long25 });
  check("a change entry's long value truncates identically in both halves — and is reported identically",
        s.stored.value.length === 20000 && JSON.stringify(m.stored) === JSON.stringify(s.stored) &&
        JSON.stringify(s.dropped) === JSON.stringify(m.dropped),
        `server ${s.stored.value.length} ${JSON.stringify(s.dropped)}, demo ${JSON.stringify(m.stored && m.stored.value && m.stored.value.length)} ${JSON.stringify(m.dropped)}`);
  const sn = SRVTEXT(TKEY, { base: null, value: null }), mn = MCKTEXT(TKEY, { base: null, value: null });
  check("…and an explicit null still round-trips as a deletion in both",
        sn.stored.value === null && mn.stored && mn.stored.value === null,
        `server ${JSON.stringify(sn.stored)}, demo ${JSON.stringify(mn.stored)}`);
}
{
  const longKey = "app:" + "k".repeat(200);
  const m = MCKTEXT(longKey, "short");
  check("the demo no longer drops a key over 160 — the server has no such rule",
        m.stored === "short" && m.dropped.length === 0, JSON.stringify(m.dropped));
}
for (const [group, value, what] of [
  ["icons", "i".repeat(2500), "a 2,500-character icon value"],
  ["links", "https://example.org/" + "a".repeat(2500), "a link value over 2,000, refused for length before its address is judged"],
]) {
  const s = SRVGROUP(group)(TKEY, value), m = MCKGROUP(group)(TKEY, value);
  check(`the server refuses ${what} by name`,
        s.stored === undefined && s.dropped.length === 1 && s.dropped[0] === `${group}:${TKEY}`,
        JSON.stringify(s));
  check(`…and the demo does exactly the same`,
        JSON.stringify(m) === JSON.stringify(s),
        `server ${JSON.stringify(s)}\n         demo   ${JSON.stringify(m)}`);
}
{
  const at = SRVGROUP("icons")(TKEY, "i".repeat(2000)), mAt = MCKGROUP("icons")(TKEY, "i".repeat(2000));
  check("a value at exactly 2,000 is stored by both halves",
        at.stored === "i".repeat(2000) && JSON.stringify(mAt) === JSON.stringify(at),
        `server stored ${at.stored && at.stored.length}, demo ${JSON.stringify(mAt.stored && mAt.stored.length)}`);
  const big = { color: "c".repeat(2100) };
  const s = SRVGROUP("styles")(TKEY, { base: null, value: big }), m = MCKGROUP("styles")(TKEY, { base: null, value: big });
  check("a style map whose JSON runs over 2,000 is refused by both halves, measured as stored",
        s.stored === undefined && s.dropped[0] === `styles:${TKEY}` && JSON.stringify(m) === JSON.stringify(s),
        `server ${JSON.stringify(s.dropped)}, demo ${JSON.stringify(m.dropped)}`);
}
{
  const s = SRVTHEME("--brand", "t".repeat(2500)), m = MCKTHEME("--brand", "t".repeat(2500));
  check("a theme value over 2,000 is refused by name in both halves",
        s.stored === undefined && s.dropped[0] === "theme:--brand" && JSON.stringify(m) === JSON.stringify(s),
        `server ${JSON.stringify(s)}, demo ${JSON.stringify(m)}`);
  const okS = SRVTHEME("--brand", "#b60000"), okM = MCKTHEME("--brand", "#b60000");
  check("…and an ordinary theme value is kept by both",
        okS.stored === "#b60000" && JSON.stringify(okM) === JSON.stringify(okS),
        `server ${JSON.stringify(okS)}, demo ${JSON.stringify(okM)}`);
}

/* ---- 4d · A WORKSHOP'S `behindUrl` — SEC-3, 16 September 2026 ----
 *
 * The third store, the same sink. `adminSaveWorkshops` checked the id, the title, the takeaways
 * and the floor and never mentioned a URL — `grep -rn behindUrl netlify/` returned nothing — and
 * the Programs workshop dialog writes it into the "Read the Full Page" href. The Add-a-workshop
 * form posts it with no client check either, so this needed no CSV: one form, one press.
 */
console.log("\na workshop's behindUrl");

const srvWkLoop = liftLoop(content, "for (const w of items) {");
const mockWkLoop = liftLoop(app, "wits.forEach(function (w) {");
check("adminSaveWorkshops still has its per-workshop loop", !!srvWkLoop);
check("the Mock still has the twin loop", !!mockWkLoop);
if (!srvWkLoop || !mockWkLoop) done();

const WK_HARNESS = `
var fmt = function (key, tpl, vars) {
  return String(tpl).replace(/\\{(\\w+)\\}/g, function (m, n) { return (vars && vars[n] != null) ? String(vars[n]) : m; });
};
var no = function (m) { return m; };
`;
let SRVWK, MCKWK;
try {
  SRVWK = new Function("normalizeWebUrl", WK_HARNESS +
    "return function (items) { var seen = new Set();\n" + srvWkLoop + "\n return \"\"; };")(normalizeWebUrl);
  MCKWK = new Function(WK_HARNESS + mockUrlRes + "\n" + mockNorm + `
    return function (wits) { var seenW = {}, bad = null;
` + mockWkLoop + `);
    return bad || ""; };`)();
} catch (e) { check("both workshop loops load", false, String(e && e.message)); done(); }
check("both workshop loops load", true);

const wk = (behindUrl) => [{ id: "listening", title: "Deep Listening", outcomes: ["Listen better"], behindUrl }];
/* The same corpus the resource columns are held to, because it is the same defect one store
   over — and safeCardHref, already lifted above, is what the dialog now asks. */
for (const [payload, what] of URL_PAYLOADS) {
  const a = SRVWK(wk(payload));
  const b = MCKWK(wk(payload));
  check(`the server refuses ${what} in a workshop's link`, !!a, `it said ${JSON.stringify(a)}`);
  check(`…and names the workshop it refused — ${what}`, /Deep Listening/.test(String(a)), JSON.stringify(a));
  check(`…and the demo half says the same thing, word for word, about ${what}`, a === b,
        `server ${JSON.stringify(a)}\n         demo   ${JSON.stringify(b)}`);
}
for (const [payload, want, what] of [
  ["https://badgersupports.org/w", "https://badgersupports.org/w", "an https address"],
  ["badgersupports.org/w", "https://badgersupports.org/w", "a bare host, which gets its https:// put on"],
  ["", "", "no link at all"],
]) {
  const items = wk(payload);
  const a = SRVWK(items);
  const mitems = wk(payload);
  const b = MCKWK(mitems);
  check(`the server saves a workshop with ${what}`, !a, `it said ${JSON.stringify(a)}`);
  check(`…and stores ${JSON.stringify(want)} for ${what}`, items[0].behindUrl === want,
        JSON.stringify(items[0].behindUrl));
  check(`…and the demo half stores the same bytes for ${what}`, mitems[0].behindUrl === items[0].behindUrl,
        `server ${JSON.stringify(items[0].behindUrl)}\n         demo   ${JSON.stringify(mitems[0].behindUrl)}`);
  check(`…and the demo half says the same thing about ${what}`, a === b,
        `server ${JSON.stringify(a)}\n         demo   ${JSON.stringify(b)}`);
}
/* A workshop that never carried the field must not gain one: saveListOverrides stores the
   DIFFERENCES against the shipped file, so an invented `behindUrl: ""` is an override nobody
   asked for. */
{
  const items = [{ id: "listening", title: "Deep Listening", outcomes: ["Listen better"] }];
  SRVWK(items);
  check("a workshop with no link does not gain an empty one on the server",
        !Object.prototype.hasOwnProperty.call(items[0], "behindUrl"), JSON.stringify(items[0]));
  const mitems = [{ id: "listening", title: "Deep Listening", outcomes: ["Listen better"] }];
  MCKWK(mitems);
  check("…nor in the demo half", !Object.prototype.hasOwnProperty.call(mitems[0], "behindUrl"),
        JSON.stringify(mitems[0]));
}
/* AND THE RENDER: the dialog asks safeCardHref, so a workshop already in the database cannot
   paint a live button either. The expression is read out of app.js rather than described. */
check("the Programs workshop dialog routes behindUrl through safeCardHref",
      app.includes("safeCardHref(w.behindUrl)"), "esc(w.behindUrl) is still the href in app.js");

/* ---- 4e · THE SECOND `h()` — SEC-8, 16 September 2026 ----
 *
 * repo/assets/js/ui/dom.js states the front end's invariant by throwing: "dom.h: `html` is not a
 * property. This front end does not write innerHTML." repo/assets/js/pages/events.js defined a
 * SECOND helper with the same name that did `el.innerHTML = a[k]` for `html`, and three of its
 * call sites handed it a stored event description. Nothing got through — every write of
 * `description` goes through cleanEvent -> sanitizeHTML — but the file that owns the rule could
 * not enforce it, and the next field routed through that helper would have inherited neither the
 * protection nor the warning.
 *
 * BOTH HELPERS ARE LIFTED AND RUN against a recording stub, because a grep for the fix would
 * pass against a helper that still wrote innerHTML under a different key.
 */
console.log("\nthe second h()");

const eventsSrc = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "pages", "events.js"), "utf8");
const domSrc = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "ui", "dom.js"), "utf8");
const evH = lift(eventsSrc, "function h(tag, attrs) {");
check("repo/assets/js/pages/events.js still defines its own h()", !!evH);
if (!evH) done();

const DOM_STUB = `
var made = [];
function node() {
  return { tagName: "", textContent: null, innerHTML: null, className: null,
           attrs: {}, listeners: {}, children: [],
           setAttribute: function (k, v) { this.attrs[k] = v; },
           addEventListener: function (t, f) { this.listeners[t] = f; },
           appendChild: function (c) { this.children.push(c); } };
}
var document = { createElement: function (t) { var n = node(); n.tagName = t; made.push(n); return n; } };
function add() {}
`;
let EVH;
try { EVH = new Function(DOM_STUB + evH + "\nreturn h;")(); }
catch (e) { check("the events helper loads", false, String(e && e.message)); done(); }
check("the events helper loads", true);

const THROWS = "dom.h: `html` is not a property. This front end does not write innerHTML.";
{
  let threw = "";
  try { EVH("div", { html: "<img src=x onerror=alert(1)>" }); } catch (e) { threw = String(e && e.message); }
  check("events.js's h() refuses `html`, in ui/dom.js's own words", threw === THROWS, JSON.stringify(threw));
}
check("ui/dom.js still throws that same sentence, so the two helpers say one thing",
      domSrc.includes(THROWS), "the sentence is not in repo/assets/js/ui/dom.js");
{
  const el = EVH("div", { text: "<img src=x onerror=alert(1)>" });
  check("…and `text` still goes to textContent, never innerHTML",
        el.textContent === "<img src=x onerror=alert(1)>" && el.innerHTML === null, JSON.stringify(el));
}
/* THE TWO DECLARED EXCEPTIONS, and they have to keep working or the descriptions lose their
   formatting and the four glyphs disappear. */
{
  const a = EVH("div", { sanitizedHtml: "<b>why you would come</b>" });
  const b = EVH("button", { svgIcon: '<svg class="ico"></svg>' });
  check("the declared `sanitizedHtml` hatch still paints the server-sanitised description",
        a.innerHTML === "<b>why you would come</b>", JSON.stringify(a.innerHTML));
  check("the declared `svgIcon` hatch still paints the five literal glyphs",
        b.innerHTML === '<svg class="ico"></svg>', JSON.stringify(b.innerHTML));
}
/* AND NO CALL SITE STILL USES THE OLD KEY. A hatch is only a decision if the file has no second
   door left open beside it. */
check("no call site in events.js passes `html:` any more",
      !/(^|[{,\s])html:\s/m.test(eventsSrc.replace(/\/\*[\s\S]*?\*\//g, "")),
      (eventsSrc.replace(/\/\*[\s\S]*?\*\//g, "").match(/.*(^|[{,\s])html:\s.*/m) || [""])[0]);

/* ---- 4f · THE MOCK'S TRAINING ANNOUNCEMENT — SEC-14, 16 September 2026 ----
 *
 * `adminAddRequirement` in the Mock built its announcement body by raw concatenation — neither
 * the title, nor the address, nor the note escaped or scheme-checked — while
 * netlify/actions/training.mjs stores `sanitizeHTML(String(body.note || ""))` and nothing else.
 * Nothing ships (the BUILD:DEMO-ONLY region is cut from the published bundle) but it reaches the
 * folded preview and every gate that drives the Mock, which is the half a green check proves.
 *
 * A SOURCE ASSERTION, AND IT SAYS SO. The Mock's sanitizeHTML() is DOMParser-based and there is
 * no DOMParser here, the same reason the link-registry assertions above are source assertions:
 * section 2 is what proves rendering. What is asserted is that the expression runs the three
 * functions it must, and that the concatenation it replaced is gone.
 */
console.log("\nthe Mock's training announcement");

const annAt = app.indexOf('s.announcements.unshift({\n            id: "a" + Math.random()');
const annChunk = annAt < 0 ? "" : app.slice(annAt, app.indexOf('img: "", by: u, ts:', annAt));
check("the Mock's adminAddRequirement still posts an announcement", annAt >= 0);
const annHtml = annChunk.slice(annChunk.indexOf("html:") + 5);
/* SWP-7, 5 Oct 2026 — the stored-text twin, storedHTML(), which stores the bytes the server's sanitizeHTML stores (below) */
check("…and its body goes through the Mock's stored-text sanitiser, the server's twin",
      /storedHTML\(/.test(annHtml), annHtml.slice(0, 200));
check("…and its title goes through esc(), so markup reads as the words somebody typed",
      /esc\(rt\)/.test(annHtml), annHtml.slice(0, 200));
check("…and its address goes through safeCardHref()",
      /safeCardHref\(ru\)/.test(annHtml), annHtml.slice(0, 200));
check("…and the raw concatenation it replaced is gone",
      !/"<p>"\s*\+\s*rt\s*\+/.test(annHtml) && !/'\s*—\s*<a href="'\s*\+\s*ru\s*\+/.test(annHtml),
      annHtml.slice(0, 200));
check("the server's twin still stores the sanitised note and nothing else",
      /html: entry\.note \|\| ""/.test(fs.readFileSync(path.join(ROOT, "netlify", "actions", "training.mjs"), "utf8")),
      "netlify/actions/training.mjs no longer stores `html: entry.note || \"\"`");

/* ---- 4g · A CONTACT'S ADDRESS — WS-API API-2's url case, 16 September 2026 ----
 *
 * `adminSaveContacts` answered ok:true and stored "" for an address it would not take, while the
 * Mock refused the save. Measured: a row with `url: "javascript:alert(1)"` was saved with its
 * address thrown away and the director told "Saved". This file already states the rule that was
 * broken, above adminSaveArea: REFUSED, NOT BLANKED.
 *
 * Both halves lifted and RUN, the same way section 4c runs the overrides loops.
 */
console.log("\na contact's address");

/* RE-ANCHORED 16 September 2026, the same night: FIX-B wrote this section against its own
   pre-pass (`const badUrlAt = list.findIndex(`) and FIX-G rewrote the handler as one forEach that
   refuses a bad description, a bad address and an unknown area by name, FIRST offending row, in
   both halves. The tree carries G's shape, so the anchors are G's identifiers — `let badRow = 0,
   badArea = false;` on the server and the `p.contacts.slice(0, 60).forEach` loop in the Mock —
   never a line shape (Observation 331). An in-site `#/…` address is REFUSED here, in both halves,
   because the sentence a director reads says "a link that starts with https:// if it has one",
   and the two halves agreeing on the sentence is the point of this section. */
const CT_START = "const clean = [];\n      let badRow = 0, badArea = false;";
const ctStart = content.indexOf(CT_START);
const CT_END = 'if (badArea) return no(fmt("srv:general:that-is-not-an-area", "That is not an area."));';
const ctEnd = content.indexOf(CT_END, ctStart);
const srvCt = (ctStart < 0 || ctEnd < 0) ? null : content.slice(ctStart, ctEnd + CT_END.length);
const mockCt = liftLoop(app, "p.contacts.slice(0, 60).forEach(function (c, i) {");
check("adminSaveContacts still builds its rows here", !!srvCt);
check("…and refuses a bad address by name before it builds them, rather than blanking one",
      !!srvCt && /if \(url && !\/\^\(https\?:\\\/\\\/\|mailto:\)\/\.test\(url\)\) \{ if \(!badRow\) badRow = i \+ 1; return; \}/.test(srvCt),
      "the address refusal is gone from netlify/actions/content.mjs");
check("the Mock still has its per-row loop", !!mockCt);
if (!srvCt || !mockCt) done();

const FMT = (key, tpl, vars) =>
  String(tpl).replace(/\{(\w+)\}/g, (m, n) => (vars && vars[n] != null ? String(vars[n]) : m));
let SRVCT, MCKCT;
try {
  SRVCT = new Function("fmt", `
    var AREA_IDS = ["executive","business","programs","wellness","engagement","spill"];
    var plain = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n); };
    var shippedIds = new Set();
    var mint = function () { return "c99"; };
    return function (list) {
      var refused = null;
      var no = function (m) { refused = m; return { __refused: m }; };
      var result = (function () {
      ${srvCt}
      return { rows: clean }; })();
      return { refused: refused, rows: (result && result.rows) || [] }; };`)(FMT);
  MCKCT = new Function("fmt", `
    var AREA_IDS = ["executive","business","programs","wellness","engagement","spill"];
    var reqPlainCap = function (v, n) { return String(v == null ? "" : v).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim().slice(0, n); };
    var listShipped = function () { return []; };
    return function (rows) {
      var p = { contacts: rows }, clean = [], badRow = 0, badArea = false, usedIds = {}, nextId = 1, ctShipIds = {};
      ${mockCt});
      return { refused: badRow ? fmt("srv:resources:row-needs-a-description-at", "Row {row} needs a description, at least one keyword, and a link that starts with https:// if it has one.", { row: badRow })
                     : (badArea ? fmt("srv:general:that-is-not-an-area", "That is not an area.") : null), rows: clean };
    };`)(FMT);
} catch (e) { check("both contacts halves load", false, String(e && e.message)); done(); }
check("both contacts halves load", true);

const ctRow = (url) => [{ id: "c1", need: "Report a Concern", match: ["managing director"], url, urlLabel: "Open" }];
for (const [url, what] of [
  ["javascript:alert(1)", "a javascript: address"],
  ["//evil.example/phish", "a protocol-relative address"],
  ["data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==", "a data: document"],
  ["#/module/help", "an address inside this site (the sentence says https:// or nothing)"],
]) {
  const a = SRVCT(ctRow(url));
  const b = MCKCT(ctRow(url));
  check(`the server refuses ${what} on a contact instead of blanking it`,
        !!a.refused && !(a.rows[0] && a.rows[0].url === ""), JSON.stringify(a));
  check(`…and the demo half says the same thing, word for word, about ${what}`,
        a.refused === b.refused, `server ${JSON.stringify(a.refused)}\n         demo   ${JSON.stringify(b.refused)}`);
}
for (const [url, what] of [
  ["https://example.org/help", "an ordinary https address"],
  ["mailto:someone@example.org", "a mailto:"],
  ["", "no address at all"],
]) {
  const a = SRVCT(ctRow(url));
  const b = MCKCT(ctRow(url));
  check(`the server keeps ${what} on a contact`,
        !a.refused && a.rows[0] && a.rows[0].url === url, JSON.stringify(a));
  check(`…and the demo half stores the same bytes for ${what}`,
        !b.refused && b.rows[0] && b.rows[0].url === (a.rows[0] || {}).url,
        `server ${JSON.stringify((a.rows[0] || {}).url)}\n         demo   ${JSON.stringify((b.rows[0] || {}).url)}`);
}
/* R2, 16 September 2026 — AND A VALUE THAT IS FALSY WITHOUT BEING EMPTY. The Mock wrote
   `reqPlainCap((c && c.need) || "", 80)` where the server writes `plain(c.need, 80)`. Both
   helpers answer "" for null and undefined, so the `|| ""` bought nothing for those two and
   changed the answer for every other falsy value: `need: 0` was stored as "0" live and REFUSED
   the row in the demo, and `tone: 0` and `note: 0` were "0" there and "" here. The pane sends
   strings and cannot type this; a direct call, an import written later, or the CSV path can. */
for (const [field, value, what] of [
  ["need", 0, "a description that is the number zero"],
  ["tone", 0, "a tone that is the number zero"],
  ["note", 0, "a note that is the number zero"],
  ["label", 0, "a label that is the number zero"],
  ["role", false, "a role that is false"],
  ["urlLabel", 0, "a link label that is the number zero"],
]) {
  const base = { id: "c1", need: "Report a Concern", match: ["managing director"], url: "" };
  const row = [{ ...base, [field]: value }];
  const a = SRVCT(JSON.parse(JSON.stringify(row)));
  const b = MCKCT(JSON.parse(JSON.stringify(row)));
  check(`both halves answer the same for ${what}`,
        a.refused === b.refused &&
        JSON.stringify((a.rows[0] || {})[field]) === JSON.stringify((b.rows[0] || {})[field]),
        `server refused=${JSON.stringify(a.refused)} ${field}=${JSON.stringify((a.rows[0] || {})[field])}\n` +
        `         demo   refused=${JSON.stringify(b.refused)} ${field}=${JSON.stringify((b.rows[0] || {})[field])}`);
}
/* DO NO HARM: null and undefined still read as "" on both sides, which is what the `|| ""` was
   there for and is what plain() and reqPlainCap() already do on their own. */
for (const [field, value, what] of [
  ["need", null, "a description that is null"],
  ["tone", undefined, "a tone that is not sent at all"],
]) {
  const base = { id: "c1", need: "Report a Concern", match: ["managing director"], url: "" };
  const row = [{ ...base, [field]: value }];
  const a = SRVCT(JSON.parse(JSON.stringify(row)));
  const b = MCKCT(JSON.parse(JSON.stringify(row)));
  check(`both halves still answer the same for ${what}`,
        a.refused === b.refused &&
        JSON.stringify((a.rows[0] || {})[field]) === JSON.stringify((b.rows[0] || {})[field]),
        `server refused=${JSON.stringify(a.refused)} ${field}=${JSON.stringify((a.rows[0] || {})[field])}\n` +
        `         demo   refused=${JSON.stringify(b.refused)} ${field}=${JSON.stringify((b.rows[0] || {})[field])}`);
}

/* The unknown-area refusal, the fourth door G closed: both halves, same sentence. */
{
  const rowA = [{ id: "c1", need: "Report a Concern", match: ["managing director"], url: "", area: "not-an-area" }];
  const a = SRVCT(rowA), b = MCKCT(rowA);
  check("the server refuses an area the site does not have, by name", !!a.refused && /not an area/.test(String(a.refused)), JSON.stringify(a));
  check("…and the demo half says the same sentence", a.refused === b.refused, `server ${JSON.stringify(a.refused)}\n         demo   ${JSON.stringify(b.refused)}`);
}



for (const [payload, what] of URL_PAYLOADS) {
  check(`safeCardHref paints no link for ${what} in a workshop`, C.safeCardHref(payload) === "",
        JSON.stringify(C.safeCardHref(payload)));
}



/* The link registry's label goes to the same place by a different door — `adminSaveLinks` is
   tier `admin` too and never looked at a label. Both halves are object-literal handlers that
   need a database to run, so this is a SOURCE assertion and says so; section 2 above is what
   proves the rendering. */
const srvLinks = lift(content, "adminSaveLinks: {");
const mockAt = app.indexOf('action === "adminSaveLinks"');
const mockLinks = mockAt < 0 ? "" : app.slice(mockAt, mockAt + 2600);
check("the server's link save still exists", !!srvLinks);
check("the demo half's link save still exists", mockAt >= 0);
const RULE = /hasMarkup\(/;
const WORDS = /cannot have < or > in it/;
check("the server refuses markup in a link label", RULE.test(srvLinks || "") && WORDS.test(srvLinks || ""),
      (srvLinks || "").slice(0, 400));
check("the demo half refuses it in the same words", RULE.test(mockLinks) && WORDS.test(mockLinks),
      mockLinks.slice(0, 400));

/* ---- 5 · the two hand-written copies of the rule itself, run side by side ----
   `plainOnly` and `hasMarkup` exist twice because the browser half cannot import a backend
   library. That is the arrangement netlify/lib/sanitize.mjs describes for its own two halves and
   the one ops/p16_csvformula.mjs checks for the CSV quoters: written twice, run over one corpus,
   required to give the same bytes. A comment saying they are identical is not a check. */
const CORPUS = [...HOSTILE.map(([p]) => p), ...ORDINARY, "", "a < b", "5 > 4", "plain words"];
const differs = CORPUS.filter((v) => S.plainOnly(v) !== C.plainOnly(v) || S.hasMarkup(v) !== C.hasMarkup(v));
check(`both halves clean all ${CORPUS.length} values to the same bytes`, differs.length === 0,
      differs.slice(0, 3).map((v) => `${JSON.stringify(v)} -> server ${JSON.stringify(S.plainOnly(v))}, browser ${JSON.stringify(C.plainOnly(v))}`).join("\n         "));
/* The negative that keeps the line above honest: a pair that returned their argument unchanged
   would agree perfectly and guard nothing. */
check("…and they agree that an ordinary name is NOT markup",
      ORDINARY.every((v) => !S.hasMarkup(v) && !C.hasMarkup(v)));
check("…and that every payload IS", HOSTILE.every(([v]) => S.hasMarkup(v) && C.hasMarkup(v)));
/* The save rule refuses exactly what the render rule removes — that is the whole reason
   hasMarkup() is written off plainOnly() rather than as a second regex beside it. */
check("what the save rule refuses is what the render rule would have had to remove",
      CORPUS.every((v) => C.hasMarkup(v) === (C.edt("no:such:key", v) !== v)));

/* ---- 6 · edfb(), THE BLOCK TWIN — R-13, 3 September 2026 ----
 *
 * `edf()` was fixed on 31 August: plainOnly on the override branch, plainOnly on every injected
 * value, and a declared `markup` opt-out for the case that really is markup. `edfb()` — the same
 * sentence emitted as a stamped BLOCK the in-page editor can reach — kept both holes. It stripped
 * WHOLE TAGS ONLY, which needs a closing bracket to match, and it substituted its values with no
 * cleaning at all, so eleven call sites' safety rested on each of them escaping what it passed.
 *
 * IT IS ENFORCED THE WAY edt()'s DEFAULTS ARE, three sections above: the call sites are read out
 * of the shipped file and a bracket in one has to be DECLARED. p18_templatetext.mjs does the same
 * for edf()'s templates; this is the block twin's half, beside the helper it belongs to.
 * ========================================================================================== */
console.log("\nedfb(), the block twin");

/* Both branches, over the same corpus the helper above is held to.
   THE ELEMENT edfb() EMITS IS ITS OWN — `<p data-edit=…>` — so the assertion is about the BODY
   it painted, not about the whole string. The attributes are escaped by esc() and carry the
   payload as entities, which is what they are for. */
const edfbBody = (h) => String(h).replace(/^<[a-z]+[^>]*>/i, "").replace(/<\/[a-z]+>$/i, "");
for (const [payload, what] of HOSTILE) {
  C.setOv({});
  check(`edfb, an injected value — ${what}`,
        !/[<>]/.test(edfbBody(C.edfb("k", "before {n} after", { n: payload }, "p"))),
        JSON.stringify(C.edfb("k", "before {n} after", { n: payload }, "p")));
  C.setOv({ k: `before {n} after ${payload}` });
  check(`edfb, a saved template — ${what}`,
        !/[<>]/.test(edfbBody(C.edfb("k", "before {n} after", { n: "3" }, "p"))),
        JSON.stringify(C.edfb("k", "before {n} after", { n: "3" }, "p")));
  C.setOv({});
}
/* AND THE DECLARED OPT-OUT STILL WORKS, or the two home-strip call sites lose their bold. */
check("edfb hands an injected value back whole when the call site says it is markup",
      edfbBody(C.edfb("k", "{n} training items left", { n: "<b>4</b>" }, "span", "", true)).includes("<b>4</b>"),
      C.edfb("k", "{n} training items left", { n: "<b>4</b>" }, "span", "", true));
check("…and cleans the very same value when it does not",
      !edfbBody(C.edfb("k", "{n} training items left", { n: "<b>4</b>" }, "span")).includes("<b>"),
      C.edfb("k", "{n} training items left", { n: "<b>4</b>" }, "span"));
/* DO NO HARM. An ordinary value and an unsupplied one must behave exactly as before. */
for (const name of ORDINARY) {
  check(`edfb leaves “${name}” alone`,
        edfbBody(C.edfb("k", "{n}", { n: name }, "span")) === name,
        C.edfb("k", "{n}", { n: name }, "span"));
}
check("edfb leaves an unsupplied placeholder visible, as it always did",
      edfbBody(C.edfb("k", "{n} left", {}, "span")) === "{n} left",
      C.edfb("k", "{n} left", {}, "span"));
check("edfb still stamps the key, the template and the values",
      /data-edit="k"/.test(C.edfb("k", "{n} left", { n: "3" }, "span")) &&
      /data-edit-tpl=/.test(C.edfb("k", "{n} left", { n: "3" }, "span")) &&
      /data-edit-vars=/.test(C.edfb("k", "{n} left", { n: "3" }, "span")),
      C.edfb("k", "{n} left", { n: "3" }, "span"));

/* ---- and every call site in the shipped file, read out of it ----
   A bracket in the template or in the values means the sentence really is markup, and the call
   site has to say so. Anything else is the next hole. */
function edfbCalls(source) {
  const src = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
                    .replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m0, p) => p + " ".repeat(m0.length - p.length));
  const out = [];
  const re = /\bedfb\s*\(/g;
  let m;
  while ((m = re.exec(src))) {
    if (/function\s+$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue;
    let depth = 0, q = null, args = [""], i = m.index + m[0].length;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { args[args.length - 1] += c; if (c === "\\") { args[args.length - 1] += src[++i]; } else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") { q = c; args[args.length - 1] += c; continue; }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (!depth && c === ")") break; depth--; }
      if (c === "," && !depth) { args.push(""); continue; }
      args[args.length - 1] += c;
    }
    out.push({ line: src.slice(0, m.index).split("\n").length,
               tpl: (args[1] || "").trim(), vars: (args[2] || "").trim(),
               markup: (args[5] || "").trim(), whole: args.map((a) => a.trim()).join(", ").slice(0, 110) });
  }
  return out;
}
const calls = edfbCalls(app);
check("the file still has its edfb call sites to check", calls.length >= 10, `found ${calls.length}`);
const carriesMarkup = calls.filter((c) => /[<>]/.test(c.tpl) || /[<>]/.test(c.vars));
const undeclared = carriesMarkup.filter((c) => !/^(true|1)$/.test(c.markup));
check(`all ${carriesMarkup.length} edfb call sites that carry a bracket say so at the call site`,
      undeclared.length === 0,
      undeclared.slice(0, 6).map((c) => `app.js:${c.line} ${c.whole}`).join("\n         "));
check("and the ones that do not carry a bracket do not claim to",
      calls.filter((c) => !/[<>]/.test(c.tpl) && !/[<>]/.test(c.vars) && /^(true|1)$/.test(c.markup)).length === 0,
      calls.filter((c) => !/[<>]/.test(c.tpl) && !/[<>]/.test(c.vars) && /^(true|1)$/.test(c.markup))
        .slice(0, 4).map((c) => `app.js:${c.line} ${c.whole}`).join("\n         "));


/* SWP-7 (addendum 9 Batch 1, 5 October 2026) — ONE CASE LIST, BOTH HALVES' STORED RICH TEXT. The Mock stored rich text
   through the browser's parser while the server stores it through netlify/lib/sanitize.mjs's patterns; over this list they
   disagreed on 7 of 30, three in content. app.js now carries storedHTML(), that file's algorithm twinned, for every value the
   Mock STORES; the browser's own sanitizeHTML() stays for pasting and painting. Lifted and RUN, byte for byte. */
{
  const { sanitizeHTML: srvSanitize } = await import("../netlify/lib/sanitize.mjs");
  const at = (needle) => app.indexOf(needle);
  const a = at("  var SANITIZE_ALLOWED_CLASSES"), a2 = app.indexOf(";", a) + 1;
  const b = at("  var STORED_ALLOWED"), e = app.indexOf("\n  }\n", at("  function storedHTML(input) {")) + 5;
  check("SWP-7: app.js still defines storedHTML and its allow-lists", a > -1 && b > -1 && e > b, "storedHTML() is not where this can find it");
  if (a > -1 && b > -1 && e > b) {
    const stored = new Function(app.slice(a, a2) + "\n" + app.slice(b, e) + "\nreturn storedHTML;")();
    const LIST = ["Plain words", "<p>One paragraph.</p>", "<b>bold</b> and <em>em</em>", '<p>A <a href="https://example.org">link</a>.</p>',
      '<a href="javascript:alert(1)">bad</a>', '<a href="mailto:x@example.org">mail</a>', '<a href="#/module/people">inner</a>',
      "<img src=x onerror=alert(1)>Text", "<script>alert(1)</script>Kept", "<style>p{}</style>Kept", '<iframe src="https://x"></iframe>After',
      '<div class="ai-sub">Step</div>', '<div class="evil ai-sub">Step</div>', '<p onclick="x()">Click</p>', '<span style="color:red">red</span>',
      "<table><tr><td>a</td><td>b</td></tr></table>", "<ul><li>one</li><li>two</li></ul>", "<h3>Head</h3><h4>Sub</h4>",
      "Fish &amp; chips", "Fish & chips", "1 < 2 and 3 > 2", "<!-- c --><p>after comment</p>", "<P>UPPER</P>", "<br>line<br/>break",
      "<blockquote>quote</blockquote>", "<p>unclosed", "text <b", "<svg onload=alert(1)>s</svg>", '<a href="http://x.org">h</a>',
      "<figure><figcaption>Cap</figcaption></figure>", "<form><input name=x></form>tail", '<a href=\'https://q.org\' title="t">q</a>',
      ...CORPUS];
    const differ = LIST.filter((x) => stored(x) !== srvSanitize(x));
    check(`SWP-7: the Mock stores rich text exactly as the server does, over ${LIST.length} cases`, !differ.length,
          differ.slice(0, 3).map((x) => JSON.stringify({ in: x, mock: stored(x), server: srvSanitize(x) })).join("\n         "));
    const broken = new Function(app.slice(a, a2) + "\n" + app.slice(b, e).replace('"svg", "form"', '"form"') + "\nreturn storedHTML;")();
    check("SWP-7: …and a copy that stopped killing <svg> is caught", LIST.some((x) => broken(x) !== srvSanitize(x)));
  }
}

done();
