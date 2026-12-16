/* ops/suite_notes.mjs — NOTES MODE, the editor's pin-a-note tool (15 November 2026;
 * NOTES-MODE-SPEC-2026-11-15.md, all seven assumptions ruled by Nicholas the same day).
 *
 * What is proved here, against an in-memory Postgres (BSI_LOCAL_DB) and the real action
 * handlers in netlify/actions/content.mjs:
 *   1 · The five actions are declared tier `super` — the editor's own audience (AUTH-003).
 *       The router's enforcement of a declared tier is the matrix suite's grid
 *       (ops/suite_matrix.mjs drives every action at every tier through the real
 *       function); this suite proves the declaration and the handlers' behaviour.
 *   2 · The record shape: a created note carries the server-stamped id, author and
 *       creation time, the client's anchor/selector/position/fingerprint, state "open".
 *   3 · The version discipline: every write carries the version it read; a stale write
 *       is refused with the stale sentence and changes nothing.
 *   4 · An update changes the text and nothing else — author, creation time and the
 *       CREATION fingerprint stand — so a reworded note cannot clear itself; and an
 *       update carrying state:"cleared" stamps the clearing (the browser's load-time
 *       fingerprint check is what sends it; the fingerprint itself is computed in
 *       repo/assets/js/editor.js, noteFingerprint(), over text + link destinations +
 *       image sources + styling-relevant state, ruling 7).
 *   5 · Removal is by id and names a missing note; notesClear takes scope "cleared" or
 *       "all" and refuses anything else; bad shapes are refused whole.
 *   6 · The Mock is the server: one scripted sequence of reads and writes is run against
 *       both halves and every reply must match (ids and times masked).
 *   7 · The copy marker (17 November 2026, Nicholas's ruling): per person, on the server —
 *       the ids and text hashes of the notes that person last copied, in a KV document of
 *       its own beside the notes, read back in the notesList reply. One person's marker is
 *       never another's, a bad entry is cleaned rather than refused, and marking a copy
 *       never moves the notes version. Which notes flag as new is the client's rule
 *       (editor.js, noteIsNew()); it is proved on the rig — here the store, the cleaning
 *       and the two halves' agreement are what is proved.
 *
 *   node ops/suite_notes.mjs
 * Prints "N passed, M failed" — the stdout is the result. It opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nNotes mode — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet, kvDel, nickParts } = await imp("netlify/lib/store.mjs");
const { contentRoutes } = await imp("netlify/actions/content.mjs");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");

const SAM = "sam.super@badgersupports.org", DEE = "dee.director@wisc.edu", ANA = "ana.fictional@wisc.edu";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SAM}, 'Sam Super', 'super', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${DEE}, 'Dee Director', 'director', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${ANA}, 'Ana Fictional', 'member', TRUE, FALSE)`;
const SUE = "sue.super@badgersupports.org";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SUE}, 'Sue Super', 'super', TRUE, FALSE)`;
const SUPER = { u: SAM, t: "super", a: true };
const SUPER2 = { u: SUE, t: "super", a: true };
await kvDel("editor_notes");
await kvDel("editor_notes_copied:" + SAM);
await kvDel("editor_notes_copied:" + SUE);

const call = (action, body, session = SUPER) => contentRoutes[action].run({ body: JSON.parse(JSON.stringify(body || {})), session });

/* ---------------------------------------------------------------- 1 · the tier */
head("1 · The audience is the editor's own");
for (const a of ["notesList", "notesSave", "notesRemove", "notesClear", "notesMarkCopied"]) {
  check(`${a} is declared tier "super"`, contentRoutes[a] && contentRoutes[a].tier === "super");
}

/* ---------------------------------------------------------------- 2-5 · the server */
head("2 · Create, read, update, clear, remove — the server's behaviour");
const NOTE1 = { page: { name: "Peer Support Groups", route: "#/module/programs" },
                anchor: { kind: "edit-key", id: "programs:psg:title", text: "Peer Support Groups" },
                selector: "main > h1", pos: { dx: 0.92, dy: 0.18 },
                text: "Match the public site: its heading for this page is the same.", fingerprint: "fp-text-1" };
