-- 077 · The five new settings wizards' settings (28 November 2026).
--
-- Decline Pause gains a length: matching.decline_pause_days, 0 = the pause stays until it is
-- cleared, which is the behaviour before this migration — nothing changes until an admin saves
-- a number. Break Mode is three settings (program.break and its two dates), off. Alumni sign-ups
-- start open (alumni.signups_open = true), which is also the behaviour before: the public form
-- was always live. Defaults only; ON CONFLICT DO NOTHING leaves any saved value alone.

INSERT INTO settings (key, value) VALUES ('matching.decline_pause_days', '0') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('program.break', 'false') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('program.break_from', '""') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('program.break_until', '""') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('alumni.signups_open', 'true') ON CONFLICT (key) DO NOTHING;
