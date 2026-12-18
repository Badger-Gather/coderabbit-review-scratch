/* THE CONTENT REGISTRY — every piece of application-owned text, image, icon, list and layout
 * choice an editor can change, with its default.
 *
 * Keys are permanent `screen.section.field` identifiers, separate from the label an editor sees.
 * The registry refuses to load if two entries share a key (a collision would make two places share
 * one edit, silently). ops/check.mjs also proves every key the code uses exists here.
 *
 * Imported by the server (to validate and publish) — and by nothing the public downloads: the
 * browser renders from registry-public.mjs, which holds the public fields only, and signed-in
 * portal users receive the internal values through the API (see isPublicKey below).
 */

import { RECRUITMENT_FIELDS } from "./copy/recruitment.mjs";
import { RECRUITMENT_INTERNAL_FIELDS } from "./copy/recruitment-internal.mjs";
import { PUBLIC_FIELDS, SCREENS_PUBLIC } from "./copy/public.mjs";
import { SYSTEM_FIELDS, SCREENS_SYSTEM } from "./copy/system.mjs";
import { SYSTEM_INTERNAL_FIELDS, SYSTEM_STAFF_ERROR_FIELDS, isStaffErrorKey } from "./copy/system-internal.mjs";
import { PORTAL_FIELDS, SCREENS_PORTAL } from "./copy/portal.mjs";
import { PORTAL_SIGNIN_FIELDS } from "./copy/portal-signin.mjs";
import { PORTAL_SUPPORTER_FIELDS } from "./copy/portal-supporter.mjs";
import { PORTAL_COORD_FIELDS } from "./copy/portal-coord.mjs";
import { PORTAL_ADMIN_FIELDS } from "./copy/portal-admin.mjs";
import { PORTAL_HELP_FIELDS } from "./copy/portal-help.mjs";
import { APPLICATION_FIELDS, SCREENS_APPLICATIONS } from "./copy/applications.mjs";
import { APPLICATIONS_INTERNAL_FIELDS } from "./copy/applications-internal.mjs";
import { buildFields, buildMetaRows } from "./registry-build.mjs";
import { safeHref, linksIn, placeholdersIn, fill } from "./markup.mjs";
import { isLinkedImage } from "./image-link.mjs";
import { ICONS, ICON_KEYS } from "./icons.mjs";
import { TOKENS, CONTRAST_PAIRS } from "./theme.mjs";
import { TEMPLATES, VARIABLES } from "./email-templates.mjs";
import { campusOverlay } from "./campus-defaults.mjs";
import { CAMPUS } from "./campus.generated.mjs";

export const SCREENS = [...SCREENS_PUBLIC, ...SCREENS_APPLICATIONS, ...SCREENS_PORTAL, ...SCREENS_SYSTEM,
  { id: "meta", label: "Field Names and Help" }];

const SCREEN_IDS = new Set(SCREENS.map((s) => s.id));
const BASE_FIELDS = buildFields([...RECRUITMENT_FIELDS, ...RECRUITMENT_INTERNAL_FIELDS, ...PUBLIC_FIELDS, ...PORTAL_SIGNIN_FIELDS, ...PORTAL_FIELDS, ...PORTAL_SUPPORTER_FIELDS, ...PORTAL_COORD_FIELDS, ...PORTAL_ADMIN_FIELDS, ...PORTAL_HELP_FIELDS, ...APPLICATION_FIELDS, ...APPLICATIONS_INTERNAL_FIELDS, ...SYSTEM_INTERNAL_FIELDS, ...SYSTEM_STAFF_ERROR_FIELDS, ...SYSTEM_FIELDS]);

/* NAMES FOR THE NAMES: every field's, screen's, icon's, token's and email template's name is a
 * field itself (registry-build.mjs › buildMetaRows). */
