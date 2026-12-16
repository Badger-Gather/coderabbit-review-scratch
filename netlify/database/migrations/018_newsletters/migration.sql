-- 018_newsletters — THE LEADERS MAILING LIST, ARCHIVED. 3 October 2026.
--
-- WHAT IT STORES. One row per message sent to the Badger Supports leaders mailing list
-- (leaders-badgersupports@g-groups.wisc.edu): its subject, the author's name as the list showed
-- it, when it was sent, the message itself as safe HTML (netlify/lib/mailhtml.mjs), and the
-- summary and highlights read from it. Shown on Announcements & Newsletters.
--
-- WHO WRITES IT. `ingestNewsletter` in netlify/actions/newsletters.mjs, called by the Apps Script
-- feeder running in directors@badgersupports.org (tools/apps-script/newsletter-import.gs), and a
-- director correcting a summary or hiding an entry. Nobody else.
--
-- THE MESSAGE-ID IS THE DEDUPLICATION KEY, and it is UNIQUE so the database refuses a second copy
-- even if two runs race. The sender's own Sent copy and the copy every member received carry the
-- same Message-ID, so one email is one row whichever mailbox it was read from.
--
-- NO ADDRESSES. `author` is the display name only. A member's address is not shown to other
-- members on this site, and the archive does not need it to say who wrote what.
--
-- `edited` IS A PROMISE: once a director has corrected the summary or highlights, a re-import of
-- the same message never overwrites them.

CREATE TABLE IF NOT EXISTS newsletters (
  id          TEXT PRIMARY KEY,                         -- "nl-" + shortId()
  message_id  TEXT NOT NULL UNIQUE,                     -- RFC 5322 Message-ID, angle brackets stripped
  subject     TEXT NOT NULL DEFAULT '',
  author      TEXT NOT NULL DEFAULT '',
  sent_at     TIMESTAMPTZ NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'message' CHECK (kind IN ('message','reply','forward')),
  summary     TEXT NOT NULL DEFAULT '',
  highlights  JSONB NOT NULL DEFAULT '[]'::jsonb,
  html        TEXT NOT NULL DEFAULT '',
  pictures    INTEGER NOT NULL DEFAULT 0,               -- pictures kept, all on Google Drive
  dropped     INTEGER NOT NULL DEFAULT 0,               -- pictures that could not be kept
  hidden      BOOLEAN NOT NULL DEFAULT FALSE,
  edited      BOOLEAN NOT NULL DEFAULT FALSE,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS newsletters_sent ON newsletters(sent_at DESC);
