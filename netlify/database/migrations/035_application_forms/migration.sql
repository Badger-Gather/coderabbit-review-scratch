-- 035_application_forms — THE WEBSITE'S APPLICATIONS, THEIR FILES, THE LETTERS BESIDE THEM, AND THE EMAIL LIST'S STATES.
-- 24 October 2026 (APPLICATION-FORMS-24OCT).
--
-- WHY. The public website now sends four more forms here: the staff application, the volunteer application, a
-- recommendation letter for an applicant, and a request to join the email list (Admin/Handoffs/Exchange, items of 21
-- and 23 October 2026). His answers of 24 October 2026: only Executive and super admins read and approve the two
-- applications, a super admin may grant that to one more named person, and a person moves an email-list request
-- through its states by hand. The actions are netlify/actions/publicsite.mjs; this is the part that is a schema:
--
--   public_form_submissions   gains `option_ids` — the ids of the options a person chose, beside the words they read,
--                             so Approve reads a ranking that a later change of label cannot move — and `files`, the
--                             list of PDFs the answer said it carries (name, size, checksum, never the bytes). Its
--                             status list learns the email list's three: pending, subscribed and not_joined. Which
--                             statuses a form may use is netlify/actions/publicsite.mjs (statusesFor); this CHECK is
--                             the union.
--   public_form_file_pieces   a file on its way, one row per piece, base64. The service's body ceiling is 1 MB and a
--                             PDF may be 3 MB, so the website sends a file in pieces of at most 512 KiB. A repeated
--                             piece is stored once (the key). When the last piece is in the pieces are joined and
--                             checked, and every row for that file goes, whether the check held or not.
--   public_form_files         a file that arrived whole and passed its checks — length, SHA-256 and %PDF- — kept as
--                             base64. Only a person who may read that form opens one, and each opening is written to
--                             Change History.
--   public_form_letter_links  a recommendation letter a person confirmed belongs to an application. Nothing links
--                             itself: a name that matches is only shown as a suggestion until somebody confirms it, and
--                             an undo deletes the row. `linked_by` is text, so the record outlives a merge
--                             (netlify/actions/people.mjs moves it to the kept account).
--   account_invites           gains `prefill`, the pronouns and phone an approved application carried, which the
--                             invitation page shows already filled in for the person to keep or change, and its source
--                             list learns `staff_application`.
--
-- NOTHING HERE FLOWS BACK TO THE WEBSITE, and nothing is ever deleted by anything a person presses but a letter link.
--
-- Additive. Rollback: netlify/database/rollbacks/035_application_forms.sql. IF NOT EXISTS throughout, and each CHECK is
-- dropped and re-added as 031 does it, so a second run changes nothing. A local database held in memory runs every file
-- here on each start; a kept one runs each file once (netlify/lib/db.mjs).

ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS option_ids JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS files JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public_form_submissions DROP CONSTRAINT IF EXISTS public_form_submissions_status_known;
ALTER TABLE public_form_submissions ADD CONSTRAINT public_form_submissions_status_known
  CHECK (status IN ('new', 'seen', 'done', 'archived', 'pending', 'subscribed', 'not_joined'));

CREATE TABLE IF NOT EXISTS public_form_file_pieces (
  ref          TEXT        NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  file_id      TEXT        NOT NULL,
  piece        INTEGER     NOT NULL,
  pieces       INTEGER     NOT NULL,
  data         TEXT        NOT NULL,
  at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ref, file_id, piece)
);

CREATE TABLE IF NOT EXISTS public_form_files (
  ref           TEXT        NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  file_id       TEXT        NOT NULL,
  data          TEXT        NOT NULL,
  completed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ref, file_id)
);

CREATE TABLE IF NOT EXISTS public_form_letter_links (
  letter_ref       TEXT        NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  application_ref  TEXT        NOT NULL REFERENCES public_form_submissions(ref) ON DELETE CASCADE,
  linked_by        TEXT        NOT NULL,
  linked_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (letter_ref, application_ref)
);
CREATE INDEX IF NOT EXISTS public_form_letter_links_app ON public_form_letter_links (application_ref);

ALTER TABLE account_invites ADD COLUMN IF NOT EXISTS prefill JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE account_invites DROP CONSTRAINT IF EXISTS account_invites_source_known;
ALTER TABLE account_invites ADD CONSTRAINT account_invites_source_known
  CHECK (source IN ('add_account', 'volunteer_application', 'staff_application'));
