#!/usr/bin/env node
/* The split action-row scan (the owner's ruling of 3 December 2026: action buttons that
 * belong to one row sit on ONE line — "I should not have to keep asking, stop doing this").
 *
 * What it catches, from the source: two button rows (.btn-row) standing as consecutive
 * siblings in one container — with nothing between them but the rows' own aria-live status
 * regions, which render nothing until a save speaks — where every control in both rows is a
 * button. Those buttons are one action row written as two, so they render on two lines:
 * the Save / Start a New Cycle shape in the leadership editor, the Save Roles / Switch Off /
 * Set-Password Link shape on the record page. A row that carries a field, a select or any
 * other control is a working row, not an action row, and is left alone; so is a row whose
 * neighbour is real content.
 *
 * Report only, like items 11 and 12 of ops/check.mjs and the spacing scan: findings are
 * printed as warnings and never fail the check (owner ruling, 28 November 2026 — checks
 * report, they never block). What this layer cannot see — rows assembled by appendChild,
 * rows whose buttons wrap onto two lines inside one row at the standard width — is what
 * layer 2, the rendered probe in the browser suite (test/button-rows-browser.test.mjs),
 * measures on the built page. Layer 2 also carries the alignment measurement (6 December
 * 2026): a buttons-only row in a form, pop-up or card whose last button ends well short of
 * the row's own right edge is reported there, over the administrator's crawl, a signed-out
 * pass over the public pages, and the seeded role screens — alignment is a property of
 * the rendered page, so it lives in the rendered half, not in this source scan.
 *
 * Named exceptions (a recorded decision, not a silence) live in EXCEPTIONS below: a pair of
 * stacked action rows a design genuinely keeps apart, each with its reason. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { maskSource } from "./source-mask.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");

/* Pairs of stacked action rows that are a design, not a fault. Matched on the file and the
 * two rows' first button labels, so an exception cannot silently cover a new pair. */
const EXCEPTIONS = [
  /* { file: "site/assets/js/portal/example.js", first: "…", second: "…", reason: "…" } */
];

/* ---------- the copy defaults, so a finding can name its buttons ---------- */

function copyDefaults(root) {
  const map = new Map();
  const dir = path.join(root, "site", "shared", "copy");
  if (!fs.existsSync(dir)) return map;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith(".mjs")) continue;
    const src = fs.readFileSync(path.join(dir, name), "utf8");
    for (const m of src.matchAll(/\bT\(\s*"([^"]+)",\s*"((?:[^"\\]|\\.)*)"/g)) {
      if (!map.has(m[1])) map.set(m[1], m[2].replace(/\\(.)/g, "$1"));
    }
  }
  return map;
}

/* ---------- the element tree, read from masked source ---------- */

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
  const args = [];
  let depth = 0, start = from;
  for (let i = from; i < to; i++) {
    const c = text[i];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) { args.push([start, i]); start = i + 1; }
  }
  args.push([start, to]);
  return args.filter(([a, b]) => text.slice(a, b).trim() !== "");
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

  const calls = [];
  for (const m of masked.matchAll(/(?<![\w$.])(h|section|page|folded|foldCard)\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(masked, open);
    calls.push({ callee: m[1], start: m.index, open, close, args: splitArgs(masked, open + 1, close) });
  }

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

  return { masked, strings, strVal, calls, nodeOf, resolve, lineOf, file };
}

function classifyArg(ctx, span, depth = 0) {
  const raw = ctx.masked.slice(span[0], span[1]);
  const text = raw.trim();
  if (!text) return [];
  const base = span[0] + (raw.length - raw.trimStart().length);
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
 * transparent, so their children take their place in the sequence. */
function flatten(ctx, call, depth = 0) {
  const argSpans = call.callee === "h" ? call.args.slice(2) : call.args;
  const items = [];
  for (const span of argSpans) {
    for (const item of classifyArg(ctx, span, 0)) {
      if (item.el && item.el.call && item.el.tag === "div" && item.el.classes.size === 0 && !item.el.ariaLive && !item.el.hasStyle && depth < 6) {
        items.push(...flatten(ctx, item.el.call, depth + 1));
      } else items.push(item);
    }
  }
  return items;
}

/* ---------- the scan ---------- */

/* A button's name: the first words among its children — a t() key read through the copy
 * defaults, or a literal label. Null when the words cannot be read from the source. */
function buttonLabel(ctx, node, defaults) {
  if (!node.call) return null;
  const spans = node.call.callee === "h" ? node.call.args.slice(2) : node.call.args;
  for (const [a, b] of spans) {
    const text = ctx.masked.slice(a, b);
    const m = text.match(/\u0001(\d+)\u0002/);
    if (!m) continue;
    const value = ctx.strings[Number(m[1])];
    if (value == null) continue;
    return defaults.get(value) || value;
  }
  return null;
}

/* The row's buttons, when the row holds buttons and nothing else: an array of labels.
 * Null when the row carries anything else — a field, a select, a live region, a shape this
 * scan cannot read — because then it is a working row, not an action row. */
function rowButtons(ctx, node, defaults) {
  if (!node.call) return null;
  const items = flatten(ctx, node.call);
  if (!items.length) return null;
  const labels = [];
  for (const item of items) {
    if (!item.el) return null;
    const el = item.el;
    const isButton = el.tag === "button" || (el.tag === "a" && el.classes.has("btn"));
    if (!isButton) return null;
    labels.push(buttonLabel(ctx, el, defaults) || "(an unlabelled button)");
  }
  return labels;
}

export function buttonRowFindings(root = ROOT) {
  const defaults = copyDefaults(root);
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

  const seen = new Set();
  for (const file of files.sort()) {
    const ctx = parseFile(root, file);
    const rel = path.relative(root, file);
    for (const call of ctx.calls) {
      const items = flatten(ctx, call);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.el || !item.el.classes.has("btn-row")) continue;
        const first = rowButtons(ctx, item.el, defaults);
        if (!first) continue;
        // The rows' own status regions render nothing until a save speaks; step over them.
        let j = i + 1;
        while (j < items.length && items[j].el && items[j].el.ariaLive) j++;
        if (j >= items.length) continue;
        const next = items[j];
        if (!next.el || !next.el.classes.has("btn-row")) continue;
        const second = rowButtons(ctx, next.el, defaults);
        if (!second) continue;
        const key = `${rel}:${item.el.line}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const excepted = EXCEPTIONS.some((x) => rel === x.file && first[0] === x.first && second[0] === x.second);
        if (excepted) continue;
        findings.push(`${rel}:${item.el.line} — two action rows are stacked: "${first.join(", ")}" and "${second.join(", ")}" belong on one line`);
      }
    }
  }
  return findings;
}

if (process.argv[1] && url.pathToFileURL(process.argv[1]).href === import.meta.url) {
  const found = buttonRowFindings();
  for (const f of found) console.log(`warn  [button-rows] ${f}`);
  console.log(`button-rows: action rows scanned, ${found.length} finding(s)`);
}
