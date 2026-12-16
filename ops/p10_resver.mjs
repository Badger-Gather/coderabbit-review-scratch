/* P10 — the resource file round trip, and the version history behind it.
 *
 * Three things are proved here and they are different things.
 *
 * 1. THE ROUND TRIP LOSES NOTHING. Download the library, upload the same file back, and the
 *    site must report ZERO changes. Before 1 August 2026 it did not: the column list was the
 *    eleven-field shape of the old Resources card, so exporting 304 rows and importing them
 *    straight back would have returned 304 rows with cost, topic, audience, availability and
 *    the primary action GONE — every topic filter empty, every card without a button, and a
 *    green "Applied" on top of it. Nobody had round-tripped it since the finder was built.
 *    An assertion that only counts rows would have passed through all of that, so this one
 *    asserts the DIFF IS EMPTY, which is the only shape of that check that can fail.
 *
 * 2. THE HISTORY IS REACHABLE AND A RESTORE IS NOT AN ERASURE. Rolling back to an earlier
 *    version has to leave the version you rolled away from still there, or the one operation
 *    people reach for while panicking is the one that cannot be undone.
 *
 * 3. TWO EDITORS ON ONE RECORD KEEP BOTH PEOPLE'S WORDS (PLAT-C1, 25 October 2026). The pencil
 *    on a card saves only the fields it changed, so a second director's Save on a different
 *    field lands beside the first one's, and on the same field it is a conflict that writes
 *    nothing. The Mock's twin is run on the same calls and must answer the same (section 5b).
 *
 * Deliberately small on the wire: the fixture library is trimmed to a handful of rows carrying
 * every field SHAPE (a list, a flag, a number, a long sentence with commas and quotes), because
 * what is being tested is the column contract, not the size of the file.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, then save the resource list repeatedly and ROLL IT BACK to an earlier version, and upload four test accounts and pause one");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const USER = "director@wisc.edu";
let pass = 0, fail = 0;
const out = [];
const check = (name, ok, detail = "") => {
  out.push(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
  ok ? pass++ : fail++;
  return ok;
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

console.log(`\nP10 — the resource file round trip and its history — ${SITE}\n${"=".repeat(64)}`);

await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const signedIn = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
if (!signedIn.ok) { console.log("could not sign in:", JSON.stringify(signedIn)); process.exit(1); }
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first, exactly as a real first sign-in
   would; changePassword is on the gate's allowlist, so this is the one call that
   can run. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });

/* ---- a library built FROM THE REAL ONE, so the field shapes are the real field shapes ---- */
const real = JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/resources.json"), "utf8"));
const LIB = {
  title: real.title, note: real.note, reviewNote: real.reviewNote,
  needs: real.needs, provenance: real.provenance,
  /* THE WHOLE LIBRARY, all 304 rows, plus one fixture row for the punctuation cases.
     It used to be six hand-picked rows "chosen for their shapes", and that is exactly how a
     defect the whole library carries passed 36 assertions: `languages` is a plain string in the
     data, the column list called it an array, `(it[c] || []).join` threw, and none of the six
     rows happened to have one. It shipped, and Nicholas hit it on Download in the admin panel.
     A FIXTURE IS A CLAIM ABOUT WHICH SHAPES OCCUR, and the only version of that claim that
     cannot be wrong is the real data. It costs about a second. */
  items: real.items.concat([{
    id: "round-trip-fixture", name: 'A Resource With A Comma, A "Quote" And A Newline',
    what: "Line one.\nLine two, with a comma.", best: "Testing the parser.",
    step: "Nothing.", actLabel: "Open", actChan: "web", actUrl: "https://example.org/",
    url: "https://example.org/", cost: "free", campus: "on_campus",
    cat: real.needs[0].id, cats: [real.needs[0].id, real.needs[1].id],
    audience: ["students"], avail: ["24_7", "weekdays"], modality: ["virtual", "phone"],
    types: [], life: [], access: [], terms: "fixture", verified: "2026-08-01",
    urgent: 1, ours: 1, rank: 42,
  }]),
};

/* NOTHING IS SAVED FIRST, and that is the production path rather than a convenience. On a real
   site the library ships inside the static build and the store is empty until somebody changes
   it, so the FIRST import arrives with `current` holding a full list and an empty history —
   which is exactly the case the backfill exists for. Seeding the store first would have hidden
   it: the first draft of this suite did, and the backfill assertion failed for the right
   reason against a scenario that never happens. */

