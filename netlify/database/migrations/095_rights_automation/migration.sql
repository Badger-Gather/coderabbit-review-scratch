-- 095 · Rights-request automation (the owner's build, 6 December 2026).
--
-- The automation that works a filed rights request (migration 094) end to end:
--
--   rights_jobs — one job per filed request; the request id is the idempotency key, so a
--     request is worked once however many times it is filed or re-run. A job carries its
--     state, a per-step record of non-identifying results (counts, case ids, timestamps —
--     never an address, never words from a SPILL), its attempt count and last error tag,
--     and the seven-day deadline the design sets from the filing time.
--   rights_suppressions — the deletion guard: one row per erased address holding ONLY a
--     keyed hash of the address (HMAC-SHA256 under SPILL_SUPPRESSION_KEY, a dedicated
--     secret held in the environment, apart from this table), the date and the scope.
--     The hash cannot be read back to an address; it exists so a later import, sync or
--     restore can test a candidate address and refuse to recreate what a person had
--     erased. It is checked only on those paths and never blocks the person sending a
--     new SPILL. Retention (adopted 6 December 2026 on the suppression-hash legal check):
--     kept for the life of the service, reviewed annually, and deleted if the import
--     and sync paths it guards are retired. The rule is also recorded in
--     docs/CONFIDENTIALITY.md. The record is never called anonymous or deidentified:
--     it is a one-way code SPILL keeps under its own control.
--   rights_deliveries — an access copy's delivery link: the token is kept only as a
--     hash, the address sealed with the identity key, the link good for seven days and
--     spent by its exchange. Delivery is recorded with timestamps only.
--   rights_address_proofs — a correction's proof link for a NEW address: the same shape,
--     bound to the job it proves. Proving the new mailbox is what authorises the re-key.
--
-- Two columns change shape:
--   rights_requests.email_enc / body become nullable: a completed deletion strips its
--     own request (step 7 of the design) once its notice has been sent, leaving the kind,
--     the dates, the case counts and the purge id — nothing that names the person.
--   rights_requests.new_email_enc holds a correction's asked-for new address, sealed,
--     present only when the filer gave one.
--   rights_sessions gains a purpose: 'file' (the 094 session) or 'access' (a delivery
--     session, bound by access_request_id to the one request whose copy it may show).
--
-- Two constraints change:
--   case_messages.kind learns 'submitter_statement': a correction's own words, attached
--     beside the original, labelled and dated; the original is never edited.
--   identity_tombstones.case_id loses its foreign key to cases: a rights deletion
--     removes the case rows themselves, and the tombstone — SPILL ID, purge id, date,
--     and the case id as a value — must outlive the row it guards, so a restore can
--     still match it (identity.mjs › enforceTombstones joins on the value).
--   identity_purges.performed_by becomes nullable: an automated rights purge is
--     performed by the system, and its row says so with origin 'rights_request'
--     (migration 004) instead of naming a person who did not do it.

CREATE TABLE IF NOT EXISTS rights_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES rights_requests(id),
  kind TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued',
  steps JSONB NOT NULL DEFAULT '{}'::jsonb,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ,
  last_error TEXT,
  deadline_at TIMESTAMPTZ NOT NULL,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT rights_jobs_kind_is_a_policy_promise CHECK (kind IN ('access', 'correction', 'deletion')),
  CONSTRAINT rights_jobs_state_is_a_job_state CHECK (state IN ('queued', 'running', 'verifying', 'complete', 'held', 'failed', 'notice_pending'))
);
-- migration-safety: waive index-not-concurrent — the index is built in the same migration that creates the table, so the table is empty when it is built.
CREATE INDEX IF NOT EXISTS rights_jobs_state_idx ON rights_jobs (state, created_at);

CREATE TABLE IF NOT EXISTS rights_suppressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  address_hash TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL DEFAULT 'erasure',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rights_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES rights_requests(id),
  token_hash TEXT NOT NULL UNIQUE,
  email_enc TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  is_test BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS rights_address_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES rights_jobs(id),
  token_hash TEXT NOT NULL UNIQUE,
  new_email_enc TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

ALTER TABLE rights_requests ALTER COLUMN email_enc DROP NOT NULL;
ALTER TABLE rights_requests ALTER COLUMN body DROP NOT NULL;
ALTER TABLE rights_requests ADD COLUMN IF NOT EXISTS new_email_enc TEXT;

ALTER TABLE rights_sessions ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'file';
ALTER TABLE rights_sessions ADD COLUMN IF NOT EXISTS access_request_id UUID REFERENCES rights_requests(id);
ALTER TABLE rights_sessions ADD COLUMN IF NOT EXISTS verification_id UUID;

ALTER TABLE case_messages DROP CONSTRAINT IF EXISTS case_messages_kind_check;
ALTER TABLE case_messages ADD CONSTRAINT case_messages_kind_check
  CHECK (kind IN ('original', 'screened', 'submitter_statement'));

ALTER TABLE identity_tombstones DROP CONSTRAINT IF EXISTS identity_tombstones_case_id_fkey;

ALTER TABLE identity_purges ALTER COLUMN performed_by DROP NOT NULL;
