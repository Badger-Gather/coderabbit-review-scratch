/* sec-probes.mjs — drive the specific security/data findings against the REAL function
 * on the local rig (audit P3/P4). Read-only against a throwaway in-memory database; every
 * account and value is fictional. Never touches the live site.
 *
 * Run:  node docs/audit/2026-08-28/scripts/sec-probes.mjs > docs/audit/2026-08-28/logs/sec-probes-<hhmm>.txt
 *       (ops/dev.mjs --seed on 127.0.0.1:8888 first)
 *
 * Assumes matrix.mjs has already seeded the roster (member@, areadir@, src@, …). If not,
 * a couple of probes will say "no principal" and skip — re-run matrix.mjs first.
 */
const SITE = process.env.SITE || "http://127.0.0.1:8888";
function jar() {
  let c = "";
  return { get: () => c, async call(action, payload = {}) {
    const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(c ? { cookie: c } : {}) }, body: JSON.stringify({ action, ...payload }) });
    const sc = r.headers.get("set-cookie") || ""; const m = /bsi_sess=([^;]*)/.exec(sc); if (m) c = `bsi_sess=${m[1]}`;
    let b; try { b = await r.json(); } catch { b = { ok: false, error: "<non-json>" }; }
    return b;
  } };
}
async function signIn(s, u, p, remember) { const r = await s.call("login", { username: u, password: p, geo: { country: "US" }, remember }); if (r.ok) { const st = await s.call("noticeState", {}); if (st.outstanding) await s.call("acceptNotice", {}); } return r; }
const line = (id, verdict, detail) => console.log(`${verdict.padEnd(11)} ${id}  ${detail}`);

const su = jar(); const suIn = await signIn(su, "director@wisc.edu", "local-demo-1");
if (!suIn.ok) { console.log("FATAL: super not signed in — is ops/dev.mjs --seed running?"); process.exit(1); }
console.log(`# sec-probes — ${SITE}\n`);

/* ---- SPILL-1 · spillDesk calls an undefined personOf(), so it 500s for everyone ---- */
{
  const r = await su.call("spillDesk", {});
  const broke = !r.ok && /something went wrong/i.test(r.error || "");
  line("SPILL-1", broke ? "CONFIRMED" : "not-repro", `super spillDesk -> ${JSON.stringify(r).slice(0, 120)} (expected a 500 generic error: personOf is undefined at content.mjs:300)`);
}

/* ---- SEC-001 · prototype pollution via a body-supplied plan/requirement key ---- */
{
  // baseline: a member's assigned training before pollution
  const before = await su.call("trainingPlan", { username: "member@wisc.edu" });
  const nBefore = (before.assigned || []).length;
  // pollute: adminSaveTrainingPlan with a "__proto__" key carrying off:true / add-a-victim
  const poll = await su.call("adminSaveTrainingPlan", { plan: { __proto__: { off: true, add: ["member@wisc.edu"] } } });
  const after = await su.call("trainingPlan", { username: "member@wisc.edu" });
  const nAfter = (after.assigned || []).length;
  // if Object.prototype was polluted, every plan entry now inherits off:true (or add), so the
  // resolved list changes for a member who was never named.
  const changed = poll.ok && nAfter !== nBefore;
  line("SEC-001", changed ? "CONFIRMED" : (poll.ok ? "not-repro" : "guarded"),
    `adminSaveTrainingPlan {__proto__:{off,add}} -> ok:${poll.ok}; member assigned ${nBefore} -> ${nAfter} (a change with no direct assignment = Object.prototype polluted)`);
  // a second, sharper read: does a brand-new empty object now carry off?
  const probe = await su.call("adminAssignTraining", { requirementId: "compliance", username: "member@wisc.edu", mode: "add" });
  line("SEC-001b", "INFO", `follow-up adminAssignTraining ok:${probe.ok} err:${(probe.error||"").slice(0,60)}`);
}

