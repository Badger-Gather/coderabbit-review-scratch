/* foodorders.mjs — PIZZA & COOKIE ORDERS (EXEC-FOOD-ORDERS, 14 November 2026).
 *
 * WHAT THIS IS. A tool on the Executive directorate page for the pizza and cookies Badger
 * Supports orders for events (Insomnia Cookies is the cookie vendor in the onboarding
 * answers). The Executive team opens an ORDER ROUND for an event; while it is open, any
 * member places their order — pizza toppings liked and disliked, cookie flavours with
 * quantities, and a dietary or allergy note — and the tool turns the round's orders into
 * the whole-pizza and per-flavour counts Exec actually orders from.
 *
 * WHERE THE FACTS LIVE. The kv store, in four documents, because a round is a handful of
 * rows a handful of people touch and the store already carries documents of exactly this
 * size (the lists in netlify/actions/choices.mjs): `food_config` (the topping list, the
 * flavour list, the two serving numbers), `food_rounds` (the rounds), `food_orders`
 * (round id → username → the order), `food_prefs` (username → the member's saved
 * preferences). No migration: nothing here is a fact another part of the site joins
 * against, and a new table number is a thing two branches can collide on.
 *
 * PREFERENCES LIVE IN MY ACCOUNT (his direction, 14 November 2026). The member edits
 * them there — toppings liked, toppings disliked, cookie flavours liked, a dietary or
 * allergy note — and `food_prefs` is that record, the one source the tool reads: the
 * pop-up shows it read-only, and the tally joins each order with the member's CURRENT
 * preferences, so an edit in My Account changes what the next tally buys. An order is
 * only the member joining the round, plus their cookie quantities. The onboarding form
 * already asked these five answers, so Exec can also bring them in whole: the import
 * below reads the EXEC roster export's Food Preferences column — the numbered cell the
 * form's answers arrive as — matches people by Wisc email, and writes the same record,
 * previewed row by row first. Stated preferences are stored; nothing is observed
 * (iron rule 5).
 *
 * WHO MAY DO WHAT. Rounds, the lists, the serving numbers and the tally are the
 * Executive team's: foodManageAllowed() below — a director or super permission tier,
 * the Director level, or the Executive directorate itself (the assigned area, else a
 * Directorate cell naming Executive exactly — areaResolve(), the resolution
 * netlify/actions/emailcheck.mjs uses). Ordering is any signed-in member while the
 * round is open. Every route is tier `user` and the management rule is applied inside
 * the handlers, because the router's tiers cannot say "this directorate".
 *
 * THE TALLY. foodTallyMath() below, and its twin foodTallyMathM in
 * repo/assets/js/app.js, are the one arithmetic: each person is owed `slicesPerPerson`
 * slices; pizzas are dealt one at a time, each the single topping the most still-owed
 * people like and do not dislike (a plain pizza — Cheese while Cheese is on the list —
 * feeds the people who listed no topping they like), until nobody is owed a slice, so
 * the slice total always rounds UP to whole pizzas. Cookie quantities are summed per
 * flavour. Dietary notes are listed by name beside the counts, never folded into them:
 * the note is what stops a conflicting pizza being handed to that person, and it does
 * not change how many pizzas the room needs. The tally is stated whole-group and per
 * directorate, so staff can buy for one team or for everybody. On top of the stated
 * tallies sits the LIST BUILDER: the manager names a criteria — directorate, or
 * member — and the groups under it, one or several together, and the same
 * arithmetic runs over just those people, which is the list that goes to the
 * vendor.
 *
 * Twin: the Mock's foodState / foodTally / foodSaveOrder / foodSavePrefs /
 * foodCreateRound / foodUpdateRound / foodDuplicateRound / foodSaveLists /
 * foodSaveSettings / foodImportPreview / foodImportApply in
 * repo/assets/js/app.js. ops/suite_foodorders.mjs drives both halves.
 */

import { asMaintenance } from "../lib/db.mjs";
import { sql } from "../lib/db.mjs";
import { plain } from "../lib/sanitize.mjs";
import { AREA_IDS, areaFromWord, areaOf, areaTitle, kvGet, kvSet, nameKey, shownName } from "../lib/store.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";
import { levelOf } from "./training.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
const fmt = fmtSrv;

/* THE SEEDED LISTS. The flavours are the ones the onboarding answers name (Insomnia
   Cookies' menu as members wrote it); the toppings are the ones the answers name most.
   Exec edits both lists in the tool; these are only the first day's. Twins:
   FOOD_TOPPINGS_SEED and FOOD_FLAVOURS_SEED in repo/assets/js/app.js. */
