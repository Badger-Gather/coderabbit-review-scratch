/* Named grants — the narrow unlock, proved against a real server.
 *
 * Q24. Nicholas unlocked "no roles beyond member/director/super" on 31 July 2026, narrowly:
 * *"Per-person permissions should just be an added feature for niche cases."* This suite is
 * what keeps "narrow" true after the session that wrote it has ended.
 *
 * THE ASSERTIONS THAT MATTER ARE THE REFUSALS:
 *   · a grant WIDENS and never narrows — a director keeps everything they had
 *   · NOTHING reaches super, by any route, including a grant that names a super action
 *   · a granted member gets exactly the actions their grant names and not one more
 *   · clearing a grant takes the access away again, immediately
 *
 * Run through ops/check.mjs, which points it at a throwaway local database. Running it directly
 * points it at PRODUCTION — see the note in check.mjs.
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

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. This suite bootstraps with `replace: true` before it signs in, which
   deletes and recreates the account it names. It ran plainly against production twice. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, which deletes and "
  + "recreates it, then assign and revoke grants on the roster it finds");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { GRANTS, assertGrants, actionsFor, grantsOf } = await import("../netlify/lib/grants.mjs");
const { ROUTES } = await import("../netlify/functions/api.mjs");
const { APP_JS } = await import("./where.mjs");
const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nNamed grants — the narrow unlock — ${SITE}\n${"=".repeat(64)}`);
console.log(`  ${GRANTS.length} grants unlocking ${[...actionsFor(GRANTS.map((g) => g.id))].length} actions\n`);

/* ---- 1. the shape, with no server involved ---- */

check("every grant has an id, a label and a note somebody can read",
  GRANTS.every((g) => g.id && g.label && g.note),
  GRANTS.filter((g) => !(g.id && g.label && g.note)).map((g) => g.id).join(", "));

/* THE LOAD-TIME REFUSAL. Not "does the list look right" but "does the backend refuse to exist
   if it is wrong" — the same class as assertTiers, and the reason it is a throw rather than a
   report: a check that prints can be skipped, unread or dead. */
const superAction = Object.keys(ROUTES).find((a) => ROUTES[a].tier === "super");
check("there is a super-only action to test the refusal against", !!superAction, superAction || "none found");
let threw = "";
try {
  assertGrants({ ...ROUTES, __probe: ROUTES[superAction] });
  const poisoned = [...GRANTS, { id: "poison", label: "x", note: "y", actions: [superAction] }];
  const saved = GRANTS.slice();
  GRANTS.length = 0; GRANTS.push(...poisoned);
  try { assertGrants(ROUTES); } catch (e) { threw = String(e.message || e); }
  GRANTS.length = 0; GRANTS.push(...saved);
} catch (e) { threw = "the clean list already threw: " + e.message; }
check("a grant naming a super-only action REFUSES TO LOAD, by name",
  /nothing reaches super/.test(threw) && threw.includes(superAction),
  threw.slice(0, 220) || "it loaded quietly, which is the failure this exists to prevent");

check("no grant reaches a super action as things stand",
  GRANTS.every((g) => g.actions.every((a) => ROUTES[a] && ROUTES[a].tier !== "super")),
  GRANTS.flatMap((g) => g.actions.filter((a) => (ROUTES[a] || {}).tier === "super")).join(", "));
check("every action a grant names is a real action",
  GRANTS.every((g) => g.actions.every((a) => !!ROUTES[a])),
  GRANTS.flatMap((g) => g.actions.filter((a) => !ROUTES[a])).join(", "));

/* ---- 2. the client's copy is the server's ---- */

const m = /var GRANT_CATALOGUE = (\[[\s\S]*?\n  \]);/.exec(app);
check("the site carries a copy of the catalogue it can answer from in demo mode", !!m);
if (m) {
  let clientCat = null;
  try { clientCat = JSON.parse(m[1].replace(/(\w+):/g, '"$1":').replace(/,(\s*[\]}])/g, "$1")); } catch { /* below */ }
  const want = GRANTS.map((g) => ({ id: g.id, label: g.label, note: g.note }));
  check("that copy is identical to the backend's, label for label and note for note",
    JSON.stringify(clientCat) === JSON.stringify(want),
    clientCat ? JSON.stringify(clientCat).slice(0, 200) : "the copy could not be read as data");
}
const ma = /var GRANT_ACTIONS = \{([\s\S]*?)\n  \};/.exec(app);
check("the site carries the same action lists", !!ma);
if (ma) {
  const clientActions = {};
  for (const line of ma[1].split("\n")) {
    const mm = /^\s*(\w+):\s*\[(.*)\]/.exec(line);
    if (mm) clientActions[mm[1]] = mm[2].split(",").map((x) => x.trim().replace(/^"|"$/g, "")).filter(Boolean);
  }
  const wantActions = Object.fromEntries(GRANTS.map((g) => [g.id, g.actions]));
  check("action for action, the two halves unlock the same things",
    JSON.stringify(clientActions) === JSON.stringify(wantActions),
    JSON.stringify(clientActions).slice(0, 240));
}

