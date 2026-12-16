/* ops/suite_volfollow.mjs — EVENT MOVES CARRY SIGN-UPS (C-6, his ruling of 13 November 2026).
 *
 * What is proved here, each in a numbered section, every person and event fictional
 * (example.org cannot receive email):
 *   1 · THE ROLLBACK (audit row R2, end to end). An event at 10:00 with a confirmed sign-up is
 *       moved to 14:00 by the confirmed single edit, then the events list is rolled back to the
 *       10:00 version. Before the fix the event read 10:00 while the setup's anchor, and the
 *       member's own view, still said 14:00, the event sat in Moving and new sign-ups were
 *       refused. Now the preview names the follow before anything is applied, and after it the
 *       anchor is re-based at 10:00, the sign-up follows, the member sees 10:00, the event is
 *       not Moving and a new sign-up is accepted.
 *   2 · THE IMPORT. The same follow through Bulk Add: the preview names it, the apply moves the
 *       anchor and the member's view to the file's new times.
 *   3 · THE EVENT THE FILE LEAVES OUT. Its setup is retired the way cancelling retires one: the
 *       setup cancelled, the sign-up removed with the event as the reason — and the preview
 *       names it, with the person counted, before anything is applied.
 *   4 · THE ONE FREEZE THAT STAYS. A setup whose shifts cannot be placed against the new times
 *       on their own (a flexible window's shortest stay no longer fits) stays Moving: the
 *       preview says its sign-ups will pause, the apply reports the pause, the member's sign-up
 *       is untouched — and a director settles it in Staffing by saving a setup that fits, after
 *       which the sign-up follows. The freeze is a director's, never a silent one.
 *   5 · THE WHOLE-SITE ROLLBACK. The same follow when the events move because the whole site
 *       was rolled back (content.mjs's adminRollbackSite), not just the events list.
 *
 *   node ops/suite_volfollow.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an
 * in-memory Postgres (BSI_LOCAL_DB); it opens no network connection and sends nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.VOL_BACKUP_KEY;
process.env.MAIL_TRANSPORT_KEY = "suite-mail-key";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_volfollow: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nEvent moves carry sign-ups — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { eventRoutes } = await imp("netlify/actions/events.mjs");
const { contentRoutes } = await imp("netlify/actions/content.mjs");
const V = (await imp("netlify/actions/volunteer.mjs")).volunteerRoutes;
const VC = await imp("netlify/lib/volcore.mjs");
const { readEventOne, readEvents } = await imp("netlify/lib/evstore.mjs");
const { recordVersion } = await imp("netlify/lib/versions.mjs");

const SUPER = "follow.director@example.org", AVA = "follow.ava@example.org", BEN = "follow.ben@example.org";
const PEOPLE = [[SUPER, "Follow Director", "super"], [AVA, "Follow Ava", "member"], [BEN, "Follow Ben", "member"]];
for (const [u, n, t] of PEOPLE) await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
const sess = (u) => { const t = (PEOPLE.find((x) => x[0] === u) || [u, "", "member"])[2]; return { u, t, a: t !== "member" }; };
const TYPE = (await eventRoutes.events.run({ body: {}, session: sess(SUPER) })).types[0].id;
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (n) => CHI.format(new Date(Date.now() + n * 86400000));
const hhmm = (iso) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

const saveEvent = async (e, vol) => eventRoutes.adminSaveEvent.run({ body: { event: { location: "Fictional Room 1", type: TYPE, tags: [], ...e }, ...(vol ? { vol } : {}) }, session: sess(SUPER) });
const fixedSetup = (tag) => ({ roles: [{ id: "r" + tag, name: "Greeter", shifts: [{ id: "s" + tag, kind: "fixed", from: { at: "start", min: 0, day: 0 }, to: { at: "end", min: 0, day: 0 }, capacity: 2 }] }] });
const anchorOf = async (id) => { const r = await sql`SELECT config FROM vol_setups WHERE event_id = ${id}`; const c = r[0] && r[0].config; return (typeof c === "string" ? JSON.parse(c) : c || {}).anchor || {}; };
const setupState = async (id) => (await sql`SELECT state FROM vol_setups WHERE event_id = ${id}`)[0]?.state;
const movingOf = async (id) => { const v = await V.adminVolEvents.run({ body: {}, session: sess(SUPER) }); const e = (v.events || []).find((x) => x.eventId === id); return e ? e.moving : undefined; };
const memberShift = async (id, who) => { const v = await V.volEvent.run({ body: { id }, session: sess(who || AVA) }); const sh = v.roles && v.roles[0] && v.roles[0].shifts[0]; return { view: v, shift: sh || {} }; };
const signupRow = async (id, who) => (await sql`SELECT status, end_reason FROM vol_signups WHERE event_id = ${id} AND username = ${who}`)[0] || {};

/* The events workbook, as Bulk Add hands it out, edited cell by cell. */
function csvRows(csv) {
  return String(csv).split(/\r?\n/).filter((l) => l.length).map((line) => {
    const out = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  });
}
const csvCell = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
async function workbook(edit) {
  const out = await eventRoutes.adminEventsCsv.run({ body: {}, session: sess(SUPER) });
  const rows = csvRows(out.csv);
  const headRow = rows[0].map((h) => String(h).trim().toLowerCase());
  const at = (c) => headRow.indexOf(c);
  const kept = [rows[0]];
  for (const r of rows.slice(1)) { const r2 = edit(r, at); if (r2) kept.push(r2); }
  return kept.map((r) => r.map(csvCell).join(",")).join("\n");
}
const importFile = async (csv, apply) => eventRoutes.adminImportEvents.run({ body: { csv, ...(apply ? { apply: true } : {}) }, session: sess(SUPER) });

