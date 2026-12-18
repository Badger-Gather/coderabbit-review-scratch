/* The production-shaped store rig.
 *
 * The test suites seed from code defaults; production's store does not look like the defaults.
 * On 25 November 2026 three load faults existed only in production, because production's stored
 * wording, templates and form differ from the shipped defaults across thousands of keys while
 * every rig held the defaults. This suite rebuilds the store's SHAPE from
 * test/production-shape.json — which keys and fields production's store carries, and
 * which differ — with synthetic values (the code default plus a marker), publishes them through
 * the editor's own Save, and proves the site resolves, validates and serves a store shaped like
 * production's. The fixture carries no production wording: shape only, never content
 * (regenerate it with ops/export-production-shape.mjs).
 */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";

const SHAPE = JSON.parse(fs.readFileSync(new URL("./production-shape.json", import.meta.url), "utf8"));
const EDITOR = "casey.kim@example.org";
const MARK = " — stored shape";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const clone = (v) => JSON.parse(JSON.stringify(v));

function getLeaf(obj, path) {
  return path.split(".").reduce((o, p) => (o == null ? o : o[p]), obj);
}
function setLeaf(obj, path, value) {
  const parts = path.split(".");
  let o = obj;
  for (const p of parts.slice(0, -1)) o = o[p];
  o[parts[parts.length - 1]] = value;
}

/* A synthetic stored value for a registry field: the default, changed the way a stored value
 * changes it, in a form the field's own validation accepts. Short labels carry tight length
 * limits, so the marker shrinks until it fits; the last resort changes one character in place,
 * which always fits and always differs. */
function mutateString(d) {
  if (!d) return "Stored shape wording.";
  const ladder = [d + MARK, d + " (stored)", d + " ~", d + "~",
    d.slice(0, -1) + (d.endsWith("~") ? "!" : "~")];
  return ladder;
}
function mutateField(field, validateField) {
  const d = field.default;
  if (typeof d === "string") {
    for (const c of mutateString(d)) {
      if (c !== d && validateField(field, c).length === 0) return c;
    }
    return null;
  }
  if (Array.isArray(d)) {
    const v = clone(d);
    for (const item of v) {
      if (item && typeof item === "object") {
        for (const k of ["title", "text", "label", "heading", "body"]) {
          if (typeof item[k] === "string" && item[k]) {
            for (const c of mutateString(item[k])) {
              const trial = clone(v);
              trial[v.indexOf(item)][k] = c;
              if (validateField(field, trial).length === 0) return trial;
            }
          }
        }
      }
    }
    return null;
  }
  return null;
}

