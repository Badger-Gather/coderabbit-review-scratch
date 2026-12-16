/* compass.mjs — BADGER COMPASS: the rules of the resource-learning game. Staged 4 October 2026.
 *
 * WHAT HE ASKED FOR (the Badger Compass master prompt, 4 Oct 2026). A game, beside Who's That
 * Badger?, that helps members recognise a student's need, pick a suitable resource, know where and
 * how to reach it and say a useful next step — "you don't need every resource for every situation".
 * It shares the one points total and coin wallet, keeps its own leaderboard, never punishes not
 * knowing a resource, and never treats what somebody said about themselves as proof of anything.
 *
 * EVERYTHING HERE IS PURE except compassSettings()/saveCompassSettings(), so the Mock in
 * repo/assets/js/app.js carries a twin of each function (the `cp…M` names) and
 * ops/suite_compass.mjs runs both over the same inputs.
 *
 * THREE THINGS THE DATA MODEL KEEPS APART, and every reader below respects it:
 *   familiarity        what the member SAID ("New to me" … "Could help someone find it") — routes
 *                      the first question, proves nothing, pays nothing;
 *   learning progress  what their ANSWERS show, objective by objective (purpose, fit, access, …);
 *   game score         the points this game paid, which is all a leaderboard ever reads.
 */

import { kvGet, kvSet } from "./store.mjs";

/* The objectives a question can assess. A resource is "recognised" on purpose and "applied" on
   fit or access; nothing about one objective is inferred from another. */
export const CP_OBJECTIVES = ["purpose", "fit", "access", "place", "audience", "check", "wording"];
export const CP_APPLY = ["fit", "access"];
export const CP_FAMILIAR = ["new", "heard", "know", "help", "skip"];
export const CP_EXPERIENCE = ["looked", "shared", "contacted", "used", "none", "private"];
/* "None of these" and "Prefer not to say" stand alone; the four acts can be combined. */
export const CP_EXP_ALONE = ["none", "private"];

/* HIS STARTING SETTINGS — recommended defaults from the brief, every one adjustable, none of them a
   university requirement. `drafts` decides what an unreviewed question may do: "off" (not shown),
   "practice" (shown, never paid) or "scored" (paid — for a staging rehearsal only). */
export const CP_DEFAULTS = {
  points: { easy: 10, medium: 20, hard: 30 },
  coins: { answer: 1, full: 2, round: 5, roundsPerDay: 2 },
  /* RAISED FROM 20 TO 200, the setting's ceiling, 7 Oct 2026 — his ruling: "they should earn points and nothing should be
     blocking them except for obvious abuse". At 20 the live site had refused 27 right answers from members still playing.
     The guard against farming is the pair rule (a resource and skill pays once a day) and the look-back window, not this
     count; a super admin can still set a lower one in Recognition. Twin: CP_DEFAULTS_M in repo/assets/js/app.js. */
  dayCap: 200,
  roundSize: 5,
  intervals: [1, 3, 7, 21],
  retainHours: 24,
  minGroup: 10,
  drafts: "off",
  /* THE ROUND'S MIX (AM6-5, his resume of 5 Oct 2026, §5; master prompt §13 "familiar/new/review mix"): how many of a
     round's questions are on resources the member says they know, on resources new to them, and reviews that are due.
     It always adds up to roundSize; a stored mix that does not is read as the default for that size (cpMixFor). */
  mix: { familiar: 2, fresh: 2, review: 1 },
  /* THE LOOK-BACK WINDOW (AM8-4, amendment 8): inside the member's last `rounds` rounds and last `days` days, a question,
     its scenario, its resources and its set of wrong answers are not served again. One day is the rule members already
     had (nothing answered in the last day comes back); three rounds stops a resource from returning in the next rounds
     of a long sitting, and is the most a five-question round's worth of a narrow mode can give up without running dry. */
  lookback: { rounds: 3, days: 1 },
  /* THE MODE FEATURED AS "THIS WEEK" (BC-07, master prompt §12): "none", "rotate" (a week each, in CP_MODES order), or
     one mode. None until a super admin chooses: a featured mode changes what members are offered first. */
  featured: "none",
  /* SUPPORT TOGETHER's shared goal: learning checks completed by everyone this week (master prompt §12). */
  goal: 100,
};
/* THE MODES (BC-07, master prompt §12; the supplement's §6 themed weeks folded in). Each is a SELECTION RULE over the bank's
   own formats — no second bank. A round takes one question from each stage in turn, so no format repeats while another
   has content. The supplement's weeks are the same rules under the master prompt's names: Connection Week is Campus
   Connections, Referral Relay is Resource Relay, Resource Detective Week is Source Sleuth; Campus Quest is its own. */
export const CP_MODES = ["start", "relay", "connections", "sleuth", "openbook", "refresh", "together", "quest"];
export const CP_MODE_FMTS = {
  start: [["need-resource", "choose-all"], ["referral"], ["audience"]],
  relay: [["need-resource", "choose-all"], ["resource-access", "channel"], ["order", "referral", "route"]],
  connections: [["pairs"], ["sort"], ["connect"]],
  sleuth: [["detective"], ["missing"], ["sleuth"], ["check"]],
  openbook: [["route"], ["referral"], ["connect"], ["sleuth"]],
  quest: [["place", "place-reverse"], ["channel"], ["sort"], ["resource-access"]],
};
/* THE ACTIVITY TYPES a member can switch off in Settings (BC-12.14: "Let members choose activity types in Settings").
   A resource's first question — what it is for — is never switched off: a new resource is met that way. */
