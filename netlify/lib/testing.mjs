/* TESTING MODE — see every part of Badger SPILL working, on the deployed site, with nothing real
 * involved: no intranet, no email, no real SPILLer or supporter.
 *
 *   on        only while the deployment allows it (SPILL_TESTING_ALLOWED) and a master admin
 *             switched it on (testing-flag.mjs). Every page shows that it is on.
 *   email     nothing is sent to anyone it was meant for. Every message is caught in the test mailbox
 *             (test_mailbox), rendered exactly as it would have been, and marked sent so each workflow
 *             moves on as it would. The live Mail Transport is given nothing else (mail/queue.mjs, mode
 *             "captured"). A master admin may have a copy of each sent for real to one designated test
 *             recipient, through the test transport (copyForReal below), and an email a signed-in
 *             person pressed send on is also sent for real to that person's own inbox, through the
 *             live transport (presserCopyForReal below; the owner, 25 November 2026).
 *   people    "Load fictional data" adds the fictional people from ops/fixtures.mjs (coordinators,
 *             reviewers, supporters, trainees…) as account_kind 'fixture', plus fictional resources
 *             if none are published, fictional training sessions and two fictional SPILLs. A master
 *             admin can see the portal as any of them. They are matched only to test SPILLs and never
 *             reach a workbook or the intranet.
 *   SPILLs    every SPILL received while testing is on is a test SPILL (cases.is_test).
 *   applying  the Student Supporter application is open, with the deployment's configured human check (lib/captcha.mjs), and every application
 *             is a test application: its evidence is never linked to a real person, and "Load fictional
 *             data" adds three fictional applicants at different stages.
 *   off       turning it off removes the test SPILLs (and everything hanging off them), the test
 *             applications (with their answers, uploads and emails) and the test mailbox, and switches
 *             the fictional people off. Website text edits, settings and review
 *             notes stay. A non-test SPILL is never touched.
 */

import { tx } from "./db.mjs";
import { config, missingFor } from "./config.mjs";
import { SpillError, errTag } from "./errors.mjs";
import { audit } from "./audit.mjs";
import { claim, recordResult, enqueue } from "./mail/queue.mjs";
import { testTransportConfigured } from "./mail/transports.mjs";
import { COPY_KIND, PRESSER_COPY_KIND } from "./mail/test-copy.mjs";
import { getSetting, setSetting } from "./settings.mjs";
import { invalidateSharedState } from "./shared-state.mjs";
import { spoilSetting } from "./quiet.mjs";
import { testingOn } from "./testing-flag.mjs";

export { testingOn };

export function testingAllowed() { return config().testingAllowed; }

export async function requireTesting(db) {
  if (!testingAllowed()) throw new SpillError("testing.not_allowed", "development mode is not allowed on this deployment", { status: 403 });
  if (!(await testingOn(db))) throw new SpillError("testing.off", "development mode is off", { status: 409 });
}

/* Catch every queued message into the test mailbox. Safe to call any time: outside testing mode the
 * queue hands it nothing. */
export async function captureMail({ max = 50 } = {}) {
  const claimed = await tx((db) => claim(db, { max, worker: "test-mailbox", capture: true, inline: true }));
  for (const m of claimed.messages) {
    await tx(async (db) => {
      const o = (await db.query(`SELECT kind, recipient_kind, recipient_ref, render_spec FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      const box = await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test-mailbox.invalid>` });
      await copyForReal(db, o, m.id, box.rows[0].id);
      await presserCopyForReal(db, o, m.id, box.rows[0].id);
    });
  }
  return claimed.messages.length;
}

/* REAL COPIES. A master admin may have every caught email sent, too, to one designated test recipient
 * (setting testing.mail_copies_to), through the test transport (mail/transports.mjs) — only that
 * transport is given them. A copy is queued only when it could go: a test transport is configured,
 * the environment gate is on and sending isn't paused. Otherwise nothing piles up to be sent later. */
export async function copiesReady(db) {
  const mode = await getSetting(db, "mail.mode", "paused");
  return { testTransport: testTransportConfigured(), env: config().sendingEnabledEnv, paused: mode === "paused" };
}

async function copyForReal(db, original, messageId, mailboxId) {
  const to = await getSetting(db, "testing.mail_copies_to", "");
  if (!to) return;
  const ready = await copiesReady(db);
  if (!ready.testTransport || !ready.env || ready.paused) return;
  const recipients = (await getSetting(db, "mail.test_recipients", [])) || [];
  if (!recipients.some((r) => r.key === to)) return;
  await enqueue(db, { kind: COPY_KIND, dedupeKey: `${COPY_KIND}:${messageId}`, recipient: { kind: "test", ref: to }, isTest: true,
    data: { mailboxId, about: await whoItWasFor(db, original, recipients) } });
}

/* THE PRESSER'S OWN COPY (the owner, 25 November 2026): an email a signed-in person pressed send on
 * is delivered to that person's own inbox as well, through the live transport — the testing-mode
 * diversion is bypassed for this copy alone. The presser was stamped on the message when it was
 * queued (mail/queue.mjs, presserWatch): the person who pressed, or the master admin behind an
 * Act As session. No stamp — the worker, a schedule, a public form, an after-commit job — no copy:
 * the message is only caught, as before. The copy is the caught email exactly as rendered, under the
 * [Testing] note (mail/test-copy.mjs), and is not itself a test message: the live transport alone may
 * claim and report on it (mail/transports.mjs). Whether the presser's address can take it is decided
 * when the transport claims it (mail/queue.mjs, resolvePresser). The mailbox copy above is written
 * first and stands whatever happens to this copy. */
