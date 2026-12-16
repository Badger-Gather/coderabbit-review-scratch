/* One fresh rig, one script, one teardown — the same shape as ops/check.mjs's withFreshServer.
 *
 * This lives in the untracked report folder, not in ops/, because it is scaffolding for the
 * Wave-0 session and not a check the project keeps. It exists because every reproduce → fix →
 * mutate → restore cycle needs the function re-imported, and dev.mjs imports api.mjs once at
 * start, so a source edit is invisible until the rig is restarted.
 *
 *   node docs/audit/2026-08-28/wave0/rig.mjs ops/suite_safety.mjs
 *
 * It prints the script's output, then any line the rig itself logged that names a failure —
 * which is where a ReferenceError the router swallowed at HTTP 200 actually shows up.
 */

import { spawn, execFileSync } from "node:child_process";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");
const PORT = String(process.env.PORT || 8888);
const target = process.argv[2];
if (!target) { console.log("usage: node rig.mjs <script.mjs> [args…]"); process.exit(1); }
const extra = process.argv.slice(3);

const child = spawn("node", [path.join(ROOT, "ops", "dev.mjs"), "--seed"], {
  cwd: ROOT,
  env: { ...process.env, PORT, BOOTSTRAP_SECRET: "local-build-key" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (d) => { log += d; });
child.stderr.on("data", (d) => { log += d; });

const deadline = Date.now() + 90000;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 300));
  if (/the site is at/.test(log)) break;
  if (child.exitCode !== null) { console.log("the rig stopped:\n" + log.slice(-1200)); process.exit(1); }
}
if (!/the site is at/.test(log)) { child.kill(); console.log("the rig did not start:\n" + log.slice(-1200)); process.exit(1); }

const mark = log.length;
try {
  const out = execFileSync("node", [path.join(ROOT, target), ...extra], {
    cwd: ROOT, encoding: "utf8",
    env: { ...process.env, SITE: `http://127.0.0.1:${PORT}`,
           BOOTSTRAP_SECRET: "local-build-key", DEMO_PASSWORD: "local-demo-1" },
    stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
  console.log(out);
} catch (e) {
  console.log(String((e.stdout || "") + (e.stderr || "")));
}

/* What the server said while that ran. The router catches a thrown handler and answers
   "Something went wrong. Try again." at HTTP 200, so the only place the real cause is written
   down is here. */
const said = log.slice(mark).split("\n").filter((l) => /action failed|Error|error:/i.test(l));
if (said.length) {
  console.log("--- what the rig logged ---");
  console.log([...new Set(said)].join("\n"));
}
child.kill();
await new Promise((r) => setTimeout(r, 200));
