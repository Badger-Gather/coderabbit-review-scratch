/* peoplequiz.mjs — WHO'S THAT BADGER? 3 October 2026.
 *
 * A game for learning each other's names, faces, directorates, roles and what people have shared
 * about themselves. Its code names stay `peopleQuiz…` / `people_quiz`, so every action, table and
 * preference keeps one name; the GAME is called "Who's That Badger?" on every screen.
 *
 * The questions are built in the browser from the directory every signed-in member already holds;
 * this file does what the browser cannot be trusted with:
 *   · it says WHO MAY APPEAR — an active account with a profile photo whose owner has not switched
 *     their face out (the `pqOut` preference);
 *   · it MARKS every answer again against the stored roster and decides points and coins, so a
 *     hand-made request cannot award itself a score;
 *   · it runs the INVENTORY — items bought and kept, used when the player chooses, stacked, applied
 *     and used up — and the three weekly modes;
 *   · it adds everything up into the leaderboards, the recognition list and the shared goals.
 * Migration 019 holds the tables.
 *
 * HIS RULINGS OF 3 OCTOBER 2026, AND THE RULE THEY WIDEN. Iron rule 9 said "no click counts, no
 * 'popular', no leaderboards". He asked for all-time, semester and weekly-mode leaderboards, each
 * player's points, how often each face has been matched to its name and each person's recognition
 * rate; coins, an inventory of power-ups that stack, gifts, playful sabotage and weekly modes. His
 * answers to the questions that followed: everyone signed in sees the recognition rates; a member
 * may keep their own face out; the privacy notice gets a quiet correction, not a new version; the
 * game is live on push; a sabotage names its sender; one sender may target the same person at most
 * three times a week; sabotage is ON by default (a member switches it off — `pqSab` reads "off");
 * nobody can be sabotaged who has no points or less than half the sender's; there is no Time Out
 * power-up, because play is asynchronous, but one mode (Treasure Trail) times each question at 20
 * seconds; Squad Boost reaches the buyer's directorate members who played this week.
 * THE LINE IT DOES NOT CROSS — the second half of the rule still holds. A row is written when
 * somebody ANSWERS, BUYS, USES or CLAIMS — acts. Nothing is written because a question, a face, a
 * leaderboard or the weekly pop-up was SHOWN.
 *
 * RECOGNITION IS NOT FOR SALE. Boosts add to `extra`, a separate column. The recognition list reads
 * first, unassisted attempts only: no hint, no Second Chance, no sabotage effect on.
 *
 * ONE ROUND, ONE REQUEST. Answers arrive in a batch at the end of a round, because every write
 * reaches the change log. The browser shows each question's points from its own copy of scoreOf()
 * — repo/assets/js/app.js `pqScore` — and ops/suite_peoplequiz.mjs holds the two equal.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { kvGet, kvSet, kvPrefix, shownName, areaOf, spillRolesOf, inSpill, AREA_IDS, SPILL_ROLES, randomId, isTestProfile,
         isSpillUnlisted } from "../lib/store.mjs";
import { chiDay, chiWeek, chiDayNo, chiTerm, addDays, ledgerTotals, rewardSettings, itemUsable, itemApplies, SAB_ITEMS } from "../lib/rewards.mjs";
import { economySettings, priceOf, breadthPct, coinsForAnswer, ECON_TYPES, TYPE_OF, recentSubjects } from "../lib/economy.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

const MSG = {
  nothing: () => fmt("srv:pquiz:nothing-to-save", "Unable to Save. Answer a question first."),
  tooMany: (n) => fmt("srv:pquiz:daily-limit-n", "Unable to Save. Today's limit of {n} answers is reached. Play again tomorrow.", { n }),
  noItem: () => fmt("srv:pquiz:no-such-item", "Unable to Buy. That item is not in the shop."),
  coins: () => fmt("srv:pquiz:not-enough-coins", "Unable to Buy. Earn more coins by playing, then try again."),
  owned: () => fmt("srv:pquiz:already-owned", "Unable to Buy. You already own this."),
  notHeld: () => fmt("srv:pquiz:not-in-bag", "Unable to Use. That item is not in your inventory."),
  atLimit: () => fmt("srv:pquiz:at-limit", "Unable to Use. Points are already at the 5× limit."),
  nothingToClear: () => fmt("srv:pquiz:nothing-to-clear", "Unable to Use. No effect is on you."),
  noSquad: () => fmt("srv:pquiz:no-squad", "Unable to Use. Nobody else in your directorate has played this week."),
  inPlay: () => fmt("srv:pquiz:used-in-play", "Unable to Use. That item is used during a question."),
  pickTarget: () => fmt("srv:pquiz:choose-a-member", "Unable to Send. Choose a member."),
  notSelf: () => fmt("srv:pquiz:not-yourself", "Unable to Send. Choose someone other than yourself."),
  optIn: () => fmt("srv:pquiz:switch-sabotage-on", "Unable to Send. Switch on Playful Sabotage in quiz settings first."),
  notOpted: () => fmt("srv:pquiz:target-sabotage-off", "Unable to Send. That member has switched off Playful Sabotage."),
  newPlayer: () => fmt("srv:pquiz:target-new", "Unable to Send. That member has not played yet."),
  farBehind: () => fmt("srv:pquiz:target-far-behind", "Unable to Send. That member has less than half your points."),
  busy: () => fmt("srv:pquiz:target-has-effect", "Unable to Send. That member already has an effect on. Try again after it ends."),
  weekly: () => fmt("srv:pquiz:three-a-week", "Unable to Send. You can send this member three effects a week."),
  trailLocked: () => fmt("srv:pquiz:trail-locked", "Unable to Open. Reach this stop on the trail first."),
  trailTaken: () => fmt("srv:pquiz:trail-taken", "Unable to Open. This stop's reward is already claimed."),
  quizOff: () => fmt("srv:pquiz:quiz-off", "Unable to Play. Who's That Badger? is switched off."),
  shopOff: () => fmt("srv:pquiz:shop-off", "Unable to Buy. The shop is switched off."),
  itemOff: () => fmt("srv:pquiz:item-off", "Unable to Use. That power-up is switched off."),
  modesOff: () => fmt("srv:pquiz:modes-off", "Unable to Save. Weekly modes are switched off. Play practice instead."),
  notThisWeek: () => fmt("srv:pquiz:not-this-week", "Unable to Save. That mode is not this week's. Play practice or this week's mode."),
  quoteGone: () => fmt("srv:pquiz:quote-gone", "Unable to Buy. The price was not confirmed in time. Check the price and buy again."),
};

/* ---------- the closed sets ---------- */
export const PQ_FACETS = ["name", "dir", "role", "spill", "year", "major"];
export const PQ_SPILL = ["none"].concat(SPILL_ROLES);   // the roster's own closed list (netlify/lib/store.mjs)
export const PQ_POINTS = { easy: 10, medium: 20, hard: 30 };
export const PQ_BONUS = 20;
export const PQ_CLUE_STEP = 10;
const BONUS_FACETS = ["year", "major", "bio"];
const ROUND_MAX = 20;
/* THE DAY'S ANSWERS are a setting since REWARDS-7OCT round 5: rewardSettings().quiz.dayMax, 300 to start (netlify/lib/rewards.mjs, quizOf). */

/* THE SHOP. `cost` in coins. `use` says how an item is used:
     self    used from the inventory on yourself       gift   sent to another member
     squad   used on your directorate's players         sab    sent to another member, playfully
     play    used on a question while you play          clear  ends a sabotage effect on you
     look    a cosmetic, kept for good
   `lasts` is a duration in COMPLETED QUESTIONS; `pct` a points bonus that adds to others; `bonus` a
   fixed number of points. The client prints every price and duration from this table. */
export const PQ_SHOP = {
  boost:    { use: "self",  lasts: 3, pct: 100 },
  paw:      { use: "gift",  lasts: 3, pct: 50 },
  brainy:   { use: "self",  bonus: 30 },
  spark:    { use: "self",  lasts: 5, bonus: 25 },
  shield:   { use: "self" },
  clear:    { use: "clear" },
  squad:    { use: "squad", bonus: 20 },
  double:   { use: "play" },
  nametag:  { use: "play" },
  detective:{ use: "play" },
  retry:    { use: "play" },
  fog:      { use: "sab", lasts: 3 },
  scramble: { use: "sab", lasts: 3 },
  disguise: { use: "sab", lasts: 3 },
  flip:     { use: "sab", lasts: 3 },
  /* PROFILE RINGS — his Priority 2 of 3 October 2026, 23:20: more than red and gold, a few that
     glow. Each is bought once and worn by choice (the `pqFrame` preference). A ring is drawn
     OUTSIDE the photo, so no ring covers a face. */
  "frame-red":     { use: "look" }, "frame-gold":    { use: "look" }, "frame-blue":   { use: "look" },
  "frame-green":   { use: "look" }, "frame-purple":  { use: "look" }, "frame-teal":   { use: "look" },
  "frame-silver":  { use: "look" }, "frame-rainbow": { use: "look" },
  "glow-teal":     { use: "look" }, "glow-gold":     { use: "look" }, "glow-rainbow": { use: "look" },
  "badge-ace":      { use: "look" },
  "cheer-confetti": { use: "look" },
};
/* PRICES ARE NOT IN THIS TABLE ANY MORE. Every price comes from netlify/lib/economy.mjs — a base,
   a floor and a ceiling per item, adjusted modestly for the player, or a super admin's fixed
   price — so the board sends each player their own `cost`, and a purchase is charged the price
   that player confirmed (peopleQuizQuote). */
export const LOOKS = Object.keys(PQ_SHOP).filter((k) => PQ_SHOP[k].use === "look");
export const RINGS = LOOKS.filter((k) => /^(frame|glow)-/.test(k));
/* WHERE EACH ITEM WORKS, his round-4 rule ("Define which shop items work in each quiz"). Coins are
   one wallet across the intranet; a power-up activates only where its effect is supported. Every
   item today works in Who's That Badger? ("wtb"); a future Resource Quiz lists its own id on the
   items it supports, and its submit applies only those. */
