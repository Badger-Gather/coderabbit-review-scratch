/* Every identifier the browser will read is declared somewhere it can see.
 *
 * WHY THIS EXISTS. 14 September 2026. The announcement form's submit handler ended with
 * `annHint.className = "muted"; annHint.textContent = ANN_HINT;` and NEITHER NAME WAS DECLARED
 * ANYWHERE — both went on 13 September, when the two helper sentences under the picture-link box
 * moved below the form and the slot that stayed became `#ann-img-err`, wired as `annErr`. The
 * line threw ReferenceError inside the `.then()` of a SUCCESSFUL post, so everything after it was
 * skipped: no "Posted." toast, the picture left sitting in the form, the list never repainted, a
 * banner or pop-up never shown until a reload. The announcement itself was stored, so
 * gates/roundtrip.mjs — which submits, reloads and reads storage — passed the whole time.
 *
 * WHAT IT GUARDS THAT NOTHING ELSE DID. `node --check` parses; it does not resolve names. Every
 * browser gate drives a screen, so it can only reach a line by performing the action that runs
 * it, and this line runs only after a successful post on one admin pane. A rename that leaves one
 * reader behind is invisible until a person hits it.
 *
 * WHAT IT REFUSES TO GUESS. It answers one question — is this name reachable from here — and
 * everything it cannot answer from the code is declared rather than assumed:
 *   · THE FILE LIST IS READ FROM repo/index.html, in load order, so adding a script to the page
 *     adds it here and a hand-maintained list cannot go stale.
 *   · THE SCRIPTS SHARE ONE GLOBAL SCOPE, so every file's top-level declarations are visible to
 *     every other file. That union is computed, not listed.
 *   · `window.NAME` is discovered the same way, from the code.
 *   · `typeof NAME` IS THE ONE SAFE WAY TO NAME SOMETHING THAT MAY NOT EXIST — it does not throw
 *     — and this file uses it deliberately: `notes()`, `admSection` and `admShell` in
 *     pages/events.js are preview-only hooks behind exactly that guard, with a comment saying so.
 *     A name guarded by `typeof` anywhere in its own file is therefore exempt IN THAT FILE.
 *   · KNOWN holds platform globals only.
 *
 * IT CALIBRATES ITSELF ON EVERY RUN, and that is not optional. A resolver whose walker never
 * reaches the interesting nodes reports a clean tree exactly like a clean tree does. So for each
 * file it finds the DEEPEST function body in the parse tree, splices a reference to a name nobody
 * declares just inside its closing brace, and requires itself to report that name. Depth is the
 * point: a canary at the top level would pass while every nested scope went unread.
 *
 * Run:  node ops/p23_undeclared.mjs        (also runs inside ops/check.mjs)
 * No server, no browser, no database.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import * as acorn from "acorn";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const INDEX = path.join(ROOT, "repo/index.html");

/* ---- what a name may resolve to besides a declaration in the code ----
   Platform only. Everything this site defines for itself is discovered below, from the source,
   so this list can never become the place a stale name hides. */
const KNOWN = new Set([
  "globalThis", "window", "self", "document", "navigator", "location", "history", "screen",
  "console", "localStorage", "sessionStorage", "indexedDB", "caches", "crypto", "performance",
  "origin", "visualViewport", "devicePixelRatio", "innerWidth", "innerHeight", "outerWidth",
  "outerHeight", "scrollX", "scrollY", "pageXOffset", "pageYOffset", "top", "parent", "frames",
  "setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame",
  "cancelAnimationFrame", "queueMicrotask", "requestIdleCallback", "cancelIdleCallback",
  "reportError", "structuredClone", "customElements",
  "fetch", "XMLHttpRequest", "Headers", "Request", "Response", "FormData", "URL",
  "URLSearchParams", "Blob", "File", "FileList", "FileReader", "AbortController", "AbortSignal",
  "EventSource", "WebSocket", "BroadcastChannel", "MessageChannel", "Worker", "WebAssembly",
  "ReadableStream", "WritableStream", "TransformStream", "CompressionStream", "DecompressionStream",
  "TextEncoder", "TextDecoder", "escape", "unescape",
  "Image", "Audio", "Option", "ImageData", "OffscreenCanvas", "Path2D",
  "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "PointerEvent", "TouchEvent",
  "DragEvent", "FocusEvent", "InputEvent", "SubmitEvent", "ClipboardEvent", "PopStateEvent",
  "HashChangeEvent", "MessageEvent", "ProgressEvent", "ErrorEvent", "StorageEvent", "EventTarget",
  "Node", "Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLFormElement",
  "HTMLDialogElement", "HTMLCanvasElement", "HTMLImageElement", "SVGElement", "Text", "Comment",
  "DocumentFragment", "DOMParser", "XMLSerializer", "NodeFilter", "Range", "Selection",
  "MutationObserver", "IntersectionObserver", "ResizeObserver", "PerformanceObserver",
  "getComputedStyle", "matchMedia", "scrollTo", "scrollBy", "alert", "confirm", "prompt",
  "open", "close", "print", "focus", "blur", "postMessage", "getSelection",
  "btoa", "atob", "encodeURIComponent", "decodeURIComponent", "encodeURI", "decodeURI",
  "Object", "Array", "String", "Number", "Boolean", "Symbol", "BigInt", "Function", "Math",
  "JSON", "Date", "RegExp", "Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError",
  "EvalError", "URIError", "AggregateError", "DOMException",
  "Map", "Set", "WeakMap", "WeakSet", "WeakRef", "FinalizationRegistry",
  "Promise", "Proxy", "Reflect", "Intl", "ArrayBuffer", "SharedArrayBuffer", "DataView",
  "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array",
  "Uint32Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array",
  "parseInt", "parseFloat", "isNaN", "isFinite", "NaN", "Infinity", "undefined", "eval",
  "arguments",
]);

