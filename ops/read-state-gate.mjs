/* The static half of the read-state gate (the behavioural half is
 * test/read-state-gate-browser.test.mjs, run by npm test). Run from ops/check.mjs.
 *
 * It holds the shared read-state piece (site/assets/js/lib/read-state.js) and every surface
 * that has adopted it to the contract of 3 December 2026:
 * - the piece exists and renders the three states named loading, failed and empty;
 * - the shared wording is in the content registry exactly: "This could not be loaded."
 *   (portal.readstate.failed) and "Try again" (portal.readstate.retry);
 * - each adopted surface imports the piece and draws its `failed` state when its read fails;
 * - the gate test names each adopted surface's action, so a surface cannot quietly drop out. */

import fs from "node:fs";
import path from "node:path";

/* The adopted surfaces: file, and the API action whose failure the gate test simulates. */
export const READ_STATE_SURFACES = [
  { file: "site/assets/js/portal/today.js", action: "work.today" },
  { file: "site/assets/js/portal/supporter.js", action: "supporter.assignments" },
  { file: "site/assets/js/portal/membership.js", action: "member.pipeline" },
  { file: "site/assets/js/portal/applicants.js", action: "applicants.list" },
];

export function readStateGateFindings(root) {
  const findings = [];
  const read = (rel) => { try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch { return null; } };

  const piece = read("site/assets/js/lib/read-state.js");
  if (!piece) findings.push("site/assets/js/lib/read-state.js is missing: the shared read-state piece");
  else {
    for (const state of ["loading", "failed", "empty"]) {
      if (!piece.includes(`"${state}"`)) findings.push(`read-state.js does not render the "${state}" state`);
    }
    if (!piece.includes('t("portal.readstate.failed")')) findings.push("read-state.js does not draw the failed line from portal.readstate.failed");
    if (!piece.includes('t("portal.readstate.retry")')) findings.push("read-state.js does not draw its Try again button from portal.readstate.retry");
  }

  const copy = read("site/shared/copy/portal.mjs") || "";
  if (!copy.includes('T("portal.readstate.failed", "This could not be loaded."')) findings.push('the registry does not carry portal.readstate.failed as exactly "This could not be loaded."');
  if (!copy.includes('T("portal.readstate.retry", "Try again"')) findings.push('the registry does not carry portal.readstate.retry as exactly "Try again"');

  const gate = read("test/read-state-gate-browser.test.mjs");
  if (!gate) findings.push("test/read-state-gate-browser.test.mjs is missing: the read-state gate test");
  for (const { file, action } of READ_STATE_SURFACES) {
    const src = read(file);
    if (!src) { findings.push(`${file} is missing (a read-state adopted surface)`); continue; }
    if (!src.includes("lib/read-state.js")) findings.push(`${file} no longer imports the read-state piece`);
    if (!src.includes('readState({ state: "failed"')) findings.push(`${file} does not draw the read-state failed state for a failed read`);
    if (gate && !gate.includes(`"${action}"`)) findings.push(`the read-state gate test does not simulate a failed read for ${action} (${file})`);
  }
  return findings;
}
