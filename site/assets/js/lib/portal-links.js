/* Portal destinations in the public search (Resources and Explore), for a signed-in supporter:
 * the mirror of the portal search offering the website's pages. The list comes from the
 * portal.destinations action, which answers only a signed-in person and only with the places
 * their own role opens; signed out, the call is refused and this draws nothing, so a signed-out
 * search returns exactly what it returned before. Asked once per page, the first time a search
 * is long enough to offer them; when the answer lands, the search draws again (`again`). */

import { call } from "./api.js";
import { h } from "./dom.js";
import { t } from "./content.js";

let state = "idle";   // idle → asking → ready (list held) | none (signed out, or nothing to offer)
let list = null;

function ask(again) {
  state = "asking";
  call("portal.destinations", {}, { persistent: true })
    .then((r) => {
      list = r && Array.isArray(r.destinations) && r.destinations.length ? r.destinations : null;
      state = list ? "ready" : "none";
      if (list && again) again();
    })
    .catch(() => { state = "none"; });
}

const MAX = 6;

/* The "In the Portal" block for a search, or null when there is nothing to offer: a short
 * search, a signed-out visitor, or no destination the words match. Matching is the catalog's
 * own rule — the words appear in the destination's name or its plain subject words. */
export function portalResults(q, again) {
  const query = String(q || "").trim().toLowerCase();
  if (query.length < 2) return null;
  if (state === "idle") ask(again);
  if (state !== "ready") return null;
  const hits = list.filter((d) => `${d.label} ${d.find || ""}`.toLowerCase().includes(query)).slice(0, MAX);
  if (!hits.length) return null;
  return h("section", { class: "portal-results", "aria-label": t("panel.search.portal") },
    h("h3", { class: "portal-results-heading" }, t("panel.search.portal")),
    h("ul", { class: "portal-results-list" }, hits.map((d) =>
      h("li", {}, h("a", { href: d.href }, d.label)))));
}
