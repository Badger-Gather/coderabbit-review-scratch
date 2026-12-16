/* recognition.mjs — MANUAL AWARDS, CUSTOM BADGES AND SCHEDULED CHALLENGES. 3 October 2026.
 *
 * His brief of 3 October 2026, 21:08, and his answers of 21:10:
 *   · super admins alone award points and badges (and run challenges, which award both);
 *   · a member takes part in a challenge by pressing Join, with an optional short entry;
 *   · an Earned custom badge is earned by an existing counter reaching a number;
 *   · a challenge picks winners automatically only when its creator chose one of five rules:
 *     everyone who entered · the first N entries · N drawn at random · the top N by
 *     Who's That Badger? points earned during the challenge · everyone who earned at least X
 *     shared points during the challenge.
 * Migration 020 holds the tables; manual points are rows in the `rewards` ledger (source
 * "manual"), so they reach the shared total and never a quiz score or recognition count.
 *
 * ONE PRESS, ONE AWARD. Manual points are keyed by the review's own request key and the member;
 * a badge is UNIQUE per member; a challenge prize is keyed by challenge and member. A repeated
 * submission finds the row already there.
 *
 * TIME. Challenges are entered and shown in America/Chicago: "2026-10-12T18:00" from the form is
 * read as Chicago wall-clock time and stored as a moment. Scheduled, Active and Awaiting results
 * are derived from the clock on every read, so a challenge that ends while its administrator is
 * offline is waiting for them the next time anybody looks — and an automatic rule, when one was
 * chosen, settles it on that same read.
 *
 * Twin: the Mock's branches of the same names in repo/assets/js/app.js.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { shownName, areaOf, AREA_IDS, randomId } from "../lib/store.mjs";
import { plain } from "../lib/sanitize.mjs";
import { normalizeWebUrl } from "../lib/weburl.mjs";
import { PROTOTYPE_KEYS } from "../lib/safekey.mjs";
import { overallRanked, sinceOf } from "../lib/rewards.mjs";
import { leadersOf } from "./compass.mjs";
import { digest } from "../lib/merge.mjs";
import { award, rewardSettings, chiDay, termOfDay, BADGE_COUNTERS } from "../lib/rewards.mjs";
import { assignedTrainingDone } from "./training.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const MSG = {
  off: () => fmt("srv:recog:off", "Unable to Save. Rewards are switched off."),
  pickPeople: () => fmt("srv:recog:pick-people", "Unable to Award. Choose at least one member."),
  points: () => fmt("srv:recog:points", "Unable to Award. Enter between 1 and 1000 points."),
  /* AM6-7: an award is points, coins or both — up to 1000 of each, and at least one of them */
  amount: () => fmt("srv:recog:amount", "Unable to Award. Enter points or coins, up to 1000 of each."),
  key: () => fmt("srv:recog:key", "Unable to Award. Reload the page and try again."),
  noBadge: () => fmt("srv:recog:no-badge", "Unable to Find. That badge does not exist."),
  notAwardable: () => fmt("srv:recog:not-awardable", "Unable to Award. That badge is not set to be awarded."),
  notForSale: () => fmt("srv:recog:not-for-sale", "Unable to Buy. That badge is not for sale."),
  collectOff: () => fmt("srv:recog:collect-off", "Unable to Buy. Collectible badges are switched off."),
  haveIt: () => fmt("srv:recog:have-it", "Unable to Buy. You already have this badge."),
  coins: () => fmt("srv:recog:coins", "Unable to Buy. Earn more coins, then try again."),
  noChallenge: () => fmt("srv:recog:no-challenge", "Unable to Find. That challenge does not exist."),
  chOff: () => fmt("srv:recog:ch-off", "Unable to Join. Challenges are switched off."),
  locked: () => fmt("srv:recog:locked", "Unable to Join. Finish the training assigned to you first."),
  notOpen: () => fmt("srv:recog:not-open", "Unable to Join. This challenge is not accepting entries."),
  notFor: () => fmt("srv:recog:not-for", "Unable to Join. This challenge is for a different group."),
  needEntry: () => fmt("srv:recog:need-entry", "Unable to Join. This challenge asks for a short entry or a link."),
  badLink: () => fmt("srv:recog:bad-link", "Unable to Join. That link does not look like a web address. Check it and try again."),
  chTitle: () => fmt("srv:recog:ch-title", "Unable to Save. Give the challenge a title."),
  chDates: () => fmt("srv:recog:ch-dates", "Unable to Save. Enter a start and an end, with the end after the start."),
  chImage: () => fmt("srv:recog:ch-image", "Unable to Save. The image address must start with https://"),
  chAudience: () => fmt("srv:recog:ch-audience", "Unable to Save. Choose at least one directorate or person, or All Members."),
  chRule: () => fmt("srv:recog:ch-rule", "Unable to Save. Choose a number for the automatic rule."),
  chDone: () => fmt("srv:recog:ch-done", "Unable to Change. This challenge is already completed."),
  chNotEnded: () => fmt("srv:recog:ch-not-ended", "Unable to Finalize. This challenge has not ended yet."),
  chNoWinners: () => fmt("srv:recog:ch-no-winners", "Unable to Finalize. Choose at least one winner, or close it with no winner."),
  chNotEntrant: () => fmt("srv:recog:ch-not-entrant", "Unable to Finalize. Every winner must have joined the challenge."),
};
const ICONS = ["i-star", "i-heart", "i-trophy", "i-book", "i-users", "i-calendar", "i-check", "i-mic", "i-pin", "i-link", "i-quiz", "i-image", "i-chart", "i-coin", "i-shield", "i-briefcase"];
/* `topCompass` (BC-07, master prompt §12: "Reuse Training & Challenges for time-limited challenges"): a Badger Compass
   challenge is an ordinary challenge — dates, audience, the training-first rule, prizes paid once — whose winners are the
   top N by the points Compass paid during it (the ledger rows on its board). */
