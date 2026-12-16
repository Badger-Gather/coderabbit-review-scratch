/* CALIBRATION — gates/drift.mjs
   A check that has never failed is not evidence. Ten cases, each reintroducing a real way
   the registry — or the generated file derived from the same data, or the tool that stages it
   — stops being the one source of truth, then reverting.

   Case 3 is the one that matters most, and it took two attempts to get right. The authored
   check first matched on HOST alone and reported two different UW policies as drift from
   each other. Narrowing it to "the same URL modulo scheme, www and trailing slash" then made
   it IMPOSSIBLE TO FIRE — anything normalising the same was already excluded upstream — and
   this case is what exposed that, by missing. A dead check reads exactly like a passing one.
   The check now fires on authored content pointing BENEATH a shortlink the registry owns,
   which is the drift that actually happens, and case 3 holds it to that.

   Read STDOUT, never the exit code.
   Run: node gates/cal_drift.mjs      (expect 10/10). CAL_FROM / CAL_TO slice it.
   --repair restores any file left broken by a run killed part-way.                       */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const REG = join(REPO, 'modules/link-registry.json');
const MODREG = join(REPO, 'modules/registry.json');
const JOBAIDS = join(REPO, 'modules/jobaids.json');
const COMPLIANCE = join(REPO, 'modules/compliance.json');
const CONTACTS = join(REPO, 'modules/contacts.json');
const SCOPE = join(ROOT, 'ops/commit_scope.mjs');

const run = () => { try { return String(execFileSync(process.execPath, [join(ROOT, 'gates/drift.mjs')], { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT } })); } catch (e) { return String(e.stdout || ''); } };

const CASES = [
  { name: 'the registry lists the same id twice',
    file: REG,
    break: s => { const j = JSON.parse(s); j.entries.push({ ...j.entries[0] }); return JSON.stringify(j, null, 1); },
    expect: /the registry has duplicate ids/ },

  { name: 'the registry lists one URL under two ids',
    file: REG,
    break: s => { const j = JSON.parse(s); j.entries.push({ ...j.entries[0], id: j.entries[0].id + '-copy' }); return JSON.stringify(j, null, 1); },
    expect: /the same URL under more than one id/ },

  /* A trailing slash is the SAME destination, so it is deliberately not drift — the first
     version of this case tested that and rightly missed. What is worth a human's time is
     authored content pointing BENEATH a shortlink the registry owns. */
  { name: 'an authored link points beneath a shortlink the registry owns',
    file: COMPLIANCE,
    break: s => s.replace('https://style.badgersupports.org', 'https://style.badgersupports.org/colour'),
    expect: /an authored link points beneath a shortlink the registry owns/ },

  { name: 'a URL the registry owns is pasted into another build-owned file',
    file: CONTACTS,
    break: s => s.replace('"contacts"', '"contacts","seeAlso":"https://payperiod.badgersupports.org"'),
    expect: /pay-period-schedule → https:\/\/payperiod\.badgersupports\.org/ },

  /* Someone deletes a registry entry that three files still use. The first version of this
     case pasted a novel URL into ONE file, which is not duplication and correctly reported
     nothing — the harness breaks a single file, so the break has to be on the registry side. */
  { name: 'a registry entry is deleted while three files still use it',
    file: REG,
    break: s => { const j = JSON.parse(s); j.entries = j.entries.filter(e => e.id !== 'report-a-concern'); return JSON.stringify(j, null, 1); },
    expect: /appears in \d+ files and is not in the registry/ },

  /* 4 September 2026 — THE GENERATED SHIPPED-LIST FILE. A row added to a module JSON and not
     re-derived leaves netlify/lib/builtin-lists.mjs behind, and ops/build_public.mjs does not
     rebuild that one, so an ordinary build ships it stale. The break is exactly what a commit
     does: one more contact in the file the derivation reads. */
  { name: 'a row is added to a module JSON and builtin-lists.mjs is left stale',
    file: CONTACTS,
    break: s => { const j = JSON.parse(s);
      j.contacts.push({ id: 'c99', need: 'A row a commit added', area: 'executive',
                        match: ['calibration'], tone: 'help', kind: '', role: '', label: '' });
      return JSON.stringify(j, null, 1); },
    expect: /netlify\/lib\/builtin-lists\.mjs has drifted from repo\/modules/ },

  /* 16 September 2026 — THE BUILD'S OUTPUTS AND THE TOOL THAT STAGES THEM. DEP-5, and the
     break is exactly the state the repo was in that morning: ops/commit_scope.mjs's REBUILT
     list with no pattern for the five netlify/lib/builtin-*.mjs files ops/build_public.mjs
     rewrites. In that state the tool reports a correct derivation as an UNEXPECTED difference,
     prints `git checkout --` beside it and leaves it off the add line — so a session that
     follows the repo's own tooling ships a server whose idea of the training requirements, the
     compliance text, the admin words, the Home cards or the notice hash predates the commit.
     THE BREAK IS ON THE SCOPE SIDE, NOT THE BUILD SIDE, deliberately: deleting a writeFileSync
     from build_public.mjs would test that this gate notices a smaller build, which is not the
     failure. The failure is the two lists disagreeing, and this is the half that goes stale. */
  { name: "commit_scope's REBUILT list loses the build's netlify/lib outputs",
    file: SCOPE,
    break: s => s.replace(/^\s*\/\^netlify.*builtin-.*\n/m, ''),
    expect: /REBUILT list does not cover every file ops\/build_public\.mjs rewrites/ },

  /* 16 September 2026 — THE TWO THE BUILD DOES NOT WRITE. Case 7 above deletes the whole
     netlify/lib pattern, so it goes red whether the check reads one generator or three; it
     cannot tell the derive half is being read at all. This break is the narrower one, and it is
     the exact state this tree was in before the widening: a REBUILT pattern that names the five
     files `npm run build` rewrites and not the two `netlify/lib/derive-builtin-{modules,lists}
     .mjs` write. CLAUDE.md rule 1 is what makes those two a separate generator rather than an
     oversight — "builtin-modules.mjs and builtin-lists.mjs come only from their own
     derive-*.mjs, never from npm run build" — so a check that reads only ops/build_public.mjs
     reports "covers all 5" and is silent about the two files a session is still being told to
     `git checkout --`. The expectation names both files, so a check that noticed one of them
     and not the other is a MISS rather than a pass.
     THE ANCHOR FOLLOWED `resources` INTO THE PATTERN on 10 October 2026. b261f41 added it the day
     before, the replace() stopped matching, and this case printed SKIP from then on. */
  { name: "commit_scope's REBUILT list covers the build but not the two derive scripts",
    file: SCOPE,
    break: s => s.replace('|notice|modules|lists|resources)\\.mjs$/', '|notice|resources)\\.mjs$/'),
    expect: /builtin-modules\.mjs[\s\S]*builtin-lists\.mjs|builtin-lists\.mjs[\s\S]*builtin-modules\.mjs/ },

  /* 10 October 2026 — MODULE-ADDRESSES. The state the five outside tiles were in until that
     batch: an address of their own on the module row, which wins over the link registry, so a
     change made in Admin › Link Addresses does not move the tile. Put back on one tile. */
  { name: 'an outside tile carries its own address again',
    file: MODREG,
    break: s => { const j = JSON.parse(s); const m = j.modules.find(x => x.id === 'style-guide');
      if (!m) throw new Error('style-guide is not in modules/registry.json'); m.url = 'https://style.badgersupports.org';
      return JSON.stringify(j, null, 1); },
    expect: /an outside tile carries its own address[\s\S]*style-guide → https:\/\/style\.badgersupports\.org/ },

  /* And the other way the tile goes wrong: an entry renamed or removed in the link registry
     while a tile still names it, which draws that tile on no page at all. */
  { name: 'an outside tile names a link-registry id that does not exist',
    file: MODREG,
    break: s => { const j = JSON.parse(s); const m = j.modules.find(x => x.id === 'craft-nights');
      if (!m) throw new Error('craft-nights is not in modules/registry.json'); m.ref = 'craft-nights-gone';
      return JSON.stringify(j, null, 1); },
    expect: /an outside tile names no link-registry entry[\s\S]*craft-nights → "craft-nights-gone"/ }
];

