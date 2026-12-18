/* What only signed-in people may read, fetched once and held for the page (the split,
 * 15 November 2026). The published files carry public copy and public code only: the portal's
 * internal words arrive with the portal.content action and are merged into the page's copy by
 * portal/app.js (lib/content.js › mergeContent); the definitions on this page — the operations
 * map, the email templates, the editor's field definitions — arrive through the actions below,
 * for the people whose work uses them. The email templates travel on their own call
 * (portal.emailContent), asked for when a mail or editor screen first opens: nothing at
 * boot needs them. Each reply is also kept in browser
 * storage with its version stamp, so a later load can ask whether it changed instead of
 * downloading the whole set again; signing out drops the held copies with the rest
 * (dropStaffData).
 *
 * The structures are filled in place (never rebound), so a module that imported them before
 * sign-in reads the filled values when it draws. The validators are the browser's copies of
 * registry.mjs › validateField and render-email.mjs's template checks, run against the
 * fetched definitions for early feedback; the server validates every save itself regardless. */

import { call, inSandbox } from "./api.js";
import { mergeContent, registerInternalFields, t } from "./content.js";
import { safeHref, linksIn, placeholdersIn } from "/shared/markup.mjs";
import { isLinkedImage } from "/shared/image-link.mjs";
import { ICON_KEYS } from "/shared/icons.mjs";
import { CAMPUS } from "/shared/campus.generated.mjs";
import { LOOKS } from "/shared/email-looks.mjs";

/* ---- the operations map (portal shell, operations screens) ---- */
export const OPERATIONS_TABS = [];
export const OPERATIONS_CAPS = [];

/* ---- the email templates (mail preview, operations screens, the email editor) ----
 * Filled by loadEmailData(), not at boot: the boot reply no longer carries them. */
export const TEMPLATES = {};
export const TEMPLATE_KEYS = [];
export const VARIABLES = {};
export const LINK_VARS = [];
export const DATA_BLOCKS = [];
export const BLOCK_TYPES = [];
export const EMAIL_SHARED = {};
export const EMAIL_SHARED_LIMITS = {};

/* ---- the editor's field definitions ---- */
export const FIELDS = [];
export const FIELD_BY_KEY = {};
export const SCREENS = [];
export function fieldsForScreen(screenId) { return FIELDS.filter((f) => f.screen === screenId); }

function fillArray(into, from) { into.length = 0; if (Array.isArray(from)) into.push(...from); }
function fillObject(into, from) { for (const k of Object.keys(into)) delete into[k]; if (from) Object.assign(into, from); }

/* The held copy of the portal content reply, kept in browser storage with the version stamp
 * the server gave it: a later load sends the stamp, and while the stamp still matches the
 * server answers "unchanged" instead of sending the whole set again (the speed fix,
 * 25 November 2026). Inside a tutorial the recording answers the call instead, so the held
 * copy is neither read nor written there. */
const PORTAL_CONTENT_KEY = "spill.portalContent";
function heldPortalContent() {
  if (inSandbox()) return null;
  try {
    const h = JSON.parse(localStorage.getItem(PORTAL_CONTENT_KEY) || "null");
    return h && typeof h.version === "string" && h.reply ? h : null;
  } catch { return null; }
}
function keepPortalContent(version, reply) {
  if (inSandbox() || !version) return;
  try { localStorage.setItem(PORTAL_CONTENT_KEY, JSON.stringify({ version, reply })); }
  catch { /* storage off or full: the next load asks in full */ }
}
function dropPortalContent() {
  try { localStorage.removeItem(PORTAL_CONTENT_KEY); } catch { /* nothing held */ }
}

function fillPortalData(r) {
  mergeContent(r.content || {});
  fillArray(OPERATIONS_TABS, (r.operations || {}).tabs);
  fillArray(OPERATIONS_CAPS, (r.operations || {}).caps);
  return r;
}

