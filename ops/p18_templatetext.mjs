/* What a TEMPLATE, its VARIABLES and an ADDRESS may put on a member's page — the helpers, RUN.
 *
 * WHY THIS EXISTS. SEC1 closed `edt()` on 31 August 2026 and, tracing the same class through the
 * rest of the family the next day, found two more (sec1/REPORT.md §12) and left a third standing
 * (§8). None is a live hole; each is one plausible edit from being one, and all three are the
 * shape "safe because 200 call sites remember to escape" rather than "safe by design".
 *
 *   edf()            its override branch stripped WHOLE TAGS ONLY — no stray-bracket removal,
 *                    exactly as edt()'s did before SEC1 — and its injected {name} variables were
 *                    substituted AFTER that strip and never cleaned at all.
 *   renderNotFound() painted `location.hash`'s first segment through edf() into innerHTML. It was
 *                    inert only because a URL serializer percent-encodes a bracket in a fragment
 *                    AND because parts[0] is the one route segment nobody decodes — two accidents,
 *                    neither chosen for safety, and the person and admin branches eleven lines
 *                    above already decode theirs.
 *   plain()          netlify/lib/sanitize.mjs's plain-text helper had the identical stray-bracket
 *                    gap, on roughly sixty save paths, and it is restated three times inside the
 *                    Mock in app.js's own words.
 *
 * SHAPED LIKE ops/p17_storedtext.mjs, and for its reason: it LIFTS the real functions out of the
 * shipped sources and RUNS them, because a grep for the fix passes against a fix that does
 * nothing. Two invariants rather than a blocklist —
 *   · a hostile value arriving as an override, as a variable, or as an address adds no `<`, no
 *     `>` and no event-handler attribute to the painted page;
 *   · every ordinary template in app.js comes back byte-identical, all of them, read out of the
 *     file rather than sampled — because a helper that neutralised everything would pass every
 *     attack case and quietly reword the site.
 *
 * No server, no browser, no database. It belongs in the source pass that runs on every change.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { APP_JS } from "./where.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
/* The tally is printed from one place and on EVERY exit, including a lift that comes back empty:
   Wave 0.1 found a check that read as a pass when it crashed. */
const done = () => { console.log(`\n${pass} passed, ${fail} failed\n`); process.exit(0); };

console.log(`\nWhat a template, its variables and an address may put on a member's page\n${"=".repeat(70)}`);

/* ---- lifting ----
   One pair of brackets counted from the declaration, exactly as p17_storedtext.mjs does it and
   for the same reason: a lazy regex to the closing line stops at the first brace inside a string
   literal, and these bodies are mostly string literals. Quotes are deliberately not tracked; the
   check asserts each lift PARSES instead of trusting that it did. */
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
  ["tc", "function tc(str) {"],
  ["tcHead", "function tcHead(t) {"],
  ["edt", "function edt(key, text"],
  ["edb", "function edb(key, text, raw) {"],
  ["edbh", "function edbh(key, text) {"],
  ["edf", "function edf(key, tpl"],
  ["renderNotFound", "function renderNotFound(page) {"],
  ["TC_SMALL", "var TC_SMALL = {"],
  ["TC_TAGS", "var TC_TAGS = {"],
];
const lifted = CLIENT.map(([n, d, o, c]) => [n, lift(app, d, o, c)]);
for (const [n, src] of lifted) check(`app.js still defines ${n}`, !!src, `\`${CLIENT.find((c) => c[0] === n)[1]}\` not found`);
if (lifted.some(([, s]) => !s)) done();

/* `ovText` is the override hook and is driven from the test, so BOTH of edf()'s branches are
   under test rather than only the one a build with no saved edits reaches. `$view` is a box with
   an innerHTML property, which is all renderNotFound touches. */
const HARNESS = `
var OV = {};
var ovText = function (k) { return Object.prototype.hasOwnProperty.call(OV, k) ? OV[k] : null; };
var $view = { innerHTML: "" };
`;
const build = new Function(
  HARNESS + lifted.map(([, s]) => (s.startsWith("var ") ? s + ";" : s)).join("\n") +
  "\nreturn { edf: edf, edt: edt, esc: esc, plainOnly: plainOnly," +
  " notFound: function (p) { $view.innerHTML = ''; renderNotFound(p); return $view.innerHTML; }," +
  " setOv: function (o) { OV = o; } };");
let C;
try { C = build(); }
catch (e) { check("the lifted helpers and renderers load", false, String(e && e.message)); done(); }
check("the lifted helpers and renderers load", true);

/* ---- the corpus ----
   Every shape that gets past a strip-the-whole-tags rule, not only the one that was reported.
   The UNTERMINATED payloads are the ones that matter: `/<[^>]*>/` needs a closing `>` to match,
   and a value dropped into the middle of a page finds one in the markup that follows it. */
