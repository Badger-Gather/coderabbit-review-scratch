/* rewards.mjs — THE SHARED REWARDS: one points total, one coin wallet, one ledger. 3 October 2026.
 *
 * WHAT HE ASKED FOR. "Expand Who's That Badger? into a connected intranet rewards system that
 * encourages Badger Supports members to recognize one another, complete training, make progress
 * on goals, explore events, and participate in the organization." Points and coins belong to the
 * member's account: one shared points total, one coin wallet, separate scores for each quiz's
 * leaderboard with a record of where every reward came from, and profile badges.
 *
 * THE LEDGER. Every reward that is not a quiz answer is one row in `rewards` (migration 019). Its
 * `dkey` is UNIQUE and names the ACT — "the weekly shoutout of member M in week W", "goal G's
 * progress in week W", "event E's details, opened by M" — so a refresh, a second tab, an edit, a
 * repost, a toggled tick or a deleted-and-recreated goal finds the row already there and nothing is
 * paid twice. A row at 0 points and 0 coins records an act a limit stopped. Under an `:unpaid` key it
 * stands from before 7 October 2026, when a daily limit on event rewards and a weekly one on goal
 * rewards recorded the act and stopped the pay; both went that day at his rulings, and
 * adminRewardsBackpay pays the stopped event acts back once (the goal limit had stopped none on the
 * live site). The limits came back that evening as settings, none to start (REWARD_DEFAULTS,
 * payWithin): an act a limit he sets stops is recorded under its key's `:held` twin, which no
 * pay-back reads, so the act's own key stays free for a later open. The badges that count distinct
 * weeks or distinct events read every row, paid or not.
 *
 *   shared points = quiz points (people_quiz.points + extra) + ledger points
 *   shared coins  = quiz coins + daily + trail + relay + ledger coins − coins spent
 * A quiz leaderboard reads only its own quiz's points (`board`); spending never touches points.
 *
 * TIME IS AMERICA/CHICAGO. Days reset at Chicago midnight, weeks start on Monday in Chicago — his
 * rule, applied here and in the quiz, so "once a day" means the same day on every screen.
 *
 * THE LINE IRON RULE 9 STILL DRAWS. Every row is an ACT the member took: posting a shoutout,
 * writing a goal update, completing a goal or a training, pressing an event's Details or Sign Up.
 * Nothing is written because an event card, a goal or a page was SHOWN. Opening an event's details
 * and opening its sign-up link are recorded at his instruction of 3 October 2026 — the sign-up one
 * is called "Signup link opened", never "registered", because nothing here knows whether anybody
 * signed up.
 */

import { sql } from "./db.mjs";
import { kvGet, kvSet, kvPrefix, shownName, acadYear } from "./store.mjs";
import { INSTANCE } from "./instance.generated.mjs";
import { CP_BADGES, cpBadgeDates, compassSettings } from "./compass.mjs";
import { fmtSrv } from "./srvtext.mjs";

/* The instance's zone, from the organisation config — the same value evtime.mjs reads.
 * Multi-organisation Phase 1. */
