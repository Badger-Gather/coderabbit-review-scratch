/* edf-census.mjs — every edf() and edfb() call site in app.js, counted and classified.
 * Answers the three questions the fix depends on:
 *   1. how many call sites are there, and how many templates are LITERALS?
 *   2. does any template carry markup on purpose (so the fix needs an opt-out at all)?
 *   3. which sites wrap the answer in esc(), and which concatenate it into an HTML string?
 * Run: node docs/audit/2026-08-28/cleanup/edf-census.mjs
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");
const raw = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf8");
/* Comments blanked character-for-character so line numbers survive — this file quotes its own
   calls in prose at least twice. */
const src = raw.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
               .replace(/(^|[^:"'\\])\/\/[^\n]*/g, (m0, p) => p + " ".repeat(m0.length - p.length));

function calls(fn) {
  const out = [];
  const re = new RegExp("\\b" + fn + "\\(", "g");
  let m;
  while ((m = re.exec(src))) {
    if (/[A-Za-z0-9_$.]/.test(src[m.index - 1] || "")) continue;
    if (/function\s+$/.test(src.slice(Math.max(0, m.index - 10), m.index))) continue;
    let depth = 0, q = null, args = [""], i = m.index + m[0].length, end = i;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { args[args.length - 1] += c; if (c === "\\") args[args.length - 1] += src[++i]; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") { q = c; args[args.length - 1] += c; continue; }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (!depth && c === ")") { end = i; break; } depth--; }
      if (c === "," && !depth) { args.push(""); continue; }
      args[args.length - 1] += c;
    }
    const line = src.slice(0, m.index).split("\n").length;
    const before = src.slice(Math.max(0, m.index - 4), m.index);
    out.push({ line, args: args.map((a) => a.trim()), escWrapped: before.endsWith("esc("), end });
  }
  return out;
}

for (const fn of ["edf", "edfb"]) {
  const list = calls(fn);
  const litRe = /^(['"])(?:\\.|(?!\1)[\s\S])*\1$/;
  const lit = list.filter((c) => litRe.test(c.args[1] || ""));
  const nonLit = list.filter((c) => !litRe.test(c.args[1] || ""));
  const markup = lit.filter((c) => { try { return /[<>]/.test(eval(c.args[1])); } catch { return false; } });
  const escd = list.filter((c) => c.escWrapped);
  const withVars = list.filter((c) => (c.args[2] || "").trim() && (c.args[2] || "").trim() !== "{}");
  console.log(`\n=== ${fn}() — ${list.length} call sites`);
  console.log(`    ${lit.length} literal templates, ${nonLit.length} not literal`);
  console.log(`    ${escd.length} wrapped in esc() by the caller`);
  console.log(`    ${withVars.length} inject at least one variable`);
  console.log(`    ${markup.length} literal templates carry a tag:`);
  for (const c of markup) console.log(`      app.js:${c.line}  ${c.args[1].slice(0, 100)}`);
  if (nonLit.length) {
    console.log(`    the non-literal templates:`);
    for (const c of nonLit) console.log(`      app.js:${c.line}  ${(c.args[1] || "").slice(0, 90)}`);
  }
  /* THE ONES THAT MATTER: not wrapped in esc(), and the surrounding line builds HTML. */
  const risky = list.filter((c) => !c.escWrapped && /["'][^"']*<|\+\s*["']</.test(src.slice(Math.max(0, c.line), 0) || "") === false);
  const lines = src.split("\n");
  const intoHtml = list.filter((c) => {
    if (c.escWrapped) return false;
    const around = lines.slice(Math.max(0, c.line - 3), c.line + 2).join(" ");
    return /[<][a-z/]/i.test(around);
  });
  console.log(`    ${intoHtml.length} are NOT esc()-wrapped and sit in a line that builds markup:`);
  for (const c of intoHtml) console.log(`      app.js:${c.line}  vars ${(c.args[2] || "—").slice(0, 70)}`);
}
