/* ops/suite_spill_appointment.mjs — THE APPOINTMENT BADGER SPILL RECORDS HERE
 * (SPILL-LEADERSHIP-APPOINTMENTS, 21 November 2026).
 *
 * The Connect half of SPILL's Leadership Applications, built with the feature on the owner's
 * decision of 21 November 2026: when an appointment is confirmed on Badger SPILL, its sync records
 * what the appointment changed about the person here through one new signed action,
 * spillAppointmentUpdate. What is proved, every person fictional, through the function's own entry
 * point with the SPILL signature:
 *   1 · the door is shut without the signature — unsigned and wrongly signed calls answer exactly
 *       like an unknown action, and write nothing
 *   2 · a subject nobody holds answers `unknown`, and no person is made for it
 *   3 · a full appointment lands whole: the title, the directorate with its label derived from the
 *       area, the conferred role added beside the one held, and the appointment itself as one key —
 *       while the tier and the member type stay exactly as they were
 *   4 · the feed and the status answer carry the appointment back beside the new title and labels,
 *       so SPILL verifies the sync from the echo; a person with no appointment carries no
 *       appointment key at all
 *   5 · the same update sent again answers `existing` and writes nothing — no second history row
 *   6 · one Change History row stands for the appointment, Badger SPILL as the actor
 *   7 · the role delta is additive both ways: a role is added beside the ones held, and a removal
 *       takes only the role it names
 *   8 · a part naming something this site does not hold refuses the whole update — an unnamed role,
 *       a foreign area, an appointment with no status or a day that is not a day — and nothing is
 *       written for any of them
 *   9 · an out-of-remit account is refused: another directorate's assignee, a super admin, and a
 *       person Badger SPILL has never been told about
 *  10 · an appointment recorded on SPILL before the one already held answers `stale`
 *  11 · an update that asks for nothing is refused, and an appointment for a switched-off account
 *       still lands, with the feed carrying `active` back beside it
 *
 *   node ops/suite_spill_appointment.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process, in-memory Postgres
 * (BSI_LOCAL_DB), no network.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import crypto from "node:crypto";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_spill_appointment: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_spill_appointment"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe appointment Badger SPILL records here — in-process, no network\n${"=".repeat(70)}`);

const SPILL_ID = "suite-appt", SPILL_SECRET = "suite-appt-key-not-a-secret-anywhere-0000001";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });
process.env.SPILL_SSO_SECRET = "suite-appt-sso-not-a-secret-anywhere-000000001";
process.env.SPILL_SSO_CLIENTS = JSON.stringify({ "badger-spill": { redirect: ["https://spill.example.org/api/auth/callback"] } });

const { sql } = await imp("netlify/lib/db.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
/* The account feed is off in the shipped code (netlify/lib/sync-off.mjs, his ruling
 * of 10 December 2026); this suite proves the feed's working path, so the switch is
 * lifted for it here. The off state is proved in ops/suite_quiet.mjs §11. */
const { useSyncOff } = await imp("netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });

async function raw(action, body, headers = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ action, ...body }) }), {});
  return res.json();
}
function sign(action, body, { secret = SPILL_SECRET } = {}) {
  const text = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, n, "POST", "/api", text)).digest("base64url");
  return { "x-spill-key-id": SPILL_ID, "x-spill-timestamp": ts, "x-spill-nonce": n, "x-spill-signature": sig };
}
const spill = (action, body = {}, o = {}) => raw(action, body, sign(action, body, o));
const update = (updates) => spill("spillAppointmentUpdate", { updates });
const one = async (u) => (await update([u])).results[0];

/* ---------------------------------------------------------------- people */
const SUP = "appt-supporter@example.org", MULTI = "appt-multi@example.org", PROG = "appt-programs@example.org",
      SUPERP = "appt-super@example.org", STRANGER = "appt-stranger@example.org", OFF = "appt-off@example.org";
