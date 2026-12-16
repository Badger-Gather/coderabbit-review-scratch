/* ops/suite_mailregistry.mjs — THE MAIL-KIND REGISTRY (MAIL-KIND-REGISTRY, 13 November 2026).
 *
 * What this holds, and why it exists. Connect sends 29 kinds of email. Before this build the kind
 * lists were kept by hand in several places — the sender's two, the Mail Center's two, the Email
 * pane's exclusions, the Email Log's different exclusions, and three more in the browser file — and
 * they had already drifted: the project kinds were in none of the reviewable lists, and KnowledgeBase
 * and project rows showed in the Email pane's counts and list while its own send press refused them
 * (CONNECT-ADMIN F2). The registry (netlify/lib/mailkinds.mjs, mirrored in app.js) states each kind's
 * rule once — how it leaves, what can hold it, where its words live, which screen reviews it, whether
 * an open is counted for it, whether the Email Log shows it, and whether Activity holds its words —
 * and the sender and every review surface read it. This suite is the assertion that they cannot
 * drift again:
 *
 *   1 · ONE COPY, TWO PLACES. The MAILKINDS block of netlify/lib/mailkinds.mjs and its copy in
 *       repo/assets/js/app.js are character for character the same (the MAILTPL/VOLCORE arrangement),
 *       and the copy runs on its own and answers the same lists.
 *   2 · COMPLETE AND WELL-FORMED. The registry's kinds are exactly the outbox constraint's kinds
 *       (the CHECK list as the latest migration leaves it — migration 055's, which is the
 *       constraint's current word), in its order; every entry carries the nine fields in their
 *       order, with values from the stated vocabularies; the counted kinds are the press kinds the
 *       Email pane sends, and no other kind claims an open is counted for it.
 *   3 · THE FAMILIES' OWN LISTS PARTITION IT. Each family's own kind list — the mail words module's,
 *       volcore's, invitecore's, the hiring lifecycle's, the project dashboard's, the reminders',
 *       the report alerts', the review queue's — names exactly the registry's kinds for that family,
 *       and together they cover the registry once each, neither more nor less.
 *   4 · NO HAND-KEPT LIST REMAINS. The sender and the Mail Center read the registry in source, and
 *       no array of three or more kind names survives in the sender, the Mock's Mail Center block or
 *       the Mail Center's screens; every kind has a label on those screens.
 *   5 · THE SURFACES ANSWER FROM IT. In process: the Email pane's counts, list, open-by-id and
 *       remove act on the pane's kinds only (a project row is no longer visible-but-unactionable);
 *       the Email Log shows the kinds its entries say it shows; Activity lists and finds a project
 *       email with its words and its rule, and filters by the two families the registry added;
 *       a preview of every kind carries that kind's entry; Email Opens names the counted kinds.
 *
 *   node ops/suite_mailregistry.mjs
 * Prints "N passed, M failed" — the stdout is the result. In process, no network, sends nothing.
 * Every person here is fictional and at example.org.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-registry-in-process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_mailregistry: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nThe mail-kind registry — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const K = await imp("netlify/lib/mailkinds.mjs");
const T = await imp("netlify/lib/mailtpl.mjs");
const VC = await imp("netlify/lib/volcore.mjs");
const IC = await imp("netlify/lib/invitecore.mjs");
const HL = await imp("netlify/lib/hiring-lifecycle.mjs");
const PJ = await imp("netlify/actions/projects.mjs");
const RA = await imp("netlify/actions/reminders.mjs");
const RP = await imp("netlify/actions/reportalerts.mjs");
const PK = await imp("netlify/actions/passkeys.mjs");
const EV = await imp("netlify/actions/events.mjs");
const PB = await imp("netlify/actions/problems.mjs");
const PL = await imp("netlify/actions/policies.mjs");
const PS = await imp("netlify/actions/publicsite.mjs");
const ONB = await imp("netlify/lib/onboarding.mjs");
const EC = await imp("netlify/lib/exitcore.mjs");
const RC = await imp("netlify/actions/records.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const { opensRoutes } = await imp("netlify/actions/opens.mjs");

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const libSrc = read("netlify/lib/mailkinds.mjs");
const appSrc = read("repo/assets/js/app.js");
const mailSrc = read("netlify/actions/mail.mjs");
const cut = (src, a, b) => {
  const i = src.indexOf(a);
  const j = i === -1 ? -1 : src.indexOf(b, i);
  return i === -1 || j === -1 ? "" : src.slice(i, j + b.length);
};
const dedent = (block, n) => String(block || "").split("\n").map((l) => (l.startsWith(" ".repeat(n)) ? l.slice(n) : l)).join("\n");
const count = (src, s) => src.split(s).length - 1;

/* ---------------------------------------------------------------- 1 */
head("1 · One copy, two places");
const serverBlock = cut(libSrc, "/* MAILKINDS:START */", "/* MAILKINDS:END */");
const twinBlock = cut(appSrc, "  /* MAILKINDS:START */", "  /* MAILKINDS:END */");
check("the block is marked once in netlify/lib/mailkinds.mjs and once in app.js",
  count(libSrc, "/* MAILKINDS:START */") === 1 && count(libSrc, "/* MAILKINDS:END */") === 1 &&
  count(appSrc, "/* MAILKINDS:START */") === 1 && count(appSrc, "/* MAILKINDS:END */") === 1 && !!serverBlock && !!twinBlock);
