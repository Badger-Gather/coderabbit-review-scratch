/* compass.mjs — BADGER COMPASS, the resource-learning game. Staged 4 October 2026.
 *
 * "Find the right resource." Members learn what a resource does, when it might help, where and how
 * someone reaches it, and what to check first — and practise saying it the way a peer would. The
 * rules live in netlify/lib/compass.mjs; this file does what the browser cannot be trusted with:
 *   · it holds the question bank (netlify/lib/builtin-compass.mjs, never on the CDN) and sends the
 *     browser one question at a time WITHOUT its answers;
 *   · it withdraws any question whose resource is hidden, gone, or changed since review, so nobody
 *     is scored on a fact the catalog no longer states;
 *   · it MARKS every answer and decides points and coins — the client's verdict is never read;
 *   · it pays through the one shared ledger with board "compass", so an award raises the shared
 *     points total, the shared wallet and the Compass leaderboard, and touches nothing in
 *     Who's That Badger? (people_quiz is never read or written here);
 *   · it keeps a member's familiarity and experience answers private to that member.
 *
 * THE LINE IRON RULE 9 DRAWS, held here. A row is written when somebody ANSWERS a question, STATES
 * how familiar a resource is, CHOOSES to say whether they have used it, or FINISHES an introduction
 * card. Nothing is written because a question, a card or a leaderboard was SHOWN, and nothing in
 * the Resource Finder (a search, an opened card, a link followed) is ever read as learning.
 *
 * NOTHING PUNISHES NOT KNOWING. No answer removes points; a wrong answer still earns its completion
 * coin; "New to me", "Skip", Learn First and Show Me cost nothing; a missed review simply stays
 * available. Claiming familiarity or use pays nothing and proves nothing.
 *
 * Tier `user` for play, `super` for settings and question review — the Recognition rule.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, shownName } from "../lib/store.mjs";
import { openReportsByQuestion } from "./reports.mjs";
import { chiDay, chiWeek, chiTerm, addDays, award, rewardSettings } from "../lib/rewards.mjs";
import { walletOf, multOf, PQ_SHOP } from "./peoplequiz.mjs";
import { CP_BANK, CP_SHIPPED, CP_LOCATIONS } from "../lib/builtin-compass.mjs";
import {
  CP_FAMILIAR, CP_EXPERIENCE, CP_EXP_ALONE, CP_APPLY, compassSettings, saveCompassSettings,
  cpQuestionState, cpReviewOf, cpGrade, cpCoins, cpObjectiveState, cpStageOf, cpDueDay, cpSrcOf, cpEvHash, cpHintOf, cpHasHint,
  CP_MODES, CP_MODE_FMTS, CP_TYPES, cpTypeOf, cpOffOf, cpFeaturedOf, cpIsMode, cpMixOrder, cpShortOf,
  cpWindowOf, cpDistractorKey, cpRoundSlots, cpPlaceOptions, cpIsBuilding, CP_FTB_MODES,
  cpIsOffcampus, CP_OCM_MODES,
} from "../lib/compass.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

/* LOCATION RECORDS ARE APPROVED TOO — BC-08, his ruling of 4 October 2026: "super admins approve
   questions, location records and referral orders". A record checked against the provider's page
   when the file was written says `status: "checked"`; any other record counts as reviewed only
   while a super admin's approval stands, and that approval is given to the record's fields as they
   are, so it lapses by itself if the file changes them. A map question cannot be approved while a
   record it rests on is unreviewed. Twin: mockLocStanding in repo/assets/js/app.js. */
const LOC_FIELDS = ["place", "building", "address", "access", "conditions", "source", "verified"];
function locStanding(lid, review) {
  const rec = Object.prototype.hasOwnProperty.call(CP_LOCATIONS, lid) ? CP_LOCATIONS[lid] : null;
  if (!rec) return "missing";
  if (rec.status === "checked") return "checked";
  const r = review && review["loc:" + lid];
  return r && r.status === "approved" && r.src === cpEvHash(rec, LOC_FIELDS) ? "approved" : "unverified";
}
/* What an approver needs to judge a question: its options and the accepted answer, in its own shape.
   Only adminCompass (a super admin's) sends it. */
function reviewContent(q) {
  const out = {};
  for (const k of ["pick", "help", "rule", "options", "parts", "left", "right", "who", "steps", "fit", "before", "example", "accept", "explain", "map", "open", "practice", "ev",
                   "start", "nodes", "ends", "quote", "excerpt"]) {
    if (q[k] !== undefined) out[k] = q[k];
  }
  return out;
}
/* A question's counts, hidden until `min` members have answered it, so no figure points at a person. */
function statOf(t, min) {
  if (!t || !t.n) return { n: 0 };
  return t.n >= min ? { n: t.n, ok: t.ok } : { few: true };
}

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const MSG = {
  off: () => fmt("srv:compass:off", "Unable to Play. Badger Compass is switched off."),
  noQuestion: () => fmt("srv:compass:no-question", "Unable to Check. That question is not in the game."),
  choose: () => fmt("srv:compass:choose", "Unable to Check. Choose an answer first."),
  noResource: () => fmt("srv:compass:no-resource", "Unable to Save. That resource is not in the game."),
  expAlone: () => fmt("srv:compass:exp-alone", "Unable to Save. “None of these” and “Prefer not to say” stand on their own."),
  boardOff: () => fmt("srv:compass:board-off", "Unable to Show. The Compass leaderboard is switched off."),
  reason: () => fmt("srv:compass:reason-answer", "Badger Compass answer"),
  reasonBuilding: () => fmt("srv:compass:reason-building", "Find That Building! answer"),
  reasonRound: () => fmt("srv:compass:reason-round", "Badger Compass round completed"),
  reasonBack: () => fmt("srv:compass:reason-answer-back", "Badger Compass answer (paid back)"),
  reasonBuildingBack: () => fmt("srv:compass:reason-building-back", "Find That Building! answer (paid back)"),
  reasonOffcampus: () => fmt("srv:compass:reason-offcampus", "Find That Place! answer"),
  reasonOffcampusBack: () => fmt("srv:compass:reason-offcampus-back", "Find That Place! answer (paid back)"),
  noHint: () => fmt("srv:compass:no-hint", "Unable to Show a Hint. This question has none at this step."),
};

const BANK = CP_BANK.questions;
const BY_ID = new Map(BANK.map((q) => [q.id, q]));
const BANK_RIDS = [...new Set(BANK.flatMap((q) => q.rids))];
const NAME_OF = CP_BANK.names || {};
const cleanId = (v) => (/^[a-z0-9-]{6,48}$/.test(String(v || "")) ? String(v) : "");

/* THE LIVE CATALOG: the saved override when the site has one, otherwise the shipped file. The
   `resources` action can answer with no override at all, and that is the ordinary case. */
async function catalog() {
  const kv = await kvGet("resources", null);
  if (kv && Array.isArray(kv.items)) return new Map(kv.items.filter((x) => x && x.id).map((x) => [x.id, x]));
  return new Map(Object.entries(CP_SHIPPED));
}
async function context() {
  const [rs, st, cat, review] = await Promise.all([rewardSettings(), compassSettings(), catalog(), kvGet("compass_review", {})]);
  return { eff: rs.features.eff, st, cat, review: review || {} };
}
/** What a question may do right now: be shown, and pay. */
/* `practice: true` marks a question that may teach but never pays — his ruling of 4 Oct 2026 for
   referral orders that are not provider-documented. */
/* DEC-COMPASS-CRISIS, his ruling of 16 Oct 2026: "Keep them out for good". The six crisis-resource questions AM12-10 held
   as drafts left the bank for archive/compass-20261016/, and the `hold` state went with them; ops/suite_compass.mjs
   refuses a bank question that touches a crisis line or emergency resource. Twin: mockCpStanding in repo/assets/js/app.js. */
export function standing(q, cx) {
  const state = cpQuestionState(q, cx.cat, CP_LOCATIONS);
  const status = cpReviewOf(q, cx.review);
  const live = state === "ok" && status !== "withdrawn";
  return { state, status,
           show: live && (status === "approved" || cx.st.drafts !== "off"),
           pays: live && !q.practice && (status === "approved" || cx.st.drafts === "scored") };
}
/* THE LEARNING CARD reads the catalog's own words — Helps with, Good starting point for, How to
   connect — so a card can never say what the Resource Finder does not. */
