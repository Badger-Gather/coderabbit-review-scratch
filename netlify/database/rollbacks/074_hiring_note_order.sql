-- Rollback for 074_hiring_note_order. Dropping the column removes the written
-- order migration 074 gave the notes: notesFor (netlify/actions/hiring.mjs)
-- reads ORDER BY seq, so this rollback only makes sense together with
-- reverting that read to ORDER BY created_at, id — run it after the code is
-- reverted, never before, or every notes read fails. With the code reverted
-- too, notes written in the same instant go back to ordering by their random
-- id, which is the fault the migration was raised against; the notes
-- themselves, their bodies and their timestamps are untouched either way.
DROP INDEX IF EXISTS hiring_application_notes_ref_seq;
ALTER TABLE hiring_application_notes DROP COLUMN IF EXISTS seq;
DROP SEQUENCE IF EXISTS hiring_application_notes_seq;
