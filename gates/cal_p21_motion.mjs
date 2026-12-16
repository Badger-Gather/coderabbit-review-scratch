/* CALIBRATION — break ops/p21_motion.mjs's adoption assertion on purpose, three ways.
   =============================================================================
   Written 16 September 2026 with GATES-6B, in the same edit as the assertion it proves.

   WHAT IT IS FOR. `p21_motion` carried, until today, "Stage 2 changes no behaviour — nothing
   calls BSI.motion yet". Stage 3 shipped that call deliberately on 12 September 2026 and the
   check has been red on every audit pass since: Observation 325, a check arguing with a ruling,
   and twenty-three genuine assertions riding behind a red a reader has learned to expect. The
   replacement is a BICONDITIONAL — `ui/components.js` calls it, and nothing else does — which
   is what docs/DECISIONS.md rules: "the quick-slider half of Stage 3 is STRUCK; the edit pop-up
   half is built ... the edit pop-up as their only adoption site".

   THREE BREAKS, AND THE THIRD IS WHY THE OTHER TWO CAN BE BELIEVED.

     1  the adoption site stops calling it      → Stage 3's gesture is gone and every OTHER
                                                  case in p21_motion still passes, because they
                                                  test the module rather than its use
     2  a second file adopts it                 → the struck half creeping back, or an adoption
                                                  nobody ruled on
     3  the call is commented out, prose kept   → the first version of this assertion was
                                                  SATISFIED BY THE COMMENT above the call
                                                  ("Motion comes from BSI.motion, which Stage 2
                                                  wrote and nothing has called until now"), so
                                                  break 1 passed with the call deleted. A check
                                                  a comment can satisfy is a check that cannot
                                                  see the code, and this is the case that says
                                                  so on every future run.

   EVERY PATCH WRITES A .calbak FIRST (gates/_calbak.mjs), so a kill cannot leave a tracked file
   carrying a deliberate break.

   THE STDOUT IS THE RESULT.
*/
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT)
  : path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const CHECK = path.join(ROOT, "ops", "p21_motion.mjs");
const COMPONENTS = "repo/assets/js/ui/components.js";
const EDITOR = "repo/assets/js/editor.js";
/* A SHIPPED FILE THAT WAS NOT ON THE OLD HAND LIST. See the fourth break below. */
const ICONS = "repo/assets/js/icons.js";
const CALL = "function motion() { return (root.BSI && root.BSI.motion) || null; }";
const LINE = / FAIL  Stage 3 adopted the spring/;

const findings = [];
let pass = 0;

const run = () => {
  try { return execFileSync("node", [CHECK], { cwd: ROOT, encoding: "utf8", env: { ...process.env, BSI_ROOT: ROOT } }); }
  catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
};

const BREAKS = [
  { name: "the adoption site stops calling it",
    file: COMPONENTS, from: CALL, to: "function motion() { return null; }",
    expect: /does not call BSI\.motion/ },
  { name: "a second file adopts it",
    file: EDITOR, from: null, append: "\n/* calibration */ var __calMotion = window.BSI && BSI.motion;\n",
    expect: /also called from: editor\.js/ },
  { name: "the call is commented out and only the prose about it is left",
    file: COMPONENTS, from: CALL,
    to: "function motion() { /* return (root.BSI && root.BSI.motion) || null; */ return null; }",
    expect: /does not call BSI\.motion/ },
  /* THE SECOND ADOPTION SITE IS IN A FILE NOBODY LISTED, and that is the point of this case.
     Until 16 September 2026 the check read eight hand-written names and repo/assets/js holds
     fourteen, so "and nowhere else" was measured over a list rather than over the shipped
     files: an adoption in icons.js, config.js or key-aliases.js — or in any file added after
     the list was written — left the line reading `ok … and nowhere else`. Measured before the
     repair: icons.js, 24 passed 0 failed; a brand-new pages/zprobe.js, 24 passed 0 failed;
     editor.js, which WAS on the list, 23 passed 1 failed. The case above proves the assertion
     fires on a second adoption; this one proves it is looking at the tree. */
  { name: "a second file that was never on the hand list adopts it",
    file: ICONS, from: null, append: "\n/* calibration */ var __calMotionIcons = window.BSI && BSI.motion;\n",
    expect: /also called from: icons\.js/ },
];

if (process.argv.includes("--repair")) {
  let n = 0;
  for (const rel of [COMPONENTS, EDITOR, ICONS]) {
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs + ".calbak")) {
      fs.writeFileSync(abs, fs.readFileSync(abs + ".calbak", "utf8"));
      fs.unlinkSync(abs + ".calbak"); n++;
    }
  }
  console.log("repaired " + n + " file(s)");
  process.exit(0);
}

/* THE CLEAN RUN FIRST. A calibration that never saw the check pass cannot tell a break it
   caused from a break that was already there. */
const clean = run();
if (/0 failed/.test(clean)) { pass++; console.log("  ok   p21_motion is clean before anything is broken"); }
else { findings.push("p21_motion already fails before this calibration broke anything — every result below is unreadable"); console.log(" FAIL  p21_motion is clean before anything is broken"); }

for (const b of BREAKS) {
  const abs = path.join(ROOT, b.file);
  const bak = abs + ".calbak";
  const src = fs.readFileSync(abs, "utf8");
  if (b.from && !src.includes(b.from)) {
    findings.push(`${b.name}: the anchor this calibration patches is no longer in ${b.file} — it broke nothing and proved nothing`);
    console.log(` FAIL  ${b.name} — anchor missing, NOTHING WAS BROKEN`);
    continue;
  }
  fs.writeFileSync(bak, src);
  try {
    fs.writeFileSync(abs, b.from ? src.replace(b.from, b.to) : src + b.append);
    const out = run();
    const noticed = LINE.test(out) && b.expect.test(out);
    if (noticed) { pass++; console.log(`  ok   ${b.name} — p21_motion noticed`); }
    else { findings.push(`${b.name}: p21_motion did NOT notice`); console.log(` FAIL  ${b.name} — p21_motion did not notice`); }
  } finally {
    fs.writeFileSync(abs, fs.readFileSync(bak, "utf8"));
    fs.unlinkSync(bak);
  }
}

/* AND IT IS CLEAN AGAIN — proof every break was actually put back. */
if (/0 failed/.test(run())) { pass++; console.log("  ok   every break was restored"); }
else { findings.push("a deliberate break was left on disk"); console.log(" FAIL  every break was restored"); }

console.log("");
console.log(findings.length ? `${findings.length} findings, ${pass} ok` : `no findings — ${pass} calibrations passed`);
console.log(findings.length
  ? "cal_p21_motion: p21_motion does not notice a defect it exists to catch."
  : `cal_p21_motion: p21_motion noticed all ${BREAKS.length} deliberate breaks and the tree was restored.`);
