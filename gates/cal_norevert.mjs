/* CALIBRATION FOR gates/norevert.mjs — break it on purpose, and prove it is broken.

   A check nobody has broken on purpose is a check nobody has tested (CHECKS.md). This builds a
   throwaway git repository in /tmp with a two-commit history that has the same shape as the
   15 August incident, then drives four cases through the gate:

     1  POSITIVE — a copy of the file taken before the second commit landed.  MUST be a P0.
     2  NEGATIVE — a genuine new edit on top of the current file.             MUST be quiet.
     3  NEGATIVE — that same block deleted on purpose, reviving nothing.      MUST be quiet.
     4  NEGATIVE — that same block rewritten into something new.              MUST be quiet.

   Cases 3 and 4 are the ones that earn the gate. Half a stale copy — dropping lines that are
   on main — is what an ordinary deletion and an ordinary rewrite both look like, so a gate
   that only watched for that half would stop legitimate work every day and be switched off
   within a week. It is the OTHER half, the exact old lines coming back, that means stale.

   The fixture is written here rather than taken from the repo's own history: a calibration
   whose input is the tree it lives in reads its own fixtures, and this one has to survive the
   day these commits fall out of the lookback window. */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'norevert.mjs');
const results = [];
const ok = (name, cond, note) => {
  results.push({ name, pass: !!cond, note });
  console.log((cond ? '  ok   ' : '  FAIL ') + name + (note ? '  — ' + note : ''));
};

const dir = mkdtempSync(join(tmpdir(), 'cal-norevert-'));
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const g = (...a) => sh('git', a);
const write = (f, s) => writeFileSync(join(dir, f), s);
const runGate = () => execFileSync('node', [GATE], { cwd: dir, encoding: 'utf8', env: { ...process.env, BSI_ROOT: dir } });

/* THE FIXTURE. OLD is what the file said; NEW is the commit that replaced it. Both blocks are
   comfortably over the two-line floor in either direction, which is what the gate requires. */
const OLD = ['function greeting() {', '  var word = "Good to see you";', '  var cls = "hero-inner";',
             '  var photo = "hero-craftnight.jpg";', '  var alt = "students at a craft night";', '  return word;', '}'];
const NEW = ['function greeting() {', '  var hour = new Date().getHours();', '  var word = hour < 12 ? "Good Morning" : "Good Evening";',
             '  var cls = "overcard";', '  var photo = "hero-hub.jpg";', '  var alt = "the counter in the hub";', '  return word;', '}'];
const TAIL = ['', 'function untouched() {', '  return "this never changes";', '}', ''];

const file = 'src/page.js';
const body = (block) => block.concat(TAIL).join('\n');

try {
  g('init', '-q', '.');
  g('config', 'user.email', 'cal@local'); g('config', 'user.name', 'cal');
  sh('mkdir', ['-p', join(dir, 'src')]);
  write(file, body(OLD)); g('add', '-A'); g('commit', '-qm', 'the page as it was');
  write(file, body(NEW)); g('add', '-A'); g('commit', '-qm', 'the refresh that must not be lost');
  const refresh = g('rev-parse', '--short', 'HEAD').trim();

  /* 1 — POSITIVE. The stale copy: exactly what a session that packaged the repo before the
     refresh landed would hand back. */
  write(file, body(OLD));
  let out = runGate();
  /* THE NOTE MUST NOT QUOTE THE GATE'S TALLY. ops/audit.mjs decides this file's own verdict by
     matching "N P0" anywhere in its stdout, so echoing the gate's findings line here would make a
     passing calibration report itself as blocking — which it did, the first time this was run. */
  ok('a stale copy is caught', /P0/.test(out) && out.includes(file), 'the gate went red on the file');
  ok('...and it names the commit that would be lost', out.includes(refresh), refresh);
  ok('...and it shows a line that goes and a line that comes back', /gone {2}−/.test(out) && /back {2}\+/.test(out));

  /* 2 — NEGATIVE. An ordinary edit on the current file. */
  g('checkout', '-q', 'HEAD', '--', '.');
  write(file, body(NEW) + '\nfunction added() { return "new work"; }\n');
  out = runGate();
  ok('a genuine new edit is not reported', /no findings/.test(out), 'the gate stayed quiet');

  /* 3 — NEGATIVE. The refresh deleted on purpose. Half the signature, and only half. */
  g('checkout', '-q', 'HEAD', '--', '.');
  write(file, TAIL.join('\n'));
  out = runGate();
  ok('a deliberate deletion is not reported', /no findings/.test(out), 'the gate stayed quiet');

  /* 4 — NEGATIVE. The refresh rewritten into something else. */
  g('checkout', '-q', 'HEAD', '--', '.');
  write(file, ['function greeting() {', '  var word = "Something else entirely";',
               '  var cls = "brand-new-thing";', '  var photo = "hero-newphoto.jpg";',
               '  var alt = "a photograph nobody has seen";', '  return word;', '}'].concat(TAIL).join('\n'));
  out = runGate();
  ok('a deliberate rewrite is not reported', /no findings/.test(out), 'the gate stayed quiet');

  /* 5 — THE OTHER FAILURE MODE. A gate that cannot answer must not read as an answer. */
  const bare = mkdtempSync(join(tmpdir(), 'cal-norevert-nogit-'));
  const noGit = execFileSync('node', [GATE], { cwd: bare, encoding: 'utf8', env: { ...process.env, BSI_ROOT: bare } });
  ok('with no git directory it prints NO findings line, so it reads as DID NOT RUN',
     !/findings/.test(noGit), 'it says it cannot run, and prints no tally');
  rmSync(bare, { recursive: true, force: true });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const bad = results.filter(r => !r.pass);
console.log('\n' + (results.length - bad.length) + '/' + results.length + ' passed');
console.log(bad.length ? bad.length + ' findings — ' + bad.length + ' P0' : 'no findings');
if (bad.length) { console.log('\nFINDINGS:'); bad.forEach(r => console.log('  - ' + r.name)); }
