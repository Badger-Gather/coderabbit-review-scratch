#!/usr/bin/env node
/* The publish gate, split into shards (6 December 2026, publish-speed research:
 * ~/workspace/SPILL-PUBLISH-SPEED-RESEARCH-2026-12-06.md, recommendation R2).
 *
 * The full gate — both lanes, ~330 files — ran serially on Nicholas's Mac during a
 * publish, on the same machine as the build agents, and took over an hour; the
 * contention itself caused failures that then had to be re-proven on a pristine
 * tree. This module is the arithmetic that lets the same gate run as parallel
 * GitHub Actions jobs (.github/workflows/publish-gate.yml) while assembly and the
 * fresh-context review happen: it enumerates the test files, reads each file's
 * lane from the file itself (the runner's standing rule — never a kept list),
 * reads the quarantine register, and splits a list of files into N groups of
 * roughly equal measured duration.
 *
 * SET SIZE, REPORT ONLY (7 December 2026 - docs/BUILD-AND-PREVIEW.md, Checks). A set carries
 * 1-3 changes (one change = one board card / one branch); at 4 or more the set is split before
 * it is assembled. `--set-report` with `--set-changes=<branch-or-card,...>`, `--set-size=<n>`,
 * or SET_CHANGES / SET_SIZE in the environment prints the count and the rule and exits 0;
 * with any other mode the same context prints the line first. The count never changes a
 * verdict or an exit code: the gates report, they never block (Nicholas, 28 November 2026).
 *
 * THE INVARIANT. For any shard count, the shards of a list together are exactly
 * the list — every file in exactly one shard, none dropped, none doubled. A
 * shard is a partition, never a selection: bundled proof still runs the full set
 * once on the assembled set before a publish; the shards are that one run,
 * spread across machines. `--verify` below proves the invariant against this
 * module's own enumeration, which ops/test.mjs also uses, so the proof covers
 * the runner's split and not a copy of it.
 *
 * WEIGHTS. Splitting by file count alone leaves one shard holding the lane's
 * slowest files while the others idle, so each file is weighted by its measured
 * duration in ops/gate-timings.json (seconds, recorded by ops/test.mjs into the
 * test map on every run and copied here by `--write-timings`). A file with no
 * recorded duration weighs the median of the files in its list that have one;
 * with no durations at all the split degrades to an even split by count. The
 * weights steer the split only — a wrong weight makes one shard slower, never
 * makes a file run twice or not at all.
 *
 * SHARD COUNTS. CORE_SHARDS and BROWSER_SHARDS below are the counts the publish
 * gate workflow runs (its matrix is generated from them, so this file is the
 * one place they live). They are set from the measured durations: the browser
 * lane's wall-clock cannot fall below its slowest single file
 * (test/safety-exit.test.mjs, ~22 minutes on the 6 December 2026 seed run,
 * most of it a watchdog kill), and four shards balance the rest of the lane
 * to that floor — a fifth shard would bill another job's setup and save
 * nothing the run waits for. The core lane's whole recorded total is ~10
 * minutes, so two shards put it far under the browser floor. Past the point
 * where the slowest file is the wall, more shards only bill more Actions
 * minutes in duplicated setup for the same total test time.
 *
 * This module never runs a test and never fails a gate. As a CLI it prints
 * plans and proofs; the workflow that consumes the shards reports and never
 * blocks, under the standing ruling (28 November 2026).
 *
 *   node ops/gate-shards.mjs --matrix        the workflow's job matrices, as JSON
 *   node ops/gate-shards.mjs --list          every shard's files and total weight
 *   node ops/gate-shards.mjs --verify        prove union/disjoint for the counts above
 *   node ops/gate-shards.mjs --write-timings refresh ops/gate-timings.json from the test map
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CORE_SHARDS = 2;
export const BROWSER_SHARDS = 4;

/* Every test file in the tree, in the order the old recursive glob found them.
   Moved here from ops/test.mjs on 6 December 2026 so the runner and this planner
   share one enumeration; the runner imports it back. */
export function allTestFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".test.mjs")) out.push(path.relative(root, p).split(path.sep).join("/"));
    }
  };
  walk(path.join(root, "test"));
  return out.sort();
}

const BROWSER_RE = /playwright|chromium|browser-site/;
/* Which lane a file is in is read from the file, never kept as a list: it launches
   a browser when it names playwright or chromium, drives test/browser-site.mjs,
   or carries the -browser suffix those files are named with. */
