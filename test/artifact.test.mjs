/* The deployable site (ops/artifact.mjs; X Queue 2, 25 October 2026): dist/ is site/ without developer comments;
 * scripts and styles also ship under fingerprinted names (25 November 2026), and nothing else changes. The audit
 * that ops/check.mjs runs on it must catch each kind of leak seeded into a clean build, and pass the clean build
 * itself. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import url from "node:url";
import { buildArtifact, auditArtifact, loadTools, allowed, cssComments, imageMetadata, INTERNAL, SITE, OUT as OUT_DIR } from "../ops/artifact.mjs";

const tools = await loadTools();
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "spill-artifact-"));
const OUT = path.join(scratch, "dist");
const treeHash = (dir) => {
  const h = crypto.createHash("sha256");
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else h.update(path.relative(dir, p)).update(fs.readFileSync(p)); } };
  walk(dir);
  return h.digest("hex");
};
let built;
/* Scripts and styles ship under fingerprinted names (ops/artifact.mjs): builtRel spells an authored path as the
 * build wrote it, and esc quotes a path for a finding pattern. */
const builtRel = (rel) => built.files.find((f) => f.source === rel)?.path || rel;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const siteBefore = treeHash(SITE);
test.before(async () => { built = await buildArtifact(OUT); });
test.after(() => fs.rmSync(scratch, { recursive: true, force: true }));

test("the build leaves site/ as authored, ships only allowed files, and its own audit finds nothing", async () => {
  assert.equal(treeHash(SITE), siteBefore, "site/ is unchanged");
  assert.deepEqual(await auditArtifact(OUT, tools), []);
  assert.ok(built.outputBytes < built.sourceBytes, `${built.outputBytes} < ${built.sourceBytes}`);
  for (const f of built.files) assert.ok(allowed(f.path).ok, f.path);
  // Licence and robots policy travel unchanged.
  for (const rel of ["assets/fonts/OFL-atkinson-hyperlegible.txt", "robots.txt"]) assert.ok(fs.readFileSync(path.join(OUT, rel)).equals(fs.readFileSync(path.join(SITE, rel))), rel);
});

test("every word people read comes through unchanged: the public copy registry, forms and AI policy", async () => {
  for (const [mod, names] of [["registry-public.mjs", ["FIELDS", "SCREENS"]], ["forms.mjs", ["DEFAULT_FORMS"]], ["ai-policy.mjs", ["AI_POLICY"]]]) {
    const a = await import(url.pathToFileURL(path.join(SITE, "shared", mod)).href);
    const b = await import(url.pathToFileURL(path.join(OUT, builtRel(`shared/${mod}`))).href);
    for (const n of names) assert.deepEqual(JSON.parse(JSON.stringify(b[n])), JSON.parse(JSON.stringify(a[n])), `${mod} › ${n}`);
  }
});

test("the split (15 November 2026): the internal corpus is not in the built folder, and the public registry holds exactly the public keys", async () => {
  for (const rel of INTERNAL) assert.ok(!fs.existsSync(path.join(OUT, rel)), `${rel} must not ship`);
  for (const rel of built.skipped) assert.ok(INTERNAL.has(rel), `skipped file is on the internal list: ${rel}`);
  for (const rel of INTERNAL) if (fs.existsSync(path.join(SITE, rel))) assert.ok(built.skipped.includes(rel), `${rel} was skipped`);
  const full = await import(url.pathToFileURL(path.join(SITE, "shared", "registry.mjs")).href);
  const pub = await import(url.pathToFileURL(path.join(SITE, "shared", "registry-public.mjs")).href);
  assert.deepEqual(new Set(pub.FIELDS.map((f) => f.key)),
    new Set(full.FIELDS.filter((f) => full.isPublicKey(f.key)).map((f) => f.key)),
    "registry-public.mjs holds exactly the keys registry.mjs › isPublicKey calls public");
});

