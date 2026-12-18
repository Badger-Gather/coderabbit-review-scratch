/* The Onboarding Journey's Next box (applicants.js, membership.js, ui.js › journey): the reminder's line
 * stands as its own line and the Send Reminder button shares the step's one action row with the step's
 * own way on — never the fused reminder row with the step's button stranded under it (the owner's
 * screenshot, 7 December 2026: at the Practice Spill step the reminder line and its button sat at the
 * right of one row while "Open the Practice SPILL" dropped to a second row at the left).
 * The applicant staged here is the screenshot's own state: at the practice step, ready for a practice
 * SPILL to be sent, their Connect account made but never signed in to — so the reminder standing in the
 * box is the Connect sign-in one, with an automatic one already booked. Fictional data only. Skipped for
 * a browser Playwright hasn't installed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, setSettingRaw, api, sql, personId, cookieValue } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage } from "./browser-site.mjs";

const ADMIN = "fictional.journey@example.org", PASSWORD = "fictional-journey-start";
const APPLICANT_EMAIL = "jamie.fictional@example.org";
const JULES = "jules.bennett@example.org";

let db, site, masterCookie, applicantId, julesId;

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ADMIN;
  db = await freshDatabase();
  const { handle } = await loadApp();
  await seed();
  await seedMasterAccount(ADMIN, PASSWORD);
  await setSettingRaw("mail.mode", "paused");
  const { tx } = await import("../netlify/lib/db.mjs");
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
  const { fixtureTrainingEvents } = await import("../ops/fixtures.mjs");
  // The applicant as a person Connect has made an account for: a Student Supporter on the way in, every
  // onboarding requirement before practice evidenced, never signed in to the portal.
  const person = await tx(async (d) => {
    const { person: p } = await applyIntranetPerson(d, { sub: "sub_fx_jamie", email: APPLICANT_EMAIL, name: "Jamie Fictional", preferredName: "Jamie", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], active: true, profileVersion: "fixture" }, { source: "fixture" });
    await ingestEvents(d, ["application", "training_attendance", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form"]
      .map((kind) => ({ sourceEventId: `fixture:sub_fx_jamie:${kind}`, kind, email: APPLICANT_EMAIL, occurredAt: new Date(Date.now() - 86400000).toISOString(), value: true, detail: {} })), { source: "fixture" });
    return p;
  });
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const ev = fixtureTrainingEvents(new Date())[0];
  const a = (await sql(
    `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, attended_at, decided_at, person_id, connect_status, email_confirmed_at, is_test, created_at, updated_at)
     VALUES ('AP-FXJOUR01', $1, $2, 'Jamie Fictional', 'they/them', 'invited', $3, $4, 'attended', NOW(), NOW(), $5, 'created', NOW(), FALSE, NOW(), NOW()) RETURNING id`,
    [year, APPLICANT_EMAIL, ev.id, JSON.stringify(ev), person.id]))[0];
  applicantId = a.id;
  // The automatic Connect sign-in reminder already booked for them: the line the Next box stands on.
  await sql(
    `INSERT INTO outbound_messages (id, dedupe_key, kind, template_key, recipient_kind, recipient_ref, render_spec, reply_token, email_version, theme_version, status, not_before, is_test, display_id)
     VALUES ('11111111-2222-3333-4444-555555555555', 'journey-next:connect_reminder', 'connect_reminder', 'connect_reminder', 'applicant', $1, '{"vars":{}}', 'tok-journey', 1, 1, 'queued', NOW() + INTERVAL '5 days', FALSE, 'OM-9001')`,
    [String(applicantId)]);
  julesId = await personId(JULES);
  const r = await api("auth.master", { user: ADMIN, password: PASSWORD });
  assert.equal(r.ok, true, JSON.stringify(r));
  masterCookie = cookieValue(r.setCookies, "__Host-spill_staff");
  site = await serveSite(handle);
});
after(async () => {
  if (site) await site.close();
  await db.close();
  await closeAdmin();
  delete process.env.SPILL_MASTER_ADMINS;
});

const visit = async (browserName, hash, viewport) => {
  const browser = await playwright[browserName].launch();
  const s = await signedInPage(browser, masterCookie, viewport);
  await s.page.goto(`${site.origin}/portal/#${hash}`);
  await s.page.waitForSelector(".journey-next", { timeout: 15000 });
  await s.page.waitForLoadState("networkidle");
  for (const d of await s.page.$$("dialog.ann-dialog[open]")) await d.press("Escape").catch(() => {});
  return { browser, page: s.page };
};
const box = (loc) => loc.boundingBox();

for (const name of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(name) };

  test(`practice step: the reminder line stands alone, both buttons share one row (${name})`, opts, async () => {
    const { browser, page } = await visit(name, `/applicants/${applicantId}`, { width: 1280, height: 900 });
    try {
      const next = page.locator(".journey-next");
      assert.equal(await next.locator(".reminder-row").count(), 0, "no fused reminder row inside the Next box");
      const line = next.locator(".journey-reminder-line");
      assert.equal(await line.count(), 1, "the reminder's line stands in the box");
      assert.match(await line.innerText(), /Automatic reminder/, "the line is the booked automatic reminder");
      const row = next.locator(".journey-actions-row");
      assert.equal(await row.count(), 1, "the box has one action row");
      const go = row.getByText("Open the Practice SPILL");
      const send = row.locator("button.reminder-btn");
      assert.equal(await go.count(), 1, "the step's own button is in the row");
      assert.equal(await send.count(), 1, "the Send Reminder button is in the same row");
      const [panelB, lineB, goB, sendB] = await Promise.all([box(next), box(line), box(go), box(send)]);
      assert.ok(Math.abs(goB.y - sendB.y) <= 2, `both buttons on one line (tops ${goB.y} / ${sendB.y})`);
      assert.ok(lineB.y + lineB.height <= goB.y + 2, "the line stands above the row, as its own line");
      for (const b of [goB, sendB]) assert.ok(b.x >= panelB.x - 1 && b.x + b.width <= panelB.x + panelB.width + 1, "buttons fully inside the panel");
    } finally { await browser.close(); }
  });

  test(`practice step on a phone: nothing leaves the panel (${name})`, opts, async () => {
    const { browser, page } = await visit(name, `/applicants/${applicantId}`, { width: 390, height: 844 });
    try {
      const next = page.locator(".journey-next");
      const line = next.locator(".journey-reminder-line");
      const go = next.getByText("Open the Practice SPILL");
      const send = next.locator("button.reminder-btn");
      const [panelB, lineB, goB, sendB] = await Promise.all([box(next), box(line), box(go), box(send)]);
      assert.ok(lineB.y + lineB.height <= Math.min(goB.y, sendB.y) + 2, "the line stands above the buttons");
      for (const b of [goB, sendB]) assert.ok(b.x >= panelB.x - 1 && b.x + b.width <= panelB.x + panelB.width + 1, "buttons fully inside the panel at phone width");
    } finally { await browser.close(); }
  });

  test(`a supporter's page: the same shape at the forms step (${name})`, opts, async () => {
    const { browser, page } = await visit(name, `/membership/${julesId}`, { width: 1280, height: 900 });
    try {
      const next = page.locator(".journey-next");
      assert.equal(await next.locator(".reminder-row").count(), 0, "no fused reminder row inside the Next box");
      assert.equal(await next.locator(".journey-reminder-line").count(), 1, "the reminder's line stands in the box");
      const row = next.locator(".journey-actions-row");
      assert.equal(await row.count(), 1, "the box has one action row");
      assert.equal(await row.locator("button.reminder-btn").count(), 1, "the Send Reminder button is in the row");
    } finally { await browser.close(); }
  });
}
