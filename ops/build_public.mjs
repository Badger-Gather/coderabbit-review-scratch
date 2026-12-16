/* Assemble the published site from repo/.
 *
 * repo/ stays the single source of the website — this copies the parts a browser needs and
 * leaves behind the parts it does not: the Apps Script backend, the build tooling, and the
 * internal docs. Serving those would put a checklist and a soon-to-be-deleted backend on a
 * public URL for no reason.
 *
 * The one file that differs from repo/ is config.js. repo/assets/js/config.js keeps
 * API_URL: "" so the folded preview stays in demo mode; the published copy points at /api
 * on its own origin. A relative URL, so this keeps working when the site answers to
 * home.badgersupports.org instead of the netlify.app address.
 */

import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { transformSync } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const here = path.dirname(url.fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
/* repo/ is found once, in one place — see ops/where.mjs for why. */
const { REPO: src } = await import("./where.mjs");
const out = path.join(root, "public");

/* spill-sso.html — Badger SPILL sign-in, step 2 (netlify/actions/spill.mjs). A stand-alone page; its script is assets/js/spill-sso.js.
   spill-welcome.html — a member Badger SPILL made an account for chooses their first password there; its script is assets/js/spill-welcome.js.
   public-sso.html — the public website's staff sign-in, step 2 (netlify/actions/publicsite.mjs); its script is assets/js/public-sso.js.
   invite.html — a person a director invited makes their own account (netlify/actions/invites.mjs); its script is assets/js/invite.js.
   exit-survey.html — a person who has left answers the exit survey from the link in their email, no sign-in (netlify/actions/exitsurvey.mjs); its script is assets/js/exit-survey.js. Added 29 November 2026.
   status.html — the public Status page, readable signed out (netlify/actions/health.mjs); its script is assets/js/status.js. */
const COPY = ["index.html", "application-status.html", "onboarding.html", "form-file.html", "spill-sso.html", "spill-welcome.html", "public-sso.html", "invite.html", "exit-survey.html", "status.html", "accessibility.html", "manifest.webmanifest", "favicon.ico", "assets", "modules", "LICENSE", "NOTICE.md"];

/* Q20 / A168 / A169: what the browser is allowed to see. The definitions live in one place so
   anything auditing a finished directory asserts against the same allowlist the build applied —
   `auditOutput()` in ops/publish.mjs, which this file runs at the end and ops/cal_publish.mjs
   runs on its own. (This comment used to name `gates/leaks.mjs`; there is no such file in this
   package. Corrected 8 August 2026, W2A.) */
const {
  isAllowedOutputFile, stripJsComments, stripCssComments, stripHtmlComments,
  cleanJson, noticeDigest, noticeServed, exciseDemo, stripAdminText, auditOutput, GATED_MODULES, isGatedModule,
  APP_SCRIPT_FILES, isAppScript,
  isPrivateNoticeSource, isPrivateDataSource, isFunctionServed, exciseDemoChrome,
} = await import("./publish.mjs");
void noticeDigest;

const skipped = [];
const gated = [];
const served = [];
const appScriptBodies = new Map();

/* ---- the two halves of the gated list must agree, or nothing is published ----
   The list lives here (via ops/publish.mjs) and as `GATED_MODULE` in repo/assets/js/app.js.
   Neither can import the other: one runs in node, one runs in a browser with no build step.
   Two copies of a fact is the defect class this repo has been bitten by four times, so the
   build asserts rather than trusts. Disagreement is the worst of both outcomes — the browser
   asking for a file the CDN does not have, or the CDN carrying a file nobody requests — and
   both are silent, which is why this throws instead of warning. */
{
  const appSrc = fs.readFileSync(path.join(src, "assets", "js", "app.js"), "utf8");
  const decl = appSrc.match(/var GATED_MODULE = \{([^}]*)\}/);
  if (!decl) throw new Error("build_public: GATED_MODULE is not in app.js — the two halves of the gated list cannot be compared");
  const inApp = (decl[1].match(/["']?[A-Za-z0-9_-]+["']?\s*:/g) || []).map((s) => s.replace(/["':\s]/g, ""));
  const fromApp = [...inApp].sort().join(", ");
  const fromOps = [...GATED_MODULES].sort().join(", ");
  if (fromApp !== fromOps) {
    throw new Error(`build_public: the gated list disagrees — app.js says [${fromApp}], ops/publish.mjs says [${fromOps}]`);
  }
  /* And a gated id that no registry entry names would gate nothing at all, quietly. */
  const reg = JSON.parse(fs.readFileSync(path.join(src, "modules", "registry.json"), "utf8"));
  for (const id of GATED_MODULES) {
    if (!(reg.modules || []).some((x) => x.id === id)) {
      throw new Error(`build_public: gated module "${id}" is named in no registry entry — it would gate nothing`);
    }
  }
}

/* ---- the copy index has to be there, and it has to have something in it ----
   10 August 2026, and the same shape and the same reason as the gated-list check above.
   repo/assets/js/copy-index.js is GENERATED (by the fold, from app.js and modules/*.json) and
   is what the edit layer's hidden-text finder reads to answer "what is editable on this page
   that I cannot see". A missing file and an empty index are both silent: the panel opens,
   reports nothing hidden, and reads exactly like a page on which nothing is hidden. A director
   would conclude the dialog copy is not editable after all, which is the ruling this closes.
   So it throws — a build that would ship a finder that finds nothing is not published.
   Read with a regex rather than by importing it, because the file assigns to `window`. */
{
  const idxPath = path.join(src, "assets", "js", "copy-index.js");
  if (!fs.existsSync(idxPath)) {
    throw new Error("build_public: assets/js/copy-index.js is missing — refold the preview to " +
      "generate it. Without it the hidden-text finder silently finds nothing.");
  }
  const idxSrc = fs.readFileSync(idxPath, "utf8");
  const n = idxSrc.match(/\bn:\s*(\d+)/);
  const blob = idxSrc.match(/\bblob:\s*"((?:[^"\\]|\\.)*)"/);
  if (!n || !blob) {
    throw new Error("build_public: assets/js/copy-index.js does not carry an entry count and a " +
      "blob — it is not the file the fold generates, and the finder cannot read it");
  }
  if (Number(n[1]) < 1 || blob[1].length < 1) {
    throw new Error(`build_public: the copy index is EMPTY (${n[1]} entries) — a page with ` +
      "nothing hidden and a finder that was never built look identical from the outside");
  }
  /* And the count it declares has to be the number of records it actually carries: a blob that
     was truncated, or an `n` copied from an older generation, would under-report the hidden
     strings on every page and nothing else would ever say so. */
  const rows = blob[1].split("\\n").filter((s) => s.length);
  if (rows.length !== Number(n[1])) {
    throw new Error(`build_public: the copy index says ${n[1]} entries and carries ` +
      `${rows.length} — refold the preview rather than publishing a short index`);
  }
  /* COPY-INDEX-SPAN, 16 October 2026 — INVERTED. His answer: "Only when editing". This used to refuse an index.html
     that did NOT load the index; it now refuses one that does. app.js loads it when edit mode or Admin › Search All
     Text starts (copyIndexLoad), so a page that names it would hand every member about 230 KB only an editor reads. */
  if (fs.readFileSync(path.join(src, "index.html"), "utf8").includes("copy-index.js")) {
    throw new Error("build_public: index.html names copy-index.js — every member would download the whole copy " +
      "index on every visit. app.js loads it when edit mode or Admin › Search All Text starts.");
  }
}

/* ---- EDIT-SEARCH's full wording has to be the copy index's own, and has to stay off the page ----
   10 October 2026, beside the copy-index check above and for the same kind of reason. The fold writes
   repo/assets/js/copy-text.js next to copy-index.js: the whole wording of every string the index cuts at 60
   characters, which Admin › Search All Text's own file loads only when that page opens or the plain editor needs a
   long string's whole wording (EDIT-SEARCH round 2, 11 October 2026). Three failures would be silent without this:
     · a missing or empty file — the search quietly stops finding any word past the 60th character;
     · a file from another fold — the plain editor would start from wording the site no longer has, and saving
       it would put that wording back;
     · a page that names it — every member would download every long string on every visit, which is the one
       thing keeping it in a file of its own exists to prevent.
   The pairing is checked in both directions: every string the index cuts is here, nothing else is, and each
   one begins exactly as the index's preview does. */
{
  const txtPath = path.join(src, "assets", "js", "copy-text.js");
  if (!fs.existsSync(txtPath)) {
    throw new Error("build_public: assets/js/copy-text.js is missing — refold the preview to generate it. Without " +
      "it edit mode's search cannot find a word past the 60th character of a string.");
  }
  const m = fs.readFileSync(txtPath, "utf8").match(/window\.__COPY_TEXT__ = (\{[\s\S]*\});\s*$/);
  let ct = null;
  try { ct = m ? JSON.parse(m[1]) : null; } catch (e) { ct = null; }
  if (!ct || !ct.t || typeof ct.n !== "number" || typeof ct.of !== "number") {
    throw new Error("build_public: assets/js/copy-text.js is not the file the fold generates");
  }
  const keys = Object.keys(ct.t);
  if (!keys.length || keys.length !== ct.n) {
    throw new Error(`build_public: copy-text.js says ${ct.n} strings and carries ${keys.length} — refold the preview`);
  }
  const ixSrc = fs.readFileSync(path.join(src, "assets", "js", "copy-index.js"), "utf8");
  const ixN = Number(ixSrc.match(/\bn:\s*(\d+)/)[1]);
  if (ct.of !== ixN) {
    throw new Error(`build_public: copy-text.js was written beside a copy index of ${ct.of} entries and the index ` +
      `has ${ixN} — the two files are from different folds; refold the preview`);
  }
  /* The index's records, decoded exactly as its own list() does: front-coded keys, the preview after the bar. */
  const cut = new Map();
  let last = "";
  for (const row of JSON.parse('"' + ixSrc.match(/\bblob:\s*"((?:[^"\\]|\\.)*)"/)[1] + '"').split("\n")) {
    if (!row) continue;
    let rest = row.slice(5), text = "";
    const bar = rest.indexOf("|");
    if (bar >= 0) { text = rest.slice(bar + 1); rest = rest.slice(0, bar); }
    const key = last.slice(0, parseInt(row.charAt(0), 36)) + rest;
    last = key;
    if (text.length === 60 && text.endsWith("…")) cut.set(key, text);
  }
  for (const k of keys) {
    if (!cut.has(k)) {
      throw new Error(`build_public: copy-text.js carries "${k}", which the copy index does not cut short — ` +
        "the two files are from different folds; refold the preview");
    }
    if (typeof ct.t[k] !== "string" || ct.t[k].slice(0, 59) !== cut.get(k).slice(0, 59)) {
      throw new Error(`build_public: copy-text.js's wording for "${k}" does not begin as the copy index's preview ` +
        "does — the two files are from different folds; refold the preview");
    }
  }
  if (cut.size !== keys.length) {
    throw new Error(`build_public: the copy index cuts ${cut.size} strings short and copy-text.js carries ` +
      `${keys.length} — refold the preview`);
  }
  if (fs.readFileSync(path.join(src, "index.html"), "utf8").includes("copy-text.js")) {
    throw new Error("build_public: index.html names copy-text.js — every member would download the full wording of " +
      "every long string on every visit. Admin › Search All Text loads it when it opens.");
  }
}

