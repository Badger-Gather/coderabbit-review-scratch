-- Keep prior subscription consent; new signups select their contact choices explicitly.
ALTER TABLE recruitment_subscribers ADD COLUMN contact_modes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE recruitment_subscribers ADD COLUMN legacy_consent BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE recruitment_subscribers SET contact_modes=ARRAY['training'],legacy_consent=TRUE;
ALTER TABLE recruitment_requests ADD COLUMN contact_modes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE recruitment_campaigns ADD COLUMN contact_mode TEXT NOT NULL DEFAULT 'legacy';
CREATE TABLE recruitment_summary_clock (
  is_test BOOLEAN PRIMARY KEY,
  config_hash TEXT NOT NULL,
  next_at TIMESTAMPTZ NOT NULL
);
INSERT INTO settings(key,value) VALUES
  ('recruitment.contact_config','{"training":true,"followup":false,"summary":false,"summaryDays":0}')
ON CONFLICT(key) DO NOTHING;
