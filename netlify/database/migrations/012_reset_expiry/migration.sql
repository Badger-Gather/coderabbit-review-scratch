-- 012 · A reset code stops working.
--
-- AUTH-001, 28 August 2026, reproduced on the rig. `adminResetPassword` retires every password
-- on an account, issues a six-digit code, and RETURNS it in clear for a director to hand over in
-- person. There was nowhere to record when that code should stop working, and neither
-- pickCredential() nor verifyPassword() looked at a clock — so a code glimpsed over somebody's
-- shoulder in August still opened that account in March. A bearer credential in cleartext with
-- no expiry is the strongest thing this backend hands out and it had the longest life.
--
-- THE WINDOW IS TWELVE HOURS, and the number is chosen from what this site already decided
-- rather than invented here: a session lasts twelve hours (netlify/lib/auth.mjs SESSION_HOURS),
-- which is this build's own statement of "as long as one person's day". A reset code is strictly
-- more dangerous than a session — it is a credential rather than a proof of one, and it travels
-- through a reply and then through a conversation — so it may not outlive one. The remember
-- token's thirty days is the other anchor and is plainly the wrong order of magnitude for
-- something read aloud. The constant lives in auth.mjs as RESET_CODE_TTL_HOURS; this file's
-- INTERVAL below and that constant are the same decision written twice because SQL cannot read
-- JavaScript, and ops/p15_resetexpiry.mjs is what fails if they stop agreeing.
--
-- THE BACKFILL IS THE POINT, not housekeeping. Adding a nullable column and treating NULL as
-- "no expiry" would have fixed nothing for the codes that are ALREADY in the database, which are
-- exactly the ones that have been sitting there. Dating them from `updated_at` — when the code
-- was issued — gives every existing row the same twelve hours it would have had, so a code
-- issued three months ago is already dead and a code issued five minutes before this deploy
-- still works for the person standing at the desk holding it. Nobody mid-reset is stranded and
-- nothing old survives.
--
-- ONLY `reset` ROWS. `own` and `starter` have no expiry and must not grow one: a member's own
-- password does not stop working because time passed, and a starting password is retired by
-- being used rather than by ageing.
--
-- IDEMPOTENT. The local rig replays every migration on every cold start, so this both adds the
-- column only if it is missing and fills only rows that have no expiry yet — a second run
-- cannot re-date a code that has already been given one, and cannot revive one that expired.

ALTER TABLE credentials ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE credentials
   SET expires_at = updated_at + INTERVAL '12 hours'
 WHERE kind = 'reset'
   AND expires_at IS NULL;

CREATE INDEX IF NOT EXISTS credentials_expires ON credentials (expires_at);
