#!/usr/bin/env node
/* ops/suite_mailcenter.mjs — THE MAIL CENTER (MAIL-CENTER, 12 November 2026), in-process on an in-memory
 * database, through the same routes the site calls.
 *
 * His words behind it: email activity "is spread into so many different sections"; one section for mail
 * in Admin, organized as Events is organized; in its settings, "turn on and off all of the different
 * emails that go out, and set their cadence"; "one complete place where I can edit all of the email
 * templates". And every email carries an email ID.
 *
 *   1 · SERVER TEXT. A wording saved in the overrides document wins at render time as written,
 *       placeholders or not (ruling, 28 November 2026); unprimed or unsaved, the built-in is the
 *       wording, byte for byte. The Mock's fmtSrvM answers the same.
 *   2 · THE REMINDER FRAME. Both reminder emails are drawn through the standard Connect mail frame —
 *       banner, Baloo 2 heading, red button, Resources band, footer band — with their wording
 *       unchanged, and the Mock's twins draw them byte for byte as the server does.
 *   3 · THE OTHER DRAWINGS AGREE. The report alert, the review-queue alert and the six hiring emails
 *       are drawn the same by both halves (their frames are their own, and are not restyled here).
 *   4 · EVERY EMAIL CARRIES ITS ID. Through the sender's real claim: the stored kinds, the
 *       review-queue alert, a report alert, and both reminders arrive with "Email ID: CM-…" in the
 *       HTML and as the last line of the text, each its own row's ID, and the stored copies carry
 *       none. Switched off, the alert and the reminders are handed nothing. The claim's own source
 *       applies mailWithId to both its branches, which is what the claim-rendered families
 *       (volunteer, invitation, hiring) pass through; their drawings composed with mailWithId the
 *       claim's way carry the ID too, the hiring link email's bare frame included.
 *   5 · ACTIVITY. adminMailActivity lists every kind — hiring, report-alert and reminder rows
 *       included, which the Email Log leaves out — filters by kind, family and state, and finds one
 *       email by its printed ID: a welcome with its words, a hiring email with its words held. The
 *       Mock answers the same on the same rows. MAIL-FLATTEN adds the Held filter: a held email
 *       keeps its state, the hold and the holder's name ride beside it, and both halves answer the
 *       same (the hold itself — adminMailHold, adminMailHoldSet, and what the sender's door does
 *       while it stands — is held to account in ops/suite_mail.mjs, section 11).
 *   6 · PREVIEWS AND SAVED WORDINGS. adminMailPreview draws every kind with its stored words and
 *       fictional facts and queues nothing; a wording saved for a reminder is the wording its
 *       preview — and so its next email — is drawn with. The Mock draws the same subjects.
 *   7 · ONE SETTINGS SYSTEM. The Settings screen's painters save through the families' own
 *       actions; no Mail Center settings action or store exists on either half. Since the
 *       15 November 2026 refresh (one home per kind), four families live on the Settings
 *       screen; Report Alerts and Email Reminders keep their only forms on their own panes,
 *       saving through the same actions, and the Settings screen links to them.
 *
 *   node ops/suite_mailcenter.mjs
 * Prints "N passed, M failed" — the stdout is the result. Opens no network connection and sends
 * nothing. Every person here is fictional and at example.org.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-mc-in-process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_mailcenter: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nThe Mail Center — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet, kvDel } = await imp("netlify/lib/store.mjs");
const T = await imp("netlify/lib/mailtpl.mjs");
const ST = await imp("netlify/lib/srvtext.mjs");
const RA = await imp("netlify/actions/reminders.mjs");
const RP = await imp("netlify/actions/reportalerts.mjs");
const CT = await imp("netlify/actions/content.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const VC = await imp("netlify/lib/volcore.mjs");
const IC = await imp("netlify/lib/invitecore.mjs");
const HL = await imp("netlify/lib/hiring-lifecycle.mjs");

const SU = "mc-super@example.org", M1 = "mc-mina@example.org", M2 = "mc-paul@example.org";
for (const [u, n, t] of [[SU, "Sam Fictional", "super"], [M1, "Mina Fictional", "member"], [M2, "Paul Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
/* Mina's profile is complete, so the sweep can only ever prompt her about goals; Paul's is empty. */
await sql`UPDATE people SET profile = ${JSON.stringify({ bio: "Fictional bio.", publicContact: "mina@example.org" })}::jsonb WHERE username IN (${SU}, ${M1})`;
const sS = { u: SU, t: "super", a: true };
const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: process.env.MAIL_TRANSPORT_KEY, op, account: VC.VOL_SENDER, version: 2, ...extra } });
const act = (body) => mailRoutes.adminMailActivity.run({ body, session: sS });
const prev = (kind) => mailRoutes.adminMailPreview.run({ body: { kind }, session: sS });
const idOfRow = (id) => "Email ID: " + T.mailIdOf(id);