/* ---------------------------------------------------------------- 1 · the rollback */
head("1 · The rollback: the sign-up follows the event back (audit row R2)");
{
  const created = await saveEvent({ name: "Follow Rollback Event", date: day(30), start: "10:00", end: "12:00" },
    { mode: "volunteer", setup: fixedSetup("rollback1") });
  const evId = created.savedId;
  check("event created with a volunteer setup", !!evId, JSON.stringify(created).slice(0, 200));
  const signup = await V.volSignUp.run({ body: { id: evId, roleId: "rrollback1", shiftId: "srollback1", key: "kfol00000001" }, session: sess(AVA) });
  check("Ava signed up at 10:00", signup.ok !== false, JSON.stringify(signup).slice(0, 200));
  const v1 = await recordVersion("events", [], await readEvents(), SUPER, "suite-fixture", () => "Suite fixture: the 10:00 list");
  check("version recorded for the 10:00 list", !!(v1 && v1.version >= 1), JSON.stringify(v1));

  const evRec = await readEventOne(evId);
  const refused = await saveEvent({ ...evRec, start: "14:00", end: "16:00" }, undefined);
  check("the unconfirmed move is still refused with a preview", refused.ok === false && !!refused.volConfirm, refused && refused.error);
  const rolesNow = (await V.adminVolEvent.run({ body: { id: evId }, session: sess(SUPER) })).setup.roles;
  const applied = await eventRoutes.adminSaveEvent.run({ body: { event: { ...evRec, start: "14:00", end: "16:00" }, vol: { mode: "volunteer", setup: { roles: rolesNow }, confirm: true, baseSrev: refused.volConfirm ? refused.volConfirm.baseSrev : 0 } }, session: sess(SUPER) });
  check("the confirmed edit moves the event to 14:00", applied.ok !== false && (await readEventOne(evId)).start === "14:00", applied && applied.error);
  check("…and the anchor and Ava's view went with it, as before", (await anchorOf(evId)).start === "14:00" && hhmm((await memberShift(evId)).shift.startsAt) === "14:00");

  const preview = await eventRoutes.adminRollbackEvents.run({ body: { v: v1.version }, session: sess(SUPER) });
  const pv = (preview.preview || {}).volunteers || {};
  check("the rollback preview names the follow before anything is applied",
    (pv.follows || []).some((f) => f.id === evId && f.people === 1 && f.moved === 1) && !(pv.pauses || []).length,
    JSON.stringify(pv));
  const rolled = await eventRoutes.adminRollbackEvents.run({ body: { v: v1.version, apply: true }, session: sess(SUPER) });
  check("the rollback applies, and its result names the follow", rolled.applied === true && ((rolled.volunteers || {}).followed || []).some((f) => f.id === evId), JSON.stringify(rolled.volunteers || {}));
  check("the event is back at 10:00", (await readEventOne(evId)).start === "10:00");
  check("the anchor is re-based at 10:00 (R2: it stayed at 14:00)", (await anchorOf(evId)).start === "10:00", JSON.stringify(await anchorOf(evId)));
  check("the event is not Moving (R2: it was)", (await movingOf(evId)) === false);
  const ava = await memberShift(evId);
  check("Ava's sign-up survives, still active", (await signupRow(evId, AVA)).status === "active");
  check("Ava sees her shift at 10:00 (R2: she still saw 14:00)", hhmm(ava.shift.startsAt) === "10:00", ava.shift.startsAt);
  check("her view no longer names the moving state (R2: it did)", !(ava.view.setup && ava.view.setup.window === "moving"), JSON.stringify(ava.view.setup || {}));
  const ben = await V.volSignUp.run({ body: { id: evId, roleId: "rrollback1", shiftId: "srollback1", key: "kfol00000002" }, session: sess(BEN) });
  check("a new sign-up is accepted (R2: it was refused)", ben.ok !== false, JSON.stringify(ben).slice(0, 200));
}

