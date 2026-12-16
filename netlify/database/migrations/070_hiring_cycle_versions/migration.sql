-- 070_hiring_cycle_versions — A CYCLE'S PUBLISHED VERSIONS, AND EACH APPLICATION'S PIN
-- (Stage 5 of the SPILL-to-Connect hiring plan, 23 November 2026: a cycle's settings
-- and the definitions of the forms it opened with are kept as published versions, and
-- each application pins the version in force when its receipt was queued, so the
-- words an applicant is written to under are the words their cycle opened with —
-- a later edit to the cycle never rewrites an earlier applicant's emails.)
--
-- NUMBERED 070. This branch's migrations end at 069_onboarding_form; 068 is claimed
-- by three branches at once and that clash is an assembly matter, named in the
-- build's handoff, not resolved here. This build takes the next free number.
--
-- THE VERSIONS. `hiring_cycle_versions` holds one row per published version of a
-- cycle: the cleaned settings as saved, the forms' definitions as the cycle opened
-- with them (each application form's question list, taken from the newest submission
-- of that form in the cycle — submissions are self-describing, and Connect holds no
-- other copy of a form's definition), the receipt-words version and hash the
-- snapshot carries, and a hash of the settings. A row is written only when the
-- settings' hash differs from the newest row's (netlify/actions/hiring.mjs,
-- cycleVersionFor) — the receipt-words discipline, one level up. The forms are the
-- record as they stood when the version settled; an application's own arrival does
-- not settle a version. A row once written is never updated.
--
-- THE PIN. `hiring_application_state.cycle_version` names the version an application
-- was received under, set when its receipt is queued and never moved afterwards.
-- NULL is an application received before this migration, or one whose receipt has
-- not been queued yet; both read the cycle's current settings, as every application
-- did before this migration.
CREATE TABLE IF NOT EXISTS hiring_cycle_versions (
  cycle_id       TEXT NOT NULL REFERENCES hiring_cycles(id) ON DELETE CASCADE,
  version        INTEGER NOT NULL,
  settings       JSONB NOT NULL,
  forms          JSONB NOT NULL DEFAULT '[]'::jsonb,
  receipt_version INTEGER,
  receipt_sha256 TEXT NOT NULL DEFAULT '',
  hash           TEXT NOT NULL,
  created_by     TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (cycle_id, version)
);

ALTER TABLE hiring_application_state ADD COLUMN IF NOT EXISTS cycle_version INTEGER;
