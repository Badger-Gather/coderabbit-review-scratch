/* suite_notice — THE PRIVACY NOTICE, END TO END: what may be stored on it, what a signed-out
 * visitor is served, and what a version number is allowed to do afterwards.
 *
 * WHY THIS FILE EXISTS. The notice is the one page somebody who is not signed in may open
 * (repo/assets/js/app.js, renderNotice), and every section's `html` is written into their
 * browser unescaped, because that is what makes it a formatted document. So the store is the
 * only place that decides what runs in a stranger's browser, and until 20 August 2026 nothing
 * drove that decision end to end — the sanitizer had unit-shaped comments and no check, and the
 * gap that had been open since the file was written was found by reading it, not by running it.
 *
 * TWO HALVES, AND THE FIRST ONE NEEDS NO SERVER.
 *   --units   the sanitizer and the client's two escaping seams, called directly.
 *   (default) the units, then the five behavioural assertions through the real router.
 *   --calibrate  break each guard the units cover, one at a time, and REQUIRE the matching
 *                assertion to fail under its own name. A check nobody has broken on purpose is
 *                a check nobody has tested; this is that, kept in the same file so it cannot
 *                rot in a directory nobody opens.
 *
 * Run by ops/check.mjs against a fresh local database, one per suite. Standalone:
 *   node ops/dev.mjs --seed    then    SITE=http://127.0.0.1:8888 node ops/suite_notice.mjs
 * A suite's result is what it prints. It exits 0 either way — read the tally.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { execFileSync } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const PKG = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people, MERGE two person rows into one and save the privacy notice");
const ARGS = new Set(process.argv.slice(2));
const UNITS_ONLY = ARGS.has("--units");

let pass = 0, fail = 0;
const failed = [];
const check = (name, ok, detail = "") => {
  ok ? pass++ : (fail++, failed.push(name));
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
  return ok;
};

/* ============================================================ THE PAYLOAD, IN ONE PLACE ====
   A TAG WITH NO CLOSING BRACKET. It is written this way on purpose: the document is rendered
   as one string, so the NEXT section supplies the bracket this one is missing, and the browser
   assembles a working <img onerror> out of two sections neither of which contains a complete
   tag. Proved in Chromium on 20 August 2026 — onerror fires. */
const PAYLOAD = '<p>ordinary words</p><img src=x onerror="alert(1)"';
const NEXT_SECTION = "<p>the section after it</p>";