export const TZ = INSTANCE.year.timezone;
/* The stored REASON of a reward is copy a member reads in their history, so it is a keyed
   sentence like every other server message; the Mock's twin uses the same keys. */
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
/** The America/Chicago calendar day of a moment, as YYYY-MM-DD. */
export function chiDay(d = new Date()) { return DAY_FMT.format(d); }
const utcOf = (day) => { const [y, m, dd] = day.split("-").map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
const isoUTC = (d) => d.toISOString().slice(0, 10);
/** The Monday that starts the Chicago week of a moment. */
export function chiWeek(d = new Date()) {
  const x = utcOf(chiDay(d));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return isoUTC(x);
}
export function chiDayNo(d = new Date()) { return Math.floor(utcOf(chiDay(d)).getTime() / 86400000); }
export function addDays(day, n) { const x = utcOf(day); x.setUTCDate(x.getUTCDate() + n); return isoUTC(x); }
/** Three terms a year by Chicago month: Spring from 1 January, Summer from 1 June, Fall from 1 September. */
export function chiTerm(d = new Date()) {
  const [y, m] = chiDay(d).split("-").map(Number);
  const season = m <= 5 ? "spring" : m <= 8 ? "summer" : "fall";
  const startM = season === "spring" ? 1 : season === "summer" ? 6 : 9;
  return { season, year: y, start: `${y}-${String(startM).padStart(2, "0")}-01` };
}
export function termOfDay(day) { return chiTerm(new Date(`${day}T18:00:00Z`)); }

/* ---------- the amounts, adjustable by administrators ---------- */

/* ---------- THE FEATURE SWITCHES — his brief of 3 October 2026, 21:00 ----------
 * "One clear place to run a simple recognition quiz, enable the full experience, customize
 * individual features, or switch the rewards system off." Three presets, one set of switches,
 * and Off on top of both:
 *   · Basic       the quiz, standard scoring and plain leaderboards; nothing else.
 *   · Everything  every feature that is built. A feature that is not built has no key here, so it
 *                 cannot be switched on before it exists (the Resource Quiz will add
 *                 `resourceQuiz` and `resourceBoard` the day it does).
 *   · Off         outranks every switch. The switches are KEPT, so turning the system back on
 *                 restores exactly what was there.
 * A switch governs BEHAVIOUR, in both halves, not only a screen: netlify/actions/peoplequiz.mjs
 * refuses a purchase with the shop off, a send with sabotage off, a power-up with its family
 * off; the sources below record nothing for a reward that is off. `needs` is the dependency: a
 * feature whose parent is off is off, and the admin pane says why.
 * NOTHING EARNED IS LOST. Points, coins, inventory, badges and history stay in their tables;
 * a power-up whose family is off is PAUSED — it is neither applied nor counted down — and
 * resumes with the same questions left. Sabotage is the one exception, by his words: switching
 * it off ENDS active effects. A member's own opt-outs (pqAuto, pqSab) are never overridden. */
export const FEATURES = {
  quiz: { needs: [] }, boards: { needs: ["quiz"] }, recognition: { needs: ["quiz"] },
  popup: { needs: ["quiz"] }, modes: { needs: ["quiz"] },
  shop: { needs: ["quiz"] }, boosters: { needs: ["quiz"] }, gifting: { needs: ["quiz", "boosters"] },
  hints: { needs: ["quiz"] }, sabotage: { needs: ["quiz"] },
  badgesEarn: { needs: [] }, badgesShow: { needs: [] },
  shoutout: { needs: [] }, training: { needs: [] }, goalProgress: { needs: [] }, goalComplete: { needs: [] },
  eventDetails: { needs: [] }, eventSignup: { needs: [] },
  /* ISSUE REPORTS (REPORT-POINTS, 8 October 2026): points for sending one, and more for its sender when it is marked Fixed. */
  reportSent: { needs: [] }, reportFixed: { needs: [] },
  /* RESOURCE SUGGESTIONS (SUGGEST-20OCT, 20 October 2026, his answer "Points on sending"): points for sending one. */
  suggestSent: { needs: [] },
  /* THE RECOGNITION ROUND, 21:08: scheduled challenges, and collectible badges bought in the shop. */
  challenges: { needs: [] }, collectibles: { needs: ["quiz", "shop"] },
  /* BADGER COMPASS, staged 4 October 2026 — the names this header reserved for the Resource Quiz.
     The game does not need Who's That Badger? to be on, and its leaderboard needs the game. */
  resourceQuiz: { needs: [] }, resourceBoard: { needs: ["resourceQuiz"] },
};
/* DARK UNTIL SOMEBODY SWITCHES IT ON. A feature named here reads OFF under either preset until a
   super admin sets it, so publishing the code never launches the game on its own — Compass waits
   for reviewed questions, the privacy-notice sentence and his release decision. A PRESET NEVER MOVES
   THESE: Basic and Everything keep whatever Compass's own switches say, and "Customized" does not
   count them, so pressing a preset before the game is ready cannot launch it. Off still outranks
   them, as it outranks everything. */
export const DARK_BY_DEFAULT = ["resourceQuiz", "resourceBoard"];
export const FEATURE_KEYS = Object.keys(FEATURES);
const BASIC_ON = ["quiz", "boards", "recognition", "popup"];
export const FEATURE_PRESETS = {
  basic: Object.fromEntries(FEATURE_KEYS.map((k) => [k, BASIC_ON.includes(k)])),
  everything: Object.fromEntries(FEATURE_KEYS.map((k) => [k, true])),
};
/* Which family an item belongs to: to BUY or SEND it (`use`), and for its effect to APPLY. A
   Helping Paw is sent under gifting and, once received, is a booster. */
export const SAB_ITEMS = ["fog", "scramble", "disguise", "flip"];
const ITEM_FAMILY = { boost: "boosters", brainy: "boosters", spark: "boosters", squad: "boosters", paw: "gifting",
  double: "hints", nametag: "hints", detective: "hints", retry: "hints",
  fog: "sabotage", scramble: "sabotage", disguise: "sabotage", flip: "sabotage", shield: "sabotage", clear: "sabotage" };
export function itemUsable(item, eff) { const f = ITEM_FAMILY[item]; return f ? !!eff[f] : !!eff.shop; }
export function itemApplies(item, eff) { const f = item === "paw" ? "boosters" : ITEM_FAMILY[item]; return f ? !!eff[f] : true; }
export function featuresOf(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const preset = r.preset === "basic" ? "basic" : "everything";
  const on = {};
  for (const k of FEATURE_KEYS) on[k] = r.on && typeof r.on[k] === "boolean" ? r.on[k] : (DARK_BY_DEFAULT.includes(k) ? false : FEATURE_PRESETS[preset][k]);
  const off = r.off === true;
  const live = (k) => !off && on[k] && FEATURES[k].needs.every(live);
  const eff = {};
  for (const k of FEATURE_KEYS) eff[k] = live(k);
  eff.rewards = !off;
  return { preset, off, on, eff, customized: FEATURE_KEYS.some((k) => !DARK_BY_DEFAULT.includes(k) && on[k] !== FEATURE_PRESETS[preset][k]),
           by: String(r.by || ""), at: String(r.at || ""), frozenAt: String(r.frozenAt || "") };
}
/** Applies a preset or switches an administrator sent. Returns the state before and after. */
export async function saveFeatures(body, by) {
  const raw = (await kvGet("reward_settings", {})) || {};
  const before = featuresOf(raw.features);
  const r = { preset: before.preset, off: before.off, on: { ...before.on }, frozenAt: before.frozenAt };
  const p = String((body && body.preset) || "");
  if (p === "basic" || p === "everything") {
    r.preset = p; r.on = { ...FEATURE_PRESETS[p] }; r.off = false;
    for (const k of DARK_BY_DEFAULT) r.on[k] = before.on[k];
  }
  else if (p === "off") r.off = true;
  else if (p === "restore") r.off = false;
  if (body && body.on && typeof body.on === "object") {
    for (const k of FEATURE_KEYS) if (typeof body.on[k] === "boolean") r.on[k] = body.on[k];
  }
  r.by = by; r.at = new Date().toISOString();
  let after = featuresOf(r);
  /* BADGE EARNING OFF FREEZES THE COLLECTION AT TODAY: badges are counted from records, so the
     count stops at the day it was switched off and earned badges stay earned. */
  if (!after.eff.badgesEarn && !r.frozenAt) r.frozenAt = chiDay();
  if (after.eff.badgesEarn) r.frozenAt = "";
  let ended = 0;
  if (before.eff.sabotage && !after.eff.sabotage) {
    ended = (await sql`UPDATE people_quiz_items SET state = 'used', uses_left = 0
                        WHERE state = 'active' AND item = ANY(${SAB_ITEMS}) RETURNING id`).length;
  }
  await kvSet("reward_settings", { ...raw, features: r });
  after = featuresOf(r);
  return { before, after, ended };
}

/* HIS STARTING VALUES, every one of them adjustable from Admin › Rewards. Whether each source is
   ON is a feature switch above; `on` here is read from it, never stored twice.
   THE LIMITS ARE SETTINGS (REWARDS-7OCT round 5), his words of 7 Oct 2026: "Also let's have an option to change the
   limits in the settings, there should also be better notices for members why they aren't earning points." None to
   start but the shoutout's one a week, the rule it was built on, so his rulings of that day stand until he sets one:
   "they should earn points and nothing should be blocking them except for obvious abuse", and "Remove it
   (Recommended)" for the weekly goal limit. `limitWeek` counts the rewards of its kind paid this Chicago week,
   `limitDay` today; 0 is none. A stored `perWeek` is never read as a limit (the live record still held one on both goal
   rewards on 7 Oct 2026): rewardSettings copies only the fields named here, and the next save drops it. LIMIT_BOUNDS
   holds the two bounds that are not 0 to NUM_MAX. The page reads both from adminRewardSettings, because the Mock's
   copies are stripped from the published page. Twins: REWARD_DEFAULTS_M, LIMIT_BOUNDS_M and mockFieldOf in
   repo/assets/js/app.js, compared by ops/suite_peoplequiz.mjs. */
/* AN ISSUE REPORT'S TWO REWARDS (REPORT-POINTS), his answer of 8 Oct 2026: "uncapped points when it is sent, and more
   points when a super admin marks it fixed, don't be stingy on the points". Sending pays a shoutout's points, with no
   daily limit to start; being fixed pays its sender a training's.
   TEN TIMES THE POINTS (POINTS-NONGAME), his answer of 9 Oct 2026, "Ten times (Recommended)", to how much more activity
   outside the games should pay; his message of 8 Oct: "give non-game activitiy alot more points, they should actually be
   worth completing". Points only: the coins, the limits and the games' own pay are as they were, nothing already earned
   changes, and a saved amount still wins over these (rewardSettings). Training and a fixed report sit at NUM_MAX. */
export const REWARD_DEFAULTS = {
  shoutout:     { points: 50, coins: 25, boost: 1, limitWeek: 1 },
  goalProgress: { points: 10, coins: 5, limitWeek: 0 },
  goalComplete: { points: 50, coins: 25, limitWeek: 0 },
  eventDetails: { points: 5, coins: 2, limitDay: 0 },
  eventSignup:  { points: 10, coins: 5, limitDay: 0 },
  training:     { points: 100, coins: 25, modules: {} },
  reportSent:   { points: 500, coins: 10, limitDay: 0 },
  reportFixed:  { points: 1000, coins: 25 },
  suggestSent:  { points: 500, coins: 10, limitDay: 0 },
};
const NUM_MAX = 1000;
export const LIMIT_BOUNDS = { "shoutout.limitWeek": [1, 20], "quiz.dayMax": [20, NUM_MAX] };
/** One stored or sent number, inside its field's bounds. */
function fieldOf(k, f, v) {
  const [lo, hi] = LIMIT_BOUNDS[`${k}.${f}`] || [0, NUM_MAX];
  return Math.max(lo, Math.min(hi, Math.trunc(Number(v))));
}
export async function rewardSettings() {
  const raw = (await kvGet("reward_settings", {})) || {};
  const out = {};
  for (const [k, def] of Object.entries(REWARD_DEFAULTS)) {
    const r = raw[k] && typeof raw[k] === "object" ? raw[k] : {};
    const o = { ...def };
    for (const f of Object.keys(def)) {
      if (f === "modules") o.modules = r.modules && typeof r.modules === "object" ? r.modules : {};
      else if (Number.isFinite(Number(r[f]))) o[f] = fieldOf(k, f, r[f]);
    }
    out[k] = o;
  }
  const features = featuresOf(raw.features);
  for (const k of Object.keys(REWARD_DEFAULTS)) out[k].on = features.eff[k];
  out.features = features;
  out.titles = titlesOf(raw.titles);
  out.quiz = quizOf(raw.quiz);
  return out;
}
/* WHO'S THAT BADGER?'S FEATURED MODE (AM6-5, his resume of 5 October 2026, §5): "rotate", the default — the week's number
   picks Mystery Badger, Badger Treasure Trail or Support Squad Relay (weekOf() in netlify/actions/peoplequiz.mjs) — or
   the one mode featured every week. Whether modes run at all is the `modes` switch. The three names are PQ_MODES's. */
export const QUIZ_FEATURED = ["rotate", "mystery", "trail", "relay"];
/* THE DAY'S ANSWERS (REWARDS-7OCT round 5): 300 until a super admin sets another, between 20 and NUM_MAX; an empty box
   puts 300 back. peopleQuizSubmit refuses past it and names it. Twin: mockQuizOf. */
const QUIZ_DAY_MAX = 300;
export function quizOf(raw) {
  const r = raw && typeof raw === "object" ? raw : {}, d = r.dayMax;
  return { featured: QUIZ_FEATURED.includes(r.featured) ? r.featured : "rotate",
           dayMax: d == null || d === "" || !Number.isFinite(Number(d)) ? QUIZ_DAY_MAX : fieldOf("quiz", "dayMax", d) };
}
/* THE TITLE CALLED "NAME ACE" — his Priority 2 of 3 October 2026, 23:20: "Add a setting in Admin →
   Recognition to change the displayed name of the title currently called Name Ace." Stored as
   words only: a blank means the shipped name. The item id (`badge-ace`) never changes, so owning
   it and wearing it carry over whatever it is called. */
export const TITLE_MAX = 40;
export function titlesOf(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const ace = String(r.ace == null ? "" : r.ace).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, TITLE_MAX);
  return { ace };
}
/** A super admin's rename. Returns the titles stored. */
export async function saveTitles(body) {
  const raw = (await kvGet("reward_settings", {})) || {};
  const titles = titlesOf({ ...(raw.titles || {}), ...((body && typeof body === "object") ? body : {}) });
  await kvSet("reward_settings", { ...raw, titles });
  return titles;
}
/** Writes the settings an administrator sent, field by field, inside the same bounds. */
export async function saveRewardSettings(body) {
  const cur = await rewardSettings();
  const next = {};
  for (const [k, def] of Object.entries(REWARD_DEFAULTS)) {
    const inc = body && body[k] && typeof body[k] === "object" ? body[k] : {};
    const o = { ...cur[k] };
    delete o.on;
    for (const f of Object.keys(def)) {
      if (!(f in inc)) continue;
      if (f === "modules") {
        const mods = {};
        for (const [id, v] of Object.entries(inc.modules || {})) {
          if (!/^[\w-]{1,80}$/.test(id) || !v || typeof v !== "object") continue;
          mods[id] = { points: Math.max(0, Math.min(NUM_MAX, Math.trunc(Number(v.points) || 0))),
                       coins: Math.max(0, Math.min(NUM_MAX, Math.trunc(Number(v.coins) || 0))) };
        }
        o.modules = mods;
      } else if (Number.isFinite(Number(inc[f]))) o[f] = fieldOf(k, f, inc[f]);
    }
    next[k] = o;
  }
  const raw = (await kvGet("reward_settings", {})) || {};
  /* EVERYTHING ELSE STORED BESIDE THEM STAYS (AM6-5). This rebuilt the row from the amounts and three named parts, so
     any other part — the quiz's featured mode now — was dropped by every Save Amounts. */
  const quiz = body && body.quiz && typeof body.quiz === "object" ? quizOf({ ...(raw.quiz || {}), ...body.quiz }) : null;
  await kvSet("reward_settings", { ...raw, ...next, ...(quiz ? { quiz } : {}) });
  return rewardSettings();
}

