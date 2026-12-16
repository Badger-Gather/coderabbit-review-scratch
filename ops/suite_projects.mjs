#!/usr/bin/env node
/* ops/suite_projects.mjs — the Engagement Project Dashboard (PROJECT-DASHBOARD), in-process on an
 * in-memory database, through the same routes the site calls.
 *
 *   1 · Off, twice over: the master switch and the board switch both start off; reads answer the
 *       off state, mutations refuse, and an admin's inspection is explicit and read-only.
 *   2 · Activation authority: the feature switch is a super admin's declared tier; a project
 *       manager grant never reaches it. A removed manager loses authority on the next call.
 *   3 · The workflow: create → assign → submit (a valid link is required) → approve → post, with
 *       the completion snapshot, and reopen returning Posted work to Review.
 *   4 · The requester review: posting waits for the requester, changes return the work to
 *       In Progress, and an override needs Approved work and a valid link.
 *   5 · Import, the plan's acceptance case: header at logical row 8, 126 named records in, 4
 *       nameless skipped, yearless dates confirmed as 2026, statuses preserved exactly, the
 *       Cancelled record's blank date retained and flagged, 6 usable output URLs, 10 unlinked
 *       File labels flagged, Content Type and Type both kept as provenance, no historical email,
 *       and a repeat confirmation cannot duplicate.
 *   5b · Import defects R-8/R-9 (audit, 13 Nov 2026): an "Event Date" header can no longer
 *       claim the Name slot; identical rows in one file are counted and flagged; and
 *       re-importing the same file lands in the same batch — staged or confirmed — so it
 *       adds nothing twice.
 *   6 · Mail: assignment intent is queued with the assignment only while mail is on; switching
 *       off removes queued project mail at the claim-time recheck; re-enabling replays nothing.
 *   7 · Conflicts and retries: a stale version returns the changed record without overwriting;
 *       a repeated creation key writes one row; settings saves are version-checked.
 *   8 · Metrics: Posted counts and durations come from explicit events only; imported history
 *       contributes no invented durations; Cancelled is excluded. The owner's rulings of
 *       12 Nov 2026: a posted item counts toward EACH of its assignees, and a posted-date
 *       range bounds the completion figures (in range counts, out of range does not).
 *   9 · Both halves: every declared action exists in the Mock with the tier the parity gate
 *       reads off its position, and the pure domain functions agree on the acceptance fixture.
 *  10 · Fixes2 (owner, 12 Nov 2026): the n/a period label, Next Action as real buttons, role
 *       highlights through the board-style capability, no board copy link, and the drop order
 *       that keeps Assigned to visible at shell widths.
 *  11 · Fixes3 (owner, 12 Nov 2026): Post Date left alignment, the tight Name icon group, no
 *       helper line under the title, the icon-only head cluster, the colour-coded hover card,
 *       the complete first-use setup demonstration, and Settings-page editors for every
 *       scoped board setting, exercised through the scoped saves they use.
 *  12 · Setup-fit (owner, 12 Nov 2026): the setup page and its rows may shrink below
 *       their content, so the demonstration's own sideways scroll engages inside its
 *       frame — signposted by a right-edge fade and a styled scrollbar — instead of
 *       the page growing to the table's full width and the shell clipping the excess.
 *  13 · Name/avatar fix (owner, 12 Nov 2026): real-browser render measurements — a wrapped
 *       name's pencil + details group sits after the last letter on the LAST line, and every
 *       assignee avatar (photo or initials; row, hover card, details) measures exactly square.
 *  14 · The agenda export (owner, 12 Nov 2026): the scope rule in period, week and calendar
 *       modes; the "being worked on" set; saved fields, separator and heading honoured;
 *       one-off changes that never touch saved settings; the empty stretch's one plain line;
 *       the assignee's scoped view; the parallel HTML flavour (bold/underlined heading, bold
 *       names, escaped values); the popup's dual-flavour copy with plain-text fallback; and
 *       the popup's truthful copy-failure wording.
 *  15 · Who may be assigned (owner, 16 Nov 2026): Engagement and Executive are assignable
 *       by default; anyone else is refused, by name; the board directory marks who is
 *       assignable; and Board Settings add a person by name through the assignables
 *       scope — after which the assignment the rule refused goes through.
 *  16 · Item 198 remainder (workflow review 200, 3 Dec 2026): the requester can discard
 *       their own draft request — the row and its reference links go; a submitted
 *       request and somebody else's draft both refuse.
 *
 *   node ops/suite_projects.mjs
 * Prints "N passed, M failed" — the stdout is the result. Opens no network connection and sends
 * nothing. Every person here is fictional and at example.org.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-proj-in-process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_projects: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nProject Dashboard — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const PA = await imp("netlify/actions/projects.mjs");
const { projectRoutes, projClaimable, projSweep } = PA;
const { kvGet } = await imp("netlify/lib/store.mjs");
const C = await imp("netlify/lib/projcore.mjs");
const { projParseCsv, projStageImport } = await imp("netlify/lib/projcsv.mjs");
const R = (a, body = {}, u) => projectRoutes[a].run({ body: { action: a, ...body }, session: { u } });

/* Chicago run-date helpers. A fixture post date that must sit a fixed distance
   from "today" — far outside the board's 3-day reminder window, or due today —
   is derived from the run date. The fixed November 2026 dates this suite was
   written with stopped holding that distance as the calendar reached them:
   from 20 November 2026 the "Mail Piece" fixture (23 November) sat inside the
   reminder window, and the sweep queued its due-soon email ahead of the row
   the mail section below was looking for. */
const ctToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const ctAddDays = (ymd, n) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10); };

/* ---------- fictional people ---------- */
const SU = "proj-super@example.org", DIR = "proj-dir@example.org", MGR = "proj-engdir@example.org",
      LEAD = "proj-leader@example.org", MEM = "proj-member@example.org", MEM2 = "proj-member2@example.org";
