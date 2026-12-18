#!/usr/bin/env node
/* node ops/make-permanent.mjs <published.json> <NNN_name> — MAKE THE PUBLISHED WEBSITE TEXT THE SHIPPED TEXT.
 *
 * The owner, 16 October 2026: "call the database and make all of the edits permanent and reset the counter". What is
 * published in Website & email › Website text wins over the copy files ("a repo file is the floor, not the fact"). This
 * writes each published value into its copy file as the new default (site/shared/copy/*), word for word, so the file
 * is the fact again; and it writes a migration that, when a deploy applies it, publishes a version of the website text
 * without every published value that now equals its file. That empties "Live Text Differs from the Default" and each
 * Edited mark; the version number carries on, so Rollback keeps its history. A value someone publishes between this
 * run and that deploy differs from its file, so the migration leaves it alone.
 *
 * <published.json> is the live public bundle (GET https://badgerspill.org/api/public/bundle: { siteVersion, content })
 * or what Website & email › Copy Published Edits copies ({ site: { version, data }, ... }). Website text only: email
 * templates and forms are written by hand from the same copy (their files are objects, not one string per key).
 *
 * Read the output: every key is listed with the file it was written to; anything it could not write stops it before
 * a file changes. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const COPY = path.join(ROOT, "site", "shared", "copy");
const [input, name] = process.argv.slice(2);
if (!input || !/^\d{3}_[a-z0-9_]+$/.test(name || "")) {
  console.error("usage: node ops/make-permanent.mjs <published.json> <NNN_name>");
  process.exit(2);
}

const raw = JSON.parse(fs.readFileSync(input, "utf8"));
const published = raw.site ? raw.site.data : raw.content;
const version = raw.site ? raw.site.version : raw.siteVersion;
if (!published || typeof published !== "object") { console.error("no website text in", input); process.exit(2); }
const { FIELD_BY_KEY } = await import(url.pathToFileURL(path.join(ROOT, "site", "shared", "registry.mjs")));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* The end of the JavaScript expression starting at `i`: a string, or a bracketed array or object (strings inside
 * skipped), or a name. */
function exprEnd(src, i) {
  const q = src[i];
  if (q === "\"" || q === "'") { let j = i + 1; while (src[j] !== q) j += src[j] === "\\" ? 2 : 1; return j + 1; }
  if (q === "[" || q === "{") {
    let depth = 0, j = i;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === "\"" || c === "'" || c === "`") { j = exprEnd(src, j) - 1; continue; }
      if (c === "[" || c === "{") depth++;
      if (c === "]" || c === "}") { depth--; if (!depth) return j + 1; }
    }
  }
  const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
  return m ? i + m[0].length : -1;
}

