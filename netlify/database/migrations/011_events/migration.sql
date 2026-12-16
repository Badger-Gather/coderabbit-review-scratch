-- 011 · One row per event, and the ownership colour written onto the record.
--
-- B1 and B2, 11 August 2026.
--
-- WHAT WAS WRONG (B1). Every event on the site lived inside ONE `kv` row keyed `events`, holding
-- the whole array. Six actions — adminSaveEvent, adminSetEventFull, adminWithdrawEvent,
-- adminDuplicateEvent, adminImportEvents, adminRollbackEvents — read that array, changed one
-- element and wrote the whole thing back, against an unconditional
-- `ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`. No base digest, no updated_at
-- check, no transaction spanning the read and the write. Two directors saving two DIFFERENT
-- events while both requests were in flight: the second write erased the first, both answered
-- ok, and nothing anywhere recorded that anything had been lost. Reproduced on the running
-- router before this file was written.
--
-- WHAT WAS WRONG (B2). The colour the whole events design hangs on was GUESSED on every render
-- — substring-matched off the event type's id and label, then off the primary contact's
-- free-text directorate cell, then grey. Renaming a type re-coloured every event that used it,
-- and a Programs contact landed on grey with no way to correct it, because the value was never
-- stored to correct. The approved prototype stores it (`tm:"craft"`). So does this.
--
-- WHAT THIS MIGRATION DOES, in order:
--   1. creates the `events` table — one row per event, the record itself in `data`;
--   2. copies every event out of the `kv` row, KEEPING ITS POSITION, so the CSV round trip
--      still compares equal;
--   3. writes `team` onto every record that has none, using a ONE-TIME PORT of the old
--      guessing chain, so nothing changes colour on the day this ships;
--   4. moves the old `kv` row aside under a name nothing reads, so no code can quietly go on
--      reading a copy that has stopped being updated — and so this is reversible. The data is
--      not deleted; the way back is netlify/database/rollbacks/011_events.sql, which lives
--      outside this tree so that no runner's glob can apply it by accident.
--
-- IDEMPOTENT, all four steps. Every statement is IF NOT EXISTS, ON CONFLICT DO NOTHING, or
-- guarded by "only where the value is not already there" — the local rig replays every
-- migration on every cold start, and a super admin's later correction to a team must survive
-- that replay. Proved by running it twice and diffing (see the E-REPORT).

