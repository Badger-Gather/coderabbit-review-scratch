/* TWO DIRECTORS, ONE LIST — the C5 reverting-text defect, driven source-level over both halves.
 *
 * WHY THIS EXISTS, and it is two facts, both measured 16 September 2026 (WS-EDIT.md, EDIT-3).
 *
 * FIRST: the probe six files in this tree cite as the proof for C5 — `ops/_probe_termsrevert.mjs`
 * — DOES NOT EXIST. Nor does `ops/sdd/P1-A4-report.yml`, cited beside it. Those six citations now
 * name this file, which does.
 *
 * SECOND: `gates/norevert.mjs`, the gate the repo reads as C5's guard, is not one. By its own
 * header it compares a CHANGED FILE IN GIT against the last twelve commits and reports when one
 * diff both drops lines a commit added and revives lines it deleted — a stale-commit detector for
 * "a session committed a copy of app.js taken before another session's commit landed". It never
 * opens a browser, never reads the store and knows nothing about a save. It also cannot run in
 * the session container at all (no .git directory), where it prints no findings line and is
 * reported as DID NOT RUN. Two different defects cannot share one name; that file now says in its
 * own header what it is not.
 *
 * SO THE DEFECT CLASS THE REPO BELIEVED WAS GUARDED WAS UNGUARDED — which is how EDIT-1 survived
 * on the three editable lists, a surface the C5-1 fix was never applied to. Nothing else in the
 * tree drives two concurrent editors: `grep -rln conflict gates/*.mjs ops/*.mjs` finds
 * norevert.mjs and suite_psg.mjs, gates/roundtrip.mjs's nineteen flows are all one editor saving
 * and reading back, and gates/editing.mjs is about leaving edit mode.
 *
 * WHAT IT ASSERTS, in one sentence: when two people edit DIFFERENT things, both edits survive;
 * when they edit the SAME thing, the second is refused BY NAME and the first stands. That is
 * Nicholas's ruling of 7 August 2026 — "keep both people's work, stop only on a real clash" —
 * and it is asked of every surface that ruling covers:
 *   · the three editable lists (contacts, links, workshops), through listDiff/mergeList and the
 *     EDIT-1 merge, on BOTH halves, requiring the two halves to agree byte for byte;
 *   · the four override buckets (text, links, icons, styles) through mergeBucket, on both halves,
 *     each with the value shape that bucket really carries — a string for three of them and a
 *     CSS property map for styles, because the digest is taken over the value.
 * `blocks` is deliberately not a fifth case: it is one atomic pseudo-key ("state") that goes
 * through the same mergeBucket() the four do, and a fifth copy of the same sequence would be a
 * case that cannot fail on its own.
 *
 * AND THE WIRING, because a merge nothing calls is a merge that is not running. The two save
 * paths are read as source and required to route through it: `saveListOverrides` in
 * netlify/actions/content.mjs and `mockListSetOv` in repo/assets/js/app.js. That is the half of
 * this check that catches a revert to the wholesale write rather than a change to the merge.
 *
 * CALIBRATED THREE WAYS, 16 September 2026, each in a temp copy of the tree, each restored, and
 * the results recorded rather than described — because a probe that cannot tell the three apart
 * cannot tell anybody where to look:
 *   · mergeListOv() reverted to returning the saving client's own map  ->  70 passed, 18 failed
 *         FAIL  links · A's edit survives B's save of a different row
 *                 "public-site" now reads "Public Website" — B's save reverted it
 *     — the list is named, the row is named, and the wiring checks stay green.
 *   · saveListOverrides() reverted to the pre-EDIT-1 call site (the whole map from the file and
 *     this client's list, the stored map never read)                  ->  86 passed, 2 failed
 *         FAIL  saveListOverrides reads what is stored before it writes
 *     — only the wiring, which is the signal that the merge is fine and nothing calls it.
 *   · the BROWSER half alone reverted the same way                    ->  82 passed, 6 failed
 *         FAIL  links ·   and the two halves agree
 *     — only the agreement lines, which is the signal that one half drifted from the other.
 *
 * Run:  node ops/p24_listrevert.mjs        (also runs inside ops/check.mjs)
 * No server, no browser, no database. Prints findings and exits 0 — read stdout.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { APP_JS, REPO } from "./where.mjs";
import { listDiff, mergeList, mergeBucket, digest,
         mergeListOv, mergeListOvNoBase, listOvKeyId } from "../netlify/lib/merge.mjs";
import { SHIPPED_LISTS } from "../netlify/lib/builtin-lists.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
  return ok;
};
/* THE TALLY IS PRINTED FROM ONE PLACE AND ON EVERY EXIT, including a lift that comes back empty
   — ops/p19_listparity.mjs's rule, for its reason: a check that stops early must still say how
   far it got, or a crash reads as a clean run. */
