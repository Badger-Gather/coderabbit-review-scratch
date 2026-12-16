#!/usr/bin/env node
/* ops/suite_exitsurvey.mjs — the exit survey and the graduated / fired statuses (29 November 2026), end to end
 * on an in-memory database, through the same routes the site calls and, for the session checks, through the
 * function's own entry point.
 *
 * What it proves, each against his direction of 29 November 2026:
 *   1 · THE STATUSES END ACCESS. Marking a member graduated ends their sign-in and their live sessions and
 *       remembered devices in the same press, as a suspension does; restoring brings the account back. The
 *       suspend door and the exit door never leave an account both suspended and graduated.
 *   2 · THE GUARDS CAME WITH THE DOOR. A director cannot mark a super admin; the last super admin cannot be
 *       marked out — adminSetActive's rules, asked at adminSetExitStatus too.
 *   3 · SENDING ALWAYS ASKS FIRST. A send with no confirmation, or a confirmation that is not `true`, is
 *       refused and creates nothing — no survey row, no email. The confirmed send makes one link per person,
 *       and the database holds its hash, never the token.
 *   4 · THE EMAIL. A confirmed email send queues one approved exit_survey email to the address on file,
 *       carrying the link, from the sending admin's row; the sender takes it only running as directors@
 *       (version 2 or later, the invitation rule) and only while the survey is still open.
 *   5 · NO ADDRESS ON FILE IS SAID PLAINLY. The email send is refused in words; the link send works.
 *   6 · THE LINK IDENTIFIES ITS PERSON. Opening it names them and shows their survey; an incomplete answer
 *       is refused naming the question; a full one is stored against the member; the link then shows the
 *       submitted state and a second submission is refused.
 *   7 · THE GRADUATING SECTIONS GATE ON THE EXIT KIND. A graduated person's survey holds the training and
 *       spotlight sections; a fired person's does not, and their answer needs none of it.
 *   8 · A RE-SEND REPLACES, AN ANSWER STANDS. A second send kills the first link; a survey already answered
 *       refuses another send for that exit.
 *   9 · READING. The list names every exited person with their survey's state; the view returns one person's
 *       answers under the survey's own labels; the words save, refuse a placeholder the part cannot fill,
 *       and a changed subject is the subject the next email goes under.
 *  10 · ONE COPY. The block between EXITCORE markers in app.js is netlify/lib/exitcore.mjs's, byte for byte,
 *       and the registry's last kind is the survey's.
 *  11 · THE RETREAT TERM FILLS ITSELF IN. The training section's words carry a {retreat} fill-in, not a
 *       fixed date: opened February–July it names that year's August retreat, opened August–December
 *       the next January retreat, opened in January that January's. The not-interested answer carries
 *       the same fill-in, an answer picked under the term shown is accepted — even sent after the
 *       cycle has turned — and an editor may use the fill-in in that line and in no other.
 *  12 · THE LONG BLOCKS ARE BROKEN INTO PARAGRAPHS. The introduction and the training text carry
 *       their paragraph breaks in the coded defaults, the words themselves unchanged; a stored edit
 *       keeps its breaks in those two parts and in no other, and the breaks reach the shape the
 *       page draws.
 *
 *   node ops/suite_exitsurvey.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an in-memory
 * Postgres (BSI_LOCAL_DB); it opens no network connection and sends nothing. Every person here is fictional
 * and at example.org, bar the one account whose username is not an address at all.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { createHash } from "node:crypto";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_exitsurvey: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nThe exit survey — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
const { peopleRoutes: P } = await imp("netlify/actions/people.mjs");
const { exitSurveyRoutes: R, exitClaimable, exitSenderOk } = await imp("netlify/actions/exitsurvey.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { kvSet, kvGet } = await imp("netlify/lib/store.mjs");
const { VOL_SENDER } = await imp("netlify/lib/volcore.mjs");
const { MAIL_KIND_LIST } = await imp("netlify/lib/mailkinds.mjs");

async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { ok: false, error: text }; }
}

const SU = "exit-super@example.org", SU2 = "exit-super-two@example.org", D = "exit-director@example.org";
const G = "exit-grad@example.org", F = "exit-fired@example.org", N = "exit-noaddress", W = "exit-words@example.org";
for (const [u, n, t] of [[SU, "Sue Fictional", "super"], [SU2, "Sky Fictional", "super"], [D, "Dee Fictional", "director"],
  [G, "Gail Fictional", "member"], [F, "Fred Fictional", "member"], [N, "Nia Fictional", "member"], [W, "Wyn Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${n}, ${t}, TRUE, FALSE, '{}'::jsonb)`;
}
const as = (u, t) => ({ u, t, a: t !== "member" });
const sSU = as(SU, "super"), sD = as(D, "director");
const mark = (session, username, kind) => P.adminSetExitStatus.run({ body: { username, kind }, session });
const send = (session, username, extra = {}) => R.adminExitSurveySend.run({ body: { username, ...extra }, session });
const open = (token) => R.exitSurveyOpen.run({ body: { token } });
const submit = (token, answers) => R.exitSurveySubmit.run({ body: { token, answers } });
const tokenOf = (r) => String((r && r.link) || "").split("#t=")[1] || "";
const personOf = async (u) => (await sql`SELECT * FROM people WHERE username = ${u}`)[0];
const surveysOf = async (u) => sql`SELECT * FROM exit_surveys WHERE username = ${u} ORDER BY created_at`;
const FULL = {
  name: "Gail Fictional", email: "gail.after@example.org", iam: "Graduating",
  roles: ["Peer Facilitator", "Coordinator"],
  enjoyed: "The people.", better: "More training.", moment: "The retreat.", supported: "Yes, throughout.",
  responsibilities: "Yes", stayConnected: "Yes", contactFuture: "Yes",
  trainingInterest: "Yes, I am definitely interested. Please tell me more!",
  majors: "Political Science", plans: "Law school", prepared: "Listening well", photo: "Done!", anythingElse: "",
};
const FULL_FIRED = { ...FULL, name: "Fred Fictional" };
delete FULL_FIRED.trainingInterest; delete FULL_FIRED.majors; delete FULL_FIRED.plans;
delete FULL_FIRED.prepared; delete FULL_FIRED.photo;

/* ---------------------------------------------------------------- 1 · the statuses end access */
head("1 · The statuses end access");
const gCookie = `bsi_sess=${await createSession(G, "member")}`;
check("setup: the member's session works before anything", (await post("acceptNotice", {}, gCookie)).ok === true);
await kvSet("rem:suite-exit-g", { u: G });
const m1 = await mark(sD, G, "graduated");
const gRow = await personOf(G);
check("a director marks a member graduated", m1.ok === true && gRow.active === false && gRow.exit_kind === "graduated", J(m1));
check("…and their live sessions ended in the same press",
  (await sql`SELECT 1 FROM sessions WHERE username = ${G}`).length === 0);
