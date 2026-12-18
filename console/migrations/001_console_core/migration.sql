-- 001: the centre console's core (multi-campus Phase 5, W1). The console's own
-- database holds registry and operations data only — never case content. These
-- tables are the console itself: its named admins, their sessions, and the
-- audit log every console act lands in.
CREATE TABLE IF NOT EXISTS console_admins (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  must_change     BOOLEAN NOT NULL DEFAULT TRUE,
  signing_public_key TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at      TIMESTAMPTZ,
  revoked_by      TEXT
);

CREATE TABLE IF NOT EXISTS console_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id   TEXT NOT NULL REFERENCES console_admins(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS console_signin_attempts (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email      TEXT NOT NULL,
  ip         TEXT NOT NULL DEFAULT '',
  ok         BOOLEAN NOT NULL,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS console_signin_attempts_email_at ON console_signin_attempts (email, at);
CREATE INDEX IF NOT EXISTS console_signin_attempts_ip_at ON console_signin_attempts (ip, at);

-- Append-only by discipline: no code path updates or deletes a row here.
CREATE TABLE IF NOT EXISTS console_audit (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_name TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT,
  details    JSONB NOT NULL DEFAULT '{}'::jsonb,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS console_audit_at ON console_audit (at);
