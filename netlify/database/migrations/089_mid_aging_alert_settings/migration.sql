-- Badger SPILL — seed rows for the three middle aging-alert thresholds (gap N2, approved
-- 2 December 2026).
--
-- The thresholds themselves ship with the alerts (alerts.cleared_days, default 2;
-- alerts.delivery_days, default 1; alerts.question_days, default 1; lib/domain/alerts.mjs
-- reads them with those fallbacks, so the alerts work without these rows). What the rows add
-- is the surface: Operations › Settings lists a setting only once it has a stored row (the
-- ops.settings action joins the settings table), so without seeds the three thresholds could
-- never be seen or changed where the earlier aging thresholds live — the same reason
-- migration 045 seeded alerts.screening_days and alerts.flagged_days, and migration 021
-- seeded alerts.quiet_days. The values below are the defaults already in force; inserting
-- them changes no behaviour.
--
-- Safe to run again.

INSERT INTO settings (key, value) VALUES ('alerts.cleared_days', '2') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('alerts.delivery_days', '1') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('alerts.question_days', '1') ON CONFLICT (key) DO NOTHING;