async function presserCopyForReal(db, original, messageId, mailboxId) {
  const spec = (original && original.render_spec) || {};
  const presser = typeof spec.presser === "string" && spec.presser ? spec.presser : null;
  if (!presser) return;
  const recipients = (await getSetting(db, "mail.test_recipients", [])) || [];
  await enqueue(db, { kind: PRESSER_COPY_KIND, dedupeKey: `${PRESSER_COPY_KIND}:${messageId}`, recipient: { kind: "person", ref: presser }, isTest: false,
    data: { mailboxId, about: await whoItWasFor(db, original, recipients) } });
}

/* A name for the note on a copy, never an address. */
async function whoItWasFor(db, o, recipients) {
  const one = async (sql) => (await db.query(sql, [o.recipient_ref])).rows[0] || null;
  if (o.recipient_kind === "person") { const p = await one(`SELECT name, preferred_name FROM people WHERE id::text = $1`); return p ? (p.preferred_name || p.name) : "a person who no longer has an account"; }
  if (o.recipient_kind === "subscriber") return "a recruitment subscriber";
  if (o.recipient_kind === "applicant") { const a = await one(`SELECT name FROM applicants WHERE id::text = $1`); return a ? `${a.name} (applicant)` : "an applicant"; }
  if (o.recipient_kind === "submitter") { const c = await one(`SELECT spill_id FROM cases WHERE id::text = $1`); return c ? `the SPILLer who wrote ${c.spill_id}` : "a SPILLer"; }
  const r = recipients.find((x) => x.key === o.recipient_ref);
  return r ? `${r.label} (a designated test recipient)` : "a designated test recipient";
}

export async function fictionalPeople(db) {
  return (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.intranet_roles, p.intranet_active, s.ssid FROM people p LEFT JOIN supporters s ON s.person_id = p.id
      WHERE p.account_kind = 'fixture' ORDER BY p.name`)).rows;
}

export async function status(db) {
  const n = async (sql) => Number((await db.query(sql)).rows[0].n);
  return {
    allowed: testingAllowed(), on: await testingOn(db),
    counts: {
      people: await n(`SELECT COUNT(*) AS n FROM people WHERE account_kind = 'fixture'`),
      spills: await n(`SELECT COUNT(*) AS n FROM cases WHERE is_test`),
      mail: await n(`SELECT COUNT(*) AS n FROM test_mailbox`),
      notes: await n(`SELECT COUNT(*) AS n FROM review_notes WHERE status = 'open'`),
      applicants: await n(`SELECT COUNT(*) AS n FROM applicants WHERE is_test`),
      realSpills: await n(`SELECT COUNT(*) AS n FROM cases WHERE NOT is_test`),
    },
    identityReady: missingFor("identity").length === 0,
    copies: {
      to: (await getSetting(db, "testing.mail_copies_to", "")) || "",
      recipients: ((await getSetting(db, "mail.test_recipients", [])) || []).map((r) => ({ key: r.key, label: r.label, email: r.email })),
      ...(await copiesReady(db)),
      queued: await n(`SELECT COUNT(*) AS n FROM outbound_messages WHERE kind = '${COPY_KIND}' AND status IN ('queued','claimed')`),
      sent: await n(`SELECT COUNT(*) AS n FROM outbound_messages WHERE kind = '${COPY_KIND}' AND status = 'sent'`),
    },
  };
}

/* Which designated test recipient gets a real copy of each caught email ("" for none). */
export async function setCopies(db, actor, to) {
  await requireTesting(db);
  const key = String(to || "");
  const recipients = (await getSetting(db, "mail.test_recipients", [])) || [];
  if (key && !recipients.some((r) => r.key === key)) throw new SpillError("mail.no_test_recipients", "choose a designated test recipient");
  await setSetting(db, "testing.mail_copies_to", key, { actorId: actor.personId, reason: key ? "real copies of test mail on" : "real copies of test mail off" });
  await audit(db, { actorId: actor.personId, action: "testing.copies", details: { on: !!key } });
  return { to: key };
}

/* Switch testing mode on or off. Off cleans up in the same transaction. */
export async function setTesting(db, actor, on) {
  if (!testingAllowed()) throw new SpillError("testing.not_allowed", "development mode is not allowed on this deployment", { status: 403 });
  const cur = (await db.query(`SELECT version FROM settings WHERE key = 'testing.enabled' FOR UPDATE`)).rows[0];
  const next = (cur ? Number(cur.version) : 0) + 1;
  await db.query(`INSERT INTO settings (key, value, version, updated_by, updated_at) VALUES ('testing.enabled', $1, $2, $3, NOW())
                  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, version = EXCLUDED.version, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [JSON.stringify(!!on), next, actor.personId]);
  await db.query(`INSERT INTO settings_history (key, value, version, updated_by, reason) VALUES ('testing.enabled', $1, $2, $3, $4)`,
    [JSON.stringify(!!on), next, actor.personId, on ? "development mode on" : "development mode off"]);
  // Written directly, not through setSetting: spoil the mirror itself, or the
  // public side keeps the old answer until the 09:00 rollover.
  await spoilSetting("testing.enabled", next);
  let cleared = null;
  if (!on) cleared = await clearFictional(db);
  await audit(db, { actorId: actor.personId, action: on ? "testing.on" : "testing.off", details: cleared || {} });
  // Testing on or off changes which people the Directory lists (shared-state.mjs): empty the note.
  await invalidateSharedState();
  return { on: !!on, cleared };
}

const countFixturePeople = async (db) => Number((await db.query(`SELECT COUNT(*) AS n FROM people WHERE account_kind = 'fixture'`)).rows[0].n);
const countTestCases = async (db) => Number((await db.query(`SELECT COUNT(*) AS n FROM cases WHERE is_test`)).rows[0].n);

