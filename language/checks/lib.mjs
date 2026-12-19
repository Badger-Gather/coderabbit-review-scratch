/* lib.mjs — shared helpers for the language checks.
   Every language check REPORTS and exits 0, except check-locked-files.mjs,
   which is the one hard gate in the language system (SENSITIVE.md H5).
   Findings are work items with the fix named, never stop signs. */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

export const SKIP_DIRS = new Set([".git", "node_modules"]);

export function walk(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  const st = statSync(dir);
  if (st.isFile()) { if (exts.some((e) => dir.endsWith(e))) out.push(dir); return out; }
  for (const e of readdirSync(dir)) {
    if (SKIP_DIRS.has(e)) continue;
    walk(join(dir, e), exts, out);
  }
  return out;
}

export function rel(root, file) { return relative(root, file).split("\\").join("/"); }

/* Exceptions: one file per site (language-exceptions.json in the site root),
   or the kit's own checks/exceptions.json when checking the kit itself.
   Entry: { id, check, path (glob over the target-relative path), reason, reviewDate }.
   An entry with a past reviewDate does not suppress anything — it is itself
   reported, so exceptions cannot quietly become permanent. */
export function loadExceptions(target, kitChecksDir) {
  const candidates = [join(target, "language-exceptions.json"), join(kitChecksDir, "exceptions.json")];
  for (const f of candidates) {
    if (existsSync(f)) {
      try { return { file: f, entries: JSON.parse(readFileSync(f, "utf8")).exceptions || [] }; }
      catch (e) { return { file: f, entries: [], error: `${f} is not valid JSON — ${e.message}` }; }
    }
  }
  return { file: null, entries: [] };
}

export function globMatch(glob, path) {
  const re = new RegExp("^" + glob.split("**").map((part) =>
    part.split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")
  ).join(".*") + "$");
  return re.test(path);
}

export function isExcepted(exceptions, checkId, relPath, today) {
  return exceptions.some((e) => e.check === checkId && e.reviewDate >= today && globMatch(e.path, relPath));
}

export function expiredExceptions(exceptions, today) {
  return exceptions.filter((e) => e.reviewDate < today);
}

export function today() { return new Date().toISOString().slice(0, 10); }

export function report(checkName, target, checkedCount, findings, notes = []) {
  console.log(`${checkName}: checked ${checkedCount} file(s) in ${target}.`);
  for (const n of notes) console.log(`  note: ${n}`);
  if (findings.length) {
    console.log(`FINDINGS (${findings.length}) — reported, not blocking:`);
    findings.forEach((f) => console.log("  - " + f));
  } else console.log("No findings.");
}
