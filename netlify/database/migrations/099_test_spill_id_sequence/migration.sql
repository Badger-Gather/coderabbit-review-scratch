-- 099 · Test SPILLs get their own number sequence (owner ruling, 8 December 2026).
--
-- Until now every case — real or test — drew its SPILL ID from the one `spill` sequence, so a
-- test case created on the live site (Development Mode, the Scenario Library, the queue's
-- test-SPILL action) could hold a number indistinguishable from a real submission's — a test
-- case held SPILL-0381 — and every test load burned real numbers, leaving gaps in the
-- sequence people cite. Test intakes now draw from a separate `spill_test` sequence,
-- formatted SPILL-TEST-{0000}: a test case can never read as a real SPILL, and the real
-- counter moves only for real submissions.
--
-- A separate sequence, not a change to the existing one: the migration tooling freezes the
-- `spill` format once real SPILLs exist (netlify/lib/domain/migration.mjs › setSequences),
-- and this row sits outside that guard.
--
-- Nothing is renumbered. Existing cases — test and real — keep the IDs they already hold;
-- SPILL IDs are never reused or rewritten, and only intakes recorded after this migration
-- take the new format. cases.spill_id is plain TEXT under a uniqueness constraint, and its
-- readers treat it as a string (the portal search matches it by substring, lookups match it
-- exactly, assignment IDs derive from it by suffix), so the two formats stand side by side.
-- Safe to run again: ON CONFLICT DO NOTHING.

INSERT INTO id_sequences (name, format, next_value) VALUES
  ('spill_test', 'SPILL-TEST-{0000}', 1)
ON CONFLICT (name) DO NOTHING;
