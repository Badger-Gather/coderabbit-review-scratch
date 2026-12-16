/* THE PER-KEY MERGE — C5-1, the reverting text (generic overrides path).
 *
 * The fault this closes: adminSaveOverrides used to REPLACE the whole stored text/links/
 * icons/styles/blocks object with whatever the saving browser's own in-memory snapshot held.
 * A second director, whose snapshot never saw the first director's edit, would save a
 * DIFFERENT key and the first director's key was simply gone — full reproduction and root
 * cause in ops/sdd/P1-A4-report.yml (candidate C5) and re-run by ops/p24_listrevert.mjs.
 * (CORRECTED 16 September 2026, EDIT-3: this line named ops/_probe_termsrevert.mjs, which is not
 * in this tree and neither is the report beside it — `ls ops/_probe*` found only
 * _probe_backup_pane.mjs, which was archived on 20 October 2026, so it now finds nothing; and
 * `ls ops/sdd/` only evidence/. ops/p24_listrevert.mjs is the probe
 * that now runs the two-editor sequence over this function, over all four buckets, on both
 * halves. The report is still missing and is not replaced by it.)
 *
 * Nicholas's ruling on the behaviour (7 Aug 2026), built here and nowhere redesigned:
 *   "Keep both people's work. Stop only on a real clash." Two edits to DIFFERENT keys both
 *   land, silently. Two edits to the SAME key — the second save STOPS on that one key and the
 *   person is shown both versions to choose between. No attribution anywhere.
 *
 * THE MECHANISM: every key a client sends carries the NEW value and a short digest of the
 * value that key held in the snapshot the client loaded (the "base"). A key is applied only
 * when that base digest still matches what is CURRENTLY stored; otherwise it conflicts and is
 * left untouched, with the current value handed back so the caller can show it.
 *
 * THIS FILE IS PLAIN, DEPENDENCY-FREE ES MODULE CODE ON PURPOSE. netlify/actions/content.mjs
 * imports it directly. repo/assets/js/app.js's Mock CANNOT import it — it is not a module, and
 * ships as a single browser file — so the Mock carries a byte-for-byte MIRROR of digest(),
 * stableStringify() and mergeBucket() instead (see that file's own comment at the mirror). A
 * digest computed in one place and compared in the other only means anything if both sides run
 * the identical algorithm on the identical bytes — keep the two copies in sync, the same rule
 * this codebase already applies to THEME_PAIRS and the contrast-check functions.
 *
 * A digest here is NOT a security control — nobody is authenticated by it, and the field it
 * guards is never secret. It only has to change when the guarded value changes, so a short,
 * fast, synchronous, dependency-free hash is the right tool: no crypto import on this side, no
 * async Web Crypto call on the browser side (which would also need a secure context that a
 * single-file preview opened via file:// cannot always promise), and one algorithm that already
 * runs identically in Node and in every browser this site supports.
 */

import { isSafeKey } from "./safekey.mjs";

/* A stable, key-sorted JSON encoding, so two objects that hold the same data in a different
   key order (perfectly possible once JSON has round-tripped through fetch/JSON.parse) digest
   the same. Plain values go through JSON.stringify directly. */
export function stableStringify(value) {
  if (value === null || value === undefined) return "null";
  const t = typeof value;
  if (t === "number" || t === "boolean") return JSON.stringify(value);
  if (t === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (t === "object") {
    const keys = Object.keys(value).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
  }
  return JSON.stringify(String(value));
}

/* FNV-1a-derived, two independent 32-bit lanes for a 16-hex-char digest — collision odds that
   are irrelevant at the scale of "keys one page edits in one session" without pulling in a real
   hash implementation. Math.imul keeps the multiply exact in both runtimes; plain `*` on numbers
   this size would round differently between engines. */
export function digest(value) {
  const s = typeof value === "string" ? value : stableStringify(value);
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c; h1 = Math.imul(h1, 0x01000193);
    h2 = (h2 + c) | 0; h2 = Math.imul(h2 ^ (h2 >>> 15), 0x85ebca6b);
  }
  const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
  return hex(h1) + hex(h2);
}

/* An entry the new delta wire format sends: `{ value, base }`, where `base` is the digest of
   what the client last saw (or null, if the client believed the key did not exist yet) and
   `value` is the new value (or null, for an explicit delete). Anything else — a bare string, a
   bare style-map object, or a whole legacy `blocks` blob — is the OLD, pre-C5-1 shape: three
   callers outside this task's files still send it directly (ops/p2_smoke.mjs, whose round trip
   moved into ops/suite_matrix.mjs when it was retired on 20 October 2026 and still sends it,
   ops/_probe_assets.mjs, and any hand-built payload generally), so it is read as an
   unconditional write rather than refused. `value`/`base` are not realistic CSS property names
   or link/icon content on their own, so this test does not misread a legitimate style map. */
export function isChangeEntry(v) {
  return !!v && typeof v === "object" && !Array.isArray(v) &&
    Object.prototype.hasOwnProperty.call(v, "value") && Object.prototype.hasOwnProperty.call(v, "base");
}

