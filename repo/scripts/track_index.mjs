#!/usr/bin/env node
/* repo/scripts/track_index.mjs — DEF-13's per-track index, derived at build time.
 *
 * WHY THIS EXISTS. A training row can only say where a member stands in a track
 * if it knows the track's countable sections — and the counting rule lives in
 * the track's own content: which sections count depends on each section's mode
 * and on whether the module carries a quick check (app.js: asyncSections() is
 * withQuiz() filtered by MODE_ASYNC, and withQuiz() appends the check when
 * modQuiz() finds questions). The tracks run 46–112 KB apiece, and AM11-4 took
 * them off the training page on purpose, so the page cannot load them to draw
 * one line. This script derives the small answer instead: per track, per
 * module, the ids of the sections that count, in the player's order, and
 * whether the module's AUTHORED copy carries a quick check. The track set is
 * the registry's — modules/registry.json's entries of type "track", the same
 * list the router sends to the track player — not every file that happens to
 * hold a `modules` key: the registry file itself holds one (page entries, not
 * a track), and the skills guide holds one too, but its modules are skill
 * areas on a different runtime with no sections at all.
 *
 * THE OVERRIDE HALF IS APPLIED LIVE, NOT HERE. modQuiz() prefers a director's
 * edited quick check (QUIZ_OV, filled by boot()) over the authored copy, so a
 * baked-in yes/no would go stale the day a director edits one. The index
 * carries only the authored half (q below); reqRow's trackProgress() applies
 * the QUIZ_OV half at paint time, under modQuiz()'s own rule — an override
 * that exists and is non-empty wins, anything else falls back to the authored
 * copy. MODE_ASYNC below is app.js's map, copied literally: an allowlist, so
 * a mode nobody has classified holds a section back rather than counting it.
 *
 * ONE DERIVATION, TWO DESTINATIONS — the arrangement copy-index.js already
 * uses. The preview fold runs this script and writes assets/js/track-index.js
 * beside app.js, which is the file the published site loads (index.html names
 * it); the fold also inlines that same text into the preview. Run it by hand
 * after editing a track file and the committed copy is current again:
 *
 *   node repo/scripts/track_index.mjs           rewrite assets/js/track-index.js
 *   node repo/scripts/track_index.mjs --print   the same text, to stdout
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODULES = join(REPO, 'modules');
const OUT = join(REPO, 'assets', 'js', 'track-index.js');

/* app.js's MODE_ASYNC, copied literally (see the header): purple, blue, green
   and async count towards a completion; orange is in-person only and does
   not; an unlisted mode does not. */
const MODE_ASYNC = { purple: true, blue: true, green: true, async: true, orange: false };

const registry = JSON.parse(readFileSync(join(MODULES, 'registry.json'), 'utf8'));
const trackIds = (registry.modules || [])
  .filter((m) => m && m.type === 'track' && m.id)
  .map((m) => m.id);

const index = {};
for (const tid of trackIds) {
  const doc = JSON.parse(readFileSync(join(MODULES, tid + '.json'), 'utf8'));
  if (!doc || !Array.isArray(doc.modules)) continue;
  index[tid] = {
    modules: doc.modules.filter((m) => m && m.id).map((m) => ({
      id: m.id,
      /* baseSections() in app.js: the authored sections, without the check —
         then the player's filter: only the modes that count. */
      s: (m.sections || [])
        .filter((x) => x && x.kind !== 'quiz' && MODE_ASYNC[x.mode])
        .map((x) => x.id),
      q: (m.quiz && m.quiz.length) ? 1 : 0
    }))
  };
}

const js = '/* GENERATED. Do not hand-edit — derived from repo/modules/*.json by\n' +
  '   repo/scripts/track_index.mjs (DEF-13), which the preview fold re-runs on every\n' +
  '   fold. Per track, per module: the sections that count towards completion, in\n' +
  '   order, and whether the module\'s authored copy carries a quick check. */\n' +
  'window.__TRACK_INDEX__ = ' + JSON.stringify(index).replace(/<\//g, '<\\/') + ';\n';

if (process.argv.includes('--print')) {
  process.stdout.write(js);
} else {
  writeFileSync(OUT, js);
  const tracks = Object.keys(index);
  const sections = tracks.reduce((n, t) => n + index[t].modules.reduce((m, x) => m + x.s.length + x.q, 0), 0);
  console.log(`track_index: wrote ${OUT} — ${tracks.length} tracks (${tracks.join(', ')}), ${sections} countable sections`);
}
