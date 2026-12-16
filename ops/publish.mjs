/* What the browser is allowed to see — the publishing filter for `public/`.
 *
 * Q20 / A168 / A169. `repo/` is written to be read: 178 KB of it is explanation, and that
 * explanation is why somebody who inherits this site can maintain it. None of it needs to
 * travel to a member's browser, and some of it actively should not — the gate suite by
 * filename, the demo roster with its plaintext passwords, an internal README.
 *
 * The framing that makes this tractable (AUDIT.md 5.8): THE BROWSER GETS THE FILE, NOT THE
 * PAGE. `display:none`, an unlinked route, a tab only an admin renders — all of those are
 * sent. The only thing not leaked is the thing not in the deploy.
 *
 * ALLOWLIST, NEVER BLOCKLIST. "Every file in the output is one of these kinds" catches a new
 * leak channel the day somebody adds one. "No file matches these forty bad patterns" does not.
 * Same rule for the JSON keys and for the JS: name what may travel, not what may not.
 *
 * These functions are pure and exported so a leaks gate CAN be written against the same
 * definitions the build used, without a second copy of the allowlist. There is no
 * `gates/leaks.mjs` — `ls gates/leaks.mjs` fails, and docs/WORK.md carries writing it as an open
 * item. Corrected 16 September 2026 (CONT-17b): this sentence read as a statement of fact about a
 * guard that does not exist, on the file that decides what reaches members.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import url from "node:url";
import * as acorn from "acorn";

/* ---------- the allowlist ----------
   Extensions a members' site legitimately serves. A file whose extension is not here does
   not travel, and `auditOutput` fails the build if one somehow did. Nine kinds; adding a
   tenth is a decision somebody makes on purpose, in this list, with a reason beside it. */
export const ALLOW_EXT = [
  ".html", ".css", ".js", ".json",
  ".png", ".jpg", ".jpeg", ".svg", ".webp",
  ".ico", ".txt", ".woff2",
  /* LH-5, 5 October 2026: the one web manifest, repo/manifest.webmanifest — what a home-screen copy of the site is
     called, its colours and its icons. JSON in a different wrapper; nothing about a member is in it. */
  ".webmanifest",
  /* LH-2 and LH-4, 5 October 2026, added ".map" here: a source map beside each minified script, written by the build.
     XSEC-2, 25 October 2026, took it out again, on his instruction of 24 Oct: "Stop packaging those artifacts or map
     directives/headers in `public/`." The maps are written to release-maps/ instead, and the audit below refuses one. */
  /* Tenth kind, 20 August 2026: the two welcome-email pictures in assets/email/. Gmail fetches
     them by address, so they have to be on the CDN. No page on the site loads them. */
  ".gif",
];

/* Extension-less or documentation files that DO travel, each named individually.
   LICENSE and NOTICE.md are the licence and its carve-outs; they belong with the code they
   cover, and NOTICE.md is the file that tells another campus organisation which parts of
   this repo they may reuse. Nothing else with an unlisted extension gets in.

   F6 of the source-exposure audit, 15 November 2026: NOTICE.md is insider-voiced — it is
   written for the organisation that forks this repo, which is the fork programme these two
   files ship for — and the audit prescribed no change. Ruled on by Nicholas the same day
   ("fix all eight findings") and recorded here as ACCEPTED, so the pair staying at the
   site root is a decision on record, not an oversight. */
export const ALLOW_EXACT = ["LICENSE", "NOTICE.md"];

/* ---------- content that does not travel to the CDN at all ----------
   Q20 part two, ruled by Nicholas on 1 August 2026. The first half of Q20 stopped the build
   rig, the demo backend and 178 KB of engineering diary from shipping. It did nothing about
   the module JSON, which is the site's own content and was fetchable with `curl` by anyone
   who knew the address — 328 KB of it, before any sign-in.

   These two are the organisation's authored writing: the compliance training somebody wrote
   and the Skills Guide. They are not copied into `public/`. `ops/build_public.mjs` derives
   them into the function bundle instead, and `moduleContent` hands them out at tier `user`,
   so the only way to read them is to be signed in. 167 KB of the 328.

   NAMED INDIVIDUALLY, not derived from a rule, because "which of our own files are private"
   is a decision somebody makes on purpose and should have to edit a list to change. The rest
   of the module JSON stays public deliberately: `resources.json` is crisis phone numbers, and
   a login between a person in trouble and a phone number is a cost with no benefit.

   The pairing that makes this hold: the same list drives the copy step AND `auditOutput`, so a
   build that somehow copied one of them refuses to publish rather than shipping it.

   W2B, 8 August 2026 · `ai-policy` IS THE FOURTH, AND IT IS HERE FOR THE SERVING PATH.
   W2A put the AI policy's bytes on the server through the generated notice registry, which is
   enough to RECORD a signature and not enough to SHOW anybody the words: `noticeDoc` is tier
   `public` and refuses a members-only document on purpose. The three behaviours the comment
   below calls side effects are, for this file, exactly the ones wanted — the build derives it
   into `GATED_CONTENT`, and `moduleContent` hands it out at tier `user` to a signed-in member
   and to nobody else. So it is named here as well, and `PRIVATE_NOTICE_FILES` below keeps its
   own entry rather than being folded into this one: the two lists answer two different
   questions about the same file, and both answers stay true independently. Belt and braces on
   the one thing that must not change — `auditOutput` now raises TWO P0s if this file ever
   reaches the CDN, and either alone would stop the build. */
/* F7 and F8 of the source-exposure audit, 15 November 2026, added two more.
   `design-system` carries the design system's maintainer notes — written for the people
   who maintain the site ("A change here goes to Nicholas first"), rendered as page
   content, so gating is the fix and stripping would change the page. It is registry-hidden
   already, the same posture `competencies` and `phishing` have here. `report` names the
   escalation contacts the Report a Concern page exists to give a signed-in member; the
   audit prescribed no change to the words, and gating keeps the file consistent with the
   page, which only a signed-in member can open. */
export const GATED_MODULES = ["compliance", "skills-guide", "competencies", "ai-policy", "spill-ai-policy", "phishing", "design-system", "report"];

