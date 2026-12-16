-- 062_policy_freshness — THE EXTERNAL POLICY FRESHNESS CHECK (POLICY-FRESHNESS, 15 November 2026).
--
-- WHAT IT ADDS. One table, `policy_freshness`: the monthly check's record for one external
-- entry of the Policy Index (EXTERNAL-POLICY-FRESHNESS-RESEARCH-2026-11-15.md; Nicholas's
-- six rulings of 15 November 2026, 10:35 CST — build the tiered checker, monthly, flag and
-- email the entry's owner, watch the page-only entries too, termly human review on top).
--
-- One row per external entry, written by the sweep in netlify/actions/policies.mjs from the
-- mechanisms in netlify/lib/polfresh.mjs. `source_key` is what the source last said, in the
-- form the comparison uses (an ISO date for a dated source or the eCFR; the fingerprint of
-- the History block for the Regents page and the statutes); `source_version` is the same
-- fact in words a person reads. `confirmed_key` is what the entry was last confirmed
-- against — set by the first check, and afterwards only by a person's review (the
-- policyReviewed act) or by a save whose recorded version reaches the source's. A source
-- key past the confirmed key is the flag: `check_state` 'newer'. For a watched page,
-- `page_hash` is the latest text hash and `baseline_hash` the hash at the last review; a
-- difference is 'changed'. A source that cannot be read or dated is 'unreachable' with the
-- reason in `check_note` — never silently 'current'. The register row itself is never
-- rewritten by the check: updating an entry stays a human act in the Index tools.
--
-- AND ONE MORE KIND. 'pol_alert' joins mail_outbox — the email a flag sends its entry's
-- owner, queued through the registry like the other automatic kinds — widened onto the
-- constraint the way 048, 050, 055 and 060 widened it: every earlier kind kept, the new
-- one last.
-- Re-runnable.

CREATE TABLE IF NOT EXISTS policy_freshness (
  policy_id       INTEGER PRIMARY KEY REFERENCES policy_index (id),
  mechanism       TEXT NOT NULL DEFAULT '',
  source_version  TEXT NOT NULL DEFAULT '',
  source_key      TEXT NOT NULL DEFAULT '',
  confirmed_key   TEXT NOT NULL DEFAULT '',
  page_hash       TEXT NOT NULL DEFAULT '',
  baseline_hash   TEXT NOT NULL DEFAULT '',
  check_state     TEXT NOT NULL DEFAULT ''
                  CHECK (check_state IN ('', 'current', 'newer', 'changed', 'unreachable')),
  check_note      TEXT NOT NULL DEFAULT '',
  last_checked_at TIMESTAMPTZ,
  flagged_at      TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note',
 'ev_cancel','prob_alert','pol_alert'));