/* THE MERGE ITSELF. `current` is a plain key->value map (whatever is CURRENTLY stored, read
 * fresh in the same request). `incoming` is a plain key->entry map, where an entry is either
 * the new `{value, base}` shape or a legacy bare value.
 *
 * Returns `{ merged, applied, conflicts }`:
 *   merged    — a NEW key->value map: `current` with every key `incoming` actually touches
 *               either updated or removed, and every other key exactly as it was. A key never
 *               mentioned in `incoming` is not read into this function's decision at all.
 *   applied   — the keys that were written (or deleted), in the order seen.
 *   conflicts — { key: currentValue } for every key whose base digest did not match what is
 *               currently stored — currentValue is null when the key does not currently exist.
 *               These keys are left exactly as `current` held them.
 *
 * A legacy bare-value entry always applies (there is no base to check), matching the save
 * behaviour these older callers were built against — this function only ever ADDS a freshness
 * check, it never removes the ability to write a key outright. */
export function mergeBucket(current, incoming) {
  const merged = Object.assign({}, current || {});
  const applied = [];
  const conflicts = {};
  for (const [key, entry] of Object.entries(incoming || {})) {
    /* SEC-001, 28 August 2026 — THE LAST DOOR, and it is deliberately silent.
       `adminSaveOverrides` refuses a prototype-shaped key up front and names it, which is where
       a person finds out. This is the same rule at the choke point every bucket passes through,
       for the caller that is added later and does not know to check: `merged` is built with
       `Object.assign`, so `merged["__proto__"] = entry` would go through the prototype setter
       rather than making a key. Skipped rather than thrown, because this function has no way to
       refuse a request and a throw here becomes "Something went wrong" at HTTP 200. */
    if (!isSafeKey(key)) continue;
    if (isChangeEntry(entry)) {
      const has = Object.prototype.hasOwnProperty.call(merged, key);
      const currentDigest = has ? digest(merged[key]) : null;
      const base = entry.base == null ? null : String(entry.base);
      if (base === currentDigest) {
        if (entry.value == null) delete merged[key]; else merged[key] = entry.value;
        applied.push(key);
      } else {
        conflicts[key] = has ? merged[key] : null;
      }
    } else {
      if (entry == null) delete merged[key]; else merged[key] = entry;
      applied.push(key);
    }
  }
  return { merged, applied, conflicts };
}

/* ================= C5-2 · THE NOTICE DOCUMENT'S OWN MERGE =================
 *
 * adminSaveNotice's fault (ops/sdd/P1-A4-report.yml demonstration (b), reproduced again on this
 * tree before this fix: 3/3 clean attempts) is the SAME shape mergeBucket() above closes for the
 * flat overrides bucket, but a notice is a STRUCTURED document — sections/terms are ARRAYS of
 * {id, tone, h, html} objects, not a flat key->value map — so the merge has to happen per LEAF
 * FIELD, inside each array entry, keyed by that entry's own STABLE `id`. Never by array position:
 * that is the same class of fault as the master prompt's Cause 5 (see P1-A4-report.yml's C1
 * entry), and C5-2-8 proves this file does not reintroduce it.
 *
 * WHY THERE IS NO DIGEST HERE, UNLIKE mergeBucket() ABOVE. mergeBucket()'s `base` is a DIGEST
 * because the server never gets to see the OVERRIDES client's original value — only a
 * fingerprint of it, compared against digest(current). A notice document's base is different: it
 * is a REVISION THE SERVER ALREADY HAS IN FULL — every revision is kept, forever (migration
 * 009_notice_versions, append-only) — named by the whole-document text_sha256 the pane already
 * tracks (LIVE_NOTICE.sha / NOTICE_EDIT.sha in app.js). netlify/actions/content.mjs retrieves the
 * ACTUAL base document via noticeVersionByHash() and hands the three real values in here, so this
 * function compares real values directly. Hashing them first would add a step and a collision
 * surface for no benefit — the brief's own "if C5-2 needs a digest, reuse those [FNV functions]"
 * turning out not to apply, because the base is fully retrievable here in a way it never is for
 * adminSaveOverrides. digest()/stableStringify() stay reserved for exactly the job they already
 * do, above; nothing below calls either.
 *
 * THE LEAF SET is exactly the brief's own list, and no more: a section's heading (`h`) and body
 * (`html`), a term's heading and body — sections and terms share one shape, so ENTRY_LEAVES and
 * mergeEntryArray() handle both — plus the document's OWN top-level fields, read GENERICALLY (the
 * union of every key on base/theirs/mine except `id`, `sections` and `terms`) so title/note/
 * updated/version/effective/reviewNote/termsTitle are covered without naming each one, and a
 * future top-level field is covered too. `id` is the key every entry is matched BY and is never
 * itself a leaf. `tone` is carried through from THEIRS unconditionally rather than merged: no
 * control anywhere writes it (the admin pane has no field for it), it is not in the brief's own
 * enumeration of leaf fields, and a "mergeable" field nothing can ever change is untested code
 * with no way to calibrate it honestly. */

function sameLeaf(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a === "object" || typeof b === "object") {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
  }
  return false;
}

/* One leaf field's three-way outcome, restated for real VALUES rather than a digest (see the
 * header above). Mirrors mergeBucket()'s own four-way split, in the same order, and the same
 * ruling (Nicholas, 7 Aug 2026, restated for this task by the orchestrator):
 *   MINE == BASE                    -> take THEIRS — the person did not touch it
 *   MINE != BASE, THEIRS == BASE    -> take MINE — only this pane changed it
 *   MINE != BASE, THEIRS != BASE,
 *     MINE == THEIRS                -> take it — both arrived at the same words, no clash
 *   otherwise                       -> a real clash; THEIRS is left in place and both are reported
 */
