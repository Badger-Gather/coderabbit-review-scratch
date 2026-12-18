/* Badger Supports Connect accounts for applicants: once the onboarding forms are in, SPILL asks the intranet (the
 * fake one, over real HTTP) for the account as soon as that commits (the worker is the fallback), links the person it sends back, emails them
 * and reminds them until they sign in. "Set up my account" on /join/ mints a one-time link to choose a
 * password. Fictional people and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo, cookieValue } from "./helpers.mjs";
import { DEFAULT_FORMS, COMFORT_OPTIONS, EXPERIENCE_OPTIONS } from "../site/shared/forms.mjs";

const KEY_ID = "connect-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const MEMBERSHIP = "morgan.lee@example.org";
const NEW = "fictional.connect.new@wisc.edu";
const HAS = "fictional.connect.has@wisc.edu";
const OFF = "fictional.connect.off@wisc.edu";
const MANUAL = "fictional.connect.manual@wisc.edu";
const JOIN = "__Host-spill_join";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c60000000049454e44ae426082", "hex").toString("base64");

let db, fake, staff, tx, TASKS;

before(async () => {
  // The intranet credential is set before the database, so the config the app reads includes it.
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { [KEY_ID]: { secret: SECRET } },
    ssoSecret: crypto.randomBytes(32).toString("hex"), clients: { "badger-spill": { redirect: "http://localhost:8888/api/auth/callback" } } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ TASKS } = await import("../netlify/lib/domain/worker.mjs"));
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("applications.open", true);
  staff = await sessionFor(MEMBERSHIP);
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET"]) delete process.env[k];
});

const applicant = async (email) => (await sql(`SELECT * FROM applicants WHERE lower(email) = $1`, [email]))[0];
const queued = async (id, kind) => sql(`SELECT * FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = $1 AND kind = $2 ORDER BY not_before NULLS FIRST, created_at`, [String(id), kind]);
const connectRun = () => tx((t) => TASKS.connect(t));
const matrixOf = (key, option) => Object.fromEntries(DEFAULT_FORMS[key].sections[0].questions[0].rows.map((r) => [r.id, option]));
const tokenIn = (m) => { const x = /\/join\/#t=([A-Za-z0-9_-]+)/.exec((m && m.text) || ""); return x ? x[1] : ""; };

/* Apply, come to training, send every onboarding form: the whole path up to the Connect account. */
async function upToConnect(email, name, { forms = true, beforeForms = null } = {}) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%' OR bucket LIKE 'join%'`);
  const r = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name, pronouns: "they/them", email, phone: "608-555-0100", graduation: "Spring 2028",
    why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-2", ai: true } });
  assert.equal(r.ok, true, JSON.stringify(r));
  await drain();
  const ex = await api("join.exchange", { token: tokenIn(mailTo(email).filter((m) => tokenIn(m)).pop()) });
  const ck = cookieValue(ex.setCookies, JOIN);
  const a = await applicant(email);
  assert.equal((await api("applicants.attendance", { ids: [a.id], value: "attended" }, { cookie: staff })).changed, 1);
  if (!forms) return { id: a.id, ck };
  if (beforeForms) await beforeForms(a);
  const tf = await api("join.submit", { form: "topic_form", answers: { comfort: matrixOf("topic_form", COMFORT_OPTIONS[1]) } }, { cookie: ck });
  assert.equal(tf.ok, true, JSON.stringify(tf));
  assert.equal((await api("join.submit", { form: "resource_form", answers: { experience: matrixOf("resource_form", EXPERIENCE_OPTIONS[2]) } }, { cookie: ck })).ok, true);
  const up = (question, file, data) => api("join.upload", { form: "onboarding_form", question, name: file, dataBase64: data }, { cookie: ck });
  const rrr = (await up("rrr", "rrr.png", PNG)).file;
  const ob = await api("join.submit", { form: "onboarding_form", answers: { rrr: rrr.id, win: true, wiscard: "123456", ...PROFILE } }, { cookie: ck });
  assert.equal(ob.ok, true, JSON.stringify(ob));
  // WF-19: the uploaded file counts only once a Membership or Operations reviewer marks it
  // checked; that check is what completes the forms, so it belongs to this path now.
  const detail = await api("applicants.detail", { id: a.id }, { cookie: staff });
  const respId = detail.responses.find((r) => r.form_key === "onboarding_form").id;
  const resp = await api("applicants.response", { id: respId }, { cookie: staff });
  assert.equal(resp.files.length, 1);
  for (const f of resp.files) assert.equal((await api("applicants.fileCheck", { id: f.id }, { cookie: staff })).ok, true);
  // The Agreement is a form of its own now, and it is the last one in.
  const ag = await api("join.submit", { form: "agreement_form", answers: { agree: true } }, { cookie: ck });
  assert.equal(ag.ok, true, JSON.stringify(ag));
  return { id: a.id, ck };
}

