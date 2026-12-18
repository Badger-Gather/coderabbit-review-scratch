#!/usr/bin/env node
/* The deployable site: a cleaned copy of site/ in dist/ (X Queue 2, P S4; 25 October 2026).
 *
 * site/ stays the authored source, comments and all: the dev server, the tests, the previews and the function bundler
 * (netlify.toml › included_files "site/shared/**") keep reading it. `npm run build` (ops/build.mjs) writes dist/ from it,
 * and netlify.toml publishes dist/.
 *
 *   buildArtifact(out)  copies every allowed file, with HTML, CSS, JS and .mjs (inline blocks and inline SVG included)
 *                       parsed and re-printed without developer comments (esbuild for scripts and styles, parse5 for
 *                       HTML), then checks every local reference in the result resolves inside it.
 *   auditArtifact(dir)  reads a built directory back with real parsers (acorn, parse5, a CSS tokenizer) and lists
 *                       every file off the allowlist, forbidden file, comment, source map or sourceMappingURL/sourceURL
 *                       line, image metadata block, and unresolved reference. ops/check.mjs › 9 builds into a scratch
 *                       folder and runs it.
 *
 * Scripts and styles ship under fingerprinted names (name.<hash>.js, the hash over the file's final built bytes,
 * imports rewritten first — see fingerprint() below), and netlify.toml serves those three folders (assets/js,
 * assets/css, shared) with a one-year immutable cache. A publish therefore takes effect at once — the pages
 * themselves are never cached and name the new files — while a name a browser already holds can never be served
 * different bytes. This replaces the no-cache rule of 10 October 2026, under which every load re-asked the server
 * about each of ~90 files (SPILL-SPEED-AUDIT-2026-11-25.md, finding 1).
 *
 * Only developer comments go. Words people read — strings, attributes, text, alt text, accessible names, consent and
 * safety text — are data to every parser here and come through unchanged (test/artifact.test.mjs proves the public copy
 * registry is identical, and that the internal modules below are absent). Licence comments (/*! … or containing
 * @license / @preserve) stay.
 *
 * `node ops/artifact.mjs [out]` builds into out (default dist/) and audits it; a report of sizes per file goes to
 * tmp/artifact-report.json (git-ignored), outside the published folder. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
export const SITE = path.join(ROOT, "site");
export const OUT = path.join(ROOT, "dist");

/* The packages the build needs. A missing one stops the build with its name and the command that installs it. */
export const BUILD_PACKAGES = { esbuild: "0.28.2", parse5: "8.0.1", acorn: "8.19.0" };
export async function loadTools() {
  const missing = [];
  const tools = {};
  for (const name of Object.keys(BUILD_PACKAGES)) {
    try { tools[name] = await import(name); } catch { missing.push(name); }
  }
  if (missing.length) {
    const cmd = `npm install --save-dev --save-exact ${missing.map((n) => `${n}@${BUILD_PACKAGES[n]}`).join(" ")}`;
    throw Object.assign(new Error(`the site build needs ${missing.join(", ")}, not installed: run ${cmd}`), { code: "build.missing_packages", missing });
  }
  return tools;
}

/* What may ship, by path inside site/. Anything else in site/ stops the build until it is added here on purpose. */
export const ALLOW = [
  { dir: "", names: ["index.html", "404.html", "robots.txt", "manifest.webmanifest", "sw.js"] },   // the manifest makes the site installable; sw.js is the service worker — it reads only /assets/img and /assets/fonts (see the fence at the top of that file)
  { dir: "apply", names: ["index.html"] }, { dir: "embed", names: ["index.html"] }, { dir: "info", names: ["index.html"] }, { dir: "join", names: ["index.html"] },
  { dir: "portal", names: ["index.html"] }, { dir: "response", names: ["index.html"] }, { dir: "status", names: ["index.html"] }, { dir: "platform", names: ["index.html"] },
  // The submitter rights request page: shipped, but linked from nowhere — leadership hands
  // out its address. It is deliberately absent from the site's link surfaces.
  { dir: "records-d5zqrrql6dlk05jwj9", names: ["index.html"] },
  { dir: "assets/css", ext: [".css"] },
  { dir: "assets/js", ext: [".js"], deep: true },
  { dir: "shared", ext: [".mjs"], deep: true },
  { dir: "assets/fonts", ext: [".woff2", ".otf"] },
  { dir: "assets/fonts", names: ["OFL-atkinson-hyperlegible.txt"] },   // the font's licence travels with it (OFL §2)
  { dir: "assets/img", ext: [".png", ".webp"] },
];

