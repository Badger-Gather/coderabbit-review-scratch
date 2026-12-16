/* Derive, for the backend, WHAT FINISHING A MODULE CONSISTS OF.
 *
 * S4, 11 August 2026. `completeRequirement` guarded a module-backed requirement with
 * `if (def && def.module && !body.viaModule)` — and `viaModule` is a field the client sends.
 * The server held the progress rows for every one of that module's items and never looked at
 * them, so "you may not tick this without walking the module" was a request header. Proved on
 * the running router before this file existed: a member who had opened nothing posted
 * `{requirementId:"compliance", done:true, viaModule:true}` and was recorded as finished.
 *
 * To ask its own rows instead, the server has to know which rows. It cannot read the site's own
 * data files at runtime — repo/modules/*.json ships with the static site and is not in the
 * function bundle — so the list is DERIVED INTO THE BUNDLE, exactly as the built-in training
 * definitions, the two gated modules and the notice registry already are (see the three
 * generated files beside this one and the blocks that write them in ops/build_public.mjs).
 * DERIVED, NEVER HAND-MAINTAINED: a list that has to be kept in step with another list is the
 * defect class this repo has been bitten by five times.
 *
 *   Regenerate:  node netlify/lib/derive-builtin-modules.mjs
 *   Verified fresh by gates/drift.mjs, which re-runs deriveModuleItems() below and compares —
 *   a regeneration, not a comparison of fields, so a change to what counts travels with the
 *   edit that makes it rather than with somebody's memory.
 *
 * OWED, and stated rather than left to be discovered: ops/build_public.mjs should call this on
 * every build, the way it calls its own three derivations. That file was not this task's to
 * edit. Until it does, the committed netlify/lib/builtin-modules.mjs is what ships and
 * gates/drift.mjs is what stops it going stale.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const DEFAULT_REPO = path.resolve(HERE, "..", "..", "repo");

/* WHICH MODULE TYPES HAVE SOMETHING ON THIS SITE TO FINISH — the same question
   `walkableModule()` in repo/assets/js/app.js answers for the browser, and deliberately a
   narrower answer than that one. `notice-doc` is walkable there and is absent here: a document
   is finished by a SIGNATURE, which lives in `acceptances` and is already handled by
   `completeFrom` in netlify/actions/training.mjs — it writes no progress row, so an item list
   for it would be empty and an empty list means "self-reported", which is the opposite of what
   that requirement is. `training` is the training list itself, not a module anybody walks.
   Everything else — `external`, `soon`, `links`, `finder` and the rest — has no steps, and a
   requirement pointing at one of those is confirmed by hand.

   `guide` joined the set on 23 November 2026 (the style guide merge, ruling D4): the Brand &
   Style Guide moved into Connect as a module of this type, one step per section, so
   "Brand and style basics" is walked and watched like any other module here. Before that it
   was `external` — a link to style.badgersupports.org, with no steps and no way to report
   back — and the sentence this replaces said it must stay that way. */
const FINISHABLE = new Set(["track", "skills", "guide"]);

/* Which section modes count towards finishing a track. SECOND COPY, and it is named as one:
   `MODE_ASYNC` in repo/assets/js/app.js is the first, and it is what the renderer uses to
   decide which steps a member is asked to walk. `orange` is an in-person session — there is
   nothing on the screen to complete — so it is false in both. If a third mode is invented,
   both halves have to learn it; gates/drift.mjs compares this file against the JSON, not
   against app.js, so that one is on whoever adds the mode. */
const MODE_ASYNC = { purple: true, blue: true, green: true, async: true, orange: false };

const readJson = (repo, rel) => JSON.parse(fs.readFileSync(path.join(repo, rel), "utf8"));

/* A track: every asynchronous section of every module inside it, each module's quick check, and
   the acknowledgement at the end. The key shapes are the client's own and are not invented
   here — `secKey(mid, sid)` is `"<track>:<module>:<section>"`, the quick check is that step's
   id "quiz", and the acknowledgement is `ackKeyOf(m) + ":ack"`. A track with no acknowledgement
   page (`ackButton` absent, which is `phishing` today) contributes no ack key. */
function trackItems(id, d) {
  const items = [];
  for (const mod of d.modules || []) {
    for (const s of mod.sections || []) if (MODE_ASYNC[s.mode]) items.push(`${id}:${mod.id}:${s.id}`);
    if ((mod.quiz || []).length) items.push(`${id}:${mod.id}:quiz`);
  }
  if (d.ackButton) items.push(`${id}:ack`);
  return items;
}

/* The Skills Guide keeps one flat list of lessons and ticks them by id
   (`repo/assets/js/module-skills.js`: `setCompleted(itemId)` → `complete {moduleId, itemId}`). */
function skillItems(id, d) {
  return (d.items || []).map((it) => `${id}:${it.id}`);
}