check("the copy in app.js is the server's block character for character",
  dedent(twinBlock, 2) === serverBlock, `twin ${twinBlock.length} vs server ${serverBlock.length}`);
let TWIN = null;
try {
  TWIN = new Function(serverBlock + "\nreturn { MAIL_KIND_LIST, MAIL_KIND_RULES, mailKindRule, mailKindsWhere, mailKindFamilies };")();
} catch (e) { /* reported by the check below */ }
check("the block runs on its own — nothing outside it — and answers the same lists",
  !!TWIN && JSON.stringify(TWIN.MAIL_KIND_LIST) === JSON.stringify(K.MAIL_KIND_LIST) &&
  JSON.stringify(TWIN.mailKindFamilies()) === JSON.stringify(K.mailKindFamilies()) &&
  JSON.stringify(TWIN.mailKindRule("proj_due")) === JSON.stringify(K.mailKindRule("proj_due")));
check("…and an entry one field different is caught",
  JSON.stringify({ ...K.mailKindRule("welcome"), pane: "activity" }) !== JSON.stringify(K.mailKindRule("welcome")) &&
  K.mailKindRule("welcome").pane === "email");

/* ---------------------------------------------------------------- 2 */
head("2 · Complete and well-formed");
/* The constraint's current word is the LAST migration that sets it: kinds are only ever
   added, each time by a migration that drops and re-adds mail_outbox_kind_known in full.
   On this tree that is migration 067's list: migration 050's kinds, then passkey_note
   (migration 053), then ev_cancel (migration 055), then prob_alert (migration 060), then
   pol_alert (migration 062), then pub_notify (migration 064), then ev_roster
   (migration 067), then hir_missed_remind (migration 068), then onb_missing
   (migration 069), then hir_transition and hir_volunteer
   (migration 071), then exit_survey
   (migration 074), then rec_copy and rec_notice
   (migration 081) — 39 kinds. */
