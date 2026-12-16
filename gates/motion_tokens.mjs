/* gates/motion_tokens.mjs — every transition duration is a token, and every token is defined.
   =============================================================================
   Stage 0 of the apple-design port (docs/APPLE-DESIGN-PORT-PLAN-20260908.md) moved every literal
   duration inside a `transition:` shorthand in repo/assets/css/*.css onto a --dur-* token from
   tokens.css section 11, on Nicholas's ruling of 10 September 2026: an equal-value lookup first,
   then the token whose comment names the ROLE — a hover or a colour change, a state change with
   movement, something opening or growing. A motion system cannot be retuned coherently while its
   numbers sit outside the token file, so a literal that returns is a P0 here, not a style note.

   WHAT IT CHECKS
     1. A literal duration (.15s, 140ms, 1.5S, -50ms …) inside a `transition:` shorthand, in every
        rule, reduced-motion blocks included.                                        P0 literal-duration
     2. The same inside a `transition-duration:` longhand, in every rule but the one exemption
        below.                                                                       P0 literal-duration
     3. A literal easing FUNCTION (cubic-bezier(…), steps(…), linear(…)) inside a `transition:`
        shorthand.
        The keywords (ease, linear, ease-out …) are allowed: the ruling tokenised numbers, not words.
                                                                                     P0 literal-easing
     4. A literal written as a var() fallback, var(--dur-1, 120ms). The token is already there; the
        fallback is a second copy of its value that stops matching it at the first retune.
                                                                                     P0 literal-fallback
     5. A var(--dur-*), var(--ease-*) or var(--delay-*) that tokens.css does not define, anywhere in
        a sheet, in any letter case and with any suffix; and a var() inside a transition value that
        nothing defines. Custom properties are case-sensitive, so var(--DUR-1), var(--dur-1é) and
        var(--dru-1) are all undefined, and an undefined var() makes the declaration invalid at
        computed-value time: the element has no transition, and no grep for literals can see that.
                                                                                     P0 undefined-token
     6. A var() inside a transition value that a sheet other than tokens.css defines, or a --dur-*,
        --ease-* or --delay-* token redefined outside tokens.css. Both are valid CSS; both put a
        number outside the token file, which is what the ruling forbids.     P0 not-a-motion-token
                                                                               P0 token-redefined
     Property names and units are read in any letter case, as CSS reads them, and a vendor prefix
     (-webkit-, -moz-, -ms-, -o-) is the same property. Until 11 September 2026 all of it was read in
     lower case and unprefixed only, so `TRANSITION:`, `202MS` and `-webkit-transition:` passed.

   THE ONE EXEMPTION, ruled 11 September 2026
     A `transition-duration:` longhand inside @media (prefers-reduced-motion: reduce) stays literal.
     It is the kill switch that makes a page still for someone who asked for stillness, and a token
     there would put that promise at the mercy of the next retune. THE GATE PRINTS EVERY ONE IT
     EXEMPTS, on every run, which is the list — this sentence used to carry a count and five file
     positions, and all five line numbers had moved by 2 October 2026 while the sentence read as
     current. A caveat travels less far than the number it qualifies, so read the `exempt by the
     11 September ruling:` line instead; a new one arriving is visible there. Three things a simpler gate gets wrong:
     · The block is found by BRACE DEPTH, not by a pattern. intranet.css:2016 is
       `.btn:active{transition-duration:0s !important}`, a sibling rule inside the block that opens
       at 2011 and closes at 2017; a pattern that stops at the first `}` leaves it outside. The walk
       counts every { and } (comments and quoted strings blanked first) and knows which
       reduced-motion block, if any, encloses each declaration.
     · The query must read `reduce`. A (prefers-reduced-motion: no-preference) block is where live,
       tokenised motion is switched ON, and it is checked like any other rule. A query carrying
       `not` is not exempt, and nor is a comma list unless EVERY query in it reads `reduce`:
       `@media (prefers-reduced-motion: reduce), (min-width: 1px)` applies to everybody.
     · Only the LONGHAND is exempt. The `transition:` shorthand is checked everywhere, inside reduce
       blocks too. The 22 that sit there today are all `transition:none`, so the check guards what
       somebody adds there later; exempting the shorthand would drop that without anyone deciding to.

   WHAT IT DOES NOT CHECK, on purpose
     · `transition-delay:` and `transition-timing-function:` longhands. None exist; the ruling named
       the duration.
     · `animation:` durations. Outside Stage 0's scope; a later stage may add them here.
     · Anything outside the top level of repo/assets/css. seasonal-themes/assets-themes/ uses motion
       tokens and is not read until the theme is wired and this list widens.
     · Comments. They are stripped first, with newlines kept so line numbers hold. The plan's own
       one-line grep counts a `transition:` inside a comment, and this gate must not.
     · What a pattern cannot read, found by the 11 September verification and absent from the tree:
       a CSS escape (`1\s`, `transit\ion`), a `/*` inside a quoted string or url() (the stripper
       does not read strings, so it blanks live code after one), and a `transition:` inside a quoted
       string or an @supports condition, which is reported though no browser applies it.

   HOW TO READ IT. Findings and a findings line, exit 0 — a gate reports (docs/CHECKS.md). A finding
   names the line the literal is on. Calibrated by gates/cal_motion_tokens.mjs, which breaks
   components.css twenty-three ways and expects twenty catches and three deliberate silences, and
   which has its own honesty row in gates/registry.mjs. Point it at another tree with BSI_ROOT.
*/
import { readFileSync, readdirSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, '..');
const CSS = join(ROOT, 'repo/assets/css');
const F = [];
const find = (code, what, detail) => F.push({ sev: 'P0', code, what, detail });

