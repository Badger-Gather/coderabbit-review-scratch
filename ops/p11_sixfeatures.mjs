/* P11 — the six things he asked for on 1 August 2026, end to end.
 *
 * Every one of them is a WRITE path with an undo, so the assertions are shaped around the undo
 * rather than the write: the interesting question is never "did it save", it is "can this be
 * put back, and is the thing it was put back from still there".
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
/* DATA-002 + the floor, 4 September 2026 — A LINKS SAVE CARRIES THE LIST IT IS SHOWING.
   `adminSaveLinks` stores DIFFERENCES: a shipped row the save leaves out is a row the director
   took off the site. This probe used to send a registry of one row, which on the live site
   would have hidden the other seventy-five — silently, until finding 6 of the 4 September
   review; and since the floor went in it is refused by name and by count instead. So the probe
   sends what a director's pane sends: the shipped registry, plus its own row. */
import { shippedList as __shippedList } from "../netlify/lib/builtin-lists.mjs";
const probeRegistry = (row) => ({ entries: __shippedList("links").concat([row]) });
import { parseCsv, csvCell } from "../netlify/lib/csv.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, then save and roll back events and links, and snapshot and ROLL BACK THE WHOLE SITE");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const USER = "director@wisc.edu";
let pass = 0, fail = 0;
const out = [];
const check = (n, ok, d = "") => {
  out.push(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};
let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar = `bsi_sess=${m[1]}`;
  const out = await res.json();
  /* L2 · the post-sign-in sequence, walked the way a member walks it: ask what is outstanding,
     and agree only if something is. The router refuses every action outside PRE_ACCEPTANCE_OK
     (netlify/lib/notice.mjs) until this account has agreed to the CURRENT notice, so a rig that
     signs in and never agrees measures the gate rather than the thing it came to test.
     ONLY IF OUTSTANDING, and that is not tidiness: `acceptNotice` is a write and every write
     goes in the edit log, so agreeing on every sign-in would put a row in the log next to a
     `login` — which ops/p5_editlog.mjs correctly reads as "signing in wrote something".
     This weakens nothing. It is the same two tier-`user` actions the screen will call, over the
     same session; ops/_probe_accept.mjs is what proves the refusal still bites. */
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}
const cell = (v) => (/[",\n\r]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));

console.log(`\nP11 — events file, training file, site rollback, rate limiter — ${SITE}\n${"=".repeat(64)}`);
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const si = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first, exactly as a real first sign-in
   would; changePassword is on the gate's allowlist, so this is the one call that
   can run. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });
if (!si.ok) { console.log("could not sign in:", JSON.stringify(si)); process.exit(1); }

/* ---- 1. events out and in ---- */
await api("adminSaveEvent", { event: { name: "Fixture Training Night", date: "2026-09-15",
  type: "Training", location: "Union South", whoFor: "Everyone", tags: ["Setup"] } });
const dl = await api("adminEventsCsv");
check("the events file downloads", dl.ok === true && typeof dl.csv === "string", dl.error || "");
const head = String(dl.csv || "").split("\n")[0].split(",");
check("the events file carries the event's whole shape", head.length >= 15, `${head.length} columns`);
for (const c of ["name", "date", "location", "tags", "duties", "signupurl"]) {
  check(`the events file has a "${c}" column`, head.map((h) => h.toLowerCase()).includes(c));
}
/* THE ROUND TRIP, and it is the assertion that matters — the resource list shipped an export
   that silently dropped thirty fields and a row-count check would have passed over all of it. */
const back = await api("adminImportEvents", { csv: dl.csv, apply: false });
check("downloading and uploading the same events file changes NOTHING",
      back.ok === true && !(back.preview.added || []).length &&
      !(back.preview.changed || []).length && !(back.preview.removed || []).length,
      JSON.stringify((back.preview || {}).changed || []).slice(0, 200));

const renamed = dl.csv.replace("Fixture Training Night", "Fixture Training Evening");
const applied = await api("adminImportEvents", { csv: renamed, apply: true });
check("an edited events file applies", applied.ok === true, applied.error || "");
check("the change is reported by name and field",
      (applied.preview.changed || []).some((c) => (c.fields || []).includes("name")),
      JSON.stringify(applied.preview.changed || []).slice(0, 200));

/* A row with no id is a NEW event — adding events in a spreadsheet is most of the point. */
const addedCsv = dl.csv + "\n" + ["", cell("Added From The File"), "Training", "2026-10-01",
  "", "", "", "", "", "", "", "", "", "", "", "published"].join(",");
const addRes = await api("adminImportEvents", { csv: addedCsv, apply: false });
check("a row with no id adds a new event rather than being refused",
      addRes.ok === true && (addRes.preview.added || []).includes("Added From The File"),
      JSON.stringify((addRes.preview || {}).added || []));
/* And the form's own rules still apply, because the import goes through the same cleanEvent. */
const badDate = dl.csv.replace("2026-09-15", "next Tuesday");
const badRes = await api("adminImportEvents", { csv: badDate, apply: false });
check("a file cannot put a bad date on the site", badRes.ok === false, JSON.stringify(badRes).slice(0, 140));

const evVers = await api("eventVersions");
check("the events list keeps a history", evVers.ok === true && (evVers.versions || []).length >= 2);
const start = (evVers.versions || []).find((v) => /before the first change/i.test(v.source || ""));
check("a starting point was backfilled", !!start, JSON.stringify((evVers.versions || []).map((v) => v.source)));
const rb = await api("adminRollbackEvents", { v: start.v, apply: true });
check("the events list rolls back", rb.ok === true && rb.applied === true, rb.error || "");
const after = await api("eventVersions");
check("rolling back the events list is a NEW version, not an erasure",
      (after.versions || []).some((v) => v.v === Number(applied.version)));

/* ---- 1b. hiding an event, and who hid it and when (EV-10, his answer of 7 Oct 2026) ----
   Hide, never delete: a hidden event comes back by Show with its fields intact, and while it is
   hidden the record says who hid it and when, for Admin › Events — by the Hide button, by a save,
   and by a file. A copy of a hidden event stays hidden with a stamp of its own. The Mock's half is
   walked in the browser; this is the server's. */
const evOf = (r, id) => ((r && r.events) || []).find((e) => e.id === id);
const target = ((await api("events")).events || []).find((e) => e.status === "published");
const hid = await api("adminHideEvent", { id: target && target.id, hidden: true });
const hidRow = evOf(hid, target && target.id);
check("hiding an event stamps who hid it and when",
      !!hidRow && hidRow.status === "withdrawn" && hidRow.hiddenBy === USER && !isNaN(Date.parse(hidRow.hiddenAt || "")),
      JSON.stringify(hidRow ? { status: hidRow.status, hiddenBy: hidRow.hiddenBy, hiddenAt: hidRow.hiddenAt } : null));
const firstStamp = hidRow && hidRow.hiddenAt;
await new Promise((r) => setTimeout(r, 25));
const againRow = evOf(await api("adminHideEvent", { id: target && target.id, hidden: true }), target && target.id);
check("hiding it again keeps the first stamp", !!againRow && !!firstStamp && againRow.hiddenAt === firstStamp,
      JSON.stringify({ first: firstStamp, now: againRow && againRow.hiddenAt }));
const savedRow = evOf(await api("adminSaveEvent", { event: { ...againRow } }), target && target.id);
check("saving a hidden event keeps who hid it and when",
      !!savedRow && savedRow.status === "withdrawn" && savedRow.hiddenBy === USER && savedRow.hiddenAt === firstStamp,
      JSON.stringify(savedRow ? { status: savedRow.status, hiddenBy: savedRow.hiddenBy, hiddenAt: savedRow.hiddenAt } : null));
const dup = await api("adminDuplicateEvent", { id: target && target.id });
const copyRow = ((dup.events || [])).find((e) => e.id !== (target && target.id) && e.name === `${target && target.name} (copy)`);
check("a copy of a hidden event stays hidden, with a stamp of its own",
      !!copyRow && copyRow.status === "withdrawn" && copyRow.hiddenBy === USER && !!copyRow.hiddenAt && copyRow.hiddenAt !== firstStamp,
      JSON.stringify(copyRow ? { status: copyRow.status, hiddenBy: copyRow.hiddenBy, hiddenAt: copyRow.hiddenAt } : null));
const shownRow = evOf(await api("adminHideEvent", { id: target && target.id, hidden: false }), target && target.id);
check("showing it again takes the stamp off and brings it back whole",
      !!firstStamp && !!shownRow && shownRow.status === "published" && !("hiddenBy" in shownRow) && !("hiddenAt" in shownRow) &&
      ["name", "date", "start", "end", "location", "type"].every((k) => shownRow[k] === target[k]),
      JSON.stringify(shownRow ? { status: shownRow.status, hiddenBy: shownRow.hiddenBy, name: shownRow.name } : null));
/* the file path: the same events file, with one row's status changed to the stored word for hidden */
const fileRows = parseCsv((await api("adminEventsCsv")).csv || "");
const fh = (fileRows[0] || []).map((h) => String(h).trim().toLowerCase());
const fRow = fileRows.find((r) => r[fh.indexOf("id")] === (target && target.id));
if (fRow) fRow[fh.indexOf("status")] = "withdrawn";
const viaFile = await api("adminImportEvents", { csv: fileRows.map((r) => r.map(csvCell).join(",")).join("\n"), apply: true });
const fileRow = evOf(await api("events"), target && target.id);
check("a file that hides an event stamps whoever imported it",
      viaFile.ok === true && !!fileRow && fileRow.status === "withdrawn" && fileRow.hiddenBy === USER && !!fileRow.hiddenAt && fileRow.hiddenAt !== firstStamp,
      JSON.stringify({ ok: viaFile.ok, error: viaFile.error, row: fileRow ? { status: fileRow.status, hiddenBy: fileRow.hiddenBy, hiddenAt: fileRow.hiddenAt } : null }));
await api("adminHideEvent", { id: target && target.id, hidden: false });

/* ---- 1c. a draft with a publish date (EV-14, his answer of 7 Oct 2026) ----
   Members are not sent an event before its publish date, in Central time; a director is, with the date; a date
   after the event, or one written another way, is refused in the server's words; and the event reward pays
   nothing for an event members cannot see — a scheduled one or a hidden one — while a visible one pays as before. */
