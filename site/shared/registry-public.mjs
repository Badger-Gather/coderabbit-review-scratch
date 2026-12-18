/* THE PUBLIC CONTENT REGISTRY — the browser's registry, holding only the words a signed-out
 * visitor can see (the split, 15 November 2026; the rule is registry.mjs › isPublicKey, and a
 * check keeps the two in step). The full registry stays on the server: the portal's working
 * copy, the operations and editor screens and the email templates' names reach the browser
 * only through authenticated API responses after sign-in, merged in by content.js.
 *
 * Same shape as registry.mjs: FIELDS, FIELD_BY_KEY, SCREENS, defaults(), resolveContent(). */

import { RECRUITMENT_FIELDS } from "./copy/recruitment.mjs";
import { PUBLIC_FIELDS, SCREENS_PUBLIC } from "./copy/public.mjs";
import { SYSTEM_FIELDS, SCREENS_SYSTEM } from "./copy/system.mjs";
import { PORTAL_SIGNIN_FIELDS } from "./copy/portal-signin.mjs";
import { APPLICATION_FIELDS, SCREENS_APPLICATIONS } from "./copy/applications.mjs";
import { buildFields, buildMetaRows } from "./registry-build.mjs";
import { campusOverlay } from "./campus-defaults.mjs";
import { ICONS } from "./icons.mjs";
import { TOKENS, CONTRAST_PAIRS } from "./theme.mjs";

export const SCREENS = [...SCREENS_PUBLIC,
  ...SCREENS_APPLICATIONS.filter((s) => ["apply", "join", "forms"].includes(s.id)),
  { id: "portal", label: "Portal — shared" },
  ...SCREENS_SYSTEM.filter((s) => s.id === "errors"),
  { id: "meta", label: "Field Names and Help" }];

const BASE_FIELDS = buildFields([...RECRUITMENT_FIELDS, ...PUBLIC_FIELDS, ...PORTAL_SIGNIN_FIELDS, ...APPLICATION_FIELDS, ...SYSTEM_FIELDS]);

/* Names for the public names only: no email templates or variables (internal), so no meta rows
 * for them are generated here. */
const META_ROWS = buildMetaRows(BASE_FIELDS, SCREENS, { icons: ICONS, tokens: TOKENS, contrastPairs: CONTRAST_PAIRS });
export const FIELDS = [...BASE_FIELDS, ...buildFields(META_ROWS)];
export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

export function fieldsForScreen(screenId) {
  return FIELDS.filter((f) => f.screen === screenId);
}

/* The campus overlay, as in registry.mjs (multi-campus Phase 1, W6): a non-UW campus's public
 * words start as its own. Empty for UW itself. */
const OVERLAY = campusOverlay(FIELD_BY_KEY);
for (const [k, note] of Object.entries(OVERLAY.helpNotes)) if (FIELD_BY_KEY[k]) FIELD_BY_KEY[k].help = note;

export function defaults() {
  const out = Object.fromEntries(FIELDS.map((f) => [f.key, f.default]));
  for (const [k, v] of Object.entries(OVERLAY.values)) if (FIELD_BY_KEY[k]) out[k] = v;
  return out;
}

/* Effective public content = defaults overlaid with published overrides (unknown keys
 * dropped). A required text that arrives empty keeps its original wording. */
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
