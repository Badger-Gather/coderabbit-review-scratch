-- 090: STRIKES (G10; owner ruling, 2 December 2026). One row per strike a supporter earned: who,
-- which SPILL and assignment, which program year, and when. Nothing else is stored — there is no
-- reason column, because reason prompts are banned on all three sites. The unique index on
-- assignment_id makes a strike per assignment impossible to double, however often the expiry
-- worker passes. A strike counts only in its own program year (it expires at year end); older
-- years' rows stay as history.
--
-- The two settings are seeded the way 048 seeded the decline-pause settings (the Settings page
-- lists only settings with a stored row). The switch ships OFF: the system is inert until
-- leadership turns it on. The alert count seeds at 3, the draft Procedure's three-strikes point;
-- it only emails coordinators — nothing is suspended or paused by a strike, ever.
-- Safe to run again: CREATE TABLE IF NOT EXISTS, CREATE UNIQUE INDEX IF NOT EXISTS and
-- ON CONFLICT DO NOTHING throughout.

CREATE TABLE IF NOT EXISTS supporter_strikes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id uuid NOT NULL REFERENCES people(id),
  case_id uuid NOT NULL REFERENCES cases(id),
  assignment_id uuid NOT NULL REFERENCES assignments(id),
  program_year text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS supporter_strikes_assignment_uidx ON supporter_strikes(assignment_id);
CREATE INDEX IF NOT EXISTS supporter_strikes_person_year_idx ON supporter_strikes(person_id, program_year);

INSERT INTO settings (key, value) VALUES
  ('matching.strikes_enabled', 'false'),
  ('matching.strikes_alert_at', '3')
ON CONFLICT (key) DO NOTHING;
