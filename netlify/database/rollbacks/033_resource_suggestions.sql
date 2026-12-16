-- Rollback for 033_resource_suggestions. Run by hand, only after removing netlify/actions/suggestions.mjs and its
-- spread in netlify/functions/api.mjs, and the two resource_suggestions lines in netlify/actions/people.mjs's merge —
-- without them nothing reads this, and with them a merge fails.
--
-- EVERY SUGGESTION MEMBERS SENT GOES WITH THE TABLE, open ones included. Copy them out of Admin › Resource Suggestions
-- with Copy for Claude first if any are wanted.

DROP TABLE IF EXISTS resource_suggestions;