function mergeLeaf(baseVal, theirsVal, mineVal) {
  if (sameLeaf(mineVal, baseVal)) return { value: theirsVal, changed: false, conflict: false };
  if (sameLeaf(theirsVal, baseVal)) return { value: mineVal, changed: !sameLeaf(mineVal, theirsVal), conflict: false };
  if (sameLeaf(mineVal, theirsVal)) return { value: theirsVal, changed: false, conflict: false };
  return { value: theirsVal, changed: false, conflict: true };
}

function byId(list) {
  const m = new Map();
  (Array.isArray(list) ? list : []).forEach((entry) => {
    if (entry && typeof entry === "object" && entry.id != null) m.set(String(entry.id), entry);
  });
  return m;
}

/* Exported (LEGAL-B, 9 August 2026) so netlify/actions/content.mjs's B4/B5 CSV round trip
   enumerates leaves from this SAME list rather than hand-listing a second one — see
   noticeDocRows() below. Nothing about the merge itself changes: this is a visibility change
   only, the same treatment NOTICE_ARRAYS already had. */
export const ENTRY_LEAVES = ["h", "html"];

/* One array (sections, or terms), three-way-merged, keyed by `id`. THE ORDER of the merged array
 * is THEIRS's own order — reality as it stands now — plus any id MINE introduces that neither
 * THEIRS nor BASE has ever seen (a genuinely new entry from this save), appended at the end. An id
 * present in BASE and MINE but missing from THEIRS (removed by someone else, structurally — not
 * reachable through the admin pane today, which has no delete control) has nothing to merge INTO
 * and is dropped, the same way a deleted key never re-appears in mergeBucket(); THEIRS owns
 * structural questions this pane cannot itself express.
 * Every conflict and every genuine change is labelled with the SECTION'S OWN HEADING TEXT
 * (BASE's, the one both sides started from and so the one anchor that is never itself in dispute)
 * plus which part — "Heading" or "Words" — never the id and never a position (C5-2-5). */
function mergeEntryArray(baseList, theirsList, mineList) {
  const baseMap = byId(baseList), theirsMap = byId(theirsList), mineMap = byId(mineList);
  const order = [];
  (Array.isArray(theirsList) ? theirsList : []).forEach((e) => {
    const id = e && e.id != null ? String(e.id) : null;
    if (id && order.indexOf(id) === -1) order.push(id);
  });
  (Array.isArray(mineList) ? mineList : []).forEach((e) => {
    const id = e && e.id != null ? String(e.id) : null;
    if (id && !theirsMap.has(id) && !baseMap.has(id) && order.indexOf(id) === -1) order.push(id);
  });

  const merged = [];
  const applied = [];
  const conflicts = [];
  order.forEach((id) => {
    const b = baseMap.get(id), t = theirsMap.get(id), m = mineMap.get(id);
    if (!t && m) {
      /* A genuinely new entry only this pane knows about — nobody else has anything to clash
         with, so it is simply added, matching mergeBucket()'s own "not currently present + base
         null -> equal -> apply" case. */
      merged.push(Object.assign({}, m));
      applied.push({ scope: "", id, field: "*", label: (m.h || id) + " — new entry" });
      return;
    }
    if (!t) return;                                   // nothing THEIRS holds to merge into
    const out = Object.assign({}, t);
    const anchor = (b && b.h) || t.h || id;
    ENTRY_LEAVES.forEach((field) => {
      const sub = field === "h" ? "Heading" : "Words";
      const r = mergeLeaf(b ? b[field] : undefined, t[field], m ? m[field] : undefined);
      if (r.conflict) {
        conflicts.push({ id, field, label: anchor + " — " + sub, theirs: t[field], mine: m ? m[field] : undefined });
      } else {
        out[field] = r.value;
        if (r.changed) applied.push({ id, field, label: anchor + " — " + sub });
      }
    });
    merged.push(out);
  });
  return { merged, applied, conflicts };
}

/* THE DOCUMENT'S OWN ARRAYS, NAMED ONCE. W2B/LEGAL-A, 9 August 2026 — added `access` for the
 * Accessibility Statement, which His Ruling of 11 August 2026 gives its own titled part rather
 * than folding into `terms`. Exported so sanitize.mjs's sanitizeNoticeBody() reads the SAME list
 * rather than carrying a second, driftable copy — the two are the JSON's only consumers on the
 * server side that must ever agree on which top-level keys are entry arrays. The Mock in
 * repo/assets/js/app.js cannot import this (neither half can import the other) and mirrors the
 * literal array by hand in three places; see that file's own MOCK_TOP_LEVEL_SKIP and the two
 * ["sections","terms","access"] loops beside it. */
export const NOTICE_ARRAYS = ["sections", "terms", "access"];
/* Exported (LEGAL-B) for the same reason ENTRY_LEAVES is, above: B4's CSV export walks EXACTLY
   this set to decide which top-level keys are leaves, so a future top-level field is covered by
   both the merge and the spreadsheet the moment it is added to the document, with nothing to
   remember to update here. */
export const TOP_LEVEL_SKIP = new Set(["id", ...NOTICE_ARRAYS]);
export const TOP_FIELD_LABEL = {
  title: "Title", note: "Note", updated: "Last updated line", version: "Version number",
  effective: "Effective date", reviewNote: "Review note", termsTitle: "Terms of use heading",
};
export function titleCaseField(k) {
  const s = String(k || "");
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/([a-z])([A-Z])/g, "$1 $2");
}

