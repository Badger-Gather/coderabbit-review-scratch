-- 070 · Leadership Applications: the openings pass remembers what it has already
-- announced (the owner's direction, 22 November 2026).
--
-- Interest may be recorded while a position's applications are closed. When the
-- position opens, everyone whose interest stands and who has not started an
-- application is prompted — a Today item (computed from state, work.mjs) and an
-- email (mail kind advancement_open). The worker's openings pass
-- (domain/advancement-openings.mjs) sends the email once per opening; this table
-- is its memory: one row per position holding the opening it last announced
-- (opening_key), whether the position stood open when the pass last looked
-- (was_open), and how many openings it has announced (serial — the serial is in
-- the mail's dedupe key, so a close followed by a reopening announces again,
-- while a re-run of the same opening never sends a second copy).
--
-- Safe to run again: CREATE TABLE IF NOT EXISTS changes nothing the second time.

CREATE TABLE IF NOT EXISTS leadership_opening_notices (
  position    TEXT PRIMARY KEY CHECK (position IN ('coordinator','associate_director')),
  opening_key TEXT NOT NULL DEFAULT '',
  was_open    BOOLEAN NOT NULL DEFAULT FALSE,
  serial      INTEGER NOT NULL DEFAULT 0,
  noticed_at  TIMESTAMPTZ
);