export const CP_TYPES = {
  quick: ["name-purpose", "need-resource", "resource-access", "channel", "audience", "choose-all", "check", "wording", "sleuth", "connect"],
  map: ["place", "place-reverse"], match: ["pairs"], sort: ["sort"], order: ["order"], referral: ["referral"],
  route: ["route"], missing: ["missing"], detective: ["detective"],
  /* FIND THAT BUILDING! (FTB-1..3, his addendum of 4 October 2026, §7) — a campus-knowledge mode, `t:buildings`, written
     from repo/modules/compass-buildings.json by ops/compass_buildings.mjs. It is served in its own mode only (cpIsBuilding,
     below): never inside a usual round, Mix It Up, an adventure or a themed week, because a building is not a resource. */
  /* AM12-4, 6 Oct 2026: Find That Building! is its own game. Its map questions are `t:buildings` (find the building, name
     the highlighted one) and its pin-drop is `t:pins` (on for members by his answer of the same day); the address and alias
     formats are archived (archive/compass-20261006/) — nothing pairs a street address with a name */
  buildings: ["building-find", "building-name"],
  pins: ["building-pin"],
  /* FIND THAT PLACE! (COMPASS-OFF-CAMPUS-MAP, 15 November 2026, from Issue Report 6 of 26 October 2026) — the
     off-campus twin of Find That Building!: a Madison map game written from repo/modules/compass-offcampus.json
     by ops/compass_offcampus.mjs. Served in its own modes only (cpIsOffcampus, below), for the same reason as
     the buildings: a place off campus is not a resource question. Its find and name questions are `t:offcampus`;
     its pin-drop is `t:offpins`. */
  offcampus: ["offcampus-find", "offcampus-name"],
  offpins: ["offcampus-pin"],
};
/** A Find That Building! question: no resources, its own objective, its own ledger source, and only in its own game's modes. */
export const cpIsBuilding = (fmt) => String(fmt || "").startsWith("building-");
/** The two modes Find That Building! plays in, and only those: a building question is never served anywhere else. */
export const CP_FTB_MODES = ["t:buildings", "t:pins"];
/** A Find That Place! question: off-campus places, its own objective, its own ledger source, only in its own game's modes. */
export const cpIsOffcampus = (fmt) => String(fmt || "").startsWith("offcampus-");
/** The two modes Find That Place! plays in, and only those: an off-campus question is never served anywhere else. */
export const CP_OCM_MODES = ["t:offcampus", "t:offpins"];
export function cpTypeOf(fmt) {
  for (const [k, list] of Object.entries(CP_TYPES)) if (list.includes(fmt)) return k;
  return "quick";
}
/* EVERY MODE A CHOICE OF ITS OWN (AM8-1, amendment 8, 5 Oct 2026): each activity type is also a mode, `t:<type>`, so Pin
   the Place, Connect the Dots, Sort the Support and the rest are each choosable directly rather than reachable only inside
   a mixed round. `mix` is Mix It Up (AM8-2). */
export const CP_TYPE_MODES = Object.keys(CP_TYPES).map((t) => "t:" + t);
export const cpIsMode = (m) => m === "mix" || CP_MODES.includes(m) || CP_TYPE_MODES.includes(m);
/** MIX IT UP's order for a round of `n` (AM8-2): round robin over the eligible types, starting after the type the member
    played last, so no type comes twice in a row while another is eligible — within a round and across rounds — and the
    types are spread evenly. */
export function cpMixOrder(types, lastType, n) {
  const list = (types || []).slice();
  if (!list.length) return [];
  const at = list.indexOf(lastType);
  const start = at === -1 ? 0 : (at + 1) % list.length;
  return Array.from({ length: Math.max(0, n) }, (_, i) => list[(start + i) % list.length]);
}
/** Whether a round of `got` questions, asked for `n` in `focus`, is SHORT (AM8-2, AM8-4): where the pool ran out — an activity
 *  type, Mix It Up, a list mode, or the usual round once everything outside the look-back window is used. Adventure and
 *  Resource Relay have a fixed shape and Review is as long as what is due, so none of those is ever "short". */
export const cpShortOf = (focus, got, n) => got < n && (focus === "" || focus === "new" || String(focus || "").startsWith("t:") || focus === "mix" || (!!CP_MODE_FMTS[focus] && focus !== "relay"));
/* ---------- AM8-4 · LESS REPETITION ----------
   Read from the member's own attempts, which the game already keeps — nothing new is recorded, and nothing about what was
   only shown. `cpWindowOf` says what is inside the look-back window; the picker leaves those out; `cpRoundSlots` and
   `cpPlaceOptions` put each single-answer question's right answer in a balanced, unpatterned place. */
