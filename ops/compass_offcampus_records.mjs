#!/usr/bin/env node
/* compass_offcampus_records.mjs — the off-campus place records for Find That Place!,
 * the Compass game's off-campus map game (COMPASS-OFF-CAMPUS-MAP, 15 November 2026).
 *
 * The on-campus buildings have repo/modules/compass-buildings.json; the off-campus
 * places get the same treatment in repo/modules/compass-offcampus.json: one record per
 * place, carrying the place's name, the building it sits in, its street address, the
 * provider record the address was verified against, and the building's real outline
 * from OpenStreetMap — the outline the campus map draws, projected with the map
 * generator's own projection (ops/build_campus_map.mjs), so a record's outline is the
 * drawn outline, never a second copy of it.
 *
 * Every place below was verified on 2026-11-15 against its provider's own record
 * (the `source` and `evidence` URLs in the table): the address the provider publishes
 * is the address in the record, and the outline is the building at that address. The
 * food pantries are the Resource Finder catalog's own Madison-community records
 * (repo/modules/resources.json, verified there 2026-07-28), re-checked against the
 * same provider pages. The Tenant Resource Center's record uses its main office,
 * 2510 Winnebago Street — it moved out of the Social Justice Center in January 2024
 * (its own annual report and the City of Madison's business listing both give the
 * Winnebago Street address; the Williamson Street address still circulating is the
 * old one), and its outline is the part of the Carbon at Union Corners building that
 * holds the address point its own listings publish.
 *
 * Emergency rooms and urgent cares are NOT here: DEC-COMPASS-CRISIS (16 October 2026)
 * keeps emergency resources out of the bank for good, and this game follows the bank.
 *
 *   node ops/compass_offcampus_records.mjs     rewrite repo/modules/compass-offcampus.json
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const FP_FILE = path.join(ROOT, "docs/sources/campus-map/footprints-extra-20261115.json");
const OUT = path.join(ROOT, "repo/modules/compass-offcampus.json");
const VERIFIED = "2026-11-15";

/* The map generator's projection, copied so the outlines agree to the tenth of a metre. */
const A = 6378137, E2 = 0.00669437999014;
const LAT0 = 43.0766, LON0 = -89.4125;
const p0 = LAT0 * Math.PI / 180;
const W = Math.sqrt(1 - E2 * Math.sin(p0) ** 2);
const MX = Math.PI / 180 * (A / W) * Math.cos(p0);
const MY = Math.PI / 180 * (A * (1 - E2) / W ** 3);
const r1 = n => Math.round(n * 10) / 10;
const proj = (lat, lon) => [r1((lon - LON0) * MX), r1(-(lat - LAT0) * MY)];

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/* A point that is certainly inside the outline: the polygon centroid if it falls inside,
   else the vertex average, else the box centre — checked, never assumed. */
function pointOf(fp) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) {
    const f = (fp[j][0] * fp[i][1] - fp[i][0] * fp[j][1]);
    a += f; cx += (fp[j][0] + fp[i][0]) * f; cy += (fp[j][1] + fp[i][1]) * f;
  }
  a /= 2;
  const centroid = a ? [r1(cx / (6 * a)), r1(cy / (6 * a))] : null;
  const mean = [r1(fp.reduce((s, p) => s + p[0], 0) / fp.length), r1(fp.reduce((s, p) => s + p[1], 0) / fp.length)];
  const xs = fp.map(p => p[0]), ys = fp.map(p => p[1]);
  const box = [r1((Math.min(...xs) + Math.max(...xs)) / 2), r1((Math.min(...ys) + Math.max(...ys)) / 2)];
  for (const c of [centroid, mean, box]) if (c && inRing(c, fp)) return c;
  throw new Error("no interior point found for an outline");
}

/* id, catalog resource id ("" where the place is not a Finder resource), place, building,
   address, provider source, evidence, OSM outline id, and — for a building drawn as more
   than one outline — the published address point that picks the right one. */
