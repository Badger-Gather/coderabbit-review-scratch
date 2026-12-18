-- 071 · H-S4: the staff-session idle limit's memory. readStaffSession ends a staff session
-- nobody has used for SPILL_STAFF_SESSION_IDLE_MIN minutes (30 by default); last_seen_at is
-- when the session was last used, written by the reader at most every five minutes.
--
-- The default fills every standing session with the moment this migration runs, so nobody
-- is idled out by the publish itself; from then on the reader keeps it current.
--
-- Safe to run again: ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
