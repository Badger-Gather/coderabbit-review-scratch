/* Placeholders in email templates are optional (the owner, 17 November 2026: "I should not get an
 * error if I remove a SPILL ID from an email"). A template that drops a variable - the SPILL ID in
 * the intake confirmation is his example - validates, passes the content store's own save
 * validation, and renders without it. A template that loses a required data section is still
 * refused: sections carry records, not placeholders (that refusal is pinned in edges.test.mjs). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { validateTemplate, effectiveTemplate, renderEmail } from "../site/shared/render-email.mjs";
import { validateScopeData } from "../netlify/lib/content.mjs";
import { SAMPLE_DATA, sampleVarsAt } from "../site/shared/sample-data.mjs";
import { inlineLogoSrc } from "../netlify/lib/mail/logo.mjs";

/* The intake confirmation with every {{spill_id}} taken out, subject and body alike. */
const noSpillId = () => {
  const base = effectiveTemplate("intake_confirmation", {});
  const strip = (s) => String(s || "").replace(/\s*\(?\{\{\s*spill_id\s*\}\}\)?/g, "").replace(/\s{2,}/g, " ").trim();
  return { ...base, subject: strip(base.subject),
    blocks: base.blocks.map((b) => (b.text ? { ...b, text: strip(b.text) } : b)) };
};

test("a template with the SPILL ID removed validates and passes the save validation", () => {
  const edited = noSpillId();
  assert.ok(!JSON.stringify({ subject: edited.subject, preheader: edited.preheader, footer: edited.footer, blocks: edited.blocks }).includes("spill_id"), "the edit really removed it from the words");
  assert.deepEqual(validateTemplate("intake_confirmation", edited), []);
  assert.deepEqual(validateScopeData("email", { templates: { intake_confirmation: edited } }), []);
});

test("and it renders and sends without the ID", () => {
  const edited = noSpillId();
  const out = renderEmail({ templateKey: "intake_confirmation",
    emailData: { templates: { intake_confirmation: edited } }, themeData: {},
    vars: { ...sampleVarsAt("https://badgerspill.org"), reference: "OM-TEST" },
    data: SAMPLE_DATA, origin: "https://badgerspill.org", logoSrc: inlineLogoSrc });
  assert.equal(out.subject, "We received your SPILL");
  assert.ok(!out.html.includes("{{"), "no placeholder is left in the HTML");
  assert.ok(!out.text.includes("{{"), "no placeholder is left in the plain text");
  /* The sample SPILL ID the default wording would have printed is nowhere in the message. */
  const withId = renderEmail({ templateKey: "intake_confirmation", emailData: {}, themeData: {},
    vars: { ...sampleVarsAt("https://badgerspill.org"), reference: "OM-TEST" },
    data: SAMPLE_DATA, origin: "https://badgerspill.org", logoSrc: inlineLogoSrc });
  /* The unedited subject carries no SPILL ID either: the student-facing subject was settled
   * without it (the email notes and the student-subject ruling, 17 November 2026). The ID the
   * edit removes is the one in the body, which the unedited render does print. */
  assert.equal(withId.subject, "We received your SPILL", "the settled subject has no SPILL ID");
  assert.ok(withId.text.includes(sampleVarsAt("https://badgerspill.org").spill_id), "the unedited body does print it");
  assert.ok(!out.subject.includes(sampleVarsAt("https://badgerspill.org").spill_id), "the edited one does not");
});
