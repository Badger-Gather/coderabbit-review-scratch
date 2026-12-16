-- 024_goal_icon — A GOAL CARRIES AN ICON, 7 October 2026.
--
-- WHY. His request of 7 October: the goals "more stylized, with icons, provide the option to change those icons". A goal
-- now carries one icon from a fixed set (GOAL_ICONS in netlify/actions/goals.mjs), chosen by a director in the goal's
-- edit form; '' draws the first of the set, so every goal that exists today keeps a sensible look with no backfill.
--
-- ADDITIVE AND SAFE TO RE-RUN. One column with a default: no row is rewritten by hand and no reader breaks, because
-- every SELECT names its columns. `IF NOT EXISTS` makes a second run a no-op.

ALTER TABLE goals ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT '';
