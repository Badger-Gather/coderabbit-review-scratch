#!/usr/bin/env node
/* check-token-discipline.mjs — kit gate (REPORTS, NEVER BLOCKS; exit 0 always).
   Scans CSS files for values that bypass the token system, per the contract
   in tokens/tokens.md. Checks are DECLARATION-based, not line-based: each
   declaration's property decides which rules apply to its values.
     - raw hex / rgb() / hsl() colours in a consuming declaration
     - references to primitive tokens (--palette-*) in a consuming declaration
     - px lengths off the 8px spacing scale in a consuming declaration, where:
         · Layer 1 token files (anything under a tokens/ directory, tokens.css
           itself, and theme files under themes/) are exempt from every value
           rule — Layer 1 is where raw values live by design, exactly as they
           were already exempt from the raw-colour rule;
         · custom-property DEFINITIONS (--x: …) are exempt — a token's own
           value may carry literals (Connect's rule; the kit already permits
           values inside tokens.css). Literals are flagged only in
           declarations that CONSUME tokens;
         · 1–3px is allowed only as a border/outline width (or an outline /
           underline offset) — hairlines are the only sub-scale lengths
           (tokens.md); border and outline widths are exempt by property, so
           the accepted 3px focus outline is not noise;
         · 44px is allowed only on target-size properties (width / height /
           min-width / min-height / inline / block sizes) — the --target-min
           house target; 24px is a multiple of 8, so it passes as on-scale;
         · non-spacing categories carry their own tokens and are not judged
           against the spacing scale: font-size / font (type floor below),
           line-height, box-shadow / text-shadow (the ledge), and filter /
           backdrop-filter (e.g. a blur() radius). A px inside a blur() or
           translate*() function is an effect radius / press sink, not
           spacing, and a 1px width/height is the visually-hidden clip size,
           not a target — both are exempt by name, not by blanket allowance;
         · the old line-string exemptions are gone: a line merely mentioning
           --palette / --text- / --leading no longer escapes any check.
     - type floor (report-only): a font-size literal (or the size in a font
       shorthand) below 14px in a consuming declaration. Reader text is never
       below 14px; 13px (--text-100) is for labels, chips, captions and status
       words only, never sentence text (tokens.md, Type rules).
     - coloured accent bar (CHARACTER.md R5, report-only): a single-side
       border (top / right / bottom / left / inline / block side, shorthand
       or *-color) carrying a chromatic colour — an --accent-*, action,
       status or link token, a primitive, or a literal colour. Colour lives
       in full outlines, never in bars. Neutral structural colours
       (--color-border / -border-strong / -edge / -line / field-border,
       currentColor) are rules, not bars. The named message/letter-panel
       exception (Nicholas, 4 Dec 2026) is honoured by selector.
     - CDN font reference (CHARACTER.md R10, report-only): a font fetched
       from a known font-CDN host or an external font @import / url(). Type
       is self-hosted (tokens/fonts.css + tokens/fonts/). This is the one
       check that also runs on Layer 1 files, fonts.css included. The HTML
       half (a <link> to a font CDN in a page) lives in
       gates/check-anti-patterns.mjs, which scans pages.
   Usage: node check-token-discipline.mjs <file-or-dir> [...more]
   Every finding names the fix, per the house rule that errors carry their fix. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";

const targets = process.argv.slice(2);
if (!targets.length) { console.log("token-discipline: no targets given — nothing checked."); process.exit(0); }

function cssFiles(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) for (const e of readdirSync(p)) cssFiles(join(p, e), out);
  else if (p.endsWith(".css")) out.push(p);
  return out;
}
const files = targets.flatMap((t) => cssFiles(t));
const findings = [];

/* Layer 1: the tokens directory (tokens.css, base.css, fonts.css, layout.css),
   tokens.css wherever it is vendored, and theme files. */
const isLayer1 = (file) =>
  basename(file) === "tokens.css" || /(^|\/)tokens\//.test(file) || /(^|\/)themes\//.test(file);

const HAIRLINE_PROPS = (p) =>
  p === "border" || p === "border-width" || p === "outline" || p === "outline-width" ||
  p === "outline-offset" || p === "text-underline-offset" || p === "text-decoration-thickness" ||
  (/^border-(top|right|bottom|left|inline|block)(-(start|end))?(-width)?$/.test(p) && !p.includes("radius"));
const TARGET_PROPS = new Set(["width", "height", "min-width", "min-height", "inline-size", "block-size", "min-inline-size", "min-block-size"]);
const NON_SPACING_PROPS = new Set(["font-size", "font", "line-height", "box-shadow", "text-shadow", "filter", "backdrop-filter", "-webkit-backdrop-filter"]);
const SIDE_BORDER_PROPS = (p) =>
  /^border-(top|right|bottom|left|inline-start|inline-end|block-start|block-end)(-color)?$/.test(p);
