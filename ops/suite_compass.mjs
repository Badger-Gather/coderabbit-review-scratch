/* BADGER COMPASS — the question bank, the marking rule, the shared-ledger accounting and the privacy
 * line. Staged 4 October 2026.
 *
 * Drives netlify/actions/compass.mjs over HTTP against ops/dev.mjs — the real router, the real tiers,
 * a throwaway database — the way a member's browser drives it. What it proves, and why:
 *   · THE BANK STANDS UP: every accepted answer is an option; "Choose all" never pays for picking
 *     everything; every resource and evidence field exists; every stamp matches the shipped catalog;
 *     and the committed netlify/lib/builtin-compass.mjs is what the derive script writes today;
 *   · THE TWO COPIES OF EACH RULE AGREE: the Mock's twins in repo/assets/js/app.js are read OUT OF
 *     app.js and run beside netlify/lib/compass.mjs over the same inputs; a deliberate break of the
 *     client copy must be seen;
 *   · the rule is the stated rule: hand-written cases from the brief, not from either copy;
 *   · Compass is dark until switched on, and a preset never switches it on;
 *   · the browser never receives an answer key before it answers;
 *   · saying you know or used a resource pays nothing;
 *   · one award, reflected exactly once: a 40-point, 10-coin answer adds 40 to the shared total, 10
 *     to the wallet and 40 to the Compass board, and leaves Who's That Badger? untouched;
 *   · a resent answer, a second tab, the same resource-objective again, a Second Look and the daily
 *     allowance each pay nothing more — including two submissions racing for the last slot;
 *   · a hidden or changed resource withdraws its questions, without penalty, and lapses an approval;
 *   · familiarity and experience answers stay private: no other member and no admin view reads them,
 *     and the change history holds no line about them.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_compass.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const NO_HTTP = process.argv.includes("--no-http");
if (process.argv.slice(2).some((a) => a !== "--no-http")) { console.log("suite_compass: REFUSED — the only argument is --no-http"); process.exit(0); }
if (!NO_HTTP) {
  const { refuseNonLocal } = await import("./target.mjs");
  refuseNonLocal(SITE, "create fictional accounts and post Compass answers");
}
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};
console.log(`\nBadger Compass — ${NO_HTTP ? "no server (bank and parity only)" : SITE}\n${"=".repeat(70)}`);

const L = await import(path.join(ROOT, "netlify/lib/compass.mjs"));
const { deriveCompass, renderCompass } = await import(path.join(ROOT, "netlify/lib/derive-builtin-compass.mjs"));
const bankFile = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-bank.json"), "utf8"));
const res = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/resources.json"), "utf8"));
const byId = new Map(res.items.map((x) => [x.id, x]));
const LOCS = Object.assign(JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-locations.json"), "utf8")).records,
  JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-buildings.json"), "utf8")).records,   // FTB-1 — building records are location records
  JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-offcampus.json"), "utf8")).records);   // OCM-1 — and so are the off-campus place records
const CMAP = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/campus-map.json"), "utf8"));
const PLACE_IDS = new Set(CMAP.places.map((p) => p.id));

/* ================================================================ 1 · the bank */
{
  const Q = bankFile.questions;
  /* BC-14 — every question carries the hash of its wording and the version it is, and none changed without a new one */
  check("every question carries its wording hash, and none changed without a new version (node ops/compass_stamp.mjs --check)",
        Q.every((q) => q.wh && q.wh === L.cpWordingOf(q) && Number(q.v) >= 1), Q.filter((q) => !q.wh || q.wh !== L.cpWordingOf(q)).map((q) => q.id).slice(0, 5).join(", "));
  {
    const q0 = Q[0];
    check("a wording change changes the hash; review status, version and stamps do not",
          L.cpWordingOf({ ...q0, status: "approved", v: 9, src: "zz", wh: "zz" }) === q0.wh && L.cpWordingOf({ ...q0, prompt: q0.prompt + "?" }) !== q0.wh &&
          L.cpWordingOf({ ...q0, explain: q0.explain + "." }) !== q0.wh && L.cpWordingOf({ ...q0, options: q0.options.map((o, k) => k ? o : { ...o, text: o.text + "!" }) }) !== q0.wh);
    /* the whole cycle as the stamp tool runs it: approve v1, change the prompt and raise the version, approve again */
    const appr = { [q0.id]: { status: "approved", src: q0.src, v: 1 } };
    const q1 = { ...q0, prompt: q0.prompt + " (reworded)" };
    const q1v = { ...q1, v: (Number(q1.v) || 1) + 1, wh: L.cpWordingOf(q1) };
    check("approved, then reworded and given a new version, it reads draft; approved again for that version, approved",
          L.cpReviewOf({ ...q0, v: 1 }, appr) === "approved" && L.cpReviewOf(q1v, appr) === "draft" &&
          L.cpReviewOf(q1v, { [q0.id]: { status: "approved", src: q0.src, v: q1v.v } }) === "approved");
  }
  const ids = new Set();
  const bad = [];
  for (const q of Q) {
    if (ids.has(q.id)) bad.push(`${q.id}: duplicate id`); ids.add(q.id);
    if (!/^[a-z0-9-]{6,48}$/.test(q.id)) bad.push(`${q.id}: id shape`);
    /* FTB / OCM — a Find That Building! or Find That Place! question is checked by its own rules (the blocks after this loop) */
    if (L.cpIsBuilding(q.fmt) || L.cpIsOffcampus(q.fmt)) continue;
    if (!["easy", "medium", "hard"].includes(q.level)) bad.push(`${q.id}: level`);
    if (!L.CP_OBJECTIVES.includes(q.obj)) bad.push(`${q.id}: objective`);
    if (!String(q.prompt || "").trim() || !String(q.explain || "").trim() || !String(q.help || "").trim()) bad.push(`${q.id}: prompt, explanation or help missing`);
    for (const rid of q.rids) if (!byId.has(rid)) bad.push(`${q.id}: unknown resource ${rid}`);
    for (const e of q.ev || []) {
      if (e.lid) {
        const r = LOCS[e.lid];
        if (!r) bad.push(`${q.id}: no location record ${e.lid}`);
        else if (r.status !== "checked" || !r.source || !r.verified) bad.push(`${q.id}: location ${e.lid} is not checked against a provider source`);
        continue;
      }
      for (const f of e.f) if (!byId.has(e.rid) || byId.get(e.rid)[f] === undefined || byId.get(e.rid)[f] === "") bad.push(`${q.id}: evidence ${e.rid}.${f} is empty`);
    }
    if (!(q.ev || []).length) bad.push(`${q.id}: no evidence`);
    if (!(q.pairs || []).length || q.pairs.some((p) => !q.rids.includes(p[0]) || !L.CP_OBJECTIVES.includes(p[1]))) bad.push(`${q.id}: reward pairs`);
    if (q.pick === "pairs") {
      const L = q.left.map((o) => o.id), R = q.right.map((o) => o.id);
      if (!q.accept.length || q.accept.some((a) => !L.includes(a[0]) || !R.includes(a[1]))) bad.push(`${q.id}: an accepted link names a card that is not there`);
      if (!["one", "many"].includes(q.rule)) bad.push(`${q.id}: no rule (one or many)`);
      if (q.rule === "one" && (new Set(q.accept.map((a) => a[0])).size !== q.accept.length || new Set(q.accept.map((a) => a[1])).size !== q.accept.length)) bad.push(`${q.id}: "One match each" with a card matched twice`);
      if (q.rule === "one" && !/One match each/.test(q.help)) bad.push(`${q.id}: the rule is not said`);
      if (q.rule === "many" && !/several matches/.test(q.help)) bad.push(`${q.id}: the rule is not said`);
      if (L.length < 3 || L.length > 5) bad.push(`${q.id}: ${L.length} cards — the brief says three to five`);
      continue;
    }
    if (q.pick === "combo") {
      /* BUILD A REFERRAL (BC-12.8): who can help, then a first step for THAT resource */
      const W = q.who.map((o) => o.id), S = q.steps.map((o) => o.id);
      if (!q.fit.length || q.fit.some((x) => !W.includes(x))) bad.push(`${q.id}: a fitting resource that is not offered`);
      if (!q.accept.length || q.accept.some((a) => !q.fit.includes(a[0]) || !S.includes(a[1]))) bad.push(`${q.id}: a valid referral that is not a fitting resource with an offered step`);
      if (new Set(q.steps.map((o) => o.text)).size !== q.steps.length || new Set(q.who.map((o) => o.text)).size !== q.who.length) bad.push(`${q.id}: two options read the same`);
      if (q.steps.some((o) => /\d{3}-\d{3}-\d{4}/.test(o.text))) bad.push(`${q.id}: a phone number in a step — phone numbers are never evidence`);
      if (q.steps.some((o) => o.rid)) bad.push(`${q.id}: a step carries its resource id to the browser — that would give the answer away`);
      if (!/first step/i.test(q.help)) bad.push(`${q.id}: the two choices are not said`);
      continue;
    }
    if (q.pick === "order") {
      if (!L.cpOrderSatisfiable(q)) bad.push(`${q.id}: the ordering rules cannot all be met, or the example breaks them`);
      if (q.steps.length < 3 || q.steps.length > 5) bad.push(`${q.id}: ${q.steps.length} steps — the brief says three to five`);
      const tied = new Set(q.before.flat());
      if (q.steps.some((x) => !tied.has(x.id))) bad.push(`${q.id}: a step no rule mentions would score nothing either way`);
      continue;
    }
    if (q.pick === "route") {
      /* CHOOSE YOUR ROUTE (BC-12.9): every turn reachable, every route ends within eight turns without looping, at least
         two supported endings and one that is not; endings named so nothing gives the judgement away; each turn's
         card is one the question carries; each turn has its hint (BC-12.13) */
      for (const pr of L.cpRouteProblems(q)) bad.push(`${q.id}: ${pr}`);
      for (const [id, e] of Object.entries(q.ends || {})) {
        if (!/^e\d+$/.test(id)) bad.push(`${q.id}: ending id ${id} could give its judgement away`);
        if (![0, 0.5, 1].includes(Number(e.credit))) bad.push(`${q.id}: ending ${id} credit ${e.credit} — full, half or none`);
        if (!String(e.text || "").trim()) bad.push(`${q.id}: ending ${id} says nothing`);
      }
      for (const [id, n] of Object.entries(q.nodes || {})) {
        if (!String(n.say || "").trim()) bad.push(`${q.id}: turn ${id} says nothing`);
        if (n.show && !q.rids.includes(n.show)) bad.push(`${q.id}: turn ${id} shows a card the question does not carry`);
        if (!String(n.hint || "").trim()) bad.push(`${q.id}: turn ${id} has no hint`);
      }
      if (q.adv !== "route") bad.push(`${q.id}: a route that is not an adventure draft`);
      continue;
    }
    if (q.map) {
      for (const pid of q.map.show || []) if (!PLACE_IDS.has(pid)) bad.push(`${q.id}: map place ${pid} is not on the campus map`);
      for (const o of q.options) if (o.place && !PLACE_IDS.has(o.place)) bad.push(`${q.id}: option place ${o.place} is not on the campus map`);
      if (q.fmt === "place") for (const a of q.accept) { const o = q.options.find((x) => x.id === a); if (o.place && !q.ev.some((e) => e.lid && LOCS[e.lid] && LOCS[e.lid].place === o.place)) bad.push(`${q.id}: accepted place ${o.place} has no checked location record`); }
    }
    const groups = q.pick === "parts" ? q.parts : [q];
    for (const g of groups) {
      const oid = g.options.map((o) => o.id);
      if (new Set(oid).size !== oid.length) bad.push(`${q.id}: duplicate option ids`);
      if (!g.accept.length || g.accept.some((a) => !oid.includes(a))) bad.push(`${q.id}: an accepted answer is not an option`);
      if (new Set(g.options.map((o) => o.text)).size !== g.options.length) bad.push(`${q.id}: two options read the same`);
      for (const o of g.options) if (o.rid && !byId.has(o.rid)) bad.push(`${q.id}: option names unknown resource ${o.rid}`);
    }
    /* Pick one, several right: only where the question says so (a resource offered in more than one place). */
    if (q.pick === "one" && q.accept.length !== 1 && !/More than one .* is right/.test(q.help)) bad.push(`${q.id}: "one" with ${q.accept.length} answers and no word that several are right`);
    if (q.pick === "all" && q.options.length - q.accept.length < q.accept.length) bad.push(`${q.id}: fewer wrong options than right ones — picking everything would pay`);
    if (q.pick === "all" && !/Choose all that fit/.test(q.help + " " + q.prompt)) bad.push(`${q.id}: "Choose all that fit" is not said`);
    if (!q.scn) bad.push(`${q.id}: no scenario id`);
    if (q.status !== "draft") bad.push(`${q.id}: status ${q.status} in the file — approval is given in Recognition, never typed`);
  }
  check(`the bank's ${Q.length} questions are well formed`, !bad.length, bad.slice(0, 8).join("\n         "));

  /* FTB-1 · THE BUILDING RECORDS, re-derived here rather than trusted: each record's own map point is inside its own
     footprint and inside no other record's, every record names its evidence and the day it was read, and every one is a
     draft in the file — approval is given in Recognition. */
  {
    const B = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-buildings.json"), "utf8")).records;
    const ins = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; };
    const ids = Object.keys(B), rb = [];
    /* AM12-16 — the outline. FTB-1's rule: the record's own point is inside it. The second rule: the point is inside no
       outline, and the outline within 10 m carries the building's own name in OpenStreetMap. That name is read here from the
       source the drawn map was built from (the drawn map keeps no names), never off the record; and every footprint must be
       one the map itself draws, never one drawn by hand. */
    const MAPJ = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/campus-map.json"), "utf8"));
    const DRAWN = new Set([...(MAPJ.buildings || []), ...(MAPJ.buildingsNamed || [])].map((p) => JSON.stringify(p)));
    /* in the order ops/build_campus_map.mjs reads them: the August outlines, then every footprints-extra-*.json (AM13) */
    const SRCD = path.join(ROOT, "docs/sources/campus-map"), SRCF = path.join(SRCD, "footprints-20260801.json");
    const NAMED = fs.existsSync(SRCF) ? [SRCF].concat(fs.readdirSync(SRCD).filter((f) => /^footprints-extra-.+\.json$/.test(f)).sort().map((f) => path.join(SRCD, f)))
      .flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")).buildings || []).filter((b) => b.ring && b.ring.length >= 4 && b.name) : null;
    if (!NAMED) rb.push("docs/sources/campus-map/footprints-20260801.json is missing from this copy (CLAUDE.md's container copy leaves docs/sources out: copy that folder in), so no outline matched by name can be checked");
    const GENERIC = new Set(["hall", "building", "the", "and", "of", "for", "center", "residence", "house", "laboratory", "laboratories", "lab",
      "memorial", "uw", "university", "wisconsin", "school", "new", "old", "annex", "facility", "plaza", "dr", "st"]);
    const words = (s) => new Set(String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !GENERIC.has(w)));
    const agree = (a, b) => { const A = words(a), W = words(b); return [...A].some((w) => W.has(w)); };
    const gap = (pt, poly) => { let best = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay; const s = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(pt[0] - (ax + s * dx), pt[1] - (ay + s * dy))); } return best; };
    for (const id of ids) {
      const r = B[id];
      if (r.id !== id || !/^bld-[a-z0-9-]+$/.test(id) || r.kind !== "building") rb.push(`${id}: id or kind`);
      if (r.status !== "draft") rb.push(`${id}: status ${r.status} in the file`);
      if (!r.place || !r.address || !/^\d{4}[A-Z]?$/.test(String(r.uwId || ""))) rb.push(`${id}: name, address or building number missing`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.verified || "") || !(r.evidence || []).length || !(r.evidence || []).every((u) => /^https:\/\/maps\.wisc\.edu\//.test(u)) || !/^https:\/\/maps\.wisc\.edu\//.test(r.source || "")) rb.push(`${id}: evidence`);
      if (!Array.isArray(r.fp) || r.fp.length < 4 || !Array.isArray(r.point)) { rb.push(`${id}: no footprint or no point`); continue; }
      if (!DRAWN.has(JSON.stringify(r.fp))) rb.push(`${id}: its footprint is not an outline the campus map draws`);
      if (!r.outline) { if (!ins(r.point, r.fp)) rb.push(`${id}: its own point is not inside its footprint`); }
      else if (NAMED) {
        const i = (MAPJ.buildingsNamed || []).findIndex((p) => JSON.stringify(p) === JSON.stringify(r.fp)), src = i >= 0 ? NAMED[i] : null;
        if (!src || src.id !== r.outline.osm || src.name !== r.outline.name) rb.push(`${id}: its footprint is not the named outline it cites`);
        else if (![r.place].concat(r.aliases || []).some((n) => agree(n, src.name))) rb.push(`${id}: its outline is named ${src.name}, not this building`);
        if (ins(r.point, r.fp) || gap(r.point, r.fp) > 10) rb.push(`${id}: matched by name, but its point is inside the outline or more than 10 m from it`);
      }
      for (const o of ids) if (o !== id && Array.isArray(B[o].fp) && Array.isArray(r.point) && ins(r.point, B[o].fp)) rb.push(`${id}: its point is also inside ${o}`);
      if ((r.aliases || []).some((a) => a.toLowerCase() === r.place.toLowerCase())) rb.push(`${id}: an alias that is its own name`);
      if (r.photo || r.image) rb.push(`${id}: a photo without a rights record`);
    }
    check(`FTB-1, AM12-16: ${ids.length} building records, at least 25, each with its evidence, its day, its own footprint on the campus map, and a draft`, ids.length >= 25 && !rb.length, rb.slice(0, 6).join("; "));
    const BQ = Q.filter((q) => L.cpIsBuilding(q.fmt)), qb = [];
    const cen = (p) => { let x = 0, y = 0; p.forEach((v) => { x += v[0]; y += v[1]; }); return [x / p.length, y / p.length]; };
    /* AM12-4 / AM12-10, his answers of 6 Oct 2026 — re-derived here from his sentences, not read off the generator:
       "Questions match a map location to a building name; no address-to-name matching anywhere" and "easy = buildings close
       together in central campus, hard = buildings across the whole campus". The centre is Bascom Hall; central is within
       420 m of it, near within 760 m; a set is easy when all four are central and within 350 m of each other, medium when all
       four are within 760 m and 700 m of each other, otherwise hard; a pin question takes its building's zone. */
    const CTR = cen(B["bld-bascom-hall"].fp), dC = (id) => Math.hypot(cen(B[id].fp)[0] - CTR[0], cen(B[id].fp)[1] - CTR[1]);
    const zone = (id) => (dC(id) <= 420 ? "central" : dC(id) <= 760 ? "near" : "edge");
    const spread = (set) => Math.max(...set.flatMap((a) => set.map((b) => Math.hypot(cen(B[a].fp)[0] - cen(B[b].fp)[0], cen(B[a].fp)[1] - cen(B[b].fp)[1]))));
    const setLevel = (set) => (set.every((x) => zone(x) === "central") && spread(set) <= 350 ? "easy" : set.every((x) => zone(x) !== "edge") && spread(set) <= 700 ? "medium" : "hard");
    const ADDR = /\b\d{2,5}\s+(?:[NSEW]\.?\s+|North\s+|South\s+|East\s+|West\s+)?[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:St|Street|Ave|Avenue|Dr|Drive|Mall|Blvd|Rd|Road|Ct|Pl|Place|Way|Ln|Lane|Pkwy)\b/;
    const names = Object.values(B).map((r) => r.place);
    /* AM13 — his answer of 6 Oct 2026 for 333 East Campus Mall, whose official name is its street address: "Include it". The
       rule still holds that no question gives a street address and asks which building it is, so such a building is asked on
       the open map only — its own find and pin, worded with that name — and is never named in a name question or offered as
       another question's choice. Re-derived here from his sentence, not read off the generator. */
    const flat = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const byAddr = (r) => !!r && flat(r.place) === flat(r.address);
    const ownPrompt = (q) => { const r = B[(q.pairs && q.pairs[0] && q.pairs[0][0]) || ""]; return byAddr(r) && ((q.fmt === "building-find" && q.prompt === `Find ${r.place}.`) || (q.fmt === "building-pin" && q.prompt === `Drop a pin on ${r.place}.`)); };
    for (const q of BQ) {
      const own = B[(q.pairs && q.pairs[0] && q.pairs[0][0]) || ""];
      if (!own || q.pairs.length !== 1 || q.rids.length || q.obj !== "building") { qb.push(`${q.id}: its record, pairs, resources or objective`); continue; }
      if (q.status !== "draft" || !q.scn || !q.src || !q.wh) qb.push(`${q.id}: draft or stamps`);
      if (!(q.ev || []).length || q.ev.some((e) => !e.lid || !B[e.lid])) qb.push(`${q.id}: rests on a record that is not a building record`);
      const set = (q.ev || []).map((e) => e.lid).filter((x) => B[x]);
      if (set.some((x) => x !== own.id && byAddr(B[x]))) qb.push(`${q.id}: offers a building named by its street address as a choice`);
      if (q.fmt === "building-pin") {
        if (q.pick !== "pin" || q.options || q.accept || q.prompt !== `Drop a pin on ${own.place}.`) qb.push(`${q.id}: pick, options or prompt`);
        if (!q.pin || JSON.stringify(q.pin.fp) !== JSON.stringify(own.fp)) qb.push(`${q.id}: the answer is not the record's footprint`);
        if (!q.map || !q.map.home || q.map.fp || q.map.focus) qb.push(`${q.id}: the map carries a footprint — the answer would travel before Check`);
        if (q.level !== { central: "easy", near: "medium", edge: "hard" }[zone(own.id)]) qb.push(`${q.id}: level ${q.level}, its zone is ${zone(own.id)}`);
        continue;
      }
      if (q.pick !== "one" || (q.accept || []).length !== 1 || (q.options || []).length !== 4) { qb.push(`${q.id}: pick, accept or four options`); continue; }
      const right = q.options.find((o) => o.id === q.accept[0]);
      if (new Set(q.options.map((o) => o.text)).size !== 4 || !right) qb.push(`${q.id}: four different options and one right`);
      if (q.options.some((o) => ADDR.test(o.text)) || (ADDR.test(q.prompt) && !ownPrompt(q))) qb.push(`${q.id}: a street address on a building question`);
      const wide = /^bldw-(find|name)-/.test(q.id);
      if (q.level !== (wide ? "hard" : setLevel(set))) qb.push(`${q.id}: level ${q.level}, its set says ${wide ? "hard" : setLevel(set)}`);
      if (q.fmt === "building-find") {
        if (q.prompt !== `Find ${own.place}.`) qb.push(`${q.id}: prompt`);
        if (q.options.some((o) => !/^Building [1-4]$/.test(o.text))) qb.push(`${q.id}: a find option is named by more than its number`);
        if (q.options.some((o) => !Array.isArray(q.map.fp[o.id]))) qb.push(`${q.id}: an option with no footprint`);
        if (JSON.stringify(q.map.fp[right.id]) !== JSON.stringify(own.fp)) qb.push(`${q.id}: the right footprint is not the record's`);
        const c = cen(own.fp);
        if (q.options.some((o) => o.id !== right.id && Math.hypot(cen(q.map.fp[o.id])[0] - c[0], cen(q.map.fp[o.id])[1] - c[1]) < 90)) qb.push(`${q.id}: a wrong footprint within 90 m of the right one`);
      } else if (q.fmt === "building-name") {
        if (byAddr(own)) qb.push(`${q.id}: a name question about a building named by its street address`);
        if (q.options.some((o) => !names.includes(o.text)) || right.text !== own.place) qb.push(`${q.id}: options are not building names, or the right one is not this building`);
        if (!q.map || !q.map.focus || JSON.stringify(q.map.fp.focus) !== JSON.stringify(own.fp)) qb.push(`${q.id}: the highlighted footprint is not the record's`);
      } else qb.push(`${q.id}: a building format the game no longer has (${q.fmt})`);
    }
    check(`FTB-2: the ${BQ.length} building questions — one record each, find options named by number only, the pin's footprint kept out of its map, levels by spread`,
          BQ.length >= 75 && !qb.length, qb.slice(0, 6).join("; "));
    const lv = (f) => ["easy", "medium", "hard"].map((l) => BQ.filter((q) => f.includes(q.fmt) && q.level === l).length);
    check(`AM12-10: Find That Building! draws a mix in both its modes — map ${lv(["building-find", "building-name"]).join("/")}, pin ${lv(["building-pin"]).join("/")} (easy/medium/hard)`,
          lv(["building-find", "building-name"]).every((n) => n > 0) && lv(["building-pin"]).every((n) => n > 0));
    const addrAt = (q) => (ADDR.test(q.prompt || "") && !ownPrompt(q)) || (q.options || []).some((o) => ADDR.test(o.text || ""));
    check("AM12-10, AM13: no question gives a street address and asks which building it is — no address or alias question; an address appears only as the official name of the building a find or pin question asks for",
          !Q.some((q) => ["building-address", "building-alias"].includes(q.fmt)) && !Q.some(addrAt),
          Q.filter(addrAt).map((q) => q.id).slice(0, 5).join(", "));
    const byAddrQs = BQ.filter((q) => byAddr(B[(q.pairs && q.pairs[0] && q.pairs[0][0]) || ""]));
    check(`AM13: a building named by its street address is asked on the open map only — ${byAddrQs.map((q) => q.fmt.slice(9)).sort().join(", ") || "no questions"}`,
          byAddrQs.length >= 2 && byAddrQs.every((q) => ["building-find", "building-pin"].includes(q.fmt)) && byAddrQs.some((q) => q.fmt === "building-pin"),
          byAddrQs.map((q) => q.id).join(", "));
  }

  /* OCM-1 · THE OFF-CAMPUS PLACE RECORDS (COMPASS-OFF-CAMPUS-MAP, 15 November 2026), re-derived here rather than
     trusted, on FTB-1's pattern: each record's own map point is inside its own footprint and inside no other place
     record's, every record names its provider evidence and the day it was read, every footprint is one the widened
     campus map draws, and every one is a draft in the file — approval is given in Recognition. The places are the
     in-scope off-campus resources of Issue Report 6 (26 October 2026): the library, the courthouse and city
     buildings, the Tenant Resource Center and food pantries. Emergency departments and urgent care are not among
     them (DEC-COMPASS-CRISIS, checked over the whole bank below). */
  {
    const B = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-offcampus.json"), "utf8")).records;
    const ins = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; };
    const ids = Object.keys(B), rb = [];
    const MAPJ = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/campus-map.json"), "utf8"));
    const DRAWN = new Set([...(MAPJ.buildings || []), ...(MAPJ.buildingsNamed || [])].map((p) => JSON.stringify(p)));
    for (const id of ids) {
      const r = B[id];
      if (r.id !== id || !/^off-[a-z0-9-]+$/.test(id) || r.kind !== "place") rb.push(`${id}: id or kind`);
      if (r.status !== "draft") rb.push(`${id}: status ${r.status} in the file`);
      if (!r.place || !r.building || !r.address) rb.push(`${id}: place, building or address missing`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.verified || "") || !(r.evidence || []).length || !(r.evidence || []).every((u) => /^https:\/\//.test(u)) || !/^https:\/\//.test(r.source || "") || /maps\.wisc\.edu/.test(r.source || "")) rb.push(`${id}: evidence is not the provider's own page`);
      if (!Array.isArray(r.fp) || r.fp.length < 4 || !Array.isArray(r.point)) { rb.push(`${id}: no footprint or no point`); continue; }
      if (!DRAWN.has(JSON.stringify(r.fp))) rb.push(`${id}: its footprint is not an outline the campus map draws`);
      if (!ins(r.point, r.fp)) rb.push(`${id}: its own point is not inside its footprint`);
      for (const o of ids) if (o !== id && Array.isArray(B[o].fp) && ins(r.point, B[o].fp)) rb.push(`${id}: its point is also inside ${o}`);
    }
    check(`OCM-1: ${ids.length} off-campus place records, at least 8, each verified against its provider's own page, its own footprint on the widened map, and a draft`, ids.length >= 8 && !rb.length, rb.slice(0, 6).join("; "));
    const OQ = Q.filter((q) => L.cpIsOffcampus(q.fmt)), qb = [];
    const cen = (p) => { let x = 0, y = 0; p.forEach((v) => { x += v[0]; y += v[1]; }); return [x / p.length, y / p.length]; };
    /* The centre is the Wisconsin State Capitol; central is within 500 m of it, near within 2,100 m; a set is easy
       when all four are central and within 650 m of each other, medium when none is at the edge and they are within
       1,500 m of each other, otherwise hard; a pin question takes its place's zone. Re-derived from the generator's
       stated rules (ops/compass_offcampus.mjs), not read off its output. */
    const CTR = cen(B["off-wisconsin-state-capitol"].fp), dC = (id) => Math.hypot(cen(B[id].fp)[0] - CTR[0], cen(B[id].fp)[1] - CTR[1]);
    const zone = (id) => (dC(id) <= 500 ? "central" : dC(id) <= 2100 ? "near" : "edge");
    const spread = (set) => Math.max(...set.flatMap((a) => set.map((b) => Math.hypot(cen(B[a].fp)[0] - cen(B[b].fp)[0], cen(B[a].fp)[1] - cen(B[b].fp)[1]))));
    const setLevel = (set) => (set.every((x) => zone(x) === "central") && spread(set) <= 650 ? "easy" : set.every((x) => zone(x) !== "edge") && spread(set) <= 1500 ? "medium" : "hard");
    for (const q of OQ) {
      const own = B[(q.pairs && q.pairs[0] && q.pairs[0][0]) || ""];
      if (!own || q.pairs.length !== 1 || q.rids.length || q.obj !== "offcampus") { qb.push(`${q.id}: its record, pairs, resources or objective`); continue; }
      if (q.status !== "draft" || !q.scn || !q.src || !q.wh) qb.push(`${q.id}: draft or stamps`);
      if (!(q.ev || []).length || q.ev.some((e) => !e.lid || !B[e.lid])) qb.push(`${q.id}: rests on a record that is not a place record`);
      if (q.explain !== `${own.place} is at ${own.address} in Madison.`) qb.push(`${q.id}: its explanation does not name the place and its address`);
      const set = (q.ev || []).map((e) => e.lid).filter((x) => B[x]);
      if (q.fmt === "offcampus-pin") {
        if (q.pick !== "pin" || q.options || q.accept || q.prompt !== `Drop a pin on ${own.place}.`) qb.push(`${q.id}: pick, options or prompt`);
        if (!q.pin || JSON.stringify(q.pin.fp) !== JSON.stringify(own.fp)) qb.push(`${q.id}: the answer is not the record's footprint`);
        if (!q.map || !q.map.home || q.map.fp || q.map.focus) qb.push(`${q.id}: the map carries a footprint — the answer would travel before Check`);
        if (q.level !== { central: "easy", near: "medium", edge: "hard" }[zone(own.id)]) qb.push(`${q.id}: level ${q.level}, its zone is ${zone(own.id)}`);
        continue;
      }
      if (q.pick !== "one" || (q.accept || []).length !== 1 || (q.options || []).length !== 4) { qb.push(`${q.id}: pick, accept or four options`); continue; }
      const right = q.options.find((o) => o.id === q.accept[0]);
      if (new Set(q.options.map((o) => o.text)).size !== 4 || !right) qb.push(`${q.id}: four different options and one right`);
      const wide = /^offw-(find|name)-/.test(q.id);
      if (q.level !== (wide ? "hard" : setLevel(set))) qb.push(`${q.id}: level ${q.level}, its set says ${wide ? "hard" : setLevel(set)}`);
      if (q.fmt === "offcampus-find") {
        if (q.prompt !== `Find ${own.place}.`) qb.push(`${q.id}: prompt`);
        if (q.options.some((o) => !/^Place [1-4]$/.test(o.text))) qb.push(`${q.id}: a find option is named by more than its number`);
        if (q.options.some((o) => !Array.isArray(q.map.fp[o.id]))) qb.push(`${q.id}: an option with no footprint`);
        if (JSON.stringify(q.map.fp[right.id]) !== JSON.stringify(own.fp)) qb.push(`${q.id}: the right footprint is not the record's`);
        const c = cen(own.fp);
        if (q.options.some((o) => o.id !== right.id && Math.hypot(cen(q.map.fp[o.id])[0] - c[0], cen(q.map.fp[o.id])[1] - c[1]) < 90)) qb.push(`${q.id}: a wrong footprint within 90 m of the right one`);
      } else if (q.fmt === "offcampus-name") {
        const places = Object.values(B).map((r) => r.place);
        if (q.prompt !== "Which place is highlighted?") qb.push(`${q.id}: prompt`);
        if (q.options.some((o) => !places.includes(o.text)) || right.text !== own.place) qb.push(`${q.id}: options are not place names, or the right one is not this place`);
        if (!q.map || !q.map.focus || JSON.stringify(q.map.fp.focus) !== JSON.stringify(own.fp)) qb.push(`${q.id}: the highlighted footprint is not the record's`);
      } else qb.push(`${q.id}: an off-campus format the game does not have (${q.fmt})`);
    }
    check(`OCM-2: the ${OQ.length} off-campus questions — one record each, find options named by number only, the pin's footprint kept out of its map, levels by spread`, OQ.length >= 40 && !qb.length, qb.slice(0, 6).join("; "));
    const lv = (f) => ["easy", "medium", "hard"].map((l) => OQ.filter((q) => f.includes(q.fmt) && q.level === l).length);
    check(`OCM-2: Find That Place! draws a mix in both its modes — map ${lv(["offcampus-find", "offcampus-name"]).join("/")}, pin ${lv(["offcampus-pin"]).join("/")} (easy/medium/hard)`,
          lv(["offcampus-find", "offcampus-name"]).every((n) => n > 0) && lv(["offcampus-pin"]).every((n) => n > 0));
  }
  /* DEC-COMPASS-CRISIS, his ruling of 16 Oct 2026 — "Keep them out for good": no bank question touches a crisis line or
     emergency resource (the six AM12-10 held are in archive/compass-20261016/), so no generator can bring one back; and
     AM12-10 (b), the levels, each re-derived here from the catalog and the question's own content */
  {
    const CRISIS = /crisis|emergenc|hotline|warm line|suicid|988|911|24\/7|survivor|assault|abuse|overdose|narcan|rape|stalking/i;
    const crisisRid = new Set([...byId.values()].filter((it) => it.urgent || CRISIS.test(`${it.name || ""} ${it.what || ""}`)).map((it) => it.id));
    const touches = (q) => (q.rids || []).some((r) => crisisRid.has(r)) ||
      /\b(crisis|emergency|suicide|988|911|hotline)\b/i.test(JSON.stringify([q.prompt, q.options, q.explain, q.left, q.right, q.who, q.steps, q.nodes, q.ends, q.quote, q.excerpt, q.fit, q.before, q.example]));
    const crisisQs = Q.filter((q) => touches(q) || q.hold);
    check("DEC-COMPASS-CRISIS: no question in the bank touches a crisis line or emergency resource, and none carries a hold",
          !crisisQs.length, crisisQs.map((q) => q.id).slice(0, 6).join(", "));
    const lvlBad = Q.filter((q) => (q.fmt === "name-purpose" && q.level !== (q.revised ? "medium" : "easy")) ||
      (q.fmt === "channel" && q.level !== ((q.pick === "all" ? (q.accept || []).length : 1) <= 1 ? "easy" : (q.accept || []).length === 2 ? "medium" : "hard")));
    check("AM12-10: purpose questions are easy, or medium when their wrong answers come from the same category; channel questions take one level per right way to use it",
          !lvlBad.length, lvlBad.map((q) => `${q.id} ${q.level}`).slice(0, 6).join(", "));
    const quickLv = ["easy", "medium", "hard"].map((l) => Q.filter((q) => L.CP_TYPES.quick.includes(q.fmt) && q.level === l).length);
    check(`AM12-10: Compass's Quick Questions hold every level (${quickLv.join("/")})`, quickLv.every((n) => n > 0));
  }
  /* Two parts since BC-13 (his addendum 3, 4 Oct 2026): the staging slice, and one or two drafts built from the
     catalog (`wide`) for every other resource that can carry a fair question — or a recorded reason it cannot. */
  /* BC-12.7 on: catalog-built ADVENTURE drafts (`adv`) are a third part, checked in their own block below, so they
     neither grow the staging slice nor count as a resource's one or two per-resource drafts. */
  const slice = Q.filter((q) => !q.wide && !q.adv && !L.cpIsBuilding(q.fmt) && !L.cpIsOffcampus(q.fmt)), wide = Q.filter((q) => q.wide);
  const sliceR = new Set(slice.flatMap((q) => q.rids));
  check("the staging slice still covers 20–30 resources and 60–120 questions (the first slice plus the adventure examples)",
        slice.length >= 60 && slice.length <= 120 && sliceR.size >= 20 && sliceR.size <= 30);
  const per = {};
  for (const q of wide) per[q.rids[0]] = (per[q.rids[0]] || []).concat([q]);
  const noQ = bankFile.noQuestion || {};
  const subjects = new Set(Q.filter((q) => !q.adv && !L.cpIsBuilding(q.fmt) && !L.cpIsOffcampus(q.fmt)).map((q) => q.rids[0]));
  const wideBad = [];
  for (const [rid, qs] of Object.entries(per)) {
    if (sliceR.has(rid)) wideBad.push(`${rid}: already in the staging slice`);
    if (qs.length > 2) wideBad.push(`${rid}: ${qs.length} drafts — the addendum says one or two`);
    if (!qs.some((q) => q.obj === "purpose")) wideBad.push(`${rid}: no purpose question — a member's first question on any resource is what it is for`);
    if (qs.some((q) => q.rids.length !== 1)) wideBad.push(`${rid}: a catalog-built draft names more than its own resource`);
  }
  for (const it of res.items) {
    const why = String(noQ[it.id] || "").trim();
    if (!subjects.has(it.id) && !why) wideBad.push(`${it.id}: no question and no recorded reason`);
    if (subjects.has(it.id) && why) wideBad.push(`${it.id}: has questions and a reason for none`);
  }
  check(`every other resource has one or two catalog-built drafts starting with what it is for, or a recorded reason for none (${Object.keys(per).length} with drafts, ${Object.keys(noQ).length} with a reason)`,
        !wideBad.length, wideBad.slice(0, 8).join("\n         "));
  check("every question format the brief names is represented, the three adventure formats included",
        ["name-purpose", "need-resource", "resource-access", "channel", "choose-all", "connect", "check", "wording", "sleuth", "place", "place-reverse", "pairs", "order", "sort", "referral",
         "route", "missing", "detective"].every((f) => Q.some((q) => q.fmt === f)));
  /* BC-12.9, BC-12.10, BC-12.11 — the conversations, and the two evidence formats built from the catalog */
  {
    const mb = [], miss = Q.filter((q) => q.fmt === "missing"), det = Q.filter((q) => q.fmt === "detective"), routes = Q.filter((q) => q.pick === "route");
    const KIND = ["What it helps with", "How to take the first step", "Who can use it", "Its phone number", "Its street address", "Its opening hours"];
    for (const q of miss) {
      if (q.adv !== "missing" || q.pick !== "all" || !q.quote) mb.push(`${q.id}: not a missing-piece draft`);
      if (q.options.some((o) => !KIND.includes(o.text))) mb.push(`${q.id}: an option that is not a kind of detail — an option never states a fact`);
      const acc = q.options.filter((o) => q.accept.includes(o.id)).map((o) => o.text);
      if (acc.some((t) => /phone|street|hours/.test(t))) mb.push(`${q.id}: a detail the master prompt calls unnecessary is accepted as missing`);
      if (!acc.includes("How to take the first step")) mb.push(`${q.id}: the first step is not among the missing pieces`);
      if (/good place for/.test(q.quote) === acc.includes("What it helps with")) mb.push(`${q.id}: what it is for is accepted as missing while the quote says it, or the reverse`);
      if (/\b(book|apply|call|visit|open|register|sign up|walk in|show your)\b/i.test(q.quote)) mb.push(`${q.id}: the quote already gives a step`);
    }
    for (const q of det) {
      const it = byId.get(q.excerpt);
      if (q.adv !== "detective" || !it || q.rids[0] !== q.excerpt || q.open !== true || q.obj !== "check") mb.push(`${q.id}: not an open-resource detective draft on its own card`);
      if (!it) continue;
      const lines = ["what", "best", "step", "limits"].map((f) => String(it[f] || "").trim()).sort();
      if (JSON.stringify(q.options.map((o) => o.text).sort()) !== JSON.stringify(lines)) mb.push(`${q.id}: the lines are not the card's own`);
      const ans = (q.options.find((o) => o.id === q.accept[0]) || {}).text;
      if (q.accept.length !== 1 || (ans !== it.step.trim() && ans !== it.limits.trim())) mb.push(`${q.id}: the answer is not the card's first step or its eligibility line`);
    }
    for (const q of routes) {
      const ends = Object.values(q.ends), turns = Object.values(q.nodes);
      if (!turns.some((n) => n.show)) mb.push(`${q.id}: no turn where checking a source is a real choice`);
      if (turns.flatMap((n) => n.choices).filter((c) => q.nodes[c.to]).length < 2) mb.push(`${q.id}: fewer than two decisions that move the conversation on`);
      if (ends.filter((e) => Number(e.credit) === 1).length < 2) mb.push(`${q.id}: fewer than two supported endings`);
    }
    check(`Choose Your Route, Spot the Missing Piece and Resource Detective: ${routes.length}, ${miss.length} and ${det.length} drafts, each resting on its resources' own catalog lines`,
          routes.length >= 3 && miss.length >= 12 && det.length >= 12 && !mb.length, mb.slice(0, 8).join("\n         "));
  }
  /* BC-12.7 · SORT THE SUPPORT — cards are real resources, groups the catalog's own channel words, and the key is each
     card's own `modality`: every card in at least one of its groups, at least one in two or more, every group used,
     the key at most half the board, and no card from crisis or 24/7 content. */
  {
    const SORT_WORD = { in_person: "In person", virtual: "Online", phone: "By phone", email: "By email" };
    const KEY_OF = Object.fromEntries(Object.entries(SORT_WORD).map(([k, w]) => [w, k]));
    const sorts = Q.filter((q) => q.fmt === "sort"), sbad = [];
    for (const q of sorts) {
      if (q.adv !== "sort" || q.pick !== "pairs" || q.rule !== "many") sbad.push(`${q.id}: not a many-match sorting draft`);
      if (q.right.some((g) => !KEY_OF[g.text])) sbad.push(`${q.id}: a group that is not one of the catalog's channels`);
      const rid = Object.fromEntries(q.left.map((o) => [o.id, o.rid])), key = Object.fromEntries(q.right.map((g) => [g.id, KEY_OF[g.text]]));
      const want = q.left.flatMap((o) => q.right.filter((g) => (byId.get(o.rid).modality || []).includes(key[g.id])).map((g) => o.id + ">" + g.id)).sort();
      if (JSON.stringify(want) !== JSON.stringify(q.accept.map((a) => a[0] + ">" + a[1]).sort())) sbad.push(`${q.id}: the key is not each card's own catalog modality`);
      const per = q.left.map((o) => q.accept.filter((a) => a[0] === o.id).length);
      if (per.some((k) => !k)) sbad.push(`${q.id}: a card with no group`);
      if (!per.some((k) => k >= 2)) sbad.push(`${q.id}: no card sits in more than one group`);
      if (q.right.some((g) => !q.accept.some((a) => a[1] === g.id))) sbad.push(`${q.id}: an empty group`);
      if (q.accept.length * 2 > q.left.length * q.right.length) sbad.push(`${q.id}: the key is more than half the board`);
      if (q.rids.some((r) => byId.get(r).urgent === "yes" || byId.get(r).afterHours === "24_7")) sbad.push(`${q.id}: crisis or 24/7 content`);
      if (!(q.ev || []).every((e) => (e.f || []).join() === "modality")) sbad.push(`${q.id}: evidence other than modality`);
    }
    check(`Sort the Support: ${sorts.length} drafts, each card keyed to its own catalog modality, one in several groups, every group used, the key at most half the board`,
          sorts.length >= 12 && !sbad.length, sbad.slice(0, 8).join("\n         "));
  }
  check("Pin the Place covers a single place, several right places, a building-to-services question and an online-only answer",
        Q.some((q) => q.fmt === "place" && q.accept.length === 1 && q.options.find((o) => o.id === q.accept[0]).place) &&
        Q.some((q) => q.fmt === "place" && q.accept.length > 1) && Q.some((q) => q.fmt === "place-reverse") &&
        Q.some((q) => q.fmt === "place" && q.accept.some((a) => !q.options.find((o) => o.id === a).place)));
  check("Next Step Shuffle has a question with more than one valid order, and the unreviewed general flow is practice only",
        Q.some((q) => q.pick === "order" && q.steps.length >= 4) && Q.filter((q) => q.id === "order-peer-referral").every((q) => q.practice === true));
  const stale = Q.filter((q) => !q.src || L.cpSrcOf(q, byId, LOCS) !== q.src).map((q) => q.id);
  check("every question's evidence stamp matches the shipped catalog", !stale.length, stale.join(", "));
  const fresh = renderCompass(deriveCompass(path.join(ROOT, "repo")));
  check("netlify/lib/builtin-compass.mjs is what the derive script writes today",
        fresh === fs.readFileSync(path.join(ROOT, "netlify/lib/builtin-compass.mjs"), "utf8"), "run: node netlify/lib/derive-builtin-compass.mjs");
  const crisis = Q.filter((q) => q.rids.some((r) => byId.get(r).urgent === "yes" || byId.get(r).afterHours === "24_7"));
  check("no starter question rests on crisis or 24/7 content (that needs a safety review first)", !crisis.length, crisis.map((q) => q.id).join(", "));
}

