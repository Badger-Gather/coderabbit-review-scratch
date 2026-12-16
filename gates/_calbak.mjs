/* gates/_calbak.mjs — the marker a calibration leaves on a file it has broken on purpose.
   =============================================================================
   TEST-003, 3 September 2026, and it exists because of a measured incident rather than a worry.
   `node ops/audit.mjs` on the batch-3 tip killed four calibrations at the six-minute source
   timeout — cal_editable, cal_integrity, cal_roundtrip, cal_rules — with SIGKILL, which no
   handler catches, and left FOUR TRACKED FILES BROKEN in the working tree:

     M gates/editable.mjs          (a duplicate line)
     M repo/assets/js/app.js       (two breaks, from two different calibrations)
     M repo/modules/compliance.json ("Under review F16 risk-high" in a member-facing section)
     M repo/modules/registry.json  (a module pointed at modules/nope.json)

   Three of the four had a `.calbak` beside them and one did not. The one that did not is the
   whole argument for this file: cal_rules restores from /tmp and traps SIGINT, SIGTERM and
   SIGHUP, and SIGKILL is none of those, so its breaks were the ones nothing could put back.

   THREE THINGS, AND EACH ONE CLOSES A DIFFERENT HALF OF THAT.

   1. `backup()` writes the pristine copy BESIDE THE FILE, not into /tmp. A copy in the working
      tree is a copy the next person can see, `git status` can list, and a runner can find
      without being told which calibration wrote it.

   2. `backup()` REFUSES IF A MARKER IS ALREADY THERE. app.js came back carrying two breaks from
      two calibrations that were running at the same time in the same lane, and the second one's
      `.calbak` therefore held the FIRST one's break as its "pristine" copy — so restoring it
      reinstated a break. A calibration that silently baselines somebody else's break is worse
      than one that does not run: it reports CAUGHT for a finding nobody caused. cal_rules had
      already worked this out for itself and refuses a dirty start; this is that rule, for every
      file every calibration touches.

   3. `repair()` is what `--repair` runs, and what ops/audit.mjs now runs for a check it kills.

   AND THE RUNNERS REFUSE TO START WHILE A MARKER EXISTS (`markers()` below). A marker means a
   source file on disk is a deliberate break, so every number taken while one is there is a
   number about a tree nobody meant to measure.
*/

import { readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync, statSync } from 'fs';
import { join, relative } from 'path';

export const MARK = '.calbak';

/* Take the pristine copy. Returns the file, or throws — a calibration that cannot take a safe
   backup must stop before it writes, not after. */
export function backup(file) {
  if (existsSync(file + MARK)) {
    throw new Error(
      'REFUSING TO BREAK ' + file + ' — ' + file + MARK + ' is already there.\n' +
      'Another calibration is holding this file, or one was killed part-way and left its break on\n' +
      'disk. Backing up now would capture THAT break as the pristine copy and every restore after\n' +
      'it would reinstate it. Run the owning calibration with --repair, or restore the file from\n' +
      'git and delete the marker, then try again.');
  }
  writeFileSync(file + MARK, readFileSync(file, 'utf8'));
  /* A CALIBRATION THAT IS HOLDING THE TREE IS ALLOWED TO SPAWN A RUNNER, and this is how the
     runners can tell. The refusal below exists to stop somebody ACCIDENTALLY measuring a tree a
     killed run left broken; a calibration invoking ops/audit.mjs or a gate as part of its own
     break is doing the opposite of accidental — measuring the break is the point.
     Set on process.env, which every child inherits, so no calibration has to remember to pass
     it. And it is scoped exactly right by construction: when the calibration dies, the variable
     dies with it, so the next runner a PERSON starts sees the leftover marker and refuses.
     Found 3 September 2026 by gates/cal_honest.mjs, whose STRAY-ARG case runs `ops/audit.mjs T0`
     and expects the runner's own refusal — it got the marker refusal instead and reported the
     guard it was calibrating as MISSED. */
  process.env.BSI_CAL_ACTIVE = '1';
  return file;
}

/* Drop the marker WITHOUT restoring — for a calibration that has already put the file back its
   own way and only needs the "this file is broken" flag cleared. Safe to call twice. */
export function drop(file) {
  if (existsSync(file + MARK)) { unlinkSync(file + MARK); return true; }
  return false;
}

/* Put it back and drop the marker. Safe to call twice. */
export function restore(file) {
  if (existsSync(file + MARK)) {
    writeFileSync(file, readFileSync(file + MARK, 'utf8'));
    unlinkSync(file + MARK);
    return true;
  }
  return false;
}

/* `--repair`: every file this calibration can break, put back if it is still broken. Returns the
   ones it restored, so the caller can print a count rather than a promise. */
export function repair(files) {
  const done = [];
  for (const f of files) if (restore(f)) done.push(f);
  return done;
}

/* Every marker under the package, for the runners' refusal. Only the directories a calibration
   is allowed to patch are walked, so node_modules and public/ cost nothing. */
const LOOK = ['repo', 'gates', 'ops', 'netlify'];
export function markers(root) {
  /* See backup(): a calibration that is holding this tree right now has told its children so. */
  if (process.env.BSI_CAL_ACTIVE) return [];
  const out = [];
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const full = join(dir, name);
      let st;
      try { st = statSync(full); } catch { continue; }
      if (st.isDirectory()) { if (name !== 'node_modules') walk(full); }
      else if (name.endsWith(MARK)) out.push(relative(root, full));
    }
  };
  for (const d of LOOK) walk(join(root, d));
  return out.sort();
}

/* The sentence both runners print. One wording, so the two cannot drift. */
export function refusal(found) {
  return '\n' + found.length + ' calibration marker' + (found.length === 1 ? '' : 's') +
    ' ' + (found.length === 1 ? 'is' : 'are') + ' on disk, which means a source file in this tree is\n' +
    'a deliberate break somebody left behind:\n' +
    found.map((f) => '  ' + f).join('\n') +
    '\n\nRefusing to run. Every number taken now would be a number about a tree nobody meant to\n' +
    'measure. Restore each one — the calibration that owns it takes --repair — and run again:\n' +
    found.map((f) => '  cp ' + f + ' ' + f.slice(0, -MARK.length) + ' && rm ' + f).join('\n') + '\n';
}