const FILES = [REG, JOBAIDS, COMPLIANCE, CONTACTS, SCOPE, MODREG];
if (process.argv.includes('--repair')) {
  let n = 0;
  for (const f of FILES) if (existsSync(f + '.calbak')) { writeFileSync(f, readFileSync(f + '.calbak', 'utf8')); unlinkSync(f + '.calbak'); n++; }
  console.log('repaired ' + n + ' file(s)'); process.exit(0);
}

const FROM = Number(process.env.CAL_FROM || 0), TO = Number(process.env.CAL_TO || CASES.length);
let caught = 0;
const RUN = CASES.slice(FROM, TO);
for (const c of RUN) {
  const original = readFileSync(c.file, 'utf8');
  let broken;
  try { broken = c.break(original); } catch (e) { console.log('SKIP    ' + c.name + '  — ' + e.message); continue; }
  if (broken === original) { console.log('SKIP    ' + c.name + '  — anchor moved; the change could not be made'); continue; }
  writeFileSync(c.file + '.calbak', original);
  /* AM12-15 — restored in a finally: a throw between the break and the put-back can no longer leave the break on disk
     (75b8b73 shipped cal_integrity's break of intranet.css for ten hours; observation 431) */
  let out = '';
  try { writeFileSync(c.file, broken); out = run(); }
  finally { writeFileSync(c.file, original); try { unlinkSync(c.file + '.calbak'); } catch (e) {} }
  const hit = c.expect.test(out);
  console.log((hit ? 'CAUGHT  ' : 'MISSED  ') + c.name + (hit ? '' : '   [' + out.replace(/\n/g, ' | ').slice(0, 200) + ']'));
  if (hit) caught++;
}
console.log('\n' + caught + '/' + RUN.length + ' cases confirmed');
process.exit(caught === RUN.length ? 0 : 1);
