#!/usr/bin/env node
/* build_campus_map.mjs — the Resource Finder's campus map layer.
 *
 * Turns real OpenStreetMap geometry into projected, ready-to-draw coordinates in
 * repo/modules/campus-map.json. Q12, 1 August 2026.
 *
 * WHY A GENERATOR RATHER THAN A DRAWN MAP. Nicholas's brief: "people are very used to seeing
 * info maps, campus maps, Apple Maps, so the locations of everything have to be perfect." A
 * shape drawn from memory looks like a map and is wrong, and the people who will notice are the
 * ones who walk past these buildings every day. So every coordinate in the output traces back to
 * an OSM node or way id in docs/sources/campus-map/, and nothing is invented here.
 *
 * THE PROJECTION, AND THE ERROR IT EXISTS TO PREVENT. Local ENU tangent plane anchored at the
 * campus centre, using both WGS84 radii of curvature, 1 SVG user unit = 1 metre.
 *
 *   Dropping the cos(latitude) term stretches the map 37% east-west at this latitude — a feature
 *   1.5 km east of centre lands 554 m too far east. That is the error that actually gets made,
 *   and it is instantly obvious to anyone who knows the place.
 *
 *   Web Mercator would differ from this by 0.17 m over the whole 3 km frame — a twentieth of a
 *   pixel — so the choice between them is irrelevant. Using the sphere instead of the ellipsoid
 *   costs 0.36% of aspect, about 11 m across the frame, which is 3-7 px and worth the two extra
 *   lines below.
 *
 * SVG Y INCREASES DOWNWARD AND LATITUDE INCREASES UPWARD. The sign flip is not optional and an
 * upside-down map still reads as "a map", which is exactly why it survives review. Asserted below.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.env.BSI_ROOT || process.cwd();
const SRC = path.join(ROOT, "docs/sources/campus-map");
const OUT = path.join(ROOT, "repo/modules/campus-map.json");

const geom = JSON.parse(fs.readFileSync(path.join(SRC, "osm-geometry-20260801.json"), "utf8"));
/* THE WIDENING (COMPASS-OFF-CAMPUS-MAP, 15 November 2026). The off-campus game needs the map to reach
   the places it asks about — downtown, Williamson Street, the near south side, out to Winnebago Street —
   so osm-geometry-extra-*.json files, read in name order after the August geometry, widen the frame and
   add what the added area needs: its arterial streets and named trails (each clipped to outside the
   August box, so nothing the August map draws is drawn twice), Lake Mendota's shore ring clipped to the
   widened frame, and the other lakes as closed rings. The August places and their bounds stay the August
   box's: the widening adds basemap, never finder places. */
const geoExtras = fs.readdirSync(SRC).filter((f) => /^osm-geometry-extra-.+\.json$/.test(f)).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8")));
let places = JSON.parse(fs.readFileSync(path.join(SRC, "buildings-20260801.json"), "utf8"));
const extraPath = path.join(SRC, "buildings-extra-20260801.json");
if (fs.existsSync(extraPath)) places = places.concat(JSON.parse(fs.readFileSync(extraPath, "utf8")));
places = places.filter(p => p.lat != null && p.lon != null);

// ------------------------------------------------------------------ the projection
const A = 6378137, E2 = 0.00669437999014;          /* WGS84 */
const LAT0 = 43.0766, LON0 = -89.4125;             /* campus centre */
const p0 = LAT0 * Math.PI / 180;
const W = Math.sqrt(1 - E2 * Math.sin(p0) ** 2);
const RN = A / W;                                   /* prime-vertical radius */
const RM = A * (1 - E2) / W ** 3;                   /* meridional radius */
const MX = Math.PI / 180 * RN * Math.cos(p0);       /* metres per degree of longitude */
const MY = Math.PI / 180 * RM;                      /* metres per degree of latitude */

const r1 = n => Math.round(n * 10) / 10;
/* [lat, lon] in, [x, y] metres out. y is NEGATED — north is up on the ground, up is negative in SVG. */
const proj = (lat, lon) => [r1((lon - LON0) * MX), r1(-(lat - LAT0) * MY)];
const projPair = ll => proj(ll[0], ll[1]);

