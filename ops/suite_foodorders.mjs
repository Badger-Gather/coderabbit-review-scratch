/* ops/suite_foodorders.mjs — PIZZA & COOKIE ORDERS (EXEC-FOOD-ORDERS), BOTH HALVES.
 *
 * What is proved here, every person fictional:
 *   1 · THE GATE, ON THE SERVER. Through the real router: the Executive team (by
 *       assigned area), a super tier and a Director-level member of another
 *       directorate manage; a plain member is refused the tally and round creation
 *       with the tool's own sentence, and signed out the router refuses first.
 *   2 · THE FLOW, ON THE SERVER. A round is created, five members order, and the
 *       tally is the hand-computed one written out below — pizzas, cookies, the
 *       dietary note by name, and who ordered. Preferences are saved apart from
 *       any round, as My Account saves them, and the tally joins them at its
 *       read: an order is joining the round plus cookie quantities, and a
 *       preference edit moves the tally. The tally is stated whole-group and by
 *       team, the teams summing to the whole. The list builder is proved
 *       against them: one team alone, both teams together, two named members,
 *       and dietary notes scoped to the selection. The roster import previews every
 *       row — matched, unmatched, duplicate, empty, unparseable — and applies
 *       the ready ones. A closed round refuses an order and still tallies; a
 *       duplicate starts open and empty; the serving numbers and the lists save
 *       inside their bounds and refuse outside them.
 *   3 · THE ARITHMETIC, DIRECTLY. foodTallyMath on a second cast whose answer is
 *       also written out by hand.
 *   4 · THE MOCK. The Mock's food handlers, cut from app.js and run over the same
 *       cast: the same refusal in the same words, and a tally identical to the
 *       server's arithmetic over the same orders.
 *
 *   node ops/suite_foodorders.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an
 * in-memory Postgres (BSI_LOCAL_DB); no network.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_foodorders: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_foodorders"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nPizza & Cookie Orders: the gate, the flow, the arithmetic — both halves, in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { foodTallyMath, foodDefaultConfig } = await imp("netlify/actions/foodorders.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default;

const CAST = [
  ["exec@example.org", "Erin Exec",     "member", { memberType: "Staff", area: "executive", directorate: "Executive" }],
  ["boss@example.org", "Sue Super",     "super",  { memberType: "Staff", area: "programs" }],
  ["dir@example.org",  "Dana Director", "member", { memberType: "Staff", area: "programs", roleLevel: "Director" }],
  ["ann@example.org",  "Ann Apple",     "member", { memberType: "Staff", area: "programs" }],
  ["ben@example.org",  "Ben Berry",     "member", { memberType: "Staff", area: "programs" }],
  ["cleo@example.org", "Cleo Cherry",   "member", { memberType: "Staff", area: "programs" }],
  ["dan@example.org",  "Dan Date",      "member", { memberType: "Staff", area: "business" }],
  ["eve@example.org",  "Eve Elder",     "member", { memberType: "Staff", area: "programs" }],
];
for (const [u, name, tier, profile] of CAST)
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)`;

async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _text: text }; } catch { return { ok: false, error: text, _text: text }; }
}
const cookies = {};
for (const [u, , tier] of CAST) {
  cookies[u] = `bsi_sess=${await createSession(u, tier)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${u} agrees to the notice`, false, agreed._text);
}
const as = (u) => (action, body) => post(action, body, cookies[u]);
const MANAGE = "Rounds and totals are managed by the Executive team.";
const CLOSED = "Unable to Save. That round is closed.";
const SETTINGS = "Unable to Save. Slices per person is 1 to 12, and slices per pizza is 1 to 24.";

/* ---------------------------------------------------------------- 1 · the gate */
head("1 · Who manages, through the router");
const out = await post("foodState", {});
check("signed out is refused by the router", out.ok === false, out._text.slice(0, 120));
for (const u of ["exec@example.org", "boss@example.org", "dir@example.org"]) {
  const r = await as(u)("foodState", {});
  check(`${u} manages`, r.ok === true && r.canManage === true, JSON.stringify(r).slice(0, 160));
}
const annState = await as("ann@example.org")("foodState", {});
check("a plain member does not manage", annState.ok === true && annState.canManage === false, JSON.stringify(annState).slice(0, 160));
check("the seeded lists and serving numbers are the defaults",
  annState.config && annState.config.toppings[0] === "Pepperoni" && annState.config.flavours.includes("S'mores") &&
  annState.config.slicesPerPerson === 3 && annState.config.slicesPerPizza === 8,
  JSON.stringify(annState.config || {}).slice(0, 200));