const chiDay = (off = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" })
  .format(new Date(Date.now() + off * 864e5));
const evDay = chiDay(20), pubDay = chiDay(10);
const sched = await api("adminSaveEvent", { event: { name: "Scheduled probe", date: evDay, type: "Training",
  location: "Union South", publishAt: pubDay } });
const schedRow = (sched.events || []).find((e) => e.name === "Scheduled probe");
check("a director saves a draft with a publish date and is sent it with that date",
      sched.ok === true && !!schedRow && schedRow.publishAt === pubDay, JSON.stringify({ ok: sched.ok, error: sched.error, publishAt: schedRow && schedRow.publishAt }));
const late = await api("adminSaveEvent", { event: { name: "Too late probe", date: evDay, type: "Training",
  location: "Union South", publishAt: chiDay(30) } });
check("a publish date after the event is refused in the server's words",
      late.ok === false && late.error === "Unable to Save. Choose a publish date on or before the event.", JSON.stringify(late).slice(0, 160));
const shape = await api("adminSaveEvent", { event: { name: "Shape probe", date: evDay, type: "Training",
  location: "Union South", publishAt: "next week" } });
check("a publish date written another way is refused in the server's words",
      shape.ok === false && shape.error === "Unable to Save. Write the publish date as 2026-09-15.", JSON.stringify(shape).slice(0, 160));
/* one plain event a member can see, so "visible still pays" is measured against a real one */
await api("adminSaveEvent", { event: { name: "Visible probe", date: evDay, type: "Training", location: "Union South" } });
await api("adminHideEvent", { id: target && target.id, hidden: true });
const MEM = "p11-member@wisc.edu", MEM_PW = "local-p11-1";
const madeMem = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" +
  [MEM, "Mem Ber", "member", MEM_PW].map(cell).join(",") + "\n", apply: true, only: [MEM] });
const memIn = await api("login", { username: MEM, password: MEM_PW });
/* CF-5: the member completes the remedy too; her later sign-ins use the chosen
   password. */
await api("changePassword", { current: MEM_PW, next: MEM_PW + "-chosen-1" });
check("a member account signs in for the next four", madeMem.ok === true && memIn.ok === true, JSON.stringify({ made: madeMem.error, login: memIn.error }));
const memEvs = (await api("events")).events || [];
check("a member is not sent the scheduled event, nor the hidden one",
      memEvs.some((e) => e.name === "Visible probe") && !memEvs.some((e) => e.name === "Scheduled probe" || e.id === (target && target.id)),
      JSON.stringify(memEvs.map((e) => e.name)).slice(0, 200));
check("no event a member is sent carries a publish date or a hidden stamp",
      !memEvs.some((e) => "publishAt" in e || "hiddenBy" in e || "hiddenAt" in e));
const rwSched = await api("rewardEvent", { eventId: schedRow && schedRow.id, act: "details" });
const rwHid = await api("rewardEvent", { eventId: target && target.id, act: "details" });
check("the event reward pays nothing for a scheduled event or a hidden one",
      rwSched.ok === false && rwHid.ok === false, JSON.stringify({ sched: rwSched, hidden: rwHid }).slice(0, 200));
const shownEv = memEvs.find((e) => e.name === "Visible probe");
const rwOk = await api("rewardEvent", { eventId: shownEv && shownEv.id, act: "details" });
check("an event a member can see still answers as before", rwOk.ok === true, JSON.stringify(rwOk).slice(0, 160));
await api("login", { username: USER, password: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminHideEvent", { id: target && target.id, hidden: false });
const today = await api("adminSaveEvent", { event: { ...schedRow, publishAt: chiDay(0) } });
await api("login", { username: MEM, password: MEM_PW + "-chosen-1" });
const memEvs2 = (await api("events")).events || [];
check("on its publish date the member is sent it, without the date",
      today.ok === true && memEvs2.some((e) => e.name === "Scheduled probe" && !("publishAt" in e)),
      JSON.stringify({ save: today.error, names: memEvs2.map((e) => e.name) }).slice(0, 200));
await api("login", { username: USER, password: fx.DEMO_PASSWORD + "-chosen-1" });

/* ---- 1d. saved rooms (EV-14, his answer of 7 Oct 2026: "saved rooms you pick instead of typing") ----
   Until anybody saves the list, a director is sent the rooms the events already name; a save keeps one spelling
   per room and drops a blank, and is what a director is sent from then on; sixty-one rooms are refused in the
   server's words; a member's payload does not carry the list, and a member cannot save one. */
const r0 = await api("events");
check("before any save, a director is sent the rooms the events name",
      Array.isArray(r0.rooms) && r0.rooms.includes("Union South"), String(JSON.stringify(r0.rooms ?? null)).slice(0, 160));
const saveR = await api("adminSaveEventRooms", { rooms: ["  Union South ", "union south", "SAC Caucus Room", ""] });
check("a save trims, keeps one spelling per room and drops a blank",
      saveR.ok === true && JSON.stringify(saveR.rooms) === JSON.stringify(["Union South", "SAC Caucus Room"]), JSON.stringify(saveR).slice(0, 200));
const r1 = await api("events");
check("the saved list is what a director is sent from then on",
      JSON.stringify(r1.rooms) === JSON.stringify(["Union South", "SAC Caucus Room"]), JSON.stringify(r1.rooms));
const many = await api("adminSaveEventRooms", { rooms: Array.from({ length: 61 }, (_, i) => "Room " + i) });
check("sixty-one rooms are refused in the server's words",
      many.ok === false && many.error === "Unable to Save. Keep it to 60 rooms. Delete one you no longer use first.", JSON.stringify(many).slice(0, 160));
await api("login", { username: MEM, password: MEM_PW + "-chosen-1" });
const memR = await api("events");
const memSave = await api("adminSaveEventRooms", { rooms: ["A Member's Room"] });
check("a member's payload does not carry the rooms, and a member cannot save them",
      memR.ok === true && !("rooms" in memR) && memSave.ok === false, JSON.stringify({ rooms: memR.rooms, save: memSave }).slice(0, 200));
await api("login", { username: USER, password: fx.DEMO_PASSWORD + "-chosen-1" });

/* ---- 1e. paste rows into Bulk Add (EV-11, his answer of 7 Oct 2026: "Paste rows … each previewed before anything saves") ----
   EV-11's own Accept lines: three pasted rows with one malformed — two show as add, one shows the named error, Apply adds
   two; checking saves nothing; rows copied out of the workbook, ids and all, are each an add with a new id and change
   nothing; Apply, then restore: the events match their pre-Apply state exactly. */
const idsOf = async () => ((await api("events")).events || []).map((e) => e.id).sort();
const beforeP = await idsOf();
const tsv = ["name\ttype\tdate\tlocation",
  `Paste One\tTraining\t${chiDay(30)}\tUnion South`,
  "Paste Two\tTraining\t\tUnion South",
  `Paste Three\tTraining\t${chiDay(31)}\tUnion South`].join("\n");
const pvP = await api("adminPasteEvents", { text: tsv, apply: false });
check("three pasted rows with one malformed: two to add, the third skipped with its named reason",
      pvP.ok === true && pvP.preview.added.length === 2 && pvP.preview.skipped.length === 1 &&
      pvP.preview.skipped[0].row === 3 && /^Row 3 of the file needs a date/.test(pvP.preview.skipped[0].reason),
      JSON.stringify(pvP).slice(0, 300));
check("checking the rows saves nothing", JSON.stringify(await idsOf()) === JSON.stringify(beforeP));
const apP = await api("adminPasteEvents", { text: tsv, apply: true });
const afterP = (await api("events")).events || [];
check("Apply adds the two, and nothing else moves",
      apP.ok === true && apP.added === 2 && afterP.length === beforeP.length + 2 &&
      afterP.filter((e) => e.name === "Paste One" || e.name === "Paste Three").length === 2 && !afterP.some((e) => e.name === "Paste Two") &&
      beforeP.every((id) => afterP.some((e) => e.id === id)), JSON.stringify({ ok: apP.ok, error: apP.error, added: apP.added }));
const wbRows = parseCsv((await api("adminEventsCsv")).csv || "").slice(1, 3);
const wbIds = wbRows.map((r) => r[0]);
const wbText = wbRows.map((r) => r.map(csvCell).join(",")).join("\n");
const pvW = await api("adminPasteEvents", { text: wbText, apply: false });
check("rows copied out of the workbook, ids and no header, each show as an add",
      pvW.ok === true && pvW.preview.added.length === wbRows.length && !pvW.preview.skipped.length, JSON.stringify(pvW).slice(0, 300));
const apW = await api("adminPasteEvents", { text: wbText, apply: true });
const afterW = (await api("events")).events || [];
check("... each with a new id, and the events they were copied from are still one apiece",
      apW.ok === true && afterW.length === afterP.length + wbRows.length && wbIds.every((id) => afterW.filter((e) => e.id === id).length === 1),
      JSON.stringify({ ok: apW.ok, n: afterW.length, was: afterP.length }));
const backP = await api("adminRollbackEvents", { v: apW.version, apply: true });
const restoredP = await idsOf();
check("Apply, then restore: the events match their pre-Apply state exactly",
      backP.ok === true && JSON.stringify(restoredP) === JSON.stringify(afterP.map((e) => e.id).sort()), JSON.stringify({ ok: backP.ok, n: restoredP.length }));
const noRowsP = await api("adminPasteEvents", { text: "   ", apply: false });
check("an empty paste is refused in the server's words",
      noRowsP.ok === false && noRowsP.error === "Unable to Check. Paste at least one row.", JSON.stringify(noRowsP));

/* ---- 1f. the events settings (EV-13, his answer of 7 Oct 2026: build the settings screen) ----
   Nothing is stored until a super admin changes something, so the first answer is every default. A save names only
   what it changes and leaves the rest; null puts one back, an area's drawing too; each of the five refusals is in the
   server's words and changes nothing. A member is sent the settings, because their cards are drawn with them, but not
   the choices, and cannot save; nor can a director (decision D60). Then the two halves: the Mock's helpers are lifted
   out of repo/assets/js/app.js and run beside netlify/lib/evsettings.mjs over one set of cases, and every answer must
   match — and a copy with one rule broken must not. */
const EVSET = await import("../netlify/lib/evsettings.mjs");
const evsCanon = (v) => (Array.isArray(v) ? v.map(evsCanon)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, evsCanon(v[k])])) : v);
const evsSame = (a, b) => JSON.stringify(evsCanon(a)) === JSON.stringify(evsCanon(b));
const evs0 = await api("events");
check("before any save, nothing is stored and every setting draws its default",
      evs0.ok === true && evsSame(evs0.settings, {}), JSON.stringify(evs0.settings ?? null));