export const FOOD_TOPPINGS = ["Pepperoni", "Sausage", "Cheese", "Veggie", "Mushroom", "Onion",
  "Green Pepper", "Bacon", "Ham", "Pineapple", "Spinach", "BBQ Chicken"];
export const FOOD_FLAVOURS = ["Double Chocolate Chunk", "Double Chocolate Mint", "Triple Chocolate Deluxe",
  "Peanut Butter Cup", "Chocolate Chunk", "Snickerdoodle", "Oatmeal Raisin", "S'mores"];
/* THE SERVING ASSUMPTION'S FIRST VALUES, and the bounds a save accepts. The numbers
   themselves are Exec's settings, shown in the tool beside the tally. */
export const FOOD_SLICES_PER_PERSON = 3;
export const FOOD_SLICES_PER_PIZZA = 8;
export const FOOD_SPP_MIN = 1, FOOD_SPP_MAX = 12;
export const FOOD_SPZ_MIN = 1, FOOD_SPZ_MAX = 24;
/* HOW MUCH OF EACH THING. A cookie quantity is per flavour per person; a dietary note is
   a sentence or two, not an essay; a list is a menu, not a catalogue. */
export const FOOD_COOKIE_MAX = 24;
export const FOOD_DIET_MAX = 300;
export const FOOD_NAME_MAX = 80;
export const FOOD_ITEM_MAX = 40;
export const FOOD_LIST_MAX = 60;
/* A roster import is one workbook, not a directory: the rows one submission may carry. */
export const FOOD_IMPORT_MAX = 300;

const CFG_KEY = "food_config";
const ROUNDS_KEY = "food_rounds";
const ORDERS_KEY = "food_orders";
const PREFS_KEY = "food_prefs";

const MSG = {
  manage: () => fmt("srv:food:manage-only", "Rounds and totals are managed by the Executive team."),
  noRound: () => fmt("srv:food:no-round", "Unable to Save. That round no longer exists."),
  closed: () => fmt("srv:food:round-closed", "Unable to Save. That round is closed."),
  name: () => fmt("srv:food:round-name", "Unable to Save. Give the round a name."),
  status: () => fmt("srv:food:round-status", "Unable to Save. Choose Open or Closed."),
  lists: () => fmt("srv:food:lists-empty", "Unable to Save. Keep at least one topping and one cookie flavour on the list."),
  settings: () => fmt("srv:food:settings-range", "Unable to Save. Slices per person is 1 to 12, and slices per pizza is 1 to 24."),
  planChanged: () => fmt("srv:food:imp-changed", "Unable to Import. The lists changed since you previewed — preview again."),
};

/* WF265-9 — THE PREVIEW'S FINGERPRINT. Preview and Apply evaluate the same rows against
   the lists as they stand; if the topping/flavour lists moved between the two, Apply must
   not write a plan nobody previewed. A small stable hash of the evaluated plan plus the
   lists it was evaluated against is enough: it is compared, never stored. */
