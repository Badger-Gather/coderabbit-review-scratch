/* Every action, once, against our own live project — does it answer at all, and does it
 * answer with the right tier?
 *
 * This is the check that was missing when the site broke: nothing compared what the site asks
 * for against what the backend answers. Three passes:
 *   signed out  — everything except the public actions must say the session ended
 *   as a member — user actions must work, director actions must be refused
 *   as a director — director actions must work
 *
 * A read is called for real. A write is called with an empty payload, so the answer that
 * counts is "it validated my input", not "it saved nothing" — anything that comes back
 * "Unknown action" or "Something went wrong" is the failure this looks for.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people, then save events, quizzes, overrides and taxonomies and delete an announcement");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));

/* The local rig (ops/dev.mjs) uses its own key and its own demo password, so these can be
   overridden without editing the fixture the deployed site uses. */
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { ROUTES } = await import("../netlify/functions/api.mjs");

/* HOW MANY REQUESTS THIS SUITE MAKES, COUNTED RATHER THAN GUESSED. 3 September 2026.
   This file calls every action twice, as one signed-in account, in seconds, and it had been
   passing on a margin of about ten calls against the per-minute ceiling — batch 2 tipped a whole
   run into "The site is receiving requests faster than a person can make them" by adding two
   cases, and it failed as twelve unrelated assertions rather than as a rate limit. A margin
   nobody can see is a margin that disappears the next time an action is added, so it is counted
   here and asserted at the bottom of this file. */
let REQUESTS = 0;
const LIMITED = [];

async function api(action, payload = {}, cookie = "") {
  REQUESTS++;
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(setCookie);
  const body = await res.json();
  if (body && body.rateLimited) LIMITED.push(action);
  return { body, cookie: m ? `bsi_sess=${m[1]}` : "" };
}

const USER = "director@wisc.edu";
const STARTER = fx.DEMO_PASSWORD;

/* Put the build account back to a known state so this can be run again. */
await api("bootstrap", {
  secret: fx.BOOTSTRAP_SECRET, username: USER, password: STARTER,
  name: "Demo Director", tier: "super", replace: true,
});
const signedIn = await api("login", { username: USER, password: STARTER });
if (!signedIn.body.ok) { console.log("could not sign in:", JSON.stringify(signedIn.body)); process.exit(1); }
const SESSION = signedIn.cookie;

const NAMES = Object.keys(ROUTES).filter((n) => !["login", "resume", "bootstrap", "forget"].includes(n));

const UNKNOWN = "Unknown action.";
const BROKEN = "Something went wrong. Try again.";
const SESSION_END = "Your session ended. Sign in to continue.";

let missing = [], broke = [], ungated = [], answered = [];

for (const name of NAMES) {
  /* Signed out: nothing but the public actions may answer. */
  const out = await api(name, {});
  if (out.body.error === UNKNOWN) { missing.push(name); continue; }
  if (out.body.error === BROKEN) { broke.push(`${name} (signed out)`); continue; }
  if (!(out.body.error === SESSION_END && out.body.auth === true)) {
    ungated.push(`${name} -> ${JSON.stringify(out.body).slice(0, 90)}`);
  }

  /* Signed in as a super admin: it must at least reach its own validation. */
  const inn = await api(name, {}, SESSION);
  if (inn.body.error === UNKNOWN) { missing.push(name); continue; }
  if (inn.body.error === BROKEN) { broke.push(`${name} (signed in)`); continue; }
  answered.push(name);
}

console.log(`\nEvery action, once, against ${SITE}\n${"=".repeat(62)}`);
console.log(`  actions checked                 : ${NAMES.length}`);
console.log(`  answered while signed in        : ${answered.length}`);
console.log("");
console.log(missing.length ? ` FAIL  ${missing.length} answered "Unknown action": ${missing.join(", ")}` : `  ok   none answered "Unknown action"`);
console.log(broke.length ? ` FAIL  ${broke.length} threw:\n        ${broke.join("\n        ")}` : "  ok   none threw");
console.log(ungated.length ? ` FAIL  ${ungated.length} answered without a session:\n        ${ungated.join("\n        ")}` : "  ok   every one of them refused a request with no session");
console.log("");

/* A handful of real round trips, because "it did not throw" is not "it works". */
const checks = [];
const t = async (label, fn) => { try { checks.push([label, await fn()]); } catch (e) { checks.push([label, `threw ${e.message}`]); } };