/* THE WHOLE DOCUMENT. `base`/`theirs`/`mine` are plain objects, already JSON.parse'd by the
 * caller. Returns { merged, applied, conflicts }: `merged` is a NEW document object ready to be
 * re-stringified and handed to saveNotice(); `applied` and `conflicts` are flat lists spanning
 * the top-level fields and both arrays, each entry already carrying a human `label` (C5-2-5) —
 * the reply's own `applied`/`conflicts`, present even when empty, matching C5-1's wire format
 * (this file's own header, and ops/sdd/C5-1-report.yml's `wire_format` key). */
export function mergeNoticeDoc(base, theirs, mine) {
  const b = base && typeof base === "object" ? base : {};
  const t = theirs && typeof theirs === "object" ? theirs : {};
  const m = mine && typeof mine === "object" ? mine : {};
  const merged = Object.assign({}, t);
  const applied = [];
  const conflicts = [];

  const keys = new Set([...Object.keys(b), ...Object.keys(t), ...Object.keys(m)]);
  TOP_LEVEL_SKIP.forEach((k) => keys.delete(k));
  keys.forEach((key) => {
    /* SEC-001 — a top-level field name lifted off an UPLOADED document, which is a request
       body wearing a hat. `merged` is built with `Object.assign`, so `merged["__proto__"] = …`
       would go through the prototype setter. Super-only and never reported as exploitable;
       guarded because the key comes from outside and the write does not care who sent it. */
    if (!isSafeKey(key)) return;
    const label = TOP_FIELD_LABEL[key] || titleCaseField(key);
    const r = mergeLeaf(b[key], t[key], m[key]);
    if (r.conflict) {
      conflicts.push({ scope: "top", id: "", field: key, label, theirs: t[key], mine: m[key] });
    } else {
      merged[key] = r.value;
      if (r.changed) applied.push({ scope: "top", id: "", field: key, label });
    }
  });

  NOTICE_ARRAYS.forEach((key) => {
    const r = mergeEntryArray(b[key], t[key], m[key]);
    merged[key] = r.merged;
    r.applied.forEach((a) => applied.push(Object.assign({ scope: key }, a)));
    r.conflicts.forEach((c) => conflicts.push(Object.assign({ scope: key }, c)));
  });

  return { merged, applied, conflicts };
}

/* ================= LEGAL-B, 9 August 2026 · THE DOCUMENT, FLATTENED TO ROWS =================
 *
 * B4's spreadsheet and B5's upload both need "every leaf, addressed the one way the admin
 * editor already addresses one" — this is that, built from the SAME primitives mergeNoticeDoc()
 * itself walks (TOP_LEVEL_SKIP, TOP_FIELD_LABEL, titleCaseField, NOTICE_ARRAYS, ENTRY_LEAVES),
 * so a leaf the merge can reach is a leaf this can reach and the reverse — the two cannot
 * silently drift into "the export has a field the editor does not" or the other way round,
 * which is exactly the failure b4_do's own text warns against ("a leaf the exporter does not
 * know about is a leaf a bulk edit silently cannot reach").
 *
 * THE KEY IS scope + ":" + id + ":" + field — the exact wire key the admin editor already
 * composes (repo/assets/js/app.js's refreshNoticeFieldsFromDoc() / saveNoticeWording()), reused
 * rather than invented a second time. `scope` is "top" for a document-level field or one of
 * NOTICE_ARRAYS for an entry field; `id` is "" for a top-level field, matching mergeNoticeDoc()'s
 * own top-level conflict/applied shape above.
 *
 * `label` IS FOR A HUMAN AND IS IGNORED ON IMPORT (b4_do) — it exists so the spreadsheet reads
 * as a document rather than a database dump, and it is never read back: the key alone addresses
 * the leaf, so a director free-typing over the label column, or a spreadsheet program mangling
 * it, changes nothing about where a row lands. */
export function noticeDocRows(doc) {
  const d = doc && typeof doc === "object" ? doc : {};
  const rows = [];
  Object.keys(d).forEach((key) => {
    if (TOP_LEVEL_SKIP.has(key)) return;
    rows.push({
      scope: "top", id: "", field: key,
      label: TOP_FIELD_LABEL[key] || titleCaseField(key),
      text: d[key] == null ? "" : String(d[key]),
    });
  });
  NOTICE_ARRAYS.forEach((scope) => {
    (Array.isArray(d[scope]) ? d[scope] : []).forEach((entry) => {
      if (!entry || typeof entry !== "object" || entry.id == null) return;
      const id = String(entry.id);
      const anchor = entry.h || id;
      ENTRY_LEAVES.forEach((field) => {
        const sub = field === "h" ? "Heading" : "Words";
        rows.push({
          scope, id, field,
          label: anchor + " — " + sub,
          text: entry[field] == null ? "" : String(entry[field]),
        });
      });
    });
  });
  return rows;
}

/* The same rows, as the set of addresses alone. B5 uses this twice: to refuse an uploaded row
   whose scope:id:field matches nothing in the document being imported INTO, and to name any
   leaf the file does NOT mention — a truncated upload that happens to change nothing still
   "counts" right, and only knowing the full, real address set catches that a leaf went unnamed
   at all. */
export function noticeLeafKeys(doc) {
  return new Set(noticeDocRows(doc).map((r) => r.scope + ":" + r.id + ":" + r.field));
}