function importPlanHash(evaluated, cfg) {
  const text = JSON.stringify([cfg.toppings, cfg.flavours, evaluated]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (((h << 5) + h) + text.charCodeAt(i)) >>> 0;
  return "fp" + h.toString(36);
}

/* ---------- the caller's own record, and the management rule ---------- */

/* A person's directorate for this tool: the assigned area, else the Directorate cell
   when it names one of the six exactly. The same resolver as emailcheck.mjs's, so the
   two tools can never disagree about who is on a team. */
function areaResolve(prof) {
  return areaOf(prof) || areaFromWord((prof || {}).directorate);
}

/* THE MANAGEMENT RULE, stated once. `person` is the caller's own people row
   ({ tier, profile }). */
export function foodManageAllowed(person) {
  if (!person) return false;
  const tier = String(person.tier || "member");
  if (tier === "director" || tier === "super") return true;
  const prof = person.profile || {};
  if (levelOf(prof) === "Director") return true;
  return areaResolve(prof) === "executive";
}

async function caller(session) {
  const rows = await sql`SELECT username, name, tier, profile FROM people WHERE username = ${session.u}`;
  return rows[0] || null;
}

/* ---------- the stored documents, read whole and written whole ---------- */

export function foodDefaultConfig() {
  return {
    toppings: FOOD_TOPPINGS.slice(),
    flavours: FOOD_FLAVOURS.slice(),
    slicesPerPerson: FOOD_SLICES_PER_PERSON,
    slicesPerPizza: FOOD_SLICES_PER_PIZZA,
  };
}

async function readConfig() {
  const c = await kvGet(CFG_KEY, null);
  if (!c || typeof c !== "object") return foodDefaultConfig();
  const d = foodDefaultConfig();
  return {
    toppings: Array.isArray(c.toppings) && c.toppings.length ? c.toppings : d.toppings,
    flavours: Array.isArray(c.flavours) && c.flavours.length ? c.flavours : d.flavours,
    slicesPerPerson: Number(c.slicesPerPerson) || d.slicesPerPerson,
    slicesPerPizza: Number(c.slicesPerPizza) || d.slicesPerPizza,
  };
}

async function readRounds() {
  const r = await kvGet(ROUNDS_KEY, null);
  return Array.isArray(r) ? r : [];
}

async function readOrders() {
  const o = await kvGet(ORDERS_KEY, null);
  return o && typeof o === "object" && !Array.isArray(o) ? o : {};
}

async function readPrefs() {
  const p = await kvGet(PREFS_KEY, null);
  return p && typeof p === "object" && !Array.isArray(p) ? p : {};
}

/* ---------- what a body may carry ---------- */

/* A list of names: bounded, character-checked, duplicates folded case-insensitively
   keeping the first spelling. */
export function cleanNameList(v) {
  const out = [], seen = new Set();
  if (!Array.isArray(v)) return out;
  for (const raw of v) {
    const name = plain(raw, FOOD_ITEM_MAX);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= FOOD_LIST_MAX) break;
  }
  return out;
}

/* Picks against the list as it stands: a name not on the list is not an order, and the
   answer carries the list's own spelling. */
function cleanPicks(v, known) {
  const byKey = new Map(known.map((k) => [k.toLowerCase(), k]));
  return cleanNameList(v).map((n) => byKey.get(n.toLowerCase())).filter(Boolean);
}

/* Cookie quantities: whole numbers, FOOD_COOKIE_MAX at most, nothing at zero. */
function cleanCookies(v, known) {
  const out = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  const byKey = new Map(known.map((k) => [k.toLowerCase(), k]));
  for (const [rawName, rawQty] of Object.entries(v)) {
    const name = byKey.get(String(rawName).toLowerCase());
    if (!name) continue;
    const n = Math.trunc(Number(rawQty));
    if (Number.isFinite(n) && n > 0) out[name] = Math.min(n, FOOD_COOKIE_MAX);
  }
  return out;
}

/* ONE ORDER, cleaned the same way by the save and by the tally's read: a topping both
   liked and disliked is disliked — the dislike is the one that keeps a slice off
   somebody's plate. */
export function cleanOrder(body, cfg) {
  const b = body || {};
  const dislikes = cleanPicks(b.dislikes, cfg.toppings);
  const disliked = new Set(dislikes.map((t) => t.toLowerCase()));
  const likes = cleanPicks(b.likes, cfg.toppings).filter((t) => !disliked.has(t.toLowerCase()));
  return {
    likes,
    dislikes,
    cookies: cleanCookies(b.cookies, cfg.flavours),
    diet: plain(b.diet, FOOD_DIET_MAX),
  };
}

/* THE PREFERENCE RECORD, cleaned the same way by My Account's save and by the
   roster import: picks against the lists as they stand, a topping both liked and
   disliked disliked, and the cookie flavours the member likes — quantities are a
   round's fact, not a preference's. */
export function cleanPrefs(body, cfg) {
  const b = body || {};
  const dislikes = cleanPicks(b.dislikes, cfg.toppings);
  const disliked = new Set(dislikes.map((t) => t.toLowerCase()));
  return {
    likes: cleanPicks(b.likes, cfg.toppings).filter((t) => !disliked.has(t.toLowerCase())),
    dislikes,
    flavours: cleanPicks(b.flavours, cfg.flavours),
    diet: plain(b.diet, FOOD_DIET_MAX),
  };
}

/* A stored preference record read back. The first build stored an order's whole
   shape as the preferences, cookie quantities included; the flavours a member
   held quantities of are the flavours they like, so a record written either way
   reads in this shape. */
export function prefsShape(o) {
  const r = o && typeof o === "object" ? o : {};
  const flavours = Array.isArray(r.flavours)
    ? r.flavours.slice()
    : Object.entries(r.cookies && typeof r.cookies === "object" ? r.cookies : {})
        .filter(([, n]) => Number(n) > 0)
        .map(([k]) => k);
  return {
    likes: Array.isArray(r.likes) ? r.likes : [],
    dislikes: Array.isArray(r.dislikes) ? r.dislikes : [],
    flavours,
    diet: String(r.diet || ""),
  };
}const orderShape = (o) => ({
  cookies: o && o.cookies && typeof o.cookies === "object" ? o.cookies : {},
});

