/* derive-builtin-files.mjs — the Files registry's server copy, and the only way it is made.
 *
 * THE REGISTRY IS NOT PUBLISHED. repo/modules/file-registry.json holds the curated entries
 * the Links page's Files section shows, and a Leadership entry's TITLE is itself the thing
 * the class protects: a member who may not open the payroll workbook may still not be told
 * it exists. So ops/publish.mjs keeps the file off the site (PRIVATE_DATA_FILES), the same
 * treatment the Compass data files get, and the filesList action reads THIS derived copy
 * instead and filters it per reader before anything is sent. A registry that shipped as a
 * static module would make the server-side filter a courtesy.
 *
 * WHAT THE DERIVATION DOES, beyond copying:
 *   · it VALIDATES the registry — ids unique, every field inside its named set, every
 *     Drive id shaped like one — and refuses to build a copy from a registry that is
 *     wrong, because a typo here is a wrong link or a wrong class on a live page;
 *   · it REFUSES the named exclusions by id, so the curation rule is a check and not a
 *     habit: the Neo Order Board is not a Badger Supports item and never gets an entry,
 *     whatever a future edit pastes in;
 *   · it builds each entry's ADDRESS from its Drive id and kind, so the registry carries
 *     one fact (the id) instead of two that can disagree;
 *   · it folds SEARCH TERMS: the title, the purpose line, the authored keywords, and —
 *     for a keyword that names a tag in modules/search-vocabulary.json — that tag's
 *     synonyms, the same folding the resource finder gets from the same vocabulary.
 *
 * Run directly (`node netlify/lib/derive-builtin-files.mjs`) it rewrites the copy when the
 * registry has moved; ops/suite_files.mjs re-derives in memory and compares, so a stale
 * copy fails the gate rather than shipping.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const REGISTRY_PATH = path.join(ROOT, "repo", "modules", "file-registry.json");
const VOCAB_PATH = path.join(ROOT, "repo", "modules", "search-vocabulary.json");
const OUT = path.join(HERE, "builtin-files.mjs");

export const FILE_DIRECTORATES = ["engagement", "programs", "wellness", "business", "executive", "everyone"];
export const FILE_PURPOSES = ["money", "hiring", "events-rooms", "training", "photos-media", "policies"];
export const FILE_VISIBILITIES = ["everyone", "directorate", "leadership"];
/* FORM-RESPONSE FOLDERS NEVER GET AN ENTRY. Nicholas's ruling of 24 November 2026: the
   folder a form's uploads land in is not a useful Files entry — the useful entries are
   guides, spreadsheets, agenda folders and the like. Stage 1 seeded thirteen of them,
   badged "Form responses"; they were removed the same day, and the source value went
   with them, so the derivation refuses one (below) instead of deriving it, the same
   treatment the Neo Order Board gets. suite_files.mjs proves the refusal fires. */
export const FILE_SOURCES = ["workbook", "admin"];
export const FILE_KINDS = ["file", "folder"];

/* THE NAMED EXCLUSION. The Neo Order Board sits in the Badger Supports Shared Drive, in
   Business Development's area, and reached the Files design mock that way — but it is a
   student's own project board, not a Badger Supports item, and Nicholas's ruling of
   24 November 2026 is that it never appears. Presence in the drive is not belonging; an
   entry exists only when a person attaches the item to Badger Supports work. The id is
   pinned here so the refusal survives a paste, and suite_files.mjs proves it fires. */
export const FILE_REFUSED_IDS = ["1eH-ht-oy770vgSms6fDOQ6gKA2bGhRNF"];

const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;

function bad(id, why) {
  throw new Error("file-registry: entry " + (id || "(no id)") + " — " + why);
}

export function deriveFiles(registry, vocabulary) {
  if (!registry || !Array.isArray(registry.entries)) {
    throw new Error("file-registry: the registry has no entries list");
  }
  const synonyms = {};
  for (const tag of (vocabulary && vocabulary.tags) || []) {
    if (tag && tag.id) synonyms[String(tag.id)] = (tag.synonyms || []).map((s) => String(s).toLowerCase());
  }
  const seen = new Set();
  return registry.entries.map((e) => {
    const id = String((e && e.id) || "");
    if (!id) bad(id, "an entry is missing its id");
    if (seen.has(id)) bad(id, "the id is used twice");
    seen.add(id);
    const title = String(e.title || "").trim();
    if (!title) bad(id, "the title is empty");
    if (/neo order/i.test(title)) bad(id, "the Neo Order Board is not a Badger Supports item and never gets an entry");
    const driveId = String(e.driveId || "");
    if (!DRIVE_ID.test(driveId)) bad(id, "the Drive id is not shaped like one");
    if (FILE_REFUSED_IDS.includes(driveId)) bad(id, "this Drive item is on the named exclusion list and never gets an entry");
    if (!FILE_KINDS.includes(e.kind)) bad(id, "kind must be file or folder");
    if (!FILE_DIRECTORATES.includes(e.directorate)) bad(id, "directorate is not one of the named areas");
    if (!FILE_VISIBILITIES.includes(e.visibility)) bad(id, "visibility must be everyone, directorate or leadership");
    if (e.source === "form-responses") bad(id, "a form-response folder never gets an entry");
    if (!FILE_SOURCES.includes(e.source)) bad(id, "source must be workbook or admin");
    const purposes = Array.isArray(e.purposes) ? e.purposes.slice() : [];
    for (const p of purposes) if (!FILE_PURPOSES.includes(p)) bad(id, "purpose tag " + p + " is not one of the named purposes");
    if (e.visibility === "directorate" && e.directorate === "everyone") {
      bad(id, "a directorate-class entry needs a directorate of its own");
    }
    const pinned = e.pinned == null ? null : String(e.pinned);
    if (pinned !== null && pinned !== "everyone" && pinned !== "directorate") bad(id, "pinned must be everyone, directorate or null");
    const terms = new Set();
    const fold = (s) => { const t = String(s || "").trim().toLowerCase(); if (t) terms.add(t); };
    fold(title); fold(e.purpose);
    for (const k of Array.isArray(e.keywords) ? e.keywords : []) {
      fold(k);
      for (const s of synonyms[String(k)] || []) fold(s);
    }
    return {
      id,
      title,
      url: e.kind === "folder"
        ? "https://drive.google.com/drive/folders/" + driveId
        : "https://drive.google.com/file/d/" + driveId + "/view",
      kind: e.kind,
      purpose: String(e.purpose || "").trim(),
      directorate: e.directorate,
      purposes,
      visibility: e.visibility,
      source: e.source,
      pinned,
      archive: !!e.archive,
      retired: !!e.retired,
      rank: Number(e.rank) || 0,
      terms: [...terms].join(" "),
    };
  });
}

export function serializeFiles(entries) {
  return "/* GENERATED by netlify/lib/derive-builtin-files.mjs from repo/modules/file-registry.json.\n" +
    "   Do not edit by hand — change the registry and re-run the derivation.\n" +
    "   The registry itself is not published: a Leadership entry's title must never reach a\n" +
    "   member's browser, so the server reads this copy and the filesList action filters it\n" +
    "   per reader before anything is sent. */\n\n" +
    "export const FILE_ENTRIES = " + JSON.stringify(entries, null, 1) + ";\n";
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
  const vocabulary = JSON.parse(fs.readFileSync(VOCAB_PATH, "utf8"));
  const out = serializeFiles(deriveFiles(registry, vocabulary));
  const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (prev !== out) { fs.writeFileSync(OUT, out); console.log("builtin-files.mjs rewritten"); }
  else console.log("builtin-files.mjs unchanged");
}
