/* ops/suite_warmhold.mjs — THE WARM HOLD FOR SHARED READS (8 December 2026).
 *
 * The shared datasets a signed-in page load reads sit in one note in the published store
 * (netlify/lib/warmhold.mjs), refreshed at most hourly and emptied by every save, so a
 * visit inside the hour after any other visit need not wake the database for content
 * everybody shares. What is proved here, through the function's own entry point, counting
 * every SQL statement each call runs, each in a numbered section, every person fictional:
 *   1 · THE SAME ANSWERS. Boot and the shared read routes answer byte-for-byte the same
 *       with the note standing as they do reading live — the stamps included, so a client
 *       holding the live answer's stamps is told nothing changed by the held one.
 *   2 · THE STATEMENTS THE NOTE SAVES. With a client's stamps current, a held boot runs
 *       the shared reads' statements not at all; the same boot read live runs them.
 *   3 · EVERY SAVE IS SEEN AT ONCE. A save through kvSet (module visibility), a save
 *       through kvChange (the page wording) and a save with its own upsert (the safety
 *       exit) each empty the note, and the very next boot carries the new value.
 *   4 · THE HOUR. A change made behind the site's back is not seen inside the hour and
 *       is seen once the note is older than it.
 *   5 · WHEN THE NOTE CANNOT SERVE. A store that throws on read falls back to the live
 *       reads; a refresh that fails with a stale note standing serves the stale note
 *       rather than an error (driven at the module for that one case: a missing kv
 *       table takes the sign-in reads with it, so no call through the door can reach
 *       the route at all — the fallback being proved is the module's own); no seam at
 *       all reads live.
 *   6 · WHAT IS NOT HELD. The directory is a live read under a standing note — a renamed
 *       member is renamed in the same boot — and the quick checks served from the note
 *       still reach a member with their answers stripped, exactly as the live read's do.
 *
 *   node ops/suite_warmhold.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process
 * on an in-memory Postgres (BSI_LOCAL_DB) with an in-memory note store and clock in
 * place of Blobs; it opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.BSI_COUNT_SQL = "1";
delete process.env.DEPLOY_ID;

import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_warmhold: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe warm hold for shared reads — in-process, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { useWarmHold, sharedState, sharedRow } = await imp("netlify/lib/warmhold.mjs");
const { sql, statementCount } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { kvSet } = await imp("netlify/lib/store.mjs");
const { GATED_CONTENT } = await imp("netlify/lib/builtin-content.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

/* Blobs, as the code uses it: a value goes in as JSON and comes back parsed, or null. */
const notes = new Map();
const store = {
  async get(k) { return notes.has(k) ? JSON.parse(notes.get(k)) : null; },
  async setJSON(k, v) { notes.set(k, JSON.stringify(v)); },
  async delete(k) { notes.delete(k); },
};
let clock = Date.now();
useWarmHold({ store, now: () => clock });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DEPLOY = "suite-warmhold-deploy-1";
/* One call through the function's own entry point: its reply, and how many SQL
   statements it ran. */
async function door(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), { deploy: { id: DEPLOY } });
  const n = statementCount();
  return { r: JSON.parse(await res.text()), n };
}

const SU = "warm-director@example.org";
const MB = "warm-member@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${SU}, 'Wanda Fictional', 'super', TRUE, FALSE)`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${MB}, 'Wally Fictional', 'member', TRUE, FALSE)`;
const suCookie = "bsi_sess=" + (await createSession(SU, "super"));
const mbCookie = "bsi_sess=" + (await createSession(MB, "member"));
for (const c of [suCookie, mbCookie]) {
  if ((await door("noticeState", {}, c)).r.outstanding) await door("acceptNotice", {}, c);
}

/* The shared rows, seeded before the seam's store is ever read, so the first held read
   is a refresh from exactly this state. No `links_ov` on purpose: the links read falls
   back to the wholesale copy, and both shapes are held. */
