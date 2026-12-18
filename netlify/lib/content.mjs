/* Website, theme, email and form content: shared drafts, immutable published versions, rollback.
 *
 *   draft     one per scope, shared by every editor. Each changed key records who changed it and a
 *             digest of the published value it was based on. Saving a key whose base no longer
 *             matches the draft's current value is a conflict for THAT key only; other keys merge.
 *   save      (publishKeys, editor.save) a permitted Save publishes just its own keys at once: the published data
 *             with those keys, validated whole, as version N+1; other draft keys stay drafts (P S1, 24 Oct 2026).
 *             There is no whole-draft Publish step (removed 17 November 2026, the owner's ruling): a drafted
 *             key goes live when someone who may publish saves that key again, and leaves the draft by discard.
 *   rollback  publishes a NEW version whose data equals an old one. History is never rewritten.
 *
 * 21 November 2026 (the owner's ruling: changes go right to live): the draft above is no longer a
 * place changes wait. The editor.saveDraft action is removed and editor.save refuses anyone who
 * may not publish; saveDraft() remains only as the write a publishing Save makes inside its own
 * transaction (and the testimonial approval's), and publishKeys still takes keys live from it in
 * that same transaction. Drafts stored before the ruling stay in content_drafts, unread — the
 * editor no longer shows them, and nothing publishes them.
 *
 * Messages already queued or sent keep the versions they were rendered with (outbound rows and
 * final packages pin email/theme versions), so a later edit never rewrites a sent email.
 */

import crypto from "node:crypto";
import { queueFormSummaries } from "./domain/form-summary.mjs";
import { SpillError } from "./errors.mjs";
import { canonicalJson } from "./crypto.mjs";
import { validateContent, validationWords, resolveContent, defaults as registryDefaults, FIELD_BY_KEY, FIELDS, SCREENS, publicOnly, bundleOnly, internalOnly } from "../../site/shared/registry.mjs";
import { OPERATIONS_TABS, OPERATIONS_CAPS } from "../../site/shared/operations.mjs";
import { VARIABLES, LINK_VARS, DATA_BLOCKS, BLOCK_TYPES, EMAIL_SHARED, EMAIL_SHARED_LIMITS } from "../../site/shared/email-templates.mjs";
import { cleanTokens, contrastProblems, TOKEN_KEYS, SURFACES, defaultTokens } from "../../site/shared/theme.mjs";
import { validateTemplate, effectiveTemplate, validateShared, validateLooks, customBase, cleanEmailData } from "../../site/shared/render-email.mjs";
import { isCustomTemplateKey } from "../../site/shared/email-templates.mjs";

/* The registry defaults, with the campus overlay applied (multi-campus Phase 1, W6): the value an
 * editor sees as a field’s default is the campus’s own starting value, not another campus’s. */
const REGISTRY_DEFAULTS = registryDefaults();
import { TEMPLATE_KEYS, TEMPLATES } from "../../site/shared/email-templates.mjs";
import { FORM_KEYS, DEFAULT_FORMS, validateFormDefinition, cleanFormDefinition } from "../../site/shared/forms.mjs";
import { LEADERSHIP_POSITIONS, validateLeadershipTemplate, effectiveLeadershipTemplate, cleanLeadershipTemplate } from "../../site/shared/leadership-templates.mjs";

export const SCOPES = ["site", "theme", "email", "forms", "leadership_apps"];

export const digest = (v) => crypto.createHash("sha256").update(canonicalJson(v === undefined ? null : v)).digest("hex").slice(0, 16);

export async function head(db, scope) {
  const r = await db.query(
    `SELECT h.version, v.data, v.created_at, v.created_by FROM content_heads h
       JOIN content_versions v ON v.scope = h.scope AND v.version = h.version WHERE h.scope = $1`, [scope]);
  if (!r.rows.length) return { version: 0, data: {} };
  return r.rows[0];
}

export async function versionData(db, scope, version) {
  const r = await db.query(`SELECT data FROM content_versions WHERE scope = $1 AND version = $2`, [scope, version]);
  if (!r.rows.length) throw new SpillError("not_found", "content version not found");
  return r.rows[0].data;
}

/* Everything a public page needs in one object. The content is filtered to public keys
 * (registry.mjs › isPublicKey): the published store holds every word, but the bundle is an
 * unauthenticated response, so the portal's internal words never travel in it. */
export async function publishedBundle(db) {
  const [site, theme] = await Promise.all([head(db, "site"), head(db, "theme")]);
  // When the words or colours last changed, for the pages' "updated" line (P S2, 25 October 2026).
  const times = [site.created_at, theme.created_at].filter(Boolean).map((d) => new Date(d).getTime());
  return { siteVersion: site.version, themeVersion: theme.version, content: bundleOnly(site.data), theme: theme.data,
    updatedAt: times.length ? new Date(Math.max(...times)).toISOString() : null };
}

