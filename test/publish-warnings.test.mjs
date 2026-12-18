/* Stray settings never stop a publish (the owner, 24 November 2026). A mark or entry that
 * points at something that doesn't exist — a requirement mark on a question that isn't an
 * upload (the one that blocked the Student Supporter Onboarding Form), a colour for a
 * token that isn't there, a stage a leadership application doesn't have — can never take
 * effect, so publishing drops it and warns, naming the item. What a person entered, and
 * the requirements a form really carries, still refuse: a listed requirement carried by
 * no upload, by an upload that isn't required, or by two uploads stops the publish, and
 * the refusal names the question(s). Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FORMS, validateFormDefinition, cleanFormDefinition } from "../site/shared/forms.mjs";
import { validateLeadershipTemplate, cleanLeadershipTemplate, DEFAULT_LEADERSHIP_TEMPLATES } from "../site/shared/leadership-templates.mjs";
import { validateTemplate, validateShared, effectiveTemplate, cleanEmailData } from "../site/shared/render-email.mjs";
import { validateLooks, cleanLooks } from "../site/shared/email-looks.mjs";
import { validateScopeData } from "../netlify/lib/content.mjs";

const clone = (v) => JSON.parse(JSON.stringify(v));
const errors = (ps) => ps.filter((p) => !p.warning);
const warnings = (ps) => ps.filter((p) => p.warning);

/* A minimal onboarding form that validates clean: the one RRR upload, required. */
const onboarding = () => ({
  title: "Student Supporter Onboarding Form", intro: "", done: "", where: "spill", opens: "invited",
  sections: [{ id: "s1", heading: "Start", text: "", questions: [
    { id: "rrr", type: "file", accept: "image_or_pdf", satisfies: "rrr", label: "RRR certificate upload", help: "", required: true },
  ] }],
});
const questionsOf = (def) => def.sections.flatMap((s) => s.questions);

/* ---------- the onboarding-form block itself ---------- */

test("a requirement mark on a question that isn't an upload is dropped with a warning naming the question", () => {
  const def = onboarding();
  def.sections[0].questions.push({ id: "q2", type: "short", label: "Your Wisc email", help: "", required: false, max: 200, satisfies: "rrr" });
  const { def: cleaned, warnings: w } = cleanFormDefinition("onboarding_form", def);
  assert.equal(w.length, 1);
  assert.equal(w[0].warning, true);
  assert.ok(w[0].message.includes("Your Wisc email"), w[0].message);
  assert.ok(w[0].message.includes("The mark was removed."), w[0].message);
  assert.equal(questionsOf(cleaned).find((q) => q.id === "q2").satisfies, undefined, "the stray mark is gone");
  assert.equal(questionsOf(cleaned).find((q) => q.id === "rrr").satisfies, "rrr", "the real upload keeps its mark");
  assert.deepEqual(validateFormDefinition("onboarding_form", cleaned), [], "the cleaned form validates");
  assert.deepEqual(validateFormDefinition("onboarding_form", def), [], "the stray alone is never a refusal, even uncleaned");
  assert.equal(questionsOf(def).find((q) => q.id === "q2").satisfies, "rrr", "cleaning never mutates its input");
});

test("a requirement mark this form doesn't list is dropped with a warning", () => {
  const def = onboarding();
  def.sections[0].questions.push({ id: "q2", type: "file", accept: "pdf", label: "Extra upload", help: "", required: false, satisfies: "agreement" });
  const { def: cleaned, warnings: w } = cleanFormDefinition("onboarding_form", def);
  assert.equal(w.length, 1);
  assert.ok(w[0].message.includes("Extra upload"), w[0].message);
  assert.equal(questionsOf(cleaned).find((q) => q.id === "q2").satisfies, undefined);
  assert.deepEqual(validateFormDefinition("onboarding_form", cleaned), []);
});

test("a stray duplicate resolves: the real upload still carries the requirement", () => {
  const def = onboarding();
  def.sections[0].questions.push({ id: "q2", type: "long", label: "Anything else", help: "", required: false, satisfies: "rrr" });
  const data = { forms: { onboarding_form: def } };
  const ps = validateScopeData("forms", data);
  assert.deepEqual(errors(ps), [], "no refusal");
  assert.equal(warnings(ps).length, 1, "one warning for the stray");
  assert.equal(questionsOf(data.forms.onboarding_form).find((q) => q.id === "q2").satisfies, undefined, "the publish path's copy is cleaned");
});

