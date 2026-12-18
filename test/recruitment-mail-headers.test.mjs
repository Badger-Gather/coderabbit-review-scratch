/* Recruitment mail and compliance rule 5 (ruled 1 December 2026): the recruitment subscription
 * stream is the one stream that works like marketing mail, so its footer carries the organisation's
 * postal address and a claimed message carries a List-Unsubscribe header naming the same
 * per-person unsubscribe the body links to. Every other stream keeps the plain footer and no
 * header. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, sessionFor, api, sql, setSettingRaw, service, SERVICE } from "./helpers.mjs";
import { newCase } from "./flow.mjs";

const ADDRESS = "333 East Campus Mall, Office 38 · Madison, WI 53715";
const KINDS = ["recruitment_intro", "recruitment_training", "recruitment_preferences", "recruitment_summary", "recruitment_custom"];

let db, member, director;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("intake.enabled", true);
  member = await sessionFor("morgan.lee@example.org");
  director = await sessionFor("priya.natarajan@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

test("the postal address is on the recruitment templates' footer and on no other stream's", async () => {
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  for (const kind of KINDS) assert.ok(TEMPLATES[kind].footer.includes(ADDRESS), `${kind} footer carries the address`);
  for (const kind of ["intake_confirmation", "assignment_offer", "final_response", "supporter_welcome"]) {
    if (TEMPLATES[kind]) assert.ok(!TEMPLATES[kind].footer.includes(ADDRESS), `${kind} footer is unchanged`);
  }
});

test("a claimed recruitment message carries the List-Unsubscribe header and the address; other mail carries neither", async () => {
  await newCase({ email: "fictional.headers@wisc.edu" });
  // Approve the recruitment automation and open signup, as the recruitment suite does.
  const event = { id: "existing", name: "Fictional Training", date: "2099-01-01", endDate: "2099-01-01", start: "17:00", end: "18:00", location: "Fictional room", full: false, signupUrl: "https://example.org/register" };
  await sql(`INSERT INTO training_event_snapshots(source_version,events) VALUES($1,$2)`, [randomUUID(), JSON.stringify([event])]);
  const v = await api("member.recruitment", {}, { cookie: member });
  assert.equal((await api("member.recruitment.approve", { fingerprint: v.automation.fingerprint, expectedVersion: 1, reason: "Fictional test" }, { cookie: director })).ok, true);
  assert.equal((await api("member.recruitment.setting", { key: "recruitment.enabled", value: true, expectedVersion: 1, reason: "Fictional test" }, { cookie: member })).ok, true);
  const signup = { name: "Fictional Prospect", email: "fictional.prospect@wisc.edu", message: "", subscribe: true, contactModes: ["training"], commandId: randomUUID(), captchaToken: "XXXX.DUMMY.TOKEN.XXXX" };
  assert.equal((await api("recruitment.submit", signup)).ok, true);

  const introId = (await sql(`SELECT id FROM outbound_messages WHERE kind='recruitment_intro' LIMIT 1`))[0].id;
  const intakeId = (await sql(`SELECT id FROM outbound_messages WHERE kind='intake_confirmation' LIMIT 1`))[0].id;
  const claimed = await service("mail.claim", { max: 50 }, SERVICE.mail);
  const intro = claimed.messages.find((m) => m.id === introId);
  const intake = claimed.messages.find((m) => m.id === intakeId);
  assert.ok(intro, "the introduction was claimed");
  assert.ok(intake, "the intake confirmation was claimed");

  // The header names the same per-person unsubscribe the body button links to.
  const bodyLink = /https?:\/\/[^"\s]+\/get-involved\/#unsubscribe=[A-Za-z0-9_-]+/.exec(intro.html);
  assert.ok(bodyLink, "the body carries the per-person unsubscribe link");
  assert.equal(intro.headers && intro.headers["List-Unsubscribe"], `<${bodyLink[0]}>`);
  const { openSecret } = await import("../netlify/lib/identity.mjs");
  const sub = (await sql(`SELECT unsubscribe_secret FROM recruitment_subscribers WHERE email='fictional.prospect@wisc.edu'`))[0];
  assert.ok(bodyLink[0].includes(openSecret(sub.unsubscribe_secret)), "the header's link is this subscriber's own");

  // The address is in the recruitment body (its footer) and nowhere in the other stream's.
  assert.ok(intro.text.includes(ADDRESS), "recruitment text carries the postal address");
  assert.equal(intake.headers, undefined, "no List-Unsubscribe header on intake mail");
  assert.ok(!intake.text.includes(ADDRESS), "no postal address added to intake mail");
});
