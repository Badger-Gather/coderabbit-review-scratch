/* Purge the CDN copies of the public routes (tag "spill-public", actions/public.mjs). Best effort:
 * they are cached at the CDN for at most a minute anyway (six with stale-while-revalidate). Answers whether a purge was
 * asked of Netlify, and why not when it wasn't, so Refresh Now can say so and its audit row keeps the reason. Tests hand
 * in a stand-in with setPurge: nothing here is ever pointed at a real site from a test.
 * Compatibility: a function sees only URL, SITE_NAME and SITE_ID of Netlify's own variables at runtime; NETLIFY is a
 * build variable and is absent there, so it never decides whether this is Netlify. NETLIFY_LOCAL marks `netlify dev`,
 * where purgeCache skips without a token and would report a purge that never happened. */
let purgeImpl = null;
export function setPurge(fn) { purgeImpl = fn; }

export async function purgeCdn() {
  try {
    if (purgeImpl) { await purgeImpl({ tags: ["spill-public"] }); return { purged: true }; }
    if (!process.env.SITE_ID || process.env.NETLIFY_LOCAL) return { purged: false, why: "not on Netlify" };
    const { purgeCache } = await import("@netlify/functions");
    await purgeCache({ tags: ["spill-public"] });
    return { purged: true };
  } catch (e) {
    // purgeCache's messages name a missing token or site ID, or the API's status code; none carries the token.
    return { purged: false, why: String((e && e.message) || e).slice(0, 200) };
  }
}
