-- 084 · The indexes the second speed audit (2 December 2026) found missing: trigram
-- indexes on the two body columns the portal search reads by text, and the worker's
-- deadline scan over assignments by (status, decision_due_at).
--
-- The trigram indexes serve the search's substring test on a message or a reply
-- (actions/work.mjs › portal.search), which spells it as the LIKE they can answer;
-- until today every text search read every message and every reply ever written.
--
-- The audit also named an index on the parent of responses, practice_responses and
-- case_messages. All three already have one — the leading column of each table's own
-- unique index (responses (assignment_id, version), practice_responses
-- (attempt_id, version), case_messages (case_id, kind, version)) — so they are not
-- duplicated here.
--
-- migration-safety: waive index-not-concurrent — migrations run as one script through
-- the boot path (lib/db.mjs › migrate), where CREATE INDEX CONCURRENTLY cannot run;
-- the tables are small (hundreds of cases) and every index here is IF NOT EXISTS.
-- Safe to run again: the extension and every index are IF NOT EXISTS.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS case_messages_body_trgm ON case_messages USING GIN (lower(body) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS responses_body_trgm ON responses USING GIN (lower(body) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS assignments_status_decision_due ON assignments (status, decision_due_at);
