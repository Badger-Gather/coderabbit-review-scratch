-- Rollback for 056_passkey_records. Dropping these columns removes the record the later
-- pass keeps, and only that: sign-in, registration and removal all work without them, which
-- is the posture the build had before the pass. Run it only together with reverting the
-- code that reads the columns (netlify/actions/passkeys.mjs names them in its credential
-- reads and writes; netlify/lib/webauthn.mjs merely RETURNS the facts and is safe either
-- way) — a read of a dropped column fails the request that makes it, so the code goes
-- first, this second.
-- What is given up, stated plainly: the stored user handles (a credential registered under
-- an opaque handle keeps signing in afterwards — sign-in here is identifier-first and the
-- stored handle is checked only when an assertion returns one — but the V-19 check and the
-- record are gone), the UV and backup facts, and the AAGUIDs. Nothing is recoverable after
-- the drop: a later re-add starts every row at NULL again.
ALTER TABLE passkey_challenges DROP COLUMN IF EXISTS user_handle;
ALTER TABLE passkey_credentials DROP COLUMN IF EXISTS user_handle;
ALTER TABLE passkey_credentials DROP COLUMN IF EXISTS aaguid;
ALTER TABLE passkey_credentials DROP COLUMN IF EXISTS backup_state;
ALTER TABLE passkey_credentials DROP COLUMN IF EXISTS backup_eligible;
ALTER TABLE passkey_credentials DROP COLUMN IF EXISTS user_verified_last;
ALTER TABLE passkey_credentials DROP COLUMN IF EXISTS user_verified_registered;