/* The Mock half, cut out of app.js the way the other suites cut it: the three byte-parity library
   blocks, fmt, shownName, the two word-store readers, and the MAIL CENTER block. ovText is stubbed
   with a holder the suite fills, as the editor layer would. */
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const cut = (src, a, b) => {
  const i = src.indexOf(a);
  const j = i === -1 ? -1 : src.indexOf(b, i);
  return i === -1 || j === -1 ? "" : src.slice(i, j + b.length);
};
const dedent = (block, n) => String(block || "").split("\n").map((l) => (l.startsWith(" ".repeat(n)) ? l.slice(n) : l)).join("\n");
const cutFn = (src, a) => { const i = src.indexOf(a), j = i === -1 ? -1 : src.indexOf("\n  }\n", i); return i === -1 || j === -1 ? "" : src.slice(i, j + 4); };
const ovHolder = { text: {} };
const ovTextStub = (k) => (typeof ovHolder.text[k] === "string" ? ovHolder.text[k] : null);
const mockMsg = {
  logEnter: () => ST.fmtSrv("srv:mail:log-enter", "Unable to Find. Enter the Email ID from the bottom of the email."),
  logNone: (id) => ST.fmtSrv("srv:mail:log-none", "Unable to Find. No email has the ID {id}. Emails are kept for twelve months, tests for thirty days.", { id }),
  activity: () => ST.fmtSrv("srv:mail:activity-filter", "Unable to Show. Choose a kind of email and a state from the lists."),
  preview: () => ST.fmtSrv("srv:mail:preview-kind", "Unable to Preview. Choose a kind of email from the list."),
};
const mockSrc = [
  dedent(cut(appSrc, "  /* MAILTPL:START */", "  /* MAILTPL:END */"), 2),
  dedent(cut(appSrc, "  /* MAILKINDS:START */", "  /* MAILKINDS:END */"), 2),
  dedent(cut(appSrc, "  /* VOLCORE:START */", "  /* VOLCORE:END */"), 2),
  dedent(cut(appSrc, "  /* INVITECORE:START */", "  /* INVITECORE:END */"), 2),
  cutFn(appSrc, "  function fmt(key, tpl, vars) {"),
  cutFn(appSrc, "  function nickParts("),
  cutFn(appSrc, "  function shownName("),
  cut(appSrc, "    function mockVolWords(s) {", "}\n"),
  cut(appSrc, "    function mockInvWords(s) {", "}\n"),
  dedent(cut(appSrc, "    /* ---------- MAIL CENTER — the Mock's half", "    /* ---------- MAIL CENTER END ---------- */"), 4),
  "return { fmtSrvM, remRenderGoalM, remRenderProfileM, rptRenderOneM, kbAlertDrawM, hirRenderM, mockMailActivityM, mockMailPreviewM, MC_KINDS_M };",
].join("\n");
let MOCK = null;
try { MOCK = new Function("ovText", "MOCK_MAIL_MSG", mockSrc)(ovTextStub, mockMsg); } catch (e) { console.log("  FAIL the Mock's Mail Center block runs on its own — " + e.message); fail++; }
check("the Mock's Mail Center block is found in app.js and runs",
  !!MOCK && typeof MOCK.mockMailPreviewM === "function" && MOCK.MC_KINDS_M.length === 39); // 39 since the records-request build (6 December 2026): rec_copy and rec_notice joined with the member records requests; 37 since the Connect assembly (29 November 2026): exit_survey joined with the exit survey's automated email; 36 since the Connect assembly (24 November 2026): hir_transition and hir_volunteer joined with the hiring import set, on top of the stages set's 34; 34 since the onboarding port (23 Nov 2026): onb_missing joined with the Leadership Onboarding form's missing-information email; 33 since the hiring applicant build (23 Nov 2026): hir_missed_remind joined with the missed-session reminders; 32 since the event sign-up roster build (16 Nov 2026): ev_roster joined with the contact roster emails; 31 since the second Connect pass (15 Nov 2026): pub_notify joined with the website form notices and pol_alert with the policy freshness flags; 29 before that (prob_alert in the first Connect pass, 15 Nov 2026; passkey_note in pass 4, ev_cancel 14 Nov 2026).

