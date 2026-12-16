-- 022_compass — BADGER COMPASS, the resource-learning game. Staged 4 October 2026.
-- THE NUMBER IS PROVISIONAL: it is re-checked against the finished overnight build at integration
-- and renumbered if that build added a 022 of its own.
--
-- WHAT IT STORES. Four tables, and the shared `rewards` ledger (migration 019) for points and coins.
--   compass_self      what a member SAID about a resource, privately: how familiar it is
--                     ("New to me" … "Could help someone find it"), and — only if they chose to
--                     answer — whether they have interacted with it. `disc_at` is set when they
--                     finish its introduction card (an act, never a page shown or a time spent).
--                     Nobody but the member reads a row; group summaries use only members who
--                     switched the summaries preference on, and only in groups of ten or more.
--   compass_attempts  one row per answer a member CHECKED: the question, its version, the
--                     resources and objective it assessed, the marks, whether it was assisted
--                     (Learn First or Show Me before answering), answered with the source open,
--                     or a Second Look retry, and whether it paid. Not the options shown, not the
--                     time taken. `aid` is the answer's own id, unique per player, so a resent
--                     answer is found and never paid twice.
--   compass_slots     the day's reward-bearing answers, numbered; the primary key is what stops a
--                     second tab taking slot 21 of a 20-a-day allowance.
--   compass_pairs     each resource-objective rewarded today, so alternate wordings of the same
--                     question cannot pay twice in one day.
--
-- DELETE RULES. Every row CASCADES with the member's account. A member can clear their own
-- familiarity and experience answers at any time (compassForget).
-- KEPT WHILE THE ACCOUNT EXISTS. The privacy-notice sentence is drafted with this migration and
-- is pasted before Compass reaches members.

CREATE TABLE IF NOT EXISTS compass_self (
  username  TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  rid       TEXT NOT NULL,
  fam       TEXT NOT NULL DEFAULT '' CHECK (fam IN ('', 'new', 'heard', 'know', 'help', 'skip')),
  exp       TEXT[] NOT NULL DEFAULT '{}',
  disc_at   TIMESTAMPTZ,
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (username, rid)
);

CREATE TABLE IF NOT EXISTS compass_attempts (
  id        BIGSERIAL PRIMARY KEY,
  player    TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  aid       TEXT NOT NULL,
  rnd       TEXT NOT NULL DEFAULT '',
  qid       TEXT NOT NULL,
  qv        INTEGER NOT NULL DEFAULT 1,
  src       TEXT NOT NULL DEFAULT '',
  rids      TEXT[] NOT NULL DEFAULT '{}',
  obj       TEXT NOT NULL,
  level     TEXT NOT NULL CHECK (level IN ('easy', 'medium', 'hard')),
  earned    INTEGER NOT NULL DEFAULT 0 CHECK (earned >= 0),
  max_pts   INTEGER NOT NULL DEFAULT 0 CHECK (max_pts >= 0),
  ok        BOOLEAN NOT NULL DEFAULT FALSE,
  assisted  BOOLEAN NOT NULL DEFAULT FALSE,
  open_src  BOOLEAN NOT NULL DEFAULT FALSE,
  retry     BOOLEAN NOT NULL DEFAULT FALSE,
  paid      BOOLEAN NOT NULL DEFAULT FALSE,
  points    INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  coins     INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  why       TEXT NOT NULL DEFAULT '',
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player, aid)
);
CREATE INDEX IF NOT EXISTS compass_attempts_player_at ON compass_attempts (player, at);
CREATE INDEX IF NOT EXISTS compass_attempts_rnd ON compass_attempts (player, rnd) WHERE rnd <> '';

CREATE TABLE IF NOT EXISTS compass_slots (
  username  TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  day       DATE NOT NULL,
  slot      INTEGER NOT NULL CHECK (slot >= 1),
  aid       TEXT NOT NULL,
  PRIMARY KEY (username, day, slot)
);

CREATE TABLE IF NOT EXISTS compass_pairs (
  username  TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  day       DATE NOT NULL,
  pair      TEXT NOT NULL,
  aid       TEXT NOT NULL,
  PRIMARY KEY (username, day, pair)
);

-- THE SCENARIO an answer belongs to (Interactive Resource Adventures, 4 Oct 2026). A map, line or list
-- version of one scenario shares it, so a change of presentation is never read as retained learning.
ALTER TABLE compass_attempts ADD COLUMN IF NOT EXISTS scn TEXT NOT NULL DEFAULT '';