/** A question's set of wrong answers, as text: two questions with the same key would show the same distractors. */
export function cpDistractorKey(q) {
  /* AM12-4 — a find question's wrong answers are other buildings' footprints, named on screen by their number alone, so
     its key is those buildings: the shared words "Building 2 / 3 / 4" made every find question one distractor set, and the
     picker served one a round and none for days after */
  if (q && q.fmt === "building-find") { const own = q.pairs && q.pairs[0] && q.pairs[0][0]; return (q.ev || []).map((e) => e.lid).filter((x) => x && x !== own).sort().join("|"); }
  /* The same for an off-campus find question: its wrong answers are other places' footprints, named by number alone */
  if (q && q.fmt === "offcampus-find") { const own = q.pairs && q.pairs[0] && q.pairs[0][0]; return (q.ev || []).map((e) => e.lid).filter((x) => x && x !== own).sort().join("|"); }
  if (!q || !Array.isArray(q.options) || !(q.pick === "one" || q.pick === "all")) return "";
  const acc = new Set(q.accept || []);
  return q.options.filter((o) => !acc.has(o.id)).map((o) => String(o.text || "").replace(/\s+/g, " ").trim().toLowerCase()).sort().join("|");
}
/** What is inside the window: the questions, scenarios, resources and distractor sets of every answer in the member's last
 *  `rounds` rounds or last `days` days (a Second Look is the same question again and adds nothing), and the resources of
 *  their most recent round, which a due review waits out. `byId(qid)` gives the bank question. Sorted arrays. */
export function cpWindowOf(atts, nowMs, lookback, byId) {
  const lb = lookback || CP_DEFAULTS.lookback;
  const since = lb.days > 0 ? nowMs - lb.days * 86400000 : Infinity;
  const order = [];
  for (let i = (atts || []).length - 1; i >= 0; i--) { const r = atts[i].rnd; if (r && !order.includes(r)) order.push(r); }
  const inRounds = new Set(order.slice(0, Math.max(0, lb.rounds))), last = order[0] || "";
  const qids = new Set(), scns = new Set(), rids = new Set(), dsets = new Set(), lastRids = new Set();
  for (const a of atts || []) {
    if (a.retry) continue;
    if (!(Date.parse(a.at) >= since || (a.rnd && inRounds.has(a.rnd)))) continue;
    qids.add(a.qid); if (a.scn) scns.add(a.scn);
    (a.rids || []).forEach((r) => rids.add(r));
    const dk = cpDistractorKey(byId ? byId(a.qid) : null); if (dk) dsets.add(dk);
    if (a.rnd && a.rnd === last) (a.rids || []).forEach((r) => lastRids.add(r));
  }
  const arr = (x) => [...x].sort();
  return { qids: arr(qids), scns: arr(scns), rids: arr(rids), dsets: arr(dsets), lastRids: arr(lastRids) };
}
/** A list in an order fixed by `salt`: the same order for the same salt, different for another. */
export function cpSeeded(list, salt, keyOf) {
  const k = keyOf || ((x) => String(x));
  return list.slice().sort((a, b) => { const x = cpFnv(salt + "|" + k(a)), y = cpFnv(salt + "|" + k(b)); return x < y ? -1 : x > y ? 1 : 0; });
}
/** Where the right answers of single-answer questions go, continuing across rounds: the member's `start`-th such question
 *  onward, each block of four taking every position once in an order salted by member and block — so each block covers
 *  every position, no position is favoured over many rounds, and the order is not one a member could learn. */
export function cpRoundSlots(n, salt, start = 0) {
  const out = [];
  for (let j = start; j < start + n; j++) out.push(cpSeeded([0, 1, 2, 3], salt + ":" + Math.floor(j / 4))[j % 4]);
  return out;
}
/** The options in the order shown: a single right answer at `slot` (wrapped to the number of options), the rest in a
 *  salted order; a question with several right answers is simply put in a salted order. Marking is by id, so the order
 *  changes nothing about what is right. */