/* ---------- writing one reward ---------- */

/** One row, or nothing when the act was already rewarded. Returns the row written, or null. */
export async function award({ username, source, ref = "", dkey, points = 0, coins = 0, reason = "", earnedOn, board = "", byAdmin = "" }) {
  const rows = await sql`
    INSERT INTO rewards (username, source, ref, dkey, points, coins, board, reason, earned_on, by_admin)
    VALUES (${username}, ${source}, ${String(ref).slice(0, 120)}, ${dkey}, ${Math.trunc(points)}, ${Math.trunc(coins)},
            ${board}, ${String(reason).slice(0, 160)}, ${earnedOn || chiDay()}::date, ${byAdmin})
    ON CONFLICT (dkey) DO NOTHING
    RETURNING source, points, coins, reason`;
  return rows[0] || null;
}

/* PAYING INSIDE A LIMIT HE SETS (REWARDS-7OCT round 5). With no limit (0) this is award(), and a key already taken is
   `why: "done"`. With one, an act already paid says so first; past the limit the act is recorded at nothing under its
   key's `:held` twin, so the badges that count acts still count it, the act's own key stays free for a later open, and
   no pay-back ever reads it (eventBackpay reads `:unpaid` only). Twin: mockPayWithin. */
export async function paidSince(username, source, since) {
  const got = await sql`SELECT COUNT(*)::int AS n FROM rewards
                         WHERE username = ${username} AND source = ${source} AND points + coins > 0 AND earned_on >= ${since}::date`;
  return got[0].n;
}
export async function payWithin({ username, source, ref, dkey, s, limit, since, reason, heldReason }) {
  if (limit > 0) {
    if ((await sql`SELECT 1 FROM rewards WHERE dkey = ${dkey}`).length) return { why: "done" };
    if ((await paidSince(username, source, since)) >= limit) {
      await award({ username, source, ref, dkey: `${dkey}:held`, reason: heldReason });
      return { why: "limit", n: limit };
    }
  }
  const row = await award({ username, source, ref, dkey, points: s.points, coins: s.coins, reason });
  return row ? { row } : { why: "done" };
}

