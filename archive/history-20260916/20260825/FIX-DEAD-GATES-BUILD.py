#!/usr/bin/env python3
"""
Restore the deleted route list, take out the three pointers to files that no longer exist,
and fix the three ways ops/audit.mjs reports a run wrongly.

    python3 FIX-DEAD-GATES-BUILD.py            check the anchors, change nothing
    python3 FIX-DEAD-GATES-BUILD.py --apply    make the changes

Idempotent: run it twice, the second run reports every edit as already present.
Every edit asserts its anchor matches EXACTLY ONCE before it writes anything at all.
"""
import sys, os, hashlib

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY = "--apply" in sys.argv
edits, problems = [], []

ROUTELIST_MD5 = "5d785cffd92c8fde177a997b8c56c8ff"
ROUTELIST = r'''/* gates/routelist.mjs — ONE route list, read by every gate that walks addresses.
   =============================================================================
   gates/routes.json is the manifest gates/render.mjs already walks. Six gates kept their own
   hand-written arrays of the same admin addresses and two ops scripts kept a seventh and an
   eighth copy, so adding a pane meant eight edits, deleting one meant eight more, and none of
   the six ever ran automatically. gates/README.md's "One route list" section has said this
   should be one line per gate since the manifest was written; this module is that line.

   WHAT EACH GATE KEEPS, AND WHAT IT GIVES UP. Each gate still owns its MEMBER routes — they
   drive deliberately different sets, and collapsing those would be a coverage change wearing
   a refactor's clothes. What they give up is the hand copy of the ADMIN addresses, which is
   the half that goes stale: the panes move, and a gate list nobody edited keeps walking an
   address that redirects, measuring one page twice under two names.

   WHY THIS MATTERS ON 2026-08-14 SPECIFICALLY. Shell B makes the rail the navigation and
   #/admin stops being a destination, and the Permissions pane is deleted. Both addresses now
   redirect. A gate holding either by hand goes green against a page it is not measuring.

   `#/admin` and `#/admin/permissions` are absent from routes.json ON PURPOSE. The manifest
   holds addresses that PAINT SOMETHING REAL UNDER THEIR OWN NAME; a redirect paints somebody
   else's page. gates/route_manifest.mjs is what asserts they redirect and stay absent.

   Run nothing here — it is a reader. */
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const packageRoot = () =>
  process.env.BSI_ROOT ? resolve(process.env.BSI_ROOT) : resolve(HERE, '..');

/* Throws rather than returning [] on a missing or empty manifest. A route list that silently
   comes back empty turns every gate downstream into a clean run over nothing, which is this
   package's most expensive failure shape and the one ops/check.mjs already had once. */
export function allRoutes(root = packageRoot()) {
  const file = join(root, 'gates', 'routes.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const routes = manifest.routes;
  if (!Array.isArray(routes) || !routes.length)
    throw new Error('gates/routes.json holds no routes — a gate reading this would walk nothing and report a clean run.');
  return routes.slice();
}

export const isAdminRoute = r => r === '#/admin' || r.startsWith('#/admin/');
export function adminRoutes(root = packageRoot()) { return allRoutes(root).filter(isAdminRoute); }
export function memberRoutes(root = packageRoot()) { return allRoutes(root).filter(r => !isAdminRoute(r)); }
'''

def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f: return f.read()

def write(rel, s):
    with open(os.path.join(ROOT, rel), "w", encoding="utf-8") as f: f.write(s)

pending = {}   # rel -> new text

def sub(rel, label, old, new, done_probe, deletion=False):
    """Replace `old` with `new` exactly once.

    done_probe is text present only AFTER the edit — and PROBE IS TESTED FIRST, because an
    INSERT-style edit keeps its own anchor inside the replacement, so "old is still present"
    does not mean the edit has not run.

    deletion=True is for an edit that only REMOVES text. There is no text such an edit adds, so
    any probe has to be drawn from the surrounding lines — and those lines usually already sit
    next to each other somewhere in the unedited file, which makes the probe fire on a pristine
    tree and silently skip the edit. That happened once here, to the stale route-exemptions
    entry. For a deletion, done means the text is simply gone."""
    src = pending.get(rel, read(rel))
    if deletion:
        if old not in src:
            edits.append((rel, label, "already done"))
            return
    elif done_probe in src:
        edits.append((rel, label, "already done"))
        return
    n = src.count(old)
    if n != 1:
        problems.append(f"{rel} · {label} · anchor matched {n} times, expected exactly 1"); return
    pending[rel] = src.replace(old, new, 1)
    edits.append((rel, label, "will change" if not APPLY else "changed"))