function fillEmailData(r) {
  const em = (r && r.email) || {};
  fillObject(TEMPLATES, em.templates);
  fillArray(TEMPLATE_KEYS, em.templateKeys);
  fillObject(VARIABLES, em.variables);
  fillArray(LINK_VARS, em.linkVars);
  fillArray(DATA_BLOCKS, em.dataBlocks);
  fillArray(BLOCK_TYPES, em.blockTypes);
  fillObject(EMAIL_SHARED, em.shared);
  fillObject(EMAIL_SHARED_LIMITS, em.sharedLimits);
  return r;
}

/* A words call that never answers is a failure like any other (blank-screen
 * fixes, 4 December 2026): the same limit as the boot's, so the route's failed
 * page answers instead of the skeleton waiting forever. */
const WORDS_CALL_TIMEOUT_MS = 20000;
let portalLoading = null;
/* The portal's internal words and staff definitions, asked for once as the portal signs in
 * (portal/app.js). Merges the words into the page's copy and fills the structures above. */
export function loadPortalData() {
  if (!portalLoading) {
    const held = heldPortalContent();
    portalLoading = call("portal.content", held ? { knownVersion: held.version } : {}, { persistent: true, timeoutMs: WORDS_CALL_TIMEOUT_MS }).then((r) => {
      if (r && r.unchanged) {
        if (held) return fillPortalData(held.reply);
        // "Unchanged" with nothing held (the storage went away mid-call): ask once more in full.
        return call("portal.content", {}, { persistent: true, timeoutMs: WORDS_CALL_TIMEOUT_MS }).then((full) => { keepPortalContent(full.version, full); return fillPortalData(full); });
      }
      keepPortalContent(r && r.version, r);
      return fillPortalData(r);
    }).catch((e) => { portalLoading = null; throw e; });
  }
  return portalLoading;
}

/* The held copy of the email definitions reply, kept the same way as the portal content
 * copy but under its own stamp (the published email version): an email publish moves only
 * this stamp, a wording publish only the other one, so neither set is downloaded again for
 * the other's change. Inside a tutorial the held copy is neither read nor written, as with
 * the portal content copy. */
const EMAIL_CONTENT_KEY = "spill.portalEmail";
function heldEmailContent() {
  if (inSandbox()) return null;
  try {
    const h = JSON.parse(localStorage.getItem(EMAIL_CONTENT_KEY) || "null");
    return h && typeof h.version === "string" && h.reply ? h : null;
  } catch { return null; }
}
function keepEmailContent(version, reply) {
  if (inSandbox() || !version) return;
  try { localStorage.setItem(EMAIL_CONTENT_KEY, JSON.stringify({ version, reply })); }
  catch { /* storage off or full: the next need asks in full */ }
}
function dropEmailContent() {
  try { localStorage.removeItem(EMAIL_CONTENT_KEY); } catch { /* nothing held */ }
}

let emailLoading = null;
/* The email template definitions, asked for once when a screen that uses them first opens
 * (the mail queue and opens screens, the send preview's template options, the editor).
 * Fills the email structures above. Inside a tutorial the recording answers the call when
 * it holds it; when it does not, the ask is let go quietly and the screens label with what
 * they hold, the way they already label a kind they have no definition for. */
export function loadEmailData() {
  if (!emailLoading) {
    const held = heldEmailContent();
    emailLoading = call("portal.emailContent", held ? { knownVersion: held.version } : {}, { persistent: true }).then((r) => {
      if (r && r.unchanged) {
        if (held) return fillEmailData(held.reply);
        // "Unchanged" with nothing held (the storage went away mid-call): ask once more in full.
        return call("portal.emailContent", {}, { persistent: true }).then((full) => { keepEmailContent(full.version, full); return fillEmailData(full); });
      }
      keepEmailContent(r && r.version, r);
      return fillEmailData(r);
    }).catch((e) => { emailLoading = null; if (inSandbox()) return null; throw e; });
  }
  return emailLoading;
}

