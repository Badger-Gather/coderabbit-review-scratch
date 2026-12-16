/* matrix.mjs — the permission matrix (audit P3, his §4).
 * =============================================================================
 * DRIVES: the REAL Netlify function against a throwaway local database
 *   (ops/dev.mjs --seed on 127.0.0.1:8888). Not the Mock — the half that ships.
 * READS:  netlify/functions/api.mjs's ROUTES table (for the action list and tiers).
 *         Importing it runs assertTiers()/assertGrants() at load with no database;
 *         we use it only for names and declared tiers.
 * WRITES: nothing outside docs/audit/2026-08-28/. Every account it makes is
 *         fictional and lives only in the in-memory rig database.
 *
 * WHAT IT PROVES, per (action × principal): does the server ALLOW or REFUSE it,
 * and with what error — built by CALLING each action with a minimal body, never
 * by reading the UI. Hiding a control is presentation; this is the gate.
 *
 * Principals (his §4): signed-out · member · member+grant(each of six) · director ·
 *   director+area · super · deactivated-with-cookie · a peer reaching another
 *   person's record (allow-own-only with a foreign id).
 *
 * Run:  node docs/audit/2026-08-28/scripts/matrix.mjs > docs/audit/2026-08-28/logs/matrix-<hhmm>.txt
 *       (ops/dev.mjs --seed must be running on 127.0.0.1:8888 first)
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = resolve(HERE, "..", "..", "..", "..");      // docs/audit/2026-08-28/scripts -> package root
const SITE = process.env.SITE || "http://127.0.0.1:8888";

/* The action list and declared tiers, straight from the source of truth. */
const { ROUTES } = await import("file://" + join(PKG, "netlify/functions/api.mjs"));
const { GRANTS } = await import("file://" + join(PKG, "netlify/lib/grants.mjs"));
const ACTIONS = Object.keys(ROUTES).sort();
console.log(`# permission matrix — ${SITE} — ${ACTIONS.length} actions`);
console.log(`# tiers: ` + Object.entries(ACTIONS.reduce((a, x) => { const t = ROUTES[x].tier; a[t] = (a[t] || 0) + 1; return a; }, {})).map(([t, n]) => `${t} ${n}`).join(" · "));

/* ---- one signed-in session per principal, its own cookie jar ---- */
function jarFetch() {
  let jar = "";
  return {
    cookie: () => jar,
    async call(action, payload = {}) {
      const res = await fetch(`${SITE}/api`, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
        body: JSON.stringify({ action, ...payload }),
      });
      const sc = res.headers.get("set-cookie") || "";
      const m = /bsi_sess=([^;]*)/.exec(sc);
      if (m) jar = `bsi_sess=${m[1]}`;
      let body; try { body = await res.json(); } catch { body = { ok: false, error: "<non-json>" }; }
      return { status: res.status, ...body };
    },
  };
}

async function signIn(sess, username, password) {
  const r = await sess.call("login", { username, password, geo: { country: "US" } });
  if (r.ok) {
    const st = await sess.call("noticeState", {});
    if (st.outstanding) await sess.call("acceptNotice", {});
  }
  return r;
}

/* ---------- 1. set the roster up as super ---------- */
const superSess = jarFetch();
const su = await signIn(superSess, "director@wisc.edu", "local-demo-1");
if (!su.ok) { console.log("FATAL: could not sign in as the seeded super — is ops/dev.mjs --seed running? " + JSON.stringify(su)); process.exit(1); }

/* A roster CSV. tier and directorate are honoured because the uploader is super.
   Starting passwords let each account sign in; every account is forced to change,
   but agreement comes first so they can accept the notice on the starter. */
const roster = [
  ["Email", "Name", "Permission", "Active", "Starting password", "Directorate", "Role level", "SPILL role"],
  ["member@wisc.edu", "Aud Member", "member", "TRUE", "matrix-pw-1", "", "Volunteer", ""],
  ["director@x.wisc.edu", "Aud Director", "director", "TRUE", "matrix-pw-2", "", "Director", ""],
  ["areadir@wisc.edu", "Aud AreaDir", "director", "TRUE", "matrix-pw-3", "Wellness & Support", "Director", ""],
  ["grantee@wisc.edu", "Aud Grantee", "member", "TRUE", "matrix-pw-4", "", "Volunteer", ""],
  ["deact@wisc.edu", "Aud Deact", "member", "TRUE", "matrix-pw-5", "", "Volunteer", ""],
  ["src@wisc.edu", "Aud SRC", "member", "TRUE", "matrix-pw-6", "", "Volunteer", "Response Coordinator"],
  ["peerb@wisc.edu", "Aud PeerB", "member", "TRUE", "matrix-pw-7", "", "Volunteer", ""],
].map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");