# ---------------------------------------------------------------- 1 · the route list
rl_path = os.path.join(ROOT, "gates/routelist.mjs")
if os.path.exists(rl_path):
    got = hashlib.md5(open(rl_path, "rb").read()).hexdigest()
    edits.append(("gates/routelist.mjs", "restore the route list",
                  "already there" + ("" if got == ROUTELIST_MD5 else f" — BUT md5 is {got}, not the verified one")))
    if got != ROUTELIST_MD5:
        problems.append("gates/routelist.mjs exists with a different md5 — left alone, look at it by hand")
else:
    pending["gates/routelist.mjs"] = ROUTELIST
    edits.append(("gates/routelist.mjs", "restore the route list", "will create" if not APPLY else "created"))

# ---------------------------------------------------------------- 2 · pointers to gone files
sub("gates/integrity.mjs", "stop reading the deleted spacing gate",
    "for (const g of ['ux3.mjs', 'spacing.mjs', 'rules.mjs']) {",
    "for (const g of ['ux3.mjs', 'rules.mjs']) {",
    "for (const g of ['ux3.mjs', 'rules.mjs']) {")

sub("gates/route_manifest.mjs", "drop RM5's hand-copy half (the probe is gone)",
    """/* -------------------------------------------------------------------------------- RM5 */
/* The hand copy. ops/_probe_q35_1.mjs's own header says it goes stale silently; this is what
   turns that admission into a check. */
const PROBE = 'ops/_probe_q35_1.mjs';
const probeSrc = read(PROBE);
if (probeSrc) {
  const copyBlock = probeSrc.match(/const PANES\\s*=\\s*\\[([\\s\\S]*?)\\n\\];/);
  if (!copyBlock)
    find('RM5', 'the hand copy of the pane ids can still be found', PROBE,
      'no `const PANES = [ … ];` block could be parsed out of the probe',
      'Restore the literal, or delete the copy and read ADMIN_PANES. A copy this gate can no longer see is a copy nothing is holding to the array.', 'P0');
  if (copyBlock) {
    const copy = [...copyBlock[1].matchAll(/\\bid:\\s*["']([a-zA-Z]+)["']/g)].map(m => m[1]);
    const missing = [...byId].filter(x => !copy.includes(x));
    const extra = copy.filter(x => !byId.has(x));
    if (missing.length || extra.length)
      find('RM5', 'the hand copy of the pane ids matches ADMIN_PANES', PROBE,
        'the copy holds ' + copy.length + ' ids and ADMIN_PANES holds ' + byId.size +
          (missing.length ? '; missing from the copy: ' + missing.join(' ') : '') +
          (extra.length ? '; in the copy and not in ADMIN_PANES: ' + extra.join(' ') : ''),
        'Update the copy in the same edit that changes the array. Its own header says it goes stale silently — this finding is that admission turned into a check.', 'P0');
  }
}
""",
    """/* -------------------------------------------------------------------------------- RM5 */
/* RM5's HAND-COPY half was removed on 25 August 2026. It compared ADMIN_PANES against a second
   copy of the pane ids kept in ops/_probe_q35_1.mjs, and that probe was deleted by the 18 August
   tidy-up (b16c67a) along with 471 other files. The read was guarded by `if (probeSrc)`, so for a
   week this half ran zero comparisons and said nothing — gates/honest.mjs reported it twice under
   H4 as a check naming a file that does not exist. There is no second copy left to hold to the
   array, so there is nothing to compare; the LITERAL half of RM5 above still fires, and that is
   the half honest.mjs (H6b) actually depends on. If a hand copy is ever reintroduced, bring this
   block back with it in the same edit. */
""",
    "RM5's HAND-COPY half was removed on 25 August 2026")

sub("gates/cal_route_manifest.mjs", "drop the probe from the snapshot list",
    "for (const f of [ROUTES, APP, PROBE]) snap(f);",
    "for (const f of [ROUTES, APP]) snap(f);",
    "for (const f of [ROUTES, APP]) snap(f);")

