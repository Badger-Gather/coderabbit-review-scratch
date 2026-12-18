#!/usr/bin/env node
/* The control-row spacing scan (the spacing audit of 3 December 2026, prevention layer 1).
 *
 * A button row (.btn-row) owns the gap below it in the stylesheet now, the way .segmented and
 * the tab strips own theirs. Before that fix the gap existed only when the next sibling was one
 * of the types the sibling rule in base.css names, so a row followed by a plain wrapper, a field,
 * a fieldset, a list or another row rendered at 0px against what followed it. This scan measures
 * that class statically, from the source: for every button row built in site/assets/js/portal/**,
 * what actually renders next to it, and whether any margin reaches the gap — the row's own
 * margin-bottom, a stacked-row rule, the following element's own top margin, or the sibling rule.
 * Plain wrapper divs (no class, no style) are transparent to vertical spacing — margins collapse
 * through them — so they are flattened out of a children list before the row's neighbour is read,
 * which is what catches the Write an Email shape, where the field hides inside a named wrapper.
 * A finding names the audit's sibling types — a plain div, a .field or fieldset, a ul/ol, a bare
 * label/strong, another control row; anything else is left to layer 2. A .stack container spaces
 * its own children (.stack > * + *), so rows that are direct children of one are not findings.
 *
 * It also reports the one CSS shape that can silently remove a gap: a rule zeroing a field's
 * bottom margin inside a button row (the .add-row .field shape) when the row itself carries no
 * compensating gap.
 *
 * Report only, like items 11 and 12 of ops/check.mjs: findings are printed as warnings and
 * never fail the check (owner ruling, 28 November 2026 — checks report, they never block).
 * What it cannot see — rows assembled by appendChild, siblings chosen at run time — is what
 * layer 2, the rendered gap probe in the browser suite (test/spacing-gaps-browser.test.mjs),
 * measures on the built page. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { maskSource } from "./source-mask.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

/* ---------- the spacing scale and the stylesheet facts ---------- */

/* The stylesheets the portal shell loads (site/portal/index.html) — the public pages' own
 * stylesheets carry their own spacing and are not part of this pattern. */
const PORTAL_CSS = ["base.css", "portal.css", "portal-coord.css", "portal-admin.css", "forms.css"];

function* cssRules(root) {
  const dir = path.join(root, "site", "assets", "css");
  if (!fs.existsSync(dir)) return;
  for (const name of PORTAL_CSS) {
    const file = path.join(dir, name);
    const src = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
    let i = 0;
    const walkBlock = function* (from, to) {
      let j = from;
      while (j < to) {
        const open = src.indexOf("{", j);
        if (open < 0 || open >= to) return;
        let depth = 1, k = open + 1;
        while (k < to && depth) { if (src[k] === "{") depth++; else if (src[k] === "}") depth--; k++; }
        const selector = src.slice(j, open).trim();
        if (selector.startsWith("@")) yield* walkBlock(open + 1, k - 1);
        else if (selector) yield { file, selector, body: src.slice(open + 1, k - 1), line: src.slice(0, j + (src.slice(j, open).length - src.slice(j, open).trimStart().length)).split("\n").length };
        j = k;
      }
    };
    yield* walkBlock(0, src.length);
  }
}

function declarations(body) {
  const out = {};
  for (const part of body.split(";")) {
    const at = part.indexOf(":");
    if (at > 0) out[part.slice(0, at).trim()] = part.slice(at + 1).trim();
  }
  return out;
}

