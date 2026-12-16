/* photo-fallback.mjs — a remote picture's fallback is a picture that ships.

   THE FAULT, audit CON-01, 30 November 2026. photo()'s onerror fallback was built from
   the resolved source itself. For a shipped file that is right: the shipped file is the
   floor an edit-layer override needs under it. But when the value IS an address — a
   person's Drive photograph in dpLeadership, a director's pasted link — imgSrc returns
   it unchanged, so the "fallback" re-requested the identical failing address and the
   picture stayed broken. The shipped-images gate closed the module half of CON-01 (the
   shipped defaults were themselves Drive URLs); this gate closes the other half, the
   fallback, which no module file can show.

   THE RULE. photo() is run three ways, on its own real code, lifted out of app.js with
   acorn and given the manifest's own shape: a remote address must still be TRIED first
   and must fall back to the shipped mark; a shipped file must fall back to itself; a
   data URL must pass through untouched. A gate's result is its stdout, not its exit
   code. It prints findings and exits 0.
*/
import { readFileSync } from 'fs';
import * as acorn from 'acorn';

const ROOT = process.env.BSI_ROOT || '.';
const APP = ROOT + '/repo/assets/js/app.js';

const findings = [];
const find = (sev, tag, what, detail) => findings.push({ sev, tag, what, detail });

function extract(src, names) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  const out = {};
  (function walk(n) {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'FunctionDeclaration' && n.id && names.includes(n.id.name)) out[n.id.name] = src.slice(n.start, n.end);
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v.type === 'string') walk(v);
    }
  })(ast);
  return out;
}

const fns = extract(readFileSync(APP, 'utf8'), ['esc', 'imgSrc', 'markSrc', 'photo']);
for (const need of ['esc', 'imgSrc', 'markSrc', 'photo']) {
  if (!fns[need]) find('P1', 'extract', 'could not lift ' + need + '() out of app.js',
    'a gate cannot test what it cannot find — the function was renamed or moved, and this gate needs updating, not exempting');
}

let photo = null;
if (!findings.length) {
  try {
    photo = new Function('IMG', 'IMG_PATHS',
      fns.esc + '\n' + fns.imgSrc + '\n' + fns.markSrc + '\n' + fns.photo + '\nreturn photo;')(
      { 'bss-mark.png': 'assets/img/bss-mark.png' },
      { 'hero-hub.jpg': 'photos/hero-hub.jpg' });
  } catch (e) {
    find('P1', 'extract', 'photo() would not run on its own', String(e && e.message || e));
  }
}

if (photo) {
  const srcOf = (html) => { const m = html.match(/ src="([^"]*)"/); return m ? m[1] : null; };
  const floorOf = (html) => { const m = html.match(/this\.src='([^']*)'/); return m ? m[1] : null; };

  const DEAD = 'https://lh3.googleusercontent.com/d/DEAD=w1200';
  let html = photo('gate:remote', DEAD, '', 'A test picture');
  if (srcOf(html) !== DEAD) {
    find('P1', 'remote-first', 'a remote picture is no longer the first thing tried',
      'src is ' + srcOf(html) + ' — the address a director or a roster holds is the picture, and the fallback is only for when it fails');
  } else if (floorOf(html) === DEAD) {
    find('P1', 'remote-floor', 'a remote picture falls back to itself',
      'onerror sets src to the same failing address — the CON-01 fault. A remote source has no floor of its own; it falls back to the shipped mark');
  } else if (floorOf(html) !== 'assets/img/bss-mark.png') {
    find('P1', 'remote-floor', 'a remote picture falls back to ' + floorOf(html),
      'not the shipped mark (assets/img/bss-mark.png) — the floor has to be a picture that ships with the site');
  }

  const LOCAL = 'assets/img/photos/hero-hub.jpg';
  html = photo('gate:local', 'hero-hub.jpg', '', 'A test picture');
  if (srcOf(html) !== LOCAL) {
    find('P1', 'local-src', 'a shipped file no longer resolves to its bundled path', 'src is ' + srcOf(html) + ', expected ' + LOCAL);
  } else if (floorOf(html) !== LOCAL) {
    find('P1', 'local-floor', 'a shipped picture no longer falls back to itself',
      'onerror lands on ' + floorOf(html) + ' — an edit-layer override that fails would be left on the fallback instead of the shipped picture');
  }

  const DATAURL = 'data:image/png;base64,iVBORw0KGgo=';
  html = photo('gate:data', DATAURL, '', '');
  if (srcOf(html) !== DATAURL) {
    find('P1', 'data-src', 'a data-URL picture is no longer passed through untouched', 'src is ' + srcOf(html));
  }
}

console.log('photo-fallback — photo() run three ways: a remote address, a shipped file, a data URL');
for (const f of findings) console.log('  ' + f.sev + '  ' + f.tag.padEnd(18) + f.what + '\n      ' + f.detail);
console.log('\n' + findings.filter(f => f.sev === 'P1').length + ' P1, ' +
  findings.filter(f => f.sev === 'P2').length + ' P2');
