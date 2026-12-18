-- Badger SPILL — a Student Supporter's question about a SPILL, and its answer. 2026-10-19.
--
-- The owner (19 October 2026): "I want a feature where a student supporter can flag a SPILL if they just have a general
-- question that needs answering, there should be an email template to the coordinator, and a email template when there
-- is response back". It is not the Flag: a flag sends a SPILL to leadership and away from supporters for good. A
-- question leaves the SPILL where it is; the supporter asks from their assignment and reads the answer there
-- (netlify/lib/domain/questions.mjs).
--
-- case_questions   one row per question.
--   assignment_id  the assignment it was asked from; its supporter is the only one who reads the answer.
--   question       what they asked, at most 2000 characters. It may quote the SPILL, so it is kept like a response:
--                  shown in the portal only, never in an email, a log, an audit row or Today.
--   answer         the coordinator's answer, at most 2000 characters, under the same rules.
--   status         open → answered, or withdrawn by the supporter while still open.
--
-- questions.enabled  the switch (Operations › Settings › Questions About a SPILL; the owner, 19 October 2026: "Have this
--                    Q&A feature be something that can be toggled on or off"). On to start. Off stops new questions;
--                    ones already asked can still be answered or withdrawn, so nobody is left waiting.
-- Safe to run again.

CREATE TABLE IF NOT EXISTS case_questions (
  id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id        UUID         NOT NULL REFERENCES cases(id),
  assignment_id  UUID         NOT NULL REFERENCES assignments(id),
  asked_by       UUID         NOT NULL REFERENCES people(id),
  question       TEXT         NOT NULL CHECK (length(question) BETWEEN 1 AND 2000),
  asked_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  status         TEXT         NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'withdrawn')),
  answer         TEXT         CHECK (answer IS NULL OR length(answer) BETWEEN 1 AND 2000),
  answered_by    UUID         REFERENCES people(id),
  answered_at    TIMESTAMPTZ,
  withdrawn_at   TIMESTAMPTZ,
  CONSTRAINT case_questions_answered CHECK ((status = 'answered') = (answer IS NOT NULL AND answered_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS case_questions_case ON case_questions (case_id, asked_at);
CREATE INDEX IF NOT EXISTS case_questions_assignment ON case_questions (assignment_id, asked_at);
CREATE INDEX IF NOT EXISTS case_questions_open ON case_questions (asked_at) WHERE status = 'open';

INSERT INTO settings (key, value) VALUES ('questions.enabled', 'true') ON CONFLICT (key) DO NOTHING;