function cardOf(rid, cat) {
  const it = cat.get(rid) || {};
  return { rid, name: it.name || NAME_OF[rid] || rid, what: it.what || "", best: it.best || "", step: it.step || "",
           limits: it.limits || "", actLabel: it.actLabel || "", url: it.actUrl || it.url || "", verified: it.verified || "" };
}
/** A question as the browser receives it: no accepted answers, no explanation, no evidence. */
function publicQ(q, cx, sd) {
  const strip = (o) => ({ id: o.id, text: o.text, ...(o.rid ? { rid: o.rid } : {}), ...(o.place ? { place: o.place } : {}) });
  const body = q.pick === "parts" ? { parts: q.parts.map((p) => ({ id: p.id, label: p.label, options: p.options.map(strip) })) }
    : q.pick === "pairs" ? { left: q.left.map(strip), right: q.right.map(strip), rule: q.rule }
    : q.pick === "order" ? { steps: q.steps.map(strip) }
    : q.pick === "combo" ? { who: q.who.map(strip), steps: q.steps.map(strip) }
    /* Choose Your Route: the conversation and where each choice leads, never the endings' credit or text, and never the
       author's hint (compassHint gives one on request) */
    : q.pick === "route" ? { start: q.start, nodes: Object.fromEntries(Object.entries(q.nodes).map(([id, n]) => [id, {
        say: n.say, ...(n.show ? { show: n.show } : {}), choices: n.choices.map((c) => ({ id: c.id, text: c.text, to: c.to })) }])) }
    /* AM12-4 — a pin question has no options: the map is the whole question, and its answer (`pin`) is never sent */
    : q.pick === "pin" ? {}
    : { options: q.options.map(strip) };
  return {
    id: q.id, v: q.v, fmt: q.fmt, level: q.level, obj: q.obj, rids: q.rids, prompt: q.prompt, help: q.help, pick: q.pick,
    open: !!q.open, draft: sd.status !== "approved", pays: sd.pays, practice: !!q.practice, max: cx.st.points[q.level] || 0,
    ...(q.pick === "all" ? { need: q.accept.length } : {}),
    ...(q.map ? { map: q.map } : {}),
    /* Spot the Missing Piece shows the referral being judged; Resource Detective names the card its lines come from */
    ...(q.quote ? { quote: q.quote } : {}),
    ...(q.excerpt ? { excerpt: q.excerpt } : {}),
    ...(cpHasHint(q) ? { hint: true } : {}),
    ...body,
    cards: q.rids.map((rid) => cardOf(rid, cx.cat)),
  };
}

/* ---------- reading a member's own record ---------- */
async function selfOf(me) {
  const rows = await sql`SELECT rid, fam, exp, disc_at FROM compass_self WHERE username = ${me}`;
  return new Map(rows.map((r) => [r.rid, { fam: r.fam || "", exp: r.exp || [], disc: !!r.disc_at }]));
}
async function attemptsOf(me) {
  const rows = await sql`SELECT aid, rnd, qid, scn, src, rids, obj, ok, assisted, open_src, retry, paid, points, coins, at
                           FROM compass_attempts WHERE player = ${me} ORDER BY at ASC, id ASC`;
  return rows.map((r) => ({ aid: r.aid, rnd: r.rnd, qid: r.qid, scn: r.scn || "", src: r.src || "", rids: r.rids || [], obj: r.obj, ok: r.ok, assisted: r.assisted,
                            open: r.open_src, retry: r.retry, paid: r.paid, points: r.points, coins: r.coins,
                            at: (r.at instanceof Date ? r.at : new Date(r.at)).toISOString() }));
}
const dayOf = (d) => chiDay(d);
/** Every bank resource with what the member said, how far their answers have got, and what is due. */
function progressOf(atts, self, st, today) {
  const out = {};
  for (const rid of BANK_RIDS) {
    const s = self.get(rid) || { fam: "", exp: [], disc: false };
    const objs = {};
    let due = "";
    for (const q of BANK) {
      if (!q.rids.includes(rid) || objs[q.obj]) continue;
      const os = cpObjectiveState(atts, rid, q.obj, st);
      const d = cpDueDay(os, st, addDays, dayOf);
      objs[q.obj] = { tried: os.tried, ok: os.ok, retained: os.retained, unaided: os.unaided, due: d };
      if (d && d <= today && (!due || d < due)) due = d;
    }
    out[rid] = { fam: s.fam, exp: s.exp, disc: s.disc, stage: cpStageOf(atts, rid, s.disc, st), objs, due };
  }
  return out;
}
async function allowanceOf(me, st) {
  const today = chiDay();
  const [slots, rounds] = await Promise.all([
    sql`SELECT COUNT(*)::int AS n FROM compass_slots WHERE username = ${me} AND day = ${today}::date`,
    sql`SELECT COUNT(*)::int AS n FROM rewards WHERE username = ${me} AND source = 'compass-round' AND earned_on = ${today}::date AND coins > 0`,
  ]);
  return { used: slots[0].n, cap: st.dayCap, left: Math.max(0, st.dayCap - slots[0].n),
           rounds: rounds[0].n, roundsMax: st.coins.roundsPerDay };
}
async function pairsToday(me) {
  const rows = await sql`SELECT pair FROM compass_pairs WHERE username = ${me} AND day = ${chiDay()}::date`;
  return new Set(rows.map((r) => r.pair));
}
const pairKey = (p) => p[0] + ":" + p[1];
/* BOOSTS IN BADGER COMPASS (BC-07, master prompt §11). The shop's items that list "compass" among the places they work
   and carry a points bonus — today the Point Boost and a gifted Helping Paw (netlify/actions/peoplequiz.mjs) — add up as
   they do in Who's That Badger? (+100% and +50% make 2.5×, at most 5×) and multiply the points a PAID Compass answer
   earns: never coins, balances, familiarity or learning evidence (the attempt's `earned` stays the marks). Each keeps
   its own duration in eligible scored answers: one is used up by every paid answer, right or wrong, guided or not, and
   by nothing else — not Learn First, a Second Look, practice, a repeat, an answer over the day's allowance, a withdrawn
   question, or any answer while boosters are switched off. Every other item is never read or consumed here. */
const CP_BOOSTS = Object.keys(PQ_SHOP).filter((k) => (PQ_SHOP[k].works || []).includes("compass") && PQ_SHOP[k].pct);
async function boostsOf(me, eff) {
  if (!eff.boosters) return [];
  return sql`SELECT id, item, uses_left FROM people_quiz_items WHERE owner = ${me} AND state = 'active' AND item = ANY(${CP_BOOSTS})
               AND uses_left > 0 ORDER BY activated_at ASC, id ASC`;
}
const boostView = (rows) => (rows.length ? { mult: multOf(rows.map((x) => PQ_SHOP[x.item].pct)), items: rows.map((x) => ({ item: x.item, left: Number(x.uses_left) })) } : null);
/* The activity types a member switched off in Compass's Settings (BC-12.14) — their own stated preference. */
async function offOf(me) {
  const r = await sql`SELECT value->>'cpOff' AS off FROM prefs WHERE username = ${me}`;
  return cpOffOf(r.length ? r[0].off : "");
}
/* A question a member may be served under their own type choices: a resource's first question — the "what is it for"
   question, `name-purpose` — always; any other question, matching boards about purposes included, only if its type is on. */
const allowed = (q, off) => q.fmt === "name-purpose" || !off.includes(cpTypeOf(q.fmt));

/* ---------- the leaderboard ----------
   Compass score only — the points this game paid, read from the ledger rows carrying its board.
   A member who chose to stay off the board (`cpHide`) is left out of everybody's view, and still
   sees their own position. Never ranks familiarity, service use or "referral competence". */
/* exported for the leaderboard pop-up (LB-2), so Compass's standings — and its "Show me on the Compass
   leaderboard" choice — exist in one place */
/* FTB-3 — `only: "buildings"` counts Find That Building! points alone. AM12-4 (6 Oct 2026): Find That Building! is its
   own game with its own leaderboard, so `only: "resources"` counts Badger Compass's own points without it, and both games'
   views ask for their own; "" (the whole board) is kept for any caller that wants both. One shared wallet either way: the
   award is one ledger row, and only its source tells the two games apart.
   THE MERGED BOARD (24 November 2026, Nicholas's direction): the leaderboard's Buildings tab counts the two map games
   together — `only: "merged"` counts compass-building and compass-offcampus rows as one board, summed per member the
   way Combined sums a member's points. The games' own boards still ask for their own source alone. */
