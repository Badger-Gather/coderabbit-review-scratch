/* Identity purge, the website/email editor, the practice library, and operations. The technical
 * administrator sees integration health and message metadata — never case content or addresses. */

import crypto from "node:crypto";
import { SpillError, errTag } from "../lib/errors.mjs";
import { audit } from "../lib/audit.mjs";
import { config, allMissing, missingFor } from "../lib/config.mjs";
import { tx, migrationFiles, appliedMigrationNumbers } from "../lib/db.mjs";
import { BUILD_INFO } from "../../site/shared/build-info.generated.mjs";
import { SETTING_RULES, setSetting, getSetting, senderSettings, allSettingWords } from "../lib/settings.mjs";
import { lifecycle as advancementLifecycle, LEADERSHIP_POSITIONS } from "../lib/domain/advancement.mjs";
import { settingsTextsFor } from "../lib/settings-find.mjs";
import * as content from "../lib/content.mjs";
import * as purge from "../lib/domain/purge.mjs";
import { enqueue, retryFailed, sendNow, sendNowMany, flushQueue, cancelMessage, cancelMany, reconcile, sendingMode } from "../lib/mail/queue.mjs";
import { cadenceState, queueSendState, requestCadence, decideCadenceRequest, setCadence, withdrawCadenceRequest } from "../lib/mail/cadence.mjs";
import { viewMessage } from "../lib/mail/preview.mjs";
import { listOneOffs, saveOneOff, deleteOneOff } from "../lib/mail/oneoff.mjs";
import { previewLogoSrc } from "../lib/mail/logo.mjs";
import { openFigures } from "../lib/mail/opens.mjs";
import { serviceMetrics } from "../lib/domain/metrics.mjs";
import { syncNow, resendReadiness, readinessWriteBack, TASKS } from "../lib/domain/worker.mjs";
import { photosHeld } from "../lib/domain/photos.mjs";
import { syncCatalog, freshness } from "../lib/domain/resources.mjs";
import { syncTraining } from "../lib/domain/training.mjs";
import { driveBacklog, driveRetry } from "../lib/domain/forms.mjs";
import { ROLES, CAPABILITIES, LIVE_SUPPORTER_CAPS, ALL_CAPABILITIES, LABEL_FOR_ROLE, rolesFromLabels, confirmableRoles, confirmationRoles, mayConfirm, mayAddNotes,
  ADMIN_ROLE, ADMIN_LIMIT, ADMIN_TITLE_ROLE, ADMIN_TITLE_LIMIT } from "../lib/roles.mjs";
import { PERMISSIONS_KEY, assertValid, cleanOverrides, effectiveCapabilities, addRefusal, removeRefusal, catalog, capsByRoleNow,
  listConfirmable } from "../lib/permissions.mjs";
import { loadAccess, explain, whoCan, findPeople, recentRefusals, REFUSAL_DAYS } from "../lib/access.mjs";
import { renderEmail, effectiveTemplate, validateTemplate, validateShared, validateLooks, baseTemplate } from "../../site/shared/render-email.mjs";
import { customAudiences, customTemplates, sendCustom, saveCustomTemplate } from "../lib/mail/custom.mjs";
import { CAMPUS } from "../../site/shared/campus.generated.mjs";
import { TEMPLATES } from "../../site/shared/email-templates.mjs";
import { sampleVarsAt, SAMPLE_DATA } from "../../site/shared/sample-data.mjs";
import { contrastProblems } from "../../site/shared/theme.mjs";
import { purgeCdn } from "../lib/cdn.mjs";
import { refuseIfBackup } from "../lib/sessions.mjs";
import { markFailure } from "../lib/health.mjs";
import { beats, noteOf, withBeat } from "../lib/quiet.mjs";
import { callerRows } from "../lib/caller-log.mjs";
import { guardStatus } from "../lib/db-awake-guard.mjs";
import { siteOrigin, testingOn } from "../lib/testing-flag.mjs";
import { signinLog, lastSignins, listBans, addBan, liftBan, SIGNIN_LOG_DAYS } from "../lib/signins.mjs";
import { listTestAccounts, setTestPassword, switchTestAccount, startActAs } from "../lib/test-accounts.mjs";
import { endStaffSession } from "../lib/sessions.mjs";
import { cookie, readCookie, STAFF_COOKIE } from "../lib/http.mjs";
import { announcementList } from "../lib/announcements.mjs";
import { annRefusals } from "../../site/shared/announcements.mjs";
import * as aiPolicy from "../lib/domain/ai-policy.mjs";
import { declineReport } from "../lib/domain/pauses.mjs";
import { aiCheckRefusals } from "../../site/shared/ai-check.mjs";

/* Workbook Sync's cursors with the pulls and acks answered without the database laid over them. */
function laidOver(rows, pulled, acked) {
  const covers = (n, r) => n && n.at && r.consumer === "workbook-sync" && (!(n.topics || []).length || n.topics.includes(r.topic));
  return rows.map((r) => {
    let out = r;
    if (covers(pulled, r) && (!r.last_pull_at || new Date(r.last_pull_at) < new Date(pulled.at))) out = { ...out, last_pull_at: new Date(pulled.at) };
    if (covers(acked, r) && (!r.acked_at || new Date(r.acked_at) < new Date(acked.at))) {
      /* An ack note from Workbook Sync 13.7.0 carries a sequence per topic; a topic that
       * lagged is shown at its own sequence, never at the shared cursor. */
      const at = acked.cursors && acked.cursors[r.topic] != null ? Number(acked.cursors[r.topic]) : Number(acked.cursor);
      out = { ...out, acked_at: new Date(acked.at), acked_seq: String(Math.max(Number(r.acked_seq) || 0, at || 0)), last_errors: [] };
    }
    return out;
  });
}

import { queueFormSummaries } from "../lib/domain/form-summary.mjs";
import { syncTouch } from "../lib/outbox.mjs";

const SCOPE = (s) => { if (!content.SCOPES.includes(s)) throw new SpillError("request.invalid", "unknown scope"); return s; };

const SETTINGS_PERMS = ["settings.mail", "settings.intake", "settings.deadlines", "settings.workflow", "settings.leadership", "settings.membership", "settings.program"];

/* One setting, checked against its rule and the person's role, versioned and audited. */
async function saveSetting(db, principal, key, value, version, via = "settings") {
  const rule = SETTING_RULES[key];
  if (!rule || rule.screen) throw new SpillError("request.invalid", "unknown setting");
  if (!principal.has(rule.perm)) throw new SpillError("perm.denied", "your role cannot change this setting", { status: 403 });
  // Every reply to SPILL mail goes to this address, so only an Admin (master or confirmed SPILL Admin) moves it;
  // anyone who changes email sending can still rename the sender or turn plus addressing on or off.
  if (key === "mail.sender" && !principal.admin && (value && value.address) !== (await senderSettings(db)).address) {
    throw new SpillError("perm.denied", "only an Admin can change the address SPILL mail is sent from", { status: 403 });
  }
  if (key === "deadlines.policy_version") {
    if (!(await db.query(`SELECT 1 FROM deadline_policies WHERE version = $1`, [value])).rows.length) throw new SpillError("request.invalid", "no such policy");
  }
  const v = await setSetting(db, key, value, { actorId: principal.personId, expectedVersion: version });
  await audit(db, { actorId: principal.personId, action: "settings.change", targetType: "setting", targetId: key, details: { version: v, via } });
  if (["membership.new_requirements", "membership.returning_requirements"].includes(key)) await queueFormSummaries(db);
  return v;
}


/* Magic-byte checks: the type is what the bytes say, not what the request claims. */
function sniff(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "image/png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.length > 4 && buf.toString("ascii", 0, 4) === "wOF2") return "font/woff2";
  if (buf.length > 4 && (buf.readUInt32BE(0) === 0x00010000 || buf.toString("ascii", 0, 4) === "true")) return "font/ttf";
  return null;
}

const personUuid = (v) => { const s = String(v || ""); if (!/^[0-9a-f-]{36}$/.test(s)) throw new SpillError("not_found", "no such person", { status: 404 }); return s; };
// A person's id as Postgres stores it. Postgres reads upper case, {braces} and missing or moved hyphens as the same id,
// so a comparison with principal.personId has to be made on this spelling, never on the one in the request.
const canonicalUuid = (v) => {
  const h = String(v || "").toLowerCase().replace(/[{}-]/g, "");
  if (!/^[0-9a-f]{32}$/.test(h)) throw new SpillError("not_found", "no such person", { status: 404 });
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

const QUEUE_STATUSES = ["queued", "held", "claimed", "sent", "failed", "uncertain", "suppressed", "cancelled"];
// An email's ID as someone quotes it: "OM-7K3Q9P2XWD", "om 7k3q9p2xwd" or just the ten characters.
const mailId = (v) => { const raw = String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); return raw ? `OM-${raw.replace(/^OM/, "")}` : ""; };
// An email about a SPILL, or a testing-mode copy of any email: ops.mail.view opens it only with case.read.
const ABOUT_SPILL = "(m.case_id IS NOT NULL OR m.assignment_id IS NOT NULL OR m.kind IN ('test_copy', 'presser_copy'))";
const mailIds = (v) => [...new Set(v.map(mailId).filter(Boolean))].slice(0, 500);