const annCreate = await as("ann@example.org")("foodCreateRound", { name: "Nope", date: "" });
check("a plain member cannot create a round", annCreate.ok === false && annCreate.error === MANAGE, annCreate._text.slice(0, 160));
const annLists = await as("ann@example.org")("foodSaveLists", { toppings: ["Pepperoni"], flavours: ["Snickerdoodle"] });
check("a plain member cannot save the lists", annLists.ok === false && annLists.error === MANAGE, annLists._text.slice(0, 160));

/* ---------------------------------------------------------------- 2 · the flow */
head("2 · A round, five orders, the tally");
const made = await as("exec@example.org")("foodCreateRound", { name: "Painting Night", date: "2026-11-18" });
check("Exec creates a round, open", made.ok === true && made.round.status === "open" && made.round.name === "Painting Night", JSON.stringify(made).slice(0, 200));
const roundId = made.round.id;
const ORDERS = {
  "ann@example.org":  { likes: ["Pepperoni"], dislikes: [], cookies: { "Double Chocolate Chunk": 2 }, diet: "Peanut allergy" },
  "ben@example.org":  { likes: ["Pepperoni"], dislikes: [], cookies: {}, diet: "" },
  "cleo@example.org": { likes: ["Veggie"], dislikes: [], cookies: { "Snickerdoodle": 1 }, diet: "" },
  "dan@example.org":  { likes: [], dislikes: [], cookies: {}, diet: "" },
  "eve@example.org":  { likes: ["Pepperoni", "Veggie"], dislikes: ["Veggie"], cookies: {}, diet: "" },
};
for (const [u, o] of Object.entries(ORDERS)) {
  const rp = await as(u)("foodSavePrefs", { likes: o.likes, dislikes: o.dislikes, flavours: [], diet: o.diet });
  check(`${u} saves preferences, as My Account saves them`, rp.ok === true, rp._text.slice(0, 160));
  const r = await as(u)("foodSaveOrder", { roundId, cookies: o.cookies });
  check(`${u} orders`, r.ok === true, r._text.slice(0, 160));
}
const annAfter = await as("ann@example.org")("foodState", {});
check("Ann's order is the round's fact — quantities only — and her preferences are the account's",
  JSON.stringify(annAfter.myOrders[roundId]) === JSON.stringify({ cookies: ORDERS["ann@example.org"].cookies }) &&
  JSON.stringify(annAfter.myPrefs) === JSON.stringify({ likes: ["Pepperoni"], dislikes: [], flavours: [], diet: "Peanut allergy" }),
  JSON.stringify(annAfter.myOrders || {}).slice(0, 200));
/* THE HAND-COMPUTED TALLY. Five people at 3 slices each owe 15 slices. Pepperoni is
   liked by Ann, Ben and Eve (Eve's Veggie is disliked away), Veggie by Cleo, Dan by
   nobody — Dan listed nothing, so plain feeds him.
     pizza 1 · Pepperoni (3 eaters, the most): Ann 3, Ben 3, Eve 2 — Eve still owes 1.
     pizza 2 · Pepperoni, Veggie and plain tie at one eater each; the list's order
               breaks the tie: Eve's last slice.
     pizza 3 · Veggie: Cleo's 3.
     pizza 4 · Cheese (plain): Dan's 3.
   Counted: Pepperoni 2, then Cheese before Veggie on the list's order at one each. */
const tallyRes = await as("exec@example.org")("foodTally", { roundId });
const t = tallyRes.tally || {};
check("the tally answers", tallyRes.ok === true, tallyRes._text.slice(0, 200));
check("five people ordered", t.headcount === 5, JSON.stringify(t.headcount));
check("the pizzas are the hand-computed ones",
  JSON.stringify(t.pizzas) === JSON.stringify([
    { topping: "Pepperoni", count: 2 }, { topping: "Cheese", count: 1 }, { topping: "Veggie", count: 1 }]) &&
  t.pizzaTotal === 4,
  JSON.stringify(t.pizzas || []));
check("the cookies are summed per flavour",
  JSON.stringify(t.cookies) === JSON.stringify([
    { flavour: "Double Chocolate Chunk", n: 2 }, { flavour: "Snickerdoodle", n: 1 }]) && t.cookieTotal === 3,
  JSON.stringify(t.cookies || []));