export async function leadersOf(me, span, n = 10, only = "") {
  const since = span === "today" ? chiDay() : span === "term" ? chiTerm().start : span === "all" ? null : chiWeek();
  const bldOnly = only === "buildings", ocmOnly = only === "offcampus", resOnly = only === "resources", mrgOnly = only === "merged";
  const [rows, people, hide] = await Promise.all([
    sql`SELECT username, SUM(points)::int AS n FROM rewards WHERE board = 'compass'
          AND (${bldOnly}::boolean = FALSE OR source = 'compass-building')
          AND (${ocmOnly}::boolean = FALSE OR source = 'compass-offcampus')
          AND (${resOnly}::boolean = FALSE OR source <> 'compass-building' AND source <> 'compass-offcampus')
          AND (${mrgOnly}::boolean = FALSE OR source IN ('compass-building', 'compass-offcampus'))
          AND (${since}::date IS NULL OR earned_on >= ${since}::date) GROUP BY username`,
    /* AM7-2 — a test account is on no board */
    sql`SELECT username, name FROM people WHERE active = TRUE AND COALESCE(profile->>'test', '') <> 'true'`,
    sql`SELECT username FROM prefs WHERE value->>'cpHide' = '1'`,
  ]);
  const nameOf = new Map(people.map((p) => [p.username, shownName(p.name || p.username.split("@")[0])]));
  const hidden = new Set(hide.map((r) => r.username));
  const all = rows.filter((r) => nameOf.has(r.username) && r.n > 0)
    .map((r) => ({ email: r.username, name: nameOf.get(r.username), points: r.n }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const shown = all.filter((r) => !hidden.has(r.email) || r.email === me);
  const at = shown.findIndex((r) => r.email === me);
  return { span: since === null ? "all" : span || "week", only: bldOnly ? "buildings" : ocmOnly ? "offcampus" : resOnly ? "resources" : mrgOnly ? "merged" : "", of: shown.length, top: shown.filter((r) => !hidden.has(r.email)).slice(0, Math.max(1, Math.min(25, n))),
           me: at >= 0 ? { rank: at + 1, points: shown[at].points, hidden: hidden.has(me) } : { rank: 0, points: 0, hidden: hidden.has(me) } };
}

async function board(me, cx) {
  const today = chiDay(), wk = chiWeek();
  const [self, atts, wallet, allowance, leaders, week, off, team, boosts] = await Promise.all([
    selfOf(me), attemptsOf(me), walletOf(me), allowanceOf(me, cx.st),
    cx.eff.resourceBoard ? leadersOf(me, "week", 10, "resources") : null,
    /* AM12-4 — each game's own score this week: Compass's without Find That Building!'s, and Find That Building!'s apart */
    sql`SELECT COALESCE(SUM(points) FILTER (WHERE source <> 'compass-building' AND source <> 'compass-offcampus'), 0)::int AS n,
               COALESCE(SUM(points) FILTER (WHERE source = 'compass-building'), 0)::int AS b,
               COALESCE(SUM(points) FILTER (WHERE source = 'compass-offcampus'), 0)::int AS o
          FROM rewards WHERE username = ${me} AND board = 'compass' AND earned_on >= ${wk}::date`,
    offOf(me),
    /* SUPPORT TOGETHER: everyone's learning checks this week, one number — nobody is named or ranked */
    sql`SELECT COUNT(*)::int AS n FROM compass_attempts WHERE NOT retry AND at >= (${wk}::timestamp AT TIME ZONE 'America/Chicago')`,
    boostsOf(me, cx.eff),
  ]);
  const progress = progressOf(atts, self, cx.st, today);
  const shown = BANK.filter((q) => standing(q, cx).show);
  const ready = new Set(shown.flatMap((q) => q.rids));
  const counts = { discovered: 0, recognized: 0, applied: 0, retained: 0 };
  const order = ["discovered", "recognized", "applied", "retained"];
  for (const p of Object.values(progress)) { const i = order.indexOf(p.stage); for (let k = 0; k <= i; k++) counts[order[k]]++; }
  const monthStart = today.slice(0, 8) + "01";
  const practised = new Set(atts.filter((a) => !a.retry && a.at.slice(0, 10) >= monthStart).flatMap((a) => a.rids)).size;
  /* THE MODES a member can play now, under their own type choices: each list mode where one of its formats has content;
     Refresh Week once they have practised anything; Support Together always (BC-07) */
  const mine = shown.filter((q) => allowed(q, off));
  const modes = CP_MODES.filter((m) => (CP_MODE_FMTS[m] ? CP_MODE_FMTS[m].some((fmts) => mine.some((q) => fmts.includes(q.fmt))) : m === "refresh" ? atts.length > 0 : true));
  /* THE LEARNING PASSPORT (BC-12.12): the kinds of activity with content, and those this member completed this week */
  const typesLive = {};
  for (const q of shown) { const t = cpTypeOf(q.fmt); (typesLive[t] = typesLive[t] || new Set()).add(q.obj); }
  const doneWeek = new Set(atts.filter((a) => !a.retry && dayOf(new Date(a.at)) >= wk && BY_ID.has(a.qid)).map((a) => cpTypeOf(BY_ID.get(a.qid).fmt)));
  return {
    /* `typesOff`, never `off`: the board's `off: true` already means the whole game is switched off */
    featured: cpFeaturedOf(cx.st, wk), modes, typesOff: off, boost: boostView(boosts),
    types: Object.fromEntries(Object.keys(CP_TYPES).filter((t) => typesLive[t]).map((t) => [t, [...typesLive[t]].sort()])),
    passport: Object.keys(CP_TYPES).filter((t) => typesLive[t] && doneWeek.has(t)),
    together: { n: team[0].n, goal: cx.st.goal },
    features: { resourceQuiz: !!cx.eff.resourceQuiz, resourceBoard: !!cx.eff.resourceBoard },
    settings: { points: cx.st.points, coins: cx.st.coins, dayCap: cx.st.dayCap, roundSize: cx.st.roundSize, drafts: cx.st.drafts, goal: cx.st.goal },
    wallet, score: { week: week[0].n, buildings: week[0].b, offcampus: week[0].o }, allowance, leaders,
    resources: BANK_RIDS.filter((rid) => ready.has(rid)).map((rid) => ({ rid, name: (cx.cat.get(rid) || {}).name || NAME_OF[rid] || rid, ...progress[rid] })),
    counts, practisedMonth: practised,
    due: Object.values(progress).filter((p) => p.due).length,
    questions: shown.length,
    /* AM11-6 — what this member has played, by mode, from their own attempts (twin: mockCpBoard's `played`) */
    played: (() => { const o = {}; for (const a of atts) { if (a.retry) continue; const q = BY_ID.get(a.qid); if (!q) continue; const k = "t:" + cpTypeOf(q.fmt); o[k] = (o[k] || 0) + 1; } return o; })(),
  };
}

/* ---------- choosing a round ----------
   His default mix, adapted to what exists: two resources the member said they know, two new to
   them (each with its introduction offered), one review that is due. Nobody is shown the same
   resource twice in a round; a question answered in the last day waits unless nothing else is
   left; a resource whose purpose has never been answered starts with its purpose question. */
function pickRound(cx, self, atts, progress, n, focus, onlyRid, off = [], level = "", first = false) {
  const today = chiDay();
  /* FTB — a building question is served in Find That Building! and nowhere else; AM12-4 (6 Oct 2026) — in its own game's
     two modes, map (`t:buildings`) and pin-drop (`t:pins`), at the difficulty the player chose when they chose one */
  const ftb = CP_FTB_MODES.includes(focus);
  /* COMPASS-OFF-CAMPUS-MAP — an off-campus question is served in Find That Place! and nowhere else, under the
     same rule as the buildings (and each game keeps the other's questions out of its own modes) */
  const ocm = CP_OCM_MODES.includes(focus);
  /* INSTANT PLAY (P3) — a first-ever round (the client says `first`) draws pick-one questions only */
  const live = BANK.filter((q) => standing(q, cx).show && (!onlyRid || q.rids.includes(onlyRid)) && allowed(q, off) &&
    (!cpIsBuilding(q.fmt) || ftb) && (!cpIsOffcampus(q.fmt) || ocm) &&
    (!(ftb || ocm) || !level || q.level === level) && (!first || q.pick === "one"));
  /* AM12-10, his answer of 6 Oct 2026: "rebalance across easy, medium and hard so each game draws a mix". A list of
     question ids is dealt in turns of easy, medium, hard (each level keeping its own shuffled order), so a round of one
     type, Mix It Up and Find That Building! draw every level the bank holds; the usual mix prefers, for each resource,
     the level the round has least of. Twin: mockCpRound's own `turns` and `wantLevel`. */
  const LEVELS = ["easy", "medium", "hard"];
  const turns = (ids) => {
    const g = { easy: [], medium: [], hard: [] }, o = [];
    ids.forEach((id) => { const q = BY_ID.get(id); (g[q && g[q.level] ? q.level : "medium"]).push(id); });
    for (let i = 0; o.length < ids.length; i++) for (const L of LEVELS) if (i < g[L].length) o.push(g[L][i]);
    return o;
  };
  /* AM8-4 — THE LOOK-BACK WINDOW. Nothing inside it is served again: not the question, not another wording of its task
     (`scn`), not its resources — unless the member asked to practise that resource by name — and not its set of wrong
     answers. A review that is due keeps its schedule and waits only for the round after the one it was answered in,
     unless the member chose Review. */
  const win = cpWindowOf(atts, Date.now(), cx.st.lookback, (id) => BY_ID.get(id));
  const wQ = new Set(win.qids), wS = new Set(win.scns), wR = new Set(win.rids), wD = new Set(win.dsets), wLast = new Set(win.lastRids);
  const okNow = (q) => !wQ.has(q.id) && !wS.has(q.scn) && (!!onlyRid || !q.rids.some((r) => wR.has(r))) && !wD.has(cpDistractorKey(q));
  const okReview = (q) => focus === "review" || !q.rids.some((r) => wLast.has(r));
  const usedD = new Set();
  const famOf = (rid) => (self.get(rid) || {}).fam || "";
  const knows = (rid) => ["know", "help"].includes(famOf(rid));
  const used = new Set(), out = [];
  const wantLevel = () => { const c = { easy: 0, medium: 0, hard: 0 }; out.forEach((o) => { if (c[o.q.level] !== undefined) c[o.q.level]++; }); return LEVELS.slice().sort((x, y) => c[x] - c[y])[0]; };
  /* ADVENTURE DRAFTS ARE ADVENTURES (BC-12.7, BC-12.8): Sort the Support and Build a Referral are served by the
     adventure mix, and by Practice This One when the member chose a resource only they name. Quick Practice, New and
     Review never start a resource with one — a new member meets each resource first through what it is for. Found
     5 Oct 2026, when the day's shuffle put a sorting draft first in a new member's round with drafts scored. */
  const plain = (q) => !q.adv || !!onlyRid;
  const firstFor = (rid, prefer, review) => {
    const qs = live.filter((q) => q.rids[0] === rid && (review ? okReview(q) : okNow(q)) && plain(q));
    const p = progress[rid] || { objs: {} };
    /* A resource the member says they know goes straight to an application question; any other
       starts with what it is for. */
    const needPurpose = !knows(rid) && !(p.objs.purpose && p.objs.purpose.ok);
    const want = wantLevel();
    return (needPurpose && qs.find((q) => q.obj === "purpose")) || (prefer && qs.find(prefer)) ||
      qs.find((q) => q.obj !== "purpose" && q.level === want) || qs.find((q) => q.obj !== "purpose") || qs[0] || null;
  };
  /* one question per resource, and one per set of wrong answers, in a round */
  const take = (q, why) => {
    if (!q || out.length >= n || q.rids.some((r) => used.has(r))) return false;
    const dk = cpDistractorKey(q);
    if (dk && usedD.has(dk)) return false;
    q.rids.forEach((r) => used.add(r)); if (dk) usedD.add(dk); out.push({ q, why }); return true;
  };
  const rids = BANK_RIDS.filter((rid) => live.some((q) => q.rids.includes(rid)));
  /* A stable shuffle per member and day, so a refresh does not reshuffle the round. */
  const seed = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
  const shuffled = (list, salt) => list.slice().sort((a, b) => seed(salt + a) - seed(salt + b));
  const due = shuffled(rids.filter((rid) => progress[rid] && progress[rid].due && progress[rid].due <= today), "d" + today);
  const fam = shuffled(rids.filter((rid) => knows(rid)), "f" + today);
  const fresh = shuffled(rids.filter((rid) => !knows(rid) && !(progress[rid] && progress[rid].objs.purpose && progress[rid].objs.purpose.ok)), "n" + today);
  if (focus === "adventure") {
    /* THE ADVENTURE MIX (his 4 Oct brief, §6): a map or access challenge, a matching board, an
       ordering task, a short scenario, then a due review — each kind only where approved content
       exists, so a member is never forced onto a map with no verified locations. */
    /* "ordering or referral" is one slot (BC-12.12 as he wrote it); a Build a Referral draft shares it with Next Step Shuffle */
    /* "a short scenario" is Choose Your Route where one is live (BC-12.9), else the other application formats — Spot the
       Missing Piece and Resource Detective among them; each slot takes the first of its kinds that has content */
    const kinds = [[(q) => !!q.map], [(q) => q.pick === "pairs"], [(q) => q.pick === "order" || q.pick === "combo"],
                   [(q) => q.pick === "route", (q) => ["wording", "check", "connect", "sleuth", "missing", "detective"].includes(q.fmt)]];
    for (const slot of kinds) {
      for (const k of slot) {
        const pool = shuffled(live.filter((q) => k(q) && okNow(q)).map((q) => q.id), "a" + today);
        if (pool.length && out.length < n) { out.push({ q: BY_ID.get(pool[0]), why: "adventure" }); break; }
      }
    }
    const dueQ = due.map((rid) => firstFor(rid, null, true)).filter((q) => q && !out.some((o) => o.q.id === q.id || o.q.rids.some((r) => q.rids.includes(r))))[0];
    if (dueQ && out.length < n) out.push({ q: dueQ, why: "review" });
    return out.slice(0, n);
  }
  /* ONE ACTIVITY TYPE, CHOSEN DIRECTLY (AM8-1): every question of the round is of that type, one per resource, nothing
     answered in the last day; never a question of another type to fill it — a shorter round says so (AM8-2). */
  if (focus.startsWith("t:")) {
    const fmts = CP_TYPES[focus.slice(2)] || [];
    turns(shuffled(live.filter((q) => fmts.includes(q.fmt) && okNow(q)).map((q) => q.id), "t" + focus + today)).forEach((id) => take(BY_ID.get(id), "mode"));
    return out;
  }
  /* MIX IT UP (AM8-2): the types with content, in turn, starting after the type of the member's last answer — so no type
     comes twice in a row while another still has something to ask, within a round or across rounds. */
  if (focus === "mix") {
    const pools = {};
    for (const t of Object.keys(CP_TYPES)) pools[t] = turns(shuffled(live.filter((q) => CP_TYPES[t].includes(q.fmt) && okNow(q)).map((q) => q.id), "x" + t + today));
    const types = Object.keys(pools).filter((t) => pools[t].length);
    const lastQ = atts.length ? BY_ID.get(atts[atts.length - 1].qid) : null;
    let last = lastQ ? cpTypeOf(lastQ.fmt) : "";
    for (const t of cpMixOrder(types, last, n * types.length)) {
      if (out.length >= n) break;
      if (t === last && types.some((x) => x !== t && pools[x].length)) continue;
      while (pools[t].length) { if (take(BY_ID.get(pools[t].shift()), "mix")) { last = t; break; } }
    }
    return out;
  }
  /* THE MODES (BC-07). A list mode takes one question from each of its stages in turn, so no format repeats while another
     has content; Resource Relay is one pass — need, then how to reach it, then the next step — kept on the first stage's
     resource where the bank allows (its stages are linked tasks, each paid once by the usual claim). */
  if (focus === "relay") {
    let anchor = "";
    CP_MODE_FMTS.relay.forEach((fmts, i) => {
      const pool = live.filter((q) => fmts.includes(q.fmt) && okNow(q) && !out.some((o) => o.q.id === q.id));
      const linked = anchor ? pool.filter((q) => q.rids.includes(anchor)) : [];
      const ids = shuffled((linked.length ? linked : pool).map((q) => q.id), "relay" + i + today);
      if (ids.length) { const q = BY_ID.get(ids[0]); out.push({ q, why: "mode" }); if (!anchor) anchor = q.rids[0]; }
    });
    return out;
  }
  if (CP_MODE_FMTS[focus]) {
    const pools = CP_MODE_FMTS[focus].map((fmts, i) => shuffled(live.filter((q) => fmts.includes(q.fmt) && okNow(q)).map((q) => q.id), "m" + focus + i + today));
    for (let moved = true; moved && out.length < n;) {
      moved = false;
      for (const pool of pools) {
        while (pool.length && out.length < n) { if (take(BY_ID.get(pool.shift()), "mode")) { moved = true; break; } }
      }
    }
    return out;
  }
  /* REFRESH WEEK (master prompt §12, "revisit changed resources and earlier learning"): first a resource whose question
     was rewritten since the member answered it, then what is due, then what they practised longest ago */
  if (focus === "refresh") {
    const changed = new Set(atts.filter((a) => { const q = BY_ID.get(a.qid); return q && a.src && q.src && a.src !== q.src; }).flatMap((a) => a.rids));
    const lastAt = {};
    for (const a of atts) for (const r of a.rids) lastAt[r] = a.at;
    /* Refresh Week is a look back the member chose, as Review is: it waits out only the last round (AM8-4) */
    rids.filter((rid) => changed.has(rid)).forEach((rid) => take(firstFor(rid, (q) => q.obj !== "purpose", true), "refresh"));
    due.forEach((rid) => take(firstFor(rid, null, true), "review"));
    rids.filter((rid) => lastAt[rid]).sort((a, b) => (lastAt[a] < lastAt[b] ? -1 : lastAt[a] > lastAt[b] ? 1 : 0)).forEach((rid) => take(firstFor(rid, (q) => q.obj !== "purpose", true), "refresh"));
    return out.slice(0, n);
  }
  if (focus === "review") due.forEach((rid) => take(firstFor(rid, (q) => q.obj === Object.keys(progress[rid].objs).find((o) => progress[rid].objs[o].due && progress[rid].objs[o].due <= today), true), "review"));
  else if (focus === "new") fresh.forEach((rid) => take(firstFor(rid), "new"));
  else {
    /* the stored mix (AM6-5); his default for five is one review, two known, two new */
    const mix = cx.st.mix;
    due.filter((rid) => firstFor(rid, null, true)).slice(0, mix.review).forEach((rid) => take(firstFor(rid, null, true), "review"));
    fam.slice(0, mix.familiar).forEach((rid) => take(firstFor(rid, (q) => CP_APPLY.includes(q.obj)), "familiar"));
    fresh.forEach((rid) => { if (out.filter((x) => x.why === "new").length < mix.fresh) take(firstFor(rid), "new"); });
  }
  /* Fill what the mix could not from any resource outside the window. Never from inside it: a round that cannot be filled
     is shorter, and says so (AM8-4, "never generate weak filler questions"). Never a Review: a member who chose Review
     gets what is due and nothing else (AM8-2, the chosen mode holds). */
  if (focus !== "review") shuffled(rids, "x" + today).forEach((rid) => take(firstFor(rid), "more"));
  /* Composite questions name several resources; only as many as fit stay in. */
  return out.slice(0, n);
}

/* THE COMPASS QUEUES' WAITING COUNT, for the admin tile's red circle (queuecounts.mjs). One
 * number over both queues inside this pane, each thing counted once: a question that is waiting
 * for review (standing "draft") or that cannot be shown until it is rewritten (its resource has
 * gone, hidden or changed), plus a location record that is not yet verified. The pane's own
 * summary line counts the same three groups; this is their union, not a new rule. */
export async function compassWaitingCount() {
  const cx = await context();
  let n = 0;
  for (const q of BANK) {
    const s = standing(q, cx);
    if (s.status === "draft" || s.state !== "ok") n++;
  }
  for (const lid of Object.keys(CP_LOCATIONS)) {
    if (locStanding(lid, cx.review) === "unverified") n++;
  }
  return n;
}

export const compassRoutes = {
  /* ---------- compassBoard · tier `user` ---------- everything the game's start screen shows. A read. */
  compassBoard: {
    tier: "user",
    async run({ session }) {
      const cx = await context();
      if (!cx.eff.resourceQuiz) return ok({ off: true, features: { resourceQuiz: false, resourceBoard: !!cx.eff.resourceBoard }, wallet: await walletOf(session.u) });
      return ok(await board(session.u, cx));
    },
  },

  /* ---------- compassRound · tier `user` ---------- the next round's questions, without answers. A read. */
  compassRound: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const cx = await context();
      if (!cx.eff.resourceQuiz) return no(MSG.off());
      const n = Math.max(1, Math.min(10, Math.trunc(Number(body.n)) || cx.st.roundSize));
      /* Support Together plays the ordinary mix — every learning check counts toward the shared goal */
      const focus = ["review", "new", "adventure"].includes(body.focus) || cpIsMode(body.focus) ? (body.focus === "together" ? "" : body.focus) : "";
      const only = BANK_RIDS.includes(String(body.rid || "")) ? String(body.rid) : "";
      const [self, atts, pairs, allowance, off] = await Promise.all([selfOf(me), attemptsOf(me), pairsToday(me), allowanceOf(me, cx.st), offOf(me)]);
      const progress = progressOf(atts, self, cx.st, chiDay());
      /* AM12-4 — Find That Building!'s difficulty, chosen by the player; nothing else reads it */
      const level = (CP_FTB_MODES.includes(focus) || CP_OCM_MODES.includes(focus)) && ["easy", "medium", "hard"].includes(body.level) ? body.level : "";
      const picked = pickRound(cx, self, atts, progress, n, focus, only, off, level, body.first === true);
      let left = allowance.left;
      /* AM8-4 — the right answer's place, continuing from the member's single-answer questions already answered, so each
         block of four covers every place; the wrong answers' order is salted by member and progress, so a refresh shows the
         same order and the next round another */
      const salt = `${me}|${atts.length}`, oneRight = (q) => !!q && Array.isArray(q.options) && q.accept.length === 1;
      const slots = cpRoundSlots(picked.length, me, atts.filter((a) => !a.retry && oneRight(BY_ID.get(a.qid))).length);
      let si = 0;
      const qs = picked.map(({ q, why }) => {
        const sd = standing(q, cx);
        const fresh = !q.pairs.some((p) => pairs.has(pairKey(p)));
        const rewardNow = sd.pays && fresh && left > 0;
        if (rewardNow) left--;
        const pub = publicQ(q, cx, sd);
        if (pub.options) pub.options = cpPlaceOptions(pub.options, q.accept, q.accept.length === 1 ? slots[si++] : 0, `${salt}|${q.id}`);
        /* AM12-4 — a find question's candidates are named by their number on the map and nothing else, numbered in the
           order they are served (never a street address: his answer of 6 Oct 2026) */
        if (q.fmt === "building-find" && pub.options) pub.options = pub.options.map((o, i) => ({ ...o, text: fmt("srv:compass:building-n", "Building {n}", { n: i + 1 }) }));
        if (q.fmt === "offcampus-find" && pub.options) pub.options = pub.options.map((o, i) => ({ ...o, text: fmt("srv:compass:place-n", "Place {n}", { n: i + 1 }) }));
        return { ...pub, why, rewardNow, ask: q.rids.filter((r) => !(self.get(r) || {}).fam), intro: q.rids.filter((r) => !(self.get(r) || {}).disc) };
      });
      /* AM8-2 — a chosen mode that ran out says so; the browser tells the member and offers another mode */
      return ok({ questions: qs, allowance, short: cpShortOf(focus, qs.length, n) });
    },
  },

  /* ---------- compassFamiliar · tier `user` ----------
     What a member STATES about one resource: familiarity, their optional experience answer, or
     that they finished its introduction. Pays nothing, proves nothing, and is nobody else's to read.
     Written as maintenance so that the change history — which administrators read — never holds a
     line saying who knows or has used which service. */
  compassFamiliar: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const rid = String(body.rid || "");
      if (!BANK_RIDS.includes(rid)) return no(MSG.noResource());
      const fam = body.fam === undefined ? null : String(body.fam);
      if (fam !== null && fam !== "" && !CP_FAMILIAR.includes(fam)) return no(MSG.noResource());
      let exp = null;
      if (body.exp !== undefined) {
        const list = Array.isArray(body.exp) ? [...new Set(body.exp.map(String))] : [];
        if (list.some((x) => !CP_EXPERIENCE.includes(x))) return no(MSG.noResource());
        if (list.length > 1 && list.some((x) => CP_EXP_ALONE.includes(x))) return no(MSG.expAlone());
        exp = list;
      }
      const disc = body.disc === true;
      const row = await asMaintenance(() => sql`
        INSERT INTO compass_self (username, rid, fam, exp, disc_at, at)
        VALUES (${me}, ${rid}, ${fam || ""}, ${exp || []}::text[], ${disc ? new Date().toISOString() : null}::timestamptz, NOW())
        ON CONFLICT (username, rid) DO UPDATE SET
          fam = CASE WHEN ${fam !== null}::boolean THEN EXCLUDED.fam ELSE compass_self.fam END,
          exp = CASE WHEN ${exp !== null}::boolean THEN EXCLUDED.exp ELSE compass_self.exp END,
          disc_at = COALESCE(compass_self.disc_at, EXCLUDED.disc_at),
          at = NOW()
        RETURNING fam, exp, disc_at`);
      const r = row[0];
      return ok({ rid, fam: r.fam, exp: r.exp || [], disc: !!r.disc_at });
    },
  },

  /* ---------- compassForget · tier `user` ---------- a member clears what they said: one resource, or all. */
  compassForget: {
    tier: "user",
    async run({ body, session }) {
      const rid = String(body.rid || "");
      const n = await asMaintenance(() => (rid
        ? sql`DELETE FROM compass_self WHERE username = ${session.u} AND rid = ${rid} RETURNING rid`
        : sql`DELETE FROM compass_self WHERE username = ${session.u} RETURNING rid`));
      return ok({ cleared: n.length });
    },
  },

  /* ---------- compassSubmit · tier `user` ----------
     ONE ANSWER, MARKED HERE, PAID AT MOST ONCE. `aid` is the answer's own id from the browser; an
     answer sent twice (a resend after a dropped connection, a second tab, a resumed round) finds
     its row and gets back what was saved. A question withdrawn since the round began is neither
     counted nor held against anybody. A reward needs, all at once: the question may pay, it is not
     a Second Look, today's allowance has a slot, and none of its resource-objectives has paid
     today — claimed in one statement each, so two tabs cannot both take the last slot. Points are
     the marks earned (never below zero); coins are one for finishing the question and more for
     full marks. A points boost that works in Compass multiplies the points and uses up one of its answers (CP_BOOSTS, above);
     no other shop item is read or consumed here. */
  compassSubmit: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const cx = await context();
      if (!cx.eff.resourceQuiz) return no(MSG.off());
      const aid = cleanId(body.aid), rnd = cleanId(body.rnd);
      const q = BY_ID.get(String(body.qid || ""));
      if (!q || !aid) return no(MSG.noQuestion());
      const saved = await sql`SELECT * FROM compass_attempts WHERE player = ${me} AND aid = ${aid}`;
      /* AM12-4 — a pin's distance from the building, measured by the one marking rule and sent with the result (the attempt
         row keeps the points, not the pin, so a repeat of the same answer is measured again from the same pin) */
      const pinDist = (picks) => { if (q.pick !== "pin") return {}; const g0 = cpGrade(q, picks, 0); return g0 ? { pinDist: g0.mark.dist } : {}; };
      if (saved.length) return ok({ ...(await resultOf(me, q, saved[0], cx, true)), ...pinDist(body.picks) });
      const sd = standing(q, cx);
      if (!sd.show) return ok({ result: { aid, qid: q.id, withdrawn: true, why: sd.state !== "ok" ? sd.state : sd.status } });
      const g = cpGrade(q, body.picks, cx.st.points[q.level]);
      if (!g) return no(MSG.choose());
      const retry = body.retry === true, assisted = body.assisted === true || retry, open = body.open === true || !!q.open;
      const ins = await asMaintenance(() => sql`
        INSERT INTO compass_attempts (player, aid, rnd, qid, scn, qv, src, rids, obj, level, earned, max_pts, ok, assisted, open_src, retry)
        VALUES (${me}, ${aid}, ${rnd}, ${q.id}, ${q.scn || q.id}, ${q.v || 1}, ${q.src || ""}, ${q.rids}::text[], ${q.obj}, ${q.level}, ${g.earned}, ${g.max}, ${g.full}, ${assisted}, ${open}, ${retry})
        ON CONFLICT (player, aid) DO NOTHING RETURNING *`);
      if (!ins.length) {
        const again = await sql`SELECT * FROM compass_attempts WHERE player = ${me} AND aid = ${aid}`;
        return ok({ ...(await resultOf(me, q, again[0], cx, true)), ...pinDist(body.picks) });
      }
      let why = "";
      if (retry) why = "retry";
      else if (!sd.pays) why = "practice";
      else why = await claim(me, q, aid, cx.st);
      let row = ins[0], mult = 1;
      if (!why) {
        const act = await boostsOf(me, cx.eff);
        mult = act.length ? multOf(act.map((x) => PQ_SHOP[x.item].pct)) : 1;
        const points = g.earned + Math.floor(g.earned * (mult - 1)), coins = cpCoins(g, cx.st);
        if (act.length) {
          await asMaintenance(() => sql`UPDATE people_quiz_items SET uses_left = uses_left - 1, state = CASE WHEN uses_left <= 1 THEN 'used' ELSE state END
                                         WHERE id = ANY(${act.map((x) => x.id)}) AND state = 'active' AND uses_left > 0`);
        }
        /* FTB-3 — one shared points total and wallet, the Compass board, its own source: so Find That Building! can be
           filtered in the Compass standings and never reads as a resource answer anywhere */
        const bld = cpIsBuilding(q.fmt), ocmQ = cpIsOffcampus(q.fmt);
        await asMaintenance(() => award({ username: me, source: bld ? "compass-building" : ocmQ ? "compass-offcampus" : "compass", ref: q.id, dkey: `compass:${me}:${aid}`, points, coins, board: "compass",
                                          reason: bld ? MSG.reasonBuilding() : ocmQ ? MSG.reasonOffcampus() : MSG.reason() }));
        row = (await asMaintenance(() => sql`UPDATE compass_attempts SET paid = TRUE, points = ${points}, coins = ${coins} WHERE id = ${row.id} RETURNING *`))[0];
      } else {
        row = (await asMaintenance(() => sql`UPDATE compass_attempts SET why = ${why} WHERE id = ${row.id} RETURNING *`))[0];
      }
      /* THE ROUND BONUS: a round whose every question paid, at most `roundsPerDay` a day. An empty
         round, a round of practice, or a round finished after the day's allowance pays nothing. */
      let roundCoins = 0;
      if (row.paid && rnd) {
        const n = await sql`SELECT COUNT(*)::int AS n FROM compass_attempts WHERE player = ${me} AND rnd = ${rnd} AND paid`;
        const al = await allowanceOf(me, cx.st);
        if (n[0].n === cx.st.roundSize && al.rounds < cx.st.coins.roundsPerDay && cx.st.coins.round > 0) {
          const r = await asMaintenance(() => award({ username: me, source: "compass-round", ref: rnd, dkey: `compass-round:${me}:${rnd}`, points: 0, coins: cx.st.coins.round, reason: MSG.reasonRound() }));
          if (r) roundCoins = r.coins;
        }
      }
      return ok({ ...(await resultOf(me, q, row, cx, false)), ...pinDist(body.picks), roundCoins, mult: row.paid ? mult : 1, boost: boostView(await boostsOf(me, cx.eff)) });
    },
  },

  /* ---------- compassFlag WAS RETIRED 7 October 2026 (REPORTS-7OCT) ----------
     "Flag an Issue" after an answer became the flag under every question, which opens Report an Issue and writes an
     issue report (netlify/actions/reports.mjs) carrying the member's own words, which a bare flag never did. The
     `compass_flags` rows already written stay where they are, and adminCompass below still counts them. */

  /* ---------- compassHint · tier `user` ----------
     BC-12.13. One hint for the answer being built: one link, one ordering rule, or the source section for this turn of a
     route. A read — nothing is written; the browser sends the answer as assisted, and an assisted answer is never
     unaided evidence. Free, like Learn First: basic learning help never costs coins and never uses up a shop item. */
  compassHint: {
    tier: "user",
    async run({ body }) {
      const cx = await context();
      if (!cx.eff.resourceQuiz) return no(MSG.off());
      const q = BY_ID.get(String(body.qid || ""));
      if (!q || !standing(q, cx).show) return no(MSG.noQuestion());
      const h = cpHintOf(q, body.have, String(body.at || ""));
      if (!h) return no(MSG.noHint());
      return ok({ qid: q.id, hint: h });
    },
  },

  /* ---------- compassLeaders · tier `user` ---------- the Compass board for one period. A read. */
  compassLeaders: {
    tier: "user",
    async run({ body, session }) {
      const cx = await context();
      if (!cx.eff.resourceQuiz || !cx.eff.resourceBoard) return no(MSG.boardOff());
      const span = ["today", "week", "term", "all"].includes(body.span) ? body.span : "week";
      return ok({ leaders: await leadersOf(session.u, span, 10, body.only === "buildings" ? "buildings" : body.only === "offcampus" ? "offcampus" : "resources") });
    },
  },

  /* ---------- adminCompass · tier `super` ---------- settings and every question's standing, for Recognition › Compass. */
  adminCompass: {
    tier: "super",
    async run() {
      const cx = await context();
      const flags = (await kvGet("compass_flags", [])) || [];
      /* REPORTS-7OCT — the count beside a question is the flags raised before 7 October 2026, when compassFlag was
         retired, plus every open issue report on it (netlify/actions/reports.mjs). */
      const reported = await openReportsByQuestion();
      /* BC-08 — how members have done, as a group: distinct members who answered, and who got it
         fully right, per question. Counts only; never who. */
      const tally = new Map((await sql`
        SELECT qid, COUNT(DISTINCT player)::int AS n, COUNT(DISTINCT player) FILTER (WHERE ok)::int AS ok
          FROM compass_attempts GROUP BY qid`).map((r) => [r.qid, r]));
      const questions = BANK.map((q) => {
        const sd = standing(q, cx);
        return { id: q.id, fmt: q.fmt, level: q.level, obj: q.obj, rids: q.rids, prompt: q.prompt, state: sd.state, status: sd.status,
                 show: sd.show, pays: sd.pays, review: cx.review[q.id] || null, flags: flags.filter((f) => f.qid === q.id).length + (reported.get(q.id) || 0),
                 content: reviewContent(q), stat: statOf(tally.get(q.id), cx.st.minGroup) };
      });
      /* FTB-1 — a building record (`kind: "building"`) is listed with the location records it is approved beside */
      const locations = Object.values(CP_LOCATIONS).map((l) => ({ id: l.id, kind: l.kind || "", rid: l.rid, place: l.place, building: l.building, address: l.address,
        access: l.access, conditions: l.conditions, source: l.source, verified: l.verified, standing: locStanding(l.id, cx.review) }));
      return ok({ settings: cx.st, questions, locations, names: NAME_OF,
                  features: { resourceQuiz: !!cx.eff.resourceQuiz, resourceBoard: !!cx.eff.resourceBoard } });
    },
  },
  /* ---------- adminCompassSave · tier `super` ---------- the game's settings. */
  adminCompassSave: {
    tier: "super",
    async run({ body }) {
      const before = await compassSettings();
      /* A MIX MUST ADD UP (AM6-5, master prompt §13 "ensure the total remains valid"): one sent with the round size it
         is for, or the size stored, that does not sum to it is refused rather than quietly replaced by the default. */
      const inc = body.settings && typeof body.settings === "object" ? body.settings : {};
      if (inc.mix && typeof inc.mix === "object") {
        const size = Math.trunc(Number(inc.roundSize != null ? inc.roundSize : before.roundSize));
        const m = inc.mix, sum = ["familiar", "fresh", "review"].reduce((t, k) => t + Math.trunc(Number(m[k])), 0);
        if (!(sum === size && ["familiar", "fresh", "review"].every((k) => Number.isInteger(Number(m[k])) && Number(m[k]) >= 0)))
          return no(fmt("srv:compass:mix", "Unable to Save. The mix must add up to the round's {n} questions.", { n: size }));
      }
      const after = await saveCompassSettings(inc);
      return ok({ settings: after, _log: { prev: before } });
    },
  },
  /* ---------- adminCompassReview · tier `super` ----------
     Approve or withdraw one question. An approval is given to the evidence the question stands on
     NOW, and lapses by itself if that evidence changes; a question whose evidence has already
     changed cannot be approved until it is rewritten and re-stamped. */
  adminCompassReview: {
    tier: "super",
    async run({ body, session }) {
      /* A LOCATION RECORD (BC-08): approve it, or put it back to unreviewed. */
      if (body.lid !== undefined) {
        const lid = String(body.lid || "");
        const rec = Object.prototype.hasOwnProperty.call(CP_LOCATIONS, lid) ? CP_LOCATIONS[lid] : null;
        const lstatus = ["approved", "draft"].includes(body.status) ? body.status : "";
        if (!rec || !lstatus) return no(fmt("srv:compass:no-location", "Unable to Save. That location record is not in the game."));
        const cxl = await context();
        const reviewL = { ...cxl.review };
        if (lstatus === "draft") delete reviewL["loc:" + lid];
        else reviewL["loc:" + lid] = { status: "approved", src: cpEvHash(rec, LOC_FIELDS), by: session.u, at: new Date().toISOString() };
        await kvSet("compass_review", reviewL);
        return ok({ lid, status: lstatus, standing: locStanding(lid, reviewL), _log: { target: lid, prev: { record: cxl.review["loc:" + lid] || null } } });
      }
      const q = BY_ID.get(String(body.qid || ""));
      if (!q) return no(MSG.noQuestion());
      const status = ["approved", "withdrawn", "draft"].includes(body.status) ? body.status : "";
      if (!status) return no(MSG.noQuestion());
      const cx = await context();
      /* A map question rests on its location records: none of them may be unreviewed (BC-08). */
      if (status === "approved" && (q.ev || []).some((e) => e.lid && !["checked", "approved"].includes(locStanding(e.lid, cx.review)))) {
        return no(fmt("srv:compass:loc-first", "Unable to Approve. Approve the location record this question uses first."));
      }
      if (status === "approved" && cpQuestionState(q, cx.cat, CP_LOCATIONS) !== "ok") {
        return no(fmt("srv:compass:cannot-approve", "Unable to Approve. This question's resource has changed or is hidden. Rewrite it first."));
      }
      const review = { ...cx.review };
      if (status === "draft") delete review[q.id];
      else review[q.id] = { status, src: cpSrcOf(q, cx.cat, CP_LOCATIONS), v: Number(q.v) || 1, by: session.u, at: new Date().toISOString() };
      await kvSet("compass_review", review);
      return ok({ qid: q.id, status, _log: { prev: cx.review[q.id] || null } });
    },
  },
  /* ---------- adminCompassReviewBulk · tier `super` ----------
     BC-15, his answer of 5 October 2026, §2: "Approve selected" for questions and location records, "the same tier as
     single approval. Each question is still checked for current sources and logged in Change History exactly as a single
     approval is; a question whose sources changed is refused by name, not approved." Every item goes through the single
     approval's own checks; one that fails is refused with its reason and the rest still apply. Location records go first,
     so a map question approved in the same press may rest on a location approved with it. Each approval is written as
     its own Change History row, shaped exactly as adminCompassReview's (`_logs`, written by the router one row each). */
  adminCompassReviewBulk: {
    tier: "super",
    async run({ body, session }) {
      const items = (Array.isArray(body.items) ? body.items : []).filter((x) => x && typeof x === "object").slice(0, 600);
      if (!items.length) return no(fmt("srv:compass:bulk-none", "Unable to Approve. Choose at least one question or location record."));
      const cx = await context();
      const review = { ...cx.review }, now = new Date().toISOString();
      const results = [], logs = [];
      const ordered = items.filter((x) => x.lid !== undefined).concat(items.filter((x) => x.lid === undefined));
      for (const it of ordered) {
        if (it.lid !== undefined) {
          const lid = String(it.lid || "");
          const rec = Object.prototype.hasOwnProperty.call(CP_LOCATIONS, lid) ? CP_LOCATIONS[lid] : null;
          if (!rec) { results.push({ lid, ok: false, error: fmt("srv:compass:no-location", "Unable to Save. That location record is not in the game.") }); continue; }
          const prev = review["loc:" + lid] || null;
          review["loc:" + lid] = { status: "approved", src: cpEvHash(rec, LOC_FIELDS), by: session.u, at: now };
          results.push({ lid, ok: true });
          logs.push({ action: "adminCompassReview", body: { action: "adminCompassReview", lid, status: "approved" },
                      result: { ok: true, lid, status: "approved", _log: { target: lid, prev: { record: prev } } } });
          continue;
        }
        const q = BY_ID.get(String(it.qid || ""));
        if (!q) { results.push({ qid: String(it.qid || ""), ok: false, error: MSG.noQuestion() }); continue; }
        if ((q.ev || []).some((e) => e.lid && !["checked", "approved"].includes(locStanding(e.lid, review)))) {
          results.push({ qid: q.id, ok: false, error: fmt("srv:compass:loc-first", "Unable to Approve. Approve the location record this question uses first.") }); continue;
        }
        if (cpQuestionState(q, cx.cat, CP_LOCATIONS) !== "ok") {
          results.push({ qid: q.id, ok: false, error: fmt("srv:compass:cannot-approve", "Unable to Approve. This question's resource has changed or is hidden. Rewrite it first.") }); continue;
        }
        const prev = review[q.id] || null;
        review[q.id] = { status: "approved", src: cpSrcOf(q, cx.cat, CP_LOCATIONS), v: Number(q.v) || 1, by: session.u, at: now };
        results.push({ qid: q.id, ok: true });
        logs.push({ action: "adminCompassReview", body: { action: "adminCompassReview", qid: q.id, status: "approved" },
                    result: { ok: true, qid: q.id, status: "approved", _log: { prev } } });
      }
      if (logs.length) await kvSet("compass_review", review);
      return ok({ results, approved: logs.length, refused: results.length - logs.length, _logs: logs });
    },
  },
};

