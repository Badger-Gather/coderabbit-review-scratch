-- 016_goals — STAFF GOALS, 2 October 2026.
--
-- WHAT IT STORES. A goal somebody has been set: its name, the sentence saying what finishing
-- it means, a deadline, a colour family, who set it, how far along it is, and whether it ended
-- complete or not. Beside it, one row per UPDATE anybody wrote against that goal — the owner's
-- own notes and a director's — newest first on every screen that reads them.
--
-- TWO TABLES, NOT A jsonb COLUMN ON `people`. Goals are written by many directors and by the
-- person who owns them, often in the same minute, and `people.profile` is read-modify-write on
-- a whole object: two saves a second apart and the second one silently discards the first
-- one's. That is the C5 lesson this schema exists to avoid. A row loses nothing.
--
-- WHO READS IT. The person, on their own Training page. Any director, on Admin › Training ›
-- Goals Progress and on a person's page. Nobody else: there is no public door and no member
-- door to anybody else's goals.
--
-- ON DELETE CASCADE, twice, and the reason differs between them. On `goals.username` it is the
-- rule every member record on this site already follows (migration 014's own header): when an
-- account is removed, what was set for that person goes with it, because a goal naming somebody
-- the site no longer has is a record nobody can act on and nobody can correct. On
-- `goal_updates.goal_id` it is structural — an update is part of its goal and has no meaning
-- without it, so deleting a goal that carried six updates must not leave six orphans behind.
--
-- IT SHIPS HIDDEN. Nothing here says so: visibility is one kv row, `goals_settings`, written by
-- `adminSetGoalsSettings` in netlify/actions/goals.mjs. The tables fill before the feature is
-- unveiled on purpose, so directors can load a term's goals and then show them all at once.
--
-- THE DEADLINE RULE IS NOT A TRIGGER. A goal leaves the current list when it is completed or
-- when its deadline passes, and that second half is applied ON READ — one bounded UPDATE at the
-- top of each reader in netlify/actions/goals.mjs — because nothing in this backend runs on a
-- schedule. The same reasoning migration 014's retention purge is written against. `state` is
-- therefore always the answer, and no screen has to re-derive it from `due`.

CREATE TABLE IF NOT EXISTS goals (
  id         TEXT PRIMARY KEY,                       -- randomId() from netlify/lib/store.mjs
  username   TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  info       TEXT NOT NULL DEFAULT '',               -- shown under "Information"
  dir        TEXT NOT NULL DEFAULT '',               -- colour family; '' = the person's own directorate
  due        DATE NOT NULL,
  started    DATE NOT NULL DEFAULT CURRENT_DATE,
  set_by     TEXT NOT NULL DEFAULT '',               -- display name of the director who added it
  pct        INTEGER NOT NULL DEFAULT 0 CHECK (pct BETWEEN 0 AND 100),
  state      TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','complete','notcomplete')),
  closed_at  TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The three reads this table has, all of them (username, state, due) in that order: one
-- person's current list sorted by deadline, the deadline sweep, and the per-person roll-up
-- Goals Progress draws.
CREATE INDEX IF NOT EXISTS goals_user ON goals(username, state, due);

CREATE TABLE IF NOT EXISTS goal_updates (
  id        BIGSERIAL PRIMARY KEY,
  goal_id   TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  author    TEXT NOT NULL,                           -- username of who wrote it
  from_pct  INTEGER NOT NULL,
  to_pct    INTEGER NOT NULL,
  body      TEXT NOT NULL DEFAULT '',
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Newest first is the only order any screen shows these in, so the index carries the sort.
CREATE INDEX IF NOT EXISTS goal_updates_goal ON goal_updates(goal_id, at DESC);
