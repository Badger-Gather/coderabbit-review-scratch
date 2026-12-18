/* Roster upload (People › Membership): Student Supporters added from a spreadsheet. Who may, what each
 * row does, what is never overwritten, testing mode, and the intranet linking the people it adds. A
 * roster that gives statuses gives every row one; only a roster with none makes everyone Active.
 * Fictional people only: example.org, or obviously fictional local parts on the two allowed domains. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, sql, setSettingRaw } from "./helpers.mjs";
import { parseTable, guessColumns, rosterRows, rosterTemplate, ROSTER_FIELDS, TEMPLATE_FILE, MAX_ROWS } from "../site/shared/roster-file.mjs";

let db;
let coord;
before(async () => {
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  coord = await sessionFor("morgan.lee@example.org");
});
after(async () => { await db.close(); await closeAdmin(); });

const preview = (rows, cookie = coord) => api("member.roster.preview", { rows }, { cookie });
const upload = async (rows, reason = "Fall roster.") => {
  const p = await preview(rows);
  assert.equal(p.ok, true, JSON.stringify(p).slice(0, 300));
  return api("member.roster.import", { rows, hash: p.hash, reason, confirmed: true }, { cookie: coord });
};
const person = async (email) => (await sql(`SELECT * FROM people WHERE lower(email) = $1`, [email]))[0];
const supporter = async (id) => (await sql(`SELECT * FROM supporters WHERE person_id = $1`, [id]))[0];
const year = async (id) => (await sql(`SELECT * FROM supporter_years WHERE person_id = $1`, [id]))[0];
const queued = async () => Number((await sql(`SELECT COUNT(*) AS n FROM outbound_messages`))[0].n);
async function testing(on) {
  process.env.SPILL_TESTING_ALLOWED = on ? "1" : "";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", on);
  // As loading test data does, except the uploader, who stays a real coordinator through the whole test.
  if (on) await sql(`UPDATE people SET account_kind = 'fixture' WHERE intranet_subject LIKE 'sub_fx_%' AND intranet_subject <> 'sub_fx_morgan'`);
}

test("a roster file: CSV or pasted cells, quotes, a byte-order mark, Windows line ends and empty rows; columns guessed from the header", () => {
  const csv = "﻿First Name,Last Name,UW Email Address,SSID,Status\r\n\"Rivera, Alex\",Q,a@example.org,1234,Active\r\n\r\nSam,\"O\"\"Neil\",s@example.org,,\"Renewal\nRequired\"\r\n";
  const t = parseTable(csv);
  assert.deepEqual(t.headers, ["First Name", "Last Name", "UW Email Address", "SSID", "Status"]);
  assert.deepEqual(t.rows.map((r) => r.line), [2, 4], "spreadsheet row numbers, empty rows counted");
  const cols = guessColumns(t);
  assert.deepEqual(cols, { name: 0, lastName: 1, email: 2, ssid: 3, status: 4, stage: null, availability: null, participation: null, startDate: null });
  const rows = rosterRows(t, cols);
  assert.equal(rows[0].name, "Rivera, Alex Q");
  assert.equal(rows[1].name, "Sam O\"Neil");
  assert.equal(rows[1].status, "Renewal\nRequired");
  // Cells pasted from a spreadsheet are tab-separated; a full-name column takes no last name.
  const tsv = parseTable("Name\tLast name\tEmail\nJo Lee\tLee\tjo@example.org\n");
  assert.deepEqual([guessColumns(tsv).name, guessColumns(tsv).lastName, guessColumns(tsv).email], [0, null, 2]);
  // No header row: the column of addresses is the email.
  const bare = parseTable("Jo Lee,jo@example.org\nAl B,al@example.org");
  assert.equal(bare.headerless, true);
  assert.deepEqual([bare.rows.length, guessColumns(bare).name, guessColumns(bare).email], [2, 0, 1]);
  assert.deepEqual(parseTable(" \n \n"), { headers: [], rows: [], headerless: false, headerLine: 0 });
  assert.equal(MAX_ROWS, 500);
});

test("the template is a header row whose every column is read back into its field", () => {
  const filled = parseTable(`${rosterTemplate()}Fictional Template One,fictional.template.one@wisc.edu,#4501,Active,Available,Returning,2025-09-02\r\n`);
  const named = ROSTER_FIELDS.filter((f) => f.template);
  assert.deepEqual(filled.headers, named.map((f) => f.template));
  const cols = guessColumns(filled);
  for (const [i, f] of named.entries()) assert.equal(cols[f.id], i, f.id);
  assert.deepEqual([cols.lastName, cols.stage], [null, null], "a full name is one column; a new roster gives a status");
  assert.deepEqual(rosterRows(filled, cols)[0], { line: 2, name: "Fictional Template One", email: "fictional.template.one@wisc.edu", ssid: "#4501",
    status: "Active", stage: "", availability: "Available", participation: "Returning", startDate: "2025-09-02" });
  assert.equal(parseTable(rosterTemplate()).rows.length, 0, "no example rows to upload by mistake");
  assert.ok(rosterTemplate().startsWith("\ufeff"), "a byte-order mark, so a spreadsheet opens it as UTF-8");
  assert.equal(TEMPLATE_FILE, "spill-roster-template.csv");
});

test("only the Membership Coordinator's role (and a master admin) can upload a roster", async () => {
  const rows = [{ line: 2, name: "Fictional Roster Nobody", email: "fictional.roster.nobody@wisc.edu" }];
  for (const email of ["jordan.rivera@example.org", "casey.kim@example.org", "taylor.brooks@example.org", "alex.moreno@example.org"]) {
    const ck = await sessionFor(email);
    assert.equal((await preview(rows, ck)).code, "perm.denied", email);
    assert.equal((await api("member.roster.import", { rows, hash: "x", reason: "x", confirmed: true }, { cookie: ck })).code, "perm.denied", email);
  }
  assert.equal((await preview(rows)).ok, true);
});

test("a new person is recorded waiting for their intranet account: an SSID, this year's status, no access, no email", async () => {
  const before = await queued();
  const rows = [
    { line: 2, name: "Fictional Roster One", email: "Fictional.Roster.One@wisc.edu", status: "active", startDate: "9/2/2025" },
    { line: 3, name: "Fictional Roster Two", email: "fictional.roster.two@badgersupports.org", ssid: "1500", status: "Renewal Required", availability: "Available" },
    { line: 4, name: "Alex Moreno", email: "alex.moreno@example.org", status: "Active" },
    { line: 5, name: "Elsewhere", email: "fictional.roster@gmail.com", status: "Active" },
    { line: 6, name: "", email: "fictional.roster.noname@wisc.edu", status: "Active" },
  ];
  const p = await preview(rows);
  assert.deepEqual(p.counts, { add: 2, update: 0, same: 0, skip: 3, newSsids: 1, active: 1, grandfathered: 1, applications: 0 });
  const by = Object.fromEntries(p.rows.map((r) => [r.line, r]));
  assert.deepEqual(by[2].notes.map((n) => n.code), ["new_person", "ssid_new", "year_set", "grandfathered"]);
  assert.deepEqual(by[3].notes.map((n) => n.code), ["unavailable", "new_person", "ssid_given", "year_set"], "renewing: not grandfathered");
  assert.deepEqual([by[4].problems, by[5].problems, by[6].problems], [["fictional_off"], ["email_domain"], ["name_missing"]]);

  const r = await api("member.roster.import", { rows, hash: p.hash, confirmed: true }, { cookie: coord });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([r.added, r.updated, r.skipped, r.ssidsIssued, r.yearRows], [2, 0, 3, 1, 2]);

  const one = await person("fictional.roster.one@wisc.edu");
  assert.deepEqual([one.account_kind, one.intranet_active, one.intranet_roles, one.intranet_subject], ["intranet", false, [], null], "no access from a roster row");
  const s1 = await supporter(one.id);
  assert.match(s1.ssid, /^#\d{4}$/);
  assert.equal(s1.legacy_source, "roster");
  assert.equal(new Date(s1.activated_at).toISOString().slice(0, 10), "2025-09-02");
  const y1 = await year(one.id);
  assert.deepEqual([y1.annual_status, y1.availability, y1.participation], ["Active", "Available", "New"]);
  const two = await person("fictional.roster.two@badgersupports.org");
  assert.equal((await supporter(two.id)).ssid, "#1500");
  const y2 = await year(two.id);
  assert.deepEqual([y2.annual_status, y2.availability], ["Renewal Required", "Unavailable"], "only Active supporters are available");
  assert.ok(Number((await sql(`SELECT next_value FROM id_sequences WHERE name = 'ssid'`))[0].next_value) > 1500, "a given SSID is never issued again");

  assert.equal(await queued(), before, "nobody is emailed");
  const audit = (await sql(`SELECT details FROM audit_log WHERE action = 'membership.roster_import'`))[0].details;
  assert.deepEqual([audit.added, audit.reason], [2, undefined], "no reason is kept with the import");
  assert.equal(JSON.stringify(audit).includes("fictional.roster.one"), false, "no addresses in the audit log");
  assert.equal(Number((await sql(`SELECT COUNT(*) AS n FROM legacy_imports WHERE kind = 'roster'`))[0].n), 1);

  const pipe = await api("member.pipeline", {}, { cookie: coord });
  const listed = pipe.people.find((x) => x.email === "fictional.roster.one@wisc.edu");
  assert.equal(listed.waiting, true);
  assert.equal((await api("member.person", { personId: one.id }, { cookie: coord })).person.waiting, true);
  // Nothing to sign in to: an inactive account with no SPILL role, whatever the roster said.
  const me = await api("me", {}, { cookie: await sessionFor("fictional.roster.one@wisc.edu") });
  assert.ok(me.ok === false || !(me.caps || []).includes("portal.access"), JSON.stringify(me).slice(0, 200));
});

test("the intranet links the people a roster recorded, by their address or an alias; the SSID and year stay with them", async () => {
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const one = await person("fictional.roster.one@wisc.edu");
  const linked = await tx((d) => applyIntranetPerson(d, { sub: "sub_test_roster_one", email: "fictional.roster.one@wisc.edu", name: "Fictional Roster One", spillRoles: ["SPILL Student Supporter"], active: true }));
  assert.equal(linked.person.id, one.id, "the same person, not a second one");
  const two = await person("fictional.roster.two@badgersupports.org");
  const viaAlias = await tx((d) => applyIntranetPerson(d, { sub: "sub_test_roster_two", email: "fictional.roster.two@wisc.edu", aliases: ["fictional.roster.two@badgersupports.org"], name: "Fictional Roster Two", spillRoles: ["SPILL Student Supporter"], active: true }));
  assert.equal(viaAlias.person.id, two.id, "found by the alias the intranet sent");
  assert.equal((await person("fictional.roster.two@wisc.edu")).id, two.id, "now under the account's own address");
  assert.equal((await supporter(two.id)).ssid, "#1500");
  const pipe = await api("member.pipeline", {}, { cookie: coord });
  assert.equal(pipe.people.find((x) => x.personId === one.id).waiting, false);
});

test("the same roster again changes nothing, and SPILL's own status for the year is never overwritten", async () => {
  const rows = [
    { line: 2, name: "Fictional Roster One", email: "fictional.roster.one@wisc.edu", status: "Inactive" },
    { line: 3, name: "Someone Else", email: "fictional.roster.two@badgersupports.org", ssid: "#1500", status: "Active" },
  ];
  const p = await preview(rows);
  assert.deepEqual([p.counts.add, p.counts.update, p.counts.same], [0, 0, 2]);
  const one = p.rows.find((r) => r.line === 2);
  assert.deepEqual(one.notes.map((n) => n.code), ["ssid_kept", "year_kept"]);
  assert.equal(one.notes[1].status, "Active");
  assert.ok(p.rows.find((r) => r.line === 3).notes.some((n) => n.code === "name_differs"));
  const r = await upload(rows);
  assert.deepEqual([r.added, r.updated, r.same], [0, 0, 2]);
  assert.equal((await year((await person("fictional.roster.one@wisc.edu")).id)).annual_status, "Active");
});

test("supporter IDs: one held by someone else, a second ID for the same person and a malformed one are refused; a new ID never takes one the roster gives", async () => {
  const next = Number((await sql(`SELECT next_value FROM id_sequences WHERE name = 'ssid'`))[0].next_value);
  const rows = [
    { line: 2, name: "Fictional Roster Three", email: "fictional.roster.three@wisc.edu", status: "Active" },
    { line: 3, name: "Fictional Roster Four", email: "fictional.roster.four@wisc.edu", ssid: `#${next}`, status: "Active" },
    { line: 4, name: "Fictional Roster Five", email: "fictional.roster.five@wisc.edu", ssid: "#1500", status: "Active" },
    { line: 5, name: "Fictional Roster One", email: "fictional.roster.one@wisc.edu", ssid: "#7777", status: "Active" },
    { line: 6, name: "Fictional Roster Six", email: "fictional.roster.six@wisc.edu", ssid: "#12", status: "Active" },
    { line: 7, name: "Fictional Roster Seven", email: "fictional.roster.seven@wisc.edu", ssid: `#${next}`, status: "Active" },
  ];
  const p = await preview(rows);
  const problems = Object.fromEntries(p.rows.map((r) => [r.line, r.problems.join("+")]));
  assert.deepEqual(problems, { 2: "", 3: "", 4: "ssid_taken", 5: "ssid_other", 6: "ssid_invalid", 7: "ssid_duplicate" });
  const r = await upload(rows);
  assert.equal(r.added, 2);
  const three = await supporter((await person("fictional.roster.three@wisc.edu")).id);
  const four = await supporter((await person("fictional.roster.four@wisc.edu")).id);
  assert.equal(four.ssid, `#${next}`);
  assert.notEqual(three.ssid, four.ssid, "the new ID skipped the one given further down");
});

test("a blank status in a roster that gives statuses is refused, not taken as Active; a roster with none makes everyone Active", async () => {
  const mixed = await preview([
    { line: 2, name: "Fictional Roster Ten", email: "fictional.roster.ten@wisc.edu", status: "Inactive" },
    { line: 3, name: "Fictional Roster Eleven", email: "fictional.roster.eleven@wisc.edu", status: " " },
  ]);
  assert.deepEqual(mixed.rows.map((r) => `${r.action}:${r.problems.join("+")}`), ["add:", "skip:status_missing"]);
  const plain = await preview([
    { line: 2, name: "Fictional Roster Ten", email: "fictional.roster.ten@wisc.edu" },
    { line: 3, name: "Fictional Roster Eleven", email: "fictional.roster.eleven@wisc.edu", status: "" },
  ]);
  assert.deepEqual(plain.rows.map((r) => `${r.action}:${r.status}`), ["add:Active", "add:Active"]);
});

test("the save matches the preview exactly; a confirmation and sensible sizes are required", async () => {
  const rows = [{ line: 2, name: "Fictional Roster Eight", email: "fictional.roster.eight@wisc.edu", status: "Active" }];
  const p = await preview(rows);
  const imp = (body) => api("member.roster.import", { rows, hash: p.hash, confirmed: true, ...body }, { cookie: coord });
  assert.equal((await imp({ confirmed: false })).code, "roster.confirm");
  assert.equal((await imp({ confirmed: "yes" })).code, "roster.confirm", "only true confirms");
  assert.equal((await imp({ rows: [{ ...rows[0], status: "Inactive" }] })).code, "roster.preview_stale");
  assert.equal((await imp({ hash: "0".repeat(64) })).code, "roster.preview_stale");
  assert.equal((await preview([])).code, "roster.empty");
  assert.equal((await preview("nonsense")).code, "roster.empty");
  const tooMany = await preview(Array.from({ length: MAX_ROWS + 1 }, (_, i) => ({ name: `P ${i}`, email: `fictional.p${i}@wisc.edu` })));
  assert.deepEqual([tooMany.code, tooMany.max], ["roster.too_many", MAX_ROWS]);
  const odd = await preview([null, "x", 7, { email: { a: 1 }, name: ["x"] }]);
  assert.deepEqual(odd.rows.map((r) => r.action), ["skip", "skip", "skip", "skip"], "anything that isn't a row is a row with problems, not an error");
  assert.equal((await person("fictional.roster.eight@wisc.edu")), undefined, "nothing saved by the refusals");
});

test("two rows for one person, the same address twice and a removed person are skipped", async () => {
  await sql(`UPDATE people SET aliases = ARRAY['fictional.roster.alias@wisc.edu'] WHERE lower(email) = 'fictional.roster.one@wisc.edu'`);
  await sql(`INSERT INTO people (email, name, account_kind, removed_from_spill) VALUES ('fictional.roster.removed@wisc.edu', 'Removed Person', 'intranet', TRUE)`);
  const rows = [
    { line: 2, name: "Fictional Roster One", email: "fictional.roster.one@wisc.edu" },
    { line: 3, name: "Fictional Roster One", email: "fictional.roster.alias@wisc.edu" },
    { line: 4, name: "Fictional Roster One", email: "FICTIONAL.ROSTER.ONE@wisc.edu" },
    { line: 5, name: "Removed Person", email: "fictional.roster.removed@wisc.edu" },
  ];
  const p = await preview(rows);
  assert.deepEqual(p.rows.map((r) => r.problems.join("+")), ["", "duplicate_person", "duplicate_email", "removed"]);
});

test("testing mode: fictional addresses only, the people added are fictional, and they go and come back with testing mode", async () => {
  await testing(true);
  const rows = [
    { line: 2, name: "Robin Rostered", email: "robin.rostered@example.org", status: "Active" },
    { line: 3, name: "Fictional Roster Nine", email: "fictional.roster.nine@wisc.edu", status: "Active" },
    { line: 4, name: "Fictional Roster One", email: "fictional.roster.one@wisc.edu", status: "Active" },
    { line: 5, name: "Alex Moreno", email: "alex.moreno@example.org", ssid: "#9001", status: "Active" },
  ];
  const p = await preview(rows);
  assert.equal(p.testing, true);
  // Alex Moreno holds an ID and is Active, with this year's requirements open: grandfathered, so an update.
  assert.deepEqual(p.rows.map((r) => `${r.action}:${r.problems.join("+")}`), ["add:", "skip:not_fictional", "skip:not_fictional", "update:"]);
  const r = await upload(rows);
  assert.equal(r.added, 1);
  const robin = await person("robin.rostered@example.org");
  assert.deepEqual([robin.account_kind, robin.intranet_active, robin.intranet_roles], ["fixture", true, ["SPILL Student Supporter"]]);

  const { clearFictional } = await import("../netlify/lib/testing.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  await tx((d) => clearFictional(d));
  const gone = await person("robin.rostered@example.org");
  assert.deepEqual([gone.intranet_active, gone.removed_from_spill], [false, true], "switching testing off takes them away");

  const again = await preview(rows.slice(0, 1));
  assert.deepEqual([again.rows[0].action, again.rows[0].notes[0].code], ["update", "restored"]);
  await upload(rows.slice(0, 1));
  const back = await person("robin.rostered@example.org");
  assert.deepEqual([back.intranet_active, back.removed_from_spill], [true, false], "uploaded again in testing mode, they come back");

  await testing(false);
  assert.deepEqual((await preview(rows.slice(0, 1))).rows[0].problems, ["fictional_off"], "with testing off, fictional people are refused");
});
