-- Badger SPILL — vacation mode for the homepage form. 2026-10-07.
--
-- While intake.break is on, the homepage keeps the message box but says Badger SPILL is on a break,
-- shows resources, and sends nothing (the server refuses intake with intake.break). intake.break_until
-- is an optional date the homepage shows as "back on". Both are changed in Operations › Settings.

INSERT INTO settings (key, value) VALUES
  ('intake.break',       'false'),
  ('intake.break_until', '""')
ON CONFLICT (key) DO NOTHING;

INSERT INTO spill_schema (id, version) VALUES (1, 5)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
