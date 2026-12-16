/* placeholders.mjs — a rewrite cannot drop or rename a placeholder.

   edf(key, "Due in {days} days · {date}", { days: n, date: txt }) makes an assembled sentence
   one editable string. That is the point: Nicholas edits the whole sentence, including where
   the number sits. It is also the risk. A rewrite to "Due soon" silently deletes the number a
   member needs, and a rewrite to "Due in {day} days" leaves the literal text "{day}" on screen.

   Neither failure throws. Both render. This gate is the thing that notices.

   THREE CHECKS
   ------------
   1. every {placeholder} in a template has a value supplied — otherwise it renders as "{days}"
   2. every value supplied is used by its template — otherwise a rename has orphaned it and the
      number has vanished from the sentence
   3. nothing on the built page renders a literal "{word}" — the runtime confirmation that
      checks 1 and 2 are actually load-bearing

   A gate's result is its stdout, not its exit code. It prints findings and exits 0.
*/
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const ROOT = process.env.BSI_ROOT || '.';
const APP = ROOT + '/repo/assets/js/app.js';
const APP_SRC = readFileSync(APP, 'utf8');
const PREVIEW = ROOT + '/preview/Badger_Supports_Intranet_PREVIEW.html';

const findings = [];
const find = (sev, tag, what, detail) => findings.push({ sev, tag, what, detail });

const src = readFileSync(APP, 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2020, locations: true });

const PH = /\{(\w+)\}/g;
const names = s => { PH.lastIndex = 0; const o = new Set(); let m; while ((m = PH.exec(s))) o.add(m[1]); return o; };

let n = 0;
walk.simple(ast, {
  CallExpression(node) {
    if (!(node.callee.type === 'Identifier' && ['edf', 'edfb'].includes(node.callee.name))) return;
    n++;
    const [k, tpl, vars] = node.arguments;
    const line = node.loc.start.line;
    const key = k && k.type === 'Literal' ? k.value : '(computed key)';

    if (!tpl || tpl.type !== 'Literal' || typeof tpl.value !== 'string') {
      find('P1', 'edf-template', 'edf(' + key + ') has a computed template',
        'line ' + line + ' — the sentence has to be a literal or it cannot be exported');
      return;
    }
    const want = names(tpl.value);
    if (!want.size) {
      find('P2', 'edf-noplaceholder', 'edf(' + key + ') has no placeholder at all',
        'line ' + line + ' — nothing is substituted, so edt() is the honest wrapper');
    }
    const have = new Set();
    if (vars && vars.type === 'ObjectExpression') {
      for (const p of vars.properties) {
        if (p.type !== 'Property') continue;
        have.add(p.key.type === 'Identifier' ? p.key.name : String(p.key.value));
      }
    } else if (want.size) {
      find('P1', 'edf-novars', 'edf(' + key + ') supplies no values',
        'line ' + line + ' — {' + [...want].join('}, {') + '} would render literally');
      return;
    }
    const missing = [...want].filter(x => !have.has(x));
    const unused = [...have].filter(x => !want.has(x));
    if (missing.length)
      find('P1', 'edf-missing', 'edf(' + key + ') uses {' + missing.join('}, {') + '} with no value supplied',
        'line ' + line + ' — a member sees the braces');
    if (unused.length)
      find('P1', 'edf-unused', 'edf(' + key + ') supplies ' + unused.join(', ') + ' and the template never uses it',
        'line ' + line + ' — the value has been renamed or dropped out of the sentence');
  }
});

/* 4. fmt() — the server messages, and the two halves must say the same thing.

   A message templated in the Mock and left assembled in Code.gs is exactly the drift
   parity.mjs exists to catch, and it would be caught one release after the rewrite that
   caused it. Cheaper to compare the template strings directly: every fmt() template in one
   half has to appear verbatim in the other. */
