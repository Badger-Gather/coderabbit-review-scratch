/* Accessibility settings — the pure rules (shared/a11y-prefs.mjs): stored values are validated
 * against the allowed lists before they are ever applied, one bad field never discards the
 * rest, a wrong storage version discards everything, and the precedence is the research's —
 * accessible default, then the visitor's system preference, then an explicit panel choice
 * overriding only its own dimension. Reset is the caller removing the key; with nothing
 * stored, validation returns the defaults and resolution follows the system — except the
 * colour theme, whose default is light (the owner's rule of 30 November 2026), so a first
 * visit is light whatever the system says. */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  A11Y_STORAGE_KEY, A11Y_STORAGE_VERSION, A11Y_DEFAULTS, A11Y_SPACING,
  validateA11yPrefs, serializeA11yPrefs, resolveA11yPrefs, hasStoredA11yPrefs,
} from "../site/shared/a11y-prefs.mjs";

test("the storage key is versioned, and the defaults are the site as it already is", () => {
  assert.equal(A11Y_STORAGE_KEY, `spill-a11y-v${A11Y_STORAGE_VERSION}`);
  assert.deepEqual({ ...A11Y_DEFAULTS }, {
    textSize: 100, contrast: false, theme: "light", motion: "system",
    spacing: false, underlineLinks: false, focusOutline: true,
  });
});

test("nothing stored, or unreadable stored text, validates to the defaults", () => {
  for (const raw of [null, undefined, "", "not json", "[]", "42", '"dark"', "{}"])
    assert.deepEqual(validateA11yPrefs(raw), { ...A11Y_DEFAULTS }, JSON.stringify(raw));
});

test("a wrong storage version discards everything, so an old shape can never apply", () => {
  assert.deepEqual(validateA11yPrefs({ v: 99, textSize: 150, theme: "dark" }), { ...A11Y_DEFAULTS });
  assert.deepEqual(validateA11yPrefs(JSON.stringify({ v: 0, focusOutline: true })), { ...A11Y_DEFAULTS });
});

test("valid stored values survive; each invalid field falls back on its own", () => {
  const out = validateA11yPrefs(JSON.stringify({
    v: A11Y_STORAGE_VERSION, textSize: 125, theme: "dark", motion: "reduce",
    spacing: true, underlineLinks: true, focusOutline: true, contrast: true,
  }));
  assert.deepEqual(out, { textSize: 125, contrast: true, theme: "dark", motion: "reduce", spacing: true, underlineLinks: true, focusOutline: true });

  const mixed = validateA11yPrefs({ v: A11Y_STORAGE_VERSION, textSize: 200, theme: "purple", motion: "spin", spacing: "yes", focusOutline: 1, contrast: true });
  assert.deepEqual(mixed, { ...A11Y_DEFAULTS, contrast: true }, "only the one valid field survives");
});

test("serializing writes only the known fields, with the version", () => {
  const text = serializeA11yPrefs({ textSize: 150, theme: "light", bogus: "x", focusOutline: true });
  const parsed = JSON.parse(text);
  assert.equal(parsed.v, A11Y_STORAGE_VERSION);
  assert.equal(parsed.textSize, 150);
  assert.equal(parsed.theme, "light");
  assert.equal(parsed.focusOutline, true);
  assert.equal("bogus" in parsed, false);
  assert.deepEqual(validateA11yPrefs(text), { ...A11Y_DEFAULTS, textSize: 150, theme: "light", focusOutline: true });
});

test("precedence: the system fills a dimension until an explicit choice replaces it, on that dimension only", () => {
  const system = { dark: true, reduceMotion: true, moreContrast: true };
  const fromSystem = resolveA11yPrefs(null, system);
  assert.equal(fromSystem.dark, false, "no choice: the theme stays light, whatever the system says (the owner's rule)");

  const followSystem = resolveA11yPrefs({ theme: "system" }, system);
  assert.equal(followSystem.dark, true, "an explicit Follow system choice still follows the system's dark");
  const followSystemLight = resolveA11yPrefs({ theme: "system" }, { dark: false, reduceMotion: false, moreContrast: false });
  assert.equal(followSystemLight.dark, false, "and a light system under the same choice stays light");
  assert.equal(fromSystem.reduceMotion, true, "no choice: the system's reduced motion applies");
  assert.equal(fromSystem.contrast, true, "no choice: the system's higher contrast applies");
  assert.equal(fromSystem.textSize, 100);

  const explicit = resolveA11yPrefs({ theme: "light", motion: "system", contrast: false }, system);
  assert.equal(explicit.dark, false, "an explicit Light overrides the system's dark");
  assert.equal(explicit.reduceMotion, true, "motion still follows the system — the theme choice changed nothing else");
  assert.equal(explicit.contrast, false, "an explicit off overrides the system's contrast");

  const chosen = resolveA11yPrefs({ theme: "dark", motion: "reduce" }, { dark: false, reduceMotion: false, moreContrast: false });
  assert.equal(chosen.dark, true, "an explicit Dark applies on a light system");
  assert.equal(chosen.reduceMotion, true, "an explicit Reduce applies on a moving system");
  assert.equal(chosen.contrast, false, "and the system's plain contrast still applies elsewhere");
});

test("hasStoredA11yPrefs tells a stored choice from none, and from a corrupt one", () => {
  assert.equal(hasStoredA11yPrefs(null), false);
  assert.equal(hasStoredA11yPrefs("junk"), false);
  assert.equal(hasStoredA11yPrefs(JSON.stringify({ v: A11Y_STORAGE_VERSION })), false, "a version alone is not a choice");
  assert.equal(hasStoredA11yPrefs(serializeA11yPrefs({ textSize: 125 })), true);
});

test("the comfortable spacing preset sits at or under the WCAG 1.4.12 tolerance values", () => {
  assert.ok(A11Y_SPACING.lineHeight >= 1.5);
  assert.ok(A11Y_SPACING.letterSpacingEm <= 0.12);
  assert.ok(A11Y_SPACING.wordSpacingEm <= 0.16);
});