/* The stamp of the site words portalContent serves: the published site head's version,
 * with a digest of the code's own half of the served set folded in. Every publish writes
 * version N+1 to its scope's head (publishKeys below), so the stamp moves whenever the
 * published words change. It is the site scope's stamp alone: the email templates travel
 * separately, on their own stamp (portalEmailContent below), so an email publish no
 * longer moves this one (the speed fix, 26 November 2026).
 *
 * The digest (30 November 2026): the served set is the published data resolved against
 * the registry's defaults (registry.mjs › resolveContent), so a code publish that adds a
 * word or changes a starting value changes the served set without moving the head's
 * version — on the version alone, a browser holding the older set was answered
 * "unchanged" and never received the new words (the testing-mode announcement rendered
 * empty in production, 29 November 2026). The digest covers the registry's internal
 * defaults and the operations map the reply also carries, the two code-level parts of
 * the reply; both are fixed for a running build, so the digest is worked out once. */
let codeWordsDigest = null;
function registryDigest() {
  if (!codeWordsDigest) codeWordsDigest = digest({ words: internalOnly(REGISTRY_DEFAULTS), tabs: OPERATIONS_TABS, caps: OPERATIONS_CAPS });
  return codeWordsDigest;
}
export function portalContentStamp(version, words = null) {
  return `${version}.${words ? digest({ words, tabs: OPERATIONS_TABS, caps: OPERATIONS_CAPS }) : registryDigest()}`;
}
export async function portalContentVersion(db) {
  const r = await db.query(`SELECT version FROM content_heads WHERE scope = 'site'`);
  return portalContentStamp(String(r.rows.length ? r.rows[0].version : 0));
}

/* The portal's internal words for a signed-in caller (the split, 15 November 2026): the
 * published site version resolved whole, internal keys only, plus the operations map the
 * portal shell draws its tabs from. Resolved, because the browser's registry no
 * longer carries the internal defaults to resolve against. The portal sends the stamp of
 * the copy it already holds (knownVersion); while the stamp still matches, the answer is
 * the stamp alone, not the whole set again (the speed fix, 25 November 2026). */
export async function portalContent(db, knownVersion = null) {
  const version = await portalContentVersion(db);
  if (knownVersion && knownVersion === version) return { unchanged: true, version };
  const site = await head(db, "site");
  const resolved = resolveContent(site.data);
  /* The staff-only error words (registry.mjs › isStaffErrorKey) are internal keys, so
   * internalOnly carries their defaults and published values here with the rest of the
   * internal words (exposure fix 2, completed 30 November 2026). This action answers staff
   * sessions only (actions/staff.mjs › portal.content), so they reach signed-in browsers
   * and no one else. */
  return { version, content: internalOnly(resolved), operations: { tabs: OPERATIONS_TABS, caps: OPERATIONS_CAPS } };
}

/* The stamp of the email template definitions: the published email head's version, on the
 * same publish-writes-N+1 rule, so it moves only when the email scope is published. */
export async function portalEmailVersion(db) {
  const r = await db.query(`SELECT version FROM content_heads WHERE scope = 'email'`);
  return String(r.rows.length ? r.rows[0].version : 0);
}

/* The email templates' definitions (the vocabulary the mail and operations screens label
 * with, and the email editor edits against), served on their own call since 26 November
 * 2026: nothing at boot needs them, so they travel only when a screen that uses them
 * first opens, and under their own stamp, asked for the same way as the site words. */
export async function portalEmailContent(db, knownVersion = null) {
  const version = await portalEmailVersion(db);
  if (knownVersion && knownVersion === version) return { unchanged: true, version };
  /* Custom templates (email-templates.mjs › CUSTOM TEMPLATES) live in the published email
   * content, so the portal's template list is the shipped ones plus every custom definition
   * the published version carries, shaped as a template: the editor, the mail preview and
   * the kind labels then treat them exactly like the shipped ones. */
  const email = await head(db, "email");
  const templates = { ...TEMPLATES };
  const templateKeys = [...TEMPLATE_KEYS];
  for (const [k, stored] of Object.entries((email.data && email.data.templates) || {})) {
    const base = customBase(k, stored);
    if (base) { templates[k] = { ...base, subject: stored.subject || "", preheader: stored.preheader || "", blocks: stored.blocks || [], footer: stored.footer || "" }; templateKeys.push(k); }
  }
  return { version, email: { templates, templateKeys, variables: VARIABLES, linkVars: LINK_VARS,
    dataBlocks: DATA_BLOCKS, blockTypes: BLOCK_TYPES, shared: EMAIL_SHARED, sharedLimits: EMAIL_SHARED_LIMITS } };
}

/* The editor's field definitions (the split, 15 November 2026): every field's definition and
 * the screens list, served to content editors only — the published files no longer carry
 * them. The server still validates every save itself; these are for drawing and labelling. */
export function editorDefinitions() {
  return { fields: FIELDS, screens: SCREENS };
}