/* ---- EDIT-SEARCH round 2: Admin › Search All Text's code is published, and is not on the page ----
   11 October 2026. His answer of 10 October, when the search made every page download about 2.9 KB more: "Maybe it
   can be it's own separate admin page, so it only loads when it is needed". repo/assets/js/edit-search.js is copied
   with the rest of assets/js/ and fetched by app.js (textSearchLoad), from its plain address, the first time that
   page opens or the plain editor needs a long string's whole wording. Two failures would be silent without this:
     · a missing file — the page, and the plain editor's long-string guard, fail only when a director needs them;
     · a page that names it — every member would download the search on every visit, which is the one thing its
       own page exists to prevent. */
{
  if (!fs.existsSync(path.join(src, "assets", "js", "edit-search.js"))) {
    throw new Error("build_public: assets/js/edit-search.js is missing — Admin › Search All Text would have no code, " +
      "and the plain editor could not open a long string's whole wording.");
  }
  if (fs.readFileSync(path.join(src, "index.html"), "utf8").includes("edit-search.js")) {
    throw new Error("build_public: index.html names edit-search.js — every member would download the search on every " +
      "visit. app.js loads it when Admin › Search All Text opens.");
  }
}

/* ---- the resource search index has to be generated, and it has to agree with the vocabulary --
   11 August 2026, same shape and the same reason as the copy-index check above.

   `terms` on a resource is the finder's keyword field (weight 9 in findScore). It used to be
   hand-typed once per record — 304 records, 646 distinct phrases, 599 of them written on a
   single record and checkable by nobody — and a copy pass rewrote the VISIBLE wording on 111 of
   those records while their hidden phrases stayed behind. It is now DERIVED from each record's
   `tags` and repo/modules/search-vocabulary.json by repo/scripts/fold_preview.py, which is the
   same one-derivation-two-destinations pattern img-manifest.js and copy-index.js already use.

   THIS BLOCK IS THE SECOND HALF OF THAT PAIR, and it is why the derivation cannot rot. The
   fold's implementation is in Python and this one is in JavaScript; they read the same two files
   and must produce the same string, so either one drifting is a failed build rather than a
   quietly different search index. It also refuses a hand-edited `terms`, which is the whole
   point of generating it.

   ALL THREE FAILURES ARE SILENT WITHOUT IT — a missing vocabulary, an empty one, and a tag no
   entry defines each produce a keyword index that is simply SHORT. Nothing on screen says so;
   the finder just answers fewer questions than it did yesterday. A silently empty vocabulary and
   a working one must not look alike. */
{
  const vocPath = path.join(src, "modules", "search-vocabulary.json");
  if (!fs.existsSync(vocPath)) {
    throw new Error("build_public: repo/modules/search-vocabulary.json is missing — every " +
      "resource's search keywords are generated from it, so publishing would ship a library " +
      "with no keyword index and no sign that anything is wrong");
  }
  const voc = JSON.parse(fs.readFileSync(vocPath, "utf8"));
  const tags = voc.tags || [];
  if (!tags.length) {
    throw new Error("build_public: repo/modules/search-vocabulary.json defines no tags — an " +
      "empty vocabulary generates an empty `terms` for all 304 resources and looks exactly " +
      "like a working one");
  }
  const syn = new Map(), order = [];
  for (const t of tags) {
    if (!t.id) throw new Error("build_public: a tag in search-vocabulary.json has no id");
    if (!String(t.definition || "").trim()) {
      throw new Error(`build_public: the tag "${t.id}" in search-vocabulary.json has no ` +
        "definition — a tag nobody can define is a tag nobody applies consistently");
    }
    syn.set(t.id, (t.synonyms || []).filter((s) => String(s).trim()));
    order.push(t.id);
  }
  const res = JSON.parse(fs.readFileSync(path.join(src, "modules", "resources.json"), "utf8"));
  for (const it of res.items || []) {
    const got = [...new Set(it.tags || [])];
    for (const t of got) {
      if (!syn.has(t)) {
        throw new Error(`build_public: the resource "${it.id}" carries the tag "${t}", which ` +
          "search-vocabulary.json does not define — a tag no entry defines reaches nothing, and " +
          "a misspelt one is invisible");
      }
    }
    got.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    /* Synonyms and nothing else — a tag id is a filing value, not a phrasing. See the same
       note in repo/scripts/fold_preview.py's derive_terms() for what emitting the ids did. */
    const out = [];
    for (const t of got) for (const s of syn.get(t)) if (!out.includes(s)) out.push(s);
    const built = out.join("|");
    if ((it.terms || "") !== built) {
      throw new Error(`build_public: the resource "${it.id}" has a \`terms\` that its tags and ` +
        "the vocabulary do not produce. `terms` is GENERATED — refold the preview " +
        "(python3 repo/scripts/fold_preview.py repo preview/…PREVIEW.html) rather than " +
        "hand-editing it, or the hidden search words drift from the visible words again.");
    }
  }
  console.log(`build_public: search index derived from ${tags.length} vocabulary tags — ` +
    `${(res.items || []).filter((i) => (i.tags || []).length).length} of ` +
    `${(res.items || []).length} resources tagged`);
}

/* ---- the two halves of the notice's version must agree, or nothing is published ----
   L2, 4 August 2026. Same shape and the same reason as the gated-list check above, applied to
   the one fact the acceptance record depends on: WHICH VERSION IS CURRENT.

   The fact lives twice and cannot live once. repo/modules/legal.json is the document and
   carries `"version"`; repo/assets/js/app.js carries `NOTICE_VERSION` because the browser has
   no build step and the gate screen must decide whether to appear before any JSON has loaded.
   Neither file can import the other.

   WHY DISAGREEMENT IS WORSE THAN EITHER VALUE BEING WRONG, and why this throws rather than
   warns: the server records the JSON's version against the JSON's bytes, and the client decides
   whether the person has already agreed by comparing against ITS copy. If the two drift, the
   client asks somebody to agree to 1.1 and the server records 1.0 — or, worse, the client
   believes 1.0 is still current and never asks at all, so a revised notice ships and nobody is
   ever shown it. Both failures are completely silent. The build is the only place the two
   strings sit in the same process.

   The hash is derived rather than declared, so it has no second half to disagree with. It is
   the SHA-256 of the post-cleanJson bytes — the bytes public/modules/legal.json will contain,
   which is the copy a browser is served. See noticeDigest() in ops/publish.mjs. */
/* ---- W2A, 8 August 2026 · MORE THAN ONE DOCUMENT CAN BE AGREED TO ----
   The acceptance machinery was written for exactly one document, and the single-document
   assumption lived HERE — in one hard-coded read of repo/modules/legal.json. The tables never
   had it: `acceptances.doc_id` and `notice_versions.doc_id` are plain TEXT with no CHECK, no
   enum and no foreign key, and the only UNIQUE in the feature is (doc_id, text_sha256), which
   is doc-scoped. So a second document needed no migration and no new column — it needed a
   SOURCE FOR ITS BODY, which is what this list is.

   ORDER MATTERS AND THE FIRST ENTRY IS LOAD-BEARING. `legal` is first, and the four original
   exports below (NOTICE_DOC_ID, NOTICE_VERSION, NOTICE_SHA256, NOTICE_BODY) are its values,
   unchanged in name and in meaning. Everything that imports them today goes on importing the
   privacy notice. The registry is an ADDITION beside them, never a replacement — that is what
   makes this reversible: delete the second row of this list and the generated file returns,
   byte for byte, to what it was.

   `cdn` IS THE PUBLISHING TIER, and it is a decision rather than a rule. The privacy notice is
   PUBLIC because a signed-out person must be able to read what they are being asked to agree
   to (#/module/legal, ops/_probe_publiclegal.mjs). An internal AI policy is for members, so it
   is not copied to the CDN at all — the same place `compliance`, `skills-guide` and
   `competencies` sit, and for the same reason. `copy()` below reads this flag, and a check
   after the leak audit refuses the build if one of these files reached public/ anyway. */
const NOTICE_SOURCES = [
  { file: "legal.json" },
  { file: "ai-policy.json" },
  /* Badger SPILL, 24 August 2026. Private for the same reason ai-policy.json is — it is for
     members — so it is named in PRIVATE_NOTICE_FILES in ops/publish.mjs and `cdn` resolves
     false below without a flag being typed here. */
  { file: "spill-ai-policy.json" },
];

/* THE TIER IS DERIVED, NOT DECLARED HERE. `cdn` used to be a flag on the rows above, which made
   this file a second place where "which of our own files are private" was written down — and the
   audit that has to agree with it lives in ops/publish.mjs. So the answer comes from
   `isPrivateNoticeSource()` there, beside GATED_MODULES, where that decision already lives.
   One fact, two readers: the copy step below and `auditOutput()` at the end. (W2A, 8 Aug 2026.) */
const NOTICE_DOCS = NOTICE_SOURCES.map(({ file }) => {
  const cdn = !isPrivateNoticeSource(`modules/${file}`);
  const where = path.join(src, "modules", file);
  const text = fs.readFileSync(where, "utf8");
  const json = JSON.parse(text);
  const id = String(json.id || "");
  const version = String(json.version || "");
  if (!id) throw new Error(`build_public: repo/modules/${file} has no "id" — the acceptance record would have nothing to name`);
  if (!version) throw new Error(`build_public: repo/modules/${file} has no "version" — the acceptance record cannot say what was agreed to`);
  /* ONE CALL FOR BOTH. `noticeServed()` cleans once and returns the body AND its digest, so the
     bytes the server stores and the bytes it hashes cannot come from different derivations. See
     the note above it in ops/publish.mjs — a body and a hash produced separately would disagree
     silently, because each would still look correct on its own. This is the SAME call for the
     second document as for the first; there is no second derivation to drift. */
  const served = noticeServed(text);
  return { id, version, file, cdn, sha256: served.sha256, body: served.body };
});
{
  const seen = new Set();
  for (const d of NOTICE_DOCS) {
    if (seen.has(d.id)) throw new Error(`build_public: two notice documents both call themselves "${d.id}" — an acceptance row could not say which was agreed to`);
    seen.add(d.id);
  }
  if (NOTICE_DOCS.filter((d) => d.cdn).length !== 1) {
    throw new Error("build_public: exactly one notice document may be published to the CDN — that one is the privacy notice a signed-out visitor reads");
  }
}
/* The four original exports. `legal`'s values, under their original names, still meaning
   exactly what they meant before a second document existed. */