/* The fictional load, in stages. loadFictional below runs every stage in this order in one
 * call; the Operations › Testing page drives the same stages one call at a time through
 * loadFictionalStep so it can show real progress (the Copy All Photos pattern: one bounded
 * pass a call, the page calls again while there is more). A stage reports only what it can
 * count truthfully — the records present before and after its own work — never an estimate. */

/* Fictional people, resources (only if none are published) and training sessions. */
async function loadStagePeople(db) {
  const before = await countFixturePeople(db);
  const { seedFixtures } = await import("../../ops/fixtures.mjs");
  const hadResources = Number((await db.query(`SELECT COUNT(*) AS n FROM resource_items WHERE status = 'published'`)).rows[0].n) > 0;
  await seedFixtures(db, { withResources: !hadResources });
  const marked = await db.query(`UPDATE people SET account_kind = 'fixture' WHERE intranet_subject LIKE 'sub_fx_%' AND account_kind <> 'fixture' RETURNING id`);
  /* A switch-off stands every fictional person down (account off, marked removed), and the
   * base fixtures come back through seedFixtures above — but a person a scenario created
   * (SC-28's two trainees, SC-30's supporter, the gaps library's people) is created only
   * when absent, so one who already stands would stay stood down and the first scenario
   * to use them would refuse them. The load restores every fictional person's standing,
   * as it does for the base fixtures; the scenario builds run after this stage and set
   * their own premises. Real accounts are never fixture-marked, so none is touched. */
  await db.query(`UPDATE people SET intranet_active = TRUE, removed_from_spill = FALSE, updated_at = NOW()
                   WHERE account_kind = 'fixture' AND (NOT intranet_active OR removed_from_spill)`);
  /* The away ranges a scenario seeds are anchored to the week of the load that
   * seeded them (SC-34's range for Emery, SC-30's for Wren and Charlie), and the
   * matching check refuses an offer whose deadline window overlaps one. A range
   * left standing by an earlier load — or landed mid-walk by another load's
   * build — refuses offers this walk makes before the owning scenario's turn
   * comes: SC-17's offers to Emery stopped a load on 25 November 2026. The
   * builds re-seed the ranges their premises need later in the walk, in build
   * order, exactly as on a from-empty load, so the load starts every fictional
   * person with none. Only fictional people's ranges go; a real person's away
   * dates are never touched. */
  await db.query(`DELETE FROM away_dates WHERE person_id IN (SELECT id FROM people WHERE account_kind = 'fixture')`);
  /* Practice SPILL is Admin-only (the owner's ruling, 24 November 2026): a practice reviewer must
   * hold SPILL Admin standing, and the scenario library sends and reviews practice as the fictional
   * Response Coordinator, Jordan Rivera. The fictional world therefore carries Jordan with the
   * confirmed SPILL Admin label — the standing a reviewing coordinator holds — so the practice
   * scenarios can load. The grant is the load's own repair, restated on every load (a re-seed of
   * the base fixtures syncs Jordan's labels back first), and it touches no real account: only the
   * fixture row is named. */
  await db.query(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin')
                   WHERE lower(email) = 'jordan.rivera@example.org' AND account_kind = 'fixture'
                     AND NOT ('SPILL Admin' = ANY(COALESCE(intranet_roles, '{}')))`);
  await db.query(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note)
                   SELECT id, 'spill_admin', 'confirmed', NOW(), 'fictional' FROM people
                    WHERE lower(email) = 'jordan.rivera@example.org' AND account_kind = 'fixture'
                   ON CONFLICT (person_id, role) DO UPDATE SET status = 'confirmed', decided_at = NOW(), note = 'fictional'`);
  const { seedFictionalTraining } = await import("./domain/training.mjs");
  await seedFictionalTraining(db);
  const people = await countFixturePeople(db);
  return { people, created: people - before, marked: marked.rows.length, resources: !hadResources };
}

/* Three fictional applicants at different stages. The count is the seed's own: how many it added. */
async function loadStageApplicants(db) {
  const { seedFictionalApplicants } = await import("../../ops/fixtures.mjs");
  return { applicants: await seedFictionalApplicants(db) };
}

/* The two long-standing fictional SPILLs. They need the identity keys (a SPILL cannot be
 * received without them); without them this stage adds nothing and says so. */
async function loadStageSpills(db) {
  if (missingFor("identity").length !== 0) return { spills: 0, identityReady: false };
  const { FICTIONAL_SPILLER, FICTIONAL_SPILLER_2, FICTIONAL_MESSAGE } = await import("../../ops/fixtures.mjs");
  const { recordIntake } = await import("./domain/cases.mjs");
  const second = "My roommate is genuinely a nice person but living with her is driving me insane. Everything turns into a passive aggressive comment and now we barely talk unless it's about something in our room. We were supposed to live together next year too and I don't know how to tell her I don't want to anymore.";
  let spills = 0;
  for (const [address, message] of [[FICTIONAL_SPILLER, FICTIONAL_MESSAGE], [FICTIONAL_SPILLER_2, second]]) {
    // Loading twice adds nothing twice: a test SPILL skips the intake dedupe on purpose, so
    // the load itself checks whether this exact fictional SPILL is already here.
    const exists = (await db.query(
      `SELECT 1 FROM cases c JOIN case_messages m ON m.case_id = c.id AND m.kind = 'original' WHERE c.is_test AND m.body = $1 LIMIT 1`, [message])).rows.length;
    if (exists) continue;
    const r = await recordIntake(db, { address, message, nonce: null, isTest: true });
    if (!r.duplicate) spills++;
  }
  return { spills, identityReady: true };
}

/* One scenario of the library (ops/scenarios.mjs), with the test SPILLs and fictional people
 * that one scenario added, counted around its own build. */
