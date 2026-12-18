-- Badger SPILL — sessions granted through the backup sign-in door are marked. 2026-11-23.
--
-- The owner's ruling (23 November 2026): SPILL gains a backup sign-in door beside Badger
-- Supports Connect — the campus's own Google client, the verified address matched against
-- the roster Connect syncs in (netlify/lib/providers/standalone-identity.mjs ›
-- exchangeBackupCode, netlify/actions/auth.mjs › /api/auth/backup). A session that door
-- grants is marked here: while Connect is unreachable it is re-checked against the local
-- roster row instead of Connect, and it is barred from bulk email sends, role
-- confirmations, the identity purge, settings changes and Admin account linking
-- (netlify/lib/sessions.mjs › refuseIfBackup). The moment Connect answers a revalidation
-- again, the session returns to the normal Connect checks and the mark is cleared.
-- Safe to run again.

ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS via_backup BOOLEAN NOT NULL DEFAULT FALSE;

-- The sign-in log names the door: 'backup' joins the methods it allows (the list as
-- migration 061 left it, plus the new one). Without this the log's insert is refused —
-- and inside the callback's transaction a refused insert rolls the whole sign-in back.
ALTER TABLE signin_log DROP CONSTRAINT IF EXISTS signin_log_method_check;
ALTER TABLE signin_log ADD CONSTRAINT signin_log_method_check
  CHECK (method IN ('connect', 'admin', 'admin-connect', 'test', 'dev', 'oidc', 'local', 'backup'));