const roundShape = (r, orders) => ({
  id: String(r.id), name: String(r.name || ""), date: String(r.date || ""),
  status: r.status === "closed" ? "closed" : "open",
  orders: orders ? Object.keys(orders[String(r.id)] || {}).length : 0,
});

/* ---------- the tally ---------- */

/* THE ONE ARITHMETIC, described in the header. `orders` is [{ name, likes, dislikes,
   cookies, diet }] with the picks already cleaned; `cfg` carries the lists and the two
   serving numbers. Returns the counts Exec orders from, the dietary notes by name, and
   the per-person list the tally is checked against. */
export function foodTallyMath(orders, cfg) {
  const spp = Math.max(1, Math.trunc(Number(cfg.slicesPerPerson)) || FOOD_SLICES_PER_PERSON);
  const spz = Math.max(1, Math.trunc(Number(cfg.slicesPerPizza)) || FOOD_SLICES_PER_PIZZA);
  const plainLabel = cfg.toppings.some((t) => t.toLowerCase() === "cheese") ? "Cheese" : "Plain";
  const people = (orders || []).map((o) => {
    const disliked = new Set((o.dislikes || []).map((t) => String(t).toLowerCase()));
    return {
      name: String(o.name || ""),
      likes: (o.likes || []).filter((t) => !disliked.has(String(t).toLowerCase())),
      dislikes: o.dislikes || [],
      cookies: o.cookies || {},
      diet: String(o.diet || ""),
      owed: spp,
    };
  });
  const owedTotal = () => people.reduce((n, p) => n + p.owed, 0);
  const dealt = [];
  while (owedTotal() > 0) {
    /* The next pizza: the topping the most still-owed people like, the list's own
       order breaking ties; a plain pizza is considered last and wins only with
       strictly more eaters, so a liked topping is never passed over for plain. */
    let best = null;
    for (const t of cfg.toppings) {
      const eaters = people.filter((p) => p.owed > 0 && p.likes.some((l) => l.toLowerCase() === t.toLowerCase()));
      if (eaters.length && (!best || eaters.length > best.eaters.length)) best = { label: t, eaters };
    }
    const plainEaters = people.filter((p) => p.owed > 0 && !p.likes.length);
    if (plainEaters.length && (!best || plainEaters.length > best.eaters.length)) best = { label: plainLabel, eaters: plainEaters };
    if (!best) best = { label: plainLabel, eaters: people.filter((p) => p.owed > 0) };
    let slices = spz;
    for (const p of best.eaters) {
      if (!slices) break;
      const give = Math.min(p.owed, slices);
      p.owed -= give;
      slices -= give;
    }
    dealt.push(best.label);
  }
  const pizzaCounts = new Map();
  for (const label of dealt) pizzaCounts.set(label, (pizzaCounts.get(label) || 0) + 1);
  const listOrder = (label) => {
    const i = cfg.toppings.findIndex((t) => t.toLowerCase() === label.toLowerCase());
    return i === -1 ? cfg.toppings.length : i;
  };
  const pizzas = [...pizzaCounts.entries()]
    .map(([topping, count]) => ({ topping, count }))
    .sort((a, b) => b.count - a.count || listOrder(a.topping) - listOrder(b.topping));
  const cookieTotals = new Map();
  for (const p of people) {
    for (const [flavour, n] of Object.entries(p.cookies)) {
      const qty = Math.trunc(Number(n)) || 0;
      if (qty > 0) cookieTotals.set(flavour, (cookieTotals.get(flavour) || 0) + qty);
    }
  }
  const cookies = cfg.flavours
    .filter((f) => cookieTotals.has(f))
    .map((f) => ({ flavour: f, n: cookieTotals.get(f) }));
  for (const [flavour, n] of cookieTotals) if (!cfg.flavours.includes(flavour)) cookies.push({ flavour, n });
  const byName = (a, b) => nameKey(a.name).localeCompare(nameKey(b.name));
  return {
    headcount: people.length,
    pizzas,
    pizzaTotal: dealt.length,
    slicesPerPerson: spp,
    slicesPerPizza: spz,
    cookies,
    cookieTotal: cookies.reduce((n, c) => n + c.n, 0),
    dietary: people.filter((p) => p.diet).map((p) => ({ name: p.name, diet: p.diet })).sort(byName),
    people: people
      .map((p) => ({ name: p.name, likes: p.likes, dislikes: p.dislikes, cookies: p.cookies, diet: p.diet }))
      .sort(byName),
  };
}

