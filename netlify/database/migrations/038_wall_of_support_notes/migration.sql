-- 038_wall_of_support_notes — notes for the public website's Wall of Support, held until a director reviews them.
--
-- One row is one note and the state a director gave it. It holds the words and nothing about who wrote them: no name,
-- address or connection detail arrives, and no column could keep one. `ref` is the website's reference for one delivery,
-- so a note delivered twice is one row. `status_by` is the director who last decided, never the writer.
--
-- RETENTION. A rejected note is deleted 12 months after the decision, by the read in netlify/actions/suggestions.mjs. An
-- approved note stays until a director withdraws it.
--
-- ADDITIVE AND SAFE TO RE-RUN.

CREATE TABLE IF NOT EXISTS wall_of_support_notes (
  id         BIGSERIAL PRIMARY KEY,
  ref        TEXT NOT NULL UNIQUE,
  text       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'rejected')),
  status_by  TEXT NOT NULL DEFAULT '',
  status_at  TIMESTAMPTZ,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS wall_of_support_notes_status_idx ON wall_of_support_notes (status, at DESC);