/* ================================================================== HALF ONE — THE UNITS ==== */
async function units() {
  console.log("\nWhat may be stored");
  const { sanitizeHTML, droppedTags, sanitizeNoticeBody } =
    await import("file://" + path.join(PKG, "netlify/lib/sanitize.mjs") + "?t=" + Date.now());

  /* 1 — the truncated tag does not survive, and it does not survive being joined to the
     section after it either, which is the form it actually reaches a browser in. */
  const cleaned = sanitizeHTML(PAYLOAD);
  check("a tag with no closing bracket is removed, not passed through",
    !/<\s*img/i.test(cleaned) && !/onerror/i.test(cleaned),
    `sanitizeHTML returned ${JSON.stringify(cleaned)}`);
  check("and it cannot be completed by the section that follows it",
    !/<\s*img/i.test(cleaned + NEXT_SECTION),
    `joined: ${JSON.stringify(cleaned + NEXT_SECTION)}`);

  /* 2 — the report and the removal agree. Built from the contract by hand and NOT from either
     function: for each of these inputs the expected answer is written out here, so a change in
     either function has something outside itself to disagree with. */
  const AGREE = [
    { in: PAYLOAD, drops: ["img"] },
    { in: '<p>fine</p>', drops: [] },
    { in: 'a < b, and 5 < 6', drops: [] },              // not tags: the parser says so, so does this
    { in: '<p>x</p><script>bad()</script>', drops: ["script"] },
    { in: 'trailing <b', drops: ["b"] },                 // removed, so reported
    { in: '<blink>x</blink>', drops: ["blink"] },
  ];
  let agree = true, why = "";
  for (const c of AGREE) {
    const got = droppedTags(c.in);
    if (JSON.stringify(got) !== JSON.stringify(c.drops)) {
      agree = false; why += `\n         ${JSON.stringify(c.in)} -> ${JSON.stringify(got)}, expected ${JSON.stringify(c.drops)}`;
    }
    for (const t of got) {
      if (new RegExp("<\\s*/?\\s*" + t, "i").test(sanitizeHTML(c.in))) {
        agree = false; why += `\n         reported "${t}" as removed and kept it: ${JSON.stringify(sanitizeHTML(c.in))}`;
      }
    }
  }
  check("the save reply names exactly the tags that were removed", agree, why.trim());
  check("a less-than sign in ordinary prose is left alone",
    sanitizeHTML("a < b, and 5 < 6") === "a < b, and 5 < 6",
    JSON.stringify(sanitizeHTML("a < b, and 5 < 6")));

  /* 3 — the fields outside the three arrays. They are director-editable and they are stored. */
  const doc = { updated: PAYLOAD + ">", termsTitle: "<script>bad()</script>Terms",
                sections: [{ h: "H", html: "<p>fine</p>" }] };
  const r = sanitizeNoticeBody(JSON.stringify(doc));
  const back = JSON.parse(r.body);
  check("a top-level field cannot carry markup into the store",
    !/</.test(back.updated) && !/</.test(back.termsTitle),
    JSON.stringify({ updated: back.updated, termsTitle: back.termsTitle }));

  /* 4 — and none of that churns the shipped document, which would mint a version for nothing
     every time a director opened the editor and saved without typing. */
  const shipped = JSON.stringify(JSON.parse(fs.readFileSync(path.join(PKG, "repo/modules/legal.json"), "utf8")));
  const rr = sanitizeNoticeBody(shipped);
  check("the document the build ships is unchanged by the sanitizer",
    rr.body === shipped && rr.cleaned === false,
    rr.cleaned ? "cleaned:true — this would mint a revision on every no-op save" : "bytes differ");

  /* 5 — THE CLIENT'S SEAM, EXECUTED. ed() and edb() build every editable heading, note, intro
     and blurb on the site out of director-editable text. They are inside app.js's closure, so
     they are lifted out and RUN here rather than grepped for: asserting a file contains a line
     proves only that the source is the source. */
  console.log("\nWhat the client writes into the page");
  const app = fs.readFileSync(path.join(PKG, "repo/assets/js/app.js"), "utf8");
  const lift = (name) => {
    const at = app.indexOf(`function ${name}(`);
    if (at < 0) return null;
    let d = 0, i = app.indexOf("{", at);
    const start = at;
    for (; i < app.length; i++) {
      if (app[i] === "{") d++;
      else if (app[i] === "}") { d--; if (!d) return app.slice(start, i + 1); }
    }
    return null;
  };
  const parts = ["esc", "tc", "ed", "edb"].map(lift);
  /* The two tables tc() and ed() read. Named individually rather than swept up by a pattern:
     a constant this lift silently missed would throw at call time, which is what happened the
     first time it was written, and a ReferenceError inside a check reads as the check being
     broken rather than as the source having moved. */
  const tcTags = /var TC_TAGS = \{[^}]*\};/.exec(app);
  const tcSmall = /var TC_SMALL = \{[\s\S]*?\};/.exec(app);
  if (parts.some((p) => !p) || !tcTags || !tcSmall) {
    check("ed() and edb() could be lifted out of app.js and run", false,
      "one of esc/tc/ed/edb/TC_TAGS/TC_SMALL was not found — this check can no longer reach what it checks");
  } else {
    const mk = new Function(`${tcSmall[0]}\n${tcTags[0]}\n${parts.join("\n")}\nreturn { ed: ed, edb: edb };`);
    const { ed, edb } = mk();
    const nasty = '<img src=x onerror="alert(1)">';
    const edOut = ed("k:test", nasty, "p");
    const edbOut = edb("k:test", nasty);
    check("ed() escapes a director-editable body by default",
      !/<img/i.test(edOut) && /&lt;img/.test(edOut), edOut);
    check("edb() escapes a director-editable body by default",
      !/<img/i.test(edbOut) && /&lt;img/.test(edbOut), edbOut);
    check("a call site that means markup can still ask for it",
      /<strong>/.test(ed("k:test", "a <strong>word</strong>", "p", "", true)), "the raw opt-out did not pass markup through");
    check("Title Case still decides on the unescaped words",
      ed("k:t", "privacy notice and terms", "h2").includes("Privacy Notice and Terms"),
      ed("k:t", "privacy notice and terms", "h2"));
  }
}

