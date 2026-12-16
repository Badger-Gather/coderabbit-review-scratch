/* SHEET BACKUP — THE WHOLE-INTRANET COPY AS A WORKBOOK, AND BACK
 * =============================================================================
 * 13 November 2026. Connect's restore points and the copy a restore takes before it
 * writes both live in the database they protect (CONNECT-RESTORE-GAPS-2026-11-13, G-1),
 * so the only backup artefact that can exist outside that database is the file a super
 * admin downloads. This suite proves the workbook shape of that file — the one the
 * Backup pane's "Download a Copy as a Workbook" produces and "Choose a Workbook"
 * restores from — in three legs:
 *
 *   A · THE CONVERTER, UNDER NODE. The shipped source of both workbook blocks is lifted
 *       out of repo/assets/js/app.js and run as written — a reimplementation here would
 *       keep passing after the shipped one broke. A synthetic file carrying the gap
 *       cases (a value longer than any spreadsheet cell, an emoji astride the chunk
 *       boundary, a training note present and absent, an acceptance with and without
 *       origin_ref, a notice body verbatim) must come back identical; a workbook
 *       rewritten the way Google Sheets writes one (shared strings, real boolean and
 *       number cells, deflated parts) must come back identical; and seven ways of
 *       damaging a workbook must each be refused by name, before anything is uploaded.
 *   B · THROUGH THE REAL ACTIONS. A backup is taken from a seeded rig, converted and
 *       rebuilt in this process, and the rebuilt file is uploaded and dry-run: it must
 *       report zero changes against the site it was taken from. The site is then
 *       changed and the rebuilt file applied, and a fresh backup must equal the first.
 *   C · RESURRECTION. The rebuilt file is restored into a SECOND rig whose database
 *       has never seen the first, and the stores are compared — exactly for the stores
 *       a restore replaces, by containment for the two append-only stores, with the
 *       one extra person a fresh database must have (its own bootstrap super). The
 *       gap the investigation names as G-3 is asserted, not lamented: the resurrected
 *       people cannot sign in, because no backup carries a credential.
 *
 *   SITE=http://127.0.0.1:8901 node ops/suite_sheetbackup.mjs
 *
 * Prints "N passed, M failed" and exits non-zero only on a failure.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import zlib from "node:zlib";
import { spawn } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REPO = path.join(ROOT, "repo");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. This suite bootstraps with `replace: true`, seeds fictional
   people, restores a backup over the rig, and starts a second rig of its own. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "bootstrap the director account with `replace: true`, seed fictional people, " +
  "take a backup, restore a workbook-rebuilt copy of it over the rig, and start a second " +
  "throwaway rig on a local port to restore the same file into");

const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;
const SECRET = fx.BOOTSTRAP_SECRET;
const USER = "director@wisc.edu";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};

/* THE SAME ROWS, WHATEVER ORDER THEIR KEYS ARRIVED IN — the comparison
   ops/suite_backup.mjs makes, for the reason it gives: jsonb does not keep an object's
   key order, so equality here is about the rows, not the spelling of the container. */
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : (v && typeof v === "object")
    ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {})
    : v;
const sameRows = (x, y) => JSON.stringify(canon(x)) === JSON.stringify(canon(y));

/* ============================ A · THE CONVERTER ============================ */
console.log(`\nSHEET BACKUP — the whole-intranet copy as a workbook — ${SITE}\n${"=".repeat(70)}`);
console.log("\n  A · the converter, as shipped");

const appSrc = fs.readFileSync(path.join(REPO, "assets", "js", "app.js"), "utf8");
function lift(startMark, endMark) {
  const a = appSrc.indexOf(startMark), b = appSrc.indexOf(endMark);
  if (a < 0 || b < a) throw new Error(`workbook markers not found in app.js (${startMark})`);
  return appSrc.slice(a, b + endMark.length);
}
const WB = new Function(
  lift("/* ===== events workbook — start ===== */", "/* ===== events workbook — end ===== */") +
  "\n" + lift("/* ===== backup workbook — start ===== */", "/* ===== backup workbook — end ===== */") +
  "\nreturn { bkWorkbookBuild, bkWorkbookParse, evxEntries, evxInflate, evxZip, evxCrc32, evxEsc, evxUnesc };"
)();