for (const [u, n, tier, active, profile] of [
  [SUP, "Sue Fictional", "member", true, { spillRole: "SPILL Student Supporter", memberType: "Volunteer" }],
  [MULTI, "Mel Fictional", "member", true, { spillRole: "SPILL Response Coordinator, SPILL Student Supporter" }],
  [PROG, "Pat Fictional", "member", true, { spillRole: "SPILL Student Supporter", area: "programs", directorate: "Programs" }],
  [SUPERP, "Sam Fictional", "super", true, { spillRole: "SPILL Student Supporter" }],
  [STRANGER, "Stu Fictional", "member", true, {}],
  [OFF, "Ola Fictional", "member", false, { spillRole: "SPILL Student Supporter" }],
]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${n}, ${tier}, ${active}, FALSE, ${JSON.stringify(profile)}::jsonb)`;
}
const subOf = async (u) => (await sql`SELECT subject FROM people WHERE username = ${u}`)[0].subject;
const rowOf = async (u) => (await sql`SELECT tier, active, profile, updated_at FROM people WHERE username = ${u}`)[0];
const supSub = await subOf(SUP), multiSub = await subOf(MULTI), progSub = await subOf(PROG),
      superSub = await subOf(SUPERP), strangerSub = await subOf(STRANGER), offSub = await subOf(OFF);
const feed = async () => {
  const r = await spill("spillAccountFeed", { limit: 500 });
  return new Map((r.people || []).map((p) => [p.sub, p]));
};
const editRows = async () =>
  (await sql`SELECT actor, action, target, prev, next FROM edits WHERE action = 'spillAppointmentUpdate' ORDER BY id`);

/* ---------------------------------------------------------------- 1 · the door is shut unsigned */
head("1 · No signature, no door");
const before1 = await rowOf(SUP);
const unsigned = await raw("spillAppointmentUpdate", { updates: [{ ref: "a1", sub: supSub, title: "SPILL Membership Coordinator" }] });
check("an unsigned call answers exactly like an unknown action", unsigned.ok === false && unsigned.error === "Unknown action.", JSON.stringify(unsigned));
const wrongKey = await spill("spillAppointmentUpdate", { updates: [{ ref: "a1", sub: supSub, title: "SPILL Membership Coordinator" }] },
  { secret: "w".repeat(48) });
check("a wrongly signed call answers the same", wrongKey.ok === false && wrongKey.error === "Unknown action.", JSON.stringify(wrongKey));
const after1 = await rowOf(SUP);
check("nothing was written", JSON.stringify(after1.profile) === JSON.stringify(before1.profile) && (await editRows()).length === 0);

/* ---------------------------------------------------------------- 2 · an unknown subject */
head("2 · A subject nobody holds");
const peopleBefore = (await sql`SELECT COUNT(*)::int AS n FROM people`)[0].n;
const unk = await one({ ref: "a2", sub: "sub_appt_nobody", title: "SPILL Membership Coordinator" });
check("the answer is `unknown`", unk.outcome === "unknown", JSON.stringify(unk));
check("no person was made for it", (await sql`SELECT COUNT(*)::int AS n FROM people`)[0].n === peopleBefore);

/* ---------------------------------------------------------------- 3 · a full appointment lands whole */
head("3 · A full appointment lands whole");
const at3 = new Date().toISOString();
const full = { ref: "a3", sub: supSub, title: "SPILL Membership Coordinator", area: "spill",
  roles: { add: ["SPILL Membership Coordinator"] },
  appointment: { status: "active", effectiveDate: "2026-12-01", position: "SPILL Membership Coordinator",
                 authority: "Executive Board" },
  at: at3 };
const applied = await one(full);
check("the answer is `applied`", applied.outcome === "applied", JSON.stringify(applied));
const sup = await rowOf(SUP), prof = sup.profile;
check("the title is the appointment's", prof.internalTitle === "SPILL Membership Coordinator", JSON.stringify(prof.internalTitle));
check("the area is Badger SPILL's id", prof.area === "spill", JSON.stringify(prof.area));
check("the Directorate label was derived from the area", prof.directorate === "Badger SPILL", JSON.stringify(prof.directorate));
check("the conferred role stands beside the one held",
  prof.spillRole === "SPILL Membership Coordinator, SPILL Student Supporter", JSON.stringify(prof.spillRole));
check("the appointment is one whole record",
  !!prof.appointment && prof.appointment.status === "active" && prof.appointment.effectiveDate === "2026-12-01" &&
  prof.appointment.position === "SPILL Membership Coordinator" && prof.appointment.authority === "Executive Board" &&
  prof.appointment.at === at3, JSON.stringify(prof.appointment));
check("the tier never moved — an appointment is not a permission change", sup.tier === "member", sup.tier);
check("the member type was not touched", prof.memberType === "Volunteer", JSON.stringify(prof.memberType));
check("`updated_at` moved, so the feed will carry it back", new Date(sup.updated_at) > new Date(before1.updated_at),
  `${before1.updated_at} -> ${sup.updated_at}`);

/* ---------------------------------------------------------------- 4 · the echo */
head("4 · The feed and the status answer carry the appointment back");
const f4 = await feed();
const echo = f4.get(supSub);
check("the feed record carries the new title", !!echo && echo.title === "SPILL Membership Coordinator", JSON.stringify(echo && echo.title));
check("…the new labels", !!echo && JSON.stringify(echo.spillRoles) ===
  JSON.stringify(["SPILL Membership Coordinator", "SPILL Student Supporter"]), JSON.stringify(echo && echo.spillRoles));
check("…and the appointment itself", !!echo && !!echo.appointment && echo.appointment.status === "active" &&
  echo.appointment.effectiveDate === "2026-12-01", JSON.stringify(echo && echo.appointment));
const st = await spill("spillAccountStatus", { subjects: [supSub] });
const stSup = (st.people || []).find((p) => p.sub === supSub);
check("the status answer carries the appointment the same way", !!stSup && !!stSup.appointment &&
  stSup.appointment.position === "SPILL Membership Coordinator", JSON.stringify(stSup));
const multiEcho = f4.get(multiSub);
check("a person with no appointment carries no appointment key at all", !!multiEcho && !("appointment" in multiEcho),
  JSON.stringify(multiEcho && Object.keys(multiEcho)));

/* ---------------------------------------------------------------- 5 · the same update again */
head("5 · The same update sent again");
const rowsBefore = (await editRows()).length;
const again = await one(full);
check("the answer is `existing`", again.outcome === "existing", JSON.stringify(again));
check("no second history row was written", (await editRows()).length === rowsBefore);

/* ---------------------------------------------------------------- 6 · the history row */
head("6 · The Change History row");
const rows = await editRows();
check("exactly one row stands for the appointment", rows.length === 1, `${rows.length}`);
check("Badger SPILL is the actor", !!rows[0] && rows[0].actor === "service:badger-spill", JSON.stringify(rows[0] && rows[0].actor));
check("the row names the person", !!rows[0] && rows[0].target === SUP, JSON.stringify(rows[0] && rows[0].target));
check("the row holds the before and after", !!rows[0] && rows[0].next && rows[0].next.appointment &&
  rows[0].next.appointment.position === "SPILL Membership Coordinator", JSON.stringify(rows[0] && rows[0].next));

/* ---------------------------------------------------------------- 7 · the delta is additive */
head("7 · The role delta adds beside, and removes only what it names");
const add = await one({ ref: "a7", sub: multiSub, roles: { add: ["SPILL Technical Coordinator"] } });
check("an add answers `applied`", add.outcome === "applied", JSON.stringify(add));
let mp = (await rowOf(MULTI)).profile;
check("all three roles stand", mp.spillRole ===
  "SPILL Response Coordinator, SPILL Technical Coordinator, SPILL Student Supporter", JSON.stringify(mp.spillRole));
const rem = await one({ ref: "a7b", sub: multiSub, roles: { remove: ["SPILL Student Supporter"] } });
check("a removal answers `applied`", rem.outcome === "applied", JSON.stringify(rem));
mp = (await rowOf(MULTI)).profile;
check("only the named role went", mp.spillRole === "SPILL Response Coordinator, SPILL Technical Coordinator",
  JSON.stringify(mp.spillRole));

/* ---------------------------------------------------------------- 8 · refusals write nothing */
head("8 · A part naming something this site does not hold refuses the whole update");
const badRole = await one({ ref: "a8", sub: multiSub, roles: { add: ["Grand Poobah"] } });
check("an unnamed role is refused", badRole.outcome === "refused" && badRole.reason === "role-unknown", JSON.stringify(badRole));
const badArea = await one({ ref: "a8b", sub: multiSub, area: "narnia" });
check("a foreign area is refused", badArea.outcome === "refused" && badArea.reason === "area-unknown", JSON.stringify(badArea));
const badDay = await one({ ref: "a8c", sub: multiSub,
  appointment: { status: "active", effectiveDate: "2026-02-30", position: "SPILL Technical Coordinator", authority: "" } });
check("a day that is not a day is refused", badDay.outcome === "refused" && badDay.reason === "appointment-invalid", JSON.stringify(badDay));
const noStatus = await one({ ref: "a8d", sub: multiSub,
  appointment: { effectiveDate: "2026-12-01", position: "SPILL Technical Coordinator", authority: "" } });
check("an appointment with no status is refused", noStatus.outcome === "refused" && noStatus.reason === "appointment-invalid", JSON.stringify(noStatus));
mp = (await rowOf(MULTI)).profile;
check("nothing was written for any of them", mp.spillRole === "SPILL Response Coordinator, SPILL Technical Coordinator" &&
  !("appointment" in mp), JSON.stringify(mp));

/* ---------------------------------------------------------------- 9 · out of remit */
head("9 · An out-of-remit account is refused");
const progBefore = await rowOf(PROG);
const prog = await one({ ref: "a9", sub: progSub, title: "SPILL Membership Coordinator",
  appointment: { status: "active", effectiveDate: "2026-12-01", position: "SPILL Membership Coordinator", authority: "" } });
check("another directorate's assignee is refused", prog.outcome === "refused" && prog.reason === "out-of-remit", JSON.stringify(prog));
check("…and their record is untouched", JSON.stringify((await rowOf(PROG)).profile) === JSON.stringify(progBefore.profile));
const sup2 = await one({ ref: "a9b", sub: superSub, title: "SPILL Membership Coordinator" });
check("a super admin is refused", sup2.outcome === "refused" && sup2.reason === "out-of-remit", JSON.stringify(sup2));
const stranger = await one({ ref: "a9c", sub: strangerSub, title: "SPILL Membership Coordinator" });
check("a person Badger SPILL has never been told about is refused",
  stranger.outcome === "refused" && stranger.reason === "out-of-remit", JSON.stringify(stranger));

/* ---------------------------------------------------------------- 10 · stale */
head("10 · An older appointment is not applied over a newer one");
const older = { ...full, ref: "a10", at: new Date(Date.now() - 3600_000).toISOString(),
  appointment: { status: "pending", effectiveDate: "2026-11-01", position: "SPILL Membership Coordinator", authority: "" } };
const stale = await one(older);
check("the answer is `stale`", stale.outcome === "stale", JSON.stringify(stale));
const supAfter = (await rowOf(SUP)).profile;
check("the held appointment stands", supAfter.appointment.status === "active" &&
  supAfter.appointment.effectiveDate === "2026-12-01", JSON.stringify(supAfter.appointment));

/* ---------------------------------------------------------------- 11 · empty, and a switched-off account */
head("11 · Nothing asked, and an account that is off");
const empty = await one({ ref: "a11", sub: multiSub });
check("an update that asks for nothing is refused", empty.outcome === "refused" && empty.reason === "empty", JSON.stringify(empty));
const off = await one({ ref: "a11b", sub: offSub,
  appointment: { status: "active", effectiveDate: "2026-12-01", position: "SPILL Student Supporter", authority: "" } });
check("a switched-off account's appointment still lands", off.outcome === "applied", JSON.stringify(off));
const f11 = await feed();
const offEcho = f11.get(offSub);
check("the feed carries it back with `active` false beside it", !!offEcho && offEcho.active === false &&
  !!offEcho.appointment && offEcho.appointment.position === "SPILL Student Supporter", JSON.stringify(offEcho));

console.log(`\n${pass} passed, ${fail} failed`);
