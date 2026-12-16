/* CALIBRATION — gates/editable.mjs
   A check that has never failed is not evidence.

   Two of the five cases break the GATE'S OWN declared tables rather than the build, and
   that is deliberate. editable.mjs decides what counts as a defect from three hand-written
   lists (OWNED, CHROME, STAMPABLE); if those lists were wrong the gate would report a clean
   build with total confidence, which is the exact failure the whole phase exists to stop.
   Case 4 removes an owner and requires the region to be reported as unowned. Case 5 adds a
   selector that matches nothing and requires the gate to say so instead of passing.

   Cases 1 and 2 are INVERTED — they FIX the build and require the finding to disappear.
   That direction is what proves Phase 4's block stamps and Phase 6's links editor will
   actually be recognised as fixes rather than the gate simply always firing.

   Read STDOUT, never the exit code.
   Run: node gates/cal_editable.mjs      (six cases; the summary counts only the CAUGHT
   ones, and a SKIP or a MISSED takes the run red). CAL_FROM / CAL_TO slice it.
   --repair restores any file left broken by a run killed part-way.                       */
import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';

const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const APP = join(REPO, 'assets/js/app.js');
const CSS = join(REPO, 'assets/css/intranet.css');
const GATE = join(ROOT, 'gates/editable.mjs');

/* The link row's emitter, as it is TODAY. It has moved once already: Phase 4 added the
   block stamp, the two cases below went on matching a string the build no longer produced,
   and both printed SKIP — which is not a pass and is not a failure, so it reads as neither.
   Two of this file's five cases had been testing nothing since Phase 4 while BUILD-STATE
   recorded 5/5. An anchor that can silently stop matching needs the emitter it anchors to
   named in one place, so repairing it is one edit rather than a hunt. */
/* MOVED AGAIN, 11 November 2026 (DEF-2): the link row became the .lk-tile, its loop
   variable is `it` not `l`, and the nostamp moved onto the tile's address line
   (.lk-tile-s) — both cases printed SKIP again until the two constants below were
   repointed at the emitter as tile() writes it now. */