/* ---- 3. against the server ---- */

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const c = /bsi_sess=([^;]*)/.exec(sc);
  if (c) jar = `bsi_sess=${c[1]}`;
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
const forget = () => { jar = ""; };

const SUPER = "director@wisc.edu";
const MEMBER = "granted@wisc.edu";
const MEMBER_PW = "local-member-1";

await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: fx.DEMO_PASSWORD,
                         name: "Demo Super", tier: "super", replace: true });
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: MEMBER, password: MEMBER_PW,
                         name: "Granted Member", tier: "member", replace: true });

const signedIn = await api("login", { username: SUPER, password: fx.DEMO_PASSWORD });
if (!signedIn.ok) { console.log("could not sign in:", JSON.stringify(signedIn)); process.exit(1); }
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first, exactly as a real first sign-in
   would; changePassword is on the gate's allowlist, so this is the one call that
   can run. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });

/* A member, before any grant. */
forget();
const memberIn = await api("login", { username: MEMBER, password: MEMBER_PW });
/* CF-5: the member completes the remedy too, so the refusal below measures the
   missing grant and not the gate; her later sign-ins use the chosen password. */
await api("changePassword", { current: MEMBER_PW, next: MEMBER_PW + "-chosen-1" });
check("the member can sign in", memberIn.ok === true, JSON.stringify(memberIn).slice(0, 160));
const before = await api("adminSaveLinks", { registry: { entries: [] } });
check("with no grant, a member is refused a director action",
  before.ok === false && /directors/i.test(before.error || ""), JSON.stringify(before).slice(0, 160));

/* A member cannot grant themselves anything — the whole design rests on this. */
const selfGrant = await api("adminSetGrants", { username: MEMBER, grants: ["links"] });
check("a member CANNOT grant themselves anything",
  selfGrant.ok === false, JSON.stringify(selfGrant).slice(0, 160));

/* A DIRECTOR cannot hand out permissions either — the assertion the first calibration run
   proved was missing. Dropping adminSetGrants from super to admin left every check green,
   because the only "who cannot grant" case tested was a MEMBER, and a member is refused by the
   admin tier anyway. Handing out permission is what the super tier is FOR; a director who could
   grant could grant themselves.

   The member is promoted and demoted rather than a third account being bootstrapped: `bootstrap`
   is for standing up the first super admin, and a second call for a director signed in as
   nobody — which cost a red baseline and, briefly, a calibration that could not tell its own
   breaks apart. Use the account that is already proven to sign in. */