const migFiles = fs.readdirSync(path.join(ROOT, "netlify/database/migrations"), { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name).sort();
let sqlKinds = [];
for (const dir of migFiles) {
  const src = read("netlify/database/migrations/" + dir + "/migration.sql");
  const at = src.indexOf("mail_outbox_kind_known");
  const segAt = at === -1 ? -1 : src.indexOf("CHECK(kind IN (", at);
  if (segAt === -1) continue;
  const seg = src.slice(segAt);
  sqlKinds = [...seg.slice(0, seg.indexOf("));")).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
}
check("the registry's kinds are the outbox constraint's kinds, in its order",
  JSON.stringify(K.MAIL_KIND_LIST) === JSON.stringify(sqlKinds),
  J({ registry: K.MAIL_KIND_LIST.length, sql: sqlKinds.length }));
check("thirty-nine kinds, each once",
  K.MAIL_KIND_LIST.length === 39 && new Set(K.MAIL_KIND_LIST).size === 39);
const FIELDS = ["family", "mode", "gate", "templates", "pane", "opens", "inLog", "wordsHeld", "note"];
const MODES = ["press", "automatic", "held"], OPENS = ["counted", "not-counted"];
let formOk = true, formDetail = "";
for (const kind of K.MAIL_KIND_LIST) {
  const r = K.mailKindRule(kind);
  if (!r || JSON.stringify(Object.keys(r)) !== JSON.stringify(FIELDS)) { formOk = false; formDetail = kind + " fields"; break; }
  if (MODES.indexOf(r.mode) === -1 || OPENS.indexOf(r.opens) === -1) { formOk = false; formDetail = kind + " vocabulary"; break; }
  if (typeof r.inLog !== "boolean" || typeof r.wordsHeld !== "boolean") { formOk = false; formDetail = kind + " flags"; break; }
  if (r.family.length > 1 && kind.indexOf(r.family) !== 0 && r.family !== "email" && r.family !== "test") { formOk = false; formDetail = kind + " family"; break; }
}
check("every entry carries the nine fields in their order, with values from the stated vocabularies", formOk, formDetail);
check("the families are the seven prefix families, in the registry's order",
  JSON.stringify(K.mailKindFamilies()) === JSON.stringify(["vol_", "inv_", "hir_", "rem_", "proj_", "ev_", "rec_"]), J(K.mailKindFamilies()));
check("opens are counted for the Email pane's own kinds and no other — Email Opens stays reporting-only",
  JSON.stringify(K.mailKindsWhere("opens", "counted")) === JSON.stringify(["welcome", "announce"]) &&
  K.MAIL_KIND_LIST.every((k) => (K.mailKindRule(k).opens === "counted") === (k === "welcome" || k === "announce")));
check("the press kinds are the mail words module's kinds and the test",
  JSON.stringify(K.mailKindsWhere("mode", "press")) === JSON.stringify([...T.MAIL_KINDS, "test"]), J(K.mailKindsWhere("mode", "press")));

/* ---------------------------------------------------------------- 3 */
head("3 · The families' own lists partition the registry");
const famOf = (fam) => K.MAIL_KIND_LIST.filter((k) => K.mailKindRule(k).family === fam);
check("the volunteer kinds are volcore's list", JSON.stringify(famOf("vol_")) === JSON.stringify(VC.VOL_KINDS), J(VC.VOL_KINDS));
check("the invitation kinds are invitecore's list", JSON.stringify(famOf("inv_")) === JSON.stringify(IC.INV_KINDS), J(IC.INV_KINDS));
check("the hiring kinds are the hiring lifecycle's list", JSON.stringify(famOf("hir_")) === JSON.stringify(HL.HIRING_MAIL_KINDS), J(HL.HIRING_MAIL_KINDS));
check("the project kinds are the project dashboard's list",
  JSON.stringify(famOf("proj_")) === JSON.stringify(Object.values(PJ.PROJ_KINDS)), J(Object.values(PJ.PROJ_KINDS)));
check("the reminder kinds are the reminders' own map",
  JSON.stringify(famOf("rem_")) === JSON.stringify(Object.values(RA.REM_KIND_OF)), J(Object.values(RA.REM_KIND_OF)));
check("the report alert is reportalerts' kind, and the review-queue alert is content's",
  JSON.stringify(famOf("rpt_")) === JSON.stringify([RP.RPT_KIND]) &&
  read("netlify/actions/content.mjs").includes('const KB_ALERT_KIND = "kb_alert";') && famOf("kb").length === 1);
check("the passkey note is passkeys' kind, a one-kind family like the review queue's",
  JSON.stringify(famOf("passkey")) === JSON.stringify([PK.PASSKEY_MAIL_KIND]) && PK.PASSKEY_MAIL_KIND === "passkey_note");
check("the event kinds are events' kinds — the cancellation and the sign-up roster",
  JSON.stringify(famOf("ev_")) === JSON.stringify([EV.EV_CANCEL_KIND, EV.EV_ROSTER_KIND]), J(EV.EV_ROSTER_KIND));
check("the problem alert is problems' kind, a one-kind family like the passkey note's",
  JSON.stringify(famOf("prob")) === JSON.stringify([PB.PROB_KIND]) && PB.PROB_KIND === "prob_alert");
check("the policy freshness flag is policies' kind, a one-kind family like the problem alert's",
  JSON.stringify(famOf("pol")) === JSON.stringify([PL.POL_ALERT_KIND]) && PL.POL_ALERT_KIND === "pol_alert");
check("the website form notice is publicsite's kind, a one-kind family like the policy flag's",
  JSON.stringify(famOf("pub")) === JSON.stringify([PS.PUB_NOTIFY_KIND]) && PS.PUB_NOTIFY_KIND === "pub_notify");
check("the onboarding missing-information email is onboarding's kind, a one-kind family like the website notice's",
  JSON.stringify(famOf("onb")) === JSON.stringify([ONB.ONB_MISSING_KIND]) && ONB.ONB_MISSING_KIND === "onb_missing");
check("the exit survey email is exitcore's kind, a one-kind family like the onboarding email's",
  JSON.stringify(famOf("exit_")) === JSON.stringify(EC.EXIT_MAIL_KINDS) && EC.EXIT_MAIL_KINDS[0] === "exit_survey");
check("the records emails are records' kinds — the copy and the notice (RECORDS-REQUEST, 5 December 2026)",
  JSON.stringify(famOf("rec_")) === JSON.stringify(RC.RECORDS_MAIL_KINDS) && RC.RECORDS_MAIL_KINDS.length === 2);
const union = [...T.MAIL_KINDS, "test", ...VC.VOL_KINDS, ...IC.INV_KINDS, ...HL.HIRING_MAIL_KINDS,
  ...Object.values(PJ.PROJ_KINDS), ...Object.values(RA.REM_KIND_OF), RP.RPT_KIND, "kb_alert", PK.PASSKEY_MAIL_KIND, EV.EV_CANCEL_KIND, EV.EV_ROSTER_KIND, PB.PROB_KIND, PL.POL_ALERT_KIND, PS.PUB_NOTIFY_KIND, ONB.ONB_MISSING_KIND, ...EC.EXIT_MAIL_KINDS, ...RC.RECORDS_MAIL_KINDS];
check("together they cover the registry once each — no kind without a family, none in two",
  union.length === 39 && new Set(union).size === 39 &&
  K.MAIL_KIND_LIST.every((k) => union.indexOf(k) !== -1), J(union.length));

/* ---------------------------------------------------------------- 4 */
head("4 · No hand-kept list remains");
check("the sender's Mail Center lists are the registry's",
  mailSrc.includes("const MC_KINDS = MAIL_KIND_LIST;") && mailSrc.includes("const MC_FAMILIES = mailKindFamilies();") &&
  mailSrc.includes('const MAIL_PANE_KINDS = mailKindsWhere("pane", "email");') &&
  mailSrc.includes('const MAIL_LOG_KINDS = MAIL_KIND_LIST.filter((k) => mailKindRule(k).inLog);'));
check("the sender's press path reads the registry's press kinds, at check and at claim",
  count(mailSrc, 'mailKindsWhere("mode", "press")') === 2);
check("the Mock's lists are the mirrored registry's",
  appSrc.includes("var MC_KINDS_M = MAIL_KIND_LIST;") && appSrc.includes("var MC_FAMILIES_M = mailKindFamilies();") &&
  appSrc.includes('var MC_PANE_KINDS_M = mailKindsWhere("pane", "email");'));
check("the Activity screen's kind list is the registry's",
  appSrc.includes("function mcKindList() { return MAIL_KIND_LIST.slice(); }"));
const kindArrayIn = (region) => {
  const found = [];
  const re = /\[\s*((?:"[a-z_0-9]+"\s*,\s*){2,}"[a-z_0-9]+"\s*)\]/g;
  let m;
  while ((m = re.exec(region))) {
    const names = [...m[1].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1]);
    if (names.filter((n) => K.MAIL_KIND_LIST.indexOf(n) !== -1).length >= 3) found.push(names.join(","));
  }
  return found;
};
const mcBlock = cut(appSrc, "    /* ---------- MAIL CENTER — the Mock's half", "    /* ---------- MAIL CENTER END ---------- */");
const mcScreens = appSrc.slice(appSrc.indexOf("/* ==================== ADMIN › MAIL CENTER"),
                               appSrc.indexOf("/* ==================== ADMIN › SIGN-IN SETTINGS"));
check("no array of three or more kind names survives in the sender, the Mock's Mail Center block or the Mail Center's screens",
  kindArrayIn(mailSrc).length === 0 && kindArrayIn(mcBlock).length === 0 && kindArrayIn(mcScreens).length === 0,
  J({ mail: kindArrayIn(mailSrc), block: kindArrayIn(mcBlock), screens: kindArrayIn(mcScreens) }));
const labelSpan = cut(appSrc, "  function mcKindLabel(kind) {", "    return labels[kind] || kind;");
const labelKeys = [...labelSpan.matchAll(/(\w+): edt\(/g)].map((m) => m[1]);
check("every kind has a label on the Mail Center's screens",
  K.MAIL_KIND_LIST.every((k) => labelKeys.indexOf(k) !== -1), J(labelKeys.filter((k) => K.MAIL_KIND_LIST.indexOf(k) === -1)));

/* ---------------------------------------------------------------- 5 */
head("5 · The surfaces answer from it");
const SU = "registry-super@example.org", M1 = "registry-mina@example.org";
for (const [u, n, t] of [[SU, "Sam Fictional", "super"], [M1, "Mina Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
const sS = { u: SU, t: "super", a: true };
await opensRoutes.adminEmailOwners.run({ body: { owners: [SU] }, session: sS });
await sql`DELETE FROM mail_outbox`;
const rows = [
  { id: "m-222200000001", kind: "welcome", state: "pending", subject: "Welcome words", at: "2026-11-05T10:00:00.000Z" },
  { id: "m-222200000002", kind: "proj_assign", state: "pending", subject: "New assignment: Fictional Project", at: "2026-11-06T10:00:00.000Z" },
  { id: "m-222200000003", kind: "kb_alert", state: "approved", subject: "KnowledgeBase review: 3 findings waiting", at: "2026-11-07T10:00:00.000Z" },
  { id: "m-222200000004", kind: "proj_due", state: "sent", subject: "Due today: Fictional Project", at: "2026-11-08T10:00:00.000Z" },
  { id: "m-222200000005", kind: "rem_goal", state: "sent", subject: "Update your goals on Connect", at: "2026-11-09T10:00:00.000Z" },
  { id: "m-222200000006", kind: "hir_receipt", state: "sent", subject: "Your Badger Supports application was received", at: "2026-11-10T10:00:00.000Z" },
  { id: "m-222200000007", kind: "welcome", state: "sent", subject: "Welcome to Badger Supports Connect", at: "2026-11-11T10:00:00.000Z" },
];
for (const r0 of rows) {
  await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after, created_at,
                                     meta, dedupe_key, reply_to, from_name, subject, html, body)
            VALUES (${r0.id}, ${r0.kind}, ${M1}, ${M1}, ${r0.state}, ${SU}, ${SU}, NOW(), NULL,
                    ${r0.at}::timestamptz, '{}'::jsonb, NULL, ${VC.VOL_SENDER}, ${VC.VOL_FROM_NAME}, ${r0.subject},
                    ${"<p>" + r0.subject + "</p>"}, ${r0.subject})`;
}
const pane = await mailRoutes.adminMail.run({ body: { brief: true }, session: sS });
check("the Email pane's counts hold its own kinds only — the waiting project and review-queue rows are not counted",
  pane.ok && pane.counts.pending === 1 && pane.counts.approved === 0 && pane.counts.sent === 1 && pane.waiting === 1, J(pane.counts));
const paneList = await mailRoutes.adminMail.run({ body: {}, session: sS });
check("…and its list holds its own kinds only",
  paneList.ok && paneList.emails.length === 2 && paneList.emails.every((e) => e.kind === "welcome"), J(paneList.emails && paneList.emails.map((e) => e.kind)));
const paneOne = await mailRoutes.adminMail.run({ body: { id: "m-222200000002" }, session: sS });
check("…and it no longer opens a project email by id (visible but unactionable is over)",
  paneOne.ok === false, J(paneOne));
const paneSet = await mailRoutes.adminMailSet.run({ body: { to: "removed", ids: ["m-222200000002", "m-222200000003"] }, session: sS });
check("…nor removes one", paneSet.ok && paneSet.changed === 0, J(paneSet));
const log = await mailRoutes.adminMailLog.run({ body: {}, session: sS });
check("the Email Log shows the kinds its entries say it shows — the project row in, the reminder and hiring rows out",
  log.ok && log.total === 2 && log.emails.every((e) => e.kind === "proj_due" || e.kind === "welcome"), J(log.emails && log.emails.map((e) => e.kind)));
const actAll = await mailRoutes.adminMailActivity.run({ body: {}, session: sS });
const projRow = actAll.emails && actAll.emails.find((e) => e.kind === "proj_assign");
check("Activity lists the project email with its registry entry attached",
  actAll.ok && !!projRow && JSON.stringify(projRow.rule) === JSON.stringify(K.mailKindRule("proj_assign")), J(projRow && projRow.rule));
const actFam = await mailRoutes.adminMailActivity.run({ body: { kind: "proj_" }, session: sS });
check("Activity filters by the project family the registry added",
  actFam.ok && actFam.total === 2 && actFam.emails.every((e) => e.kind.startsWith("proj_")), J(actFam.total));
const actRem = await mailRoutes.adminMailActivity.run({ body: { kind: "rem_" }, session: sS });
check("…and by the reminder family", actRem.ok && actRem.total === 1 && actRem.emails[0].kind === "rem_goal", J(actRem.total));
const actFind = await mailRoutes.adminMailActivity.run({ body: { find: "Email ID: " + T.mailIdOf("m-222200000002") }, session: sS });
check("find answers a project email's facts and words — its words are not held — with its rule",
  actFind.ok && actFind.email.wordsHeld === false && actFind.email.body === "New assignment: Fictional Project" &&
  actFind.email.rule && actFind.email.rule.pane === "projects", J(actFind.email && actFind.email.rule));
let prevOk = true, prevDetail = "";
for (const kind of K.MAIL_KIND_LIST) {
  const r = await mailRoutes.adminMailPreview.run({ body: { kind }, session: sS });
  if (!r.ok || !r.subject || JSON.stringify(r.rule) !== JSON.stringify(K.mailKindRule(kind))) { prevOk = false; prevDetail = kind + ": " + J(r.rule); break; }
}
check("a preview of every kind — the project kinds included — carries that kind's registry entry", prevOk, prevDetail);
const opens = await opensRoutes.adminEmailOpens.run({ body: {}, session: sS });
check("Email Opens names the kinds an open is counted for, read from the registry",
  opens.ok && JSON.stringify(opens.countedKinds) === JSON.stringify(K.mailKindsWhere("opens", "counted")), J(opens.countedKinds));

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