await kvSet("linkRegistry", { entries: [{ id: "warm-link", label: "Warm Link", url: "https://example.org/" }] });
await kvSet("contacts_ov", { warm1: { hidden: true } });
await kvSet("resources", { items: [{ id: "warm-res-1", title: "Warm Resource" }] });
await kvSet("quizov", { warmmod: [{ q: "Warm question?", options: ["x", "y"], answer: 1 }] });
await kvSet("overrides", { text: { "warm.key": "Warm words" } });
await kvSet("ovimg:warmpic", { src: "https://example.org/warm.png" });
await kvSet("goals_settings", { shown: 2 });
await kvSet("safety_exit_settings", { destination: "https://example.org/", version: 1 });
await kvSet("homeEvents", { note: "warm-home" });

/* The live answers, taken with no seam: useWarmHold(null) restores production behaviour,
   which on a laptop run is no store at all. */
useWarmHold(null);
const liveBoot = (await door("boot", { stamps: {} }, mbCookie)).r;
const liveResources = (await door("resources", {}, mbCookie)).r;
const liveQuizMember = (await door("quiz", {}, mbCookie)).r;
const liveQuizSuper = (await door("quiz", {}, suCookie)).r;
const liveOverrides = (await door("overrides", {}, mbCookie)).r;
const liveHome = (await door("homeEvents", {}, mbCookie)).r;
useWarmHold({ store, now: () => clock });

/* ---------------------------------------------------------------- 1 · the same answers */
head("1 · The same answers, with the note standing as reading live");
{
  check("the live boot answered", liveBoot.ok === true, JSON.stringify(liveBoot).slice(0, 200));
  const first = await door("boot", { stamps: {} }, mbCookie);
  check("the first held boot refreshes the note and leaves exactly one standing",
    first.r.ok === true && notes.size === 1 && notes.has("shared-state"), `notes: ${[...notes.keys()].join(",")}`);
  const held = await door("boot", { stamps: {} }, mbCookie);
  check("a held boot is the live boot, byte for byte — stamps, sets, wording and all",
    same(held.r, liveBoot), `held ${JSON.stringify(held.r).length} chars vs live ${JSON.stringify(liveBoot).length}`);
  check("the held resources answer is the live one", same((await door("resources", {}, mbCookie)).r, liveResources));
  check("the held home events answer is the live one", same((await door("homeEvents", {}, mbCookie)).r, liveHome));
  check("the held wording answer is the live one, pictures included",
    same((await door("overrides", {}, mbCookie)).r, liveOverrides), JSON.stringify(liveOverrides).slice(0, 200));
}

/* ---------------------------------------------------------------- 2 · the statements saved */
head("2 · The statements the note saves");
{
  const stamps = liveBoot.stamps;
  const heldCur = await door("boot", { stamps }, mbCookie);
  useWarmHold(null);
  const liveCur = await door("boot", { stamps }, mbCookie);
  useWarmHold({ store, now: () => clock });
  check("with a client's stamps current, the held and live boots agree and send nothing",
    same(heldCur.r, liveCur.r) && same(heldCur.r.changed, {}), JSON.stringify(heldCur.r.changed));
  check("the live boot ran the shared reads' six statements; the held boot ran none of them",
    liveCur.n - heldCur.n === 6, `live ${liveCur.n}, held ${heldCur.n}`);
}

/* ---------------------------------------------------------------- 3 · every save seen at once */
head("3 · Every save is seen at once");
{
  const modId = Object.keys(GATED_CONTENT)[0];
  const sv = await door("adminSetModuleVisibility", { id: modId, state: "hidden" }, suCookie);
  check("the module visibility save landed and emptied the note",
    sv.r.ok === true && !notes.has("shared-state"), JSON.stringify(sv.r).slice(0, 160));
  const b1 = await door("boot", { stamps: {} }, mbCookie);
  check("the very next boot carries the saved visibility",
    b1.r.ok === true && b1.r.module_visibility && b1.r.module_visibility[modId] === "hidden",
    JSON.stringify(b1.r.module_visibility));

  const se = await door("adminSaveSafetyExit", { destination: "https://example.com/", expectedVersion: 1 }, suCookie);
  check("the safety exit save landed and emptied the note",
    se.r.ok === true && !notes.has("shared-state"), JSON.stringify(se.r).slice(0, 160));
  const b2 = await door("boot", { stamps: {} }, mbCookie);
  check("the very next boot sends the exit to the new destination",
    b2.r.ok === true && b2.r.safety_exit === "https://example.com/", String(b2.r.safety_exit));

  const ov = await door("adminSaveOverrides", { overrides: { text: { "warm.key": "Warmer words" } } }, suCookie);
  check("the wording save landed and emptied the note",
    ov.r.ok === true && !notes.has("shared-state"), JSON.stringify(ov.r).slice(0, 160));
  const b3 = await door("boot", { stamps: {} }, mbCookie);
  check("the very next boot carries the saved wording",
    b3.r.ok === true && b3.r.overrides && b3.r.overrides.text && b3.r.overrides.text["warm.key"] === "Warmer words",
    JSON.stringify(b3.r.overrides && b3.r.overrides.text));
}

