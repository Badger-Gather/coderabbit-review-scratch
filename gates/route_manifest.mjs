/* ROUTE MANIFEST GATE — is gates/routes.json complete against the panes that exist?
   =============================================================================
   Written 2026-08-14 on Nicholas's ruling that it land BEFORE the Admin port, alongside
   honest_registry. It is the second of the two, and the reason for the ordering is the port
   itself: that work deletes one pane, renames five titles and stops #/admin being a
   destination. Without this, a pane can drop out of every gate's coverage in silence, because
   a route nobody walks reads exactly like a route with nothing wrong.

   Until now NOTHING asserted the manifest was complete. gates/render.mjs walks it — so an
   address IN the manifest and broken is caught — but a pane that exists and is absent from
   the manifest was invisible to the entire harness. That is the direction this gate covers.

   WHAT IT CHECKS

     RM1  Every pane that RENDERS has its own address in the manifest. A pane with a `route:`
          field is a signpost and redirects out of Admin; `hidden: true` means it exists for
          deep links only. Both are excluded, by their own fields rather than by an id list,
          so a new one is covered the day it is added.
     RM2  Every #/admin address in the manifest names a pane that exists. This is the arm that
          fires when a pane is deleted and its address is left behind.
     RM3  A signpost's address is NOT in the manifest. Walking one measures #/home or
          #/module/changelog under an admin name and reports the count twice.
     RM4  An address that REDIRECTS is not in the manifest either — derived by reading
          renderAdmin()'s own redirectRoute() calls, never from a list kept here. A hand list
          of redirects is the same defect this gate exists to catch, one level up.
     RM5  ADMIN_PANES is still a plain array literal, and the HAND COPY of its ids in
          ops/_probe_q35_1.mjs still matches it. gates/honest.mjs (H6b) and
          ops/_probe_skeleton.mjs both regex-parse the array, and that probe's own header says
          its copy goes stale silently. It has been the only thing keeping that promise.
     RM6  Every row in gates/route-exemptions.json names an address this manifest carries. Added
          16 September 2026 (GATES-10); listed here by review the same day, because it was the
          one assertion this header did not name and a reader counting five had no way to know.

   WHAT IT DOES NOT CHECK, so a green run is not read as more than it is: whether an address
   PAINTS anything. That is gates/render.mjs, which walks this same file in a real browser.
   This gate is the list; that gate is the pages.

   Run:  node gates/route_manifest.mjs      Calibrated by gates/cal_route_manifest.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.                          */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { packageRoot, allRoutes, isAdminRoute } from './routelist.mjs';

const ROOT = packageRoot();
const p = f => join(ROOT, f);
const read = f => (existsSync(p(f)) ? readFileSync(p(f), 'utf8') : null);

const findings = [];
let exemptCorpus = '';
const find = (id, rule, where, found, fix, sev = 'P1') =>
  findings.push({ id, rule, where, found, fix, sev });
const printAll = () => {
  for (const f of findings)
    console.log(`\n${f.sev} [${f.id}] ${f.rule}\n   where: ${f.where}\n   found: ${f.found}\n   fix:   ${f.fix}`);
};

/* ------------------------------------------------------------------ ADMIN_PANES, parsed */
const APP = read('repo/assets/js/app.js');
if (!APP) {
  find('RM0', 'the app source must be readable', 'repo/assets/js/app.js',
    'the file does not exist at that path', 'This gate cannot start. An empty run is not a clean run.', 'P0');
  printAll(); console.log('\nroute_manifest: 1 finding (1 P0) — the gate could not start.'); process.exit(0);
}

/* Braces are counted rather than regex-matched to the closing bracket, because entries carry
   nested objects and comments containing brackets. The array must stay a PLAIN LITERAL — two
   other readers parse it the same way and RM5 below is what holds that. */
function paneBlock(src) {
  const start = src.indexOf('var ADMIN_PANES = [');
  if (start < 0) return null;
  const open = src.indexOf('[', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '[') depth++;
    else if (c === ']') { depth--; if (!depth) return src.slice(open, i + 1); }
  }
  return null;
}
const BLOCK = paneBlock(APP);
if (!BLOCK) {
  find('RM5', 'ADMIN_PANES is a plain array literal', 'repo/assets/js/app.js',
    'no `var ADMIN_PANES = [` … `]` could be parsed',
    'Restore the plain array literal. gates/honest.mjs (H6b) and ops/_probe_skeleton.mjs both regex-parse it, and a computed list makes all three of us silently blind rather than loudly broken.', 'P0');
  printAll(); console.log('\nroute_manifest: 1 finding (1 P0) — the gate could not start.'); process.exit(0);
}