/* ---------- the protections that keep stopping a publish ---------- */

test("a listed requirement carried by no upload still stops the publish", () => {
  const def = onboarding();
  delete def.sections[0].questions[0].satisfies;
  const ps = validateFormDefinition("onboarding_form", cleanFormDefinition("onboarding_form", def).def);
  assert.ok(ps.some((p) => p.detail === "the rrr upload can be reworded but not removed"), JSON.stringify(ps));
});

test("when the only carrier is a stray, dropping it leaves the requirement uncarried — and that still stops the publish", () => {
  const def = onboarding();
  delete def.sections[0].questions[0].satisfies;
  def.sections[0].questions.push({ id: "q2", type: "short", label: "Not an upload", help: "", required: false, satisfies: "rrr" });
  const { def: cleaned, warnings: w } = cleanFormDefinition("onboarding_form", def);
  assert.equal(w.length, 1, "the stray is dropped with a warning");
  const ps = validateFormDefinition("onboarding_form", cleaned);
  assert.ok(ps.some((p) => p.detail === "the rrr upload can be reworded but not removed"), JSON.stringify(ps));
});

test("a requirement upload that isn't required still stops the publish, naming the question", () => {
  const def = onboarding();
  def.sections[0].questions[0].required = false;
  const ps = validateFormDefinition("onboarding_form", def);
  const hit = ps.find((p) => p.detail.includes("must stay required"));
  assert.ok(hit, JSON.stringify(ps));
  assert.ok(hit.message.includes("RRR certificate upload"), hit.message);
});

test("two uploads carrying one requirement still stops the publish, naming both questions", () => {
  const def = onboarding();
  def.sections[0].questions.push({ id: "rrr2", type: "file", accept: "pdf", label: "Second RRR upload", help: "", required: true, satisfies: "rrr" });
  const ps = validateFormDefinition("onboarding_form", def);
  const hit = ps.find((p) => p.detail.startsWith("two questions carry rrr"));
  assert.ok(hit, JSON.stringify(ps));
  assert.ok(hit.message.includes("RRR certificate upload") && hit.message.includes("Second RRR upload"), hit.message);
});

/* ---------- the other stray marks on a form question ---------- */

test("stray bind, profile, format and length marks are dropped with warnings; a bad digits length still refuses", () => {
  const def = onboarding();
  def.sections[0].questions.push(
    { id: "q2", type: "short", label: "Bound stray", help: "", required: false, bind: "name" },
    { id: "q3", type: "short", label: "Profile stray", help: "", required: false, profile: "no_such_field" },
    { id: "q4", type: "long", label: "Format stray", help: "", required: false, format: "email" },
    { id: "q5", type: "short", label: "Length stray", help: "", required: false, length: 9 },
    { id: "q6", type: "short", label: "Digits length", help: "", required: false, format: "digits", length: 99 },
  );
  const { def: cleaned, warnings: w } = cleanFormDefinition("onboarding_form", def);
  assert.equal(w.length, 4, JSON.stringify(w));
  for (const label of ["Bound stray", "Profile stray", "Format stray", "Length stray"]) {
    assert.ok(w.some((x) => x.message.includes(label)), `a warning names ${label}`);
  }
  const qs = Object.fromEntries(questionsOf(cleaned).map((q) => [q.id, q]));
  assert.equal(qs.q2.bind, undefined); assert.equal(qs.q3.profile, undefined);
  assert.equal(qs.q4.format, undefined); assert.equal(qs.q5.length, undefined);
  assert.equal(qs.q6.length, 99, "a live setting is never dropped");
  const ps = validateFormDefinition("onboarding_form", cleaned);
  assert.ok(ps.some((p) => p.detail === "an exact length is for a digits answer, 1–40" && p.message.includes("Digits length")), JSON.stringify(ps));
});

