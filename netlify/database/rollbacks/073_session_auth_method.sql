-- Rollback for 073_session_auth_method. Dropping the column removes the record of which
-- proof each session last gave: readSession (netlify/lib/auth.mjs) names s.auth_method in
-- its SELECT, so this rollback only makes sense together with reverting that read and the
-- createSession / stampSessionAuth stamps — run it after the code is reverted, never
-- before, or every authenticated request fails. With the code reverted too, the View As
-- start gate returns to asking only that a proof be fresh (sessionFresh), which is the
-- posture the 24 November 2026 fix was raised against; sessions keep their auth_at, so
-- the passkey bind/remove step-up is untouched.
ALTER TABLE sessions DROP COLUMN IF EXISTS auth_method;
