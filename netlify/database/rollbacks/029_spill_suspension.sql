-- Rollback for 029_spill_suspension. Run by hand, only after removing spillSuspendAccount from
-- netlify/actions/spill.mjs — without the action nothing sets `held`, and without this trigger a
-- director's reactivation would leave a stale `held` behind for a returning action to lift.
--
-- THE MARKERS ARE KEPT. profile.spillSuspension is the record of what Badger SPILL asked and when;
-- an account switched off at SPILL's request stays switched off, and a director reactivates it.

DROP TRIGGER IF EXISTS people_spill_suspension_release ON people;
DROP FUNCTION IF EXISTS people_spill_suspension_release();