const NOTE2 = { page: { name: "Peer Support Groups", route: "#/module/programs" },
                anchor: { kind: "selector", id: "", text: "Craft Nights" },
                selector: "main > div.card", pos: { dx: 0.5, dy: 0.5 },
                text: "This card still says Thursday — Craft Nights moved to Wednesdays.", fingerprint: "fp-text-2" };

let r = await call("notesList", {});
check("an untouched site lists no notes, at version 0", r.ok && r.version === 0 && Array.isArray(r.notes) && r.notes.length === 0);

r = await call("notesSave", { version: 0, note: NOTE1 });
check("a first note is created", r.ok && r.version === 1 && r.note && r.note.state === "open", JSON.stringify(r).slice(0, 200));
const n1 = r.note || {};
check("the server stamps id, author and creation time",
  /^n.{6,}$/.test(n1.id || "") && n1.author === "Sam Super" && !!n1.createdAt && n1.clearedAt === null);
check("the client's anchor, selector, position and fingerprint are stored as sent",
  n1.anchor && n1.anchor.id === "programs:psg:title" && n1.selector === "main > h1" &&
  n1.pos && n1.pos.dx === 0.92 && n1.fingerprint === "fp-text-1" && n1.site === "connect");

r = await call("notesSave", { version: 0, note: NOTE2 });
check("a write carrying a stale version is refused, in the stale words",
  !r.ok && r.error === "Unable to Save. Somebody else changed the notes since you opened them. Try again.");
r = await call("notesList", {});
check("the refused write changed nothing", r.ok && r.version === 1 && r.notes.length === 1);

r = await call("notesSave", { version: 1, note: { text: "   " } });
check("a note with no words is refused whole", !r.ok && r.error === "Unable to save the note.");
r = await call("notesSave", { version: 1, note: NOTE2 });
check("a second note is created", r.ok && r.version === 2 && r.notes.length === 2);
const n2 = r.note || {};

r = await call("notesSave", { version: 2, note: { id: n1.id, text: "Reworded by its author.", fingerprint: "fp-CHANGED", author: "Somebody Else" } });
const n1b = (r.notes || []).find((n) => n.id === n1.id) || {};
check("an update changes the text", r.ok && n1b.text === "Reworded by its author.");
check("an update cannot move the fingerprint, the author or the creation time",
  n1b.fingerprint === "fp-text-1" && n1b.author === "Sam Super" && n1b.createdAt === n1.createdAt);

r = await call("notesSave", { version: 3, note: { id: n1.id, text: n1b.text, state: "cleared" } });
const n1c = (r.notes || []).find((n) => n.id === n1.id) || {};
check("the clearing stamp lands: state cleared, clearedAt set, the record kept",
  r.ok && n1c.state === "cleared" && !!n1c.clearedAt && r.notes.length === 2);

r = await call("notesSave", { version: 4, note: { id: "n_missing", text: "x" } });
check("updating a note that is not there is refused by name", !r.ok && r.error === "That note is not there any more.");
r = await call("notesRemove", { version: 4, id: "n_missing" });
check("removing a note that is not there is refused by name", !r.ok && r.error === "That note is not there any more.");
r = await call("notesRemove", { version: 99, id: n2.id });
check("a removal carrying a stale version is refused", !r.ok && /changed the notes/.test(r.error || ""));
r = await call("notesClear", { version: 4, scope: "bogus" });
check("notesClear refuses a scope it does not know", !r.ok && r.error === "Unable to clear the notes.");

r = await call("notesClear", { version: 4, scope: "cleared" });
check("clearing the cleared group removes only the cleared note",
  r.ok && r.removed === 1 && r.notes.length === 1 && r.notes[0].id === n2.id);
