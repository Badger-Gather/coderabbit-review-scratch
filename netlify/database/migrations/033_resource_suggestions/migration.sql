-- 033_resource_suggestions — RESOURCE SUGGESTIONS, 20 October 2026 (SUGGEST-20OCT).
--
-- WHY. His message of 20 October: "similar to the games, I want an ability for people to make suggerstions for
-- updating the resoruces, when they click on the flag, they should be able to make a suggestion for a particular
-- field, it should show them what the original field says". One row is one suggestion: a member chose a field of one
-- resource, read what it says, wrote what it should say and pressed Send Suggestion. Nothing is written because a
-- resource, its flag or the form was shown.
--
-- THE NAME IS KEPT, as it is on an issue report (025): a suggestion nobody can ask about is one nobody can check.
--
-- `res` is the resource's id and `rname` its name as the member saw it; `field` is which part (`other` for anything
-- the list does not name); `was` is what that part said on the member's screen, so a row says what it was correcting
-- after the resource has changed. netlify/actions/suggestions.mjs bounds every column before it is written.
--
-- RETENTION. An open suggestion is kept until a director closes it; a closed one (done or dismissed) is deleted 12
-- months after it was closed, the period issue reports get. Enforced by the read in netlify/actions/suggestions.mjs,
-- so it is visible in the code that reads the table.
--
-- ON DELETE CASCADE, the rule issue reports follow: when an account is removed, what that person sent goes with it.
-- A merge moves the absorbed account's suggestions to the kept one first (netlify/actions/people.mjs).
--
-- ADDITIVE AND SAFE TO RE-RUN. `IF NOT EXISTS` makes a second run a no-op.

CREATE TABLE IF NOT EXISTS resource_suggestions (
  id         BIGSERIAL PRIMARY KEY,
  username   TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  res        TEXT NOT NULL,
  rname      TEXT NOT NULL DEFAULT '',
  field      TEXT NOT NULL,
  was        TEXT NOT NULL DEFAULT '',
  page       TEXT NOT NULL DEFAULT '',
  words      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'dismissed')),
  status_by  TEXT NOT NULL DEFAULT '',
  status_at  TIMESTAMPTZ,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The reads this table has: the Admin list (open first, newest first) and one member's last 24 hours (the send limit).
CREATE INDEX IF NOT EXISTS resource_suggestions_status_at_idx ON resource_suggestions (status, at DESC);
CREATE INDEX IF NOT EXISTS resource_suggestions_username_at_idx ON resource_suggestions (username, at DESC);
