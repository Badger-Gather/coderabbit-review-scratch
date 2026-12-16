/* SEC1 scratch — enumerate every edt()/edth()/edf()/edfb() call site and classify it.
   Untracked. Answers two questions per call site:
     - is the DEFAULT (2nd argument) a literal string, or an expression (i.e. possibly stored)?
     - is the call wrapped by the caller in esc(), or painted raw?
   Usage: node docs/audit/2026-08-28/sec1/sinks.mjs [what]
     what = raw | stored | rawstored | all | counts   (default: counts) */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] && fs.existsSync(process.argv[2]) ? process.argv[2] : ".");
const FILES = [
  "repo/assets/js/app.js",
  "repo/assets/js/editor.js",
  "repo/assets/js/ui/shell.js",
  "repo/assets/js/pages/events.js",
  "repo/assets/js/module-skills.js",
].filter((f) => fs.existsSync(path.join(ROOT, f)));

const WANT = process.argv[3] || process.argv[2] || "counts";
const FNS = ((process.argv.find((a) => a.startsWith("--fns=")) || "--fns=edt,edth").slice(6)).split(",");

/* Split a call's argument list at top-level commas, string- and paren-aware. */
function args(src, open) {
  const out = [];
  let depth = 0, q = null, cur = "", i = open + 1;
  for (; i < src.length; i++) {
    const c = src[i], p = src[i - 1];
    if (q) { cur += c; if (c === q && p !== "\\") q = null; continue; }
    if (c === '"' || c === "'" || c === "`") { q = c; cur += c; continue; }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") { if (depth === 0 && c === ")") break; depth--; }
    if (c === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  return { list: out.concat(cur.trim()), end: i };
}

const LITERAL = /^(["'])(?:\\.|(?!\1)[\s\S])*\1(?:\s*\+\s*(["'])(?:\\.|(?!\2)[\s\S])*\2)*$/;

const rows = [];
for (const rel of FILES) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  for (const fn of FNS) {
    const re = new RegExp(`\\b${fn}\\(`, "g");
    let m;
    while ((m = re.exec(src))) {
      const open = m.index + m[0].length - 1;
      /* skip the declaration itself */
      const before = src.slice(Math.max(0, m.index - 12), m.index);
      if (/function\s+$/.test(before)) continue;
      const { list } = args(src, open);
      /* a prose mention of edt() inside a comment has no arguments at all */
      if (list[1] === undefined) continue;
      const line = src.slice(0, m.index).split("\n").length;
      const pre = src.slice(Math.max(0, m.index - 5), m.index);
      rows.push({
        rel, line, fn,
        key: (list[0] || "").replace(/\s+/g, " ").slice(0, 60),
        def: (list[1] === undefined ? "«none»" : list[1]).replace(/\s+/g, " ").slice(0, 90),
        literal: list[1] !== undefined && LITERAL.test(list[1].trim()),
        escaped: /esc\($/.test(pre),
      });
    }
  }
}

const raw = rows.filter((r) => !r.escaped);
const stored = rows.filter((r) => !r.literal);
const rawStored = rows.filter((r) => !r.escaped && !r.literal);

const show = (list, title) => {
  console.log(`\n${title} — ${list.length}\n${"=".repeat(72)}`);
  for (const r of list) {
    console.log(`${r.rel}:${r.line}  ${r.escaped ? "esc " : "RAW "} ${r.fn}(${r.key}, ${r.def})`);
  }
};

if (WANT === "markup") {
  show(rows.filter((r) => /[<>]/.test(r.def)), "DEFAULTS THAT ARE MARKUP ON PURPOSE");
  process.exit(0);
}

if (WANT === "raw") show(raw, "PAINTED RAW (no esc() by the caller)");
else if (WANT === "stored") show(stored, "DEFAULT IS AN EXPRESSION (possibly a stored value)");
else if (WANT === "rawstored") show(rawStored, "RAW **AND** EXPRESSION DEFAULT — the candidate sinks");
else if (WANT === "all") show(rows, "EVERY CALL SITE");
else {
  console.log(`\nedt()/edth() call sites\n${"=".repeat(72)}`);
  console.log(`total                                  ${rows.length}`);
  console.log(`  wrapped in esc() by the caller       ${rows.length - raw.length}`);
  console.log(`  painted raw                          ${raw.length}`);
  console.log(`default is a literal string            ${rows.filter((r) => r.literal).length}`);
  console.log(`default is an expression               ${stored.length}`);
  console.log(`RAW **and** expression default         ${rawStored.length}`);
  show(rawStored, "the candidate sinks");
}
