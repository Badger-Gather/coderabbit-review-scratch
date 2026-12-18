-- Badger SPILL — master admin passwords, Connect accounts made for applicants, uploads copied to
-- Google Drive, and reminders for each step of onboarding. 2026-10-08.
--
-- MASTER ADMIN PASSWORDS. A master admin now signs in at /portal/a with an account name and a password
-- (no authenticator code). The account names stay in SPILL_MASTER_ADMINS; the password lives here, as
-- an scrypt hash, from the first sign-in with the starting password (SPILL_MASTER_PASSWORD). start_mac
-- is a keyed hash of the last starting password used, so each starting password works once: changing
-- SPILL_MASTER_PASSWORD is how a forgotten password is reset. master_signin_state (the authenticator
-- replay guard) is no longer read.
CREATE TABLE IF NOT EXISTS master_accounts (
  account        TEXT PRIMARY KEY,
  password_hash  TEXT NOT NULL,
  start_mac      TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_signin_at TIMESTAMPTZ
);

-- REMINDERS AT EACH STEP. One interval and one count for every step that waits on the applicant (a
-- missed training session, the onboarding forms, the Connect account), replacing the forms-only
-- interval. The value an owner already chose carries over.
INSERT INTO settings (key, value)
SELECT 'applications.nudge_days', COALESCE((SELECT value FROM settings WHERE key = 'applications.forms_nudge_days'), '7')
ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('applications.nudge_max', '3') ON CONFLICT (key) DO NOTHING;
DELETE FROM settings WHERE key = 'applications.forms_nudge_days';

-- CONNECT ACCOUNTS MADE FOR APPLICANTS. Once an applicant's onboarding forms are in, SPILL asks the
-- intranet to make their Badger Supports Connect account (applications.connect_accounts = auto), or
-- Membership presses the button (manual). The worker does the asking; these columns say where it is:
--   queued    waiting for the worker        created   the intranet made it; the person sets a password
--   existing  the address already had one   inactive  that account is switched off: a director decides
--   failed    the intranet kept refusing    test      a test applicant: nothing was asked of the intranet
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS connect_status TEXT NOT NULL DEFAULT ''
  CHECK (connect_status IN ('', 'queued', 'created', 'existing', 'inactive', 'failed', 'test'));
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS connect_requested_at TIMESTAMPTZ;
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS connect_done_at TIMESTAMPTZ;
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS connect_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE applicants ADD COLUMN IF NOT EXISTS connect_error TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS applicants_connect_queued ON applicants (connect_requested_at) WHERE connect_status = 'queued';
INSERT INTO settings (key, value) VALUES ('applications.connect_accounts', '"auto"') ON CONFLICT (key) DO NOTHING;

-- UPLOADS COPIED TO GOOGLE DRIVE. Workbook Sync (Apps Script, running as the Badger Supports Google
-- account) collects each upload on a submitted form (files.pending) and files it in the Drive folder
-- named by its SPILL_DRIVE_FOLDER_ID, under program year › form › person; it reports the Drive file back
-- (files.ack) and the portal links to it. The bytes stay here too: Drive is a copy. Test uploads are
-- never copied. A file that fails five times waits for Operations (it shows on Health).
ALTER TABLE form_files ADD COLUMN IF NOT EXISTS drive_file_id TEXT NOT NULL DEFAULT '';
ALTER TABLE form_files ADD COLUMN IF NOT EXISTS drive_url TEXT NOT NULL DEFAULT '';
ALTER TABLE form_files ADD COLUMN IF NOT EXISTS drive_copied_at TIMESTAMPTZ;
ALTER TABLE form_files ADD COLUMN IF NOT EXISTS drive_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE form_files ADD COLUMN IF NOT EXISTS drive_error TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS form_files_drive_waiting ON form_files (created_at)
  WHERE drive_copied_at IS NULL AND response_id IS NOT NULL AND NOT is_test;