/* Internal: authored in site/ (the server, the dev server and the tests read it there) but never
 * published — the portal's internal copy corpus and the definitions behind it (the split,
 * 15 November 2026). These reach the browser only through authenticated API responses
 * (portal.content, editor.definitions, tutorial.scenes). The build skips them without
 * refusing; the audit flags any one of them found in a built folder. Anything else in site/
 * that is neither allowed nor listed here still stops the build. */
export const INTERNAL = new Set([
  "shared/registry.mjs",
  "shared/email-templates.mjs",
  "shared/render-email.mjs",
  "shared/operations.mjs",
  "shared/changelog-internal.mjs",
  "shared/copy/portal.mjs",
  "shared/copy/portal-supporter.mjs",
  "shared/copy/portal-coord.mjs",
  "shared/copy/portal-admin.mjs",
  "shared/copy/portal-help.mjs",
  "shared/copy/applications-internal.mjs",
  "shared/copy/system-internal.mjs",
  "shared/copy/recruitment-internal.mjs",
  "assets/tutorial/scenes.json",
]);
export const isInternal = (rel) => INTERNAL.has(rel);

/* Behind sign-in: the portal's code (exposure fix 3, 30 November 2026). The portal's screens used to
 * ship with the public site, so anyone could read the whole signed-in application — every screen's
 * code and the action names it calls — without an account. Now the build works out which scripts a
 * signed-out visitor's pages actually load (the pages' own script tags, and everything those import,
 * in a chain) and publishes only those. The rest — the portal core and every module only it reaches —
 * is written to a separate package (buildArtifact's gatedOut; ops/build.mjs puts it in
 * netlify/portal-assets/) that netlify/lib/router.mjs serves at /api/portal/… to a validated session
 * only. References across the boundary are spelt accordingly during fingerprinting, so a hash always
 * covers the bytes actually served: a public file names a gated one by its /api/portal/ address, and
 * a gated file names a public one by its published address.
 *
 * The boundary is the site's own organisation. Everything under assets/js/portal/ is the portal's,
 * except its signed-out face (PORTAL_FACE: the boot, the two doors it loads, and their hand-off
 * module). A library module is gated when only the portal reaches it; one the public pages reach —
 * the content and API libraries, the on-page editor's data loader — stays public, because a
 * signed-out page loads it. The one library that crosses into the portal, the editor's layer
 * (lib/edit-layer.mjs's imports of portal/editor/), is itself loaded only after sign-in, on every
 * page that has it — so its references are spelt as gated addresses and answered by the router for
 * the editor's session, exactly like the portal's own. */
export const PORTAL_FACE = new Set(["assets/js/portal/boot.js", "assets/js/portal/door.js", "assets/js/portal/boot-me.js"]);
const GATED_PREFIX = "assets/js/";
export const gatedRoute = (fingerprintedRel) => `/api/portal/${fingerprintedRel.slice(GATED_PREFIX.length)}`;

/* Never ships, whatever the allowlist says: named so a finding says why. */
const FORBIDDEN = [
  [/\.map$/i, "a source map"],
  [/\.(md|markdown)$/i, "documentation"],
  [/(^|\/)(docs|fixtures?|exchange|handoffs?|test|tests|node_modules|\.git)(\/|$)/i, "an internal folder"],
  [/(~|\.bak|\.orig|\.old|\.tmp|\.swp|\.rej)$/i, "a backup or editor file"],
  [/(^|\/)\.[^/]+(\/|$)/, "a hidden file or folder"],
  [/\.(env|pem|key|p12)$/i, "a credential file"],
];

export function allowed(rel) {
  for (const [re, why] of FORBIDDEN) if (re.test(rel)) return { ok: false, why };
  if (isInternal(rel)) return { ok: false, why: "internal — served through the API, never published (ops/artifact.mjs › INTERNAL)" };
  const dir = path.posix.dirname(rel) === "." ? "" : path.posix.dirname(rel);
  const name = path.posix.basename(rel);
  for (const a of ALLOW) {
    const inDir = a.deep ? dir === a.dir || dir.startsWith(`${a.dir}/`) : dir === a.dir;
    if (!inDir) continue;
    if (a.names?.includes(name) || a.ext?.includes(path.posix.extname(name))) return { ok: true };
  }
  return { ok: false, why: "not on the allowlist (ops/artifact.mjs › ALLOW)" };
}

/* Every file under `dir`, as relative paths. A symbolic link is listed as itself and never followed, so the allowlist
 * refuses it (`links`) rather than shipping whatever it points at. */
function walk(dir, base = dir, out = [], links = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const rel = path.relative(base, p).split(path.sep).join("/");
    if (e.isSymbolicLink()) links.push(rel);
    else if (e.isDirectory()) walk(p, base, out, links);
    else out.push(rel);
  }
  out.sort();
  out.links = links;
  return out;
}

