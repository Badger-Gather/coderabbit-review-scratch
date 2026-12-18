/* Versioning currency (check step 12): the three records of the versioning convention —
 * package.json's version, the changelog's newest shipped entry, and PUBLISHES.md's newest
 * publish — must agree, so a publish that bumps one and forgets another fails the suite
 * instead of shipping a version the records cannot support. File-based only: a publisher's
 * build copy is made by git archive and has no .git, so nothing here may ask git. */

import fs from "node:fs";
import path from "node:path";

const VERSIONED_LINE = /^(\d{4}-\d{2}-\d{2}) · SPILL v(\d+\.\d+\.\d+) · commit [0-9a-f]{7} · Netlify deploy [0-9a-z]{8} · migrations to \d{3}$/;
const LEGACY_LINE = /^(\d{4}-\d{2}-\d{2}) · SPILL .+ \(before versioning\) · commit [0-9a-f]{7} · Netlify deploy [0-9a-z]{8} · migrations to \d{3}$/;

export function versioningFindings(root) {
  const findings = [];
  const read = (rel) => { try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch { return null; } };

  const pkgText = read("package.json");
  if (pkgText === null) return ["package.json is missing"];
  const version = JSON.parse(pkgText).version;
  if (!/^\d+\.\d+\.\d+$/.test(version || "")) findings.push(`package.json carries no X.Y.Z version (found "${version ?? "none"}")`);

  const changelog = read(path.join("docs", "CHANGELOG.md"));
  if (changelog === null) { findings.push("docs/CHANGELOG.md is missing"); return findings; }
  const periods = [...changelog.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim()).filter((t) => t !== "[Unreleased]");
  const newest = periods[0] || "";
  const head = newest.match(/^\[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$/);
  if (!head) {
    findings.push(`the changelog's newest shipped entry ("${newest || "none"}") is not version-headed in the form [X.Y.Z] - YYYY-MM-DD`);
    return findings;
  }
  const [, headVersion, headDate] = head;
  if (version && headVersion !== version) findings.push(`package.json says ${version} but the changelog's newest entry is v${headVersion} — a publish bumps both together`);

  const publishes = read("PUBLISHES.md");
  if (publishes === null) { findings.push("PUBLISHES.md is missing"); return findings; }
  const lines = publishes.split("\n").filter((l) => /^\d{4}-\d{2}-\d{2} · /.test(l));
  if (!lines.length) { findings.push("PUBLISHES.md carries no publish lines"); return findings; }
  for (const line of lines) {
    if (!VERSIONED_LINE.test(line) && !LEGACY_LINE.test(line)) findings.push(`PUBLISHES.md line is not in the fixed form: ${line}`);
  }
  const versioned = lines.map((l) => l.match(VERSIONED_LINE)).filter(Boolean);
  if (!versioned.length) { findings.push("PUBLISHES.md carries no versioned publish line"); return findings; }
  const last = versioned[versioned.length - 1];
  if (version && last[2] !== version) findings.push(`PUBLISHES.md's newest publish is v${last[2]} but package.json says ${version} — the publish was not recorded, or the version was bumped without one`);
  if (last[1] > headDate) findings.push(`the changelog's newest entry is dated ${headDate}, older than the newest publish in PUBLISHES.md (${last[1]}) — the publish has no changelog entry`);
  return findings;
}
