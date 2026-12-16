-- The edit log.
--
-- Every administrative write, with who did it, when, what changed, and what it looked like
-- before. Written 30 July 2026 as the first half of the insurance work: when a director says
-- "the resources page lost half its rows overnight", this is the table that answers.
--
-- It records; it does not judge. There is no "suspicious" flag, no severity, no score. A row
-- is a fact about a write that happened.
--
-- What it is NOT, and this is a hard line: it is not a record of what anybody LOOKED at.
-- Reads are never written here. The rule the site states in its own privacy notice is that
-- stated actions are stored and observed behaviour is not, and an admin opening a pane is
-- observed behaviour. The router enforces this structurally — a row is written only when the
-- database was actually modified — so a new read-only action cannot start logging by accident.

CREATE TABLE IF NOT EXISTS edits (
  id          BIGSERIAL   PRIMARY KEY,
  ts          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor       TEXT        NOT NULL DEFAULT '',   -- the username that made the change
  actor_name  TEXT        NOT NULL DEFAULT '',   -- as it was spelled at the time; people leave
  tier        TEXT        NOT NULL DEFAULT '',   -- their tier at the time, for the same reason
  action      TEXT        NOT NULL,              -- the action name, e.g. adminSaveResources
  label       TEXT        NOT NULL DEFAULT '',   -- what that action is called in plain words
  target      TEXT        NOT NULL DEFAULT '',   -- what was written: an area id, a username, an event id
  summary     TEXT        NOT NULL DEFAULT '',   -- one line a person can read without opening it
  prev        JSONB,                             -- what it was. NULL means "nothing was there"
  next        JSONB,                             -- what it became. NULL means "it was removed"
  ip          TEXT        NOT NULL DEFAULT ''
);

-- The three ways this table is ever read: newest first, one person's writes, one action's
-- history. Nothing scans it.
CREATE INDEX IF NOT EXISTS edits_ts        ON edits (ts DESC);
CREATE INDEX IF NOT EXISTS edits_actor_ts  ON edits (actor, ts DESC);
CREATE INDEX IF NOT EXISTS edits_action_ts ON edits (action, ts DESC);