/* ---------------------------------------------------------------- 2 · the import */
head("2 · The import: the sign-up follows the file's new times");
let importEventId = "";
{
  const created = await saveEvent({ name: "Follow Import Event", date: day(31), start: "09:00", end: "11:00" },
    { mode: "volunteer", setup: fixedSetup("import1") });
  importEventId = created.savedId;
  const signup = await V.volSignUp.run({ body: { id: importEventId, roleId: "rimport1", shiftId: "simport1", key: "kfol00000003" }, session: sess(AVA) });
  check("Ava signed up at 09:00", signup.ok !== false, JSON.stringify(signup).slice(0, 200));
  const csv = await workbook((r, at) => { if (r[at("id")] === importEventId) { r[at("start")] = "15:00"; r[at("end")] = "17:00"; } return r; });
  const preview = await importFile(csv, false);
  const pv = (preview.preview || {}).volunteers || {};
  check("the import preview names the follow before anything is applied",
    preview.ok !== false && (pv.follows || []).some((f) => f.id === importEventId && f.people === 1 && f.moved === 1), JSON.stringify(pv));
  const done = await importFile(csv, true);
  check("the import applies, and its result names the follow", done.applied === true && ((done.volunteers || {}).followed || []).some((f) => f.id === importEventId), JSON.stringify(done.volunteers || {}));
  check("the event is at 15:00 and the anchor followed", (await readEventOne(importEventId)).start === "15:00" && (await anchorOf(importEventId)).start === "15:00");
  check("the event is not Moving", (await movingOf(importEventId)) === false);
  check("Ava sees her shift at 15:00", hhmm((await memberShift(importEventId)).shift.startsAt) === "15:00");
}

