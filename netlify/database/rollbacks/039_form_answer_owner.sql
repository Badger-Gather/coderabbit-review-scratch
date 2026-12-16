-- Rollback for 039_form_answer_owner. Run by hand, only after removing the owner and due date from
-- netlify/actions/publicsite.mjs and the owner line from netlify/actions/people.mjs's merge: without them nothing reads these,
-- and with them a read or a merge fails. Every owner and due date goes with the columns; the answers keep their words.
DROP INDEX IF EXISTS public_form_submissions_owner_idx;
ALTER TABLE public_form_submissions DROP COLUMN IF EXISTS due_on;
ALTER TABLE public_form_submissions DROP COLUMN IF EXISTS owner;