sub("gates/cal_route_manifest.mjs", "drop the probe constant",
    "const PROBE = join(ROOT, 'ops/_probe_q35_1.mjs');\n", "",
    None, deletion=True)   # probe below re-checked separately

sub("gates/cal_route_manifest.mjs", "drop the RM5 hand-copy case",
    """  { id: 'RM5', name: 'the hand copy of the pane ids falls out of step with the array',
    break: () => editText(PROBE, "  { id: 'people', group: 'people' },\\n", ''),
    expect: o => inBlock(o, 'RM5', /missing from the copy: [^\\n]*\\bpeople\\b/),
    names: 'the id that fell out of the copy' },

""", "", "RM5-literal", deletion=True)

sub("gates/cal_honest.mjs", "drop the deleted browser gate from the snapshot list",
    "for (const f of [CHECKS, EXEMPT, V8, REGISTRY]) snap(f);",
    "for (const f of [CHECKS, EXEMPT, REGISTRY]) snap(f);",
    "for (const f of [CHECKS, EXEMPT, REGISTRY]) snap(f);")

sub("gates/cal_honest.mjs", "drop the deleted browser gate's constant",
    "const V8 = join(ROOT, 'gates/verify_v8.mjs');\n", "",
    None, deletion=True)

sub("gates/honest.mjs", "drop H9, which only ever read the deleted browser gate",
    """/* ------------------------------------- H9 · verify_v8's self-count is an equality, not a floor */

const v8 = read('gates/verify_v8.mjs');
if (v8) {""",
    """/* ------------------------------------- H9 · RETIRED 25 August 2026 */
/* H9a and H9b both read gates/verify_v8.mjs, which the 18 August tidy-up (b16c67a) deleted. The
   read was guarded by `if (v8)`, so both checks have been silently absent since — coverage that
   reads as coverage. Retired rather than repaired: the suite they measured no longer exists. The
   RULE they enforced is still worth having, so if a self-counting suite is ever written again,
   bring H9 back in the same edit as that suite. */

const v8 = null;
if (v8) {""",
    "H9 · RETIRED 25 August 2026")

sub("gates/cal_honest.mjs", "point the route-list case at a gate that exists",
    """      /* Remove #/module/resources from spacing.mjs's exemption-free coverage by exempting
         nothing and deleting the route from its list. Editing the gate would rewrite a 7 KB
         file; instead, add the route to the app's derived set by removing the exemption that
         currently covers a route spacing does not carry. Simpler and truer to the real
         failure: delete one route from the gate's own list. */
      snap(join(ROOT, 'gates/spacing.mjs'));
      const src = SNAP.get(join(ROOT, 'gates/spacing.mjs'));
      writeFileSync(join(ROOT, 'gates/spacing.mjs'),
        src.replace(/(["'])#\\/module\\/resources\\1,?\\s*/, ''));
    },
    run: runHonest,
    expect: o => inBlock(o, 'H6', /gates\\/spacing\\.mjs/, /#\\/module\\/resources/),
    names: 'gates/spacing.mjs and the exact route #/module/resources' },""",
    """      /* Delete one route from a route-walking gate's own list and require honest.mjs to name
         BOTH the gate and the route. Re-pointed from gates/spacing.mjs to gates/ux3.mjs on
         25 August 2026: spacing.mjs was deleted by the 18 August tidy-up (b16c67a), so
         snap() threw ENOENT and this whole calibration died before its first case — which is
         why gates/cal_honest.mjs read as "did not run" in every audit pass since. The
         assertion is unchanged; only the gate it is performed on has moved to one that
         exists. ux3.mjs carries #/module/resources exactly once, same as spacing did. */
      snap(join(ROOT, 'gates/ux3.mjs'));
      const src = SNAP.get(join(ROOT, 'gates/ux3.mjs'));
      writeFileSync(join(ROOT, 'gates/ux3.mjs'),
        src.replace(/(["'])#\\/module\\/resources\\1,?\\s*/, ''));
    },
    run: runHonest,
    expect: o => inBlock(o, 'H6', /gates\\/ux3\\.mjs/, /#\\/module\\/resources/),
    names: 'gates/ux3.mjs and the exact route #/module/resources' },""",
    "Re-pointed from gates/spacing.mjs to gates/ux3.mjs on")

