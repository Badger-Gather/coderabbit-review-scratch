-- Badger SPILL — alerts when mail stops going out or SPILLs can't be sent. 2026-10-11.
--
-- The owner (11 October 2026): "I also need a better way to alert a super admin or a coordinator if the mail isn't
-- going out or SPILLs are being submitted but not appearing in the inbox."
--
-- intake_failures  one row each time the SPILL form refused a SPILL for a reason on Badger SPILL's side, not the
--                  SPILLer's: configuration missing, the CAPTCHA service unreachable or refusing SPILL's key, or a
--                  server error. When and which of those three, nothing else: no address, no network address, no
--                  text. lib/domain/alerts.mjs counts the last hour; the worker's housekeeping drops rows after 7 days.
-- alerts.quiet_days  days without a SPILL, while the form is open, before SPILL says the form may be broken (0: never).
--
-- Safe to run again.

CREATE TABLE IF NOT EXISTS intake_failures (
  id      BIGSERIAL PRIMARY KEY,
  at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason  TEXT NOT NULL CHECK (reason IN ('config', 'captcha', 'server'))
);
CREATE INDEX IF NOT EXISTS intake_failures_at ON intake_failures (at);

INSERT INTO settings (key, value) VALUES ('alerts.quiet_days', '7') ON CONFLICT (key) DO NOTHING;