/* Where the build may write: not site/, not inside it, not the repository or any folder holding it, and not a folder
 * that looks like a project (a .git or package.json in it). The folder is emptied first, so a wrong one is refused. */
function safeOut(out, site) {
  const o = path.resolve(out), s = path.resolve(site);
  const holds = (a, b) => b === a || b.startsWith(a + path.sep);
  if (holds(o, s) || holds(s, o)) return "it is site/, inside it, or holds it";
  if (holds(o, ROOT)) return "it is the repository or a folder holding it";
  if (fs.existsSync(o) && (fs.existsSync(path.join(o, ".git")) || fs.existsSync(path.join(o, "package.json")))) return "it holds a .git or package.json";
  return null;
}

const LEGAL = (text) => text.startsWith("!") || /@license|@preserve/i.test(text);
const sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");

/* ---- cleaning ---- */

/* Whitespace and syntax only: names are never shortened, so a class or function is called what it is in a stack, a
 * console line or a bug report (`ApiError: network`, not `p: network`; V8 prints the source name, which esbuild's
 * keepNames does not restore), and nothing a person, a log or a test reads changes. */
async function cleanScript(esbuild, src, file) {
  const r = await esbuild.transform(src, { loader: "js", format: "esm", minifyWhitespace: true, minifySyntax: true, legalComments: "inline", charset: "utf8", sourcefile: file });
  return r.code;
}
async function cleanStyle(esbuild, src, file) {
  const r = await esbuild.transform(src, { loader: "css", minify: true, legalComments: "inline", charset: "utf8", sourcefile: file });
  return r.code.replace(/\n$/, "");
}

const RAW_TEXT = new Set(["pre", "textarea", "script", "style", "title"]);
/* parse5 tree: comments out (licence ones kept), inline <style> and <script> through esbuild (JSON blocks re-serialised),
 * whitespace-only text between tags shortened to one character. Text with any visible character is never touched. */
async function cleanHtml(tools, src, file) {
  const { parse, serialize } = tools.parse5;
  const doc = parse(src, { sourceCodeLocationInfo: false });
  const jobs = [];
  const visit = (node, inRaw) => {
    if (!node.childNodes) return;
    node.childNodes = node.childNodes.filter((c) => c.nodeName !== "#comment" || LEGAL(c.data.trim()));
    for (const c of node.childNodes) {
      if (c.nodeName === "#text" && !inRaw && /^\s+$/.test(c.value)) c.value = c.value.includes("\n") ? "\n" : " ";
      if (c.nodeName === "style" && c.childNodes?.[0]) jobs.push(cleanStyle(tools.esbuild, c.childNodes[0].value, file).then((v) => { c.childNodes[0].value = v; }));
      if (c.nodeName === "script" && c.childNodes?.[0]) {
        const type = (c.attrs.find((a) => a.name === "type")?.value || "").toLowerCase();
        const text = c.childNodes[0].value;
        if (/json|importmap/.test(type)) c.childNodes[0].value = JSON.stringify(JSON.parse(text));
        else if (!type || /javascript|module/.test(type)) jobs.push(cleanScript(tools.esbuild, text, file).then((v) => { c.childNodes[0].value = v.replace(/\n$/, ""); }));
      }
      if (c.content) visit(c.content, false);   // <template>
      visit(c, inRaw || RAW_TEXT.has(c.nodeName));
    }
  };
  visit(doc, false);
  await Promise.all(jobs);
  return serialize(doc);
}

/* ---- the build ---- */