sub("gates/cal_honest.mjs", "drop the H9a case — it broke the deleted browser gate",
    """  /* --------------------------- case 5 · the assertion that keeps the self-count honest */
  { id: 'H9a', name: 'a suite\\'s self-count is loosened back to a floor',
    assertion: 'H9a — a suite\\'s self-count is an equality, not a floor',
    break: () => {
      /* A0 changed this assertion to an equality, so the clean tree is silent here and this is
         a true delta: loosen it back to a floor and the meta-gate must object. If a later
         session reverts the equality, the clean tree starts failing H9a and THIS CASE reports
         "the clean tree already says this" rather than a false CAUGHT. */
      writeFileSync(V8, SNAP.get(V8).replace('results.length === EXPECTED_CHECKS', 'results.length >= EXPECTED_CHECKS'));
    },
    run: runHonest,
    expect: o => inBlock(o, 'H9a', />=/, /floor/i),
    names: 'the operator >= and the word "floor"' },

""",
    """  /* case 5 · RETIRED 25 August 2026 with honest.mjs's H9. It loosened verify_v8.mjs's
     self-count from an equality back to a floor and required the meta-gate to object. That
     suite was deleted by the 18 August tidy-up, so the case had nothing to break. */

""",
    "case 5 · RETIRED 25 August 2026 with honest.mjs's H9")

# ---------------------------------------------------------------- 3 · the report
sub("ops/audit.mjs", "recognise every tally a check in this package actually prints",
    "const RAN = /\\d+ findings|\\d+ P0|no findings|uncovered/;",
    """const RAN = /\\d+ findings|\\d+ P0|no findings|uncovered|\\d+\\/\\d+ cases (?:confirmed|fired)|\\d+ passed, \\d+ failed|^\\s*cal_\\w+ \\d+\\/\\d+/m;""",
    "cases (?:confirmed|fired)")

sub("ops/audit.mjs", "a check that printed failures is never filed as one that did not run",
    """  if (!RAN.test(out)) return { ...c, state: 'DID NOT RUN', ms, out, why: 'its output carries no findings line' + (code ? ' and it exited ' + code : '') };
  const p0 = Number((out.match(/(\\d+)\\s+P0/) || [0, 0])[1]);
  const p1 = Number((out.match(/(\\d+)\\s+P1/) || [0, 0])[1]);
  const failedN = Number((out.match(/(\\d+)\\s+failed/) || [0, 0])[1]);
  const sawFail = /^\\s*FAIL\\b/m.test(out);""",
    """  const p0 = Number((out.match(/(\\d+)\\s+P0/) || [0, 0])[1]);
  const p1 = Number((out.match(/(\\d+)\\s+P1/) || [0, 0])[1]);
  const failedN = Number((out.match(/(\\d+)\\s+failed/) || [0, 0])[1]);
  const sawFail = /^\\s*FAIL\\b/m.test(out);
  /* ORDER MATTERS, and it was wrong until 25 August 2026. The RAN test used to come first, so
     ops/p9_importtidy.mjs printed "10 passed, 6 failed" and was filed under "DID NOT RUN and
     prove nothing" instead of under failures. A check that printed a failure demonstrably ran;
     hiding it behind the did-not-run test is the same class of silence this file exists to stop,
     pointed the other way. */
  if (p0 > 0 || failedN > 0 || sawFail) { /* fall through to the FAIL branches below */ }
  else if (!RAN.test(out)) return { ...c, state: 'DID NOT RUN', ms, out, why: 'its output carries no findings line' + (code ? ' and it exited ' + code : '') };""",
    "ORDER MATTERS, and it was wrong until 25 August 2026")

