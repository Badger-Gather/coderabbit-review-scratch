/* The two supporter-email features (the owner, 23 November 2026):
 *  1. The portal-changes email: one email to this year's active Student Supporters saying
 *     the portal has changed — shown first, once each, Membership only, never to someone
 *     suspended or no longer active, holdable like the transition email beside it.
 *  2. Write an Email: an email written from scratch and sent to an audience the site
 *     already addresses. Sending sends it once, as written, and saves nothing (the
 *     combine, 3 December 2026: Email Templates is the only place template wording is
 *     written); saving it as a template is its own press, which publishes it with the
 *     other email templates — served in the portal's template list, editable through the
 *     editor's own save (its definition fields kept), and reusable for a later send.
 *     Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, drain, mailTo } from "./helpers.mjs";
import { digest } from "../netlify/lib/content.mjs";

const MEMBERSHIP = "morgan.lee@example.org";   // Membership Coordinator: membership.year
const EDITOR = "casey.kim@example.org";        // Technical Coordinator: content.edit + content.publish
const SUPPORTER = "alex.moreno@example.org";   // active Student Supporter, no send permission
const SUSPENDED = "hollis.park@example.org";
const LAPSED = "gray.lindqvist@example.org";
let db, ck, active;

const ACTIVE_SQL = `SELECT COUNT(*)::int AS n FROM people p JOIN supporter_years y ON y.person_id = p.id AND y.annual_status = 'Active'
  JOIN program_years py ON py.label = y.program_year AND py.is_current
  WHERE p.account_kind = 'intranet' AND p.intranet_active AND NOT p.removed_from_spill AND p.suspended_at IS NULL`;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  ck = await sessionFor(MEMBERSHIP);
  active = (await sql(ACTIVE_SQL))[0].n;
});
after(async () => { await db.close(); await closeAdmin(); });

const headEmail = async () => {
  const h = (await sql(`SELECT version FROM content_heads WHERE scope = 'email'`))[0];
  if (!h) return { version: 0, data: {} };
  const v = (await sql(`SELECT data FROM content_versions WHERE scope = 'email' AND version = $1`, [h.version]))[0];
  return { version: h.version, data: v.data };
};

test("the portal-changes email is shown first, then goes once to each active Student Supporter", async () => {
  assert.ok(active >= 3, `the fixtures have active supporters (${active})`);
  await sql(`UPDATE people SET suspended_at = NOW() WHERE lower(email) = $1`, [SUSPENDED]);
  const s0 = await api("member.portalUpdate", {}, { cookie: ck });
  assert.equal(s0.ok, true, JSON.stringify(s0));
  assert.deepEqual([s0.open, s0.told], [active - 1, 0], "nobody suspended");

  const pv = await api("member.emailPortalUpdate", { preview: true }, { cookie: ck });
  assert.equal(pv.ok, true, JSON.stringify(pv));
  assert.equal(Number(pv.total), active - 1);
  assert.equal(pv.previews[0].subject, "What’s new in the SPILL portal", "the proposed draft, as stored in the template");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'portal_update'`))[0].n, 0, "the preview sent nothing");

  const r = await api("member.emailPortalUpdate", {}, { cookie: ck });
  assert.equal(r.queued, active - 1, JSON.stringify(r));
  assert.equal((await api("member.emailPortalUpdate", {}, { cookie: ck })).queued, 0, "once each");
  const s1 = await api("member.portalUpdate", {}, { cookie: ck });
  assert.deepEqual([s1.open, s1.told], [active - 1, active - 1]);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages m JOIN people p ON p.id::text = m.recipient_ref
    WHERE m.kind = 'portal_update' AND lower(p.email) = $1`, [SUSPENDED]))[0].n, 0);

  // Someone no longer active by the time it goes is passed over at send time.
  await sql(`UPDATE supporter_years SET annual_status = 'Inactive' WHERE person_id = (SELECT id FROM people WHERE lower(email) = $1)`, [LAPSED]);
  await drain();
  assert.equal(mailTo(LAPSED).filter((m) => m.subject === "What’s new in the SPILL portal").length, 0, "no longer active");
  const sent = mailTo(SUPPORTER).filter((m) => m.subject === "What’s new in the SPILL portal");
  assert.equal(sent.length, 1, "the email arrives");
  assert.match(sent[0].html || sent[0].text || "", /Central time/, "it says what changed");
  assert.match(sent[0].html || sent[0].text || "", /\/portal\//, "with the portal link");
  await sql(`UPDATE people SET suspended_at = NULL WHERE lower(email) = $1`, [SUSPENDED]);
  await sql(`UPDATE supporter_years SET annual_status = 'Active' WHERE person_id = (SELECT id FROM people WHERE lower(email) = $1)`, [LAPSED]);
});

test("only Membership can send the portal-changes email", async () => {
  const supporter = await sessionFor(SUPPORTER);
  assert.equal((await api("member.emailPortalUpdate", {}, { cookie: supporter })).code, "perm.denied");
  assert.equal((await api("member.portalUpdate", {}, { cookie: supporter })).status, 403);
});

test("Write an Email: the audiences are the ones the caller may already write to", async () => {
  const mine = await api("mail.custom.data", {}, { cookie: ck });
  assert.equal(mine.ok, true, JSON.stringify(mine));
  const supporters = mine.audiences.find((a) => a.id === "supporters");
  assert.ok(supporters, "Membership may write to the supporters");
  assert.equal(supporters.count, active, "the same active Student Supporters as the portal-changes email");
  assert.ok(mine.audiences.some((a) => a.id === "coordinators" && a.count >= 3), "and to the coordinators");
  assert.ok(mine.audiences.some((a) => a.id === "applicants"), "and to the applicants Membership already manages");
  assert.deepEqual(mine.templates, [], "no saved templates yet");

  const supporter = await sessionFor(SUPPORTER);
  const none = await api("mail.custom.data", {}, { cookie: supporter });
  assert.deepEqual(none.audiences, [], "a Student Supporter may write to nobody");
  const refused = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-x1",
    create: { name: "Nope", subject: "Nope", heading: "Nope", body: "Nope" } }, { cookie: supporter });
  assert.equal(refused.status, 403, JSON.stringify(refused));
});

const CREATE = { name: "Winter Social Invite", subject: "Winter social on Friday", heading: "Winter social",
  body: "Hi {{first_name}},\n\nBring a friend.", buttonLabel: "Open the portal", buttonLink: "portal" };
const KEY = "custom_winter_social_invite";

test("an email written from scratch is sent to the audience and saves no template", async () => {
  const beforeSend = await headEmail();
  const r = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-0001", create: CREATE }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.queued, active);
  assert.deepEqual([r.template.key, r.template.created], [KEY, false], "sending creates no template");

  const afterSend = await headEmail();
  assert.equal(afterSend.version, beforeSend.version, "the email content is untouched by the send");
  assert.ok(!(afterSend.data.templates || {})[KEY], "no template was published");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'custom_email'
    AND template_key = $1`, [KEY]))[0].n, active, "one queued email each");

  await drain();
  const got = mailTo(SUPPORTER).filter((m) => m.subject === "Winter social on Friday");
  assert.equal(got.length, 1, "the email arrives, with the wording as written");
  assert.match(got[0].html || got[0].text || "", /Hi Alex,/, "with the recipient's first name filled in");
  assert.match(got[0].html || got[0].text || "", /Bring a friend\./);
});

test("Keep as a Template publishes the email with the other templates", async () => {
  const mailedBefore = (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'custom_email'`))[0].n;
  const r = await api("mail.custom.saveTemplate", { audience: "supporters", create: CREATE }, { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.template.key, KEY);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'custom_email'`))[0].n,
    mailedBefore, "saving a template queues no mail");

  const head = await headEmail();
  const def = head.data.templates[KEY];
  assert.ok(def && def.custom === true && def.label === "Winter Social Invite", "the definition is published with the email content");

  // It lives with the other templates: the portal's own template list serves it.
  const editor = await sessionFor(EDITOR);
  const portal = await api("portal.emailContent", {}, { cookie: editor });
  assert.ok(portal.email.templateKeys.includes(KEY), "in the editor's template list");
  assert.equal(portal.email.templates[KEY].label, "Winter Social Invite");

  // A taken name is refused, and the audience's send permission governs saving too.
  const dupe = await api("mail.custom.saveTemplate", { audience: "supporters", create: CREATE }, { cookie: ck });
  assert.equal(dupe.ok, false);
  assert.equal(dupe.code, "mail.custom_exists", JSON.stringify(dupe));
  const supporter = await sessionFor(SUPPORTER);
  const refused = await api("mail.custom.saveTemplate", { audience: "supporters",
    create: { name: "Nope", subject: "Nope", heading: "Nope", body: "Nope" } }, { cookie: supporter });
  assert.equal(refused.status, 403, JSON.stringify(refused));
});

test("a composed email goes through the preview pop-up like the other group sends", async () => {
  const create = { name: "Previewed Note", subject: "A previewed hello", heading: "Hello",
    body: "Written for the preview test.", buttonLabel: "", buttonLink: "portal" };
  const payload = { audience: "supporters", batch: "test-batch-preview1", create };
  const beforePreview = await headEmail();
  const shown = await api("mail.custom.send", { ...payload, preview: true }, { cookie: ck });
  assert.equal(shown.ok, true, JSON.stringify(shown));
  assert.equal(shown.previews[0].subject, "A previewed hello", "the preview draws the composed wording");
  assert.ok(shown.previews[0].html.includes("Written for the preview test."));
  const sent = await api("mail.custom.send", { ...payload, previewHash: shown.previewHash }, { cookie: ck });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  assert.equal(sent.queued, active);
  assert.equal(sent.template.created, false);
  assert.equal((await headEmail()).version, beforePreview.version, "the previewed send published nothing either");
  await drain();
  assert.equal(mailTo(SUPPORTER).filter((m) => m.subject === "A previewed hello").length, 1, "the previewed email arrives as shown");
});

test("the saved template edits through the editor's save and sends again with the new wording", async () => {
  const editor = await sessionFor(EDITOR);
  const before = await headEmail();
  const stored = before.data.templates[KEY];
  const value = { ...stored, subject: "Winter social — new date" };
  const saved = await api("editor.save", { scope: "email", changes: { [`templates.${KEY}`]: { value, base: digest(stored) } } }, { cookie: editor });
  assert.equal(saved.published, true, JSON.stringify(saved));
  const afterSave = await headEmail();
  assert.equal(afterSave.data.templates[KEY].subject, "Winter social — new date", "the wording changed");
  assert.equal(afterSave.data.templates[KEY].custom, true, "and the definition survived the save");
  assert.equal(afterSave.data.templates[KEY].label, "Winter Social Invite");
  assert.equal(afterSave.data.templates[KEY].audience, "supporter");

  const again = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-0002", templateKey: KEY }, { cookie: ck });
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.deepEqual([again.queued, again.template.created], [active, false], "a saved template sends again, to everyone");
  await drain();
  assert.equal(mailTo(SUPPORTER).filter((m) => m.subject === "Winter social — new date").length, 1, "with the edited subject");
});

test("Write an Email refuses what it must: a taken name, an unknown audience, an empty send", async () => {
  const dupe = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-0003", create: CREATE }, { cookie: ck });
  assert.equal(dupe.ok, false);
  assert.equal(dupe.code, "mail.custom_exists", JSON.stringify(dupe));
  const unknown = await api("mail.custom.send", { audience: "everyone", batch: "test-batch-0004", templateKey: KEY }, { cookie: ck });
  assert.equal(unknown.status, 400, JSON.stringify(unknown));
  const noSubject = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-0005",
    create: { name: "Another", subject: " ", heading: "Hi", body: "Body" } }, { cookie: ck });
  assert.equal(noSubject.code, "mail.custom_invalid", JSON.stringify(noSubject));
  const noTemplate = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-0006", templateKey: "custom_missing" }, { cookie: ck });
  assert.equal(noTemplate.status, 400, JSON.stringify(noTemplate));
});

test("a custom email stands down for someone suspended before it goes", async () => {
  const r = await api("mail.custom.send", { audience: "supporters", batch: "test-batch-0007", templateKey: KEY }, { cookie: ck });
  assert.equal(r.queued, active, JSON.stringify(r));
  await sql(`UPDATE people SET suspended_at = NOW() WHERE lower(email) = $1`, [SUPPORTER]);
  await drain();
  assert.equal(mailTo(SUPPORTER).filter((m) => m.subject === "Winter social — new date").length, 1, "no second copy while suspended");
  await sql(`UPDATE people SET suspended_at = NULL WHERE lower(email) = $1`, [SUPPORTER]);
});
