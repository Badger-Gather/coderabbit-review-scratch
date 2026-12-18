-- Badger SPILL — the AI Policy as Connect publishes it, revision by revision (contract §12,
-- policy-revisions-v1, agreed with Connect 5 November 2026, producer built there 9 November 2026).
--
-- SPILL keeps every revision Connect sends, word for word: the body is stored as the exact bytes
-- received (its SHA-256 is the revision id), and a separate current pointer carries Connect's own
-- source order (epoch, sequence), so a stale or reordered answer can never replace the last valid
-- words. Nothing here changes what the portal shows: site/shared/ai-policy.mjs still renders, and a
-- release still updates it; these tables are how SPILL knows whether what it shows is what Connect
-- currently holds. Safe to run again.

CREATE TABLE IF NOT EXISTS policy_document_revisions (
  doc_id      TEXT NOT NULL CHECK (doc_id IN ('spill-ai-use')),
  revision    TEXT NOT NULL CHECK (revision ~ '^[0-9a-f]{64}$'),
  version     TEXT NOT NULL CHECK (length(version) <= 20),
  body        TEXT NOT NULL,
  minted_at   TIMESTAMPTZ,
  material    BOOLEAN,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (doc_id, revision)
);

CREATE TABLE IF NOT EXISTS policy_document_current (
  doc_id     TEXT PRIMARY KEY CHECK (doc_id IN ('spill-ai-use')),
  revision   TEXT NOT NULL CHECK (revision ~ '^[0-9a-f]{64}$'),
  epoch      TEXT NOT NULL CHECK (epoch ~ '^[0-9a-f]{32}$'),
  sequence   BIGINT NOT NULL CHECK (sequence >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
