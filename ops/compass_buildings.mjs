/* ops/compass_buildings.mjs — WRITE Find That Building!'s questions into the Badger Compass bank from the building records.
 * FTB-1 and FTB-2, his addendum of 4 October 2026, §7. Written 5 October 2026. Rewritten 6 October 2026 for amendment 12
 * (AM12-4, AM12-10): Find That Building! is its own game, and his answers that day set three rules —
 *   · questions match a map location to a building name, and NOTHING pairs a street address with a name: the address
 *     questions and the alias question are archived (archive/compass-20261006/), and a find question's candidates carry
 *     their number and nothing else;
 *   · difficulty is GEOGRAPHIC SPREAD: easy = buildings close together in central campus, hard = buildings across the
 *     whole campus;
 *   · pin-drop is on for members: the player places a pin and scores by its distance from the building.
 *
 * repo/modules/compass-buildings.json holds the records (official name, number, address, the matched footprint); this
 * script turns each into the game's questions and writes them into repo/modules/compass-bank.json beside the authored
 * questions, so the server and the demo serve, mark, stamp, review and pay them as they do every other Compass question.
 * It replaces every question whose format starts `building-` and touches nothing else; run node ops/compass_stamp.mjs
 * after it, then node netlify/lib/derive-builtin-compass.mjs.
 *
 *   building-find   "Find Memorial Union." — four footprints on the map, numbered; the number is all that names them
 *   building-name   one footprint highlighted; choose its name from four
 *   building-pin    "Drop a pin on Memorial Union." — the map alone, framed for the level; the answer is a point, marked
 *                   by its distance from the building's footprint (cpGradePin in netlify/lib/compass.mjs); the footprint
 *                   travels only in the answer (`pin`), never in what a round sends before Check
 *
 * THE LEVELS, MEASURED FROM THE RECORDS. The campus centre is Bascom Hall's footprint. A building is CENTRAL within
 * 420 m of it, NEAR within 760 m, and otherwise out on the edge (the 80 records of 6 October 2026: 31 central, 32 near, 17 on
 * the edge).
 * A find or name question's level is the spread of the four buildings it shows or names: easy when all four are central
 * and within 350 m of each other, medium when all four are within 760 m of the centre and 700 m of each other, hard
 * otherwise. Each building gets a CLOSE set (its nearest neighbours) and a WIDE set (three buildings at least 400 m from
 * it and from each other, so the map covers the campus): the close set carries the building's own level; each building
 * gets one wide question, its find or its name by its own hash, and a wide question is always hard. A pin question's level is its building's zone, and its map is framed on that zone, never on the building.
 *
 * A NAME THAT IS AN ADDRESS ("333 East Campus Mall") is asked on the open map only — its own find and pin, by its official
 * name — and is never named in a name question or offered as a wrong choice (AM13). A NEIGHBOUR IS NEVER A WRONG ANSWER ON THE MAP: a find question's other
 * footprints are at least 90 metres from the right one. Choices are fixed by a hash of the building's id, so the file is
 * the same every run. Every question rests on every record it names (`ev`), so it cannot be approved before those
 * records are, and it is withdrawn by itself if one of them changes. A QUESTION ALREADY IN THE BANK KEEPS WHAT IT SHOWS —
 * its buildings and its map's frame — so adding buildings never withdraws an approved question (AM12-16; `kept` below).
 * Prints one verdict line.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const BANK = path.join(ROOT, "repo", "modules", "compass-bank.json");
const BLD = path.join(ROOT, "repo", "modules", "compass-buildings.json");
const bank = JSON.parse(fs.readFileSync(BANK, "utf8"));
const recs = JSON.parse(fs.readFileSync(BLD, "utf8")).records || {};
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
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const named = (r) => norm(r.place) === norm(r.address);   // the building's name is its street address
const where = (r) => `${r.place} is building ${r.uwId} on the university’s campus map.`;
const optionsOf = (list, textOf) => list.map((id, i) => ({ id: LETTERS[i], text: textOf(recs[id], i) }));

/* ---------- zones ---------- */
const CTR_ID = "bld-bascom-hall";
if (!recs[CTR_ID]) { console.log("compass_buildings: REFUSED — the centre record " + CTR_ID + " is missing"); process.exit(1); }
const C = Object.fromEntries(ids.map((id) => [id, centre(recs[id].fp)]));
const CENTRE = C[CTR_ID];
const CENTRAL_M = 420, NEAR_M = 760;
const zoneOf = (id) => { const d = dist(C[id], CENTRE); return d <= CENTRAL_M ? "central" : d <= NEAR_M ? "near" : "edge"; };
const spread = (set) => { let m = 0; for (const a of set) for (const b of set) m = Math.max(m, dist(C[a], C[b])); return m; };
const levelOfSet = (set) => {
  if (set.every((id) => zoneOf(id) === "central") && spread(set) <= 350) return "easy";
  if (set.every((id) => zoneOf(id) !== "edge") && spread(set) <= 700) return "medium";
  return "hard";
};
const ZONE_LEVEL = { central: "easy", near: "medium", edge: "hard" };
/* A pin question's map is framed on its ZONE — every building of that zone and the ones inside it — so the frame never
   points at the answer. Easy shows central campus; medium, the campus out to the near ring; hard, every record. */
