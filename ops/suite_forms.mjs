/* suite_forms.mjs — WEBSITE FORMS AND APPLICATIONS (APPLICATION-FORMS-24OCT, 24 October 2026). In-process, no network.
 *
 * Every person below is fictional, at example.org. What it proves, through the real function and the real database:
 *   1. The lock: without the public site's keys a signed call answers exactly like an unknown action; with them, an
 *      unsigned call or one signed with the wrong secret does too.
 *   2. The hand-over: each of four forms is stored once; a retry is told "already" and the first delivery's kept files;
 *      a column ending __other, an unknown answer, an option that is not an id, a file over 3 MB, a checksum that is
 *      not 64 hex and a file the form may not carry are each dropped on their own and the answer kept; a bad ref, form
 *      or time answers badAnswer.
 *   3. The file pieces: six sent out of order make one file byte for byte, a repeated piece stores nothing new and is
 *      answered the same way, `wanted` is listed, a whole file opens; a changed count, a wrong SHA-256 and a file that
 *      is not a PDF are thrown away with `restart`; an unlisted file and a malformed piece are refused.
 *   4. Who reads: a plain director gets no hiring form and is told an application is not here; Executive, the
 *      `applications` grant and a super admin read it; a member never does, even holding the grant; a confidential
 *      column appears only on the opened answer; opening a file is logged like an export and names no file.
 *   5. Approve: Executive and a super admin approve a staff or volunteer application into a Member's invitation; a
 *      letter, a workshop request and a plain director are refused; Staff or Volunteer must be chosen; a volunteer
 *      stays Volunteer; the invitation the person opens is filled in from what they sent. Directorate is offered from
 *      the ranking's ids, never its words, and only for a staff application approved as Staff; the invitation takes
 *      name, email, pronouns and phone and no other answer, and no confidential column reaches it or the person's page.
 *   6. Letters: a letter carries one PDF, under `letter`, and drops a résumé and a second letter; a letter is suggested for the application naming its applicant, put with it, put twice counts once,
 *      taken off; an unknown letter or application is refused, and a plain director is told it is not here.
 *   7. Statuses: each form's own statuses, the email list's five included; a stale save is refused; a note is kept
 *      and the log says only "(a note)".
 *   8. Permissions: version 0 is the defaults and a director may read but not change them; a hiring
 *      form ticked for directors, a member given a form's answers, a malformed list and an out-of-date version are
 *      refused; version 1 is saved with its history, and a plain director then works by what it says.
 *   9. The Mock is the server: one script runs through both, compared step by step, and a planted word is caught.
 *  10. What Change History keeps: every call in sections 4 to 8 is recorded as the router records it, and no row holds an
 *      applicant's answer, a file's name, the confidential column or a director's note; an applicant's address is only
 *      ever the target of an approval. Change History is read by every director (XSEC-4 Build 3).
 *  11. The default owner (HIRING-DEFAULT-OWNER, section 5c and the section 9 script): empty leaves a new hiring
 *      answer Unassigned; a set default files new answers to that person and never changes an existing one;
 *      a default who can no longer read the form is not applied, and the setting shows why; changing or
 *      clearing it affects only answers that arrive afterwards.
 *  12. Test accounts' answers (section 12, run after section 10 because its calls are recorded too): kept out of
 *      Website Forms by default — the list, its counts, an open and a file open — shown marked test with the
 *      "Include test accounts" option on, and every write on one refused either way.
 *
 * Calibrated on 24 and 25 October 2026 against twenty-eight deliberate breaks, eight in the Mock, nineteen on the
 * server and one in this file's own recorder, one at a time; it caught each. A break is counted only once it is shown
 * to change what the code writes: one planted on a column its handler never reads wrote nothing, and was replaced.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
delete process.env.PUBLIC_SITE_SERVICE_KEYS;
delete process.env.SPILL_SERVICE_KEYS;
import fs from "node:fs"; import path from "node:path"; import url from "node:url"; import crypto from "node:crypto";
const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_forms: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nWebsite forms and applications — in-process, no network\n${"=".repeat(70)}`);

const { sql, trackWrites, writesSeen } = await imp("netlify/lib/db.mjs");
const editlog = await imp("netlify/lib/editlog.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.handler || api.default;
const { publicSiteRoutes: R, HIRING_FORMS, scopesFrom } = await imp("netlify/actions/publicsite.mjs");
const { peopleRoutes: PE } = await imp("netlify/actions/people.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { inviteRoutes: IR } = await imp("netlify/actions/invites.mjs");
const { hiringRoutes: HR } = await imp("netlify/actions/hiring.mjs");
const { invFromApplication } = await imp("netlify/lib/invitecore.mjs");
const { shownName } = await imp("netlify/lib/store.mjs");
const { FIELDS } = await imp("netlify/lib/fields.mjs");
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const KEY_ID = "suite-forms", SECRET = "suite-forms-key-not-a-secret-anywhere-0000001";
const hmac = (secret, s) => crypto.createHmac("sha256", secret).update(s).digest("base64url");
const nonce = () => crypto.randomBytes(16).toString("base64url");
async function call(action, body = {}, o = {}) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000));
  const n = nonce(), pre = "x-public-";
  const headers = { "content-type": "application/json" };
  if (!o.unsigned) { headers[pre + "key-id"] = KEY_ID; headers[pre + "timestamp"] = ts; headers[pre + "nonce"] = n;
    headers[pre + "signature"] = hmac(o.secret || SECRET, signatureBase(ts, n, "POST", "/api", raw)); }
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers, body: raw }), {});
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, text, json };
}
const UNK = await call("noSuchActionAnywhere", {}, { unsigned: true });
const isUnknown = (r) => r.status === UNK.status && r.text === UNK.text;
/* EVERY CALL IS RECORDED AS THE ROUTER RECORDS IT (XSEC-4 Build 3; netlify/functions/api.mjs): inside trackWrites, a row
   for a write seen, a refusal the handler asked to have recorded or an export, one row per item for `_logs`. Section 10
   reads the table back. The replies are untouched. */
const drove = new Set();
const logged = (a, body, session, fn) => trackWrites(async () => {
  const res = await fn();
  if (res && res.ok && res._log) drove.add(a);
  const refused = !!(res && res._log && res._log.refused), exported = !!(res && res.ok && res._log && res._log.export);
  const many = res && res.ok && Array.isArray(res._logs) ? res._logs : null;
  if (session && (many ? writesSeen() : res && ((res.ok && writesSeen()) || refused || exported))) {
    const who = (await sql`SELECT name, tier FROM people WHERE username = ${session.u}`)[0] || {};
    for (const e of many || [{ result: res, force: refused || exported }])
      await editlog.record({ session, action: String(e.action || a), body: e.body || { action: a, ...body }, result: e.result || {},
        name: who.name || "", tier: who.tier || "", force: !!e.force });
  }
  return res;
});
const run = async (a, body, session) => logged(a, body, session, () => R[a].run({ body: { action: a, ...body }, session }));
const as = (u, t) => ({ u, t, a: t !== "member" });

const PIECE = 512 * 1024;
const pdfOf = (n) => { const b = Buffer.alloc(n, 0x41); b.write("%PDF-1.4\n", 0, "latin1"); return b; };
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const piecesOf = (b) => { const out = []; for (let i = 0; i < b.length; i += PIECE) out.push(b.subarray(i, i + PIECE).toString("base64")); return out; };
const fid = (s) => (s + "0".repeat(32)).slice(0, 32);
const RESUME = pdfOf(700 * 1024), VOL = pdfOf(600 * 1024), LETTER = Buffer.alloc(100 * 1024, 0x42);
const pdfEntry = (question, id, name, b, o = {}) => ({ question, fileId: fid(id), name, type: "application/pdf", bytes: b.length, sha256: o.sha || sha(b) });

const STAFF = { ref: "suite-sa-0001", form: "staff-application", formTitle: "Staff application", version: 2, anonymous: false,
  columns: [{ id: "name", label: "Name" }, { id: "email", label: "Email" }, { id: "pronouns", label: "Pronouns" }, { id: "phone", label: "Phone" },
    { id: "directorate_rank", label: "Directorates, in order" }, { id: "total_hours", label: "Hours a week" },
    { id: "work_study", label: "Work study", confidential: true }, { id: "resume", label: "Résumé" }, { id: "cover_letter", label: "Cover letter" },
    { id: "extra__other", label: "dropped" }],
  answers: { name: "Riley Example", email: "riley.example@example.org", pronouns: "they/them", phone: "(608) 555-0199",
    directorate_rank: ["Programs", "Engagement"], total_hours: "12", work_study: "Yes", work_study__other: "evenings", stray: "dropped" },
  optionIds: { directorate_rank: ["programs", "engagement"], work_study: "yes", stray: "x" },
  files: [pdfEntry("resume", "rileyResume", "riley-resume.pdf", RESUME),
    { question: "cover_letter", fileId: fid("rileyCover"), name: "cover.txt", type: "text/plain", bytes: 10, sha256: sha(Buffer.from("x")) },
    pdfEntry("photo", "rileyPhoto", "photo.pdf", LETTER)],
  receivedAt: "2026-10-24T10:00:00.000Z" };
const VOLUNTEER = { ref: "suite-va-0001", form: "volunteer-application", formTitle: "Volunteer application", version: 1,
  columns: [{ id: "name", label: "Name" }, { id: "email", label: "Email" }, { id: "resume", label: "Résumé" }],
  answers: { name: "Morgan Example", email: "morgan.example@example.org" },
  files: [pdfEntry("resume", "morganResume", "morgan.pdf", VOL, { sha: sha(Buffer.from("not this file")) })],
  receivedAt: "2026-10-24T10:05:00.000Z" };
const LETTERS = { ref: "suite-rl-0001", form: "recommendation-letter", formTitle: "Recommendation letter", version: 1,
  columns: [{ id: "name", label: "Your name" }, { id: "applicant", label: "Applicant" }, { id: "letter", label: "Letter" }],
  answers: { name: "Avery Referee", applicant: "Riley Example" },
  files: [pdfEntry("letter", "averyLetter", "letter.pdf", LETTER)], receivedAt: "2026-10-24T10:10:00.000Z" };
const WORKSHOP = { ref: "suite-ws-0001", form: "workshop-request", formTitle: "Workshop request", version: 1,
  columns: [{ id: "name", label: "Name" }, { id: "details", label: "Details" }],
  answers: { name: "Quinn Example", details: "A workshop for a residence hall." }, receivedAt: "2026-10-24T10:15:00.000Z" };

const PEOPLE = [["dir.plain@example.org", "Pat Plain", "director", {}], ["dir.exec@example.org", "Eli Exec", "director", { area: "executive" }],
  ["dir.grant@example.org", "Gale Grant", "director", { grants: ["applications"] }], ["super.one@example.org", "Sky Super", "super", {}],
  ["member.grant@example.org", "Mo Member", "member", { grants: ["applications"] }]];