/* The slice of the definitions a notes-only caller is served (actions/admin.mjs ›
 * editor.definitions): the editor's own words (every editor.* field — the words the on-page
 * layer labels itself and its Notes mode with) plus the one portal word its dialogs close
 * with. Nothing else: no field of the site's text, and no screens. A field definition is
 * code-level data, the same in the practice copy as live. */
export function notesDefinitions() {
  return { fields: FIELDS.filter((f) => f.key.startsWith("editor.") || f.key === "portal.close"), screens: [] };
}

/* The definitions in scopes, with a version stamp on each (the speed fix, 26 November
 * 2026). The whole set is 3.5 MB, and no one screen needs all of it: the Website tab
 * draws one screen of fields at a time, the other editor tabs need only the editor's own
 * words, the on-page layer needs its surface's screens, and only Search All Text reads
 * every field. So the action serves sets — "base" (the editor's own words and the screens
 * list), "screen:<id>" (base plus that screen's fields and the field-name-and-help fields
 * that label them), and "all" (everything, the old reply) — and each set carries a stamp
 * hashed from the set itself. The definitions are code-level data: the stamp moves only
 * when the code does, never when words are published (published values travel on
 * editor.state, not here), so a caller holding a set whose stamp still matches is
 * answered "unchanged" and keeps its copy, the way portal.content is answered. */
const defStamps = new Map();
let metaByTarget = null;
function stampedDefinitions(set, payload) {
  let held = defStamps.get(set);
  if (!held) {
    held = { version: crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 16), payload };
    defStamps.set(set, held);
  }
  return held;
}
function answerDefinitions(set, payload, knownVersion) {
  const { version } = stampedDefinitions(set, payload);
  if (knownVersion && knownVersion === version) return { unchanged: true, version, set };
  return { version, set, ...payload };
}
const baseDefinitionFields = () => FIELDS.filter((f) => f.key.startsWith("editor.") || f.key === "portal.close");

/* One definitions set for a content editor, or null when the set names nothing.
 * No set named is the whole set, as before the split. The "keys" set serves the on-page
 * layer: the named fields themselves (the words the page it opened on actually shows)
 * and each one's name-and-help fields, so the layer holds every definition its page
 * needs without any other screen's. Its stamp hashes the set it answers, so a different
 * page's key list is a different set with its own stamp. */
export function editorDefinitionsFor(set, knownVersion = null, keys = null) {
  if (!set || set === "all") return answerDefinitions("all", editorDefinitions(), knownVersion);
  if (set === "base") return answerDefinitions("base", { fields: baseDefinitionFields(), screens: SCREENS }, knownVersion);
  if (set === "keys") {
    if (!Array.isArray(keys) || !keys.length) return null;
    const wanted = [...new Set(keys.filter((k) => typeof k === "string"))].sort();
    if (!wanted.length) return null;
    const byKey = new Map();
    for (const f of baseDefinitionFields()) byKey.set(f.key, f);
    if (!metaByTarget) {
      // A field's name-and-help fields are the meta.* fields whose key is the field's own
      // key under "meta.", plus one last part (its .label, its .help, and their kin).
      metaByTarget = new Map();
      for (const m of FIELDS) {
        if (!m.key.startsWith("meta.")) continue;
        const target = m.key.slice("meta.".length, m.key.lastIndexOf("."));
        if (!metaByTarget.has(target)) metaByTarget.set(target, []);
        metaByTarget.get(target).push(m);
      }
    }
    for (const k of wanted) {
      const f = FIELD_BY_KEY[k];
      if (f) byKey.set(f.key, f);
      for (const m of metaByTarget.get(k) || []) byKey.set(m.key, m);
    }
    const payload = { fields: [...byKey.values()], screens: SCREENS };
    const stamp = crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 16);
    if (knownVersion && knownVersion === stamp) return { unchanged: true, version: stamp, set };
    return { version: stamp, set, ...payload };
  }
  if (set.startsWith("screen:")) {
    const id = set.slice("screen:".length);
    if (!SCREENS.some((s) => s.id === id)) return null;
    const byKey = new Map();
    for (const f of baseDefinitionFields()) byKey.set(f.key, f);
    for (const f of FIELDS) if (f.screen === id || f.key.startsWith(`meta.${id}.`)) byKey.set(f.key, f);
    return answerDefinitions(set, { fields: [...byKey.values()], screens: SCREENS }, knownVersion);
  }
  return null;
}

/* The Field Names and Help screen's search (the speed fixes, 2 December 2026). That screen is a
 * search over the name-and-help fields — 6,451 of them — and it draws at most 100 rows; serving
 * it the screen set's way meant its first opening downloaded all of them (the "screen:meta" set
 * measured 2,013,517 bytes) to filter them in the browser. The search now runs here instead: the
 * same fields, in the registry's order, tested the way the screen always tested them — the key,
 * the label or the default text contains the words, case aside — and the answer is the first 100
 * matches and the count of them all (a search reply measures some 30 KB). The screen's set is no
 * longer served to anyone: the editor skips it, and Search All Text's whole set ("all") is
 * untouched. */
