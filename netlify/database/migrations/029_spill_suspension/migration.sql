-- 029_spill_suspension — A SUSPENSION BADGER SPILL ASKED FOR, AND ONLY THAT ONE, IS SPILL'S TO LIFT. 11 October 2026.
--
-- Exchange item CONNECT-NEW-SUPPORTER-DEFAULTS-AND-SUSPEND-2026-10-11, contract §13 (spillSuspendAccount in
-- netlify/actions/spill.mjs). The owner: suspending someone's Student Supporter account "will suspend their intranet
-- account". SPILL's suspension switches off the same `people.active` a director's does, so sign-in, sessions and every
-- list that reads `active` behave exactly as for a director's. What tells the two apart is one marker on the profile:
--
--   profile.spillSuspension = { suspended, at, held }
--
-- `suspended` and `at` are the last change Badger SPILL sent; `held` is true only while the account is switched off
-- BECAUSE Badger SPILL asked. SPILL may lift only a held suspension; one a director made stays.
--
-- WHAT THIS FILE ADDS: the rule that a director's hand on the switch makes the suspension theirs. Whenever `active`
-- really changes in a statement that did not itself change `spillSuspension`, `held` becomes false. That statement is
-- a director reactivating the account (adminSetActive, adminSavePerson, a roster upload with an Active column, a
-- restore) — none of which knows this marker exists, so the rule is written by trigger and no door can forget it, as
-- 027 does for the subject. Badger SPILL's own writes change the marker in the same statement and pass untouched.
-- The one act that moves no value, a director pressing Suspend on an account Badger SPILL already switched off, is
-- released in adminSetActive itself (netlify/actions/people.mjs), because no trigger can see a value written over
-- with itself.
--
-- Nothing else changes: no column, no row, and no account that has never been suspended by Badger SPILL.
-- Rollback: netlify/database/rollbacks/029_spill_suspension.sql.
--
-- CREATE OR REPLACE / DROP TRIGGER IF EXISTS: netlify/lib/db.mjs replays every file here on each cold start of the
-- local database.

CREATE OR REPLACE FUNCTION people_spill_suspension_release() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.active IS DISTINCT FROM OLD.active
     AND (NEW.profile -> 'spillSuspension') IS NOT DISTINCT FROM (OLD.profile -> 'spillSuspension')
     AND (NEW.profile -> 'spillSuspension' ->> 'held') = 'true' THEN
    NEW.profile := jsonb_set(NEW.profile, '{spillSuspension,held}', 'false'::jsonb);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS people_spill_suspension_release ON people;
CREATE TRIGGER people_spill_suspension_release BEFORE UPDATE OF active ON people
  FOR EACH ROW EXECUTE FUNCTION people_spill_suspension_release();