-- 1 ---------------------------------------------------------------------------------------
-- `ord` is the row order and it is part of the contract: adminEventsCsv writes rows in it and
-- adminImportEvents compares files, so an unstable order would report every row as changed on
-- a round trip that changed nothing. A whole-list write sets it from the file's own order; a
-- single save leaves an existing event where it was and puts a new one at the end.
CREATE TABLE IF NOT EXISTS events (
  id         TEXT        PRIMARY KEY,
  ord        INTEGER     NOT NULL DEFAULT 0,
  data       JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS events_ord ON events (ord);

-- 2 ---------------------------------------------------------------------------------------
-- WITH ORDINALITY carries the array position across as `ord`, so the list reads back in the
-- order it was stored in. ON CONFLICT DO NOTHING is what makes a replay safe: a row that has
-- since been edited through the new table is never overwritten by the frozen snapshot.
INSERT INTO events (id, ord, data)
SELECT x->>'id', ord::int, x
  FROM kv, jsonb_array_elements(kv.value) WITH ORDINALITY AS t(x, ord)
 WHERE kv.key = 'events'
   AND jsonb_typeof(kv.value) = 'array'
   AND COALESCE(x->>'id', '') <> ''
ON CONFLICT (id) DO NOTHING;

-- 3 ---------------------------------------------------------------------------------------
-- THE OWNERSHIP COLOUR, BACKFILLED.
--
-- THIS BLOCK IS THE MIGRATION AND IS NOT A SECOND COPY OF THE OLD RULE — the same statement
-- migration 010 makes about the area rule, for the same reason. It is a ONE-TIME port of
-- `evOwner()` / `evTeamOfType()` / `evTeamOfDirectorate()` from repo/assets/js/app.js, run
-- once, so that every event carries today the colour it was being drawn in yesterday. From
-- now on the only thing that decides it is netlify/lib/evteam.mjs, at save.
--
-- The order of the WHEN branches is the order the old function tested in and it is
-- load-bearing: a type whose words contain both "craft" and "workshop" resolved to craft and
-- must keep doing so.
--
-- TWO DELIBERATE DIFFERENCES FROM THE OLD CHAIN, both of them the point of the change:
--   · a type may now DECLARE its team (`team` on the type record) and that wins over the
--     keywords, so a type invented next term is coloured by the person who invents it;
--   · the contact's area is read from `profile.area` — the explicit assignment migration 010
--     introduced — and NOT from the free-text `directorate` cell by substring. `programs` is
--     deliberately absent from that map: Programs owns two of the seven teams and nothing rules
--     which, so those events land on `other` exactly as they did before, and a director can now
--     set one explicitly and have it stay set. That is the fix — a correctable value, not a
--     better guess.
--
-- If `event_types` has never been stored, the type's own id is matched instead of "id label".
-- Every type shipped in either half carries the same word in its id as in its label
-- (workshop/Workshop, training/Training, craft/Craft Night, peergroup/Peer support group), so
-- the answer is the same either way; this is written down rather than assumed.
WITH types AS (
  SELECT x->>'id' AS id,
         LOWER(COALESCE(x->>'id', '') || ' ' || COALESCE(x->>'label', '')) AS words,
         CASE WHEN x->>'team' IN ('ws','workshops','craft','eng','biz','exec','other')
              THEN x->>'team' END AS declared
    FROM kv, jsonb_array_elements(kv.value) AS x
   WHERE kv.key = 'event_types'
     AND jsonb_typeof(kv.value) = 'array'
), guess AS (
  SELECT e.id AS ev_id,
         COALESCE(
           ty.declared,
           CASE
             WHEN COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%craft%'       THEN 'craft'
             WHEN COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%workshop%'    THEN 'workshops'
             WHEN COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%peer%'
               OR COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%training%'
               OR COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%wellness%'    THEN 'ws'
             WHEN COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%exec%'        THEN 'exec'
             WHEN COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%business%'
               OR COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%financ%'
               OR COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%operation%'   THEN 'biz'
             WHEN COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%engagement%'
               OR COALESCE(ty.words, LOWER(COALESCE(e.data->>'type',''))) LIKE '%outreach%'    THEN 'eng'
           END,
           CASE p.profile->>'area'
             WHEN 'engagement' THEN 'eng'
             WHEN 'wellness'   THEN 'ws'
             WHEN 'business'   THEN 'biz'
             WHEN 'executive'  THEN 'exec'
           END,
           'other') AS team
    FROM events e
    LEFT JOIN types ty ON ty.id = e.data->>'type'
    LEFT JOIN people p ON LOWER(p.username) = LOWER(COALESCE(e.data->>'contact', ''))
)
UPDATE events e
   SET data = e.data || jsonb_build_object('team', g.team)
  FROM guess g
 WHERE g.ev_id = e.id
   AND COALESCE(e.data->>'team', '') NOT IN ('ws','workshops','craft','eng','biz','exec','other');

-- 4 ---------------------------------------------------------------------------------------
-- The old row, moved aside rather than deleted. Two reasons, and neither is caution for its own
-- sake: a key called `events` that nothing updates is a copy somebody will one day read and
-- believe, and rollback.sql needs a source if this is ever undone before anything new is
-- written. `adminRollbackSite` reads the table now, not this key.
UPDATE kv SET key = 'events_before_011'
 WHERE key = 'events'
   AND NOT EXISTS (SELECT 1 FROM kv WHERE key = 'events_before_011');
