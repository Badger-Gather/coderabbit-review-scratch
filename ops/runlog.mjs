/* How long the last full run of ops/check.mjs took, per shape of run, kept on this machine
   only (ops/_last-full-run.json, gitignored — the same standing as gates/_calcache.json: a
   comparison against THIS machine's previous pass, so it is scratch, not history).

   C6 of the 12 November 2026 audit, built under C-40 (13 November 2026): the gate grew from
   27 to 44 suites with no re-baselined expectation of how long it should take, so a slow run
   and a normal run looked the same. check.mjs prints the previous full run's duration beside
   this run's and records this run for the next one, per shape — a --browser run is never
   compared against a plain one. A narrowed run (--only, a render subset) is not a full run
   and neither reads nor writes here; a --live run measures a deployed site, not this gate. */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const FILE = path.join(path.dirname(url.fileURLToPath(import.meta.url)), "_last-full-run.json");

export function previousFullRun(mode, file = FILE) {
  try {
    const all = JSON.parse(fs.readFileSync(file, "utf8"));
    const r = all && all[mode];
    return r && typeof r.seconds === "number" && typeof r.recorded === "string" ? r : null;
  } catch { return null; }
}

export function recordFullRun(mode, seconds, file = FILE) {
  let all = {};
  try { all = JSON.parse(fs.readFileSync(file, "utf8")) || {}; } catch { /* first full run on this machine */ }
  const d = new Date();
  const recorded = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  all[mode] = { seconds, recorded };
  try { fs.writeFileSync(file, JSON.stringify(all, null, 2) + "\n"); } catch { /* a run that cannot record still reports */ }
}