/* The editor's field definitions, in stamped sets (the speed fix, 26 November 2026).
 * The whole set is 3.5 MB and no screen needs all of it, so it travels in the sets the
 * server offers (content.mjs › editorDefinitionsFor): "base" (the editor's own words and
 * the screens list) underlies every ask; a screen's set adds that screen's fields and
 * their name-and-help fields; "all" is everything, for Search All Text. Each set is held
 * in browser storage with its stamp, the way the portal content copy is held: a later
 * ask sends the stamp and is answered "unchanged" while the definitions have not moved,
 * and signing out drops the held copies with the rest (dropStaffData). Sets merge into
 * the structures above in place — a field already held is the same code-level data, so
 * it is kept as it stands — and each merge registers the fields and joins the new
 * fields' defaults to the page's words, as the one whole load did before the split.
 * Inside a tutorial the sandbox answers from the recording's shared answers
 * (tutorial.js): a recording made before the split holds the one whole-set answer, which
 * carries no stamp — it is merged whole and every set counts as loaded, so an older
 * recording plays exactly as it did. The held copies are neither read nor written there. */
const EDITOR_DEFS_PREFIX = "spill.editorDefs.";
function heldDefinitions(set) {
  if (inSandbox()) return null;
  try {
    const held = JSON.parse(localStorage.getItem(EDITOR_DEFS_PREFIX + set) || "null");
    return held && typeof held.version === "string" && held.reply ? held : null;
  } catch { return null; }
}
function keepDefinitions(set, version, reply) {
  if (inSandbox() || !version) return;
  try { localStorage.setItem(EDITOR_DEFS_PREFIX + set, JSON.stringify({ version, reply })); }
  catch { /* storage off or full: the next need asks in full */ }
}
function dropDefinitions() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(EDITOR_DEFS_PREFIX) || k.startsWith("spill.tutorialScenes.")) localStorage.removeItem(k);
  } catch { /* nothing held */ }
}

function mergeDefinitions(d) {
  if (!d) return d;
  const fresh = [];
  for (const f of d.fields || []) {
    if (!f || !f.key || FIELD_BY_KEY[f.key]) continue;
    FIELD_BY_KEY[f.key] = f;
    FIELDS.push(f);
    fresh.push(f);
  }
  if (Array.isArray(d.screens) && d.screens.length) fillArray(SCREENS, d.screens);
  registerInternalFields(FIELD_BY_KEY);
  // The defaults join the page's words too: the editor's own chrome is editor.* text,
  // which the public bundle no longer carries, and a field the page has not overridden
  // still has to read as its default while it is being edited. mergeContent only fills
  // words the page does not already hold, so public words are untouched.
  const defaults = {};
  for (const f of fresh) defaults[f.key] = f.default;
  if (fresh.length) mergeContent(defaults);
  return d;
}

const definitionLoads = new Map();
let definitionsAllLoaded = false;
/* A keys set's name on this page: the server stamps the set it answers, so the name only
 * has to tell one page's key lists apart in storage — the count and a short hash do. */
function keysSetName(keys) {
  const s = [...keys].sort().join(",");
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = ((hash * 31) + s.charCodeAt(i)) >>> 0;
  return `keys:${keys.length}:${hash.toString(16)}`;
}
function loadDefinitionSet(set, body = {}) {
  if (definitionsAllLoaded && set !== "all") return Promise.resolve(null);
  if (!definitionLoads.has(set)) {
    const held = heldDefinitions(set);
    const ask = (full) => call("editor.definitions", full ? { set, ...body } : { set, ...body, knownVersion: held.version }, { persistent: true });
    const p = (held ? ask(false) : ask(true)).then((r) => {
      if (r && r.unchanged) {
        if (held) return mergeDefinitions(held.reply);
        // "Unchanged" with nothing held (the storage went away mid-call): ask once more in full.
        return ask(true).then((full) => { keepDefinitions(set, full.version, full); return mergeDefinitions(full); });
      }
      if (r && !r.version) { definitionsAllLoaded = true; return mergeDefinitions(r); }   // a pre-split recording's whole-set answer
      keepDefinitions(set, r && r.version, r);
      if (set === "all") definitionsAllLoaded = true;
      return mergeDefinitions(r);
    }).catch((e) => { definitionLoads.delete(set); throw e; });
    definitionLoads.set(set, p);
  }
  return definitionLoads.get(set);
}