/* Matched on the last two path segments so this answers the same way for the absolute source
   path the build passes it and the output-relative path the audit passes it — and so that a
   file merely NAMED compliance.json somewhere else is not silently treated as this one. */
export function isGatedModule(p) {
  const parts = String(p).replace(/\\/g, "/").split("/");
  const base = parts.pop();
  return parts.pop() === "modules" && GATED_MODULES.some((id) => base === `${id}.json`);
}

/* ---------- W2A, 8 August 2026 · THE OTHER KIND OF PRIVATE FILE ----------
   A SECOND LIST, AND NOT AN ADDITION TO THE ONE ABOVE, because the two are private for
   different reasons and are served by different things. `GATED_MODULES` names authored modules a
   PAGE fetches, and being on it does three more things besides keeping a file off the CDN: the
   build derives its content into `GATED_CONTENT` for `moduleContent` to hand out
   (ops/build_public.mjs), the build refuses unless `GATED_MODULE` in repo/assets/js/app.js names
   it too, and the build refuses unless repo/modules/registry.json carries an entry for it. A
   document that may be AGREED TO needs none of that — its bytes already reach the server through
   the generated notice registry in netlify/lib/builtin-notice.mjs — and putting it on that list
   to get one behaviour would silently buy the other three.

   W2B, 8 AUGUST 2026 · AND THEN IT WANTED ALL THREE. The sentence above is still the right test
   — ask whether you want the side effects before joining a list to get one behaviour — and for
   the AI policy the honest answer turned out to be yes: the policy needs a SCREEN, a screen
   needs the body signed in, and `GATED_CONTENT` + `moduleContent` is the path this site already
   has for exactly that. `ai-policy` is therefore on BOTH lists now. This one is not redundant:
   `GATED_MODULES` could be edited tomorrow by somebody adding a serving path, and this list is
   what states, on its own, that a document members may be asked to SIGN never sits on an
   unauthenticated URL. Two independent P0s, one file.

   SO THIS LIST DOES EXACTLY ONE THING: it keeps the file out of `public/`, and it says so in
   `auditOutput` below as well as in the copy step, which is the same pairing GATED_MODULES
   already relies on — the build refuses to publish rather than shipping it, and a run of
   `auditOutput` on a finished directory gives the same answer the build did.

   NAMED BY FILE, not by document id, because the two differ here and the audit walks filenames:
   the document calls itself `ai-use` and lives in `modules/ai-policy.json`.

   ops/build_public.mjs IMPORTS this rather than keeping its own copy, so the tier the build
   applies and the tier the audit checks are one fact. */
export const PRIVATE_NOTICE_FILES = ["ai-policy.json", "spill-ai-policy.json"];

/* Matched on the last two path segments, for the same two reasons isGatedModule() is. */
export function isPrivateNoticeSource(p) {
  const parts = String(p).replace(/\\/g, "/").split("/");
  const base = parts.pop();
  return parts.pop() === "modules" && PRIVATE_NOTICE_FILES.includes(base);
}

/* BADGER COMPASS, staged 4 October 2026 · THE THIRD KIND OF PRIVATE FILE. The Compass question bank
   carries every question's accepted answers, so a copy on the CDN would hand the answer key to
   anybody who opened the address — and the game's leaderboard would mean nothing. It reaches the
   server through the generated netlify/lib/builtin-compass.mjs (derive-builtin-compass.mjs), and
   the browser receives one question at a time from `compassRound`, without its answers. Kept off
   `public/` by the copy step, and refused by `auditOutput` if it ever lands there anyway. */
export const PRIVATE_DATA_FILES = ["compass-bank.json", "compass-locations.json", "compass-buildings.json", "compass-offcampus.json",
  /* THE FILES REGISTRY, 24 November 2026 — the Links page's Files section reads its entries
     from the server (netlify/lib/builtin-files.mjs), filtered per reader, because a
     Leadership entry's title must never reach a member's browser as a static file. */
  "file-registry.json"];
export function isPrivateDataSource(p) {
  const parts = String(p).replace(/\\/g, "/").split("/");
  const base = parts.pop();
  return parts.pop() === "modules" && PRIVATE_DATA_FILES.includes(base);
}

/* SOURCE-EXPOSURE FIXES, 15 November 2026 · THE FOURTH KIND OF PRIVATE FILE. These three are
   not documents and not answer keys: they are working material for signed-in editors that
   used to be ordinary static files, readable by anyone who knew the address. The copy index
   and the full copy text carry every built-in string on the site — 1,105 of them, 88
   admin-scoped — and their only readers are edit mode and Admin › Search All Text. The
   search vocabulary carries the resource finder's construction notes, and its only reader
   is the admin pane that imports the resource CSV. The build derives all three into
   netlify/lib (builtin-copy.mjs, builtin-vocabulary.mjs). The two copy files are served
   as scripts at their own addresses by netlify/functions/editor-copy.mjs — the index is
   a script with methods of its own, not data, and the site's CSP (script-src 'self', no
   unsafe-inline) leaves a same-origin script as the only faithful way to hand it over —
   and the vocabulary is handed out by the editorSearchVocabulary action at tier `admin`,
   the same tier as adminText, whose strings were moved behind the function in August
   2026 for the same reason. Named by repo-relative path, because the three live in two
   different trees.
   auditOutput refuses any of them in the output, which is the audit's prescribed guard for
   the copy files in its stronger form: not merely the admin-scoped keys — the files
   themselves do not ship, so there is nothing to scope. */
export const FUNCTION_SERVED_FILES = [
  "assets/js/copy-index.js",
  "assets/js/copy-text.js",
  "modules/search-vocabulary.json",
];
export function isFunctionServed(p) {
  return FUNCTION_SERVED_FILES.includes(String(p).replace(/\\/g, "/").split("/").slice(-3).join("/")) ||
    FUNCTION_SERVED_FILES.includes(String(p).replace(/\\/g, "/").split("/").slice(-2).join("/"));
}