/* ---------- the sources ---------- */

/** A shoutout inside the week's limit (one to start, REWARD_DEFAULTS): points, coins and a Badger Boost in the inventory.
    Returns `{ reward }`, or `{ reward: null, why: "limit", n }` once the week's limit is used — nothing is recorded then,
    as nothing was for a second shoutout before the limits were settings. */
export async function rewardShoutout(username) {
  const st = await rewardSettings();
  const s = st.shoutout;
  if (!s.on) return { reward: null, why: "" };   // switched off: nothing paid, nothing recorded
  const week = chiWeek();
  const used = (await sql`SELECT COUNT(*)::int AS n FROM rewards WHERE username = ${username} AND source = 'shoutout' AND ref = ${week}`)[0].n;
  if (used >= s.limitWeek) return { reward: null, why: "limit", n: s.limitWeek };
  /* the week's first keeps the key it always had; a second, where he allows one, takes the next */
  const row = await award({ username, source: "shoutout", ref: week, dkey: `shoutout:${username}:${week}` + (used ? `:${used + 1}` : ""),
    points: s.points, coins: s.coins, reason: fmt("srv:rewards:reason-shoutout", "Weekly shoutout bonus") });
  const boosts = st.features.eff.boosters ? s.boost : 0;   // no Badger Boost while boosters are off
  if (row && boosts > 0) {
    const items = Array.from({ length: boosts }, () => ({ buyer: username, owner: username, item: "boost", cost: 0, state: "inv", source: "shoutout" }));
    await sql`
      INSERT INTO people_quiz_items (buyer, owner, item, cost, state, source)
      SELECT buyer, owner, item, cost, state, source FROM jsonb_to_recordset(${JSON.stringify(items)}::jsonb)
        AS t(buyer text, owner text, item text, cost int, state text, source text)`;
  }
  return { reward: row ? { ...row, boost: boosts } : null, why: "" };
}

/* WHAT COUNTS AS PROGRESS: a written update of at least 15 characters, or the bar moved forward by
   at least 10 points. Opening a goal, rewording it or nudging the bar back and forth does not. */
export const GOAL_NOTE_MIN = 15;
export const GOAL_STEP_MIN = 10;
export function goalProgressCounts(note, from, to) {
  return String(note || "").trim().length >= GOAL_NOTE_MIN || (Number(to) - Number(from)) >= GOAL_STEP_MIN;
}
/** A goal update by its owner: progress once per goal per week and completion once per goal, each inside any weekly limit
    he sets. Returns `{ rows, why }`; `why` names what stopped a reward when nothing was paid, for the member's note. */
