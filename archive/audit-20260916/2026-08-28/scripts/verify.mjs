/* verify.mjs — skeptical re-drive of the 10 findings + matrix negative, against the LOCAL rig.
 * Read-only intent; every account/value is fictional; POSTs to 127.0.0.1:8888 only. */
const SITE = process.env.SITE || "http://127.0.0.1:8888";

function jar() {
  let c = "";
  return {
    get: () => c,
    set: (v) => { c = v; },
    async call(action, payload = {}) {
      const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(c ? { cookie: c } : {}) }, body: JSON.stringify({ action, ...payload }) });
      const sc = r.headers.get("set-cookie") || ""; const m = /bsi_sess=([^;]*)/.exec(sc); if (m) c = `bsi_sess=${m[1]}`;
      let b; try { b = await r.json(); } catch { b = { ok: false, error: "<non-json>" }; }
      return { status: r.status, ...b };
    },
    async raw(bodyString) {
      const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(c ? { cookie: c } : {}) }, body: bodyString });
      const sc = r.headers.get("set-cookie") || ""; const m = /bsi_sess=([^;]*)/.exec(sc); if (m) c = `bsi_sess=${m[1]}`;
      let b; try { b = await r.json(); } catch { b = { ok: false, error: "<non-json>" }; }
      return { status: r.status, ...b };
    },
  };
}
async function signIn(s, u, p, remember) {
  const r = await s.call("login", { username: u, password: p, geo: { country: "US" }, remember });
  if (r.ok) { const st = await s.call("noticeState", {}); if (st.outstanding) await s.call("acceptNotice", {}); }
  return r;
}
const L = (id, v, d) => console.log(`${String(v).padEnd(11)} ${id}  ${d}`);

/* ---- super ---- */
const su = jar();
const suIn = await signIn(su, "director@wisc.edu", "local-demo-1");
if (!suIn.ok) { console.log("FATAL super sign-in: " + JSON.stringify(suIn)); process.exit(1); }
console.log(`# verify — ${SITE}\n`);

/* ---- seed roster (same shape as matrix.mjs) ---- */
const roster = [
  ["Email", "Name", "Permission", "Active", "Starting password", "Directorate", "Role level", "SPILL role"],
  ["member@wisc.edu", "Aud Member", "member", "TRUE", "matrix-pw-1", "", "Volunteer", ""],
  ["director@x.wisc.edu", "Aud Director", "director", "TRUE", "matrix-pw-2", "", "Director", ""],
  ["areadir@wisc.edu", "Aud AreaDir", "director", "TRUE", "matrix-pw-3", "Wellness & Support", "Director", ""],
  ["deact@wisc.edu", "Aud Deact", "member", "TRUE", "matrix-pw-5", "", "Volunteer", ""],
  ["peerb@wisc.edu", "Aud PeerB", "member", "TRUE", "matrix-pw-7", "", "Volunteer", ""],
].map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");
const only = ["member@wisc.edu","director@x.wisc.edu","areadir@wisc.edu","deact@wisc.edu","peerb@wisc.edu"];
await su.call("adminImportPeople", { csv: roster });
const apply = await su.call("adminImportPeople", { csv: roster, apply: true, only });
console.log(`# roster apply imported=${apply.imported} created=${apply.created} updated=${apply.updated}\n`);

/* ==== SPILL-1 ==== */
{
  const r = await su.call("spillDesk", {});
  const broke = !r.ok && /something went wrong/i.test(r.error || "");
  L("SPILL-1", broke ? "REPRO" : "no-repro", `super spillDesk status=${r.status} -> ${JSON.stringify({ ok: r.ok, error: r.error })}`);
}

/* ==== SEC-007 ==== areadir (area tier) stores a javascript: card url verbatim */
{
  const ad = jar(); const adIn = await signIn(ad, "areadir@wisc.edu", "matrix-pw-3");
  if (!adIn.ok) { L("SEC-007", "SKIP", "areadir sign-in failed: " + JSON.stringify(adIn).slice(0,120)); }
  else {
    const save = await ad.call("adminSaveArea", { area: "wellness", cards: [{ id: "x", title: "Click me", url: "javascript:alert(document.cookie)" }] });
    const read = await ad.call("areaContent", {});
    const stored = (((read.areas || {}).wellness || {}).cards || []).find((c) => c.id === "x");
    const kept = save.ok && stored && stored.url === "javascript:alert(document.cookie)";
    L("SEC-007", kept ? "REPRO" : "no-repro", `areadir(area tier) save.ok=${save.ok}; stored url=${JSON.stringify(stored && stored.url)}`);
  }
}

