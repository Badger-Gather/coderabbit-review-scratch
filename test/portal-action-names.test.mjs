/* Every action name the portal's scripts call must exist in the router's
 * registry (multi-campus Phase 3, W6-fix follow-up). The setup wizard's page
 * shipped calling portal.setup.* while the actions are setup.* — the API
 * tests passed, the page rendered, and only a screenshot showed it could
 * never load. This scan keeps the whole portal honest, not just the wizard. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIONS } from "../netlify/lib/router.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "site", "assets", "js");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

test("every literal action name in the portal scripts is a registered action", () => {
  const names = new Set(Object.keys(ACTIONS));
  const missing = [];
  for (const f of walk(root)) {
    if (!f.endsWith(".js")) continue;
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/call\("([a-z0-9_.-]+)"/g)) {
      if (!names.has(m[1])) missing.push(`${m[1]} (${path.basename(f)})`);
    }
  }
  assert.deepEqual(missing, []);
});