r = await call("notesRemove", { version: 5, id: n2.id });
check("a note is removed by id", r.ok && r.notes.length === 0 && r.version === 6);
r = await call("notesSave", { version: 6, note: NOTE1 });
r = await call("notesClear", { version: 7, scope: "all" });
check("clearing all empties the site", r.ok && r.removed === 1 && r.notes.length === 0);
const stored = await kvGet("editor_notes", null);
check("the store holds the document the actions describe", stored && stored.version === 8 && Array.isArray(stored.notes) && stored.notes.length === 0);

/* ---------------------------------------------------------------- 5b · the copy marker */
head("5b · The copy marker — per person, on the server");
r = await call("notesList", {});
check("the list carries the caller's copy marker, empty before any copy",
  r.ok && r.copied && Object.keys(r.copied).length === 0);
r = await call("notesMarkCopied", { copied: { nabc123: "hash-one", ndef456: "hash-two" } });
check("a copy is marked: the set is stored as sent",
  r.ok && r.copied && r.copied.nabc123 === "hash-one" && r.copied.ndef456 === "hash-two");
r = await call("notesList", {});
check("the marker comes back with the list", r.ok && r.copied && r.copied.ndef456 === "hash-two");
const samMarker = await kvGet("editor_notes_copied:" + SAM, null);
check("the marker lives in its own document beside the notes",
  !!samMarker && !!samMarker.copied && samMarker.copied.nabc123 === "hash-one");
r = await call("notesList", {}, SUPER2);
check("another editor's marker is their own — still empty",
  r.ok && r.copied && Object.keys(r.copied).length === 0);
r = await call("notesMarkCopied", { copied: { "not a note id": "x", nabc123: 42, nxyz789: "hash-three" } });
check("a marker is cleaned entry by entry — a bad id and a non-string hash dropped, the rest kept",
  r.ok && r.copied && r.copied.nxyz789 === "hash-three" && Object.keys(r.copied).length === 1);
r = await call("notesMarkCopied", { copied: { nabc123: "a".repeat(200) } });
check("a hash is cut to its ceiling", r.ok && r.copied && r.copied.nabc123.length === 64);
r = await call("notesList", {});
check("marking a copy never moves the notes version", r.ok && r.version === 8 && r.notes.length === 0);

/* ---------------------------------------------------------------- 6 · the Mock is the server */
head("6 · The Mock is the server");
const HA = "      /* NOTES MODE, 15 November 2026 — the twins of notesList";
const HB = '      if (action === "adminSaveOverrides") {';
const hi = appSrc.indexOf(HA), hj = hi === -1 ? -1 : appSrc.indexOf(HB, hi);
const helpers = hi === -1 || hj === -1 ? "" : appSrc.slice(hi, hj);
const BA = '      if (action === "notesList") {';
const BB = '      if (action === "adminSetModuleVisibility")';
const bi = appSrc.indexOf(BA), bj = bi === -1 ? -1 : appSrc.indexOf(BB, bi);
const branches = bi === -1 || bj === -1 ? "" : appSrc.slice(bi, bj);
check("the Mock's twins and their helpers are found in app.js",
  helpers.includes("function mockNotesDoc") && branches.includes('action === "notesClear"'));

const oi = appSrc.indexOf("  function ovText(key) {");
const oj = oi === -1 ? -1 : appSrc.indexOf("\n  }\n", oi);
const fi = appSrc.indexOf("  function fmtSamePlaceholders(a, b) {");
const fe = fi === -1 ? -1 : appSrc.indexOf("  function fmt(key, tpl, vars) {", fi);
const fj = fe === -1 ? -1 : appSrc.indexOf("\n  }\n", fe);
let mockFmt = null;
try {
  mockFmt = oi === -1 || oj === -1 || fi === -1 || fj === -1 ? null
    : new Function(appSrc.slice(oi, oj + 4) + "\n" + appSrc.slice(fi, fj + 4) + "\nreturn fmt;")();
} catch (e) { mockFmt = null; }
if (!mockFmt) mockFmt = (key, tpl) => tpl;