/* ---------------------------------------------------------------- 3 · the event the file leaves out */
head("3 · The event the file leaves out: its setup is retired, and the preview says so");
{
  const kept = await saveEvent({ name: "Follow Kept Event", date: day(32), start: "10:00", end: "12:00" },
    { mode: "volunteer", setup: fixedSetup("keep001") });
  const gone = await saveEvent({ name: "Follow Dropped Event", date: day(32), start: "13:00", end: "15:00" },
    { mode: "volunteer", setup: fixedSetup("dropped1") });
  check("both events created with setups", !!kept.savedId && !!gone.savedId);
  const avaKept = await V.volSignUp.run({ body: { id: kept.savedId, roleId: "rkeep001", shiftId: "skeep001", key: "kfol00000004" }, session: sess(AVA) });
  check("Ava signed up for the event the file keeps", avaKept.ok !== false, JSON.stringify(avaKept).slice(0, 200));
  const benSignup = await V.volSignUp.run({ body: { id: gone.savedId, roleId: "rdropped1", shiftId: "sdropped1", key: "kfol00000005" }, session: sess(BEN) });
  check("Ben signed up for the event the file will drop", benSignup.ok !== false, JSON.stringify(benSignup).slice(0, 200));
  const csv = await workbook((r, at) => (r[at("id")] === gone.savedId ? null : r));
  const preview = await importFile(csv, false);
  const pv = (preview.preview || {}).volunteers || {};
  check("the preview names the dropped event's sign-ups ending, with the person counted",
    (pv.removed || []).some((x) => x.id === gone.savedId && x.people === 1), JSON.stringify(pv));
  const done = await importFile(csv, true);
  check("the import applies, and its result names the retirement", done.applied === true && ((done.volunteers || {}).retired || []).some((x) => x.id === gone.savedId && x.removed === 1), JSON.stringify(done.volunteers || {}));
  check("the dropped event's setup is cancelled", (await setupState(gone.savedId)) === "cancelled", await setupState(gone.savedId));
  const benRow = await signupRow(gone.savedId, BEN);
  check("Ben's sign-up is removed, with the event as the reason", benRow.status === "removed" && benRow.end_reason === "event", JSON.stringify(benRow));
  check("the kept event is untouched: setup open, Ava still on at 10:00",
    (await setupState(kept.savedId)) === "open" && (await signupRow(kept.savedId, AVA)).status === "active" && hhmm((await memberShift(kept.savedId)).shift.startsAt) === "10:00");
}

/* ---------------------------------------------------------------- 4 · the freeze that stays */
head("4 · The freeze that stays: a setup that cannot follow waits for a director, in the open");
{
  const created = await saveEvent({ name: "Follow Pause Event", date: day(33), start: "10:00", end: "13:00" },
    { mode: "volunteer", setup: { roles: [{ id: "rpause1", name: "Host", shifts: [{ id: "spause1", kind: "flex", from: { at: "start", min: 0, day: 0 }, to: { at: "end", min: 0, day: 0 }, capacity: 2, minStay: 120 }] }] } });
  const evId = created.savedId;
  check("event created with a flexible setup (shortest stay 2 hours)", !!evId, JSON.stringify(created).slice(0, 200));
  const d = day(33);
  const signup = await V.volSignUp.run({ body: { id: evId, roleId: "rpause1", shiftId: "spause1", key: "kfol00000006",
    startsAt: VC.volInstant(d, "10:00"), endsAt: VC.volInstant(d, "12:00") }, session: sess(AVA) });
  check("Ava signed up for 10:00–12:00 inside the window", signup.ok !== false, JSON.stringify(signup).slice(0, 200));
  const csv = await workbook((r, at) => { if (r[at("id")] === evId) r[at("end")] = "11:00"; return r; });
  const preview = await importFile(csv, false);
  const pv = (preview.preview || {}).volunteers || {};
  check("the preview says this event's sign-ups will pause, naming it",
    (pv.pauses || []).some((x) => x.id === evId && x.people === 1) && !(pv.follows || []).some((x) => x.id === evId), JSON.stringify(pv));
  const done = await importFile(csv, true);
  check("the import applies, and its result reports the pause",
    done.applied === true && ((done.volunteers || {}).paused || []).some((x) => x.id === evId) && !((done.volunteers || {}).followed || []).some((x) => x.id === evId),
    JSON.stringify(done.volunteers || {}));
  check("the event moved to end at 11:00 and the setup is Moving — the deliberate freeze",
    (await readEventOne(evId)).end === "11:00" && (await movingOf(evId)) === true);
  check("Ava's sign-up is untouched: still active, still 10:00–12:00",
    (await signupRow(evId, AVA)).status === "active" && hhmm((await memberShift(evId)).shift.startsAt) === "10:00");
  const ben = await V.volSignUp.run({ body: { id: evId, roleId: "rpause1", shiftId: "spause1", key: "kfol00000007",
    startsAt: VC.volInstant(d, "10:00"), endsAt: VC.volInstant(d, "11:00") }, session: sess(BEN) });
  check("a new sign-up is refused while it waits — the freeze working as designed", ben.ok === false);
  /* The director settles it in Staffing: the same setup with a shortest stay that fits. */
  const cur = (await V.adminVolEvent.run({ body: { id: evId }, session: sess(SUPER) })).setup;
  const draft = { roles: cur.roles.map((r) => ({ ...r, shifts: r.shifts.map((sh) => ({ ...sh, minStay: 60 })) })) };
  const ask = await V.adminVolSave.run({ body: { id: evId, setup: draft, baseRev: cur.rev }, session: sess(SUPER) });
  check("the director's corrected setup asks for confirmation of the move", ask.ok === false && !!ask.preview, JSON.stringify(ask).slice(0, 200));
  const settled = await V.adminVolSave.run({ body: { id: evId, setup: draft, confirm: true, baseSrev: ask.preview ? ask.preview.baseSrev : 0, baseRev: cur.rev }, session: sess(SUPER) });
  check("…and applying it settles the event: no longer Moving", settled.ok !== false && (await movingOf(evId)) === false, JSON.stringify(settled).slice(0, 200));
  const avaAfter = await memberShift(evId);
  check("Ava's sign-up followed into the new window: 10:00–11:00",
    hhmm(avaAfter.shift.startsAt) === "10:00" && hhmm(avaAfter.shift.endsAt) === "11:00", JSON.stringify(avaAfter.shift).slice(0, 200));
}

