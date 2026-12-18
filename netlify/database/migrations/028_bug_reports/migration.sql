-- Badger SPILL — Report a Bug, on the website and in the portal. 2026-10-16.
--
-- The owner (16 October 2026): "I also want an option on the spill website to report a bug both publicly and on the
-- portal, look at how connect does this". His answer the same day: a report from the website names nobody; one from the
-- portal keeps the staff member's name, as Connect's does; both are read in Operations › Bug Reports by an admin.
--
-- bug_reports   one row per report somebody wrote and sent. Nothing is written because the form was shown.
--   source      'site' (any public page) or 'portal'.
--   person_id   the staff member who sent a portal report. NEVER set for a website report (the CHECK below): the
--               website's form keeps no name, address, network address, browser or cookie, so a SPILLer who reports a
--               bug stays nobody.
--   page        the page's path only (/, /about/, /response/): never its query or the part after #, which on the
--               private pages holds a SPILLer's or an applicant's link. A portal report keeps its screen (#/ops/queue).
--   words       what they wrote, at most 2000 characters (netlify/lib/bugs.mjs bounds it before it is written).
-- Kept while open; deleted 12 months after it is closed (Fixed or Dismissed), by the worker's housekeeping.
--
-- Safe to run again.

CREATE TABLE IF NOT EXISTS bug_reports (
  id          BIGSERIAL    PRIMARY KEY,
  source      TEXT         NOT NULL CHECK (source IN ('site', 'portal')),
  person_id   UUID         REFERENCES people(id) ON DELETE SET NULL,
  page        TEXT         NOT NULL DEFAULT '',
  words       TEXT         NOT NULL CHECK (length(words) BETWEEN 1 AND 2000),
  status      TEXT         NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fixed', 'dismissed')),
  status_by   UUID         REFERENCES people(id) ON DELETE SET NULL,
  status_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT bug_reports_site_names_nobody CHECK (source = 'portal' OR person_id IS NULL)
);
CREATE INDEX IF NOT EXISTS bug_reports_status ON bug_reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS bug_reports_person ON bug_reports (person_id, created_at DESC);
