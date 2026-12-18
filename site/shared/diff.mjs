/* Word-level comparison of two texts: what a screened version changed from the original
 * message it came from (SPILL screening changes, 25 November 2026).
 *
 * Screening rewrites a SPILL before supporters see it, and the coordinator checking that work
 * needs the changes visible where the text stands — not a second document to compare by eye.
 * This module only compares: it reports the two texts as one merged passage of parts (the words
 * both hold, the words the second added, the words the first had that the second dropped) and
 * the character ranges of the added words in the second text, so a surface can mark them in
 * place. It changes nothing, stores nothing, and knows nothing about the page.
 *
 * A unit of comparison is a word with the whitespace that leads it, so a text rebuilds exactly
 * from its units and a change of spacing alone still counts as a change. The comparison is a
 * longest-common-subsequence walk over the units between the two texts' shared opening and
 * closing runs (the part a person is actually editing is small, so the walk stays small); a
 * pathological middle too large to walk falls back to "everything between the shared runs was
 * replaced", which is the honest summary at that size.
 *
 * Pure and DOM-free so the battery in test/screen-diff.test.mjs can run it in Node. */

const WALK_LIMIT = 4_000_000;   // middle units, first text × second text

/* A text as its units: { text, start, end, wordStart } — start..end the unit's characters,
 * wordStart where its word begins (after the leading whitespace). The units tile the text. */
function units(text) {
  const out = [];
  const re = /\s*\S+|\s+$/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const lead = /^\s*/.exec(m[0])[0].length;
    out.push({ text: m[0], start: m.index, end: m.index + m[0].length, wordStart: m.index + lead });
  }
  return out;
}

/* textDiff(a, b): { ops, added, removed }
 *   ops     — the merged passage, in order: { type: "same" | "add" | "del", text }. "same" and
 *             "add" text comes from b, "del" text from a, so joining same+add rebuilds b and
 *             joining same+del rebuilds a.
 *   added   — [{ start, end }] character ranges of the added words in b (the word alone,
 *             without its leading whitespace).
 *   removed — [{ start, end }] character ranges of the dropped words in a, likewise. */
export function textDiff(a, b) {
  const A = units(a), B = units(b);
  let p = 0;
  while (p < A.length && p < B.length && A[p].text === B[p].text) p += 1;
  let s = 0;
  while (s < A.length - p && s < B.length - p && A[A.length - 1 - s].text === B[B.length - 1 - s].text) s += 1;
  const midA = A.slice(p, A.length - s), midB = B.slice(p, B.length - s);

  const steps = [];   // ["same" | "add" | "del", unit] over the middle, in passage order
  if (!midA.length || !midB.length || midA.length * midB.length > WALK_LIMIT) {
    for (const u of midA) steps.push(["del", u]);
    for (const u of midB) steps.push(["add", u]);
  } else {
    const m = midA.length, n = midB.length;
    const dp = new Uint32Array((m + 1) * (n + 1));
    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        dp[i * (n + 1) + j] = midA[i].text === midB[j].text
          ? dp[(i + 1) * (n + 1) + j + 1] + 1
          : Math.max(dp[(i + 1) * (n + 1) + j], dp[i * (n + 1) + j + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (midA[i].text === midB[j].text) { steps.push(["same", midB[j]]); i += 1; j += 1; }
      else if (dp[(i + 1) * (n + 1) + j] >= dp[i * (n + 1) + j + 1]) { steps.push(["del", midA[i]]); i += 1; }
      else { steps.push(["add", midB[j]]); j += 1; }
    }
    while (i < m) { steps.push(["del", midA[i]]); i += 1; }
    while (j < n) { steps.push(["add", midB[j]]); j += 1; }
  }

  const ops = [], added = [], removed = [];
  const push = (type, unit) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.text += unit.text;
    else ops.push({ type, text: unit.text });
    if (type === "add") added.push({ start: unit.wordStart, end: unit.end });
    if (type === "del") removed.push({ start: unit.wordStart, end: unit.end });
  };
  for (let k = 0; k < p; k += 1) push("same", B[k]);
  for (const [type, unit] of steps) push(type, unit);
  for (let k = 0; k < s; k += 1) push("same", B[B.length - s + k]);
  return { ops, added, removed };
}

/* Lay the added ranges over a list of marks ({ start, end, cls }, the shape the editor backdrop
 * paints) and return one sorted, non-overlapping list. A range the marks already cover as an
 * auto-fill change keeps that style alone — the fill's ring already says the words are new. A
 * range covered by any other mark (an identifying-detail tier, kept, ringed) keeps that mark's
 * classes with "diff-add" added, so the word carries both: the change tint under the tier's
 * ring or dashed underline. A range no mark covers becomes a plain "diff-add" mark. */
export function overlayDiffMarks(marks, added) {
  if (!added.length) return marks;
  const pts = new Set();
  for (const m of marks) { pts.add(m.start); pts.add(m.end); }
  for (const r of added) { pts.add(r.start); pts.add(r.end); }
  const sorted = [...pts].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i + 1 < sorted.length; i += 1) {
    const start = sorted[i], end = sorted[i + 1];
    if (end <= start) continue;
    const base = marks.find((m) => m.start <= start && m.end >= end);
    const diff = added.some((r) => r.start <= start && r.end >= end);
    let cls = null;
    if (base && diff) cls = base.cls.includes("hl-changed") ? base.cls : `${base.cls} diff-add`;
    else if (base) cls = base.cls;
    else if (diff) cls = "diff-add";
    if (!cls) continue;
    const last = out[out.length - 1];
    if (last && last.end === start && last.cls === cls) last.end = end;
    else out.push({ start, end, cls });
  }
  return out;
}