/* ==== AUTH-003 ==== plain director saves site-wide overrides (server tier admin) */
{
  const d = jar(); const dIn = await signIn(d, "director@x.wisc.edu", "matrix-pw-2");
  if (!dIn.ok) { L("AUTH-003", "SKIP", "director sign-in failed"); }
  else {
    const r = await d.call("adminSaveOverrides", { overrides: { version: 2, text: { "home:heroTitle": { value: "Owned by a director", base: null } } } });
    L("AUTH-003", r.ok ? "REPRO" : "guarded", `director adminSaveOverrides ok=${r.ok} applied.text=${JSON.stringify(r.applied && r.applied.text)} err=${r.error||""}`);
  }
}

/* ==== AUTH-002 ==== resume with a remember token, no geo argument */
{
  const s = jar(); const inr = await signIn(s, "member@wisc.edu", "matrix-pw-1", true);
  const tok = inr.remember || "";
  if (!tok) { L("AUTH-002", "SKIP", "no remember token; login=" + JSON.stringify({ok:inr.ok, keys:Object.keys(inr)})); }
  else {
    const s2 = jar(); const res = await s2.call("resume", { remember: tok });
    L("AUTH-002", res.ok ? "REPRO" : "no-repro", `resume ok=${res.ok} (NO geo sent); tier=${res.tier || (res.me&&res.me.tier)}`);
  }
}

/* ==== DATA-001 ==== style object stored as "[object Object]" */
{
  const save = await su.call("adminSaveOverrides", { overrides: { version: 3, styles: { "home:hero": { color: "#B60000", fontWeight: "700" } } } });
  const read = await su.call("overrides", {});
  const stored = ((read.overrides || {}).styles || {})["home:hero"];
  const bad = typeof stored === "string" && /\[object Object\]/.test(stored);
  L("DATA-001", bad ? "REPRO" : (save.ok ? "no-repro" : "guarded"), `styles["home:hero"] stored as ${JSON.stringify(stored)}`);
}

/* ==== DATA-005 ==== funFact "=1+2" returned unescaped by adminRosterExport */
{
  const set = await su.call("adminSavePerson", { username: "member@wisc.edu", fields: { funFact: "=1+2" } });
  const exp = await su.call("adminRosterExport", {});
  const row = (exp.rows || []).find((r) => r.username === "member@wisc.edu");
  const val = row ? row.funFact : undefined;
  const unescaped = val === "=1+2";
  L("DATA-005", unescaped ? "REPRO" : "no-repro", `save.ok=${set.ok}; exported funFact=${JSON.stringify(val)} (starts with '='; csvCell would not prefix-escape it)`);
}

/* ==== DATA-006 ==== two no-id / no-baseRev creates -> two events */
{
  const uniq = "DupProbe-" + Date.now();
  const ev = { name: uniq, date: "2026-09-01", start: "10:00", end: "11:00", location: "Union South", type: "meeting" };
  const a = await su.call("adminSaveEvent", { event: { ...ev } });
  const b = await su.call("adminSaveEvent", { event: { ...ev } });
  const list = (b.events || a.events || []);
  const n = list.filter((e) => e.name === uniq).length;
  L("DATA-006", n >= 2 ? "REPRO" : "no-repro", `two no-id saves ok=${a.ok}/${b.ok}; events named "${uniq}" = ${n} (payload keys: ${Object.keys(b).join(",")})`);
}