const done = () => { console.log(`\n${pass} passed, ${fail} failed\n`); process.exit(0); };

console.log(`\nTwo directors, one list — the reverting-text defect\n${"=".repeat(64)}`);

/* ---- lifting the browser half ----
   Counting one pair of brackets from the declaration, the same way ops/p19_listparity.mjs and
   ops/p17_storedtext.mjs do and for their reason: a lazy regex to the closing line stops at the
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
  ["ovStableStringify", "function ovStableStringify(value) {"],
  ["ovDigest", "function ovDigest(value) {"],
  ["ovIsChangeEntry", "function ovIsChangeEntry(v) {"],
  ["ovMergeBucket", "function ovMergeBucket(current, incoming) {"],
  ["listRowIdOf", "function listRowIdOf(row) {"],
  ["listSameField", "function listSameField(a, b) {"],
  ["listOvDiff", "function listOvDiff(shipped, list) {"],
  ["listOvDiffRows", "function listOvDiffRows(shipped, list, hideWhatIsAbsent) {"],
  ["listOvMerge", "function listOvMerge(shipped, ov) {"],
  ["listOvFlatten", "function listOvFlatten(ov) {"],
  ["listOvUnflatten", "function listOvUnflatten(flat) {"],
  ["listOvKeyIdOf", "function listOvKeyIdOf(key) {"],
  ["listOvSameValue", "function listOvSameValue(a, b) {"],
  ["listOvMergeMaps", "function listOvMergeMaps(stored, base, mine) {"],
  ["listOvMergeNoBase", "function listOvMergeNoBase(stored, mine) {"],
];
const lifted = CLIENT.map(([n, d, o, c]) => [n, lift(app, d, o, c)]);
/* Not lifted by bracket-counting: a one-line `var` whose delimiters are the SAME character,
   which the counter above cannot bound. Read as a declaration, the way ops/p5_editlog.mjs reads
   WRITE_VERB out of netlify/lib/db.mjs, and the LITERAL is compared — this constant names the
   one flat key that is not a row id, and the two halves agreeing on it is the whole reason the
   arrangement cannot be read as a row. */
const ORDER_DECL = /^\s*var (LIST_OV_ORDER) = ("#order");$/m.exec(app);
lifted.push(["LIST_OV_ORDER", ORDER_DECL ? `var LIST_OV_ORDER = ${ORDER_DECL[2]};` : null]);
for (const [n, src] of lifted) {
  const want = (CLIENT.find((c) => c[0] === n) || [])[1] || 'var LIST_OV_ORDER = "#order";';
  check(`app.js still defines ${n}`, !!src, `\`${want}\` not found`);
}
if (lifted.some(([, s]) => !s)) done();

let M;
try {
  M = new Function(
    lifted.map(([n, s]) => (n === "LIST_OV_ORDER" ? s : (s.startsWith("var ") ? s + ";" : s))).join("\n") +
    "\nreturn { listOvDiff: listOvDiff, listOvMerge: listOvMerge, listOvMergeMaps: listOvMergeMaps," +
    " listOvMergeNoBase: listOvMergeNoBase, listOvKeyIdOf: listOvKeyIdOf," +
    " ovMergeBucket: ovMergeBucket, ovDigest: ovDigest };")();
} catch (e) { check("the lifted halves load", false, String(e)); done(); }
check("the lifted halves load", true);