for (const it of Object.values(PQ_SHOP)) it.works = ["wtb"];
/* BADGER COMPASS (BC-07, master prompt §11) applies the two points boosts — the Point Boost and a gifted Helping Paw —
   and nothing else: hints, Second Chance and sabotage are this game's own, never consumed by a Compass answer. */
for (const k of ["boost", "paw"]) PQ_SHOP[k].works = ["wtb", "compass"];
const SAB = SAB_ITEMS;
const HINTS = ["double", "nametag", "detective", "retry"];
const WAITING = ["brainy", "squad", "shield"];   // wait for their moment rather than counting down
export const PQ_CAP = 5;
const SAB_WEEK = 3;
const SAB_FLOOR = 0.5;
export const PQ_RECOG_MIN = 3;
export const LEADERS_N = 10;

/* COINS — every per-answer amount is in netlify/lib/economy.mjs and set in Admin › Recognition.
   The relay's stage pay stays a constant: it is COUNTED from the answers, never stored, so a new
   rate would rewrite every past week's balance. */
const COIN_RELAY = 10;
export const PQ_DAILY = ["dir", "name", "role", "spill", "year"];

/* THE WEEKLY MODES rotate by week; standard practice is always available. */
export const PQ_MODES = ["mystery", "trail", "relay"];
const TRAIL_STOPS = 6, TRAIL_CHESTS = [2, 4, 6];
export const PQ_TRAIL = { sure: 5, mystery: [[50, 2], [35, 10], [15, 25]] };
export const PQ_RELAY = [["name", 30], ["dir", 25], ["role", 20], ["spill", 15], ["year", 15]];

/* THE THREE GAME FORMATS — WTB-33, WTB-34, WTB-35 (his addendum of 4 October 2026, §4), built 5 October 2026.
 *   connect · three or four faces, each connected to ONE name, directorate or role (a name goes to one face only)
 *   build   · one face: one name, one directorate, one role where the roster has one, and EVERY SPILL role they hold
 *   sort    · four to six faces placed into two or three directorate or role groups; a person may belong to several
 * Badger Relay (WTB-36) is a short round of these and the existing kinds, built in the browser, with no marking of its own.
 * SHOWING SEVERAL FACES IS NEVER SEVERAL RECOGNITION SUCCESSES: connect and sort carry no subject and test no name. Build
 * is one face named in full, so it counts exactly as a face-to-text name question does. Every format refuses a shape in
 * which choosing everything would earn full marks. The browser's twins are in repo/assets/js/app.js (pqScore, mockPqMark). */
export const PQ_GAME_FMTS = ["connect", "build", "sort"];
const CONNECT_FACETS = ["name", "dir", "role"];
const SORT_FACETS = ["dir", "role", "spill"];

/* ---------- the scoring rule (one of two copies — see the header) ----------
 * DIFFICULTY: easy = the name alone · medium = one other thing alone · hard = two or more, and
 * every "Who am I?". POINTS = points per part × parts earned (select-all: +1 per right face, −1 per
 * wrong face, never below 0), plus PQ_BONUS on full marks for a class-year, major or biography
 * question. WHO AM I: PQ_CLUE_STEP × (clues − clues shown + 1), right or nothing. */
export function scoreOf(g) {
  /* THE GAME FORMATS: per part as below — a connection, a placement, or one row of a build. Connect: one part per face,
     a wrong or empty connection earns nothing for that face. Sort, and a build's SPILL roles: select-all, +1 per right
     placement, −1 per wrong one, never below 0. A build is hard; connect is easy for names and medium otherwise; sort is
     medium. No bonus. */
  if (g && PQ_GAME_FMTS.includes(g.fmt)) {
    const asks = (g.asks || []).filter((a) => PQ_FACETS.includes(a));
    const level = g.fmt === "build" ? "hard" : (g.fmt === "connect" && asks[0] === "name" ? "easy" : "medium");
    const per = PQ_POINTS[level];
    const n = (v) => Math.max(0, Math.trunc(Number(v) || 0));
    const truth = n(g.truth), good = n(g.good), bad = n(g.bad);
    let parts, earned, wrong;
    if (g.fmt === "connect") {
      parts = truth; earned = Math.min(parts, good); wrong = parts - earned;
    } else {
      const singles = g.fmt === "build" ? asks.filter((a) => a !== "spill") : [];
      const hits = singles.filter((a) => g.right && g.right[a] === true).length;
      parts = singles.length + truth;
      earned = hits + Math.max(0, Math.min(truth, good - bad));
      wrong = singles.length - hits + bad;
    }
    const full = parts > 0 && earned === parts && wrong === 0;
    return { level, per, parts, max: per * parts, worth: per * parts, points: per * earned, full, bonus: 0 };
  }
  if (g && g.fmt === "who") {
    const clues = Math.max(1, Math.min(5, Math.trunc(Number(g.clues) || 0)));
    const shown = Math.max(1, Math.min(clues, Math.trunc(Number(g.shown) || 0)));
    const max = PQ_CLUE_STEP * clues;
    const worth = PQ_CLUE_STEP * (clues - shown + 1);
    const right = g.pickedRight === true;
    return { level: "hard", per: PQ_CLUE_STEP, parts: 1, max, worth, points: right ? worth : 0, full: right, bonus: 0 };
  }
  const all = PQ_FACETS.concat(["bio"]);
  const asks = ((g && g.asks) || []).filter((a) => all.includes(a));
  const level = asks.length >= 2 ? "hard" : (asks[0] === "name" ? "easy" : "medium");
  const per = PQ_POINTS[level];
  const bonus = asks.some((a) => BONUS_FACETS.includes(a)) ? PQ_BONUS : 0;
  let parts, earned, wrong = 0;
  if (g.fmt === "f2t") {
    parts = asks.length;
    earned = asks.filter((a) => g.right && g.right[a] === true).length;
    wrong = parts - earned;
  } else if (asks.includes("name") || asks.includes("bio")) {
    parts = 1;
    earned = g.pickedRight === true ? 1 : 0;
    wrong = 1 - earned;
  } else {
    parts = Math.max(0, Math.trunc(Number(g.truth) || 0));
    const good = Math.max(0, Math.trunc(Number(g.good) || 0));
    wrong = Math.max(0, Math.trunc(Number(g.bad) || 0));
    earned = Math.max(0, Math.min(parts, good - wrong));
  }
  const full = parts > 0 && earned === parts && wrong === 0;
  const max = per * parts + (parts > 0 ? bonus : 0);
  return { level, per, parts, max, worth: max, points: per * earned + (full ? bonus : 0), full, bonus };
}

/* THE STACKING RULE: points bonuses ADD — a +100% boost and a +50% gift make 2.5× — and the total
   stops at 5×. Applied to the points one question earned, never to a total or to coins. */
export function multOf(pcts) {
  const sum = (pcts || []).reduce((n, p) => n + (Number(p) || 0), 0);
  return Math.min(PQ_CAP, 1 + sum / 100);
}
const pctOf = (it) => (PQ_SHOP[it] && PQ_SHOP[it].pct) || 0;

/* ---------- who may appear, and what is known about them ---------- */
/* A PERSON'S SPILL ANSWER IS A LIST — his ruling of 3 October 2026, 23:10, that a person may hold
   more than one SPILL role (WTB-19). ["none"] for somebody not in SPILL; their roles, in the
   roster's order, for somebody who holds any; and [] for somebody in the SPILL directorate whose
   role has not been written down — they are never asked about, rather than guessed. Every
   comparison goes through has() below, so holding two roles makes either one right. */
function spillAnswer(prof) {
  const roles = spillRolesOf(prof);
  if (roles.length) return roles;
  return inSpill(prof) ? [] : ["none"];
}
export function yearOf(s) { const m = /\b(20\d\d)\b/.exec(String(s || "")); return m ? m[1] : ""; }
const clip = (s, n) => String(s == null ? "" : s).trim().slice(0, n);
export function bioHas(bio, word) {
  const w = String(word || "").toLowerCase();
  if (!/^[a-z]{3,20}$/.test(w)) return false;
  return new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(String(bio || "").toLowerCase());
}
/* ABBREVIATED NAMES — his brief of 3 October 2026, 23:03 (WTB-24). Four ways to show a name:
   full · ii (initials, "J. D.") · il (first initial and last name, "J. Doe") · fl (first name and
   last initial, "Jane D."). The browser's twin is pqNameAs() in repo/assets/js/app.js. A name
   with one word has only its full form. */
export const NAME_FMTS = ["full", "ii", "il", "fl"];
export function nameAs(name, f) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (f === "full" || !f || words.length < 2) return words.join(" ");
  const first = words[0], last = words[words.length - 1];
  const ini = (w) => w.charAt(0).toUpperCase() + ".";
  if (f === "ii") return ini(first) + " " + ini(last);
  if (f === "il") return ini(first) + " " + last;
  if (f === "fl") return first + " " + ini(last);
  return words.join(" ");
}
async function poolMap() {
  const rows = await sql`SELECT username, name, profile FROM people WHERE active = TRUE`;
  const photos = new Set((await kvPrefix("photo:"))
    .filter((r) => !/:merged:\d+$/.test(r.key.slice(6)) && r.value)
    .map((r) => r.key.slice(6)));
  const out = new Set((await sql`SELECT username FROM prefs WHERE value->>'pqOut' = '1'`).map((r) => r.username));
  const pool = new Map();
  for (const r of rows) {
    /* AM7-2 — a test account is never a face in the quiz, nor a supporter Badger SPILL has not activated yet */
    if (!photos.has(r.username) || out.has(r.username) || isTestProfile(r.profile) || isSpillUnlisted(r.profile)) continue;
    const prof = r.profile || {};
    pool.set(r.username, {
      name: shownName(r.name || r.username.split("@")[0]),
      area: areaOf(prof), spill: spillAnswer(prof), role: clip(prof.roleLevel, 60),
      year: yearOf(prof.expectedGrad), major: clip(prof.majors, 80), bio: String(prof.bio || ""),
    });
  }
  return pool;
}
const truthOf = (who, f) => (f === "dir" ? who.area : who[f]);
/** Whether a person has a value for a facet at all — a SPILL list that is not empty. */
export function known(who, f) {
  if (f === "spill") return Array.isArray(who.spill) && who.spill.length > 0;
  return !!truthOf(who, f);
}
/** Whether a person's facet matches a value — any of their SPILL roles counts. */
export function has(who, f, v) {
  if (f === "spill") return Array.isArray(who.spill) && who.spill.includes(v);
  return truthOf(who, f) === v;
}
/* WHICH QUESTION TYPES THE ROSTER CAN ASK ABOUT, for the variety factor: a type counts once at
   least two faces (not the player's own) carry it — the name type needs four faces to ask at all.
   The browser's twin is pqAvailable(). A type nobody can be asked about never costs coins. */
