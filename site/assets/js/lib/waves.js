/* The soft double wave along the lower edge of a pastel band: the band's colour over a lighter one, like milk lapping.
 * First on the announcement pop-ups (lib/announcements.js); then the information pages' headings and the policy
 * pop-ups (the owner, 16 October 2026: "replace the gradient here (but preserve it for future use) with the waves we
 * used in the pop up") and the portal's page headings ("some of the waves and more color of pop to appear in the
 * portal as well"); then the response, onboarding and status pages (pageBand, below), the form sheets' heads and the
 * portal's sign-in card. Stretched to the width of what it edges. Colours come from CSS (base.css › waves): --wave-band
 * for the band, --wave-under for what lies below it. */

const WAVES = [
  ["wave-back", "M0 0H400V22C366 12 334 12 300 22S234 32 200 22S134 12 100 22S34 32 0 22Z"],
  ["wave-fill", "M0 0H400V16C366 26 334 26 300 16S234 6 200 16S134 26 100 16S34 6 0 16Z"],
];

export function wave(className = "") {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ class: `wave ${className}`.trim(), viewBox: "0 0 400 34", preserveAspectRatio: "none", "aria-hidden": "true", focusable: "false" })) svg.setAttribute(k, v);
  for (const [cls, d] of WAVES) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("class", cls);
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}

/* A public page's band (the owner, 17 October 2026: "I also want the private link response page to be as stylized with
 * the waves as well, try to see where else is missing waves"; the homepage keeps none): the pastel band behind the top
 * of the page — the logo, then whatever the page marks `.band-end` (its heading and opening words), or the logo alone
 * when nothing is marked — ending --band-pad under it with the waves along its lower edge, as the portal's pages open
 * (portal/ui.js › fitBand). The page's own boxes start below the wave (base.css › a page's band). Call `fit()` (returned)
 * after redrawing the page; a change in the page's size fits it again by itself. */
export function pageBand() {
  const band = document.createElement("div");
  band.className = "page-band";
  band.setAttribute("aria-hidden", "true");
  band.appendChild(wave("page-wave"));
  document.body.prepend(band);
  document.body.classList.add("has-band");
  const header = document.querySelector("body > header");
  const fit = () => {
    const marked = document.querySelector("main .band-end");
    if (header) header.classList.toggle("band-end", !marked);
    const end = marked || header;
    if (!end) return;
    const pad = parseFloat(getComputedStyle(document.body).getPropertyValue("--band-pad")) || 18;
    band.style.setProperty("--band-h", `${Math.round(pageTop(end) + end.offsetHeight + pad)}px`);
  };
  let resizeFrame = null;
  new ResizeObserver(() => {
    if (resizeFrame !== null) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = null; fit(); });
  }).observe(document.body);
  if (document.fonts) document.fonts.ready.then(fit);   // the title's own font can change its height
  fit();
  return fit;
}
// Laid-out positions, not drawn ones, so nothing a page does as it arrives can move the band.
function pageTop(el) { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; }
