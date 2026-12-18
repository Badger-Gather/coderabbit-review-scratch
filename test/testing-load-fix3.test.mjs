/* Load fix 3 (25 November 2026): the three ways the fictional load still stopped
 * after the self-healing load and load fix 2, each reproduced from the state
 * production was actually in and now held as a check.
 *
 *   1. The published form. Production's published onboarding form (v2, October
 *      2026) still asks for the signed-agreement upload the standalone
 *      Agreement form later replaced, so it is not in the built-in definition
 *      the rigs loaded against. SC-51 files Amara's onboarding form through the
 *      form's own path and stopped at 48 of 62 on the missing document. The
 *      seed now files every document the published form requires.
 *   2. The standing away range. SC-34 seeds Emery's away range for the week of
 *      the load that seeded it. A range left standing while a walk reaches
 *      SC-17 (two walks interleaved did exactly that) refuses SC-17's offers.
 *      The people stage now sweeps fictional away ranges, as it already
 *      restored fictional standing, and the builds re-seed their own.
 *   3. Two loads at once. A load is a walk of many calls; two walks heal and
 *      build over each other. A run now claims the load with its page's token
 *      and a second run is refused until the first finishes or goes stale.
 *
 * And the error a stopped load shows: it names the scenario it stopped at and
 * the check's own items (a form refusal names its questions by their labels),
 * instead of the summary sentence alone. Driven the way the Operations ›
 * Development page drives the load: loadFictionalStep, one scenario per call.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, personId } from "./helpers.mjs";

let db, tx, testing, scenarios, forms, sharedForms;
const RC = "jordan.rivera@example.org";
let actor;

/* The page's own drive: one call (one transaction) per step, as in production. */
async function pageLoad(token) {
  await tx((t) => testing.loadFictionalStep(t, actor, "people", 0, token));
  await tx((t) => testing.loadFictionalStep(t, actor, "applicants", 0, token));
  await tx((t) => testing.loadFictionalStep(t, actor, "spills", 0, token));
  let from = 0;
  for (;;) {
    const step = await tx((t) => testing.loadFictionalStep(t, actor, "scenarios", from, token));
    if (!step.more) return step;
    from = step.done;
  }
}

const seededCount = () => tx(async (t) => {
  let n = 0;
  for (const def of scenarios.SCENARIOS) {
    const ok = def.kind && def.kind !== "case"
      ? await def.seeded(t)
      : (await scenarios.scenarioCaseIds(t, def.id)).length > 0;
    if (ok) n++;
  }
  return n;
});

/* Publish a forms data object the way a publish lands it: a version row the
 * head then points at. */
async function publishForms(data) {
  await tx(async (t) => {
    const v = (await t.query(`SELECT COALESCE(MAX(version), 0) + 1 AS v FROM content_versions WHERE scope = 'forms'`)).rows[0].v;
    await t.query(`INSERT INTO content_versions (scope, version, data, source) VALUES ('forms', $1, $2::jsonb, 'publish')`, [v, JSON.stringify(data)]);
    await t.query(`INSERT INTO content_heads (scope, version) VALUES ('forms', $1)
                   ON CONFLICT (scope) DO UPDATE SET version = EXCLUDED.version`, [v]);
  });
}

/* Production's published onboarding form, in the one respect that matters: the
 * built-in definition plus the required signed-agreement upload it still
 * carries. Built from the default so the rest of the form is the site's own. */
function productionOnboardingData() {
  const def = JSON.parse(JSON.stringify(sharedForms.DEFAULT_FORMS.onboarding_form));
  const docs = def.sections.find((s) => s.id === "documents");
  docs.questions.splice(1, 0, { id: "agreement", type: "file", accept: "pdf", required: true,
    satisfies: "agreement", label: "Signed Student Supporter Agreement", help: "Upload your signed agreement as a PDF." });
  return { forms: { onboarding_form: def } };
}

before(async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  testing = await import("../netlify/lib/testing.mjs");
  scenarios = await import("../ops/scenarios.mjs");
  forms = await import("../netlify/lib/domain/forms.mjs");
  sharedForms = await import("../site/shared/forms.mjs");
  await setSettingRaw("mail.mode", "live");
  actor = { personId: await personId(RC) };
  await tx((t) => testing.setTesting(t, actor, true));
});

after(async () => { await db.close(); await closeAdmin(); });