/* The definitions an editor needs, asked for when an editor opens (the on-page editor,
 * the Website & email screens, Setup's embedded editors). `need` names what the opening
 * screen draws with: nothing (the base set alone — the other Website & Email tabs, whose
 * material travels on its own calls), a screen id or a list of them (the Website tab's
 * open screen; the on-page layer's surface screens), { keys } (the fields of the words
 * the on-page layer's page actually shows, asked for once it has drawn), or "all"
 * (Search All Text, the one screen that reads every field). Content editors only; the server refuses anyone else
 * but the notes slice, which it serves whatever set was named. Resolves once every named
 * set is held, so the tab that needs a set draws only after it has arrived. */
export function loadEditorData(need) {
  const wants = Array.isArray(need) ? need : [need];
  const loads = [];
  if (!wants.includes("all")) loads.push(loadDefinitionSet("base"));
  for (const w of wants) {
    if (w === "all") loads.push(loadDefinitionSet("all"));
    else if (w && w !== "base" && typeof w === "string") loads.push(loadDefinitionSet(`screen:${w}`));
    else if (w && Array.isArray(w.keys) && w.keys.length) loads.push(loadDefinitionSet(keysSetName(w.keys), { set: "keys", keys: w.keys }));
  }
  return Promise.all(loads);
}

/* Signing out: the held definitions go, so the next person at this browser starts from the
 * public files again. (The merged words go with them: lib/content.js › clearMerged, called
 * by the same sign-out path.) */
export function dropStaffData() {
  portalLoading = null;
  emailLoading = null;
  definitionLoads.clear();
  definitionsAllLoaded = false;
  dropPortalContent();
  dropEmailContent();
  dropDefinitions();
  registerInternalFields(null);
  fillArray(OPERATIONS_TABS, []); fillArray(OPERATIONS_CAPS, []);
  fillObject(TEMPLATES, {}); fillArray(TEMPLATE_KEYS, []); fillObject(VARIABLES, {});
  fillArray(LINK_VARS, []); fillArray(DATA_BLOCKS, []); fillArray(BLOCK_TYPES, []);
  fillObject(EMAIL_SHARED, {}); fillObject(EMAIL_SHARED_LIMITS, {});
  fillArray(FIELDS, []); fillObject(FIELD_BY_KEY, {}); fillArray(SCREENS, []);
}

/* ---- validateField: the browser's copy of registry.mjs › validateField ---- */

const URL_OK = (u) => !!safeHref(u);