/* ---------- routes ---------- */

const newRoundId = () => "r" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const cleanDate = (v) => {
  const d = String(v == null ? "" : v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : "";
};

export const foodOrderRoutes = {
  /* ---------- foodState · tier `user` ----------
     Everything the tool's dialog opens with: the lists and serving numbers, every
     round with its order count, the caller's own orders and saved preferences, and
     whether the caller manages the tool. One read, so the dialog never paints two
     answers about the same round. */
  foodState: {
    tier: "user",
    async run({ session }) {
      const me = await caller(session);
      const [cfg, rounds, orders, prefs] = [await readConfig(), await readRounds(), await readOrders(), await readPrefs()];
      const mine = {};
      for (const r of rounds) {
        const o = (orders[String(r.id)] || {})[session.u];
        if (o) mine[String(r.id)] = orderShape(o);
      }
      return ok({
        canManage: foodManageAllowed(me),
        config: cfg,
        rounds: rounds.map((r) => roundShape(r, orders)),
        myOrders: mine,
        myPrefs: prefs[session.u] ? prefsShape(prefs[session.u]) : null,
      });
    },
  },

  /* ---------- foodTally · tier `user`, managers only ----------
     One round's orders turned into the order Exec places. An order stores only
     that the member is in and their cookie quantities; the likes, dislikes and
     dietary note are the member's preferences, joined here from the preference
     record — so the tally always buys for the preferences as they stand in My
     Account today. The same arithmetic then runs once for the whole group and
     once per directorate: `teams` carries each directorate's own tally, its
     dietary notes grouped under it, so staff can buy per team. The response
     also names the round's members, and a criteria with keys — directorates,
     or members — runs the arithmetic once more over just the chosen people:
     `selection`, the list builder's answer. */
  foodTally: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const [cfg, rounds, orders, prefs] = [await readConfig(), await readRounds(), await readOrders(), await readPrefs()];
      const round = rounds.find((r) => String(r.id) === String((body || {}).roundId || ""));
      if (!round) return no(MSG.noRound());
      const byUser = orders[String(round.id)] || {};
      const people = {};
      if (Object.keys(byUser).length) {
        const rows = await sql`SELECT username, name, profile FROM people WHERE username = ANY(${Object.keys(byUser)})`;
        for (const r of rows) people[r.username] = r;
      }
      const list = Object.entries(byUser).map(([username, o]) => {
        const row = people[username] || {};
        const pref = prefs[username]
          ? prefsShape(prefs[username])
          : { likes: [], dislikes: [], flavours: [], diet: "" };
        return {
          username,
          name: shownName(row.name || username.split("@")[0]),
          team: areaResolve(row.profile || {}),
          ...cleanOrder(
            { likes: pref.likes, dislikes: pref.dislikes, cookies: (o || {}).cookies, diet: pref.diet },
            cfg),
        };
      });
      const teams = [];
      for (const id of AREA_IDS) {
        const sub = list.filter((p) => p.team === id);
        if (sub.length) teams.push({ team: id, label: areaTitle(id), tally: foodTallyMath(sub, cfg) });
      }
      const rest = list.filter((p) => !AREA_IDS.includes(p.team));
      if (rest.length) teams.push({ team: "", label: "No Directorate", tally: foodTallyMath(rest, cfg) });
      const members = list
        .map((p) => ({ username: p.username, name: p.name, team: p.team || "" }))
        .sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)));
      /* THE LIST BUILDER'S ANSWER. A criteria and the groups chosen under it —
         directorates by their id ("" is No Directorate), or members by
         username — narrow the same joined list, and the same arithmetic runs
         over just those people: the list a manager takes to order for one part
         of the round. An unknown criteria is no selection at all; a key naming
         nobody in the round selects nobody. */
      let selection = null;
      const criteria = String((body || {}).criteria || "");
      if (criteria === "team" || criteria === "member") {
        const keys = (Array.isArray((body || {}).keys) ? body.keys : []).map((k) => String(k));
        const wanted = new Set(keys);
        const sub = list.filter((p) => criteria === "team" ? wanted.has(p.team || "") : wanted.has(p.username));
        selection = { criteria, keys, tally: foodTallyMath(sub, cfg) };
      }
      return ok({ round: roundShape(round, orders), tally: foodTallyMath(list, cfg), teams, members, ...(selection ? { selection } : {}) });
    },
  },

  /* ---------- foodSaveOrder · tier `user` ----------
     The caller's whole per-round input: they are in the round, and these are
     their cookie quantities. Preferences are not written here — they are edited
     in My Account (foodSavePrefs) and read by the tally. A closed round refuses,
     in the tool's own words. Kept out of the change history: an order is a
     member's own statement, not a change to the site. */
  foodSaveOrder: {
    tier: "user",
    async run({ body, session }) {
      const [cfg, rounds] = [await readConfig(), await readRounds()];
      const round = rounds.find((r) => String(r.id) === String((body || {}).roundId || ""));
      if (!round) return no(MSG.noRound());
      if (round.status === "closed") return no(MSG.closed());
      const cookies = cleanCookies((body || {}).cookies, cfg.flavours);
      await asMaintenance(async () => {
        const orders = await readOrders();
        const byUser = { ...(orders[String(round.id)] || {}) };
        byUser[session.u] = { cookies, at: new Date().toISOString() };
        orders[String(round.id)] = byUser;
        await kvSet(ORDERS_KEY, orders);
      });
      return ok({ order: { cookies } });
    },
  },

  /* ---------- foodSavePrefs · tier `user` ----------
     The caller's food preferences, saved from My Account — the one place they
     are edited. The tool's pop-up shows them read-only and sends members here. */
  foodSavePrefs: {
    tier: "user",
    async run({ body, session }) {
      const cfg = await readConfig();
      const prefs0 = cleanPrefs(body, cfg);
      await asMaintenance(async () => {
        const prefs = await readPrefs();
        prefs[session.u] = { ...prefs0, at: new Date().toISOString() };
        await kvSet(PREFS_KEY, prefs);
      });
      return ok({ prefs: prefs0 });
    },
  },

  /* ---------- foodCreateRound · tier `user`, managers only ----------
     A round starts open: creating it is the act of taking orders for the event. */
  foodCreateRound: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const name = plain((body || {}).name, FOOD_NAME_MAX);
      if (!name) return no(MSG.name());
      const round = {
        id: newRoundId(), name, date: cleanDate((body || {}).date),
        status: "open", by: session.u, at: new Date().toISOString(),
      };
      const rounds = await readRounds();
      rounds.unshift(round);
      await kvSet(ROUNDS_KEY, rounds);
      return ok({
        round: roundShape(round, {}),
        _log: { target: round.id, prev: null, next: { name: round.name, date: round.date, status: round.status } },
      });
    },
  },

  /* ---------- foodUpdateRound · tier `user`, managers only ----------
     Name, date and status are the whole of a round a manager edits; closing is this
     action with status "closed", and a closed round takes no orders. */
  foodUpdateRound: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const b = body || {};
      const rounds = await readRounds();
      const round = rounds.find((r) => String(r.id) === String(b.id || ""));
      if (!round) return no(MSG.noRound());
      const prev = { name: round.name, date: round.date, status: round.status };
      if (b.name !== undefined) {
        const name = plain(b.name, FOOD_NAME_MAX);
        if (!name) return no(MSG.name());
        round.name = name;
      }
      if (b.date !== undefined) round.date = cleanDate(b.date);
      if (b.status !== undefined) {
        if (b.status !== "open" && b.status !== "closed") return no(MSG.status());
        round.status = b.status;
      }
      await kvSet(ROUNDS_KEY, rounds);
      const next = { name: round.name, date: round.date, status: round.status };
      return ok({ round: roundShape(round, await readOrders()), _log: { target: String(round.id), prev, next } });
    },
  },

  /* ---------- foodDuplicateRound · tier `user`, managers only ----------
     A past round as the next round's starting point: the name carries over, the
     date is left for the manager to set, the orders do not carry — a new round is a
     new set of orders, prefilled from each member's saved preferences as usual. */
  foodDuplicateRound: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const rounds = await readRounds();
      const src = rounds.find((r) => String(r.id) === String((body || {}).id || ""));
      if (!src) return no(MSG.noRound());
      const round = {
        id: newRoundId(), name: src.name, date: "",
        status: "open", by: session.u, at: new Date().toISOString(),
      };
      rounds.unshift(round);
      await kvSet(ROUNDS_KEY, rounds);
      return ok({
        round: roundShape(round, {}),
        _log: { target: round.id, prev: null, next: { name: round.name, date: round.date, status: round.status, copiedFrom: String(src.id) } },
      });
    },
  },

  /* ---------- foodSaveLists · tier `user`, managers only ----------
     The topping list and the cookie flavour list. An order already placed keeps the
     words it was placed with in its own round's tally read — no: the tally cleans
     picks against the list as it stands, so a topping taken off the list leaves the
     orders that named it, which is the honest behaviour for a menu that changed
     mid-round and is stated here rather than discovered. */
  foodSaveLists: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const b = body || {};
      const cfg = await readConfig();
      const prev = { toppings: cfg.toppings, flavours: cfg.flavours };
      if (b.toppings !== undefined) cfg.toppings = cleanNameList(b.toppings);
      if (b.flavours !== undefined) cfg.flavours = cleanNameList(b.flavours);
      if (!cfg.toppings.length || !cfg.flavours.length) return no(MSG.lists());
      await kvSet(CFG_KEY, cfg);
      return ok({ config: cfg, _log: { target: "food-lists", prev, next: { toppings: cfg.toppings, flavours: cfg.flavours } } });
    },
  },

  /* ---------- foodSaveSettings · tier `user`, managers only ----------
     The serving assumption the tally states: slices per person, slices per pizza.
     Both are whole numbers inside the bounds the tool accepts, refused outside
     them rather than clamped — a number Exec typed wrong should come back, not
     silently become a different number. */
  foodSaveSettings: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const b = body || {};
      const spp = Math.trunc(Number(b.slicesPerPerson));
      const spz = Math.trunc(Number(b.slicesPerPizza));
      if (!(spp >= FOOD_SPP_MIN && spp <= FOOD_SPP_MAX) || !(spz >= FOOD_SPZ_MIN && spz <= FOOD_SPZ_MAX)) {
        return no(MSG.settings());
      }
      const cfg = await readConfig();
      const prev = { slicesPerPerson: cfg.slicesPerPerson, slicesPerPizza: cfg.slicesPerPizza };
      cfg.slicesPerPerson = spp;
      cfg.slicesPerPizza = spz;
      await kvSet(CFG_KEY, cfg);
      return ok({ config: cfg, _log: { target: "food-settings", prev, next: { slicesPerPerson: spp, slicesPerPizza: spz } } });
    },
  },
  /* ---------- foodImportPreview · tier `user`, managers only ----------
     The EXEC roster export, row by row, with nothing written: each row matched
     to a person by Wisc email and its Food Preferences cell parsed (see
     evalImportRows below). The manager sees exactly what an import would write,
     and every row it would skip, before confirming. */
  foodImportPreview: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const cfg = await readConfig();
      const rows = await sql`SELECT username, name FROM people`;
      const byEmail = new Map(rows.map((r) => [String(r.username).toLowerCase(), r]));
      const evaluated = evalImportRows((body || {}).rows, cfg, byEmail);
      return ok({ rows: evaluated, planHash: importPlanHash(evaluated, cfg) });
    },
  },

  /* ---------- foodImportApply · tier `user`, managers only ----------
     The import itself: the same evaluation as the preview, run again over the
     submitted rows so the two can never disagree, writing the ready rows'
     preferences over the matched members' records. The skipped rows are
     returned with their reasons; nothing is silently dropped. Logged as one
     bulk write with the count only — the preferences themselves are each
     member's own record, as a My Account save is. */
  foodImportApply: {
    tier: "user",
    async run({ body, session }) {
      const me = await caller(session);
      if (!foodManageAllowed(me)) return no(MSG.manage());
      const cfg = await readConfig();
      const rows = await sql`SELECT username, name FROM people`;
      const byEmail = new Map(rows.map((r) => [String(r.username).toLowerCase(), r]));
      const evaluated = evalImportRows((body || {}).rows, cfg, byEmail);
      /* WF265-9 — Apply is tied to its Preview: a plan hash that does not match the
         plan as it now evaluates is refused before anything is written. A caller that
         sends no hash (none does today) is evaluated as before. */
      if ((body || {}).planHash && String(body.planHash) !== importPlanHash(evaluated, cfg)) {
        return no(MSG.planChanged());
      }
      const ready = evaluated.filter((r) => r.status === "ready");
      const at = new Date().toISOString();
      await asMaintenance(async () => {
        const prefs = await readPrefs();
        for (const r of ready) prefs[r.username] = { ...r.prefs, at };
        await kvSet(PREFS_KEY, prefs);
      });
      return ok({
        applied: ready.length,
        skipped: evaluated
          .filter((r) => r.status !== "ready")
          .map((r) => ({ email: r.email, status: r.status })),
        _log: { target: "food-import", prev: null, next: { applied: ready.length } },
      });
    },
  },
};