check("the dietary note is listed by name",
  JSON.stringify(t.dietary) === JSON.stringify([{ name: "Ann Apple", diet: "Peanut allergy" }]),
  JSON.stringify(t.dietary || []));
check("who ordered is the five, in name order, Eve's Veggie disliked away",
  JSON.stringify((t.people || []).map((p) => p.name)) ===
    JSON.stringify(["Ann Apple", "Ben Berry", "Cleo Cherry", "Dan Date", "Eve Elder"]) &&
  JSON.stringify((t.people || [])[4].likes) === JSON.stringify(["Pepperoni"]),
  JSON.stringify(t.people || []).slice(0, 240));
const annTally = await as("ann@example.org")("foodTally", { roundId });
check("a plain member is refused the tally in the tool's words",
  annTally.ok === false && annTally.error === MANAGE, annTally._text.slice(0, 160));

head("2a · The tally by team, and a preference edit moving the tally");
const teams = tallyRes.teams || [];
const teamOf = (label) => teams.find((x) => x.label === label) || { tally: {} };
check("the tally carries the two directorates that ordered",
  teams.length === 2 && !!teamOf("Programs").tally.pizzaTotal && !!teamOf("Business Development").tally.pizzaTotal,
  JSON.stringify(teams.map((x) => x.label)));
check("Programs: four people, Pepperoni 2 and Veggie 1, the cookies, Ann's note under her team",
  teamOf("Programs").tally.headcount === 4 && teamOf("Programs").tally.pizzaTotal === 3 &&
  JSON.stringify(teamOf("Programs").tally.pizzas) === JSON.stringify([{ topping: "Pepperoni", count: 2 }, { topping: "Veggie", count: 1 }]) &&
  teamOf("Programs").tally.cookieTotal === 3 &&
  JSON.stringify(teamOf("Programs").tally.dietary) === JSON.stringify([{ name: "Ann Apple", diet: "Peanut allergy" }]),
  JSON.stringify(teamOf("Programs").tally).slice(0, 240));
check("Business Development: Dan alone, one plain pizza",
  teamOf("Business Development").tally.headcount === 1 &&
  JSON.stringify(teamOf("Business Development").tally.pizzas) === JSON.stringify([{ topping: "Cheese", count: 1 }]),
  JSON.stringify(teamOf("Business Development").tally).slice(0, 200));
check("the teams sum to the whole group",
  teams.reduce((n, x) => n + x.tally.pizzaTotal, 0) === t.pizzaTotal &&
  teams.reduce((n, x) => n + x.tally.cookieTotal, 0) === t.cookieTotal &&
  teams.reduce((n, x) => n + x.tally.headcount, 0) === t.headcount, "");
await as("cleo@example.org")("foodSavePrefs", { likes: ["Mushroom"], dislikes: [], flavours: [], diet: "" });
const edited = await as("exec@example.org")("foodTally", { roundId });
check("a My Account preference edit changes what the tally uses",
  JSON.stringify((edited.tally || {}).pizzas) === JSON.stringify([
    { topping: "Pepperoni", count: 2 }, { topping: "Cheese", count: 1 }, { topping: "Mushroom", count: 1 }]),
  JSON.stringify((edited.tally || {}).pizzas || []));
await as("cleo@example.org")("foodSavePrefs", { likes: ["Veggie"], dislikes: [], flavours: [], diet: "" });
const restored = await as("exec@example.org")("foodTally", { roundId });
check("restoring the preference restores the tally",
  JSON.stringify((restored.tally || {}).pizzas) === JSON.stringify(t.pizzas), "");

head("2d · The list builder: a criteria, some groups, the list");
check("the tally names the round's members for the picker, in name order",
  JSON.stringify((tallyRes.members || []).map((m) => m.username)) ===
    JSON.stringify(["ann@example.org", "ben@example.org", "cleo@example.org", "dan@example.org", "eve@example.org"]) &&
  JSON.stringify((tallyRes.members || []).map((m) => m.team)) ===
    JSON.stringify(["programs", "programs", "programs", "business", "programs"]),
  JSON.stringify(tallyRes.members || []).slice(0, 240));
const selProg = await as("exec@example.org")("foodTally", { roundId, criteria: "team", keys: ["programs"] });
check("one team alone: the list is that team's own tally",
  selProg.ok === true && JSON.stringify(selProg.selection.tally) === JSON.stringify(teamOf("Programs").tally),
  JSON.stringify((selProg.selection || {}).tally || {}).slice(0, 240));
