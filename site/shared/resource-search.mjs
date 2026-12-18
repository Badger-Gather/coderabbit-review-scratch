/* HOW A RESOURCE SEARCH MATCHES — one matcher for every place the catalog is searched:
 * the portal's library, recommend and Build pickers (through netlify/lib/domain/resources.mjs
 * › search) and the public Resources and Explore pages (in the browser).
 *
 * A search matches when every word that carries meaning in the query is found among the
 * resource's own words: its name, its "also known as", its summary, what it is best for,
 * the referral guidance written for SPILL, and its categories (each category's id words
 * and the label the page shows for it). Words are compared by stem, so "counseling"
 * finds "counsel", "tutors" finds "tutoring" and "groups" finds "group"; a small map
 * below carries the words students actually type to the words the catalog uses
 * (therapy → counseling, dean → assistance). Small joining words (a, the, to, …) carry
 * no topic and are not required.
 *
 * The map is deliberately small and curated — it exists only for the gaps a stem cannot
 * cross. Add a pair when a real query has failed without it, not before. */

import { RESOURCE_CATEGORIES, categoryFallback } from "./categories.mjs";

/* The words a category contributes to a resource's searchable text: the id's own words
 * ("food_essential_needs" → food, essential, needs) and its label's. A category the
 * table does not know falls back to the words made from its id, as the page shows it. */
const CATEGORY_TEXT = new Map(RESOURCE_CATEGORIES.map((c) => [c.id, `${c.id.replaceAll("_", " ")} ${c.label}`]));
const categoryText = (id) => CATEGORY_TEXT.get(id) || `${String(id || "").replaceAll("_", " ")} ${categoryFallback(id)}`;

/* Typed word → the catalog words it also means. One direction, from the word a student
 * types; every value is stemmed by the same rule as everything else before it is used. */
export const RESOURCE_SYNONYMS = {
  therapy: ["counseling", "therapist"],
  therapist: ["therapy", "counseling"],
  counselor: ["counseling"],
  food: ["pantry", "meal", "groceries"],
  pantry: ["food", "meal"],
  meal: ["food", "pantry"],
  meals: ["food", "pantry"],
  groceries: ["food", "pantry"],
  grocery: ["food", "pantry"],
  hunger: ["food", "pantry"],
  hungry: ["food", "pantry"],
  loneliness: ["lonely", "belonging", "community", "alone", "isolated", "friends"],
  lonely: ["belonging", "community", "alone", "isolated", "friends"],
  dean: ["assistance", "osas"],
  talk: ["text", "counseling", "conversation"],
  someone: ["counselor", "person"],
  anyone: ["counselor", "person"],
  money: ["financial"],
};

/* Joining words: required by grammar, carrying no topic. */
const STOPWORDS = new Set(["a", "an", "the", "to", "of", "for", "and", "or", "in", "on", "at", "by", "with",
  "i", "me", "my", "we", "you", "it", "is", "am", "are", "do", "does", "can", "how", "what", "where", "who"]);

/* One light stem, applied to query words and catalog words alike so the two sides always
 * agree: plurals fold to the singular, -ing and -ed fold to the base, and a trailing -y
 * after a consonant folds to -i (so "therapy" and "therapies" meet, and "lonely" and
 * "loneliness" are carried the rest of the way by the map above). */
export function stemWord(word) {
  let w = String(word || "");
  if (w.length <= 3) return w;
  if (w.endsWith("'s")) w = w.slice(0, -2);
  if (w.endsWith("ies") && w.length > 4) w = `${w.slice(0, -3)}i`;
  else if (/(?:s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  if (w.endsWith("ing") && w.length > 5) w = w.slice(0, -3);
  else if (w.endsWith("ed") && w.length > 4) w = w.slice(0, -2);
  if (w.endsWith("y") && w.length > 3 && !/[aeiou]y$/.test(w)) w = `${w.slice(0, -1)}i`;
  return w;
}

const wordsOf = (text) => String(text || "").toLowerCase().split(/[^a-z0-9']+/).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);

/* Every stem a resource answers to, from its own words and its categories. */
export function resourceStems(resource) {
  const r = resource || {};
  const parts = [r.name, r.aka, r.summary, r.bestFor, r.referral];
  for (const id of r.categories || []) parts.push(categoryText(id));
  if (r.primaryCategory) parts.push(categoryText(r.primaryCategory));
  const out = new Set();
  for (const p of parts) for (const w of wordsOf(p)) out.add(stemWord(w));
  return out;
}

/* The query as one set of acceptable stems per meaning-carrying word: the word's own
 * stem plus the stems of everything the map says it also means. A query of only joining
 * words keeps its words — there is nothing else it could mean. */
export function queryGroups(query) {
  const words = wordsOf(query).slice(0, 12);
  const kept = words.filter((w) => !STOPWORDS.has(w));
  return (kept.length ? kept : words).map((w) => {
    const group = new Set([stemWord(w)]);
    for (const s of RESOURCE_SYNONYMS[w] || []) group.add(stemWord(s));
    return group;
  });
}

/* Does this resource answer this search? Every word of the query must be answered by
 * one of the resource's stems; an empty search answers everything, as it always has. */
export function resourceMatches(resource, query) {
  const groups = queryGroups(query);
  if (!groups.length) return true;
  const have = resourceStems(resource);
  return groups.every((g) => [...g].some((s) => have.has(s)));
}