for (const [u, n, t, p] of PEOPLE)
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${n}, ${t}, TRUE, FALSE, ${JSON.stringify(p)}::jsonb)
            ON CONFLICT (username) DO UPDATE SET tier = EXCLUDED.tier, profile = EXCLUDED.profile`;
const PLAIN = as("dir.plain@example.org", "director"), EXEC = as("dir.exec@example.org", "director"),
  GRANT = as("dir.grant@example.org", "director"), SUPER = as("super.one@example.org", "super"), MEMBER = as("member.grant@example.org", "member");
const MISSING = "Unable to Save. That answer is no longer here.";

head("1. The lock");
check("without the keys, a signed hand-over answers like an unknown action", isUnknown(await call("publicFormIngest", WORKSHOP)));
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
check("with the keys, an unsigned hand-over answers like an unknown action", isUnknown(await call("publicFormIngest", WORKSHOP, { unsigned: true })));
check("...and one signed with the wrong secret", isUnknown(await call("publicFormIngest", WORKSHOP, { secret: "a-different-secret-entirely-000000000001" })));
check("...and a file piece likewise", isUnknown(await call("publicFormFilePiece", { ref: STAFF.ref }, { unsigned: true })));
check("nothing was stored by any of them", (await sql`SELECT COUNT(*)::int AS n FROM public_form_submissions`)[0].n === 0);

head("2. The hand-over");
let r = (await call("publicFormIngest", STAFF)).json;
check("a staff application is stored new, keeping only its résumé", r && r.ok && r.stored === "new" && J(r.files) === J([fid("rileyResume")]), J(r));
const row = (await sql`SELECT columns, answers, option_ids, files FROM public_form_submissions WHERE ref = ${STAFF.ref}`)[0];
check("a column ending __other is dropped", row && !row.columns.some((c) => c.id === "extra__other"), J(row && row.columns));
check("an answer and an option for no column are dropped; the words after Other are kept",
  row && !("stray" in row.answers) && !("stray" in row.option_ids) && row.answers.work_study__other === "evenings", J(row && row.answers));
check("a text file and a question the form may not carry are dropped", row && row.files.length === 1 && row.files[0].question === "resume", J(row && row.files));
r = (await call("publicFormIngest", { ...STAFF, files: [] })).json;
check("a retry is told already, with the first delivery's kept files", r && r.ok && r.stored === "already" && J(r.files) === J([fid("rileyResume")]), J(r));
const BAD = "Unable to Save. That answer from the website was not in the expected shape.";
for (const [what, b] of [["ref", { ...WORKSHOP, ref: "x" }], ["form", { ...WORKSHOP, form: "Not A Form!" }], ["time", { ...WORKSHOP, receivedAt: "soon" }]]) {
  r = (await call("publicFormIngest", b)).json;
  check(`a bad ${what} answers badAnswer`, r && r.ok === false && r.error === BAD, J(r));
}
for (const f of [VOLUNTEER, LETTERS, WORKSHOP]) {
  r = (await call("publicFormIngest", f)).json;
  check(`a ${f.form} is stored new`, r && r.ok && r.stored === "new", J(r));
}

head("3. The file pieces");
const piece = async (f, id, i, n, data) => (await call("publicFormFilePiece", { ref: f.ref, fileId: fid(id), piece: i, pieces: n, data })).json;
const RP = piecesOf(RESUME);
r = await piece(STAFF, "rileyResume", 1, RP.length, RP[1]);
check("the last piece first: not complete, the first still wanted", r && r.ok && r.complete === false && J(r.wanted) === "[0]", J(r));
const again = await piece(STAFF, "rileyResume", 1, RP.length, RP[1]);
check("the same piece again is answered the same way", J(again) === J(r), J(again));
r = await piece(STAFF, "rileyResume", 0, RP.length, RP[0]);
check("the first piece completes the file", r && r.ok && r.complete === true, J(r));
check("...and a piece sent after that is told complete", (await piece(STAFF, "rileyResume", 0, RP.length, RP[0])).complete === true);
check("no pieces are left behind once a file is whole", (await sql`SELECT COUNT(*)::int AS n FROM public_form_file_pieces WHERE ref = ${STAFF.ref}`)[0].n === 0);
r = await piece(STAFF, "rileyCover", 0, 1, Buffer.from("%PDF-x").toString("base64"));
check("a file the answer does not carry is refused", r && r.ok === false && r.error === "That answer did not say it carries that file.", J(r));
const BADP = "That piece of a file was not in the expected shape.";
check("a piece that is not base64 is refused", (await piece(STAFF, "rileyResume", 0, 2, "!!!!")).error === BADP);
check("a piece past the count is refused", (await piece(STAFF, "rileyResume", 2, 2, RP[0])).error === BADP);
const VP = piecesOf(VOL), BROKEN = "That file did not arrive whole, so it was thrown away. Send it again from the first piece.";
r = await piece(VOLUNTEER, "morganResume", 0, VP.length, VP[0]);
check("a first piece of two waits for the second", r && r.complete === false && J(r.wanted) === "[1]", J(r));
r = await piece(VOLUNTEER, "morganResume", 0, 3, VP[0]);
check("a changed count throws the file away and asks for a restart", r && r.ok === false && r.restart === true && r.error === BROKEN, J(r));
await piece(VOLUNTEER, "morganResume", 0, VP.length, VP[0]);
r = await piece(VOLUNTEER, "morganResume", 1, VP.length, VP[1]);
check("a wrong SHA-256 throws the file away and asks for a restart", r && r.restart === true, J(r));
check("...leaving no pieces", (await sql`SELECT COUNT(*)::int AS n FROM public_form_file_pieces WHERE ref = ${VOLUNTEER.ref}`)[0].n === 0);
r = await piece(LETTERS, "averyLetter", 0, 1, LETTER.toString("base64"));
check("a file that is not a PDF is thrown away and asks for a restart", r && r.restart === true, J(r));

/* The website session's own acceptance (APPLICATION-FILES-HANDOVER), line by line: a bad part of an answer is dropped on
   its own, six pieces in any order make one file, and Approve reads the ids, never the words. */
const SIX = pdfOf(5 * PIECE + 4096);
const JORDAN = { ref: "suite-sa-0002", form: "staff-application", formTitle: "Staff application", version: 2, anonymous: false,
  columns: [{ id: "name", label: "Name" }, { id: "email", label: "Email" }, { id: "directorate_rank", label: "Directorates, in order" },
    { id: "facilitating", label: "Facilitating" }, { id: "psg_count", label: "Groups" }, { id: "resume", label: "Résumé" }, { id: "cover_letter", label: "Cover letter" },
    { id: "letter", label: "Letter" }],
  answers: { name: "Jordan Example", email: "jordan.example@example.org", directorate_rank: ["1. Programmes", "2. Engagement"], facilitating: "Yes", psg_count: "2" },
  optionIds: { directorate_rank: ["programs", "engagement"], facilitating: "Not An Id!", psg_count: "n2" },
  files: [{ ...pdfEntry("cover_letter", "jordanBig", "big.pdf", SIX), bytes: 3 * 1024 * 1024 + 1 },
    { ...pdfEntry("cover_letter", "jordanHex", "cover.pdf", SIX), sha256: "abc" }, pdfEntry("letter", "jordanLetter", "letter.pdf", SIX),
    pdfEntry("resume", "jordanResume", "jordan.pdf", SIX)],
  receivedAt: "2026-10-24T10:25:00.000Z" };
r = (await call("publicFormIngest", JORDAN)).json;
const jrow = (await sql`SELECT answers, option_ids, files FROM public_form_submissions WHERE ref = ${JORDAN.ref}`)[0];
check("an option that is not an id is dropped on its own, the answer and its other options kept", r && r.ok && jrow && !("facilitating" in jrow.option_ids) &&
  jrow.option_ids.psg_count === "n2" && J(jrow.option_ids.directorate_rank) === J(["programs", "engagement"]) && jrow.answers.facilitating === "Yes", J(jrow));
check("a file over 3 MB, a checksum that is not 64 hex and a letter on an application are dropped, the résumé kept", jrow && jrow.files.length === 1 &&
  jrow.files[0].fileId === fid("jordanResume"), J(jrow && jrow.files));
const SP = piecesOf(SIX);
check("a file of six pieces is cut into six", SP.length === 6, String(SP.length));
const order = [3, 0, 5, 1, 4, 2];
let last = null, repeatSame = true;
for (const [k, i] of order.entries()) {
  last = await piece(JORDAN, "jordanResume", i, 6, SP[i]);
  if (k === 2) {
    const n = (await sql`SELECT COUNT(*)::int AS n FROM public_form_file_pieces WHERE ref = ${JORDAN.ref}`)[0].n;
    const again = await piece(JORDAN, "jordanResume", 0, 6, SP[0]);
    repeatSame = J(again) === J(last) && (await sql`SELECT COUNT(*)::int AS n FROM public_form_file_pieces WHERE ref = ${JORDAN.ref}`)[0].n === n;
  }
}
check("a repeated piece stores nothing new and is answered the same way", repeatSame);
const whole = (await sql`SELECT data FROM public_form_files WHERE ref = ${JORDAN.ref} AND file_id = ${fid("jordanResume")}`)[0];
check("six pieces sent out of order make one file, byte for byte", last && last.complete === true && whole && whole.data === SIX.toString("base64"), J(last));
let jfill = invFromApplication("staff-application", "Staff", jrow.answers, jrow.option_ids);
check("Approve offers Programs from the ids when the words say \"1. Programmes\"", jfill.fields.directorate === "Programs" && jfill.firstChoice === true, J(jfill));
jfill = invFromApplication("staff-application", "Staff", { ...jrow.answers, directorate_rank: ["1. Programs"] }, { directorate_rank: ["engagement"] });
check("...and Engagement when the ids say engagement, whatever the words", jfill.fields.directorate === "Engagement", J(jfill));
const noDir = [["the same answer approved as Volunteer", invFromApplication("staff-application", "Volunteer", jrow.answers, jrow.option_ids)],
  ["a staff answer with no ranking", invFromApplication("staff-application", "Staff", jrow.answers, {})],
  ["a volunteer answer", invFromApplication("volunteer-application", "Volunteer", jrow.answers, jrow.option_ids)]];
for (const [what, f] of noDir) check(`${what} leaves Directorate empty`, !("directorate" in f.fields) && f.firstChoice === false, J(f));
check("an application's invitation is filled from its name, email, pronouns and phone only, never its other answers",
  J(Object.keys(invFromApplication("staff-application", "Staff", { ...STAFF.answers, facilitating: "Yes", psg_count: "2" }, {}).prefill).sort()) === J(["phone", "pronouns"]));

/* A letter carries one PDF, under `letter`, and nothing else (RECOMMENDATION-LETTERS part 2). */
const SAM = { ref: "suite-rl-0002", form: "recommendation-letter", formTitle: "Recommendation letter", version: 1,
  columns: [{ id: "name", label: "Your name" }, { id: "applicant", label: "Applicant" }, { id: "letter", label: "Letter" }, { id: "resume", label: "Résumé" }],
  answers: { name: "Sam Referee", applicant: "Jordan Example" },
  files: [pdfEntry("resume", "samResume", "cv.pdf", VOL), pdfEntry("letter", "samLetter", "letter.pdf", VOL), pdfEntry("letter", "samLetter2", "again.pdf", VOL)],
  receivedAt: "2026-10-24T10:30:00.000Z" };
r = (await call("publicFormIngest", SAM)).json;
check("a letter keeps its one letter and drops a résumé and a second letter, the answer kept", r && r.ok && r.stored === "new" &&
  J(r.files) === J([fid("samLetter")]), J(r));
r = (await call("publicFormIngest", { ...JORDAN, ref: "suite-sa-0003", receivedAt: "2026-10-24T10:35:00.000Z", optionIds: {}, files: [pdfEntry("resume", "twoA", "a.pdf", VOL),
  pdfEntry("resume", "twoB", "b.pdf", VOL), pdfEntry("cover_letter", "twoC", "c.pdf", VOL)] })).json;
check("an application with two résumés keeps the first, and its cover letter", r && r.ok && J(r.files) === J([fid("twoA"), fid("twoC")]), J(r));

head("4. Who reads");
const formsOf = (x) => ((x && x.forms) || []).map((f) => f.form);
r = await run("adminPublicSubmissions", {}, PLAIN);
check("a plain director's Website Forms holds no hiring form", r.ok && !formsOf(r).some((f) => HIRING_FORMS.includes(f)) && formsOf(r).includes("workshop-request")
  && !r.submissions.some((s) => s.ref === STAFF.ref), J(formsOf(r)));
check("...and an application they open is answered as not here", (await run("adminPublicSubmission", { ref: STAFF.ref }, PLAIN)).error === MISSING);
check("...and so is its file", (await run("adminPublicFile", { ref: STAFF.ref, fileId: fid("rileyResume") }, PLAIN)).error === MISSING);
r = await run("adminPublicSubmissions", {}, MEMBER);
check("a member holding the applications grant still reads nothing", r.ok && r.noAccess === true && !r.submissions.length, J(r));
r = await run("adminPublicSubmissions", { form: "staff-application" }, EXEC);
const listed = r.submissions && r.submissions.find((s) => s.ref === STAFF.ref);
check("an Executive director reads staff applications, approvable", formsOf(r).includes("staff-application") &&
  r.forms.find((f) => f.form === "staff-application").canApprove === true && !!listed, J(formsOf(r)));
check("the list row carries no confidential column, answer, option or Other words", listed && !listed.columns.some((c) => c.id === "work_study") &&
  !("work_study" in listed.answers) && !("work_study__other" in listed.answers) && !("work_study" in listed.optionIds), J(listed));
check("...and says its résumé arrived whole", listed && listed.files.length === 1 && listed.files[0].complete === true, J(listed && listed.files));
r = await run("adminPublicSubmission", { ref: STAFF.ref }, EXEC);
check("the opened answer shows the confidential column, marked", r.ok && r.submission.answers.work_study === "Yes" &&
  r.submission.columns.some((c) => c.id === "work_study" && c.confidential === true), J(r.submission && r.submission.columns));
r = await run("adminPublicFile", { ref: STAFF.ref, fileId: fid("rileyResume") }, EXEC);
check("the résumé opens, byte for byte", r.ok && r.data === RESUME.toString("base64") && r.type === "application/pdf");
check("...logged like an export, naming the question and never the file", r._log && r._log.export === true && /resume/.test(r._log.summary) &&
  !r._log.summary.includes("riley-resume.pdf"), J(r._log));
r = await run("adminPublicFile", { ref: VOLUNTEER.ref, fileId: fid("morganResume") }, EXEC);
check("a file that never arrived whole answers fileMissing", r.error === "Unable to Open. That file has not arrived yet.", J(r));
check("a director holding the applications grant reads it", (await run("adminPublicSubmission", { ref: STAFF.ref }, GRANT)).ok === true);
r = await run("adminPublicSubmissions", {}, SUPER);
check("a super admin reads every form", ["staff-application", "volunteer-application", "recommendation-letter", "workshop-request"].every((f) => formsOf(r).includes(f)), J(formsOf(r)));

head("5. Approve");
const approve = async (session, b) => { const body = { tier: "member", how: "link", ...b };
  return clone(await logged("adminInviteCreate", body, session, () => IR.adminInviteCreate.run({ body: { action: "adminInviteCreate", ...body }, session }))); };
const INVITE_DECISION_REQUIRED = "Unable to Invite. Review and accept this application first.";
check("a pending application cannot create an invitation", (await approve(EXEC, { username: "riley.example@example.org", application: STAFF.ref, as: "Staff" })).error === INVITE_DECISION_REQUIRED);
await sql`INSERT INTO hiring_application_state(ref,decision) VALUES(${STAFF.ref},'rejected') ON CONFLICT(ref) DO UPDATE SET decision='rejected'`;
check("a rejected application cannot create an invitation", (await approve(EXEC, { username: "riley.example@example.org", application: STAFF.ref, as: "Staff" })).error === INVITE_DECISION_REQUIRED);
check("refused application invitations create neither an invite nor a person", !(await sql`SELECT id FROM account_invites WHERE source_ref=${STAFF.ref}`).length && !(await sql`SELECT username FROM people WHERE username='riley.example@example.org'`).length);
/* Role/field tests below begin with explicitly accepted fictional applications. The lifecycle suite
   separately proves preview/decision transitions; direct fixture setup does not simulate a user action. */
await sql`INSERT INTO hiring_application_state(ref,decision) VALUES(${STAFF.ref},'accepted'),(${VOLUNTEER.ref},'accepted') ON CONFLICT(ref) DO UPDATE SET decision='accepted'`;

const NO_APPROVE = "Unable to Approve. Only a staff or volunteer application can be approved, by someone who may read it.";
check("a plain director approving an application is told it is not here",
  (await approve(PLAIN, { username: "riley.example@example.org", application: STAFF.ref, as: "Staff" })).error === MISSING);
for (const [what, ref] of [["a ref that is not one", "x"], ["a letter", LETTERS.ref], ["a workshop request", WORKSHOP.ref]]) {
  r = await approve(EXEC, { username: "riley.example@example.org", application: ref, as: "Staff" });
  check(`approving ${what} answers noApprove`, r.error === NO_APPROVE, J(r));
}
r = await approve(SUPER, { username: "riley.example@example.org", tier: "director", application: STAFF.ref, as: "Staff" });
check("an approved application invited as a director is refused", r.error === "Unable to Invite. An approved application is invited as a Member.", J(r));
for (const [what, b] of [["blank", { as: "" }], ["missing", {}], ["made up", { as: "Wizard" }]]) {
  r = await approve(EXEC, { username: "riley.example@example.org", application: STAFF.ref, ...b });
  check(`a staff application approved with Staff or Volunteer ${what} is refused`, r.error === "Unable to Invite. Choose Staff or Volunteer.", J(r));
}
r = await approve(EXEC, { username: "morgan.example@example.org", application: VOLUNTEER.ref, as: "Staff" });
check("a volunteer application is invited as a Volunteer at role level Volunteer, whatever was asked",
  r.ok && r.invite.payload.memberType === "Volunteer" && r.invite.payload.roleLevel === "Volunteer" && r.invite.name === "Morgan Example", J(r.invite));
r = await approve(EXEC, { username: "riley.example@example.org", application: STAFF.ref, as: "Staff", fields: { memberType: "Volunteer" } });
check("a staff application approved as Staff is Staff, whatever the screen sent", r.ok && r.invite.payload.memberType === "Staff" &&
  r.invite.name === "Riley Example" && r.invite.source === "staff_application", J(r.invite));
check("...logged as an approval, naming the application and the choice", r._log && r._log.summary === "approved an application and invited by link" &&
  r._log.next.application === STAFF.ref && r._log.next.as === "Staff", J(r._log));
const opened = clone(await IR.inviteOpen.run({ body: { action: "inviteOpen", token: String(r.link || "").split("#t=")[1] || "" } }));
const dirOf = (k) => ((opened.director || []).find((x) => x.key === k) || {}).value;
const personOf = (k) => ((opened.person || []).find((x) => x.key === k) || {}).value;
check("the person's page shows Staff and their name, and keeps their own pronouns and phone filled in",
  opened.ok && dirOf("memberType") === "Staff" && opened.name === "Riley Example" && personOf("pronouns") === "they/them" &&
  personOf("phone") === "(608) 555-0199", J(opened));
const conf = /work_study|evenings/;
check("...and neither the invitation, its stored row nor the person's page carries a confidential column",
  !conf.test(JSON.stringify(opened)) && !conf.test(JSON.stringify(r.invite)) &&
  !conf.test(JSON.stringify(await sql`SELECT * FROM account_invites`)), J(r.invite));
const fill =invFromApplication("staff-application", "Staff", STAFF.answers, STAFF.optionIds);
check("the first choice of directorate and the hours are what Approve offers", fill.fields.directorate === "Programs" && fill.fields.maxHrs === "12" &&
  fill.firstChoice === true && fill.address === "riley.example@example.org", J(fill));
r = await run("adminPublicSubmission", { ref: STAFF.ref }, EXEC);
check("the opened application lists its invitation", r.ok && (r.invites || []).some((i) => i.username === "riley.example@example.org" && i.tier === "member"),
  J(r.invites));
r = await run("adminPublicSubmission", { ref: STAFF.ref }, PLAIN);
check("...and a plain director still cannot open it", r.error === MISSING, J(r));

head("5b. Application cycle filing");
const cfg = async () => run("adminHiringCycles", {}, SUPER);
check("no cycle is configured by migration, and old records remain Unassigned", (await cfg()).cycles.length === 0 &&
  (await sql`SELECT cycle_id FROM public_form_submissions`).every(x => x.cycle_id === null));
for (const who of [PLAIN, MEMBER]) check("a non-hiring reader cannot inspect cycle settings", !(await run("adminHiringCycles", {}, who)).ok);
for (const who of [PLAIN, EXEC, GRANT, MEMBER]) check("cycle configuration is super-only, including the applications grant", !(await run("adminSaveHiringCycle", { label: "Cycle", reason: "test", expectedVersion: 0 }, who)).ok);
let cycleState = await run("adminSaveHiringCycle", { label: "Autumn Test", reason: "Synthetic cycle setup", expectedVersion: 0 }, SUPER);
const CYCLE_A = cycleState.saved;
check("a cycle is created with versioned history, without activating intake", cycleState.ok && cycleState.version === 1 && cycleState.windows.length === 0 && cycleState.history[0].reason === undefined);
check("global Change History masks cycle free text, and no reason is kept", !JSON.stringify(cycleState._log).includes("Autumn Test") && !JSON.stringify(cycleState._log).includes("Synthetic cycle setup") && cycleState.history[0].reason === undefined);
const staleCycle = await run("adminSaveHiringCycle", { label: "Stale", reason: "Synthetic stale check", expectedVersion: 0 }, SUPER);
check("a stale cycle save is refused without a second row", !staleCycle.ok && (await cfg()).cycles.length === 1);
cycleState = await run("adminSaveHiringCycle", { label: "Winter Test", reason: "Synthetic second cycle", expectedVersion: cycleState.version }, SUPER);
const CYCLE_B = cycleState.saved;
cycleState = await run("adminActivateHiringCycle", { cycleId: CYCLE_A, forms: HIRING_FORMS, reason: "Synthetic first intake", expectedVersion: cycleState.version }, SUPER);
const A_START = cycleState.windows.find(w => w.form === STAFF.form && !w.endsAt).startsAt;
check("all three intakes can file to one cycle while old records stay Unassigned", cycleState.ok && HIRING_FORMS.every(f => cycleState.windows.some(w => w.form === f && !w.endsAt && w.cycleId === CYCLE_A)) &&
  (await sql`SELECT cycle_id FROM public_form_submissions`).every(x => x.cycle_id === null));
const cycleSubmission = (ref, receivedAt, form = STAFF.form) => ({ ...STAFF, ref, form, receivedAt, files: [] });
await call("publicFormIngest", cycleSubmission("cycle-first-0001", A_START));
cycleState = await run("adminActivateHiringCycle", { cycleId: CYCLE_B, forms: HIRING_FORMS, reason: "Synthetic next intake", expectedVersion: cycleState.version }, SUPER);
const B_START = cycleState.windows.find(w => w.form === STAFF.form && !w.endsAt).startsAt;
await call("publicFormIngest", cycleSubmission("cycle-delayed-0001", A_START));
await call("publicFormIngest", cycleSubmission("cycle-boundary-0001", B_START));
await call("publicFormIngest", cycleSubmission("cycle-letter-0001", A_START, "recommendation-letter"));
await call("publicFormIngest", cycleSubmission("cycle-old-0001", "2025-01-01T00:00:00.000Z"));
await call("publicFormIngest", cycleSubmission("cycle-first-0001", B_START));
const cycles = Object.fromEntries((await sql`SELECT ref,cycle_id FROM public_form_submissions WHERE ref LIKE 'cycle-%'`).map(x => [x.ref,x.cycle_id]));
check("delayed delivery uses accepted time and replay preserves the first assignment", cycles["cycle-first-0001"] === CYCLE_A && cycles["cycle-delayed-0001"] === CYCLE_A);
check("[start,end) chooses the new cycle on the boundary and no matching interval stays Unassigned", cycles["cycle-boundary-0001"] === CYCLE_B && cycles["cycle-old-0001"] === null);
check("recommendation joins the same cycle without any person link", cycles["cycle-letter-0001"] === CYCLE_A && (await sql`SELECT * FROM public_form_letter_links`).length === 0);
await call("publicFormIngest", { ...cycleSubmission("cycle-link-0001", B_START, "recommendation-letter"), context: { hiringCycleId: CYCLE_A } });
await call("publicFormIngest", { ...cycleSubmission("cycle-invalid-0001", B_START, "recommendation-letter"), context: { hiringCycleId: "hc-000000000000" } });
await call("publicFormIngest", { ...cycleSubmission("cycle-malformed-0001", B_START, "recommendation-letter"), context: { hiringCycleId: [CYCLE_A] } });
await call("publicFormIngest", { ...cycleSubmission("cycle-ignore-0001", B_START), context: { hiringCycleId: CYCLE_A } });
const contextRows = Object.fromEntries((await sql`SELECT ref,cycle_id,cycle_source,context FROM public_form_submissions WHERE ref IN ('cycle-link-0001','cycle-invalid-0001','cycle-malformed-0001','cycle-ignore-0001')`).map(x => [x.ref,x]));
check("cycle-specific recommendation context files a late letter to its original closed cycle", contextRows["cycle-link-0001"].cycle_id === CYCLE_A && contextRows["cycle-link-0001"].cycle_source === "link");
check("unknown or malformed explicit context never falls back to the current cycle", contextRows["cycle-invalid-0001"].cycle_id === null && contextRows["cycle-malformed-0001"].cycle_id === null);
check("application context cannot override its accepted-time cycle", contextRows["cycle-ignore-0001"].cycle_id === CYCLE_B && J(contextRows["cycle-ignore-0001"].context) === "{}");
await call("publicFormIngest", { ...cycleSubmission("cycle-link-0001", B_START, "recommendation-letter"), context: { hiringCycleId: CYCLE_B } });
check("recommendation replay preserves original context and cycle", (await sql`SELECT context,cycle_id FROM public_form_submissions WHERE ref='cycle-link-0001'`)[0].cycle_id === CYCLE_A);
const concurrent = await Promise.all([CYCLE_A,CYCLE_B].map(cycleId => run("adminActivateHiringCycle", { cycleId, forms: [STAFF.form], reason: "Synthetic concurrent mapping", expectedVersion: cycleState.version }, SUPER)));
check("two competing mapping saves cannot both succeed", concurrent.filter(x => x.ok).length === 1);
const beforeReads = (await sql`SELECT count(*)::int n FROM hiring_cycle_history`)[0].n;
await run("adminPublicSubmissions", { summary: true }, EXEC); await run("adminPublicSubmission", { ref: STAFF.ref }, EXEC); await cfg();
check("opening queues, records and cycle settings writes no cycle history", (await sql`SELECT count(*)::int n FROM hiring_cycle_history`)[0].n === beforeReads);
const assign = async (ref, cycleId, who = SUPER, stamp) => {
  const current = (await run("adminPublicSubmission", { ref }, SUPER)).submission;
  return run("adminAssignHiringCycle", { ref, cycleId, expectedUpdatedAt: stamp || current.updatedAt, reason: "Synthetic explicit assignment" }, who);
};
check("a hiring reviewer cannot reassign an old record", !(await assign(STAFF.ref, CYCLE_A, EXEC)).ok);
check("explicit assignment requires the current record version", !(await assign(STAFF.ref, CYCLE_A, SUPER, "2000-01-01T00:00:00.000Z")).ok);
check("super can explicitly assign the old staff, volunteer and letter records", (await assign(STAFF.ref,CYCLE_A)).ok && (await assign(VOLUNTEER.ref,CYCLE_A)).ok && (await assign(LETTERS.ref,CYCLE_A)).ok);
check("an Unassigned letter cannot be linked to an assigned application", !(await run("adminLinkPublicLetter", { letter: "cycle-letter-0001", application: "cycle-old-0001", linked: true }, EXEC)).ok);
const scoped = await run("adminPublicSubmissions", { form: STAFF.form, cycleId: CYCLE_A, oldest: true }, EXEC);
check("a scoped queue contains only that form and cycle, oldest first", scoped.ok && scoped.submissions.every(x => x.form === STAFF.form && x.cycleId === CYCLE_A) && scoped.submissions.every((x,i,a) => !i || a[i-1].receivedAt <= x.receivedAt));
check("a cycle filter cannot disclose a hidden hiring queue", !(await run("adminPublicSubmissions", { form: STAFF.form, cycleId: CYCLE_A }, PLAIN)).ok);

const inlineConfig = await cfg();
const inlineSetup = await run("adminActivateHiringCycle", { newLabel: "Inline Test", forms: ["recommendation-letter"], reason: "Synthetic inline cycle", expectedVersion: inlineConfig.version }, SUPER);
check("wizard and full form can create a cycle and its filing mapping atomically", inlineSetup.ok && inlineSetup.version === inlineConfig.version + 1 && inlineSetup.cycles.some(c => c.label === "Inline Test") && inlineSetup.history[0].kind === "activate");
const inlineBad = await run("adminActivateHiringCycle", { newLabel: "Not Saved", forms: ["not-a-form"], reason: "Synthetic rejected inline cycle", expectedVersion: inlineSetup.version }, SUPER);
check("a refused inline setup leaves neither a cycle nor a mapping", !inlineBad.ok && !(await cfg()).cycles.some(c => c.label === "Not Saved"));
head("6. Letters");
const LETTER_BAD = "Unable to Save. A letter can only be put with a staff or volunteer application.";
const link = (session, b) => run("adminLinkPublicLetter", { letter: LETTERS.ref, application: STAFF.ref, linked: true, ...b }, session);
r = await run("adminPublicSubmission", { ref: STAFF.ref }, EXEC);
check("an application suggests the letter that names its applicant", r.ok && !(r.letters || []).length &&
  (r.suggested || []).some((x) => x.ref === LETTERS.ref && x.linked === false && x.applicant === "Riley Example"), J([r.letters, r.suggested]));
r = await link(EXEC, {});
check("a letter is put with an application, logged on the application",
  r.ok && r.linked === true && r._log.summary === `Letter ${LETTERS.ref} put with application ${STAFF.ref}` && r._log.target === "public_form:" + STAFF.ref &&
  r._log.prev.linked === false, J(r));
check("...twice is still once", (await link(EXEC, {})).ok === true &&
  (await sql`SELECT COUNT(*)::int AS n FROM public_form_letter_links WHERE letter_ref = ${LETTERS.ref}`)[0].n === 1);
const assignmentLog = await assign("cycle-old-0001", CYCLE_A);
check("assignment global history records IDs and presence, and keeps no reason", assignmentLog.ok && assignmentLog._log.next.reason === undefined && !JSON.stringify(assignmentLog._log).includes("Synthetic explicit assignment"));
const actorChange = await sql`UPDATE public_form_letter_links SET linked_by=${SUPER.u} WHERE letter_ref=${LETTERS.ref} AND application_ref=${STAFF.ref} RETURNING letter_ref`;
check("maintenance of a link's actor preserves its endpoints", actorChange.length === 1);
check("a linked record cannot silently move away from its peer cycle", !(await assign(STAFF.ref, CYCLE_B)).ok);

r = await run("adminPublicSubmission", { ref: STAFF.ref }, EXEC);
check("the application now lists the letter, and no longer suggests it", (r.letters || []).some((x) => x.ref === LETTERS.ref && x.linked === true) &&
  !(r.suggested || []).some((x) => x.ref === LETTERS.ref), J([r.letters, r.suggested]));
r = await run("adminPublicSubmission", { ref: LETTERS.ref }, EXEC);
check("the letter lists the application it is with", r.ok && (r.applications || []).some((x) => x.ref === STAFF.ref && x.linked === true &&
  x.name === "Riley Example"), J(r.applications));
r = await link(EXEC, { linked: false });
check("taken off again, logged in its own words", r.ok && r.linked === false && r._log.summary === `Letter ${LETTERS.ref} taken off application ${STAFF.ref}`, J(r));
check("...leaving no link", (await sql`SELECT COUNT(*)::int AS n FROM public_form_letter_links`)[0].n === 0);
for (const [what, b] of [["a letter with a letter", { application: LETTERS.ref }], ["a letter with a workshop request", { application: WORKSHOP.ref }],
  ["a workshop request as the letter", { letter: WORKSHOP.ref }], ["linked as a word", { linked: "yes" }], ["a ref that is not one", { letter: "x" }]]) {
  r = await link(SUPER, b);
  check(`${what} answers letterBad`, r.error === LETTER_BAD, J(r));
}
check("a plain director putting a letter with an application is told it is not here", (await link(PLAIN, {})).error === MISSING);

head("5c. The default owner for new hiring answers (HIRING-DEFAULT-OWNER)");
{
  const dflt = (c, f) => ((c && c.defaults) || []).find((d) => d.form === f) || {};
  const setD = (form, owner, version, who = SUPER, reason = "Synthetic default owner") =>
    run("adminSetHiringDefaultOwner", { form, owner, reason, expectedVersion: version }, who);
  const ownerOf = async (ref) => (await sql`SELECT owner FROM public_form_submissions WHERE ref = ${ref}`)[0].owner;
  const ingestD = async (ref, base = STAFF) => (await call("publicFormIngest", { ...base, ref, files: [] })).json;
  let cfgNow = await run("adminHiringCycles", {}, SUPER);
  check("every hiring form's default starts empty, and the picker for a form holds only the people who may read it",
    HIRING_FORMS.every((f) => dflt(cfgNow, f).owner === "" && dflt(cfgNow, f).problem === "") &&
    dflt(cfgNow, STAFF.form).owners.some((o) => o.username === EXEC.u) && dflt(cfgNow, STAFF.form).owners.some((o) => o.username === GRANT.u) &&
    !dflt(cfgNow, STAFF.form).owners.some((o) => o.username === PLAIN.u) && !dflt(cfgNow, STAFF.form).owners.some((o) => o.username === MEMBER.u),
    J(cfgNow.defaults));
  check("a non-super admin cannot set a default owner",
    (await setD(STAFF.form, EXEC.u, cfgNow.version, EXEC)).error === "This is a super admin job.");
  check("an owner who cannot read the form is refused, with the Owner picker's sentence",
    (await setD(STAFF.form, PLAIN.u, cfgNow.version)).error === "Unable to Save. Choose an owner who can read this form.");
  check("a form that is not a hiring form is refused",
    (await setD("workshop-request", EXEC.u, cfgNow.version)).error === "Unable to Save. Choose a hiring form and check its settings.");
  check("an out-of-date version is refused",
    (await setD(STAFF.form, EXEC.u, cfgNow.version + 99)).error === "Unable to Save. Hiring cycles changed. Reload Hiring and review the changes.");
  const cfgAfterRefusals = await run("adminHiringCycles", {}, SUPER);
  check("none of the refusals wrote a default", cfgAfterRefusals.version === cfgNow.version &&
    HIRING_FORMS.every((f) => dflt(cfgAfterRefusals, f).owner === ""), J(cfgAfterRefusals.version));

  let r = await ingestD("default-none-0001");
  check("with the default empty, a new answer is stored and stays Unassigned, as on dbca5ea",
    r && r.ok && r.stored === "new" && (await ownerOf("default-none-0001")) === null, J(r));

  const staffOwnerBefore = await ownerOf(STAFF.ref);
  let saved = await setD(STAFF.form, EXEC.u, cfgNow.version);
  check("the default is saved and versioned like the cycle settings, with its history row",
    saved.ok && saved.version === cfgNow.version + 1 && dflt(saved, STAFF.form).owner === EXEC.u &&
    dflt(saved, STAFF.form).ownerName === "Eli Exec" && dflt(saved, STAFF.form).problem === "" &&
    saved.history[0].kind === "default" && saved.history[0].target === STAFF.form && saved.history[0].reason === undefined &&
    saved._log.summary === "Default owner saved" && saved._log.prev.owner === "" && saved._log.next.owner === EXEC.u, J(saved));
  await ingestD("default-set-0001");
  check("with a default set, a new answer gets that owner; an existing answer does not change",
    (await ownerOf("default-set-0001")) === EXEC.u && (await ownerOf(STAFF.ref)) === staffOwnerBefore,
    J([await ownerOf("default-set-0001"), staffOwnerBefore]));

  saved = await setD(STAFF.form, GRANT.u, saved.version);
  await ingestD("default-set-0002");
  check("changing the default affects only answers that arrive afterwards",
    saved.ok && (await ownerOf("default-set-0002")) === GRANT.u && (await ownerOf("default-set-0001")) === EXEC.u, J(saved.version));

  await sql`UPDATE people SET profile = '{}'::jsonb WHERE username = ${GRANT.u}`;
  const cfgStale = await run("adminHiringCycles", {}, SUPER);
  check("a default who can no longer read the form stays named on the setting, which shows why",
    dflt(cfgStale, STAFF.form).owner === GRANT.u && dflt(cfgStale, STAFF.form).ownerName === "Gale Grant" &&
    dflt(cfgStale, STAFF.form).problem === "This person can no longer read this form, so new answers stay Unassigned." &&
    !dflt(cfgStale, STAFF.form).owners.some((o) => o.username === GRANT.u), J(dflt(cfgStale, STAFF.form)));
  await ingestD("default-stale-0001");
  check("...and is not applied: the new answer stays Unassigned", (await ownerOf("default-stale-0001")) === null);
  await sql`UPDATE people SET profile = ${JSON.stringify({ grants: ["applications"] })}::jsonb WHERE username = ${GRANT.u}`;
  check("...and the warning clears when the person can read the form again",
    dflt(await run("adminHiringCycles", {}, SUPER), STAFF.form).problem === "");

  saved = await setD(STAFF.form, "", (await run("adminHiringCycles", {}, SUPER)).version);
  await ingestD("default-clear-0001");
  check("clearing the default leaves the next answer Unassigned, and earlier answers keep their owners",
    saved.ok && dflt(saved, STAFF.form).owner === "" && (await ownerOf("default-clear-0001")) === null &&
    (await ownerOf("default-set-0002")) === GRANT.u, J(saved.version));

  saved = await setD(VOLUNTEER.form, SUPER.u, saved.version);
  await ingestD("default-vol-0001", VOLUNTEER);
  check("the default is per form: the volunteer form's default files its own new answers",
    saved.ok && (await ownerOf("default-vol-0001")) === SUPER.u, J(saved.version));
  saved = await setD(VOLUNTEER.form, "", saved.version);
  check("...and clearing it leaves the staff form's history and the volunteer's earlier answer alone",
    saved.ok && (await ownerOf("default-vol-0001")) === SUPER.u, J(saved.version));

  await sql`DELETE FROM public_form_submissions WHERE ref LIKE 'default-%'`;
}

head("7. Statuses");
const LIST = { ref: "suite-el-0001", form: "email-list", formTitle: "Join the email list", version: 1, columns: [{ id: "email", label: "Email" }],
  answers: { email: "jamie.example@example.org" }, receivedAt: "2026-10-24T10:20:00.000Z" };
r = (await call("publicFormIngest", LIST)).json;
check("a request to join the email list is stored new", r && r.ok && r.stored === "new", J(r));
const setStatus = (session, ref, status, o = {}) => run("adminSetPublicSubmission", { ref, status, ...o }, session);
for (const st of ["pending", "subscribed", "not_joined"]) {
  r = await setStatus(PLAIN, LIST.ref, st);
  check(`an email-list request can be marked ${st}`, r.ok && r.submission.status === st && r._log.summary === `Website form answer ${LIST.ref} (Join the email list): ${st}`, J(r));
}
for (const [what, ref, st] of [["seen, on an email-list request", LIST.ref, "seen"], ["pending, on a workshop request", WORKSHOP.ref, "pending"],
  ["a status that is not one", WORKSHOP.ref, "maybe"]]) {
  r = await setStatus(PLAIN, ref, st);
  check(`${what}, answers badAnswer`, r.error === BAD, J(r));
}
r = await setStatus(PLAIN, WORKSHOP.ref, "seen", { expectedUpdatedAt: "2000-01-01T00:00:00.000Z" });
check("a change made over somebody else's answers stale", r.error === "Unable to Save. Somebody else changed this answer since you opened it. Reload Website Forms and make your change again.", J(r));
r = await setStatus(PLAIN, WORKSHOP.ref, "seen", { note: "Called them back." });
check("a note is kept, and the log says only that there is one", r.ok && r.submission.note === "Called them back." && r._log.next.note === "(a note)", J(r));
r = await run("adminPublicSubmissions", {}, PLAIN);
const listEntry = (r.forms || []).find((f) => f.form === "email-list");
check("the email list offers its own five statuses, and is not approvable", listEntry && J(listEntry.statuses) === J(["new", "pending", "subscribed", "not_joined", "archived"]) &&
  listEntry.canApprove === false, J(listEntry));
check("a plain director marking an application is told it is not here", (await setStatus(PLAIN, STAFF.ref, "seen")).error === MISSING);

head("8. Who may do what on the website");
const perms = (b) => run("adminSetPublicSitePermissions", { reason: "The suite's own change.", firstName: true, expectedVersion: 0, ...b }, SUPER);
const DEF = ["forms.read:workshop-request", "forms.read:programming-feedback", "forms.read:email-list"];
r = await run("adminPublicSitePermissions", {}, SUPER);
check("before anybody chose: version 0, directors read the three, members nothing", r.ok && r.version === 0 && J(r.grants.director) === J(DEF) &&
  J(r.grants.member) === "[]" && r.canEdit === true, J(r.grants));
check("...and a director reads the setting and may not change it", (await run("adminPublicSitePermissions", {}, PLAIN)).canEdit === false);
const PBAD = "Unable to Save. That list of permissions was not in the expected shape.";
for (const [what, b, msg] of [
  ["a hiring form ticked for directors", { grants: { member: [], director: DEF.concat("forms.read:staff-application") } }, PBAD],
  ["a permission that is not one", { grants: { member: ["site.fly"], director: DEF } }, PBAD],
  ["no first-name choice", { grants: { member: [], director: DEF }, firstName: undefined }, PBAD],
  ["a list that is not a list of lists", { grants: ["site.edit"] }, PBAD],
  ["a member given a form's answers", { grants: { member: ["forms.read:workshop-request"], director: DEF } },
    "Unable to Save. A member cannot be given a form's answers: they hold names, contact details and anonymous feedback."],
  ["an out-of-date version", { grants: { member: [], director: DEF }, expectedVersion: 3 },
    "Unable to Save. Somebody else changed who may do what on the website since you opened it. Reload Website Forms and make your change again."]]) {
  r = await perms(b);
  check(`${what} is refused`, r.error === msg, J(r));
}
const GOOD = { member: ["site.edit"], director: ["forms.read:workshop-request", "forms.read:programming-feedback", "site.edit"] };
r = await perms({ grants: GOOD });
check("a change is saved as version 1, its log naming each line that moved", r.ok && r.version === 1 && r._log.summary ===
  "Who may do what on the website (version 1): Members: + Change words and sections, and add, copy and preview draft pages on the website · Directors: + Change words and sections, and add, copy and preview draft pages on the website; − Read requests to join the email list", J(r));
check("...with its history", r.history && r.history[0] && r.history[0].reason === undefined && r.history[0].by === "Sky Super", J(r.history));
check("the same change sent again from version 0 is told it is out of date", /since you opened it/.test((await perms({ grants: GOOD })).error || ""));
r = await run("adminPublicSubmissions", {}, PLAIN);
check("now a plain director has no email list, and still no hiring form", r.ok && !formsOf(r).includes("email-list") &&
  !formsOf(r).some((f) => HIRING_FORMS.includes(f)) && formsOf(r).includes("workshop-request"), J(formsOf(r)));
check("...and marking an email-list request is answered as not here", (await setStatus(PLAIN, LIST.ref, "subscribed")).error === MISSING);
check("an Executive director still reads applications", (await run("adminPublicSubmission", { ref: STAFF.ref }, EXEC)).ok === true);
r = await run("adminPublicSitePermissions", {}, SUPER);
check("reading it back gives version 1, members holding site.edit", r.version === 1 && J(r.grants.member) === J(["site.edit"]) && r.updatedBy === "Sky Super", J(r));

/* PUBLIC-FORM-SWITCH-GRANT · a permission to open and close one form, separate from reading its answers */
{
  const SWITCH = "forms.switch:workshop-request";
  const ticked = await perms({ grants: { member: ["site.edit"], director: ["forms.read:workshop-request", "forms.read:programming-feedback", "site.edit", SWITCH] }, expectedVersion: 1 });
  check("PUBLIC-FORM-SWITCH-GRANT: a director's tier can be given the switch for one form", ticked.ok === true && ticked.grants.director.includes(SWITCH) && !ticked.grants.director.includes("forms.switch:email-list"), J(ticked.grants && ticked.grants.director));
  const memberToo = await perms({ grants: { member: ["site.edit", "forms.switch:email-list"], director: ticked.grants.director }, expectedVersion: 2 });
  check("PUBLIC-FORM-SWITCH-GRANT: it is not an answer, so a member can be given it as well", memberToo.ok === true && memberToo.grants.member.includes("forms.switch:email-list"), J(memberToo));
  const listed = await run("adminPublicSitePermissions", {}, SUPER);
  const switchIds = ["email-list", "program-request", "programming-feedback", "recommendation-letter", "referral-card-survey", "resource-problem", "resource-request", "resource-suggestion", "resource-update", "staff-application", "volunteer-application", "wall-note", "workshop-request"].map((id) => "forms.switch:" + id).sort();
  check("PUBLIC-FORM-SWITCH-GRANT: the card lists exactly the website's thirteen form switches, none confidential",
    J(listed.caps.filter((c) => c.id.startsWith("forms.switch:")).map((c) => c.id).sort()) === J(switchIds) &&
    listed.caps.filter((c) => c.id.startsWith("forms.switch:")).every((c) => c.confidential === false), J(listed.caps.length));
  check("PUBLIC-WALL-SWITCH: registration adds no member or director grant and no answer-reading capability",
    !listed.grants.member.includes("forms.switch:wall-note") && !listed.grants.director.includes("forms.switch:wall-note") &&
    !listed.caps.some((c) => c.id === "forms.read:wall-note"), J(listed.grants));
  check("PUBLIC-FORM-SWITCH-GRANT: the card's wording names sections as well as pages",
    /sections/.test((listed.caps.find((c) => c.id === "site.edit") || {}).label) && /pages and sections/.test((listed.caps.find((c) => c.id === "site.publish") || {}).label));
  await perms({ grants: { member: ["site.edit"], director: ["forms.read:workshop-request", "forms.read:programming-feedback", "site.edit"] }, expectedVersion: 3 });
}

/* NEW-PUBLIC-FORM-READ-CAPS-2026-11-05: catalog addition is never an automatic grant. */
{
  const added = ["program-request","resource-request","referral-card-survey"], before = await run("adminPublicSitePermissions", {}, SUPER);
  check("the three ordinary reads are cataloged without changing director defaults", J(before.defaults.director) === J(DEF) && added.every(f => before.caps.some(c => c.id === "forms.read:" + f && c.confidential && !c.person)) && added.every(f => !before.grants.director.includes("forms.read:" + f)));
  for (const [i,form] of added.entries()) await call("publicFormIngest", { ...WORKSHOP, ref: "new-cap-form-000"+i, form, files: [] });
  const noNewReads = await run("adminPublicSubmissions", {}, PLAIN);
  check("ordinary directors cannot read those new forms by default", added.every(f => !formsOf(noNewReads).includes(f)) && !(await run("adminPublicSubmission", { ref: "new-cap-form-0000" }, PLAIN)).ok);
  let version = before.version;
  for (const [i,form] of added.entries()) {
    const permission = await perms({ grants: { member: before.grants.member, director: before.grants.director.concat("forms.read:"+form) }, expectedVersion: version }); version = permission.version;
    const list = await run("adminPublicSubmissions", {}, PLAIN), detail = await run("adminPublicSubmission", { ref: "new-cap-form-000"+i }, PLAIN);
    const saved = (await sql`SELECT value FROM kv WHERE key='publicsite_permissions'`)[0].value;
    const scopes = scopesFrom({ tier: "director", profile: {} }, typeof saved === "string" ? JSON.parse(saved) : saved);
    check("explicit read grant reaches only its form, detail, eligible Owner and SSO scope: " + form, permission.ok && detail.ok && detail.owners.some(o => o.username === PLAIN.u) && added.every(f => formsOf(list).includes(f) === (f === form)) && added.every(f => scopes.includes("forms.read:"+f) === (f === form)));
    check("members remain unable to read the newly granted form: " + form, !(await run("adminPublicSubmission", { ref: "new-cap-form-000"+i }, MEMBER)).ok);
  }
  await perms({ grants: { member: before.grants.member, director: before.grants.director }, expectedVersion: version });
}

/* PUBLIC-RESOURCE-SUGGESTIONS · the website's three resource reports file beside members' suggestions */
{
  const report = (ref, form, answers, optionIds, columns) => call("publicFormIngest", { ref, form, formTitle: form, version: 1, anonymous: true, receivedAt: new Date().toISOString(),
    columns: columns.map((id) => ({ id, label: id })), answers, ...(optionIds ? { optionIds } : {}) });
  const ID = "mental-health-services";
  const { suggestionRoutes: SG } = await import(url.pathToFileURL(path.join(ROOT, "netlify/actions/suggestions.mjs")).href);
  const before = (await sql`SELECT COUNT(*)::int AS n FROM public_form_submissions`)[0].n;
  const rewardsBefore = (await sql`SELECT COUNT(*)::int AS n FROM rewards`)[0].n;
  const p1 = (await report("suite-rp-0001", "resource-problem", { resource: "Mental Health Services", problem: "The fictional phone number is wrong." }, { resource: ID }, ["resource", "problem"])).json;
  const p2 = (await report("suite-rp-0001", "resource-problem", { resource: "Mental Health Services", problem: "The fictional phone number is wrong." }, { resource: ID }, ["resource", "problem"])).json;
  const u1 = (await report("suite-ru-0001", "resource-update", { resource: "Mental Health Services", field: "Button Link", words: "The fictional link moved." }, { resource: ID, field: "act_url" }, ["resource", "field", "words"])).json;
  const u2 = (await report("suite-ru-0002", "resource-update", { resource: "Mental Health Services", field: "Longer", words: "A fictional longer one." }, { resource: ID, field: "long" }, ["resource", "field", "words"])).json;
  const n1 = (await report("suite-rn-0001", "resource-suggestion", { name: "Fictional Food Pantry", link: ["https://example.org/pantry"], about: "Open fictional Fridays." }, null, ["name", "link", "about"])).json;
  check("PUBLIC-RESOURCE-SUGGESTIONS: each report is stored, and the same ref delivered twice is one row, answered the same way",
    p1.ok && p1.stored === "new" && p2.ok && p2.stored === "already" && J(p1.files) === "[]" && u1.ok && u2.ok && n1.ok && n1.stored === "new", J([p1, p2, u1, n1]));
  const rows = await sql`SELECT * FROM resource_suggestions WHERE source = 'website' ORDER BY id`;
  const byRef = Object.fromEntries(rows.map((x) => [x.ref, x]));
  check("PUBLIC-RESOURCE-SUGGESTIONS: a problem report names the resource by its library id, hyphens and all", rows.length === 4 && byRef["suite-rp-0001"].kind === "problem" && byRef["suite-rp-0001"].res === ID && byRef["suite-rp-0001"].field === "other" && /phone number/.test(byRef["suite-rp-0001"].words), J(rows.map((x) => [x.ref, x.kind, x.res, x.field])));
  check("PUBLIC-RESOURCE-SUGGESTIONS: an update names its field, with act_url read as actUrl", byRef["suite-ru-0001"].kind === "update" && byRef["suite-ru-0001"].field === "actUrl", J(byRef["suite-ru-0001"]));
  check("PUBLIC-RESOURCE-SUGGESTIONS: the field the website does not offer falls to other", byRef["suite-ru-0002"].field === "other");
  check("PUBLIC-RESOURCE-SUGGESTIONS: a suggested resource has no id, its name, and the link and the words", byRef["suite-rn-0001"].kind === "new" && byRef["suite-rn-0001"].res === "" && byRef["suite-rn-0001"].rname === "Fictional Food Pantry" && /example\.org\/pantry/.test(byRef["suite-rn-0001"].words) && /Open fictional/.test(byRef["suite-rn-0001"].words), J(byRef["suite-rn-0001"]));
  check("PUBLIC-RESOURCE-SUGGESTIONS: a row holds no name, email or connection detail", rows.every((x) => x.username === null && x.page === "" && x.was === "" && !/@|fictional-sender/.test(JSON.stringify({ u: x.username, p: x.page }))), J(rows[0]));
  check("PUBLIC-RESOURCE-SUGGESTIONS: none of them reached Website Forms", (await sql`SELECT COUNT(*)::int AS n FROM public_form_submissions`)[0].n === before);
  const bad1 = (await report("suite-rb-0001", "resource-problem", { resource: "x", problem: "" }, { resource: ID }, ["resource", "problem"])).json;
  const bad2 = (await report("suite-rb-0002", "resource-update", { words: "No resource named." }, null, ["words"])).json;
  const bad3 = (await report("suite-rb-0003", "resource-suggestion", { about: "No name." }, null, ["about"])).json;
  check("PUBLIC-RESOURCE-SUGGESTIONS: a report with nothing to file is refused", !bad1.ok && !bad2.ok && !bad3.ok && (await sql`SELECT COUNT(*)::int AS n FROM resource_suggestions WHERE ref LIKE 'suite-rb-%'`)[0].n === 0, J([bad1, bad2, bad3]));
  const unsigned = await call("publicFormIngest", { ref: "suite-rb-0009", form: "resource-problem", receivedAt: new Date().toISOString(), columns: [{ id: "problem", label: "p" }], answers: { problem: "x" }, optionIds: { resource: ID } }, { secret: "a-different-secret" });
  check("PUBLIC-RESOURCE-SUGGESTIONS: an unsigned report answers like an unknown action", isUnknown(unsigned), J(unsigned.json));
  const listed = await SG.adminSuggestions.run({ body: {}, session: SUPER });
  const seen = (listed.suggestions || []).find((x) => x.res === ID && x.source === "website" && x.kind === "problem");
  check("PUBLIC-RESOURCE-SUGGESTIONS: it appears in Admin as open, marked as from the website, with no name", listed.ok && !!seen && seen.status === "open" && seen.name === "" && seen.username === "", J(seen));
  const closed = await SG.adminSetSuggestion.run({ body: { id: seen.id, status: "done" }, session: SUPER });
  check("PUBLIC-RESOURCE-SUGGESTIONS: a director closes it the way they close any other", closed.ok && closed.suggestion.status === "done", J(closed));
  check("PUBLIC-RESOURCE-SUGGESTIONS: it earns no points", (await sql`SELECT COUNT(*)::int AS n FROM rewards`)[0].n === rewardsBefore);
}

/* PUBLIC-WALL-OF-SUPPORT · a note waits for a director, and only an approved one crosses */
{
  const { suggestionRoutes: SG } = await import(url.pathToFileURL(path.join(ROOT, "netlify/actions/suggestions.mjs")).href);
  const note = (ref, text) => call("publicFormIngest", { ref, form: "wall-note", formTitle: "Wall of Support", version: 1, anonymous: true, receivedAt: new Date().toISOString(), columns: [{ id: "note", label: "Note" }, { id: "name", label: "Name" }], answers: { note: text, name: "Fictional Writer" } });
  const wallRead = async (o) => (await call("publicWallNotes", {}, o)).json;
  const w1 = (await note("suite-wn-0001", "You are not alone.")).json, w1b = (await note("suite-wn-0001", "You are not alone.")).json;
  const w2 = (await note("suite-wn-0002", "A second fictional note.")).json;
  check("PUBLIC-WALL-OF-SUPPORT: a note is stored once, however often it is delivered", w1.ok && w1.stored === "new" && w1b.ok && w1b.stored === "already" && w2.stored === "new", J([w1, w1b]));
  const tooLong = (await note("suite-wn-0003", "x".repeat(281))).json, empty = (await note("suite-wn-0004", "   ")).json;
  const justFits = (await note("suite-wn-0005", "y".repeat(280))).json;
  check("PUBLIC-WALL-OF-SUPPORT: a note over 280 characters or with no words is refused, never cut; 280 is kept whole", !tooLong.ok && !empty.ok && justFits.ok && (await sql`SELECT length(text)::int AS n FROM wall_of_support_notes WHERE ref = 'suite-wn-0005'`)[0].n === 280 && (await sql`SELECT COUNT(*)::int AS n FROM wall_of_support_notes WHERE ref IN ('suite-wn-0003','suite-wn-0004')`)[0].n === 0, J([tooLong, empty]));
  const cols = (await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'wall_of_support_notes' ORDER BY column_name`).map((c) => c.column_name).join();
  check("PUBLIC-WALL-OF-SUPPORT: the store has no column for a name, an address or a connection detail, and the sent name was dropped", cols === "at,id,ref,status,status_at,status_by,text" && !J(await sql`SELECT * FROM wall_of_support_notes`).includes("Fictional Writer"), cols);
  const r0 = await wallRead();
  check("PUBLIC-WALL-OF-SUPPORT: nothing shows unreviewed", r0.ok && r0.schema === "bss.wall/1" && J(r0.notes) === "[]", J(r0));
  check("PUBLIC-WALL-OF-SUPPORT: an unsigned read answers like an unknown action", isUnknown(await call("publicWallNotes", {}, { secret: "a-different-secret" })));
  const L0 = await SG.adminWallNotes.run({ body: {}, session: SUPER });
  check("PUBLIC-WALL-OF-SUPPORT: the notes wait in Admin, the count with them", L0.ok && L0.waiting === 3 && L0.notes.every((x) => x.status === "waiting") && !("ref" in L0.notes[0]), J(L0).slice(0, 200));
  const id1 = L0.notes.find((x) => x.text === "You are not alone.").id, id2 = L0.notes.find((x) => /second/.test(x.text)).id;
  const a1 = await SG.adminSetWallNote.run({ body: { id: id1, status: "approved" }, session: GRANT });
  const r1 = await wallRead();
  check("PUBLIC-WALL-OF-SUPPORT: an approved note is in the next answer: its id, its words and when, and nothing else", a1.ok && r1.notes.length === 1 && J(Object.keys(r1.notes[0]).sort()) === J(["approvedAt", "id", "text"]) && r1.notes[0].text === "You are not alone." && !Number.isNaN(Date.parse(r1.notes[0].approvedAt)), J(r1));
  await SG.adminSetWallNote.run({ body: { id: id2, status: "rejected" }, session: GRANT });
  const r2 = await wallRead();
  check("PUBLIC-WALL-OF-SUPPORT: a rejected note is not", r2.notes.length === 1 && r2.notes[0].text === "You are not alone.", J(r2));
  await SG.adminSetWallNote.run({ body: { id: id1, status: "rejected" }, session: GRANT });
  check("PUBLIC-WALL-OF-SUPPORT: a withdrawn note is gone from the next answer", J((await wallRead()).notes) === "[]");
  const badSt = await SG.adminSetWallNote.run({ body: { id: id1, status: "published" }, session: GRANT }), badId = await SG.adminSetWallNote.run({ body: { id: 999999, status: "approved" }, session: GRANT });
  check("PUBLIC-WALL-OF-SUPPORT: a status it does not know and a note that is gone are refused", !badSt.ok && !badId.ok, J([badSt, badId]));
  check("PUBLIC-WALL-OF-SUPPORT: only a director may read or decide", SG.adminWallNotes.tier === "admin" && SG.adminSetWallNote.tier === "admin");
}