/* EXPOSURE FIX 1, 30 November 2026 · THE FIFTH KIND OF PRIVATE FILE: THE APPLICATION
   ITSELF. The foundation scripts, app.js, the icon set, the skills register, the key
   aliases and the three scripts the application loads after sign-in (the editor, the
   text search and the two page modules) used to be ordinary static files: the whole
   portal — every screen, every action name, the data shapes behind them — readable by
   anyone who asked, signed in or not. The data never moved without a session; the plan
   of the building did. Now the build holds these files out of the published folder and
   derives them into netlify/lib/builtin-appscripts.mjs instead, and
   netlify/functions/app-scripts.mjs serves each at its own address only to a request
   carrying a live session — the editor-copy arrangement, at the tier every member
   holds. What a signed-out visitor can still fetch is the door (assets/js/door.js):
   the sign-in screen's own code and nothing else. The loaders did not change: the
   door asks for these addresses exactly as index.html used to print them, and the
   application's own lazy loaders ask for the editor, the search and the page modules
   at theirs, session cookie riding along as it does on every same-origin request.
   auditOutput refuses any of them in the output, here as with the four kinds above. */
export const APP_SCRIPT_FILES = [
  "assets/js/ui/dom.js",
  "assets/js/ui/components.js",
  "assets/js/ui/router.js",
  "assets/js/ui/shell.js",
  "assets/js/track-index.js",
  "assets/js/app.js",
  "assets/js/icons.js",
  "assets/js/module-skills.js",
  "assets/js/key-aliases.js",
  "assets/js/editor.js",
  "assets/js/edit-search.js",
  "assets/js/pages/events.js",
  "assets/js/pages/projects.js",
];
export function isAppScript(p) {
  const rel = String(p).replace(/\\/g, "/");
  return APP_SCRIPT_FILES.some((f) => rel === f || rel.endsWith("/" + f));
}

/* EVERY badgersupports.org HOSTNAME THE SHIPPED SITE NAMES, as of the source-exposure
   fixes of 15 November 2026 — the auditOutput meaning-scan below refuses any other.
   Most of the list is the link registry's own fleet of short addresses, which are member
   content doing its job. Three entries are the site's own service addresses (home, the
   API's origin; style; policy). `internal.badgersupports.org` is on the list DELIBERATELY:
   it is the working destination of member-facing links — the Home page's Feedback Form
   button, the contacts register's first entry, the link registry — so the shipped site
   naming it is the service working, not a leak (finding F5 of the audit, whose prescribed
   disposition for a working destination is to record it, not to break the link). A new
   hostname is therefore a decision recorded here, never an accident absorbed silently. */
export const SHIPPED_HOSTS_OK = new Set([
  "badgersupports.org", "www.badgersupports.org", "home.badgersupports.org", "contentrequest.badgersupports.org",
  "style.badgersupports.org", "internal.badgersupports.org", "policy.badgersupports.org",
  "photos.badgersupports.org", "links.badgersupports.org", "apply.badgersupports.org",
  "workshops.badgersupports.org", "win.badgersupports.org", "vol.badgersupports.org",
  "usq.badgersupports.org", "updates.badgersupports.org", "toolkit.badgersupports.org",
  "templates.badgersupports.org", "signature.badgersupports.org", "sac.badgersupports.org",
  "res.badgersupports.org", "request.badgersupports.org", "referral.badgersupports.org",
  "references.badgersupports.org", "recommend.badgersupports.org", "printing.badgersupports.org",
  "payroll.badgersupports.org", "payperiod.badgersupports.org", "pass.badgersupports.org",
  "onboarding.badgersupports.org", "mhh.badgersupports.org", "mendota.badgersupports.org",
  "locked.badgersupports.org", "linkedin.badgersupports.org", "join.badgersupports.org",
  "insta.badgersupports.org", "housing.badgersupports.org", "house.badgersupports.org",
  "hearts.badgersupports.org", "handbook.badgersupports.org", "feedback.badgersupports.org",
  "fb.badgersupports.org", "exit.badgersupports.org", "exec.badgersupports.org",
  "drive.badgersupports.org", "craft.badgersupports.org", "commwb.badgersupports.org",
  "comms.badgersupports.org", "cards.badgersupports.org", "canva.badgersupports.org",
  "calendar.badgersupports.org", "cal.badgersupports.org", "budgets.badgersupports.org",
  "bizwb.badgersupports.org", "author.badgersupports.org", "ai.badgersupports.org",
  "agenda.badgersupports.org", "access.badgersupports.org",
]);

/* JSON keys that exist to explain the file to a maintainer. They are comments wearing a
   key, they are in `repo/` for the same reason the real comments are, and they travel no
   further. Matched as a prefix so `_comment2` cannot slip past. */
const JSON_DOC_KEY = /^_(comment|note|why|todo)/;

export function isAllowedOutputFile(relPath) {
  const base = path.basename(relPath);
  if (ALLOW_EXACT.includes(base)) return true;
  return ALLOW_EXT.includes(path.extname(base).toLowerCase());
}

/* ---------- JS ----------
   Parsed, not pattern-matched. A regex cannot tell `//` in a URL string from a line comment,
   and it cannot tell a regex literal from a division; acorn can, because it is the same
   parser shape the browser uses. A comment is replaced by a newline when it spanned one and
   by a space otherwise — never by nothing, because an identifier, a tight inline comment and a
   second identifier would fuse into one token, and a line comment after `return` still needs
   the newline that follows it for automatic semicolon insertion. */
export function stripJsComments(src) {
  const comments = [];
  let parsed = false;
  for (const sourceType of ["script", "module"]) {
    comments.length = 0;
    try {
      acorn.parse(src, { ecmaVersion: "latest", sourceType, onComment: comments });
      parsed = true;
      break;
    } catch { /* try the other source type before giving up */ }
  }
  if (!parsed) throw new Error("publish: could not parse a shipped JS file — refusing to guess");

  let out = "";
  let last = 0;
  for (const c of comments) {
    out += src.slice(last, c.start);
    out += c.value.includes("\n") || c.type === "Line" ? "\n" : " ";
    last = c.end;
  }
  out += src.slice(last);
  /* Runs of blank lines left behind by whole-paragraph comments. Newlines are load-bearing
     for ASI, so one is always kept. */
  return out.replace(/\n[ \t]*(?:\n[ \t]*)+/g, "\n").replace(/[ \t]+\n/g, "\n");
}

