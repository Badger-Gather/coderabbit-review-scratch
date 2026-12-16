-- 039_form_answer_owner — who is looking after an answer from a website form, and by when.
--
-- A person sets both, on the opened answer, and nothing sets them on its own. `owner` is somebody who may read that form when
-- it is saved (netlify/actions/publicsite.mjs); every read then asks the reader's own scope. Removing an account leaves the
-- answer with no owner; a merge moves it to the kept account (netlify/actions/people.mjs). Nothing here sends an email.
--
-- Additive. Rollback: netlify/database/rollbacks/039_form_answer_owner.sql. IF NOT EXISTS throughout, so a second run changes
-- nothing, and an older answer reads as it did, with no owner and no date.

ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS owner TEXT REFERENCES people(username) ON DELETE SET NULL;
ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS due_on DATE;
CREATE INDEX IF NOT EXISTS public_form_submissions_owner_idx ON public_form_submissions (owner) WHERE owner IS NOT NULL;
