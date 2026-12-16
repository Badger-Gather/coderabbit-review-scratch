/* The Leadership Onboarding form port (23 November 2026) — the form, the checklist
 * gate, the skip-and-keep rule, the food split, the acceptance records, the
 * missing-information email, and Badger SPILL's two new doors.
 * Run:  BSI_LOCAL_DB=1 node --test ops/onboarding-port.test.mjs
 *
 * Fixtures are fictional people at example.org addresses. Nicholas's rulings of
 * 23 November 2026 are what is tested: the Wiscard answer is written straight to
 * the field and never read back to the page; food is two answers, the allergens
 * half kept off the profile surface; agreements land as dated acceptances; the
 * form gates `onboarded` and never training; a returning leader's blank answer
 * keeps the answer on record; SPILL's re-send replaces, and its Volunteer
 * Agreement acceptance is recorded here. */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ onbtest: { secret: "onboarding-test-secret-onboarding-test-42" } });
let network = 0;
globalThis.fetch = async () => { network++; throw new Error("Network forbidden in onboarding port tests"); };

const { sql } = await import("../netlify/lib/db.mjs");
const ONB = await import("../netlify/lib/onboarding.mjs");
const { onboardingRoutes: O } = await import("../netlify/actions/onboarding.mjs");
const { spillRoutes: S } = await import("../netlify/actions/spill.mjs");
const { hiringStage, cleanHiringSettings, HIRING_SETTINGS_DEFAULTS } = await import("../netlify/lib/hiring-lifecycle.mjs");
const { FIELDS, readCell } = await import("../netlify/lib/fields.mjs");
const { signatureBase } = await import("../netlify/lib/spill-service.mjs");

const SUPER = { u: "onb-owner@example.org", t: "super", a: true };
const NEW = "onb-new@example.org";
const BACK = "onb-back@example.org";