/* ---------- CSS ----------
   A state machine rather than a regex, for one reason: `content: "/* "` is legal CSS and a
   regex eats the rest of the stylesheet from there. Strings and url() tokens are skipped. */
export function stripCssComments(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end === -1) throw new Error("publish: unterminated CSS comment");
      out += src.slice(i, end + 2).includes("\n") ? "\n" : " ";
      i = end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      while (j < src.length && src[j] !== q) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += ch;
    i++;
  }
  return out.replace(/\n[ \t]*(?:\n[ \t]*)+/g, "\n").replace(/[ \t]+\n/g, "\n");
}

/* ---------- HTML ----------
   `html-minifier-terser`'s `removeComments` keeps `<!--!` and `<!-- #` by default, which is
   exactly where somebody writes the comment they meant to keep private — so this removes
   every comment and does not take an exception list. Conditional comments would survive a
   library pass too; there are none here, and one appearing is a build failure rather than a
   silent pass-through. `repo/index.html` carries no inline <script> or <style>, so there is
   no string context a comment marker could hide in; that is asserted, not assumed. */
export function stripHtmlComments(src) {
  if (/<!--\[if/i.test(src)) throw new Error("publish: conditional comment in HTML — decide explicitly");
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(src) || /<style[^>]*>/i.test(src)) {
    throw new Error("publish: inline <script>/<style> in HTML — the comment stripper is not safe here");
  }
  return src.replace(/<!--[\s\S]*?-->/g, "").replace(/\n[ \t]*(?:\n[ \t]*)+/g, "\n");
}

/* ---------- JSON ----------
   Documentation keys dropped, then re-serialised without the indentation. The parse is the
   validation: a module JSON that does not parse fails the build here rather than rendering
   an empty card on the live site. */
export function cleanJson(src) {
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const o = {};
      for (const k of Object.keys(v)) if (!JSON_DOC_KEY.test(k)) o[k] = walk(v[k]);
      return o;
    }
    return v;
  };
  return JSON.stringify(walk(JSON.parse(src)));
}

/* ---------- the fingerprint of a document somebody agrees to ----------
   L2, 4 August 2026. The acceptance record stores the SHA-256 of "the exact text served", and
   the only way that phrase can be checked later is if the bytes hashed here are byte-for-byte
   the bytes a browser receives.

   SO IT HASHES THE POST-cleanJson OUTPUT, NOT THE FILE ON DISK. repo/modules/legal.json is
   indented and carries documentation keys; public/modules/legal.json is what `copy()` in
   ops/build_public.mjs writes, and that is `cleanJson(source)`. Hashing the source would
   produce a digest of a document nobody was ever shown — right-looking, permanently wrong, and
   silent, because nothing downstream compares the two. This function exists so there is one
   answer to "which bytes" rather than one per caller.

   It is `cleanJson` itself and not a copy of its rules, so a change to what cleanJson strips
   travels here on the same edit rather than on the next person's memory.

   ---------------------------------------------------------------------------------------
   L3-A, 4 August 2026. The server now has to STORE the notice's body, not only its digest —
   a hash lets you verify a candidate text, it does not let you produce one, and an acceptance
   row whose text cannot be produced is not a record of anything.

   THE BYTES MUST BE THE SAME BYTES. If the body were derived by one call and the hash by
   another, the two could disagree the day cleanJson changes — and the failure would be silent,
   because the stored body would still look like a document and the hash would still look like
   a digest. `noticeServed()` does the cleaning ONCE and returns both halves of the answer, so
   there is no arrangement of the code in which they can come from different bytes.

   `noticeDigest()` is kept and is now expressed THROUGH it rather than beside it: same
   function, same result, one derivation. Its existing callers do not change. */
export function noticeServed(src) {
  const body = cleanJson(src);
  return { body, sha256: crypto.createHash("sha256").update(body, "utf8").digest("hex") };
}
export function noticeDigest(src) {
  return noticeServed(src).sha256;
}

/* ---------- the demo backend ----------
   `repo/assets/js/app.js` carries the Mock: 39 invented people, three fictional sign-ins and
   a full second implementation of every action, so the folded single-file preview works with
   no server. In the published copy `CONFIG.API_URL` is `/api`, `DEMO` is false and not one
   line of it can run — it is dead code that ships 123 KB and reads, to anyone who opens the
   bundle, as a members' site with `"password": "123456"` written 39 times.

   Cut between sentinels, never by pattern. A regex looking for `var Mock = (function` would
   go on matching after somebody renames it and would silently start cutting the wrong thing;
   a missing sentinel is a build failure that names itself. The replacement is a throwing stub
   rather than nothing, so a published build that somehow reaches demo mode says so out loud
   instead of failing as `Mock is not defined` three frames away. */
const DEMO_START = "/* BUILD:DEMO-ONLY-START";
const DEMO_END = "/* BUILD:DEMO-ONLY-END */";

export const DEMO_STUB = `  /* The demo backend and its fictional people are removed from the published build by
     ops/publish.mjs. Live, CONFIG.API_URL is "/api", DEMO is false and none of it could run. */
  var Mock = function () { throw new Error("demo mode is not part of the published build"); };
  function devWarn() {}
  function demoRegionField() { return ""; }
  function demoAccountsHint() { return ""; }
  function demoDirectoryNote() { return ""; }
`;

export function exciseDemo(src) {
  const a = src.indexOf(DEMO_START);
  const b = src.indexOf(DEMO_END);
  if (a === -1 || b === -1) throw new Error("publish: the BUILD:DEMO-ONLY sentinels are missing from app.js");
  if (b < a) throw new Error("publish: the BUILD:DEMO-ONLY sentinels are out of order in app.js");
  if (src.indexOf(DEMO_START, a + 1) !== -1) throw new Error("publish: more than one BUILD:DEMO-ONLY-START in app.js");
  return src.slice(0, a) + DEMO_STUB + src.slice(b + DEMO_END.length);
}