head("8b. The owner and due date on an answer");
{
  const NOT = "Unable to Save. Choose an owner who can read this form.";
  const read = (ref, who = SUPER) => run("adminPublicSubmission", { ref }, who);
  const edits = async () => Number((await sql`SELECT MAX(id) AS m FROM edits`)[0].m || 0);
  const mails = async () => Number((await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n);
  const mail0 = await mails();
  const first = (await read(WORKSHOP.ref)).submission;
  check("an answer from before this change reads with no owner and no date", first.owner === "" && first.ownerName === "" && first.due === "" && first.late === false, J(first));
  const save = (o, ref = WORKSHOP.ref, who = SUPER) => run("adminSetPublicSubmission", { ref, status: first.status, ...o }, who);

  const e0 = await edits();
  const set = await save({ owner: PLAIN.u, due: "2026-12-04", expectedUpdatedAt: first.updatedAt });
  const back = (await read(WORKSHOP.ref, PLAIN)).submission;
  check("a director who may read a form saves an owner and a due date, and reading it back returns both",
    set.ok && back.owner === PLAIN.u && back.ownerName === "Pat Plain" && back.due === "2026-12-04", J([set, back]));
  const rows = await sql`SELECT target, summary, prev, next FROM edits WHERE id > ${e0} ORDER BY id`;
  check("that save writes one Change History row, with the reference and the old and new owner",
    rows.length === 1 && rows[0].target === `public_form:${WORKSHOP.ref}` && rows[0].prev.owner === "" && rows[0].next.owner === PLAIN.u, J(rows));
  check("...and none of the answer's words", !Object.values(WORKSHOP.answers).some((w) => JSON.stringify(rows).includes(w)), J(rows));

  const before = (await sql`SELECT owner, updated_at FROM public_form_submissions WHERE ref = ${WORKSHOP.ref}`)[0];
  const e1 = await edits();
  const refused = [["a member", await save({ owner: MEMBER.u })], ["somebody not on the roster", await save({ owner: "nobody.here@example.org" })]];
  const staffFirst = (await read(STAFF.ref)).submission;
  refused.push(["a member granted the applications, who cannot open this screen", await save({ owner: MEMBER.u, status: staffFirst.status }, STAFF.ref)]);
  await sql`UPDATE people SET active = FALSE WHERE username = ${GRANT.u}`;
  refused.push(["a suspended account", await save({ owner: GRANT.u })]);
  await sql`UPDATE people SET active = TRUE WHERE username = ${GRANT.u}`;
  const staffNow = (await read(STAFF.ref)).submission;
  refused.push(["a director who cannot read the form", await save({ owner: PLAIN.u, status: staffNow.status }, STAFF.ref)]);
  for (const [who, r] of refused) check(`an owner who is ${who} is refused, with the one sentence`, !r.ok && r.error === NOT, J(r));
  const stale = await save({ owner: GRANT.u, expectedUpdatedAt: "2000-01-01T00:00:00.000Z" });
  check("a save from an out-of-date copy gets the existing refusal", !stale.ok && /changed/i.test(stale.error || ""), J(stale));
  const badDue = await save({ due: "2026-02-31" });
  check("a date that is not a real day is refused", !badDue.ok && /^Unable to Save\. Due date/.test(badDue.error || ""), J(badDue));
  const shortYear = await save({ due: "0026-12-04" });
  check("a year typed short is refused too, never saved as a date long past", !shortYear.ok && /^Unable to Save\. Due date/.test(shortYear.error || ""), J(shortYear));
  const after = (await sql`SELECT owner, updated_at FROM public_form_submissions WHERE ref = ${WORKSHOP.ref}`)[0];
  check("...and none of them wrote anything", after.owner === before.owner && +new Date(after.updated_at) === +new Date(before.updated_at) && (await edits()) === e1, J([before, after]));

  /* Two saves that overlap, both holding the same copy: one lands, the other is told, and the first one's owner stays. */
  const holding = (await read(WORKSHOP.ref)).submission;
  const [oneSave, twoSave] = await Promise.all([save({ owner: GRANT.u, expectedUpdatedAt: holding.updatedAt }), save({ expectedUpdatedAt: holding.updatedAt })]);
  const overlap = (await read(WORKSHOP.ref)).submission;
  check("two saves that overlap cannot both land, and the second cannot put back the owner it read",
    [oneSave, twoSave].filter((r) => r.ok).length === 1 && [oneSave, twoSave].some((r) => !r.ok && /changed/i.test(r.error || "")) && overlap.owner === (oneSave.ok ? GRANT.u : PLAIN.u), J([oneSave.error, twoSave.error, overlap.owner]));
  await save({ owner: PLAIN.u });

  const mine = (who, o = {}) => run("adminPublicSubmissions", { mine: true, ...o }, who);
  const refs = (r) => r.submissions.map((x) => x.ref);
  check("Assigned to Me returns only the caller's answers", J(refs(await mine(PLAIN))) === J([WORKSHOP.ref]) && J(refs(await mine(SUPER))) === "[]");
  const noMine = await run("adminPublicSubmissions", { mine: "yes" }, SUPER);
  check("...and only for a true, never a word", noMine.submissions.length > 1, J(noMine.submissions.length));

  /* An owner who loses the read: the row stays theirs in the table, and nothing about it reaches them. */
  await sql`UPDATE public_form_submissions SET owner = ${PLAIN.u} WHERE ref = ${STAFF.ref}`;
  const lost = await mine(PLAIN);
  const lostOne = await read(STAFF.ref, PLAIN);
  check("an owner without the read scope gets none of those answers, and nothing confirms they exist",
    !refs(lost).includes(STAFF.ref) && !JSON.stringify(lost).includes(STAFF.ref) && !lost.forms.some((f) => f.form === STAFF.form) && !lostOne.ok && lostOne.error === MISSING, J(lostOne));
  await sql`UPDATE public_form_submissions SET owner = NULL WHERE ref = ${STAFF.ref}`;

  const OLD = "owner.old@example.org", KEPT = "owner.kept@example.org";
  for (const [u, n] of [[OLD, "Owen Old"], [KEPT, "Kit Kept"]]) await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${n}, 'director', TRUE, FALSE, '{}'::jsonb)`;
  await save({ owner: OLD });
  const preMerge = (await read(WORKSHOP.ref)).submission;
  await new Promise((r) => setTimeout(r, 10));
  const merged = await PE.adminMergePeople.run({ body: { keep: KEPT, absorb: OLD }, session: SUPER });
  const afterMerge = (await read(WORKSHOP.ref)).submission;
  check("merging the owner's account moves the ownership to the kept account", merged.ok && afterMerge.owner === KEPT && afterMerge.ownerName === "Kit Kept", J([merged, afterMerge.owner]));
  /* SESSION3-AFTER line 16 — the move touches updated_at, and a status-only save never writes an owner it did not name:
     not the absorbed one a merge replaced, and not one whose account a plain removal took away. */
  check("SESSION3-AFTER 16: the merge's owner move touches the answer's updated_at",
    merged.ok && afterMerge.updatedAt > preMerge.updatedAt, J([preMerge.updatedAt, afterMerge.updatedAt]));
  const staleAfterMerge = await save({ expectedUpdatedAt: preMerge.updatedAt });
  check("SESSION3-AFTER 16: a status-only save holding the pre-merge copy is refused as out of date",
    !staleAfterMerge.ok && /changed/i.test(staleAfterMerge.error || ""), J(staleAfterMerge));
  const statusOnlyAfterMerge = await run("adminSetPublicSubmission", { ref: WORKSHOP.ref, status: afterMerge.status }, SUPER);
  check("SESSION3-AFTER 16: a status-only save after the merge lands and leaves the kept owner in place",
    statusOnlyAfterMerge.ok && (await read(WORKSHOP.ref)).submission.owner === KEPT, J(statusOnlyAfterMerge));
  const GONE = "owner.gone@example.org";
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${GONE}, 'Gail Gone', 'director', TRUE, FALSE, '{}'::jsonb)`;
  await save({ owner: GONE });
  await sql`DELETE FROM people WHERE username = ${GONE}`;
  const afterRemoval = (await read(WORKSHOP.ref)).submission;
  check("SESSION3-AFTER 16: removing the owner's account leaves the answer with no owner",
    afterRemoval.owner === "", J(afterRemoval.owner));
  /* SESSION3-AFTER line 17 — the in-write stamp compare is a timestamptz compare, so a stamp read in a session
     with one TimeZone still matches in a session with another; the text compare it replaced does not. */
  await sql`SET TIME ZONE 'America/Chicago'`;
  const stampChi = (await sql`SELECT updated_at::text AS stamp FROM public_form_submissions WHERE ref = ${WORKSHOP.ref}`)[0].stamp;
  await sql`SET TIME ZONE 'Pacific/Kiritimati'`;
  const cmpText = (await sql`SELECT (updated_at::text = ${stampChi}) AS eq FROM public_form_submissions WHERE ref = ${WORKSHOP.ref}`)[0].eq;
  const cmpTs = (await sql`SELECT (updated_at = ${stampChi}::timestamptz) AS eq FROM public_form_submissions WHERE ref = ${WORKSHOP.ref}`)[0].eq;
  await sql`RESET TIME ZONE`;
  check("SESSION3-AFTER 17: a stamp read under one TimeZone matches as timestamptz under another, where the text compare fails",
    cmpTs === true && cmpText === false, J({ stampChi, cmpText, cmpTs }));
  const statusAfterRemoval = await run("adminSetPublicSubmission", { ref: WORKSHOP.ref, status: afterRemoval.status }, SUPER);
  check("SESSION3-AFTER 16: a status-only save after that removal lands, and does not write the removed owner back",
    statusAfterRemoval.ok && (await read(WORKSHOP.ref)).submission.owner === "", J(statusAfterRemoval));
  await save({ owner: "" });
  await sql`DELETE FROM people WHERE username = ${KEPT}`;
  check("every save above left the count of email rows where it was", (await mails()) === mail0, J([mail0, await mails()]));

  /* The migration, run again on a database that already has it, and its rollback, run and then undone by running it once more. */
  const fileOf = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
  const MIG = fileOf("netlify/database/migrations/039_form_answer_owner/migration.sql"), BACK = fileOf("netlify/database/rollbacks/039_form_answer_owner.sql");
  const raw = async (text) => { for (const st of text.replace(/--.*$/gm, "").split(";").map((x) => x.trim()).filter(Boolean)) await sql(Object.assign([st], { raw: [st] })); };
  const shapeOf = async () => J(await sql`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'public_form_submissions' ORDER BY column_name`);
  const held = await save({ owner: PLAIN.u, due: "2026-12-05" });
  const shape0 = await shapeOf();
  await raw(MIG);
  const again = (await read(WORKSHOP.ref)).submission;
  check("a second run of the migration changes nothing", held.ok && (await shapeOf()) === shape0 && again.owner === PLAIN.u && again.due === "2026-12-05", J(again));
  check("...and it only adds", !/\b(DROP|TRUNCATE|UPDATE|DELETE FROM)\b/.test(MIG.replace(/--.*$/gm, "")));
  await raw(BACK);
  const cols = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'public_form_submissions' AND column_name IN ('owner', 'due_on')`;
  const words = (await sql`SELECT answers FROM public_form_submissions WHERE ref = ${WORKSHOP.ref}`)[0];
  check("its rollback takes the two columns off and keeps the answer's words", cols.length === 0 && J(words.answers) === J(WORKSHOP.answers), J(cols));
  await raw(MIG);
  const reread = (await read(WORKSHOP.ref)).submission;
  check("...and an older answer reads as before once it runs again", reread.owner === "" && reread.due === "" && reread.late === false, J(reread));
  await sql`UPDATE public_form_submissions SET owner = NULL, due_on = NULL`;
}

head("9. The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const cut = (src, a, b) => { const i = src.indexOf(a); const j = i === -1 ? -1 : src.indexOf(b, i); return i === -1 || j === -1 ? null : src.slice(i, j + b.length); };
function mockParts(src) {
  const c = (a, b) => { const i = src.indexOf(a), j = i === -1 ? -1 : src.indexOf(b, i); return i === -1 || j === -1 ? null : src.slice(i, j); };
  const p = {
    twin: [cut(src, "  /* MAILTPL:START */", "  /* MAILTPL:END */"), cut(src, "  /* VOLCORE:START */", "  /* VOLCORE:END */"),
      cut(src, "  /* INVITECORE:START */", "  /* INVITECORE:END */")],
    helpers: [c("  var GRANT_CATALOGUE = [", "  /* A GRANT ONLY EVER WIDENS"), cut(src, "  var AREA_IDS = [", "];"),
      c("  /* WHO MAY DO WHAT ON THE WEBSITE (Mock half), PUBLIC-SITE-PERMISSIONS", "  /* The lazy half of the image purge."),
      c("    function mockKnownArea(raw) {", "    /* WHAT A DIRECTORATE CELL"),
      c("  var CHOICE_MAX = 80, CHOICE_LIMIT = 200;", "  /* ONE CHECKBOX PER ROLE"), c("    function mockMailBox(s)", "    /* twin of cleanIds"),
      c("    var MOCK_OPEN_FLOOR = 5", "    /* twin of ownersView */")],
    section: c("    /* ---------- WHO READS THE WEBSITE'S APPLICATIONS", "    /* ---------- EMAIL OPEN COUNTS — the Mock's half of netlify/actions/opens.mjs"),
    handlers: [c("      /* ------------------------------------------------- WHO MAY DO WHAT ON THE WEBSITE (Mock half)",
      "      /* ------------------------------------------------- THE SIX, 1 August 2026 (Mock half)"),
      c("      /* ACCOUNT INVITATIONS — twins of netlify/actions/invites.mjs (INVITE-21OCT).",
        "      /* THE INTRANET'S EMAIL — twin of netlify/actions/mail.mjs (WELCOME-EMAIL, 8 October 2026).")],
  };
  if (p.twin.some((x) => !x) || p.helpers.some((x) => !x) || !p.section || p.handlers.some((x) => !x)) return null;
  return { twin: p.twin.join("\n"), helpers: p.helpers.join("\n"), section: p.section, handlers: p.handlers.join("\n") };
}
function buildMock(parts) {
  const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  const body = parts.twin + "\n" + parts.helpers + "\n" + parts.section +
    "\nreturn { handle: function (action, p, s, rec, u) {\n" + parts.handlers + "\nreturn undefined; } };";
  return new Function("fmt", "edt", "shownName", "put", "quietPut", "done", "FIELD_REG", "crypto", "btoa", body)(
    fmt, (key, text) => text, shownName, () => {}, () => {}, (o) => o, { fields: FIELDS }, globalThis.crypto, globalThis.btoa);
}
const parts = mockParts(appSrc);
const ACTIONS9 = ["adminPublicSubmissions", "adminPublicSubmission", "adminPublicFile", "adminLinkPublicLetter", "adminSetPublicSubmission",
  "adminPublicSitePermissions", "adminSetPublicSitePermissions", "adminInviteCreate", "adminHiringLifecycle", "adminHiringSettings", "adminSaveHiringSettings", "adminHiringDecisionPreview", "adminSetHiringDecision", "adminHiringTrainingPreview", "adminHiringAttendance", "adminBindHiringAccount", "adminHiringMailPreview", "adminHiringMailAct", "adminHiringCycles", "adminSaveHiringCycle", "adminActivateHiringCycle", "adminAssignHiringCycle", "adminSetHiringDefaultOwner"];
check("the Mock's website-forms and hiring lifecycle handlers are found in app.js",
  !!parts && ACTIONS9.every((a) => parts.handlers.includes(`action === "${a}"`)));
check("SESSION3-AFTER 16: the Mock's merge move touches updatedAt, and its status save writes the owner only when named",
  appSrc.includes("if (r.owner === ab) { r.owner = kp; r.updatedAt = new Date().toISOString(); }") &&
  appSrc.includes("if (wfOwnerNamed) { if (wfOwner) wfCur.owner = wfOwner; else delete wfCur.owner; }"));
const SESS = { PLAIN, EXEC, GRANT, SUPER, MEMBER };
async function serverSide9() {
  await sql`DELETE FROM mail_outbox`;
  await sql`DELETE FROM account_invites`;
  await sql`DELETE FROM public_form_letter_links`;
  await sql`DELETE FROM kv WHERE key IN ('publicsite_permissions', 'invite_settings', 'invite_mail_words', 'email_owner_accounts')`;
  return {
    call: async (a, b, who) => clone(await (IR[a] || HR[a] || R[a]).run({ body: { action: a, ...clone(b) }, session: SESS[who] })),
    person: async (u, active, test) => { await sql`UPDATE people SET active = ${active}, profile = CASE WHEN ${test}::boolean THEN COALESCE(profile, '{}'::jsonb) || '{"test":true}'::jsonb ELSE COALESCE(profile, '{}'::jsonb) - 'test' END WHERE username = ${u}`; },
    legacyInvite: async ref => { await sql`UPDATE account_invites SET tier='director',created_by=${SUPER.u} WHERE source_ref=${ref}`; },
    trainingEvent: async event => { await sql`INSERT INTO events(id,data) VALUES(${event.id},${JSON.stringify(event)}::jsonb)`; },
  };
}
/* The Mock starts from the very rows the server holds, written in its own shape, and never seeds its demo answers over them. */
const iso = (t) => (t ? new Date(t).toISOString() : t);
const SUBS = (await sql`SELECT * FROM public_form_submissions ORDER BY received_at`).map((x) => ({ ref: x.ref, form: x.form, formTitle: x.form_title,
  version: x.form_version, anonymous: !!x.anonymous, columns: x.columns, answers: x.answers, optionIds: x.option_ids || {}, files: x.files || [],
  receivedAt: iso(x.received_at), status: x.status, note: x.note || "", updatedAt: iso(x.updated_at), cycleId: x.cycle_id || "", cycleLabel: "", cycleSource: x.cycle_source || "unassigned" }));
const FILES = (await sql`SELECT ref, file_id, data FROM public_form_files`).map((f) => ({ ref: f.ref, fileId: f.file_id, data: f.data }));
const HIRING_STATES9 = Object.fromEntries((await sql`SELECT * FROM hiring_application_state`).map(x => [x.ref, { ref:x.ref, revision:x.revision, decision:x.decision, decisionRevision:x.decision_revision, accountUsername:x.account_username || "" }]));
const CYCLE_CONFIG9 = await cfg();
for (const key of ["ok","canManage","forms"]) delete CYCLE_CONFIG9[key];
function mockSide9(p) {
  const M = buildMock(p);
  const s = { users: {}, mailOutbox: [], invites: [], fieldChoices: {}, emailOwners: [], public_form_seed: 1e9,
    hiringLifecycle: { settings: {}, states: clone(HIRING_STATES9), attendance: {} }, hiring: clone(CYCLE_CONFIG9), public_form_submissions: clone(SUBS), public_form_files: clone(FILES), public_form_letter_links: [] };
  for (const [u, n, t, prof] of PEOPLE) s.users[u] = { name: n, active: true, profile: clone(prof), tier: t, admin: t !== "member" };
  return {
    M, s,
    call: async (a, b, who) => {
      const u = SESS[who].u, r = await M.handle(a, clone(b), s, s.users[u], u);
      if (r === undefined) throw new Error(`the Mock did not answer ${a}`);
      return clone(r);
    },
    person: async (u, active, test) => { const r = s.users[u]; r.active = active; if (test) r.profile.test = true; else delete r.profile.test; },
    legacyInvite: async ref => { for (const row of s.invites) if (row.source_ref === ref) { row.tier = "director"; row.created_by = SUPER.u; } },
    trainingEvent: async event => { s.events = (s.events || []).concat([clone(event)]); },
  };
}
async function script9(side) {
  const steps = [], ids = {};
  let k = 0;
  const go = async (name, a, b, who) => {
    const r = await side.call(a, b, who);
    steps.push([name, r]);
    if (r && r.invite && r.invite.id && !ids[r.invite.id]) ids[r.invite.id] = `INV-${++k}`;
    return r;
  };
  await go("an authorized hiring cycle read", "adminHiringCycles", {}, "EXEC");
  await go("a plain director cannot read hiring cycles", "adminHiringCycles", {}, "PLAIN");
  await go("an application grant cannot configure hiring", "adminSaveHiringCycle", { label: "No", reason: "No", expectedVersion: 0 }, "GRANT");
  await go("an application grant cannot set a default owner", "adminSetHiringDefaultOwner", { form: "staff-application", owner: "dir.exec@example.org", reason: "No", expectedVersion: 0 }, "GRANT");
  await go("a Super sets the staff form's default owner", "adminSetHiringDefaultOwner", { form: "staff-application", owner: "dir.exec@example.org", reason: "Fictional default owner", expectedVersion: CYCLE_CONFIG9.version }, "SUPER");
  await go("the default owner, read back", "adminHiringCycles", {}, "EXEC");
  await go("an owner who cannot read the form is refused as a default", "adminSetHiringDefaultOwner", { form: "staff-application", owner: "dir.plain@example.org", reason: "Fictional refusal", expectedVersion: CYCLE_CONFIG9.version + 1 }, "SUPER");
  await go("a stale default owner save is refused", "adminSetHiringDefaultOwner", { form: "staff-application", owner: "dir.grant@example.org", reason: "Fictional stale", expectedVersion: 0 }, "SUPER");
  await go("a form that is not a hiring form is refused as a default", "adminSetHiringDefaultOwner", { form: "workshop-request", owner: "dir.exec@example.org", reason: "Fictional refusal", expectedVersion: CYCLE_CONFIG9.version + 1 }, "SUPER");
  await side.person(EXEC.u, false, false);
  await go("the default, after its owner is suspended, shows why it is not applied", "adminHiringCycles", {}, "SUPER");
  await side.person(EXEC.u, true, false);
  await go("the staff application keeps its own owner under a default", "adminPublicSubmission", { ref: STAFF.ref }, "EXEC");
  await go("a Super clears the staff form's default owner", "adminSetHiringDefaultOwner", { form: "staff-application", owner: "", reason: "Fictional clear", expectedVersion: CYCLE_CONFIG9.version + 1 }, "SUPER");
  await go("an Executive reads the private hiring lifecycle", "adminHiringLifecycle", { ref: STAFF.ref }, "EXEC");
  await go("a plain director cannot read the private hiring lifecycle", "adminHiringLifecycle", { ref: STAFF.ref }, "PLAIN");
  await go("a member cannot read the private hiring lifecycle", "adminHiringLifecycle", { ref: STAFF.ref }, "MEMBER");
  await go("a letter has no application lifecycle", "adminHiringLifecycle", { ref: LETTERS.ref }, "SUPER");
  const setup = await go("a Super reads disabled hiring setup defaults", "adminHiringSettings", { cycleId: CYCLE_A }, "SUPER");
  await go("an Executive cannot configure hiring email", "adminHiringSettings", { cycleId: CYCLE_A }, "EXEC");
  await go("an application grant cannot configure hiring email", "adminSaveHiringSettings", { cycleId: CYCLE_A, settings: setup.settings, reason: "No", expectedVersion: 0 }, "GRANT");
  await go("a private progress field is refused outside receipt Message", "adminSaveHiringSettings", { cycleId: CYCLE_A, settings: { ...setup.settings, acceptedBody: "Open {link}" }, reason: "Fictional validation", expectedVersion: 0 }, "SUPER");
  await go("disabled hiring settings save with a version and reason", "adminSaveHiringSettings", { cycleId: CYCLE_A, settings: setup.settings, reason: "Fictional disabled setup", expectedVersion: 0 }, "SUPER");
  await go("a stale hiring setup save is refused", "adminSaveHiringSettings", { cycleId: CYCLE_A, settings: setup.settings, reason: "Fictional stale setup", expectedVersion: 0 }, "SUPER");
  await go("a hiring decision needs a valid explicit outcome", "adminHiringDecisionPreview", { ref: STAFF.ref, decision: "done" }, "EXEC");
  const decision = await go("accepted email preview uses stored answers and actual cycle", "adminHiringDecisionPreview", { ref: STAFF.ref, decision: "accepted" }, "EXEC");
  await go("a stale decision preview cannot change an outcome", "adminSetHiringDecision", { ref: STAFF.ref, decision: "accepted", confirm: "accepted", expectedRevision: decision.preview.revision, previewKey: "stale" }, "EXEC");
  await go("reconfirming an accepted decision creates no duplicate email", "adminSetHiringDecision", { ref: STAFF.ref, decision: "accepted", confirm: "accepted", expectedRevision: decision.preview.revision, previewKey: decision.preview.previewKey }, "EXEC");
  await go("training must select a stored published Event", "adminHiringTrainingPreview", { ref: STAFF.ref, eventId: "made-up" }, "EXEC");
  await go("attendance requires the exact assigned session", "adminHiringAttendance", { ref: STAFF.ref, eventId: "made-up", completed: true, expectedRevision: decision.preview.revision, reason: "Fictional validation" }, "EXEC");
  await go("an Executive cannot bind an existing account", "adminBindHiringAccount", { ref: STAFF.ref, username: MEMBER.u, expectedRevision: decision.preview.revision, reason: "Fictional validation", confirm: "bind-account" }, "EXEC");
  const reject = await go("an explicit rejection email preview", "adminHiringDecisionPreview", { ref: STAFF.ref, decision: "rejected" }, "EXEC");
  const rejected = await go("a confirmed rejection queues held mail without creating People", "adminSetHiringDecision", { ref: STAFF.ref, decision: "rejected", confirm: "rejected", expectedRevision: reject.preview.revision, previewKey: reject.preview.previewKey }, "EXEC");
  const heldId = rejected.lifecycle.mail.find(m => m.kind === "hir_reject").id;
  const held = await go("private held hiring mail has a protected preview", "adminHiringMailPreview", { id: heldId }, "EXEC");
  await go("held mail cannot approve while sender setup is disabled", "adminHiringMailAct", { id: heldId, act: "approve", confirm: "approve", previewKey: held.preview.previewKey }, "EXEC");
  await go("reviewed held mail can be removed without sending", "adminHiringMailAct", { id: heldId, act: "remove", confirm: "remove", previewKey: held.preview.previewKey }, "EXEC");
  await side.trainingEvent({ id: "suite-hiring-event", name: "Fictional Required Training", date: "2030-02-01", start: "18:00", end: "19:00", where: "Example Room", status: "published" });
  await go("one actual required session and optional reminder save without enabling mail", "adminSaveHiringSettings", { cycleId: CYCLE_A, settings: { ...setup.settings, trainingEventId: "suite-hiring-event", reminderHours: 24 }, reason: "Fictional disabled session setup", expectedVersion: 1 }, "SUPER");
  const acceptAgain = await go("a later acceptance uses a new current preview", "adminHiringDecisionPreview", { ref: STAFF.ref, decision: "accepted" }, "EXEC");
  await go("a confirmed acceptance keeps earlier rejected mail removed", "adminSetHiringDecision", { ref: STAFF.ref, decision: "accepted", confirm: "accepted", expectedRevision: acceptAgain.preview.revision, previewKey: acceptAgain.preview.previewKey }, "EXEC");
  await go("a plain director's Website Forms", "adminPublicSubmissions", {}, "PLAIN");
  await go("an Executive director's staff applications", "adminPublicSubmissions", { form: "staff-application" }, "EXEC");
  await go("a super admin's Website Forms", "adminPublicSubmissions", {}, "SUPER");
  await go("a super admin's new answers", "adminPublicSubmissions", { status: "new" }, "SUPER");
  await go("a super admin's archived answers", "adminPublicSubmissions", { status: "archived" }, "SUPER");
  await go("a member's Website Forms", "adminPublicSubmissions", {}, "MEMBER");
  await go("a granted director's Website Forms", "adminPublicSubmissions", {}, "GRANT");
  for (const who of ["PLAIN", "EXEC", "GRANT", "SUPER"]) {
    for (const f of [STAFF, VOLUNTEER, LETTERS, WORKSHOP, LIST]) await go(`${who} opens the ${f.form}`, "adminPublicSubmission", { ref: f.ref }, who);
  }
  await go("a ref that is not one", "adminPublicSubmission", { ref: "x" }, "SUPER");
  await go("a ref that is not on the site", "adminPublicSubmission", { ref: "suite-zz-0001" }, "SUPER");

  await go("the résumé, opened by Executive", "adminPublicFile", { ref: STAFF.ref, fileId: fid("rileyResume") }, "EXEC");
  await go("a file that never arrived whole", "adminPublicFile", { ref: VOLUNTEER.ref, fileId: fid("morganResume") }, "EXEC");
  await go("the résumé, asked for by a plain director", "adminPublicFile", { ref: STAFF.ref, fileId: fid("rileyResume") }, "PLAIN");
  await go("a file id that is not one", "adminPublicFile", { ref: STAFF.ref, fileId: "x" }, "SUPER");
  await go("a file the answer does not carry", "adminPublicFile", { ref: STAFF.ref, fileId: fid("rileyCover") }, "SUPER");
  await go("the letter that was thrown away", "adminPublicFile", { ref: LETTERS.ref, fileId: fid("averyLetter") }, "SUPER");

  const L = (b) => ({ letter: LETTERS.ref, application: STAFF.ref, linked: true, ...b });
  await go("a letter put with an application", "adminLinkPublicLetter", L({}), "EXEC");
  await go("...and put with it again", "adminLinkPublicLetter", L({}), "EXEC");
  await go("the application, with its letter", "adminPublicSubmission", { ref: STAFF.ref }, "EXEC");
  await go("the letter, with its application", "adminPublicSubmission", { ref: LETTERS.ref }, "EXEC");
  for (const [what, b] of [["a letter with a letter", { application: LETTERS.ref }], ["a letter with a workshop request", { application: WORKSHOP.ref }],
    ["a workshop request as the letter", { letter: WORKSHOP.ref }], ["linked as a word", { linked: "yes" }], ["a letter ref that is not one", { letter: "x" }]]) {
    await go(what, "adminLinkPublicLetter", L(b), "SUPER");
  }
  await go("a plain director putting a letter with an application", "adminLinkPublicLetter", L({}), "PLAIN");
  await go("the letter taken off", "adminLinkPublicLetter", L({ linked: false }), "EXEC");
  await go("the application, its letter gone", "adminPublicSubmission", { ref: STAFF.ref }, "EXEC");

  const S = (ref, status, o = {}) => ({ ref, status, ...o });
  await go("a workshop request marked done", "adminSetPublicSubmission", S(WORKSHOP.ref, "done"), "PLAIN");
  await go("an email-list request marked subscribed", "adminSetPublicSubmission", S(LIST.ref, "subscribed"), "SUPER");
  await go("a status that is not one", "adminSetPublicSubmission", S(WORKSHOP.ref, "maybe"), "PLAIN");
  await go("seen, on an email-list request", "adminSetPublicSubmission", S(LIST.ref, "seen"), "SUPER");
  const seen = await go("an application marked seen, with a note", "adminSetPublicSubmission", S(STAFF.ref, "seen", { note: "Phoned about hours." }), "EXEC");
  await go("a change made over somebody else's", "adminSetPublicSubmission", S(STAFF.ref, "done", { expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }), "EXEC");
  await go("a change made from the answer as last seen", "adminSetPublicSubmission",
    S(STAFF.ref, "done", { expectedUpdatedAt: seen && seen.submission && seen.submission.updatedAt }), "EXEC");
  await go("a plain director marking an application", "adminSetPublicSubmission", S(STAFF.ref, "archived"), "PLAIN");
  await go("a super admin's done answers", "adminPublicSubmissions", { status: "done" }, "SUPER");

  /* The owner and due date: the same rules and the same sentences in both halves. */
  const OW = (b) => S(WORKSHOP.ref, "done", b);
  await go("an owner and a due date saved", "adminSetPublicSubmission", OW({ owner: PLAIN.u, due: "2026-12-04" }), "SUPER");
  await go("the answer read back, with who may own it", "adminPublicSubmission", { ref: WORKSHOP.ref }, "PLAIN");
  await go("a save of the status alone leaves both", "adminSetPublicSubmission", OW({}), "PLAIN");
  await go("Assigned to Me, for the owner", "adminPublicSubmissions", { mine: true }, "PLAIN");
  await go("Assigned to Me, for anybody else", "adminPublicSubmissions", { mine: true }, "SUPER");
  await go("an owner who is a member", "adminSetPublicSubmission", OW({ owner: MEMBER.u }), "SUPER");
  await go("an owner not on the roster", "adminSetPublicSubmission", OW({ owner: "nobody.here@example.org" }), "SUPER");
  await go("an owner who is a member granted the applications", "adminSetPublicSubmission", S(STAFF.ref, "done", { owner: MEMBER.u }), "SUPER");
  await go("an owner who cannot read this form", "adminSetPublicSubmission", S(STAFF.ref, "done", { owner: PLAIN.u }), "SUPER");
  await side.person(EXEC.u, false, false);
  await go("an owner whose account is suspended", "adminSetPublicSubmission", OW({ owner: EXEC.u }), "SUPER");
  await go("who may own it, the suspended account gone", "adminPublicSubmission", { ref: WORKSHOP.ref }, "SUPER");
  await side.person(EXEC.u, true, true);
  await go("an owner who is a test account", "adminSetPublicSubmission", OW({ owner: EXEC.u }), "SUPER");
  await side.person(EXEC.u, true, false);
  for (const [what, due] of [["a word", "soon"], ["a day that is not one", "2026-02-31"], ["another shape", "12/04/2026"], ["a year typed short", "0026-12-04"], ["year zero", "0000-01-01"]]) {
    await go(`a due date that is ${what}`, "adminSetPublicSubmission", OW({ due }), "SUPER");
  }
  await go("an owner over somebody else's change", "adminSetPublicSubmission", OW({ owner: GRANT.u, expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }), "SUPER");
  await go("after every refusal, still the same owner and date", "adminPublicSubmission", { ref: WORKSHOP.ref }, "SUPER");
  await go("a date already past, on a finished answer, is not late", "adminSetPublicSubmission", OW({ due: "2020-01-01" }), "SUPER");
  await go("a date already past, on an open answer, is late", "adminSetPublicSubmission", S(WORKSHOP.ref, "seen"), "SUPER");
  await go("the owner and date taken off", "adminSetPublicSubmission", OW({ owner: "", due: "" }), "SUPER");
  await go("the email list given to a plain director", "adminSetPublicSubmission", S(LIST.ref, "subscribed", { owner: PLAIN.u }), "SUPER");

  const P = (b) => ({ reason: "The suite's own change.", firstName: true, expectedVersion: 0, grants: { member: [], director: DEF }, ...b });
  await go("who may do what, read by a super admin", "adminPublicSitePermissions", {}, "SUPER");
  await go("...and by a plain director", "adminPublicSitePermissions", {}, "PLAIN");
  for (const [what, b] of [["no reason", { reason: " " }], ["a member given a form's answers", { grants: { member: ["forms.read:workshop-request"], director: DEF } }],
    ["an out-of-date version", { expectedVersion: 3 }], ["a hiring form ticked for directors", { grants: { member: [], director: DEF.concat("forms.read:staff-application") } }],
    ["a permission that is not one", { grants: { member: ["site.fly"], director: DEF } }], ["no first-name choice", { firstName: undefined }]]) {
    await go(`a save with ${what}`, "adminSetPublicSitePermissions", P(b), "SUPER");
  }
  await go("a save that takes the email list from directors", "adminSetPublicSitePermissions", P({ grants: GOOD }), "SUPER");
  await go("a save that hides first names", "adminSetPublicSitePermissions", P({ grants: GOOD, firstName: false, expectedVersion: 1 }), "SUPER");
  await go("who may do what, read back", "adminPublicSitePermissions", {}, "SUPER");
  await go("a plain director's Website Forms afterwards", "adminPublicSubmissions", {}, "PLAIN");
  await go("Assigned to Me, after the email list was taken from directors", "adminPublicSubmissions", { mine: true }, "PLAIN");
  await go("a plain director marking the email list afterwards", "adminSetPublicSubmission", S(LIST.ref, "pending"), "PLAIN");

  const A = (b) => ({ tier: "member", how: "link", username: "riley.example@example.org", application: STAFF.ref, as: "Staff", ...b });
  await go("a plain director approving an application", "adminInviteCreate", A({}), "PLAIN");
  await go("approving with Staff or Volunteer blank", "adminInviteCreate", A({ as: "" }), "EXEC");
  await go("approving a letter", "adminInviteCreate", A({ application: LETTERS.ref }), "EXEC");
  await go("approving a ref that is not one", "adminInviteCreate", A({ application: "x" }), "EXEC");
  await go("approving an application as a director", "adminInviteCreate", A({ tier: "director" }), "SUPER");
  await go("a staff application approved as Staff", "adminInviteCreate", A({ fields: { memberType: "Volunteer" } }), "EXEC");
  await go("a volunteer application approved by email", "adminInviteCreate",
    A({ username: "morgan.example@example.org", application: VOLUNTEER.ref, how: "email" }), "SUPER");
  await go("the same application approved again", "adminInviteCreate", A({}), "EXEC");
  await go("the application, with its invitation", "adminPublicSubmission", { ref: STAFF.ref }, "EXEC");
  await go("the volunteer application, with its invitation", "adminPublicSubmission", { ref: VOLUNTEER.ref }, "SUPER");
  await side.legacyInvite(STAFF.ref);
  await go("a Director cannot preview cancellation of another creator's legacy Director invite", "adminHiringDecisionPreview", { ref: STAFF.ref, decision: "rejected" }, "EXEC");
  await go("a Director cannot confirm cancellation of an unseen legacy invite", "adminSetHiringDecision", { ref: STAFF.ref, decision: "rejected", confirm: "rejected", expectedRevision: 3, previewKey: "forged" }, "EXEC");
  const superReject = await go("a Super reviews the exact legacy invitation cancellation", "adminHiringDecisionPreview", { ref: STAFF.ref, decision: "rejected" }, "SUPER");
  await go("a Super can confirm the reviewed legacy invitation cancellation", "adminSetHiringDecision", { ref: STAFF.ref, decision: "rejected", confirm: "rejected", expectedRevision: superReject.preview.revision, previewKey: superReject.preview.previewKey }, "SUPER");
  return { steps, ids };
}
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
function norm9(v, ids) {
  if (Array.isArray(v)) return v.map((x) => norm9(x, ids));
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) {
      o[k] = k === "until" ? "UNTIL" : k === "expiresAt" && v[k] ? "EXPIRY" : k === "previewKey" ? "PREVIEW" : norm9(v[k], ids);
      /* Messages inserted in one transaction share created_at; their opaque random IDs are
         only a presentation tie-breaker. Compare the same intents, not their random order. */
      if (k === "mail" && Array.isArray(o[k])) o[k].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    }
    if (typeof o.id === "string" && /^m-[A-Za-z0-9_-]{12}$/.test(o.id)) o.id = "MAILID";
    return o;
  }
  if (typeof v === "string") {
    let s = v;
    for (const [id, name] of Object.entries(ids)) s = s.split(id).join(name);
    s = s.replace(/#t=[A-Za-z0-9_-]{43}/g, "#t=TOKEN").replace(/\/o\/(\w+)\/([\w-]+)\/[A-Za-z0-9_-]{22,64}\.gif/g, "/o/$1/$2/CODE.gif");
    return ISO.test(s) ? "T" : s;
  }
  return v;
}
function firstDiff(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) { const d = firstDiff(a[k], b[k], `${p}.${k}`); if (d) return d; }
  }
  return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 160)} · Mock ${String(JSON.stringify(b)).slice(0, 160)}`;
}
const compare9 = (srv, mock) => srv.steps.map(([name, r], i) => [name, firstDiff(norm9(r, srv.ids), norm9(mock.steps[i] ? mock.steps[i][1] : null, mock.ids))]);
if (parts) {
  let srv = null, mock = null, why = "";
  try { srv = await script9(await serverSide9()); } catch (e) { why = "the server: " + (e && e.stack || e); }
  try { mock = await script9(mockSide9(parts)); } catch (e) { why = why || "the Mock: " + (e && e.stack || e); }
  check("the same script ran to its end on the server and in the Mock", !!srv && !!mock && srv.steps.length === mock.steps.length, why);
  if (srv && mock) {
    for (const [name, diff] of compare9(srv, mock)) check(`same answer: ${name}`, !diff, diff || "");
    const st = Object.fromEntries(srv.steps);
    for (const side of [srv, mock]) {
      const reviewed = Object.fromEntries(side.steps)["a confirmed acceptance keeps earlier rejected mail removed"];
      check("disabled automation holds the decision and actual Central Time reminder in both halves", reviewed?.lifecycle?.mail.some(m => m.kind === "hir_accept" && m.state === "pending") && reviewed.lifecycle.mail.some(m => m.kind === "hir_training_remind" && m.state === "pending" && new Date(m.sendAfter).toISOString() === "2030-02-01T00:00:00.000Z"));
    }
    check("...and the facts under it: a plain director refused the application, Executive approving it, the letter taken off",
      st["PLAIN opens the staff-application"].error === MISSING && st["a staff application approved as Staff"].ok === true &&
      st["the letter taken off"].linked === false && !(st["the application, its letter gone"].letters || []).length, J(st["the letter taken off"]));
    const word = "Letter {letter} put with application {application}";
    const broken = { ...parts, handlers: parts.handlers.split(word).join("Letter {letter} put on application {application}") };
    let caught = false;
    try { caught = broken.handlers !== parts.handlers && compare9(srv, await script9(mockSide9(broken))).some(([, d]) => d); } catch { caught = true; }
    check("...and a Mock planted with one wrong word in its Change History line is caught", caught);
  }
}

