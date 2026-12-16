/* Proves the publishing filter — by breaking it on purpose, one break at a time.
 *
 * A check that goes red for a reason it does not name sends you to the wrong place with
 * confidence, so every case here asserts the WORDING of the finding, not just that something
 * failed. And the last case proves the negative: an untouched output must produce nothing.
 *
 * Each break is applied to a throwaway copy of the real output in a temp directory — never to
 * `public/`, which a running dev server may be serving.
 *
 *   node ops/cal_publish.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { transformSync } from "esbuild";
import {
  auditOutput, exciseDemo, exciseDemoChrome, stripJsComments, stripCssComments, stripHtmlComments, cleanJson, resolveTrace,
} from "./publish.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REAL = path.join(ROOT, "public");

if (!fs.existsSync(REAL)) {
  console.log("cal_publish: no public/ — run `node ops/build_public.mjs` first");
  process.exit(1);
}

let pass = 0;
let fail = 0;

function scratch() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "cal-publish-"));
  fs.cpSync(REAL, d, { recursive: true });
  return d;
}

/* `want` is a fragment of the finding this break MUST produce. A break that fails under some
   other name is recorded as a failure, because that is the case this is here to catch. */
function breaks(name, mutate, want) {
  const dir = scratch();
  try {
    mutate(dir);
    const { findings } = auditOutput(dir);
    const hit = findings.find((f) => f.includes(want));
    if (hit) { pass++; console.log(`  caught  ${name}\n            -> ${hit}`); }
    else {
      fail++;
      console.log(`  MISSED  ${name}`);
      console.log(`            wanted a finding containing: ${want}`);
      console.log(findings.length ? `            got: ${findings.slice(0, 3).join(" | ")}` : "            got: nothing at all");
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function throws(name, fn, want) {
  try {
    fn();
    fail++;
    console.log(`  MISSED  ${name} — it returned instead of refusing`);
  } catch (e) {
    if (String(e.message).includes(want)) { pass++; console.log(`  caught  ${name}\n            -> ${e.message}`); }
    else { fail++; console.log(`  MISSED  ${name} — refused under the wrong name: ${e.message}`); }
  }
}

console.log("Breaking the publishing filter on purpose\n");

breaks("an internal .md walks into the output",
  (d) => fs.writeFileSync(path.join(d, "modules", "README.md"), "# how to add a module\n"),
  "not on the allowlist");

breaks("a comment survives in shipped JS",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), "\n/* internal: the reset code is in the runbook */\n"),
  "comment(s) survived");

/* XSEC-2, 25 Oct 2026: the maps and the readable source stay off the CDN. The third break was the one comment this
   audit used to let through (LH-4, 5 Oct); it must be caught now. */
breaks("a source map is published beside a script",
  (d) => fs.writeFileSync(path.join(d, "assets", "js", "icons.js.map"), '{"version":3,"sources":["icons.src.js"],"names":[],"mappings":"AAAA"}\n'),
  "a source map on the CDN");

breaks("a script's readable source is published",
  (d) => fs.writeFileSync(path.join(d, "assets", "js", "icons.src.js"), "function icon(name) { return name; }\n"),
  "readable source on the CDN");

breaks("a script names its source map",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), "\n//# sourceMappingURL=icons.js.map\n"),
  "a source-map directive in");

breaks("a stylesheet names its source map",
  (d) => fs.appendFileSync(path.join(d, "assets", "css", "intranet.css"), "\n/*# sourceMappingURL=intranet.css.map */\n"),
  "a source-map directive in");

breaks("a comment survives in shipped CSS",
  (d) => fs.appendFileSync(path.join(d, "assets", "css", "intranet.css"), "\n/* TODO before launch */\n"),
  "comment survived");

breaks("a comment survives in the shell HTML",
  (d) => { const p = path.join(d, "index.html"); fs.writeFileSync(p, fs.readFileSync(p, "utf8") + "\n<!-- staging password is on the whiteboard -->\n"); },
  "comment survived");

breaks("a console call ships",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), "\nvar _l = console.log;\n"),
  "console.* in shipped JS");

