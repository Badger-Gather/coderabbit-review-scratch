/* Access Denied names the missing permission in plain words (portal.denied.area.<cap> in
 * site/shared/copy/portal.mjs; site/assets/js/portal/ui.js › neededText). Where no short name
 * exists it falls back to the permission's full name. Every capability must have a short name
 * (decisions-audit item 17; the owner, 28 November 2026). */

import { test } from "node:test";
import assert from "node:assert/strict";

test("every capability has a plain-language short name for the Access Denied page", async () => {
  const { ALL_CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const { PORTAL_FIELDS } = await import("../site/shared/copy/portal.mjs");
  const areas = new Map(PORTAL_FIELDS.filter((f) => f[0].startsWith("portal.denied.area.")).map((f) => [f[0].slice("portal.denied.area.".length), f[1]]));
  const missing = ALL_CAPABILITIES.filter((cap) => !areas.has(cap));
  assert.deepEqual(missing, [], `capabilities with no short name: ${missing.join(", ")}`);
  for (const [cap, name] of areas) {
    assert.ok(ALL_CAPABILITIES.includes(cap), `portal.denied.area.${cap} names no capability`);
    assert.ok(String(name).trim().length > 0, `portal.denied.area.${cap} is empty`);
  }
});
