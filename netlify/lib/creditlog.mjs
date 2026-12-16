/* creditlog.mjs — THE CREDIT LOG: EVERY FIRING THAT CAN SPEND NETLIFY CREDITS, WRITTEN
 * DOWN WHERE THE OWNER CAN READ IT. 8 December 2026.
 *
 * HIS DIRECTION, 8 December 2026: "I want to be able to see a log every time something
 * fires that uses credits on any of the 3 websites, it should be viewable to only me, it
 * should help us resolve any issues with rogue credit usage and to trim things down."
 * The reader is netlify/actions/creditlog.mjs, kept for one account; this module is the
 * writing half, called from the four points in api.mjs's dispatch where a firing's cost
 * is known.
 *
 * WHAT A ROW IS. One row is one hour (America/Chicago) of one action from one source:
 *   action  the API action that fired (mailTransport, ingestNewsletter, saveEvent, …)
 *   source  person  — a signed-in member's own request
 *           timer   — one of the Apps Script timers (the mail transport, the mail
 *                     sender's sends ledger, the newsletter feeder, the volunteer backup)
 *           service — a signed call from another of the three sites, or one of the
 *                     script-only doors (form sync, policy sync)
 *           visitor — a public call with no session and no proof behind it
 *   db      whether the firing touched the database at all
 *   n       how many firings rolled into the row
 * The source is a CLASS, never a name: the log records that a signed-in person fired an
 * action, never who. It is operations telemetry about the site's own functions — the
 * same kind of record as the health heartbeats in quiet.mjs — not a record of a member's
 * behaviour, so it carries no username and opens no line in the privacy notice.
 *
 * The `db` flag is the statement counter's delta across the firing (db.mjs's
 * statementsAsked — the always-on number the status page already reads). That counter
 * is process-wide, so with two requests in flight at once a firing that asked nothing
 * can be filed as having touched the database; it can never be filed the other way.
 * The counts are exact either way — only the flag can over-report.
 *
 * THE IDLE-SITE RULE BINDS THE LOG ITSELF. His ruling of 8 December 2026: "If nobody is
 * using the site, then nothing should be firing." So this module adds NO schedule, NO
 * timer and NO wake-up of its own, and a row is written only inside an invocation that
 * is already running:
 *   · a firing that touched the database writes its row to the credit_log table
 *     (migration 086) — the database is already awake for that invocation, so the row
 *     costs no wake of its own;
 *   · a firing that did NOT touch the database — above all the quiet handlers, which
 *     answer the timers' idle checks from a Blobs note with zero SQL statements — writes
 *     its row into a note in the SAME Blobs store the quiet handlers use (quiet.mjs's
 *     store, keys creditlog/<day>). A database write on that path would wake the
 *     database every few minutes to record that nothing happened, which is the failure
 *     the whole credit programme exists to stop. The warm-hold note was NOT chosen for
 *     these rows: every save empties it, which would erase the log as a side effect of
 *     somebody editing a page.
 *   The one cost accepted, stated: the note path is a read-modify-write, so two quiet
 *   firings landing in the same instant can lose one count. The timers that answer
 *   quietly are minutes apart by design, and the log exists to expose a firing that
 *   should not exist at all — a count of 47 against a true 48 changes no decision.
 *
 * RETENTION RIDES THE WRITES, the way the usage trim rides its press (usage.mjs) and
 * the sign-in trim rides a sign-in (auth.mjs): rows older than 30 days are deleted
 * inside writes that are already happening — the table prune at most once an hour per
 * process, and every quiet-path write lists the log's day notes and deletes any past
 * the line. Nothing is swept on a schedule, because there is no schedule.
 *
 * RECORDING NEVER FAILS THE FIRING. recordFiring swallows its own errors whole: a log
 * that can break the request it is recording is worse than a gap in the log.
 */

import { sql } from "./db.mjs";
import { quietStore, quietNow } from "./quiet.mjs";

export const CREDIT_LOG_SOURCES = ["person", "timer", "service", "visitor"];
export const CREDIT_LOG_RETAIN_DAYS = 30;

const DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const HOUR_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", hour: "2-digit", hourCycle: "h23" });

/* The Madison day ("2026-12-08") and hour bucket ("2026-12-08 14:00") of an instant.
   The bucket is a string on purpose: it sorts, it groups, and it reads the way the
   pane shows it, with no timezone arithmetic left for a reader to get wrong. */
export function creditDay(ms) { return DAY_FMT.format(new Date(ms)); }
export function creditHourBucket(ms) {
  const d = new Date(ms);
  return `${DAY_FMT.format(d)} ${HOUR_FMT.format(d)}:00`;
}

const noteKey = (day) => `creditlog/${day}`;

/* ---------------- the table half ---------------- */

let lastDbPruneAt = 0;
async function pruneDb(atMs) {
  if (atMs - lastDbPruneAt < 3600000) return;
  lastDbPruneAt = atMs;
  const cutoff = creditHourBucket(atMs - CREDIT_LOG_RETAIN_DAYS * 86400000);
  await sql`DELETE FROM credit_log WHERE hour < ${cutoff}`;
}

