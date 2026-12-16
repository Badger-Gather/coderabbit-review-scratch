/* Calibration for ops/p8_traintile.mjs — does it actually fail when the fix is removed?
 *
 * BREAK EACH GUARD SEPARATELY, not each defect. The A607 fix is in TWO places and either one
 * alone is very nearly sufficient, so a single combined break would prove almost nothing about
 * which one is present. Measured on this project once before: the reversed-typing defect was
 * closed in two places and removing either alone left the gate at a clean 69/69.
 *
 *   G1  allDefs()   — the director's requirement list, and the completeRequirement guard.
 *   G2  resolveFor() — the row a MEMBER sees, which is the screenshot Nicholas sent.
 *   G3  the derived file itself — if build_public stops regenerating it, everything goes stale
 *       together and quietly.
 *
 * Each break must fail, and must fail under a name that points at the real cause. A check that
 * goes red for a reason it does not name sends the next person to the wrong place.
 *
 *   node ops/cal_traintile.mjs
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { backup as calBackup, drop as calDrop, repair as calRepair } from "../gates/_calbak.mjs";
import { execFileSync, spawn } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PORT = Number(process.env.PORT || 8901);
const LOCAL_KEY = "local-build-key";
const LOCAL_PW = "local-demo-1";

const TRAINING = path.join(ROOT, "netlify/actions/training.mjs");
const DERIVED = path.join(ROOT, "netlify/lib/builtin-training.mjs");

const BREAKS = [
  {
    name: "G1 · allDefs stops filling in a built-in's module",
    file: TRAINING,
    from: `    const b = builtInDef(id) || {};
    defs.push({ id, title: v.title || b.title || "", note: v.note || b.note || "",
                module: b.module || "", url: b.url || "", custom: false, builtIn: true });`,
    to: `    defs.push({ id, title: v.title || "", note: v.note || "", custom: false, builtIn: true });`,
    expect: /requirements carries the module|refused by the server/i,
  },
  {
    name: "G2 · resolveFor goes back to synthesising the definition",
    file: TRAINING,
    from: `    if (!consider.has(id)) {
      const b = builtInDef(id);
      consider.set(id, {
        def: b || { id, title: entry.title || "", note: entry.note || "" },
        entry, custom: false,
      });
    }`,
    to: `    if (!consider.has(id)) consider.set(id, { def: { id, title: entry.title || "", note: entry.note || "" }, entry, custom: false });`,
    expect: /which module finishes/i,
  },
  /* G3 breaks the SOURCE, not the derived copy. Breaking the derived copy directly proves
     nothing: ops/dev.mjs runs build_public.mjs on startup, which regenerates it — so the break
     was silently undone before the suite ran and the calibration reported a clean 0 failed.
     That self-healing is the behaviour we want in the rig and exactly the wrong thing to point
     a calibration at. The real risk is the COMMITTED copy drifting from the JSON beside it, so
     the break is made where the drift would start. */
  {
    name: "G3 · the site's training JSON changes and the derived copy is not regenerated",
    file: path.join(ROOT, "repo/modules/training.json"),
    mutate: (s) => s.replace(/"module": "compliance"/, '"module": "compliance-renamed"'),
    expect: /derived from the site's own JSON/i,
    noRebuild: true,
  },
];


/* TEST-003, 3 September 2026 — THE MARKER, AND THE WAY BACK FROM A RUN THAT WAS KILLED.
   The pristine copy is written beside each file as <file>.calbak before the break and dropped
   after the restore, so a run killed part-way — SIGKILL is what ops/audit.mjs sends at its
   timeout, and no handler catches it — leaves a copy the next runner can find. See
   gates/_calbak.mjs for the incident this closes. --repair is what puts them back. */
const MARKED = [TRAINING, DERIVED, path.join(ROOT, "repo/modules/training.json")];
if (process.argv.includes("--repair")) {
  const done = calRepair(MARKED);
  console.log("repaired " + done.length + " file(s)" + (done.length ? ": " + done.join(", ") : ""));
  process.exit(0);
}

const originals = new Map();
/* The marker is taken on EVERY break, not only the first one that touches a file: the
   previous iteration dropped it when it restored, and a second break with no marker is a
   second break a kill could leave behind. calBackup() refuses if one is already there. */
const save = (f) => { if (!originals.has(f)) originals.set(f, fs.readFileSync(f, "utf8")); calBackup(f); };
const restoreAll = () => { for (const [f, s] of originals) { fs.writeFileSync(f, s); calDrop(f); } };

