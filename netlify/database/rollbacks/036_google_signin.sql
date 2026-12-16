-- Rollback for 036_google_signin. Run by hand, only after removing netlify/lib/google-auth.mjs,
-- netlify/actions/signin.mjs and its spread in netlify/functions/api.mjs, the `method` reads in netlify/lib/auth.mjs,
-- netlify/actions/spill.mjs and netlify/actions/publicsite.mjs, and the google_identities line in
-- netlify/actions/people.mjs's merge — without them nothing reads these, and with them sign-in fails.
--
-- EVERY GOOGLE SESSION ENDS FIRST, so nobody keeps a session the password-only gates were skipped for. Password
-- sessions and passwords are untouched. The two settings go with the tables.

DELETE FROM sessions WHERE method <> 'password';
DROP INDEX IF EXISTS sessions_method;
ALTER TABLE sessions DROP COLUMN IF EXISTS method;
ALTER TABLE spill_sso_codes DROP COLUMN IF EXISTS method;
ALTER TABLE public_sso_codes DROP COLUMN IF EXISTS method;
DROP TABLE IF EXISTS google_signin_attempts;
DROP TABLE IF EXISTS google_identities;
DELETE FROM kv WHERE key IN ('google_signin', 'signin_quotes');
DELETE FROM kv WHERE key LIKE 'rem:%' AND value->>'m' = 'google';