check("…and their remembered devices were forgotten",
  (await kvGet("rem:suite-exit-g", null)) === null);
check("…and the old session cookie is refused", (await post("acceptNotice", {}, gCookie)).ok !== true);
const gCookie2 = `bsi_sess=${await createSession(G, "member")}`;
check("…and even a fresh session is refused while they are out", (await post("acceptNotice", {}, gCookie2)).ok !== true);
const m2 = await mark(sD, G, "");
const gRow2 = await personOf(G);
check("restoring brings the account back, the mark cleared", m2.ok === true && gRow2.active === true && gRow2.exit_kind === "", J(m2));
const gCookie3 = `bsi_sess=${await createSession(G, "member")}`;
check("…and they can use the site again", (await post("acceptNotice", {}, gCookie3)).ok === true);
await mark(sD, G, "graduated");
const s1 = await P.adminSetActive.run({ body: { username: G, active: true }, session: sD });
const gRow3 = await personOf(G);
check("the suspend door's reactivate clears the mark too — never both at once",
  s1.ok === true && gRow3.active === true && gRow3.exit_kind === "", J(s1));
await mark(sD, G, "graduated");

/* ---------------------------------------------------------------- 2 · the guards came with the door */
head("2 · The guards came with the door");
const gd1 = await mark(sD, SU, "fired");
check("a director cannot mark a super admin", gd1.ok !== true, J(gd1));
const gd1b = await mark(sSU, SU2, "graduated");
check("…and neither can another super admin — a super admin's status moves only at a web administrator's hand, as at the suspend door",
  gd1b.ok !== true, J(gd1b));
