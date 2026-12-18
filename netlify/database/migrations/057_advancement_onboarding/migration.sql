-- 057 · Leadership Applications stream 5: post-approval onboarding and activation
-- (the owner's build, 21 November 2026; stream 5, 22 November 2026).
--
-- What an appointment still owes after it is confirmed lives here:
--
--   leadership_onboarding_requirements — the position's onboarding/training requirements,
--     assigned to the appointee once Connect holds the appointment (the sync reads
--     confirmed). One row per requirement per appointment, so assigning again — a worker
--     pass retried, an appointment re-confirmed — can never make a second copy (the
--     readiness pattern: assigned once, completion recorded with who and when, the state
--     read from the rows). The supporter readiness kinds are a fixed supporter set, so
--     leadership requirements are their own rows rather than entries in that checklist.
--
--   Three markers on the appointment itself, so the worker pass can see at a glance what
--     it has already done: when the appointee was told of the appointment
--     (appointed_notified_at), when the onboarding requirements were assigned
--     (onboarding_assigned_at), and when the appointee was told the role is active
--     (activated_notified_at). activated_at itself is 055's column; this stream is the
--     first to set it.
--
-- Safe to run again: ADD COLUMN / CREATE TABLE / INDEX IF NOT EXISTS change nothing the
-- second time.

ALTER TABLE leadership_appointments ADD COLUMN IF NOT EXISTS onboarding_assigned_at TIMESTAMPTZ;
ALTER TABLE leadership_appointments ADD COLUMN IF NOT EXISTS appointed_notified_at TIMESTAMPTZ;
ALTER TABLE leadership_appointments ADD COLUMN IF NOT EXISTS activated_notified_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS leadership_onboarding_requirements (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES leadership_appointments(id) ON DELETE CASCADE,
  person_id     UUID NOT NULL REFERENCES people(id),
  requirement   TEXT NOT NULL,
  label         TEXT NOT NULL DEFAULT '',
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at  TIMESTAMPTZ,
  completed_by  UUID REFERENCES people(id),
  UNIQUE (appointment_id, requirement)
);
CREATE INDEX IF NOT EXISTS leadership_onboarding_person
  ON leadership_onboarding_requirements (person_id, assigned_at);
