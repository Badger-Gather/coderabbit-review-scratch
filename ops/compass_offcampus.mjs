/* ops/compass_offcampus.mjs — WRITE Find That Place!'s questions into the Badger Compass bank from the
 * off-campus place records. COMPASS-OFF-CAMPUS-MAP, 15 November 2026, from Issue Report 6 of 26 October 2026
 * (a member's suggestion: a game like Badger Compass for resources off campus, found on a map).
 *
 * The off-campus twin of ops/compass_buildings.mjs, under the same rules (AM12/AM13 as they apply here):
 * repo/modules/compass-offcampus.json holds the records (place name, the building it sits in, street address,
 * the provider record it was verified against, the matched footprint); this script turns each into the game's
 * questions and writes them into repo/modules/compass-bank.json beside every other Compass question, so the
 * server and the demo serve, mark, stamp, review and pay them the same way. It replaces every question whose
 * format starts `offcampus-` and touches nothing else; run node ops/compass_stamp.mjs after it, then
 * node netlify/lib/derive-builtin-compass.mjs.
 *
 *   offcampus-find   "Find the Tenant Resource Center." — four footprints on the map, numbered; the number
 *                    is all that names them
 *   offcampus-name   one footprint highlighted; choose its name from four
 *   offcampus-pin    "Drop a pin on the Tenant Resource Center." — the map alone, framed for the level; the
 *                    answer is a point, marked by its distance from the place's footprint (cpGradePin in
 *                    netlify/lib/compass.mjs); the footprint travels only in the answer (`pin`)
 *
 * THE LEVELS, MEASURED FROM THE RECORDS. The centre is the Wisconsin State Capitol's footprint — the place
 * every other place is found from. A place is CENTRAL within 500 m of it, NEAR within 2,100 m, and otherwise
 * out on the edge. A find or name question's level is the spread of the four places it shows or names: easy
 * when all four are central and within 650 m of each other, medium when all four are within the near ring and
 * 1,500 m of each other, hard otherwise. Each place gets a CLOSE set (its nearest neighbours) and a WIDE set
 * (three places at least 400 m from it and from each other): the close set carries its own level; each place
 * gets one wide question, its find or its name by its own hash, and a wide question is always hard. A pin
 * question's level is its place's zone, and its map is framed on that zone, never on the place.
 *
 * A NEIGHBOUR IS NEVER A WRONG ANSWER ON THE MAP: a find question's other footprints are at least 90 metres
 * from the right one (downtown, the City-County Building and the Madison Municipal Building stand about
 * 40 metres apart, so neither is ever offered as the other's wrong answer). Choices are fixed by a hash of
 * the place's id, so the file is the same every run. Every question rests on every record it names (`ev`), so
 * it cannot be approved before those records are, and it is withdrawn by itself if one of them changes. A
 * QUESTION ALREADY IN THE BANK KEEPS WHAT IT SHOWS — its places and its map's frame — so adding places never
 * withdraws an approved question (AM12-16; `kept` below). Prints one verdict line.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BANK = path.join(ROOT, "repo", "modules", "compass-bank.json");
const PLC = path.join(ROOT, "repo", "modules", "compass-offcampus.json");
const bank = JSON.parse(fs.readFileSync(BANK, "utf8"));
const recs = JSON.parse(fs.readFileSync(PLC, "utf8")).records || {};
const ids = Object.keys(recs).sort();
const EV_F = ["place", "building", "address", "source", "verified"];
const fnv = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
const seeded = (list, salt) => list.slice().sort((a, b) => fnv(salt + "|" + a) - fnv(salt + "|" + b));
const centre = (p) => { let x = 0, y = 0; p.forEach((q) => { x += q[0]; y += q[1]; }); return [x / p.length, y / p.length]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r1 = (v) => Math.round(v * 10) / 10;
const boxOf = (pts, minW, minH, pad) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const w = Math.max(minW, (maxx - minx) * pad), h = Math.max(minH, (maxy - miny) * pad);
  return { x: r1((minx + maxx) / 2 - w / 2), y: r1((miny + maxy) / 2 - h / 2), w: r1(w), h: r1(h) };
};
const homeOf = (polys) => boxOf(polys.flat(), 520, 420, 1.6);
const ev = (list) => list.map((id) => ({ lid: id, f: EV_F }));
const LETTERS = ["a", "b", "c", "d"];
const where = (r) => `${r.place} is at ${r.address} in Madison.`;
const optionsOf = (list, textOf) => list.map((id, i) => ({ id: LETTERS[i], text: textOf(recs[id], i) }));

/* ---------- zones ---------- */
const CTR_ID = "off-wisconsin-state-capitol";
if (!recs[CTR_ID]) { console.log("compass_offcampus: REFUSED — the centre record " + CTR_ID + " is missing"); process.exit(1); }
const C = Object.fromEntries(ids.map((id) => [id, centre(recs[id].fp)]));
const CENTRE = C[CTR_ID];
const CENTRAL_M = 500, NEAR_M = 2100;
const zoneOf = (id) => { const d = dist(C[id], CENTRE); return d <= CENTRAL_M ? "central" : d <= NEAR_M ? "near" : "edge" };
const spread = (set) => { let m = 0; for (const a of set) for (const b of set) m = Math.max(m, dist(C[a], C[b])); return m; };
const levelOfSet = (set) => {
  if (set.every((id) => zoneOf(id) === "central") && spread(set) <= 650) return "easy";
  if (set.every((id) => zoneOf(id) !== "edge") && spread(set) <= 1500) return "medium";
  return "hard";
};
const ZONE_LEVEL = { central: "easy", near: "medium", edge: "hard" };
/* A pin question's map is framed on its ZONE — every place of that zone and the ones inside it — so the frame
   never points at the answer. Easy shows the Capitol Square cluster; medium, the near ring with it; hard, every
   record. */
