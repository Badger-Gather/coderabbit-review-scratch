-- Badger SPILL — core schema. 2026-10-07.
--
-- Plain SQL, idempotent (IF NOT EXISTS everywhere), so the platform's deploy-time runner and
-- `npm run migrate` can both apply it without harm. No extensions: gen_random_uuid() is core in
-- PostgreSQL 13+.
--
-- Three rules this schema exists to keep:
--   1. A SPILLer's address never sits in a case, message, response, queue or audit table. It lives
--      only in identity.submitter_identities, encrypted with a key the database does not hold.
--   2. Every workflow transition happens in the backend, inside one transaction, against a row
--      locked FOR UPDATE, and leaves an append-only event. Sheets are reports.
--   3. Anything that can be sent is sent at most once: every outbound row carries a unique
--      dedupe key, and every claim is a lease with an attempt history.

CREATE SCHEMA IF NOT EXISTS identity;

-- ---------------------------------------------------------------------------------------------
-- Schema version: the API refuses to serve when the database is older than the code expects.
CREATE TABLE IF NOT EXISTS spill_schema (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  version     INTEGER NOT NULL,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------------------------
-- People. One row per intranet account SPILL knows about, keyed internally by a UUID and linked
-- to the intranet by its opaque, immutable subject. An address change updates this row; it never
-- creates a second person.
CREATE TABLE IF NOT EXISTS people (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intranet_subject  TEXT UNIQUE,                     -- NULL only for fixtures created before a feed link
  email             TEXT NOT NULL,                   -- current primary address (supporter/staff, never a SPILLer)
  aliases           TEXT[] NOT NULL DEFAULT '{}',
  name              TEXT NOT NULL DEFAULT '',
  preferred_name    TEXT NOT NULL DEFAULT '',
  pronouns          TEXT NOT NULL DEFAULT '',
  intranet_active   BOOLEAN NOT NULL DEFAULT FALSE,
  intranet_roles    TEXT[] NOT NULL DEFAULT '{}',    -- labels exactly as the intranet sent them
  removed_from_spill BOOLEAN NOT NULL DEFAULT FALSE,
  profile_version   TEXT NOT NULL DEFAULT '',
  synced_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS people_email_uq ON people (lower(email));
CREATE INDEX IF NOT EXISTS people_aliases_gin ON people USING GIN (aliases);

-- Confidential roles (Response Coordinator, Backup, Leadership Reviewer, Identity Purge) are
-- usable only once confirmed inside SPILL by an existing holder (or the one-time bootstrap), so an
-- intranet administrator cannot grant themselves case access silently. Revocation is immediate.
CREATE TABLE IF NOT EXISTS role_confirmations (
  person_id     UUID NOT NULL REFERENCES people(id),
  role          TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('pending','confirmed','declined','revoked')),
  observed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_by    UUID REFERENCES people(id),
  decided_at    TIMESTAMPTZ,
  note          TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (person_id, role)
);

-- Staff (intranet-authenticated) sessions. Only the SHA-256 of the cookie is stored.
CREATE TABLE IF NOT EXISTS staff_sessions (
  token_hash     TEXT PRIMARY KEY,
  person_id      UUID NOT NULL REFERENCES people(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL,
  validated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  roles_snapshot TEXT[] NOT NULL DEFAULT '{}',
  revoked_at     TIMESTAMPTZ,
  revoked_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS staff_sessions_person ON staff_sessions (person_id);

-- Pending sign-in round trips (state, PKCE verifier, nonce). Ten-minute life.
CREATE TABLE IF NOT EXISTS auth_requests (
  state_hash     TEXT PRIMARY KEY,
  code_verifier  TEXT NOT NULL,
  nonce          TEXT NOT NULL,
  next_path      TEXT NOT NULL DEFAULT '/portal/',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL,
  used_at        TIMESTAMPTZ
);

-- Workbook commands that could not prove who pressed the button wait here for the coordinator
-- to confirm in the portal after signing in.
CREATE TABLE IF NOT EXISTS pending_commands (
  command_id     TEXT PRIMARY KEY,
  kind           TEXT NOT NULL,
  payload        JSONB NOT NULL,
  claimed_email  TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL,
  confirmed_by   UUID REFERENCES people(id),
  confirmed_at   TIMESTAMPTZ,
  result         JSONB
);

-- Idempotent command results (workbook commands, portal double-presses).
CREATE TABLE IF NOT EXISTS command_results (
  command_id   TEXT PRIMARY KEY,
  kind         TEXT NOT NULL,
  actor_id     UUID REFERENCES people(id),
  result       JSONB NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------------------------
-- Settings. Operational values are versioned; every change is recorded with its author.
CREATE TABLE IF NOT EXISTS settings (
  key          TEXT PRIMARY KEY,
  value        JSONB NOT NULL,
  version      INTEGER NOT NULL DEFAULT 1,
  updated_by   UUID REFERENCES people(id),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS settings_history (
  id           BIGSERIAL PRIMARY KEY,
  key          TEXT NOT NULL,
  value        JSONB NOT NULL,
  version      INTEGER NOT NULL,
  updated_by   UUID REFERENCES people(id),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason       TEXT NOT NULL DEFAULT ''
);

-- Deadline policies are immutable versions. Every assignment and practice attempt records the
-- version it was given, so a later settings edit never moves an existing deadline.
CREATE TABLE IF NOT EXISTS deadline_policies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version           INTEGER NOT NULL UNIQUE,
  decision_hours    INTEGER NOT NULL CHECK (decision_hours BETWEEN 1 AND 168),
  standard_hours    INTEGER NOT NULL CHECK (standard_hours BETWEEN 1 AND 336),
  overnight_hours   INTEGER NOT NULL CHECK (overnight_hours BETWEEN 1 AND 336),
  finals_hours      INTEGER NOT NULL CHECK (finals_hours BETWEEN 1 AND 336),
  overnight_start   INTEGER NOT NULL CHECK (overnight_start BETWEEN 0 AND 23),
  overnight_end     INTEGER NOT NULL CHECK (overnight_end BETWEEN 0 AND 24),
  time_zone         TEXT NOT NULL,
  created_by        UUID REFERENCES people(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note              TEXT NOT NULL DEFAULT ''
);

-- Display-ID sequences. Allocation is one UPDATE … RETURNING, so two intakes can never share an ID.
CREATE TABLE IF NOT EXISTS id_sequences (
  name         TEXT PRIMARY KEY,
  format       TEXT NOT NULL,
  next_value   BIGINT NOT NULL CHECK (next_value >= 1),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Program years. Evidence counts toward the year whose start is at or before it happened.
CREATE TABLE IF NOT EXISTS program_years (
  label        TEXT PRIMARY KEY,               -- '2026-27'
  starts_at    TIMESTAMPTZ NOT NULL,
  is_current   BOOLEAN NOT NULL DEFAULT FALSE,
  started_by   UUID REFERENCES people(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS program_years_one_current ON program_years (is_current) WHERE is_current;

-- ---------------------------------------------------------------------------------------------
-- Supporters, readiness and membership.

CREATE TABLE IF NOT EXISTS supporters (
  person_id       UUID PRIMARY KEY REFERENCES people(id),
  ssid            TEXT NOT NULL UNIQUE,          -- permanent: '#1001'
  activated_at    TIMESTAMPTZ NOT NULL,
  activated_by    UUID REFERENCES people(id),
  original_application_at TIMESTAMPTZ,
  original_training_at    TIMESTAMPTZ,
  permanent_status TEXT NOT NULL DEFAULT 'Current',
  record_status   TEXT NOT NULL DEFAULT 'Active' CHECK (record_status IN ('Active','Inactive','Test')),
  legacy_source   TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supporter_years (
  person_id        UUID NOT NULL REFERENCES people(id),
  program_year     TEXT NOT NULL REFERENCES program_years(label),
  participation    TEXT NOT NULL DEFAULT 'New' CHECK (participation IN ('New','Returning')),
  annual_status    TEXT NOT NULL DEFAULT 'Onboarding'
                   CHECK (annual_status IN ('Onboarding','Renewal Required','Active','Inactive','Withdrawn')),
  availability     TEXT NOT NULL DEFAULT 'Unavailable' CHECK (availability IN ('Available','Unavailable')),
  requirements     JSONB NOT NULL DEFAULT '{}'::jsonb,   -- {training:true, agreement:true, ...}
  activated_at     TIMESTAMPTZ,
  activated_by     UUID REFERENCES people(id),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (person_id, program_year)
);

-- Readiness evidence arrives as dated events (forms, training check-in, practice approval).
-- source_event_id is unique, so a retried sync can never apply an event twice.
CREATE TABLE IF NOT EXISTS readiness_events (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_event_id  TEXT NOT NULL UNIQUE,
  person_id        UUID REFERENCES people(id),          -- NULL while held for an unlinked address
  email            TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('application','training_attendance','agreement','rrr',
                     'topic_form','resource_form','onboarding_form','practice_approved')),
  value            BOOLEAN NOT NULL DEFAULT TRUE,
  occurred_at      TIMESTAMPTZ NOT NULL,
  detail           JSONB NOT NULL DEFAULT '{}'::jsonb,
  source           TEXT NOT NULL,                       -- 'workbook' | 'portal' | 'migration'
  received_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  applied_at       TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS readiness_events_person ON readiness_events (person_id, kind, occurred_at DESC);
CREATE INDEX IF NOT EXISTS readiness_events_unlinked ON readiness_events (lower(email)) WHERE person_id IS NULL;

CREATE TABLE IF NOT EXISTS topics (
  key          TEXT PRIMARY KEY,
  label        TEXT NOT NULL,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order   INTEGER NOT NULL DEFAULT 100,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Topic comfort from the Coverage & Comfort form, latest per person and topic.
CREATE TABLE IF NOT EXISTS topic_comfort (
  person_id        UUID NOT NULL REFERENCES people(id),
  topic_key        TEXT NOT NULL REFERENCES topics(key),
  score            INTEGER NOT NULL,
  response         TEXT NOT NULL,
  effective_at     TIMESTAMPTZ NOT NULL,
  source_event_id  TEXT NOT NULL,
  PRIMARY KEY (person_id, topic_key)
);

-- ---------------------------------------------------------------------------------------------
-- Cases. No address column, by design.

CREATE TABLE IF NOT EXISTS cases (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spill_id           TEXT NOT NULL UNIQUE,
  program_year       TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN (
                       'awaiting_screening','cleared','flagged','package_approved','sending',
                       'sent','delivery_problem','closed','closed_flagged')),
  received_at        TIMESTAMPTZ NOT NULL,
  submitter_ref      TEXT NOT NULL,                 -- HMAC(key, per-case salt ‖ address); see identity.mjs
  urgency            TEXT,
  primary_topic      TEXT REFERENCES topics(key),
  secondary_topic    TEXT REFERENCES topics(key),
  screened_at        TIMESTAMPTZ,
  screened_by        UUID REFERENCES people(id),
  flagged_at         TIMESTAMPTZ,
  flagged_by         UUID REFERENCES people(id),
  current_coordinator UUID REFERENCES people(id),
  coordinator_since  TIMESTAMPTZ,
  final_approved_at  TIMESTAMPTZ,
  final_sent_at      TIMESTAMPTZ,
  closed_at          TIMESTAMPTZ,
  identity_purged    BOOLEAN NOT NULL DEFAULT FALSE,
  legacy             BOOLEAN NOT NULL DEFAULT FALSE,  -- migrated metadata-only record
  is_test            BOOLEAN NOT NULL DEFAULT FALSE,  -- fictional test SPILL created by an operator
  version            INTEGER NOT NULL DEFAULT 1,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cases_status ON cases (status, received_at);

-- Message versions: the original (immutable) and screened versions prepared for supporters.
CREATE TABLE IF NOT EXISTS case_messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id      UUID NOT NULL REFERENCES cases(id),
  kind         TEXT NOT NULL CHECK (kind IN ('original','screened')),
  version      INTEGER NOT NULL,
  body         TEXT NOT NULL,
  reviewed_for_identifiers BOOLEAN NOT NULL DEFAULT FALSE,
  created_by   UUID REFERENCES people(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, kind, version)
);

-- Append-only case history. `details` never carries an address or message text.
CREATE TABLE IF NOT EXISTS case_events (
  id           BIGSERIAL PRIMARY KEY,
  case_id      UUID NOT NULL REFERENCES cases(id),
  event        TEXT NOT NULL,
  actor_id     UUID REFERENCES people(id),
  actor_kind   TEXT NOT NULL DEFAULT 'person',      -- person | system | service | recipient
  at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  details      JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS case_events_case ON case_events (case_id, id);

-- Intake idempotency: a retried submission (same client nonce) or an identical double press
-- inside the dedupe window returns the first receipt instead of a second case.
CREATE TABLE IF NOT EXISTS intake_receipts (
  nonce_hash   TEXT PRIMARY KEY,
  case_id      UUID NOT NULL REFERENCES cases(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS intake_dedupe (
  content_hash TEXT PRIMARY KEY,                     -- HMAC of address+message, kept one day
  case_id      UUID NOT NULL REFERENCES cases(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------------------------
-- Identity. Separate schema; the address is AES-256-GCM ciphertext under a key held only in the
-- environment. A per-case random salt makes submitter_ref useless as a cross-case fingerprint.
CREATE TABLE IF NOT EXISTS identity.submitter_identities (
  case_id        UUID PRIMARY KEY REFERENCES cases(id),
  submitter_ref  TEXT NOT NULL,
  salt           TEXT,
  email_enc      TEXT,
  enc_key_version TEXT,
  hmac_key_version TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  purged_at      TIMESTAMPTZ,
  CHECK ((purged_at IS NULL AND email_enc IS NOT NULL AND salt IS NOT NULL)
      OR (purged_at IS NOT NULL AND email_enc IS NULL AND salt IS NULL))
);

-- Purge records are non-identifying and permanent. A tombstone row stops any sync, import or
-- restore from recreating a purged mapping.
CREATE TABLE IF NOT EXISTS identity_purges (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  performed_by  UUID NOT NULL REFERENCES people(id),
  performed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  selection     JSONB NOT NULL,                  -- the filter shown in the preview
  case_count    INTEGER NOT NULL,
  preview_hash  TEXT NOT NULL,
  links_policy  TEXT NOT NULL DEFAULT 'revoke',
  note          TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS identity_tombstones (
  case_id       UUID PRIMARY KEY REFERENCES cases(id),
  purge_id      UUID NOT NULL REFERENCES identity_purges(id),
  spill_id      TEXT NOT NULL,
  purged_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Leadership reveal of a submitter address: who, which case, when. Never the address.
CREATE TABLE IF NOT EXISTS identity_reveals (
  id            BIGSERIAL PRIMARY KEY,
  case_id       UUID NOT NULL REFERENCES cases(id),
  revealed_by   UUID NOT NULL REFERENCES people(id),
  role          TEXT NOT NULL,
  at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  outcome       TEXT NOT NULL                      -- 'shown' | 'purged' | 'refused'
);

-- ---------------------------------------------------------------------------------------------
-- Assignments (live cases). Replacement and override create new linked rows; nothing is rewritten.

CREATE TABLE IF NOT EXISTS assignments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id       TEXT NOT NULL UNIQUE,
  case_id             UUID NOT NULL REFERENCES cases(id),
  person_id           UUID NOT NULL REFERENCES people(id),
  ssid                TEXT NOT NULL,
  slot                INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 20),
  type                TEXT NOT NULL CHECK (type IN ('Initial','Alternate','Replacement','Manual Override')),
  replaces_id         UUID REFERENCES assignments(id),
  status              TEXT NOT NULL CHECK (status IN (
                        'proposed','approved','offered','accepted','declined','returned',
                        'submitted','revision_requested','approved_response','not_usable','included',
                        'cancelled','withdrawn_proposal','held_flagged','dispatch_failed')),
  rank                INTEGER,
  match_reasons       JSONB NOT NULL DEFAULT '{}'::jsonb,
  proposed_by         UUID REFERENCES people(id),
  proposed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by         UUID REFERENCES people(id),
  approved_at         TIMESTAMPTZ,
  policy_id           UUID REFERENCES deadline_policies(id),
  decision_hours      INTEGER,
  response_hours      INTEGER,                    -- frozen at first dispatch
  window_kind         TEXT CHECK (window_kind IN ('standard','overnight','finals')),
  window_selected_at  TIMESTAMPTZ,
  offer_sent_at       TIMESTAMPTZ,                -- provider acceptance of the offer; starts the decision clock
  decision_due_at     TIMESTAMPTZ,
  accepted_at         TIMESTAMPTZ,                -- starts the response clock
  response_due_at     TIMESTAMPTZ,
  declined_at         TIMESTAMPTZ,
  returned_at         TIMESTAMPTZ,
  closed_at           TIMESTAMPTZ,
  deadline_changes    JSONB NOT NULL DEFAULT '[]'::jsonb,
  reply_token         TEXT NOT NULL UNIQUE,       -- correlation token for email replies
  version             INTEGER NOT NULL DEFAULT 1,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assignments_case ON assignments (case_id, slot);
CREATE INDEX IF NOT EXISTS assignments_person ON assignments (person_id, status);
-- One person, one live assignment history per case (a declined supporter is not re-offered).
CREATE UNIQUE INDEX IF NOT EXISTS assignments_case_person_uq ON assignments (case_id, person_id)
  WHERE status NOT IN ('withdrawn_proposal');

-- Response versions, from the portal or imported from email. One history per assignment.
CREATE TABLE IF NOT EXISTS responses (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id    UUID NOT NULL REFERENCES assignments(id),
  version          INTEGER NOT NULL,
  body             TEXT NOT NULL,
  source           TEXT NOT NULL CHECK (source IN ('portal','email','coordinator_edit')),
  inbound_id       UUID,
  submitted_by     UUID REFERENCES people(id),
  submitted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  late             BOOLEAN NOT NULL DEFAULT FALSE,
  review_status    TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN
                     ('pending','revision_requested','approved','not_usable','superseded')),
  reviewed_by      UUID REFERENCES people(id),
  reviewed_at      TIMESTAMPTZ,
  review_note      TEXT NOT NULL DEFAULT '',
  UNIQUE (assignment_id, version)
);

-- Portal drafts (server-side, never browser storage).
CREATE TABLE IF NOT EXISTS response_drafts (
  assignment_id    UUID PRIMARY KEY REFERENCES assignments(id),
  body             TEXT NOT NULL,
  revision         INTEGER NOT NULL DEFAULT 1,
  updated_by       UUID REFERENCES people(id),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A supporter's resource recommendations for one assignment, versioned as a set.
CREATE TABLE IF NOT EXISTS recommendation_sets (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id    UUID REFERENCES assignments(id),
  practice_attempt_id UUID,
  version          INTEGER NOT NULL,
  items            JSONB NOT NULL,     -- [{resourceId, revision, note}]
  created_by       UUID REFERENCES people(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS recommendation_sets_asg ON recommendation_sets (assignment_id, version) WHERE assignment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS recommendation_sets_prc ON recommendation_sets (practice_attempt_id, version) WHERE practice_attempt_id IS NOT NULL;

-- Final packages: exactly three approved responses plus resources, bound to a content hash.
CREATE TABLE IF NOT EXISTS final_packages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id           UUID NOT NULL REFERENCES cases(id),
  version           INTEGER NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('draft','approved','superseded','queued','sent','correction')),
  response_ids      UUID[] NOT NULL,
  resources         JSONB NOT NULL DEFAULT '[]'::jsonb,   -- ordered snapshots [{resourceId, revision, snapshot, note}]
  coordinator_note  TEXT NOT NULL DEFAULT '',
  site_version      INTEGER,
  email_version     INTEGER,
  theme_version     INTEGER,
  content_hash      TEXT NOT NULL,
  created_by        UUID REFERENCES people(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by       UUID REFERENCES people(id),
  approved_at       TIMESTAMPTZ,
  approved_hash     TEXT,
  UNIQUE (case_id, version)
);
-- One delivered final package per case, unless a reviewed correction is recorded.
CREATE UNIQUE INDEX IF NOT EXISTS final_packages_one_sent ON final_packages (case_id) WHERE status IN ('queued','sent');

-- ---------------------------------------------------------------------------------------------
-- Leadership review of flagged cases.

CREATE TABLE IF NOT EXISTS leadership_reviews (
  case_id            UUID PRIMARY KEY REFERENCES cases(id),
  flag_reason        TEXT NOT NULL,
  flagged_by         UUID NOT NULL REFERENCES people(id),
  flagged_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  urgency            TEXT,
  assigned_reviewer  UUID REFERENCES people(id),
  consult_status     TEXT NOT NULL DEFAULT 'not_started'
                     CHECK (consult_status IN ('not_started','in_progress','completed','not_needed')),
  consult_at         TIMESTAMPTZ,
  consult_contact    TEXT NOT NULL DEFAULT '',
  consult_outcome    TEXT NOT NULL DEFAULT '',
  soc_status         TEXT NOT NULL DEFAULT 'not_started'
                     CHECK (soc_status IN ('not_started','link_opened','submitted_confirmed','not_needed')),
  soc_recorded_by    UUID REFERENCES people(id),
  soc_recorded_at    TIMESTAMPTZ,
  soc_note           TEXT NOT NULL DEFAULT '',
  disposition        TEXT,
  disposition_note   TEXT NOT NULL DEFAULT '',
  closed_by          UUID REFERENCES people(id),
  closed_at          TIMESTAMPTZ,
  version            INTEGER NOT NULL DEFAULT 1
);

-- ---------------------------------------------------------------------------------------------
-- Recipient (SPILLer) private access. Tokens and sessions are stored only as hashes.

CREATE TABLE IF NOT EXISTS recipient_invitations (
  token_hash     TEXT PRIMARY KEY,
  case_id        UUID NOT NULL REFERENCES cases(id),
  package_id     UUID NOT NULL REFERENCES final_packages(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL,
  revoked_at     TIMESTAMPTZ,
  reason         TEXT NOT NULL DEFAULT 'final_delivery'
);
CREATE TABLE IF NOT EXISTS recipient_sessions (
  token_hash     TEXT PRIMARY KEY,
  case_id        UUID NOT NULL REFERENCES cases(id),
  package_id     UUID NOT NULL REFERENCES final_packages(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL,
  revoked_at     TIMESTAMPTZ
);

-- Replies and other mail that needs a coordinator (SPILLer replies after delivery, flagged-case mail).
CREATE TABLE IF NOT EXISTS triage_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id        UUID REFERENCES cases(id),
  kind           TEXT NOT NULL CHECK (kind IN ('recipient_reply','flagged_case_mail','intake_dispute','other')),
  inbound_id     UUID,
  body           TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
  restricted     BOOLEAN NOT NULL DEFAULT FALSE,   -- flagged cases: leadership + coordinators only
  assigned_to    UUID REFERENCES people(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_by    UUID REFERENCES people(id),
  resolved_at    TIMESTAMPTZ,
  resolution     TEXT NOT NULL DEFAULT ''
);

-- ---------------------------------------------------------------------------------------------
-- Practice SPILLs. Separate from live cases so they never consume live sequences or metrics.

CREATE TABLE IF NOT EXISTS practice_scenarios (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS practice_scenario_versions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id  UUID NOT NULL REFERENCES practice_scenarios(id),
  version      INTEGER NOT NULL,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  intro        TEXT NOT NULL,
  topics       TEXT[] NOT NULL DEFAULT '{}',
  published    BOOLEAN NOT NULL DEFAULT FALSE,
  created_by   UUID REFERENCES people(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scenario_id, version)
);

CREATE TABLE IF NOT EXISTS practice_attempts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id         TEXT NOT NULL UNIQUE,
  person_id           UUID NOT NULL REFERENCES people(id),
  scenario_version_id UUID NOT NULL REFERENCES practice_scenario_versions(id),
  reviewer_id         UUID NOT NULL REFERENCES people(id),
  requested_by        UUID NOT NULL REFERENCES people(id),
  command_id          TEXT,
  previous_attempt_id UUID REFERENCES practice_attempts(id),
  program_year        TEXT NOT NULL,
  status              TEXT NOT NULL CHECK (status IN (
                        'queued','offered','accepted','declined','submitted','revision_requested',
                        'approved','cancelled','dispatch_failed')),
  policy_id           UUID NOT NULL REFERENCES deadline_policies(id),
  decision_hours      INTEGER NOT NULL,
  response_hours      INTEGER,
  window_kind         TEXT,
  window_selected_at  TIMESTAMPTZ,
  offer_sent_at       TIMESTAMPTZ,
  decision_due_at     TIMESTAMPTZ,
  accepted_at         TIMESTAMPTZ,
  response_due_at     TIMESTAMPTZ,
  declined_at         TIMESTAMPTZ,
  approved_at         TIMESTAMPTZ,
  approved_by         UUID REFERENCES people(id),
  reply_token         TEXT NOT NULL UNIQUE,
  version             INTEGER NOT NULL DEFAULT 1,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- One open practice attempt per person at a time.
CREATE UNIQUE INDEX IF NOT EXISTS practice_one_open ON practice_attempts (person_id)
  WHERE status IN ('queued','offered','accepted','submitted','revision_requested');

CREATE TABLE IF NOT EXISTS practice_responses (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id        UUID NOT NULL REFERENCES practice_attempts(id),
  version           INTEGER NOT NULL,
  body              TEXT NOT NULL,
  source            TEXT NOT NULL CHECK (source IN ('portal','email')),
  inbound_id        UUID,
  submitted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attempt_id, version)
);
CREATE TABLE IF NOT EXISTS practice_drafts (
  attempt_id        UUID PRIMARY KEY REFERENCES practice_attempts(id),
  body              TEXT NOT NULL,
  revision          INTEGER NOT NULL DEFAULT 1,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS practice_feedback (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id        UUID NOT NULL REFERENCES practice_attempts(id),
  response_id       UUID NOT NULL REFERENCES practice_responses(id),
  decision          TEXT NOT NULL CHECK (decision IN ('revise','approve')),
  feedback          TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved_sent','discarded')),
  written_by        UUID NOT NULL REFERENCES people(id),
  approved_by       UUID REFERENCES people(id),
  approved_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------------------------
-- Outbound mail. Durable queue with leases, attempts and dedupe. No recipient address is stored:
-- `recipient_kind` + `recipient_ref` are resolved at claim time.

CREATE TABLE IF NOT EXISTS outbound_messages (
  id               TEXT PRIMARY KEY,                -- 'OM-' + 10 chars, printed in the message
  dedupe_key       TEXT NOT NULL UNIQUE,
  kind             TEXT NOT NULL,
  template_key     TEXT NOT NULL,
  case_id          UUID REFERENCES cases(id),
  assignment_id    UUID REFERENCES assignments(id),
  practice_attempt_id UUID REFERENCES practice_attempts(id),
  package_id       UUID REFERENCES final_packages(id),
  recipient_kind   TEXT NOT NULL CHECK (recipient_kind IN ('submitter','person','test')),
  recipient_ref    TEXT NOT NULL,                   -- case id | person id | test recipient key
  render_spec      JSONB NOT NULL,                  -- {vars, data}: what the template is filled with
  subject          TEXT,                            -- rendered at claim time from the pinned versions
  preheader        TEXT NOT NULL DEFAULT '',
  html             TEXT,
  text_body        TEXT,
  rendered_at      TIMESTAMPTZ,
  reply_token      TEXT NOT NULL,
  thread_hint      TEXT,
  email_version    INTEGER,
  theme_version    INTEGER,
  status           TEXT NOT NULL CHECK (status IN ('queued','claimed','sent','failed','uncertain',
                                                    'suppressed','cancelled','held')),
  not_before       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts         INTEGER NOT NULL DEFAULT 0,
  lease_until      TIMESTAMPTZ,
  last_error       TEXT NOT NULL DEFAULT '',
  suppressed_reason TEXT NOT NULL DEFAULT '',
  provider_message_id TEXT,
  provider_thread_id  TEXT,
  rfc_message_id   TEXT,
  sent_at          TIMESTAMPTZ,                      -- provider acceptance, not delivery
  delivery_status  TEXT NOT NULL DEFAULT 'unknown' CHECK (delivery_status IN ('unknown','bounced','delayed')),
  delivery_detail  TEXT NOT NULL DEFAULT '',
  is_test          BOOLEAN NOT NULL DEFAULT FALSE,
  created_by       UUID REFERENCES people(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS outbound_ready ON outbound_messages (status, not_before);
CREATE INDEX IF NOT EXISTS outbound_case ON outbound_messages (case_id);
CREATE INDEX IF NOT EXISTS outbound_reply_token ON outbound_messages (reply_token);

CREATE TABLE IF NOT EXISTS outbound_attempts (
  id               BIGSERIAL PRIMARY KEY,
  message_id       TEXT NOT NULL REFERENCES outbound_messages(id),
  attempt          INTEGER NOT NULL,
  claimed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  worker           TEXT NOT NULL DEFAULT '',
  outcome          TEXT CHECK (outcome IN ('sent','failed','uncertain','expired','reconciled_sent','reconciled_unsent')),
  finished_at      TIMESTAMPTZ,
  error            TEXT NOT NULL DEFAULT '',
  UNIQUE (message_id, attempt)
);

-- Inbound mail from the shared mailbox, filed by the backend. Raw SPILLer addresses are never
-- stored; `from_kind` says what the sender was matched as.
CREATE TABLE IF NOT EXISTS inbound_messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_message_id TEXT NOT NULL UNIQUE,
  provider_thread_id  TEXT,
  rfc_message_id   TEXT,
  received_at      TIMESTAMPTZ NOT NULL,
  subject          TEXT NOT NULL DEFAULT '',
  from_kind        TEXT NOT NULL CHECK (from_kind IN ('supporter','trainee','recipient','unknown','staff','system')),
  from_person_id   UUID REFERENCES people(id),
  case_id          UUID REFERENCES cases(id),
  assignment_id    UUID REFERENCES assignments(id),
  practice_attempt_id UUID REFERENCES practice_attempts(id),
  outbound_id      TEXT REFERENCES outbound_messages(id),
  correlation      JSONB NOT NULL DEFAULT '{}'::jsonb,
  auth_result      TEXT NOT NULL DEFAULT '',
  body_text        TEXT NOT NULL DEFAULT '',   -- extracted reply (quoted chains removed); kept for review
  classification   TEXT NOT NULL,
  status           TEXT NOT NULL CHECK (status IN ('imported','exception','triage','ignored','duplicate','resolved')),
  reason           TEXT NOT NULL DEFAULT '',
  resolved_by      UUID REFERENCES people(id),
  resolved_at      TIMESTAMPTZ,
  resolution       TEXT NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS inbound_status ON inbound_messages (status, received_at);

-- ---------------------------------------------------------------------------------------------
-- Resource catalog snapshots from the intranet export.

CREATE TABLE IF NOT EXISTS resource_snapshots (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_version   TEXT NOT NULL,
  schema_version    INTEGER NOT NULL,
  source_updated_at TIMESTAMPTZ,
  publication       JSONB NOT NULL DEFAULT '{}'::jsonb,
  item_count        INTEGER NOT NULL,
  fetched_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_current        BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX IF NOT EXISTS resource_snapshots_current ON resource_snapshots (is_current) WHERE is_current;

CREATE TABLE IF NOT EXISTS resource_revisions (
  resource_id       TEXT NOT NULL,
  revision          TEXT NOT NULL,
  data              JSONB NOT NULL,
  first_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (resource_id, revision)
);
CREATE TABLE IF NOT EXISTS resource_items (
  resource_id       TEXT PRIMARY KEY,
  current_revision  TEXT NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('published','withdrawn')),
  first_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at      TIMESTAMPTZ,
  FOREIGN KEY (resource_id, current_revision) REFERENCES resource_revisions(resource_id, revision)
);

-- Explicit, coordinator-maintained mapping from screened SPILL topics to catalog categories.
CREATE TABLE IF NOT EXISTS topic_resource_map (
  topic_key         TEXT NOT NULL REFERENCES topics(key),
  category          TEXT NOT NULL,
  updated_by        UUID REFERENCES people(id),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (topic_key, category)
);

-- ---------------------------------------------------------------------------------------------
-- Content, theme and email templates: drafts, immutable versions, published heads.

CREATE TABLE IF NOT EXISTS content_versions (
  id             BIGSERIAL PRIMARY KEY,
  scope          TEXT NOT NULL CHECK (scope IN ('site','theme','email')),
  version        INTEGER NOT NULL,
  data           JSONB NOT NULL,
  source         TEXT NOT NULL CHECK (source IN ('seed','publish','rollback')),
  based_on       INTEGER,
  note           TEXT NOT NULL DEFAULT '',
  created_by     UUID REFERENCES people(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scope, version)
);
CREATE TABLE IF NOT EXISTS content_heads (
  scope          TEXT PRIMARY KEY,
  version        INTEGER NOT NULL,
  updated_by     UUID REFERENCES people(id),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- One shared draft per scope. `meta` holds, per key, who changed it and the digest of the
-- published value it was based on, so two editors' different keys merge and the same key conflicts.
CREATE TABLE IF NOT EXISTS content_drafts (
  scope          TEXT PRIMARY KEY,
  data           JSONB NOT NULL DEFAULT '{}'::jsonb,
  meta           JSONB NOT NULL DEFAULT '{}'::jsonb,
  revision       INTEGER NOT NULL DEFAULT 0,
  updated_by     UUID REFERENCES people(id),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS content_assets (
  id             TEXT PRIMARY KEY,                 -- sha256 of bytes
  mime           TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp','font/woff2','font/ttf')),
  bytes          BYTEA NOT NULL,
  width          INTEGER,
  height         INTEGER,
  label          TEXT NOT NULL DEFAULT '',
  license_note   TEXT NOT NULL DEFAULT '',
  created_by     UUID REFERENCES people(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------------------------
-- Sheets synchronization outbox. Every backend write that a workbook reports on appends here,
-- in the same transaction, so a report can never miss a committed change.

CREATE TABLE IF NOT EXISTS sync_outbox (
  seq            BIGSERIAL PRIMARY KEY,
  topic          TEXT NOT NULL,
  record_key     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sync_outbox_topic ON sync_outbox (topic, seq);

CREATE TABLE IF NOT EXISTS sync_cursors (
  consumer       TEXT NOT NULL,
  topic          TEXT NOT NULL,
  acked_seq      BIGINT NOT NULL DEFAULT 0,
  acked_at       TIMESTAMPTZ,
  last_pull_at   TIMESTAMPTZ,
  last_errors    JSONB NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY (consumer, topic)
);

-- ---------------------------------------------------------------------------------------------
-- Operations: integration health, rate limits, service nonces, general audit.

CREATE TABLE IF NOT EXISTS integration_status (
  component      TEXT PRIMARY KEY,
  last_success_at TIMESTAMPTZ,
  last_attempt_at TIMESTAMPTZ,
  last_error_at  TIMESTAMPTZ,
  last_error     TEXT NOT NULL DEFAULT '',
  cursor         TEXT,
  details        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS rate_buckets (
  bucket         TEXT NOT NULL,
  window_start   TIMESTAMPTZ NOT NULL,
  count          INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);

CREATE TABLE IF NOT EXISTS service_nonces (
  key_id         TEXT NOT NULL,
  nonce          TEXT NOT NULL,
  seen_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (key_id, nonce)
);

-- General audit: who did what to which record. Non-identifying by construction — the writer in
-- netlify/lib/audit.mjs strips anything that looks like an address and refuses message text.
CREATE TABLE IF NOT EXISTS audit_log (
  id             BIGSERIAL PRIMARY KEY,
  at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id       UUID REFERENCES people(id),
  actor_kind     TEXT NOT NULL DEFAULT 'person',
  action         TEXT NOT NULL,
  target_type    TEXT NOT NULL DEFAULT '',
  target_id      TEXT NOT NULL DEFAULT '',
  outcome        TEXT NOT NULL DEFAULT 'ok',
  details        JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log (at DESC);

INSERT INTO spill_schema (id, version) VALUES (1, 1)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
