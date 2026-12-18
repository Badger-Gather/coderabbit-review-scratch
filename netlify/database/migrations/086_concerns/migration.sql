-- 086 · Confidential concerns (Policies draft, Student Supporter Wellbeing and Support
-- Policy, Art. VII.B; Policy Report Appendix G.6).
--
-- A confidential pathway for a Student Supporter or Coordinator to raise a concern
-- about an assignment, a response, or program practices, routed to leadership and
-- never to a Coordinator. One row per filing, carrying the appendix's fields and
-- nothing else: what the concern is about, its description, and the follow-up answer.
--
-- The filer answers the follow-up field with Y, N, or the anonymous option. An
-- anonymous filing stores no identity at all, and the database itself holds that
-- line: the first CHECK refuses an anonymous row that carries a filer or a
-- follow-up answer, and the second refuses a named row with no filer — so the
-- guarantee does not rest on the filing code alone. Two further CHECKs hold the
-- appendix's four about values and the two states at the same level.
--
-- Who filed and when, and who marked the concern handled and when, are carried on
-- the row itself — the platform's record pattern, as on case_questions and the
-- membership records. A filing is never written to the audit log: that log is
-- readable under ops.audit, a Coordinator capability, and even an actor-less row
-- there would name the moment a concern was filed.

CREATE TABLE IF NOT EXISTS concerns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  about TEXT NOT NULL,
  description TEXT NOT NULL,
  follow_up BOOLEAN,
  anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  filed_by UUID REFERENCES people(id),
  filed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'open',
  handled_by UUID REFERENCES people(id),
  handled_at TIMESTAMPTZ,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT concerns_anonymous_carries_no_identity CHECK (NOT anonymous OR (filed_by IS NULL AND follow_up IS NULL)),
  CONSTRAINT concerns_named_carries_a_filer CHECK (anonymous OR filed_by IS NOT NULL),
  CONSTRAINT concerns_about_is_an_appendix_value CHECK (about IN ('assignment', 'response', 'practice', 'other')),
  CONSTRAINT concerns_status_is_open_or_handled CHECK (status IN ('open', 'handled'))
);
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE INDEX IF NOT EXISTS concerns_open_idx ON concerns (status, filed_at);
