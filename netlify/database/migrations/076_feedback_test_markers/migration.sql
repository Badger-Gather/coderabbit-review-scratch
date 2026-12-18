-- 076 · A test marker on the two feedback tables (test-marking set, 28 November 2026).
--
-- A rating and a testimonial are stored apart on purpose (migration 006): neither row holds a
-- case, a person or an address, so nothing can join either one back to the fictional world that
-- produced it. That unlinkability is the privacy design and it stays — but it also meant the
-- Development Mode scenario world's own rating and testimonial (SC-26 seeds one of each with
-- the same inserts the recipient page makes) could not be told from real feedback anywhere:
-- the Today "Testimonials to Review" card could never carry the Test pill, the review screen
-- showed no mark, and the fictional rating sat silently inside the ratings summary's counts
-- and average.
--
-- The marker says only that the row is Development Mode fictional data. It names nobody and
-- links to nothing: the recipient page's inserts keep the default (false); only the SC-26
-- seed sets it. Safe to run again: ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE testimonial_submissions ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE experience_ratings ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
