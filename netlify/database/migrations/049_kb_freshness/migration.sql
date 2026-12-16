-- 049_kb_freshness — KNOWLEDGEBASE FRESHNESS CHECK AND REVIEW QUEUE (EXPLORE-D-RESOURCE-FRESHNESS).
--
-- WHAT IT CHANGES. One new table, kb_review_queue: the findings of the scheduled check on the
-- library's UW KnowledgeBase rows (netlify/lib/kbfresh.mjs, netlify/actions/content.mjs) — a
-- changed article, a removed one, an unreachable one, a possibly relevant new one — each waiting
-- for a person holding the resources grant to approve or decline it. A row records the source, the
-- detection time, the state before, the proposed change, its fingerprint (article id + kind +
-- fingerprint deduplicate: an unchanged or already-open finding raises no second row, and a
-- declined one is not raised again until the article changes), the review status (open, approved,
-- declined, superseded), the reviewer's role and the decision time. Nothing in the queue writes
-- to the library by itself: approving a row is the only path, and it writes only what the row
-- proposed — an approved upstream change updates source metadata, and the record's referral
-- description is never in a proposal at all.
--
-- And one more kind in the outbox: kb_alert, the optional email that says new findings are
-- waiting (off by default, in the freshness settings on Admin > Resources; CONNECT-NOTIFICATION-
-- SETTINGS' pattern of a switch that ships off). Every earlier kind kept.
--
-- Re-runnable: the table and the constraint are both written to survive a second run.

CREATE TABLE IF NOT EXISTS kb_review_queue (
  id            TEXT PRIMARY KEY,
  res_id        TEXT NOT NULL DEFAULT '',
  external_id   TEXT NOT NULL,
  source        TEXT NOT NULL DEFAULT 'uw-kb',
  kind          TEXT NOT NULL,
  detected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  prev_state    JSONB NOT NULL DEFAULT '{}'::jsonb,
  proposed      JSONB NOT NULL DEFAULT '{}'::jsonb,
  fingerprint   TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'open',
  reviewer_role TEXT NOT NULL DEFAULT '',
  decided_by    TEXT NOT NULL DEFAULT '',
  decided_at    TIMESTAMPTZ,
  dedupe_key    TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS kb_review_queue_status_idx ON kb_review_queue (status, detected_at);
CREATE INDEX IF NOT EXISTS kb_review_queue_article_idx ON kb_review_queue (external_id, kind, fingerprint);

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert'));