check("a super admin is sent what each setting may be",
      evsSame(evs0.settingChoices, EVSET.EV_SETTING_CHOICES), String(JSON.stringify(evs0.settingChoices ?? null)).slice(0, 200));
const evsS1 = await api("adminSaveEventSettings", { settings: { cardSize: "comfortable" } });
const evsS2 = await api("adminSaveEventSettings", { settings: { highlightStrength: "strong", drawings: { ws: "union" } } });
check("a save names what it changes and leaves the rest as stored",
      evsS1.ok === true && evsS2.ok === true &&
      evsSame(evsS2.settings, { cardSize: "comfortable", highlightStrength: "strong", drawings: { ws: "union" } }),
      JSON.stringify({ one: evsS1, two: evsS2 }).slice(0, 300));
const evsRows = (await api("adminEdits", { what: "adminSaveEventSettings" })).edits || [];
check("Change History records each setting the save named, before and after, null for the default",
      evsRows.length >= 2 && evsRows[0].label === "Event settings changed" &&
      evsSame(evsRows[0].prev, { highlightStrength: null, drawings: { ws: { drawing: null } } }) &&
      evsSame(evsRows[0].next, { highlightStrength: "strong", drawings: { ws: { drawing: "union" } } }),
      JSON.stringify(evsRows[0] || null).slice(0, 300));
const evsS3 = await api("adminSaveEventSettings", { settings: { cardSize: null, drawings: { ws: null } } });
check("null puts a setting back to its default, and an area's drawing too",
      evsS3.ok === true && evsSame(evsS3.settings, { highlightStrength: "strong" }), JSON.stringify(evsS3).slice(0, 200));
for (const [change, words] of [
  [{}, "Unable to Save. No setting was sent."],
  [{ cardSize: "huge" }, "Unable to Save. That is not one of the choices."],
  [{ cardSize: "comfortable", colour: "red" }, "Unable to Save. That setting does not exist."],
  [{ drawings: { nowhere: "union" } }, "Unable to Save. That area does not exist."],
  [{ drawings: { ws: "eiffel" } }, "Unable to Save. That is not one of the drawings."],
]) {
  const r = await api("adminSaveEventSettings", { settings: change });
  check(`refused in the server's words: "${words}"`, r.ok === false && r.error === words, JSON.stringify(r).slice(0, 160));
}
check("... and none of the five changed anything, the half-good one included",
      evsSame((await api("events")).settings, { highlightStrength: "strong" }));
await api("login", { username: MEM, password: MEM_PW + "-chosen-1" });
const evsMem = await api("events");
const evsMemSave = await api("adminSaveEventSettings", { settings: { cardSize: "comfortable" } });
check("a member is sent the settings their cards are drawn with, not the choices, and cannot save",
      evsMem.ok === true && evsSame(evsMem.settings, { highlightStrength: "strong" }) && !("settingChoices" in evsMem) && evsMemSave.ok === false,
      JSON.stringify({ settings: evsMem.settings, choices: "settingChoices" in evsMem, save: evsMemSave }).slice(0, 200));
await api("login", { username: USER, password: fx.DEMO_PASSWORD + "-chosen-1" });
const DIR = "p11-director@wisc.edu", DIR_PW = "local-p11-2";
const evsDirMade = await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\n" +
  [DIR, "Dee Rector", "director", DIR_PW].map(cell).join(",") + "\n", apply: true, only: [DIR] });
const evsDirIn = await api("login", { username: DIR, password: DIR_PW });
/* CF-5: the director completes the remedy too, so the refusal below measures the
   tier and not the gate. */
await api("changePassword", { current: DIR_PW, next: DIR_PW + "-chosen-1" });
const evsDirSave = await api("adminSaveEventSettings", { settings: { cardSize: "comfortable" } });
check("a director cannot save them either: a super admin's job (decision D60)",
      evsDirMade.ok === true && evsDirIn.ok === true && evsDirSave.ok === false,
      JSON.stringify({ made: evsDirMade.error, login: evsDirIn.error, save: evsDirSave }).slice(0, 200));
await api("login", { username: USER, password: fx.DEMO_PASSWORD + "-chosen-1" });

/* THE TWO HALVES, OVER ONE SET OF CASES. Each Mock helper is sliced out of app.js and evaluated with the two lists it
   reads; a slice that stops matching is a FAIL, never a quiet pass. */
const evsApp = fs.readFileSync(path.join(HERE, "..", "repo", "assets", "js", "app.js"), "utf8");
const evsSlice = (re, what) => {
  const m = evsApp.match(re);
  check(`the Mock's ${what} was found in app.js`, !!m, "the slice pattern stopped matching — repair it rather than trusting the run");
  return m ? m[0] : "";
};
const evsMockSrc = [
  evsSlice(/ {2}var EV_LANDMARKS = \[[\s\S]*?\];/, "drawing list"),
  evsSlice(/ {4}var MOCK_EV_TEAMS = \[[^\n]*\];/, "area list"),
  evsSlice(/ {4}var MOCK_EV_SETTING_CHOICES = \{[\s\S]*?\};/, "settings and their choices"),
  evsSlice(/ {4}function mockEvIsObj\(v\) \{[^\n]*\}/, "object test"),
  evsSlice(/ {4}function mockEvSettingsClean\(raw\) \{[\s\S]*?\n {4}\}/, "clean"),
  evsSlice(/ {4}function mockEvSettingsMerge\(stored, change\) \{[\s\S]*?\n {4}\}/, "merge"),
  evsSlice(/ {4}function mockEvSettingsLog\(was, now, change\) \{[\s\S]*?\n {4}\}/, "Change History record"),
].join("\n");
const evsHalf = (src) => new Function(src + "\nreturn { choices: MOCK_EV_SETTING_CHOICES, clean: mockEvSettingsClean, merge: mockEvSettingsMerge, log: mockEvSettingsLog };")();
const evsRun = (half) => EVS_CASES.map(([stored, change]) => {
  const was = half.clean(stored);
  const r = half.merge(was, change);
  return r.problem ? { problem: r.problem } : { settings: r.settings, log: half.log(was, r.settings, change) };
});
const EVS_CASES = [
  [{}, { cardSize: "comfortable" }], [{ cardSize: "comfortable" }, { cardSize: null }], [{ cardSize: "comfortable" }, { cardSize: "" }],
  [{}, { highlightStrength: "soft", watermarkStrength: "strong", watermarkSize: "large", watermarkColour: "red", weeklyMeetingsInMonth: "on", weekends: "show" }],
  [{ watermarkSize: "large" }, { watermarkSize: "medium", weekends: "auto" }],
  [{}, { drawings: { ws: "union", other: "arch" } }], [{ drawings: { ws: "union" } }, { drawings: { ws: null, craft: "animals" } }],
  [{ drawings: { ws: "union" } }, { drawings: { ws: "" } }], [{ cardSize: "comfortable", drawings: { biz: "lady" } }, { weekends: "show" }],
  [{}, {}], [{}, null], [{}, []], [{}, "cardSize"], [{}, { drawings: {} }], [{}, { drawings: [] }], [{}, { drawings: null }],
  [{}, { cardSize: "huge" }], [{}, { cardSize: "constructor" }], [{}, { cardSize: 1 }], [{}, { toString: "x" }],
  [{}, JSON.parse('{"__proto__": {"cardSize": "comfortable"}}')], [{}, JSON.parse('{"drawings": {"__proto__": "union"}}')],
  [{}, { drawings: { toString: "union" } }], [{}, { drawings: { ws: "toString" } }], [{}, { drawings: { nowhere: "union" } }],
  [{}, { cardSize: "comfortable", colour: "red" }], [{}, { drawings: { ws: "union", nowhere: "arch" } }],
  [{ cardSize: "huge", junk: 1, drawings: { ws: "eiffel", craft: "union", nowhere: "arch" } }, { weekends: "show" }],
  [null, { weekends: "show" }], ["text", { weekends: "show" }], [[1, 2], { weekends: "show" }],
  [{ drawings: [1] }, { watermarkColour: "grey" }],
];
let evsMock = null;
try { evsMock = evsHalf(evsMockSrc); } catch (err) { check("the Mock's settings helpers evaluate", false, String(err)); }
const evsSrvHalf = { choices: EVSET.EV_SETTING_CHOICES, clean: EVSET.cleanEvSettings, merge: EVSET.mergeEvSettings, log: EVSET.evSettingsLog };
const evsSrvAns = evsRun(evsSrvHalf);
const evsKinds = new Set(evsSrvAns.map((a) => a.problem || "saved"));
check(`the cases reach every answer: a save and all five refusals (${EVS_CASES.length} cases)`,
      EVS_CASES.length >= 30 && ["saved", "empty", "key", "choice", "team", "drawing"].every((k) => evsKinds.has(k)), JSON.stringify([...evsKinds]));
if (evsMock) {
  check("the Mock offers the same settings and choices", evsSame(evsMock.choices, EVSET.EV_SETTING_CHOICES));
  const evsMockAns = evsRun(evsMock);
  const evsDiff = evsSrvAns.findIndex((a, i) => !evsSame(a, evsMockAns[i]));
  check("the Mock answers every case exactly as the server does", evsDiff === -1,
        evsDiff === -1 ? "" : JSON.stringify({ case: EVS_CASES[evsDiff], server: evsSrvAns[evsDiff], mock: evsMockAns[evsDiff] }).slice(0, 300));
  const evsBrokenSrc = evsMockSrc.replace('if (v == null || v === "") delete next[k];', 'if (v == null) delete next[k];');
  check("... and a Mock copy with one rule broken is caught by the same comparison",
        evsBrokenSrc !== evsMockSrc && !evsSame(evsSrvAns, evsRun(evsHalf(evsBrokenSrc))), "the break was not applied or not caught");
}
const evsBack = await api("adminSaveEventSettings", { settings: { highlightStrength: null } });
check("put back: nothing stored", evsBack.ok === true && evsSame(evsBack.settings, {}), JSON.stringify(evsBack).slice(0, 160));

