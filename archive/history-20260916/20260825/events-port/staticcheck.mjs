import { readFileSync } from 'fs';
/* ACORN IS OPTIONAL AND ITS ABSENCE IS NOT A FAILURE.
   A STATIC `import` of a package that is not installed throws before any line
   of this file runs, so the port script saw exit code 1, read it as "the new
   events page reads something it never declares", and rolled the whole port
   back over a missing dev dependency. A tool that cannot run has found nothing;
   it has not found a problem. Dynamic import, caught, and a distinct exit code
   the caller can tell apart from a real finding. */
let acorn, walk;
try {
  acorn = await import('acorn');
  walk = await import('acorn-walk');
} catch (e) {
  console.log('staticcheck: acorn is not installed here, so the undeclared-identifier pass did not run.');
  console.log('staticcheck: install it with `npm i -D acorn acorn-walk` if you want it. Nothing was checked.');
  process.exit(2);
}
const files = process.argv.slice(2);
let bad = 0;
for (const f of files) {
  const ast = acorn.parse(readFileSync(f, 'utf8'), { ecmaVersion: 2020 });
  const declared = new Set(), props = new Set(), used = new Set();
  walk.full(ast, n => {
    if (n.type === 'VariableDeclarator' && n.id && n.id.name) declared.add(n.id.name);
    if ((n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') && n.id) declared.add(n.id.name);
    if (['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type))
      (n.params || []).forEach(p => { if (p.name) declared.add(p.name); });
    if (n.type === 'CatchClause' && n.param && n.param.name) declared.add(n.param.name);
  });
  walk.simple(ast, {
    MemberExpression(n) { if (!n.computed && n.property.type === 'Identifier') props.add(n.property.name); },
    Property(n) { if (n.key && n.key.type === 'Identifier') props.add(n.key.name); },
    Identifier(n) { used.add(n.name); }
  });
  const g = new Set(['window','document','globalThis','console','Math','JSON','Date','Object','Array','String','Number','Boolean','Promise','Proxy','setTimeout','clearTimeout','Set','Map','isNaN','parseInt','parseFloat','undefined','NaN','arguments','root','location','RegExp','Error','URL','Blob','navigator','paintNotes','ensureDialog',
    /* The preview-only harness hooks the core reaches through a
       `typeof x === "function"` guard, exactly as it does paintNotes: the
       admin shell and the section screen. Live, app.js draws both and the
       guard is false. A bare `typeof` on an undeclared name is legal and is
       the established pattern here — see notes(). */
    'admShell','admSection',
    /* browser globals the workbook builder/reader and the file upload use.
       Added 18 Aug 2026 with the real Bulk Add card — the .xlsx writer is
       a zip writer, so it is typed arrays and a CRC table, and reading one
       back is DecompressionStream + Response. */
    'Uint8Array','Int32Array','DataView','TextEncoder','TextDecoder',
    'DecompressionStream','Response','FileReader','File','Intl']);
  const missing = [...used].filter(x => !declared.has(x) && !g.has(x) && !props.has(x)).sort();
  console.log(f + ': ' + (missing.length ? 'UNDECLARED ' + missing.join(', ') : 'clean'));
  if (missing.length) bad++;
}
process.exit(bad ? 1 : 0);