test("a form problem names its question", () => {
  const def = onboarding();
  def.sections[0].questions.push({ id: "q2", type: "choice", label: "Pick a colour", help: "", required: false, options: ["Red", "Red"] });
  const ps = validateFormDefinition("onboarding_form", def);
  const hit = ps.find((p) => p.detail === "two options are the same");
  assert.ok(hit, JSON.stringify(ps));
  assert.ok(hit.message.includes("the question “Pick a colour”"), hit.message);
});

test("the shipped onboarding form is untouched by cleaning", () => {
  const { def: cleaned, warnings: w } = cleanFormDefinition("onboarding_form", clone(DEFAULT_FORMS.onboarding_form));
  assert.deepEqual(w, []);
  assert.deepEqual(cleaned, clone(DEFAULT_FORMS.onboarding_form));
});

/* ---------- email: stray shared field, stray format, stray format settings ---------- */

test("email strays are dropped with warnings on the publish path; real problems still refuse", () => {
  const tpl = { ...effectiveTemplate("deadline_changed", {}), look: "no_such_format" };
  const data = { templates: { deadline_changed: tpl }, shared: { idLabel: "ID", no_such_field: "x" },
    looks: { no_such_format: { band: "primary" }, letter: { no_such_option: "x", band: "primary" } } };
  const ps = validateScopeData("email", data);
  assert.deepEqual(errors(ps), [], JSON.stringify(ps));
  const w = warnings(ps);
  assert.ok(w.some((x) => x.key === "email.deadline_changed" && x.message.includes("no_such_format")), JSON.stringify(w));
  assert.ok(w.some((x) => x.key === "email.shared.no_such_field"), JSON.stringify(w));
  assert.ok(w.some((x) => x.key === "email.looks.no_such_format"), JSON.stringify(w));
  assert.ok(w.some((x) => x.key === "email.looks.letter.no_such_option"), JSON.stringify(w));
  assert.equal(data.templates.deadline_changed.look, undefined, "the stray format setting is gone from what publishes");
  assert.equal(data.shared.no_such_field, undefined);
  assert.equal(data.looks.no_such_format, undefined);
  assert.equal(data.looks.letter.no_such_option, undefined);
  assert.equal(data.looks.letter.band, "primary", "real settings stay");
});

test("the template and shared validators no longer refuse strays on their own", () => {
  const tpl = { ...effectiveTemplate("deadline_changed", {}), look: "no_such_format" };
  assert.ok(!validateTemplate("deadline_changed", tpl).some((p) => String(p.detail).includes("unknown format")));
  assert.deepEqual(validateShared({ no_such_field: "x" }), []);
  assert.deepEqual(validateLooks({ no_such_format: { band: "primary" }, letter: { no_such_option: "x" } }), []);
  const { looks, warnings: w } = cleanLooks({ letter: { no_such_option: "x" } });
  assert.equal(w.length, 1); assert.equal(looks.letter.no_such_option, undefined);
  const bad = validateScopeData("email", { looks: { letter: { band: "no_such_value" } } });
  assert.ok(errors(bad).some((p) => p.key === "email.looks.letter.band"), "a real option with a bad value still refuses");
  const cleanedShared = cleanEmailData({ shared: { no_such_field: "x" } });
  assert.equal(cleanedShared.warnings.length, 1);
  assert.deepEqual(cleanedShared.data.shared, {});
});

/* ---------- theme: stray tokens and surfaces ---------- */

test("theme strays are dropped with warnings; a bad value on a real token still refuses", () => {
  const data = { tokens: { "color.primary": "#aabbcc", no_such_token: "#ffffff" },
    surfaces: { no_such_surface: { "color.primary": "#aabbcc" }, home: { no_such_token: "#ffffff", "color.primary": "not-a-colour" } } };
  const ps = validateScopeData("theme", data);
  const w = warnings(ps);
  assert.ok(w.some((x) => x.key === "no_such_token"), JSON.stringify(w));
  assert.ok(w.some((x) => x.key === "surfaces.no_such_surface"), JSON.stringify(w));
  assert.ok(w.some((x) => x.key === "surfaces.home.no_such_token"), JSON.stringify(w));
  assert.ok(errors(ps).some((p) => p.key === "surfaces.home.color.primary" && p.detail === "invalid value"), JSON.stringify(ps));
  assert.equal(data.tokens.no_such_token, undefined);
  assert.equal(data.surfaces.no_such_surface, undefined);
  assert.equal(data.surfaces.home.no_such_token, undefined);
  assert.equal(data.tokens["color.primary"], "#aabbcc", "real settings stay");
});

