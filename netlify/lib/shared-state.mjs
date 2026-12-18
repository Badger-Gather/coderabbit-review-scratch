/* The shared-state note (Netlify credit cut, 2026-12-08): SPILL's shared reads — the Directory
 * and the announcement rows every portal load draws — are identical for every reader, yet each
 * read used to run its queries against the database, and a Netlify database only sleeps after
 * five idle minutes, so the reads alone kept it awake around the clock. The computed Directory
 * and the raw announcement rows now live in one note in the published store (Blobs, not the
 * database): a read serves the note when it is under an hour old and only then touches the
 * database to refresh it, and every write to the rows the note carries empties it at once (the
 * writers call invalidateSharedState), so no reader ever sees a stale answer after a change —
 * the hour is only the backstop for a write made straight in the database.
 *
 * What the note carries, and nothing else: the Directory exactly as directory() computes it
 * (names, roles, photo versions — the staff-facing list every signed-in member may already see)
 * and the announcement rows with the break flag, which announcementsFor still filters per read
 * by surface, audience and time. Nothing personal and nothing case-related is ever in the note:
 * a person's own profile, tasks and case counts stay live reads, as does everything about
 * submissions and supporters' cases.
 *
 * No store (the laptop, a test that never sets the seam): sharedStateNow answers null and every
 * read stays the live read it always was. A refresh that fails falls back to the stale note
 * when there is one, and to null when there is none, so the caller's own live read — and its
 * own failure answers — still govern. */

import { getStore } from "@netlify/blobs";
import { errTag } from "./errors.mjs";

export const SHARED_STATE_FRESH_MS = 60 * 60 * 1000;   // a note under an hour old is served as it stands

const STORE_NAME = "spill-shared";
const KEY = "shared-state";
const SCHEMA = "spill.shared-state/1";

let seam = null;   // tests: { store, now } — see useSharedState
export function useSharedState(x) { seam = x || null; }
const nowMs = () => (seam && seam.now ? seam.now() : Date.now());

function store() {
  if (seam) return seam.store || null;
  try { return getStore({ name: STORE_NAME, consistency: "strong" }); } catch { return null; }
}

function usable(note) {
  return !!note && note.schema === SCHEMA && Number.isFinite(note.at) &&
    Array.isArray(note.directory) &&
    !!note.announcements && Array.isArray(note.announcements.list) &&
    typeof note.onBreak === "boolean";
}

/* The note's contents, refreshed from the database: { directory, announcements, onBreak }, or
 * null when no store is reachable or the refresh failed with nothing usable to fall back on. */
export async function sharedStateNow(db) {
  const s = store();
  if (!s) return null;
  let note = null;
  try { note = await s.get(KEY, { type: "json" }); } catch { note = null; }
  if (usable(note) && nowMs() - note.at < SHARED_STATE_FRESH_MS) {
    return { directory: note.directory, announcements: note.announcements, onBreak: note.onBreak };
  }
  try {
    const { directoryLive } = await import("./domain/directory.mjs");
    const { announcementList } = await import("./announcements.mjs");
    const { getSetting } = await import("./settings.mjs");
    const fresh = {
      directory: await directoryLive(db),
      announcements: await announcementList(db),
      onBreak: await getSetting(db, "intake.break", false),
    };
    try { await s.setJSON(KEY, { schema: SCHEMA, at: nowMs(), ...fresh }); } catch { /* the fresh answer still stands */ }
    return fresh;
  } catch {
    return usable(note) ? { directory: note.directory, announcements: note.announcements, onBreak: note.onBreak } : null;
  }
}

/* A write to the rows the note carries: the note is emptied at once, so the next read refreshes
 * it from the database. Never throws — a failed emptying leaves the hour as the backstop, and a
 * write must never fail because the note could not be cleared. */
export async function invalidateSharedState() {
  const s = store();
  if (!s) return;
  try { await s.setJSON(KEY, { schema: SCHEMA, at: 0 }); }
  catch (e) { console.error("shared-state: note not emptied:", errTag(e)); }
}