/* The Brand & Style Guide (style guide merge, 23 November 2026): one step per section,
   ticked by section id — the same `complete {moduleId, itemId}` the Skills Guide posts. */
function guideItems(id, d) {
  return (d.sections || []).map((s) => `${id}:${s.id}`);
}

/* THE GUIDE'S OWN KEY UNIVERSE AND ITS CARRIED-OVER VERSION HISTORY, for the restore the
   guide's own editor had (ruling D3). The keys are read out of the module's section HTML —
   the stamps the edit layer itself reads: data-cms (text, and the key a link, icon or style
   override hangs off), data-cms-img (picture slots), data-block and data-block-list (the
   stamped list items). The seed is repo/modules/style-guide-history.json — the standalone
   guide's five snapshots, converted to override shape by the merge's converter — and it is
   the floor the kv row replaces the first time a snapshot is pushed, the standing pattern
   for every other built-in in this directory. */
export function deriveGuide(repo = DEFAULT_REPO) {
  const d = readJson(repo, "modules/style-guide.json");
  const html = (d.sections || []).map((s) => s.html || "").join("\n");
  const grab = (attr) => [...new Set([...html.matchAll(new RegExp(attr + '="([^"]+)"', "g"))].map((m) => m[1]))].sort();
  const seed = readJson(repo, "modules/style-guide-history.json");
  return {
    keys: {
      text: grab("data-cms"),
      images: grab("data-cms-img"),
      blocks: grab("data-block"),
      lists: grab("data-block-list"),
    },
    seed,
  };
}

export function deriveModuleItems(repo = DEFAULT_REPO) {
  const registry = readJson(repo, "modules/registry.json");
  const out = {};
  for (const m of registry.modules || []) {
    if (!FINISHABLE.has(m.type) || !m.data) continue;
    const d = readJson(repo, m.data);
    const items = m.type === "track" ? trackItems(m.id, d)
      : m.type === "guide" ? guideItems(m.id, d) : skillItems(m.id, d);
    /* A finishable module with nothing in it would read downstream as "self-reported", which is
       how a guard degrades to an allow without anybody noticing. Refuse to derive instead. */
    if (!items.length) {
      throw new Error(`derive-builtin-modules: ${m.id} is a ${m.type} with no items — a guard ` +
        "derived from an empty list is an allow. Check repo/" + m.data);
    }
    out[m.id] = { type: m.type, items };
  }
  return out;
}

export function renderGenerated(derived, guide) {
  return (
    "/* GENERATED by netlify/lib/derive-builtin-modules.mjs from repo/modules/*.json. Do not edit.\n" +
    "   Why this file exists: the server cannot read the static site's data files, and a rule it\n" +
    "   cannot check against its own progress rows is a rule the client is being trusted for.\n" +
    "   Regenerate with: node netlify/lib/derive-builtin-modules.mjs */\n\n" +
    `export const MODULE_ITEMS = ${JSON.stringify(derived, null, 2)};\n\n` +
    "/* The progress keys that finishing this module consists of. An empty list means there is\n" +
    "   nothing on this site to walk — an outside link, a document signed elsewhere — and the\n" +
    "   requirement behind it is confirmed by hand, which is what the member's own list already\n" +
    "   shows for one. */\n" +
    "export const moduleItemsOf = (id) =>\n" +
    "  (Object.prototype.hasOwnProperty.call(MODULE_ITEMS, id) ? MODULE_ITEMS[id].items : []);\n" +
    (guide ? "\n/* THE STYLE GUIDE'S KEY UNIVERSE AND ITS CARRIED-OVER VERSION HISTORY (style guide\n" +
    "   merge, ruling D3, 23 November 2026). content.mjs scopes its snapshots and its restore to\n" +
    "   exactly these keys, so a restore of the guide can never touch another page's wording.\n" +
    "   A key the editor minted by duplicating a guide block is its source key plus a \"~n\"\n" +
    "   suffix; guideBaseKey() strips it back. */\n" +
    `export const GUIDE_KEYS = ${JSON.stringify(guide.keys, null, 2)};\n\n` +
    `export const GUIDE_SEED = ${JSON.stringify(guide.seed, null, 2)};\n\n` +
    "export const guideBaseKey = (k) => String(k).replace(/~\\d+$/, \"\");\n" : "")
  );
}

/* Run directly to write the file. */
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(url.fileURLToPath(import.meta.url))) {
  const derived = deriveModuleItems();
  const text = renderGenerated(derived, deriveGuide());
  const out = path.join(HERE, "builtin-modules.mjs");
  const prev = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  if (prev !== text) fs.writeFileSync(out, text);
  const counts = Object.entries(derived).map(([id, v]) => `${id} ${v.items.length}`).join(" · ");
  console.log(`derive-builtin-modules: ${prev === text ? "already up to date" : "written"} — ${counts}`);
}
