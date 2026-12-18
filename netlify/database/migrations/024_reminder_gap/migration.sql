-- Badger SPILL — one reminder at a time. 2026-10-16.
--
-- The owner (16 October 2026): "there should be a more obvious button to mass send reminders during the application,
-- onboarding and the spill response process. The reminders should be smart, and not send more than one reminder than
-- necessary."
--
-- reminders.gap_hours   after a reminder goes, another of the same kind to the same person about the same thing (the
--                       same SPILL, for a SPILL) waits this many hours, automatic or by hand (lib/mail/reminder-gap.mjs).
--
-- Safe to run again.

INSERT INTO settings (key, value) VALUES ('reminders.gap_hours', '12') ON CONFLICT (key) DO NOTHING;
