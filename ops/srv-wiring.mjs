/* srv-wiring — EVERY `srv:` KEY LIVES IN A fmtSrv-WIRED MODULE (3 December 2026).
 *
 * A server sentence becomes editable only when its module's fmt reads the saved
 * wording (netlify/lib/srvtext.mjs). A module can carry `srv:` keys and a local
 * fmt that ignores them — the sentences then stand in the copy sheet with no
 * editing path behind them, which is exactly what the editability audit of
 * 3 December 2026 found in three modules (formsync, hiring, safetyexit — 38 keys
 * between them) and what this check exists to catch the next time a module is
 * added with its own key-ignoring fmt.
 *
 * THE RULE, read off the parse, never a pattern: a file under netlify/actions or
 * netlify/lib that calls fmt("srv:…", …) must import fmtSrv from srvtext.mjs.
 * Files that hold `srv:` strings as DATA (the generated builtin stores) make no
 * fmt calls and are not wiring targets; srvtext.mjs itself is the reader, not a
 * caller. A file with no `srv:` call sites has nothing to wire and passes.
 *
 * NO SERVER, NO BROWSER. Prints its tally like every source check.
 */

import fs from "node:fs";
import path from "node:path";
import * as acorn from "acorn";
import { REPO } from "./where.mjs";

const results = [];
const ok = (c, s) => { results.push([!!c, s]); console.log(`  ${c ? "ok  " : "FAIL"}  ${s}`); };

const ROOT = path.resolve(REPO, "..");
const dirs = [path.join(ROOT, "netlify", "actions"), path.join(ROOT, "netlify", "lib")];
const files = [];
for (const d of dirs) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.isFile() && e.name.endsWith(".mjs")) files.push(path.join(d, e.name));
  }
}
files.sort();

/* Every fmt("srv:…") call site in a file, by the same parse the copy fold's
   scanner (repo/scripts/scan_app_strings.mjs) makes: a bare fmt call whose
   first argument is a literal string under the srv: prefix. */
function srvCallKeys(src) {
  const ast = acorn.parse(src, { ecmaVersion: "latest", sourceType: "module" });
  const keys = [];
  const walk = (n) => {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "CallExpression" && n.callee && n.callee.type === "Identifier" && n.callee.name === "fmt") {
      const a = n.arguments && n.arguments[0];
      if (a && a.type === "Literal" && typeof a.value === "string" && a.value.startsWith("srv:")) keys.push(a.value);
    }
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") walk(v);
    }
  };
  walk(ast);
  return keys;
}

let totalKeys = 0;
const unwired = [];
for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join("/");
  if (rel === "netlify/lib/srvtext.mjs") continue;      /* the reader itself */
  const src = fs.readFileSync(f, "utf8");
  let keys = [];
  try { keys = srvCallKeys(src); } catch (e) {
    ok(false, `${rel} could not be parsed — its srv: wiring cannot be verified`);
    continue;
  }
  if (!keys.length) continue;
  totalKeys += keys.length;
  const wired = /import\s*\{[^}]*\bfmtSrv\b[^}]*\}\s*from\s*["'][^"']*srvtext\.mjs["']/.test(src);
  if (!wired) unwired.push({ rel, keys });
}

ok(totalKeys > 400, `the scan read ${totalKeys} srv: call sites across netlify/actions and netlify/lib (a short haul would mean the scan, not the wiring, is broken)`);
for (const u of unwired) {
  ok(false, `${u.rel} calls fmt() on ${u.keys.length} srv: key(s) without importing fmtSrv — its sentences stand in the copy sheet with no editing path (e.g. ${u.keys[0]})`);
}
if (!unwired.length) {
  ok(true, `every srv: key lives in a fmtSrv-wired module (${totalKeys} call sites)`);
}

const fail = results.filter(([c]) => !c).length;
console.log(`\n${results.length - fail} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
