/* gates/ctl-border.mjs — the .ctl control edge holds 3:1 against the grounds it sits on.
   =============================================================================
   CON-08 (accessibility audit, 30 November 2026): .ctl borders were --line #E8E0D4 —
   1.31:1 on white, 1.22:1 on the cream page ground — under the 3:1 floor WCAG 1.4.11
   sets for the visual information that identifies a component. The fix gave .ctl its
   own token, --border-ctl in tokens.css, and left the decorative hairline --line
   exactly as it was. This gate holds both halves of that:

     1. --border-ctl's colour measures at least 3:1 against white (--surface-card,
        .ctl's own ground) and against --cream (the page ground).       P0 ctl-contrast
     2. .ctl in components.css draws its border from --border-ctl, not from --border
        (which is --line).                                               P0 ctl-token
     3. --line still measures #E8E0D4: the hairline was not darkened to
        pass this gate.                                                  P0 line-moved

   Contrast is the WCAG relative-luminance ratio, computed from the hex values
   tokens.css declares — no rendering, no browser.
*/
import { readFileSync } from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const tokens = readFileSync(path.join(ROOT, "repo/assets/css/tokens.css"), "utf8");
const components = readFileSync(path.join(ROOT, "repo/assets/css/components.css"), "utf8");

const F = [];
const find = (code, what, detail) => F.push({ sev: "P0", code, what, detail });

const tokenHex = (name) => {
  const m = new RegExp(name.replace(/-/g, "\\-") + "\\s*:[^;]*?(#[0-9A-Fa-f]{6})").exec(tokens);
  return m ? m[1].toUpperCase() : null;
};
const lum = (hex) => {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const ctl = tokenHex("--border-ctl");
const cream = tokenHex("--cream");
const line = tokenHex("--line");
const white = "#FFFFFF";

if (!ctl) find("ctl-token", "--border-ctl is not declared in tokens.css", "declare it as a full border whose colour clears 3:1 on white and on cream");
else {
  for (const [ground, hex] of [["white", white], ["cream (--cream)", cream]]) {
    if (!hex) { find("ctl-contrast", `--border-ctl cannot be measured against ${ground}: the ground token was not found`, ""); continue; }
    const r = ratio(ctl, hex);
    console.log(`ctl-border: --border-ctl ${ctl} on ${ground} ${hex} — ${r.toFixed(2)}:1`);
    if (r < 3) find("ctl-contrast", `--border-ctl ${ctl} measures ${r.toFixed(2)}:1 on ${ground}`, "WCAG 1.4.11 sets a 3:1 floor for a component boundary; darken --border-ctl in tokens.css");
  }
}
const ctlRule = /\.ctl\s*\{[^}]*\}/.exec(components);
if (!ctlRule || !/border:\s*var\(--border-ctl\)/.test(ctlRule[0]))
  find("ctl-token", ".ctl does not draw its border from var(--border-ctl)", "components.css's .ctl rule must read border: var(--border-ctl), so the measured token is the drawn one");
if (line !== "#E8E0D4")
  find("line-moved", `--line is ${line}, not the decorative hairline #E8E0D4`, "CON-08 darkened .ctl's own token only; --line stays the hairline every other rule was drawn against");

if (!F.length) console.log("no findings — the .ctl edge clears 3:1 on white and on cream, and --line is unchanged");
F.forEach((f) => console.log(f.sev + " [" + f.code + "] " + f.what + (f.detail ? "\n     — " + f.detail : "")));
console.log("\n" + F.length + " findings (" + F.length + " P0, 0 P1, 0 P2)");
