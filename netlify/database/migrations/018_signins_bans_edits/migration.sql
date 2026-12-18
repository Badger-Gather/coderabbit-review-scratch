-- Badger SPILL — the sign-in log, banned addresses, and corrections to form answers. 2026-10-11.
--
-- The owner's requests (11 October 2026): "I also need to have a sign in log, and a last signed in to the
-- portal, and I need to be able to ban IP addresses", and "I also need the ability to be able to manually
-- edit or override anything, in case somebody spelled their name wrong on their own application".
--
-- signin_log   one row per portal sign-in attempt (Connect, the Admin password, an Admin's linked Connect
--              account, a test account), with the network address it came from. Portal sign-ins only: a SPILLer's address
--              is never recorded anywhere, and neither is anything typed into a failed Admin sign-in. Rows
--              older than SIGNIN_LOG_DAYS (lib/signins.mjs) are swept.
-- ip_bans      addresses (or ranges, in CIDR form) that may not sign in to the portal, use it, or open an
--              applicant's onboarding page. The public SPILL form stays open to everyone (the owner's
--              ruling: campus networks share addresses). Lifting a ban keeps its row.
-- people.last_signin_at   the last successful portal sign-in, filled in from the activity log for anyone who
--              has signed in before.
-- form_responses.original_answers / edited_at / edited_by   a corrected answer keeps what was first sent.
--
-- Safe to run again.

CREATE TABLE IF NOT EXISTS signin_log (
  id         BIGSERIAL PRIMARY KEY,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  person_id  UUID REFERENCES people(id),
  method     TEXT NOT NULL CHECK (method IN ('connect', 'admin', 'admin-connect', 'test', 'dev')),
  outcome    TEXT NOT NULL CHECK (outcome IN ('ok', 'refused', 'banned')),
  reason     TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 80),
  ip         TEXT NOT NULL DEFAULT '' CHECK (length(ip) <= 64),
  agent      TEXT NOT NULL DEFAULT '' CHECK (length(agent) <= 160)
);
CREATE INDEX IF NOT EXISTS signin_log_at ON signin_log (at DESC);
CREATE INDEX IF NOT EXISTS signin_log_person ON signin_log (person_id, at DESC);
CREATE INDEX IF NOT EXISTS signin_log_ip ON signin_log (ip, at DESC);

CREATE TABLE IF NOT EXISTS ip_bans (
  id          BIGSERIAL PRIMARY KEY,
  pattern     TEXT NOT NULL CHECK (length(pattern) BETWEEN 2 AND 64),
  note        TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 300),
  created_by  UUID REFERENCES people(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lifted_at   TIMESTAMPTZ,
  lifted_by   UUID REFERENCES people(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS ip_bans_one_active ON ip_bans (pattern) WHERE lifted_at IS NULL;

ALTER TABLE people ADD COLUMN IF NOT EXISTS last_signin_at TIMESTAMPTZ;
UPDATE people p SET last_signin_at = s.at
  FROM (SELECT actor_id, MAX(at) AS at FROM audit_log WHERE action = 'auth.signin' AND actor_id IS NOT NULL GROUP BY actor_id) s
 WHERE s.actor_id = p.id AND p.last_signin_at IS NULL;

ALTER TABLE form_responses ADD COLUMN IF NOT EXISTS original_answers JSONB;
ALTER TABLE form_responses ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
ALTER TABLE form_responses ADD COLUMN IF NOT EXISTS edited_by UUID REFERENCES people(id);