const PLACES = [
  ["off-wisconsin-state-capitol", "", "Wisconsin State Capitol", "Wisconsin State Capitol",
   "2 East Main Street", "https://legis.wisconsin.gov/about/visit",
   ["https://legis.wisconsin.gov/about/visit"], "way/26720999", null],
  ["off-madison-public-library", "", "Madison Public Library", "Central Library",
   "201 West Mifflin Street", "https://www.madisonpubliclibrary.org/locations",
   ["https://www.madisonpubliclibrary.org/locations"], "way/102316433", null],
  ["off-dane-county-courthouse", "", "Dane County Courthouse", "Dane County Courthouse",
   "215 South Hamilton Street", "https://courts.danecounty.gov/",
   ["https://courts.danecounty.gov/", "https://familycourtservices.danecounty.gov/other-services"], "way/102900767", null],
  ["off-city-county-building", "", "City-County Building", "City-County Building",
   "210 Martin Luther King Jr Boulevard", "https://www.cityofmadison.com/contact",
   ["https://www.cityofmadison.com/contact"], "way/102909914", null],
  ["off-madison-municipal-building", "", "Madison Municipal Building", "Madison Municipal Building",
   "215 Martin Luther King Jr Boulevard", "https://www.cityofmadison.com/contact",
   ["https://www.cityofmadison.com/contact"], "way/100089411", null],
  ["off-tenant-resource-center", "tenant-resource-center", "Tenant Resource Center", "Carbon at Union Corners",
   "2510 Winnebago Street", "https://www.tenantresourcecenter.org/",
   ["https://assets.nationbuilder.com/tenantresourcecenter/pages/5608/attachments/original/1771092580/2023_Annual_Report_-_Final_-_With_Statements.pdf?1771092580",
    "https://www.cityofmadison.com/finance/purchasing/local-businesses/?category=Finance%2C+Insurance%2C+%26+Legal"],
   "relation/20197935", [43.098938, -89.348299]],
  ["off-bethel-food-pantry", "bethel-food-pantry", "Bethel Food Pantry", "Bethel Lutheran Church",
   "312 Wisconsin Avenue", "https://www.bethel-madison.org/ministries/serving/bethel-food-pantry/",
   ["https://www.bethel-madison.org/ministries/serving/bethel-food-pantry/"], "way/102326943", null],
  ["off-grace-food-pantry", "grace-episcopal-church-food-pantry", "Grace Food Pantry", "Grace Episcopal Church",
   "116 West Washington Avenue", "https://www.gracechurchmadison.org/grace-food-pantry",
   ["https://www.gracechurchmadison.org/grace-food-pantry"], "way/386569014", null],
  ["off-the-keep-food-pantry", "the-keep-food-pantry", "The Keep Food Pantry", "Luther Memorial Church",
   "1021 University Avenue", "https://www.luthermem.org/food-pantry/",
   ["https://www.luthermem.org/food-pantry/"], "way/412588608", null],
  ["off-neighborhood-house-food-pantry", "neighborhood-house-food-pantry", "Neighborhood House Food Pantry", "Neighborhood House Community Center",
   "29 South Mills Street", "https://www.neighborhoodhousemadison.org/food-pantry",
   ["https://www.neighborhoodhousemadison.org/food-pantry"], "way/323930008", null],
  ["off-islamic-center-of-madison-food-pantry", "islamic-center-of-madison", "Islamic Center of Madison Food Pantry", "Islamic Center of Madison",
   "21 North Orchard Street", "https://www.islamiccenterofmadison.org/activities/",
   ["https://www.islamiccenterofmadison.org/activities/"], "way/299564564", null],
  ["off-bayview-food-pantry", "bayview-food-pantry", "Bayview Food Pantry", "Bayview Community Center",
   "103 La Mariposa Lane", "https://bayviewfoundation.org/food-pantry/",
   ["https://bayviewfoundation.org/food-pantry/"], "way/1323648187", null],
  ["off-st-marks-food-pantry", "saint-marks-food-pantry", "St. Mark's Food Pantry", "St. Mark's Lutheran Church",
   "605 Spruce Street", "https://stmarksmadison.org/food-pantry.aspx",
   ["https://stmarksmadison.org/food-pantry.aspx"], "way/316626030", null],
  ["off-willy-street-pantry", "social-justice-center-willy-street-pantr", "Willy Street Pantry", "Social Justice Center",
   "1202 Williamson Street", "https://socialjusticecenter.org/programs/pantry/",
   ["https://socialjusticecenter.org/programs/pantry/",
    "https://www.cityofmadison.com/council/district19/documents/d19-2025/Dane%20County%20Food%20Pantry%20Network.pdf"], "way/385639177", null],
  ["off-wil-mar-food-pantry", "wil-mar-neighborhood-center", "Wil-Mar Neighborhood Center Food Pantry", "Wil-Mar Neighborhood Center",
   "953 Jenifer Street", "https://wil-mar.org/services",
   ["https://wil-mar.org/services"], "way/274589426", null],
  ["off-fritz-food-pantry", "fritz-food-pantry-goodman-community-center", "Fritz Food Pantry", "Goodman Community Center Ironworks Building",
   "149 Waubesa Street", "https://www.goodmancenter.org/community-services/fritz-food-pantry",
   ["https://www.goodmancenter.org/community-services/fritz-food-pantry", "https://www.goodmancenter.org/contact"],
   "way/158454817", [43.097127, -89.343792]],
  ["off-monroe-street-library", "", "Monroe Street Library", "Monroe Street Library",
   "1705 Monroe Street", "https://www.madisonpubliclibrary.org/locations",
   ["https://www.madisonpubliclibrary.org/locations"], "way/241508509", null],
];