const selBoth = await as("exec@example.org")("foodTally", { roundId, criteria: "team", keys: ["programs", "business"] });
check("both teams together: the list is the whole group again, every count the tally's",
  selBoth.ok === true && JSON.stringify(selBoth.selection.tally) === JSON.stringify(t),
  JSON.stringify((selBoth.selection || {}).tally || {}).slice(0, 240));
const selBiz = await as("exec@example.org")("foodTally", { roundId, criteria: "team", keys: ["business"] });
check("dietary notes are scoped to the selection: Business Development's list carries none",
  selBiz.ok === true && selBiz.selection.tally.headcount === 1 &&
  JSON.stringify(selBiz.selection.tally.dietary) === JSON.stringify([]),
  JSON.stringify((selBiz.selection || {}).tally || {}).slice(0, 200));
/* Ann and Dan by name. Ann (Pepperoni, 3 slices owed) and Dan (no likes, plain):
   pizza 1 Pepperoni — one eater each way and plain wins only with strictly more;
   pizza 2 Cheese for Dan. Ann's two Double Chocolate Chunk and her note only. */
const selTwo = await as("exec@example.org")("foodTally", { roundId, criteria: "member", keys: ["ann@example.org", "dan@example.org"] });
check("two members by name: Pepperoni 1 and Cheese 1, Ann's cookies, her note alone",
  selTwo.ok === true && selTwo.selection.tally.headcount === 2 &&
  JSON.stringify(selTwo.selection.tally.pizzas) === JSON.stringify([
    { topping: "Pepperoni", count: 1 }, { topping: "Cheese", count: 1 }]) &&
  JSON.stringify(selTwo.selection.tally.cookies) === JSON.stringify([{ flavour: "Double Chocolate Chunk", n: 2 }]) &&
  JSON.stringify(selTwo.selection.tally.dietary) === JSON.stringify([{ name: "Ann Apple", diet: "Peanut allergy" }]),
  JSON.stringify((selTwo.selection || {}).tally || {}).slice(0, 240));
const selNone = await as("exec@example.org")("foodTally", { roundId, criteria: "team", keys: ["nope"] });
check("a key naming nobody in the round is an empty list, not an error",
  selNone.ok === true && selNone.selection.tally.headcount === 0 && selNone.selection.tally.pizzaTotal === 0,
  selNone._text.slice(0, 160));
const annSel = await as("ann@example.org")("foodTally", { roundId, criteria: "team", keys: ["programs"] });
check("a plain member is refused a list in the tool's words",
  annSel.ok === false && annSel.error === MANAGE, annSel._text.slice(0, 160));

head("2b · Closing, duplicating, the lists and the serving numbers");
const closedRes = await as("exec@example.org")("foodUpdateRound", { id: roundId, status: "closed" });
check("Exec closes the round", closedRes.ok === true && closedRes.round.status === "closed", JSON.stringify(closedRes).slice(0, 160));
const late = await as("eve@example.org")("foodSaveOrder", { roundId, likes: ["Cheese"], dislikes: [], cookies: {}, diet: "" });
check("a closed round refuses an order in the tool's words", late.ok === false && late.error === CLOSED, late._text.slice(0, 160));
const stillTallies = await as("exec@example.org")("foodTally", { roundId });
check("a closed round still tallies", stillTallies.ok === true && stillTallies.tally.headcount === 5, stillTallies._text.slice(0, 160));
const dup = await as("exec@example.org")("foodDuplicateRound", { id: roundId });
check("a duplicate starts open, empty, named the same, dateless",
  dup.ok === true && dup.round.id !== roundId && dup.round.status === "open" && dup.round.orders === 0 &&
  dup.round.name === "Painting Night" && dup.round.date === "",
  JSON.stringify(dup.round || {}));
const badSettings = await as("exec@example.org")("foodSaveSettings", { slicesPerPerson: 13, slicesPerPizza: 8 });
check("serving numbers outside the bounds are refused, not clamped",
  badSettings.ok === false && badSettings.error === SETTINGS, badSettings._text.slice(0, 160));
