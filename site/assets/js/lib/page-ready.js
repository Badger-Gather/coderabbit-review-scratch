/* The page has its words (base.css › moving between pages). Drawn before the browser first painted it, which is the
 * usual case (the page's script blocks rendering, and draws from the words this tab last loaded: lib/api.js ›
 * cachedBundle), it is simply there, and the cross-fade from the last page was the whole transition. Drawn after
 * (the first page in a tab, which waits for the words, or a browser that paints before the script runs), it fades in
 * once. The owner, 16 October 2026: "the entire site goes blank for a sec, and then the animation plays it, that is
 * really jarring and unecessary". */

export function pageReady() {
  const body = document.body;
  if (!body.classList.contains("await-ready")) return;
  const painted = typeof performance !== "undefined" && performance.getEntriesByType && performance.getEntriesByType("paint").length > 0;
  body.classList.replace("await-ready", "is-ready");
  if (painted) body.classList.add("is-late");
}
