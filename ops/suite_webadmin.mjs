/* The Web Administrator tier — driven against the real function, on a real database.
 *
 * WHY THIS EXISTS. Nicholas's direction of 14 November 2026 added a fourth tier above
 * super admin, held by sinn@badgersupports.org, on one reasoning: a super admin must not
 * be able to remove another super admin. The rules are server-side (tierStatusRefusal in
 * netlify/actions/people.mjs, asked at every door that writes tier or active), and like
 * every rule in suite_safety.mjs they are proved here against the real function, as real
 * principals — the Mock getting them right proves nothing about the server.
 *
 * THE CASES, in the order they run:
 *   (d) the pinned account grants the tier, and the grant lands;
 *   (a) a super admin demoting or suspending ANOTHER super admin is refused, in the
 *       rule's own sentence, and the target is unchanged;
 *   (b) a web administrator performing the same changes succeeds;
 *   (c) a web administrator who is NOT the pinned account granting the tier is refused —
 *       the pin is on the account, not on the tier;
 *   the pinned account's own tier and status do not move, even at its own hand;
 *   the roster upload holds the same lines, row by row, and says so;
 *   (e) ordinary role changes — a super admin moving a member or a director, a director
 *       suspending a member, a super admin demoting themself — are exactly as they were.
 *
 * Run:  SITE=http://127.0.0.1:8888 node ops/suite_webadmin.mjs
 * Through ops/check.mjs it is pointed at a throwaway database of its own.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true` as the web administrator and import rosters");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe Web Administrator tier — ${SITE}\n${"=".repeat(64)}`);

let COOKIE = "";
const forget = () => { COOKIE = ""; };
async function apiRaw(rawBody, extra = {}) {
  const r = await fetch(`${SITE}/api`, { method: "POST",
    headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}), ...extra },
    body: rawBody });
  const set = r.headers.get("set-cookie");
  if (set) COOKIE = set.split(";")[0];
  return r.json();
}
const api = (action, body = {}, extra = {}) => apiRaw(JSON.stringify({ action, ...body }), extra);

/* CF-5, 21 November 2026 — every account here arrives on a starting password, so
   must_change stands and the router gate holds every non-remedy action until the
   person chooses their own. This helper completes the remedy on a first sign-in
   (changePassword is on the gate's allowlist) and remembers the chosen password —
   in this Map only, never in a fixture — so a later sign-in uses the word that now
   works; a sign-in the remembered word fails falls back to the starting one, for
   an account a later section has re-seeded. */
const chosenPw = new Map();
async function signIn(username, password) {
  forget();
  let pw = chosenPw.get(username) || password;
  let out = await api("login", { username, password: pw });
  if ((!out || !out.ok) && pw !== password) { pw = password; out = await api("login", { username, password }); }
  if (out && out.ok && (await api("noticeState")).outstanding) await api("acceptNotice");
  if (out && out.ok && out.user && out.user.mustChange) { await api("changePassword", { current: pw, next: password + "-chosen-1" }); chosenPw.set(username, password + "-chosen-1"); }
  return out;
}

/* The sentences, as the server's defaults spell them (fmt keys srv:people:… and
   srv:auth:webadmin-reset-is-pinned in netlify/actions/people.mjs). A fresh rig serves
   the defaults; an override stored against one of these keys would be a director's
   rewording, and this suite runs on a database of its own. */
const MSG_SUPER_CHANGE = "Only a Web Administrator can change a super admin's role or access.";
const MSG_WEBADMIN_PIN = "Only sinn@badgersupports.org can make somebody a Web Administrator, or take the role away.";
const MSG_WEBADMIN_TARGET = "Only sinn@badgersupports.org can change a Web Administrator's role or access.";
const MSG_WEBADMIN_FIXED = "The Web Administrator's own role and access cannot be changed.";
const MSG_WEBADMIN_RESET = "Only sinn@badgersupports.org can reset a Web Administrator's password.";
const MSG_SUPER_RESET = "Only a super admin can reset a super admin's password.";

