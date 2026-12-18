-- 078 · An agreement whose words Connect no longer holds is not offered again (28 November 2026).
--
-- The owner's legal-save ruling of 28 November 2026 — "I only want members to have to accept a new
-- version when I explicitly say so" — makes an ordinary save in Connect edit the current version's
-- words in place. The words a correction replaced are gone from Connect's store, so recorded
-- evidence naming them is answered `unknown-revision` for good: there is nothing there to check
-- the pair against. Until now such a row was offered again on every sync, forever.
--
-- intranet_refused_at is set when Connect gives that answer. The row stays SPILL's own record and
-- still counts here exactly as before; only the delivery is finished. intranet_synced_at keeps its
-- one meaning — Connect recorded the agreement — and is never set for a refused row.
-- Safe to run again.

ALTER TABLE policy_acceptances ADD COLUMN IF NOT EXISTS intranet_refused_at TIMESTAMPTZ;

DROP INDEX IF EXISTS policy_acceptances_unsynced;
CREATE INDEX IF NOT EXISTS policy_acceptances_unsynced ON policy_acceptances (id)
  WHERE intranet_synced_at IS NULL AND intranet_refused_at IS NULL;