const META_ROWS = buildMetaRows(BASE_FIELDS, SCREENS, { icons: ICONS, tokens: TOKENS, contrastPairs: CONTRAST_PAIRS, templates: TEMPLATES, variables: VARIABLES });
export const FIELDS = [...BASE_FIELDS, ...buildFields(META_ROWS)];
for (const f of FIELDS) if (!SCREEN_IDS.has(f.screen)) throw new Error(`content registry: ${f.key} belongs to no screen (${f.screen})`);
export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

/* Screens map to field groups; `status` and `errors` keys group under their own screens. */
export function fieldsForScreen(screenId) {
  return FIELDS.filter((f) => f.screen === screenId);
}

/* The campus overlay (multi-campus Phase 1, W6; site/shared/campus-defaults.mjs): for a campus
 * on the `empty` content profile, its own names and starting content stand where UW's defaults
 * stood. Empty for UW itself. The overlay's editor notes land on the fields they describe. */
const OVERLAY = campusOverlay(FIELD_BY_KEY);
for (const [k, note] of Object.entries(OVERLAY.helpNotes)) if (FIELD_BY_KEY[k]) FIELD_BY_KEY[k].help = note;

export function defaults() {
  const out = Object.fromEntries(FIELDS.map((f) => [f.key, f.default]));
  for (const [k, v] of Object.entries(OVERLAY.values)) if (FIELD_BY_KEY[k]) out[k] = v;
  return out;
}

/* Effective content = defaults overlaid with published overrides (unknown keys dropped). A required
 * text that arrives empty keeps its original wording — publishing refuses that, but a page must never
 * show a blank button or heading whatever the store holds. */
export function resolveContent(overrides) {
  const out = defaults();
  for (const [k, v] of Object.entries(overrides || {})) {
    const f = FIELD_BY_KEY[k];
    if (!f) continue;
    if (f.required && (typeof v !== "string" || !v.trim())) continue;
    out[k] = v;
  }
  return out;
}

/* WHICH WORDS ARE PUBLIC (the split, 15 November 2026). The published site carries only the
 * words a signed-out visitor can see: the public screens below, the portal's sign-in words, and
 * the names of public things. Everything else — the portal's working copy, the operations and
 * editor screens, the email templates' names — reaches the browser only through authenticated
 * API responses after sign-in. This one rule drives three places: registry-public.mjs holds
 * exactly the public fields, the public bundle filters by it, and the portal content action
 * serves its complement. A meta key (a name for a name) is public exactly when the thing it
 * names is public; icon and theme names name public design data, email names do not. */
export const PUBLIC_SCREEN_IDS = ["home", "panel", "response", "rights", "uptime", "apply", "join", "forms", "errors", "platform"];
const PUBLIC_SCREEN_SET = new Set(PUBLIC_SCREEN_IDS);
const PORTAL_PUBLIC_KEYS = new Set(["portal.meta.title", "portal.brand", "portal.brandImage", "portal.brandHome", "portal.skip", "portal.loading", "portal.loadingSlow", "portal.cancel", "portal.reload", "portal.reference", "portal.retry", "portal.failed.heading", "portal.failed.body", "portal.failed.today", "portal.boot.slowHeading", "portal.boot.slowBody", "portal.boot.failedHeading", "portal.boot.failedBody", "portal.boot.serverHeading", "portal.boot.serverBody", "testing.banner.public", "testing.banner.tools", "testing.note.button", "testing.note.heading", "testing.note.help", "testing.note.label", "testing.note.save", "testing.note.saved"]);

export function isPublicKey(key) {
  if (typeof key !== "string") return false;
  if (isStaffErrorKey(key)) return false;
  if (key.startsWith("meta.")) {
    const rest = key.slice(5);
    if (rest.startsWith("icon.") || rest.startsWith("theme.")) return true;
    if (rest.startsWith("email")) return false;
    if (rest.startsWith("screen.")) {
      const id = rest.slice(7).replace(/\.(label|help)$/, "");
      return PUBLIC_SCREEN_SET.has(id) || id === "portal" || id === "meta";
    }
    const under = rest.replace(/\.(label|help)$/, "");
    return under !== rest ? isPublicKey(under) : false;
  }
  if (PORTAL_PUBLIC_KEYS.has(key) || key.startsWith("portal.signin.") || key.startsWith("portal.setpassword.")) return true;
  const f = FIELD_BY_KEY[key];
  if (f) return PUBLIC_SCREEN_SET.has(f.screen);
  return PUBLIC_SCREEN_SET.has(key.split(".")[0]);
}

