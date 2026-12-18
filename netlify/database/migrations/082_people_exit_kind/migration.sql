-- 082 · The intranet's exit mark on a person (account-end emails, 2 December 2026).
--
-- Connect marks a member Graduated or Fired (its exit status); either mark ends the account
-- there. When an intranet record carries the mark, SPILL keeps the mark it last saw on the
-- person (people.mjs › applyIntranetPerson), the way it keeps the person's title: a record
-- that doesn't send it leaves the stored mark as it is. The stored mark is what lets the
-- graduation email (domain/membership.mjs) fire on the marking itself — exactly once, even
-- when the account had already ended — and stand down if the mark is lifted before it goes.
-- Add-only, with a default: safe to run again (ADD COLUMN IF NOT EXISTS).

ALTER TABLE people ADD COLUMN IF NOT EXISTS exit_kind TEXT NOT NULL DEFAULT '';
