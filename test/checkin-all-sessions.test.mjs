/* All Sessions in Training Check-In (the owner, 21 November 2026: "an option to show all training
 * sessions"): the training view asked for "all" names every session, past and upcoming, and returns
 * every session's sign-ups at once, each carrying its session so the page can group them — while a
 * single session's view is exactly what it was, and marking from the all view lands on the person's
 * own session record. Fictional applicants only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor } from "./helpers.mjs";
import { parseTable } from "../site/shared/roster-file.mjs";
import { importColumns, importRows } from "../site/shared/application-import.mjs";

const MEMBERSHIP = "morgan.lee@example.org";
const SESSIONS = [
  { rsvp: "September 3, 2026 — 6:00–7:00 PM — Fictional Hall Room 1", id: "rsvp-2026-09-03-1800", name: "Fictional Past Person", email: "fictional.past@wisc.edu" },
  { rsvp: "November 16, 2027 — 5:30–6:30 PM — Fictional Hall Room 1", id: "rsvp-2027-11-16-1730", name: "Fictional First Person", email: "fictional.first@wisc.edu" },
  { rsvp: "November 23, 2027 — 5:30–6:30 PM — Fictional Hall Room 1", id: "rsvp-2027-11-23-1730", name: "Fictional Second Person", email: "fictional.second@wisc.edu" },
];
let db, ck;

const HEAD = "Timestamp,Preferred First & Last Name,Pronouns,Wisc Email,Phone Number,RSVP to one Student Supporter Training";
async function invited({ rsvp, name, email }) {
  const t = parseTable([HEAD, `10/1/2026 9:00:00,${name},they/them,${email},,"${rsvp}"`].join("\r\n"));
  const rows = importRows(t, importColumns(t.headers));
  const p = await api("applicants.import.preview", { rows }, { cookie: ck });
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.equal((await api("applicants.import", { rows, hash: p.hash, reason: "Fictional import" }, { cookie: ck })).ok, true);
  const a = (await sql(`SELECT * FROM applicants WHERE email = $1`, [email]))[0];
  assert.equal((await api("applicants.decide", { id: a.id, decision: "invite", notify: false }, { cookie: ck })).ok, true);
  return a;
}
const training = (body) => api("applicants.training", body, { cookie: ck });

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ck = await sessionFor(MEMBERSHIP);
  for (const s of SESSIONS) await invited(s);
});
after(async () => { await db.close(); await closeAdmin(); });

test("All Sessions returns every session and every session's sign-ups at once", async () => {
  const r = await training({ session: "all" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.chosen, "all");
  for (const s of SESSIONS) assert.ok(r.sessions.some((x) => x.id === s.id), `session ${s.id} is listed`);
  assert.equal(r.people.length, SESSIONS.length, "one invited applicant per session, all returned");
  for (const s of SESSIONS) {
    const row = r.people.find((p) => p.email === s.email);
    assert.ok(row, `${s.email} is in the all view`);
    assert.equal(row.sessionId, s.id, "the row names its own session");
  }
});

test("a single session's view is unchanged: only its own sign-ups", async () => {
  const r = await training({ session: SESSIONS[1].id });
  assert.equal(r.chosen, SESSIONS[1].id);
  assert.deepEqual(r.people.map((p) => p.email), [SESSIONS[1].email]);
  const dflt = await training({});
  assert.notEqual(dflt.chosen, "all", "no session asked for still lands on one session, as before");
  assert.ok(dflt.people.every((p) => p.sessionId === dflt.chosen), "the default view lists only the chosen session's people");
});

test("marking from the all view lands on the person's own record", async () => {
  const before = await training({ session: "all" });
  const target = before.people.find((p) => p.email === SESSIONS[2].email);
  const marked = await api("applicants.attendance", { ids: [target.id], value: "attended" }, { cookie: ck });
  assert.equal(marked.ok, true, JSON.stringify(marked));
  assert.equal(marked.changed, 1);
  const after = await training({ session: "all" });
  assert.equal(after.people.find((p) => p.id === target.id).attendance, "attended");
  const own = await training({ session: SESSIONS[2].id });
  assert.equal(own.people[0].attendance, "attended", "the person's own session shows the mark");
  const other = await training({ session: SESSIONS[1].id });
  assert.equal(other.people[0].attendance, "rsvp", "the other session's person is untouched");
});
