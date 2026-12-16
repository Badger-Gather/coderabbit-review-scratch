/* rewards.mjs (actions) — THE SHARED REWARDS' DOORS. 3 October 2026.
 *
 * The rules live in netlify/lib/rewards.mjs; the sources call it from where the act happens
 * (content.mjs postShoutout, goals.mjs saveGoalUpdate, training.mjs completeRequirement and
 * adminMarkTraining, content.mjs complete/saveProgress/acceptNotice). This file is what the
 * browser calls directly:
 *   myRewards            user    the one points total, the one wallet, the history
 *   rewardEvent          user    an event's details opened, or its sign-up link opened
 *   memberBadges         user    a member's badges — the owner sees progress, others only what is earned
 *   rewardsBoard         user    the overall leaderboard, filtered by where points came from
 *   adminRewardSettings  admin   the amounts, caps and switches, read
 *   adminSetRewardSettings super the same, written
 *   adminRewardsFor      admin   one member's totals and history
 *   adminRewardAdjust    super   a correction, with a reason, as its own ledger row
 *   adminRewardsBackfill super   the one-time award for training finished before rewards existed
 *   adminRewardsBackpay  super   the one-time pay-back of what the old event and Compass limits stopped (7 Oct 2026)
 *   rewardFeatures       user    which quiz and reward features are on (the switches, effective)
 *   adminSetRewardFeatures super a preset (Basic, Everything, Off, or back on) or single switches
 *   adminSetQuizShop     super   shop prices (base, floor, ceiling, fixed override), coin earning
 *                                rates, bag and purchase limits, and the Name Ace title's name
 * Twin: the Mock's branches of the same names in repo/assets/js/app.js.
 */

import { sql, asMaintenance } from "../lib/db.mjs";
import { randomId, shownName, kvGet, kvSet } from "../lib/store.mjs";
import { plain } from "../lib/sanitize.mjs";
import { readEventOne } from "../lib/evstore.mjs";
import { memberSeesEvent } from "../lib/evvalid.mjs";
import {
  chiDay, chiWeek, chiTerm, rewardSettings, saveRewardSettings, rewardEvent, eventBackpay,
  history, overallBoard, BOARD_SOURCES, badgesFor, BADGES, award,
  FEATURES, FEATURE_PRESETS, DARK_BY_DEFAULT, REWARD_DEFAULTS, LIMIT_BOUNDS, saveFeatures, saveTitles,
} from "../lib/rewards.mjs";
import { economySettings, saveEconomy, ITEM_BASE } from "../lib/economy.mjs";
import { walletOf, poolSize } from "./peoplequiz.mjs";
import { syncTrainingRewardsOrThrow } from "./training.mjs";
import { customBadgesFor } from "./recognition.mjs";
import { compassBackpay } from "./compass.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { digest } from "../lib/merge.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */
const MSG = {
  noEvent: () => fmt("srv:rewards:no-event", "Unable to Record. That event is not on the calendar."),
  noSignup: () => fmt("srv:rewards:no-signup", "Unable to Record. That event has no sign-up link."),
  noAccount: () => fmt("srv:rewards:no-account", "Unable to Find. No one on the roster matches that email."),
  needAmount: () => fmt("srv:rewards:need-amount", "Unable to Save. Enter points or coins to add or take away."),
  backpaid: () => fmt("srv:rewards:backpaid", "Unable to Pay. Rewards were already paid back."),
};
const ADJ_MAX = 1000;
const FEATURE_MAX = 3;

/** The member's featured badges, from their own stated preference (badgeShow), earned ones only. */
async function featuredOf(username, earned) {
  const r = await sql`SELECT value FROM prefs WHERE username = ${username}`;
  const want = String(((r[0] && r[0].value) || {}).badgeShow || "").split(",").filter(Boolean);
  const have = new Set(earned.filter((b) => b.tier > 0).map((b) => b.id));
  return want.filter((id) => have.has(id)).slice(0, FEATURE_MAX);
}

