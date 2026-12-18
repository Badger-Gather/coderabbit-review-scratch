-- Badger SPILL — the AI Policy understanding check: who has passed it.
--
-- Before a Student Supporter can agree to the Badger SPILL AI Policy on SPILL, they answer the
-- check questions (the `policy.ai_check` setting; site/shared/ai-check.mjs) and every answer has
-- to be right. A pass is recorded once per person and policy version — the version matters
-- because an agreement is to one version (017_ai_policy), so a new version asks for the check
-- again. The row carries nothing else: who, which document, which version, when. Safe to run again.

CREATE TABLE IF NOT EXISTS policy_check_passes (
  person_id UUID NOT NULL REFERENCES people(id),
  doc_id    TEXT NOT NULL CHECK (doc_id IN ('spill-ai-use')),
  version   TEXT NOT NULL CHECK (length(version) <= 20),
  passed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (person_id, doc_id, version)
);