head("10. What a director's Change History keeps");
/* XSEC-4 Build 3, 25 October 2026. Change History is tier admin (adminEdits, adminEditsCsv in api.mjs), so every director
   reads every row of it, a director the application is hidden from included. Every call in sections 4 to 8 went through
   logged(), above; here the whole table is read back. The words come from the fixtures, never typed here: every answer
   of four characters or more (a ranking is the form's options, and the director chooses from it), every file's name, the
   confidential column's id and a director's note. An applicant's address may be the target of an approval, the
   invitation it made, and nothing else. */
{
  const rows = await sql`SELECT action, target, summary, label, prev, next FROM edits ORDER BY id`;
  const FORMS = [STAFF, VOLUNTEER, LETTERS, WORKSHOP, LIST];
  const said = [...new Set(FORMS.flatMap((f) => Object.values(f.answers).filter((v) => typeof v === "string" && v.length >= 4)))];
  const addresses = said.filter((v) => v.includes("@"));
  const words = [...new Set(said.filter((v) => !v.includes("@")).concat(FORMS.flatMap((f) => (f.files || []).map((x) => x.name)),
    STAFF.columns.filter((c) => c.confidential).map((c) => c.id), ["Called them back."]))];
  const ALL = ["action", "target", "summary", "label", "prev", "next"];
  const text = (row, keys) => keys.map((k) => (row[k] == null ? "" : typeof row[k] === "string" ? row[k] : JSON.stringify(row[k]))).join("\n");
  const held = rows.flatMap((row) => words.filter((w) => text(row, ALL).includes(w)).map((w) => `${row.action}: ${w}`));
  const placed = rows.flatMap((row) => addresses.filter((a) => text(row, row.action === "adminInviteCreate" ? ALL.filter((k) => k !== "target") : ALL)
    .includes(a)).map((a) => `${row.action}: ${a}`));
  const kept = new Set(rows.map((row) => row.action));
  check("the suite's calls left rows in Change History: one for every action that answered with a log line, an approval and a file opened among them",
    rows.length > 0 && drove.has("adminInviteCreate") && drove.has("adminPublicFile") && [...drove].every((a) => kept.has(a)),
    J({ rows: rows.length, drove: [...drove], kept: [...kept] }));
  check(`...and none of them holds an applicant's answer, a file's name, the confidential column or a director's note (${words.length} words, from the fixtures)`,
    words.length >= 10 && !held.length, J(held));
  check("...and an applicant's address is only ever the target of an approval", addresses.length >= 3 && !placed.length &&
    rows.some((row) => row.action === "adminInviteCreate" && addresses.includes(row.target)), J(placed));
}

