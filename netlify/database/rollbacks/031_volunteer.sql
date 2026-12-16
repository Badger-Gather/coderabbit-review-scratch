-- Rollback for 031_volunteer. Run by hand, only after removing netlify/actions/volunteer.mjs, its routes in
-- netlify/functions/api.mjs, the volunteer hooks in netlify/actions/events.mjs and the volunteer kinds in
-- netlify/actions/mail.mjs — without them nothing reads these.
--
-- THE SIGN-UPS, THE AUDIT TRAIL, THE PRESETS AND THE MANUAL CREDITS GO WITH THE TABLES. Download each event's CSV and
-- keep the backup workbook first if any of it is wanted; the workbook is a copy, never the source, and is not touched by
-- this. Volunteer emails still in the outbox are deleted (a sent one is history the Sent folder of
-- directors@badgersupports.org keeps), so the narrowed kind CHECK can go back to 026's three.

DELETE FROM mail_outbox WHERE kind LIKE 'vol\_%';
DROP INDEX IF EXISTS mail_outbox_one_open_idx;
CREATE UNIQUE INDEX mail_outbox_one_open_idx ON mail_outbox (username, kind)
  WHERE state IN ('pending', 'approved', 'sending', 'failed') AND kind <> 'test';
DROP INDEX IF EXISTS mail_outbox_ref_signup_idx;
DROP INDEX IF EXISTS mail_outbox_ref_event_idx;
DROP INDEX IF EXISTS mail_outbox_dedupe_idx;
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS dedupe_key;
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS meta;
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS ref_signup;
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS ref_event;
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_check CHECK (kind IN ('welcome', 'announce', 'test'));

DROP FUNCTION IF EXISTS vol_place(TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
                                  TIMESTAMPTZ, TIMESTAMPTZ, TEXT);
DROP TRIGGER IF EXISTS vol_setups_chg ON vol_setups;
DROP TRIGGER IF EXISTS vol_signups_chg ON vol_signups;
DROP FUNCTION IF EXISTS vol_take_chg();
DROP TABLE IF EXISTS vol_credits;
DROP TABLE IF EXISTS vol_presets;
DROP TABLE IF EXISTS vol_audit;
DROP TABLE IF EXISTS vol_signups;
DROP TABLE IF EXISTS vol_setups;
DROP SEQUENCE IF EXISTS vol_chg_seq;
DELETE FROM kv WHERE key IN ('vol_settings', 'vol_backup');
