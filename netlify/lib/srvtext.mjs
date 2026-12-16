/* srvtext.mjs — SERVER TEXT THAT CAN BE EDITED WITHOUT A SOURCE EDIT.
 *
 * Every server module's local fmt(key, tpl, vars) ignores its key: an `srv:` string exists so the copy
 * sheet can find the sentence, and changing it has always meant editing the source in both halves. This
 * module is the read path that lets a saved wording win instead. The saved wordings live in the overrides
 * document (kv `overrides`, its `.text` half) — the same document the in-page text editor and
 * adminSaveOverrides already write — under the same `srv:` keys the copy sheet uses, so there is one
 * store and one key space, not a second wording system beside them.
 *
 * primeSrvText() reads the document once and keeps its `srv:` entries for ten seconds; the API primes
 * before it dispatches, so a request renders with the wordings saved when it began. A route with a
 * quiet handler is the one exception: it is primed from the quiet store's note (primeSrvTextQuiet
 * below), because priming it from the database was itself the wake the quiet answer exists to spare. fmtSrv(key, tpl,
 * vars) is fmt with the saved wording consulted first: a saved wording is used as written, whatever
 * placeholders it names or leaves out. Placeholders are optional everywhere (Nicholas's ruling,
 * 17 November 2026, applied 28 November 2026) — an editor may drop one, as he dropped the SPILL ID
 * from an email, and the saved words are still the words sent. Substitution is fmt's own: an
 * unsupplied placeholder is left visible rather than blanked.
 *
 * noteSrvTextSaved(text) is called by adminSaveOverrides with the document it just wrote, so a save
 * takes effect in this process at once rather than at the cache's leisure.
 *
 * WHO USES IT. The mail families whose wording is `srv:` strings — the member reminders
 * (netlify/actions/reminders.mjs), the report alerts (netlify/actions/reportalerts.mjs) and the review
 * queue's alert (the `srv:kb:` strings in netlify/actions/content.mjs) — so their wording is editable
 * from Admin › Mail › Email Templates like the word-store families' wording is. A module that has not
 * been wired keeps its key-ignoring fmt and its copy-sheet behaviour, unchanged.
 *
 * THE LAST THREE, 3 December 2026 (the editability fix). The audit of that date found exactly
 * three modules still key-ignoring — formsync (10 keys), hiring (26, plus the shared
 * srv:auth:this-is-a-super-admin) and safetyexit (2) — and all three are wired now, so every
 * `srv:` key in netlify/actions and netlify/lib lives in a module that reads the saved wording.
 * ops/srv-wiring.mjs holds that line: a new key-ignoring fmt with `srv:` call sites fails it.
 *
 * Twin: none on the server side. In the Mock, the Mail Center's own block carries fmtSrvM, which reads
 * the same document through the editor layer's ovText and applies the same placeholder rule;
 * ops/suite_mailcenter.mjs holds the two to the same answers.
 */

import { sql } from "./db.mjs";
import { quietStore } from "./quiet.mjs";

const CACHE_MS = 10000;
let cache = { at: 0, noteAt: 0, text: null };
/* The saved wordings as a note in the quiet store, so a timer's call answered
   without the database (netlify/lib/quiet.mjs) can still be drawn with them.
   Written whenever primeSrvText reads the document and whenever a save lands
   (noteSrvTextSaved), and only when the words actually changed in this
   process, so an ordinary request burst writes it at most once. */
const NOTE_KEY = "srv-text";
let notedJson = null;
async function noteWords(text) {
  const json = JSON.stringify(text || {});
  if (json === notedJson) return;
  try {
    const s = quietStore();
    if (!s) return;
    await s.setJSON(NOTE_KEY, { text: text || {} });
    notedJson = json;
  } catch { /* a note that cannot be written simply never answers */ }
}
const srvOf = (text) => {
  const mine = {};
  if (text && typeof text === "object") {
    for (const k of Object.keys(text)) if (k.startsWith("srv:") && typeof text[k] === "string") mine[k] = text[k];
  }
  return mine;
};

/* The saved `srv:` wordings, read from the overrides document and kept for ten seconds. A read that
   fails leaves the last good copy in place — a wording store that hiccups must never blank an email. */