const FAIL = [];
const fail = m => FAIL.push(m);

// ------------------------------------------------------------------ bounds
const BB = geom.bbox;                               /* [S, W, N, E] — the places' bounds stay these */
const [bbS, bbW, bbN, bbE] = BB;
const allBB = geoExtras.reduce((b, g) => [Math.min(b[0], g.bbox[0]), Math.min(b[1], g.bbox[1]),
  Math.max(b[2], g.bbox[2]), Math.max(b[3], g.bbox[3])], BB);
const NW = proj(allBB[2], allBB[1]), SE = proj(allBB[0], allBB[3]);
const FULL = { x: NW[0], y: NW[1], w: r1(SE[0] - NW[0]), h: r1(SE[1] - NW[1]) };

/* The default view frames the core campus — Union South to the Terrace, Regent to the lake —
   rather than the whole fetched box. Picnic Point is a pan away, not the opening shot; a map
   that opens on empty water and marsh is a map nobody scrolls. */
const VIEW_N = 43.0800, VIEW_S = 43.0678, VIEW_W = -89.4135, VIEW_E = -89.3935;
const vNW = proj(VIEW_N, VIEW_W), vSE = proj(VIEW_S, VIEW_E);
const VIEW = { x: vNW[0], y: vNW[1], w: r1(vSE[0] - vNW[0]), h: r1(vSE[1] - vNW[1]) };

// ------------------------------------------------------------------ water
/* The shoreline arrives as an OPEN line running west to east with water on its LEFT (verified
   in the source by shoelace sign, not assumed). To fill the lake we close that line along the
   top of the frame: east end -> north-east corner -> north-west corner -> back to the west
   start. Picnic Point is a peninsula, so the ring touches itself around the spit; it does not
   cross itself, and `nonzero` fills it correctly.

   Get the winding backwards here and the map fills the LAND blue and leaves the lake cream —
   which looks deliberate, so the assertion below checks a point known to be open water. */
const shore = geom.shoreline.map(projPair);
/* With a widening, the lake's own shore ring, clipped to the widened frame by the fetch that
   brought it, replaces the close-along-the-top construction: the wider frame's top edge is not
   the lake's edge everywhere any more, and the clipped ring is the shore as OpenStreetMap holds
   it. The geography assertions below run on whichever ring is used. */
const extraMendota = geoExtras.find((g) => g.mendota && g.mendota.length > 3);
const water = extraMendota ? extraMendota.mendota.map(projPair)
  : shore.concat([[FULL.x + FULL.w, FULL.y], [FULL.x, FULL.y]]);
const lakes = geoExtras.flatMap((g) => (g.lakes || []).filter((l) => l.ring && l.ring.length > 3)
  .map((l) => l.ring.map(projPair)));

/* Assertion: a point 600 m off the Terrace is water; Bascom Hill is not. Ray casting. */
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) &&
        pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const openWater = proj(43.0825, -89.3990);          /* out in the lake, north of the Union */
const bascom = proj(43.07537, -89.40441);           /* Bascom Hall */
if (!inRing(openWater, water)) fail("the water polygon does not contain open lake — the shoreline winding is inverted");
if (inRing(bascom, water)) fail("the water polygon contains Bascom Hall — the shoreline winding is inverted");

// ------------------------------------------------------------------ line classes
/* Three weights, not a continuum. A road map with twenty stroke widths reads as a diagram. */
const MAJOR = new Set(["University Avenue", "West Johnson Street", "West Dayton Street",
  "Regent Street", "Monroe Street", "Campus Drive", "North Park Street / South Park Street",
  "Highland Avenue", "North Randall Avenue"]);
const FOOT = new Set(["State Street", "East Campus Mall", "Bascom Mall", "Lakeshore Path"]);
const cls = n => FOOT.has(n) ? "foot" : (MAJOR.has(n) ? "major" : "minor");

const roads = geom.streets
  .filter(s => s.points && s.points.length > 1)
  .map(s => ({ n: s.name, c: cls(s.name), p: s.points.map(projPair) }));