/* ---------------------------------------------------------------- the scope analyser
   One pass. `var` and function declarations hoist to the nearest FUNCTION scope; `let`, `const`,
   `class` and a function declared inside a block belong to that BLOCK. A reference resolves by
   walking outwards. Nothing here is clever: the point is that it can be read and doubted. */
function analyse(src) {
  const ast = acorn.parse(src, {
    ecmaVersion: "latest",
    sourceType: /^\s*(import|export)\s/m.test(src) ? "module" : "script",
    locations: true,
    allowReturnOutsideFunction: true,
    allowHashBang: true,
  });

  const refs = [];                 /* { name, line, scope } — every reference that can throw */
  const typeofNames = new Set();   /* `typeof NAME` — the one form that cannot throw */

  const newScope = (parent, fn) => ({ parent, fn: !!fn, names: new Set() });
  const funcScope = (s) => { while (s && !s.fn && s.parent) s = s.parent; return s; };
  const declare = (scope, name) => { if (name) scope.names.add(name); };

  const patternNames = (node, out = []) => {
    if (!node) return out;
    switch (node.type) {
      case "Identifier": out.push(node.name); break;
      case "ObjectPattern": node.properties.forEach(p =>
        patternNames(p.type === "RestElement" ? p.argument : p.value, out)); break;
      case "ArrayPattern": node.elements.forEach(e => patternNames(e, out)); break;
      case "AssignmentPattern": patternNames(node.left, out); break;
      case "RestElement": patternNames(node.argument, out); break;
      default: break;
    }
    return out;
  };

  const each = (node, fn) => {
    for (const k of Object.keys(node)) {
      if (k === "type" || k === "loc" || k === "start" || k === "end") continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach(c => c && typeof c.type === "string" && fn(c));
      else if (v && typeof v.type === "string") fn(v);
    }
  };

  /* `var` and function declarations reach the top of the enclosing FUNCTION, wherever they sit */
  const hoist = (node, scope) => {
    if (!node || typeof node.type !== "string") return;
    switch (node.type) {
      case "VariableDeclaration":
        if (node.kind === "var") node.declarations.forEach(d =>
          patternNames(d.id).forEach(n => declare(funcScope(scope), n)));
        return;
      case "FunctionDeclaration": declare(scope, node.id && node.id.name); return;
      case "FunctionExpression": case "ArrowFunctionExpression":
      case "ClassDeclaration": case "ClassExpression": return;
      default: each(node, c => hoist(c, scope));
    }
  };

  /* `let`, `const`, `class` and a function declared directly in a block belong to that block */
  const declareBlockLevel = (node, scope) => {
    if (!node) return;
    if (node.type === "VariableDeclaration" && node.kind !== "var")
      node.declarations.forEach(d => patternNames(d.id).forEach(n => declare(scope, n)));
    if ((node.type === "ClassDeclaration" || node.type === "FunctionDeclaration") && node.id)
      declare(scope, node.id.name);
  };

  const walkPatternDefaults = (node, scope) => {
    if (!node) return;
    if (node.type === "AssignmentPattern") { walk(node.right, scope); walkPatternDefaults(node.left, scope); }
    else if (node.type === "ObjectPattern") node.properties.forEach(p => {
      if (p.type === "RestElement") return walkPatternDefaults(p.argument, scope);
      if (p.computed) walk(p.key, scope);
      walkPatternDefaults(p.value, scope);
    });
    else if (node.type === "ArrayPattern") node.elements.forEach(e => walkPatternDefaults(e, scope));
    else if (node.type === "RestElement") walkPatternDefaults(node.argument, scope);
  };

  function walk(node, scope) {
    if (!node || typeof node.type !== "string") return;
    switch (node.type) {
      case "Program":
        hoist(node, scope);
        node.body.forEach(c => declareBlockLevel(c, scope));
        node.body.forEach(c => walk(c, scope));
        return;

      case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunctionExpression": {
        const s = newScope(scope, true);
        if (node.type === "FunctionExpression" && node.id) declare(s, node.id.name);
        node.params.forEach(p => patternNames(p).forEach(n => declare(s, n)));
        node.params.forEach(p => walkPatternDefaults(p, s));
        if (node.body.type === "BlockStatement") {
          hoist(node.body, s);
          node.body.body.forEach(c => declareBlockLevel(c, s));
          node.body.body.forEach(c => walk(c, s));
        } else walk(node.body, s);
        return;
      }

      case "ClassDeclaration": case "ClassExpression": {
        if (node.id && node.type === "ClassDeclaration") declare(scope, node.id.name);
        const s = newScope(scope, false);
        if (node.id) declare(s, node.id.name);
        if (node.superClass) walk(node.superClass, s);
        walk(node.body, s);
        return;
      }

      case "BlockStatement": {
        const s = newScope(scope, false);
        node.body.forEach(c => declareBlockLevel(c, s));
        node.body.forEach(c => walk(c, s));
        return;
      }

      case "ForStatement": case "ForInStatement": case "ForOfStatement": {
        const s = newScope(scope, false);
        const init = node.init || node.left;
        if (init && init.type === "VariableDeclaration" && init.kind !== "var")
          init.declarations.forEach(d => patternNames(d.id).forEach(n => declare(s, n)));
        each(node, c => walk(c, s));
        return;
      }

      case "CatchClause": {
        const s = newScope(scope, false);
        if (node.param) patternNames(node.param).forEach(n => declare(s, n));
        walk(node.body, s);
        return;
      }

      case "VariableDeclaration":
        node.declarations.forEach(d => {
          if (node.kind !== "var") patternNames(d.id).forEach(n => declare(scope, n));
          if (d.init) walk(d.init, scope);
          walkPatternDefaults(d.id, scope);
        });
        return;

      /* `typeof NAME` IS THE ONE REFERENCE THAT CANNOT THROW, and this codebase uses it on
         purpose for preview-only hooks. Recorded, never reported. */
      case "UnaryExpression":
        if (node.operator === "typeof" && node.argument.type === "Identifier") {
          typeofNames.add(node.argument.name);
          return;
        }
        walk(node.argument, scope);
        return;

      case "MemberExpression":
        walk(node.object, scope);
        if (node.computed) walk(node.property, scope);
        return;                                   /* `.foo` is not an identifier reference */

      case "Property":
        if (node.computed) walk(node.key, scope);
        walk(node.value, scope);
        return;                                   /* `{ foo: 1 }` — foo is not a reference */

      case "PropertyDefinition": case "MethodDefinition":
        if (node.computed) walk(node.key, scope);
        if (node.value) walk(node.value, scope);
        return;

      case "LabeledStatement": walk(node.body, scope); return;
      case "BreakStatement": case "ContinueStatement": return;      /* labels, not names */

      case "ImportDeclaration":
        node.specifiers.forEach(sp => declare(funcScope(scope), sp.local.name));
        return;
      case "ExportNamedDeclaration":
        if (node.declaration) { hoist(node.declaration, scope); walk(node.declaration, scope); }
        return;

      case "Identifier":
        refs.push({ name: node.name, line: node.loc.start.line, scope });
        return;

      default: each(node, c => walk(c, scope));
    }
  }

  const top = newScope(null, true);
  walk(ast, top);

  const visible = (scope, name) => {
    for (let s = scope; s; s = s.parent) if (s.names.has(name)) return true;
    return false;
  };
  return { ast, refs, typeofNames, visible, topNames: top.names };
}

