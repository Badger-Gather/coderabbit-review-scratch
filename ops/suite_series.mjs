/**
 * Suite: C-5 — an event series (ops/suite_series.mjs)
 *
 * WHAT THIS COVERS. Audit proposal C-5 (WAVE-6-CRITICAL-REVIEW.md §3, approved
 * 13 November 2026): a recurring event is born as separate dated events with nothing
 * joining them, so changing a series meant touching every occurrence by hand. The
 * build gives a repeat run one identity — a `series` id and a `seriesUntil` end date,
 * stamped on every event the run creates and carried inside the event record, so there
 * is no second store that could disagree with an event about its own membership. This
 * suite drives the real routes against the in-process database and proves:
 *
 *   1 · a created run's events all carry one series id and the run's end date, and an
 *       event created outside a run carries neither;
 *   2 · the shape rule at the store: a series id that is not in the minted shape is
 *       dropped, an end date before the event's own date is dropped, and the pair is
 *       taken only off a brand-new record;
 *   3 · membership cannot move: no edit — carrying another series' id, carrying one
 *       where the event had none, or carrying none at all — changes the series an
 *       event belongs to;
 *   4 · a duplicate does not join the series;
 *   5 · a spreadsheet import preserves the pair by the merge rule the importer already
 *       had, and the events file gains no series columns;
 *   6 · the editor's payload carries the pair, so the page can find a series' members;
 *   7 · the two halves agree: the Mock's shape predicate is the server's, the Mock
 *       carries the pair the same way, and the page's own pieces — the id it mints,
 *       the members it finds, the targets a scope reaches, and the list of fields a
 *       scoped save may carry (which must never name a date) — behave as designed.
 *       The page pieces are run out of repo/assets/js/pages/events.js itself, cut and
 *       evaluated here, rather than restated.
 *
 * WHAT IT CANNOT SEE. The wizard's rendering — the Review step's scope row, the Manage
 * Events marker and menu — is browser surface; check.mjs's browser pass and the merge
 * gate own it. The scoped save's per-event volunteer guard is the server's existing
 * volBeforeSave, exercised by suite_volunteer; this suite proves the store rules the
 * scope relies on, not that suite again.
 *
 * SAFETY. In-process only (BSI_LOCAL_DB); every person and event here is fictional;
 * it opens no network connection and sends nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.MAIL_TRANSPORT_KEY = "suite-mail-key";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_series: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nEvent series — in-process, no network\n${"=".repeat(70)}`);

const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const pageSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/pages/events.js"), "utf8");
const srvSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/events.mjs"), "utf8");
const cut = (src, a, b) => {
  const i = src.indexOf(a);
  const j = i === -1 ? -1 : src.indexOf(b, i);
  return i === -1 || j === -1 ? null : src.slice(i, j + b.length);
};

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { eventRoutes } = await imp("netlify/actions/events.mjs");
const { readEvents } = await imp("netlify/lib/evstore.mjs");
const { isSeriesId, SERIES_ID_RE } = await imp("netlify/lib/evvalid.mjs");

const SUPER = "sana.series@example.org", MEMBER = "milo.series@example.org";
const PEOPLE = [[SUPER, "Sana Series", "super"], [MEMBER, "Milo Series", "member"]];
for (const [u, n, t] of PEOPLE) await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)
  ON CONFLICT (username) DO NOTHING`;
const sess = (u) => { const t = (PEOPLE.find((x) => x[0] === u) || [u, "", "member"])[2]; return { u, t, a: t !== "member" }; };
const TYPE = (await eventRoutes.events.run({ body: {}, session: sess(SUPER) })).types[0].id;
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (n) => CHI.format(new Date(Date.now() + n * 86400000));
const saveEvent = async (e, who = SUPER) => eventRoutes.adminSaveEvent.run({
  body: { event: { name: "Fictional Series Event", location: "Fictional Room 9", type: TYPE, tags: [], start: "10:00", end: "11:00", ...e } },
  session: sess(who) });
const mine = async () => (await readEvents()).filter((e) => String(e.name || "").startsWith("Fictional Series"));
const byId = async (id) => (await readEvents()).find((e) => e.id === id);

/* ------------------------------------------------- 1 · a run is one series */
head("1 · A created run carries one identity; a single event carries none");
const SID = "sr" + "k7x2p9qm4z"; /* in the minted shape: sr + 10 small letters/digits */
const runIds = [];
for (const n of [40, 47, 54]) {
  const r = await saveEvent({ date: day(n), series: SID, seriesUntil: day(54) });
  check(`the save of the ${day(n)} occurrence answers ok`, r && r.ok === true, r && r.error);
  runIds.push(r.savedId);
}
{
  const members = (await mine()).filter((e) => e.series === SID);
  check("all three occurrences carry the one series id", members.length === 3, `found ${members.length}`);
  check("every occurrence carries the run's end date", members.every((e) => e.seriesUntil === day(54)),
    members.map((e) => `${e.date}:${e.seriesUntil}`).join(" "));
}
const solo = await saveEvent({ date: day(61) });
{
  const rec = await byId(solo.savedId);
  check("an event created outside a run has no series", rec && !("series" in rec) && !("seriesUntil" in rec),
    rec ? `series=${rec.series}` : "not stored");
}

