#!/usr/bin/env node
/* check-button-rows.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node gates/check-button-rows.mjs <site-dir> [--static]
   Nicholas, 3 December 2026 ("I should not have to keep asking, stop
   doing this"): action buttons that belong to one row sit on ONE line.
   Nicholas's standing button rule: a button always sits fully inside
   its container and the screen, at desktop AND mobile widths.
   The rule is stated in components/buttons-links/ (the .k-actions row);
   this is the rendered check generalised from SPILL's own suite.

   Rendered pass (Playwright), two widths:
   - 1280px (desktop): WRAPPING — any element whose direct children
     include two or more buttons (or button-styled links) that do not
     share one line has wrapped its row onto two lines.
   - 390px (phone): OVERFLOW only — every button / button-styled link
     on the page is measured individually, and a button whose box
     extends beyond its parent container or beyond the viewport is
     reported. A row that merely WRAPS at phone width is composition,
     not a finding, and is never reported by this pass.

   Known limits of the rendered pass (recorded here, per the gate
   header convention — do not read a clean report as stronger than
   this): the WRAPPING test still groups buttons by their direct
   parent only, because grouping buttons across nested wrapper
   elements cannot be done cleanly — a wrapper per button is a
   legitimate composition, so there is no unambiguous "row" to judge.
   The 390px OVERFLOW test is NOT subject to that limit: overflow is a
   property of one button's box, so it is measured per button over
   every button on the page, not just direct-children groups.
   Buttons inside a horizontally scrollable ancestor are not reported
   for overflow (they are reachable by scrolling that container).

   Static fallback (never a bare skip): if Playwright is not installed
   under tests/, or the browser fails to launch, or --static is given,
   the gate runs a static source scan modelled on Public's
   ops/check-button-rows.mjs instead of examining nothing. The scan
   reads each page's HTML source and reports, from the source alone:
   (a) SPLIT ROWS — two consecutive sibling elements that are each an
       action row holding buttons and nothing else, with nothing
       between them but whitespace or an aria-live region: one action
       row written as two, so its buttons render on two lines;
   (b) NO-WRAP / FIXED-WIDTH ROWS — an action row (or a button) whose
       inline style, or a rule in the page's own <style> blocks for a
       class it carries, sets flex-wrap: nowrap / white-space: nowrap,
       or a width / min-width wider than the 390px phone viewport:
       a row that cannot wrap and cannot fit a phone screen.
   The fallback cannot measure rendered geometry, so it cannot see a
   row that wraps or overflows only because of external stylesheets
   or real content widths; its output is labelled FALLBACK so a
   fallback report is never read as a rendered one. There is no
   outcome in which this gate examines nothing: a SKIPPED line with
   no fallback no longer exists. */
import { readdirSync, existsSync, readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const kitRoot = join(here, "..");
const args = process.argv.slice(2);
const forceStatic = args.includes("--static");
const dir = args.find((a) => !a.startsWith("--")) || ".";
const pages = existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".html")).sort() : [];

/* ================= static source scan (the fallback) =================
   A small HTML tree reader — enough to see elements, classes, inline
   styles and sibling order. It is not a browser and claims no more. */

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

function parseAttrs(text) {
  const attrs = {};
  for (const m of text.matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return attrs;
}

function parsePage(source) {
  const root = { tag: "#root", attrs: {}, classes: [], children: [] };
  const stack = [root];
  const styleBlocks = [];
  const tokenRe = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>([\s\S]*?)<\/\1\s*>|<\/?([a-zA-Z][\w-]*)\b([^>]*)>|([^<]+)/gi;
  let m;
  while ((m = tokenRe.exec(source))) {
    if (m[1]) { // script/style: content is not markup; keep style text for the class-rule scan
      if (m[1].toLowerCase() === "style") styleBlocks.push(m[2] || "");
      continue;
    }
    if (m[3] !== undefined) { // a tag (groups: 1-2 script/style, 3 tag, 4 attrs, 5 text)
      const tag = m[3].toLowerCase();
      const raw = m[0];
      const attrs = parseAttrs(m[4] || "");
      if (raw.startsWith("</")) {
        for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; }
        continue;
      }
      const node = { tag, attrs, classes: (attrs.class || "").split(/\s+/).filter(Boolean), children: [] };
      stack[stack.length - 1].children.push({ el: node });
      if (!VOID.has(tag) && !raw.endsWith("/>")) stack.push(node);
      continue;
    }
    if (m[5] !== undefined && m[5].trim()) stack[stack.length - 1].children.push({ text: m[5] });
  }
  return { root, styleBlocks };
}

