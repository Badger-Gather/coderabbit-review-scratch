/* ops/suite_alumni.mjs — THE ALUMNI HISTORY THE PUBLIC WEBSITE SHOWS, EDITED IN CONNECT.
 *
 * One record in the website's shape `bss.alumni-history/1`, kept as kv `public_alumni_history`, every save also kept
 * whole as kv `ver:alumni-history:<number>` (netlify/actions/public.mjs). Super admins only: no tickable permission.
 * This suite drives the real handlers through the function's entry point as fictional signed-in callers and the
 * website's signed call, then the Mock's twin cut from app.js, and proves:
 *   · tiers — a member, a director and a signed-out caller can neither read nor save it, and nothing is stored;
 *   · the website's rules — each record the website's validator refuses is refused here, naming the same place,
 *     and nothing changes; a saved record passes the website's own validator when that file is on this disk;
 *   · stale — a save against an older revision is refused with the current record, and two saves at once keep one;
 *   · history — each save is a new version, an earlier version is never rewritten, and a restore of the current
 *     record cannot make a number be taken twice;
 *   · the signed read — before the first save the website's empty history; after it, the record in the website's
 *     shape and nothing about who saved it; unsigned, exactly an unknown action;
 *   · the Mock — the same refusals in the same words, the same record and version shapes, positioned below the
 *     director line;
 *   · the sheet import — the Alumni editor's pure reading of a pasted or filed sheet (tabs or commas sniffed,
 *     headers matched loosely, titles merged per person, every bad row named with its reason, ids kept for the
 *     sections and people already listed), saved through the same action under the revision the preview was
 *     made from, and refused when that revision has moved on.
 *
 *   node ops/suite_alumni.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory Postgres (BSI_LOCAL_DB); no
 * network. Every person, group and address is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_alumni: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_alumni"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nAlumni history: super admins only, the website's rules, versions kept, the signed read — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet, kvSet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { signatureBase, canonicalJson } = await imp("netlify/lib/spill-service.mjs");
/* jsonb keeps an object's keys in its own order, so records are compared key-sorted. */
const eq = (a, b) => canonicalJson(a) === canonicalJson(b);
const api = await imp("netlify/functions/api.mjs");
const handler = api.default, ROUTES = api.ROUTES;

/* ---------------------------------------------------------------- callers */
const SUPER = "alm-super@example.org", SUPER2 = "alm-super2@example.org", DIR = "alm-director@example.org", MEM = "alm-member@example.org";
for (const [u, name, tier] of [[SUPER, "Sasha Fictional", "super"], [SUPER2, "Sky Fictional", "super"], [DIR, "Dana Fictional", "director"], [MEM, "Mika Fictional", "member"]])
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, TRUE, FALSE, '{}'::jsonb)`;
async function post(action, body = {}, cookie = "", headers = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status, _text: text }; } catch { return { ok: false, error: text, _status: res.status, _text: text }; }
}
const cookies = {};
for (const [u, t] of [[SUPER, "super"], [SUPER2, "super"], [DIR, "director"], [MEM, "member"]]) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${t} agrees to the notice`, false, agreed._text);
}
const as = (u) => (action, body) => post(action, body, cookies[u]);
const asSuper = as(SUPER), asSuper2 = as(SUPER2), asDir = as(DIR), asMem = as(MEM);
const anon = (action, body) => post(action, body, "");
const SESSION_END = "Your session ended. Sign in to continue.";
const DIRECTORS = "This page is for directors.";
const SUPER_ONLY = "This is a super admin job.";

const KEY_ID = "suite-alumni", SECRET = "suite-alumni-key-not-a-secret-anywhere-0001";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
async function signed(action, body = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json",
    "x-public-key-id": KEY_ID, "x-public-timestamp": ts, "x-public-nonce": n, "x-public-signature": sig }, body: raw }), {});
  return res.json();
}

/* The website's own validator, when the website's folder sits beside this repository. */
let website = null;
for (const cand of [path.resolve(ROOT, "..", "Public Website/site/src/shared/alumni-history.mjs"), path.resolve(ROOT, "../../..", "Public Website/site/src/shared/alumni-history.mjs")]) {
  if (!website && fs.existsSync(cand)) website = await import(url.pathToFileURL(cand).href);
}

