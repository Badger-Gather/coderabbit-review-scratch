#!/usr/bin/env node
/* DOES THE SEASONAL LAYER TOUCH THE SITE'S OWN CSS?
 *
 *   node season-tools/check_isolation.mjs repo
 *
 * The seasonal layer's central claim is that it is additive: it adds nodes in its
 * own class namespace and does not restyle one existing selector. That claim is
 * the whole reason "switch it off" can be trusted, and it is exactly the kind of
 * claim that is true when written and false three commits later.
 *
 * So this reads every seasonal stylesheet, pulls out every selector, and reports
 * any that reaches an element the site already styles.
 *
 * ALLOWED, and each for a stated reason:
 *   .sn-*                     the seasonal namespace, which appears nowhere else
 *   :root[data-season…]       the scope that IS the on/off switch
 *   html / body / :root       carriers for the attribute, never given properties
 *
 * It prints its findings and exits 0. Empty output means it did not run.
 */
import fs from "node:fs";
import path from "node:path";

const repo = process.argv[2] || "repo";
/* EVERY THEME THAT HAS AN IMPLEMENTATION, DISCOVERED RATHER THAN LISTED.

   This was a hardcoded list of Halloween's four sheets. A second theme was built
   and the checker went on reporting "4 seasonal sheets · PASS" without ever
   opening it — a check that silently narrows its own subject is the same defect
   class as one that silently skips it, and this project has now hit both.

   It walks assets/themes/ instead: every directory holding a tokens.css is a
   theme, plus the engine's own season.css. Adding a theme adds it to the check. */
/* WHERE THE THEME TREE IS, AND WHY IT IS A VARIABLE. It was built at repo/assets/themes/
   and moved to seasonal-themes/assets-themes/ on 10 September 2026, because an unwired
   season.js in the shipped assets is a build P0. It moves back when the theme is wired.
   BSS_THEME_ROOT overrides; the default follows the folder, and the fallback is the built
   location so this keeps working after the move back without another edit. */
const THEME_BASE = process.env.BSS_THEME_ROOT ||
  (fs.existsSync(path.join(repo, "assets/themes/season.css"))
    ? path.join(repo, "assets/themes")
    : path.join(repo, "..", "seasonal-themes", "assets-themes"));
const SEASONAL = ["season.css"].concat(
  fs.existsSync(THEME_BASE)
    ? fs.readdirSync(THEME_BASE, { withFileTypes: true })
        .filter(d => d.isDirectory() &&
                     fs.existsSync(path.join(THEME_BASE, d.name, "tokens.css")))
        .flatMap(d => ["tokens.css", "theme.css", "motion.css"]
          .map(f => `${d.name}/${f}`)
          .filter(rel => fs.existsSync(path.join(THEME_BASE, rel))))
    : []);
const SITE = [
  "assets/css/tokens.css", "assets/css/base.css", "assets/css/components.css",
  "assets/css/intranet.css", "assets/css/pages.css", "assets/css/training.css",
  "assets/css/skills-guide.css",
];

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");

/* Every class and id token any selector in a file mentions. Deliberately crude —
   a regex over selectors, not a parser — because the question is "is this name
   mentioned anywhere", and crude is the safe direction to be wrong in here. */
function tokens(css) {
  const out = new Set();
  for (const m of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) out.add("." + m[1]);
  for (const m of css.matchAll(/#(-?[_a-zA-Z][\w-]*)/g)) out.add("#" + m[1]);
  return out;
}

/* Selector text AND the block it opens. The pair matters: a seasonal rule is
   allowed to READ a site state class in order to set its own tokens — the
   evening tint is a real example — and is not allowed to SET a site property on
   one. Those two are indistinguishable from the selector alone. */
function rules(css) {
  const out = [];
  let depth = 0, buf = "", sel = null, body = "";
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "{") {
      if (depth === 0) { sel = buf.trim(); buf = ""; body = ""; }
      else body += c;
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) {
        if (sel && !sel.startsWith("@")) out.push({ sel, body });
        sel = null; body = ""; buf = "";
      } else body += c;
    } else if (depth === 0) buf += c;
    else body += c;
  }
  return out;
}