export function availableTypes(pool, me) {
  const faces = [...pool.entries()].filter(([e]) => e !== me).map(([, w]) => w);
  const n = (pred) => faces.filter(pred).length;
  const out = [];
  if (faces.length >= 4) out.push("name");
  if (n((w) => w.area) >= 2) out.push("dir");
  if (n((w) => w.role) >= 2) out.push("role");
  if (n((w) => known(w, "spill")) >= 2) out.push("spill");
  if (n((w) => w.bio || w.major) >= 2) out.push("bio");
  if (n((w) => w.year) >= 2) out.push("year");
  return ECON_TYPES.filter((t) => out.includes(t));
}
/* The question types an answer draws on, for the "every answer is one of the types you chose" check. */
function typesOf(ans, m) {
  if (m.graded.fmt === "who") return [...new Set((ans.clues || []).map((c) => TYPE_OF[String((c && c.f) || "")]).filter(Boolean))];
  return [...new Set((m.graded.asks || []).map((f) => TYPE_OF[f]).filter(Boolean))];
}

/* ---------- marking one answer ---------- */
const uniq = (a) => Array.isArray(a) && new Set(a).size === a.length;
const low = (v) => String(v == null ? "" : v).trim().toLowerCase();
const raw = (v) => String(v == null ? "" : v);
function validValue(f, x) {
  if (f === "dir") return AREA_IDS.includes(x);
  if (f === "spill") return PQ_SPILL.includes(x);
  if (f === "year") return /^20\d\d$/.test(x);
  return x.length > 0 && x.length <= 80;
}
/* FIND EVERYONE ASKS FOR AT LEAST THREE — his brief of 3 October 2026, 23:03 (WTB-25): never one or
   two right faces, and when the roster cannot give three the browser builds another kind. */
export const PQ_MULTI_MIN = 3;
/* A shown name must point at one person: no other face in the quiz may show the same words, and
   no two answer choices may read alike. */
function nameClear(pool, me, subject, f, options) {
  const shown = nameAs(pool.get(subject).name, f);
  if (!shown) return false;
  for (const [e, w] of pool) if (e !== me && e !== subject && nameAs(w.name, f) === shown) return false;
  if (options) {
    const seen = new Set();
    for (const e of options) { const t = nameAs(pool.get(e).name, f); if (seen.has(t)) return false; seen.add(t); }
  }
  return true;
}
/* A face-keyed answer map ({ face: pick }) read without trusting its keys' case or its prototype. */
function pickMap(o) {
  const m = new Map();
  if (o && typeof o === "object" && !Array.isArray(o)) for (const k of Object.keys(o)) m.set(low(k), o[k]);
  return m;
}
function markGame(ans, pool, me, inPool) {
  const one = Array.isArray(ans.asks) && ans.asks.length === 1 ? String(ans.asks[0]) : "";
  if (ans.fmt === "connect") {
    if (!CONNECT_FACETS.includes(one)) return null;
    const f = one;
    const faces = Array.isArray(ans.faces) ? ans.faces.map(low) : [];
    if (!uniq(faces) || faces.length < 3 || faces.length > 4 || !faces.every(inPool)) return null;
    const options = Array.isArray(ans.options) ? ans.options.map((x) => (f === "name" ? low(x) : raw(x))) : [];
    if (!uniq(options)) return null;
    if (f === "name") {
      /* the names on screen are exactly the faces' own, each pointing at one person */
      if (options.length !== faces.length || !options.every((e) => faces.includes(e))) return null;
      if (!faces.every((e) => nameClear(pool, me, e, "full", faces))) return null;
    } else {
      if (options.length < 2 || options.length > 6 || !options.every((x) => validValue(f, x))) return null;
      if (!faces.every((e) => known(pool.get(e), f) && options.some((x) => has(pool.get(e), f, x)))) return null;
    }
    const picks = pickMap(ans.picks);
    let good = 0;
    for (const e of faces) {
      const p = picks.has(e) ? (f === "name" ? low(picks.get(e)) : raw(picks.get(e))) : "";
      if (p && !options.includes(p)) return null;
      if (p && (f === "name" ? p === e : has(pool.get(e), f, p))) good++;
    }
    return { graded: { fmt: "connect", asks: [f], truth: faces.length, good, bad: 0 }, subject: null,
             nameTested: false, nameRight: false, nfmt: "" };
  }
  if (ans.fmt === "build") {
    const given = Array.isArray(ans.asks) ? ans.asks.map(String) : [];
    const asks = ["name", "dir", "role", "spill"].filter((f) => given.includes(f));
    if (asks.length !== given.length || !asks.includes("name") || !asks.includes("dir") || !(asks.includes("role") || asks.includes("spill"))) return null;
    const subject = low(ans.subject);
    if (!inPool(subject)) return null;
    const who = pool.get(subject);
    const opts = ans.options && typeof ans.options === "object" ? ans.options : {};
    const pk = ans.picks && typeof ans.picks === "object" ? ans.picks : {};
    const right = {};
    let truth = 0, good = 0, bad = 0;
    for (const f of asks) {
      const o = Array.isArray(opts[f]) ? opts[f].map((x) => (f === "name" ? low(x) : raw(x))) : [];
      if (!uniq(o) || o.length < 2 || o.length > 6) return null;
      if (f === "name") {
        if (!o.every(inPool) || !o.includes(subject) || !nameClear(pool, me, subject, "full", o)) return null;
        const p = low(pk.name);
        if (p && !o.includes(p)) return null;
        right.name = p === subject;
      } else if (f === "spill") {
        /* EVERY ROLE THEY HOLD is on screen, and at least one they do not — so choosing every role is never full marks */
        const held = (who.spill || []).filter((v) => v !== "none");
        if (!held.length || !o.every((x) => validValue(f, x)) || !held.every((v) => o.includes(v)) || o.length <= held.length) return null;
        const ps = Array.isArray(pk.spill) ? pk.spill.map(raw) : [];
        if (!uniq(ps) || !ps.every((x) => o.includes(x))) return null;
        truth = held.length; good = ps.filter((x) => held.includes(x)).length; bad = ps.length - good;
      } else {
        if (!o.every((x) => validValue(f, x)) || !known(who, f) || !o.some((x) => has(who, f, x))) return null;
        const p = raw(pk[f]);
        if (p && !o.includes(p)) return null;
        right[f] = !!p && has(who, f, p);
      }
    }
    return { graded: { fmt: "build", asks, right, truth, good, bad }, subject, nameTested: true, nameRight: right.name === true, nfmt: "full" };
  }
  if (ans.fmt === "sort") {
    if (!SORT_FACETS.includes(one)) return null;
    const f = one;
    const faces = Array.isArray(ans.faces) ? ans.faces.map(low) : [];
    if (!uniq(faces) || faces.length < 4 || faces.length > 6 || !faces.every(inPool)) return null;
    const groups = Array.isArray(ans.groups) ? ans.groups.map(raw) : [];
    if (!uniq(groups) || groups.length < 2 || groups.length > 3 || !groups.every((x) => validValue(f, x) && x !== "none")) return null;
    const picks = pickMap(ans.picks);
    let truth = 0, good = 0, bad = 0, spare = 0;
    for (const e of faces) {
      const mine = groups.filter((g) => has(pool.get(e), f, g));
      if (!mine.length) return null;
      spare += groups.length - mine.length;
      const ps = picks.has(e) && Array.isArray(picks.get(e)) ? picks.get(e).map(raw) : [];
      if (!uniq(ps) || !ps.every((x) => groups.includes(x))) return null;
      const g1 = ps.filter((x) => mine.includes(x)).length;
      truth += mine.length; good += g1; bad += ps.length - g1;
    }
    /* somebody must be out of some group, or putting everyone everywhere would be full marks */
    if (!spare) return null;
    return { graded: { fmt: "sort", asks: [f], truth, good, bad }, subject: null, nameTested: false, nameRight: false, nfmt: "" };
  }
  return null;
}
function mark(ans, pool, me) {
  if (!ans || typeof ans !== "object") return null;
  const inPool = (e) => pool.has(e) && e !== me;
  if (PQ_GAME_FMTS.includes(ans.fmt)) return markGame(ans, pool, me, inPool);
  /* ONLY A FULL NAME IS EVIDENCE OF KNOWING A NAME. An initials question is scored like any name
     question but never counts toward recognition, the names-learned count or the badges that read
     them (his rule, WTB-24). */
  const nfmt = NAME_FMTS.includes(ans.nfmt) ? ans.nfmt : "full";
  if (ans.fmt === "who") {
    const options = Array.isArray(ans.options) ? ans.options.map(low) : [];
    if (!uniq(options) || options.length < 3 || options.length > 8 || !options.every(inPool)) return null;
    const clues = Array.isArray(ans.clues) ? ans.clues : [];
    if (clues.length < 2 || clues.length > 5) return null;
    const fits = (e) => clues.every((c) => {
      const f = String((c && c.f) || ""), v = raw(c && c.v);
      if (f === "bio") return bioHas(pool.get(e).bio, v);
      if (!PQ_FACETS.includes(f) || f === "name" || !validValue(f, v)) return false;
      return has(pool.get(e), f, v);
    });
    const matches = options.filter(fits);
    if (matches.length !== 1) return null;
    const picks = Array.isArray(ans.picks) ? ans.picks.map(low) : [];
    if (picks.length > 1 || !picks.every((p) => options.includes(p))) return null;
    const shown = Math.trunc(Number(ans.shown) || 0);
    if (shown < 1 || shown > clues.length) return null;
    const right = picks[0] === matches[0];
    return { graded: { fmt: "who", clues: clues.length, shown, pickedRight: right }, subject: matches[0],
             nameTested: true, nameRight: right, nfmt: "full" };
  }
  const kind = ans.fmt === "f2t" ? "f2t" : ans.fmt === "t2f" ? "t2f" : "";
  if (!kind) return null;
  const given = Array.isArray(ans.asks) ? ans.asks : [];
  if (kind === "f2t") {
    const asks = PQ_FACETS.filter((f) => given.includes(f));
    if (!asks.length || asks.length !== given.length) return null;
    const subject = low(ans.subject);
    if (!inPool(subject)) return null;
    const who = pool.get(subject);
    const opts = ans.options || {}, picks = ans.picks || {}, right = {};
    for (const f of asks) {
      const o = Array.isArray(opts[f]) ? opts[f].map((x) => (f === "name" ? low(x) : raw(x))) : [];
      if (!uniq(o) || o.length < 2 || o.length > 8) return null;
      if (f === "name" ? !o.every(inPool) : !o.every((x) => validValue(f, x))) return null;
      if (f === "name") {
        if (!o.includes(subject)) return null;
        if (!nameClear(pool, me, subject, nfmt, o)) return null;
      } else if (!known(who, f) || !o.some((x) => has(who, f, x))) return null;
      const p = f === "name" ? low(picks[f]) : raw(picks[f]);
      if (p && !o.includes(p)) return null;
      right[f] = f === "name" ? p === subject : (!!p && has(who, f, p));
    }
    const named = asks.includes("name") && nfmt === "full";
    return { graded: { fmt: kind, asks, right }, subject, nameTested: named, nameRight: named && right.name === true, nfmt: asks.includes("name") ? nfmt : "" };
  }
  const options = Array.isArray(ans.options) ? ans.options.map(low) : [];
  if (!uniq(options) || options.length < 3 || options.length > 8 || !options.every(inPool)) return null;
  const picks = Array.isArray(ans.picks) ? ans.picks.map(low) : [];
  if (!uniq(picks) || !picks.every((p) => options.includes(p))) return null;
  const prompt = ans.prompt || {};
  if (given.length === 1 && given[0] === "name") {
    const subject = low(prompt.name);
    if (!options.includes(subject) || picks.length > 1) return null;
    if (!nameClear(pool, me, subject, nfmt, null)) return null;
    const pickedRight = picks[0] === subject;
    const named = nfmt === "full";
    return { graded: { fmt: kind, asks: ["name"], pickedRight }, subject, nameTested: named, nameRight: named && pickedRight, nfmt };
  }
  if (given.length === 1 && given[0] === "bio") {
    const word = low(prompt.bio);
    const holders = options.filter((e) => bioHas(pool.get(e).bio, word));
    if (holders.length !== 1 || picks.length > 1) return null;
    return { graded: { fmt: kind, asks: ["bio"], pickedRight: picks[0] === holders[0] }, subject: holders[0],
             nameTested: false, nameRight: false, nfmt: "" };
  }
  const asks = ["dir", "role", "spill", "year"].filter((f) => given.includes(f));
  if (!asks.length || asks.length > 2 || asks.length !== given.length) return null;
  for (const f of asks) {
    const v = raw(prompt[f]);
    if (!validValue(f, v)) return null;
    if (!options.every((e) => known(pool.get(e), f))) return null;
  }
  const fits = (e) => asks.every((f) => has(pool.get(e), f, raw(prompt[f])));
  const truthSet = options.filter(fits);
  if (truthSet.length < PQ_MULTI_MIN || truthSet.length === options.length) return null;
  const good = picks.filter(fits).length;
  return { graded: { fmt: kind, asks, truth: truthSet.length, good, bad: picks.length - good }, subject: null,
           nameTested: false, nameRight: false, nfmt: "" };
}
/* Which single kind a question was, for the daily challenge and the relay: a face-to-text question
   asking one thing, or a pick-the-face-for-this-name question (counted as "name"). */
