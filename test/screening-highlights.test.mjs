/* Battery for the two-tier sensitive-information highlighter (site/shared/highlight.mjs).
 * Every case names the exact substring expected at a tier, or a substring that must stay
 * completely unshaded. Names used below are fictional; the "held names" list stands in for
 * the people a surface already holds (a case's coordinator and supporters, or the writer). */
import { highlightSpans, editDistanceAtMost } from "../site/shared/highlight.mjs";

let passed = 0, failed = 0;
const failures = [];
function check(label, fn) {
  try { fn(); passed++; } catch (e) { failed++; failures.push(`${label}: ${e.message}`); }
}
function eq(a, b, what) { if (a !== b) throw new Error(`${what} — expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

/* spans covering `needle` at exactly `tier` (a span that starts/ends on the needle's edges) */
function tierOf(spans, text, needle) {
  const at = text.indexOf(needle);
  if (at < 0) throw new Error(`needle not in text: ${needle}`);
  const hit = spans.find((s) => s.start <= at && s.end >= at + needle.length);
  return hit ? hit.tier : 0;
}
function shaded(spans, text, needle) { return tierOf(spans, text, needle) !== 0; }

const NAMES = ["Jordan Rivera", "Casey Lindqvist", "Alex Moreau"];

/* [label, text, names, [[needle, tier]...], [unshaded needles...]] */
const CASES = [
  /* ---- tier 1: the shapes P9 caught, unchanged ---- */
  ["email", "reach me at casey.fictional@wisc.edu please", NAMES, [["casey.fictional@wisc.edu", 1]], []],
  ["phone parens", "call (608) 555-0142 tonight", NAMES, [["(608) 555-0142", 1]], []],
  ["phone dashes", "call 608-555-0142 tonight", NAMES, [["608-555-0142", 1]], []],
  ["phone dots", "call 608.555.0142 tonight", NAMES, [["608.555.0142", 1]], []],
  ["phone run", "call 6085550142 tonight", NAMES, [["6085550142", 1]], []],
  ["phone +1", "call +1 608 555 0142 tonight", NAMES, [["608 555 0142", 1]], []],
  ["handle", "message me @casey.fictional sometime", NAMES, [["@casey.fictional", 1]], []],
  ["scheme link", "we met at https://uwmadison.zoom.us/j/987654321 yesterday", NAMES, [["https://uwmadison.zoom.us/j/987654321", 1]], []],
  ["www link", "it is on www.example.com/notes for you", NAMES, [["www.example.com/notes", 1]], []],
  ["bare domain with path", "posted on example.com/casey-notes last week", NAMES, [["example.com/casey-notes", 1]], []],
  ["bare domain no path stays clean", "I take classes at wisc.edu and feel fine", NAMES, [], ["wisc.edu"]],
  /* ---- tier 1: new shapes ---- */
  ["ssn dashed", "he wrote 078-05-1120 on the form", NAMES, [["078-05-1120", 1]], []],
  ["card luhn", "my card is 4111 1111 1111 1111 if that helps", NAMES, [["4111 1111 1111 1111", 1]], []],
  ["card luhn run", "the number 4111111111111111 was on it", NAMES, [["4111111111111111", 1]], []],
  ["ipv4", "the address 192.168.1.10 showed up", NAMES, [["192.168.1.10", 1]], []],
  /* ---- tier 1: matched names ---- */
  ["full name matched", "I talked to Jordan Rivera about it", NAMES, [["Jordan Rivera", 1]], []],
  ["name part matched", "Jordan said it again yesterday", NAMES, [["Jordan", 1]], []],
  ["last name matched", "ask Lindqvist about the schedule", NAMES, [["Lindqvist", 1]], []],
  ["lowercase name matched", "i saw alex at the library", NAMES, [["alex", 1]], []],
  ["name without a held list is tier 2", "I talked to Jordan Rivera about it", [], [["Jordan Rivera", 2]], []],
  ["common-word name part stays clean", "I will mark the date and hope it helps", ["Will Markson"], [], ["will", "mark", "hope"]],
  /* ---- tier 2: obfuscation and fuzziness ---- */
  ["obfuscated email words", "write to robin.lee at wisc dot edu instead", NAMES, [["robin.lee at wisc dot edu", 2]], []],
  ["obfuscated email brackets", "it is robin(at)wisc(dot)edu if you need it", NAMES, [["robin(at)wisc(dot)edu", 2]], []],
  ["obfuscated email half", "send it to robin.lee at wisc.edu please", NAMES, [["robin.lee at wisc.edu", 2]], []],
  ["held name inside obfuscated email", "write to alex at wisc dot edu instead", NAMES, [["alex", 1]], []],
  ["spaced digits phone", "call 6 0 8 5 5 5 0 1 4 2 after class", NAMES, [["6 0 8 5 5 5 0 1 4 2", 2]], []],
  ["letter-o phone", "my number is 608-555-O142 ok", NAMES, [["608-555-O142", 2]], []],
  ["double-space phone", "call 608  555  0142 later", NAMES, [["608  555  0142", 2]], []],
  ["misspelt matched name", "Jordn said he would handle it", NAMES, [["Jordn", 2]], []],
  ["misspelt last name", "ask Lindqvst about it", NAMES, [["Lindqvst", 2]], []],
  ["misspelt hall", "over in Sellrey again tonight", NAMES, [["Sellrey", 2]], []],
  /* ---- tier 2: disclosure phrases ---- */
  ["my name is", "my name is Taylor Brooks and I am struggling", NAMES, [["Taylor Brooks", 2]], []],
  ["my name is lowercase", "my name is taylor brooks btw", NAMES, [["taylor brooks", 2]], []],
  ["roommate with name", "my roommate Sarah Kim never sleeps", NAMES, [["Sarah Kim", 2]], []],
  ["roommate bare", "my roommate keeps me up all night", NAMES, [["my roommate", 2]], []],
  ["professor with name", "my professor Dr. Alan Reyes gave an extension", NAMES, [["Reyes", 2]], []],
  ["advisor bare", "I emailed my advisor about dropping", NAMES, [["my advisor", 2]], []],
  ["text me at fuzzy", "text me at 6O8 555 O142", NAMES, [["6O8 555 O142", 2]], []],
  ["snap handle bare", "my snap is robin.draws99 add me", NAMES, [["robin.draws99", 2]], []],
  ["i live in place", "i live in Chicago with my sister", NAMES, [["Chicago", 2]], []],
  ["i live in generic stays clean", "i live in a dorm and it is loud", NAMES, [], ["dorm"]],
  ["i live at address", "i live at 433 Park Street now", NAMES, [["433 Park Street", 2]], []],
  /* ---- tier 2: places, addresses, numbers ---- */
  ["hall with Hall", "I moved into Sellery Hall this fall", NAMES, [["Sellery Hall", 2]], []],
  ["hall distinctive bare in context", "everyone in Witte is sick this week", NAMES, [["Witte", 2]], []],
  ["hall common name needs Hall", "I saw Smith at the store", NAMES, [], ["Smith"]],
  ["street address", "the package went to 123 Main Street yesterday", NAMES, [["123 Main Street", 2]], []],
  ["po box", "mail it to PO Box 1234 please", NAMES, [["PO Box 1234", 2]], []],
  ["zip", "back home in 53703 with my family", NAMES, [["53703", 2]], []],
  ["zip plus four", "the form said 53703-1234 on it", NAMES, [["53703-1234", 2]], []],
  ["nine digit run", "the id was 123456789 i think", NAMES, [["123456789", 2]], []],
  ["ssn spaced", "it looked like 078 05 1120 to me", NAMES, [["078 05 1120", 2]], []],
  ["long run no luhn", "the reference 1234567890123 was long", NAMES, [["1234567890123", 2]], []],
  ["room number", "come by room 412 sometime", NAMES, [["room 412", 2]], []],
  ["apartment", "she is in apt 4B now", NAMES, [["apt 4B", 2]], []],
  ["coordinates", "the pin was 43.0731, -89.4012 exactly", NAMES, [["43.0731, -89.4012", 2]], []],
  ["age stated", "I am 19 years old and far from home", NAMES, [["19 years old", 2]], []],
  ["birthday date", "my birthday is March 3 and nobody remembered", NAMES, [["March 3", 2]], []],
  ["born date", "she was born on 2004-05-17 in spring", NAMES, [["2004-05-17", 2]], []],
  ["capitalised pair", "I ran into Taylor Brooks at the library", NAMES, [["Taylor Brooks", 2]], []],
  /* ---- tier 2 additions (coverage audit, 15 November 2026): student number ---- */
  ["student id labelled", "my student id is 1234567 and i lost my card", NAMES, [["1234567", 2]], []],
  ["student number colon", "student number: 907123456 was on the letter", NAMES, [["907123456", 2]], []],
  ["campus id lettered", "campus ID A1234567 was on the form", NAMES, [["A1234567", 2]], []],
  ["student id grouped spaces", "my student id is 907 123 456 ok", NAMES, [["907 123 456", 2]], []],
  ["student id dashed is phone tier", "my student ID is 907-123-4567 ok", NAMES, [["907-123-4567", 1]], []],
  ["student id ten digits is phone tier", "my student id is 9071234567", NAMES, [["9071234567", 1]], []],
  ["student id long run stays whole", "my student id is 12345678901234 i think", NAMES, [["12345678901234", 2]], []],
  ["student count stays clean", "the student number in our section is 24 this term", NAMES, [], ["24"]],
  ["unlabelled short run stays clean", "the reference 1234567 was short", NAMES, [], ["1234567"]],
  /* ---- tier 2 additions: written-out passwords and PINs ---- */
  ["password written out", "my password is hunter2 and i reuse it everywhere", NAMES, [["hunter2", 2]], []],
  ["password colon", "my password is: hunter2 ok", NAMES, [["hunter2", 2]], []],
  ["password plain word", "my passcode is blueberry by the way", NAMES, [["blueberry", 2]], []],
  ["pin written out", "my pin is 4821 for the door", NAMES, [["4821", 2]], []],
  ["pin number written out", "my pin number is 4821 for the door", NAMES, [["4821", 2]], []],
  ["password described stays clean", "my password is strong and i never share it", NAMES, [], ["strong"]],
  ["pin described stays clean", "my pin is easy to remember somehow", NAMES, [], ["easy"]],
  ["password same-as stays clean", "my password is the same as my email one", NAMES, [], ["same"]],
  /* ---- tier 2 additions: initials standing for a name ---- */
  ["initials dotted subject", "J.R. told me everything last night", NAMES, [["J.R", 2]], []],
  ["initials dotted object", "i talked to J.R. yesterday about it", NAMES, [["J.R", 2]], []],
  ["initials triple", "J.R.R. wrote the whole thing himself", NAMES, [["J.R.R", 2]], []],
  ["initials after roommate", "my roommate J.R. is never home", NAMES, [["J.R", 2]], []],
  ["us dotted stays clean", "in the U.S. it feels different here", NAMES, [], ["U.S"]],
  ["dc dotted stays clean", "Washington, D.C. is far from home", NAMES, [], ["D.C"]],
  ["bare acronyms stay clean", "the CS department and UW staff know", NAMES, [], ["CS", "UW"]],
  /* ---- false-positive guards: ordinary prose stays unshaded ---- */
  ["plain prose", "I have been feeling overwhelmed with classes and I cannot sleep before exams.", NAMES, [], ["overwhelmed", "classes", "sleep", "exams"]],
  ["ordinary date", "my exam is on March 3 and I am nervous", NAMES, [], ["March 3"]],
  ["ordinary date numeric", "the meeting moved to 12/05/2026 last week", NAMES, [], ["12/05/2026"]],
  ["time stays clean", "we meet at 6:30 in the evening most days", NAMES, [], ["6:30"]],
  ["course number stays clean", "Psych 202 and CS 300 are hard this semester", NAMES, [], ["Psych 202", "CS 300"]],
  ["round count stays clean", "over 10000 students go here and 2500 are new", NAMES, [], ["10000", "2500"]],
  ["seven digit stays clean", "the ticket number 5550142 was short", NAMES, [], ["5550142"]],
  ["seven digit phone stays clean", "just dial 555-0142 for the desk", NAMES, [], ["555-0142"]],
  ["sentence start pair", "Thank You for listening to me today", NAMES, [], ["Thank You"]],
  ["shared context stays clean", "Badger Supports helped me and the University of Wisconsin too", NAMES, [], ["Badger Supports", "University of Wisconsin"]],
  ["family words stay clean", "my mom calls every Sunday and my friend texts me", NAMES, [], ["my mom", "my friend", "Sunday"]],
  ["similar shape prose", "one two three four five six seven eight nine ten", NAMES, [], ["two", "five"]],
  ["version-ish stays clean", "chapter 4 section 12 part 3 was long", NAMES, [], ["12"]],
];

for (const [label, text, names, hits, misses] of CASES) {
  check(label, () => {
    const spans = highlightSpans(text, { names });
    for (const [needle, tier] of hits) eq(tierOf(spans, text, needle), tier, `"${needle}" tier`);
    for (const needle of misses) {
      if (shaded(spans, text, needle)) throw new Error(`"${needle}" should stay unshaded, spans: ${JSON.stringify(spans)}`);
    }
  });
}

/* No span may overlap another, whatever the text. */
check("spans never overlap", () => {
  const text = "Jordan Rivera (casey@wisc.edu, 608-555-0142) lives in Sellery Hall, room 412, 53703 — my roommate Sarah Kim, born March 3, 2004, 19 years old, alex at wisc dot edu, 4111 1111 1111 1111.";
  const spans = highlightSpans(text, { names: NAMES });
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].start < spans[i - 1].end) throw new Error(`overlap: ${JSON.stringify(spans)}`);
  }
  if (!spans.length) throw new Error("expected spans in a dense text");
});

/* Typing performance: a full-length editor text (the response editor's 8000-character cap)
 * with names held must analyse well inside a frame budget, on every keystroke. */
check("performance on 8000 characters", () => {
  const para = "I talked to Jordan Rivera about Sellery Hall and my roommate, and I have been feeling overwhelmed with classes this semester. ";
  let text = "";
  while (text.length < 7900) text += para;
  text = text.slice(0, 8000);
  const t0 = performance.now();
  const spans = highlightSpans(text, { names: NAMES });
  const ms = performance.now() - t0;
  console.log(`  perf: ${ms.toFixed(1)}ms for 8000 chars, ${spans.length} spans`);
  if (ms > 100) throw new Error(`too slow: ${ms.toFixed(1)}ms`);
  if (!spans.length) throw new Error("expected spans in the perf text");
});

check("edit distance bounds", () => {
  eq(editDistanceAtMost("rivera", "rivera", 1), 0, "same");
  eq(editDistanceAtMost("jordn", "jordan", 1), 1, "deletion");
  eq(editDistanceAtMost("jordan", "jrodan", 1), 1, "transposition");
  if (editDistanceAtMost("smith", "jones", 1) <= 1) throw new Error("far pair should exceed the bound");
});

console.log(`screening-highlights battery: ${passed} passed, ${failed} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
if (failed) process.exit(1);