/* ---- 1g. the type and role sheets keep their colour (EVENTS-FILE-HUE, 11 Oct 2026) ----
   `hue` joined both list sheets on 16 September 2026 and the file has carried it out ever since; the upload built each
   row without it, so every upload put a type or role with a colour of its own back to its team's colour, and named it
   as changed when nothing in the file had changed. The file's rule is now the screen's (adminSaveEventTaxonomies): a
   sheet with no hue column keeps what each row had, an empty cell clears it, and a team id sets it. Every case starts
   from the same two colours, given on the screen. */
const hx0 = await api("events");
const hxType = (hx0.types || [])[0] || {}, hxRole = (hx0.tags || [])[0] || {};
check("the rig has a type and a role to colour", !!hxType.id && !!hxRole.id,
      JSON.stringify({ types: (hx0.types || []).length, roles: (hx0.tags || []).length }));
const hxHue = (r, list, id) => (((r && r[list]) || []).find((t) => String(t.id) === String(id)) || {}).hue;
const hxPaint = (typeHue, roleHue) => api("adminSaveEventTaxonomies", {
  types: (hx0.types || []).map((t) => (t.id === hxType.id ? { ...t, hue: typeHue } : t)),
  tags: (hx0.tags || []).map((t) => (t.id === hxRole.id ? { ...t, hue: roleHue } : t)) });
const hxSheet = (csv, edit) => {
  const rows = parseCsv(csv || ""), h = (rows[0] || []).map((c) => String(c).trim().toLowerCase());
  return edit(rows, h.indexOf("id"), h.indexOf("hue")).map((r) => r.map(csvCell).join(",")).join("\n");
};
const hxCell = (csv, id, value) => hxSheet(csv, (rows, idAt, hueAt) =>
  rows.map((r, i) => (i && r[idAt] === String(id) ? r.map((c, j) => (j === hueAt ? value : c)) : r)));
const hxNoHue = (csv) => hxSheet(csv, (rows, idAt, hueAt) => rows.map((r) => r.filter((_, j) => j !== hueAt)));
const hxRead = (csv, id) => {
  const rows = parseCsv(csv || ""), h = (rows[0] || []).map((c) => String(c).trim().toLowerCase());
  const r = rows.find((x, i) => i && x[h.indexOf("id")] === String(id));
  return r && h.includes("hue") ? r[h.indexOf("hue")] : undefined;
};
const hxNamed = (res) => ((((res.preview || {}).types || {}).changed || []).includes(hxType.label) &&
                          (((res.preview || {}).roles || {}).changed || []).includes(hxRole.label));
const hxPainted = await hxPaint("eng", "biz");
check("the screen gives a type and a role a colour of their own",
      hxPainted.ok === true && hxHue(hxPainted, "types", hxType.id) === "eng" && hxHue(hxPainted, "tags", hxRole.id) === "biz",
      JSON.stringify({ ok: hxPainted.ok, error: hxPainted.error }));
const hxFile = await api("adminEventsCsv");
check("the file goes out with both colours in their hue columns",
      hxRead(hxFile.typesCsv, hxType.id) === "eng" && hxRead(hxFile.rolesCsv, hxRole.id) === "biz",
      JSON.stringify({ type: hxRead(hxFile.typesCsv, hxType.id), role: hxRead(hxFile.rolesCsv, hxRole.id) }));
const hxSame = { csv: hxFile.csv, typesCsv: hxFile.typesCsv, rolesCsv: hxFile.rolesCsv };
const hxPv = await api("adminImportEvents", { ...hxSame, apply: false });
check("uploading that file unchanged names no type and no role as changed",
      hxPv.ok === true && !(((hxPv.preview || {}).types || {}).changed || [1]).length &&
      !(((hxPv.preview || {}).roles || {}).changed || [1]).length,
      JSON.stringify({ ok: hxPv.ok, error: hxPv.error, types: ((hxPv.preview || {}).types || {}).changed,
                       roles: ((hxPv.preview || {}).roles || {}).changed }));
const hxUpload = async (edit) => {
  await hxPaint("eng", "biz");
  const f = await api("adminEventsCsv");
  const res = await api("adminImportEvents", { csv: f.csv, typesCsv: edit(f.typesCsv, hxType.id),
                                               rolesCsv: edit(f.rolesCsv, hxRole.id), apply: true });
  const now = await api("events");
  return { ok: res.ok, error: res.error, named: hxNamed(res),
           type: hxHue(now, "types", hxType.id), role: hxHue(now, "tags", hxRole.id) };
};
const hxKept = await hxUpload((csv) => csv);
check("... and applying it keeps both colours", hxKept.ok === true && hxKept.type === "eng" && hxKept.role === "biz",
      JSON.stringify(hxKept));
const hxOld = await hxUpload((csv) => hxNoHue(csv));
check("a file with no hue column, as downloaded before 16 September, keeps both colours",
      hxOld.ok === true && hxOld.type === "eng" && hxOld.role === "biz", JSON.stringify(hxOld));
const hxClear = await hxUpload((csv, id) => hxCell(csv, id, ""));
check("an empty hue cell clears the colour, and the check names both as changed",
      hxClear.ok === true && hxClear.type === "" && hxClear.role === "" && hxClear.named, JSON.stringify(hxClear));
const hxSet = await hxUpload((csv, id) => hxCell(csv, id, "exec"));
check("a team id in the hue cell sets that colour, and the check names both as changed",
      hxSet.ok === true && hxSet.type === "exec" && hxSet.role === "exec" && hxSet.named, JSON.stringify(hxSet));
const hxBack = await hxPaint(hxType.hue || "", hxRole.hue || "");
check("put back: both colours as they were",
      hxBack.ok === true && (hxHue(hxBack, "types", hxType.id) || "") === (hxType.hue || "") &&
      (hxHue(hxBack, "tags", hxRole.id) || "") === (hxRole.hue || ""), JSON.stringify({ ok: hxBack.ok, error: hxBack.error }));

/* ---- 1h. the preview reads the other three sheets as the site does (EVENTS-FILE-MOCK, 11 Oct 2026) ----
   The server's import takes the weekly, type and role sheets with the events one, and creates a type or a role the
   events sheet names that the site does not have; until 11 October the Mock's took the events sheet alone and created
   nothing. The Mock's copy of the server's rules, the EVENTS-FILE-MOCK block in repo/assets/js/app.js, is lifted out
   with the helpers it reads and run over the same uploads the server is sent here. Every case must get the same
   answer from both halves, the same refusal word for word or the same lists on the check step, and a copy with one
   rule broken must not. One upload of all three sheets is then applied, what the server stored is compared with what
   the Mock would store, and the three lists are put back. */
const efMissing = [];
const efPart = (re, what) => { const m = evsApp.match(re); if (!m) efMissing.push(what); return m ? m[0] : ""; };
const efSrc = [
  efPart(/ {2}function ovText\(key\) \{[\s\S]*?\n {2}\}/, "ovText"),
  efPart(/ {2}function fmt\(key, tpl, vars\) \{[\s\S]*?\n {2}\}/, "fmt"),
  efPart(/ {2}function plainOnly\(s\) \{[\s\S]*?\n {2}\}/, "plainOnly"),
  efPart(/ {2}function reqPlainCap\(raw, max\) \{[\s\S]*?\n {2}\}/, "reqPlainCap"),
  efPart(/ {2}function csvUncell\(v\) \{[\s\S]*?\n {2}\}/, "csvUncell"),
  efPart(/ {2}function readCsvCell\(v\) \{[\s\S]*?\n {2}\}/, "readCsvCell"),
  efPart(/ {4}var MOCK_EV_TEAMS = \[[^\n]*\];/, "MOCK_EV_TEAMS"),
  efPart(/ {4}function mockTeamId\(raw\) \{[\s\S]*?\n {4}\}/, "mockTeamId"),
  efPart(/ {4}var MOCK_TIME_RE = [^\n]*;/, "MOCK_TIME_RE"),
  efPart(/ {4}function mockIsTime\(v\) \{[\s\S]*?\n {4}\}/, "mockIsTime"),
  efPart(/ {4}function mockNormaliseTime\(value\) \{[\s\S]*?\n {4}\}/, "mockNormaliseTime"),
  efPart(/ {4}var MOCK_WK_SKIP_MAX = \d+;/, "MOCK_WK_SKIP_MAX"),
  efPart(/ {4}var MOCK_WK_DOW = \[[^\n]*\];/, "MOCK_WK_DOW"),
  efPart(/ {4}function mockSkipDay\(d\) \{[\s\S]*?\n {4}\}/, "mockSkipDay"),
  efPart(/ {4}function mockKeptSkip\(raw\) \{[\s\S]*?\n {4}\}/, "mockKeptSkip"),
  efPart(/ {4}var MOCK_WK_KINDS = \[[^\n]*\];/, "MOCK_WK_KINDS"),
  efPart(/ {4}var WK_MAX_M = \d+;/, "WK_MAX_M"),
  efPart(/ {4}var WEEKLY_DEFAULT_M = \[[\s\S]*?\n {4}\];/, "WEEKLY_DEFAULT_M"),
  efPart(/ {8}var WK_COLS_M = \[[^\n]*\];/, "WK_COLS_M"),
  efPart(/ {8}var WK_OUT_COLS_M = [^\n]*;/, "WK_OUT_COLS_M"),
  efPart(/ {8}var TX_COLS_M = \[[^\n]*\];/, "TX_COLS_M"),
  efPart(/ {8}var RL_COLS_M = \[[^\n]*\];/, "RL_COLS_M"),
  efPart(/ {8}var wkKind = function \(k, dir\) \{[\s\S]*?\n {8}\};/, "wkKind"),
  efPart(/ {8}var parse = function \(text\) \{[\s\S]*?\n {8}\};/, "parse"),
  efPart(/ {8}\/\* ===== EVENTS-FILE-MOCK[\s\S]*?\n {8}var evSheetsM = function \(p, ctx\) \{[\s\S]*?\n {8}\};/, "the EVENTS-FILE-MOCK block"),
].join("\n");
check("the Mock's EVENTS-FILE-MOCK block and the 25 helpers it reads were found in app.js", !efMissing.length,
      "missing: " + efMissing.join(", ") + " — repair the slice rather than trusting the run");
const efHalf = (src) => new Function(src + "\nreturn { sheets: evSheetsM, mint: efMintM, now: efWeeklyNowM };")();
let efMock = null;
try { efMock = efHalf(efSrc); } catch (err) { check("the Mock's sheet-reading rules evaluate", false, String(err)); }

