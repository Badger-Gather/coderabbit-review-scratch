-- Badger SPILL — the Student Supporter application and onboarding forms, on SPILL. 2026-10-08.
--
-- APPLICANTS. Someone who applies on /apply/ is an applicant until they have a Badger Supports Connect
-- account: SPILL then links the two by address (people.mjs) and the person's readiness takes over.
-- An applicant's address is a student's own @wisc.edu address, given to apply; it is never a SPILLer's
-- address and never mixed with case data. One application per address per program year.
--
-- PRIVATE ONBOARDING LINKS. Like the SPILLer's private link: the emailed link carries a random token in
-- the URL fragment; only its hash is stored; opening it starts a short session cookie. A new link is
-- only ever sent to the address on file.
--
-- FORMS. Form wording and questions are content (scope 'forms', drafted and published like website
-- text). Each response keeps the forms version it was answered on. Submitting a form also records a
-- readiness event (source 'spill'), so evidence from a SPILL form and from the old Google Form counts
-- the same way.
--
-- UPLOADS. The onboarding form takes two files (the RRR completion screenshot and the signed
-- agreement). They are kept here, in the database, and shown only to Membership in the portal; the
-- workbooks get the file's name, never the file. A file nobody submitted is swept after a day.

CREATE TABLE IF NOT EXISTS applicants (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                TEXT NOT NULL UNIQUE,              -- shown to staff and in the workbook: AP-XXXXXXXX
  program_year       TEXT NOT NULL REFERENCES program_years(label),
  email              TEXT NOT NULL,                     -- lowercased; the address the private link goes to
  name               TEXT NOT NULL,
  pronouns           TEXT NOT NULL DEFAULT '',
  phone              TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'applied'
                       CHECK (status IN ('applied','invited','declined','withdrawn')),
  person_id          UUID REFERENCES people(id),        -- set once a Connect account with this address exists
  training_event_id  TEXT,                              -- the intranet event id chosen (NULL: none of these work)
  training_event     JSONB,                             -- what that session was when chosen {name,date,start,end,location,startUtc,endUtc}
  attendance         TEXT NOT NULL DEFAULT 'rsvp' CHECK (attendance IN ('rsvp','attended','no_show')),
  attended_at        TIMESTAMPTZ,
  email_confirmed_at TIMESTAMPTZ,                       -- first time the private link was opened
  decided_by         UUID REFERENCES people(id),
  decided_at         TIMESTAMPTZ,
  decision_note      TEXT NOT NULL DEFAULT '',
  is_test            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_year, email)
);
CREATE INDEX IF NOT EXISTS applicants_email ON applicants (lower(email));
CREATE INDEX IF NOT EXISTS applicants_session ON applicants (training_event_id);

-- Private onboarding links (kind 'link', emailed) and the sessions they open (kind 'session', cookie).
CREATE TABLE IF NOT EXISTS applicant_tokens (
  token_hash         TEXT PRIMARY KEY,
  applicant_id       UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  kind               TEXT NOT NULL CHECK (kind IN ('link','session')),
  reason             TEXT NOT NULL DEFAULT '',
  expires_at         TIMESTAMPTZ NOT NULL,
  revoked_at         TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS applicant_tokens_applicant ON applicant_tokens (applicant_id, kind, created_at DESC);

-- What happened to an application, for the staff timeline. Details never hold answers.
CREATE TABLE IF NOT EXISTS applicant_events (
  id                 BIGSERIAL PRIMARY KEY,
  applicant_id       UUID NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind               TEXT NOT NULL,
  actor_id           UUID REFERENCES people(id),
  details            JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS applicant_events_applicant ON applicant_events (applicant_id, at);

-- Every submitted form. Exactly one of applicant_id / person_id says who sent it (a signed-in
-- supporter renewing their forms has no application this year).
CREATE TABLE IF NOT EXISTS form_responses (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_ref       TEXT NOT NULL UNIQUE,              -- shown to staff and in the spreadsheet: F-XXXXXXXXXX
  form_key           TEXT NOT NULL,
  forms_version      INTEGER NOT NULL,                  -- the published forms version it was answered on (0 = built-in)
  program_year       TEXT NOT NULL REFERENCES program_years(label),
  applicant_id       UUID REFERENCES applicants(id) ON DELETE CASCADE,
  person_id          UUID REFERENCES people(id),
  email              TEXT NOT NULL,
  answers            JSONB NOT NULL,
  is_test            BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (applicant_id IS NOT NULL OR person_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS form_responses_form ON form_responses (form_key, submitted_at DESC);
CREATE INDEX IF NOT EXISTS form_responses_applicant ON form_responses (applicant_id, form_key);
CREATE INDEX IF NOT EXISTS form_responses_person ON form_responses (person_id, form_key);

-- Uploaded files, held until the form they belong to is submitted (response_id) or swept.
CREATE TABLE IF NOT EXISTS form_files (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id       UUID REFERENCES applicants(id) ON DELETE CASCADE,
  person_id          UUID REFERENCES people(id),
  form_key           TEXT NOT NULL,
  question_id        TEXT NOT NULL,
  name               TEXT NOT NULL DEFAULT '',
  mime               TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp','image/gif','application/pdf')),
  size               INTEGER NOT NULL,
  sha256             TEXT NOT NULL,
  bytes              BYTEA NOT NULL,
  response_id        UUID REFERENCES form_responses(id) ON DELETE CASCADE,
  is_test            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (applicant_id IS NOT NULL OR person_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS form_files_response ON form_files (response_id);
CREATE INDEX IF NOT EXISTS form_files_unsubmitted ON form_files (created_at) WHERE response_id IS NULL;

-- Forms are a content scope like site, theme and email. Version 1 is empty: the built-in forms
-- (site/shared/forms.mjs) apply until an editor publishes a change.
ALTER TABLE content_versions DROP CONSTRAINT IF EXISTS content_versions_scope_check;
DO $$ BEGIN
  ALTER TABLE content_versions ADD CONSTRAINT content_versions_scope_ck CHECK (scope IN ('site','theme','email','forms'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
INSERT INTO content_versions (scope, version, data, source, note) VALUES ('forms', 1, '{}'::jsonb, 'seed', 'Built-in forms')
  ON CONFLICT (scope, version) DO NOTHING;
INSERT INTO content_heads (scope, version) VALUES ('forms', 1) ON CONFLICT (scope) DO NOTHING;

-- Emails to applicants are addressed by reference too, resolved when the message is claimed.
ALTER TABLE outbound_messages DROP CONSTRAINT IF EXISTS outbound_messages_recipient_kind_check;
DO $$ BEGIN
  ALTER TABLE outbound_messages ADD CONSTRAINT outbound_messages_recipient_kind_ck CHECK (recipient_kind IN ('submitter','person','test','applicant'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Applications start closed. "auto" review invites every applicant to the session they chose; "manual"
-- holds each one for Membership to invite or decline.
INSERT INTO settings (key, value) VALUES
  ('applications.open',             'false'),
  ('applications.review',           '"auto"'),
  ('applications.email_domains',    '["wisc.edu"]'),
  ('applications.link_days',        '120'),
  ('applications.reminder_hours',   '24'),
  ('applications.forms_nudge_days', '7'),
  ('applications.digest',           'true')
ON CONFLICT (key) DO NOTHING;

INSERT INTO spill_schema (id, version) VALUES (1, 7)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