const CHROMATIC = /var\(\s*--(accent-|color-action|color-error|color-success|color-warning|color-info|color-link|palette-)|#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/;
const FONT_CDN_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "use.typekit.net", "fonts.adobe.com", "cdn.fonts.net"];

/* Strip comments without moving anything: comment characters become spaces,
   newlines stay, so line numbers still match the source file. */
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));

for (const file of files) {
  const raw = readFileSync(file, "utf8");
  const text = stripComments(raw);
  const layer1 = isLayer1(file);
  const lineAt = (idx) => text.slice(0, idx).split("\n").length;

  /* R10 — CDN font references (file level; runs on every file, Layer 1 too). */
  text.split("\n").forEach((line, i) => {
    const host = FONT_CDN_HOSTS.find((h) => line.includes(h));
    const externalFont = /@import[^;]*url\(\s*["']?https?:\/\//.test(line) || /url\(\s*["']?https?:\/\/[^)]*font/i.test(line);
    if (host || externalFont)
      findings.push(`${file}:${i + 1} CDN font reference — type is self-hosted (CHARACTER.md R10): vendor the woff2 in tokens/fonts/ and declare it in tokens/fonts.css; no font is fetched from a CDN.`);
  });
  if (layer1) continue; // Layer 1 is where raw values live by design.

  /* Declaration scan: property : value ; (or value closed by }). */
  for (const m of text.matchAll(/([a-zA-Z-][a-zA-Z0-9-]*)\s*:\s*([^;{}]+)(?:;|(?=\}))/g)) {
    const prop = m[1].toLowerCase();
    const value = m[2].trim();
    const at = `${file}:${lineAt(m.index)}`;
    if (prop.startsWith("--")) continue; // a token's own definition may carry literals.

    if (/#[0-9a-fA-F]{3,8}\b/.test(value) || /\b(rgb|rgba|hsl|hsla)\(/.test(value))
      findings.push(`${at} raw colour value in "${prop}" — use a semantic token (var(--color-…)) from tokens.css; if no token fits, that is a design discussion, not a new literal.`);
    if (/var\(\s*--palette-/.test(value))
      findings.push(`${at} component references a primitive (--palette-*); components consume the semantic layer only — swap to the matching --color-*/--accent-* token.`);

    /* R5 — coloured accent bar on a single-side border. */
    if (SIDE_BORDER_PROPS(prop) && CHROMATIC.test(value)) {
      const before = text.slice(0, m.index);
      const open = before.lastIndexOf("{");
      const head = before.slice(0, open);
      const selStart = Math.max(head.lastIndexOf("}"), head.lastIndexOf("{"), head.lastIndexOf(";")) + 1;
      const selector = head.slice(selStart).trim();
      if (!/letter|message/i.test(selector))
        findings.push(`${at} coloured accent bar ("${prop}" in a programme/status colour) — colour lives in the element's full outline and text, never in a one-side bar (CHARACTER.md R5); carry it as border-color on the full border instead. (The message/letter panel's left rule is the one named exception.)`);
    }

    /* Type floor — font-size literals below 14px in consuming declarations. */
    if (prop === "font-size" || prop === "font") {
      const sm = value.match(/(-?\d+(?:\.\d+)?)px/);
      if (sm) {
        const v = parseFloat(sm[1]);
        if (v > 0 && v < 14)
          findings.push(`${at} ${v}px ${prop === "font" ? "font shorthand size" : "font-size"} is below the 14px reader-text floor — reader text is never below 14px; 13px (var(--text-100)) is for labels, chips, captions and status words only, never sentence text. Use var(--text-200) or above for anything a reader reads.`);
      }
    }

    /* 8px spacing scale. */
    if (NON_SPACING_PROPS.has(prop)) continue;
    const fnSpans = [...value.matchAll(/(?:blur|translate|translateX|translateY|translate3d)\([^)]*\)/g)].map((b) => [b.index, b.index + b[0].length]);
    for (const pm of value.matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
      if (fnSpans.some(([a, b]) => pm.index >= a && pm.index < b)) continue; // a blur radius or a press-sink translate, not spacing
      const v = parseFloat(pm[1]);
      const a = Math.abs(v);
      if (a === 0 || a % 8 === 0) continue; // on scale (24px included)
      if (a >= 1 && a <= 3 && HAIRLINE_PROPS(prop)) continue; // hairlines: 1–3px border/outline widths only
      if (a === 1 && TARGET_PROPS.has(prop)) continue; // the 1px visually-hidden clip size, not a target
      if (a === 44 && TARGET_PROPS.has(prop)) continue; // --target-min, on target-size properties only
      findings.push(`${at} ${v}px in "${prop}" is off the 8px spacing scale — use the nearest --space-* token (tokens.css, Layer 1); 1–3px is allowed only as a border/outline width, and 44px only as a target size.`);
    }
  }
}
console.log(`token-discipline: checked ${files.length} CSS file(s).`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