for (const g of geoExtras) for (const s of (g.streets || [])) {
  if (!s.points || s.points.length < 2) continue;
  roads.push({ n: s.name, c: s.cls || cls(s.name), p: s.points.map(projPair) });
}

/* The Willow Creek crossings are 11-24 m of footway each. At campus scale they are ticks, not
   lines, and drawing them adds noise for no information — dropped, deliberately, so nobody
   re-adds them wondering why they are missing. */
const paths = (geom.paths || [])
  .filter(p => p.points && p.points.length > 2 && !/crossing/i.test(p.name))
  .map(p => ({ n: p.name, p: p.points.map(projPair) }));
for (const g of geoExtras) for (const p of (g.paths || [])) {
  if (!p.points || p.points.length < 3 || /crossing/i.test(p.name)) continue;
  paths.push({ n: p.name, p: p.points.map(projPair) });
}

const marsh = (geom.water_extras || [])
  .filter(w => w.name !== "Willow Creek" && w.points && w.points.length > 3)
  .map(w => ({ n: w.name, p: w.points.map(projPair) }));
const creek = (geom.water_extras || []).find(w => w.name === "Willow Creek");

const preserve = (geom.preserve || []).map(projPair);

/* ------------------------------------------------------------- BUILDING FOOTPRINTS
   His words, 1 August: "The building maps are important because there needs to be a frame of
   reference, a blank map is not what people are used to look out." He is right — roads and dots
   on empty land read as a diagram, not a campus.

   REAL OSM GEOMETRY, fetched with `out geom;`. The first pull used `out center;` and returned
   centroids, which is why the map had none. Drawn rectangles were never an option: an invented
   footprint is the "looks like a map and is wrong" failure, and a wrong building SHAPE is far
   more obviously wrong than a wrong dot.

   Every footprint becomes one subpath of ONE `<path>` per class. Fifteen hundred separate SVG
   nodes would make the pan stutter; two concatenated `d` strings will not. */
let bldg = { plain: [], named: [] };
const fpPath = path.join(SRC, "footprints-20260801.json");
/* AM13, his answer of 6 Oct 2026: an outline fetched later, for a building the August box stops short of (Eagle Heights
   Community Center), lives in its own footprints-extra-*.json and is read AFTER footprints-20260801.json, in name order.
   Appending keeps every outline drawn before at its place in `buildings` and `buildingsNamed` — Find That Building!'s
   research (ops/compass_buildings_research.mjs) and its suite (ops/suite_compass.mjs) find an outline's OpenStreetMap name
   by that place, and each reads the files in this same order. */
const fpExtra = fs.readdirSync(SRC).filter((f) => /^footprints-extra-.+\.json$/.test(f)).sort().map((f) => path.join(SRC, f));
for (const p of [fpPath].concat(fpExtra)) {
  if (!fs.existsSync(p)) continue;
  const fp = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const b of (fp.buildings || [])) {
    if (!b.ring || b.ring.length < 4) continue;
    const ring = b.ring.map(projPair);
    (b.name ? bldg.named : bldg.plain).push(ring);
  }
}

// ------------------------------------------------------------------ places
/* Tier drives level of detail: tier 1 is always labelled, tier 2 appears once you zoom in, and
   everything else is a dot until you search for it or touch it. Tier is assigned from what a
   peer supporter actually reaches for, not from building size. */
const TIER1 = new Set(["Memorial Union", "Union South", "UHS", "the SAC", "Red Gym", "Bascom Hall",
  "the Nick", "the Bakke", "College Library", "Memorial Library"]);
const TIER2 = new Set(["Pyle Center", "CS Building", "Ingraham", "Chazen", "Grainger", "Camp Randall",
  "Eagle Heights Community Center", "UWPD", "Steenbock", "Gordon", "Discovery Building",
  "Historical Society", "Ed Building", "Vilas", "Humanities"]);

