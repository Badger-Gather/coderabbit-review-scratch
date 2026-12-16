/* The two halves of the editable-list merge, RUN SIDE BY SIDE OVER ONE CORPUS.
 *
 * WHY THIS EXISTS. DATA-009b, 4 September 2026. `netlify/lib/merge.mjs` holds its "have I
 * already taken this row" sets in `new Set()`. The Mock and client half inside
 * `repo/assets/js/app.js` held the same sets in a plain `{}` — `seen` in listOvDiffRows() and
 * `picked` in listOvMerge(). A plain object inherits Object.prototype, so `seen["toString"]` is
 * a FUNCTION and answers truthy before anything has been seen, and the same for `valueOf`,
 * `hasOwnProperty`, `isPrototypeOf`, `propertyIsEnumerable`, `toLocaleString` and `__proto__`.
 * A row whose id is one of those was read as a duplicate and DROPPED on the browser half while
 * the server kept it, so the browser painted a list the server had not sent — and stored an
 * `order` with that id missing from it while the server stored the same order with the id in.
 *
 * IT IS REACHABLE. A link's id comes straight out of the spreadsheet's id column —
 * `cell(iId) || slug(label)` in adminImportLinks, in this file's two halves alike, neither of
 * which looks at the id. A director who types `toString` in that column gets a row the server
 * stores and serves and the browser silently refuses to paint: a stored row invisible on the
 * live site, which is the 24-28 August list disappearance arriving through the one door every
 * gate for it watches from the other side. isSafeKey() does not catch these and must not be
 * asked to — it refuses the three names that REACH A PROTOTYPE, which is a narrower question.
 *
 * WHAT THIS IS THAT gates/parity.mjs IS NOT. That gate compares action names, shapes and
 * tiers. A divergence in what two identical-looking functions DO is invisible to it — the same
 * blind spot ops/p16_csvformula.mjs and ops/p17_storedtext.mjs were written for, on a third
 * seam. This lifts the Mock's list helpers out of the shipped source, RUNS them beside the
 * server's, and requires the same answer on every case.
 *
 * ONE SHAPE THE GENERATOR DELIBERATELY DOES NOT MAKE, said here rather than left to be found:
 * a SHIPPED list with the same id on two rows. A module JSON is authored by a person and the
 * three this site ships have no duplicate id in them (12 contacts, 75 links, 4 workshops), so
 * that is the shape modelled. It is not shaped away to hide anything: measured with duplicates
 * allowed, 28,360 of 600,000 cases disagreed, all of them the same difference — the server's
 * diffRows() builds `new Map(rows.map(…))`, where a repeated key keeps the LAST row, while both
 * this file's listOvDiffRows() and the server's own mergeList() keep the FIRST. That is a rule
 * the server disagrees with ITSELF about, on a live data path, and settling it is a change to
 * both halves with its own evidence — not a Mock fix, and not this pass's. A SAVED list may
 * still carry duplicates here, and does: both halves drop the second occurrence, and the corpus
 * proves it.
 *
 * THE CORPUS IS BUILT, NOT SAMPLED. A deterministic generator walks an id pool that deliberately
 * contains `__proto__`, `constructor`, `toString`, `hasOwnProperty` and four more inherited
 * names beside ordinary ids, with duplicates, blanks, hides, drops, additions and reorders — and
 * every case is then read back through a file a DEPLOY HAS MOVED, because that is where a stored
 * order and a shipped list actually meet. The seed is fixed, so a failure names a case anybody
 * can reproduce.
 *
 * No server, no browser, no database — it belongs in the source pass that runs on every change.
 */

import fs from "node:fs";
import { APP_JS } from "./where.mjs";
import { listDiff, listMigrate, mergeList } from "../netlify/lib/merge.mjs";

const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
/* THE TALLY IS PRINTED FROM ONE PLACE AND ON EVERY EXIT, including a lift that comes back
   empty — ops/p17_storedtext.mjs's rule, for its reason: a check that stops early must still
   say how far it got, or a crash reads as a clean run. */
const done = () => { console.log(`\n${pass} passed, ${fail} failed\n`); process.exit(0); };

console.log(`\nThe two halves of the editable-list merge, over one corpus\n${"=".repeat(64)}`);

