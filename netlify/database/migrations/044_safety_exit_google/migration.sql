-- Badger SPILL — the Safety Exit destination becomes Google. 2026-11-12.
--
-- The owner replaced the national weather service with Google as the Safety Exit destination
-- (the UHS quick-exit shape: the destination opens in a new tab, and this tab is replaced by
-- it too). The code default changed with it (site/shared/safety-exit.mjs), but the value
-- migration 043 seeded would still win wherever it is stored, so this moves the stored value
-- as well — only where it is still the old default. A destination an administrator chose
-- deliberately is untouched.
--
-- Safe to run again.

UPDATE settings
   SET value = '"https://www.google.com/"', version = version + 1, updated_at = NOW()
 WHERE key = 'safety.exit_url' AND value = '"https://www.weather.gov/"';