const HOSTILE = [
  ['Pantry<img src=x onerror="alert(document.cookie)">', "a whole tag with a handler"],
  ["Pantry<img src=x onerror=alert(1)", "an unterminated tag — the page supplies the >"],
  ["Pantry<img src=x onerror=alert(1) ", "the same, with the space that keeps the handler whole"],
  ["Pantry<script>alert(1)</script>", "a script element"],
  ["Pantry<svg onload=alert(1)>", "an element with a load handler"],
  ["Pantry<im<img src=x onerror=alert(1)>g src=x onerror=alert(1)>", "a tag nested inside a tag"],
  ["Pantry<img\nsrc=x\nonerror=alert(1)>", "newlines where the spaces would be"],
  ["Pantry</p><img src=x onerror=alert(1)><p>", "closing the renderer's own element first"],
];
/* The negatives, and they are the point: a helper that deleted everything would score full marks
   on every case above and silently reword the site. */
const ORDINARY = [
  "Food & Shelter",
  "Open Seat Food Pantry",
  "The \"Open Door\" Project",
  "Peer Support — Drop-in",
  "24/7 Crisis Line",
];

/* `on` counts event-handler attributes INSIDE A TAG, never the letters "onerror" sitting in a
   sentence: a neutralised payload still reads as the words somebody typed, which is the whole
   point of removing brackets rather than deleting the value. */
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

/* ---- 1 · edf(), both branches, over the corpus ---- */
for (const [payload, what] of HOSTILE) {
  C.setOv({});
  const asVar = C.edf("no:such:key", "Due {x} today", { x: payload });
  check(`edf, a hostile VARIABLE — ${what}`, !/[<>]/.test(asVar), JSON.stringify(asVar));
  check(`edf, a hostile VARIABLE — ${what}: the sentence still reads`,
        asVar.includes("Due ") && asVar.includes("today") && asVar.includes("Pantry"), JSON.stringify(asVar));
  C.setOv({ k: payload });
  const asOv = C.edf("k", "ignored", {});
  check(`edf, a hostile OVERRIDE — ${what}`, !/[<>]/.test(asOv), JSON.stringify(asOv));
  C.setOv({});
  /* A payload in BOTH at once — an override that is a template with a placeholder, filled from a
     hostile variable, which is the shape a real attack would take if either door opened. */
  C.setOv({ k: "Saved by {who}" });
  const both = C.edf("k", "ignored", { who: payload });
  check(`edf, hostile in the variable of an OVERRIDE template — ${what}`, !/[<>]/.test(both), JSON.stringify(both));
  C.setOv({});
}
for (const name of ORDINARY) {
  C.setOv({});
  const out = C.edf("no:such:key", "{x} is open", { x: name });
  check(`edf leaves “${name}” alone`, out === `${name} is open`, JSON.stringify(out));
}
/* The two behaviours the file documents and that a cleaning pass could quietly break. */
check("edf still leaves an unsupplied placeholder visible",
      C.edf("no:such:key", "Due in {days} days", {}) === "Due in {days} days",
      JSON.stringify(C.edf("no:such:key", "Due in {days} days", {})));
check("edf still substitutes a number",
      C.edf("no:such:key", "{n} links", { n: 12 }) === "12 links",
      JSON.stringify(C.edf("no:such:key", "{n} links", { n: 12 })));
check("edf still trims an override, as it always did",
      C.edf("k2", "x", {}) === "x" && (C.setOv({ k2: "  spaced  " }), C.edf("k2", "x", {}) === "spaced"),
      JSON.stringify(C.edf("k2", "x", {})));
C.setOv({});

/* DO NO HARM, measured over the shipped file rather than sampled: every literal template in
   app.js, handed no variables, must come back byte-for-byte. A template is a sentence with
   braces in it and nothing else — if one ever needs a tag, the call site has to say so, which is
   asserted separately below. */
