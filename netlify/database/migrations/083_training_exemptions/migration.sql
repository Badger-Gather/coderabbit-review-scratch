-- 083 — TRAINING EXEMPTIONS (Nicholas's direction, 8 December 2026: "Exempt this year
-- training requirements — have this option to be in Settings.")
--
-- One row per person per programme year. The row carries BOTH year keys because the
-- site keeps two: training resolves by the numeric academic year (acad_year, turning
-- over 1 July) and RRR by the onboarding form's year label (year_label, e.g. "2026–27").
-- Both are written at set time from the same moment's two answers, so each world reads
-- the row by its own key and the two can never disagree about which year is exempt.
-- set_by / created_at are the who and the when; there is no reason column — he bans
-- reason prompts, and the change log carries the act.
CREATE TABLE IF NOT EXISTS training_exemptions (
  username   TEXT NOT NULL,
  acad_year  INTEGER NOT NULL,
  year_label TEXT NOT NULL,
  set_by     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (username, acad_year)
);