const S = {};

// The onboarding form's profile questions, answered; LinkedIn is left blank.
const PROFILE = { tshirt: "M", majors: "Fictional Studies", fav_program: "Badger SPILL", fun_fact: "Has a fictional fun fact.", bio: "A fictional biography, a few sentences long.", instagram: "@fictional.robin", linkedin: "" };

test("the last form in makes the account at once, links the person, emails them and queues reminders", async () => {
  // Made as soon as the last form commits (lib/after-commit.mjs), not at the next worker run: the owner wants sign-up
  // "almost seamless".
  const { id, ck } = await upToConnect(NEW, "Robin Fictional");
  S.newId = id; S.newCk = ck;
  const a = await applicant(NEW);
  assert.equal(a.connect_status, "created");
  assert.equal((await api("join.view", {}, { cookie: ck })).view.applicant.connect, "created");
  assert.ok(a.person_id, "the person the intranet sent back is linked by address");
  const p = (await sql(`SELECT * FROM people WHERE id = $1`, [a.person_id]))[0];
  assert.equal(p.email, NEW);
  assert.match(p.intranet_subject, /^sub_fx_made_/);
  assert.deepEqual(p.intranet_roles, ["SPILL Student Supporter"]);
  assert.ok(fake.state.made.has(p.intranet_subject));
  // The account's profile starts with their own answers: phone and graduation from the application, the rest from onboarding.
  assert.deepEqual(fake.state.person(p.intranet_subject).profile, { phone: a.phone, expectedGrad: "Spring 2028", tshirt: "M", majors: "Fictional Studies",
    favProgram: "Badger SPILL", funFact: "Has a fictional fun fact.", bio: "A fictional biography, a few sentences long.", instagram: "@fictional.robin" });
  assert.ok(a.phone, "the application's phone number");

  assert.equal((await queued(id, "connect_setup")).length, 1);
  const nudges = await queued(id, "connect_reminder");
  assert.equal(nudges.length, 3, "three reminders a week apart");
  const days = nudges.map((m) => Math.round((new Date(m.not_before) - Date.now()) / 86400000));
  assert.deepEqual(days, [7, 14, 21]);
  await drain();
  const mail = mailTo(NEW).filter((m) => /Connect account is ready/.test(m.subject));
  assert.equal(mail.length, 1);
  assert.match(mail[0].text, /\/join\/#t=/);

  // Running again asks for nothing more.
  assert.deepEqual(await connectRun(), { made: 0 });
  const st = (await sql(`SELECT * FROM integration_status WHERE component = 'intranet.connect'`))[0];
  assert.ok(st && st.last_success_at, "health records the run");
});

test("Set up my account: a one-time intranet link; once the password is chosen it's ready, and signing in stops the reminders", async () => {
  const v = (await api("join.view", {}, { cookie: S.newCk })).view;
  assert.deepEqual([v.applicant.connected, v.applicant.connect, v.applicant.signedIn], [true, "created", false]);
  const r = await api("join.connect_setup", {}, { cookie: S.newCk });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.url.startsWith(`${fake.url}/spill-welcome.html#t=`), r.url);
  const token = new URL(r.url).hash.replace(/^#t=/, "");
  const post = (body) => fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillAccountSetup", ...body }) }).then((x) => x.json());
  const peek = await post({ token });
  assert.deepEqual([peek.ok, peek.email, peek.next], [true, NEW, "http://localhost:8888/portal/"]);
  assert.equal((await post({ token, password: "fictional-pass-1" })).ok, true);
  assert.equal((await api("join.connect_setup", {}, { cookie: S.newCk })).ready, true);

  // Signing in to SPILL (here: a staff session for the linked person) stands the reminders down.
  const a = await applicant(NEW);
  const { createStaffSession } = await import("../netlify/lib/sessions.mjs");
  await tx((t) => createStaffSession(t, a.person_id));
  assert.equal((await api("join.view", {}, { cookie: S.newCk })).view.applicant.signedIn, true);
  await sql(`UPDATE outbound_messages SET not_before = NOW() - INTERVAL '1 minute' WHERE recipient_ref = $1 AND kind = 'connect_reminder'`, [String(S.newId)]);
  await drain();
  const nudges = await queued(S.newId, "connect_reminder");
  assert.ok(nudges.every((m) => m.status === "suppressed" && m.suppressed_reason === "signed in"), JSON.stringify(nudges.map((m) => [m.status, m.suppressed_reason])));
});

test("an address that already has an account is linked, not made again; a switched-off one waits for a director", async () => {
  fake.state.addPerson({ sub: "sub_fx_has", email: HAS, name: "Harlow Fictional", spillRoles: [], profile: { tshirt: "L", majors: "  " } });
  fake.state.addPerson({ sub: "sub_fx_off", email: OFF, name: "Oakley Fictional", spillRoles: [], active: false });
  const has = await upToConnect(HAS, "Harlow Fictional");
  const off = await upToConnect(OFF, "Oakley Fictional");
  assert.deepEqual(await connectRun(), { made: 0 }, "both were answered when their last form went in");

  const h = await applicant(HAS);
  assert.equal(h.connect_status, "existing");
  const hp = (await sql(`SELECT * FROM people WHERE id = $1`, [h.person_id]))[0];
  assert.equal(hp.intranet_subject, "sub_fx_has");
  assert.deepEqual(hp.intranet_roles, ["SPILL Student Supporter"], "SPILL Student Supporter added because they held no SPILL role");
  assert.equal(fake.state.made.has("sub_fx_has"), false);
  const hasProfile = fake.state.person("sub_fx_has").profile;
  assert.equal(hasProfile.tshirt, "L", "a field the member already filled is never overwritten");
  assert.deepEqual([hasProfile.majors, hasProfile.expectedGrad, !!hasProfile.phone], ["Fictional Studies", "Spring 2028", true], "blank ones are filled");
  assert.deepEqual(fake.state.person("sub_fx_off").profile, {}, "nothing is written for a switched-off account");
  assert.equal((await queued(has.id, "connect_existing")).length, 1);
  assert.deepEqual(await api("join.connect_setup", {}, { cookie: has.ck }).then((r) => r.existing), true, "nothing to set up: they have a password");

  const o = await applicant(OFF);
  assert.deepEqual([o.connect_status, o.person_id], ["inactive", null]);
  assert.equal((await queued(off.id, "connect_setup")).length + (await queued(off.id, "connect_existing")).length, 0, "no email says anything about the account");
  assert.equal((await api("join.connect_setup", {}, { cookie: off.ck })).code, "connect.not_ready");
  const detail = await api("applicants.list", { q: "oakley" }, { cookie: staff });
  assert.equal(detail.applicants[0].connect, "inactive");
});

test("manual: nothing is asked until Membership presses the button; an unreachable intranet is tried again, then marked", async () => {
  await setSettingRaw("applications.connect_accounts", "manual");
  const m = await upToConnect(MANUAL, "Marlow Fictional");
  assert.equal((await applicant(MANUAL)).connect_status, "");
  assert.equal((await api("join.view", {}, { cookie: m.ck })).view.applicant.connect, "");

  const sup = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("applicants.connect", { id: m.id }, { cookie: sup })).code, "perm.denied");

  // The intranet refuses the signature (a wrong secret): the try made when the button is pressed counts a failure, and
  // so does each worker run after it; the fifth marks it.
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  process.env.INTRANET_SERVICE_SECRET = crypto.randomBytes(32).toString("hex");
  resetConfig();
  try {
    const r = await api("applicants.connect", { id: m.id }, { cookie: staff });
    assert.deepEqual([r.ok, r.status], [true, "queued"]);
    const tried = await applicant(MANUAL);
    assert.deepEqual([tried.connect_status, tried.connect_attempts], ["queued", 1], "asked at once, and still queued for the worker");
    for (let i = 0; i < 4; i++) await connectRun();
  } finally {
    process.env.INTRANET_SERVICE_SECRET = SECRET;
    resetConfig();
  }
  let a = await applicant(MANUAL);
  assert.deepEqual([a.connect_status, a.connect_attempts, a.person_id], ["failed", 5, null]);
  assert.ok(a.connect_error);
  const st = (await sql(`SELECT * FROM integration_status WHERE component = 'intranet.connect'`))[0];
  assert.ok(st.last_error_at && new Date(st.last_error_at) > new Date(st.last_success_at), "health shows the failure");

  // Try again: it works now, at once.
  assert.equal((await api("applicants.connect", { id: m.id }, { cookie: staff })).status, "queued");
  a = await applicant(MANUAL);
  assert.equal(a.connect_status, "created");
  await setSettingRaw("applications.connect_accounts", "auto");
});

