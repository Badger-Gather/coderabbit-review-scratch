/* edge-probes.mjs — data-integrity and edge-case checks against the real function (P4).
 * Read-only, throwaway db. Run after matrix.mjs has seeded the roster.
 *   node docs/audit/2026-08-28/scripts/edge-probes.mjs > docs/audit/2026-08-28/logs/edge-probes-<hhmm>.txt
 */
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = resolve(HERE, "..", "..", "..", "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
function jar() { let c = ""; return { async call(a, p = {}) { const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(c ? { cookie: c } : {}) }, body: JSON.stringify({ action: a, ...p }) }); const sc = r.headers.get("set-cookie") || ""; const m = /bsi_sess=([^;]*)/.exec(sc); if (m) c = `bsi_sess=${m[1]}`; try { return await r.json(); } catch { return { ok: false }; } } }; }
async function signIn(s, u, p) { const r = await s.call("login", { username: u, password: p, geo: { country: "US" } }); if (r.ok) { const st = await s.call("noticeState", {}); if (st.outstanding) await s.call("acceptNotice", {}); } return r; }
const line = (id, v, d) => console.log(`${v.padEnd(11)} ${id}  ${d}`);
const su = jar(); if (!(await signIn(su, "director@wisc.edu", "local-demo-1")).ok) { console.log("FATAL: no super"); process.exit(1); }
console.log(`# edge-probes — ${SITE}\n`);
const { acadYear } = await import("file://" + join(PKG, "netlify/lib/store.mjs"));

/* ---- L10 · CSV exports do NOT prefix-escape a cell starting with = + - @ (formula injection) ---- */
{
  // put a dangerous value on a person and export the roster CSV
  await su.call("adminSavePerson", { username: "member@wisc.edu", fields: { funFact: "=1+2" } });
  const exp = await su.call("adminRosterExport", {});
  const row = (exp.rows || []).find((r) => r.username === "member@wisc.edu");
  const raw = row ? String(row.funFact) : "";
  // adminRosterExport returns ROWS; the client builds the CSV. The server value is unescaped;
  // the question is whether the value that reaches a spreadsheet starts with = with no guard.
  line("DATA-INJ", /^[=+\-@\t]/.test(raw) ? "CONFIRMED" : "not-repro",
    `adminRosterExport funFact = ${JSON.stringify(raw)} (a cell beginning = + - @ or TAB is a formula to Excel; no export prefix-escapes — csv.mjs csvCell only quotes , " newline)`);
  // edit-log CSV: put a summary-shaped value... simpler: assert the quoter never prefixes.
}

/* ---- academic-year boundary: acadYear flips at month >= 7 (1 July) ---- */
{
  const jun30 = acadYear(new Date("2027-06-30T12:00:00Z"));
  const jul01 = acadYear(new Date("2027-07-01T12:00:00Z"));
  line("YEAR", (jun30 === 2026 && jul01 === 2027) ? "INFO" : "surprise",
    `acadYear(30 Jun 2027)=${jun30}, acadYear(1 Jul 2027)=${jul01} — progress key flips on 1 July; last year's ticks stay under the old key (by design). Note: acadYear reads the SERVER's local getMonth(), not America/Chicago, so a request at UTC midnight on 30 Jun/1 Jul is ambiguous by up to the server's offset.`);
}

/* ---- partial save / repeat: uploading the same roster twice is a visible no-op ---- */
{
  const csv = "Email,Name\nmember@wisc.edu,Aud Member\n";
  const first = await su.call("adminImportPeople", { csv });
  const again = await su.call("adminImportPeople", { csv });
  line("REPEAT", (again.unchanged >= 1) ? "INFO" : "check",
    `re-import of an unchanged row: created ${again.created} updated ${again.updated} unchanged ${again.unchanged} — a repeat is a visible no-op (good).`);
}

/* ---- double-submit an event: two saves of a NEW event (no id) make two events ---- */
{
  const ev = { event: { name: "Dbl Submit", date: "2026-09-15", location: "Union" } };
  const a = await su.call("adminSaveEvent", ev);
  const b = await su.call("adminSaveEvent", ev);
  const list = await su.call("events", {});
  const n = (list.events || []).filter((e) => e.name === "Dbl Submit").length;
  line("DOUBLE", n >= 2 ? "CONFIRMED" : "guarded",
    `saving a NEW event twice (no id, no baseRev) created ${n} events named "Dbl Submit" — a double-click or a retry duplicates it; there is no idempotency key on create.`);
}

/* ---- very long input past a cap: postShoutout text cap is 200 server vs 400 client ---- */
{
  const m = jar(); await signIn(m, "member@wisc.edu", "matrix-pw-1");
  const long = "x".repeat(500);
  const r = await m.call("postShoutout", { who: "team", text: long });
  const list = await m.call("shoutouts", {});
  const stored = (list.shoutouts || []).find((s) => s.text.startsWith("x"));
  line("CAP", stored ? "INFO" : "check",
    `postShoutout stored ${stored ? stored.text.length : "?"} chars from a 500-char post (server cap plain(text,200); the client textarea maxlength is 400 — the two caps differ, so the client lets you type 400 and the server silently trims to 200).`);
}

/* ---- empty database shape: a fresh action set returns sane empties (already fresh here) ---- */
{
  const r = await su.call("adminTrainingMatrix", {});
  line("EMPTY", r.ok ? "INFO" : "check", `adminTrainingMatrix on a fresh roster: ${(r.rows || []).length} people, ${(r.items || []).length} requirements (no crash on a near-empty db).`);
}
console.log("\n# done.");