/* ---------------------------------------------------------------- 1 */
head("1 · Server text: a saved wording wins as written, placeholders or not");
const dayWordsOf = (ymd) => { const p = String(ymd).split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString("en-US", { timeZone: T.MAIL_TZ, weekday: "long", month: "long", day: "numeric" }); };
check("unprimed, fmtSrv answers with the built-in",
  ST.fmtSrv("srv:rem:goal-first", "Hello {name},", { name: "Gail" }) === "Hello Gail,");
await kvSet("overrides", { version: 2, text: {
  "srv:rem:goal-item": "Fictional goal: {title}, {when}",
  "srv:rem:goal-link": "Update {where} Goals",
}, links: {}, icons: {}, styles: {}, theme: {} });
await ST.primeSrvText();
check("primed, the saved wording with matching placeholders is the wording",
  ST.fmtSrv("srv:rem:goal-item", "{title}, last updated {when}", { title: "Fictional Goal", when: "Friday, November 20" }) === "Fictional goal: Fictional Goal, Friday, November 20");
check("a saved wording that adds a placeholder is used as written — the unsupplied placeholder stands",
  ST.fmtSrv("srv:rem:goal-link", "Update Your Goals") === "Update {where} Goals");
check("the reminder render itself is drawn with the saved wording",
  RA.remRenderGoal({ name: "Fictional Person", goals: [{ title: "Fictional Goal", ymd: "2026-11-20" }] }).text
    .includes("Fictional goal: Fictional Goal, " + dayWordsOf("2026-11-20")));
/* A save that removes a placeholder must still be the wording sent (ruling, 28 November 2026).
   The store, the cache and the Mock's holder are put back to the wording above afterwards, so
   the sections below draw as they did: goal-item saved, goal-link the built-in's. */
await kvSet("overrides", { version: 2, text: {
  "srv:rem:goal-item": "Fictional goal: {title}",
  "srv:rem:goal-link": "Update {where} Goals",
}, links: {}, icons: {}, styles: {}, theme: {} });
ST.noteSrvTextSaved({ "srv:rem:goal-item": "Fictional goal: {title}", "srv:rem:goal-link": "Update {where} Goals" });
check("a saved wording that drops a placeholder is used — the dropped part is simply not drawn",
  ST.fmtSrv("srv:rem:goal-item", "{title}, last updated {when}", { title: "Fictional Goal", when: "Friday, November 20" }) === "Fictional goal: Fictional Goal");
await kvSet("overrides", { version: 2, text: {
  "srv:rem:goal-item": "Fictional goal: {title}, {when}",
}, links: {}, icons: {}, styles: {}, theme: {} });
ST.noteSrvTextSaved({ "srv:rem:goal-item": "Fictional goal: {title}, {when}" });
ovHolder.text = { "srv:rem:goal-item": "Fictional goal: {title}, {when}", "srv:rem:goal-link": "Update {where} Goals" };
check("the Mock's fmtSrvM answers the same two ways",
  MOCK.fmtSrvM("srv:rem:goal-item", "{title}, last updated {when}", { title: "Fictional Goal", when: "Friday, November 20" }) === "Fictional goal: Fictional Goal, Friday, November 20" &&
  MOCK.fmtSrvM("srv:rem:goal-link", "Update Your Goals") === "Update {where} Goals");
ovHolder.text = { "srv:rem:goal-item": "Fictional goal: {title}" };
check("the Mock's fmtSrvM uses a dropped-placeholder wording the same way",
  MOCK.fmtSrvM("srv:rem:goal-item", "{title}, last updated {when}", { title: "Fictional Goal", when: "Friday, November 20" }) === "Fictional goal: Fictional Goal");
ovHolder.text = { "srv:rem:goal-item": "Fictional goal: {title}, {when}" };

/* ---------------------------------------------------------------- 2 */
head("2 · The reminder frame, and the Mock drawing it the same");
const goalIn = { name: "Fictional Person", goals: [{ title: "Older Fictional Goal", ymd: "2026-11-10" }, { title: "Fictional Goal", ymd: "2026-11-20" }] };
const gS = RA.remRenderGoal(goalIn), gM = MOCK.remRenderGoalM(goalIn);
check("the goal reminder is the server's drawing in both halves, byte for byte",
  gS.subject === gM.subject && gS.html === gM.html && gS.text === gM.text,
  J({ s: gS.html.length, m: gM.html.length }));
const profIn = { labels: ["Bio", "Public contact"] };
const pS = RA.remRenderProfile(profIn), pM = MOCK.remRenderProfileM(profIn);
check("the profile reminder likewise", pS.subject === pM.subject && pS.html === pM.html && pS.text === pM.text);
check("the frame is the standard one: banner, Baloo 2 heading, red button, Resources band, footer band",
  gS.html.includes("/assets/email/") && gS.html.includes("Baloo 2") && gS.html.includes("&#8250;") &&
  gS.html.includes("Crisis Lifeline") && gS.html.includes("333 East Campus Mall, Office 38"));
