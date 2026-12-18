-- 008: the console's editable text (multi-campus Phase 5, editable-text
-- addendum, 20 November 2026). Every word the console shows lives in
-- console/lib/text.mjs as a default; this table holds only the lines a named
-- platform admin has changed, one row per line, with who changed it. Deleting
-- a row returns the line to its default. The console's own database only —
-- no instance is written to, ever.
CREATE TABLE IF NOT EXISTS console_text (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
