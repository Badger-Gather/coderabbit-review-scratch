/* shipped-images.mjs — a shipped content file never points a picture at Google Drive.

   THE FAULT, 30 November 2026. The home hero, five of the six directorate photos, all six
   gallery photos, the compliance track's hero and eight module photos, and seventeen
   pictures inside the style guide were shipped pointing at lh3.googleusercontent.com
   Drive URLs. Every one of those URLs now answers 302 with an HTML page — a redirect to
   a web page, not an image — so the browser drew a broken picture, and the photo()
   fallback could not save it: the shipped value IS the floor the fallback falls back
   to, and the floor itself was the dead URL. Nicholas's question was "Why are my
   images on Connect still broken" — this is why, and this gate is the correction
   turned into a check.

   THE RULE. A picture that ships with the site lives with the site: a bare filename
   the image manifest resolves (hero-hub.jpg, area-spill.png, mod-payroll.jpg), or a
   path under assets/img/. A Drive URL in a shipped module is a picture on somebody
   else's server, and it dies the day the sharing setting, the file, or the account
   changes — which is what happened here.

   SCOPE, STATED PLAINLY. This gate reads repo/modules/*.json, the shipped content
   files. Two things it does NOT cover, and does not pretend to:
     - a picture an admin saves later through the edit layer is data in the database,
       not a shipped file; the ovimg store and normalizeImageUrl handle those, and the
       photo() one-shot fallback to the shipped value is what makes THIS gate the one
       that matters — the floor has to be a picture that exists.
     - the one hardcoded Drive URL in app.js (the Engagement lead card's shipped
       photo, dpLead "comms-dashboard") was the last of the set: it had no bundled
       local copy when this gate was written, so it was recorded as an open item
       rather than exempted here. It closed the same day, 30 November 2026: the slot
       now ships lead-engagement.jpg, a photograph from the Engagement team's own
       Drive library (the Mental Wellbeing Resource Fair table, 8 October 2026),
       bundled under repo/assets/img/photos/ like every other shipped picture.

   A gate's result is its stdout, not its exit code. It prints findings and exits 0.
*/
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const ROOT = process.env.BSI_ROOT || '.';
const MODDIR = ROOT + '/repo/modules';

const findings = [];
const find = (sev, tag, what, detail) => findings.push({ sev, tag, what, detail });

/* The image-serving form only. A drive.google.com/file/d/ share link in a link field is
   a document a member clicks to download — Drive is that file's home and the link is the
   point of it. An lh3.googleusercontent.com/d/ URL is a picture being served off Drive,
   which is the thing that dies. The first version of this gate matched both and flagged
   the Housing Toolkit's download link in initiatives.json; that was the gate being
   wrong, and the pattern was narrowed the same day rather than the finding exempted. */
const DRIVE = /https:\/\/lh3\.googleusercontent\.com\/d\/[^\s"\\]*/g;

let files = 0, strings = 0;
for (const f of readdirSync(MODDIR).sort()) {
  if (!f.endsWith('.json')) continue;
  files++;
  let data;
  try { data = JSON.parse(readFileSync(join(MODDIR, f), 'utf8')); }
  catch (e) { continue; }
  const walkJson = (v, path) => {
    if (typeof v === 'string') {
      strings++;
      DRIVE.lastIndex = 0;
      let m;
      while ((m = DRIVE.exec(v))) {
        find('P1', 'drive-image', f + ' ' + path + ' points a picture at Google Drive',
          m[0] + ' — a shipped picture lives with the site: name the bundled file instead');
      }
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walkJson(x, path + '.' + i)); return; }
    if (v && typeof v === 'object') for (const k of Object.keys(v)) walkJson(v[k], path ? path + '.' + k : k);
  };
  walkJson(data, '');
}

console.log('shipped-images — ' + files + ' shipped module file(s), ' + strings + ' string(s) walked for a Drive picture URL');
for (const f of findings) console.log('  ' + f.sev + '  ' + f.tag.padEnd(18) + f.what + '\n      ' + f.detail);
console.log('\n' + findings.filter(f => f.sev === 'P1').length + ' P1, ' +
  findings.filter(f => f.sev === 'P2').length + ' P2');
