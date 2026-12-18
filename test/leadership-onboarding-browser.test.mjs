/* Leadership Applications in a real browser — onboarding and activation (stream 5,
 * 22 November 2026): the review screen with the application standing in its own
 * container (the owner's added item, 22 November 2026), the onboarding panel with its
 * requirements and Mark Complete buttons, the appointment after activation, and the
 * appointee's own tracking — Alex's at Active, Jules's still Pending Activation with
 * the checklist standing open. The Connect sync and the worker pass are driven at the
 * domain level with stream 4's fakes; the label landing is the real feed and the role
 * confirmation the real action. Fictional people only. Screenshots land in SPILL_SHOTS
 * when it is set — they are the shots the owner approves before anything publishes. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const PRIYA = "priya.natarajan@example.org";  // Associate Director, confirmed
const ALEX = "alex.moreno@example.org";
const JULES = "jules.bennett@example.org";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");

let db, site, origin, tx, adv, sync, onb, people;
let taylor, alexCookie, julesCookie, priya;
let alexApp, julesApp, alexAppt;
const shots = process.env.SPILL_SHOTS || null;
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: true }); };

function fullAnswers(def, files = {}, overrides = {}) {
  const out = {};
  for (const s of def.sections) for (const q of s.questions) {
    if (q.type === "file") { if (files[q.id]) out[q.id] = files[q.id]; }
    else if (q.type === "choice" || q.type === "select") out[q.id] = q.options[0];
    else if (q.type === "checkboxes") out[q.id] = [q.options[0]];
    else if (q.type === "confirm") out[q.id] = true;
    else if (q.type === "short" || q.type === "long") out[q.id] = "A considered answer in my own words.";
  }
  return { ...out, ...overrides };
}

async function applyAs(cookie, position, overrides = {}) {
  assert.equal((await api("advancement.interest", { position, on: true }, { cookie })).ok, true);
  const started = await api("advancement.start", { position }, { cookie });
  assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
  const appId = started.view.application.id;
  const files = {};
  for (const s of started.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: appId, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie });
    assert.equal(up.ok, true, `upload refused: ${up.code || ""}`);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: appId, answers: fullAnswers(started.form.def, files, overrides) }, { cookie });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
  return appId;
}

async function confirmAs(appId, roles) {
  for (const to of ["under_review", "recommended", "approved"]) {
    const moved = await api("advancement.review.move", { applicationId: appId, to, note: "" }, { cookie: taylor });
    assert.equal(moved.ok, true, `move to ${to} refused: ${moved.code || ""}`);
  }
  const d = await api("advancement.review.get", { applicationId: appId }, { cookie: taylor });
  const done = await api("advancement.confirm", {
    applicationId: appId, roles, effectiveDate: "2027-01-05", expectedUpdatedAt: d.application.updatedAt,
  }, { cookie: taylor });
  assert.equal(done.ok, true, `confirm refused: ${done.code || ""}`);
  return done.appointmentId;
}

/* Stream 4's worker with a Connect that accepts and echoes every appointment back. */
async function syncConfirmAll() {
  const echoes = {};
  const rows = await sql(`SELECT * FROM leadership_sync_queue WHERE status = 'pending'`);
  for (const q of rows) {
    const u = q.payload.updates[0];
    echoes[q.subject] = { sub: q.subject, appointment: { ...u.appointment, at: u.at } };
  }
  const fake = {
    send: async (updates) => ({ results: updates.map((x) => ({ ref: x.ref, outcome: "applied" })) }),
    status: async (subjects) => subjects.map((s) => echoes[s]).filter(Boolean),
  };
  await tx((d) => sync.pushAppointments(d, fake));
}

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
  sync = await import("../netlify/lib/domain/advancement-sync.mjs");
  onb = await import("../netlify/lib/domain/advancement-onboarding.mjs");
  people = await import("../netlify/lib/people.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    for (const position of ["coordinator", "associate_director"]) {
      const cur = await adv.currentTemplate(d, position);
      await adv.publishTemplate(d, taylorId, "Taylor Brooks", position, cur.def);
    }
  });
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  await setSettingRaw("advancement.associate_director.enabled", true);
  await setSettingRaw("advancement.associate_director.eligibility",
    { active_supporter: false, good_standing: true, readiness_complete: false, confirmed_coordinator: true });
  // Jules stands as an active supporter, the stream-3 browser suite's way.
  const julesId = await personId(JULES);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at, record_status) VALUES ($1,'#9201',NOW(),'Active')
             ON CONFLICT (person_id) DO UPDATE SET record_status = 'Active'`, [julesId]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW())
             ON CONFLICT (person_id, program_year)
             DO UPDATE SET annual_status = 'Active', availability = 'Available', activated_at = NOW()`, [julesId, label]);
  taylor = await sessionFor(TAYLOR);
  alexCookie = await sessionFor(ALEX);
  julesCookie = await sessionFor(JULES);
  priya = await sessionFor(PRIYA);
  alexApp = await applyAs(alexCookie, "coordinator", { area: ["Response Coordinator"] });
  julesApp = await applyAs(julesCookie, "coordinator", { area: ["Membership Coordinator"] });
  alexAppt = await confirmAs(alexApp, ["SPILL Response Coordinator"]);
  await confirmAs(julesApp, ["SPILL Membership Coordinator"]);
  await syncConfirmAll();
  await tx((d) => onb.advanceAppointments(d));   // both appointees told; both onboardings assigned
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the review screen: the application in its container, onboarding, activation (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, taylor);
    const settle = async () => { await page.waitForLoadState("networkidle"); };

    // The review detail: the application stands inside its own section container, and
    // the onboarding panel carries both requirements, each with its button.
    await page.goto(`${origin}/portal/#/advancement/review/coordinator/${alexApp}`);
    await page.waitForSelector("dl.answers", { timeout: 15000 });
    await settle();
    const inContainer = await page.evaluate(() => {
      const dl = document.querySelector("dl.answers");
      const sec = dl && dl.closest("section");
      return !!sec && [...sec.querySelectorAll("h2, h3")].some((h) => h.textContent.trim() === "The application");
    });
    assert.equal(inContainer, true, "the answers stand inside the application's own container");
    const body1 = await page.textContent("body");
    assert.match(body1, /Onboarding/);
    assert.match(body1, /Training for the Coordinator role/);
    assert.match(body1, /Supervised practice as a Coordinator/);
    assert.match(body1, /Waiting for the role from Connect: SPILL Response Coordinator/);
    await shot(page, "01-review-application-container.png");
    await shot(page, "02-onboarding-panel.png");

    // A reviewer marks the first requirement complete on the screen itself.
    await page.locator("button", { hasText: "Mark Complete" }).first().click();
    await page.waitForFunction(
      () => document.body.textContent.includes("✓ Training for the Coordinator role"), { timeout: 15000 });
    await settle();

    // The role lands and is confirmed; the pass activates the appointment.
    const alexId = await personId(ALEX);
    const [{ intranet_subject: sub, intranet_roles: held, name }] =
      await sql(`SELECT intranet_subject, intranet_roles, name FROM people WHERE id = $1`, [alexId]);
    await tx((d) => people.applyIntranetPerson(d, {
      sub, email: ALEX, name, spillRoles: [...new Set([...(held || []), "SPILL Response Coordinator"])], active: true,
    }));
    const decided = await api("ops.roles.decide",
      { personId: alexId, role: "response_coordinator", decision: "confirm" }, { cookie: priya });
    assert.equal(decided.ok, true, `role confirmation refused: ${decided.code || ""}`);
    await tx((d) => onb.advanceAppointments(d));
    assert.ok((await sql(`SELECT activated_at FROM leadership_appointments WHERE id = $1`, [alexAppt]))[0].activated_at);

    await page.reload();
    await page.waitForSelector("dl.answers", { timeout: 15000 });
    await settle();
    const body2 = await page.textContent("body");
    assert.match(body2, /Active since/);
    await shot(page, "03-appointment-active.png");
    assert.deepEqual(errors, [], "no page errors on the review journey");

    // The appointee's own tracking: Alex's card reads Active, with the checklist.
    const alexPage = await signedInPage(browser, alexCookie);
    await alexPage.page.goto(`${origin}/portal/#/account`);
    await alexPage.page.waitForSelector(".adv-position", { timeout: 15000 });
    await alexPage.page.waitForLoadState("networkidle");
    const alexBody = await alexPage.page.textContent("body");
    assert.match(alexBody, /Onboarding/);
    assert.match(alexBody, /✓ Training for the Coordinator role/);
    await shot(alexPage.page, "04-tracking-active.png");
    assert.deepEqual(alexPage.errors, [], "no page errors on the appointee's account");

    // Jules's card still waits: Pending Activation, the checklist standing open.
    const julesPage = await signedInPage(browser, julesCookie);
    await julesPage.page.goto(`${origin}/portal/#/account`);
    await julesPage.page.waitForSelector(".adv-position", { timeout: 15000 });
    await julesPage.page.waitForLoadState("networkidle");
    const julesBody = await julesPage.page.textContent("body");
    assert.match(julesBody, /Pending Activation/);
    assert.match(julesBody, /○ Training for the Coordinator role/);
    await shot(julesPage.page, "05-tracking-pending.png");
    assert.deepEqual(julesPage.errors, [], "no page errors on the waiting appointee's account");
  } finally {
    await browser.close();
  }
});