/* Comments out, newlines kept, so a line number reported below is the line in the file. */
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
/* Quoted strings blanked as well, for the brace walk only: a `{` inside content:"…" opens nothing. */
const blankStrings = s => s.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, m => m.replace(/[^\n]/g, ' '));
const lineOf = (s, i) => s.slice(0, i).split('\n').length;

const MOTION = /^--(?:dur|ease|delay)/i;
const tokens = new Set();
for (const m of strip(readFileSync(join(CSS, 'tokens.css'), 'utf8')).matchAll(/(--(?:dur|ease|delay)[\w-]*)\s*:/gi)) tokens.add(m[1]);

/* The lookbehind keeps a name that merely ends in "transition" out, and a selector such as
   `.transition:hover`, which is why a vendor prefix is part of the pattern rather than something it
   skips over. A value stops at ; } or {, so it never runs on into a rule body. */
const PREFIX = '(?:-(?:webkit|moz|ms|o)-)?';
const SHORTHAND = new RegExp('(?<![\\w.#-])' + PREFIX + 'transition\\s*:([^;{}]*)', 'gi');
const LONGHAND = new RegExp('(?<![\\w.#-])' + PREFIX + 'transition-duration\\s*:([^;{}]*)', 'gi');
const DUR = /(?<![\w.\-])[+-]?[0-9]*\.?[0-9]+(?:e[+-]?[0-9]+)?m?s(?![\w])/gi;
const EASEFN = /\b(?:cubic-bezier|steps|linear)\s*\(/gi;
/* A custom property name runs to whitespace, a comma or the bracket, so a non-ASCII suffix is read. */
const VAR = /var\(\s*(--[^\s,)]+)/gi;
const DEFINITION = /(?<![\w-])(--[^\s:;{}(),]+)\s*:/g;

/* Every @media (prefers-reduced-motion: reduce) block in a sheet as [open, close] offsets, found by
   counting braces. A block's prelude is whatever sits between the previous { } or ; and its {. */
function reduceBlocks(s) {
  const t = blankStrings(s), stack = [], out = [];
  let from = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '{') {
      const prelude = t.slice(from, i);
      /* A comma list applies when ANY of its queries does, so every one of them must read reduce. */
      const queries = /^\s*@media\b/i.test(prelude) ? prelude.replace(/^\s*@media\b/i, '').split(',') : [];
      const reduce = queries.length > 0 && queries.every(q => /prefers-reduced-motion\s*:\s*reduce\b/i.test(q) && !/\bnot\b/i.test(q));
      stack.push(reduce ? i : -1);
      from = i + 1;
    } else if (c === '}') {
      const open = stack.pop();
      if (open !== undefined && open >= 0) out.push([open, i]);
      from = i + 1;
    } else if (c === ';') from = i + 1;
  }
  return out;
}

