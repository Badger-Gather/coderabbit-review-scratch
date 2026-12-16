/* gates/routelist.mjs — ONE route list, read by every gate that walks addresses.
   =============================================================================
   gates/routes.json is the manifest gates/render.mjs already walks. Six gates kept their own
   hand-written arrays of the same admin addresses and two ops scripts kept a seventh and an
   eighth copy, so adding a pane meant eight edits, deleting one meant eight more, and none of
   the six ever ran automatically. gates/README.md's "One route list" section has said this
   should be one line per gate since the manifest was written; this module is that line.

   WHAT EACH GATE KEEPS, AND WHAT IT GIVES UP. Each gate still owns its MEMBER routes — they
   drive deliberately different sets, and collapsing those would be a coverage change wearing
   a refactor's clothes. What they give up is the hand copy of the ADMIN addresses, which is
   the half that goes stale: the panes move, and a gate list nobody edited keeps walking an
   address that redirects, measuring one page twice under two names.

   WHY THIS MATTERS ON 2026-08-14 SPECIFICALLY. Shell B makes the rail the navigation and
   #/admin stops being a destination, and the Permissions pane is deleted. Both addresses now
   redirect. A gate holding either by hand goes green against a page it is not measuring.

   `#/admin` and `#/admin/permissions` are absent from routes.json ON PURPOSE. The manifest
   holds addresses that PAINT SOMETHING REAL UNDER THEIR OWN NAME; a redirect paints somebody
   else's page. gates/route_manifest.mjs is what asserts they redirect and stay absent.

   Run nothing here — it is a reader. */
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const packageRoot = () =>
  process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, '..');

/* Throws rather than returning [] on a missing or empty manifest. A route list that silently
   comes back empty turns every gate downstream into a clean run over nothing, which is this
   package's most expensive failure shape and the one ops/check.mjs already had once. */
export function allRoutes(root = packageRoot()) {
  const file = join(root, 'gates', 'routes.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const routes = manifest.routes;
  if (!Array.isArray(routes) || !routes.length)
    throw new Error('gates/routes.json holds no routes — a gate reading this would walk nothing and report a clean run.');
  return routes.slice();
}

export const isAdminRoute = r => r === '#/admin' || r.startsWith('#/admin/');
export function adminRoutes(root = packageRoot()) { return allRoutes(root).filter(isAdminRoute); }
export function memberRoutes(root = packageRoot()) { return allRoutes(root).filter(r => !isAdminRoute(r)); }