sub("ops/audit.mjs", "read a tally anywhere on its line, not only at the start",
    """  const tally = (out.match(/^\\s*(\\d+ findings[^\\n]*)/m) || out.match(/^\\s*(no findings[^\\n]*)/m) ||
                 out.match(/^\\s*(\\d+ P0[^\\n]*)/m) || out.match(/^\\s*(\\d+ uncovered[^\\n]*)/m) || [, ''])[1] || '';""",
    """  /* Anywhere on the line, not only at its start. gates/route_manifest.mjs ends with
     "route_manifest: 3 findings (0 P0, 3 P1, 0 P2)" — the count is not the first thing on the
     line, so until 25 August 2026 its three findings printed as `ok` with a blank tally. */
  const tally = (out.match(/^.*?(\\d+ findings[^\\n]*)/m) || out.match(/^.*?(no findings[^\\n]*)/m) ||
                 out.match(/^.*?(\\d+ P0[^\\n]*)/m) || out.match(/^.*?(\\d+ uncovered[^\\n]*)/m) ||
                 out.match(/^.*?(\\d+ passed, \\d+ failed[^\\n]*)/m) ||
                 out.match(/^.*?(\\d+\\/\\d+ cases (?:confirmed|fired)[^\\n]*)/m) || [, ''])[1] || '';""",
    "Anywhere on the line, not only at its start")

sub("gates/integrity.mjs", "put P0 in the tally line so a runner can see it",
    """console.log('\\n' + F.length + ' findings (' + F.filter(f => f.sev === 'P1').length + ' P1, ' + F.filter(f => f.sev === 'P2').length + ' P2)');""",
    """/* P0 BELONGS IN THIS LINE. It was left out until 25 August 2026, and ops/audit.mjs reads this
   line with /(\\d+)\\s+P0/ to decide whether a run is blocking — so this gate reported a P0 (the
   deleted gates/spacing.mjs, caught by its own harness catch) and the audit table printed `ok`.
   A summary that cannot express a severity guarantees its reader's silence about it. */
console.log('\\n' + F.length + ' findings (' + F.filter(f => f.sev === 'P0').length + ' P0, ' + F.filter(f => f.sev === 'P1').length + ' P1, ' + F.filter(f => f.sev === 'P2').length + ' P2)');""",
    "P0 BELONGS IN THIS LINE")

# route-exemptions: a stale entry for a gate that no longer exists
AFTER_SPACING_REMOVED = (
    '      "routes": ["#/admin/areapages", "#/admin/trainingcontent", "#/admin/changelog", "#/signin"]\n'
    '    },\n'
    '    "gates/editable.mjs": {')

sub("gates/route-exemptions.json", "drop the exemption for the deleted spacing gate",
    """    "gates/spacing.mjs": {
      "reason": "Same three signposts plus sign-in.",
      "routes": ["#/admin/areapages", "#/admin/trainingcontent", "#/admin/changelog", "#/signin"]
    },
""", "", AFTER_SPACING_REMOVED, deletion=True)

# ------------------------------------------- 4 · no check reaches production from a local pass
sub("gates/registry.mjs", "declare which check needs a running server",
    '{ id: "p9_importtidy",     file: "ops/p9_importtidy.mjs",        dir: "ops",     dimension: "behaviour",   browser: false,   calibration: null,                tier: 2, broken: false },',
    '{ id: "p9_importtidy",     file: "ops/p9_importtidy.mjs",        dir: "ops",     dimension: "behaviour",   browser: false,   calibration: null,                tier: 2, broken: false, server: true },',
    'broken: false, server: true }')