function spacingFacts(root) {
  // The scale: --sp and the --sN steps, read from base.css so a theme-unit change is followed.
  let sp = 8;
  const steps = { 1: 0.5, 2: 1, 3: 1.5, 4: 2, 5: 3, 6: 4, 7: 6 };
  const base = path.join(root, "site", "assets", "css", "base.css");
  if (fs.existsSync(base)) {
    const src = fs.readFileSync(base, "utf8");
    const m = src.match(/--sp:\s*(\d+(?:\.\d+)?)px/);
    if (m) sp = parseFloat(m[1]);
    for (const s of src.matchAll(/--s(\d+):\s*calc\(var\(--sp\) \* ([\d.]+)\)/g)) steps[s[1]] = parseFloat(s[2]);
  }
  const px = (token) => {
    if (token == null) return null;
    const t = String(token).trim();
    if (t === "0") return 0;
    let m = t.match(/^(-?\d+(?:\.\d+)?)px$/); if (m) return parseFloat(m[1]);
    m = t.match(/^var\(--s(\d+)\)$/); if (m) return steps[m[1]] != null ? steps[m[1]] * sp : null;
    m = t.match(/^calc\(var\(--sp\) \* ([\d.]+)\)$/); if (m) return parseFloat(m[1]) * sp;
    if (t === "var(--sp)") return sp;
    m = t.match(/^(-?\d+(?:\.\d+)?)(?:rem|em)$/); if (m) return parseFloat(m[1]) * 16;
    return null; // a value this scan cannot resolve counts as "some margin" to its caller
  };
  const marginTopOf = (decl) => {
    if (decl["margin-top"] != null) return px(decl["margin-top"]);
    if (decl.margin != null) return px(decl.margin.split(/\s+/)[0]);
    return null;
  };
  const marginBottomOf = (decl) => {
    if (decl["margin-bottom"] != null) return px(decl["margin-bottom"]);
    if (decl.margin != null) { const p = decl.margin.split(/\s+/); return px(p.length >= 3 ? p[2] : p[0]); }
    return null;
  };

  const facts = {
    px, rowMarginBottom: 0, stackedMarginBottom: null, stackedMarginTop: null,
    reachedTags: new Set(), reachedClasses: new Set(), reachedAriaLive: false,
    ownMarginTop: [], // {tag|null, classes:[], value|null}
    zeroedFieldRules: [], // {file, line, ctx}
  };
  // Split a selector list at top-level commas only — commas inside :is(...) are not separators.
  const splitSelectors = (s) => {
    const out = [];
    let depth = 0, start = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "(") depth++;
      else if (s[i] === ")") depth--;
      else if (s[i] === "," && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
    }
    out.push(s.slice(start));
    return out.map((x) => x.trim()).filter(Boolean);
  };
  const parseCompound = (s) => {
    // One compound selector (no combinators, no attribute or functional selectors): tag, classes.
    if (/[\s>+~[\]]/.test(s) || s.includes(":is(") || s.includes(":has(") || s.includes("::")) return null;
    const tag = (s.match(/^[a-z][a-z0-9]*/i) || [null])[0];
    const classes = [...s.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    const rest = s.replace(/^[a-z][a-z0-9]*/i, "").replace(/\.[a-zA-Z0-9_-]+/g, "").replace(/:[a-z-]+(\([^)]*\))?/g, "");
    if (rest.trim()) return null;
    if (!tag && !classes.length) return null; // a bare pseudo-class names no element shape
    return { tag: tag ? tag.toLowerCase() : null, classes };
  };

  for (const rule of cssRules(root)) {
    const decl = declarations(rule.body);
    for (const sel of splitSelectors(rule.selector)) {
      if (sel === ".btn-row") {
        const v = marginBottomOf(decl);
        if (v != null) facts.rowMarginBottom = v;
      }
      if (sel === ".btn-row:has(+ .btn-row)") { const v = marginBottomOf(decl); if (v != null) facts.stackedMarginBottom = v; }
      if (sel === ".btn-row + .btn-row") { const v = marginTopOf(decl); if (v != null) facts.stackedMarginTop = v; }
      // Sibling rules: ".btn-row + X { margin-top }" — whatever X is, the gap reaches it.
      const sib = sel.match(/^\.btn-row \+ (.+)$/);
      if (sib && marginTopOf(decl) != null) {
        const rhs = sib[1];
        const isList = rhs.match(/^:is\((.+)\)$/);
        const parts = isList ? isList[1].split(",").map((x) => x.trim()) : [rhs.replace(/:(empty|not\(:empty\))$/, "")];
        for (const part of parts) {
          if (part === "[aria-live]") facts.reachedAriaLive = true;
          else if (part.startsWith(".")) facts.reachedClasses.add(part.slice(1).split(":")[0].split("[")[0]);
          else if (/^[a-z][a-z0-9]*$/.test(part)) facts.reachedTags.add(part);
        }
      }
      // Chained: ".btn-row + [aria-live]:empty + X" — X is reached through the empty live region.
      if (/^\.btn-row \+ \[aria-live\]/.test(sel) && marginTopOf(decl) != null) facts.reachedAriaLive = true;
      // Heading rule: ":is(..., .btn-row, ...) + :is(h2, h3) { margin-top }" — headings are reached.
      if (sel.includes(".btn-row") && /\+\s*:is\(h2/.test(sel) && marginTopOf(decl) != null) { facts.reachedTags.add("h2"); facts.reachedTags.add("h3"); }
      // Any element's own top margin, by simple compound selector.
      const compound = parseCompound(sel);
      if (compound) {
        const v = marginTopOf(decl);
        if (v !== null || decl["margin-top"] != null || decl.margin != null) facts.ownMarginTop.push({ ...compound, value: v });
      }
      // A field's bottom margin zeroed inside a context class: ".ctx .field { margin-bottom: 0 }".
      const zeroed = sel.match(/^\.([a-zA-Z0-9_-]+) \.field$/);
      if (zeroed && marginBottomOf(decl) === 0) facts.zeroedFieldRules.push({ file: rule.file, line: rule.line, ctx: zeroed[1] });
    }
  }
  return facts;
}

