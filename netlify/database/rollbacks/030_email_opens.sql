-- Rollback for 030_email_opens. Run by hand, only after removing netlify/actions/opens.mjs, the /o/ branch in
-- netlify/functions/api.mjs and the send_id writes in netlify/actions/mail.mjs — without them nothing reads these.
--
-- THE COUNTS GO WITH THE TABLES; copy the Email Opens screen's figures first if they are wanted. The sender list
-- (kv email_owner_accounts) is removed too: with the actions gone nothing reads it, and Admin › Email's Send, tests
-- and announcements answer for every super admin again, as before 030.

DELETE FROM kv WHERE key = 'email_owner_accounts';
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS send_id;
DROP TABLE IF EXISTS email_codes;
DROP TABLE IF EXISTS email_opens;
DROP TABLE IF EXISTS email_sends;
