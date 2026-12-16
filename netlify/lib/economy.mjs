/* economy.mjs — WHAT COINS ARE WORTH: how many an answer earns and what the shop charges. 3 October 2026.
 *
 * HIS BRIEF OF 3 OCTOBER 2026, 23:20 (WTB-21 and WTB-22), in short:
 *   · coins follow the challenge and the variety of what somebody answers — difficulty and the
 *     number of details matched, how broad the chosen question types are, whether the person was
 *     met before, whether a missed match is now right, whether it was right under sabotage;
 *   · a narrow round of easy questions earns fewer coins than a varied, hard one, and the effect is
 *     shown BEFORE the round starts;
 *   · learning somebody new and fixing a miss pay a bonus worth chasing, and missing on purpose to
 *     farm the fix bonus does not work;
 *   · accessibility settings never cost coins, and neither does a question type the roster has no
 *     data for; focused practice for somebody who is struggling stays worthwhile;
 *   · point boosts multiply question POINTS only and never coins;
 *   · shop prices have a base, a floor and a ceiling, move modestly with progress, stay affordable
 *     for new and struggling players, are shown before purchase and do not move during one;
 *   · super admins set prices, limits and earning rates in Admin › Recognition, with a fixed-price
 *     override per item.
 *
 * EVERYTHING HERE IS PURE except economySettings()/saveEconomy(), so the Mock in
 * repo/assets/js/app.js carries a line-for-line twin and ops/suite_peoplequiz.mjs runs both over
 * the same inputs. The browser's copy of breadthPct() — the number shown before a round — is held
 * equal to this one by the same suite.
 */

import { kvGet, kvSet } from "./store.mjs";

/* THE QUESTION TYPES a player can switch on, and the facet each answer belongs to. A major is a
   biography-type fact, as the settings screen has always grouped it. */
export const ECON_TYPES = ["name", "dir", "role", "spill", "bio", "year"];
export const TYPE_OF = { name: "name", dir: "dir", role: "role", spill: "spill", year: "year", major: "bio", bio: "bio" };

/* THE SHOP'S PRICES. `base` is the price for a player in the middle; `min` and `max` bound every
   automatic price; `fixed`, when a super admin sets it, replaces the automatic price outright.
   One-time styles are priced as goals worth saving for; power-ups as things used often. */
export const ITEM_BASE = {
  double: 30, nametag: 30, detective: 30, retry: 40,
  clear: 40, shield: 50, brainy: 60, spark: 70, paw: 80, squad: 90, boost: 100,
  fog: 40, scramble: 40, disguise: 35, flip: 40,
  "frame-red": 250, "frame-blue": 250, "frame-green": 250, "frame-purple": 300, "frame-teal": 300,
  "frame-silver": 350, "frame-gold": 400, "frame-rainbow": 500,
  "glow-teal": 650, "glow-gold": 700, "glow-rainbow": 900,
  "badge-ace": 600, "cheer-confetti": 300,
};
const MIN_OF = (b) => Math.max(1, Math.round(b * 0.75));
const MAX_OF = (b) => Math.max(1, Math.round(b * 1.35));

export const ECON_DEFAULTS = {
  /* per answer: `answer` for answering at all, then a full-marks bonus by difficulty; `initials` on
     top for a full-marks answer to an abbreviated-name question. The variety factor multiplies
     these. The four bonuses below are added after it and are never multiplied. */
  coins: {
    answer: 1, easy: 1, medium: 2, hard: 3, initials: 1,
    learn: 5, improve: 4, improveWeek: 10, sabotage: 3, round: 5, daily: 15,
    breadthLow: 75, breadthHigh: 125,
  },
  /* the modest adjustment: up to `balancePct` for a balance at or above `balanceRef`, up to
     `rankPct` for the top of the all-time quiz board, and `helpPct` off for a new or struggling
     player. The balance part stops rising at `balanceRef`, so saving always gets somebody closer. */
  pricing: { balanceRef: 600, balancePct: 15, rankPct: 15, helpPct: 20 },
  limits: { bag: 20, buy: 5 },
  /* THE LOOK-BACK WINDOW (AM8-4): a person asked about in the member's last `rounds` rounds or last `days` days is not asked
     about again — the same default as Badger Compass's, for the same reason: one day matches the game's daily rhythm,
     three rounds keeps a face from coming straight back in a long sitting. Missed faces and the Daily Challenge are the
     member's own choice and are exempt. */
  lookback: { rounds: 3, days: 1 },
};
const COIN_KEYS = Object.keys(ECON_DEFAULTS.coins);
const PRICING_KEYS = Object.keys(ECON_DEFAULTS.pricing);
const LIMIT_KEYS = Object.keys(ECON_DEFAULTS.limits);
const NUM_MAX = 5000;
const int = (v, lo, hi, d) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && v !== "" && v !== null ? Math.max(lo, Math.min(hi, n)) : d;
};

