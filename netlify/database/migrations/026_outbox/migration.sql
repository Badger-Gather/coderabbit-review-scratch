-- 026_outbox — THE INTRANET'S EMAIL TO ITS ACCOUNT HOLDERS, 8 October 2026 (WELCOME-EMAIL).
--
-- WHY. His request of 8 October: "Build an automated email system that introduces new account holders to the Badger
-- Supports intranet", with a review before any send, emails he can leave pending, an announcement he sends to the
-- people he chooses, and settings for what each email says, when it goes and who gets it. One row is one email to one
-- person: a welcome queued because their account was made, an announcement he prepared, or a test he sent himself.
--
-- THE SITE SENDS NOTHING. A Google Apps Script in a Badger Supports Google account asks for approved rows through
-- `mailTransport` (netlify/actions/mail.mjs), sends each with Gmail, and reports what happened — the shape Badger
-- SPILL's mail transport already has. tools/apps-script/mail-sender.gs is that script.
--
-- NO EMAIL LEAVES WITHOUT A SUPER ADMIN'S PRESS. A row starts `pending`. Only Send, pressed in the review pop-up, makes
-- it `approved`, and only an approved row whose `send_after` has passed is handed to the sender. `subject`, `html`,
-- `body`, `reply_to` and `from_name` are written at that press, from the settings as they stood, so what he reviewed is
-- what goes, and a later change to the settings cannot change an email already on its way. A pending row leaves them
-- empty and is drawn from the current settings whenever it is shown.
--
-- STATES. pending → approved → sending → sent. `failed` is an email Gmail refused, or one the sender could not
-- confirm either way — never tried again by itself, so a crash cannot send anybody the same email twice; a super admin
-- reads the reason and presses Try Again or Remove. `removed` is an email somebody decided not to send.
--
-- ONE OPEN EMAIL OF A KIND PER PERSON: the partial unique index below, so uploading the same roster twice, or pressing
-- twice, cannot queue a second welcome while the first is still open. A sent or removed one does not count, so a
-- person can be welcomed again on purpose. Tests are exempt: they go to the super admin who pressed, and nobody else.
--
-- NOTHING RECORDS AN OPEN OR A CLICK. No tracking picture, no per-person link, no column for either (iron rule 5).
-- `sent_at` is when Gmail accepted the email — the sender's act, not the reader's.
--
-- RETENTION. A sent or removed email is deleted 12 months after it closed, the period sign-in and feature-use records
-- get; a test after 30 days. Enforced by the read in netlify/actions/mail.mjs, so it is visible in the code that reads
-- the table.
--
-- ON DELETE CASCADE, the rule usage (014) follows: when an account is removed, its emails go with it. A merge moves
-- the absorbed account's emails to the kept one first (netlify/actions/people.mjs).
--
-- ADDITIVE AND SAFE TO RE-RUN. `IF NOT EXISTS` makes a second run a no-op.

CREATE TABLE IF NOT EXISTS mail_outbox (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('welcome', 'announce', 'test')),
  username     TEXT NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  to_addr      TEXT NOT NULL,
  state        TEXT NOT NULL DEFAULT 'pending'
                 CHECK (state IN ('pending', 'approved', 'sending', 'sent', 'failed', 'removed')),
  subject      TEXT NOT NULL DEFAULT '',
  html         TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL DEFAULT '',
  reply_to     TEXT NOT NULL DEFAULT '',
  from_name    TEXT NOT NULL DEFAULT '',
  batch        TEXT NOT NULL DEFAULT '',
  created_by   TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by  TEXT NOT NULL DEFAULT '',
  approved_at  TIMESTAMPTZ,
  send_after   TIMESTAMPTZ,
  lease        TEXT NOT NULL DEFAULT '',
  lease_until  TIMESTAMPTZ,
  tries        INTEGER NOT NULL DEFAULT 0,
  sent_at      TIMESTAMPTZ,
  error        TEXT NOT NULL DEFAULT '',
  closed_at    TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS mail_outbox_one_open_idx ON mail_outbox (username, kind)
  WHERE state IN ('pending', 'approved', 'sending', 'failed') AND kind <> 'test';

-- The reads this table has: the sender's claim (approved, due first), the Admin list and its count (by state), and
-- the rows one account creation or one announcement queued together (by batch).
CREATE INDEX IF NOT EXISTS mail_outbox_state_due_idx ON mail_outbox (state, send_after);
CREATE INDEX IF NOT EXISTS mail_outbox_batch_idx ON mail_outbox (batch);