function oneKind(m) {
  if (m.graded.fmt === "f2t" && m.graded.asks.length === 1) return m.graded.asks[0];
  if (m.graded.fmt === "t2f" && m.graded.asks.length === 1 && m.graded.asks[0] === "name") return "name";
  return "";
}

/* ---------- dates ----------
 * AMERICA/CHICAGO, his rule of 3 October 2026: days reset at Chicago midnight and weeks start on
 * Monday in Chicago, on every screen. SQL compares `at` with Chicago midnight of a day:
 * `(day::timestamp AT TIME ZONE 'America/Chicago')`, which keeps the indexes usable. */
export const termOf = chiTerm;
function dailyOf(d = new Date()) { return { day: chiDay(d), kind: PQ_DAILY[chiDayNo(d) % PQ_DAILY.length] }; }
/* THE WEEK's number picks the featured mode (1970-01-05 was a Monday) — unless a super admin has featured one mode every
   week (`featured`, rewardSettings().quiz, AM6-5). */
export function weekOf(d = new Date(), featured = "rotate") {
  const start = chiWeek(d);
  const [y, m, dd] = start.split("-").map(Number);
  const n = Math.floor((Date.UTC(y, m - 1, dd) / 86400000 - 4) / 7);
  return { start, mode: PQ_MODES.includes(featured) ? featured : PQ_MODES[((n % PQ_MODES.length) + PQ_MODES.length) % PQ_MODES.length] };
}

/* ---------- the relay, the wallet and the inventory ---------- */
async function relayState(week) {
  const rows = await sql`
    SELECT CASE WHEN asks = 'name+t2f' THEN 'name' ELSE asks END AS kind, player, COUNT(*)::int AS n
      FROM people_quiz WHERE mode = 'relay' AND full_marks AND at >= (${week}::timestamp AT TIME ZONE 'America/Chicago')
     GROUP BY 1, 2`;
  const by = new Map();
  for (const r of rows) { if (!by.has(r.kind)) by.set(r.kind, new Map()); by.get(r.kind).set(r.player, r.n); }
  let current = -1;
  const stages = PQ_RELAY.map(([kind, goal], i) => {
    const m = by.get(kind) || new Map();
    let count = 0; for (const v of m.values()) count += v;
    const done = count >= goal;
    if (!done && current === -1) current = i;
    return { kind, goal, count: Math.min(count, goal), done, players: m };
  });
  return { stages, current };
}
/* THE ONE COIN WALLET: everything the game paid, plus every ledger reward (a shoutout, a goal, an
   event, a training, a correction), minus everything spent. Spending never touches points. */
async function coinsOf(me) {
  const goal = new Map(PQ_RELAY);
  const [a, b, c, t, relay, led] = await Promise.all([
    sql`SELECT COALESCE(SUM(coins), 0)::int AS n FROM people_quiz WHERE player = ${me}`,
    sql`SELECT COALESCE(SUM(coins), 0)::int AS n FROM people_quiz_daily WHERE player = ${me}`,
    sql`SELECT COALESCE(SUM(cost), 0)::int AS n FROM people_quiz_items WHERE buyer = ${me}`,
    sql`SELECT COALESCE(SUM(coins), 0)::int AS n FROM people_quiz_trail WHERE player = ${me}`,
    /* A RELAY STAGE PAYS EVERYONE WHO HELPED, once it is complete — counted, never stored. */
    sql`SELECT kind, COUNT(*)::int AS total, BOOL_OR(player = ${me}) AS mine FROM (
          SELECT date_trunc('week', at AT TIME ZONE 'America/Chicago')::date AS wk, CASE WHEN asks = 'name+t2f' THEN 'name' ELSE asks END AS kind, player
            FROM people_quiz WHERE mode = 'relay' AND full_marks) s
         GROUP BY wk, kind`,
    ledgerTotals(me)]);
  /* A collectible badge bought with coins (netlify/actions/recognition.mjs) comes out of the same wallet. */
  const badgeSpent = (await sql`SELECT COALESCE(SUM(cost), 0)::int AS n FROM badge_awards WHERE username = ${me}`)[0].n;
  let relayCoins = 0;
  for (const r of relay) if (r.mine && goal.has(r.kind) && r.total >= goal.get(r.kind)) relayCoins += COIN_RELAY;
  return a[0].n + b[0].n + t[0].n + relayCoins + led.coins - c[0].n - badgeSpent;
}
async function inventoryOf(me) {
  const rows = await sql`SELECT item, COUNT(*)::int AS n FROM people_quiz_items WHERE owner = ${me} AND state = 'inv' GROUP BY item`;
  return Object.fromEntries(rows.map((r) => [r.item, r.n]));
}
async function activeOf(me) {
  const rows = await sql`
    SELECT id, item, buyer, uses_left, charge FROM people_quiz_items
     WHERE owner = ${me} AND state = 'active' ORDER BY activated_at ASC, id ASC`;
  return rows.map((x) => ({ ...x, id: Number(x.id), uses_left: Number(x.uses_left) || 0, charge: Number(x.charge) || 0, state: "active" }));
}
async function prefsOf(users) {
  if (!users.length) return new Map();
  const rows = await sql`SELECT username, value FROM prefs WHERE username = ANY(${users})`;
  return new Map(rows.map((r) => [r.username, r.value || {}]));
}
const sabOn = (prefs) => String((prefs || {}).pqSab || "") !== "off";
async function allPoints() {
  const rows = await sql`SELECT player, SUM(points + extra)::int AS n FROM people_quiz GROUP BY player`;
  return new Map(rows.map((r) => [r.player, r.n]));
}
const sabReach = (mine, theirs) => theirs > 0 && theirs >= SAB_FLOOR * mine;
const multNow = (act) => multOf(act.filter((x) => pctOf(x.item) && x.uses_left > 0).map((x) => pctOf(x.item)));

/* ---------- the board ---------- */
/* THE FEATURE SWITCHES (netlify/lib/rewards.mjs) reach the board as `features`: a leaderboard,
   the recognition list or a weekly mode that is off comes back empty, and an effect whose family
   is off is reported `paused` — kept, not applied, not counted down. */
/* AM11-6 — WHAT THIS MEMBER HAS PLAYED, BY MODE, from their own saved answers: the record the mode tiles' "something you
   enjoy" and "something new" read (his amendment 11: recommendations read stated preferences and saved play records; no
   browsing, exposure or hover is recorded for them). The key is the mode a round of that answer belongs to. Twins:
   mockPqModeKeyOf and mockPqPlayed in repo/assets/js/app.js. */