const seenId = new Set();
const out_places = [];
for (const p of places) {
  if (p.lat < bbS || p.lat > bbN || p.lon < bbW || p.lon > bbE) {
    fail(`place outside the fetched box, so its coordinate is unverified: ${p.name} (${p.lat}, ${p.lon})`);
    continue;
  }
  const id = (p.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (seenId.has(id)) continue;                     /* SAC and UHS share one building */
  seenId.add(id);
  const [x, y] = proj(p.lat, p.lon);
  out_places.push({
    id, n: p.name, f: p.formal, a: p.address, x, y,
    t: TIER1.has(p.name) ? 1 : (TIER2.has(p.name) ? 2 : 3),
    lo: p.confidence === "medium" || p.confidence === "low" ? 1 : undefined,
  });
}

// ------------------------------------------------------------------ assertions
/* THE HIGHEST-VALUE TEST IN THE BUILD: project a handful of buildings whose position I know
   independently and check they land where they should RELATIVE TO EACH OTHER. Absolute
   coordinates can all be wrong together; these relationships cannot.

   Every one of these is a fact any UW student would state without thinking. If one fails, the
   projection is broken, and it will be broken in a way that still looks like a map. */
const at = n => out_places.find(p => p.n === n);
function rel(name, cond) { if (!cond) fail("geography check failed — " + name); }
const mu = at("Memorial Union"), us = at("Union South"), bh = at("Bascom Hall"),
      cr = at("Camp Randall"), rg = at("Red Gym"), sac = at("the SAC"),
      bk = at("the Bakke"), nick = at("the Nick");
if (mu && us && bh && cr && rg && sac && bk && nick) {
  rel("Memorial Union is north of Union South", mu.y < us.y);
  rel("Memorial Union is east of Union South", mu.x > us.x);
  rel("Bascom Hall is west of the Red Gym", bh.x < rg.x);
  rel("Bascom Hall is south of the Red Gym", bh.y > rg.y);
  rel("Camp Randall is west of the SAC", cr.x < sac.x);
  rel("Camp Randall is south of Bascom Hall", cr.y > bh.y);
  rel("the Bakke is west of the Nick", bk.x < nick.x);
  rel("the Bakke is north of the Nick", bk.y < nick.y);
  rel("Memorial Union is within 100 m of the shore",
    Math.min(...shore.map(s => Math.hypot(s[0] - mu.x, s[1] - mu.y))) < 100);
  /* Scale sanity: Memorial Union to Camp Randall is about 1.4 km on the ground. */
  const d = Math.hypot(mu.x - cr.x, mu.y - cr.y);
  rel(`Memorial Union to Camp Randall is ~1400 m (measured ${Math.round(d)} m)`, d > 1200 && d < 1600);
} else fail("a landmark used by the geography checks is missing from the place list");

// ------------------------------------------------------------------ resources -> places
/* Done HERE, at build time, and in one direction only: the map reads the resource library, the
   library knows nothing about the map. The alternative — matching addresses in the browser on
   every render — is a second implementation of the same rule, and the two would drift.

   The match is deliberately conservative. A resource whose location does not clearly resolve to
   one building gets NO pin, because a pin in the wrong place is worse than no pin: somebody
   walks to a building that does not hold the thing they need. Those resources are still fully
   findable in the list, which is the canonical view. */
const RES = path.join(ROOT, "repo/modules/resources.json");
let matched = 0, unmatched = [];
if (fs.existsSync(RES)) {
  const lib = JSON.parse(fs.readFileSync(RES, "utf8"));
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const index = out_places.map(pl => {
    const addr = norm(pl.a);
    const bits = addr.split(" ");
    return {
      pl,
      names: [norm(pl.n), norm(pl.f)].filter(n => n.length > 3),
      num: /^\d+$/.test(bits[0] || "") ? bits[0] : "",
      street: bits.slice(1, 3).join(" "),
    };
  });
  for (const it of (lib.items || [])) {
    if (it.campus !== "on_campus" || !it.where) continue;
    const w = norm(it.where);
    let hit = null;
    for (const ix of index) {
      if (ix.names.some(n => n && w.indexOf(n) >= 0)) { hit = ix.pl; break; }
      if (ix.num && ix.street && w.indexOf(ix.num + " ") === 0 && w.indexOf(ix.street.split(" ")[0]) > 0) { hit = ix.pl; break; }
    }
    if (hit) { (hit.r = hit.r || []).push(it.id); matched++; }
    else unmatched.push(it.where);
  }
}
for (const pl of out_places) if (!pl.r) pl.r = [];

/* MERGE PLACES THAT ARE THE SAME BUILDING. UHS and the Student Activity Center are floors 5-8
   and 3-4 of one tower at 333 East Campus Mall, so they carry one coordinate and would draw two
   pins exactly on top of each other — which looks like a rendering fault and makes one of them
   unclickable. Anything within 20 m is the same building for this map's purposes. */
out_places.sort((a, b) => a.t - b.t || b.r.length - a.r.length);
const kept = [];
for (const pl of out_places) {
  const near = kept.find(k => Math.hypot(k.x - pl.x, k.y - pl.y) < 20);
  if (near) {
    for (const id of pl.r) if (!near.r.includes(id)) near.r.push(id);
    if (!near.also) near.also = [];
    near.also.push(pl.n);
    continue;
  }
  kept.push(pl);
}

/* A BUILDING WITH NO RESOURCES IN IT IS NOT A RESOURCE LOCATION. Nicholas: "the map shouldn't
   be super cluttered". Thirty pins that lead nowhere is exactly the clutter, and dropping them
   costs nothing — the buildings were only ever there as candidates for matching. */
const dropped = kept.filter(p => !p.r.length).length;
out_places.length = 0;
for (const p of kept) if (p.r.length) out_places.push(p);
out_places.sort((a, b) => (a.n || "").localeCompare(b.n || ""));   /* DOM order = list order, for focus */

if (!out_places.length) fail("no places survived — the map would render as an empty basemap");
if (!shore.length) fail("no shoreline — the lake is the thing people orient by");

if (FAIL.length) {
  console.error("build_campus_map: REFUSING TO WRITE — " + FAIL.length + " problem(s)");
  FAIL.forEach(f => console.error("  - " + f));
  process.exit(1);
}

// ------------------------------------------------------------------ write
const map = {
  /* No `note` naming this file. Q20's publishing filter refuses to ship a build-rig filename
     to the browser, and it caught this one on the first run — correct behaviour, and the
     explanation belongs in the header above where only the build can read it. */
  attribution: "Map data from OpenStreetMap",
  attributionUrl: "https://www.openstreetmap.org/copyright",
  fetched: geoExtras.length ? String(geoExtras[geoExtras.length - 1].fetched || "2026-08-01").slice(0, 10) : "2026-08-01",
  proj: { lat0: LAT0, lon0: LON0, mx: r1(MX), my: r1(MY), unit: "metre" },
  full: FULL,
  view: VIEW,
  water,
  ...(lakes.length ? { lakes } : {}),
  marsh,
  creek: creek ? creek.points.map(projPair) : [],
  preserve,
  buildings: bldg.plain,
  buildingsNamed: bldg.named,
  roads,
  paths,
  places: out_places,
};
fs.writeFileSync(OUT, JSON.stringify(map));
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`build_campus_map: ${bldg.plain.length + bldg.named.length} building footprints (${bldg.named.length} named), from OSM geometry — no shape is drawn` +
  (fpExtra.length ? ` · read after the August outlines: ${fpExtra.map((p) => path.basename(p)).join(", ")}` : ""));
console.log(`build_campus_map: ${out_places.length} places, ${roads.length} roads, ${paths.length} paths, ` +
  `${shore.length}-point shoreline, ${marsh.length} marshes, ${preserve.length}-point preserve, ${kb} KB`);
console.log(`build_campus_map: ${dropped} buildings carried no resources and are NOT pinned — a pin that leads nowhere is the clutter`);
console.log(`build_campus_map: ${matched} resources pinned to a building, ` +
  `${unmatched.length} on campus but not resolvable to one — those stay in the list only`);
console.log(`build_campus_map: 1 unit = 1 metre · full extent ${Math.round(FULL.w)}x${Math.round(FULL.h)} m · ` +
  `opening view ${Math.round(VIEW.w)}x${Math.round(VIEW.h)} m · all geography checks passed`);