const ef0 = await api("events");
const efFile = await api("adminEventsCsv");
const W0 = efFile.weeklyCsv || "", T0 = efFile.typesCsv || "", R0 = efFile.rolesCsv || "";
check("the rig hands out all four sheets, and the weekly, type and role lists they are judged against",
      efFile.ok === true && [efFile.csv, W0, T0, R0].every((c) => typeof c === "string" && c.includes("\n")) &&
      (ef0.weekly || []).length > 0 && (ef0.types || []).length > 0 && (ef0.tags || []).length > 0,
      JSON.stringify({ ok: efFile.ok, error: efFile.error, weekly: (ef0.weekly || []).length,
                       types: (ef0.types || []).length, tags: (ef0.tags || []).length }));
const efRows = (csv) => parseCsv(csv || "");
const efAt = (rows, col) => (rows[0] || []).map((h) => String(h).trim().toLowerCase()).indexOf(col.toLowerCase());
const efEdit = (csv, edit) => edit(efRows(csv)).map((r) => r.map(csvCell).join(",")).join("\n");
const efSet = (csv, row, col, value) => efEdit(csv, (rows) => {
  const c = efAt(rows, col);
  return rows.map((r, i) => (i === row && c >= 0 ? r.map((x, j) => (j === c ? value : x)) : r));
});
const efDrop = (csv, col) => efEdit(csv, (rows) => { const c = efAt(rows, col); return rows.map((r) => r.filter((_, j) => j !== c)); });
const efAddCol = (csv, name, value) => efEdit(csv, (rows) => rows.map((r, i) => r.concat([i ? value : name])));
const efOmit = (csv, row) => efEdit(csv, (rows) => rows.filter((_, i) => i !== row));
const efAppend = (csv, cells) => efEdit(csv, (rows) => rows.concat([rows[0].map((h) => cells[String(h).trim().toLowerCase()] ?? "")]));
const efHeadAs = (csv, from, to) => efEdit(csv, (rows) =>
  [rows[0].map((h) => (String(h).trim().toLowerCase() === from ? to : h))].concat(rows.slice(1)));
const efMany = (csv, n, cells) => { let out = csv; for (let i = efRows(csv).length - 1; i < n; i++) out = efAppend(out, cells(i)); return out; };
const efCellOf = (csv, row, col) => { const rows = efRows(csv), c = efAt(rows, col); return c >= 0 && rows[row] ? rows[row][c] : ""; };
const efRowOf = (csv, id) => { const rows = efRows(csv), c = efAt(rows, "id"); return rows.findIndex((r, i) => i > 0 && r[c] === id); };
/* What each event on the events sheet uses, which is the list the server checks a list sheet against. */
const efList = (csv) => {
  const rows = efRows(csv), ti = efAt(rows, "type"), gi = efAt(rows, "tags");
  return rows.slice(1).map((r) => ({ type: ti < 0 ? "" : String(r[ti] || "").trim(),
    tags: gi < 0 ? [] : String(r[gi] || "").split(/[;|]/).map((x) => x.trim()).filter(Boolean) }));
};
const efClone = (v) => JSON.parse(JSON.stringify(v ?? null));
const efCtx = (half) => ({ weekly: half.now(efClone(ef0.weekly)), types: efClone(ef0.types), tags: efClone(ef0.tags),
                           list: efList(efFile.csv) });
const efUsedTypes = [...new Set(efList(efFile.csv).map((e) => e.type).filter(Boolean))];
const efUsedTags = [...new Set(efList(efFile.csv).flatMap((e) => e.tags))];
const efUsedTypeRow = efUsedTypes.length ? efRowOf(T0, efUsedTypes[0]) : -1;
const efUnusedTypeRow = efRows(T0).findIndex((r, i) => i > 0 && !efUsedTypes.includes(r[efAt(efRows(T0), "id")]));
const efUsedTagRow = efUsedTags.length ? efRowOf(R0, efUsedTags[0]) : -1;
check("the rig's events use a type and a role, and leave a type unused",
      efUsedTypeRow > 0 && efUnusedTypeRow > 0 && efUsedTagRow > 0,
      JSON.stringify({ efUsedTypes, efUsedTags, efUsedTypeRow, efUnusedTypeRow, efUsedTagRow }).slice(0, 300));

const EF_CASES = [
  ["the weekly sheet as downloaded", { weeklyCsv: W0 }],
  ["a weekly meeting renamed", { weeklyCsv: efSet(W0, 1, "dir", "Fixture Renamed Meeting") }],
  ["a weekly meeting moved to another day and time", { weeklyCsv: efSet(efSet(W0, 2, "day", "Saturday"), 2, "start", "9:05") }],
  ["a weekly meeting taken off the sheet", { weeklyCsv: efOmit(W0, 3) }],
  ["a weekly meeting added with no id", { weeklyCsv: efAppend(W0, { kind: "meeting", dir: "Fixture Added Meeting", team: "biz",
                                                                    day: "Friday", start: "12:00", end: "13:00", where: "Room 1" }) }],
  ["a weekly meeting with no name", { weeklyCsv: efSet(W0, 2, "dir", "") }],
  ["a weekly meeting with no day", { weeklyCsv: efSet(W0, 3, "day", "") }],
  ["a start time that is not a time", { weeklyCsv: efSet(W0, 4, "start", "25:00") }],
  ["an end time that is not a time", { weeklyCsv: efSet(W0, 5, "end", "half four") }],
  ["two weekly meetings sharing an id", { weeklyCsv: efSet(W0, 2, "id", efCellOf(W0, 1, "id")) }],
  ["a weekly sheet with no id column", { weeklyCsv: efDrop(W0, "id") }],
  ["31 weekly meetings", { weeklyCsv: efMany(W0, 31, (i) => ({ kind: "meeting", dir: "Fixture Meeting " + i, day: "Monday" })) }],
  ["30 weekly meetings", { weeklyCsv: efMany(W0, 30, (i) => ({ kind: "meeting", dir: "Fixture Meeting " + i, day: "Monday" })) }],
  ["a column the site does not know, on the weekly sheet", { weeklyCsv: efAddCol(W0, "notes", "x") }],
  ["a lead confirmed with Yes", { weeklyCsv: efSet(W0, 1, "leadConfirmed", "Yes") }],
  ["a team the site does not have", { weeklyCsv: efSet(W0, 2, "team", "purple") }],
  ["weekly headers in capitals", { weeklyCsv: efHeadAs(efHeadAs(W0, "id", "ID"), "dir", "DIR") }],
  ['a weekly column headed "constructor"', { weeklyCsv: efAddCol(W0, "constructor", "x") }],
  ['a weekly column headed "__proto__"', { weeklyCsv: efAddCol(W0, "__proto__", "x") }],
  ['a weekly id every object has, "toString"', { weeklyCsv: efSet(W0, 1, "id", "toString") }],
  ["a weekly header and no meetings", { weeklyCsv: efEdit(W0, (rows) => rows.slice(0, 1)) }],
  ["the worked-out slot and staff cells edited", { weeklyCsv: efSet(efSet(W0, 7, "slot", "X 1:00"), 7, "staff", "Nobody") }],
  ["a meeting made a peer support group, and a kind in capitals", { weeklyCsv: efSet(efSet(W0, 1, "kind", "psg"), 2, "kind", "PSG") }],
  ["a start time written with seconds", { weeklyCsv: efSet(W0, 1, "start", efCellOf(W0, 1, "start") + ":00") }],
  ["a weekly sheet of blank space", { weeklyCsv: "  \n  " }],
  ["the types sheet as downloaded", { typesCsv: T0 }],
  ["a type renamed", { typesCsv: efSet(T0, 1, "label", "Fixture Renamed Type") }],
  ["a type hidden with TRUE", { typesCsv: efSet(T0, 2, "hidden", "TRUE") }],
  ["a type an event uses taken off the sheet", { typesCsv: efOmit(T0, efUsedTypeRow) }],
  ["a type no event uses taken off the sheet", { typesCsv: efOmit(T0, efUnusedTypeRow) }],
  ["a type added", { typesCsv: efAppend(T0, { id: "fixturetype", label: "Fixture Type", team: "biz" }) }],
  ["a type row with no label", { typesCsv: efAppend(T0, { id: "fixturetypetwo" }) }],
  ["a types sheet with no label column", { typesCsv: efDrop(T0, "label") }],
  ["a column the site does not know, on the types sheet", { typesCsv: efAddCol(T0, "colour", "red") }],
  ["a type's team changed", { typesCsv: efSet(T0, 1, "team", "exec") }],
  ["a type's tone changed", { typesCsv: efSet(T0, 1, "tone", "bright") }],
  ["a types sheet with no hue column", { typesCsv: efDrop(T0, "hue") }],
  ["a type given a colour of its own", { typesCsv: efSet(T0, 2, "hue", "craft") }],
  ["31 rows on the types sheet", { typesCsv: efMany(T0, 31, (i) => ({ id: "fixturefill" + i, label: "Fixture Fill " + i })) }],
  ["the roles sheet as downloaded", { rolesCsv: R0 }],
  ["a role renamed", { rolesCsv: efSet(R0, 1, "label", "Fixture Renamed Role") }],
  ["a role an event uses taken off the sheet", { rolesCsv: efOmit(R0, efUsedTagRow) }],
  ["a role added", { rolesCsv: efAppend(R0, { id: "fixturerole", label: "Fixture Role" }) }],
  ["a role hidden with yes", { rolesCsv: efSet(R0, 1, "hidden", "yes") }],
  ["a role given a colour", { rolesCsv: efSet(R0, 1, "hue", "biz") }],
  ["a roles sheet with no id column", { rolesCsv: efDrop(R0, "id") }],
  ["all three sheets changed in one upload", { weeklyCsv: efSet(W0, 1, "dir", "Fixture Renamed Meeting"),
    typesCsv: efSet(T0, 1, "label", "Fixture Renamed Type"), rolesCsv: efSet(R0, 1, "hidden", "yes") }],
  ["a bad weekly sheet and a bad types sheet: the weekly one is named", { weeklyCsv: efSet(W0, 2, "dir", ""),
    typesCsv: efDrop(T0, "label") }],
  ["a bad types sheet and a bad roles sheet: the types one is named", { typesCsv: efOmit(T0, efUsedTypeRow),
    rolesCsv: efDrop(R0, "id") }],
];
const efSrvSheets = (res) => (res && res.ok === true
  ? { weekly: res.preview.weekly, types: res.preview.types, roles: res.preview.roles } : { error: res && res.error });
