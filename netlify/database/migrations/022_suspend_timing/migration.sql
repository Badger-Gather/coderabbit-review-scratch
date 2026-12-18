-- Badger SPILL — suspending a Student Supporter, and the hour of the once-a-day emails. 2026-10-11.
--
-- The owner (11 October 2026): "I also should be able to suspend someone's student supporter account, which will suspend
-- their intranet account, or suspend their intranet account which suspends their spill account"; and automatic emails
-- should go "almost immediately, or be able to change when they get sent out".
--
-- people.connect_active      Connect's own on/off for the account, as the last sign-in, feed or session check said.
--                            people.intranet_active, which every access check reads, is this unless SPILL suspended
--                            them (lib/domain/suspension.mjs), so a suspension needs no change to those checks.
-- people.suspended_*         a suspension made on SPILL: when, by whom, and the reason Membership gave (never sent to
--                            Connect, never in an email).
-- people.suspension_*        the change Connect has still to hear: changed_at moves with each suspend or restore;
--                            sent_at catches up once Connect has recorded it (contract §13, spillSuspendAccount).
-- mail.morning_hour          the hour (Madison) the once-a-day emails go: claimed work, held mail, new applications.
--
-- Safe to run again.

ALTER TABLE people ADD COLUMN IF NOT EXISTS connect_active BOOLEAN;
ALTER TABLE people ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE people ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES people(id);
ALTER TABLE people ADD COLUMN IF NOT EXISTS suspended_reason TEXT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS suspension_changed_at TIMESTAMPTZ;
ALTER TABLE people ADD COLUMN IF NOT EXISTS suspension_sent_at TIMESTAMPTZ;
UPDATE people SET connect_active = intranet_active WHERE connect_active IS NULL;

INSERT INTO settings (key, value) VALUES ('mail.morning_hour', '9') ON CONFLICT (key) DO NOTHING;
