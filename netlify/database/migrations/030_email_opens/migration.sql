-- 030_email_opens — HOW MANY TIMES EACH KIND OF EMAIL IS OPENED, AND WHEN EACH WAS SENT. 16 October 2026 (addendum 14).
--
-- His ruling of 16 October 2026: "an embeded tracking pixel on all of the emails from now on, there should be 3 types,
-- one for internal newsletters, one for external newsletters, and one for emails I might send, the goal of this is to
-- track open rates … There should be a dashboard in admin to be able to track opens, and be able to know when an email
-- was sent, sort of like a timeline so you can attribute the data to the different types of emails."
--
-- THIS REVERSES 026's "NOTHING RECORDS AN OPEN OR A CLICK" for every email Connect or the newsletter sends from now on
-- (commit 5dde8ca said "No tracking picture"). It is the third dated exception to iron rule 5, and its whole boundary
-- is written at the top of netlify/actions/opens.mjs. The part that is a schema:
--
--   email_sends   one row per send: a batch Admin › Email let go, a newsletter issue, or one he registered by hand.
--                 `recipients` is a COUNT, never a list. `issued` counts the picture addresses handed out for the send,
--                 so a made-up address cannot count more people than the send reached.
--   email_opens   one row per counted fetch of a picture: the type, the send, the random code in the picture's address,
--                 and the time. NOTHING ELSE — no address, no browser, no cookie, no referrer, no place, no account.
--   email_codes   the codes minted on the dashboard for an email written by hand (Copy a Picture), with when each was
--                 minted, so the fetch his own compose window makes in the minutes after is not counted as somebody's open.
--                 A code Connect's sender or the newsletter mints is never written anywhere before it is fetched.
--
-- NO TABLE HOLDS A RECIPIENT AND A CODE TOGETHER. mail_outbox gains `send_id` — which send an email belongs to — and
-- never a code: the picture is added to an email by mailTransport's claim, after this row was written, in the reply to
-- the sender and nowhere else (netlify/actions/mail.mjs).
--
-- WHO MAY SEND, AND WHO MAY READ THE COUNTS: kv `email_owner_accounts`, a list of usernames super admins edit. Seeded
-- here with the super admin account whose sign-in address is nicholas@badgersupports.org — the row with that username,
-- or the row that address is an alias of — and EMPTY when there is none, which means nobody can send until a super
-- admin adds an account (fail closed). An alias is resolved once, here, to the row's username: the list holds
-- usernames, and a later alias does not join it (AUTHZ-3, netlify/actions/usage.mjs).
--
-- Additive: two tables, one column, one kv row. Rollback: netlify/database/rollbacks/030_email_opens.sql.
-- IF NOT EXISTS / ON CONFLICT DO NOTHING: netlify/lib/db.mjs replays every file here on each cold start of the local
-- database.

CREATE TABLE IF NOT EXISTS email_sends (
  id          TEXT        PRIMARY KEY,
  type        TEXT        NOT NULL,
  label       TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at     TIMESTAMPTZ,
  recipients  INTEGER     NOT NULL DEFAULT 0,
  issued      INTEGER     NOT NULL DEFAULT 0,
  source      TEXT        NOT NULL,
  created_by  TEXT        NOT NULL DEFAULT '',
  CONSTRAINT email_sends_type_known CHECK (type IN ('internal', 'external', 'personal')),
  CONSTRAINT email_sends_source_known CHECK (source IN ('newsletter', 'admin-email', 'manual')),
  CONSTRAINT email_sends_counts CHECK (recipients >= 0 AND issued >= 0)
);
CREATE INDEX IF NOT EXISTS email_sends_when ON email_sends (COALESCE(sent_at, created_at) DESC);

CREATE TABLE IF NOT EXISTS email_opens (
  type     TEXT        NOT NULL,
  send_id  TEXT        NOT NULL REFERENCES email_sends(id) ON DELETE CASCADE,
  code     TEXT        NOT NULL,
  at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_opens_send ON email_opens (send_id, at);
CREATE INDEX IF NOT EXISTS email_opens_code ON email_opens (send_id, code, at DESC);
CREATE INDEX IF NOT EXISTS email_opens_at ON email_opens (at);

CREATE TABLE IF NOT EXISTS email_codes (
  code       TEXT        PRIMARY KEY,
  send_id    TEXT        NOT NULL REFERENCES email_sends(id) ON DELETE CASCADE,
  minted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_codes_send ON email_codes (send_id);

ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS send_id TEXT;

INSERT INTO kv (key, value, updated_at)
SELECT 'email_owner_accounts', COALESCE(jsonb_agg(DISTINCT u.username), '[]'::jsonb), NOW()
  FROM (SELECT p.username FROM people p
         WHERE p.tier = 'super' AND lower(p.username) = 'nicholas@badgersupports.org'
        UNION
        SELECT p.username FROM person_alias a JOIN people p ON p.username = a.username
         WHERE p.tier = 'super' AND lower(a.alias) = 'nicholas@badgersupports.org') AS u
ON CONFLICT (key) DO NOTHING;
