/* W01-1, the Mock half: does the demo mint a name the demo's own isSafeKey refuses?
   The slug-minting fragment is lifted out of the Mock's adminAddRequirement and run —
   the method the branch's reviewers used. Scaffolding; untracked. */
import { lift, useRev } from "./mocklift.mjs";

/* `node w01-1-mock.mjs 2333fd1` reads the Mock as it was before the fix. */
useRev(process.argv[2]);
console.log(`the Mock as at: ${process.argv[2] || "the working tree"}`);

const frag = lift("var rid = rt.toLowerCase()", "var ra = p.assign");
const safe = lift('var PROTOTYPE_KEYS = ["__proto__"', "function unsafeKeyMessage");

const mint = new Function("rt", "defs", "progAll",
  safe + "\n" +
  "var s = { progress: progAll };\n" +
  "var allDefs = function () { return defs; };\n" +
  frag + "\n  return rid;");

const isSafe = new Function(safe + "\n return isSafeKey;")();

const defs = [{ id: "spill-training" }, { id: "bystander-skills" }];
let fail = 0;
for (const title of ["Prototype", "Constructor", "__proto__", "Bystander Skills", "Fire Safety"]) {
  const id = mint(title, defs, {});
  const ok = isSafe(id);
  if (!ok) fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} the demo files "${title}" under ${JSON.stringify(id)}`);
}
/* The collision path still works for an ordinary repeat, and a title that collides with a
   completion row still gets -2 — a seed that broke either would pass every case above. */
const repeat = mint("Spill Training", defs, {});
const okRepeat = repeat === "spill-training-2";
if (!okRepeat) fail++;
console.log(`${okRepeat ? "  ok  " : " FAIL "} a repeat of an existing title is still ${JSON.stringify(repeat)}`);
const hist = mint("Retired Thing", defs, { "2025": { "someone@wisc.edu": { "req:retired-thing": 1 } } });
const okHist = hist === "retired-thing-2";
if (!okHist) fail++;
console.log(`${okHist ? "  ok  " : " FAIL "} a slug somebody was recorded against is still ${JSON.stringify(hist)}`);

console.log(`\n${fail} failed\n`);