/* ---------------------------------------------------------------- 5 · the whole-site rollback */
head("5 · The whole-site rollback: the sign-up follows the site back");
{
  const created = await saveEvent({ name: "Follow Site Event", date: day(34), start: "10:00", end: "12:00" },
    { mode: "volunteer", setup: fixedSetup("site001") });
  const evId = created.savedId;
  const signup = await V.volSignUp.run({ body: { id: evId, roleId: "rsite001", shiftId: "ssite001", key: "kfol00000008" }, session: sess(AVA) });
  check("Ava signed up at 10:00", signup.ok !== false, JSON.stringify(signup).slice(0, 200));
  const snap = await contentRoutes.adminSnapshotSite.run({ body: { note: "suite fixture" }, session: sess(SUPER) });
  check("a site restore point is recorded", !!(snap && snap.version >= 1), JSON.stringify(snap));
  const evRec = await readEventOne(evId);
  const refused = await saveEvent({ ...evRec, start: "16:00", end: "18:00" }, undefined);
  const rolesNow = (await V.adminVolEvent.run({ body: { id: evId }, session: sess(SUPER) })).setup.roles;
  const moved = await eventRoutes.adminSaveEvent.run({ body: { event: { ...evRec, start: "16:00", end: "18:00" }, vol: { mode: "volunteer", setup: { roles: rolesNow }, confirm: true, baseSrev: refused.volConfirm ? refused.volConfirm.baseSrev : 0 } }, session: sess(SUPER) });
  check("the event is then moved to 16:00 by the confirmed edit", moved.ok !== false && (await anchorOf(evId)).start === "16:00", moved && moved.error);
  const rolled = await contentRoutes.adminRollbackSite.run({ body: { v: snap.version, apply: true }, session: sess(SUPER) });
  check("the whole-site rollback applies", rolled.applied === true, JSON.stringify(rolled).slice(0, 200));
  check("the event is back at 10:00 and the anchor followed it", (await readEventOne(evId)).start === "10:00" && (await anchorOf(evId)).start === "10:00", JSON.stringify(await anchorOf(evId)));
  check("the event is not Moving and Ava sees 10:00", (await movingOf(evId)) === false && hhmm((await memberShift(evId)).shift.startsAt) === "10:00");
}

console.log(`\n${"=".repeat(70)}`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