/* ================= DATA-002 · THE FILE WINS, AND THE EDITOR WRITES ONLY DIFFERENCES =======
 *
 * Nicholas's ruling, 3 September 2026: "the FILE wins; the editor writes only differences."
 *
 * THE FAULT IT CLOSES. `adminSaveContacts`, `adminSaveLinks` and `adminSaveWorkshops` each
 * stored the WHOLE list — kvSet("contacts_list", …), kvSet("linkRegistry", …) — and the client
 * then REPLACED the shipped file with that copy. So the moment any director pressed Save, the
 * shipped file stopped reaching the live site: a row added to repo/modules/contacts.json by a
 * commit was invisible for ever, because the database held a list that predated it and the
 * client preferred it. That is how the SPILL contacts went missing between 24 and 28 August.
 * The database held no wholesale copy on 31 August, but the Links pencil has been writing one
 * again since the clean-up, so the trap was armed rather than sprung.
 *
 * THE SHAPE, and it is mergeEntryArray()'s above, restated for a flat list of rows:
 * EVERYTHING IS KEYED BY THE ROW'S OWN `id`, NEVER BY POSITION. That is the same rule and the
 * same reason — position is not identity, and a merge that believes it is is the C1 fault this
 * file already carries a note about. What is stored is an OVERRIDE MAP:
 *
 *     { v: 2, rows: { "<id>": { field: value, … } }, added: [ {…row…} ], hidden: { "<id>": 1 },
 *       order: [ "<id>", … ] }
 *
 *   rows    — per shipped row, ONLY the fields that differ from the file. A field the save did
 *             not carry at all is not written, so the file keeps it.
 *   added   — rows whose id is in no shipped file: stored whole, because there is no file row
 *             behind them to be a difference FROM. They follow the shipped rows, in the order
 *             they were saved.
 *   hidden  — ids that must not show. A shipped row can be HIDDEN AND NEVER DELETED: an id the
 *             save left out joins this set rather than disappearing, so a director removing a
 *             shipped row can always be undone by removing one key. An ADDED row left out of a
 *             save is genuinely gone — it only ever existed here.
 *   order   — THE ROW ORDER, 4 September 2026, and the shared contract's rule 4: every editable
 *             list keeps order, and if the shape is a map then order is a field in it. Both the
 *             Contacts pane and the Links pane ship Move Up and Move Down; nothing stored what
 *             they did, so the arrangement snapped back to the file's under the words "Changes
 *             Saved" (finding 7). Present ONLY when the saved sequence differs from the one the
 *             merge would emit anyway — a save that moved nothing stores nothing, which is what
 *             keeps this a map of differences. An id the file GAINS after an order was stored is
 *             not in it, and it lands where the FILE puts it, read relative to the rows the
 *             director ranked: at the front if the file ships it before all of them, at the back
 *             if after all of them, and otherwise behind the ranked row it was shipped behind —
 *             see mergeList() below, which carries why each edge is on its own side.
 *
 * `null` (no stored map at all) means nobody has edited the list and the file is the answer
 * whole — the property this site is built on, that a database which has never been written to
 * is indistinguishable from one that has.
 *
 * NO DIGEST HERE, unlike mergeBucket() above, and for mergeNoticeDoc()'s reason: there is no
 * absent base to fingerprint. Both sides hold the shipped file — the client fetches it, the
 * server has it derived into the bundle (netlify/lib/builtin-lists.mjs) — so a real value can
 * be compared with a real value.
 *
 * THE MOCK IN repo/assets/js/app.js CANNOT IMPORT THIS and carries a mirror of all three —
 * listDiff, listMigrate and mergeList — beside its mirror of digest()/stableStringify()/
 * mergeBucket(). Change one, change both.
 */

/* One row's id, as a string, or "" for a row that has none — a row with no id cannot be
   merged by id and is dropped rather than guessed at. */
const rowId = (row) => (row && row.id != null ? String(row.id) : "");

/* Value equality for one field. Plain JSON, because every field on these three lists is a
   string, a boolean or an array of strings. */
const sameField = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

/* THE WHOLE EFFECTIVE LIST an editor last saved, turned back into differences.
 *
 * `shipped` is the file's rows; `list` is what the editor sent, which is the merged list it
 * was showing. Returns the override map above. `hidden` is read off each row's own `hidden`
 * flag (links and workshops carry one and their editors set it) AND from absence: a shipped id
 * the save did not mention is hidden, which is the Hide-never-delete rule.
 *
 * THAT LAST INFERENCE IS THE DIFFERENCE BETWEEN THIS AND listMigrate() BELOW, and it is the
 * only difference. It is right here because a SAVE states a complete intent: the editor was
 * showing every row, so a row it did not send back is a row somebody removed. */
export function listDiff(shipped, list) {
  return diffRows(shipped, list, true);
}

