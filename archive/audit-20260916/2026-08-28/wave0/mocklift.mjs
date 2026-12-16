/* Lift one fragment of the Mock out of repo/assets/js/app.js and run it in node.
 *
 * Scaffolding for the Wave-0.1 session, not a check the project keeps — it lives in the
 * untracked report folder. It exists because the Mock is one 30,000-line browser file with no
 * export: `gates/parity.mjs` compares the Mock's shapes and tiers against the server's, and the
 * folded preview paints it, but neither RUNS a chosen branch of it and tells you what it
 * returned. This is the method the branch's independent reviewers used — read the bytes between
 * two anchors, hand them to `new Function`, call it — so the Mock half of a fix is proved the
 * same way the defect in it was found.
 *
 *   node docs/audit/2026-08-28/wave0/mocklift.mjs <start-anchor> <end-anchor> <preamble.js>
 *
 * `lift(startAnchor, endAnchor)` returns the source text; the caller wraps it. Importing this
 * module is the usual use.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { execFileSync } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
export const APP = path.resolve(HERE, "..", "..", "..", "..", "repo", "assets", "js", "app.js");
let SRC = fs.readFileSync(APP, "utf8");

/** Lift out of a committed revision instead of the working tree — which is how one script shows
 *  the defect at `2333fd1` and the fix afterwards, without editing the file back and forth. */
export function useRev(rev) {
  if (!rev) return;
  SRC = execFileSync("git", ["show", `${rev}:repo/assets/js/app.js`],
    { cwd: path.resolve(HERE, "..", "..", "..", ".."), encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** The whole of app.js at whatever revision is currently selected. */
export function readAll() { return SRC; }

/** The source text from the line containing `start` up to (not including) the line containing
 *  `end`, searching forward from `start`. Throws rather than returning a short read: a lift
 *  that silently matched nothing would prove whatever the caller hoped. */
export function lift(start, end) {
  const a = SRC.indexOf(start);
  if (a < 0) throw new Error(`lift: start anchor not found: ${start}`);
  const b = SRC.indexOf(end, a + start.length);
  if (b < 0) throw new Error(`lift: end anchor not found after start: ${end}`);
  return SRC.slice(a, b);
}

/** Every whole `function NAME(…) { … }` body in app.js, by brace balance, as [name, source].
 *  Used to hold every client CSV quoter to one answer. */
export function liftFunctions(nameRe = /^[A-Za-z_$][\w$]*$/) {
  const out = [];
  const re = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = re.exec(SRC))) {
    if (!nameRe.test(m[1])) continue;
    const open = SRC.indexOf("{", m.index);
    if (open < 0) continue;
    let depth = 0, i = open, inStr = "", esc = false;
    for (; i < SRC.length; i++) {
      const c = SRC[i];
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (c === "\\") { esc = true; continue; }
        if (c === inStr) inStr = "";
        continue;
      }
      if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
      if (c === "/" && SRC[i + 1] === "*") { i = SRC.indexOf("*/", i + 2) + 1; continue; }
      if (c === "/" && SRC[i + 1] === "/") { i = SRC.indexOf("\n", i + 2); continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) break; }
    }
    out.push([m[1], SRC.slice(m.index, i + 1), m.index]);
  }
  return out;
}