export function metaSearchFields(q) {
  const needle = String(q || "").trim().toLowerCase();
  const all = FIELDS.filter((f) => f.screen === "meta");
  const hits = needle
    ? all.filter((f) => f.key.toLowerCase().includes(needle) || String(f.label || "").toLowerCase().includes(needle) || String(f.default).toLowerCase().includes(needle))
    : all;
  return { fields: hits.slice(0, 100), count: hits.length };
}

/* The notes slice, stamped the same way: a notes-only caller's set never changes with a
 * publish either, so their held copy is answered "unchanged" while the stamp matches. */
export function notesDefinitionsFor(knownVersion = null) {
  return answerDefinitions("notes", notesDefinitions(), knownVersion);
}

/* ---------- validation per scope ---------- */

/* The refusal and warning words (the editor.validate.* texts) come from the site's published
 * content: for the site scope, from the data under validation itself; for every other scope,
 * from the published site content, so an edited message is the one a publish is refused in. */
async function publishWords(db, scope, data) {
  if (scope === "site") return validationWords(data);
  return validationWords(resolveContent((await head(db, "site")).data));
}

export function validateScopeData(scope, data, words = validationWords(null)) {
  if (scope === "site") return validateContent(data);
  if (scope === "theme") {
    const problems = [];
    const tokens = data.tokens || {};
    /* A colour setting for a token or a part of the site that doesn't exist can never
     * take effect (cleanTokens reads only the tokens that exist): a stray, dropped with
     * a warning, never a refusal (the owner, 24 November 2026). The `data` here is
     * always a working copy on its way to being written or checked, so the version a
     * publish writes is the cleaned one. A bad value on a token that exists, and the
     * contrast pairs, still refuse. */
    for (const k of Object.keys(tokens)) if (!TOKEN_KEYS.includes(k)) {
      problems.push({ key: k, code: "content.warning", warning: true, detail: "unknown token",
        message: words("editor.validate.unknownToken", { key: k }) });
      delete tokens[k];
    }
    const cleaned = cleanTokens(tokens);
    for (const k of Object.keys(tokens)) if (TOKEN_KEYS.includes(k) && !(k in cleaned)) problems.push({ key: k, code: "content.invalid", detail: "invalid value",
      message: words("editor.validate.colourInvalid", { key: k }) });
    for (const [s, obj] of Object.entries(data.surfaces || {})) {
      if (!SURFACES.includes(s)) {
        problems.push({ key: `surfaces.${s}`, code: "content.warning", warning: true, detail: "unknown surface",
          message: words("editor.validate.unknownSurface", { surface: s }) });
        delete data.surfaces[s];
        continue;
      }
      const c = cleanTokens(obj);
      for (const k of Object.keys(obj || {})) {
        if (!TOKEN_KEYS.includes(k)) {
          problems.push({ key: `surfaces.${s}.${k}`, code: "content.warning", warning: true, detail: "unknown token",
            message: words("editor.validate.surfaceUnknownToken", { surface: s, key: k }) });
          delete obj[k];
        } else if (!(k in c)) problems.push({ key: `surfaces.${s}.${k}`, code: "content.invalid", detail: "invalid value",
          message: words("editor.validate.surfaceColourInvalid", { surface: s, key: k }) });
      }
    }
    for (const c of contrastProblems(data)) problems.push({ key: `contrast.${c.surface}`, code: "content.contrast", detail: `${c.pair}: ${c.ratio}:1, needs ${c.min}:1`,
      message: words("editor.validate.contrast", { place: c.surface === "all" ? words("editor.validate.contrastAll") : words("editor.validate.contrastSurface", { surface: c.surface }), pair: c.pair, ratio: c.ratio, min: c.min }) });
    return problems;
  }
  if (scope === "email") {
    const problems = [];
    /* Stray settings are dropped before the checks, with warnings (render-email.mjs ›
     * cleanEmailData): the version a publish writes is the cleaned one. */
    const cleanedEmail = cleanEmailData(data, words);
    if (cleanedEmail.data && typeof cleanedEmail.data === "object") {
      data.templates = cleanedEmail.data.templates; data.shared = cleanedEmail.data.shared; data.looks = cleanedEmail.data.looks;
    }
    problems.push(...cleanedEmail.warnings);
    for (const [k, tpl] of Object.entries((data && data.templates) || {})) {
      if (!TEMPLATE_KEYS.includes(k)) {
        /* A custom template: a whole definition stored under a custom_ key. Its definition
         * fields are checked here; its wording is checked by the one template validator,
         * against its own definition. Anything else under templates. doesn't exist. */
        const base = customBase(k, tpl);
        if (!base) { problems.push({ key: `email.${k}`, code: "content.invalid", detail: "unknown template",
          message: words("editor.validate.unknownTemplate", { key: k }) }); continue; }
        if (typeof tpl.label !== "string" || !tpl.label.trim() || tpl.label.length > 120) problems.push({ key: `email.${k}`, code: "content.invalid", detail: "custom template needs a name",
          message: words("editor.validate.customNeedsName", { key: k }) });
        if (tpl.description !== undefined && (typeof tpl.description !== "string" || tpl.description.length > 600)) problems.push({ key: `email.${k}`, code: "content.invalid", detail: "custom template description too long",
          message: words("editor.validate.customDescriptionTooLong", { name: base.label }) });
        if (!["submitter", "supporter", "trainee", "applicant", "staff"].includes(tpl.audience)) problems.push({ key: `email.${k}`, code: "content.invalid", detail: "custom template audience",
          message: words("editor.validate.customAudience", { name: base.label }) });
        problems.push(...validateTemplate(k, effectiveTemplate(k, data), data, words));
        continue;
      }
      problems.push(...validateTemplate(k, effectiveTemplate(k, data), data, words));
      if (tpl && typeof tpl !== "object") problems.push({ key: `email.${k}`, code: "content.invalid", detail: "template must be an object",
        message: words("editor.validate.templateShape", { name: TEMPLATES[k].label }) });
    }
    problems.push(...validateShared(data && data.shared, words));
    problems.push(...validateLooks(data && data.looks));
    /* Stored one-offs (lib/mail/oneoff.mjs) live in this same data since the combine of
     * 3 December 2026, under oneoffs.<templateKey>: a list of { id, name, kind, subject,
     * body, createdAt, updatedAt }. The text limits mirror ONEOFF_LIMITS there — the two
     * are kept in step by hand, as content.mjs must not import the mail module. */
    for (const [k, list] of Object.entries((data && data.oneoffs) || {})) {
      if (!TEMPLATE_KEYS.includes(k) || !Array.isArray(list)) { problems.push({ key: `email.oneoffs.${k}`, code: "content.invalid", detail: "unknown one-off list",
        message: `There's a list of saved one-off emails here that doesn't belong to an email ("${k}"). Remove it, then publish again.` }); continue; }
      for (const o of list) {
        const bad = !o || typeof o !== "object" || typeof o.id !== "string" || !o.id
          || typeof o.name !== "string" || !o.name.trim() || o.name.length > 80
          || typeof o.subject !== "string" || o.subject.length > 300
          || typeof o.body !== "string" || o.body.length > 20000;
        if (bad) problems.push({ key: `email.oneoffs.${k}`, code: "content.invalid", detail: "stored one-off out of shape",
          message: `A saved one-off email under the ${TEMPLATES[k].label} email isn't in the shape the editor expects. Reload the editor and try again.` });
      }
    }
    return problems;
  }
  if (scope === "forms") {
    const problems = [];
    for (const [k, def] of Object.entries((data && data.forms) || {})) {
      if (!FORM_KEYS.includes(k)) { problems.push({ key: `forms.${k}`, code: "content.invalid", detail: "unknown form",
        message: words("editor.validate.unknownForm", { key: k }) }); continue; }
      /* Stray marks are dropped before the check, with warnings (forms.mjs ›
       * cleanFormDefinition): the version a publish writes is the cleaned one. */
      const c = cleanFormDefinition(k, def);
      if (data.forms) data.forms[k] = c.def;
      problems.push(...c.warnings);
      problems.push(...validateFormDefinition(k, c.def));
    }
    return problems;
  }
  if (scope === "leadership_apps") {
    /* The two leadership application templates (the owner's build, 21 November 2026): each is
     * checked by the one validator the template editor and the publish share. */
    const problems = [];
    for (const [k, def] of Object.entries((data && data.templates) || {})) {
      if (!LEADERSHIP_POSITIONS.includes(k)) { problems.push({ key: `templates.${k}`, code: "content.invalid", detail: "unknown leadership position",
        message: words("editor.validate.unknownPosition", { key: k }) }); continue; }
      /* Stray entries are dropped before the check, with warnings
       * (leadership-templates.mjs › cleanLeadershipTemplate). */
      const c = cleanLeadershipTemplate(k, def);
      if (data.templates) data.templates[k] = c.def;
      problems.push(...c.warnings);
      problems.push(...validateLeadershipTemplate(k, c.def));
    }
    return problems;
  }
  return [{ key: scope, code: "content.invalid", detail: "unknown scope",
    message: words("editor.validate.unknownScope", { scope }) }];
}

