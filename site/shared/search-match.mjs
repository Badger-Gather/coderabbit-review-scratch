/* Search matching, shared by every search box that ranks words instead of demanding them
 * letter for letter: the portal search uses it in the browser (pages, settings and tasks,
 * matched locally) and on the server (SPILLs, people and practice, in netlify/actions/work.mjs),
 * so the two halves of one search can never drift into two different ideas of a match.
 *
 * A query matches a text in tiers, best first:
 *   the whole phrase, exactly or as the start of the text;
 *   every word of the query found in the text, in any order — a word counts when it is there
 *   whole, when only its form differs (announcement / announcements, training / trained),
 *   when two words of the text joined together spell it (signins against "Sign-ins"), when
 *   it is the start of a word, or, last and weakest, when it is a small typo away;
 *   most of a longer query's words found (two or more, never just one of two).
 * Punctuation and accents never matter: "O'Neill" is found by oneill, "Sign-ins" by sign in.
 * searchScore returns -1 for no match; rankSearch keeps the caller's order among equals. */

export function searchNorm(s) {
  return String(s ?? "")
    .normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const searchWords = (s) => {
  const n = searchNorm(s);
  return n ? n.split(" ") : [];
};

/* One word folded toward its base form: plurals and -ing / -ed endings. Deliberately light —
 * the same fold is applied to the query and to the text, so the two sides meet. */
export function stemWord(w) {
  if (w.length <= 3) return w;
  let x = w;
  if (x.endsWith("ies") && x.length > 4) x = x.slice(0, -3) + "y";
  else if (x.endsWith("ing") && x.length > 5) { x = x.slice(0, -3); if (/(.)\1$/.test(x)) x = x.slice(0, -1); }
  else if (x.endsWith("ed") && x.length > 4) { x = x.slice(0, -2); if (/(.)\1$/.test(x)) x = x.slice(0, -1); }
  else if (x.endsWith("es") && x.length > 3 && /(s|x|z|ch|sh)$/.test(x.slice(0, -2))) x = x.slice(0, -2);
  else if (x.endsWith("s") && !x.endsWith("ss") && !x.endsWith("us")) x = x.slice(0, -1);
  return x;
}

/* Edit distance, giving up above max (the answer is then max + 1). Two letters swapped
 * (saftey for safety) count as one edit: that is the typo people actually make. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/* How well one query word is found among a text's words: 1 whole, then word-form, joined
 * words, word-start, and a typo. 0 when it is not there in any of those ways. */
function wordValue(qw, rawWords, stemWords) {
  const qs = stemWord(qw);
  let best = 0;
  for (let i = 0; i < rawWords.length; i++) {
    const rw = rawWords[i], sw = stemWords[i];
    if (rw === qw) return 1;
    if (sw === qs) best = Math.max(best, 0.85);
    // Two words of the text joined together spell the query word ("signins" / "Sign-ins").
    if (i + 1 < rawWords.length) {
      const joined = rw + rawWords[i + 1], joinedStem = sw + stemWords[i + 1];
      if (joined === qw || joinedStem === qs || joined.replace(/s$/, "") === qs) best = Math.max(best, 0.8);
    }
    // One is the start of the other ("ann" while typing, "in" against "ins").
    if ((rw.startsWith(qw) || qw.startsWith(rw)) && Math.abs(rw.length - qw.length) <= 3
      && (qw.length >= 3 || rw.length <= 3)) best = Math.max(best, 0.6);
    // A small typo, on a word long enough for a typo to be recognisable. Never on numbers:
    // one digit off is a different reference, not a typo of it.
    if (qw.length >= 4 && !/\d/.test(qw) && !/\d/.test(rw)) {
      const bound = qw.length >= 7 ? 2 : 1;
      if (Math.abs(rw.length - qw.length) <= bound && editDistance(qw, rw, bound) <= bound) best = Math.max(best, 0.45);
    }
  }
  return best;
}

/* The score of one text against a query: -1 no match, otherwise higher is a better match. */
export function searchScore(query, text) {
  const q = searchNorm(query);
  if (!q) return -1;
  const t = searchNorm(text);
  if (!t) return -1;
  if (t === q) return 100;
  if (t.startsWith(q)) return 95;
  if (t.includes(q)) return 90;
  const qWords = q.split(" ");
  const rawWords = t.split(" ");
  const stemWords = rawWords.map(stemWord);
  let sum = 0, found = 0;
  for (const qw of qWords) {
    const v = wordValue(qw, rawWords, stemWords);
    sum += v;
    if (v > 0) found++;
  }
  if (!found) return -1;
  // A thing is usually named by its first word ("Email Templates" for "emails"): when the
  // query opens with the text's own first word, that match edges ahead of equals elsewhere.
  const bonus = stemWords[0] === stemWord(qWords[0]) ? 3 : 0;
  if (found === qWords.length) return Math.min(89, 40 + 40 * (sum / qWords.length) + bonus);
  // A longer query may match on most of its words; one word of two is not a match.
  if (found >= 2) return 15 + 25 * (sum / qWords.length);
  return -1;
}

/* The items that match, best first; equal scores keep the order they were given in. */
export function rankSearch(query, items, textOf, limit = Infinity) {
  const scored = [];
  for (const item of items) {
    const s = searchScore(query, textOf(item));
    if (s >= 0) scored.push({ item, s });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map(({ item }) => item);
}
