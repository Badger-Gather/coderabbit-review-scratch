-- Badger SPILL — the portal welcome pop-up's "Don't show this again" (the owner, 24 November 2026).
--
-- The welcome pop-up (site/assets/js/portal/welcome.js) shows on sign-in until the person ticks
-- "Don't show this again" and closes it. That moment is recorded here, one timestamp per person:
-- while it is null the pop-up may show; once set, it never shows again. The `me` answer carries it
-- as `welcomeDismissed`, and the dismissal itself is written by netlify/actions/staff.mjs ›
-- me.welcome.dismiss. Safe to run again.

ALTER TABLE people ADD COLUMN IF NOT EXISTS welcome_dismissed_at TIMESTAMPTZ;
