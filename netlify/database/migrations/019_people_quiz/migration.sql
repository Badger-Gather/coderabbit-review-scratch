-- 019_people_quiz — WHO'S THAT BADGER? AND THE SHARED REWARDS. 3 October 2026.
--
-- WHAT IT STORES. Five tables.
--   people_quiz        one row per question a member answered in Who's That Badger?: who answered,
--                      the person it was about (when one person), what it asked, the points it was
--                      worth and earned, any extra from a boost, whether the face-to-name part was
--                      right, whether a hint or retry was used, whether a sabotage effect was on,
--                      which mode it was played in, and the coins it earned. Not the options shown,
--                      not the time taken.
--   people_quiz_items  one row per item bought or granted: who paid, who holds or receives it, what,
--                      for how many coins, and its state — in the inventory, active (with questions
--                      left), used, or blocked by a shield.
--   people_quiz_daily  one row per daily challenge claimed.
--   people_quiz_trail  one row per Treasure Trail chest opened, the choice and the coins.
--   rewards            THE SHARED LEDGER: one row per reward from anything other than a quiz answer —
--                      a weekly shoutout, goal progress, a completed goal, an event opened, a sign-up
--                      link opened, a verified training completion, an administrator's correction,
--                      and (later) another quiz. `dkey` is UNIQUE, so the same act can never be
--                      rewarded twice whatever refreshes, retries or second tabs do.
--
-- HIS RULINGS OF 3 OCTOBER 2026, AND THE RULE THEY WIDEN. Iron rule 9 said "no leaderboards" and
-- "no record of what anyone opened". He asked for leaderboards, recognition statistics, coins, a
-- shop, sabotage, weekly modes, and rewards for shoutouts, goals, training and two event acts —
-- opening an event's details and opening its sign-up link. A row is written only when somebody
-- ACTS (answers, buys, uses, claims, posts, completes, presses) — never because something was shown.
-- netlify/actions/peoplequiz.mjs and netlify/lib/rewards.mjs carry his words and that boundary.
--
-- DELETE RULES. A player's, buyer's or member's own rows CASCADE with their account. `subject` (the
-- person a question was about) is SET NULL: the player keeps the points, and every recognition
-- reader skips a NULL subject.
--
-- KEPT WHILE THE ACCOUNT EXISTS. The privacy notice (section 7) says so in the same edit.

CREATE TABLE IF NOT EXISTS people_quiz (
  id          BIGSERIAL PRIMARY KEY,
  player      TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  subject     TEXT REFERENCES people(username) ON DELETE SET NULL,
  level       TEXT NOT NULL CHECK (level IN ('easy', 'medium', 'hard')),
  asks        TEXT NOT NULL DEFAULT '',
  points      INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  extra       INTEGER NOT NULL DEFAULT 0 CHECK (extra >= 0),
  max_points  INTEGER NOT NULL DEFAULT 0 CHECK (max_points >= 0),
  full_marks  BOOLEAN NOT NULL DEFAULT FALSE,
  name_tested BOOLEAN NOT NULL DEFAULT FALSE,
  name_right  BOOLEAN NOT NULL DEFAULT FALSE,
  sabotaged   BOOLEAN NOT NULL DEFAULT FALSE,
  assisted    BOOLEAN NOT NULL DEFAULT FALSE,
  mode        TEXT NOT NULL DEFAULT 'practice' CHECK (mode IN ('practice', 'mystery', 'trail', 'relay')),
  coins       INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS people_quiz_player_at ON people_quiz (player, at);
CREATE INDEX IF NOT EXISTS people_quiz_subject_at ON people_quiz (subject, at) WHERE name_tested;
CREATE INDEX IF NOT EXISTS people_quiz_mode_at ON people_quiz (mode, at);

CREATE TABLE IF NOT EXISTS people_quiz_items (
  id           BIGSERIAL PRIMARY KEY,
  buyer        TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  owner        TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  item         TEXT NOT NULL,
  cost         INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0),
  state        TEXT NOT NULL DEFAULT 'inv' CHECK (state IN ('inv', 'active', 'used', 'blocked')),
  uses_left    INTEGER NOT NULL DEFAULT 0 CHECK (uses_left >= 0),
  charge       INTEGER NOT NULL DEFAULT 0,
  source       TEXT NOT NULL DEFAULT 'shop',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS people_quiz_items_owner ON people_quiz_items (owner, state, item);
CREATE INDEX IF NOT EXISTS people_quiz_items_buyer ON people_quiz_items (buyer, activated_at);

CREATE TABLE IF NOT EXISTS people_quiz_daily (
  player TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  day    DATE NOT NULL,
  coins  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, day)
);

CREATE TABLE IF NOT EXISTS people_quiz_trail (
  player TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  week   DATE NOT NULL,
  stop   INTEGER NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('sure', 'mystery')),
  coins  INTEGER NOT NULL DEFAULT 0,
  at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player, week, stop)
);

CREATE TABLE IF NOT EXISTS rewards (
  id        BIGSERIAL PRIMARY KEY,
  username  TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  source    TEXT NOT NULL,
  ref       TEXT NOT NULL DEFAULT '',
  dkey      TEXT NOT NULL UNIQUE,
  points    INTEGER NOT NULL DEFAULT 0,
  coins     INTEGER NOT NULL DEFAULT 0,
  board     TEXT NOT NULL DEFAULT '',
  reason    TEXT NOT NULL DEFAULT '',
  earned_on DATE NOT NULL,
  by_admin  TEXT NOT NULL DEFAULT '',
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS rewards_user ON rewards (username, source, earned_on);
CREATE INDEX IF NOT EXISTS rewards_board ON rewards (board, earned_on) WHERE board <> '';
