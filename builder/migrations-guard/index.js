/* Netlify Build plugin (netlify.toml > plugins): stops a deploy before
 * it publishes when its build didn't pack every migration (check.js
 * says why that happens). Runs after the build, where Netlify's own
 * copy step has had its turn; a stopped deploy leaves the published
 * one in place.
 * Template: see README.md in this folder — in particular, replace the
 * generic recovery sentence below with the site's own publish route. */

import path from "node:path";
import { unstaged } from "./check.js";

export const onPostBuild = ({ constants, utils }) => {
  const src = path.resolve(constants.DB_MIGRATIONS_SRC || "netlify/database/migrations");
  const dist = path.resolve(constants.DB_MIGRATIONS_DIST || ".netlify/internal/db/migrations");
  const { total, missing, changed } = unstaged(src, dist);
  if (!missing.length && !changed.length) {
    console.log(`Migrations guard: all ${total} migrations are packed for this deploy.`);
    return;
  }
  const parts = [
    missing.length ? `${missing.length} of ${total} not packed (${missing.join(", ")})` : null,
    changed.length ? `${changed.length} packed with different SQL (${changed.join(", ")})` : null,
  ].filter(Boolean).join("; ");
  utils.build.failBuild(
    `Migrations guard: this deploy would not carry the database migrations: ${parts}. Netlify's build skipped its ` +
    `database migrations copy step, so publishing would put the code ahead of the database. Nothing was published. ` +
    `Deploy again from an up-to-date checkout of the site's main branch with the site's normal publish route, ` +
    `and if it stops here again, tell Netlify support the build skipped the migrations step.`);
};
