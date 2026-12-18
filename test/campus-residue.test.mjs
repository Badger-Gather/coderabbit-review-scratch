/* The residue scan (multi-campus Phase 1, W7): the term list is the owned set, every allowlist
 * entry carries a reason a reviewer can check, and the scan runs against this tree's campus. The
 * staging gate itself — zero unallowlisted hits under campus/example.json — is proven in the
 * Phase 1 handoff from a scratch copy, because this tree's generated module is UW–Madison's. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { RESIDUE_TERMS, RESIDUE_ALLOWLIST, isAllowlistedDistFile, scanResidue } from "../ops/scan-residue.mjs";

test("the residue terms are the owned UW set", () => {
  for (const t of ["Badger SPILL", "Badger Supports", "badgersupports", "wisc.edu", "UHS", "Madison", "UW–Madison", "badgerspill.org"])
    assert.ok(RESIDUE_TERMS.includes(t), t);
});

test("every allowlist entry says why, and only named files are allowlisted", () => {
  for (const a of RESIDUE_ALLOWLIST) assert.ok(a.why && a.why.length > 20, a.file);
  assert.equal(isAllowlistedDistFile("shared/changelog.mjs"), true);
  assert.equal(isAllowlistedDistFile("shared/campus-defaults.mjs"), true);
  assert.equal(isAllowlistedDistFile("shared/copy/public.mjs"), true);
  assert.equal(isAllowlistedDistFile("shared/registry.mjs"), true);
  assert.equal(isAllowlistedDistFile("index.html"), false);
  assert.equal(isAllowlistedDistFile("assets/js/portal/coordinator.js"), false);
  assert.equal(isAllowlistedDistFile("shared/time.mjs"), false);
});

test("the scan runs on this tree and reports the badger campus without gating it", async () => {
  const r = await scanResidue({ distDir: "/nonexistent" });
  assert.equal(r.campus, "uw-madison");
  assert.ok(r.sources.length >= 3);
  /* UW's own defaults legitimately carry UW's facts; the report counts them. */
  assert.ok(r.unallowlisted > 0);
});
