/* link-names.mjs — every directorate photo-strip link carries the registry's own name.

   THE FAULT, audit CON-02, 30 November 2026. dpPhotoStrip() drew each of the six
   gallery photos as a link to the photo library whose only content was the picture,
   drawn with an empty alt — so a screen reader tabbed to six links announced as
   nothing on every directorate page that carries the strip. The registry already
   held each photo's caption and alt; the renderer simply never used them. WCAG 2.4.4
   and 4.1.2, and the cleanest machine-detectable failure in the audit.

   THE RULE. dpPhotoStrip() is run on its own real code, lifted out of app.js with
   acorn and fed the REAL registry and the REAL image manifest: every strip link it
   draws must carry a name, the name must be the registry caption for that photo, and
   the picture's alt must be the registry alt. The words are the registry's, so this
   gate compares the renderer against the content, never against a copy of it. A
   gate's result is its stdout, not its exit code. It prints findings and exits 0.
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

const fns = extract(readFileSync(APP, 'utf8'), ['esc', 'imgSrc', 'markSrc', 'photo', 'dpPhotoStrip']);
for (const need of ['esc', 'imgSrc', 'markSrc', 'photo', 'dpPhotoStrip']) {
  if (!fns[need]) find('P1', 'extract', 'could not lift ' + need + '() out of app.js',
    'a gate cannot test what it cannot find — the function was renamed or moved, and this gate needs updating, not exempting');
}

const unesc = (s) => String(s == null ? '' : s)
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

let html = null;
if (!findings.length) {
  try {
    const registry = JSON.parse(readFileSync(ROOT + '/repo/modules/registry.json', 'utf8'));
    const man = readFileSync(ROOT + '/repo/assets/js/img-manifest.js', 'utf8');
    const IMG_PATHS = JSON.parse(man.slice(man.indexOf('{'), man.lastIndexOf('}') + 1));
    const plain = (k, t) => String(t == null ? '' : t);
    const strip = new Function('IMG', 'IMG_PATHS', 'DATA', 'ed', 'edt', 'edb', 'icon',
      fns.esc + '\n' + fns.imgSrc + '\n' + fns.markSrc + '\n' + fns.photo + '\n' + fns.dpPhotoStrip + '\nreturn dpPhotoStrip;')(
      { 'bss-mark.png': 'assets/img/bss-mark.png' }, IMG_PATHS, { registry }, plain, plain, plain, () => '');
    html = strip('engagement');

    const gallery = {};
    (registry.gallery || []).forEach((g) => { if (g && g.photo) gallery[g.photo] = g; });
    const files = Object.keys(IMG_PATHS).filter((f) => /^g\d+\.jpg$/i.test(f)).sort();
    const blocks = html.split('<a class="dp-shot').slice(1);
    if (blocks.length !== files.length) {
      find('P1', 'strip-count', 'the strip drew ' + blocks.length + ' link(s) for ' + files.length + ' gallery photo(s)',
        'the renderer and the manifest disagree about the gallery — one of them changed without the other');
    }
    for (const block of blocks) {
      const file = (block.match(/data-block="shot:([^"]+)"/) || [])[1] || '(unknown file)';
      const label = unesc((block.match(/aria-label="([^"]*)"/) || [])[1] || '');
      const alt = unesc((block.match(/<img[^>]*? alt="([^"]*)"/) || [])[1] || '');
      const g = gallery[file] || {};
      if (!label && !alt) {
        find('P1', 'nameless-link', file + ' draws a strip link with no accessible name',
          'the CON-02 fault: the link\'s only content is a picture with an empty alt, announced as nothing');
      }
      if (g.caption && label !== g.caption) {
        find('P1', 'link-name', file + '\'s link is named "' + label + '", not the registry caption',
          'the name is the registry\'s own word for the photo ("' + g.caption + '"), carried on the link itself');
      }
      if (g.alt && alt !== g.alt) {
        find('P1', 'image-alt', file + '\'s picture carries alt "' + alt + '", not the registry alt',
          'the registry holds "' + g.alt + '" for this photo; the renderer reads it from there, never from a copy');
      }
    }
  } catch (e) {
    find('P1', 'extract', 'dpPhotoStrip() would not run on its own', String(e && e.message || e));
  }
}

console.log('link-names — dpPhotoStrip() run against the real registry and manifest');
for (const f of findings) console.log('  ' + f.sev + '  ' + f.tag.padEnd(18) + f.what + '\n      ' + f.detail);
console.log('\n' + findings.filter(f => f.sev === 'P1').length + ' P1, ' +
  findings.filter(f => f.sev === 'P2').length + ' P2');
