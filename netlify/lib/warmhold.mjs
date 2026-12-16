/* warmhold.mjs — THE WARM HOLD FOR SHARED READS (8 December 2026).
 *
 * WHAT THIS IS. The shared content a signed-in page load reads — the link registry, the
 * Who-to-Ask list, the workshops list, the resource library, the edited quick checks, the
 * saved page wording and its pictures, which training pages are offered, whether members
 * are shown goals, where the safety exit goes, Coming Up's settings — sits in one note in
 * the published store (Netlify Blobs), beside the database rather than inside it. A read
 * that finds the note younger than an hour answers from it and never wakes the database.
 * His words for the rule, 8 December 2026: if one person has used the site within the
 * hour, the next person's visit should not call the database again. The public site's
 * draw-state (netlify/lib/draw-state.mjs there) is the same shape, shipped the same day
 * for the same reason; the two codebases share no code, so this is Connect's half, written
 * to Connect's own patterns — netlify/lib/quiet.mjs here is the elder sibling, and this
 * module keeps its habits: a note is an optimisation, never the fact.
 *
 * WHY THE DATABASE WAS AWAKE AT ALL. Boot and the reads it composes are member traffic,
 * and member traffic is what a site is for — nobody is proposing the reads stop. But each
 * one woke the database, and a database that is woken inside every five-minute window
 * never sleeps, which is where the money went (the credit inventory of 8 December 2026:
 * database compute was 81% of the period's credits, and none of the three sites' databases
 * had slept in a month). Holding the shared reads for an hour does not make any single
 * visit cheaper in statements a member would notice; it makes the gaps between visits
 * long enough for the database to sleep through them.
 *
 * WHAT IS HELD, AND WHAT IS DELIBERATELY NOT.
 *   Held: the rows named in SHARED_KEYS below, and every `ovimg:` row (the saved wording's
 *   pictures, which the overrides read assembles by prefix).
 *   Not held, each for a stated reason:
 *   · `me` — a person's own profile, progress and notes. Personal, and per-person; a note
 *     shared by everybody is the wrong place for it by construction.
 *   · `directory` — its answer is filtered per reader (content.mjs's privateFor), and
 *     boot's own header records the standing refusal to stamp it: it derives from the
 *     people table and the photo keys, neither of which carries a stamp. It stays a live
 *     read, two statements, exactly as before.
 *   · `fieldRegistry` — computed from the code's own FIELDS, no database read to save.
 *   · the announcement and shoutout rows (`ann:`…) — a per-row feed with its own
 *     freshness contract, not one of the shared datasets this note exists for.
 *   A key not in the list is never held, and spoilShared() below is a no-op for it, so a
 *   writer of an unheld key cannot empty the note by accident.
 *
 * THE INVALIDATION RULE, AND WHERE IT IS ENFORCED. Every save empties the note at once,
 * so the next read refreshes it and no reader ever sees a stale answer after a change
 * made in the site. The emptying hangs off the write helpers rather than off each save
 * action, so a writer cannot forget it: kvSet and kvDel (netlify/lib/store.mjs) empty it
 * for a held key; kvChange (netlify/actions/content.mjs) empties it after a write lands;
 * the two writers that bypass those helpers — the resources library's versioned save and
 * the safety exit's conditional upsert — empty it by name; and a restore, which can
 * rewrite or delete any row, empties it unconditionally. Emptying never throws: a save
 * that succeeded is not failed by the note that follows it.
 *
 * WHAT THE HOUR BOUNDS. Only a change made outside the site — a hand-run statement, a
 * restore in another process — can sit unseen, and for at most the hour. That is the
 * trade the ruling accepted, and it is the same one the quiet notes already make.
 *
 * THE FALLBACKS, IN ORDER. A note younger than the hour answers. An older note is
 * refreshed from the database and rewritten; if the refresh fails, the stale note
 * answers rather than an error — a shared read that is an hour and a minute old is a
 * better answer than no page. With no note at all, or no store to hold one, every caller
 * reads live exactly as it did before this module existed: sharedState() returns null
 * and the call sites take their old path. A laptop run (BSI_LOCAL_DB) never touches the
 * real store unless a suite hands it one through useWarmHold(), for quiet.mjs's reason:
 * a note written by a laptop run must never be one the live site would trust.
 *
 * THE SHAPE OF THE NOTE. { at, rows, ovimg } — `at` is the refresh time on this module's
 * clock; rows[key] is { v, at } for every held row the refresh found, v the value (null
 * for a row holding JSON null) and at the row's own updated_at as an ISO string, "" when
 * the row carries none — boot's stamps are read from here, so a stamp and the dataset it
 * stamps can never come from different moments. A held key with NO entry in rows has no
 * row in the database; that is a different fact from a row whose value is null, and
 * sharedRow/sharedStamp keep the two apart. ovimg maps a picture's suffix (its key past
 * the `ovimg:` prefix) to its value, which is the shape readOverrides assembles.
 *
 * WHAT THIS IS NOT. Nothing here changes a reply: boot's fields, the stamp meanings and
 * every composed action's answer are byte-for-byte what the live reads produced, and the
 * per-reader work — the quick checks' answer strip, the goals answer for this reader —
 * is still done by the handlers, after the read, on whichever copy they were handed.
 * The Mock needs no twin: it has no database to keep asleep.
 */

