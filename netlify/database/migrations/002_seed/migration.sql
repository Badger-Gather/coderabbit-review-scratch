-- Badger SPILL — starting configuration. 2026-10-07.
--
-- Every value here is a safe default an operator can change in the portal. Nothing here turns
-- on intake or sending: both start OFF and need the documented enablement (docs/EMAIL-ENABLEMENT.md).
-- ON CONFLICT DO NOTHING throughout, so re-running never overwrites a value someone has changed.

-- Deadline policy v1 — the owner's decided durations (OVERNIGHT-PROMPT §6): 12 hours to decide
-- from offer dispatch; 24 / 36 overnight / 48 Finals hours to respond from acceptance; overnight is
-- midnight up to (not including) 08:00 in America/Chicago.
INSERT INTO deadline_policies (version, decision_hours, standard_hours, overnight_hours, finals_hours,
                               overnight_start, overnight_end, time_zone, note)
VALUES (1, 12, 24, 36, 48, 0, 8, 'America/Chicago', 'Owner decision, 2026-10-07')
ON CONFLICT (version) DO NOTHING;

-- Display-ID formats. The live SPILL sequence and SSID counter are re-seeded from the workbooks
-- during migration (ops/migration/README.md) — these starting values are for a fresh database only.
INSERT INTO id_sequences (name, format, next_value) VALUES
  ('spill',    'SPILL-{0000}', 1),
  ('practice', 'PRAC-{0000}',  1),
  ('ssid',     '#{0000}',      1001)
ON CONFLICT (name) DO NOTHING;

-- The current program year. Rollover is an explicit Membership action and is blocked while any
-- SPILL is open (the existing conservative gate).
INSERT INTO program_years (label, starts_at, is_current)
SELECT '2026-27', TIMESTAMPTZ '2026-07-01 00:00:00 America/Chicago', TRUE
WHERE NOT EXISTS (SELECT 1 FROM program_years);

INSERT INTO settings (key, value) VALUES
  ('program.mode',                    '"standard"'),
  ('intake.enabled',                  'false'),
  ('intake.min_length',               '20'),
  ('intake.max_length',               '5000'),
  ('matching.initial_offers',         '5'),
  ('matching.required_responses',     '3'),
  ('matching.minimum_topic_score',    '1'),
  ('matching.max_open_assignments',   '0'),
  ('deadlines.policy_version',        '1'),
  ('reminders',                       '{"decision_before_hours":4,"response_before_hours":6}'),
  ('mail.mode',                       '"paused"'),
  ('mail.test_recipients',            '[]'),
  ('mail.sender',                     '{"address":"spill@badgersupports.org","name":"Badger SPILL","plus_addressing":false}'),
  ('offers.include_message_in_email', 'true'),
  ('recipient.invitation_days',       '30'),
  ('recipient.session_minutes',       '120'),
  ('recipient.link_requests_per_day', '3'),
  ('resources.max_age_days',          '14'),
  ('completion.rule',                 '"on_provider_acceptance"'),
  ('membership.new_requirements',     '{"training":true,"rrr":true,"agreement":true,"topic_form":true,"resource_form":true,"onboarding_form":true,"practice":true}'),
  ('membership.returning_requirements','{"training":true,"rrr":false,"agreement":true,"topic_form":true,"resource_form":true,"onboarding_form":false,"practice":false}'),
  ('leadership.uhs_advisors',         '[]'),
  ('leadership.soc_form_url',         '"https://cm.maxient.com/reportingform.php?UnivofWisconsinMadison=&layout_id=2"'),
  ('leadership.soc_guidance_url',     '"https://osas.wisc.edu/report-an-issue/student-of-concern-guidance/"'),
  ('leadership.uhs_consult_url',      '"https://www.uhs.wisc.edu/prevention/suicide-prevention/"'),
  ('leadership.urgent_help_url',      '"https://www.uhs.wisc.edu/call-for-help/"'),
  ('practice.default_reviewer',       'null'),
  ('topics.comfort_scores',           '{"Very Comfortable":2,"Somewhat Comfortable":1,"Not Comfortable":0}')
ON CONFLICT (key) DO NOTHING;

-- Content scopes start empty: every value is the default in site/shared/registry.mjs until an
-- editor publishes an override.
INSERT INTO content_versions (scope, version, data, source, note) VALUES
  ('site',  1, '{}'::jsonb, 'seed', 'Defaults from site/shared/registry.mjs'),
  ('theme', 1, '{}'::jsonb, 'seed', 'Defaults from site/shared/theme.mjs'),
  ('email', 1, '{}'::jsonb, 'seed', 'Defaults from site/shared/email-templates.mjs')
ON CONFLICT (scope, version) DO NOTHING;
INSERT INTO content_heads (scope, version) VALUES ('site', 1), ('theme', 1), ('email', 1)
ON CONFLICT (scope) DO NOTHING;

-- The owner's starter practice scenario (OVERNIGHT-PROMPT §7). Fictional; editable; versioned.
INSERT INTO practice_scenarios (slug, title)
VALUES ('adjusting-to-college', 'Adjusting to college and feeling disconnected')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO practice_scenario_versions (scenario_id, version, title, body, intro, topics, published)
SELECT s.id, 1, 'Adjusting to college and feeling disconnected',
E'I’ve been having a really hard time adjusting to college. I thought I’d be making a lot more friends with there being so many new people, but it feels like no one is really sticking around. Everyone else seems to already be in their own group, and I’m just kind of on the outside.\n\nI’ve tried going to some events, but I just end up feeling awkward and leaving early. Sometimes I see people from my classes hanging out, and it makes me feel like I’m missing out on the “college experience” like everyone else.\n\nLately, I’ve also been hanging out by myself a lot more than usual. I’ll go back to my room after class and just stay there, watching tv or doing homework, for the rest of the night. I’ve thought about reaching out to this old friend from high school, but then I start getting overwhelmed and wonder if they actually want to hang out with me or if I would just be bothering them.\n\nI know college is supposed to take some time to adjust to, but I feel like I’ve been trying and trying and nothing is happening. I don’t really know what to do anymore.',
E'You have been assigned a Practice SPILL! This is a chance to apply the virtual peer support skills we practiced in training before responding to a SPILL. If your response needs improvement, you will receive specific feedback to implement. Please review the practice SPILL and either accept or decline it by {{decision_due_local}}. {{response_deadline_instructions}} Once your practice response is approved, your remaining onboarding requirements are complete, and Membership approves your activation, you will receive an email confirming you’re a registered Student Supporter!',
'{}', TRUE
FROM practice_scenarios s
WHERE s.slug = 'adjusting-to-college'
  AND NOT EXISTS (SELECT 1 FROM practice_scenario_versions v WHERE v.scenario_id = s.id);

INSERT INTO spill_schema (id, version) VALUES (1, 2)
  ON CONFLICT (id) DO UPDATE SET version = GREATEST(spill_schema.version, EXCLUDED.version);
