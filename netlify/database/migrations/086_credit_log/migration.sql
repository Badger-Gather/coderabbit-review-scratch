-- 086_credit_log — THE CREDIT LOG: ONE ROW PER HOUR OF ONE ACTION FROM ONE SOURCE.
-- 8 December 2026.
--
-- WHY. His direction of 8 December 2026: a log of every firing that can use Netlify
-- credits on the three websites, viewable only to him, to resolve rogue credit usage
-- and trim what fires. netlify/lib/creditlog.mjs is the writer; the one reader is the
-- owner-only adminCreditLog action (netlify/actions/creditlog.mjs).
--
--   credit_log  one row per (hour, action, source, db). `hour` is the America/Chicago
--               hour bucket as text ('2026-12-08 14:00') — it sorts, it groups, and it
--               is the hour the pane shows. `action` is the API action that fired.
--               `source` is a CLASS, never a name: person (a signed-in member's own
--               request), timer (one of the Apps Script timers), service (a signed
--               call from another site, or a script-only door such as form sync),
--               visitor (a public call with no session and no proof). No username is
--               stored anywhere in this table: the log is telemetry about the site's
--               own functions, not a record of a member's behaviour. `db` says whether
--               the firing touched the database at all. `n` counts the firings rolled
--               into the row; `first_at` / `last_at` are the first and most recent.
--
-- Only firings that touched the database land here — the database is already awake
-- for those invocations, so the row costs no wake of its own. Firings that did NOT
-- touch the database (above all the quiet handlers answering the timers' idle checks
-- from a Blobs note) are rolled up in a note in the quiet handlers' own Blobs store
-- instead, so the log itself never wakes the database: his idle-site rule of
-- 8 December 2026 ("If nobody is using the site, then nothing should be firing")
-- binds the log too. The reader merges both halves.
--
-- Retention is 30 days, pruned inside writes that are already happening (the writer
-- throttles the table prune to once an hour per process). There is no schedule
-- attached to this table and nothing reads it but the owner's pane.
CREATE TABLE IF NOT EXISTS credit_log (
  hour     TEXT NOT NULL,
  action   TEXT NOT NULL,
  source   TEXT NOT NULL CHECK (source IN ('person', 'timer', 'service', 'visitor')),
  db       BOOLEAN NOT NULL,
  n        INTEGER NOT NULL DEFAULT 0,
  first_at TIMESTAMPTZ NOT NULL,
  last_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (hour, action, source, db)
);
