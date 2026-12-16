-- 017_goal_removed — A GOAL CAN BE REMOVED AND IS KEPT, 3 October 2026.
--
-- WHY. His ruling of 3 October: a director can remove a goal set by mistake or on the wrong
-- person. His standing rule is that anything retired is archived, never deleted, so a removed
-- goal keeps its row and its updates and takes a fourth state, `removed`, which every reader in
-- netlify/actions/goals.mjs leaves out. Nothing else about the table changes.
--
-- WHY THE CONSTRAINT IS FOUND RATHER THAN NAMED. 016 declared the CHECK inline on the column, so
-- Postgres chose its name. Dropping it by a guessed name would leave the old check standing if
-- the guess were wrong, and every removal would then fail on it. So this drops whichever CHECK
-- on `goals` mentions `state`, and adds one with a name of its own. Re-running it finds the new
-- one, drops it and adds it again, which is the same end state.

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'goals'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%state%'
  LOOP
    EXECUTE format('ALTER TABLE goals DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE goals ADD CONSTRAINT goals_state_known
  CHECK (state IN ('active', 'complete', 'notcomplete', 'removed'));