function literalTemplates(source) {
  /* Comments blanked character-for-character so line numbers survive: this file explains itself
     at length and quotes its own edf() calls in prose more than once. */
  const src = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
                    .replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m0, p) => p + " ".repeat(m0.length - p.length));
  const out = [];
  const re = /\bedf\(/g;
  let m;
  while ((m = re.exec(src))) {
    if (/[A-Za-z0-9_$.]/.test(src[m.index - 1] || "")) continue;
    if (/function\s+$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue;
    let depth = 0, q = null, args = [""], i = m.index + m[0].length;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { args[args.length - 1] += c; if (c === "\\") args[args.length - 1] += src[++i]; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") { q = c; args[args.length - 1] += c; continue; }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (!depth && c === ")") break; depth--; }
      if (c === "," && !depth) { args.push(""); continue; }
      args[args.length - 1] += c;
    }
    if (args.length < 2) continue;
    const tpl = args[1].trim(), fourth = (args[3] || "").trim();
    if (!/^(['"])(?:\\.|(?!\1)[\s\S])*\1$/.test(tpl)) continue;
    let value;
    // eslint-disable-next-line no-eval
    try { value = eval(tpl); } catch { continue; }
    out.push({ line: src.slice(0, m.index).split("\n").length, tpl, value, fourth });
  }
  return out;
}

const templates = literalTemplates(app);
check("the file still has its templates to check against", templates.length > 150, `found ${templates.length}`);
const unchanged = templates.filter((t) => C.edf("no:such:key", t.value, {}) !== t.value);
check(`all ${templates.length} literal templates come back byte-identical`,
      unchanged.length === 0,
      unchanged.slice(0, 4).map((t) => `app.js:${t.line} ${t.tpl} -> ${JSON.stringify(C.edf("k", t.value, {}))}`).join("\n         "));

/* A TEMPLATE THAT IS MARKUP MUST SAY SO, the same rule and the same fourth-argument shape p17
   enforces for edt(). There are none today, which is why the opt-out has no call site — and this
   is what stops the first one being added silently. */
const markupTemplates = templates.filter((t) => /[<>]/.test(t.value));
const undeclared = markupTemplates.filter((t) => !/^(true|1)$/.test(t.fourth));
check(`no edf template carries a tag without declaring it (${markupTemplates.length} do carry one)`,
      undeclared.length === 0,
      undeclared.slice(0, 6).map((t) => `app.js:${t.line} ${t.tpl.slice(0, 70)}`).join("\n         "));

/* The opt-out itself, driven: a call site that ASKS for markup gets its variable back whole.
   Without this the flag could be silently inert and every other assertion here would still pass. */
check("a call site that asks for markup gets its variable back whole",
      C.edf("no:such:key", "{n} found", { n: "<b>3</b>" }, true) === "<b>3</b> found",
      JSON.stringify(C.edf("no:such:key", "{n} found", { n: "<b>3</b>" }, true)));
/* …and the override branch is NOT relaxed by it. A copy key is not a place to put an element,
   whatever the call site asks for — the same line SEC1 drew for edt(). */
C.setOv({ k3: HOSTILE[2][0] });
check("…and an override is cleaned even when the call site asks for markup",
      !/[<>]/.test(C.edf("k3", "ignored", {}, true)), JSON.stringify(C.edf("k3", "ignored", {}, true)));
C.setOv({});

/* ---- 2 · renderNotFound(), RUN ----
   The address is painted into innerHTML. It is INERT TODAY BY ACCIDENT — a fragment's brackets
   are percent-encoded by the serializer and parts[0] is the one segment nobody decodes — so this
   drives the function with what a decoded segment would hand it, which is what the person and
   admin branches eleven lines above already produce for theirs. */
const base = counts(C.notFound("nosuchpage"));
check("renderNotFound draws the card at all", C.notFound("nosuchpage").includes("nosuchpage"),
      C.notFound("nosuchpage").slice(0, 200));
for (const [payload, what] of HOSTILE) {
  const html = C.notFound(payload);
  const c = counts(html);
  check(`renderNotFound — ${what}: the address adds no tag`,
        c.lt === base.lt && c.gt === base.gt && c.on === base.on,
        `< ${c.lt} vs ${base.lt}, > ${c.gt} vs ${base.gt}, on…= ${c.on} vs ${base.on}\n         ` + html.slice(0, 260).replace(/\n/g, " "));
  check(`renderNotFound — ${what}: it still names what was asked for`,
        html.includes("Pantry"), html.slice(0, 260).replace(/\n/g, " "));
  /* AND IT NAMES IT AS TYPED, which is the difference between the two ways of being inert and
     the reason esc() belongs at THIS sink rather than being left to edf()'s cleaning two
     hundred lines away. Stripped, the address reads "Pantryimg src=x" — not the address
     anybody typed, on the one card whose entire job is to name the address so that whoever
     owns the broken link can fix it. Escaped, the browser shows every character and obeys
     none of them. */
  check(`renderNotFound — ${what}: the address reads as it was typed`,
        html.includes(C.esc(payload)), html.slice(0, 260).replace(/\n/g, " "));
}
for (const name of ORDINARY) {
  const html = C.notFound(name);
  check(`renderNotFound names “${name}” back correctly`, html.includes(C.esc(name)) || html.includes(name),
        html.slice(0, 200));
}
/* The percent-encoded form is what a browser actually hands it today, and it must still read as
   the address somebody typed rather than as nothing. */
const enc = C.notFound("%3Cimg%20src=x%3E");
check("renderNotFound still names a percent-encoded address as typed",
      enc.includes("%3Cimg%20src=x%3E"), enc.slice(0, 220));

/* ---- 3 · plain(), BOTH HALVES, one corpus, one answer ----
   netlify/lib/sanitize.mjs's plain() is the server's plain-text helper for fields that are
   never rich — 66 call sites across five files — and it had the identical stray-bracket gap:
   `.replace(/<[^>]*>/g, "")` needs a closing bracket to match. SEC1 §8 named it and left it,
   because it is a different helper on different stores.
   IT HAS A SECOND HALF, whatever the brief assumed. The Mock inside app.js restates it three
   times — reqPlainCap() says so in its own comment ("`plain(x, max)` from
   netlify/lib/sanitize.mjs, stated in this half's words"), and two more inline copies strip,
   trim and cap the notice section heading and the areas-import heading. A rule written four
   times and checked in one place is the arrangement gates/parity.mjs cannot see through, which
   is how SEC-007 survived. All four are lifted and run over one corpus here. */
const sanitize = fs.readFileSync(path.join(ROOT, "netlify", "lib", "sanitize.mjs"), "utf8");
const srvPlain = lift(sanitize, "export function plain(input, max = 400) {");
check("netlify/lib/sanitize.mjs still defines plain", !!srvPlain, "`export function plain(` not found");
const mockPlain = lift(app, "function reqPlainCap(raw, max) {");
check("the Mock inside app.js still defines reqPlainCap", !!mockPlain, "`function reqPlainCap(` not found");
if (!srvPlain || !mockPlain) done();

let P;
try {
  P = {
    server: new Function(srvPlain.replace(/^export /, "") + "\nreturn plain;")(),
    mock: new Function(lifted.find(([n]) => n === "plainOnly")[1] + mockPlain + "\nreturn reqPlainCap;")(),
  };
} catch (e) { check("both halves of plain() load", false, String(e && e.message)); done(); }
check("both halves of plain() load", true);

const PLAIN_CORPUS = [...HOSTILE.map(([p]) => p), ...ORDINARY, "", "a < b", "5 > 4", "plain words",
                      "   spaced   ", "Coffee & Cake"];
for (const [payload, what] of HOSTILE) {
  check(`plain(), the server half — ${what}`, !/[<>]/.test(P.server(payload, 400)), JSON.stringify(P.server(payload, 400)));
  check(`plain(), the demo half — ${what}`, !/[<>]/.test(P.mock(payload, 400)), JSON.stringify(P.mock(payload, 400)));
}
/* The negative that keeps those honest — a helper that deleted everything would pass all of
   them and silently empty sixty save paths. */
for (const name of ORDINARY) {
  check(`plain() leaves “${name}” alone, both halves`,
        P.server(name, 400) === name && P.mock(name, 400) === name,
        `server ${JSON.stringify(P.server(name, 400))}, demo ${JSON.stringify(P.mock(name, 400))}`);
}
const plainDiffers = PLAIN_CORPUS.filter((v) => P.server(v, 400) !== P.mock(v, 400));
check(`both halves clean all ${PLAIN_CORPUS.length} values to the same bytes`, plainDiffers.length === 0,
      plainDiffers.slice(0, 4).map((v) => `${JSON.stringify(v)} -> server ${JSON.stringify(P.server(v, 400))}, demo ${JSON.stringify(P.mock(v, 400))}`).join("\n         "));
/* The two behaviours the sixty call sites depend on and that a cleaning pass could break. */
check("plain() still trims, both halves",
      P.server("   spaced   ", 400) === "spaced" && P.mock("   spaced   ", 400) === "spaced");
check("plain() still caps at the length it is given, both halves",
      P.server("abcdefghij", 4) === "abcd" && P.mock("abcdefghij", 4) === "abcd",
      `server ${JSON.stringify(P.server("abcdefghij", 4))}, demo ${JSON.stringify(P.mock("abcdefghij", 4))}`);
check("plain() still answers \"\" for null and undefined, both halves",
      P.server(null, 400) === "" && P.server(undefined, 400) === "" &&
      P.mock(null, 400) === "" && P.mock(undefined, 400) === "");

/* THE OTHER TWO RESTATEMENTS, as a source assertion, because both are inline expressions inside
   handler bodies that need a database to run. Each is the twin of a plain() call — app.js's
   notice-section heading of sanitize.mjs:228, and its areas-import heading of
   content.mjs:1489 — and each must now carry the same bracket strip, or the halves disagree
   about what plain text is on exactly the fields nobody re-reads. */
const INLINE = [
  ["the notice section heading", /out\.h = plainOnly\(out\.h\)\.trim\(\)\.slice\(0, 200\)/],
  ["the areas-import heading", /heading: plainOnly\(v\.heading\)\.trim\(\)\.slice\(0, 60\)/],
];
for (const [what, re] of INLINE) {
  check(`the Mock's ${what} states the same rule`, re.test(app),
        "it still writes its own .replace(/<[^>]*>/g, \"\") instead of going through plainOnly()");
}

done();