const SINN = "sinn@badgersupports.org";
const SINN_PW = fx.DEMO_PASSWORD;
const WA2 = "wa-two@wisc.edu", WA2_PW = "local-webadmin-2";
const SUP1 = "wa-sup1@wisc.edu", SUP1_PW = "local-webadmin-3";
const SUP2 = "wa-sup2@wisc.edu", SUP2_PW = "local-webadmin-4";
const SUP3 = "wa-sup3@wisc.edu", SUP3_PW = "local-webadmin-5";
const DIR = "wa-dir@wisc.edu", DIR_PW = "local-webadmin-6";
const MEM = "wa-mem@wisc.edu", MEM_PW = "local-webadmin-7";

/* The tier arrives the way it arrives in production: the account is seeded holding it.
   On the rig that seed is the bootstrap (extended to name the tier, behind the same key
   and the same two-account ceiling); in production it is migration 057. */
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SINN, password: SINN_PW,
                         name: "Web Administrator", tier: "webadmin", replace: true });
const rootIn = await signIn(SINN, SINN_PW);
if (!rootIn || rootIn.ok !== true) {
  console.log("could not sign in as the seeded web administrator: " + JSON.stringify(rootIn));
  console.log(`\n${pass} passed, ${fail + 1} failed\n`);
  process.exit(0);
}