function fmtCalls(path) {
  const out = [];
  let text;
  try { text = readFileSync(path, 'utf8'); } catch (e) { return out; }
  const tree = acorn.parse(text, { ecmaVersion: 2020, locations: true });
  walk.simple(tree, {
    CallExpression(node) {
      if (!(node.callee.type === 'Identifier' && node.callee.name === 'fmt')) return;
      /* fmt(key, tpl, vars) — arg 0 is the export anchor, arg 1 is the sentence. Reading
         arg 0 as the template is precisely the confusion that put a key on the page. */
      const [k, tpl, vars] = node.arguments;
      if (!k || k.type !== 'Literal' || !String(k.value).startsWith('srv:')) {
        out.push({ tpl: '', want: new Set(), have: new Set(), line: node.loc.start.line, unkeyed: true });
        return;
      }
      if (!tpl || tpl.type !== 'Literal' || typeof tpl.value !== 'string') return;
      const have = new Set();
      if (vars && vars.type === 'ObjectExpression')
        for (const p of vars.properties)
          if (p.type === 'Property') have.add(p.key.type === 'Identifier' ? p.key.name : String(p.key.value));
      out.push({ tpl: tpl.value, want: names(tpl.value), have, line: node.loc.start.line, key: k.value });
    }
  });
  return out;
}
const halves = { 'app.js': fmtCalls(APP), 'Code.gs': fmtCalls(ROOT + '/repo/apps-script/Code.gs') };
for (const [half, calls] of Object.entries(halves)) {
  for (const c of calls) {
    if (c.unkeyed) {
      find('P1', 'fmt-unkeyed', half + ' has an fmt() call with no srv: key',
        'line ' + c.line + ' — fmt(key, tpl, vars); a two-argument call renders the key');
      continue;
    }
    const missing = [...c.want].filter(x => !c.have.has(x));
    const unused = [...c.have].filter(x => !c.want.has(x));
    if (missing.length)
      find('P1', 'fmt-missing', half + ' fmt() uses {' + missing.join('}, {') + '} with no value supplied',
        'line ' + c.line + ' — a director sees the braces');
    if (unused.length)
      find('P1', 'fmt-unused', half + ' fmt() supplies ' + unused.join(', ') + ' and the template never uses it',
        'line ' + c.line + ' — the value has dropped out of the sentence');
  }
}
const tplsOf = h => new Set(halves[h].filter(c => !c.unkeyed).map(c => c.key + '\u0000' + c.tpl));
/* ONLY THE MOCK IS THE SERVER'S DOUBLE. app.js also calls fmt() outside it — a taxonomy
   label, a notification title — and those are client text that happens to share the srv:
   namespace. Comparing them against a backend they were never meant to come from reported
   real strings as drift. The span is the Mock's own function; everything else in the file is
   the client. */
const MOCK_START = APP_SRC.indexOf('var Mock = (function () {');
const MOCK_END = MOCK_START === -1 ? -1 : APP_SRC.indexOf('\n  function api(', MOCK_START);
const inMockSpan = (line) => {
  if (MOCK_START === -1 || MOCK_END === -1) return true;
  const upto = APP_SRC.slice(0, MOCK_START).split('\n').length;
  const end = APP_SRC.slice(0, MOCK_END).split('\n').length;
  return line >= upto && line <= end;
};
const tplsOfMock = () => new Set(
  halves['app.js'].filter(c => !c.unkeyed && inMockSpan(c.line)).map(c => c.key + '\u0000' + c.tpl));

const A = tplsOfMock(), G = tplsOf('Code.gs');

/* WHERE THE SERVER'S WORDING LIVES NOW. The Netlify function does not use fmt() keys — it
   returns the sentence itself — so a key-for-key comparison against it would report every
   message as missing. What still matters is unchanged: a sentence the demo shows and the
   server never says is a promise the build cannot keep. So when the new backend is present,
   compare the WORDS. An interpolated message is matched on the run of text before its first
   value, because "The column "{col}" is not a field" and a template literal that builds the
   same sentence are the same promise written two ways. */
const netDir = [ROOT + '/netlify', ROOT + '/site/netlify'].find(d => existsSync(d + '/functions/api.mjs'));
let backendText = '';
if (netDir) {
  backendText = readFileSync(netDir + '/functions/api.mjs', 'utf8');
  for (const sub of ['actions', 'lib']) {
    const dir = netDir + '/' + sub;
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.mjs')) backendText += '\n' + readFileSync(join(dir, f), 'utf8');
    }
  }
}
/* The Mock's template is read as a VALUE, its escapes already undone; the backend is read as
   SOURCE. So `"No account is named \"{name}\"."`, said word for word by both halves, read as
   drift (20 Oct 2026). Undo the source's quote escapes before comparing. */
