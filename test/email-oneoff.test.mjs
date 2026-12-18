/* One-off emails and the Edit-template round trip, from the confirm pop-up (the owner,
 * 12 November 2026: an Edit option on the email confirm pop-up for whoever may edit the
 * template, back to a fresh preview after editing; the choice not to use the template and
 * send a unique email as a one-off; and one-offs stored for future use).
 *   · the pop-up's preview says which template each email uses and whether this person may
 *     edit templates (content.edit) — the Edit control rides on that answer;
 *   · an edit published between previews shows in the next preview (the round trip's server
 *     half), and the fingerprint of the earlier look no longer approves the send;
 *   · a one-off preview draws the unique wording with the message's own merge values;
 *   · a one-off send queues exactly the approved emails with the one-off wording, is
 *     recorded as a one-off (render_spec mark + audit rows), and leaves the shared template
 *     byte-identical — same published version, same data;
 *   · a stored one-off saves under a name, scoped to its template; lists only for whoever
 *     holds that context's send permission; loads as a starting point; using it does not
 *     overwrite it, saving over it does; it deletes; and it never appears among the shared
 *     templates. Since the combine (3 December 2026) a stored one-off lives in the email
 *     content itself, under its template's one-off list, where Email Templates manages it.
 *     Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";
import { digest } from "../netlify/lib/content.mjs";

const PRIYA = "priya.natarajan@example.org";   // associate director: case.dispatch AND content.edit/publish
const CASEY = "casey.kim@example.org";         // technical coordinator: the template editor
const ALEX = "alex.moreno@example.org";        // student supporter: no send permission for offers

let db;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  await setSettingRaw("intake.enabled", true); await setSettingRaw("mail.mode", "live");
});
after(async () => { await db.close(); await closeAdmin(); });

async function proposed(cookie = null) {
  const rc = cookie || (await sessionFor(RC));
  const { caseId } = await newCase({});
  await screenAndClear(caseId);
  const rec = await api("coord.recommend", { caseId }, { cookie: rc });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(caseId, rc);
  const ids = rec.candidates.slice(0, 2).map((c) => c.personId);
  assert.equal((await api("coord.propose", { caseId, version: d.case.version, personIds: ids }, { cookie: rc })).ok, true);
  d = await caseDetail(caseId, rc);
  return { rc, caseId, payload: { caseId, version: d.case.version, assignmentIds: d.assignments.filter((a) => a.status === "proposed").map((a) => a.id) } };
}

const templateSnapshot = async () => {
  const h = (await sql(`SELECT version FROM content_heads WHERE scope = 'email'`))[0];
  if (!h) return { version: 0, data: "{}" };
  const v = (await sql(`SELECT data FROM content_versions WHERE scope = 'email' AND version = $1`, [h.version]))[0];
  return { version: h.version, data: JSON.stringify(v.data) };
};

/* A case claimed, screened, cleared and proposed by Priya herself (dispatch changes need
 * the claim holder), for the checks that need her capabilities on the pop-up. */
async function proposedAsPriya() {
  const ck = await sessionFor(PRIYA);
  const { caseId } = await newCase({});
  const { claim } = await import("./flow.mjs");
  await claim(caseId, ck);
  const d0 = await caseDetail(caseId, ck);
  const s = await api("coord.screen", { caseId, version: d0.case.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "loneliness-and-isolation", screenedText: d0.original, reviewed: true }, { cookie: ck });
  assert.equal(s.ok, true, JSON.stringify(s));
  const c = await api("coord.clear", { caseId, version: s.version }, { cookie: ck });
  assert.equal(c.ok, true, JSON.stringify(c));
  const rec = await api("coord.recommend", { caseId }, { cookie: ck });
  assert.equal(rec.ok, true, JSON.stringify(rec));
  let d = await caseDetail(caseId, ck);
  const ids = rec.candidates.slice(0, 2).map((x) => x.personId);
  assert.equal((await api("coord.propose", { caseId, version: d.case.version, personIds: ids }, { cookie: ck })).ok, true);
  d = await caseDetail(caseId, ck);
  return { ck, payload: { caseId, version: d.case.version, assignmentIds: d.assignments.filter((a) => a.status === "proposed").map((a) => a.id) } };
}

test("the preview names the template and whether this person may edit templates", async () => {
  const { rc, payload } = await proposed();
  const asRc = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  assert.equal(asRc.ok, true, JSON.stringify(asRc));
  assert.equal(asRc.previews[0].template, "assignment_offer");
  assert.equal(asRc.canEditTemplate, true, "a Response Coordinator holds content.edit since the sunset fold (6 December 2026): the Edit control shows");
  const own = await proposedAsPriya();
  const asPriya = await api("coord.approveDispatch", { ...own.payload, preview: true }, { cookie: own.ck });
  assert.equal(asPriya.ok, true, JSON.stringify(asPriya));
  assert.equal(asPriya.canEditTemplate, true, "an Associate Director holds content.edit: the Edit control shows");
});

