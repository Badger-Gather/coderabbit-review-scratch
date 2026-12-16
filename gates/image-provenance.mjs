/* image-provenance.mjs — a shipped picture is the picture its record says it is.

   THE FAULT, 30 November – 1 December 2026. The broken-images fix stopped the Directorate
   cards showing broken pictures by repointing 38 dead Drive URLs at bundled files whose
   names matched the slots — hero-hub.jpg, area-engagement.jpg, g1.jpg and the rest. The
   names matched; the photographs did not. The bundled files were an older set that had sat
   in the repo since the v23 import, while the photographs members had actually been shown
   were Drive files production held as stored values. Every check passed — the pictures
   loaded, the right types answered, the byte sizes matched the repo — and Assembly 2
   published the wrong photographs live. Nicholas caught it from memory, after the publish.
   shipped-images.mjs, written by that same fix, asks only whether a shipped picture is a
   Drive URL; it cannot ask whether a bundled file is the RIGHT picture, because nothing
   recorded what the right picture was. This gate is that record, kept as a check.

   THE RECORD. gates/image-provenance.json names every file under repo/assets/img/ — the
   set the image manifest (repo/assets/js/img-manifest.js) resolves shipped names to —
   with the SHA-256 and byte size of its bundled bytes and the source those bytes came
   from: a Drive file ID where the picture has one, or the in-repo artwork it is.

   THE RULES, three of them.
     1. Every bundled image has an entry, and the entry's hash and size match the file on
        disk. Change a picture's bytes without changing its entry in the same commit and
        this gate fails: a silent swap is now a red check, not a publish. To change a
        picture deliberately, change the file and its entry together and record the new
        source — that is the whole ceremony, and it is deliberate on purpose.
     2. Every entry names a file that is still there. A record for a picture the site no
        longer ships is a record nobody can trust the rest of.
     3. Every picture a shipped default points at — a bare filename in repo/modules/*.json
        or an assets/img/ path inside one, section HTML included — resolves to a bundled
        file that has an entry. A default may not point at an unrecorded picture.

   WHAT THIS GATE DOES NOT DO, stated plainly. It proves a bundled picture is the picture
   its entry was written for; it cannot prove the entry itself names the right source.
   That half is a rule for the person making the change, and it stands in AGENTS.md:
   a fix that replaces shipped content proves each replacement against the original
   source — the Drive file fetched by its ID, or the live page's current picture — never
   against a filename that merely matches. The twelve Directorate photographs this
   manifest was seeded from were fetched that way in the restore of 1 December 2026.
   The compliance and style-guide entries began as "recorded, not byte-verified" —
   the 30 November fix had mapped their slots without fetching — and were verified the
   same way in the compliance and style-guide restore later on 1 December 2026, which
   fetched all nineteen of their Drive files and corrected eight first-seeding pairings
   that fetching showed to be wrong.

   A gate's result is its stdout, not its exit code. It prints findings and exits 0.
*/
import { readFileSync, readdirSync, existsSync, statSync } from 'fs';
import { createHash } from 'crypto';
import { join, relative } from 'path';

const ROOT = process.env.BSI_ROOT || '.';
const IMGDIR = join(ROOT, 'repo', 'assets', 'img');
const MANIFEST = join(ROOT, 'gates', 'image-provenance.json');
const MODDIR = join(ROOT, 'repo', 'modules');

const findings = [];
const find = (sev, tag, what, detail) => findings.push({ sev, tag, what, detail });

let record;
try { record = JSON.parse(readFileSync(MANIFEST, 'utf8')); }
catch (e) {
  console.log('image-provenance — the record at gates/image-provenance.json does not read: ' + e.message);
  console.log('\n1 P1, 0 P2');
  process.exit(0);
}
const entries = record.images || {};

/* Rule 1 and the file half of rule 2: walk the bundled images. */
const onDisk = [];
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    onDisk.push(relative(ROOT, full).split('\\').join('/'));
  }
};
walk(IMGDIR);

let checked = 0;
for (const rel of onDisk) {
  const e = entries[rel];
  if (!e) {
    find('P1', 'no-entry', rel + ' ships with the site and has no provenance entry',
      'add an entry to gates/image-provenance.json in the same commit: the file\'s SHA-256, ' +
      'its byte size, and the source the picture came from (a Drive file ID where it has one)');
    continue;
  }
  const bytes = readFileSync(join(ROOT, rel));
  const sha = createHash('sha256').update(bytes).digest('hex');
  checked++;
  if (sha !== e.sha256 || bytes.length !== e.bytes) {
    find('P1', 'bytes-changed', rel + ' is not the picture its provenance entry records',
      'the file on disk hashes to ' + sha.slice(0, 12) + '… at ' + bytes.length + ' bytes; the entry ' +
      'records ' + String(e.sha256).slice(0, 12) + '… at ' + e.bytes + ' bytes. If this change is ' +
      'deliberate, update the entry in the same commit and record the new source — a photograph is ' +
      'proved against the original it came from, never against a filename that matches.');
  }
}