/* F4 of the source-exposure audit, 15 November 2026: the demo banner comes out of the
   PUBLISHED index.html. It is demo-mode chrome — DEMO is false in every published build,
   so the element can never show — and its sentence ("Demo Mode. Changes are saved in this
   browser only…") sat in the sign-in page's source for any signed-out reader to view.
   The folded preview keeps it: the preview IS the demo. Exactly one banner must be in the
   source, or the build stops — none, or two, means the markup moved and this excision is
   to be re-aimed by hand rather than silently missing what it was pointed at. */
export function exciseDemoChrome(html) {
  const re = /[ \t]*<div id="demo-banner"[^>]*>[\s\S]*?<\/div>\n?/;
  const found = html.match(new RegExp(re.source, "g"));
  if (!found || found.length !== 1) {
    throw new Error(`exciseDemoChrome: expected exactly one demo banner in index.html, found ${found ? found.length : 0} — the markup moved; re-aim the excision in ops/publish.mjs`);
  }
  return html.replace(re, "");
}

/* ---------- the audit ----------
   Run over the finished directory, by the build itself, so a leak stops the publish rather
   than being discovered on the CDN. It is exported so that a leaks gate, when somebody writes
   one, runs this same function rather than a second copy of it — see the header: there is no
   gates/leaks.mjs today. This call is here so that no build can skip the audit. */
export function auditOutput(dir) {
  const findings = [];
  const files = [];
  (function walk(d) {
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else files.push(path.relative(dir, p));
    }
  })(dir);

  for (const rel of files) {
    if (!isAllowedOutputFile(rel)) findings.push(`P0 not on the allowlist: ${rel}`);
    /* XSEC-2: the two files that let anybody read the site's code as it was written. Named on their own, so the
       finding says what it is rather than only that an extension is not allowed — and a `.src.js` ends in `.js`, which
       is. They live in release-maps/, outside this directory. */
    if (/\.map$/i.test(rel)) findings.push(`P0 a source map on the CDN: ${rel}`);
    if (/\.src\.js$/i.test(rel)) findings.push(`P0 readable source on the CDN: ${rel}`);
    /* The second half of Q20. A signed-in-only file that reached the output directory is on
       the CDN the moment this publishes, and no amount of client-side gating takes it back —
       the browser gets the file, not the page. Refuse the build instead. */
    if (isGatedModule(rel)) findings.push(`P0 signed-in-only content on the CDN: ${rel}`);
    /* W2A · and the same refusal for a document that can be agreed to but may not be published.
       Here rather than only in the build's copy step, so that running this function over a
       finished directory answers the same way the build did — which is the whole point of the
       pairing the GATED_MODULES comment above describes. */
    if (isPrivateNoticeSource(rel)) findings.push(`P0 a members-only notice document on the CDN: ${rel}`);
    if (isPrivateDataSource(rel)) findings.push(`P0 the Compass answer key on the CDN: ${rel}`);
    /* The fourth kind, 15 November 2026: editor material the function serves at tier
       `admin`. Here for the same reason as the three above — so that running this function
       over a finished directory answers the same way the build did. */
    if (isFunctionServed(rel)) findings.push(`P0 editor material the functions serve, on the CDN: ${rel} — it is handed out behind a session check (ops/publish.mjs, FUNCTION_SERVED_FILES) and must never be a static file`);
    /* The fifth kind, 30 November 2026: the application's own code. Here for the same
       reason as the four above — so that running this function over a finished
       directory answers the same way the build did. */
    if (isAppScript(rel)) findings.push(`P0 the application's own code on the CDN: ${rel} — it is handed out behind a session check (ops/publish.mjs, APP_SCRIPT_FILES) and must never be a static file`);
  }

  const text = files.filter((f) => /\.(js|css|html|json|txt|md|map|webmanifest)$/i.test(f));
  for (const rel of text) {
    const s = fs.readFileSync(path.join(dir, rel), "utf8");

    if (/\.js$/i.test(rel)) {
      /* Asked of the parser, not of a regex — the same reason the stripper uses acorn. A
         pattern-matched answer here would call every `https://` a comment. */
      const left = [];
      for (const sourceType of ["script", "module"]) {
        left.length = 0;
        try { acorn.parse(s, { ecmaVersion: "latest", sourceType, onComment: left }); break; } catch { /* next */ }
      }
      /* No comment survives, not one. From 5 to 25 Oct 2026 (LH-4) a script's last line naming its own map was exempt
         here; XSEC-2 stopped the build writing that line, and the exemption went with it. */
      if (left.length) findings.push(`P1 ${left.length} comment(s) survived in ${rel}`);
      /* `const log = console.log` survives every drop-console flag in every minifier, so the
         assertion is "the word does not appear", not "we set the option". */
      if (/\bconsole\s*\./.test(s)) findings.push(`P0 console.* in shipped JS: ${rel}`);
    }
    if (/\.css$/i.test(rel) && s.includes("/*")) findings.push(`P1 comment survived in ${rel}`);
    /* XSEC-2: a map directive in any shipped text, whatever wraps it — a script's `//#` line, a stylesheet's
       `/*#` comment, or the word in a string that a script would hand to the browser later. */
    if (/\bsourceMappingURL\b/.test(s)) findings.push(`P0 a source-map directive in ${rel}`);
    if (/\.html$/i.test(rel) && s.includes("<!--")) findings.push(`P1 comment survived in ${rel}`);

    /* The build rig by name. A member's browser has no use for it and a reader of the bundle
       should not be handed the map. Named as shapes, not as the strings themselves, so this
       file does not become the leak it checks for. */
    for (const m of s.match(/\b(?:gates|ops)\/[A-Za-z0-9_]+\.mjs\b/g) || []) {
      findings.push(`P1 build-rig filename in ${rel}: ${m}`);
    }
    for (const m of s.match(/\b(?:verify_v\d+|fold_preview\.py|check\.mjs)\b/g) || []) {
      findings.push(`P1 build-rig filename in ${rel}: ${m}`);
    }

    /* A password beside an account. The demo logins are fictional and harmless in themselves;
       what they cost is every reader's confidence in a members' site, and they are dead code
       in this build besides. */
    for (const m of s.match(/"password"\s*:\s*"[^"]+"/g) || []) {
      findings.push(`P0 a literal password in ${rel}: ${m.slice(0, 14)}…`);
    }
    if (/@wisc\.edu\s*\/\s*\d{6}/.test(s)) findings.push(`P0 an account and password printed together in ${rel}`);

    /* Documentation keys inside shipped JSON. */
    if (/\.json$/i.test(rel) && /"_(comment|note|why|todo)/.test(s)) {
      findings.push(`P1 a documentation key survived in ${rel}`);
    }

    /* MEANING, NOT JUST SHAPE — the second pipeline gap of the source-exposure audit,
       15 November 2026. Every check above asks what a file IS; these ask what it SAYS.
       A platform-default hostname names the platform in every file that carries it (the
       audit's F5: the recommendation-form link in admin code named the sister site's
       default domain), and a badgersupports.org hostname this fold has never shipped is
       a decision somebody made without recording it. Both stop the build. The accepted
       list and the reasoning for its one deliberate internal entry are at
       SHIPPED_HOSTS_OK above. */
    for (const m of s.match(/[a-z0-9-]+\.netlify\.app/gi) || []) {
      findings.push(`P0 a platform-default hostname in ${rel}: ${m} — a default domain is a fingerprint; a sister site is named by its own domain`);
    }
    for (const m of s.match(/(?:[a-z0-9-]+\.)*badgersupports\.org/gi) || []) {
      const h = m.toLowerCase();
      if (!SHIPPED_HOSTS_OK.has(h)) findings.push(`P0 a badgersupports.org hostname the fold has never shipped, in ${rel}: ${h} — if it is deliberate, add it to SHIPPED_HOSTS_OK in ops/publish.mjs with the rest; if it is not, take it out`);
    }

    /* A maintainer's annotation riding a DISPLAY field (F3 of the same audit).
       cleanJson strips `_`-prefixed keys by design; what it cannot strip is an annotation
       written into a field the site renders, which is where four contacts entries carried
       theirs — dated provenance, a supervisor confirmed by name, an instruction to check
       again next year. The check is narrow on purpose: a long `note` value carrying a
       dated provenance or a maintainer's instruction. A member-facing note of ordinary
       length or wording is untouched. Calibrated against the shipped output of
       15 November 2026: it matched exactly those annotations and nothing else. */
    if (/\.json$/i.test(rel)) {
      try {
        const doc = JSON.parse(s);
        const hits = [];
        (function walkNote(v, k) {
          if (typeof v === "string") {
            if (k === "note" && v.length > 160 && /added \d|confirmed as|on nicholas|matchcontact|deliberately not/i.test(v)) hits.push(v.slice(0, 60));
          } else if (Array.isArray(v)) v.forEach((x) => walkNote(x, k));
          else if (v && typeof v === "object") for (const kk of Object.keys(v)) walkNote(v[kk], kk);
        })(doc, "");
        for (const h of hits) findings.push(`P0 a maintainer annotation in a shipped note field in ${rel}: "${h}…" — move it to a _note key, which the fold strips by design`);
      } catch { /* an unparseable file fails the build elsewhere; it is not this check's finding */ }
    }
  }
  return { files, findings };
}

