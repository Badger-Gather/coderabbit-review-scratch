#!/usr/bin/env node
/* seed_modules.mjs — empty the content out of repo/modules/*.json, keep the shape.
 *
 * WHY THIS AND NOT BLANK FILES. Each module JSON is two things wearing one coat: the
 * page's own wording (title, note, button labels, empty-state text) and the
 * organisation's data (the referral records, the compliance modules, the privacy
 * sections). Blanking the file breaks the page; keeping the file ships another
 * organisation's rules under your name. So this empties the DATA arrays and leaves the
 * wording, which fork.mjs then renames.
 *
 * Measured 16 September 2026: resources.json, compliance.json, legal.json,
 * link-registry.json, phishing.json and skills-guide.json hold 2,331 of the 3,918
 * Badger-term hits in the shipped tree. Emptying them is the single biggest move a
 * fork makes.
 *
 * Usage:  node starter-kit/scripts/seed_modules.mjs <tree-root> [--place-off] [--dry]
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = process.argv[2];
if (!ROOT) { console.log("P0  give me a tree root: node seed_modules.mjs <tree-root>"); process.exit(0); }
const DRY = process.argv.includes("--dry");
const PLACE_OFF = process.argv.includes("--place-off");
const MODS = join(ROOT, "repo/modules");

/* key = module file. `empty` = the keys holding the organisation's own data.
   `owed` = what the new organisation has to supply before the page is honest. */
const SPEC = {
  "resources.json":     { empty: ["items", "featured"],
    owed: "the referral list. Badger's held 304 records, 278 of them local to one city." },
  "compliance.json":    { empty: ["modules"],
    owed: "your own compliance modules. Badger's were UW segregated-fee employment rules and ASM/SSFC grant conditions — another organisation's rules are different rules." },
  "legal.json":         { empty: ["sections", "terms", "access"],
    owed: "a privacy notice, terms and an accessibility statement for your jurisdiction. The page is gated on acceptance, so this one blocks sign-in." },
  "ai-policy.json":     { empty: ["sections", "terms"], owed: "an AI-use policy, or delete the module." },
  "spill-ai-policy.json": { empty: ["sections", "terms"], owed: "delete unless you have a sub-unit that needs its own policy." },
  "contacts.json":      { empty: ["contacts"], owed: "who to contact for what. Names arrive by roster upload, not here." },
  "links.json":         { empty: ["items"], owed: "the links your members actually use." },
  "link-registry.json": { empty: ["items", "links", "entries"], owed: "every outbound address the site is allowed to name." },
  "initiatives.json":   { empty: ["items"], owed: "your programmes, or delete the module." },
  "workshops.json":     { empty: ["items"], owed: "your workshop catalogue, or delete the module." },
  "jobaids.json":       { empty: ["aids"], owed: "your job aids." },
  "training.json":      { empty: ["requirements"], owed: "what each member must complete, and by when." },
  "report.json":        { empty: ["steps", "areas"], owed: "your concern-reporting route. This one is a safety path — leaving it empty is a real gap." },
  "help.json":          { empty: ["sections", "admin"], owed: "your own help copy." },
  "changelog.json":     { empty: ["entries", "releases", "items"], owed: "nothing — it starts empty and fills as you ship." },
  "shoutouts.json":     { empty: [], owed: "nothing — it is already an empty shell." },
  "registry.json":      { empty: ["gallery"], owed: "the unit list comes from org.config.json; modules and gallery are yours." },
  "phishing.json":      { empty: ["items", "rounds", "scenarios", "modules"], owed: "phishing examples using YOUR domains. Badger's name badgersupports.org in every lure." },
  "skills-guide.json":  { empty: ["items", "sections", "modules", "lessons"], owed: "your own tool guide, or delete the module. Badger's is screenshots of one organisation's Canva." },
  "competencies.json":  { empty: [], owed: "nothing — generic peer-support competency content, only 7 org references. Read it before you keep it." },
  "search-vocabulary.json": { empty: [], owed: "nothing — zero org references. Keep." },
  "design-system.json": { empty: [], owed: "nothing — token documentation. Keep." },
  "campus-map.json":    { empty: "*", owed: "an OpenStreetMap extract for your city, built by ops/build_campus_map.mjs. Only when place.enabled is true." },
};