/* A CSV cell, written the way a CSV writes one. JSON.stringify is NOT a CSV quoter — it
   escapes a quotation mark as \" where CSV doubles it — and using it here produced a broken
   file that read as the parser being wrong. */
const cell = (v) => (/[",\n\r]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));

/* ---- 1. the round trip ---- */
const dl = await api("adminResourcesCsv", { current: LIB });
check("the file downloads", dl.ok === true && typeof dl.csv === "string" && dl.csv.length > 200);
const header = String(dl.csv || "").split("\n")[0].split(",");
check("the file carries the whole shape, not the old eleven columns", header.length >= 40,
      `${header.length} columns`);
for (const must of ["cost", "cats", "audience", "avail", "modality", "acturl", "actlabel", "best", "step", "campus"]) {
  check(`the file has a "${must}" column`, header.map((h) => h.toLowerCase()).includes(must));
}

const back = await api("adminImportResources", { csv: dl.csv, current: LIB, apply: false });
check("the same file imports", back.ok === true, back.error || "");
const pv = back.preview || {};
/* THE ASSERTION THAT MATTERS. Not "it came back with 6 rows" — that was true while every
   field was being dropped. */
check("downloading and uploading the same file changes NOTHING", (pv.added || []).length === 0 &&
      (pv.changed || []).length === 0 && (pv.removed || []).length === 0,
      `added ${(pv.added || []).length}, changed ${JSON.stringify((pv.changed || []).slice(0, 3))}, removed ${(pv.removed || []).length}`);
check("a comma, a quote and a newline survive the round trip",
      !(pv.changed || []).some((c) => /Comma/.test(c.name || "")));
/* Named, because this is the field that took the export down in production. */
check("a field that is a STRING in the data does not break the export",
      /(^|,)languages(,|$)/.test(String(dl.csv || "").split("\n")[0]) &&
      !(pv.changed || []).some((c) => (c.fields || []).includes("languages")));
check("the whole library round-trips, not a sample", (LIB.items || []).length > 300,
      `${(LIB.items || []).length} rows`);

/* ---- a narrow file edits only the columns it carries ---- */
const narrow = "id,name\n" + LIB.items.map((i) => `${i.id},${cell(i.name)}`).join("\n");
const narrowRes = await api("adminImportResources", { csv: narrow, current: LIB, apply: false });
check("a two-column file is a two-column edit, not a wipe",
      narrowRes.ok === true && (narrowRes.preview.changed || []).length === 0 &&
      (narrowRes.preview.removed || []).length === 0,
      JSON.stringify((narrowRes.preview || {}).changed || []).slice(0, 200));

/* ---- an unknown column is NAMED, never silently skipped ---- */
const weird = "id,name,favourite_colour\n" + LIB.items.map((i) => `${i.id},${cell(i.name)},blue`).join("\n");
const weirdRes = await api("adminImportResources", { csv: weird, current: LIB, apply: false });
check("a column the site does not use is named back",
      weirdRes.ok === true && (weirdRes.preview.unknownColumns || []).includes("favourite_colour"),
      JSON.stringify((weirdRes.preview || {}).unknownColumns || []));

/* ---- 2. a real change, applied ---- */
const edited = dl.csv.replace(LIB.items[0].name, "A Renamed Resource");
const applied = await api("adminImportResources", { csv: edited, current: LIB, apply: true });
check("an edited file applies", applied.ok === true, applied.error || "");
check("the first change records TWO versions — the state before it, and itself",
      Number(applied.version) === 2, `version ${applied.version}`);
check("the change is reported by name and by field",
      (applied.preview.changed || []).length === 1 &&
      (applied.preview.changed[0].fields || []).includes("name"),
      JSON.stringify(applied.preview.changed || []).slice(0, 200));
check("BLK-FIND O35: the change is reported with its values, current beside the file's",
      ((applied.preview.changed[0] || {}).values || []).some((v) =>
        v.field === "name" && v.from === LIB.items[0].name && v.to === "A Renamed Resource"),
      JSON.stringify(((applied.preview.changed[0] || {}).values || [])).slice(0, 200));
check("applying records a version", Number(applied.version) > 0, `version ${applied.version}`);

/* ---- 3. the history ---- */
const hist = await api("resourceVersions");
check("the history reads back", hist.ok === true && (hist.versions || []).length >= 2);
const vs = hist.versions || [];
check("the newest version is first", vs.length >= 2 && vs[0].v > vs[1].v);
check("a starting point was backfilled so there is always somewhere to go back to",
      vs.some((v) => /before the first change/i.test(v.source || "")));
check("each version says what changed", vs[0].changed !== undefined && vs[0].added !== undefined);

/* ---- 4. rolling back ---- */
const target = vs.find((v) => /before the first change/i.test(v.source || ""));
check("the version from before the rename is still stored", !!target);
const rbPreview = await api("adminRollbackResources", { v: target.v, apply: false });
check("a rollback previews before it does anything",
      rbPreview.ok === true && rbPreview.applied === false &&
      (rbPreview.preview.changed || []).length === 1,
      JSON.stringify((rbPreview.preview || {}).changed || []).slice(0, 200));

const rb = await api("adminRollbackResources", { v: target.v, apply: true });
check("the rollback applies", rb.ok === true && rb.applied === true, rb.error || "");
check("the name is back",
      (rb.resources.items || []).some((i) => i.name === LIB.items[0].name));
check("a restore is a NEW version, not an erasure", Number(rb.version) > Number(applied.version));

const hist2 = await api("resourceVersions");
check("the version that was rolled away from is still there",
      (hist2.versions || []).some((v) => v.v === Number(applied.version)));
check("the restore says where it came from",
      (hist2.versions || []).some((v) => new RegExp(`restored from version ${target.v}`, "i").test(v.source || "")));

/* ---- 5. an edit on the site is a version too ---- */
const hand = JSON.parse(JSON.stringify(rb.resources));
hand.items[1].what = "Edited by hand.";
const handSave = await api("adminSaveResources", { resources: hand });
check("editing on the site saves", handSave.ok === true, handSave.error || "");
check("editing on the site records a version too", Number(handSave.version) > Number(rb.version));

/* ---- 5b. one resource from the pop-up: two editors, one record (PLAT-C1) ----
   The pencil on a card used to post the WHOLE library from the copy that director's page had
   loaded, so a second director saving later put back every record the first had changed since —
   silently, and under the second one's name in the version list. adminSaveResource takes only
   the fields the dialog changed, each with the digest of the value it was edited from. Proved
   here, in order: two editors on different fields both land; two on the same field is a
   conflict that writes NOTHING and hands back the first editor's words; the server, not the
   browser, says who hid a record and who edited it; a member, a paused account and a signed-out
   caller are refused; and the save is in the edit log and the version history like any other.
   Then the same calls run against the Mock's twin, cut out of app.js, and every reply must
   agree with the server's field for field.
   CALIBRATED BOTH WAYS. The old whole-library save, run in the same two-editor order, must lose
   the first editor's words (so the both-kept line can fail), and a Mock with its conflict test
   switched off must first disagree on the conflict step (so the comparison can fail).
   The four accounts are fictional, at example.org, and arrive by roster upload — `bootstrap`
   refuses once the roster holds more than two (api.mjs CEILING). */
const { digest } = await import("../netlify/lib/merge.mjs");

/* One cookie jar per person, because two editors are two sessions. */
function person() {
  let pj = "";
  const call = async (action, payload = {}) => {
    const res = await fetch(`${SITE}/api`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", ...(pj ? { cookie: pj } : {}) },
      body: JSON.stringify({ action, ...payload }),
    });
    const m = /bsi_sess=([^;]*)/.exec(res.headers.get("set-cookie") || "");
    if (m) pj = `bsi_sess=${m[1]}`;
    return res.json();
  };
  call.signIn = async (username, password) => {
    pj = "";
    const r = await call("login", { username, password });
    if (r && r.ok && (await call("noticeState")).outstanding) await call("acceptNotice");
    /* CF-5, 21 November 2026 — each of these accounts arrives on a starting password
       the upload set, so must_change stands and the router gate would hold every
       action they drive below. Each completes the remedy here, as a real first
       sign-in now must; changePassword is on the gate's allowlist. */
    if (r && r.ok) await call("changePassword", { current: password, next: password + "-chosen-1" });
    return r;
  };
  return call;
}

const RV = [
  { username: "resver-a@example.org", name: "Rowan Avery", perm: "director", password: "local-resver-1" },
  { username: "resver-b@example.org", name: "Blair Okafor", perm: "director", password: "local-resver-2" },
  { username: "resver-member@example.org", name: "Morgan Ellis", perm: "member", password: "local-resver-3" },
  { username: "resver-paused@example.org", name: "Parker Lindqvist", perm: "director", password: "local-resver-4" },
];
const rvCsv = "Email,Name,Permission,Starting password,SPILL role,Directorate\n"
  + RV.map((r) => [r.username, r.name, r.perm, r.password, "", ""].map(cell).join(",")).join("\n") + "\n";
const rvMade = await api("adminImportPeople", { csv: rvCsv, apply: true, only: RV.map((r) => r.username) });
check("four fictional accounts arrive by roster upload", rvMade.ok === true, JSON.stringify(rvMade).slice(0, 200));
const [EA, EB, EM, EP] = RV.map(() => person());
const OUTSIDER = person();
for (const [who, r] of [[EA, RV[0]], [EB, RV[1]], [EM, RV[2]], [EP, RV[3]]]) {
  const si = await who.signIn(r.username, r.password);
  check(`${r.perm === "member" ? "the member" : r.username.split("@")[0]} signs in`, !!si && si.ok === true,
        JSON.stringify(si).slice(0, 160));
}
const UA = RV[0].username, UB = RV[1].username;

/* The library as both editors loaded it, before either saved. */
const start = JSON.parse(JSON.stringify((await api("resources")).resources || { items: [] }));
const at = (start.items || []).findIndex((it, ix) => ix !== 1 && it && it.id && it.id !== "round-trip-fixture" &&
                                          it.what && it.best && !it.hidden);
check("a record with words in `what` and `best` to edit", at >= 0);
const R0 = at >= 0 ? start.items[at] : { id: "", what: "", best: "" };
const RID = R0.id;
const baseOf = (rec, f) => (Object.prototype.hasOwnProperty.call(rec || {}, f) ? digest(rec[f]) : null);
const recOf = async () => (((await api("resources")).resources || {}).items || []).find((it) => it && it.id === RID) || null;
const topV = async () => (((await api("resourceVersions")).versions || [])[0] || {}).v;
const isNow = (t) => typeof t === "string" && Math.abs(Date.parse(t) - Date.now()) < 600000;
/* The one question both editors' work has to answer yes to, asked of the new path and of the old. */
const keeps = (rec, what, best) => !!rec && rec.what === what && rec.best === best;

const A_WHAT = "PLAT-C1 test: what this is, as the first editor wrote it.";
const B_BEST = "PLAT-C1 test: who it is best for, as the second editor wrote it.";
const B_WHAT = "PLAT-C1 test: what this is, as the second editor wrote it.";
const B_BEST2 = "PLAT-C1 test: a second change to best, sent beside a clash.";
const B_BEST3 = "PLAT-C1 test: best, changed while the record was hidden.";

/* Every call the Mock replays, with the reply the server gave it. */
const STEPS = [];
async function step(id, who, call, payload) {
  const reply = await call("adminSaveResource", payload);
  STEPS.push({ id, who, payload: JSON.parse(JSON.stringify(payload)), reply });
  return reply;
}

/* 1 · the first editor changes `what` */
const s1 = await step("1 the first editor's save", UA, EA, { id: RID, fields: { what: { value: A_WHAT, base: baseOf(R0, "what") } } });
check("one changed field saves", s1.ok === true && !!s1.resource && s1.resource.what === A_WHAT, s1.error || "");
check("the server says who edited it, and when",
      !!s1.resource && s1.resource.editedBy === UA && isNow(s1.resource.editedAt),
      JSON.stringify({ editedBy: (s1.resource || {}).editedBy, editedAt: (s1.resource || {}).editedAt }));
check("a save from the pop-up records a version", Number(s1.version) > Number(handSave.version), `version ${s1.version}`);

/* 2 · the second editor, from the copy loaded before that, changes a different field */
const s2 = await step("2 the second editor, a different field", UB, EB, { id: RID, fields: { best: { value: B_BEST, base: baseOf(R0, "best") } } });
check("a second editor's save to a different field lands", s2.ok === true, s2.error || "");
const after2 = await recOf();
check("two editors on one record: both people's words are kept", keeps(after2, A_WHAT, B_BEST),
      JSON.stringify({ what: (after2 || {}).what, best: (after2 || {}).best }).slice(0, 200));

/* 3 · the second editor changes the field the first already changed */
const v2 = await topV();
const s3 = await step("3 the clash", UB, EB, { id: RID, fields: { what: { value: B_WHAT, base: baseOf(R0, "what") } } });
check("the second Save on the same field gets a conflict", s3.ok === false && !!s3.conflicts && "what" in s3.conflicts,
      JSON.stringify(s3).slice(0, 200));
check("the conflict hands back the first editor's words",
      !!s3.conflicts && s3.conflicts.what === A_WHAT && !!s3.current && s3.current.what === A_WHAT && s3.current.best === B_BEST);
check("the conflict is said in words", /Somebody else changed/.test(s3.error || ""), s3.error || "");
const after3 = await recOf();
check("a conflict writes nothing", keeps(after3, A_WHAT, B_BEST) && (await topV()) === v2,
      JSON.stringify({ what: (after3 || {}).what }).slice(0, 160));

/* 4 · a clash beside a clean field: all or nothing */
const s4 = await step("4 a clash beside a clean field", UB, EB, { id: RID, fields: {
  what: { value: B_WHAT, base: baseOf(R0, "what") }, best: { value: B_BEST2, base: digest(B_BEST) } } });
check("a clash beside a clean field writes neither",
      s4.ok === false && !!s4.conflicts && Object.keys(s4.conflicts).join() === "what" && keeps(await recOf(), A_WHAT, B_BEST) &&
      (await topV()) === v2, JSON.stringify(s4.conflicts || s4).slice(0, 200));

/* 5 · the second editor saves again over the words they have now seen */
const s5 = await step("5 the rebased save", UB, EB, { id: RID, fields: { what: { value: B_WHAT, base: digest((s3.conflicts || {}).what) } } });
check("a Save made after seeing the other editor's words lands", s5.ok === true && keeps(s5.resource, B_WHAT, B_BEST), s5.error || "");

/* 6 · hiding: the server stamps it, on the transition only, and un-hiding clears it */
const s6a = await step("6a the first editor hides it", UA, EA, { id: RID, fields: { hidden: { value: 1, base: baseOf(s5.resource, "hidden") } } });
const h6 = s6a.resource || {};
check("hiding is stamped by the server", s6a.ok === true && h6.hidden === 1 && h6.hiddenBy === UA && isNow(h6.hiddenAt),
      JSON.stringify({ ok: s6a.ok, hidden: h6.hidden, hiddenBy: h6.hiddenBy, hiddenAt: h6.hiddenAt, error: s6a.error }));
const s6b = await step("6b the second editor changes a hidden record", UB, EB, { id: RID, fields: { best: { value: B_BEST3, base: digest(B_BEST) } } });
const h6b = s6b.resource || {};
check("an edit to a hidden record leaves who hid it alone",
      s6b.ok === true && h6b.hidden === 1 && h6b.hiddenBy === UA && h6b.hiddenAt === h6.hiddenAt && h6b.editedBy === UB,
      JSON.stringify({ hiddenBy: h6b.hiddenBy, editedBy: h6b.editedBy, error: s6b.error }));
const s6c = await step("6c the second editor shows it again", UB, EB, { id: RID, fields: { hidden: { value: null, base: digest(1) } } });
const h6c = s6c.resource || {};
check("showing it again clears who hid it", s6c.ok === true && !("hidden" in h6c) && !("hiddenBy" in h6c) && !("hiddenAt" in h6c),
      JSON.stringify({ hidden: h6c.hidden, hiddenBy: h6c.hiddenBy, error: s6c.error }));

/* 7 · what a save from the pop-up may not name */
const before7 = JSON.stringify(await recOf());
for (const f of ["hiddenBy", "editedBy", "terms", "id"]) {
  const r = await step(`7 the field ${f}`, UA, EA, { id: RID, fields: { [f]: { value: "x", base: null } } });
  check(`${f} is refused as not a field`, r.ok === false && new RegExp(`${f} is not a field`).test(r.error || ""), r.error || "");
}
const r7k = await step("7 a prototype key", UA, EA, { id: RID, fields: JSON.parse('{"constructor":{"value":"x","base":null}}') });
check("a prototype-shaped field is refused", r7k.ok === false && /constructor/.test(r7k.error || ""), r7k.error || "");
const r7n = await step("7 nothing changed", UA, EA, { id: RID, fields: {} });
check("a save that names no field is refused", r7n.ok === false && /Nothing to save/.test(r7n.error || ""), r7n.error || "");
const r7g = await step("7 a record that is not there", UA, EA, { id: "no-such-resource", fields: { what: { value: "x", base: null } } });
check("a record that is not in the library is refused", r7g.ok === false && /no longer in the library/.test(r7g.error || ""), r7g.error || "");
check("none of those wrote anything", JSON.stringify(await recOf()) === before7);

/* 8 · who may not save at all */
const try8 = { id: RID, fields: { what: { value: "PLAT-C1 test: refused.", base: digest(B_WHAT) } } };
const m8 = await EM("adminSaveResource", try8);
check("a member is refused", m8.ok === false, JSON.stringify(m8).slice(0, 160));
const pause = await api("adminSetActive", { username: RV[3].username, active: false });
check("the super admin pauses an account", pause.ok === true, pause.error || "");
const p8 = await EP("adminSaveResource", try8);
check("a paused account's open session is refused", p8.ok === false, JSON.stringify(p8).slice(0, 160));
const o8 = await OUTSIDER("adminSaveResource", try8);
check("a signed-out caller is refused", o8.ok === false, JSON.stringify(o8).slice(0, 160));
check("none of the three wrote anything", JSON.stringify(await recOf()) === before7);

/* 9 · the edit log */
const LANDED = STEPS.filter((x) => x.reply && x.reply.ok === true);
const log9 = await api("adminEdits", { what: "adminSaveResource" });
const rows9 = (log9.edits || []).filter((e) => e.target === RID);
check("each save that landed is one row in the edit log, and a refused one is none",
      log9.ok === true && rows9.length === LANDED.length, `${rows9.length} rows for ${LANDED.length} saves`);
const e9 = (log9.edits || [])[0] || {};
check("the newest row names the edit, the record, who, and the record before and after",
      e9.label === "Resource edited" && e9.target === RID && e9.actor === UB && !!e9.prev && !!e9.next &&
      e9.prev.hidden === 1 && !("hidden" in e9.next), JSON.stringify({ label: e9.label, target: e9.target, actor: e9.actor }));

/* 10 · CALIBRATION, server: the old path in the same two-editor order. Each editor posts the
   library as their page loaded it, with their one change. If the both-kept line above could
   not fail, this would come back kept too. */
const loaded = (await api("resources")).resources;
const oldA = JSON.parse(JSON.stringify(loaded)), oldB = JSON.parse(JSON.stringify(loaded));
const at10 = (loaded.items || []).findIndex((it) => it && it.id === RID);
oldA.items[at10].what = A_WHAT;
oldB.items[at10].best = B_BEST;
const o10a = await EA("adminSaveResources", { resources: oldA });
const o10b = await EB("adminSaveResources", { resources: oldB });
const after10 = await recOf();
check("calibration: the old whole-library save, same order, loses the first editor's words",
      o10a.ok === true && o10b.ok === true && !keeps(after10, A_WHAT, B_BEST) && (after10 || {}).what === loaded.items[at10].what,
      JSON.stringify({ a: o10a.ok, b: o10b.ok, what: (after10 || {}).what }).slice(0, 200));

/* 11 · and the way back */
const vs11 = (await api("resourceVersions")).versions || [];
check("every save from the pop-up is a version, as an edit on the site",
      LANDED.every((x) => vs11.some((v) => v.v === Number(x.reply.version) && /Edited on the site/i.test(v.source || ""))),
      JSON.stringify(vs11.map((v) => [v.v, v.source])).slice(0, 240));
const back11 = await api("adminRollbackResources", { v: Number(handSave.version), apply: true });
const after11 = await recOf();
check("rolling back puts the record back as it was before either editor",
      back11.ok === true && keeps(after11, R0.what, R0.best) && ("editedBy" in after11) === ("editedBy" in R0),
      back11.error || JSON.stringify({ what: (after11 || {}).what }).slice(0, 160));

/* ---- the same calls against the Mock's twin ---- */
const acorn = await import("acorn"), walk = await import("acorn-walk");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
/* The block's own helpers, by name, at the top scope of app.js — the closure of what it reads. */
const NEEDS = ["plainOnly", "hasMarkup", "URL_BARE_HOST_RE", "URL_KNOWN_SCHEME_RE", "URL_ANY_SCHEME_RE", "normWebUrl",
               "PROTOTYPE_KEYS", "isSafeKey", "unsafeKeyMessage", "firstUnsafeKey", "ovText", "fmt", "csvFileCell", "csvUncell",
               "readCsvCell", "ovStableStringify", "ovDigest", "ovIsChangeEntry", "ovMergeBucket", "resApplyEdits", "resEditChanges", "RES_FIELDS"];
const found = new Map();
let resBlock = null, resBlocks = 0;
walk.full(acorn.parse(appSrc, { ecmaVersion: 2022, locations: true }), (n) => {
  if (n.type === "FunctionDeclaration" && n.loc.start.column === 2 && NEEDS.includes(n.id.name)) {
    found.set(n.id.name, (found.get(n.id.name) || []).concat([n]));
  }
  if (n.type === "VariableDeclaration" && n.loc.start.column === 2) {
    for (const d of n.declarations) {
      if (d.id.type === "Identifier" && NEEDS.includes(d.id.name)) found.set(d.id.name, (found.get(d.id.name) || []).concat([n]));
    }
  }
  if (n.type === "IfStatement" &&
      /^action === "adminSaveResources" \|\| action === "adminSaveResource" \|\|/.test(appSrc.slice(n.test.start, n.test.end))) {
    resBlock = appSrc.slice(n.start, n.end); resBlocks++;
  }
});
const unfound = NEEDS.filter((k) => (found.get(k) || []).length !== 1);
check("the Mock's resource block and each helper it reads are found once", resBlocks === 1 && !unfound.length,
      `block ${resBlocks}, not found once: ${unfound.join(", ")}`);
if (resBlocks === 1 && !unfound.length) {
  const helpers = [...new Set(NEEDS.map((k) => found.get(k)[0]))].sort((a, b) => a.start - b.start)
    .map((n) => appSrc.slice(n.start, n.end)).join("\n");
  const build = (block) => new Function("put", "done",
    helpers + "\nreturn function (action, p, s, u) {\n" + block + "\nreturn undefined; };")(() => {}, (o) => o);
  const replay = (twin) => {
    const s = { resources: JSON.parse(JSON.stringify(start)), resvers: [] };
    return STEPS.map((x) => {
      try {
        const r = twin("adminSaveResource", JSON.parse(JSON.stringify(x.payload)), s, x.who);
        return r === undefined ? { "(no reply)": true } : JSON.parse(JSON.stringify(r));
      } catch (e) { return { "(threw)": String((e && e.message) || e) }; }
    });
  };
  /* Not compared: the version number and the prune count, which count a history the Mock does
     not share, and the log entry, which neither half sends. A time within ten minutes is "now". */
  const normal = (v, top = true) => {
    if (Array.isArray(v)) return v.map((x) => normal(x, false));
    if (v && typeof v === "object") {
      const o = {};
      for (const k of Object.keys(v).sort()) {
        if (top && (k === "version" || k === "pruned" || k === "_log")) continue;
        o[k] = normal(v[k], false);
      }
      return o;
    }
    if (typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(v) && isNow(v)) return "<now>";
    return v;
  };
  function firstGap(a, b, p = "") {
    if (JSON.stringify(a) === JSON.stringify(b)) return null;
    if (a && b && typeof a === "object" && typeof b === "object") {
      const keys = [...new Set(Object.keys(a).concat(Object.keys(b)))];
      for (const k of keys) { const g = firstGap(a[k], b[k], p + "." + k); if (g) return g; }
    }
    if (typeof a === "string" && typeof b === "string") {
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      const from = Math.max(0, i - 60);
      return `${p}: from character ${i}: server ${JSON.stringify(a.slice(from, i + 100))} · Mock ${JSON.stringify(b.slice(from, i + 100))}`;
    }
    return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 160)} · Mock ${String(JSON.stringify(b)).slice(0, 160)}`;
  }
  const gaps = (mock) => STEPS.map((x, i) => firstGap(normal(x.reply), normal(mock[i])));
  const real = gaps(replay(build(resBlock)));
  STEPS.forEach((x, i) => check(`the Mock answers as the server does: ${x.id}`, !real[i], real[i] || ""));
  /* CALIBRATION, Mock: the twin with its conflict test switched off. */
  const OFF = "if (Object.keys(rmg.conflicts).length)";
  const offs = resBlock.split(OFF).length - 1;
  const broken = offs === 1 ? gaps(replay(build(resBlock.replace(OFF, "if (false)")))) : [];
  const firstBad = broken.findIndex((g) => !!g);
  check("calibration: a Mock that never refuses a clash first disagrees on the clash",
        offs === 1 && firstBad >= 0 && STEPS[firstBad].id === "3 the clash",
        offs === 1 ? `first gap at ${firstBad < 0 ? "none" : STEPS[firstBad].id}` : `${offs} conflict tests found`);

  /* The list and the single-resource route share Save. Both now send changed fields and their bases;
     exercise that actual action, including concurrent requests and its Mock twin. */
  const changeWire = new Function(helpers + "\nreturn resEditChanges;")();
  const batchStart = JSON.parse(JSON.stringify((await api("resources")).resources));
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const atA = 0, atB = 1;
  const mineA = copy(batchStart), mineB = copy(batchStart);
  mineA.items[atA].what = "Fictional independent edit A";
  mineB.items[atB].what = "Fictional independent edit B";
  const nativeBatch = await Promise.all([
    EA("adminSaveResources", { edits: changeWire(batchStart, mineA), current: batchStart }),
    EB("adminSaveResources", { edits: changeWire(batchStart, mineB), current: batchStart }),
  ]);
  const combined = (await api("resources")).resources;
  check("list Save keeps overlapping edits on independent resources and separate versions",
    nativeBatch.every(r => r.ok) && nativeBatch[0].version !== nativeBatch[1].version &&
    combined.items[atA].what === mineA.items[atA].what && combined.items[atB].what === mineB.items[atB].what);
  const mt = build(resBlock), ms = { resources: copy(batchStart), resvers: [] };
  const ma = mt("adminSaveResources", { edits: changeWire(copy(batchStart), copy(mineA)), current: copy(batchStart) }, ms, UA);
  const mb = mt("adminSaveResources", { edits: changeWire(copy(batchStart), copy(mineB)), current: copy(batchStart) }, ms, UB);
  check("list Save Mock agrees on the complete combined resource document",
    ma.ok && mb.ok && !firstGap(normal(combined), normal(ms.resources)));
  const stale = copy(batchStart);
  stale.items[atA].what = "Fictional conflicting edit";
  const vBefore = (await api("resourceVersions")).versions;
  const clash = await EB("adminSaveResources", { edits: changeWire(batchStart, stale), current: batchStart });
  const mockClash = mt("adminSaveResources", { edits: changeWire(copy(batchStart), copy(stale)), current: copy(batchStart) }, ms, UB);
  check("list Save refuses a real field conflict, leaves all records and versions intact",
    !clash.ok && clash.conflicts.length && !firstGap(normal(clash), normal(mockClash)) &&
    !firstGap(normal(combined), normal((await api("resources")).resources)) &&
    JSON.stringify(vBefore) === JSON.stringify((await api("resourceVersions")).versions));
  const removeChanged = copy(batchStart);
  removeChanged.items.splice(atA, 1);
  const deletionClash = await EA("adminSaveResources", { edits: changeWire(batchStart, removeChanged), current: batchStart });
  const mockDeletionClash = mt("adminSaveResources", { edits: changeWire(copy(batchStart), copy(removeChanged)), current: copy(batchStart) }, ms, UA);
  check("list Save refuses a stale removal of a changed resource in both halves",
    !deletionClash.ok && !firstGap(normal(deletionClash), normal(mockDeletionClash)));
  const addA = copy(combined), addB = copy(combined);
  addA.items.push({ id: "fictional-list-a", name: "Fictional list addition A", url: "" });
  addB.items.push({ id: "fictional-list-b", name: "Fictional list addition B", url: "" });
  const newA = await EA("adminSaveResources", { edits: changeWire(combined, addA), current: combined });
  const newB = await EB("adminSaveResources", { edits: changeWire(combined, addB), current: combined });
  const mockNewA = mt("adminSaveResources", { edits: changeWire(copy(combined), copy(addA)), current: copy(combined) }, ms, UA);
  const mockNewB = mt("adminSaveResources", { edits: changeWire(copy(combined), copy(addB)), current: copy(combined) }, ms, UB);
  check("list Save preserves independent additions and the Mock replies match",
    newA.ok && newB.ok && newB.resources.items.length === combined.items.length + 2 &&
    !firstGap(normal(newA), normal(mockNewA)) && !firstGap(normal(newB), normal(mockNewB)));
  const oldTwin = build(resBlock);
  const oldState = { resources: copy(batchStart), resvers: [] };
  oldTwin("adminSaveResources", { resources: copy(mineA) }, oldState, UA);
  oldTwin("adminSaveResources", { resources: copy(mineB) }, oldState, UB);
  check("calibration: the old whole-library caller loses the first independent edit",
    oldState.resources.items[atA].what !== mineA.items[atA].what &&
    oldState.resources.items[atB].what === mineB.items[atB].what);

}

/* ---- 6. refusals ---- */
const gone = await api("adminRollbackResources", { v: 9999, apply: true });
check("rolling back to a version that is not stored refuses", gone.ok === false);
/* An unknown TOPIC has to be refused, because the chip it produces is one nobody can press. */
const badTopic = "id,name,cats\n" + LIB.items[0].id + "," + cell(LIB.items[0].name) + ",not_a_real_topic";
const badRes = await api("adminImportResources", { csv: badTopic, current: LIB, apply: false });
check("a topic that is not in the list is refused", badRes.ok === false,
      JSON.stringify(badRes).slice(0, 160));

console.log(out.join("\n"));
console.log(`\n${pass} passed, ${fail} failed`);