const frameOf = (zone) => {
  const keep = ids.filter((id) => zone === "edge" || (zone === "near" ? zoneOf(id) !== "edge" : zoneOf(id) === "central"));
  return boxOf(keep.flatMap((id) => recs[id].fp), 700, 560, 1.15);
};
const FRAMES = { central: frameOf("central"), near: frameOf("near"), edge: frameOf("edge") };

/* ---------- the sets ---------- */
const plain = (x) => !named(recs[x]);
/* CLOSE: the three nearest buildings at least 90 m away (never a name that is an address as a wrong choice) */
const closeSet = (id, okOther) => [id].concat(ids.filter((x) => x !== id && okOther(x)).map((x) => ({ x, d: dist(C[id], C[x]) }))
  .filter((o) => o.d >= 90).sort((a, b) => a.d - b.d || (a.x < b.x ? -1 : 1)).slice(0, 3).map((o) => o.x));
/* WIDE: three buildings at least 400 m from it and from each other, chosen in the building's own hash order */
const wideSet = (id, okOther) => {
  const out = [id];
  for (const x of seeded(ids.filter((y) => y !== id && okOther(y)), "wide:" + id)) {
    if (out.length === 4) break;
    if (out.every((y) => dist(C[x], C[y]) >= 400)) out.push(x);
  }
  return out.length === 4 ? out : null;
};

/* ONE WIDE QUESTION PER BUILDING, the find or the name by the building's own hash: wide sets are always hard, and two per
   building tipped the game to hard. */
const wideFor = (id) => (fnv("wide:" + id) % 2 ? "find" : "name");
/* A QUESTION ALREADY IN THE BANK KEEPS WHAT IT SHOWS (AM12-16, his answer of 6 Oct 2026: "I also want more Find a Building
   and Pin Point options"). An approval is given to a question's wording, its map included (cpWordingOf), and to the records
   it rests on (`ev`). Chosen afresh over a longer list of buildings, most close sets and every pin's frame would move, and
   the 156 questions approved that afternoon would fall back to draft and leave the game. So a building question whose id is
   in the bank, and whose records all still exist, keeps its buildings in their order and its map's frame; only the
   questions the bank does not hold yet are chosen over every record. */