const dry = await superSess.call("adminImportPeople", { csv: roster });
console.log(`# roster dry run: created ${dry.created} updated ${dry.updated} rejected ${dry.rejected}; problems: ${(dry.problems || []).join(" | ") || "none"}`);
const apply = await superSess.call("adminImportPeople", { csv: roster, apply: true, only: ["member@wisc.edu","director@x.wisc.edu","areadir@wisc.edu","grantee@wisc.edu","deact@wisc.edu","src@wisc.edu","peerb@wisc.edu"] });
console.log(`# roster apply: imported ${apply.imported}`);

/* Grants on the grantee — all six, so the matrix can show what each buys. */
const g = await superSess.call("adminSetGrants", { username: "grantee@wisc.edu", grants: GRANTS.map((x) => x.id) });
console.log(`# grantee grants: ${(g.grants || []).join(",")}`);

/* ---------- 2. sign each principal in (before deactivating) ---------- */
const P = {};
const mk = async (label, user, pw) => { const s = jarFetch(); const r = await signIn(s, user, pw); P[label] = { s, ok: r.ok, user }; if (!r.ok) console.log(`# WARN ${label} could not sign in: ${JSON.stringify(r).slice(0,120)}`); };
await mk("member", "member@wisc.edu", "matrix-pw-1");
await mk("director", "director@x.wisc.edu", "matrix-pw-2");
await mk("areadir", "areadir@wisc.edu", "matrix-pw-3");
await mk("grantee", "grantee@wisc.edu", "matrix-pw-4");
await mk("deact", "deact@wisc.edu", "matrix-pw-5");    // sign in, THEN deactivate — a still-valid cookie
await mk("src", "src@wisc.edu", "matrix-pw-6");
await mk("peerb", "peerb@wisc.edu", "matrix-pw-7");
P.super = { s: superSess, ok: true, user: "director@wisc.edu" };
P.signedout = { s: jarFetch(), ok: true, user: "" };

/* Deactivate deact AFTER it has a cookie. readSession() checks people.active, so the
   cookie should now fail — that is the "deactivated account with a still-valid cookie"
   principal, and whether it still works is the finding. */
await superSess.call("adminSetActive", { username: "deact@wisc.edu", active: false });

/* ---------- 3. a minimal body per action, so a refusal is a TIER refusal and
   not a validation refusal we can't tell apart. Foreign ids for the peer test. ---------- */
const FOREIGN = "peerb@wisc.edu";
const BODY = {
  adminPerson: { username: FOREIGN }, adminSavePerson: { username: FOREIGN, fields: {} },
  adminResetPassword: { username: FOREIGN }, adminSetActive: { username: FOREIGN, active: true },
  adminSetTier: { username: FOREIGN, tier: "member" }, adminSetGrants: { username: FOREIGN, grants: [] },
  adminSetPersonArea: { username: FOREIGN, area: "wellness" }, trainingPlan: { username: FOREIGN },
  adminAssignTraining: { username: FOREIGN, requirementId: "compliance", mode: "add" },
  adminMarkTraining: { username: FOREIGN, requirementId: "compliance", done: true },
  adminAddAlias: { username: FOREIGN, alias: "z@wisc.edu" }, adminRemoveAlias: { alias: "z@wisc.edu" },
  adminMergePeople: { keep: FOREIGN, absorb: "nobody@wisc.edu" },
  adminSaveArea: { area: "wellness", cards: [] }, spillDesk: {}, adminSaveSpillDesk: { links: [] },
  setPhoto: { dataUrl: "" }, savePref: { key: "x", value: "y" },
  moduleContent: { id: "compliance" }, noticeDoc: { docId: "legal" },
  adminNoticeStatus: { docId: "legal" }, adminNoticeVersions: { docId: "legal" },
  completeRequirement: { requirementId: "compliance", done: true },
  adminSaveEvent: { event: { name: "x", date: "2026-09-01", location: "y" } },
  setEventInterest: { id: "evseed1", interested: false }, postShoutout: { who: "team", text: "hi" },
  adminSetLinkHidden: { hidden: {} }, adminAddEventType: { type: { id: "z", label: "Z" } },
};
const min = (a) => BODY[a] || {};

