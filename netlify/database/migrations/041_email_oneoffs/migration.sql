-- Badger SPILL — stored one-off emails (2026-11-12).
--
-- A one-off is wording a person wrote for one send instead of the shared template, saved
-- under a name so it can be picked as a starting point for a later send of the same email.
-- It is NOT a template: it never appears in the template editor's list, is never sent on
-- its own, and sending one never changes the shared template. A row is scoped to the
-- template it was written from (template_key), which is the context whose confirm popup
-- offers it. The send itself does not live here: a one-off send is an ordinary
-- outbound_messages row whose render_spec carries the one-off wording, marked as a
-- one-off, with an audit row (mail.one_off) per message. Safe to run again.

CREATE TABLE IF NOT EXISTS email_oneoffs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  template_key TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT '',
  subject      TEXT NOT NULL,
  body         TEXT NOT NULL,
  created_by   UUID REFERENCES people(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS email_oneoffs_template_idx
  ON email_oneoffs (template_key, created_at DESC);