const prev = new Map(bank.questions.filter((q) => String(q.fmt || "").startsWith("building-")).map((q) => [q.id, q]));
const kept = (qid) => { const p = prev.get(qid); return p && (p.ev || []).length && p.ev.every((e) => recs[e.lid]) ? p : null; };
const out = [];
const counts = { easy: 0, medium: 0, hard: 0 };
const push = (q) => { out.push(q); counts[q.level]++; };
for (const id of ids) {
  const r = recs[id], slug = id.slice(4);
  /* A BUILDING NAMED BY ITS STREET ADDRESS ("333 East Campus Mall") was left out of the game altogether on 6 Oct 2026, under
     his answer of that day: "no address-to-name matching anywhere". His answer to the AM12 report the same evening, "Include
     it", keeps that rule — no question gives a street address and asks which building it is — so such a building is asked
     on the open map only, by its official name: Find on the Map's numbered find and Pin Drop. It is never the subject of a
     name question, and never another question's choice (`plain`, in every set). AM13. */
  /* FIND — the numbered footprints; a find option is named by its number and nothing else */
  {
    for (const [kind, fresh] of [["near", () => closeSet(id, plain)], ["wide", () => (wideFor(id) === "find" ? wideSet(id, plain) : null)]]) {
      const p = kept((kind === "wide" ? "bldw-find-" : "bld-find-") + slug), set = p ? p.ev.map((e) => e.lid) : fresh();
      if (!set || set.length < 4) continue;
      const level = kind === "wide" ? "hard" : levelOfSet(set);
      push({
        id: (kind === "wide" ? "bldw-find-" : "bld-find-") + slug, fmt: "building-find", level, obj: "building", rids: [], pairs: [[id, "find"]],
        prompt: `Find ${r.place}.`, help: "Pick the building on the map.", pick: "one",
        options: optionsOf(set, (x, i) => "Building " + (i + 1)), accept: ["a"],
        map: { fp: Object.fromEntries(set.map((x, i) => [LETTERS[i], recs[x].fp])), home: homeOf(set.map((x) => recs[x].fp)) },
        explain: where(r), ev: ev(set), status: "draft", v: 1, scn: "bld-find-" + slug,
      });
    }
  }
  /* NAME — one footprint highlighted; four names; never for a building named by its address */
  if (!named(r)) for (const [kind, fresh] of [["near", () => closeSet(id, plain)], ["wide", () => (wideFor(id) === "name" ? wideSet(id, plain) : null)]]) {
    const p = kept((kind === "wide" ? "bldw-name-" : "bld-name-") + slug), set = p ? p.ev.map((e) => e.lid) : fresh();
    if (!set || set.length < 4) continue;
    const level = kind === "wide" ? "hard" : levelOfSet(set);
    const shown = p ? set : [id].concat(seeded(set.slice(1), "name:" + kind + ":" + id));
    push({
      id: (kind === "wide" ? "bldw-name-" : "bld-name-") + slug, fmt: "building-name", level, obj: "building", rids: [], pairs: [[id, "name"]],
      prompt: "Which building is highlighted?", help: "Choose its name.", pick: "one",
      options: optionsOf(shown, (x) => x.place), accept: ["a"],
      map: { fp: { focus: r.fp }, focus: true, home: homeOf([r.fp]) },
      explain: where(r), ev: ev(shown), status: "draft", v: 1, scn: "bld-name-" + slug,
    });
  }
  /* PIN — the map framed on the building's zone; the footprint goes in `pin`, the answer, which no round sends ahead */
  const zone = zoneOf(id), pp = kept("bld-pin-" + slug);
  push({
    id: "bld-pin-" + slug, fmt: "building-pin", level: ZONE_LEVEL[zone], obj: "building", rids: [], pairs: [[id, "pin"]],
    prompt: `Drop a pin on ${r.place}.`, help: "Place the pin, then Check.", pick: "pin",
    map: { home: pp ? pp.map.home : FRAMES[zone], pinOn: true }, pin: { fp: r.fp },
    explain: where(r), ev: ev([id]), status: "draft", v: 1, scn: "bld-pin-" + slug,
  });
}
/* keep each existing building question's stamps and version, so a re-run never drops an approval — but its evidence stamp
   (`src`) only while its evidence (`ev`) is the same list: a question that now rests on other records is stamped afresh by
   ops/compass_stamp.mjs, which also raises its version when its wording moved (6 Oct 2026: forty name questions read
   "stale" after their wrong answers were chosen again, because the old stamp had been copied onto new evidence) */
/* …and a question that comes out the same as the one read is written back exactly as read, its keys in their order, so
   a re-run leaves its lines alone (AM12-16: copied in this loop's order, `src` and `wh` swapped places on 156 unchanged
   questions, and the commit guard read the moved lines as an undo of db07191) */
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
bank.questions = bank.questions.filter((q) => !String(q.fmt || "").startsWith("building-")).concat(out);
fs.writeFileSync(BANK, JSON.stringify(bank, null, 1) + "\n");
const by = (f) => out.filter((q) => q.fmt === f).length;
const zones = ids.reduce((o, id) => { o[zoneOf(id)] = (o[zoneOf(id)] || 0) + 1; return o; }, {});
console.log(`compass_buildings: ${ids.length} records (central ${zones.central || 0}, near ${zones.near || 0}, edge ${zones.edge || 0}) → ${out.length} questions ` +
  `(find ${by("building-find")}, name ${by("building-name")}, pin ${by("building-pin")}; easy ${counts.easy}, medium ${counts.medium}, hard ${counts.hard}); bank ${before} → ${bank.questions.length}`);