/* ---------------------------------------------------------------- fixtures, all fictional */
const YEAR = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric" }).format(new Date()));
const GROUPS_A = [
  { id: "g-founders", heading: "Fictional Founding Board", organization: "BSS", people: [
    { id: "a-0001", name: "  Rowan Fictional ", years: "2019–2021", titles: ["Fictional Chair", "Fictional Chair", " Fictional Treasurer "] },
    { id: "a-0002", name: "Quinn Fictional", years: "2020", titles: [] }] },
  { id: "g-network", heading: "Fictional Network Leads", organization: "BSN", people: [
    { id: "a-0003", name: "Avery Fictional", years: `2022–${YEAR}`, titles: ["Fictional Lead"] }] },
];
const GROUPS_B = [GROUPS_A[1], { ...GROUPS_A[0], heading: "Fictional Founding Board, Renamed", people: [GROUPS_A[0].people[1]] }];
const with_ = (fn) => { const g = JSON.parse(JSON.stringify(GROUPS_A)); fn(g); return g; };
/* Each one a record the website's validator refuses, and the place it names. */
const BAD = [
  ["a group id with a space", with_((g) => { g[0].id = "g founders"; }), "group 1"],
  ["two groups with one id", with_((g) => { g[1].id = g[0].id; }), "group 2"],
  ["an organization other than BSS or BSN", with_((g) => { g[1].organization = "XYZ"; }), "group 2"],
  ["a heading over 100 characters", with_((g) => { g[0].heading = "H".repeat(101); }), "group 1"],
  ["a heading naming a future year", with_((g) => { g[0].heading = `Fictional Board ${YEAR + 1}`; }), "group 1"],
  ["a blank name", with_((g) => { g[0].people[1].name = "   "; }), "group 1, person 2"],
  ["a name with @", with_((g) => { g[0].people[0].name = "Rowan @ Fictional"; }), "group 1, person 1"],
  ["a title with a link", with_((g) => { g[1].people[0].titles = ["see https://example.org"]; }), "group 2, person 1"],
  ["a title with www.", with_((g) => { g[1].people[0].titles = ["www.example.org"]; }), "group 2, person 1"],
  ["a name with <", with_((g) => { g[1].people[0].name = "Avery <b>"; }), "group 2, person 1"],
  ["years with no four-digit year", with_((g) => { g[0].people[1].years = "Spring"; }), "group 1, person 2"],
  ["years after this year", with_((g) => { g[0].people[1].years = String(YEAR + 1); }), "group 1, person 2"],
  ["a title naming a future year", with_((g) => { g[0].people[0].titles = [`Fictional Chair ${YEAR + 2}`]; }), "group 1, person 1"],
  ["twenty-one titles", with_((g) => { g[0].people[0].titles = Array.from({ length: 21 }, (_, i) => `Fictional Title ${i}`); }), "group 1, person 1"],
  ["two people with one id", with_((g) => { g[1].people[0].id = "a-0001"; }), "group 2, person 1"],
  ["a person id over 80 characters", with_((g) => { g[0].people[0].id = "a".repeat(81); }), "group 1, person 1"],
  ["people that is not a list", with_((g) => { g[1].people = "Avery"; }), "group 2"],
  ["groups that is not a list", "nothing", "the list"],
];
const save = (caller, groups, expectedRevision) => caller("adminSaveAlumniHistory", { expectedRevision, groups });
const versionsKv = async () => (await sql`SELECT key, value, updated_at FROM kv WHERE key LIKE 'ver:alumni-history:%' ORDER BY key`);

/* ---------------------------------------------------------------- 1 · before the first save */
head("1 · Before the first save");
check("the three routes exist with the tiers the ruling sets: super, super, and the website's signed public read",
  ROUTES.adminAlumniHistory?.tier === "super" && ROUTES.adminSaveAlumniHistory?.tier === "super" && ROUTES.publicAlumniHistory?.tier === "public");
const empty = await signed("publicAlumniHistory");
check("the signed read is the website's empty history, { schema, groups: [] }", JSON.stringify(empty) === JSON.stringify({ ok: true, schema: "bss.alumni-history/1", groups: [] }), JSON.stringify(empty));
const read0 = await asSuper("adminAlumniHistory", {});
check("a super admin's read has no record, revision \"\", version 0 and no versions", read0.ok === true && read0.record === null && read0.revision === "" &&
  read0.version === 0 && Array.isArray(read0.versions) && read0.versions.length === 0, read0._text);