async function loadStageScenarios(db, from) {
  if (missingFor("identity").length !== 0) return { done: 0, total: 0, loaded: 0, more: false, cases: 0, people: 0, identityReady: false };
  const { loadScenariosStep } = await import("../../ops/scenarios.mjs");
  const casesBefore = await countTestCases(db);
  const peopleBefore = await countFixturePeople(db);
  const step = await loadScenariosStep(db, { from, count: 1 });
  return { ...step, cases: (await countTestCases(db)) - casesBefore, people: (await countFixturePeople(db)) - peopleBefore, identityReady: true };
}

/* One load at a time. A load is a walk of many calls, and two walks at once heal
 * and build over each other: on 25 November 2026 one walk's SC-34 build landed
 * its away range in the middle of another walk's offers and stopped it, and two
 * walks building the same scenario at once seeded it twice. A run claims the
 * load with the token its page minted for the run; a step carrying another
 * run's token while the claim is fresh is refused, and the claim goes stale
 * after three minutes without a step, so a tab closed mid-load never locks the
 * load for good. A caller that passes no token (the test suites, a script)
 * takes no claim — it is the only load it runs. The claim is machinery, not a
 * setting a person edits, so it is written directly, as the switch writes its
 * own row in setTesting above. */
const LOAD_CLAIM_KEY = "testing.load_claim";
const LOAD_CLAIM_STALE_MS = 3 * 60 * 1000;

async function readLoadClaim(db) {
  const v = await getSetting(db, LOAD_CLAIM_KEY, null);
  return v && typeof v === "object" && typeof v.token === "string" && typeof v.at === "number" ? v : null;
}

async function claimLoad(db, token, actorId) {
  if (!token) return;
  // One statement, so the check and the take cannot interleave: the update only
  // lands when the row is this run's own claim or the held claim is stale, and
  // a concurrent claim blocks on the row, then re-reads the winner's token.
  const now = Date.now();
  const r = await db.query(
    `INSERT INTO settings (key, value, version, updated_by) VALUES ($1, $2::jsonb, 1, $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     WHERE (settings.value->>'token') = $4 OR COALESCE((settings.value->>'at')::bigint, 0) < $5
     RETURNING key`,
    [LOAD_CLAIM_KEY, JSON.stringify({ token, at: now }), actorId || null, token, now - LOAD_CLAIM_STALE_MS]
  );
  if (!r.rows.length) throw new SpillError("testing.load_busy", "another fictional load is already running");
}

async function releaseLoad(db, token) {
  if (!token) return;
  try {
    const held = await readLoadClaim(db);
    if (held && held.token === token) await db.query(`DELETE FROM settings WHERE key = $1`, [LOAD_CLAIM_KEY]);
  } catch (e) {
    // Releasing is housekeeping: a failure here must never mask the load's own
    // result. A claim that is never released goes stale on its own.
    console.error("load claim release failed:", errTag(e));
  }
}

/* One stage of the fictional load, for the Testing page's progress run. `stage` is "people",
 * "applicants", "spills" or "scenarios" (with `from`, the scenario index to resume at). The
 * page adds the stages' counts up for its completion line; a stage that fails stops the run
 * and the page shows the error — the stages before it stay loaded, and loading again resumes
 * where it stopped because every stage skips what is already here. A run that carries a
 * load token (the page mints one per run) holds the load claim from its first stage to
 * its last: the claim is released when the scenario stage reports no more, or when a
 * stage fails, so the next press starts a fresh run rather than waiting out a dead one. */
export async function loadFictionalStep(db, actor, stage, from = 0, loadToken = null) {
  await requireTesting(db);
  await claimLoad(db, loadToken, actor && actor.personId);
  try {
    if (stage === "people") return { stage, ...(await loadStagePeople(db)) };
    if (stage === "applicants") return { stage, ...(await loadStageApplicants(db)) };
    if (stage === "spills") return { stage, ...(await loadStageSpills(db)) };
    if (stage === "scenarios") {
      const out = { stage, ...(await loadStageScenarios(db, from)) };
      if (!out.more) await releaseLoad(db, loadToken);
      return out;
    }
    throw new SpillError("request.invalid", "unknown load stage");
  } catch (e) {
    await releaseLoad(db, loadToken);
    throw e;
  }
}

/* The whole fictional load in one call: every stage above, in the same order. Alongside the
 * long-standing counts (people is the fictional people now present; spills the two base
 * SPILLs this call added; scenarios the library's size), `created` reports what this call
 * actually added — new fictional people, new test SPILLs (base and scenario alike) and
 * newly seeded scenarios — counted before and after the load itself. */