const isButtonNode = (n) =>
  n.tag === "button" ||
  (n.tag === "a" && n.classes.includes("k-btn")) ||
  (n.tag === "input" && /^(button|submit|reset)$/i.test(n.attrs.type || ""));
const elementKids = (n) => n.children.filter((c) => c.el).map((c) => c.el);
const hasDirectText = (n) => n.children.some((c) => c.text);
/* An action row in source: buttons and nothing else, or a .k-actions /
   *-actions container. Mirrors Public's "row holds buttons and nothing
   else — anything else is a working row, not an action row". */
const isButtonOnlyRow = (n) => {
  const kids = elementKids(n);
  return kids.length >= 1 && !hasDirectText(n) && kids.every(isButtonNode);
};
const isActionRow = (n) =>
  isButtonOnlyRow(n) || n.classes.includes("k-actions") || n.classes.some((c) => c.endsWith("__actions"));
const buttonLabel = (n) => {
  const text = [];
  const walk = (x) => x.children.forEach((c) => { if (c.text) text.push(c.text); else walk(c.el); });
  walk(n);
  return text.join(" ").replace(/\s+/g, " ").trim().slice(0, 40) || "(unlabelled button)";
};

function classRules(styleBlocks) {
  const rules = new Map();
  for (const css of styleBlocks) {
    for (const m of css.matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)) {
      rules.set(m[1], (rules.get(m[1]) || "") + ";" + m[2]);
    }
  }
  return rules;
}
const declsFor = (n, rules) =>
  [n.attrs.style || "", ...n.classes.map((c) => rules.get(c) || "")].join(";");
const widePx = (decls) => {
  for (const m of decls.matchAll(/(?:^|;)\s*(?:min-)?width\s*:\s*(\d+(?:\.\d+)?)px/gi)) {
    if (Number(m[1]) > 390) return Number(m[1]);
  }
  return null;
};
const noWrap = (decls) => /flex-wrap\s*:\s*nowrap/i.test(decls) || /white-space\s*:\s*nowrap/i.test(decls);

function staticScan() {
  const findings = [];
  let rows = 0;
  for (const f of pages) {
    const { root, styleBlocks } = parsePage(readFileSync(join(dir, f), "utf8"));
    const rules = classRules(styleBlocks);
    const visit = (n) => {
      /* (a) split rows: consecutive sibling action rows */
      const seq = n.children;
      for (let i = 0; i < seq.length; i++) {
        if (!seq[i].el || !isActionRow(seq[i].el)) continue;
        let j = i + 1;
        while (j < seq.length && seq[j].el && seq[j].el.attrs["aria-live"] !== undefined) j++;
        if (j < seq.length && seq[j].el && isActionRow(seq[j].el) && isButtonOnlyRow(seq[i].el) && isButtonOnlyRow(seq[j].el)) {
          const a = elementKids(seq[i].el).map(buttonLabel).join(" / ");
          const b = elementKids(seq[j].el).map(buttonLabel).join(" / ");
          findings.push(`${f}: static fallback: split action row — "${a}" and "${b}" are in two consecutive sibling rows, so they render on two lines. Buttons that belong to one row sit in one row (buttons-links, .k-actions).`);
        }
      }
      /* (b) no-wrap / fixed-width rows and buttons */
      if (isActionRow(n)) {
        rows++;
        const kids = elementKids(n).filter(isButtonNode);
        const decls = declsFor(n, rules);
        if (kids.length >= 2 && noWrap(decls)) {
          findings.push(`${f}: static fallback: action row <${n.tag} class="${n.classes.join(" ")}"> (${kids.map(buttonLabel).join(" / ")}) is set to not wrap — at phone width its buttons can only overflow their container or the screen.`);
        }
        const w = widePx(decls);
        if (w) findings.push(`${f}: static fallback: action row <${n.tag} class="${n.classes.join(" ")}"> is ${w}px wide — wider than the 390px phone viewport, so its buttons cannot sit inside the screen at phone width.`);
      }
      if (isButtonNode(n)) {
        const w = widePx(declsFor(n, rules));
        if (w) findings.push(`${f}: static fallback: button "${buttonLabel(n)}" is ${w}px wide — wider than the 390px phone viewport.`);
      }
      elementKids(n).forEach(visit);
    };
    visit(root);
  }
  return { findings, rows };
}

function runFallback(reason) {
  console.log(`button-rows: FALLBACK (static source scan) — ${reason} The static scan runs instead, so this check never examines nothing.`);
  const { findings, rows } = staticScan();
  console.log(`button-rows: static fallback scanned ${pages.length} page(s) in ${dir}; ${rows} action row(s) seen in source. It reports split rows and no-wrap/fixed-width rows from source only; it cannot measure rendered wrapping or overflow.`);
  if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
  else console.log("No findings.");
  process.exit(0);
}