/* ================================================================ 2 · the stated rule, by hand */
{
  const one = { pick: "one", options: [{ id: "a" }, { id: "b" }, { id: "c" }], accept: ["b"] };
  const all = { pick: "all", options: ["a", "b", "c", "d", "e", "f"].map((id) => ({ id })), accept: ["a", "b", "c"] };
  const parts = { pick: "parts", parts: [{ id: "r", options: [{ id: "a" }, { id: "b" }], accept: ["a"] }, { id: "s", options: [{ id: "a" }, { id: "b" }], accept: ["b"] }] };
  const G = (q, p, m) => { const g = L.cpGrade(q, p, m); return g ? `${g.earned}/${g.max}${g.full ? " full" : ""}` : "refused"; };
  check("one, right: full marks", G(one, ["b"], 10) === "10/10 full");
  check("one, wrong: nothing, never below zero", G(one, ["a"], 10) === "0/10");
  check("one, two picks: refused, not scored", G(one, ["a", "b"], 10) === "refused");
  check("one, an option the question does not have: refused", G(one, ["z"], 10) === "refused");
  check("all, every right one: full", G(all, ["a", "b", "c"], 30) === "30/30 full");
  check("all, two right: two thirds", G(all, ["a", "b"], 30) === "20/30");
  check("all, three right and one wrong: the wrong pick cancels a right one", G(all, ["a", "b", "c", "d"], 30) === "20/30");
  check("all, one right and two wrong: zero, not negative", G(all, ["a", "d", "e"], 30) === "0/30");
  check("all, every option: zero — selecting everything is never a strategy", G(all, ["a", "b", "c", "d", "e", "f"], 30) === "0/30");
  check("all, nothing picked: refused", G(all, [], 30) === "refused");
  check("parts, both rows right: full", G(parts, { r: "a", s: "b" }, 30) === "30/30 full");
  check("parts, one row right: half", G(parts, { r: "a", s: "a" }, 30) === "15/30");
  check("parts, a row left empty: refused", G(parts, { r: "a" }, 30) === "refused");
  const st = L.cpSettingsOf({});
  check("coins: one for finishing, two more for full marks", L.cpCoins({ full: true }, st) === 3 && L.cpCoins({ full: false }, st) === 1);
  check("settings are bounded: a negative reward reads as zero, a nonsense draft mode as off",
        L.cpSettingsOf({ points: { easy: -5 }, drafts: "always" }).points.easy === 0 && L.cpSettingsOf({ drafts: "always" }).drafts === "off");
  const T = (h) => new Date(Date.UTC(2026, 9, 5, 12) + h * 3600e3).toISOString();
  const A = (qid, obj, ok, h, extra = {}) => ({ qid, rids: ["r1"], obj, ok, at: T(h), assisted: false, open: false, retry: false, ...extra });
  const S = (atts) => L.cpStageOf(atts, "r1", false, st);
  check("one right purpose answer is Recognized", S([A("q1", "purpose", true, 0)]) === "recognized");
  check("a right fit answer is Applied", S([A("q1", "purpose", true, 0), A("q2", "fit", true, 1)]) === "applied");
  check("purpose again 23 hours later is NOT retained (crossing midnight is not enough)",
        L.cpObjectiveState([A("q1", "purpose", true, 0), A("q3", "purpose", true, 23)], "r1", "purpose", st).retained === false);
  check("purpose again 24 hours later with a different question IS retained",
        L.cpObjectiveState([A("q1", "purpose", true, 0), A("q3", "purpose", true, 24)], "r1", "purpose", st).retained === true);
  check("the SAME question again a day later is not retention (it must be varied)",
        L.cpObjectiveState([A("q1", "purpose", true, 0), A("q1", "purpose", true, 30)], "r1", "purpose", st).retained === false);
  check("a Second Look is never evidence", L.cpObjectiveState([A("q1", "purpose", true, 0, { retry: true })], "r1", "purpose", st).ok === false);
  check("retained purpose alone does not make the resource Retained — application must be retained too",
        S([A("q1", "purpose", true, 0), A("q3", "purpose", true, 25), A("q2", "fit", true, 1)]) === "applied");
  check("retained purpose and retained fit: Retained",
        S([A("q1", "purpose", true, 0), A("q3", "purpose", true, 25), A("q2", "fit", true, 1), A("q4", "fit", true, 30)]) === "retained");
  check("the same scenario in a new presentation a day later is NOT retention",
        L.cpObjectiveState([A("q1", "place", true, 0, { scn: "s1" }), A("q9", "place", true, 30, { scn: "s1" })], "r1", "place", st).retained === false);
  const pairsQ = { pick: "pairs", rule: "many", left: [{ id: "n1" }, { id: "n2" }, { id: "n3" }], right: [{ id: "a" }, { id: "b" }, { id: "c" }],
                   accept: [["n1", "a"], ["n1", "b"], ["n2", "c"], ["n3", "a"]] };
  check("pairs, every right link: full", G(pairsQ, [["n1", "a"], ["n1", "b"], ["n2", "c"], ["n3", "a"]], 30) === "30/30 full");
  check("pairs, three right links: three quarters", G(pairsQ, [["n1", "a"], ["n2", "c"], ["n3", "a"]], 30) === "23/30");
  check("pairs, a wrong extra link cancels a right one", G(pairsQ, [["n1", "a"], ["n1", "b"], ["n2", "c"], ["n3", "a"], ["n2", "a"]], 30) === "23/30");
  check("pairs, linking every card to every card earns nothing",
        G(pairsQ, ["n1", "n2", "n3"].flatMap((l) => ["a", "b", "c"].map((r) => [l, r])), 30) === "0/30");
  check("pairs, a repeated link is refused", G(pairsQ, [["n1", "a"], ["n1", "a"]], 30) === "refused");
  check("pairs, One match each refuses a card used twice", G({ ...pairsQ, rule: "one" }, [["n1", "a"], ["n2", "a"]], 30) === "refused");
  check("sort, a card placed in both of its groups: both links earn their share", G(pairsQ, [["n1", "a"], ["n1", "b"]], 40) === "20/40");
  check("sort, a card placed in a group it does not belong to: the wrong link cancels a right one", G(pairsQ, [["n1", "a"], ["n1", "c"]], 40) === "0/40");
  const comboQ = { pick: "combo", who: [{ id: "a" }, { id: "b" }, { id: "c" }], steps: [{ id: "s1" }, { id: "s2" }, { id: "s3" }, { id: "s4" }],
                   fit: ["a", "b"], accept: [["a", "s1"], ["a", "s2"], ["b", "s3"]] };
  check("referral, a fitting resource and its own first step: full", G(comboQ, { who: "a", step: "s1" }, 30) === "30/30 full");
  check("referral, a second valid combination: full too", G(comboQ, { who: "b", step: "s3" }, 30) === "30/30 full" && G(comboQ, { who: "a", step: "s2" }, 30) === "30/30 full");
  check("referral, a fitting resource with another resource's step: half", G(comboQ, { who: "a", step: "s3" }, 30) === "15/30");
  check("referral, a resource that does not fit: nothing, whatever the step", G(comboQ, { who: "c", step: "s1" }, 30) === "0/30" && G(comboQ, { who: "c", step: "s4" }, 30) === "0/30");
  check("referral, a step or a resource the question does not have: refused", G(comboQ, { who: "a", step: "s9" }, 30) === "refused" && G(comboQ, { who: "z", step: "s1" }, 30) === "refused" && G(comboQ, ["a", "s1"], 30) === "refused");
  const orderQ = { pick: "order", steps: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], before: [["a", "c"], ["b", "c"], ["c", "d"]], example: ["a", "b", "c", "d"] };
  check("order, one valid order: full", G(orderQ, ["a", "b", "c", "d"], 30) === "30/30 full");
  check("order, the other valid order (independent steps swapped): full too", G(orderQ, ["b", "a", "c", "d"], 30) === "30/30 full");
  check("order, one card out of place loses only the rule it breaks", G(orderQ, ["a", "c", "b", "d"], 30) === "20/30");
  check("order, a missing or doubled step is refused", G(orderQ, ["a", "b", "c"], 30) === "refused" && G(orderQ, ["a", "a", "c", "d"], 30) === "refused");
  check("order, rules that loop are caught at authoring", L.cpOrderSatisfiable({ ...orderQ, before: [["a", "b"], ["b", "a"]], example: ["a", "b", "c", "d"] }) === false);
  /* BC-12.9 — Choose Your Route, marked on the route walked and the ending reached */
  const routeQ = { pick: "route", start: "n1", nodes: { n1: { choices: [{ id: "a", to: "n2" }, { id: "b", to: "e2" }] },
                   n2: { hint: "X — Helps with: y", choices: [{ id: "a", to: "e1" }, { id: "b", to: "e3" }, { id: "c", to: "n1" }] } },
                   ends: { e1: { credit: 1 }, e2: { credit: 0.5 }, e3: { credit: 0 } } };
  check("route, a supported ending: full", G(routeQ, ["a", "a"], 30) === "30/30 full");
  check("route, an ending that helps but takes the choice away: half", G(routeQ, ["b"], 30) === "15/30");
  check("route, an ending that leaves them where they started: nothing, never below zero", G(routeQ, ["a", "b"], 30) === "0/30");
  check("route, stopping before an ending is refused, not scored", G(routeQ, ["a"], 30) === "refused" && G(routeQ, [], 30) === "refused");
  check("route, a choice the turn does not offer is refused", G(routeQ, ["a", "z"], 30) === "refused" && G(routeQ, ["b", "a"], 30) === "refused");
  check("route, more than eight turns is refused", G(routeQ, ["a", "c", "a", "c", "a", "c", "a", "c", "a"], 30) === "refused");
  check("route authoring names a loop and a conversation with fewer than two supported endings",
        L.cpRouteProblems(routeQ).some((x) => /loops/.test(x)) && L.cpRouteProblems(routeQ).some((x) => /two supported/.test(x)));
  /* BC-12.13 — a hint is one relationship, one rule or one source section, from what is built so far */
  check("a hint on a board reveals one link not yet made", JSON.stringify(L.cpHintOf(pairsQ, [["n1", "a"]], "")) === JSON.stringify({ kind: "link", link: ["n1", "b"] }));
  check("a hint on an order names a rule being broken", JSON.stringify(L.cpHintOf(orderQ, ["c", "a", "b", "d"], "")) === JSON.stringify({ kind: "before", pair: ["a", "c"] }));
  check("a hint on a route quotes the source section for the turn the member is on, and a turn with none has none",
        (L.cpHintOf(routeQ, [], "n2") || {}).text === "X — Helps with: y" && L.cpHintOf(routeQ, [], "n1") === null && L.cpHasHint(routeQ));
  check("a plain choice and a referral have no hint (Learn First is their help; a referral's relationships are its answer)",
        L.cpHintOf(one, ["a"], "") === null && L.cpHintOf(comboQ, {}, "") === null && !L.cpHasHint(one) && !L.cpHasHint(comboQ));
  /* BC-07 — the featured mode, the modes and the activity types */
  check("This Week: none until chosen; one mode when one is chosen; Take Turns moves a mode each week, in order, and comes round again",
        L.cpFeaturedOf(L.cpSettingsOf({}), "2026-10-05") === "" && L.cpFeaturedOf({ featured: "quest" }, "2026-10-05") === "quest" &&
        L.cpFeaturedOf({ featured: "rotate" }, "2026-10-12") === L.CP_MODES[(L.CP_MODES.indexOf(L.cpFeaturedOf({ featured: "rotate" }, "2026-10-05")) + 1) % L.CP_MODES.length] &&
        L.cpFeaturedOf({ featured: "rotate" }, "2026-10-05") === L.cpFeaturedOf({ featured: "rotate" }, "2026-11-30"));
  check("a featured mode that does not exist reads as none; the shared goal is bounded",
        L.cpSettingsOf({ featured: "speedrun" }).featured === "none" && L.cpSettingsOf({ goal: 3 }).goal === 10 && L.cpSettingsOf({ goal: "x" }).goal === 100);
  check("every mode's formats and every activity type's formats are formats the bank has",
        Object.values(L.CP_MODE_FMTS).flat(2).concat(Object.values(L.CP_TYPES).flat()).every((f) => bankFile.questions.some((q) => q.fmt === f)));
  check("every format belongs to exactly one activity type", [...new Set(bankFile.questions.map((q) => q.fmt))].every((f) => Object.values(L.CP_TYPES).filter((l) => l.includes(f)).length === 1));
  check("a member's switched-off types: known ids only, once each", JSON.stringify(L.cpOffOf("map, zz,map,route,")) === JSON.stringify(["map", "route"]));
  /* BC-07 — the Compass badges' evidence, by hand */
  {
    const dayOf = (iso) => iso.slice(0, 10), weekOf = (iso) => { const d = new Date(iso); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
    const T2 = (dd, h = 12) => new Date(Date.UTC(2026, 9, dd, h)).toISOString();
    const X = (qid, rids, obj, ok, dd, extra = {}) => ({ qid, scn: "", rids, obj, ok, retry: false, rnd: "", at: T2(dd), ...extra });
    const atts = [X("q1", ["a"], "purpose", true, 5, { rnd: "r1" }), X("q2", ["b"], "fit", true, 5, { rnd: "r1" }), X("q3", ["c"], "access", true, 5, { rnd: "r1" }),
                  X("q4", ["a"], "access", false, 6), X("q5", ["d"], "access", true, 13), X("q6", ["a"], "fit", true, 13, { retry: true }),
                  X("q7", ["a"], "purpose", true, 14), X("q8", ["a"], "fit", true, 14), X("q9", ["a"], "fit", true, 16)];
    const D = L.cpBadgeDates(atts, st, dayOf, weekOf, ["2026-10-12"]);
    check("First Bearing: the first round of three answers, dated by its last", JSON.stringify(D["cp-bearing"]) === JSON.stringify(["2026-10-05"]));
    check("Resource Explorer: distinct resources answered, a Second Look never counts", JSON.stringify(D["cp-resources"]) === JSON.stringify(["2026-10-05", "2026-10-05", "2026-10-05", "2026-10-13"]));
    check("Connection Maker: distinct fit situations; Next Step Navigator: distinct resources whose first step was right",
          D["cp-connections"].length === 3 && JSON.stringify(D["cp-navigator"]) === JSON.stringify(["2026-10-05", "2026-10-13"]), JSON.stringify([D["cp-connections"], D["cp-navigator"]]));
    check("Return to the Trail: distinct weeks, no need for them to be in a row", JSON.stringify(D["cp-trail"]) === JSON.stringify(["2026-10-05", "2026-10-12"]));
    check("Lasting Bearings: a resource counts the day its purpose and an application are each remembered a day or more apart",
          JSON.stringify(D["cp-lasting"]) === JSON.stringify(["2026-10-16"]), JSON.stringify(D["cp-lasting"]));
    check("Team Pathfinder: a week this member practised when everyone together reached the goal", JSON.stringify(D["cp-pathfinder"]) === JSON.stringify(["2026-10-12"]));
  }
  /* AM8-2 — Mix It Up's order */
  check("Mix It Up goes round the types in turn, starting after the one played last, and never twice in a row while another exists",
        JSON.stringify(L.cpMixOrder(["quick", "map", "match"], "map", 5)) === JSON.stringify(["match", "quick", "map", "match", "quick"]) &&
        JSON.stringify(L.cpMixOrder(["quick", "map"], "", 3)) === JSON.stringify(["quick", "map", "quick"]) && L.cpMixOrder([], "x", 3).length === 0);
  check("a round is short where its pool ran out — a chosen kind, or the usual round once the window has taken the rest — never Adventure, Relay or Review",
        L.cpShortOf("t:route", 2, 5) && L.cpShortOf("mix", 4, 5) && L.cpShortOf("sleuth", 1, 5) && !L.cpShortOf("t:route", 5, 5) && L.cpShortOf("", 2, 5) && L.cpShortOf("new", 2, 5) &&
        !L.cpShortOf("adventure", 4, 5) && !L.cpShortOf("relay", 3, 5) && !L.cpShortOf("review", 1, 5) && !L.cpShortOf("together", 2, 5));
  /* AM8-3 — the audit's rewrites (tools/audit_compass_bank.py): a revised question is a new version, a draft, and every
     wrong answer it shows names the resource it comes from */
  {
    const rev = bankFile.questions.filter((q) => q.revised);
    check(`the audit's ${rev.length} revised questions are each a new version and a draft — none approved by the rewrite`,
          rev.length > 0 && rev.every((q) => (Number(q.v) || 1) >= 2 && q.status === "draft"), JSON.stringify(rev.filter((q) => !((Number(q.v) || 1) >= 2 && q.status === "draft")).map((q) => q.id).slice(0, 5)));
    const bad = rev.filter((q) => q.fmt === "name-purpose" && (q.ev.length !== q.options.length || q.ev.slice(1).some((e) => !e.rid || !(e.f || []).includes("what"))));
    check("…and each wrong answer of a revised purpose question is another resource's own `what`, named in its evidence", !bad.length, bad.map((q) => q.id).slice(0, 5).join(" "));
    const near = rev.filter((q) => { const acc = new Set(q.accept); return new Set(q.options.map((o) => o.text.trim().toLowerCase())).size !== q.options.length || q.accept.length !== 1 || !acc.size; });
    check("…with one right answer and no option twice", !near.length, near.map((q) => q.id).slice(0, 5).join(" "));
  }
  /* AM8-4 — the window, read from attempts alone */
  {
    const NOW = Date.UTC(2026, 9, 5, 18), H = 3600000, A2 = (qid, rids, rnd, hoursAgo, scn) => ({ qid, scn: scn || qid, rids, rnd, retry: false, at: new Date(NOW - hoursAgo * H).toISOString() });
    const atts = [A2("q1", ["r1"], "R1", 40), A2("q2", ["r2"], "R2", 30), A2("q3", ["r3"], "R3", 20), A2("q4", ["r4"], "R4", 2), A2("q5", ["r5"], "R5", 1, "s-shared")];
    const w = L.cpWindowOf(atts, NOW, { rounds: 3, days: 1 }, () => null);
    check("the window holds the last three rounds and the last day: a round from yesterday beyond them is out", JSON.stringify(w.qids) === JSON.stringify(["q3", "q4", "q5"]) && !w.rids.includes("r1") && !w.rids.includes("r2"), JSON.stringify(w));
    check("…a scenario shared by another wording is held with it", w.scns.includes("s-shared"));
    check("…and a due review waits only for the round after its own: the last round's resources", JSON.stringify(w.lastRids) === JSON.stringify(["r5"]));
    const w0 = L.cpWindowOf(atts, NOW, { rounds: 0, days: 0 }, () => null);
    check("a window of nothing holds nothing", !w0.qids.length && !w0.lastRids.length, JSON.stringify(w0));
    const ch = bankFile.questions.filter((q) => q.fmt === "channel");
    const dk = new Map(); for (const q of ch) { const k = L.cpDistractorKey(q); dk.set(k, (dk.get(k) || 0) + 1); }
    check("questions that share a set of wrong answers are recognised as sharing it (channel questions, by text)", [...dk.values()].some((v) => v > 1));
    const sl = L.cpRoundSlots(48, "member", 0), counts = [0, 0, 0, 0]; sl.forEach((i) => counts[i]++);
    const blocks = Array.from({ length: 12 }, (_, b) => new Set(sl.slice(4 * b, 4 * b + 4)).size);
    const orders = new Set(Array.from({ length: 12 }, (_, b) => sl.slice(4 * b, 4 * b + 4).join("")));
    check("the right answer's place: each block of four questions takes every place once, in orders that vary", blocks.every((n) => n === 4) && orders.size >= 4 && counts.every((c) => c === 12),
          `${counts.join("/")} · ${orders.size} orders`);
    check("…and continues across rounds: a round starting at the member's 6th question carries on the same sequence", JSON.stringify(L.cpRoundSlots(5, "member", 6)) === JSON.stringify(sl.slice(6, 11)));
    const opts = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    check("one right answer goes where its slot says; several are only reordered", [0, 1, 2, 3].every((k) => L.cpPlaceOptions(opts, ["c"], k, "x").findIndex((o) => o.id === "c") === k) &&
          L.cpPlaceOptions(opts, ["a", "b"], 2, "x").map((o) => o.id).sort().join("") === "abcd");
  }
  check("every activity type is a mode of its own, and Mix It Up is one", L.CP_TYPE_MODES.length === Object.keys(L.CP_TYPES).length && L.cpIsMode("t:route") && L.cpIsMode("mix") && !L.cpIsMode("t:nope"));
  check("open-resource retention is labelled as such, not as unaided recall",
        L.cpObjectiveState([A("q1", "fit", true, 0, { open: true }), A("q4", "fit", true, 30)], "r1", "fit", st).unaided === false);
}