/* Each entry is cut at its OWN closing brace, by counting, so a field belongs to the pane it
   was written on. The first version of this split on `{ id: "` and let the rest of the array
   fall into every entry's body; it reported two hidden panes where the source has one, and it
   would have reported every pane as a signpost the moment one carried a `route:` field. A
   parser that over-reads does not fail — it agrees with itself, in the wrong direction. */
function entries(block) {
  const out = [];
  let depth = 0, start = -1;
  for (let i = 0; i < block.length; i++) {
    const c = block[i];
    if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}') { depth--; if (depth === 0 && start >= 0) { out.push(block.slice(start, i + 1)); start = -1; } }
  }
  return out;
}
const ENTRIES = entries(BLOCK).map(body => {
  const m = body.match(/\bid:\s*"([^"]+)"/);
  if (!m) return null;
  return {
    id: m[1],
    signpost: (body.match(/\broute:\s*"([^"]+)"/) || [])[1] || null,
    hidden: /\bhidden:\s*true/.test(body),
    superOnly: /\bsuperOnly:\s*true/.test(body),
  };
}).filter(Boolean);
const PANES = ENTRIES;
const byId = new Set(PANES.map(x => x.id));

/* ------------------------------------------------------------------------- the manifest */
let ROUTES;
try { ROUTES = allRoutes(ROOT); } catch (e) {
  find('RM0', 'the route manifest must be readable and non-empty', 'gates/routes.json', e.message,
    'Fix the manifest. Every route-walking gate reads it, so an empty one turns the whole harness into a clean run over nothing.', 'P0');
  printAll(); console.log('\nroute_manifest: 1 finding (1 P0) — the gate could not start.'); process.exit(0);
}
const ADMIN = ROUTES.filter(isAdminRoute);
/* DOES #/admin PAINT, OR REDIRECT? Derived from what renderAdmin() actually does when no pane
   matches, not from the NAME of a function. The first version of this tested for
   `function adminHome(` and went wrong the moment the screen came back under another name —
   #/admin renders again, from adminSection(), and the gate still reported "no landing renderer".
   A check that keys off an identifier is testing the spelling; this one reads the branch. */
