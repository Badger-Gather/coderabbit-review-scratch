-- Badger SPILL — the Badger SPILL AI Policy. 2026-10-10.
--
-- The owner's request (10 October 2026): "I also would like all Student Supporters to have to agree to the
-- Badger SPILL AI policy which you can find in the intranet, set it up where if you agree on SPILL it also
-- clears it on the intranet".
--
-- One row each time someone agrees to a version of the policy. Append-only, like the intranet's own
-- acceptances table. intranet_synced_at is set once the intranet has recorded the same agreement
-- (spillPolicyAcceptance, docs/contracts/INTRANET-API.md §12); until then the hourly sync keeps trying.
-- Safe to run again.

CREATE TABLE IF NOT EXISTS policy_acceptances (
  id                 BIGSERIAL PRIMARY KEY,
  person_id          UUID NOT NULL REFERENCES people(id),
  doc_id             TEXT NOT NULL CHECK (doc_id IN ('spill-ai-use')),
  version            TEXT NOT NULL CHECK (length(version) <= 20),
  sha256             TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  accepted_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  intranet_synced_at TIMESTAMPTZ,
  intranet_attempts  INT NOT NULL DEFAULT 0,
  UNIQUE (person_id, doc_id, version)
);
CREATE INDEX IF NOT EXISTS policy_acceptances_unsynced ON policy_acceptances (id) WHERE intranet_synced_at IS NULL;
