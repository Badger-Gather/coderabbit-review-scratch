/* The portal's areas loaded on first use (site/assets/js/portal/areas.js; P S4, 25 October 2026). One table names
 * which first address part loads which modules; this reads every module's route patterns from source and fails when the
 * table and the routes disagree, when an area is also imported directly by app.js (so it would load at once anyway), or
 * when a page that loads at once answers an address an area owns. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as acorn from "acorn";

const PORTAL = path.resolve(import.meta.dirname, "../site/assets/js/portal");
const parse = (file) => acorn.parse(fs.readFileSync(path.join(PORTAL, file), "utf8"), { ecmaVersion: "latest", sourceType: "module" });
const walk = (n, fn) => { if (!n || typeof n.type !== "string") return; fn(n); for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach((x) => walk(x, fn)); else if (v && typeof v.type === "string") walk(v, fn); } };

/* The first address part each route of `file` answers ("/cases/…" → "cases"; Today's "/" → ""). */
function firstParts(file) {
  const out = new Set();
  walk(parse(file), (n) => {
    if (n.type !== "VariableDeclarator" || n.id.name !== "routes") return;
    walk(n.init, (p) => {
      if (p.type === "Property" && (p.key.name === "pattern" || p.key.value === "pattern") && p.value.regex) {
        const m = /^\^\\\/\??([a-z-]*)/.exec(p.value.regex.pattern);
        assert.ok(m, `${file}: a route pattern that doesn't start at the address's start: /${p.value.regex.pattern}/`);
        out.add(m[1]);
      }
    });
  });
  return out;
}

/* areas.js's table, read from its source: each entry's first parts and its modules. */
function table() {
  const entries = [];
  walk(parse("areas.js"), (n) => {
    if (n.type !== "VariableDeclarator" || n.id.name !== "AREAS") return;
    for (const e of n.init.elements) {
      const first = e.properties.find((p) => p.key.name === "first").value.elements.map((x) => x.value);
      const modules = e.properties.find((p) => p.key.name === "modules").value.elements.map((x) => x.value.replace(/^\.\//, ""));
      entries.push({ first, modules });
    }
  });
  return entries;
}

test("every area's address parts are exactly its modules' routes", () => {
  const areas = table();
  assert.ok(areas.length >= 9);
  for (const { first, modules } of areas) {
    const answered = new Set(modules.flatMap((m) => [...firstParts(m)]));
    assert.deepEqual([...answered].sort(), [...first].sort(), `areas.js ${JSON.stringify(first)} vs the routes of ${modules.join(", ")}`);
  }
});

test("app.js imports no area module directly, and no page it loads at once answers an area's address", () => {
  const areas = table();
  const lazy = new Set(areas.flatMap((a) => a.modules));
  const owned = new Set(areas.flatMap((a) => a.first));
  const eager = [];
  walk(parse("app.js"), (n) => { if (n.type === "ImportDeclaration" && n.source.value.startsWith("./")) eager.push(n.source.value.slice(2)); });
  for (const m of eager) assert.ok(!lazy.has(m), `app.js imports ${m}, which areas.js loads on first use`);
  for (const m of eager.filter((f) => fs.readFileSync(path.join(PORTAL, f), "utf8").includes("export const routes"))) {
    for (const part of firstParts(m)) assert.ok(!owned.has(part), `${m} answers /${part}, which an area owns`);
  }
});

/* With areas loading on first use, which module loads first changes with the page; a cycle in the imports then decides
 * whether a module reads another's values before they exist (shell.js → mail-tabs.js → menus.js → shell.js stopped
 * the portal drawing at all, 25 October 2026, until popover.js broke it). No browser module may import itself back. */
test("the browser modules import each other without a cycle", () => {
  const SITE = path.resolve(import.meta.dirname, "../site");
  const files = [];
  const list = (d) => { for (const e of fs.readdirSync(path.join(SITE, d), { withFileTypes: true })) { const r = `${d}/${e.name}`; if (e.isDirectory()) list(r); else if (/\.m?js$/.test(e.name)) files.push(r); } };
  list("assets/js"); list("shared");
  const deps = (rel) => {
    const out = [];
    for (const n of acorn.parse(fs.readFileSync(path.join(SITE, rel), "utf8"), { ecmaVersion: "latest", sourceType: "module" }).body) {
      if ((n.type === "ImportDeclaration" || n.type.startsWith("Export")) && n.source) out.push(n.source.value);
    }
    return out.map((s) => (s.startsWith("/") ? s.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(rel), s))));
  };
  const graph = Object.fromEntries(files.map((f) => [f, deps(f)]));
  const state = {};
  const stack = [];
  const visit = (f) => {
    state[f] = "open"; stack.push(f);
    for (const d of graph[f] || []) {
      if (!(d in graph)) continue;
      if (state[d] === "open") assert.fail(`import cycle: ${[...stack.slice(stack.indexOf(d)), d].join(" → ")}`);
      if (!state[d]) visit(d);
    }
    stack.pop(); state[f] = "done";
  };
  for (const f of files) if (!state[f]) visit(f);
});