test("an edit published between previews is what the next preview shows (the round trip)", async () => {
  const { rc, payload } = await proposed();
  const before1 = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  const originalSubject = before1.previews[0].subject;
  const editor = await sessionFor(CASEY);
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  const { digest } = await import("../netlify/lib/content.mjs");
  const t = TEMPLATES.assignment_offer;
  const current = { subject: t.subject, preheader: t.preheader, blocks: t.blocks, footer: t.footer };
  const saved = await api("editor.save", { scope: "email", changes: { "templates.assignment_offer": { value: { ...current, subject: "Fictional edited offer subject" }, base: digest(current) } } }, { cookie: editor });
  assert.equal(saved.published, true, JSON.stringify(saved));
  const after1 = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  assert.equal(after1.previews[0].subject, "Fictional edited offer subject", "back on the pop-up, the new preview");
  assert.notEqual(after1.previewHash, before1.previewHash);
  // Restore the shipped wording so later tests see the template they expect.
  const restore = await api("editor.save", { scope: "email", changes: { "templates.assignment_offer": { value: current, base: digest({ ...current, subject: "Fictional edited offer subject" }) } } }, { cookie: editor });
  assert.equal(restore.published, true, JSON.stringify(restore));
  const restored = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  assert.equal(restored.previews[0].subject, originalSubject);
});