/* ==========================================================================================
 * THE BUNDLE SPLIT — admin words out of the static files, into the function's response.
 *
 * Ruled 2026-08-14 and confirmed twice: "admin strings are served from the function's response,
 * not from the static files", then "Actually I want it before the screens." Before this, one
 * index.html and one assets/ tree were copied for every tier, so all 21 admin page titles and
 * every sentence in that panel were readable by anybody signed out, with no account at all.
 *
 * THE RULE IS POSITIONAL, AND THAT IS THE FINDING THIS FUNCTION EXISTS TO ACT ON. The obvious
 * rule — strip every key with an admin-looking prefix — would have blanked 69 member-facing
 * strings. `app:top:` is not a namespace: it is an auto-derived scope name meaning "declared at
 * the top level of app.js", and it splits 75 admin against 69 not — the weekday and month names
 * every date on the site formats through, the event-type and role vocabularies, the area colour
 * bands, the contact categories, the rank words, and the Mock's own sign-in refusals.
 * `app:paint:` splits 47/37, `app:import:` 39/10, and `app:tidy:`, `app:links:` and `area:` all
 * the same way. So the boundary is app.js's own ADMIN-TEXT:BEGIN / ADMIN-TEXT:END markers, and
 * the guard below refuses the build if a key stripped inside them is also used outside them.
 *
 * WHAT IT DOES: parses the source, finds every ed()/edt()/edb()/edbh()/edth()/edf()/edfb() call
 * inside the region whose key AND built-in default are both string literals, replaces the
 * default with `A("<key>")`, and returns both the rewritten source and the map of what it took.
 * ops/build_public.mjs writes that map to netlify/lib/builtin-admintext.mjs, so the served copy
 * and the stripped copy are the same bytes BY CONSTRUCTION and cannot drift.
 *
 * Run it on the source AFTER exciseDemo(), never before: the demo block sits above the region
 * and cutting it moves every offset below.
 * ========================================================================================== */
const AT_BEGIN = "ADMIN-TEXT:BEGIN";
const AT_END = "ADMIN-TEXT:END";
const AT_HELPERS = new Set(["ed", "edt", "edb", "edbh", "edth", "edf", "edfb"]);
/* A floor, not an exact count. An exact count is a number somebody updates to make the build go
   green; a floor only ever fires when the region has been gutted, which is the accident worth
   catching. Measured on the tree this shipped from: 795. */
const AT_MIN = 600;
/* KEYS DELIBERATELY LEFT IN THE BUNDLE, each with its reason written here. A key used both
   inside and outside the admin region is normally a build-stopping error (see the guard below),
   because stripping it blanks the outside call site for everybody. This list is the exception,
   and it stays a LIST OF NAMED KEYS rather than a rule, so the next collision still stops the
   build instead of being quietly absorbed.

   Renaming one of the two call sites would be the tidier fix and it is the wrong one here: an
   edX() key is a copy-sheet key, adminSaveOverrides writes any key it is handed with no
   allowlist, and a director who has already rewritten this sentence would find their edit
   orphaned on one of the two screens the day the rename shipped. */
