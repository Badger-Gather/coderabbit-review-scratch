// Placeholders are optional everywhere (Nicholas, 17 November 2026:
// "I should not get an error if I remove a SPILL ID from an email").
// The rule is documented in language/STYLE-GUIDE.md §4, language/EMAIL.md,
// and editing/EDIT-LAYER-CONTRACT.md — placeholders are information for
// the editor, never a save gate. SPILL pins it in its own test suite
// (test/email-optional-vars.test.mjs); this is the kit equivalent
// (kit-gap audit 2026-12-08, SPILL Gap 19).
//
// Why a test here, not another check: the rule is a *negative* — no kit
// surface may refuse a value for missing a placeholder. A check scans
// for defects; only a test can pin "this edit is accepted" against the
// surfaces an editor's words actually pass through. In the kit those
// surfaces are (a) the language gates, the only validation a Tier 1
// content value faces, and (b) the builder, which renders spec copy
// into pages and seeds the content source (the save home). The test
// exercises both, with a control proving the gates really are scanning
// the fixture (an undeclared placeholder DOES get reported — as a
// report, never a refusal).
//
// Run: node --test language/checks/placeholder-optional.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const kitRoot = join(here, "..", "..");
const run = (script, target) => execFileSync("node", [join(here, script), target], { encoding: "utf8" });

/* The pay.confirmation email body with EVERY placeholder removed — the
   editor's edit, in the shape of SPILL's SPILL-ID removal. */
const pattern = readFileSync(join(kitRoot, "language", "patterns", "pay.confirmation.md"), "utf8");
const bodyLine = pattern.split("\n").find((l) => l.includes("Body:"));
assert.ok(bodyLine && bodyLine.includes("{{amount_paid}}"), "the pattern body starts with placeholders in it");
const edited = bodyLine.replace(/.*Body:\s*`/, "").replace(/`.*$/, "")
  .replace(/\s*\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g, "").replace(/\s+([.,])/g, "$1").replace(/\s{2,}/g, " ").trim();
assert.ok(!edited.includes("{{"), "the edit really removed every placeholder");

const fixtureSite = (value) => {
  const dir = mkdtempSync(join(tmpdir(), "kit-placeholder-optional-"));
  mkdirSync(join(dir, "content"), { recursive: true });
  writeFileSync(join(dir, "content", "content.json"), JSON.stringify({ values: { "pay-confirmation-body": value } }, null, 2));
  return dir;
};

test("a content value with every placeholder removed is reported clean by the language gates", () => {
  const dir = fixtureSite(edited);
  for (const script of ["check-undefined-variables.mjs", "check-placeholder-integrity.mjs"]) {
    const out = run(script, dir);
    assert.ok(!out.includes("content.json"), `${script} must not report the placeholder-free value — placeholders are information, never a gate. Got:\n${out}`);
  }
});

test("control: an undeclared placeholder in a value IS reported (the gates are really scanning)", () => {
  const dir = fixtureSite("Your reference is {{not_a_variable}}.");
  const out = run("check-undefined-variables.mjs", dir);
  assert.ok(out.includes("content.json") && out.includes("not_a_variable"), `expected a report naming the undeclared variable. Got:\n${out}`);
});

test("the placeholder-free wording saves into the content source and renders on the built page", () => {
  const spec = JSON.parse(readFileSync(join(kitRoot, "sites", "specs", "lakeshore-choir.json"), "utf8"));
  spec.copy = { "choir-hero-lede": edited };
  const dir = mkdtempSync(join(tmpdir(), "kit-placeholder-optional-build-"));
  const specPath = join(dir, "spec.json");
  writeFileSync(specPath, JSON.stringify(spec, null, 2));
  const siteDir = join(dir, "site");
  execFileSync("node", [join(kitRoot, "builder", "init.mjs"), specPath, siteDir], { encoding: "utf8" });
  const page = readFileSync(join(siteDir, "index.html"), "utf8");
  assert.ok(page.includes(edited), "the built page renders the edited wording as written");
  assert.ok(!page.includes("{{"), "no placeholder reaches the rendered page");
  const saved = JSON.parse(readFileSync(join(siteDir, "content", "content.json"), "utf8"));
  assert.equal(saved.values["choir-hero-lede"], edited, "the content source (the save home) carries the placeholder-free value");
  assert.ok(existsSync(join(siteDir, "index.html")), "the build completed");
});