/* ---------- the roster import: the numbered cell, parsed ---------- */

/* A "none" answer, in any part: the member said there is nothing to record. */
const IMPORT_NONE = new Set(["", "none", "n/a", "na", "no", "-", "nothing"]);
const importNone = (v) => IMPORT_NONE.has(String(v || "").trim().toLowerCase().replace(/\.$/, ""));

/* One numbered part's value as items: comma-separated, "none" answers and blanks
   dropped. */
function importItems(part) {
  return String(part || "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => !importNone(x));
}

/* THE NUMBERED CELL, parsed. The onboarding answers reach the EXEC roster as one
   cell of five numbered parts — 1. dietary/allergies, 2. restrictions,
   3. toppings liked, 4. toppings disliked, 5. cookie flavours — the shape of
   Lucy Heideman's cell in the 14 November 2026 export. Parts 1 and 2 together
   are the dietary note (joined with "; " when both say something). An item the
   tool's lists do not carry comes back in `unplaced`, named rather than
   dropped: Exec can put it on the lists and import again. Returns null when the
   cell carries none of the numbered shape — a freehand answer is a person's
   words, not data this tool may guess at. */
export function foodParseImportCell(text, cfg) {
  const parts = {};
  let current = 0;
  for (const rawLine of String(text == null ? "" : text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = /^(\d+)\s*[.)]\s*(.*)$/.exec(line);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 5) {
      current = Number(m[1]);
      parts[current] = m[2];
    } else if (current) {
      parts[current] = parts[current] ? parts[current] + ", " + line : line;
    }
  }
  if (![1, 2, 3, 4, 5].some((n) => n in parts)) return null;
  const dietBits = [];
  for (const n of [1, 2]) {
    const v = String(parts[n] || "").trim().replace(/\.$/, "");
    if (v && !importNone(v)) dietBits.push(v);
  }
  const place = (items, known) => {
    const byKey = new Map(known.map((k) => [k.toLowerCase(), k]));
    const placed = [], unplaced = [];
    for (const item of items) {
      const hit = byKey.get(item.toLowerCase());
      if (hit) { if (!placed.includes(hit)) placed.push(hit); }
      else if (!unplaced.includes(item)) unplaced.push(item);
    }
    return { placed, unplaced };
  };
  const likes = place(importItems(parts[3]), cfg.toppings);
  const dislikes = place(importItems(parts[4]), cfg.toppings);
  const flavours = place(importItems(parts[5]), cfg.flavours);
  const disliked = new Set(dislikes.placed.map((t) => t.toLowerCase()));
  return {
    prefs: {
      likes: likes.placed.filter((t) => !disliked.has(t.toLowerCase())),
      dislikes: dislikes.placed,
      flavours: flavours.placed,
      diet: plain(dietBits.join("; "), FOOD_DIET_MAX),
    },
    unplaced: [...likes.unplaced, ...dislikes.unplaced, ...flavours.unplaced],
  };
}