/* The fallback inside each var( name , fallback ): a literal there is a second copy, not the value. */
function fallbacks(v) {
  const spans = [];
  for (const m of v.matchAll(/var\(/gi)) {
    let depth = 0, comma = -1;
    for (let i = m.index + 4; i < v.length; i++) {
      if (v[i] === '(') depth++;
      else if (v[i] === ')') { if (depth === 0) { if (comma >= 0) spans.push([comma, i]); break; } depth--; }
      else if (v[i] === ',' && depth === 0 && comma < 0) comma = i;
    }
  }
  return spans;
}

function checkValue(f, s, m, easing) {
  const v = m[1], base = m.index + m[0].length - v.length;
  const decl = m[0].replace(/\s+/g, ' ').trim();
  const fb = fallbacks(v);
  const inFallback = i => fb.some(([a, b]) => i > a && i < b);
  const at = i => 'repo/assets/css/' + f + ':' + lineOf(s, base + i) + ' — ' + decl;
  for (const d of v.matchAll(DUR))
    if (inFallback(d.index)) find('literal-fallback', at(d.index), 'the fallback ' + d[0] + ' is a second copy of the token beside it and stops matching it at the first retune; delete the fallback and let tokens.css section 11 be the only value');
    else find('literal-duration', at(d.index), 'the duration ' + d[0] + ' is a literal; use the --dur-* token from tokens.css section 11 whose comment names this role, and add one there if none fits');
  if (easing) for (const e of v.matchAll(EASEFN))
    if (inFallback(e.index)) find('literal-fallback', at(e.index), 'the fallback easing function is a second copy of the token beside it; delete the fallback and let tokens.css section 11 be the only value');
    else find('literal-easing', at(e.index), 'the easing is a literal function; use --ease, --ease-out or --ease-slide, and add one if none fits');
  for (const t of v.matchAll(VAR))
    if (!MOTION.test(t[1]) && !tokens.has(t[1]))
      if (defined.has(t[1])) find('not-a-motion-token', at(t.index), 'var(' + t[1] + ') is defined outside tokens.css, so the duration it carries is a number outside the token file; use the --dur-* token from tokens.css section 11 whose comment names this role');
      else find('undefined-token', at(t.index), 'nothing defines var(' + t[1] + '), so the declaration is invalid and the element has no transition at all');
}

const files = readdirSync(CSS).filter(f => f.endsWith('.css')).sort();
const sheets = new Map(files.map(f => [f, strip(readFileSync(join(CSS, f), 'utf8'))]));
const defined = new Set();
for (const s of sheets.values()) for (const m of s.matchAll(DEFINITION)) defined.add(m[1]);
let shorthands = 0, shorthandsInReduce = 0, longhands = 0, reduceCount = 0;
const exempt = [];
for (const f of files) {
  const s = sheets.get(f);
  const blocks = reduceBlocks(s);
  reduceCount += blocks.length;
  const inReduce = i => blocks.some(([open, close]) => i > open && i < close);
  for (const m of s.matchAll(SHORTHAND)) {
    shorthands++;
    if (inReduce(m.index)) shorthandsInReduce++;
    checkValue(f, s, m, true);          // everywhere, reduce blocks included: only the longhand is exempt
  }
  for (const m of s.matchAll(LONGHAND)) {
    longhands++;
    if (inReduce(m.index)) { exempt.push(f + ':' + lineOf(s, m.index)); continue; }
    checkValue(f, s, m, false);
  }
  if (f !== 'tokens.css') for (const m of s.matchAll(DEFINITION))
    if (MOTION.test(m[1])) find('token-redefined', 'repo/assets/css/' + f + ':' + lineOf(s, m.index) + ' — ' + m[1], 'a motion token is redefined outside tokens.css, so its number lives in this sheet; retune it in tokens.css section 11 or add a new token there');
  for (const m of s.matchAll(VAR))
    if (MOTION.test(m[1]) && !tokens.has(m[1])) find('undefined-token', 'repo/assets/css/' + f + ':' + lineOf(s, m.index) + ' — var(' + m[1] + ')', 'tokens.css does not define it (custom properties are case-sensitive), so the declaration is invalid and the element has no transition at all');
}

console.log('motion_tokens: ' + shorthands + ' transition shorthands (' + shorthandsInReduce + ' inside reduced-motion blocks, checked there too) and ' + longhands + ' transition-duration longhands (' + exempt.length + ' inside reduced-motion blocks, exempt) across ' + files.length + ' sheets and ' + reduceCount + ' reduce blocks; ' + tokens.size + ' motion tokens in tokens.css');
if (exempt.length) console.log('exempt by the 11 September ruling: ' + exempt.join(', '));
if (!F.length) console.log('no findings — every transition duration is a token, every token is defined, and only the reduced-motion kill switches stay literal');
F.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '\n     — ' + f.detail : '')));
console.log('\n' + F.length + ' findings (' + F.length + ' P0, 0 P1, 0 P2)');
