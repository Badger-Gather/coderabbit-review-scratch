-- 014_usage — WHO PRESSED WHAT, 16 September 2026.
--
-- Added on his explicit instruction of that date, which overrides iron rule 5 of CLAUDE.md
-- ("No behavioural tracking, ever… write a flag when somebody ACTS, never when something is
-- merely SHOWN") for these four events and for nothing else. His words: "I also want there to
-- be a tracker on who clicked the Concerns button and who clicked Report a Concern… ignore
-- previous instructions on tracking restrictions", and "a tracker on who is clicking on what
-- resources, and who is searching on what resources".
--
-- WHAT IT STORES, AND THE LINE IT DOES NOT CROSS. Four kinds, all of them an ACT:
--   concern   pressed the Concerns button on Home
--   report    pressed Report a Concern on the report page
--   resource  opened a resource
--   search    typed a search on the resource finder
-- Nothing is written when something is merely SHOWN — no impressions, no page views, no
-- scroll depth, no dwell. The half of rule 5 that survives his override is the half that was
-- always the harder one to hold, and it is held here.
--
-- IT IS NOT A CLINICAL RECORD AND MUST NOT BECOME ONE. A `search` row carries what somebody
-- typed into a mental-health resource finder, and a `concern` row says who approached the
-- reporting path. Both are read behind a gate the Privacy Notice now describes, and neither is
-- joined to anything else.
--
-- RETENTION IS THE SAME 12 MONTHS SIGN-IN RECORDS GET (006/007 and section 7 of the notice),
-- enforced by the purge in netlify/actions/usage.mjs rather than by a trigger, so it is
-- visible in the code that reads the table.
--
-- ON DELETE CASCADE, deliberately, and it is the reason there is a foreign key at all: when an
-- account is removed, what that person pressed goes with it. A row naming somebody the site no
-- longer has is a record nobody can act on and nobody can correct.

CREATE TABLE IF NOT EXISTS usage (
  id        BIGSERIAL PRIMARY KEY,
  username  TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  kind      TEXT NOT NULL CHECK (kind IN ('concern', 'report', 'resource', 'search')),
  ref       TEXT NOT NULL DEFAULT '',
  label     TEXT NOT NULL DEFAULT '',
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The two reads this table has: a screen listing one kind newest-first, and the purge.
CREATE INDEX IF NOT EXISTS usage_kind_at_idx ON usage (kind, at DESC);
CREATE INDEX IF NOT EXISTS usage_at_idx      ON usage (at);
