-- The rest of the backend's state.
--
-- Apps Script kept almost everything in two places: Script Properties (a string-keyed store
-- with a 9 KB cap per value) and an "Intranet Media" tab (a key/value sheet used for images,
-- announcements and shoutouts, ~50 KB per cell). Both are the same shape — a name and a blob —
-- so both become this one table, and the caps go away.
--
-- What is NOT here: people, credentials, sessions, sign-ins, progress and preferences already
-- have real tables with real keys, because they are queried by more than one column.
CREATE TABLE IF NOT EXISTS kv (
  key        TEXT        PRIMARY KEY,
  value      JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prefix scans: 'ann:%', 'shout:%', 'evimg:%', 'photo:%', 'ovimg:%'. text_pattern_ops is what
-- makes LIKE 'prefix%' use the index.
CREATE INDEX IF NOT EXISTS kv_key_prefix ON kv (key text_pattern_ops);

-- Profile photos moved out of `people.profile` so a directory read does not drag every
-- photo across the wire. Same reason Apps Script kept them on a separate tab.
