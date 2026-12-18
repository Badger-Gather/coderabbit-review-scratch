-- Badger SPILL — Connect profile photos. 2026-10-16.
--
-- The owner (16 October 2026): "sync Badger Connect profile photos to Badger SPILL".
--
-- people.photo_version   the photo Connect says the person has (contract §14): an opaque version from the sign-in, the
--                        feed or the session check. NULL: no photo, or a Connect that doesn't send photos yet.
-- people.photo_fetched   the version SPILL last asked Connect for, so a picture is fetched once per change and a
--                        picture SPILL refuses isn't asked for again until Connect's version moves.
-- person_photos          the one copy SPILL holds: the decoded picture, checked to be a JPEG, PNG or WebP of at most
--                        64 KiB. Kept only while the person's Connect account is on and holds a SPILL role
--                        (lib/people.mjs); shown only to signed-in staff in the portal (lib/domain/photos.mjs).
--
-- Safe to run again.

ALTER TABLE people ADD COLUMN IF NOT EXISTS photo_version TEXT;
ALTER TABLE people ADD COLUMN IF NOT EXISTS photo_fetched TEXT;

CREATE TABLE IF NOT EXISTS person_photos (
  person_id    UUID PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
  version      TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  bytes        BYTEA NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 65536),
  fetched_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