breaks("the build rig is named in shipped code",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), '\nvar _n = "see gates/parity.mjs";\n'),
  "build-rig filename");

breaks("an account and its password are printed together",
  (d) => { const p = path.join(d, "index.html"); fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("</body>", "<p>director@wisc.edu / 654321</p></body>")); },
  "account and password printed together");

breaks("a password literal is left in the bundle",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), '\nvar _u = { "password": "123456" };\n'),
  "a literal password");

breaks("a documentation key survives in shipped JSON",
  (d) => { const p = path.join(d, "modules", "links.json"); const j = JSON.parse(fs.readFileSync(p, "utf8")); j._comment = "internal"; fs.writeFileSync(p, JSON.stringify(j)); },
  "documentation key survived");

/* Source-exposure fixes, 15 November 2026: the refusals those fixes added, broken on
   purpose like the rest. The copy files and the vocabulary are served by the functions
   behind a session check; a static copy in the output is the leak they exist to close. */
breaks("the editor's copy text is published as a static file",
  (d) => fs.writeFileSync(path.join(d, "assets", "js", "copy-text.js"), "window.__COPY_TEXT__ = {};\n"),
  "editor material the functions serve");

breaks("the editor's copy index is published as a static file",
  (d) => fs.writeFileSync(path.join(d, "assets", "js", "copy-index.js"), "window.__COPY_INDEX__ = {};\n"),
  "editor material the functions serve");

breaks("the search vocabulary is published",
  (d) => fs.writeFileSync(path.join(d, "modules", "search-vocabulary.json"), "{}\n"),
  "editor material the functions serve");

breaks("a platform-default hostname ships in the bundle",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), '\nvar _h = "https://badgersupports-public.netlify.app/forms/";\n'),
  "a platform-default hostname");

breaks("a badgersupports.org hostname the fold has never shipped",
  (d) => fs.appendFileSync(path.join(d, "assets", "js", "icons.js"), '\nvar _h = "https://staging.badgersupports.org/";\n'),
  "hostname the fold has never shipped");

breaks("a maintainer annotation rides a shipped note field",
  (d) => { const p = path.join(d, "modules", "links.json"); const j = JSON.parse(fs.readFileSync(p, "utf8")); j.note = "Added 15 September 2026 on Nicholas's instruction: this entry exists so the calibration has a dated provenance to catch, and it is long enough to be an annotation rather than a label."; fs.writeFileSync(p, JSON.stringify(j)); },
  "a maintainer annotation in a shipped note field");

console.log("");
throws("app.js with its demo sentinels removed", () => exciseDemo("var Mock = (function(){})();"), "sentinels are missing");
throws("app.js with two demo regions", () => exciseDemo("/* BUILD:DEMO-ONLY-START */a/* BUILD:DEMO-ONLY-END */\n/* BUILD:DEMO-ONLY-START */b"), "more than one");
throws("JS that does not parse", () => stripJsComments("function ( {"), "could not parse");
throws("CSS with an unterminated comment", () => stripCssComments("a{}/* oops"), "unterminated CSS comment");
throws("HTML carrying an inline script", () => stripHtmlComments("<script>var a=1</script>"), "inline <script>");
throws("index.html with its demo banner already gone", () => exciseDemoChrome("<html><body></body></html>"), "exactly one demo banner");
throws("index.html with two demo banners", () => exciseDemoChrome('<div id="demo-banner">a</div><div id="demo-banner">b</div>'), "exactly one demo banner");