/* Draft keys per scope: site → registry keys; theme → "tokens.<key>" / "surfaces.<s>.<key>";
 * email → "templates.<templateKey>" and "oneoffs.<templateKey>" (the stored one-off lists);
 * forms → "forms.<formKey>". Values are the full replacement for that key; null = reset. */
function getPath(data, key) {
  const parts = key.split(".");
  if (parts[0] === "tokens") return (data.tokens || {})[parts.slice(1).join(".")];
  if (parts[0] === "surfaces") return ((data.surfaces || {})[parts[1]] || {})[parts.slice(2).join(".")];
  if (parts[0] === "templates") return (data.templates || {})[parts[1]];
  if (parts[0] === "oneoffs") return (data.oneoffs || {})[parts[1]];
  if (parts[0] === "forms") return (data.forms || {})[parts[1]];
  return data[key];
}
function setPath(data, key, value) {
  const parts = key.split(".");
  const del = value === null || value === undefined;
  if (parts[0] === "tokens") { data.tokens = { ...(data.tokens || {}) }; const k = parts.slice(1).join("."); if (del) delete data.tokens[k]; else data.tokens[k] = value; return; }
  if (parts[0] === "surfaces") {
    data.surfaces = { ...(data.surfaces || {}) };
    const s = parts[1]; const k = parts.slice(2).join(".");
    data.surfaces[s] = { ...(data.surfaces[s] || {}) };
    if (del) delete data.surfaces[s][k]; else data.surfaces[s][k] = value;
    return;
  }
  if (parts[0] === "templates") { data.templates = { ...(data.templates || {}) }; if (del) delete data.templates[parts[1]]; else data.templates[parts[1]] = value; return; }
  if (parts[0] === "oneoffs") { data.oneoffs = { ...(data.oneoffs || {}) }; if (del) delete data.oneoffs[parts[1]]; else data.oneoffs[parts[1]] = value; return; }
  if (parts[0] === "forms") { data.forms = { ...(data.forms || {}) }; if (del) delete data.forms[parts[1]]; else data.forms[parts[1]] = value; return; }
  if (del) delete data[key]; else data[key] = value;
}
/* The value an editor SEES for a key: the override if there is one, otherwise the default. Draft
 * bases may be the digest of this effective value or of the raw override (null when unset). */
