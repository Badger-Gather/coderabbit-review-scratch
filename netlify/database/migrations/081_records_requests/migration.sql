-- 081_records_requests — A MEMBER'S OWN RECORDS REQUEST: SEE, CORRECT OR DELETE WHAT CONNECT
-- HOLDS ABOUT THEM, ACTED ON BY THE SITE ITSELF. 5 December 2026.
--
-- WHY. His direction of 5 December 2026: the records-request feature built for Badger SPILL
-- is built for Connect too, and its handling is automated — filing a request activates the
-- chosen action (access assembles and emails the member a copy of their records; deletion
-- purges what Connect holds about them; correction is applied where it can be and otherwise
-- routed to a coordinator), and once action is taken the member automatically receives an
-- email notice. Where the notice needs words written for the one case — a correction, a
-- partial purge, a Badger SPILL account the purge cannot reach — the request waits in a
-- `needs_coordinator` state that the Admin › Records Requests pane and its tile count read,
-- and a coordinator writes the notice there.
--
--   records_requests  one row per request. `username` is the member's own address, taken
--                     from their session, never from the request body. `kind` is one of
--                     access / correction / deletion. `words` is what the member wrote
--                     (required for a correction, optional otherwise), capped by the action.
--                     `state`: done (the site acted and the notice is queued or sent),
--                     needs_coordinator (a person must write the notice or finish the
--                     action), failed (the automation could not complete; it is never
--                     reported to the member as done). `result` is the machine record of
--                     what the automation did: per-store counts for a purge or an export,
--                     and the codes of what was kept and why (the catalogue lives in
--                     netlify/lib/recordscore.mjs). `notice_state`: '' while no notice is
--                     owed or it has not been decided, 'queued' when the automatic notice
--                     is in the outbox, 'customised' when a coordinator wrote and sent it,
--                     'none' when a coordinator closed the request with no further email.
--                     `notice_words` keeps a coordinator's written notice on the record.
--                     A COMPLETED DELETION SCRUBS ITS OWN ROW: once the member's people
--                     row is gone (see the husk rule in recordscore.mjs), the sweep sets
--                     username and words to '' and keeps only the kind, the dates and the
--                     non-identifying result counts — the completed record must not itself
--                     become a place the purged data survives.
--
-- AND THE OUTBOX LEARNS TWO KINDS: rec_copy (the access copy itself) and rec_notice (the
-- update notice). Both are approved as queued; the sender takes them only while it runs as
-- directors@ (netlify/actions/records.mjs, recordsClaimable). Their rows are filed under the
-- member's own username, as a passkey note is; a deletion's notice is queued BEFORE the
-- purge's last step, and the purge reduces the account to an empty husk whose row the sweep
-- deletes once the notice has settled — the outbox's username is a foreign key to people
-- with ON DELETE CASCADE, so the row must outlive the notice, never the other way round.
--
-- Additive. Rollback: netlify/database/rollbacks/081_records_requests.sql. IF NOT EXISTS
-- throughout, and the kind CHECK is dropped and re-added as 077 does it, so a second run
-- changes nothing.

-- migration-safety: waive index-not-concurrent — both indexes are new, and both are on
--   records_requests, the table this same migration creates empty; nothing is dropped
--   except the outbox kind CHECK, which is re-added in the same file with every kind it
--   held before plus the two new ones.
CREATE TABLE IF NOT EXISTS records_requests (
  id            BIGSERIAL   PRIMARY KEY,
  username      TEXT        NOT NULL DEFAULT '',
  kind          TEXT        NOT NULL CHECK (kind IN ('access', 'correction', 'deletion')),
  words         TEXT        NOT NULL DEFAULT '',
  state         TEXT        NOT NULL DEFAULT 'done' CHECK (state IN ('done', 'needs_coordinator', 'failed')),
  result        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  notice_state  TEXT        NOT NULL DEFAULT '' CHECK (notice_state IN ('', 'queued', 'customised', 'none')),
  notice_words  TEXT        NOT NULL DEFAULT '',
  handled_by    TEXT        NOT NULL DEFAULT '',
  handled_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS records_requests_state_idx ON records_requests (state, created_at DESC);
CREATE INDEX IF NOT EXISTS records_requests_username_idx ON records_requests (username, created_at DESC);

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert','pub_notify','ev_roster','hir_missed_remind','onb_missing','hir_transition','hir_volunteer',
 'rec_copy','rec_notice','exit_survey'));