/* THE SAME CONVERSION FOR A ONE-WAY MIGRATION, WHICH MAY NEVER INFER A DELETION FROM AN ABSENCE.
 *
 * `rows` here is not a save. It is an OLD WHOLESALE COPY of one of these lists — a whole list
 * stored before 3 September 2026 — and it states nothing about the rows it does not carry: it
 * simply predates them. Read through listDiff, a copy two rows short of today's file said
 * "hide those two", so on the first read after a deploy every shipped row added since the last
 * pencil Save disappeared from every member's page, permanently and silently. That is the
 * disappearance DATA-002 exists to end, reappearing at the moment of the fix.
 *
 * So this converts only what the copy POSITIVELY STATES — a row it carries that differs from
 * the file becomes a field override, a row it carries that the file does not becomes an added
 * row, a row it marks `hidden` stays hidden — and a shipped row it does not mention is LEFT
 * ALONE. Found 4 September 2026, reviewing the previous day's own fix.
 *
 * THE PRICE, STATED. A removal a director made through the pre-3-September editor was recorded
 * only by absence, and this migration does not carry it forward: that row comes back on the
 * first read, and the director hides it again with two presses. The other direction is a row
 * that vanishes with nothing said and no way to notice — which is not recoverable at all. A
 * later, explicit Hide (adminSetLinkHidden, or a Remove through a pane) still hides, because
 * that is a person stating an intent rather than a file being old. */
export function listMigrate(shipped, rows) {
  return diffRows(shipped, rows, false);
}

function diffRows(shipped, list, hideWhatIsAbsent) {
  const base = new Map((Array.isArray(shipped) ? shipped : []).map((r) => [rowId(r), r]).filter(([k]) => k));
  const rows = {}, added = [], hidden = {};
  const seen = new Set();
  /* The ids in the order the save carried them, which is the order the director arranged. */
  const seq = [];
  for (const row of Array.isArray(list) ? list : []) {
    const id = rowId(row);
    if (!id || !isSafeKey(id) || seen.has(id)) continue;
    seen.add(id);
    seq.push(id);
    const one = Object.assign({}, row);
    if (one.hidden) hidden[id] = true;
    delete one.hidden;
    const was = base.get(id);
    if (!was) { added.push(one); continue; }
    const diff = {};
    for (const k of Object.keys(one)) {
      if (k === "id") continue;
      /* A field the save did not carry is left to the file — that is what "the file wins"
         means at field level, and it is why this walks the SAVED row's keys and not the
         union of both. */
      if (one[k] === undefined) continue;
      /* AND A FIELD THE FILE DOES NOT CARRY, SAVED EMPTY, IS NOT A DIFFERENCE. All three save
         actions normalise every row to their own full shape — adminSaveContacts writes url,
         urlLabel, label and note whether or not the row ever had them — so without this line
         a save of an untouched list would store four empty strings for every shipped row and
         "only differences" would be a whole copy in disguise. Measured, not assumed: it was
         ten of twelve contacts before this line existed. Clearing a field the file DOES carry
         is still a difference, and is still stored, because `was[k]` is then defined. */
      if (was[k] === undefined && (one[k] === "" || (Array.isArray(one[k]) && !one[k].length))) continue;
      if (!sameField(was[k], one[k])) diff[k] = one[k];
    }
    if (Object.keys(diff).length) rows[id] = diff;
  }
  if (hideWhatIsAbsent) for (const id of base.keys()) if (!seen.has(id)) hidden[id] = true;
  const out = { v: 2, rows, added, hidden };
  /* ORDER, ONLY WHEN IT IS A DIFFERENCE. What mergeList() emits with no `order` is the shipped
     rows in the file's order followed by the added rows in theirs; narrowed to the ids this
     save actually carried, that is the sequence to beat. Equal means the director moved
     nothing, and nothing is stored — a save that changed nothing must leave a store that is
     indistinguishable from one nobody has written to. */
  const natural = [];
  for (const id of base.keys()) if (seen.has(id)) natural.push(id);
  for (const row of added) { const id = rowId(row); if (id) natural.push(id); }
  if (natural.length !== seq.length || natural.some((id, i) => id !== seq[i])) out.order = seq;
  return out;
}

/* THE FILE, PLUS WHAT WAS SAVED ABOUT IT. Every shipped row shows, in the file's own order,
   with an override's fields written over it; added rows follow. A hidden row is returned
   CARRYING `hidden: true` rather than dropped, because two of the three editors have a
   Show button and need to see it — the caller decides whether its own surface draws it. */