export function cpPlaceOptions(options, accept, slot, salt) {
  const acc = new Set(accept || []), right = options.filter((o) => acc.has(o.id));
  if (right.length !== 1) return cpSeeded(options, salt, (o) => o.id);
  const out = cpSeeded(options.filter((o) => !acc.has(o.id)), salt, (o) => o.id);
  out.splice(((slot % options.length) + options.length) % options.length, 0, right[0]);
  return out;
}
/** The member's switched-off types, read from their `cpOff` preference: known ids only. */
export function cpOffOf(raw) {
  return String(raw || "").split(",").map((x) => x.trim()).filter((x, i, a) => x && Object.prototype.hasOwnProperty.call(CP_TYPES, x) && a.indexOf(x) === i);
}
/** The mode featured in the week starting `weekStart` (YYYY-MM-DD), or "" when none is. */
export function cpFeaturedOf(st, weekStart) {
  const f = st && st.featured;
  if (CP_MODES.includes(f)) return f;
  if (f !== "rotate") return "";
  const days = Math.floor(Date.parse(String(weekStart) + "T12:00:00Z") / 86400000);
  return Number.isFinite(days) ? CP_MODES[Math.floor(days / 7) % CP_MODES.length] : "";
}
/** The default mix for a round of n: a fifth reviews (at least one), the rest split between known and new. */
export function cpMixFor(n) {
  const review = Math.max(1, Math.round(n * 0.2)), familiar = Math.round((n - review) / 2);
  return { familiar, fresh: n - review - familiar, review };
}
const int = (v, lo, hi, d) => {
  const n = Math.trunc(Number(v));
  return v !== "" && v !== null && v !== undefined && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
/** The stored settings, every value bounded, every missing value its default. */
export function cpSettingsOf(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const rp = r.points || {}, rc = r.coins || {}, D = CP_DEFAULTS;
  const points = { easy: int(rp.easy, 0, 200, D.points.easy), medium: int(rp.medium, 0, 200, D.points.medium), hard: int(rp.hard, 0, 200, D.points.hard) };
  const coins = { answer: int(rc.answer, 0, 50, D.coins.answer), full: int(rc.full, 0, 50, D.coins.full),
                  round: int(rc.round, 0, 100, D.coins.round), roundsPerDay: int(rc.roundsPerDay, 0, 10, D.coins.roundsPerDay) };
  let iv = Array.isArray(r.intervals) ? r.intervals.map((x) => int(x, 1, 365, 0)).filter((x) => x > 0).slice(0, 8) : [];
  iv = iv.filter((x, i) => i === 0 || x > iv[i - 1]);
  if (!iv.length) iv = D.intervals.slice();
  const roundSize = int(r.roundSize, 3, 10, D.roundSize), rm = r.mix && typeof r.mix === "object" ? r.mix : {};
  let mix = { familiar: int(rm.familiar, 0, 10, -1), fresh: int(rm.fresh, 0, 10, -1), review: int(rm.review, 0, 10, -1) };
  if (mix.familiar < 0 || mix.fresh < 0 || mix.review < 0 || mix.familiar + mix.fresh + mix.review !== roundSize) mix = cpMixFor(roundSize);
  return {
    points, coins,
    dayCap: int(r.dayCap, 0, 200, D.dayCap),
    roundSize,
    mix,
    intervals: iv,
    retainHours: int(r.retainHours, 1, 24 * 30, D.retainHours),
    minGroup: int(r.minGroup, 5, 100, D.minGroup),
    drafts: ["off", "practice", "scored"].includes(r.drafts) ? r.drafts : D.drafts,
    featured: r.featured === "rotate" || r.featured === "none" || CP_MODES.includes(r.featured) ? r.featured : D.featured,
    goal: int(r.goal, 10, 10000, D.goal),
    lookback: { rounds: int((r.lookback || {}).rounds, 0, 20, D.lookback.rounds), days: int((r.lookback || {}).days, 0, 30, D.lookback.days) },
  };
}
/* Its own key, NOT a field of reward_settings: saveRewardSettings() rebuilds that row from its own
   fields and would silently drop anything else stored beside them. */
export async function compassSettings() { return cpSettingsOf(await kvGet("compass_settings", {})); }
export async function saveCompassSettings(body) {
  const cur = cpSettingsOf(await kvGet("compass_settings", {}));
  const inc = body && typeof body === "object" ? body : {};
  const next = cpSettingsOf({ ...cur, ...inc, points: { ...cur.points, ...(inc.points || {}) }, coins: { ...cur.coins, ...(inc.coins || {}) },
                             lookback: { ...cur.lookback, ...(inc.lookback || {}) } });
  await kvSet("compass_settings", next);
  return next;
}

/* ---------- WHETHER A QUESTION STILL STANDS ----------
   A question is authored against named fields of named resources (`ev`), and stamped with a hash
   of those fields when it is written (`src`). The live catalog is the site's own: the saved
   override when there is one, otherwise the shipped file. A resource that is hidden or gone, or
   whose evidence fields no longer hash to the stamp, withdraws the question — the member is never
   scored on a fact the catalog no longer states. */
export function cpFnv(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ("0000000" + h.toString(16)).slice(-8);
}
const normField = (v) => (Array.isArray(v) ? v.join(";") : v == null ? "" : String(v)).replace(/\s+/g, " ").trim();
export function cpEvHash(item, fields) {
  return cpFnv(JSON.stringify((fields || []).map((f) => [f, normField(item && item[f])])));
}
/** The hash a question's whole evidence has against a catalog (a Map or object of id → item). */
/* An evidence line names catalog fields of a resource ({ rid, f }) or fields of a reviewed location
   record ({ lid, f }, compass-locations.json) — a map question rests on both: the catalog says what
   the service is, the location record says where it is actually offered. */
export function cpSrcOf(q, byId, locs) {
  const get = (id) => (byId instanceof Map ? byId.get(id) : byId[id]);
  const loc = (id) => (locs && Object.prototype.hasOwnProperty.call(locs, id) ? locs[id] : null);
  return cpFnv((q.ev || []).map((e) => (e.lid ? "@" + e.lid + ":" + cpEvHash(loc(e.lid), e.f) : e.rid + ":" + cpEvHash(get(e.rid), e.f))).join("|"));
}
/** "ok" · "missing" · "hidden" · "changed" · "unstamped". */
export function cpQuestionState(q, byId, locs) {
  const get = (id) => (byId instanceof Map ? byId.get(id) : byId[id]);
  if (!q.src) return "unstamped";
  for (const rid of q.rids || []) {
    const it = get(rid);
    if (!it) return "missing";
    if (it.hidden) return "hidden";
  }
  for (const e of q.ev || []) if (e.lid && !(locs && Object.prototype.hasOwnProperty.call(locs, e.lid))) return "missing";
  return cpSrcOf(q, byId, locs) === q.src ? "ok" : "changed";
}
/** "approved" only while the approval was given to this exact evidence; "withdrawn"; else "draft". */
/* AN APPROVAL IS GIVEN TO A VERSION (BC-14, his answer of 5 October 2026, §2: "Any change to an approved question's
   wording … returns it to draft until a super admin approves it again"). It holds while the evidence still hashes to
   its stamp (`src`, as before) AND the question is still the version that was approved (`v`). An approval given before
   versions were recorded carries none and stands for version 1 — the version every question had then. A wording change
   raises `v` (ops/compass_stamp.mjs, from cpWordingOf), so the old approval reads as draft by itself. */
export function cpReviewOf(q, review) {
  const r = review && review[q.id];
  if (r && r.status === "withdrawn") return "withdrawn";
  if (r && r.status === "approved" && r.src === q.src && (Number(r.v) || 1) === (Number(q.v) || 1)) return "approved";
  return "draft";
}
/* A QUESTION'S WORDING, as one hash (BC-14): everything a member reads or is marked against — the prompt, the help, the
   options and their parts, every card, the accepted answers, the explanation, the format's own shape — and nothing
   that is only bookkeeping: its id, review status, version, stamps, evidence links and scenario id. Keys are sorted at
   every level, so the hash is the content's, not the file's layout. */
const NOT_WORDING = ["id", "status", "v", "src", "wh", "ev", "scn"];
const stableOf = (v) => (Array.isArray(v) ? "[" + v.map(stableOf).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stableOf(v[k])).join(",") + "}"
  : JSON.stringify(v === undefined ? null : v));