/* VALUES, NOT STRINGS — p19_listparity.mjs's sameValue(), for its reason: the two halves build
   their maps by writing keys in different places, and `JSON.stringify(a) === JSON.stringify(b)`
   is a question about key order as much as about content. Array order is still a real claim. */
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

/* ================= THE THREE EDITABLE LISTS ================= */

/* The field a director actually types into, per list — the one the panes edit and the one the
   refusal names. Same three as listFloor()'s in netlify/actions/content.mjs. */
const EDIT_FIELD = { contacts: "need", links: "label", workshops: "title" };

/* ONE SAVE, BOTH HALVES, and they must answer the same thing. `base === undefined` is a client
   that sent none, which takes the compatibility path on both sides. */
function save(kind, store, base, listSent) {
  const shipped = SHIPPED_LISTS[kind];
  const srvMine = listDiff(shipped, listSent);
  const cliMine = M.listOvDiff(shipped, clone(listSent));
  let srv, cli;
  if (base === undefined) {
    srv = { ov: mergeListOvNoBase(store, srvMine), conflicts: {} };
    cli = { ov: M.listOvMergeNoBase(clone(store), cliMine), conflicts: {} };
  } else {
    srv = mergeListOv(store, base, srvMine);
    cli = M.listOvMergeMaps(clone(store), clone(base), cliMine);
  }
  return {
    ov: srv.ov,
    agree: sameValue(srv.ov, cli.ov) &&
           sameValue(Object.keys(srv.conflicts).map(listOvKeyId).sort(),
                     Object.keys(cli.conflicts).map(M.listOvKeyIdOf).sort()),
    conflicts: Object.keys(srv.conflicts).map(listOvKeyId).filter(Boolean).sort(),
    cliOv: cli.ov,
  };
}
const shownAs = (kind, ov, id) => {
  const row = mergeList(SHIPPED_LISTS[kind], ov).find((r) => String(r.id) === id) || {};
  return String(row[EDIT_FIELD[kind]] == null ? "" : row[EDIT_FIELD[kind]]);
};

