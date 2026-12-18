#!/usr/bin/env node
/* The scenario guide verification pass (the owner's brief of 8 December 2026, §6):
 * checks the Development Mode scenario guides (ops/scenario-guides.mjs) against the
 * portal as it stands — never the other way round. Nothing here changes application
 * behaviour, policy, permissions, fixtures or seeded data; what does not match is
 * reported, and the build handoff adjudicates the report.
 *
 *   node ops/scenario-guide-verify.mjs [--source <supplied-library.json>]
 *
 * Checks:
 *   1. Structure — every one of the 69 guides is complete: objective, at least one
 *      Jump to, starting state, at least two steps (each an action with its own
 *      Expected field, a string or null), a cleanup text and a cleanup type.
 *   2. Jump to — every label in every guide resolves the way the guide's
 *      resolveJump resolves it (site/assets/js/portal/scenario-guide.js): a case
 *      link, an Act As target, a Today link, a public page, or a portal route.
 *      Every portal route target is then tested against the real route patterns
 *      declared in site/assets/js/portal/*.js, and every ?tab= target's tab is
 *      looked for in the module that owns the route. A label with no direct route
 *      is listed as a navigation path (the card shows it as words, not a link).
 *   3. Cross-references — every SC-## named in a guide's text exists in the
 *      library; the pairs are listed for the handoff.
 *   4. Names — every **bold** token in the guides is looked for in the portal's
 *      own words: the copy registries (site/shared/copy/*.mjs), the Jump to
 *      labels, and the workflow names. Tokens not found are listed as unverified
 *      names for adjudication — a token can be a real name the corpus does not
 *      carry (a mail subject, a workbook tab), so this is a report, not a gate.
 *   5. Source diff (with --source) — the supplied rewritten library against the
 *      portal's guide data, field by field: the differences are the name
 *      corrections of the owner's 7 December 2026 ruling, enumerated so the
 *      handoff can account for every one.
 *
 * Exit code is non-zero only when a structural invariant fails (1, 2's route
 * targets, or 3's dangling references). Findings under 4 and 5 never fail. */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SCENARIO_GUIDES } from "./scenario-guides.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const sourcePath = args.includes("--source") ? args[args.indexOf("--source") + 1] : null;

let failures = 0;
const fail = (msg) => { failures++; console.log(`FAIL  ${msg}`); };
const info = (msg) => console.log(`      ${msg}`);

/* ------------------------------------------------------------- 1. structure */
const ids = Object.keys(SCENARIO_GUIDES).sort();
console.log(`\n== Structure: ${ids.length} guides ==`);
if (ids.length !== 69) fail(`expected 69 guides, found ${ids.length}`);
let restores = 0;
for (const id of ids) {
  const g = SCENARIO_GUIDES[id];
  if (!g.title) fail(`${id}: no title`);
  if (!g.workflow) fail(`${id}: no workflow`);
  if (!g.objective) fail(`${id}: no objective`);
  if (!Array.isArray(g.jumpTo) || !g.jumpTo.length) fail(`${id}: no Jump to`);
  if (!g.startingState) fail(`${id}: no starting state`);
  if (!Array.isArray(g.steps) || g.steps.length < 2) fail(`${id}: fewer than two steps`);
  for (const [i, st] of (g.steps || []).entries()) {
    if (!st.action) fail(`${id} step ${i + 1}: no action`);
    if (!(st.expected === null || typeof st.expected === "string")) fail(`${id} step ${i + 1}: expected is neither a string nor null`);
  }
  if (!["reset", "restore"].includes(g.cleanupType)) fail(`${id}: cleanup type ${g.cleanupType}`);
  if (!g.cleanup) fail(`${id}: no cleanup text`);
  if (g.cleanupType === "restore") restores++;
}
info(`cleanup: ${ids.length - restores} reset, ${restores} restore by hand`);

/* --------------------------------------------------------------- 2. jump to */
console.log(`\n== Jump to resolution ==`);
const guideSrc = readFileSync(join(root, "site/assets/js/portal/scenario-guide.js"), "utf8");
const tableOf = (name) => {
  const m = guideSrc.match(new RegExp(`const ${name} = \\{([\\s\\S]*?)\\};`));
  const out = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^\s*"([^"]+)":\s*"([^"]+)"/);
    if (kv) out[kv[1]] = kv[2];
  }
  return out;
};
const PAGE_ROUTES = tableOf("PAGE_ROUTES");
const PUBLIC_ROUTES = tableOf("PUBLIC_ROUTES");