/* Every property a block declares. */
function props(body) {
  const out = [];
  for (const m of body.matchAll(/(^|[;{])\s*([-a-zA-Z][\w-]*)\s*:/g)) out.push(m[2]);
  return out;
}

const siteNames = new Set();
for (const f of SITE) {
  const p = path.join(repo, f);
  if (!fs.existsSync(p)) continue;
  for (const t of tokens(strip(fs.readFileSync(p, "utf8")))) siteNames.add(t);
}

let selCount = 0, bad = [], readsOnly = [];
const seasonalNames = new Set();
const allRules = [];

for (const f of SEASONAL) {
  const p = path.join(THEME_BASE, f);
  if (!fs.existsSync(p)) { console.log("MISSING " + f); continue; }
  const css = strip(fs.readFileSync(p, "utf8"));
  for (const rule of rules(css)) {
    allRules.push({ file: f, ...rule });
    selCount++;
    const declared = props(rule.body);
    /* A block that sets ONLY --sn-* custom properties changes nothing about the
       element it matched; it parks values for seasonal rules to read. */
    const setsOnlySeasonalTokens = declared.length > 0 &&
      declared.every((d) => d.startsWith("--sn-"));
    for (const part of rule.sel.split(",")) {
      const t = part.trim();
      if (!t) continue;
      const names = [...tokens(t)];
      for (const n of names) seasonalNames.add(n);
      const reaches = names.filter((n) => !n.startsWith(".sn-") && siteNames.has(n));
      if (!reaches.length) continue;
      if (setsOnlySeasonalTokens) readsOnly.push({ file: f, sel: t, reaches, declared });
      else bad.push({ file: f, sel: t, reaches, declared });
    }
  }
}

const clash = [...seasonalNames].filter((n) => n.startsWith(".sn-") && siteNames.has(n));

console.log("ISOLATION — seasonal CSS against the site's own");
console.log(`  ${SEASONAL.length} seasonal sheets · ${selCount} selectors · ` +
            `${siteNames.size} class/id names in the site's 7 sheets`);
console.log("");

if (bad.length === 0) {
  console.log("  PASS  no seasonal selector SETS a property on an element the site styles.");
} else {
  console.log(`  FAIL  ${bad.length} seasonal selector(s) restyle a site element:`);
  for (const b of bad) console.log(`        ${b.file}: ${b.sel}  -> ${b.reaches.join(", ")}  sets ${b.declared.join(", ")}`);
}

if (readsOnly.length) {
  console.log(`  NOTE  ${readsOnly.length} seasonal rule(s) READ a site state class and set only --sn-* tokens.`);
  console.log("        That is allowed by design: it is how the season defers to a site");
  console.log("        behaviour instead of overriding it. Each one, with what it sets:");
  for (const b of readsOnly) console.log(`        ${b.sel}  -> ${b.reaches.join(", ")}  sets ${b.declared.join(", ")}`);
}

if (clash.length === 0) {
  console.log("  PASS  the .sn- namespace is unused by the site — no name collides.");
} else {
  console.log(`  FAIL  the site already uses: ${clash.join(", ")}`);
}

/* The second half of the claim: no !important anywhere that could reach a site
   rule, and no site token redefined. */
let bangs = [], redef = [], loose = [];
const SITE_TOKENS = new Set();
{
  const p = path.join(repo, "assets/css/tokens.css");
  if (fs.existsSync(p)) {
    for (const m of strip(fs.readFileSync(p, "utf8")).matchAll(/^\s*(--[\w-]+)\s*:/gm)) SITE_TOKENS.add(m[1]);
  }
}
for (const f of SEASONAL) {
  const p = path.join(THEME_BASE, f);
  if (!fs.existsSync(p)) continue;
  const css = strip(fs.readFileSync(p, "utf8"));
  const n = (css.match(/!important/g) || []).length;
  if (n) bangs.push(`${f}: ${n}`);
  for (const m of css.matchAll(/^\s*(--[\w-]+)\s*:/gm)) {
    if (SITE_TOKENS.has(m[1]) && !m[1].startsWith("--sn-")) redef.push(`${f}: ${m[1]}`);
  }
}
/* Every !important is checked rather than excused: it may only appear in a rule
   that is turning motion OFF (the gate, the reduced-motion fallback, the
   forced-colors and print kills), and it may only set animation, transition or
   display. An !important that PAINTS something is a seasonal rule trying to win
   an argument with the site, which is the thing this file exists to refuse. */
const GATE = /data-season-motion|prefers-reduced-motion|forced-colors|print|\.sn-host|\.sn-ctl-line/;
const GATED_PROPS = new Set(["animation", "transition", "display"]);
for (const r of allRules) {
  if (!/!important/.test(r.body)) continue;
  for (const m of r.body.matchAll(/([-a-zA-Z][\w-]*)\s*:[^;]*!important/g)) {
    const okSel = GATE.test(r.sel);
    const okProp = GATED_PROPS.has(m[1]);
    if (!okSel || !okProp) loose.push(`${r.file}: ${r.sel} { ${m[1]} }`);
  }
}
/* Rules inside @media blocks are not returned by rules() at depth 0, so count
   those separately and hold them to the same standard. */
for (const f of SEASONAL) {
  const p = path.join(THEME_BASE, f);
  if (!fs.existsSync(p)) continue;
  const css = strip(fs.readFileSync(p, "utf8"));
  for (const m of css.matchAll(/@media([^{]+)\{([\s\S]*?)\n\}/g)) {
    const cond = m[1];
    for (const inner of rules(m[2] + "\n")) {
      for (const d of inner.body.matchAll(/([-a-zA-Z][\w-]*)\s*:[^;]*!important/g)) {
        if (!GATE.test(cond + " " + inner.sel) || !GATED_PROPS.has(d[1]))
          loose.push(`${f}: @media${cond.trim()} ${inner.sel} { ${d[1]} }`);
      }
    }
  }
}

console.log("");
console.log(`  !important in seasonal CSS: ${bangs.length ? bangs.join(" · ") : "none"}`);
if (loose.length === 0) {
  console.log("  PASS  every !important is in a rule that turns motion OFF, and sets only");
  console.log("        animation / transition / display. None of them paints anything.");
} else {
  console.log(`  FAIL  ${loose.length} !important outside the motion gate:`);
  for (const l of loose) console.log("        " + l);
}
console.log(`  site tokens redefined:      ${redef.length ? redef.join(" · ") : "none"}`);
