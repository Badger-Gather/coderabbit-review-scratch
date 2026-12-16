/* keysite-census.mjs — the "sixteen left-alone sites" that nobody could reconcile to thirteen.
 * ==========================================================================================
 * Wave 0's report said 24 body-keyed write sites were read, 8 were guarded, and "the other
 * sixteen were left alone and are listed in the commit's reasoning". They are not listed there.
 * Wave 0.1 re-derived them, named THIRTEEN, verified all thirteen, and refused to invent the
 * other three: "either the count of 24 or the count of 8 is off by three"
 * (wave0/REPORT-W01.md §3(a), filed in §4 as unreconciled).
 *
 * This settles it by counting, rather than by arguing about two remembered numbers. A site is
 *   obj[expr] = …        or   obj[expr] += …
 * where `expr` is not a literal and not a plain loop index — i.e. somewhere a key that could
 * have come from a request body is used to write. It reports every one in netlify/, says which
 * are guarded by SEC-001's isSafeKey/firstUnsafeKey, and leaves the rest to be read.
 *
 * It is a RECONCILIATION, not a security check: the guarded/unguarded split is a starting point
 * for reading, and Wave 0.1's table is the reasoning about why the unguarded ones are safe.
 *
 *   node docs/audit/2026-08-28/cleanup/keysite-census.mjs
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");

function files(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const p = dir + "/" + e.name;
    if (e.isDirectory()) files(p, out);
    else if (e.name.endsWith(".mjs")) out.push(p);
  }
  return out;
}
const blank = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
                      .replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m0, p) => p + " ".repeat(m0.length - p.length));

/* A write THROUGH a computed key. Deliberately generous — a census that misses one is worse
   than a census that reports one to be dismissed by reading it. */
const SITE = /\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\[([^\]\n]+)\]\s*(?:=[^=]|\+=|\|\|=|\?\?=)/g;
const LITERAL = /^\s*(['"`]|-?\d+\s*$)/;
const GUARD = /isSafeKey|firstUnsafeKey|hasOwnProperty|SHEET_IDS|AREA_IDS|leafKeys|\.has\(/;

const rows = [];
for (const f of [...files("netlify/actions"), ...files("netlify/lib")]) {
  const src = blank(fs.readFileSync(path.join(ROOT, f), "utf8"));
  const lines = src.split("\n");
  let m;
  SITE.lastIndex = 0;
  while ((m = SITE.exec(src))) {
    const key = m[2].trim();
    if (LITERAL.test(key)) continue;
    const line = src.slice(0, m.index).split("\n").length;
    /* "Guarded" means a guard appears in the same function-sized window above the write.
       Twenty lines is the window Wave 0.1's table needed for every one of its thirteen. */
    const above = lines.slice(Math.max(0, line - 21), line).join(" ");
    rows.push({ f, line, expr: `${m[1]}[${key}]`, guarded: GUARD.test(above) });
  }
}
const guarded = rows.filter((r) => r.guarded);
const open = rows.filter((r) => !r.guarded);
console.log(`# body-keyed write sites in netlify/ — ${rows.length} found`);
console.log(`  ${guarded.length} have a guard or an allow-list within twenty lines above them`);
console.log(`  ${open.length} do not, and are the ones that have to be read\n`);
console.log("## guarded");
for (const r of guarded) console.log(`  ${r.f}:${r.line}  ${r.expr}`);
console.log("\n## to be read");
for (const r of open) console.log(`  ${r.f}:${r.line}  ${r.expr}`);
