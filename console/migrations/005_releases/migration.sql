-- Console W5 (multi-campus Phase 5): releases and each instance's place in
-- them. A release is a tag cut from the central repository after UW has it
-- live (the model's rule: trunk moves at UW's speed; campuses run on tags).
-- The per-instance row is the record of the offer, the application and the
-- verification — the application itself is the instance owner's deploy
-- action, and the verification is the instance's next status read reporting
-- the release it runs. A hold is the centre's brake on one instance's next
-- update, recorded with the reason's category, never silently.
CREATE TABLE IF NOT EXISTS console_releases (
  tag        TEXT PRIMARY KEY,
  notes      TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS console_instance_releases (
  instance_id TEXT NOT NULL REFERENCES console_instances(id),
  tag         TEXT NOT NULL REFERENCES console_releases(tag),
  status      TEXT NOT NULL DEFAULT 'offered',  -- offered | applied | verified
  offered_by  TEXT NOT NULL DEFAULT '',
  offered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  applied_at  TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  detail      TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (instance_id, tag)
);
CREATE TABLE IF NOT EXISTS console_instance_holds (
  instance_id TEXT PRIMARY KEY REFERENCES console_instances(id),
  held        BOOLEAN NOT NULL DEFAULT FALSE,
  reason      TEXT NOT NULL DEFAULT '',
  set_by      TEXT NOT NULL DEFAULT '',
  set_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