/* ---------------------------------------------------------------- 2 · tiers */
head("2 · Super admins only — no tickable line");
const r = [await asMem("adminAlumniHistory", {}), await asDir("adminAlumniHistory", {}), await anon("adminAlumniHistory", {})];
check("reading: a member is refused as directors-only, a director as super-only, signed out as a lost session",
  r[0].ok === false && r[0].error === DIRECTORS && r[1].ok === false && r[1].error === SUPER_ONLY && r[2].ok === false && r[2].error === SESSION_END, r.map((x) => x._text).join(" | "));
const w = [await save(asMem, GROUPS_A, ""), await save(asDir, GROUPS_A, ""), await anon("adminSaveAlumniHistory", { expectedRevision: "", groups: GROUPS_A })];
check("saving: the same three refusals, and nothing is stored", w[0].error === DIRECTORS && w[1].error === SUPER_ONLY && w[2].error === SESSION_END &&
  (await kvGet("public_alumni_history", null)) === null && (await versionsKv()).length === 0, w.map((x) => x._text).join(" | "));
const { actionsFor, GRANTS } = await imp("netlify/lib/grants.mjs");
const { PUBLIC_SITE_CAPS } = await imp("netlify/actions/publicsite.mjs");
const granted = [...actionsFor(GRANTS.map((g) => g.id))].filter((a) => /alumni/i.test(a));
const caps = PUBLIC_SITE_CAPS.filter((c) => /alumni/i.test(JSON.stringify(c)));
check("no Connect permission and no website permission a person can be ticked for names alumni", granted.length === 0 && caps.length === 0, JSON.stringify({ granted, caps }));

/* ---------------------------------------------------------------- 3 · the website's rules */
head("3 · The website's rules, on save");
for (const [what, groups, at] of BAD) {
  const res = await save(asSuper, groups, "");
  const theirs = website ? (() => { try { website.publicHistory({ schema: "bss.alumni-history/1", approved: true, asOf: `${YEAR}-01-01`, revision: "r1", groups }); return "accepted"; } catch (e) { return e.at; } })() : null;
  check(`refused, naming ${at}: ${what}${website ? " (the website's validator refuses it too)" : ""}`, res.ok === false && res.at === at &&
    res.error.includes(`Check ${at}:`) && (!website || (theirs !== "accepted" && String(theirs).replace("row", "person").replace(/^source$/, "the list") === at)), `${res._text} · website: ${theirs}`);
}
check("…and none of them stored anything", (await kvGet("public_alumni_history", null)) === null && (await versionsKv()).length === 0);

/* ---------------------------------------------------------------- 4 · the first save and the signed read */
head("4 · The first save, and what the website reads");
const s1 = await save(asSuper, GROUPS_A, "");
check("a super admin's first save is version 1 with a revision the website accepts as an id", s1.ok === true && s1.version === 1 &&
  /^v1-[0-9a-f]{12}$/.test(s1.revision) && s1.record.revision === s1.revision && s1.versions.length === 1, s1._text);
check("the stored names, years and titles are trimmed and repeated titles kept once, as the website shows them",
  s1.record.groups[0].people[0].name === "Rowan Fictional" && JSON.stringify(s1.record.groups[0].people[0].titles) === '["Fictional Chair","Fictional Treasurer"]');
const pub1 = await signed("publicAlumniHistory");
check("the next signed read is the record in the website's shape, keys exactly ok, schema, approved, asOf, revision, groups",
  JSON.stringify(Object.keys(pub1).sort()) === JSON.stringify(["approved", "asOf", "groups", "ok", "revision", "schema"]) && pub1.approved === true &&
  pub1.revision === s1.revision && eq(pub1.groups, s1.record.groups) && /^\d{4}-\d{2}-\d{2}$/.test(pub1.asOf), JSON.stringify(pub1).slice(0, 300));
check("nothing about who saved it or its number crosses", !JSON.stringify(pub1).includes(SUPER) && !("version" in pub1) && !("savedBy" in pub1));
if (website) {
  let out = null, err = "";
  try { out = website.publicHistory(pub1); } catch (e) { err = e.at || e.message; }
  check("the website's own validator accepts the signed read unchanged", !!out && eq(out.groups, pub1.groups), err || JSON.stringify([out && out.groups, pub1.groups]));
} else console.log("  note  the website's validator is not on this disk; section 3 compared against the table above only");
const log1 = await sql`SELECT actor, label, summary FROM edits WHERE action = 'adminSaveAlumniHistory'`;
check("the save is in the edit log under its label", log1.length === 1 && log1[0].actor === SUPER && log1[0].label === "Alumni history on the public website" &&
  log1[0].summary === "Alumni history saved as version 1.", JSON.stringify(log1));

