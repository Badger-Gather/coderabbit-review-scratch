/* projects.mjs — PROJECT DASHBOARD: the Engagement board's server half (PROJECT-DASHBOARD).
 *
 * OFF, TWICE OVER, AND THE SERVER SAYS SO. A master feature switch (kv `proj_feature`, super admin
 * only) and the board's own switch (board settings, admin tier) both start off. While either is off,
 * ordinary reads answer the off state and every mutation refuses; notification generation stops and
 * queued project mail fails its claim-time recheck, so nothing sends. Records, history, preferences
 * and attachments are preserved, and switching back on never replays an old assignment email:
 * assignment mail is queued only by the assignment itself, while it is on. An admin may explicitly
 * inspect the retained records while off (projBoard with inspect) — read-only, and named as such.
 * A project manager grant never confers activation authority: the feature switch is `super`, the
 * board switch rides the admin-tier settings action, and neither is reachable from a manager cap.
 *
 * WHO MAY DO WHAT is rechecked here on every call from current records: resolved board managers
 * (the Engagement directors group by default, or the board's explicit list), the two distinct scoped
 * capabilities (assignee default columns; shared board style), assignees on their own items, and
 * requesting leaders on their own requests. The router's tiers are the floor, never the argument.
 *
 * Twin: the Mock's proj* actions in repo/assets/js/app.js. ops/suite_projects.mjs compares the two.
 * Domain rules live in netlify/lib/projcore.mjs; import staging in netlify/lib/projcsv.mjs;
 * request references are links only (owner's decision, 12 November 2026) — there is no file storage.
 */

import { sql } from "../lib/db.mjs";
import { wakeMailSender } from "../lib/mailwake.mjs";

import { kvGet, kvSet, shortId, shownName, nameMatchKeys, isSuperTier } from "../lib/store.mjs";
import { orgKindsOf } from "../lib/org.mjs"; /* also gives each assignee their role kinds, for the board's role highlights (fixes2) */
import { fmtSrv } from "../lib/srvtext.mjs";
import { MAIL_SITE, MAIL_COLOR, MAIL_FONT, mailEsc, mailOneLine, mailShell } from "../lib/mailtpl.mjs";
import { VOL_SENDER, VOL_FROM_NAME, volLocal } from "../lib/volcore.mjs";
import * as C from "../lib/projcore.mjs";
import { projParseCsv, projStageImport } from "../lib/projcsv.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });
const fmt = fmtSrv;
const BOARD_ID = "engagement";
/* A DATE column arrives as a "YYYY-MM-DD" string from the production driver and as a Date from
   the in-process database the suites run on; both must read as the same civil day. */