export async function loadFictional(db, actor) {
  await requireTesting(db);
  /* The one-call load claims the load for its whole run, as a page-driven run
   * does stage by stage: a load pressed while this one runs is refused, not
   * interleaved with it. */
  const loadToken = `single-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await claimLoad(db, loadToken, actor && actor.personId);
  try {
  const peopleBefore = await countFixturePeople(db);
  const casesBefore = await countTestCases(db);
  const p = await loadStagePeople(db);
  const a = await loadStageApplicants(db);
  const s = await loadStageSpills(db);
  let scenarios = 0;
  let scenariosLoaded = 0;
  if (missingFor("identity").length === 0) {
    // The walk in the same steps the page takes, so the claim is refreshed as
    // it goes: a one-call load that outlasts the staleness window must not be
    // displaced mid-walk by a second press.
    const { loadScenariosStep, BUILD_ORDER } = await import("../../ops/scenarios.mjs");
    scenarios = BUILD_ORDER.length;
    for (let from = 0; ;) {
      await claimLoad(db, loadToken, actor && actor.personId);
      const step = await loadScenariosStep(db, { from, count: 5 });
      scenariosLoaded += step.loaded;
      if (!step.more) break;
      from = step.done;
    }
  }
  /* The tutorial recorder (ops/tutorial-scenes.mjs) walks a fictional trainee through a whole
   * practice SPILL — sent by the coordinator, then accepted and written by the trainee — and
   * Practice SPILL is Admin-only (the owner's ruling, 24 November 2026), so the trainee side of
   * that walk can only be run by a trainee holding SPILL Admin standing. The fictional world
   * therefore carries the recorder's trainee, Sofia Marino, with the confirmed SPILL Admin label,
   * the same repair as Jordan's in the people stage above, restated on every load; it runs after
   * the scenario walk because the scenarios are what create the trainee. It touches no real
   * account: only the fixture row is named. */
  await db.query(`UPDATE people SET intranet_roles = array_append(intranet_roles, 'SPILL Admin')
                   WHERE lower(email) = 'sofia.marino@example.org' AND account_kind = 'fixture'
                     AND NOT ('SPILL Admin' = ANY(COALESCE(intranet_roles, '{}')))`);
  await db.query(`INSERT INTO role_confirmations (person_id, role, status, decided_at, note)
                   SELECT id, 'spill_admin', 'confirmed', NOW(), 'fictional' FROM people
                    WHERE lower(email) = 'sofia.marino@example.org' AND account_kind = 'fixture'
                   ON CONFLICT (person_id, role) DO UPDATE SET status = 'confirmed', decided_at = NOW(), note = 'fictional'`);
  const people = await countFixturePeople(db);
  await audit(db, { actorId: actor.personId, action: "testing.load", details: { people: p.marked, spills: s.spills, resources: p.resources, applicants: a.applicants, scenarios } });
  // The fictional people join the Directory while testing is on (shared-state.mjs): empty the note.
  await invalidateSharedState();
  return { people, spills: s.spills, resources: p.resources, applicants: a.applicants, scenarios,
    created: { people: people - peopleBefore, cases: (await countTestCases(db)) - casesBefore, scenarios: scenariosLoaded, applicants: a.applicants } };
  } finally { await releaseLoad(db, loadToken); }
}

/* The scenario catalogue for Operations › Testing (Set 2): every scenario in the registry
 * (ops/scenarios.mjs), its definition, and its live state — whether it is loaded, the seeded
 * case's current status, a deep link to the case view, and the fictional person to see it as.
 * The primary case is the last one the scenario seeded (SC-13's two earlier declines live on
 * their own cases; the scenario's own case is seeded last). Act As names, in order: the
 * leadership reviewer on the case, the first assignee when the primary view is a Student
 * Supporter's, else the first active fictional person holding the primary view-as role. */
export async function catalogue(db) {
  const { SCENARIOS, scenarioCaseIds, scenarioLive } = await import("../../ops/scenarios.mjs");
  const people = await fictionalPeople(db);
  const active = people.filter((p) => p.intranet_active);
  const byRole = (role) => active.find((p) => (p.intranet_roles || []).some((r) => String(r).includes(role))) || null;
  const byEmail = async (email) => {
    if (!email) return null;
    const row = (await db.query(`SELECT id, name FROM people WHERE lower(email) = $1 AND account_kind = 'fixture'`, [email])).rows[0];
    return row ? { personId: row.id, name: row.name } : null;
  };
  // Open review notes (Set 4, N8): a row surfaces how many open notes were left on its
  // scenario's screens. Notes record the page and view they were written on, and the match
  // is by the scenario's own screens — a case scenario's cases, a non-case scenario's deep
  // link. Guided rows name public and shared screens, which a note cannot be tied to one
  // scenario from, so they carry no count.
  const openNotes = (await db.query(`SELECT page, view FROM review_notes WHERE status = 'open'`)).rows
    .map((n) => `${n.page || ""} ${n.view || ""}`);
  const noteCountFor = (targets) => {
    const list = (targets || []).filter(Boolean);
    if (!list.length) return 0;
    return openNotes.filter((text) => list.some((t) => text.includes(t))).length;
  };
  const out = [];
  for (const def of SCENARIOS) {
    // Guided scenarios (Set 4) seed nothing: the row is its marker and its instruction
    // line, it is always present, and it counts as covered in the coverage lines.
    if (def.kind === "guided") {
      out.push({
        id: def.id, name: def.name, workflow: def.workflow, viewAs: def.viewAs, urgency: def.urgency,
        status: def.status, verifies: def.verifies, guided: true, loaded: true, guide: def.guide || null,
        liveStatus: null, spillId: null, link: null, actAs: null, noteCount: 0,
      });
      continue;
    }
    // Set 3's scenarios seed records that are not cases (practice versions and attempts,
    // applicants, membership states, a confirmation, leadership applications). Their live
    // state comes from the registry's own read for the record kind; case rows below are
    // unchanged from Set 2.
    if (def.kind && def.kind !== "case") {
      const live = await scenarioLive(db, def.id);
      const actAs = live && live.loaded ? (await byEmail(live.actAsEmail)) || (byRole(def.viewAs[0]) ? { personId: byRole(def.viewAs[0]).id, name: byRole(def.viewAs[0]).name } : null) : null;
      out.push({
        id: def.id, name: def.name, workflow: def.workflow, viewAs: def.viewAs, urgency: def.urgency,
        status: def.status, verifies: def.verifies, guide: def.guide || null, loaded: !!(live && live.loaded),
        liveStatus: live && live.loaded ? live.liveStatus : null, spillId: null,
        link: live && live.loaded ? live.link : null, actAs,
        noteCount: live && live.loaded ? noteCountFor([live.link ? live.link.slice(1) : null]) : 0,
      });
      continue;
    }
    const ids = await scenarioCaseIds(db, def.id);
    const loaded = ids.length > 0;
    let live = null, actAs = null;
    if (loaded) {
      live = (await db.query(`SELECT id, spill_id, status FROM cases WHERE id = $1`, [ids[ids.length - 1]])).rows[0] || null;
      if (live) {
        const reviewer = (await db.query(
          `SELECT p.id, p.name FROM leadership_reviews lr JOIN people p ON p.id = lr.assigned_reviewer
            WHERE lr.case_id = $1 AND p.account_kind = 'fixture' AND p.intranet_active`, [live.id])).rows[0];
        if (reviewer) actAs = { personId: reviewer.id, name: reviewer.name };
        else if (def.viewAs[0] === "Student Supporter") {
          const a = (await db.query(
            `SELECT p.id, p.name FROM assignments a JOIN people p ON p.id = a.person_id
              WHERE a.case_id = $1 AND p.account_kind = 'fixture' AND p.intranet_active ORDER BY a.slot, a.created_at LIMIT 1`, [live.id])).rows[0];
          if (a) actAs = { personId: a.id, name: a.name };
        }
      }
    }
    if (!actAs) { const p = byRole(def.viewAs[0]); if (p) actAs = { personId: p.id, name: p.name }; }
    out.push({
      id: def.id, name: def.name, workflow: def.workflow, viewAs: def.viewAs, urgency: def.urgency,
      status: def.status, verifies: def.verifies, guide: def.guide || null, loaded,
      liveStatus: live ? live.status : null, spillId: live ? live.spill_id : null,
      link: live ? `#/cases/${live.id}` : null, actAs,
      noteCount: loaded ? noteCountFor(ids.map((id) => `/cases/${id}`)) : 0,
    });
  }
  return { scenarios: out };
}