export const rewardsRoutes = {
  /* ---------- myRewards · tier `user` ---------- A read. */
  myRewards: {
    tier: "user",
    async run({ session }) {
      const me = session.u;
      const week = chiWeek(), day = chiDay();
      /* WHAT WAS PAID THIS WEEK AND TODAY (REWARDS-7OCT round 5), for Ways to Earn: each limit he sets, and what is left of
         it, is read from these counts — from the ledger, nothing new recorded. A shoutout counts by its week; the others
         count paid rows only, so an act a limit stopped (recorded at nothing) never uses the limit up. `today` (WTB-28)
         stays as a fact about the day. Twin: the Mock's myRewards. */
      const [wallet, hist, settings, paid] = await Promise.all([
        walletOf(me), history(me), rewardSettings(),
        sql`SELECT source, COUNT(*)::int AS n FROM rewards WHERE username = ${me} AND (
              (source = 'shoutout' AND ref = ${week})
              OR (source IN ('goal-progress', 'goal-complete') AND points + coins > 0 AND earned_on >= ${week}::date)
              OR (source IN ('event-details', 'event-signup', 'report-sent', 'suggest-sent') AND points + coins > 0 AND earned_on >= ${day}::date))
            GROUP BY source`,
      ]);
      const n = (src) => (paid.find((r) => r.source === src) || { n: 0 }).n;
      const used = { shoutout: n("shoutout"), goalProgress: n("goal-progress"), goalComplete: n("goal-complete"),
                     eventDetails: n("event-details"), eventSignup: n("event-signup"), reportSent: n("report-sent"), suggestSent: n("suggest-sent") };
      const features = settings.features.eff;
      delete settings.features;
      return ok({ wallet, history: hist, settings, features, day, week, term: chiTerm(), used,
                  shoutoutWeek: used.shoutout > 0,
                  today: { details: used.eventDetails > 0, signup: used.eventSignup > 0 } });
    },
  },

  /* ---------- rewardEvent · tier `user` ----------
     Pressed, never shown: the browser calls this when the member presses an event's Details or
     opens its sign-up link. Once per event and act, inside any daily limit he sets (7 Oct 2026). The ledger row is
     the record; it is written as maintenance so the change history does not grow a second list
     of which events members opened. */
  rewardEvent: {
    tier: "user",
    async run({ body, session }) {
      const id = String(body.eventId || "").slice(0, 120);
      const act = body.act === "signup" ? "signup" : "details";
      const ev = id ? await readEventOne(id) : null;
      /* AN EVENT MEMBERS CANNOT SEE EARNS NOTHING (EV-14, 7 Oct 2026) — hidden, or not published yet.
         Before this, any id a caller sent was paid, a hidden event's included. The page sends this on a
         press and ignores a refusal, so a director opening a hidden event sees nothing change.
         Twin: the Mock's rewardEvent. */
      if (!ev || !memberSeesEvent(ev)) return no(MSG.noEvent());
      if (act === "signup" && !ev.signupUrl) return no(MSG.noSignup());
      const r = await asMaintenance(() => rewardEvent(session.u, id, act));
      /* WHY NOTHING WAS PAID (REWARDS-7OCT round 5): "done", this event's act was rewarded already, or "limit", a daily
         limit he set, with the limit. The page says it in a note. */
      const reward = r.row && r.row.points + r.row.coins > 0 ? r.row : null;
      return ok({ reward, rewardWhy: r.why ? { why: `${act}-${r.why}`, n: r.n || 0, ref: id } : null });
    },
  },

  /* ---------- memberBadges · tier `user` ----------
     Your own: every badge with its progress. Anybody else's: only what they have earned, and
     nothing about which goals or trainings counted. A read. */
  memberBadges: {
    tier: "user",
    async run({ body, session }) {
      const who = String(body.username || session.u).trim().toLowerCase();
      const own = who === session.u;
      /* AM7-2 — a test account's badges are its own and an admin's to see, nobody else's */
      const found = await sql`SELECT username, profile FROM people WHERE username = ${who} AND active = TRUE`;
      if (!found.length || (!own && !(session && session.a) && found[0].profile && found[0].profile.test === true)) return no(MSG.noAccount());
      const f = (await rewardSettings()).features;
      /* BADGE DISPLAY OFF hides every badge section; nothing earned is touched. */
      if (!f.eff.badgesShow) return ok({ badges: [], featured: [], own, max: FEATURE_MAX, hidden: true });
      const until = f.eff.badgesEarn ? "" : (f.frozenAt || chiDay());
      const all = await badgesFor(who, { full: own, poolSize: await poolSize(who), until });
      /* Badger Compass's badges show while the game is on, and an earned one always (BC-07) */
      const built = Object.assign(all.filter((b) => f.eff.resourceQuiz || !String(b.id).startsWith("cp-") || b.tier > 0), { counts: all.counts });
      /* CUSTOM BADGES (netlify/actions/recognition.mjs) sit in the same collection; an earned one
         reads the same counts, and badge earning off freezes them at the same day. */
      const custom = await customBadgesFor(who, built.counts, { full: own });
      const list = [...built, ...custom.filter((b) => b.method !== "earned" || f.eff.badgesEarn || (until && b.earnedOn <= until))];
      const featured = await featuredOf(who, list);
      return ok({ badges: own ? list : list.filter((b) => b.tier > 0), featured, own, max: FEATURE_MAX });
    },
  },

  /* ---------- rewardsBoard · tier `user` ---------- The overall leaderboard. A read. */
  rewardsBoard: {
    tier: "user",
    async run({ body }) {
      const filter = Object.prototype.hasOwnProperty.call(BOARD_SOURCES, body.filter) ? body.filter : "all";
      const span = body.span === "term" ? "term" : "all";
      if (!(await rewardSettings()).features.eff.boards) return ok({ filter, span, filters: Object.keys(BOARD_SOURCES), rows: [], off: true });
      return ok({ filter, span, filters: Object.keys(BOARD_SOURCES),
                  rows: await overallBoard(filter, span === "term" ? chiTerm().start : null) });
    },
  },

  rewardFeatures: {
    tier: "user",
    async run() { return ok({ features: (await rewardSettings()).features.eff }); },
  },

  adminRewardSettings: {
    tier: "admin",
    async run() {
      const settings = await rewardSettings();
      const by = settings.features.by;
      let byName = "";
      if (by) { const r = await sql`SELECT name FROM people WHERE username = ${by}`; byName = r.length ? shownName(r[0].name || by) : by; }
      /* `dark` (AM6-3): the switches no preset moves, so Recognition's setup wizard can say what pressing a preset
         will leave alone rather than keep a second copy of the list. `defaults` (AM6-4): his starting amounts, which the
         earning wizard calls Balanced — the published page has no copy of them (the Mock's is stripped). `bounds`
         (REWARDS-7OCT round 5): the limit boxes' bounds that are not 0 to 1000, for the same reason. Twin: the
         Mock's adminRewardSettings. */
      return ok({ settings, badges: BADGES, presets: FEATURE_PRESETS, dark: DARK_BY_DEFAULT, defaults: REWARD_DEFAULTS, bounds: LIMIT_BOUNDS,
                  needs: Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, v.needs])), byName,
                  economy: await economySettings(), items: Object.keys(ITEM_BASE) });
    },
  },

  /* THE PRESETS AND THE SWITCHES. Super only. Off keeps every switch as it was, so "Turn back on"
     restores the configuration; switching sabotage off ends active effects; switching badge
     earning off freezes the collection at today. Who changed it and when is stored with it and
     the change history records the before and after. */
  adminSetRewardFeatures: {
    tier: "super",
    async run({ body, session }) {
      const { before, after, ended } = await saveFeatures(body || {}, session.u);
      const settings = await rewardSettings();
      return ok({ settings, ended,
        _log: { summary: fmt("srv:rewards:log-features", "Quiz and reward features: {preset}", { preset: after.off ? fmt("srv:rewards:preset-off", "Off") : after.preset + (after.customized ? " (customized)" : "") }),
                prev: { preset: before.preset, off: before.off, on: before.on }, next: { preset: after.preset, off: after.off, on: after.on } } });
    },
  },

  adminSetRewardSettings: {
    tier: "super",
    async run({ body }) {
      const before = await rewardSettings();
      /* PLAT-C2 Build 2 — the amounts pane sends the whole form, so its save is a
         whole-document save in effect and takes the document's base like one. The
         setup wizard's partial saves send no base and still write. */
      if (body.base != null && body.base !== digest(before)) {
        return no(fmt("srv:rewards:stale", "Unable to Save. Somebody else changed the reward amounts and limits since you opened them. Reload and make your change again."));
      }
      const settings = await saveRewardSettings(body.settings || {});
      return ok({ settings, _log: { summary: fmt("srv:rewards:log-settings", "Reward amounts and limits"), prev: before, next: settings } });
    },
  },

  /* THE SHOP AND COIN SETTINGS — his Priority 2 and WTB-22 of 3 October 2026, 23:20: "let super
     admins configure pricing, limits, and earning rates", "a manual override that can set a fixed
     price for an item", and the rename of the Name Ace title. Every value is bounded in
     netlify/lib/economy.mjs; a blank fixed price returns an item to automatic pricing. */
  adminSetQuizShop: {
    tier: "super",
    async run({ body }) {
      const before = { economy: await economySettings(), titles: (await rewardSettings()).titles };
      const economy = body.economy && typeof body.economy === "object" ? await saveEconomy(body.economy) : before.economy;
      const titles = body.titles && typeof body.titles === "object" ? await saveTitles(body.titles) : before.titles;
      return ok({ economy, titles, settings: await rewardSettings(),
                  _log: { summary: fmt("srv:rewards:log-shop", "Shop prices, coin rates and titles"), prev: before, next: { economy, titles } } });
    },
  },

  adminRewardsFor: {
    tier: "admin",
    async run({ body }) {
      const who = String(body.username || "").trim().toLowerCase();
      const found = await sql`SELECT username FROM people WHERE username = ${who}`;
      if (!found.length) return no(MSG.noAccount());
      return ok({ username: who, wallet: await walletOf(who), history: await history(who, 200) });
    },
  },

  /* A CORRECTION IS ITS OWN ROW, never an edit of an old one, so the history shows what was
     earned, what was corrected, and by whom. */
  adminRewardAdjust: {
    tier: "super",
    async run({ body, session }) {
      const who = String(body.username || "").trim().toLowerCase();
      const found = await sql`SELECT username FROM people WHERE username = ${who}`;
      if (!found.length) return no(MSG.noAccount());
      const clamp = (v) => Math.max(-ADJ_MAX, Math.min(ADJ_MAX, Math.trunc(Number(v) || 0)));
      const points = clamp(body.points), coins = clamp(body.coins);
      if (!points && !coins) return no(MSG.needAmount());
      /* CF-36 — a correction may carry a short reason the member reads in their own history.
         Optional, never required. */
      await award({ username: who, source: "adjust", ref: "", dkey: `adjust:${who}:${randomId(8)}`,
                    points, coins, reason: plain(body.reason, 160), byAdmin: session.u });
      return ok({ username: who, wallet: await walletOf(who), history: await history(who, 200),
                  _log: { target: who, summary: fmt("srv:rewards:log-adjust", "{who}: {points} points, {coins} coins", { who, points, coins }) } });
    },
  },

  /* THE ONE-TIME TRAINING AWARD. Safe to press twice: every reward is keyed by member,
     requirement and year, so a second run pays nothing it already paid. Each is dated the day
     the training was actually finished. `apply: false` counts what is waiting and writes
     nothing, so the card can say it before the press — the count mode its neighbour the
     backpay has (audit F14). Unlike the backpay, a call with no apply still pays: this button
     has paid on a plain press since it was built, and its other callers keep that contract;
     only an explicit false counts. Twin: the Mock's adminRewardsBackfill. */
  adminRewardsBackfill: {
    tier: "super",
    async run({ body }) {
      const apply = !body || body.apply !== false;
      const people = await sql`SELECT username FROM people WHERE active = TRUE`;
      let n = 0, points = 0, duePeople = 0;
      for (const p of people) {
        const rows = await syncTrainingRewardsOrThrow(p.username, apply ? {} : { dryRun: true });
        if (rows.length) duePeople++;
        n += rows.length; points += rows.reduce((t, r) => t + r.points, 0);
      }
      if (!apply) return ok({ applied: false, waiting: n, points, people: duePeople });
      return ok({ awarded: n, points, people: people.length,
                  _log: { summary: fmt("srv:rewards:log-backfill", "Training rewards for earlier completions: {n}", { n }) } });
    },
  },

  /* PAY BACK WHAT THE OLD LIMITS STOPPED — his answer of 7 Oct 2026, "Pay them once (Recommended)", to an option that
     read: a one-time button in Recognition that he presses, each payment dated the day it was earned. Two limits went
     that day: event rewards paid one event a day, and Badger Compass twenty questions a day. `apply: false` counts what is waiting and writes
     nothing, so the card can say it before the press; `apply: true` pays, each payment under the key a paid act takes,
     so nothing is paid twice. Twin: the Mock's adminRewardsBackpay. */
  adminRewardsBackpay: {
    tier: "super",
    async run({ body, session }) {
      const apply = body.apply === true;
      /* ONE PRESS, EVER (REWARDS-7OCT round 5). Badger Compass still records an answer its own daily allowance stops
         (`why = 'cap'`, its dayCap, 0 to 200), so a second press would pay those too, and an allowance a super admin set
         after the first would mean nothing. The press that pays is recorded under `rewards_backpay` — not a site store,
         so rolling the site back does not offer the button again (ops/p11_siteroll.mjs); after it the count says when
         and what it paid, and a press is refused. */
      const done = await kvGet("rewards_backpay", null);
      if (done) return apply ? no(MSG.backpaid()) : ok({ applied: false, events: 0, compass: 0, people: 0, points: 0, coins: 0, done });
      const ev = await eventBackpay({ apply });
      const cp = await compassBackpay({ apply });
      const res = { applied: apply, events: ev.acts, compass: cp.answers, people: new Set([...ev.people, ...cp.people]).size,
                    points: ev.points + cp.points, coins: ev.coins + cp.coins };
      if (apply && res.events + res.compass > 0) {
        res.done = { day: chiDay(), by: session.u, events: res.events, compass: res.compass, people: res.people, points: res.points, coins: res.coins };
        await kvSet("rewards_backpay", res.done);
      }
      return ok({ ...res, ...(apply ? { _log: { summary: fmt("srv:rewards:log-backpay", "Rewards paid back: {n} to {people} members",
                                                             { n: res.events + res.compass, people: res.people }), next: res } } : {}) });
    },
  },
};
