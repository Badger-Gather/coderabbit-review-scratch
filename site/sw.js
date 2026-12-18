/* Badger SPILL's service worker. It exists so the public site can be installed as an app (an installable
 * site needs one, alongside site/manifest.webmanifest), and it is fenced to that job:
 *
 * - It answers ONLY GET requests for this origin's picture and font files (/assets/img/, /assets/fonts/).
 *   Every other request — every page, every /api/ answer, every form post — is left entirely to the
 *   network: the handler returns without calling respondWith, so nothing is intercepted, read or stored.
 *   The portal's and the response page's code files (/assets/js/, /assets/css/) are outside the fence too,
 *   so a publish can never be masked for staff by a cached copy held here.
 * - What it does store is fetched from the network first (network-first); the cache is only an offline
 *   fallback for those picture and font files.
 *
 * Only the public pages register it (site/assets/js/lib/register-sw.js, imported by the homepage's and the
 * information pages' scripts). The portal, the private response page, the application and the onboarding
 * page never register it. */
const CACHE = "spill-assets-v1";
const ASSET_PREFIXES = ["/assets/img/", "/assets/fonts/"];

self.addEventListener("install", () => { self.skipWaiting(); });

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names.filter((name) => name.startsWith("spill-") && name !== CACHE).map((name) => caches.delete(name))
    ))
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    } catch (err) {
      const cached = await cache.match(request);
      if (cached) return cached;
      throw err;
    }
  })());
});