/* ---- lifting ----
   Counting one pair of brackets from the declaration, the same way ops/p17_storedtext.mjs and
   ops/p14_cardhref.mjs do and for their reason: a lazy regex to the closing line stops at the
   first brace inside a string literal. Quotes are deliberately not tracked — the check asserts
   the lift PARSES rather than trusting that it did. */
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
  ["PROTOTYPE_KEYS", "var PROTOTYPE_KEYS = [", "[", "]"],
  ["isSafeKey", "function isSafeKey(key) {"],
  ["listRowIdOf", "function listRowIdOf(row) {"],
  ["listSameField", "function listSameField(a, b) {"],
  ["listOvDiff", "function listOvDiff(shipped, list) {"],
  ["listOvMigrate", "function listOvMigrate(shipped, rows) {"],
  ["listOvDiffRows", "function listOvDiffRows(shipped, list, hideWhatIsAbsent) {"],
  ["listOvMerge", "function listOvMerge(shipped, ov) {"],
];
const lifted = CLIENT.map(([n, d, o, c]) => [n, lift(app, d, o, c)]);
for (const [n, src] of lifted) {
  check(`app.js still defines ${n}`, !!src, `\`${CLIENT.find((c) => c[0] === n)[1]}\` not found`);
}
if (lifted.some(([, s]) => !s)) done();

let M;
try {
  M = new Function(
    lifted.map(([, s]) => (s.startsWith("var ") ? s + ";" : s)).join("\n") +
    "\nreturn { listOvDiff: listOvDiff, listOvMigrate: listOvMigrate, listOvMerge: listOvMerge };")();
} catch (e) { check("the lifted list helpers load", false, String(e)); done(); }
check("the lifted list helpers load", true);

/* ---- the comparison ----
   VALUES, NOT STRINGS. `JSON.stringify(a) === JSON.stringify(b)` is a question about key order
   as much as about content, and the two halves build their maps by writing keys in different
   places. Row ORDER is a real claim and is still compared in order; only the order of an
   object's own keys stops counting. Same rule, same reason, as sameValue() in
   ops/suite_lists.mjs. */
const sameValue = (a, b) => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length &&
    ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameValue(a[k], b[k]));
};
const clone = (v) => JSON.parse(JSON.stringify(v));
const idsOf = (rows) => rows.map((r) => String((r || {}).id));

/* ---- the corpus ----
   THE POOL IS THE POINT. Four inherited names the audit measured this on, the three isSafeKey
   itself refuses, and ordinary ids beside them so that the generator spends most of its cases
   on lists that look like the shipped ones. */
const POOL = ["c1", "c2", "c3", "c4", "spill", "wellness",
              "__proto__", "constructor", "prototype",
              "toString", "hasOwnProperty", "valueOf", "isPrototypeOf",
              "propertyIsEnumerable", "toLocaleString"];
const SCENARIOS = Number(process.env.BSI_LIST_CASES || 60000);
const SEED = 20260904;
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const row = (id, n) => ({ id, label: "Row " + id + " " + n, url: "https://x.example/" + n,
                          short: "s" + n, owner: "everyone" });

function makeShipped(n) {
  const out = [], used = Object.create(null);
  for (let i = 0; i < n; i++) {
    const id = pick(POOL);
    if (used[id]) continue;
    used[id] = 1;
    out.push(row(id, i));
  }
  return out;
}
/* The list a pane sends back: the same rows, arranged, some edited, some hidden, some dropped,
   with the odd row a director added. Every one of those is a gesture one of the three panes
   actually makes. */
function makeSave(shipped) {
  const out = clone(shipped);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  const kept = [];
  for (const r of out) {
    if (rnd() < 0.15) continue;
    if (rnd() < 0.25) r.label = r.label + ", renamed";
    if (rnd() < 0.2) r.hidden = true;
    kept.push(r);
  }
  if (rnd() < 0.35) kept.push(row(pick(POOL), 90 + Math.floor(rnd() * 9)));
  if (rnd() < 0.2) kept.splice(Math.floor(rnd() * (kept.length + 1)), 0, row("added-" + Math.floor(rnd() * 5), 99));
  return kept;
}
/* THE FILE AFTER A DEPLOY — appended to, inserted into at the top or the middle, and shortened.
   A stored order and a shipped list only ever meet on a site somebody has since deployed to. */
function makeMoved(shipped) {
  const out = clone(shipped);
  if (rnd() < 0.5) out.push(row("deploy-tail", 70));
  if (rnd() < 0.5) out.splice(Math.floor(rnd() * (out.length + 1)), 0, row("deploy-mid", 71));
  if (rnd() < 0.4 && out.length) out.splice(Math.floor(rnd() * out.length), 1);
  return out;
}

let cases = 0, disagreed = 0;
const firstFew = [];
const note = (what, scenario, server, client) => {
  disagreed++;
  if (firstFew.length < 3) {
    firstFew.push(`${what} · scenario ${scenario}\n           server: ${JSON.stringify(server).slice(0, 200)}` +
                  `\n           client: ${JSON.stringify(client).slice(0, 200)}`);
  }
};
const compare = (what, i, a, b) => { cases++; if (!sameValue(a, b)) note(what, i, a, b); };

