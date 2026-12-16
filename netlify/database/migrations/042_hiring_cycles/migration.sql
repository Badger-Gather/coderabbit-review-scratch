-- Cycles classify hiring intake. They do not open a public form or approve an applicant.
-- Existing submissions remain unassigned; only a new insert is classified by its accepted time.
CREATE TABLE IF NOT EXISTS hiring_cycles (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hiring_cycle_state (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO hiring_cycle_state(id) VALUES(TRUE) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS hiring_intake_windows (
  id TEXT PRIMARY KEY,
  cycle_id TEXT NOT NULL REFERENCES hiring_cycles(id),
  form TEXT NOT NULL CHECK (form IN ('staff-application','volunteer-application','recommendation-letter')),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS hiring_intake_one_open ON hiring_intake_windows(form) WHERE ends_at IS NULL;
CREATE INDEX IF NOT EXISTS hiring_intake_time ON hiring_intake_windows(form,starts_at,ends_at);
CREATE TABLE IF NOT EXISTS hiring_cycle_history (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  version INTEGER NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  previous JSONB NOT NULL DEFAULT '{}'::jsonb,
  next JSONB NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS cycle_id TEXT REFERENCES hiring_cycles(id);
ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS context JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public_form_submissions ADD COLUMN IF NOT EXISTS cycle_source TEXT NOT NULL DEFAULT 'unassigned';
CREATE INDEX IF NOT EXISTS public_form_cycle_queue ON public_form_submissions(cycle_id,form,status,received_at);

-- One row serializes configuration and classification. A delayed retry is classified by
-- signed received_at, never arrival time, and ON CONFLICT preserves the first stored cycle.
CREATE OR REPLACE FUNCTION public_form_hiring_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE matches INTEGER; chosen TEXT;
BEGIN
  IF NEW.form NOT IN ('staff-application','volunteer-application','recommendation-letter') THEN RETURN NEW; END IF;
  PERFORM id FROM hiring_cycle_state WHERE id=TRUE FOR SHARE;
  IF NEW.form='recommendation-letter' AND NEW.context ? 'hiringCycleId' THEN
    SELECT id INTO chosen FROM hiring_cycles WHERE id=NEW.context->>'hiringCycleId';
    NEW.cycle_id := chosen;
    NEW.cycle_source := CASE WHEN chosen IS NOT NULL THEN 'link' ELSE 'unassigned' END;
    RETURN NEW;
  END IF;
  SELECT count(*), min(cycle_id) INTO matches,chosen FROM hiring_intake_windows
   WHERE form=NEW.form AND starts_at <= NEW.received_at AND (ends_at IS NULL OR NEW.received_at < ends_at);
  NEW.cycle_id := CASE WHEN matches=1 THEN chosen ELSE NULL END;
  NEW.cycle_source := CASE WHEN matches=1 THEN 'window' ELSE 'unassigned' END;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS public_form_hiring_cycle ON public_form_submissions;
CREATE TRIGGER public_form_hiring_cycle BEFORE INSERT ON public_form_submissions
 FOR EACH ROW EXECUTE FUNCTION public_form_hiring_cycle();

-- Every new person-to-letter link has two assigned, equal cycles. Lock both endpoints before
-- checking; reassignment also locks these rows, so an overlapping move cannot create a mixed pair.
CREATE OR REPLACE FUNCTION public_letter_cycle_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE letter_cycle TEXT; application_cycle TEXT;
BEGIN
  PERFORM id FROM hiring_cycle_state WHERE id=TRUE FOR UPDATE;
  PERFORM ref FROM public_form_submissions WHERE ref IN (NEW.letter_ref,NEW.application_ref) ORDER BY ref FOR UPDATE;
  SELECT cycle_id INTO letter_cycle FROM public_form_submissions WHERE ref=NEW.letter_ref;
  SELECT cycle_id INTO application_cycle FROM public_form_submissions WHERE ref=NEW.application_ref;
  IF letter_cycle IS NULL OR application_cycle IS NULL OR letter_cycle<>application_cycle THEN
    RAISE EXCEPTION 'hiring.cycle-mismatch' USING ERRCODE='P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS public_letter_cycle_guard ON public_form_letter_links;
CREATE TRIGGER public_letter_cycle_guard BEFORE INSERT OR UPDATE OF letter_ref, application_ref ON public_form_letter_links
 FOR EACH ROW EXECUTE FUNCTION public_letter_cycle_guard();

-- Existing confirmed links are retained. Moving a linked record requires its peers already
-- to belong to the destination cycle; nothing silently removes or moves another record.
CREATE OR REPLACE FUNCTION public_cycle_move_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE peer TEXT; other_cycle TEXT;
BEGIN
  IF OLD.cycle_id IS NOT DISTINCT FROM NEW.cycle_id THEN RETURN NEW; END IF;
  FOR peer IN SELECT CASE WHEN letter_ref=NEW.ref THEN application_ref ELSE letter_ref END
    FROM public_form_letter_links WHERE letter_ref=NEW.ref OR application_ref=NEW.ref ORDER BY 1
  LOOP
    SELECT cycle_id INTO other_cycle FROM public_form_submissions WHERE ref=peer FOR UPDATE;
    IF other_cycle IS DISTINCT FROM NEW.cycle_id THEN
      RAISE EXCEPTION 'hiring.cycle-linked' USING ERRCODE='P0001';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS public_cycle_move_guard ON public_form_submissions;
CREATE TRIGGER public_cycle_move_guard BEFORE UPDATE OF cycle_id ON public_form_submissions
 FOR EACH ROW EXECUTE FUNCTION public_cycle_move_guard();

-- The HTTP database adapter runs each statement separately. These routines hold their locks
-- and make the entire business change within the caller's one SQL statement.
CREATE OR REPLACE FUNCTION hiring_cycle_change(op TEXT,data JSONB,actor TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE state_version INTEGER; next_version INTEGER; at_time TIMESTAMPTZ; cycle TEXT;
        label_text TEXT; reason_text TEXT; old_data JSONB; new_data JSONB; row_data public_form_submissions%ROWTYPE;
        forms TEXT[]; each_form TEXT; window_id TEXT;
BEGIN
  reason_text := trim(COALESCE(data->>'reason',''));
  IF length(reason_text)=0 OR length(reason_text)>300 THEN RETURN jsonb_build_object('ok',FALSE,'problem','reason'); END IF;
  cycle := NULLIF(COALESCE(data->>'cycleId',''),'');
  IF op='assign' THEN
    PERFORM id FROM hiring_cycle_state WHERE id=TRUE FOR UPDATE;
    SELECT * INTO row_data FROM public_form_submissions WHERE ref=data->>'ref' FOR UPDATE;
    IF NOT FOUND OR row_data.form NOT IN ('staff-application','volunteer-application','recommendation-letter') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','missing');
    END IF;
    IF row_data.updated_at::text IS DISTINCT FROM data->>'stamp' THEN RETURN jsonb_build_object('ok',FALSE,'problem','answer-stale'); END IF;
    IF cycle IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hiring_cycles WHERE id=cycle) THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
    old_data := jsonb_build_object('cycleId',COALESCE(row_data.cycle_id,''));
    BEGIN
      UPDATE public_form_submissions SET cycle_id=cycle,cycle_source='manual',updated_at=clock_timestamp() WHERE ref=row_data.ref;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN RETURN jsonb_build_object('ok',FALSE,'problem','linked'); END;
    SELECT version INTO state_version FROM hiring_cycle_state WHERE id=TRUE;
    RETURN jsonb_build_object('ok',TRUE,'target',row_data.ref,'version',state_version,'previous',old_data,
      'next',jsonb_build_object('cycleId',COALESCE(cycle,'')));
  END IF;
  SELECT version INTO state_version FROM hiring_cycle_state WHERE id=TRUE FOR UPDATE;
  IF state_version IS DISTINCT FROM (data->>'expectedVersion')::integer THEN RETURN jsonb_build_object('ok',FALSE,'problem','stale'); END IF;
  next_version := state_version+1;
  at_time := clock_timestamp();
  IF op='save' THEN
    label_text := trim(COALESCE(data->>'label',''));
    IF length(label_text)=0 OR length(label_text)>120 OR cycle IS NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','label'); END IF;
    SELECT jsonb_build_object('label',label) INTO old_data FROM hiring_cycles WHERE id=cycle;
    IF COALESCE((data->>'create')::boolean,FALSE) THEN
      IF old_data IS NOT NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
      INSERT INTO hiring_cycles(id,label,created_at,created_by,updated_at,updated_by) VALUES(cycle,label_text,at_time,actor,at_time,actor);
    ELSE
      IF old_data IS NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
      UPDATE hiring_cycles SET label=label_text,updated_at=at_time,updated_by=actor WHERE id=cycle;
    END IF;
    new_data := jsonb_build_object('label',label_text);
  ELSIF op='activate' THEN
    IF COALESCE((data->>'createCycle')::boolean,FALSE) THEN
      label_text := trim(COALESCE(data->>'label',''));
      IF length(label_text)=0 OR length(label_text)>120 OR cycle IS NULL THEN RETURN jsonb_build_object('ok',FALSE,'problem','label'); END IF;
    END IF;
    IF cycle IS NOT NULL AND NOT COALESCE((data->>'createCycle')::boolean,FALSE) AND NOT EXISTS(SELECT 1 FROM hiring_cycles WHERE id=cycle) THEN RETURN jsonb_build_object('ok',FALSE,'problem','cycle'); END IF;
    SELECT array_agg(DISTINCT value ORDER BY value) INTO forms FROM jsonb_array_elements_text(data->'forms');
    IF COALESCE(cardinality(forms),0)=0 OR NOT forms <@ ARRAY['staff-application','volunteer-application','recommendation-letter']::text[] THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','forms');
    END IF;
    IF COALESCE((data->>'createCycle')::boolean,FALSE) THEN
      INSERT INTO hiring_cycles(id,label,created_at,created_by,updated_at,updated_by) VALUES(cycle,label_text,at_time,actor,at_time,actor);
    END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('cycleId',cycle_id,'form',form,'startsAt',starts_at)),'[]'::jsonb)
      INTO old_data FROM hiring_intake_windows WHERE form=ANY(forms) AND ends_at IS NULL;
    UPDATE hiring_intake_windows SET ends_at=at_time WHERE form=ANY(forms) AND ends_at IS NULL;
    IF cycle IS NOT NULL THEN
      FOREACH each_form IN ARRAY forms LOOP
        window_id := (data->>'windowId') || '-' || each_form;
        INSERT INTO hiring_intake_windows(id,cycle_id,form,starts_at) VALUES(window_id,cycle,each_form,at_time);
      END LOOP;
    END IF;
    new_data := jsonb_build_object('cycleId',COALESCE(cycle,''),'forms',to_jsonb(forms),'startsAt',at_time);
  ELSE RETURN jsonb_build_object('ok',FALSE,'problem','operation');
  END IF;
  UPDATE hiring_cycle_state SET version=next_version,updated_at=at_time WHERE id=TRUE;
  RETURN jsonb_build_object('ok',TRUE,'target',COALESCE(cycle,'hiring'),'version',next_version,
    'previous',COALESCE(old_data,'{}'::jsonb),'next',new_data);
END;
$$;