export function pqModeKeyOf(asks, mode) {
  if (mode === "trail" || mode === "relay") return "w:" + mode;
  const a = String(asks || "");
  if (mode === "mystery" || a === "who") return "f:who";
  const i = a.indexOf(":");
  if (i > 0) return "g:" + a.slice(0, i);
  if (a === "name+t2f") return "f:face";
  if (a.indexOf("+") !== -1) return "mix";
  return a ? "t:" + a : "";
}
async function playedBy(me) {
  const rows = await sql`SELECT asks, mode, COUNT(*)::int AS n FROM people_quiz WHERE player = ${me} GROUP BY asks, mode`;
  const out = {};
  for (const r of rows) { const k = pqModeKeyOf(r.asks, r.mode); if (k) out[k] = (out[k] || 0) + r.n; }
  return out;
}
async function board(me) {
  const st = await rewardSettings();
  const eff = st.features.eff;
  if (!eff.quiz) return { off: true, features: eff, wallet: await walletOf(me), titles: st.titles };
  const econ = await economySettings();
  const pool = await poolMap();
  const term = termOf();
  const wk = weekOf(undefined, st.quiz.featured);
  /* AM7-2 — test accounts reach no member's board or send list (a test account still sees itself) */
  const people = (await sql`SELECT username, name, profile FROM people WHERE active = TRUE`).filter((p) => p.username === me || !isTestProfile(p.profile));
  const nameOf = new Map(people.map((p) => [p.username, shownName(p.name || p.username.split("@")[0])]));

  async function players(since, mode) {
    const rows = await sql`
      SELECT q.player, SUM(q.points + q.extra)::int AS points, COUNT(*)::int AS answered,
             SUM(CASE WHEN q.full_marks THEN 1 ELSE 0 END)::int AS full
        FROM people_quiz q JOIN people p ON p.username = q.player AND p.active = TRUE AND COALESCE(p.profile->>'test', '') <> 'true'
       WHERE (${since}::date IS NULL OR q.at >= (${since}::timestamp AT TIME ZONE 'America/Chicago')) AND (${mode}::text IS NULL OR q.mode = ${mode}::text)
       GROUP BY q.player
       ORDER BY points DESC, answered ASC, q.player ASC`;
    const list = rows.map((r) => ({ email: r.player, name: nameOf.get(r.player) || r.player, points: r.points, answered: r.answered, full: r.full }));
    const ranked = list.filter((r) => r.points > 0);
    const i = ranked.findIndex((r) => r.email === me);
    const mine = list.find((r) => r.email === me);
    return { top: ranked.slice(0, 25),
             me: { points: mine ? mine.points : 0, answered: mine ? mine.answered : 0, rank: i + 1, of: ranked.length } };
  }
  /* WEEKLY LEADERS REPLACED "MOST RECOGNIZED BY OTHER MEMBERS" — his brief of 3 October 2026,
     23:20, his Priority 1: "Remove this public ranking and replace it with a leaderboard based on
     gameplay." The public list of how often each face was named is gone from every screen; what
     replaces it ranks PLAYERS by the Who's That Badger? points they earned this Chicago week
     (Monday start, the default) or today (from Chicago midnight), top ten, every mode counted.
     These are quiz points only — never the shared intranet total. The `recognition` switch keeps
     its key, so presets and saved settings carry over, and now governs this board. */

  const daily = dailyOf();
  const [pAll, pTerm, pMode, pWeek, pDay, coins, inv, active, claimed, coopRows, learnedRows, dayRows, lastRows, nameRows, owned, trailRows, trailAt, relay, metRows, famRows, impRows] = await Promise.all([
    players(null, null), players(term.start, null), players(wk.start, wk.mode), players(wk.start, null), players(chiDay(), null),
    coinsOf(me), inventoryOf(me), activeOf(me),
    sql`SELECT 1 FROM people_quiz_daily WHERE player = ${me} AND day = ${daily.day}::date`,
    sql`SELECT COUNT(*)::int AS n FROM people_quiz WHERE name_right AND NOT sabotaged AND NOT assisted AND at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago')`,
    sql`SELECT COUNT(DISTINCT subject)::int AS n FROM people_quiz WHERE player = ${me} AND name_right AND NOT assisted AND subject IS NOT NULL`,
    sql`SELECT DISTINCT to_char(at AT TIME ZONE 'America/Chicago', 'YYYY-MM-DD') AS d FROM people_quiz WHERE player = ${me} AND at >= NOW() - INTERVAL '60 days'`,
    sql`SELECT full_marks FROM people_quiz WHERE player = ${me} ORDER BY at DESC, id DESC LIMIT 20`,
    sql`SELECT DISTINCT ON (subject) subject, name_right FROM people_quiz
         WHERE player = ${me} AND name_tested AND subject IS NOT NULL ORDER BY subject, at DESC, id DESC`,
    sql`SELECT DISTINCT item FROM people_quiz_items WHERE buyer = ${me} AND item LIKE ANY(ARRAY['frame-%', 'glow-%', 'badge-%', 'cheer-%'])`,
    sql`SELECT stop, choice, coins FROM people_quiz_trail WHERE player = ${me} AND week = ${wk.start}::date`,
    sql`SELECT COUNT(*)::int AS n FROM people_quiz WHERE player = ${me} AND mode = 'trail' AND full_marks AND at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago')`,
    relayState(wk.start),
    /* WHO THIS PLAYER HAS MET — any question about them, ever. A face never met is a new face. */
    sql`SELECT DISTINCT subject FROM people_quiz WHERE player = ${me} AND subject IS NOT NULL`,
    /* FAMILIAR FACES (WTB-23): named right on a first, unassisted try three times or more, and
       right the last time. They move on to harder questions about the same person. */
    sql`SELECT subject FROM people_quiz WHERE player = ${me} AND name_tested AND name_right AND NOT assisted AND subject IS NOT NULL
         GROUP BY subject HAVING COUNT(*) >= 3`,
    sql`SELECT subject FROM people_quiz WHERE player = ${me} AND bonus LIKE '%improve%'
         AND at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago')`,
  ]);

  /* THE STREAK counts days in a row ending today or yesterday; a missed day starts a new one and
     nothing is ever taken away. */
  const days = new Set(dayRows.map((r) => r.d));
  let streak = 0;
  let cur = chiDay();
  if (!days.has(cur)) cur = addDays(cur, -1);
  while (days.has(cur)) { streak++; cur = addDays(cur, -1); }
  const answeredNames = new Map(nameRows.map((r) => [r.subject, r.name_right]));
  const missed = [...answeredNames].filter(([e, r]) => !r && pool.has(e) && e !== me).map(([e]) => e).slice(0, 12);
  const met = new Set(metRows.map((r) => r.subject));
  const unseen = [...pool.keys()].filter((e) => e !== me && !met.has(e));
  const familiar = famRows.map((r) => r.subject).filter((e) => pool.has(e) && e !== me && answeredNames.get(e) === true);

  /* who a member may send an effect to, and how many teammates Squad Boost would reach */
  const myRow = people.find((p) => p.username === me);
  const myArea = areaOf((myRow && myRow.profile) || {});
  const others = people.map((p) => p.username).filter((u) => u !== me);
  const [otherPrefs, myPrefsMap, effects, sentWeek, playedWeek, pts] = await Promise.all([
    prefsOf(others), prefsOf([me]),
    sql`SELECT owner FROM people_quiz_items WHERE item = ANY(${SAB}) AND state = 'active'`,
    sql`SELECT owner, COUNT(*)::int AS n FROM people_quiz_items
         WHERE buyer = ${me} AND item = ANY(${SAB}) AND state IN ('active', 'used', 'blocked')
           AND activated_at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago') GROUP BY owner`,
    sql`SELECT DISTINCT player FROM people_quiz WHERE at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago')`,
    allPoints()]);
  const ledger = await ledgerTotals(me);
  const myPrefs = myPrefsMap.get(me) || {};
  const myPts = pts.get(me) || 0;
  const hasEffect = new Set(effects.map((r) => r.owner));
  const sentN = new Map(sentWeek.map((r) => [r.owner, r.n]));
  const played = new Set(playedWeek.map((r) => r.player));
  const members = others.map((u) => ({
    email: u, name: nameOf.get(u) || u,
    canSabotage: sabOn(otherPrefs.get(u)) && sabReach(myPts, pts.get(u) || 0) && !hasEffect.has(u) && (sentN.get(u) || 0) < SAB_WEEK,
  })).sort((a, b) => a.name.localeCompare(b.name));
  const squadN = people.filter((p) => p.username !== me && myArea && areaOf(p.profile || {}) === myArea && played.has(p.username)).length;

  /* cosmetics on the board: the frame a player chose (if owned) and the badge they own */
  const boardUsers = [...new Set([...pAll.top, ...pTerm.top, ...pMode.top, ...pWeek.top, ...pDay.top].map((r) => r.email))];
  const cosRows = boardUsers.length ? await sql`
    SELECT DISTINCT buyer, item FROM people_quiz_items WHERE buyer = ANY(${boardUsers})
       AND item LIKE ANY(ARRAY['frame-%', 'glow-%', 'badge-%'])` : [];
  const cos = new Map();
  for (const r of cosRows) { if (!cos.has(r.buyer)) cos.set(r.buyer, new Set()); cos.get(r.buyer).add(r.item); }
  const boardPrefs = await prefsOf(boardUsers);
  const dress = (r) => {
    const own = cos.get(r.email) || new Set();
    const want = String((boardPrefs.get(r.email) || {}).pqFrame || "");
    return { ...r, frame: RINGS.includes(want) && own.has(want) ? want : "", badge: own.has("badge-ace") ? "badge-ace" : "" };
  };

  const effectsOn = active.map((x) => ({ id: x.id, item: x.item, left: x.uses_left, charge: x.charge,
                                          from: x.buyer !== me ? (nameOf.get(x.buyer) || "") : "",
                                          paused: !itemApplies(x.item, eff) }));
  const sab = effectsOn.find((x) => SAB.includes(x.item));
  const lastFull = lastRows.filter((r) => r.full_marks).length;
  const accuracy = lastRows.length ? Math.round((100 * lastFull) / lastRows.length) : null;
  /* EACH PLAYER'S OWN PRICES (WTB-22), from the same inputs a quote uses. */
  const ctx = { balance: coins, rank: pAll.me.rank, of: pAll.me.of, answered: pAll.me.answered, accuracy };
  const shop = Object.fromEntries(Object.entries(PQ_SHOP).map(([k, v]) => [k, { ...v,
    cost: priceOf(k, ctx, econ), base: econ.items[k].base, fixed: econ.items[k].fixed != null }]));
  const improveLeft = Math.max(0, econ.coins.improveWeek - impRows.length);
  return {
    term,
    week: wk,
    pool: [...pool.keys()].filter((e) => e !== me).sort(),
    features: eff,
    players: eff.boards ? { all: pAll.top.map(dress), term: pTerm.top.map(dress), mode: eff.modes ? pMode.top.map(dress) : [] } : { all: [], term: [], mode: [] },
    me: { all: pAll.me, term: pTerm.me, mode: pMode.me, week: pWeek.me, today: pDay.me },
    leaders: eff.recognition ? { week: pWeek.top.slice(0, LEADERS_N).map(dress), today: pDay.top.slice(0, LEADERS_N).map(dress), day: chiDay(), since: wk.start }
                             : { week: [], today: [], day: chiDay(), since: wk.start },
    myFace: { out: !pool.has(me) },
    /* THE SHARED TOTALS, his round-4 rule: `wallet.points` is the member's one points total (this
       game plus every other reward), `coins` the one wallet. `me.all.points` is this game's own
       leaderboard score — shown apart from the shared total, never added into it twice. */
    wallet: { points: myPts + ledger.points, coins },
    coins, shop, cap: PQ_CAP, limits: econ.limits, titles: st.titles,
    played: await playedBy(me),
    /* THE COIN RATES AND WHAT THE ROSTER CAN ASK, so the start screen shows the variety factor
       before a round and Ways to Earn shows the rates. */
    economy: { coins: econ.coins, available: availableTypes(pool, me), lookback: econ.lookback },
    inventory: inv, effects: effectsOn, mult: multNow(active.filter((x) => itemApplies(x.item, eff))),
    sabotage: sab ? { kind: sab.item, from: sab.from, left: sab.left } : null,
    owned: owned.map((r) => r.item),
    sabotageOn: sabOn(myPrefs) && eff.sabotage,
    members, squad: squadN,
    daily: { ...daily, done: claimed.length > 0, coins: econ.coins.daily },
    trail: { stops: TRAIL_STOPS, at: Math.min(TRAIL_STOPS, trailAt[0].n), chests: TRAIL_CHESTS,
             claimed: trailRows.map((r) => ({ stop: r.stop, choice: r.choice, coins: r.coins })), rewards: PQ_TRAIL, seconds: 20 },
    relay: { stages: relay.stages.map((s) => ({ kind: s.kind, goal: s.goal, count: s.count, done: s.done, mine: s.players.get(me) || 0 })),
             current: relay.current, coins: COIN_RELAY },
    coop: { count: coopRows[0].n, goal: Math.max(50, pool.size * 10), since: wk.start },
    learned: learnedRows[0].n,
    streak,
    accuracy,
    missed, unseen, familiar,
    /* AM8-4 — who this member was asked about inside the look-back window: the browser does not ask about them again */
    recent: recentSubjects(await sql`SELECT subject, rid, at FROM people_quiz WHERE player = ${me} AND subject IS NOT NULL
                                       AND at >= NOW() - INTERVAL '31 days' ORDER BY at DESC, id DESC LIMIT 2000`, Date.now(), econ.lookback)
      .filter((e) => pool.has(e) && e !== me),
    improve: { left: improveLeft, done: [...new Set(impRows.map((r) => r.subject))] },
    /* "Played this week" — at least one saved answer since Monday (his ruling, 23:15). The weekly
       invitation reads it; nothing is written for it. */
    playedWeek: dayRows.some((r) => r.d >= wk.start),
  };
}

