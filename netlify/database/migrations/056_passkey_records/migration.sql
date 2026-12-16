-- 056_passkey_records — WHAT EACH PASSKEY RECORD NOW KEEPS. 13 November 2026.
--
-- WHY. The passkey best-practice verification of 13 November 2026
-- (Admin/Handoffs/active/CONNECT-PASSKEYS-BEST-PRACTICE-CHECK-2026-11-13.md) graded the
-- native build against the WebAuthn Level 3 editor's draft, the FIDO passkey guides, OWASP
-- and NIST SP 800-63B-4. Its nine GAP rows are the later pass this migration serves: five of
-- them are facts the ceremonies already receive and then throw away, and a fact not stored
-- cannot be shown, checked or audited later.
--
-- WHAT THIS ADDS, all on passkey_credentials unless named, all additive and nullable:
--   user_verified_registered   the UV bit of the registration's authenticator data — whether
--                              that ceremony proved a person, not only a device. RECORDED
--                              ONLY (V-10): acceptance never read it and does not start now;
--                              the ceremonies keep asking for userVerification "preferred".
--   user_verified_last         the UV bit of the most recent successful authentication,
--                              refreshed beside sign_count and last_used_at.
--   backup_eligible            the BE bit at registration (V-14): whether the credential
--                              may be backed up (synced) at all — a hardware key's is false.
--   backup_state               the BS bit (V-14): whether the credential is currently
--                              backed up. Stored from the registration, refreshed at each
--                              authentication, because an assertion reports it too and a
--                              credential can stop (or start) being synced after enrolment.
--                              The member's card shows these two read-only; nothing accepts
--                              or refuses on them.
--   aaguid                     the authenticator model identifier from the attested
--                              credential data (V-15), as base64url text. It was parsed by
--                              netlify/lib/webauthn.mjs and dropped; "which model is this"
--                              is the first question a lost-device report asks. Not shown
--                              anywhere yet — stored so showing it later needs no ceremony.
--   user_handle                the WebAuthn user handle this credential was registered
--                              under (V-16, V-19). Registrations before this migration hold
--                              NULL: their handle is the retired deterministic derivation
--                              (userHandleFor in netlify/lib/webauthn.mjs), which stays in
--                              the code for exactly those rows. A registration after this
--                              migration stores the handle its options issued — a random
--                              opaque value, one per account, shared by that account's
--                              credentials — and an assertion that RETURNS a user handle is
--                              checked against it. The handle never leaves the RP: it is not
--                              an address, a name, or anything a member types.
--   passkey_challenges.user_handle   the handle a 'register' challenge's options issued,
--                              carried to the finish so the finish stores the handle the
--                              authenticator actually enrolled under — the options and the
--                              finish are separate requests and the challenge row is the
--                              only state between them. NULL on every other purpose.
--
-- Existing rows keep working untouched: every new column reads NULL on a credential
-- registered before this migration, and each reader treats NULL as "not recorded", never
-- as a refusal. No constraint changes, no mail-kind change (the reset advisory of V-25
-- rides the existing passkey_note kind), nothing backfilled — a fact the ceremony did not
-- report is not invented after the fact.
--
-- Rollback: netlify/database/rollbacks/056_passkey_records.sql.

ALTER TABLE passkey_credentials ADD COLUMN IF NOT EXISTS user_verified_registered BOOLEAN;
ALTER TABLE passkey_credentials ADD COLUMN IF NOT EXISTS user_verified_last BOOLEAN;
ALTER TABLE passkey_credentials ADD COLUMN IF NOT EXISTS backup_eligible BOOLEAN;
ALTER TABLE passkey_credentials ADD COLUMN IF NOT EXISTS backup_state BOOLEAN;
ALTER TABLE passkey_credentials ADD COLUMN IF NOT EXISTS aaguid TEXT;
ALTER TABLE passkey_credentials ADD COLUMN IF NOT EXISTS user_handle TEXT;
ALTER TABLE passkey_challenges ADD COLUMN IF NOT EXISTS user_handle TEXT;