function effectiveValue(scope, data, key) {
  const raw = getPath(data, key);
  if (raw !== undefined && raw !== null) return raw;
  const p = key.split(".");
  if (scope === "site") return FIELD_BY_KEY[key] ? REGISTRY_DEFAULTS[key] : null;
  if (scope === "theme" && p[0] === "tokens") return defaultTokens()[p.slice(1).join(".")] ?? null;
  if (scope === "email" && p[0] === "templates" && TEMPLATES[p[1]]) {
    const t = TEMPLATES[p[1]];
    return { subject: t.subject, preheader: t.preheader, blocks: t.blocks, footer: t.footer };
  }
  if (scope === "forms" && p[0] === "forms" && DEFAULT_FORMS[p[1]]) return DEFAULT_FORMS[p[1]];
  if (scope === "leadership_apps" && p[0] === "templates" && LEADERSHIP_POSITIONS.includes(p[1])) return effectiveLeadershipTemplate(p[1], data || {});
  return null;
}

function keyAllowed(scope, key) {
  if (scope === "site") return !!FIELD_BY_KEY[key];
  if (scope === "theme") {
    const p = key.split(".");
    if (p[0] === "tokens") return TOKEN_KEYS.includes(p.slice(1).join("."));
    if (p[0] === "surfaces") return SURFACES.includes(p[1]) && TOKEN_KEYS.includes(p.slice(2).join("."));
    return false;
  }
  if (scope === "email") { const p = key.split("."); return (p[0] === "templates" && (TEMPLATE_KEYS.includes(p[1]) || isCustomTemplateKey(p[1])) && p.length === 2) || (p[0] === "oneoffs" && TEMPLATE_KEYS.includes(p[1]) && p.length === 2) || key === "shared" || key === "looks"; }
  if (scope === "forms") { const p = key.split("."); return p[0] === "forms" && FORM_KEYS.includes(p[1]) && p.length === 2; }
  if (scope === "leadership_apps") { const p = key.split("."); return p[0] === "templates" && LEADERSHIP_POSITIONS.includes(p[1]) && p.length === 2; }
  return false;
}

export async function getDraft(db, scope) {
  const r = await db.query(`SELECT d.*, p.name AS updated_by_name FROM content_drafts d LEFT JOIN people p ON p.id = d.updated_by WHERE d.scope = $1`, [scope]);
  return r.rows[0] || { scope, data: {}, meta: {}, revision: 0 };
}

/* A website text never means a space at either end (the owner, 24 October 2026: eleven published labels and headings
 * ended in one, from pasting). A saved text loses them, and so does every text inside a list's items. */
export const trimText = (v) => typeof v === "string" ? v.trim()
  : Array.isArray(v) ? v.map(trimText)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trimText(x)])) : v;

/* changes: { key: { value, base } } where base = digest of the value the editor started from
 * (the current draft value if one existed, else the published value). */
