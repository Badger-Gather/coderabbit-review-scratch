/* Progress, per academic year.
 *
 * Apps Script kept one JSON blob per year holding every person's ticks. That made "what has
 * this one person done" a full-store read, and "what has everyone done" a parse of the same
 * blob. Here it is a table keyed (year, username, module_id, item_id), which is the shape the
 * questions actually have.
 *
 * The wire format does not change: the client sends and receives flat strings like
 * "modules/compliance:s4" and "req:hipaa-basics", so the split and join happen here.
 */

import { sql } from "./db.mjs";
import { acadYear } from "./store.mjs";
import { MODULE_ITEMS } from "./builtin-modules.mjs";

/* S3, 11 August 2026 — THE RESERVED NAMESPACE, AND THE ONE PREDICATE BOTH DOORS ASK.
 *
 * `req:<id>` is a training requirement, and the only action allowed to write one is
 * `completeRequirement`, because that is where the module guard lives. `saveProgress` has
 * refused `moduleId === "req"` since Q21 and its own comment says a batch endpoint accepting
 * arbitrary keys "would be a way around" that guard — but `complete` and `uncomplete` had no
 * such refusal at all, so the guard existed on one of the two doors. Proved on the running
 * router before this function existed: a plain member posted
 * `complete {moduleId:"req", itemId:"compliance"}`, got `{"ok":true}`, and their own progress
 * list came back holding `req:compliance` — the exact key the other door refuses.
 *
 * It lives here, beside splitKey, because this file is what decides what a progress key IS. A
 * copy of the rule in each handler is how the two came to disagree in the first place. */
export const REQ_MODULE = "req";
export function reservedProgressKey(moduleId) {
  return String(moduleId || "") === REQ_MODULE;
}

/* TRAINING-GATE, 14 November 2026 — TWO MORE KEYS A MEMBER MAY NOT WRITE BY SAY-SO, and the
 * same one-predicate rule as the reserved namespace above: both item doors (content.mjs's
 * `complete` and `saveProgress`) ask these, so the rule is stated once, here, where what a
 * progress key IS is decided.
 *
 * A track's Quick Check item (`<track>:<module>:quiz`) is recorded by `quizCheck`
 * (netlify/actions/training.mjs) after the server has graded the member's answers against
 * its own key — never by a tick. Until today both doors accepted the tick with no answers
 * at all, so the all-correct rule the check states on its face was enforced by the browser
 * alone (CONNECT-TRAINING-GATE-AUDIT-2026-11-13: the whole compliance requirement was
 * completed for an account that had opened nothing).
 *
 * A track's acknowledgement (`<track>:ack`) carries a typed name and reads to a reviewer as
 * "this person signed". It is writable only once every other item of its track stands —
 * the walk check `completeRequirement` already applies to the requirement, applied to the
 * acknowledgement itself, so the name cannot be banked before the walk it signs for.
 *
 * Both sets are DERIVED from MODULE_ITEMS, the same generated list `moduleWalked()` reads,
 * so a track or a check that exists is covered the day it is derived and a key that is in
 * no list is neither — a hand-kept list here would be the drift this file exists to refuse. */
const QUIZ_PROGRESS_KEYS = new Map();
const ACK_PROGRESS_KEYS = new Map();
for (const [track, def] of Object.entries(MODULE_ITEMS)) {
  if (!def || def.type !== "track") continue;
  for (const item of def.items || []) {
    if (item === `${track}:ack`) ACK_PROGRESS_KEYS.set(item, track);
    else if (item.split(":").length === 3 && item.endsWith(":quiz")) {
      QUIZ_PROGRESS_KEYS.set(item, { track, module: item.split(":")[1] });
    }
  }
}
/* The Quick Check a full progress key names, or null when the key is not one. */
export function quizProgressKey(key) {
  return QUIZ_PROGRESS_KEYS.get(String(key || "")) || null;
}
/* The track a full progress key is the acknowledgement of, or null when it is not one. */
export function ackProgressKey(key) {
  return ACK_PROGRESS_KEYS.get(String(key || "")) || null;
}
/* Everything finishing this track consists of, except the acknowledgement itself — the
   coverage an acknowledgement write is checked against. */
export function walkItemsExceptAck(track) {
  const def = MODULE_ITEMS[String(track || "")];
  if (!def || def.type !== "track") return [];
  return (def.items || []).filter((k) => k !== `${track}:ack`);
}

const splitKey = (key) => {
  const i = String(key).indexOf(":");
  return i === -1 ? { module_id: "", item_id: String(key) } : { module_id: String(key).slice(0, i), item_id: String(key).slice(i + 1) };
};
const joinKey = (r) => (r.module_id ? `${r.module_id}:${r.item_id}` : r.item_id);