const goodSettings = await as("exec@example.org")("foodSaveSettings", { slicesPerPerson: 2, slicesPerPizza: 8 });
check("serving numbers inside the bounds save", goodSettings.ok === true && goodSettings.config.slicesPerPerson === 2, JSON.stringify(goodSettings).slice(0, 160));
await as("exec@example.org")("foodSaveSettings", { slicesPerPerson: 3, slicesPerPizza: 8 });
const lists = await as("exec@example.org")("foodSaveLists", {
  toppings: goodSettings.config.toppings.filter((x) => x !== "Pineapple"),
  flavours: goodSettings.config.flavours,
});
check("a topping comes off the list", lists.ok === true && !lists.config.toppings.includes("Pineapple"), JSON.stringify(lists.config || {}).slice(0, 160));
const dropped = await as("ben@example.org")("foodSavePrefs", {
  likes: ["Pineapple", "Cheese"], dislikes: [], flavours: [], diet: "",
});
check("preferences naming a topping off the list keep only the listed one",
  dropped.ok === true && JSON.stringify(dropped.prefs.likes) === JSON.stringify(["Cheese"]),
  JSON.stringify(dropped.prefs || {}));


/* ---------------------------------------------------------------- 2c · the import */
head("2c · The roster import: preview names every row, apply writes the ready ones");
const IMPORT_ROWS = [
  { name: "Ben Berry", email: "ben@example.org",
    food: "1. None\n2. None\n3. Mushroom, Jalapeño\n4. None\n5. Snickerdoodle" },
  { name: "Ghost Person", email: "ghost@example.org",
    food: "1. None\n2. None\n3. Cheese\n4. None\n5. Snickerdoodle" },
  { name: "Cleo Cherry", email: "cleo@example.org", food: "I like veggie pizza and any cookies" },
  { name: "Ben Berry", email: "ben@example.org",
    food: "1. None\n2. None\n3. Cheese\n4. None\n5. Snickerdoodle" },
  { name: "Dan Date", email: "dan@example.org", food: "" },
];
const annImport = await as("ann@example.org")("foodImportPreview", { rows: IMPORT_ROWS });
check("a plain member cannot preview an import", annImport.ok === false && annImport.error === MANAGE, annImport._text.slice(0, 160));
const prev = await as("exec@example.org")("foodImportPreview", { rows: IMPORT_ROWS });
check("the preview answers for all five rows",
  prev.ok === true && prev.rows.length === 5, prev._text.slice(0, 200));
check("the statuses, in order: ready, no-match, unparseable, duplicate, empty",
  JSON.stringify((prev.rows || []).map((r) => r.status)) ===
    JSON.stringify(["ready", "no-match", "unparseable", "duplicate", "empty"]),
  JSON.stringify((prev.rows || []).map((r) => r.status)));
check("Ben's numbered cell parses, and the topping off the lists is named unplaced",
  prev.rows[0].person === "Ben Berry" && JSON.stringify(prev.rows[0].prefs) ===
    JSON.stringify({ likes: ["Mushroom"], dislikes: [], flavours: ["Snickerdoodle"], diet: "" }) &&
  JSON.stringify(prev.rows[0].unplaced) === JSON.stringify(["Jalapeño"]),
  JSON.stringify(prev.rows[0] || {}).slice(0, 240));
check("the unmatched row is named by its email, the unparseable row by its person",
  prev.rows[1].email === "ghost@example.org" && !prev.rows[1].person && prev.rows[2].person === "Cleo Cherry", "");
const benBefore = await as("ben@example.org")("foodState", {});
check("the preview wrote nothing", JSON.stringify(benBefore.myPrefs.likes) === JSON.stringify(["Cheese"]),
  JSON.stringify(benBefore.myPrefs || {}));
const applied = await as("exec@example.org")("foodImportApply", { rows: IMPORT_ROWS });
check("the apply writes the one ready row and names the four skipped",
  applied.ok === true && applied.applied === 1 && applied.skipped.length === 4 &&
  JSON.stringify(applied.skipped.map((s) => s.status)) === JSON.stringify(["no-match", "unparseable", "duplicate", "empty"]),
  JSON.stringify(applied).slice(0, 240));
const benAfter = await as("ben@example.org")("foodState", {});
check("Ben's preferences are now the imported ones",
  JSON.stringify(benAfter.myPrefs) === JSON.stringify({ likes: ["Mushroom"], dislikes: [], flavours: ["Snickerdoodle"], diet: "" }),
  JSON.stringify(benAfter.myPrefs || {}));
