/* The Accessibility settings panel — its core logic, RUN, and its wiring, READ.
 *
 * WHY THIS EXISTS. The panel's failure modes are quiet ones: a stored value
 * outside the allowed lists being trusted (a corrupt record restyles every
 * page, before first paint, forever), a precedence slip (an explicit choice
 * losing to the system, or a dimension the person never touched stopping
 * following their system), and the two switches problem — the panel's
 * Stronger focus outline and the per-person focus-outline account setting
 * becoming two stored fields that disagree. So the A11Y-CORE block is lifted
 * out of repo/assets/js/a11y.js and RUN over its tables, and the wiring that
 * carries the panel (index.html's tags, the build's versioned list, the
 * fold's inline lists, the footer's button, the statement's text) is read
 * and asserted, the way the integrity gate reads the fold pairing.
 *
 * NO SERVER, NO BROWSER. The panel really painting, at two widths, was
 * exercised against the dev rig when the feature was built and is recorded
 * in its handoff.
 */

import fs from "node:fs";
import path from "node:path";
import { REPO } from "./where.mjs";

const results = [];
const ok = (c, s) => { results.push([!!c, s]); console.log(`  ${c ? "ok  " : "FAIL"}  ${s}`); };

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const a11ySrc = read("assets/js/a11y.js");