const LEGAL_DOC = NOTICE_DOCS[0];
const NOTICE_DOC_ID = LEGAL_DOC.id;
const NOTICE_VERSION = LEGAL_DOC.version;
const NOTICE_SHA256 = LEGAL_DOC.sha256;
const NOTICE_BODY = LEGAL_DOC.body;
{
  const appSrc = fs.readFileSync(path.join(src, "assets", "js", "app.js"), "utf8");
  const decl = appSrc.match(/var NOTICE_VERSION = "([^"]*)"/);
  if (!decl) throw new Error("build_public: NOTICE_VERSION is not in app.js — the two halves of the notice version cannot be compared");
  if (decl[1] !== NOTICE_VERSION) {
    throw new Error(`build_public: the notice version disagrees — app.js says "${decl[1]}", repo/modules/legal.json says "${NOTICE_VERSION}"`);
  }
  /* The document id is a third copy of the same class of fact — the Mock files its demo rows
     under it and the server files real ones under `doc_id` — so it is checked in the same
     breath rather than left to be the one that drifts. */
  const idDecl = appSrc.match(/var NOTICE_DOC_ID = "([^"]*)"/);
  if (!idDecl) throw new Error("build_public: NOTICE_DOC_ID is not in app.js — the two halves of the notice document id cannot be compared");
  if (idDecl[1] !== NOTICE_DOC_ID) {
    throw new Error(`build_public: the notice document id disagrees — app.js says "${idDecl[1]}", repo/modules/legal.json says "${NOTICE_DOC_ID}"`);
  }
  /* W2A — AND NOW FOR BOTH DOCUMENTS. The check above compares one fact about one document;
     with a second document there is a second fact, and it is WHICH DOCUMENTS EXIST. The Mock
     files its demo acceptance rows under a doc id and refuses one it does not know, so a client
     that had never heard of `ai-use` would answer "no such document" to a screen the server was
     happily serving — silently, and only in the preview, which is exactly the kind of
     disagreement the two checks above exist to stop.

     ONE LIST AND NOT A SECOND COPY OF THE VERSIONS. app.js carries the IDS only; each
     document's version travels inside the document itself, which the browser loads, so there is
     no second place for a version to go stale. */
  const idsDecl = appSrc.match(/var NOTICE_DOC_IDS = \[([^\]]*)\]/);
  if (!idsDecl) throw new Error("build_public: NOTICE_DOC_IDS is not in app.js — the two halves of the notice document list cannot be compared");
  const fromApp = (idsDecl[1].match(/"([^"]*)"/g) || []).map((s) => s.replace(/"/g, "")).sort().join(", ");
  const fromRepo = NOTICE_DOCS.map((d) => d.id).sort().join(", ");
  if (fromApp !== fromRepo) {
    throw new Error(`build_public: the notice document list disagrees — app.js says [${fromApp}], repo/modules gives [${fromRepo}]`);
  }
}

/* ---- and the version may not go BACKWARDS ----
   L3-B · D7, 4 August 2026. Same class as the two checks above, the same place, and the same
   reason for throwing rather than warning: moving a live consent record backwards is never a
   legitimate state, so it is refused before the deploy rather than reported after it.

   WHAT IT COMPARES, and why this is checkable at build time at all. The build has no database,
   so it cannot see what a director has minted since the last deploy — the SERVER makes that
   comparison, at netlify/lib/notice.mjs's seedBuiltIn(), and a director reads the result on
   #/admin/notice. What the build CAN see is the version it published last: it GENERATES
   netlify/lib/builtin-notice.mjs, so the copy already on disk carries the previous build's
   number. Lowering `version` in repo/modules/legal.json is one character in a JSON file, and
   it is silent in every other check here.

   AHEAD IS FINE AND MUST STAY FINE — shipping a higher version than anything minted is the
   ordinary way a new notice reaches the site. Equal is fine too: an immaterial correction keeps
   the version by design, and rebuilding unchanged wording is the commonest case of all. Only
   LOWER is refused.

   ONE COPY OF THE COMPARISON. compareVersions() is imported from the server's own module rather
   than re-derived here, so the rule the build refuses to publish past and the rule the server
   enforces at runtime are the same function — numeric part by part, because "1.10" sorts before
   "1.9" as a string and the tenth revision is not hypothetical. The import reads the file as it
   is NOW, which is the previous build's output; this block runs long before line ~330 writes
   the new one. */
{
  const { NOTICE_VERSION: PREVIOUS_BUILT_VERSION, compareVersions } =
    await import("../netlify/lib/notice.mjs");
  if (PREVIOUS_BUILT_VERSION && compareVersions(NOTICE_VERSION, PREVIOUS_BUILT_VERSION) < 0) {
    throw new Error(
      `build_public: the notice version would move BACKWARDS — repo/modules/legal.json says ` +
      `"${NOTICE_VERSION}" and the last build published "${PREVIOUS_BUILT_VERSION}". Publishing ` +
      `older wording under a lower number would re-prompt everybody who has already agreed to ` +
      `"${PREVIOUS_BUILT_VERSION}", and their acceptance rows would name a version that is no ` +
      `longer current. Raise the version instead, or restore the newer wording.`
    );
  }
}

/* ---------- LEGAL-A, 9 August 2026 · A MAJOR BUMP DOES NOT PROMOTE ITSELF ----------
   INFORMATIONAL ONLY — this never throws and never changes what gets published. It exists
   because this build (repo/modules/legal.json's version 1.0 -> 2.0, the counsel-read Privacy
   Notice/Terms of Use/Accessibility Statement rewrite) is the first time this project has ever
   shipped a MAJOR version change, and driving it end to end here found something worth saying
   out loud every time it happens again, not just once in a report:

   netlify/lib/notice.mjs's seedBuiltIn() — the ONLY code path that ever writes a build's own
   `version` string verbatim into notice_versions — runs ONLY when that table is completely
   empty for this document (currentNotice()'s `if (!row) { await seedBuiltIn(...) }`). A doc_id
   that has ever been read before — every live deploy with a real member base, and every local
   rig anyone has already pointed at a kept database — is never empty, so this build's own
   version number does NOT become current on its own merely by deploying. Driven directly
   (copy a seeded 1.0 database forward, deploy 2.0 on top of it, read again): the site kept
   answering 1.0 until something explicitly minted a new revision.

   AND THE ONLY THING ON THE SITE THAT CAN MINT ONE — a director opening #/admin/notice and
   pressing Save — runs mergeNoticeDoc()/mergeEntryArray() (netlify/lib/merge.mjs), which is a
   PER-ID MERGE, not a replace. It is exactly right for its designed case (editing existing
   entries in place) and was never exercised, before this task, against a save whose entries
   carry an entirely different set of ids than what is already live. Driven directly against a
   freshly-seeded 1.0 database: saving this build's own 2.0 document through that path minted a
   new revision whose `sections`/`terms` arrays carried the 13+21 new entries AND the 8+14 OLD
   ids as empty stubs (tone survives from THEIRS, `h`/`html` come back `undefined` and vanish
   from the JSON) — because an id in BASE and THEIRS but absent from MINE has no code path that
   reads it as "this entry was deleted on purpose" the way the reverse (present in BASE/MINE,
   absent from THEIRS) already does.

   NEITHER of those is a defect in this build or in this file's own version-ordering guarantee
   above, which is unrelated and still correct. Both are pre-existing, general properties of
   the seeding gate and the merge algorithm, unrelated to the access array or anything else this
   task changed — reachable by ANY future document-content rewrite that swaps out its whole set
   of ids, not specific to this one. Printed here, plainly, so the person running this build
   sees it at the moment it matters rather than only in a report from the session that found it:
   getting the NEW text in front of members and re-prompting them for THIS kind of rewrite is
   not a side effect of deploying — it needs a deliberate step outside the ordinary editor, and
   this build cannot take that step or tell you which one is safe; only a person with direct
   database access should decide it, precisely because the ordinary path is proven to corrupt
   the document rather than replace it. */
{
  const majorOf = (v) => Number(String(v || "0").split(".")[0]) || 0;
  let previousBuilt = "";
  try { previousBuilt = (await import("../netlify/lib/notice.mjs")).NOTICE_VERSION; } catch (e) { previousBuilt = ""; }
  if (previousBuilt && majorOf(NOTICE_VERSION) > majorOf(previousBuilt)) {
    console.log(
      `build_public: MAJOR version change detected — "${previousBuilt}" -> "${NOTICE_VERSION}". ` +
      `On any database that has already been read from (any live deploy, any kept local rig), ` +
      `this number does NOT become current just by deploying, and using the ordinary #/admin/notice ` +
      `Save to push it there will corrupt the document (old ids survive as empty stubs — see this ` +
      `block's own comment above). Getting the new text live and re-prompting members needs a ` +
      `deliberate, separate step by someone with direct database access — decide that before this ` +
      `deploy goes out, not after.`
    );
  }
}

let BUILD_VERSION = "";
let readBytes = 0;
let wroteBytes = 0;
/* XSEC-2: each minified script's map and readable source, keyed by the script's path in public/. Filled by copy(),
   re-keyed when a script moves under assets/v/, and written to release-maps/ once the version is known. */
const privateMaps = new Map();

/* isPrivateNoticeSource() is imported from ops/publish.mjs, beside isGatedModule() and for the
   same reason: the rule that decides what the copy step leaves behind and the rule the finished
   directory is audited against have to be the same function, or a build and an audit of its own
   output can disagree. It used to be defined here, which was that second copy. (W2A, 8 Aug 2026.) */

/* The allowlist decides what travels — a file whose kind is not on it is simply not copied,
   and it is named in the build output rather than dropped in silence. `modules/README.md` is
   the one that was travelling: an internal note about how to add a module, on the CDN. */
/* Filled by copy() when it reaches app.js, written out below. Not a second list of admin
   strings — it IS what was taken out of the bundle, so the served copy and the stripped copy
   are the same bytes by construction. */
let adminText = null;
let adminTextCount = 0;

/* Finder and Spotlight write .DS_Store into any directory they index, INCLUDING one this build
   has just written. copy() has skipped the name since it was written, so nothing is ever copied
   in — these appear afterwards, in public/, in the window between the copy and the audit. Two
   things went wrong when one landed: it entered the BUILD_VERSION digest, so the same tree
   hashed to a different version depending on whether Finder had visited; and auditOutput() saw
   a file not on the allowlist and refused the build, which took ops/check.mjs down mid-pass.
   Deleted rather than exempted: the audit's promise is that nothing the browser should not see
   is in public/, and removing the file keeps that promise more directly than tolerating it.
   auditOutput() is untouched and stays exactly as strict. 25 August 2026. (This line also named `gates/leaks.mjs`,
   which does not exist; corrected 25 Oct 2026, XSEC-2.) */
function sweepAppleMetadata(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) sweepAppleMetadata(p);
    else if (name === ".DS_Store") fs.unlinkSync(p);
  }
}

/* Q20, 16 October 2026 — his answer: "Minify it". The scripts have been minified since LH-2 (5 October, below); the
   stylesheets were only stripped of comments, so the published CSS still carried every indent and line break. esbuild,
   already this build's minifier, now minifies them too — whitespace, the last semicolon of a block, zero units and
   colour spellings; it renames nothing and keeps every rule in the order the cascade has it. MEASURED BEFORE IT
   LANDED, 16 Oct 2026: the nine sheets, comment-stripped, 612 KB -> 572 KB raw and 115 KB -> 107 KB gzip; and
   the same pages drawn from a preview folded with minified sheets and one with the originals were pixel-identical
   at 1280 and 390 (scratch harness, recorded in QUEUE.md under Q20). No map: a stylesheet has no stack trace to read,
   and the browser's developer tools pretty-print it. The CRITICAL-SHELL extract below goes through the same call. */
function minCss(s) {
  return transformSync(s, { loader: "css", minify: true, legalComments: "none", charset: "utf8" }).code;
}

