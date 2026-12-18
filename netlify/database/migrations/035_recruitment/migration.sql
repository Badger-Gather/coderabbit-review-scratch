-- Prospective supporters and organization training requests stay separate from staff, applicants and cases.
CREATE TABLE IF NOT EXISTS recruitment_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE, is_test BOOLEAN NOT NULL DEFAULT FALSE,
  unsubscribe_hash TEXT NOT NULL UNIQUE, unsubscribe_secret TEXT NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), unsubscribed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(email,is_test)
);
CREATE TABLE IF NOT EXISTS recruitment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK(kind IN ('question','group')),
  name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL, organization TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '', message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done')),
  is_test BOOLEAN NOT NULL DEFAULT FALSE, command_id TEXT NOT NULL, body_hash TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1, handled_by UUID REFERENCES people(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), handled_at TIMESTAMPTZ,
  UNIQUE(command_id,is_test)
);
CREATE TABLE IF NOT EXISTS recruitment_seen_events (
  event_id TEXT NOT NULL, is_test BOOLEAN NOT NULL, seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(event_id,is_test)
);
CREATE TABLE IF NOT EXISTS recruitment_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), subject TEXT NOT NULL, message TEXT NOT NULL,
  is_test BOOLEAN NOT NULL DEFAULT FALSE, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','queued')),
  created_by UUID REFERENCES people(id), approved_by UUID REFERENCES people(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), approved_at TIMESTAMPTZ
);
ALTER TABLE outbound_messages DROP CONSTRAINT IF EXISTS outbound_messages_recipient_kind_ck;
ALTER TABLE outbound_messages ADD CONSTRAINT outbound_messages_recipient_kind_ck
  CHECK(recipient_kind IN ('submitter','person','applicant','test','subscriber'));
INSERT INTO settings(key,value) VALUES
  ('recruitment.enabled','false'), ('recruitment.groups_enabled','false'), ('recruitment.automation_approval','null')
ON CONFLICT(key) DO NOTHING;