export function mergeList(shipped, ov) {
  const map = (ov && ov.rows) || {};
  const hide = (ov && ov.hidden) || {};
  /* Every row this list has, by id, and the order it would be in if nobody had arranged it. */
  const byId = new Map();
  const natural = [];
  for (const row of Array.isArray(shipped) ? shipped : []) {
    const id = rowId(row);
    if (!id || byId.has(id)) continue;
    byId.set(id, Object.assign({}, row, Object.prototype.hasOwnProperty.call(map, id) ? map[id] : {}));
    natural.push(id);
  }
  for (const row of (ov && Array.isArray(ov.added) ? ov.added : [])) {
    const id = rowId(row);
    if (!id || byId.has(id)) continue;
    byId.set(id, Object.assign({}, row));
    natural.push(id);
  }
  /* THE STORED ARRANGEMENT, AND EVERY ROW IT DOES NOT NAME AT THE PLACE THE FILE PUT IT.
   *
   * AN ID THE ARRANGEMENT NAMES THAT NO LONGER EXISTS is skipped rather than drawn as a hole:
   * there is nothing to place, and an order that declined to apply because one of its names had
   * gone would throw away a whole reorder over one row a commit deleted.
   *
   * A ROW THE ARRANGEMENT DOES NOT NAME — a deploy ADDED it to the file after the director last
   * saved, or, under listDiff(), it is a shipped row the save left out that the
   * Hide-never-delete rule kept. IT MUST STILL APPEAR: dropping it is the "added rows
   * disappear" defect of 24-28 August arriving through a different door and past every gate
   * that watches the first one. THE PLACEMENT IS THE FILE'S OWN, READ RELATIVE TO THE ROWS THE
   * DIRECTOR ACTUALLY RANKED, and it has three cases because the natural order has three places
   * a row can be:
   *   · BEFORE every ranked row in the file — it goes to the FRONT of the whole list;
   *   · AFTER every ranked row in the file — it goes to the BACK;
   *   · BETWEEN two of them — it follows the ranked row it was shipped behind, wherever that
   *     row has been moved to.
   * The two edges are what make this worth writing down, because a single rule gets one of them
   * wrong. Anchoring EVERY unnamed row to its predecessor (no edge cases) puts a row appended to
   * the end of the file directly behind the file's old last row — so a director who had moved
   * that last row to the top would find tomorrow's new link sitting second, at the top of the
   * page, which is not where anybody put it. Appending EVERY unnamed row to the end — the rule
   * this merge used until 4 September 2026 — buries a link added at the TOP of
   * repo/modules/link-registry.json, the one everybody needs, at the bottom of 75 rows on the
   * one site whose director had ever pressed Move Up. Keeping each edge on its own side is the
   * rule that is wrong in neither direction, and it is symmetric.
   *
   * BOTH AT ONCE, WHICH IS ALSO WHAT A PARTIAL ORDER IS: the rules are independent and compose.
   * Every row comes out EXACTLY ONCE whatever the stored order says — `want` is filtered to ids
   * that are present, and everything not in `want` is bucketed exactly once. That rests on one
   * precondition, named rather than guarded: the ids in `natural` are unique, which the `byId`
   * map above makes them.
   *
   * An absent, empty or wholly unrecognisable order leaves the natural order untouched, which is
   * what every map already in the live database has and must keep having. */
  const named = new Set(), want = [];
  for (const id of (ov && Array.isArray(ov.order) ? ov.order : [])) {
    const k = String(id);
    if (!k || named.has(k) || !byId.has(k)) continue;
    named.add(k);
    want.push(k);
  }
  const seq = [];
  if (!want.length) for (const id of natural) seq.push(id);
  else {
    /* One walk of the natural order splits it into a leading run (nothing ranked before it), a
       run behind each ranked row, and a trailing run (nothing ranked after it) — which is the
       last anchor's own bucket, taken back off it. `anchor` cannot still be null here: `want` is
       non-empty and every id in it was found in `byId`, so it is in `natural`. */
    const lead = [], behind = new Map();
    let anchor = null;
    for (const id of natural) {
      if (named.has(id)) { anchor = id; continue; }
      if (anchor === null) lead.push(id);
      else { if (!behind.has(anchor)) behind.set(anchor, []); behind.get(anchor).push(id); }
    }
    const trailing = behind.get(anchor) || [];
    behind.delete(anchor);
    for (const id of lead) seq.push(id);
    for (const id of want) {
      seq.push(id);
      for (const after of behind.get(id) || []) seq.push(after);
    }
    for (const id of trailing) seq.push(id);
  }
  return seq.map((id) => {
    const one = byId.get(id);
    if (hide[id]) one.hidden = true; else delete one.hidden;
    return one;
  });
}

/* ================= EDIT-1 · A SECOND DIRECTOR'S SAVE DOES NOT ERASE THE FIRST'S ===========
 *
 * THE FAULT THIS CLOSES, reproduced 16 September 2026 by running the functions above over a
 * fixture (_run/audit-20260916/wsedit/prove_listrevert.mjs):
 *
 *     shipped list   : l1="Style guide"  l2="Policy"  l3="Drive"
 *     after A's save : l2="Constitution and Bylaws"        stored rows {"l2":{...}}
 *     after B's save : l2="Policy"  l3="Shared Drive"      stored rows {"l3":{...}}
 *
 * saveListOverrides() derived the whole override map from the SHIPPED file and the list THIS
 * client sent, and wrote it over the stored map without ever reading it. Two directors editing
 * DIFFERENT rows of the same list, and the second save silently reverted the first — the exact
 * shape mergeBucket() above closes for the flat overrides bucket, left standing on the three
 * lists because they store a structured map rather than a flat one. B was not warned, `dropped`
 * was empty, and listFloor() cannot see it: l2 is PRESENT in B's list, so it is not an orphan.
 *
 * THERE IS NO SECOND MERGE HERE, and that is the point. An override map is four id-keyed parts
 * and one arrangement, so it FLATTENS into exactly the plain key->value map mergeBucket()
 * already takes, is merged by that one function under Nicholas's 7 August ruling ("keep both
 * people's work, stop only on a real clash"), and is unflattened back. digest(), the base test,
 * the conflict report and the SEC-001 key guard are all the ones above, unchanged.
 *
 * THE FOUR KEY SPACES, namespaced so a row id can never be read as an arrangement:
 *     r:<id>   one shipped row's field differences        a:<id>   a row no file ships
 *     h:<id>   one row's hidden flag                      #order   the arrangement
 *
 * WHAT THE CLIENT SENDS. Beside the list, the OVERRIDE MAP IT LOADED — `base` — which every
 * pane already holds (LIST_OV in repo/assets/js/app.js) and which is small: differences only.
 * A key whose value in `base` equals its value in the save is a key this client did not touch,
 * and it is never sent, so the stored value simply stays. A key that differs is sent with the
 * digest of what the client last saw, and applies only if the store still holds that. A row
 * the client REVERTED to shipped — present in `base`, absent from its diff — is a change like
 * any other, carried as `value: null`, which is mergeBucket()'s own delete.
 *
 * A CHANGE THAT AGREES WITH WHAT IS STORED IS NOT A CLASH, and it is dropped before the merge
 * rather than reported. That is mergeLeaf()'s own third case above ("both arrived at the same
 * words"), which mergeBucket() cannot make on its own because it holds a digest of the base and
 * not the base itself. Without it, two directors pressing Remove on the same row would meet a
 * conflict over a row that is already gone.
 *
 * THE MOCK IN repo/assets/js/app.js CANNOT IMPORT THIS and carries a mirror — listOvFlatten,
 * listOvUnflatten and listOvMergeMaps — beside its mirror of mergeBucket()/listDiff()/
 * mergeList(). Change one, change both; ops/p24_listrevert.mjs runs the two side by side. */

