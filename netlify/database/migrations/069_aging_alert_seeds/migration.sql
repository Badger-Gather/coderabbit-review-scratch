-- 069 · Aging-alert seed values revised: screening 2 → 1 day, flagged 7 → 2 days (owner
-- approval, 21 November 2026; publish repair, 22 November 2026).
--
-- The revision was first edited into migration 045 during the 22 November publish
-- assembly; 045 is already applied on production, so its recorded content is restored
-- and the revision stands here instead, matching the fallbacks in lib/domain/alerts.mjs.
--
-- The updates are deliberately narrow: each moves only a row still holding the old
-- seed value — which is what a fresh database carries from 045 — and leaves any value
-- an owner has stored alone. Production already stores 1 and 2 for these keys (set
-- 14 November 2026), so this migration changes nothing there; a fresh database ends
-- at the approved values.
--
-- Safe to run again: the inserts are ON CONFLICT DO NOTHING and each update matches
-- only its old seed value, which the first run has already moved.

INSERT INTO settings (key, value) VALUES ('alerts.screening_days', '1') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('alerts.flagged_days', '2') ON CONFLICT (key) DO NOTHING;
UPDATE settings SET value = '1' WHERE key = 'alerts.screening_days' AND value = '2';
UPDATE settings SET value = '2' WHERE key = 'alerts.flagged_days' AND value = '7';
