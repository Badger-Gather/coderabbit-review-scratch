-- 074_hiring_note_order — A NOTE'S PLACE IN THE LIST IS SET WHEN IT IS WRITTEN,
-- NOT BY THE CLOCK. 29 November 2026.
--
-- WHY. hiring_application_notes has been read back ORDER BY created_at, id since
-- migration 071. The id is random (hiringId in netlify/lib/hiring-lifecycle.mjs),
-- and two notes written in the same instant share a created_at. The spreadsheet
-- import writes an application's notes one after another in a single pass, and
-- the local database's clock ticks in whole milliseconds, so an imported
-- application's notes tie on created_at as a matter of course. A tie falls to
-- the random id, and the notes come back in a different order from the one they
-- were written in — the import's "Status in the sheet" note and its "Marked
-- incomplete in the sheet" note swap places from run to run (the import suite
-- failed on exactly that swap in the publish-safety publisher's full check,
-- 29 November 2026, and again on re-runs).
--
-- WHAT THIS ADDS.
--   hiring_application_notes.seq   a number the database itself hands out in
--                                  writing order, from a sequence, defaulted on
--                                  insert so no writer names it and no writer
--                                  can get it wrong. Existing rows are numbered
--                                  in the order readers see today (created_at,
--                                  then id), so nothing already on a screen
--                                  moves; every note written after this lands
--                                  sorts after every note written before it,
--                                  whatever the clock does. notesFor in
--                                  netlify/actions/hiring.mjs reads ORDER BY seq.
--
-- Rollback: netlify/database/rollbacks/074_hiring_note_order.sql. It drops the
-- index, the column and the sequence; run it only together with reverting the
-- notesFor read, or that read fails.

ALTER TABLE hiring_application_notes ADD COLUMN IF NOT EXISTS seq BIGINT;

UPDATE hiring_application_notes n
   SET seq = r.rn
  FROM (SELECT id, row_number() OVER (ORDER BY created_at, id) AS rn
          FROM hiring_application_notes) r
 WHERE r.id = n.id AND n.seq IS NULL;

CREATE SEQUENCE IF NOT EXISTS hiring_application_notes_seq;
SELECT setval('hiring_application_notes_seq',
              COALESCE((SELECT max(seq) FROM hiring_application_notes), 1),
              (SELECT max(seq) IS NOT NULL FROM hiring_application_notes));

ALTER TABLE hiring_application_notes
  ALTER COLUMN seq SET DEFAULT nextval('hiring_application_notes_seq');
ALTER TABLE hiring_application_notes ALTER COLUMN seq SET NOT NULL;

CREATE INDEX IF NOT EXISTS hiring_application_notes_ref_seq
  ON hiring_application_notes(ref, seq);