const frameOf = (zone) => {
  const keep = ids.filter((id) => zone === "edge" || (zone === "near" ? zoneOf(id) !== "edge" : zoneOf(id) === "central"));
  return boxOf(keep.flatMap((id) => recs[id].fp), 700, 560, 1.15);
};
const FRAMES = { central: frameOf("central"), near: frameOf("near"), edge: frameOf("edge") };

/* ---------- the sets ---------- */
/* CLOSE: the three nearest places at least 90 m away */
const closeSet = (id) => [id].concat(ids.filter((x) => x !== id).map((x) => ({ x, d: dist(C[id], C[x]) }))
  .filter((o) => o.d >= 90).sort((a, b) => a.d - b.d || (a.x < b.x ? -1 : 1)).slice(0, 3).map((o) => o.x));
/* WIDE: three places at least 400 m from it and from each other, chosen in the place's own hash order */
const wideSet = (id) => {
  const out = [id];
  for (const x of seeded(ids.filter((y) => y !== id), "wide:" + id)) {
    if (out.length === 4) break;
    if (out.every((y) => dist(C[x], C[y]) >= 400)) out.push(x);
  }
  return out.length === 4 ? out : null;
};
/* ONE WIDE QUESTION PER PLACE, the find or the name by the place's own hash: wide sets are always hard, and
   two per place would tip the game to hard. */
const wideFor = (id) => (fnv("wide:" + id) % 2 ? "find" : "name");
/* A QUESTION ALREADY IN THE BANK KEEPS WHAT IT SHOWS (AM12-16). An approval is given to a question's wording,
   its map included (cpWordingOf), and to the records it rests on (`ev`). Chosen afresh over a longer list of
   places, most close sets and every pin's frame would move, and approved questions would fall back to draft
   and leave the game. So an off-campus question whose id is in the bank, and whose records all still exist,
   keeps its places in their order and its map's frame; only the questions the bank does not hold yet are
   chosen over every record. */