test("a declined or withdrawn applicant gets no Connect account and no Connect email", async () => {
  const s = await upToConnect("fictional.connect.gone@wisc.edu", "Gale Fictional", { forms: false });
  await api("join.withdraw", { confirm: true }, { cookie: s.ck });
  assert.equal((await api("applicants.connect", { id: s.id }, { cookie: staff })).code, "applicant.not_invited");
  // Queued and then withdrawn before the intranet answered: the worker stands it down. (The intranet is unreachable
  // here so the request made as the last form commits fails and leaves it queued.)
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  process.env.INTRANET_SERVICE_SECRET = crypto.randomBytes(32).toString("hex");
  resetConfig();
  let t;
  try { t = await upToConnect("fictional.connect.late@wisc.edu", "Lane Fictional"); }
  finally { process.env.INTRANET_SERVICE_SECRET = SECRET; resetConfig(); }
  assert.equal((await applicant("fictional.connect.late@wisc.edu")).connect_status, "queued");
  await api("join.withdraw", { confirm: true }, { cookie: t.ck });
  await connectRun();
  const a = await applicant("fictional.connect.late@wisc.edu");
  assert.deepEqual([a.connect_status, a.person_id], ["", null]);
  assert.equal(fake.state.people.size, [...fake.state.people.values()].filter((p) => p.email !== "fictional.connect.late@wisc.edu").length);
});

