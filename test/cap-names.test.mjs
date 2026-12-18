/* Every capability has a plain-language name for the Role Permissions table
 * (ops.perm.cap.<cap> in site/shared/copy/portal-admin.mjs; site/assets/js/portal/permissions.js
 * › capName). The client renders an empty string for a key the registry does not hold, so a
 * capability with no name shows as a blank row — checkmarks with nothing beside them. The five
 * advancement permissions and View As shipped that way; this test keeps the gap from returning
 * (the Access Denied short names have the same guard in denied-area-names.test.mjs). */

import { test } from "node:test";
import assert from "node:assert/strict";

test("every capability has a plain-language name for the Role Permissions table", async () => {
  const { ALL_CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const { PORTAL_ADMIN_FIELDS } = await import("../site/shared/copy/portal-admin.mjs");
  const names = new Map(PORTAL_ADMIN_FIELDS.filter((f) => f[0].startsWith("ops.perm.cap.")).map((f) => [f[0].slice("ops.perm.cap.".length), f[1]]));
  const missing = ALL_CAPABILITIES.filter((cap) => !names.has(cap));
  assert.deepEqual(missing, [], `capabilities with no name: ${missing.join(", ")}`);
  for (const cap of ALL_CAPABILITIES) {
    assert.ok(String(names.get(cap)).trim().length > 0, `ops.perm.cap.${cap} is empty`);
  }
});