const AT_SHARED = new Map([
  ["app:adminNotice:no-history",
   "The same sentence renders in the notice pane AND in the in-place notice editor on " +
   "#/module/legal, which is outside the region and which a director can reach without ever " +
   "opening #/admin. It is a failure message about a version list — it names no pane, no " +
   "action and no part of the admin vocabulary this split exists to hide."],
]);

/* F2 of the source-exposure audit, 15 November 2026 — RECORDED AS ACCEPTED, with the
   measurement that decided it, so the next builder does not have to re-derive it. The
   shipped bundle still names every API action, admin ones included (276 action names in
   the bundle, 185 of them admin-prefixed). The audit offered the alternative — move the
   admin calling code behind the post-sign-in lazy load — and it was measured before it
   was declined. The admin-text region is the back third of ONE IIFE (app.js lines
   61165–88557 of 88,563): 75 of the region's declarations are referenced from member-side
   code outside it, 270 member-side names are referenced from inside it, and 24 admin
   actions are called from member-side in-place editing that must stay in the bundle
   (adminSaveOverrides and its siblings). There is no seam to cut along; and the lazy
   destination this site already uses for editor code is itself a public static file, so
   the catalogue would remain readable by address even after the move. Every action named
   is refused server-side to a caller without its tier — the router's tier table is the
   control, and the audit verified the refusals. Ruled on by Nicholas the same day ("fix
   all eight findings"); the audit's own alternative branch is the one taken: record it.
   If the bundle is ever split for another reason, this is the finding to revisit.
   The same ruling accepts the two F5 remnants that cannot be removed: the platform's
   `Server` response header, which this host does not let a site suppress, and
   config.js's BUILD_STAMP, which is the cache-buster every asset address carries — it
   dates a build and says nothing else. */
export function stripAdminText(src) {
  const a = src.indexOf(AT_BEGIN);
  const b = src.indexOf(AT_END);
  if (a === -1 || b === -1) throw new Error("publish: the ADMIN-TEXT markers are missing from app.js — the bundle split cannot find the admin region");
  if (b < a) throw new Error("publish: the ADMIN-TEXT markers are out of order in app.js");
  if (src.indexOf(AT_BEGIN, a + 1) !== -1) throw new Error("publish: more than one ADMIN-TEXT:BEGIN in app.js");
  if (src.indexOf(AT_END, b + 1) !== -1) throw new Error("publish: more than one ADMIN-TEXT:END in app.js");

  const ast = acorn.parse(src, { ecmaVersion: 2020, ranges: true });
  const inside = [];
  const outsideKeys = new Set();

  /* One walk, no dependency on a walker's visitor set: a hand recursion over own enumerable
     properties reaches every node shape this file uses, including the ones a typed walker
     would skip. Cheap enough — app.js parses in well under a second. */
  (function visit(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const n of node) visit(n); return; }
    if (typeof node.type === "string") {
      if (node.type === "CallExpression" && node.callee && node.callee.type === "Identifier" &&
          AT_HELPERS.has(node.callee.name) &&
          node.arguments.length >= 2 &&
          node.arguments[0].type === "Literal" && typeof node.arguments[0].value === "string") {
        const key = node.arguments[0].value;
        const isIn = node.start >= a && node.end <= b;
        const def = node.arguments[1];
        if (isIn) {
          if (def.type === "Literal" && typeof def.value === "string") {
            inside.push({ key, text: def.value, start: def.start, end: def.end });
          }
          /* A default that is not a literal — a variable, a concatenation, another edX() call —
             is left exactly as written. It is not a built-in this can serve, and rewriting it
             would change behaviour rather than move a string. */
        } else {
          outsideKeys.add(key);
        }
      }
    }
    for (const k of Object.keys(node)) {
      if (k === "type" || k === "start" || k === "end" || k === "range") continue;
      visit(node[k]);
    }
  })(ast);

  if (inside.length < AT_MIN) {
    throw new Error(`publish: the bundle split found only ${inside.length} admin built-ins between the ADMIN-TEXT markers, under the floor of ${AT_MIN}. Either the markers moved or the region was gutted — check before lowering this number.`);
  }

  /* THE GUARD THAT MAKES THE POSITIONAL RULE SAFE. A key used both inside and outside the
     region cannot be stripped: the inside call would be served, the outside one would render
     blank for every member on the site, and nothing else in the suite renders the published
     path to notice. This is the exact failure a prefix rule would have shipped 69 times. */
  const both = [...new Set(inside.map((x) => x.key))]
    .filter((k) => outsideKeys.has(k) && !AT_SHARED.has(k));
  if (both.length) {
    throw new Error(`publish: ${both.length} admin key(s) are also used OUTSIDE the ADMIN-TEXT region and cannot be stripped without blanking a member-facing string — ${both.slice(0, 6).join(", ")}${both.length > 6 ? ", …" : ""}. Give the admin call site its own key, or move the shared string out of the region.`);
  }

  /* One key, one built-in. Two different defaults under one key means the editor's Reset would
     restore a different sentence depending on which screen you were on — a defect wherever it
     is, and here it would also make the served map depend on walk order. */
  const map = Object.create(null);
  for (const x of inside) {
    if (AT_SHARED.has(x.key)) continue;
    if (map[x.key] !== undefined && map[x.key] !== x.text) {
      throw new Error(`publish: the admin key "${x.key}" carries two different built-in texts (${JSON.stringify(map[x.key])} and ${JSON.stringify(x.text)}). One key, one built-in — the editor's Reset cannot restore both.`);
    }
    map[x.key] = x.text;
  }

  /* Replaced from the END backwards so every earlier offset is still valid. A key on the
     shared list keeps its literal in the bundle and is not served — one copy, still the one in
     the file, exactly as before this change. */
  let out = src;
  for (const x of inside.slice().sort((p, q) => q.start - p.start)) {
    if (AT_SHARED.has(x.key)) continue;
    out = out.slice(0, x.start) + "A(" + JSON.stringify(x.key) + ")" + out.slice(x.end);
  }
  return { src: out, text: map, count: inside.length };
}