await kvDel("editor_notes");
await kvDel("editor_notes_copied:" + SAM);
/* One sequence, run against both halves in lockstep; each half's own note ids are
   carried forward, and every reply is compared with ids and times masked. */
const STEPS = [
  (c) => ["notesList", {}],
  (c) => ["notesSave", { version: 0, note: NOTE1 }],
  (c) => ["notesSave", { version: 0, note: NOTE2 }],
  (c) => ["notesSave", { version: 1, note: { text: "   " } }],
  (c) => ["notesSave", { version: 1, note: NOTE2 }],
  (c) => ["notesSave", { version: 2, note: { id: c.id1, text: "Reworded by its author.", fingerprint: "fp-CHANGED" } }],
  (c) => ["notesSave", { version: 3, note: { id: c.id1, text: "Reworded by its author.", state: "cleared" } }],
  (c) => ["notesSave", { version: 4, note: { id: "n_missing", text: "x" } }],
  (c) => ["notesRemove", { version: 4, id: "n_missing" }],
  (c) => ["notesRemove", { version: 99, id: c.id2 }],
  (c) => ["notesClear", { version: 4, scope: "bogus" }],
  (c) => ["notesClear", { version: 4, scope: "cleared" }],
  (c) => ["notesList", {}],
  (c) => ["notesClear", { version: 5, scope: "all" }],
  (c) => ["notesList", {}],
  (c) => ["notesMarkCopied", { copied: { nabc123: "hash-one", "not a note id": "x", ndef456: 42 } }],
  (c) => ["notesList", {}],
];
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object"
  ? Object.keys(v).sort().reduce((o, k) => { o[k] = sortKeys(v[k]); return o; }, {}) : v);
const norm = (o) => JSON.stringify(sortKeys(o), (k, v) =>
  (k === "id" && typeof v === "string" && /^n/.test(v)) ? "<id>"
  : ((k === "createdAt" || k === "clearedAt") && v ? "<when>" : v));

const serverReplies = [];
{
  const ctx = {};
  for (const step of STEPS) {
    const [action, body] = step(ctx);
    const out = await call(action, body);
    if (out && out.note && !ctx.id1) ctx.id1 = out.note.id;
    else if (out && out.note && ctx.id1 && out.note.id !== ctx.id1 && !ctx.id2) ctx.id2 = out.note.id;
    serverReplies.push(out);
  }
}
let mockReplies = [];
if (helpers && branches) {
  const fn = new Function("action", "p", "s", "done", "fmt", "put", "shownName", "rec", "u",
    helpers + "\n" + branches + "\nreturn null;");
  const s = {};
  const ctx = {};
  mockReplies = STEPS.map((step) => {
    const [action, body] = step(ctx);
    const out = fn(action, JSON.parse(JSON.stringify(body)), s, (o) => o, mockFmt, () => {},
                   (n) => nickParts(n).shown, { name: "Sam Super", tier: "super", admin: true }, SAM);
    if (out && out.note && !ctx.id1) ctx.id1 = out.note.id;
    else if (out && out.note && ctx.id1 && out.note.id !== ctx.id1 && !ctx.id2) ctx.id2 = out.note.id;
    return out;
  });
}
STEPS.forEach((_, i) => {
  check(`step ${i + 1}: the Mock's reply is the server's`,
    norm(serverReplies[i]) === norm(mockReplies[i]),
    `server ${norm(serverReplies[i]).slice(0, 240)}\n         mock   ${norm(mockReplies[i]).slice(0, 240)}`);
});
check("the sequence exercised six refusals and six saves",
  serverReplies.filter((x) => x && x.ok === false).length === 6 &&
  serverReplies.filter((x) => x && x.ok && (x.note || x.removed != null)).length >= 6);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
