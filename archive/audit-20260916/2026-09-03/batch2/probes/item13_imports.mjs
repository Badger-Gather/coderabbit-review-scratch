/* ITEM 13, proof 2 — every relative import in the tree still resolves against disk.
   A file removal is only safe if nothing was importing it, and "nothing greps for the name"
   is not that: an import can be written as ./make_admin.mjs, ../ops/make_admin.mjs, or with
   no extension at all. This resolves every relative specifier in every .mjs/.js under ops,
   gates, netlify and repo/assets/js, the way Node would, and reports any that misses.
   It prints "N passed, M failed"; the stdout is the result. */
import { readdirSync, statSync, existsSync, readFileSync } from 'fs';
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIRS = ['ops', 'gates', 'netlify', 'repo/assets/js'];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) { if (name !== 'node_modules') walk(full, out); }
    else if (/\.(mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

/* static `import … from "x"`, `export … from "x"`, and dynamic `import("x")`. Only relative
   specifiers are resolved — a bare one is a package and node_modules answers for it. */
const SPECS = [
  /(?:^|[\s;}])(?:import|export)\s[^;]*?from\s*["']([^"']+)["']/g,
  /(?:^|[^.\w])import\s*\(\s*["']([^"']+)["']\s*\)/g,
  /(?:^|[^.\w])require\s*\(\s*["']([^"']+)["']\s*\)/g,
];

let pass = 0, fail = 0;
const bad = [];
let files = 0, specs = 0;
for (const dir of DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    files++;
    const src = readFileSync(file, 'utf8');
    for (const re of SPECS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src))) {
        const spec = m[1];
        if (!spec.startsWith('.')) continue;
        specs++;
        const base = resolve(dirname(file), spec);
        const hit = existsSync(base)
          || existsSync(base + '.mjs') || existsSync(base + '.js')
          || existsSync(join(base, 'index.mjs')) || existsSync(join(base, 'index.js'));
        if (hit) pass++;
        else { fail++; bad.push(`${file.replace(ROOT + '/', '')} -> ${spec}`); }
      }
    }
  }
}

console.log('');
console.log('item 13 — every relative import resolves against disk');
console.log(`       ${files} file(s) under ${DIRS.join(', ')}, ${specs} relative specifier(s)`);
for (const b of bad) console.log(' FAIL  ' + b);
if (!bad.length) console.log('  ok   every relative import resolves');
console.log('');
console.log(`${pass} passed, ${fail} failed`);