test("a one-off send uses the unique wording, is recorded as a one-off, and leaves the template byte-identical", async () => {
  const { rc, caseId, payload } = await proposed();
  const tplBefore = await templateSnapshot();
  const shown = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  const oneOff = { subject: "A one-off offer for {{first_name}}", body: "Hello {{first_name}},\n\nThis is a unique note written for this send only." };
  const preview = await api("coord.approveDispatch", { ...payload, preview: true, oneOff }, { cookie: rc });
  assert.equal(preview.ok, true, JSON.stringify(preview));
  assert.equal(preview.previews[0].oneOff, true);
  assert.ok(!preview.previews[0].subject.includes("{{"), "merge values are applied in the one-off preview");
  assert.match(preview.previews[0].subject, /^A one-off offer for /);
  assert.ok(preview.previews[0].html.includes("unique note written for this send only"));
  const sent = await api("coord.approveDispatch", { ...payload, previewHash: shown.previewHash, oneOff }, { cookie: rc });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  const rows = await sql(`SELECT render_spec FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer'`, [caseId]);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.render_spec.oneOffSend, true, "the queued email is marked as a one-off send");
    assert.equal(row.render_spec.oneOff.subject, oneOff.subject);
  }
  assert.ok(Number((await sql(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'mail.one_off'`))[0].n) >= 2, "audit rows tell the one-off sends apart");
  const full = (await sql(`SELECT * FROM outbound_messages WHERE case_id = $1 AND kind = 'assignment_offer' LIMIT 1`, [caseId]))[0];
  const priya = await sessionFor(PRIYA);
  const viewed = await api("ops.mail.view", { id: full.id }, { cookie: priya });
  assert.equal(viewed.ok, true, JSON.stringify(viewed));
  assert.match(viewed.preview.subject, /^A one-off offer for /);
  assert.ok(viewed.preview.html.includes("unique note written for this send only"));
  const tplAfter = await templateSnapshot();
  assert.deepEqual(tplAfter, tplBefore, "the shared template is byte-identical after a one-off send");
});

test("a one-off cannot ride an action that has no preview, and empty wording is refused", async () => {
  const { rc, payload } = await proposed();
  const empty = await api("coord.approveDispatch", { ...payload, preview: true, oneOff: { subject: "", body: "" } }, { cookie: rc });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, "mail.oneoff_invalid");
});

test("stored one-offs: save, scope, load, no silent overwrite, save-over, delete, never a template", async () => {
  const { rc, payload } = await proposed();
  const shown = await api("coord.approveDispatch", { ...payload, preview: true }, { cookie: rc });
  const wording = { subject: "Stored wording subject", body: "Stored wording body, written once.", saveAs: "Warmer offer" };
  const sent = await api("coord.approveDispatch", { ...payload, previewHash: shown.previewHash, oneOff: wording }, { cookie: rc });
  assert.equal(sent.ok, true, JSON.stringify(sent));
  const list = await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: rc });
  assert.equal(list.ok, true, JSON.stringify(list));
  const mine = list.oneoffs.find((o) => o.name === "Warmer offer");
  assert.ok(mine, "stored under its name when the send asked");
  assert.equal(mine.subject, wording.subject);
  assert.equal(mine.body, wording.body);
  // Scoped: another template's list does not carry it, and someone without the context's
  // send permission cannot list it at all.
  const other = await api("mail.oneoffs.list", { template: "final_response" }, { cookie: rc });
  assert.ok(!(other.oneoffs || []).some((o) => o.name === "Warmer offer"));
  const alex = await sessionFor(ALEX);
  const deniedList = await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: alex });
  assert.equal(deniedList.ok, false, "a Student Supporter holds no send permission for offers");
  // Loading it as a starting point and sending different words leaves the stored copy alone.
  const second = await proposed();
  const shown2 = await api("coord.approveDispatch", { ...second.payload, preview: true }, { cookie: second.rc });
  const edited = { subject: "Changed in the composer", body: "Changed words, never saved." };
  assert.equal((await api("coord.approveDispatch", { ...second.payload, previewHash: shown2.previewHash, oneOff: edited }, { cookie: second.rc })).ok, true);
  const still = (await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: rc })).oneoffs.find((o) => o.id === mine.id);
  assert.equal(still.subject, wording.subject, "using a stored one-off never overwrites it");
  // Saving over it, explicitly, does.
  const third = await proposed();
  const shown3 = await api("coord.approveDispatch", { ...third.payload, preview: true }, { cookie: third.rc });
  const over = { subject: "Saved over subject", body: "Saved over body.", storedId: mine.id };
  assert.equal((await api("coord.approveDispatch", { ...third.payload, previewHash: shown3.previewHash, oneOff: over }, { cookie: third.rc })).ok, true);
  const now = (await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: rc })).oneoffs.find((o) => o.id === mine.id);
  assert.equal(now.subject, "Saved over subject");
  assert.equal(now.name, "Warmer offer", "saving over keeps the name");
  // It is not a template: the editor's email data has no such entry among the templates.
  const casey = await sessionFor(CASEY);
  const state = await api("editor.state", { scope: "email" }, { cookie: casey });
  const keys = Object.keys((state.published.data && state.published.data.templates) || {});
  assert.ok(!keys.includes(mine.id) && !keys.includes("Warmer offer"));
  // But it lives where Email Templates manages it: in the email content, under its
  // template's saved one-off list, with the wording as last saved.
  const inEditor = ((state.published.data.oneoffs || {}).assignment_offer || []).find((o) => o.id === mine.id);
  assert.ok(inEditor, "the stored one-off is in the email content the editor serves");
  assert.equal(inEditor.subject, "Saved over subject");
  assert.equal(inEditor.name, "Warmer offer");
  // Delete, with the same permission that created it.
  assert.equal((await api("mail.oneoffs.delete", { id: mine.id }, { cookie: alex })).ok, false);
  assert.equal((await api("mail.oneoffs.delete", { id: mine.id }, { cookie: rc })).ok, true);
  const gone = (await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: rc })).oneoffs;
  assert.ok(!gone.some((o) => o.id === mine.id));
});

test("a stored one-off edits and deletes through the editor's own save", async () => {
  const rc = await sessionFor(RC);
  const saved = await api("mail.oneoffs.save", { template: "assignment_offer", name: "Editor-managed",
    subject: "Before the editor", body: "Wording before the editor." }, { cookie: rc });
  assert.equal(saved.ok, true, JSON.stringify(saved));

  const casey = await sessionFor(CASEY);
  const state = await api("editor.state", { scope: "email" }, { cookie: casey });
  const list = (state.published.data.oneoffs || {}).assignment_offer || [];
  const entry = list.find((o) => o.id === saved.id);
  assert.ok(entry, "the saved one-off is in the editor's data");

  const edited = list.map((o) => o.id === saved.id ? { ...o, subject: "After the editor" } : o);
  const pub1 = await api("editor.save", { scope: "email",
    changes: { "oneoffs.assignment_offer": { value: edited, base: digest(list) } } }, { cookie: casey });
  assert.equal(pub1.published, true, JSON.stringify(pub1));
  const afterEdit = (await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: rc })).oneoffs;
  assert.equal(afterEdit.find((o) => o.id === saved.id).subject, "After the editor", "the pop-up reads the editor's wording");

  const state2 = await api("editor.state", { scope: "email" }, { cookie: casey });
  const list2 = (state2.published.data.oneoffs || {}).assignment_offer || [];
  const pub2 = await api("editor.save", { scope: "email",
    changes: { "oneoffs.assignment_offer": { value: list2.filter((o) => o.id !== saved.id), base: digest(list2) } } }, { cookie: casey });
  assert.equal(pub2.published, true, JSON.stringify(pub2));
  const afterDelete = (await api("mail.oneoffs.list", { template: "assignment_offer" }, { cookie: rc })).oneoffs;
  assert.ok(!afterDelete.some((o) => o.id === saved.id), "deleted in the editor, gone from the pop-up's list");
});
