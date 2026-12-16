-- 020_recognition — CUSTOM BADGES, MANUAL AWARDS AND SCHEDULED CHALLENGES. 3 October 2026.
--
-- His brief of 3 October 2026, 21:08, and his answers that followed: super admins alone award
-- points and badges; a member takes part in a challenge by pressing Join, with an optional short
-- entry (words or a link); an Earned custom badge is earned by an existing counter reaching a
-- number; a challenge may pick its winners by an automatic rule only when its creator chose one.
-- Manual points are rows in the existing `rewards` ledger (source 'manual'); nothing new here.
--
--   badge_defs        one row per custom badge an administrator defined: what it is called and
--                     says, its icon or image address, its category, whether it is available,
--                     and which of the three ways it can be had — earned (a counter and a
--                     number), awarded (by a super admin), collectible (a coin price).
--   badge_awards      one row per custom badge a member HOLDS because it was awarded, bought, or
--                     won in a challenge: who issued it, why, and for how many coins. UNIQUE on
--                     (badge, member), so a repeated press cannot issue the same badge twice.
--                     Earned custom badges are counted from the records they name, never stored.
--   challenges        one row per challenge: its words, image, instructions, winning criteria,
--                     start and end (stored as moments; entered and shown in America/Chicago),
--                     audience, whether an entry is asked for, prizes, an optional automatic
--                     winner rule, the responsible administrator, its stored state (draft,
--                     published, completed) and its result. Scheduled, Active and Awaiting results
--                     are DERIVED from the clock, so a challenge that ends while nobody is signed
--                     in is Awaiting results the moment anybody looks.
--   challenge_entries one row per member who joined a challenge, with their optional entry.
--
-- DELETE RULES. A member's holdings and entries CASCADE with their account. Removing a badge
-- definition is not offered — an administrator makes it unavailable instead — so what members
-- hold is never pulled out from under them.

CREATE TABLE IF NOT EXISTS badge_defs (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  icon           TEXT NOT NULL DEFAULT 'i-star',
  image          TEXT NOT NULL DEFAULT '',
  category       TEXT NOT NULL DEFAULT '',
  available      BOOLEAN NOT NULL DEFAULT TRUE,
  earn_counter   TEXT NOT NULL DEFAULT '',
  earn_threshold INTEGER NOT NULL DEFAULT 0 CHECK (earn_threshold >= 0),
  awardable      BOOLEAN NOT NULL DEFAULT FALSE,
  price          INTEGER CHECK (price IS NULL OR price > 0),
  created_by     TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS badge_awards (
  id       BIGSERIAL PRIMARY KEY,
  badge    TEXT NOT NULL REFERENCES badge_defs(id) ON DELETE CASCADE,
  username TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  method   TEXT NOT NULL CHECK (method IN ('awarded', 'bought', 'challenge')),
  by_admin TEXT NOT NULL DEFAULT '',
  reason   TEXT NOT NULL DEFAULT '',
  cost     INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0),
  ref      TEXT NOT NULL DEFAULT '',
  at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (badge, username)
);
CREATE INDEX IF NOT EXISTS badge_awards_user ON badge_awards (username);

CREATE TABLE IF NOT EXISTS challenges (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  image        TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  criteria     TEXT NOT NULL DEFAULT '',
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  audience     JSONB NOT NULL DEFAULT '{"kind":"all"}',
  entry_mode   TEXT NOT NULL DEFAULT 'join' CHECK (entry_mode IN ('join', 'entry')),
  prizes       JSONB NOT NULL DEFAULT '{}',
  auto_rule    JSONB,
  owner        TEXT NOT NULL DEFAULT '',
  state        TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'completed')),
  result       JSONB,
  created_by   TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS challenge_entries (
  challenge TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  username  TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  body      TEXT NOT NULL DEFAULT '',
  link      TEXT NOT NULL DEFAULT '',
  at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (challenge, username)
);
