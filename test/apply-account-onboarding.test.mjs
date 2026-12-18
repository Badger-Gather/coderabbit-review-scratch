/* Two of the owner's asks of 11 October 2026. Applying with an address that already has a Badger SPILL account makes no
 * application: the page answers as it always does (so it says nothing about who has an account) and that inbox gets an
 * email saying so, once a day at most. And one page for an applicant: once Connect has made their account, the
 * application's page carries their membership record and the Activate button, and the membership page sends Membership
 * there. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SUPPORTER = "alex.moreno@example.org";
const OPS = "taylor.brooks@example.org";
const NEW = "fictional.onepage@wisc.edu";

let db, mc, tx;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("applications.open", true);
  // The fictional staff use example.org; let the apply form take it, as it takes wisc.edu.
  await setSettingRaw("applications.email_domains", ["wisc.edu", "example.org"]);
  mc = await sessionFor(MEMBERSHIP);
});
after(async () => { await db.close(); await closeAdmin(); });

const answers = (email, name = "Robin Fictional") => ({ captchaToken: "ok", answers: {
  eligibility: true, name, pronouns: "they/them", email, phone: "608-555-0100", graduation: "Spring 2028",
  why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.",
  commitment: true, session: "fx-training-1", ai: true } });
async function apply(email, name) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%' OR bucket LIKE 'join%'`);
  return api("apply.submit", answers(email, name));
}
const applications = async (email) => sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [email]);
const told = async (id) => sql(`SELECT * FROM outbound_messages WHERE kind = 'application_account_exists' AND recipient_kind = 'person' AND recipient_ref = $1`, [String(id)]);

test("an address with an active Badger SPILL account makes no application; the page answers the same, and the inbox is told once a day", async () => {
  const fresh = await apply("fictional.someone.new@wisc.edu", "Sky Fictional");
  const taken = await apply(SUPPORTER, "Alex Moreno");
  assert.equal(taken.ok, true);
  const strip = (r) => { const { setCookies, ...rest } = r; return rest; };
  assert.deepEqual(strip(taken), strip(fresh), "nothing on the page tells anyone the address has an account");
  assert.equal((await applications(SUPPORTER)).length, 0, "no application was made");
  const alex = await personId(SUPPORTER);
  const mail = await told(alex);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].template_key, "application_account_exists");
  // Again the same day: still one.
  await apply(SUPPORTER, "Alex Moreno");
  assert.equal((await told(alex)).length, 1, "once a day at most");
  const a = await sql(`SELECT * FROM audit_log WHERE action = 'applications.account_exists' AND target_id = $1`, [alex]);
  assert.ok(a.length >= 1);
});

test("a coordinator's address is refused the same way; a switched-off or removed account may apply", async () => {
  assert.equal((await apply(OPS, "Taylor Brooks")).ok, true);
  assert.equal((await applications(OPS)).length, 0);
  assert.equal((await told(await personId(OPS))).length, 1);

  const off = "blake.oneill@example.org";
  await sql(`UPDATE people SET intranet_active = FALSE WHERE lower(email) = $1`, [off]);
  assert.equal((await apply(off, "Blake O’Neill")).ok, true);
  assert.equal((await applications(off)).length, 1, "no active account: the application is made");
  assert.equal((await told(await personId(off))).length, 0);
});

test("one page: a linked applicant's page carries the membership record and Activate; the membership page points to it", async () => {
  assert.equal((await apply(NEW, "Rowan Onepage")).ok, true);
  const [app] = await applications(NEW);
  let d = await api("applicants.detail", { id: app.id }, { cookie: mc });
  assert.equal(d.ok, true, JSON.stringify(d));
  assert.equal(d.member, null, "no account yet, so no membership record");

  // Connect makes their account: linked to the application by address.
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { person } = await tx((t) => applyIntranetPerson(t, { sub: "sub_fx_onepage", email: NEW, name: "Rowan Onepage", active: true,
    spillRoles: ["SPILL Student Supporter"], profileVersion: "1" }, { source: "connect" }));
  assert.equal((await applications(NEW))[0].person_id, person.id);

  d = await api("applicants.detail", { id: app.id }, { cookie: mc });
  assert.ok(d.member, "the record is on the application's page");
  assert.equal(d.member.person.id, person.id);
  assert.equal(d.member.applicantId, app.id);
  assert.ok(d.member.stage && d.member.readiness, "stage and readiness for the Activate section");
  assert.deepEqual([d.member.suspension.suspended, d.member.suspension.suspendable], [false, true]);

  const m = await api("member.person", { personId: person.id }, { cookie: mc });
  assert.equal(m.applicantId, app.id, "the membership page knows where to send Membership");
  // On Membership's list (here once they've a supporter record), their name leads to the application too.
  await sql(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1, '#9901', NOW())`, [person.id]);
  const row = (await api("member.pipeline", {}, { cookie: mc })).people.find((x) => x.personId === person.id);
  assert.equal(row.applicantId, app.id, "and so does the list");

  // Someone with no application this year keeps the membership page.
  assert.equal((await api("member.person", { personId: await personId(SUPPORTER) }, { cookie: mc })).applicantId, null);
});

test("Membership's onboarding list carries applications onboarding before Connect has made their account", async () => {
  // The owner, 17 October 2026: "why is Maya not showing in the onboarding dashboard if she is still missing items".
  const [waiting, invited, started, declined] = ["fictional.list.waiting@wisc.edu", "fictional.list.invited@wisc.edu",
    "fictional.list.started@wisc.edu", "fictional.list.declined@wisc.edu"];
  for (const [email, name] of [[waiting, "Wren Waiting"], [invited, "Ivy Invited"], [started, "Sam Started"], [declined, "Dee Declined"]]) {
    assert.equal((await apply(email, name)).ok, true, email);
  }
  const id = async (email) => (await applications(email))[0].id;
  for (const [email, decision] of [[invited, "invite"], [declined, "decline"]]) {
    const r = await api("applicants.decide", { id: await id(email), decision, notify: false }, { cookie: mc });
    assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  }
  // Two waiting for a decision (applications here are invited as they arrive), one with onboarding already on record
  // under their address (an old Google Form, uploaded).
  await sql(`UPDATE applicants SET status = 'applied' WHERE email = ANY($1)`, [[waiting, started]]);
  await sql(`INSERT INTO readiness_events (source_event_id, email, kind, value, occurred_at, source) VALUES ('fictional:list:1', $1, 'rrr', TRUE, NOW(), 'upload')`, [started]);

  const r = await api("member.pipeline", {}, { cookie: mc });
  const listed = Object.fromEntries(r.applicants.map((a) => [a.email, a]));
  assert.deepEqual(Object.keys(listed).filter((e) => e.startsWith("fictional.list.")).sort(), [declined, invited, started, waiting],
    "past the decision, onboarding on record, or still waiting for review with nothing done yet — the list is where Membership works on all three (filter fix, 21 November 2026); since the combine (3 December 2026) the declined ride along too, folded at the bottom as Applicants > All had them");
  assert.equal(listed[declined].stage, "declined", "the declined one rides along at its own stage");
  const ivy = listed[invited];
  assert.deepEqual([ivy.applicantId, ivy.name, ivy.stage], [await id(invited), "Ivy Invited", "invited"]);
  assert.deepEqual(Object.keys(ivy.readiness.requirements), ["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"]);
  assert.equal(listed[started].readiness.requirements.rrr.done, true, "read from the evidence held under their address");
  assert.equal(listed[started].readiness.requirements.agreement.done, false);
  assert.equal(r.people.some((p) => p.email === invited), false, "no account, so not among the accounts");
});

test("the sync runs every half hour (09:00–21:00 Madison, in quiet.mjs), and the morning emails' hour is a setting", async () => {
  const { config } = await import("../netlify/functions/sync.mjs");
  assert.equal(config.schedule, "*/30 * * * *");
  const { SETTING_RULES } = await import("../netlify/lib/settings.mjs");
  assert.equal(SETTING_RULES["mail.morning_hour"].perm, "settings.workflow");
  assert.equal(SETTING_RULES["mail.morning_hour"].valid(24), false);
  const { morning } = await import("../netlify/lib/morning.mjs");
  // 13:30 UTC on 12 October 2026 is 8:30 in Madison.
  const at = new Date("2026-10-12T13:30:00Z");
  assert.deepEqual(await tx((t) => morning(t, at)), { day: "2026-10-12", hour: 8, at: 9, due: false });
  await setSettingRaw("mail.morning_hour", 8);
  assert.equal((await tx((t) => morning(t, at))).due, true);
  await setSettingRaw("mail.morning_hour", 9);
});