const civilOf = (v) => { if (!v) return null; if (v instanceof Date) return v.toISOString().slice(0, 10); const s = String(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; };
/* A range bound the caller typed: a real civil day or nothing. Anything else is ignored,
   as if unset — a filter must never become a way to make the metrics unreadable. */
const civilParam = (v) => { const s = String(v == null ? "" : v); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return null; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? s : null; };

const MSG = {
  off: () => fmt("srv:proj:off", "The Project Dashboard is switched off."),
  notManager: () => fmt("srv:proj:not-manager", "Unable to do that. You do not manage this board."),
  notYours: () => fmt("srv:proj:not-yours", "Unable to do that. This is not your assignment."),
  name: () => fmt("srv:proj:name", "Unable to Save. Give the item a name."),
  url: () => fmt("srv:proj:url", "Unable to Save. That link is not a usable web address."),
  conflict: () => fmt("srv:proj:conflict", "Unable to Save. Somebody changed this since you opened it. Your work is still here; review the current version and save again."),
  stale: () => fmt("srv:proj:stale", "Unable to Save. The board settings changed since you opened them. Reload and make your change again."),
  missing: (list) => fmt("srv:proj:missing", "Unable to do that yet. Missing: {list}.", { list }),
  postedGuard: () => fmt("srv:proj:posted-guard", "Unable to do that. A Posted item's people and link stay as they were until a manager reopens it."),
  requesterGate: () => fmt("srv:proj:requester-gate", "Unable to Post yet. The requester has not approved this version."),
  notEligible: () => fmt("srv:proj:not-eligible", "Unable to submit. Content requests are open to team leaders."),
  notAssignable: (names) => fmt("srv:proj:not-assignable", "Unable to Assign. {names} cannot be assigned to this board.", { names }),
};

/* ---------- people and authority ---------- */
async function personOf(username) {
  const rows = await sql`SELECT username, name, tier, active, profile FROM people WHERE username = ${username}`;
  if (!rows.length) return null;
  const r = rows[0];
  return { username: r.username, name: r.name || r.username, tier: r.tier || "member", active: r.active !== false, profile: r.profile || {} };
}
async function activePeople() {
  const rows = await sql`SELECT username, name, tier, profile FROM people WHERE active = TRUE ORDER BY username`;
  return rows.map((r) => ({ username: r.username, name: r.name || r.username, tier: r.tier || "member", profile: r.profile || {} }));
}
const isAdminTier = (p) => !!p && (p.tier === "director" || isSuperTier(p.tier)); /* the site's admin class: every non-member tier, the same line auth.mjs draws for session.a */
/* The default manager group resolves from verified roster records — the person's assigned area and
   the site's own role kinds (netlify/lib/org.mjs) — never from a printed title alone. */
function defaultManagers(people) {
  return people.filter((p) => String(p.profile.area || "") === BOARD_ID &&
    orgKindsOf(p.profile).some((k) => k === "director" || k === "exec")).map((p) => p.username);
}
export function projResolveManagers(settings, people) {
  if (settings.managersMode === "explicit") return [...new Set(settings.managerIds)];
  return [...new Set([...defaultManagers(people), ...settings.managerExtras])];
}
function canRequest(p) {
  if (!p || !p.active) return false;
  if (isAdminTier(p) || p.tier === "director") return true;
  return orgKindsOf(p.profile).some((k) => ["exec", "director", "ad", "coordinator", "lpf"].includes(k));
}

/* ---------- the switches and the board ---------- */
export async function projFeatureOn() {
  const v = await kvGet(C.PROJ_FEATURE_KEY, null);
  return !!v && v.on === true;
}
async function ensureBoard() {
  await sql`INSERT INTO proj_boards (id, key, settings) VALUES (${BOARD_ID}, ${C.PROJ_BOARD_KEY}, ${JSON.stringify(C.projDefaultSettings())}::jsonb)
            ON CONFLICT (id) DO NOTHING`;
}
async function boardState() {
  const rows = await sql`SELECT settings, version FROM proj_boards WHERE id = ${BOARD_ID}`;
  if (!rows.length) return { settings: C.projSettingsView(null), exists: false };
  return { settings: C.projSettingsView(rows[0].settings), exists: true };
}
async function saveSettings(next, actor) {
  await ensureBoard();
  const cur = await boardState();
  const saved = { ...next, version: cur.settings.version + 1, updatedAt: new Date().toISOString(), updatedBy: actor };
  await sql`UPDATE proj_boards SET settings = ${JSON.stringify(saved)}::jsonb, version = version + 1, updated_at = NOW(), updated_by = ${actor} WHERE id = ${BOARD_ID}`;
  return C.projSettingsView(saved);
}
/* The whole authority picture for one caller, computed fresh from current records. */
async function caps(session) {
  const person = await personOf(session.u);
  const people = await activePeople();
  const { settings } = await boardState();
  const managers = projResolveManagers(settings, people);
  const manager = !!person && managers.includes(person.username);
  const admin = isAdminTier(person);
  return { person, people, settings, managers, manager, admin,
           superAdmin: !!person && isSuperTier(person.tier),
           canDefaults: admin || manager, canStyle: admin || manager,
           canRequest: canRequest(person) };
}
const onNow = async (c) => (await projFeatureOn()) && c.settings.enabled;

/* ---------- items ---------- */
/* THE BOARD READ'S CEILING (Q-1336, deep credit audit C-F6): the board is one board and its
   screen shows every item on it, so the ceiling sits far above any count the board reaches;
   it exists so the main read stops growing without bound, not to trim what the board shows. */
const ITEM_ROW_LIMIT = 5000;
async function itemRows(boardOnly = true) {
  return await sql`SELECT * FROM proj_items WHERE board_id = ${BOARD_ID} ORDER BY (post_date IS NULL), post_date, created_at, id LIMIT ${ITEM_ROW_LIMIT}`;
}
async function itemRow(id) {
  const rows = await sql`SELECT * FROM proj_items WHERE id = ${id} AND board_id = ${BOARD_ID}`;
  return rows[0] || null;
}
async function assigneesOf(itemIds) {
  if (!itemIds.length) return new Map();
  const rows = await sql`SELECT item_id, username, is_lead FROM proj_item_assignees WHERE item_id = ANY(${itemIds}) ORDER BY username`;
  const out = new Map();
  for (const r of rows) { if (!out.has(r.item_id)) out.set(r.item_id, []); out.get(r.item_id).push({ username: r.username, lead: r.is_lead === true }); }
  return out;
}
async function eventsOf(itemId) {
  return await sql`SELECT kind, actor, at, meta FROM proj_events WHERE item_id = ${itemId} ORDER BY at, id`;
}
async function addEvent(itemId, kind, actor, meta = {}) {
  await sql`INSERT INTO proj_events (id, item_id, kind, actor, meta) VALUES (${"e-" + shortId(12)}, ${itemId}, ${kind}, ${actor}, ${JSON.stringify(meta)}::jsonb)`;
}
/* Requester-review position for one item: the current output revision, whether the manager has
   approved it, and whether the requester has decided it or an override covers it. */
export function projReviewState(item, events, request) {
  const wantsReview = !!(request && request.answers && request.answers.reviewBeforePosting === true);
  if (!item.request_id || !wantsReview) return { wantsReview: false, pending: false, rev: item.output_rev };
  let approvedRev = -1, decidedRev = -1, overrideRev = -1;
  for (const e of events) {
    const rev = e.meta && Number.isInteger(e.meta.rev) ? e.meta.rev : -1;
    if (e.kind === "approve") approvedRev = Math.max(approvedRev, rev);
    if (e.kind === "requester-approve") decidedRev = Math.max(decidedRev, rev);
    if (e.kind === "requester-changes") decidedRev = Math.max(decidedRev, rev);
    if (e.kind === "override") overrideRev = Math.max(overrideRev, rev);
  }
  const pending = item.status === "approved" && approvedRev >= item.output_rev && decidedRev < item.output_rev && overrideRev < item.output_rev;
  return { wantsReview: true, pending, rev: item.output_rev };
}
async function requestRow(id) {
  if (!id) return null;
  const rows = await sql`SELECT * FROM proj_requests WHERE id = ${id}`;
  return rows[0] || null;
}
function serializeItem(row, assignees, peopleByName, settings, review) {
  const item = {
    id: row.id, name: row.name, formatId: row.format_id || "", categoryId: row.category_id || "",
    legacyType: row.legacy_type || "", legacyContentType: row.legacy_content_type || "",
    postDate: civilOf(row.post_date),
    status: row.status, description: row.description || "", comments: row.comments || "",
    exampleUrl: row.example_url || "", exampleLabel: row.example_label || "",
    outputUrl: row.output_url || "", outputLabel: row.output_label || "", outputRev: row.output_rev,
    source: row.source, muted: row.muted === true, requestId: row.request_id || null,
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
    assignedAt: row.assigned_at, postedAt: row.posted_at,
    completedAssignees: Array.isArray(row.completed_assignees) ? row.completed_assignees : [],
    sourceMeta: row.source_meta || {},
    assignees: (assignees || []).map((a) => {
      const p = peopleByName.get(a.username);
      return { username: a.username, name: p ? shownName(p.name) : a.username, photo: p && p.profile ? (p.profile.photo || "") : "", lead: a.lead,
               kinds: p && p.profile ? orgKindsOf(p.profile) : [] };
    }),
  };
  item.period = C.projPeriodFor(item.postDate, settings);
  if (review) item.requesterReview = review;
  if (item.requestId) item.requester = undefined; /* filled by callers that may show it */
  return item;
}
const peopleMap = (people) => new Map(people.map((p) => [p.username, p]));
async function fullItem(row, c) {
  const assign = await assigneesOf([row.id]);
  const events = await eventsOf(row.id);
  const req = row.request_id ? await requestRow(row.request_id) : null;
  const item = serializeItem(row, assign.get(row.id) || [], peopleMap(c.people), c.settings, projReviewState(row, events, req));
  if (req) item.requester = { username: req.requester, directorate: req.directorate || "" };
  return item;
}

/* ---------- mail: queueing intent, rendering, the sweep and the claim-time recheck ----------
   Project mail rides mail_outbox like every other family. Assignment mail is queued by the
   assignment itself (below), never by the sweep, so re-enabling cannot replay it. The sweep queues
   only reminders whose day has arrived, inside that day, so a window missed while off stays missed. */
export const PROJ_KINDS = { assign: "proj_assign", due: "proj_due", overdue: "proj_overdue",
                            review: "proj_review", request: "proj_request", decision: "proj_decision" };
function projFrame(heading, rows, text, foot) {
  const Cc = MAIL_COLOR, F = MAIL_FONT;
  const p = (s, extra) => '<p style="margin:0 0 12px 0;font-family:' + F + ';font-size:15px;line-height:22px;color:' + Cc.ink + ";" + (extra || "") + '">' + s + "</p>";
  const body = rows.map((r) => r.link
    ? p('<a href="' + mailEsc(r.link) + '" style="color:' + Cc.link + ';font-weight:700;text-decoration:underline;">' + mailEsc(r.words) + "</a>")
    : p(mailEsc(r.words))).join("");
  /* THE FRAME (EMAIL-STYLE, 15 November 2026): the standard Connect mail frame (mailShell in
     netlify/lib/mailtpl.mjs), in place of the bare private frame drawn here before — the same
     rows, the same foot line, the same plain text; the banner, the Baloo 2 heading and the
     footer band are the frame's. */
  const html = mailShell(heading, body, foot, false);
  return { html, text: [heading, ""].concat(text, ["", foot]).join("\n") };
}
const itemLink = (item) => MAIL_SITE + "/#/projects/engagement/" + item.id;
function projFacts(item, settings) {
  const rows = [], text = [];
  const add = (words) => { rows.push({ words }); text.push(words); };
  const format = settings.formats.find((f) => f.id === item.formatId);
  const category = settings.categories.find((x) => x.id === item.categoryId);
  add(fmt("srv:proj:mail-item", "Item: {name}", { name: mailOneLine(item.name).slice(0, 160) }));
  if (format) add(fmt("srv:proj:mail-format", "Format: {format}", { format: format.label }));
  if (category) add(fmt("srv:proj:mail-category", "Category: {category}", { category: category.label }));
  if (item.postDate) add(fmt("srv:proj:mail-date", "Post Date: {date}", { date: item.postDate }));
  if (item.description) add(fmt("srv:proj:mail-description", "Description: {description}", { description: mailOneLine(item.description).slice(0, 500) }));
  if (item.exampleUrl) { rows.push({ words: fmt("srv:proj:mail-example", "See an example"), link: item.exampleUrl }); text.push(fmt("srv:proj:mail-example", "See an example") + ": " + item.exampleUrl); }
  rows.push({ words: fmt("srv:proj:mail-open", "Open in the Project Dashboard"), link: itemLink(item) });
  text.push(fmt("srv:proj:mail-open", "Open in the Project Dashboard") + ": " + itemLink(item));
  return { rows, text };
}
function renderProjMail(kind, item, settings, extra = {}) {
  const facts = projFacts(item, settings);
  const foot = fmt("srv:proj:mail-foot", "Sent from the Badger Supports Project Dashboard on Connect.");
  if (kind === PROJ_KINDS.assign) {
    const subject = fmt("srv:proj:subject-assign", "New assignment: {name}", { name: mailOneLine(item.name).slice(0, 120) });
    return { subject, ...projFrame(subject, facts.rows, facts.text, foot) };
  }
  if (kind === PROJ_KINDS.due) {
    /* The two subjects are Nicholas's supplied texts of 13 November 2026 (EMAIL-TEMPLATES items 22–23), and
       the missing-link instruction goes into BOTH drawings: it was spliced into the HTML rows only, so the
       plain-text email never carried it — his instruction names both. */
    const subject = extra.when === "today"
      ? fmt("srv:proj:subject-due-today", "Scheduled to post today — {name}", { name: mailOneLine(item.name).slice(0, 120) })
      : fmt("srv:proj:subject-due-soon", "Upcoming post date for {name}", { name: mailOneLine(item.name).slice(0, 120) });
    const rows = facts.rows.slice();
    const text = facts.text.slice();
    if (!C.projValidUrl(item.outputUrl)) {
      const need = fmt("srv:proj:mail-need-link", "Add your link in the Project Dashboard so it can be reviewed.");
      rows.splice(1, 0, { words: need });
      text.splice(1, 0, need);
    }
    return { subject, ...projFrame(subject, rows, text, foot) };
  }
  if (kind === PROJ_KINDS.overdue) {
    const subject = fmt("srv:proj:subject-overdue", "Project Dashboard items past their post date ({count})", { count: extra.count || 1 });
    const rows = (extra.lines || []).map((words, i) => (extra.lineLinks && extra.lineLinks[i] ? { words, link: extra.lineLinks[i] } : { words }));
    rows.push({ words: fmt("srv:proj:mail-open", "Open in the Project Dashboard"), link: MAIL_SITE + "/#/projects/engagement" });
    const lines = (extra.lines || []).map((words, i) => (extra.lineLinks && extra.lineLinks[i] ? words + ": " + extra.lineLinks[i] : words));
    return { subject, ...projFrame(subject, rows, lines, foot) };
  }
  if (kind === PROJ_KINDS.review) {
    const subject = fmt("srv:proj:subject-review", "Ready for review: {name}", { name: mailOneLine(item.name).slice(0, 120) });
    return { subject, ...projFrame(subject, facts.rows, facts.text, foot) };
  }
  if (kind === PROJ_KINDS.decision) {
    const subject = extra.subject || fmt("srv:proj:subject-decision", "Review decision: {name}", { name: mailOneLine(item.name).slice(0, 120) });
    /* WF265-52: a decision recorded with no words sends no words row — the email used to
       open with an empty paragraph before the item facts. */
    const words = String(extra.words || "").trim();
    const rows = words ? [{ words }, ...facts.rows] : facts.rows.slice();
    return { subject, ...projFrame(subject, rows, words ? [words, ...facts.text] : facts.text.slice(), foot) };
  }
  const subject = fmt("srv:proj:subject-request", "New content request for the Project Dashboard");
  return { subject, ...projFrame(subject, facts.rows, facts.text, foot) };
}
/* One project email as the Mail Center's Templates screen previews it: the real renderer above,
   a fictional item and the default board settings — kbAlertSample's arrangement (content.mjs).
   Draws only; queues nothing, reads no board. */
export function projMailSample(kind) {
  const item = { id: "fictional", name: "Fictional Project", formatId: "", categoryId: "", postDate: "2026-12-05",
                 description: "A fictional project, named so the email can be seen.", exampleUrl: "",
                 outputUrl: "https://example.org/fictional-project" };
  const settings = C.projSettingsView(null);
  if (kind === PROJ_KINDS.due) return renderProjMail(kind, item, settings, { when: "today" });
  if (kind === PROJ_KINDS.overdue) return renderProjMail(kind, item, settings,
    { count: 2, lines: ["Fictional Project — post date 2026-12-05"], lineLinks: [itemLink(item)] });
  if (kind === PROJ_KINDS.decision) return renderProjMail(kind, item, settings,
    { words: "A fictional decision, written so the email can be seen." });
  return renderProjMail(kind, item, settings);
}
async function queueProjMail(kind, item, settings, recipients, dedupeKey, extra = {}, wake = true) {
  let queued = 0;
  for (const to of [...new Set(recipients)]) {
    const mail = renderProjMail(kind, item, settings, extra);
    const rows = await sql`
      INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                               meta, dedupe_key, reply_to, from_name, subject, html, body)
      VALUES (${"m-" + shortId(12)}, ${kind}, ${to}, ${to}, 'approved', ${"projects"}, ${"projects"}, NOW(), NOW(),
              ${JSON.stringify({ itemId: item.id, board: BOARD_ID, ...(extra.meta || {}) })}::jsonb, ${dedupeKey + ":" + to}, ${VOL_SENDER}, ${VOL_FROM_NAME},
              ${mail.subject}, ${mail.html}, ${mail.text})
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`;
    if (rows.length) queued++;
  }
  if (queued && wake) await wakeMailSender(queued);
  return queued;
}
/* Assignment intent, written with the assignment itself. Only while mail is on: with mail off no
   row exists, so a later switch-on has nothing to replay. */
async function queueAssignmentMail(item, settings, assigneeUsernames, actor) {
  if (!settings.mailOn) return 0;
  const ev = await sql`SELECT MAX(at) AS at FROM proj_events WHERE item_id = ${item.id} AND kind IN ('assign','create')`;
  const stamp = ev[0] && ev[0].at ? new Date(ev[0].at).getTime() : Date.now();
  return queueProjMail(PROJ_KINDS.assign, item, settings, assigneeUsernames, `proj:assign:${item.id}:${stamp}`);
}

/* ---------- the reminder sweep and the sender's claim-time recheck ---------- */
const chicagoHour = (ms) => Number(new Intl.DateTimeFormat("en-US", { timeZone: C.PROJ_TZ, hour: "numeric", hour12: false }).format(new Date(ms)));
const weekdayOf = (ymd) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const OPEN_STATES = ["draft", "waiting", "in-progress", "wait"];
export async function projSweep(nowMs = Date.now()) {
  if (!(await projFeatureOn())) return 0;
  const { settings } = await boardState();
  if (!settings.enabled || !settings.mailOn) return 0;
  const { asMaintenance } = await import("../lib/db.mjs");
  return asMaintenance(async () => {
    const today = volLocal(new Date(nowMs).toISOString()).date;
    if (chicagoHour(nowMs) < settings.reminders.sendHour) return 0;
    const rows = (await itemRows()).filter((r) => !r.muted && r.post_date && OPEN_STATES.includes(r.status));
    const assign = await assigneesOf(rows.map((r) => r.id));
    const people = await activePeople();
    const byName = peopleMap(people);
    let queued = 0;
    for (const row of rows) {
      const item = serializeItem(row, assign.get(row.id) || [], byName, settings);
      const who = item.assignees.map((a) => a.username);
      if (!who.length) continue;
      const pd = item.postDate;
      if (settings.reminders.onDay && today === pd) queued += await queueProjMail(PROJ_KINDS.due, item, settings, who, `proj:due0:${item.id}:${pd}`, { when: "today" }, false);
      else if (settings.reminders.beforeDays > 0 && today === C.projAddDays(pd, -settings.reminders.beforeDays))
        queued += await queueProjMail(PROJ_KINDS.due, item, settings, who, `proj:due3:${item.id}:${pd}`, { when: "soon" }, false);
    }
    if (settings.reminders.overdueWeekly && weekdayOf(today) === settings.reminders.summaryWeekday) {
      const overdue = rows.filter((r) => civilOf(r.post_date) < today);
      const byUser = new Map();
      for (const row of overdue) {
        const item = serializeItem(row, assign.get(row.id) || [], byName, settings);
        for (const a of item.assignees) {
          if (!byUser.has(a.username)) byUser.set(a.username, []);
          byUser.get(a.username).push(item);
        }
      }
      for (const [user, items] of byUser) {
        const lines = items.map((i) => `${i.name} — Post Date ${i.postDate}${C.projValidUrl(i.outputUrl) ? "" : " (no link yet)"}`);
        queued += await queueProjMail(PROJ_KINDS.overdue, items[0], settings, [user], `proj:overdue:${user}:${today}`, { count: items.length, lines, lineLinks: items.map((i) => itemLink(i)) }, false);
      }
    }
    return queued;
  });
}
async function removeProjMail(id, why) {
  await sql`UPDATE mail_outbox SET state = 'removed', closed_at = NOW(), error = ${why},
                   meta = meta || '{"removedBy":"system"}'::jsonb
             WHERE id = ${id} AND state = 'approved'`;
}
/* The waiting project mail that may go now, by id. Every row is looked at again as it stands:
   feature, board, mail switch, current assignees/managers, current stage. A row that stopped being
   true is taken out with its reason, so switching the dashboard off stops queued reminders too. */
export async function projClaimable(max) {
  const lim = Math.max(1, Math.trunc(Number(max) || 1));
  const feature = await projFeatureOn();
  const { settings } = await boardState();
  const rows = await sql`
    SELECT o.id, o.kind, o.username, o.meta FROM mail_outbox o
     WHERE left(o.kind, 5) = 'proj_' AND o.state = 'approved' AND o.held_at IS NULL AND o.send_after <= NOW()
       AND NOT EXISTS (SELECT 1 FROM people p WHERE p.username = o.username AND p.active = FALSE)
     ORDER BY o.send_after, o.id LIMIT ${lim * 5}`;
  if (!rows.length) return [];
  if (!feature || !settings.enabled || !settings.mailOn) {
    for (const r of rows) await removeProjMail(r.id, fmt("srv:proj:why-off", "Switched off before it was sent."));
    return [];
  }
  await projSweep();
  const c = await caps({ u: rows[0].username }); /* people/settings only; manager set is caller-independent */
  const managers = c.managers;
  const out = [];
  for (const r of rows) {
    const itemId = r.meta && r.meta.itemId;
    const item = itemId && String(itemId).startsWith("p-") ? await itemRow(itemId) : null;
    let valid = false;
    if (r.kind === PROJ_KINDS.assign || r.kind === PROJ_KINDS.due || r.kind === PROJ_KINDS.overdue) {
      if (item && !C.PROJ_TERMINAL.includes(item.status)) {
        const a = await assigneesOf([item.id]);
        valid = (a.get(item.id) || []).some((x) => x.username === r.username);
        if (r.kind === PROJ_KINDS.due && item.status === "review") valid = false;
      }
    } else if (r.kind === PROJ_KINDS.review) {
      valid = !!item && item.status === "review" && managers.includes(r.username);
    } else if (r.kind === PROJ_KINDS.request) {
      const req = r.meta && r.meta.requestId ? await requestRow(r.meta.requestId) : null;
      valid = !!req && req.status === "pending" && managers.includes(r.username);
    } else if (r.kind === PROJ_KINDS.decision) {
      valid = !!item;
    }
    if (!valid) { await removeProjMail(r.id, fmt("srv:proj:why-done", "No longer needed.")); continue; }
    if (out.length < lim) out.push(r.id);
  }
  return out;
}
/* When the next project reminder falls due by the clock alone, for the quiet layer; null while off. */
export async function projNextDue() {
  if (!(await projFeatureOn())) return null;
  const { settings } = await boardState();
  if (!settings.enabled || !settings.mailOn) return null;
  const today = volLocal(new Date().toISOString()).date;
  const rows = (await itemRows()).filter((r) => !r.muted && r.post_date && OPEN_STATES.includes(r.status));
  let best = null;
  const consider = (ymd) => {
    if (ymd < today) return;
    const [y, m, d] = ymd.split("-").map(Number);
    const at = Date.UTC(y, m - 1, d, settings.reminders.sendHour + 6, 0); /* Chicago is UTC-6/-5; the quiet note is never trusted past the morning, so an hour's slack is safe */
    if (best === null || at < best) best = at;
  };
  for (const r of rows) {
    const pd = civilOf(r.post_date);
    if (settings.reminders.onDay) consider(pd);
    if (settings.reminders.beforeDays > 0) consider(C.projAddDays(pd, -settings.reminders.beforeDays));
  }
  if (settings.reminders.overdueWeekly && rows.some((r) => civilOf(r.post_date) < today)) {
    for (let i = 0; i < 8; i++) { const d = C.projAddDays(today, i); if (weekdayOf(d) === settings.reminders.summaryWeekday) { consider(d); break; } }
  }
  return best;
}

/* ---------- shared guards for the item actions ---------- */
async function guard(session, { needManager = false } = {}) {
  const c = await caps(session);
  if (!c.person || !c.person.active) return { fail: no(MSG.notYours()) };
  if (!(await onNow(c))) return { fail: no(MSG.off(), { off: true }) };
  if (needManager && !c.manager && !c.admin) return { fail: no(MSG.notManager()) };
  return { c };
}
const cleanText = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

/* ---------- the routes ---------- */
/* The pending content requests, counted for the admin tile's red circle (queuecounts.mjs):
 * the number projBoard itself reports, under the same conditions — the board on, and the caller
 * one of the managers or admins the pane shows it to. Null when the pane would not show it. */
export async function projPendingCount(session) {
  const c = await caps(session);
  if (!(c.manager || c.admin)) return null;
  if (!((await projFeatureOn()) && c.settings.enabled)) return null;
  const rows = await sql`SELECT count(*)::int AS n FROM proj_requests WHERE board_id = ${BOARD_ID} AND status = 'pending'`;
  return rows[0] ? Number(rows[0].n) || 0 : 0;
}

export const projectRoutes = {
  /* ---------- projectsBoot · tier `user` — availability and the caller's caps, nothing else ---------- */
  projectsBoot: {
    tier: "user",
    async run({ session }) {
      const c = await caps(session);
      const featureOn = await projFeatureOn();
      return ok({ featureOn, boardOn: c.settings.enabled, on: featureOn && c.settings.enabled,
                  manager: c.manager, admin: c.admin, superAdmin: c.superAdmin,
                  canDefaults: c.canDefaults, canStyle: c.canStyle, canRequest: c.canRequest,
                  leadOn: c.settings.leadOn, mailOn: c.settings.mailOn });
    },
  },

  /* ---------- projBoard · tier `user` — the scoped read ---------- */
  projBoard: {
    tier: "user",
    async run({ body, session }) {
      const c = await caps(session);
      const featureOn = await projFeatureOn();
      const on = featureOn && c.settings.enabled;
      if (!on) {
        if (body && body.inspect === true && c.admin) {
          const rows = await itemRows();
          const assign = await assigneesOf(rows.map((r) => r.id));
          const byName = peopleMap(c.people);
          return ok({ off: true, inspected: true, items: rows.map((r) => serializeItem(r, assign.get(r.id) || [], byName, c.settings)) });
        }
        return ok({ off: true, featureOn, boardOn: c.settings.enabled, canInspect: c.admin });
      }
      const rows = await itemRows();
      const assign = await assigneesOf(rows.map((r) => r.id));
      const byName = peopleMap(c.people);
      const mine = rows.filter((r) => (assign.get(r.id) || []).some((a) => a.username === session.u));
      if (c.manager || c.admin) {
        const items = [];
        for (const r of rows) items.push(await fullItem(r, c));
        const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM proj_requests WHERE board_id = ${BOARD_ID} AND status = 'pending'`;
        const assignable = C.projAssignableUsernames(c.settings, c.people);
        return ok({ off: false, manager: true, settings: c.settings, managers: c.managers, items, pendingRequests: n,
                    directory: c.people.map((p) => ({ username: p.username, name: shownName(p.name), photo: p.profile.photo || "", area: p.profile.area || "", kinds: orgKindsOf(p.profile || {}), assignable: assignable.has(p.username) })) });
      }
      const pub = { formats: c.settings.formats, categories: c.settings.categories, statusTones: c.settings.statusTones,
                    statusLabels: c.settings.statusLabels, periodMode: c.settings.periodMode, periods: c.settings.periods,
                    weekAnchor: c.settings.weekAnchor, hoverDelayMs: c.settings.hoverDelayMs, leadOn: c.settings.leadOn,
                    assigneeDefaultCols: c.settings.assigneeDefaultCols, columnStyles: c.settings.columnStyles, roleStyles: c.settings.roleStyles, timezone: c.settings.timezone };
      const items = mine.map((r) => {
        const item = serializeItem(r, assign.get(r.id) || [], byName, c.settings);
        const others = item.assignees.filter((a) => a.username !== session.u).length;
        item.assignees = item.assignees.filter((a) => a.username === session.u);
        item.othersCount = others;
        return item;
      });
      /* boardTotal is a count only: it lets the member's board say how much of
         the whole board they are seeing. No other member's items travel. */
      return ok({ off: false, manager: false, board: pub, items, boardTotal: rows.length });
    },
  },

  /* ---------- projExport · tier `user` — the agenda export ----------
     Same scoping as projBoard: a manager exports the whole board; anyone
     else exports only the items assigned to them, with the Assigned To line
     shaped exactly as their board shows it (themselves, plus a count of the
     others). One-off options in the body steer this one call only; saved
     settings are read, never written. */
  projExport: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session); if (g.fail) return g.fail;
      const c = g.c, b = (body && typeof body === "object" && !Array.isArray(body)) ? body : {};
      const rows = await itemRows();
      const assign = await assigneesOf(rows.map((r) => r.id));
      const byName = peopleMap(c.people);
      let items;
      if (c.manager || c.admin) {
        items = rows.map((r) => serializeItem(r, assign.get(r.id) || [], byName, c.settings));
      } else {
        items = rows.filter((r) => (assign.get(r.id) || []).some((a) => a.username === session.u))
          .map((r) => {
            const item = serializeItem(r, assign.get(r.id) || [], byName, c.settings);
            const others = item.assignees.filter((a) => a.username !== session.u).length;
            item.assignees = item.assignees.filter((a) => a.username === session.u);
            item.othersCount = others;
            return item;
          });
      }
      const today = volLocal(new Date().toISOString()).date;
      return ok({ export: C.projBuildExport(items, c.settings, b, today) });
    },
  },

  /* ---------- projItem · tier `user` — one record, for deep links after sign-in ---------- */
  projItem: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const row = await itemRow(String(body && body.id || ""));
      if (!row) return no(MSG.notYours());
      const c = g.c;
      if (c.manager || c.admin) return ok({ item: await fullItem(row, c) });
      const assign = await assigneesOf([row.id]);
      if (!(assign.get(row.id) || []).some((a) => a.username === session.u) && row.request_id) {
        const req = await requestRow(row.request_id);
        if (req && req.requester === session.u) return ok({ item: await fullItem(row, c) });
      }
      if (!(assign.get(row.id) || []).some((a) => a.username === session.u)) return no(MSG.notYours());
      return ok({ item: await fullItem(row, c) });
    },
  },

  /* ---------- projItemCreate · tier `user`, managers — retry-safe by its creation key ---------- */
  projItemCreate: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      const name = cleanText(b.name, C.PROJ_LIMITS.name).trim();
      if (!name) return no(MSG.name());
      const key = typeof b.createKey === "string" && b.createKey ? b.createKey.slice(0, 80) : null;
      if (key) {
        const dupe = await sql`SELECT * FROM proj_items WHERE create_key = ${key}`;
        if (dupe.length) {
          /* WF265-13 — A RETRY MEANS "MAKE IT SO". The first attempt may have stranded
             this item when its assignee step failed; a retry carrying assignees applies
             them before answering, instead of reporting success over an item that
             still has nobody on it. */
          if (Array.isArray(b.assignees) && b.assignees.length) {
            const applied = await applyAssignees(dupe[0], b.assignees, c, session.u);
            if (applied.fail) return applied.fail;
            const fresh = await itemRow(dupe[0].id);
            return ok({ item: await fullItem(fresh, c), duplicate: true });
          }
          return ok({ item: await fullItem(dupe[0], c), duplicate: true });
        }
      }
      const candidate = { name, postDate: C.projCivil(b.postDate || "") || null, formatId: cleanText(b.formatId, 40),
        categoryId: cleanText(b.categoryId, 40), description: cleanText(b.description, C.PROJ_LIMITS.description),
        exampleUrl: cleanText(b.exampleUrl, C.PROJ_LIMITS.url),
        assignees: (Array.isArray(b.assignees) ? b.assignees : []).map((a) => (typeof a === "string" ? a : a && a.username)).filter(Boolean) };
      const missing = C.projMissingRequired(candidate, c.settings).filter((f) => f !== "assignees");
      if (missing.length) return no(MSG.missing(missing.join(", ")));
      const id = "p-" + shortId(12);
      const postDate = C.projCivil(b.postDate || "") || null;
      await sql`INSERT INTO proj_items (id, board_id, name, format_id, category_id, post_date, status, description, comments,
                    example_url, example_label, source, create_key, created_by, updated_by)
                VALUES (${id}, ${BOARD_ID}, ${name}, ${cleanText(b.formatId, 40)}, ${cleanText(b.categoryId, 40)}, ${postDate},
                        ${"draft"}, ${cleanText(b.description, C.PROJ_LIMITS.description)}, ${cleanText(b.comments, C.PROJ_LIMITS.comments)},
                        ${cleanText(b.exampleUrl, C.PROJ_LIMITS.url)}, ${cleanText(b.exampleLabel, C.PROJ_LIMITS.label)},
                        ${"manual"}, ${key}, ${session.u}, ${session.u})`;
      await addEvent(id, "create", session.u, {});
      const row = await itemRow(id);
      if (Array.isArray(b.assignees) && b.assignees.length) {
        const applied = await applyAssignees(row, b.assignees, c, session.u);
        if (applied.fail) return applied.fail;
      }
      const fresh = await itemRow(id);
      return ok({ item: await fullItem(fresh, c) });
    },
  },

  /* ---------- projItemUpdate · tier `user` — inline edits, click-away saves, version-checked ---------- */
  projItemUpdate: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      const row = await itemRow(String(b.id || ""));
      if (!row) return no(MSG.notYours());
      const assign = await assigneesOf([row.id]);
      const isAssignee = (assign.get(row.id) || []).some((a) => a.username === session.u);
      if (!c.manager && !c.admin && !isAssignee) return no(MSG.notYours());
      if (Number(b.expectedVersion) !== row.version) {
        return no(MSG.conflict(), { conflict: true, item: await fullItem(row, c) });
      }
      const F = ["name", "postDate", "formatId", "categoryId", "description", "comments", "exampleUrl", "exampleLabel", "outputUrl", "outputLabel", "status"];
      const next = { name: row.name, postDate: civilOf(row.post_date), formatId: row.format_id || "",
        categoryId: row.category_id || "", description: row.description || "", comments: row.comments || "",
        exampleUrl: row.example_url || "", exampleLabel: row.example_label || "", outputUrl: row.output_url || "",
        outputLabel: row.output_label || "", status: row.status };
      for (const f of F) if (typeof b[f] !== "undefined") {
        const mine = c.manager || c.admin || (isAssignee && ["comments", "outputUrl", "outputLabel", "status"].includes(f));
        if (!mine) return no(MSG.notYours());
        next[f] = b[f];
      }
      if (typeof b.name !== "undefined" && !String(next.name || "").trim()) return no(MSG.name());
      if (typeof b.postDate !== "undefined" && next.postDate !== null && !C.projCivil(next.postDate)) return no(fmt("srv:proj:date", "Unable to Save. That date is not a real date."));
      if (typeof b.exampleUrl !== "undefined" && next.exampleUrl && !C.projValidUrl(next.exampleUrl)) return no(MSG.url());
      if (typeof b.outputUrl !== "undefined" && next.outputUrl && !C.projValidUrl(next.outputUrl)) return no(MSG.url());
      /* The output rules: a Posted link changes only through an explicit reopen; a changed link on
         Review/Approved work returns it to Review and retires the old approvals with the old version. */
      const urlChanged = String(next.outputUrl || "").trim() !== String(row.output_url || "").trim();
      if (urlChanged && row.status === "posted") {
        if (!(c.manager || c.admin) || b.confirmReopen !== true) return no(MSG.postedGuard());
      }
      if (typeof b.status !== "undefined" && next.status !== row.status) {
        if (!C.projTransitionOk(row.status, next.status)) return no(fmt("srv:proj:transition", "Unable to Save. That stage change has its own action."));
        if (!c.manager && !c.admin && !["draft", "waiting", "in-progress", "wait"].includes(next.status)) return no(MSG.notYours());
      }
      let status = next.status, rev = row.output_rev;
      if (urlChanged && ["review", "approved", "posted"].includes(row.status)) { status = "review"; rev = row.output_rev + 1; }
      const setRev = urlChanged && !["review", "approved", "posted"].includes(row.status) ? row.output_rev + 1 : rev;
      const saved = await sql`
        UPDATE proj_items SET name = ${cleanText(next.name, C.PROJ_LIMITS.name)}, post_date = ${C.projCivil(next.postDate || "") || null},
          format_id = ${cleanText(next.formatId, 40)}, category_id = ${cleanText(next.categoryId, 40)},
          description = ${cleanText(next.description, C.PROJ_LIMITS.description)}, comments = ${cleanText(next.comments, C.PROJ_LIMITS.comments)},
          example_url = ${cleanText(next.exampleUrl, C.PROJ_LIMITS.url)}, example_label = ${cleanText(next.exampleLabel, C.PROJ_LIMITS.label)},
          output_url = ${cleanText(next.outputUrl, C.PROJ_LIMITS.url)}, output_label = ${cleanText(next.outputLabel, C.PROJ_LIMITS.label)},
          status = ${status}, output_rev = ${setRev}, version = version + 1, updated_at = NOW(), updated_by = ${session.u}
         WHERE id = ${row.id} AND version = ${row.version} RETURNING *`;
      if (!saved.length) return no(MSG.conflict(), { conflict: true, item: await fullItem(row, c) });
      if (status !== row.status) await addEvent(row.id, status === "cancelled" ? "cancel" : "status", session.u, { from: row.status, to: status });
      if (urlChanged) await addEvent(row.id, "output", session.u, { rev: setRev });
      return ok({ item: await fullItem(saved[0], c) });
    },
  },

  /* ---------- projAssign · tier `user`, managers — the focused people action ---------- */
  projAssign: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const row = await itemRow(String((body || {}).id || ""));
      if (!row) return no(MSG.notYours());
      if (Number((body || {}).expectedVersion) !== row.version) return no(MSG.conflict(), { conflict: true, item: await fullItem(row, g.c) });
      const applied = await applyAssignees(row, (body || {}).assignees, g.c, session.u);
      if (applied.fail) return applied.fail;
      return ok({ item: await fullItem(await itemRow(row.id), g.c) });
    },
  },

  /* ---------- projSubmit · tier `user` — assignee or manager; a valid link is required ---------- */
  projSubmit: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      const row = await itemRow(String(b.id || ""));
      if (!row) return no(MSG.notYours());
      const assign = await assigneesOf([row.id]);
      const isAssignee = (assign.get(row.id) || []).some((a) => a.username === session.u);
      if (!c.manager && !c.admin && !isAssignee) return no(MSG.notYours());
      if (C.PROJ_TERMINAL.includes(row.status)) return no(MSG.postedGuard());
      const url = typeof b.outputUrl === "string" ? b.outputUrl : row.output_url;
      if (!C.projValidUrl(url || "")) return no(MSG.url());
      const rev = row.output_rev + 1;
      const saved = await sql`UPDATE proj_items SET output_url = ${cleanText(url, C.PROJ_LIMITS.url)},
          output_label = ${typeof b.outputLabel === "string" ? cleanText(b.outputLabel, C.PROJ_LIMITS.label) : row.output_label},
          status = 'review', output_rev = ${rev}, version = version + 1, updated_at = NOW(), updated_by = ${session.u}
        WHERE id = ${row.id} AND version = ${row.version} RETURNING *`;
      if (!saved.length) return no(MSG.conflict(), { conflict: true, item: await fullItem(row, c) });
      await addEvent(row.id, "submit", session.u, { rev });
      const item = await fullItem(saved[0], c);
      if (c.settings.mailOn) await queueProjMail(PROJ_KINDS.review, item, c.settings, c.managers, `proj:review:${row.id}:${rev}`);
      return ok({ item });
    },
  },

  /* ---------- projApprove · tier `user`, managers ---------- */
  projApprove: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const row = await itemRow(String((body || {}).id || ""));
      if (!row || row.status !== "review") return no(fmt("srv:proj:not-review", "Unable to Approve. This work is not waiting for review."));
      const saved = await sql`UPDATE proj_items SET status = 'approved', version = version + 1, updated_at = NOW(), updated_by = ${session.u}
        WHERE id = ${row.id} AND version = ${row.version} RETURNING *`;
      if (!saved.length) return no(MSG.conflict(), { conflict: true, item: await fullItem(row, g.c) });
      await addEvent(row.id, "approve", session.u, { rev: row.output_rev });
      const item = await fullItem(saved[0], g.c);
      const req = row.request_id ? await requestRow(row.request_id) : null;
      if (req && req.answers && req.answers.reviewBeforePosting === true && g.c.settings.mailOn) {
        await queueProjMail(PROJ_KINDS.decision, item, g.c.settings, [req.requester], `proj:reqreview:${row.id}:${row.output_rev}`,
          { subject: fmt("srv:proj:subject-reqreview", "Your review is needed: {name}", { name: item.name }),
            words: fmt("srv:proj:reqreview-words", "This work is Approved and waiting for your review before it is Posted.") });
      }
      return ok({ item });
    },
  },

  /* ---------- projPost · tier `user`, managers — the requester gate stands here ---------- */
  projPost: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const done = await postItem(String((body || {}).id || ""), g.c, session.u, null);
      return done.fail ? done.fail : ok({ item: done.item });
    },
  },

  /* ---------- projOverridePost · tier `user` — separately authorized, narrow ---------- */
  projOverridePost: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      const who = c.settings.requesterReview.overrideWho;
      if (who === "off") return no(MSG.requesterGate());
      if (who === "admins" && !c.admin) return no(MSG.notManager());
      if (who === "managers" && !c.manager && !c.admin) return no(MSG.notManager());
      const row = await itemRow(String(b.id || ""));
      if (!row || row.status !== "approved") return no(MSG.requesterGate());
      if (!C.projValidUrl(row.output_url || "")) return no(MSG.url());
      await addEvent(row.id, "override", session.u, { rev: row.output_rev });
      const done = await postItem(row.id, c, session.u, true);
      return done.fail ? done.fail : ok({ item: done.item });
    },
  },

  /* ---------- projReopen · tier `user`, managers — Posted returns to Review, snapshot kept in events ---------- */
  projReopen: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const row = await itemRow(String((body || {}).id || ""));
      if (!row || row.status !== "posted") return no(fmt("srv:proj:not-posted", "Unable to Reopen. This item is not Posted."));
      await addEvent(row.id, "reopen", session.u, { postedAt: row.posted_at, completedAssignees: row.completed_assignees });
      const saved = await sql`UPDATE proj_items SET status = 'review', posted_at = NULL, posted_by = '', completed_assignees = '[]'::jsonb,
          version = version + 1, updated_at = NOW(), updated_by = ${session.u} WHERE id = ${row.id} AND version = ${row.version} RETURNING *`;
      if (!saved.length) return no(MSG.conflict(), { conflict: true, item: await fullItem(row, g.c) });
      return ok({ item: await fullItem(saved[0], g.c) });
    },
  },
};

/* Posting, shared by the plain and override paths: Approved work, a usable link, a satisfied or
   overridden requester gate, and the completion snapshot taken from the people assigned right now. */
async function postItem(id, c, actor, overrideReason) {
  const row = await itemRow(id);
  if (!row || row.status !== "approved") return { fail: no(fmt("srv:proj:not-approved", "Unable to Post. This work is not Approved.")) };
  if (!C.projValidUrl(row.output_url || "")) return { fail: no(MSG.url()) };
  const events = await eventsOf(row.id);
  const req = row.request_id ? await requestRow(row.request_id) : null;
  const review = projReviewState(row, events, req);
  if (review.pending && !overrideReason) return { fail: no(MSG.requesterGate()) };
  const assign = await assigneesOf([row.id]);
  const snapshot = (assign.get(row.id) || []).map((a) => a.username);
  const saved = await sql`UPDATE proj_items SET status = 'posted', posted_at = NOW(), posted_by = ${actor},
      completed_assignees = ${JSON.stringify(snapshot)}::jsonb, version = version + 1, updated_at = NOW(), updated_by = ${actor}
    WHERE id = ${row.id} AND version = ${row.version} RETURNING *`;
  if (!saved.length) return { fail: no(MSG.conflict(), { conflict: true, item: await fullItem(row, c) }) };
  await addEvent(row.id, "post", actor, { rev: row.output_rev, override: !!overrideReason });
  return { item: await fullItem(saved[0], c) };
}

/* Assignment, shared by create, the people action, bulk and proposals. Validates the whole candidate
   first: known active people, the Posted guard, and the board's other required fields — a missing
   one blocks the assignment and is named. Lead is written only while lead coordination is on; with
   it off an existing lead survives exactly while that person stays assigned. */
async function applyAssignees(row, list, c, actor) {
  if (row.status === "posted") return { fail: no(MSG.postedGuard()) };
  const wanted = Array.isArray(list) ? list : [];
  const byName = peopleMap(c.people);
  const seen = new Set(), clean = [];
  for (const entry of wanted.slice(0, 30)) {
    const username = typeof entry === "string" ? entry : (entry && entry.username);
    if (!username || seen.has(username) || !byName.has(username)) continue;
    seen.add(username);
    clean.push({ username, lead: !!(entry && entry.lead) });
  }
  const candidate = { name: row.name, postDate: civilOf(row.post_date),
    formatId: row.format_id || "", categoryId: row.category_id || "", description: row.description || "",
    exampleUrl: row.example_url || "", assignees: clean.map((x) => x.username) };
  const missing = C.projMissingRequired(candidate, c.settings).filter((f) => f !== "assignees");
  if (missing.length) return { fail: no(MSG.missing(missing.join(", "))) };
  const before = await assigneesOf([row.id]);
  const beforeList = before.get(row.id) || [];
  const beforeSet = new Set(beforeList.map((a) => a.username));
  /* WHO MAY BE ASSIGNED is the board's rule, checked here, where every assignment
     path passes (create, the people action, bulk, proposals): a person newly put
     on an item must be assignable — the Directorate of Engagement or Executive, or
     added in Board Settings. Somebody already on the item is never refused: the
     rule governs who may be put on, not who must come off, so an older assignment
     never blocks an unrelated save. */
  const assignable = C.projAssignableUsernames(c.settings, c.people);
  const blockedNames = clean.filter((a) => !beforeSet.has(a.username) && !assignable.has(a.username))
    .map((a) => { const p = byName.get(a.username); return p ? shownName(p.name) : a.username; });
  if (blockedNames.length) return { fail: no(MSG.notAssignable(blockedNames.join(", "))) };
  const prevLead = (beforeList.find((a) => a.lead) || {}).username || null;
  await sql`DELETE FROM proj_item_assignees WHERE item_id = ${row.id}`;
  for (const a of clean) {
    const lead = c.settings.leadOn ? a.lead : (prevLead === a.username);
    await sql`INSERT INTO proj_item_assignees (item_id, username, is_lead, assigned_by) VALUES (${row.id}, ${a.username}, ${lead}, ${actor})`;
  }
  const added = clean.filter((a) => !beforeSet.has(a.username)).map((a) => a.username);
  const removed = [...beforeSet].filter((u) => !seen.has(u));
  if (added.length || removed.length) {
    await addEvent(row.id, "assign", actor, { added, removed });
    await sql`UPDATE proj_items SET version = version + 1, updated_at = NOW(), updated_by = ${actor},
        assigned_at = CASE WHEN assigned_at IS NULL AND ${clean.length > 0} THEN NOW() ELSE assigned_at END,
        status = CASE WHEN status = 'waiting' AND ${clean.length > 0} THEN 'draft' ELSE status END
      WHERE id = ${row.id}`;
    if (added.length) {
      const fresh = await itemRow(row.id);
      const assign = await assigneesOf([row.id]);
      const item = serializeItem(fresh, assign.get(row.id) || [], byName, c.settings);
      await queueAssignmentMail(item, c.settings, added, actor);
    }
  }
  return { ok: true };
}

/* ---------- bulk actions: the confirmed set — assign people, move Post Dates, change status.
   A preview names every problem before anything is written; an apply that finds a problem writes
   nothing at all. Each item passes the same field, link and stage checks as its single-item path. */
async function bulkProblems(op, ids, body, c) {
  const out = [];
  const byName = peopleMap(c.people);
  for (const id of ids.slice(0, 200)) {
    const row = await itemRow(String(id));
    if (!row) { out.push({ id, ok: false, problem: "not-found" }); continue; }
    if (op === "assign") {
      if (row.status === "posted") { out.push({ id, ok: false, problem: "posted" }); continue; }
      const candidate = { name: row.name, postDate: civilOf(row.post_date), formatId: row.format_id || "",
        categoryId: row.category_id || "", description: row.description || "", exampleUrl: row.example_url || "",
        assignees: (Array.isArray(body.assignees) ? body.assignees : []).map((a) => (typeof a === "string" ? a : a && a.username)).filter(Boolean) };
      const missing = C.projMissingRequired(candidate, c.settings).filter((f) => f !== "assignees");
      out.push(missing.length ? { id, ok: false, problem: "missing:" + missing.join(",") } : { id, ok: true });
    } else if (op === "move") {
      const cur = civilOf(row.post_date);
      const next = body.postDate ? C.projCivil(body.postDate) : (cur ? C.projAddDays(cur, Number(body.days) || 0) : null);
      out.push(next ? { id, ok: true, from: cur, to: next } : { id, ok: false, problem: "no-date" });
    } else if (op === "status") {
      const to = String(body.status || "");
      out.push(C.projTransitionOk(row.status, to) && !["review", "approved", "posted"].includes(to)
        ? { id, ok: true, from: row.status, to } : { id, ok: false, problem: "transition" });
    } else out.push({ id, ok: false, problem: "unknown-op" });
  }
  return out;
}
Object.assign(projectRoutes, {
  projBulk: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const b = body || {};
      const ids = Array.isArray(b.ids) ? b.ids : [];
      const problems = await bulkProblems(String(b.op || ""), ids, b, g.c);
      if (b.preview === true) return ok({ results: problems });
      if (problems.some((p) => !p.ok)) return no(fmt("srv:proj:bulk-blocked", "Unable to Apply. Some items cannot take that change; nothing was changed."), { results: problems });
      let applied = 0;
      for (const p of problems) {
        const row = await itemRow(p.id);
        if (b.op === "assign") { const r = await applyAssignees(row, b.assignees, g.c, session.u); if (!r.fail) applied++; }
        else if (b.op === "move") {
          await sql`UPDATE proj_items SET post_date = ${p.to}, version = version + 1, updated_at = NOW(), updated_by = ${session.u} WHERE id = ${row.id}`;
          await addEvent(row.id, "status", session.u, { movedFrom: p.from, movedTo: p.to }); applied++;
        } else if (b.op === "status") {
          await sql`UPDATE proj_items SET status = ${p.to}, version = version + 1, updated_at = NOW(), updated_by = ${session.u} WHERE id = ${row.id}`;
          await addEvent(row.id, p.to === "cancelled" ? "cancel" : "status", session.u, { from: p.from, to: p.to }); applied++;
        }
      }
      return ok({ applied, results: problems });
    },
  },

  /* ---------- quiet import: Settings owns it; staged first, confirmed once, never duplicated ---------- */
  projImportPreview: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const text = typeof (body || {}).text === "string" ? body.text : "";
      const parsed = projParseCsv(text);
      if (!parsed.ok) return no(fmt("srv:proj:import-malformed", "Unable to Import. That file's quoting is broken, so none of it was read."));
      const staged = projStageImport(parsed.rows, { year: null, formats: g.c.settings.formats });
      if (!staged.ok) return no(fmt("srv:proj:import-noheader", "Unable to Import. No header row with Name and Post Date was found."));
      let fp = 0; for (let i = 0; i < text.length; i++) fp = ((fp * 31) + text.charCodeAt(i)) >>> 0;
      /* Re-importing the same file lands in the SAME batch (audit R-9): idempotency used to be
         per-batch only (create_key imp:<batch>:<row>), so a fresh preview of an already-imported
         file minted a new batch and confirmed into a full duplicate set. The fingerprint narrows
         the candidates; the staged rows themselves settle identity through a stable projection
         (jsonb does not preserve key order, so the stored rows cannot be string-compared raw). */
      const byName = new Map();
      for (const p of g.c.people) for (const k of nameMatchKeys(p.name)) { if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p.username); }
      const suggestions = {};
      for (const r of staged.rows) {
        if (!r.whoText) continue;
        const hits = new Set();
        for (const k of nameMatchKeys(r.whoText)) for (const u of byName.get(k) || []) hits.add(u);
        if (hits.size === 1) suggestions[r.sourceRow] = [...hits][0];
      }
      const rowPrint = (rows) => (Array.isArray(rows) ? rows : []).map((r) => [r.sourceRow, r.name, r.postDate || "", r.dateWord || "", r.status || "", r.whoText || ""].join("\u0001")).join("\n");
      const earlier = await sql`SELECT * FROM proj_import_batches WHERE board_id = ${BOARD_ID} AND fingerprint = ${String(fp)} ORDER BY created_at DESC`;
      for (const b of earlier) {
        if (rowPrint(b.rows) !== rowPrint(staged.rows)) continue;
        if (b.state === "confirmed") return ok({ batchId: b.id, alreadyImported: true, headerRow: (b.mapping || {}).headerRow || staged.headerRow, report: b.report, rows: b.rows, suggestions: {}, needsYear: false });
        return ok({ batchId: b.id, reusedBatch: true, headerRow: staged.headerRow, report: staged.report, rows: staged.rows, suggestions,
                    needsYear: staged.rows.some((r) => r.flags.includes("year-unconfirmed")) });
      }
      const batchId = "b-" + shortId(12);
      await sql`INSERT INTO proj_import_batches (id, board_id, fingerprint, mapping, year, state, rows, report, created_by)
                VALUES (${batchId}, ${BOARD_ID}, ${String(fp)}, ${JSON.stringify({ headerRow: staged.headerRow })}::jsonb, NULL,
                        'staged', ${JSON.stringify(staged.rows)}::jsonb, ${JSON.stringify(staged.report)}::jsonb, ${session.u})`;
      return ok({ batchId, headerRow: staged.headerRow, report: staged.report, rows: staged.rows, suggestions,
                  needsYear: staged.rows.some((r) => r.flags.includes("year-unconfirmed")) });
    },
  },
  projImportConfirm: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const b = body || {};
      const rows = await sql`SELECT * FROM proj_import_batches WHERE id = ${String(b.batchId || "")} AND board_id = ${BOARD_ID}`;
      if (!rows.length) return no(fmt("srv:proj:import-gone", "Unable to Import. That preview is no longer available."));
      const batch = rows[0];
      if (batch.state === "confirmed") return ok({ already: true, report: batch.report });
      const stagedRows = Array.isArray(batch.rows) ? batch.rows : [];
      const year = Number.isInteger(b.year) ? b.year : null;
      if (stagedRows.some((r) => (r.flags || []).includes("year-unconfirmed")) && !year)
        return no(fmt("srv:proj:import-year", "Unable to Import. Confirm the year for the dates written without one."), { needsYear: true });
      const matches = b.matches && typeof b.matches === "object" ? b.matches : {};
      let imported = 0;
      for (const r of stagedRows) {
        let postDate = r.postDate || null;
        if (!postDate && (r.flags || []).includes("year-unconfirmed") && year) {
          const { projParseDate } = await import("../lib/projcsv.mjs");
          const pd = projParseDate(r.dateWord || "", year);
          if (pd.date) postDate = pd.date;
        }
        const id = "p-" + shortId(12);
        const createKey = `imp:${batch.id}:${r.sourceRow}`;
        const ins = await sql`INSERT INTO proj_items (id, board_id, name, format_id, category_id, legacy_type, legacy_content_type,
              post_date, status, description, comments, output_url, output_label, source, source_meta, muted, create_key, created_by, updated_by)
            VALUES (${id}, ${BOARD_ID}, ${r.name}, ${r.formatId || ""}, ${""}, ${r.legacyType || ""}, ${r.legacyContentType || ""},
              ${postDate}, ${r.status || "draft"}, ${r.description || ""}, ${r.comments || ""}, ${r.outputUrl || ""}, ${r.outputLabel || ""},
              'import', ${JSON.stringify({ batch: batch.id, sourceRow: r.sourceRow, whoText: r.whoText || "", periodWord: r.periodWord || "",
                flags: r.flags || [], references: r.references || [], statusWord: r.statusWord || "", categoryWord: r.categoryWord || "" })}::jsonb,
              TRUE, ${createKey}, ${session.u}, ${session.u})
            ON CONFLICT (create_key) DO NOTHING RETURNING id`;
        if (!ins.length) continue;
        imported++;
        const matchUser = matches[r.sourceRow];
        if (matchUser && g.c.people.some((p) => p.username === matchUser)) {
          await sql`INSERT INTO proj_item_assignees (item_id, username, is_lead, assigned_by) VALUES (${id}, ${matchUser}, FALSE, ${"import"})
                    ON CONFLICT DO NOTHING`;
          await addEvent(id, "assign", "import", { added: [matchUser], imported: true });
        }
      }
      const report = { ...(batch.report || {}), imported, confirmedYear: year };
      await sql`UPDATE proj_import_batches SET state = 'confirmed', year = ${year}, confirm_key = ${batch.id}, report = ${JSON.stringify(report)}::jsonb, confirmed_at = NOW() WHERE id = ${batch.id}`;
      return ok({ imported, report });
    },
  },

  /* ---------- content requests ---------- */
  projRequestBegin: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      if (!g.c.canRequest) return no(MSG.notEligible());
      const id = "r-" + shortId(12);
      await sql`INSERT INTO proj_requests (id, board_id, requester, status) VALUES (${id}, ${BOARD_ID}, ${session.u}, 'draft')`;
      return ok({ requestId: id, links: g.c.settings.links });
    },
  },
  projRequestSubmit: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      if (!c.canRequest) return no(MSG.notEligible());
      const rows = await sql`SELECT * FROM proj_requests WHERE id = ${String(b.requestId || "")} AND requester = ${session.u} AND status = 'draft'`;
      if (!rows.length) return no(MSG.notYours());
      const a = b.answers && typeof b.answers === "object" ? b.answers : {};
      const problems = [];
      if (!c.settings.directorates.includes(a.directorate)) problems.push("directorate");
      const formats = Array.isArray(a.formats) ? a.formats.filter((f) => c.settings.formats.some((x) => x.id === f)) : [];
      if (!formats.length) problems.push("formats");
      if (!String(a.eventName || "").trim()) problems.push("eventName");
      if (!C.projCivil(a.idealPostDate || "")) problems.push("idealPostDate");
      if (typeof a.hardDeadline !== "boolean") problems.push("hardDeadline");
      if (typeof a.reviewBeforePosting !== "boolean") problems.push("reviewBeforePosting");
      if (problems.length) return no(MSG.missing(problems.join(", ")), { problems });
      const answers = { directorate: a.directorate, formats, eventName: cleanText(a.eventName, 160),
        eventDate: cleanText(a.eventDate, 40), eventTime: cleanText(a.eventTime, 40), eventLocation: cleanText(a.eventLocation, 120),
        info: cleanText(a.info, 4000), design: cleanText(a.design, 4000), idealPostDate: a.idealPostDate,
        hardDeadline: a.hardDeadline, reviewBeforePosting: a.reviewBeforePosting, notes: cleanText(a.notes, 2000) };
      const proposal = formats.map((f) => ({ formatId: f === "unsure" ? "" : f, needsFormat: f === "unsure" || f === "other",
        sourceFormat: f, name: answers.eventName, postDate: answers.idealPostDate, categoryId: "", assignees: [], lead: null }));
      const failed = await sql`SELECT COUNT(*)::int AS n FROM proj_assets WHERE request_id = ${rows[0].id} AND state IN ('unreachable', 'removed')`;
      await sql`UPDATE proj_requests SET answers = ${JSON.stringify(answers)}::jsonb, directorate = ${answers.directorate},
          proposal = ${JSON.stringify(proposal)}::jsonb, status = 'pending', missing_ref_warning = ${failed[0].n > 0}, updated_at = NOW()
        WHERE id = ${rows[0].id}`;
      if (c.settings.mailOn) {
        const synthetic = { id: rows[0].id, name: answers.eventName, formatId: formats[0] || "", categoryId: "",
          postDate: answers.idealPostDate, description: answers.info, exampleUrl: "", outputUrl: "" };
        await queueProjMail(PROJ_KINDS.request, synthetic, c.settings, c.managers, `proj:request:${rows[0].id}`, { meta: { requestId: rows[0].id } });
      }
      return ok({ requestId: rows[0].id, missingRefWarning: failed[0].n > 0 });
    },
  },
  /* Discarding a draft (workflow review 200, item 198, remainder): the requester's own
     unsubmitted request is deleted whole — the row, and its reference links with it
     (proj_assets carries ON DELETE CASCADE). The status test is in the query itself, so
     a submitted request can never be deleted through this door, and the requester test
     means nobody else's draft can either; both failures answer the same not-yours as
     the other request actions. Like projAssetAdd, no canRequest test: a person who has
     left the role that let them open the draft can still clear it away. */
  projRequestDiscard: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const b = body || {};
      const rows = await sql`SELECT * FROM proj_requests WHERE id = ${String(b.requestId || "")} AND requester = ${session.u} AND status = 'draft'`;
      if (!rows.length) return no(MSG.notYours());
      await sql`DELETE FROM proj_requests WHERE id = ${rows[0].id}`;
      return ok({ requestId: rows[0].id });
    },
  },
  projMyRequests: {
    tier: "user",
    async run({ session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const rows = await sql`SELECT * FROM proj_requests WHERE requester = ${session.u} ORDER BY created_at DESC LIMIT 100`;
      const out = [];
      for (const r of rows) {
        const assets = await sql`SELECT id, url, label, state FROM proj_assets WHERE request_id = ${r.id} ORDER BY created_at`;
        out.push({ id: r.id, status: r.status, answers: r.answers, proposal: r.proposal, createdItemIds: r.created_item_ids,
                   missingRefWarning: r.missing_ref_warning, returnReason: r.return_reason, createdAt: r.created_at, updatedAt: r.updated_at,
                   assets: assets.map((a) => ({ id: a.id, url: a.url, label: a.label, state: a.state })) });
      }
      return ok({ requests: out, directorates: g.c.settings.directorates, formats: g.c.settings.formats, links: g.c.settings.links });
    },
  },
  projRequestInbox: {
    tier: "user",
    async run({ session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const rows = await sql`SELECT * FROM proj_requests WHERE board_id = ${BOARD_ID} AND status IN ('pending','created','returned') ORDER BY created_at DESC LIMIT 100`;
      const out = [];
      for (const r of rows) {
        const assets = await sql`SELECT id, url, label, state FROM proj_assets WHERE request_id = ${r.id} ORDER BY created_at`;
        out.push({ id: r.id, status: r.status, requester: r.requester, directorate: r.directorate, answers: r.answers,
                   proposal: r.proposal, proposalVersion: r.proposal_version, createdItemIds: r.created_item_ids,
                   missingRefWarning: r.missing_ref_warning, createdAt: r.created_at,
                   assets: assets.map((a) => ({ id: a.id, url: a.url, label: a.label, state: a.state })) });
      }
      return ok({ requests: out });
    },
  },
  projProposalSave: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const b = body || {};
      const rows = await sql`SELECT * FROM proj_requests WHERE id = ${String(b.requestId || "")} AND status = 'pending'`;
      if (!rows.length) return no(MSG.notYours());
      if (Number(b.expectedVersion) !== rows[0].proposal_version)
        return no(MSG.conflict(), { conflict: true, proposal: rows[0].proposal, proposalVersion: rows[0].proposal_version });
      const clean = (Array.isArray(b.proposal) ? b.proposal : []).slice(0, 20).map((r) => ({
        formatId: cleanText(r && r.formatId, 40), needsFormat: !(r && r.formatId) || r.formatId === "unsure",
        sourceFormat: cleanText(r && r.sourceFormat, 40), name: cleanText(r && r.name, 160),
        postDate: C.projCivil(r && r.postDate || "") || "", categoryId: cleanText(r && r.categoryId, 40),
        assignees: (Array.isArray(r && r.assignees) ? r.assignees : []).map((a) => (typeof a === "string" ? a : a && a.username)).filter(Boolean).slice(0, 30),
        lead: r && r.lead ? String(r.lead) : null }));
      const saved = await sql`UPDATE proj_requests SET proposal = ${JSON.stringify(clean)}::jsonb, proposal_version = proposal_version + 1, updated_at = NOW()
        WHERE id = ${rows[0].id} AND proposal_version = ${rows[0].proposal_version} RETURNING proposal_version`;
      if (!saved.length) return no(MSG.conflict());
      return ok({ proposalVersion: saved[0].proposal_version });
    },
  },
  projRequestCreate: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      const rows = await sql`SELECT * FROM proj_requests WHERE id = ${String(b.requestId || "")}`;
      if (!rows.length) return no(MSG.notYours());
      const req = rows[0];
      if (req.status === "created") {
        const items = [];
        for (const id of req.created_item_ids || []) { const r = await itemRow(id); if (r) items.push(await fullItem(r, c)); }
        return ok({ items, already: true });
      }
      if (req.status !== "pending") return no(MSG.notYours());
      const proposal = Array.isArray(req.proposal) ? req.proposal : [];
      const problems = [];
      proposal.forEach((r, i) => {
        if (!String(r.name || "").trim()) problems.push(`row ${i + 1}: name`);
        if (!C.projCivil(r.postDate || "")) problems.push(`row ${i + 1}: postDate`);
        if (!r.formatId || r.formatId === "unsure") problems.push(`row ${i + 1}: format`);
        const missing = C.projMissingRequired({ name: r.name, postDate: r.postDate, formatId: r.formatId, categoryId: r.categoryId || "",
          description: "", exampleUrl: "", assignees: r.assignees || [] }, c.settings).filter((f) => f !== "description" && f !== "example");
        if (missing.length) problems.push(`row ${i + 1}: ${missing.join(",")}`);
      });
      if (problems.length) return no(MSG.missing(problems.join("; ")), { problems });
      const brief = [req.answers.info && `Content information: ${req.answers.info}`, req.answers.design && `Design requests: ${req.answers.design}`,
                     req.answers.notes && `Additional notes: ${req.answers.notes}`].filter(Boolean).join("\n\n");
      const createdIds = [];
      for (let i = 0; i < proposal.length; i++) {
        const r = proposal[i];
        const createKey = `req:${req.id}:${i}`;
        const dupe = await sql`SELECT * FROM proj_items WHERE create_key = ${createKey}`;
        let itemRowNew = dupe[0];
        if (!itemRowNew) {
          const id = "p-" + shortId(12);
          await sql`INSERT INTO proj_items (id, board_id, name, format_id, category_id, post_date, status, description,
                source, request_id, create_key, created_by, updated_by)
              VALUES (${id}, ${BOARD_ID}, ${r.name}, ${r.formatId}, ${r.categoryId || ""}, ${r.postDate}, 'draft',
                ${brief.slice(0, 4000)}, 'request', ${req.id}, ${createKey}, ${session.u}, ${session.u})`;
          await addEvent(id, "create", session.u, { requestId: req.id });
          itemRowNew = await itemRow(id);
        }
        if ((r.assignees || []).length) {
          const applied = await applyAssignees(itemRowNew, r.assignees.map((u) => ({ username: u, lead: r.lead === u })), c, session.u);
          /* WF265-12 — PARTIAL STATE IS STATED. The rows before this one (and this row's
             item) are already board items and the request is still pending; the failure
             reply carries the count so the client can name it instead of the manager
             discovering the items on the board later. */
          if (applied.fail) return { ...applied.fail, createdBeforeFailure: createdIds.length + 1 };
        }
        createdIds.push(itemRowNew.id);
      }
      await sql`UPDATE proj_requests SET status = 'created', created_item_ids = ${JSON.stringify(createdIds)}::jsonb,
          creation_key = ${req.id}, decided_by = ${session.u}, decided_at = NOW(), updated_at = NOW() WHERE id = ${req.id}`;
      const items = [];
      for (const id of createdIds) items.push(await fullItem(await itemRow(id), c));
      return ok({ items });
    },
  },
  projRequestReturn: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session, { needManager: true });
      if (g.fail) return g.fail;
      const b = body || {};
      const rows = await sql`SELECT * FROM proj_requests WHERE id = ${String(b.requestId || "")} AND status = 'pending'`;
      if (!rows.length) return no(MSG.notYours());
      await sql`UPDATE proj_requests SET status = 'returned', return_reason = ${cleanText(b.reason, 1000)}, decided_by = ${session.u}, decided_at = NOW(), updated_at = NOW() WHERE id = ${rows[0].id}`;
      return ok({ requestId: rows[0].id });
    },
  },
  /* The requester's own decision on the current revision of their linked item. Opening the record
     decides nothing; only this action records a decision. */
  projRequesterDecide: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const c = g.c, b = body || {};
      const row = await itemRow(String(b.itemId || ""));
      if (!row || !row.request_id) return no(MSG.notYours());
      const req = await requestRow(row.request_id);
      if (!req || req.requester !== session.u) return no(MSG.notYours());
      if (row.status !== "approved") return no(fmt("srv:proj:not-approved", "Unable to decide. This work is not waiting for your review."));
      const events = await eventsOf(row.id);
      const review = projReviewState(row, events, req);
      if (!review.pending) return no(fmt("srv:proj:already-decided", "Unable to decide. This version already has a decision."));
      if (b.decision === "approve") {
        await addEvent(row.id, "requester-approve", session.u, { rev: row.output_rev });
        const item = await fullItem(row, c);
        if (c.settings.mailOn) await queueProjMail(PROJ_KINDS.decision, item, c.settings, c.managers, `proj:decision:${row.id}:${row.output_rev}:approve`,
          { words: fmt("srv:proj:decision-approved", "The requester approved this version.") });
        return ok({ item });
      }
      if (b.decision === "changes") {
        const comment = cleanText(b.comment, 2000).trim();
        if (!comment) return no(fmt("srv:proj:changes-need-words", "Unable to send back. Say what needs to change."));
        await sql`UPDATE proj_items SET status = 'in-progress', version = version + 1, updated_at = NOW(), updated_by = ${session.u} WHERE id = ${row.id}`;
        await addEvent(row.id, "requester-changes", session.u, { rev: row.output_rev, comment });
        const item = await fullItem(await itemRow(row.id), c);
        const assign = await assigneesOf([row.id]);
        const who = [...c.managers, ...(assign.get(row.id) || []).map((a) => a.username)];
        if (c.settings.mailOn) await queueProjMail(PROJ_KINDS.decision, item, c.settings, who, `proj:decision:${row.id}:${row.output_rev}:changes`,
          { words: fmt("srv:proj:decision-changes", "The requester asked for changes: {comment}", { comment }) });
        return ok({ item });
      }
      return no(MSG.notYours());
    },
  },

  /* ---------- request references: links only (owner's decision, 12 November 2026) ----------
     A reference is a link the requester provides; Connect stores the link and its metadata
     (request, owner, label, lifecycle state) and never a file. A link that is not a usable
     address is kept and flagged "unreachable" rather than discarded. Removing one keeps the
     row; a request submitted with unreachable or removed references carries the retained
     missing-reference warning. Reading a link is scoped: its address is handed only to its
     owner, the requester, or a manager/admin. A reference is never the item's File output. */
  projAssetAdd: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const b = body || {};
      const rows = await sql`SELECT * FROM proj_requests WHERE id = ${String(b.requestId || "")} AND requester = ${session.u} AND status = 'draft'`;
      if (!rows.length) return no(MSG.notYours());
      const existing = await sql`SELECT COUNT(*)::int AS n FROM proj_assets WHERE request_id = ${rows[0].id} AND state != 'removed'`;
      if (existing[0].n >= g.c.settings.links.maxPerRequest) return no(fmt("srv:proj:asset-count", "Unable to add. That is the link limit for one request."));
      const url = cleanText(b.url, 1000);
      const state = C.projValidUrl(url) ? "linked" : "unreachable";
      const id = "a-" + shortId(12);
      await sql`INSERT INTO proj_assets (id, request_id, owner, url, label, state)
                VALUES (${id}, ${rows[0].id}, ${session.u}, ${url}, ${cleanText(b.label, 200)}, ${state})`;
      return ok({ assetId: id, state });
    },
  },
  projAssetRemove: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const rows = await sql`SELECT * FROM proj_assets WHERE id = ${String((body || {}).assetId || "")} AND owner = ${session.u}`;
      if (!rows.length) return no(MSG.notYours());
      await sql`UPDATE proj_assets SET state = 'removed', updated_at = NOW() WHERE id = ${rows[0].id}`;
      return ok({ assetId: rows[0].id, state: "removed" });
    },
  },
  projAssetRead: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const rows = await sql`SELECT * FROM proj_assets WHERE id = ${String((body || {}).assetId || "")}`;
      if (!rows.length) return no(MSG.notYours());
      const asset = rows[0];
      const req = await requestRow(asset.request_id);
      const allowed = asset.owner === session.u || g.c.manager || g.c.admin || (req && req.requester === session.u);
      if (!allowed || asset.state === "removed") return no(MSG.notYours());
      return ok({ assetId: asset.id, url: asset.url, label: asset.label, state: asset.state });
    },
  },

  /* ---------- metrics: explicit events only; no invented historical durations ---------- */
  projMetrics: {
    tier: "user",
    async run({ body, session }) {
      const g = await guard(session);
      if (g.fail) return g.fail;
      const c = g.c;
      const vis = c.settings.metricsVisibility;
      if (!c.manager && !c.admin && vis === "managers") return ok({ restricted: true });
      const today = volLocal(new Date().toISOString()).date;
      const rows = await itemRows();
      const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
      /* The owner's rulings, 12 Nov 2026. Credit: a posted item counts toward EACH of its
         assignees — the completion snapshot stays for reopen bookkeeping, but it is no
         longer the credit basis (imported history carries assignees and no snapshot).
         Range: the caller may bound the completion figures by the day each item reached
         Posted; imported items have no posted day, so any range leaves them out. Active
         and Overdue describe the board as it stands and are never ranged. */
      const from = civilParam(body && body.from), to = civilParam(body && body.to);
      const postedRows = rows.filter((r) => r.status === "posted");
      const inRange = (r) => { if (!from && !to) return true; const d = civilOf(r.posted_at); return !!d && (!from || d >= from) && (!to || d <= to); };
      const ranged = postedRows.filter(inRange);
      const durations = ranged.filter((r) => r.assigned_at && r.posted_at)
        .map((r) => (Date.parse(r.posted_at) - Date.parse(r.assigned_at)) / 86400000);
      const totals = {
        active: rows.filter((r) => !C.PROJ_TERMINAL.includes(r.status)).length,
        overdue: rows.filter((r) => OPEN_STATES.includes(r.status) && r.post_date && civilOf(r.post_date) < today).length,
        completed: ranged.length,
        medianDays: median(durations),
        durationCoverage: { withTimes: durations.length, posted: ranged.length },
      };
      const assign = await assigneesOf(ranged.map((r) => r.id));
      const byPerson = new Map();
      for (const r of ranged) {
        const dur = r.assigned_at && r.posted_at ? (Date.parse(r.posted_at) - Date.parse(r.assigned_at)) / 86400000 : null;
        for (const a of assign.get(r.id) || []) {
          if (!byPerson.has(a.username)) byPerson.set(a.username, { username: a.username, completed: 0, durations: [] });
          const e = byPerson.get(a.username); e.completed++; if (dur !== null) e.durations.push(dur);
        }
      }
      let people = [...byPerson.values()].map((e) => ({ username: e.username, name: (peopleMap(c.people).get(e.username) || {}).name || e.username,
        completed: e.completed, medianDays: median(e.durations) }));
      if (!c.manager && !c.admin && vis === "managers-own") people = people.filter((p) => p.username === session.u);
      /* THE POPULATION, STATED (C-12, 13 November 2026 — REPORTING-ACCURACY R-11). The
         per-assignee credit above is the owner's ruling and stays; what was missing is that
         nothing outside this file's comments said it, so the people's completed figures
         read as if they should add up to the items completed and cannot. The sentence
         travels with the reply, in the copy system, for the metrics pane to print under
         the figures; the range half is stated with it because a ranged total and an
         unranged one are two populations under one label. */
      return ok({ totals, people, visibility: vis, range: { from, to },
        population: fmt("srv:proj:metrics-population",
          "A completed item counts once for each person assigned to it, so people's totals can add up to more than the number of items completed. With a date range set, imported items are left out, as they have no posted day.") });
    },
  },

  /* ---------- settings: the master switch (super), the full form (admin), scoped saves ---------- */
  adminProjFeature: {
    tier: "super",
    async run({ body, session }) {
      const prev = await kvGet(C.PROJ_FEATURE_KEY, null);
      const next = { on: !!(body && body.on === true), version: ((prev && prev.version) || 0) + 1,
                     updatedAt: new Date().toISOString(), updatedBy: session.u };
      await kvSet(C.PROJ_FEATURE_KEY, next);
      return ok({ featureOn: next.on, _log: { target: C.PROJ_FEATURE_KEY, prev: { on: !!(prev && prev.on) }, next: { on: next.on } } });
    },
  },
  /* ---------- projSettingsRead · tier `admin` — the current settings, for the admin pane and
     the guides, which must show and version-check the real record even while the board is off ---------- */
  projSettingsRead: {
    tier: "admin",
    async run({ session }) {
      const c = await caps(session);
      return ok({ settings: c.settings });
    },
  },
  adminProjSettings: {
    tier: "admin",
    async run({ body, session }) {
      const c = await caps(session);
      const b = body || {};
      const { expectedVersion, ...patch } = b;
      const done = await saveSettingsScoped(c.settings, patch, Number(expectedVersion), session.u);
      if (done.fail) return done.fail;
      return ok({ settings: done.settings, _log: { target: "proj_board:engagement", prev: { version: c.settings.version }, next: { version: done.settings.version } } });
    },
  },
  projSettingsScope: {
    tier: "admin",
    async run({ body, session }) {
      const SCOPES = { managers: ["managersMode", "managerExtras", "managerIds"], assignables: ["assignablePeople", "assignableGroups"], reminders: ["reminders"],
        requests: ["directorates", "requesterReview"], metrics: ["metricsVisibility"],
        periods: ["periodMode", "periods", "weekAnchor"], required: ["requiredFields"],
        formats: ["formats", "categories", "statusTones", "statusLabels"],
        export: ["export"],
        board: ["enabled", "mailOn", "leadOn", "hoverDelayMs", "links", "managerDefaultCols"] };
      const b = body || {};
      const keys = SCOPES[String(b.scope || "")];
      if (!keys) return no(MSG.notYours());
      const c = await caps(session);
      const patch = {};
      for (const k of keys) if (typeof (b.patch || {})[k] !== "undefined") patch[k] = b.patch[k];
      const done = await saveSettingsScoped(c.settings, patch, Number(b.expectedVersion), session.u);
      if (done.fail) return done.fail;
      return ok({ settings: done.settings });
    },
  },
  /* Distinct scoped capabilities: neither is the full form, and neither widens global admin. A
     current manager is rechecked against the resolved list on every call — a removed manager's
     next call fails. */
  projAssigneeDefaults: {
    tier: "user",
    async run({ body, session }) {
      const c = await caps(session);
      if (!c.canDefaults) return no(MSG.notManager());
      if (!(await onNow(c)) && !c.admin) return no(MSG.off(), { off: true });
      const cols = Array.isArray((body || {}).cols) ? body.cols.filter((x) => x !== "assignees") : [];
      const done = await saveSettingsScoped(c.settings, { assigneeDefaultCols: cols }, Number((body || {}).expectedVersion), session.u);
      if (done.fail) return done.fail;
      return ok({ settings: done.settings });
    },
  },
  projBoardStyle: {
    tier: "user",
    async run({ body, session }) {
      const c = await caps(session);
      if (!c.canStyle) return no(MSG.notManager());
      if (!(await onNow(c)) && !c.admin) return no(MSG.off(), { off: true });
      const patch = { columnStyles: (body || {}).styles || {} };
      if ((body || {}).roleStyles && typeof body.roleStyles === "object") patch.roleStyles = body.roleStyles;
      const done = await saveSettingsScoped(c.settings, patch, Number((body || {}).expectedVersion), session.u);
      if (done.fail) return done.fail;
      return ok({ settings: done.settings });
    },
  },
});

/* One scoped save for the full form, the guides and the two scoped capabilities: the same draft
   merge, the same version check, the same write. A guide validates only what it shows; this checks
   the complete candidate it is about to store. */
async function saveSettingsScoped(current, patch, expectedVersion, actor) {
  if (expectedVersion !== current.version) return { fail: no(MSG.stale()) };
  await ensureBoard();
  const merged = C.projSettingsView({ ...current, ...patch });
  merged.version = current.version + 1;
  merged.updatedAt = new Date().toISOString();
  merged.updatedBy = actor;
  const saved = await sql`UPDATE proj_boards SET settings = ${JSON.stringify(merged)}::jsonb, version = ${merged.version},
      updated_at = NOW(), updated_by = ${actor}
    WHERE id = ${BOARD_ID} AND COALESCE((settings->>'version')::int, 0) = ${current.version} RETURNING id`;
  if (!saved.length) return { fail: no(MSG.stale()) };
  return { settings: C.projSettingsView(merged) };
}
