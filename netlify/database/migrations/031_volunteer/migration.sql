-- 031_volunteer — VOLUNTEER SIGN-UPS ON CONNECT. 19 October 2026.
--
-- His request of 19 October 2026: "Create a Volunteer Signup" beside the outside link and No Sign-Up on an event —
-- roles, fixed shifts and flexible windows, a place held by the server, the emails that confirm and remind, a staffing
-- view, a backup workbook and a count of events per person. The rules are written once, in netlify/lib/volcore.mjs;
-- the actions are netlify/actions/volunteer.mjs. This is the part that is a schema:
--
--   vol_setups    one row per event that has its own sign-up: open, closed, off (the event went back to a link or to
--                 none; the records stay) or cancelled. `config` holds the roles and shifts as the event's OWN COPY —
--                 a preset applied is copied, so editing the preset later changes no event. `rev` moves on every save
--                 of the setup, `srev` on every change to its sign-ups, and a save that read an older one is refused.
--   vol_signups   one row per person per shift: the shift's two instants, the Madison date and times they were shown,
--                 and a status — active, cancelled (by the person) or removed (by a director, or with the event). A
--                 row is never deleted by anything a person presses; the history is what the count and the backup read.
--   vol_audit     who changed what on an event's sign-up, and when: every place taken, changed or given up, every
--                 removal, every limit lowered and every move, with the before and after. Append-only by use.
--   vol_presets   the presets a director edited or made. The five built in are in volcore.mjs; a row here with the
--                 same id is the edited copy, and `retired` takes one out of the list without losing it.
--   vol_credits   an event a director recorded for somebody by hand, with why. A correction never rewrites a row: the
--                 old one is voided, with who and why, and the new one names it in `supersedes`.
--
-- THE PLACE IS HELD HERE, not in the browser and not in the action: vol_place() locks the event's setup row (FOR
-- UPDATE) and counts the people already there at every moment of the shift before it writes, so two people pressing
-- for the last place at once get one place and one refusal. A flexible sign-up holds a place only for its own hours;
-- the rule is volPeak in volcore.mjs, and this function is that rule in SQL — ops/suite_volunteer.mjs runs both on
-- the same cases.
--
-- AND THE OUTBOX LEARNS FIVE KINDS (migration 026 knew welcome, announce and test): vol_confirm, vol_change, vol_cancel,
-- vol_remind and vol_message, each row carrying the event and the sign-up it is about, a unique delivery key so it is
-- never queued twice, and `meta` for what a reminder was scheduled against. 026's "one open email per person per kind"
-- stays exactly as it was for the welcome and the announcement: somebody with three shifts has three confirmations.
-- The index keeps its name, so replaying 026 on a local database finds it and does nothing.
--
-- Additive. Rollback: netlify/database/rollbacks/031_volunteer.sql. IF NOT EXISTS / CREATE OR REPLACE throughout:
-- netlify/lib/db.mjs replays every file here on each cold start of the local database.

CREATE SEQUENCE IF NOT EXISTS vol_chg_seq;