/* ---------------------------------------------------------------- 5 · stale saves */
head("5 · A save against an older revision");
const v1Kv = (await versionsKv())[0];
const s2 = await save(asSuper2, GROUPS_B, s1.revision);
check("another super admin saves version 2 against version 1's revision", s2.ok === true && s2.version === 2 && s2.revision !== s1.revision, s2._text);
const stale = await save(asSuper, GROUPS_A, s1.revision);
check("the first super admin's save against version 1 is refused with the current record", stale.ok === false && /Somebody else changed it/.test(stale.error) &&
  stale.revision === s2.revision && stale.record && eq(stale.record.groups, s2.record.groups), stale._text.slice(0, 300));
const missing = await asSuper("adminSaveAlumniHistory", { groups: GROUPS_A });
check("a save that names no revision is refused the same way", missing.ok === false && missing.revision === s2.revision);
check("…and neither changed the record or kept a version", (await kvGet("public_alumni_history")).revision === s2.revision && (await versionsKv()).length === 2);
const raced = await Promise.all([save(asSuper, GROUPS_A, s2.revision), save(asSuper2, GROUPS_A, s2.revision)]);
check("two saves at once against one revision: exactly one is kept, the other refused with the current record",
  raced.filter((x) => x.ok).length === 1 && raced.filter((x) => !x.ok && /Somebody else/.test(x.error)).length === 1 && (await versionsKv()).length === 3, raced.map((x) => x._text.slice(0, 120)).join(" | "));

/* ---------------------------------------------------------------- 6 · history */
head("6 · Every version kept, none rewritten");
const kv3 = await versionsKv();
check("versions 1, 2 and 3 are kept whole, and version 1 is unchanged byte for byte", kv3.map((x) => x.value.version).join() === "1,2,3" &&
  eq(kv3[0].value, v1Kv.value) && String(kv3[0].updated_at) === String(v1Kv.updated_at) && kv3.every((x) => x.key.startsWith("ver:")));
const read3 = await asSuper("adminAlumniHistory", {});
check("the editor's read lists them newest first, with who saved each and how many people", read3.versions.map((v) => v.version).join() === "3,2,1" &&
  read3.versions[2].savedBy === SUPER && read3.versions[1].savedBy === SUPER2 && read3.versions[2].people === 3 && read3.versions[1].people === 2);
const earlier = await asSuper("adminAlumniHistory", { version: 1 });
check("an earlier version can be opened whole", earlier.ok === true && earlier.earlier.revision === s1.revision && eq(earlier.earlier.groups, s1.record.groups));
const nope = await asSuper("adminAlumniHistory", { version: 99 });
check("a version that does not exist is refused", nope.ok === false && /not in the alumni history/.test(nope.error));
const back = await save(asSuper, earlier.earlier.groups, read3.revision);
check("using version 1 again is a new version 4 with version 1's people", back.ok === true && back.version === 4 && eq(back.record.groups, s1.record.groups));
/* A restore puts back an older current record and leaves `ver:` alone; the next number must still be new. */
await kvSet("public_alumni_history", s1.record);
const afterRestore = await save(asSuper, GROUPS_B, s1.revision);
const kv5 = await versionsKv();
check("after a restore to version 1, the next save is version 5 and versions 2 to 4 are untouched", afterRestore.ok === true && afterRestore.version === 5 &&
  kv5.length === 5 && eq(kv5.slice(0, 4).map((x) => x.value), [...kv3.map((x) => x.value), back.record]), afterRestore._text.slice(0, 200));
const pub5 = await signed("publicAlumniHistory");
check("the signed read follows to version 5", pub5.revision === afterRestore.revision && eq(pub5.groups, afterRestore.record.groups));