/* What the browser may learn once an answer is in: the accepted answers, in the question's own shape. */
function acceptOf(q) {
  if (q.pick === "parts") return Object.fromEntries(q.parts.map((p) => [p.id, p.accept]));
  if (q.pick === "order") return { before: q.before, example: q.example };
  if (q.pick === "combo") return { fit: q.fit, accept: q.accept };
  if (q.pick === "route") return { ends: q.ends };
  /* AM12-4 — a pin's answer is the building's footprint, sent only once the pin is in: the browser draws it and measures
     the player's own pin against it (the points are the server's, already marked) */
  if (q.pick === "pin") return { fp: (q.pin && q.pin.fp) || [] };
  return q.accept;
}
/* What one saved attempt says, with the marking and explanation the browser could not have. */
async function resultOf(me, q, row, cx, dup) {
  const [atts, self, allowance, wallet] = await Promise.all([attemptsOf(me), selfOf(me), allowanceOf(me, cx.st), walletOf(me)]);
  const progress = progressOf(atts, self, cx.st, chiDay());
  return {
    result: {
      aid: row.aid, qid: q.id, dup, earned: row.earned, max: row.max_pts, full: row.ok, paid: row.paid, points: row.points, coins: row.coins,
      why: row.why || "", accept: acceptOf(q),
      explain: q.explain, cards: q.rids.map((rid) => cardOf(rid, cx.cat)),
      stages: Object.fromEntries(q.rids.map((rid) => [rid, progress[rid] ? progress[rid].stage : ""])),
    },
    allowance, wallet,
  };
}

