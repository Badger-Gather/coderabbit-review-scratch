#!/usr/bin/env node
/* build_resources.mjs — the Resource Finder's generator.
 *
 * Reads the Wellness & Support review CSV plus the verified additions file and writes
 * repo/modules/resources.json. Q12 session 1, 1 August 2026.
 *
 * THE CSV IS NOT IN GIT. docs/sources/resource-finder-v5/bss-resource-finder-v5.csv is
 * gitignored — it is the W&S review sheet as exported, working columns and all — so a clean
 * clone does not have it and this build cannot run there until it is fetched from the shared
 * drive or another checkout. The read below says exactly that and stops (SWP-30), rather
 * than dying inside readFileSync with a stack that names no remedy.
 *
 * WHY A GENERATOR AND NOT A HAND-EDITED JSON. Three of the eight `hide` rows in the CSV name
 * real people. A render-time filter would leave them sitting in a file that goes public, so the
 * strip happens HERE and the assertion is against the built file, never against the DOM.
 *
 * THE ADDRESS MANIFEST (ops/resource-addresses.json) is the other half of this. The generated
 * file carries ~40 published organisational inboxes. `gates/portready.mjs` is right to flag an
 * undeclared address, and hardcoding an allowlist is the exact defect class RUN.md records. So
 * the generator declares what it wrote and the gate derives from that. An address in repo/ that
 * this file did not write still fires.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.env.BSI_ROOT || process.cwd();
const SRC = path.join(ROOT, "docs/sources/resource-finder-v5");
const CSV = path.join(SRC, "bss-resource-finder-v5.csv");
const ADDITIONS = path.join(SRC, "additions-20260801.jsonl");
const OUT = path.join(ROOT, "repo/modules/resources.json");
const MANIFEST = path.join(ROOT, "ops/resource-addresses.json");

/* Internal columns. Working notes for the people who built the spreadsheet; nothing a member
   reads, and several would be actively misleading in public (confidence scores, duplicate
   reasons, why a row was hidden). */
const DROP_COLUMNS = new Set(["field_sources", "notes_for_owner", "confidence", "duplicate_group",
  "duplicate_reason", "changed_from_existing", "tag_basis", "search_text", "search_index_text_v2",
  "sources", "what_source", "what_mode", "criteria", "search_terms", "result_kind",
  "visibility_reason", "urgent_override"]);

/* THE UNIVERSITY'S OWN WORDS, not friendlier ones. Nicholas, 1 August 2026: "terms that
   students don't commonly run into like Getting Around should be Transportations ... try to see
   how UW-Madison tradiationally labels them, we have steered way too far from how a formal
   professional intranet shoudl look like."

   Every label below was read off a live UW-Madison page that day and the source is named beside
   it, so the next session can re-check rather than trust this comment. THE IDS DO NOT CHANGE:
   they are in the data, in the addresses, in the colour map and in three hundred rows of
   tagging, and renaming one is the same defect as renaming a contact id.

   The warmth is not what was wrong. INVENTED VOCABULARY was: "Getting Around" is friendly and
   it is also a phrase no UW page uses, so a student who knows "Transportation Services" has to
   translate. Guidance copy inside a training module stays warm; a LABEL is the university's
   word. */
const NEED_LABELS = {
  mental_emotional_health: "Mental Health & Wellbeing",   /* UHS nav: Mental Health */
  food_essential_needs: "Basic Needs",                    /* Basic Needs Student Support */
  academic_learning: "Academic Support",                  /* Learning Support at UW-Madison */
  identity_belonging: "Community & Involvement",          /* Office for Student Organizations, Leadership & Involvement */
  financial_support: "Financial Support",                 /* Office of Student Financial Aid */
  physical_health: "Physical Health",                     /* Basic Needs: Physical & Mental Health */
  housing: "Housing",                                     /* Basic Needs category list */
  safety_survivor_support: "Safety & Survivor Support",   /* UHS nav: Survivor Services, Prevention */
  career_employment: "Career & Employment",               /* Basic Needs: Student Employment; SuccessWorks */
  navigation_general: "Student Assistance",               /* Office of Student Assistance and Support */
  disability_access: "Disability & Accessibility",        /* McBurney Disability Resource Center */
  legal_rights: "Legal Services",                         /* Student Legal Services */
  parenting_child_care: "Child & Family Care",            /* Office of Child Care and Family Resources */
  technology_access: "Technology",                        /* Basic Needs: Internet & Technology; DoIT */
  transportation: "Transportation",                       /* Transportation Services - HIS OWN EXAMPLE */
  research_creation: "Research & Creative Work",          /* Undergraduate Research Scholars; Arts Institute */
};

