-- 068 · alerts.quiet_days seed revised 7 → 3 (owner approval, 21 November 2026; publish
-- repair, 22 November 2026).
--
-- The revision was first edited into migration 021 during the 22 November publish
-- assembly; 021 is already applied on production, so its recorded content is restored
-- and the revision stands here instead, matching the fallback in lib/domain/alerts.mjs.
--
-- The update is deliberately narrow: it moves only a row still holding the old seed
-- value (7) — which is what a fresh database carries from 021 — and leaves any value
-- an owner has stored alone. Production stores 0 for this key (the quiet alert off,
-- set 14 November 2026), so this migration changes nothing there; a fresh database
-- ends at the approved 3.
--
-- Safe to run again: the insert is ON CONFLICT DO NOTHING and the update matches only
-- the old seed value, which the first run has already moved.

INSERT INTO settings (key, value) VALUES ('alerts.quiet_days', '3') ON CONFLICT (key) DO NOTHING;
UPDATE settings SET value = '3' WHERE key = 'alerts.quiet_days' AND value = '7';
