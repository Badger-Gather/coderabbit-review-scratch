/* Save publishes (P S1; the owner, 24 October 2026: "Permitted validated Save publishes automatically, with permissions,
 * versions, conflict checks, audit and restore"). editor.save, in one transaction:
 *   · whoever may publish: their changed keys become the next published version, and only those keys — a draft stored
 *     before 21 November 2026 (the owner's ruling that retired drafts: changes go right to live) is never published by it;
 *   · asked for a draft (`draft: true`), the Save is refused; whoever may only edit is refused too, and nothing is
 *     filed anywhere — there is no draft to file it in, and editor.saveDraft is gone (the router answers not_found);
 *   · a conflict on any key, or a change that fails validation, writes nothing, and the editor keeps their work;
 *   · history stays immutable, Restore still works, a queued email keeps the version it was written with, and publishing
 *     an email template queues nothing and changes no SPILL. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase } from "./flow.mjs";

const PUBLISHER = "casey.kim@example.org";       // SPILL Technical Coordinator: may edit and publish
const SUPPORTER = "alex.moreno@example.org";      // may do neither
let db, editor, supporter;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); editor = await sessionFor(PUBLISHER); supporter = await sessionFor(SUPPORTER); });
after(async () => { await db.close(); await closeAdmin(); });

const state = (scope, cookie = editor) => api("editor.state", { scope }, { cookie });
const digestOf = async (v) => (await import("../netlify/lib/content.mjs")).digest(v ?? null);
const versions = async (scope) => (await sql(`SELECT version, source, data FROM content_versions WHERE scope = $1 ORDER BY version`, [scope]));

test("a permitted, valid Save publishes the changed keys at once: no second Publish", async () => {
  const before = await state("site");
  const key = "panel.involved.body";
  const r = await api("editor.save", { scope: "site", changes: { [key]: { value: "Fictional new wording for Get Involved.", base: await digestOf(before.published.data[key]) } } }, { cookie: editor });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.published, true);
  assert.equal(r.version, before.published.version + 1);
  const after = await state("site");
  assert.equal(after.published.data[key], "Fictional new wording for Get Involved.");
  assert.deepEqual(Object.keys(after.draft.meta), [], "nothing left waiting in the draft");
  const bundle = await (await (await import("./helpers.mjs")).get("/api/public/bundle")).json();
  assert.equal(bundle.content[key], "Fictional new wording for Get Involved.", "the public pages read it");
  const a = (await sql(`SELECT action FROM audit_log WHERE action = 'content.publish' ORDER BY at DESC LIMIT 1`))[0];
  assert.ok(a, "audited as a publish");
});

test("a draft stored before drafts were retired is never published by someone else's Save, and stays stored", async () => {
  const st = await state("site");
  // A stored draft, as production holds from before 21 November 2026: written straight into
  // content_drafts, because the editor.saveDraft action that filed it is retired.
  const meta = { "panel.about.body": { value: "A fictional draft nobody has published.", by: null, byName: "Another editor", at: "2026-11-17T00:00:00.000Z", publishedBase: "fictional" } };
  await sql(`INSERT INTO content_drafts (scope, data, meta, revision, updated_by, updated_at) VALUES ('site', '{}'::jsonb, $1::jsonb, 1, NULL, NOW())
             ON CONFLICT (scope) DO UPDATE SET meta = $1::jsonb, revision = content_drafts.revision + 1, updated_at = NOW()`, [JSON.stringify(meta)]);
  const r = await api("editor.save", { scope: "site", changes: { "panel.involved.body": { value: "Fictional wording, second save.", base: await digestOf(st.published.data["panel.involved.body"]) } } }, { cookie: editor });
  assert.equal(r.published, true, JSON.stringify(r));
  const after = await state("site");
  assert.equal(after.published.data["panel.involved.body"], "Fictional wording, second save.");
  assert.notEqual(after.published.data["panel.about.body"], "A fictional draft nobody has published.", "the stored draft key was not published");
  assert.deepEqual(Object.keys(after.draft.meta), [], "editor.state serves no draft any more");
  const stored = (await sql(`SELECT meta FROM content_drafts WHERE scope = 'site'`))[0];
  assert.deepEqual(Object.keys(stored.meta), ["panel.about.body"], "and it is still stored, untouched");
  await sql(`DELETE FROM content_drafts WHERE scope = 'site'`);
});

test("asked for a draft, Save is refused and publishes nothing; editor.saveDraft is gone", async () => {
  const st = await state("site");
  const r = await api("editor.save", { scope: "site", draft: true, changes: { "panel.about.body": { value: "Fictional private draft." } } }, { cookie: editor });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.code, "request.invalid");
  const after = await state("site");
  assert.equal(after.published.version, st.published.version);
  assert.deepEqual(Object.keys(after.draft.meta), [], "nothing was filed anywhere");
  assert.equal((await api("editor.saveDraft", { scope: "site", changes: { "panel.about.body": { value: "Fictional." } } }, { cookie: editor })).code, "not_found", "the draft action is retired");
});

test("a conflict on any key writes nothing and hands the editor's work back", async () => {
  const st = await state("site");
  const stale = await digestOf("A fictional value nobody published");
  const n = (await versions("site")).length;
  const r = await api("editor.save", { scope: "site", changes: {
    "panel.involved.body": { value: "Fictional, would publish", base: await digestOf(st.published.data["panel.involved.body"]) },
    "panel.about.body": { value: "Fictional, conflicts", base: stale } } }, { cookie: editor });
  assert.equal(r.ok, true);
  assert.equal(r.published, false);
  assert.deepEqual(r.conflicts.map((c) => c.key), ["panel.about.body"]);
  assert.equal(r.applied, 0, "the key without a conflict waits too");
  assert.equal((await versions("site")).length, n, "no new version");
  assert.deepEqual(Object.keys((await state("site")).draft.meta), [], "and nothing in the draft");
});

test("a change that fails validation writes nothing and says what to fix", async () => {
  const st = await state("site");
  const n = (await versions("site")).length;
  const r = await api("editor.save", { scope: "site", changes: { "home.form.submit": { value: "   ", base: await digestOf(st.published.data["home.form.submit"]) } } }, { cookie: editor });
  assert.equal(r.ok, false);
  assert.equal(r.code, "content.invalid");
  assert.ok(r.problems.some((p) => p.key === "home.form.submit"));
  assert.equal((await versions("site")).length, n);
  assert.deepEqual(Object.keys((await state("site")).draft.meta), []);
});

test("every write is role-checked: a Student Supporter is refused; someone who may only edit is refused too", async () => {
  const r = await api("editor.save", { scope: "site", changes: { "panel.about.body": { value: "Fictional" } } }, { cookie: supporter });
  assert.equal(r.status, 403);
  assert.equal(r.code, "perm.denied");
  await setSettingRaw("roles.permissions", { technical_coordinator: { remove: ["content.publish"] } });
  try {
    const me = await api("me", {}, { cookie: editor });
    assert.ok(me.caps.includes("content.edit") && !me.caps.includes("content.publish"), JSON.stringify(me.caps));
    const st = await state("site");
    const d = await api("editor.save", { scope: "site", changes: { "panel.about.body": { value: "Fictional, from an editor who can't publish." } } }, { cookie: editor });
    assert.equal(d.ok, false, JSON.stringify(d));
    assert.equal(d.status, 403);
    assert.equal(d.code, "perm.denied");
    assert.equal((await state("site")).published.version, st.published.version, "nothing published");
    assert.deepEqual(Object.keys((await state("site")).draft.meta), [], "and nothing filed in a draft either — there is none");
    // The standalone Publish action is gone (17 November 2026, the owner's ruling: Save publishes): there is
    // no route left by which anyone could publish a whole draft, so the router answers not_found.
    assert.equal((await api("editor.publish", { scope: "site", expectedVersion: st.published.version }, { cookie: editor })).code, "not_found");
  } finally {
    await setSettingRaw("roles.permissions", {});
    await sql(`DELETE FROM content_drafts WHERE scope = 'site'`);
  }
});

test("history stays immutable and Restore still works after a Save", async () => {
  const all = await versions("site");
  const first = all[0];
  const st = await state("site");
  const r = await api("editor.rollback", { scope: "site", toVersion: first.version, expectedVersion: st.published.version, note: "fictional restore" }, { cookie: editor });
  assert.equal(r.ok, true, JSON.stringify(r));
  const now = await versions("site");
  assert.equal(now.length, all.length + 1, "a restore adds a version");
  for (const v of all) assert.deepEqual(now.find((x) => x.version === v.version).data, v.data, `version ${v.version} unchanged`);
});

test("publishing an email template by Save queues nothing, approves nothing, and a queued email keeps its version", async () => {
  await setSettingRaw("intake.enabled", true);
  const { caseId } = await newCase({ email: "fictional.pinned@wisc.edu" });
  const queued = (await sql(`SELECT id, email_version FROM outbound_messages WHERE case_id = $1`, [caseId]))[0];
  const caseBefore = (await sql(`SELECT status, updated_at FROM cases WHERE id = $1`, [caseId]))[0];
  const count = Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);
  const st = await state("email");
  const key = "templates.intake_confirmation";
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");
  const t = TEMPLATES.intake_confirmation;
  const current = { subject: t.subject, preheader: t.preheader, blocks: t.blocks, footer: t.footer };
  const r = await api("editor.save", { scope: "email", changes: { [key]: { value: { ...current, subject: "Fictional subject: we have your SPILL" }, base: await digestOf(current) } } }, { cookie: editor });
  assert.equal(r.published, true, JSON.stringify(r));
  assert.equal(r.version, st.published.version + 1);
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n), count, "nothing queued");
  assert.equal((await sql(`SELECT email_version FROM outbound_messages WHERE id = $1`, [queued.id]))[0].email_version, queued.email_version, "the queued email keeps its version");
  assert.deepEqual((await sql(`SELECT status, updated_at FROM cases WHERE id = $1`, [caseId]))[0], caseBefore, "the SPILL is untouched");
});

test("two Saves of the same text at the same moment: one publishes, the other is told of the conflict and keeps its work", async () => {
  const key = "panel.involved.body";
  for (let round = 0; round < 5; round++) {
    const st = await state("site");
    const base = await digestOf(st.published.data[key]);
    const [a, b] = await Promise.all([
      api("editor.save", { scope: "site", changes: { [key]: { value: `Fictional A ${round}`, base } } }, { cookie: editor }),
      api("editor.save", { scope: "site", changes: { [key]: { value: `Fictional B ${round}`, base } } }, { cookie: editor }),
    ]);
    const published = [a, b].filter((r) => r.published);
    assert.equal(published.length, 1, `round ${round}: ${JSON.stringify([a, b])}`);
    const other = a.published ? b : a;
    assert.deepEqual(other.conflicts.map((c) => c.key), [key], `round ${round}: the second sees the first's text`);
  }
});

test("a Save and a Restore at the same moment never deadlock into a server error", async () => {
  // This race was Save against the whole-draft Publish until 17 November 2026, when the owner's ruling
  // removed the Publish step; Restore (editor.rollback) is now the other writer that locks the published
  // head, so the race is run against it. A version.conflict answer is fine; a server error is not.
  for (let round = 0; round < 8; round++) {
    const st = await state("site");
    const first = (await versions("site"))[0];
    const [s, p] = await Promise.all([
      api("editor.save", { scope: "site", changes: { "panel.involved.body": { value: `Fictional save ${round}`, base: await digestOf(st.published.data["panel.involved.body"]) } } }, { cookie: editor }),
      api("editor.rollback", { scope: "site", toVersion: first.version, expectedVersion: st.published.version, note: "fictional restore race" }, { cookie: editor }),
    ]);
    for (const r of [s, p]) assert.notEqual(r.code, "server.error", `round ${round}: ${JSON.stringify([s, p])}`);
  }
});

test("every information page in the top bar has its own switch: a permitted Save publishes it, and only on or off is taken", async () => {
  const { INFO_PAGES } = await import("../site/shared/pages.mjs");
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  const inBar = INFO_PAGES.filter((p) => p.nav !== false && !p.policy);
  assert.ok(inBar.length > 0);
  for (const p of inBar) {
    const f = FIELD_BY_KEY[`home.nav.${p.id}.visible`];
    assert.equal(f?.type, "bool", `home.nav.${p.id}.visible`);
    assert.equal(f.default, true, "shown until someone switches it off");
    assert.equal(f.screen, "home", "edited in Website & Email › Website with the top bar's other words");
  }
  const key = "home.nav.about.visible";
  const st = await state("site");
  const n = (await versions("site")).length;
  const bad = await api("editor.save", { scope: "site", changes: { [key]: { value: "off", base: await digestOf(st.published.data[key]) } } }, { cookie: editor });
  assert.equal(bad.ok, false, JSON.stringify(bad));
  assert.equal((await versions("site")).length, n, "nothing published");
  const r = await api("editor.save", { scope: "site", changes: { [key]: { value: false, base: await digestOf(st.published.data[key]) } } }, { cookie: editor });
  assert.equal(r.published, true, JSON.stringify(r));
  const bundle = await (await (await import("./helpers.mjs")).get("/api/public/bundle")).json();
  assert.equal(bundle.content[key], false, "the public pages read it");
});
