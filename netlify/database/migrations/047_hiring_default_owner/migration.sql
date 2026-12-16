-- 047_hiring_default_owner -- a default owner for each hiring form's new answers
-- (HIRING-DEFAULT-OWNER).
--
-- One row per hiring form holds the username new answers on that form take as their owner.
-- The row is kept even when that person can no longer read the form: the name stays so the
-- setting can say why it is not applied, and the code that files a new answer checks the
-- person again at that moment (netlify/actions/publicsite.mjs). No person foreign key, for
-- the same reason: removing an account must not silently clear the setting. Who may be
-- named is decided by the code, by the same rule as an answer's Owner picker.
--
-- The change itself is versioned and reasoned with the cycle settings: the 'default'
-- branch of hiring_cycle_change below shares hiring_cycle_state's version and writes
-- hiring_cycle_history through netlify/lib/hiring.mjs, as 'save' and 'activate' do.
--
-- Additive. Rollback: netlify/database/rollbacks/047_hiring_default_owner.sql. IF NOT
-- EXISTS throughout, so a second run changes nothing.

CREATE TABLE IF NOT EXISTS hiring_form_defaults (
  form TEXT PRIMARY KEY CHECK (form IN ('staff-application','volunteer-application','recommendation-letter')),
  owner TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT ''
);

CREATE OR REPLACE FUNCTION hiring_cycle_change(op TEXT,data JSONB,actor TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE state_version INTEGER; next_version INTEGER; at_time TIMESTAMPTZ; cycle TEXT;
        label_text TEXT; reason_text TEXT; old_data JSONB; new_data JSONB; row_data public_form_submissions%ROWTYPE;
        forms TEXT[]; each_form TEXT; window_id TEXT; form_text TEXT; owner_text TEXT;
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
  ELSIF op='default' THEN
    form_text := COALESCE(data->>'form','');
    IF form_text NOT IN ('staff-application','volunteer-application','recommendation-letter') THEN
      RETURN jsonb_build_object('ok',FALSE,'problem','form');
    END IF;
    owner_text := trim(lower(COALESCE(data->>'owner','')));
    IF length(owner_text)>320 THEN RETURN jsonb_build_object('ok',FALSE,'problem','owner'); END IF;
    SELECT jsonb_build_object('form',form,'owner',owner) INTO old_data FROM hiring_form_defaults WHERE form=form_text;
    old_data := COALESCE(old_data,jsonb_build_object('form',form_text,'owner',''));
    INSERT INTO hiring_form_defaults(form,owner,updated_at,updated_by) VALUES(form_text,owner_text,at_time,actor)
      ON CONFLICT(form) DO UPDATE SET owner=EXCLUDED.owner,updated_at=at_time,updated_by=actor;
    cycle := form_text;
    new_data := jsonb_build_object('form',form_text,'owner',owner_text);
  ELSE RETURN jsonb_build_object('ok',FALSE,'problem','operation');
  END IF;
  UPDATE hiring_cycle_state SET version=next_version,updated_at=at_time WHERE id=TRUE;
  RETURN jsonb_build_object('ok',TRUE,'target',COALESCE(cycle,'hiring'),'version',next_version,
    'previous',COALESCE(old_data,'{}'::jsonb),'next',new_data);
END;
$$;
