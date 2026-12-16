/* The Wednesday 5:00 group — a tie that left the lead blank, and an override that did not stick.
 *
 * HIS REPORT, 4 September 2026, in his words: "the Wednesday 5:00 Group, whenever I try to set
 * the lead or the contact it doesn't save properly. When there is a conflict, there should be an
 * automatic placement, it should never be blank, in this case tatiana should be the lead, and
 * Nora the contact." Two defects, and they had nothing to do with each other:
 *
 *   THE TIE. psgGroups() ranked the facilitators, took everyone at the best rank and returned
 *   `null` the moment more than one person stood there, so the panel painted "Not Set" beside a
 *   count of how many had tied — a screen that has worked out the answer and shows neither name.
 *   Nora McCormick and Tatiana Mamalakis are both Lead Peer Facilitator, so they tie; the only
 *   other Wellness & Support person on the group is a Peer Facilitator, and Paige Kerkhoff is a
 *   Programs Coordinator rather than a W&S director, so the contact half answered nothing either.
 *
 *   THE OVERRIDE. It saved. `adminSaveArea` stored it and `areaContent` handed it back — proved
 *   here, over HTTP, against the real function. What it never did was get READ on the page that
 *   shows it: the one fetch of `areaContent` sat inside armAreaOwn(), which returns on
 *   AREA_OWN_CARDS before asking the server for anything, and that constant went false on
 *   24 August 2026 when the card editor was hidden. So the name appeared the instant it was
 *   saved (the reply repaints the panel) and was gone on the next page load.
 *
 * THREE LEGS, and they answer three different questions.
 *
 *   A · THE RULE ITSELF, run from the shipping source. The region of repo/assets/js/app.js that
 *       holds the derivation is sliced out by its own anchors and evaluated here, so this leg
 *       cannot pass against a restatement of the rule — if somebody writes a second copy, this
 *       one still answers and the site still disagrees with itself, which is precisely what
 *       item 5 of the brief is about. It also carries the mutation: the old
 *       `tied.length === 1 ? tied[0] : null` behaviour is put back into the extracted text and
 *       the Wednesday case is required to fail.
 *
 *   B · OVER HTTP, against ops/dev.mjs — the deployed function, the real router, the real tiers,
 *       a throwaway database. A director sets a name by hand, it reads back, it survives, and
 *       clearing it puts the automatic pair back. This is also where the whole-map write is
 *       checked: `adminSaveArea` replaces the `psg` map wholesale, so a save of one group must
 *       not take the other groups' names off the site.
 *
 *   C · IN A BROWSER, against the folded preview and its own Mock, because a rule that is right
 *       in a function and wrong on the screen is still wrong. It opens the Wednesday group's
 *       panel and reads the two names off it.
 *
 *   SITE=http://127.0.0.1:8888 node ops/suite_psg.mjs
 * Prints "N passed, M failed" and exits non-zero only on a failure — the stdout is the result.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const APP = path.join(ROOT, "repo/assets/js/app.js");
const PREVIEW = path.join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people and save areas over the ones that are there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }
const USER = "director@wisc.edu";
/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it — the same three lines every browser gate here carries. */
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};
const nameOf = (p) => (p ? p.name : null);

console.log(`\nThe peer support group's lead and Wellness & Support contact — ${SITE}\n${"=".repeat(74)}`);

/* ═══════════════ LEG A · THE RULE, SLICED OUT OF THE FILE THAT SHIPS ═══════════════
   Anchors rather than line numbers, and a missing anchor is a FAILURE that names it: this
   suite must never quietly fall back to a copy of the rule kept here. */
const SRC = fs.readFileSync(APP, "utf8");

function between(startAnchor, endAnchor, what) {
  const i = SRC.indexOf(startAnchor);
  const j = SRC.indexOf(endAnchor, i + 1);
  if (i < 0 || j < 0) {
    throw new Error(`app.js no longer contains the anchor for ${what} — ` +
      `looked for ${JSON.stringify(startAnchor)} then ${JSON.stringify(endAnchor)}`);
  }
  return SRC.slice(i, j);
}
/* A top-level helper in app.js is indented two spaces and closes on a line that is exactly
   two spaces and a brace, so that is the end marker. Nothing inside these four is at that
   indent. Checked, not assumed: the slice is required to parse below. */
function fnSource(name) {
  const head = `\n  function ${name}(`;
  const i = SRC.indexOf(head);
  if (i < 0) throw new Error(`app.js no longer defines ${name}()`);
  const j = SRC.indexOf("\n  }", i);
  if (j < 0) throw new Error(`could not find the end of ${name}() in app.js`);
  return SRC.slice(i, j + 4);
}