/* A list of cards written as the copy files write them: one object a line, the keys in the order the old items had. */
function listLiteral(items, before) {
  const order = Array.isArray(before) && before[0] && typeof before[0] === "object" ? Object.keys(before[0]) : [];
  const line = (o) => {
    const keys = [...order.filter((k) => k in o), ...Object.keys(o).filter((k) => !order.includes(k))];
    return `  { ${keys.map((k) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${JSON.stringify(o[k])}`).join(", ")} },`;
  };
  return `[\n${items.map((o) => (o && typeof o === "object" && !Array.isArray(o) ? line(o) : `  ${JSON.stringify(o)},`)).join("\n")}\n]`;
}

const files = Object.fromEntries(fs.readdirSync(COPY).filter((f) => f.endsWith(".mjs")).map((f) => [f, fs.readFileSync(path.join(COPY, f), "utf8")]));
const edits = [];   // { file, start, end, text, key }
const baked = {};
const problems = [];
for (const [key, value] of Object.entries(published)) {
  const field = FIELD_BY_KEY[key];
  if (!field) { problems.push(`${key}: not in the registry (retired?) — left as it is`); continue; }
  baked[key] = value;
  if (same(field.default, value)) continue;
  const esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // T("key", …), P(…), S(…), R([…]) and ["key", …] carry the whole key; E("code", …) is "errors." + code.
  const re = key.startsWith("errors.")
    ? new RegExp(`(?:\\b[TPS]\\(|\\[)\\s*"${esc(key)}",\\s*|\\bE\\(\\s*"${esc(key.slice(7))}",\\s*`, "g")
    : new RegExp(`(?:\\b[TPS]\\(|\\[)\\s*"${esc(key)}",\\s*`, "g");
  const hits = Object.entries(files).flatMap(([f, src]) => [...src.matchAll(re)].map((m) => ({ f, at: m.index + m[0].length })));
  if (hits.length !== 1) { problems.push(`${key}: ${hits.length} definitions found`); continue; }
  const { f, at } = hits[0];
  const src = files[f];
  const end = exprEnd(src, at);
  const expr = src.slice(at, end);
  if (/^["']/.test(expr)) {
    if (typeof value !== "string") { problems.push(`${key}: the file has a string, published is ${typeof value}`); continue; }
    edits.push({ f, start: at, end, text: JSON.stringify(value), key });
  } else if (/^[A-Za-z_$]/.test(expr)) {
    // A constant: rewrite its definition (only when this key is its one user, so nothing else changes with it).
    const users = (src.match(new RegExp(`\\b${expr}\\b`, "g")) || []).length;
    const def = new RegExp(`\\bconst ${expr} = `).exec(src);
    if (!def || users !== 2) { problems.push(`${key}: its default ${expr} is shared or defined elsewhere`); continue; }
    const s = def.index + def[0].length;
    const e = exprEnd(src, s);
    const text = Array.isArray(value) ? listLiteral(value, field.default) : JSON.stringify(value);
    edits.push({ f, start: s, end: e, text, key });
  } else {
    problems.push(`${key}: its default is written as ${expr.slice(0, 40)}…, which this can't rewrite`);
  }
}
if (problems.filter((p) => !p.includes("left as it is")).length) {
  console.error(problems.join("\n"));
  console.error("\nNothing was written.");
  process.exit(1);
}

for (const [f, src] of Object.entries(files)) {
  const mine = edits.filter((e) => e.f === f).sort((a, b) => b.start - a.start);
  if (!mine.length) continue;
  let out = src;
  for (const e of mine) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  fs.writeFileSync(path.join(COPY, f), out);
  console.log(`${f}: ${mine.length} written — ${mine.map((e) => e.key).reverse().join(", ")}`);
}

// The migration: the published values that now equal their files, removed from the published website text.
const dir = path.join(ROOT, "netlify", "database", "migrations", name);
if (fs.existsSync(dir)) { console.error(`${name} exists already: never edit a migration`); process.exit(1); }
fs.mkdirSync(dir);
const json = JSON.stringify(baked);
if (json.includes("$baked$")) { console.error("the text holds the quote marker"); process.exit(1); }
fs.writeFileSync(path.join(dir, "migration.sql"), `-- Badger SPILL — the published website text made the shipped text, ${new Date().toLocaleDateString("en-CA")}.
--
-- The owner (16 October 2026): "call the database and make all of the edits permanent and reset the counter". The
-- ${Object.keys(baked).length} values published in Website & email › Website text (version ${version}, read from the live public bundle) are now
-- the copy files' defaults (ops/make-permanent.mjs wrote both). This publishes a new version of the website text without
-- every value that equals its file, so "Live Text Differs from the Default" and the Edited marks go to zero; the version
-- number carries on and Rollback keeps every earlier version. A value published after ${version} that differs from its
-- file stays. Nothing happens when nothing matches (a new database, or a second run). The shared draft is untouched.

DO $do$
DECLARE
  baked JSONB := $baked$${json}$baked$::jsonb;
  head_version INTEGER;
  current_data JSONB;
  kept JSONB;
BEGIN
  SELECT h.version, v.data INTO head_version, current_data
    FROM content_heads h JOIN content_versions v ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'site';
  IF head_version IS NULL THEN RETURN; END IF;
  SELECT COALESCE(jsonb_object_agg(e.key, e.value), '{}'::jsonb) INTO kept
    FROM jsonb_each(current_data) e WHERE NOT (baked ? e.key AND baked -> e.key = e.value);
  IF kept = current_data THEN RETURN; END IF;
  INSERT INTO content_versions (scope, version, data, source, based_on, note)
    VALUES ('site', head_version + 1, kept, 'publish', head_version, 'Published text made the shipped text (${name})');
  UPDATE content_heads SET version = head_version + 1, updated_by = NULL, updated_at = NOW() WHERE scope = 'site';
END
$do$;
`);
console.log(`\n${Object.keys(baked).length} published values; ${edits.length} written into the files, ${Object.keys(baked).length - edits.length} already the same.`);
console.log(`netlify/database/migrations/${name}/migration.sql written.`);
if (problems.length) console.log(problems.join("\n"));
