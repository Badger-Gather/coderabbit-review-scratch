/* mutate-plain.mjs — break plain(), one half at a time, and require the check to notice.
 * ==========================================================================================
 * plain() is written FOUR TIMES: once on the server and three times inside the Mock. The
 * failure this guards against is not "somebody deletes the fix" but "somebody fixes one copy
 * and not the others", so half of these mutations break exactly one half and the check must
 * still redden — that is what gates/parity.mjs cannot do, because a rule that differs between
 * the two sides is invisible to a comparison of action names, shapes and tiers.
 *
 * Each row is a single edit, applied to a throwaway copy of the real file, run through
 * ops/p18_templatetext.mjs, and reverted.
 *
 *   node docs/audit/2026-08-28/cleanup/mutate-plain.mjs
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const APP = "repo/assets/js/app.js";
const SAN = "netlify/lib/sanitize.mjs";
const CHECK = "ops/p18_templatetext.mjs";
const originals = { [APP]: fs.readFileSync(APP, "utf8"), [SAN]: fs.readFileSync(SAN, "utf8") };

/* [name, file, find, replace] */
const MUTATIONS = [
  ["the server half stops removing the stray bracket (exactly as it shipped)", SAN,
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim().slice(0, max);',
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").trim().slice(0, max);'],

  ["the demo half stops removing the stray bracket (exactly as it shipped)", APP,
   'return plainOnly(raw).trim().slice(0, max);',
   'return String(raw == null ? "" : raw).replace(/<[^>]*>/g, "").trim().slice(0, max);'],

  ["only the server half is fixed — the two drift apart", APP,
   'return plainOnly(raw).trim().slice(0, max);',
   'return String(raw == null ? "" : raw).replace(/<[^>]*>/g, "").replace(/</g, "").trim().slice(0, max);'],

  ["the server half deletes everything it is given", SAN,
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim().slice(0, max);',
   'return "";'],

  ["the demo half deletes everything it is given", APP,
   'return plainOnly(raw).trim().slice(0, max);',
   'return "";'],

  ["the server half stops trimming", SAN,
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim().slice(0, max);',
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").slice(0, max);'],

  ["the server half stops capping at the length it is given", SAN,
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim().slice(0, max);',
   'return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim();'],

  ["the notice section heading goes back to its own copy of the regex", APP,
   'if (out.h != null) out.h = plainOnly(out.h).trim().slice(0, 200);',
   'if (out.h != null) out.h = String(out.h).replace(/<[^>]*>/g, "").trim().slice(0, 200);'],

  ["the areas-import heading goes back to its own copy of the regex", APP,
   'heading: plainOnly(v.heading).trim().slice(0, 60),',
   'heading: String(v.heading == null ? "" : v.heading).replace(/<[^>]*>/g, "").slice(0, 60),'],
];

const rows = [];
try {
  for (const [name, file, find, repl] of MUTATIONS) {
    const src = originals[file];
    const n = src.split(find).length - 1;
    if (n !== 1) { rows.push([name, `NOT APPLIED — the text appears ${n} times in ${file}`, null]); continue; }
    fs.writeFileSync(file, src.replace(find, repl));
    let out = "";
    try { out = execFileSync("node", [CHECK], { encoding: "utf8" }); }
    catch (e) { out = String((e.stdout || "") + (e.stderr || "")); }
    fs.writeFileSync(file, src);
    const m = /(\d+) passed, (\d+) failed/.exec(out);
    rows.push([name, m ? Number(m[2]) : -1, [...out.matchAll(/^ FAIL {2}(.+)$/gm)].map((x) => x[1].trim())]);
  }
} finally {
  for (const f of Object.keys(originals)) fs.writeFileSync(f, originals[f]);
}
const back = Object.keys(originals).every((f) => fs.readFileSync(f, "utf8") === originals[f]);

console.log(`# mutation test — ops/p18_templatetext.mjs against ${MUTATIONS.length} broken versions of plain()\n`);
for (const [name, failed, names] of rows) {
  if (names === null) { console.log(`  ??  ${name}\n      ${failed}`); continue; }
  console.log(`  ${failed > 0 ? "RED " : "GREEN"}  ${String(failed).padStart(3)} assertions fail — ${name}`);
  const seen = new Set();
  for (const n of names) {
    const family = n.replace(/ — .*$/, "");
    if (seen.has(family)) continue;
    seen.add(family);
    console.log(`          ${family}`);
  }
}
console.log(`\nboth files restored byte-for-byte: ${back ? "yes" : "NO — RESTORE THEM BY HAND"}`);
const green = rows.filter(([, f]) => f === 0);
console.log(green.length ? `\n${green.length} mutation(s) went UNCAUGHT — the check has a hole:\n  ` + green.map(([n]) => n).join("\n  ")
                         : "\nevery mutation reddens the check, each under its own name.");
