/* ops/compass_buildings_research.mjs — Find That Building!'s research, kept so it can be run again. FTB-1, run 5 October
 * 2026 over 47 chosen buildings; widened 6 October 2026 to every building in the directory for his answer "I also want more
 * Find a Building and Pin Point options" (AM12-16).
 *
 * For each building in the university's own directory (the maps.wisc.edu API behind the official building directory: its
 * list, then each record) it projects the record's map point into the offline campus map (repo/modules/campus-map.json,
 * `proj`) and finds the outline the building is drawn with, by one of two rules and no other:
 *   inside    the point is inside exactly one outline — FTB-1's rule;
 *   by name   the point is inside none, and the nearest outline within 10 m carries an OpenStreetMap name that agrees with the
 *             building's official name (docs/sources/campus-map/footprints-20260801.json keeps the names the drawn map
 *             drops) — two sources naming one outline, so nothing is guessed. Sterling Hall's and Ingraham Hall's points sit
 *             1 to 8 m outside their own walls; FTB-1 left Ingraham out under the first rule alone.
 * Either way the outline holds no other directory building's point, and a building whose record flags its outline
 * (`meta.osm_review`) is left out. For a person choosing among the buildings that pass, it also records what says students
 * use the building: the general-assignment classrooms on the registrar's fall list, and the directory's own tags.
 *
 * It writes research.json (every building and its verdict) and raw/<id>.json (each official record as fetched) in a folder
 * you name, and changes nothing in repo/: a person reads the verdicts, writes repo/modules/compass-buildings.json, and runs
 * ops/compass_buildings.mjs. Reaches the network. Prints one line per building that passes and a tally.
 *   node ops/compass_buildings_research.mjs repo/modules/campus-map.json <out folder>
 */
import fs from 'node:fs';
import path from 'node:path';
const [MAP, OUTDIR = 'ftb-research'] = process.argv.slice(2);
const OUT = path.resolve(OUTDIR);
const m = JSON.parse(fs.readFileSync(MAP, 'utf8'));
const P = m.proj;
/* the drawn map keeps the named outlines in the order ops/build_campus_map.mjs reads them — footprints-20260801.json, then
   every footprints-extra-*.json in name order (AM13) — each a ring of 4 or more points, named */
const SRCDIR = path.join(path.dirname(path.resolve(MAP)), '../../docs/sources/campus-map');
const NAMED = ['footprints-20260801.json'].concat(fs.readdirSync(SRCDIR).filter((f) => /^footprints-extra-.+\.json$/.test(f)).sort())
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(SRCDIR, f), 'utf8')).buildings || []).filter((b) => b.ring && b.ring.length >= 4 && b.name);
if (NAMED.length !== (m.buildingsNamed || []).length) { console.log(`compass_buildings_research: REFUSED — ${NAMED.length} named outlines in the source, ${(m.buildingsNamed || []).length} drawn`); process.exit(1); }
/* the registrar's building codes, matched to the directory by hand and checked name by name on 6 October 2026; BIOCHEMISTRY
   is left unmatched because three DeLuca buildings could carry it */
const REGISTRAR = { 'AGR ENGR': 337, 'AGR HALL': 339, 'ANIMAL SCI': 342, 'BABCOCK': 345, 'BARDEEN': 515, 'BASCOM': 348, 'BIRGE': 354,
  'CHAMBERLIN': 361, 'CHEM': 363, 'COMP S&ST': 366, 'EDUC SCI': 373, 'EDUCATION': 372, 'ENGR HALL': 378, 'GRAINGER': 394, 'HUMANITIES': 405,
  'INGRAHAM': 407, 'LEVY HALL': 740, 'MECH ENGR': 427, 'MICROBIAL SCI BLDG': 551, 'MOORE': 531, 'MORGRIDGE': 729, 'NICHOLAS HALL': 404,
  'NOLAND': 439, 'NUTR SCI': 441, 'PLANT SCI': 532, 'PSYCHOLOGY': 449, 'RUSSELL LB': 453, 'SCIENCE': 457, 'SOC SCI': 466, 'SOCIAL WRK': 455,
  'SOILS': 410, 'STEENBOCK': 471, 'STERLING': 472, 'VAN HISE': 481, 'VAN VLECK': 482, 'VILAS': 485, 'WHITE': 490 };
const BY_NAME_M = 10;