head("12. Test accounts' answers (3 December 2026)");
/* Nicholas's ask on all three sites: an "Include test accounts" option on Website Forms. An answer is a
   test account's when the address it was sent from is the account's username or one of its other
   addresses (person_alias). Off — the default — the answer is out of the list and its counts, an open
   or a file open answers not here, and every write on it is refused the same way. On, it is listed and
   opened marked test and its file opens; the writes stay refused, because the opened test answer is
   read-only. Unmarking the account makes its answers ordinary again. */
const TESS = "tess.test@example.org", TESS_ALIAS = "tess.alias@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
          VALUES (${TESS}, 'Tess Test', 'member', TRUE, FALSE, '{"test":true}'::jsonb)
          ON CONFLICT (username) DO UPDATE SET profile = EXCLUDED.profile`;
await sql`INSERT INTO person_alias (alias, username) VALUES (${TESS_ALIAS}, ${TESS}) ON CONFLICT (alias) DO NOTHING`;
const TESTAPP = { ref: "suite-sa-0009", form: "staff-application", formTitle: "Staff application", version: 2, anonymous: false,
  columns: [{ id: "name", label: "Name" }, { id: "email", label: "Email" }, { id: "resume", label: "Résumé" }],
  answers: { name: "Tess Test", email: TESS },
  files: [pdfEntry("resume", "tessResume", "tess-resume.pdf", RESUME)],
  receivedAt: "2026-10-24T10:40:00.000Z" };
const TESTVOL = { ref: "suite-va-0009", form: "volunteer-application", formTitle: "Volunteer application", version: 1, anonymous: false,
  columns: [{ id: "name", label: "Name" }, { id: "email", label: "Email" }],
  answers: { name: "Tess Test", email: TESS_ALIAS },
  files: [], receivedAt: "2026-10-24T10:45:00.000Z" };
const staffTotals = async (b) => { const x = await run("adminPublicSubmissions", b, EXEC); return (x.forms || []).filter((f) => f.form === "staff-application")[0]; };
const before12 = await staffTotals({});
r = (await call("publicFormIngest", TESTAPP)).json;
check("a test account's application is stored like any other", r && r.ok && r.stored === "new", J(r));
r = (await call("publicFormIngest", TESTVOL)).json;
check("...and one sent from the account's other address", r && r.ok && r.stored === "new", J(r));
const TP = piecesOf(RESUME);
for (const [i, data] of TP.entries()) await piece(TESTAPP, "tessResume", i, TP.length, data);

r = await run("adminPublicSubmissions", {}, EXEC);
check("the default list keeps both test answers out", !(r.submissions || []).some((s) => s.ref === TESTAPP.ref || s.ref === TESTVOL.ref), J((r.submissions || []).map((s) => s.ref)));
check("...and the form's count is unchanged", (await staffTotals({})).total === before12.total, J(await staffTotals({})));
r = await run("adminPublicSubmissions", { form: "staff-application", includeTest: true }, EXEC);
const tRow = (r.submissions || []).filter((s) => s.ref === TESTAPP.ref)[0];
check("with the option on, the test answer is listed and marked test", !!tRow && tRow.test === true, J(tRow));
check("...the count takes it in", (await staffTotals({ includeTest: true })).total === before12.total + 1);
check("...and a real answer carries no test mark", (r.submissions || []).filter((s) => s.ref === STAFF.ref).every((s) => s.test === undefined));
check("the other-address answer is a test answer too", (await run("adminPublicSubmissions", { form: "volunteer-application", includeTest: true }, EXEC)).submissions.some((s) => s.ref === TESTVOL.ref && s.test === true));

check("opening a test answer without the option answers not here", (await run("adminPublicSubmission", { ref: TESTAPP.ref }, EXEC)).error === MISSING);
r = await run("adminPublicSubmission", { ref: TESTAPP.ref, includeTest: true }, EXEC);
check("...and with the option it opens, marked test", r.ok === true && r.submission.test === true, J(r.submission && r.submission.test));
check("its file without the option answers not here", (await run("adminPublicFile", { ref: TESTAPP.ref, fileId: fid("tessResume") }, EXEC)).error === MISSING);
check("...and with the option the file opens", (await run("adminPublicFile", { ref: TESTAPP.ref, fileId: fid("tessResume"), includeTest: true }, EXEC)).ok === true);

check("a status save on a test answer is refused as not here", (await run("adminSetPublicSubmission", { ref: TESTAPP.ref, status: "seen" }, EXEC)).error === MISSING);
check("...even when the save carries the option", (await run("adminSetPublicSubmission", { ref: TESTAPP.ref, status: "seen", includeTest: true }, EXEC)).error === MISSING);
check("a letter is not put with a test answer", (await run("adminLinkPublicLetter", { letter: LETTERS.ref, application: TESTAPP.ref, linked: true }, EXEC)).error === MISSING);
const tFull = (await run("adminPublicSubmission", { ref: TESTAPP.ref, includeTest: true }, SUPER)).submission;
check("a cycle assignment on a test answer is refused as not here", (await run("adminAssignHiringCycle", { ref: TESTAPP.ref, cycleId: "", expectedUpdatedAt: tFull.updatedAt }, SUPER)).error === MISSING);
check("approving a test answer is refused as not here", (await approve(EXEC, { username: TESS, application: TESTAPP.ref, as: "Staff" })).error === MISSING);
check("...and no invitation was made from it", !(await sql`SELECT id FROM account_invites WHERE source_ref = ${TESTAPP.ref}`).length);

await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) - 'test' WHERE username = ${TESS}`;
r = await run("adminPublicSubmissions", { form: "staff-application" }, EXEC);
check("once the account is unmarked, its answer is an ordinary answer again", (r.submissions || []).some((s) => s.ref === TESTAPP.ref && s.test === undefined));
await sql`UPDATE people SET profile = COALESCE(profile, '{}'::jsonb) || '{"test":true}'::jsonb WHERE username = ${TESS}`;

console.log(`\n${"=".repeat(70)}\nsuite_forms: ${pass} passed, ${fail} failed`);
process.exit(0);