/** The stored economy, every value bounded, every missing value its default. */
export function econOf(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const coins = {}, pricing = {}, limits = {}, items = {};
  const rc = r.coins || {}, rp = r.pricing || {}, rl = r.limits || {}, ri = r.items || {};
  for (const k of COIN_KEYS) coins[k] = int(rc[k], 0, k === "breadthLow" || k === "breadthHigh" ? 300 : 1000, ECON_DEFAULTS.coins[k]);
  if (coins.breadthHigh < coins.breadthLow) coins.breadthHigh = coins.breadthLow;
  for (const k of PRICING_KEYS) pricing[k] = int(rp[k], k === "balanceRef" ? 1 : 0, k === "balanceRef" ? NUM_MAX : 90, ECON_DEFAULTS.pricing[k]);
  limits.bag = int(rl.bag, 1, 99, ECON_DEFAULTS.limits.bag);
  limits.buy = int(rl.buy, 1, 20, ECON_DEFAULTS.limits.buy);
  for (const [id, base] of Object.entries(ITEM_BASE)) {
    const x = ri[id] && typeof ri[id] === "object" ? ri[id] : {};
    const b = int(x.base, 1, NUM_MAX, base);
    let lo = int(x.min, 1, NUM_MAX, MIN_OF(b)), hi = int(x.max, 1, NUM_MAX, MAX_OF(b));
    if (hi < lo) hi = lo;
    const fixed = x.fixed === null || x.fixed === undefined || x.fixed === "" ? null : int(x.fixed, 0, NUM_MAX, null);
    items[id] = { base: b, min: lo, max: hi, fixed };
  }
  const rlb = r.lookback || {};
  const lookback = { rounds: int(rlb.rounds, 0, 20, ECON_DEFAULTS.lookback.rounds), days: int(rlb.days, 0, 30, ECON_DEFAULTS.lookback.days) };
  return { coins, pricing, limits, items, lookback };
}
/** The people a member was asked about inside the look-back window, from their own answers (newest first or not):
 *  `rows` are { subject, rid, at }. Sorted. */
export function recentSubjects(rows, nowMs, lookback) {
  const lb = lookback || ECON_DEFAULTS.lookback;
  const since = lb.days > 0 ? nowMs - lb.days * 86400000 : Infinity;
  const latest = new Map();
  for (const r of rows || []) { if (!r.rid) continue; const t = Date.parse(r.at); if (!latest.has(r.rid) || t > latest.get(r.rid)) latest.set(r.rid, t); }
  const inRounds = new Set([...latest].sort((a, b) => b[1] - a[1]).slice(0, Math.max(0, lb.rounds)).map((x) => x[0]));
  const out = new Set();
  for (const r of rows || []) if (r.subject && (Date.parse(r.at) >= since || (r.rid && inRounds.has(r.rid)))) out.add(r.subject);
  return [...out].sort();
}
export async function economySettings() {
  const raw = (await kvGet("reward_settings", {})) || {};
  return econOf(raw.economy);
}
/** Writes what a super admin sent, bounded, and returns the result. */
export async function saveEconomy(body) {
  const raw = (await kvGet("reward_settings", {})) || {};
  const cur = econOf(raw.economy);
  const inc = body && typeof body === "object" ? body : {};
  const next = { coins: { ...cur.coins, ...(inc.coins || {}) }, pricing: { ...cur.pricing, ...(inc.pricing || {}) },
                 limits: { ...cur.limits, ...(inc.limits || {}) }, items: { ...cur.items }, lookback: { ...cur.lookback, ...(inc.lookback || {}) } };
  for (const [id, v] of Object.entries(inc.items || {})) {
    if (!Object.prototype.hasOwnProperty.call(ITEM_BASE, id) || !v || typeof v !== "object") continue;
    next.items[id] = { ...cur.items[id], ...v };
  }
  const clean = econOf(next);
  /* AN ITEM NOBODY HAS PRICED STAYS UNSTORED (AM6-4, 5 October 2026). econOf() fills every item with its default, and
     storing that wrote all twenty-eight prices on any save — so a save of the coin rates alone (Recognition's earning
     wizard sends only what changed) turned "follows the shipped price" into a stored copy of it, which a later change
     to ITEM_BASE would never reach. Only items already stored or sent now are written; what is returned and read is the
     same full view as before. The full form sends every item, so it stores what it always stored. Twin: the Mock's
     adminSetQuizShop in repo/assets/js/app.js. */
  const had = raw.economy && raw.economy.items && typeof raw.economy.items === "object" ? Object.keys(raw.economy.items) : [];
  const keep = new Set(had.concat(Object.keys(inc.items || {})));
  const stored = { ...clean, items: Object.fromEntries(Object.entries(clean.items).filter(([id]) => keep.has(id))) };
  await kvSet("reward_settings", { ...raw, economy: stored });
  return econOf(stored);
}