function ownMarginTop(facts, el) {
  let best = null;
  for (const rule of facts.ownMarginTop) {
    if (rule.tag && rule.tag !== el.tag) continue;
    if (!rule.classes.every((c) => el.classes.has(c))) continue;
    if (rule.value == null) return Infinity; // an unresolvable margin still is a margin
    best = Math.max(best ?? 0, rule.value);
  }
  return best;
}

/* ---------- the element tree, read from masked source ---------- */

const CONTAINER_CALLS = new Set(["section", "page", "folded", "foldCard", "fold"]);
const HELPER_SHAPES = {
  field: { tag: "div", classes: ["field"] },
  table: { tag: "div", classes: ["table-wrap"] },
  notice: { tag: "div", classes: ["alert"] },
  emptyNote: { tag: "div", classes: ["empty-state"] },
  section: { tag: "section", classes: ["card"] },
  foldCard: { tag: "details", classes: ["card"] },
  folded: { tag: "details", classes: ["card"] },
};

function splitArgs(text, from, to) {
  // Split the argument list between two offsets (exclusive) at top-level commas.
  const args = [];
  let depth = 0, start = from;
  for (let i = from; i < to; i++) {
    const c = text[i];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) { args.push([start, i]); start = i + 1; }
  }
  args.push([start, to]);
  return args.map(([a, b]) => [a, b]).filter(([a, b]) => text.slice(a, b).trim() !== "");
}

function matchParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") { depth--; if (!depth) return i; }
  }
  return text.length - 1;
}