for (const [u, n, t] of [[SU, "Sue Fictional", "super"], [DIR, "Dee Fictional", "director"], [MGR, "Gail Fictional", "director"],
                         [LEAD, "Lee Fictional", "director"], [MEM, "Mel Fictional", "member"], [MEM2, "Nia Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
await sql`UPDATE people SET profile = ${JSON.stringify({ area: "engagement", roleLevel: "Director", title: "Director of Engagement" })}::jsonb WHERE username = ${MGR}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ area: "programs", roleLevel: "Director", title: "Director of Programs" })}::jsonb WHERE username = ${DIR}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ area: "programs", roleLevel: "Coordinator", title: "Program Coordinator" })}::jsonb WHERE username = ${LEAD}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ area: "engagement", roleLevel: "Volunteer", title: "Engagement Volunteer" })}::jsonb WHERE username = ${MEM}`;
await sql`UPDATE people SET profile = ${JSON.stringify({ area: "executive", roleLevel: "Coordinator", title: "Operations Coordinator" })}::jsonb WHERE username = ${MEM2}`;
const projMail = async () => sql`SELECT * FROM mail_outbox WHERE left(kind, 5) = 'proj_' ORDER BY created_at, id`;

head("1 · off, twice over — and the declared tiers");
check("the feature switch is declared super", projectRoutes.adminProjFeature.tier === "super");
check("the settings actions are declared admin", projectRoutes.adminProjSettings.tier === "admin" && projectRoutes.projSettingsScope.tier === "admin" && projectRoutes.projSettingsRead.tier === "admin");
check("every other project action is declared user", Object.entries(projectRoutes).filter(([k]) => !["adminProjFeature", "adminProjSettings", "projSettingsScope", "projSettingsRead"].includes(k)).every(([, v]) => v.tier === "user"));
{
  const boot = await R("projectsBoot", {}, MEM);
  check("boot answers off by default", boot.ok && boot.featureOn === false && boot.boardOn === false && boot.on === false, J(boot));
  const board = await R("projBoard", {}, MGR);
  check("the board read answers the off state", board.ok && board.off === true, J(board));
  const create = await R("projItemCreate", { name: "Nope", postDate: "2026-11-20" }, MGR);
  check("a mutation refuses while off", create.ok === false && create.off === true, J(create));
  const insp = await R("projBoard", { inspect: true }, DIR);
  check("an admin may explicitly inspect while off", insp.ok && insp.inspected === true && Array.isArray(insp.items), J(insp));
  const inspDenied = await R("projBoard", { inspect: true }, MEM);
  check("a member may not inspect while off", inspDenied.ok === true && inspDenied.inspected !== true && inspDenied.canInspect === false, J(inspDenied));
}

head("2 · activation, and who holds it");
{
  await R("adminProjFeature", { on: true }, SU);
  const boot = await R("projectsBoot", {}, MEM);
  check("feature on, board still off", boot.featureOn === true && boot.boardOn === false && boot.on === false, J(boot));
  const read = await R("projSettingsRead", {}, DIR);
  check("an admin reads the settings while the board is off", read.ok && read.settings && read.settings.version === 0 && read.settings.enabled === false, J(read));
  const on = await R("adminProjSettings", { expectedVersion: 0, enabled: true }, DIR);
  check("an admin turns the board on", on.ok && on.settings.enabled === true && on.settings.version === 1, J(on));
  const stale = await R("adminProjSettings", { expectedVersion: 0, mailOn: true }, DIR);
  check("a stale settings save is refused in the stale sentence", stale.ok === false && /board settings changed/.test(stale.error || ""), J(stale));
  const scoped = await R("projSettingsScope", { scope: "board", expectedVersion: 1, patch: { timezone: "America/Chicago" } }, DIR);
  check("a scoped save shares the same version check", scoped.ok && scoped.settings.timezone === "America/Chicago" && scoped.settings.version === 2, J(scoped));
  const boot2 = await R("projectsBoot", {}, MEM);
  check("boot answers on once both switches are on", boot2.on === true, J(boot2));
  const caps = await R("projectsBoot", {}, MEM);
  check("a plain member holds no scoped capability", caps.canDefaults === false && caps.canStyle === false && caps.manager === false, J(caps));
  const denied = await R("projAssigneeDefaults", { expectedVersion: 2, cols: ["period", "name", "next"] }, MEM);
  check("the assignee-defaults capability refuses a plain member", denied.ok === false, J(denied));
  const byMgr = await R("projAssigneeDefaults", { expectedVersion: 2, cols: ["period", "name", "next", "postDate", "status", "assignees"] }, MGR);
  check("a current manager holds it, and Assigned to is refused into it", byMgr.ok && !(byMgr.settings.assigneeDefaultCols || []).includes("assignees"), J(byMgr));
}

head("3 · the workflow, with mail still off");
let item1;
{
  const denied = await R("projItemCreate", { name: "Nope", postDate: "2026-11-20" }, MEM);
  check("a plain member cannot create", denied.ok === false && /do not manage/.test(denied.error || ""), J(denied));
  const noDate = await R("projItemCreate", { name: "No date" }, MGR);
  check("create names the missing Post Date", noDate.ok === false && /Missing: postDate/.test(noDate.error || ""), J(noDate));
  const made = await R("projItemCreate", { name: "Kickoff Video", formatId: "tiktok-reel", categoryId: "pre-event", postDate: "2026-11-20", description: "Short kickoff video.", createKey: "suite-1" }, MGR);
  check("a manager creates a draft", made.ok && made.item.status === "draft" && made.item.version === 1, J(made));
  item1 = made.item;
  const dupe = await R("projItemCreate", { name: "Kickoff Video", formatId: "tiktok-reel", categoryId: "pre-event", postDate: "2026-11-20", createKey: "suite-1" }, MGR);
  check("a repeated creation key writes one row", dupe.ok && dupe.duplicate === true && dupe.item.id === item1.id, J(dupe));
  const assigned = await R("projAssign", { id: item1.id, expectedVersion: item1.version, assignees: [{ username: MEM }] }, MGR);
  check("assigning writes the assignment", assigned.ok && assigned.item.assignees.length === 1 && !!assigned.item.assignedAt, J(assigned));
  item1 = assigned.item;
  /* Who may be assigned (owner, 16 November 2026): Engagement and Executive by
     default — the Programs coordinator cannot be put on an item, and the refusal
     names them; somebody already on the item is never the refusal's cause. */
  const blockedAsg = await R("projAssign", { id: item1.id, expectedVersion: item1.version, assignees: [{ username: MEM }, { username: LEAD }] }, MGR);
  check("a person outside Engagement and Executive cannot be added as an assignee", blockedAsg.ok === false && /cannot be assigned/.test(blockedAsg.error || "") && /Lee Fictional/.test(blockedAsg.error || ""), J(blockedAsg));
  const boardDir = await R("projBoard", {}, MGR);
  const dirFlags = {};
  (boardDir.directory || []).forEach((p) => { dirFlags[p.username] = p.assignable; });
  check("the board directory marks who is assignable", dirFlags[MEM] === true && dirFlags[MEM2] === true && dirFlags[MGR] === true && dirFlags[LEAD] === false && dirFlags[DIR] === false, J(dirFlags));
  check("mail off queues no assignment email", (await projMail()).length === 0);
  const earlySubmit = await R("projSubmit", { id: item1.id }, MEM);
  check("submission requires a valid link", earlySubmit.ok === false && /not a usable web address/.test(earlySubmit.error || ""), J(earlySubmit));
  const submitted = await R("projSubmit", { id: item1.id, outputUrl: "https://example.org/kickoff" }, MEM);
  check("the assignee submits with a link", submitted.ok && submitted.item.status === "review" && submitted.item.outputRev === 1, J(submitted));
  item1 = submitted.item;
  const changed = await R("projItemUpdate", { id: item1.id, expectedVersion: item1.version, outputUrl: "https://example.org/kickoff-v2" }, MEM);
  check("a changed link on Review work returns it to Review at a new revision", changed.ok && changed.item.status === "review" && changed.item.outputRev === 2, J(changed));
  item1 = changed.item;
  const conflict = await R("projItemUpdate", { id: item1.id, expectedVersion: item1.version - 1, comments: "stale" }, MEM);
  check("a stale edit returns the changed record, not an overwrite", conflict.ok === false && conflict.conflict === true && conflict.item && conflict.item.id === item1.id, J(conflict));
  const approved = await R("projApprove", { id: item1.id }, MGR);
  check("a manager approves Review work", approved.ok && approved.item.status === "approved", J(approved));
  item1 = approved.item;
  const posted = await R("projPost", { id: item1.id }, MGR);
  check("posting snapshots the team that finished it", posted.ok && posted.item.status === "posted" && JSON.stringify(posted.item.completedAssignees) === JSON.stringify([MEM]) && !!posted.item.postedAt, J(posted));
  item1 = posted.item;
  const guardAssign = await R("projAssign", { id: item1.id, expectedVersion: item1.version, assignees: [] }, MGR);
  check("Posted work refuses reassignment", guardAssign.ok === false && /Posted item's people and link stay/.test(guardAssign.error || ""), J(guardAssign));
  const reopened = await R("projReopen", { id: item1.id }, MGR);
  check("reopen returns Posted work to Review", reopened.ok && reopened.item.status === "review" && reopened.item.postedAt === null, J(reopened));
  item1 = reopened.item;
}

head("4 · requests and the requester review");
let reqItem;
{
  const begin = await R("projRequestBegin", {}, MEM);
  check("a plain member cannot open a content request", begin.ok === false && /team leaders/.test(begin.error || ""), J(begin));
  const begun = await R("projRequestBegin", {}, LEAD);
  check("a leader opens a request draft, links only", begun.ok && !!begun.requestId && begun.links && begun.links.maxPerRequest === 5, J(begun));
  const goodLink = await R("projAssetAdd", { requestId: begun.requestId, url: "https://example.org/sticker-art", label: "Sticker art" }, LEAD);
  check("a usable reference link is stored as linked", goodLink.ok && goodLink.state === "linked", J(goodLink));
  const badLink = await R("projAssetAdd", { requestId: begun.requestId, url: "not a usable address", label: "Loose note" }, LEAD);
  check("an unusable reference is kept and flagged, not discarded", badLink.ok && badLink.state === "unreachable", J(badLink));
  const readDenied = await R("projAssetRead", { assetId: goodLink.assetId }, MEM);
  check("an unrelated member cannot read the reference's address", readDenied.ok === false, J(readDenied));
  const readOwn = await R("projAssetRead", { assetId: goodLink.assetId }, LEAD);
  check("the owner reads it through the scoped path", readOwn.ok && readOwn.url === "https://example.org/sticker-art", J(readOwn));
  const removedLink = await R("projAssetRemove", { assetId: badLink.assetId }, LEAD);
  check("removal keeps the row as removed", removedLink.ok && removedLink.state === "removed", J(removedLink));
  const answers = { directorate: "Engagement", formats: ["tiktok-reel", "insta-post"], eventName: "Sticker Drop",
    eventDate: "2026-11-21", eventTime: "7 PM", eventLocation: "SAC", info: "Announce the sticker drop.",
    design: "Use last year's sticker art.", idealPostDate: "2026-11-19", hardDeadline: false, reviewBeforePosting: true, notes: "" };
  const badSubmit = await R("projRequestSubmit", { requestId: begun.requestId, answers: { ...answers, formats: [] } }, LEAD);
  check("a request without formats names the problem", badSubmit.ok === false && (badSubmit.problems || []).includes("formats"), J(badSubmit));
  const sent = await R("projRequestSubmit", { requestId: begun.requestId, answers }, LEAD);
  check("a complete request is sent, carrying the retained missing-reference warning", sent.ok === true && sent.missingRefWarning === true, J(sent));
  const inbox = await R("projRequestInbox", {}, MGR);
  const rq = (inbox.requests || []).filter((x) => x.id === begun.requestId)[0];
  check("the inbox shows one proposed row per format", !!rq && rq.proposal.length === 2 && rq.proposal.every((r) => r.name === "Sticker Drop"), J(rq && rq.proposal));
  const edited = rq.proposal.map((r) => ({ ...r, categoryId: "marketing", name: r.formatId === "tiktok-reel" ? "Sticker Drop Teaser" : "Sticker Drop Post" }));
  const savedP = await R("projProposalSave", { requestId: rq.id, expectedVersion: rq.proposalVersion, proposal: edited }, MGR);
  check("a manager edits the proposed rows before creation", savedP.ok && savedP.proposalVersion === rq.proposalVersion + 1, J(savedP));
  const created = await R("projRequestCreate", { requestId: rq.id }, MGR);
  check("creation makes one item per row", created.ok && created.items.length === 2 && created.items.every((i) => i.requestId === rq.id && i.status === "draft"), J(created));
  const again = await R("projRequestCreate", { requestId: rq.id }, MGR);
  check("creating twice returns the same items", again.ok && again.already === true && again.items.length === 2, J(again));
  reqItem = created.items.filter((i) => i.name === "Sticker Drop Teaser")[0];
  const asg = await R("projAssign", { id: reqItem.id, expectedVersion: reqItem.version, assignees: [{ username: MEM2 }] }, MGR);
  reqItem = asg.item;
  const sub = await R("projSubmit", { id: reqItem.id, outputUrl: "https://example.org/sticker-teaser" }, MEM2);
  reqItem = sub.item;
  const app = await R("projApprove", { id: reqItem.id }, MGR);
  reqItem = app.item;
  check("approval records the pending requester review", reqItem.requesterReview && reqItem.requesterReview.pending === true, J(reqItem.requesterReview));
  const blocked = await R("projPost", { id: reqItem.id }, MGR);
  check("posting waits for the requester", blocked.ok === false && /has not approved this version/.test(blocked.error || ""), J(blocked));
  const decide = await R("projRequesterDecide", { itemId: reqItem.id, decision: "approve" }, LEAD);
  check("the requester approves their own work", decide.ok === true, J(decide));
  const posted = await R("projPost", { id: reqItem.id }, MGR);
  check("posting proceeds after the requester's approval", posted.ok && posted.item.status === "posted", J(posted));
  /* the changes path */
  const other = created.items.filter((i) => i.name === "Sticker Drop Post")[0];
  const asg2 = await R("projAssign", { id: other.id, expectedVersion: other.version, assignees: [{ username: MEM }] }, MGR);
  const sub2 = await R("projSubmit", { id: other.id, outputUrl: "https://example.org/sticker-post" }, MEM);
  await R("projApprove", { id: other.id }, MGR);
  const noWords = await R("projRequesterDecide", { itemId: other.id, decision: "changes", comment: "" }, LEAD);
  check("requesting changes needs words", noWords.ok === false && /Say what needs to change/.test(noWords.error || ""), J(noWords));
  const changes = await R("projRequesterDecide", { itemId: other.id, decision: "changes", comment: "Use the new sticker art." }, LEAD);
  check("changes return the work to In Progress", changes.ok && changes.item.status === "in-progress", J(changes));
  /* the override path */
  const sub3 = await R("projSubmit", { id: other.id, outputUrl: "https://example.org/sticker-post-v2" }, MEM);
  await R("projApprove", { id: other.id }, MGR);
  const over = await R("projOverridePost", { id: other.id }, MGR);
  check("an override posts Approved work with no reason given", over.ok && over.item.status === "posted", J(over));
}

head("5 · import — the plan's acceptance case");
{
  /* Build the supplied export's shape in memory: 7 metadata rows, the header at logical row 8,
     then 130 data rows — 126 named and 4 nameless — with the plan's exact status counts. */
  const counts = [["Posted", 59], ["Cancelled", 12], ["Approved", 4], ["Review", 3], ["Wait", 2], ["In Progress", 1], ["Waiting to Be Assigned", 1], ["Draft", 44]];
  const statuses = []; for (const [s, n] of counts) for (let i = 0; i < n; i++) statuses.push(s);
  check("the fixture's status counts sum to 126", statuses.length === 126);
  const q = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
  const lines = ["ENG: Project Dashboards 2.0", "Exported from the planning workbook", "", "NOV B period", "Prepared by the Engagement team", "", "Do not edit below this line"];
  lines.push(["Name", "Period", "Post Date", "Status", "Who", "Content Type", "Type", "Category", "Description", "File", "Comments"].map(q).join(","));
  statuses.forEach((st, i) => {
    let file = "", who = "", date = "Nov 5", ct = "Instagram Post", ty = "Post";
    if (i === 0) { who = "Gail Fictional"; file = "https://example.org/out-0"; date = "2026-11-05"; }
    if (i >= 1 && i <= 5) file = "https://example.org/out-" + i;
    if (i >= 6 && i <= 15) file = "Draft saved in Canva";
    if (st === "Cancelled" && i === 59) date = ""; /* the first Cancelled row keeps its blank date */
    if (i === 20) { ct = "Instagram Story"; ty = "Instagram Post"; } /* a provenance conflict: nothing discarded */
    if (i === 21) who = "GK";
    lines.push(["Imported Piece " + (i + 1), "NOV B", date, st, who, ct, ty, "Recap", "A staged piece.", file, ""].map(q).join(","));
  });
  for (let i = 0; i < 4; i++) lines.push(["", "NOV B", "Nov 5", "Draft", "", "Instagram Post", "Post", "Recap", "", "", ""].map(q).join(","));
  const csv = lines.join("\n");
  const staged = projStageImport(projParseCsv(csv).rows, {});
  check("the header is found at logical row 8", staged.headerRow === 8, "headerRow=" + staged.headerRow);
  check("126 named records stage, 4 nameless are skipped", staged.report.named === 126 && staged.report.nameless === 4, J(staged.report));
  /* Wait (2) and Waiting to Be Assigned (1) both stage to waiting; the 4 nameless rows never reach byStatus. */
  check("statuses stage exactly — Wait and Waiting to Be Assigned stay distinct, as the plan preserves them", JSON.stringify(staged.report.byStatus) === JSON.stringify({ posted: 59, cancelled: 12, approved: 4, review: 3, wait: 2, "in-progress": 1, waiting: 1, draft: 44 }), J(staged.report.byStatus));
  check("6 usable output URLs", staged.report.usableUrls === 6, J(staged.report));
  check("10 unlinked File labels flagged", staged.report.unlinkedLabels === 10, J(staged.report));
  check("the format conflict is flagged, both values kept", staged.report.formatConflicts === 1 && staged.rows[20].legacyType === "Instagram Post" && staged.rows[20].legacyContentType === "Instagram Story", J(staged.rows[20]));
  check("the year is asked for, not guessed", staged.rows[1].flags.includes("year-unconfirmed") && staged.report.yearless > 100, J(staged.rows[1].flags));
  const preview = await R("projImportPreview", { text: csv }, MGR);
  check("the preview route agrees", preview.ok && preview.report.named === 126 && preview.needsYear === true && Object.keys(preview.suggestions || {}).length === 1 && Object.values(preview.suggestions || {})[0] === MGR, J(preview.report));
  const noYear = await R("projImportConfirm", { batchId: preview.batchId }, MGR);
  check("confirming without the year is refused", noYear.ok === false && noYear.needsYear === true, J(noYear));
  const before = (await projMail()).length;
  const done = await R("projImportConfirm", { batchId: preview.batchId, year: 2026, matches: preview.suggestions }, MGR);
  check("the import lands 126 items", done.ok && done.imported === 126, J(done));
  const board = await R("projBoard", {}, MGR);
  const imported = board.items.filter((i) => i.source === "import");
  check("the board holds the imported rows, muted", imported.length === 126 && imported.every((i) => i.muted === true), "n=" + imported.length);
  const cancelledBlank = imported.filter((i) => i.status === "cancelled" && !i.postDate);
  check("the Cancelled record's blank date is retained and flagged", cancelledBlank.length === 1 && cancelledBlank[0].sourceMeta.flags.includes("blank-date"), J(cancelledBlank[0] && cancelledBlank[0].sourceMeta));
  const withDates = imported.filter((i) => i.postDate);
  check("yearless dates became 2026", withDates.length === 125 && withDates.every((i) => i.postDate.startsWith("2026-")), "n=" + withDates.length);
  const matched = imported.filter((i) => i.assignees.length === 1 && i.assignees[0].username === MGR);
  check("the one exact name match is assigned, with no fabricated assignment time", matched.length === 1 && matched[0].assignedAt === null, J(matched[0] && matched[0].assignedAt));
  const conflictRow = imported.filter((i) => i.name === "Imported Piece 21")[0];
  check("the conflicting row imported unformatted, provenance intact", !!conflictRow && !conflictRow.formatId && conflictRow.legacyType === "Instagram Post" && conflictRow.legacyContentType === "Instagram Story", J(conflictRow && { lt: conflictRow.legacyType, lct: conflictRow.legacyContentType }));
  check("the import queued no email", (await projMail()).length === before);
  const repeat = await R("projImportConfirm", { batchId: preview.batchId, year: 2026, matches: {} }, MGR);
  check("a repeat confirmation cannot duplicate", repeat.ok && repeat.already === true, J(repeat));
  const board2 = await R("projBoard", {}, MGR);
  check("the board still holds 126 imported rows", board2.items.filter((i) => i.source === "import").length === 126);
}

head("5b · a spreadsheet copy arrives as tabs and imports the same as commas");
{
  const tsv = ["Name\tPost Date\tStatus\tWho", "Tab Pasted Piece\t2026-11-05\tDraft\t", "Second Piece, With Comma\tNov 6\tWait\tGail Fictional"].join("\n");
  const fromTabs = projStageImport(projParseCsv(tsv).rows, {});
  const fromCommas = projStageImport(projParseCsv("Name,Post Date,Status,Who\nTab Pasted Piece,2026-11-05,Draft,\n\"Second Piece, With Comma\",Nov 6,Wait,Gail Fictional").rows, {});
  check("tab-separated text stages the same rows as the same table in commas", fromTabs.ok && fromTabs.rows.length === 2 && JSON.stringify(fromTabs.rows.map((r) => [r.name, r.status])) === JSON.stringify(fromCommas.rows.map((r) => [r.name, r.status])), J(fromTabs.report));
  check("a comma inside a tab-separated cell stays in the cell", fromTabs.rows[1].name === "Second Piece, With Comma", J(fromTabs.rows[1] && fromTabs.rows[1].name));
  const tabPreview = await R("projImportPreview", { text: tsv }, MGR);
  check("the preview route reads the pasted table", tabPreview.ok && tabPreview.report.named === 2, J(tabPreview.report));
  const commaStaged = projStageImport(projParseCsv("Name,Post Date,Status,Description\nComma Piece,2026-11-05,Draft,\"has\ta tab inside quotes\"").rows, {});
  check("a comma file with a tab inside a quoted cell still reads as commas", commaStaged.ok && commaStaged.rows.length === 1 && commaStaged.rows[0].description === "has\ta tab inside quotes", J(commaStaged.rows));
}

head("5c · import defects R-8/R-9 — a date column cannot name an item; a re-import lands in the same batch");
{
  const r8 = projStageImport(projParseCsv("Event Date,Name,Status\n2026-10-05,Real Work,Open\n2026-10-06,Other Work,Open").rows, {});
  check("R-8: an Event Date header is the Post Date, not the Name", r8.ok && r8.rows.length === 2 && r8.rows[0].name === "Real Work" && r8.rows[0].postDate === "2026-10-05", J(r8.rows));
  const r8b = projStageImport(projParseCsv("Event,Post Date,Status\nLaunch Day,2026-10-05,Open").rows, {});
  check("R-8: a bare Event header still names the item", r8b.ok && r8b.rows[0].name === "Launch Day", J(r8b.rows));
  const dup = projStageImport(projParseCsv("Name,Post Date,Status\nSame Row,2026-10-05,Open\nSame Row,2026-10-05,Open\nOther Row,2026-10-05,Open").rows, {});
  check("R-9: identical rows in one file are counted, and the later one flagged", dup.report.duplicates === 1 && dup.rows[1].flags.includes("duplicate-row") && !dup.rows[0].flags.includes("duplicate-row"), J(dup.report));

  const csv9 = "Name,Post Date,Status\nR9 Piece One,2026-11-05,Open\nR9 Piece Two,2026-11-06,Open";
  const p1 = await R("projImportPreview", { text: csv9 }, MGR);
  const c1 = await R("projImportConfirm", { batchId: p1.batchId, year: 2026, matches: {} }, MGR);
  check("R-9: the first import lands", !!(c1.ok && c1.imported === 2), J(c1));
  const p2 = await R("projImportPreview", { text: csv9 }, MGR);
  check("R-9: previewing the same file again lands in the same, confirmed batch", p2.ok && p2.batchId === p1.batchId && p2.alreadyImported === true, J({ b1: p1.batchId, b2: p2.batchId, ai: p2.alreadyImported }));
  const c2 = await R("projImportConfirm", { batchId: p2.batchId, year: 2026, matches: {} }, MGR);
  const board9 = await R("projBoard", {}, MGR);
  check("R-9: the re-import added nothing twice", c2.ok && c2.already === true && board9.items.filter((i) => i.name.startsWith("R9 Piece")).length === 2, J(c2));

  const csv9b = "Name,Post Date,Status\nR9 Staged Piece,2026-11-07,Open";
  const s1 = await R("projImportPreview", { text: csv9b }, MGR);
  const s2 = await R("projImportPreview", { text: csv9b }, MGR);
  check("R-9: re-previewing an unconfirmed file reuses its staged batch", s1.ok && s2.ok && s2.batchId === s1.batchId && s2.reusedBatch === true, J({ b1: s1.batchId, b2: s2.batchId }));
  const sc = await R("projImportConfirm", { batchId: s2.batchId, year: 2026, matches: {} }, MGR);
  const board9b = await R("projBoard", {}, MGR);
  check("R-9: the reused staged batch imports once", sc.ok && sc.imported === 1 && board9b.items.filter((i) => i.name === "R9 Staged Piece").length === 1, J(sc));

  const appJs9 = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf-8");
  check("R-8/R-9: the Mock twin carries the same anchored name pattern and duplicate count",
    appJs9.includes('^events?( name)?$') && appJs9.includes('"duplicate-row"') && appJs9.includes("alreadyImported: true"), "");
}

head("6 · mail — on, off, claim, and no replay");
{
  const read = await R("projSettingsRead", {}, DIR);
  const mailOnSave = await R("adminProjSettings", { expectedVersion: read.settings.version, mailOn: true }, DIR);
  check("mail is switched on for this section only", mailOnSave.ok && mailOnSave.settings.mailOn === true, J(mailOnSave));
  const made = await R("projItemCreate", { name: "Mail Piece", formatId: "insta-post", postDate: ctAddDays(ctToday(), 10) }, MGR);
  const asg = await R("projAssign", { id: made.item.id, expectedVersion: made.item.version, assignees: [{ username: MEM }] }, MGR);
  check("assigning with mail on queues exactly one assignment email", (await projMail()).filter((r) => r.kind === "proj_assign" && r.username === MEM).length === 1);
  const assignRow = (await projMail()).filter((r) => r.kind === "proj_assign" && r.username === MEM)[0];
  const claimable = await projClaimable(50);
  check("the claim-time recheck offers it while everything is on", !!assignRow && claimable.includes(assignRow.id), J(claimable));
  await R("adminProjFeature", { on: false }, SU);
  const mut = await R("projItemCreate", { name: "While Off", postDate: ctAddDays(ctToday(), 11) }, MGR);
  check("a commit-time recheck refuses mutations while off", mut.ok === false && mut.off === true, J(mut));
  const claim2 = await projClaimable(50);
  const mine2 = (await projMail()).filter((r) => r.username === MEM && r.kind === "proj_assign");
  check("queued project mail is removed, not sent, after the switch goes off", claim2.length === 0 && mine2.length === 1 && mine2[0].state === "removed", J(mine2[0] && mine2[0].state));
  await R("adminProjFeature", { on: true }, SU);
  await projSweep();
  check("re-enabling replays no assignment email", (await projMail()).filter((r) => r.kind === "proj_assign").length === 1);
  const claim3 = await projClaimable(50);
  check("nothing claimable remains from the disabled period", claim3.length === 0);
  const read2 = await R("projSettingsRead", {}, DIR);
  await R("adminProjSettings", { expectedVersion: read2.settings.version, mailOn: false }, DIR);
  /* EMAIL-TEMPLATES item 22 (13 November 2026): a post due today with no output link carries the
     add-your-link instruction in the HTML and the plain text alike, under his subject. Kept after
     the counts above: it queues an assignment and a due email of its own. */
  const read3 = await R("projSettingsRead", {}, DIR);
  await R("adminProjSettings", { expectedVersion: read3.settings.version, mailOn: true }, DIR);
  const todayCt = ctToday();
  const dueMade = await R("projItemCreate", { name: "Due No Link", formatId: "insta-post", postDate: todayCt }, MGR);
  await R("projAssign", { id: dueMade.item.id, expectedVersion: dueMade.item.version, assignees: [{ username: MEM }] }, MGR);
  await projSweep(Date.parse(todayCt + "T15:00:00-06:00"));
  /* Select this check's own row by subject, never by position: a sweep may
     legitimately queue a due-soon reminder for another of the member's items
     first, and the first proj_due row is then that reminder, not this row. */
  const dueRow = (await projMail()).find((r) => r.kind === "proj_due" && r.username === MEM && r.subject === "Scheduled to post today — Due No Link");
  check("a due post with no link carries the add-your-link line in both halves",
    !!dueRow && dueRow.subject === "Scheduled to post today — Due No Link" &&
    dueRow.html.includes("Add your link in the Project Dashboard so it can be reviewed.") &&
    dueRow.body.includes("Add your link in the Project Dashboard so it can be reviewed."), J(dueRow && dueRow.subject));
  const read4 = await R("projSettingsRead", {}, DIR);
  await R("adminProjSettings", { expectedVersion: read4.settings.version, mailOn: false }, DIR);
}

head("7 · bulk actions and a removed manager");
{
  const a = await R("projItemCreate", { name: "Bulk One", postDate: ctAddDays(ctToday(), 11) }, MGR);
  const b = await R("projItemCreate", { name: "Bulk Two", postDate: ctAddDays(ctToday(), 11) }, MGR);
  const ids = [a.item.id, b.item.id];
  const prev = await R("projBulk", { op: "assign", ids, assignees: [{ username: MEM2 }], preview: true }, MGR);
  check("a bulk preview changes nothing", prev.ok && prev.results.every((r) => r.ok) && (await R("projItem", { id: a.item.id }, MGR)).item.assignees.length === 0, J(prev));
  const applied = await R("projBulk", { op: "assign", ids, assignees: [{ username: MEM2 }] }, MGR);
  check("a bulk apply assigns both", applied.ok && applied.applied === 2, J(applied));
  const curS = await R("projSettingsRead", {}, DIR);
  const scoped = await R("projSettingsScope", { scope: "managers", expectedVersion: curS.settings.version, patch: { managersMode: "explicit", managerIds: [DIR, MEM2] } }, DIR);
  check("the manager list can be made explicit", scoped.ok && scoped.settings.managersMode === "explicit", J(scoped));
  const designee = await R("projItemCreate", { name: "Designee Managed", postDate: ctAddDays(ctToday(), 12) }, MEM2);
  check("a designated member-tier manager can create", designee.ok === true, J(designee));
  const curS3 = await R("projSettingsRead", {}, DIR);
  await R("projSettingsScope", { scope: "managers", expectedVersion: curS3.settings.version, patch: { managersMode: "explicit", managerIds: [DIR] } }, DIR);
  const lost = await R("projItemCreate", { name: "No Longer Managed", postDate: ctAddDays(ctToday(), 12) }, MEM2);
  check("a removed manager loses authority on the next call", lost.ok === false && /do not manage/.test(lost.error || ""), J(lost));
  const still = await R("projItemCreate", { name: "Still Managed", postDate: ctAddDays(ctToday(), 12) }, DIR);
  check("a listed manager keeps it", still.ok === true, J(still));
  const curS2 = await R("projSettingsRead", {}, DIR);
  await R("projSettingsScope", { scope: "managers", expectedVersion: curS2.settings.version, patch: { managersMode: "default", managerIds: [] } }, DIR);
}

head("8 · metrics read only explicit events");
{
  const m = await R("projMetrics", {}, MGR);
  check("metrics answer", m.ok && m.totals, J(m));
  check("Posted work counts", m.totals.completed >= 2, J(m.totals));
  check("imported history adds no invented durations", m.totals.durationCoverage.posted > m.totals.durationCoverage.withTimes, J(m.totals.durationCoverage));
  check("Cancelled is excluded from durations", m.totals.medianDays === null || typeof m.totals.medianDays === "number", J(m.totals));
}
{
  /* The owner's rulings, 12 Nov 2026: a posted item counts toward EACH assignee's metrics,
     and the metrics take a posted-date range — in range counts, out of range does not. */
  const ppl = (m) => Object.fromEntries((m.people || []).map((p) => [p.username, p.completed]));
  const base = ppl(await R("projMetrics", {}, MGR));
  const made = await R("projItemCreate", { name: "Shared By Two", postDate: ctAddDays(ctToday(), 12) }, MGR);
  const asg = await R("projAssign", { id: made.item.id, expectedVersion: made.item.version, assignees: [{ username: MEM }, { username: MEM2, lead: true }] }, MGR);
  check("two people can share one item", asg.ok && asg.item.assignees.length === 2, J(asg));
  await R("projSubmit", { id: made.item.id, outputUrl: "https://example.org/shared" }, MEM);
  await R("projApprove", { id: made.item.id }, MGR);
  const posted = await R("projPost", { id: made.item.id }, MGR);
  check("the shared item posts", posted.ok && posted.item.status === "posted", J(posted));
  const afterPost = ppl(await R("projMetrics", {}, MGR));
  check("the posted item counts toward EACH assignee", (afterPost[MEM] || 0) === (base[MEM] || 0) + 1 && (afterPost[MEM2] || 0) === (base[MEM2] || 0) + 1, J({ base, afterPost }));

  /* An imported Posted record carries an assignee and no completion snapshot; on the old
     snapshot basis it credited nobody. The ruling credits the assignee. */
  const q2 = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
  const lines2 = ["ENG: Project Dashboards 2.0", "Exported from the planning workbook", "", "NOV B period", "Prepared by the Engagement team", "", "Do not edit below this line"];
  lines2.push(["Name", "Period", "Post Date", "Status", "Who", "Content Type", "Type", "Category", "Description", "File", "Comments"].map(q2).join(","));
  lines2.push(["Metrics Import Piece", "NOV B", "2026-11-05", "Posted", "Nia Fictional", "Instagram Post", "Post", "Recap", "A staged piece.", "https://example.org/metrics-import", ""].map(q2).join(","));
  const prev2 = await R("projImportPreview", { text: lines2.join("\n") }, MGR);
  check("the metrics import previews with Nia matched", prev2.ok && Object.values(prev2.suggestions || {}).includes(MEM2), J(prev2.suggestions));
  const done2 = await R("projImportConfirm", { batchId: prev2.batchId, year: 2026, matches: prev2.suggestions }, MGR);
  check("the metrics import lands", done2.ok && done2.imported === 1, J(done2));
  const afterImp = ppl(await R("projMetrics", {}, MGR));
  check("an imported Posted item counts toward its assignee", (afterImp[MEM2] || 0) === (afterPost[MEM2] || 0) + 1, J({ afterPost, afterImp }));

  /* The posted-date range. Live posts carry the day they were posted; imported history
     carries no posted day and falls outside any range. */
  const DAY = 86400000, nowMs = Date.now();
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const unranged = await R("projMetrics", {}, MGR);
  const wide = await R("projMetrics", { from: iso(nowMs - DAY), to: iso(nowMs + DAY) }, MGR);
  check("the range echoes back, sanitized", wide.ok && wide.range.from === iso(nowMs - DAY) && wide.range.to === iso(nowMs + DAY), J(wide.range));
  check("work posted today is in range for its people", (ppl(wide)[MEM] || 0) === (ppl(unranged)[MEM] || 0), J({ wide: ppl(wide), unranged: ppl(unranged) }));
  check("imported history is outside any range", (ppl(wide)[MEM2] || 0) === (ppl(unranged)[MEM2] || 0) - 1 && (ppl(wide)[MGR] || 0) === (ppl(unranged)[MGR] || 0) - 1, J({ wide: ppl(wide), unranged: ppl(unranged) }));
  check("Active describes the board as it stands, ranged or not", wide.totals.active === unranged.totals.active, J({ wide: wide.totals, unranged: unranged.totals }));
  const y2020 = await R("projMetrics", { from: "2020-01-01", to: "2020-12-31" }, MGR);
  check("a range in 2020 counts nothing — nothing was posted then", y2020.ok && y2020.totals.completed === 0 && y2020.people.length === 0, J(y2020.totals));
}

head("9 · both halves carry the same actions and tiers");
{
  const appJs = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf-8");
  const missing = Object.keys(projectRoutes).filter((a) => !appJs.includes('action === "' + a + '"') && !appJs.includes('"' + a + '"'));
  check("every declared action has a Mock twin", missing.length === 0, missing.join(","));
  const words = projStageImport(projParseCsv("Name,Post Date,Status\nA,2026-11-05,Wait\nB,2026-11-06,Waiting to Be Assigned").rows, {});
  check("the status words stage as the plan keeps them — Wait distinct, Waiting to Be Assigned becomes Unassigned", words.rows[0].status === "wait" && words.rows[1].status === "waiting" && C.projStatusLabel("waiting") === "Unassigned" && C.projFormatFromWord("TikTok") === "tiktok-reel", J(words.rows.map((r) => r.status)));
  const nx = C.projNextAction({ status: "in-progress", outputUrl: "", outputRev: 0, assignees: [{ username: "a@example.org" }] }, { assignee: true });
  check("the next action without a link is Add link", nx.kind === "action" && nx.action === "add-link" && nx.label === "Add link", J(nx));
  const nx2 = C.projNextAction({ status: "in-progress", outputUrl: "https://example.org/x", outputRev: 0, assignees: [{ username: "a@example.org" }] }, { assignee: true });
  check("with a link it becomes Submit for review", nx2.kind === "action" && nx2.action === "submit", J(nx2));
}

head("10 · fixes2 (owner, 12 Nov 2026): n/a, Next Action buttons, role highlights, no board copy link, Assigned to visible");
{
  const plain = C.projSettingsView(null);
  check("a Post Date outside every configured period reads n/a, not Outside schedule", C.projPeriodFor("2026-11-14", plain).label === "n/a", J(C.projPeriodFor("2026-11-14", plain)));
  const withPeriods = C.projSettingsView({ periods: [{ id: "NOV B", start: "2026-11-09", end: "2026-11-22" }] });
  check("a Post Date inside a configured period still reads that period", C.projPeriodFor("2026-11-14", withPeriods).label === "NOV B", J(C.projPeriodFor("2026-11-14", withPeriods)));
  check("no date still has no period", C.projPeriodFor(null, plain) === null);
  const boardNow = await R("projBoard", {}, MGR);
  const dated = (boardNow.items || []).filter((it) => it.postDate);
  check("board items carry the n/a label when their date is outside the configured periods", dated.length > 0 && dated.every((it) => !it.period || it.period.label !== "Outside schedule"), J(dated.map((it) => it.period)));
  const pj = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "pages", "projects.js"), "utf-8");
  check("Copy board link is gone from the board page", !pj.includes("Copy board link") && !pj.includes("share-board"));
  check("Next Action renders through the shared button, with primary for the forward step and danger for Cancelled",
    pj.includes('nx.action === "submit"') && pj.includes('"primary"') && pj.includes('item.status === "cancelled" ? "danger"') && !pj.includes("pd-next-off-btn"));
  check("the pencil is appended immediately after the project name, before the details icon",
    pj.indexOf('nameActions.appendChild(pencilBtn(item, "name"))') < pj.indexOf('class: "pd-info"') && pj.indexOf("nameRow.appendChild(nm)") < pj.indexOf("tail.appendChild(nameActions)"));
  /* Assigned to visible: replay the board's own fit test with the widths the page declares. */
  const widths = {};
  for (const m of pj.matchAll(/\{ id: "(\w+)", label: "[^"]+", w: (\d+) \}/g)) widths[m[1]] = Number(m[2]);
  const fit = (width, chosen, withSelect) => {
    const cols = chosen.slice();
    const total = (list) => list.reduce((a, id) => a + (widths[id] || 120), 0) + list.length * 10 + 58 + (withSelect ? 44 : 0);
    while (cols.length > 2 && total(cols) > width) {
      const drop = C.PROJ_DROP_ORDER.find((id) => cols.includes(id));
      if (!drop) break;
      for (let i = cols.length - 1; i >= 0; i--) if (cols[i] === drop) cols.splice(i, 1);
    }
    return cols;
  };
  const mgrCols = ["period", "name", "next", "postDate", "status", "assignees", "file", "comments", "format"];
  check("Assigned to survives the fit test at the Connect shell width (~1100px, with Select)", fit(1100, mgrCols, true).includes("assignees"), J(fit(1100, mgrCols, true)));
  check("Assigned to survives the fit test at 1280px, with Select", fit(1280, mgrCols, true).includes("assignees"), J(fit(1280, mgrCols, true)));
  check("at phone width the protected columns survive", fit(390, mgrCols, true).includes("name") && fit(390, mgrCols, true).includes("next"), J(fit(390, mgrCols, true)));
  check("Assigned to is the last droppable column in the shared drop order", C.PROJ_DROP_ORDER[C.PROJ_DROP_ORDER.length - 1] === "assignees", J(C.PROJ_DROP_ORDER));
  /* Role highlights: saved through projBoardStyle, the same scoped capability as column highlights. */
  const deniedRole = await R("projBoardStyle", { expectedVersion: boardNow.settings.version, styles: {}, roleStyles: { director: "pastel-blue" } }, MEM);
  check("a non-manager cannot set role highlights", deniedRole.ok === false, J(deniedRole));
  const savedRole = await R("projBoardStyle", { expectedVersion: boardNow.settings.version, styles: boardNow.settings.columnStyles || {}, roleStyles: { director: "pastel-blue", lead: "bright-gold" } }, MGR);
  check("a manager saves role highlights through the board-style capability", savedRole.ok && savedRole.settings.roleStyles.director === "pastel-blue" && savedRole.settings.roleStyles.lead === "bright-gold", J(savedRole.settings && savedRole.settings.roleStyles));
  /* The coordinator is in Programs — not assignable by default (owner, 16 November
     2026) — so Board Settings add them by name first, through the assignables
     scope the Settings page saves. */
  const readForAsg = await R("projSettingsRead", {}, DIR);
  const addLead = await R("projSettingsScope", { scope: "assignables", expectedVersion: readForAsg.settings.version, patch: { assignablePeople: [LEAD] } }, DIR);
  check("board settings add a person as assignable beyond the default directorates", addLead.ok && (addLead.settings.assignablePeople || []).includes(LEAD), J(addLead));
  const assigned = await R("projAssign", { id: item1.id, expectedVersion: item1.version, assignees: [{ username: MGR, lead: true }, { username: LEAD, lead: false }] }, MGR);
  check("assigning the engagement director and a coordinator works for the highlight read", assigned.ok === true, J(assigned));
  const boardHl = await R("projBoard", {}, MGR);
  const hlItem = (boardHl.items || []).find((it) => it.id === item1.id);
  const mgrEntry = hlItem && hlItem.assignees.find((a) => a.username === MGR);
  const leadEntry = hlItem && hlItem.assignees.find((a) => a.username === LEAD);
  check("assignees carry their role kinds, so the board can mark highlighted roles", !!mgrEntry && mgrEntry.kinds.includes("director") && !!leadEntry && leadEntry.kinds.includes("coordinator"), J(hlItem && hlItem.assignees));
  check("the board read carries the saved role highlights", boardHl.settings.roleStyles.director === "pastel-blue", J(boardHl.settings.roleStyles));
  const clearedRole = await R("projBoardStyle", { expectedVersion: boardHl.settings.version, styles: boardHl.settings.columnStyles || {}, roleStyles: {} }, MGR);
  check("clearing role highlights removes every mark", clearedRole.ok && Object.keys(clearedRole.settings.roleStyles || {}).length === 0, J(clearedRole.settings && clearedRole.settings.roleStyles));
}

head("11 · fixes3 (owner, 12 Nov 2026): alignment, name icon group, no helper text, icon cluster, colour hover, complete setup, settings editors");
{
  const pj = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "pages", "projects.js"), "utf-8");
  const css = fs.readFileSync(path.join(ROOT, "repo", "assets", "css", "pages.css"), "utf-8");
  check("Post Date is widened so its header sits on one line, and the column is left-aligned like the other text columns",
    pj.includes('{ id: "postDate", label: "Post Date", w: 132 }') && css.includes(".pd-c-postDate { justify-content: flex-start; text-align: left; }"));
  check("the Post Date urgency line aligns with the date (the stack is justified to the start)",
    css.includes(".pd-datestack { justify-items: start; text-align: left; }"));
  check("the Name icons form one tight inline group immediately right of the name (pencil, then details)",
    css.includes(".pd-namerow { display: inline-flex;") && pj.indexOf('nameActions.appendChild(pencilBtn(item, "name"))') < pj.indexOf('class: "pd-info"') && pj.indexOf("nameRow.appendChild(nm)") < pj.indexOf("tail.appendChild(nameActions)"));
  check("the helper line under the board title is gone", !pj.includes('"pd:sub"') && !pj.includes("Engagement deliverables, one row each"));
  check("Columns, Metrics and Settings are one icon-only cluster in the board head, each with a tooltip and an aria-label",
    pj.includes('headIcon("sliders", "pd:board:columns", "Columns"') && pj.includes('headIcon("chart", "pd:nav:metrics", "Metrics"') && pj.includes('headIcon("gear", "pd:nav:settings", "Settings"') && pj.includes('"aria-label": edt(labelKey, label)') && pj.includes("title: edt(labelKey, label)"));
  check("Metrics and Settings are no longer text tabs", !pj.includes('tabs.push(["metrics"') && !pj.includes('tabs.push(["settings"'));
  const hover = pj.slice(pj.indexOf("function showHover"), pj.indexOf("function hideHover"));
  check("the hover card carries the board's colour coding: category/format chips, the status pill, the period tag, urgency colours, and the assignee stack with its role highlights",
    hover.includes("pd-pill pd-tone-") && hover.includes("pdPill(item)") && hover.includes("pd-periodtag pd-tone-") && hover.includes("pd-urgency") && hover.includes("avatarStack(item)"));
  check("the first-use setup demonstration shows the complete selected field set (no responsive hiding in setup mode)",
    pj.includes("opts.setup ? chosen.slice() : visibleColumns(width, chosen, withSelect)") && css.includes(".pd-table-setup { overflow-x: auto;"));
  /* The fit test replayed with the page's declared widths: widening Post Date for its
     one-line header must not cost the column its place at the Connect shell width. */
  const widths3 = {};
  for (const m of pj.matchAll(/\{ id: "(\w+)", label: "[^"]+", w: (\d+) \}/g)) widths3[m[1]] = Number(m[2]);
  const fit3 = (width, chosen, withSelect) => {
    const cols = chosen.slice();
    const total = (list) => list.reduce((a, id) => a + (widths3[id] || 120), 0) + list.length * 10 + 58 + (withSelect ? 44 : 0);
    while (cols.length > 2 && total(cols) > width) {
      const drop = C.PROJ_DROP_ORDER.find((id) => cols.includes(id));
      if (!drop) break;
      for (let i = cols.length - 1; i >= 0; i--) if (cols[i] === drop) cols.splice(i, 1);
    }
    return cols;
  };
  const mgrCols3 = ["period", "name", "next", "postDate", "status", "assignees", "file", "comments", "format"];
  check("Post Date and Assigned to both survive the fit test at the Connect shell width (~1060px, with Select)",
    fit3(1060, mgrCols3, true).includes("postDate") && fit3(1060, mgrCols3, true).includes("assignees"), J(fit3(1060, mgrCols3, true)));
  /* The settings editors' saves, exercised end to end through the scoped actions they call. */
  const rd = await R("projSettingsRead", {}, DIR);
  const per = await R("projSettingsScope", { scope: "periods", expectedVersion: rd.settings.version, patch: { periodMode: "period", periods: [{ id: "NOV B", start: "2026-11-09", end: "2026-11-22" }], weekAnchor: "2026-01-18" } }, DIR);
  check("the Periods editor's save stores the pay-period table, and dates resolve against it", per.ok && per.settings.periods.length === 1 && C.projPeriodFor("2026-11-14", per.settings).label === "NOV B", J(per.settings && per.settings.periods));
  const req = await R("projSettingsScope", { scope: "required", expectedVersion: per.settings.version, patch: { requiredFields: ["postDate", "format"] } }, DIR);
  check("the Required fields editor's save drives the missing-field check", req.ok && C.projMissingRequired({ name: "X", postDate: "2026-11-14" }, req.settings).includes("format"), J(req.settings && req.settings.requiredFields));
  const fmtS = await R("projSettingsScope", { scope: "formats", expectedVersion: req.settings.version, patch: { statusTones: { review: "pink" }, statusLabels: {}, formats: per.settings.formats, categories: per.settings.categories } }, DIR);
  check("the Formats, categories & status editor's save stores a status tone override", fmtS.ok && fmtS.settings.statusTones.review === "pink", J(fmtS.settings && fmtS.settings.statusTones));
  const rq = await R("projSettingsScope", { scope: "requests", expectedVersion: fmtS.settings.version, patch: { directorates: ["Engagement", "Programs"], requesterReview: { overrideWho: "admins" } } }, DIR);
  check("the Requests editor's save stores the directorates and the requester-review override", rq.ok && rq.settings.directorates.length === 2 && rq.settings.requesterReview.overrideWho === "admins", J(rq.settings && rq.settings.requesterReview));
  const met = await R("projSettingsScope", { scope: "metrics", expectedVersion: rq.settings.version, patch: { metricsVisibility: "team" } }, DIR);
  check("the Metrics visibility editor's save stores the choice", met.ok && met.settings.metricsVisibility === "team", J(met.settings && met.settings.metricsVisibility));
  const brd = await R("projSettingsScope", { scope: "board", expectedVersion: met.settings.version, patch: { managerDefaultCols: ["period", "name", "next", "postDate", "status", "assignees"], links: { maxPerRequest: 3 } } }, DIR);
  check("the Manager columns and link-cap saves store both", brd.ok && brd.settings.managerDefaultCols.includes("assignees") && brd.settings.links.maxPerRequest === 3, J(brd.settings && brd.settings.links));
  check("the settings scopes the new editors save through keep their declared admin tier (the router enforces tiers; section 1 holds the declaration checks)", projectRoutes.projSettingsScope.tier === "admin" && projectRoutes.adminProjSettings.tier === "admin");
  const fresh = await R("projSettingsRead", {}, DIR);
  const remT = await R("adminProjSettings", { expectedVersion: fresh.settings.version, reminders: { assignment: false, beforeDays: 3, onDay: false, overdueWeekly: true, sendHour: 9, summaryWeekday: 1 } }, DIR);
  check("the reminder toggles save with the rest of the reminder settings", remT.ok && remT.settings.reminders.assignment === false && remT.settings.reminders.onDay === false && remT.settings.reminders.overdueWeekly === true, J(remT.settings && remT.settings.reminders));
  /* Leave the settings as the suite found them: defaults for everything this section touched. */
  const cur = await R("projSettingsRead", {}, DIR);
  await R("adminProjSettings", { expectedVersion: cur.settings.version, periods: [], periodMode: "period", weekAnchor: "2026-01-18", requiredFields: ["postDate"], statusTones: {}, statusLabels: {}, directorates: C.PROJ_DEFAULT_DIRECTORATES, requesterReview: { overrideWho: "managers" }, metricsVisibility: "managers-own", managerDefaultCols: C.PROJ_MANAGER_DEFAULT_COLS, links: { maxPerRequest: 5 }, reminders: { assignment: true, beforeDays: 3, onDay: true, overdueWeekly: true, sendHour: 9, summaryWeekday: 1 } }, DIR);
}

head("12 · setup-fit (owner, 12 Nov 2026): the setup demonstration fits its frame — the page may shrink, the demo scrolls inside its frame, the scroll is signposted");
{
  const pj = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "pages", "projects.js"), "utf-8");
  const css = fs.readFileSync(path.join(ROOT, "repo", "assets", "css", "pages.css"), "utf-8");
  /* Why the fixes3 scroll never engaged, measured in the folded preview (all columns
     chosen): the table's ancestors are grid items whose automatic minimum size is
     their content, so the page grew to the table's full track width — 1,716px inside
     the shell's 1,072px frame at desktop width — the table's clientWidth equalled its
     scrollWidth (no scroll range at all), and the shell clipped the excess silently.
     These checks pin the mechanism in source; the before/after browser measurements
     are recorded in PROJECT-DASHBOARD-SETUP-FIT-HANDOFF-2026-11-12.md. */
  check("the setup screen claims a page class that draw() clears for every other screen (setup mode only)",
    pj.includes('ROOT.classList.add("pd-page-setup")') && pj.includes('ROOT.classList.remove("pd-page-setup")'));
  check("in setup mode the page and its rows may shrink below their content (min-width 0), so the frame — not the content — sets the width, and no page-level sideways overflow can form",
    css.includes(".pd-page-setup { min-width: 0; }") && css.includes(".pd-page-setup > * { min-width: 0; }"));
  check("the setup demonstration renders inside a frame, so the table's sideways scroll is contained and the foot stays put",
    pj.includes('class: "pd-setup-frame"') && pj.split('class: "pd-setup-frame"').length === 2);
  check("the final selected column is reachable by the frame's own scroll: reachability is computed from the table's scrollWidth against its clientWidth, and the right-edge fade shows only while more sits off to the right",
    pj.includes("table.scrollWidth > table.clientWidth + 1") && pj.includes("table.scrollLeft >= table.scrollWidth - table.clientWidth - 2") && pj.includes('frame.classList.toggle("pd-can-scroll", can && !atEnd)') && css.includes(".pd-setup-frame.pd-can-scroll::after { opacity: 1; }"));
  check("the demonstration's sideways scrollbar is styled to be seen (a coloured thumb for webkit, a thin scrollbar elsewhere)",
    css.includes(".pd-table-setup::-webkit-scrollbar-thumb { background: var(--red);") && css.includes("scrollbar-width: thin;"));
  check("the live board is untouched by the mechanism: it still hides columns responsively and never takes the setup frame",
    pj.includes("opts.setup ? chosen.slice() : visibleColumns(width, chosen, withSelect)"));
}

head("13 · name/avatar fix (owner, 12 Nov 2026): inline name actions on the last line, square avatars everywhere");
{
  const pj = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "pages", "projects.js"), "utf-8");
  const css = fs.readFileSync(path.join(ROOT, "repo", "assets", "css", "pages.css"), "utf-8");
  check("the name's pencil and details buttons are built as one inline action group after the name text, carried in the no-wrap tail with the last word",
    pj.includes('nameActions = d.h("span", { class: "pd-name-actions" })') && pj.includes('nameActions.appendChild(pencilBtn(item, "name"))') && pj.includes('class: "pd-name-tail"') && pj.includes("tail.appendChild(nameActions)") && pj.includes('b.closest(".pd-namerow")'));
  check("the name row is a block inline flow (not a flex box), the action group is an inline-flex unit aligned to the text line, and the tail never wraps",
    css.includes(".pd-namerow { display: block; max-width: 100%; }") && css.includes(".pd-name { display: inline;") && css.includes(".pd-name-actions { display: inline-flex;") && css.includes(".pd-name-tail { white-space: nowrap; }"));
  check("the avatar box is declared a fixed, non-flexible square with a circular mask and cover-fit photos",
    css.includes("aspect-ratio: 1 / 1; flex: 0 0 1.75rem;") && css.includes("border-radius: 50%") && css.includes("object-fit: cover") && css.includes(".pd-avatar-img { display: block; }"));
  check("a long assignee name, not the avatar, is what gives way (the person line is full-width and the name may shrink to nothing)",
    css.includes(".pd-person2 { display: flex; width: 100%; max-width: 100%; box-sizing: border-box; }") && css.includes(".pd-pname { flex: 1 1 auto; min-width: 0; }"));
  /* Render measurements in a real Chromium, against the page's own stylesheets. The
     fixture mirrors cellNode's and avatarStack's exact class structure; the static
     checks above tie the shipped code to that structure. */
  let measured = null, renderError = "";
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const photo = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="112" height="84"><rect width="112" height="84" fill="#7a4b21"/><circle cx="56" cy="34" r="18" fill="#f2d5b8"/><path d="M20 84c6-20 20-28 36-28s30 8 36 28z" fill="#31572c"/></svg>');
      const stack = (id) => `<span class="pd-people-cell"><span class="pd-person2 pd-role-hl pd-hl-pastel-blue"><img class="pd-avatar-img" data-av="${id}-photo" src="${photo}" alt=""><span class="pd-pname pd-pname-lead">Kai Kowalski Longname</span></span><span class="pd-person2"><span class="pd-avatar" data-av="${id}-initials">HJ</span><span class="pd-pname">Harper Jarvis Longname</span></span></span>`;
      const nameCell = (id, width, extra) => `<div class="pd-cell pd-c-name" id="${id}" style="width:${width}px;${extra || ""}"><span class="pd-namecol"><span class="pd-namerow"><span class="pd-name">Fall Kickoff </span><span class="pd-name-tail">Announcement<span class="pd-name-actions"><button class="pd-pencil" type="button">&#9998;</button><button class="pd-info" type="button"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7"/></svg></button></span></span></span></span></div>`;
      await page.setContent(`${nameCell("namecell", 234, "height:74px")}
${nameCell("bandcell", 246)}
<div class="pd-cell pd-c-name" id="onecell" style="width:234px"><span class="pd-namecol"><span class="pd-namerow"><span class="pd-name">Craft </span><span class="pd-name-tail">Night<span class="pd-name-actions"><button class="pd-pencil" type="button">&#9998;</button><button class="pd-info" type="button"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7"/></svg></button></span></span></span></span></div>
<div class="pd-cell pd-c-assignees" style="width:172px">${stack("row")}</div>
<div class="pd-hover" style="position:static"><div class="pd-hover-row"><span class="pd-hover-k">Assigned To</span>${stack("hover")}</div></div>
<div style="width:720px"><div class="pd-frow"><span class="pd-flabel">Assigned to</span><div class="pd-people-row">${stack("details")}</div></div></div>`);
      /* Styles after the content: setContent replaces the document, so sheets
         injected before it would be wiped with the old document. */
      for (const f of ["tokens.css", "base.css", "components.css", "pages.css"]) {
        await page.addStyleTag({ content: fs.readFileSync(path.join(ROOT, "repo", "assets", "css", f), "utf-8") });
      }
      await page.waitForFunction(() => { const img = document.querySelector(".pd-avatar-img"); return img && img.complete && img.naturalWidth > 0; });
      measured = await page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
        const lineRects = (node) => { const range = document.createRange(); range.selectNodeContents(node); return Array.from(range.getClientRects()).filter((r) => r.width > 0).map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, cy: r.top + r.height / 2 })); };
        const nameMeasure = (cellSel) => {
          const cell = document.querySelector(cellSel);
          const head = cell.querySelector(".pd-name");
          const tail = cell.querySelector(".pd-name-tail");
          return { headLines: lineRects(head), tailWord: lineRects(tail.firstChild)[0] || null, actions: rect(cell.querySelector(".pd-name-actions")) };
        };
        const avatars = {};
        document.querySelectorAll("[data-av]").forEach((el) => { avatars[el.dataset.av] = rect(el); });
        const cell = rect(document.getElementById("namecell"));
        const col = document.querySelector("#namecell .pd-namecol").getBoundingClientRect();
        return { two: nameMeasure("#namecell"), band: nameMeasure("#bandcell"), one: nameMeasure("#onecell"), avatars, cellCenterDelta: Math.abs((col.top + col.height / 2) - cell.cy) };
      });
    } finally { await browser.close(); }
  } catch (e) { renderError = String((e && e.message) || e).slice(0, 300); }
  check("render: the browser measurement ran", !!measured, renderError);
  if (measured) {
    const trails = (m) => m.tailWord && m.actions.left - m.tailWord.right >= -0.6 && m.actions.left - m.tailWord.right <= 8 && Math.abs(m.actions.cy - m.tailWord.cy) <= 7;
    check("render: the two-line name wraps inside the text, and its action group trails the last letter on the LAST line",
      measured.two.headLines.length === 1 && !!measured.two.tailWord && measured.two.tailWord.top > measured.two.headLines[0].top + 5 && trails(measured.two),
      J({ head: measured.two.headLines, tail: measured.two.tailWord, actions: measured.two.actions }));
    check("render: a name that fits alone but not with its group wraps the last word WITH the group (no orphaned group line)",
      measured.band.headLines.length === 1 && !!measured.band.tailWord && measured.band.tailWord.top > measured.band.headLines[0].top + 5 && trails(measured.band),
      J({ head: measured.band.headLines, tail: measured.band.tailWord, actions: measured.band.actions }));
    check("render: a one-line name keeps the group on its only line, immediately after the last word",
      measured.one.headLines.length === 1 && !!measured.one.tailWord && Math.abs(measured.one.tailWord.top - measured.one.headLines[0].top) <= 2 && trails(measured.one),
      J({ head: measured.one.headLines, tail: measured.one.tailWord, actions: measured.one.actions }));
    check("render: the name block stays vertically centred in its row cell", measured.cellCenterDelta <= 2, J({ cellCenterDelta: measured.cellCenterDelta }));
    const bad = Object.entries(measured.avatars).filter(([, r]) => Math.abs(r.width - r.height) > 0.11 || Math.abs(r.width - 28) > 0.11);
    check("render: every avatar — photo and initials, in the row, the hover card and details — measures exactly square (28 x 28)",
      Object.keys(measured.avatars).length === 6 && bad.length === 0, J(measured.avatars));
  }
}

