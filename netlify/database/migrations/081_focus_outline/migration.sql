-- Badger SPILL — the Focus Outline choice (the owner, 30 November 2026).
--
-- The site's drawn focus box — the 3px outline the stylesheets draw around the item a
-- person is on — showed on mouse clicks as well as on the keyboard, and read as a box
-- drawn around whatever was clicked (the page heading on Today, in his screenshot).
-- His ruling: the box is off by default, and lives behind a switch in Your Account for
-- a person who wants it. The switch's state is one boolean per person on their row:
-- false (the default, and what everyone stands on until they choose) draws nothing;
-- true brings the box back for that person alone. The `me` answer carries it as
-- `focusOutline`, and the choice is written by netlify/actions/staff.mjs ›
-- me.focusOutline.set. Safe to run again.

ALTER TABLE people ADD COLUMN IF NOT EXISTS focus_outline BOOLEAN NOT NULL DEFAULT FALSE;
