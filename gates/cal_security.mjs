/* CALIBRATION FOR gates/security.mjs — break each of the ten, one at a time, and require the
   gate to notice UNDER ITS OWN CODE. A check nobody has broken on purpose is a check nobody
   has tested.
   =============================================================================
   IT NEVER TOUCHES THE WORKING TREE. Every mutation is applied to a copy of netlify/ under the
   system temp directory, and the gate is pointed at it with BSI_ROOT. This is deliberate and it
   is the whole design: a calibration that edits the real file and restores it on the next line
   was interrupted mid-run in this project on 22 August, and the next command took its "pristine"
   baseline from the broken file. Three later calibrations then reported four extra failures each
   and nobody could tell why. A copy cannot be left broken by an interruption.

   The pristine text of each file is read ONCE, before the first break, and every restore comes
   from that — never re-read inside the loop.

   Run:  node gates/cal_security.mjs                                                          */

import { readFileSync, writeFileSync, mkdtempSync, cpSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, "..");
const GATE = join(HERE, "security.mjs");

const TMP = mkdtempSync(join(tmpdir(), "bsi-cal-security-"));
cpSync(join(ROOT, "netlify"), join(TMP, "netlify"), { recursive: true });
/* guard 11 (PT-4) reads the site's headers out of netlify.toml, so the copy carries it too */
cpSync(join(ROOT, "netlify.toml"), join(TMP, "netlify.toml"));
/* and guard 12 (SWP-4) reads the demo's dispatcher out of repo/assets/js/app.js. AM12-15, 6 Oct 2026: without it the
   untouched copy failed its own control ("the demo dispatcher no longer refuses a prototype name"), alone and in a pass
   alike — the copy was incomplete, not the tree. */
cpSync(join(ROOT, "repo/assets/js/app.js"), join(TMP, "repo/assets/js/app.js"));

const API = "netlify/functions/api.mjs";
const AUTH = "netlify/lib/auth.mjs";
const PEOPLE = "netlify/actions/people.mjs";
const TOML = "netlify.toml";

/* PRISTINE, taken once, before anything is broken. */
const PRISTINE = {};
for (const rel of [API, AUTH, PEOPLE, TOML]) PRISTINE[rel] = readFileSync(join(TMP, rel), "utf8");
const restore = () => { for (const rel of Object.keys(PRISTINE)) writeFileSync(join(TMP, rel), PRISTINE[rel]); };

const runGate = () => {
  try {
    return execFileSync("node", [GATE], { encoding: "utf8", env: { ...process.env, BSI_ROOT: TMP } });
  } catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
};

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? "\n         " + detail : ""}`);
  ok ? pass++ : fail++;
};

/* ---- the control. An unbroken copy must be clean, or every result below is meaningless. --- */
{
  const out = runGate();
  check("the untouched copy is clean", /0 findings \(0 P0/.test(out),
    /0 findings \(0 P0/.test(out) ? "" : out.split("\n").filter(Boolean).slice(0, 4).join(" | "));
}

/* ---- the ten breaks ---------------------------------------------------------------------- */
const CASES = [
  ["public-surface", API, (s) => s.replace("const ROUTES = {",
    'const ROUTES = {\n  contacts: {\n    tier: "public",\n    async run() { return { ok: true }; },\n  },')],

  ["cookie-flags", AUTH, (s) => s.replace("; HttpOnly; Secure; SameSite=Lax;", "; Secure; SameSite=Lax;")],

  ["password-cost", AUTH, (s) => s.replace("PBKDF2_ITERATIONS = 210000", "PBKDF2_ITERATIONS = 1000")],

  ["session-not-stored", AUTH, (s) => s.replace('createHash("sha256")', 'createHash("md5")')],

  ["lockout-floors", AUTH, (s) => s.replace("LOCKOUT_FAILURES = 5", "LOCKOUT_FAILURES = 500")],

  ["sql-shape", PEOPLE, (s) => s.replace(/^/, 'const _cal = () => sql("SELECT 1");\n')],

  ["error-text", PEOPLE, (s) => s.replace(/^/, 'const _cal2 = (e) => ({ ok: false, error: e.message });\n')],

  ["secret-logged", PEOPLE, (s) => s.replace(/^/, 'const _cal3 = (p) => console.log("password", p);\n')],

  /* Two things this case had to learn. (1) The DELETE has to land ABOVE the password test —
     putting it below is the FIXED order and the gate is right to stay quiet. (2) The anchor
     `const password = String(body.password || "");` appears TWICE in api.mjs, at login and at
     bootstrap, and String.replace takes the first. The break landed in login, the gate correctly
     found nothing, and it read exactly like the guard failing. So this mutator splices inside
     the bootstrap region by index and asserts it did. A non-unique anchor breaks the wrong
     place and reports it as a broken check. */
  ["validate-before-delete", API, (s) => {
    const at = s.indexOf("bootstrap: {");
    if (at < 0) return s;
    const anchor = 'const password = String(body.password || "");';
    const k = s.indexOf(anchor, at);
    if (k < 0) return s;
    return s.slice(0, k + anchor.length) +
      "\n      await sql`DELETE FROM credentials WHERE username = ${username}`;" +
      s.slice(k + anchor.length);
  }],

  /* CONTRACT RULE 10, 4 September 2026, in the same edit as guard 10 and as the fix it holds.
     The break is the exact code the preflight review's finding 19 was written against: the three
     values off an unauthenticated request body interpolated into the log line raw. Everything
     else about the branch stays — the caps, the five-line ceiling, the two wire shapes — so what
     this case proves is that the guard notices the ESCAPING going, and not merely that it
     notices the file changing. */
  /* PT-4, 5 Oct 2026 — the break the pentest found: the opener policy simply not sent */
  ["headers", TOML, (s) => s.replace(/^\s*Cross-Origin-Opener-Policy = "same-origin"\n/m, "")],

  ["log-forgery", API, (s) => s.replace(
    "const line = `directive=${logValue(directive)} blocked=${logValue(blocked)} page=${logValue(where)}`;",
    "const line = `directive=${String(directive)} blocked=${String(blocked)} page=${String(where)}`;")],

  /* XSEC-3, 25 Oct 2026 — the defect itself: no proof asked before the count, so a server's bucket is anybody's */
  ["service-buckets", API, (s) => s.replace("  if (bucket && !proven) return json({ ok: false, error: MSG.unknown });\n", "")],
];

for (const [code, rel, mutate] of CASES) {
  const before = PRISTINE[rel];
  const after = mutate(before);
  if (after === before) { check(`${code} — the break was applied`, false, `the anchor in ${rel} has moved; this case did not break anything`); continue; }
  writeFileSync(join(TMP, rel), after);
  const out = runGate();
  restore();
  const named = out.includes(`[${code}]`);
  check(`${code} — the gate notices, under its own code`, named,
    named ? "" : "the gate said: " + (out.split("\n").filter(Boolean)[0] || "(nothing)"));
}

/* ---- and clean again afterwards, which is what proves the restores worked ----------------- */
{
  const out = runGate();
  check("the copy is clean again after every break", /0 findings \(0 P0/.test(out),
    /0 findings \(0 P0/.test(out) ? "" : out.split("\n").filter(Boolean).slice(0, 3).join(" | "));
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log(pass === 14 && fail === 0
  ? "SECURITY GATE OK — all twelve guards fail under their own name, and only when broken"
  : "SECURITY GATE P0 — a guard did not notice its own break, so a green run means less than it says");
