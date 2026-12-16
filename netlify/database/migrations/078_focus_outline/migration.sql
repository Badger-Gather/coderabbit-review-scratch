-- 078_focus_outline — THE FOCUS OUTLINE CHOICE. 30 November 2026.
--
-- WHY. The site's drawn focus box — the 3px outline the stylesheets draw around the item a
-- person is on — showed on mouse clicks as well as on the keyboard, and read as a box drawn
-- around whatever was clicked. His ruling of 30 November 2026, the same one SPILL took the
-- same day: the box is off by default, and lives behind a switch in My Account for a person
-- who wants it. The switch's state is one boolean per person on their row: false (the
-- default, and what everyone stands on until they choose) draws nothing; true brings the
-- box back for that person alone. `me` answers it as `focusOutline`, `boot` carries it, the
-- sign-in payload carries it, and the choice is written by netlify/functions/api.mjs ›
-- "me.focusOutline.set". Safe to run again.

ALTER TABLE people ADD COLUMN IF NOT EXISTS focus_outline BOOLEAN NOT NULL DEFAULT FALSE;
