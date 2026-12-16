/* plain-census.mjs — WHAT DOES THE BRACKET STRIP COST, counted rather than guessed.
 * ==========================================================================================
 * SEC1 §8 left netlify/lib/sanitize.mjs's plain() alone and said why: "roughly sixty save
 * paths use it (workshop names, announcement titles, training titles, area card titles)…
 * adding a bracket strip silently alters what those sixty paths store."
 *
 * That is a cost, not a blocker, and it is measurable. A value only changes if it holds a `<`
 * or a `>` that is NOT part of a whole tag — a whole tag was already being removed. So this
 * counts, over everything the repository ships:
 *   1. every plain() call site on the server, and every field name it is applied to;
 *   2. every value in repo/modules/*.json sitting in a field one of those call sites writes,
 *      and how many of them carry a bare bracket;
 *   3. the Mock's own restatements of plain(), so "both halves" is a list rather than a hope.
 *
 * Run: node docs/audit/2026-08-28/cleanup/plain-census.mjs
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const blank = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
                      .replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m0, p) => p + " ".repeat(m0.length - p.length));

/* ---- 1 · the server's call sites ---- */
const ACTION_FILES = fs.readdirSync(path.join(ROOT, "netlify", "actions")).filter((f) => f.endsWith(".mjs"))
  .map((f) => "netlify/actions/" + f).concat(["netlify/lib/sanitize.mjs"]);
let total = 0;
const fields = new Map();
for (const f of ACTION_FILES) {
  const src = blank(read(f));
  const re = /\bplain\(/g;
  let m;
  while ((m = re.exec(src))) {
    if (/[A-Za-z0-9_$.]/.test(src[m.index - 1] || "")) continue;   // plainOnly, explain, …
    if (/function\s+$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue;
    total++;
    /* The field a call site WRITES, read off the assignment or property in front of it —
       `label: plain(r.label, 80)` and `const title = plain(body.title, 120)` both name one. */
    const before = src.slice(Math.max(0, m.index - 60), m.index);
    const name = (/([A-Za-z0-9_$]+)\s*[:=]\s*$/.exec(before) || [])[1] || "(unnamed)";
    const line = src.slice(0, m.index).split("\n").length;
    if (!fields.has(name)) fields.set(name, []);
    fields.get(name).push(`${f}:${line}`);
  }
}
console.log(`# 1 · plain() on the server — ${total} call sites across ${ACTION_FILES.length} files`);
console.log(`      ${fields.size} distinct field names written through it:`);
for (const [name, at] of [...fields].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`        ${String(at.length).padStart(2)}x  ${name.padEnd(18)} ${at.slice(0, 3).join(", ")}${at.length > 3 ? " …" : ""}`);
}

/* ---- 2 · what the repository ships into those fields ---- */
const STRIP = (s) => String(s).replace(/<[^>]*>/g, "");
const names = new Set([...fields.keys()].filter((n) => n !== "(unnamed)"));
let scanned = 0, wouldChange = [];
const files = fs.readdirSync(path.join(ROOT, "repo", "modules")).filter((f) => f.endsWith(".json"));
for (const f of files) {
  let j;
  try { j = JSON.parse(read("repo/modules/" + f)); } catch { continue; }
  (function walk(n, p) {
    if (typeof n === "string") {
      const k = p[p.length - 1];
      if (!names.has(k)) return;
      scanned++;
      /* The ONLY values the new rule touches: a bracket that survives the whole-tag removal
         the rule already did. Everything else comes back exactly as it does today. */
      if (/[<>]/.test(STRIP(n))) wouldChange.push(`${f} ${p.join(".")}: ${JSON.stringify(n.slice(0, 90))}`);
      return;
    }
    if (Array.isArray(n)) return n.forEach((v, i) => walk(v, p.concat(i)));
    if (n && typeof n === "object") return Object.keys(n).forEach((k) => walk(n[k], p.concat(k)));
  })(j, []);
}
console.log(`\n# 2 · what the repository ships into those field names`);
console.log(`      ${scanned} values scanned across ${files.length} module files`);
console.log(`      ${wouldChange.length} would come back different under the bracket strip:`);
for (const w of wouldChange.slice(0, 20)) console.log(`        ${w}`);

/* ---- 3 · the Mock's restatements, named ---- */
const app = read("repo/assets/js/app.js");
const lines = app.split("\n");
const restated = [];
lines.forEach((l, i) => {
  if (!/replace\(\/<\[\^>\]\*>\/g, ""\)/.test(l) && !/replace\(\/<\[\^>\]\*>\/g,\s*""\)/.test(l)) return;
  restated.push(`app.js:${i + 1}  ${l.trim().slice(0, 110)}`);
});
console.log(`\n# 3 · the Mock's own strip-the-tags lines — ${restated.length} of them`);
for (const r of restated) console.log(`        ${r}`);
console.log(`\n      (a line that TRIMS and CAPS after the strip is plain()'s twin; one that replaces`);
console.log(`       with a SPACE and collapses whitespace is a search/preview helper and is not.)`);