/* A stored content object (published overrides, say) with only its public entries kept. */
export function publicOnly(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) if (isPublicKey(k)) out[k] = v;
  return out;
}

/* THE STAFF-ONLY ERRORS (exposure fix 2, completed 30 November 2026). The "errors" screen
 * is public — any page's error box resolves its default from the browser's registry — but
 * the staff-only error codes (copy/system-internal.mjs › isStaffErrorKey, the portal's working
 * surfaces, each verified against the actions that can produce it) are internal in the one
 * rule above: isPublicKey refuses them, so the public bundle never carries their values,
 * the published browser registry does not hold their fields, and the signed-in content
 * channel serves the portal their defaults and published values as internal words. The
 * scan in test/exposure-fixes.test.mjs keeps the list honest in both directions: a code
 * named there that a public, recipient or applicant action starts producing fails the
 * checks, and so does a staff-only code left off it. */
export function isBundleInternalKey(key) {
  return isStaffErrorKey(key);
}

/* A stored content object as the public bundle carries it: the public entries only. */
export function bundleOnly(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) if (isPublicKey(k)) out[k] = v;
  return out;
}

/* The complement: only the internal entries. Applied to resolved content, so a signed-in
 * browser receives the internal words whole (its own registry no longer carries them). */
export function internalOnly(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) if (!isPublicKey(k)) out[k] = v;
  return out;
}

const URL_OK = (u) => !!safeHref(u);

/* The words the validators below refuse in: the editor.validate.* texts, themselves registry
 * fields, read from the content under validation where it carries them (a publish that edits
 * a message and breaks another text is refused in the new words) and from the defaults
 * otherwise. The browser's copies (lib/staff-data.js) read the same keys through t(). */
export function validationWords(data) {
  return (key, vars) => fill(data && typeof data[key] === "string" ? data[key] : FIELD_BY_KEY[key] && FIELD_BY_KEY[key].default, vars);
}

