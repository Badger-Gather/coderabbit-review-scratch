/* scan_app_strings.mjs — every stamped string in app.js, as JSON, for export_copy.py.

   Emits one record per ed/edt/edb/edf call: its key, its built-in text, the wrapper used,
   the enclosing function, and for edf the placeholder names.

   PARSE, NEVER MATCH. app.js nests single-quoted HTML inside double-quoted JS, so a /"..."/
   regex runs straight across live code — the first count of this file that way returned
   fragments like `').value = stripTags(e.description); $('` as copy and was out by 3.4x.

     node repo/scripts/scan_app_strings.mjs [path/to/app.js]
*/
import { readFileSync } from 'fs';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const FILE = process.argv[2] || 'repo/assets/js/app.js';
const src = readFileSync(FILE, 'utf8');
/* The server's files are ES modules (import/export), read as modules; app.js and the page scripts stay scripts. */
const ast = acorn.parse(src, FILE.endsWith('.mjs') ? { ecmaVersion: 'latest', sourceType: 'module', locations: true }
                                                  : { ecmaVersion: 2020, locations: true });

const spans = [];
walk.full(ast, n => {
  if (n.type === 'FunctionDeclaration' && n.id) spans.push({ name: n.id.name, s: n.start, e: n.end });
  if (n.type === 'VariableDeclarator' && n.id && n.id.type === 'Identifier' && n.init &&
      (n.init.type === 'FunctionExpression' || n.init.type === 'ArrowFunctionExpression'))
    spans.push({ name: n.id.name, s: n.start, e: n.end });
});
spans.sort((a, b) => (b.e - b.s) - (a.e - a.s));
const fnAt = pos => { let best = null; for (const sp of spans) if (pos >= sp.s && pos < sp.e) best = sp; return best ? best.name : '(top level)'; };

/* WHERE THE WORDS APPEAR, AD4OCT-2 (4 October 2026). His ask: the editor's hidden-text list grouped
   "by where the words appear: pop-up, message, tooltip, empty state". Read off the call site, never off
   the words alone:
     t  tooltip or label  — the value of title / aria-label / ariaLabel / placeholder / alt, or an
                            `aria: { label }`
     m  message           — handed to toast() / say() / msg() and kin, thrown, or worded as a result
                            ("Unable to …", "Saved.")
     e  empty state       — "No …", "Nothing …", "Nobody …", or a key that names itself empty
     p  pop-up            — written inside a function that opens a dialog
     ''                   — anything else on the page */
const DIALOG_CALL = /^(dialog|appDialog|openDialog|confirmDialog|showModal)$/;
const dialogFns = new Set();
walk.full(ast, n => {
  if (n.type !== 'CallExpression') return;
  const c = n.callee, nm = c.type === 'Identifier' ? c.name : (c.type === 'MemberExpression' && c.property.type === 'Identifier' ? c.property.name : '');
  if (DIALOG_CALL.test(nm)) dialogFns.add(fnAt(n.start));
});
const MSG_CALL = /^(toast|say|msg|flash|announce|notify|showMsg|setMsg|note|alert|status|err|fail|warn)$/;
const TIP_PROP = /^(title|aria-label|ariaLabel|placeholder|alt)$/;
function whereOf(call, anc, key, text) {
  const par = anc[anc.length - 2], gp = anc[anc.length - 3];
  const pk = x => x && x.type === 'Property' ? (x.key.type === 'Identifier' ? x.key.name : String(x.key.value)) : '';
  if (par && par.type === 'Property' && TIP_PROP.test(pk(par))) return 't';
  if (par && par.type === 'Property' && pk(par) === 'label' && gp && gp.type === 'ObjectExpression' && pk(anc[anc.length - 4]) === 'aria') return 't';
  for (let i = anc.length - 2; i >= 0; i--) {
    const a = anc[i];
    if (a.type === 'NewExpression' && a.callee.type === 'Identifier' && a.callee.name === 'Error') return 'm';
    if (a.type === 'CallExpression') {
      const c = a.callee, nm = c.type === 'Identifier' ? c.name : (c.type === 'MemberExpression' && c.property.type === 'Identifier' ? c.property.name : '');
      if (MSG_CALL.test(nm)) return 'm';
      if (nm === 'setAttribute' && a.arguments[0] && a.arguments[0].type === 'Literal' && TIP_PROP.test(String(a.arguments[0].value))) return 't';
    }
  }
  const t = String(text || '');
  if (/^(Unable to|Saved|Deleted|Hidden\.|Restored|Imported|Copied|Renamed|Added|Removed)\b/.test(t) || /:(toast|msg|err|error)[:-]/.test(key)) return 'm';
  if (/^(No |Nothing|Nobody|None)\b/.test(t) || /(^|:|-)(empty|none|nobody|nothing)(-|$)/.test(key.split(':').pop())) return 'e';
  if (dialogFns.has(fnAt(call.start))) return 'p';
  return '';
}
const out = [];
walk.fullAncestor(ast, (n, anc) => {
  if (n.type !== 'CallExpression') return;
  {
    const w = n.callee.type === 'Identifier' ? n.callee.name : null;
    /* fmtSrv joined the list 10 December 2026 (Connect audit set F3, gap G-B1): a direct
       fmtSrv("srv:…", …) call is the same server wording as the fmt alias, and a scanner
       that recognised only the alias left 21 keyed server strings out of the copy index —
       runtime-ready but undiscoverable in every editor surface. */
    if (!['ed', 'edt', 'edb', 'edf', 'edfb', 'edbh', 'edth', 'fmt', 'fmtSrv'].includes(w)) return;
    /* fmt(key, tpl, vars) and ed(key, text, …) put the key first and the words second, so one
       read covers both. fmt's key is the only thing anchoring a server message to a row: the
       server takes no runtime override, so nothing else in the call identifies the sentence. */
    const [k, t] = n.arguments;
    if (!k || k.type !== 'Literal' || typeof k.value !== 'string') return;
    const rec = { key: k.value, wrapper: w, line: k.loc.start.line, fn: fnAt(k.start) };
    if (t && t.type === 'Literal' && typeof t.value === 'string') {
      rec.text = t.value;
      /* Offsets + the literal exactly as written, so an importer can replace the string in
         place — same quote character, same surrounding bytes — instead of reformatting it. */
      rec.tStart = t.start; rec.tEnd = t.end; rec.raw = src.slice(t.start, t.end);
    }
    else rec.computed = true;                       /* a key with an expression for its text */
    if (['edf', 'edfb', 'fmt', 'fmtSrv'].includes(w) && rec.text) rec.placeholders = [...new Set([...rec.text.matchAll(/\{(\w+)\}/g)].map(m => m[1]))];
    if (w === 'ed' && n.arguments[2] && n.arguments[2].type === 'Literal') rec.tag = n.arguments[2].value;
    rec.where = whereOf(n, anc, rec.key, rec.text);
    out.push(rec);
  }
});
out.sort((a, b) => a.line - b.line);
console.log(JSON.stringify(out, null, 1));