const cell = (v) => { const t = String(v == null ? "" : v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
async function makeAccount({ username, name, tier = "member", password }) {
  await signIn(SINN, SINN_PW);
  const csv = "Email,Name,Permission,Starting password\n"
    + [username, name, tier, password].map(cell).join(",") + "\n";
  return api("adminImportPeople", { csv, apply: true, only: [username] });
}
const personOf = async (username) => {
  const r = await api("adminPerson", { username });
  return (r && r.person) || {};
};
const tierOf = async (username) => (await personOf(username)).tier;
const activeOf = async (username) => (await personOf(username)).active !== false;

check("the pinned account holds the web administrator tier",
      (await tierOf(SINN)) === "webadmin", JSON.stringify(await personOf(SINN)).slice(0, 200));

await makeAccount({ username: WA2, name: "Second Webadmin", password: WA2_PW });
await makeAccount({ username: SUP1, name: "Super One", tier: "super", password: SUP1_PW });
await makeAccount({ username: SUP2, name: "Super Two", tier: "super", password: SUP2_PW });
await makeAccount({ username: DIR, name: "Dee Director", tier: "director", password: DIR_PW });
await makeAccount({ username: MEM, name: "Mel Member", password: MEM_PW });
check("the roster the cases run against is in place",
      (await tierOf(SUP1)) === "super" && (await tierOf(SUP2)) === "super"
      && (await tierOf(DIR)) === "director" && (await tierOf(MEM)) === "member"
      && (await tierOf(WA2)) === "member");

/* ---- (d) the pinned account grants the tier ------------------------------------ */
await signIn(SINN, SINN_PW);
const grant = await api("adminSetTier", { username: WA2, tier: "webadmin" });
check("(d) sinn@badgersupports.org granting Web Administrator succeeds",
      grant && grant.ok === true && (await tierOf(WA2)) === "webadmin",
      JSON.stringify(grant).slice(0, 240));

/* ---- (a) a super admin cannot move another super admin -------------------------- */
await signIn(SUP1, SUP1_PW);
const demote = await api("adminSetTier", { username: SUP2, tier: "director" });
check("(a) a super admin demoting another super admin is refused, in the rule's sentence",
      demote && demote.ok === false && demote.error === MSG_SUPER_CHANGE,
      JSON.stringify(demote).slice(0, 240));
const suspend = await api("adminSetActive", { username: SUP2, active: false });
check("(a) a super admin suspending another super admin is refused the same way",
      suspend && suspend.ok === false && suspend.error === MSG_SUPER_CHANGE,
      JSON.stringify(suspend).slice(0, 240));
await signIn(SINN, SINN_PW);
check("(a) the other super admin is unchanged afterwards",
      (await tierOf(SUP2)) === "super" && (await activeOf(SUP2)) === true);

/* ---- (b) a web administrator can ------------------------------------------------ */
await signIn(WA2, WA2_PW);
const waDemote = await api("adminSetTier", { username: SUP2, tier: "director" });
check("(b) a web administrator demoting a super admin succeeds",
      waDemote && waDemote.ok === true, JSON.stringify(waDemote).slice(0, 240));
await signIn(SINN, SINN_PW);
check("(b) the demotion landed", (await tierOf(SUP2)) === "director");
await signIn(WA2, WA2_PW);
const waSuspend = await api("adminSetActive", { username: SUP1, active: false });
check("(b) a web administrator suspending a super admin succeeds",
      waSuspend && waSuspend.ok === true, JSON.stringify(waSuspend).slice(0, 240));
const waBack = await api("adminSetTier", { username: SUP2, tier: "super" });
const waReactivate = await api("adminSetActive", { username: SUP1, active: true });
check("(b) and both are put back", waBack && waBack.ok === true && waReactivate && waReactivate.ok === true);

/* ---- (c) the pin is on the account, not the tier -------------------------------- */
const waGrant = await api("adminSetTier", { username: MEM, tier: "webadmin" });
check("(c) a web administrator who is not the pinned account granting the tier is refused",
      waGrant && waGrant.ok === false && waGrant.error === MSG_WEBADMIN_PIN,
      JSON.stringify(waGrant).slice(0, 240));
const waRevoke = await api("adminSetTier", { username: WA2, tier: "super" });
check("(c) and cannot take the tier off themself either — that is the pinned account's too",
      waRevoke && waRevoke.ok === false && waRevoke.error === MSG_WEBADMIN_TARGET,
      JSON.stringify(waRevoke).slice(0, 240));

/* ---- a web administrator's record, and the pinned account's own ------------------ */
await signIn(SUP1, SUP1_PW);
const supOnWa = await api("adminSetTier", { username: WA2, tier: "member" });
check("a super admin cannot move a web administrator at all",
      supOnWa && supOnWa.ok === false && supOnWa.error === MSG_WEBADMIN_TARGET,
      JSON.stringify(supOnWa).slice(0, 240));
const supPwWa = await api("adminResetPassword", { username: WA2 });
check("nor reset a web administrator's password",
      supPwWa && supPwWa.ok === false && supPwWa.error === MSG_WEBADMIN_RESET,
      JSON.stringify(supPwWa).slice(0, 240));
await signIn(WA2, WA2_PW);
const waOnSinn = await api("adminSetActive", { username: SINN, active: false });
check("a web administrator cannot suspend the pinned account",
      waOnSinn && waOnSinn.ok === false && waOnSinn.error === MSG_WEBADMIN_FIXED,
      JSON.stringify(waOnSinn).slice(0, 240));
await signIn(SINN, SINN_PW);
const sinnSelf = await api("adminSetTier", { username: SINN, tier: "super" });
check("the pinned account cannot take its own tier off",
      sinnSelf && sinnSelf.ok === false && sinnSelf.error === MSG_WEBADMIN_FIXED,
      JSON.stringify(sinnSelf).slice(0, 240));
const sinnSelfOff = await api("adminSetActive", { username: SINN, active: false });
check("nor suspend itself",
      sinnSelfOff && sinnSelfOff.ok === false && sinnSelfOff.error === MSG_WEBADMIN_FIXED,
      JSON.stringify(sinnSelfOff).slice(0, 240));
check("and it still holds the tier, active", (await tierOf(SINN)) === "webadmin" && (await activeOf(SINN)) === true);

/* ---- the roster upload holds the same lines -------------------------------------- */
await signIn(SUP1, SUP1_PW);
const upCsv = "Email,Name,Permission\n" + [SUP2, "Super Two", "member"].map(cell).join(",") + "\n";
const upHeld = await api("adminImportPeople", { csv: upCsv, apply: true, only: [SUP2] });
check("an upload by a super admin leaves a fellow super admin's Permission as it is, and says so",
      upHeld && upHeld.ok === true
      && (upHeld.problems || []).some((p) => p.includes(MSG_SUPER_CHANGE)),
      JSON.stringify(upHeld && upHeld.problems).slice(0, 240));
await signIn(SINN, SINN_PW);
check("and the row still holds super admin", (await tierOf(SUP2)) === "super");

await signIn(WA2, WA2_PW);
const upGrantCsv = "Email,Name,Permission\n" + [MEM, "Mel Member", "webadmin"].map(cell).join(",") + "\n";
const upGrant = await api("adminImportPeople", { csv: upGrantCsv, apply: true, only: [MEM] });
check("an upload by a web administrator cannot grant the tier either",
      upGrant && upGrant.ok === true
      && (upGrant.problems || []).some((p) => p.includes("Only sinn@badgersupports.org can make somebody a Web Administrator.")),
      JSON.stringify(upGrant && upGrant.problems).slice(0, 240));
const upSinnCsv = "Email,Name,Permission\n" + [SINN, "Web Administrator", "member"].map(cell).join(",") + "\n";
const upSinn = await api("adminImportPeople", { csv: upSinnCsv, apply: true, only: [SINN] });
check("an upload cannot move the pinned account's row",
      upSinn && upSinn.ok === true
      && (upSinn.problems || []).some((p) => p.includes(MSG_WEBADMIN_FIXED)),
      JSON.stringify(upSinn && upSinn.problems).slice(0, 240));
await signIn(SINN, SINN_PW);
check("the member stayed a member and the pinned account kept the tier",
      (await tierOf(MEM)) === "member" && (await tierOf(SINN)) === "webadmin");

/* ---- a merge is a tier change in its strongest form ------------------------------ */
await makeAccount({ username: SUP3, name: "Super Three", tier: "super", password: SUP3_PW });
await signIn(SUP1, SUP1_PW);
const mergeRefused = await api("adminMergePeople", { keep: MEM, absorb: SUP3 });
check("a super admin cannot merge another super admin away",
      mergeRefused && mergeRefused.ok === false && mergeRefused.error === MSG_SUPER_CHANGE,
      JSON.stringify(mergeRefused).slice(0, 240));
await signIn(SINN, SINN_PW);
const mergeOk = await api("adminMergePeople", { keep: MEM, absorb: SUP3 });
check("the pinned account (a web administrator) can",
      mergeOk && mergeOk.ok === true, JSON.stringify(mergeOk).slice(0, 240));

/* ---- the pinned account revokes --------------------------------------------------- */
const revoke = await api("adminSetTier", { username: WA2, tier: "super" });
check("sinn@badgersupports.org revoking the tier succeeds",
      revoke && revoke.ok === true && (await tierOf(WA2)) === "super",
      JSON.stringify(revoke).slice(0, 240));

/* ---- (e) ordinary changes are exactly as they were -------------------------------- */
await signIn(SUP1, SUP1_PW);
const promote = await api("adminSetTier", { username: MEM, tier: "director" });
check("(e) a super admin promoting a member still works",
      promote && promote.ok === true && (await tierOf(MEM)) === "director",
      JSON.stringify(promote).slice(0, 240));
await signIn(SUP1, SUP1_PW);
const demoteMem = await api("adminSetTier", { username: MEM, tier: "member" });
check("(e) and demoting them back", demoteMem && demoteMem.ok === true);
const supOnDir = await api("adminSetActive", { username: DIR, active: false });
const supOnDirBack = await api("adminSetActive", { username: DIR, active: true });
check("(e) a super admin suspending and reactivating a director still works",
      supOnDir && supOnDir.ok === true && supOnDirBack && supOnDirBack.ok === true);
await signIn(DIR, DIR_PW);
const dirOnMem = await api("adminSetActive", { username: MEM, active: false });
const dirOnMemBack = await api("adminSetActive", { username: MEM, active: true });
check("(e) a director suspending and reactivating a member still works",
      dirOnMem && dirOnMem.ok === true && dirOnMemBack && dirOnMemBack.ok === true);
const dirPw = await api("adminResetPassword", { username: SUP1 });
check("(e) a director resetting a super admin's password is still refused, as before",
      dirPw && dirPw.ok === false && dirPw.error === MSG_SUPER_RESET,
      JSON.stringify(dirPw).slice(0, 240));
await signIn(SUP1, SUP1_PW);
const selfDemote = await api("adminSetTier", { username: SUP1, tier: "director" });
check("(e) a super admin may still demote themself",
      selfDemote && selfDemote.ok === true, JSON.stringify(selfDemote).slice(0, 240));
await signIn(SINN, SINN_PW);
const restore = await api("adminSetTier", { username: SUP1, tier: "super" });
check("(e) and the web administrator puts them back",
      restore && restore.ok === true && (await tierOf(SUP1)) === "super");

console.log(`\n${pass} passed, ${fail} failed\n`);
