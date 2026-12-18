-- Badger SPILL — migrations 023 and 024 again. 2026-10-16.
--
-- The publish of 1409342 (Netlify deploy 6ad2a7f6, 16 October 2026) said "No database migrations applied: this deploy
-- does not have any pending migrations", though it was the first to carry 023_profile_photos and 024_reminder_gap.
-- Neither ran: every portal sign-in then failed on `relation "person_photos" does not exist` ("Something went wrong on
-- our side"). Netlify applies only what it thinks is pending, so this carries both again under a new name. Every
-- statement is the same as in 023 and 024 and safe to run again, whether or not those ran.

-- 023_profile_photos
ALTER TABLE people ADD COLUMN IF NOT EXISTS photo_version TEXT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS photo_fetched TEXT;

CREATE TABLE IF NOT EXISTS person_photos (
  person_id    UUID PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
  version      TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  bytes        BYTEA NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 65536),
  fetched_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 024_reminder_gap
INSERT INTO settings (key, value) VALUES ('reminders.gap_hours', '12') ON CONFLICT (key) DO NOTHING;
