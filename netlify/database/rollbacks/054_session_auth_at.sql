-- Rollback for 054_session_auth_at. Dropping the column removes the record the passkey
-- step-up reads: readSession (netlify/lib/auth.mjs) names s.auth_at in its SELECT, so this
-- rollback only makes sense together with reverting that read and the createSession stamp —
-- run it after the code is reverted, never before, or every authenticated request fails.
-- With the code reverted too, adding and removing a passkey returns to running on any live
-- session, which is the posture V-22 was raised against; the passkey_note email remains as
-- the detection control.
ALTER TABLE sessions DROP COLUMN IF EXISTS auth_at;