/* The mail queue's three folds (ops.js › QUEUE_BUCKETS): every email still waiting or needing a decision, and the latest sent
 * and cancelled ones, so old mail never pushes waiting mail off the list. Held mail is in none of them (the combine,
 * 3 December 2026): the queue's Held fold is served by held.list, scoped by held-mail.mjs › heldScope. */
const QUEUE_BUCKETS = [
  { id: "queued", statuses: ["queued", "claimed", "failed", "uncertain"], limit: 1000 },
  { id: "sent", statuses: ["sent"], limit: 150 },
  { id: "cancelled", statuses: ["cancelled", "suppressed"], limit: 150 },
];

/* The mail queue's rows: metadata only, never an address or what an email says. `ids` (these emails), `status` or
 * `statuses`, newest first, at most `limit`. */
async function queueRows(db, { ids = null, status = null, statuses = null, limit = 300 } = {}) {
  const only = statuses || (status ? [status] : null);
  const where = ids ? "WHERE m.id = ANY($1::text[])" : only ? "WHERE m.status = ANY($1::text[])" : "";
  return (await db.query(
    `SELECT m.id, m.kind, m.status, m.recipient_kind, m.created_at, m.not_before, m.sent_at, m.attempts, m.last_error, m.suppressed_reason,
            m.delivery_status, m.delivery_detail, m.is_test, m.held_at, m.display_id, c.spill_id, a.assignment_id, pa.practice_id, ap.ref AS applicant_ref, ap.id AS applicant_id, ap.display_id AS applicant_display_id, ap.name AS applicant_name, (m.recipient_kind='subscriber') AS recruitment_subscriber,
            ${ABOUT_SPILL} AS about_spill
       FROM outbound_messages m LEFT JOIN cases c ON c.id = m.case_id LEFT JOIN assignments a ON a.id = m.assignment_id
       LEFT JOIN practice_attempts pa ON pa.id = m.practice_attempt_id
       LEFT JOIN applicants ap ON m.recipient_kind = 'applicant' AND ap.id::text = m.recipient_ref
      ${where} ORDER BY m.created_at DESC LIMIT ${Math.max(1, Math.min(1000, Number(limit) || 300))}`, ids ? [ids.map(String)] : only ? [only] : [])).rows;
}