/* --------------------------------------- 2 · the shape rule at the store */
head("2 · The store takes the pair only in shape, and only on a new record");
{
  const bad = await saveEvent({ date: day(68), series: "Series One!", seriesUntil: day(75) });
  const rec = await byId(bad.savedId);
  check("a series id outside the minted shape is dropped, not refused", bad.ok === true && rec && !("series" in rec),
    rec ? `series=${rec.series}` : "not stored");
  const early = await saveEvent({ date: day(75), series: "sr" + "m3w8q1zv5x", seriesUntil: day(68) });
  const rec2 = await byId(early.savedId);
  check("an end date before the event's own date is dropped; the id stays",
    rec2 && rec2.series === "sr" + "m3w8q1zv5x" && !("seriesUntil" in rec2),
    rec2 ? `until=${rec2.seriesUntil}` : "not stored");
  const noUntil = await saveEvent({ date: day(82), series: "sr" + "p5t9r2kc7d" });
  const rec3 = await byId(noUntil.savedId);
  check("an id with no end date is kept as an id alone", rec3 && rec3.series === "sr" + "p5t9r2kc7d" && !("seriesUntil" in rec3));
}

/* ------------------------------------------- 3 · membership cannot move */
head("3 · No edit moves an event into or out of a series");
{
  const member = await byId(runIds[1]);
  const other = "sr" + "z9q4w8e2r6";
  const moved = await saveEvent({ ...member, series: other, seriesUntil: day(200) });
  const after = await byId(runIds[1]);
  check("an edit carrying another series' id leaves the event in its own series",
    moved.ok === true && after.series === SID && after.seriesUntil === day(54),
    `series=${after.series} until=${after.seriesUntil}`);
  const bare = { ...member }; delete bare.series; delete bare.seriesUntil;
  await saveEvent(bare);
  const after2 = await byId(runIds[1]);
  check("an edit carrying no pair at all keeps the membership", after2.series === SID && after2.seriesUntil === day(54));
  const soloRec = await byId(solo.savedId);
  await saveEvent({ ...soloRec, series: SID, seriesUntil: day(54) });
  const after3 = await byId(solo.savedId);
  check("an edit cannot add a standalone event to a series", after3 && !("series" in after3),
    after3 ? `series=${after3.series}` : "not stored");
}

/* --------------------------------------- 4 · a duplicate leaves the series */
head("4 · A duplicate is a new standalone event");
{
  const dup = await eventRoutes.adminDuplicateEvent.run({ body: { id: runIds[0] }, session: sess(SUPER) });
  check("the duplicate saves", !!(dup && dup.ok), dup && dup.error);
  const copy = (await mine()).find((e) => e.id !== runIds[0] && String(e.name).includes("(copy)"));
  check("the copy carries neither the series id nor its end date",
    !!copy && !("series" in copy) && !("seriesUntil" in copy), copy ? `series=${copy.series}` : "copy not found");
}