async function seed(username, name, profile) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${username}, ${name}, 'member', TRUE, FALSE, ${JSON.stringify(profile || {})}::jsonb)
            ON CONFLICT (username) DO UPDATE SET name = EXCLUDED.name, profile = EXCLUDED.profile, active = TRUE`;
}
const person = async (u) => (await sql`SELECT username, name, profile FROM people WHERE username = ${u}`)[0];
const memberReq = () => new Request("https://home.badgersupports.org/api", { method: "POST" });

async function spillCall(action, payload) {
  const raw = JSON.stringify({ action, ...payload });
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", "onboarding-test-secret-onboarding-test-42")
    .update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
  const req = new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "x-spill-key-id": "onbtest", "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig } });
  return S[action].run({ body: JSON.parse(raw), req, rawBody: raw });
}

await test("setup: the fictional people", async () => {
  /* The local database is in-memory and fresh for this run (netlify/lib/db.mjs);
     acceptances could not be cleared in any case — the table is append-only by
     design (migration 008), which the agreement tests below rely on. */
  await seed(SUPER.u, "Onb Owner", {});
  await seed(NEW, "New Leader", { internalTitle: "Peer Facilitator" });
  await seed(BACK, "Returning Leader", { pronouns: "she/her", majors: "History" });
});

await test("a new leader meets every question, and the role comes from the record", async () => {
  const st = await ONB.formStateFor(NEW);
  assert.equal(st.questions.length, 24);
  assert.equal(st.role, "Peer Facilitator");
  assert.equal(st.complete, false);
  const required = st.questions.filter((q) => q.required);
  assert.ok(required.length >= 10, "the required set is present");
  assert.ok(required.filter((q) => q.id !== "preferred-name").every((q) => !q.answered),
    "nothing is answered yet — the name question alone reads the name the account already holds");
  const wis = st.questions.find((q) => q.id === "wiscard");
  assert.equal(wis.value, "", "the Wiscard question never carries a value");
});

await test("the stage gate: the form holds onboarded, never training", async () => {
  const base = { decision: "accepted", submissionStatus: "new", accountUsername: NEW, trainingCompleted: true, ownTraining: true };
  assert.equal(hiringStage({ ...base, onboardingRequired: true, onboardingComplete: false }), "training");
  assert.equal(hiringStage({ ...base, ownTraining: false, onboardingRequired: true, onboardingComplete: false }), "account");
  assert.equal(hiringStage({ ...base, onboardingRequired: true, onboardingComplete: true }), "onboarded");
  assert.equal(hiringStage({ ...base, onboardingRequired: false, onboardingComplete: false }), "onboarded");
  assert.equal(hiringStage({ ...base, trainingCompleted: false, onboardingRequired: true, onboardingComplete: false }), "training",
    "training itself is never blocked by the form");
  const cleaned = cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, onboardingRequired: true });
  assert.equal(cleaned.onboardingRequired, true, "the cycle setting round-trips");
  assert.equal(cleanHiringSettings({ ...HIRING_SETTINGS_DEFAULTS, onboardingRequired: "yes" }), null,
    "a non-boolean onboardingRequired is refused like its neighbours");
});

await test("filing: answers land in the fields, the Wiscard is checked, food is split", async () => {
  const out = await ONB.submitOnboarding(NEW, {
    "preferred-name": "New Leader",
    pronouns: "they/them", majors: "Political Science", wiscard: "123456",
    phone: "608-555-0100", tshirt: "M", "expected-grad": "2028",
    "food-preferences": "Pepperoni; oatmeal raisin cookies", "food-allergies": "Peanuts",
    "agree-constitution": true, "agree-good-standing": true, "agree-media-privacy": true,
  }, { ip: "127.0.0.1", userAgent: "onb-test" });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.ok(out.errors.wiscard, "a Wiscard number that does not begin 5, 6 or 7 is refused, by question");
  assert.equal(out.complete, false, "the refused answer leaves the filing incomplete");
  const p = await person(NEW);
  assert.equal(p.profile.pronouns, "they/them");
  assert.equal(p.profile.foodPreferences, "Pepperoni; oatmeal raisin cookies");
  assert.equal(p.profile.foodAllergies, "Peanuts");
  assert.equal(p.profile.wiscard, undefined, "the refused Wiscard answer was not stored");
  const acc = await sql`SELECT doc_id, version FROM acceptances WHERE username = ${NEW} ORDER BY doc_id`;
  assert.deepEqual(acc.map((r) => r.doc_id),
    ["onboarding:agree-constitution", "onboarding:agree-good-standing", "onboarding:agree-media-privacy"],
    "the three agreements are dated acceptance records");
  const good = await ONB.submitOnboarding(NEW, { wiscard: "512345" }, {});
  assert.equal(good.complete, true, JSON.stringify(good));
  assert.equal((await person(NEW)).profile.wiscard, "512345");
  assert.equal(await ONB.onboardingFiledComplete(NEW, good.missing.length ? "" : (await ONB.currentOnboardingForm()).year), true);
  const st = await ONB.formStateFor(NEW);
  assert.equal(st.complete, true);
  assert.equal(st.questions.find((q) => q.id === "wiscard").value, "", "the stored Wiscard number is still never shown");
  assert.equal(st.questions.find((q) => q.id === "agree-constitution").answered, true);
});

await test("the food split's visibility: allergens are not a profile field", async () => {
  const allergies = FIELDS.find((f) => f.key === "foodAllergies");
  const prefs = FIELDS.find((f) => f.key === "foodPreferences");
  assert.equal(allergies.profile, false, "allergens stay off the member account page's own-fields list");
  assert.notEqual(prefs.profile, false, "preferences are an ordinary field");
});

await test("skip and keep: a blank answer leaves the record's answer standing", async () => {
  const before = await ONB.formStateFor(BACK);
  assert.equal(before.questions.find((q) => q.id === "pronouns").answered, true);
  assert.equal(before.questions.find((q) => q.id === "pronouns").value, "she/her");
  const out = await ONB.submitOnboarding(BACK, { pronouns: "", majors: "" }, {});
  assert.equal(out.ok, true);
  const p = await person(BACK);
  assert.equal(p.profile.pronouns, "she/her", "the blank pronoun answer kept the record's");
  assert.equal(p.profile.majors, "History", "the blank majors answer kept the record's");
  assert.ok(out.missing.includes("Pronouns") === false, "a kept answer is not missing");
});

await test("Lead Peer Facilitator is a role level now, between Peer Facilitator and Coordinator", async () => {
  const f = FIELDS.find((x) => x.key === "roleLevel");
  const i = f.choices.indexOf("Lead Peer Facilitator");
  assert.ok(i > 0, "the level is in the choices");
  assert.equal(f.choices[i - 1], "Coordinator");
  assert.equal(f.choices[i + 1], "Peer Facilitator");
  assert.equal(readCell(f, "Lead Peer Facilitator").value, "Lead Peer Facilitator", "the level is a value the field takes");
});

await test("the editor: questions are data, saved as a new version, checked on the way in", async () => {
  assert.equal(ONB.cleanQuestions([{ id: "role-q", kind: "profile", label: "Role", field: "roleLevel" }]), null,
    "a profile question may not bind to a role field");
  const form = await ONB.currentOnboardingForm();
  const reworded = form.questions.map((q) => (q.id === "comments" ? { ...q, label: "Anything else" } : q));
  const saved = await O.adminOnboardingSaveForm.run({ body: { year: form.year, questions: reworded }, session: SUPER });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(saved.form.version, form.version + 1, "a save is a new version, never an edit in place");
  const now = await ONB.currentOnboardingForm();
  assert.equal(now.questions.find((q) => q.id === "comments").label, "Anything else");
  const refused = await O.adminOnboardingSaveForm.run({ body: { year: form.year, questions: [{ id: "x", kind: "profile", label: "Role", field: "roleLevel" }] }, session: SUPER });
  assert.equal(refused.ok, false, "the door refuses what the cleaner refuses");
});

await test("the missing list and the email: queued once per person per version", async () => {
  const list = await ONB.onboardingMissingList();
  const back = list.people.find((p) => p.username === BACK);
  assert.ok(back, "the returning leader who has not filed is on the list");
  assert.ok(!list.people.find((p) => p.username === NEW), "the leader who filed is not");
  const member = { u: BACK, t: "member", a: true };
  const denied = await O.adminOnboardingRemind.run({ req: memberReq(), session: member });
  assert.equal(denied.ok, false, "the remind press is a super admin's");
  const first = await ONB.queueOnboardingMissing({ actor: SUPER.u, origin: "https://home.badgersupports.org" });
  assert.ok(first.queued >= 1, JSON.stringify(first));
  const rows = await sql`SELECT dedupe_key, subject FROM mail_outbox WHERE kind = 'onb_missing' AND username = ${BACK}`;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].subject, "Your Badger Supports onboarding form is not finished");
  const second = await ONB.queueOnboardingMissing({ actor: SUPER.u, origin: "https://home.badgersupports.org" });
  assert.equal(second.queued, 0, "the dedupe key holds the second press");
  const claim = await ONB.onboardingClaimable(10);
  assert.ok(claim.length >= 1, "the sender may take the queued email");
});

await test("SPILL's re-send: the newer answer replaces the older one", async () => {
  const out = await spillCall("spillProfileUpdate", { updates: [
    { ref: "onb-spill-1", email: BACK, profile: { phone: "608-555-0199", wiscard: "612345" } },
    { ref: "onb-spill-2", email: "onb-nobody@example.org", profile: { phone: "608-555-0101" } },
  ] });
  assert.equal(out.ok, true, JSON.stringify(out));
  const byRef = Object.fromEntries(out.results.map((r) => [r.ref, r.outcome]));
  assert.equal(byRef["onb-spill-1"], "updated");
  assert.equal(byRef["onb-spill-2"], "unknown");
  const p = await person(BACK);
  const phoneField = FIELDS.find((f) => f.key === "phone");
  assert.equal(p.profile.phone, readCell(phoneField, "608-555-0199").value, "the phone answer crossed as the field reads it");
  assert.equal(p.profile.wiscard, "612345", "SPILL's Wiscard answer crosses under the same rule");
  const again = await spillCall("spillProfileUpdate", { updates: [
    { ref: "onb-spill-3", email: BACK, profile: { phone: "608-555-0199" } },
  ] });
  assert.equal(again.results[0].outcome, "current", "the same answer again changes nothing");
});

await test("SPILL's Volunteer Agreement: recorded here as a dated acceptance", async () => {
  const sha = crypto.createHash("sha256").update("fictional agreement words").digest("hex");
  const at = new Date(Date.now() - 60000).toISOString();
  const item = { ref: "onb-agr-1", email: BACK, version: "3", sha256: sha, acceptedAt: at };
  const out = await spillCall("spillAgreementAcceptance", { acceptances: [item] });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.results[0].outcome, "recorded");
  const rows = await sql`SELECT doc_id, version, assent_method FROM acceptances WHERE username = ${BACK} AND doc_id = 'spill-volunteer-agreement'`;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].version, "3");
  const again = await spillCall("spillAgreementAcceptance", { acceptances: [item] });
  assert.equal(again.results[0].outcome, "existing", "the same ref with the same facts answers existing");
  const reused = await spillCall("spillAgreementAcceptance", { acceptances: [{ ...item, sha256: crypto.createHash("sha256").update("other words").digest("hex") }] });
  assert.equal(reused.results[0].outcome, "refused", "the same ref with different facts is refused");
  assert.equal(reused.results[0].reason, "ref-reused");
});

await test("the headshot is held to the profile photo's ceiling", async () => {
  /* The headshot becomes the profile photo, and the photo SPILL carries is
     held to PHOTO_MAX_CHARS (netlify/lib/store.mjs). The form used to accept
     a headshot up to the general image ceiling (IMG_MAX_CHARS), which the
     SPILL-facing side then read as no photo at all. */
  const { PHOTO_MAX_CHARS, IMG_MAX_CHARS } = await import("../netlify/lib/store.mjs");
  const PHOTO = "onb-photo@example.org";
  await seed(PHOTO, "Photo Leader", { internalTitle: "Peer Facilitator" });
  const stored = async () => {
    const rows = await sql`SELECT value FROM kv WHERE key = ${"photo:" + PHOTO}`;
    return rows.length ? rows[0].value : null;
  };
  const big = "data:image/jpeg;base64," + "A".repeat(PHOTO_MAX_CHARS * 4);
  assert.ok(big.length > PHOTO_MAX_CHARS && big.length <= IMG_MAX_CHARS,
    "the fixture sits between the two ceilings, where the defect lived");
  const refused = await ONB.submitOnboarding(PHOTO, { headshot: big }, {});
  assert.equal(refused.ok, true, JSON.stringify(refused));
  assert.ok(refused.errors.headshot, "an over-ceiling headshot is refused, by question");
  assert.equal(await stored(), null, "the refused headshot was not stored as the profile photo");
  const small = "data:image/jpeg;base64," + "A".repeat(1000);
  const accepted = await ONB.submitOnboarding(PHOTO, { headshot: small }, {});
  assert.equal(accepted.errors.headshot, undefined, JSON.stringify(accepted));
  assert.equal(await stored(), small, "an in-ceiling headshot is stored as the profile photo");
});

await test("no network was used", async () => { assert.equal(network, 0); });