/* ---------------------------------------------------------------- 4 · the hour */
head("4 · The hour bounds a change made behind the site's back");
{
  const T = clock;
  await sql`UPDATE kv SET value = ${JSON.stringify({ items: [{ id: "warm-res-2", title: "Back-door Resource" }] })}::jsonb WHERE key = 'resources'`;
  const at0 = await door("resources", {}, mbCookie);
  check("inside the hour, the held answer still stands",
    at0.r.ok === true && at0.r.resources.items[0].id === "warm-res-1", JSON.stringify(at0.r.resources));
  clock = T + 59 * 60000;
  const at59 = await door("resources", {}, mbCookie);
  check("at fifty-nine minutes it still stands",
    at59.r.ok === true && at59.r.resources.items[0].id === "warm-res-1");
  clock = T + 61 * 60000;
  const at61 = await door("resources", {}, mbCookie);
  check("past the hour, the read refreshes and the back-door change is the answer",
    at61.r.ok === true && at61.r.resources.items[0].id === "warm-res-2", JSON.stringify(at61.r.resources));
}

/* ---------------------------------------------------------------- 5 · when the note cannot serve */
head("5 · When the note cannot be read or refreshed");
{
  useWarmHold({ store: { async get() { throw new Error("suite: the store is down"); }, async setJSON() {}, async delete() {} }, now: () => clock });
  const down = await door("resources", {}, mbCookie);
  check("a store that throws on read falls back to the live read, and the live value answers",
    down.r.ok === true && down.r.resources.items[0].id === "warm-res-2", JSON.stringify(down.r).slice(0, 160));
  useWarmHold({ store, now: () => clock });

  clock += 61 * 60000;
  await sql`ALTER TABLE kv RENAME TO kv_warmhold_hidden`;
  let staleNote;
  try { staleNote = await sharedState(); }
  finally { await sql`ALTER TABLE kv_warmhold_hidden RENAME TO kv`; }
  check("a refresh that fails with a stale note standing serves the stale note, not an error",
    !!staleNote && sharedRow(staleNote, "resources").items[0].id === "warm-res-2",
    JSON.stringify(staleNote && sharedRow(staleNote, "resources")));

  useWarmHold(null);
  const live = await door("resources", {}, mbCookie);
  check("with no seam at all, the read is live",
    live.r.ok === true && live.r.resources.items[0].id === "warm-res-2");
  useWarmHold({ store, now: () => clock });
}

/* ---------------------------------------------------------------- 6 · what is not held */
head("6 · What is not held stays live, and the strip survives the note");
{
  await door("boot", { stamps: {} }, mbCookie);
  await sql`UPDATE people SET name = 'Wally Renamed' WHERE username = ${MB}`;
  const b = await door("boot", { stamps: liveBoot.stamps }, mbCookie);
  check("a renamed member is renamed in the same boot, note standing — the directory is never held",
    b.r.ok === true && JSON.stringify(b.r.people).includes("Wally Renamed"),
    JSON.stringify(b.r.people).slice(0, 200));

  const qm = await door("quiz", {}, mbCookie);
  check("a member's held quick checks carry no answer, exactly as the live ones did not",
    qm.r.ok === true && !JSON.stringify(qm.r).includes("\"answer\"") && same(qm.r, liveQuizMember),
    JSON.stringify(qm.r).slice(0, 200));
  const qs = await door("quiz", {}, suCookie);
  check("a director's held quick checks are the live ones, answers and all",
    qs.r.ok === true && same(qs.r, liveQuizSuper) && JSON.stringify(qs.r).includes("\"answer\""),
    JSON.stringify(qs.r).slice(0, 200));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
