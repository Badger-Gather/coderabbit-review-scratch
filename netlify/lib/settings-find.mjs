/* Search All Text, the settings half (netlify/actions/admin.mjs › ops.settings.index): every setting's
 * label and description as a searchable text, so a setting can be found by its name and by what it
 * controls — the 15 November 2026 audit found 36 of the 57 settings missing from that corpus, which
 * held only editable text values. The catalogue is SETTING_RULES (settings.mjs) for the set of
 * settings, with each one's label and description resolved from the published text
 * (settings.mjs › allSettingWords) — the same words the settings UI reads, read at request
 * time: nothing here is a second copy of a label or a description,
 * so the corpus cannot drift from the settings themselves.
 *
 * A setting is offered only to someone who may open the surface it lives on — the same capabilities
 * the surface's own actions check, and the same rule portal search's settings half
 * (netlify/lib/settings-search.mjs) applies — so Search All Text never names a setting a person
 * cannot reach, and it widens nothing: whether the setting can actually be changed is still decided
 * by the surface itself (the settings list renders a setting read-only when its capability is
 * missing). The hit is a pointer, not an editor: Search All Text never changes a setting, and
 * Replace never touches one. */

import { SETTING_RULES } from "./settings.mjs";
import { SETTING_SURFACES } from "./settings-search.mjs";

/* Which surface a setting lives on, and the capabilities that open it, are SETTING_SURFACES
 * (settings-search.mjs) — the one table both settings halves read, so they cannot drift. Only
 * `view` and `href` are used here: `href` lands on the surface, naming the setting where the
 * surface takes one. */

/* Every setting this person may open, as { key, label, desc, href, surface, area }: `surface` is the
 * SETTING_RULES screen (or "list" for the All Settings list) and `area` the settings-list area a list
 * setting is folded under (its perm's suffix), so the client can name where the setting lives with
 * the same words the settings page uses. Catalogue order, as in SETTING_RULES. `words` is every
 * setting's label and description, resolved from the published text (settings.mjs ›
 * allSettingWords) by the caller, which holds the database. */
export function settingsTextsFor(principal, words) {
  const can = (c) => principal.has(c);
  const out = [];
  for (const [key, rule] of Object.entries(SETTING_RULES)) {
    const surface = rule.screen || "list";
    const s = SETTING_SURFACES[surface];
    if (!s || !s.view.some(can)) continue;
    const w = (words && words[key]) || { label: key, desc: "" };
    out.push({
      key, label: w.label, desc: w.desc || "",
      href: s.href(key), surface,
      area: surface === "list" ? String(rule.perm || "").replace(/^settings\./, "") : "",
    });
  }
  return out;
}