/* ---------- 4. the sweep ---------- */
const PRINCIPALS = ["signedout", "member", "grantee", "src", "director", "areadir", "super", "deact"];
const classify = (r) => {
  if (r.ok) return "OK";
  if (r.auth) return "auth";               // no/expired session
  if (r.accept) return "accept";           // notice gate
  if (r.rateLimited) return "rate";
  const e = String(r.error || "");
  if (/for directors/i.test(e)) return "REF:dir";
  if (/super admin/i.test(e)) return "REF:super";
  if (/own directorate|not an area|directorate is not set/i.test(e)) return "REF:area";
  if (/Response Coordinator/i.test(e)) return "REF:spill";
  return "ref";                             // some other refusal (usually validation) — allowed to reach the handler
};

/* Actions that CHANGE THE SESSION STATE of the caller are excluded from the sweep — driving
   `forget` mid-sweep ends the session and every later call reads `auth`. They are exercised by
   the backend suites (p1_functional) and by the dedicated security probes instead. */
const SESSION_MUTATING = new Set(["bootstrap", "login", "resume", "forget", "changePassword"]);
const rows = [];
for (const a of ACTIONS) {
  if (SESSION_MUTATING.has(a)) { rows.push({ a, tier: ROUTES[a].tier, cells: Object.fromEntries(PRINCIPALS.map((p) => [p, "skip"])) }); continue; }
  const cells = {};
  for (const pr of PRINCIPALS) {
    if (!P[pr] || !P[pr].ok) { cells[pr] = "-"; continue; }
    try { cells[pr] = classify(await P[pr].s.call(a, min(a))); }
    catch (e) { cells[pr] = "ERR"; }
  }
  rows.push({ a, tier: ROUTES[a].tier, cells });
}

/* ---------- 5. print, tier then name ---------- */
const order = { public: 0, user: 1, area: 2, admin: 3, super: 4 };
rows.sort((x, y) => (order[x.tier] - order[y.tier]) || x.a.localeCompare(y.a));
const w = Math.max(...ACTIONS.map((a) => a.length));
console.log("\n" + "action".padEnd(w) + " tier    " + PRINCIPALS.map((p) => p.slice(0, 8).padEnd(8)).join(" "));
for (const r of rows) {
  console.log(r.a.padEnd(w) + " " + r.tier.padEnd(7) + " " + PRINCIPALS.map((p) => String(r.cells[p]).padEnd(8)).join(" "));
}

/* ---------- 6. the findings this matrix is looking for ---------- */
console.log("\n# ---- flags ----");
const flag = (cond, msg) => { if (cond) console.log("FLAG: " + msg); };
for (const r of rows) {
  // a member (no grant) reaching an admin/super/area action
  if (r.cells.member === "OK" && r.tier !== "public" && r.tier !== "user")
    flag(true, `${r.a} (${r.tier}) ALLOWED for a plain member`);
  // a director reaching a super action
  if (r.cells.director === "OK" && r.tier === "super")
    flag(true, `${r.a} (super) ALLOWED for a director`);
  // the deactivated-with-cookie account still acting
  if (r.cells.deact === "OK" && r.tier !== "public")
    flag(true, `${r.a} (${r.tier}) ALLOWED for a DEACTIVATED account holding a still-valid cookie`);
  // signed-out reaching anything but public
  if (r.cells.signedout === "OK" && r.tier !== "public")
    flag(true, `${r.a} (${r.tier}) ALLOWED signed OUT`);
}
console.log("# grantee OK on: " + rows.filter((r) => r.cells.grantee === "OK" && r.tier !== "public" && r.tier !== "user").map((r) => r.a).join(", "));
console.log("# src OK on (beyond user): " + rows.filter((r) => r.cells.src === "OK" && r.tier !== "public" && r.tier !== "user").map((r) => r.a).join(", "));
console.log("# done.");
