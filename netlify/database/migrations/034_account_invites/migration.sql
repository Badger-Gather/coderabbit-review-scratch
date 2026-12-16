-- 034_account_invites — AN ACCOUNT MADE BY THE PERSON IT IS FOR. 21 October 2026 (INVITE-21OCT).
--
-- WHY. His request of 21 October 2026: "I want in the add person on Badger Supports Connect to have the staff member
-- fill out an onboarding link, the director fills out permission information and sends the staff member either a link
-- or an automated email to fill out the forms to make the intranet account." A director fills in what the role needs
-- and sends a link; the person opens it, fills in their own details, agrees to the privacy notice, chooses a password,
-- and only then is an account made. Until that moment there is no row in `people`, no credential and no session for
-- the address. The rules are netlify/lib/invitecore.mjs; the actions are netlify/actions/invites.mjs.
--
--   account_invites  one row per invitation. `payload` holds the fields the director set, as the CSV cells Add an
--                    Account would have sent, and `tier` the permission (member or director: nobody is invited as a
--                    super admin). The link's 256-bit token is in the link only; this row keeps its SHA-256, so a copy
--                    of the table opens nothing. ONE LIVE LINK PER INVITATION: Resend, Email Instead and Copy New Link
--                    write a new hash over the old one, and the old link stops. `prev` names the invitation an Invite
--                    Again was made from.
--
-- THE STATES. sent (open: the link works until expires_at), held (the person finished but the director who invited
-- them can no longer give that permission, so nothing was made and a super admin decides: Release sets `released_by`
-- to that super admin and the row back to sent, and the same link then finishes), completed, cancelled, and expired — written when
-- a later invitation to the same address takes the place of one that ran out; until then a sent row past expires_at
-- is shown as expired and refused as one. THERE IS NO 'opened': opening the link is being shown something, and the
-- standing rule writes a flag only when somebody acts (CLAUDE.md rule 5).
--
-- AT MOST ONE OPEN INVITATION AN ADDRESS: the partial unique index below, on the lower-cased address.
--
-- NO FOREIGN KEY ON `username`: the invitee has no account until the end, which is the point. `created_by` is the
-- inviter, kept as text so the record outlives a merge (netlify/actions/people.mjs moves it to the kept account).
-- Rows are kept, never deleted, by anything a person presses.
--
-- AND THE OUTBOX LEARNS TWO KINDS: inv_invite and inv_remind. Each row carries the invitation in `ref_invite`. Its
-- `username` is the INVITER, because the outbox's username is a foreign key to people and the invitee is not there
-- yet; `to_addr` is the invitee. An invitation email holds a live link, so it is never in Admin › Email's lists: the
-- Pending Invites list (netlify/actions/invites.mjs) is the only place one is shown, to a super admin. What a sent,
-- removed or replaced one said is cleared from the row.
--
-- Additive. Rollback: netlify/database/rollbacks/034_account_invites.sql. IF NOT EXISTS throughout, and the kind
-- CHECK is dropped and re-added as 031 does it, so a second run changes nothing. A local database held in memory runs
-- every file here on each start; a kept one runs each file once (netlify/lib/db.mjs).

CREATE TABLE IF NOT EXISTS account_invites (
  id            TEXT        PRIMARY KEY,
  prev          TEXT        NOT NULL DEFAULT '',
  username      TEXT        NOT NULL,
  name          TEXT        NOT NULL DEFAULT '',
  tier          TEXT        NOT NULL DEFAULT 'member',
  payload       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  source        TEXT        NOT NULL DEFAULT 'add_account',
  source_ref    TEXT        NOT NULL DEFAULT '',
  how           TEXT        NOT NULL DEFAULT 'link',
  token_hash    TEXT        NOT NULL,
  links         INTEGER     NOT NULL DEFAULT 1,
  state         TEXT        NOT NULL DEFAULT 'sent',
  created_by    TEXT        NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  link_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at    TIMESTAMPTZ NOT NULL,
  held_at       TIMESTAMPTZ,
  held_why      TEXT        NOT NULL DEFAULT '',
  completed_at  TIMESTAMPTZ,
  cancelled_at  TIMESTAMPTZ,
  cancelled_by  TEXT        NOT NULL DEFAULT '',
  closed_at     TIMESTAMPTZ,
  released_by   TEXT        NOT NULL DEFAULT '',
  CONSTRAINT account_invites_tier_known CHECK (tier IN ('member', 'director')),
  CONSTRAINT account_invites_how_known CHECK (how IN ('link', 'email')),
  CONSTRAINT account_invites_state_known CHECK (state IN ('sent', 'held', 'completed', 'cancelled', 'expired')),
  CONSTRAINT account_invites_source_known CHECK (source IN ('add_account', 'volunteer_application'))
);

CREATE UNIQUE INDEX IF NOT EXISTS account_invites_token_idx ON account_invites (token_hash);
CREATE UNIQUE INDEX IF NOT EXISTS account_invites_one_open_idx ON account_invites (lower(username))
  WHERE state IN ('sent', 'held');
CREATE INDEX IF NOT EXISTS account_invites_created_idx ON account_invites (created_at DESC);
CREATE INDEX IF NOT EXISTS account_invites_created_by_idx ON account_invites (created_by, created_at DESC);

-- THE OUTBOX. The two kinds join 031's eight, by the same drop-and-add.
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known
  CHECK (kind IN ('welcome', 'announce', 'test', 'vol_confirm', 'vol_change', 'vol_cancel', 'vol_remind', 'vol_message',
                  'inv_invite', 'inv_remind'));
ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS ref_invite TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS mail_outbox_ref_invite_idx ON mail_outbox (ref_invite) WHERE ref_invite <> '';
