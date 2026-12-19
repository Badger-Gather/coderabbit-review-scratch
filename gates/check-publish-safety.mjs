#!/usr/bin/env node
/* check-publish-safety.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-publish-safety.mjs <site-dir>

   Ported from the production publish-safety checks (kit gap audit
   2026-12-08: SPILL Gap 8, Public Gap 9):
     SPILL  ops/check-publish-safety.mjs + ops/migration-safety.mjs
     Public ops/publish-safety.mjs       + ops/migration-safety.mjs
   Both exist because of the owner's ruling of 22 November 2026, after
   two faults refused whole Netlify deploys while the previous deploy
   kept answering, so publishes were recorded as live that never served:
     1. a netlify.toml that no longer parsed as TOML (header values
        lost their quote marks, 21–22 Nov 2026), and
     2. two migrations sharing one number.

   This gate covers any target that has a netlify.toml and/or a
   migrations directory, and checks:
     (a) netlify.toml — whole-file TOML parse (see TOML PARSE),
     (b) migration numbers — no number used twice, across both forms
         Netlify accepts: <number>_<slug>/migration.sql directories
         and <number>_<slug>.sql files, in every migrations directory
         found under the target (netlify/database/migrations,
         console/migrations, a top-level migrations/, or any other
         directory named "migrations", node_modules/.git aside),
     (c) migration safety — the strong_migrations dangerous-operations
         list, ported verbatim from the production scans:
           drop-table, drop-column, rename-table, rename-column,
           set-not-null, index-not-concurrent, backfill-with-alter.
         A dangerous operation is not a finding when the migration
         itself waives it:
           -- migration-safety: waive drop-column — <why this is safe>
         or when a waiver for an already-applied migration (which must
         never be edited to add the line) is recorded in the site's
         decisions doc (docs/DECISIONS.md or DECISIONS.md) as:
           WAIVED <migration-name> <operation>
         A recorded waiver that matches nothing the scan finds is
         itself a finding, so the record and the tree cannot quietly
         disagree (SPILL's rule).

   TOML PARSE — check (a) is a whole-file parse. The kit carries
   smol-toml (root package.json; admitted by the owner's decision D6,
   9 December 2026, kit gap audit), and check (a) parses netlify.toml
   whole with it, "the way Netlify reads it" — the same parse the
   production gates run. A file Netlify could not read is a finding
   here, with the parser's line and column. The structural checks
   this gate shipped with (balanced table headers, no duplicate
   single tables, no unterminated quoted strings, no bare unquoted
   string values — the exact shape of the November fault) remain as
   the fallback for a copy of this gate running without the kit's
   installed dependencies, and the report says plainly when it fell
   back. The migration halves are complete as ported.

   BASELINE NOTE. The production scans skip a named baseline of
   migrations that predate the 28 November 2026 rule, because applied
   migrations are never edited. That baseline is site history, not kit
   knowledge, so this gate carries none: it scans every migration it
   finds, and a site whose older migrations contain dangerous
   operations records their waivers in its decisions doc (above),
   which is the production mechanism for exactly that case.

   A target with neither netlify.toml nor a migrations directory gets
   one clear line — "publish-safety: not applicable …" — and no
   findings. Exit 0 always: findings are work items, not stop signs. */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/* smol-toml is the kit's admitted gate dependency (root package.json;
   owner's decision D6, 9 December 2026). Loaded dynamically on
   purpose: a copy of this gate running without the kit's installed
   dependencies falls back to the structural checks and says so,
   rather than crashing — gates report, they never break the run. */
let parseToml = null;
try { parseToml = (await import("smol-toml")).parse; } catch { parseToml = null; }

const dir = process.argv[2] || ".";
const findings = [];
const notes = [];
const rel = (p) => relative(dir, p).split("\\").join("/");