await mark(as(SU2, "super"), SU2, "graduated");
const gd2 = await mark(sSU, SU, "fired");
check("the last super admin cannot be marked out", gd2.ok !== true && /last/i.test(String(gd2.error || "")), J(gd2));
await mark(as(SU2, "super"), SU2, "");
const gd3 = await mark(sD, G, "sideways");
check("a kind that is not graduated, fired or a restore is refused", gd3.ok !== true, J(gd3));

/* ---------------------------------------------------------------- 3 · sending always asks first */
head("3 · Sending always asks first");
const c0 = await send(sD, G, { how: "link" });
check("a send with no confirmation is refused", c0.ok !== true && /confirmation/i.test(String(c0.error || "")), J(c0));
const c0b = await send(sD, G, { how: "link", confirm: "yes" });
check("…and a confirmation that is not `true` is refused", c0b.ok !== true, J(c0b));
check("…and nothing was made: no survey row, no email",
  (await surveysOf(G)).length === 0 && (await sql`SELECT 1 FROM mail_outbox WHERE kind = 'exit_survey'`).length === 0);
const c1 = await send(sD, G, { how: "link", confirm: true });
const tokG = tokenOf(c1);
check("the confirmed send makes the link", c1.ok === true && /^[A-Za-z0-9_-]{43}$/.test(tokG) && c1.emailed === false, J(c1));
const gSurvey = (await surveysOf(G))[0];
check("…and the database holds the token's hash, never the token",
  !!gSurvey && gSurvey.token_hash === createHash("sha256").update("exit-survey:" + tokG).digest("hex") &&
  !String(gSurvey.token_hash).includes(tokG), J(gSurvey && gSurvey.token_hash));
check("…and the row says who it is for, which exit, and that it is still open",
  !!gSurvey && gSurvey.username === G && gSurvey.kind === "graduated" && gSurvey.state === "sent" && gSurvey.how === "link");

/* ---------------------------------------------------------------- 4 · the email */
head("4 · The email");
await mark(sD, F, "fired");
const e1 = await send(sD, F, { how: "email", confirm: true });
const tokF = tokenOf(e1);
check("a confirmed email send answers with the link as well", e1.ok === true && e1.emailed === true && /^[A-Za-z0-9_-]{43}$/.test(tokF), J(e1));
const fSurvey = (await surveysOf(F))[0];
const fMail = (await sql`SELECT * FROM mail_outbox WHERE kind = 'exit_survey'`)[0];
check("…and queues one approved email, to the address on file, on the sender admin's row",
  !!fMail && fMail.state === "approved" && fMail.to_addr === F && fMail.username === D &&
  (fMail.meta || {}).survey === fSurvey.id, J(fMail && { state: fMail.state, to: fMail.to_addr, by: fMail.username }));
check("…and the email carries the person's own link", !!fMail && String(fMail.html).includes(tokF) && String(fMail.body).includes(tokF));
check("the sender takes survey email only running as directors@, version 2 or later",
  exitSenderOk({ account: VOL_SENDER, version: 2 }) === true &&
  exitSenderOk({ account: VOL_SENDER, version: 1 }) === false &&
  exitSenderOk({ account: "someone@example.org", version: 2 }) === false);
check("…and the survey's email is claimable while the survey is open",
  (await exitClaimable(10)).includes(fMail.id));

/* ---------------------------------------------------------------- 5 · no address on file */
head("5 · No address on file is said plainly");
await mark(sD, N, "fired");
const n1 = await send(sD, N, { how: "email", confirm: true });
check("the email send is refused, in plain words", n1.ok !== true && /no email address on file/i.test(String(n1.error || "")), J(n1));
const n2 = await send(sD, N, { how: "link", confirm: true });
check("…and the link send works instead", n2.ok === true && /^[A-Za-z0-9_-]{43}$/.test(tokenOf(n2)), J(n2));

/* ---------------------------------------------------------------- 6 · the link identifies its person */
head("6 · The link identifies its person");
const o1 = await open(tokG);
check("opening the graduated link names its person and shows the survey",
  o1.ok === true && o1.state === "open" && o1.name === "Gail Fictional" && !!o1.survey, J(o1));