/* ================================================================ 3 · the Mock's twins agree */
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
function grab(name) {
  const a = appSrc.indexOf(`    function ${name}(`);
  if (a === -1) return null;
  const b = appSrc.indexOf("\n    }\n", a);
  return b === -1 ? null : appSrc.slice(a, b + 6);
}
const TWINS = ["cpFnvM", "cpEvHashM", "cpSrcOfM", "cpQuestionStateM", "cpReviewOfM", "cpGradeM", "cpGradePairsM", "cpGradeComboM", "cpGradeOrderM", "cpGradeRouteM",
               "cpHintOfM", "cpHasHintM", "cpCoinsM", "cpSettingsOfM", "cpObjectiveStateM", "cpStageOfM", "cpTypeOfM", "cpOffOfM", "cpFeaturedOfM", "cpBadgeDatesM",
               "cpIsModeM", "cpMixOrderM", "cpShortOfM",
               "cpDistractorKeyM", "cpWindowOfM", "cpSeededM", "cpRoundSlotsM", "cpPlaceOptionsM", "cpPinDistanceM", "cpGradePinM"];
const twinSrc = TWINS.map(grab);
check("the Mock's Compass twins were found in app.js", twinSrc.every(Boolean), TWINS.filter((n, i) => !twinSrc[i]).join(" "));
function loadTwins(text) {
  return new Function("CP_DEFAULTS_M", "CP_APPLY_M", "CP_MODES_M", "CP_TYPES_M", "CP_MODE_FMTS_M", text + "\nreturn {" + TWINS.join(",") + "};")(L.CP_DEFAULTS, L.CP_APPLY, L.CP_MODES, L.CP_TYPES, L.CP_MODE_FMTS);
}
function compareTwins(M) {
  let diffs = 0, first = "", seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const same = (label, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) { diffs++; if (!first) first = `${label}\n         server ${JSON.stringify(a)}\n         mock   ${JSON.stringify(b)}`; } };
  for (const q of bankFile.questions) {
    same(`src ${q.id}`, L.cpSrcOf(q, byId, LOCS), M.cpSrcOfM(q, Object.fromEntries(byId), LOCS));
    same(`state ${q.id}`, L.cpQuestionState(q, byId, LOCS), M.cpQuestionStateM(q, Object.fromEntries(byId), LOCS));
    same(`state, no locations ${q.id}`, L.cpQuestionState(q, byId, {}), M.cpQuestionStateM(q, Object.fromEntries(byId), {}));
    same(`has a hint ${q.id}`, L.cpHasHint(q), M.cpHasHintM(q));
    for (let i = 0; i < 12; i++) {
      let picks;
      if (q.pick === "parts") { picks = {}; q.parts.forEach((p) => { if (rnd() < 0.95) picks[p.id] = pick(p.options.map((o) => o.id).concat(["z"])); }); }
      else if (q.pick === "pairs") picks = q.left.flatMap((l) => q.right.map((r) => [l.id, r.id])).filter(() => rnd() < 0.3).concat(rnd() < 0.05 ? [["z", "q"]] : []);
      else if (q.pick === "order") { picks = q.steps.map((x) => x.id).sort(() => rnd() - 0.5); if (rnd() < 0.1) picks.pop(); }
      else if (q.pick === "combo") picks = { who: pick(q.who.map((o) => o.id).concat(rnd() < 0.05 ? ["z"] : [])), step: pick(q.steps.map((o) => o.id)) };
      else if (q.pick === "route") {
        picks = [];
        for (let at = q.start, k = 0; k < 6 && q.nodes[at]; k++) { const c = pick(q.nodes[at].choices); picks.push(c.id); at = c.to; }
        if (rnd() < 0.15) picks.pop();
        if (rnd() < 0.05) picks.push("z");
      }
      /* AM12-4 — a pin: on the building, near it, far off, at the edge of the reach, or not a pin at all */
      else if (q.pick === "pin") {
        const c = q.pin.fp.reduce((a, v) => [a[0] + v[0] / q.pin.fp.length, a[1] + v[1] / q.pin.fp.length], [0, 0]);
        const r = pick([0, 5, 20, 60, 140, 260, 420, 5000]), t = rnd() * Math.PI * 2;
        picks = rnd() < 0.08 ? pick([null, [], {}, { x: null, y: 2 }, { x: "1", y: 2 }, { x: NaN, y: 1 }]) : { x: c[0] + r * Math.cos(t), y: c[1] + r * Math.sin(t) };
      }
      else picks = q.options.map((o) => o.id).filter(() => rnd() < (q.pick === "one" ? 0.3 : 0.5)).concat(rnd() < 0.05 ? ["z"] : []);
      const max = pick([0, 10, 20, 30, 7]);
      same(`grade ${q.id} ${JSON.stringify(picks)}`, L.cpGrade(q, picks, max), M.cpGradeM(q, picks, max));
      const at = q.nodes ? pick(Object.keys(q.nodes).concat(["e1", ""])) : "";
      same(`hint ${q.id} ${JSON.stringify(picks)} ${at}`, L.cpHintOf(q, picks, at), M.cpHintOfM(q, picks, at));
    }
  }
  /* AM6-5: the round's mix — a valid one, one that does not add up (read as the default), and one that is not a mix */
  const raws = [{}, { points: { easy: 40, medium: "x" }, coins: { answer: 8, full: 2 } }, { dayCap: -1, roundSize: 99, intervals: [3, 1, 7], drafts: "scored" }, { intervals: "no", retainHours: 0 },
    { roundSize: 8, mix: { familiar: 3, fresh: 3, review: 2 } }, { roundSize: 8, mix: { familiar: 3, fresh: 3, review: 3 } }, { mix: "no" }, { roundSize: 3 }];
  for (const r of raws.concat([{ featured: "rotate", goal: 250 }, { featured: "quest" }, { featured: "speedrun", goal: -4 }, { featured: "none", goal: "x" }]))
    same(`settings ${JSON.stringify(r)}`, L.cpSettingsOf(r), M.cpSettingsOfM(r));
  /* BC-07, BC-12.14 — the type of every format, a member's switched-off list, and This Week across a year of weeks */
  for (const q of bankFile.questions) same(`type ${q.fmt}`, L.cpTypeOf(q.fmt), M.cpTypeOfM(q.fmt));
  for (const raw of ["", "map", "map,route,zz", " quick , quick", null, "detective,missing,order,referral,route,map,match,sort,quick"]) same(`off ${raw}`, L.cpOffOf(raw), M.cpOffOfM(raw));
  /* AM8-1, AM8-2 — a mode is a mode in both halves, and Mix It Up's order is the same */
  for (const m of ["mix", "t:route", "t:quick", "t:nope", "relay", "", "review", null]) same(`is a mode ${m}`, L.cpIsMode(m), M.cpIsModeM(m));
  for (const [types, last, n] of [[["quick", "map", "match"], "map", 7], [["quick"], "quick", 3], [[], "", 2], [["a", "b"], "zz", 4], [["a", "b", "c", "d"], "d", 9]])
    same(`mix order ${JSON.stringify([types, last, n])}`, L.cpMixOrder(types, last, n), M.cpMixOrderM(types, last, n));
  for (const [f, got, n] of [["t:route", 2, 5], ["mix", 4, 5], ["mix", 5, 5], ["adventure", 4, 5], ["relay", 3, 5], ["sleuth", 2, 5], ["review", 1, 5], ["", 3, 5], ["new", 2, 5], ["together", 2, 5], ["quest", 0, 5]])
    same(`short ${f} ${got}/${n}`, L.cpShortOf(f, got, n), M.cpShortOfM(f, got, n));
  /* AM8-4 — the window, the distractor key and the answer's place agree in both halves */
  const twinBank = new Map(bankFile.questions.map((q) => [q.id, q])), twinIds = [...twinBank.keys()], byIdT = (id) => twinBank.get(id);
  for (const q of bankFile.questions) same(`distractor key ${q.id}`, L.cpDistractorKey(q), M.cpDistractorKeyM(q));
  const nowT = Date.UTC(2026, 9, 5, 18);
  for (let k = 0; k < 40; k++) {
    const atts = Array.from({ length: 1 + Math.floor(rnd() * 25) }, (_, i) => {
      const q = twinBank.get(pick(twinIds));
      return { qid: q.id, scn: q.scn, rids: q.rids, rnd: rnd() < 0.15 ? "" : "r" + Math.floor(i / 5), retry: rnd() < 0.1, at: new Date(nowT - rnd() * 72 * 3600000).toISOString() };
    }).sort((a, b) => (a.at < b.at ? -1 : 1));
    const lb = { rounds: Math.floor(rnd() * 5), days: Math.floor(rnd() * 3) };
    same(`window ${k}`, L.cpWindowOf(atts, nowT, lb, byIdT), M.cpWindowOfM(atts, nowT, lb, byIdT));
  }
  for (let k = 0; k < 30; k++) {
    const q = twinBank.get(pick(twinIds)), salt = "s" + k, start = Math.floor(rnd() * 30);
    same(`slots ${k}`, L.cpRoundSlots(7, salt, start), M.cpRoundSlotsM(7, salt, start));
    if (q.options) same(`placed ${q.id}`, L.cpPlaceOptions(q.options, q.accept, k, salt), M.cpPlaceOptionsM(q.options, q.accept, k, salt));
  }
  for (let w = 0; w < 60; w++) {
    const day = new Date(Date.UTC(2026, 0, 5) + w * 7 * 86400000).toISOString().slice(0, 10);
    for (const f of ["rotate", "none", "relay", "zz"]) same(`featured ${f} ${day}`, L.cpFeaturedOf({ featured: f }, day), M.cpFeaturedOfM({ featured: f }, day));
  }
  const st = L.cpSettingsOf({});
  for (let k = 0; k < 300; k++) {
    const atts = Array.from({ length: Math.floor(rnd() * 7) }, (_, i) => ({ qid: pick(["q1", "q2", "q3"]), scn: pick(["", "s1", "s2"]), rids: [pick(["r1", "r2"])], obj: pick(["purpose", "fit", "access"]),
      ok: rnd() < 0.6, assisted: rnd() < 0.2, open: rnd() < 0.1, retry: rnd() < 0.1, at: new Date(Date.UTC(2026, 9, 1) + i * 9 * 3600e3 * (1 + rnd())).toISOString() }));
    same("objective", L.cpObjectiveState(atts, "r1", "purpose", st), M.cpObjectiveStateM(atts, "r1", "purpose", st));
    const disc = rnd() < 0.5;
    same("stage2", L.cpStageOf(atts, "r1", disc, st), M.cpStageOfM(atts, "r1", disc, st));
    /* BC-07 — the badges' evidence over the same random answers */
    const withRnd = atts.map((a, i) => ({ ...a, rnd: pick(["", "r1", "r2"]), rids: rnd() < 0.3 ? ["r1", "r2"] : a.rids, qid: a.qid + (i % 3) }));
    const dOf = (iso) => iso.slice(0, 10), wOf = (iso) => iso.slice(0, 8) + "01";
    same("badges", L.cpBadgeDates(withRnd, st, dOf, wOf, ["2026-10-01"]), M.cpBadgeDatesM(withRnd, st, dOf, wOf, ["2026-10-01"]));
  }
  for (const g of [{ full: true }, { full: false }, null]) same("coins", L.cpCoins(g, st), M.cpCoinsM(g, st));
  same("review", L.cpReviewOf({ id: "x", src: "s" }, { x: { status: "approved", src: "s" } }), M.cpReviewOfM({ id: "x", src: "s" }, { x: { status: "approved", src: "s" } }));
  same("review lapsed", L.cpReviewOf({ id: "x", src: "t" }, { x: { status: "approved", src: "s" } }), M.cpReviewOfM({ id: "x", src: "t" }, { x: { status: "approved", src: "s" } }));
  /* BC-14, his answer of 5 October 2026, §2: an approval is given to a version; one given before versions stands for v1 */
  for (const [q, rv] of [[{ id: "x", src: "s", v: 2 }, { x: { status: "approved", src: "s", v: 1 } }], [{ id: "x", src: "s", v: 1 }, { x: { status: "approved", src: "s" } }],
                         [{ id: "x", src: "s" }, { x: { status: "approved", src: "s", v: 1 } }], [{ id: "x", src: "s", v: 3 }, { x: { status: "approved", src: "s", v: 3 } }]]) {
    same(`review v${q.v || "-"} / approved v${rv.x.v || "-"}`, L.cpReviewOf(q, rv), M.cpReviewOfM(q, rv));
  }
  return { diffs, first };
}
{
  const m = /var CP_DEFAULTS_M = (\{.*\});/.exec(appSrc);
  check("the Mock's CP_DEFAULTS_M is the server's CP_DEFAULTS, value for value", !!m && JSON.stringify(JSON.parse(m[1])) === JSON.stringify(L.CP_DEFAULTS), m ? m[1] : "CP_DEFAULTS_M not found");
  const R = await import(path.join(ROOT, "netlify/lib/rewards.mjs"));
  const fm = /var FEATURES_M = \{([\s\S]*?)\};/.exec(appSrc);
  const mockKeys = fm ? [...fm[1].matchAll(/(\w+):\s*\[/g)].map((x) => x[1]) : [];
  check("the Mock's feature switches are the server's, Compass included", JSON.stringify(mockKeys) === JSON.stringify(R.FEATURE_KEYS), JSON.stringify([mockKeys, R.FEATURE_KEYS]));
  /* BC-07, BC-12.14 — the modes, their formats and the activity types, value for value */
  for (const [name, val] of [["CP_MODES_M", L.CP_MODES], ["CP_MODE_FMTS_M", L.CP_MODE_FMTS], ["CP_TYPES_M", L.CP_TYPES], ["CP_BADGES_M", L.CP_BADGES]]) {
    const mm = new RegExp("var " + name + " = (.*);").exec(appSrc);
    check(`the Mock's ${name} is the server's, value for value`, !!mm && JSON.stringify(JSON.parse(mm[1])) === JSON.stringify(val), mm ? mm[1].slice(0, 120) : name + " not found");
  }
  /* the counters an Earned custom badge may name, Compass's included, in both halves */
  const bc = /var BADGE_COUNTERS_M = (\[[^\]]*\]);/.exec(appSrc);
  check("the Mock's badge counters are the server's, Badger Compass's seven included", !!bc && JSON.stringify(JSON.parse(bc[1])) === JSON.stringify(R.BADGE_COUNTERS) &&
        L.CP_BADGES.every((b) => R.BADGE_COUNTERS.includes(b.id) && R.BADGES.some((x) => x.id === b.id)), bc ? bc[1].slice(0, 120) : "BADGE_COUNTERS_M not found");
  const dm = /var DARK_BY_DEFAULT_M = (\[[^\]]*\]);/.exec(appSrc);
  check("the Mock keeps the same features dark by default", !!dm && JSON.stringify(JSON.parse(dm[1])) === JSON.stringify(R.DARK_BY_DEFAULT));
}
if (twinSrc.every(Boolean)) {
  const cmp = compareTwins(loadTwins(twinSrc.join("\n")));
  check("the server and the Mock agree on every bank question, setting and progress case", cmp.diffs === 0, cmp.first);
  for (const [label, from, to] of [["choice", "Math.max(0, rightA - wrong)", "Math.max(0, rightA)"],
                                   ["pairs", "Math.max(0, right - wrong) / Math.max(1, acc.length)", "Math.max(0, right) / Math.max(1, acc.length)"],
                                   ["order", "var met = deps.length - broken.length;", "var met = deps.length;"],
                                   ["route", "var credit = Math.max(0, Math.min(1, Number(ends[at].credit) || 0));", "var credit = 1;"],
                                   ["hint", "var link = (q.accept || []).filter(function (a) { return !made[a[0] + \">\" + a[1]]; })[0];", "var link = (q.accept || [])[0];"]]) {
    const br = twinSrc.join("\n").replace(from, to);
    const c = compareTwins(loadTwins(br));
    check(`a deliberately broken Mock ${label} grader is caught`, br !== twinSrc.join("\n") && c.diffs > 0, "the break did not apply or was not seen");
  }
  const broken = twinSrc.join("\n").replace("Math.max(0, rightA - wrong)", "Math.max(0, rightA)");
  const cmpB = compareTwins(loadTwins(broken));
  check("a deliberately broken Mock copy is caught", broken !== twinSrc.join("\n") && cmpB.diffs > 0, "the break did not apply or was not seen — the comparison is not comparing");
}