async function withServer(fn) {
  const child = spawn("node", [path.join(HERE, "dev.mjs"), "--seed"], {
    env: { ...process.env, PORT: String(PORT), BOOTSTRAP_SECRET: LOCAL_KEY },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => { log += d; });
  child.stderr.on("data", (d) => { log += d; });
  const t0 = Date.now();
  while (!/the site is at/.test(log) && Date.now() - t0 < 30000) {
    if (child.exitCode !== null) throw new Error("the local rig stopped: " + log.slice(-400));
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!/the site is at/.test(log)) { child.kill(); throw new Error("the local rig did not start: " + log.slice(-400)); }
  try { return await fn(); } finally { child.kill(); }
}

const runSuite = () => {
  try {
    return execFileSync("node", [path.join(HERE, "p8_traintile.mjs")], {
      encoding: "utf8",
      env: { ...process.env, SITE: `http://127.0.0.1:${PORT}`, BOOTSTRAP_SECRET: LOCAL_KEY, DEMO_PASSWORD: LOCAL_PW },
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
};

console.log(`\nCalibrating p8_traintile — ${BREAKS.length} deliberate breaks\n${"=".repeat(62)}`);

/* ONE FRESH SERVER PER BREAK, and this line is the whole reason this file has a header.
   The first version of this calibration started the server once and then edited the source
   between runs. `ops/dev.mjs` imports training.mjs at startup, so every break landed on disk
   and none of them reached the running process — the suite went on testing the UNBROKEN code,
   the only failures were leftover rows from the previous run's database, and the calibration
   reported 1/3 caught. It looked like two guards were mutually masking. They are not; the
   breaks simply never happened. A calibration that does not actually apply its break is the
   same failure mode as a gate that does not actually run: it reads exactly like a clean pass. */
let caught = 0;
const baseline = await withServer(async () => runSuite());
const bm = /(\d+) passed, (\d+) failed/.exec(baseline);
console.log(`  baseline: ${bm ? bm[0] : "unreadable"}`);
if (!bm || Number(bm[2]) !== 0) {
  console.log("  the suite is not green to begin with — calibrating against a red baseline proves nothing");
}

for (const b of BREAKS) {
  save(b.file);
  const src = originals.get(b.file);
  let broken;
  if (b.mutate) broken = b.mutate(src);
  else {
    if (!src.includes(b.from)) { calDrop(b.file); console.log(` SKIP  ${b.name} — the code it breaks is not there any more`); continue; }
    broken = src.replace(b.from, b.to);
  }
  if (broken === src) { calDrop(b.file); console.log(` SKIP  ${b.name} — the break changed nothing`); continue; }
  fs.writeFileSync(b.file, broken);

  /* A break in the site's JSON is a break in build_public's INPUT, so running the rig would
     regenerate the derived file from the broken source and heal the very drift under test.
     That break is asserted without a server; the assertion it targets needs none. */
  const out = b.noRebuild ? runSuite() : await withServer(async () => runSuite());
  restoreAll();
  if (b.noRebuild) execFileSync("node", [path.join(HERE, "build_public.mjs")], { stdio: "ignore" });

  /* Counted off the FAIL lines, not off the tally. A break that stops the suite before its
     summary prints has no tally at all — G3 is exactly that, because its assertion runs before
     the first network call and there is deliberately no server behind it. Reading the tally
     alone scored a correctly-caught break as a miss. Whether the suite FINISHED is reported
     separately rather than folded into the verdict, because "it crashed" and "it failed" are
     different facts and only one of them is the thing being calibrated. */
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  const failLines = out.split("\n").filter((l) => /^ FAIL/.test(l));
  const failed = m ? Number(m[2]) : failLines.length;
  const named = b.expect.test(failLines.join("\n"));
  const ok = failed > 0 && named;
  if (ok) caught++;
  console.log(`${ok ? "  ok  " : " MISS "} ${b.name}`);
  console.log(`         ${failed} failed${m ? "" : " (the suite stopped early — no summary line)"}` +
    `${named ? ", and the failure names the real cause" : ", but NO failing line names the cause"}`);
  const failLinesJoined = failLines.join("\n");
  if (!named) {
    console.log("         failing lines: " + (failLinesJoined.split("\n").map((l) => l.trim()).join(" | ").slice(0, 300) || "(none)"));
  }
}
restoreAll();

console.log(`\n${caught}/${BREAKS.length} deliberate breaks caught, each under its own name`);