forget();
await api("login", { username: SUPER, password: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminSetTier", { username: MEMBER, tier: "director" });
forget();
const dirIn = await api("login", { username: MEMBER, password: MEMBER_PW + "-chosen-1" });
check("they can sign in as a director", dirIn.ok === true, JSON.stringify(dirIn).slice(0, 160));
const dirGrant = await api("adminSetGrants", { username: MEMBER, grants: ["links"] });
check("a director cannot hand out permissions either",
  dirGrant.ok === false && /super/i.test(dirGrant.error || ""), JSON.stringify(dirGrant).slice(0, 200));
forget();
await api("login", { username: SUPER, password: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminSetTier", { username: MEMBER, tier: "member" });

/* The super admin grants one specific thing. */
forget();
await api("login", { username: SUPER, password: fx.DEMO_PASSWORD + "-chosen-1" });
const granted = await api("adminSetGrants", { username: MEMBER, grants: ["links"] });
check("a super admin can grant one specific thing", granted.ok === true && (granted.grants || []).join() === "links",
  JSON.stringify(granted).slice(0, 200));
const madeUp = await api("adminSetGrants", { username: MEMBER, grants: ["links", "not-a-grant"] });
check("a permission the site does not have is dropped, not stored",
  madeUp.ok === true && (madeUp.grants || []).join() === "links", JSON.stringify(madeUp).slice(0, 200));

/* GRANTS-LIST, 10 October 2026 — PEOPLE SAYS WHO HOLDS ONE, AND WHICH. People's Role filter lists everyone holding
   an Additional Permission from the roster reply, so the reply must carry each person's list and the catalogue's
   labels. Two fictional people hold different ones here: the member above, and the super admin, on whom a grant
   changes nothing but is still stored, so the list must still show it. A third, added by upload, holds none and must
   not be named. The rig is this suite's own, so nobody else is on it. The super admin's is taken off again. */
const UNGRANTED = "not-granted@wisc.edu";
const third = await api("adminImportPeople",
  { csv: `Email,Name,Permission\n${UNGRANTED},Not Granted,member\n`, apply: true });
const superHeld = await api("adminSetGrants", { username: SUPER, grants: ["events", "contacts"] });
const listed = await api("adminRoster", {});
const holders = Object.fromEntries((listed.roster || []).filter((r) => (r.grants || []).length)
  .map((r) => [r.username, r.grants.join(",")]).sort());
const expected = Object.fromEntries([[SUPER, "events,contacts"], [MEMBER, "links"]].sort());
check("the roster names the two people holding a permission, each with theirs, and nobody else",
  third.ok === true && superHeld.ok === true && listed.ok === true
    && JSON.stringify(holders) === JSON.stringify(expected),
  JSON.stringify(holders).slice(0, 200));
const ungranted = (listed.roster || []).find((r) => r.username === UNGRANTED);
check("every row carries the list, empty for the person given none",
  (listed.roster || []).every((r) => Array.isArray(r.grants)) && !!ungranted && ungranted.grants.length === 0,
  `${(listed.roster || []).length} rows; ${JSON.stringify(ungranted || null).slice(0, 120)}`);
check("the reply names each permission in the catalogue's own words",
  JSON.stringify(listed.grantCatalogue) === JSON.stringify(GRANTS.map((g) => ({ id: g.id, label: g.label }))),
  JSON.stringify(listed.grantCatalogue).slice(0, 200));
const superCleared = await api("adminSetGrants", { username: SUPER, grants: [] });
check("and the super admin's is taken off again",
  superCleared.ok === true && (superCleared.grants || []).length === 0, JSON.stringify(superCleared).slice(0, 160));

/* What the grant actually bought. */
forget();
await api("login", { username: MEMBER, password: MEMBER_PW + "-chosen-1" });
const now = await api("adminSaveLinks", { registry: probeRegistry({ id: "x", label: "X", url: "https://example.org" }) });
check("the granted action now works for them", now.ok === true, JSON.stringify(now).slice(0, 200));

/* AND NOT ONE MORE. Every admin action the grant does NOT name must still refuse.

   The list of "others" is read from the grant's DECLARATION, not from `actionsFor()`. That
   distinction is the whole assertion: `actionsFor` is the code under test, and a break that
   widened it also widened this suite's idea of what counted as "unlocked", so `others` emptied
   out and the loop tested nothing while reporting a clean pass. Found by calibration, 31 July
   2026 — a check whose expectation is computed by the thing it is checking cannot fail. Take
   the expectation from the data; take the behaviour from the code. */
const declared = new Set((GRANTS.find((g) => g.id === "links") || {}).actions || []);
const others = Object.keys(ROUTES).filter((a) => ROUTES[a].tier === "admin" && !declared.has(a));
const leaked = [];
for (const a of others.slice(0, 12)) {
  const r = await api(a, {});
  if (r.ok !== false || !/directors/i.test(r.error || "")) leaked.push(`${a} → ${JSON.stringify(r).slice(0, 60)}`);
}
check(`the grant buys ONLY what it names — ${Math.min(others.length, 12)} other director actions still refuse`,
  leaked.length === 0, leaked.join(" | "));

/* NOTHING REACHES SUPER. */
const superLeak = [];
for (const a of Object.keys(ROUTES).filter((x) => ROUTES[x].tier === "super").slice(0, 8)) {
  const r = await api(a, {});
  if (r.ok !== false) superLeak.push(a);
}
check("no super-only action is reachable with a grant", superLeak.length === 0, superLeak.join(", "));

/* Taking it away takes it away. */
forget();
await api("login", { username: SUPER, password: fx.DEMO_PASSWORD + "-chosen-1" });
const cleared = await api("adminSetGrants", { username: MEMBER, grants: [] });
check("a super admin can take it back", cleared.ok === true && (cleared.grants || []).length === 0,
  JSON.stringify(cleared).slice(0, 160));
forget();
await api("login", { username: MEMBER, password: MEMBER_PW + "-chosen-1" });
const after = await api("adminSaveLinks", { registry: { entries: [] } });
check("and the access is gone again straight away",
  after.ok === false && /directors/i.test(after.error || ""), JSON.stringify(after).slice(0, 160));

/* A GRANT ONLY EVER WIDENS: a director with no grants keeps everything they had. */
forget();
await api("login", { username: SUPER, password: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminSetTier", { username: MEMBER, tier: "director" });
forget();
await api("login", { username: MEMBER, password: MEMBER_PW + "-chosen-1" });
const asDirector = await api("adminRoster", {});
check("a director with NO grants still has everything their role gives them",
  asDirector.ok === true, JSON.stringify(asDirector).slice(0, 160));

console.log(`\n${pass} passed, ${fail} failed`);
