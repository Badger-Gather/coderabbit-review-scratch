-- Badger SPILL — an Admin account can also be signed in to with Badger Supports Connect. 2026-10-09.
--
-- The owner's ruling (9 October 2026): their Connect account should sign them in to the Admin (master)
-- account, "the same master admin account, but have two sign in methods one via password and one via SSO".
-- The password stays. An Admin signed in with the password links one Connect account, once, by signing in
-- to Connect from the portal (netlify/actions/auth.mjs › /api/auth/login?link=1): only the browser and
-- the session that started the link can finish it. From then on a Connect sign-in with that account opens
-- the Admin account, for as long as the Connect account is active, the Admin account is still listed in
-- SPILL_MASTER_ADMINS and the link stands. The link is kept by Connect's stable account id (`sub`), not
-- by an address. Safe to run again.

-- The Connect account linked to each Admin account: one Admin account per Connect account, and the
-- reverse. connect_label is the address Connect gave at the link, shown to the Admin on their home page.
ALTER TABLE master_accounts ADD COLUMN IF NOT EXISTS connect_subject TEXT;
ALTER TABLE master_accounts ADD COLUMN IF NOT EXISTS connect_label TEXT NOT NULL DEFAULT '';
ALTER TABLE master_accounts ADD COLUMN IF NOT EXISTS connect_linked_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS master_accounts_connect_subject ON master_accounts (connect_subject) WHERE connect_subject IS NOT NULL;

-- A Connect round trip begun to link, not to sign in: the hash of the Admin session that began it. The
-- callback links only if the same session is still signed in, in the same browser.
ALTER TABLE auth_requests ADD COLUMN IF NOT EXISTS link_session_hash TEXT;

-- An Admin session opened through Connect remembers the Connect account, so it is checked with Connect
-- like any Connect session (and ends when that account is switched off or the link is removed).
ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS via_connect_subject TEXT;