check("the bare private frame is gone", !gS.html.includes("max-width:560px") && !pS.html.includes("max-width:560px"));
check("the wording is the owner's and in its order: greeting, reminder, list line, each goal (the saved Each Goal wording), button, account-settings line, footer sentence",
  gS.text.indexOf("Hello Fictional Person,") !== -1 &&
  gS.text.indexOf("This is a friendly reminder to update your goals on Badger Supports Connect.") > gS.text.indexOf("Hello Fictional Person,") &&
  gS.text.indexOf("Here are your goals, and when they were last updated.") > gS.text.indexOf("This is a friendly reminder") &&
  gS.text.indexOf("Fictional goal: Older Fictional Goal,") > gS.text.indexOf("Here are your goals") &&
  gS.text.indexOf("Fictional goal: Fictional Goal,") > gS.text.indexOf("Fictional goal: Older Fictional Goal,") &&
  gS.text.indexOf("Update Your Goals: https://home.badgersupports.org/#/training") > gS.text.indexOf("Fictional goal: Fictional Goal,") &&
  gS.text.indexOf("Account Settings: https://home.badgersupports.org/#/account") > gS.text.indexOf("Update Your Goals:") &&
  gS.text.indexOf("You are receiving this notification because you have goals on Badger Supports Connect.") > gS.text.indexOf("Account Settings:"));
check("the text half carries the frame's tail: Resources, then the organisation's lines",
  gS.text.includes("RESOURCES") && gS.text.trimEnd().endsWith("hello@badgersupports.org"));
ovHolder.text = {};
ST.noteSrvTextSaved({});
const gS2 = RA.remRenderGoal(goalIn), gM2 = MOCK.remRenderGoalM(goalIn);
check("with nothing saved, both halves draw the built-in wording, still byte for byte",
  gS2.text.includes("Hello Fictional Person,") && gS2.text.includes("Older Fictional Goal, last updated " + dayWordsOf("2026-11-10")) &&
  gS2.text.includes("Fictional Goal, last updated " + dayWordsOf("2026-11-20")) && gS2.html === gM2.html && gS2.text === gM2.text);

/* ---------------------------------------------------------------- 3 */
head("3 · The other drawings agree across the halves");
const rS = RP.rptRenderOne("resource", "", "Fictional Resource"), rM = MOCK.rptRenderOneM("resource", "", "Fictional Resource");
check("the report alert: same subject, HTML and text",
  rS.subject === rM.subject && rS.html === rM.html && rS.text === rM.text, J({ s: rS.subject, m: rM.subject }));
const kbCounts = { total: 3, byKind: { changed: 2, new: 1 } };
const kS = CT.kbAlertSample(), kM = MOCK.kbAlertDrawM(kbCounts);
check("the review-queue alert: the queued composition and the preview are one drawing, in both halves",
  kS.subject === kM.subject && kS.html === kM.html && kS.text === kM.text, J({ s: kS.subject, m: kM.subject }));
const sampleApp = { answers: { name: "Fictional Applicant", email: "fictional@example.org" },
  form_title: "Fictional Application", ref: "APP-000000", cycle_label: "Fictional Cycle" };
const sampleEvent = { name: "Fictional Training Session", date: "2026-12-05", start: "10:00", end: "12:00", where: "Fictional Room" };
const sampleLink = T.MAIL_SITE + "/application-status.html#t=" + "A".repeat(43);
let hirSame = true, hirDetail = "";
for (const k of HL.HIRING_MAIL_KINDS) {
  const a = HL.renderHiringMail(k, HL.HIRING_SETTINGS_DEFAULTS, sampleApp, { link: sampleLink, event: sampleEvent });
  const b = MOCK.hirRenderM(k);
  if (a.subject !== b.subject || a.html !== b.html || a.text !== b.text) { hirSame = false; hirDetail = k + ": " + J({ s: a.subject, m: b.subject }); }
}
check("the six hiring emails: same subject, HTML and text, drawn with the default cycle words", hirSame, hirDetail);

/* ---------------------------------------------------------------- 4 */
head("4 · Every email carries its ID, through the sender's door");
const mailSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/mail.mjs"), "utf8");
check("the claim applies mailWithId to the claim-drawn copy and to the stored copy alike, in one line",
  mailSrc.includes("const w = v ? mailWithId(v.html, v.body, r.id) : mailWithId(r.html, r.body, r.id);"),
  "");
