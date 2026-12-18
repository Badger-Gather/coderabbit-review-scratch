-- 091: FORM REDO REQUESTS (owner ruling, 3 December 2026). One row per request that a supporter
-- fill in one of the two matching forms again (Coverage & Comfort, Student Supporters' Resource
-- Experience): who it was asked of, which form, who asked and when, and when the supporter's own
-- refiling cleared it. Nothing else is stored — there is no reason column, because reason prompts
-- are banned on all three sites.
--
-- While a row stands uncleared, matching treats that form as not filed (assignments.mjs ›
-- supporterFacts and readiness.mjs › matchingFormsState read this table), and the supporter's
-- My forms shows the form as to-do again. The old answers are never touched: they stay on file
-- and the Forms pop-up shows them as the previous answers. A refiling through the portal clears
-- the row (forms.mjs › submitForm); a request for a form with one already outstanding is a
-- no-op, which the partial unique index makes impossible to break.
-- Safe to run again: CREATE TABLE / INDEX IF NOT EXISTS throughout.

CREATE TABLE IF NOT EXISTS form_redo_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id uuid NOT NULL REFERENCES people(id),
  form_key text NOT NULL CHECK (form_key IN ('topic_form', 'resource_form')),
  requested_by uuid NOT NULL REFERENCES people(id),
  requested_at timestamptz NOT NULL DEFAULT now(),
  batch_id uuid NOT NULL,
  cleared_at timestamptz
);
-- migration-safety: waive index-not-concurrent — the table is created empty by this same migration
CREATE UNIQUE INDEX IF NOT EXISTS form_redo_requests_outstanding_uidx
  ON form_redo_requests (person_id, form_key) WHERE cleared_at IS NULL;
-- migration-safety: waive index-not-concurrent — the table is created empty by this same migration
CREATE INDEX IF NOT EXISTS form_redo_requests_person_idx
  ON form_redo_requests (person_id, requested_at DESC);