/* ================================================================ 4 · the rig */
if (!NO_HTTP) {
  let jar = "";
  const api = async (action, payload = {}) => {
    const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action, ...payload }) });
    const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || "");
    if (m) jar = `bsi_sess=${m[1]}`;
    return r.json();
  };
  /* CF-5, 21 November 2026 — every account here arrives on a starting password, so
     must_change stands and the router gate holds every non-remedy action until the
     person chooses their own. This helper completes the remedy on a first sign-in
     (changePassword is on the gate's allowlist) and remembers the chosen password —
     in this Map only, never in a fixture — so a later sign-in uses the word that now
     works; a sign-in the remembered word fails falls back to the starting one, for
     an account a later section has re-seeded. */
  const chosenPw = new Map();
  const signIn = async (u, p) => { jar = ""; let pw = chosenPw.get(u) || p; let o = await api("login", { username: u, password: pw }); if ((!o || !o.ok) && pw !== p) { pw = p; o = await api("login", { username: u, password: p }); } if (o && o.ok && (await api("noticeState")).outstanding) await api("acceptNotice"); if (o && o.ok && o.user && o.user.mustChange) { await api("changePassword", { current: pw, next: p + "-chosen-1" }); chosenPw.set(u, p + "-chosen-1"); } return o; };
  const SUPER = "cp-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-compass-1";
  await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Compass Super", tier: "super", replace: true });
  check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
  const PEOPLE = [["cp-ana@wisc.edu", "Ana Fictional"], ["cp-bo@wisc.edu", "Bo Fictional"], ["cp-cy@wisc.edu", "Cy Fictional"],
                  ["cp-di@wisc.edu", "Di Fictional"], ["cp-ev@wisc.edu", "Ev Fictional"]];
  const csv = "Email,Name,Permission,Starting password\n" + PEOPLE.map(([e, n]) => `${e},${n},member,${PW}`).join("\n") + "\n";
  check("five fictional members arrive by roster upload", (await api("adminImportPeople", { csv, apply: true })).ok === true);
  const [ANA, BO, CY, DI, EV] = PEOPLE.map((p) => p[0]);

  /* dark by default */
  await signIn(ANA, PW);
  check("Compass is switched off until somebody switches it on", (await api("compassBoard")).off === true);
  check("…and an answer is refused while it is off", (await api("compassSubmit", { aid: "a-dark-001", qid: "np-writing-center", picks: ["a"] })).error === "Unable to Play. Badger Compass is switched off.");
  await signIn(SUPER, SPW);
  await api("adminSetRewardFeatures", { preset: "everything" });
  await signIn(ANA, PW);
  check("pressing the Everything preset does not launch Compass", (await api("compassBoard")).off === true);
  await signIn(SUPER, SPW);
  const sw = await api("adminSetRewardFeatures", { on: { resourceQuiz: true, resourceBoard: true } });
  check("a super admin switches Compass and its board on", sw.ok && sw.settings.features.eff.resourceQuiz === true && sw.settings.features.customized === false, JSON.stringify(sw.settings && sw.settings.features));
  await signIn(ANA, PW);
  check("a member cannot change Compass's settings", (await api("adminCompassSave", { settings: { drafts: "scored" } })).ok !== true);
  let b = await api("compassBoard");
  check("with every question still a draft and drafts off, the game has nothing to ask", b.ok && b.questions === 0, JSON.stringify(b).slice(0, 200));
  await signIn(SUPER, SPW);
  check("a super admin lets drafts score (the staging rehearsal setting)", (await api("adminCompassSave", { settings: { drafts: "scored" } })).settings.drafts === "scored");
  /* AM6-5, his resume of 5 October 2026, §5; master prompt §13: the familiar/new/review mix always adds up to the round */
  check("the default mix is his: two known, two new, one review, for five", JSON.stringify((await api("adminCompass")).settings.mix) === JSON.stringify({ familiar: 2, fresh: 2, review: 1 }));
  check("a mix that does not add up to the round is refused", (await api("adminCompassSave", { settings: { mix: { familiar: 3, fresh: 3, review: 3 } } })).error === "Unable to Save. The mix must add up to the round's 5 questions.");
  const quick = await api("adminCompassSave", { settings: { roundSize: 3, mix: { familiar: 0, fresh: 3, review: 0 } } });
  check("a round of three, all new, is stored as sent", quick.ok === true && quick.settings.roundSize === 3 && JSON.stringify(quick.settings.mix) === JSON.stringify({ familiar: 0, fresh: 3, review: 0 }));
  await signIn(ANA, PW);
  const r3 = await api("compassRound", {});
  check("…and a member's round follows it: three questions, each a new resource", r3.ok && r3.questions.length === 3 && r3.questions.every((q) => q.why === "new"), JSON.stringify((r3.questions || []).map((q) => q.why)));
  await signIn(SUPER, SPW);
  await api("adminCompassSave", { settings: { roundSize: 5, mix: { familiar: 2, fresh: 2, review: 1 } } });

  /* the round never carries answers */
  await signIn(ANA, PW);
  b = await api("compassBoard");
  check("the board lists the bank's resources with no familiarity yet", b.ok && b.resources.length >= 20 && b.resources.every((r) => r.fam === "" && r.stage === ""), JSON.stringify(b).slice(0, 200));
  const w0 = b.wallet;
  const round = await api("compassRound", { n: 5 });
  check("a round of five comes back", round.ok && round.questions.length === 5, JSON.stringify(round).slice(0, 300));
  const leak = JSON.stringify(round.questions);
  check("no answer key, explanation or evidence reaches the browser before it answers", !/"accept"|"explain"|"ev"|"src"/.test(leak));
  check("a new member's round starts each resource with what it is for", round.questions.every((q) => q.obj === "purpose"), round.questions.map((q) => q.id).join(" "));

  /* familiarity pays nothing */
  const r1 = round.questions[0].rids[0];
  const fam = await api("compassFamiliar", { rid: r1, fam: "know", exp: ["looked", "shared"] });
  check("a member states familiarity and experience", fam.ok && fam.fam === "know" && fam.exp.join() === "looked,shared");
  check("“None of these” cannot be combined", (await api("compassFamiliar", { rid: r1, exp: ["none", "used"] })).error === "Unable to Save. “None of these” and “Prefer not to say” stand on their own.");
  check("saying you know and used a resource pays nothing", JSON.stringify((await api("compassBoard")).wallet) === JSON.stringify(w0));
  const disc = await api("compassFamiliar", { rid: r1, disc: true });
  check("finishing an introduction card is recorded as Discovered, and pays nothing", disc.disc === true && JSON.stringify((await api("compassBoard")).wallet) === JSON.stringify(w0));

  /* the accounting example from the brief: 40 points and 10 coins. A round is shuffled per member and DAY, so which levels
     it holds is the calendar's choice: on 7 Oct 2026 this round held no easy single-answer question, and the case crashed
     on a tree that had not changed (reproduced on d4b74c3 alone). The example is about the accounting, not the level, so
     the round's first single-answer question is answered and ITS level is set to 40 points, then put back. */
  const bank = new Map(bankFile.questions.map((q) => [q.id, q]));
  const acctQ = round.questions.find((q) => q.pick === "one");
  const LEVEL_POINTS = { easy: 10, medium: 20, hard: 30 };   /* the shipped settings (netlify/lib/compass.mjs) */
  await signIn(SUPER, SPW);
  await api("adminCompassSave", { settings: { points: { [acctQ.level]: 40 }, coins: { answer: 8, full: 2 } } });
  await signIn(ANA, PW);
  const right = bank.get(acctQ.id).accept;
  const pqBefore = await api("peopleQuizBoard");
  const s1 = await api("compassSubmit", { aid: "a-acct-0001", rnd: "r-acct-01", qid: acctQ.id, picks: right });
  const b1 = await api("compassBoard");
  const pqAfter = await api("peopleQuizBoard");
  check("a full-marks answer is marked by the server and paid 40 points and 10 coins", s1.ok && s1.result.full && s1.result.points === 40 && s1.result.coins === 10, JSON.stringify(s1).slice(0, 300));
  check("…the shared points total rose by exactly 40", b1.wallet.points - w0.points === 40, `${w0.points} → ${b1.wallet.points}`);
  check("…the shared wallet rose by exactly 10", b1.wallet.coins - w0.coins === 10, `${w0.coins} → ${b1.wallet.coins}`);
  check("…the Compass score this week rose by exactly 40", b1.score.week === 40);
  check("…Who's That Badger?'s own points and stats did not move",
        JSON.stringify([pqBefore.wallet && pqBefore.wallet.quiz, pqBefore.learned, pqBefore.weekly]) === JSON.stringify([pqAfter.wallet && pqAfter.wallet.quiz, pqAfter.learned, pqAfter.weekly]),
        JSON.stringify([pqBefore.wallet, pqAfter.wallet]).slice(0, 200));
  check("…and the explanation and answer arrive only now, with the reply", Array.isArray(s1.result.accept) && !!s1.result.explain);
  await signIn(SUPER, SPW);
  await api("adminCompassSave", { settings: { points: { [acctQ.level]: LEVEL_POINTS[acctQ.level] }, coins: { answer: 1, full: 2 } } });
  await signIn(ANA, PW);

  /* exactly once */
  const again = await api("compassSubmit", { aid: "a-acct-0001", rnd: "r-acct-01", qid: acctQ.id, picks: right });
  check("the same answer resent is found, not paid again", again.ok && again.result.dup === true && (await api("compassBoard")).wallet.points === b1.wallet.points);
  const twin = await Promise.all([1, 2, 3].map(() => api("compassSubmit", { aid: "a-race-0001", qid: "np-handshake", picks: bank.get("np-handshake").accept })));
  const paidN = twin.filter((t) => t.ok && t.result.paid && !t.result.dup).length;
  check("three tabs sending one answer at once are paid once", paidN === 1, JSON.stringify(twin.map((t) => t.result && [t.result.paid, t.result.dup])));
  const rep = await api("compassSubmit", { aid: "a-repeat-001", qid: "np-handshake", picks: bank.get("np-handshake").accept });
  check("the same resource-objective again today is practice: “repeat”, nothing paid", rep.result.paid === false && rep.result.why === "repeat");
  const sl = await api("compassSubmit", { aid: "a-second-01", qid: "nr-writing-center", picks: ["a", "b", "c", "d"].filter((x) => !bank.get("nr-writing-center").accept.includes(x)).slice(0, 1), retry: false });
  const sl2 = await api("compassSubmit", { aid: "a-second-02", qid: "nr-writing-center", picks: bank.get("nr-writing-center").accept, retry: true });
  check("a wrong answer earns no points and its completion coin", sl.result.paid === true && sl.result.points === 0 && sl.result.coins === 1, JSON.stringify(sl.result).slice(0, 200));
  check("a Second Look right after is shown right, recorded as practice, and pays nothing", sl2.result.full === true && sl2.result.paid === false && sl2.result.why === "retry");
  const every = await api("compassSubmit", { aid: "a-every-001", qid: "multi-1", picks: bank.get("multi-1").options.map((o) => o.id) });
  check("choosing every option of a Choose All question earns zero points", every.result.earned === 0, JSON.stringify(every.result).slice(0, 160));
  check("an option the question does not have is refused, not scored", (await api("compassSubmit", { aid: "a-forged-01", qid: "np-foodshare", picks: ["q"] })).error === "Unable to Check. Choose an answer first.");
  check("an unknown question is refused", (await api("compassSubmit", { aid: "a-forged-02", qid: "np-not-real", picks: ["a"] })).error === "Unable to Check. That question is not in the game.");

  /* the adventure shapes, marked by the server */
  {
    await signIn(DI, PW);
    const adv = await api("compassRound", { n: 5, focus: "adventure" });
    const kinds = adv.ok ? adv.questions.map((q) => (q.map ? "map" : q.pick)) : [];
    /* his slot is "ordering or referral" (BC-12.12's criterion as he wrote it), so since BC-12.8 either can fill it */
    check("an adventure round mixes a map, a matching board and an ordering task or a referral", adv.ok && kinds.includes("map") && kinds.includes("pairs") && (kinds.includes("order") || kinds.includes("combo")), JSON.stringify(kinds));
    check("…and none of them carries its answer, its links or its ordering rules", !/"accept"|"before"|"example"|"explain"/.test(JSON.stringify(adv.questions || [])));
    const b2 = new Map(bankFile.questions.map((q) => [q.id, q]));
    const sub = (aid, qid, picks, extra = {}) => api("compassSubmit", { aid, qid, picks, ...extra });
    const lend = b2.get("order-computer-lending");
    const o1 = await sub("a-ord-0001", "order-computer-lending", ["s2", "s4", "s3", "s1"]);
    await signIn(EV, PW);
    const o2 = await sub("a-ord-0002", "order-computer-lending", ["s4", "s2", "s3", "s1"]);
    check("two different orders that keep every rule both get full marks", o1.result.full === true && o2.result.full === true && o1.result.earned === 30 && o2.result.earned === 30,
          JSON.stringify([o1.result, o2.result]).slice(0, 200));
    check("the ordering rules come back only with the answer, for feedback", Array.isArray(o1.result.accept.before) && o1.result.accept.before.length === lend.before.length);
    const o3 = await sub("a-ord-0003", "order-open-seat", ["s1", "s2", "s3"]);
    check("an order that breaks one rule of three loses only that rule's share", o3.result.earned === Math.round((20 * 2) / 3), JSON.stringify(o3.result).slice(0, 160));
    check("an order missing a step is refused", (await sub("a-ord-0004", "order-writing-center", ["s1", "s2"])).error === "Unable to Check. Choose an answer first.");
    const pr = await sub("a-ord-0005", "order-peer-referral", ["s2", "s4", "s1", "s3"]);
    check("the unreviewed general referral order is marked but never pays", pr.result.full === true && pr.result.paid === false && pr.result.why === "practice");
    const dp = b2.get("dots-purpose-4");
    const p1 = await sub("a-dots-0001", "dots-purpose-4", dp.accept);
    check("a matching board with every right link: full marks, one question's reward", p1.result.full === true && p1.result.points === 20 && p1.result.coins === 3);
    check("One match each refuses a card linked twice", (await sub("a-dots-0002", "dots-access-4", [["l1", "r1"], ["l1", "r2"]])).error === "Unable to Check. Choose an answer first.");
    const all = b2.get("dots-needs-many");
    const p2 = await sub("a-dots-0003", "dots-needs-many", all.left.flatMap((l) => all.right.map((r) => [l.id, r.id])));
    check("linking every need to every resource earns nothing", p2.result.earned === 0 && p2.result.coins === 1);
    const pin = b2.get("pin-ccas-advising");
    await signIn(EV, PW);
    const m1 = await sub("a-pin-00001", "pin-ccas-advising", ["college-library"]);
    await signIn(DI, PW);
    const m2 = await sub("a-pin-00002", "pin-ccas-advising", ["ingraham"]);
    check("either documented CCAS location gets full marks", m1.result.full && m2.result.full && pin.accept.length === 2);
    check("a place the question does not offer is refused", (await sub("a-pin-00003", "pin-the-open-seat", ["warf"])).error === "Unable to Check. Choose an answer first.");
    const on = await sub("a-pin-00004", "pin-handshake-online", ["online"]);
    check("an online-only resource's right answer is “no campus location”, not an invented pin", on.result.full === true);
    const rv = await sub("a-pin-00005", "pin-red-gym-services", ["a", "c", "e"]);
    check("which services are in the highlighted building: all three, full marks", rv.result.full === true);
    /* BC-12.9 — Choose Your Route on the real function */
    check("an adventure round's short scenario is a Choose Your Route conversation where one is live", kinds.includes("route"), JSON.stringify(kinds));
    const rq = (adv.questions || []).find((q) => q.pick === "route");
    check("…served as its turns and choices only: no endings, no judgement, no hint text",
          !!rq && !!rq.nodes && !/"ends"|"credit"/.test(JSON.stringify(rq)) && Object.values(rq.nodes).every((n) => n.hint === undefined) && rq.hint === true, JSON.stringify(rq || {}).slice(0, 200));
    await signIn(CY, PW);
    const rt1 = await sub("a-route-0001", "route-writing-help", ["a", "b"]);
    const rt2 = await sub("a-route-0002", "route-writing-help", ["b", "c"]);
    const rt3 = await sub("a-route-0003", "route-writing-help", ["b", "b", "c"]);
    check("ask, then offer what fits: full marks; check, then book for them: half; check, ask, then rewrite it for them: nothing",
          rt1.result.full === true && rt1.result.earned === 30 && rt2.result.earned === 15 && rt3.result.earned === 0, JSON.stringify([rt1.result, rt2.result, rt3.result].map((r) => r && [r.earned, r.full, r.why])));
    check("…the endings and their judgement arrive only with the answer", !!(rt1.result.accept && rt1.result.accept.ends && rt1.result.accept.ends.e1.credit === 1));
    check("a route that stops before its ending is refused", (await sub("a-route-0004", "route-writing-help", ["a"])).error === "Unable to Check. Choose an answer first.");
    /* BC-12.13 — a hint, from the server, on request */
    const dpq = b2.get("dots-purpose-4");
    const h1 = await api("compassHint", { qid: "dots-purpose-4", have: [] });
    check("a hint on a matching board names one right link", h1.ok && h1.hint.kind === "link" && dpq.accept.some((a) => a[0] === h1.hint.link[0] && a[1] === h1.hint.link[1]), JSON.stringify(h1));
    const h2 = await api("compassHint", { qid: "route-writing-help", at: "n2" });
    check("a hint on a route's turn quotes that turn's source section", h2.ok && h2.hint.text === b2.get("route-writing-help").nodes.n2.hint, JSON.stringify(h2).slice(0, 160));
    check("a plain choice has no hint — refused in words", (await api("compassHint", { qid: "np-handshake", have: [] })).error === "Unable to Show a Hint. This question has none at this step.");
    /* BC-12.10 and BC-12.11 — the two evidence formats, served with what they show and marked as any choice is */
    const mq = bankFile.questions.find((q) => q.fmt === "missing"), dq = bankFile.questions.find((q) => q.fmt === "detective");
    /* a round serves one question per resource, a resource's purpose first; with the member's other questions on it
       answered in the last day, Practice This One has only the missing-piece draft left to serve */
    await api("compassFamiliar", { rid: mq.rids[0], fam: "know" });
    let k0 = 0;
    for (const q of bankFile.questions.filter((x) => x.rids[0] === mq.rids[0] && x.fmt !== "missing" && x.fmt !== "detective")) {
      await sub(`a-mprep-${String(k0++).padStart(3, "0")}`, q.id, q.pick === "parts" ? Object.fromEntries(q.parts.map((pt) => [pt.id, pt.accept[0]])) : q.accept);
    }
    const pm = await api("compassRound", { n: 3, rid: mq.rids[0] });
    const servedM = (pm.questions || []).find((q) => q.fmt === "missing");
    check("Spot the Missing Piece arrives with the referral it asks about and no key", !!servedM && servedM.quote === mq.quote && !/"accept"/.test(JSON.stringify(servedM)), JSON.stringify(pm.questions || []).slice(0, 200));
    const mr = await sub("a-miss-0001", mq.id, mq.accept);
    const dr = await sub("a-det-00001", dq.id, dq.accept);
    check("…a missing piece and a detective line, each right, get full marks", mr.result.full === true && dr.result.full === true, JSON.stringify([mr.result, dr.result]).slice(0, 200));
  }

  /* BC-07 · THE MODES, THIS WEEK, THE PASSPORT AND SUPPORT TOGETHER; BC-12.14 · a member's activity types */
  {
    await signIn(DI, PW);
    const b0 = await api("compassBoard");
    check("the board lists the modes there is content for, This Week as none until chosen, the passport and the shared goal",
          b0.ok && ["start", "relay", "connections", "sleuth", "quest", "together"].every((m) => b0.modes.includes(m)) && b0.featured === "" &&
          Array.isArray(b0.passport) && b0.together && b0.together.goal === 100 && b0.together.n > 0 && b0.types.route && b0.types.map, JSON.stringify(b0).slice(0, 300));
    /* the board's `off` means the whole game is switched off — a member's switched-off types travel as `typesOff`; an empty
       list under `off` read as "switched off" in the browser and closed the game for everybody (BATCH-22's walk) */
    check("a board for a game that is on carries no `off` at all", b0.off === undefined && Array.isArray(b0.typesOff), JSON.stringify(b0.off));
    check("…and the passport is stamped for the kinds this member completed this week", JSON.stringify(b0.passport) === JSON.stringify(["map", "order"]), JSON.stringify(b0.passport));
    const bankBy = new Map(bankFile.questions.map((q) => [q.id, q]));
    for (const m of ["start", "connections", "sleuth", "quest", "openbook"]) {
      const rr = await api("compassRound", { n: 5, focus: m });
      const want = L.CP_MODE_FMTS[m].flat(), got = (rr.questions || []).map((q) => q.fmt);
      /* one from each stage with content in turn: the first pass takes every stage served once, before any comes again —
         a stage repeated after the others ran dry inside the look-back window is the rule working, not breaking (AM8-4) */
      const stageOf = (f) => L.CP_MODE_FMTS[m].findIndex((st) => st.includes(f)), served = new Set(got.map(stageOf)).size;
      const rep2 = got.length > 1 && new Set(got.slice(0, served).map(stageOf)).size === served;
      check(`${m}: a round plays only the mode's own formats, and no format twice in a row while another has content`, rr.ok && got.length > 0 && got.every((f) => want.includes(f)) && rep2, JSON.stringify(got));
    }
    const rl = await api("compassRound", { n: 5, focus: "relay" });
    const st3 = (rl.questions || []).map((q) => L.CP_MODE_FMTS.relay.findIndex((st) => st.includes(q.fmt)));
    check("Resource Relay: three linked stages in order — the need, how to reach it, the next step", rl.ok && rl.questions.length === 3 && JSON.stringify(st3) === "[0,1,2]", JSON.stringify((rl.questions || []).map((q) => [q.fmt, q.rids[0]])));
    const rf = await api("compassRound", { n: 5, focus: "refresh" });
    check("Refresh Week brings back what this member practised before", rf.ok && rf.questions.length > 0, JSON.stringify((rf.questions || []).map((q) => q.why)));
    const tg = await api("compassRound", { n: 5, focus: "together" });
    check("Support Together plays the ordinary mix", tg.ok && tg.questions.length === 5);
    const n0 = b0.together.n;
    const anyQ = bankFile.questions.find((q) => q.pick === "one" && q.id.startsWith("np-"));
    await api("compassSubmit", { aid: "a-team-00001", qid: anyQ.id, picks: anyQ.accept });
    check("…and every learning check, anyone's, moves the shared count — one number, nobody named", (await api("compassBoard")).together.n === n0 + 1);
    /* a member's own activity types */
    await api("savePref", { key: "cpOff", value: "map,match,sort,order,referral,route,missing,detective" });
    const qq = await api("compassRound", { n: 10, focus: "adventure" });
    check("with every type but Quick Questions switched off, no map, board, order, referral, route or evidence question is served",
          qq.ok && (qq.questions || []).every((q) => L.cpTypeOf(q.fmt) === "quick" || q.fmt === "name-purpose"), JSON.stringify((qq.questions || []).map((q) => q.fmt)));
    check("…the board says which types are off", JSON.stringify((await api("compassBoard")).typesOff) === JSON.stringify(["map", "match", "sort", "order", "referral", "route", "missing", "detective"]));
    await api("savePref", { key: "cpOff", value: "quick,match,sort,order,referral,route,missing,detective" });
    const bq = await api("compassBoard"), mq2 = await api("compassRound", { n: 5, focus: "quest" });
    check("with only Map left on, Campus Connections has nothing to play and Campus Quest plays maps (and a resource's first question)",
          !bq.modes.includes("connections") && bq.modes.includes("quest") && mq2.ok && mq2.questions.every((q) => L.cpTypeOf(q.fmt) === "map" || q.fmt === "name-purpose"), JSON.stringify([bq.modes, (mq2.questions || []).map((q) => q.fmt)]));
    await api("savePref", { key: "cpOff", value: "" });
    await signIn(ANA, PW);
    check("one member's choices are their own", !(await api("compassBoard")).typesOff.length);
    /* This Week */
    await signIn(SUPER, SPW);
    await api("adminCompassSave", { settings: { featured: "sleuth", goal: 250 } });
    await signIn(ANA, PW);
    const bw = await api("compassBoard");
    check("a super admin features Source Sleuth: it is This Week for every member, with the goal they set", bw.featured === "sleuth" && bw.together.goal === 250);
    check("a member cannot change This Week", (await api("adminCompassSave", { settings: { featured: "quest" } })).ok !== true);
    await signIn(SUPER, SPW);
    await api("adminCompassSave", { settings: { featured: "rotate" } });
    await signIn(ANA, PW);
    check("Take Turns gives this week's mode by the calendar", (await api("compassBoard")).featured === L.cpFeaturedOf({ featured: "rotate" }, (await import(path.join(ROOT, "netlify/lib/rewards.mjs"))).chiWeek()));
    await signIn(SUPER, SPW);
    await api("adminCompassSave", { settings: { featured: "none", goal: 100 } });
  }

  /* BC-07 · BOOSTS IN COMPASS AND THE COMPASS BADGES */
  {
    await signIn(SUPER, SPW);
    await api("adminRewardAdjust", { username: DI, coins: 900, reason: "Coins for the boost tests." });
    await signIn(DI, PW);
    const shopB = (await api("peopleQuizBoard")).shop;
    check("the shop says the Point Boost and the Helping Paw work in Compass, and the other items do not",
          shopB.boost.works.includes("compass") && shopB.paw.works.includes("compass") && ["double", "retry", "fog", "brainy", "spark"].every((k) => !shopB[k].works.includes("compass")));
    for (const item of ["boost", "double"]) { const qt = await api("peopleQuizQuote", { item, qty: 1 }); await api("peopleQuizBuy", { item, qty: 1, quote: qt.quote.id }); }
    await api("peopleQuizUse", { item: "boost" });
    const bb = await api("compassBoard");
    check("a Point Boost in use shows on Compass's board: 2×, three answers left", bb.boost && bb.boost.mult === 2 && bb.boost.items[0].left === 3, JSON.stringify(bb.boost));
    /* AM12-10 — the last ten easy purpose questions: the re-levelling left 61 easy ones, so the old slice 60–70 held one */
    const fresh = bankFile.questions.filter((q) => q.pick === "one" && /^np-/.test(q.id) && q.level === "easy").slice(-10);
    const s1 = await api("compassSubmit", { aid: "a-boost-0001", qid: fresh[0].id, picks: fresh[0].accept });
    check("a paid answer earns twice its points; its coins and its marks are not multiplied; one answer of the boost is used",
          s1.result.paid && s1.result.earned === 10 && s1.result.points === 20 && s1.result.coins === 3 && s1.mult === 2 && s1.boost.items[0].left === 2, JSON.stringify([s1.result && [s1.result.earned, s1.result.points, s1.result.coins], s1.mult, s1.boost]));
    const ex = bankFile.questions.find((q) => q.id === "order-peer-referral");
    const pr = await api("compassSubmit", { aid: "a-boost-0002", qid: ex.id, picks: ex.example });
    const sl = await api("compassSubmit", { aid: "a-boost-0003", qid: fresh[0].id, picks: fresh[0].accept, retry: true });
    const rp = await api("compassSubmit", { aid: "a-boost-0004", qid: fresh[0].id, picks: fresh[0].accept });
    check("practice, a Second Look and a repeat today each use none of it", pr.result.why === "practice" && sl.result.why === "retry" && rp.result.why === "repeat" &&
          [pr, sl, rp].every((x) => x.boost && x.boost.items[0].left === 2), JSON.stringify([pr, sl, rp].map((x) => [x.result.why, x.boost && x.boost.items[0].left])));
    const wrongPick = fresh[1].options.map((o) => o.id).find((id) => !fresh[1].accept.includes(id));
    const wr = await api("compassSubmit", { aid: "a-boost-0005", qid: fresh[1].id, picks: [wrongPick] });
    check("a paid wrong answer uses one too — it is an eligible scored answer — and earns no points either way", wr.result.paid && wr.result.points === 0 && wr.boost.items[0].left === 1);
    await signIn(SUPER, SPW);
    await api("adminSetRewardFeatures", { on: { boosters: false } });
    await signIn(DI, PW);
    const of = await api("compassSubmit", { aid: "a-boost-0006", qid: fresh[2].id, picks: fresh[2].accept });
    check("with boosters switched off a paid answer earns plain points and uses none", of.result.paid && of.result.points === of.result.earned && of.mult === 1 && of.boost === null);
    await signIn(SUPER, SPW);
    await api("adminSetRewardFeatures", { on: { boosters: true } });
    await signIn(DI, PW);
    check("…switched back on, the boost is still there with its one answer left", (await api("compassBoard")).boost.items[0].left === 1);
    check("an item that works only in Who's That Badger? is never used by a Compass answer", (await api("peopleQuizBoard")).inventory.double === 1);
    /* the badges */
    const mb = await api("memberBadges", {});
    const cp = Object.fromEntries((mb.badges || []).filter((b) => /^cp-/.test(b.id)).map((b) => [b.id, b]));
    check("a member's own badges include Badger Compass's seven, with progress", L.CP_BADGES.every((b) => cp[b.id]) && cp["cp-resources"].have >= 3 && cp["cp-trail"].have === 1,
          JSON.stringify(Object.values(cp).map((b) => [b.id, b.tier, b.have])));
    const counters = (await (async () => { await signIn(SUPER, SPW); const r = await api("adminBadges", {}); await signIn(DI, PW); return r; })()).counters || [];
    check("a super admin can give a custom Earned badge any Compass counter", L.CP_BADGES.every((b) => counters.includes(b.id)), JSON.stringify(counters));
    await signIn(SUPER, SPW);
    await api("adminSetRewardFeatures", { on: { resourceQuiz: false } });
    await signIn(DI, PW);
    const mbOff = (await api("memberBadges", {})).badges || [];
    check("with Compass off, its unearned badges are out of sight and its earned ones stay", mbOff.filter((b) => /^cp-/.test(b.id)).every((b) => b.tier > 0) &&
          mbOff.some((b) => b.id === "cp-trail") === (cp["cp-trail"].tier > 0), JSON.stringify(mbOff.filter((b) => /^cp-/.test(b.id)).map((b) => [b.id, b.tier])));
    await signIn(SUPER, SPW);
    await api("adminSetRewardFeatures", { on: { resourceQuiz: true } });
  }

  /* BC-07 · A BADGER COMPASS CHALLENGE, on the shared challenge system: the top N by Compass points during it */
  {
    const finishTraining = async (user) => {
      await signIn(SUPER, SPW);
      const t = await api("trainingPlan", { username: user });
      const derived = new Map((t.requirements || []).filter((x) => x.completeFrom).map((x) => [x.id, x.completeFrom.notice]));
      const owed = (t.assigned || []).filter((a) => !a.done && !a.optional);
      for (const a of owed) if (!derived.has(a.id)) await api("adminMarkTraining", { username: user, requirementId: a.id, done: true });
      await signIn(user, PW);
      for (const a of owed) if (derived.has(a.id)) await api("acceptNotice", { docId: derived.get(a.id) });
    };
    const chi = (ms) => { const d = new Date(Date.now() + ms); const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}`; };
    await signIn(SUPER, SPW);
    const base = { title: "Fictional Compass Week", audience: { kind: "all" }, entryMode: "join", prizes: { points: 15 }, autoRule: { kind: "topCompass", n: 1 } };
    const ch = await api("adminSaveChallenge", { ...base, startsAt: chi(-3 * 3600e3), endsAt: chi(3600e3), publish: true });
    check("a super admin opens a challenge won by Badger Compass points", ch.ok === true, JSON.stringify(ch).slice(0, 200));
    const mine = {};
    for (const u of [CY, EV]) { await finishTraining(u); const j = await api("joinChallenge", { id: ch.id }); mine[u] = (await api("compassLeaders", { span: "today" })).leaders.me.points; if (!j.ok) console.log("join", u, j.error); }
    /* challenge times are whole minutes: wait for the next minute to begin and end the challenge at its start, so every
       Compass point earned so far falls inside it and the challenge has ended */
    await new Promise((r) => setTimeout(r, 60000 - (Date.now() % 60000) + 1500));
    await signIn(SUPER, SPW);
    await api("adminSaveChallenge", { ...base, id: ch.id, startsAt: chi(-3 * 3600e3), endsAt: chi(0) });
    await signIn(CY, PW);
    const settled = ((await api("challenges")).challenges || []).find((c) => c.id === ch.id) || {};
    const want = [CY, EV].sort((a, b) => mine[b] - mine[a] || (a < b ? -1 : 1))[0];
    check("when it ends, it settles itself: the member with the most Compass points during it wins", settled.status === "completed" && settled.result && settled.result.auto &&
          settled.result.winners.length === 1 && settled.result.winners[0].email === want, JSON.stringify([mine, settled.result]).slice(0, 300));
  }

  /* the daily allowance, raced */
  await signIn(SUPER, SPW);
  await api("adminCompassSave", { settings: { dayCap: 8 } });
  await signIn(BO, PW);
  const pool = bankFile.questions.filter((q) => q.pick === "one" && q.pairs.length === 1).slice(0, 12);
  const raced = await Promise.all(pool.map((q, i) => api("compassSubmit", { aid: `a-cap-${String(i).padStart(4, "0")}`, qid: q.id, picks: q.accept })));
  const paidCap = raced.filter((r) => r.ok && r.result.paid).length;
  check("twelve answers racing for an allowance of eight: exactly eight pay", paidCap === 8, `paid ${paidCap}: ${raced.map((r) => (r.result ? r.result.why || "paid" : r.error)).join(" ")}`);
  check("the rest say why: the day's allowance", raced.filter((r) => r.ok && !r.result.paid).every((r) => r.result.why === "cap"));
  const al = (await api("compassBoard")).allowance;
  check("the board says how much allowance is left, plainly", al.left === 0 && al.used === 8 && al.cap === 8, JSON.stringify(al));
  await signIn(SUPER, SPW);
  await api("adminCompassSave", { settings: { dayCap: 20 } });

  /* the round bonus */
  await signIn(CY, PW);
  const before = (await api("compassBoard")).wallet.coins;
  const rq = bankFile.questions.filter((q) => q.pick === "one").slice(20, 25);
  let lastR = null;
  for (const [i, q] of rq.entries()) lastR = await api("compassSubmit", { aid: `a-rnd-${i}-0001`, rnd: "r-round-0001", qid: q.id, picks: q.accept });
  const afterC = (await api("compassBoard")).wallet.coins;
  check("a round of five paid answers earns the round bonus once", lastR.roundCoins === 5 && afterC - before === 5 * 3 + 5, `${before} → ${afterC}, round ${lastR.roundCoins}`);
  const resend = await api("compassSubmit", { aid: "a-rnd-4-0001", rnd: "r-round-0001", qid: rq[4].id, picks: rq[4].accept });
  check("resending the last answer of the round pays no second bonus", !resend.roundCoins && (await api("compassBoard")).wallet.coins === afterC);

  /* withdrawn and changed resources */
  await signIn(SUPER, SPW);
  const items = JSON.parse(JSON.stringify(res.items));
  const hideId = "the-open-seat", changeId = "doit-help-desk";
  items.find((x) => x.id === hideId).hidden = 1;
  items.find((x) => x.id === changeId).what = "A changed sentence about the help desk.";
  const sv = await api("adminSaveResources", { resources: { ...res, items } });
  check("a director hides one resource and rewrites another (a saved override)", sv.ok === true, JSON.stringify(sv).slice(0, 200));
  const adm = await api("adminCompass");
  const st0 = (id) => adm.questions.find((q) => q.id === id);
  check("questions about the hidden resource are withdrawn", st0("np-the-open-seat").state === "hidden" && st0("np-the-open-seat").show === false);
  check("a question whose evidence changed is withdrawn; one whose evidence did not is untouched",
        st0("np-doit-help-desk").state === "changed" && st0("ac-doit-help-desk").state === "ok", JSON.stringify([st0("np-doit-help-desk"), st0("ac-doit-help-desk")]));
  await signIn(CY, PW);
  const wd = await api("compassSubmit", { aid: "a-wd-000001", qid: "np-the-open-seat", picks: ["a"] });
  check("an answer to a withdrawn question is neither counted nor held against anybody", wd.ok && wd.result.withdrawn === true && wd.result.points === undefined);
  const rr = await api("compassRound", { n: 10 });
  check("a new round never includes a withdrawn question", rr.questions.every((q) => q.id !== "np-the-open-seat" && q.id !== "np-doit-help-desk"));

  /* review: approval holds only for the evidence it was given to */
  await signIn(SUPER, SPW);
  check("a changed question cannot be approved", (await api("adminCompassReview", { qid: "np-doit-help-desk", status: "approved" })).ok !== true);
  check("an unchanged question is approved", (await api("adminCompassReview", { qid: "ac-doit-help-desk", status: "approved" })).status === "approved");
  await api("adminCompassSave", { settings: { drafts: "off" } });
  let a2 = await api("adminCompass");
  check("with drafts off, only the approved question can be shown", a2.questions.filter((q) => q.show).map((q) => q.id).join() === "ac-doit-help-desk");
  items.find((x) => x.id === changeId).step = "A changed first step.";
  await api("adminSaveResources", { resources: { ...res, items } });
  a2 = await api("adminCompass");
  check("when its evidence changes after approval, the approval lapses by itself", a2.questions.find((q) => q.id === "ac-doit-help-desk").show === false);
  /* BC-15, his answer of 5 October 2026, §2 — Approve Selected: three questions and one whose sources changed */
  {
    const three = a2.questions.filter((q) => q.status === "draft" && q.state === "ok" && /^np-/.test(q.id) && !/doit|open-seat/.test(q.id)).slice(0, 3).map((q) => q.id);
    await signIn(ANA, PW);
    check("a member cannot approve in bulk", (await api("adminCompassReviewBulk", { items: three.map((qid) => ({ qid })) })).ok !== true);
    await signIn(SUPER, SPW);
    const e0 = (await api("adminEdits", { limit: 1 })).total;
    const bk = await api("adminCompassReviewBulk", { items: three.map((qid) => ({ qid })).concat([{ qid: "np-doit-help-desk" }]) });
    const bad = (bk.results || []).filter((x) => !x.ok);
    check("three approved, the one with changed sources refused by name, four results",
          bk.ok === true && bk.approved === 3 && (bk.results || []).length === 4 && bad.length === 1 && bad[0].qid === "np-doit-help-desk" &&
          bad[0].error === "Unable to Approve. This question's resource has changed or is hidden. Rewrite it first.", JSON.stringify(bk).slice(0, 300));
    const a4 = await api("adminCompass");
    check("…and those three now read approved", three.every((id) => (a4.questions.find((q) => q.id === id) || {}).status === "approved"));
    const ed = await api("adminEdits", { limit: 5 });
    const rows = (ed.edits || []).slice(0, ed.total - e0);
    check("Change History holds one row per approved question, each a single approval's row",
          ed.total - e0 === 3 && rows.every((r) => r.action === "adminCompassReview") && three.every((id) => rows.some((r) => JSON.stringify(r).includes(id))),
          JSON.stringify(rows.map((r) => [r.action, r.target, r.summary])).slice(0, 300));
    check("nothing chosen is refused in words", (await api("adminCompassReviewBulk", { items: [] })).error === "Unable to Approve. Choose at least one question or location record.");
    for (const id of three) await api("adminCompassReview", { qid: id, status: "draft" });
  }
  await api("adminSaveResources", { resources: res });
  await api("adminCompassSave", { settings: { drafts: "scored" } });

  /* BC-08, his addendum of 4 October 2026 — the review screen's payload: an approver sees each question's
     options and accepted answer; a question's counts stay hidden until enough members have answered, so
     no figure points at a person; a location record is approved, and put back, by a super admin. */
  const a3 = await api("adminCompass");
  const q1 = a3.questions.find((q) => q.id === "ac-doit-help-desk");
  check("the approver gets each question's options and accepted answer",
        !!(q1 && q1.content && Array.isArray(q1.content.options) && Array.isArray(q1.content.accept)), JSON.stringify((q1 || {}).content || {}).slice(0, 120));
  check("a question answered by fewer members than the minimum shows no figure",
        a3.questions.some((q) => q.stat && q.stat.few === true) && a3.questions.every((q) => !q.stat || !q.stat.n || q.stat.n >= a3.settings.minGroup),
        JSON.stringify(a3.questions.filter((q) => q.stat && (q.stat.n || q.stat.few)).map((q) => q.stat)).slice(0, 160));
  const unv = (a3.locations || []).find((l) => l.standing === "unverified");
  const locA = await api("adminCompassReview", { lid: unv && unv.id, status: "approved" });
  check("a super admin approves a location record", locA.ok === true && locA.standing === "approved", JSON.stringify(locA).slice(0, 140));
  const locB = await api("adminCompassReview", { lid: unv && unv.id, status: "draft" });
  check("…and can put it back to unverified", locB.ok === true && locB.standing === "unverified", JSON.stringify(locB).slice(0, 140));
  check("an unknown location record is refused in words", (await api("adminCompassReview", { lid: "nowhere@nothing", status: "approved" })).error === "Unable to Save. That location record is not in the game.");

  /* AM8-2 · A CHOSEN MODE HOLDS, AND MIX IT UP VARIES — on the real function, answering as a member plays */
  {
    const bankBy = new Map(bankFile.questions.map((q) => [q.id, q]));
    const answerOf = (q) => q.pick === "parts" ? Object.fromEntries(q.parts.map((pt) => [pt.id, pt.accept[0]])) : q.pick === "order" ? q.example
      : q.pick === "combo" ? { who: q.fit[0], step: q.accept[0][1] } : q.pick === "route" ? null : q.pick === "one" ? [q.accept[0]] : q.accept;
    await signIn(EV, PW);
    const served = [];
    for (let rnd = 0; rnd < 6; rnd++) {
      const rr = await api("compassRound", { n: 5, focus: "t:quick" });
      for (const [i, q] of (rr.questions || []).entries()) {
        served.push(q.fmt);
        await api("compassSubmit", { aid: `a-held-${rnd}-${i}-01`, rnd: `r-held-${rnd}-01`, qid: q.id, picks: answerOf(bankBy.get(q.id)) });
      }
    }
    check("thirty consecutive questions in a chosen mode (Quick Questions), over six rounds, all stay in it",
          served.length === 30 && served.every((f) => L.cpTypeOf(f) === "quick"), `${served.length}: ${JSON.stringify([...new Set(served)])}`);
    await signIn(CY, PW);
    const seq = [];
    for (let rnd = 0; rnd < 3; rnd++) {
      const rr = await api("compassRound", { n: 5, focus: "mix" });
      for (const [i, q] of (rr.questions || []).entries()) {
        seq.push(L.cpTypeOf(q.fmt));
        const bq = bankBy.get(q.id);
        const picks = bq.pick === "route" ? (() => { const go = (at, path) => { if (bq.ends[at]) return path; for (const c of bq.nodes[at].choices) { const r2 = go(c.to, path.concat([c.id])); if (r2) return r2; } return null; }; return go(bq.start, []); })() : answerOf(bq);
        await api("compassSubmit", { aid: `a-mix-${rnd}-${i}-001`, rnd: `r-mix-${rnd}-001`, qid: q.id, picks });
      }
    }
    const back = seq.filter((t, i) => i > 0 && t === seq[i - 1]);
    check("Mix It Up over three rounds never serves a type twice in a row, across rounds too, and spreads the types", seq.length === 15 && !back.length && new Set(seq).size >= 5,
          JSON.stringify(seq));
    await signIn(DI, PW);
    const few = await api("compassRound", { n: 5, focus: "t:route" });
    const routesLeft = (few.questions || []).length;
    check("a mode with fewer questions than the round gives a shorter round and says so, never a question of another kind",
          few.ok && few.short === true && routesLeft > 0 && routesLeft < 5 && few.questions.every((q) => q.pick === "route"), JSON.stringify({ n: routesLeft, short: few.short }));
    /* one question per resource in a round, so routes sharing a resource come in the next one; answer until none is left */
    const adv = await api("compassRound", { n: 5, focus: "adventure" });
    check("Adventure's fixed shape is never called short, whatever its length", adv.ok && adv.short === false && adv.questions.length > 0, JSON.stringify({ n: (adv.questions || []).length, short: adv.short }));
    let none = few, k = 0;
    while (none.ok && none.questions.length && k < 6) {
      for (const [i, q] of none.questions.entries()) {
        const bq = bankBy.get(q.id), go = (at, path) => { if (bq.ends[at]) return path; for (const c of bq.nodes[at].choices) { const r2 = go(c.to, path.concat([c.id])); if (r2) return r2; } return null; };
        await api("compassSubmit", { aid: `a-few-${k}-${i}-0001`, qid: q.id, picks: go(bq.start, []) });
      }
      none = await api("compassRound", { n: 5, focus: "t:route" }); k++;
    }
    check("…and once those are answered, an empty round that says so — the browser offers Mix It Up or another mode", none.ok && none.questions.length === 0 && none.short === true);
  }

  /* AM8-4 · LESS REPETITION — on the real function, a new member playing one day */
  {
    const bankBy = new Map(bankFile.questions.map((q) => [q.id, q]));
    const answerOf = (q) => q.pick === "parts" ? Object.fromEntries(q.parts.map((pt) => [pt.id, pt.accept[0]])) : q.pick === "order" ? q.example
      : q.pick === "combo" ? { who: q.fit[0], step: q.accept[0][1] } : q.pick === "one" ? [q.accept[0]] : q.accept;
    await signIn(SUPER, SPW);
    const FY = "cp-fy@wisc.edu";
    await api("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${FY},Fy Fictional,member,${PW}\n`, apply: true });
    check("the look-back window's default is three rounds and one day", JSON.stringify((await api("adminCompass")).settings.lookback) === JSON.stringify({ rounds: 3, days: 1 }));
    await signIn(FY, PW);
    const served = [], MARGIN = 0.04;
    let singles = [], k = 0;
    while ((singles.length < 50 || k < 10) && k < 30) {
      const rr = await api("compassRound", { n: 5, focus: "t:quick" });
      if (k === 0) {
        const again = await api("compassRound", { n: 5, focus: "t:quick" });
        check("a refresh before answering shows the same questions with their answers in the same places",
              JSON.stringify(rr.questions.map((q) => [q.id, (q.options || []).map((o) => o.id)])) === JSON.stringify(again.questions.map((q) => [q.id, (q.options || []).map((o) => o.id)])));
      }
      for (const [i, q] of (rr.questions || []).entries()) {
        const bq = bankBy.get(q.id);
        served.push(q);
        if (q.options && bq.accept.length === 1 && q.options.length === 4) singles.push(q.options.findIndex((o) => o.id === bq.accept[0]));
        await api("compassSubmit", { aid: `a-lb-${k}-${i}-00001`, rnd: `r-lb-${k}-00001`, qid: q.id, picks: answerOf(bq) });
      }
      k++;
    }
    const ids = served.map((q) => q.id), scns = served.map((q) => bankBy.get(q.id).scn), rids = served.flatMap((q) => q.rids);
    const dks = served.map((q) => L.cpDistractorKey(bankBy.get(q.id))).filter(Boolean);
    check(`${served.length} questions in ${k} rounds inside one day: no question, no other wording of its task and no resource served twice`,
          served.length >= 50 && new Set(ids).size === ids.length && new Set(scns).size === scns.length && new Set(rids).size === rids.length,
          JSON.stringify({ n: served.length, q: new Set(ids).size, r: `${new Set(rids).size}/${rids.length}` }));
    check(`…and no set of wrong answers shown twice (${dks.length} sets)`, new Set(dks).size === dks.length);
    const fifty = singles.slice(0, 50), counts = [0, 0, 0, 0]; fifty.forEach((x) => counts[x]++);
    check(`the right answer's place over 50 single-answer questions: none above its fair 25% by more than ${MARGIN * 100} points (${counts.join("/")})`,
          fifty.length === 50 && Math.max(...counts) / 50 <= 0.25 + MARGIN, `${singles.length} singles`);
    const rv = await api("compassRound", { n: 5, focus: "review" });
    check("a review returns only on its schedule: nothing answered today is due, so Review has nothing for this member", rv.ok && rv.questions.length === 0, JSON.stringify(rv.questions && rv.questions.map((q) => q.id)));
    const usual = await api("compassRound", { n: 5 });
    check("…and the usual round brings back none of today's resources", usual.ok && usual.questions.every((q) => !q.rids.some((r) => rids.includes(r))));
    /* the window is a setting, and it is what held them out */
    await signIn(SUPER, SPW);
    check("a super admin sets the window; what is stored is cleaned", JSON.stringify((await api("adminCompassSave", { settings: { lookback: { rounds: 0, days: 99 } } })).settings.lookback) === JSON.stringify({ rounds: 0, days: 30 }));
    await api("adminCompassSave", { settings: { lookback: { rounds: 0, days: 0 } } });
    await signIn(FY, PW);
    const open0 = await api("compassRound", { n: 5, focus: "t:quick" });
    check("with the window set to nothing, questions answered today come back — the window is what held them out", open0.questions.some((q) => ids.includes(q.id)));
    await signIn(SUPER, SPW);
    await api("adminCompassSave", { settings: { lookback: { rounds: 3, days: 1 } } });
  }

  /* privacy */
  await signIn(BO, PW);
  const boB = await api("compassBoard");
  check("another member's board says nothing about Ana's familiarity or experience", boB.resources.every((r) => r.fam === "" && r.exp.length === 0));
  await signIn(SUPER, SPW);
  const admTxt = JSON.stringify(await api("adminCompass"));
  /* as stored values — `"looked"`, `"shared"` — and the `"fam"` key: question text may use the words (a route's ending says
     "shared it"), a member's answer never reaches this view */
  check("the admin Compass view carries no member's familiarity or experience", !/"looked"|"shared"|"fam"/.test(admTxt), (admTxt.match(/.{40}("looked"|"shared"|"fam").{40}/) || [""])[0]);
  const edits = await api("adminEdits", {});
  const editTxt = JSON.stringify(edits);
  check("the change history holds no line about familiarity, experience, answers or hints", edits.ok && !/compassFamiliar|compassSubmit|compassHint|compass_self|compass_attempts/.test(editTxt), editTxt.slice(0, 200));
  await signIn(ANA, PW);
  check("a member clears what they said about every resource", (await api("compassForget", {})).cleared >= 1 && (await api("compassBoard")).resources.every((r) => r.fam === ""));

  /* the leaderboard */
  const lb = await api("compassLeaders", { span: "week" });
  check("the Compass board ranks this game's points only", lb.ok && lb.leaders.top.some((r) => r.email === ANA) && lb.leaders.me.rank >= 1, JSON.stringify(lb).slice(0, 200));
  await api("savePref", { key: "cpHide", value: "1" });
  const mine = await api("compassLeaders", { span: "week" });
  await signIn(BO, PW);
  const theirs = await api("compassLeaders", { span: "week" });
  check("a member who chose to stay off the board is left out of everybody else's view, and still sees their own place",
        mine.leaders.me.rank >= 1 && mine.leaders.me.hidden === true && !theirs.leaders.top.some((r) => r.email === ANA));
  await signIn(SUPER, SPW);
  await api("adminSetRewardFeatures", { on: { resourceBoard: false } });
  await signIn(BO, PW);
  check("with the board switched off, the server refuses it (not only the screen)", (await api("compassLeaders", { span: "week" })).error === "Unable to Show. The Compass leaderboard is switched off.");
  /* ================================================================ FTB · FIND THAT BUILDING! (FTB-1..3, 5 Oct 2026) */
  {
    await signIn(SUPER, SPW);
    await api("adminSetRewardFeatures", { on: { resourceBoard: true } });
    await api("adminCompassSave", { settings: { drafts: "off" } });
    const KAI = "cp-kai@wisc.edu";
    await api("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${KAI},Kai Fictional,member,${PW}\n`, apply: true });
    const BQ = new Map(bankFile.questions.filter((q) => L.cpIsBuilding(q.fmt)).map((q) => [q.id, q]));
    const fq = BQ.get("bld-find-memorial-union"), nq = BQ.get("bld-name-memorial-union");
    await signIn(KAI, PW);
    let fr = await api("compassRound", { n: 5, focus: "t:buildings" });
    check("FTB-1: unreviewed building questions are drafts — with drafts off, Find That Building! serves nothing", fr.ok && fr.questions.length === 0, JSON.stringify(fr).slice(0, 160));
    await signIn(SUPER, SPW);
    check("FTB-1: a building question cannot be approved before the building records it names",
          (await api("adminCompassReview", { qid: fq.id, status: "approved" })).error === "Unable to Approve. Approve the location record this question uses first.");
    const adm = await api("adminCompass");
    const recs = (adm.locations || []).filter((l) => l.kind === "building");
    check("FTB-1: Recognition lists every building record, each unverified until a super admin approves it", recs.length >= 25 && recs.every((l) => l.standing === "unverified"), String(recs.length));
    const lids = [...new Set(fq.ev.concat(nq.ev).map((e) => e.lid))];
    const bulk = await api("adminCompassReviewBulk", { items: lids.map((lid) => ({ lid })).concat([{ qid: fq.id }, { qid: nq.id }]) });
    check("FTB-1: the records, then the two questions, approved in one press", bulk.ok && bulk.refused === 0 && bulk.approved === lids.length + 2, JSON.stringify(bulk).slice(0, 200));
    await signIn(KAI, PW);
    const b0 = await api("compassBoard"), pq0 = await api("peopleQuizBoard");
    check("FTB-2: Find That Building! is a mode of its own on the board (the buildings type)", b0.ok && Array.isArray((b0.types || {}).buildings));
    const usual = await api("compassRound", { n: 5 }), mixed = await api("compassRound", { n: 5, focus: "mix" }), adv = await api("compassRound", { n: 5, focus: "adventure" });
    check("FTB-2: an approved building question is never in a usual round, Mix It Up or an adventure",
          [usual, mixed, adv].every((r) => r.ok && !r.questions.some((q) => L.cpIsBuilding(q.fmt))));
    fr = await api("compassRound", { n: 5, focus: "t:buildings" });
    check("FTB-2: Find That Building! serves exactly the approved building questions", fr.ok && fr.questions.length === 2 && fr.questions.every((q) => BQ.has(q.id)), JSON.stringify((fr.questions || []).map((q) => q.id)));
    const sq = fr.questions.find((q) => q.id === fq.id) || {};
    const names = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-buildings.json"), "utf8")).records;
    const leakTxt = JSON.stringify({ ...sq, prompt: "" });
    check("FTB-2: a find question as served names no building and carries no answer — its footprints are keyed by option, its options are numbered in the order served (AM12-4: never an address)",
          !/"accept"|"explain"|"ev"|"src"/.test(leakTxt) && !Object.values(names).some((r) => leakTxt.includes(r.place) || leakTxt.includes(r.address)) && sq.map && Object.keys(sq.map.fp).length === 4 &&
          (sq.options || []).map((o) => o.text).join("|") === "Building 1|Building 2|Building 3|Building 4", leakTxt.slice(0, 200));
    const s1 = await api("compassSubmit", { aid: "a-bld-00001", rnd: "r-bld-0001", qid: fq.id, picks: fq.accept });
    check("FTB-3: a right find answer is marked by the server and paid from the same allowance", s1.ok && s1.result.full && s1.result.paid && s1.result.points === 10 && s1.result.coins === 3, JSON.stringify(s1.result || s1).slice(0, 200));
    const s2 = await api("compassSubmit", { aid: "a-bld-00002", rnd: "r-bld-0001", qid: fq.id, picks: fq.accept });
    check("FTB-3: the same building found again today is practice — paid once", s2.result.paid === false && s2.result.why === "repeat");
    const wrongPick = nq.options.map((o) => o.id).filter((x) => !nq.accept.includes(x)).slice(0, 1);
    const s3 = await api("compassSubmit", { aid: "a-bld-00003", rnd: "r-bld-0001", qid: nq.id, picks: wrongPick });
    check("FTB-3: a wrong name earns no points and its completion coin", s3.result.paid === true && s3.result.points === 0 && s3.result.coins === 1);
    const b1 = await api("compassBoard"), pq1 = await api("peopleQuizBoard");
    check("FTB-3: building answers move no resource's progress", JSON.stringify(b0.resources.map((r) => [r.rid, r.stage, r.objs, r.due])) === JSON.stringify(b1.resources.map((r) => [r.rid, r.stage, r.objs, r.due])));
    check("FTB-3: …nor anything of Who's That Badger? — its recognition, its names learned, its points",
          JSON.stringify([pq0.learned, pq0.me, pq0.weekly]) === JSON.stringify([pq1.learned, pq1.me, pq1.weekly]));
    check("FTB-3: …and the shared points total rose by exactly what was paid", b1.wallet.points - b0.wallet.points === 10 && b1.wallet.coins - b0.wallet.coins === 4, `${b0.wallet.points}→${b1.wallet.points}, ${b0.wallet.coins}→${b1.wallet.coins}`);
    const hist = await api("myRewards", {});
    check("FTB-3: the ledger names the source as Find That Building!, apart from resource answers",
          hist.ok && (hist.history || []).filter((h) => h.source === "compass-building").length === 2 && !(hist.history || []).some((h) => h.source === "compass"), JSON.stringify((hist.history || []).map((h) => h.source)));
    const res = await api("compassLeaders", { span: "week" }), only = await api("compassLeaders", { span: "week", only: "buildings" });
    check("AM12-4: Find That Building! has its own leaderboard, and Compass's is Compass alone — one shared wallet behind both",
          only.ok && only.leaders.only === "buildings" && only.leaders.top.length === 1 && only.leaders.top[0].email === KAI && only.leaders.top[0].points === 10 &&
          res.ok && res.leaders.only === "resources" && !res.leaders.top.some((r) => r.email === KAI) && res.leaders.top.length > 0, JSON.stringify([only.leaders, res.leaders]).slice(0, 240));
    const pop = await api("leaderboardPop", { tab: "buildings", span: "week" }), popR = await api("leaderboardPop", { tab: "resources", span: "week" });
    check("AM12-4: the leaderboard pop-up has a Buildings tab, and its Resources tab leaves Find That Building! out",
          pop.ok && pop.tab === "buildings" && (pop.top || []).length === 1 && pop.top[0].points === 10 && popR.ok && !(popR.top || []).some((r) => r.me), JSON.stringify(pop).slice(0, 200));

    /* AM12-4 — PIN-DROP, on for members by his answer of 6 Oct 2026: the pin is marked by its distance from the building */
    await signIn(SUPER, SPW);
    const pq = BQ.get("bld-pin-memorial-union");
    const pinBulk = await api("adminCompassReviewBulk", { items: [{ qid: pq.id }] });
    check("AM12-4: a pin question is approved like any other (its record is already approved)", pinBulk.ok && pinBulk.approved === 1, JSON.stringify(pinBulk).slice(0, 160));
    await signIn(KAI, PW);
    const pr = await api("compassRound", { n: 5, focus: "t:pins" });
    const sp = (pr.questions || []).find((q) => q.id === pq.id) || {};
    check("AM12-4: pin-drop serves the map alone — no options, no footprint, nothing that points at the building",
          pr.ok && sp.pick === "pin" && !sp.options && !sp.pin && sp.map && sp.map.home && !sp.map.fp && !/"accept"|"explain"|"ev"|"src"/.test(JSON.stringify(sp)), JSON.stringify(sp).slice(0, 200));
    const fpC = pq.pin.fp.reduce((a, v) => [a[0] + v[0] / pq.pin.fp.length, a[1] + v[1] / pq.pin.fp.length], [0, 0]);
    const on = L.cpPinDistance(pq.pin.fp, fpC[0], fpC[1]) === 0 ? fpC : pq.pin.fp[0];
    const p1 = await api("compassSubmit", { aid: "a-pin-00001", rnd: "r-pin-0001", qid: pq.id, picks: { x: on[0], y: on[1] } });
    check("AM12-4: a pin on the building earns full marks, and the answer is the building's footprint, sent once the pin is in",
          p1.ok && p1.result.full && p1.result.earned === p1.result.max && JSON.stringify((p1.result.accept || {}).fp) === JSON.stringify(pq.pin.fp), JSON.stringify(p1.result || p1).slice(0, 200));
    const reach = L.CP_PIN_REACH[pq.level], far = { x: on[0] + reach * 2, y: on[1] };
    const p2 = await api("compassSubmit", { aid: "a-pin-00002", rnd: "r-pin-0001", qid: pq.id, picks: far });
    /* half the reach below the footprint's lowest point, under its centre: never inside it, and at least that far from it */
    const maxY = Math.max(...pq.pin.fp.map((v) => v[1])), mid = L.cpGradePin(pq, { x: fpC[0], y: maxY + reach / 2 }, 20);
    check(`AM12-4: a pin twice the reach away earns nothing; half the reach away earns part (${mid.earned} of 20, ${mid.mark.dist} m)`,
          p2.ok && p2.result.earned === 0 && !p2.result.full && mid.earned > 0 && mid.earned < 20, JSON.stringify(p2.result || p2).slice(0, 160));
    const p3 = await api("compassSubmit", { aid: "a-pin-00003", rnd: "r-pin-0001", qid: pq.id, picks: ["a"] });
    check("AM12-4: an answer that is not a pin is refused, not marked", p3.ok === false, JSON.stringify(p3).slice(0, 120));

    /* AM12-4 / AM12-10 — the difficulty the player chooses, and every level in a round of either mode */
    await signIn(SUPER, SPW);
    await api("adminCompassSave", { settings: { drafts: "scored" } });
    await signIn(KAI, PW);
    const lvls = {};
    for (const l of ["easy", "medium", "hard"]) lvls[l] = await api("compassRound", { n: 10, focus: "t:buildings", level: l });
    check("AM12-4: Find That Building!'s difficulty serves only that level — easy, medium and hard each",
          ["easy", "medium", "hard"].every((l) => lvls[l].ok && lvls[l].questions.length > 0 && lvls[l].questions.every((q) => q.level === l)),
          JSON.stringify(Object.fromEntries(Object.entries(lvls).map(([l, r]) => [l, (r.questions || []).map((q) => q.level)]))));
    const mixedB = await api("compassRound", { n: 6, focus: "t:buildings" }), mixedP = await api("compassRound", { n: 6, focus: "t:pins" });
    const levelsOf = (r) => [...new Set((r.questions || []).map((q) => q.level))].sort().join(",");
    check(`AM12-10: a round with no difficulty chosen draws every level — map ${levelsOf(mixedB)}, pin ${levelsOf(mixedP)}`,
          levelsOf(mixedB) === "easy,hard,medium" && levelsOf(mixedP) === "easy,hard,medium");
    const quick = await api("compassRound", { n: 5, focus: "t:quick" });
    check(`AM12-10: Compass's Quick Questions draw a mix too (${levelsOf(quick)})`, quick.ok && levelsOf(quick).split(",").length >= 2, levelsOf(quick));

    /* DEC-COMPASS-CRISIS — a question kept out for good is not in the game: approving it is refused in one press and in
       many, and Recognition does not list it */
    await signIn(SUPER, SPW);
    const gone = JSON.parse(fs.readFileSync(path.join(ROOT, "archive/compass-20261016/crisis-questions.json"), "utf8")).questions[0];
    const h1 = await api("adminCompassReview", { qid: gone.id, status: "approved" });
    const h2 = await api("adminCompassReviewBulk", { items: [{ qid: gone.id }] });
    const NOQ = "Unable to Check. That question is not in the game.";
    check("DEC-COMPASS-CRISIS: an archived crisis question is refused approval in one press and in many, as not in the game", h1.ok === false && h1.error === NOQ && h2.ok && h2.refused === 1 && h2.results[0].error === NOQ,
          JSON.stringify([h1, h2]).slice(0, 220));
    const admH = await api("adminCompass");
    check("DEC-COMPASS-CRISIS: Recognition does not list it", admH.ok && !(admH.questions || []).some((q) => q.id === gone.id));
  }

  /* ================================================================ OCM · FIND THAT PLACE! (COMPASS-OFF-CAMPUS-MAP, 15 Nov 2026) */
  {
    await signIn(SUPER, SPW);
    await api("adminSetRewardFeatures", { on: { resourceBoard: true } });
    await api("adminCompassSave", { settings: { drafts: "off" } });
    const REN = "cp-ren@wisc.edu";
    await api("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${REN},Ren Fictional,member,${PW}\n`, apply: true });
    const OQ = new Map(bankFile.questions.filter((q) => L.cpIsOffcampus(q.fmt)).map((q) => [q.id, q]));
    const fq = OQ.get("off-find-wisconsin-state-capitol"), nq = OQ.get("off-name-wisconsin-state-capitol");
    await signIn(REN, PW);
    let fr = await api("compassRound", { n: 5, focus: "t:offcampus" });
    check("OCM-1: unreviewed place questions are drafts — with drafts off, Find That Place! serves nothing", fr.ok && fr.questions.length === 0, JSON.stringify(fr).slice(0, 160));
    await signIn(SUPER, SPW);
    check("OCM-1: a place question cannot be approved before the place records it names",
          (await api("adminCompassReview", { qid: fq.id, status: "approved" })).error === "Unable to Approve. Approve the location record this question uses first.");
    const adm = await api("adminCompass");
    const recs = (adm.locations || []).filter((l) => l.kind === "place");
    check("OCM-1: Recognition lists every place record, each unverified until a super admin approves it", recs.length === 17 && recs.every((l) => l.standing === "unverified"), String(recs.length));
    const lids = [...new Set(fq.ev.concat(nq.ev).map((e) => e.lid))];
    const bulk = await api("adminCompassReviewBulk", { items: lids.map((lid) => ({ lid })).concat([{ qid: fq.id }, { qid: nq.id }]) });
    check("OCM-1: the records, then the two questions, approved in one press", bulk.ok && bulk.refused === 0 && bulk.approved === lids.length + 2, JSON.stringify(bulk).slice(0, 200));
    await signIn(REN, PW);
    const b0 = await api("compassBoard");
    check("OCM-2: Find That Place! is a type of its own on the board (the offcampus type)", b0.ok && Array.isArray((b0.types || {}).offcampus));
    check("OCM-2: the board carries the game's own weekly score, apart from Compass's and Find That Building!'s", b0.score && b0.score.offcampus === 0 && typeof b0.score.week === "number" && typeof b0.score.buildings === "number", JSON.stringify(b0.score));
    const usual = await api("compassRound", { n: 5 }), mixed = await api("compassRound", { n: 5, focus: "mix" }), adv = await api("compassRound", { n: 5, focus: "adventure" });
    check("OCM-2: an approved place question is never in a usual round, Mix It Up or an adventure",
          [usual, mixed, adv].every((r) => r.ok && !r.questions.some((q) => L.cpIsOffcampus(q.fmt))));
    fr = await api("compassRound", { n: 5, focus: "t:offcampus" });
    check("OCM-2: Find That Place! serves exactly the approved place questions", fr.ok && fr.questions.length === 2 && fr.questions.every((q) => OQ.has(q.id)), JSON.stringify((fr.questions || []).map((q) => q.id)));
    const sq = fr.questions.find((q) => q.id === fq.id) || {};
    const places = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/compass-offcampus.json"), "utf8")).records;
    const leakTxt = JSON.stringify({ ...sq, prompt: "" });
    check("OCM-2: a find question as served names no place and carries no answer — its footprints are keyed by option, its options are numbered in the order served",
          !/"accept"|"explain"|"ev"|"src"/.test(leakTxt) && !Object.values(places).some((r) => leakTxt.includes(r.place) || leakTxt.includes(r.address)) && sq.map && Object.keys(sq.map.fp).length === 4 &&
          (sq.options || []).map((o) => o.text).join("|") === "Place 1|Place 2|Place 3|Place 4", leakTxt.slice(0, 200));
    const s1 = await api("compassSubmit", { aid: "a-ocm-00001", rnd: "r-ocm-0001", qid: fq.id, picks: fq.accept });
    check("OCM-3: a right find answer is marked by the server and paid from the same allowance", s1.ok && s1.result.full && s1.result.paid && s1.result.points === 10 && s1.result.coins === 3, JSON.stringify(s1.result || s1).slice(0, 200));
    const s2 = await api("compassSubmit", { aid: "a-ocm-00002", rnd: "r-ocm-0001", qid: fq.id, picks: fq.accept });
    check("OCM-3: the same place found again today is practice — paid once", s2.result.paid === false && s2.result.why === "repeat");
    const wrongPick = nq.options.map((o) => o.id).filter((x) => !nq.accept.includes(x)).slice(0, 1);
    const s3 = await api("compassSubmit", { aid: "a-ocm-00003", rnd: "r-ocm-0001", qid: nq.id, picks: wrongPick });
    check("OCM-3: a wrong name earns no points and its completion coin", s3.result.paid === true && s3.result.points === 0 && s3.result.coins === 1);
    const b1 = await api("compassBoard");
    check("OCM-3: place answers move no resource's progress", JSON.stringify(b0.resources.map((r) => [r.rid, r.stage, r.objs, r.due])) === JSON.stringify(b1.resources.map((r) => [r.rid, r.stage, r.objs, r.due])));
    check("OCM-3: …and the shared points total rose by exactly what was paid, counted in the game's own weekly score", b1.wallet.points - b0.wallet.points === 10 && b1.wallet.coins - b0.wallet.coins === 4 && b1.score.offcampus - b0.score.offcampus === 10 && b1.score.week === b0.score.week, `${b0.wallet.points}→${b1.wallet.points}, ${b0.wallet.coins}→${b1.wallet.coins}`);
    const hist = await api("myRewards", {});
    check("OCM-3: the ledger names the source as Find That Place!, apart from resource and building answers",
          hist.ok && (hist.history || []).filter((h) => h.source === "compass-offcampus").length === 2 && !(hist.history || []).some((h) => h.source === "compass" || h.source === "compass-building"), JSON.stringify((hist.history || []).map((h) => h.source)));
    const res = await api("compassLeaders", { span: "week" }), only = await api("compassLeaders", { span: "week", only: "offcampus" });
    check("OCM-3: Find That Place! has its own leaderboard, and Compass's leaves it out — one shared wallet behind all three games",
          only.ok && only.leaders.only === "offcampus" && only.leaders.top.length === 1 && only.leaders.top[0].email === REN && only.leaders.top[0].points === 10 &&
          res.ok && res.leaders.only === "resources" && !res.leaders.top.some((r) => r.email === REN), JSON.stringify([only.leaders, res.leaders]).slice(0, 240));
    const pop = await api("leaderboardPop", { tab: "buildings", span: "week" }), popR = await api("leaderboardPop", { tab: "resources", span: "week" }), popOld = await api("leaderboardPop", { tab: "offcampus", span: "week" });
    check("OCM-3: the leaderboard pop-up's Buildings tab carries Find That Place! points since the merge (24 November 2026), its Resources tab leaves them out, and the old Off Campus tab is no board of its own",
          pop.ok && pop.tab === "buildings" && (pop.top || []).some((r) => r.me && r.points === 10) && popR.ok && !(popR.top || []).some((r) => r.me) && popOld.ok && popOld.tab === "combined", JSON.stringify(pop).slice(0, 200));

    /* Pin Drop on the widened map: the pin is marked by its distance from the place */
    await signIn(SUPER, SPW);
    const pq = OQ.get("off-pin-wisconsin-state-capitol");
    const pinBulk = await api("adminCompassReviewBulk", { items: [{ qid: pq.id }] });
    check("OCM-2: a pin question is approved like any other (its record is already approved)", pinBulk.ok && pinBulk.approved === 1, JSON.stringify(pinBulk).slice(0, 160));
    await signIn(REN, PW);
    const bP = await api("compassBoard");
    check("OCM-2: …and its Pin Drop is a type of its own once a pin question is approved", bP.ok && Array.isArray((bP.types || {}).offpins));
    const pr = await api("compassRound", { n: 5, focus: "t:offpins" });
    const sp = (pr.questions || []).find((q) => q.id === pq.id) || {};
    check("OCM-2: pin-drop serves the map alone — no options, no footprint, nothing that points at the place",
          pr.ok && sp.pick === "pin" && !sp.options && !sp.pin && sp.map && sp.map.home && !sp.map.fp && !/"accept"|"explain"|"ev"|"src"/.test(JSON.stringify(sp)), JSON.stringify(sp).slice(0, 200));
    const rec = places[pq.pairs[0][0]];
    const p1 = await api("compassSubmit", { aid: "a-ocp-00001", rnd: "r-ocp-0001", qid: pq.id, picks: { x: rec.point[0], y: rec.point[1] } });
    check("OCM-2: a pin on the place earns full marks, and the answer is the place's footprint, sent once the pin is in",
          p1.ok && p1.result.full && p1.result.earned === p1.result.max && JSON.stringify((p1.result.accept || {}).fp) === JSON.stringify(pq.pin.fp), JSON.stringify(p1.result || p1).slice(0, 200));
    const reach = L.CP_PIN_REACH[pq.level], fpC = pq.pin.fp.reduce((a, v) => [a[0] + v[0] / pq.pin.fp.length, a[1] + v[1] / pq.pin.fp.length], [0, 0]);
    const on = L.cpPinDistance(pq.pin.fp, fpC[0], fpC[1]) === 0 ? fpC : pq.pin.fp[0];
    const p2 = await api("compassSubmit", { aid: "a-ocp-00002", rnd: "r-ocp-0001", qid: pq.id, picks: { x: on[0] + reach * 2, y: on[1] } });
    const maxY = Math.max(...pq.pin.fp.map((v) => v[1])), mid = L.cpGradePin(pq, { x: fpC[0], y: maxY + reach / 2 }, L.CP_DEFAULTS.points[pq.level]);
    check(`OCM-2: a pin twice the reach away earns nothing; half the reach away earns part (${mid.earned} of ${L.CP_DEFAULTS.points[pq.level]}, ${mid.mark.dist} m)`,
          p2.ok && p2.result.earned === 0 && !p2.result.full && mid.earned > 0 && mid.earned < L.CP_DEFAULTS.points[pq.level], JSON.stringify(p2.result || p2).slice(0, 160));
    const p3 = await api("compassSubmit", { aid: "a-ocp-00003", rnd: "r-ocp-0001", qid: pq.id, picks: ["a"] });
    check("OCM-2: an answer that is not a pin is refused, not marked", p3.ok === false, JSON.stringify(p3).slice(0, 120));

    /* The difficulty the player chooses, and every level in a round of either mode */
    await signIn(SUPER, SPW);
    await api("adminCompassSave", { settings: { drafts: "scored" } });
    await signIn(REN, PW);
    const lvls = {}, lvlsP = {};
    for (const l of ["easy", "medium", "hard"]) { lvls[l] = await api("compassRound", { n: 10, focus: "t:offcampus", level: l }); lvlsP[l] = await api("compassRound", { n: 10, focus: "t:offpins", level: l }); }
    check("OCM-2: Find That Place!'s difficulty serves only that level, in both modes — easy, medium and hard each",
          ["easy", "medium", "hard"].every((l) => lvls[l].ok && lvls[l].questions.length > 0 && lvls[l].questions.every((q) => q.level === l) && lvlsP[l].ok && lvlsP[l].questions.length > 0 && lvlsP[l].questions.every((q) => q.level === l)),
          JSON.stringify(Object.fromEntries(Object.entries(lvls).map(([l, r]) => [l, (r.questions || []).map((q) => q.level)]))));
    const seenM = new Set(), seenP = new Set();
    for (let k = 0; k < 8 && (seenM.size < 3 || seenP.size < 3); k++) {
      if (seenM.size < 3) (await api("compassRound", { n: 10, focus: "t:offcampus" })).questions.forEach((q) => seenM.add(q.level));
      if (seenP.size < 3) (await api("compassRound", { n: 10, focus: "t:offpins" })).questions.forEach((q) => seenP.add(q.level));
    }
    check(`OCM-2: a round with no difficulty chosen draws every level — map ${[...seenM].sort().join(",")}, pin ${[...seenP].sort().join(",")}`,
          seenM.size === 3 && seenP.size === 3);
  }

  jar = "";
  check("signed out, nothing answers", (await api("compassBoard")).ok !== true && (await api("compassRound")).ok !== true);
}

console.log(`\n${pass} passed, ${fail} failed`);
