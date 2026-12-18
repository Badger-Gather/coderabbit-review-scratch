-- 055 · Leadership Applications and Advancement — the foundation (the owner's build, 21 November
-- 2026; architecture brief ~/workspace/SPILL-LEADERSHIP-APP-ARCHITECTURE-2026-11-21.md).
--
-- Templates for the two positions live in a new content scope, leadership_apps, on the existing
-- immutable versioning (content_versions / content_heads): every edit publishes a new version at
-- once — there is no draft state (the owner's ruling, 21 November 2026). The scope CHECK on
-- content_versions is widened to name it, the way 007 widened it for forms.
--
-- The tables:
--   leadership_interest            a person's expressed interest in a position (person, position,
--                                  date). Turning the toggle off ends the row (ended_at); it is
--                                  never deleted, and a started application draft is separate.
--   leadership_applications        one application. template_version pins the published
--                                  leadership_apps version it was answered on (0 = the built-in
--                                  template), the form_responses pattern. One open application
--                                  per person per position, by partial unique index.
--   leadership_application_events  append-only stage and decision history (the applicant_events
--                                  pattern). Details never hold answers.
--   leadership_application_files   uploads (the form_files pattern): the resume and cover letter,
--                                  and any file question a template adds.
--   leadership_appointments        a confirmed appointment: who confirmed it, when, the effective
--                                  date, the optional record of the appointing authority (the
--                                  owner's ruling of 21 November 2026: a SPILL admin's
--                                  confirmation alone runs the workflow; the fields stay for a
--                                  Board decision reference when one exists), and the Connect
--                                  sync block.
--   leadership_sync_queue          the Connect outbox: one row per appointment update waiting to
--                                  be sent or re-sent, with its attempts and next attempt time, so
--                                  a retry is safe and a failure blocks nothing else.
--
-- Safe to run again: CREATE TABLE / INDEX IF NOT EXISTS and the constraint swap change nothing
-- the second time.

ALTER TABLE content_versions DROP CONSTRAINT IF EXISTS content_versions_scope_ck;
ALTER TABLE content_versions DROP CONSTRAINT IF EXISTS content_versions_scope_check;
DO $$ BEGIN
  ALTER TABLE content_versions ADD CONSTRAINT content_versions_scope_ck
    CHECK (scope IN ('site','theme','email','forms','leadership_apps'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS leadership_interest (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id   UUID NOT NULL REFERENCES people(id),
  position    TEXT NOT NULL CHECK (position IN ('coordinator','associate_director')),
  cycle       TEXT NOT NULL DEFAULT '',
  expressed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at    TIMESTAMPTZ,
  ended_by    UUID REFERENCES people(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS leadership_interest_one_active
  ON leadership_interest (person_id, position) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS leadership_interest_person ON leadership_interest (person_id, expressed_at DESC);

CREATE TABLE IF NOT EXISTS leadership_applications (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id        UUID NOT NULL REFERENCES people(id),
  position         TEXT NOT NULL CHECK (position IN ('coordinator','associate_director')),
  cycle            TEXT NOT NULL DEFAULT '',
  template_version INTEGER NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft','submitted','under_review','recommended','approved',
                                       'declined','returned','withdrawn','appointed')),
  answers          JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at     TIMESTAMPTZ,
  decided_by       UUID REFERENCES people(id),
  decided_at       TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS leadership_applications_one_open
  ON leadership_applications (person_id, position)
  WHERE status IN ('draft','submitted','under_review','recommended','approved','returned');
CREATE INDEX IF NOT EXISTS leadership_applications_person ON leadership_applications (person_id, created_at DESC);
CREATE INDEX IF NOT EXISTS leadership_applications_status ON leadership_applications (position, status, created_at DESC);

-- What happened to an application, for the reviewers' timeline. Details never hold answers.
CREATE TABLE IF NOT EXISTS leadership_application_events (
  id            BIGSERIAL PRIMARY KEY,
  application_id UUID NOT NULL REFERENCES leadership_applications(id) ON DELETE CASCADE,
  at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind          TEXT NOT NULL,
  actor_id      UUID REFERENCES people(id),
  details       JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS leadership_application_events_application
  ON leadership_application_events (application_id, at);

CREATE TABLE IF NOT EXISTS leadership_application_files (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES leadership_applications(id) ON DELETE CASCADE,
  person_id     UUID NOT NULL REFERENCES people(id),
  question_id   TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  mime          TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp','image/gif','application/pdf')),
  size          INTEGER NOT NULL,
  sha256        TEXT NOT NULL,
  bytes         BYTEA NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS leadership_application_files_application
  ON leadership_application_files (application_id, question_id);

CREATE TABLE IF NOT EXISTS leadership_appointments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id   UUID NOT NULL UNIQUE REFERENCES leadership_applications(id),
  person_id        UUID NOT NULL REFERENCES people(id),
  position         TEXT NOT NULL CHECK (position IN ('coordinator','associate_director')),
  authority_body   TEXT NOT NULL DEFAULT '',
  authority_date   DATE,
  authority_ref    TEXT NOT NULL DEFAULT '',
  effective_date   DATE,
  confirmed_by     UUID REFERENCES people(id),
  confirmed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  connect_ref      TEXT NOT NULL DEFAULT '',
  sync_status      TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending','sent','confirmed','failed')),
  sync_attempts    INTEGER NOT NULL DEFAULT 0,
  sync_last_error  TEXT NOT NULL DEFAULT '',
  sync_confirmed_at TIMESTAMPTZ,
  activated_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS leadership_appointments_person ON leadership_appointments (person_id, created_at DESC);

-- The application names its appointment (the appointments table names the application).
ALTER TABLE leadership_applications ADD COLUMN IF NOT EXISTS appointment_id UUID;
DO $$ BEGIN
  ALTER TABLE leadership_applications ADD CONSTRAINT leadership_applications_appointment_fk
    FOREIGN KEY (appointment_id) REFERENCES leadership_appointments(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS leadership_sync_queue (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES leadership_appointments(id) ON DELETE CASCADE,
  person_id      UUID NOT NULL REFERENCES people(id),
  subject        TEXT NOT NULL DEFAULT '',       -- the person's Connect sub: the only key the sync uses
  payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','confirmed','failed')),
  attempts       INTEGER NOT NULL DEFAULT 0,
  last_error     TEXT NOT NULL DEFAULT '',
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS leadership_sync_queue_due
  ON leadership_sync_queue (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS leadership_sync_queue_appointment
  ON leadership_sync_queue (appointment_id, created_at DESC);