/* ---- SEC-007 · a directorate-page card may carry a javascript: href (stored verbatim) ---- */
{
  const ad = jar(); const adIn = await signIn(ad, "areadir@wisc.edu", "matrix-pw-3");
  if (!adIn.ok) { line("SEC-007", "skip", "areadir not signed in — run matrix.mjs first"); }
  else {
    const save = await ad.call("adminSaveArea", { area: "wellness", cards: [{ id: "x", title: "Click me", url: "javascript:alert(document.cookie)" }] });
    const read = await ad.call("areaContent", {});
    const stored = (((read.areas || {}).wellness || {}).cards || []).find((c) => c.id === "x");
    const kept = save.ok && stored && stored.url === "javascript:alert(document.cookie)";
    line("SEC-007", kept ? "CONFIRMED" : "not-repro",
      `adminSaveArea card url stored as: ${JSON.stringify(stored && stored.url)} (server does not run normalizeWebUrl; app.js:16860 writes it into href)`);
  }
}

/* ---- AUTH-001 · a director resets any non-super account; the code is returned in clear ---- */
{
  const dir = jar(); const dIn = await signIn(dir, "director@x.wisc.edu", "matrix-pw-2");
  if (!dIn.ok) { line("AUTH-001", "skip", "director not signed in — run matrix.mjs first"); }
  else {
    const reset = await dir.call("adminResetPassword", { username: "peerb@wisc.edu" });
    const code = reset.starter || "";
    // sign in as the victim with the returned code — proves the code is usable, in clear, no expiry check
    const victim = jar(); const vIn = await signIn(victim, "peerb@wisc.edu", code);
    line("AUTH-001", (reset.ok && code && vIn.ok) ? "CONFIRMED" : "not-repro",
      `director reset a MEMBER's password; code returned in clear = ${code ? "yes" : "no"}; victim signed in with it = ${vIn.ok} (no TTL column exists; expiry can only be documented). A director resetting another DIRECTOR is the escalation — matrix shows adminResetPassword OK for a director on any non-super target.`);
    // director resets another director (the escalation path)
    const reset2 = await dir.call("adminResetPassword", { username: "areadir@wisc.edu" });
    line("AUTH-001b", (reset2.ok && reset2.starter) ? "CONFIRMED" : "guarded",
      `director reset ANOTHER DIRECTOR (areadir) -> ok:${reset2.ok} code:${reset2.starter ? "returned" : "none"} (only a super target is refused)`);
  }
}

/* ---- AUTH-002 · resume (remember-me) has no country check ---- */
{
  const s = jar(); const inr = await signIn(s, "member@wisc.edu", "matrix-pw-1", true);
  const tok = inr.remember || "";
  if (!tok) { line("AUTH-002", "skip", "no remember token issued"); }
  else {
    // resume takes no geo argument at all — the server never consults a country here
    const s2 = jar(); const res = await s2.call("resume", { remember: tok });
    line("AUTH-002", res.ok ? "CONFIRMED" : "not-repro",
      `resume with a remember token succeeded with NO geo argument and no country check (login has one at api.mjs:214; resume at :259-281 has none). A remembered device signs in from anywhere.`);
  }
}

/* ---- DATA-001 · adminSaveOverrides stores a style object as "[object Object]" ---- */
{
  // legacy whole-value shape (no {value,base}) so mergeBucket writes it straight through
  const save = await su.call("adminSaveOverrides", { overrides: { version: 2, styles: { "home:hero": { color: "#B60000", fontWeight: "700" } } } });
  const read = await su.call("overrides", {});
  const stored = ((read.overrides || {}).styles || {})["home:hero"];
  const stringified = typeof stored === "string" && /\[object Object\]/.test(stored);
  line("DATA-001", stringified ? "CONFIRMED" : (save.ok ? "not-repro" : "guarded"),
    `styles["home:hero"] stored as ${JSON.stringify(stored)} (content.mjs:2072 String(raw) over an object)`);
}

/* ---- AUTH-003 · a plain director can save site-wide overrides (server tier admin) ---- */
{
  const dir = jar(); const dIn = await signIn(dir, "director@x.wisc.edu", "matrix-pw-2");
  if (!dIn.ok) { line("AUTH-003", "skip", "director not signed in"); }
  else {
    const r = await dir.call("adminSaveOverrides", { overrides: { version: 2, text: { "home:heroTitle": { value: "Owned by a director", base: null } } } });
    line("AUTH-003", r.ok ? "CONFIRMED" : "guarded",
      `director adminSaveOverrides ok:${r.ok} applied:${JSON.stringify(r.applied && r.applied.text)} (UI shows the pencil to supers only; server tier is admin)`);
  }
}
console.log("\n# done.");