const REGION = between("  /* --- the derivation. Computed on read", "  /* --- the page ---", "the derivation");
/* THE LEVEL TABLE JOINED THE PRELUDE ON 12 SEPTEMBER 2026, and the crash that put it here is
   worth keeping: titleRank() gained a call to bucketIdFor() — the structured Member type now
   decides which band a rank may land in — and this suite evaluates titleRank() OUT OF app.js,
   so the first run after that change died with `bucketIdFor is not defined` inside the eval.
   Nothing about PSG changed. A slice is a dependency list written in a second place, and it
   goes stale the moment the sliced function reaches for something new. fnSource() throws on a
   name that has moved rather than returning an empty string, which is why this failed loudly
   instead of quietly measuring a titleRank() that was not the site's.
   The fixtures below carry no `memberType`, so bucketIdFor returns "" for every one of them,
   no band applies, and every rank in this file is the raw title rank exactly as before. */
const PRELUDE = [
  between("  var LEVEL_WORDS = [", "  function bucketFor(text)", "the level word table"),
  between("  var TITLE_RANK = [0];", "  function titleRank(p)", "the title order table"),
  fnSource("titleRank"),
  fnSource("dirArea"),
  fnSource("psgOverrides"),
].join("\n");

function build(region) {
  /* AREA_CONTENT is the one thing the region reaches for that is page state rather than a rule.
     It is handed in as an object the caller can mutate, which is how an override is set here. */
  const store = {};
  const make = new Function("AREA_CONTENT",
    `${PRELUDE}\n${region}\nreturn { psgGroups: psgGroups, psgRoles: psgRoles };`);
  return { store, api: make(store) };
}

let real;
try {
  real = build(REGION);
  check("the derivation can be read out of repo/assets/js/app.js and run", true,
        `${REGION.length} bytes between its two anchors`);
} catch (e) {
  check("the derivation can be read out of repo/assets/js/app.js and run", false, String(e.message));
  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(1);
}

/* HIS SCREENSHOT, AS A FIXTURE. Four facilitators on W 5:00, two of them at Lead Peer
   Facilitator, and no Wellness & Support director anywhere on the group. */
const person = (name, title, level, dirate, slot, fac) => ({
  name, rosterName: name, email: name.toLowerCase().replace(/[^a-z]+/g, ".") + "@example.edu",
  title, roleLevel: level, directorate: dirate, psg: slot, peerFacilitator: fac,
});
const WED = [
  person("Paige Kerkhoff", "Programs Coordinator", "Coordinator", "Programs", "W 5:00", "Yes"),
  person("Nora McCormick", "Lead Peer Facilitator", "Peer Facilitator", "Wellness & Support", "W 5:00", "Yes"),
  person("Tatiana Mamalakis", "Lead Peer Facilitator", "Peer Facilitator", "Wellness & Support", "W 5:00", "Yes"),
  person("Isabella White", "Peer Facilitator", "Peer Facilitator", "Wellness & Support", "W 5:00", "Yes"),
];
const groupOf = (mod, people, slot) => mod.api.psgGroups(people).filter((g) => g.slot === slot)[0];

console.log("\n  A · the Wednesday 5:00 group he reported");
{
  const g = groupOf(real, WED, "W 5:00");
  const R = g && real.api.psgRoles(g);
  check("the group is found and has his four facilitators", !!g && g.facilitators.length === 4,
        g ? g.facilitators.map((p) => p.name).join(", ") : "no W 5:00 group");
  check("the lead is Tatiana Mamalakis", nameOf(R.lead) === "Tatiana Mamalakis", String(nameOf(R.lead)));
  check("the panel says the tie was broken, rather than leaving it unexplained",
        R.leadWhy === "tie", `leadWhy=${JSON.stringify(R.leadWhy)}`);
  check("the Wellness & Support contact is Nora McCormick",
        nameOf(R.contact) === "Nora McCormick", String(nameOf(R.contact)));
  check("the panel says why a facilitator holds the contact rather than a director",
        R.contactWhy === "nodir", `contactWhy=${JSON.stringify(R.contactWhy)}`);
  check("neither slot is blank", !!R.lead && !!R.contact);
  check("the lead and the contact are two different people",
        R.lead && R.contact && R.lead.email !== R.contact.email);
  check("a Programs coordinator on the group is not made its Wellness & Support contact",
        nameOf(R.contact) !== "Paige Kerkhoff");
}

