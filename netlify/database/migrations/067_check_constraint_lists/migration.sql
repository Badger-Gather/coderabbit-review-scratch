-- 067 · The full CHECK-constraint lists, asserted as their own migration (publish repair,
-- 22 November 2026).
--
-- Migration 061 widens people_account_kind_ck with 'local', and migration 065 widens
-- outbound_messages_recipient_kind_ck with 'platform'. During the 22 November publish
-- assembly the same two widenings were also edited into migrations 019 and 035 — files
-- production had already applied, whose recorded content may not change (Netlify refuses
-- a deploy whose applied migrations differ from what it recorded). The repair restores
-- 019 and 035 to their applied content; this migration carries the widened lists so the
-- intent stands in the sequence under its own number.
--
-- By the time this runs, 061 and 065 have already set both lists, so these re-adds
-- validate existing rows against the widest list ever in force and change nothing.
--
-- Safe to run again: DROP CONSTRAINT IF EXISTS plus the re-add is idempotent.

ALTER TABLE people DROP CONSTRAINT IF EXISTS people_account_kind_ck;
ALTER TABLE people ADD CONSTRAINT people_account_kind_ck CHECK (account_kind IN ('intranet', 'master', 'fixture', 'test', 'local'));

ALTER TABLE outbound_messages DROP CONSTRAINT IF EXISTS outbound_messages_recipient_kind_ck;
ALTER TABLE outbound_messages ADD CONSTRAINT outbound_messages_recipient_kind_ck
  CHECK(recipient_kind IN ('submitter','person','applicant','test','subscriber','platform'));
