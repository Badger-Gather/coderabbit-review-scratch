/* evstore.mjs — ONE ROW PER EVENT.
 *
 * B1, 11 August 2026. What this replaces, and the reproduction that forced it:
 *
 *   readEvents()  was  kvGet("events", [])
 *   writeEvents() was  kvSet("events", list)
 *   kvSet is  INSERT … ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value  — unconditional.
 *
 * SIX ACTIONS did a read-modify-write of the WHOLE dataset against that one row, with no base
 * digest, no updated_at check and no transaction spanning the read and the write. Two directors
 * pressing Save in the same minute, on two DIFFERENT events, is not an exotic case — it is a
 * Tuesday — and it silently erased one of them. Driven against the running router before this
 * file existed (/tmp/repro_b1.mjs, both requests in flight together, which is what "in the same
 * minute" means when there are two function instances):
 *
 *     ann saved Craft Night: ok
 *     bob saved Study Hall:  ok
 *     Craft Night location now: "Union"                 ← Ann's edit, gone, with no refusal
 *     Study Hall  location now: "College Library 2250"
 *
 *   and the same shape for a create: Ann added "Bracelet Making", Bob saved an unrelated edit
 *   from a list loaded a moment earlier, and the new event was gone. Both requests answered ok.
 *
 * netlify/lib/merge.mjs was built for exactly this fault in adminSaveOverrides and was not
 * imported by events at all.
 *
 * THE FIX IS THE STORAGE, NOT A LOCK. One row per event means two people editing two events
 * touch two rows and cannot collide at all — no retry, no refusal, no "somebody else is
 * editing" screen for a case that is not a conflict. What is left is the case that IS one: two
 * people editing the SAME event. That gets merge.mjs's digest, opt-in per save, so the second
 * writer is told rather than overwritten (see eventRev / adminSaveEvent).
 *
 * WHAT STILL WRITES THE WHOLE LIST AT ONCE, and why that is right: an import and a rollback
 * both mean "the list is now exactly this", including the rows the file leaves out. Those go
 * through replaceAllEvents() below, which is ONE SQL STATEMENT — upsert every row, delete
 * anything not in it — so it is atomic in the database rather than atomic by hope.
 *
 * THE ROW ORDER IS PART OF THE CONTRACT. The CSV round trip compares files, so a stable order
 * is what makes "download, change one cell, upload" report one change instead of a reshuffle.
 * `ord` carries it: a whole-list write sets it from the file's own order, a single save leaves
 * an existing event where it was and puts a new one at the end.
 */

import { sql } from "./db.mjs";
import { digest } from "./merge.mjs";

/* ONE SPELLING PER FIELD, and a row written under the old one is carried across rather than
   orphaned. Lived in netlify/actions/events.mjs until the storage moved here, which is where it
   belongs: it is what a read of a stored record does.
   `imagealt` is what this store has always held and what the CSV column is called; the browser
   half stored `imageAlt` and the card reads it, so every photograph on the live site rendered
   alt="" while the folded preview rendered correctly — which is why no local check ever saw it.
   Same split on the full-mark pair. Read both spellings, write one. */
const ONE_SPELLING = [["imageAlt", "imagealt"], ["fullBy", "fullby"], ["fullAt", "fullat"]];
export function oneSpelling(e) {
  if (!e || typeof e !== "object") return e;
  const o = { ...e };
  for (const [was, is] of ONE_SPELLING) {
    if (!(was in o)) continue;
    if (o[is] == null || o[is] === "") o[is] = o[was];
    delete o[was];
  }
  return o;
}

/* WHAT A CLIENT COMPARES AGAINST TO KNOW ITS COPY IS STILL CURRENT.
   merge.mjs's digest, over the stored record and nothing derived — same algorithm the
   overrides merge uses, and the Mock carries the same mirror of it, so a digest computed in one
   place and compared in the other means something. */
export function eventRev(rec) {
  return digest(oneSpelling(rec || {}));
}

/* Every event, in row order. The status filter and the member strip stay in the action, because
   who may see what is a permission and this file is a store. */
export async function readEvents() {
  const rows = await sql`SELECT data FROM events ORDER BY ord ASC, id ASC`;
  return (rows || []).map((r) => oneSpelling(r.data));
}

/* THE MEMBER WINDOW (Q-1336, deep credit audit C-F6). Every event whose last day — its end
   date, or its date when it has no separate end — falls on or after the given civil day, in
   the same row order as readEvents(). The member events payload reads through this so its
   cost stops growing with the whole history; every other caller keeps readEvents(), because
   saves, exports and the director payload work on the whole list. A row with no date at all
   is kept: it has no last day to fall outside the window, and dropping it would hide an
   event the member screen shows today. */
export async function readEventsSince(cutoffDay) {
  const since = String(cutoffDay || "");
  const rows = await sql`SELECT data FROM events
    WHERE data->>'date' IS NULL OR data->>'date' = '' OR COALESCE(NULLIF(data->>'endDate', ''), data->>'date') >= ${since}
    ORDER BY ord ASC, id ASC`;
  return (rows || []).map((r) => oneSpelling(r.data));
}

export async function readEventOne(id) {
  const rows = await sql`SELECT data FROM events WHERE id = ${String(id || "")}`;
  return rows.length ? oneSpelling(rows[0].data) : null;
}

export async function eventIds() {
  const rows = await sql`SELECT id FROM events`;
  return new Set((rows || []).map((r) => r.id));
}

/* ONE EVENT. This is the write that used to be able to erase somebody else's work.
   A new event goes to the end; an existing one keeps its place, because a save is not a
   reorder and the CSV would report every row as changed if it were. */
export async function saveEvent(rec) {
  const id = String((rec || {}).id || "");
  if (!id) throw new Error("evstore: an event cannot be stored without an id");
  await sql`
    INSERT INTO events (id, ord, data, updated_at)
    VALUES (${id}, COALESCE((SELECT MAX(ord) FROM events), 0) + 1, ${JSON.stringify(rec)}::jsonb, NOW())
    ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`;
  return rec;
}

/* THE LIST IS NOW EXACTLY THIS — one statement, so there is no moment at which the site holds
   half of an import.
   `up` upserts every row and RETURNS the ids it touched; the DELETE removes everything else.
   An empty list empties the table, which is what "the file has no rows" means and what a
   rollback to an empty version means.
   A repeated id inside `list` makes Postgres refuse the whole statement rather than write one
   of them — the duplicate is already refused by name in netlify/lib/evvalid.mjs before it gets
   here, and a hard error is the right second line of defence for a case that must not happen. */
export async function replaceAllEvents(list) {
  const rows = (Array.isArray(list) ? list : []).filter((e) => e && String(e.id || ""));
  await sql`
    WITH up AS (
      INSERT INTO events (id, ord, data, updated_at)
      SELECT (x->>'id'), ord, x, NOW()
        FROM jsonb_array_elements(${JSON.stringify(rows)}::jsonb) WITH ORDINALITY AS t(x, ord)
      ON CONFLICT (id) DO UPDATE SET ord = EXCLUDED.ord, data = EXCLUDED.data, updated_at = NOW()
      RETURNING id
    )
    DELETE FROM events WHERE id NOT IN (SELECT id FROM up)`;
  return rows;
}