/* Validate one value against its field. Returns an array of { key, code, detail } problems. */
export function validateField(field, value, words = validationWords(null)) {
  const problems = [];
  /* Each problem carries a plain `message` beside its code and detail (the owner,
   * 22 November 2026): the field named as the editor names it, what is wrong, what to do. */
  const p = (code, detail = "", message) => problems.push({ key: field.key, code, detail, message });
  const name = field.label;
  switch (field.type) {
    case "text":
    case "para": {
      if (typeof value !== "string") { p("content.invalid", "must be text", words("editor.validate.notText", { name })); break; }
      if (field.required && !value.trim()) { p("content.required", "", words("editor.validate.required", { name })); break; }
      if (field.max && value.length > field.max) p("content.invalid", `longer than ${field.max} characters`, words("editor.validate.tooLong", { name, max: field.max }));
      /* Placeholders are optional (the owner, 17 November 2026): a text may drop any of them.
         The editors list a field's placeholders as ones that can be added; nothing refuses a
         save for leaving one out, so there is no keep-vars check here any more. */
      const allowed = new Set(field.vars || []);
      for (const l of linksIn(value)) {
        const ph = /^\{\{\s*([a-zA-Z0-9_]+)\s*\}\}$/.exec(l.href);
        if (ph && allowed.has(ph[1])) continue;   // filled from a validated setting at render time
        if (!URL_OK(l.href)) p("content.unsafe_link", l.href, words("editor.validate.unsafeLink", { name, href: l.href }));
      }
      for (const v of placeholdersIn(value)) if (!allowed.has(v)) p("content.invalid", `unknown placeholder {{${v}}}`, words("editor.validate.unknownPlaceholder", { name, placeholder: `{{${v}}}` }));
      if (/<\s*\/?\s*[a-z]/i.test(value)) p("content.invalid", words("editor.validate.detail.htmlTags"), words("editor.validate.htmlTags", { name }));
      break;
    }
    case "bool":
      if (typeof value !== "boolean") p("content.invalid", "must be on or off", words("editor.validate.boolInvalid", { name }));
      break;
    case "icon":
      if (!ICON_KEYS.includes(value)) p("content.invalid", "unknown icon", words("editor.validate.unknownIcon", { name }));
      break;
    case "url":
      if (!URL_OK(value)) p("content.unsafe_link", String(value), words("editor.validate.unsafeLink", { name, href: String(value) }));
      break;
    case "image": {
      if (!value || typeof value !== "object") { p("content.invalid", "missing image", words("editor.validate.missingImage", { name })); break; }
      const src = String(value.src || "");
      if (!/^\/(assets\/img\/[a-z0-9._-]+|api\/public\/asset\/[a-f0-9]{64})$/i.test(src) && !isLinkedImage(src)) p("content.image_invalid", `image must be a site image, an uploaded asset, or a pasted Google Drive or ${CAMPUS.campus.operatorName} link`, words("editor.validate.imageInvalid", { name, operator: CAMPUS.campus.operatorName }));
      if (typeof value.alt !== "string" || value.alt.length > 250) p("content.alt_required", words("editor.validate.detail.alt"), words("editor.validate.altInvalid", { name }));
      break;
    }
    case "order": {
      const opts = field.options || [];
      if (!Array.isArray(value) || value.length !== opts.length || !opts.every((o) => value.includes(o))) p("content.invalid", "must list every section once", words("editor.validate.orderInvalid", { name }));
      break;
    }
    case "list": {
      if (!Array.isArray(value)) { p("content.invalid", "must be a list", words("editor.validate.listInvalid", { name })); break; }
      if (field.max && value.length > field.max) p("content.invalid", `at most ${field.max} items`, words("editor.validate.listTooLong", { name, max: field.max }));
      value.forEach((item, i) => {
        if (!item || typeof item !== "object") { p("content.invalid", `item ${i + 1} is empty`, words("editor.validate.itemEmpty", { item: i + 1, name })); return; }
        for (const [k, t] of Object.entries(field.item || {})) {
          const v = item[k];
          if (typeof v !== "string") p("content.invalid", `item ${i + 1}: ${k} must be text`, words("editor.validate.itemNotText", { item: i + 1, name, part: k }));
          else {
            if (v.length > (field.itemMax || 1200)) p("content.invalid", `item ${i + 1}: ${k} is too long`, words("editor.validate.itemTooLong", { item: i + 1, name, part: k }));
            if (t === "url" && v && !URL_OK(v)) p("content.unsafe_link", v, words("editor.validate.itemUnsafeLink", { item: i + 1, name, href: v }));
            if (t === "icon" && !ICON_KEYS.includes(v)) p("content.invalid", `item ${i + 1}: unknown icon`, words("editor.validate.itemUnknownIcon", { item: i + 1, name }));
            for (const l of linksIn(v)) if (!URL_OK(l.href)) p("content.unsafe_link", l.href, words("editor.validate.itemUnsafeLink", { item: i + 1, name, href: l.href }));
          }
        }
      });
      break;
    }
    case "number":
      if (!Number.isFinite(value)) p("content.invalid", "must be a number", words("editor.validate.numberInvalid", { name }));
      break;
    default:
      p("content.invalid", "unknown field type", words("editor.validate.unknownType", { name }));
  }
  return problems;
}

export function validateContent(overrides) {
  const words = validationWords(overrides);
  const problems = [];
  for (const [k, v] of Object.entries(overrides || {})) {
    const f = FIELD_BY_KEY[k];
    if (!f) { problems.push({ key: k, code: "content.invalid", detail: "not an editable key",
      message: words("editor.validate.unknownKey", { key: k }) }); continue; }
    problems.push(...validateField(f, v, words));
  }
  return problems;
}
