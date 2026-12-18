-- Badger SPILL — junk. 2026-10-10.
--
-- The owner's request (10 October 2026): "there needs to be an option to mark a SPILL as junk and skip the
-- steps, build a junk folder, there should be a pop up asking for why it is junk".
--
-- A SPILL still waiting for screening can be marked junk (spam, a test, a duplicate, not a request for
-- support). It skips every step: no supporter sees it, nothing more is sent about it, and it leaves the
-- queues for the Junk tab. Nothing is deleted. It can be put back into screening. A SPILL screened as
-- anything but Non-Urgent can't be junked; it is flagged instead. Safe to run again.

ALTER TABLE cases DROP CONSTRAINT IF EXISTS cases_status_check;
ALTER TABLE cases ADD CONSTRAINT cases_status_check CHECK (status IN (
  'awaiting_screening','cleared','flagged','package_approved','sending',
  'sent','delivery_problem','closed','closed_flagged','junk'));

ALTER TABLE cases ADD COLUMN IF NOT EXISTS junk_reason TEXT CHECK (junk_reason IN ('spam','test','duplicate','not_support','other'));
ALTER TABLE cases ADD COLUMN IF NOT EXISTS junk_note TEXT CHECK (length(junk_note) <= 500);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS junked_at TIMESTAMPTZ;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS junked_by UUID REFERENCES people(id);
