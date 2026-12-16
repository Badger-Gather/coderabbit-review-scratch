/* COMMIT SCOPE — what is this session actually allowed to commit?

   Written 15 August 2026 alongside gates/norevert.mjs, for the other half of the same
   incident. The Home commit was not lost because the `git add` line was too broad — that line
   named eight files and every one of them was correct. It was lost because the whole repo had
   been copied back onto the laptop from a session container, so files nobody had edited were
   quietly overwritten with older copies of themselves, and the next commit picked them up.

   So the rule this enforces is not "add fewer files". It is:

     COPY BACK ONLY WHAT YOU CHANGED, AND COMMIT ONLY WHAT YOU MEANT TO CHANGE.

   Run it on the laptop, where .git is, before staging anything:

     node ops/commit_scope.mjs --snapshot            # FIRST, before you write anything back
     node ops/commit_scope.mjs                       # what differs, and what to add
     node ops/commit_scope.mjs --before repo/assets/js/app.js gates/registry.mjs
                                                     # ...and check it against what you meant

   The second form is the one worth typing. Name the files the session set out to change, and
   anything else that came back different is reported as an UNEXPECTED difference — which is
   exactly what a whole-repo copy-back looks like from here, and exactly what nothing was
   watching for before.

   It never stages, never commits and never pushes. It prints the line for Nicholas to run. */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scan } from '../gates/norevert.mjs';

const ROOT = process.env.BSI_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a],
  { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] });

/* REBUILT, NOT EDITED. These change on every fold OR BUILD whether or not anybody touched
   them, so they are never an "unexpected" difference — but they DO belong in the commit,
   because the site serves them. They are listed separately so the two kinds of change stay
   legible.

   THE FIVE FROM THE BUILD WERE MISSING UNTIL 16 SEPTEMBER 2026 — DEP-5. `ops/build_public.mjs`
   rewrites netlify/lib/builtin-{training,content,admintext,homecards,notice}.mjs on every run,
   and docs/BUILD-AND-DEPLOY.md tells a session to run that build after editing a module. With
   those five absent from this list, a session that edited repo/modules/training.json and ran
   the build was told the derived file was an UNEXPECTED difference and handed
   `git checkout -- netlify/lib/builtin-training.mjs` — throwing away a correct derivation and
   committing the source without it. The consequence is the one gates/drift.mjs already
   describes: a section added to the training and not derived completes the requirement one
   section early, for ever; a section removed and not derived can never be completed at all.
   Every one of those failures is silent — the file parses, the action returns ok, and the
   wrong thing is served. gates/drift.mjs now refuses to let this list fall behind the build
   again: it reads the build's own writeFileSync targets and this array, and reports any path
   the build writes that nothing here matches.

   AND THE OTHER TWO, 16 SEPTEMBER 2026 — the same defect, two files over. There are SEVEN
   generated files under netlify/lib, not five: `builtin-modules.mjs` and `builtin-lists.mjs`
   are written by `netlify/lib/derive-builtin-modules.mjs` and `derive-builtin-lists.mjs`, which
   `npm run build` deliberately does not call (CLAUDE.md rule 1 says so, and derive-builtin-
   modules.mjs's own header records it as owed). Naming only the build's five left the two
   derived ones reporting exactly the failure DEP-5 describes. Reproduced on this tree: append a
   section to repo/modules/compliance.json, run derive-builtin-modules.mjs, and this tool put
   netlify/lib/builtin-modules.mjs under UNEXPECTED with `git checkout --` beside it and left it
   off the add line. Same for contacts.json and builtin-lists.mjs.

   `preview/*.html` IS GONE, and it was dead rather than wrong. .gitignore:38 ignores it, so it
   can never appear in `git diff --name-only HEAD` and the entry matched nothing. An entry that
   cannot fire reads as cover it does not give. */
const REBUILT = [
  /^repo\/assets\/js\/copy-index\.js$/,
  /^repo\/assets\/js\/copy-text\.js$/,
  /^repo\/assets\/js\/img-manifest\.js$/,
  /^repo\/modules\/resources\.json$/,
  /^netlify\/lib\/builtin-(training|content|admintext|homecards|notice|modules|lists|resources|copy|vocabulary)\.mjs$/,
];

/* NEVER COMMITTED, whatever git thinks. Working scratch, session transfer, screenshots. */
const NEVER = [/^_xfer\//, /^_p\.tgz$/, /^shots.*\//, /^out\//, /^\.DS_Store$/, /^node_modules\//];

const intended = process.argv.slice(2).filter(a => !a.startsWith('--'));

/* THE ONE HOLE EVERYTHING ELSE HAS, AND THE ONLY THING THAT CLOSES IT.
   Every check here and in norevert.mjs compares against HEAD. So if another session had
   uncommitted work on disk and your write-back flattened that file back to HEAD's version, the
   file simply stops being different — it drops out of every list, silently, and their work is
   gone with no record anywhere. Measured 15 Aug 2026: the file vanished from this tool's output
   entirely between the two runs. There is no way to detect it afterwards, because the evidence
   IS the difference that was destroyed.

   So take the snapshot BEFORE writing anything back:

     node ops/commit_scope.mjs --snapshot           writes _xfer/.scope-before.txt
     ...write your files back...
     node ops/commit_scope.mjs --before <your files>

   --before reads that snapshot and reports any file that WAS different and is now identical to
   HEAD. That file is somebody's work you overwrote. */
const SNAP = join(ROOT, '_xfer/.scope-before.txt');

if (process.argv.includes('--snapshot')) {
  /* -uall, NOT plain --porcelain. Without it git collapses an untracked directory to one entry
     with a trailing slash — `?? docs/directorates/` — while the after-state reads FILES from
     `git ls-files --others`. The directory then has no match on the second run and is reported as
     overwritten work that was never touched. Caught on the first real run, 15 Aug 2026: one
     directory, one false P0. The negative case this owes: an untracked folder with files in it,
     which must stay quiet. */
  const now = git('status', '--porcelain', '-uall').split('\n').filter(Boolean);
  mkdirSync(dirname(SNAP), { recursive: true });
  writeFileSync(SNAP, now.join('\n') + '\n', 'utf8');
  console.log(`commit scope — snapshot taken: ${now.length} file${now.length === 1 ? '' : 's'} on disk differ from what is committed.`);
  console.log(`Written to _xfer/.scope-before.txt. Write your files back, then run this again with --before.`);
  console.log('no findings');
  process.exit(0);
}

let changed;
try {
  changed = git('diff', '--name-only', 'HEAD').split('\n').filter(Boolean);
} catch {
  console.log('commit-scope — SKIPPED, no git directory here. Run it on the laptop, not in the session container.');
  console.log('no findings');
  process.exit(0);
}
const untracked = git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean);

