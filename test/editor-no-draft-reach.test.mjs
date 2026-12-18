/* No draft reach (21 November 2026, the owner's ruling: "I don't want any of this save, or draft
 * stuff, just have it go right to live"). The morning build retired the Website & Email editor's
 * draft workflow (branch spill-editor-publish-label-2026-11-21); this file proves the places that
 * could still reach a stored draft are closed:
 *   · editor.state serves no draft — the stored rows stay in content_drafts, unread and untouched;
 *   · editor.discard is gone (the router answers not_found, as for editor.saveDraft);
 *   · editor.compare has no "draft" side — versions only;
 *   · editor.validate and editor.previewEmail work from the published data alone: a stored draft
 *     changes neither, while wording the editor carries with the preview call still shows;
 *   · a publishing Save of a key that also sits in a stored draft publishes against the live
 *     value — no conflict against words nobody can see — and consumes only its own key.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";

const PUBLISHER = "casey.kim@example.org";       // SPILL Technical Coordinator: may edit and publish
let db, editor;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); editor = await sessionFor(PUBLISHER); });
after(async () => { await sql(`DELETE FROM content_drafts`); await db.close(); await closeAdmin(); });

const state = (scope) => api("editor.state", { scope }, { cookie: editor });
const digestOf = async (v) => (await import("../netlify/lib/content.mjs")).digest(v ?? null);

async function storeDraft(scope, meta) {
  await sql(`INSERT INTO content_drafts (scope, data, meta, revision, updated_by, updated_at) VALUES ($1, '{}'::jsonb, $2::jsonb, 1, NULL, NOW())
             ON CONFLICT (scope) DO UPDATE SET meta = $2::jsonb, revision = content_drafts.revision + 1, updated_at = NOW()`, [scope, JSON.stringify(meta)]);
}
const storedMeta = async (scope) => { const r = (await sql(`SELECT meta FROM content_drafts WHERE scope = $1`, [scope]))[0]; return r ? r.meta : {}; };

test("editor.state serves no draft, and the stored rows stay exactly as they were", async () => {
  await storeDraft("forms", { "forms.application": { value: { title: "A fictional stored draft form" }, by: null, byName: "Another editor", at: "2026-11-17T00:00:00.000Z", publishedBase: "fictional" } });
  const st = await state("forms");
  assert.equal(st.ok, true, JSON.stringify(st));
  assert.deepEqual(st.draft.meta, {}, "no draft is served");
  assert.equal(st.draft.revision, 0);
  assert.deepEqual(Object.keys(await storedMeta("forms")), ["forms.application"], "the stored draft is untouched in its table");
  assert.ok(st.published && typeof st.published.version === "number", "the published head is still served");
});

test("editor.discard is retired: the router answers not_found", async () => {
  const r = await api("editor.discard", { scope: "forms" }, { cookie: editor });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.code, "not_found");
  assert.deepEqual(Object.keys(await storedMeta("forms")), ["forms.application"], "and the stored draft is still there");
});

test("editor.compare has no draft side", async () => {
  const st = await state("site");
  const r = await api("editor.compare", { scope: "site", a: st.published.version, b: "draft" }, { cookie: editor });
  assert.equal(r.ok, false, JSON.stringify(r));
  const ok = await api("editor.compare", { scope: "site", a: st.published.version, b: st.published.version }, { cookie: editor });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.deepEqual(ok.diff, [], "a version still compares with itself");
});

test("editor.validate sees the published data only, never a stored draft", async () => {
  await storeDraft("site", { "panel.about.body": { value: "A fictional stored draft validation must ignore.", by: null, byName: "Another editor", at: "2026-11-17T00:00:00.000Z", publishedBase: "fictional" } });
  const r = await api("editor.validate", { scope: "site" }, { cookie: editor });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.changedKeys, [], "no stored-draft key is reported as changed");
  assert.equal(JSON.stringify(r).includes("fictional stored draft validation"), false);
});

test("an email preview ignores a stored draft and still honours the wording carried with the call", async () => {
  // The email scope's published data starts empty in the seed: the live template is the shipped
  // default, which is what a stored draft would override if anything still read it.
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  const published = TEMPLATES.practice_approved;
  assert.ok(published, "the shipped default template exists");
  const draftTpl = JSON.parse(JSON.stringify(published));
  draftTpl.subject = "FICTIONAL STORED DRAFT SUBJECT";
  draftTpl.blocks = [{ type: "paragraph", text: "FICTIONAL STORED DRAFT BODY" }];
  await storeDraft("email", { "templates.practice_approved": { value: draftTpl, by: null, byName: "Another editor", at: "2026-11-17T00:00:00.000Z", publishedBase: "fictional" } });
  const plain = await api("editor.previewEmail", { templateKey: "practice_approved" }, { cookie: editor });
  assert.equal(plain.ok, true, JSON.stringify(plain));
  assert.equal(JSON.stringify(plain.email).includes("FICTIONAL STORED DRAFT"), false, "the stored draft never reaches a preview");
  const inline = JSON.parse(JSON.stringify(published));
  inline.subject = "FICTIONAL INLINE SUBJECT";
  inline.blocks = [{ type: "paragraph", text: "FICTIONAL INLINE BODY" }];
  const withInline = await api("editor.previewEmail", { templateKey: "practice_approved", template: inline }, { cookie: editor });
  assert.equal(withInline.ok, true, JSON.stringify(withInline));
  assert.equal(JSON.stringify(withInline.email).includes("FICTIONAL INLINE"), true, "the editor's own page wording still previews");
});

test("a publishing Save of a key that sits in a stored draft publishes against the live value", async () => {
  const st = await state("site");
  await storeDraft("site", {
    "panel.about.body": { value: "A fictional stored draft of the very key being saved.", by: null, byName: "Another editor", at: "2026-11-17T00:00:00.000Z", publishedBase: "fictional" },
    "panel.involved.body": { value: "A fictional stored draft of another key.", by: null, byName: "Another editor", at: "2026-11-17T00:00:00.000Z", publishedBase: "fictional" },
  });
  const r = await api("editor.save", { scope: "site", changes: { "panel.about.body": { value: "Fictional live wording, saved over a stored draft.", base: await digestOf(st.published.data["panel.about.body"]) } } }, { cookie: editor });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.published, true, "no conflict against the unseen stored draft");
  assert.deepEqual(r.conflicts, []);
  const after = await state("site");
  assert.equal(after.published.data["panel.about.body"], "Fictional live wording, saved over a stored draft.");
  assert.deepEqual(Object.keys(await storedMeta("site")), ["panel.involved.body"], "only the saved key was consumed; the other stored draft stays, untouched");
});