export async function saveDraft(db, scope, changes, { actorId, actorName, allOrNothing = false }) {
  if (!SCOPES.includes(scope)) throw new SpillError("request.invalid", "unknown scope");
  const cur = (await db.query(`SELECT * FROM content_drafts WHERE scope = $1 FOR UPDATE`, [scope])).rows[0];
  // Read after the lock: a Save that published while this one waited is what the bases are checked against (two Saves of
  // one key at once: the second sees the first's text as a conflict, not the version both started from).
  const pub = await head(db, scope);
  const draft = cur ? { data: { ...cur.data }, meta: { ...cur.meta }, revision: cur.revision } : { data: {}, meta: {}, revision: 0 };
  const conflicts = [];
  let applied = 0;
  for (const [key, change] of Object.entries(changes || {})) {
    if (!keyAllowed(scope, key)) throw new SpillError("content.invalid", `not an editable key: ${key}`);
    if (!change || typeof change !== "object" || !("value" in change))
      throw new SpillError("content.invalid", `the change for ${key} carries no value; nothing was saved`);
    const inDraft = Object.prototype.hasOwnProperty.call(draft.meta, key);
    const current = inDraft ? draft.meta[key].value : getPath(pub.data, key);
    const effective = inDraft && draft.meta[key].value !== null ? draft.meta[key].value : effectiveValue(scope, pub.data, key);
    // A base taken from the published value is always a good base (the publish-only editor's
    // sessions hold nothing else): a draft stored before drafts were retired must not make a
    // publishing Save report a conflict against words nobody can see or publish.
    if (change.base !== undefined && change.base !== digest(current ?? null) && change.base !== digest(effective ?? null) && change.base !== digest(getPath(pub.data, key) ?? null)) {
      conflicts.push({ key, theirs: current ?? null, by: inDraft ? draft.meta[key].byName : "", at: inDraft ? draft.meta[key].at : "" });
      continue;
    }
    let value = scope === "site" ? trimText(change.value ?? null) : change.value ?? null;
    /* A custom template's definition fields (its name, description, audience, the custom
     * mark) are not the editor's to write — the editor saves wording only. A Save over a
     * custom template keeps the stored definition and takes the wording it was given, so
     * editing a custom email in the template editor can never unmake the template. */
    if (scope === "email" && key.startsWith("templates.") && value && typeof value === "object" && !Array.isArray(value)) {
      const stored = getPath(pub.data, key);
      if (stored && stored.custom === true) value = { ...value, custom: true, label: stored.label, description: stored.description, audience: stored.audience };
    }
    draft.meta[key] = { value, by: actorId, byName: actorName || "", at: new Date().toISOString(), publishedBase: digest(getPath(pub.data, key) ?? null) };
    applied++;
  }
  // All or nothing (a Save that publishes, editor.save): one conflict and none of the keys is written.
  if (allOrNothing && conflicts.length) return { applied: 0, conflicts, revision: draft.revision };
  if (applied) {
    await db.query(
      `INSERT INTO content_drafts (scope, data, meta, revision, updated_by, updated_at) VALUES ($1, '{}'::jsonb, $2, $3, $4, NOW())
       ON CONFLICT (scope) DO UPDATE SET meta = EXCLUDED.meta, revision = EXCLUDED.revision, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [scope, JSON.stringify(draft.meta), draft.revision + 1, actorId]);
  }
  return { applied, conflicts, revision: applied ? draft.revision + 1 : draft.revision };
}

export async function discardDraft(db, scope, keys = null) {
  const cur = (await db.query(`SELECT * FROM content_drafts WHERE scope = $1 FOR UPDATE`, [scope])).rows[0];
  if (!cur) return;
  const meta = { ...cur.meta };
  if (keys) for (const k of keys) delete meta[k]; else for (const k of Object.keys(meta)) delete meta[k];
  await db.query(`UPDATE content_drafts SET meta = $2, revision = revision + 1, updated_at = NOW() WHERE scope = $1`, [scope, JSON.stringify(meta)]);
}

/* A website key the registry no longer has (retired in a release, as the three policies' single texts
 * were on 9 October 2026) is never drawn, and validating it would refuse every later publish and
 * rollback. Both leave it out of the version they write. */
function withoutRetired(scope, data) {
  if (scope !== "site") return data;
  const out = { ...data };
  for (const k of Object.keys(out)) if (!FIELD_BY_KEY[k]) delete out[k];
  return out;
}

/* The data the editor works from: the published data, and nothing else. Before 21 November 2026
 * this folded the stored draft in (published ⊕ draft changes); drafts are retired (the owner's
 * ruling: changes go right to live), the stored rows are never read again, and validation,
 * comparison and previews all see exactly what is live. A caller's own unsaved wording still
 * travels with its call (editor.previewEmail's template / shared / looks) and is stored nowhere. */
export async function proposedData(db, scope) {
  const pub = await head(db, scope);
  const data = JSON.parse(JSON.stringify(pub.data || {}));
  return { data: withoutRetired(scope, data), base: pub.version, draftRevision: 0, changedKeys: [] };
}

export async function publishKeys(db, scope, keys, { actorId, note = "" }) {
  const h = (await db.query(`SELECT version FROM content_heads WHERE scope = $1 FOR UPDATE`, [scope])).rows[0];
  const current = h ? h.version : 0;
  const draft = (await db.query(`SELECT * FROM content_drafts WHERE scope = $1 FOR UPDATE`, [scope])).rows[0];
  const meta = { ...((draft && draft.meta) || {}) };
  const publishing = keys.filter((k) => Object.prototype.hasOwnProperty.call(meta, k));
  if (!publishing.length) throw new SpillError("request.invalid", "nothing to publish");
  const pub = await head(db, scope);
  const data = JSON.parse(JSON.stringify(pub.data || {}));
  for (const k of publishing) setPath(data, k, meta[k].value);
  const out = withoutRetired(scope, data);
  const problems = validateScopeData(scope, out, await publishWords(db, scope, out));
  /* Warnings (stray settings validation dropped) never stop a publish: they ride back
   * with the result so the editor shows them beside the Published line. Only the real
   * problems refuse, and the refusal carries those alone. */
  const errors = problems.filter((p) => !p.warning);
  const warnings = problems.filter((p) => p.warning);
  if (errors.length) throw new SpillError(errors.some((p) => p.code === "content.contrast") ? "content.contrast" : "content.invalid", "content failed validation", { extra: { problems: errors } });
  const next = current + 1;
  await db.query(`INSERT INTO content_versions (scope, version, data, source, based_on, note, created_by) VALUES ($1,$2,$3,'publish',$4,$5,$6)`,
    [scope, next, JSON.stringify(out), current, String(note).slice(0, 300), actorId]);
  await db.query(`INSERT INTO content_heads (scope, version, updated_by, updated_at) VALUES ($1,$2,$3,NOW())
                  ON CONFLICT (scope) DO UPDATE SET version = $2, updated_by = $3, updated_at = NOW()`, [scope, next, actorId]);
  for (const k of publishing) delete meta[k];
  await db.query(`UPDATE content_drafts SET meta = $2, revision = revision + 1, updated_at = NOW() WHERE scope = $1`, [scope, JSON.stringify(meta)]);
  if (scope === "forms") await queueFormSummaries(db);
  return { version: next, changedKeys: publishing, warnings };
}

export async function rollback(db, scope, { actorId, toVersion, expectedVersion, note = "" }) {
  const h = (await db.query(`SELECT version FROM content_heads WHERE scope = $1 FOR UPDATE`, [scope])).rows[0];
  const current = h ? h.version : 0;
  if (Number(expectedVersion) !== current) throw new SpillError("version.conflict", "someone published since you started", { status: 409 });
  const data = withoutRetired(scope, await versionData(db, scope, toVersion));
  const problems = validateScopeData(scope, data, await publishWords(db, scope, data));
  const errors = problems.filter((p) => !p.warning);
  if (errors.length) throw new SpillError("content.invalid", "that version no longer validates", { extra: { problems: errors } });
  const next = current + 1;
  await db.query(`INSERT INTO content_versions (scope, version, data, source, based_on, note, created_by) VALUES ($1,$2,$3,'rollback',$4,$5,$6)`,
    [scope, next, JSON.stringify(data), toVersion, note || `Rolled back to version ${toVersion}`, actorId]);
  await db.query(`UPDATE content_heads SET version = $2, updated_by = $3, updated_at = NOW() WHERE scope = $1`, [scope, next, actorId]);
  if (scope === "forms") await queueFormSummaries(db);
  return { version: next };
}

export async function history(db, scope, limit = 50) {
  return (await db.query(
    `SELECT v.version, v.source, v.based_on, v.note, v.created_at, p.name AS author
       FROM content_versions v LEFT JOIN people p ON p.id = v.created_by
      WHERE v.scope = $1 ORDER BY v.version DESC LIMIT $2`, [scope, limit])).rows;
}

/* Key-level differences between two versions' data. */
export function diff(scope, a, b) {
  const keys = new Set();
  const collect = (d) => {
    if (scope === "site") Object.keys(d || {}).forEach((k) => keys.add(k));
    if (scope === "theme") {
      Object.keys((d && d.tokens) || {}).forEach((k) => keys.add(`tokens.${k}`));
      for (const [s, o] of Object.entries((d && d.surfaces) || {})) Object.keys(o || {}).forEach((k) => keys.add(`surfaces.${s}.${k}`));
    }
    if (scope === "email") {
      Object.keys((d && d.templates) || {}).forEach((k) => keys.add(`templates.${k}`));
      Object.keys((d && d.oneoffs) || {}).forEach((k) => keys.add(`oneoffs.${k}`));
      for (const k of ["shared", "looks"]) if (d && d[k] !== undefined) keys.add(k);
    }
    if (scope === "forms") Object.keys((d && d.forms) || {}).forEach((k) => keys.add(`forms.${k}`));
    if (scope === "leadership_apps") Object.keys((d && d.templates) || {}).forEach((k) => keys.add(`templates.${k}`));
  };
  collect(a); collect(b);
  const out = [];
  for (const k of [...keys].sort()) {
    const va = getPath(a || {}, k), vb = getPath(b || {}, k);
    if (canonicalJson(va ?? null) !== canonicalJson(vb ?? null)) out.push({ key: k, from: va ?? null, to: vb ?? null });
  }
  return out;
}

export { effectiveValue };

export function effectiveSite(data) {
  return resolveContent(data);
}
