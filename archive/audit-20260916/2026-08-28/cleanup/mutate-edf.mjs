/* mutate-edf.mjs — break the fix, one edit at a time, and require the check to notice.
 * ==========================================================================================
 * A check that passes on the fixed tree proves nothing on its own: it has to FAIL on every
 * plausible way the fix could be wrong, and fail UNDER ITS OWN NAME so a red line says which
 * thing broke. Each row below is a single edit to the shipped source, applied to a throwaway
 * copy of app.js, run through ops/p18_templatetext.mjs, and reverted.
 *
 *   node docs/audit/2026-08-28/cleanup/mutate-edf.mjs
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const APP = "repo/assets/js/app.js";
const CHECK = "ops/p18_templatetext.mjs";
const original = fs.readFileSync(APP, "utf8");

/* Each mutation is [name, find, replace]. `find` must appear exactly once, and that is
   asserted — a mutation that silently applied to nothing would report a check as sound. */
const MUTATIONS = [
  ["the override branch stops removing the stray bracket (exactly as it shipped)",
   'var s = (v != null) ? plainOnly(v).trim() : tpl;',
   'var s = (v != null) ? String(v).replace(/<[^>]*>/g, "").trim() : tpl;'],

  ["the injected variables stop being cleaned (exactly as they shipped)",
   'return markup ? String(vars[name]) : plainOnly(vars[name]);',
   'return String(vars[name]);'],

  ["the variables are cleaned but the override branch is not",
   'var s = (v != null) ? plainOnly(v).trim() : tpl;',
   'var s = (v != null) ? String(v) : tpl;'],

  ["the opt-out is applied to the override branch too",
   'var s = (v != null) ? plainOnly(v).trim() : tpl;',
   'var s = (v != null) ? (markup ? String(v).trim() : plainOnly(v).trim()) : tpl;'],

  ["the helper deletes everything it is given",
   'return markup ? String(vars[name]) : plainOnly(vars[name]);',
   'return "";'],

  ["the helper stops substituting at all",
   'if (!vars || vars[name] == null) return m;',
   'return m; /* eslint-disable-line */ if (!vars || vars[name] == null) return m;'],

  ["an unsupplied placeholder is blanked instead of left visible",
   'if (!vars || vars[name] == null) return m;',
   'if (!vars || vars[name] == null) return "";'],

  ["the opt-out stops working, so a call site that needs markup loses it",
   'return markup ? String(vars[name]) : plainOnly(vars[name]);',
   'return plainOnly(vars[name]);'],

  ["renderNotFound stops naming the address at all",
   '{ page: esc(String(page || "")) }',
   '{ page: "" }'],

  ["renderNotFound stops escaping the address (exactly as it shipped)",
   '{ page: esc(String(page || "")) }',
   '{ page: String(page || "") }'],

  /* The one that tells escaping and stripping apart. Removing the brackets is ALSO inert, and
     a check that only asked "did a tag survive" would call this a pass — it is what the fix
     deliberately did not do, because the address stops being the address. */
  ["renderNotFound removes the brackets instead of escaping them",
   '{ page: esc(String(page || "")) }',
   '{ page: String(page || "").replace(/[<>]/g, "") }'],
];

let rows = [];
try {
  for (const [name, find, repl] of MUTATIONS) {
    const n = original.split(find).length - 1;
    if (n !== 1) { rows.push([name, `NOT APPLIED — the text appears ${n} times`, null]); continue; }
    fs.writeFileSync(APP, original.replace(find, repl));
    let out = "";
    try { out = execFileSync("node", [CHECK], { encoding: "utf8" }); }
    catch (e) { out = String((e.stdout || "") + (e.stderr || "")); }
    const m = /(\d+) passed, (\d+) failed/.exec(out);
    const failed = m ? Number(m[2]) : -1;
    const names = [...out.matchAll(/^ FAIL {2}(.+)$/gm)].map((x) => x[1].trim());
    rows.push([name, failed, names]);
  }
} finally {
  fs.writeFileSync(APP, original);
}
const back = fs.readFileSync(APP, "utf8") === original;

console.log("# mutation test — ops/p18_templatetext.mjs against nine broken versions of the fix\n");
for (const [name, failed, names] of rows) {
  if (names === null) { console.log(`  ??  ${name}\n      ${failed}`); continue; }
  console.log(`  ${failed > 0 ? "RED " : "GREEN"}  ${String(failed).padStart(3)} assertions fail — ${name}`);
  const seen = new Set();
  for (const n of names) {
    /* Name the DISTINCT assertions, not all fifty repetitions of the same one over the corpus:
       a mutation report where twenty identical lines go red says nothing about what it caught. */
    const family = n.replace(/ — .*$/, "");
    if (seen.has(family)) continue;
    seen.add(family);
    console.log(`          ${family}`);
  }
}
console.log(`\napp.js restored byte-for-byte: ${back ? "yes" : "NO — RESTORE IT BY HAND"}`);
const green = rows.filter(([, f]) => f === 0);
console.log(green.length ? `\n${green.length} mutation(s) went UNCAUGHT — the check has a hole:\n  ` + green.map(([n]) => n).join("\n  ")
                         : "\nevery mutation reddens the check, each under its own name.");