/* ---------- PRICES ---------- */
/* ctx: { balance, rank, of, answered, accuracy } — the player's coins, their place on the all-time
   quiz board (0 = not on it) out of how many, answers given ever, and the share of their last
   twenty that were full marks (null before any). */
export function helpedOf(ctx) {
  const answered = Number((ctx && ctx.answered) || 0);
  const acc = ctx && ctx.accuracy != null ? Number(ctx.accuracy) : null;
  return answered < 30 || (answered >= 10 && acc != null && acc < 50);
}
export function priceOf(id, ctx, econ) {
  const it = econ.items[id];
  if (!it) return null;
  if (it.fixed != null) return it.fixed;
  const p = econ.pricing;
  const bal = Math.max(0, Math.min(1, Number((ctx && ctx.balance) || 0) / p.balanceRef));
  const rank = Number((ctx && ctx.rank) || 0), of = Number((ctx && ctx.of) || 0);
  const standing = rank > 0 && of > 0 ? (of <= 1 ? 1 : 1 - (rank - 1) / (of - 1)) : 0;
  const adj = (p.balancePct * bal + p.rankPct * standing - (helpedOf(ctx) ? p.helpPct : 0)) / 100;
  return Math.max(it.min, Math.min(it.max, Math.round(it.base * (1 + adj))));
}

/* ---------- COINS ---------- */
/* THE VARIETY FACTOR, as a percentage. `chosen` is the question types the player switched on,
   `available` the types the roster can actually ask about. A type with no data is left out of both
   sides, so a thin roster never costs anybody coins. One type earns breadthLow, all of them
   breadthHigh, evenly in between. A focused round — missed faces, the daily challenge, a weekly
   mode — is always 100. */
export function breadthPct(chosen, available, econ, focused) {
  if (focused) return 100;
  const av = ECON_TYPES.filter((t) => (available || []).includes(t));
  const k = av.filter((t) => (chosen || []).includes(t)).length;
  const n = av.length;
  if (n <= 1 || k <= 0) return 100;
  const c = econ.coins;
  return Math.round(c.breadthLow + ((c.breadthHigh - c.breadthLow) * (k - 1)) / (n - 1));
}
/* One answer's coins. a: { level, full, retry, assisted, nfmt, newFace, improve, sabotaged,
   roundBonus } plus the round's breadth percentage. Returns { coins, bonus: [...] }. */
export function coinsForAnswer(a, pct, econ) {
  const c = econ.coins;
  const full = !!a.full && !a.retry;
  let base = c.answer + (full ? (c[a.level] || 0) : 0);
  const bonus = [];
  if (full && a.nfmt && a.nfmt !== "full") { base += c.initials; bonus.push("initials"); }
  let coins = Math.round((base * (pct == null ? 100 : pct)) / 100);
  if (full && !a.assisted && a.newFace) { coins += c.learn; bonus.push("new"); }
  if (full && !a.assisted && a.improve) { coins += c.improve; bonus.push("improve"); }
  if (full && a.sabotaged) { coins += c.sabotage; bonus.push("sabotage"); }
  if (a.roundBonus) { coins += c.round; bonus.push("round"); }
  return { coins: Math.max(0, coins), bonus };
}