/* ------------------------------------ 5 · an import preserves the pair */
head("5 · A spreadsheet import keeps membership, and the file gains no columns");
{
  const csv = await eventRoutes.adminEventsCsv.run({ body: {}, session: sess(SUPER) });
  check("the events file has no series column", !(csv.columns || []).includes("series") && !(csv.columns || []).includes("seriesUntil"),
    (csv.columns || []).join(","));
  const all = await readEvents();
  const lines = ["id,location"];
  for (const e of all) lines.push(`${e.id},${e.id === runIds[2] ? "Fictional Room 10" : (e.location || "")}`);
  const csvText = lines.join("\n");
  const prev = await eventRoutes.adminImportEvents.run({ body: { csv: csvText }, session: sess(SUPER) });
  check("the import previews before it applies", !!(prev && prev.ok && prev.applied === false), prev && prev.error);
  const named = ((prev.preview || {}).changed || []).find((c) => (c.fields || []).includes("location"));
  check("the preview names the one change the file makes", !!named, JSON.stringify((prev.preview || {}).changed || []));
  const stillOld = await byId(runIds[2]);
  check("a preview alone changes nothing on the stored record",
    stillOld && stillOld.location === "Fictional Room 9" && stillOld.series === SID);
  const imp1 = await eventRoutes.adminImportEvents.run({ body: { csv: csvText, apply: true }, session: sess(SUPER) });
  check("the confirmed import applies", !!(imp1 && imp1.ok && imp1.applied === true), imp1 && imp1.error);
  const after = await byId(runIds[2]);
  check("the imported row's own change landed", after && after.location === "Fictional Room 10", after && after.location);
  check("…and its series pair survived the import untouched", after && after.series === SID && after.seriesUntil === day(54),
    after ? `series=${after.series} until=${after.seriesUntil}` : "not stored");
}

/* ------------------------------------------ 6 · the payload carries it */
head("6 · The editor's payload carries the pair");
{
  const payload = await eventRoutes.events.run({ body: {}, session: sess(SUPER) });
  const entry = (payload.events || []).find((e) => e.id === runIds[0]);
  check("an admin's events payload shows the series and its end", !!entry && entry.series === SID && entry.seriesUntil === day(54));
  const memberPayload = await eventRoutes.events.run({ body: {}, session: sess(MEMBER) });
  const mEntry = (memberPayload.events || []).find((e) => e.id === runIds[0]);
  check("a member's payload carries them too — a grouping id and an end date, no personal data",
    !!mEntry && mEntry.series === SID && mEntry.seriesUntil === day(54));
}

