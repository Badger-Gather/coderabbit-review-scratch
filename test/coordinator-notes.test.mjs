/* Adding notes (the owner, 23 November 2026): any coordinator, and the Associate Director, may
 * add a note wherever SPILL has a standalone note to add. This suite pins the two surfaces whose
 * rule changed, from both directions:
 *   · Leadership Application review notes (advancement.review.note): a Response Coordinator and a
 *     Membership Coordinator can add; the Associate Director can add; a Student Supporter is
 *     refused. (When this suite was written neither coordinator held advancement.review and the
 *     note was all they had; since the sunset fold of 6 December 2026 both hold the whole
 *     Leadership Applications area, so reading and moving are open to them as well — pinned below.)
 *   · The editor's Notes mode (notesSave): a coordinator who is not an editor — the Operations
 *     Coordinator is the standing example — can create a note (stamped with his own name), but
 *     cannot edit that note, and a Student Supporter still cannot create one. (The Membership
 *     Coordinator was the example until the same fold gave that role the website area, editor's
 *     capability included.)
 * Reading the list joined adding on 24 November 2026 (the owner): the list is part of adding —
 * it is where a note is read back, and the pins on the page are drawn from it — so notesList
 * and the caller's own copied marker (notesMarkCopied) are open to the same people, while
 * editing, removing and clearing stay editors only. The same ruling put the pencil in reach:
 * the me response carries the notes.add signal for exactly this group (and sets the editor
 * hint cookie for them), and editor.definitions serves them the editor's own words alone.
 * Both are pinned below.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId, setSettingRaw } from "./helpers.mjs";

const MORGAN = "morgan.lee@example.org";     // SPILL Membership Coordinator: the advancement caps and content.edit since the fold (6 December 2026)
const JORDAN = "jordan.rivera@example.org";  // SPILL Response Coordinator (confirmed): the advancement caps and content.edit since the fold
const PRIYA = "priya.natarajan@example.org"; // Associate Director
const CASEY = "casey.kim@example.org";       // SPILL Technical Coordinator: content.edit (an editor)
const TAYLOR = "taylor.brooks@example.org";  // SPILL Operations Coordinator: advancement.review, no content.edit
const JULES = "jules.bennett@example.org";   // the applicant
const ALEX = "alex.moreno@example.org";      // Student Supporter: neither coordinator nor director

let db, tx, adv;
let morgan, jordan, priya, casey, taylor, jules, alex;
let julesApp;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");

function fullAnswers(def, files = {}) {
  const out = {};
  for (const s of def.sections) for (const q of s.questions) {
    if (q.type === "file") { if (files[q.id]) out[q.id] = files[q.id]; }
    else if (q.type === "choice" || q.type === "select") out[q.id] = q.options[0];
    else if (q.type === "checkboxes") out[q.id] = [q.options[0]];
    else if (q.type === "confirm") out[q.id] = true;
    else if (q.type === "short" || q.type === "long") out[q.id] = "A considered answer in my own words.";
  }
  return out;
}

before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  adv = await import("../netlify/lib/domain/advancement.mjs");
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
  morgan = await sessionFor(MORGAN); jordan = await sessionFor(JORDAN); priya = await sessionFor(PRIYA);
  casey = await sessionFor(CASEY); taylor = await sessionFor(TAYLOR); jules = await sessionFor(JULES);
  alex = await sessionFor(ALEX);
  // Jules applies for a Coordinator role, through the real applicant actions.
  const on = await api("advancement.interest", { position: "coordinator", on: true }, { cookie: jules });
  assert.equal(on.ok, true, `interest refused: ${on.code || ""}`);
  const started = await api("advancement.start", { position: "coordinator" }, { cookie: jules });
  assert.equal(started.ok, true, `start refused: ${started.code || ""}`);
  julesApp = started.view.application.id;
  const files = {};
  for (const s of started.form.def.sections) for (const q of s.questions) {
    if (q.type !== "file") continue;
    const up = await api("advancement.upload",
      { applicationId: julesApp, question: q.id, name: `${q.id}.pdf`, dataBase64: PDF }, { cookie: jules });
    assert.equal(up.ok, true, `upload refused: ${up.code || ""}`);
    files[q.id] = up.file.id;
  }
  const sent = await api("advancement.submit",
    { applicationId: julesApp, answers: fullAnswers(started.form.def, files) }, { cookie: jules });
  assert.equal(sent.ok, true, `submit refused: ${sent.code || ""}`);
});
after(async () => { await db.close(); await closeAdmin(); });

test("coordinators and the Associate Director can add a Leadership Application review note", async () => {
  for (const [who, cookie] of [["Response Coordinator", jordan], ["Membership Coordinator", morgan], ["Associate Director", priya]]) {
    const r = await api("advancement.review.note", { applicationId: julesApp, note: `Note added by the ${who}.` }, { cookie });
    assert.equal(r.ok, true, `${who} refused: ${JSON.stringify(r)}`);
  }
  // The notes landed on the reviewers' timeline (read back by a reviewer who could already read).
  const detail = await api("advancement.review.get", { applicationId: julesApp }, { cookie: taylor });
  assert.equal(detail.ok, true, JSON.stringify(detail));
  const texts = (detail.events || []).map((e) => (e.details && e.details.note) || "");
  for (const who of ["Response Coordinator", "Membership Coordinator", "Associate Director"]) {
    assert.ok(texts.some((t) => t === `Note added by the ${who}.`), `the ${who}'s note is on the timeline`);
  }
});

test("a Student Supporter still cannot add a review note", async () => {
  const r = await api("advancement.review.note", { applicationId: julesApp, note: "A supporter note." }, { cookie: alex });
  assert.equal(r.ok, false, "a Student Supporter must stay refused");
  // Jordan's wider access came from the sunset fold (6 December 2026), not from the note rule:
  // the Response Coordinator now holds the Leadership Applications area, so reading the
  // application is open to them, and a move is no longer refused for permission (a stage the
  // workflow does not have is refused on its own rules instead, and moves nothing).
  assert.equal((await api("advancement.review.get", { applicationId: julesApp }, { cookie: jordan })).ok, true);
  assert.notEqual((await api("advancement.review.move", { applicationId: julesApp, to: "not-a-stage", note: "x" }, { cookie: jordan })).code, "perm.denied");
});

const NOTE = {
  id: "ncoord00000001", site: "spill",
  page: { name: "Home", route: "/" },
  anchor: { kind: "copy-key", id: "home.title", text: "Need to vent?", el: "page heading" },
  selector: "main h1.hero-title > span",
  pos: { dx: 0.9, dy: 0.2 },
  text: "Fictional note from an Operations Coordinator.",
  author: "Forged Name",
  createdAt: "2026-11-23T07:00:00.000Z",
  fingerprint: "0123456789abcdef",
  state: "open", clearedAt: null,
};

test("a coordinator can create an editor note and read the list, but cannot edit, remove or clear", async () => {
  // The example is the Operations Coordinator: a coordinator who is not an editor. (The Membership
  // Coordinator stood here until the sunset fold of 6 December 2026 gave that role content.edit.)
  // Reading is open to him (24 November 2026): the list starts empty for him too.
  const empty = await api("notesList", {}, { cookie: taylor });
  assert.equal(empty.ok, true, JSON.stringify(empty));
  assert.deepEqual(empty.notes, []);
  // Creating is open to him as a coordinator, and the save hands the list back, as for an editor.
  const saved = await api("notesSave", { note: NOTE, version: 0 }, { cookie: taylor });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  assert.equal(saved.version, 1);
  assert.equal(saved.notes.length, 1);
  // The note is really there, stamped with his own name — read by an editor, and by Taylor himself.
  const list = await api("notesList", {}, { cookie: casey });
  assert.equal(list.notes.length, 1);
  assert.equal(list.notes[0].author, "Taylor Brooks");
  assert.equal(list.notes[0].text, NOTE.text);
  const his = await api("notesList", {}, { cookie: taylor });
  assert.equal(his.notes.length, 1);
  assert.equal(his.notes[0].text, NOTE.text);
  // His copied marker is his own, keyed to his sign-in, and open to him; clearing is not.
  assert.equal((await api("notesMarkCopied", { copied: {} }, { cookie: taylor })).ok, true);
  assert.equal((await api("notesClear", { version: 1 }, { cookie: taylor })).ok, false);
  // Editing it is not part of adding: his rewording is refused, and the note is untouched.
  const edited = await api("notesSave", { note: { ...NOTE, text: "Reworded by Taylor." }, version: 1 }, { cookie: taylor });
  assert.equal(edited.ok, false, "a coordinator who may add still may not edit");
  const after = await api("notesList", {}, { cookie: casey });
  assert.equal(after.notes[0].text, NOTE.text);
  // Removing stays editors only too.
  assert.equal((await api("notesRemove", { id: NOTE.id, version: 1 }, { cookie: taylor })).ok, false);
});

test("a Student Supporter still cannot create an editor note", async () => {
  const r = await api("notesSave", { note: { ...NOTE, id: "ncoord00000002" }, version: 1 }, { cookie: alex });
  assert.equal(r.ok, false);
  // Nor read the list, nor leave a copied marker: reading opened to the may-add group only.
  assert.equal((await api("notesList", {}, { cookie: alex })).ok, false);
  assert.equal((await api("notesMarkCopied", { copied: {} }, { cookie: alex })).ok, false);
});

test("the me response signals the group, and the definitions serve them the editor's words alone", async () => {
  const mine = await api("me", {}, { cookie: taylor });
  assert.equal(mine.ok, true, JSON.stringify(mine));
  assert.ok(mine.caps.includes("notes.add"), "an Operations Coordinator carries the notes signal");
  assert.equal(mine.caps.includes("content.edit"), false, "and not the editor's capability");
  assert.ok(mine.setCookies.some((c) => c.startsWith("spill_editor=1")), "the editor hint is set for him, so the public pages ask");

  // The Membership Coordinator carries both now: the sunset fold (6 December 2026) gave that
  // role the website area, so the editor's capability stands beside the notes signal.
  const morganMe = await api("me", {}, { cookie: morgan });
  assert.ok(morganMe.caps.includes("notes.add"), "a Membership Coordinator carries the notes signal");
  assert.ok(morganMe.caps.includes("content.edit"), "and the editor's capability since the fold");

  const editor = await api("me", {}, { cookie: casey });
  assert.ok(editor.caps.includes("content.edit"), "an editor is unchanged");

  const supporter = await api("me", {}, { cookie: alex });
  assert.equal(supporter.caps.includes("notes.add"), false, "a Student Supporter gets no signal");
  assert.equal(supporter.caps.includes("content.edit"), false);
  assert.ok(!supporter.setCookies.some((c) => c.startsWith("spill_editor=1")), "and no editor hint");

  const defs = await api("editor.definitions", {}, { cookie: taylor });
  assert.equal(defs.ok, true, JSON.stringify(defs));
  assert.deepEqual(defs.screens, []);
  assert.ok(defs.fields.length > 0);
  assert.ok(defs.fields.every((f) => f.key.startsWith("editor.") || f.key === "portal.close"),
    "the notes slice holds the editor's own words and nothing of the site's text");
  assert.ok(defs.fields.some((f) => f.key === "editor.notes.toggle"), "the Notes segment's own word is there");
  assert.ok(!defs.fields.some((f) => f.key === "home.title"), "the site's text definitions are not served");

  const full = await api("editor.definitions", {}, { cookie: casey });
  assert.ok(full.fields.some((f) => f.key === "home.title"), "an editor still gets every definition");
  assert.equal((await api("editor.definitions", {}, { cookie: alex })).ok, false, "a Student Supporter is refused");
});