/* THE CLAIM, in two statements that each decide alone. The slot's primary key settles a race for
   the last slot; the pairs' primary key settles a race for the same resource-objective. Returns ""
   when the reward may be paid, "cap" or "repeat" when it may not — and gives back the slot a lost
   pair race took, so the allowance is never spent on nothing. */
async function claim(me, q, aid, st) {
  const today = chiDay();
  const pairs = q.pairs.map(pairKey);
  const taken = await sql`SELECT 1 FROM compass_pairs WHERE username = ${me} AND day = ${today}::date AND pair = ANY(${pairs}) LIMIT 1`;
  if (taken.length) return "repeat";
  /* Two tabs can read the same highest slot at once; the loser's insert finds the key taken and
     simply tries the next number, so a race never reads as a full allowance. */
  let slot = [];
  for (let i = 0; i < 3 && !slot.length; i++) {
    slot = await asMaintenance(() => sql`
      INSERT INTO compass_slots (username, day, slot, aid)
      SELECT ${me}::text, ${today}::date, COALESCE(MAX(slot), 0) + 1, ${aid}::text FROM compass_slots WHERE username = ${me} AND day = ${today}::date
      HAVING COALESCE(MAX(slot), 0) + 1 <= ${st.dayCap}::int
      ON CONFLICT DO NOTHING RETURNING slot`);
    if (!slot.length) {
      const n = await sql`SELECT COUNT(*)::int AS n FROM compass_slots WHERE username = ${me} AND day = ${today}::date`;
      if (n[0].n >= st.dayCap) return "cap";
    }
  }
  if (!slot.length) return "cap";
  const got = await asMaintenance(() => sql`
    INSERT INTO compass_pairs (username, day, pair, aid)
    SELECT ${me}::text, ${today}::date, p, ${aid}::text FROM unnest(${pairs}::text[]) AS p
    ON CONFLICT DO NOTHING RETURNING pair`);
  if (got.length !== pairs.length) {
    await asMaintenance(async () => {
      await sql`DELETE FROM compass_pairs WHERE username = ${me} AND day = ${today}::date AND aid = ${aid}`;
      await sql`DELETE FROM compass_slots WHERE username = ${me} AND day = ${today}::date AND aid = ${aid}`;
    });
    return "repeat";
  }
  return "";
}

