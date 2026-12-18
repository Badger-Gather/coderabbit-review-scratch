-- 053: the centre channel's delivery record (multi-campus Phase 5, W2/W3/W4).
-- The Phase 2 disable channel spends instruction ids in central_instructions,
-- whose shape is disable-specific (an email and a safety/abuse reason on every
-- row). The kinds Phase 5 adds — share distributions and reinstatements —
-- spend their ids here instead, one row per delivered instruction, so a
-- replayed instruction is refused as a duplicate whatever its kind. Status
-- reads spend nothing: a read changes nothing, and its id is not recorded.
CREATE TABLE IF NOT EXISTS central_deliveries (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  admin      TEXT NOT NULL DEFAULT '',
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  detail     JSONB NOT NULL DEFAULT '{}'::jsonb
);