/* The other half of rule 2: an entry for a file that is gone. */
for (const rel of Object.keys(entries)) {
  if (!existsSync(join(ROOT, rel))) {
    find('P1', 'entry-without-file', 'gates/image-provenance.json records ' + rel + ', which is not on disk',
      'the picture no longer ships; remove its entry in the same commit that removed the file');
  }
}

/* Rule 3: the pictures the shipped defaults point at. Bare names resolve the way the app
   resolves them — window.__IMG_PATHS__ from repo/assets/js/img-manifest.js, then the
   photos/ guess imgSrc() falls back to. */
let imgPaths = {};
try {
  const mf = readFileSync(join(ROOT, 'repo', 'assets', 'js', 'img-manifest.js'), 'utf8');
  imgPaths = JSON.parse(mf.slice(mf.indexOf('{'), mf.lastIndexOf('}') + 1));
} catch (e) { /* an unreadable manifest leaves every bare name unresolved, which rule 3 reports */ }

/* A reference is a picture's address, not a filename that occurs in prose. Three shapes
   count: an assets/img/ path anywhere (it occurs only as an address), a bare filename
   that IS the whole string (a field value, the registry/compliance shape), and a bare
   filename inside an src=/href=/url() in section HTML. The first version of this gate
   matched a bare filename anywhere and flagged the style guide's naming-convention
   example — "e.g. Flyer – Community Night – 2026-10-05.png", a filename in a sentence,
   not a picture the site serves. That was the gate being wrong, and the match was
   narrowed the same day rather than the finding exempted — the same correction
   shipped-images made for its Drive pattern. */
const PATHREF = /assets\/img\/[^\s"'\\]+/g;
const BARE = /^[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|gif|webp|svg)$/i;
const ATTR = /(?:src|href)\s*=\s*"([^"]+)"|(?:src|href)\s*=\s*'([^']+)'|url\(\s*"?([^")]+)"?\s*\)/g;
const IMGEXT = /\.(?:jpg|jpeg|png|gif|webp|svg)$/i;
let refs = 0;
const seenRef = new Set();
const checkRef = (ref, where) => {
  let rel = null;
  if (ref.startsWith('assets/img/')) rel = 'repo/' + ref;
  else if (imgPaths[ref]) rel = 'repo/assets/img/' + imgPaths[ref];
  else if (existsSync(join(ROOT, 'repo', 'assets', 'img', 'photos', ref))) rel = 'repo/assets/img/photos/' + ref;
  if (!rel) {
    find('P2', 'unresolved-reference', where + ' names ' + ref + ', which the image manifest does not resolve',
      'if this is a picture the site serves, it belongs under repo/assets/img/ with a provenance ' +
      'entry; if it is a filename in prose, this finding is the gate being wrong — narrow it, do not exempt it');
    return;
  }
  if (seenRef.has(rel)) return;
  seenRef.add(rel);
  refs++;
  if (!existsSync(join(ROOT, rel))) {
    find('P1', 'missing-file', where + ' points at ' + rel + ', which is not on disk',
      'the shipped default names a bundled picture that is not bundled');
  } else if (!entries[rel]) {
    find('P1', 'unrecorded-reference', where + ' points at ' + rel + ', which has no provenance entry',
      'a shipped default may not point at an unrecorded picture; add its entry to ' +
      'gates/image-provenance.json in the same commit');
  }
};

let modFiles = 0;
for (const f of readdirSync(MODDIR).sort()) {
  if (!f.endsWith('.json')) continue;
  modFiles++;
  let data;
  try { data = JSON.parse(readFileSync(join(MODDIR, f), 'utf8')); }
  catch (e) { continue; }
  const walkJson = (v, path) => {
    if (typeof v === 'string') {
      const where = f + ' ' + path;
      PATHREF.lastIndex = 0;
      let m;
      while ((m = PATHREF.exec(v))) checkRef(m[0], where);
      const whole = v.trim();
      if (BARE.test(whole)) checkRef(whole, where);
      ATTR.lastIndex = 0;
      while ((m = ATTR.exec(v))) {
        const val = (m[1] || m[2] || m[3] || '').trim();
        if (val && !val.startsWith('assets/img/') && IMGEXT.test(val) && !val.includes('/')) checkRef(val, where);
      }
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walkJson(x, path + '.' + i)); return; }
    if (v && typeof v === 'object') for (const k of Object.keys(v)) walkJson(v[k], path ? path + '.' + k : k);
  };
  walkJson(data, '');
}

console.log('image-provenance — ' + onDisk.length + ' bundled image(s), ' + checked + ' hash(es) checked, ' +
  refs + ' shipped reference(s) across ' + modFiles + ' module file(s)');
for (const f of findings) console.log('  ' + f.sev + '  ' + f.tag.padEnd(20) + f.what + '\n      ' + f.detail);
console.log('\n' + findings.filter(f => f.sev === 'P1').length + ' P1, ' +
  findings.filter(f => f.sev === 'P2').length + ' P2');
