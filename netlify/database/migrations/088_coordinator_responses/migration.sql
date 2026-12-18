-- 088 · A response a Coordinator writes themselves carries no assignment.
--
-- A Coordinator holding a case can add a response when too few arrive. That response is
-- not an offer, an acceptance or a deadline: it has no assignment. Until now every
-- response hung off an assignment, so a Coordinator response had nowhere to live.
--
-- This migration gives each response its own case: case_id is copied from the response's
-- assignment and then required, and assignment_id becomes optional so a Coordinator
-- response can stand on the case alone. The source list gains 'coordinator'. A partial
-- unique index keeps one version sequence per case for responses with no assignment;
-- responses with an assignment keep their existing (assignment_id, version) sequence.
--
-- Safe to run again: every step is conditional or a no-op the second time.

ALTER TABLE responses ALTER COLUMN assignment_id DROP NOT NULL;

ALTER TABLE responses ADD COLUMN IF NOT EXISTS case_id UUID REFERENCES cases(id);

UPDATE responses r SET case_id = a.case_id FROM assignments a
 WHERE a.id = r.assignment_id AND r.case_id IS NULL;

ALTER TABLE responses ALTER COLUMN case_id SET NOT NULL;

ALTER TABLE responses DROP CONSTRAINT IF EXISTS responses_source_check;
ALTER TABLE responses ADD CONSTRAINT responses_source_check
  CHECK (source IN ('portal','email','coordinator_edit','coordinator'));

CREATE INDEX IF NOT EXISTS responses_case ON responses (case_id, assignment_id, version);

CREATE UNIQUE INDEX IF NOT EXISTS responses_coordinator_version
  ON responses (case_id, version) WHERE assignment_id IS NULL;