test("the load completes against a published form that asks for one more document", async () => {
  await publishForms(productionOnboardingData());
  const last = await pageLoad();
  assert.equal(last.done, 69);
  assert.equal(await seededCount(), 69);
  // SC-51's premise stands, and the extra document the published form requires
  // was filed with it: the response carries both uploads.
  const files = await sql(`SELECT question_id FROM form_files f JOIN applicants a ON a.id = f.applicant_id
                           WHERE a.ref = 'AP-FXDIAL01' AND f.response_id IS NOT NULL ORDER BY question_id`);
  assert.deepEqual(files.map((f) => f.question_id), ["agreement", "rrr"]);
  // A load on top of that world (the heal, then the rebuild) completes the same way.
  const again = await pageLoad();
  assert.equal(again.done, 69);
  assert.equal(await seededCount(), 69);
});

test("a form refusal names its questions by their labels", async () => {
  const a = (await sql(`SELECT id FROM applicants WHERE ref = 'AP-FXDIAL01' AND is_test`))[0];
  const owner = forms.applicantOwner({ id: a.id, person_id: null, email: "amara.diallo@example.org", name: "Amara Diallo", is_test: true });
  const err = await tx(async (t) => {
    try { await forms.submitForm(t, owner, "onboarding_form", { win: true }); return null; }
    catch (e) { return e; }
  });
  assert.ok(err, "an incomplete filing is refused");
  assert.equal(err.code, "form.invalid");
  const agreement = (err.extra.errors || []).find((e) => e.question === "agreement");
  assert.ok(agreement, "the missing document is one of the named items");
  assert.equal(agreement.label, "Signed Student Supporter Agreement");
});

test("a standing away range cannot stop the load, and a stop names its scenario", async () => {
  // The world the interleaved presses left: the walk reached index 59 (SC-34
  // built at 31; SC-23 and SC-30, the last two, never built), then SC-17's case
  // was cleared while SC-34's away range for Emery stood.
  await tx(async (t) => {
    const ids = await scenarios.scenarioCaseIds(t, "SC-17");
    await testing.deleteTestCases(t, ids);
    const away = await t.query(`SELECT COUNT(*)::int AS n FROM away_dates a JOIN people p ON p.id = a.person_id WHERE lower(p.email) = 'emery.santos@example.org'`);
    assert.equal(away.rows[0].n, 1, "SC-34's away range stands");
  });
  // At engine level the trap is real, and its error now names the scenario.
  const trap = await tx(async (t) => {
    try { await scenarios.loadScenariosStep(t, { from: 16, count: 1 }); return null; }
    catch (e) { return e; }
  });
  assert.ok(trap, "a scenarios step that reaches SC-17 under the standing range is refused");
  assert.equal(trap.code, "assignment.supporter_ineligible");
  assert.equal(trap.extra.scenario, "SC-17");
  assert.equal(trap.extra.scenarioName, "Draft at revision 3");
  // The load as it is driven sweeps the range at its people stage and completes.
  await tx(async (t) => {
    await testing.loadFictionalStep(t, actor, "people");
    const away = await t.query(`SELECT COUNT(*)::int AS n FROM away_dates a JOIN people p ON p.id = a.person_id WHERE p.account_kind = 'fixture'`);
    assert.equal(away.rows[0].n, 0, "the people stage sweeps standing fictional away ranges");
  });
  const last = await pageLoad();
  assert.equal(last.done, 69);
  assert.equal(await seededCount(), 69);
});

test("the one-call load walks in steps under its own claim and releases it", async () => {
  const r = await tx((t) => testing.loadFictional(t, actor));
  assert.equal(r.scenarios, 69);
  assert.equal(await seededCount(), 69);
  // The claim is released: a token load straight after is not refused.
  await pageLoad("after-one-call");
  assert.equal(await seededCount(), 69);
});

test("a second load run is refused while one is already running", async () => {
  await tx((t) => testing.loadFictionalStep(t, actor, "people", 0, "suite-token-a"));
  const busy = await tx(async (t) => {
    try { await testing.loadFictionalStep(t, actor, "people", 0, "suite-token-b"); return null; }
    catch (e) { return e; }
  });
  assert.ok(busy, "the second run is refused");
  assert.equal(busy.code, "testing.load_busy");
  // The first run still completes, and once it has, another run may start.
  const last = await pageLoad("suite-token-a");
  assert.equal(last.done, 69);
  const again = await pageLoad("suite-token-b");
  assert.equal(again.done, 69);
  assert.equal(await seededCount(), 69);
});