console.log("\n  A · the same answer every time it is asked");
{
  const shuffled = [WED[3], WED[1], WED[0], WED[2]];
  const a = real.api.psgRoles(groupOf(real, WED, "W 5:00"));
  const b = real.api.psgRoles(groupOf(real, shuffled, "W 5:00"));
  check("the roster arriving in a different order gives the same two names",
        nameOf(a.lead) === nameOf(b.lead) && nameOf(a.contact) === nameOf(b.contact),
        `${nameOf(a.lead)}/${nameOf(a.contact)} against ${nameOf(b.lead)}/${nameOf(b.contact)}`);
}

console.log("\n  A · the edges his rule has to cover");
{
  const one = [person("Sam Alvarez", "Peer Facilitator", "Peer Facilitator", "Wellness & Support", "F 4:00", "Yes")];
  const R = real.api.psgRoles(groupOf(real, one, "F 4:00"));
  check("a group with one facilitator gives that person the lead",
        nameOf(R.lead) === "Sam Alvarez", String(nameOf(R.lead)));
  check("…and the contact as well, rather than leaving it blank",
        nameOf(R.contact) === "Sam Alvarez", String(nameOf(R.contact)));
  check("…and the panel says the same person holds both", R.contactWhy === "both",
        `contactWhy=${JSON.stringify(R.contactWhy)}`);
}
{
  /* A group nobody facilitates. Both slots are empty TOGETHER — the panel's two sentences are
     one fact, and "No director on this group" beside a group with no facilitator on it was a
     true sentence about the wrong thing. */
  const none = [person("Riley Boone", "Peer Facilitator", "Peer Facilitator", "Wellness & Support", "SA 9:00", "No")];
  const g = groupOf(real, none, "SA 9:00");
  const R = real.api.psgRoles(g);
  check("a group nobody facilitates leaves both slots empty", R.lead === null && R.contact === null,
        `${nameOf(R.lead)} / ${nameOf(R.contact)}`);
  check("…and it is empty for one reason, not two", g.facilitators.length === 0,
        `${g.facilitators.length} facilitators`);
  check("a roster with nobody in any group produces no groups at all",
        real.api.psgGroups([]).length === 0);
}
{
  /* Two Wellness & Support directors on one group used to leave the contact blank and the lead
     blank behind it. Both are answered now, and by different people. */
  const two = [
    person("Dana Ives", "Director of Wellness", "Director", "Wellness & Support", "M 5:00", "Yes"),
    person("Casey Hart", "Director of Wellness", "Director", "Wellness & Support", "M 5:00", "Yes"),
    person("Wren Poole", "Peer Facilitator", "Peer Facilitator", "Wellness & Support", "M 5:00", "Yes"),
  ];
  const R = real.api.psgRoles(groupOf(real, two, "M 5:00"));
  check("two directors on one group no longer leave the contact blank",
        nameOf(R.contact) === "Casey Hart", String(nameOf(R.contact)));
  check("…and the lead is still somebody who is not one of them",
        nameOf(R.lead) === "Wren Poole", String(nameOf(R.lead)));
}
{
  /* A group facilitated entirely from another directorate. His rule is that the slot is never
     blank while there is anybody to put in it. */
  const away = [person("Jo Frame", "Programs Coordinator", "Coordinator", "Programs", "T 7:00", "Yes")];
  const R = real.api.psgRoles(groupOf(real, away, "T 7:00"));
  check("a group with no Wellness & Support facilitator on it still names a lead",
        nameOf(R.lead) === "Jo Frame", String(nameOf(R.lead)));
}

console.log("\n  A · a director's choice, and taking it away again");
{
  real.store.wellness = { psg: { "W 5:00": { lead: WED[1].email } } };
  const R = real.api.psgRoles(groupOf(real, WED, "W 5:00"));
  check("an override beats the automatic placement", nameOf(R.lead) === "Nora McCormick", String(nameOf(R.lead)));
  check("…and the panel says a director chose it", R.leadWhy === "override", R.leadWhy);
  check("…and the automatic contact moves off the person who is now the lead",
        nameOf(R.contact) === "Tatiana Mamalakis", String(nameOf(R.contact)));

  real.store.wellness = { psg: { "W 5:00": { lead: "somebody.who.left@example.edu" } } };
  const S = real.api.psgRoles(groupOf(real, WED, "W 5:00"));
  check("an override naming somebody no longer on the group falls back to the automatic name",
        nameOf(S.lead) === "Tatiana Mamalakis", String(nameOf(S.lead)));
  check("…and does not claim a director chose that name", S.leadWhy !== "override", S.leadWhy);

  delete real.store.wellness;
  const T = real.api.psgRoles(groupOf(real, WED, "W 5:00"));
  check("clearing an override returns the automatic pair, not a blank",
        nameOf(T.lead) === "Tatiana Mamalakis" && nameOf(T.contact) === "Nora McCormick",
        `${nameOf(T.lead)} / ${nameOf(T.contact)}`);
}