const seedRow = async (row) => {
  await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                                     meta, dedupe_key, reply_to, from_name, subject, html, body)
            VALUES (${row.id}, ${row.kind}, ${row.username || SU}, ${row.to || SU}, ${row.state || "approved"}, ${SU}, ${SU}, NOW(),
                    NOW() - INTERVAL '1 minute', ${JSON.stringify(row.meta || {})}::jsonb, ${row.key || null},
                    ${VC.VOL_SENDER}, ${VC.VOL_FROM_NAME}, ${row.subject || ""}, ${row.html || ""}, ${row.body || ""})`;
};
const claimedById = async () => {
  const c = await door("claim", { max: 25 });
  const out = new Map();
  for (const e of c.emails || []) out.set(e.id, e);
  return out;
};
const carriesId = (e) => !!e && e.html.includes(idOfRow(e.id)) && (e.body || "").trimEnd().endsWith(idOfRow(e.id));
/* the stored kinds */
for (const [id, kind] of [["m-aaaa00000001", "welcome"], ["m-aaaa00000002", "announce"], ["m-aaaa00000003", "test"]]) {
  await seedRow({ id, kind, to: M1, subject: "Fictional " + kind, html: "<p>Fictional stored email.</p>", body: "Fictional stored email." });
}
let got = await claimedById();
check("a stored welcome, announcement and test each arrive carrying their own ID, in HTML and text",
  ["m-aaaa00000001", "m-aaaa00000002", "m-aaaa00000003"].every((id) => carriesId(got.get(id))), J([...got.keys()]));
const storedAfter = await sql`SELECT html, body FROM mail_outbox WHERE id = 'm-aaaa00000001'`;
check("the stored copy carries none — the ID lives only in the copy that goes",
  !storedAfter[0].html.includes("Email ID") && !storedAfter[0].body.includes("Email ID"));
/* the review-queue alert, on then off */
await kvSet("kb_freshness", { alertsOn: true, alertRecipient: "kb-one@example.org", alertDirector: "kb-two@example.org", updatedBy: SU });
await seedRow({ id: "m-bbbb00000001", kind: "kb_alert", to: "kb-one@example.org", subject: "KnowledgeBase review: 1 findings waiting", html: "<p>One finding.</p>", body: "One finding." });
got = await claimedById();
check("the review-queue alert arrives carrying its ID", carriesId(got.get("m-bbbb00000001")), J([...got.keys()]));
await kvSet("kb_freshness", { alertsOn: false, alertRecipient: "kb-one@example.org", alertDirector: "kb-two@example.org", updatedBy: SU });
await seedRow({ id: "m-bbbb00000002", kind: "kb_alert", to: "kb-one@example.org", subject: "KnowledgeBase review: 1 findings waiting", html: "<p>One finding.</p>", body: "One finding." });
got = await claimedById();
check("switched off, the next alert is handed nothing", !got.has("m-bbbb00000002"));
/* a report alert, on then off */
await kvSet(RP.RPT_KEY, { on: true, recipient: "rpt-one@example.org", director: "rpt-two@example.org",
  categories: { resource: true, website: true, issue: true }, timing: "now", hour: 8, version: 1 });
await seedRow({ id: "m-cccc00000001", kind: "rpt_alert", to: "rpt-one@example.org", subject: "New on Connect: Resource suggestion from a member", html: rS.html, body: rS.text });
got = await claimedById();
check("a report alert arrives carrying its ID", carriesId(got.get("m-cccc00000001")), J([...got.keys()]));
await kvSet(RP.RPT_KEY, { on: false, recipient: "rpt-one@example.org", director: "rpt-two@example.org",
  categories: { resource: true, website: true, issue: true }, timing: "now", hour: 8, version: 2 });
await seedRow({ id: "m-cccc00000002", kind: "rpt_alert", to: "rpt-one@example.org", subject: "New on Connect: Resource suggestion from a member", html: rS.html, body: rS.text });
got = await claimedById();
check("switched off, the next report alert is handed nothing", !got.has("m-cccc00000002"));
/* both reminders, queued by the sweep itself */
await kvSet("goals_settings", { visible: true, levels: [], add: [M1], drop: [] });
await kvSet("public_profile_settings", { required: ["bio", "contact"], version: 1 });
const t0 = Date.now(), DAY = 86400000;
const startedDay = VC.volLocal(new Date(t0 - 40 * DAY).toISOString()).date, dueDay = VC.volAddDays(VC.volLocal(new Date(t0).toISOString()).date, 30);
await sql`INSERT INTO goals (id, username, title, info, dir, due, started, set_by, pct, state, created_at)
          VALUES ('g-mc-1', ${M1}, 'Fictional Goal Alpha', '', '', ${dueDay}::date, ${startedDay}::date, 'Director Fictional', 10, 'active',
                  ${new Date(t0 - 40 * DAY).toISOString()}::timestamptz)`;
await kvSet(RA.REM_KEY, { on: true, categories: { goals: true, events: true, profile: true }, goalDays: 14, profileDays: 14, version: 1 });
got = await claimedById();
const remEmails = [...got.values()].filter((e) => e.subject === "Reminder to Update your Goals on Connect" || e.subject === "Complete your Badger Supports website profile");
check("the sweep's reminders arrive carrying their IDs — and drawn in the standard frame",
  remEmails.length === 2 && remEmails.every(carriesId) && remEmails.every((e) => e.html.includes("/assets/email/")),
  J(remEmails.map((e) => e.subject + " -> " + e.to)));
await kvDel(RA.REM_KEY);
await seedRow({ id: "m-dddd00000001", kind: "rem_goal", username: M1, to: M1, subject: "Reminder to Update your Goals on Connect", html: gS2.html, body: gS2.text });
got = await claimedById();
check("with no settings row saved — reminders never switched on — a waiting reminder is handed nothing",
  !got.has("m-dddd00000001"));
/* the claim-drawn families, composed the claim's way */
const famDraws = [
  ["vol_confirm", VC.volMailRender("vol_confirm", VC.volSample("vol_confirm", VC.volLocal(new Date().toISOString()).date, { name: "Fictional Member", address: "fictional@example.org" }, "self"), {})],
  ["inv_invite", IC.invMailRender("inv_invite", IC.invSample("inv_invite", { name: "Fictional Member", address: "fictional@example.org" }, Date.now()), {})],
  ["hir_receipt", HL.renderHiringMail("hir_receipt", HL.HIRING_SETTINGS_DEFAULTS, sampleApp, { link: sampleLink, event: sampleEvent })],
  ["hir_access", HL.renderHiringMail("hir_access", HL.HIRING_SETTINGS_DEFAULTS, sampleApp, { link: sampleLink, event: sampleEvent })],
];
let famOk = true, famDetail = "";
for (const [kind, drawn] of famDraws) {
  const w = T.mailWithId(drawn.html, drawn.text, "m-eeee00000001");
  if (!(w.html.includes(idOfRow("m-eeee00000001")) && w.body.trimEnd().endsWith(idOfRow("m-eeee00000001")))) { famOk = false; famDetail = kind; }
}
check("a volunteer, invitation and hiring drawing, composed with mailWithId as the claim composes it, carries the ID in both halves — the frameless hiring link email included",
  famOk, famDetail);

/* ---------------------------------------------------------------- 5 */
head("5 · Activity: the whole outbox in one view");
await sql`DELETE FROM mail_outbox`;
const actRows = [
  { id: "m-111100000001", kind: "hir_receipt", to: "app-one@example.org", state: "sent", subject: "Your Badger Supports application was received", at: "2026-11-01T10:00:00.000Z", html: "<p>Receipt words.</p>", body: "Receipt words." },
  { id: "m-111100000002", kind: "hir_accept", to: "app-two@example.org", state: "failed", subject: "Your Badger Supports application", at: "2026-11-02T10:00:00.000Z", html: "<p>Accepted words.</p>", body: "Accepted words." },
  { id: "m-111100000003", kind: "vol_confirm", to: M1, state: "sent", subject: "You're signed up", at: "2026-11-03T10:00:00.000Z", html: "<p>Volunteer words.</p>", body: "Volunteer words." },
  { id: "m-111100000004", kind: "rem_profile", username: M2, to: M2, state: "approved", subject: "Complete your public profile on Connect", at: "2026-11-04T10:00:00.000Z", html: "<p>Reminder words.</p>", body: "Reminder words." },
  { id: "m-111100000005", kind: "welcome", to: M1, state: "sent", subject: "Welcome to Badger Supports Connect", at: "2026-11-05T10:00:00.000Z", html: "<p>Welcome words.</p>", body: "Welcome words." },
];
for (const r0 of actRows) {
  await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after, created_at,
                                     meta, dedupe_key, reply_to, from_name, subject, html, body)
            VALUES (${r0.id}, ${r0.kind}, ${r0.username || SU}, ${r0.to}, ${r0.state}, ${SU}, ${SU}, NOW(), NULL,
                    ${r0.at}::timestamptz, '{}'::jsonb, NULL, ${VC.VOL_SENDER}, ${VC.VOL_FROM_NAME}, ${r0.subject}, ${r0.html}, ${r0.body})`;
}
let a = await act({});
check("the unfiltered list holds every kind, the hiring and reminder rows included",
  a.ok && a.total === 5 && a.emails.length === 5, J(a));
