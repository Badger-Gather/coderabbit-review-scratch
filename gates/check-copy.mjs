#!/usr/bin/env node
/* check-copy.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-copy.mjs <site-dir>
   Nicholas, 8 December 2026 ("still too much text in plans" — after a
   cut had already taken the page from 498 to 428 words — and "Why
   doesn't the badger-kit catch this, this was built in SPILL"): a page
   states each fact once, in the fewest words that keep it accurate.
   That is the minimal-necessary standard for this kit's copy
   (~/workspace/BADGER-GATHER-PRODUCT-DESCRIPTIONS-2026-12-08.md §2).
   SPILL's leanness was enforced by its copy rules in review; no kit
   gate measured copy at all. This gate is that review, made mechanical:
   two reports per page.
   (a) Volume — the page's visible word count against the per-page
       budget recorded in the site's site.config.json `copyBudgets`
       (page filename → maximum words). Over budget is a finding. A
       page with no budget recorded is listed with its count as a note,
       so a budget can be set deliberately rather than by drift.
   (b) Duplication — the same sentence stated twice on one page, either
       word for word or as a near-duplicate: the same content words in
       the same order once case, punctuation, and function words are
       normalised away. A fact restated is a finding wherever it sits —
       a lead line repeated in a FAQ answer is the Plans page's own
       history (498-word state, 8 Dec 2026).
   (c) Helper text — narration wearing content's clothes: text that
       explains the interface to its user, narrates what a control
       does, points at the page's own layout, announces the page's
       structure, or restates the heading above it. Volume and
       duplication cannot see this class — a helper sentence is short
       and stated once — so the 4 December 2026 hand cut of Gather's
       helper text (sites/badger-gather/HELPER-TEXT-CUT.md: 9 keys,
       16 instances) regenerated within days (investigation,
       9 December 2026). This report is that cut made mechanical. It
       scans every text carrying a data-edit-key (the handover unit)
       against the cut patterns in gates/helper-text-seed.json,
       transcribed from the cut record: its kept-on-purpose lines are
       the allowlist (by key, and by pattern for the load-bearing
       classes — demonstration disclosures, not-in-force and version
       status lines), and a site may add its own kept keys in
       helper-text-allowlist.json in the site root. Findings are
       candidates for the handover, named by page and key, like the
       language system's doc-references: the machine flags the class,
       the human rules on the line. Unkeyed text is not scanned here —
       the editability gate already reports it as its own fault.
   Counting method — the one the 8 December 2026 Plans cuts used, so the
   numbers compare across passes: the page's <body> with scripts and
   styles removed, tags stripped, entities decoded, split on whitespace.
   Header and footer count; they are visible text on the page.
   Sentences are read from block elements (p, li, td, th, caption,
   headings, buttons) and split on sentence-ending punctuation. Only
   sentences of four or more content words are compared, so labels,
   headings fragments, and button text never read as statements.
   editor.html is not scanned: it is the editing surface, whose embedded
   section copies restate every page by design (the site's own language
   exception bg-editor-chrome makes the same carve-out). 404.html is
   fixed text by design, as in the editability gate. */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2] || ".";
const findings = [];
const notes = [];
const rows = [];

let budgets = {};
const cfgPath = join(dir, "site.config.json");
if (existsSync(cfgPath)) {
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    budgets = cfg.copyBudgets || {};
    if (!cfg.copyBudgets) notes.push("site.config.json records no copyBudgets — every page is listed with its count, and no page can be over a budget that does not exist. Set budgets deliberately (see the gate header).");
  } catch { notes.push("site.config.json exists but does not parse — no budgets to check against."); }
} else notes.push("no site.config.json in this target — no budgets to check against.");

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ", "&mdash;": "—", "&ndash;": "–", "&hellip;": "…", "&copy;": "©", "&rsquo;": "’", "&lsquo;": "‘", "&ldquo;": "“", "&rdquo;": "”" };
const decode = (s) => s.replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp|mdash|ndash|hellip|copy|rsquo|lsquo|ldquo|rdquo);/g, (m) => ENTITIES[m]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const stripTags = (s) => s.replace(/<[^>]+>/g, " ");
const visibleText = (html) => {
  const body = (html.match(/<body[\s\S]*?<\/body>/i) || [html])[0];
  return decode(stripTags(body.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ")));
};
const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

/* Function words carry grammar, not facts; a near-duplicate is the same
   content words in the same order once these are removed. The list is
   deliberately short — words like "never", "no", and "not" change a
   fact's meaning and are never normalised away. */
const FUNCTION_WORDS = new Set("a an the and or but of to in on for with by at as is are was were be been being it its this that these those you your yours we our us he she they them his her their i me my do does did have has had will would can could shall should may might from about into over under again then than so such own same only very just".split(" "));
const normWords = (s) => s.toLowerCase().replace(/[^a-z0-9\s']/g, " ").split(/\s+/).filter(Boolean);
const contentWords = (s) => normWords(s).filter((w) => !FUNCTION_WORDS.has(w));

const BLOCK = /<(p|li|td|th|caption|h1|h2|h3|h4|button)\b[^>]*>([\s\S]*?)<\/\1>/gi;
function sentencesOf(html) {
  const out = [];
  for (const m of html.matchAll(BLOCK)) {
    const text = decode(stripTags(m[2])).replace(/\s+/g, " ").trim();
    for (const part of text.split(/(?<=[.!?])\s+/)) {
      const s = part.trim();
      if (s) out.push(s);
    }
  }
  return out;
}

/* Helper-text seed: the cut record made data (see the header, report
   (c)). A missing or unparseable seed is reported as a note — the
   helper-text report is skipped loudly, never silently absent. */
let helperSeed = null;
try {
  helperSeed = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "helper-text-seed.json"), "utf8"));
} catch { notes.push("gates/helper-text-seed.json is missing or does not parse — the helper-text report (c) did not run. Restore the seed; a report that cannot run is a finding about the gate, not a pass."); }
const allowKeys = new Set(((helperSeed && helperSeed.allowlistKeys) || []).map((e) => e.key));
const siteAllowPath = join(dir, "helper-text-allowlist.json");
if (existsSync(siteAllowPath)) {
  try {
    for (const k of JSON.parse(readFileSync(siteAllowPath, "utf8")).allowlistKeys || []) allowKeys.add(typeof k === "string" ? k : k.key);
  } catch { notes.push("helper-text-allowlist.json exists in this site but does not parse — its kept keys were NOT applied to the helper-text report."); }
}
const allowPats = ((helperSeed && helperSeed.allowlistPatterns) || []).map((p) => ({ ...p, re: new RegExp(p.pattern, "i") }));
const cutPats = ((helperSeed && helperSeed.cutPatterns) || []).map((p) => ({ ...p, re: new RegExp(p.pattern, "i") }));
let keyedScanned = 0, keyedAllowlisted = 0, helperFindings = 0;

const KEYED = /<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\bdata-edit-key="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/gi;
const HEADING = /<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/gi;
const splitSentences = (text) => text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);

