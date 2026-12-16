-- An agreement recorded on Badger SPILL and delivered later carries SPILL's own id for it, so a repeat is
-- recognised and a reused id with different facts is refused. Null on every other row. Re-runnable.
-- Adding a column fires no row trigger, so the append-only rule of 008_acceptance still holds for every row.
ALTER TABLE acceptances ADD COLUMN IF NOT EXISTS origin_ref TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS acceptances_origin_ref
  ON acceptances (username, doc_id, assent_method, origin_ref) WHERE origin_ref IS NOT NULL;