test("image metadata is caught: an XMP packet and an EXIF block in a shipped picture", async () => {
  const dir = path.join(scratch, "imaged");
  fs.cpSync(OUT, dir, { recursive: true });
  // A minimal PNG carrying an iTXt XMP chunk and an eXIf chunk (chunk CRCs are not the audit's concern).
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "ascii"); data.copy(b, 8); return b; };
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", Buffer.alloc(13)),
    chunk("iTXt", Buffer.from("XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta xmlns:x=\"adobe:ns:meta/\"></x:xmpmeta>", "latin1")),
    chunk("eXIf", Buffer.from("II*\0", "latin1")),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(path.join(dir, "assets/img/seeded.png"), png);
  const findings = await auditArtifact(dir, tools);
  assert.ok(findings.some((f) => /^assets\/img\/seeded\.png: carries XMP metadata/.test(f)), `XMP not caught:\n${findings.join("\n")}`);
  assert.ok(findings.some((f) => /^assets\/img\/seeded\.png: carries EXIF metadata/.test(f)), `EXIF not caught:\n${findings.join("\n")}`);
  assert.deepEqual(imageMetadata(fs.readFileSync(path.join(SITE, "assets/img/favicon-64.png"))), [], "the shipped favicon is clean");
});

test("every page's elements, attributes and visible text are the same after cleaning", () => {
  const shape = (html) => {
    const out = [];
    // A script or style address carries its fingerprint in the built page; mask it, so the comparison stays
    // about the page's elements, attributes and text (the names themselves are the build's business, above).
    const mask = (v) => v.replace(/\.[0-9a-f]{10}\.(js|mjs|css)/g, ".$1");
    const visit = (n) => {
      for (const c of n.childNodes || []) {
        if (c.nodeName === "#comment") continue;
        if (c.nodeName === "#text") { if (c.value.trim()) out.push(`text:${c.value.trim()}`); continue; }
        if (c.nodeName === "style" || c.nodeName === "script") { out.push(`<${c.nodeName}>`); continue; }   // re-printed by esbuild
        out.push(`<${c.nodeName} ${(c.attrs || []).map((x) => `${x.name}=${mask(x.value)}`).join(" ")}>`);
        if (c.content) visit(c.content);
        visit(c);
      }
    };
    visit(tools.parse5.parse(html));
    return out;
  };
  const pages = built.files.filter((f) => f.path.endsWith(".html"));
  assert.ok(pages.length >= 7);
  for (const { path: rel } of pages) assert.deepEqual(shape(fs.readFileSync(path.join(OUT, rel), "utf8")), shape(fs.readFileSync(path.join(SITE, rel), "utf8")), rel);
});

test("seeded leaks are each caught: an HTML comment, a .mjs note, a CSS comment, a map, a map line, docs, a backup, an unlisted file", async () => {
  const dir = path.join(scratch, "seeded");
  fs.cpSync(OUT, dir, { recursive: true });
  const append = (rel, s) => fs.appendFileSync(path.join(dir, rel), s);
  const write = (rel, s) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), s); };
  const html = path.join(dir, "index.html");
  fs.writeFileSync(html, fs.readFileSync(html, "utf8").replace("</head>", "<!-- TODO internal: fictional note --><style>/* inline internal */ p{color:red}</style></head>"));
  append(builtRel("shared/time.mjs"), "\n// internal note in a module\n");
  append(builtRel("assets/css/base.css"), "\n/* internal css note */\n");
  append(builtRel("assets/js/home.js"), "\n//# sourceMappingURL=home.js.map\n");
  write("assets/js/home.js.map", "{}");
  write("docs/notes.md", "fictional");
  write("README.md", "fictional");
  write("assets/css/base.css.bak", "p{}");
  write("assets/img/extra.svg", "<svg/>");
  const findings = await auditArtifact(dir, tools);
  const has = (re, what) => assert.ok(findings.some((f) => re.test(f)), `${what} not caught:\n${findings.join("\n")}`);
  has(/^index\.html: an HTML comment \(TODO internal/, "the HTML comment");
  has(/^index\.html: inline <style>: a developer comment/, "the inline style comment");
  has(new RegExp(`^${esc(builtRel("shared/time.mjs"))}: a developer comment \\(internal note`), "the .mjs note");
  has(new RegExp(`^${esc(builtRel("assets/css/base.css"))}: a developer comment`), "the CSS comment");
  has(new RegExp(`^${esc(builtRel("assets/js/home.js"))}: a source map line`), "the sourceMappingURL line");
  has(/^assets\/js\/home\.js\.map: may not ship — a source map/, "the map file");
  has(/^docs\/notes\.md: may not ship/, "the docs folder");
  has(/^README\.md: may not ship — documentation/, "the README");
  has(/^assets\/css\/base\.css\.bak: may not ship — a backup/, "the backup");
  has(/^assets\/img\/extra\.svg: may not ship — not on the allowlist/, "the unlisted file");
  assert.equal(findings.length, 10, findings.join("\n"));
});

