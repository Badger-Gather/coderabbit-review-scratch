/* CALIBRATION — break ops/p22_levelparity.mjs on purpose, four ways, and require it to notice.
   =============================================================================
   Written 12 September 2026, the hour p22 was written, and it is the reason two regressions in
   that hour's own work were caught rather than shipped.

   FOUR BREAKS, AND THE FOURTH IS THE ONE THAT MATTERS. Observation 291's principle: calibrate
   a pattern-matching check on the shape it is WEAKEST on. p22 does not import the functions it
   tests — neither half exports them and neither can import the other — so it SLICES them out of
   their own files with a regex. A slice that stops matching is how a check silently measures
   nothing, so break 4 renames the block and requires p22 to say so rather than pass on an
   empty set.

     1  the server stops reading memberType         → the Volunteer SPILL Coordinator rows fail
     2  the directory's TYPE_BAND is emptied        → the title promotes a Volunteer to Staff
     3  the Advisor checkbox is removed             → a bucket nothing can be assigned to
     4  the client's LEVEL_WORDS block is renamed   → the slice fails, loudly

   EVERY PATCH WRITES A .calbak FIRST (gates/_calbak.mjs) so a kill at the timeout cannot leave
   a tracked file carrying a deliberate break — the failure docs/CHECKS.md records from
   3 September 2026, when four calibrations died and left four broken source files on disk.

   THE STDOUT IS THE RESULT.
*/
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT)
  : path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const CHECK = path.join(ROOT, "ops", "p22_levelparity.mjs");
const findings = [];
let pass = 0;

const run = () => {
  try { return execFileSync("node", [CHECK], { cwd: ROOT, encoding: "utf8", env: { ...process.env, BSI_ROOT: ROOT } }); }
  catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
};

const BREAKS = [
  { name: "the server stops reading Member type",
    file: "netlify/actions/training.mjs",
    from: '  const t = bucketFor(prof.memberType);',
    to:   '  const t = "";',
    expect: /HIS CASE/ },
  { name: "the directory's Member-type bands are emptied",
    file: "repo/assets/js/app.js",
    from: '  var TYPE_BAND = { Volunteer: [61, 80], Advisor: [81, 100] };',
    to:   '  var TYPE_BAND = {};',
    expect: /does NOT print his Volunteer SPILL Coordinator under Staff/ },
  { name: "the Advisor checkbox is removed",
    file: "repo/assets/js/app.js",
    /* REPOINTED 12 September 2026, not retired. levels() spelled this row
       edt("app:levelOf:advisor", ...) until the four level words were given literal keys and
       build_public.mjs refused a key that straddles the ADMIN-TEXT boundary; the checkbox now
       carries its own app:top:advisor-2, like its three siblings. The anchor followed the
       string. This case reported "anchor missing, NOTHING WAS BROKEN" rather than passing,
       which is the only reason the rename was caught — and cal_levelparity is not in
       ops/check.mjs, so a green suite would not have said a word. */
    from: ', edt("app:top:advisor-2", "Advisor")]; }',
    to:   ']; }',
    expect: /has a checkbox that can reach it/ },
  { name: "the client's LEVEL_WORDS block is renamed, so the slice stops matching",
    file: "repo/assets/js/app.js",
    from: '  var LEVEL_WORDS = [',
    to:   '  var LEVEL_WORDS_RENAMED = [',
    expect: /LEVEL_WORDS\/levelOf block was found/ },
];

/* THE CLEAN RUN FIRST. A calibration that never saw the check pass cannot tell a break it
   caused from a break that was already there. */
const clean = run();
if (/no findings/.test(clean)) { pass++; console.log("  ok   p22 is clean before anything is broken"); }
else { findings.push("p22 already reports findings before this calibration broke anything — every result below is unreadable"); console.log(" FAIL  p22 is clean before anything is broken"); }

for (const b of BREAKS) {
  const abs = path.join(ROOT, b.file);
  const bak = abs + ".calbak";
  const src = fs.readFileSync(abs, "utf8");
  if (!src.includes(b.from)) {
    findings.push(`${b.name}: the anchor this calibration patches is no longer in ${b.file} — it broke nothing and proved nothing`);
    console.log(` FAIL  ${b.name} — anchor missing, NOTHING WAS BROKEN`);
    continue;
  }
  fs.writeFileSync(bak, src);
  try {
    fs.writeFileSync(abs, src.replace(b.from, b.to));
    const out = run();
    const noticed = b.expect.test(out) && / FAIL /.test(out);
    if (noticed) { pass++; console.log(`  ok   ${b.name} — p22 noticed`); }
    else { findings.push(`${b.name}: p22 did NOT notice`); console.log(` FAIL  ${b.name} — p22 did not notice`); }
  } finally {
    fs.writeFileSync(abs, fs.readFileSync(bak, "utf8"));
    fs.unlinkSync(bak);
  }
}

/* AND IT IS CLEAN AGAIN — proof every break was actually put back. */
if (/no findings/.test(run())) { pass++; console.log("  ok   every break was restored"); }
else { findings.push("a deliberate break was left on disk"); console.log(" FAIL  every break was restored"); }

console.log("");
console.log(findings.length ? `${findings.length} findings, ${pass} ok` : `no findings — ${pass} calibrations passed`);
console.log(findings.length
  ? "cal_levelparity: p22_levelparity does not notice a defect it exists to catch."
  : `cal_levelparity: p22_levelparity noticed all ${BREAKS.length} deliberate breaks and the tree was restored.`);