/* ============================================================= HALF TWO — THE REAL ROUTER ==== */
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;
const SUPER = "director@wisc.edu";
const MEMBER = "notice-member@wisc.edu";
const STARTER = fx.DEMO_PASSWORD;
const MEMBER_PW = "notice-Member1";

async function post(jar, action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar.c ? { cookie: jar.c } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar.c = `bsi_sess=${m[1]}`;
  return res.json();
}
const jarFor = () => ({ c: "" });

async function behaviour() {
  const sup = jarFor();
  await post(sup, "bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: STARTER,
                                 name: "Demo Director", tier: "super", replace: true });
  if (!(await post(sup, "login", { username: SUPER, password: STARTER })).ok) {
    check("could sign in as the seeded super admin", false, "the rig refused the sign-in — nothing below ran");
    return;
  }
  if ((await post(sup, "noticeState")).outstanding) await post(sup, "acceptNotice");
  /* CF-5, 21 November 2026 — the bootstrapped super still carries must_change from the
     bootstrap password, and the router gate now holds every non-remedy action until she
     chooses her own. Complete the remedy first, exactly as a real first sign-in would;
     changePassword is on the gate's allowlist, so this is the one call that can run. */
  await post(sup, "changePassword", { current: STARTER, next: STARTER + "-chosen-1" });

  /* ---- 1 · a save cannot store script, and the reply says what it took out ---- */
  console.log("\nSaving the notice");
  const cur0 = await post(sup, "noticeDoc");
  const doc0 = JSON.parse(cur0.body);
  const dirty = JSON.parse(cur0.body);
  dirty.sections = [{ id: "probe-a", tone: "info", h: "Probe", html: PAYLOAD },
                    { id: "probe-b", tone: "info", h: "After", html: NEXT_SECTION }].concat(doc0.sections || []);
  const saved = await post(sup, "adminSaveNotice",
    { body: JSON.stringify(dirty), baseSha256: cur0.sha256, note: "suite_notice" });
  check("the save was accepted", !!saved.ok, saved.error || "");
  check("the stored bytes carry no tag the allow-list refuses",
    !!saved.ok && !/<\s*img/i.test(String(saved.body || "")) && !/onerror/i.test(String(saved.body || "")),
    String(saved.body || "").slice(0, 160));
  check("and the reply names what it removed",
    Array.isArray(saved.stripped) && saved.stripped.includes("img"),
    JSON.stringify(saved.stripped));

  /* ---- 2 · what a signed-out visitor is served ---- */
  const out = jarFor();
  const pub = await post(out, "noticeDoc");
  check("a signed-out visitor is served the clean bytes",
    !!pub.ok && !/<\s*img/i.test(String(pub.body || "")) && !/onerror/i.test(String(pub.body || "")),
    pub.ok ? String(pub.body || "").slice(0, 160) : String(pub.error || ""));

  /* ---- 3 · publishing a new version asks everybody again ---- */
  console.log("\nWhat a version number is allowed to do");
  const mem = jarFor();
  /* Created the way every account on this site is created — by roster upload. There is no
     "add one person" action, and inventing a second way in for a test would be testing a path
     nobody uses. */
  await post(sup, "adminImportPeople", {
    csv: `Email,Name,Permission,Starting password\n${MEMBER},Notice Member,member,${MEMBER_PW}\n`,
    apply: true });
  const memIn = await post(mem, "login", { username: MEMBER, password: MEMBER_PW });
  if (memIn.ok) { if ((await post(mem, "noticeState")).outstanding) await post(mem, "acceptNotice"); }
  const agreedAt = await post(mem, "noticeState");
  const beforeSha = (await post(sup, "noticeDoc")).sha256;
  const beforeVer = (await post(sup, "noticeDoc")).version;

  const d2 = JSON.parse((await post(sup, "noticeDoc")).body);
  d2.sections = [{ id: "probe-a", tone: "info", h: "Probe", html: "<p>materially different</p>" }].concat((d2.sections || []).slice(1));
  const rowsBeforePublish = ((await post(sup, "adminNoticeVersions")).rows || []).length;
  const matSave = await post(sup, "adminPublishNoticeVersion",
    { body: JSON.stringify(d2), baseSha256: beforeSha, note: "published as a new version" });
  /* THE SAVER IS ALSO ASKED AGAIN. A published version makes the director's own session
     outstanding too, and the notice gate then refuses every admin action they make — which is
     correct behaviour and would otherwise make every assertion below fail as a side effect of
     the one above passing. Agreeing here keeps each assertion about its own subject. */
  await post(sup, "acceptNotice");
  const afterMat = await post(sup, "noticeDoc");
  check("publishing as a new version mints a higher version",
    !!matSave.ok && cmp(afterMat.version, beforeVer) > 0,
    `${beforeVer} -> ${afterMat.version}${matSave.ok ? "" : " · " + matSave.error}`);
  check("and it adds exactly one version row",
    ((await post(sup, "adminNoticeVersions")).rows || []).length === rowsBeforePublish + 1,
    "the publish did not add exactly one row");
  check("and it asks a member who had already agreed to agree again",
    memIn.ok && agreedAt.outstanding === false && (await post(mem, "noticeState")).outstanding === true,
    memIn.ok ? "the member was not re-prompted" : "the member account could not sign in");

  /* ---- 4 · an ordinary save does not ---- */
  await post(mem, "acceptNotice");
  const beforeImm = await post(sup, "noticeDoc");
  const d3 = JSON.parse(beforeImm.body);
  d3.sections = [{ ...(d3.sections || [])[0], html: "<p>materially different, with a comma fixed</p>" }]
    .concat((d3.sections || []).slice(1));
  const rowsBeforeSave = ((await post(sup, "adminNoticeVersions")).rows || []).length;
  const immSave = await post(sup, "adminSaveNotice",
    { body: JSON.stringify(d3), baseSha256: beforeImm.sha256, note: "ordinary save" });
  const afterImm = await post(sup, "noticeDoc");
  check("an ordinary save keeps the version it was on",
    !!immSave.ok && afterImm.version === beforeImm.version,
    `${beforeImm.version} -> ${afterImm.version}${immSave.ok ? "" : " · " + immSave.error}`);
  check("and it adds no new version row",
    ((await post(sup, "adminNoticeVersions")).rows || []).length === rowsBeforeSave,
    "the ordinary save added a row");
  check("and it does not re-prompt somebody who has agreed",
    (await post(mem, "noticeState")).outstanding === false, "the member was asked again for a comma");
  /* THE RULING'S COST, ASSERTED RATHER THAN HIDDEN. Until 28 November 2026 this section
     closed by proving the exact words a member agreed to were still retrievable by their
     fingerprint, unchanged — an immaterial save wrote a second row under the same version
     and both texts were kept. The ruling that day ("I only want members to have to accept
     a new version when I explicitly say so") traded that away for the current version:
     the ordinary save edits its row in place, so the version's words ARE the new words and
     the superseded fingerprint resolves to nothing. Superseded VERSIONS are untouched.
     Both halves of the trade are checked, in the open, so the cost is a proved fact of
     this suite rather than a comment somebody has to take on trust. */
  const currentText = await post(sup, "adminNoticeVersion", { sha256: afterImm.sha256 });
  check("an ordinary save replaces the version's words in place — the current fingerprint serves the new words",
    !!currentText.ok && currentText.body === afterImm.body,
    currentText.ok ? "the current version does not serve the words just saved" : String(currentText.error || ""));
  const superseded = await post(sup, "adminNoticeVersion", { sha256: beforeImm.sha256 });
  check("and the superseded words are not kept — the old fingerprint no longer resolves",
    !superseded.ok,
    superseded.ok ? "the superseded revision is still retrievable, so the save was not in place" : "");

  /* ---- 5 · and the number never goes backwards ---- */
  const lowVer = afterImm.version;
  const d4 = JSON.parse(afterImm.body);
  d4.sections = [{ ...(d4.sections || [])[0], html: "<p>a third wording</p>" }].concat((d4.sections || []).slice(1));
  await post(sup, "adminPublishNoticeVersion", { body: JSON.stringify(d4), baseSha256: afterImm.sha256, note: "second published version" });
  await post(sup, "acceptNotice");
  const afterSecond = await post(sup, "noticeDoc");
  check("a second published version is strictly later again, never lower",
    cmp(afterSecond.version, lowVer) > 0, `${lowVer} -> ${afterSecond.version}`);

  /* ---- 6 · A MERGED ACCOUNT KEEPS ITS AGREEMENT. DATA-003, 3 September 2026. ----
   *
   * `acceptanceIndex()` resolves aliases and nothing else did, so somebody who agreed under an
   * address that was later absorbed was held at the notice screen for ever by the router's
   * gate, while the pane the director opened said they had agreed. Two screens, one person,
   * opposite answers.
   *
   * THE GATE IS WHAT IS TESTED, NOT THE PANE. `noticeState` is the pane's question and it was
   * always going to answer from the same reader; the thing that actually stopped the person
   * working is the router refusing every action outside PRE_ACCEPTANCE_OK. So the assertion
   * below calls an ORDINARY action and requires it not to come back with `accept: true`.       */
  console.log("\nA merged account and the notice");
  const OLD = "notice-old@wisc.edu", KEPT = "notice-kept@wisc.edu";
  const OLD_PW = "notice-Old1", KEPT_PW = "notice-Kept1";
  await post(sup, "adminImportPeople", {
    csv: `Email,Name,Permission,Starting password\n${OLD},Old Address,member,${OLD_PW}\n${KEPT},Kept Address,member,${KEPT_PW}\n`,
    apply: true });
  /* The person agrees under the address that is about to be absorbed, and NEVER under the one
     that survives — which is the whole shape of the defect. */
  const oldJar = jarFor();
  const oldIn = await post(oldJar, "login", { username: OLD, password: OLD_PW });
  const oldAccepted = oldIn.ok ? await post(oldJar, "acceptNotice") : { ok: false };
  check("the absorbed address agrees to the notice",
    !!oldAccepted.ok, JSON.stringify(oldAccepted).slice(0, 160));

  const keptJar = jarFor();
  const keptBefore = await post(keptJar, "login", { username: KEPT, password: KEPT_PW });
  check("the surviving address has agreed to nothing yet",
    keptBefore.ok && (await post(keptJar, "noticeState")).outstanding === true,
    JSON.stringify(keptBefore).slice(0, 160));

  const merged = await post(sup, "adminMergePeople", { keep: KEPT, absorb: OLD });
  check("the merge goes through", !!merged.ok, JSON.stringify(merged).slice(0, 200));
  check("and it says it brought the agreement across",
    !!merged.ok && ((merged.moved || {}).acceptances) === 1,
    JSON.stringify((merged || {}).moved || {}));

  /* Sign in FRESH. The session read is where the gate gets its answer, so a session minted
     before the merge would not prove anything about the account. */
  const afterJar = jarFor();
  const afterIn = await post(afterJar, "login", { username: KEPT, password: KEPT_PW });
  /* CF-5, 21 November 2026 — KEPT still carries must_change from her starting password,
     and the must-change gate would now answer before the notice gate below is ever
     reached. She chooses her own password first (changePassword is on that gate's
     allowlist), so the gate this section measures is the notice gate alone. */
  await post(afterJar, "changePassword", { current: KEPT_PW, next: KEPT_PW + "-chosen-1" });
  const gated = await post(afterJar, "shoutouts");
  check("the kept account passes the notice gate after the merge",
    afterIn.ok === true && gated.ok === true && !gated.accept,
    JSON.stringify(gated).slice(0, 200));
  const state = await post(afterJar, "noticeState");
  check("and the member's own screen agrees — nothing is outstanding",
    state.outstanding === false && !!state.accepted,
    JSON.stringify(state).slice(0, 200));
  /* THE CONTRADICTION THIS ITEM IS ABOUT, ASSERTED AS ONE THING. The director's pane reads
     acceptanceIndex(), which has always resolved the alias, so it counted this person as having
     agreed — while the gate refused them. Neither half alone shows that: a check on the pane
     passes before the fix and a check on the gate fails, and it is the two of them DISAGREEING
     that a director cannot act on. */
  const pane = await post(sup, "adminNoticeStatus");
  const paneSaysAgreed = ((pane.acceptedRows) || []).some((r) => String(r.username || "") === KEPT);
  check("the director's pane and the router's gate say the same thing about this account",
    paneSaysAgreed === (gated.ok === true && !gated.accept),
    `the pane says ${paneSaysAgreed ? "agreed" : "not agreed"}, the gate says ${gated.ok ? "let them in" : "agree first"}`);
  /* THE ABSORBED ADDRESS STILL SIGNS IN, and it is the same account — so the same answer. */
  const aliasJar = jarFor();
  const aliasIn = await post(aliasJar, "login", { username: OLD, password: KEPT_PW + "-chosen-1" });
  check("signing in with the absorbed address reaches the same account, still agreed",
    aliasIn.ok === true && (await post(aliasJar, "noticeState")).outstanding === false,
    JSON.stringify(aliasIn).slice(0, 160));
  /* AND THE RECORD OF THE ORIGINAL ACT IS STILL THERE. The table is append-only; the copy is a
     second row, not a move, so the director's file still shows the address it was made under. */
  const csv = await post(sup, "adminNoticeCsv");
  check("the acceptances file still carries the row the absorbed address made",
    !!csv.ok && String(csv.csv || "").indexOf(KEPT) !== -1,
    csv.ok ? `${csv.rows} rows` : String(csv.error || ""));

  /* ---- 7 · THE SPREADSHEET PATH IS AN ORDINARY SAVE TOO (3 December 2026) ----
   *
   * Sections 3–5 prove the on-screen editor's two controls apart: Publish as New Version
   * mints and re-prompts, Save Wording does neither. The wording spreadsheet's Apply used
   * to be a third door: it demanded a `material` answer and routed "material" to the
   * mint, so a bulk upload could ask every member to agree again without anybody pressing
   * the one control that says so. Nicholas closed it on 3 December 2026 — the audit's
   * candidate 11 — and this section is the proof the door is shut: Apply needs no
   * classification, changes the words in place, and a `material: true` smuggled into the
   * body is ignored rather than obeyed.
   *
   * THE LEAF CHANGED IS `updated`, a top-level date: no markup for the tag-set refusal
   * to judge, no commas or quotes for the file's own quoting to hide behind, and the
   * surgery is on the downloaded file itself, so the round trip is the real one. */
  console.log("\nThe wording spreadsheet and the version");
  await post(mem, "acceptNotice");
  const importOnce = async (extra) => {
    const dl = await post(sup, "adminNoticeDocCsv", { docId: "legal" });
    const lines = String(dl.csv || "").replace(/^﻿/, "").split(/\r?\n/);
    const at = lines.findIndex((l) => l.indexOf("top,,updated,") === 0);
    if (at === -1) return { res: { ok: false, error: "the downloaded file has no updated row" }, target: "" };
    const parts = lines[at].split(",");
    const target = parts[parts.length - 1] === "2026-10-12" ? "2026-10-13" : "2026-10-12";
    parts[parts.length - 1] = target;
    lines[at] = parts.join(",");
    const res = await post(sup, "adminNoticeDocImport",
      Object.assign({ docId: "legal", csv: lines.join("\n"), apply: true }, extra || {}));
    return { res, target };
  };
  const storedUpdated = async () => {
    const dl = await post(sup, "adminNoticeDocCsv", { docId: "legal" });
    const line = String(dl.csv || "").replace(/^﻿/, "").split(/\r?\n/)
      .find((l) => l.indexOf("top,,updated,") === 0) || "";
    const parts = line.split(",");
    return parts[parts.length - 1];
  };
  const rowsBeforeImport = ((await post(sup, "adminNoticeVersions")).rows || []).length;
  const verBeforeImport = (await post(sup, "noticeDoc")).version;
  const first = await importOnce();
  const imp1 = first.res;
  check("the spreadsheet applies with no classification answer at all",
    !!imp1.ok, imp1.error || "");
  const landedUpdated = await storedUpdated();
  check("and the uploaded words are the words now stored",
    !!imp1.ok && imp1.appliedCount >= 1 && landedUpdated === first.target,
    `stored updated=${landedUpdated}, uploaded ${first.target}, appliedCount=${imp1.appliedCount}`);
  check("and it mints nothing — the version stays where it was",
    !!imp1.ok && imp1.minted === false &&
      (await post(sup, "noticeDoc")).version === verBeforeImport,
    `${verBeforeImport} -> ${(await post(sup, "noticeDoc")).version}`);
  check("and it adds no version row",
    ((await post(sup, "adminNoticeVersions")).rows || []).length === rowsBeforeImport,
    "the spreadsheet apply added a row");
  check("and a member who has agreed is not asked again for a spreadsheet edit",
    (await post(mem, "noticeState")).outstanding === false,
    "the member was re-prompted by an import");
  const imp2 = (await importOnce({ material: true })).res;
  check("a material answer sent anyway is ignored, not obeyed — still no mint",
    !!imp2.ok && imp2.minted === false &&
      (await post(sup, "noticeDoc")).version === verBeforeImport &&
      ((await post(sup, "adminNoticeVersions")).rows || []).length === rowsBeforeImport,
    imp2.ok ? "material:true minted or moved the version" : String(imp2.error || ""));
}