const impRound = await as("exec@example.org")("foodCreateRound", { name: "Import Round", date: "" });
await as("ben@example.org")("foodSaveOrder", { roundId: impRound.round.id, cookies: {} });
const impTally = await as("exec@example.org")("foodTally", { roundId: impRound.round.id });
check("an imported preference feeds the tally like any other: Ben alone, one Mushroom pizza",
  impTally.ok === true && impTally.tally.headcount === 1 &&
  JSON.stringify(impTally.tally.pizzas) === JSON.stringify([{ topping: "Mushroom", count: 1 }]),
  JSON.stringify((impTally.tally || {}).pizzas || []));

/* ---------------------------------------------------------------- 3 · the arithmetic, directly */
head("3 · foodTallyMath on a second cast");
/* Three people who all like Mushroom at 2 slices each owe 6 slices; a pizza holds
   4, so: pizza 1 feeds two people's 2+2, pizza 2 the third person's 2 — 2 pizzas. */
const cfg2 = { ...foodDefaultConfig(), slicesPerPerson: 2, slicesPerPizza: 4 };
const math2 = foodTallyMath([
  { name: "A", likes: ["Mushroom"], dislikes: [], cookies: {}, diet: "" },
  { name: "B", likes: ["Mushroom"], dislikes: [], cookies: { "Oatmeal Raisin": 3 }, diet: "" },
  { name: "C", likes: ["Mushroom"], dislikes: [], cookies: {}, diet: "Gluten free" },
], cfg2);
check("three Mushroom likers at 2 slices, 4 to a pizza, are 2 pizzas",
  JSON.stringify(math2.pizzas) === JSON.stringify([{ topping: "Mushroom", count: 2 }]) && math2.pizzaTotal === 2,
  JSON.stringify(math2.pizzas || []));
check("the second cast's cookies and dietary note follow",
  JSON.stringify(math2.cookies) === JSON.stringify([{ flavour: "Oatmeal Raisin", n: 3 }]) &&
  JSON.stringify(math2.dietary) === JSON.stringify([{ name: "C", diet: "Gluten free" }]),
  JSON.stringify(math2.cookies || []));

/* ---------------------------------------------------------------- 4 · the Mock */
head("4 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
function cutFn(src, name) {
  const at = src.indexOf(`function ${name}(`);
  if (at === -1) return "";
  let depth = 0, i = src.indexOf("{", at);
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (!depth) return src.slice(at, i + 1); }
  }
  return "";
}
const idsLine = (appSrc.match(/var AREA_IDS = \[[^\]]*\];/) || [""])[0];
const titlesLine = (appSrc.match(/var AREA_TITLES = \[[^\]]*\];/) || [""])[0];
const helperNames = ["foodAreaOf", "foodIsDirector", "foodManageAllowed", "foodCleanNameList", "foodCleanPicks",
  "foodCleanCookies", "foodCleanOrderM", "foodCleanPrefsM", "foodPrefsShapeM", "foodTallyMathM", "foodStoreM", "foodOrderShapeM",
  "foodImportNoneM", "foodImportItemsM", "foodParseImportCellM", "foodEvalImportM", "shownName", "nameKey", "nickParts"];
const helpers = helperNames.map((n) => cutFn(appSrc, n)).join("\n");
const seedLine = (appSrc.match(/var FOOD_TOPPINGS_SEED = \[[^\]]*\][^;]*;/) || [""])[0] + "\n" +
                 (appSrc.match(/var FOOD_FLAVOURS_SEED = \[[^\]]*\][^;]*;/) || [""])[0] + "\n" +
                 (appSrc.match(/var FOOD_COOKIE_MAX_M[^;]*;/) || [""])[0];
const mockAt = appSrc.indexOf('      if (action === "foodState"');
let mockBlock = "";
if (mockAt !== -1) {
  let depth = 0, i = appSrc.indexOf("{", mockAt);
  for (; i < appSrc.length; i++) {
    if (appSrc[i] === "{") depth++;
    else if (appSrc[i] === "}") { depth--; if (!depth) { mockBlock = appSrc.slice(mockAt, i + 1); break; } }
  }
}
check("the Mock's food handlers and helpers are found in app.js",
  !!mockBlock && helpers.length > 500 && idsLine.startsWith("var AREA_IDS"), mockBlock.slice(0, 80));