export const adminActions = {
  /* ---------------- identity purge ---------------- */
  "purge.preview": { auth: "staff", perm: "purge.preview", write: false, async run({ db, body }) { return await purge.preview(db, body.selection || {}); } },
  "purge.execute": { auth: "staff", perm: "purge.execute", async run({ db, principal, body, session }) { refuseIfBackup(session); return await purge.execute(db, principal, { selection: body.selection || {}, previewHash: body.previewHash, confirm: body.confirm, note: body.note }); } },
  "purge.ledger": {
    auth: "staff", perm: "purge.preview", write: false,
    async run({ db }) {
      return { purges: (await db.query(`SELECT ip.id, ip.performed_at, ip.case_count, ip.selection, p.name AS performed_by FROM identity_purges ip JOIN people p ON p.id = ip.performed_by ORDER BY ip.performed_at DESC LIMIT 100`)).rows };
    },
  },

  /* ---------------- editor ---------------- */
  // The editor's working definitions (the split, 15 November 2026): the field and email-template
  // definitions the editor screens validate and label with, served to content editors only — the
  // published files no longer carry them. The server still validates every save itself.
  // The one exception is the notes slice (content.mjs › notesDefinitions; the owner,
  // 24 November 2026): a coordinator or the Associate Director who may add notes is served the
  // editor's own words alone, so the on-page layer can label its Notes mode on a public page,
  // where those words do not travel. The router gate is therefore portal.access and the rule
  // is checked here.
  "editor.definitions": {
    auth: "staff", perm: "portal.access", write: false,
    async run({ principal, body }) {
      const known = typeof (body || {}).knownVersion === "string" ? body.knownVersion : null;
      if (principal.has("content.edit")) {
        // The definitions travel in stamped sets (content.mjs › editorDefinitionsFor):
        // the set the caller's screen needs, or the whole set when none is named.
        const r = content.editorDefinitionsFor(typeof (body || {}).set === "string" ? body.set : null, known, (body || {}).keys);
        if (!r) throw new SpillError("request.invalid", "unknown definitions set");
        return r;
      }
      if (mayAddNotes(principal)) return content.notesDefinitionsFor(known);
      throw new SpillError("perm.denied", "permission denied", { status: 403 });
    },
  },
  // The Field Names and Help screen's search, run on the server (content.mjs ›
  // metaSearchFields): the screen's 6,451 fields are no longer downloaded to be searched.
  "editor.metaSearch": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ body }) {
      return content.metaSearchFields(typeof (body || {}).q === "string" ? body.q : "");
    },
  },
  "editor.state": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db, body }) {
      const scope = SCOPE(body.scope);
      const pub = await content.head(db, scope);
      // No draft is served (21 November 2026, the owner's ruling: changes go right to live).
      // Drafts stored before the ruling stay in content_drafts, unread: the draft block is
      // answered empty so no screen can show, compare or build on words that are not live.
      return { scope, published: { version: pub.version, data: pub.data }, draft: { meta: {}, revision: 0, updatedAt: null, updatedBy: "" },
        history: await content.history(db, scope, 30) };
    },
  },
  // editor.saveDraft is retired (21 November 2026, the owner's ruling: "I don't want any of this
  // save, or draft stuff, just have it go right to live"). The action is removed, so the router
  // answers not_found, as it did for editor.publish on 17 November 2026. The library's saveDraft
  // stays: it is the write a publishing Save makes inside its own transaction (and the testimonial
  // approval's), never a place changes wait. Stored drafts from before the ruling are left in
  // content_drafts, unread and unapplied.
  /* Save (P S1; the owner, 24 October 2026: "Permitted validated Save publishes automatically"). One transaction: the
   * changes are saved all or nothing (one conflicting key and none is written, so the editor keeps their work); then
   * those keys and only those become the next published version, validated whole (a problem rolls the save back too).
   * Since 21 November 2026 it is the only save and it always publishes: a `draft: true` ask is refused (there is no
   * draft), and so is anyone who may edit but not publish — their changes are not filed anywhere. Publishing content
   * never queues an email and never approves anything: it writes content versions alone. */
  "editor.save": {
    auth: "staff", perm: "content.edit", tx: false,
    async run({ principal, body }) {
      const scope = SCOPE(body.scope);
      if (body.draft === true) throw new SpillError("request.invalid", "drafts are retired: changes publish at once");
      if (!principal.has("content.publish")) throw new SpillError("perm.denied", "publishing needs the content.publish permission", { status: 403 });
      const r = await tx(async (db) => {
        // The published head first, then the draft: the order rollback locks them in, so a Save and a
        // Restore at once wait for each other instead of deadlocking.
        await db.query(`SELECT version FROM content_heads WHERE scope = $1 FOR UPDATE`, [scope]);
        const saved = await content.saveDraft(db, scope, body.changes || {}, { actorId: principal.personId, actorName: principal.name, allOrNothing: true });
        const keys = Object.keys(body.changes || {});
        if (saved.conflicts.length || !saved.applied) return { ...saved, published: false };
        const out = await content.publishKeys(db, scope, keys, { actorId: principal.personId, note: body.note });
        await audit(db, { actorId: principal.personId, action: "content.publish", targetType: "content", targetId: `${scope}@${out.version}`, details: { keys: out.changedKeys.slice(0, 60), by: "save" } });
        return { ...saved, published: true, version: out.version, changedKeys: out.changedKeys, warnings: out.warnings || [] };
      });
      if (r.published) await purgeCdn();
      return r;
    },
  },
  /* Refresh Now (P S2; the owner, 24 October 2026: "immediate Refresh now for authorized editors/directors"): every
   * public page asks for the published text again at its next load (the CDN's copies are purged), and Connect's
   * resource list is fetched at once rather than at the next sync. Publishing purges already; this is for anything else,
   * or a purge that didn't take. Never sends, never changes content. */
  "public.refresh": {
    auth: "staff", perm: "content.publish", tx: false,
    async run({ principal, db }) {
      const cdn = await purgeCdn();
      let resources = null;
      try { resources = (await syncNow({ only: ["resources"] })).resources || null; } catch (e) { resources = { failed: e.code || "failed" }; }
      await audit(db, { actorId: principal.personId, action: "content.refresh", targetType: "content", targetId: "public", details: { purged: cdn.purged, ...(cdn.purged ? {} : { why: cdn.why }), resources: resources &&(resources.skipped || resources.failed || (resources.error ? "failed" : "fetched")) } });
      return { purged: cdn.purged, resources: resources && (resources.skipped ? "skipped" : resources.failed || resources.error ? "failed" : "fetched"), at: new Date().toISOString() };
    },
  },
  // editor.discard is retired too (21 November 2026): there is no draft to discard, so the
  // action is removed and the router answers not_found, as for editor.saveDraft. The library's
  // discardDraft stays unused; stored drafts are left exactly as they are.
  "editor.validate": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db, body }) {
      const scope = SCOPE(body.scope);
      const p = await content.proposedData(db, scope);
      return { problems: content.validateScopeData(scope, p.data), changedKeys: p.changedKeys, base: p.base, draftRevision: p.draftRevision,
        contrast: scope === "theme" ? contrastProblems(p.data) : undefined };
    },
  },
  "editor.rollback": {
    auth: "staff", perm: "content.publish", tx: false,
    async run({ principal, body }) {
      const scope = SCOPE(body.scope);
      const r = await tx(async (db) => {
        const out = await content.rollback(db, scope, { actorId: principal.personId, toVersion: Number(body.toVersion), expectedVersion: body.expectedVersion });
        await audit(db, { actorId: principal.personId, action: "content.rollback", targetType: "content", targetId: `${scope}@${out.version}`, details: { to: body.toVersion } });
        return out;
      });
      await purgeCdn();
      return r;
    },
  },
  "editor.compare": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db, body }) {
      const scope = SCOPE(body.scope);
      const a = await content.versionData(db, scope, Number(body.a));
      const b = await content.versionData(db, scope, Number(body.b));
      return { diff: content.diff(scope, a, b) };
    },
  },
  /* Render any template with the published email/theme data — plus the wording the call itself
   * carries from the editor's page, stored nowhere — and fictional sample data only. */
  "editor.previewEmail": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db, body }) {
      const key = String(body.templateKey || "");
      const emailData = (await content.proposedData(db, "email")).data;
      if (body.template && typeof body.template === "object") {
        // A custom template's definition rides under the wording the editor sends, so the
        // preview draws the stored definition with the page's wording laid over it.
        const stored = (emailData.templates || {})[key];
        emailData.templates = { ...(emailData.templates || {}), [key]: stored && stored.custom === true ? { ...stored, ...body.template } : body.template };
      }
      if (!baseTemplate(key, emailData)) throw new SpillError("request.invalid", "unknown template");
      if (body.shared && typeof body.shared === "object" && !validateShared(body.shared).length) emailData.shared = body.shared;
      if (body.looks && typeof body.looks === "object" && !validateLooks(body.looks).length) emailData.looks = body.looks;
      const themeData = body.useDraftTheme === false ? (await content.head(db, "theme")).data : (await content.proposedData(db, "theme")).data;
      const origin = await siteOrigin(db);
      // The practice SPILL email carries a scenario from the practice library: the preview shows the words being
      // written beside it in the editor (sent here, never stored by this action).
      const sc = key === "practice_assignment" && body.scenario && typeof body.scenario === "object" ? body.scenario : null;
      const data = sc ? { ...SAMPLE_DATA, intro: String(sc.intro || "").slice(0, 3000) || SAMPLE_DATA.intro, message: String(sc.body || "").slice(0, 8000) || SAMPLE_DATA.message } : SAMPLE_DATA;
      const out = renderEmail({ templateKey: key, emailData, themeData, vars: sampleVarsAt(origin), data, origin, logoSrc: previewLogoSrc() });
      return { email: out, problems: validateTemplate(key, effectiveTemplate(key, emailData), emailData) };
    },
  },
  /* Test send: the published template, or the wording on the editor's page when the call carries
   * it (template / shared / looks, as editor.previewEmail takes them), fictional data, designated
   * test recipients only. Before 21 November 2026 the editor filed its changes in the shared draft
   * for this; the draft is retired, so the wording travels with the call and is stored nowhere. */
  "editor.testSend": {
    auth: "staff", perm: "content.test_send",
    async run({ db, principal, body }) {
      const key = String(body.templateKey || "");
      if (!TEMPLATES[key] && !baseTemplate(key, (await content.head(db, "email")).data)) throw new SpillError("request.invalid", "unknown template");
      const recips = (await getSetting(db, "mail.test_recipients", [])) || [];
      const r = recips.find((x) => x.key === body.recipientKey);
      if (!r) throw new SpillError("mail.no_test_recipients", "choose a designated test recipient");
      const draft = body.useDraft !== false;
      const emailVersion = draft ? null : (await content.head(db, "email")).version;
      // Published versions are pinned on the row by enqueue(); an editor-wording test carries its wording inline.
      const m = await enqueue(db, {
        kind: "test_send", templateKey: key, dedupeKey: `test_send:${crypto.randomUUID()}`, isTest: true, createdBy: principal.personId,
        recipient: { kind: "test", ref: r.key }, vars: sampleVarsAt(await siteOrigin(db)), data: SAMPLE_DATA, emailVersion,
      });
      if (draft) {
        const emailData = { ...(await content.head(db, "email")).data };
        if (body.template && typeof body.template === "object") {
          const stored = (emailData.templates || {})[key];
          emailData.templates = { ...(emailData.templates || {}), [key]: stored && stored.custom === true ? { ...stored, ...body.template } : body.template };
        }
        if (body.shared && typeof body.shared === "object" && !validateShared(body.shared).length) emailData.shared = body.shared;
        if (body.looks && typeof body.looks === "object" && !validateLooks(body.looks).length) emailData.looks = body.looks;
        const themeData = (await content.head(db, "theme")).data;
        await db.query(`UPDATE outbound_messages SET render_spec = render_spec || $2::jsonb WHERE id = $1`, [m.id, JSON.stringify({ draftEmail: emailData, draftTheme: themeData })]);
      }
      await audit(db, { actorId: principal.personId, action: "content.test_send", targetType: "outbound", targetId: m.id, details: { template: key, draft } });
      return { messageId: m.id, mode: await sendingMode(db) };
    },
  },
  /* Keys and labels only — the addresses stay with the Technical Administrator's setting. */
  "editor.testRecipients": {
    auth: "staff", perm: "content.test_send", write: false,
    async run({ db }) {
      const list = (await getSetting(db, "mail.test_recipients", [])) || [];
      return { recipients: list.map((r) => ({ key: r.key, label: r.label })) };
    },
  },
  "editor.upload": {
    auth: "staff", perm: "content.edit", upload: true,
    async run({ db, principal, body }) {
      const buf = Buffer.from(String(body.dataBase64 || ""), "base64");
      const mime = sniff(buf);
      const isFont = mime && mime.startsWith("font/");
      if (!mime || buf.length > (isFont ? 2 * 1024 * 1024 : 1.5 * 1024 * 1024)) throw new SpillError("content.image_invalid", "unsupported or too large");
      if (isFont && !String(body.licenseNote || "").trim()) throw new SpillError("request.invalid", "a font needs a licence note");
      const id = crypto.createHash("sha256").update(buf).digest("hex");
      await db.query(`INSERT INTO content_assets (id, mime, bytes, label, license_note, created_by) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [id, mime, buf, String(body.label || "").slice(0, 120), String(body.licenseNote || "").slice(0, 300), principal.personId]);
      await audit(db, { actorId: principal.personId, action: "content.upload", targetType: "asset", targetId: id, details: { mime, bytes: buf.length } });
      return { id, src: `/api/public/asset/${id}`, mime };
    },
  },
  "editor.assets": { auth: "staff", perm: "content.edit", write: false, async run({ db }) { return { assets: (await db.query(`SELECT id, mime, label, license_note, created_at, octet_length(bytes) AS size FROM content_assets ORDER BY created_at DESC LIMIT 100`)).rows }; } },

  /* ---------------- practice library ---------------- */
  "library.list": {
    auth: "staff", perm: "practice.library", write: false,
    async run({ db }) {
      return { scenarios: (await db.query(
        `SELECT s.id, s.slug, s.title, s.active, v.id AS version_id, v.version, v.title AS version_title, v.body, v.intro, v.published, v.created_at, p.name AS author
           FROM practice_scenarios s JOIN practice_scenario_versions v ON v.scenario_id = s.id LEFT JOIN people p ON p.id = v.created_by
          ORDER BY s.title, v.version DESC`)).rows };
    },
  },
  /* Publishing a scenario creates a NEW immutable version; attempts keep the version they were sent. */
  "library.publish": {
    auth: "staff", perm: "practice.library",
    async run({ db, principal, body }) {
      const title = String(body.title || "").trim().slice(0, 120);
      const text = String(body.body || "").trim().slice(0, 8000);
      const intro = String(body.intro || "").trim().slice(0, 3000);
      if (!title || !text || !intro) throw new SpillError("request.invalid", "title, scenario and introduction are required");
      for (const v of (intro.match(/\{\{\s*([a-z_]+)\s*\}\}/g) || [])) {
        if (!["{{decision_due_local}}", "{{response_deadline_instructions}}", "{{response_window_hours}}", "{{practice_id}}", "{{first_name}}"].includes(v.replace(/\s/g, ""))) throw new SpillError("content.missing_variable", `${v} is not available in the practice introduction`);
      }
      let scenarioId = body.scenarioId;
      if (!scenarioId) {
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || crypto.randomUUID();
        scenarioId = (await db.query(`INSERT INTO practice_scenarios (slug, title) VALUES ($1,$2) RETURNING id`, [`${slug}-${crypto.randomBytes(2).toString("hex")}`, title])).rows[0].id;
      }
      const v = Number((await db.query(`SELECT COALESCE(MAX(version),0) AS v FROM practice_scenario_versions WHERE scenario_id = $1`, [scenarioId])).rows[0].v) + 1;
      const row = (await db.query(`INSERT INTO practice_scenario_versions (scenario_id, version, title, body, intro, published, created_by) VALUES ($1,$2,$3,$4,$5,TRUE,$6) RETURNING id`,
        [scenarioId, v, title, text, intro, principal.personId])).rows[0];
      await db.query(`UPDATE practice_scenarios SET title = $2 WHERE id = $1`, [scenarioId, title]);
      await audit(db, { actorId: principal.personId, action: "practice.library.publish", targetType: "scenario", targetId: scenarioId, details: { version: v } });
      return { scenarioId, versionId: row.id, version: v };
    },
  },
  "library.setActive": { auth: "staff", perm: "practice.library", async run({ db, principal, body }) { await db.query(`UPDATE practice_scenarios SET active = $2 WHERE id = $1`, [body.scenarioId, !!body.active]); await audit(db, { actorId: principal.personId, action: "practice.library.active", targetType: "scenario", targetId: body.scenarioId, details: { active: !!body.active } }); return {}; } },

  /* ---------------- operations ---------------- */
  "ops.health": {
    auth: "staff", perm: "ops.health", write: false,
    async run({ db }) {
      // With the check-ins, pulls and acks that were answered without the database (lib/quiet.mjs).
      const rows = (await db.query(`SELECT component, last_success_at, last_attempt_at, last_error_at, last_error, details FROM integration_status ORDER BY component`)).rows;
      const seen = await beats();
      const components = [...rows.map((r) => withBeat(r, r.component, seen[r.component])),
        ...Object.keys(seen).filter((c) => !rows.some((r) => r.component === c)).map((c) => withBeat(null, c, seen[c]))]
        .map(({ cursor, ...r }) => r).sort((a, b) => (a.component < b.component ? -1 : a.component > b.component ? 1 : 0));
      const queue = (await db.query(`SELECT status, COUNT(*)::int AS n FROM outbound_messages GROUP BY status`)).rows;
      const bounced = (await db.query(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE delivery_status = 'bounced'`)).rows[0].n;
      const stalled = (await db.query(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE status = 'queued' AND not_before < NOW() - INTERVAL '30 minutes'`)).rows[0].n;
      const sync = laidOver((await db.query(`SELECT consumer, topic, acked_seq, acked_at, last_pull_at, last_errors FROM sync_cursors ORDER BY consumer, topic`)).rows,
        await noteOf("pull/workbook-sync"), await noteOf("ack/workbook-sync"));
      const backlog = (await db.query(`SELECT topic, MAX(seq) AS latest FROM sync_outbox GROUP BY topic`)).rows;
      const inbound = (await db.query(`SELECT status, COUNT(*)::int AS n FROM inbound_messages GROUP BY status`)).rows;
      const pendingCommands = (await db.query(`SELECT COUNT(*)::int AS n FROM pending_commands WHERE confirmed_at IS NULL AND expires_at > NOW()`)).rows[0].n;
      // The build stamp beside the database's own record of what it has applied
      // (lib/db.mjs › appliedMigrationNumbers): the migration level this build carries,
      // the level the database has applied, and any the database is still behind on —
      // a publish whose migrations have not run is only partly applied.
      const migFiles = migrationFiles();
      const migNum = (name) => parseInt(name, 10) || 0;
      const appliedNums = await appliedMigrationNumbers(db);
      const migrations = {
        inBuild: migFiles.reduce((top, m) => Math.max(top, migNum(m.name)), 0),
        applied: [...appliedNums].reduce((top, n) => Math.max(top, n), 0),
        behind: migFiles.filter((m) => !appliedNums.has(migNum(m.name))).map((m) => m.name),
      };
      return { build: BUILD_INFO, migrations, components, queue, bounced, stalled, sync, backlog, inbound, pendingCommands, drive: await driveBacklog(db), missingConfig: allMissing(), mail: await sendingMode(db),
        resources: await freshness(db).then((f) => ({ status: f.status, fetchedAt: f.snapshot ? f.snapshot.fetched_at : null, count: f.snapshot ? f.snapshot.item_count : 0, maxAgeDays: f.maxAgeDays })),
        env: { mode: config().mode, intakeEnv: config().intakeEnabledEnv, sendingEnv: config().sendingEnabledEnv, scheduler: config().schedulerEnabled, hourlySync: config().hourlySync, transport: config().mailTransport } };
    },
  },
  /* Who has been calling the timer and service doors (lib/caller-log.mjs). The owner only:
   * the cap is master-only and, unlike the other master-only caps, a confirmed SPILL Admin
   * label does not carry it (lib/roles.mjs) — checked again here. Reads Blobs, no database. */
  "ops.callers": {
    auth: "staff", perm: "ops.callers", write: false,
    async run({ principal }) {
      if (!principal.master) throw new SpillError("perm.denied", "master accounts only", { status: 403 });
      /* The database-awake guard's standing rides along (lib/db-awake-guard.mjs):
       * episodes in the last hour and every breach, so a refused caller is visible
       * here — the owner's alert path for callers — beside its Caller Log rows. */
      return { callers: await callerRows(), guard: await guardStatus() };
    },
  },
  /* Uploads that failed to reach Google Drive five times: offer them to Workbook Sync again. */
  "ops.drive.retry": {
    auth: "staff", perm: "ops.sync",
    async run({ db, principal }) {
      const r = await driveRetry(db);
      await audit(db, { actorId: principal.personId, action: "ops.drive_retry", details: { count: r.retried } });
      return r;
    },
  },
  "ops.queue": {
    auth: "staff", perm: "ops.queue", write: false,
    async run({ db, body }) {
      const id = body.id ? mailId(body.id) : null;
      if (id) {
        // The number people cite (OM-0142) finds the email too: it resolves to the email's own
        // ID, which stays the key. The answer names the ID as it was quoted.
        let pk = id;
        if (!(await db.query(`SELECT 1 FROM outbound_messages WHERE id = $1`, [pk])).rows.length) {
          const byNumber = (await db.query(`SELECT id FROM outbound_messages WHERE display_id = $1`, [id])).rows[0];
          if (byNumber) pk = byNumber.id;
        }
        return { messages: await queueRows(db, { ids: [pk] }), id };
      }
      const status = QUEUE_STATUSES.includes(body.status) ? body.status : null;
      if (status) return { messages: await queueRows(db, { status }), id };
      // No ID and no status: the three folds, each with how many it holds in all.
      const n = Object.fromEntries((await db.query(`SELECT status, count(*)::int AS n FROM outbound_messages GROUP BY status`)).rows.map((x) => [x.status, x.n]));
      const counts = Object.fromEntries(QUEUE_BUCKETS.map((b) => [b.id, b.statuses.reduce((a, st) => a + (n[st] || 0), 0)]));
      const messages = (await Promise.all(QUEUE_BUCKETS.map((b) => queueRows(db, b)))).flat();
      /* The send pace's state rides along (lib/mail/cadence.mjs): when the next batch goes and how
       * much mail waits on it, for the countdown above the folds. */
      return { messages, counts, id, send: await queueSendState(db) };
    },
  },
  /* Each action on the mail queue answers with the rows it changed, so the screen redraws those rows alone (the owner,
   * 11 October 2026: "cancel or send without it having to refresh the entire thing"). */
  "ops.mail.retry": { auth: "staff", perm: "ops.queue", async run({ db, principal, body }) { await retryFailed(db, body.id, principal.personId); return { messages: await queueRows(db, { ids: [body.id] }) }; } },
  /* `ids`: Send All, every listed email still queued (sendNowMany) — held mail is not released here; held.release is the one release path (workflow review S2). `id`: one queued email. */
  "ops.mail.sendNow": {
    auth: "staff", perm: "ops.queue",
    async run({ db, principal, body }) {
      if (Array.isArray(body.ids)) { const list = mailIds(body.ids); const r = await sendNowMany(db, list, principal.personId); return { ...r, messages: await queueRows(db, { ids: list }) }; }
      return { ...(await sendNow(db, body.id, principal.personId)), messages: await queueRows(db, { ids: [body.id] }) };
    },
  },
  /* No ops.mail.release (the combine, 3 December 2026): held mail is released only through held.release,
   * the scoped path the Held view uses — this was the queue's second road into the same releaseHeld(). */
  /* Send Now (Nicholas, 3 December 2026): every email waiting on the send pace goes at once —
   * flushQueue opens the batch window for the mail that is due (audit fix F-04, 4 December 2026:
   * mail scheduled for later keeps its time); the transport's claim does the sending. */
  "ops.mail.flush": { auth: "staff", perm: "ops.queue", async run({ db, principal }) { return { ...(await flushQueue(db, principal.personId)), send: await queueSendState(db) }; } },
  /* The send pace's locked setting (lib/mail/cadence.mjs): read by anyone with the mail settings
   * capability; a change is the owner's, directly or by approving a request. */
  "ops.mailCadence": { auth: "staff", perm: "settings.mail", write: false, async run({ db, principal }) { return { cadence: await cadenceState(db, principal) }; } },
  "ops.mailCadence.request": { auth: "staff", perm: "settings.mail", async run({ db, principal, body, session }) { refuseIfBackup(session); return { cadence: await requestCadence(db, principal, body) }; } },
  "ops.mailCadence.decide": { auth: "staff", perm: "settings.mail", async run({ db, principal, body, session }) { refuseIfBackup(session); return { cadence: await decideCadenceRequest(db, principal, body) }; } },
  "ops.mailCadence.set": { auth: "staff", perm: "settings.mail", async run({ db, principal, body, session }) { refuseIfBackup(session); return { cadence: await setCadence(db, principal, body) }; } },
  "ops.mailCadence.withdraw": { auth: "staff", perm: "settings.mail", async run({ db, principal, session }) { refuseIfBackup(session); return { cadence: await withdrawCadenceRequest(db, principal) }; } },
  /* `ids`: Cancel All, every listed email that can still be stopped, final responses skipped (cancelMany) — held mail is not cancelled here; held.discard is its path (workflow review S2). */
  "ops.mail.cancel": {
    auth: "staff", perm: "ops.queue",
    async run({ db, principal, body }) {
      if (Array.isArray(body.ids)) { const list = mailIds(body.ids); const r = await cancelMany(db, list, principal.personId); return { ...r, messages: await queueRows(db, { ids: list }) }; }
      await cancelMessage(db, body.id, principal.personId);
      return { messages: await queueRows(db, { ids: [body.id] }) };
    },
  },
  "ops.mail.reconcile": { auth: "staff", perm: "ops.queue", async run({ db, principal, body }) { return { ...(await reconcile(db, { id: body.id, found: !!body.found, actorId: principal.personId })), messages: await queueRows(db, { ids: [body.id] }) }; } },
  /* An email's ID clicked on the mail queue: the email drawn as it arrives, or arrived, private links as placeholders
   * (the owner, 11 October 2026: "click on the email ID to be shown a preview"). An email about a SPILL can carry what
   * was written (a final response carries the responses), and Operations sees no SPILL's content: those open only for
   * someone who may read SPILLs (case.read). A testing-mode copy is a copy of any email, so it is treated the same. */
  "ops.mail.view": {
    auth: "staff", perm: "ops.queue", write: false,
    async run({ db, principal, body }) {
      const msg = (await db.query(`SELECT m.*, ${ABOUT_SPILL} AS about_spill FROM outbound_messages m WHERE m.id = $1`, [mailId(body.id)])).rows[0];
      if (!msg) throw new SpillError("not_found", "unknown email");
      if (msg.about_spill && !principal.has("case.read")) {
        throw new SpillError("mail.case_content", "an email about a SPILL opens only for someone who may read SPILLs", { status: 403 });
      }
      try { return { preview: await viewMessage(db, msg) }; }
      catch (e) {
        if (e instanceof SpillError) throw e;
        console.error("ops.mail.view:", msg.id, errTag(e));
        throw new SpillError("mail.unviewable", "this email can't be drawn");
      }
    },
  },

  /* Stored one-off emails (lib/mail/oneoff.mjs; the owner, 12 November 2026): wording saved
   * under a name from a confirm popup, offered back as a starting point for later sends of
   * the same template. The one-off module checks the send permission of the template's
   * context — the same permission that governs sending that email — so these actions take
   * no capability of their own and widen nothing. Stored one-offs are not templates and are
   * never sent automatically; since the combine of 3 December 2026 they live in the email
   * content, listed under their template in Email Templates, where their wording is edited
   * through the editor like any other saved wording. */
  "mail.oneoffs.list": { auth: "staff", perm: "portal.access", write: false, async run({ db, principal, body }) { return { oneoffs: await listOneOffs(db, principal, String(body.template || "")) }; } },
  "mail.oneoffs.save": { auth: "staff", perm: "portal.access", async run({ db, principal, body }) { const id = await saveOneOff(db, principal, { templateKey: String(body.template || ""), kind: String(body.kind || ""), name: body.name, subject: body.subject, body: body.body, storedId: typeof body.storedId === "string" ? body.storedId : null }); return { id }; } },
  "mail.oneoffs.delete": { auth: "staff", perm: "portal.access", async run({ db, principal, body }) { await deleteOneOff(db, principal, String(body.id || "")); return {}; } },

  /* Write an Email (lib/mail/custom.mjs; the owner, 23 November 2026): an email written from
   * scratch and sent to an audience the site already addresses. Sending sends it once, as
   * written — it creates no template (the combine, 3 December 2026: Email Templates is the
   * only place template wording is written). Saving it as a template is the separate
   * mail.custom.saveTemplate press, which publishes it into the email content through the
   * editor's own path — where it lives with the shipped templates, editable in the editor
   * and reusable here. The module checks the send permission of the chosen audience, so
   * these actions take no capability of their own and widen nothing. The send is shown
   * first and can be held, like the other group sends. */
  "mail.custom.data": { auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) { return { audiences: await customAudiences(db, principal, { testing: await testingOn(db) }), templates: await customTemplates(db) }; } },
  "mail.custom.send": { auth: "staff", perm: "portal.access", previewMail: true, holdMail: true, bulkSend: true,
    async run({ db, principal, body, session }) { refuseIfBackup(session); return sendCustom(db, principal, body, { testing: await testingOn(db) }); } },
  "mail.custom.saveTemplate": { auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) { return saveCustomTemplate(db, principal, body); } },

  "ops.settings": {
    auth: "staff", perm: SETTINGS_PERMS, write: false,
    async run({ db, principal }) {
      /* The settings' names and descriptions are website text now (settings.mjs › allSettingWords):
       * resolved from the published content, so what this list shows is what the editor holds. */
      const words = allSettingWords((await content.head(db, "site")).data);
      const rows = (await db.query(`SELECT s.key, s.value, s.version, s.updated_at, p.name AS updated_by FROM settings s LEFT JOIN people p ON p.id = s.updated_by ORDER BY s.key`)).rows;
      const policies = (await db.query(`SELECT d.*, p.name AS created_by_name FROM deadline_policies d LEFT JOIN people p ON p.id = d.created_by ORDER BY version DESC`)).rows;
      /* The Leadership Applications lifecycle settings are screen-marked — they save only through
       * advancement.settings.save — so they never join the settings list above. The Leadership
       * Applications wizard reads them from here instead: the lifecycle values with the defaults
       * filled in, and each row's saved version, for a principal who may change them. */
      const guidedSettings = [];
      if (principal.has("advancement.configure")) {
        const keys = LEADERSHIP_POSITIONS.flatMap((p) => [`advancement.${p}.enabled`, `advancement.${p}.window`, `advancement.${p}.eligibility`]);
        const versions = Object.fromEntries((await db.query(`SELECT key, version FROM settings WHERE key = ANY($1)`, [keys])).rows.map((r) => [r.key, r.version]));
        for (const position of LEADERSHIP_POSITIONS) {
          const lc = await advancementLifecycle(db, position);
          for (const part of ["enabled", "window", "eligibility"]) {
            const key = `advancement.${position}.${part}`;
            guidedSettings.push({ key, value: lc[part], version: versions[key] || 0, label: words[key].label, desc: words[key].desc || "", perm: "advancement.configure", editable: true });
          }
        }
      }
      return {
        settings: rows.filter((r) => SETTING_RULES[r.key] && !SETTING_RULES[r.key].screen)
          .map((r) => ({ ...r, label: words[r.key].label, desc: words[r.key].desc || "", perm: SETTING_RULES[r.key].perm, editable: principal.has(SETTING_RULES[r.key].perm) })),
        guidedSettings,
        policies, canEditPolicies: principal.has("settings.deadlines"),
        env: { intake: config().intakeEnabledEnv, sending: config().sendingEnabledEnv },
      };
    },
  },
  /* Search All Text's settings corpus (lib/settings-find.mjs): the label and description of every
   * setting the caller may open, generated from SETTING_RULES at request time. Read-only pointers —
   * the find screen opens the setting on its own surface and never changes one. The screen itself
   * needs content.edit, which is this action's gate; which settings it returns is decided per
   * setting by the surface rule in settings-find.mjs. */
  "ops.settings.index": {
    auth: "staff", perm: "content.edit", write: false,
    async run({ db, principal }) {
      return { settings: settingsTextsFor(principal, allSettingWords((await content.head(db, "site")).data)) };
    },
  },
  "ops.setting.save": {
    auth: "staff", perm: SETTINGS_PERMS,
    async run({ db, principal, body, session }) {
      refuseIfBackup(session);
      return { version: await saveSetting(db, principal, body.key, body.value, body.version) };
    },
  },
  /* A guided change (Operations › Settings): several settings, all or nothing. */
  "ops.settings.apply": {
    auth: "staff", perm: SETTINGS_PERMS,
    async run({ db, principal, body, session }) {
      refuseIfBackup(session);
      const changes = Array.isArray(body.changes) ? body.changes : [];
      if (!changes.length || changes.length > 12) throw new SpillError("request.invalid", "changes");
      if (new Set(changes.map((c) => c && c.key)).size !== changes.length) throw new SpillError("request.invalid", "a setting appears twice");
      const versions = {};
      for (const c of changes) versions[c.key] = await saveSetting(db, principal, c.key, c.value, c.version, "wizard");
      return { versions };
    },
  },
  /* Announcements (Operations › Settings › Announcements; site/shared/announcements.mjs): the whole list, saved
   * together, checked, versioned and audited. Until the first save the three defaults are the list. */
  "ops.announcements": {
    auth: "staff", perm: "settings.intake", write: false,
    async run({ db }) { return { ...(await announcementList(db)), onBreak: (await getSetting(db, "intake.break", false)) === true }; },
  },
  "ops.announcements.save": {
    auth: "staff", perm: "settings.intake",
    async run({ db, principal, body }) {
      const why = annRefusals(body.list);
      if (why.length) throw new SpillError("request.invalid", why.slice(0, 3).join("; "));
      const v = await setSetting(db, "announcements", body.list, { actorId: principal.personId, reason: "Announcements changed", expectedVersion: body.version });
      await audit(db, { actorId: principal.personId, action: "settings.change", targetType: "setting", targetId: "announcements",
        details: { version: v, via: "announcements", count: body.list.length } });
      return { version: v };
    },
  },
  /* The AI Policy understanding check questions (Operations › Settings › AI Policy Check Questions;
   * site/shared/ai-check.mjs): the whole set, saved together, checked, versioned and audited. Until
   * the first save the owner's three questions are the set. An edit reaches the next person who
   * takes the check; passes and agreements already recorded stand. */
  "ops.aiCheck": {
    auth: "staff", perm: "settings.program", write: false,
    async run({ db }) { return await aiPolicy.checkSetting(db); },
  },
  "ops.aiCheck.save": {
    auth: "staff", perm: "settings.program",
    async run({ db, principal, body }) {
      const why = aiCheckRefusals(body.questions);
      if (why.length) throw new SpillError("request.invalid", why.slice(0, 3).join("; "));
      const v = await setSetting(db, "policy.ai_check", body.questions, { actorId: principal.personId, reason: "AI Policy check questions changed", expectedVersion: body.version });
      await audit(db, { actorId: principal.personId, action: "settings.change", targetType: "setting", targetId: "policy.ai_check",
        details: { version: v, via: "ai-policy-check", count: body.questions.length } });
      return { version: v };
    },
  },
  /* Supporter declines (Operations › Settings › Declines; domain/pauses.mjs › declineReport): this year's
   * decline totals and streaks. The counts live behind this read and nowhere else (the owner, 18 November
   * 2026: not on the Membership list or record, "to avoid shaming people by assigning them a visible
   * count"), so the read takes the record-management permission, applicants.manage — the same one that
   * clears a pause from a supporter's record. Read-only. */
  "ops.declines": {
    auth: "staff", perm: "applicants.manage", write: false,
    async run({ db }) { return await declineReport(db); },
  },
  /* New deadline policy version. Existing assignments keep the version they were given. */
  "ops.policy.create": {
    auth: "staff", perm: "settings.deadlines",
    async run({ db, principal, body }) {
      const n = (k, min, max) => { const v = Number(body[k]); if (!Number.isInteger(v) || v < min || v > max) throw new SpillError("request.invalid", `${k} out of range`); return v; };
      const vals = [n("decision_hours", 1, 168), n("standard_hours", 1, 336), n("overnight_hours", 1, 336), n("finals_hours", 1, 336), n("overnight_start", 0, 23), n("overnight_end", 0, 24)];
      const current = (await db.query(`SELECT version FROM settings WHERE key = 'deadlines.policy_version' FOR UPDATE`)).rows[0];
      if (body.makeCurrent && body.expectedVersion !== undefined && Number(body.expectedVersion) !== Number(current?.version || 0)) {
        throw new SpillError("version.conflict", "deadline policy changed since review", { status: 409 });
      }
      const next = Number((await db.query(`SELECT COALESCE(MAX(version),0) AS v FROM deadline_policies`)).rows[0].v) + 1;
      await db.query(`INSERT INTO deadline_policies (version, decision_hours, standard_hours, overnight_hours, finals_hours, overnight_start, overnight_end, time_zone, created_by, note)
                      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [next, ...vals, CAMPUS.timeZone, principal.personId, ""]);
      if (body.makeCurrent) await setSetting(db, "deadlines.policy_version", next, { actorId: principal.personId, reason: "new policy" });
      await audit(db, { actorId: principal.personId, action: "deadlines.policy_created", targetType: "policy", targetId: String(next), details: { current: !!body.makeCurrent } });
      return { version: next };
    },
  },
  "ops.sync.run": {
    auth: "staff", perm: "ops.sync", tx: false,
    async run({ body, principal }) {
      const only = Array.isArray(body.tasks) ? body.tasks.map(String) : null;
      if (only && only.includes("resources:force")) {
        let out;
        try { out = await tx((db) => syncCatalog(db)); } catch (e) { return { results: { resources: { error: e.code || e.message } } }; }
        return { results: { resources: out } };
      }
      // The homepage's training sessions, now rather than at the next hourly refresh.
      if (only && only.includes("training:force")) {
        if (missingFor("intranetSync").length) throw new SpillError("config.missing", "intranet not configured", { status: 503 });
        let out;
        try { out = await tx((db) => syncTraining(db)); } catch (e) { return { results: { training: { error: e.code || e.message } } }; }
        await purgeCdn();
        return { results: { training: out } };
      }
      // Every linked person's status and SSID, sent to the intranet again now (contract §5).
      if (only && only.includes("readiness:all")) {
        if (missingFor("intranetSync").length) throw new SpillError("config.missing", "intranet not configured", { status: 503 });
        const { queued } = await tx((db) => resendReadiness(db));
        let pushed = 0;
        try {
          for (let i = 0; i < 25; i++) { const r = await tx((db) => readinessWriteBack(db)); pushed += r.pushed || 0; if (!r.more) break; }
        } catch (e) {
          try { await tx((db) => markFailure(db, "intranet.readiness", e)); } catch { /* bookkeeping only */ }
          return { results: { readiness: { queued, pushed, error: e.code || e.message } } };
        }
        await tx((db) => audit(db, { actorId: principal.personId, action: "ops.sync_run", details: { tasks: ["readiness:all"], queued, pushed } }));
        return { results: { readiness: { queued, pushed } } };
      }
      // Copy All Photos: every photo Connect has for someone with SPILL access, copied again (photos.mjs › photoRecopy).
      // One pass a call, so slow links never run the request out of time; the page calls again with `photos:more`
      // while the answer says `more`, and the Connect sync carries on with anything left.
      if (only && (only.includes("photos:all") || only.includes("photos:more"))) {
        if (missingFor("intranetSync").length) throw new SpillError("config.missing", "intranet not configured", { status: 503 });
        const recopy = only.includes("photos:all");
        let photos;
        try { photos = await tx(async (db) => ({ ...(await TASKS.photos(db, { recopy })), held: await photosHeld(db) })); }
        catch (e) {
          try { await tx((db) => markFailure(db, "intranet.photos", e)); } catch { /* bookkeeping only */ }
          return { results: { photos: { error: e.code || e.message } } };
        }
        if (recopy) await tx((db) => audit(db, { actorId: principal.personId, action: "ops.sync_run", details: { tasks: ["photos:all"], queued: photos.queued, stored: photos.stored } }));
        return { results: { photos } };
      }
      // What the next run would do, now; the parts that queue mail only while the scheduler is on (worker.mjs › syncNow).
      const results = await syncNow({ only });
      // New training sessions show on the homepage straight away, as Refresh Training Sessions makes them.
      if (results.training && results.training.count) await purgeCdn();
      await tx((db) => audit(db, { actorId: principal.personId, action: "ops.sync_run", details: { tasks: only || "all" } }));
      return { results };
    },
  },
  "ops.roles": {
    auth: "staff", perm: ["roles.confirm", "roles.view"], write: false,
    async run({ db, principal }) {
      // Roles SPILL confirms now only (those with a confidential permission). Rows for another role, or a
      // retired one (Backup Response Coordinator, Leadership Reviewer, Identity Mapping Purge), stay as history.
      const rows = (await db.query(
        `SELECT rc.person_id, rc.role, rc.status, rc.observed_at, rc.decided_at, rc.note, p.name, p.email, d.name AS decided_by_name
           FROM role_confirmations rc JOIN people p ON p.id = rc.person_id LEFT JOIN people d ON d.id = rc.decided_by
          WHERE rc.role = ANY($1)
          ORDER BY (rc.status = 'pending') DESC, rc.observed_at DESC`, [confirmationRoles(await capsByRoleNow(db))])).rows;
      // The Managing Director title's grant (roles.mjs › ADMIN_TITLE) has its own row under
      // ADMIN_TITLE_ROLE, opened by the sync for the one designee, so it lists here like the
      // label's — pending until a current SPILL Admin decides it.
      // Whether this viewer may decide each one (roles.mjs › mayConfirm): never their own.
      return { confirmations: rows.map((x) => ({ ...x, canDecide: x.status === "pending" && x.person_id !== principal.personId && mayConfirm(principal, x.role) })) };
    },
  },
  "ops.roles.decide": {
    auth: "staff", perm: "roles.confirm",
    async run({ db, principal, body, session }) {
      refuseIfBackup(session);
      const role = String(body.role || "");
      if (!confirmationRoles(await capsByRoleNow(db)).includes(role)) throw new SpillError("request.invalid", "not a role SPILL confirms");
      if (!mayConfirm(principal, role)) throw new SpillError("perm.denied",
        role === ADMIN_ROLE ? "only a master admin can confirm SPILL Admin"
        : role === ADMIN_TITLE_ROLE ? "only a current SPILL Admin can confirm the Managing Director title's Admin grant"
        : "only a confirmed Associate Director, or a master admin, can confirm a role", { status: 403 });
      const personId = canonicalUuid(body.personId);
      if (personId === principal.personId) throw new SpillError("perm.denied", "you cannot confirm your own role", { status: 403 });
      const decision = body.decision === "confirm" ? "confirmed" : body.decision === "decline" ? "declined" : null;
      if (!decision) throw new SpillError("request.invalid", "decision");
      // SPILL Admin: no more than ADMIN_LIMIT at a time. Every row for it is locked, so two Admins confirming
      // at once can't make a third.
      if (role === ADMIN_ROLE && decision === "confirmed") {
        const rows = (await db.query(`SELECT person_id, status FROM role_confirmations WHERE role = $1 FOR UPDATE`, [ADMIN_ROLE])).rows;
        if (rows.filter((x) => x.status === "confirmed").length >= ADMIN_LIMIT) throw new SpillError("admin.limit", "two people are already SPILL Admins");
      }
      // SPILL Admin by the Managing Director title: only the one designee can hold it confirmed at
      // a time (ADMIN_TITLE_LIMIT). The same locking, for the same reason.
      if (role === ADMIN_TITLE_ROLE && decision === "confirmed") {
        const rows = (await db.query(`SELECT person_id, status FROM role_confirmations WHERE role = $1 FOR UPDATE`, [ADMIN_TITLE_ROLE])).rows;
        if (rows.filter((x) => x.status === "confirmed").length >= ADMIN_TITLE_LIMIT) throw new SpillError("admin.limit", "one person already holds SPILL Admin by the Managing Director title");
      }
      // person_id <> decided_by again in the database, so no spelling of an id can confirm its own row.
      const r = await db.query(`UPDATE role_confirmations SET status = $3, decided_by = $4, decided_at = NOW() WHERE person_id = $1 AND role = $2 AND status = 'pending' AND person_id <> $4 RETURNING person_id`,
        [personId, role, decision, principal.personId]);
      if (!r.rows.length) throw new SpillError("request.invalid", "not pending");
      await audit(db, { actorId: principal.personId, action: `role.${decision}`, targetType: "person", targetId: r.rows[0].person_id, details: { role } });
      await syncTouch(db, "membership_report", personId);
      return {};
    },
  },
  /* What each role can do: roles.mjs plus a master admin's adjustments (netlify/lib/permissions.mjs).
   * Anyone who can see role confirmations can read it; only a master admin can change it. */
  "ops.permissions": {
    auth: "staff", perm: ["roles.permissions", "roles.view", "roles.confirm"], write: false,
    async run({ db, principal }) {
      const row = (await db.query(`SELECT value, version, updated_at FROM settings WHERE key = $1`, [PERMISSIONS_KEY])).rows[0];
      const overrides = cleanOverrides(row ? row.value : null);
      const eff = effectiveCapabilities(overrides);
      const confirmable = confirmableRoles(eff);
      // Who holds each role now (active accounts), and how many of them still wait for confirmation in it.
      const people = (await db.query(
        `SELECT p.intranet_roles, COALESCE(array_agg(rc.role) FILTER (WHERE rc.status = 'confirmed'), '{}') AS confirmed
           FROM people p LEFT JOIN role_confirmations rc ON rc.person_id = p.id
          WHERE p.intranet_active AND NOT p.removed_from_spill AND p.account_kind <> 'master'
          GROUP BY p.id`)).rows;
      const holders = Object.fromEntries(ROLES.map((r) => [r, 0]));
      const waiting = Object.fromEntries(ROLES.map((r) => [r, 0]));
      for (const p of people) {
        for (const r of rolesFromLabels(p.intranet_roles)) {
          holders[r] += 1;
          if (confirmable.includes(r) && !p.confirmed.includes(r)) waiting[r] += 1;
        }
      }
      const history = (await db.query(
        `SELECT h.version, h.updated_at, h.reason, p.name AS updated_by FROM settings_history h LEFT JOIN people p ON p.id = h.updated_by
          WHERE h.key = $1 ORDER BY h.version DESC LIMIT 10`, [PERMISSIONS_KEY])).rows;
      const lock = (role, cap) => {
        const def = CAPABILITIES[role].includes(cap);
        const on = eff[role].includes(cap);
        if (def !== on) return null;   // undoing an adjustment is always allowed
        return on ? removeRefusal(role, cap) : addRefusal(role, cap);
      };
      return {
        version: row ? Number(row.version) : 0, overrides, canEdit: principal.has("roles.permissions"), groups: catalog(), history,
        // For Find a permission problem: each role's label on the intranet, spelled as the intranet holds it,
        // and the roles this viewer can confirm someone in.
        labelFor: LABEL_FOR_ROLE, youConfirm: confirmable.filter((r) => mayConfirm(principal, r)),
        roles: ROLES.map((role) => ({
          role, confirmable: confirmable.includes(role), holders: holders[role], waiting: waiting[role],
          defaults: CAPABILITIES[role], effective: eff[role],
          // What a supporter gains once activated with an Active year (roles.mjs › buildPrincipal), not from the role alone.
          live: role === "supporter" ? LIVE_SUPPORTER_CAPS : [],
          locks: Object.fromEntries(catalog().flatMap((g) => g.caps).map(({ cap }) => [cap, lock(role, cap)]).filter(([, why]) => why)),
        })),
      };
    },
  },
  "ops.permissions.save": {
    auth: "staff", perm: "roles.permissions",
    async run({ db, principal, body, session }) {
      refuseIfBackup(session);
      const value = assertValid(body.value);
      const v = await setSetting(db, PERMISSIONS_KEY, value, { actorId: principal.personId, expectedVersion: body.version });
      await listConfirmable(db, effectiveCapabilities(value));
      await audit(db, { actorId: principal.personId, action: "permissions.change", targetType: "setting", targetId: PERMISSIONS_KEY,
        details: { version: v, roles: Object.keys(value) } });
      await queueFormSummaries(db);
      return { version: v, overrides: value };
    },
  },
  /* Find a permission problem (netlify/lib/access.mjs): look someone up and see why they can or can't do
   * something, see who can do one thing, and see what the server has refused lately. Read-only, for
   * anyone who can read the permissions table; nothing here touches a SPILL or a SPILLer. */
  "ops.permissions.find": {
    auth: "staff", perm: ["roles.permissions", "roles.view", "roles.confirm"], write: false,
    async run({ db, body }) { return { people: await findPeople(db, body.q) }; },
  },
  "ops.permissions.person": {
    auth: "staff", perm: ["roles.permissions", "roles.view", "roles.confirm"], write: false,
    async run({ db, body }) {
      const access = await loadAccess(db, { personId: personUuid(body.personId) });
      if (!access.people.length) throw new SpillError("not_found", "no such person", { status: 404 });
      return { explanation: explain(access.people[0], access) };
    },
  },
  "ops.permissions.who": {
    auth: "staff", perm: ["roles.permissions", "roles.view", "roles.confirm"], write: false,
    async run({ db, body }) {
      const cap = String(body.cap || "");
      if (!ALL_CAPABILITIES.includes(cap)) throw new SpillError("request.invalid", "unknown permission");
      return whoCan(cap, await loadAccess(db));
    },
  },
  "ops.permissions.refusals": {
    auth: "staff", perm: ["roles.permissions", "roles.view", "roles.confirm"], write: false,
    async run({ db }) { return { refusals: await recentRefusals(db), days: REFUSAL_DAYS }; },
  },
  /* Operations › Sign-ins: the portal's sign-in log, when each person last signed in, and banned addresses
   * (netlify/lib/signins.mjs). Staff sign-ins only; nothing here is ever about a SPILLer. */
  "ops.signins": {
    auth: "staff", perm: "ops.signins", write: false,
    async run({ db, body, ip, principal }) {
      const addresses = !!principal.admin;
      if (!addresses && body.ip) throw new SpillError("perm.denied", "only an Admin can filter network addresses", { status: 403 });
      const personId = /^[0-9a-f-]{36}$/.test(String(body.personId || "")) ? body.personId : null;
      const [log, people, bans] = await Promise.all([
        signinLog(db, { personId, ip: body.ip, outcome: body.outcome, before: body.before, limit: 200 }),
        lastSignins(db, { includeFixtures: await testingOn(db) }),
        addresses ? listBans(db) : []]);
      const without = (row, key) => Object.fromEntries(Object.entries(row).filter(([name]) => name !== key));
      return { log: addresses ? log : log.map(row => without(row, "ip")),
        people: addresses ? people : people.map(row => without(row, "last_ip")),
        ...(addresses ? { bans, yourIp: ip || "" } : {}), addresses, keptDays: SIGNIN_LOG_DAYS };
    },
  },
  "ops.ban.add": {
    auth: "staff", perm: "ops.ban",
    async run({ db, principal, body, ip }) { if (!principal.admin) throw new SpillError("perm.denied", "only an Admin can ban network addresses", { status: 403 }); return await addBan(db, principal, { pattern: body.pattern, ownIp: ip }); },
  },
  "ops.ban.lift": {
    auth: "staff", perm: "ops.ban",
    async run({ db, principal, body }) { if (!principal.admin) throw new SpillError("perm.denied", "only an Admin can lift network bans", { status: 403 }); return await liftBan(db, principal, body.id); },
  },
  // Operations › Email Opens (lib/mail/opens.mjs): how often each kind of email is opened, never by whom. Admins only.
  "ops.opens": {
    auth: "staff", perm: "mail.opens", write: false,
    async run({ db, body }) { return await openFigures(db, { days: Number(body.days) || 30, template: String(body.template || "") }); },
  },
  // Operations > Service Metrics (lib/domain/metrics.mjs): aggregate service totals, never case content. Admins only.
  "ops.metrics": {
    auth: "staff", perm: "ops.metrics", write: false,
    async run({ db }) { return await serviceMetrics(db); },
  },
  // Operations › Test Accounts (lib/test-accounts.mjs): three Student Supporters for live testing, Admins only.
  "ops.testAccounts": {
    auth: "staff", perm: "testing.accounts", write: false,
    async run({ db }) { return { accounts: await listTestAccounts(db) }; },
  },
  "ops.testAccounts.password": {
    auth: "staff", perm: "testing.accounts",
    async run({ db, principal, body }) { return await setTestPassword(db, principal, body.slot, body.password); },
  },
  "ops.testAccounts.switch": {
    auth: "staff", perm: "testing.accounts",
    async run({ db, principal, body }) { return await switchTestAccount(db, principal, body.slot, body.on === true); },
  },
  // Act as a test account: a full session as the account (not the read-only View As), on the same
  // pattern as testing.actAs for a fictional person — this session replaces the admin's, the new one
  // remembers who opened it, and testing.return brings the admin back.
  "ops.testAccounts.actAs": {
    auth: "staff", perm: "testing.accounts",
    async run({ db, principal, req, body, session, setCookie }) {
      refuseIfBackup(session);
      const r = await startActAs(db, principal, { slot: body.slot ?? null, personId: body.personId || null, session });
      await endStaffSession(db, readCookie(req, STAFF_COOKIE));
      setCookie(cookie(STAFF_COOKIE, r.session.token, { maxAge: r.session.maxAge, sameSite: "Strict" }));
      return { name: r.name };
    },
  },
  /* The Activity Log. Every row carries is_test so test activity never reads as the real
   * thing (the owner, 6 December 2026): the flag the writer recorded (migration 096), or —
   * for rows written before the flag existed — the same answer derived here from the actor,
   * the record the row names, and the Development Mode history in settings_history, which
   * holds every testing.enabled change with its time. */
  "ops.audit": {
    auth: "staff", perm: "ops.audit", write: false,
    async run({ db, body, principal }) {
      const page = Math.max(1, Number(body.page) || 1);
      const result = { rows: (await db.query(
        `SELECT a.id, a.at, a.action, a.target_type, a.target_id, a.outcome, a.details, a.actor_kind, p.name AS actor,
           (a.is_test
            OR COALESCE(p.account_kind IN ('test', 'fixture'), FALSE)
            OR COALESCE(tp.account_kind IN ('test', 'fixture'), FALSE)
            OR COALESCE(tc.is_test, FALSE) OR COALESCE(ta.is_test, FALSE)
            OR COALESCE(tom.is_test, FALSE) OR COALESCE(tff.is_test, FALSE)
            OR a.target_type IN ('test_account', 'practice')
            OR a.action LIKE 'testing.%' OR a.action LIKE 'test_account.%' OR a.action LIKE 'practice.%'
            OR COALESCE(dm.on, FALSE)) AS is_test
           FROM audit_log a
           LEFT JOIN people p ON p.id = a.actor_id
           LEFT JOIN people tp ON a.target_type = 'person' AND tp.id::text = a.target_id
           LEFT JOIN cases tc ON a.target_type = 'case' AND (tc.id::text = a.target_id OR tc.spill_id = a.target_id)
           LEFT JOIN applicants ta ON a.target_type = 'applicant' AND ta.id::text = a.target_id
           LEFT JOIN outbound_messages tom ON a.target_type = 'outbound' AND tom.id = a.target_id
           LEFT JOIN form_files tff ON a.target_type = 'form_file' AND tff.id::text = a.target_id
           LEFT JOIN LATERAL (SELECT (h.value = 'true'::jsonb) AS "on" FROM settings_history h
             WHERE h.key = 'testing.enabled' AND h.updated_at <= a.at
             ORDER BY h.updated_at DESC, h.version DESC LIMIT 1) dm ON TRUE
           ORDER BY a.id DESC LIMIT 100 OFFSET $1`, [(page - 1) * 100])).rows };
      if (!principal.admin) result.rows = result.rows.map(row => row.target_type === "ip_ban" || /^ip\./.test(row.action) ? { ...row, details: {} } : row);
      return result;
    },
  },
};