const b1 = await submit(tokG, {});
check("an answer with the required questions blank is refused, naming one",
  b1.ok !== true && /needs an answer/i.test(String(b1.error || "")), J(b1));
const b2 = await submit(tokG, { ...FULL, enjoyed: "" });
check("…and one required answer left blank is refused the same way", b2.ok !== true, J(b2));
const b3 = await submit(tokG, { ...FULL, stayConnected: "Maybe" });
check("…and an answer the question does not offer is refused", b3.ok !== true, J(b3));
const d1 = await submit(tokG, FULL);
const gDone = (await surveysOf(G))[0];
check("a full answer is stored against the member, and the row closes",
  d1.ok === true && gDone.state === "submitted" && !!gDone.submitted_at && gDone.answers.enjoyed === "The people.", J(d1));
const o2 = await open(tokG);
check("the link then shows the submitted state", o2.ok === true && o2.state === "submitted", J(o2));
const d2 = await submit(tokG, FULL);
check("…and a second submission is refused", d2.ok !== true && /already/i.test(String(d2.error || "")), J(d2));
const bad = await open("A".repeat(43));
check("a made-up link is refused", bad.ok !== true, J(bad));

/* ---------------------------------------------------------------- 7 · the graduating sections gate */
head("7 · The graduating sections gate on the exit kind");
const oF = await open(tokF);
const fSections = (oF.survey.sections || []).map((s) => s.id);
const gSections = (o1.survey.sections || []).map((s) => s.id);
check("a graduated person's survey holds the training and spotlight sections",
  gSections.includes("training") && gSections.includes("spotlight"), J(gSections));
check("a fired person's holds neither", !fSections.includes("training") && !fSections.includes("spotlight"), J(fSections));
const dF = await submit(tokF, FULL_FIRED);
check("…and the fired person's answer needs none of it", dF.ok === true, J(dF));
check("answering closes the queued email — the sender is handed nothing for it",
  !(await exitClaimable(10)).includes(fMail.id) &&
  (await sql`SELECT state FROM mail_outbox WHERE id = ${fMail.id}`)[0].state === "removed");

/* ---------------------------------------------------------------- 8 · a re-send replaces, an answer stands */
head("8 · A re-send replaces, an answer stands");
const tokN1 = tokenOf(n2);
const n3 = await send(sD, N, { how: "link", confirm: true });
const nRows = await surveysOf(N);
check("a second send replaces the open one", n3.ok === true && nRows.length === 2 &&
  nRows[0].state === "replaced" && nRows[1].state === "sent", J(nRows.map((r) => r.state)));
check("…and the replaced link is dead", (await open(tokN1)).ok !== true);
check("…and the new link opens", (await open(tokenOf(n3))).state === "open");
const g2 = await send(sD, G, { how: "link", confirm: true });
check("a survey already answered refuses another send for that exit",
  g2.ok !== true && /already been answered/i.test(String(g2.error || "")), J(g2));

/* ---------------------------------------------------------------- 9 · reading */
head("9 · Reading");
const list = await R.adminExitSurveys.run({ body: {}, session: sD });
const byUser = Object.fromEntries((list.exits || []).map((x) => [x.username, x]));
check("the list names every exited person with their survey's state",
  list.ok === true && byUser[G].survey.state === "submitted" && byUser[F].survey.state === "submitted" &&
  byUser[N].survey.state === "sent" && byUser[G].kind === "graduated" && byUser[F].kind === "fired", J(list.exits && list.exits.length));
const view = await R.adminExitSurveyView.run({ body: { username: G }, session: sD });
const enjoyed = ((view.answered || {}).answers || []).find((a) => a.key === "enjoyed");
check("the view returns the answers under the survey's own labels",
  view.ok === true && !!enjoyed && enjoyed.text === "The people." && /enjoy/i.test(enjoyed.label), J(enjoyed));