export function cpWordingOf(q) {
  const o = {};
  for (const k of Object.keys(q || {}).sort()) if (!NOT_WORDING.includes(k)) o[k] = q[k];
  return cpFnv(stableOf(o));
}

/* ---------- MARKING ----------
   `picks` is a list of option ids for "one" and "all", and { partId: optionId } for "parts".
   Returns null for a malformed answer (an option the question does not have, the wrong number of
   picks) — the server refuses it rather than scoring it.
     one    full marks or nothing.
     all    each right pick earns its share; each wrong pick cancels one right pick; never below
            zero; and picking every option earns nothing, so "select everything" is never a
            strategy. The prompt always says "Choose all that fit".
     parts  each row earns its share.
   `earned` is rounded to whole points; `full` is every right option and nothing else. */
export function cpGrade(q, picks, max) {
  const M = Math.max(0, Math.trunc(Number(max) || 0));
  if (q.pick === "parts") {
    const parts = q.parts || [];
    if (!picks || typeof picks !== "object" || Array.isArray(picks)) return null;
    let right = 0;
    const mark = {};
    for (const p of parts) {
      const v = picks[p.id];
      if (!p.options.some((o) => o.id === v)) return null;
      const ok = p.accept.includes(v);
      if (ok) right++;
      mark[p.id] = { pick: v, accept: p.accept.slice(), ok };
    }
    const full = right === parts.length;
    return { earned: parts.length ? Math.round((M * right) / parts.length) : 0, max: M, full, mark };
  }
  if (q.pick === "pairs") return cpGradePairs(q, picks, M);
  if (q.pick === "combo") return cpGradeCombo(q, picks, M);
  if (q.pick === "order") return cpGradeOrder(q, picks, M);
  if (q.pick === "route") return cpGradeRoute(q, picks, M);
  if (q.pick === "pin") return cpGradePin(q, picks, M);
  if (!Array.isArray(picks)) return null;
  const ids = (q.options || []).map((o) => o.id);
  const uniq = [...new Set(picks.map(String))];
  if (uniq.length !== picks.length || uniq.some((x) => !ids.includes(x))) return null;
  const acc = q.accept || [];
  if (q.pick === "one") {
    if (uniq.length !== 1) return null;
    const full = acc.includes(uniq[0]);
    return { earned: full ? M : 0, max: M, full, mark: { picks: uniq, accept: acc.slice() } };
  }
  if (!uniq.length) return null;
  const right = uniq.filter((x) => acc.includes(x)).length;
  const wrong = uniq.length - right;
  const everything = uniq.length === ids.length && ids.length > acc.length;
  const credit = everything ? 0 : Math.max(0, right - wrong) / Math.max(1, acc.length);
  const full = right === acc.length && wrong === 0;
  return { earned: Math.round(M * credit), max: M, full, mark: { picks: uniq, accept: acc.slice() } };
}
/* FIND THAT BUILDING!'S PIN (AM12-4, his answer of 6 Oct 2026: pin-drop is on for members). `picks` is the pin, { x, y }, in
   the campus map's metres (one SVG unit is one metre, repo/modules/campus-map.json). Inside the building's footprint is
   0 m; full marks within CP_PIN_SNAP metres of it; then the credit falls in a straight line to nothing at the level's
   reach (CP_PIN_REACH), never below zero. The mark carries the footprint, the pin and the distance, so the player sees
   where the building is after every guess; the footprint is in `q.pin`, which publicQ never sends before Check. A pin
   more than CP_PIN_FAR metres from the question's own frame is not an answer. Twin: cpGradePinM in repo/assets/js/app.js;
   ops/suite_compass.mjs runs both over the same pins. */
export const CP_PIN_SNAP = 15;
export const CP_PIN_REACH = { easy: 150, medium: 250, hard: 400 };
export const CP_PIN_FAR = 3000;
export function cpPinDistance(fp, x, y) {
  let inside = false, best = Infinity;
  for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) {
    const [xi, yi] = fp[i], [xj, yj] = fp[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(x - xi - t * dx, y - yi - t * dy));
  }
  return inside ? 0 : best;
}
export function cpGradePin(q, picks, M) {
  if (!picks || typeof picks !== "object" || Array.isArray(picks)) return null;
  if (typeof picks.x !== "number" || typeof picks.y !== "number" || !Number.isFinite(picks.x) || !Number.isFinite(picks.y)) return null;
  const x = picks.x, y = picks.y, fp = q.pin && q.pin.fp, home = q.map && q.map.home;
  if (!Array.isArray(fp) || fp.length < 3) return null;
  if (home && Math.hypot(x - (home.x + home.w / 2), y - (home.y + home.h / 2)) > CP_PIN_FAR) return null;
  const d = Math.round(cpPinDistance(fp, x, y)), reach = CP_PIN_REACH[q.level] || CP_PIN_REACH.medium;
  const credit = d <= CP_PIN_SNAP ? 1 : Math.max(0, 1 - (d - CP_PIN_SNAP) / (reach - CP_PIN_SNAP));
  return { earned: Math.round(M * credit), max: M, full: d <= CP_PIN_SNAP,
           mark: { pin: [Math.round(x * 10) / 10, Math.round(y * 10) / 10], fp, dist: d, reach } };
}
/* CONNECT THE DOTS and SORT THE SUPPORT — `picks` is a list of [leftId, rightId] links. The
   relationships are scored, never the drawing: each right link earns its share, each wrong link
   cancels one right one, never below zero, and linking every card to every card earns nothing.
   `rule: "one"` (One match each) refuses an answer that links a card twice; `rule: "many"` (Some
   have several matches) allows it. */