/* ---------------------------------------------------------------- 7 · unsigned */
head("7 · The website's read unsigned answers like an unknown action");
const unknown = await post("noSuchActionAnywhere", {});
const unsigned = await post("publicAlumniHistory", {});
const asMember = await asMem("publicAlumniHistory", {});
check("unsigned publicAlumniHistory answers exactly as an action that does not exist", unsigned._status === unknown._status && unsigned._text === unknown._text, unsigned._text);
check("…and so it does for a signed-in member's browser", asMember._status === unknown._status && asMember._text === unknown._text);
/* The router's own signature check stands in front of the handler; this proves the handler's lock without it. */
const direct = await ROUTES.publicAlumniHistory.run({ body: {}, rawBody: '{"action":"publicAlumniHistory"}',
  req: new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json" }, body: '{"action":"publicAlumniHistory"}' }) });
check("the handler itself, called with no signature, answers \"Unknown action.\" and no record", JSON.stringify(direct) === JSON.stringify({ ok: false, error: "Unknown action." }), JSON.stringify(direct).slice(0, 200));

/* ---------------------------------------------------------------- 8 · the Mock */
head("8 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const GATE = '      if (!rec.admin) return done({ ok: false, error: fmt("srv:general:this-page-is-for-directors", "This page is for directors.") });';
const A = appSrc.indexOf('      if (action === "adminAlumniHistory" && !((rec.tier'); // recalibrated at the Connect pass merge, 15 Nov 2026: the Web Admin tier build rewrote the Mock's gate line to admit super || webadmin
const B = appSrc.indexOf("      /* ------------------------------------------------- WHO MAY DO WHAT ON THE WEBSITE", A);
const gateAt = appSrc.indexOf(GATE);
check("the Mock's alumni block is found, below the director line", A !== -1 && B > A && gateAt !== -1 && gateAt < A);
const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const copy = (v) => JSON.parse(JSON.stringify(v));
const dispatch = new Function("fmt", "store", "put", "action", "p", "s", "rec", "u", "done", GATE + "\n" + appSrc.slice(A, B) + "\nreturn done({ ok: false, error: 'not cut' });");
let mockState = { users: { [SUPER]: { tier: "super", admin: true }, [SUPER2]: { tier: "super", admin: true }, [DIR]: { tier: "director", admin: true }, [MEM]: { tier: "member" } } };
const mock = (u) => (action, p) => new Promise((resolve) => {
  const s = copy(mockState);
  dispatch(fmt, () => copy(mockState), (next) => { mockState = copy(next); }, action, copy(p), s, s.users[u], u, resolve);
});
const msave = (u, groups, expectedRevision) => mock(u)("adminSaveAlumniHistory", { expectedRevision, groups });
const m0 = await mock(SUPER)("adminAlumniHistory", {});
check("Mock: the empty read has the server's keys and values", JSON.stringify(m0) === JSON.stringify({ ok: true, record: null, revision: "", version: 0, versions: [] }), JSON.stringify(m0));
const mr = [await mock(MEM)("adminAlumniHistory", {}), await mock(DIR)("adminAlumniHistory", {}), await msave(MEM, GROUPS_A, ""), await msave(DIR, GROUPS_A, "")];
check("Mock: a member is refused as directors-only and a director as super-only, reading and saving, with nothing stored",
  mr[0].error === DIRECTORS && mr[1].error === SUPER_ONLY && mr[2].error === DIRECTORS && mr[3].error === SUPER_ONLY && !mockState.public_alumni_history, JSON.stringify(mr));
let same = 0;
const differs = [];
for (const [what, groups] of BAD) {
  const a = await save(asSuper, groups, (await kvGet("public_alumni_history")).revision), b = await msave(SUPER, groups, "");
  if (a.ok === false && b.ok === false && a.at === b.at && a.error === b.error) same++; else differs.push(`${what}: ${a._text} vs ${JSON.stringify(b)}`);
}
check(`Mock: each of the ${BAD.length} refused records is refused naming the same place in the same words`, same === BAD.length && !mockState.public_alumni_history, differs.join("\n         "));
const m1 = await msave(SUPER, GROUPS_A, "");
const keys = (o) => JSON.stringify(Object.keys(o).filter((k) => k !== "_log" && k !== "_status" && k !== "_text").sort());
check("Mock: the first save is version 1 with the server's answer, record and version-summary shapes", m1.ok === true && m1.version === 1 && /^v1-[0-9a-f]{12}$/.test(m1.revision) &&
  keys(m1) === keys(s1) && keys(m1.record) === keys(s1.record) && keys(m1.versions[0]) === keys(s1.versions[0]) && eq(m1.record.groups, s1.record.groups), [keys(m1), keys(s1), keys(m1.record), keys(s1.record), keys(m1.versions[0]), keys(s1.versions[0])].join(" "));
check("Mock: its edit-log entry reads as the server's", m1._log && m1._log.summary === "Alumni history saved as version 1." && m1._log.target === "public_alumni_history");
const m2 = await msave(SUPER2, GROUPS_B, m1.revision);
const mstale = await msave(SUPER, GROUPS_A, m1.revision);
check("Mock: a save against an older revision is refused in the server's words with the current record", m2.ok === true && mstale.ok === false && mstale.error === stale.error &&
  mstale.revision === m2.revision && eq(mstale.record.groups, m2.record.groups), JSON.stringify(mstale).slice(0, 300));
const m3 = await msave(SUPER, GROUPS_A, m2.revision);
check("Mock: versions 1, 2, 3 kept and version 1 unchanged", m3.ok === true && mockState.alumniVersions.map((v) => v.version).join() === "1,2,3" &&
  JSON.stringify(mockState.alumniVersions[0]) === JSON.stringify(m1.record) && m3.versions.map((v) => v.version).join() === "3,2,1");
const mEarlier = await mock(SUPER)("adminAlumniHistory", { version: 1 }), mNope = await mock(SUPER)("adminAlumniHistory", { version: 99 });
check("Mock: an earlier version opens whole, and a missing one is refused in the server's words", mEarlier.ok === true && mEarlier.earlier.revision === m1.revision &&
  mNope.ok === false && mNope.error === nope.error);
mockState.public_alumni_history = copy(m1.record);
const mRestore = await msave(SUPER, GROUPS_B, m1.revision);
check("Mock: after the current record goes back to version 1, the next save is version 4", mRestore.ok === true && mRestore.version === 4);

/* ---------------------------------------------------------------- 9 · the sheet import */
head("9 · The sheet import: the editor's reading of a sheet, and its save");
const iA = appSrc.indexOf("/* ALUMNI-IMPORT:BEGIN */"), iB = appSrc.indexOf("/* ALUMNI-IMPORT:END */");
check("the import block is found in app.js", iA !== -1 && iB > iA);
const impBlock = appSrc.slice(iA + "/* ALUMNI-IMPORT:BEGIN */".length, iB);
const { almImportBuild, almImportDelimiter } = new Function("edb", "edf", impBlock + "\nreturn { almImportBuild, almImportDelimiter };")((k, tpl) => tpl, fmt);
const makeMint = () => { let n = 0; return (p) => p + "-t" + (++n); };
const shape = (groups) => groups.map((g) => ({ heading: g.heading, organization: g.organization, people: g.people.map((p) => ({ name: p.name, years: p.years, titles: p.titles })) }));
check("the separator is sniffed: tabs for a spreadsheet copy, commas for a CSV file, and a tab inside quotes does not turn a comma file",
  almImportDelimiter("Section\tName\nFictional Board\tJo Fictional") === "\t" &&
  almImportDelimiter('Section,Name\n"Fictional\tBoard",Jo Fictional') === ",");
const nowRead = await asSuper("adminAlumniHistory", {});
const NOW = nowRead.record.groups;
/* A TSV sheet with a header and an Organization column: one title per row merges, in order. */
const T1 = almImportBuild([
  "Section\tName\tYears\tTitles\tOrganization",
  "Fictional Founding Board\tRowan Fictional\t2019–2021\tFictional Chair\tBSS",
  "Fictional Founding Board\tRowan Fictional\t2019–2021\tFictional Treasurer\tBSS",
  "Fictional Founding Board\tQuinn Fictional\t2020\t\tBSS",
  `Fictional Network Leads\tAvery Fictional\t2022–${YEAR}\tFictional Lead\tBSN`,
].join("\n"), NOW, makeMint(), YEAR);
check("TSV with a header: two rows for one person merge their titles in order, and the counts are the preview's",
  T1.errors.length === 0 && T1.headerFound === true && T1.people === 3 && T1.sections.length === 2 &&
  JSON.stringify(T1.groups[0].people[0].titles) === '["Fictional Chair","Fictional Treasurer"]' && T1.groups[0].people[1].titles.length === 0, JSON.stringify(T1).slice(0, 300));
check("a section new to the list is minted an id; a section already listed keeps its group's id, and its person keeps theirs",
  T1.groups[0].id === "g-t1" && T1.groups[1].id === "g-network" && T1.groups[1].people[0].id === "a-0003", JSON.stringify(T1.groups.map((g) => [g.id, g.people.map((p) => p.id)])));
/* A CSV sheet under other header words: a quoted title with a comma is one title, ";" separates titles. */
const T2 = almImportBuild([
  "Group,Name,Year,Role",
  'Fictional Board,Jo Fictional,2023–2024,"Outreach Director, Spring Comms Director"',
  "Fictional Board,Sam Fictional,2024,Chair; Treasurer",
  'Fictional Board,Ana Fictional,2024,"Notes\twith a tab"',
].join("\n"), [], makeMint(), YEAR);
check("CSV with Group/Year/Role headers: a quoted comma stays inside its title, a semicolon separates titles, a quoted tab stays in its cell, and no Organization column means the heading rule (BSS)",
  T2.errors.length === 0 && T2.groups[0].organization === "BSS" &&
  JSON.stringify(T2.groups[0].people[0].titles) === '["Outreach Director, Spring Comms Director"]' &&
  JSON.stringify(T2.groups[0].people[1].titles) === '["Chair","Treasurer"]' &&
  JSON.stringify(T2.groups[0].people[2].titles) === '["Notes\\twith a tab"]', JSON.stringify(T2).slice(0, 300));
/* No header row: the first four columns in order. */
const T3 = almImportBuild("Fictional Board\tJo Fictional\t2023–2024\tChair\nFictional Board\tJo Fictional\t2023–2024\tTreasurer", [], makeMint(), YEAR);
check("a sheet with no header row is read in the order Section, Name, Years, Titles, and the preview can say so",
  T3.errors.length === 0 && T3.headerFound === false && T3.groups[0].people.length === 1 && T3.groups[0].people[0].titles.join() === "Chair,Treasurer", JSON.stringify(T3).slice(0, 200));
/* Every bad row named, with its reason; nothing about a dirty sheet is fit to save. */
const T4 = almImportBuild([
  "Section,Name,Years,Titles,Organization",
  ",Ghost Fictional,2020,,BSS",
  "Fictional Board,,2020,,BSS",
  "Fictional Board,Jo Fictional,Spring,,BSS",
  `Fictional Board,Jo Fictional,${YEAR + 1},,BSS`,
  "Fictional Board,Avery @ Fictional,2020,,BSS",
  "Fictional Board,Jo Fictional,2020,see https://example.org,BSS",
  "Fictional Board,Jo Fictional,2020,Chair,BSS,Extra",
  `Fictional Board,Multi Fictional,2020,${Array.from({ length: 20 }, (_, i) => `Fictional Title ${i + 1}`).join("; ")},BSS`,
  "Fictional Board,Multi Fictional,2020,One More Title,BSS",
].join("\n"), [], makeMint(), YEAR);
check("each bad row is named by its row number: blank section, blank name, years with no four-digit year, a future year, a name with @, a title with a link, a row wider than the sheet, and a merge past twenty titles",
  JSON.stringify(T4.errors.map((e) => e.row)) === "[2,3,4,5,6,7,8,10]" &&
  T4.errors[0].text.includes("section is blank") && T4.errors[2].text.includes("no four-digit year") && T4.errors[3].text.includes(`after ${YEAR}`) &&
  T4.errors[6].text.includes("more columns") && T4.errors[7].text.includes("more than 20 titles"), JSON.stringify(T4.errors));
const T5 = almImportBuild('"Fictional Board,Jo Fictional', [], makeMint(), YEAR);
check("a quotation mark left open makes the sheet unreadable, not half-read", typeof T5.fatal === "string" && T5.fatal.length > 0 && T5.groups.length === 0);
const T6 = almImportBuild("  \n ", [], makeMint(), YEAR);
check("an empty sheet is one sheet-level error and no groups", T6.errors.length === 1 && T6.errors[0].row === 0 && T6.groups.length === 0);
/* Organizations: the heading rule, the listed group kept, a clash and a word that is neither. */
const T7 = almImportBuild("Badger Support Network Fictional Alumni\tJo Fictional\t2020\t\nFictional Network Leads\tAvery Fictional\t2022–" + YEAR + "\tFictional Lead", NOW, makeMint(), YEAR);
check("with no Organization column, a heading naming Badger Support Network reads BSN, and a section already listed keeps its group's organization and id",
  T7.errors.length === 0 && T7.groups[0].organization === "BSN" && T7.groups[1].organization === "BSN" && T7.groups[1].id === "g-network", JSON.stringify(T7.groups.map((g) => [g.heading, g.organization, g.id])));
const T8 = almImportBuild("Section,Name,Years,Titles,Organization\nFictional Board,Jo Fictional,2020,Chair,BSS\nFictional Board,Sam Fictional,2020,Chair,BSN", [], makeMint(), YEAR);
check("two different organizations for one section is a row error on the second", T8.errors.length === 1 && T8.errors[0].row === 3 && T8.errors[0].text.includes("already given the organization BSS"), JSON.stringify(T8.errors));
const T9 = almImportBuild("Section,Name,Years,Titles,Organization\nFictional Board,Jo Fictional,2020,Chair,XYZ", [], makeMint(), YEAR);
check("an organization that is neither BSS nor BSN is a row error", T9.errors.length === 1 && T9.errors[0].row === 2 && T9.errors[0].text.includes("must be BSS or BSN"), JSON.stringify(T9.errors));
/* The round trip: a fictional record with the prepared record's hard shapes — one name twice in
   one section with no titles, a title with no space in it, a title holding a comma — goes to a
   sheet, comes back unchanged, saves through the real action, and reads back unchanged. */
const RT_EXPECT = [
  { heading: "Fictional Facilitators 2024–2025", organization: "BSN", people: [
    { name: "Lily Fictional", years: "2024–2025", titles: [] },
    { name: "Lily Fictional", years: "2024–2025", titles: [] },
    { name: "Sofi Fictional", years: "2024–2025", titles: ["Fictional ProgrammingCoordinator"] },
    { name: "Josie Fictional", years: "2024–2025", titles: ["Outreach Director, Spring Comms Director"] }] },
  { heading: "Fictional Board 2025–2026", organization: "BSS", people: [
    { name: "Ana Fictional", years: "2025–2026", titles: ["Fictional Chair", "Fictional Treasurer"] }] },
];
const RT_SHEET = [
  "Section\tName\tYears\tTitles\tOrganization",
  "Fictional Facilitators 2024–2025\tLily Fictional\t2024–2025\t\tBSN",
  "Fictional Facilitators 2024–2025\tLily Fictional\t2024–2025\t\tBSN",
  "Fictional Facilitators 2024–2025\tSofi Fictional\t2024–2025\tFictional ProgrammingCoordinator\tBSN",
  "Fictional Facilitators 2024–2025\tJosie Fictional\t2024–2025\tOutreach Director, Spring Comms Director\tBSN",
  "Fictional Board 2025–2026\tAna Fictional\t2025–2026\tFictional Chair; Fictional Treasurer\tBSS",
].join("\n");
const RT1 = almImportBuild(RT_SHEET, [], makeMint(), YEAR);
check("the round-trip sheet builds the record unchanged: both entries under the repeated name survive, and every years string keeps its en dash",
  RT1.errors.length === 0 && eq(shape(RT1.groups), RT_EXPECT), JSON.stringify(shape(RT1.groups)));
const revBefore = (await asSuper("adminAlumniHistory", {})).revision;
const rtSave = await save(asSuper, RT1.groups, revBefore);
check("the built groups save through the real action, as a new version", rtSave.ok === true && rtSave.revision !== revBefore, rtSave._text);
const readBack = await asSuper("adminAlumniHistory", {});
check("the saved record reads back unchanged, with ids the website accepts and none repeated",
  eq(shape(readBack.record.groups), RT_EXPECT) && readBack.record.groups.every((g) => /^[A-Za-z0-9_-]{1,80}$/.test(g.id) && g.people.every((p) => /^[A-Za-z0-9_-]{1,80}$/.test(p.id))) &&
  new Set(readBack.record.groups.flatMap((g) => [g.id, ...g.people.map((p) => p.id)])).size === 7, JSON.stringify(readBack.record.groups).slice(0, 300));
if (website) {
  const pub = await signed("publicAlumniHistory");
  let out = null, err = "";
  try { out = website.publicHistory(pub); } catch (e) { err = e.at || e.message; }
  check("the website's own validator accepts the imported record unchanged", !!out && eq(shape(out.groups), RT_EXPECT), err);
}
const rtStale = await save(asSuper, RT1.groups, revBefore);
check("the import's save under the revision from before another save is refused as stale, with the current record",
  rtStale.ok === false && /Somebody else changed it/.test(rtStale.error) && rtStale.revision === rtSave.revision, rtStale._text.slice(0, 200));
const RT2 = almImportBuild(RT_SHEET, readBack.record.groups, makeMint(), YEAR);
check("building the same sheet over the saved record keeps every group and person id",
  JSON.stringify(RT2.groups.map((g) => [g.id, g.people.map((p) => p.id)])) === JSON.stringify(readBack.record.groups.map((g) => [g.id, g.people.map((p) => p.id)])), JSON.stringify(RT2.groups.map((g) => g.id)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
