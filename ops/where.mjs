/* Where `repo/` is.
 *
 * On Nicholas's machine `netlify/`, `ops/` and `repo/` sit side by side at the package root, so
 * `repo/` is one level up from `ops/`. In a working copy that nests the backend inside a `site/`
 * folder it is two levels up. Both layouts are real and both are fine — what is NOT fine is a
 * second copy of `repo/` existing so that each tool can find one where it expects it.
 *
 * That is exactly what happened on 30 July 2026: a stale duplicate sat beside the backend, the
 * build read the duplicate, and a deploy shipped a client that was one feature behind while every
 * check passed — because the checks were reading the duplicate too. One fact, one place. This
 * file is the one place.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));

function find() {
  for (const up of ["..", "../.."]) {
    const c = path.resolve(HERE, up, "repo");
    if (fs.existsSync(path.join(c, "assets", "js", "app.js"))) return c;
  }
  throw new Error("where.mjs: cannot find repo/ — it should sit beside netlify/ and ops/");
}

export const REPO = find();
export const APP_JS = path.join(REPO, "assets", "js", "app.js");