/* PAYING BACK WHAT THE DAILY ALLOWANCE STOPPED — his answer of 7 Oct 2026, "Pay them once" (adminRewardsBackpay in
   netlify/actions/rewards.mjs). The allowance was twenty paid questions a day until that day, and an answer it stopped is
   a row here with `why = 'cap'` and nothing paid. Each is paid what it earned then — its marks as points, the answer coin
   and the full-marks coins, no boost, since none was used up — under the key a paid answer takes, dated the day it was
   given. THE PAIR RULE STILL HOLDS: a resource and skill pays once a day, so an answer whose pair was paid that day, by an
   answer at the time or one paid back before it, is passed over, and each one paid back claims its pairs for its day.
   Nothing is paid back while Badger Compass is switched off, nor to an account no longer active. `apply: false` counts
   and writes nothing. Twin: mockCompassBackpay in repo/assets/js/app.js. */
export async function compassBackpay({ apply = false } = {}) {
  const cx = await context();
  let answers = 0, points = 0, coins = 0;
  const people = new Set(), claimed = new Set();
  if (!cx.eff.resourceQuiz) return { answers, points, coins, people: [] };
  const rows = await sql`
    SELECT a.id, a.player, a.aid, a.qid, a.rids, a.obj, a.earned, a.max_pts, a.ok,
           to_char(a.at AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS day
      FROM compass_attempts a JOIN people p ON p.username = a.player AND p.active = TRUE
     WHERE a.why = 'cap' AND NOT a.paid AND NOT a.retry
     ORDER BY a.at, a.id`;
  for (const r of rows) {
    const q = BY_ID.get(r.qid);
    const pairs = (q ? q.pairs : (r.rids || []).map((rid) => [rid, r.obj])).map(pairKey);
    if (pairs.some((p) => claimed.has(`${r.player}|${r.day}|${p}`))) continue;
    const taken = await sql`SELECT 1 FROM compass_pairs WHERE username = ${r.player} AND day = ${r.day}::date AND pair = ANY(${pairs}) LIMIT 1`;
    if (taken.length) continue;
    const pts = r.earned, cns = cpCoins({ earned: r.earned, max: r.max_pts, full: r.ok }, cx.st);
    if (!(pts + cns)) continue;
    if (apply) {
      const bld = cpIsBuilding(q ? q.fmt : ""), ocmQ = cpIsOffcampus(q ? q.fmt : "");
      const row = await award({ username: r.player, source: bld ? "compass-building" : ocmQ ? "compass-offcampus" : "compass", ref: r.qid, dkey: `compass:${r.player}:${r.aid}`,
                                points: pts, coins: cns, board: "compass", earnedOn: r.day, reason: bld ? MSG.reasonBuildingBack() : ocmQ ? MSG.reasonOffcampusBack() : MSG.reasonBack() });
      if (!row) continue;
      await sql`INSERT INTO compass_pairs (username, day, pair, aid)
                SELECT ${r.player}::text, ${r.day}::date, p, ${r.aid}::text FROM unnest(${pairs}::text[]) AS p ON CONFLICT DO NOTHING`;
      await sql`UPDATE compass_attempts SET paid = TRUE, points = ${pts}, coins = ${cns} WHERE id = ${r.id}`;
    }
    pairs.forEach((p) => claimed.add(`${r.player}|${r.day}|${p}`));
    answers++; points += pts; coins += cns; people.add(r.player);
  }
  return { answers, points, coins, people: [...people] };
}