/* Put one scenario from the library back to its seeded state (ruling D5, engine half; the
 * catalogue button is a later set). Only that scenario's seeded test cases are deleted —
 * through deleteTestCases, the same path switch-off uses — and re-seeded. */
export async function resetScenario(db, actor, scenarioId) {
  await requireTesting(db);
  const { resetScenario: runReset } = await import("../../ops/scenarios.mjs");
  const out = await runReset(db, String(scenarioId || ""));
  await audit(db, { actorId: actor.personId, action: "testing.reset_scenario", details: { scenario: out.scenario, cases: out.cases } });
  return out;
}

/* Put every loaded scenario back to its seeded state at once — the catalogue's Reset All
 * Scenarios control. The engine (ops/scenarios.mjs) clears every loaded scenario's seeded
 * records first, then re-seeds the loaded set in build order — the state a load builds
 * over; guided scenarios seed nothing and are skipped, and a scenario that is not loaded
 * stays unloaded. Only scenario-seeded test records move: the two long-standing fictional
 * SPILLs belong to no scenario and stand, and nothing real is ever touched — every reset
 * path deletes only is_test / fixture-seeded records. */
export async function resetAllScenarios(db, actor) {
  await requireTesting(db);
  const { resetAllScenarios: runResetAll } = await import("../../ops/scenarios.mjs");
  const out = await runResetAll(db);
  await audit(db, { actorId: actor.personId, action: "testing.reset_all_scenarios", details: { scenarios: out.scenarios, cases: out.cases } });
  return { reset: true, ...out };
}

/* Put a fictional trainee back where the fixtures start them (the owner, 10 October 2026: "a test account
 * that I can reset to be able to see how other people navigate the website"). Their onboarding — readiness
 * evidence, forms, practice SPILLs, comfort scores, this year's record, updates — is removed and the
 * fixture's own evidence put back. Only a fictional person without a supporter ID, while testing mode is
 * on; nobody real is ever touched. */
export async function resetFictionalPerson(db, actor, personId) {
  await requireTesting(db);
  const p = (await db.query(`SELECT id, email, account_kind FROM people WHERE id = $1 FOR UPDATE`, [String(personId || "")])).rows[0];
  if (!p || p.account_kind !== "fixture") throw new SpillError("testing.not_fictional", "only a fictional person can be reset");
  const { FIXTURE_PEOPLE, seedTraineeEvidence } = await import("../../ops/fixtures.mjs");
  const f = FIXTURE_PEOPLE.find((x) => x.email === p.email);
  if (!f || !f.trainee) throw new SpillError("testing.not_resettable", "only a fictional trainee can be reset");
  if ((await db.query(`SELECT 1 FROM assignments WHERE person_id = $1 LIMIT 1`, [p.id])).rows.length) throw new SpillError("testing.not_resettable", "this person has SPILL assignments");
  const attempts = (await db.query(`SELECT id FROM practice_attempts WHERE person_id = $1`, [p.id])).rows.map((r) => r.id);
  if (attempts.length) {
    await db.query(`UPDATE outbound_messages SET practice_attempt_id = NULL WHERE practice_attempt_id = ANY($1)`, [attempts]);
    await db.query(`UPDATE inbound_messages SET practice_attempt_id = NULL WHERE practice_attempt_id = ANY($1)`, [attempts]);
    await db.query(`DELETE FROM recommendation_sets WHERE practice_attempt_id = ANY($1)`, [attempts]);
    await db.query(`DELETE FROM practice_feedback WHERE attempt_id = ANY($1)`, [attempts]);
    await db.query(`DELETE FROM practice_drafts WHERE attempt_id = ANY($1)`, [attempts]);
    await db.query(`DELETE FROM practice_responses WHERE attempt_id = ANY($1)`, [attempts]);
    await db.query(`UPDATE practice_attempts SET previous_attempt_id = NULL WHERE id = ANY($1)`, [attempts]);
    await db.query(`DELETE FROM practice_attempts WHERE id = ANY($1)`, [attempts]);
  }
  for (const table of ["form_files", "form_responses", "form_redo_requests", "readiness_events", "topic_comfort", "supporter_years", "portal_notifications", "portal_notify_state", "work_claims"]) {
    await db.query(`DELETE FROM ${table} WHERE person_id = $1`, [p.id]);
  }
  await db.query(`UPDATE applicants SET person_id = NULL WHERE person_id = $1`, [p.id]);
  await seedTraineeEvidence(db, f);
  await audit(db, { actorId: actor.personId, action: "testing.reset_person", targetType: "person", targetId: p.id, details: { practice: attempts.length } });
  return { reset: true };
}