const WORDS = {
  tabs: { about: "About", kv: "Site Content", people: "People", person_alias: "Old Addresses",
          prefs: "Preferences", progress: "Training Progress", events: "Events",
          acceptances: "Privacy Acceptances", notice_versions: "Notice Versions" },
  helpTab: "How to Use", header: ["Topic", "What to Do"],
  rows: [["What this is", "A copy of Connect as a workbook."]],
};

/* A file shaped like readBackup()'s, carrying the gap cases by name. The big kv value
   is built so the emoji's two code units fall at positions 29999–30000 of its JSON
   text — exactly astride the 30,000-character chunk boundary (G-8's defect shape). */
const EMOJI = "\u{1F600}";
const SYN = {
  format: 1, profiles: "whole", takenAt: "2026-11-13T12:00:00.000Z", site: "rig",
  kv: [
    { key: "big:blob", value: { blob: "a".repeat(29990) + EMOJI + "b".repeat(40000) } },
    { key: "cfg:number", value: 42 },
    { key: "cfg:flag", value: false },
    { key: "cfg:list", value: [1, "x", null] },
    { key: "cfg:nil", value: null },
  ],
  people: [
    { username: "ada@wisc.edu", name: "Ada Example", tier: "director", active: true,
      must_change: false,
      profile: { bio: "Reads and writes", grants: ["events", "resources"], area: "wellness",
                 nested: { deep: [1, 2, { x: "y" }] } } },
    { username: "ben@wisc.edu", name: "Ben Example", tier: "member", active: false,
      must_change: true, profile: {} },
  ],
  person_alias: [
    { alias: "ada-old@wisc.edu", username: "ada@wisc.edu", note: "" },
    { alias: "ben-old@wisc.edu", username: "ben@wisc.edu", note: "kept from the old domain" },
  ],
  prefs: [
    { username: "ada@wisc.edu", value: { theme: "dark", n: 3 } },
    { username: "ben@wisc.edu", value: null },
  ],
  progress: [
    { year: 2026, username: "ada@wisc.edu", module_id: "compliance", item_id: "s1",
      done: true, note: "n".repeat(45000) + "END" },
    { year: 2026, username: "ada@wisc.edu", module_id: "compliance", item_id: "s2", done: true },
    { year: 2025, username: "ben@wisc.edu", module_id: "skills", item_id: "w1",
      done: false, note: "short note" },
  ],
  events: [
    { id: "ev-1", name: "Kickoff", when: { start: "2026-09-01" }, tags: ["a", "b"] },
    { id: "ev-2", name: "Second", nested: { list: [{ x: 1 }] } },
  ],
  acceptances: [
    { id: 1, username: "ada@wisc.edu", doc_id: "privacy", version: "2.2", text_sha256: "aa11",
      accepted_at: "2026-09-01T10:00:00.000Z", ip: "127.0.0.1",
      user_agent: "Mozilla/5.0 " + "u".repeat(31000), assent_method: "click",
      origin_ref: "invite-7" },
    { id: 2, username: "ben@wisc.edu", doc_id: "privacy", version: "2.2", text_sha256: "aa11",
      accepted_at: "2026-09-02T10:00:00.000Z", ip: "", user_agent: "Test",
      assent_method: "click" },
  ],
  notice_versions: [
    { doc_id: "privacy", version: "2.2", text_sha256: "aa11",
      body: "Line one.\nLine two, with “quotes” and an emoji " + EMOJI + ".\n",
      material: true, note: "", minted_by: "ada@wisc.edu", minted_at: "2026-09-01T09:00:00.000Z" },
    { doc_id: "privacy", version: "2.1", text_sha256: "bb22", body: "Older body.",
      material: false, note: "superseded", minted_by: "ada@wisc.edu",
      minted_at: "2026-08-01T09:00:00.000Z" },
  ],
};