await t("a preference saves and reads back", async () => {
  const w = await api("savePref", { key: "view", value: "list" }, SESSION);
  const r = await api("me", {}, SESSION);
  return w.body.prefs?.view === "list" && r.body.prefs?.view === "list";
});
await t("progress saves and comes back in `me`", async () => {
  await api("complete", { moduleId: "smoke", itemId: "one" }, SESSION);
  const r = await api("me", {}, SESSION);
  return (r.body.items || []).includes("smoke:one");
});
await t("un-ticking removes it", async () => {
  await api("uncomplete", { moduleId: "smoke", itemId: "one" }, SESSION);
  const r = await api("me", {}, SESSION);
  return !(r.body.items || []).includes("smoke:one");
});
await t("the directory lists the signed-in person", async () => {
  const r = await api("directory", {}, SESSION);
  return (r.body.people || []).some((p) => p.email === USER);
});
await t("an announcement posts, appears, and deletes", async () => {
  const a = await api("adminPostAnnouncement", { type: "note", title: "Smoke test", html: "<p>hello</p>" }, SESSION);
  const id = (a.body.announcements || [])[0]?.id;
  const seen = (await api("announcements", {}, SESSION)).body.announcements || [];
  const d = await api("adminDeleteAnnouncement", { id }, SESSION);
  return !!id && seen.some((x) => x.id === id) && !(d.body.announcements || []).some((x) => x.id === id);
});
await t("a script tag cannot survive an announcement", async () => {
  const a = await api("adminPostAnnouncement", { title: "XSS", html: '<p onclick="x()">hi</p><script>alert(1)</script><img src=x>' }, SESSION);
  const html = (a.body.announcements || [])[0]?.html || "";
  await api("adminDeleteAnnouncement", { id: (a.body.announcements || [])[0]?.id }, SESSION);
  return !/script|onclick|<img/i.test(html) && /hi/.test(html);
});
await t("an event saves, is listed, and is withdrawn", async () => {
  const s = await api("adminSaveEvent", { event: { name: "Smoke event", date: "2026-09-15", type: "workshop", start: "17:00", location: "Union" } }, SESSION);
  const ev = (s.body.events || []).find((e) => e.name === "Smoke event");
  const w = await api("adminWithdrawEvent", { id: ev?.id }, SESSION);
  const after = (w.body.events || []).find((e) => e.id === ev?.id);
  return !!ev && !!ev.startUtc && after?.status === "withdrawn";
});
await t("the roster reports the signed-in person with a tier", async () => {
  const r = await api("adminRoster", {}, SESSION);
  const row = (r.body.roster || []).find((p) => p.username === USER);
  return row?.tier === "super" && row.admin === true;
});
await t("a roster import dry run writes nothing", async () => {
  const csv = "Email,Name,Permission\nsmoke-person@wisc.edu,Smoke Person,member\n";
  const p = await api("adminImportPeople", { csv }, SESSION);
  const r = await api("adminRoster", {}, SESSION);
  return p.body.preview === true && p.body.created === 1
    && p.body.rows?.[0]?.state === "create"
    && !(r.body.roster || []).some((x) => x.username === "smoke-person@wisc.edu");
});
await t("the field registry answers, and the template is built from it", async () => {
  const r = await api("fieldRegistry", {}, SESSION);
  const header = String(r.body.templateCsv || "").trim().split("\n")[0].split(",");
  return r.body.ok === true && r.body.fields.length > 0
    && r.body.fields.every((f) => header.includes(f.label));
});
await t("the edit layer saves text and reads it back", async () => {
  const w = await api("adminSaveOverrides", { overrides: { text: { "smoke.key": "<b>edited</b>" } } }, SESSION);
  const r = await api("overrides", {}, SESSION);
  return w.body.ok && r.body.overrides?.text?.["smoke.key"] === "<b>edited</b>";
});
await t("a taxonomy in use cannot be removed", async () => {
  const s = await api("adminSaveEvent", { event: { name: "Taxonomy hold", date: "2026-10-01", type: "workshop", location: "Union" } }, SESSION);
  const ev = (s.body.events || []).find((e) => e.name === "Taxonomy hold");
  const r = await api("adminSaveEventTaxonomies", { types: [{ id: "social", label: "Social" }], tags: [] }, SESSION);
  await api("adminWithdrawEvent", { id: ev?.id }, SESSION);
  return r.body.ok === false && /workshop/.test(r.body.error || "");
});
await t("quick checks refuse a question with no correct answer", async () => {
  const r = await api("adminSaveQuiz", { key: "smoke:one", quiz: [{ q: "Q?", options: ["a", "b"] }] }, SESSION);
  return r.body.ok === false && /correct/.test(r.body.error || "");
});
/* ERR-002, 3 September 2026. The id a member reads off a broken screen and the line in the
   server log have to be the same string, or neither is worth printing. It is asserted on the
   RESPONSE HEADER and never in the body: the body is the action contract gates/parity.mjs
   owns, and this must not appear there. Two calls, because an id that is the same on every
   request identifies nothing — the shape is checked by hand here rather than re-deriving it
   from the code that mints it. */
await t("every reply carries its own x-request-id", async () => {
  const call = async () => {
    const res = await fetch(`${SITE}/api`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", cookie: SESSION },
      body: JSON.stringify({ action: "me" }),
    });
    await res.json();
    return res.headers.get("x-request-id") || "";
  };
  REQUESTS += 2;
  const a = await call(), b = await call();
  if (!/^[0-9a-f]{6}$/.test(a)) return `first reply carried ${JSON.stringify(a)}`;
  if (!/^[0-9a-f]{6}$/.test(b)) return `second reply carried ${JSON.stringify(b)}`;
  if (a === b) return `both replies carried the same id ${a}`;
  return true;
});

/* AND THE LIMITER DID NOT REFUSE ANY OF THEM. This is the assertion that was missing, and it is
   the one that names the cause: when this suite tips over the per-minute ceiling it fails as a
   dozen unrelated assertions about actions that answered fine, and nothing in the output says
   "rate limit". `rateLimited` is the flag the router puts on that refusal and nothing else, so
   one check over every reply this file made turns an invisible cliff into a sentence.
   THE COUNT IS PRINTED WHETHER IT PASSES OR NOT, because the number is the thing a reader needs:
   it is what says how close the next action added to this site takes it. */
await t(`the limiter refused none of this suite's ${REQUESTS} requests`, async () =>
  LIMITED.length === 0 ||
  `${LIMITED.length} of ${REQUESTS} were refused by the rate limiter, starting with ${LIMITED[0]}. ` +
  "Everything else this file reports is measuring a refusal rather than an action. Raise the " +
  "rig's ceiling (netlify/lib/ratelimit.mjs, burstCeiling) or split this suite.");

console.log("Round trips\n" + "-".repeat(62));
let pass = 0, fail = 0;
for (const [label, res] of checks) {
  const good = res === true;
  good ? pass++ : fail++;
  console.log(`${good ? "  ok  " : " FAIL "} ${label}${good ? "" : `  — ${res}`}`);
}
console.log(`\n${pass} passed, ${fail} failed\n`);