/* ---- lift and run the core ---- */
const m = a11ySrc.match(/\/\* A11Y-CORE:START[\s\S]*?\*\/([\s\S]*?)\/\* A11Y-CORE:END \*\//);
ok(!!m, "a11y.js carries the A11Y-CORE block between its markers");
let core = null;
if (m) {
  core = new Function(`${m[1]}; return { KEY: A11Y_KEY, validate: a11yValidate, effective: a11yEffective };`)();
}
ok(!!core, "the A11Y-CORE block runs standing alone (no DOM, no storage)");

if (core) {
  ok(core.KEY === "bsi_a11y_v1", "the storage key is the versioned bsi_a11y_v1");

  /* validation: allowed values survive, everything else is dropped */
  const v = core.validate({ text: 125, theme: "dark", motion: "reduce", contrast: true, spacing: false, links: true, focus: true });
  ok(v.text === 125 && v.theme === "dark" && v.motion === "reduce" && v.contrast === true && v.spacing === false && v.links === true && v.focus === true,
    "validate keeps every allowed value");
  const bad = core.validate({ text: 200, theme: "blue", motion: "spin", contrast: "yes", spacing: 1, links: null, focus: "on", other: 1 });
  ok(Object.keys(bad).length === 0, "validate drops out-of-list values and unknown fields, all of them");
  ok(Object.keys(core.validate(null)).length === 0 && Object.keys(core.validate("junk")).length === 0,
    "validate treats a missing or non-object record as no choices");

  /* precedence: default, then system, then the explicit choice */
  const sysDark = { dark: true, reducedMotion: true, moreContrast: true };
  const sysPlain = { dark: false, reducedMotion: false, moreContrast: false };
  const dflt = core.effective({}, sysPlain);
  ok(dflt.text === 100 && dflt.theme === "light" && dflt.contrast === false && dflt.motionReduced === false && !dflt.spacing && !dflt.links && !dflt.focus,
    "no choices and a plain system give the accessible defaults");
  const fromSys = core.effective({}, sysDark);
  ok(fromSys.theme === "light" && fromSys.themeChoice === "light" && fromSys.contrast === true && fromSys.motionReduced === true,
    "with no panel choice, the colour theme stays at the site's light default while contrast and reduced motion follow the system");
  const sysChosen = core.effective({ theme: "system" }, sysDark);
  ok(sysChosen.theme === "dark" && sysChosen.themeChoice === "system",
    "System picked in the panel follows the device again, dark scheme included");
  const explicit = core.effective({ theme: "light", contrast: false, motion: "reduce" }, sysDark);
  ok(explicit.theme === "light" && explicit.contrast === false && explicit.motionReduced === true,
    "an explicit panel choice overrides the system on its own dimension only");
  const mixed = core.effective({ theme: "dark" }, sysPlain);
  ok(mixed.theme === "dark" && mixed.contrast === false && mixed.motionReduced === false,
    "a choice on one dimension leaves the others following the system");
  const sized = core.effective({ text: 150, focus: true }, sysPlain);
  ok(sized.text === 150 && sized.focus === true, "text size and the focus outline choice pass through");

  /* the focus-outline integration point: ONE stored field, one API */
  ok(/focus/.test(core.KEY) === false && a11ySrc.includes('saved[name]') && a11ySrc.includes('"focus"'),
    "the focus choice lives in the one record under the one key");
}

/* ---- the wiring that carries the panel ---- */
const idx = read("index.html");
ok(idx.includes('<script src="assets/js/config.js"></script>\n<script src="assets/js/a11y.js"></script>'),
  "index.html loads a11y.js synchronously, directly after config.js (before first paint)");
ok(idx.includes('href="assets/css/a11y.css"'), "index.html loads a11y.css");

const build = fs.readFileSync(path.join(REPO, "..", "ops", "build_public.mjs"), "utf8");
ok(build.includes('"assets/js/a11y.js"') && build.includes('"assets/css/a11y.css"'),
  "the build versions a11y.js and a11y.css with the rest of the shell");

const fold = read("scripts/fold_preview.py");
ok(fold.includes('"assets/css/a11y.css"') && fold.includes('"assets/js/a11y.js"'),
  "the fold inlines a11y.css and a11y.js (a sheet or script it skips would silently vanish)");

const shell = read("assets/js/ui/shell.js");
ok(shell.includes('chrome:footerA11y') && shell.includes("BSI_A11Y"),
  "the footer carries the Accessibility button, wired to the panel");

ok(!/analytics|sendBeacon|gtag/i.test(a11ySrc.replace(/never sent anywhere[\s\S]{0,200}/, "")) || !/sendBeacon\(|gtag\(/.test(a11ySrc),
  "a11y.js never sends the values anywhere (no beacon, no analytics call)");
ok(a11ySrc.includes("saved on this device"), "the panel says the values are saved on this device");
ok(a11ySrc.includes('aria-label", "Accessibility settings"') || a11ySrc.includes('"Accessibility settings"'),
  "the floating button carries the name Accessibility settings");

/* ---- the statement the panel links to: Nicholas's text, verbatim ---- */
const legal = JSON.parse(read("modules/legal.json"));
const accessText = (legal.access || []).map((s) => `${s.h}\n${s.html}`).join("\n");
for (const phrase of [
  "1. Accessibility Commitment",
  "2. Accessibility Responsibilities",
  "3. Accessibility Assistance",
  "committed to providing accessible digital content and services to individuals with disabilities",
  "Support Badger Supports, Inc.",
  "Web Content Accessibility Guidelines (WCAG) 2.1, Level AA as the binding standard, and WCAG 2.2, Level AA, as its technical accessibility target",
  "responsible for the Website's technical operation and accessibility features",
  "Requests will be reviewed and directed to the appropriate organization for assistance.",
  "Nothing in this statement limits applicable accessibility rights or legal obligations.",
  "accessibility@badgersupports.org",
]) {
  ok(accessText.includes(phrase), `the Accessibility Statement carries the supplied text: "${phrase.slice(0, 60)}…"`);
}
ok((legal.access || []).length === 3, "the Accessibility Statement is the supplied three sections, no more");
ok(!accessText.includes("admin@badgersupports.org"), "the statement names the one reconciled contact, not the old admin address");
ok(a11ySrc.includes("mailto:accessibility@badgersupports.org"), "the panel's report link uses the statement's own contact address");

/* ---- the one-choice seam, both directions, no loop (30 November 2026) ---- */
const appSrc = read("assets/js/app.js");
ok(a11ySrc.includes("onFocusChange"), "the panel offers the focus change hook the account side registers (onFocusChange)");
ok(a11ySrc.includes("focusFromAccount"), "a set() from the account side is marked, so it cannot fire the hook and loop");
ok(a11ySrc.includes("notifyFocusChange()"), "a panel-side focus change reports through the hook");
ok(appSrc.includes("BSI_A11Y.onFocusChange(panelFocusChoiceChanged)"), "app.js registers its panel handler on the hook");
const handlerAt = appSrc.indexOf("function panelFocusChoiceChanged");
ok(handlerAt >= 0, "app.js carries the panel-to-account handler");
const handler = handlerAt >= 0 ? appSrc.slice(handlerAt, handlerAt + 1200) : "";
ok(handler.includes('api("me.focusOutline.set"'), "the panel handler saves through me.focusOutline.set, the My Account action");
ok(handler.includes("applyFocusOutline(!!SESSION.user.focusOutline)"), "a refused or failed panel save puts both switches back to the account value");
ok(appSrc.includes('window.BSI_A11Y.set("focus", !!on)'), "the account side still pushes its answer into the panel record (applyFocusOutline)");

const fail = results.filter(([c]) => !c).length;
console.log(`\n${results.length - fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
