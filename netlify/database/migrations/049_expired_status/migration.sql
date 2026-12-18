-- Badger SPILL — the `expired` assignment and practice-attempt status (WF-4, ruled
-- 19 November 2026: "Build the enforcing job — offers expire at their deadline").
--
-- Deadline enforcement closes an assignment as `expired` when its decision deadline passes
-- unanswered or its response deadline passes with nothing submitted, and a practice attempt
-- the same way. The status lists in 001_core predate the state, so both CHECK constraints
-- are widened here — the only change is the one added value in each.
--
-- Numbered 049 because 048 is held by the decline-pause branch (supporter_pauses), which
-- merges alongside this one.
--
-- Safe to run again: dropping and re-adding the same constraint changes nothing.

ALTER TABLE assignments DROP CONSTRAINT IF EXISTS assignments_status_check;
ALTER TABLE assignments ADD CONSTRAINT assignments_status_check CHECK (status IN (
  'proposed','approved','offered','accepted','declined','returned',
  'submitted','revision_requested','approved_response','not_usable','included',
  'cancelled','withdrawn_proposal','held_flagged','dispatch_failed','expired'));

ALTER TABLE practice_attempts DROP CONSTRAINT IF EXISTS practice_attempts_status_check;
ALTER TABLE practice_attempts ADD CONSTRAINT practice_attempts_status_check CHECK (status IN (
  'queued','offered','accepted','declined','submitted','revision_requested',
  'approved','cancelled','dispatch_failed','expired'));