export async function itemsFor(username, year = acadYear()) {
  const rows = await sql`
    SELECT module_id, item_id FROM progress
     WHERE username = ${username} AND year = ${year} AND done = TRUE
     ORDER BY module_id, item_id`;
  return rows.map(joinKey);
}

export async function setItem(username, key, done, year = acadYear(), note = null) {
  const { module_id, item_id } = splitKey(key);
  if (!item_id) return;
  /* A note is only ever WRITTEN, never blanked by a later tick that does not carry one:
     COALESCE keeps the name somebody typed when the same row is re-ticked by anything else. */
  const n = note == null ? null : String(note).slice(0, 120).trim() || null;
  await sql`
    INSERT INTO progress (year, username, module_id, item_id, done, note, updated_at)
    VALUES (${year}, ${username}, ${module_id}, ${item_id}, ${!!done}, ${n}, NOW())
    ON CONFLICT (year, username, module_id, item_id)
      DO UPDATE SET done = EXCLUDED.done,
                    note = COALESCE(EXCLUDED.note, progress.note),
                    updated_at = NOW()`;
}

/* The notes, and WHEN each was written, for the one screen that shows them back. Separate from
   itemsFor() because every other caller wants a flat list of keys and would have to ignore
   this; a second small query beats widening the shape every caller already parses. */
export async function notesFor(username, year = acadYear()) {
  const rows = await sql`
    SELECT module_id, item_id, note, updated_at FROM progress
     WHERE username = ${username} AND year = ${year} AND done = TRUE AND note IS NOT NULL`;
  const out = {};
  for (const r of rows) out[joinKey(r)] = { note: r.note, at: r.updated_at };
  return out;
}

/* Q21 — a whole sitting's ticks in one statement.
 *
 * The point is not the statement count, it is the WAKE COUNT. Ticking ten items used to be ten
 * requests minutes apart, and on a database billed for time awake each one buys a fresh
 * five-minute minimum, so a forty-minute training run kept it awake for the whole forty. The
 * client now holds the ticks and sends them when somebody leaves the training area, which turns
 * that into two wakes.
 *
 * ORDER MATTERS AND IS THE CALLER'S. The client sends its changes in the order they happened,
 * so a tick followed by an untick of the same item must end untucked. `unnest` preserves array
 * order and the last row for a key wins in a single INSERT ... ON CONFLICT only if duplicates
 * are collapsed BEFORE the statement — Postgres refuses to update the same row twice in one
 * command ("ON CONFLICT DO UPDATE command cannot affect row a second time"). So the collapse
 * happens here, in JavaScript, keeping the LAST occurrence. Getting this wrong does not throw
 * quietly: it throws loudly, which is the good version.
 *
 * Returns how many distinct items were written, because a batch that silently drops part of its
 * input is the failure this repo has already paid for once.
 */
export async function setItems(username, changes, year = acadYear()) {
  const last = new Map();
  for (const c of changes || []) {
    const { module_id, item_id } = splitKey(String((c && c.key) || ""));
    if (!item_id) continue;
    last.set(`${module_id} ${item_id}`, { module_id, item_id, done: !!(c && c.done) });
  }
  const rows = [...last.values()];
  if (!rows.length) return 0;
  await sql`
    INSERT INTO progress (year, username, module_id, item_id, done, updated_at)
    SELECT ${year}, ${username}, m, i, d, NOW()
      FROM unnest(${rows.map((r) => r.module_id)}::text[],
                  ${rows.map((r) => r.item_id)}::text[],
                  ${rows.map((r) => r.done)}::boolean[]) AS t(m, i, d)
    ON CONFLICT (year, username, module_id, item_id)
      DO UPDATE SET done = EXCLUDED.done, updated_at = NOW()`;
  return rows.length;
}

/* Every year this person has anything in, newest first. Apps Script read the entire property
   store and filtered the keys; here it is one indexed query. */
export async function allYearsFor(username) {
  const rows = await sql`
    SELECT year, module_id, item_id FROM progress
     WHERE username = ${username} AND done = TRUE
     ORDER BY year DESC, module_id, item_id`;
  const byYear = new Map();
  for (const r of rows) {
    if (!byYear.has(r.year)) byYear.set(r.year, []);
    byYear.get(r.year).push(joinKey(r));
  }
  return [...byYear.entries()].map(([year, items]) => ({ year, items }));
}

/* Everyone's ticks for one year, as a map username -> Set(key). One query for the whole
   matrix rather than one per person. */
export async function bagForYear(year = acadYear()) {
  const rows = await sql`
    SELECT username, module_id, item_id FROM progress
     WHERE year = ${year} AND done = TRUE`;
  const bag = new Map();
  for (const r of rows) {
    if (!bag.has(r.username)) bag.set(r.username, new Set());
    bag.get(r.username).add(joinKey(r));
  }
  return bag;
}