sub("ops/audit.mjs", "start a local copy for any check that talks to a server",
    """/* ----------------------------------------------------------------------------- running one */
function runOne(c) {
  return new Promise(res => {
    const file = join(PKG, c.file);
    const started = Date.now();
    if (!existsSync(file)) {
      return res({ ...c, state: 'MISSING', ms: 0, why: 'the file this check is registered as does not exist at ' + c.file, out: '' });
    }
    const child = spawn(process.execPath, [file], {
      cwd: PKG, env: { ...process.env, BSI_ROOT: PKG },
      stdio: ['ignore', 'pipe', 'pipe'],
    });""",
    """/* ------------------------------------------------------------------- the local rig, if needed
   A CHECK THAT TALKS TO A SERVER MUST NEVER REACH PRODUCTION FROM A LOCAL PASS. Added
   25 August 2026. ops/p9_importtidy.mjs:27 reads `SITE = process.env.SITE || "<the live site>"`.
   ops/check.mjs has always overridden SITE to its own local rig; this runner did not, and passed
   `{...process.env, BSI_ROOT}` with no SITE at all. So every audit pass signed in to the live
   members' site as the seeded director with a password this machine does not hold, and failed —
   six failures per run, against a lockout of five wrong attempts in fifteen minutes. One audit
   run was enough to lock that account out of production.

   The rig is the SAME one ops/check.mjs starts (ops/dev.mjs --seed), started once if any planned
   check declares `server: true` in gates/registry.mjs, and killed when the pass ends. A check
   that declares it and finds no rig is told so in its own output rather than silently falling
   back to a default. */
const RIG_PORT = Number(process.env.BSI_AUDIT_PORT || 8901);
const RIG_KEY = 'local-audit-key';
const RIG_PW = 'local-demo-1';
let rigChild = null;
let rigEnv = null;

async function startRig() {
  const child = spawn(process.execPath, [join(PKG, 'ops/dev.mjs'), '--seed'], {
    env: { ...process.env, PORT: String(RIG_PORT), BOOTSTRAP_SECRET: RIG_KEY },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 400));
    if (/the site is at/.test(log)) break;
    if (child.exitCode !== null) break;
  }
  if (!/the site is at/.test(log)) {
    try { child.kill(); } catch {}
    return null;
  }
  rigChild = child;
  return { SITE: 'http://127.0.0.1:' + RIG_PORT, BOOTSTRAP_SECRET: RIG_KEY, DEMO_PASSWORD: RIG_PW };
}
function stopRig() { if (rigChild) { try { rigChild.kill(); } catch {} rigChild = null; } }

/* ----------------------------------------------------------------------------- running one */
function runOne(c) {
  return new Promise(res => {
    const file = join(PKG, c.file);
    const started = Date.now();
    if (!existsSync(file)) {
      return res({ ...c, state: 'MISSING', ms: 0, why: 'the file this check is registered as does not exist at ' + c.file, out: '' });
    }
    if (c.server && !rigEnv) {
      return res({ ...c, state: 'DID NOT RUN', ms: 0, out: '',
        why: 'it needs a running server and the local rig would not start — it was NOT allowed to fall back to its built-in address, which is the live site' });
    }
    const child = spawn(process.execPath, [file], {
      cwd: PKG, env: { ...process.env, BSI_ROOT: PKG, ...(c.server ? rigEnv : {}) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });""",
    "A CHECK THAT TALKS TO A SERVER MUST NEVER REACH PRODUCTION FROM A LOCAL PASS")

sub("ops/audit.mjs", "bring the rig up before the lanes and take it down after",
    """const t0 = Date.now();
const results = [];""",
    """const t0 = Date.now();
const results = [];

/* Up before the lanes, down in the finally below. Started only when something actually needs
   it, so a pass with no server checks costs nothing. */
if (live.some(c => c.server)) {
  rigEnv = await startRig();
  if (!JSONOUT) console.log(rigEnv
    ? '\\n  a local copy of the site is running at ' + rigEnv.SITE + ' for the check(s) that need one'
    : '\\n  the local copy would not start — the check(s) that need one are reported as DID NOT RUN rather than pointed at the live site');
}""",
    "Up before the lanes, down in the finally below")

sub("ops/audit.mjs", "take the rig down when the pass ends",
    """for (const c of browserChecks) results.push(await runOne(c));

const totalMs = Date.now() - t0;""",
    """for (const c of browserChecks) results.push(await runOne(c));

stopRig();

const totalMs = Date.now() - t0;""",
    "stopRig();\n\nconst totalMs")

# ------------------------------------------- 5 · the three panes nothing walks
sub("gates/routes.json", "walk the three admin screens that were in no list",
    """    "#/admin/editlog",
    "#/admin/events",
    "#/admin/eventsfile",
""",
    """    "#/admin/editlog",
    "#/admin/eventroles",
    "#/admin/events",
    "#/admin/eventsfile",
    "#/admin/eventtypes",
    "#/admin/eventweekly",
""",
    '"#/admin/eventweekly"')

# ---------------------------------------------------------------- report
w = max(len(r) for r, _, _ in edits)
print()
for rel, label, state in edits:
    print(f"  {rel:<{w}}  {state:<14} {label}")
print()
if problems:
    print("PROBLEMS — nothing was written:")
    for p in problems: print("   " + p)
    sys.exit(1)
if not APPLY:
    print(f"  {len(pending)} file(s) would change. Re-run with --apply.")
    sys.exit(0)
for rel, text in pending.items():
    os.makedirs(os.path.dirname(os.path.join(ROOT, rel)), exist_ok=True)
    write(rel, text)
print(f"  {len(pending)} file(s) written.")