const keep = f => !NEVER.some(rx => rx.test(f));
const isRebuilt = f => REBUILT.some(rx => rx.test(f));

const edited = changed.filter(keep).filter(f => !isRebuilt(f));
const rebuilt = changed.filter(keep).filter(isRebuilt);
const newFiles = untracked.filter(keep);

/* The revert check, on the same set. A file that only undoes older work is never in the
   add line — it is a repair to make first. */
const { findings } = scan({ mode: 'worktree' });
const reverting = new Set(findings.map(f => f.file));

/* WHAT WAS DIFFERENT BEFORE AND IS IDENTICAL NOW. Nothing else can see this. */
let flattened = [];
if (process.argv.includes('--before')) {
  if (!existsSync(SNAP)) {
    console.log('commit scope — NO SNAPSHOT. --before needs _xfer/.scope-before.txt, taken with --snapshot');
    console.log('BEFORE you write files back. Without it, work you overwrote cannot be detected at all.');
    console.log('1 findings — 1 P0');
    process.exit(0);
  }
  const wasDifferent = readFileSync(SNAP, 'utf8').split('\n').filter(Boolean)
    .map(l => l.slice(3).trim())
    .map(l => l.includes(' -> ') ? l.split(' -> ').pop().trim() : l)   /* a rename reads R old -> new */
    .map(l => l.replace(/^"(.*)"$/, '$1'))                              /* a path with a space is quoted */
    .filter(f => f && !f.endsWith('/') && !NEVER.some(rx => rx.test(f)));
  const isDifferent = new Set([...changed, ...untracked]);
  flattened = wasDifferent.filter(f => !isDifferent.has(f));
}

const unexpected = intended.length ? edited.filter(f => !intended.includes(f)) : [];
const missing = intended.filter(f => !edited.includes(f) && !newFiles.includes(f));

const line = (label, list) => {
  console.log(`\n${label}  (${list.length})`);
  if (!list.length) console.log('   —');
  else list.forEach(f => console.log('   ' + f + (reverting.has(f) ? '   ← UNDOES WORK ALREADY ON MAIN' : '')));
};

console.log('commit scope — what differs from what is already published');
line('edited by hand', edited);
line('rebuilt by the fold', rebuilt);
line('new files', newFiles);
if (flattened.length) {
  line('OVERWRITTEN — was different before you wrote back, is identical to the published version now', flattened);
  console.log('   ^ that is somebody else\'s uncommitted work, destroyed. Recover it from their session, not from git.');
}
if (intended.length) {
  line('UNEXPECTED — different, but this session did not set out to change it', unexpected);
  line('MISSING — named on the command line but not actually different', missing);
}

const blocked = [...reverting, ...flattened];
const addable = [...edited, ...rebuilt, ...newFiles].filter(f => !reverting.has(f));

console.log('');
if (blocked.length) {
  console.log('REFUSED — do not stage anything yet.');
  for (const f of reverting) {
    console.log(`   ${f} is an older copy of a file that has moved on. Rebase it first:`);
    console.log(`     git show HEAD:${f} > ${f}   # then re-apply this session's edit`);
  }
  /* A DIFFERENT REMEDY, and saying "rebase it" here would be a lie. git never held this work,
     so nothing in git can bring it back. The only copy is in the session that wrote it. */
  for (const f of flattened) {
    console.log(`   ${f} held uncommitted work before you wrote back, and is now identical to the`);
    console.log(`     published version. git cannot recover it — it was never committed. Ask the`);
    console.log(`     session that was editing it for its copy before you go any further.`);
  }
} else if (unexpected.length) {
  console.log('CHECK THIS FIRST — files came back different that this session never set out to change.');
  console.log('That is what a whole-repo copy-back looks like. Restore the ones you did not mean to touch:');
  unexpected.forEach(f => console.log(`     git checkout -- ${f}`));
  console.log('\nThen the add line is:');
  console.log('  git add ' + intended.concat(rebuilt).map(q => `'${q}'`).join(' '));
} else {
  console.log('The add line, and nothing wider than this:');
  console.log('  git add ' + addable.map(q => `'${q}'`).join(' '));
}

console.log('');
console.log((blocked.length || unexpected.length)
  ? `${blocked.length + unexpected.length} findings — ${blocked.length} P0, ${unexpected.length} P1`
  : 'no findings');