test("site scope: a store holding production's shape publishes, validates and serves", async () => {
  const ck = await sessionFor(EDITOR);
  const { FIELD_BY_KEY, validateField } = await import("../site/shared/registry.mjs");
  const { validateScopeData } = await import("../netlify/lib/content.mjs");

  const differing = SHAPE.scopes.site.differing;
  const keys = Object.keys(differing);
  assert.equal(keys.length, SHAPE.scopes.site.differingKeyCount, "the fixture's key list matches its count");

  const changes = {};
  const unmutated = [];
  for (const key of keys) {
    const field = FIELD_BY_KEY[key];
    if (!field) { unmutated.push(key); continue; }
    const v = mutateField(field, validateField);
    if (v === null) { unmutated.push(key); continue; }
    changes[key] = { value: v };
  }
  assert.deepEqual(unmutated, [], `every differing key in production's shape got a synthetic stored value`);

  const all = Object.entries(changes);
  for (let i = 0; i < all.length; i += 200) {
    const chunk = Object.fromEntries(all.slice(i, i + 200));
    const r = await api("editor.save", { scope: "site", changes: chunk }, { cookie: ck });
    assert.equal(r.ok, true, `chunk at ${i}: ${JSON.stringify(r).slice(0, 400)}`);
    assert.equal(r.published, true, `chunk at ${i} published`);
  }

  const st = await api("editor.state", { scope: "site" }, { cookie: ck });
  const data = st.published.data;
  for (const key of keys) assert.ok(key in data, `the published store holds ${key}`);
  const problems = validateScopeData("site", data).filter((p) => !p.warning);
  assert.deepEqual(problems, [], "the production-shaped site document validates");

  const { handle } = await import("../netlify/lib/router.mjs");
  const bundle = await (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
  // The public bundle carries only the keys a visitor's pages serve; the portal's own keys
  // are proven in the published document above. For every key the bundle does carry, it must
  // serve the stored value, not the default.
  const served = keys.filter((key) => key in bundle.content);
  assert.ok(served.length > 50, `the bundle serves ${served.length} of the stored keys`);
  for (const key of served) {
    assert.deepEqual(bundle.content[key], changes[key].value, `the bundle serves the stored value for ${key}`);
  }
});

test("email scope: production's template shape publishes and validates", async () => {
  const ck = await sessionFor(EDITOR);
  const { digest, validateScopeData } = await import("../netlify/lib/content.mjs");
  const { TEMPLATES } = await import("../site/shared/email-templates.mjs");

  const head = (await sql(`SELECT v.data FROM content_heads h JOIN content_versions v
    ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'email'`))[0];
  const storedNow = head?.data?.templates || {};

  let mutatedFields = 0;
  for (const id of SHAPE.scopes.email.templates) {
    const shipped = TEMPLATES[id];
    assert.ok(shipped, `template ${id} still ships`);
    const current = storedNow[id]
      ? clone(storedNow[id])
      : { subject: shipped.subject, preheader: shipped.preheader, blocks: clone(shipped.blocks), footer: clone(shipped.footer) };
    const value = clone(current);
    // Wording leaves only: production's differing paths also name structural leaves
    // (a block's type, a link's href) whose values are shapes, not words.
    const WORDING_LEAF = new Set(["subject", "preheader", "text", "label", "heading", "textOverride"]);
    for (const path of SHAPE.scopes.email.differingFields[id] || []) {
      if (!WORDING_LEAF.has(path.split(".").pop())) continue;
      const leaf = getLeaf(value, path);
      if (typeof leaf === "string" && leaf) { setLeaf(value, path, leaf + MARK); mutatedFields += 1; }
    }
    const r = await api("editor.save",
      { scope: "email", changes: { [`templates.${id}`]: { value, base: digest(current) } } },
      { cookie: ck });
    assert.equal(r.ok, true, `template ${id}: ${JSON.stringify(r).slice(0, 300)}`);
    assert.equal(r.published, true, `template ${id} published`);
  }
  assert.ok(mutatedFields > 100, `the rig mutated ${mutatedFields} wording fields across the templates`);

  const after = (await sql(`SELECT v.data FROM content_heads h JOIN content_versions v
    ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'email'`))[0].data;
  assert.equal(Object.keys(after.templates).length, SHAPE.scopes.email.storedTemplateCount,
    "the published store holds production's template count");
  const problems = validateScopeData("email", after).filter((p) => !p.warning);
  assert.deepEqual(problems, [], "the production-shaped email document validates");
});

test("forms scope: production's form shape — reordered questions, differing fields — publishes and validates", async () => {
  const ck = await sessionFor(EDITOR);
  const { digest, validateScopeData } = await import("../netlify/lib/content.mjs");
  const { DEFAULT_FORMS } = await import("../site/shared/forms.mjs");

  const head = (await sql(`SELECT v.data FROM content_heads h JOIN content_versions v
    ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'forms'`))[0];
  const current = head?.data?.forms?.onboarding_form ? clone(head.data.forms.onboarding_form) : clone(DEFAULT_FORMS.onboarding_form);
  const value = clone(current);
  // Only wording leaves take the marker; the differing paths also name structural leaves
  // (a question's id, type, required flag) whose production values are shapes, not words.
  const WORDING_LEAF = new Set(["intro", "label", "help", "title", "text", "description", "placeholder", "heading"]);
  for (const path of SHAPE.scopes.forms.differingFields.onboarding_form) {
    if (!WORDING_LEAF.has(path.split(".").pop())) continue;
    const leaf = getLeaf(value, path);
    if (typeof leaf === "string" && leaf) setLeaf(value, path, leaf + MARK);
  }
  // Production's stored form asks its second question first (the agreement upload leads);
  // the code default asks the WIN confirmation first. Mirror the structural difference.
  const questions = value.sections[0].questions;
  [questions[0], questions[1]] = [questions[1], questions[0]];

  const r = await api("editor.save",
    { scope: "forms", changes: { "forms.onboarding_form": { value, base: digest(current) } } },
    { cookie: ck });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 400));
  assert.equal(r.published, true);

  const after = (await sql(`SELECT v.data FROM content_heads h JOIN content_versions v
    ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'forms'`))[0].data;
  const problems = validateScopeData("forms", after).filter((p) => !p.warning);
  assert.deepEqual(problems, [], "the production-shaped forms document validates");
  assert.ok(after.forms.onboarding_form.intro.includes("stored shape"), "the stored form wording is what serves");
});

test("settings shape: production's announcements entries fit the setting's own validation", async () => {
  const { DEFAULT_ANNOUNCEMENTS, validAnnouncements } = await import("../site/shared/announcements.mjs");
  const value = clone(DEFAULT_ANNOUNCEMENTS);
  for (const entry of value) {
    if (SHAPE.settings.announcements.differing.includes(entry.id) && typeof entry.body === "string") {
      entry.body = entry.body + MARK;
    }
  }
  assert.equal(validAnnouncements(value), true, "the production-shaped announcements pass validation");
  await setSettingRaw("announcements", value);
  const row = (await sql(`SELECT value FROM settings WHERE key = 'announcements'`))[0];
  assert.deepEqual(row.value.map((a) => a.id), SHAPE.settings.announcements.ids,
    "the stored announcements hold production's entry ids");
});