export async function primeSrvText() {
  const now = Date.now();
  if (cache.text && now - cache.at < CACHE_MS) return cache.text;
  try {
    /* Only the srv: entries cross the wire (burn hunt round 3, 11 December 2026): the whole
       overrides document — every heading, label and image a director has overridden — was pulled
       on every prime past the ten-second cache, to keep the handful of server sentences. */
    const rows = await sql`
      SELECT COALESCE(jsonb_object_agg(e.key, e.value), '{}'::jsonb) AS text
        FROM kv, LATERAL jsonb_each(
          CASE WHEN jsonb_typeof(kv.value -> 'text') = 'object' THEN kv.value -> 'text' ELSE '{}'::jsonb END) e
       WHERE kv.key = 'overrides' AND e.key LIKE 'srv:%' AND jsonb_typeof(e.value) = 'string'`;
    const mine = srvOf(rows[0] && rows[0].text);
    cache = { at: now, noteAt: now, text: mine };
    await noteWords(mine);
  } catch (e) { /* keep the last good copy; the built-in wordings carry the email either way */ }
  return cache.text || {};
}

/* adminSaveOverrides has just written the overrides document: keep this process's copy, and the
   note a quiet answer reads, so a saved wording is the wording everywhere at once. */
export async function noteSrvTextSaved(text) {
  const mine = srvOf(text);
  cache = { at: Date.now(), noteAt: Date.now(), text: mine };
  await noteWords(mine);
}

/* THE QUIET PRIME — 11 December 2026, the timer-door audit. primeSrvText reads
   the overrides document from the database whenever this process's ten-second
   cache has run out, and dispatch ran it before the quiet answer: so every
   timer call the quiet layer exists to answer without the database still ran
   one SELECT, because every timer's cadence is longer than ten seconds. The
   mail sender alone, every five minutes, reset the database's five-minute
   suspend clock on every turn. A route with a quiet handler is primed from
   the note instead — no statement, whatever the cache's age — and a call the
   quiet handler does not answer is primed from the database before its run,
   exactly as before (netlify/functions/api.mjs). With no note standing (a
   fresh deploy no ordinary request has primed yet, Blobs unavailable), the
   last copy this process holds, or the built-in wordings, carry the answer;
   the first live run of any timer seeds the note through its own prime. */
export async function primeSrvTextQuiet() {
  if (cache.text && Date.now() - Math.max(cache.at, cache.noteAt) < CACHE_MS) return cache.text;
  try {
    const s = quietStore();
    const note = s ? await s.get(NOTE_KEY, { type: "json" }) : null;
    if (note && note.text && typeof note.text === "object") {
      /* The note's stamp is its own (burn hunt round 3, 11 December 2026): priming from the note
         must not mark the database cache fresh, or the prime before a real run — the one that
         reads the saved wording live — would be suppressed by the note it just read, for ever. */
      cache = { at: cache.at, noteAt: Date.now(), text: srvOf(note.text) };
      notedJson = JSON.stringify(cache.text);
    }
  } catch { /* keep the last good copy; the built-in wordings carry the answer either way */ }
  return cache.text || {};
}

/* Suites: the cache as a cold process holds it, so a quiet answer can be
   proved at no statements with the ten seconds long run out — the shape
   production is in on every timer turn, which a suite calling twice in a
   row never was. */
export function useSrvText() { cache = { at: 0, noteAt: 0, text: null }; notedJson = null; }

/* fmt, with the saved wording for `key` consulted first. Unprimed (a suite importing a module on its
   own, a script), there is no saved wording and the built-in is used — the same answer the
   key-ignoring fmt has always given. A saved wording is used as written, placeholders or not. */
/* WF200-139 — hold preview wordings for one preview render: the caller passes the words
   currently on screen in the template editor, and the renderers read them through fmtSrv
   exactly as they read saved wordings. The previous cache is restored by the returned
   function, so nothing is written and no saved wording changes. */
export function beginSrvTextOverrides(overrides) {
  const prev = cache;
  const mine = { ...(cache.text || {}) };
  if (overrides && typeof overrides === "object") {
    for (const k of Object.keys(overrides)) {
      if (!k.startsWith("srv:")) continue;
      if (overrides[k] === null) delete mine[k];
      else if (typeof overrides[k] === "string") mine[k] = overrides[k];
    }
  }
  cache = { at: Date.now(), text: mine };
  return function () { cache = prev; };
}

export function fmtSrv(key, tpl, vars) {
  let use = tpl;
  const saved = cache.text && typeof cache.text[key] === "string" ? cache.text[key] : null;
  if (saved !== null) use = saved;
  return String(use).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}
