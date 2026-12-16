/* NO REVERT — does this change undo work that is already on main?

   Written 15 August 2026, after a session committed a copy of repo/assets/js/app.js it had
   taken before another session's Home commit landed. Nothing was malicious and nothing was
   sloppy: the file list on the `git add` line was correct, the diff looked like an ordinary
   edit, and every check was green. The Home welcome banner simply stopped existing, because
   the committed file had never contained it.

   WHY GIT CANNOT SEE THIS ITSELF. This build is edited outside the working tree — the repo is
   tarred to a session container, edited there, and copied back. Git is handed a finished file
   with no ancestry, so a stale copy and a deliberate rewrite are the same event to it. There
   is no merge, so there is no conflict.

   THE SIGNATURE, and it is the whole idea. A deliberate rewrite DELETES lines. A stale copy
   deletes the new lines AND brings back, character for character, the exact old lines those
   new lines had replaced. Only one of those two things can happen by accident. This gate
   looks for both halves at once, so a rewrite is quiet and a stale copy is loud.

   Both halves are required, and that is what keeps it honest: dropping new lines alone is a
   legitimate deletion, and re-adding an old string alone is a legitimate revert somebody
   meant. Neither is reported.

   WHAT THIS IS NOT, said here because the name invites the mistake and the tree had made it
   (EDIT-3, 16 September 2026): this is a SOURCE-CONTROL gate about a commit, and it is not the
   guard for the C5 reverting-text defect, where one director's SAVE reverts another's — it
   never opens a browser, never reads the store, knows nothing about a save, and in a session
   container with no .git directory it cannot run at all. That defect's probe is
   ops/p24_listrevert.mjs.

   Run it as a check:      node gates/norevert.mjs            (working tree against HEAD)
                           node gates/norevert.mjs --staged   (the index, what a commit will carry)
                           node gates/norevert.mjs --range=A..B
   It prints a findings line, and exits 0 like every other gate in this package — the caller
   reads stdout, never the exit code (CHECKS.md). The pre-commit hook is the exception: it is
   not a reporter, it is a stop, and it exits 1 on a P0. */

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.env.BSI_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');

/* HOW FAR BACK TO LOOK. Twelve commits is several days of this build's cadence and covers
   every stale-copy incident it has had. A window, not a full history walk, because the cost
   is one `git show` per commit per changed file. */
const LOOKBACK = Number(process.env.BSI_NOREVERT_LOOKBACK || 12);

/* HOW MANY LINES MAKE IT REAL. Both halves must clear this. Two is the floor a one-field
   revert needs — the incident this was written for reverted four registry lines — and it is
   the number the calibration is run against. A single line moving in both directions is
   ordinary editing and is not reported. */
const MIN = Number(process.env.BSI_NOREVERT_MIN || 2);

/* WHAT IS NEVER CHECKED. Generated files are rewritten wholesale from their sources every
   fold, so their lines legitimately appear and disappear together; checking them would report
   the generator. The source that feeds them IS checked, which is where a stale copy shows. */
const GENERATED = [
  /^repo\/assets\/js\/copy-index\.js$/,
  /* the whole wording of the strings the copy index cuts, written beside it by the same fold (EDIT-SEARCH) */
  /^repo\/assets\/js\/copy-text\.js$/,
  /^repo\/assets\/js\/img-manifest\.js$/,
  /* MAP.md JOINS THEM, 2 October 2026, and it is the same case rather than a new carve-out:
     tools/make_map.py rewrites it wholesale from `git ls-files` and the import graph, so its
     lines move in both directions on every regeneration. It was absent from this list only
     because nobody had met the case.
     MEASURED, NOT ARGUED. On the staff-goals port this gate raised a P0 saying MAP.md undid
     694315b — "5 lines that commit added are gone, and 3 it deleted are back" — and all three
     signals were arithmetic:
       · `| super | super admin only | 28 |` went back to 29 because adminSetGoalsSettings is a
         new super action, and 694315b happened to have taken it from 29 to 28.
       · `store.mjs | 10 |` went back to 11 because netlify/actions/goals.mjs imports it, and
         694315b happened to have taken it from 11 to 10.
       · `merge.mjs | 3 |` disappeared because that table is capped at ten rows and sorted by
         count then path (tools/make_map.py), and evteam.mjs arriving at 3 sorts ahead of it.
     A generated file cannot distinguish "the same number for a different reason" from a revert,
     which is exactly what the sentence above this list already says. The SOURCES those figures
     come from — the router's action table, every import line — are checked, which is where a
     stale copy would actually show. */
  /^MAP\.md$/,
  /^MAP\.html$/,
  /^preview\/.*\.html$/,
  /^public\//,
  /^out\//,
  /^shots.*\//,
  /^node_modules\//,
  /\.(png|jpg|jpeg|gif|webp|woff2?|ico|pdf|xlsx|zip|tgz)$/i,
];

const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', maxBuffer: 1 << 30 });
/* stdio 'pipe' on stderr as well: asking for the parent of a root commit is a normal part of
   walking back through history, and git's fatal line for it is not this gate's finding. */
