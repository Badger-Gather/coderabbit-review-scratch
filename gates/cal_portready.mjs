/* CALIBRATION — gates/portready.mjs
   A check that has never failed is not evidence. Twelve cases: eleven reintroduce a real reason
   not to push, and the fifth is a NEGATIVE case — it feeds the gate the exact string that
   produced its first false positive and requires it to stay quiet.

   That negative case is here on purpose. `portready.mjs` reported `nverify.one@wisc.edu` as an
   undeclared address on its very first run; there is no such person. An escaped newline in a
   source string is the two characters \ and n, and `n` is a legal email-local character, so a
   CSV fixture written "…\nverify.one@wisc.edu" reads as one address. The repair was to
   unescape before matching rather than to loosen the pattern, and a case that only proves the
   gate still FIRES would not have noticed if that repair were reverted. A gate that cries wolf
   is unrun within a fortnight, so the quiet is worth calibrating too.

   Read STDOUT, never the exit code.
   Run: node gates/cal_portready.mjs     (expect 12/12). CAL_FROM / CAL_TO slice it.
   --repair restores any file left broken by a run killed part-way.                       */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const README = join(REPO, 'README.md');
/* Was repo/apps-script/Code.gs, deleted with the Apps Script backend on 30 July 2026. The
   read threw at import time, so this calibration ran zero cases and portready.mjs read as
   proven while nothing had exercised it. The backend half is now the Netlify action table. */
const BACK = join(ROOT, 'netlify/actions/content.mjs');
const CFG = join(REPO, 'assets/js/config.js');
/* Case 8 breaks a SUITE, not a repo file — the eighth check watches ops/ and gates/, not repo/.
   suite_matrix is the right one to break: it calls every route in the table as five callers, so a
   run of it against the members' site is the broadest there is. (It was p2_smoke until that file
   was retired into suite_matrix on 20 October 2026.) */
const SUITE = join(ROOT, 'ops/suite_matrix.mjs');
/* Case 11 breaks the DECLARATION TABLE rather than the tree — §5b walks the table towards the
   corpus, which is the one direction no other case here goes. */
const DECL = join(ROOT, 'gates/portready-declared.json');
/* `const CNAME = join(REPO, 'CNAME')` was here until 1 August 2026, deleted with the file and
   the two portready checks that read it. See the retired case below. */

const run = () => {
  try {
    return String(execFileSync(process.execPath, [join(ROOT, 'gates/portready.mjs')],
      { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT } }));
  } catch (e) { return String(e.stdout || ''); }
};

