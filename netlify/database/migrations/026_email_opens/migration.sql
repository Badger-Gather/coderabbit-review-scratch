-- Badger SPILL — how often each kind of email is opened, never by whom. 2026-10-16.
--
-- The owner (16 October 2026): "I want to embed the email tracking pixel into all of the emails to be able to track if
-- they were opened, it doesn't need to be individualize, just aggregate, look at how this was done on connect. The
-- dashboard to view the results should be restricted to admin."
--
-- This reverses "There is no tracking pixel" (site/shared/render-email.mjs) for every email sent from now on. The
-- boundary is written at the top of netlify/lib/mail/opens.mjs; the part that is a schema:
--
-- email_opens   one row per email opened at least once: its template, whether it was test mail, the random code in
--               its picture's address, the day it was first opened, and how many fetches counted (at most 20).
--               NOTHING ELSE: no address, IP, browser, cookie, place, account or time of day. The code is made when
--               the email is handed to the sender and is written nowhere beside its recipient; it is first written
--               here, when somebody's mail reader fetches the picture. Kept two years (worker housekeeping).
--
-- outbound_messages.has_picture   whether the email was handed to the sender with the picture, so an open rate
--               counts only emails that could be counted (mail sent before this, or without the key, carries none).
--
-- Safe to run again.

CREATE TABLE IF NOT EXISTS email_opens (
  code          TEXT     PRIMARY KEY,
  template_key  TEXT     NOT NULL,
  is_test       BOOLEAN  NOT NULL DEFAULT FALSE,
  day           DATE     NOT NULL,
  fetches       INTEGER  NOT NULL DEFAULT 1,
  CONSTRAINT email_opens_fetches CHECK (fetches BETWEEN 1 AND 20)
);
CREATE INDEX IF NOT EXISTS email_opens_day ON email_opens (day, template_key);

ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS has_picture BOOLEAN NOT NULL DEFAULT FALSE;