const efMockSheets = (half, sheets) => {
  const out = half.sheets(sheets, efCtx(half));
  return out.error ? { error: out.error } : { weekly: out.weekly, types: out.types, roles: out.roles };
};
const efSrvAns = [];
for (const [, sheets] of EF_CASES) efSrvAns.push(efSrvSheets(await api("adminImportEvents", { csv: efFile.csv, ...sheets, apply: false })));
const efKinds = { refused: efSrvAns.filter((a) => a.error).length, weekly: efSrvAns.filter((a) => a.weekly).length,
                  types: efSrvAns.filter((a) => a.types).length, roles: efSrvAns.filter((a) => a.roles).length };
check(`the cases reach a refusal and every sheet's check step (${EF_CASES.length} cases)`,
      EF_CASES.length >= 45 && efKinds.refused >= 12 && efKinds.weekly >= 15 && efKinds.types >= 10 && efKinds.roles >= 5,
      JSON.stringify(efKinds));
if (efMock) {
  const efMockAns = EF_CASES.map(([, sheets]) => efMockSheets(efMock, sheets));
  const efDiff = efSrvAns.findIndex((a, i) => !evsSame(a, efMockAns[i]));
  check("the Mock answers every case exactly as the server does: the same refusal, or the same lists on the check step",
        efDiff === -1,
        efDiff === -1 ? "" : JSON.stringify({ case: EF_CASES[efDiff][0], server: efSrvAns[efDiff], mock: efMockAns[efDiff] }).slice(0, 400));
  const efBrokenSrc = efSrc.replace("if (wp.list.length > WK_MAX_M) {", "if (wp.list.length > WK_MAX_M + 1) {");
  check("... and a Mock copy with one rule broken is caught by the same comparison",
        efBrokenSrc !== efSrc && !evsSame(efSrvAns, EF_CASES.map(([, sheets]) => efMockSheets(efHalf(efBrokenSrc), sheets))),
        "the break was not applied or not caught");
}

/* WHAT THE EVENTS SHEET CREATES: a type or a role it names that the site does not have, before any row is judged. */
const efEv = (row, col, value) => efSet(efFile.csv, row, col, value);
const efT1 = (ef0.types || [])[0] || {}, efG1 = (ef0.tags || [])[0] || {};
const EF_MINTS = [
  ["an event naming a type the site does not have", efEv(1, "type", "Fixture Made Type")],
  ["an event naming two roles the site does not have", efEv(1, "tags", "Fixture Made Role; Fixture Made Role Two")],
  ["two events naming one new type, in two spellings", efSet(efEv(1, "type", "Fixture Twice"), 2, "type", "fixture twice")],
  ["a type named by its label in capitals", efEv(1, "type", String(efT1.label || "").toUpperCase())],
  ["a role named by its id in capitals", efEv(1, "tags", String(efG1.id || "").toUpperCase())],
];
const efMintRun = (half, csv, types, tags) => {
  const T = efClone(types), G = efClone(tags), nT = [], nG = [], rows = efList(csv);
  let over = "";
  for (const r of rows) over = over || half.mint(T, nT, r.type, "an event type");
  for (const r of rows) for (const g of r.tags) over = over || half.mint(G, nG, g, "an event role");
  return over ? { error: over } : { newTypes: nT.map((t) => t.label), newTags: nG.map((t) => t.label) };
};
const efSrvMint = (res) => (res && res.ok === true
  ? { newTypes: res.preview.newTypes, newTags: res.preview.newTags } : { error: res && res.error });
const efMintSrv = [];
for (const [, csv] of EF_MINTS) efMintSrv.push(efSrvMint(await api("adminImportEvents", { csv, apply: false })));
check("the server names the new type and the two new roles on the check step",
      evsSame(efMintSrv[0].newTypes, ["Fixture Made Type"]) &&
      evsSame(efMintSrv[1].newTags, ["Fixture Made Role", "Fixture Made Role Two"]), JSON.stringify(efMintSrv).slice(0, 300));
if (efMock) {
  const efMintMock = EF_MINTS.map(([, csv]) => efMintRun(efMock, csv, ef0.types, ef0.tags));
  const efMd = efMintSrv.findIndex((a, i) => !evsSame(a, efMintMock[i]));
  check("the Mock creates exactly the types and roles the server creates", efMd === -1,
        efMd === -1 ? "" : JSON.stringify({ case: EF_MINTS[efMd][0], server: efMintSrv[efMd], mock: efMintMock[efMd] }).slice(0, 400));
}
/* THE CAP, thirty of each: filled to thirty on the screen, an events sheet naming a thirty-first is refused by name. */
const efFill = (ef0.types || []).concat(Array.from({ length: Math.max(0, 30 - (ef0.types || []).length) },
  (_, i) => ({ id: "fixturecap" + i, label: "Fixture Cap " + i, tone: "", hidden: true })));
const efFull = await api("adminSaveEventTaxonomies", { types: efFill, tags: ef0.tags });
const efCapCsv = efEv(1, "type", "Fixture Thirty First");
const efCapSrv = efSrvMint(await api("adminImportEvents", { csv: efCapCsv, apply: false }));
const efCapMock = efMock ? efMintRun(efMock, efCapCsv, (await api("events")).types, ef0.tags) : null;
check("with thirty types, an events sheet naming another is refused, in the same words by both halves",
      efFull.ok === true && !!efCapSrv.error && evsSame(efCapSrv, efCapMock),
      JSON.stringify({ full: efFull.ok, error: efFull.error, server: efCapSrv, mock: efCapMock }).slice(0, 400));
const efCapBack = await api("adminSaveEventTaxonomies", { types: ef0.types, tags: ef0.tags });

/* APPLIED: one upload of all three sheets, and what the server stored against what the Mock would store. No new row,
   so no id is minted and the two lists can be compared whole. */
const efC1 = {
  weeklyCsv: efSet(efSet(efSet(W0, 1, "dir", "Fixture Applied Meeting"), 2, "team", "purple"), 3, "leadConfirmed", "yes"),
  typesCsv: efSet(efSet(T0, 1, "label", "Fixture Applied Type"), 2, "hue", "craft"),
  rolesCsv: efSet(efSet(R0, 1, "hidden", "yes"), 1, "hue", "biz"),
};
const efMockC1 = efMock ? efMock.sheets(efC1, efCtx(efMock)) : {};
const efApplied = await api("adminImportEvents", { csv: efFile.csv, ...efC1, apply: true });
const efAfter = await api("events");
check("one upload of all three sheets, applied: the server stores what the Mock would store",
      efApplied.ok === true && evsSame(efApplied.weekly, efMockC1.weeklyNext) && evsSame(efAfter.weekly, efMockC1.weeklyNext) &&
      evsSame(efAfter.types, efMockC1.typesNext) && evsSame(efAfter.tags, efMockC1.tagsNext),
      JSON.stringify({ ok: efApplied.ok, error: efApplied.error, weekly: evsSame(efAfter.weekly, efMockC1.weeklyNext),
                       types: evsSame(efAfter.types, efMockC1.typesNext), tags: evsSame(efAfter.tags, efMockC1.tagsNext) }));
const efPut = await api("adminImportEvents", { csv: efFile.csv, weeklyCsv: W0, typesCsv: T0, rolesCsv: R0, apply: true });
const efBack = await api("events");
check("put back: the weekly meetings, the types and the roles as they were",
      efPut.ok === true && efCapBack.ok === true && evsSame(efBack.weekly, ef0.weekly) && evsSame(efBack.types, ef0.types) &&
      evsSame(efBack.tags, ef0.tags),
      JSON.stringify({ put: efPut.error, cap: efCapBack.error, weekly: evsSame(efBack.weekly, ef0.weekly),
                       types: evsSame(efBack.types, ef0.types), tags: evsSame(efBack.tags, ef0.tags) }));

/* ---- 1i. the review names a changed record's fields in words (EVENTS-REVIEW-WORDS, 11 Oct 2026) ----
   Bulk Add's review prints a changed record's fields through COL_WORD (repo/assets/js/pages/events.js),
   which held the events columns only, so a weekly meeting's fields printed as their code names \u2014 a renamed
   meeting read "Proof Screen Meeting \u2014 dir". COL_WORD now carries every weekly field, in the weekly editor's
   own words, and `spill` and `archived`. This section holds the map to the two diffs: every field
   diffEvents or diffWeekly can name (EV_COLS and WK_COLS in netlify/actions/events.mjs, plus `archived`,
   which the sheet split can name) has a word, `id` excepted \u2014 it is the key the diff joins on, so a record
   whose id changed is an add and a remove, never a changed field. A copy of the map with one word taken
   out must be caught, or the check is not checking. */