const backendWords = backendText.replace(/\\(["'`])/g, '$1').replace(/\s+/g, ' ');
const saidByBackend = (tpl) => {
  const stem = String(tpl).split('{')[0].trim().replace(/\s+/g, ' ');
  if (stem.length < 8) return true;            // too short to be evidence either way
  return backendWords.includes(stem);
};

const onlyApp = netDir
  ? [...A].filter(t => !saidByBackend(t.split('\u0000')[1] || ''))
  : [...A].filter(t => !G.has(t));
const onlyGs = [...G].filter(t => !A.has(t));
/* The two directions are not equally dangerous, and treating them the same made this check
   fire on 24 legitimate messages the moment Code.gs-only errors were keyed.

   MOCK-ONLY is a P1: a green gate proves the Mock, not the backend, so a sentence the demo
   returns and the server never does is a promise the build cannot keep in production.

   CODE.GS-ONLY is a P2: the server reaches states the Mock cannot — a bad request, a missing
   workbook id, a deployment that has not been set up. Those messages are real and belong in
   the export; the Mock having no counterpart is the expected shape, not drift. It is still
   worth printing, because a message that SHOULD be mirrored will be sitting in this list. */
if (onlyApp.length)
  find('P1', 'fmt-parity', onlyApp.length + ' sentence(s) the Mock returns that the backend never says',
    onlyApp.slice(0, 6).map(t => JSON.stringify(t.split('\u0000')[0])).join(' · '));
if (onlyGs.length)
  find('P2', 'fmt-serveronly', onlyGs.length + ' fmt() template(s) are in Code.gs only — states the Mock cannot reach',
    onlyGs.slice(0, 3).map(t => JSON.stringify(t.split('\u0000')[0])).join(' · '));

/* 3. the runtime confirmation */
if (existsSync(PREVIEW)) {
  /* The fold inlines every script, and app.js is full of `${moduleId}` in comments and
     template literals. Scanning the raw file finds those and reports the build's own source
     as copy on the page — strip the scripts and styles first, or this check only ever fires
     on itself. */
  const html = readFileSync(PREVIEW, 'utf8')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const built = [...html.matchAll(/>([^<>]*\{[a-z]\w*\}[^<>]*)</gi)].map(m => m[1].trim()).slice(0, 5);
  if (built.length)
    find('P1', 'edf-onpage', built.length + ' place(s) in the built page show a literal placeholder',
      built.join(' · '));
}

/* ---------------------------------------------------------- a function printed, not called
   `'<p>' + PHOTO_HELP + "</p>"` puts the function's SOURCE CODE on the page. JavaScript
   concatenates a function into a string without a murmur, so it survives every parse, every
   lint and every gate that reads structure — and it is only visible to somebody LOOKING at the
   page. Nicholas found three of them with a screenshot on 1 August 2026, under the file picker
   on the events form, the announcements form and the profile photo control.

   Structural and cheap: walk the AST for a binary `+` whose operand is a bare identifier that
   the file also declares as a FUNCTION. Derived from the declarations, never a list of names —
   the next helper written the same way is caught on the day it ships. */
{
  const declaredFns = new Set();
  walk.full(ast, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id) declaredFns.add(node.id.name);
    if (node.type === 'VariableDeclarator' && node.id && node.id.type === 'Identifier' && node.init &&
        (node.init.type === 'FunctionExpression' || node.init.type === 'ArrowFunctionExpression'))
      declaredFns.add(node.id.name);
  });
  /* SHADOWING IS THE WHOLE DIFFICULTY. `done`, `route` and `field` are all module-level
     function names AND all used as parameter names elsewhere — the first version of this check
     reported three of those and zero real ones, which would have been worse than no check at
     all: a gate that cries wolf gets its findings skimmed, and the real one was sitting in the
     same list. So an identifier only counts when NO enclosing function binds that name as a
     parameter or a local declaration.

     SCOPED, 20 Oct 2026. Only named functions used to be asked, so `function (n) { … "" + n }`
     inside a helper read as printing the module's n() — 35 false findings. Asking every
     function instead, the old body walk then found each module-level declaration inside the
     file's own wrapper and called every name shadowed, and the gate went blind (its calibration
     caught it). So a function is asked only about ITS OWN scope — nested functions are not
     walked — and only a NON-function binding shadows: a name that still holds a function is
     still the bug when it is printed. */
  const valueIsFn = (n) => n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression');
  const bindsName = (fn, name) => {
    if (!fn) return false;
    if ((fn.params || []).some((prm) => prm.type === 'Identifier' && prm.name === name)) return true;
    let found = false;
    walk.recursive(fn.body || {}, null, {
      FunctionDeclaration() {}, FunctionExpression() {}, ArrowFunctionExpression() {},
      VariableDeclarator(nd, st, c) {
        if (nd.id && nd.id.type === 'Identifier' && nd.id.name === name && !valueIsFn(nd.init)) found = true;
        if (nd.init) c(nd.init, st);
      },
      CatchClause(nd, st, c) {
        if (nd.param && nd.param.type === 'Identifier' && nd.param.name === name) found = true;
        c(nd.body, st);
      },
    }, walk.base);
    return found;
  };
  const printed = [];
  walk.ancestor(ast, {
    Identifier(node, _state, ancestors) {
      if (!declaredFns.has(node.name)) return;
      const parent = ancestors[ancestors.length - 2];
      if (!parent || parent.type !== 'BinaryExpression' || parent.operator !== '+') return;
      const fns = ancestors.filter((a) => /Function(Declaration|Expression)|ArrowFunctionExpression/.test(a.type));
      /* the outermost declaration of the name is the one being printed; a nearer binding means
         this identifier is something else entirely */
      const shadowed = fns.some((f) => (!f.id || f.id.name !== node.name) && bindsName(f, node.name));
      if (!shadowed) printed.push(node.name + ' at line ' + node.loc.start.line);
    },
  });
  if (printed.length)
    find('P1', 'fn-not-called', printed.length + ' place(s) concatenate a FUNCTION into a string instead of calling it',
      [...new Set(printed)].slice(0, 8).join(' · ') + ' — add the brackets');
}

/* ------------------------------------------------- 5. placeholder phrases
   THE WORDS THAT MEAN "NOT WRITTEN YET", standing where a member reads. The token
   checks above prove a sentence keeps its numbers; nothing here proved a tile was
   not still promising instead of saying. Three tiles on the front door read
   "In progress." until somebody found them by reading (5 October 2026 sweep), and
   they survived every gate this file runs, because every gate was checking the
   shape of the copy and none was checking for the phrases themselves.

   Scanned: the editable defaults in the shipped scripts (the second argument of
   edt/edb/edf/edfb calls, read off the AST, so a comment naming a phrase is not
   a finding) and every string in the content modules. NOT scanned, by design:
   the authored and adopted documents - ai-policy, spill-ai-policy, compliance,
   competencies, phishing, skills-guide, compass-bank and legal are transcribed,
   adopted or written elsewhere and verified against their sources; a phrase in
   one of them is content to raise with its author, not a defect this gate names.
   "In progress" is not on the list either: it is a state word the site uses on
   purpose (copy:inProgress, the goals state), and the defect was never the word
   but a tile that said nothing else. A find is a member-facing defect, printed
   like any other finding here; it is not a failure of the token checks, which
   keep their own tags and their own lines above. */
{
  const PHRASES = ['coming soon', 'coming shortly', 'under construction',
    'lorem ipsum', 'to be announced', 'work in progress'];
  const phraseIn = (text) => {
    const t = String(text || '').toLowerCase();
    return PHRASES.find((ph) => t.includes(ph)) || '';
  };
  const JS_FILES = ['repo/assets/js/app.js', 'repo/assets/js/pages/events.js',
    'repo/assets/js/ui/components.js', 'repo/assets/js/ui/shell.js',
    'repo/assets/js/module-skills.js'];
  for (const rel of JS_FILES) {
    let tree;
    try { tree = acorn.parse(readFileSync(ROOT + '/' + rel, 'utf8'), { ecmaVersion: 2020, locations: true }); }
    catch (e) { continue; }
    walk.simple(tree, {
      CallExpression(node) {
        if (!(node.callee.type === 'Identifier' && ['edt', 'edb', 'edf', 'edfb'].includes(node.callee.name))) return;
        const tpl = node.arguments[1];
        if (!tpl || tpl.type !== 'Literal' || typeof tpl.value !== 'string') return;
        const ph = phraseIn(tpl.value);
        if (!ph) return;
        const k = node.arguments[0];
        const key = k && k.type === 'Literal' ? String(k.value) : '(computed key)';
        find('P1', 'phrase', rel.split('/').pop() + ' ' + key + ' says "' + ph + '"',
          'line ' + node.loc.start.line + ' - ' + JSON.stringify(tpl.value.slice(0, 80)));
      }
    });
  }
  const AUTHORED = new Set(['ai-policy.json', 'spill-ai-policy.json', 'compliance.json',
    'competencies.json', 'phishing.json', 'skills-guide.json', 'compass-bank.json', 'legal.json']);
  const modDir = ROOT + '/repo/modules';
  for (const f of readdirSync(modDir)) {
    if (!f.endsWith('.json') || AUTHORED.has(f)) continue;
    let data;
    try { data = JSON.parse(readFileSync(join(modDir, f), 'utf8')); } catch (e) { continue; }
    const walkJson = (v, path) => {
      if (typeof v === 'string') {
        const ph = phraseIn(v);
        if (ph) find('P1', 'phrase', f + ' ' + path + ' says "' + ph + '"',
          JSON.stringify(v.slice(0, 80)));
        return;
      }
      if (Array.isArray(v)) { v.forEach((x, i) => walkJson(x, path + '.' + i)); return; }
      if (v && typeof v === 'object') for (const k of Object.keys(v)) walkJson(v[k], path ? path + '.' + k : k);
    };
    walkJson(data, '');
  }
}

console.log('placeholders — ' + n + ' edf()/edfb() call(s) and ' +
  (halves['app.js'].length + halves['Code.gs'].length) + ' fmt() call(s) checked, both halves compared');
for (const f of findings) console.log('  ' + f.sev + '  ' + f.tag.padEnd(18) + f.what + '\n      ' + f.detail);
console.log('\n' + findings.filter(f => f.sev === 'P1').length + ' P1, ' +
  findings.filter(f => f.sev === 'P2').length + ' P2');