/* ---------- prices ---------- */
const QUOTE_MS = 15 * 60 * 1000;
/* THE INPUTS A PRICE READS, the same ones the board reads: the wallet, the place on the all-time
   quiz board (ranked as board() ranks it), answers ever given and the last twenty's full marks. */
async function priceCtxOf(me) {
  const [coins, all, last] = await Promise.all([
    coinsOf(me),
    sql`SELECT q.player, SUM(q.points + q.extra)::int AS points, COUNT(*)::int AS answered
          FROM people_quiz q JOIN people p ON p.username = q.player AND p.active = TRUE AND COALESCE(p.profile->>'test', '') <> 'true'
         GROUP BY q.player ORDER BY points DESC, answered ASC, q.player ASC`,
    sql`SELECT full_marks FROM people_quiz WHERE player = ${me} ORDER BY at DESC, id DESC LIMIT 20`,
  ]);
  const ranked = all.filter((r) => r.points > 0);
  const mine = all.find((r) => r.player === me);
  return { balance: coins, rank: ranked.findIndex((r) => r.player === me) + 1, of: ranked.length,
           answered: mine ? mine.answered : 0,
           accuracy: last.length ? Math.round((100 * last.filter((r) => r.full_marks).length) / last.length) : null };
}
/* Everything a purchase must pass before a price is even quoted. */
async function buyable(me, body) {
  const eff = (await rewardSettings()).features.eff;
  if (!eff.quiz || !eff.shop) return { error: MSG.shopOff() };
  const id = String((body && body.item) || "");
  const it = Object.prototype.hasOwnProperty.call(PQ_SHOP, id) ? PQ_SHOP[id] : null;
  if (!it) return { error: MSG.noItem() };
  if (!itemUsable(id, eff)) return { error: MSG.itemOff() };
  const econ = await economySettings();
  const qty = it.use === "look" ? 1 : Math.max(1, Math.min(econ.limits.buy, Math.trunc(Number(body.qty) || 1)));
  if (it.use === "look") {
    const have = await sql`SELECT 1 FROM people_quiz_items WHERE buyer = ${me} AND item = ${id}`;
    if (have.length) return { error: MSG.owned() };
  } else if (((await inventoryOf(me))[id] || 0) + qty > econ.limits.bag) {
    return { error: fmt("srv:pquiz:bag-full-n", "Unable to Buy. You can keep up to {n} of each item.", { n: econ.limits.bag }) };
  }
  return { id, it, qty, unit: priceOf(id, await priceCtxOf(me), econ) };
}

