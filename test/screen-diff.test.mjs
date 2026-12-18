/* Battery for the word-level text comparison (site/shared/diff.mjs) behind the screening
 * step's change marks. Every case pins the merged passage's parts and the added/removed word
 * ranges, and checks the passage rebuilds both texts exactly. All texts are fictional. */
import { textDiff, overlayDiffMarks } from "../site/shared/diff.mjs";

let passed = 0, failed = 0;
const failures = [];
function check(label, fn) {
  try { fn(); passed++; } catch (e) { failed++; failures.push(`${label}: ${e.message}`); }
}
function eq(a, b, what) { if (a !== b) throw new Error(`${what} — expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
function deep(a, b, what) { eq(JSON.stringify(a), JSON.stringify(b), what); }

const parts = (d) => d.ops.map((o) => `${o.type}:${JSON.stringify(o.text)}`).join(" | ");
const words = (text, ranges) => ranges.map((r) => text.slice(r.start, r.end));

check("identical texts: one same part, no ranges", () => {
  const d = textDiff("the same words here", "the same words here");
  eq(parts(d), 'same:"the same words here"', "ops");
  deep(d.added, [], "added"); deep(d.removed, [], "removed");
});

check("empty against empty, and text against empty", () => {
  eq(parts(textDiff("", "")), "", "both empty");
  const d = textDiff("gone now", "");
  eq(parts(d), 'del:"gone now"', "all removed");
  deep(words("gone now", d.removed), ["gone", "now"], "removed words");
  const u = textDiff("", "all new");
  eq(parts(u), 'add:"all new"', "all added");
  deep(words("all new", u.added), ["all", "new"], "added words");
});

check("one word changed: struck old, highlighted new, side by side", () => {
  const a = "my professor keeps using my old name";
  const b = "my instructor keeps using my old name";
  const d = textDiff(a, b);
  eq(parts(d), 'same:"my" | del:" professor" | add:" instructor" | same:" keeps using my old name"', "ops");
  deep(words(b, d.added), ["instructor"], "added word, no leading space in the range");
  deep(words(a, d.removed), ["professor"], "removed word, no leading space in the range");
});

check("a phrase removed from the middle stands as one del part", () => {
  const a = "i stopped going to my club because i missed a few meetings and now it feels awkward";
  const b = "i stopped going to my club and now it feels awkward";
  const d = textDiff(a, b);
  eq(parts(d), 'same:"i stopped going to my club" | del:" because i missed a few meetings" | same:" and now it feels awkward"', "ops");
});

check("a sentence added at the end", () => {
  const a = "part of me wants to stop going to lecture.";
  const b = "part of me wants to stop going to lecture. i am not sure what to do.";
  const d = textDiff(a, b);
  eq(parts(d), 'same:"part of me wants to stop going to lecture." | add:" i am not sure what to do."', "ops");
});

check("paragraphs: a break added before a word marks that word's unit", () => {
  const a = "first part. second part.";
  const b = "first part.\n\nsecond part.";
  const d = textDiff(a, b);
  // the unit is the word with its leading whitespace, so the break rides with "second"
  eq(parts(d), 'same:"first part." | del:" second" | add:"\\n\\nsecond" | same:" part."', "ops");
});

check("the passage rebuilds both texts exactly", () => {
  const pairs = [
    ["a b c", "a x c"],
    ["one two three four five", "one three five six"],
    ["  leading and trailing  ", "leading and trailing"],
    ["line one\nline two\n\nline four", "line one\nline 2\n\nline four"],
    ["repeated repeated repeated word", "repeated word repeated"],
    ["punctuation, matters! here.", "punctuation matters here."],
  ];
  for (const [a, b] of pairs) {
    const d = textDiff(a, b);
    eq(d.ops.filter((o) => o.type !== "del").map((o) => o.text).join(""), b, `same+add rebuilds b for ${JSON.stringify(a)}`);
    eq(d.ops.filter((o) => o.type !== "add").map((o) => o.text).join(""), a, `same+del rebuilds a for ${JSON.stringify(a)}`);
    for (const r of d.added) eq(b.slice(r.start, r.end).trim(), b.slice(r.start, r.end), "added range carries no whitespace");
    for (const r of d.removed) eq(a.slice(r.start, r.end).trim(), a.slice(r.start, r.end), "removed range carries no whitespace");
  }
});

check("overlay: an uncovered added range becomes a plain diff-add mark", () => {
  const out = overlayDiffMarks([{ start: 0, end: 3, cls: "hl-1" }], [{ start: 5, end: 9 }]);
  deep(out, [{ start: 0, end: 3, cls: "hl-1" }, { start: 5, end: 9, cls: "diff-add" }], "marks");
});

check("overlay: an added word under a tier mark carries both classes", () => {
  const out = overlayDiffMarks([{ start: 4, end: 8, cls: "hl-2" }], [{ start: 4, end: 8 }]);
  deep(out, [{ start: 4, end: 8, cls: "hl-2 diff-add" }], "marks");
});

check("overlay: an added range wider than the tier mark splits around it", () => {
  const out = overlayDiffMarks([{ start: 6, end: 8, cls: "hl-1" }], [{ start: 4, end: 12 }]);
  deep(out, [
    { start: 4, end: 6, cls: "diff-add" },
    { start: 6, end: 8, cls: "hl-1 diff-add" },
    { start: 8, end: 12, cls: "diff-add" },
  ], "marks");
});

check("overlay: an auto-fill change keeps its own style alone", () => {
  const out = overlayDiffMarks([{ start: 4, end: 8, cls: "hl-changed" }], [{ start: 4, end: 8 }]);
  deep(out, [{ start: 4, end: 8, cls: "hl-changed" }], "marks");
});

check("overlay: no additions returns the marks untouched", () => {
  const marks = [{ start: 1, end: 2, cls: "hl-1" }];
  eq(overlayDiffMarks(marks, []) === marks, true, "same list back");
});

console.log(`screen-diff: ${passed} passed, ${failed} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
if (failed) process.exit(1);
