-- Badger SPILL — email-first Google sign-in through Connect (START-HERE G1; Connect QUEUE.md GOOGLE-SIGNIN). 2026-10-30.
--
-- The owner (30 October 2026): when Google sign-in is switched on, the portal's sign-in is one email field and Sign In,
-- continued through Connect and Google; the logo reveals the ordinary Connect password route for that visit. Connect is
-- the identity authority: it verifies Google and signs, in its assertion, how the Connect session was opened (`method`).
-- SPILL never sees a password or a Google token.
--
-- signin.google               the switch (Operations › Settings › Google Sign-In). Off to start. Off, Connect's own switch
--                             off, or Connect unconfigured: the ordinary Connect password route. Changing it needs an
--                             Admin (actions/admin.mjs › saveSetting); switching it off ends every Google-opened
--                             session at once (lib/settings.mjs › setSetting).
-- auth_requests.provider      what this round trip asked Connect for: 'google' or 'password'.
-- staff_sessions.connect_method  how the Connect session behind a portal session was opened, from the signed assertion:
--                             'password', 'google', or NULL for a session that did not come through Connect (an Admin
--                             password sign-in, a test account, development). A 'google' session ends when the switch is
--                             off (lib/sessions.mjs › readStaffSession).
-- Safe to run again.

ALTER TABLE auth_requests ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'password';
ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS connect_method TEXT;
INSERT INTO settings (key, value) VALUES ('signin.google', 'false') ON CONFLICT (key) DO NOTHING;