/* Every outline the map draws, read in the generator's own order (the August file, then the
   footprints-extra files by name): a place on the campus edge (Luther Memorial Church, the
   Islamic Center) has its outline in the August file, the rest in the widening file, and the
   record must carry the outline the map actually draws either way. */
const byOsm = new Map();
{
  const dir = path.dirname(FP_FILE);
  const files = ["footprints-20260801.json"].concat(
    fs.readdirSync(dir).filter(f => /^footprints-extra-.+\.json$/.test(f)).sort());
  for (const f of files) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    for (const b of (d.buildings || [])) {
      if (!byOsm.has(b.id)) byOsm.set(b.id, []);
      byOsm.get(b.id).push(b.ring);
    }
  }
}

const records = {};
for (const [id, rid, place, building, address, source, evidence, osm, pickPoint] of PLACES) {
  const rings = byOsm.get(osm);
  if (!rings || !rings.length) throw new Error(id + ": outline " + osm + " is not in the footprints files");
  const projected = rings.map(r => r.map(ll => proj(ll[0], ll[1])));
  let fp = projected[0];
  if (pickPoint) {
    /* The provider's published point for the place must fall inside the outline used —
       with several outlines (a building in parts, a campus of buildings) it also picks. */
    const pt = proj(pickPoint[0], pickPoint[1]);
    fp = projected.find(r => inRing(pt, r));
    if (!fp) throw new Error(id + ": the published address point falls in none of " + osm + "'s outlines");
  } else if (projected.length > 1) {
    throw new Error(id + ": outline " + osm + " has " + projected.length + " rings and no address point to pick by");
  }
  if (fp.length < 4) throw new Error(id + ": outline too small");
  records[id] = {
    id, kind: "place", rid, place, building, address,
    access: "", conditions: "", source, verified: VERIFIED, status: "draft",
    evidence, point: pointOf(fp), fp,
  };
}
/* No two records may hold a point inside the other's outline — the suite's rule, kept here too. */
for (const a of Object.values(records)) for (const b of Object.values(records)) {
  if (a !== b && inRing(a.point, b.fp)) throw new Error(a.id + "'s point falls inside " + b.id + "'s outline");
}
fs.writeFileSync(OUT, JSON.stringify({
  about: "The off-campus places of Find That Place!, the Compass off-campus map game: one record per place, verified against the provider's own record, with the building's real OpenStreetMap outline. Built by ops/compass_offcampus_records.mjs; questions are generated from these records by ops/compass_offcampus.mjs. Approval is given in Admin, never typed here — status stays draft in the file, as with the building records.",
  records,
}, null, 1));
console.log("compass_offcampus_records: wrote " + Object.keys(records).length + " place records to " + path.relative(ROOT, OUT));
