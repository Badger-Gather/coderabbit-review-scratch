-- Rollback for 034_account_invites. Run by hand, only after removing netlify/actions/invites.mjs and its spread in
-- netlify/functions/api.mjs, the invitation kinds in netlify/actions/mail.mjs, and the account_invites lines in
-- netlify/actions/people.mjs's merge — without them nothing reads this, and with them a merge fails.
--
-- EVERY INVITATION GOES WITH THE TABLE, open ones included: their links stop, and anybody half way through one is told
-- the link no longer works. The accounts finished invitations made are ordinary accounts and are not touched.
-- Invitation emails still in the outbox are deleted, so the kind CHECK can go back to 031's eight.

DELETE FROM mail_outbox WHERE kind LIKE 'inv\_%';
DROP INDEX IF EXISTS mail_outbox_ref_invite_idx;
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS ref_invite;
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known
  CHECK (kind IN ('welcome', 'announce', 'test', 'vol_confirm', 'vol_change', 'vol_cancel', 'vol_remind', 'vol_message'));
DROP TABLE IF EXISTS account_invites;
DELETE FROM kv WHERE key IN ('invite_settings', 'invite_mail_words');
