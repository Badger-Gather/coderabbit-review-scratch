/* gates/_calfp.mjs - what a calibration's answer actually depends on.
   =============================================================================
   MEASURED 25 August 2026: the calibrations are 1,306 s of a 2,784 s audit pass - 47% - and
   every one of them is recomputed in full on every run. But a calibration answers one question
   about a CHECK'S SOURCE: break this, does the check notice, under the right name? That answer
   cannot move while the check, the calibration and the break all sit still, and none of them
   moves on a session that does not edit the harness.

   The precedent is not speculative. Google made mutation testing affordable across their
   codebase by narrowing WHEN it runs rather than making it faster - one mutant per line, only
   on covered lines, suppressed where a mutant cannot be productive - and measured 70% of
   high-priority bugs coupled to a live mutant. The general name is test impact analysis.

   THE FINGERPRINT IS FOUR THINGS, and the fourth is what makes it safe:

     1. the calibration's own source
     2. the source of the check it calibrates
     3. for every literal break the calibration makes, the TARGET FILE, the ANCHOR TEXT, and
        HOW MANY TIMES that anchor appears - not the target file's whole hash. A change
        elsewhere in a 1.8 MB app.js does not move the answer; a change to the anchor does,
        and so does an anchor appearing twice where it appeared once.
     4. THE CHECK'S OWN CLEAN-TREE TALLY FROM THE SAME PASS. This closes the hole this
        project found on 25 August: cal_honest's H6 case reported "THE CLEAN TREE ALREADY
        SAYS THIS, so the case proves nothing" - the gate was not silent about its subject,
        so the delta was unprovable. Nothing in 1-3 can see that. The gate's tally can, it
        costs nothing because the gate runs in the same pass anyway, and it is exactly the
        signal that says "what this calibration measures has moved".

   IT FAILS CLOSED. A calibration whose breaks are not literal string substitutions - it builds
   them programmatically - returns `cacheable: false` and is never skipped, whatever else
   matches. Five of the sixteen are in that class today. Being unable to describe a
   calibration's inputs is a reason to run it, never a reason to assume it is unchanged.

   Run nothing here - it is a reader. */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, relative } from 'node:path';

const sha = s => createHash('sha256').update(s).digest('hex').slice(0, 16);

/* The literal breaks a calibration makes. Two shapes cover eleven of the sixteen:
     editText(TARGET, 'anchor', ...)        and        src.replace('anchor', ...)
   Anything else leaves the set empty, which makes the calibration uncacheable - see above. */
function anchorsOf(src) {
  const out = new Set();
  for (const m of src.matchAll(/editText\(\s*[A-Z_]+\s*,\s*(['"`])([\s\S]{3,200}?)\1/g)) out.add(m[2]);
  for (const m of src.matchAll(/\.replace\(\s*(['"])([\s\S]{3,200}?)\1\s*,/g)) out.add(m[2]);
  /* A third shape, and the one that made this reader cry wolf (GATES-5, measured
     12 November 2026): a calibration that keeps its breaks in a declared CASES or BREAKS
     table and applies them through variables (`original.replace(from, to)`). The two
     passes above then see only incidental literals — cal_placeholders yielded exactly
     one, found it in no target, and this file reported "none of its anchors was found"
     about a calibration that catches 8/8. The table's literals are the breaks: the
     `from` strings are found in the targets and counted like any other anchor, and the
     names and `to` strings, which are found nowhere, cost nothing. Bracket-counted from
     the declaration, because a table of breaks contains brackets inside its strings. */
  for (const d of src.matchAll(/(?:const|let|var)\s+(?:CASES|BREAKS)\s*=\s*\[/g)) {
    let depth = 0, end = -1;
    for (let i = d.index + d[0].length - 1; i < src.length; i++) {
      if (src[i] === '[') depth++;
      else if (src[i] === ']' && --depth === 0) { end = i; break; }
    }
    if (end === -1) continue;
    const table = src.slice(d.index, end + 1);
    for (const m of table.matchAll(/(['"`])((?:\\.|(?!\1)[\s\S]){8,400}?)\1/g)) out.add(m[2]);
    /* And a table may hold its anchor by name: cal_coverage declares
       `const ANCHOR = 'function ovText(key) {'` and every case's from is the identifier.
       The literal exists in the target; only the indirection hid it. */
    for (const idm of table.matchAll(/\b([A-Z][A-Z0-9_]{2,})\b/g)) {
      const decl = new RegExp(`(?:const|let|var)\\s+${idm[1]}\\s*=\\s*(['"\`])((?:\\\\.|(?!\\1)[\\s\\S]){3,400}?)\\1`).exec(src);
      if (decl) out.add(decl[2]);
    }
  }
  return [...out];
}

/* The files a calibration names that actually exist. Conservative on purpose: a path we cannot
   resolve is simply not watched, and a calibration with no resolvable target is uncacheable. */
function targetsOf(root, src) {
  const out = new Set();
  for (const m of src.matchAll(/['"`]([A-Za-z0-9_./@-]+\.(?:mjs|js|json|html|css|py|md))['"`]/g)) {
    /* A path built as ROOT + '/repo/…' carries a leading slash, which resolve() treats as
       absolute and never lands in the tree (GATES-5's other half: cal_placeholders names
       both its files that way, so no target resolved and every anchor read as vanished).
       The stripped form is the same name, relative. */
    const bare = m[1].replace(/^\//, '');
    for (const cand of [m[1], bare, 'gates/' + bare, 'ops/' + bare, 'repo/' + bare, 'netlify/' + bare]) {
      const abs = resolve(root, cand);
      if (existsSync(abs) && statSync(abs).isFile()) { out.add(relative(root, abs)); break; }
    }
  }
  return [...out];
}

export function fingerprint(root, calId, gateTally) {
  const calFile = join(root, 'gates', calId + '.mjs');
  const gateId = calId.replace(/^cal_/, '');
  const gateFile = join(root, 'gates', gateId + '.mjs');
  if (!existsSync(calFile)) return { id: calId, cacheable: false, why: 'the calibration file is not there' };

  const calSrc = readFileSync(calFile, 'utf8');
  const anchors = anchorsOf(calSrc);
  if (!anchors.length)
    return { id: calId, cacheable: false, why: 'its breaks are not literal substitutions, so nothing here can describe what it depends on' };

  const targets = targetsOf(root, calSrc);
  /* anchor presence, counted, in every file this calibration names */
  const seen = [];
  for (const t of targets) {
    let body;
    try { body = readFileSync(join(root, t), 'utf8'); } catch { continue; }
    for (const a of anchors) {
      const n = body.split(a).length - 1;
      if (n) seen.push(t + ' ' + sha(a) + ' ' + n);
    }
  }
  if (!seen.length)
    return { id: calId, cacheable: false, why: 'none of its anchors was found in any file it names - the tree has moved under it' };

  const gateHash = existsSync(gateFile) ? sha(readFileSync(gateFile, 'utf8')) : 'absent';
  const tally = gateTally == null ? 'not-run' : String(gateTally);
  return {
    id: calId,
    cacheable: true,
    calHash: sha(calSrc),
    gateHash,
    gateTally: tally,
    anchors: seen.length,
    files: targets.length,
    key: sha([sha(calSrc), gateHash, tally, seen.sort().join('')].join('')),
  };
}
