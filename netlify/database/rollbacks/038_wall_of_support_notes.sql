-- Rollback for 038_wall_of_support_notes. Run by hand, only after removing publicWallNotes from netlify/actions/public.mjs,
-- adminWallNotes and adminSetWallNote from netlify/actions/suggestions.mjs, and the wall-note branch of publicFormIngest. Every
-- note goes with the table, and the website's next read has no answer.
DROP TABLE IF EXISTS wall_of_support_notes;
