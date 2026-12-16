-- Rollback for 032_public_site. Run by hand, only after removing netlify/actions/publicsite.mjs and its spread in
-- netlify/actions/public.mjs — without them nothing reads these.
--
-- EVERY ANSWER THE PUBLIC WEBSITE DELIVERED GOES WITH THE TABLE. Download them from Website Forms first if any are
-- wanted; the public website keeps its own copy only until it has delivered one here.

DROP TABLE IF EXISTS public_form_submissions;
DROP TABLE IF EXISTS public_sso_codes;
