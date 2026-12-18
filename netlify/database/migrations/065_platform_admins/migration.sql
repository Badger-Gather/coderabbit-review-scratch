-- 065: platform-admin access (multi-campus Phase 2, W8). A platform admin is not a
-- person on the campus roster: they are named in the campus config, and this is the
-- only state their access keeps — a one-time sign-in link's hash (30 minutes, one
-- use) and their sessions (12 hours). Removing an admin from the config ends their
-- access: session reads check the config list again, every time.
CREATE TABLE IF NOT EXISTS platform_tokens (
  token_hash TEXT PRIMARY KEY,
  admin_name TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_name TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

-- Mail to a platform admin is its own recipient kind: the reference is the admin's
-- address, resolved against the campus config's list at claim time (queue.mjs).
ALTER TABLE outbound_messages DROP CONSTRAINT IF EXISTS outbound_messages_recipient_kind_ck;
ALTER TABLE outbound_messages ADD CONSTRAINT outbound_messages_recipient_kind_ck
  CHECK (recipient_kind IN ('submitter','person','test','applicant','subscriber','platform'));
