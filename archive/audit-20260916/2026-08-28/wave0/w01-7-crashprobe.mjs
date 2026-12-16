/* W01-7 — does ops/check.mjs read a crashed source check as a failure now?
 *
 * The acceptance names the experiment: take a copy of ops/p14_cardhref.mjs with the `icon` stub
 * removed, so it throws a ReferenceError partway through, and run it under check.mjs's own
 * verdict logic. Before the fix that logic was
 *
 *     const clean = t ? t.fail === 0 : !/FAIL/.test(r.out);
 *
 * with `r.ok` computed and never read: a crash prints no `FAIL` line and no tally, so `clean`
 * was true and the runner said `ok`. This runs BOTH readings over the same crashed output, so
 * the difference is visible rather than asserted.
 *
 * The scratch copy is written into a temp directory and removed again; nothing under ops/ is
 * touched. Scaffolding for the Wave-0.1 session; untracked.
 *
 *   node docs/audit/2026-08-28/wave0/w01-7-crashprobe.mjs
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { execFileSync } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nA source check that crashes is a failed check\n${"=".repeat(64)}`);

/* check.mjs's run(), verbatim in behaviour: what it captures and what it reports. */
const run = (file) => {
  try {
    return { ok: true, out: execFileSync("node", [file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (e) { return { ok: false, out: String((e.stdout || "") + (e.stderr || "")) }; }
};
const tally = (out) => {
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  return m ? { pass: Number(m[1]), fail: Number(m[2]) } : null;
};
/* The reading check.mjs USED to have, written out because it is gone from the tree. */
const OLD = (r, t) => (t ? t.fail === 0 : !/FAIL/.test(r.out));

/* THE READING IT HAS NOW, LIFTED OUT OF THE FILE RATHER THAN COPIED INTO THIS ONE. A probe
   holding its own copy of the rule would go on passing after somebody changed the rule, which
   is the whole failure this item is about. */
const checkSrc = fs.readFileSync(path.join(ROOT, "ops", "check.mjs"), "utf8");
const verdict = /^\s*const clean = .*$/m.exec(checkSrc);
if (!verdict) {
  console.log(" FAIL  ops/check.mjs no longer has a line declaring `const clean` — this probe cannot read its verdict");
  process.exit(0);
}
const NEW = new Function("r", "t", `${verdict[0].trim()}\nreturn clean;`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bsi-crashprobe-"));
try {
  /* 1 · THE CRASHING CHECK. p14 with its `icon` stub taken out: the lifted renderer calls
     icon() and there is nothing to call, so it throws where the file cannot catch it. */
  const p14 = path.join(ROOT, "ops", "p14_cardhref.mjs");
  const src = fs.readFileSync(p14, "utf8");
  const STUB = `"var icon = function () { return '<svg></svg>'; };\\n" +`;
  check("the icon stub is where this probe expects it in p14", src.includes(STUB),
        "p14_cardhref.mjs no longer builds its renderer the way this probe assumes");
  if (src.includes(STUB)) {
    const broken = path.join(tmp, "p14_crashing.mjs");
    /* where.mjs is imported relatively, so the copy is pointed back at the real one. */
    fs.writeFileSync(broken, src.replace(STUB, "")
      .replace(/from "\.\/where\.mjs"/,
               `from "${url.pathToFileURL(path.join(ROOT, "ops", "where.mjs")).href}"`));

    const r = run(broken);
    const t = tally(r.out);
    check("the copy really does crash — a non-zero exit", r.ok === false, `exit was clean`);
    check("…and it prints no FAIL line, which is what made this invisible",
          !/FAIL/.test(r.out) && !t, r.out.split("\n").filter((l) => /FAIL/.test(l)).slice(0, 2).join(" | "));
    check("the reading ops/check.mjs used to have calls that crash CLEAN", OLD(r, t) === true,
          "the old reading no longer reproduces — the shape of the crash has changed");
    check("the reading it has now calls it FAILED", NEW(r, t) === false, "the fix does not bite");
    console.log(`  ..   the last line the crash printed: ${r.out.split("\n").filter((l) => l.trim()).slice(-1)[0] || "(nothing)"}`);
  }

  /* 2 · THE NEGATIVE CASE, and it is what stops the fix turning every check red: a check that
     runs and passes must still read clean under the new rule. p14 itself, unmodified. */
  const good = run(p14);
  const gt = tally(good.out);
  check("an ordinary passing source check still reads clean under the new rule",
        NEW(good, gt) === true, `ok=${good.ok} tally=${JSON.stringify(gt)}`);

  /* 3 · and one that genuinely fails still reads failed, by its tally rather than its exit. */
  const failing = { ok: true, out: "  ok  one\n FAIL  two\n\n1 passed, 1 failed\n" };
  check("a check that fails its own cases still reads failed",
        NEW(failing, tally(failing.out)) === false);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${pass} passed, ${fail} failed\n`);