console.log("");
/* XSEC-2: a release's private maps turn a trace from the live site back into the line that threw. A script minified
   here with its map, laid out as release-maps/ lays one out, then a trace naming it — and one naming a release this
   disk does not hold, which must say so rather than guess. */
{
  const src = "function first(a) {\n  return a + 1;\n}\nfunction second(b) {\n  throw new Error(\"x\" + b);\n}\n";
  const r = transformSync(src, { minify: true, sourcemap: "external", sourcefile: "t.src.js", sourcesContent: false });
  const maps = fs.mkdtempSync(path.join(os.tmpdir(), "cal-publish-maps-"));
  try {
    const dir = path.join(maps, "v0123456789ab", "assets", "v", "v0123456789ab", "js");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "t.js.map"), r.map);
    fs.writeFileSync(path.join(dir, "t.src.js"), src);
    const col = r.code.indexOf("throw") + 1;
    const got = resolveTrace(maps, `Error: x1\n    at second (https://home.example.org/assets/v/v0123456789ab/js/t.js:1:${col})`);
    if (got.resolved === 1 && /t\.src\.js:5:/.test(got.lines[0]) && got.lines[0].includes('throw new Error("x" + b);')) {
      pass++; console.log(`  kept    a trace resolves to the line that threw\n            -> ${got.lines[0].replace(/\n\s*/, " | ")}`);
    } else { fail++; console.log(`  BROKE   the trace did not resolve to line 5: ${JSON.stringify(got)}`); }
    const gone = resolveTrace(maps, "at x (https://home.example.org/assets/v/vffffffffffff/js/t.js:1:1)");
    if (gone.unresolved === 1 && gone.lines[0].includes("is not in release-maps/")) { pass++; console.log("  kept    a release this disk does not hold is named, not guessed"); }
    else { fail++; console.log(`  BROKE   a missing release was not reported: ${JSON.stringify(gone)}`); }
  } finally {
    fs.rmSync(maps, { recursive: true, force: true });
  }
}

console.log("");
/* The negatives — the half a calibration usually forgets. A filter that reports a finding on
   everything is not a filter. */
{
  const kept = stripCssComments('a::after{content:"/* not a comment */"}');
  if (kept.includes("not a comment")) { pass++; console.log("  kept    a comment marker inside a CSS string"); }
  else { fail++; console.log("  BROKE   a comment marker inside a CSS string was eaten"); }
}
{
  const kept = stripJsComments('var u = "https://example.org/a"; var r = /a\\/b/;');
  if (kept.includes("https://example.org/a") && kept.includes("/a\\/b/")) { pass++; console.log("  kept    a URL in a string and a regex literal"); }
  else { fail++; console.log(`  BROKE   a URL or a regex literal was eaten: ${kept}`); }
}
{
  const kept = cleanJson('{"_comment":"x","commentary":"keep me","a":{"_note":1,"b":2}}');
  const j = JSON.parse(kept);
  if (j.commentary === "keep me" && j.a.b === 2 && !("_comment" in j) && !("_note" in j.a)) { pass++; console.log("  kept    a real key whose name merely starts like a doc key"); }
  else { fail++; console.log(`  BROKE   cleanJson mangled a real key: ${kept}`); }
}
{
  const { findings } = auditOutput(REAL);
  if (findings.length === 0) { pass++; console.log("  quiet   the real output produces no findings"); }
  else { fail++; console.log(`  NOISY   the real output produces ${findings.length}: ${findings.slice(0, 3).join(" | ")}`); }
}
{
  /* The annotation check is narrow on purpose: a long MEMBER-facing note, with no dated
     provenance and no maintainer's instruction in it, is content, not a leak. */
  const dir = scratch();
  try {
    const p = path.join(dir, "modules", "links.json");
    const j = JSON.parse(fs.readFileSync(p, "utf8"));
    j.note = "This page gathers the forms and documents members ask for most often, in the order they are usually needed, with the office that owns each one named beside it so a question goes to the right place first time.";
    fs.writeFileSync(p, JSON.stringify(j));
    const { findings } = auditOutput(dir);
    const hit = findings.find((f) => f.includes("maintainer annotation"));
    if (!hit) { pass++; console.log("  kept    a long member-facing note is not an annotation"); }
    else { fail++; console.log(`  BROKE   a member-facing note was flagged: ${hit}`); }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

console.log("");
console.log(`cal_publish: ${pass} of ${pass + fail} — ${fail ? `${fail} BREAK(S) NOT CAUGHT` : "every deliberate break was caught, and nothing clean was flagged"}`);
