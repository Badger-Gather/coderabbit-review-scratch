-- Badger SPILL — the Safety Exit destination. 2026-11-12.
--
-- Every page, public and portal, carries a Safety Exit button that leaves at once for a calmer
-- place. Where it leaves for is this setting (Operations › Settings, Intake): the national
-- weather service unless an administrator sets another complete https address. The server reads
-- it into the public bundle (netlify/lib/settings.mjs › safetyExitUrl); an empty or unusable
-- value falls back to the default (site/shared/safety-exit.mjs).
--
-- Safe to run again.

INSERT INTO settings (key, value) VALUES ('safety.exit_url', '"https://www.weather.gov/"') ON CONFLICT (key) DO NOTHING;
