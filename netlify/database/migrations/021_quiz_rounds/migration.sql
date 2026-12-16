-- 021_quiz_rounds — EACH ANSWER SAVED AS IT IS GIVEN, ONCE. 3 October 2026.
--
-- His brief of 3 October 2026, 23:20 (WTB-21, WTB-26, WTB-27): a round survives an accidental
-- click outside the game, a closed window or a page left; resuming never pays a reward twice or
-- uses a power-up twice; the reward shown after a correct answer is the reward credited; and coins
-- follow difficulty, variety, unfamiliar faces, improvement and answers given under sabotage.
--
-- So an answer is sent the moment it is checked, and these four columns let the server do the rest:
--   qid    the question's own id, made by the browser. UNIQUE per player, so the same answer sent
--          twice (a retry after a dropped connection, a resumed round) is found and not paid again.
--   rid    the round it belongs to, so the round bonus and the daily challenge count one round, and
--          "a match you missed before" means before this round — a miss and a fix inside one round
--          is not an improvement.
--   bonus  which coin bonuses the answer earned, comma-separated (new · improve · sabotage · round ·
--          initials), so the weekly limit on improvement bonuses counts what was paid.
--   nfmt   how a name was shown (full · ii · il · fl). Only a full name is evidence that the player
--          knows somebody's name (his rule, WTB-24).
-- Every existing row keeps working: the new columns are blank or NULL for answers saved before today.

ALTER TABLE people_quiz ADD COLUMN IF NOT EXISTS qid TEXT;
ALTER TABLE people_quiz ADD COLUMN IF NOT EXISTS rid TEXT;
ALTER TABLE people_quiz ADD COLUMN IF NOT EXISTS bonus TEXT NOT NULL DEFAULT '';
ALTER TABLE people_quiz ADD COLUMN IF NOT EXISTS nfmt TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS people_quiz_player_qid ON people_quiz (player, qid) WHERE qid IS NOT NULL;
CREATE INDEX IF NOT EXISTS people_quiz_player_rid ON people_quiz (player, rid) WHERE rid IS NOT NULL;