export async function buildArtifact(out = OUT, { site = SITE, gatedOut = `${out}-gated` } = {}) {
  const tools = await loadTools();
  const walked = walk(site);
  const links = walked.links || [];
  const skipped = walked.filter((rel) => isInternal(rel));   // internal: authored in site/, never published (above)
  const files = walked.filter((rel) => !isInternal(rel));
  const refused = [...files.map((rel) => ({ rel, ...allowed(rel) })).filter((f) => !f.ok), ...links.map((rel) => ({ rel, why: "a symbolic link" }))];
  if (refused.length) throw Object.assign(new Error(`site/ holds files that may not ship:\n${refused.map((f) => `  ${f.rel}: ${f.why}`).join("\n")}`), { code: "build.refused" });
  const unsafe = safeOut(out, site);
  if (unsafe) throw new Error(`the build never writes into ${out}: ${unsafe} (it empties the folder first)`);
  const built = new Map();   // authored path → final bytes, before fingerprinting renames any of them
  const authored = new Map();   // authored path → authored size, for the report
  for (const rel of files) {
    const src = fs.readFileSync(path.join(site, rel));
    authored.set(rel, src.length);
    const ext = path.extname(rel);
    let bytes;
    if (ext === ".js" || ext === ".mjs") bytes = Buffer.from(await cleanScript(tools.esbuild, src.toString("utf8"), rel));
    else if (ext === ".css") bytes = Buffer.from(await cleanStyle(tools.esbuild, src.toString("utf8"), rel));
    else if (ext === ".html") bytes = Buffer.from(await cleanHtml(tools, src.toString("utf8"), rel));
    else if (ext === ".json") bytes = Buffer.from(JSON.stringify(JSON.parse(src.toString("utf8"))));
    else bytes = src;   // images, fonts, the font licence, robots.txt: as authored
    built.set(rel, bytes);
  }
  const gated = gatedSet(tools, built, files);   // the portal's code: packaged apart, never published (above)
  const nameOf = fingerprint(tools, built, gated);   // renames scripts and styles; rewrites the references between them
  for (const rel of files) if (rel.endsWith(".html")) built.set(rel, rewriteHtmlRefs(tools, built.get(rel).toString("utf8"), nameOf));
  fs.rmSync(out, { recursive: true, force: true });
  fs.rmSync(gatedOut, { recursive: true, force: true });
  const report = [];
  const gatedReport = [];
  for (const rel of files) {
    const bytes = built.get(rel);
    const named = nameOf.get(rel) || rel;
    const entry = { path: named, source: rel, sourceBytes: authored.get(rel), outputBytes: bytes.length, sha256: sha256(bytes) };
    if (gated.has(rel)) {
      const to = path.join(gatedOut, named.slice(GATED_PREFIX.length));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, bytes);
      gatedReport.push(entry);
    } else {
      const to = path.join(out, named);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, bytes);
      report.push(entry);
    }
  }
  const unresolved = await references(tools, out, gatedOut);
  if (unresolved.length) throw Object.assign(new Error(`the built site has references that lead nowhere:\n${unresolved.map((u) => `  ${u}`).join("\n")}`), { code: "build.unresolved" });
  return { files: report, gated: gatedReport, skipped, sourceBytes: report.reduce((n, f) => n + f.sourceBytes, 0), outputBytes: report.reduce((n, f) => n + f.outputBytes, 0) };
}

/* Which scripts a signed-out visitor may have: the ones the built pages name in their own script
 * tags (and any module an inline script imports), and everything those import in turn — the walk
 * never steps into the portal's own folder, whose only public files are its face (above). A script
 * the walk never reaches, and every portal script outside the face, is gated. Styles and shared
 * modules are never gated (the sign-in screens wear the same styles, and the shared modules are
 * the public registry and its utilities). */
function gatedSet(tools, built, files) {
  const scripts = new Set(files.filter((rel) => rel.startsWith(GATED_PREFIX) && rel.endsWith(".js")));
  const refsOf = new Map();
  for (const rel of scripts) refsOf.set(rel, scriptRefs(tools.acorn, built.get(rel).toString("utf8"), rel, scripts).map((r) => r.target));
  const reach = new Set();
  const queue = [];
  const step = (rel) => {
    if (!rel || !scripts.has(rel) || reach.has(rel)) return;
    if (rel.startsWith("assets/js/portal/") && !PORTAL_FACE.has(rel)) return;   // the boundary: recorded by the spelling, never stepped into
    reach.add(rel); queue.push(rel);
  };
  for (const rel of files) {
    if (!rel.endsWith(".html")) continue;
    const doc = tools.parse5.parse(built.get(rel).toString("utf8"));
    const each = (node) => {
      for (const c of node.childNodes || []) {
        if (c.nodeName === "script") {
          const src = (c.attrs || []).find((a) => a.name === "src");
          if (src) step(resolveRef(rel, src.value));
          else if (c.childNodes && c.childNodes[0]) for (const spec of moduleSpecifiers(tools.acorn, c.childNodes[0].value, rel)) step(resolveRef(rel, spec));
        }
        if (c.content) each(c.content);
        each(c);
      }
    };
    each(doc);
  }
  while (queue.length) { const rel = queue.shift(); for (const t of refsOf.get(rel) || []) step(t); }
  return new Set([...scripts].filter((rel) => !reach.has(rel) || (rel.startsWith("assets/js/portal/") && !PORTAL_FACE.has(rel))));
}

/* ---- fingerprinting: scripts and styles carry their content in their names ---- */

/* What ships under a fingerprinted name: every script and style. The service worker keeps its authored name (its
 * address is how a browser checks it for updates, and it fetches only pictures and fonts), as do the pages, which
 * are never cached and so always name the current files. */
