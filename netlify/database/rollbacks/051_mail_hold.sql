-- Rollback for 051_mail_hold. Drops the two hold columns; any email held at the time becomes
-- an ordinary queued email again and can be sent on the sender's next run, which is a decision
-- for the person running it, not something this file decides quietly.
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS held_by;
ALTER TABLE mail_outbox DROP COLUMN IF EXISTS held_at;
