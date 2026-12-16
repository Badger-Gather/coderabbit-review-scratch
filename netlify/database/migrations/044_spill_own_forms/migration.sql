-- Derived metadata only, excluded from profiles, sessions, directory and full backups.
-- No people foreign key: an audited merge deletes an absorbed row before carrying its permanent subject.
CREATE TABLE IF NOT EXISTS spill_own_forms (
  subject TEXT PRIMARY KEY,
  revision NUMERIC(20,0) NOT NULL CHECK (revision > 0),
  checked_at TIMESTAMPTZ NOT NULL,
  account_version TIMESTAMPTZ NOT NULL,
  summary JSONB NOT NULL
);