const rwPage = fs.readFileSync(path.join(HERE, "..", "repo", "assets", "js", "pages", "events.js"), "utf8");
const rwServer = fs.readFileSync(path.join(HERE, "..", "netlify", "actions", "events.mjs"), "utf8");
const rwCols = (name) => { const m = new RegExp("const " + name + " = \\[([\\s\\S]*?)\\];").exec(rwServer);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : []; };
const rwWordMap = (src) => { const m = /var COL_WORD = \{([\s\S]*?)\n\};/.exec(src);
  if (!m) return null; const o = {};
  for (const mm of m[1].matchAll(/(\w+):\s*"([^"]*)"/g)) o[mm[1]] = mm[2]; return o; };
const rwFields = [...new Set([...rwCols("EV_COLS"), ...rwCols("WK_COLS"), "archived"])];
const rwMissing = (words) => rwFields.filter((f) => f !== "id" && (!words || !words[f]));
const rwWords = rwWordMap(rwPage);
check("every field the events and weekly diffs can name has a word in COL_WORD",
      !!rwWords && rwFields.length >= 25 && !rwMissing(rwWords).length,
      JSON.stringify({ fields: rwFields.length, missing: rwMissing(rwWords || {}) }));
check("... and a copy of COL_WORD with one word taken out is caught",
      !!rwWords && rwMissing({ ...rwWords, dir: undefined }).includes("dir") &&
      rwMissing({ ...rwWords, agendas: undefined }).includes("agendas"),
      "the break was not applied or not caught");

/* ---- 1j. the stand-out cap counts the events the file keeps (EVENTS-FILE-HLCAP, 11 Oct 2026) ----
   adminImportEvents stores exactly the rows the file carries and deletes the rest, but its stand-out
   cap counted the file's rows plus every event the file did not mention, so a file that dropped one
   highlighted event and highlighted another in its place was refused, naming the event it deleted.
   The cap now counts the rows the file will store, in both halves. The server is driven end to end;
   the Mock's cap block is lifted out of app.js with the counter it calls and run over the same two
   files, and a copy of the block with the old merged count restored must refuse the swap. */
const hlFile0 = await api("adminEventsCsv");
const hlEv0 = await api("events");
const hlObjs = (csv) => { const rows = efRows(csv);
  return rows.slice(1).map((r) => { const o = {};
    (rows[0] || []).forEach((h, j) => { o[String(h).trim()] = r[j]; }); return o; }); };
const hlDay = (plus) => new Date(Date.now() + plus * 864e5).toISOString().slice(0, 10);
let hlCsv = hlFile0.csv;
let hlCand = hlObjs(hlCsv).map((o, i) => ({ o, row: i + 1 }))
  .filter(({ o }) => String(o.endDate || o.date || "") >= hlDay(1) && o.status !== "withdrawn");
if (hlCand.length < 4) {
  let extra = hlCsv;
  for (let i = hlCand.length; i < 4; i++) {
    extra = efAppend(extra, { name: "Fixture Hlcap Event " + i, type: (ef0.types || [])[0].id,
      date: hlDay(7), start: "10:00", end: "11:00", status: "published", highlight: "" });
  }
  const grew = await api("adminImportEvents", { csv: extra, apply: true });
  check("the cap's check adds the future events it needs", grew.ok === true, grew.error || "");
  hlCsv = (await api("adminEventsCsv")).csv;
  hlCand = hlObjs(hlCsv).map((o, i) => ({ o, row: i + 1 }))
    .filter(({ o }) => String(o.endDate || o.date || "") >= hlDay(1) && o.status !== "withdrawn");
}
check("the rig has four future events for the cap to count", hlCand.length >= 4,
      JSON.stringify(hlCand.map((c) => c.o.name)));
const hlPick = hlCand.slice(0, 4);
const hlNames = ["Fixture Hlcap A", "Fixture Hlcap B", "Fixture Hlcap C", "Fixture Hlcap D"];
let hlSetup = hlCsv;
hlPick.forEach(({ row }, i) => { hlSetup = efSet(hlSetup, row, "name", hlNames[i]); });
hlPick.slice(0, 3).forEach(({ row }) => { hlSetup = efSet(hlSetup, row, "highlight", "Featured"); });
const hlApplied = await api("adminImportEvents", { csv: hlSetup, apply: true });
const hlNow = await api("events");
const hlHolders = (hlNow.events || []).filter((e) => String(e.highlight || "").trim() &&
  String(e.endDate || e.date || "") >= hlDay(0) && e.status !== "withdrawn").map((e) => e.name);
check("three events stand out, set up through the file itself",
      hlApplied.ok === true && hlHolders.length === 3 && hlNames.slice(0, 3).every((n) => hlHolders.includes(n)),
      JSON.stringify({ ok: hlApplied.ok, error: hlApplied.error, holders: hlHolders }));
const hlCur = (await api("adminEventsCsv")).csv;
const hlSwap = efSet(efOmit(hlCur, hlPick[0].row), hlPick[3].row > hlPick[0].row ? hlPick[3].row - 1 : hlPick[3].row, "highlight", "Featured");
const hlSwapPv = await api("adminImportEvents", { csv: hlSwap, apply: false });
check("a file that removes one highlighted event and highlights another is read, naming both",
      hlSwapPv.ok === true && ((hlSwapPv.preview || {}).removed || []).includes(hlNames[0]) &&
      (((hlSwapPv.preview || {}).changed || []).find((c) => c.name === hlNames[3]) || {}).fields !== undefined &&
      (((hlSwapPv.preview || {}).changed || []).find((c) => c.name === hlNames[3]) || { fields: [] }).fields.includes("highlight"),
      JSON.stringify({ ok: hlSwapPv.ok, error: hlSwapPv.error, preview: hlSwapPv.preview }).slice(0, 300));
const hlFour = efSet(hlCur, hlPick[3].row, "highlight", "Featured");
const hlFourPv = await api("adminImportEvents", { csv: hlFour, apply: false });
check("the same file keeping all three and highlighting a fourth is refused, naming four",
      hlFourPv.ok === false && String(hlFourPv.error || "").includes("would leave 4 events standing out"),
      JSON.stringify({ ok: hlFourPv.ok, error: hlFourPv.error }));
const hlApp = fs.readFileSync(path.join(HERE, "..", "repo", "assets", "js", "app.js"), "utf8");
const hlPart = (re) => { const m = re.exec(hlApp); return m ? m[0] : ""; };
const hlHead = [
  hlPart(/ {2}var EV_HIGHLIGHT_MAX_M = \d+;/), hlPart(/ {2}var EV_HIGHLIGHT_WORD_MAX_M = \d+;/),
  hlPart(/ {2}function evInstant\(dateStr, timeStr\) \{[\s\S]*?\n {2}\}/),
  hlPart(/ {2}function normaliseHighlightM\(value\) \{[\s\S]*?\n {2}\}/),
  hlPart(/ {2}function isHighlightedM\(e\) \{[^\n]*\}/),
  hlPart(/ {2}function highlightHoldersM\(list, nowIso\) \{[\s\S]*?\n {2}\}/),
].join("\n");
const hlBlock = hlPart(/ {12}if \(carriedE\.highlight\) \{[\s\S]*?\n {12}\}/);
const hlFmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => String((vars || {})[k] ?? ""));
const hlRun = (block, rawRows, cur) => new Function("rawRows", "cur", "carriedE", "fmt", "done",
  hlHead + "\n" + block + "\nreturn null;")(rawRows, cur, { highlight: true }, hlFmt, (x) => x);
const hlSwapMock = hlBlock ? hlRun(hlBlock, hlObjs(hlSwap), hlNow.events) : "block not found";
const hlFourMock = hlBlock ? hlRun(hlBlock, hlObjs(hlFour), hlNow.events) : "block not found";
check("the Mock's cap block answers both files as the server does",
      !!hlBlock && hlSwapMock === null && !!hlFourMock && hlFourMock.ok === false &&
      String(hlFourMock.error || "").includes("would leave 4 events standing out"),
      JSON.stringify({ swap: hlSwapMock, four: hlFourMock }).slice(0, 300));
const hlBlockOld = hlBlock.replace("highlightHoldersM(rawRows)",
  "highlightHoldersM(rawRows.concat(cur.filter(function (c) { return !rawRows.some(function (e) { return e.id === c.id; }); })))");
check("... and a copy of the block counting the events the file leaves out refuses the swap",
      hlBlockOld !== hlBlock && !!hlRun(hlBlockOld, hlObjs(hlSwap), hlNow.events),
      "the break was not applied or not caught");
const hlBack = await api("adminImportEvents", { csv: hlFile0.csv, weeklyCsv: hlFile0.weeklyCsv,
  typesCsv: hlFile0.typesCsv, rolesCsv: hlFile0.rolesCsv, apply: true });
const hlBackEv = await api("events");
check("put back: the events as they were before the cap's check",
      hlBack.ok === true && (hlBackEv.events || []).length === (hlEv0.events || []).length,
      JSON.stringify({ ok: hlBack.ok, error: hlBack.error,
        now: (hlBackEv.events || []).length, was: (hlEv0.events || []).length }));

/* ---- 1k. a workbook that adds an event with a new type is read, not refused (EVENTS-FILE-NEWTYPE, 11 Oct 2026) ----
   An upload creates a type or a role the events sheet names (his ruling of 19 August), but when the workbook
   also carried the list sheets — as the workbook Bulk Add hands out always does — the sheet's rows replaced
   the minted ones and the still-in-use guard refused the file, naming the type it had just created. A type
   or role the events sheet created in the same upload and the sheet does not list is now kept, after the
   sheet's own rows, in both halves, so the guard judges only what the site had before the upload. A type
   the site already had, taken off the sheet while an event uses it, is still refused in the same words. */
const ntFile = await api("adminEventsCsv");
const ntRowId = efCellOf(ntFile.csv, 1, "id");
const ntCsv = efSet(efSet(ntFile.csv, 1, "type", "Fixture Made Type"), 1, "tags", "Fixture Made Role");
const ntUsedType = efUsedTypes[0];
const ntRefused = await api("adminImportEvents", { csv: ntFile.csv,
  typesCsv: efOmit(ntFile.typesCsv, efRowOf(ntFile.typesCsv, ntUsedType)), apply: false });
check("a type the site already had, taken off the sheet while an event uses it, is still refused",
      ntRefused.ok === false && String(ntRefused.error || "").includes('An event still uses "' + ntUsedType + '"'),
      JSON.stringify({ ok: ntRefused.ok, error: ntRefused.error, used: ntUsedType }));
const ntPv = await api("adminImportEvents", { csv: ntCsv, weeklyCsv: ntFile.weeklyCsv,
  typesCsv: ntFile.typesCsv, rolesCsv: ntFile.rolesCsv, apply: false });
check("the workbook as downloaded, with one event row naming a new type and a new role, is read",
      ntPv.ok === true && ((ntPv.preview || {}).newTypes || []).includes("Fixture Made Type") &&
      ((ntPv.preview || {}).newTags || []).includes("Fixture Made Role") &&
      !(((ntPv.preview || {}).types || {}).removed || []).length &&
      !(((ntPv.preview || {}).roles || {}).removed || []).length,
      JSON.stringify({ ok: ntPv.ok, error: ntPv.error, preview: ntPv.preview }).slice(0, 300));