/* Order matters: this is the order the need buttons appear in, and it is deliberate. What a
   peer supporter reaches for most often comes first, not alphabetical order. */
const NEED_ORDER = ["mental_emotional_health", "food_essential_needs", "housing",
  "safety_survivor_support", "financial_support", "physical_health", "academic_learning",
  "identity_belonging", "navigation_general", "career_employment", "parenting_child_care",
  "legal_rights", "disability_access", "technology_access", "transportation", "research_creation"];

function parseCSV(text) {
  const rows = []; let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.filter(r => r.length > 1).map(r => {
    const o = {}; head.forEach((h, i) => { o[h] = (r[i] || "").trim(); }); return o;
  });
}

const list = v => (v || "").replace(/;/g, "|").split("|").map(s => s.trim()).filter(Boolean);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/* Every field that is empty is dropped rather than shipped as "". An empty string in the data
   is indistinguishable from a fact at render time, and rule "nothing is inferred" means an
   absent field must stay visibly absent. */
function compact(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v) && !v.length) continue;
    out[k] = v;
  }
  return out;
}

const FAILURES = [];
const fail = m => FAILURES.push(m);

// ---------------------------------------------------------------- read the spreadsheet
if (!fs.existsSync(CSV)) {
  console.error("Cannot build the resource list: " + path.relative(ROOT, CSV) + " is missing from this checkout — it is gitignored, so take it from the shared drive or another checkout, put it there, and run this again.");
  process.exit(1);
}
const raw = parseCSV(fs.readFileSync(CSV, "utf8"));
const stripped = raw.filter(r => r.default_visibility === "hide").map(r => r.id);
const visible = raw.filter(r => r.default_visibility !== "hide");

const CONFIG = JSON.parse(fs.readFileSync(path.join(SRC, "bss-resource-finder-v5-search-config.json"), "utf8"));

function fromCSV(r) {
  const cats = list(r.need_category_tags);
  const primary = r.primary_need_category || cats[0] || "navigation_general";
  return compact({
    id: r.id,
    name: r.display_name || r.name,
    aka: r.also_known_as,
    what: r.student_summary,
    long: r.what_long,
    best: r.best_for,
    limits: r.limitations,
    step: r.next_step,
    actLabel: r.primary_action_label,
    actChan: r.primary_action_channel,
    actUrl: r.primary_action_url,
    url: r.url,
    book: r.booking_url,
    phone: r.phone,
    text: r.text_line,
    email: r.email,
    where: [r.where, r.room].filter(Boolean).join(", "),
    hours: r.hours,
    afterHours: r.after_hours,
    eligibility: r.eligibility,
    cost: r.cost_group || "unknown",
    costNote: r.cost,
    cat: primary,
    cats: cats.length ? cats : [primary],
    modality: list(r.modality),
    access: list(r.access_tags),
    audience: list(r.audience_tags),
    avail: list(r.availability_tags),
    types: list(r.resource_type_tags),
    life: list(r.life_situation_tags),
    campus: r.campus || "on_campus",
    ours: r.ours === "yes" ? 1 : undefined,
    urgent: r.urgent === "yes" ? 1 : undefined,
    verified: r.verified_on,
    rank: r.search_rank_prior ? Number(r.search_rank_prior) : undefined,
    terms: [...list(r.search_boost_terms), ...list(r.search_intents)].join("|"),
    dep: r.default_visibility === "deprioritize" ? 1 : undefined,
    languages: r.languages,
    accessibility: r.accessibility,
  });
}