/* ---------- (a) netlify.toml: whole-file parse (see TOML PARSE) ---------- */
function checkToml(root) {
  const file = join(root, "netlify.toml");
  if (!existsSync(file)) return false;
  const text = readFileSync(file, "utf8");
  if (!text.trim()) { findings.push("netlify.toml is empty — Netlify would read no build, plugin, or redirect configuration from it."); return true; }
  if (parseToml) {
    let parsed;
    try { parsed = parseToml(text); }
    catch (e) {
      const where = Number.isInteger(e?.line) ? ` at line ${e.line}, column ${e.column}` : "";
      const what = String(e?.message || e).split("\n")[0].replace(/^Invalid TOML document:\s*/, "");
      findings.push(`netlify.toml does not parse as TOML${where} — ${what}. Netlify refuses a file it cannot parse; an unparseable netlify.toml is the fault that refused deploys in November 2026.`);
      return true;
    }
    if (!parsed || typeof parsed !== "object" || !Object.keys(parsed).length)
      findings.push("netlify.toml parses but holds no table and no key — nothing in it for Netlify to read.");
    else if (!("build" in parsed))
      notes.push("netlify.toml has no [build] table — fine for a site Netlify serves without a build, a finding only if this site expects Netlify to build it.");
    notes.push("netlify.toml was parsed whole with smol-toml, the way Netlify reads it — it parses.");
    return true;
  }
  const seenTables = new Map();
  let inLongString = null; // '"""' or "'''"
  const lines = text.split("\n");
  lines.forEach((raw, i) => {
    const at = `netlify.toml:${i + 1}`;
    let line = raw;
    if (inLongString) { if (line.includes(inLongString)) inLongString = null; return; }
    /* strip a trailing comment that is not inside a quoted string */
    let inStr = null;
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (inStr) { if (ch === inStr && line[c - 1] !== "\\") inStr = null; }
      else if (ch === '"' || ch === "'") inStr = ch;
      else if (ch === "#") { line = line.slice(0, c); break; }
    }
    if (inStr) findings.push(`${at}: a quoted string is not closed on this line — if it is a multi-line value it must open with \"\"\" or '''; otherwise the missing quote is the fault that refused deploys in November 2026.`);
    const t = line.trim();
    if (!t) return;
    const long = t.match(/^(?:[^=]*=\s*)?("""|''')/);
    if (long && !t.slice(t.indexOf(long[1]) + 3).includes(long[1])) { inLongString = long[1]; return; }
    const header = t.match(/^(\[\[?)([^\]]+)\]\]?$/);
    if (t.startsWith("[")) {
      if (!header || !t.endsWith("]"))
        findings.push(`${at}: table header does not balance its brackets: ${t}`);
      else if (header[1] === "[") {
        const name = header[2].trim().toLowerCase();
        if (seenTables.has(name)) findings.push(`${at}: table [${name}] is defined again (first at line ${seenTables.get(name)}) — TOML forbids defining one table twice; Netlify refuses the file.`);
        else seenTables.set(name, i + 1);
      }
      return;
    }
    const kv = t.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
    if (kv) {
      const v = kv[2].trim();
      /* a bare word that is not a boolean is the lost-quote-marks shape */
      if (/^[A-Za-z]/.test(v) && !/^(true|false)\b/.test(v))
        findings.push(`${at}: value for "${kv[1]}" is bare unquoted text (${v}) — TOML strings need quote marks; an unquoted value is how the November 2026 netlify.toml fault read.`);
      if ((v.startsWith("[") && !v.endsWith("]")) || (v.startsWith("{") && !v.endsWith("}")))
        notes.push(`${at}: value for "${kv[1]}" spans more than one line or is unbalanced — the structural check cannot judge multi-line values; a real TOML parse (the site's own, if it has one) is the authority.`);
    }
  });
  if (inLongString) findings.push("netlify.toml: a multi-line string opened with \"\"\" or ''' is never closed.");
  if (!seenTables.size && !/^\s*[A-Za-z0-9_.-]+\s*=/m.test(text))
    findings.push("netlify.toml holds no table header and no key — nothing in it for Netlify to read.");
  if (!seenTables.has("build"))
    notes.push("netlify.toml has no [build] table — fine for a site Netlify serves without a build, a finding only if this site expects Netlify to build it.");
  notes.push("netlify.toml was checked structurally only — smol-toml is not installed for this copy of the gate (the kit carries it in its root package.json; see this gate's header, TOML PARSE), so this is not the whole-file parse Netlify performs.");
  return true;
}

/* ---------- migration discovery ---------- */
function findMigrationDirs(root) {
  const out = [];
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const name of readdirSync(d)) {
      if (name === ".git" || name === "node_modules") continue;
      const p = join(d, name);
      if (!statSync(p).isDirectory()) continue;
      if (name === "migrations") { out.push(p); continue; }
      walk(p);
    }
  };
  walk(root);
  return out.sort();
}
const DIR = /^(\d+)_[a-z0-9_-]+$/i;
const FILE = /^(\d+)_[a-z0-9_-]+\.sql$/i;
/* Every migration in one directory: { number, name, sqlFiles[] } */
function migrationsIn(migDir) {
  const out = [];
  for (const entry of readdirSync(migDir).sort()) {
    const full = join(migDir, entry);
    if (statSync(full).isDirectory()) {
      const m = DIR.exec(entry);
      if (m && existsSync(join(full, "migration.sql")))
        out.push({ number: m[1], name: entry, sqlFiles: [join(full, "migration.sql")] });
    } else {
      const m = FILE.exec(entry);
      if (m) out.push({ number: m[1], name: entry.replace(/\.sql$/i, ""), sqlFiles: [full] });
    }
  }
  return out;
}

/* ---------- (c) dangerous operations (ported verbatim in substance) ---------- */
export function dangerousOps(sqlRaw) {
  const waived = new Set();
  for (const m of sqlRaw.matchAll(/--\s*migration-safety:\s*waive\s+([a-z][a-z-]*)/gi)) waived.add(m[1].toLowerCase());
  const sql = sqlRaw.replace(/--[^\n]*/g, "");
  const found = [];
  const add = (op, label) => { if (!waived.has(op)) found.push({ op, label }); };
  if (/\bDROP\s+TABLE\b/i.test(sql)) add("drop-table", "removes a table (DROP TABLE)");
  if (/\bDROP\s+COLUMN\b/i.test(sql)) add("drop-column", "removes a column (DROP COLUMN)");
  if (/\bALTER\s+TABLE\b[^;]*?\bRENAME\s+TO\b/i.test(sql)) add("rename-table", "renames a table (RENAME TO)");
  if (/\bRENAME\s+COLUMN\b/i.test(sql)) add("rename-column", "renames a column (RENAME COLUMN)");
  if (/\bSET\s+NOT\s+NULL\b/i.test(sql)) add("set-not-null", "sets NOT NULL on an existing column");
  for (const m of sql.matchAll(/\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?/gi))
    if (!m[1]) add("index-not-concurrent", "creates an index without CONCURRENTLY");
  for (const m of sql.matchAll(/\bDROP\s+INDEX\s+(CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?/gi))
    if (!m[1]) add("index-not-concurrent", "drops an index without CONCURRENTLY");
  const altered = new Set();
  for (const m of sql.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?["`]?(\w+)["`]?\s+ADD\s+COLUMN/gi)) altered.add(m[1].toLowerCase());
  const filled = new Set();
  for (const m of sql.matchAll(/\bUPDATE\s+["`]?(\w+)["`]?\b/gi)) if (altered.has(m[1].toLowerCase())) filled.add(m[1].toLowerCase());
  for (const t of filled) add("backfill-with-alter", `fills ${t} with UPDATE in the same migration that adds a column to it`);
  return found;
}

/* recorded waivers: WAIVED <migration> <operation>, one per line */
function recordedWaivers(root) {
  const keys = [];
  for (const cand of [join(root, "docs", "DECISIONS.md"), join(root, "DECISIONS.md")]) {
    if (!existsSync(cand)) continue;
    for (const line of readFileSync(cand, "utf8").split("\n")) {
      const m = line.match(/^\s*WAIVED\s+(\S+)\s+([a-z][a-z-]*)\s*$/);
      if (m) keys.push({ key: `${m[1]}|${m[2].toLowerCase()}`, where: rel(cand) });
    }
  }
  return keys;
}

/* ---------- run ---------- */
const hasToml = checkToml(dir);
const migDirs = findMigrationDirs(dir);
if (!hasToml && !migDirs.length) {
  console.log(`publish-safety: not applicable to ${dir} — it has neither a netlify.toml nor a migrations directory, so there is no publish configuration or migration set to check.`);
  process.exit(0);
}
let migCount = 0;
if (migDirs.length) {
  const waivers = recordedWaivers(dir);
  const waiverSet = new Set(waivers.map((w) => w.key));
  const matched = new Set();
  for (const migDir of migDirs) {
    const migs = migrationsIn(migDir);
    migCount += migs.length;
    /* (b) duplicate numbers, within this directory (Netlify applies one set per directory) */
    const byNumber = new Map();
    for (const mig of migs) byNumber.set(mig.number, [...(byNumber.get(mig.number) || []), mig.name]);
    for (const [n, names] of [...byNumber.entries()].sort((a, b) => Number(a[0]) - Number(b[0])))
      if (names.length > 1)
        findings.push(`${rel(migDir)}: migration number ${n} is used ${names.length} times: ${names.join(", ")} — Netlify refuses the whole deploy over a shared number; renumber the copy that has never run on production.`);
    /* (c) dangerous operations */
    for (const mig of migs) {
      for (const f of mig.sqlFiles) {
        for (const o of dangerousOps(readFileSync(f, "utf8"))) {
          const key = `${mig.name}|${o.op}`;
          if (waiverSet.has(key)) { matched.add(key); notes.push(`${rel(migDir)}/${mig.name}: ${o.label} — WAIVED by the recorded waiver in the site's decisions doc.`); }
          else findings.push(`${rel(migDir)}/${mig.name}: ${o.label} — waive it in the migration itself (-- migration-safety: waive ${o.op} — <why this is safe>), record a waiver in the site's decisions doc if the migration has already applied, or split it across releases (a publish adds structure; a removal waits a release).`);
        }
      }
    }
  }
  for (const w of waivers)
    if (!matched.has(w.key)) {
      const [name, op] = w.key.split("|");
      findings.push(`${w.where} waives ${name} (${op}), but the scan finds no such operation — the record and the tree disagree.`);
    }
}
console.log(`publish-safety: checked ${hasToml ? "netlify.toml" : "no netlify.toml"} and ${migCount} migration(s) in ${migDirs.length} migrations director${migDirs.length === 1 ? "y" : "ies"} in ${dir}.`);
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
