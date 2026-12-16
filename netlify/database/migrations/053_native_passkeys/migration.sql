-- 053_native_passkeys — PASSKEYS BUILT NATIVELY IN CONNECT. 13 November 2026 (QUEUE.md PASSKEYS).
--
-- WHY. Nicholas's decision of 13 November 2026 REVERSES his 12 November 2026 redirect to the Netlify
-- Auth0 extension. He met Auth0's hosted sign-up page — a member asked to invent an Auth0 password
-- under a dev-….auth0.com tenant domain — and rejected the route. Passkeys are now WebAuthn
-- ceremonies on Connect's own pages and domain (RP id home.badgersupports.org), verified with Node's
-- built-in crypto (netlify/lib/webauthn.mjs); no third party holds any part of a member's sign-in.
--
-- Migration 052's two tables (auth0_signin_attempts, auth0_identities) are LEFT IN PLACE, DORMANT:
-- the Auth0 code that read them is removed in the same change, the switch `auth0_signin` was never
-- turned on, and no member ever used the route, so both tables stand empty. Production tables are
-- not dropped by a feature reversal; a later migration may retire them deliberately.
--
-- WHAT THIS ADDS.
--   passkey_credentials   one row per passkey a member holds. The credential id and the COSE public
--                         key are kept base64url, exactly as the browser names them; the signature
--                         counter is the authenticator's own, and an authentication whose counter
--                         does not advance past the stored one is refused (a cloned authenticator
--                         is the attack that check exists for). `label` is the member's own name
--                         for the passkey, shown in My Account. A public key is not a secret: it
--                         proves nothing without the private key, which never leaves the member's
--                         device.
--   passkey_challenges    one row per ceremony begun. The challenge itself is kept only as its
--                         SHA-256, bound to the account the ceremony is for and its purpose
--                         ('register' from My Account, 'auth' from the sign-in form), and it is
--                         SPENT IN THE STATEMENT THAT READS IT (DELETE … RETURNING), so a replayed
--                         or raced finish is refused. Five minutes to live; a finish that arrives
--                         after that is refused. A dedicated table rather than kv because the spend
--                         must be atomic with the read, as the sign-in attempts tables taught.
--
-- C-D1 CLASSIFICATION (docs/ARCHITECTURE.md §3 — stated here and in the merge's account in
-- netlify/actions/people.mjs, as the rule requires):
--   passkey_credentials — delete behaviour: ON DELETE CASCADE from people (a deleted person's
--     passkeys die with the row; a deactivated person keeps theirs but cannot use them, because
--     every ceremony refuses an inactive account). Merge treatment: MOVED — adminMergePeople
--     re-points the rows to the kept account, as it does google_identities; a credential id that
--     somehow exists on both accounts stays with the kept one (the absorbed row is deleted by
--     the primary key conflict rule written there).
--   passkey_challenges — delete behaviour: ON DELETE CASCADE from people. Merge treatment: GONE
--     WITH THE ROW — a challenge lives five minutes and belongs to a ceremony, not to a person;
--     nothing moves.
--
-- THE MAIL KIND. The outbox learns one kind, 'passkey_note': the email a member is sent when a
-- passkey is added to or removed from their account (the detection control for a passkey bound
-- silently from a hijacked session). Registered in netlify/lib/mailkinds.mjs in the same change.
--
-- Additive. There is no feature switch: passkeys only ever ADD a door, and Google and the password
-- are untouched, so nothing here can lock anybody out. Rollback:
-- netlify/database/rollbacks/053_native_passkeys.sql. IF NOT EXISTS throughout.

CREATE TABLE IF NOT EXISTS passkey_credentials (
  credential_id TEXT        PRIMARY KEY,
  username      TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  public_key    TEXT        NOT NULL,
  sign_count    BIGINT      NOT NULL DEFAULT 0,
  transports    TEXT        NOT NULL DEFAULT '',
  label         TEXT        NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS passkey_credentials_user ON passkey_credentials (username);

CREATE TABLE IF NOT EXISTS passkey_challenges (
  challenge_hash TEXT        PRIMARY KEY,
  username       TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  purpose        TEXT        NOT NULL,
  remember       BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at     TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS passkey_challenges_expires ON passkey_challenges (expires_at);

-- Passkey notes ride the one outbox: one more kind, every earlier kind kept.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known CHECK(kind IN (
 'welcome','announce','test','vol_confirm','vol_change','vol_cancel','vol_remind','vol_message',
 'inv_invite','inv_remind','hir_receipt','hir_accept','hir_reject','hir_access','hir_training','hir_training_remind',
 'rpt_alert','rem_goal','rem_profile','kb_alert',
 'proj_assign','proj_due','proj_overdue','proj_review','proj_request','proj_decision','passkey_note'));