const viewNone = await R.adminExitSurveyView.run({ body: { username: SU }, session: sD });
check("…and a person with no survey is refused plainly", viewNone.ok !== true, J(viewNone));
const wRead = await R.adminExitWords.run({ body: {}, session: sSU });
check("the words read back with their defaults standing behind them", wRead.ok === true && !!wRead.stored, J(wRead));
const wBad = await R.adminExitWords.run({ body: { words: { mailSubject: "For {bogus}" } }, session: sSU });
check("a save with a placeholder the part cannot fill is refused", wBad.ok !== true, J(wBad));
const wSave = await R.adminExitWords.run({ body: { words: { mailSubject: "A New Subject" } }, session: sSU });
check("…and a changed line saves", wSave.ok === true && wSave.stored.mailSubject === "A New Subject", J(wSave));
await mark(sD, W, "graduated");
const wSend = await send(sD, W, { how: "email", confirm: true });
const wMail = (await sql`SELECT * FROM mail_outbox WHERE kind = 'exit_survey' AND to_addr = ${W}`)[0];
check("…and the next email goes under the changed subject",
  wSend.ok === true && !!wMail && wMail.subject === "A New Subject", J(wMail && wMail.subject));
await R.adminExitWords.run({ body: { words: { mailSubject: null } }, session: sSU });

/* ---------------------------------------------------------------- 10 · one copy */
head("10 · One copy");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const cut = (src, a, b) => { const i = src.indexOf(a), j = i === -1 ? -1 : src.indexOf(b, i); return i === -1 || j === -1 ? "" : src.slice(i, j + b.length); };
const dedent = (block, n) => String(block || "").split("\n").map((l) => (l.startsWith(" ".repeat(n)) ? l.slice(n) : l)).join("\n");
const serverBlock = cut(read("netlify/lib/exitcore.mjs"), "/* EXITCORE:START */", "/* EXITCORE:END */");
const twinBlock = cut(read("repo/assets/js/app.js"), "  /* EXITCORE:START */", "  /* EXITCORE:END */");
check("the EXITCORE block in app.js is the server's, character for character",
  !!serverBlock && !!twinBlock && dedent(twinBlock, 2) === serverBlock);
check("the registry's last kind is the exit survey's", MAIL_KIND_LIST[MAIL_KIND_LIST.length - 1] === "exit_survey");

/* ---------------------------------------------------------------- 11 · the retreat term fills itself in */
head("11 · The retreat term fills itself in");
const { exitRetreatTerm, exitSurveyShape: shapeOf, exitCleanAnswers: cleanOf,
  EXIT_WORDS: XW, EXIT_TEXT: XT } = await imp("netlify/lib/exitcore.mjs");
check("the coded default carries the fill-in, not a fixed date",
  XW.trainingInterestLabel.includes("{retreat}") && !/2026|31st/.test(XW.trainingInterestLabel) &&
  (XT.trainingInterestLabel.vars || []).includes("retreat"));
check("opened from February to July, the term is that year's August retreat",
  exitRetreatTerm(new Date(2026, 1, 1)) === "August 2026" && exitRetreatTerm(new Date(2026, 6, 31)) === "August 2026" &&
  exitRetreatTerm(new Date(2027, 4, 10)) === "August 2027");
check("opened from August to December, the term is the next January retreat",
  exitRetreatTerm(new Date(2026, 7, 1)) === "January 2027" && exitRetreatTerm(new Date(2026, 11, 29)) === "January 2027");
check("opened in January, the term is that January's retreat",
  exitRetreatTerm(new Date(2027, 0, 10)) === "January 2027");
const winterDay = new Date(2026, 11, 15), summerDay = new Date(2027, 4, 10);
const trainQ = (sh) => sh.sections.find((s) => s.id === "training").questions[0];
const wShape = shapeOf("graduated", null, winterDay), sShape = shapeOf("graduated", null, summerDay);
check("a winter opening names the January retreat in the words and in the answers alike",
  trainQ(wShape).label.includes("in January 2027.") &&
  trainQ(wShape).options.includes("I am not interested / I will not be in Madison in January 2027."));
check("a summer opening names the August retreat the same way",
  trainQ(sShape).label.includes("in August 2027.") &&
  trainQ(sShape).options.includes("I am not interested / I will not be in Madison in August 2027."));
check("the shape carries the step words the page walks by",
  wShape.backButton === "Back" && wShape.nextButton === "Next" && wShape.stepOf === "Step {step} of {total}" &&
  typeof wShape.stepUnanswered === "string" && wShape.stepUnanswered.length > 0);