/* ==========================================================================================
 * READING A STACK TRACE FROM THE LIVE SITE — XSEC-2, 25 October 2026.
 *
 * The maps no longer travel (the audit above refuses one), so a trace a member's browser reports is resolved here,
 * against release-maps/<version>/, which ops/build_public.mjs writes outside public/. The version is in the address
 * of every versioned script (assets/v/<version>/...), so a trace names the release it came from. A release that is
 * not on this disk — every live one, because Netlify builds in a container it throws away — is made by building the
 * commit it came from: the build is deterministic, and release.json names the commit.
 *
 *   node ops/publish.mjs --resolve [--release v0123456789ab] < trace.txt
 * ========================================================================================== */
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/* The source map v3 `mappings` string, one array per generated line, each segment
   [generatedColumn, sourceIndex, sourceLine, sourceColumn, nameIndex?], all zero-based and absolute. Arithmetic rather
   than bit shifts, so a long minified line's columns cannot overflow 32 bits. */
export function decodeMappings(mappings) {
  const lines = [];
  let src = 0, sline = 0, scol = 0, name = 0;
  for (const text of String(mappings).split(";")) {
    const segs = [];
    let gcol = 0;
    for (const seg of text ? text.split(",") : []) {
      if (!seg) continue;
      const v = [];
      let value = 0, mult = 1;
      for (const ch of seg) {
        const d = B64.indexOf(ch);
        if (d < 0) throw new Error(`publish: a source map's mappings carry ${JSON.stringify(ch)}, which is not base64`);
        value += (d % 32) * mult; mult *= 32;
        if (d < 32) { v.push(value % 2 ? -(value - 1) / 2 : value / 2); value = 0; mult = 1; }
      }
      gcol += v[0];
      const out = [gcol];
      if (v.length >= 4) {
        src += v[1]; sline += v[2]; scol += v[3]; out.push(src, sline, scol);
        if (v.length >= 5) { name += v[4]; out.push(name); }
      }
      segs.push(out);
    }
    lines.push(segs);
  }
  return lines;
}

/* Line and column as a browser prints them, both one-based. The answer is the last segment that starts at or before
   the column — where the minifier put the code that column is inside. */
export function resolvePosition(map, line1, col1) {
  const lines = map._decoded || (map._decoded = decodeMappings(map.mappings));
  const segs = lines[line1 - 1] || [];
  let hit = null;
  for (const s of segs) { if (s[0] <= col1 - 1) hit = s; else break; }
  if (!hit || hit.length < 4) return null;
  return { source: map.sources[hit[1]], line: hit[2] + 1, column: hit[3] + 1, name: hit.length > 4 ? map.names[hit[4]] : null };
}

/* Every `assets/....js:<line>:<column>` in the text, resolved. A release named in the address wins; otherwise the
   one asked for; otherwise the newest on this disk, which is said so in the answer. */
export function resolveTrace(mapsRoot, text, opts = {}) {
  const releases = fs.existsSync(mapsRoot) ? fs.readdirSync(mapsRoot).filter((n) => /^v[0-9a-f]{12}$/.test(n)) : [];
  const stamp = (n) => { const j = path.join(mapsRoot, n, "release.json"); return fs.existsSync(j) ? fs.statSync(j).mtimeMs : 0; };
  const newest = releases.sort((a, b) => stamp(b) - stamp(a))[0] || null;
  const maps = new Map(), sources = new Map();
  const lines = [];
  let resolved = 0, unresolved = 0;
  for (const m of String(text).matchAll(/(assets\/[A-Za-z0-9_./-]+?\.js):(\d+):(\d+)/g)) {
    const [whole, at, l, c] = m;
    const inPath = at.match(/^assets\/v\/(v[0-9a-f]{12})\//);
    const release = inPath ? inPath[1] : (opts.release || newest);
    const guessed = !inPath && !opts.release;
    const mapFile = release ? path.join(mapsRoot, release, at + ".map") : null;
    if (!release || !fs.existsSync(path.join(mapsRoot, release))) {
      unresolved++;
      lines.push(`${whole}  ->  not resolved: release ${release || "(none)"} is not in release-maps/. Build the commit it came from, then ask again.`);
      continue;
    }
    if (!fs.existsSync(mapFile)) { unresolved++; lines.push(`${whole}  ->  not resolved: release ${release} has no map for ${at}`); continue; }
    if (!maps.has(mapFile)) maps.set(mapFile, JSON.parse(fs.readFileSync(mapFile, "utf8")));
    const hit = resolvePosition(maps.get(mapFile), Number(l), Number(c));
    if (!hit) { unresolved++; lines.push(`${whole}  ->  not resolved: no mapping at that position`); continue; }
    const srcFile = path.join(path.dirname(mapFile), hit.source);
    if (!sources.has(srcFile)) sources.set(srcFile, fs.existsSync(srcFile) ? fs.readFileSync(srcFile, "utf8").split("\n") : null);
    const body = sources.get(srcFile);
    const code = body && body[hit.line - 1] !== undefined ? body[hit.line - 1].trim().slice(0, 160) : "(the readable source is missing)";
    resolved++;
    lines.push(`${whole}  ->  ${hit.source}:${hit.line}:${hit.column}${hit.name ? ` (${hit.name})` : ""}${guessed ? ` [release ${release}, the newest here]` : ""}\n      ${code}`);
  }
  return { lines, resolved, unresolved };
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url) && process.argv.includes("--resolve")) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const mapsRoot = path.resolve(arg("--maps") || path.join(path.dirname(url.fileURLToPath(import.meta.url)), "..", "release-maps"));
  const r = resolveTrace(mapsRoot, fs.readFileSync(0, "utf8"), { release: arg("--release") });
  for (const line of r.lines) console.log(line);
  console.log(`publish --resolve: ${r.resolved} position(s) resolved, ${r.unresolved} not, from ${mapsRoot}`);
}