export function validateField(field, value) {
  const problems = [];
  /* Each problem carries a plain `message` beside its code and detail (the owner,
   * 22 November 2026), mirroring registry.mjs. */
  const p = (code, detail = "", message) => problems.push({ key: field.key, code, detail, message });
  const name = field.label;
  switch (field.type) {
    case "text":
    case "para": {
      if (typeof value !== "string") { p("content.invalid", "must be text", `The ${name} isn't text. Replace it with text, then publish again.`); break; }
      if (field.required && !value.trim()) { p("content.required", "", `The ${name} is empty, and it has to have text. Add the text, then publish again.`); break; }
      if (field.max && value.length > field.max) p("content.invalid", `longer than ${field.max} characters`, `The ${name} is longer than ${field.max} characters. Shorten it, then publish again.`);
      /* Placeholders are optional (the owner, 17 November 2026): a text may drop any of them.
         The editors list a field's placeholders as ones that can be added; nothing refuses a
         save for leaving one out, so there is no keep-vars check here any more. */
      const allowed = new Set(field.vars || []);
      for (const l of linksIn(value)) {
        const ph = /^\{\{\s*([a-zA-Z0-9_]+)\s*\}\}$/.exec(l.href);
        if (ph && allowed.has(ph[1])) continue;   // filled from a validated setting at render time
        if (!URL_OK(l.href)) p("content.unsafe_link", l.href, `The ${name} links to ${l.href}, which isn't a safe link. Use a full https:// address, then publish again.`);
      }
      for (const v of placeholdersIn(value)) if (!allowed.has(v)) p("content.invalid", `unknown placeholder {{${v}}}`, `The ${name} uses {{${v}}}, which isn't one of the placeholders it can use. Remove it, or pick a placeholder from the list, then publish again.`);
      if (/<\s*\/?\s*[a-z]/i.test(value)) p("content.invalid", "HTML tags are not allowed; use the formatting shown in the help", `The ${name} contains HTML tags. Remove them and use the formatting shown in the help, then publish again.`);
      break;
    }
    case "bool":
      if (typeof value !== "boolean") p("content.invalid", "must be on or off", `The ${name} has to be on or off. Set it again, then publish again.`);
      break;
    case "icon":
      if (!ICON_KEYS.includes(value)) p("content.invalid", "unknown icon", `The ${name} names an icon that doesn't exist. Pick one of the icons the editor lists, then publish again.`);
      break;
    case "url":
      if (!URL_OK(value)) p("content.unsafe_link", String(value), `The ${name} links to ${String(value)}, which isn't a safe link. Use a full https:// address, then publish again.`);
      break;
    case "image": {
      if (!value || typeof value !== "object") { p("content.invalid", "missing image", `The ${name} has no image. Choose one, then publish again.`); break; }
      const src = String(value.src || "");
      if (!/^\/(assets\/img\/[a-z0-9._-]+|api\/public\/asset\/[a-f0-9]{64})$/i.test(src) && !isLinkedImage(src)) p("content.image_invalid", `image must be a site image, an uploaded asset, or a pasted Google Drive or ${CAMPUS.campus.operatorName} link`, `The ${name}'s image has to be a site image, an uploaded asset, or a pasted Google Drive or ${CAMPUS.campus.operatorName} link. Choose one of those, then publish again.`);
      if (typeof value.alt !== "string" || value.alt.length > 250) p("content.alt_required", "description must be text under 250 characters", `The ${name}'s image description has to be text under 250 characters. Fix it, then publish again.`);
      break;
    }
    case "order": {
      const opts = field.options || [];
      if (!Array.isArray(value) || value.length !== opts.length || !opts.every((o) => value.includes(o))) p("content.invalid", "must list every section once", `The ${name} has to list every section once. Restore the full list, then publish again.`);
      break;
    }
    case "list": {
      if (!Array.isArray(value)) { p("content.invalid", "must be a list", t("editor.validate.listInvalid", { name })); break; }
      if (field.max && value.length > field.max) p("content.invalid", `at most ${field.max} items`, t("editor.validate.listTooLong", { name, max: field.max }));
      value.forEach((item, i) => {
        if (!item || typeof item !== "object") { p("content.invalid", `item ${i + 1} is empty`, t("editor.validate.itemEmpty", { item: i + 1, name })); return; }
        for (const [k, partType] of Object.entries(field.item || {})) {
          const v = item[k];
          if (typeof v !== "string") { p("content.invalid", `item ${i + 1}: ${k} must be text`, t("editor.validate.itemNotText", { item: i + 1, name, part: k })); }
          else {
            if (v.length > (field.itemMax || 1200)) p("content.invalid", `item ${i + 1}: ${k} is too long`, t("editor.validate.itemTooLong", { item: i + 1, name, part: k }));
            if (partType === "url" && v && !URL_OK(v)) p("content.unsafe_link", v, t("editor.validate.itemUnsafeLink", { item: i + 1, name, href: v }));
            if (partType === "icon" && !ICON_KEYS.includes(v)) p("content.invalid", `item ${i + 1}: unknown icon`, t("editor.validate.itemUnknownIcon", { item: i + 1, name }));
            for (const l of linksIn(v)) if (!URL_OK(l.href)) p("content.unsafe_link", l.href, t("editor.validate.itemUnsafeLink", { item: i + 1, name, href: l.href }));
          }
        }
      });
      break;
    }
    case "number":
      if (!Number.isFinite(value)) p("content.invalid", "must be a number", t("editor.validate.numberInvalid", { name }));
      break;
    default:
      p("content.invalid", "unknown field type", t("editor.validate.unknownType", { name }));
  }
  return problems;
}