// ---------------------------------------------------------------- read the additions
let additions = [];
if (fs.existsSync(ADDITIONS)) {
  additions = fs.readFileSync(ADDITIONS, "utf8").split("\n").filter(l => l.trim())
    .map(l => JSON.parse(l));
}

function fromAddition(a) {
  const cat = a.need_category;
  return compact({
    id: slug(a.display_name),
    name: a.display_name,
    what: a.student_summary,
    best: a.best_for,
    limits: a.limitations,
    step: a.next_step,
    actLabel: a.primary_action_label,
    actChan: a.primary_action_channel,
    actUrl: a.primary_action_url,
    url: a.url,
    phone: a.phone,
    email: a.email,
    where: a.where,
    cost: a.cost_group || "unknown",
    cat,
    cats: [cat],
    modality: list(a.modality),
    audience: list(a.audience_tags),
    avail: list(a.availability),
    campus: a.campus || "on_campus",
    topic: a.topic,
    /* Search terms are DERIVED from what the entry already says, never hand-listed. best_for
       is written in the words somebody would actually type ("coming alone when you do not know
       anyone"), which is exactly what a searcher gives us, and limitations carries the words
       that disqualify. A second hand-maintained list is the defect class this repo has been
       bitten by four times. */
    terms: [a.best_for, a.topic, a.limitations].filter(Boolean).join(" | "),
    verified: "2026-08-01",
    added: 1,
  });
}

const items = [...visible.map(fromCSV), ...additions.map(fromAddition)];

