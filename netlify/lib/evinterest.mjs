/* evinterest.mjs — "Not Interested", held as a STATED PREFERENCE and counted WITHOUT NAMES.
 *
 * Decision 25: Not Interested hides a card for one person, and a chip brings it back.
 * Decision 26: a director sees a total of how many people hid an event. Never names.
 *
 * Those two sentences are in tension with iron rule 8, and every design choice in this file is
 * that tension resolved. Rule 8 draws its line at BEHAVIOUR: a stated preference may be stored,
 * a record of what somebody did may not. "I am not interested in this event" is a preference.
 * "Robin pressed the button at 14:32, and again at 14:35" is a log, and a log you can
 * reconstruct is still a log even when nobody meant to write one.
 *
 *
 * FOUR DECISIONS, EACH WITH THE THING IT REFUSES TO STORE
 * ------------------------------------------------------
 *
 * 1 · IT LIVES IN `prefs`, WHICH ALREADY EXISTS. netlify/database/migrations/001_init declares
 *     it, and its own comment reads "Stated preferences only. Never observed behaviour — no
 *     click counts, no 'popular', no record of what anyone opened. Iron rule 13." That is this
 *     feature's requirement written down a week before this feature. NO MIGRATION WAS WRITTEN:
 *     a migration reaches a live database, and nothing here needs one.
 *
 * 2 · THE VALUE IS A SORTED LIST OF EVENT IDS AND NOTHING ELSE. No timestamp, no counter, no
 *     "hidden 3 times". SORTED because insertion order is itself a record of the order somebody
 *     pressed things. Un-hiding REMOVES the id rather than writing a second entry saying it was
 *     undone — an undo log is a click history with better manners. This is byte-for-byte the
 *     shape repo/assets/js/app.js already writes into localStorage under `bsi_ev_nope:<person>`,
 *     deliberately, so the browser half and the server half hold one thing.
 *
 * 3 · THE WRITE IS DECLARED AS MAINTENANCE, AND THAT IS THE WHOLE POINT OF IT. The router logs
 *     every action that executes an INSERT or an UPDATE (see trackWrites in db.mjs). Left
 *     alone, one member pressing Not Interested would write an edits row carrying their name,
 *     the event id and the time — and pressing it twice would write two. That is exactly the
 *     history the value above is so careful not to be, arriving through the back door of the
 *     audit log. asMaintenance() is the existing, deliberate declaration for "this write must
 *     not become a row"; it was built when reading the events page logged an edit for every
 *     member. THIS IS NOT AN AUDIT GAP: nobody's content changes here. The only thing written
 *     is the caller's own opinion about their own view, and the person it belongs to can read
 *     it back in full at any time.
 *
 * 4 · THE COUNT IS COUNTED IN THE DATABASE, SO THE NAMES NEVER LEAVE IT. counts() runs one
 *     GROUP BY that selects the event id and a number. It does not select `username`, so there
 *     is no point in the round trip at which this process is holding a map of who hid what —
 *     not in a variable, not in a payload, not in a log line, not in a stack trace. A version
 *     that read every row and totalled them in JavaScript would answer the same question and
 *     would put the names in memory to do it.
 *
 *
 * WHAT IS STILL TRUE AND IS NOT HIDDEN
 * -----------------------------------
 * `prefs` carries an `updated_at` column, table-wide, written by every preference the site
 * stores. It records that THIS PERSON'S preferences changed, once, overwritten every time —
 * not which event, not how many, not in what order, and no earlier value survives it. It is
 * never read by any events code path and never reaches any payload. Removing it would mean a
 * migration against a shared table for one feature's benefit, and it is stated here rather
 * than quietly relied upon.
 */

import { sql, asMaintenance } from "./db.mjs";

/* One key inside the person's own preferences object, so this shares the row every other
   preference already uses instead of inventing a second store. Named for the browser half's
   own vocabulary (`bsi_ev_nope`, `evNope()`, `EV_NOPE` in app.js) so the two are greppable
   together. */
export const PREF_KEY = "evNope";

/* A cap, so a client that sends nonsense in a loop cannot grow one JSONB row without limit.
   Far above any real number of events in an academic year. */
export const MAX_HIDDEN = 500;

const cleanList = (v) => {
  const seen = new Set();
  for (const x of Array.isArray(v) ? v : []) {
    const id = String(x == null ? "" : x).trim().slice(0, 40);
    if (id) seen.add(id);
  }
  return [...seen].sort().slice(0, MAX_HIDDEN);
};

/* One person's own list. Theirs to read; nobody else's is reachable through this. */
export async function notInterestedFor(username) {
  if (!username) return [];
  const rows = await sql`SELECT value FROM prefs WHERE username = ${username}`;
  return cleanList(((rows[0] || {}).value || {})[PREF_KEY]);
}

/* Add or remove one id, and hand back the whole list so the caller never has to guess what it
   now is. Read-modify-write of the person's own preferences object, the same shape savePref
   uses, so a preference this feature knows nothing about is not blanked on the way past. */
export async function setNotInterested(username, id, notInterested) {
  const key = String(id || "").trim().slice(0, 40);
  if (!username || !key) return notInterestedFor(username);

  return asMaintenance(async () => {
    const rows = await sql`SELECT value FROM prefs WHERE username = ${username}`;
    const prefs = { ...((rows[0] || {}).value || {}) };
    const set = new Set(cleanList(prefs[PREF_KEY]));
    if (notInterested) set.add(key); else set.delete(key);
    const list = cleanList([...set]);
    prefs[PREF_KEY] = list;
    await sql`
      INSERT INTO prefs (username, value, updated_at) VALUES (${username}, ${JSON.stringify(prefs)}::jsonb, NOW())
      ON CONFLICT (username) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
    return list;
  });
}

/* HOW MANY PEOPLE HID EACH EVENT — and nothing else.
 *
 * The SELECT list is the whole privacy argument: `x.id` and `COUNT(*)`. `username` is not in
 * it, so a name cannot reach the caller by accident, by a later edit that spreads the row, or
 * by an error that prints the row it was working on.
 *
 * The CASE inside the function argument is not decoration: jsonb_array_elements_text throws on
 * a value that is not an array, and a WHERE clause cannot be relied on to run first. One
 * corrupt preferences row would otherwise take out the whole events page for every director. */
export async function notInterestedCounts() {
  const rows = await sql`
    SELECT x.id AS id, COUNT(*)::int AS n
      FROM prefs p
      CROSS JOIN LATERAL jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(p.value -> ${PREF_KEY}::text) = 'array'
             THEN p.value -> ${PREF_KEY}::text ELSE '[]'::jsonb END
      ) AS x(id)
     GROUP BY x.id`;
  const out = {};
  for (const r of rows || []) out[String(r.id)] = Number(r.n) || 0;
  return out;
}