/* The comparison written out here rather than imported from the file under test: an expectation
   computed by the code under test passes whatever that code does. */
function cmp(a, b) {
  const p = (v, i) => Number((/^(\d+)(?:\.(\d+))?/.exec(String(v || "").trim()) || [])[i] || 0);
  return (p(a, 1) - p(b, 1)) || (p(a, 2) - p(b, 2));
}

/* ================================================================== THE CALIBRATION ========== */
const BREAKS = [
  { name: "the truncated tag is passed through again",
    file: "netlify/lib/sanitize.mjs",
    from: '  s = s.replace(new RegExp(TRUNCATED_SRC), "");',
    to:   '  /* calibration: the truncated tag survives */',
    expect: "a tag with no closing bracket is removed, not passed through" },
  { name: "droppedTags goes back to its own looser expression",
    file: "netlify/lib/sanitize.mjs",
    from: '  const re = new RegExp(TAG_SRC, "g");',
    to:   '  const re = /<\\s*\\/?\\s*([a-zA-Z][a-zA-Z0-9]*)\\b()/g;',
    expect: "the save reply names exactly the tags that were removed" },
  { name: "the top-level fields go back in raw",
    file: "netlify/lib/sanitize.mjs",
    from: '    if (typeof doc[k] === "string") doc[k] = plain(doc[k], Infinity);',
    to:   '    if (false) doc[k] = plain(doc[k], Infinity);',
    expect: "a top-level field cannot carry markup into the store" },
  { name: "ed() interpolates its body raw again",
    file: "repo/assets/js/app.js",
    from: "    if (!raw) body = esc(body);",
    to:   "    if (false) body = esc(body);",
    expect: "ed() escapes a director-editable body by default" },
  { name: "edb() interpolates its body raw again",
    file: "repo/assets/js/app.js",
    from: '  function edb(key, text, raw) { return \'<span data-edit="\' + esc(key) + \'">\' + (raw ? text : esc(text)) + "</span>"; }',
    to:   '  function edb(key, text, raw) { return \'<span data-edit="\' + esc(key) + \'">\' + text + "</span>"; }',
    expect: "edb() escapes a director-editable body by default" },
];