const LIST_OV_ORDER = "#order";

/* The override map, as one flat key->value map. `v` is not carried: it is the map's shape
   version, not a difference anybody edits, and unflatten writes the current one back. */
export function listOvFlatten(ov) {
  const out = {};
  const o = ov && typeof ov === "object" ? ov : {};
  for (const [id, diff] of Object.entries((o.rows && typeof o.rows === "object") ? o.rows : {})) {
    if (isSafeKey(id)) out["r:" + id] = diff;
  }
  for (const [id, on] of Object.entries((o.hidden && typeof o.hidden === "object") ? o.hidden : {})) {
    if (on && isSafeKey(id)) out["h:" + id] = true;
  }
  for (const row of Array.isArray(o.added) ? o.added : []) {
    const id = rowId(row);
    if (id && isSafeKey(id) && !Object.prototype.hasOwnProperty.call(out, "a:" + id)) out["a:" + id] = row;
  }
  if (Array.isArray(o.order) && o.order.length) out[LIST_OV_ORDER] = o.order;
  return out;
}

/* And back. `added` keeps the order the flat keys were built in, which is insertion order for
   a string key that is not an array index — the same order listDiff() stored them in. */
export function listOvUnflatten(flat) {
  const f = flat && typeof flat === "object" ? flat : {};
  const rows = {}, hidden = {}, added = [];
  let order = null;
  for (const key of Object.keys(f)) {
    if (key === LIST_OV_ORDER) { if (Array.isArray(f[key]) && f[key].length) order = f[key]; continue; }
    const id = key.slice(2);
    if (!id || !isSafeKey(id)) continue;
    if (key.startsWith("r:")) rows[id] = f[key];
    else if (key.startsWith("h:")) { if (f[key]) hidden[id] = true; }
    else if (key.startsWith("a:")) added.push(f[key]);
  }
  const out = { v: 2, rows, added, hidden };
  if (order) out.order = order;
  return out;
}

/* The row id a flat key belongs to, or "" for the arrangement — what a conflict is reported by. */
export function listOvKeyId(key) {
  return String(key || "") === LIST_OV_ORDER ? "" : String(key || "").slice(2);
}

const sameOvValue = (a, b) => stableStringify(a === undefined ? null : a) === stableStringify(b === undefined ? null : b);

/* THE MERGE. `stored` is what the database holds right now, `base` is the map the saving client
 * loaded, `mine` is listDiff()'s map for the list it just sent. Returns the map to store, the
 * flat keys that applied, and `conflicts` — { flatKey: currentValue } straight out of
 * mergeBucket(), which the caller turns into row ids and names. */
export function mergeListOv(stored, base, mine) {
  const flatStored = listOvFlatten(stored);
  const flatBase = listOvFlatten(base);
  const flatMine = listOvFlatten(mine);
  const incoming = {};
  for (const key of new Set([...Object.keys(flatBase), ...Object.keys(flatMine)])) {
    const had = Object.prototype.hasOwnProperty.call(flatBase, key);
    const has = Object.prototype.hasOwnProperty.call(flatMine, key);
    const mineValue = has ? flatMine[key] : null;
    if (had === has && sameOvValue(had ? flatBase[key] : null, mineValue)) continue;  // untouched
    const storedValue = Object.prototype.hasOwnProperty.call(flatStored, key) ? flatStored[key] : null;
    if (sameOvValue(mineValue, storedValue)) continue;                                // already so
    incoming[key] = { value: mineValue, base: had ? digest(flatBase[key]) : null };
  }
  const r = mergeBucket(flatStored, incoming);
  return { ov: listOvUnflatten(r.merged), applied: r.applied, conflicts: r.conflicts };
}

/* THE FALLBACK FOR A CLIENT THAT SENDS NO BASE AT ALL — a tab holding a cached app.js from
 * before this change, and the hand-built payloads in ops/. It cannot be merged against a base
 * it did not send, so the choice is between the OLD behaviour (its stale map replaces the
 * store, and a colleague's row is erased) and this one: every key it carries is written over
 * the stored map, and no key is REMOVED. The failure mode becomes "an old client cannot take a
 * row off the site", which shows up as a row that comes back and can be pressed again, rather
 * than "an old client erases a colleague's row", which shows up as nothing at all. The caller
 * says so in the reply. */
export function mergeListOvNoBase(stored, mine) {
  return listOvUnflatten(Object.assign({}, listOvFlatten(stored), listOvFlatten(mine)));
}
