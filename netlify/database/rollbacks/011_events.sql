-- 011 · UNDO. Puts every event back into the single `kv` row and drops the table.
--
-- NOT RUN BY ANYTHING, AND IT LIVES OUTSIDE `migrations/` FOR THAT REASON. The local rig
-- (netlify/lib/db.mjs) replays `migration.sql` from every folder under migrations/ on every
-- cold start, and the platform applies new migrations on every deploy — a file called
-- rollback.sql sitting in that tree is one runner's glob away from undoing the migration it
-- documents. So it sits here instead, and is run by hand, against the database you mean:
--
--     psql "$DATABASE_URL" -f netlify/database/rollbacks/011_events.sql
--
-- AND THEN PUT THE CODE BACK, in the same change. This restores the SHAPE the old code reads;
-- it cannot restore the code. Events would still be served by netlify/lib/evstore.mjs, which
-- reads the table this drops. Reverting the storage means reverting both.
--
-- WHAT IT KEEPS. Everything the table holds wins, because it is the live data: the rows are
-- written back in `ord` order, so the CSV comes out in the order it went in, and `team` stays
-- on each record (a field the old code simply ignores — evOwner() guessed and never read one).
-- Nothing is lost by going back except the guarantee that made going forward worth it.
--
-- IDEMPOTENT. Re-running it against an already-rolled-back database finds no table and stops.

-- The live list, back under the key the old readEvents() used. The pre-migration snapshot at
-- `events_before_011` is deliberately NOT what is restored — it is older than the table by
-- however long the new storage has been live.
INSERT INTO kv (key, value, updated_at)
SELECT 'events',
       COALESCE(jsonb_agg(e.data ORDER BY e.ord ASC, e.id ASC), '[]'::jsonb),
       NOW()
  FROM events e
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();

-- The snapshot migration.sql moved aside has served its purpose once the live list is back.
DELETE FROM kv WHERE key = 'events_before_011';

DROP TABLE IF EXISTS events;