const LINKROW_STAMP = ' data-block="link:\' + esc(it.id) + \'"';
const LINKROW_NOSTAMP = '<p class="lk-tile-s" data-nostamp>';
const fold = () => execFileSync('python3', [join(REPO, 'scripts/fold_preview.py'), REPO, join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html')], { stdio: 'pipe' });
const run = () => { try { return String(execFileSync(process.execPath, [GATE], { stdio: 'pipe', env: { ...process.env, BSI_ROOT: ROOT, EDITABLE_ALL: '1' } })); } catch (e) { return String(e.stdout || ''); } };

const CASES = [
  /* FLIPPED, and the reason is the rule about shelf life. This was inverted when link rows
     carried no block stamp: it ADDED one and required the finding to clear. Phase 4 added
     stamps to every repeating structure, so the defect it inverts no longer exists and an
     inverted case with nothing to invert passes on any build. It now removes the stamp and
     requires the gate to notice — which is what it is for. */
  /* REPOINTED AGAIN, 11 November 2026 (DEF-2). Wave H put the tiles inside a keyed
     container (`data-block-list="links:tiles"`), and the gate counts a tile as stamped
     by either its own stamp or its container's — so taking one tile's stamp alone can
     never fire this case any more, and it MISSED with the break applied. The break now
     takes both: the container's list stamp and the leaf tile's own. What it proves is
     unchanged — a link row with no stamp on either level is named by the gate. */
  { name: 'a link row loses its block stamp and the gate notices',
    file: APP,
    break: s => s.replace(' data-block-list="links:tiles"', '').replace(LINKROW_STAMP, ''),
    expect: /a link row carries no block stamp/ },

  /* STILL INVERTED, correctly: link rows are still inside a nostamp region and still
     reported unowned (21 runs today), so fixing it and requiring the finding to clear is a
     live test. Only the anchor moved. */
  { name: 'link rows come out of the nostamp region, and the unowned finding clears',
    file: APP, invert: true,
    break: s => s.replace(LINKROW_NOSTAMP, '<p class="lk-tile-s">'),
    expect: /text in \.lk-tile-s sit in a nostamp region with no editor/ },

  { name: 'a meaning-carrying colour literal is added to the stylesheet',
    file: CSS,
    break: s => '.st-calibration{color:#123456}\n' + s,
    expect: /#123456 in \.st-calibration/ },

  /* REPOINTED. This used to drop #ev-list from OWNED and require the events list to be
     reported unowned. Phase 7 took the blanket data-nostamp OFF #ev-list — the labels there
     are editable now and only the record keeps a nostamp — so there is no longer a nostamp
     region by that name to be unowned, and the case could never fire again. It now targets
     the initiatives card, which is the newest OWNED entry and the one whose owner is least
     obvious (the public page, then a re-transcription), so it is the entry most worth
     proving the table actually governs. */
  { name: 'the OWNED table loses the initiatives entries, and the region is reported as unowned',
    file: GATE, nofold: true,
    /* ALL the .init-* entries, not just .init-card. The first attempt removed .init-card
       alone and the case MISSED: .init-lede, .init-sec and the rest are still in the table
       and are more specific, so almost every run stayed owned by one of them and the finding
       never appeared. A case that removes one of several overlapping owners is not testing
       the table, it is testing the overlap. */
    break: s => s.replace(/^\s*\{ sel: '\.init-[^']*',[\s\S]*?\},?\n/gm, ''),
    expect: /text in \.init-(card|lede|sec) sit in a nostamp region with no editor/ },

  /* Added 28 July 2026 with the change that made CHROME apply to buttons as well as to text.
     Two cases, and the pair is the point: one proves the exception WORKS, the other proves it
     is not simply swallowing everything. A gate that stops reporting is indistinguishable
     from a gate that has been satisfied.
     REPAIRED, 11 November 2026 (DEF-2), and the case had TWO faults, not one. The
     expectation reached for the labels within 400 characters of the word btnlabel, written
     before the gate learned to print only its first eight labels and a count of the rest
     (31 July 2026). And the three labels it named - Animal supports, Therapy and
     counselling, LGBTQIA care - left the vocabulary when the finder was rebuilt: the card
     tag buttons this entry covered render from a needs list the current items no longer
     carry, so they render nothing, and the exception's live weight on the button side is
     two other controls. Measured on the day: the unbroken finding is 163 controls across
     93 labels; take '.rs-tags' out and it gains 'Confirm as Done' and 'Start'. The run
     above now prints every label (EDITABLE_ALL=1), and the expectation names those two,
     on the [btnlabel] finding's own line, which is the one line the gate prints them on. */
  /* REPOINTED, 10 December 2026 (F3, the V40 rework's recalibration). The 11 November
     repair's labels died the same death as the ones before them: measured on the day, the
     unbroken finding is 171 controls across 99 labels, and taking '.rs-tags' out gains
     NOTHING - the finder rebuild has since moved the tag buttons off the unkeyed-button
     path entirely, so the entry now carries no live weight on the button side and a case
     breaking it can catch nothing. The entry with live weight today is '.steps-rail':
     take it out and the finding gains the step positions '2' to '15' exactly (the rail's
     buttons are their positions, which is why the entry exists). The case now breaks
     '.steps-rail' and names two of those positions on the finding's own line. '.rs-tags'
     stays in CHROME for its text side; only this case moved. */
  { name: 'a control declared CHROME is not counted as a hardcoded label (must stay quiet about it)',
    file: GATE,
    break: s => s.replace("  '.steps-rail',", "  /* removed by calibration */"),
    expect: /\[btnlabel\][^\n]*\u00b7 (?:7|12)(?: \u00b7|$)/ },

  { name: 'a stampable selector that matches nothing is reported, not passed',
    file: GATE, nofold: true,
    break: s => s.replace("const STAMPABLE = [",
      "const STAMPABLE = [\n  { sel: '.definitely-not-a-real-class', what: 'a made-up structure' },"),
    expect: /the block-stamp check for a made-up structure matched nothing/ }
];

const FILES = [APP, CSS, GATE];
if (process.argv.includes('--repair')) {
  let n = 0;
  for (const f of FILES) if (existsSync(f + '.calbak')) { writeFileSync(f, readFileSync(f + '.calbak', 'utf8')); unlinkSync(f + '.calbak'); n++; }
  fold(); console.log('repaired ' + n + ' file(s) and refolded'); process.exit(0);
}

const FROM = Number(process.env.CAL_FROM || 0), TO = Number(process.env.CAL_TO || CASES.length);
const RUN = CASES.slice(FROM, TO);
let caught = 0;
for (const c of RUN) {
  const original = readFileSync(c.file, 'utf8');
  const broken = c.break(original);
  if (broken === original) { console.log('SKIP    ' + c.name + '  — anchor moved; the change could not be made'); continue; }
  writeFileSync(c.file + '.calbak', original);
  writeFileSync(c.file, broken);
  if (!c.nofold) fold();
  const out = run();
  writeFileSync(c.file, original);
  try { unlinkSync(c.file + '.calbak'); } catch (e) {}
  if (!c.nofold) fold();
  const hit = c.invert ? !c.expect.test(out) : c.expect.test(out);
  console.log((hit ? 'CAUGHT  ' : 'MISSED  ') + c.name + (hit ? '' : '   [' + out.replace(/\n/g, ' | ').slice(0, 220) + ']'));
  if (hit) caught++;
}
fold();
console.log('\n' + caught + '/' + RUN.length + ' cases confirmed');
process.exit(caught === RUN.length ? 0 : 1);
