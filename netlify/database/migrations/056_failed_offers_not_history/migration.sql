-- 056 · A failed or never-sent offer is not history (workflow audit WF-5, owner ruling
-- 21 November 2026).
--
-- The one-person-per-SPILL index (001_core) counted every row except a withdrawn proposal, so a
-- supporter whose offer email failed (dispatch_failed), or whose approved offer was cancelled
-- before it was ever sent (cancelled with no offer_sent_at), could never be offered the same
-- SPILL again — the eligibility rule now excludes those rows from "history", and this index
-- stops blocking the replacement row the rule allows. The narrower predicate only removes rows
-- from the index, so it cannot create a uniqueness conflict on existing data.
--
-- Safe to run again: DROP INDEX IF EXISTS, then the same CREATE UNIQUE INDEX.

DROP INDEX IF EXISTS assignments_case_person_uq;
CREATE UNIQUE INDEX assignments_case_person_uq ON assignments (case_id, person_id)
  WHERE status NOT IN ('withdrawn_proposal', 'dispatch_failed')
    AND NOT (status = 'cancelled' AND offer_sent_at IS NULL);
