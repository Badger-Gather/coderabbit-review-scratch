/* Leadership Applications in a real browser — the Connect sync states (stream 4,
 * 22 November 2026): an appointment standing on the review page while its Connect
 * update waits, is sent but not yet confirmed, is confirmed by Connect's own echo,
 * and has failed — with the Send Again button that queues it once more. The worker is
 * driven in-process against a stubbed intranet door (the forms-summary pattern), so
 * the states the page shows are the states the worker wrote. Fictional people only.
 * Screenshots land in SPILL_SHOTS when it is set — they are the shots the owner
 * approves before anything publishes. Skipped for a browser Playwright hasn't
 * installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, sql, api, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const TAYLOR = "taylor.brooks@example.org";   // Operations Coordinator — advancement_admin
const ALEX = "alex.moreno@example.org";
const JULES = "jules.bennett@example.org";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");

let db, site, origin, cookie, tx, sync;
let alexApp, julesApp, alexAppt, julesAppt;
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

async function applyAs(cookie, overrides = {}) {
  assert.equal((await api("advancement.interest", { position: "coordinator", on: true }, { cookie })).ok, true);
  const started = await api("advancement.start", { position: "coordinator" }, { cookie });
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
    const moved = await api("advancement.review.move", { applicationId: appId, to, note: "" }, { cookie });
    assert.equal(moved.ok, true, `move to ${to} refused: ${moved.code || ""}`);
  }
  const d = await api("advancement.review.get", { applicationId: appId }, { cookie });
  const done = await api("advancement.confirm", {
    applicationId: appId, roles, effectiveDate: "2027-01-05", expectedUpdatedAt: d.application.updatedAt,
  }, { cookie });
  assert.equal(done.ok, true, `confirm refused: ${done.code || ""}`);
  return done.appointmentId;
}

/* The Connect this suite talks to: a stubbed door whose answers the test sets. */
const OUTCOMES = {};        // appointment id → the spillAppointmentUpdate outcome
let STATUS_PEOPLE = [];     // what spillAccountStatus answers
async function stubConnect() {
  const { setIntranetFetch } = await import("../netlify/lib/intranet.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  process.env.INTRANET_ORIGIN = "https://connect.example.org";
  process.env.INTRANET_SERVICE_KEY_ID = "sync-test";
  process.env.INTRANET_SERVICE_SECRET = "x".repeat(64);
  resetConfig();
  setIntranetFetch(async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.action === "spillAppointmentUpdate") {
      return { ok: true, json: async () => ({ ok: true,
        results: body.updates.map((u) => ({ ref: u.ref, ...(OUTCOMES[u.ref] || { outcome: "applied" }) })) }) };
    }
    if (body.action === "spillAccountStatus") {
      return { ok: true, json: async () => ({ ok: true, people: STATUS_PEOPLE }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  });
}

/* One worker pass with the real client, through the stubbed door. */
async function runPass(now = new Date()) {
  const { appointmentUpdate } = await import("../netlify/lib/intranet.mjs");
  const { accountStatus } = await import("../netlify/lib/providers/roster.mjs");
  return tx((d) => sync.pushAppointments(d, {
    send: appointmentUpdate, status: (subjects) => accountStatus(d, subjects), now,
  }));
}

before(async () => {
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  const adv = await import("../netlify/lib/domain/advancement.mjs");
  sync = await import("../netlify/lib/domain/advancement-sync.mjs");
  const taylorId = await personId(TAYLOR);
  await tx(async (d) => {
    const cur = await adv.currentTemplate(d, "coordinator");
    await adv.publishTemplate(d, taylorId, "Taylor Brooks", "coordinator", cur.def);
  });
  await setSettingRaw("advancement.coordinator.enabled", true);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  const julesId = await personId(JULES);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at, record_status) VALUES ($1,'#9201',NOW(),'Active')
             ON CONFLICT (person_id) DO UPDATE SET record_status = 'Active'`, [julesId]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW())
             ON CONFLICT (person_id, program_year)
             DO UPDATE SET annual_status = 'Active', availability = 'Available', activated_at = NOW()`, [julesId, label]);
  cookie = await sessionFor(TAYLOR);
  const alex = await sessionFor(ALEX);
  const jules = await sessionFor(JULES);
  alexApp = await applyAs(alex, { area: ["Membership Coordinator", "Operations Coordinator"] });
  julesApp = await applyAs(jules, { area: ["Response Coordinator"] });
  alexAppt = await confirmAs(alexApp, ["SPILL Membership Coordinator", "SPILL Operations Coordinator"]);
  julesAppt = await confirmAs(julesApp, ["SPILL Response Coordinator"]);
  await stubConnect();
  site = await serveSite(handle);
  origin = site.origin;
});
after(async () => { if (site) await site.close(); await db.close(); await closeAdmin(); });

test("the sync states on the review page: waiting, sent, confirmed, failed, sent again (chromium)", { skip: skipUnless("chromium") }, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const { page, errors } = await signedInPage(browser, cookie);
    const settle = async () => { await page.waitForLoadState("networkidle"); };
    const bodyHas = (text) => page.waitForFunction(
      (t) => document.body.textContent.includes(t), text, { timeout: 15000 });

    /* Waiting: the appointment stands, its update not yet sent. */
    await page.goto(`${origin}/portal/#/advancement/review/coordinator/${alexApp}`);
    await bodyHas("Waiting to be sent to Connect.");
    await settle();
    await shot(page, "01-sync-pending.png");

    /* One pass: Alex's update is applied but Connect's status carries no appointment
     * yet; Jules's is refused outright. */
    OUTCOMES[julesAppt] = { outcome: "refused", reason: "out-of-remit" };
    const t0 = new Date();
    const r1 = await runPass(t0);
    assert.equal(r1.sent, 1);
    assert.equal(r1.failed, 1);

    /* Sent, not synchronized: the page says exactly that. */
    await page.reload();
    await bodyHas("Sent to Connect — waiting for Connect to confirm it.");
    await settle();
    assert.ok(!(await page.textContent("body")).includes("Confirmed in Connect."));
    await shot(page, "02-sync-sent.png");

    /* Connect's echo arrives; the next pass confirms, and the page says so. */
    const [row] = await sql(`SELECT subject, payload FROM leadership_sync_queue WHERE appointment_id = $1`, [alexAppt]);
    const u = row.payload.updates[0];
    STATUS_PEOPLE = [{ sub: row.subject, appointment: { ...u.appointment, at: u.at } }];
    const r2 = await runPass(new Date(t0.getTime() + 20 * 60 * 1000));
    assert.equal(r2.confirmed, 1);
    await page.reload();
    await bodyHas("Confirmed in Connect.");
    await settle();
    await shot(page, "03-sync-confirmed.png");

    /* Failed: Connect's words are on the page, and the Send Again button with them. */
    await page.goto(`${origin}/portal/#/advancement/review/coordinator/${julesApp}`);
    await bodyHas("The last send failed: Connect answered refused: out-of-remit");
    await settle();
    const retry = page.locator("button", { hasText: "Send to Connect Again" });
    assert.equal(await retry.count(), 1);
    await shot(page, "04-sync-failed.png");

    /* The press queues it again — the page goes back to waiting, nothing sent yet. */
    await retry.click();
    await bodyHas("Waiting to be sent to Connect.");
    await settle();
    await shot(page, "05-sync-retry-queued.png");

    assert.deepEqual(errors, [], "no page errors on the sync states journey");
  } finally {
    await browser.close();
  }
});