/* Delete the named test cases and everything hanging off them — the one deletion path for
 * test cases, used by clearFictional (all of them) and by the per-scenario reset (one
 * scenario's worth). Callers pass only is_test case ids. */
export async function deleteTestCases(db, ids) {
  if (!ids.length) return;
  const rows = (await db.query(`SELECT id, spill_id FROM cases WHERE id = ANY($1) AND is_test`, [ids])).rows;
  const owned = rows.map((r) => r.id);
  if (!owned.length) return;
  const refs = rows.map((r) => r.spill_id).filter(Boolean);
  const keys = owned.flatMap((id) => [`case:${id}`, `lead:${id}`]);
  await db.query(`DELETE FROM portal_notifications WHERE ref = ANY($1) OR task_key = ANY($2)`, [refs, keys]);
  await db.query(`DELETE FROM work_claims WHERE task_key = ANY($1)`, [keys]);
  ids = owned;
  const asg = ids.length ? (await db.query(`SELECT id FROM assignments WHERE case_id = ANY($1)`, [ids])).rows.map((r) => r.id) : [];
  const pkg = ids.length ? (await db.query(`SELECT id FROM final_packages WHERE case_id = ANY($1)`, [ids])).rows.map((r) => r.id) : [];
  const out = ids.length ? (await db.query(
    `SELECT id FROM outbound_messages WHERE case_id = ANY($1) OR assignment_id = ANY($2) OR package_id = ANY($3)`, [ids, asg, pkg])).rows.map((r) => r.id) : [];
  if (ids.length) {
    const del = async (sql, params) => db.query(sql, params);
    await del(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [out]);
    await del(`DELETE FROM inbound_messages WHERE case_id = ANY($1) OR assignment_id = ANY($2) OR outbound_id = ANY($3)`, [ids, asg, out]);
    await del(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [out]);
    await del(`DELETE FROM recipient_sessions WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM recipient_invitations WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM triage_items WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM leadership_reviews WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM final_packages WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM recommendation_sets WHERE assignment_id = ANY($1)`, [asg]);
    await del(`DELETE FROM response_drafts WHERE assignment_id = ANY($1)`, [asg]);
    await del(`DELETE FROM responses WHERE assignment_id = ANY($1)`, [asg]);
    await del(`DELETE FROM responses WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM case_questions WHERE case_id = ANY($1) OR assignment_id = ANY($2)`, [ids, asg]);
    // Strikes (090) hang off both the case and the assignment, so they go before either.
    await del(`DELETE FROM supporter_strikes WHERE case_id = ANY($1) OR assignment_id = ANY($2)`, [ids, asg]);
    await del(`UPDATE assignments SET replaces_id = NULL WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM assignments WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM identity_reveals WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM identity_tombstones WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM identity.submitter_identities WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM intake_dedupe WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM intake_receipts WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM case_events WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM case_messages WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM case_checkins WHERE case_id = ANY($1)`, [ids]);
    await del(`DELETE FROM sync_outbox WHERE record_key = ANY($1)`, [[...ids, ...asg].map(String)]);
    await del(`DELETE FROM cases WHERE id = ANY($1)`, [ids]);
  }
  return { spills: owned.length };
}