function parseFile(root, file) {
  const src = fs.readFileSync(file, "utf8");
  const { masked, strings } = maskSource(src);
  const lineOf = (pos) => masked.slice(0, pos).split("\n").length;
  const strVal = (token) => {
    const m = token.trim().match(/^\u0001(\d+)\u0002$/);
    return m ? strings[Number(m[1])] : null;
  };

  // Every call to h( or to a container helper, with its argument spans.
  const calls = [];
  for (const m of masked.matchAll(/(?<![\w$.])(h|section|page|folded|foldCard)\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(masked, open);
    calls.push({ callee: m[1], start: m.index, open, close, args: splitArgs(masked, open + 1, close) });
  }
  const callAt = new Map(calls.map((c) => [c.start, c]));

  const nodeOf = (call) => {
    if (call.node) return call.node;
    let tag = null, classes = new Set(), ariaLive = false, hasStyle = false;
    if (call.callee === "h") {
      if (call.args.length) tag = strVal(masked.slice(call.args[0][0], call.args[0][1]));
      if (call.args.length > 1) {
        const props = masked.slice(call.args[1][0], call.args[1][1]);
        const cm = props.match(/class\s*:\s*\u0001(\d+)\u0002/);
        if (cm) for (const c of strings[Number(cm[1])].split(/\s+/)) if (c) classes.add(c);
        ariaLive = /["']?aria-live["']?\s*:/.test(props) || props.includes("aria-live");
        hasStyle = /\bstyle\s*:/.test(props);
      }
    } else {
      const shape = HELPER_SHAPES[call.callee];
      if (shape) { tag = shape.tag; classes = new Set(shape.classes); }
    }
    call.node = { tag, classes, ariaLive, hasStyle, line: lineOf(call.start), call, file };
    return call.node;
  };

  // Variable bindings: name -> [{pos, kind, node|shape|alias}] in source order.
  const bindings = new Map();
  for (const m of masked.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*/g)) {
    const pos = m.index + m[0].length;
    let depth = 0, end = pos;
    for (; end < masked.length; end++) {
      const c = masked[end];
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (depth === 0) break; depth--; }
      else if ((c === ";" || c === ",") && depth === 0) break;
    }
    const expr = masked.slice(pos, end).trim();
    const entry = { pos: m.index, kind: "unknown" };
    const callMatch = expr.match(/^([A-Za-z_$][\w$]*)\s*\(/);
    const innerCall = calls.find((c) => c.start === pos);
    if (innerCall) { entry.kind = "node"; entry.node = nodeOf(innerCall); }
    else if (/^[A-Za-z_$][\w$]*$/.test(expr)) { entry.kind = "alias"; entry.name = expr; }
    else if (callMatch && HELPER_SHAPES[callMatch[1]]) { entry.kind = "shape"; entry.shape = HELPER_SHAPES[callMatch[1]]; }
    if (!bindings.has(m[1])) bindings.set(m[1], []);
    bindings.get(m[1]).push(entry);
  }
  const resolve = (name, atPos, seen = new Set()) => {
    if (seen.has(name)) return null;
    seen.add(name);
    const list = (bindings.get(name) || []).filter((b) => b.pos < atPos);
    if (!list.length) return null;
    const b = list[list.length - 1];
    if (b.kind === "node") return { el: b.node };
    if (b.kind === "shape") return { el: { tag: b.shape.tag, classes: new Set(b.shape.classes), ariaLive: false, hasStyle: false, line: 0, file } };
    if (b.kind === "alias") return resolve(b.name, b.pos, seen);
    return null;
  };

  return { masked, strings, strVal, calls, callAt, nodeOf, resolve, lineOf, file };
}

/* Classify one child argument into sequence items:
 * {el} a determined element, {unknown:true} something is rendered but its shape is not
 * provable from source, or null for "renders nothing" (null, false, a bare string). */
function classifyArg(ctx, span, depth = 0) {
  const raw = ctx.masked.slice(span[0], span[1]);
  const text = raw.trim();
  if (!text) return [];
  const base = span[0] + (raw.length - raw.trimStart().length); // offset of the trimmed text
  const end = base + text.length;
  if (/^(null|false|undefined)$/.test(text)) return [];
  if (/^\u0001\d+\u0002$/.test(text)) return []; // a bare string renders as text, no box of its own
  if (text.startsWith("[") && text.endsWith("]")) {
    return splitArgs(ctx.masked, base + 1, end - 1).flatMap((s) => classifyArg(ctx, s, depth + 1));
  }
  const callMatch = text.match(/^([A-Za-z_$][\w$]*)\s*\(/);
  if (callMatch) {
    const call = ctx.calls.find((c) => c.start === base);
    if (call) return [{ el: ctx.nodeOf(call) }];
    if (HELPER_SHAPES[callMatch[1]]) { const s = HELPER_SHAPES[callMatch[1]]; return [{ el: { tag: s.tag, classes: new Set(s.classes), ariaLive: false, hasStyle: false, line: ctx.lineOf(base), file: ctx.file } }]; }
    return [{ unknown: true }];
  }
  if (/^[A-Za-z_$][\w$]*$/.test(text)) {
    const r = ctx.resolve(text, base);
    return r ? [r] : [{ unknown: true }];
  }
  // A ternary or a logical expression: every branch is a possible sibling.
  let d = 0, qAt = -1, ampAt = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("([{".includes(c)) d++;
    else if (")]}".includes(c)) d--;
    else if (d === 0 && c === "?" && text[i + 1] !== "." && text[i - 1] !== "?") { qAt = i; break; }
    else if (d === 0 && ((c === "&" && text[i + 1] === "&") || (c === "|" && text[i + 1] === "|")) && ampAt < 0) ampAt = i;
  }
  if (qAt >= 0) {
    d = 0;
    for (let i = qAt + 1; i < text.length; i++) {
      const c = text[i];
      if ("([{".includes(c)) d++;
      else if (")]}".includes(c)) d--;
      else if (d === 0 && c === ":") {
        return [
          ...classifyArg(ctx, [base + qAt + 1, base + i], depth + 1),
          ...classifyArg(ctx, [base + i + 1, end], depth + 1),
        ];
      }
    }
  }
  if (ampAt >= 0) return classifyArg(ctx, [base + ampAt + 2, end], depth + 1);
  return [{ unknown: true }];
}

/* Flatten a children list: plain wrapper divs (no class, no style, not a live region) are
 * transparent to vertical spacing, so their children take their place in the sequence.
 * Items reached through a wrapper are marked wrapped: a spacing container (.stack) spaces
 * its own children, but a row inside a wrapper inside the stack is spaced by nothing. */
function flatten(ctx, call, depth = 0, wrapped = false) {
  const argSpans = call.callee === "h" ? call.args.slice(2) : call.args;
  const items = [];
  for (const span of argSpans) {
    for (const item of classifyArg(ctx, span, 0)) {
      if (item.el && item.el.call && item.el.tag === "div" && item.el.classes.size === 0 && !item.el.ariaLive && !item.el.hasStyle && depth < 6) {
        items.push(...flatten(ctx, item.el.call, depth + 1, true));
      } else items.push({ ...item, wrapped });
    }
  }
  return items;
}

function describe(el) {
  if (!el) return "an element this scan cannot name";
  const cls = [...el.classes].join(" ");
  if (el.tag === "fieldset") return "a fieldset";
  if (cls) return `a ${el.tag || "element"} (.${[...el.classes].join(" .")})`;
  return `a plain ${el.tag || "element"}`;
}

const CONTROL_ROW_CLASSES = ["segmented", "tab-bar", "tabbar", "tabs-row", "list-bar", "filter-bar", "step-foot"];

export function spacingFindings(root = ROOT) {
  const facts = spacingFacts(root);
  const findings = [];
  const jsDir = path.join(root, "site", "assets", "js", "portal");
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".js")) files.push(p);
    }
  };
  if (fs.existsSync(jsDir)) walk(jsDir);

  const btnRowClassSets = [];
  const seen = new Set();
  for (const file of files.sort()) {
    const ctx = parseFile(root, file);
    for (const call of ctx.calls) {
      const node = ctx.nodeOf(call);
      if (node.classes.has("btn-row")) btnRowClassSets.push(node.classes);
      const containerStacks = node.classes.has("stack"); // .stack > * + * spaces the container's own children
      const items = flatten(ctx, call);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.el || !item.el.classes.has("btn-row")) continue;
        if (containerStacks && !item.wrapped) continue;
        const row = item.el;
        const next = items[i + 1];
        if (!next || next.unknown || !next.el) continue;
        const sib = next.el;
        const rel = path.relative(root, file);
        const key = `${rel}:${row.line}:${describe(sib)}`;
        const own = ownMarginTop(facts, sib);
        const isControlRow = sib.classes.has("btn-row") || CONTROL_ROW_CLASSES.some((c) => sib.classes.has(c));
        if (isControlRow) {
          let gap = facts.rowMarginBottom;
          if (sib.classes.has("btn-row")) {
            const below = facts.stackedMarginBottom ?? facts.rowMarginBottom;
            gap = facts.stackedMarginTop != null ? Math.max(below, facts.stackedMarginTop) : below;
          }
          if (own != null) gap = Math.max(gap, own);
          if (gap < 12 && !seen.has(key)) { seen.add(key); findings.push(`${rel}:${row.line} — two control rows sit ${gap}px apart, where the pattern is 12px`); }
          continue;
        }
        const reached = (sib.tag && facts.reachedTags.has(sib.tag))
          || [...sib.classes].some((c) => facts.reachedClasses.has(c))
          || (sib.ariaLive && facts.reachedAriaLive);
        if (reached) continue;
        if (own != null && own >= 12) continue;
        if (facts.rowMarginBottom >= 12) continue;
        // The audit's list: the sibling types the gap rules do not reach. Anything else —
        // a classed region, a text span, a control — is for the rendered probe to judge.
        const reportable = sib.tag === "fieldset" || sib.classes.has("field")
          || sib.tag === "ul" || sib.tag === "ol"
          || ((sib.tag === "label" || sib.tag === "strong") && sib.classes.size === 0)
          || (sib.tag === "div" && sib.classes.size === 0);
        if (!reportable) continue;
        if (!seen.has(key)) { seen.add(key); findings.push(`${rel}:${row.line} — a button row is followed by ${describe(sib)} and no margin reaches the gap (0px, where the pattern is 16px)`); }
      }
    }
  }

  // The CSS shape: a field's bottom margin zeroed inside a button row, with no compensating gap.
  const modifiers = new Set();
  for (const set of btnRowClassSets) for (const c of set) if (c !== "btn-row") modifiers.add(c);
  if (facts.rowMarginBottom < 12) {
    for (const z of facts.zeroedFieldRules) {
      if (modifiers.has(z.ctx)) findings.push(`${path.relative(root, z.file)}:${z.line} — .${z.ctx} .field zeroes a field's bottom margin inside a button row, and the row carries no compensating gap`);
    }
  }
  return findings;
}

if (process.argv[1] && url.pathToFileURL(process.argv[1]).href === import.meta.url) {
  const found = spacingFindings();
  for (const f of found) console.log(`warn  [spacing] ${f}`);
  console.log(`spacing: control-row gaps scanned, ${found.length} finding(s)`);
}
