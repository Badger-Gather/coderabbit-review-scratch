/* Leadership Applications — interest before opening, and the opening prompts (the owner's
 * direction, 22 November 2026): interest may be recorded while a position's applications
 * are closed (eligibility still enforced by the server), recording it does not start or
 * open the application, and when the position opens the waiting people are prompted —
 * a Today item (work.mjs, computed from state) and one advancement_open email per person
 * per opening (domain/advancement-openings.mjs, on the worker). A re-run of the same
 * opening sends nothing twice; a close and reopening announces again; a person who has
 * started their application is not emailed. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const ALEX = "alex.moreno@example.org";       // Student Supporter — waits through the opening
const BLAKE = "blake.oneill@example.org";     // Student Supporter — waits, then starts
const HARPER = "harper.quinn@example.org";    // trainee, not an Active supporter — not eligible

let db, tx, openings;
let alex, blake, harper;
let alexId, blakeId;

async function makeActiveSupporter(email, ssid) {
  const id = await personId(email);
  const [{ label }] = await sql(`SELECT label FROM program_years WHERE is_current`);
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,NOW()) ON CONFLICT DO NOTHING`, [id, ssid]);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [id, label]);
  return id;
}

const pass = () => tx((d) => openings.notifyAdvancementOpenings(d));
const openMail = async () => sql(
  `SELECT recipient_ref, dedupe_key FROM outbound_messages WHERE kind = 'advancement_open' ORDER BY dedupe_key`);
const todayAdvancement = async (cookie) =>
  (await api("work.today", {}, { cookie })).items.filter((i) => String(i.kind).startsWith("advancement."));
const setOpen = (on) => setSettingRaw("advancement.coordinator.enabled", on);

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  openings = await import("../netlify/lib/domain/advancement-openings.mjs");
  // The Coordinator position starts CLOSED, with eligibility the fixtures can meet:
  // an Active Student Supporter in good standing (readiness not asked for here).
  await setSettingRaw("advancement.coordinator.enabled", false);
  await setSettingRaw("advancement.coordinator.eligibility",
    { active_supporter: true, good_standing: true, readiness_complete: false, confirmed_coordinator: false });
  alexId = await makeActiveSupporter(ALEX, "#9001");
  blakeId = await makeActiveSupporter(BLAKE, "#9002");
  alex = await sessionFor(ALEX);
  blake = await sessionFor(BLAKE);
  harper = await sessionFor(HARPER);
});
after(async () => { await db.close(); await closeAdmin(); });

test("interest is recorded while applications are closed — and starts nothing", async () => {
  const r = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: alex });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.view.open, false);
  assert.ok(r.view.interest, "the interest stands while the position is closed");
  assert.equal(r.view.application, null);
  assert.equal((await api("advancement.interest", { position: "coordinator", on: true }, { cookie: blake })).ok, true);

  // Starting still waits for the opening, and no application row exists.
  const start = await api("advancement.start", { position: "coordinator" }, { cookie: alex });
  assert.equal(start.ok, false);
  assert.equal(start.code, "advancement.closed");
  const rows = await sql(`SELECT COUNT(*)::int AS n FROM leadership_applications WHERE person_id = $1`, [alexId]);
  assert.equal(rows[0].n, 0, "recording interest created no application");

  // Eligibility is still the server's call while closed: a trainee who is not an
  // Active Student Supporter is refused, closed or not.
  const no = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: harper });
  assert.equal(no.ok, false);
  assert.equal(no.code, "advancement.not_eligible");

  // No Today prompt and no email while the position is closed.
  assert.equal((await todayAdvancement(alex)).filter((i) => i.kind === "advancement.interest").length, 0);
  assert.deepEqual(await pass(), { openings: 0, notified: 0 });
  assert.equal((await openMail()).length, 0);
});

test("the opening prompts the waiting people: a Today item and one email each", async () => {
  await setOpen(true);
  assert.deepEqual(await pass(), { openings: 1, notified: 2 });
  const mail = await openMail();
  assert.equal(mail.length, 2);
  assert.deepEqual(mail.map((m) => m.recipient_ref).sort(), [alexId, blakeId].sort());
  assert.match(mail[0].dedupe_key, /^advancement_open:coordinator:rolling:#1:/);

  // The same opening, run again, sends nothing twice.
  assert.deepEqual(await pass(), { openings: 0, notified: 0 });
  assert.equal((await openMail()).length, 2);

  // Today now prompts Alex to fill out the application.
  const items = (await todayAdvancement(alex)).filter((i) => i.kind === "advancement.interest");
  assert.equal(items.length, 1);
  assert.equal(items[0].key, "advancement:coordinator");
  assert.equal(items[0].href, "#/advancement/apply/coordinator");
});

test("a reopening announces again — but not to someone who has started", async () => {
  // Blake starts now the position is open; Alex keeps waiting.
  assert.equal((await api("advancement.start", { position: "coordinator" }, { cookie: blake })).ok, true);

  await setOpen(false);
  assert.deepEqual(await pass(), { openings: 0, notified: 0 });
  await setOpen(true);
  assert.deepEqual(await pass(), { openings: 1, notified: 1 });

  const mail = await openMail();
  assert.equal(mail.length, 3, "one more email, to Alex only");
  assert.equal(mail[2].recipient_ref, alexId);
  assert.match(mail[2].dedupe_key, /^advancement_open:coordinator:rolling:#2:/);
});