const pages = existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".html") && x !== "editor.html" && x !== "404.html") : [];
for (const f of pages) {
  const html = readFileSync(join(dir, f), "utf8");
  const count = wordCount(visibleText(html));
  const budget = budgets[f];
  rows.push({ f, count, budget });
  if (budget !== undefined && count > budget)
    findings.push(`${f}: ${count} visible words against a recorded budget of ${budget} — cut the page to the floor its facts need (each fact once, fewest words that keep it accurate), or re-set the budget deliberately in site.config.json and record why.`);

  /* Duplication: group this page's sentences by their content-word
     sequence; a group with two or more occurrences is one statement
     made more than once. Word-for-word groups are reported as exact. */
  const groups = new Map();
  for (const s of sentencesOf(html)) {
    const content = contentWords(s);
    if (content.length < 4) continue;
    const key = content.join(" ");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ s, exact: normWords(s).join(" ") });
  }
  for (const occ of groups.values()) {
    if (occ.length < 2) continue;
    const exact = occ.every((o) => o.exact === occ[0].exact);
    findings.push(`${f}: the statement "${occ[0].s.slice(0, 90)}${occ[0].s.length > 90 ? "…" : ""}" is stated ${occ.length} times on this page (${exact ? "word for word" : "same content words, different wording"}) — state each fact once; keep the instance where the reader acts on it.`);
  }

  /* (c) Helper text: every keyed text on the page, sentence by
     sentence, against the cut record's patterns. Allowlisted keys and
     load-bearing pattern classes are counted, not flagged. */
  if (helperSeed) {
    const headings = [...html.matchAll(HEADING)].map((m) => ({ index: m.index, words: contentWords(decode(stripTags(m[2]))) }));
    const seenHelper = new Set();
    for (const m of html.matchAll(KEYED)) {
      const tag = m[1].toLowerCase(), key = m[2];
      keyedScanned++;
      if (allowKeys.has(key)) { keyedAllowlisted++; continue; }
      const text = decode(stripTags(m[3])).replace(/\s+/g, " ").trim();
      if (!text) continue;
      const sentences = splitSentences(text);
      /* The heading this text sits under: the last heading before it. */
      let heading = null;
      for (const h of headings) { if (h.index < m.index) heading = h; else break; }
      sentences.forEach((s, si) => {
        if (allowPats.some((p) => p.re.test(s))) return;
        for (const p of cutPats) {
          if (!p.re.test(s)) continue;
          const dedupe = `${key}|${p.id}|${s}`;
          if (seenHelper.has(dedupe)) continue;
          seenHelper.add(dedupe);
          helperFindings++;
          findings.push(`${f} [${key}]: helper text (${p.class}) — "${s.slice(0, 90)}${s.length > 90 ? "…" : ""}" — ${p.fix} Cut record: ${p.example}.`);
        }
        /* Restating the heading: the heading's content words all
           reappear in the sentence, and the sentence adds at most
           three content words of its own — narration of the heading,
           not a fact under it. Headings themselves are exempt. */
        if (si === 0 && heading && !/^h[1-4]$/.test(tag) && heading.words.length >= 2) {
          const sw = contentWords(s);
          const added = sw.filter((w) => !heading.words.includes(w));
          if (sw.length > heading.words.length && heading.words.every((w) => sw.includes(w)) && added.length <= 3) {
            const dedupe = `${key}|restates-heading|${s}`;
            if (!seenHelper.has(dedupe)) {
              seenHelper.add(dedupe);
              helperFindings++;
              findings.push(`${f} [${key}]: helper text (restates the heading above it) — "${s.slice(0, 90)}${s.length > 90 ? "…" : ""}" — the heading already says this; a line under it that adds no fact is narration — cut it. Cut record: 'three products, each running today ↓' under 'The three products' (gather-board-note, cut 4 Dec 2026).`);
            }
          }
        }
      });
    }
  }
}

console.log(`copy: ${pages.length} page(s) checked in ${dir} (editor.html and 404.html excluded by design).`);
for (const r of rows) console.log(`  ${r.f}: ${r.count} words${r.budget !== undefined ? ` (budget ${r.budget})` : " (no budget recorded)"}`);
if (helperSeed) console.log(`  helper text: ${keyedScanned} keyed text(s) scanned against the cut record's patterns; ${keyedAllowlisted} allowlisted as kept-on-purpose; ${helperFindings} candidate finding(s)${helperFindings ? ", listed by key below" : ""}.`);
notes.forEach((n) => console.log("  note: " + n));
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