/* Remove every test SPILL and what hangs off it, empty the mailbox, switch the fictional people off. */
export async function clearFictional(db) {
  const testCases = (await db.query(`SELECT id, spill_id FROM cases WHERE is_test`)).rows;
  const ids = testCases.map((r) => r.id);
  // Today's updates and claims about test work go with it (updates hold only a reference and a key).
  const testApps = (await db.query(`SELECT id, ref FROM applicants WHERE is_test`)).rows;
  const refs = [...testCases.map((r) => r.spill_id), ...testApps.map((r) => r.ref)].filter(Boolean);
  const keys = [...ids.flatMap((id) => [`case:${id}`, `lead:${id}`]), ...testApps.map((r) => `applicant:${r.id}`)];
  await db.query(`DELETE FROM portal_notifications WHERE ref = ANY($1) OR task_key = ANY($2)`, [refs, keys]);
  await db.query(`DELETE FROM work_claims WHERE task_key = ANY($1)`, [keys]);
  await deleteTestCases(db, ids);
  // The people scenarios (SC-30…SC-32) seed record kinds the deletions in this function do
  // not otherwise touch — supporter pauses, away dates, a suspension, a pending role
  // confirmation, leadership applications and an appointment. The registry's own clears
  // for those scenarios run here, in their seeded-only switch-off form, so switch-off
  // removes exactly what the library seeded and state a reviewer made by hand on a
  // fictional person stands, as it did before. They run before the fictional people are
  // switched off below, while the records are still live: the suspension restore hands
  // the person's access back, and the switch-off below is what finally turns it off.
  if (Number((await db.query(`SELECT COUNT(*) AS n FROM people WHERE account_kind = 'fixture'`)).rows[0].n) > 0) {
    const { clearScenariosOnSwitchOff } = await import("../../ops/scenarios.mjs");
    await clearScenariosOnSwitchOff(db);
  }
  // Test applications: their emails, answers, uploads, links and the evidence they recorded.
  const apps = (await db.query(`SELECT id FROM applicants WHERE is_test`)).rows.map((r) => String(r.id));
  if (apps.length) {
    const msgs = (await db.query(`SELECT id FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = ANY($1)`, [apps])).rows.map((r) => r.id);
    if (msgs.length) {
      await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [msgs]);
      await db.query(`DELETE FROM inbound_messages WHERE outbound_id = ANY($1)`, [msgs]);
      await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [msgs]);
    }
    await db.query(`DELETE FROM sync_outbox WHERE record_key = ANY($1)`, [apps]);
  }
  // The real copies of caught emails go with the mailbox they were copied from.
  const copies = (await db.query(`SELECT id FROM outbound_messages WHERE kind = ANY($1)`, [[COPY_KIND, PRESSER_COPY_KIND]])).rows.map((r) => r.id);
  if (copies.length) {
    await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [copies]);
    await db.query(`DELETE FROM inbound_messages WHERE outbound_id = ANY($1)`, [copies]);
    await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [copies]);
  }
  await db.query(`DELETE FROM form_files WHERE is_test`);
  await db.query(`DELETE FROM form_responses WHERE is_test`);
  // Test concerns (086's flag) go too: an anonymous filing carries no filer, so no case
  // or person deletion can reach every test row — they are deleted by their flag, as
  // the form rows above are.
  await db.query(`DELETE FROM concerns WHERE is_test`);
  // The scenario library's feedback rows (SC-26) are unlinkable by design, so no case or
  // person deletion reaches them: the test rows of both feedback tables go here, as the
  // form rows above do.
  await db.query(`DELETE FROM testimonial_submissions WHERE is_test`);
  await db.query(`DELETE FROM experience_ratings WHERE is_test`);
  const recruitmentMail = (await db.query(`SELECT id FROM outbound_messages WHERE recipient_kind='subscriber' AND is_test`)).rows.map(r=>r.id);
  if (recruitmentMail.length) {
    await db.query(`DELETE FROM outbound_attempts WHERE message_id=ANY($1)`,[recruitmentMail]);
    await db.query(`DELETE FROM inbound_messages WHERE outbound_id=ANY($1)`,[recruitmentMail]);
    await db.query(`DELETE FROM outbound_messages WHERE id=ANY($1)`,[recruitmentMail]);
  }
  for (const table of ["recruitment_summary_clock","recruitment_campaigns","recruitment_requests","recruitment_seen_events","recruitment_subscribers"]) await db.query(`DELETE FROM ${table} WHERE is_test`);
  await db.query(`DELETE FROM alumni WHERE is_test`);
  await db.query(`DELETE FROM alumni_signups WHERE is_test`);
  await db.query(`DELETE FROM applicants WHERE is_test`);
  await db.query(`DELETE FROM readiness_events WHERE source_event_id LIKE 'spill:test:%'`);
  const mail = (await db.query(`DELETE FROM test_mailbox RETURNING id`)).rows.length;
  const people = (await db.query(
    `UPDATE people SET intranet_active = FALSE, removed_from_spill = TRUE, updated_at = NOW() WHERE account_kind = 'fixture' AND intranet_active RETURNING id`)).rows.map((r) => r.id);
  if (people.length) {
    await db.query(`UPDATE staff_sessions SET revoked_at = NOW(), revoked_reason = 'development mode off' WHERE person_id = ANY($1) AND revoked_at IS NULL`, [people]);
    await db.query(`DELETE FROM portal_notifications WHERE person_id = ANY($1)`, [people]);
    await db.query(`DELETE FROM work_claims WHERE person_id = ANY($1)`, [people]);
    // Anything still queued for a fictional person (a practice email, a notice) is never sent.
    await db.query(`UPDATE outbound_messages SET status = 'suppressed', suppressed_reason = 'development mode off', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW()
                     WHERE status IN ('queued','held') AND recipient_kind = 'person' AND recipient_ref = ANY($1)`, [people.map(String)]);
  }
  // Fixture people's practice work goes too (WF-43): it used to survive every off/on cycle,
  // unlike test SPILLs and test applications, which are removed outright. The same
  // unlink-then-delete sequence resetFictionalPerson uses for one person, for all of them.
  const fixtureIds = (await db.query(`SELECT id FROM people WHERE account_kind = 'fixture'`)).rows.map((r) => r.id);
  if (fixtureIds.length) {
    // A form redo request (091) asked of a fictional person is that person's alone and
    // goes with the rest of their fixture state; a real person's requests stand.
    await db.query(`DELETE FROM form_redo_requests WHERE person_id = ANY($1)`, [fixtureIds]);
    const attempts = (await db.query(`SELECT id FROM practice_attempts WHERE person_id = ANY($1)`, [fixtureIds])).rows.map((r) => r.id);
    if (attempts.length) {
      await db.query(`UPDATE outbound_messages SET practice_attempt_id = NULL WHERE practice_attempt_id = ANY($1)`, [attempts]);
      await db.query(`UPDATE inbound_messages SET practice_attempt_id = NULL WHERE practice_attempt_id = ANY($1)`, [attempts]);
      await db.query(`DELETE FROM recommendation_sets WHERE practice_attempt_id = ANY($1)`, [attempts]);
      await db.query(`DELETE FROM practice_feedback WHERE attempt_id = ANY($1)`, [attempts]);
      await db.query(`DELETE FROM practice_drafts WHERE attempt_id = ANY($1)`, [attempts]);
      await db.query(`DELETE FROM practice_responses WHERE attempt_id = ANY($1)`, [attempts]);
      await db.query(`UPDATE practice_attempts SET previous_attempt_id = NULL WHERE id = ANY($1)`, [attempts]);
      await db.query(`DELETE FROM practice_attempts WHERE id = ANY($1)`, [attempts]);
    }
  }
  await db.query(`DELETE FROM training_event_snapshots WHERE fictional`);
  return { spills: ids.length, mail, people: people.length, applicants: apps.length };
}