check("the unfiltered list is the recent mail first: newest row first, on one short Activity page",
  a.ok && a.page === 25 && a.emails[0].id === "m-111100000005" && a.emails[4].id === "m-111100000001", J(a));
a = await act({ kind: "hir_" });
check("a family filter holds just its family", a.ok && a.total === 2 && a.emails.every((e) => e.kind.startsWith("hir_")), J(a));
a = await act({ state: "failed" });
check("a state filter holds just that state", a.ok && a.total === 1 && a.emails[0].kind === "hir_accept", J(a));
a = await act({ find: "Email ID: " + T.mailIdOf("m-111100000005") });
check("find by the printed ID answers the welcome, with its words",
  a.ok && a.email.kind === "welcome" && a.email.body === "Welcome words." && a.email.wordsHeld === false, J(a));
a = await act({ find: "Email ID: " + T.mailIdOf("m-111100000001") });
check("find answers a hiring email's facts with its words held",
  a.ok && a.email.kind === "hir_receipt" && a.email.wordsHeld === true && a.email.html === "" && a.email.code === T.mailIdOf("m-111100000001"), J(a));
a = await act({ kind: "bogus" });
check("a kind that is not a kind is refused in words", !a.ok && /Unable to Show/.test(a.error || ""), J(a));
const mockStore = {
  users: { [SU]: { name: "Sam Fictional" }, [M1]: { name: "Mina Fictional" }, [M2]: { name: "Paul Fictional" } },
  mailOutbox: actRows.map((r0) => ({ id: r0.id, kind: r0.kind, username: r0.username || SU, to_addr: r0.to, state: r0.state,
    subject: r0.subject, html: r0.html, body: r0.body, tries: 0, error: "", created_at: r0.at, send_after: null, sent_at: null })),
};
const sList = await act({ kind: "hir_" });
const mList = MOCK.mockMailActivityM(mockStore, { kind: "hir_" });
check("the Mock's activity answers the server's on the same rows",
  JSON.stringify(sList.emails) === JSON.stringify(mList.emails), J({ s: sList.emails, m: mList.emails }));