/* ---------- leadership applications: stray materials, stages and question marks ---------- */

test("leadership strays are dropped with warnings on the publish path", () => {
  const def = clone(DEFAULT_LEADERSHIP_TEMPLATES.coordinator);
  def.materials = { ...(def.materials || {}), no_such_document: "required" };
  def.stages = { ...(def.stages || {}), no_such_stage: { label: "Nowhere" } };
  const q = def.sections.flatMap((s) => s.questions)[0];
  q.satisfies = "rrr";
  const data = { templates: { coordinator: def } };
  const ps = validateScopeData("leadership_apps", data);
  assert.deepEqual(errors(ps), [], JSON.stringify(ps));
  const w = warnings(ps);
  assert.ok(w.some((x) => x.message.includes("no_such_document")), JSON.stringify(w));
  assert.ok(w.some((x) => x.message.includes("no_such_stage")), JSON.stringify(w));
  assert.ok(w.some((x) => x.message.includes(q.label)), JSON.stringify(w));
  const cleaned = data.templates.coordinator;
  assert.equal(cleaned.materials.no_such_document, undefined);
  assert.equal(cleaned.stages.no_such_stage, undefined);
  assert.equal(cleaned.sections.flatMap((s) => s.questions)[0].satisfies, undefined);
  const direct = validateLeadershipTemplate("coordinator", def);
  assert.ok(!direct.some((p) => /unknown material|unknown stage|bound to a record/.test(p.detail)), "the validator itself no longer refuses strays");
  const { warnings: cw } = cleanLeadershipTemplate("coordinator", cleaned);
  assert.deepEqual(cw, [], "already clean");
});

/* ---------- end to end: the publish itself ---------- */

import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";
import { digest } from "../netlify/lib/content.mjs";

const PUBLISHER = "casey.kim@example.org";   // SPILL Technical Coordinator: may edit and publish
let db, editor;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); editor = await sessionFor(PUBLISHER); });
after(async () => { await db.close(); await closeAdmin(); });

const formsState = () => api("editor.state", { scope: "forms" }, { cookie: editor });

test("a Save carrying a stray requirement mark publishes, warns, and stores the form without the mark", async () => {
  const st = await formsState();
  const current = (st.published.data && st.published.data.forms && st.published.data.forms.onboarding_form) || null;
  const def = clone(current || DEFAULT_FORMS.onboarding_form);
  def.sections[0].questions.push({ id: "stray_q", type: "short", label: "Fictional stray question", help: "", required: false, max: 200, satisfies: "rrr" });
  const r = await api("editor.save", { scope: "forms", changes: { "forms.onboarding_form": { value: def, base: digest(current ?? null) } } }, { cookie: editor });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.published, true);
  assert.ok(Array.isArray(r.warnings) && r.warnings.some((x) => x.message.includes("Fictional stray question")), JSON.stringify(r.warnings));
  const afterState = await formsState();
  const saved = afterState.published.data.forms.onboarding_form.sections.flatMap((s) => s.questions).find((q) => q.id === "stray_q");
  assert.equal(saved.satisfies, undefined, "the published form carries no stray mark");
});

test("a Save that makes the RRR upload optional is still refused, naming the question", async () => {
  const st = await formsState();
  const current = st.published.data.forms.onboarding_form;
  const def = clone(current);
  const rrr = def.sections.flatMap((s) => s.questions).find((q) => q.satisfies === "rrr");
  rrr.required = false;
  const r = await api("editor.save", { scope: "forms", changes: { "forms.onboarding_form": { value: def, base: digest(current ?? null) } } }, { cookie: editor });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.ok(r.problems.some((p) => p.message.includes(rrr.label) && p.message.includes("must stay required")), JSON.stringify(r.problems));
});