const synBytes = WB.bkWorkbookBuild(SYN, WORDS);
{
  const back = await WB.bkWorkbookParse(synBytes);
  check("the synthetic file survives the workbook exactly — gap cases and all",
        sameRows(back, SYN),
        "the rebuilt file differs from the file that was written");
}
/* NO CELL OVER THE LIMIT, AND NO CHARACTER CUT IN HALF. The chunk ceiling and the
   surrogate rule are properties of the cells themselves, so they are read off the
   sheet XML rather than inferred from the round trip — a split pair rejoins cleanly
   in JavaScript and would pass a comparison while corrupting the value in any store
   that refuses lone surrogates. */
async function sheetTexts(bytes) {
  const out = new Map();
  for (const e of WB.evxEntries(bytes)) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(e.name)) continue;
    const xml = await WB.evxInflate(e);
    const texts = [];
    const re = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let m;
    while ((m = re.exec(xml))) texts.push(WB.evxUnesc(m[1]));
    out.set(e.name, { xml, texts });
  }
  return out;
}
{
  const sheets = await sheetTexts(synBytes);
  const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  let maxAll = 0, lone = "";
  for (const { texts } of sheets.values()) {
    for (const t of texts) {
      maxAll = Math.max(maxAll, t.length);
      if (LONE.test(t)) lone = "a cell holds half a character";
    }
  }
  check("no cell in any tab holds more than 30,000 characters", maxAll <= 30000, `longest ${maxAll}`);
  check("no chunk boundary falls inside a character", !lone, lone);
  const kvSheet = [...sheets.values()].find((s) => s.xml.includes("big:blob"));
  const firstChunk = kvSheet && kvSheet.texts.find((t) => t.startsWith('{"blob":"'));
  check("the value astride the boundary is cut at 29,999 — one short, pair intact, " +
        "and the next part opens with the whole character",
        !!firstChunk && firstChunk.length === 29999 &&
        kvSheet.texts.some((t) => t.startsWith(EMOJI)),
        `first chunk ${firstChunk ? firstChunk.length : "not found"}`);
}

/* THE WAY GOOGLE SHEETS WRITES IT BACK. Sheets does not return the file it was given:
   strings move to a shared table, a cell a person touched may come back as a real
   boolean or a real number, and the parts are deflated. This rewrite imitates that
   spelling, and the rebuilt file must still be the same file. */
function zipDeflated(entries) {
  const parts = [], central = [];
  let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, "utf8");
    const comp = zlib.deflateRawSync(data);
    const crc = WB.evxCrc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6);
    lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, name);
    off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