async function calibrate() {
  console.log(`\nCalibration — break each guard, require the named assertion to fail\n${"=".repeat(70)}`);
  let caught = 0;
  for (const b of BREAKS) {
    const p = path.join(PKG, b.file);
    const original = fs.readFileSync(p, "utf8");
    if (original.split(b.from).length - 1 !== 1) {
      console.log(` FAIL  ${b.name} — the anchor is not in ${b.file} exactly once. THIS IS A FINDING: the calibration can no longer reach what it checks.`);
      continue;
    }
    fs.writeFileSync(p, original.replace(b.from, b.to));
    let out = "";
    try {
      out = String(execFileSync(process.execPath, [path.join(PKG, "ops/suite_notice.mjs"), "--units"],
        { encoding: "utf8", env: { ...process.env }, stdio: ["ignore", "pipe", "pipe"] }));
    } catch (e) { out = String((e.stdout || "") + (e.stderr || "")); }
    fs.writeFileSync(p, original);
    const hit = new RegExp("^ FAIL  " + b.expect.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "m").test(out);
    /* UNDER THE RIGHT NAME, not merely red. A check that goes red for a reason it does not name
       sends the next person to the wrong file with confidence. */
    if (hit) caught++;
    console.log(`${hit ? "  ok  " : " MISSED "} ${b.name}  ->  "${b.expect}"`);
  }
  console.log(`\n  ${caught}/${BREAKS.length} caught\n`);
}

/* ===================================================================== RUN ==================== */
if (ARGS.has("--calibrate")) {
  await calibrate();
} else {
  console.log(`\nthe privacy notice: what may be stored, what is served, what a version may do${UNITS_ONLY ? "" : ` — ${SITE}`}\n${"=".repeat(78)}`);
  await units();
  if (!UNITS_ONLY) await behaviour();
  console.log(`\n  ${pass} passed, ${fail} failed\n`);
  if (failed.length) console.log("  failed: " + failed.join(" · ") + "\n");
}
