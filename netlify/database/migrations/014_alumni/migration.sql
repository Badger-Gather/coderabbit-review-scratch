-- Badger SPILL — alumni. 2026-10-09.
--
-- The owner's request (9 October 2026): feature alumni on the public site, filterable by academic year,
-- with a form where alumni share their email, and "have it automatically update as the years go by".
--
-- The Alumni page lists only program years that have ended (the year turns on 1 July, Madison time), so
-- a year joins the page by itself when it ends. Who served in a year comes from two places:
--   · alumni: earlier cohorts, uploaded by the Membership Coordinator (Membership › Alumni). Their names
--     never go into the repository; they live only here.
--   · supporter_years: SPILL's own Student Supporters, Active in a year that has ended. Nothing to upload.
-- Anyone can be left off the page (alumni.hidden, people.alumni_hidden). Safe to run again.

CREATE TABLE IF NOT EXISTS alumni (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  role        TEXT NOT NULL DEFAULT '' CHECK (length(role) <= 120),
  start_year  INTEGER NOT NULL CHECK (start_year BETWEEN 1990 AND 2200),   -- 2015 for 2015-16
  hidden      BOOLEAN NOT NULL DEFAULT FALSE,
  is_test     BOOLEAN NOT NULL DEFAULT FALSE,
  added_by    UUID REFERENCES people(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS alumni_name_year ON alumni (lower(name), start_year, is_test);

ALTER TABLE people ADD COLUMN IF NOT EXISTS alumni_hidden BOOLEAN NOT NULL DEFAULT FALSE;

-- The Alumni page's form: alumni who want updates. Seen only by Membership (membership.roster); SPILL sends
-- them nothing by itself. One row per address: signing up again updates it.
CREATE TABLE IF NOT EXISTS alumni_signups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  email       TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  years       TEXT NOT NULL DEFAULT '' CHECK (length(years) <= 120),
  is_test     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS alumni_signups_email ON alumni_signups (lower(email), is_test);