test("strings that look like comments and licence comments are not findings", async () => {
  const dir = path.join(scratch, "lookalikes");
  fs.cpSync(OUT, dir, { recursive: true });
  fs.appendFileSync(path.join(dir, builtRel("shared/time.mjs")), '\nexport const LOOKS = ["/* not a comment */", "<!-- nor this -->", `// nor ${"this"}`, /\\/\\*x/];\n/*! fictional licence notice */\n');
  fs.appendFileSync(path.join(dir, builtRel("assets/css/base.css")), '\n.x::after{content:"/* not a comment */";background:url(data:image/png;base64,/*x)}\n/*! @license fictional */\n');
  assert.deepEqual(await auditArtifact(dir, tools), []);
  assert.deepEqual(cssComments('a{content:"/*"}/* real */b{background:url(/*x)}'), [" real "]);
});

test("the build refuses a site holding a file that may not ship, and never writes into site/", async () => {
  const site = path.join(scratch, "site-copy");
  fs.cpSync(SITE, site, { recursive: true });
  fs.writeFileSync(path.join(site, "assets", "js", "app.js.map"), "{}");
  await assert.rejects(buildArtifact(path.join(scratch, "never"), { site }), (e) => e.code === "build.refused" && /app\.js\.map: a source map/.test(e.message));
  await assert.rejects(buildArtifact(SITE), /never writes into/);
});

test("the build refuses to empty the repository, a folder holding it, or a project folder; and refuses hidden folders and links", async () => {
  const root = path.resolve(import.meta.dirname, "..");
  for (const out of [root, path.dirname(root), path.join(SITE, "assets")]) await assert.rejects(buildArtifact(out), /never writes into/, out);
  assert.ok(fs.existsSync(path.join(root, "package.json")), "nothing was emptied");
  const project = path.join(scratch, "a-project");
  fs.mkdirSync(project, { recursive: true }); fs.writeFileSync(path.join(project, "package.json"), "{}");
  await assert.rejects(buildArtifact(project), /holds a \.git or package\.json/);
  assert.equal(allowed("assets/js/.scratch/notes.js").ok, false, "a hidden folder under an allowed one");
  const site = path.join(scratch, "site-links");
  fs.cpSync(SITE, site, { recursive: true });
  fs.symlinkSync("/etc/hostname", path.join(site, "assets", "js", "linked.js"));
  await assert.rejects(buildArtifact(path.join(scratch, "never2"), { site }), (e) => /linked\.js: a symbolic link/.test(e.message));
});

test("netlify.toml publishes the folder the build writes, and the functions still carry site/shared", () => {
  const toml = fs.readFileSync(path.resolve(import.meta.dirname, "../netlify.toml"), "utf8");
  assert.match(toml, /^\s*command = "npm run build"$/m);
  assert.equal(/^\s*publish = "([^"]+)"$/m.exec(toml)?.[1], path.basename(OUT_DIR));
  assert.match(toml, /included_files = \[[^\]]*"site\/shared\/\*\*"/);
});