const emptyLike = (v) => Array.isArray(v) ? [] : (v && typeof v === "object" ? {} : v);
const report = [];

for (const [file, spec] of Object.entries(SPEC)) {
  const p = join(MODS, file);
  if (!existsSync(p)) { report.push([file, "absent", "—", spec.owed]); continue; }
  const before = readFileSync(p, "utf8");
  let doc;
  try { doc = JSON.parse(before); } catch (e) {
    report.push([file, "UNPARSEABLE", e.message.slice(0, 40), spec.owed]); continue;
  }

  if (file === "campus-map.json" && !PLACE_OFF) {
    report.push([file, "kept, place.enabled is true", "—", spec.owed]); continue;
  }
  /* Nothing to empty means nothing to rewrite. Re-serialising a file just to add a marker
     changes its bytes for no reason and puts a false line in the fork's first diff. */
  if (Array.isArray(spec.empty) && spec.empty.length === 0) {
    report.push([file, "kept whole, no org data in it", "—", spec.owed]); continue;
  }

  let removed = 0, touched = [];
  if (spec.empty === "*") {
    for (const k of Object.keys(doc)) {
      if (Array.isArray(doc[k]) && doc[k].length) { removed += doc[k].length; touched.push(k); doc[k] = []; }
    }
  } else {
    for (const k of spec.empty) {
      if (!(k in doc)) continue;
      const v = doc[k];
      removed += Array.isArray(v) ? v.length : (v && typeof v === "object" ? Object.keys(v).length : 0);
      touched.push(k);
      doc[k] = emptyLike(v);
    }
  }
  /* THE MARKER CARRIES NO FILE PATHS. build_public.mjs refuses to publish a shipped file
     that names a build-rig filename, and it is right to: the browser has no business
     learning the layout of the rig. The detail goes to CONTENT-OWED.md instead. */
  doc._seeded = "emptied for a new organisation — see CONTENT-OWED.md";

  const after = JSON.stringify(doc, null, 2) + "\n";
  if (!DRY) writeFileSync(p, after);
  const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0) + "KB";
  report.push([file, `${removed} row(s) out of ${touched.join("+") || "nothing"}`,
               `${kb(before)} -> ${kb(after)}`, spec.owed]);
}

console.log(`seed_modules — ${MODS}${DRY ? "   (DRY RUN, nothing written)" : ""}`);
console.log(`place.enabled is ${PLACE_OFF ? "false" : "true"}\n`);
const w = Math.max(...report.map((r) => r[0].length));
for (const [f, what, size] of report) console.log(`  ${f.padEnd(w)}  ${String(size).padEnd(16)}  ${what}`);
console.log(`\nWHAT EACH ONE NOW OWES THE NEW ORGANISATION`);
for (const [f, , , owed] of report) console.log(`  ${f}\n      ${owed}`);

/* The list has to survive the session that made it, so it is written down rather than
   printed. It goes at the tree root, not inside repo/, because everything inside repo/ is
   published and this is a note to the people building the site. */
if (!DRY) {
  const lines = [
    "# Content this fork still owes",
    "",
    "Every file below was emptied of the previous organisation's content and keeps its shape.",
    'Each one carries a `"_seeded"` key, so `grep -l \'"_seeded"\' repo/modules/*.json` lists',
    "what is still outstanding. Delete a file's `_seeded` key when you have filled it.",
    "",
  ];
  for (const [f, what, , owed] of report) {
    if (String(what).startsWith("kept")) continue;
    lines.push(`## repo/modules/${f}`, "", owed, "");
  }
  writeFileSync(join(ROOT, "CONTENT-OWED.md"), lines.join("\n"));
  console.log(`\nWritten: CONTENT-OWED.md at the tree root.`);
}