export function cpGradePairs(q, picks, M) {
  if (!Array.isArray(picks) || !picks.length) return null;
  const L = (q.left || []).map((o) => o.id), R = (q.right || []).map((o) => o.id);
  const seen = new Set(), usedL = new Set(), usedR = new Set();
  for (const p of picks) {
    if (!Array.isArray(p) || p.length !== 2 || !L.includes(String(p[0])) || !R.includes(String(p[1]))) return null;
    const k = p[0] + ">" + p[1];
    if (seen.has(k)) return null;
    seen.add(k);
    if (q.rule === "one") { if (usedL.has(p[0]) || usedR.has(p[1])) return null; usedL.add(p[0]); usedR.add(p[1]); }
  }
  const acc = new Set((q.accept || []).map((p) => p[0] + ">" + p[1]));
  const right = [...seen].filter((k) => acc.has(k)).length, wrong = seen.size - right;
  const everything = seen.size >= L.length * R.length && acc.size < L.length * R.length;
  const credit = everything ? 0 : Math.max(0, right - wrong) / Math.max(1, acc.size);
  return { earned: Math.round(M * credit), max: M, full: right === acc.size && wrong === 0,
           mark: { picks: [...seen].map((k) => k.split(">")), accept: [...acc].map((k) => k.split(">")) } };
}
/* BUILD A REFERRAL (BC-12.8) — `picks` is { who, step }: who can help, and a first step. Judged on the two
   things his brief names, half the marks each: SUITABILITY (the resource is one that fits the need, `fit`) and A
   USEFUL NEXT STEP (the step is a valid one for THAT resource — `accept` lists every valid [who, step] pair, so
   different valid referrals all earn full marks). A referral to a resource that does not fit has no useful next
   step for this need, so it earns nothing; a good resource with another resource's step earns the first half. */
export function cpGradeCombo(q, picks, M) {
  if (!picks || typeof picks !== "object" || Array.isArray(picks)) return null;
  const W = (q.who || []).map((o) => o.id), S = (q.steps || []).map((o) => o.id);
  const w = String(picks.who || ""), s = String(picks.step || "");
  if (!W.includes(w) || !S.includes(s)) return null;
  const fit = (q.fit || []).includes(w);
  const combo = fit && (q.accept || []).some((a) => a[0] === w && a[1] === s);
  return { earned: Math.round((M * ((fit ? 1 : 0) + (combo ? 1 : 0))) / 2), max: M, full: combo,
           mark: { picks: { who: w, step: s }, fit: (q.fit || []).slice(), accept: (q.accept || []).map((a) => a.slice()) } };
}
/* NEXT STEP SHUFFLE — `picks` is every step id exactly once, in the player's order. `before` holds
   the reviewed dependencies ("A before B"); steps no dependency ties together may go in either order,
   so every ordering that keeps all of them earns full marks. Credit is the share kept; the ones
   broken are returned so feedback can name the pair to change. */
export function cpGradeOrder(q, picks, M) {
  const ids = (q.steps || []).map((o) => o.id);
  if (!Array.isArray(picks) || picks.length !== ids.length || new Set(picks).size !== ids.length || picks.some((x) => !ids.includes(String(x)))) return null;
  const pos = Object.fromEntries(picks.map((x, i) => [String(x), i]));
  const deps = q.before || [];
  const broken = deps.filter((d) => !(pos[d[0]] < pos[d[1]]));
  const met = deps.length - broken.length;
  return { earned: deps.length ? Math.round((M * met) / deps.length) : 0, max: M, full: !broken.length && deps.length > 0,
           mark: { picks: picks.map(String), broken: broken.map((d) => d.slice()) } };
}
/** True when an author's dependencies can all be met at once (no cycle), and `example` meets them. */
export function cpOrderSatisfiable(q) {
  const ids = (q.steps || []).map((o) => o.id), deps = q.before || [];
  const indeg = Object.fromEntries(ids.map((x) => [x, 0]));
  for (const [a, b] of deps) { if (!(a in indeg) || !(b in indeg)) return false; indeg[b]++; }
  const queue = ids.filter((x) => !indeg[x]), out = [];
  while (queue.length) { const x = queue.shift(); out.push(x); for (const [a, b] of deps) if (a === x && --indeg[b] === 0) queue.push(b); }
  if (out.length !== ids.length) return false;
  const g = q.example ? cpGradeOrder(q, q.example, 1) : null;
  return !!(g && g.full);
}
/* CHOOSE YOUR ROUTE (BC-12.9, the supplement's §5: "a short fictional conversation where new information changes the
   available options … a few meaningful decisions … multiple supported endings, checking a source, and asking for missing
   information"). `nodes` is the conversation: each node says something and offers choices, and a choice leads to another
   node or to an ending. `picks` is the choice taken at each turn, from `start`. The route is walked HERE — a choice the
   node does not offer, or a route that stops before an ending, is refused, not scored — and the ending reached carries
   the credit: 1 for a supported ending (there may be several), ½ for one that helps but takes the choice from the
   student, 0 for one that leaves them where they started or crosses a peer's limits. The client never receives `ends`. */
