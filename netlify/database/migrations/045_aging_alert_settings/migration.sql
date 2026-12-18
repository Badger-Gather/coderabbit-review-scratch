-- Badger SPILL — seed rows for the aging-alert thresholds (audit C-27, approved 13 November 2026).
--
-- The thresholds themselves shipped with the aging alerts (alerts.screening_days, default 2;
-- alerts.flagged_days, default 7; lib/domain/alerts.mjs reads them with those fallbacks, so the
-- alerts work without these rows). What was missing is the rows themselves: Operations › Settings
-- lists a setting only once it has a stored row (the ops.settings action joins the settings
-- table), so without seeds the two thresholds could never be seen or changed on the surface the
-- C-27 decision put them on — the same reason migration 021 seeded alerts.quiet_days. The values
-- below are the defaults already in force; inserting them changes no behaviour.
--
-- Caught by the SPILL merge pass's publish-time rig check, 13 November 2026: on a fresh rig
-- database neither field appeared in Operations › Settings.
--
-- Safe to run again.

INSERT INTO settings (key, value) VALUES ('alerts.screening_days', '2') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('alerts.flagged_days', '7') ON CONFLICT (key) DO NOTHING;