const gitQuiet = (...a) => { try { return execFileSync('git', ['-C', ROOT, ...a],
  { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

/* Blank lines and pure punctuation carry no identity — a `}` returning is not a revival.
   Compare on the stripped line so an indentation change does not read as a rewrite. */
const meaningful = (l) => { const t = l.trim(); return t.length > 3 && /[A-Za-z0-9]/.test(t); };
const lineset = (text) => new Set(String(text).split('\n').map(l => l.trim()).filter(meaningful));

function report(findings, changed, mode) {
  console.log(`no-revert — ${changed.length} changed file${changed.length === 1 ? '' : 's'} (${mode}), lookback ${LOOKBACK} commits`);
  for (const f of findings) {
    console.log(`\n  P0  ${f.file} is a stale copy — it undoes ${f.commit} "${f.subject}"`);
    console.log(`      ${f.dropped.length} line${f.dropped.length === 1 ? '' : 's'} that commit added are gone, and ${f.revived.length} it deleted are back.`);
    for (const l of f.dropped.slice(0, 4)) console.log(`      gone  − ${l.slice(0, 96)}`);
    for (const l of f.revived.slice(0, 4)) console.log(`      back  + ${l.slice(0, 96)}`);
    console.log(`      Take the current file (git show HEAD:${f.file}) and re-apply your edit to it.`);
  }
  console.log('');
  console.log(findings.length ? `${findings.length} findings — ${findings.length} P0` : 'no findings');
  return findings;
}

export function scan({ mode = 'worktree', range = null } = {}) {
  if (!gitQuiet('rev-parse', '--git-dir')) {
    /* NO FINDINGS LINE HERE, DELIBERATELY. There is no .git in the session container, so this
       gate cannot answer its question there — and a check that cannot answer must not read as
       an answer. Printing "no findings" would make it green in exactly the place it is blind.
       Without the tally, ops/audit.mjs reports it as DID NOT RUN under its own name, which is
       the truth. The enforcement lives in .githooks/pre-commit, on the laptop, where git is. */
    console.log('no-revert — cannot run here: there is no git directory in the session container.');
    console.log('It runs on the laptop, and .githooks/pre-commit runs it on every commit.');
    return { findings: [], skipped: 'no git directory' };
  }

  let changed, contentOf;
  if (range) {
    const [, b] = range.split('..');
    changed = git('diff', '--name-only', range).split('\n').filter(Boolean);
    contentOf = (f) => gitQuiet('show', `${b || 'HEAD'}:${f}`) ?? '';
  } else if (mode === 'staged') {
    changed = git('diff', '--cached', '--name-only').split('\n').filter(Boolean);
    contentOf = (f) => gitQuiet('show', `:${f}`) ?? '';
  } else {
    changed = git('diff', '--name-only', 'HEAD').split('\n').filter(Boolean);
    contentOf = (f) => { try { return execFileSync('cat', [join(ROOT, f)], { encoding: 'utf8', maxBuffer: 1 << 30 }); } catch { return ''; } };
  }

  const base = range ? (range.split('..')[0] || 'HEAD') : 'HEAD';
  changed = changed.filter(f => !GENERATED.some(rx => rx.test(f)));

  const findings = [];
  for (const file of changed) {
    const W = lineset(contentOf(file));
    if (!W.size) continue;                                   /* deleted or binary — not this gate's question */
    const H = lineset(gitQuiet('show', `${base}:${file}`) ?? '');
    if (!H.size) continue;                                   /* new file — nothing to revert */

    /* Every commit in the window that touched this file, newest first. */
    const commits = (gitQuiet('log', `-${LOOKBACK}`, '--format=%h|%s', base, '--', file) ?? '')
      .split('\n').filter(Boolean).map(l => { const i = l.indexOf('|'); return { h: l.slice(0, i), s: l.slice(i + 1) }; });

    for (const c of commits) {
      const cur = lineset(gitQuiet('show', `${c.h}:${file}`) ?? '');
      const par = lineset(gitQuiet('show', `${c.h}~1:${file}`) ?? '');
      if (!cur.size || !par.size) continue;

      /* What that commit contributed and what it took away — and only the parts that still
         stand in HEAD, so a later commit that already undid something is not counted twice. */
      const addedStillStanding = [...cur].filter(l => !par.has(l) && H.has(l));
      const removedStillGone   = [...par].filter(l => !cur.has(l) && !H.has(l));

      const dropped = addedStillStanding.filter(l => !W.has(l));
      const revived = removedStillGone.filter(l => W.has(l));

      if (dropped.length >= MIN && revived.length >= MIN) {
        findings.push({ file, commit: c.h, subject: c.s, dropped, revived });
        break;                                               /* name the newest one it undoes; that is the one to rebase on */
      }
    }
  }
  return { findings, changed };
}

/* RUN DIRECTLY? — and NOT `import.meta.url === 'file://' + process.argv[1]`, which is the
   idiom everywhere and is wrong here. This project lives under "Badger Supports (2)", and a
   file URL percent-encodes the space, so the two strings never match and the whole command-line
   half of this file silently does nothing. It passed in the session container, whose path has
   no spaces, and printed not one character on the laptop. pathToFileURL does the encoding. */
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (n) => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').split('=')[1] || null;
  const mode = process.argv.includes('--staged') ? 'staged' : 'worktree';
  const range = arg('range');
  const r = scan({ mode, range });
  if (r.skipped) process.exit(0);
  report(r.findings, r.changed, range || mode);
}
