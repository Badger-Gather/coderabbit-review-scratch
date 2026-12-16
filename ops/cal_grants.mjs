/* Calibration for ops/p9_grants.mjs — five deliberate breaks, each the shape a real regression
 * would take. A permission feature whose tests have never gone red is a permission feature
 * nobody has checked.
 *
 * ONE FRESH SERVER PER BREAK. `ops/dev.mjs` imports the actions and the grant registry at
 * startup, so a break written to disk after the server is up never reaches the running process —
 * the suite goes on testing unbroken code and the calibration reports a clean miss. That trap
 * was measured on this project earlier the same day (see ops/cal_traintile.mjs's header) and it
 * cost a wrong conclusion about two guards masking each other.
 *
 *   node ops/cal_grants.mjs
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { backup as calBackup, drop as calDrop, repair as calRepair } from "../gates/_calbak.mjs";
import { execFileSync, spawn } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PORT = Number(process.env.PORT || 8907);
const LOCAL_KEY = "local-build-key";
const LOCAL_PW = "local-demo-1";

const API = path.join(ROOT, "netlify/functions/api.mjs");
const GRANTS = path.join(ROOT, "netlify/lib/grants.mjs");
const PEOPLE = path.join(ROOT, "netlify/actions/people.mjs");
const APP = path.join(ROOT, "repo/assets/js/app.js");

const BREAKS = [
  /* THE ONE THAT MATTERS MOST. If a grant can name a super action, "one specific thing" becomes
     a route to everything one grant at a time — and it would be invisible, because the grant
     would still look narrow in the admin screen. */
  { name: "B1 · the load-time refusal stops refusing super actions",
    file: GRANTS,
    apply: (s) => s.replace(
      'if (route.tier === "super") problems.push(`grant "${g.id}" names the super-only action "${a}" — nothing reaches super`);',
      '/* removed */'),
    expect: /REFUSES TO LOAD/i },

  /* A grant that narrows instead of widening. The router would refuse a director something
     their ROLE already allowed — the failure direction the design exists to rule out. */
  { name: "B2 · a grant narrows instead of widening",
    file: API,
    apply: (s) => s.replace(
      `    if (route.tier !== "user" && !session.a) {
      if (!(await mayByGrant())) return json({ ok: false, error: MSG.directors });
    }`,
      `    if (route.tier !== "user" && !(await mayByGrant())) return json({ ok: false, error: MSG.directors });`),
    expect: /director with NO grants still has everything/i },

  /* The grant stops being checked at all — the feature silently does nothing. */
  { name: "B3 · the router stops consulting grants",
    file: API,
    apply: (s) => s.replace('      return granted.has(String(body.action));', '      return false;'),
    expect: /granted action now works/i },

  /* A grant unlocks more than it names. The shape this takes in real life is a widened lookup —
     "everything in the same family" — which is why grants name their actions explicitly. */
  { name: "B4 · a grant unlocks more than it names",
    file: GRANTS,
    apply: (s) => s.replace(
      "    if (g) for (const a of g.actions) out.add(a);",
      "      if (g) for (const x of GRANTS) for (const a of x.actions) out.add(a);"),
    expect: /buys ONLY what it names/i },

  /* Anyone can hand out permission. */
  /* CORRECTED after the first calibration run. The break used to expect the "a member CANNOT
     grant themselves" line to fail — but dropping the tier from super to ADMIN leaves a member
     refused either way, so the suite stayed green and the calibration reported a miss. The gate
     was right and the SUITE had a hole: it never asserted that a DIRECTOR cannot hand out
     permissions, which is the whole point of keeping this action super-only. The assertion was
     added to p9_grants.mjs rather than the break being softened. */
  { name: "B5 · setting grants stops being super-only",
    file: PEOPLE,
    apply: (s) => s.replace(`  adminSetGrants: {
    tier: "super",`, `  adminSetGrants: {
    tier: "admin",`),
    expect: /director cannot hand out/i },

  /* The two copies of the catalogue drift. Nobody would see it: the demo would offer a
     permission the server does not honour, or honour one the demo never offers. */
  { name: "B6 · the browser's copy of the catalogue drifts from the server's",
    file: APP,
    apply: (s) => s.replace('{ id: "links", label: "Keep the links list",', '{ id: "links", label: "Keep the link list",'),
    expect: /identical to the backend's/i },
];


/* TEST-003, 3 September 2026 — THE MARKER, AND THE WAY BACK FROM A RUN THAT WAS KILLED.
   The pristine copy is written beside each file as <file>.calbak before the break and dropped
   after the restore, so a run killed part-way — SIGKILL is what ops/audit.mjs sends at its
   timeout, and no handler catches it — leaves a copy the next runner can find. See
   gates/_calbak.mjs for the incident this closes. --repair is what puts them back. */
const MARKED = [API, GRANTS, PEOPLE, APP];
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
    if (child.exitCode !== null) return { dead: true, log };
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!/the site is at/.test(log)) { child.kill(); return { dead: true, log }; }
  try { return { out: await fn() }; } finally { child.kill(); }
}

const runSuite = () => {
  try {
    return execFileSync("node", [path.join(HERE, "p9_grants.mjs")], {
      encoding: "utf8",
      env: { ...process.env, SITE: `http://127.0.0.1:${PORT}`, BOOTSTRAP_SECRET: LOCAL_KEY, DEMO_PASSWORD: LOCAL_PW },
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
};

console.log(`\nCalibrating p9_grants — ${BREAKS.length} deliberate breaks\n${"=".repeat(62)}`);
const base = await withServer(async () => runSuite());
const bm = /(\d+) passed, (\d+) failed/.exec(base.out || "");
console.log(`  baseline: ${bm ? bm[0] : "unreadable"}`);
if (!bm || Number(bm[2]) !== 0) console.log("  NOT GREEN to begin with — calibrating against a red baseline proves nothing");

let caught = 0;
for (const b of BREAKS) {
  save(b.file);
  const broken = b.apply(originals.get(b.file));
  if (broken === originals.get(b.file)) { calDrop(b.file); console.log(` SKIP  ${b.name} — the code it breaks is not there any more`); continue; }
  fs.writeFileSync(b.file, broken);

  const r = await withServer(async () => runSuite());
  restoreAll();

  /* A break that stops the BACKEND FROM STARTING is a pass, not an error: that is exactly what
     assertGrants is for, and the calibration has to be able to tell the two apart. */
  if (r.dead) {
    caught++;
    console.log(`  ok   ${b.name}`);
    console.log("         the backend refused to start — which is the designed answer");
    continue;
  }
  const out = r.out || "";
  const failLines = out.split("\n").filter((l) => /^ FAIL/.test(l));
  const named = b.expect.test(failLines.join("\n"));
  const ok = failLines.length > 0 && named;
  if (ok) caught++;
  console.log(`${ok ? "  ok  " : " MISS "} ${b.name}`);
  console.log(`         ${failLines.length} failed${named ? ", and the failure names the real cause" : ", but NO failing line names the cause"}`);
  if (!named) console.log("         got: " + (failLines.map((l) => l.trim()).join(" | ").slice(0, 280) || "(nothing — it stayed green)"));
}
restoreAll();

const clean = [...originals.keys()].every((f) => fs.readFileSync(f, "utf8") === originals.get(f));
console.log(`\n${caught}/${BREAKS.length} deliberate breaks caught` +
  `${clean ? "" : "  ·  WARNING: a file was NOT restored"}`);
