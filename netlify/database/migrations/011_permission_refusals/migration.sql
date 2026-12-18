-- Badger SPILL — refusals for want of a permission, so a permission problem can be found. 2026-10-09.
--
-- The owner: "think about how someone might want to investigate permission issues, make it easy for
-- them to sort, find, and fix the issue." When the server turns someone away because none of their
-- roles includes what an action needs (netlify/lib/router.mjs), it counts it here: one row per person,
-- action and day. Who, which action, which permission it needed, how many times and when. Never the
-- request itself, never SPILL text or anyone's address. Operations › Roles & Permissions lists them
-- (netlify/lib/access.mjs) for 30 days, and the worker then drops them. Safe to run again.
CREATE TABLE IF NOT EXISTS permission_refusals (
  person_id  UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  action     TEXT NOT NULL,
  needs      TEXT[] NOT NULL DEFAULT '{}',
  day        DATE NOT NULL DEFAULT CURRENT_DATE,
  times      INTEGER NOT NULL DEFAULT 1,
  first_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (person_id, action, day)
);
CREATE INDEX IF NOT EXISTS permission_refusals_day ON permission_refusals (day);