let sequences = 0, rowsSeen = 0;
for (const kind of ["contacts", "links", "workshops"]) {
  const shipped = SHIPPED_LISTS[kind];
  rowsSeen += shipped.length;
  const field = EDIT_FIELD[kind];
  /* Two rows far enough apart that neither is the other's neighbour in any arrangement. */
  const idA = String(shipped[0].id);
  const idB = String(shipped[Math.min(2, shipped.length - 1)].id);

  /* --- THE DEFECT ITSELF. Both directors load NOW; neither reloads. --- */
  let store = null;
  const base = store;
  const A = clone(mergeList(shipped, store));
  const B = clone(mergeList(shipped, store));
  A.find((r) => String(r.id) === idA)[field] = "A's words";
  const afterA = save(kind, store, base, A); sequences++;
  check(`${kind} · the two halves agree on A's save`, afterA.agree,
        `server ${JSON.stringify(afterA.ov).slice(0, 160)}\n         browser ${JSON.stringify(afterA.cliOv).slice(0, 160)}`);
  store = afterA.ov;

  B.find((r) => String(r.id) === idB)[field] = "B's words";
  const afterB = save(kind, store, base, B); sequences++;
  check(`${kind} · A's edit survives B's save of a different row`,
        shownAs(kind, afterB.ov, idA) === "A's words",
        `"${idA}" now reads "${shownAs(kind, afterB.ov, idA)}" — B's save reverted it`);
  check(`${kind} ·   and B's own edit landed`, shownAs(kind, afterB.ov, idB) === "B's words",
        `"${idB}" reads "${shownAs(kind, afterB.ov, idB)}"`);
  check(`${kind} ·   and neither save reported a clash`, !afterB.conflicts.length,
        afterB.conflicts.join(", "));
  check(`${kind} ·   and the two halves agree`, afterB.agree);
  store = afterB.ov;

  /* --- A REAL CLASH. C also loaded at the start, and edits the row A already changed. --- */
  const C = clone(mergeList(shipped, base));
  C.find((r) => String(r.id) === idA)[field] = "C's words";
  const afterC = save(kind, store, base, C); sequences++;
  check(`${kind} · a second edit to the SAME row is reported, by row id`,
        afterC.conflicts.join(",") === idA, `conflicts: [${afterC.conflicts.join(", ")}]`);
  check(`${kind} ·   and it is NOT applied — A's words stand`,
        shownAs(kind, afterC.ov, idA) === "A's words",
        `"${idA}" now reads "${shownAs(kind, afterC.ov, idA)}"`);
  check(`${kind} ·   and the two halves agree on the clash`, afterC.agree);

  /* --- A REVERT TO THE SHIPPED WORDS is a change like any other, and clashes like one. --- */
  const D = clone(mergeList(shipped, afterC.ov));
  D.find((r) => String(r.id) === idA)[field] = shipped[0][field];
  const afterD = save(kind, afterC.ov, afterC.ov, D); sequences++;
  check(`${kind} · reverting a row to the file's own words removes the stored row`,
        !Object.prototype.hasOwnProperty.call(afterD.ov.rows, idA),
        JSON.stringify(afterD.ov.rows).slice(0, 160));
  const E = clone(mergeList(shipped, base));
  E.find((r) => String(r.id) === idA)[field] = "E's words";
  const afterE = save(kind, afterD.ov, store, E); sequences++;
  check(`${kind} ·   and a STALE revert of the same row is refused, not obeyed`,
        afterE.conflicts.join(",") === idA, `conflicts: [${afterE.conflicts.join(", ")}]`);

  /* --- A CLIENT THAT SENDS NO BASE AT ALL adds its own row and removes nobody's. --- */
  const old = clone(mergeList(shipped, base));          // its stale view of the world
  old.find((r) => String(r.id) === idB)[field] = "an old tab's words";
  const afterOld = save(kind, afterD.ov, undefined, old); sequences++;
  check(`${kind} · a client with no base erases nothing it could not see`,
        shownAs(kind, afterOld.ov, idB) === "an old tab's words" &&
        Object.keys(afterOld.ov.rows).length >= Object.keys(afterD.ov.rows).length,
        JSON.stringify(afterOld.ov.rows).slice(0, 200));
  check(`${kind} ·   and the two halves agree on that path too`, afterOld.agree);
}

/* ================= THE FOUR OVERRIDE BUCKETS ================= */

/* The value shape each bucket really carries, because the base test is a digest OVER THE VALUE:
   a string for text, links and icons, and a map of CSS property to value for styles — the shape
   DATA-001 was about, where String({color:"#B60000"}) had been stored as "[object Object]". */
const BUCKET_VALUE = {
  text: (w) => `<p>${w}</p>`,
  links: (w) => `https://example.org/${w.replace(/[^a-z]/gi, "")}`,
  icons: (w) => `i-${w.replace(/[^a-z]/gi, "")}`,
  styles: (w) => ({ color: "#B60000", "--note": w }),
};
const BUCKETS = Object.keys(BUCKET_VALUE);
let bucketSequences = 0;
for (const bucket of BUCKETS) {
  const v = BUCKET_VALUE[bucket];
  const KA = "home:hero:h", KB = "home:hero:p";
  let cur = { [KA]: v("shipped A"), [KB]: v("shipped B") };
  const base = { ...cur };

  const sendA = { [KA]: { value: v("A words"), base: digest(base[KA]) } };
  const srvA = mergeBucket(cur, sendA);
  const cliA = M.ovMergeBucket(clone(cur), clone(sendA));
  bucketSequences++;
  check(`${bucket} · the two halves agree on A's save`, sameValue(srvA.merged, cliA.merged),
        JSON.stringify(srvA.merged).slice(0, 160));
  cur = srvA.merged;

  const sendB = { [KB]: { value: v("B words"), base: digest(base[KB]) } };
  const srvB = mergeBucket(cur, sendB);
  const cliB = M.ovMergeBucket(clone(cur), clone(sendB));
  bucketSequences++;
  check(`${bucket} · A's key survives B's save of a different key`,
        sameValue(srvB.merged[KA], v("A words")),
        JSON.stringify(srvB.merged[KA]));
  check(`${bucket} ·   and B's own key landed`, sameValue(srvB.merged[KB], v("B words")));
  check(`${bucket} ·   and the two halves agree`, sameValue(srvB.merged, cliB.merged));
  cur = srvB.merged;

  /* C also loaded at the start and writes the key A already changed. */
  const sendC = { [KA]: { value: v("C words"), base: digest(base[KA]) } };
  const srvC = mergeBucket(cur, sendC);
  const cliC = M.ovMergeBucket(clone(cur), clone(sendC));
  bucketSequences++;
  check(`${bucket} · a second write to the SAME key is reported, by key`,
        Object.keys(srvC.conflicts).join(",") === KA, Object.keys(srvC.conflicts).join(", "));
  check(`${bucket} ·   and it is NOT applied — A's value stands`, sameValue(srvC.merged[KA], v("A words")),
        JSON.stringify(srvC.merged[KA]));
  check(`${bucket} ·   and the two halves agree on the clash`,
        sameValue(srvC.merged, cliC.merged) &&
        Object.keys(srvC.conflicts).join(",") === Object.keys(cliC.conflicts).join(","));
}