const dispatch = new Function("fmt", "put", "quietPut", "action", "p", "s", "rec", "u", "done",
  idsLine + "\n" + titlesLine + "\n" + seedLine + "\n" + helpers + "\n" + mockBlock + "\nreturn done({ ok: false, error: 'not cut' });");
const mockState = { users: {} };
for (const [u, name, tier, profile] of CAST)
  mockState.users[u] = { name, tier, admin: tier !== "member", active: true, profile: JSON.parse(JSON.stringify(profile)) };
const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const mock = (u) => (action, p) => new Promise((resolve) => {
  dispatch(fmt, () => {}, () => {}, action, p || {}, mockState, mockState.users[u], u, resolve);
});
const mMade = await mock("exec@example.org")("foodCreateRound", { name: "Painting Night", date: "2026-11-18" });
check("Mock: Exec creates the round", mMade.ok === true && mMade.round.status === "open", JSON.stringify(mMade).slice(0, 160));
for (const [u, o] of Object.entries(ORDERS)) {
  const rp = await mock(u)("foodSavePrefs", { likes: o.likes, dislikes: o.dislikes, flavours: [], diet: o.diet });
  if (!rp.ok) check(`Mock: ${u} saves preferences`, false, JSON.stringify(rp).slice(0, 160));
  const r = await mock(u)("foodSaveOrder", { roundId: mMade.round.id, cookies: o.cookies });
  if (!r.ok) check(`Mock: ${u} orders`, false, JSON.stringify(r).slice(0, 160));
}
const mTally = await mock("exec@example.org")("foodTally", { roundId: mMade.round.id });
check("Mock: the tally is the server's tally over the same orders",
  JSON.stringify(mTally.tally) === JSON.stringify(t),
  JSON.stringify(mTally.tally || {}).slice(0, 240) + " vs " + JSON.stringify(t).slice(0, 240));
const mRefused = await mock("ann@example.org")("foodTally", { roundId: mMade.round.id });
check("Mock: a plain member is refused in the server's words",
  mRefused.ok === false && mRefused.error === MANAGE, JSON.stringify(mRefused));

check("Mock: the teams match the server's and sum to the whole group",
  JSON.stringify((mTally.teams || []).map((x) => [x.label, x.tally.pizzaTotal])) ===
    JSON.stringify([["Programs", 3], ["Business Development", 1]]) &&
  (mTally.teams || []).reduce((n, x) => n + x.tally.pizzaTotal, 0) === mTally.tally.pizzaTotal,
  JSON.stringify(mTally.teams || []).slice(0, 200));

const mSelBoth = await mock("exec@example.org")("foodTally", { roundId: mMade.round.id, criteria: "team", keys: ["programs", "business"] });
check("Mock: both teams together are the server's whole group",
  JSON.stringify((mSelBoth.selection || {}).tally) === JSON.stringify(t),
  JSON.stringify((mSelBoth.selection || {}).tally || {}).slice(0, 200));
const mSelTwo = await mock("exec@example.org")("foodTally", { roundId: mMade.round.id, criteria: "member", keys: ["ann@example.org", "dan@example.org"] });
check("Mock: the two-member list is the server's list",
  JSON.stringify((mSelTwo.selection || {}).tally) === JSON.stringify(selTwo.selection.tally),
  JSON.stringify((mSelTwo.selection || {}).tally || {}).slice(0, 200));
check("Mock: the members named for the picker are the server's",
  JSON.stringify(mTally.members) === JSON.stringify(tallyRes.members),
  JSON.stringify(mTally.members || []).slice(0, 200));
const mPrev = await mock("exec@example.org")("foodImportPreview", { rows: IMPORT_ROWS });
check("Mock: the import preview answers with the same statuses",
  mPrev.ok === true && JSON.stringify(mPrev.rows.map((r) => r.status)) ===
    JSON.stringify(["ready", "no-match", "unparseable", "duplicate", "empty"]) &&
  JSON.stringify(mPrev.rows[0].unplaced) === JSON.stringify(["Jalapeño"]),
  JSON.stringify(mPrev.rows || []).slice(0, 200));
const mApplied = await mock("exec@example.org")("foodImportApply", { rows: IMPORT_ROWS });
const mBen = await mock("ben@example.org")("foodState", {});
check("Mock: the apply writes Ben's imported preferences",
  mApplied.ok === true && mApplied.applied === 1 && mBen.myPrefs && mBen.myPrefs.likes.join() === "Mushroom",
  JSON.stringify(mApplied).slice(0, 160));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
