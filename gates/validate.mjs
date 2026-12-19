#!/usr/bin/env node
/* validate.mjs — the kit's tiered validation commands (refinement
   Pass 11). Proof matches the size of the change:
     node gates/validate.mjs fast            Tier 1 — seconds; every change
     node gates/validate.mjs site <dir>      Tier 2 — one site's gates + language checks
     node gates/validate.mjs full            Tier 3 — Tier 1 + the Playwright gallery suite
   Every tier reports and never blocks (house rule; the hard gates
   stay human — QUALITY-GATES #4/#8/#14 — and the language locked-files
   gate keeps its own hard exit inside its runner). A tier's summary
   counts findings per check so a clean run is visibly clean.

   Gate integrity (kit gap audit, 8 Dec 2026, Findings 1/2/23): each
   check's output is printed IN FULL — never truncated to its last
   lines — and the summary gives a per-check finding count taken from
   each check's own FINDINGS (n) / HARD GATE FAILURE (n) lines. A
   locked-files failure inside the language runner is surfaced as a
   named HARD GATE FAILURE line in the summary, even though this
   command still exits 0 by design; the runner's exit code is no
   longer discarded silently. A site tier whose target is not a
   kit-shaped site prints a named NOT CHECKED line instead of a
   bare usage line. */
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, existsSync } from "node:fs";

const kitRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const tier = process.argv[2] || "fast";
const results = []; // { label, out, status }
const run = (label, cmd, args, cwd = kitRoot) => {
  process.stdout.write(`\n=== ${label} ===\n`);
  let out = "", status = 0;
  try {
    out = execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    out = (e.stdout || "").toString();
    status = typeof e.status === "number" ? e.status : 1;
    if (!out.trim()) out = `${label}: failed to run — ${e.message}`;
    if (e.stderr) out += `\n${e.stderr.toString()}`;
  }
  console.log(out.trim());
  results.push({ label, out, status });
  return out;
};

/* Finding count from the check's own count lines: every
   FINDINGS (n) and HARD GATE FAILURE (n) header in its output. */
const countFindings = (out) => {
  let n = 0;
  for (const m of out.matchAll(/(?:FINDINGS|HARD GATE FAILURE) \((\d+)\)/g)) n += Number(m[1]);
  const spec = out.match(/(\d+) spec\(s\) with problems/);
  if (spec) n += Number(spec[1]);
  return n;
};
const hardGateLines = []; // named hard-gate failures for the summary

if (tier === "fast" || tier === "full") {
  run("registry check", "node", ["registry/check-registry.mjs"]);
  run("token discipline (components + editor)", "node", ["tokens/check-token-discipline.mjs", ...readdirSync(join(kitRoot, "components"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((c) => `components/${c.name}/component.css`), "editing/edit-layer/edit-layer.css"]);
  run("spec validation (all demo specs)", "node", ["--input-type=module", "-e", `
    const { validateConfig } = await import("${join(kitRoot, "builder", "validate-config.mjs")}");
    const fs = await import("node:fs");
    let bad = 0;
    for (const f of fs.readdirSync("${join(kitRoot, "sites", "specs")}").filter((f) => f.endsWith(".json"))) {
      const errs = validateConfig(JSON.parse(fs.readFileSync("${join(kitRoot, "sites", "specs")}/" + f, "utf8")));
      if (errs.length) { bad++; console.log(f + ": " + errs.join("; ")); }
    }
    console.log(bad ? bad + " spec(s) with problems" : "all specs valid");
  `]);
  run("language checks (kit)", "node", ["language/checks/run-language-gates.mjs", "."]);
}
if (tier === "site") {
  const dir = process.argv[3];
  if (!dir || !existsSync(dir)) {
    console.log(`\nNOT CHECKED — target is not a kit-shaped site: ${!dir ? "no site directory given" : `target does not exist: ${dir}`}. Usage: node gates/validate.mjs site <site-dir>. This is not a clean result.`);
    hardGateLines.push(`NOT CHECKED — target is not a kit-shaped site: ${!dir ? "no site directory given" : `target does not exist: ${dir}`}`);
  } else if (!existsSync(join(dir, "site.config.json"))) {
    console.log(`\nNOT CHECKED — target is not a kit-shaped site: no site.config.json in ${dir}. Usage: node gates/validate.mjs site <site-dir>. This is not a clean result.`);
    hardGateLines.push(`NOT CHECKED — target is not a kit-shaped site: no site.config.json in ${dir}`);
  } else {
    run("site gates", "node", [join(kitRoot, "gates", "run-gates.mjs"), dir]);
    run("language checks (site)", "node", [join(kitRoot, "language", "checks", "run-language-gates.mjs"), dir]);
  }
}
if (tier === "full") {
  run("playwright gallery suite", "npx", ["playwright", "test"], join(kitRoot, "tests"));
}

/* --- summary: per-check counts + named hard-gate lines ----------------- */
for (const r of results) {
  if (/language/i.test(r.label) && (/HARD GATE FAILURE/.test(r.out) || (r.status !== 0 && /locked/i.test(r.out)))) {
    hardGateLines.push(`HARD GATE FAILURE — locked-files: surfaced from "${r.label}" (exit ${r.status}) — see that check's full output above. The locked-files gate is the language system's one hard gate (SENSITIVE.md H5); validate still exits 0 by design, but this failure is named here, not discarded.`);
  } else if (r.status !== 0 && /language/i.test(r.label)) {
    hardGateLines.push(`HARD GATE FAILURE — locked-files: "${r.label}" exited ${r.status} — the language runner's only non-zero exit is the locked-files hard gate; see its full output above.`);
  }
}
console.log(`\n=== validate (${tier}) summary ===`);
if (results.length) {
  for (const r of results) {
    const n = countFindings(r.out);
    console.log(`${r.label}: ${n ? `${n} finding(s)` : "no findings"}${r.status !== 0 ? ` (exit ${r.status})` : ""}`);
  }
} else console.log("no checks ran.");
hardGateLines.forEach((l) => console.log(l));
console.log(`\nvalidate (${tier}): done. Findings above are work items; nothing was blocked.`);