/* ================= AND THE MERGE IS ACTUALLY WIRED IN ================= */

/* A merge nothing calls is a merge that is not running, and that is the OTHER way this defect
   comes back: not a change to netlify/lib/merge.mjs but a save path that stops reading it. Both
   halves are read as source and required to route through it. */
{
  const content = fs.readFileSync(path.resolve(HERE, "..", "netlify", "actions", "content.mjs"), "utf8");
  const body = lift(content, "async function saveListOverrides(kind, list, hide, base) {") || "";
  check("saveListOverrides reads what is stored before it writes", /await listOverrides\(kind\)/.test(body),
        "netlify/actions/content.mjs derives the whole map from the file and this client's list again");
  check("  and merges onto it rather than replacing it",
        /mergeListOv\(/.test(body) && /mergeListOvNoBase\(/.test(body),
        "netlify/actions/content.mjs no longer calls the merge");
  const mock = lift(app, "function mockListSetOv(s, kind, mine, hide, base) {") || "";
  check("mockListSetOv reads what is stored before it writes", /mockListOv\(s, kind\)/.test(mock),
        "repo/assets/js/app.js derives the whole map from the file and this client's list again");
  check("  and merges onto it rather than replacing it",
        /listOvMergeMaps\(/.test(mock) && /listOvMergeNoBase\(/.test(mock),
        "repo/assets/js/app.js no longer calls the merge");
  /* And every client call site sends the base, or the server only ever sees the old shape. */
  const sends = (app.match(/base: (?:listBase\("(?:contacts|links|workshops)"\)|regBase)/g) || []).length;
  check(`every list pane sends the map it loaded (${sends} call site(s))`, sends >= 4,
        "a pane saves without a base, so its saves take the compatibility path for ever");

  /* AND IT SENDS THE MAP ITS OWN ROWS CAME FROM, WHICH IS NOT THE SAME CLAIM. Added by the
     independent review of this batch, 16 September 2026, with the reproduction in the commit
     that closed it. `listBase()` reads a global that setListOv() moves on every reply, so a
     pane may only read it at send time if it re-derives its whole list from DATA on every
     reply — which the Link Registry pane, the Contacts pane and the workshops editor do. The
     link editor DIALOG does not: it clones DATA.linkRegistry once when it opens and stays open
     through a partial save, so reading listBase() again on the next press paired a FRESH base
     with a STALE list, and mergeBucket reads a key that is in the base and absent from the save
     as a deliberate revert — it DELETES it, silently, with no conflict and no sentence. Every
     row another director had changed since that dialog opened came off on the second press.
     Two lines, both required: the base is taken with the rows, and both are taken again when a
     save comes back partial. */
  /* AND THE SERVER-SIDE CALLERS TAKE THE MAP ONCE. Added by the independent review, 16
     September 2026. adminSetLinkHidden and the two imports read the LIST at the top of the
     handler and the BASE again at the bottom — two reads of one key with the whole handler
     between them. A save landing in that gap makes the base NEWER than the rows, which is the
     one pairing mergeBucket cannot tell from a deliberate revert: it deletes the key, with no
     conflict and nothing said. Two requests here are two function instances against one
     database, so the gap is real. Each of the three now reads `listOverrides` once, derives its
     list from that map with mergeList, and passes the same map as the base. */
  for (const [name, kind] of [["adminSetLinkHidden", "links"],
                              ["adminImportContacts", "contacts"],
                              ["adminImportLinks", "links"]]) {
    const at = content.indexOf(`\n  ${name}: {`);
    const after = at < 0 ? -1 : content.slice(at + 4).search(/^  [A-Za-z][A-Za-z0-9_]*:\s*\{/m);
    const body = at < 0 ? "" : (after < 0 ? content.slice(at) : content.slice(at, at + 4 + after))
      .replace(/\/\*[\s\S]*?\*\//g, " ");
    const reads = (body.match(/await listOverrides\(/g) || []).length;
    const derives = new RegExp('mergeList\\(shippedList\\("' + kind + '"\\)').test(body);
    check(`${name} reads the stored map once and sends that one`,
          !!body && reads === 1 && !/listNow\(/.test(body) && derives,
          !body ? `netlify/actions/content.mjs has no handler called ${name} — fix the pattern`
                : `it reads listOverrides ${reads} time(s)` +
                  (/listNow\(/.test(body) ? " and builds its list from a second read (listNow)" : "") +
                  " — the base can be newer than the rows it is judging");
  }

  const editor = lift(app, "function openLinkEditor(opener) {") || "";
  check("the link editor holds the base its own rows came from",
        /var regBase = listBase\("links"\);/.test(editor) && /base: regBase/.test(editor) &&
        !/base: listBase\(/.test(editor),
        "repo/assets/js/app.js reads listBase() at send time from a dialog that keeps its rows " +
        "across a reply, so a fresh base is paired with a stale list and the merge reads every " +
        "row the dialog never saw as a revert");
  /* AND THE THREE SENTENCES A LIST SAVE SAYS ARE ONE SENTENCE EACH. Added by the independent
     review of this batch, 16 September 2026, with the correction to the no-base one: nothing in
     this tree compared a fmt() fallback across the two halves, so a sentence corrected in one
     and left in the other reads as two different answers to one save — the exact shape rule 3
     is about. The words are compared, not the bytes: the server writes one of them in single
     quotes and the Mock writes it in double, so each literal is read and unescaped first. */
  const literalAfter = (src, key) => {
    const at = src.indexOf('fmt("' + key + '"');
    if (at < 0) return null;
    let i = src.indexOf('"' + key + '"', at) + key.length + 2;
    while (i < src.length && /[\s,]/.test(src[i])) i++;
    const q = src[i];
    if (q !== '"' && q !== "'") return null;
    let out = "";
    for (i++; i < src.length; i++) {
      if (src[i] === "\\") { out += src[++i]; continue; }
      if (src[i] === q) return out;
      out += src[i];
    }
    return null;
  };
  for (const key of ["srv:lists:row-changed-elsewhere", "srv:lists:order-changed-elsewhere",
                     "srv:lists:merged-without-removals"]) {
    const a = literalAfter(content, key), b = literalAfter(app, key);
    check(`both halves say one thing for ${key}`, !!a && a === b,
          !a ? `netlify/actions/content.mjs has no fmt("${key}", …) — the shape changed`
             : !b ? `repo/assets/js/app.js has no fmt("${key}", …) — the Mock lost the sentence`
             : `server : ${a}\n         browser: ${b}`);
  }

  check("  and takes both again when a save comes back partial",
        /function lkEdReload\(\) \{/.test(editor) &&
        (editor.match(/lkEdReload\(\);/g) || []).length >= 2,
        "a partial save leaves this director's own words in the boxes under a sentence saying " +
        "those rows now show somebody else's, and the next press sends them over it unseen");
}

console.log(`\n  corpus: 3 lists · ${rowsSeen} shipped rows · ${sequences} list save sequences` +
            ` · ${BUCKETS.length} override buckets · ${bucketSequences} bucket save sequences`);
done();
