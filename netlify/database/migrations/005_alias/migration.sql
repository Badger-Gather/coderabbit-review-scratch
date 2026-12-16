-- 005 · One account, more than one address to sign in with.
--
-- Nicholas, 1 August 2026: "I want to have one account where I can sign in with either
-- nicholas or sinn @badgersupports.org."
--
-- WHY A TABLE AND NOT A COLUMN ON `people`. An alias has to be unique across the WHOLE roster
-- or two accounts could claim the same address and sign-in would have to pick one. A primary
-- key on the address is the database saying that, once, instead of every write path
-- remembering to check. A column holding a list can hold a duplicate and nothing notices.
--
-- WHY IT IS NOT A SECOND ACCOUNT. Everything the site holds about a person is keyed on
-- `people.username` — progress, prefs, credentials, sessions, sign-ins, grants, the edit log.
-- An alias resolves to that username BEFORE any of it is touched, so there is exactly one
-- record, one password, one training history, whichever address was typed.
--
-- ON DELETE CASCADE, because an alias to an account that no longer exists is an address that
-- silently stops working with no row anywhere explaining why.
CREATE TABLE IF NOT EXISTS person_alias (
  alias      TEXT        PRIMARY KEY,
  username   TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  note       TEXT,
  added_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS person_alias_user ON person_alias (username);