export async function rewardGoal(username, goal, { note, from, to, complete }) {
  const st = await rewardSettings();
  const week = chiWeek();
  const rows = [];
  let why = "", n = 0;
  /* A GOAL IS NAMED BY ITS OWNER AND ITS TITLE, not its id, so deleting a goal and setting it
     again is the same goal to every reward below. */
  const title = String(goal.title || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120) || String(goal.id);
  /* ONCE PER GOAL, AND A WEEKLY LIMIT ONLY IF HE SETS ONE. His answer of 7 Oct 2026 to the weekly goal limit was "Remove it
     (Recommended)"; that evening the limits came back as settings, none to start (REWARD_DEFAULTS). Members cannot create
     goals — directors set them — so once per goal is the guard against farming: progress once a goal a Chicago week,
     completion once a goal ever, each by the ledger's key. Twin: mockRewardGoal. */
  if (st.goalProgress.on) {
    if (goalProgressCounts(note, from, to)) {
      const r = await payWithin({ username, source: "goal-progress", ref: goal.id, dkey: `goal-progress:${username}:${title}:${week}`,
        s: st.goalProgress, limit: st.goalProgress.limitWeek, since: week, reason: fmt("srv:rewards:reason-progress", "Goal progress"),
        heldReason: fmt("srv:rewards:reason-progress-held", "Goal progress (weekly reward limit reached)") });
      if (r.row) rows.push(r.row); else { why = `goal-${r.why}`; n = r.n || 0; }
    } else if (!complete) why = "goal-small";
  }
  if (complete && st.goalComplete.on) {
    /* ONCE PER DISTINCT GOAL — reopening, re-ticking or recreating it finds the row there. */
    const r = await payWithin({ username, source: "goal-complete", ref: goal.id, dkey: `goal-complete:${username}:${title}`,
      s: st.goalComplete, limit: st.goalComplete.limitWeek, since: week, reason: fmt("srv:rewards:reason-complete", "Goal completed"),
      heldReason: fmt("srv:rewards:reason-complete-held", "Goal completed (weekly reward limit reached)") });
    if (r.row) rows.push(r.row); else { why = `complete-${r.why}`; n = r.n || 0; }
  }
  if (rows.length) return { rows, why: "" };
  return { rows, why, n, ...(why === "goal-small" ? { chars: GOAL_NOTE_MIN, step: GOAL_STEP_MIN } : {}) };
}

/** An event's details opened, or its sign-up link opened: paid once per event and act, inside any daily limit he sets.
    Returns payWithin's `{ row }` or `{ why, n }`, and `{}` when the reward is switched off. */
export async function rewardEvent(username, eventId, act) {
  const key = act === "signup" ? "eventSignup" : "eventDetails";
  const source = act === "signup" ? "event-signup" : "event-details";
  const s = (await rewardSettings())[key];
  if (!s.on) return {};                // switched off: nothing recorded
  /* ONCE PER EVENT AND ACT is the guard against farming: the row takes the event's own key, so opening the same event
     again never pays twice. The once-a-day limit that stood here went at his ruling of 7 Oct 2026: "they should earn
     points and nothing should be blocking them except for obvious abuse" — it paid only the first event a member opened
     each day, and on the live site 11 event acts by six people had never been paid. An open it stopped sits under the
     event's `:unpaid` key, which eventBackpay below pays once. A daily limit is now his to set (`limitDay`, none to
     start); an open it stops is held under the `:held` key, and the event's own key stays free for a later open. Twin:
     mockRewardEvent. */
  return payWithin({ username, source, ref: eventId, dkey: `${source}:${username}:${eventId}`, s, limit: s.limitDay, since: chiDay(),
    reason: act === "signup" ? fmt("srv:rewards:reason-signup", "Signup link opened") : fmt("srv:rewards:reason-details", "Event details opened"),
    heldReason: act === "signup" ? fmt("srv:rewards:reason-signup-held", "Signup link opened (daily reward limit reached)")
                                 : fmt("srv:rewards:reason-details-held", "Event details opened (daily reward limit reached)") });
}

/* PAYING BACK WHAT THE ONCE-A-DAY LIMIT STOPPED — his answer of 7 Oct 2026, "Pay them once": a one-time button in
   Recognition (adminRewardsBackpay), each payment dated the day it was earned. An event act the old limit recorded at
   nothing sits under its event's `:unpaid` key; it is paid under the event's own key, the one a paid open takes, so a
   member already paid for that event (opened again, or paid on a later day) gets nothing more and a second press finds
   every key taken. A reward switched off pays nothing back, and nor does an account no longer active. `apply: false`
   counts and writes nothing. Twin: mockEventBackpay in repo/assets/js/app.js. */
export async function eventBackpay({ apply = false } = {}) {
  const st = await rewardSettings();
  const rows = await sql`
    SELECT u.username, u.source, u.ref, to_char(u.earned_on, 'YYYY-MM-DD') AS day, left(u.dkey, length(u.dkey) - 7) AS base
      FROM rewards u JOIN people p ON p.username = u.username AND p.active = TRUE
     WHERE u.source IN ('event-details', 'event-signup') AND u.dkey LIKE '%:unpaid' AND u.points + u.coins = 0
       AND NOT EXISTS (SELECT 1 FROM rewards w WHERE w.dkey = left(u.dkey, length(u.dkey) - 7))
     ORDER BY u.at, u.id`;
  let acts = 0, points = 0, coins = 0;
  const people = new Set();
  for (const r of rows) {
    const s = st[r.source === "event-signup" ? "eventSignup" : "eventDetails"];
    if (!s.on || !(s.points + s.coins)) continue;
    if (apply) {
      const row = await award({ username: r.username, source: r.source, ref: r.ref, dkey: r.base, points: s.points, coins: s.coins, earnedOn: r.day,
        reason: r.source === "event-signup" ? fmt("srv:rewards:reason-signup-back", "Signup link opened (paid back)")
                                            : fmt("srv:rewards:reason-details-back", "Event details opened (paid back)") });
      if (!row) continue;
    }
    acts++; points += s.points; coins += s.coins; people.add(r.username);
  }
  return { acts, points, coins, people: [...people] };
}

/* AN ISSUE REPORT, SENT OR MARKED FIXED (REPORT-POINTS) — his answer of 8 Oct 2026, above REWARD_DEFAULTS. Each act is
   paid once a report, under the report's own key, whoever holds the report after a merge: sending inside any daily limit
   he sets (none to start; the 30 reports a day anyone may send, REPORT_DAY_MAX in netlify/actions/reports.mjs, is the
   line before that), and its sender when a super admin marks it Fixed, so reopening it and fixing it again finds the key
   taken. Dismissed pays nothing, and nothing paid for sending is taken back. Returns payWithin's `{ row }` or
   `{ why, n }`, and `{}` when the reward is switched off. Twin: mockRewardReport. */
