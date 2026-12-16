-- Rollback for 047_hiring_default_owner. Run by hand, only after removing the default
-- owner from netlify/actions/publicsite.mjs, netlify/lib/hiring.mjs and the Hiring
-- screen: without them nothing reads the table, and with them a read fails. Every
-- default goes with the table; the answers keep the owners they already have, and the
-- 'default' rows in hiring_cycle_history are retained, as 042 retains its history.
-- The 'default' branch left in hiring_cycle_change is inert once the code is gone:
-- no caller names it.
DROP TABLE IF EXISTS hiring_form_defaults;
