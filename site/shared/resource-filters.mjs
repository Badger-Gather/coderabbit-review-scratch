/* The Resources page's filter groups: Cost, Eligibility, Availability, Access and Location, the five Badger Supports
 * Connect's own Resources page offers (the owner, 19 October 2026, with a picture of Connect's filter: "I want to
 * recreate these filter options for the public side of the SPILL resources"). The values are Connect's own, read
 * from the export's PublicResource (docs/contracts/INTRANET-API.md §6); the words are editable
 * (panel.resources.<group>.<option>, panel.resources.f.<group>).
 *
 * How they combine, as on Connect: within a group any pressed option matches (Free or Paid); across groups every
 * group must match (Free, and Online). Every group but Location has "Not Specified", and it means "carries none of
 * the options this group offers", not "the field is empty": a resource tagged only "semester_schedule" answers
 * none of the four Availability options, and would otherwise be out of reach once any of them is pressed. Location
 * has none because Connect's every resource carries one of its three.
 *
 * An option no published resource carries is not offered, and a group none of whose options is carried is not
 * shown, so a choice that can never match never appears (Availability, until Connect sends `availability`). */

export const NOT_SPECIFIED = "none";

const list = (v) => (v == null ? [] : Array.isArray(v) ? v.map(String) : [String(v)]);

export const RESOURCE_FILTERS = [
  { id: "cost", label: "Cost", values: (r) => list(r.cost && r.cost.code), notSpecified: true, options: [
    { id: "free", label: "Free", match: ["free"] },
    { id: "covered", label: "Free for Students", match: ["free_or_covered"] },
    { id: "reduced", label: "Reduced Cost", match: ["reduced_cost"] },
    { id: "varies", label: "Cost Varies", match: ["varies"] },
    { id: "paid", label: "Paid", match: ["paid"] },
  ] },
  { id: "who", label: "Eligibility", values: (r) => list(r.audience), notSpecified: true, options: [
    { id: "students", label: "Students", match: ["students"] },
    { id: "undergrad", label: "Undergraduates", match: ["undergraduates"] },
    { id: "grad", label: "Graduate Students", match: ["graduate_students"] },
    { id: "intl", label: "International Students", match: ["international_students"] },
    { id: "parents", label: "Student Parents", match: ["student_parents"] },
    { id: "public", label: "General Public", match: ["general_public"] },
  ] },
  { id: "when", label: "Availability", values: (r) => list(r.availability), notSpecified: true, options: [
    { id: "always", label: "24/7", match: ["24_7"] },
    { id: "weekdays", label: "Weekdays", match: ["weekdays"] },
    { id: "evenings", label: "Evenings", match: ["evenings"] },
    { id: "weekends", label: "Weekends", match: ["weekends"] },
  ] },
  { id: "how", label: "Access", values: (r) => list(r.modality), notSpecified: true, options: [
    { id: "person", label: "In Person", match: ["in_person"] },
    { id: "online", label: "Online", match: ["virtual"] },
    { id: "phone", label: "Phone", match: ["phone"] },
    { id: "text", label: "Text or Chat", match: ["text", "chat"] },
    { id: "email", label: "Email", match: ["email"] },
  ] },
  { id: "where", label: "Location", values: (r) => list(r.location && r.location.campus), notSpecified: false, options: [
    { id: "campus", label: "On Campus", match: ["on_campus"] },
    { id: "madison", label: "In Madison", match: ["madison_community"] },
    { id: "national", label: "National", match: ["national"] },
  ] },
];

const optionHits = (vals, opt) => opt.match.some((m) => vals.includes(m));
const answersGroup = (vals, group) => group.options.some((o) => optionHits(vals, o));

/* Does a resource pass one group, given the option ids pressed in it (none pressed passes everything)? */
export function passesGroup(r, group, pressed) {
  if (!pressed || !pressed.size) return true;
  const vals = group.values(r);
  for (const id of pressed) {
    if (id === NOT_SPECIFIED ? group.notSpecified && !answersGroup(vals, group) : optionHits(vals, group.options.find((o) => o.id === id) || { match: [] })) return true;
  }
  return false;
}

/* Every group at once. `chosen` maps a group id to the Set of its pressed option ids. */
export const passesFilters = (r, chosen) => RESOURCE_FILTERS.every((g) => passesGroup(r, g, chosen[g.id]));

/* What to offer for this catalog: each group with only the options some resource carries, "Not Specified" only
 * where some resource answers none of them, and no group at all when none of its options is carried. */
export function offeredFilters(resources) {
  const out = [];
  for (const g of RESOURCE_FILTERS) {
    const all = resources.map((r) => g.values(r));
    const options = g.options.filter((o) => all.some((vals) => optionHits(vals, o)));
    if (!options.length) continue;
    const none = g.notSpecified && all.some((vals) => !answersGroup(vals, g));
    out.push({ group: g, options, none });
  }
  return out;
}
