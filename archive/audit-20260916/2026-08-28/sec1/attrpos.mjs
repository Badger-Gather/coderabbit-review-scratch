/* SEC1 scratch — is any RAW edt()/edth() call painted INSIDE an attribute value?
   It matters because the fix's neutraliser must remove whatever could escape the sink, and an
   attribute sink can be broken out of with a bare quote, where an element sink cannot.

   HOW. The emitted HTML is rebuilt by keeping only the contents of JS string literals, in source
   order, with a marker where each edt()/edth() call would substitute its value. The tag state at
   each marker is then read off that reconstruction: an unclosed `<` before the marker means the
   value lands among a tag's attributes.

   Usage: node docs/audit/2026-08-28/sec1/attrpos.mjs [root] */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] || ".");
const FILES = [
  "repo/assets/js/app.js",
  "repo/assets/js/editor.js",
  "repo/assets/js/ui/shell.js",
  "repo/assets/js/pages/events.js",
  "repo/assets/js/module-skills.js",
].filter((f) => fs.existsSync(path.join(ROOT, f)));

const MARK = "";
let attr = 0, elem = 0, escd = 0;
const attrRows = [];

for (const rel of FILES) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  /* Rebuild: string-literal contents only, plus a marker per edt()/edth() call. Line comments
     and block comments are skipped so a comment's prose cannot forge a tag. */
  let out = "";
  const marks = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i + 2); if (i < 0) break; i++; continue; }
    if (c === '"' || c === "'" || c === "`") {
      const q = c; i++;
      for (; i < src.length; i++) {
        if (src[i] === "\\") { out += src[i + 1] === "n" ? "\n" : src[i + 1]; i++; continue; }
        if (src[i] === q) break;
        out += src[i];
      }
      continue;
    }
    const m = /^edt?h?\(/.exec(src.slice(i, i + 6));
    if (/[A-Za-z0-9_$]/.test(src[i - 1] || "")) continue;
    if (m && /^(edt|edth)\($/.test(m[0])) {
      const line = src.slice(0, i).split("\n").length;
      const pre = src.slice(Math.max(0, i - 5), i);
      marks.push({ line, at: out.length, escaped: /esc\($/.test(pre), rel });
      out += MARK;
      i += m[0].length - 1;
    }
  }
  for (const mk of marks) {
    const before = out.slice(0, mk.at);
    const lt = before.lastIndexOf("<"), gt = before.lastIndexOf(">");
    const inTag = lt > gt;
    if (mk.escaped) escd++;
    else if (inTag) { attr++; attrRows.push({ ...mk, ctx: before.slice(-70).replace(/\n/g, " ") }); }
    else elem++;
  }
}

console.log(`\nWhere a plain-text value lands\n${"=".repeat(72)}`);
console.log(`escaped by the caller (esc(edt(…)))     ${escd}`);
console.log(`raw, between tags (element content)     ${elem}`);
console.log(`raw, INSIDE a tag (attribute position)  ${attr}`);
for (const r of attrRows) console.log(`  ${r.rel}:${r.line}   …${r.ctx}`);