const FINGERPRINTED = (rel) =>
  (rel.startsWith("assets/js/") && rel.endsWith(".js")) ||
  (rel.startsWith("shared/") && rel.endsWith(".mjs")) ||
  (rel.startsWith("assets/css/") && rel.endsWith(".css"));

const fingerprintedName = (rel, hash) => { const ext = path.posix.extname(rel); return `${rel.slice(0, -ext.length)}.${hash}${ext}`; };

/* A reference as references() resolves it: the file it names inside the built folder, or null for anything else. */
const resolveRef = (from, spec) => {
  const clean = spec.split(/[?#]/)[0];
  if (!clean.startsWith("/") && !clean.startsWith(".")) return null;
  return clean.startsWith("/") ? clean.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(from), clean));
};

/* The same reference, spelt for the target's fingerprinted name, keeping the author's form (absolute or relative)
 * and any ? or # tail. */
const newSpecifier = (from, spec, targetNew) => {
  const clean = spec.split(/[?#]/)[0];
  const tail = spec.slice(clean.length);
  if (spec.startsWith("/")) return `/${targetNew}${tail}`;
  let r = path.posix.relative(path.posix.dirname(from), targetNew);
  if (!r.startsWith(".")) r = `./${r}`;
  return r + tail;
};

/* Every span of `src` that names another fingerprinted file: the source of an import, export or dynamic import, and
 * any other string literal that names one. The second kind exists for the portal's area loader (portal/areas.js):
 * its modules are plain strings in a table, handed to import() through a variable, so the specifier rewriting alone
 * would leave them pointing at names that no longer exist. A literal counts only when it is path-shaped (leading
 * . or /), names a script or style, and resolves to a file that ships — a data string that merely looks like one is
 * left alone unless it names a real file, and a property key or member name is never a reference. Spans cover the
 * string's content, inside its quotes. */
function scriptRefs(acorn, src, rel, targets) {
  const ast = acorn.parse(src, { ecmaVersion: "latest", sourceType: "module" });
  const refs = [];
  const sources = new Set();
  const collect = (n) => {
    if (!n || typeof n.type !== "string") return;
    if ((n.type === "ImportDeclaration" || n.type === "ExportNamedDeclaration" || n.type === "ExportAllDeclaration") && n.source) sources.add(n.source);
    if (n.type === "ImportExpression" && n.source.type === "Literal") sources.add(n.source);
    for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v.type === "string") collect(v); }
  };
  collect(ast);
  for (const lit of sources) {
    const target = resolveRef(rel, lit.value);
    if (target && targets.has(target)) refs.push({ start: lit.start + 1, end: lit.end - 1, spec: lit.value, target });
  }
  const visit = (n, parent) => {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "Literal" && typeof n.value === "string" && !sources.has(n)
      && !(parent && ((parent.type === "Property" && parent.key === n && !parent.computed) || (parent.type === "MemberExpression" && parent.property === n && !parent.computed)))) {
      const target = /\.(js|mjs|css)$/.test(n.value.split(/[?#]/)[0]) ? resolveRef(rel, n.value) : null;
      if (target && targets.has(target)) refs.push({ start: n.start + 1, end: n.end - 1, spec: n.value, target });
    }
    for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach((c) => visit(c, n)); else if (v && typeof v.type === "string") visit(v, n); }
  };
  visit(ast, null);
  return refs;
}

const applyRefs = (text, refs, spell) => {
  let out = text;
  for (const r of [...refs].sort((a, b) => b.start - a.start)) out = out.slice(0, r.start) + spell(r.spec, r.target) + out.slice(r.end);
  return out;
};

/* Rename every fingerprinted file in `built` (authored path → final bytes) to name.<hash>.<ext> and rewrite the
 * references between them, in place. A file's hash covers its bytes after its own references were rewritten, so
 * files are settled in dependency order (a change to a module renames every module that imports it, directly or
 * indirectly — a cached page can never be handed a mixture of two publishes). Files that import each other in a
 * circle, none today, are hashed as one group over their combined bytes and share the group's hash, so the circle
 * is renamed whole or not at all. Styles name nothing but fonts and data (no @import, no style-to-style url()),
 * so they settle on their own bytes. Returns authored path → fingerprinted path. */
function fingerprint(tools, built, gated = new Set()) {
  const targets = new Set([...built.keys()].filter(FINGERPRINTED));
  const refsOf = new Map();
  for (const rel of targets) refsOf.set(rel, /\.(js|mjs)$/.test(rel) ? scriptRefs(tools.acorn, built.get(rel).toString("utf8"), rel, targets) : []);
  const edges = new Map([...refsOf].map(([rel, refs]) => [rel, [...new Set(refs.map((r) => r.target))]]));
  // Tarjan: the groups of files that import each other, directly or in a circle.
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], groups = [];
  let counter = 0;
  const strong = (v) => {
    index.set(v, counter); low.set(v, counter); counter += 1; stack.push(v); onStack.add(v);
    for (const w of edges.get(v)) {
      if (!index.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) === index.get(v)) { const g = []; let w; do { w = stack.pop(); onStack.delete(w); g.push(w); } while (w !== v); groups.push(g); }
  };
  for (const v of targets) if (!index.has(v)) strong(v);
  // Settle the groups dependencies-first (Kahn over the group graph).
  const groupOf = new Map(); groups.forEach((g, i) => g.forEach((rel) => groupOf.set(rel, i)));
  const pending = groups.map((g, i) => new Set(g.flatMap((rel) => edges.get(rel)).map((t) => groupOf.get(t)).filter((j) => j !== i)));
  const order = [];
  for (let left = groups.map((_, i) => i).filter((i) => pending[i].size === 0); left.length; ) {
    const i = left.shift(); order.push(i);
    pending.forEach((deps, j) => { if (deps.delete(i) && deps.size === 0) left.push(j); });
  }
  if (order.length !== groups.length) throw new Error("the module graph could not be ordered for fingerprinting");
  const nameOf = new Map();
  /* A reference's spelling follows the boundary (above): to a gated file, its /api/portal/ address,
   * from a gated file to a public one, the published address; between two files on the same side,
   * the author's own form, as before. The tail (? or #) rides along in every case. */
  const spell = (from, spec, target) => {
    const targetNew = nameOf.get(target);
    const tail = spec.slice(spec.split(/[?#]/)[0].length);
    if (gated.has(target)) return `${gatedRoute(targetNew)}${tail}`;
    if (gated.has(from)) return `/${targetNew}${tail}`;
    return newSpecifier(from, spec, targetNew);
  };
  for (const i of order) {
    const group = groups[i];
    const inGroup = new Set(group);
    for (const rel of group) {
      const out = refsOf.get(rel).filter((r) => !inGroup.has(r.target));
      if (out.length) built.set(rel, Buffer.from(applyRefs(built.get(rel).toString("utf8"), out, (spec, target) => spell(rel, spec, target))));
    }
    if (group.length === 1 && !edges.get(group[0]).includes(group[0])) {
      nameOf.set(group[0], fingerprintedName(group[0], sha256(built.get(group[0])).slice(0, 10)));
    } else {
      const h = crypto.createHash("sha256");
      for (const rel of [...group].sort()) { h.update(rel); h.update(built.get(rel)); }
      const hash = h.digest("hex").slice(0, 10);
      for (const rel of group) nameOf.set(rel, fingerprintedName(rel, hash));
      for (const rel of group) {
        const within = refsOf.get(rel).filter((r) => inGroup.has(r.target));
        if (within.length) built.set(rel, Buffer.from(applyRefs(built.get(rel).toString("utf8"), within, (spec, target) => spell(rel, spec, target))));
      }
    }
  }
  return nameOf;
}

/* A built page, with its script and style addresses spelt with the fingerprinted names. Only the elements
 * references() holds a page to (script, link, img) are rewritten, and only when the address names a fingerprinted
 * file; a page that names none comes back byte for byte as cleaned. */
function rewriteHtmlRefs(tools, src, nameOf) {
  const { parse, serialize } = tools.parse5;
  const doc = parse(src);
  let changed = false;
  const each = (node) => {
    for (const c of node.childNodes || []) {
      for (const a of c.attrs || []) {
        if (!((a.name === "src" || a.name === "href") && ["script", "link", "img"].includes(c.nodeName))) continue;
        const p = a.value.split(/[?#]/)[0];
        if (!p.startsWith("/") || p.startsWith("//")) continue;
        const target = p.slice(1);
        if (nameOf.has(target)) { a.value = `/${nameOf.get(target)}${a.value.slice(p.length)}`; changed = true; }
      }
      if (c.content) each(c.content);
      each(c);
    }
  };
  each(doc);
  return changed ? Buffer.from(serialize(doc)) : Buffer.from(src);
}

/* Every module import, and every local src/href in the HTML, read from the final bytes, resolves to a file in
 * `dir` — or, for a reference spelt as a gated address (above), in the gated package `gatedDir`. */
async function references(tools, dir, gatedDir) {
  const bad = [];
  const existsIn = (base, rel) => !!base && fs.existsSync(path.join(base, rel)) && fs.statSync(path.join(base, rel)).isFile();
  const check = (base, rel, fromLabel) => {
    const ext = path.extname(rel);
    if (ext !== ".js" && ext !== ".mjs") return;
    for (const spec of moduleSpecifiers(tools.acorn, fs.readFileSync(path.join(base, rel), "utf8"), rel)) {
      if (spec.startsWith("/api/portal/")) { if (gatedDir && !existsIn(gatedDir, spec.slice("/api/portal/".length))) bad.push(`${fromLabel}: imports ${spec}, missing from the gated package`); continue; }
      if (spec.startsWith("/api/")) continue;   // the function, as with the pages below
      if (!spec.startsWith("/") && !spec.startsWith(".")) { bad.push(`${fromLabel}: imports ${spec}, not a local file`); continue; }
      const target = spec.startsWith("/") ? spec.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
      if (!existsIn(base, target) && !existsIn(dir, target)) bad.push(`${fromLabel}: imports ${spec}, missing`);
    }
  };
  for (const rel of walk(dir)) {
    const ext = path.extname(rel);
    const text = () => fs.readFileSync(path.join(dir, rel), "utf8");
    if (ext === ".js" || ext === ".mjs") check(dir, rel, rel);
    if (ext === ".html") {
      const doc = tools.parse5.parse(text());
      const each = (node) => {
        for (const c of node.childNodes || []) {
          for (const a of c.attrs || []) {
            if (!(["src", "href"].includes(a.name) && ["script", "link", "img"].includes(c.nodeName))) continue;
            if (!a.value.startsWith("/") || a.value.startsWith("//") || a.value.startsWith("/api/")) continue;   // /api/ is the function
            const p = a.value.split(/[?#]/)[0].slice(1);
            if (!existsIn(dir, p)) bad.push(`${rel}: <${c.nodeName} ${a.name}="${a.value}"> missing`);
          }
          if (c.content) each(c.content);
          each(c);
        }
      };
      each(doc);
    }
  }
  if (gatedDir && fs.existsSync(gatedDir)) for (const rel of walk(gatedDir)) check(gatedDir, rel, `gated ${rel}`);
  return bad;
}

function moduleSpecifiers(acorn, src, rel) {
  const ast = acorn.parse(src, { ecmaVersion: "latest", sourceType: "module" });
  const out = [];
  const visit = (n) => {
    if (!n || typeof n.type !== "string") return;
    if ((n.type === "ImportDeclaration" || n.type === "ExportNamedDeclaration" || n.type === "ExportAllDeclaration") && n.source) out.push(n.source.value);
    if (n.type === "ImportExpression" && n.source.type === "Literal") out.push(n.source.value);
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v.type === "string") visit(v);
    }
  };
  try { visit(ast); } catch (e) { throw new Error(`${rel}: ${e.message}`); }
  return out;
}

/* ---- the audit: what a seeded leak must trip ---- */

/* CSS comments by the CSS Syntax tokenizer's rules (§4.3): a comment starts with /* outside a string or an unquoted
 * url( … ), and runs to the next * /. Returns each comment's text. */
export function cssComments(src) {
  const found = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      found.push(src.slice(i + 2, end < 0 ? src.length : end));
      i = end < 0 ? src.length : end + 2;
    } else if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1;
      i++;
    } else if (/url\($/i.test(src.slice(Math.max(0, i - 3), i + 1)) && !/^\s*["']/.test(src.slice(i + 1, i + 40))) {
      const end = src.indexOf(")", i);
      i = end < 0 ? src.length : end + 1;
    } else i++;
  }
  return found;
}

export function jsComments(acorn, src, rel) {
  const found = [];
  acorn.parse(src, { ecmaVersion: "latest", sourceType: "module", allowHashBang: true, onComment: (block, text) => found.push(text) });
  void rel;
  return found;
}

const MAP_LINE = /[#@]\s*source(?:Mapping)?URL\s*=/;

/* Image metadata (the split, 15 November 2026): a shipped picture carries no XMP packet and no
 * EXIF block — a design tool's export writes its creator's name, document id and workspace into
 * both (the site's favicons carried Canva's, which is how this was found). PNG: the eXIf chunk
 * and a text chunk holding the XMP packet. WebP: the RIFF container's EXIF and XMP chunks. An
 * XMP packet is also searched for raw, whatever chunk or file holds it. Pixel data is never read. */
export function imageMetadata(buf) {
  const found = new Set();
  if (buf.includes("XML:com.adobe.xmp") || buf.includes("<x:xmpmeta")) found.add("carries XMP metadata");
  if (buf.length > 8 && buf.toString("ascii", 1, 4) === "PNG") {
    let off = 8;
    while (off + 8 <= buf.length) {
      const len = buf.readUInt32BE(off);
      const type = buf.toString("ascii", off + 4, off + 8);
      if (type === "eXIf") found.add("carries EXIF metadata (a PNG eXIf chunk)");
      if (type === "IEND" || len < 0) break;
      off += 12 + len;
    }
  } else if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    let off = 12;
    while (off + 8 <= buf.length) {
      const type = buf.toString("ascii", off, off + 4);
      const len = buf.readUInt32LE(off + 4);
      if (type === "EXIF") found.add("carries EXIF metadata (a WebP EXIF chunk)");
      if (type === "XMP ") found.add("carries XMP metadata (a WebP XMP chunk)");
      off += 8 + len + (len % 2);
    }
  }
  return [...found];
}

export async function auditArtifact(dir, tools, { gatedDir: gatedOpt } = {}) {
  tools = tools || await loadTools();
  const findings = [];
  const add = (rel, msg) => findings.push(`${rel}: ${msg}`);
  if (!fs.existsSync(dir)) return [`${dir}: not built`];
  const all = walk(dir);
  for (const rel of all.links) add(rel, "may not ship — a symbolic link");
  for (const rel of all) {
    const a = allowed(rel);
    if (!a.ok) { add(rel, `may not ship — ${a.why}`); continue; }
    const ext = path.extname(rel);
    if (ext === ".png" || ext === ".webp") { for (const m of imageMetadata(fs.readFileSync(path.join(dir, rel)))) add(rel, m); continue; }
    if (![".js", ".mjs", ".css", ".html"].includes(ext)) continue;
    const src = fs.readFileSync(path.join(dir, rel), "utf8");
    const comments = (list, where) => {
      for (const t of list) {
        if (MAP_LINE.test(t)) add(rel, `${where}a source map line (${t.trim().slice(0, 60)})`);
        else if (!LEGAL(t.trim())) add(rel, `${where}a developer comment (${t.trim().slice(0, 60)})`);
      }
    };
    try {
      if (ext === ".js" || ext === ".mjs") comments(jsComments(tools.acorn, src, rel), "");
      if (ext === ".css") comments(cssComments(src), "");
      if (ext === ".html") {
        const visit = (node) => {
          for (const c of node.childNodes || []) {
            if (c.nodeName === "#comment" && !LEGAL(c.data.trim())) add(rel, `an HTML comment (${c.data.trim().slice(0, 60)})`);
            if (c.nodeName === "style" && c.childNodes?.[0]) comments(cssComments(c.childNodes[0].value), "inline <style>: ");
            if (c.nodeName === "script" && c.childNodes?.[0]) {
              const type = (c.attrs.find((x) => x.name === "type")?.value || "").toLowerCase();
              if (!type || /javascript|module/.test(type)) comments(jsComments(tools.acorn, c.childNodes[0].value, rel), "inline <script>: ");
            }
            if (c.content) visit(c.content);
            visit(c);
          }
        };
        visit(tools.parse5.parse(src));
      }
    } catch (e) { add(rel, `could not be parsed (${e.message})`); }
  }
  /* The gated package (exposure fix 3, completed 30 November 2026): the caller that built
   * with a separate gated folder names it (ops/build.mjs builds into netlify/portal-assets,
   * not `${dir}-gated`), and the audit then walks that real package — its references are
   * checked and none of its files may also sit inside the published site. A named package
   * that is not there is itself a finding: the audit never fails open on a missing one. */
  const gatedDir = gatedOpt !== undefined ? gatedOpt : `${dir}-gated`;
  if (gatedOpt !== undefined && !fs.existsSync(gatedDir)) findings.push(`${gatedDir}: the gated package is missing, so its files and references could not be audited`);
  if (fs.existsSync(gatedDir)) {
    for (const rel of walk(gatedDir)) {
      if (fs.existsSync(path.join(dir, "assets/js", rel))) add(path.posix.join("assets/js", rel), "a gated portal file inside the published site — gated files ship only through the portal route");
    }
  }
  for (const u of await references(tools, dir, fs.existsSync(gatedDir) ? gatedDir : undefined).catch((e) => [String(e.message)])) findings.push(u);
  return findings;
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || OUT);
  try {
    const r = await buildArtifact(out);
    const findings = await auditArtifact(out);
    fs.mkdirSync(path.join(ROOT, "tmp"), { recursive: true });
    fs.writeFileSync(path.join(ROOT, "tmp", "artifact-report.json"), JSON.stringify(r, null, 2));
    for (const f of findings) console.log(`ERROR [artifact] ${f}`);
    console.log(`artifact: ${r.files.length} files, ${r.sourceBytes} bytes authored → ${r.outputBytes} bytes in ${path.relative(ROOT, out) || out}; ${findings.length} finding(s)`);
    process.exit(findings.length ? 1 : 0);
  } catch (e) {
    console.error(`ERROR [artifact] ${e.message}`);
    process.exit(1);
  }
}
