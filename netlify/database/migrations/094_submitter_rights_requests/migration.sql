-- 094 · Submitter rights requests (Privacy Policy §5; the owner's build, 5 December 2026).
--
-- The Privacy Policy promises a submitter can ask to see, correct, or delete what SPILL
-- holds about them. Until now only the identity purge existed in code; there was no way
-- to make the ask. This migration holds the ask's three tables and nothing else:
--
--   rights_verifications — one row per verification link sent. The link's token is kept
--     only as a hash; the address it was sent to is kept sealed with the identity
--     encryption key (lib/identity.mjs › sealSecret), so this table alone names nobody.
--     email_day_ref is a fingerprint that rotates daily (an HMAC over the day and the
--     address): it exists only to cap how many links one address can be sent in a day,
--     and because it changes every day it cannot profile a repeat submitter — the same
--     reason the identity store keeps no reusable fingerprint.
--   rights_sessions — the short session a verified link exchanges for, bound to the one
--     verified address (again sealed). It can file one request, for that address only.
--   rights_requests — a filed request: its kind, the filer's own words, and the verified
--     address, sealed the same way and opened only on the leadership screen that reads
--     these. Who handled it and when are carried on the row, as on concerns. A request
--     changes nothing by itself: seeing and correcting are a person's work, and deleting
--     stays the existing identity purge, run by a person.
--
-- The three kinds are the policy's three promises; the two states are a request waiting
-- and a request handled. Both are held by CHECKs, as the concerns table holds its own.

CREATE TABLE IF NOT EXISTS rights_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  email_enc TEXT NOT NULL,
  email_day_ref TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  is_test BOOLEAN NOT NULL DEFAULT FALSE
);
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE INDEX IF NOT EXISTS rights_verifications_day_idx ON rights_verifications (email_day_ref, created_at);

CREATE TABLE IF NOT EXISTS rights_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  email_enc TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  filed_request_id UUID
);

CREATE TABLE IF NOT EXISTS rights_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  email_enc TEXT NOT NULL,
  filed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'open',
  handled_by UUID REFERENCES people(id),
  handled_at TIMESTAMPTZ,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT rights_requests_kind_is_a_policy_promise CHECK (kind IN ('access', 'correction', 'deletion')),
  CONSTRAINT rights_requests_status_is_open_or_handled CHECK (status IN ('open', 'handled'))
);
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE INDEX IF NOT EXISTS rights_requests_open_idx ON rights_requests (status, filed_at);

-- The queue's recipient kinds are a database check as well as a code list (065, 067): the
-- new 'rights' kind joins it the same way 'platform' did.
ALTER TABLE outbound_messages DROP CONSTRAINT IF EXISTS outbound_messages_recipient_kind_ck;
ALTER TABLE outbound_messages ADD CONSTRAINT outbound_messages_recipient_kind_ck
  CHECK (recipient_kind IN ('submitter','person','test','applicant','subscriber','platform','rights'));
