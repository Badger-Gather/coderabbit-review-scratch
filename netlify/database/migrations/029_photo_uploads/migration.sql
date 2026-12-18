-- Badger SPILL — a profile photo uploaded on SPILL, waiting to reach Connect. 2026-10-17.
--
-- The owner (17 October 2026): "I also want an option to upload a profile photo yourself on the SPILL portal and have
-- it sync with connect. Be sure not to disrupt Connect if the sync failed. These photos again are just nice to have".
--
-- The picture itself is kept where every photo is, in person_photos (023), and shows in the portal at once. A row
-- here says it hasn't reached Connect yet: the five-minute sync offers it to Connect (contract §14,
-- spillSetProfilePhoto) and deletes the row once Connect has it. While the row is here, what Connect says about the
-- person's photo describes the one before, so it changes nothing (netlify/lib/domain/photos.mjs › recordConnectPhoto).
-- A Connect that can't take it yet leaves Connect as it was: the row waits, tried again less and less often.
--
--   version      SPILL's version of the uploaded picture ("spill-" and a hash), the one in person_photos.
--   attempts     how many times Connect was offered it; next_try_at says when it is offered again.
--   last_error   why the last offer didn't go through (an error code, never the picture).
--
-- Gone with the person (ON DELETE CASCADE), and when they lose SPILL access or their Connect link. Safe to run again.

CREATE TABLE IF NOT EXISTS photo_uploads (
  person_id    UUID         PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
  version      TEXT         NOT NULL CHECK (length(version) BETWEEN 1 AND 100),
  queued_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  attempts     INTEGER      NOT NULL DEFAULT 0,
  next_try_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_try_at  TIMESTAMPTZ,
  last_error   TEXT
);
CREATE INDEX IF NOT EXISTS photo_uploads_next_try ON photo_uploads (next_try_at);