if (efMock) {
  const ntMT = efClone(ef0.types), ntMG = efClone(ef0.tags), ntMadeT = [], ntMadeG = [];
  efMock.mint(ntMT, ntMadeT, "Fixture Made Type", "an event type");
  efMock.mint(ntMG, ntMadeG, "Fixture Made Role", "an event role");
  const ntListM = efList(ntCsv).map((r, i) => (i === 0 ? { type: ntMadeT[0].id, tags: [ntMadeG[0].id] } : r));
  const ntCtxM = { weekly: efMock.now(efClone(ef0.weekly)), types: ntMT, tags: ntMG, list: ntListM,
                   mintedTypes: ntMadeT, mintedTags: ntMadeG };
  const ntMockAns = efMock.sheets({ typesCsv: ntFile.typesCsv, rolesCsv: ntFile.rolesCsv }, ntCtxM);
  check("the Mock keeps both as well, names the same lists, and its next lists hold them",
        !ntMockAns.error && evsSame(ntMockAns.types, (ntPv.preview || {}).types) &&
        evsSame(ntMockAns.roles, (ntPv.preview || {}).roles) &&
        (ntMockAns.typesNext || []).some((t) => t.id === ntMadeT[0].id) &&
        (ntMockAns.tagsNext || []).some((t) => t.id === ntMadeG[0].id),
        JSON.stringify({ mock: ntMockAns, server: ntPv.preview }).slice(0, 400));
  const ntMockRefused = efMock.sheets({ typesCsv: efOmit(ntFile.typesCsv, efRowOf(ntFile.typesCsv, ntUsedType)) }, ntCtxM);
  check("... and the Mock still refuses the type the site already had, in the same words",
        !!ntMockRefused.error && ntMockRefused.error === ntRefused.error,
        JSON.stringify({ mock: ntMockRefused.error, server: ntRefused.error }));
}
const ntApplied = await api("adminImportEvents", { csv: ntCsv, weeklyCsv: ntFile.weeklyCsv,
  typesCsv: ntFile.typesCsv, rolesCsv: ntFile.rolesCsv, apply: true });
const ntNow = await api("events");
const ntEvRow = (ntNow.events || []).find((e) => e.id === ntRowId) || {};
check("applied: both are stored and the event uses them",
      ntApplied.ok === true && (ntNow.types || []).some((t) => t.id === "fixturemadetype") &&
      (ntNow.tags || []).some((t) => t.id === "fixturemaderole") &&
      ntEvRow.type === "fixturemadetype" && (ntEvRow.tags || []).includes("fixturemaderole"),
      JSON.stringify({ ok: ntApplied.ok, error: ntApplied.error, row: ntEvRow }).slice(0, 300));
const ntBack = await api("adminImportEvents", { csv: ntFile.csv, weeklyCsv: ntFile.weeklyCsv,
  typesCsv: ntFile.typesCsv, rolesCsv: ntFile.rolesCsv, apply: true });
const ntBackEv = await api("events");
check("put back: the types, the roles and the event as they were",
      ntBack.ok === true && evsSame(ntBackEv.types, ef0.types) && evsSame(ntBackEv.tags, ef0.tags) &&
      ((ntBackEv.events || []).find((e) => e.id === ntRowId) || {}).type !== "fixturemadetype",
      JSON.stringify({ ok: ntBack.ok, error: ntBack.error }));

/* ---- 2. the training history file ---- */
const tr = await api("adminTrainingCsv");
check("the training history downloads", tr.ok === true && typeof tr.csv === "string", tr.error || "");
const trHead = String(tr.csv || "").split("\n")[0].split(",");
for (const c of ["name", "email", "requirement", "status", "due", "active"]) {
  check(`the training file has a "${c}" column`, trHead.includes(c));
}
check("it is one row per person per requirement, not one per person",
      String(tr.csv || "").split("\n").length - 1 === tr.rows, `${tr.rows} rows`);
check("every status is one of three words",
      String(tr.csv || "").split("\n").slice(1).every((l) => !l || /,(done|overdue|outstanding),/.test(l)));

/* ---- 3. rolling back the whole site ---- */
const v1 = await api("adminSnapshotSite", { note: "before the test" });
check("a restore point saves", v1.ok === true && Number(v1.version) > 0, v1.error || "");
await api("adminSaveLinks", { registry: probeRegistry({ id: "l1", label: "A Test Link", url: "https://example.org/" }) });
const pv = await api("adminRollbackSite", { v: v1.version, apply: false });
check("the preview names WHICH parts of the site would move",
      pv.ok === true && (pv.preview.changed || []).some((c) => /links/i.test(c.label)),
      JSON.stringify((pv.preview || {}).changed || []));
const done = await api("adminRollbackSite", { v: v1.version, apply: true });
check("the site rolls back", done.ok === true && done.applied === true, done.error || "");
const links = await api("linkRegistry");
check("the change really went away", !JSON.stringify(links.registry || {}).includes("A Test Link"));
/* DEF-16 (addendum 9 Batch 1, 5 Oct 2026) — the pages' pictures are in a restore point and come back with it. A picture lives
   in its own `ovimg:` row, so before this a rollback said "Page wording and images" and left every picture where it was. */
{
  const PIC = "https://lh3.googleusercontent.com/def16-probe";
  const before = ((await api("overrides")).overrides || {}).images || {};
  const v2 = await api("adminSnapshotSite", { note: "before a picture" });
  const put = await api("adminSaveOverrides", { overrides: { images: { "def16.probe": PIC } } });
  const added = (((await api("overrides")).overrides || {}).images || {})["def16.probe"];
  check("DEF-16: a picture saves", put.ok === true && !!added, JSON.stringify(put).slice(0, 160));
  const pv2 = await api("adminRollbackSite", { v: v2.version, apply: false });
  check("DEF-16: a restore point's preview names the pictures when one was added since",
        pv2.ok === true && (pv2.preview.changed || []).some((c) => c.store === "ovimg"), JSON.stringify((pv2.preview || {}).changed || []));
  const back = await api("adminRollbackSite", { v: v2.version, apply: true });
  const after = ((await api("overrides")).overrides || {}).images || {};
  check("DEF-16: rolling back takes the picture away again, and leaves the ones that were there",
        back.ok === true && !after["def16.probe"] && JSON.stringify(Object.keys(after).sort()) === JSON.stringify(Object.keys(before).sort()), JSON.stringify(Object.keys(after)));
  check("DEF-16: and the site's stores list carries the pictures", ((await api("siteVersions")).stores || []).includes("ovimg"));
}
const sv = await api("siteVersions");
/* Two, not three. `adminSnapshotSite` records the state as it IS, so there is nothing before
   it to backfill — the backfill exists for a first CHANGE, not a first save. The restore then
   adds one. The assertion said three because it was written from the resource list's shape
   without checking this one, which is the same mistake the six-row fixture was. */
check("the restore is itself a restore point", (sv.versions || []).length >= 2,
      `${(sv.versions || []).length} restore points`);
check("the newest restore point says where it came from",
      /restored from/i.test(((sv.versions || [])[0] || {}).source || ""),
      ((sv.versions || [])[0] || {}).source || "");
check("people and training records are NOT in a site snapshot",
      !(sv.stores || []).some((k) => /people|progress|session|password/i.test(k)),
      (sv.stores || []).join(" "));

/* ---- 4. the rate limiter ---- */
const rate = await api("rateStatus");
check("the spending meter reads back", rate.ok === true && typeof rate.site === "number", rate.error || "");
check("the meter counts today's requests", rate.site > 0, String(rate.site));
check("the ceilings are stated, not implied",
      rate.limits && rate.limits.sitePerDay > 0 && rate.limits.personPerMinute > 0,
      JSON.stringify(rate.limits || {}));
/* HIS RULING: only the things that can run up a bill are hard-stopped. A per-person daily
   figure that REFUSED would lock a director out of a long afternoon of real work, so it is
   advisory — counted, shown, logged, never enforced. Asserted by name so a later session
   cannot quietly turn it back into a wall. */
check("the per-person daily figure is advisory, not a wall",
      rate.limits && rate.limits.personPerDay === undefined &&
      rate.limits.personPerDayAdvisory > 0,
      JSON.stringify(rate.limits || {}));
/* Signing in must NEVER be refused by a SPENDING guard: that turns a billing limit into an
   outage, and the person who hits it cannot tell the difference. `login` is on the limiter's
   never-refuse list and stays there.
   CORRECTED 3 September 2026 (SEC-002): this used to read "signing in is never rate limited",
   which stopped being true the day a per-network sign-in ceiling went in. That ceiling is not
   a spending guard — it is per network, per minute, sixty attempts, and it exists because the
   exemption above left the sign-in path uncounted. The assertion here is the one that was
   always meant: the three ceilings in LIMITS cannot refuse a sign-in. The ceiling's own
   behaviour is proved in ops/suite_safety.mjs, which can forge the network header this call
   deliberately does not send. */
const relog = await api("login", { username: USER, password: fx.DEMO_PASSWORD + "-chosen-1" });
check("the spending limiter never refuses a sign-in", relog.ok === true && !relog.rateLimited);


/* ---- the Mock's wallNotes answers — API-13, 12 November 2026 ----
 * The server answers wallNotes four ways and the Mock answered with the notes always, so
 * three of the four states the client draws — including `off`, which removes the whole
 * section — were unreachable in the demo. mockWallAnswer is lifted out of app.js and run
 * over the demo fixture's four shapes, the efPart arrangement above. */
const wallFnSrc = efPart(/ {4}function mockWallAnswer\(wall\) \{[\s\S]*?\n {4}\}/, "mockWallAnswer");
const wallNotesSrc = efPart(/ {2}var MOCK_WALL_NOTES = \[[\s\S]*?\n {2}\];/, "MOCK_WALL_NOTES");
check("the Mock's wall answer and its fictional notes were found in app.js",
      !!wallFnSrc && !!wallNotesSrc, "repair the slice rather than trusting the run");
if (wallFnSrc && wallNotesSrc) {
  const wallAnswer = new Function(wallNotesSrc + "\n" + wallFnSrc + "\nreturn mockWallAnswer;")();
  const wDef = wallAnswer(null), wOff = wallAnswer({ answer: "off" }),
        wFail = wallAnswer({ answer: "failed" }), wStale = wallAnswer({ answer: "stale" });
  check("the demo's wall answers with the notes by default",
        wDef.ok === true && wDef.notes.length === 12 && !wDef.off && !wDef.failed && !wDef.stale,
        JSON.stringify(wDef));
  check("…and can answer off, the state that removes the section",
        wOff.off === true && wOff.notes.length === 0, JSON.stringify(wOff));
  check("…and failed, with nothing cached to draw",
        wFail.failed === true && wFail.notes.length === 0, JSON.stringify(wFail));
  check("…and stale, with the cached notes still drawn",
        wStale.stale === true && wStale.notes.length === 12, JSON.stringify(wStale));
}

console.log(out.join("\n"));
console.log(`\n${pass} passed, ${fail} failed`);