const sFind = await act({ find: "Email ID: " + T.mailIdOf("m-111100000001") });
const mFind = MOCK.mockMailActivityM(mockStore, { find: "Email ID: " + T.mailIdOf("m-111100000001") });
check("…and on a find, the hiring words held the same way",
  JSON.stringify(sFind.email) === JSON.stringify(mFind.email), J({ s: sFind.email, m: mFind.email }));
const sAll = await act({});
const mAll = MOCK.mockMailActivityM(mockStore, {});
check("…and the Mock's unfiltered Activity page is the server's: same page size, same newest-first rows",
  sAll.page === 25 && mAll.page === 25 && JSON.stringify(sAll.emails) === JSON.stringify(mAll.emails),
  J({ s: sAll.page, m: mAll.page }));
/* MAIL-FLATTEN: the held row — the approved reminder, held by the super — under the Held filter,
   which is a filter of its own: the row keeps its state, and the hold rides beside it. */
await sql`UPDATE mail_outbox SET held_at = '2026-11-06T10:00:00.000Z'::timestamptz, held_by = ${SU} WHERE id = 'm-111100000004'`;
mockStore.mailOutbox.forEach((x) => { if (x.id === "m-111100000004") { x.held_at = "2026-11-06T10:00:00.000Z"; x.held_by = SU; } });
const sHeld = await act({ state: "held" });
const mHeld = MOCK.mockMailActivityM(mockStore, { state: "held" });
check("…and the Held filter answers the same on both halves: the held row, its state kept, its holder named",
  sHeld.ok && sHeld.total === 1 && sHeld.emails[0].state === "approved" && sHeld.emails[0].heldByName === "Sam Fictional" &&
  JSON.stringify(sHeld.emails) === JSON.stringify(mHeld.emails), J({ s: sHeld.emails, m: mHeld.emails }));