/* ---- the email template checks: the browser's copies of render-email.mjs's ---- */

/* Effective template = default overlaid with an edited version (whole-template replacement). */
export function effectiveTemplate(key, emailData) {
  const base = TEMPLATES[key];
  if (!base) throw new Error(`unknown email template ${key}`);
  const edited = emailData && emailData.templates && emailData.templates[key];
  if (!edited) return base;
  return { ...base, subject: edited.subject ?? base.subject, preheader: edited.preheader ?? base.preheader,
    blocks: Array.isArray(edited.blocks) ? edited.blocks : base.blocks, footer: edited.footer ?? base.footer,
    textOverride: typeof edited.textOverride === "string" ? edited.textOverride : "",
    look: LOOKS.includes(edited.look) ? edited.look : base.look };
}

/* The shared text (the ID's label, the logo's description), edited or the default. */
export function sharedText(emailData) {
  const s = (emailData && emailData.shared) || {};
  const out = {};
  for (const k of Object.keys(EMAIL_SHARED)) out[k] = typeof s[k] === "string" && s[k].trim() ? s[k].trim() : EMAIL_SHARED[k];
  return out;
}

const SHARED_NAME_KEYS_B = { idLabel: "editor.validate.sharedName.idLabel", logoAlt: "editor.validate.sharedName.logoAlt" };
const varWordsB = (v) => String(v).replace(/_/g, " ");
const aVarB = (v) => `${/^[aeiou]/i.test(varWordsB(v)) ? "an" : "a"} ${varWordsB(v)}`;