async function sheetsRewrite(bytes) {
  const texts = new Map();
  for (const e of WB.evxEntries(bytes)) texts.set(e.name, await WB.evxInflate(e));
  const sheetOf = (needle) => [...texts.keys()].find(
    (n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n) && texts.get(n).includes(needle));
  /* A real boolean and a real number, where the writer put text. */
  const ppl = sheetOf("must_change");
  texts.set(ppl, texts.get(ppl).replace(
    /<c r="E2" t="inlineStr" s="2"><is><t[^>]*>true<\/t><\/is><\/c>/,
    '<c r="E2" t="b"><v>1</v></c>'));
  const prg = sheetOf("module_id");
  texts.set(prg, texts.get(prg).replace(
    /<c r="A2" t="inlineStr" s="2"><is><t[^>]*>2026<\/t><\/is><\/c>/,
    '<c r="A2"><v>2026</v></c>'));
  /* Every remaining string moves to the shared table. */
  const shared = [];
  for (const [name, xml] of texts) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) continue;
    texts.set(name, xml.replace(
      /<c r="([A-Z]+\d+)"[^>]*?t="inlineStr"[^>]*><is><t[^>]*>([\s\S]*?)<\/t><\/is><\/c>/g,
      (whole, ref, inner) => {
        shared.push(WB.evxUnesc(inner));
        return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`;
      }));
  }
  const sst = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
    `count="${shared.length}" uniqueCount="${shared.length}">` +
    shared.map((t) => `<si><t xml:space="preserve">${WB.evxEsc(t)}</t></si>`).join("") + `</sst>`;
  texts.set("[Content_Types].xml", texts.get("[Content_Types].xml").replace("</Types>",
    `<Override PartName="/xl/sharedStrings.xml" ` +
    `ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`));
  const entries = [...texts.entries()].map(([name, text]) => ({ name, data: text }));
  const wbAt = entries.findIndex((e) => e.name === "xl/workbook.xml");
  entries.splice(wbAt + 1, 0, { name: "xl/sharedStrings.xml", data: sst });
  return zipDeflated(entries);
}
{
  const back = await WB.bkWorkbookParse(await sheetsRewrite(synBytes));
  check("a workbook in a spreadsheet's own spelling — shared strings, typed cells, " +
        "deflated parts — rebuilds the same file", sameRows(back, SYN),
        "the rebuilt file differs after the Sheets-shaped rewrite");
}

/* SEVEN WAYS TO DAMAGE IT, EACH REFUSED BY NAME. A workbook that lost rows on its way
   through a spreadsheet must fail here, in the browser, before an upload exists —
   never inside the restore, and never silently. */
async function rezip(bytes, fn) {
  const texts = new Map();
  for (const e of WB.evxEntries(bytes)) texts.set(e.name, await WB.evxInflate(e));
  fn(texts);
  return WB.evxZip([...texts.entries()].map(([name, text]) => ({ name, text })));
}
const sheetOfIn = (texts, needle) => [...texts.keys()].find(
  (n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n) && texts.get(n).includes(needle));
async function expectRefusal(bytes, code, label) {
  let got = "";
  try { await WB.bkWorkbookParse(bytes); } catch (e) { got = e && e.code || ""; }
  check(label, got === code, `refused as ${JSON.stringify(got || "(not refused)")}, expected "${code}"`);
}
await expectRefusal(await rezip(synBytes, (t) => {
  const about = sheetOfIn(t, "connect-backup/1");
  t.set(about, t.get(about).replace(
    /(>Rows: kv<\/t><\/is><\/c><c r="B\d+"[^>]*><is><t[^>]*>)(\d+)(<\/t>)/,
    (w, pre, n, post) => pre + (Number(n) + 1) + post));
}), "count", "a tab short of the rows its About tab names is refused (count)");
await expectRefusal(await rezip(synBytes, (t) => {
  const kv = sheetOfIn(t, "big:blob");
  const rows = t.get(kv).match(/<row[^>]*>[\s\S]*?<\/row>/g);
  t.set(kv, t.get(kv).replace(rows[2], ""));   /* header, part 1, PART 2, part 3 */
}), "part", "a long value missing its middle part is refused (part)");
await expectRefusal(await rezip(synBytes, (t) => {
  t.delete(sheetOfIn(t, "must_change"));
}), "store", "a workbook with a whole store's tab deleted is refused (store)");
await expectRefusal(await rezip(synBytes, (t) => {
  const about = sheetOfIn(t, "connect-backup/1");
  t.set(about, t.get(about).replace("connect-backup/1", "connect-backup/9"));
}), "marker", "a workbook without the backup mark is refused (marker)");
await expectRefusal(await rezip(synBytes, (t) => {
  const ppl = sheetOfIn(t, "must_change");
  t.set(ppl, t.get(ppl).replace(">false</t>", ">maybe</t>"));
}), "bool", "a word where true or false belongs is refused (bool)");
await expectRefusal(await rezip(synBytes, (t) => {
  const ppl = sheetOfIn(t, "must_change");
  t.set(ppl, t.get(ppl).replace(/(<c r="G2"[^>]*><is><t[^>]*>)([\s\S]*?)(<\/t><\/is><\/c>)/,
    (w, pre, inner, post) => pre + inner.slice(0, Math.floor(inner.length / 2)) + post));
}), "json", "an object cut in half inside its cell is refused (json)");
await expectRefusal(await rezip(synBytes, (t) => {
  const ppl = sheetOfIn(t, "must_change");
  const rows = t.get(ppl).match(/<row[^>]*>[\s\S]*?<\/row>/g);
  const last = rows[rows.length - 1];
  t.set(ppl, t.get(ppl).replace(last, last + last.replace(/<row r="\d+"/, '<row r="99"')));
  const about = sheetOfIn(t, "connect-backup/1");
  t.set(about, t.get(about).replace(
    /(>Rows: people<\/t><\/is><\/c><c r="B\d+"[^>]*><is><t[^>]*>)(\d+)(<\/t>)/,
    (w, pre, n, post) => pre + (Number(n) + 1) + post));
}), "dup", "the same record listed twice is refused (dup)");

/* ====================== THE API CLIENT (per ops/suite_backup.mjs) ====================== */
const jars = {};
/* CF-5, 21 November 2026 — every account here arrives on a starting password, so
   must_change stands and the router gate holds every non-remedy action until the
   person chooses their own. The login branch below completes the remedy on a
   first sign-in (changePassword is on the gate's allowlist) and remembers the
   chosen password — in this Map only, never in a fixture — so a later sign-in
   uses the word that now works. A restore can put an account back on its starting
   password, so a sign-in the remembered word fails is retried on the word the
   caller passed, and the remedy is completed again there. */
const chosenPw = new Map();
const loginRetry = new Set();
async function callAt(base, who, action, payload = {}) {
  const key = `${base}|${who}`;
  if (action === "login" && payload && payload.username && !loginRetry.has(key)) {
    const ch = chosenPw.get(`${base}|${payload.username}`);
    if (ch && payload.password && payload.password !== ch) {
      loginRetry.add(key);
      const first = await callAt(base, who, action, { ...payload, password: ch });
      loginRetry.delete(key);
      if (first && first.ok) return first;
    }
  }
  const res = await fetch(`${base}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8",
               ...(jars[key] ? { cookie: jars[key] } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jars[key] = `bsi_sess=${m[1]}`;
  let out;
  try { out = await res.json(); }
  catch { out = { ok: false, error: `not JSON (${res.status})`, status: res.status }; }
  out.status = res.status;
  if (action === "login" && out.ok) {
    if ((await callAt(base, who, "noticeState")).outstanding) {
      await callAt(base, who, "acceptNotice");
    }
    if (out.user && out.user.mustChange && payload.password) {
      await callAt(base, who, "changePassword", { current: payload.password, next: payload.password + "-chosen-1" });
      chosenPw.set(`${base}|${payload.username}`, payload.password + "-chosen-1");
    }
  }
  return out;
}
const call = (who, action, payload) => callAt(SITE, who, action, payload);
const api = (action, payload) => call("super", action, payload);

/* The download and the upload, the way the screen does them — parts in both
   directions, the part size read out of the server's own reply. */
async function downloadAt(base, who) {
  const c = (action, payload) => callAt(base, who, action, payload);
  const first = await c("adminSiteBackup", {});
  if (!first.ok || typeof first.text !== "string") {
    return { file: null, error: (first && first.error) || "the reply carried no part of a file" };
  }
  let text = first.text;
  for (let n = 1; n < Number(first.parts || 1); n++) {
    const r = await c("adminSiteBackup", { id: first.id, part: n });
    if (!r.ok) return { file: null, error: `part ${n + 1}: ${r.error}` };
    text += String(r.text || "");
  }
  try { return { file: JSON.parse(text), error: "" }; }
  catch (e) { return { file: null, error: `the parts did not reassemble: ${e.message}` }; }
}
async function uploadAt(base, who, obj) {
  const c = (action, payload) => callAt(base, who, action, payload);
  const text = JSON.stringify(obj);
  const begin = await c("adminRestoreBegin", { bytes: text.length });
  if (!begin.ok) return { id: "", error: begin.error || "adminRestoreBegin refused" };
  const size = Number(begin.partChars || 0);
  if (!size) return { id: "", error: "the server stated no part size" };
  const slices = [];
  for (let i = 0; i < text.length; i += size) slices.push(text.slice(i, i + size));
  for (let i = 0; i < slices.length; i++) {
    const r = await c("adminRestorePart", { id: begin.id, seq: i, of: slices.length, text: slices[i] });
    if (!r.ok) return { id: "", error: `part ${i + 1}: ${r.error}` };
  }
  return { id: begin.id, error: "" };
}
async function applyRestore(base, who, uploadId) {
  const c = (action, payload) => callAt(base, who, action, payload);
  let r = await c("adminRestoreBackup", { upload: uploadId, apply: true });
  let guard = 0;
  while (r.ok && r.applied && !r.done && guard++ < 400) {
    r = await c("adminRestoreBackup", { upload: uploadId, apply: true });
  }
  return r;
}

/* ============================ B · THROUGH THE ACTIONS ============================ */
console.log("\n  B · a real backup, converted, put back");
await api("bootstrap", { secret: SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const si = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
if (!si.ok) { console.log("could not sign in:", JSON.stringify(si)); process.exit(1); }

const PEOPLE = [
  { username: "sheet.person1@wisc.edu", name: "Sheet Person 1", tier: "director",
    password: "Sheet-pass-1" },
  { username: "sheet.person2@wisc.edu", name: "Sheet Person 2", tier: "member",
    password: "Sheet-pass-2" },
  { username: "sheet.person3@wisc.edu", name: "Sheet Person 3", tier: "member",
    password: "Sheet-pass-3" },
];
{
  const head = ["Email", "Name", "Permission", "Active", "Starting password", "Directorate",
                "Pronouns", "Phone", "Majors and certificates"];
  const rows = PEOPLE.map((p) => [p.username, p.name, p.tier, "yes", p.password, "wellness",
                                  "they/them", "608-555-0100", "Psychology"]);
  const csv = [head, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const app = await api("adminImportPeople", { csv, apply: true });
  check("the seed roster imports", app.ok === true, JSON.stringify(app).slice(0, 200));
  const a = await api("adminSetPersonArea", { username: PEOPLE[0].username, area: "wellness" });
  const g = await api("adminSetGrants", { username: PEOPLE[0].username, grants: ["events", "resources"] });
  check("one person carries a directorate area and two narrow permissions in their profile",
        a.ok === true && g.ok === true,
        `${JSON.stringify(a).slice(0, 80)} ${JSON.stringify(g).slice(0, 80)}`);
  const RESOURCES = JSON.parse(fs.readFileSync(path.join(REPO, "modules", "resources.json"), "utf8"));
  const rs = await api("adminSaveResources", { resources: RESOURCES });
  check("the shipped resource list is saved once — one kv row far beyond any cell",
        rs.ok === true, JSON.stringify(rs).slice(0, 160));
  await api("adminPostAnnouncement", { title: "Sheet Seed Notice", body: "<p>Seeded.</p>" });
  await api("adminSaveEvent", { event: { name: "Sheet Seed Event", date: "2026-11-20",
    type: "Training", location: "Union South", whoFor: "Everyone" } });
  const inn = await call("noted", "login",
    { username: PEOPLE[1].username, password: PEOPLE[1].password });
  const w = await call("noted", "complete",
    { moduleId: "compliance", itemId: "s4", note: "Sheet Person 2 acknowledged this on paper" });
  check("one training record carries a typed note", inn.ok === true && w.ok === true,
        `${JSON.stringify(inn).slice(0, 100)} ${JSON.stringify(w).slice(0, 100)}`);
}

const F1 = (await downloadAt(SITE, "super")).file;
check("a backup of the seeded site downloads", !!F1);
let rebuilt = null;
if (F1) {
  const bigKv = (F1.kv || []).some((r) => JSON.stringify(r.value).length > 30000);
  check("the backup holds a kv value longer than a spreadsheet cell — chunking is exercised " +
        "on real data, not only on the synthetic file", bigKv);
  rebuilt = await WB.bkWorkbookParse(WB.bkWorkbookBuild(F1, WORDS));
  check("the real backup survives the workbook exactly", sameRows(rebuilt, F1));
}
if (rebuilt) {
  const up = await uploadAt(SITE, "super", rebuilt);
  check("the rebuilt file uploads in parts", !!up.id, up.error);
  const dry = await api("adminRestoreBackup", { upload: up.id, apply: false });
  check("the dry run of the rebuilt file reports zero changes against its own site",
        dry.ok === true && dry.applied === false && Array.isArray((dry.preview || {}).stores) &&
        dry.preview.stores.every((s) => (s.added || 0) === 0 && (s.changed || 0) === 0 &&
                                        (s.removed || 0) === 0),
        JSON.stringify((dry.preview || {}).stores || dry).slice(0, 300));
  await api("adminPostAnnouncement", { title: "After the copy", body: "<p>Posted after.</p>" });
  const r = await applyRestore(SITE, "super", up.id);
  check("the rebuilt file restores to completion and verifies clean",
        r.ok === true && r.done === true && Array.isArray(r.left) && r.left.length === 0,
        JSON.stringify(r).slice(0, 240));
  await api("login", { username: USER, password: fx.DEMO_PASSWORD });
  const F3 = (await downloadAt(SITE, "super")).file;
  check("after the restore, a fresh backup equals the first, store for store",
        !!F3 && ["kv", "people", "person_alias", "prefs", "progress", "events",
                 "acceptances", "notice_versions"]
          .every((s) => sameRows(F3[s] || [], F1[s] || [])),
        F3 ? "" : "the post-restore download failed");
}

/* ============================ C · RESURRECTION ============================ */
console.log("\n  C · the same file, into a database that has never seen it");
let child = null, childLog = "";
try {
  const port2 = 20000 + (process.pid % 20000);
  const SITE2 = `http://127.0.0.1:${port2}`;
  child = spawn(process.execPath,
    [path.join(ROOT, "ops", "dev.mjs"), "--no-build"],
    { cwd: ROOT, env: { ...process.env, PORT: String(port2), BOOTSTRAP_SECRET: SECRET },
      stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => { childLog += d; });
  child.stderr.on("data", (d) => { childLog += d; });
  let up2 = false;
  for (let i = 0; i < 180 && !up2; i++) {
    try {
      const r = await fetch(`${SITE2}/api`, { method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "noticeState" }) });
      await r.json(); up2 = true;
    } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  check("a second, fresh rig starts", up2, childLog.slice(-300));
  if (up2 && rebuilt) {
    const c2 = (who, action, payload) => callAt(SITE2, who, action, payload);
    const boot = await c2("super", "bootstrap",
      { secret: SECRET, username: "freshsuper@wisc.edu", password: fx.DEMO_PASSWORD,
        name: "Fresh Super", tier: "super", replace: true });
    const li = await c2("super", "login",
      { username: "freshsuper@wisc.edu", password: fx.DEMO_PASSWORD });
    check("the fresh rig bootstraps its own super admin", boot.ok === true && li.ok === true,
          JSON.stringify(boot).slice(0, 160));
    /* The fresh rig's own state before the restore — its super's acceptance of the
       notice, and the built-in notice version its first read minted. The two
       append-only stores are asserted against this below. */
    const F0 = (await downloadAt(SITE2, "super")).file;
    const up = await uploadAt(SITE2, "super", rebuilt);
    const r = up.id ? await applyRestore(SITE2, "super", up.id) : { ok: false, error: up.error };
    check("the rebuilt file restores into the fresh database to completion",
          r.ok === true && r.done === true, JSON.stringify(r).slice(0, 240));
    await c2("super", "login", { username: "freshsuper@wisc.edu", password: fx.DEMO_PASSWORD });
    const F4 = (await downloadAt(SITE2, "super")).file;
    check("the resurrected site's replaced stores equal the file's, exactly",
          !!F4 && ["kv", "prefs", "person_alias", "progress", "events"]
            .every((s) => sameRows(F4[s] || [], F1[s] || [])));
    if (F4) {
      const byUser = new Map((F4.people || []).map((p) => [p.username, p]));
      check("every person in the file is in the resurrected site, row for row — plus exactly " +
            "the fresh rig's own bootstrap super",
            (F1.people || []).every((p) => byUser.has(p.username) &&
                                           sameRows(byUser.get(p.username), p)) &&
            (F4.people || []).length === (F1.people || []).length + 1,
            `${(F4.people || []).length} people against ${(F1.people || []).length} in the file`);
      /* APPEND-ONLY MEANS APPEND-ONLY, IN A RESURRECTION TOO. Both writers insert
         with ON CONFLICT DO NOTHING — acceptances on their serial id, notice versions
         on (doc_id, text_sha256) — so a record the fresh rig already holds (its own
         super's acceptance; the built-in notice it minted on first read) is never
         rewritten by a file, and the file's row for that key is the one thing a
         restore deliberately does not carry. Asserted as exactly that: every
         non-colliding file row lands whole, every colliding key keeps the fresh
         rig's own row, and nothing else appears. */
      const byId = new Map((F4.acceptances || []).map((a) => [a.id, a]));
      const ownIds = new Set((F0.acceptances || []).map((a) => a.id));
      check("every acceptance in the file lands in the resurrected site — except the id " +
            "the fresh rig had already given its own super, whose record stands",
            (F1.acceptances || []).every((a) => ownIds.has(a.id)
              ? sameRows(byId.get(a.id), (F0.acceptances || []).find((x) => x.id === a.id))
              : byId.has(a.id) && sameRows(byId.get(a.id), a)) &&
            (F4.acceptances || []).length ===
              new Set([...ownIds, ...(F1.acceptances || []).map((a) => a.id)]).size,
            `${(F4.acceptances || []).length} acceptances`);
      const nKey = (n) => `${n.doc_id} ${n.text_sha256}`;
      const byKey = new Map((F4.notice_versions || []).map((n) => [nKey(n), n]));
      const ownKeys = new Set((F0.notice_versions || []).map(nKey));
      check("every notice version in the file lands in the resurrected site — except the " +
            "built-in the fresh rig minted for itself, which stands as minted",
            (F1.notice_versions || []).every((n) => ownKeys.has(nKey(n))
              ? sameRows(byKey.get(nKey(n)), (F0.notice_versions || []).find((x) => nKey(x) === nKey(n)))
              : byKey.has(nKey(n)) && sameRows(byKey.get(nKey(n)), n)) &&
            (F4.notice_versions || []).length ===
              new Set([...ownKeys, ...(F1.notice_versions || []).map(nKey)]).size,
            `${(F4.notice_versions || []).length} notice versions`);
    }
    /* G-3, asserted: the file carries no credential by design, so a person the file
       brought back has no way in until an account is re-seeded for them. */
    const ghost = await c2("ghost", "login",
      { username: PEOPLE[0].username, password: PEOPLE[0].password });
    check("G-3: a person restored from the file cannot sign in — no backup carries a credential",
          ghost.ok === false, JSON.stringify(ghost).slice(0, 160));
  }
} finally {
  if (child) child.kill();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
