-- 048 · Supporter offer pauses (owner ruling, 18 November 2026).
--
-- The yearly Available switch (supporter_years.availability) stays the one candidacy gate; this table records who
-- set the current pause and whether a coordinator must clear it, so the switch itself needs no second state.
-- set_by: 'supporter' (they turned their own offers off), 'system' (the automatic pause after repeated declines),
-- 'coordinator' (set from the supporter's record). A system pause with coordinator_clear = true is a second
-- automatic pause with no completed SPILL since the first; only a coordinator can turn offers back on.
-- A row is open while cleared_at IS NULL. Who cleared it and when is kept; no reason is ever recorded.

CREATE TABLE supporter_pauses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id        uuid NOT NULL REFERENCES people(id),
  program_year     text NOT NULL,
  set_by           text NOT NULL CHECK (set_by IN ('supporter', 'system', 'coordinator')),
  coordinator_clear boolean NOT NULL DEFAULT false,
  set_at           timestamptz NOT NULL DEFAULT now(),
  cleared_at       timestamptz,
  cleared_by       uuid REFERENCES people(id)
);

CREATE INDEX supporter_pauses_person_idx ON supporter_pauses (person_id, set_at);
CREATE UNIQUE INDEX supporter_pauses_open_uq ON supporter_pauses (person_id) WHERE cleared_at IS NULL;

-- Assembly fix (19 November 2026 publish set): the Settings page lists only settings that have a stored
-- row (ops.settings reads the settings table), so without this seed the decline threshold would work by
-- its coded default of 3 but no coordinator could see or change it. Every other setting on that page got
-- its row the same way (025, 031, 042). The value matches the coded default; behaviour is unchanged.
INSERT INTO settings (key, value) VALUES ('matching.decline_pause_at', '3') ON CONFLICT (key) DO NOTHING;