const CASES = [
  { name: 'a real-looking address lands in a repo file',
    file: README,
    break: s => s + '\nQuestions: jordan.mcallister@wisc.edu\n',
    expect: /not declared demo, org, public-contact or placeholder[\s\S]{0,300}jordan\.mcallister@wisc\.edu/ },

  { name: 'an action the client calls is removed from the backend',
    file: BACK,
    break: s => s.replace('  shoutouts: { tier: "user",', '  shoutoutsRenamed: { tier: "user",'),
    expect: /not implemented in the Netlify function[\s\S]{0,200}shoutouts/ },

  { name: 'a credential-shaped string is committed',
    file: CFG,
    break: s => s.replace('window.CONFIG = {', 'window.CONFIG = {\n  KEY: "AKIAIOSFODNN7EXAMPLE",'),
    expect: /an AWS access key id appears in/ },

  /* RETIRED 1 August 2026 with the Netlify pivot. This proved "CNAME and CONFIG.DOMAIN
     disagree", one of two checks that read `repo/CNAME` — a GitHub Pages custom-domain file.
     Pages is gone, the file was deleted, and both checks went with it, so this case had no
     file left to break and would have thrown at read time. Netlify takes the domain from the
     site settings and DNS, so there is no repo fixture left to calibrate against and this is a
     retirement, not a gap. */

  { name: 'a deploy file keeps an unfilled placeholder',
    file: README,
    break: s => s + '\nSet the endpoint to REPLACE_ME before deploying.\n',
    expect: /README\.md still carries[\s\S]{0,120}placeholder/ },

  /* NEGATIVE — the gate must NOT fire. See the header. */
  { name: 'an escaped newline glued to a word is not an address (must stay quiet)',
    file: README,
    break: s => s + '\nFixture: "Email,Name\\\\nverify.one@wisc.edu,Verify One"\n',
    absent: /not declared demo, org, public-contact or placeholder/ },

  /* Added 28 July 2026 with the decision to move the workbook id into a Script Property.
     Three cases, because the check now watches the id AND the mechanism that replaced it —
     and a check that only watched the id would have gone quiet the day someone deleted the
     mechanism, which is the shape of failure this file exists to catch. */
  { name: 'the workbook id is pasted back into a repo file',
    file: CFG,
    break: s => s.replace('SHEET_URL: ""',
      'SHEET_URL: "https://docs.google.com/spreadsheets/d/1aeWh31USs0se49IS2cv39ifZeE40pVcN6VBamskIgiE/edit"'),
    expect: /workbook id is written into[\s\S]{0,200}config\.js/ },

  /* RETIRED 31 July 2026. This proved the Script Properties mechanism that replaced the
     pasted workbook id. Both the mechanism and the file are gone with Apps Script, and the
     check it proved is existsSync-guarded in portready.mjs so it no longer runs at all.
     The two config.js cases either side still cover the id itself. NOTE: the Netlify
     backend's own secret handling (DATABASE_URL) has no case here — that is a real gap,
     not a retirement, and it is listed as such rather than left looking covered. */

  { name: 'config.js carries a workbook URL again',
    file: CFG,
    break: s => s.replace('SHEET_URL: ""', 'SHEET_URL: "https://docs.google.com/spreadsheets/d/SOMEOTHERID/edit"'),
    expect: /config\.js carries a workbook URL again/ },

  /* Added 16 September 2026 with the eighth check. THE BREAK IS WRITTEN AS THE FALLBACK HALF
     ALONE — `|| "<url>"`, with no `process.env.SITE` beside it — because the gate scans cal_
     files too, and a break spelled out in full here would make this file itself a P0 on every
     clean run. The replace still lands on the real declaration in the suite, which is what is
     being proved. */
  { name: 'a suite defaults its target back to the members\' site',
    file: SUITE,
    break: s => s.replace('|| "http://127.0.0.1:8888"', '|| "https://badger-supports-intranet.netlify.app"'),
    expect: /fall back to a target that is not this machine[\s\S]{0,400}suite_matrix\.mjs:\d+ → https:\/\/badger-supports-intranet\.netlify\.app/ },

  /* Added 16 September 2026 by review. The eighth check read ONE spelling of the declaration —
     `process.env.SITE || "<literal>"` — and measured against a clean run, four other spellings
     went straight through it: a bracket read, `??`, an env name like LIVE_SITE, and a fallback
     that is a named constant. Each of them LOWERED the printed fallback count while the sentence
     beside it still said `all loopback`, so the sweep read safer the moment it went blind. These
     two cases are the two arms that were added: the widened read, and the constant.
     BOTH HALVES OF BOTH ANCHORS ARE SPLIT ACROSS A `+`, for the reason case 8's break is
     written as the fallback half alone: this gate scans cal_ files too, and a contiguous
     declaration written out here is a declaration this file owns — it was counted twice in the
     census on the first run of these cases, which is the census measuring the calibration
     instead of the tree. The concatenation is what the suite ends up holding, which is what is
     being proved. */
  { name: 'a suite reaches the members\' site through a bracket and a ??',
    file: SUITE,
    break: s => s.replace('const SITE = process' + '.env.SITE || "http://127.0.0.1:8888";',
      'const SITE = process' + '.env["SITE"] ?? "https://badger-supports-intranet.netlify.app";'),
    expect: /fall back to a target that is not this machine[\s\S]{0,400}suite_matrix\.mjs:\d+ → https:\/\/badger-supports-intranet\.netlify\.app/ },

  { name: 'a suite\'s target default is a name this gate cannot read',
    file: SUITE,
    break: s => s.replace('const SITE = process' + '.env.SITE || "http://127.0.0.1:8888";',
      'const DEPLOYED_TARGET = process.argv[2];\nconst SITE = process' + '.env.SITE || DEPLOYED_TARGET;'),
    expect: /default their target to something this gate cannot read[\s\S]{0,300}suite_matrix\.mjs:\d+ → process\.env\.SITE \?\? DEPLOYED_TARGET/ },

  /* Added 16 September 2026. §5b (GATES-21) shipped its assertion with no case, so the line
     "69 of 69 declared addresses appear in the corpus" proved only that the file had been read.
     THE BREAK ADDS A DECLARATION THAT DECLARES NOTHING — one address in the demo group that is
     nowhere in the tree — which is the stale-exemption shape, walked in the declaring direction.
     The fabricated address sits in this file too, and that is safe by construction: the corpus
     §5b builds excludes cal_ files (portready.mjs:283-284), so the case cannot pass by matching
     its own fixture. */
  { name: 'a declared address names nobody in the tree',
    file: DECL,
    break: s => s.replace('    "aubreyrasm@wisc.edu",',
      '    "aubreyrasm@wisc.edu",\n    "never.seeded@wisc.edu",'),
    expect: /declared address\(es\) appear nowhere in the repo, so they declare nothing[\s\S]{0,300}never\.seeded@wisc\.edu \[demo\]/ },

  /* Added 16 September 2026. §7 is the section that catches a calibration killed before it could
     restore a file, and it had no case of its own — the one gate in this tree whose whole subject
     is a half-finished calibration was itself uncalibrated.
     THE CASE IS ITS OWN EVIDENCE. The replacement below is a string §7 derives FROM THIS FILE, and
     the same replacement writes it into a repo file: that pair is exactly the state a SIGKILL
     leaves behind. Nothing else in the tree carries the text, so a clean run stays silent, and the
     red has to name both the file it was left in and the calibration that injected it.
     NO APOSTROPHE IN THE PATTERN. §7 reads string literals by scanning for quote characters and
     does not know a regex literal from code, so an apostrophe here would open a "string" that runs
     to the next quote in the file and shift every literal after it — including this case's own. */
  { name: 'a calibration break is left behind in a repo file',
    file: README,
    break: s => s.replace('# Badger Supports Intranet',
      '# Badger Supports Intranet\n<!-- BSI-CAL-LEFTOVER: a deliberate break, not restored -->'),
    expect: /repo\/README\.md:\d+ carries a calibration.s deliberate break[\s\S]{0,300}cal_portready\.mjs/ }
];