const prev = new Map(bank.questions.filter((q) => String(q.fmt || "").startsWith("offcampus-")).map((q) => [q.id, q]));
const kept = (qid) => { const p = prev.get(qid); return p && (p.ev || []).length && p.ev.every((e) => recs[e.lid]) ? p : null; };
const out = [];
const counts = { easy: 0, medium: 0, hard: 0 };
const push = (q) => { out.push(q); counts[q.level]++; };
for (const id of ids) {
  const r = recs[id], slug = id.slice(4);
  /* FIND — the numbered footprints; a find option is named by its number and nothing else */
  {
    for (const [kind, fresh] of [["near", () => closeSet(id)], ["wide", () => (wideFor(id) === "find" ? wideSet(id) : null)]]) {
      const p = kept((kind === "wide" ? "offw-find-" : "off-find-") + slug), set = p ? p.ev.map((e) => e.lid) : fresh();
      if (!set || set.length < 4) continue;
      const level = kind === "wide" ? "hard" : levelOfSet(set);
      push({
        id: (kind === "wide" ? "offw-find-" : "off-find-") + slug, fmt: "offcampus-find", level, obj: "offcampus", rids: [], pairs: [[id, "find"]],
        prompt: `Find ${r.place}.`, help: "Pick the place on the map.", pick: "one",
        options: optionsOf(set, (x, i) => "Place " + (i + 1)), accept: ["a"],
        map: { fp: Object.fromEntries(set.map((x, i) => [LETTERS[i], recs[x].fp])), home: homeOf(set.map((x) => recs[x].fp)) },
        explain: where(r), ev: ev(set), status: "draft", v: 1, scn: "off-find-" + slug,
      });
    }
  }
  /* NAME — one footprint highlighted; four names */
  for (const [kind, fresh] of [["near", () => closeSet(id)], ["wide", () => (wideFor(id) === "name" ? wideSet(id) : null)]]) {
    const p = kept((kind === "wide" ? "offw-name-" : "off-name-") + slug), set = p ? p.ev.map((e) => e.lid) : fresh();
    if (!set || set.length < 4) continue;
    const level = kind === "wide" ? "hard" : levelOfSet(set);
    const shown = p ? set : [id].concat(seeded(set.slice(1), "name:" + kind + ":" + id));
    push({
      id: (kind === "wide" ? "offw-name-" : "off-name-") + slug, fmt: "offcampus-name", level, obj: "offcampus", rids: [], pairs: [[id, "name"]],
      prompt: "Which place is highlighted?", help: "Choose its name.", pick: "one",
      options: optionsOf(shown, (x) => x.place), accept: ["a"],
      map: { fp: { focus: r.fp }, focus: true, home: homeOf([r.fp]) },
      explain: where(r), ev: ev(shown), status: "draft", v: 1, scn: "off-name-" + slug,
    });
  }
  /* PIN — the map framed on the place's zone; the footprint goes in `pin`, the answer, which no round sends ahead */
  const zone = zoneOf(id), pp = kept("off-pin-" + slug);
  push({
    id: "off-pin-" + slug, fmt: "offcampus-pin", level: ZONE_LEVEL[zone], obj: "offcampus", rids: [], pairs: [[id, "pin"]],
    prompt: `Drop a pin on ${r.place}.`, help: "Place the pin, then Check.", pick: "pin",
    map: { home: pp ? pp.map.home : FRAMES[zone], pinOn: true }, pin: { fp: r.fp },
    explain: where(r), ev: ev([id]), status: "draft", v: 1, scn: "off-pin-" + slug,
  });
}
/* keep each existing off-campus question's stamps and version, so a re-run never drops an approval — but its
   evidence stamp (`src`) only while its evidence (`ev`) is the same list (mirrors ops/compass_buildings.mjs) */
const canon = (v) => (Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v));
for (let i = 0; i < out.length; i++) {
  const q = out[i], p = prev.get(q.id);
  if (!p) continue;
  const sameEv = JSON.stringify(p.ev || []) === JSON.stringify(q.ev || []);
  for (const k of ["src", "wh", "v", "status"]) if (p[k] !== undefined && (k !== "src" || sameEv)) q[k] = p[k];
  if (canon(q) === canon(p)) out[i] = p;
}
const before = bank.questions.length;
bank.questions = bank.questions.filter((q) => !String(q.fmt || "").startsWith("offcampus-")).concat(out);
fs.writeFileSync(BANK, JSON.stringify(bank, null, 1) + "\n");
const by = (f) => out.filter((q) => q.fmt === f).length;
const zones = ids.reduce((o, id) => { o[zoneOf(id)] = (o[zoneOf(id)] || 0) + 1; return o; }, {});
console.log(`compass_offcampus: ${ids.length} records (central ${zones.central || 0}, near ${zones.near || 0}, edge ${zones.edge || 0}) → ${out.length} questions ` +
  `(find ${by("offcampus-find")}, name ${by("offcampus-name")}, pin ${by("offcampus-pin")}; easy ${counts.easy}, medium ${counts.medium}, hard ${counts.hard}); bank ${before} → ${bank.questions.length}`);