/* ================= rendered pass ================= */

let chromium = null;
if (!forceStatic) {
  try {
    const require = createRequire(join(kitRoot, "tests", "package.json"));
    ({ chromium } = require("playwright"));
  } catch { /* fallback below */ }
}
if (forceStatic) runFallback("--static was given, so the rendered pass was not attempted.");
if (!chromium) runFallback("Playwright is not installed under tests/ in this kit copy, so no page could be rendered.");

const findings = [];
let browser = null;
try {
  browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    for (const f of pages) {
      await page.goto(pathToFileURL(resolve(join(dir, f))).href, { waitUntil: "load" });
      if (width === 1280) {
        const wrapped = await page.evaluate(() => {
          const out = [];
          const isButton = (el) => el.tagName === "BUTTON" || (el.tagName === "A" && /(^|\s)k-btn(\s|$)/.test(el.className || ""));
          document.querySelectorAll("body *").forEach((el) => {
            const kids = [...el.children].filter(isButton);
            if (kids.length < 2) return;
            const tops = kids.map((k) => Math.round(k.getBoundingClientRect().top));
            /* tolerance 8px: a wrapped row differs by a full button height
               (~44px); small spans are alignment and ledge noise */
            if (Math.max(...tops) - Math.min(...tops) > 8) {
              const label = (el.getAttribute("class") || el.tagName).toString().slice(0, 60);
              out.push(`${kids.length} buttons in <${el.tagName.toLowerCase()} class="${label}"> span ${Math.max(...tops) - Math.min(...tops)}px of height`);
            }
          });
          return out;
        });
        wrapped.forEach((w) => findings.push(`${f}: action row wraps at 1280px — ${w}. Buttons that belong to one row sit on one line (buttons-links, .k-actions).`));
      } else {
        /* 390px: OVERFLOW only, per button. Wrapping at this width is
           composition and is deliberately not measured here. */
        const overflow = await page.evaluate(() => {
          const out = [];
          const isButton = (el) => el.tagName === "BUTTON" || (el.tagName === "A" && /(^|\s)k-btn(\s|$)/.test(el.className || ""));
          const visible = (el) => {
            for (let n = el; n && n !== document.body; n = n.parentElement) {
              const s = getComputedStyle(n);
              if (s.display === "none" || s.visibility === "hidden") return false;
            }
            return true;
          };
          const inScroller = (el) => {
            for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
              const s = getComputedStyle(n);
              if ((s.overflowX === "auto" || s.overflowX === "scroll") && n.scrollWidth > n.clientWidth) return true;
            }
            return false;
          };
          document.querySelectorAll("button, a.k-btn").forEach((el) => {
            if (!isButton(el) || !visible(el) || inScroller(el)) return;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const label = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40) || el.getAttribute("class") || el.tagName;
            const over = [];
            if (r.right > innerWidth + 1) over.push(`extends ${Math.round(r.right - innerWidth)}px beyond the ${innerWidth}px-wide screen`);
            if (r.left < -1) over.push(`extends ${Math.round(-r.left)}px beyond the left edge of the screen`);
            const p = el.parentElement;
            if (p) {
              const pr = p.getBoundingClientRect();
              if (pr.width) {
                if (r.right > pr.right + 1) over.push(`extends ${Math.round(r.right - pr.right)}px beyond its container <${p.tagName.toLowerCase()} class="${(p.getAttribute("class") || "").toString().slice(0, 40)}">`);
                if (r.left < pr.left - 1) over.push(`extends ${Math.round(pr.left - r.left)}px beyond the left edge of its container <${p.tagName.toLowerCase()}>`);
              }
            }
            if (over.length) out.push(`button "${label}" ${over.join(" and ")}`);
          });
          return out;
        });
        overflow.forEach((w) => findings.push(`${f}: button overflow at 390px — ${w}. A button sits fully inside its container and the screen at phone width as at desktop width.`));
      }
    }
    await page.close();
  }
} catch (e) {
  if (browser) { try { await browser.close(); } catch { /* already closed */ } browser = null; }
  runFallback(`the headless browser failed to run (${e.message.split("\n")[0]}), so no page could be rendered.`);
} finally {
  if (browser) await browser.close();
}
console.log(`button-rows: rendered ${pages.length} page(s) in ${dir} at 1280px (wrapping) and at 390px (overflow only; wrapping at phone width is composition, not a finding).`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((f) => console.log("  - " + f)); }
else console.log("No findings.");
process.exit(0);