export function laneOf(root, rel) {
  if (rel.includes("-browser.")) return "browser";
  try { return BROWSER_RE.test(fs.readFileSync(path.join(root, rel), "utf8")) ? "browser" : "core"; }
  catch { return "core"; }
}

/* The quarantine register (test/quarantine.json): the files whose entries stand
   as quarantined. An unreadable register quarantines nothing; the caller says
   so — silence about the lane is the failure the runner's rules exist to prevent. */
export function readQuarantine(root) {
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(root, "test", "quarantine.json"), "utf8"));
    return { set: new Set((reg.entries || []).filter((e) => e && e.status === "quarantined").map((e) => e.file)), error: null };
  } catch (error) { return { set: new Set(), error }; }
}

/* Measured per-file durations (seconds) from ops/gate-timings.json. Any problem
   reading it — missing, malformed — means no weights, and the split falls back
   to file counts; the split never fails for want of timings. */
export function loadTimings(root) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(root, "ops", "gate-timings.json"), "utf8"));
    const out = new Map();
    for (const [rel, s] of Object.entries(data.files || {})) if (typeof s === "number" && s > 0) out.set(rel, s);
    return out;
  } catch { return new Map(); }
}

/* A weight function for one list: the file's recorded duration, or the median of
   the recorded durations in this list, or 1 when nothing is recorded. */
export function weightFnFor(list, timings) {
  const known = list.map((f) => timings.get(f)).filter((s) => typeof s === "number").sort((a, b) => a - b);
  const fallback = known.length ? known[Math.floor(known.length / 2)] : 1;
  return (f) => timings.get(f) ?? fallback;
}

/* Longest-processing-time split: heaviest files first, each to the shard
   carrying the least weight so far (ties to the lowest shard number, so the
   plan is deterministic — the same tree and timings always plan identically,
   on any machine). Returns n shards, each { files (sorted), total }. */
export function planShards(list, weightOf, n) {
  const shards = Array.from({ length: n }, () => ({ files: [], total: 0 }));
  const sorted = [...list].sort((a, b) => (weightOf(b) - weightOf(a)) || (a < b ? -1 : a > b ? 1 : 0));
  for (const f of sorted) {
    let target = 0;
    for (let i = 1; i < n; i++) if (shards[i].total < shards[target].total) target = i;
    shards[target].files.push(f);
    shards[target].total += weightOf(f);
  }
  for (const s of shards) s.files.sort();
  return shards;
}

/* The three scopes a full gate run partitions, exactly as ops/test.mjs builds
   them: the core lane's gating files, the browser lane's gating files, and the
   quarantine lane's files. */