function copy(from, to) {
  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const name of fs.readdirSync(from)) {
      if (name === ".DS_Store") continue;
      copy(path.join(from, name), path.join(to, name));
    }
    return;
  }
  /* Ahead of the allowlist, because these two ARE an allowed kind — .json is exactly what a
     members' site serves. What disqualifies them is not their shape, it is that they are the
     organisation's authored content and it is now behind the session check. */
  if (isGatedModule(from)) {
    gated.push(path.relative(src, from));
    return;
  }
  /* W2A — and the same rule for a notice document that is NOT the public one. `legal.json` is
     published because a signed-out visitor has to be able to read it; the AI policy is an
     internal document and travels only inside the generated registry below, which the server
     hands out to a session. Read off the same NOTICE_SOURCES list the registry is built from,
     so the tier cannot drift from the body. */
  if (isPrivateNoticeSource(from)) {
    gated.push(path.relative(src, from));
    return;
  }
  /* Badger Compass — the question bank stays off the CDN; the server holds it in
     netlify/lib/builtin-compass.mjs (ops/publish.mjs, PRIVATE_DATA_FILES). */
  if (isPrivateDataSource(from)) {
    gated.push(path.relative(src, from));
    return;
  }
  /* Source-exposure fixes, 15 November 2026 — the fourth kind of private file: editor
     material the functions serve behind a session check (ops/publish.mjs,
     FUNCTION_SERVED_FILES). Not authored modules and not documents; working files whose
     readers are all signed-in editors. */
  if (isFunctionServed(from)) {
    served.push(path.relative(src, from));
    return;
  }
  if (!isAllowedOutputFile(from)) {
    skipped.push(path.relative(src, from));
    return;
  }
  const ext = path.extname(from).toLowerCase();
  if (![".js", ".css", ".html", ".json"].includes(ext)) {
    fs.copyFileSync(from, to);
    return;
  }
  let s = fs.readFileSync(from, "utf8");
  readBytes += Buffer.byteLength(s);
  try {
    if (ext === ".js") {
      if (path.basename(from) === "door.js") {
        /* The door carries the same demo sentinel as app.js — its demo fragments name
           the demo accounts — and gets the same excision, for the same reason. The
           sentinels are required: exciseDemo throws without them, so a door that lost
           its region stops the build rather than shipping the accounts. */
        s = exciseDemo(s);
      }
      if (path.basename(from) === "app.js") {
        /* THE BUNDLE SPLIT, and the order matters twice. exciseDemo FIRST, because the demo
           block sits above the admin region and cutting it moves every offset below. Comments
           LAST, because the ADMIN-TEXT markers the split reads ARE comments. */
        const split = stripAdminText(exciseDemo(s));
        adminText = split.text;
        adminTextCount = split.count;
        s = split.src;
      }
      s = stripJsComments(s);
      /* LH-2 and LH-4, 5 October 2026 — MINIFIED, WITH A MAP BESIDE IT. The Lighthouse run of 4 Oct counted ~83 KiB of
         unminified script on the sign-in page; every published script is now minified after its comments are gone, and
         gets `<name>.js.map`, so a stack trace still reads (beside it in public/ until 25 Oct 2026; in release-maps/ since,
         XSEC-2 below). The map's source is THIS file's text before the minify — the comment-stripped copy the site
         shipped until 5 Oct — so it holds nothing the published scripts did not. Only local names are shortened: esbuild leaves top-level names
         alone in a script, which is how these files share window-level functions. config.js is left as written, because
         this build rewrites its API_URL and BUILD_STAMP by pattern after the copy. */
      if (path.basename(from) !== "config.js") {
        const name = path.basename(to);
        /* THE MAP CARRIES NO COPY OF THE SOURCE (AM11 §0, 5 Oct 2026): with it embedded, app.js's map was 3.4 MB. The source
           it points at is `<name>.src.js` — the comment-stripped text, the same bytes the site shipped before minification.
           XSEC-2, 25 Oct 2026 — NEITHER IS PUBLISHED ANY MORE, and the script carries no `sourceMappingURL` line. His
           instruction of 24 Oct: "Stop packaging those artifacts or map directives/headers in `public/`." From 5 Oct to
           25 Oct both sat beside each script on the CDN, readable by anybody. They are HELD here and written, after the
           version is known, to release-maps/<version>/ outside public/ (see "the private maps" below), which is where a
           stack trace from the live site is resolved. */
        const srcName = name.replace(/\.js$/, ".src.js");
        const r = transformSync(s, { minify: true, sourcemap: "external", sourcefile: srcName, sourcesContent: false, legalComments: "none", charset: "utf8" });
        privateMaps.set(to, { src: s, map: r.map });
        s = r.code;
      }
    }
    else if (ext === ".css") s = minCss(stripCssComments(s));
    else if (ext === ".html") s = stripHtmlComments(s);
    else s = cleanJson(s);
  } catch (e) {
    throw new Error(`build_public: ${path.relative(src, from)} — ${e.message}`);
  }
  /* EXPOSURE FIX 1, 30 November 2026 — the application's own scripts are not written
     out at all. Their processed bytes (the same comment-stripped, minified text the
     static files used to carry) are collected here and derived below into
     netlify/lib/builtin-appscripts.mjs, which netlify/functions/app-scripts.mjs
     serves behind a session. auditOutput refuses any of them in the output. */
  if (isAppScript(from)) {
    appScriptBodies.set(path.relative(src, from).replace(/\\/g, "/"), s);
    return;
  }
  wroteBytes += Buffer.byteLength(s);
  fs.writeFileSync(to, s);
}

/* A clean wipe, because a stale file left in public/ is a file that ships. On a filesystem that
   refuses unlink — the Cowork device bridge is one; it can write and move but not delete — the
   wipe fails with EPERM and takes the whole build, the leak audit and the local rig down with it.
   Moving the directory aside is as good: the next build sees no public/ at all, and nothing stale
   can survive into the new one. On Netlify and on a normal disk the rmSync succeeds and this
   fallback never runs. Added 4 August 2026 after EPERM on public/LICENSE blocked every gate that
   needs a build.

   ENOTEMPTY joined the list on 25 August 2026, for the opposite reason: not a filesystem that
   refuses to unlink, but one where something else is WRITING while the wipe walks. Finder and
   Spotlight recreate .DS_Store as they index, and a file landing in a directory rmSync has
   already emptied makes the rmdir behind it fail ENOTEMPTY. It is a race, so it lands in a
   different place each run — ops/check.mjs starts a fresh rig per suite, and it took the whole
   pass down after six suites once and after two the next time. The move-aside below is immune:
   renaming the directory does not care what appeared inside it. */
try {
  fs.rmSync(out, { recursive: true, force: true });
} catch (e) {
  if (e.code !== "EPERM" && e.code !== "EACCES" && e.code !== "ENOTEMPTY") throw e;
  const aside = out + ".stale-" + process.pid;
  fs.renameSync(out, aside);
  console.log(`build_public: could not delete ${path.basename(out)}/ (${e.code}); moved it to ` +
    `${path.basename(aside)}/ instead. The build is clean; that directory is litter and can go.`);
}
fs.mkdirSync(out, { recursive: true });

for (const name of COPY) {
  const from = path.join(src, name);
  if (!fs.existsSync(from)) throw new Error(`build_public: missing ${name} in repo/`);
  copy(from, path.join(out, name));
}

/* Point the published copy at its own /api. Rewritten rather than templated, so a change to
   the repo's config.js (a new key, a comment) travels here without this script knowing
   about it. */
const cfgPath = path.join(out, "assets", "js", "config.js");
let cfg = fs.readFileSync(cfgPath, "utf8");
const before = cfg;
cfg = cfg.replace(/API_URL:\s*""/, 'API_URL: "/api"');
if (cfg === before) throw new Error('build_public: could not find API_URL: "" in config.js');
/* Q21 · A176's BUILD_STAMP is still stamped into this file, but at the END of the build rather
   than here — see "the version this build is" below. It has to wait, because it is no longer a
   clock reading: it is a digest of everything this build produced, and nothing has produced it
   all yet. `BUILD_STAMP: ""` is therefore still blank at this point on purpose. */
fs.writeFileSync(cfgPath, cfg);

/* Out of search results. The two authored files moved behind the session check on 1 August
   2026, so this is no longer standing in for a fix that had not happened — it is the ordinary
   position that a members' site does not belong in a search index. Paired with the
   X-Robots-Tag header in netlify.toml, because robots.txt is a request and a header is an
   instruction. */
fs.writeFileSync(path.join(out, "robots.txt"), "User-agent: *\nDisallow: /\n");

/* ---- the built-in training definitions, DERIVED for the backend ----
   A607, 31 July 2026. The server does not read the site's own data files, so for a built-in
   requirement it used to synthesise the definition as { id, title, note } — and returned
   module: "" and url: "" for something that has both. Everything downstream then degraded
   silently and plausibly: the member's row drew no book icon and no Start button, no module
   card could show its own due badge, and `completeRequirement`'s server guard could not fire
   at all, so "you must walk the module" was enforced by the browser alone.

   DERIVED, never hand-maintained: a list that has to be kept in step with another list is the
   defect class this repo has been bitten by four times. Netlify re-runs this script in its own
   build, so the generated file is always in step with the JSON that shipped beside it.
   gates/drift.mjs fails if the committed copy has gone stale.

   AITRAIN, 9 August 2026 — THREE MORE FIELDS, FOR THE SAME REASON AS THE FIRST FOUR. `assign`
   and `seed` are what netlify/actions/training.mjs's ensureBuiltInTraining() needs to know
   WHETHER a built-in may seed itself into training_plan and WHAT to seed its `assign` block
   with — the server cannot read repo/modules/training.json at runtime, so a built-in shipping
   `seed: true` with no path to this file would never be visible to the one function that acts
   on it. `completeFrom` is the same story for resolveFor()'s derived-completion check. None of
   the three is read by appliesTo(), which still takes `entry.assign` from the plan alone (see
   that function's own header in training.mjs) — this is only ever consulted for what a FRESH
   seed should start as, never for what is currently assigned. ops/p8_traintile.mjs:52 compares
   BUILT_IN_TRAINING against a 6-field reconstruction it builds by hand from this same JSON and
   will therefore report this file as no longer matching; that probe is not on this task's file
   list to widen, and the mismatch is the expected, reported consequence of clearing FACT 2's
   two blockers, not a sign either list is wrong. */
const trainingJson = JSON.parse(fs.readFileSync(path.join(src, "modules", "training.json"), "utf8"));
/* BAKE-IN, 28 November 2026 — the plan fields a requirement may carry (add/drop/off and
   the nine trainFields fields) ride along when training.json sets them, so a fresh store
   starts from the values production already runs. planOver() lays a stored plan row over
   the def key-wise, so a field the def carries is the floor, not a lock. */
const PLAN_FIELDS = ["add", "drop", "off", "mark", "icon", "colour", "ownerArea", "format", "optional", "sortOrder", "shortTitle", "category"];
const builtIns = (trainingJson.requirements || []).map((r) => {
  const def = {
    id: r.id, title: r.title || "", note: r.note || "",
    module: r.module || "", url: r.url || "", due: r.due || "",
    assign: r.assign || null, seed: !!r.seed, completeFrom: r.completeFrom || null,
  };
  for (const f of PLAN_FIELDS) if (r[f] !== undefined) def[f] = r[f];
  return def;
});
const generated =
  `/* GENERATED by ops/build_public.mjs from repo/modules/training.json. Do not edit.\n` +
  `   Why this file exists: the server cannot read the static site's data files, and a\n` +
  `   requirement whose module the server does not know is a rule the server cannot enforce.\n` +
  `   Regenerate with: node ops/build_public.mjs */\n\n` +
  `export const BUILT_IN_TRAINING = ${JSON.stringify(builtIns, null, 2)};\n\n` +
  `export const builtInDef = (id) => BUILT_IN_TRAINING.find((d) => d.id === id) || null;\n`;
const genPath = path.join(root, "netlify", "lib", "builtin-training.mjs");
const prevGen = fs.existsSync(genPath) ? fs.readFileSync(genPath, "utf8") : "";
if (prevGen !== generated) fs.writeFileSync(genPath, generated);

