/* The design system's own values, from repo/assets/css/intranet.css, for export_copy.py.

   #/module/design-system prints the palette by READING THE LIVE STYLESHEET:
       function dsVal(name) { return getComputedStyle(document.documentElement).getPropertyValue(name) }
   so "#B60000" is on the page, and it exists in NO source file the export walks — not the module
   JSON, not app.js's keyed strings. It was reachable by neither route, and named three times as
   "the export must learn a new source" without that source being built. This is it.

   Values only, and deliberately NOT clickable: what is printed must equal what the stylesheet
   actually paints, and an override on the page would make the style guide lie about the colour it
   is documenting. The sheet is the right route for a machine fact somebody may still need to read
   back or reword.

   Declarations inside a media query or a [data-theme] block are skipped: the same token is
   redefined there for dark mode, and two rows under one name would make the sheet ambiguous about
   which one the page shows.
*/
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const CSSDIR = join(HERE, "..", "assets", "css");

/* EVERY stylesheet the site ships, not just the big one. The first version of this file read
   intranet.css alone and missed 23 values: --spark-ring lives in components.css and
   --status-danger-edge in tokens.css. A file that exists and is skipped is a silent hole, the same
   fault this whole class exists to close. */
const FILES = ["tokens.css", "base.css", "components.css", "intranet.css", "pages.css",
               "training.css", "skills-guide.css"];

const rows = [];
const seen = new Set();

/* MATCH EVERY DECLARATION ON THE LINE, not the first. This stylesheet packs a whole tier onto one
   line — `--tier-director-ink:#1F5E86; --tier-director-bg:#E9F1F7; --tier-director-border:#B6D2E4;`
   — and a `^(--...)` anchored regex took one of the three and dropped two. */
const DECL = /(--[a-z0-9-]+)\s*:\s*([^;}]+)[;}]/gi;

for (const file of FILES) {
  const path = join(CSSDIR, file);
  if (!existsSync(path)) continue;
  const css = readFileSync(path, "utf8");
  let depth = 0, inRoot = false, rootDepth = -1;
  for (const rawLine of css.split("\n")) {
    const line = rawLine.trim();
    if (/^:root\b/.test(line) && !/\[data-theme/.test(line)) { inRoot = true; rootDepth = depth; }
    if (inRoot && depth === rootDepth + 1) {
      DECL.lastIndex = 0;
      let m;
      while ((m = DECL.exec(rawLine)) !== null) {
        const [, name, value] = m;
        const v = value.trim();
        if (!v || seen.has(name)) continue;
        seen.add(name);
        rows.push({ key: `design:token:${name.replace(/^--/, "")}`, text: v, kind: "Design token value" });
      }
    }
    depth += (rawLine.match(/\{/g) || []).length - (rawLine.match(/\}/g) || []).length;
    if (inRoot && depth <= rootDepth) inRoot = false;
  }
}
process.stdout.write(JSON.stringify(rows));