export const CP_ROUTE_MAX = 8;
export function cpGradeRoute(q, picks, M) {
  if (!Array.isArray(picks) || !picks.length || picks.length > CP_ROUTE_MAX) return null;
  const nodes = q.nodes || {}, ends = q.ends || {};
  let at = q.start;
  for (const c of picks) {
    const n = Object.prototype.hasOwnProperty.call(nodes, at) ? nodes[at] : null;
    if (!n) return null;
    const ch = (n.choices || []).find((x) => x.id === String(c));
    if (!ch) return null;
    at = ch.to;
  }
  if (!Object.prototype.hasOwnProperty.call(ends, at)) return null;
  const credit = Math.max(0, Math.min(1, Number(ends[at].credit) || 0));
  return { earned: Math.round(M * credit), max: M, full: credit === 1, mark: { picks: picks.map(String), end: at } };
}
/** For authoring: every node is reachable, every choice leads somewhere real, every route ends within CP_ROUTE_MAX turns
    without looping, and there are at least two supported endings, each reachable. Returns a list of problems. */
export function cpRouteProblems(q) {
  const nodes = q.nodes || {}, ends = q.ends || {}, out = [];
  if (!Object.prototype.hasOwnProperty.call(nodes, q.start)) return ["the start is not a node"];
  const reached = new Set(), endsReached = new Set();
  const walk = (at, depth, seen) => {
    if (Object.prototype.hasOwnProperty.call(ends, at)) { endsReached.add(at); return; }
    if (!Object.prototype.hasOwnProperty.call(nodes, at)) { out.push(`a choice leads to ${at}, which is neither a node nor an ending`); return; }
    if (seen.includes(at)) { out.push(`the route loops back to ${at}`); return; }
    if (depth >= CP_ROUTE_MAX) { out.push(`a route is longer than ${CP_ROUTE_MAX} turns`); return; }
    reached.add(at);
    const ch = nodes[at].choices || [];
    if (ch.length < 2) out.push(`${at} offers fewer than two choices`);
    if (new Set(ch.map((c) => c.id)).size !== ch.length) out.push(`${at} repeats a choice id`);
    for (const c of ch) walk(c.to, depth + 1, seen.concat([at]));
  };
  walk(q.start, 0, []);
  for (const id of Object.keys(nodes)) if (!reached.has(id)) out.push(`${id} cannot be reached`);
  for (const id of Object.keys(ends)) if (!endsReached.has(id)) out.push(`the ending ${id} cannot be reached`);
  if ([...endsReached].filter((id) => Number(ends[id].credit) === 1).length < 2) out.push("fewer than two supported endings");
  if (![...endsReached].some((id) => Number(ends[id].credit) < 1)) out.push("no ending that is less than supported — nothing to learn from the choices");
  return [...new Set(out)];
}

/* A HINT (BC-12.13; the supplement's §6: "reveal one relationship, demonstrate one step, or highlight the relevant
   source section"). One, from what the member has built so far (`have`, their answer before Check): a link of a board
   they have not made yet (Connect the Dots, Sort the Support), a rule of an order they are breaking or have not yet met
   (Next Step Shuffle), or the source section the author marked at the turn they are on (Choose Your Route, `at`). Null
   where the format has none: a plain choice already has Learn First, and Build a Referral's only relationships ARE its
   answer. A hint is recorded as assistance — the answer it helps is never unaided evidence (cpObjectiveState). */
export function cpHintOf(q, have, at) {
  if (q.pick === "pairs") {
    const made = new Set((Array.isArray(have) ? have : []).filter((p) => Array.isArray(p)).map((p) => p[0] + ">" + p[1]));
    const link = (q.accept || []).find((a) => !made.has(a[0] + ">" + a[1]));
    return link ? { kind: "link", link: link.slice() } : null;
  }
  if (q.pick === "order") {
    const ids = Array.isArray(have) ? have.map(String) : [];
    const pos = Object.fromEntries(ids.map((x, i) => [x, i]));
    const rule = (q.before || []).find((d) => !(pos[d[0]] < pos[d[1]])) || (q.before || [])[0];
    return rule ? { kind: "before", pair: rule.slice() } : null;
  }
  if (q.pick === "route") {
    const n = q.nodes && Object.prototype.hasOwnProperty.call(q.nodes, at) ? q.nodes[at] : null;
    return n && n.hint ? { kind: "source", text: n.hint } : null;
  }
  return null;
}
/** True when the format offers a hint at all (the browser shows the Hint control only then). */
export function cpHasHint(q) {
  return q.pick === "pairs" || q.pick === "order" || (q.pick === "route" && Object.values(q.nodes || {}).some((n) => n.hint));
}
/** One scored answer's coins: one for a completed question-and-feedback, more for full marks. */
export function cpCoins(g, st) { return g ? st.coins.answer + (g.full ? st.coins.full : 0) : 0; }