// ---------------------------------------------------------------- the eight fail conditions
// 1 — the config's version and the data's version must agree.
const dataVersions = new Set(raw.map(r => r.search_version).filter(Boolean));
if (dataVersions.size !== 1 || !dataVersions.has(CONFIG.version)) {
  fail(`search_version ${[...dataVersions].join(",")} does not match config version ${CONFIG.version}`);
}
// 2 — no duplicate ids. Ids are permanent; bookmarks and overrides key to them.
const seen = new Map();
for (const it of items) {
  if (seen.has(it.id)) fail(`duplicate id: ${it.id} (${seen.get(it.id)} and ${it.name})`);
  seen.set(it.id, it.name);
}
// 3 — every urgent rule must resolve to a record that actually shipped.
for (const rule of (CONFIG.urgent_rules || [])) {
  const target = rule.resource_id || rule.result_id || rule.id;
  if (target && !seen.has(target)) fail(`urgent rule points at a missing or stripped record: ${target}`);
}
// 4 — a visible row with no primary action is a card with nothing to do on it.
for (const it of items) if (!it.actUrl) fail(`no primary action: ${it.id}`);
// 5 — no plain http. 6 — no tracking parameters.
const TRACKERS = /[?&](utm_|fbclid|gclid|mc_cid|mc_eid|ref=|source=)/i;
for (const it of items) {
  for (const key of ["url", "actUrl", "book"]) {
    const u = it[key]; if (!u) continue;
    if (/^http:\/\//i.test(u)) fail(`non-HTTPS url on ${it.id}: ${u}`);
    if (TRACKERS.test(u)) fail(`tracking parameter on ${it.id}: ${u}`);
  }
}
// 7 — none of the stripped ids may appear in the output. Asserted against the BUILT data.
for (const id of stripped) if (seen.has(id)) fail(`stripped record present in output: ${id}`);
// 8 — every item carries a need category the finder can group it under.
for (const it of items) if (!NEED_LABELS[it.cat]) fail(`unknown need category on ${it.id}: ${it.cat}`);

if (FAILURES.length) {
  console.error("build_resources: REFUSING TO WRITE — " + FAILURES.length + " problem(s)");
  FAILURES.forEach(f => console.error("  - " + f));
  process.exit(1);
}

// ---------------------------------------------------------------- facets
function facet(key, arrayField) {
  const c = new Map();
  for (const it of items) {
    const vals = arrayField ? (it[key] || []) : [it[key]];
    if (!vals.length || (vals.length === 1 && !vals[0])) { c.set("__none", (c.get("__none") || 0) + 1); continue; }
    for (const v of vals) c.set(v, (c.get(v) || 0) + 1);
  }
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
}

const needs = NEED_ORDER.filter(id => items.some(it => (it.cats || []).includes(id)))
  .map(id => ({ id, label: NEED_LABELS[id], n: items.filter(it => (it.cats || []).includes(id)).length }));

/* ---------------------------------------------------------------- the overlay (CAT-1, 4 October 2026)
   WHAT THE SHIPPED CATALOG HOLDS THAT THE SPREADSHEET DOES NOT. Until 4 October 2026 this file wrote a
   catalog the committed repo/modules/resources.json had moved past: every resource's topic tags (the
   10 August search work), its search phrases and a handful of wording edits (the 28 August
   database-to-git apply) and the directorate featured lists (15 August) were written into the built
   file by other tools, so a rebuild would have deleted them, and a correction made at the source could
   not ship without that loss. They are inputs now: catalog-overlay.json beside the spreadsheet, laid
   over what is built. An item field it names replaces the built value in place, or joins the end of
   the item; a top-level field replaces in place, or joins just before `items`. A resource it names
   that the build did not produce stops the build. Proved on 4 October 2026: a rebuild before any
   correction, then the fold (which regenerates each resource's `terms` from its tags), reproduced the
   committed file byte for byte. Edit a tag, a search phrase or one of those sentences in the overlay,
   then rebuild — never in resources.json. */
const OVERLAY_FILE = path.join(SRC, "catalog-overlay.json");
const overlay = fs.existsSync(OVERLAY_FILE) ? JSON.parse(fs.readFileSync(OVERLAY_FILE, "utf8")) : { top: {}, items: {} };
const builtIds = new Set(items.map((it) => it.id));
for (const id of Object.keys(overlay.items || {})) {
  if (!builtIds.has(id)) throw new Error(`build_resources: catalog-overlay.json names "${id}", which this build did not produce`);
}
for (const it of items) Object.assign(it, (overlay.items || {})[it.id] || {});

const head = {
  title: "Resources",
  note: "Somewhere to send someone when they need more than a listening ear. Start with what they need, or type what is going on. The urgent numbers stay at the top and no filter removes them.",
  reviewNote: "Contact admin@badgersupports.org for updates or changes.",
  scopeNote: "Details change. Check the official page before relying on hours, availability or who can use it.",
  provenance: {
    source: "Wellness & Support resource review, v5",
    owner: "Wellness & Support",
    imported: "2026-07-28",
    extended: "2026-08-01",
    fromSpreadsheet: visible.length,
    added: additions.length,
    note: "",
  },
  verifiedNote: "",
  needs,
  facets: {
    cost: facet("cost", false),
    modality: facet("modality", true),
    access: facet("access", true),
    audience: facet("audience", true),
    avail: facet("avail", true),
    campus: facet("campus", false),
  },
};
for (const [k, v] of Object.entries(overlay.top || {})) head[k] = v;
const out = { ...head, items };

/* In the fold's own format (repo/scripts/fold_preview.py derive_terms: indent 1, a closing newline), so
   a rebuild that changes nothing reads as nothing changed. */
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");

// ---------------------------------------------------------------- the address manifest
const addresses = new Set();
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
for (const m of JSON.stringify(items).matchAll(EMAIL)) addresses.add(m[0].toLowerCase());
fs.writeFileSync(MANIFEST, JSON.stringify({
  note: "Published organisational inboxes written into repo/modules/resources.json by ops/build_resources.mjs. gates/portready.mjs reads this as a declared source. An address in repo/ that is NOT here and not otherwise declared still fires — this narrows the gate, it does not switch it off.",
  generated: "2026-08-01",
  source: "docs/sources/resource-finder-v5/",
  addresses: [...addresses].sort(),
}, null, 1));

const bytes = fs.statSync(OUT).size;
console.log(`build_resources: ${items.length} resources (${visible.length} from the spreadsheet, ` +
  `${additions.length} added), ${stripped.length} stripped and asserted absent, ` +
  `${needs.length} need categories, ${addresses.size} addresses declared, ` +
  `${(bytes / 1024).toFixed(0)} KB written`);
console.log(`build_resources: stripped ids — ${stripped.join(", ")}`);
