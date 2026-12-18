-- Badger SPILL — a Connect photo given as a link is shown from the link. 2026-10-17.
--
-- The owner (17 October 2026), on a link photo too big for SPILL's copy: "There has to be some way to have connect
-- display the photo as a link, that SPILL can just display, and not need to transfer over large files".
--
-- Until now SPILL fetched a link photo itself and kept the picture (at most 64 KiB, 023's check), so a bigger picture
-- was no photo. Now SPILL keeps the link, and the portal shows the picture from it (netlify/lib/domain/photos.mjs ›
-- photoSync, photosFor). A row of person_photos is one or the other:
--
--   a picture   content_type and bytes, as before (an upload on Connect or on SPILL); link NULL.
--   a link      link, an https address of at most 2,048 characters, as Connect gives it; content_type and bytes NULL.
--
-- Safe to run again.

ALTER TABLE person_photos ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE person_photos ALTER COLUMN content_type DROP NOT NULL;
ALTER TABLE person_photos ALTER COLUMN bytes DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'person_photos_picture_or_link') THEN
    ALTER TABLE person_photos ADD CONSTRAINT person_photos_picture_or_link CHECK (
      (link IS NULL AND content_type IS NOT NULL AND bytes IS NOT NULL)
      OR (link IS NOT NULL AND content_type IS NULL AND bytes IS NULL
          AND length(link) BETWEEN 12 AND 2048 AND link LIKE 'https://%'));
  END IF;
END $$;
