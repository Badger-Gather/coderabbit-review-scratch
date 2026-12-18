-- Badger SPILL — held mail, and missed training marked by itself. 2026-10-11.
--
-- The owner (11 October 2026): "a mail queue where you can hold things and then you can send them all at once ...
-- there should be an option to send it to the mail queue to be held, where you can unheld them, there should be a
-- status marker noting that the mail was held, and then the coordinators should get an email reminder if there is
-- mail in the mail queue being held."
--
-- outbound_messages.status 'held' (allowed since 001): an email queued by an action its sender chose to hold. The
--              Mail Transport never takes one. Releasing it makes it 'queued' again, keeping its time; discarding it
--              cancels it. held_at/held_by say who held it, released_at/released_by who let it go: the receipt keeps
--              "held" after it is sent.
--
-- And: "once 5 days has passed from a training, the system should automatically mark them as having missed the
-- training if they weren't check in, be sure to provide an override for this." applications.missed_after_days is
-- how many days after a session ends (0 never marks anyone).
--
-- Safe to run again.

ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS held_at TIMESTAMPTZ;
ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS held_by UUID REFERENCES people(id);
ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ;
ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS released_by UUID REFERENCES people(id);
CREATE INDEX IF NOT EXISTS outbound_messages_held ON outbound_messages (held_at) WHERE status = 'held';

INSERT INTO settings (key, value) VALUES ('applications.missed_after_days', '5') ON CONFLICT (key) DO NOTHING;
