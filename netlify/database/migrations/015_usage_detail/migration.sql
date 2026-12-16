-- 015_usage_detail — WHAT A SEARCH FOUND, AND HOW A RESOURCE WAS OPENED. 16 September 2026.
--
-- His instruction: "I also want the resource tracker to be more specific in what was tracked,
-- including what was searched, who searched what, etc." Who searched what was already stored
-- by 014; what was missing is everything that makes a row ACTIONABLE rather than merely true.
--
-- FOUR COLUMNS, AND EACH ONE ANSWERS A QUESTION THE SCREEN COULD NOT ANSWER BEFORE.
--
--   hits     how many resources the finder was showing when the search settled. This is the
--            one that earns the migration: `hits = 0` is a search the library could not
--            answer, and that is a to-do item for the resource list rather than a statistic.
--            Before this, "housing voucher" that found nothing and "counselling" that found
--            twelve were the same row with different words. NULL for every kind except
--            `search`, because for the others there is no such number and 0 would be a lie.
--
--   filters  the need topic and refine chips that were set when the search ran, as the words
--            the member saw on the chips. "counselling" with University Resource on is a
--            different question from "counselling" alone, and the two produced identical rows.
--            Stored as the LABELS, not the ids: the id is the code's vocabulary and this table
--            is read by a person deciding what to add to the library.
--
--   via      which way out of a resource card was used — 'phone' or 'link'. 014 recorded that
--            a resource was opened and not how, so a card whose phone number is what everybody
--            actually uses looked the same as one people click through to. It changes what the
--            card should lead with.
--
--   q        the search that was on screen when a resource was opened, so an open can be tied
--            back to the search before it and a search can be seen to have SUCCEEDED. Blank
--            when somebody arrived by topic, by chip, or from Home, which is a real and common
--            case and not a missing value.
--
-- THIS DEEPENS A BY-NAME RECORD AND THAT IS A DECISION, NOT AN OVERSIGHT. With `q`, a row says
-- what one named member searched for on a mental-health resource finder AND which resource
-- they opened next. He was shown that cost in those words on 16 September 2026 and chose it,
-- the same way he chose the by-name version of the table itself. The Privacy Notice was
-- changed in the same edit — repo/modules/legal.json, section 2 — because a live legal page
-- that does not list what is recorded is false, which is iron rule 7.
--
-- NOTHING HERE IS WRITTEN ON A RENDER. Every one of the four is a property of an ACT somebody
-- performed: the search they typed, the card they opened. The surviving half of iron rule 5 is
-- untouched, and a column added later that describes something merely SHOWN is the line.
--
-- NULLABLE AND DEFAULTED, so 014's existing rows stay valid and read as "not recorded" rather
-- than as zero, empty or unknown-but-asserted. Backfilling them would be inventing data.

ALTER TABLE usage ADD COLUMN IF NOT EXISTS hits    INTEGER;
ALTER TABLE usage ADD COLUMN IF NOT EXISTS filters TEXT NOT NULL DEFAULT '';
ALTER TABLE usage ADD COLUMN IF NOT EXISTS via     TEXT NOT NULL DEFAULT '';
ALTER TABLE usage ADD COLUMN IF NOT EXISTS q       TEXT NOT NULL DEFAULT '';

-- `via` is a closed set and a typo in it is a silent third category on the admin screen.
DO $$ BEGIN
  ALTER TABLE usage ADD CONSTRAINT usage_via_known CHECK (via IN ('', 'phone', 'link'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- THE ZERO-RESULT READ IS THE ONE NEW QUERY SHAPE, and it is the screen's headline table:
-- searches in a window that found nothing, most frequent first. Partial, because the rows it
-- must never walk are every row that is not a failed search.
CREATE INDEX IF NOT EXISTS usage_zero_idx ON usage (at DESC) WHERE kind = 'search' AND hits = 0;
