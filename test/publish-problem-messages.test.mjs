/* Publish problems in plain words (the owner, 22 November 2026). The message he was shown —
 * "email.deadline_changed — {{change_reason}} is not available in this template
 * (content.missing_variable)" — named nothing he could act on. Every problem the content
 * editors can show now carries a `message`: the item named as the editor names it, what is
 * wrong in plain words, and what to do. The checks themselves are unchanged; the editors
 * show the message and never the raw code. These tests pin the wording. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { validateTemplate, effectiveTemplate, validateShared } from "../site/shared/render-email.mjs";
import { validateLooks } from "../site/shared/email-looks.mjs";
import { validateContent, FIELDS } from "../site/shared/registry.mjs";
import { validateFormDefinition } from "../site/shared/forms.mjs";
import { validateLeadershipTemplate } from "../site/shared/leadership-templates.mjs";
import { validateScopeData } from "../netlify/lib/content.mjs";

const DEADLINE_MESSAGE = "The Deadline changed by a coordinator email uses {{change_reason}}, but that email no longer receives a change reason. Remove it from the email text, then publish again.";

const deadlineWithChangeReason = () => {
  const base = effectiveTemplate("deadline_changed", {});
  return { ...base, footer: `${base.footer || ""} {{change_reason}}` };
};

test("the problem the owner hit reads as a plain sentence", () => {
  const problems = validateTemplate("deadline_changed", deadlineWithChangeReason());
  const hit = problems.find((p) => p.code === "content.missing_variable");
  assert.ok(hit, "the refusal itself is unchanged");
  assert.equal(hit.detail, "{{change_reason}} is not available in this template", "the detail is unchanged");
  assert.equal(hit.message, DEADLINE_MESSAGE);
});

test("the same message comes through the publish gate", () => {
  const problems = validateScopeData("email", { templates: { deadline_changed: deadlineWithChangeReason() } });
  const hit = problems.find((p) => p.code === "content.missing_variable");
  assert.ok(hit, "the gate still refuses");
  assert.equal(hit.message, DEADLINE_MESSAGE);
});

test("a site text names the field an admin sees", () => {
  const f = FIELDS.find((x) => x.type === "text" && x.required);
  assert.ok(f, "there is a required text field to check against");
  const [p] = validateContent({ [f.key]: "" });
  assert.equal(p.message, `The ${f.label} is empty, and it has to have text. Add the text, then publish again.`);
});

test("the shared email texts are named by what they are", () => {
  const [p] = validateShared({ idLabel: "" });
  assert.equal(p.message, "The label before each email's ID can't be empty. Add it, then publish again.");
});

test("an email format's top line names the format", () => {
  const [p] = validateLooks({ letter: { kicker: "x".repeat(41) } });
  assert.equal(p.message, "The Letter format's top line is longer than 40 characters. Fix it, then publish again.");
});

test("a form problem names the form", () => {
  const problems = validateFormDefinition("application", { title: 42 });
  assert.ok(problems.length > 0, "the broken form is still refused");
  for (const p of problems) {
    assert.ok(p.message && p.message.includes("Student Supporter application"), `no plain message on: ${p.detail}`);
    assert.ok(!p.message.includes("content.invalid"), "the raw code never shows");
  }
});

test("an application problem names the application", () => {
  const problems = validateLeadershipTemplate("coordinator", {});
  assert.ok(problems.length > 0, "the empty application is still refused");
  for (const p of problems) {
    assert.ok(p.message && p.message.includes("SPILL Coordinator"), `no plain message on: ${p.detail}`);
    assert.ok(!p.message.includes("content.invalid"), "the raw code never shows");
  }
});

test("no publish problem from any scope is left without a plain message", () => {
  const sets = [
    validateScopeData("email", { templates: { deadline_changed: { ...effectiveTemplate("deadline_changed", {}), subject: "" } } }),
    validateScopeData("site", { not_a_field: "x" }),
    validateScopeData("theme", { tokens: { not_a_token: "#fff" } }),
    validateScopeData("forms", { forms: { application: { title: 42 } } }),
    validateScopeData("leadership_apps", { templates: { coordinator: {} } }),
  ];
  for (const problems of sets) {
    assert.ok(problems.length > 0, "each broken set is still refused");
    for (const p of problems) {
      assert.ok(typeof p.message === "string" && p.message.length > 0, `${p.key} has no plain message`);
      assert.ok(!p.message.includes(p.code), `${p.key} shows its raw code`);
    }
  }
});