async function recordInDb(action, source, atMs) {
  const hour = creditHourBucket(atMs);
  const iso = new Date(atMs).toISOString();
  await sql`
    INSERT INTO credit_log (hour, action, source, db, n, first_at, last_at)
    VALUES (${hour}, ${action}, ${source}, TRUE, 1, ${iso}, ${iso})
    ON CONFLICT (hour, action, source, db) DO UPDATE
      SET n = credit_log.n + 1, last_at = EXCLUDED.last_at`;
  await pruneDb(atMs);
}

/* ---------------- the note half ---------------- */

let prunedThroughDay = "";
async function pruneNotes(store, atMs) {
  if (typeof store.delete !== "function") return;
  const cutoff = creditDay(atMs - CREDIT_LOG_RETAIN_DAYS * 86400000);
  /* The sweep proper: list the log's own day notes and delete every one past the
     line, however long the silence before this write — a window of offsets would
     strand any note older than the window after a long quiet stretch. One list call
     per quiet-path write; the timers that write quietly are minutes apart, and a
     Blobs list is not a database wake. */
  if (typeof store.list === "function") {
    try {
      const page = await store.list({ prefix: "creditlog/" });
      for (const b of (page && page.blobs) || []) {
        const day = String((b && b.key) || "").slice("creditlog/".length);
        if (day && day < cutoff) {
          try { await store.delete(b.key); } catch { /* a note that will not delete is retried on the next write */ }
        }
      }
      return;
    } catch { /* a store that will not list falls back to the window below */ }
  }
  /* The fallback, for a store with no list: the eight days just past the line, once
     a day per process. */
  const today = creditDay(atMs);
  if (prunedThroughDay === today) return;
  prunedThroughDay = today;
  for (let d = CREDIT_LOG_RETAIN_DAYS + 1; d <= CREDIT_LOG_RETAIN_DAYS + 8; d++) {
    try { await store.delete(noteKey(creditDay(atMs - d * 86400000))); } catch { /* a note that will not delete is retried on the next day */ }
  }
}

async function recordInNotes(action, source, atMs) {
  const store = quietStore();
  if (!store) return;
  const day = creditDay(atMs);
  const hour = creditHourBucket(atMs);
  const iso = new Date(atMs).toISOString();
  const key = noteKey(day);
  let note = null;
  /* type:"json" is load-bearing: without it the store hands back the raw string, the
     object test below resets the note, and the day's earlier rows are wiped on every
     firing (the fault the fresh-context review caught, 8 December 2026 — every other
     caller in the repo asks for json, and suite_creditlog's rig now holds the line). */
  try { note = await store.get(key, { type: "json", consistency: "strong" }); } catch { note = null; }
  if (!note || typeof note !== "object" || !note.rows || typeof note.rows !== "object") note = { rows: {} };
  const rk = `${hour}|${action}|${source}`;
  const row = note.rows[rk] || { hour, action, source, db: false, n: 0, firstAt: iso, lastAt: iso };
  row.n += 1;
  row.lastAt = iso;
  note.rows[rk] = row;
  await store.setJSON(key, note);
  await pruneNotes(store, atMs);
}

/* ---------------- the one door in ----------------
 * Called from dispatch with the firing's action, its source class and whether it
 * touched the database. Best-effort by design (see the header): any failure here is
 * swallowed, and the firing's own answer is never delayed past this one write or
 * changed by it. */
export async function recordFiring({ action, source, db }) {
  try {
    const a = String(action || "").slice(0, 80);
    if (!a) return;
    const s = CREDIT_LOG_SOURCES.includes(source) ? source : "visitor";
    const atMs = quietNow();
    if (db) await recordInDb(a, s, atMs);
    else await recordInNotes(a, s, atMs);
  } catch { /* the log never breaks the firing it records */ }
}

/* ---------------- the reader's half ----------------
 * The last `days` days from BOTH stores, merged and newest first. An action that
 * sometimes touches the database and sometimes answers quietly (the mail transport's
 * check is the standing example) appears as two rows for its hour — one db, one not —
 * which is the truth about what it cost, and the pane shows them side by side. */
export async function readCreditLog(days = 7) {
  const nowMs = quietNow();
  const fromMs = nowMs - days * 86400000;
  const fromHour = creditHourBucket(fromMs);
  const rows = [];
  try {
    const dbRows = await sql`
      SELECT hour, action, source, n, first_at, last_at FROM credit_log
      WHERE hour >= ${fromHour} ORDER BY hour DESC, last_at DESC`;
    for (const r of dbRows) rows.push({
      hour: r.hour, action: r.action, source: r.source, db: true, n: Number(r.n) || 0,
      firstAt: new Date(r.first_at).toISOString(), lastAt: new Date(r.last_at).toISOString(),
    });
  } catch { /* a table that will not read leaves the note half standing */ }
  const store = quietStore();
  if (store) {
    const daysSeen = new Set();
    for (let t = fromMs; t <= nowMs + 43200000; t += 43200000) daysSeen.add(creditDay(t));
    for (const day of daysSeen) {
      let note = null;
      try { note = await store.get(noteKey(day), { type: "json", consistency: "strong" }); } catch { note = null; }
      if (!note || !note.rows) continue;
      for (const row of Object.values(note.rows)) {
        if (row.hour >= fromHour) rows.push(row);
      }
    }
  }
  rows.sort((a, b) => (a.hour === b.hour
    ? String(b.lastAt).localeCompare(String(a.lastAt))
    : String(b.hour).localeCompare(String(a.hour))));
  return rows;
}
