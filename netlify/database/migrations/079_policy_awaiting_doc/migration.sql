-- 079_policy_awaiting_doc — 'pending' RETURNS, WITH A NEW MEANING (CF-33,
-- ruled 21 November 2026; rebuilt 30 November 2026).
--
-- Migration 063 retired the 'pending' sync state because its meaning died
-- with the Connect → Doc writer: it meant "Connect owes the Doc a send".
-- The workflow audit's CF-33 found the opposite gap: an own entry created
-- already mapped to a section of the governing Doc carries text the Doc has
-- never held, and nothing on the entry said so until the poller's first
-- differing arrival silently replaced it.
--
-- 'pending' now means exactly that and nothing else: this entry's text is
-- AWAITING THE DOC — set when an entry is created (or first mapped) with a
-- Doc mapping, and cleared to 'synced' by the first sync arrival that
-- confirms the text (policySyncFromDoc, whether it applies or heals).
-- Nothing is owed to the Doc and nothing is ever sent; the direction is
-- unchanged. No row is rewritten by this migration: entries already mapped
-- keep the state they carry, and the flag is stamped from the next mapped
-- create or first mapping onward.
--
-- Numbering note: the CF build carried this as 068 on its own base; on
-- current main it lands as 079 (078 is claimed by the focus-outline
-- branch). Renumber at assembly if that branch does not land.
--
-- Re-runnable.

ALTER TABLE policy_index DROP CONSTRAINT IF EXISTS policy_index_sync_state_check;
ALTER TABLE policy_index ADD CONSTRAINT policy_index_sync_state_check
  CHECK (sync_state IN ('none', 'synced', 'pending'));