/* ==== SEC-001 ==== prototype pollution via RAW "__proto__" body — expect NO effect (downgrade) */
{
  const before = await su.call("trainingPlan", { username: "member@wisc.edu" });
  const nBefore = (before.assigned || []).length;
  // send a REAL __proto__ key (object-literal + JSON.stringify would drop it), via raw string:
  const rawBody = '{"action":"adminSaveTrainingPlan","plan":{"__proto__":{"off":true,"add":["member@wisc.edu"]}}}';
  const poll = await su.raw(rawBody);
  const after = await su.call("trainingPlan", { username: "member@wisc.edu" });
  const nAfter = (after.assigned || []).length;
  // sharper: did Object.prototype gain "off"? probe a fresh assign
  const probe = await su.call("adminAssignTraining", { requirementId: "compliance", username: "member@wisc.edu", mode: "add" });
  const changed = nAfter !== nBefore;
  L("SEC-001", changed ? "REPRODUCES(!)" : "confirmed-downgrade", `raw __proto__ poll.ok=${poll.ok}; member assigned ${nBefore}->${nAfter}; follow-up assign ok=${probe.ok}`);
}

/* ==== matrix negatives ==== */
{
  // director on a SUPER action (adminSetTier) -> refuse
  const d = jar(); await signIn(d, "director@x.wisc.edu", "matrix-pw-2");
  const dTier = await d.call("adminSetTier", { username: "peerb@wisc.edu", tier: "director" });
  L("MATRIX/dir->super", dTier.ok ? "ALLOWED(!)" : "refused", `director adminSetTier ok=${dTier.ok} err=${(dTier.error||"").slice(0,50)}`);

  // member on an ADMIN action (adminResetPassword) -> refuse
  const m = jar(); await signIn(m, "member@wisc.edu", "matrix-pw-1");
  const mReset = await m.call("adminResetPassword", { username: "peerb@wisc.edu" });
  L("MATRIX/mem->admin", mReset.ok ? "ALLOWED(!)" : "refused", `member adminResetPassword ok=${mReset.ok} err=${(mReset.error||"").slice(0,50)}`);

  // signed-out on a super action -> refuse
  const so = jar();
  const soCall = await so.call("adminSetTier", { username: "peerb@wisc.edu", tier: "member" });
  L("MATRIX/out->super", soCall.ok ? "ALLOWED(!)" : "refused", `signedout adminSetTier ok=${soCall.ok} auth=${soCall.auth} err=${(soCall.error||"").slice(0,40)}`);

  // deactivated-with-cookie -> refuse. Sign in, keep cookie, super deactivates, then reuse cookie.
  const de = jar(); const deIn = await signIn(de, "deact@wisc.edu", "matrix-pw-5");
  const cookieBefore = de.get();
  await su.call("adminSetActive", { username: "deact@wisc.edu", active: false });
  const deAfter = await de.call("me", {});   // a tier 'user' action with the still-held cookie
  L("MATRIX/deact-cookie", deAfter.ok ? "ALLOWED(!)" : "refused", `signedIn=${deIn.ok}; after deactivation me ok=${deAfter.ok} auth=${deAfter.auth} err=${(deAfter.error||"").slice(0,40)}; cookieHeld=${!!cookieBefore}`);
}

/* ==== AUTH-001 ==== (LAST — mutates peerb/areadir credentials) director resets member + director */
{
  const d = jar(); const dIn = await signIn(d, "director@x.wisc.edu", "matrix-pw-2");
  if (!dIn.ok) { L("AUTH-001", "SKIP", "director sign-in failed"); }
  else {
    const reset = await d.call("adminResetPassword", { username: "peerb@wisc.edu" });
    const code = reset.starter || "";
    const victim = jar(); const vIn = await signIn(victim, "peerb@wisc.edu", code);
    L("AUTH-001", (reset.ok && code && vIn.ok) ? "REPRO" : "no-repro", `director reset MEMBER: ok=${reset.ok} codeReturned=${code?"yes":"no"} victimSignedInWithCode=${vIn.ok} victimTier=${vIn.tier||(vIn.me&&vIn.me.tier)}`);
    const reset2 = await d.call("adminResetPassword", { username: "areadir@wisc.edu" });
    L("AUTH-001b", (reset2.ok && reset2.starter) ? "REPRO" : "refused", `director reset ANOTHER DIRECTOR (areadir): ok=${reset2.ok} code=${reset2.starter?"returned":"none"} err=${(reset2.error||"").slice(0,40)}`);
    const reset3 = await d.call("adminResetPassword", { username: "director@wisc.edu" });
    L("AUTH-001c", reset3.ok ? "ALLOWED-on-super(!)" : "refused-on-super", `director reset the SUPER: ok=${reset3.ok} err=${(reset3.error||"").slice(0,50)}`);
  }
}

console.log("\n# done.");
