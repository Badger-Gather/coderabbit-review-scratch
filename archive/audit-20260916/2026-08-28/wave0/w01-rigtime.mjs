/* How long does one rig start actually take on this machine?
 *
 * ops/check.mjs's withFreshServer() gives it 60 seconds and throws otherwise. Three runs of
 * `npm run check` in a row died there, each at a different suite, which is the signature of a
 * deadline rather than a defect. This measures it rather than guessing.
 *
 *   node docs/audit/2026-08-28/wave0/w01-rigtime.mjs
 *
 * Scaffolding for the Wave-0.1 session; untracked. Uses port 8903 so it cannot collide with
 * check.mjs (8899), rig.mjs (8888) or csp-walk.mjs (8901/8902).
 */
import { spawn } from "node:child_process";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");

const t0 = Date.now();
const child = spawn("node", [path.join(ROOT, "ops", "dev.mjs"), "--seed"], {
  cwd: ROOT,
  env: { ...process.env, PORT: "8903", BOOTSTRAP_SECRET: "local-build-key" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (d) => { log += d; });
child.stderr.on("data", (d) => { log += d; });

const LIMIT = 180000;
const iv = setInterval(() => {
  const ms = Date.now() - t0;
  if (/the site is at/.test(log)) {
    console.log(`the rig was ready after ${(ms / 1000).toFixed(1)}s`);
    console.log(`ops/check.mjs allows 60.0s — ${ms > 60000 ? "OVER the deadline" : "inside it"}`);
    clearInterval(iv); child.kill(); setTimeout(() => process.exit(0), 200);
  } else if (child.exitCode !== null) {
    console.log(`the rig stopped on its own after ${(ms / 1000).toFixed(1)}s:\n${log.slice(-600)}`);
    clearInterval(iv); process.exit(1);
  } else if (ms > LIMIT) {
    console.log(`still not ready after ${(LIMIT / 1000).toFixed(0)}s:\n${log.slice(-600)}`);
    clearInterval(iv); child.kill(); setTimeout(() => process.exit(1), 200);
  }
}, 250);