const polys = [];
(m.buildings || []).forEach((p, i) => polys.push({ set: 'buildings', i, p }));
(m.buildingsNamed || []).forEach((p, i) => polys.push({ set: 'buildingsNamed', i, p, osm: NAMED[i].id, name: NAMED[i].name }));
function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
function area(poly) { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]); return Math.abs(a / 2); }
function dist(pt, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(pt[0] - (ax + t * dx), pt[1] - (ay + t * dy)));
  }
  return best;
}
/* two names agree when they share a word that is not a generic one ("Sullivan Hall" and "Sullivan Residence Hall") */
const GENERIC = new Set(['hall', 'building', 'the', 'and', 'of', 'for', 'center', 'residence', 'house', 'laboratory', 'laboratories', 'lab',
  'memorial', 'uw', 'university', 'wisconsin', 'school', 'new', 'old', 'annex', 'facility', 'plaza', 'dr', 'st']);
const words = (s) => new Set(String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !GENERIC.has(w)));
const agree = (a, b) => { const A = words(a), B = words(b); return [...A].some((w) => B.has(w)); };
const getJSON = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.text(); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

fs.mkdirSync(path.join(OUT, 'raw'), { recursive: true });
const list = JSON.parse(await getJSON('https://maps.wisc.edu/api/v1/buildings.json'))
  .filter((o) => ['building', 'building_partial'].includes(o.object_type) && Array.isArray(o.lnglat));
const ptOf = (ll) => [+((ll[0] - P.lon0) * P.mx).toFixed(1), +((P.lat0 - ll[1]) * P.my).toFixed(1)];
for (const o of list) o.pt = ptOf(o.lnglat);
/* the registrar's fall list of general-assignment classrooms: one row per room, the building's code in the second column */
const reg = await getJSON('https://registrar.wisc.edu/fall-classroom-list/');
const rooms = {};
for (const row of reg.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []) {
  const cells = (row.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map((c) => c.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim());
  const id = REGISTRAR[cells[1]];
  if (id) rooms[id] = (rooms[id] || 0) + 1;
}

const out = [];
for (const o of list) {
  const text = await getJSON(`https://maps.wisc.edu/api/v1/map_objects/${o.id}.json`);
  fs.writeFileSync(path.join(OUT, 'raw', `${o.id}.json`), text);
  await sleep(150);
  const rec = JSON.parse(text), meta = rec.meta || {};
  const hits = polys.filter((x) => inside(o.pt, x.p));
  let outline = null, rule = '';
  if (hits.length === 1) { outline = hits[0]; rule = 'inside'; }
  else if (!hits.length) {
    const near = polys.filter((x) => x.name && agree(x.name, rec.name)).map((x) => ({ x, d: dist(o.pt, x.p) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d <= BY_NAME_M) { outline = near.x; rule = 'by name'; o.gap = +near.d.toFixed(1); }
  }
  const others = outline ? list.filter((b) => b.id !== o.id && inside(b.pt, outline.p)).map((b) => b.name) : [];
  const verdict = meta.osm_review ? `the directory flags its outline ("${meta.osm_review}")`
    : hits.length > 1 ? `inside ${hits.length} outlines`
    : !outline ? 'outside every outline, and no outline within 10 m carries its name'
    : others.length ? `its outline also holds ${others.join(', ')}`
    : /^\d/.test(rec.name) ? 'its name is a street address' : 'pass';
  out.push({ mapId: o.id, name: rec.name, uwId: rec.building_number, address: rec.street_address, meta, lnglat: rec.lnglat, pt: o.pt,
             rule, gap: o.gap, outline: outline ? { set: outline.set, i: outline.i, osm: outline.osm || '', osmName: outline.name || '', area: Math.round(area(outline.p)) } : null,
             classrooms: rooms[o.id] || 0, tags: (rec.tags || []).map((t) => t.name).filter((t) => t !== 'wireless'), desc: rec.description || '', verdict });
}
fs.writeFileSync(path.join(OUT, 'research.json'), JSON.stringify(out, null, 1));
for (const b of out.filter((x) => x.verdict === 'pass')) console.log(`PASS  ${b.name} #${b.uwId} — ${b.rule}${b.gap !== undefined ? ` (${b.gap} m)` : ''}; ${b.classrooms ? b.classrooms + ' classroom(s); ' : ''}${b.tags.join(', ')}`);
console.log(`${out.filter((x) => x.verdict === 'pass').length} pass of ${out.length} directory buildings (${out.filter((x) => x.rule === 'by name' && x.verdict === 'pass').length} by name)`);