/* ---------- the actions ---------- */
export const peopleQuizRoutes = {
  /* ---------- peopleQuizBoard · tier `user` ---------- everything the game shows. A read. */
  peopleQuizBoard: {
    tier: "user",
    async run({ session }) { return ok(await board(session.u)); },
  },

  /* ---------- peopleQuizSubmit · tier `user` ----------
     ONE ANSWER AT A TIME, SAVED THE MOMENT IT IS CHECKED — his brief of 3 October 2026, 23:20
     (WTB-21, WTB-26, WTB-27). The browser sends each answer as it is checked, with the question's
     own id (`qid`) and the round's (`rid`), and shows the reward this reply names — so what the
     player sees is what was credited, and a round closed by accident has lost nothing. An answer
     whose `qid` is already saved is answered with what was saved and is never paid, scored or
     counted down a second time. A batch of several still works, in order.
     Per answer: each is marked here; the client's points are never read. Hints used come out of
     the inventory (claiming a hint the player does not hold refuses the answer); Second Chance
     halves the points; points bonuses add up to at most 5× and reach POINTS only; Brainy Badger,
     Squad Boost and Streak Spark add fixed points; every timed effect counts down one question; a
     sabotage effect on marks the answer. Coins come from netlify/lib/economy.mjs.
     NOT ONE EDIT-LOG ROW PER ANSWER. The game's own tables are the record of play, and a row in
     the change history for every question would bury the edits that history exists to show, so
     the writes run as maintenance. Buying, using and every reward elsewhere are logged as before. */
  peopleQuizSubmit: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const stQ = await rewardSettings(), eff = stQ.features.eff;
      if (!eff.quiz) return no(MSG.quizOff());
      const answers = Array.isArray(body.answers) ? body.answers.slice(0, ROUND_MAX) : [];
      if (!answers.length) return no(MSG.nothing());
      const cleanId = (v) => (/^[a-z0-9-]{6,40}$/.test(String(v || "")) ? String(v) : "");
      const rid = cleanId(body.rid);
      const today = await sql`SELECT COUNT(*)::int AS n FROM people_quiz WHERE player = ${me} AND at >= (${chiDay()}::timestamp AT TIME ZONE 'America/Chicago')`;
      const room = stQ.quiz.dayMax - ((today[0] && today[0].n) || 0);
      if (room <= 0) return no(MSG.tooMany(stQ.quiz.dayMax));
      /* ONE FEATURED MODE A WEEK. A round sent in any other mode is refused rather than filed as
         practice, so the weekly-mode board only ever holds this week's mode. */
      const mode = body.mode == null || body.mode === "" || body.mode === "practice" ? "practice" : String(body.mode);
      if (mode !== "practice" && !eff.modes) return no(MSG.modesOff());
      const wk = weekOf(undefined, stQ.quiz.featured);
      if (mode !== "practice" && mode !== wk.mode) return no(MSG.notThisWeek());
      const relay = mode === "relay" ? await relayState(wk.start) : null;
      const relayKind = relay && relay.current >= 0 ? relay.stages[relay.current].kind : "";
      const [pool, econ] = await Promise.all([poolMap(), economySettings()]);
      /* ONLY EFFECTS WHOSE FAMILY IS ON are applied and counted down; the rest are paused. */
      const active = (await activeOf(me)).filter((x) => itemApplies(x.item, eff));
      const inv = await inventoryOf(me);
      const qids = answers.map((x) => cleanId(x && x.qid)).filter(Boolean);
      const [dupRows, metRows, lastRows, impRows, ridRows] = await Promise.all([
        qids.length ? sql`SELECT qid, points, extra, coins, bonus, full_marks, max_points FROM people_quiz WHERE player = ${me} AND qid = ANY(${qids})` : [],
        sql`SELECT DISTINCT subject FROM people_quiz WHERE player = ${me} AND subject IS NOT NULL`,
        /* A MISS FROM BEFORE THIS ROUND: the last answer about each person, this round left out —
           so missing somebody and then getting them right inside one round is not an improvement. */
        sql`SELECT DISTINCT ON (subject) subject, full_marks FROM people_quiz
             WHERE player = ${me} AND subject IS NOT NULL AND (rid IS NULL OR rid <> ${rid})
             ORDER BY subject, at DESC, id DESC`,
        sql`SELECT subject FROM people_quiz WHERE player = ${me} AND bonus LIKE '%improve%'
             AND at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago')`,
        rid ? sql`SELECT COUNT(*)::int AS n, COALESCE(BOOL_OR(bonus LIKE '%round%'), FALSE) AS paid FROM people_quiz WHERE player = ${me} AND rid = ${rid}`
            : [{ n: 0, paid: false }],
      ]);
      const dupBy = new Map(dupRows.map((r) => [r.qid, r]));
      const met = new Set(metRows.map((r) => r.subject));
      const missedBefore = new Set(lastRows.filter((r) => !r.full_marks).map((r) => r.subject));
      const improvedWeek = new Set(impRows.map((r) => r.subject));
      let improvedN = impRows.length;
      let roundN = ridRows[0].n, roundPaid = !!ridRows[0].paid;
      /* THE VARIETY FACTOR (WTB-21). A practice round declares the types the player switched on;
         every answer must be one of them, and the factor is read from them against the types the
         roster can actually ask. A focused round — missed faces, the daily challenge, a weekly
         mode — is always 100%. */
      const declared = Array.isArray(body.types) ? ECON_TYPES.filter((t) => body.types.includes(t)) : ECON_TYPES.slice();
      const focused = !!body.focus || mode !== "practice" || !!body.challenge;
      const pct = breadthPct(declared, availableTypes(pool, me), econ, focused);
      const spend = {};
      const rows = [], kinds = [], results = [], seen = new Set();
      let refused = 0;
      for (const a of answers.slice(0, room)) {
        const qid = cleanId(a && a.qid);
        if (qid && dupBy.has(qid)) {
          const d = dupBy.get(qid);
          results.push({ qid, dup: true, points: d.points, extra: d.extra, coins: d.coins, bonus: String(d.bonus || "").split(",").filter(Boolean), full: d.full_marks, max: d.max_points });
          continue;
        }
        if (qid && seen.has(qid)) continue;
        if (qid) seen.add(qid);
        const m = mark(a, pool, me);
        const refuse = () => { refused++; results.push({ qid, refused: true }); };
        if (!m) { refuse(); continue; }
        if (mode === "mystery" && m.graded.fmt !== "who") { refuse(); continue; }
        if (mode === "relay" && (!relayKind || oneKind(m) !== relayKind)) { refuse(); continue; }
        if (!focused && typesOf(a, m).some((t) => !declared.includes(t))) { refuse(); continue; }
        /* an item a format cannot use stays unconsumed: the game formats take no hint */
        const hints = Array.isArray(a.hints) && !PQ_GAME_FMTS.includes(m.graded.fmt) ? [...new Set(a.hints.filter((h) => HINTS.includes(h)))] : [];
        if (hints.length && !eff.hints) { refuse(); continue; }
        if (hints.some((h) => (inv[h] || 0) - (spend[h] || 0) < 1)) { refuse(); continue; }
        hints.forEach((h) => { spend[h] = (spend[h] || 0) + 1; });
        const s = scoreOf(m.graded);
        const retry = hints.includes("retry");
        const points = retry ? Math.floor(s.points / 2) : s.points;
        const right = s.full;
        const sabotaged = active.some((x) => SAB.includes(x.item) && x.uses_left > 0 && x.state === "active");
        const mult = multNow(active.filter((x) => x.state === "active"));
        let extra = Math.floor(points * (mult - 1));
        for (const x of active) {
          if (x.state !== "active") continue;
          if (x.item === "brainy" && right && (s.level === "hard" || (m.graded.asks || []).includes("bio"))) {
            extra += PQ_SHOP.brainy.bonus; x.state = "used"; x.uses_left = 0;
          } else if (x.item === "squad" && right) {
            extra += PQ_SHOP.squad.bonus; x.state = "used"; x.uses_left = 0;
          } else if (x.item === "spark" && x.uses_left > 0) {
            x.charge = right ? x.charge + 1 : 0;
            if (x.charge >= 3) { extra += PQ_SHOP.spark.bonus; x.charge = 0; }
          }
        }
        for (const x of active) {
          if (x.state !== "active" || WAITING.includes(x.item)) continue;
          if (x.uses_left > 0) { x.uses_left -= 1; if (x.uses_left === 0) x.state = "used"; }
        }
        const assisted = hints.length > 0;
        const k1 = oneKind(m);
        const subject = m.subject;
        roundN++;
        const roundBonus = !roundPaid && roundN >= 5;
        if (roundBonus) roundPaid = true;
        const c = coinsForAnswer({
          level: s.level, full: right, retry, assisted, nfmt: m.nfmt, sabotaged, roundBonus,
          newFace: !!subject && !met.has(subject),
          improve: !!subject && missedBefore.has(subject) && !improvedWeek.has(subject) && improvedN < econ.coins.improveWeek,
        }, pct, econ);
        if (c.bonus.includes("improve")) { improvedWeek.add(subject); improvedN++; }
        if (subject) met.add(subject);
        rows.push({ player: me, subject, level: s.level,
                    /* a game format is stored under its own name, so no count of single-kind answers (the daily
                       challenge, the relay, the directorate badges) reads it as one of theirs */
                    asks: m.graded.fmt === "who" ? "who" : PQ_GAME_FMTS.includes(m.graded.fmt) ? m.graded.fmt + ":" + m.graded.asks.join("+")
                      : (m.graded.fmt === "t2f" && k1 === "name" ? "name+t2f" : m.graded.asks.join("+")),
                    points, extra, max_points: s.max, full_marks: right && !retry,
                    name_tested: m.nameTested, name_right: m.nameRight, sabotaged, assisted, mode, coins: c.coins,
                    qid: qid || null, rid: rid || null, bonus: c.bonus.join(","), nfmt: m.nfmt || "" });
        results.push({ qid, points, extra, mult, coins: c.coins, bonus: c.bonus, full: right && !retry, max: s.max });
        kinds.push(k1);
      }
      await asMaintenance(async () => {
        if (rows.length) {
          await sql`
            INSERT INTO people_quiz (player, subject, level, asks, points, extra, max_points, full_marks,
                                     name_tested, name_right, sabotaged, assisted, mode, coins, qid, rid, bonus, nfmt)
            SELECT player, subject, level, asks, points, extra, max_points, full_marks, name_tested, name_right,
                   sabotaged, assisted, mode, coins, qid, rid, bonus, nfmt
              FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
                AS t(player text, subject text, level text, asks text, points int, extra int, max_points int,
                     full_marks boolean, name_tested boolean, name_right boolean, sabotaged boolean, assisted boolean,
                     mode text, coins int, qid text, rid text, bonus text, nfmt text)
            ON CONFLICT (player, qid) WHERE qid IS NOT NULL DO NOTHING`;
          for (const x of active) {
            await sql`UPDATE people_quiz_items SET uses_left = ${Math.max(0, x.uses_left)}, charge = ${x.charge},
                        state = ${x.state} WHERE id = ${x.id}`;
          }
          for (const [h, n] of Object.entries(spend)) {
            await sql`UPDATE people_quiz_items SET state = 'used', activated_at = NOW()
                       WHERE id IN (SELECT id FROM people_quiz_items WHERE owner = ${me} AND item = ${h} AND state = 'inv'
                                    ORDER BY id LIMIT ${n})`;
          }
        }
      });
      /* THE DAILY CHALLENGE: five of today's kind in one round. With a round id the five are
         counted across every answer of that round already saved; without one, in this batch. */
      let daily = 0;
      const dd = dailyOf();
      if (body.challenge === dd.day) {
        let n = kinds.filter((k) => k === dd.kind).length;
        if (rid) {
          const got = await sql`SELECT asks FROM people_quiz WHERE player = ${me} AND rid = ${rid}`;
          n = got.filter((r) => (r.asks === "name+t2f" ? "name" : r.asks) === dd.kind).length;
        }
        if (n >= 5) {
          const ins = await asMaintenance(() => sql`
            INSERT INTO people_quiz_daily (player, day, coins) VALUES (${me}, ${dd.day}::date, ${econ.coins.daily})
            ON CONFLICT (player, day) DO NOTHING RETURNING coins`);
          daily = ins.length ? econ.coins.daily : 0;
        }
      }
      const points = rows.reduce((n, r) => n + r.points + r.extra, 0);
      const max = rows.reduce((n, r) => n + r.max_points, 0);
      const coins = rows.reduce((n, r) => n + r.coins, 0) + daily;
      return ok({ saved: rows.length, refused, points, max, coins, daily, pct, results, board: await board(me) });
    },
  },

  /* ---------- peopleQuizQuote · tier `user` ----------
     THE PRICE A MEMBER IS ASKED TO CONFIRM (WTB-22): "clear prices before purchase … prices that
     remain stable while someone reviews and completes a purchase". Pressing Buy asks for a quote;
     the confirm step shows it; Confirm sends it back and is charged exactly that, whatever the
     player earned in between, for fifteen minutes. One open quote per member, kept in kv and
     written as maintenance — it is bookkeeping for a purchase, not an edit. */
  peopleQuizQuote: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const check = await buyable(me, body);
      if (check.error) return no(check.error);
      const quote = { id: randomId(), item: check.id, qty: check.qty, unit: check.unit, total: check.unit * check.qty,
                      exp: Date.now() + QUOTE_MS };
      await asMaintenance(() => kvSet(`pqquote:${me}`, quote));
      return ok({ quote });
    },
  },

  /* ---------- peopleQuizBuy · tier `user` ----------
     One to the limit of an item, into the inventory; a style once. Nothing happens until it is
     used. With a `quote` it is charged that quote's price, or refused when the quote is spent or
     out of date (the reply carries a fresh one); without one it is charged the price right now. */
  peopleQuizBuy: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const check = await buyable(me, body);
      if (check.error) return no(check.error);
      const { id, qty, it } = check;
      let unit = check.unit;
      if (body.quote) {
        const q = await kvGet(`pqquote:${me}`, null);
        const okQuote = q && !q.used && q.id === String(body.quote) && q.item === id && q.qty === qty && Number(q.exp) > Date.now();
        if (!okQuote) {
          const fresh = { id: randomId(), item: id, qty, unit, total: unit * qty, exp: Date.now() + QUOTE_MS };
          await asMaintenance(() => kvSet(`pqquote:${me}`, fresh));
          return { ...no(MSG.quoteGone()), quote: fresh };
        }
        unit = q.unit;
        /* WF265-19 — THE QUOTE IS SPENT ONLY BY A PURCHASE. This used to mark the quote
           used before the coins check, so a not-enough-coins refusal burned the
           confirmed price and the next press landed in the quote-gone path, announcing
           a "new" price that had never changed. The mark now happens below, once the
           coins check has passed. */
      }
      if ((await coinsOf(me)) < unit * qty) return no(MSG.coins());
      if (body.quote) {
        const q2 = await kvGet(`pqquote:${me}`, null);
        if (q2 && q2.id === String(body.quote)) {
          await asMaintenance(() => kvSet(`pqquote:${me}`, { ...q2, used: true }));
        }
      }
      const rows = Array.from({ length: qty }, () => ({ buyer: me, owner: me, item: id, cost: unit,
        state: it.use === "look" ? "used" : "inv" }));
      await sql`
        INSERT INTO people_quiz_items (buyer, owner, item, cost, state)
        SELECT buyer, owner, item, cost, state FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
          AS t(buyer text, owner text, item text, cost int, state text)`;
      return ok({
        bought: id, qty, spent: unit * qty,
        board: await board(me),
        _log: { summary: fmt("srv:pquiz:log-buy", "Bought {n} of {item} for {cost} coins", { n: qty, item: id, cost: unit * qty }) },
      });
    },
  },

  /* ---------- peopleQuizUse · tier `user` ----------
     Takes one item out of the inventory and puts it to work. An item whose effect cannot apply is
     never used up: a points bonus at the 5× limit, Clear View with no effect on, Squad Boost with
     nobody to reach, a sabotage on somebody who cannot receive one. Hints are used during a question
     and are refused here. */
  peopleQuizUse: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const id = String(body.item || "");
      const it = Object.prototype.hasOwnProperty.call(PQ_SHOP, id) ? PQ_SHOP[id] : null;
      if (!it || it.use === "look") return no(MSG.noItem());
      const eff = (await rewardSettings()).features.eff;
      if (!eff.quiz) return no(MSG.quizOff());
      if (!itemUsable(id, eff)) return no(MSG.itemOff());
      if (it.use === "play") return no(MSG.inPlay());
      const unit = await sql`SELECT id FROM people_quiz_items WHERE owner = ${me} AND item = ${id} AND state = 'inv' ORDER BY id LIMIT 1`;
      if (!unit.length) return no(MSG.notHeld());
      const uid = unit[0].id;
      let blocked = false, reached = 0, target = me;
      if (it.use === "self") {
        if (it.pct && multNow(await activeOf(me)) >= PQ_CAP) return no(MSG.atLimit());
        await sql`UPDATE people_quiz_items SET state = 'active', uses_left = ${it.lasts || 1}, charge = 0, activated_at = NOW() WHERE id = ${uid}`;
      } else if (it.use === "clear") {
        const on = await sql`SELECT id FROM people_quiz_items WHERE owner = ${me} AND item = ANY(${SAB}) AND state = 'active'`;
        if (!on.length) return no(MSG.nothingToClear());
        await sql`UPDATE people_quiz_items SET state = 'used', uses_left = 0 WHERE id = ANY(${on.map((r) => r.id)})`;
        await sql`UPDATE people_quiz_items SET state = 'used', activated_at = NOW() WHERE id = ${uid}`;
      } else if (it.use === "squad") {
        const week = weekOf().start;
        const people = await sql`SELECT username, profile FROM people WHERE active = TRUE`;
        const mine = areaOf((people.find((p) => p.username === me) || {}).profile || {});
        /* AM7-2 — a test account is never reached by a member's Squad Boost */
        for (let i = people.length - 1; i >= 0; i--) if (people[i].username !== me && isTestProfile(people[i].profile)) people.splice(i, 1);
        const played = new Set((await sql`SELECT DISTINCT player FROM people_quiz WHERE at >= (${week}::timestamp AT TIME ZONE 'America/Chicago')`).map((r) => r.player));
        const mates = people.filter((p) => p.username !== me && mine && areaOf(p.profile || {}) === mine && played.has(p.username)).map((p) => p.username);
        if (!mates.length) return no(MSG.noSquad());
        const rows = mates.map((u) => ({ buyer: me, owner: u, item: "squad", cost: 0, state: "active", uses_left: 1 }));
        await sql`
          INSERT INTO people_quiz_items (buyer, owner, item, cost, state, uses_left, activated_at)
          SELECT buyer, owner, item, cost, state, uses_left, NOW() FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
            AS t(buyer text, owner text, item text, cost int, state text, uses_left int)`;
        await sql`UPDATE people_quiz_items SET state = 'used', activated_at = NOW() WHERE id = ${uid}`;
        reached = mates.length;
      } else {
        target = low(body.target);
        if (!target) return no(MSG.pickTarget());
        if (target === me) return no(MSG.notSelf());
        const who = await sql`SELECT username FROM people WHERE username = ${target} AND active = TRUE AND COALESCE(profile->>'test', '') <> 'true'`;
        if (!who.length) return no(MSG.pickTarget());
        if (it.use === "gift") {
          if (multNow(await activeOf(target)) >= PQ_CAP) return no(MSG.atLimit());
          await sql`UPDATE people_quiz_items SET owner = ${target}, state = 'active', uses_left = ${it.lasts}, activated_at = NOW() WHERE id = ${uid}`;
        } else {
          const pr = await prefsOf([me, target]);
          if (!sabOn(pr.get(me))) return no(MSG.optIn());
          if (!sabOn(pr.get(target))) return no(MSG.notOpted());
          const pts = await allPoints();
          const theirs = pts.get(target) || 0;
          if (theirs <= 0) return no(MSG.newPlayer());
          if (!sabReach(pts.get(me) || 0, theirs)) return no(MSG.farBehind());
          const busy = await sql`SELECT 1 FROM people_quiz_items WHERE owner = ${target} AND item = ANY(${SAB}) AND state = 'active'`;
          if (busy.length) return no(MSG.busy());
          const wk = await sql`SELECT COUNT(*)::int AS n FROM people_quiz_items WHERE buyer = ${me} AND owner = ${target}
                                 AND item = ANY(${SAB}) AND state IN ('active', 'used', 'blocked')
                                 AND activated_at >= (${weekOf().start}::timestamp AT TIME ZONE 'America/Chicago')`;
          if (wk[0].n >= SAB_WEEK) return no(MSG.weekly());
          const sh = await sql`SELECT id FROM people_quiz_items WHERE owner = ${target} AND item = 'shield' AND state = 'active' ORDER BY id LIMIT 1`;
          if (sh.length) { blocked = true; await sql`UPDATE people_quiz_items SET state = 'used' WHERE id = ${sh[0].id}`; }
          await sql`UPDATE people_quiz_items SET owner = ${target}, state = ${blocked ? "blocked" : "active"},
                      uses_left = ${blocked ? 0 : it.lasts}, activated_at = NOW() WHERE id = ${uid}`;
        }
      }
      return ok({
        used: id, blocked, reached,
        board: await board(me),
        _log: { target: target === me ? "" : target, summary: fmt("srv:pquiz:log-use", "Used {item}", { item: id }) },
      });
    },
  },

  /* ---------- peopleQuizTrail · tier `user` ----------
     A Treasure Trail chest: the sure reward, or the mystery one drawn HERE from the stated odds. */
  peopleQuizTrail: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      const stQ = await rewardSettings(), eff = stQ.features.eff;
      if (!eff.quiz) return no(MSG.quizOff());
      if (!eff.modes) return no(MSG.modesOff());
      const wk = weekOf(undefined, stQ.quiz.featured);
      const stop = Math.trunc(Number(body.stop) || 0);
      if (!TRAIL_CHESTS.includes(stop)) return no(MSG.trailLocked());
      const at = (await sql`SELECT COUNT(*)::int AS n FROM people_quiz WHERE player = ${me} AND mode = 'trail'
                              AND full_marks AND at >= (${wk.start}::timestamp AT TIME ZONE 'America/Chicago')`)[0].n;
      if (at < stop) return no(MSG.trailLocked());
      const choice = body.choice === "mystery" ? "mystery" : "sure";
      let coins = PQ_TRAIL.sure;
      if (choice === "mystery") {
        let r = Math.random() * 100;
        for (const [pct, c] of PQ_TRAIL.mystery) { r -= pct; if (r < 0) { coins = c; break; } }
      }
      const ins = await sql`
        INSERT INTO people_quiz_trail (player, week, stop, choice, coins) VALUES (${me}, ${wk.start}::date, ${stop}, ${choice}, ${coins})
        ON CONFLICT (player, week, stop) DO NOTHING RETURNING coins`;
      if (!ins.length) return no(MSG.trailTaken());
      return ok({ stop, choice, coins, board: await board(me),
                  _log: { summary: fmt("srv:pquiz:log-trail", "Treasure Trail stop {stop}: {coins} coins", { stop, coins }) } });
    },
  },
};

/* THE SHARED TOTALS, for netlify/actions/rewards.mjs: one points total (this game + the ledger)
   and one coin wallet. This game's own leaderboard score is `quiz`. */
export async function walletOf(me) {
  const [q, coins, led] = await Promise.all([
    sql`SELECT COALESCE(SUM(points + extra), 0)::int AS n FROM people_quiz WHERE player = ${me}`,
    coinsOf(me), ledgerTotals(me)]);
  return { points: q[0].n + led.points, coins, quiz: q[0].n };
}
/** How many faces the game can ask a member about (never their own), for badge thresholds scaled to the roster. */
export async function poolSize(exclude = "") { const p = await poolMap(); return p.size - (p.has(exclude) ? 1 : 0); }

/* Exported for ops/suite_peoplequiz.mjs, which runs this and the Mock's twin over the same answers. */
export { mark as markOf };
