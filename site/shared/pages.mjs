/* The public information pages: How it works, Confidentiality, Testimonials, Resources, Get involved,
 * About, Alumni, Version History, and the three policies in the footer. Each is its own page, drawn by one template
 * (site/info/index.html) from the same editable text (the `panel.*` keys). The addresses are rewritten
 * to the template in netlify.toml and by ops/dev-server.mjs; both read this list.
 *
 * `id` is the old pop-up name, so a link written as "#privacy" in published text, or an old
 * "/#privacy" address, still reaches the page. The three policies (`policy: true`) open as pop-ups over the page that
 * links to them (lib/policy-popup.js); their own addresses draw the policy in this template like every
 * other information page. */

export const INFO_PAGES = [
  { id: "how", path: "/how-it-works/", icon: "info" },
  { id: "confidential", path: "/confidentiality/", icon: "lock" },
  { id: "testimonials", path: "/testimonials/", icon: "quote" },
  { id: "resources", path: "/resources/", icon: "compass" },
  { id: "explore", path: "/explore/", icon: "search" },
  { id: "involved", path: "/get-involved/", icon: "hand" },
  { id: "about", path: "/about/", icon: "users" },
  { id: "history", path: "/history/", icon: "book", nav: false },
  { id: "alumni", path: "/alumni/", icon: "star", nav: false },   // reached from About, not the top bar (owner, 10 Oct 2026)
  { id: "changelog", path: "/changelog/", icon: "book", nav: false },   // the displayed version history (SPILL-CHANGELOG-OPEN-5): its body is a projection of docs/CHANGELOG.md, reached from the footer
  { id: "privacy", path: "/privacy/", icon: "shield", policy: true },
  { id: "terms", path: "/terms/", icon: "book", policy: true },
  { id: "accessibility", path: "/accessibility/", icon: "eye", policy: true },
];

export const INFO_PAGE_IDS = INFO_PAGES.map((p) => p.id);
export const infoPage = (id) => INFO_PAGES.find((p) => p.id === id) || null;
export const infoPath = (id) => (infoPage(id) || { path: "/" }).path;

/* "/about", "/about/" and "/about/index.html" are all About. */
export function infoPageForPath(pathname) {
  const p = String(pathname || "").replace(/index\.html$/, "").replace(/\/?$/, "/");
  return INFO_PAGES.find((x) => x.path === p) || null;
}