/* ---------------------------------------------------------------- 6 */
head("6 · Previews: every kind drawn, a saved wording reflected");
await ST.primeSrvText();
let prevOk = true, prevDetail = "";
for (const kind of ["welcome", "announce", "test", "vol_confirm", "vol_change", "vol_cancel", "vol_remind", "vol_message",
                    "inv_invite", "inv_remind", "hir_receipt", "hir_accept", "hir_reject", "hir_access", "hir_training",
                    "hir_training_remind", "rpt_alert", "rem_goal", "rem_profile", "kb_alert",
                    "proj_assign", "proj_due", "proj_overdue", "proj_review", "proj_request", "proj_decision"]) {
  const r = await prev(kind);
  if (!r.ok || !r.subject || !r.html || !r.text) { prevOk = false; prevDetail = kind + ": " + J(r); }
}
check("every kind previews: a subject, an HTML drawing and a text drawing", prevOk, prevDetail);
const outboxCount = (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n;
check("the previews queued nothing", outboxCount === 5, String(outboxCount));
const rp = await prev("rem_goal");
check("the goal reminder's preview is drawn in the standard frame",
  rp.ok && rp.html.includes("/assets/email/") && rp.html.includes("333 East Campus Mall, Office 38"), J(rp.subject));
ST.noteSrvTextSaved({ "srv:rem:goal-first": "Hello {name}, a fictional greeting." });
const rp2 = await prev("rem_goal");
check("a wording saved for it is the wording its preview is drawn with",
  rp2.ok && rp2.text.includes("Hello Fictional Member, a fictional greeting."), J(rp2.text && rp2.text.slice(0, 120)));
ST.noteSrvTextSaved({});
const hirPrev = await prev("hir_receipt");
check("S4/F3: a hiring preview flags itself as the defaults a new cycle starts with",
  hirPrev.ok && hirPrev.defaultsOnly === true, J(hirPrev).slice(0, 160));
check("S4/F3: …and no other family's preview carries the flag",
  rp.defaultsOnly === undefined && (await prev("welcome")).defaultsOnly === undefined);
const badPrev = await prev("bogus");
check("a kind that is not a kind is refused in words", !badPrev.ok && /Unable to Preview/.test(badPrev.error || ""), J(badPrev));
const mockStore2 = { users: {}, mailSettings: {}, volWords: null, inviteWords: null };
let subjOk = true, subjDetail = "";
for (const kind of ["welcome", "test", "inv_invite", "inv_remind", "hir_receipt", "hir_accept", "hir_reject", "hir_access",
                    "hir_training", "hir_training_remind", "rpt_alert", "rem_profile", "kb_alert",
                    "proj_assign", "proj_due", "proj_overdue", "proj_review", "proj_request", "proj_decision"]) {
  const sPrev = await prev(kind);
  const mPrev = MOCK.mockMailPreviewM(mockStore2, kind);
  if (!sPrev.ok || sPrev.subject !== mPrev.subject) { subjOk = false; subjDetail = kind + ": " + J({ s: sPrev.subject, m: mPrev.subject }); }
}
check("the Mock previews the same subjects for the kinds whose facts are fixed", subjOk, subjDetail);

/* ---------------------------------------------------------------- 7 */
head("7 · One settings system, and it is the families' own");
const painters = appSrc.slice(appSrc.indexOf("/* ==================== ADMIN › MAIL CENTER"), appSrc.indexOf("/* ==================== ADMIN › SIGN-IN SETTINGS"));
const settingsPane = appSrc.slice(appSrc.indexOf("function adminMailSettingsPane"), appSrc.indexOf("/* ---------- Email Templates"));
check("the Settings screen saves through the families' own actions — the four that live there",
  ["adminMailSettings", "adminVolSettings", "adminInviteSettings", "adminKbSaveSettings"]
    .every((a2) => settingsPane.includes('api("' + a2 + '"')), "");
check("…and carries no second form for Report Alerts or Email Reminders — one home per kind (15 November 2026)",
  !settingsPane.includes('api("adminSaveReportAlerts"') && !settingsPane.includes('api("adminSaveReminders"'), "");
check("those two kinds save on their own panes, through the same actions as before",
  appSrc.includes('api("adminSaveReportAlerts"') && appSrc.includes('api("adminSaveReminders"'), "");
check("no Mail Center settings action or store exists on either half",
  !/adminMailCenter/.test(appSrc) && !/adminMailCenter|mail_center_settings/.test(mailSrc), "");
check("the Templates screen saves the srv: kinds through the overrides document",
  painters.includes('api("adminSaveOverrides"'), "");
check("the Settings screen renders one setting per row, with a word-and-colour status chip on its switches and sending states",
  painters.includes('class="mc-setting-rows"') && painters.includes("data-mc-status-src") && painters.includes("app:mc:status-paused"), "");
check("the Templates screen renders its fields as full-width editor rows, not inline Admin pairs",
  painters.includes('class="mc-field-row"') && painters.includes('class="mc-template-editor"'), "");

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
