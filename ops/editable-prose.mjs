#!/usr/bin/env node
/* The server-prose half of the editability guard (3 December 2026, the owner's direction:
 * "be sure to prevent this from happening again"). The crawl (ops/editable.mjs) sees only
 * words a page renders, and it classes a stored summary as data — which is how the match
 * summary an offer carries came to be built from literal copies of the coord.match.why*
 * sentences inside netlify/lib/domain/assignments.mjs without the audit seeing it. This
 * scan reads the server code itself (every .mjs under netlify/) and reports prose literals:
 * strings that read as written English sentences — at least 20 characters, at least three
 * words, and sentence-like (a capitalised word and sentence punctuation, or a template
 * whose static parts read that way). Prose in server code is either website text that
 * belongs in the copy registry, or it belongs on this scan's allowance list
 * (ops/editable-prose-allowances.json) with its reason written beside it: an error
 * fallback for the log and the API's generic answer (SpillError messages — the portal
 * shows its own keyed words for those), a string a test or a rule pins, a mail or record
 * format, and the like.
 *
 * What it deliberately does not match: strings on the error channels (anything thrown,
 * anything passed to console.*, and the detail after a dotted code in an error call —
 * the codebase's error words, which the portal replaces with its own keyed words), SQL
 * and other code-shaped strings, header token lists, registry keys and other dotted
 * identifiers, addresses and URLs, strings under the length floor, and anything already
 * listed in the allowance file. What can still slip
 * through, stated plainly: prose assembled from pieces each shorter than the floor, prose
 * built by joining or transforming other strings at run time, and prose in files outside
 * netlify/ (the browser's own hard-coded words are the crawl's ground, not this scan's).
 *
 * Report only — it never blocks a publish or a landing (owner ruling, 3 December 2026).
 * Run it directly (node ops/editable-prose.mjs) to see the findings on their own;
 * npm run check runs it as part of its editability step. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import * as acorn from "acorn";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const ALLOWANCES_PATH = path.join(ROOT, "ops/editable-prose-allowances.json");

const MIN_CHARS = 20;
const MIN_WORDS = 3;
const KEY_SHAPED = /^[a-z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const CODE_SHAPED = /(SELECT |INSERT INTO|UPDATE |DELETE FROM|CREATE TABLE|ALTER TABLE|=>|::|\bfunction\b|\breturn\b|\$\{|<%|%>|\\n|^\s*(GET|POST|PUT|DELETE) )|\b(to_char|to_date|coalesce|array_agg|jsonb?_agg)\s*\(|'\d{4}-\d{2}-\d{2}'|\bAS\s+"|->|NOW\(\)/i;
const ADDRESS_SHAPED = /@|https?:\/\/|www\./;
const TOKEN_LIST = /^[a-z][a-z0-9-]*(=[a-z0-9]+)?(, [a-z][a-z0-9-]*(=[a-z0-9]+)?)+$/;   // a header value: "public, max-age=60, stale-while-revalidate=300"

function sentenceLike(s) {
  const words = s.split(/\s+/).filter(Boolean);
  if (s.length < MIN_CHARS || words.length < MIN_WORDS) return false;
  if (KEY_SHAPED.test(s.trim())) return false;
  if (CODE_SHAPED.test(s)) return false;
  if (ADDRESS_SHAPED.test(s)) return false;
  if (TOKEN_LIST.test(s.trim())) return false;
  /* A sentence: it opens (after any quote or bracket) on a capital or a placeholder-free
   * plain word, and it carries sentence punctuation — its own full stop, or the shape of
   * one clause of a longer sentence (a comma or colon mid-string with a stop or a
   * lowercase run after it). */
  const hasStop = /[.!?](\s|$|["')\]])/.test(s) || /[.!?]$/.test(s.trim());
  const clause = /[,;:]\s+[a-z]/.test(s) && /[a-z]{3,}/.test(s);
  return hasStop || clause;
}

/* The channels whose words are never website text, recognised mechanically:
 * — anything thrown (an Error, a SpillError, or a helper's result being thrown): an
 *   error's words are the log's and the API's fallback; the portal answers an error
 *   with its own keyed words and never renders the thrown text;
 * — anything passed to console.* (log output);
 * — the arguments after a dotted code in a call whose first argument is one
 *   (bad("central.expired", "…"), new SpillError("code", "…")): an error's detail. */
function* literals(node, skip = false) {
  if (!node || typeof node.type !== "string") return;
  let inner = skip;
  if (node.type === "ThrowStatement") inner = true;
  if (node.type === "CallExpression" || node.type === "NewExpression") {
    const callee = node.callee || {};
    const name = callee.type === "Identifier" ? callee.name : callee.type === "MemberExpression" && callee.object && callee.object.type === "Identifier" ? callee.object.name : "";
    if (name === "console" || /Error$/.test(name)) inner = true;
    const first = node.arguments && node.arguments[0];
    if (first && first.type === "Literal" && typeof first.value === "string" && KEY_SHAPED.test(first.value)) {
      yield { text: first.value, line: first.loc && first.loc.start.line, skip: true };
      for (const arg of node.arguments.slice(1)) yield* literals(arg, true);
      for (const key of Object.keys(node)) {
        if (key === "loc" || key === "range" || key === "arguments" || key === "callee") continue;
        const child = node[key];
        if (Array.isArray(child)) for (const c of child) yield* literals(c, inner);
        else if (child && typeof child === "object" && typeof child.type === "string") yield* literals(child, inner);
      }
      return;
    }
  }
  if (node.type === "Literal" && typeof node.value === "string") { yield { text: node.value, line: node.loc && node.loc.start.line, skip: inner }; return; }
  if (node.type === "TemplateLiteral") {
    const joined = node.quasis.map((q) => q.value.cooked || "").join(" ");
    yield { text: joined, line: node.loc && node.loc.start.line, skip: inner };
    for (const e of node.expressions) yield* literals(e, inner);
    return;
  }
  for (const key of Object.keys(node)) {
    if (key === "loc" || key === "range") continue;
    const child = node[key];
    if (Array.isArray(child)) for (const c of child) yield* literals(c, inner);
    else if (child && typeof child === "object" && typeof child.type === "string") yield* literals(child, inner);
  }
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", ".local"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".mjs")) out.push(p);
  }
  return out;
}

export function proseFindings(root = ROOT) {
  let allowances = [];
  try { allowances = JSON.parse(fs.readFileSync(path.join(root, "ops/editable-prose-allowances.json"), "utf8")); }
  catch { allowances = []; }
  const allowed = (file, text) => allowances.some((a) => a.file === file && text.includes(a.contains));
  const findings = [];
  for (const file of walk(path.join(root, "netlify"))) {
    const rel = path.relative(root, file);
    let ast;
    try { ast = acorn.parse(fs.readFileSync(file, "utf8"), { ecmaVersion: "latest", sourceType: "module", locations: true }); }
    catch { continue; }   // a file that does not parse is the syntax checks' finding, not this scan's
    for (const lit of literals(ast)) {
      if (lit.skip) continue;
      const s = lit.text.replace(/\s+/g, " ").trim();
      if (!sentenceLike(s)) continue;
      if (allowed(rel, s)) continue;
      findings.push(`${rel}:${lit.line}: prose literal not read from the copy registry and not on the allowance list: "${s.length > 140 ? `${s.slice(0, 137)}…` : s}"`);
    }
  }
  return findings;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const found = proseFindings();
  for (const f of found) console.log(`SERVER PROSE ${f}`);
  console.log(`editable-prose: ${found.length} finding(s)`);
}
