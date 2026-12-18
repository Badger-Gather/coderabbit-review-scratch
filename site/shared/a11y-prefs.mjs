/* Accessibility settings — the visitor's own display choices (the owner, 30 November 2026).
 *
 * One pure module, read three ways: the panel (assets/js/lib/a11y.js) writes and reads the
 * choices, the small head script in every page applies them before first paint, and the tests
 * (test/a11y-prefs.test.mjs) prove the rules. Nothing here touches the DOM or storage: callers
 * hand in the raw stored text and the system preferences, and get back choices they can trust.
 *
 * The rules (research of record: A11Y-SETTINGS-PANEL-RESEARCH-2026-11-30.md §2):
 *   - precedence: accessible default, then the visitor's system preference, then an explicit
 *     panel choice, which overrides only its own dimension — with one exception the owner
 *     ruled on 30 November 2026: the colour theme's default is light, and dark comes only
 *     from a choice the visitor made (the panel's Dark, or its Follow system); the system's
 *     dark preference alone never turns the site dark;
 *   - choices persist in first-party localStorage under one versioned key, are validated
 *     against the allowed values before they are applied, and are never sent anywhere;
 *   - Reset removes every stored choice, so the defaults and the system apply again.
 */

export const A11Y_STORAGE_KEY = "spill-a11y-v1";
export const A11Y_STORAGE_VERSION = 1;

export const A11Y_TEXT_SIZES = [100, 125, 150];
export const A11Y_THEMES = ["system", "light", "dark"];
export const A11Y_MOTIONS = ["system", "reduce"];

/* The defaults: the site as it already is. Motion and contrast follow the visitor's system
 * where the system has a say; the colour theme does not — its default is light (the owner's
 * rule above), and a stored "system" theme is a choice the visitor made in the panel, so it
 * still follows their system. The designed focus outline is ON by default (accessibility
 * audit F-8, Q-1206): a visitor who has not found the setting still gets the drawn indicator,
 * and an explicit choice — in the panel, or the per-account Focus Outline choice it shares a
 * switch with (migration 081) — still turns it off or on for that person alone. */
export const A11Y_DEFAULTS = Object.freeze({
  textSize: 100,
  contrast: false,
  theme: "light",
  motion: "system",
  spacing: false,
  underlineLinks: false,
  focusOutline: true,
});

const BOOL_FIELDS = ["contrast", "spacing", "underlineLinks", "focusOutline"];

/* Stored text (or an already-parsed value) in, trusted choices out. Anything missing, of the
 * wrong type, or outside the allowed values falls back to the default for that one field —
 * one bad field never discards the rest, and a wrong version discards everything. */
export function validateA11yPrefs(raw) {
  let data = raw;
  if (typeof raw === "string") {
    try { data = JSON.parse(raw); } catch { return { ...A11Y_DEFAULTS }; }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ...A11Y_DEFAULTS };
  if (data.v !== A11Y_STORAGE_VERSION) return { ...A11Y_DEFAULTS };
  const out = { ...A11Y_DEFAULTS };
  if (A11Y_TEXT_SIZES.includes(data.textSize)) out.textSize = data.textSize;
  if (A11Y_THEMES.includes(data.theme)) out.theme = data.theme;
  if (A11Y_MOTIONS.includes(data.motion)) out.motion = data.motion;
  for (const f of BOOL_FIELDS) if (typeof data[f] === "boolean") out[f] = data[f];
  return out;
}

/* True when the choices carry at least one explicit stored field (used to tell "never opened
 * the panel" from "chose the defaults on purpose" — both resolve the same way today). */
export function hasStoredA11yPrefs(raw) {
  let data = raw;
  if (typeof raw === "string") {
    try { data = JSON.parse(raw); } catch { return false; }
  }
  return !!data && typeof data === "object" && !Array.isArray(data) && data.v === A11Y_STORAGE_VERSION
    && Object.keys(data).some((k) => k !== "v");
}

/* Choices in, the stored text out (versioned, only the known fields). */
export function serializeA11yPrefs(prefs) {
  const p = validateA11yPrefs({ v: A11Y_STORAGE_VERSION, ...prefs });
  return JSON.stringify({ v: A11Y_STORAGE_VERSION, ...p });
}

/* What the page should actually do, given the choices and the visitor's system preferences
 * ({ dark, reduceMotion, moreContrast } — each true/false). An explicit panel choice wins
 * over the system on its own dimension only; a stored "system" follows the system. For the
 * theme, "system" is no longer the default, so it reaches here only as a stored choice. */
export function resolveA11yPrefs(prefs, system = {}) {
  const raw = prefs && typeof prefs === "object" && !Array.isArray(prefs) ? prefs : {};
  const p = validateA11yPrefs({ v: A11Y_STORAGE_VERSION, ...raw });
  return {
    textSize: p.textSize,
    /* Higher contrast has no "system" choice in the panel: until the visitor picks one,
     * the system's own contrast preference is what applies. */
    contrast: typeof raw.contrast === "boolean" ? raw.contrast : !!system.moreContrast,
    dark: p.theme === "dark" || (p.theme === "system" && !!system.dark),
    theme: p.theme,
    reduceMotion: p.motion === "reduce" || (p.motion === "system" && !!system.reduceMotion),
    motion: p.motion,
    spacing: p.spacing,
    underlineLinks: p.underlineLinks,
    focusOutline: p.focusOutline,
  };
}

/* The Comfortable spacing preset, at or under the values WCAG 1.4.12 requires a page to
 * survive, so the preset is safe by construction: line height 1.5, letter spacing 0.12em,
 * word spacing 0.16em. base.css applies exactly these under html.a11y-spacing. */
export const A11Y_SPACING = Object.freeze({ lineHeight: 1.5, letterSpacingEm: 0.12, wordSpacingEm: 0.16 });
