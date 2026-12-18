/* The published theme, applied in the page. The theme's variables used to arrive as a stylesheet
 * served by a function (/api/public/theme.css) that every page waited on before it could paint —
 * 524 bytes, uncacheable, with a measured 5.3 s tail (speed audit, 26 November 2026). The bundle
 * every page already loads carries the same published theme (netlify/lib/content.mjs >
 * publishedBundle), so the variables are written into a <style> in the head from that copy instead:
 * the exact text themeCss() served, from the same shared module, so a theme republish is picked
 * up on the next page load exactly as before — and no page fetches a stylesheet from a function.
 * Until the bundle answers, base.css's defaults (the same values) hold. */

import { themeCss } from "/shared/theme.mjs";

let styleEl = null;

/* themeData is the published theme scope's data (bundle.theme). */
export function applyTheme(themeData) {
  if (!themeData || typeof themeData !== "object") return;
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "spill-theme";
    document.head.appendChild(styleEl);
  }
  const css = themeCss(themeData);
  if (styleEl.textContent !== css) styleEl.textContent = css;
}