const FILES = [README, BACK, CFG, SUITE, DECL];
if (process.argv.includes('--repair')) {
  let n = 0;
  for (const f of FILES) if (existsSync(f + '.calbak')) {
    writeFileSync(f, readFileSync(f + '.calbak', 'utf8')); unlinkSync(f + '.calbak'); n++;
  }
  console.log('repaired ' + n + ' file(s)'); process.exit(0);
}

const FROM = Number(process.env.CAL_FROM || 0), TO = Number(process.env.CAL_TO || CASES.length);
const RUN = CASES.slice(FROM, TO);
let caught = 0;
for (const c of RUN) {
  const original = readFileSync(c.file, 'utf8');
  const broken = c.break(original);
  if (broken === original) { console.log('SKIP    ' + c.name + '  — anchor moved; the change could not be made'); continue; }
  writeFileSync(c.file + '.calbak', original);
  /* AM12-15 — restored in a finally: a throw between the break and the put-back can no longer leave the break on disk
     (75b8b73 shipped cal_integrity's break of intranet.css for ten hours; observation 431) */
  let out = '';
  try { writeFileSync(c.file, broken); out = run(); }
  finally { writeFileSync(c.file, original); try { unlinkSync(c.file + '.calbak'); } catch (e) {} }
  const hit = c.absent ? !c.absent.test(out) : c.expect.test(out);
  const label = c.absent ? (hit ? 'QUIET   ' : 'NOISY   ') : (hit ? 'CAUGHT  ' : 'MISSED  ');
  console.log(label + c.name + (hit ? '' : '   [' + out.replace(/\n/g, ' | ').slice(0, 240) + ']'));
  if (hit) caught++;
}
console.log('\n' + caught + '/' + RUN.length + ' cases confirmed');
process.exit(caught === RUN.length ? 0 : 1);