import { getStore } from "@netlify/blobs";
import { sql } from "./db.mjs";

const STORE = "connect-warm";
const NOTE = "shared-state";
export const WARM_HOLD_MS = 60 * 60000;
const LOCAL = process.env.BSI_LOCAL_DB === "1";

/* The held rows, named rather than pattern-matched so the list is the decision, readable
   in one place: the three lists' override maps and the wholesale copies they fall back to
   (listOverrides in netlify/actions/content.mjs reads new-then-old, so both shapes are
   held), then the single-row datasets. The `ovimg:` pictures ride by prefix, below. */
export const SHARED_KEYS = Object.freeze([
  "links_ov", "linkRegistry",
  "contacts_ov", "contacts_list",
  "workshops_ov", "workshops",
  "resources",
  "quizov",
  "overrides",
  "module_visibility",
  "goals_settings",
  "safety_exit_settings",
  "homeEvents",
]);
const COVERED = new Set(SHARED_KEYS);
export const sharedKeyCovered = (key) => COVERED.has(key) || String(key).startsWith("ovimg:");

/* The seam, quiet.mjs's shape: { store, now }. A suite hands in an in-memory store and its
   own clock; production passes nothing and gets Blobs and the wall clock. Passing null
   puts the production behaviour back. */
let seam = null;
export function useWarmHold(s) { seam = s || null; }
const now = () => (seam && seam.now ? seam.now() : Date.now());

function store() {
  if (seam) return seam.store || null;
  if (LOCAL) return null;
  try { return getStore({ name: STORE, consistency: "strong" }); } catch { return null; }
}

const warn = (what, e) => console.warn(`warmhold: the ${what} note failed and was ignored:`, (e && e.message) || e);

/* The refresh: two statements, however many rows are held. The stamps ride along in the
   same pass — SELECT key, value, updated_at is the one read boot's stamp statement and
   the datasets' reads used to make separately. */
async function readRows() {
  const rows = await sql`SELECT key, value, updated_at FROM kv WHERE key = ANY(${SHARED_KEYS})`;
  const imgs = await sql`SELECT key, value FROM kv WHERE key LIKE ${"ovimg:%"} ORDER BY key ASC`;
  const held = {};
  for (const r of rows) {
    held[r.key] = { v: r.value === undefined ? null : r.value, at: r.updated_at ? new Date(r.updated_at).toISOString() : "" };
  }
  const ovimg = {};
  for (const r of imgs) ovimg[String(r.key).slice(6)] = r.value;
  return { at: now(), rows: held, ovimg };
}

/* The note, refreshed when it is older than the hour. Null when there is no note and none
   could be made — the callers then read live, as they always have. */
export async function sharedState() {
  const s = store();
  if (!s) return null;
  let note = null;
  try { note = await s.get(NOTE, { type: "json" }); } catch (e) { warn("read", e); return null; }
  if (note && typeof note.at === "number" && now() - note.at < WARM_HOLD_MS) return note;
  try {
    const fresh = await readRows();
    try { await s.setJSON(NOTE, fresh); } catch (e) { warn("write", e); }
    return fresh;
  } catch (e) {
    /* A stale note beats an empty page; no note at all falls back to the live reads. */
    if (note && note.rows) return note;
    warn("refresh", e);
    return null;
  }
}

/* One held row's value: the value, or null — for a row holding JSON null and for no row
   at all, which is exactly what kvGet's callers already treat as the same answer. */
export function sharedRow(shared, key) {
  if (!shared || !shared.rows) return null;
  const e = shared.rows[key];
  return e ? e.v : null;
}

/* One held row's stamp, for boot: the ISO string, "" for a row with no stamp of its own,
   and undefined when there is no such row — boot's `null`, "no such row yet", which is a
   different answer from a stamp and stays one here. */
export function sharedStamp(shared, key) {
  if (!shared || !shared.rows) return undefined;
  const e = shared.rows[key];
  return e ? e.at : undefined;
}

/* The saved wording's pictures, as readOverrides assembles them: suffix -> value. */
export function sharedImages(shared) {
  return (shared && shared.ovimg) || {};
}

/* Empty the note. Unconditional, and it never throws: this is called from inside saves,
   and a save that landed is not failed by the note that follows it. A note emptied in
   error costs one refresh; a note left stale costs a wrong page. */
export async function emptyShared() {
  const s = store();
  if (!s) return;
  try { await s.delete(NOTE); } catch (e) { warn("empty", e); }
}

/* Empty the note when a write touched a held key; a no-op for any other key, so the
   write helpers in store.mjs can call it for every write without keeping the list. */
export async function spoilShared(key) {
  if (sharedKeyCovered(key)) await emptyShared();
}
