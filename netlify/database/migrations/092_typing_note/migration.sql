-- 092: THE TYPING LINE SWITCH (the owner, 4 December 2026). The homepage message form gains a
-- plain line of text that appears when a visitor starts writing, asking for at least the
-- shortest message so student supporters can respond (intake.typing_note, read by the public
-- bundle in netlify/actions/public.mjs). The switch ships ON: the seeded value is the behaviour
-- the owner directed, and turning it off in Operations › Settings makes the line never appear,
-- with nothing else changed.
--
-- Seeded the way 048 and 090 seeded their settings (the Settings page lists only settings
-- with a stored row). Safe to run again: ON CONFLICT DO NOTHING, so an owner-changed value is
-- never overwritten by re-running migrations.

INSERT INTO settings (key, value) VALUES ('intake.typing_note', 'true')
ON CONFLICT (key) DO NOTHING;