console.log("\n  A · the mutation — put the defect back and this suite has to redden");
{
  /* The line that WAS `lead: tied.length === 1 ? tied[0] : null`. Restored into the extracted
     text, not into the file, so the mutation runs on every pass rather than being a thing
     somebody remembers to do by hand once. */
  const LIVE_LINE = "      out.lead = top;";
  const OLD_BEHAVIOUR = "      out.lead = (pool.length > 1 && titleRank(pool[1]) === titleRank(top)) ? null : top;";
  const ok = REGION.indexOf(LIVE_LINE) !== -1;
  check("the line the mutation replaces is still where this suite thinks it is", ok,
        `looked for ${JSON.stringify(LIVE_LINE)} — if it moved, this mutation proves nothing`);
  if (ok) {
    const mutant = build(REGION.replace(LIVE_LINE, OLD_BEHAVIOUR));
    const M = mutant.api.psgRoles(groupOf(mutant, WED, "W 5:00"));
    check("with the old rule back, the Wednesday 5:00 lead is blank again — so the case above has teeth",
          M.lead === null, `the mutant answered ${JSON.stringify(nameOf(M.lead))}, so the tie case is not being tested`);
  }
}

/* ═══════════════════════════ LEG B · OVER HTTP, THE REAL FUNCTION ═══════════════════════════ */
let jar = "";
async function api(action, payload = {}) {
  let res;
  /* A RIG THAT IS NOT THERE IS A FAILURE, NOT A CRASH. A thrown fetch kills the process before
     the tally is printed, and ops/check.mjs reads the tally — a suite that dies silently is
     indistinguishable from one that found nothing, which is the rule this package repeats. */
  try {
    res = await fetch(`${SITE}/api`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch (e) {
    return { ok: false, error: `could not reach ${SITE}: ${String(e && e.message ? e.message : e)}` };
  }
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar = `bsi_sess=${m[1]}`;
  let out;
  try { out = await res.json(); }
  catch (e) { return { ok: false, error: `${SITE} answered something that is not JSON (${res.status})` }; }
  /* The post-sign-in sequence, walked the way a member walks it — the router refuses every
     action outside PRE_ACCEPTANCE_OK until this account has agreed to the current notice.
     Same three lines every suite here carries. */
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}

console.log("\n  B · what a director's save actually stores, on the real function");
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const si = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
/* CF-5, 21 November 2026 — the bootstrapped account carries must_change from the
   bootstrap password, and the router gate holds every non-remedy action until she
   chooses her own. Complete the remedy first; changePassword is on the gate's
   allowlist. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });
if (!check("the demo director can sign in to the running site", si.ok === true, si.error || "")) {
  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(1);
}

{
  const csv = ["Email,Name,Internal title,Role level,Directorate,PSG slot,Peer facilitator,Active"]
    .concat(WED.map((p) => [p.email, p.name, p.title, p.roleLevel, p.directorate, p.psg, "Yes", "TRUE"].join(",")))
    .join("\n");
  await api("adminImportPeople", { csv });
  const imp = await api("adminImportPeople", { csv, apply: true });
  check("his four people are on the roster of the running site", imp.ok === true, imp.error || "");

  const dir = await api("directory", {});
  const onWed = (dir.people || []).filter((p) => String(p.psg || "").includes("W 5:00"));
  check("the roster reply carries the group and the facilitator flag the rule reads",
        onWed.length === 4 && onWed.every((p) => p.peerFacilitator && p.title),
        onWed.map((p) => `${p.name}/${p.title}/${p.peerFacilitator}`).join(" · "));

  /* THE RULE, RUN OVER WHAT THE SERVER ACTUALLY SENT rather than over the fixture — the two
     halves of a name are the roster's spelling and the derivation's reading of it, and a field
     the reply drops is invisible to a test that feeds the rule its own fixture. */
  const live = real.api.psgRoles(groupOf(real, onWed, "W 5:00"));
  check("over the wire, the server's own roster still gives Tatiana lead and Nora contact",
        nameOf(live.lead) === "Tatiana Mamalakis" && nameOf(live.contact) === "Nora McCormick",
        `${nameOf(live.lead)} / ${nameOf(live.contact)}`);
}
{
  const other = { lead: "paige.kerkhoff@example.edu" };
  const seed = await api("adminSaveArea", { area: "wellness", psg: { "M 5:00": other } });
  check("a name set on one group is accepted", seed.ok === true, seed.error || "");

  const set = await api("adminSaveArea", {
    area: "wellness",
    psg: { "M 5:00": other, "W 5:00": { lead: "nora.mccormick@example.edu", contact: "tatiana.mamalakis@example.edu" } },
  });
  check("setting the Wednesday lead and contact by hand is accepted", set.ok === true, set.error || "");
  const stored = ((set.areas || {}).wellness || {}).psg || {};
  check("the reply carries what was sent, so the panel is repainting from the store",
        (stored["W 5:00"] || {}).lead === "nora.mccormick@example.edu" &&
        (stored["W 5:00"] || {}).contact === "tatiana.mamalakis@example.edu",
        JSON.stringify(stored));
  check("the other group's name is still there — one group's save does not clear the rest",
        (stored["M 5:00"] || {}).lead === "paige.kerkhoff@example.edu", JSON.stringify(stored));

  const back = await api("areaContent", {});
  const read = ((back.areas || {}).wellness || {}).psg || {};
  check("reading it back — this is the load the page makes, and the half that was missing",
        (read["W 5:00"] || {}).lead === "nora.mccormick@example.edu" &&
        (read["W 5:00"] || {}).contact === "tatiana.mamalakis@example.edu",
        JSON.stringify(read));

  /* THE RELOAD, AS THE PAGE DOES IT: a second, independent read, then the same one function. */
  const again = await api("areaContent", {});
  real.store.wellness = ((again.areas || {}).wellness) || {};
  const dir2 = await api("directory", {});
  const R = real.api.psgRoles(groupOf(real, (dir2.people || []).filter((p) => String(p.psg || "").includes("W 5:00")), "W 5:00"));
  check("after a reload the panel shows the names the director chose",
        nameOf(R.lead) === "Nora McCormick" && nameOf(R.contact) === "Tatiana Mamalakis",
        `${nameOf(R.lead)} / ${nameOf(R.contact)}`);
  check("…and says a director chose them", R.leadWhy === "override" && R.contactWhy === "override");

  /* CLEARING IT. The pop-up's "Use the Worked-Out Name" sends the map with this group's row
     gone; the automatic pair has to come back rather than a blank. */
  const cleared = await api("adminSaveArea", { area: "wellness", psg: { "M 5:00": other } });
  check("clearing the override is accepted", cleared.ok === true, cleared.error || "");
  const after = await api("areaContent", {});
  real.store.wellness = ((after.areas || {}).wellness) || {};
  const A = real.api.psgRoles(groupOf(real, (dir2.people || []).filter((p) => String(p.psg || "").includes("W 5:00")), "W 5:00"));
  check("clearing it returns the automatic pair, never a blank slot",
        nameOf(A.lead) === "Tatiana Mamalakis" && nameOf(A.contact) === "Nora McCormick",
        `${nameOf(A.lead)} / ${nameOf(A.contact)}`);
  check("…and the other group's name survived the clearing too",
        ((((after.areas || {}).wellness || {}).psg || {})["M 5:00"] || {}).lead === "paige.kerkhoff@example.edu");
  check("a save that empties every row leaves the cards and tabs beside it alone",
        Array.isArray(((after.areas || {}).wellness || {}).cards), JSON.stringify((after.areas || {}).wellness || {}).slice(0, 160));
}

/* ═════════════════ LEG C · ON THE SCREEN, IN A BROWSER, AGAINST THE FOLDED PREVIEW ═════════════════
   A rule that is right in a function and wrong on the screen is still wrong. The preview carries
   its own Mock and its own demo roster, whose W 5:00 group has the same shape his has: two Lead
   Peer Facilitators tied at the top and no Wellness & Support director on it. */
console.log("\n  C · the two names, read off the panel in a browser");
if (!existsSync(PREVIEW)) {
  check("the folded preview is built, so the panel can be opened", false,
        "missing " + PREVIEW + " — build it with: python3 repo/scripts/fold_preview.py repo " + PREVIEW);
} else {
  let browser = null;
  try {
    browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    await page.goto("file://" + PREVIEW, { timeout: 60000 });
    await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 });
    if (await page.$("#in-user")) {
      await page.fill("#in-user", process.env.PROBE_ADMIN || "director@wisc.edu");
      /* The staged flow (the sign-in restyle, merged in pass 3): Continue advances the email
         stage on its own, and only then is the password field visible to fill. */
      await page.click("#btn-signin");
      await page.waitForSelector("#in-pass", { state: "visible", timeout: 20000 });
      await page.fill("#in-pass", process.env.PROBE_ADMIN_PW || "654321");
      await page.click("#btn-signin");
      await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 });
      await page.waitForTimeout(400);
      if (await page.$("#spot-ov:not(.hide)")) {
        await page.click("#spot-skip");
        await page.waitForFunction(() => !document.body.hasAttribute("data-tour"), { timeout: 10000 });
      }
    }
    await page.evaluate(() => {
      const d = document.getElementById("pw-dlg"); if (d && d.open) d.close();
      location.hash = "#/area/wellness";
    });
    await page.waitForSelector(".psg-tile", { timeout: 20000 });
    const tiles = await page.$$eval(".psg-tile", (ns) => ns.map((n) => n.textContent.replace(/\s+/g, " ").trim()));
    const i = tiles.findIndex((t) => /Wednesday/.test(t));
    check("the Wednesday group has a tile on the Wellness & Support page", i >= 0, tiles.join(" | "));
    check("the tile names a lead rather than reading Not Set", i >= 0 && !/Not Set/.test(tiles[i]), tiles[i] || "");
    if (i >= 0) {
      await page.click(`.psg-tile[data-psg="${i}"]`);
      await page.waitForSelector(".psg-dlg[open]", { timeout: 10000 });
      const panels = await page.$$eval(".psg-panel", (ns) => ns.map((n) => n.textContent.replace(/\s+/g, " ").trim()));
      check("the pop-up has both panels", panels.length === 2, panels.join(" | "));
      check("the Lead panel names somebody", panels[0] && !/Not Set/.test(panels[0]), panels[0] || "");
      check("the Wellness & Support Contact panel names somebody", panels[1] && !/Not Set/.test(panels[1]), panels[1] || "");
      /* THE WHOLE ADDRESS, NOT THE DOMAIN. `/@[\w.]+/` starts matching AT the at-sign, so both
         panels answered "@wisc.edu" and two different people at one university could never be
         told apart. It passed only while one of the two panels carried no address at all.
         Measured 15 September 2026: Jamie Ashford and Hollis Yarborough, reported as the same
         person. The local part is what distinguishes them, so it is what the pattern takes. */
      var addr = function (t) { return (String(t || "").match(/[\w.+-]+@[\w.]+/) || [""])[0]; };
      check("they are two different people", panels[0] && panels[1] &&
            addr(panels[0]) !== addr(panels[1]),
            panels.join(" | "));
      /* RE-ANCHORED 15 September 2026. This demanded one of four sentences and THREE OF THEM WERE
         CUT on his instruction the same day — "Highest role, first by surname", "No director on
         the group, so the highest role" and "Set by a director" — because all three explained how
         a name was arrived at to somebody who only wanted the name. A check that demands a
         removed feature is a check arguing with a ruling, and it would have been "repaired" by
         putting the helper text back.
         WHAT IS STILL TRUE, and it is the part that was ever load-bearing: "Also the lead of this
         group" appears when and only when the two panels name the same person, and no retired
         sentence appears at all. Written as a biconditional rather than a presence test, so it
         still fails if the surviving sentence is dropped or starts appearing on two names. */
      var same = addr(panels[0]) && addr(panels[0]) === addr(panels[1]);
      var alsoLead = /Also the lead/.test(panels.join(" "));
      check("the note that one person holds both slots appears when, and only when, they do",
            alsoLead === !!same, `same=${!!same} note=${alsoLead} | ${panels.join(" | ")}`);
      check("no retired explanation sentence is back on the panel",
            !/Highest role, first by surname|No director on the group|Set by a director/.test(panels.join(" ")),
            panels.join(" | "));
      check("the sentence about nobody being on the group is not on a group somebody is on",
            !/No director on this group/.test(panels.join(" ")), panels.join(" | "));
    }
  } catch (e) {
    /* A CRASH IS A FAILURE. Nothing here may be read as "found nothing". */
    check("the browser leg ran", false, String(e && e.message ? e.message : e).split("\n")[0]);
  } finally {
    if (browser) await browser.close();
  }
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
