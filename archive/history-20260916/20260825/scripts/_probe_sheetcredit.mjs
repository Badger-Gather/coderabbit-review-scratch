/* HOW MUCH OF "in the copy sheet" IS REALLY REACHABLE?
   tools/import_copy_review.py applies a row BY KEY — app.js literals are patched at the
   scanner's byte offsets, module JSON at the row's path. So an UNKEYED element is changed by
   the sheet only if the row that carries its text is the row that DRIVES it. The pass tests
   text equality, which cannot tell those apart. This counts the population where the doubt
   can live. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const rows = JSON.parse(execFileSync("python3", ["-c", `
import json, os, sys
sys.path.insert(0, os.path.join("repo","scripts"))
import export_copy as ec
build, _ = ec.collect("repo")
out=[]
for r in build:
    if isinstance(r, dict) and str(r.get("text","")).strip():
        out.append({"text": str(r["text"]).strip(), "stem": r.get("stem","")})
sys.stdout.write(json.dumps(out))
`], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 }));

const byText = new Map();
for (const r of rows) {
  if (!byText.has(r.text)) byText.set(r.text, new Set());
  byText.get(r.text).add(r.stem);
}
/* Every finding the last full walk credited to the sheet. */
const md = fs.readFileSync("out/EDITABILITY.md", "utf8");
console.log(`sheet rows: ${rows.length}, distinct texts: ${byText.size}`);
let codeOnly = 0, contentBacked = 0, both = 0, missing = 0;
const samples = [];
for (const [text, stems] of byText) {
  const isCode = stems.has("app") || stems.has("index");
  const isContent = [...stems].some((s) => s !== "app" && s !== "index");
  if (isCode && isContent) both++;
  else if (isCode) { codeOnly++; if (samples.length < 8) samples.push(text); }
  else if (isContent) contentBacked++;
  else missing++;
}
console.log(`distinct sheet texts backed by a CONTENT file (module JSON, roster, tokens, server): ${contentBacked}`);
console.log(`distinct sheet texts that exist ONLY as a code literal (stem app/index): ${codeOnly}`);
console.log(`distinct sheet texts in both: ${both}`);
console.log(`\nA code-literal row is patched at ONE set of byte offsets. If the element that`);
console.log(`rendered the finding is a DIFFERENT, unkeyed literal with the same words, the credit`);
console.log(`is wrong. Sample of code-only texts:`);
for (const s of samples) console.log("  ", JSON.stringify(s).slice(0, 80));