/* The deepest function body in the tree, as a source offset just inside its closing brace.
   Used by the calibration below: a canary at the top level proves nothing about nested scopes. */
function deepestBodyEnd(ast) {
  let best = null, bestDepth = -1;
  const visit = (node, depth) => {
    if (!node || typeof node.type !== "string") return;
    const isFn = node.type === "FunctionDeclaration" || node.type === "FunctionExpression"
              || node.type === "ArrowFunctionExpression";
    const d = depth + (isFn ? 1 : 0);
    if (isFn && node.body && node.body.type === "BlockStatement" && d > bestDepth) {
      bestDepth = d; best = node.body;
    }
    for (const k of Object.keys(node)) {
      if (k === "type" || k === "loc" || k === "start" || k === "end") continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach(c => c && typeof c.type === "string" && visit(c, d));
      else if (v && typeof v.type === "string") visit(v, d);
    }
  };
  visit(ast, 0);
  return best ? { at: best.end - 1, depth: bestDepth } : null;
}

/* ------------------------------------------------------------------------------ the run */
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nEvery identifier the browser reads is declared somewhere it can see\n${"=".repeat(66)}`);

/* THE FILE LIST COMES FROM THE PAGE, in load order. A script added to index.html is checked
   from that moment; a hand-kept list here would be the next thing to go stale. */
if (!fs.existsSync(INDEX)) {
  check("repo/index.html is where this check expects it", false, INDEX);
  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exitCode = 1;
} else {
  const html = fs.readFileSync(INDEX, "utf8");
  const rels = [...html.matchAll(/src="((?:assets|\.\/assets)\/js\/[^"]+\.js)"/g)]
    .map(m => "repo/" + m[1].replace(/^\.\//, ""));
  check("repo/index.html names the scripts this page loads", rels.length > 0,
        "no <script src=\"assets/js/…\"> in the page — the pattern needs correcting");

  const SRC = {};
  for (const rel of rels) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) { check(`${rel} — the page loads it and it is not on disk`, false, p); continue; }
    SRC[rel] = fs.readFileSync(p, "utf8");
  }

  /* PASS 1 — every file's top-level names, and every `window.NAME`. Classic scripts share one
     global scope, so what one file declares at its top level every later file can read. */
  const parsed = {};
  const shared = new Set();
  for (const [rel, src] of Object.entries(SRC)) {
    try { parsed[rel] = analyse(src); }
    catch (e) { check(`${rel} — parses`, false, String(e).split("\n")[0]); continue; }
    parsed[rel].topNames.forEach(n => shared.add(n));
    for (const m of src.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)/g)) shared.add(m[1]);
  }

  /* PASS 2 — resolve */
  const allow = (rel) => {
    const s = new Set(shared);
    (parsed[rel] ? parsed[rel].typeofNames : []).forEach(n => s.add(n));
    return s;
  };
  const unresolvedIn = (a, extra) => {
    const bad = [], seen = new Set();
    for (const r of a.refs) {
      if (KNOWN.has(r.name) || extra.has(r.name)) continue;
      if (a.visible(r.scope, r.name)) continue;
      const key = r.name + ":" + r.line;
      if (seen.has(key)) continue;
      seen.add(key);
      bad.push(r);
    }
    return bad;
  };

  for (const rel of Object.keys(parsed)) {
    const extra = allow(rel);
    const bad = unresolvedIn(parsed[rel], extra);
    check(`${rel} — every name resolves`, bad.length === 0,
      bad.slice(0, 12).map(b => `${rel}:${b.line}  ${b.name}`).join("\n         ")
      + (bad.length > 12 ? `\n         …and ${bad.length - 12} more` : ""));

    /* CALIBRATION, IN THE SAME RUN AND NOT BEHIND A FLAG. The canary goes into the DEEPEST
       function body this file has: a resolver that only reads the top level would report a
       clean tree and pass a shallow canary, which is the failure this exists to rule out. */
    const canary = "zzUndeclaredCanaryName";
    const spot = deepestBodyEnd(parsed[rel].ast);
    /* A GENERATED DATA FILE HAS NO FUNCTION BODY TO PUT A CANARY IN, and that is a fact about
       the file rather than a failure of this check. Said out loud rather than skipped silently:
       its names were still resolved above, at the only depth it has. */
    if (!spot) {
      console.log(`  ..   ${rel} — no function body, so nothing to calibrate; its names were resolved at the top level`);
      continue;
    }
    let caught = false, why = "";
    try {
      const broken = SRC[rel].slice(0, spot.at) + `\n;${canary}.x = 1;\n` + SRC[rel].slice(spot.at);
      caught = unresolvedIn(analyse(broken), extra).some(b => b.name === canary);
    } catch (e) { why = "the canary copy did not parse: " + String(e).split("\n")[0]; }
    check(`${rel} — the resolver catches an undeclared name ${spot.depth} function${spot.depth === 1 ? "" : "s"} deep`,
          caught, why || "the canary was not reported, so this file's clean result proves nothing");
  }
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exitCode = fail ? 1 : 0;