const started = Date.now();
for (let i = 0; i < SCENARIOS; i++) {
  const shipped = makeShipped(1 + Math.floor(rnd() * 5));
  const saved = makeSave(shipped);
  const moved = makeMoved(shipped);

  /* NEITHER HALF MUTATES WHAT IT IS HANDED — both copy every row they keep — so one shipped
     list and one saved list are handed to both, which is also the only way a difference in
     what they READ could show up at all. */
  const ovS = listDiff(shipped, saved);
  const ovC = M.listOvDiff(shipped, saved);
  compare("a save, turned back into differences", i, ovS, ovC);

  const mgS = listMigrate(shipped, saved);
  const mgC = M.listOvMigrate(shipped, saved);
  compare("an old wholesale copy, migrated", i, mgS, mgC);

  /* EVERY MAP EITHER HALF PRODUCED IS READ BACK BY BOTH HALVES, against the file as it stands
     and against the file a deploy has moved. Feeding the client's own map to the server's merge
     as well is deliberate: that is what a browser holding a map it wrote and a server reading
     the same row out of the database actually do. */
  for (const [name, ov] of [["a save", ovS], ["a save (the client's map)", ovC],
                            ["a migrated copy", mgS], ["a migrated copy (the client's map)", mgC]]) {
    compare(`${name}, read back against the file`, i,
            mergeList(shipped, ov), M.listOvMerge(shipped, ov));
    compare(`${name}, read back against a file a deploy moved`, i,
            mergeList(moved, ov), M.listOvMerge(moved, ov));
  }
}
const secs = ((Date.now() - started) / 1000).toFixed(1);

const fmt = (n) => n.toLocaleString("en-US");
console.log(`\n  ${fmt(cases)} compared cases over ${fmt(SCENARIOS)} scenarios, ${secs}s`);
check(`the two halves agree on every one of ${fmt(cases)} compared cases`,
      disagreed === 0,
      `${fmt(disagreed)} of ${fmt(cases)} compared cases disagreed with netlify/lib/merge.mjs\n         ` +
      firstFew.join("\n         "));

/* ---- and the case the corpus exists for, named, so a failure says what broke ----
   A generator's count tells somebody THAT the halves disagree. These say WHICH row a director
   loses, which is what the fix is for. */
{
  const shipped = [row("c1", 1), row("toString", 2), row("c3", 3)];
  const ov = listDiff(clone(shipped), clone(shipped));
  check("a row whose id is `toString` is painted by the browser, not dropped",
        idsOf(M.listOvMerge(clone(shipped), clone(ov))).includes("toString"),
        idsOf(M.listOvMerge(clone(shipped), clone(ov))).join(" "));
  check("  and the server and the browser paint the same rows in the same order",
        idsOf(mergeList(clone(shipped), clone(ov))).join(" ") ===
          idsOf(M.listOvMerge(clone(shipped), clone(ov))).join(" "),
        `${idsOf(mergeList(clone(shipped), clone(ov))).join(" ")} against ` +
        `${idsOf(M.listOvMerge(clone(shipped), clone(ov))).join(" ")}`);

  /* AND THE ORDER THE TWO HALVES STORE FOR THAT LIST IS ONE ORDER. A row the browser skipped
     as a duplicate never reached the stored arrangement, so the two halves wrote different
     `order` fields for one director's gesture — the half of this defect that outlives the
     paint. */
  const arranged = [shipped[2], shipped[1], shipped[0]];
  const s = listDiff(clone(shipped), clone(arranged));
  const c = M.listOvDiff(clone(shipped), clone(arranged));
  check("  and one reorder of it stores one arrangement, not two",
        sameValue(s.order, c.order),
        `server ${JSON.stringify(s.order)} against browser ${JSON.stringify(c.order)}`);

  for (const id of ["hasOwnProperty", "valueOf", "constructor", "__proto__"]) {
    const sh = [row("c1", 1), row(id, 2), row("c3", 3)];
    const map = listDiff(clone(sh), clone(sh));
    check(`  the same for a row whose id is \`${id}\``,
          sameValue(mergeList(clone(sh), clone(map)), M.listOvMerge(clone(sh), clone(map))),
          `${idsOf(mergeList(clone(sh), clone(map))).join(" ")} against ` +
          `${idsOf(M.listOvMerge(clone(sh), clone(map))).join(" ")}`);
  }
}

done();