export const AUTO_RULES = ["everyone", "first", "random", "topQuiz", "threshold", "topCompass"];
const MAX_PEOPLE = 300;
/* THE ADMIN CHALLENGE READ'S CEILING (Q-1336, deep credit audit C-F6): far above any count
   this organisation reaches — a handful of challenges a term since 2023 — so the pane shows
   everything it shows today; the ceiling exists so the read stops growing with history.
   Entries are fetched for exactly the challenges the read returns, never for the whole
   entries table. */
const ADMIN_CHALLENGE_LIMIT = 500;

const low = (v) => String(v == null ? "" : v).trim().toLowerCase();
async function activePeople(list) {
  const want = [...new Set((Array.isArray(list) ? list : []).map(low).filter(Boolean))].slice(0, MAX_PEOPLE);
  if (!want.length) return { found: [], unknown: [] };
  const rows = await sql`SELECT username FROM people WHERE username = ANY(${want}) AND active = TRUE`;
  const have = new Set(rows.map((r) => r.username));
  return { found: want.filter((u) => have.has(u)), unknown: want.filter((u) => !have.has(u)) };
}
function httpsImage(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const n = normalizeWebUrl(s);
  if (!n || !/^https:\/\//i.test(n) || n.length > 500) return null;
  return n;
}
function slug(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "badge";
}

/* ---------- custom badges ---------- */
async function badgeRows() {
  return sql`SELECT * FROM badge_defs ORDER BY category, name`;
}
function defOut(d) {
  return { id: d.id, name: d.name, description: d.description, icon: d.icon, image: d.image, category: d.category,
           available: d.available, earnCounter: d.earn_counter, earnThreshold: d.earn_threshold,
           awardable: d.awardable, price: d.price == null ? null : Number(d.price) };
}
/* ONE ROW, CHECKED. Returns { clean, problems }. Never writes. */
function checkBadge(row, existingByName, seenNames, n) {
  const problems = [];
  const name = plain(row && row.name, Infinity).trim();
  if (!name) problems.push(fmt("srv:recog:b-name", "Row {n}: the name is missing.", { n }));
  else if (name.length > 60) problems.push(fmt("srv:recog:b-name-long", "Row {n}: keep the name to 60 characters.", { n }));
  const id = row && row.id ? String(row.id) : "";
  const key = name.toLowerCase();
  if (name && seenNames.has(key)) problems.push(fmt("srv:recog:b-dup-row", "Row {n}: \"{name}\" appears twice in this list.", { n, name }));
  const clash = existingByName.get(key);
  if (name && clash && clash !== id) problems.push(fmt("srv:recog:b-dup", "Row {n}: a badge called \"{name}\" already exists.", { n, name }));
  const description = plain(row && row.description, Infinity).trim();
  if (description.length > 200) problems.push(fmt("srv:recog:b-desc-long", "Row {n}: keep the description to 200 characters.", { n }));
  const image = httpsImage(row && row.image);
  if (image === null) problems.push(fmt("srv:recog:b-image", "Row {n}: the image address must start with https://", { n }));
  const icon = ICONS.includes(String(row && row.icon)) ? String(row.icon) : "i-star";
  const category = plain(row && row.category, Infinity).trim().slice(0, 40);
  const earnCounter = BADGE_COUNTERS.includes(String(row && row.earnCounter)) ? String(row.earnCounter) : "";
  const earnThreshold = earnCounter ? Math.max(0, Math.min(1000, Math.trunc(Number(row.earnThreshold) || 0))) : 0;
  if (earnCounter && earnThreshold < 1) problems.push(fmt("srv:recog:b-threshold", "Row {n}: an earned badge needs a number of at least 1.", { n }));
  const awardable = row && row.awardable === true;
  const priceRaw = row && row.price != null && String(row.price).trim() !== "" ? Math.trunc(Number(row.price)) : null;
  if (priceRaw != null && !(priceRaw >= 1 && priceRaw <= 10000)) problems.push(fmt("srv:recog:b-price", "Row {n}: a coin price is between 1 and 10000.", { n }));
  const price = priceRaw != null && priceRaw >= 1 && priceRaw <= 10000 ? priceRaw : null;
  if (!earnCounter && !awardable && price == null) problems.push(fmt("srv:recog:b-method", "Row {n}: choose at least one way to get it: earned, awarded, or bought.", { n }));
  const available = !(row && row.available === false);
  if (name) seenNames.add(key);
  return { problems, clean: { id, name, description, image: image || "", icon, category, available, earnCounter, earnThreshold, awardable, price } };
}
/** A member's custom badges: earned by counter, or held because awarded, bought or won. */
export async function customBadgesFor(username, counts, { full = false } = {}) {
  const [defs, held] = await Promise.all([
    badgeRows(),
    sql`SELECT badge, method, at FROM badge_awards WHERE username = ${username}`]);
  const heldBy = new Map(held.map((h) => [h.badge, h]));
  const out = [];
  for (const d of defs) {
    const h = heldBy.get(d.id);
    let tier = 0, earnedOn = "", method = "", have = 0, next = null;
    if (h) { tier = 1; method = h.method; earnedOn = chiDay(new Date(h.at)); }
    else if (d.earn_counter && d.earn_threshold > 0) {
      const list = (counts && counts[d.earn_counter]) || [];
      have = list.length;
      if (have >= d.earn_threshold) { tier = 1; method = "earned"; earnedOn = list[d.earn_threshold - 1] || ""; }
      else next = d.earn_threshold;
    }
    if (!tier && !d.available) continue;
    const kinds = [d.earn_counter ? "earned" : "", d.awardable ? "awarded" : "", d.price != null ? "collectible" : ""].filter(Boolean);
    const b = { id: `c:${d.id}`, custom: true, name: d.name, description: d.description, icon: d.icon, image: d.image,
                category: d.category, kinds, method, tier, tiers: 1, earnedOn, term: earnedOn ? termOfDay(earnedOn) : null,
                counter: d.earn_counter, threshold: d.earn_threshold, price: d.price == null ? null : Number(d.price) };
    if (full) { b.have = have; b.next = next; }
    out.push(b);
  }
  return out;
}

/* ---------- challenges ---------- */
/** Scheduled, Active, Awaiting results — read off the clock. */
export function statusOf(c, now = Date.now()) {
  if (c.state === "draft") return "draft";
  if (c.state === "completed") return "completed";
  const s = new Date(c.starts_at).getTime(), e = new Date(c.ends_at).getTime();
  if (now < s) return "scheduled";
  if (now < e) return "active";
  return "awaiting";
}
function audienceOf(raw) {
  const a = raw && typeof raw === "object" ? raw : {};
  const kind = ["areas", "people"].includes(a.kind) ? a.kind : "all";
  return { kind, areas: (Array.isArray(a.areas) ? a.areas : []).filter((x) => AREA_IDS.includes(x)),
           people: (Array.isArray(a.people) ? a.people : []).map(low).filter(Boolean).slice(0, MAX_PEOPLE) };
}
function inAudience(c, username, area) {
  const a = audienceOf(c.audience);
  if (a.kind === "areas") return a.areas.includes(area);
  if (a.kind === "people") return a.people.includes(username);
  return true;
}
function prizesOf(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return { points: Math.max(0, Math.min(1000, Math.trunc(Number(p.points) || 0))),
           coins: Math.max(0, Math.min(1000, Math.trunc(Number(p.coins) || 0))),
           badge: String(p.badge || "").slice(0, 60) };
}
function ruleOf(raw) {
  if (!raw || typeof raw !== "object" || !AUTO_RULES.includes(raw.kind)) return null;
  const n = Math.max(0, Math.min(1000, Math.trunc(Number(raw.n) || 0)));
  return { kind: raw.kind, n };
}
async function names(list) {
  if (!list.length) return new Map();
  const rows = await sql`SELECT username, name FROM people WHERE username = ANY(${list})`;
  return new Map(rows.map((r) => [r.username, shownName(r.name || r.username.split("@")[0])]));
}
/* PRIZES ARE PAID ONCE: points and coins as one ledger row per winner keyed by challenge and
   member, a badge as one holding (UNIQUE per member). Never a quiz score. */
async function payPrizes(c, winners, by) {
  const p = prizesOf(c.prizes);
  const day = chiDay();
  for (const u of winners) {
    if (p.points || p.coins) {
      await award({ username: u, source: "challenge", ref: c.id, dkey: `challenge:${c.id}:${u}`, points: p.points, coins: p.coins,
        reason: fmt("srv:recog:reason-challenge", "Challenge won: {title}", { title: String(c.title).slice(0, 100) }), earnedOn: day, byAdmin: by });
    }
    if (p.badge) {
      await sql`INSERT INTO badge_awards (badge, username, method, by_admin, reason, ref)
                SELECT ${p.badge}, ${u}, 'challenge', ${by}, ${String(c.title).slice(0, 160)}, ${c.id}
                 WHERE EXISTS (SELECT 1 FROM badge_defs WHERE id = ${p.badge})
                ON CONFLICT (badge, username) DO NOTHING`;
    }
  }
}
/* THE FIVE AUTOMATIC RULES. Only ever run for a challenge whose creator chose one. */
async function autoWinners(c) {
  const rule = ruleOf(c.auto_rule);
  if (!rule) return null;
  const entries = await sql`SELECT username, at FROM challenge_entries WHERE challenge = ${c.id} ORDER BY at, username`;
  /* AM7-2 — a test account may enter a challenge to try it, and never wins one */
  const tests = new Set((await sql`SELECT username FROM people WHERE username = ANY(${entries.map((e) => e.username)}) AND COALESCE(profile->>'test', '') = 'true'`).map((r) => r.username));
  const all = entries.map((e) => e.username).filter((u) => !tests.has(u));
  if (rule.kind === "everyone") return all;
  if (rule.kind === "first") return all.slice(0, rule.n);
  if (rule.kind === "random") {
    const pool = all.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, rule.n);
  }
  if (!all.length) return [];
  if (rule.kind === "topCompass") {
    const rows = await sql`SELECT username AS u, SUM(points)::int AS n FROM rewards WHERE board = 'compass' AND username = ANY(${all})
                            AND at >= ${c.starts_at} AND at < ${c.ends_at} GROUP BY username ORDER BY n DESC, username`;
    return rows.filter((r) => r.n > 0).slice(0, rule.n).map((r) => r.u);
  }
  if (rule.kind === "topQuiz") {
    const rows = await sql`SELECT player, SUM(points + extra)::int AS n FROM people_quiz
                            WHERE player = ANY(${all}) AND at >= ${c.starts_at} AND at < ${c.ends_at} GROUP BY player ORDER BY n DESC, player`;
    return rows.filter((r) => r.n > 0).slice(0, rule.n).map((r) => r.player);
  }
  const [q, l] = await Promise.all([
    sql`SELECT player AS u, SUM(points + extra)::int AS n FROM people_quiz WHERE player = ANY(${all}) AND at >= ${c.starts_at} AND at < ${c.ends_at} GROUP BY player`,
    sql`SELECT username AS u, SUM(points)::int AS n FROM rewards WHERE username = ANY(${all}) AND at >= ${c.starts_at} AND at < ${c.ends_at} AND source <> 'challenge' GROUP BY username`]);
  const tot = new Map();
  for (const r of q.concat(l)) tot.set(r.u, (tot.get(r.u) || 0) + r.n);
  return all.filter((u) => (tot.get(u) || 0) >= rule.n);
}
async function finalize(c, winners, note, by, none) {
  await payPrizes(c, winners, by);
  const result = { winners, note: String(note || "").slice(0, 300), by, at: new Date().toISOString(), none: !!none };
  await sql`UPDATE challenges SET state = 'completed', result = ${JSON.stringify(result)}::jsonb, updated_at = NOW() WHERE id = ${c.id} AND state <> 'completed'`;
  return result;
}
/** Settles every ended challenge that carries an automatic rule. Runs on reads; idempotent. */
export async function settleDue() {
  const due = await sql`SELECT * FROM challenges WHERE state = 'published' AND ends_at <= NOW() AND auto_rule IS NOT NULL`;
  for (const c of due) {
    const w = await autoWinners(c);
    if (w) await asMaintenance(() => finalize(c, w, "", "auto", w.length === 0));
  }
}
function chOut(c, { names: nm, entries, mine, full } = {}) {
  const status = statusOf(c);
  const r = c.result || null;
  const o = { id: c.id, title: c.title, description: c.description, image: c.image, instructions: c.instructions, criteria: c.criteria,
              startsAt: new Date(c.starts_at).toISOString(), endsAt: new Date(c.ends_at).toISOString(), entryMode: c.entry_mode,
              prizes: prizesOf(c.prizes), status, mine: mine || null,
              result: r && status === "completed" ? { winners: (r.winners || []).map((u) => ({ email: u, name: (nm && nm.get(u)) || u })), note: r.note, none: !!r.none, auto: r.by === "auto" } : null };
  if (full) {
    o.audience = audienceOf(c.audience); o.autoRule = ruleOf(c.auto_rule); o.owner = c.owner; o.state = c.state;
    o.entries = (entries || []).map((e) => ({ email: e.username, name: (nm && nm.get(e.username)) || e.username, body: e.body, link: e.link, at: new Date(e.at).toISOString() }));
    o.resolvedBy = r ? r.by : ""; o.resolvedAt = r ? r.at : "";
  }
  return o;
}
/* "2026-10-12T18:00", read as Chicago wall-clock time. */
async function chicagoMoment(v) {
  const s = String(v || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const r = await sql`SELECT (${s}::timestamp AT TIME ZONE 'America/Chicago') AS t`;
  return r[0].t;
}

/* The full leaderboard page's "From" choice on Combined (AM6-2): every family of BOARD_SOURCES but Compass's — see
   leaderboardPop. Twin: LB_SOURCES_M in repo/assets/js/app.js. */
const LB_SOURCES = ["all", "quiz", "shoutout", "goals", "events", "training"];

export const recognitionRoutes = {
  /* ---------- leaderboardPop · tier `user` ---------- LB-2, his addendum of 4 October 2026, §5: the leaderboard
     pop-up beside Search. One tab and one period: the top ten, and the caller's own place when it is outside them.
     Combined is every intranet point — the people quiz's own table plus the shared ledger, each award counted once
     (the quiz never writes to the ledger), coins never; People is Who's That Badger?'s; Resources is Badger
     Compass's own board, with each member's "Show me on the Compass leaderboard" choice. A tab whose feature is
     switched off says so. A read: opening the pop-up records nothing. Names and points only, never an address.
     AM6-2, his resume of 5 October 2026, §4 — the same read draws the full page (#/quiz) as well:
       · All Time is the default period now (the browser always names one);
       · `n` is 10 for the pop-up and 25 for the page;
       · `source` narrows Combined to one family of points, for the page's "From" choice. Compass is not one of
         them: Compass's own points are the Resources tab, where the "Show me" choice applies, and a Combined view
         filtered to Compass alone would rank the members who chose to stay off that board;
       · each row carries `face`, a one-way key of the member's address (merge.mjs digest(), the same function as
         ovDigest() in the browser), so the page draws the face from the directory it already holds — the reply
         still names nobody by address.
     Twin: the Mock's leaderboardPop in repo/assets/js/app.js. */
  leaderboardPop: {
    tier: "user",
    async run({ body, session }) {
      const me = session.u;
      /* AM12-4 — Find That Building! is its own game with its own board: the Buildings tab, and Resources is Compass alone.
         24 November 2026 (Nicholas's direction): the Off Campus tab is merged into Buildings — the Buildings tab counts
         Find That Building! and Find That Place! together (leadersOf's "merged"), and a request for the old "offcampus"
         tab lands on Combined, the same fallback as any tab the board does not have. */
      const tab = ["combined", "resources", "people", "buildings"].includes(body.tab) ? body.tab : "combined";
      const span = ["week", "today", "term", "all"].includes(body.span) ? body.span : "all";
      const n = Number(body.n) === 25 ? 25 : 10;
      const source = tab === "combined" && LB_SOURCES.includes(body.source) ? body.source : "all";
      const face = (email) => digest(String(email || "").toLowerCase());
      const eff = (await rewardSettings()).features.eff;
      const on = { combined: !!eff.boards, people: !!eff.quiz, resources: !!(eff.resourceQuiz && eff.resourceBoard),
                   buildings: !!(eff.resourceQuiz && eff.resourceBoard) };
      if (!on[tab]) return { ok: true, tab, span, source, n, on, off: true, top: [], me: null, total: 0 };
      let top, mine, total = 0;
      if (tab === "resources" || tab === "buildings") {
        const L = await leadersOf(me, span, n, tab === "buildings" ? "merged" : "resources");
        total = L.of || 0;
        top = L.top.map((r, i) => ({ rank: i + 1, name: r.name, points: r.points, me: r.email === me, face: face(r.email) }));
        mine = L.me.rank > n ? { rank: L.me.rank, points: L.me.points } : L.me.rank ? null : { rank: 0, points: 0, hidden: !!L.me.hidden };
      } else {
        const list = await overallRanked(tab === "people" ? "quiz" : source, sinceOf(span));
        total = list.length;
        const at = list.findIndex((r) => r.email === me);
        top = list.slice(0, n).map((r, i) => ({ rank: i + 1, name: r.name, points: r.points, me: r.email === me, face: face(r.email) }));
        mine = at >= n ? { rank: at + 1, points: list[at].points } : at >= 0 ? null : { rank: 0, points: 0 };
      }
      return { ok: true, tab, span, source, n, on, top, me: mine, total };
    },
  },

  /* ---------- adminAwardPoints · tier `super` ----------
     Points to one or many members. One press: the review's request key names the
     award, so a second submission of the same review pays nobody twice.
     AM6-7, his resume of 5 October 2026, §5 — "manual points or coin awards": `coins` joins `points`, each 0 to 1000
     and at least one above 0, both on the one ledger row per member under the same key. A call with points alone is
     the award it always was. Twin: the Mock's adminAwardPoints. */
  adminAwardPoints: {
    tier: "super",
    async run({ body, session }) {
      if (!(await rewardSettings()).features.eff.rewards) return no(MSG.off());
      const points = Math.trunc(Number(body.points) || 0), coins = Math.trunc(Number(body.coins) || 0);
      if (points < 0 || points > 1000 || coins < 0 || coins > 1000 || (!points && !coins)) return no(MSG.amount());
      const key = String(body.awardKey || "");
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) return no(MSG.key());
      const { found, unknown } = await activePeople(body.usernames);
      if (!found.length) return no(MSG.pickPeople());
      /* CF-36 — an award may carry a short reason the member reads in their own history. Optional,
         never required: a reason never gates an action (his standing ruling). */
      const reason = plain(body.reason, 160);
      const awarded = [], already = [];
      for (const u of found) {
        const row = await award({ username: u, source: "manual", ref: key, dkey: `manual:${key}:${u}`, points, coins, reason, byAdmin: session.u });
        (row ? awarded : already).push(u);
      }
      return ok({ awarded, already, unknown, points, coins,
        _log: { summary: coins
                  ? fmt("srv:recog:log-points-coins", "{n} members awarded {points} points and {coins} coins", { n: awarded.length, points, coins })
                  : fmt("srv:recog:log-points", "{n} members awarded {points} points", { n: awarded.length, points }),
                next: { members: awarded.length, points, coins } } });
    },
  },

  /* ---------- badgeCatalog · tier `user` ---------- the custom badges a member can see. A read. */
  badgeCatalog: {
    tier: "user",
    async run({ session }) {
      const eff = (await rewardSettings()).features.eff;
      const defs = (await badgeRows()).filter((d) => d.available).map(defOut);
      const held = (await sql`SELECT badge FROM badge_awards WHERE username = ${session.u}`).map((r) => r.badge);
      return ok({ badges: defs, held, collectibles: eff.collectibles });
    },
  },

  /* ---------- buyBadge · tier `user` ---------- a collectible, once, for its coin price. */
  buyBadge: {
    tier: "user",
    async run({ body, session }) {
      const eff = (await rewardSettings()).features.eff;
      if (!eff.collectibles) return no(MSG.collectOff());
      const id = String(body.badge || "");
      const d = (await sql`SELECT * FROM badge_defs WHERE id = ${id}`)[0];
      if (!d) return no(MSG.noBadge());
      if (!d.available || d.price == null) return no(MSG.notForSale());
      const { walletOf } = await import("./peoplequiz.mjs");
      if ((await walletOf(session.u)).coins < d.price) return no(MSG.coins());
      const ins = await sql`INSERT INTO badge_awards (badge, username, method, cost) VALUES (${id}, ${session.u}, 'bought', ${d.price})
                             ON CONFLICT (badge, username) DO NOTHING RETURNING id`;
      if (!ins.length) return no(MSG.haveIt());
      return ok({ bought: id, spent: Number(d.price), _log: { summary: fmt("srv:recog:log-buy", "Bought the {name} badge for {n} coins", { name: d.name, n: d.price }) } });
    },
  },

  adminBadges: {
    tier: "admin",
    async run() {
      const defs = await badgeRows();
      const counts = await sql`SELECT badge, COUNT(*)::int AS n FROM badge_awards GROUP BY badge`;
      const held = new Map(counts.map((r) => [r.badge, r.n]));
      return ok({ badges: defs.map((d) => ({ ...defOut(d), held: held.get(d.id) || 0 })), counters: BADGE_COUNTERS, icons: ICONS });
    },
  },

  /* ---------- adminSaveBadges · tier `super` ----------
     One badge or many (the editable table and the import template both send rows). `apply:false`
     is the preview: every row checked, nothing written. `apply:true` writes every row that
     passed and returns, row by row, which were written and which need correcting — nothing is
     skipped in silence. A row carrying an existing id edits that badge. */
  adminSaveBadges: {
    tier: "super",
    async run({ body, session }) {
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 200) : [];
      const existing = await badgeRows();
      const byName = new Map(existing.map((d) => [d.name.toLowerCase(), d.id]));
      const ids = new Set(existing.map((d) => d.id));
      const seen = new Set();
      const report = rows.map((row, i) => {
        const { problems, clean } = checkBadge(row || {}, byName, seen, i + 1);
        if (clean.id && !ids.has(clean.id)) problems.push(fmt("srv:recog:b-gone", "Row {n}: the badge being edited no longer exists.", { n: i + 1 }));
        return { row: i + 1, name: clean.name, ok: problems.length === 0, problems, action: clean.id ? "update" : "create", clean };
      });
      if (body.apply === true) {
        for (const r of report) {
          if (!r.ok) continue;
          const c = r.clean;
          let id = c.id;
          /* SWP-4 — a badge called "Prototype" would mint `prototype`, which the router now refuses as a key anywhere in a
             request, so the three names count as taken here, as they do for training ids (training.mjs). */
          if (!id) { id = slug(c.name); let k = 2; while (ids.has(id) || PROTOTYPE_KEYS.includes(id)) id = `${slug(c.name)}-${k++}`; ids.add(id); }
          await sql`
            INSERT INTO badge_defs (id, name, description, icon, image, category, available, earn_counter, earn_threshold, awardable, price, created_by)
            VALUES (${id}, ${c.name}, ${c.description}, ${c.icon}, ${c.image}, ${c.category}, ${c.available}, ${c.earnCounter}, ${c.earnThreshold}, ${c.awardable}, ${c.price}, ${session.u})
            ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, icon = EXCLUDED.icon, image = EXCLUDED.image,
              category = EXCLUDED.category, available = EXCLUDED.available, earn_counter = EXCLUDED.earn_counter,
              earn_threshold = EXCLUDED.earn_threshold, awardable = EXCLUDED.awardable, price = EXCLUDED.price, updated_at = NOW()`;
          r.id = id;
        }
      }
      const written = body.apply === true ? report.filter((r) => r.ok).length : 0;
      return ok({ applied: body.apply === true, written, report: report.map(({ clean, ...r }) => r), badges: (await badgeRows()).map(defOut),
        _log: body.apply === true ? { summary: fmt("srv:recog:log-badges", "{n} badge definitions saved", { n: written }) } : undefined });
    },
  },

  /* ---------- adminAwardBadge · tier `super` ---------- one badge to many members.
     AM6-6: `preview: true` checks everything the award checks and writes nothing, returning who would receive it and
     who already holds it — the award wizard's review names both before anything is applied. Twin: the Mock's. */
  adminAwardBadge: {
    tier: "super",
    async run({ body, session }) {
      if (!(await rewardSettings()).features.eff.rewards) return no(MSG.off());
      const id = String(body.badge || "");
      const d = (await sql`SELECT * FROM badge_defs WHERE id = ${id}`)[0];
      if (!d) return no(MSG.noBadge());
      if (!d.awardable) return no(MSG.notAwardable());
      const { found, unknown } = await activePeople(body.usernames);
      if (!found.length) return no(MSG.pickPeople());
      if (body.preview === true) {
        const held = new Set((await sql`SELECT username FROM badge_awards WHERE badge = ${id} AND username = ANY(${found})`).map((r) => r.username));
        return ok({ preview: true, would: found.filter((u) => !held.has(u)), already: found.filter((u) => held.has(u)), unknown });
      }
      const awarded = [], already = [];
      for (const u of found) {
        const ins = await sql`INSERT INTO badge_awards (badge, username, method, by_admin) VALUES (${id}, ${u}, 'awarded', ${session.u})
                               ON CONFLICT (badge, username) DO NOTHING RETURNING id`;
        (ins.length ? awarded : already).push(u);
      }
      return ok({ awarded, already, unknown,
        _log: { summary: fmt("srv:recog:log-award-badge", "{name} awarded to {n} members", { name: d.name, n: awarded.length }) } });
    },
  },

  /* ---------- challenges · tier `user` ---------- what this member can see, and their entries. */
  challenges: {
    tier: "user",
    async run({ session }) {
      const eff = (await rewardSettings()).features.eff;
      if (!eff.challenges) return ok({ challenges: [], off: true });
      /* NOT YET ELIGIBLE: assigned training is incomplete, so nothing is shown at all. */
      if (!(await assignedTrainingDone(session.u))) return ok({ challenges: [], locked: true });
      await settleDue();
      const me = (await sql`SELECT profile FROM people WHERE username = ${session.u}`)[0];
      const area = areaOf((me && me.profile) || {});
      /* Q-1336 (deep credit audit C-F6) — THE MEMBER LIST IS WINDOWED: a challenge that
         started inside the last thirteen months, or one that has not ended yet however long
         ago it started. Older finished challenges drop out of a member's payload; the
         audience filter below still decides who sees what within the window. */
      const rows = (await sql`SELECT * FROM challenges WHERE state <> 'draft' AND (starts_at >= NOW() - INTERVAL '13 months' OR ends_at >= NOW()) ORDER BY starts_at DESC`).filter((c) => inAudience(c, session.u, area));
      const mine = new Map((await sql`SELECT challenge, body, link FROM challenge_entries WHERE username = ${session.u}`).map((e) => [e.challenge, e]));
      const winners = [...new Set(rows.flatMap((c) => (c.result && c.result.winners) || []))];
      const nm = await names(winners);
      return ok({ challenges: rows.map((c) => chOut(c, { names: nm, mine: mine.has(c.id) ? { body: mine.get(c.id).body, link: mine.get(c.id).link } : null })) });
    },
  },

  /* ---------- joinChallenge · tier `user` ---------- Join, or change your entry, while it is active. */
  joinChallenge: {
    tier: "user",
    async run({ body, session }) {
      const eff = (await rewardSettings()).features.eff;
      if (!eff.challenges) return no(MSG.chOff());
      if (!(await assignedTrainingDone(session.u))) return no(MSG.locked());
      const c = (await sql`SELECT * FROM challenges WHERE id = ${String(body.id || "")}`)[0];
      if (!c || c.state === "draft") return no(MSG.noChallenge());
      if (statusOf(c) !== "active") return no(MSG.notOpen());
      const me = (await sql`SELECT profile FROM people WHERE username = ${session.u}`)[0];
      if (!inAudience(c, session.u, areaOf((me && me.profile) || {}))) return no(MSG.notFor());
      const text = plain(body.body, 500);
      const rawLink = String(body.link || "").trim();
      const link = rawLink ? (normalizeWebUrl(rawLink).url || "") : "";
      if (rawLink && !link) return no(MSG.badLink());
      if (c.entry_mode === "entry" && !text && !link) return no(MSG.needEntry());
      await sql`INSERT INTO challenge_entries (challenge, username, body, link) VALUES (${c.id}, ${session.u}, ${text}, ${link})
                ON CONFLICT (challenge, username) DO UPDATE SET body = EXCLUDED.body, link = EXCLUDED.link`;
      return ok({ joined: c.id, _log: { target: c.id, summary: fmt("srv:recog:log-join", "Joined the challenge {title}", { title: c.title }) } });
    },
  },

  /* ---------- adminChallenges · tier `admin` ---------- every challenge, with entries; the
     Awaiting results ones first, since each is an item the responsible administrator owes. */
  adminChallenges: {
    tier: "admin",
    async run() {
      await settleDue();
      const rows = await sql`SELECT * FROM challenges ORDER BY starts_at DESC LIMIT ${ADMIN_CHALLENGE_LIMIT}`;
      const entries = rows.length ? await sql`SELECT * FROM challenge_entries WHERE challenge = ANY(${rows.map((c) => c.id)}) ORDER BY at` : [];
      const by = new Map();
      for (const e of entries) { if (!by.has(e.challenge)) by.set(e.challenge, []); by.get(e.challenge).push(e); }
      const people = [...new Set(entries.map((e) => e.username).concat(rows.flatMap((c) => (c.result && c.result.winners) || [])).concat(rows.map((c) => c.owner).filter(Boolean)))];
      const nm = await names(people);
      const list = rows.map((c) => chOut(c, { names: nm, entries: by.get(c.id) || [], full: true }));
      list.forEach((o) => { o.ownerName = nm.get(o.owner) || o.owner; });
      return ok({ challenges: list, rules: AUTO_RULES, awaiting: list.filter((o) => o.status === "awaiting").length });
    },
  },

  /* ---------- adminSaveChallenge · tier `super` ---------- create or edit; `publish` moves a
     draft to published (Scheduled or Active by the clock). A completed challenge is not edited. */
  adminSaveChallenge: {
    tier: "super",
    async run({ body, session }) {
      const id = String(body.id || "");
      const cur = id ? (await sql`SELECT * FROM challenges WHERE id = ${id}`)[0] : null;
      if (id && !cur) return no(MSG.noChallenge());
      if (cur && cur.state === "completed") return no(MSG.chDone());
      const title = plain(body.title, 120);
      if (!title) return no(MSG.chTitle());
      const s = await chicagoMoment(body.startsAt), e = await chicagoMoment(body.endsAt);
      if (!s || !e || new Date(e) <= new Date(s)) return no(MSG.chDates());
      const image = httpsImage(body.image);
      if (image === null) return no(MSG.chImage());
      const audience = audienceOf(body.audience);
      if ((audience.kind === "areas" && !audience.areas.length) || (audience.kind === "people" && !audience.people.length)) return no(MSG.chAudience());
      const rule = ruleOf(body.autoRule);
      if (rule && ["first", "random", "topQuiz", "threshold", "topCompass"].includes(rule.kind) && rule.n < 1) return no(MSG.chRule());
      const state = body.publish === true ? "published" : (cur ? cur.state : "draft");
      const owner = low(body.owner) || (cur && cur.owner) || session.u;
      const row = { title, description: plain(body.description, 2000), image: image || "", instructions: plain(body.instructions, 2000),
                    criteria: plain(body.criteria, 1000), entry_mode: body.entryMode === "entry" ? "entry" : "join" };
      const newId = cur ? cur.id : `ch${randomId(5)}`;
      await sql`
        INSERT INTO challenges (id, title, description, image, instructions, criteria, starts_at, ends_at, audience, entry_mode, prizes, auto_rule, owner, state, created_by)
        VALUES (${newId}, ${row.title}, ${row.description}, ${row.image}, ${row.instructions}, ${row.criteria}, ${s}, ${e},
                ${JSON.stringify(audience)}::jsonb, ${row.entry_mode}, ${JSON.stringify(prizesOf(body.prizes))}::jsonb,
                ${rule ? JSON.stringify(rule) : null}::jsonb, ${owner}, ${state}, ${session.u})
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, image = EXCLUDED.image,
          instructions = EXCLUDED.instructions, criteria = EXCLUDED.criteria, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at,
          audience = EXCLUDED.audience, entry_mode = EXCLUDED.entry_mode, prizes = EXCLUDED.prizes, auto_rule = EXCLUDED.auto_rule,
          owner = EXCLUDED.owner, state = EXCLUDED.state, updated_at = NOW()`;
      return ok({ id: newId, _log: { target: newId, summary: fmt("srv:recog:log-challenge", "Challenge saved: {title}", { title }) } });
    },
  },

  /* ---------- adminResolveChallenge · tier `super` ----------
     After the end: winners (one or many, ties allowed) from the people who joined, a short
     explanation, prizes paid once — or closed with no winner. */
  adminResolveChallenge: {
    tier: "super",
    async run({ body, session }) {
      const c = (await sql`SELECT * FROM challenges WHERE id = ${String(body.id || "")}`)[0];
      if (!c || c.state === "draft") return no(MSG.noChallenge());
      if (c.state === "completed") return no(MSG.chDone());
      if (statusOf(c) !== "awaiting") return no(MSG.chNotEnded());
      const none = body.none === true;
      const want = none ? [] : [...new Set((Array.isArray(body.winners) ? body.winners : []).map(low))];
      if (!none && !want.length) return no(MSG.chNoWinners());
      const entrants = new Set((await sql`SELECT username FROM challenge_entries WHERE challenge = ${c.id}`).map((r) => r.username));
      if (want.some((u) => !entrants.has(u))) return no(MSG.chNotEntrant());
      /* AM7-2 — a test account never wins, chosen by hand either */
      if (want.length && (await sql`SELECT 1 FROM people WHERE username = ANY(${want}) AND COALESCE(profile->>'test', '') = 'true' LIMIT 1`).length) {
        return no(fmt("srv:recog:ch-test", "Unable to Finalize. A test account cannot win a challenge. Choose someone else."));
      }
      const result = await finalize(c, want, plain(body.note, 300), session.u, none);
      return ok({ result, _log: { target: c.id, summary: none
        ? fmt("srv:recog:log-no-winner", "Challenge closed with no winner: {title}", { title: c.title })
        : fmt("srv:recog:log-winners", "Challenge finalized: {title}, {n} winners", { title: c.title, n: want.length }) } });
    },
  },
};
