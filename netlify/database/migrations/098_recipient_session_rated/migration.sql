-- 098 · One rating per recipient session (owner ruling, 7 December 2026).
--
-- A recipient could rate the same responses again and again in one visit, and every rating
-- counted in the Service Metrics helpfulness average (live-behaviour audit LB-1, 6 December
-- 2026). The owner's ruling is one rating per recipient session: recipient_sessions gains
-- `rated`, claimed by netlify/actions/feedback.mjs (recipient.rate) at the moment the
-- session's one rating is taken. The limit is per session, and the record says so plainly:
-- a fresh link starts a fresh session, which may rate once itself — this is not one rating
-- per response, per SPILL or per person, and nothing here makes it so.
--
-- The flag lives on the session row only. experience_ratings keeps exactly what it holds
-- today — a value and a month — so no rating can be tied to a SPILL, a package, a session
-- or a person, and the ratings stay as unlinkable as they were designed to be. Ratings
-- already stored are untouched; the limit applies from this migration forward.
-- Adds a column only; nothing is removed or renamed.
-- Safe to run again: ADD COLUMN IF NOT EXISTS.

ALTER TABLE recipient_sessions ADD COLUMN IF NOT EXISTS rated BOOLEAN NOT NULL DEFAULT FALSE;