export async function rewardReport(username, id, ref, act) {
  const fixed = act === "fixed";
  const s = (await rewardSettings())[fixed ? "reportFixed" : "reportSent"];
  if (!s.on) return {};                // switched off: nothing recorded
  const source = fixed ? "report-fixed" : "report-sent";
  const reason = fixed
    ? (ref ? fmt("srv:rewards:reason-report-fixed-ref", "Issue report fixed: {ref}", { ref }) : fmt("srv:rewards:reason-report-fixed", "Issue report fixed"))
    : (ref ? fmt("srv:rewards:reason-report-sent-ref", "Issue report sent: {ref}", { ref }) : fmt("srv:rewards:reason-report-sent", "Issue report sent"));
  return payWithin({ username, source, ref: String(id), dkey: `${source}:${id}`, s, limit: fixed ? 0 : s.limitDay, since: chiDay(), reason,
    heldReason: fmt("srv:rewards:reason-report-held", "Issue report sent (daily reward limit reached)") });
}

/** A resource suggestion sent, once a suggestion (SUGGEST-20OCT, his answer of 20 October 2026 "Points on sending"). */
export async function rewardSuggestion(username, id, rname) {
  const s = (await rewardSettings()).suggestSent;
  if (!s.on) return {};                // switched off: nothing recorded
  const source = "suggest-sent";
  const reason = rname ? fmt("srv:rewards:reason-suggest-sent-ref", "Resource suggestion sent: {ref}", { ref: rname })
                       : fmt("srv:rewards:reason-suggest-sent", "Resource suggestion sent");
  return payWithin({ username, source, ref: String(id), dkey: `${source}:${id}`, s, limit: s.limitDay, since: chiDay(), reason,
    heldReason: fmt("srv:rewards:reason-suggest-held", "Resource suggestion sent (daily reward limit reached)") });
}

/* The amounts one training completion pays: a per-requirement override where one is set, the
   family amounts otherwise. One computation, read by the paying path and the counting path. */
const trainingAmounts = (s, reqId) => {
  const mod = s.modules && s.modules[reqId];
  return { points: mod ? mod.points : s.points, coins: mod ? mod.coins : s.coins };
};

/** A verified training completion, once per requirement per academic year (a renewal is a new year). */
export async function rewardTraining(username, reqId, title, { year = acadYear(), earnedOn } = {}) {
  const s = (await rewardSettings()).training;
  if (!s.on) return null;              // switched off: nothing recorded; the one-time award can be run later
  const amt = trainingAmounts(s, reqId);
  return award({ username, source: "training", ref: reqId, dkey: `training:${username}:${reqId}:${year}`,
    points: amt.points, coins: amt.coins, reason: fmt("srv:rewards:reason-training", "Training completed: {title}", { title: String(title || reqId).slice(0, 100) }),
    earnedOn: earnedOn || chiDay() });
}

/* What rewardTraining WOULD pay for one completion, counted without writing — the backfill's
   preview (apply: false). The same switch, the same amounts, the same key: null when the family
   is off or the year's award is already on the ledger. Twin: mockTrainingDue. */
export async function trainingAwardDue(username, reqId, { year = acadYear() } = {}) {
  const s = (await rewardSettings()).training;
  if (!s.on) return null;
  if ((await sql`SELECT 1 FROM rewards WHERE dkey = ${`training:${username}:${reqId}:${year}`}`).length) return null;
  return trainingAmounts(s, reqId);
}

/* ---------- reading ---------- */

export async function ledgerTotals(username) {
  const r = await sql`SELECT COALESCE(SUM(points), 0)::int AS p, COALESCE(SUM(coins), 0)::int AS c FROM rewards WHERE username = ${username}`;
  return { points: r[0].p, coins: r[0].c };
}
export async function history(username, limit = 60) {
  const rows = await sql`
    SELECT source, ref, points, coins, reason, to_char(earned_on, 'YYYY-MM-DD') AS day, by_admin
      FROM rewards WHERE username = ${username} ORDER BY at DESC, id DESC LIMIT ${limit}`;
  return rows.map((r) => ({ source: r.source, points: r.points, coins: r.coins, reason: r.reason, day: r.day, byAdmin: r.by_admin ? true : false }));
}

/* THE OVERALL LEADERBOARD, filterable by where the points came from. "quiz" is Who's That Badger?;
   every other filter is a ledger source family. */
export const BOARD_SOURCES = { all: null, quiz: [], shoutout: ["shoutout"], training: ["training"],
  goals: ["goal-progress", "goal-complete"], events: ["event-details", "event-signup"],
  compass: ["compass", "compass-round", "compass-building", "compass-offcampus"] };
/** Everyone's total for one source family since a day, ranked — points down, then name, so ties always fall the
    same way. overallBoard is its first 25; the leaderboard pop-up (LB-2) reads the whole of it for the caller's own
    place. Coins are never read, so spending them never moves anyone. */