/* ---------- PROGRESS AND REVIEW ----------
   `atts` are this member's attempts, oldest first: { qid, scn, rids, obj, ok, assisted, open, retry, at }.
   A retry (Second Look) is practice and is never evidence. Retained means the same objective
   answered right again in a DIFFERENT scenario at least `retainHours` after the first success —
   crossing midnight alone is not enough. A resource is Retained only when its purpose AND an
   application objective (fit or access) are each retained; one cannot stand in for the other. */
export function cpObjectiveState(atts, rid, obj, st) {
  const mine = atts.filter((a) => !a.retry && a.obj === obj && (a.rids || []).includes(rid));
  const oks = mine.filter((a) => a.ok);
  const first = oks[0] || null;
  const gap = st.retainHours * 3600 * 1000;
  /* VARIED means a different SCENARIO, not a different rendering: a question's `scn` defaults to its
     own id, and a map, line or list version of one scenario shares it. */
  const scn = (a) => a.scn || a.qid;
  const later = first ? oks.find((a) => scn(a) !== scn(first) && Date.parse(a.at) - Date.parse(first.at) >= gap) : null;
  const unaided = (a) => a && !a.assisted && !a.open;
  return {
    tried: mine.length,
    ok: !!first,
    retained: !!later,
    unaided: !!(later && unaided(first) && unaided(later)),
    open: !!(later && (first.open || later.open)),
    last: mine.length ? mine[mine.length - 1] : null,
    oks: oks.length,
  };
}
export function cpStageOf(atts, rid, discovered, st) {
  const pur = cpObjectiveState(atts, rid, "purpose", st);
  const app = CP_APPLY.map((o) => cpObjectiveState(atts, rid, o, st));
  if (pur.retained && app.some((x) => x.retained)) return "retained";
  if (app.some((x) => x.ok)) return "applied";
  if (pur.ok) return "recognized";
  return discovered ? "discovered" : "";
}
/* ---------- THE BADGES (BC-07, master prompt §11's table) ----------
   Earned by their stated evidence and by nothing else: answers, never coins, boosts, gifts, familiarity or a claim of
   use, so buying or receiving a badge never stands for one of these, and none of their wording says a member used a
   service. Built-in badges are derived on every read (netlify/lib/rewards.mjs badgesFor), so each is held once, at
   its tier; the tiers are starting values, and every list below is also a counter a super admin can give a custom
   Earned badge, at any number (Recognition › Badges). A Second Look is never evidence. */
export const CP_BADGES = [
  { id: "cp-bearing", tiers: [1] }, { id: "cp-resources", tiers: [5, 15, 30] }, { id: "cp-connections", tiers: [5, 15, 30] },
  { id: "cp-navigator", tiers: [5, 15, 30] }, { id: "cp-trail", tiers: [4, 8, 12] }, { id: "cp-lasting", tiers: [5, 15, 30] },
  { id: "cp-pathfinder", tiers: [1] },
];
/** A round counts as completed at this many answers — the smallest round the settings allow. */
export const CP_ROUND_MIN = 3;
/** Each Compass badge's dated list: one day per thing counted, oldest first. `dayOf` and `weekOf` turn an ISO moment into
    the Chicago day and week start; `teamWeeks` are the weeks in which everyone together reached Support Together's goal. */
export function cpBadgeDates(atts, st, dayOf, weekOf, teamWeeks) {
  const live = atts.filter((a) => !a.retry).slice().sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const firstBy = (keys) => {
    const m = new Map();
    for (const a of live) for (const k of keys(a)) if (k && !m.has(k)) m.set(k, dayOf(a.at));
    return [...m.values()].sort();
  };
  const rounds = new Map();
  for (const a of live) if (a.rnd) rounds.set(a.rnd, (rounds.get(a.rnd) || []).concat([a]));
  const weeks = [...new Set(live.map((a) => weekOf(a.at)))].sort();
  const lasting = [];
  for (const rid of [...new Set(live.flatMap((a) => a.rids || []))]) {
    const mine = live.filter((a) => (a.rids || []).includes(rid));
    for (let i = 0; i < mine.length; i++) if (cpStageOf(mine.slice(0, i + 1), rid, false, st) === "retained") { lasting.push(dayOf(mine[i].at)); break; }
  }
  const team = new Set(teamWeeks || []);
  return {
    "cp-bearing": [...rounds.values()].filter((l) => l.length >= CP_ROUND_MIN).map((l) => dayOf(l[l.length - 1].at)).sort(),
    "cp-resources": firstBy((a) => a.rids || []),
    "cp-connections": firstBy((a) => (a.obj === "fit" ? [a.scn || a.qid] : [])),
    "cp-navigator": firstBy((a) => (a.obj === "access" && a.ok ? a.rids || [] : [])),
    "cp-trail": weeks,
    "cp-lasting": lasting.sort(),
    "cp-pathfinder": weeks.filter((w) => team.has(w)),
  };
}
/** The Chicago day a resource-objective is next worth reviewing, or "" when there is nothing to review.
    A miss comes back after the first interval; each further success moves one interval out. A
    review that is missed stays due — nothing is lost and nothing piles up as a penalty. */
export function cpDueDay(objState, st, addDays, dayOf) {
  const last = objState.last;
  if (!last) return "";
  const iv = st.intervals;
  const n = last.ok ? Math.min(iv.length - 1, Math.max(0, objState.oks - 1)) : 0;
  return addDays(dayOf(new Date(last.at)), iv[n]);
}
