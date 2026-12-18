/* Alumni (the owner, 9 October 2026): the public Alumni page, filterable by academic year, that "automatically
 * update[s] as the years go by", and its form for alumni who want to stay connected. Who may upload and see
 * the sign-ups, what the page shows and never shows, the year turning on 1 July, and testing mode.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, get, sessionFor, sql, setSettingRaw, personId } from "./helpers.mjs";
import { startYearOf, yearLabel, cleanRole, alumniColumns, alumniRows, alumniTemplate, ALUMNI_FIELDS } from "../site/shared/alumni.mjs";
import { parseTable, csvCell } from "../site/shared/roster-file.mjs";

let db, coord, supporter;
before(async () => {
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  coord = await sessionFor("morgan.lee@example.org");
  supporter = await sessionFor("alex.moreno@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const viaSql = { query: async (text, params) => ({ rows: await sql(text, params) }) };
const domain = () => import("../netlify/lib/domain/alumni.mjs");
const upload = async (rows) => {
  const p = await api("member.alumni.preview", { rows }, { cookie: coord });
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  return api("member.alumni.import", { rows, hash: p.hash }, { cookie: coord });
};
const publicPage = async () => (await get("/api/public/alumni")).json();

test("academic years are read from the ways a roster writes them, and a role loses its supporter ID", () => {
  for (const s of ["2019–2020", "2019-20", "2019/20", "2019", "2019–20 Cohort", " 2019 - 2020 "]) assert.equal(startYearOf(s), 2019, s);
  for (const s of ["2019–2021", "19-20", "Fall 2019", "", "2019-19"]) assert.equal(startYearOf(s), null, s);
  assert.equal(yearLabel(2019), "2019–20");
  assert.equal(yearLabel(2099), "2099–00");
  assert.equal(cleanRole("Student Supporter (SSID #30327) [2]"), "Student Supporter");
  assert.equal(cleanRole("Response Coordinator (#4501)"), "Response Coordinator");
  assert.equal(cleanRole("Associate Director (Training)"), "Associate Director (Training)");
  const t = parseTable(`${alumniTemplate()}Fictional Alum,Student Supporter,2019–20\r\n`);
  assert.deepEqual(t.headers, ALUMNI_FIELDS.map((f) => f.template));
  assert.deepEqual(alumniRows(t, alumniColumns(t.headers)), [{ line: 2, name: "Fictional Alum", role: "Student Supporter", year: "2019–20" }]);
  assert.equal(alumniColumns(["Name", "Email"]), null, "a year column is required");
});

test("only Membership uploads, hides and sees the sign-ups", async () => {
  for (const action of ["member.alumni", "member.alumni.preview", "member.alumni.import", "member.alumni.hide"]) {
    const r = await api(action, { rows: [{ name: "Fictional", year: "2019" }] }, { cookie: supporter });
    assert.equal(r.status, 403, action);
  }
  assert.equal((await api("member.alumni", {})).status, 401);
});

test("an upload: preview, then exactly what was previewed; problems named per row", async () => {
  const rows = [
    { line: 2, name: "Fictional Alum One", role: "Student Supporter (SSID #1234) [3]", year: "2017–2018" },
    { line: 3, name: "Fictional Alum Two", role: "", year: "2018-19" },
    { line: 4, name: "", role: "", year: "2018-19" },
    { line: 5, name: "Fictional Alum Three", role: "", year: "Spring" },
    { line: 6, name: "Fictional Alum Four", role: "", year: "2090-91" },
    { line: 7, name: "fictional alum one", role: "", year: "2017-18" },
  ];
  const p = await api("member.alumni.preview", { rows }, { cookie: coord });
  assert.deepEqual(p.counts, { add: 2, update: 0, same: 0, skip: 4 });
  assert.deepEqual(p.rows.map((r) => r.problems), [[], [], ["name_missing"], ["year_invalid"], ["year_future"], ["duplicate_row"]]);
  assert.equal(p.rows[0].role, "Student Supporter", "no supporter ID or reference mark is kept");
  const changed = rows.map((r, i) => (i === 1 ? { ...r, role: "Response Coordinator" } : r));
  const stale = await api("member.alumni.import", { rows: changed, hash: p.hash }, { cookie: coord });
  assert.equal(stale.code, "alumni.preview_stale");
  const r = await api("member.alumni.import", { rows, hash: p.hash }, { cookie: coord });
  assert.deepEqual([r.added, r.updated, r.skipped], [2, 0, 4]);
  assert.deepEqual((await sql(`SELECT name, role, start_year FROM alumni ORDER BY name`)).map((x) => [x.name, x.role, x.start_year]),
    [["Fictional Alum One", "Student Supporter", 2017], ["Fictional Alum Two", "", 2018]]);
  // Again: nothing new; a role given now updates the row.
  const again = await upload([{ name: "Fictional Alum Two", role: "Response Coordinator", year: "2018" }]);
  assert.deepEqual([again.added, again.updated], [0, 1]);
  assert.equal((await sql(`SELECT action FROM audit_log WHERE action = 'membership.alumni_import'`)).length, 2);
  assert.equal((await api("member.alumni.preview", { rows: [] }, { cookie: coord })).code, "alumni.empty");
});

test("the page: ended years only, newest first, a name and a role and nothing else; hidden people never", async () => {
  const page = await publicPage();
  assert.equal(page.ok, true);
  assert.deepEqual(page.years.map((y) => y.year), [2018, 2017]);
  assert.deepEqual(page.years[0].people, [{ name: "Fictional Alum Two", role: "Response Coordinator" }]);
  assert.equal(JSON.stringify(page).includes("@"), false, "no address of anyone");
  // The current year's supporters (the fixtures) are not alumni yet.
  assert.equal(JSON.stringify(page).includes("Alex Moreno"), false);
  const staff = await api("member.alumni", {}, { cookie: coord });
  const two = staff.people.find((p) => p.name === "Fictional Alum Two");
  assert.equal((await api("member.alumni.hide", { kind: "alumni", id: two.id, hidden: true }, { cookie: coord })).hidden, true);
  assert.deepEqual((await publicPage()).years.map((y) => y.year), [2017]);
  await api("member.alumni.hide", { kind: "alumni", id: two.id, hidden: false }, { cookie: coord });
  assert.deepEqual((await publicPage()).years.map((y) => y.year), [2018, 2017]);
  assert.equal((await api("member.alumni.hide", { kind: "alumni", id: "not-an-id", hidden: true }, { cookie: coord })).code, "alumni.not_found");
});

test("the year turns by itself: on 1 July a year's Active Student Supporters join the page, no upload", async () => {
  const { publicAlumni, currentStartYear } = await domain();
  const alex = await personId("alex.moreno@example.org");
  await sql(`INSERT INTO program_years (label, starts_at) VALUES ('2021-22', '2021-07-01T05:00:00Z'), ('2022-23', '2022-07-01T05:00:00Z') ON CONFLICT DO NOTHING`);
  await sql(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
             VALUES ($1, '2021-22', 'Returning', 'Active', 'Available', NOW()), ($1, '2022-23', 'Returning', 'Inactive', 'Available', NOW())`, [alex]);
  const before = await publicAlumni(viaSql, { now: new Date("2022-06-30T12:00:00-05:00") });
  assert.equal(before.current, 2021);
  assert.equal(before.years.some((y) => y.year === 2021), false, "2021–22 is still under way on 30 June 2022");
  const afterTurn = await publicAlumni(viaSql, { now: new Date("2022-07-01T12:00:00-05:00") });
  assert.equal(afterTurn.current, 2022);
  assert.deepEqual(afterTurn.years.find((y) => y.year === 2021).people, [{ name: "Alex Moreno", role: "" }]);
  assert.equal((await publicAlumni(viaSql, { now: new Date("2030-01-01T00:00:00Z") })).years.some((y) => y.year === 2022), false,
    "only years someone was Active");
  assert.equal(currentStartYear(new Date("2026-10-09T12:00:00Z")), 2026);
  // Membership can leave SPILL's own supporters off the page too.
  const staff = await api("member.alumni", {}, { cookie: coord });
  const own = staff.people.find((p) => p.kind === "person" && p.year === 2021);
  await api("member.alumni.hide", { kind: "person", id: own.id, hidden: true }, { cookie: coord });
  assert.equal((await publicAlumni(viaSql, { now: new Date("2030-01-01T00:00:00Z") })).years.some((y) => y.year === 2021), false);
});

test("the form: answers checked, the check required, one row per address, seen only by Membership", async () => {
  const bad = await api("alumni.signup", { name: "", email: "nope", years: "x".repeat(121) });
  assert.equal(bad.code, "form.invalid");
  assert.deepEqual(bad.errors.map((e) => e.code), ["alumni.name_missing", "alumni.email_invalid", "alumni.years_long"]);
  // The check is required (Turnstile, stubbed in tests: "fail" fails; without its secret nothing is accepted).
  assert.equal((await api("alumni.signup", { name: "Fictional Alum", email: "fictional.alum@example.org" })).code, "captcha.required");
  assert.equal((await api("alumni.signup", { name: "Fictional Alum", email: "fictional.alum@example.org", captchaToken: "fail" })).code, "captcha.failed");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni_signups`))[0].n, 0);
  const ok = await api("alumni.signup", { name: " Fictional  Alum ", email: "Fictional.Alum@Example.org", years: "2016–18", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  assert.deepEqual([ok.ok, ok.received], [true, true]);
  await api("alumni.signup", { name: "Fictional Alum", email: "fictional.alum@example.org", years: "2016–19", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  const staff = await api("member.alumni", {}, { cookie: coord });
  assert.deepEqual(staff.signups.map((x) => [x.name, x.email, x.years]), [["Fictional Alum", "fictional.alum@example.org", "2016–19"]]);
  assert.equal((await publicPage()).signups, undefined, "never on the page");
  assert.equal((await api("member.alumni", {}, { cookie: supporter })).status, 403);
});

test("testing mode: fictional alumni and sign-ups only while it is on, removed when it ends", async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  await upload([{ name: "Fictional Testing Alum", role: "", year: "2016-17" }]);
  const ok = await api("alumni.signup", { name: "Fictional Alum", email: "Fictional.Alum@example.org", years: "2016–18", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  assert.equal(ok.received, true, JSON.stringify(ok));
  await api("alumni.signup", { name: "Fictional Alum Again", email: "fictional.alum@example.org", years: "", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" });
  const staff = await api("member.alumni", {}, { cookie: coord });
  assert.deepEqual(staff.signups.map((s) => [s.name, s.email]), [["Fictional Alum Again", "fictional.alum@example.org"]]);
  const page = await publicPage();
  assert.equal(page.testing, true);
  assert.equal(page.captchaSiteKey, "test-site-key");
  // The public page never names a fictional alumnus, even while testing is on (test-marking
  // set, 28 November 2026): the page carries no mark, so a fictional name there reads as real.
  assert.equal(page.years.find((y) => y.year === 2016), undefined, "the fictional alum is not on the public page");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni WHERE is_test`))[0].n, 1);

  const { tx } = await import("../netlify/lib/db.mjs");
  await tx((t) => import("../netlify/lib/testing.mjs").then((m) => m.clearFictional(t)));
  await setSettingRaw("testing.enabled", false);
  process.env.SPILL_TESTING_ALLOWED = "";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni WHERE is_test`))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni_signups WHERE is_test`))[0].n, 0);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni_signups WHERE NOT is_test`))[0].n, 1, "the real sign-up stays");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM alumni WHERE NOT is_test`))[0].n, 2, "the real upload stays");
  assert.equal((await publicPage()).years.some((y) => y.year === 2016), false);
});

test("the sign-ups download never holds a formula: a cell a spreadsheet would run is kept as text", () => {
  for (const v of ["=HYPERLINK(\"https://attacker.example\",\"x\")", "+1+1", "-2+3", "@SUM(A1)", "\tx"]) assert.equal(csvCell(v).replace(/^"/, "")[0], "'", v);
  assert.equal(csvCell("Fictional Alum"), "Fictional Alum");
  assert.equal(csvCell("Kim, Fictional"), "\"Kim, Fictional\"");
  assert.equal(csvCell(null), "");
});

test("one network over its own limit never spends the site-wide allowance the form shares (security audit run 1)", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'alumni.%'`);
  const from = (ip) => ({ headers: { "x-nf-client-connection-ip": ip } });
  const codes = [];
  for (let i = 0; i < 40; i += 1) codes.push((await api("alumni.signup", { name: "Fictional Flood", email: "fictional.flood@example.org", captchaToken: "fail" }, from("192.0.2.1"))).code);
  assert.deepEqual([codes.filter((c) => c === "captcha.failed").length, codes.filter((c) => c === "rate.limited").length], [10, 30]);
  // None of the forty spent it: the ten its own limit let through failed the CAPTCHA, and the site-wide allowance counts
  // only requests that pass it (abuse audit, 25 October 2026; it counted those ten before).
  assert.equal((await sql(`SELECT COALESCE(SUM(count), 0)::int AS n FROM rate_buckets WHERE bucket = 'alumni.global:all'`))[0].n, 0, "nothing that failed the CAPTCHA");
  const other = await api("alumni.signup", { name: "Fictional Neighbour", email: "fictional.neighbour@example.org", captchaToken: "XXXX.DUMMY.TOKEN.XXXX" }, from("198.51.100.7"));
  assert.equal(other.ok, true, JSON.stringify(other));
  await sql(`DELETE FROM alumni_signups WHERE email = 'fictional.neighbour@example.org'`);
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'alumni.%'`);
});

test("Program Year: who will move to Alumni is this year's Active Student Supporters, the Alumni tab's own rows", async () => {
  const { leavingThisYear } = await domain();
  // Alex Moreno's rows from the year-turns test above: Active in 2021-22, Inactive in 2022-23,
  // and left off the page by Membership — still listed here, marked hidden, as on the Alumni tab.
  const june = await leavingThisYear(viaSql, { now: new Date("2022-06-30T12:00:00-05:00") });
  assert.ok(june.every((p) => p.kind === "person" && p.year === 2021), "only SPILL's own supporters, only the year under way");
  assert.deepEqual(june.filter((p) => p.name === "Alex Moreno").map((p) => p.hidden), [true]);
  const july = await leavingThisYear(viaSql, { now: new Date("2022-07-01T12:00:00-05:00") });
  assert.ok(july.every((p) => p.kind === "person" && p.year === 2022));
  assert.equal(july.some((p) => p.name === "Alex Moreno"), false, "Inactive in the new year, so not on its list");
  // The Program Year tab's action carries the same list.
  const r = await api("member.year", {}, { cookie: coord });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.ok(Array.isArray(r.leaving) && r.leaving.every((p) => p.kind === "person"), "uploaded alumni rows are not listed as moving");
});
