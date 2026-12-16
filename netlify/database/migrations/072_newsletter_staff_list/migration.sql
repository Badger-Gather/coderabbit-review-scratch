-- 072_newsletter_staff_list — THE STAFF LIST JOINS THE ARCHIVE. 21 November 2026.
--
-- WHAT IT ADDS. One column on `newsletters`: the address of the list the message was
-- delivered through. Until today the archive held only the leaders list
-- (leaders-badgersupports@g-groups.wisc.edu), so no row needed to say. Nicholas directed
-- (NL-1, 21 November 2026) that the refresh also capture mail delivered through
-- staff-badgersupports@g-groups.wisc.edu, and that entries from that list be shown only
-- to staff — so every row now carries the list it came from, and the read paths in
-- netlify/actions/newsletters.mjs filter on it.
--
-- EVERY ROW ALREADY HERE IS A LEADERS ROW, and the default says so: the column lands
-- filled, no backfill pass, and a row written by anything that does not name a list is a
-- leaders row, which is the wider audience and the safe direction to be wrong in.
--
-- THE VALUE IS THE ADDRESS, not a code, so a row read on its own says where the message
-- was sent. The two addresses the importer accepts are NEWSLETTER_LIST and
-- NEWSLETTER_STAFF_LIST in netlify/actions/newsletters.mjs.

ALTER TABLE newsletters
  ADD COLUMN IF NOT EXISTS list TEXT NOT NULL DEFAULT 'leaders-badgersupports@g-groups.wisc.edu';