export function validateShared(shared) {
  const problems = [];
  if (shared === undefined || shared === null) return problems;
  if (typeof shared !== "object" || Array.isArray(shared)) return [{ key: "email.shared", code: "content.invalid", detail: "must be an object",
    message: t("editor.validate.sharedShape") }];
  for (const [k, v] of Object.entries(shared)) {
    if (!(k in EMAIL_SHARED)) continue;   // a stray field: the server drops it with a warning when publishing (render-email.mjs › cleanEmailData)
    const name = t(SHARED_NAME_KEYS_B[k] || "editor.validate.sharedName.other");
    const s = String(v ?? "");
    if (typeof v !== "string" || !s.trim()) problems.push({ key: `email.shared.${k}`, code: "content.invalid", detail: t("editor.validate.detail.sharedEmpty"),
      message: t("editor.validate.sharedEmpty", { name }) });
    else if (s.length > EMAIL_SHARED_LIMITS[k]) problems.push({ key: `email.shared.${k}`, code: "content.invalid", detail: `longer than ${EMAIL_SHARED_LIMITS[k]} characters`,
      message: t("editor.validate.sharedTooLong", { name, max: EMAIL_SHARED_LIMITS[k] }) });
    else if (/[\r\n<>]|\{\{/.test(s)) problems.push({ key: `email.shared.${k}`, code: "content.invalid", detail: "plain text on one line, without {{ }}",
      message: t("editor.validate.sharedPlain", { name }) });
  }
  return problems;
}

/* What publishing refuses: lost required variables/sections, unknown variables, unsafe links. */
export function validateTemplate(key, tpl) {
  const base = TEMPLATES[key];
  const problems = [];
  const p = (code, detail, message) => problems.push({ key: `email.${key}`, code, detail, message });
  if (!base) return [{ key, code: "content.invalid", detail: t("editor.validate.detail.unknownTemplate"),
    message: t("editor.validate.unknownTemplate", { key }) }];
  const name = base.label;
  const allowed = new Set([...base.variables, "n"]);
  const used = new Set();
  const types = [];
  const texts = [tpl.subject, tpl.preheader, tpl.footer, tpl.textOverride || ""];
  if (!String(tpl.subject || "").trim()) p("content.invalid", t("editor.validate.detail.subjectEmpty"),
    t("editor.validate.subjectEmpty", { name }));
  /* A format that doesn't exist is not flagged here: the email is drawn in its base
   * format anyway, and the server drops the setting with a warning when publishing. */
  if (String(tpl.subject || "").length > 160) p("content.invalid", t("editor.validate.detail.subjectTooLong"),
    t("editor.validate.subjectTooLong", { name }));
  for (const b of tpl.blocks || []) {
    if (!BLOCK_TYPES.includes(b.type)) { p("content.invalid", `unknown section type ${b.type}`,
      t("editor.validate.unknownBlockType", { name, type: b.type })); continue; }
    types.push(b.type);
    for (const f of ["text", "label", "heading", "linkLabel", "alt"]) if (typeof b[f] === "string") texts.push(b[f]);
    if (b.type === "button") {
      const m = /^\{\{\s*([a-z_]+)\s*\}\}$/.exec(String(b.href || ""));
      if (m) { if (!LINK_VARS.includes(m[1]) || !allowed.has(m[1])) p("content.missing_variable", `button link ${b.href} is not available in this template`,
        t("editor.validate.buttonVarUnavailable", { name, href: `{{${m[1]}}}`, article: aVarB(m[1]) })); else used.add(m[1]); }
      else if (!safeHref(b.href) || !/^https:/.test(b.href)) p("content.unsafe_link", String(b.href || ""),
        t("editor.validate.buttonUnsafeLink", { name, href: b.href || "" }));
    }
    if (b.type === "image") {
      if (!/^\/(assets\/img\/[a-z0-9._-]+|api\/public\/asset\/[a-f0-9]{64})$/i.test(String(b.src || ""))) p("content.image_invalid", String(b.src || ""),
        t("editor.validate.emailImageInvalid", { name }));
      if (typeof b.alt !== "string") p("content.alt_required", "image needs a description or an empty one if decorative",
        t("editor.validate.emailImageAlt", { name }));
    }
  }
  for (const text of texts) {
    for (const v of placeholdersIn(text)) { if (!allowed.has(v)) p("content.missing_variable", `{{${v}}} is not available in this template`,
      t("editor.validate.varUnavailable", { name, token: `{{${v}}}`, article: aVarB(v) })); used.add(v); }
    for (const l of linksIn(text)) {
      const m = /^\{\{\s*([a-z_]+)\s*\}\}$/.exec(l.href);
      if (m && LINK_VARS.includes(m[1]) && allowed.has(m[1])) continue;
      if (!safeHref(l.href)) p("content.unsafe_link", l.href,
        t("editor.validate.emailUnsafeLink", { name, href: l.href }));
    }
    if (/<\s*\/?\s*[a-z]/i.test(String(text || ""))) p("content.invalid", "HTML tags are not allowed",
      t("editor.validate.emailHtmlTags", { name }));
  }
  /* A template's variables are optional (the owner, 17 November 2026): removing one - the SPILL
     ID included - is the editor's choice and is never a problem. The data sections below stay
     required: they carry records, not placeholders. */
  for (const b of base.requiredBlocks) if (!types.includes(b)) p("content.missing_variable", `required section “${b}” is missing`,
    t("editor.validate.requiredBlockMissing", { name, block: b }));
  for (const d of DATA_BLOCKS) if (types.filter((t) => t === d).length > 1) p("content.invalid", `section “${d}” appears more than once`,
    t("editor.validate.blockDuplicated", { name, block: d }));
  return problems;
}
