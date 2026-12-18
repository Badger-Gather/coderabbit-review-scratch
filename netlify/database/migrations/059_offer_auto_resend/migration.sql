-- 059 · A failed offer is resent once on its own, 12 hours later (workflow audit WF-52,
-- owner ruling 21 November 2026).
--
-- WF-5 gave a failed offer (dispatch_failed) a Resend Offer button and stopped it counting
-- as the supporter history. The owner then ruled the resend should also try once by itself:
-- when an offer lands in dispatch_failed, auto_resend_due_at books the one automatic resend
-- 12 hours after the failure; the worker claims it by stamping auto_resend_used_at in the
-- same transaction as the resend, so the try is spent exactly once. A resend by hand clears
-- the booked time. Nothing else is booked once auto_resend_used_at is set — a failed
-- automatic try is the end of the automatic line, and the button remains.
--
-- Safe to run again: ADD COLUMN IF NOT EXISTS changes nothing the second time.

ALTER TABLE assignments ADD COLUMN IF NOT EXISTS auto_resend_due_at TIMESTAMPTZ;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS auto_resend_used_at TIMESTAMPTZ;