/* --------------------------------------------- 7 · the two halves agree */
head("7 · The Mock and the page agree with the server");
{
  const mockPred = cut(appSrc, "var isSeriesIdM = function (v)", "};");
  check("the Mock's shape predicate is found in app.js", !!mockPred, "isSeriesIdM");
  const isSeriesIdM = mockPred ? new Function(mockPred.replace("var isSeriesIdM", "var f") + "\nreturn f;")() : null;
  const battery = [SID, "sr" + "a".repeat(8), "sr" + "a".repeat(24), "sr" + "a".repeat(7), "sr" + "a".repeat(25),
    "SR" + "a".repeat(10), "sr" + "A".repeat(10), "banana", "", " sr" + "a".repeat(10), null, undefined, 42, {}];
  check("the two predicates answer alike on every value tried",
    !!isSeriesIdM && battery.every((v) => isSeriesId(v) === isSeriesIdM(v)),
    battery.filter((v) => isSeriesIdM && isSeriesId(v) !== isSeriesIdM(v)).map(String).join(" | "));
  const mockRe = (appSrc.match(/isSeriesIdM = function \(v\) \{ return [^;]*\/(\^\[?[^/]*)\//) || [])[1];
  check("the Mock's pattern is the server's pattern, character for character",
    !!mockRe && mockRe === SERIES_ID_RE.source, `mock=${mockRe} server=${SERIES_ID_RE.source}`);
  check("the Mock carries an existing member's pair and ignores the incoming one",
    appSrc.includes("recEv.series = prev.series") && appSrc.includes("recEv.seriesUntil = prev.seriesUntil"));
  check("both halves strip the pair from a duplicate",
    appSrc.includes("delete copy.series;") && srvSrc.includes("delete copy.series;"));
  check("the server takes the pair only off a brand-new record",
    srvSrc.includes("if (!existing && isSeriesId(inc.series))"));
}
{
  const mintSrc = cut(pageSrc, "function mintSeriesId() {", "\n}");
  check("the page's series-id minter is found in events.js", !!mintSrc);
  const mint = mintSrc ? new Function(mintSrc + "\nreturn mintSeriesId;")() : null;
  const minted = mint ? Array.from({ length: 200 }, () => mint()) : [];
  check("every id the page mints is in the store's shape", minted.length === 200 && minted.every((v) => isSeriesId(v)),
    minted.filter((v) => !isSeriesId(v)).slice(0, 3).join(" | "));
  check("no two minted ids collide", new Set(minted).size === minted.length);
  /* The two finders sit far apart in the page file — the member finder with the id
     minter near the top, the target finder with the save code — so each is cut on its
     own and the pair is joined here; one cut from the first to the second would carry
     half the page with it. */
  const membersSrc = cut(pageSrc, "function seriesMembers(id) {",
    ".slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });\n}");
  const targetsSrc = cut(pageSrc, "function seriesScopeTargets(scope) {",
    "return scope === \"all\" || String(e.date) >= String(orig.date);\n  });\n}");
  const scopeSrc = membersSrc && targetsSrc ? membersSrc + "\n" + targetsSrc : null;
  check("the page's member and target finders are found in events.js", !!scopeSrc);
  if (scopeSrc) {
    const fake = [
      { id: "e3", series: SID, date: "2027-03-17" }, { id: "e1", series: SID, date: "2027-03-03" },
      { id: "e2", series: SID, date: "2027-03-10" }, { id: "e9", series: "sr" + "q1w2e3r4t5", date: "2027-03-10" },
      { id: "e0", date: "2027-03-03" }];
    const find = new Function("S", "WIZ", scopeSrc + "\nreturn { seriesMembers, seriesScopeTargets };");
    const both = find({ events: fake }, { orig: { id: "e2", series: SID, date: "2027-03-10" } });
    check("members come back in date order, and only members",
      JSON.stringify(both.seriesMembers(SID).map((e) => e.id)) === JSON.stringify(["e1", "e2", "e3"]),
      both.seriesMembers(SID).map((e) => e.id).join(","));
    check("no series id, no members", both.seriesMembers("").length === 0 && both.seriesMembers(null).length === 0);
    check("the following scope reaches later members, never earlier ones or the event itself",
      JSON.stringify(both.seriesScopeTargets("following").map((e) => e.id)) === JSON.stringify(["e3"]),
      both.seriesScopeTargets("following").map((e) => e.id).join(","));
    check("the all scope reaches every other member",
      JSON.stringify(both.seriesScopeTargets("all").map((e) => e.id)) === JSON.stringify(["e1", "e3"]),
      both.seriesScopeTargets("all").map((e) => e.id).join(","));
    check("the one scope reaches nothing", both.seriesScopeTargets("one").length === 0);
  }
  const fieldsSrc = cut(pageSrc, "var SERIES_PROP_FIELDS = [", "];");
  const FIELDS = fieldsSrc ? new Function(fieldsSrc + "\nreturn SERIES_PROP_FIELDS;")() : null;
  check("the fields a scoped save may carry are found", Array.isArray(FIELDS) && FIELDS.length > 0);
  check("a date can never travel in a scoped save — nor identity, rev, membership or status",
    !!FIELDS && !FIELDS.some((f) => ["date", "endDate", "id", "rev", "series", "seriesUntil", "status"].includes(f)),
    FIELDS ? FIELDS.join(",") : "not found");
}

console.log(`\n${"=".repeat(70)}\nRESULT ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
