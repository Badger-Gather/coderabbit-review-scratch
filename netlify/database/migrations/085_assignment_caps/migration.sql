-- 085 · Two monthly workload caps for matching (gap supplement N10, 2 December 2026).
--
-- The draft policies aim for about one assignment per supporter per month, and the Policy
-- Report leaves a maximum number of sensitive assignments in a defined period open. Both
-- are settings now, beside matching.max_open_assignments: matching.max_assignments_per_month
-- seeds at the drafts' one per month; matching.max_sensitive_per_month names no number in
-- the drafts, so it seeds at 0 — no limit until leadership sets one. The period for both is
-- the calendar month. The sensitive topics list is the cases.sensitive_topics setting,
-- seeded with the procedure's five topics and shared with the Supporter check-in prompts;
-- that build's migration seeds the same value, and ON CONFLICT DO NOTHING leaves whichever
-- row lands first — and any value leadership has saved — alone.

INSERT INTO settings (key, value) VALUES ('matching.max_assignments_per_month', '1') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('matching.max_sensitive_per_month', '0') ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('cases.sensitive_topics', '["suicide", "self-harm", "violence", "abuse", "sexual-assault"]') ON CONFLICT (key) DO NOTHING;