export async function overallRanked(filter = "all", since = null) {
  const f = Object.prototype.hasOwnProperty.call(BOARD_SOURCES, filter) ? filter : "all";
  /* AM7-2 — a test account is on no board */
  const people = await sql`SELECT username, name FROM people WHERE active = TRUE AND COALESCE(profile->>'test', '') <> 'true'`;
  const nameOf = new Map(people.map((p) => [p.username, shownName(p.name || p.username.split("@")[0])]));
  const tot = new Map();
  const add = (u, n) => { if (nameOf.has(u)) tot.set(u, (tot.get(u) || 0) + n); };
  if (f === "all" || f === "quiz") {
    const q = await sql`SELECT player, SUM(points + extra)::int AS n FROM people_quiz
                         WHERE (${since}::date IS NULL OR (at AT TIME ZONE 'America/Chicago')::date >= ${since}::date) GROUP BY player`;
    q.forEach((r) => add(r.player, r.n));
  }
  if (f !== "quiz") {
    const srcs = BOARD_SOURCES[f];
    const l = await sql`SELECT username, SUM(points)::int AS n FROM rewards
                         WHERE (${srcs}::text[] IS NULL OR source = ANY(${srcs}::text[]))
                           AND (${since}::date IS NULL OR earned_on >= ${since}::date) GROUP BY username`;
    l.forEach((r) => add(r.username, r.n));
  }
  return [...tot].filter(([, n]) => n > 0).map(([u, n]) => ({ email: u, name: nameOf.get(u), points: n }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}
export async function overallBoard(filter = "all", since = null) { return (await overallRanked(filter, since)).slice(0, 25); }
/** A leaderboard period's first day, on the dates every board here uses: today, this Chicago week (from Monday),
    this term, or none for all time. */
export function sinceOf(span) { return span === "today" ? chiDay() : span === "week" ? chiWeek() : span === "term" ? chiTerm().start : null; }
/** A future quiz's own leaderboard: the ledger rows carrying its `board`. */
export async function quizBoard(board, since = null) {
  /* AM7-2 — a test account is on no board */
  const people = await sql`SELECT username, name FROM people WHERE active = TRUE AND COALESCE(profile->>'test', '') <> 'true'`;
  const nameOf = new Map(people.map((p) => [p.username, shownName(p.name || p.username.split("@")[0])]));
  const rows = await sql`SELECT username, SUM(points)::int AS n FROM rewards WHERE board = ${board}
                          AND (${since}::date IS NULL OR earned_on >= ${since}::date) GROUP BY username ORDER BY n DESC`;
  return rows.filter((r) => nameOf.has(r.username) && r.n > 0).map((r) => ({ email: r.username, name: nameOf.get(r.username), points: r.n })).slice(0, 25);
}

/* ---------- badges ----------
 *
 * EARNED BY THEIR STATED CRITERIA, AND BY NOTHING ELSE. Every count below reads answers or acts;
 * none reads coins, boosts or multipliers, and the knowledge badges read only first, unassisted,
 * unsabotaged answers. One badge per achievement, upgrading Bronze → Silver → Gold, rather than
 * three nearly identical badges. Thresholds are starting values.
 */
export const BADGES = [
  { id: "first-paw",  tiers: [1] },
  { id: "faces",      tiers: [5, 15, 30], scale: true },
  { id: "detective",  tiers: [10, 30, 75] },
  { id: "picture",    tiers: [5, 15, 30] },
  { id: "beyond",     tiers: [5, 10, 20], scale: true },
  { id: "first-cheer", tiers: [1] },
  { id: "presence",   tiers: [4, 8, 12] },
  { id: "learning",   tiers: [1, 3, 5] },
  { id: "strides",    tiers: [4, 8, 12] },
  { id: "goals",      tiers: [1, 5, 10] },
  { id: "explorer",   tiers: [3, 5, 10] },
  { id: "plans",      tiers: [1, 3, 5] },
  { id: "wanderer",   tiers: [3, 6, 10] },
  { id: "hello",      tiers: [1] },
  /* BADGER COMPASS's seven (BC-07), defined with their evidence in netlify/lib/compass.mjs */
  ...CP_BADGES,
];
const dayOfTs = (ts) => chiDay(new Date(ts));
/* A ROSTER SMALLER THAN THE GOLD THRESHOLD scales every tier in proportion, keeps them rising,
   and drops any that would repeat: 5 / 15 / 30 on a roster of five faces is 1 / 3 / 5. */
export function scaleTiers(tiers, pool) {
  const top = tiers[tiers.length - 1];
  if (!(pool > 0) || pool >= top) return tiers;
  const out = [];
  for (const t of tiers) {
    let v = Math.max(1, Math.min(pool, Math.round((t * pool) / top)));
    if (out.length && v <= out[out.length - 1]) v = out[out.length - 1] + 1;
    if (v <= pool) out.push(v);
  }
  return out;
}
/** The events whose sign-up link this member has opened — the refs of their own
    'event-signup' ledger rows, the same rows badgesFor below counts for Plans in
    Motion. Read by the events payload so a card can say the member already opened
    that sign-up; it is the caller's own record, shown only to the caller, and it
    says a link was opened, never that a sign-up was completed. */
export async function signupPressesFor(username) {
  if (!username) return [];
  const rows = await sql`SELECT DISTINCT ref FROM rewards WHERE username = ${username} AND source = 'event-signup'`;
  return rows.map((r) => r.ref);
}
export async function badgesFor(username, { full = false, poolSize = 0, until = "" } = {}) {
  const [first, faces, det, pic, beyond, shouts, learning, goals, explorer, plans, wanderer, person, photo] = await Promise.all([
    sql`SELECT MIN(at) AS at FROM people_quiz WHERE player = ${username}`,
    sql`SELECT subject, MIN(at) AS at FROM people_quiz WHERE player = ${username} AND name_right AND NOT assisted AND NOT sabotaged
         AND subject IS NOT NULL GROUP BY subject ORDER BY 2`,
    sql`SELECT at FROM people_quiz WHERE player = ${username} AND asks = 'dir' AND full_marks AND NOT assisted AND NOT sabotaged ORDER BY at`,
    sql`SELECT at FROM people_quiz WHERE player = ${username} AND asks LIKE 'name+dir%' AND full_marks AND NOT assisted AND NOT sabotaged ORDER BY at`,
    sql`SELECT subject, MIN(at) AS at FROM people_quiz WHERE player = ${username} AND asks IN ('year', 'bio') AND full_marks
         AND NOT assisted AND NOT sabotaged AND subject IS NOT NULL GROUP BY subject ORDER BY 2`,
    kvPrefix("shout:"),
    sql`SELECT ref, MIN(earned_on) AS d FROM rewards WHERE username = ${username} AND source = 'training' GROUP BY ref ORDER BY 2`,
    sql`SELECT id, closed_at AS at FROM goals WHERE username = ${username} AND state = 'complete' ORDER BY closed_at`,
    sql`SELECT ref, MIN(earned_on) AS d FROM rewards WHERE username = ${username} AND source = 'event-details' GROUP BY ref ORDER BY 2`,
    sql`SELECT ref, MIN(earned_on) AS d FROM rewards WHERE username = ${username} AND source = 'event-signup' GROUP BY ref ORDER BY 2`,
    sql`SELECT wk FROM (SELECT date_trunc('week', (at AT TIME ZONE 'America/Chicago'))::date AS wk, COUNT(*) AS n
                          FROM people_quiz WHERE player = ${username} AND mode <> 'practice' GROUP BY 1) s WHERE n >= 5 ORDER BY wk`,
    sql`SELECT profile FROM people WHERE username = ${username}`,
    kvGet(`photo:${username}`, ""),
  ]);
  /* CHALLENGES, for custom badges that count them: one entry per challenge joined, one win per
     challenge whose result names this member. */
  const [entered, won] = await Promise.all([
    sql`SELECT e.at FROM challenge_entries e JOIN challenges c ON c.id = e.challenge WHERE e.username = ${username} ORDER BY e.at`,
    sql`SELECT updated_at AS at FROM challenges WHERE state = 'completed' AND result->'winners' ? ${username} ORDER BY updated_at`,
  ]);
  const toDay = (v) => (v == null ? "" : (v instanceof Date ? isoUTC(v) : String(v).slice(0, 10)));
  /* BADGER COMPASS: this member's answers, and the weeks everyone together reached Support Together's goal */
  const cpSt = await compassSettings();
  const [cpAtts, cpTeam] = await Promise.all([
    sql`SELECT qid, scn, rnd, rids, obj, ok, retry, at FROM compass_attempts WHERE player = ${username} ORDER BY at, id`,
    sql`SELECT date_trunc('week', (at AT TIME ZONE 'America/Chicago'))::date AS wk FROM compass_attempts WHERE NOT retry GROUP BY 1 HAVING COUNT(*) >= ${cpSt.goal}`,
  ]);
  const cpIso = (v) => (v instanceof Date ? v : new Date(v)).toISOString();
  const cpDated = cpBadgeDates(cpAtts.map((r) => ({ ...r, scn: r.scn || "", rids: r.rids || [], at: cpIso(r.at) })), cpSt,
    (iso) => chiDay(new Date(iso)), (iso) => chiWeek(new Date(iso)), cpTeam.map((r) => toDay(r.wk)));
  /* strides: weeks with progress, counted from the goal-progress ledger rows' own days */
  const strideRows = await sql`SELECT DISTINCT date_trunc('week', earned_on)::date AS wk FROM rewards
                                WHERE username = ${username} AND source = 'goal-progress' ORDER BY 1`;
  const myShouts = shouts.map((r) => r.value).filter((v) => v && v.by === username && v.ts).sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  const shoutWeeks = []; const seenW = new Set();
  for (const s of myShouts) { const w = chiWeek(new Date(s.ts)); if (!seenW.has(w)) { seenW.add(w); shoutWeeks.push(w); } }
  const prof = (person[0] && person[0].profile) || {};
  const helloPhoto = !!photo, helloBio = String(prof.bio || "").trim().length >= 20;
  const helloDone = helloPhoto && helloBio;
  const dated = {
    "first-paw": first[0] && first[0].at ? [dayOfTs(first[0].at)] : [],
    faces: faces.map((r) => dayOfTs(r.at)),
    detective: det.map((r) => dayOfTs(r.at)),
    picture: pic.map((r) => dayOfTs(r.at)),
    beyond: beyond.map((r) => dayOfTs(r.at)),
    "first-cheer": myShouts.length ? [dayOfTs(myShouts[0].ts)] : [],
    presence: shoutWeeks,
    learning: learning.map((r) => toDay(r.d)),
    strides: strideRows.map((r) => toDay(r.wk)),
    goals: goals.map((r) => (r.at ? dayOfTs(r.at) : chiDay())),
    explorer: explorer.map((r) => toDay(r.d)),
    plans: plans.map((r) => toDay(r.d)),
    wanderer: wanderer.map((r) => toDay(r.wk)),
    hello: helloDone ? [""] : [],
    "challenges-entered": entered.map((r) => dayOfTs(r.at)),
    "challenges-won": won.map((r) => dayOfTs(r.at)),
    ...cpDated,
  };
  const out = BADGES.map((b) => {
    /* "Adjust thresholds to the available roster": a face count cannot ask for more faces than the
       quiz has, so the tiers shrink to the pool when it is small. */
    const tiers = b.scale ? scaleTiers(b.tiers, poolSize) : b.tiers;
    /* Badge earning switched off: the count stops at the day it was switched off. */
    const list = (dated[b.id] || []).filter((d) => !until || !d || d <= until);
    let tier = 0;
    tiers.forEach((t, i) => { if (list.length >= t) tier = i + 1; });
    const earnedOn = tier ? (list[tiers[tier - 1] - 1] || "") : "";
    const out = { id: b.id, tier, tiers: tiers.length, earnedOn, term: earnedOn ? termOfDay(earnedOn) : null };
    if (full) { out.have = list.length; out.next = tier < tiers.length ? tiers[tier] : null; out.thresholds = tiers; }
    /* HELLO, BADGER! is earned whole or not at all — its dated list above stays as it is, and
       the tier with it — but its progress is two steps, a photo and a biography, and the owner
       is told the count of steps done and which stand done, so the badge can stand in Close to
       Earning and name the step that remains. Owner-only, like every count here: this runs
       only under `full`, which memberBadges asks for only about the owner. */
    if (full && b.id === "hello") {
      out.have = (helloPhoto ? 1 : 0) + (helloBio ? 1 : 0);
      out.next = tier ? null : 2;
      out.thresholds = [2];
      out.steps = { photo: helloPhoto, bio: helloBio };
    }
    return out;
  });
  out.counts = Object.fromEntries(Object.entries(dated).map(([k, v]) => [k, v.filter((d) => !until || !d || d <= until)]));
  return out;
}
/* THE COUNTERS an Earned custom badge may name — his ruling of 21:10, "pick a counter and a
   number". Each is one of the lists above. */
export const BADGE_COUNTERS = ["first-paw", "faces", "detective", "picture", "beyond", "first-cheer", "presence",
  "learning", "strides", "goals", "explorer", "plans", "wanderer", "challenges-entered", "challenges-won",
  "cp-bearing", "cp-resources", "cp-connections", "cp-navigator", "cp-trail", "cp-lasting", "cp-pathfinder"];