/* The portal's real route patterns, harvested from the area modules. */
const portalDir = join(root, "site/assets/js/portal");
const patterns = [];
for (const f of readdirSync(portalDir).filter((f) => f.endsWith(".js"))) {
  const src = readFileSync(join(portalDir, f), "utf8");
  for (const m of src.matchAll(/pattern:\s*\/((?:\\.|[^/\\])+)\/[a-z]*/g)) {
    try { patterns.push({ file: f, re: new RegExp(m[1].replace(/\\\//g, "/")) }); } catch { /* a pattern node cannot read is a pattern the router cannot use either */ }
  }
}
const routeHit = (path) => patterns.find((p) => p.re.test(path));

/* Public pages are directories on the public site, or a netlify.toml redirect
 * onto one of its generic pages (the info page serves /alumni that way). */
import { existsSync } from "node:fs";
const toml = readFileSync(join(root, "netlify.toml"), "utf8");
const publicHit = (path) => {
  const clean = path.replace(/\/$/, "");
  if (path === "/") return existsSync(join(root, "site/index.html"));
  if (existsSync(join(root, "site", clean.replace(/^\//, ""), "index.html"))) return true;
  return toml.includes(`from = "${clean}"`) || toml.includes(`from = "${clean}/*"`);
};

const resolution = { link: 0, actas: 0, path: 0 };
const pathOnly = [];
const tabFindings = [];
for (const id of ids) {
  for (const label of SCENARIO_GUIDES[id].jumpTo) {
    if (label === "Open case" || label.startsWith("Open case · ") || label === "Clear It for Supporters" || label === "Offer to Supporters") {
      resolution.link++; continue; // the scenario's own case link, carried on the catalogue row
    }
    if (label.startsWith("Today → ")) {
      const hit = routeHit("/");
      if (!hit) fail(`${id}: "Today →" target / matches no route`);
      resolution.link++; continue;
    }
    if (label.startsWith("View · ")) { resolution.actas++; continue; } // the row's Act As target; the card falls back to a path when a row has none
    if (PUBLIC_ROUTES[label]) {
      if (!publicHit(PUBLIC_ROUTES[label])) fail(`${id}: public target ${PUBLIC_ROUTES[label]} for "${label}" is not a page on the public site`);
      resolution.link++; continue;
    }
    if (PAGE_ROUTES[label]) {
      const target = PAGE_ROUTES[label];
      const [path, query] = target.replace(/^#/, "").split("?");
      const hit = routeHit(path);
      if (!hit) { fail(`${id}: route target ${target} for "${label}" matches no portal route`); continue; }
      if (query) {
        const tab = new URLSearchParams(query).get("tab");
        const ownerSrc = readFileSync(join(portalDir, hit.file), "utf8");
        if (tab && !ownerSrc.includes(`"${tab}"`) && !ownerSrc.includes(`'${tab}'`)) {
          tabFindings.push(`${id}: "${label}" → ${target} — tab "${tab}" not found in ${hit.file}`);
        }
      }
      resolution.link++; continue;
    }
    resolution.path++;
    pathOnly.push(`${id}: "${label}"`);
  }
}
info(`resolved: ${resolution.link} links, ${resolution.actas} Act As, ${resolution.path} navigation paths`);
for (const p of pathOnly) info(`path only — ${p}`);
for (const tf of tabFindings) info(`tab finding — ${tf}`);

/* ------------------------------------------------------ 3. cross-references */
console.log(`\n== Cross-references ==`);
const xrefPairs = [];
for (const id of ids) {
  const text = JSON.stringify(SCENARIO_GUIDES[id]);
  for (const m of text.matchAll(/\b(SC-\d{2})\b/g)) {
    if (m[1] === id) continue;
    if (!SCENARIO_GUIDES[m[1]]) fail(`${id}: references ${m[1]}, which is not in the library`);
    else xrefPairs.push(`${id} → ${m[1]}`);
  }
}
info(`${xrefPairs.length} cross-reference mentions: ${[...new Set(xrefPairs)].join(", ")}`);

/* ----------------------------------------------------------------- 4. names */
console.log(`\n== Bold names against the portal's own words ==`);
/* The corpus is the portal's own words, read from the data itself rather than
 * scanned out of source text: every copy registry default (imported — the
 * registries are pure data), every string the domain modules export (topics,
 * statuses, step names that live in data), the Jump to labels, and the
 * workflow names. */
const corpus = new Set();
for (const f of readdirSync(join(root, "site/shared/copy")).filter((f) => f.endsWith(".mjs"))) {
  const mod = await import(join(root, "site/shared/copy", f));
  for (const value of Object.values(mod)) {
    if (!Array.isArray(value)) continue;
    for (const row of value) if (Array.isArray(row) && typeof row[1] === "string") corpus.add(row[1]);
  }
}
const collectStrings = (v, depth = 0) => {
  if (depth > 6 || v == null) return;
  if (typeof v === "string") { corpus.add(v); return; }
  if (Array.isArray(v)) { for (const x of v) collectStrings(x, depth + 1); return; }
  if (typeof v === "object") { for (const x of Object.values(v)) collectStrings(x, depth + 1); }
};
for (const f of readdirSync(join(root, "netlify/lib/domain")).filter((f) => f.endsWith(".mjs"))) {
  try { collectStrings(Object.values(await import(join(root, "netlify/lib/domain", f)))); } catch { /* a module that will not import outside the runtime contributes nothing */ }
}
for (const label of [...Object.keys(PAGE_ROUTES), ...Object.keys(PUBLIC_ROUTES)]) corpus.add(label);
for (const id of ids) corpus.add(SCENARIO_GUIDES[id].workflow);
const boldTokens = new Map();
for (const id of ids) {
  const text = JSON.stringify(SCENARIO_GUIDES[id]);
  for (const m of text.matchAll(/\*\*([^*]+)\*\*/g)) {
    if (!boldTokens.has(m[1])) boldTokens.set(m[1], []);
    boldTokens.get(m[1]).push(id);
  }
}
const unverified = [...boldTokens.entries()].filter(([tok]) => !corpus.has(tok));
info(`${boldTokens.size} distinct bold tokens; ${unverified.length} not found verbatim in the copy corpus:`);
for (const [tok, where] of unverified) info(`unverified — "${tok}" (${[...new Set(where)].join(", ")})`);

/* ------------------------------------------------------------ 5. source diff */
if (sourcePath) {
  console.log(`\n== Source diff: ${sourcePath} ==`);
  const supplied = JSON.parse(readFileSync(sourcePath, "utf8"));
  const norm = (s) => ({
    title: s.title, workflow: s.workflow, objective: s.objective, jumpTo: s.jump_to,
    startingState: s.starting_state, precautions: s.precautions,
    steps: s.steps.map((st) => ({ action: st.action, expected: st.expected || null })),
    notes: s.notes, cleanupType: s.cleanup_type, cleanup: s.cleanup,
  });
  let same = 0;
  for (const s of supplied) {
    const a = norm(s), b = SCENARIO_GUIDES[s.id];
    if (!b) { fail(`${s.id}: in the supplied library, missing from the portal`); continue; }
    const fields = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    if (!fields.length) { same++; continue; }
    console.log(`  ${s.id} (${s.title}) — differs in: ${fields.join(", ")}`);
    for (const k of fields) {
      const flat = (v, p = "") => typeof v === "object" && v !== null
        ? Object.entries(v).flatMap(([kk, vv]) => flat(vv, `${p}${kk}.`))
        : [[p.slice(0, -1), v]];
      const fa = new Map(flat(a[k])), fb = new Map(flat(b[k]));
      for (const key of new Set([...fa.keys(), ...fb.keys()])) {
        if (JSON.stringify(fa.get(key)) !== JSON.stringify(fb.get(key))) {
          console.log(`    ${k}${key ? `.${key}` : ""}:\n      supplied: ${JSON.stringify(fa.get(key))}\n      portal  : ${JSON.stringify(fb.get(key))}`);
        }
      }
    }
  }
  info(`${same} of ${supplied.length} scenarios identical to the supplied library`);
}

console.log(failures ? `\n${failures} structural failure(s)` : `\nNo structural failures.`);
process.exit(failures ? 1 : 0);