/* ---- THE BUILD STAMP ----
   VERSIONING CONVENTION, 28 November 2026 — fixes 2 and 5 of the website versioning
   audit, adopted as one convention across the three sites. Every build writes what it
   is into netlify/lib/build-info.mjs, where the backend can read it: the version from
   package.json, the commit being built (Netlify's COMMIT_REF, or this tree's HEAD when
   building on the Mac), the build's context, when it was built, and the highest
   migration the code carries. Admin › Maintenance › Health reads it
   (netlify/actions/health.mjs) and pairs that migration number with the database's own
   record, so a publish whose code arrived but whose migrations did not shows as
   exactly that.
   DERIVED, never hand-maintained, for the reason written above: Netlify re-runs this
   script in its own build, so the stamp on the live site is the build that shipped,
   not a copy somebody remembered to update. The committed copy is what a local run
   reads, and it names the tree as it stood when it was last built here. */
{
  const stampPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  let stampCommit = "";
  if (/^[0-9a-f]{7,40}$/i.test(process.env.COMMIT_REF || "")) stampCommit = process.env.COMMIT_REF;
  else {
    try {
      stampCommit = execFileSync("git", ["--no-optional-locks", "rev-parse", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch { /* no git here: the stamp still names the version; it only cannot name the commit */ }
  }
  const migDir = path.join(root, "netlify", "database", "migrations");
  const migNames = fs.existsSync(migDir) ? fs.readdirSync(migDir).filter((n) => /^\d+/.test(n)).sort() : [];
  const stampInfo = {
    version: String(stampPkg.version || ""),
    commit: stampCommit.slice(0, 8),
    builtAt: new Date().toISOString(),
    context: String(process.env.CONTEXT || "local"),
    migration: migNames.length ? migNames[migNames.length - 1].match(/^\d+/)[0] : "",
  };
  const generatedInfo =
    `/* GENERATED by ops/build_public.mjs. Do not edit.\n` +
    `   The build stamp: what this build is, written where the backend can read it.\n` +
    `   Regenerate with: node ops/build_public.mjs */\n\n` +
    `export const BUILD_INFO = ${JSON.stringify(stampInfo, null, 2)};\n`;
  const infoPath = path.join(root, "netlify", "lib", "build-info.mjs");
  const prevInfo = fs.existsSync(infoPath) ? fs.readFileSync(infoPath, "utf8") : "";
  if (prevInfo !== generatedInfo) fs.writeFileSync(infoPath, generatedInfo);
}

/* ---- the two authored files, DERIVED for the backend ----
   Q20 part two, 1 August 2026. Same mechanism as the training definitions above and for the
   same reason — the server cannot read the static site's data files — but with the direction
   reversed: these are not a summary the server needs alongside a published file, they are the
   ONLY copy a browser can reach, because the copy step above refuses to publish them.

   Run through `cleanJson` exactly as the CDN copy would be, so the signed-in content and the
   published content are the same content by construction rather than by inspection. A member
   sees the same page they saw yesterday; what changed is who may fetch it.

   DERIVED, never hand-maintained, for the reason written above: a list kept in step with
   another list is the defect class this repo has been bitten by four times. Netlify re-runs
   this script in its own build, and gates/drift.mjs fails if the committed copy is stale. */
const gatedContent = {};
for (const id of GATED_MODULES) {
  const from = path.join(src, "modules", `${id}.json`);
  if (!fs.existsSync(from)) throw new Error(`build_public: missing modules/${id}.json — it is gated, so nothing else serves it`);
  gatedContent[id] = JSON.parse(cleanJson(fs.readFileSync(from, "utf8")));
}
/* SWP-59 (AUTHZ-5, his ruling of 5 Oct 2026) — which gated training pages the FILE ships hidden, so moduleContent can
   refuse a hidden one to a member without a copy of the registry of its own: a page with no stored visibility is hidden
   when repo/modules/registry.json says so, exactly as the client's applyModuleVisibility() resolves it. */
const regDoc = JSON.parse(cleanJson(fs.readFileSync(path.join(src, "modules", "registry.json"), "utf8")));
const gatedShippedHidden = ((regDoc && regDoc.modules) || []).filter((m) => m && m.hidden && GATED_MODULES.includes(m.id)).map((m) => m.id).sort();
const generatedContent =
  `/* GENERATED by ops/build_public.mjs from repo/modules/*.json. Do not edit.\n` +
  `   Why this file exists: these modules are deliberately NOT published to the CDN, so this\n` +
  `   is the only copy a browser can reach — handed out by the moduleContent action, tier\n` +
  `   user. Regenerate with: node ops/build_public.mjs */\n\n` +
  `export const GATED_CONTENT = ${JSON.stringify(gatedContent)};\n\n` +
  `export const gatedContentOf = (id) =>\n` +
  `  Object.prototype.hasOwnProperty.call(GATED_CONTENT, id) ? GATED_CONTENT[id] : null;\n\n` +
  `/* the gated pages repo/modules/registry.json ships hidden (SWP-59) */\n` +
  `export const GATED_SHIPPED_HIDDEN = ${JSON.stringify(gatedShippedHidden)};\n`;
const genContentPath = path.join(root, "netlify", "lib", "builtin-content.mjs");
const prevGenContent = fs.existsSync(genContentPath) ? fs.readFileSync(genContentPath, "utf8") : "";
if (prevGenContent !== generatedContent) fs.writeFileSync(genContentPath, generatedContent);

/* ---- the admin words, DERIVED for the backend — THE BUNDLE SPLIT ----
   Ruled 2026-08-14 and confirmed twice: "admin strings are served from the function's response,
   not from the static files", then "Actually I want it before the screens." The same direction
   as the two authored files above: this is the ONLY copy a browser can reach, because copy()
   took it out of the published app.js on the way past.

   THIS IS NOT A SECOND LIST. It is literally what was stripped, handed back — so the served
   copy and the stripped copy are the same bytes by construction. The guards live in
   stripAdminText(): the markers must exist exactly once each, the count must clear a floor, no
   key may be used both inside and outside the admin region, and no key may carry two different
   built-ins. Any of those throws and takes the build with it, which is the point. */
if (!adminText) throw new Error("build_public: the admin words were never collected — copy() did not reach repo/assets/js/app.js");
const generatedAdminText =
  `/* GENERATED by ops/build_public.mjs from the ADMIN-TEXT region of repo/assets/js/app.js.\n` +
  `   Do not edit. Why this file exists: those built-in strings are deliberately NOT in the\n` +
  `   published bundle any more, so this is the only copy a browser can reach — handed out by\n` +
  `   the adminText action, tier admin. Regenerate with: node ops/build_public.mjs */\n\n` +
  `export const ADMIN_TEXT = ${JSON.stringify(adminText)};\n\n` +
  `export const adminTextAll = () => ADMIN_TEXT;\n`;
const genAdminTextPath = path.join(root, "netlify", "lib", "builtin-admintext.mjs");
const prevGenAdminText = fs.existsSync(genAdminTextPath) ? fs.readFileSync(genAdminTextPath, "utf8") : "";
if (prevGenAdminText !== generatedAdminText) fs.writeFileSync(genAdminTextPath, generatedAdminText);

/* ---- the arrangeable Home cards, DERIVED for the backend ----
   Home batch 4, 14 August 2026. The FOURTH use of this same path and for the one reason that
   keeps producing it: THE SERVER DOES NOT READ THE SITE'S OWN DATA FILES. `savePrefObject`
   has to refuse a `homeLayout` naming a card the build does not ship — and it can only do
   that if it holds the list. Hand-maintaining a second copy in netlify/ is the defect class
   this repo has been bitten by four times, so it is derived here, from the one declaration in
   repo/modules/registry.json, and gates/drift.mjs fails if the committed copy is stale.

   The ids are the DOM ids renderHome() already emits, with two deliberate exceptions written
   as their own names: the directorate grid is a block list rather than a card, and the
   Instagram viewer and the concerns strip carry ids that do not match their section. Those
   three are mapped in ONE place, in app.js's HOME_CARD_EL, and this list is what that map is
   checked against at boot. */
const regForCards = JSON.parse(fs.readFileSync(path.join(src, "modules", "registry.json"), "utf8"));
const homeCards = ((regForCards.home && regForCards.home.cards) || []).map((c) => ({
  id: String(c.id || ""), label: String(c.label || ""), full: !!c.full,
}));
if (!homeCards.length) throw new Error("build_public: registry.json home.cards is empty — savePrefObject would then reject every layout");
for (const c of homeCards) {
  if (!/^[a-z0-9-]{2,40}$/.test(c.id)) throw new Error(`build_public: home card id "${c.id}" is not a plain slug`);
  if (!c.label) throw new Error(`build_public: home card "${c.id}" has no label — the Arrange dialog has nothing to call it`);
}
if (new Set(homeCards.map((c) => c.id)).size !== homeCards.length) {
  throw new Error("build_public: registry.json home.cards has a duplicate id — an order built from it could not round-trip");
}
const generatedCards =
  `/* GENERATED by ops/build_public.mjs from repo/modules/registry.json. Do not edit.\n` +
  `   Why this file exists: the server cannot read the static site's data files, and\n` +
  `   savePrefObject must refuse a homeLayout naming a card the build does not ship.\n` +
  `   Regenerate with: node ops/build_public.mjs */\n\n` +
  `export const HOME_CARDS = ${JSON.stringify(homeCards)};\n\n` +
  `export const HOME_CARD_IDS = HOME_CARDS.map((c) => c.id);\n\n` +
  `export const isHomeCard = (id) => HOME_CARD_IDS.indexOf(id) !== -1;\n`;
const genCardsPath = path.join(root, "netlify", "lib", "builtin-homecards.mjs");
const prevGenCards = fs.existsSync(genCardsPath) ? fs.readFileSync(genCardsPath, "utf8") : "";
if (prevGenCards !== generatedCards) fs.writeFileSync(genCardsPath, generatedCards);

/* ---- the notice's version and fingerprint, DERIVED for the backend ----
   L2, 4 August 2026. The third use of this same path, and deliberately the same one: the
   server cannot read the static site's data files, and here it must record what a member
   agreed to. The values were computed and cross-checked at the top of this file, next to the
   gated-list check, because a disagreement has to stop the build before anything is written.

   THE CLIENT NEVER SUPPLIES ANY OF THIS. `acceptNotice` takes no version and no hash; it reads
   them from this file. That is the whole reason the derivation exists rather than a field on
   the request — a version the caller names is a version the caller chooses.

   The hash is of the POST-cleanJson bytes, so it is the digest of the copy the CDN serves
   rather than of the indented source on disk. Get that wrong and every stored hash is a
   plausible answer to a question nobody can check.

   L3-A ADDS THE BODY ITSELF, and it is the same argument carried one step further. The server
   now seeds this text into `notice_versions` on first read, which is what makes the acceptance
   rows L2 has already written against version 1.0 reproducible: without it those rows name a
   document the database has never held. A digest can only confirm a text somebody already has.

   NOTICE_BODY AND NOTICE_SHA256 COME FROM ONE CALL (`noticeServed`, at the top of this file),
   so the stored bytes are exactly the bytes that were hashed. Deriving them separately would
   be the one mistake here that nothing downstream could detect. */
const generatedNotice =
  `/* GENERATED by ops/build_public.mjs from repo/modules/legal.json. Do not edit.\n` +
  `   Why this file exists: the server records WHICH document a member agreed to and the\n` +
  `   SHA-256 of the exact bytes served, and it cannot read the site's data files to find\n` +
  `   out. The client never supplies either value. NOTICE_SHA256 is the digest of the\n` +
  `   post-cleanJson bytes — what public/modules/legal.json contains, not the source.\n` +
  `   NOTICE_BODY is those same bytes, from the same call, so the text the server stores\n` +
  `   and the hash it stores beside it cannot have come from different derivations.\n` +
  `   W2A: the four constants below are the PRIVACY NOTICE and are unchanged. NOTICE_DOCS\n` +
  `   at the foot of this file is every document that may be agreed to, this one included.\n` +
  `   Regenerate with: node ops/build_public.mjs */\n\n` +
  `export const NOTICE_DOC_ID = ${JSON.stringify(NOTICE_DOC_ID)};\n` +
  `export const NOTICE_VERSION = ${JSON.stringify(NOTICE_VERSION)};\n` +
  `export const NOTICE_SHA256 = ${JSON.stringify(NOTICE_SHA256)};\n` +
  `export const NOTICE_BODY = ${JSON.stringify(NOTICE_BODY)};\n` +
  `\n/* W2A · EVERY DOCUMENT THAT MAY BE AGREED TO, keyed by the id an acceptance row carries.\n` +
  `   AN ADDITION, NEVER A REPLACEMENT. The four constants above are unchanged and still mean\n` +
  `   the privacy notice; ${JSON.stringify(NOTICE_DOC_ID)}'s entry here IS those four constants rather than a\n` +
  `   second copy of them, so the registry and the constants cannot disagree about the document\n` +
  `   every existing acceptance row names. Every other entry carries its own body and the digest\n` +
  `   of those same bytes, from one noticeServed() call each.\n` +
  `   ${JSON.stringify(NOTICE_DOC_ID)} is the ONLY document published to the CDN. The rest are handed out by the\n` +
  `   server to a session and exist on no public URL. */\n` +
  `export const NOTICE_DOCS = {\n` +
  NOTICE_DOCS.map((d) => (d.cdn
    ? `  ${JSON.stringify(d.id)}: { id: NOTICE_DOC_ID, version: NOTICE_VERSION, sha256: NOTICE_SHA256, body: NOTICE_BODY, cdn: true },\n`
    : `  ${JSON.stringify(d.id)}: { id: ${JSON.stringify(d.id)}, version: ${JSON.stringify(d.version)}, sha256: ${JSON.stringify(d.sha256)}, body: ${JSON.stringify(d.body)}, cdn: false },\n`
  )).join("") +
  `};\n\n` +
  `export const NOTICE_DOC_IDS = ${JSON.stringify(NOTICE_DOCS.map((d) => d.id))};\n\n` +
  `/* null for an id the registry does not carry — a real answer, and the one the server turns\n` +
  `   into a refusal rather than into a silent fall back to the privacy notice's text. */\n` +
  `export const noticeDocOf = (id) =>\n` +
  `  Object.prototype.hasOwnProperty.call(NOTICE_DOCS, id) ? NOTICE_DOCS[id] : null;\n`;
const genNoticePath = path.join(root, "netlify", "lib", "builtin-notice.mjs");
const prevGenNotice = fs.existsSync(genNoticePath) ? fs.readFileSync(genNoticePath, "utf8") : "";
if (prevGenNotice !== generatedNotice) fs.writeFileSync(genNoticePath, generatedNotice);

/* ---- the resource library, DERIVED for the backend ----
   SPILL-INTRANET, 9 October 2026. The sixth use of this same path and for the same reason: Badger SPILL's
   `spillResourceExport` (netlify/actions/spill.mjs) answers from the library members see, and the server cannot read
   repo/modules/resources.json. The derivation keeps its own home, netlify/lib/derive-builtin-resources.mjs, which
   still runs on its own; the build calls it so the copy the function ships and the library beside it cannot part,
   which is the debt that file and derive-builtin-lists.mjs both recorded. A missing or empty library throws there
   and takes the build with it. */
const { deriveResources, renderGenerated: renderResources } = await import("../netlify/lib/derive-builtin-resources.mjs");
const generatedResources = renderResources(deriveResources(src));
const genResourcesPath = path.join(root, "netlify", "lib", "builtin-resources.mjs");
const prevGenResources = fs.existsSync(genResourcesPath) ? fs.readFileSync(genResourcesPath, "utf8") : "";
if (prevGenResources !== generatedResources) fs.writeFileSync(genResourcesPath, generatedResources);

/* ---- THE SHELL'S OWN CSS, LIFTED INTO index.html ----
   P1-A3 round 1, 5 August 2026. A1 put the header, the wordmark and the finished nav in the
   browser's FIRST painted frame; A3 then measured how far away that frame was — 13.1 s, and
   3.1 s once the font stylesheet came off the critical path. It could go no further by making
   files smaller, and the reason is a floor rather than a slow file: on a 400 ms round trip the
   document is not in hand before ~1.2 s, and a stylesheet DISCOVERED INSIDE it cannot begin
   arriving before ~1.6 s. So the rules that draw the shell stop being a discovered file and
   travel inside the HTML, where they cost no round trip at all.

   EXTRACTED, NEVER RETYPED, AND THAT IS THE WHOLE DESIGN. Two hand-maintained copies of one set
   of rules is a defect the first time somebody edits one, and it is the defect class this repo
   has been bitten by four times. The rules keep exactly one home — repo/assets/css/intranet.css
   — and the parts of it that belong in the first painted frame are bracketed there by
   CRITICAL-SHELL start and end markers. This lifts what is between them, in file order, so the
   cascade among the extracted rules is the cascade they have in the sheet. Somebody who needs a
   new rule in the first frame moves a marker; nobody ever pastes.

   IT THROWS RATHER THAN SKIPPING QUIETLY, four times over: no markers, unbalanced markers, an
   implausibly small extract, or a missing placeholder would each produce a build that looks
   perfect and ships a white first second — and nothing downstream would say so. */
{
  /* TWO SHEETS, IN LOAD ORDER — 27 August 2026 (port plan, phase C). The tokens the shell
     rules read used to be a :root block inside intranet.css's first marked region; they now
     live in tokens.css, which is the one token file. tokens.css loads AFTER intranet.css in
     index.html, so its region is lifted after intranet.css's, and the inline copy keeps the
     cascade the sheets have. A sheet that is expected to carry a region and carries none is a
     build error, for the same reason it always was: the shell would paint without it. */
  const OPEN = "/" + "* CRITICAL-SHELL:START *" + "/";
  const CLOSE = "/" + "* CRITICAL-SHELL:END *" + "/";
  const parts = [];
  let opens = 0;
  for (const sheet of ["intranet.css", "tokens.css"]) {
    const cssSrc = fs.readFileSync(path.join(src, "assets", "css", sheet), "utf8");
    const n = cssSrc.split(OPEN).length - 1;
    const closes = cssSrc.split(CLOSE).length - 1;
    if (!n) throw new Error(`build_public: no CRITICAL-SHELL region in ${sheet} — index.html would ship a shell block missing it and the shell would not paint right until the sheet landed`);
    if (n !== closes) throw new Error(`build_public: the CRITICAL-SHELL markers in ${sheet} do not balance — ${n} start(s), ${closes} end(s)`);
    opens += n;
    let at = 0;
    for (;;) {
      const a = cssSrc.indexOf(OPEN, at);
      if (a < 0) break;
      const b = cssSrc.indexOf(CLOSE, a);
      if (b < 0) throw new Error(`build_public: a CRITICAL-SHELL region in ${sheet} was opened and never closed`);
      parts.push(cssSrc.slice(a + OPEN.length, b));
      at = b + CLOSE.length;
    }
  }
  /* Through the SAME comment stripper and (Q20) the same minifier the published stylesheet goes
     through, so the inline copy and the file copy are one derivation rather than two. */
  const critical = minCss(stripCssComments(parts.join("\n"))).trim();
  if (critical.length < 1000) throw new Error(`build_public: the CRITICAL-SHELL extract is only ${critical.length} B — that is not a shell, and a marker in the wrong place is the likeliest reason`);
  /* A literal end tag inside the block would close the style element early and put CSS on the
     page as text. Nothing in the marked regions carries one today; this is what says so. */
  if (/<\/style/i.test(critical)) throw new Error("build_public: the CRITICAL-SHELL extract contains a style end tag — it cannot be inlined");
  /* THE ANCHOR IS THE TAG THIS BLOCK EXISTS TO GET AHEAD OF, and it is an anchor rather than a
     placeholder for a reason worth writing down: ops/publish.mjs REFUSES to publish HTML that
     carries a <style> element at all, because its comment stripper is not safe around one — so
     a placeholder in repo/index.html would fail the build before this line ever ran. The block
     goes in AFTER the stripping, immediately BEFORE the stylesheet it front-runs, which is also
     the order the cascade needs: when intranet.css finally lands its own rules win at equal
     specificity and the settled page is the page it always was. */
  const idxFile = path.join(out, "index.html");
  let idxHtml = fs.readFileSync(idxFile, "utf8");
  /* F4 of the source-exposure audit, 15 November 2026: the demo banner is demo-mode chrome
     and DEMO is false in this build, so the element can never show; its sentence comes out
     of the published page here (ops/publish.mjs, exciseDemoChrome — exactly one banner in
     the source, or the build stops). The folded preview keeps it: the preview IS the demo. */
  idxHtml = exciseDemoChrome(idxHtml);
  const ANCHOR = '<link rel="stylesheet" href="assets/css/intranet.css"';
  if (idxHtml.split(ANCHOR).length - 1 !== 1) throw new Error("build_public: index.html does not name assets/css/intranet.css exactly once — the critical shell block has nowhere to go");
  idxHtml = idxHtml.replace(ANCHOR, '<style id="critical-shell">' + critical + "</style>\n" + ANCHOR);
  fs.writeFileSync(idxFile, idxHtml);
  console.log(`build_public: critical shell CSS inlined into index.html — ${opens} marked region(s), ${critical.length} B after comment stripping`);
}

/* ---- THE VERSION THIS BUILD IS, AND THE ADDRESSES THAT CARRY IT ----
   P1-A3, 5 August 2026. A long cache rule and a per-build version are one change or neither:
   `Cache-Control: immutable` on an unversioned path is how a member ends up holding yesterday's
   app.js after a deploy with nobody able to tell them how to fix it. So netlify.toml's immutable
   rule names /assets/v/* and only /assets/v/*, and this is the half that puts anything there.

   THE VERSION IS A CONTENT HASH, NOT A TIMESTAMP, and the difference is the whole point of
   having one. BUILD_STAMP used to be `"b" + the current second`, so every deploy invalidated
   every module JSON whether or not one byte of it had changed — a cache-buster wearing the
   costume of a cache key. This is the SHA-256 of every file this build wrote, each one hashed
   with the path it was written to, in sorted order: two builds of the same source produce the
   same version and a browser keeps what it already holds; one changed byte anywhere produces a
   different one and every address moves at once.

   IT IS COMPUTED BEFORE THE STAMP IS WRITTEN, which is what keeps it from chasing its own tail:
   config.js still says `BUILD_STAMP: ""` while it is being hashed, so the digest is of the
   build's real content and not partly of itself. A genuine edit to config.js still moves the
   version, because those bytes are in the hash too.

   WHAT IS VERSIONED, AND WHAT IS DELIBERATELY NOT. The files listed in VERSIONED below — the
   ones index.html names by address, and the list is the count — move to /assets/v/<version>/
   and index.html is rewritten to point at them; the module JSON
   keeps `?v=<version>`, which is the same fact carried the way loadJSON() already reads it.
   The images under assets/img/ are NOT moved: their addresses are composed at runtime — in
   app.js's imgSrc() (N1, 8 August 2026: window.__IMG_PATHS__, the generated manifest at
   assets/js/img-manifest.js, falling back to a guessed "assets/img/photos/" + file only for a
   filename the manifest does not carry) and in module-skills.js ("assets/img/skills/" + file)
   — and in the authored JSON. Giving them a versioned base means editing files this task is not
   licensed to touch. They keep the default cache treatment — no long rule reaches them, which
   is the safe half of the pair. img-manifest.js itself is ALSO not in VERSIONED: it is data,
   not code that changes shape often, and it stays at its plain address for the same reason the
   images it describes do. Said out loud rather than left as a gap; it is written up for
   whoever holds the next asset task. */
{
  sweepAppleMetadata(out);
  const files = [];
  (function walk(d) {
    for (const name of fs.readdirSync(d).sort()) {
      const p = path.join(d, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  })(out);
  const h = crypto.createHash("sha256");
  for (const p of files.sort()) {
    h.update(path.relative(out, p).split(path.sep).join("/"));
    h.update("\0");
    h.update(fs.readFileSync(p));
    h.update("\0");
  }
  /* EXPOSURE FIX 1, REVIEWED (30 November 2026): the thirteen application scripts never
     enter the output walked above — the copy step collects them for the session-gated
     function instead — so without this fold an application-only change kept the previous
     stamp, and the door's stamped addresses named the same build over and over. Their
     processed bytes are hashed here too, in APP_SCRIPT_FILES order, so the stamp names
     the whole build, gated files included. */
  for (const rel of APP_SCRIPT_FILES) {
    h.update(rel);
    h.update("\0");
    h.update(appScriptBodies.get(rel) || "");
    h.update("\0");
  }
  BUILD_VERSION = "v" + h.digest("hex").slice(0, 12);

  /* The stamp, into the copy that was left blank above. Throws rather than skipping quietly for
     the same reason the API_URL rewrite does: a published config.js that silently kept the
     blank would fall back to `Date.now()` in loadJSON() and re-download 339 KB of module JSON on
     every single page load, and nothing downstream would ever say so. */
  const stampSrc = fs.readFileSync(cfgPath, "utf8");
  const stamped = stampSrc.replace(/BUILD_STAMP:\s*""/, `BUILD_STAMP: "${BUILD_VERSION}"`);
  if (stamped === stampSrc) throw new Error('build_public: could not find BUILD_STAMP: "" in config.js');
  fs.writeFileSync(cfgPath, stamped);

  /* The seven addresses index.html writes down. Moved, not copied: a bare unversioned twin left
     beside them is a path that can still be requested, cannot be long-cached, and would make the
     criterion's own assertion ("app.js is never fetched by a bare unversioned path") true of the
     HTML and false of the site.
     config.js IS in this list, and round 2 of P1-A3 is the reason that is worth a sentence. It
     was inlined into index.html to save the one round trip still standing in front of the shell,
     and the change was reverted after measurement: see the note at the foot of this file. */
  /* WAVE D, 11 August 2026 — THE REBUILD'S FOUNDATION IS IN THIS LIST, not exempt from it.
     repo/index.html now loads four more scripts (assets/js/ui/{dom,components,router,shell}.js)
     and three more sheets (assets/css/{tokens,base,components}.css). Every one of them is a
     file index.html names by address, which is exactly the membership test this list has always
     applied — so they are versioned like the other seven rather than special-cased into staying
     at a bare path. Two things fall out of that and both are the point: netlify.toml's
     `immutable` rule reaches /assets/v/* and nothing else, so an unversioned foundation sheet
     could not be long-cached at all; and a bare unversioned twin left in public/ would be a
     path that can still be requested, which is the fault the note above describes.
     THEY ARE LISTED IN CASCADE ORDER, so a reader of this list sees the same order the page
     does. The order here has no effect on the output — each entry is moved and rewritten
     independently — but a list that disagreed with index.html would invite the wrong edit. */
  /* THIS ARRAY IS THE COUNT. Four places — the two comments above, docs/BUILD-AND-DEPLOY.md and
   netlify.toml's long-cache rule — said "the seven files index.html names" while this list held
   eighteen, and the number is the reader's model of what the immutable cache covers: somebody
   checking whether a new asset is protected counts seven, finds eleven more, and cannot tell
   whether the list grew or the rule was widened. Corrected 16 September 2026 (CONT-10); all four
   now point here instead of carrying a number. */
  /* LAZY-PAGE-MODULES, 13 November 2026 — pages/events.js, pages/projects.js and editor.js
     are NOT in this list, on purpose: nothing in index.html names them any more (app.js
     fetches them through lazyJs() at their bare addresses, the copy-index.js arrangement),
     so a versioned name would strand them. What loads them is governed in app.js, beside
     copyIndexLoad. */
const VERSIONED = [
    "assets/js/config.js", "assets/js/a11y.js",
    "assets/js/motion.js", "assets/js/icon-motion.js",
    /* The application's scripts are not here any more (exposure fix 1, 30 November
       2026): they are not published files, so there is nothing to version. The door
       asks for them at their plain addresses with the build stamp as the query —
       the stamp is hashed over their bytes too, so an application-only change is
       a new build — and the function answers them private and no-store, so a load
       always asks and an ended session stops the code at the next load. */
    "assets/css/tokens.css", "assets/css/base.css", "assets/css/components.css",
    "assets/css/pages.css", "assets/css/training.css", "assets/css/icon-motion.css",
    "assets/css/intranet.css", "assets/css/skills-guide.css", "assets/css/a11y.css",
  ];
  const idxPath = path.join(out, "index.html");
  let idx = fs.readFileSync(idxPath, "utf8");
  for (const rel of VERSIONED) {
    const from = path.join(out, rel);
    if (!fs.existsSync(from)) throw new Error(`build_public: ${rel} is not in the build — it cannot be versioned`);
    const to = path.join(out, "assets", "v", BUILD_VERSION, rel.replace(/^assets\//, ""));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    /* its private map and source follow it to the versioned path, so release-maps/ mirrors the address a stack trace
       names (XSEC-2; until 25 Oct 2026 the two files were renamed here beside it, in public/) */
    if (privateMaps.has(from)) { privateMaps.set(to, privateMaps.get(from)); privateMaps.delete(from); }
    const href = `assets/v/${BUILD_VERSION}/` + rel.replace(/^assets\//, "");
    const was = idx;
    idx = idx.split(`"${rel}"`).join(`"${href}"`);
    if (idx === was) throw new Error(`build_public: index.html does not name ${rel} — the versioned copy would be unreachable`);
    /* Shared motion/tokens also serve the standalone doors. They use the exact same
       versioned bytes as Connect; no bare twin or separate preference implementation. */
    for (const page of ["public-sso.html", "spill-sso.html", "spill-welcome.html"]) {
      const file = path.join(out, page);
      const source = fs.readFileSync(file, "utf8");
      const rewritten = source.split(`"${rel}"`).join(`"${href}"`);
      if (rewritten !== source) fs.writeFileSync(file, rewritten);
    }
  }
  if (idx.includes('"assets/js/app.js"')) throw new Error("build_public: index.html still names app.js by its bare path");
  /* LH-1, 5 October 2026 — THE MAP OF THE SITE IS ASKED FOR WITH THE PAGE. boot() fetches modules/registry.json only
     after app.js has run, and nothing is drawn — the sign-in page included — until it lands: Lighthouse's network log of
     4 Oct showed that one request standing between the script and every image on the sign-in page. Preloading it from
     the page head starts it beside the scripts. The address is loadJSON()'s own, `?v=` and the build's stamp, and the
     preload's credentials mode (crossorigin="anonymous" — same-origin) is fetch()'s default, so the browser reuses it. */
  {
    const pre = `<link rel="preload" href="modules/registry.json?v=${BUILD_VERSION}" as="fetch" crossorigin="anonymous">\n`;
    const at = idx.indexOf("</head>");
    if (at < 0) throw new Error("build_public: index.html has no </head> to put the registry preload in");
    idx = idx.slice(0, at) + pre + idx.slice(at);
  }

  fs.writeFileSync(idxPath, idx);
  /* Empty directories left where the versioned files used to be would publish nothing and
     confuse the next reader of public/. Walked from the leaves up rather than named one by
     one, because the list above now reaches into assets/js/ui/ and the next wave will add
     assets/js/pages/ and assets/js/core/ — a hardcoded pair of directory names would have
     left an empty assets/js/ui/ behind in silence, which is the same class of "the list and
     the tree drifted" fault the VERSIONED note above exists to prevent. */
  (function pruneEmpty(dir) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
    for (const name of fs.readdirSync(dir)) pruneEmpty(path.join(dir, name));
    if (dir !== out && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  })(path.join(out, "assets"));
}

/* ---- WHY config.js IS STILL A SEPARATE FILE, AND WHAT IT COSTS ----
   P1-A3 round 2, 5 August 2026. It was inlined into index.html by exactly the machinery above
   this comment — extracted from the published copy, moved into the tag rather than beside it —
   because it was the last round trip standing in front of the shell: 814 B, parser-blocking at
   the top of the body, finishing at ~880 ms against a 1,000 ms criterion the shell was meeting
   by 40 ms. Inlining worked, and the shell painted at 506 ms instead of 960 ms.

   IT WAS REVERTED, and the reason is the kind that is only ever found by measuring. Being a
   SEPARATE FILE was doing a second job nobody had written down: the parser stops dead at that
   tag with nothing of the body yet parsed, and stays stopped for one round trip — during which
   the whole of this small document arrives. When the script finally runs, the parser sweeps
   through the rest in one go and the first painted frame carries the FINISHED nav. Inline, the
   stall is zero, so Chrome paints a partially parsed document and the nav assembles on screen.
   Measured on the throttled rig, ops/_probe_firstpaint.mjs: 34 passed / 1 failed became 30
   passed / 5 failed — nav item counts across 570 painted frames went [9] -> [4,9], header
   heights [119] -> [65,119]px, a member's nav [8] -> [4,8], the Admin item gained a flicker
   (visibility flips [false@510, true@547, false@6584]), and cumulative layout shift went 0.1409
   -> 0.1800 with the browser naming #site-nav. Every one of those is A1's round-1 work, undone.

   So the 400 ms is buying something real, and anyone who reaches for this saving again needs an
   answer to the partial-paint problem first — reserving the nav's finished height would be one,
   and it is a layout decision rather than a build one. */

/* The leak audit runs inside the build, not beside it, so a leak stops the publish instead of
   being found on the CDN. ops/cal_publish.mjs runs the same function over a copy, without rebuilding. (This used to
   say `gates/leaks.mjs`, which does not exist; corrected 25 Oct 2026, XSEC-2.) */
sweepAppleMetadata(out);
/* ---- THE EDITOR'S COPY FILES AND THE SEARCH VOCABULARY, DERIVED for the functions ----
   Source-exposure fixes, 15 November 2026. The copy files travel VERBATIM, as text: the
   index is a script with methods of its own, and what netlify/functions/editor-copy.mjs
   serves has to be the file as written — the same bytes the static file used to carry.
   The vocabulary is data, so it travels as data, cleanJson'd by the same rule every
   shipped JSON is derived by. Both writes are write-if-changed, like the notice registry
   above, so a build that changes nothing rewrites nothing. */
const copyIndexText = fs.readFileSync(path.join(src, "assets/js/copy-index.js"), "utf8");
const copyTextText = fs.readFileSync(path.join(src, "assets/js/copy-text.js"), "utf8");
const generatedCopy =
  `/* GENERATED by ops/build_public.mjs from repo/assets/js/copy-index.js and repo/assets/js/copy-text.js. Do not edit.\n` +
  `   Why this file exists: the two copy files are editor material — every built-in string on the site,\n` +
  `   88 of them admin-scoped — and they are no longer published as static files. netlify/functions/\n` +
  `   editor-copy.mjs serves them at their own addresses to a signed-in director or super admin, and a\n` +
  `   Netlify function cannot read the static site's files, so the bytes travel here, verbatim: the\n` +
  `   index is a script with methods of its own, and what is served has to be the file as written. */\n\n` +
  `export const COPY_INDEX_JS = ${JSON.stringify(copyIndexText)};\n\n` +
  `export const COPY_TEXT_JS = ${JSON.stringify(copyTextText)};\n`;
const genCopyPath = path.join(root, "netlify", "lib", "builtin-copy.mjs");
const prevGenCopy = fs.existsSync(genCopyPath) ? fs.readFileSync(genCopyPath, "utf8") : "";
if (prevGenCopy !== generatedCopy) fs.writeFileSync(genCopyPath, generatedCopy);

const vocabDoc = JSON.parse(cleanJson(fs.readFileSync(path.join(src, "modules/search-vocabulary.json"), "utf8")));
const generatedVocab =
  `/* GENERATED by ops/build_public.mjs from repo/modules/search-vocabulary.json. Do not edit.\n` +
  `   The resource finder's tag vocabulary, for the one reader it has: the admin pane that imports\n` +
  `   the resource CSV, which sends these ids so the import can refuse a tags value nothing defines.\n` +
  `   The file carries the finder's construction notes, so it is not published; the\n` +
  `   editorSearchVocabulary action (tier admin) hands this copy to that pane instead. */\n\n` +
  `export const SEARCH_VOCABULARY = ${JSON.stringify(vocabDoc)};\n`;
const genVocabPath = path.join(root, "netlify", "lib", "builtin-vocabulary.mjs");
const prevGenVocab = fs.existsSync(genVocabPath) ? fs.readFileSync(genVocabPath, "utf8") : "";
if (prevGenVocab !== generatedVocab) fs.writeFileSync(genVocabPath, generatedVocab);

/* ---- THE APPLICATION'S OWN SCRIPTS, DERIVED for the function ----
   Exposure fix 1, 30 November 2026. The bytes travel PROCESSED — the comment-stripped,
   minified text the static files used to carry, app.js with its demo block excised and
   its admin text split out exactly as before — because what the function serves has to
   be the file as published, not the file as written. Write-if-changed, like the copy
   files above. A file named in APP_SCRIPT_FILES that the copy step did not collect
   stops the build: the list and the tree are held to each other, here rather than at
   the first member's blank page. */
for (const rel of APP_SCRIPT_FILES) {
  if (!appScriptBodies.has(rel)) throw new Error(`build_public: ${rel} is named in APP_SCRIPT_FILES but the copy step never collected it — the file moved, or the copy step changed`);
}
const generatedAppScripts =
  `/* GENERATED by ops/build_public.mjs from repo/assets/js. Do not edit.\n` +
  `   The application's own scripts, processed as the published files used to be, for the one\n` +
  `   reader they now have: netlify/functions/app-scripts.mjs, which serves each at its own\n` +
  `   address only to a request carrying a live session (exposure fix 1, 30 November 2026).\n` +
  `   A Netlify function cannot read the static site's files, so the bytes travel here. */\n\n` +
  `export const APP_SCRIPTS = {\n` +
  APP_SCRIPT_FILES.map((rel) => `  ${JSON.stringify(rel)}: ${JSON.stringify(appScriptBodies.get(rel))},`).join("\n") +
  `\n};\n`;
const genAppScriptsPath = path.join(root, "netlify", "lib", "builtin-appscripts.mjs");
const prevGenAppScripts = fs.existsSync(genAppScriptsPath) ? fs.readFileSync(genAppScriptsPath, "utf8") : "";
if (prevGenAppScripts !== generatedAppScripts) fs.writeFileSync(genAppScriptsPath, generatedAppScripts);

const { files: outFiles, findings } = auditOutput(out);
const saved = readBytes - wroteBytes;

/* W2A · THE SECOND HALF OF THE TIER USED TO BE RE-CHECKED HERE, in a loop of this file's own.
   It has moved INTO auditOutput() (ops/publish.mjs), which is the function this line above
   already calls and which anything auditing a finished directory calls too — so the refusal now
   fires for a standalone audit as well as for a build, instead of only for a build. Same
   finding, same wording, same `findings` list that throws below; one copy instead of two.
   (8 August 2026, W2A.) */

console.log(`build_public: ${outFiles.length} files -> public/, API_URL set to /api`);
console.log(`build_public: text trimmed ${(readBytes / 1024).toFixed(0)} KB -> ${(wroteBytes / 1024).toFixed(0)} KB (${(saved / 1024).toFixed(0)} KB of comments, demo code, JSON padding and minified-away whitespace and local names left behind)`);
if (skipped.length) console.log(`build_public: not on the allowlist, not published — ${skipped.join(", ")}`);
{
  /* Two mechanisms, named separately rather than under one heading, because they are served by
     two different things and a reader who wants to know where a file went has to be told which.
     The authored modules come back through `moduleContent`; a notice document comes back
     through the generated registry the notice actions read. */
  const byModuleContent = gated.filter((rel) => isGatedModule(rel));
  const byNoticeRegistry = gated.filter((rel) => isPrivateNoticeSource(rel));
  if (byModuleContent.length) console.log(`build_public: behind the session check, not published — ${byModuleContent.join(", ")} (served by moduleContent)`);
  if (byNoticeRegistry.length) console.log(`build_public: behind the session check, not published — ${byNoticeRegistry.join(", ")} (served from the notice registry in netlify/lib/builtin-notice.mjs)`);
  const byCompass = gated.filter((rel) => isPrivateDataSource(rel));
  if (byCompass.length) console.log(`build_public: behind the session check, not published — ${byCompass.join(", ")} (served one question at a time by compassRound, from netlify/lib/builtin-compass.mjs)`);
  if (served.length) console.log(`build_public: served by the functions, not published — ${served.join(", ")} (netlify/functions/editor-copy.mjs and the editorSearchVocabulary action)`);
}
for (const d of NOTICE_DOCS) {
  console.log(`build_public: notice document ${JSON.stringify(d.id)} — version ${d.version}, sha256 ${d.sha256.slice(0, 12)}…, ${d.body.length} B, ` +
    (d.cdn ? `PUBLISHED to the CDN as modules/${d.file} (a signed-out visitor must be able to read it)`
           : `behind the session check, NOT published — modules/${d.file} is served only from the generated registry`));
}
if (findings.length) {
  console.error(`build_public: ${findings.length} thing(s) the browser should not see:`);
  for (const f of findings) console.error(`  ${f}`);
  throw new Error("build_public: refusing to publish — see the findings above");
}
console.log(`build_public: leak audit clean over ${outFiles.length} published files`);

/* ---- THE PRIVATE MAPS (XSEC-2, 25 October 2026) ----
   His instruction of 24 Oct: "Stop packaging those artifacts or map directives/headers in `public/`." From 5 Oct
   (LH-2, LH-4) each minified script's map and its readable source were published beside it, so anybody could read the
   site's code with its names and its line breaks. They are written HERE instead, once the audit above has passed, to
   release-maps/<version>/ at the package root: outside public/, which is the only folder Netlify publishes
   (netlify.toml, `publish = "public"`), and ignored by git. The paths inside mirror public/, so the address a stack
   trace from the live site names is the address of its map, under the version that address carries:
   assets/v/<version>/js/app.js -> release-maps/<version>/assets/v/<version>/js/app.js.map.
   `node ops/publish.mjs --resolve < trace.txt` turns such a trace back into source lines.

   REPRODUCIBLE, NOT STORED. Netlify runs this build in its own container and discards the folder with it, so the maps
   of the live release are kept nowhere. They need not be: the version is a hash of what public/ holds, so building
   the same commit again gives the same version and the same maps, and release.json says which commit a folder came
   from. The newest RELEASES_KEPT folders stay and older ones are removed, as public/ itself is on every build: each
   change to the site's code makes a new version, and each folder is several megabytes. */
{
  const RELEASES_KEPT = 10;
  const mapsRoot = path.join(root, "release-maps");
  const releaseDir = path.join(mapsRoot, BUILD_VERSION);
  let commit = null, commitFrom = null;
  if (/^[0-9a-f]{7,40}$/i.test(process.env.COMMIT_REF || "")) { commit = process.env.COMMIT_REF; commitFrom = "COMMIT_REF"; }
  else {
    try {
      commit = execFileSync("git", ["--no-optional-locks", "rev-parse", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      commitFrom = "git rev-parse HEAD";
    } catch { /* no git here: the folder still resolves a trace, it only cannot say which commit it came from */ }
  }
  const scripts = [];
  fs.mkdirSync(releaseDir, { recursive: true });
  for (const [to, kept] of [...privateMaps].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const at = path.relative(out, to).split(path.sep).join("/");
    /* Exposure fix 1, 30 November 2026: the application's scripts are not in public/
       any more — the function serves them — but a trace from the live site still
       names their addresses, so their maps are kept here all the same, at the plain
       address the function answers, over the very bytes it serves. */
    let bytes;
    if (fs.existsSync(to)) bytes = fs.readFileSync(to);
    else if (isAppScript(at) && appScriptBodies.has(at)) bytes = Buffer.from(appScriptBodies.get(at));
    else throw new Error(`build_public: ${at} has a private map but is not in public/`);
    const mapAt = at + ".map", srcAt = at.replace(/\.js$/, ".src.js");
    fs.mkdirSync(path.dirname(path.join(releaseDir, at)), { recursive: true });
    fs.writeFileSync(path.join(releaseDir, mapAt), kept.map);
    fs.writeFileSync(path.join(releaseDir, srcAt), kept.src);
    scripts.push({ script: at, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), map: mapAt, source: srcAt });
  }
  fs.writeFileSync(path.join(releaseDir, "release.json"), JSON.stringify({
    version: BUILD_VERSION, commit, commitFrom,
    note: "The version is the hash of what public/ held. The commit is where HEAD stood when this was built; the working tree may have differed from it.",
    scripts,
  }, null, 2) + "\n");
  const stamp = (n) => { const j = path.join(mapsRoot, n, "release.json"); return fs.existsSync(j) ? fs.statSync(j).mtimeMs : 0; };
  const older = fs.readdirSync(mapsRoot).filter((n) => /^v[0-9a-f]{12}$/.test(n) && n !== BUILD_VERSION)
    .sort((a, b) => stamp(b) - stamp(a)).slice(RELEASES_KEPT - 1);
  let removed = 0, refused = 0;
  for (const n of older) {
    try { fs.rmSync(path.join(mapsRoot, n), { recursive: true, force: true }); removed++; } catch { refused++; }
  }
  console.log(`build_public: ${scripts.length} scripts' maps and readable source kept off the CDN, in release-maps/${BUILD_VERSION}/` +
    (removed ? `; ${removed} older release folder(s) removed` : "") +
    (refused ? `; ${refused} older release folder(s) could not be removed on this disk` : ""));
}
