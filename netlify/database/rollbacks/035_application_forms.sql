-- Rollback for 035_application_forms. Run by hand, only after removing publicFormFilePiece, adminPublicSubmission,
-- adminPublicFile and adminLinkPublicLetter from netlify/actions/publicsite.mjs, the option_ids and files columns from
-- its ingest and its reads, the prefill from netlify/actions/invites.mjs, and the public_form_letter_links lines in
-- netlify/actions/people.mjs's merge — without them nothing reads this, and with them a read or a merge fails.
--
-- EVERY FILE AND EVERY LETTER LINK GOES WITH THE TABLES: the applications keep their words, and the website would have
-- to send each file again. An email-list request in one of the three later states goes back to New, and a staff
-- invitation still open becomes an Add an Account one, so both CHECKs can return to what 032 and 034 allow.

DROP TABLE IF EXISTS public_form_letter_links;
DROP TABLE IF EXISTS public_form_files;
DROP TABLE IF EXISTS public_form_file_pieces;
UPDATE public_form_submissions SET status = 'new' WHERE status IN ('pending', 'subscribed', 'not_joined');
ALTER TABLE public_form_submissions DROP CONSTRAINT IF EXISTS public_form_submissions_status_known;
ALTER TABLE public_form_submissions ADD CONSTRAINT public_form_submissions_status_known
  CHECK (status IN ('new', 'seen', 'done', 'archived'));
ALTER TABLE public_form_submissions DROP COLUMN IF EXISTS files;
ALTER TABLE public_form_submissions DROP COLUMN IF EXISTS option_ids;
UPDATE account_invites SET source = 'add_account' WHERE source = 'staff_application';
ALTER TABLE account_invites DROP CONSTRAINT IF EXISTS account_invites_source_known;
ALTER TABLE account_invites ADD CONSTRAINT account_invites_source_known
  CHECK (source IN ('add_account', 'volunteer_application'));
ALTER TABLE account_invites DROP COLUMN IF EXISTS prefill;
