-- Badger SPILL — a Student Supporter's away dates (START-HERE S5: availability date ranges). 2026-10-30.
--
-- A Student Supporter adds the days they will be away ("away 1–15 Dec") under Your Account. While a range is near or
-- under way, matching offers them no SPILL whose response could fall due in it, and reminders sent by hand wait until
-- they are back (netlify/lib/domain/away.mjs). The yearly Available switch (supporter_years.availability) is unchanged:
-- Unavailable still means no offers at all.
--
-- away_dates   one row per range a person added.
--   starts_on  the first day away, a Madison (America/Chicago) calendar day.
--   ends_on    the last day away, inclusive; never before starts_on.
--   Removing a range deletes its row; the audit log keeps who added and removed which days.
-- Safe to run again.

CREATE TABLE IF NOT EXISTS away_dates (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id   UUID         NOT NULL REFERENCES people(id),
  starts_on   DATE         NOT NULL,
  ends_on     DATE         NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CHECK (ends_on >= starts_on)
);
CREATE INDEX IF NOT EXISTS away_dates_person ON away_dates (person_id, ends_on);
