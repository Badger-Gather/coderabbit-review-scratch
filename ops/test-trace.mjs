/* Loaded into every test process by ops/test.mjs (NODE_OPTIONS --import): notes each repo file the process loads as a
 * module, and each it reads from disk, and writes both lists to <SPILL_TEST_TRACE>/<pid>.json when it exits; ops/test.mjs
 * puts them beside the process's V8 coverage (which of those modules' code ran) in the map ops/test-changed.mjs picks
 * tests by. A script a test runs (ops/rotate-identity-key.mjs) counts toward that test. node_modules and anything outside
 * the repo aren't noted. */

import fs from "node:fs";
import path from "node:path";
import * as Module from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.env.SPILL_TEST_TRACE;
const own = /\.test\.mjs$/.test(process.argv[1] || "") ? path.relative(ROOT, path.resolve(process.argv[1])) : null;
const test = own || process.env.SPILL_TEST_TRACE_FOR;

// Without module hooks (Node before 22.15) nothing is written, and test:changed runs everything.
if (OUT && test && !process.execArgv.includes("--test") && Module.registerHooks) {
  process.env.SPILL_TEST_TRACE_FOR = test;   // for the scripts this test runs
  const loaded = new Set(), read = new Set();
  const note = (p, into = read) => {
    try {
      const abs = path.resolve(p instanceof URL ? fileURLToPath(p) : String(p));
      const rel = path.relative(ROOT, abs);
      if (rel && !rel.startsWith("..") && !path.isAbsolute(rel) && !rel.split(path.sep).includes("node_modules")) into.add(rel.split(path.sep).join("/"));
    } catch { /* a descriptor or a non-file URL */ }
  };
  Module.registerHooks({ load(url, context, next) { if (url.startsWith("file:")) note(new URL(url), loaded); return next(url, context); } });
  const wrap = (obj, names) => {
    for (const name of names) {
      const real = obj[name];
      if (typeof real === "function") obj[name] = function (p, ...rest) { if (typeof p === "string" || p instanceof URL) note(p); return real.call(this, p, ...rest); };
    }
  };
  wrap(fs, ["readFileSync", "readdirSync", "existsSync", "statSync", "openSync", "createReadStream", "readFile", "readdir", "stat"]);
  wrap(fs.promises, ["readFile", "readdir", "stat", "open", "access"]);
  Module.syncBuiltinESMExports();   // `import { readFileSync } from "node:fs"` sees the wrapped one
  process.on("exit", () => {
    try { fs.writeFileSync(path.join(OUT, `${process.pid}.json`), JSON.stringify({ test, loaded: [...loaded], read: [...read].filter((f) => !loaded.has(f)) })); } catch { /* the run still counts */ }
  });
}
