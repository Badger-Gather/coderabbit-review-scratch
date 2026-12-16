-- 032_public_site — BADGER SUPPORTS' OWN WEBSITE SIGNS STAFF IN HERE AND HANDS ITS FORMS OVER. 20 October 2026.
--
-- Nicholas, 20 October 2026: the public website (badgersupports.org) "fully connected to Badger Supports Connect",
-- with "all of the forms working, as well as the staff sign in portion". The actions are netlify/actions/publicsite.mjs;
-- this is the part that is a schema:
--
--   public_sso_codes          the one-time sign-in codes Connect hands the public website when a director signs in to its
--                             staff area. SPILL's shape (027 spill_sso_codes), its own table, so neither site can ever
--                             spend the other's code. Stored as SHA-256, sixty seconds to live, spent in the statement
--                             that reads them, swept by the action that writes them. A sign-in is not an edit.
--   public_form_submissions   one row per answer somebody sent through a form on the public website, delivered by that
--                             site's server once, keyed by the reference the sender was shown (`ref`), so a delivery
--                             retried after a lost reply is stored once. The answers are kept as sent, with the labels
--                             the form had that day, so a later change to the form never changes what an old answer says.
--                             An anonymous form arrives with `anonymous` true and nothing that says who sent it — the
--                             public website never asks — and nothing here may ever add it. `status` and `note` are the
--                             directors' own (new, seen, done, archived); nothing here flows back to the public website.
--
-- Additive. Rollback: netlify/database/rollbacks/032_public_site.sql. IF NOT EXISTS throughout: netlify/lib/db.mjs replays
-- every file here on each cold start of the local database.

CREATE TABLE IF NOT EXISTS public_sso_codes (
  code_hash   TEXT        PRIMARY KEY,
  username    TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  subject     TEXT        NOT NULL,
  client      TEXT        NOT NULL,
  redirect    TEXT        NOT NULL,
  challenge   TEXT        NOT NULL,
  nonce       TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS public_sso_codes_expires ON public_sso_codes (expires_at);

CREATE TABLE IF NOT EXISTS public_form_submissions (
  ref          TEXT        PRIMARY KEY,
  form         TEXT        NOT NULL,
  form_title   TEXT        NOT NULL DEFAULT '',
  form_version INTEGER     NOT NULL DEFAULT 1,
  anonymous    BOOLEAN     NOT NULL DEFAULT FALSE,
  columns      JSONB       NOT NULL DEFAULT '[]'::jsonb,
  answers      JSONB       NOT NULL DEFAULT '{}'::jsonb,
  received_at  TIMESTAMPTZ NOT NULL,
  arrived_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status       TEXT        NOT NULL DEFAULT 'new',
  note         TEXT        NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT public_form_submissions_status_known CHECK (status IN ('new', 'seen', 'done', 'archived'))
);
CREATE INDEX IF NOT EXISTS public_form_submissions_form ON public_form_submissions (form, received_at DESC);
CREATE INDEX IF NOT EXISTS public_form_submissions_open ON public_form_submissions (status, received_at DESC);