const NOT_IN = "I am not interested / I will not be in Madison in January 2027.";
const wAns = cleanOf("graduated", { ...FULL, trainingInterest: NOT_IN }, winterDay);
check("the answer a person picked under the term they were shown is accepted, and kept as it read",
  !!wAns.answers && wAns.answers.trainingInterest === NOT_IN, J(wAns));
const lateAns = cleanOf("graduated", { ...FULL, trainingInterest: NOT_IN }, new Date(2027, 2, 1));
check("…and still accepted when it is sent after the cycle has turned",
  !!lateAns.answers && lateAns.answers.trainingInterest === NOT_IN, J(lateAns));
const bogusAns = cleanOf("graduated", { ...FULL, trainingInterest: "I am not interested / I will not be in Madison in August 1999." }, winterDay);
check("…while a term no cycle offered is refused", bogusAns.problem === "option", J(bogusAns));
const wTerm = await R.adminExitWords.run({ body: { words: { trainingInterestLabel: "The retreat is in {retreat}. Interested?" } }, session: sSU });
check("an editor may use the fill-in in that line", wTerm.ok === true, J(wTerm));
const wTermBad = await R.adminExitWords.run({ body: { words: { nameLabel: "Your Name in {retreat}:" } }, session: sSU });
check("…and may not use it in a line that cannot fill it", wTermBad.ok !== true, J(wTermBad));
await R.adminExitWords.run({ body: { words: { trainingInterestLabel: null } }, session: sSU });

/* ---------------------------------------------------------------- 12 · the long blocks, broken up */
head("12 · The long blocks are broken into paragraphs");
const { exitCleanWords: cleanWordsOf } = await imp("netlify/lib/exitcore.mjs");
const INTRO_AS_ONE = "Thank you for being part of the Badger Supports community. Whether you’re graduating or moving on to a new adventure, the Badger Supports leadership team, our campus partners, and our UHS advisors appreciate the time, effort, and heart you’ve contributed to this student-led initiative. This exit survey helps us reflect, improve, and ensure that transitions are smooth and respectful. It also gives you a space to wrap up your involvement and settle any outstanding responsibilities. Exit surveys are provided to all leaders who have participated for at least one full semester. We genuinely value your perspective. Your honest feedback helps shape a better experience for future leaders, and we look forward to learning from what you share.";
check("the introduction's coded default carries four paragraphs",
  XW.pageIntro.split("\n\n").length === 4, J(XW.pageIntro.split("\n\n").map((p) => p.length)));
check("…and its words are the form's own, the breaks aside",
  XW.pageIntro.replace(/\n+/g, " ") === INTRO_AS_ONE);
const TRAIN_AS_ONE = "GRADUATING ALUMNI ONLY: Badger Supports is hosting a training retreat for incoming staff and volunteers in {retreat}. We are seeking a limited number of alumni to support training and share their peer support experiences. To recognize your time, preparation, and unique insights, a modest honorarium may be provided to eligible alumni. Many different levels of involvement will be welcomed. Please indicate your interest below:";
check("the training text's coded default carries three paragraphs, its lead ending at the first sentence",
  XW.trainingInterestLabel.split("\n\n").length === 3 &&
  XW.trainingInterestLabel.split("\n\n")[0].endsWith("in {retreat}.") &&
  XW.trainingInterestLabel.replace(/\n+/g, " ") === TRAIN_AS_ONE);
check("a stored edit keeps its paragraph breaks in the two paragraph parts",
  cleanWordsOf({ pageIntro: "One short line.\n\nAnother short line." }).pageIntro === "One short line.\n\nAnother short line." &&
  cleanWordsOf({ trainingInterestLabel: "In {retreat}.\n\nInterested?" }).trainingInterestLabel === "In {retreat}.\n\nInterested?",
  J(cleanWordsOf({ pageIntro: "One short line.\n\nAnother short line." })));
check("…while a one-line part still flattens what an editor pastes into it",
  cleanWordsOf({ nameLabel: "Your Full\n\nName:" }).nameLabel === "Your Full Name:");
check("the breaks reach the shape the page draws",
  wShape.intro.includes("\n\n") && trainQ(wShape).label.split("\n\n").length === 3);

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
