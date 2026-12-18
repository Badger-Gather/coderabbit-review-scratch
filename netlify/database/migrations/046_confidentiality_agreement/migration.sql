-- Badger SPILL — the confidentiality document joins the AI Policy as a click-to-agree gate
-- (CAIQ decision 28, ruled 15 November 2026).
--
-- Agreements live in policy_acceptances, keyed by doc_id; migration 017 limited doc_id to the AI
-- Policy alone ('spill-ai-use'). This widens the check to admit the confidentiality document
-- ('spill-confidentiality', site/shared/confidentiality.mjs), so a confidentiality agreement is
-- recorded in exactly the AI Policy's shape: who, when, which version, and the hash of the words
-- agreed to. Nothing else changes: the AI Policy's rows, its intranet sync columns, and the
-- one-agreement-per-version uniqueness all stand as they were.
--
-- Safe to run again.

ALTER TABLE policy_acceptances DROP CONSTRAINT IF EXISTS policy_acceptances_doc_id_check;
ALTER TABLE policy_acceptances DROP CONSTRAINT IF EXISTS policy_acceptances_doc_id_check_v2;
ALTER TABLE policy_acceptances ADD CONSTRAINT policy_acceptances_doc_id_check_v2
  CHECK (doc_id IN ('spill-ai-use', 'spill-confidentiality'));
