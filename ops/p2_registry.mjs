/* Is the field registry really the only place a field is defined?
 *
 * The phase's binding line is that adding a field to the registry makes it appear in the
 * template, the parser, the add-a-person form and the profile with no other edit. This
 * proves it four ways, and the third one actually adds a field and looks.
 *
 * It also holds the two halves together: the client carries a generated copy of the registry
 * so demo mode can answer, and a copy is a thing that drifts unless something compares it.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const { APP_JS: APP } = await import("./where.mjs");

const { FIELDS, templateCsv, fieldForHeader } = await import("../netlify/lib/fields.mjs");
const app = fs.readFileSync(APP, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe field registry is the only place a field is defined\n${"=".repeat(62)}`);
console.log(`  ${FIELDS.length} fields · ${FIELDS.filter((f) => f.profile !== false).length} shown on a profile · ${FIELDS.filter((f) => f.core).length} identity fields\n`);

/* ---- 1. the client's copy is derived from the server's, exactly ---- */

const expected = FIELDS.map((f) => ({
  key: f.key, label: f.label, type: f.type || "text",
  required: !!f.required, core: !!f.core, profile: f.profile !== false,
  tone: f.tone || "info", aliases: f.aliases || [], takes: f.takes || "",
  /* A training-typed field carries the requirement it fills in, so the site knows which
     training a roster column is about. */
  ...(f.requirement ? { requirement: f.requirement } : {}),
  /* A field with a list carries how closed it is and its built-in answers, so an editor can
     draw it in demo mode without asking the backend. */
  ...(f.pick ? { pick: f.pick, choices: f.choices || [] } : {}),
}));

const m = /var FIELD_REGISTRY = \{\s*fields: (\[[\s\S]*?\n\s*\]),\s*templateCsv: ("(?:[^"\\]|\\.)*")\s*\};/.exec(app);
check("the site carries a copy of the registry it can answer from in demo mode", !!m);
if (m) {
  let clientFields = null, clientTemplate = null;
  try { clientFields = JSON.parse(m[1]); clientTemplate = JSON.parse(m[2]); } catch (e) { /* reported below */ }
  check("that copy is identical to the backend's, field for field",
    JSON.stringify(clientFields) === JSON.stringify(expected),
    clientFields
      ? `first difference: ${firstDiff(clientFields, expected)}`
      : "the copy could not be read as data");
  check("its template is identical to the backend's", clientTemplate === templateCsv());
}

function firstDiff(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) {
      return `entry ${i}: site has ${JSON.stringify((a[i] || {}).key)}, backend has ${JSON.stringify((b[i] || {}).key)}`;
    }
  }
  return "none";
}

/* ---- 2. every field reaches the template and the parser ---- */

const header = templateCsv().split("\n")[0].split(",");
const missingFromTemplate = FIELDS.filter((f) => !header.includes(f.label)).map((f) => f.key);
check("every field is a column in the downloadable template",
  missingFromTemplate.length === 0, missingFromTemplate.join(", "));

const unmatched = [];
for (const f of FIELDS) {
  for (const name of [f.key, f.label, ...(f.aliases || [])]) {
    const hit = fieldForHeader(name);
    if (!hit || hit.key !== f.key) unmatched.push(`${f.key} <- ${JSON.stringify(name)}`);
  }
}
check("the parser accepts every field's own name and every alias it advertises",
  unmatched.length === 0, unmatched.slice(0, 6).join("; "));

const templateRoundTrip = header.every((h) => fieldForHeader(h));
check("every column of the template is understood by the parser — the template imports cleanly",
  templateRoundTrip);

/* ---- 3. add a field, and look ---- */

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bsi-registry-"));
const LIB = path.join(ROOT, "netlify", "lib");
const src = fs.readFileSync(path.join(LIB, "fields.mjs"), "utf8");
const added = `  { key: "busPass", label: "Bus pass", type: "text", tone: "you",
    aliases: ["metro pass", "transit"], takes: "Whether they have one." },\n];`;
/* RIG-DEAD-2, 29 August 2026 — THE COPY HAS TO BE ABLE TO IMPORT WHAT THE ORIGINAL IMPORTS.
   This wrote fields.mjs into an empty directory and imported it. The day that file gained
   `import { spillRoleFromWord } from "./store.mjs"` the import resolved to a path in the temp
   directory that does not exist, and this check died at the case below with
   ERR_MODULE_NOT_FOUND — printing no FAIL line, so ops/check.mjs read the crash as `ok` and
   tier 1 stayed green over a check that had not run at all. Both halves of that are fixed;
   check.mjs now treats a non-zero exit as not clean.
   EVERY RELATIVE IMPORT IS POINTED AT THE REAL LIBRARY, rather than copying the named files
   beside it. A list of files to copy is a list somebody has to maintain, and the failure when
   they do not is this one again; a rewrite needs no list, and it resolves transitively —
   store.mjs is loaded from its own directory, so its own imports resolve normally.
   WHAT THE COPY STILL PROVES IS UNCHANGED: fields.mjs is the ONLY file edited, and the four
   consumers below pick the new field up with no other edit. */
const rewired = src.replace(/(\bfrom\s*)(["'])\.\/([^"']+)\2/g,
  (_m, kw, q, rel) => `${kw}${q}${url.pathToFileURL(path.join(LIB, rel)).href}${q}`);
check("the registry's own imports could be pointed at the real library for the copy below",
  rewired !== src || !/\bfrom\s*["']\.\//.test(src),
  "fields.mjs has a relative import this check does not know how to rewrite");
fs.writeFileSync(path.join(tmp, "fields.mjs"), rewired.replace(/\n\];/, "\n" + added));

const extended = await import(url.pathToFileURL(path.join(tmp, "fields.mjs")).href);
check("adding one field to the registry puts it in the template with no other edit",
  extended.templateCsv().split("\n")[0].split(",").includes("Bus pass"));
check("…and the parser understands it, and its aliases, with no other edit",
  !!extended.fieldForHeader("Bus pass") && !!extended.fieldForHeader("metro pass")
    && extended.fieldForHeader("transit").key === "busPass");
check("…and it is marked to show on a profile, which is what the account page reads",
  extended.PROFILE_FIELDS.some((f) => f.key === "busPass"));
check("…and it lands in a one-person form row, which is what the add-a-person form posts",
  extended.rowToCsv({ username: "x@wisc.edu", busPass: "yes" }).split("\n")[1].split(",").includes("yes"));
fs.rmSync(tmp, { recursive: true, force: true });

/* ---- 4. the lists it replaced are actually gone ---- */

const ghosts = [
  ["a second template header in the import screen", /var HEAD = \[edt\("app:adminImport:email"/],
  ["hand-written column documentation", /var CSV_DOC = \[/],
  ["a hand-written profile field list", /\[edt\("app:account:internal-title", "Internal title"\), p\.internalTitle\]/],
];
for (const [what, re] of ghosts) {
  check(`the old ${what} is gone`, !re.test(app));
}

/* ---- 5. the form and the profile both generate from it ---- */

check("the add-a-person form builds its inputs from the registry", /regFields\("core"\)/.test(app) && /regFields\("profile"\)/.test(app));
check("the account page builds its rows from the registry", /var fields = regFields\("profile"\)\.map/.test(app));
check("the import screen builds its column guide from the registry", /var cols = regFields\("all"\);/.test(app));
check("the one-person form posts through the CSV parser, not beside it",
  /function oneRowCsv\(values\)/.test(app) && /api\("adminImportPeople", \{ csv: csv, apply: false, createOnly: true \}, previewOwns\)/.test(app));

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
