/* The installable-app service worker (site/sw.js), registered by the homepage only: this module is
 * imported by home.js and by nothing else — the information page carries the manifest and the theme
 * colour but registers no worker (the recruitment flows re-drive that page repeatedly, and a
 * controlling worker sits between those flows and the network), and the portal, the private response
 * page, the application and the onboarding page never register it either.
 * Registration is all that happens here; what the worker itself may touch is fenced inside sw.js (static
 * picture and font files only — never a page, never the API, never anything a student writes). A browser
 * without service workers simply skips it, and a failed registration is not worth interrupting a student
 * over, so it is caught quietly. */
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
}