test("a corrected address ends every earlier link and page; no account is asked for until an address is proved", async () => {
  await setSettingRaw("applications.connect_accounts", "manual");
  const TYPO = "fictional.connect.typo@wisc.edu"; const FIXED = "fictional.connect.fixed@wisc.edu";
  const s = await upToConnect(TYPO, "Tam Fictional", { forms: false });
  const oldLink = tokenIn(mailTo(TYPO).filter((m) => tokenIn(m)).pop());
  const ed = await api("applicants.edit", { id: s.id, changes: { email: FIXED }, reason: "typo in the address" }, { cookie: staff });
  assert.deepEqual(ed.changed, ["email"], JSON.stringify(ed));
  assert.equal((await api("join.view", {}, { cookie: s.ck })).code, "applicant.session_expired", "the page opened from the old address closes");
  assert.equal((await api("join.exchange", { token: oldLink })).code, "link.revoked", "and its link opens nothing");
  assert.equal((await applicant(FIXED)).email_confirmed_at, null);
  assert.equal((await api("applicants.connect", { id: s.id }, { cookie: staff })).code, "applicant.unconfirmed");
  // The new address proves itself through its own link; then the account can be asked for.
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'join%'`);
  assert.equal((await api("applicants.resend", { id: s.id }, { cookie: staff })).ok, true);
  await drain();
  assert.equal((await api("join.exchange", { token: tokenIn(mailTo(FIXED).filter((m) => tokenIn(m)).pop()) })).ok, true);
  assert.equal((await api("applicants.connect", { id: s.id }, { cookie: staff })).status, "queued");

  // An application nobody has opened the link of is never sent to Connect, whatever Membership presses.
  const UNOPENED = "fictional.connect.unopened@wisc.edu";
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  assert.equal((await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Uma Fictional", pronouns: "they/them", email: UNOPENED, phone: "608-555-0100",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-2", ai: true } })).ok, true);
  const u = await applicant(UNOPENED);
  assert.equal(u.status, "invited");
  assert.equal((await api("applicants.connect", { id: u.id }, { cookie: staff })).code, "applicant.unconfirmed");

  // A withdrawn application's links open nothing.
  await drain();
  const uLink = tokenIn(mailTo(UNOPENED).filter((m) => tokenIn(m)).pop());
  assert.equal((await api("applicants.withdraw", { id: u.id, confirm: true }, { cookie: staff })).ok, true);
  assert.equal((await api("join.exchange", { token: uLink })).code, "link.revoked");
  await setSettingRaw("applications.connect_accounts", "auto");
});

test("Membership can confirm an unproved address by hand, behind I understand, and the account is asked for", async () => {
  await setSettingRaw("applications.connect_accounts", "manual");
  const BYHAND = "fictional.connect.byhand@wisc.edu";
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  assert.equal((await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Bea Fictional", pronouns: "she/her", email: BYHAND, phone: "608-555-0100",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-2", ai: true } })).ok, true);
  const b = await applicant(BYHAND);
  assert.equal(b.email_confirmed_at, null, "nobody opened the link");
  const row = async () => (await api("member.pipeline", {}, { cookie: staff })).applicants.find((x) => x.applicantId === b.id);
  assert.equal((await row()).emailConfirmed, false, "the Membership list knows the address isn't proved");
  assert.equal((await api("applicants.connect", { id: b.id }, { cookie: staff })).code, "applicant.unconfirmed", "Make Connect Account still refuses");

  assert.equal((await api("applicants.confirmAddress", { id: b.id }, { cookie: staff })).code, "applicant.confirm_unticked");
  assert.equal((await applicant(BYHAND)).email_confirmed_at, null, "a refused confirmation proves nothing");
  const supporter = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("applicants.confirmAddress", { id: b.id, understood: true }, { cookie: supporter })).status, 403);

  const ok = await api("applicants.confirmAddress", { id: b.id, understood: true }, { cookie: staff });
  assert.equal(ok.status, "queued", JSON.stringify(ok));
  const after = await applicant(BYHAND);
  assert.ok(after.email_confirmed_at);
  assert.equal(after.connect_status, "created", "asked for at once, from their application, and made by the stand-in Connect");
  assert.ok(after.person_id, "and linked");
  const ev = (await sql(`SELECT details, actor_id FROM applicant_events WHERE applicant_id = $1 AND kind = 'address_confirmed'`, [b.id]))[0];
  assert.equal(ev.details.reason, undefined, "no reason is kept");
  assert.ok(ev.actor_id, "kept with who confirmed it");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'applicant.address_confirmed' AND target_id = $1`, [b.ref]))[0].n, 1);
  assert.equal(await row(), undefined, "linked, they leave the applications in the Membership list");

  await setSettingRaw("applications.connect_accounts", "auto");
});

test("a test application never reaches the intranet: the emails go to the test mailbox and the page says so", async () => {
  const before = fake.state.calls.filter((c) => c === "spillApplicantAccount").length;
  const t = await upToConnect("fictional.connect.test@wisc.edu", "Tatum Fictional", { forms: false });
  await sql(`UPDATE applicants SET is_test = TRUE WHERE id = $1`, [t.id]);
  const apps = await import("../netlify/lib/domain/applicants.mjs");
  assert.equal((await tx((x) => apps.requestConnect(x, t.id))).status, "test");
  const a = await applicant("fictional.connect.test@wisc.edu");
  assert.deepEqual([a.connect_status, a.person_id], ["test", null]);
  const mail = await queued(t.id, "connect_setup");
  assert.equal(mail.length, 1);
  assert.equal(mail[0].is_test, true);
  assert.equal((await queued(t.id, "connect_reminder")).length, 3);
  assert.deepEqual(await tx((x) => apps.connectSetup(x, { id: t.id })), { test: true });
  await connectRun();
  assert.equal(fake.state.calls.filter((c) => c === "spillApplicantAccount").length, before, "the intranet was never asked");
});