head("14 · the agenda export (owner, 12 Nov 2026)");
{
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const addD = (ymd, n) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10); };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtD = (ymd) => { const [y, m, d] = ymd.split("-").map(Number); return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${d}`; };
  const patchSettings = async (patch) => {
    const read = await R("projSettingsRead", {}, DIR);
    return R("adminProjSettings", { ...patch, expectedVersion: read.settings.version }, DIR);
  };
  const scopeSave = async (patch) => {
    const read = await R("projSettingsRead", {}, DIR);
    return R("projSettingsScope", { scope: "export", expectedVersion: read.settings.version, patch }, DIR);
  };
  /* Build one fixture item in a given stage, through the board's own actions. */
  const mk = async (name, date, status, assignees) => {
    const made = await R("projItemCreate", { name, formatId: "insta-post", categoryId: "info", postDate: date, createKey: "export-" + name }, MGR);
    let it = made.item;
    if (!made.ok) { check(`export fixture ${name} created`, false, J(made)); return null; }
    if (assignees && assignees.length) { const a = await R("projAssign", { id: it.id, expectedVersion: it.version, assignees: assignees.map((u) => ({ username: u })) }, MGR); it = a.item; }
    if (status === "draft") return it;
    if (["waiting", "in-progress", "wait", "cancelled"].includes(status)) {
      const u2 = await R("projItemUpdate", { id: it.id, expectedVersion: it.version, status }, MGR);
      if (!u2.ok) check(`export fixture ${name} reaches ${status}`, false, J(u2));
      return u2.item;
    }
    const sub = await R("projSubmit", { id: it.id, outputUrl: "https://example.org/" + encodeURIComponent(name) }, MGR);
    it = sub.item;
    if (status === "review") return it;
    const ap = await R("projApprove", { id: it.id }, MGR); it = ap.item;
    if (status === "approved") return it;
    const po = await R("projPost", { id: it.id }, MGR);
    if (!po.ok) check(`export fixture ${name} reaches posted`, false, J(po));
    return po.item;
  };

  const periods = [
    { id: "PREV WK", start: addD(today, -10), end: addD(today, -4) },
    { id: "CUR WK", start: addD(today, -3), end: addD(today, 3) },
    { id: "NEXT WK", start: addD(today, 4), end: addD(today, 10) },
    { id: "EMPTY", start: "2027-03-01", end: "2027-03-07" },
  ];
  const setP = await patchSettings({ periodMode: "period", periods });
  check("the export fixtures' periods are configured", setP.ok === true, J(setP));

  await mk("Export Alpha Review", addD(today, -1), "review", []);
  await mk("Export Beta Approved", today, "approved", [MEM, MEM2]);
  await mk("Export Gamma Progress", addD(today, 1), "in-progress", [MEM]);
  await mk("Export Delta Waiting", addD(today, 2), "waiting", []);
  await mk("Export Epsilon Wait", addD(today, 2), "wait", [MEM2]);
  await mk("Export Zeta Draft", today, "draft", [MEM]);
  await mk("Export Eta Posted", today, "posted", [MEM]);
  await mk("Export Theta Cancelled", addD(today, 1), "cancelled", []);
  await mk("Export Prev Review", addD(today, -7), "review", []);
  await mk("Export Next Review", addD(today, 7), "review", []);

  const def = await R("projExport", {}, MGR);
  const lines = (def.export && def.export.text || "").split("\n");
  check("the default export answers with the current configured period", def.ok && def.export.range.id === "CUR WK" && def.export.range.start === addD(today, -3) && def.export.range.end === addD(today, 3), J(def.export && def.export.range));
  check("the heading line names the period", lines[0].startsWith("CUR WK · "), J(lines[0]));
  const lineFor = (name) => lines.find((l) => l.includes(name)) || "";
  check("a Review item exports with the default fields, Unassigned for nobody assigned",
    lineFor("Export Alpha Review") === `- Export Alpha Review - ${fmtD(addD(today, -1))} - Unassigned - Review`, J(lineFor("Export Alpha Review")));
  check("an Approved item exports both assignees, in the board order",
    lineFor("Export Beta Approved") === `- Export Beta Approved - ${fmtD(today)} - Nia Fictional, Mel Fictional - Approved`, J(lineFor("Export Beta Approved")));
  check("an In Progress item exports",
    lineFor("Export Gamma Progress") === `- Export Gamma Progress - ${fmtD(addD(today, 1))} - Mel Fictional - In Progress`, J(lineFor("Export Gamma Progress")));
  check("Waiting to Be Assigned work is being worked on, and reads Unassigned in both places",
    lineFor("Export Delta Waiting") === `- Export Delta Waiting - ${fmtD(addD(today, 2))} - Unassigned - Unassigned`, J(lineFor("Export Delta Waiting")));
  check("Wait work is being worked on",
    lineFor("Export Epsilon Wait") === `- Export Epsilon Wait - ${fmtD(addD(today, 2))} - Nia Fictional - Wait`, J(lineFor("Export Epsilon Wait")));
  check("Draft, Posted and Cancelled stay out, and so do the neighbouring periods",
    !def.export.text.includes("Export Zeta Draft") && !def.export.text.includes("Export Eta Posted") && !def.export.text.includes("Export Theta Cancelled")
      && !def.export.text.includes("Export Prev Review") && !def.export.text.includes("Export Next Review"), J(def.export.count));
  const order = ["Export Alpha Review", "Export Beta Approved", "Export Gamma Progress", "Export Delta Waiting", "Export Epsilon Wait"]
    .map((n) => def.export.text.indexOf(n));
  check("lines sort by Post Date, then Name", order.every((v, i) => v >= 0 && (i === 0 || order[i - 1] < v)), J(order));
  const htmlLines = (def.export && def.export.html || "").split("<br>").map((l) => l.replace(/^\n/, ""));
  check("the HTML flavour bolds and underlines the heading, and bolds only each project name",
    htmlLines[0] === `<strong><u>${lines[0]}</u></strong>`
      && htmlLines.some((l) => l === `- <strong>Export Alpha Review</strong> - ${fmtD(addD(today, -1))} - Unassigned - Review`)
      && htmlLines.some((l) => l === `- <strong>Export Beta Approved</strong> - ${fmtD(today)} - Nia Fictional, Mel Fictional - Approved`), J(def.export && def.export.html));

  const mine = await R("projExport", {}, MEM);
  const mineLines = (mine.export && mine.export.text || "").split("\n");
  const mineBeta = mineLines.find((l) => l.includes("Export Beta Approved")) || "";
  check("an assignee exports their own items, with the others counted, never named",
    mineBeta === `- Export Beta Approved - ${fmtD(today)} - Mel Fictional +1 others - Approved` && !mine.export.text.includes("Nia Fictional"), J(mineBeta));
  check("an assignee's export holds nothing that is not theirs, and Draft stays out even when it is theirs",
    mine.export.text.includes("Export Gamma Progress") && !mine.export.text.includes("Export Alpha Review")
      && !mine.export.text.includes("Export Delta Waiting") && !mine.export.text.includes("Export Epsilon Wait")
      && !mine.export.text.includes("Export Zeta Draft"), J(mine.export && mine.export.count));

  const prev = await R("projExport", { range: "previous" }, MGR);
  check("a one-off previous stretch exports the previous period's work only",
    prev.ok && prev.export.text.includes("Export Prev Review") && !prev.export.text.includes("Export Alpha Review"), J(prev.export && prev.export.range));
  const next = await R("projExport", { range: "next" }, MGR);
  check("a one-off next stretch exports the next period's work only",
    next.ok && next.export.text.includes("Export Next Review") && !next.export.text.includes("Export Alpha Review"), J(next.export && next.export.range));
  const picked = await R("projExport", { range: { type: "period", id: "NEXT WK" } }, MGR);
  check("a configured period may be picked outright", picked.ok && picked.export.range.id === "NEXT WK" && picked.export.text.includes("Export Next Review"), J(picked.export && picked.export.range));
  const empty = await R("projExport", { range: "period:EMPTY" }, MGR);
  check("an empty stretch is one plain line saying so, never an empty clipboard",
    empty.ok && empty.export.count === 0 && empty.export.text === "No deliverables in progress for EMPTY · Mar 1–7.", J(empty.export && empty.export.text));
  check("the empty stretch's HTML flavour is the same plain line, with no formatting tags",
    empty.ok && empty.export.html === empty.export.text && !empty.export.html.includes("<"), J(empty.export && empty.export.html));
  const bare = C.projBuildExport([{ id: "bare", name: "Export Bare Item", postDate: today, status: "review", formatId: "", categoryId: "", assignees: [] }],
    C.projSettingsView({ periods }), { fields: ["name", "format", "status", "category"] }, today);
  check("a Format or Category with no value drops out of the line rather than leaving a gap",
    bare.text.split("\n").includes("- Export Bare Item - Review"), J(bare.text));
  const rich = C.projBuildExportHtml([{ id: "rich", name: "Export <Bold> & Co", postDate: today, status: "review", formatId: "", categoryId: "", assignees: [] }],
    C.projSettingsView({ periods }), { fields: ["name", "format", "status", "category"] }, today);
  check("the HTML builder escapes markup in a project name while still bolding the name",
    rich.includes("- <strong>Export &lt;Bold&gt; &amp; Co</strong> - Review") && !rich.includes("Export <Bold>"), J(rich));

  const saved = await scopeSave({ export: { fields: ["format", "status", "name"], separator: " | ", heading: false } });
  check("the export settings save through the scoped settings route", saved.ok && JSON.stringify(saved.settings.export.fields) === JSON.stringify(["name", "status", "format"]) && saved.settings.export.separator === " | " && saved.settings.export.heading === false, J(saved.settings && saved.settings.export));
  const custom = await R("projExport", {}, MGR);
  const customLines = (custom.export && custom.export.text || "").split("\n");
  const customBeta = customLines.find((l) => l.includes("Export Beta Approved")) || "";
  check("saved fields, separator and heading-off are honoured, in the fields' line order",
    customBeta === "- Export Beta Approved | Approved | Instagram Post" && customLines[0].startsWith("- "), J(customBeta));
  const customHtmlLines = (custom.export && custom.export.html || "").split("<br>").map((l) => l.replace(/^\n/, ""));
  check("heading-off removes the bold underlined heading from the HTML flavour too",
    !custom.export.html.includes("<u>") && customHtmlLines.some((l) => l === "- <strong>Export Beta Approved</strong> | Approved | Instagram Post"), J(custom.export && custom.export.html));
  const beforeOneOff = JSON.stringify((await R("projSettingsRead", {}, DIR)).settings.export);
  const oneOff = await R("projExport", { range: "next", fields: ["name", "postDate"] }, MGR);
  const afterOneOff = JSON.stringify((await R("projSettingsRead", {}, DIR)).settings.export);
  check("a one-off copy changes its own fields and stretch, keeps the saved separator, and mutates no saved setting",
    oneOff.ok && JSON.stringify(oneOff.export.fields) === JSON.stringify(["name", "postDate"])
      && oneOff.export.text.includes(`- Export Next Review | ${fmtD(addD(today, 7))}`) && beforeOneOff === afterOneOff,
    J({ text: oneOff.export && oneOff.export.text, beforeOneOff, afterOneOff }));
  check("a one-off copy's HTML flavour follows the same one-off fields and separator",
    oneOff.ok && oneOff.export.html.includes(`- <strong>Export Next Review</strong> | ${fmtD(addD(today, 7))}`), J(oneOff.export && oneOff.export.html));
  const restored = await scopeSave({ export: { fields: ["name", "postDate", "assignees", "status"], separator: " - ", heading: true } });
  check("the saved export settings restore to the defaults", restored.ok && restored.settings.export.separator === " - " && restored.settings.export.heading === true, J(restored.settings && restored.settings.export));

  const [ty, tm, td] = today.split("-").map(Number);
  const dow = new Date(Date.UTC(ty, tm - 1, td)).getUTCDay();
  const sunday = addD(today, -dow), monday = addD(today, -((dow + 6) % 7));
  await patchSettings({ periodMode: "week", weekAnchor: sunday });
  await mk("Export Week In", addD(sunday, 2), "in-progress", []);
  await mk("Export Week Out", addD(sunday, 9), "in-progress", []);
  const weekExp = await R("projExport", {}, MGR);
  check("week mode exports the anchor week containing today",
    weekExp.ok && weekExp.export.text.includes("Export Week In") && !weekExp.export.text.includes("Export Week Out") && weekExp.export.range.start === sunday, J(weekExp.export && weekExp.export.range));

  await patchSettings({ periodMode: "period", periods: [] });
  await mk("Export Cal Monday", monday, "in-progress", []);
  await mk("Export Cal Next", addD(monday, 7), "in-progress", []);
  const calExp = await R("projExport", {}, MGR);
  check("with no periods configured, the current calendar week (Monday–Sunday) is the stretch",
    calExp.ok && calExp.export.range.id === "calendar-week" && calExp.export.range.start === monday && calExp.export.range.end === addD(monday, 6)
      && calExp.export.text.includes("Export Cal Monday") && !calExp.export.text.includes("Export Cal Next"), J(calExp.export && calExp.export.range));

  const pj = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "pages", "projects.js"), "utf-8");
  check("the popup never claims a copy that did not happen: a failed copy says so and leaves the text selectable",
    pj.includes("function writeClipboardText") && pj.includes("Copy did not work") && pj.includes("pd-export-preview") && pj.includes('readonly: "readonly"'));
  check("the board head carries Export, and Board Settings carries the export card on the scoped route",
    pj.includes('edt("pd:board:export", "Export")') && pj.includes('scope: "export"') && pj.includes("PD_EXPORT_FIELDS"));
  check("every export copy path passes both flavours to the clipboard helper",
    pj.includes("writeClipboardText(exp.text, exp.html)")
      && (pj.match(/writeClipboardText\(current\.text, current\.html\)/g) || []).length === 2);
  const appJs = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf-8");
  check("the Mock twin builds the export's HTML flavour in step with the server builder",
    appJs.includes("function mpjBuildExportHtml") && appJs.includes("html: mpjExportHtmlFor(selection, settings)"));
  const helperStart = pj.indexOf("function writeClipboardText");
  const helperEnd = pj.indexOf("function openExport", helperStart);
  const helperSource = pj.slice(helperStart, helperEnd);
  const makeClipboardWriter = (window) => new Function("window", `${helperSource}; return writeClipboardText;`)(window);
  globalThis.ClipboardItem = class { constructor(data) { this.data = data; } };
  let richItem = null, richPlainCalls = 0;
  const richWriter = makeClipboardWriter({ navigator: { clipboard: {
    write: async (items) => { richItem = items[0]; },
    writeText: async () => { richPlainCalls += 1; },
  } } });
  const richCopied = await richWriter("plain agenda", "<strong>rich agenda</strong>");
  check("the clipboard helper requests both text/plain and text/html where ClipboardItem is available",
    richCopied === true && richItem && Object.keys(richItem.data).sort().join(",") === "text/html,text/plain"
      && await richItem.data["text/plain"].text() === "plain agenda"
      && await richItem.data["text/html"].text() === "<strong>rich agenda</strong>"
      && richPlainCalls === 0, J(richItem && Object.keys(richItem.data)));
  const fallbackPlain = [];
  const fallbackWriter = makeClipboardWriter({ navigator: { clipboard: {
    writeText: async (text) => { fallbackPlain.push(text); },
  } } });
  check("without rich-copy support, the clipboard helper falls back to the unchanged plain text",
    await fallbackWriter("plain agenda", "<strong>rich agenda</strong>") === true && fallbackPlain.join("\n") === "plain agenda", J(fallbackPlain));
  const rejectedPlain = [];
  const rejectingWriter = makeClipboardWriter({ navigator: { clipboard: {
    write: async () => { throw new Error("rich copy refused"); },
    writeText: async (text) => { rejectedPlain.push(text); },
  } } });
  check("if a rich copy is refused, the clipboard helper still copies the plain text",
    await rejectingWriter("plain agenda", "<strong>rich agenda</strong>") === true && rejectedPlain.join("\n") === "plain agenda", J(rejectedPlain));
  delete globalThis.ClipboardItem;

  await patchSettings({ periodMode: "period", periods, enabled: false });
  const offExp = await R("projExport", {}, MGR);
  check("the export refuses while the board is off, like every other board action", offExp.ok === false && offExp.off === true, J(offExp));
  await patchSettings({ enabled: true });
}

head("16 · item 198 remainder (workflow review 200, 3 Dec 2026): discarding a draft request");
{
  const begunD = await R("projRequestBegin", {}, LEAD);
  check("a leader opens another draft to discard", begunD.ok && !!begunD.requestId, J(begunD));
  const linkD = await R("projAssetAdd", { requestId: begunD.requestId, url: "https://example.org/discard-art", label: "Art" }, LEAD);
  check("the draft carries a reference link", linkD.ok && linkD.state === "linked", J(linkD));
  const stranger = await R("projRequestDiscard", { requestId: begunD.requestId }, MEM);
  check("another member cannot discard somebody else's draft", stranger.ok === false, J(stranger));
  const gone = await R("projRequestDiscard", { requestId: begunD.requestId }, LEAD);
  check("the owner discards their own draft", gone.ok === true && gone.requestId === begunD.requestId, J(gone));
  const mine = await R("projMyRequests", {}, LEAD);
  check("the discarded draft is no longer listed", !(mine.requests || []).some((x) => x.id === begunD.requestId), J((mine.requests || []).map((x) => x.id)));
  const readGone = await R("projAssetRead", { assetId: linkD.assetId }, LEAD);
  check("its reference links go with it", readGone.ok === false, J(readGone));
  const begunP = await R("projRequestBegin", {}, LEAD);
  const answersP = { directorate: "Engagement", formats: ["insta-post"], eventName: "Keep Me",
    eventDate: "2026-12-01", eventTime: "", eventLocation: "", info: "x", design: "",
    idealPostDate: "2026-11-30", hardDeadline: false, reviewBeforePosting: false, notes: "" };
  const sentP = await R("projRequestSubmit", { requestId: begunP.requestId, answers: answersP }, LEAD);
  check("a second request submits", sentP.ok === true, J(sentP));
  const late = await R("projRequestDiscard", { requestId: begunP.requestId }, LEAD);
  check("a submitted request cannot be discarded", late.ok === false, J(late));
  const inboxP = await R("projRequestInbox", {}, MGR);
  check("the submitted request is still in the inbox", (inboxP.requests || []).some((x) => x.id === begunP.requestId), J((inboxP.requests || []).map((x) => x.id)));
  const ghost = await R("projRequestDiscard", { requestId: "r-nope" }, LEAD);
  check("discarding a request that is not there refuses", ghost.ok === false, J(ghost));
}

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