const NOPANE = APP.match(/if\s*\(!p\)\s*\{([^\n]*)/);
const HAS_LANDING = !!(NOPANE && !/redirectRoute/.test(NOPANE[1]));

/* THE ONE NON-PANE SEGMENT IN THE ADMIN ADDRESS SPACE. #/admin/section/<id> opens a section's
   card screen, and it cannot be #/admin/<id> because three group ids — people, training, events
   — are also PANE ids and #/admin/people has to keep meaning the roster. Read from app.js rather
   than written here, so this gate stops accepting the shape on the day the code stops using it. */
const SECTION_SEG = /if\s*\(pane\s*===\s*"section"\)/.test(APP) ? 'section' : null;
const adminSet = new Set(ADMIN);

/* -------------------------------------------------- the redirects, READ not hand-listed */
/* renderAdmin() and route() both answer some admin addresses with redirectRoute(). Reading
   the call sites is the point: a hand list here would be the ninth copy of the fact this
   gate exists to stop being copied. */
const REDIRECTS = new Set();
for (const m of APP.matchAll(/if\s*\(\s*pane\s*===\s*"([a-z]+)"\s*\)\s*\{\s*redirectRoute/g))
  REDIRECTS.add('#/admin/' + m[1]);
for (const m of APP.matchAll(/if\s*\(\s*p\.id\s*===\s*"([a-z]+)"\s*\)\s*\{\s*redirectRoute/g))
  REDIRECTS.add('#/admin/' + m[1]);

/* -------------------------------------------------------------------------------- RM1 */
const renderers = PANES.filter(x => !x.signpost && !x.hidden);
for (const x of renderers) {
  const addr = '#/admin/' + x.id;
  if (!adminSet.has(addr))
    /* P0, AND IT BLOCKS. Raised from P1 on 16 September 2026 with GATES-5B. Two admin panes —
       #/admin/resuse and #/admin/concernuse, one of them super-only — were missing from the
       manifest, this gate said so on every pass, and it said so at P1 in a runner where a P1
       does not change the word at the front of the line: the report read `ok route_manifest —
       2 findings (0 P0, 2 P1, 0 P2)`. Nothing had ever opened either screen: not render at
       tier 1, not skeleton or type_floor, which walk the whole of gates/routes.json, and not
       editable, integrity, rules or ux3, which take its admin addresses. (Corrected by review
       16 September 2026: this named glass, press, prefs and popup, which read gates/routes.json
       nowhere — they drive fixed addresses of their own.) A whole screen that no gate opens is the same
       silence this package exists to stop, so it is a P0 and this gate now runs at tier 1. */
    find('RM1', 'every pane that renders has its own address in the route manifest',
      'gates/routes.json',
      addr + ' renders (ADMIN_PANES id "' + x.id + '") and is not in the manifest',
      'Add it. gates/render.mjs walks this file, so a pane missing from it is a whole screen no gate opens — and a screen nobody walks reads exactly like a screen with nothing wrong.',
      'P0');
}

/* -------------------------------------------------------------------------------- RM2 */
for (const r of ADMIN) {
  /* #/admin is the one address with no pane id behind it, and whether it is legitimate is a
     fact about the code, not a decision taken here: it paints while a landing renderer
     exists, and once the rail becomes the navigation and that function goes, it can only
     redirect. Derived, so the day adminHome() is deleted this arm starts firing on its own
     rather than on somebody remembering to come back and edit a constant. */
  if (r === '#/admin') {
    if (!HAS_LANDING)
      find('RM2', 'every admin address in the manifest names a pane that renders', 'gates/routes.json',
        '#/admin is in the manifest and there is no landing renderer left in repo/assets/js/app.js',
        'Remove it. With the rail as the navigation, #/admin can only redirect to the first pane of the current group, so walking it measures that pane a second time under a name it does not own.');
    continue;
  }
  const rest = r.slice('#/admin/'.length);
  const id = rest.split('/')[0];
  if (SECTION_SEG && id === SECTION_SEG) {
    /* A section address names a GROUP, so it is checked against the groups rather than the panes.
       Deriving the group ids the same way the pane ids are derived — from the literal — keeps
       this arm honest: delete a section from app.js and its address is reported here. */
    const gid = rest.split('/')[1] || '';
    const groups = [...APP.matchAll(/\{\s*id:\s*"([a-z]+)",\s*tone:\s*"[a-z]+",\s*title:\s*edt\(/g)].map((m) => m[1]);
    if (!groups.includes(gid))
      find('RM2', 'every admin address in the manifest names a pane or a section that renders', 'gates/routes.json',
        r + ' is in the manifest and no ADMIN_GROUPS entry has the id "' + gid + '"',
        'Remove the address, or restore the section. Section addresses are listed in gates/routes.json so gates/render.mjs walks every card screen — a section nobody walks reads exactly like a section with nothing wrong.');
    continue;
  }
  if (!byId.has(id)) {
    find('RM2', 'every admin address in the manifest names a pane that renders', 'gates/routes.json',
      r + ' is in the manifest and no ADMIN_PANES entry has the id "' + id + '"',
      'Remove the address, or restore the pane. This is the arm that fires when a pane is deleted and its address is left behind — the exact thing that made deleting one risky before this gate existed.');
    continue;
  }
  const pane = PANES.find(x => x.id === id);
  if (pane.signpost)
    find('RM3', 'a signpost\'s address is not in the route manifest', 'gates/routes.json',
      r + ' is a signpost (it redirects to ' + pane.signpost + ') and is in the manifest',
      'Remove it. Walking a signpost measures the page it points at, under an admin name, and reports that page twice.');
  if (REDIRECTS.has(r))
    find('RM4', 'an address that redirects is not in the route manifest', 'gates/routes.json',
      r + ' is answered by redirectRoute() in repo/assets/js/app.js and is in the manifest',
      'Remove it. A redirect paints somebody else\'s screen, so every measurement taken under this name belongs to another page.');
}

/* -------------------------------------------------------------------------------- RM5 */
/* RM5's HAND-COPY half was removed on 25 August 2026. It compared ADMIN_PANES against a second
   copy of the pane ids kept in ops/_probe_q35_1.mjs, and that probe was deleted by the 18 August
   tidy-up (b16c67a) along with 471 other files. The read was guarded by `if (probeSrc)`, so for a
   week this half ran zero comparisons and said nothing — gates/honest.mjs reported it twice under
   H4 as a check naming a file that does not exist. There is no second copy left to hold to the
   array, so there is nothing to compare; the LITERAL half of RM5 above still fires, and that is
   the half honest.mjs (H6b) actually depends on. If a hand copy is ever reintroduced, bring this
   block back with it in the same edit. */

/* -------------------------------------------------------------------------------- RM6
   EVERY EXEMPTION ROW MATCHES AN ADDRESS THE MANIFEST CARRIES. GATES-10, 16 September 2026.
   Twenty-four rows in gates/route-exemptions.json's `exempt` blocks, and nine addresses under
   `gapsOwned`, named addresses that are not in gates/routes.json. Observation 326: an exemption
   row that matches nothing exempts nothing. gates/honest.mjs's H6 reads `exempt[<gate>].routes`
   and treats anything NOT listed as a real gap, so the rows were doing no work at all — and for
   three gates, ux3, rules and editable, EVERY row was dead, which meant a written decision
   ("Same three signposts plus sign-in") described a site that no longer existed. That is the
   worse half: the file stops being the answer to "where did this change".

   P0, and it is the difference between this and the declared-address assertion in
   gates/portready.mjs, which is a P1. A stale EXEMPTION hides a gap the day its address comes
   back under the same name. A stale DECLARATION waves through an address that is not there.

   The count prints on every run, clean or not, so a clean line is a measurement. */
{
  const MANIFEST_SET = new Set(ROUTES);
  let rows = 0; const orphaned = [];
  const check = (where, list) => {
    for (const r of list || []) {
      rows++;
      if (!MANIFEST_SET.has(r)) orphaned.push(where + ': ' + r);
    }
  };
  let exemptions = null;
  try { exemptions = JSON.parse(read('gates/route-exemptions.json')); }
  catch (e) {
    find('RM6', 'every exemption row names an address the manifest carries', 'gates/route-exemptions.json',
      'it could not be read: ' + e.message,
      'Fix the JSON. gates/honest.mjs reads this file to decide which route gaps are decisions; unreadable, it declares nothing and every gap reads as an oversight.', 'P0');
  }
  if (exemptions) {
    for (const [gate, v] of Object.entries(exemptions.exempt || {})) check('exempt[' + gate + ']', v && v.routes);
    (exemptions.gapsOwned || []).forEach((e, i) => check('gapsOwned[' + i + ']', e && e.routes));
    if (orphaned.length)
      find('RM6', 'every exemption row names an address the manifest carries', 'gates/route-exemptions.json',
        orphaned.length + ' of ' + rows + ' row(s) name an address that is not in gates/routes.json: ' + orphaned.join(' · '),
        'Delete the row, or point it at the address that replaced it, and keep the reason in the file\'s _removed_ note. An exemption row that matches nothing exempts nothing — and it stops being the answer to "where did this change".', 'P0');
  }
  exemptCorpus = (rows - orphaned.length) + ' of ' + rows + ' exemption rows match an address in the manifest';
}

printAll();
const counts = findings.reduce((a, f) => (a[f.sev] = (a[f.sev] || 0) + 1, a), {});
console.log('\n' + exemptCorpus);
console.log('corpus: ' + PANES.length + ' panes in ADMIN_PANES (' + renderers.length + ' render, ' +
  PANES.filter(x => x.signpost).length + ' signpost, ' + PANES.filter(x => x.hidden).length + ' hidden) · ' +
  ADMIN.length + ' admin addresses in the manifest · ' + REDIRECTS.size + ' redirects read from app.js · ' +
  (HAS_LANDING ? 'a landing renderer still exists' : 'no landing renderer — #/admin can only redirect'));
console.log('\nroute_manifest: ' + findings.length + ' finding' + (findings.length === 1 ? '' : 's') +
  ' (' + ['P0', 'P1', 'P2'].map(s => (counts[s] || 0) + ' ' + s).join(', ') + ')');