CREATE TABLE IF NOT EXISTS vol_setups (
  event_id    TEXT        PRIMARY KEY,
  state       TEXT        NOT NULL DEFAULT 'open',
  config      JSONB       NOT NULL DEFAULT '{}'::jsonb,
  rev         INTEGER     NOT NULL DEFAULT 1,
  srev        INTEGER     NOT NULL DEFAULT 0,
  created_by  TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by  TEXT        NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  chg         BIGINT      NOT NULL DEFAULT 0,
  chg_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vol_setups_state_known CHECK (state IN ('open', 'closed', 'off', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS vol_signups (
  id           TEXT        PRIMARY KEY,
  event_id     TEXT        NOT NULL,
  role_id      TEXT        NOT NULL,
  shift_id     TEXT        NOT NULL,
  role_name    TEXT        NOT NULL DEFAULT '',
  username     TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  status       TEXT        NOT NULL DEFAULT 'active',
  date         TEXT        NOT NULL,
  start_time   TEXT        NOT NULL,
  end_date     TEXT        NOT NULL,
  end_time     TEXT        NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  timed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_key  TEXT        NOT NULL DEFAULT '',
  created_by   TEXT        NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by   TEXT        NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_by     TEXT        NOT NULL DEFAULT '',
  ended_at     TIMESTAMPTZ,
  end_reason   TEXT        NOT NULL DEFAULT '',
  chg          BIGINT      NOT NULL DEFAULT 0,
  chg_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vol_signups_status_known CHECK (status IN ('active', 'cancelled', 'removed')),
  CONSTRAINT vol_signups_in_order CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS vol_signups_event ON vol_signups (event_id, status);
CREATE INDEX IF NOT EXISTS vol_signups_person ON vol_signups (username, status);
CREATE INDEX IF NOT EXISTS vol_signups_chg ON vol_signups (chg);
CREATE UNIQUE INDEX IF NOT EXISTS vol_signups_one_press ON vol_signups (username, request_key) WHERE request_key <> '';

CREATE TABLE IF NOT EXISTS vol_audit (
  id         BIGSERIAL   PRIMARY KEY,
  event_id   TEXT        NOT NULL,
  signup_id  TEXT        NOT NULL DEFAULT '',
  actor      TEXT        NOT NULL DEFAULT '',
  action     TEXT        NOT NULL,
  detail     JSONB       NOT NULL DEFAULT '{}'::jsonb,
  at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS vol_audit_event ON vol_audit (event_id, at DESC);

CREATE TABLE IF NOT EXISTS vol_presets (
  id          TEXT        PRIMARY KEY,
  name        TEXT        NOT NULL,
  version     INTEGER     NOT NULL DEFAULT 1,
  data        JSONB       NOT NULL DEFAULT '{}'::jsonb,
  retired     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_by  TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by  TEXT        NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vol_credits (
  id           TEXT        PRIMARY KEY,
  username     TEXT        NOT NULL REFERENCES people(username) ON DELETE CASCADE,
  event_id     TEXT        NOT NULL DEFAULT '',
  title        TEXT        NOT NULL,
  date         TEXT        NOT NULL,
  reason       TEXT        NOT NULL DEFAULT '',
  state        TEXT        NOT NULL DEFAULT 'active',
  supersedes   TEXT        NOT NULL DEFAULT '',
  created_by   TEXT        NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  voided_by    TEXT        NOT NULL DEFAULT '',
  voided_at    TIMESTAMPTZ,
  void_reason  TEXT        NOT NULL DEFAULT '',
  CONSTRAINT vol_credits_state_known CHECK (state IN ('active', 'void'))
);
CREATE INDEX IF NOT EXISTS vol_credits_person ON vol_credits (username, state);
-- One active credit per person per linked event, and per person per unlinked title and date: the same event cannot be
-- credited twice by two directors pressing at once.
CREATE UNIQUE INDEX IF NOT EXISTS vol_credits_one_event ON vol_credits (username, event_id)
  WHERE state = 'active' AND event_id <> '';
CREATE UNIQUE INDEX IF NOT EXISTS vol_credits_one_entry ON vol_credits (username, lower(title), date)
  WHERE state = 'active' AND event_id = '';

-- EVERY CHANGE TO A SIGN-UP OR A SETUP TAKES THE NEXT NUMBER, so the backup workbook can ask "what changed since the
-- last number you sent me" and never miss a row because somebody forgot to bump it. And the moment it took it: numbers
-- are handed out when a statement runs, not when it commits, so the workbook is only given rows whose number is old
-- enough (chg_at) that every smaller number has certainly committed — otherwise a slow write could land behind the
-- workbook's checkpoint and never be copied.
CREATE OR REPLACE FUNCTION vol_take_chg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.chg := nextval('vol_chg_seq');
  NEW.chg_at := clock_timestamp();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS vol_signups_chg ON vol_signups;
CREATE TRIGGER vol_signups_chg BEFORE INSERT OR UPDATE ON vol_signups FOR EACH ROW EXECUTE FUNCTION vol_take_chg();
DROP TRIGGER IF EXISTS vol_setups_chg ON vol_setups;
CREATE TRIGGER vol_setups_chg BEFORE INSERT OR UPDATE ON vol_setups FOR EACH ROW EXECUTE FUNCTION vol_take_chg();

-- TAKE OR CHANGE ONE PLACE. The caller (netlify/actions/volunteer.mjs) has resolved the shift against the setup it read
-- at revision p_rev and passes the two instants and the shift's capacity (NULL: no limit). Answers one row:
--   ok         written; signup_id is the row, srev the setup's sign-up revision after it
--   repeat     this person already made this press (same request key); signup_id is what it made
--   changed    the setup was saved since the caller read it; read again
--   closed     the setup is not open
--   gone       the sign-up being changed is not this person's active one any more
--   duplicate  this person already holds an overlapping place on this shift
--   full       somebody already holds the last place at some moment of [p_s, p_e); peak says how many are there
-- The lock is the setup row's, so every take and change for one event waits its turn and sees the one before it.
CREATE OR REPLACE FUNCTION vol_place(
  p_event TEXT, p_rev INTEGER, p_id TEXT, p_replace TEXT, p_role TEXT, p_role_name TEXT, p_shift TEXT, p_cap INTEGER,
  p_user TEXT, p_actor TEXT, p_date TEXT, p_start TEXT, p_end_date TEXT, p_end TEXT,
  p_s TIMESTAMPTZ, p_e TIMESTAMPTZ, p_key TEXT)
RETURNS TABLE (status TEXT, signup_id TEXT, srev INTEGER, peak INTEGER, was JSONB)
LANGUAGE plpgsql AS $$
DECLARE
  v_state TEXT; v_rev INTEGER; v_srev INTEGER; v_peak INTEGER := 0; v_id TEXT; v_was JSONB := NULL;
BEGIN
  SELECT s.state, s.rev, s.srev INTO v_state, v_rev, v_srev FROM vol_setups s WHERE s.event_id = p_event FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'closed'::text, ''::text, 0, 0, NULL::jsonb; RETURN;
  END IF;
  IF p_key <> '' THEN
    SELECT g.id INTO v_id FROM vol_signups g WHERE g.username = p_user AND g.request_key = p_key;
    IF FOUND THEN
      RETURN QUERY SELECT 'repeat'::text, v_id, v_srev, 0, NULL::jsonb; RETURN;
    END IF;
  END IF;
  IF v_rev <> p_rev THEN
    RETURN QUERY SELECT 'changed'::text, ''::text, v_srev, 0, NULL::jsonb; RETURN;
  END IF;
  IF v_state <> 'open' THEN
    RETURN QUERY SELECT 'closed'::text, ''::text, v_srev, 0, NULL::jsonb; RETURN;
  END IF;
  IF p_replace <> '' THEN
    SELECT jsonb_build_object('roleId', g.role_id, 'shiftId', g.shift_id, 'roleName', g.role_name, 'date', g.date,
                              'start', g.start_time, 'endDate', g.end_date, 'end', g.end_time,
                              'startsAt', g.starts_at, 'endsAt', g.ends_at)
      INTO v_was FROM vol_signups g
     WHERE g.id = p_replace AND g.event_id = p_event AND g.username = p_user AND g.status = 'active';
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'gone'::text, ''::text, v_srev, 0, NULL::jsonb; RETURN;
    END IF;
  END IF;
  PERFORM 1 FROM vol_signups g
   WHERE g.event_id = p_event AND g.shift_id = p_shift AND g.username = p_user AND g.status = 'active'
     AND g.id <> p_replace AND g.starts_at < p_e AND g.ends_at > p_s;
  IF FOUND THEN
    RETURN QUERY SELECT 'duplicate'::text, ''::text, v_srev, 0, NULL::jsonb; RETURN;
  END IF;
  IF p_cap IS NOT NULL THEN
    SELECT COALESCE(MAX(n), 0) INTO v_peak FROM (
      SELECT (SELECT COUNT(*) FROM vol_signups g
               WHERE g.event_id = p_event AND g.shift_id = p_shift AND g.status = 'active' AND g.id <> p_replace
                 AND g.starts_at <= t.at AND g.ends_at > t.at)::int AS n
        FROM (SELECT p_s AS at
              UNION
              SELECT g.starts_at FROM vol_signups g
               WHERE g.event_id = p_event AND g.shift_id = p_shift AND g.status = 'active' AND g.id <> p_replace
                 AND g.starts_at > p_s AND g.starts_at < p_e) AS t) AS q;
    IF v_peak >= p_cap THEN
      RETURN QUERY SELECT 'full'::text, ''::text, v_srev, v_peak, NULL::jsonb; RETURN;
    END IF;
  END IF;
  IF p_replace <> '' THEN
    UPDATE vol_signups
       SET role_id = p_role, role_name = p_role_name, shift_id = p_shift, date = p_date, start_time = p_start,
           end_date = p_end_date, end_time = p_end, starts_at = p_s, ends_at = p_e,
           timed_at = CASE WHEN starts_at = p_s THEN timed_at ELSE NOW() END,
           updated_by = p_actor, updated_at = NOW()
     WHERE id = p_replace;
    v_id := p_replace;
  ELSE
    INSERT INTO vol_signups (id, event_id, role_id, role_name, shift_id, username, date, start_time, end_date, end_time,
                             starts_at, ends_at, request_key, created_by, updated_by)
    VALUES (p_id, p_event, p_role, p_role_name, p_shift, p_user, p_date, p_start, p_end_date, p_end,
            p_s, p_e, p_key, p_actor, p_actor);
    v_id := p_id;
  END IF;
  UPDATE vol_setups s SET srev = s.srev + 1 WHERE s.event_id = p_event RETURNING s.srev INTO v_srev;
  RETURN QUERY SELECT 'ok'::text, v_id, v_srev, v_peak, v_was;
END;
$$;

-- THE OUTBOX. The kinds first: 026 wrote its CHECK inline, so Postgres named it; whatever it is called, a CHECK on
-- mail_outbox that names `kind` is replaced by one that knows all eight.
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'mail_outbox'::regclass AND contype = 'c' AND conname <> 'mail_outbox_kind_known'
              AND pg_get_constraintdef(oid) LIKE '%kind%' AND pg_get_constraintdef(oid) LIKE '%welcome%' LOOP
    EXECUTE format('ALTER TABLE mail_outbox DROP CONSTRAINT %I', c.conname);
  END LOOP;
END;
$$;
ALTER TABLE mail_outbox DROP CONSTRAINT IF EXISTS mail_outbox_kind_known;
ALTER TABLE mail_outbox ADD CONSTRAINT mail_outbox_kind_known
  CHECK (kind IN ('welcome', 'announce', 'test', 'vol_confirm', 'vol_change', 'vol_cancel', 'vol_remind', 'vol_message'));

ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS ref_event  TEXT  NOT NULL DEFAULT '';
ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS ref_signup TEXT  NOT NULL DEFAULT '';
ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS meta       JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE mail_outbox ADD COLUMN IF NOT EXISTS dedupe_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS mail_outbox_dedupe_idx ON mail_outbox (dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS mail_outbox_ref_event_idx ON mail_outbox (ref_event) WHERE ref_event <> '';
CREATE INDEX IF NOT EXISTS mail_outbox_ref_signup_idx ON mail_outbox (ref_signup) WHERE ref_signup <> '';

-- 026's one-open-email rule, narrowed to the two kinds it was written for. Same name, so 026's IF NOT EXISTS is a no-op
-- on a replay and cannot rebuild the wider index over rows it would refuse.
DROP INDEX IF EXISTS mail_outbox_one_open_idx;
CREATE UNIQUE INDEX mail_outbox_one_open_idx ON mail_outbox (username, kind)
  WHERE state IN ('pending', 'approved', 'sending', 'failed') AND kind IN ('welcome', 'announce');