export function gateScopes(root) {
  const every = allTestFiles(root);
  const quarantined = readQuarantine(root).set;
  const gating = every.filter((f) => !quarantined.has(f));
  return {
    core: gating.filter((f) => laneOf(root, f) === "core"),
    browser: gating.filter((f) => laneOf(root, f) === "browser"),
    quarantine: every.filter((f) => quarantined.has(f)),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const ROOT = path.resolve(import.meta.dirname, "..");
  const args = process.argv.slice(2);
  const timings = loadTimings(ROOT);
  const scopes = gateScopes(ROOT);
  /* The quarantine lane is planned whole (one shard): the publish-gate workflow
     runs it entire in its own job, and a sharded local full run partitions it by
     that run's own shard count inside ops/test.mjs, not from this plan. */
  const counts = { core: CORE_SHARDS, browser: BROWSER_SHARDS, quarantine: 1 };
  const plans = Object.fromEntries(Object.entries(scopes).map(([name, list]) => [name, planShards(list, weightFnFor(list, timings), counts[name])]));

  /* SET SIZE, REPORT ONLY (see the header note). Printed before any mode runs; --set-report
     prints it alone. Never an exit-code input. */
  const setFlagValue = (name) => {
    const a = args.find((s) => s.startsWith(`--${name}=`));
    return a == null ? null : a.slice(name.length + 3);
  };
  const SET_LIST = (setFlagValue("set-changes") || process.env.SET_CHANGES || "")
    .split(",").map((s) => s.trim()).filter(Boolean);
  const SET_SIZE_RAW = setFlagValue("set-size") ?? process.env.SET_SIZE;
  const SET_N = SET_LIST.length || (SET_SIZE_RAW != null && Number.isFinite(Number(SET_SIZE_RAW)) ? Number(SET_SIZE_RAW) : 0);
  if (SET_N > 0) {
    console.log(`SET SIZE (report only): ${SET_N} change(s) in this set - ${SET_N <= 3 ? "within the 1-3 rule" : "OVER the 1-3 rule: split the set before publishing (report only; this run is not stopped)"}. A set carries 1-3 changes (one change = one board card / one branch); the full check set runs on the assembled result before any publish, and that combined run is the run that counts.`);
    if (SET_LIST.length) console.log(`  changes: ${SET_LIST.join(", ")}`);
  }
  if (args.includes("--set-report")) {
    if (!SET_N) console.log("SET SIZE (report only): no set context given - pass --set-changes=<a,b,c> or --set-size=<n> (or set SET_CHANGES / SET_SIZE).");
    process.exit(0);
  }

  if (args.includes("--matrix")) {
    /* The publish-gate workflow's matrices: shard numbers are 1-based, matching
       the runner's --shard=i/n. The quarantine lane has no matrix — the workflow
       runs it whole in its own job. */
    console.log(JSON.stringify({
      core: plans.core.map((_, i) => i + 1),
      browser: plans.browser.map((_, i) => i + 1),
    }));
  } else if (args.includes("--list")) {
    for (const [name, plan] of Object.entries(plans)) {
      console.log(`\n${name}: ${scopes[name].length} file(s) in ${plan.length} shard(s)`);
      plan.forEach((s, i) => {
        console.log(`\n  shard ${i + 1}/${plan.length} — ${s.files.length} file(s), ${Math.round(s.total)}s of recorded durations`);
        for (const f of s.files) console.log(`    ${f}`);
      });
    }
  } else if (args.includes("--verify")) {
    let ok = true;
    for (const [name, plan] of Object.entries(plans)) {
      const want = [...scopes[name]].sort();
      const got = plan.flatMap((s) => s.files).sort();
      const dupes = got.filter((f, i) => got[i + 1] === f);
      const same = want.length === got.length && want.every((f, i) => f === got[i]);
      const totals = plan.map((s) => Math.round(s.total));
      console.log(`${name}: ${same && !dupes.length ? "OK" : "FAIL"} — ${got.length} of ${want.length} file(s) across ${plan.length} shard(s), no file in two shards${dupes.length ? ` — DUPLICATED: ${dupes.join(", ")}` : ""}; shard totals ${totals.join(" / ")}s`);
      if (!same || dupes.length) ok = false;
    }
    console.log(ok ? "\nverify: every file in exactly one shard, in every scope." : "\nverify: FAILED — the plan does not cover the gate exactly.");
    process.exit(ok ? 0 : 1);
  } else if (args.includes("--write-timings")) {
    /* Refresh ops/gate-timings.json from the last run's map (node_modules/.cache/
       spill-tests/map.json, written by ops/test.mjs — durations ride in `ms`).
       Files the last runs never measured keep their recorded weight; a file that
       was measured takes its newest duration. Run this after a full gate run and
       commit the result in its own commit, the way the map's other consumers
       treat their refreshes — never during a publish. */
    const MAP = path.join(ROOT, "node_modules", ".cache", "spill-tests", "map.json");
    let map;
    try { map = JSON.parse(fs.readFileSync(MAP, "utf8")); }
    catch (e) { console.error(`no test map at ${path.relative(ROOT, MAP)} (${e.message}) — run the gate first`); process.exit(2); }
    const file = path.join(ROOT, "ops", "gate-timings.json");
    let existing = { files: {} };
    try { existing = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* first write */ }
    const files = { ...(existing.files || {}) };
    let updated = 0;
    for (const [rel, e] of Object.entries(map.tests || {})) {
      if (typeof e.ms === "number" && e.ms > 0) { files[rel] = Math.round(e.ms / 100) / 10; updated++; }
    }
    const out = {
      version: 1,
      measured: new Date().toISOString().slice(0, 10),
      source: "Per-file durations (seconds) recorded by ops/test.mjs into the test map and copied here by `node ops/gate-shards.mjs --write-timings`. Steering data for the shard split only: a stale weight makes one shard slower, never makes a file run twice or not at all. Refresh after a full gate run, in its own commit.",
      files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))),
    };
    fs.writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
    console.log(`gate-timings.json: ${updated} duration(s) refreshed from the map; ${Object.keys(files).length} file(s) weighted.`);
  } else {
    console.error("usage: node ops/gate-shards.mjs --matrix | --list | --verify | --write-timings | --set-report [--set-changes=<a,b,c> | --set-size=<n>]");
    process.exit(2);
  }
}
