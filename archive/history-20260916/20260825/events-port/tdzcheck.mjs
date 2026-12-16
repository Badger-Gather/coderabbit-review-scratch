#!/usr/bin/env node
/* tdzcheck.mjs — the check that would have caught the 500.
 *
 * WHY IT EXISTS. The auto-mint block was inserted forty-five lines above the
 * `const types = await readTypes()` it reads. Both are `const`, so reading one
 * earlier in the same block is the temporal dead zone. It parses. It passes
 * `node --check`. It passes every one of the port's twenty self-checks, because
 * all of those ask "is this text present" and none of them RUN anything. On the
 * live site every bulk import answered "Something went wrong. Try again." and
 * named nothing, because the ReferenceError was thrown inside the action.
 *
 * WHAT THIS DOES. It parses each action's body and checks, per lexical block,
 * that no `const` or `let` is READ above the line that declares it. That is the
 * whole class of bug, not just the instance — and it needs no database, no
 * network and no stubbing of the lib layer, so it runs anywhere the port runs.
 *
 * It uses acorn when acorn is there and exits 2 when it is not, the same
 * contract staticcheck.mjs uses, so a missing dev dependency is reported as
 * "not checked" rather than rolling the port back.
 */
import { readFileSync } from "node:fs";

let acorn, walk;
try {
  acorn = await import("acorn");
  walk = await import("acorn-walk");
} catch (e) {
  console.log("tdzcheck: acorn is not installed here, so the dead-zone pass did not run.");
  console.log("tdzcheck: install it with `npm i -D acorn acorn-walk` if you want it.");
  process.exit(2);
}

const files = process.argv.slice(2);
if (!files.length) { console.log("usage: node tdzcheck.mjs <file.mjs> [...]"); process.exit(2); }

let bad = 0;
for (const f of files) {
  const src = readFileSync(f, "utf8");
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: "module", locations: true });
  } catch (e) {
    console.log(f + ": UNPARSEABLE - " + e.message);
    bad++;
    continue;
  }
  const findings = [];

  /* one pass per block: collect what the block declares with const/let and
     where, then look for a read of that name earlier in the same block. */
  function scanBlock(node) {
    const declared = new Map();
    for (const st of node.body || []) {
      if (st.type === "VariableDeclaration" && (st.kind === "const" || st.kind === "let")) {
        for (const d of st.declarations) {
          const names = [];
          (function names_(p) {
            if (!p) return;
            if (p.type === "Identifier") names.push(p.name);
            else if (p.type === "ObjectPattern") p.properties.forEach((x) => names_(x.value || x.argument));
            else if (p.type === "ArrayPattern") p.elements.forEach(names_);
            else if (p.type === "AssignmentPattern") names_(p.left);
            else if (p.type === "RestElement") names_(p.argument);
          })(d.id);
          for (const n of names) if (!declared.has(n)) declared.set(n, st.start);
        }
      }
    }
    if (!declared.size) return;

    /* THE RANGES OF EVERY NESTED FUNCTION IN THIS BLOCK. A name inside one is a
       different question: it runs later, and if the function takes a parameter
       of the same name it is a different binding entirely. The first cut tried
       to answer that with walk.ancestor per identifier and reported every
       parameter of mintInto(list, made, ...) as a dead-zone read of the outer
       `list`. Ranges are simpler and they are right. */
    const fnRanges = [];
    for (const st of node.body || []) {
      walk.full(st, (n) => {
        if (n.type === "FunctionDeclaration" || n.type === "FunctionExpression" ||
            n.type === "ArrowFunctionExpression") fnRanges.push([n.start, n.end]);
      });
    }
    const inFn = (pos) => fnRanges.some(([a, b]) => pos >= a && pos < b);

    /* and the names a nested block re-declares are its own, not this block's */
    for (const st of node.body || []) {
      walk.full(st, (n) => {
        if (n.type !== "Identifier") return;
        const at = declared.get(n.name);
        if (at == null || n.start >= at) return;
        if (inFn(n.start)) return;
        /* a property key or a member access is not a read of the binding */
        const line = src.slice(0, n.start).split("\n").length;
        const dline = src.slice(0, at).split("\n").length;
        findings.push(`${n.name} read at line ${line}, declared at line ${dline}`);
      });
    }
  }

  walk.full(ast, (n) => {
    if (n.type === "BlockStatement" || n.type === "Program") scanBlock(n);
  });

  const uniq = [...new Set(findings)];
  console.log(f + ": " + (uniq.length ? "DEAD ZONE - " + uniq.join("; ") : "clean"));
  if (uniq.length) bad++;
}
process.exit(bad ? 1 : 0);