/* ONE PASS over submitted export rows, shared by the preview and the apply so
   the two can never disagree. Every row is answered for, in submission order:
   `ready` (matched, parsed — the preferences it would write ride along),
   `no-match` (no account with that email), `duplicate` (the email appeared in
   an earlier row), `empty` (the cell holds no answers), or `unparseable` (no
   usable email, or the cell is not in the numbered shape). */
function evalImportRows(rows, cfg, peopleByEmail) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(rows) ? rows.slice(0, FOOD_IMPORT_MAX) : []) {
    const r = raw && typeof raw === "object" ? raw : {};
    const email = String(r.email || "").trim().toLowerCase();
    const name = plain(r.name, FOOD_NAME_MAX);
    const food = String(r.food == null ? "" : r.food);
    const base = { email, name };
    if (!email || !email.includes("@")) { out.push({ ...base, status: "unparseable" }); continue; }
    if (seen.has(email)) { out.push({ ...base, status: "duplicate" }); continue; }
    seen.add(email);
    const person = peopleByEmail.get(email);
    if (!person) { out.push({ ...base, status: "no-match" }); continue; }
    const who = { person: shownName(person.name || email.split("@")[0]), username: person.username };
    if (!food.trim() || importNone(food)) { out.push({ ...base, ...who, status: "empty" }); continue; }
    const parsed = foodParseImportCell(food, cfg);
    if (!parsed) { out.push({ ...base, ...who, status: "unparseable" }); continue; }
    out.push({ ...base, ...who, status: "ready", prefs: parsed.prefs, unplaced: parsed.unplaced });
  }
  return out;
}
