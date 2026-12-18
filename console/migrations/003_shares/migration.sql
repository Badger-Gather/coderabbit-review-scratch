-- Console W3 (multi-campus Phase 5): share proposals and the centre's
-- decisions. A proposal is the campus's own submission package (the Phase 2
-- spill-resource-share format), held whole so the deciding admin sees exactly
-- what the campus offered. Approval is a state here; the distribution it
-- triggers goes out over the W2 channel and is recorded in
-- console_deliveries. Retirement is a state too — the resource leaves the
-- approved set and the next distribution retires it on every campus.
CREATE TABLE IF NOT EXISTS console_share_requests (
  id           TEXT PRIMARY KEY,
  instance_id  TEXT NOT NULL REFERENCES console_instances(id),
  campus       TEXT NOT NULL,
  pkg          JSONB NOT NULL,
  pkg_sha      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | declined | retired
  requested_by TEXT NOT NULL DEFAULT '',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_by   TEXT,
  decided_at   TIMESTAMPTZ,
  note         TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS console_share_requests_status_idx ON console_share_requests (status, requested_at);
