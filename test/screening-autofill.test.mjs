/* Battery for the screening auto-fill (site/shared/autofill.mjs): the pure filler that turns
 * the matcher's spans into a screened draft — stand-ins per the proposal's table, contact
 * details deleted with their introducing phrase (D1), tier 2 filled only when included or
 * chosen (D2), kept details untouched (D3), and anything without a clean stand-in left
 * exactly as written and reported. Every case also proves the revert round-trip: filling
 * and then reverting returns the original byte for byte. Names are fictional; the "held
 * names" list stands in for the people a surface already holds. */
import { highlightSpans } from "../site/shared/highlight.mjs";
import { fillText, revertText } from "../site/shared/autofill.mjs";

let passed = 0, failed = 0;
const failures = [];
function check(label, fn) {
  try { fn(); passed++; } catch (e) { failed++; failures.push(`${label}: ${e.message}`); }
}
function eq(a, b, what) { if (a !== b) throw new Error(`${what} — expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

const NAMES = ["Jordan Rivera", "Casey Lindqvist", "Alex Moreau"];

/* [label, text, names, {includeTier2, decisions: {needle: "keep"|"fill"}}, expected text,
 *  {unfilledKind, keptKind, possibleLeft, minChanges}] — expected null = text assertions
 *  are left to the extra checks (the round-trip still runs). */
const CASES = [
  /* ---- names ---- */
  ["relation name deleted", "my roommate Sarah Kim never sleeps", NAMES, { includeTier2: true }, "my roommate never sleeps", {}],
  ["relation two-word role", "my lab partner Jordan Rivera checked it", NAMES, {}, "my lab partner checked it", {}],
  ["role noun not a phrase", "my supporter Jordan Rivera helped me", NAMES, {}, "my supporter helped me", {}],
  ["matched name object", "I talked to Jordan Rivera about it", NAMES, {}, "I talked to someone about it", {}],
  ["matched first name at start", "Jordan said it again yesterday", NAMES, {}, "Someone said it again yesterday", {}],
  ["matched last name", "ask Lindqvist about the schedule", NAMES, {}, "ask someone about the schedule", {}],
  ["possessive becomes their", "Jordan's car is loud", NAMES, {}, "Their car is loud", {}],
  ["relation possessive reattaches", "my roommate Sarah Kim's car is loud", NAMES, { includeTier2: true }, "my roommate's car is loud", {}],
  ["same person same stand-in", "Jordan Rivera waved at me. Jordan smiled.", NAMES, {}, "Someone waved at me. Someone smiled.", {}],
  ["relation title and name deleted", "my professor Dr. Alan Reyes gave an extension", NAMES, { includeTier2: true },
    "my professor gave an extension", {}],
  ["my name is left", "my name is Taylor Brooks and I am struggling", NAMES, { includeTier2: true },
    "my name is Taylor Brooks and I am struggling", { unfilledText: "Taylor Brooks" }],
  ["capitalised pair filled", "I ran into Taylor Brooks at the library", NAMES, { includeTier2: true }, "I ran into someone at the library", {}],
  ["place pair left", "the group meets at Memorial Union on Fridays", NAMES, { includeTier2: true },
    "the group meets at Memorial Union on Fridays", { unfilledText: "Memorial Union", unfilledKind: "place" }],
  ["fuzzy name filled", "Jordn said he would handle it", NAMES, { includeTier2: true }, "Someone said he would handle it", {}],

  /* ---- contact details: deleted, with the introducing phrase where it is known (D1) ---- */
  ["email with phrase at start", "text me at casey.fictional@wisc.edu tonight", NAMES, {}, "tonight", {}],
  ["email after modal keeps the verb", "you can reach me at casey.fictional@wisc.edu please", NAMES, {}, "you can reach me please", {}],
  ["email plain", "the form had casey.fictional@wisc.edu on it", NAMES, {}, "the form had on it", {}],
  ["email empties its sentence", "You can write to me. My email is robin.lee at wisc dot edu.", NAMES, { includeTier2: true }, "You can write to me.", {}],
  ["phone plain", "call (608) 555-0142 tonight", NAMES, {}, "call tonight", {}],
  ["spaced phone", "call 6 0 8 5 5 5 0 1 4 2 after class", NAMES, { includeTier2: true }, "call after class", {}],
  ["handle value with phrase", "my snap is robin.draws99 add me", NAMES, { includeTier2: true }, "add me", {}],
  ["phone after modal keeps verb phrase", "you can call me at 608-555-0142 in the evening", NAMES, {},
    "you can call me in the evening", {}],
  ["phone imperative phrase deleted", "call me at 608-555-0142 tonight", NAMES, {}, "tonight", {}],
  ["link after at", "we met at https://uwmadison.zoom.us/j/987654321 yesterday", NAMES, {}, "we met yesterday", {}],
  ["bare domain after on", "it is on www.example.com/notes for you", NAMES, {}, "it is for you", {}],
  ["obfuscated email after to", "write to robin.lee at wisc dot edu instead", NAMES, { includeTier2: true }, "write instead", {}],
  ["obfuscated email whole text", "my email is robin.lee at wisc dot edu", NAMES, { includeTier2: true }, "", {}],

  /* ---- digit shapes: deleted, grammar guarded ---- */
  ["ssn deleted", "he wrote 078-05-1120 on the form", NAMES, {}, "he wrote on the form", {}],
  ["ssn spaced absorbs like", "it looked like 078 05 1120 to me", NAMES, { includeTier2: true }, "it looked to me", {}],
  ["card after a noun", "the number 4111111111111111 was on it", NAMES, {}, "the number was on it", {}],
  ["card after a copula left", "my card is 4111 1111 1111 1111 if that helps", NAMES, {},
    "my card is 4111 1111 1111 1111 if that helps", { unfilledKind: "card" }],
  ["nine digits after a copula left", "the id was 123456789 i think", NAMES, { includeTier2: true },
    "the id was 123456789 i think", { unfilledText: "123456789" }],
  ["ip deleted", "the address 192.168.1.10 showed up", NAMES, {}, "the address showed up", {}],
  ["zip absorbs in", "back home in 53703 with my family", NAMES, { includeTier2: true }, "back home with my family", {}],
  ["zip after a verb", "the form said 53703 on it", NAMES, { includeTier2: true }, "the form said on it", {}],
  ["over-captured span left", "the form said 53703-1234 on it", NAMES, { includeTier2: true },
    "the form said 53703-1234 on it", { unfilledText: "53703-1234 o" }],
  ["coordinates deleted", "the pin was 43.0731, -89.4012 exactly", NAMES, { includeTier2: true }, "the pin was exactly", {}],

  /* ---- places, rooms, dates ---- */
  ["hall full", "I moved into Sellery Hall this fall", NAMES, { includeTier2: true }, "I moved into my residence hall this fall", {}],
  ["hall bare", "everyone in Witte is sick this week", NAMES, { includeTier2: true }, "everyone in my residence hall is sick this week", {}],
  ["hall after the", "I went to the Sellery Hall program", NAMES, { includeTier2: true }, "I went to the residence hall program", {}],
  ["hall at sentence start", "Sellery Hall is where I live", NAMES, { includeTier2: true }, "My residence hall is where I live", {}],
  ["fuzzy hall", "over in Sellrey again tonight", NAMES, { includeTier2: true }, "over in my residence hall again tonight", {}],
  ["address after to", "the package went to 123 Main Street yesterday", NAMES, { includeTier2: true }, "the package went to where I live yesterday", {}],
  ["address after live at", "i live at 433 Park Street now", NAMES, { includeTier2: true }, "i live at my building now", {}],
  ["po box", "mail it to PO Box 1234 please", NAMES, { includeTier2: true }, "mail it to a PO Box please", {}],
  ["po box after article left", "send it to a PO Box 1234 please", NAMES, { includeTier2: true },
    "send it to a PO Box 1234 please", { unfilledKind: "pobox" }],
  ["room bare", "come by room 412 sometime", NAMES, { includeTier2: true }, "come by my room sometime", {}],
  ["room after possessive", "my room 412 is loud", NAMES, { includeTier2: true }, "my room is loud", {}],
  ["apartment third person", "she is in apt 4B now", NAMES, { includeTier2: true }, "she is in their room now", {}],
  ["born date absorbed", "she was born on 2004-05-17 in spring", NAMES, { includeTier2: true }, "she was born in spring", {}],
  ["birthday date left", "my birthday is March 3 and nobody remembered", NAMES, { includeTier2: true },
    "my birthday is March 3 and nobody remembered", { unfilledText: "March 3" }],
  ["age left", "I am 19 years old and far from home", NAMES, { includeTier2: true },
    "I am 19 years old and far from home", { unfilledKind: "age" }],
  ["place value left", "i live in Chicago with my sister", NAMES, { includeTier2: true },
    "i live in Chicago with my sister", { unfilledKind: "place" }],

  /* ---- the rulings: tier 2 off by default (D2), per-detail choice, keep (D3) ---- */
  ["tier 2 left by default", "I moved into Sellery Hall this fall", NAMES, {}, "I moved into Sellery Hall this fall",
    { possibleLeft: "Sellery Hall", minChanges: 0 }],
  ["tier 2 filled per detail", "I moved into Sellery Hall this fall", NAMES, { decisions: { "Sellery Hall": "fill" } },
    "I moved into my residence hall this fall", {}],
  ["tier 1 kept", "reach me at casey.fictional@wisc.edu please", NAMES, { decisions: { "casey.fictional@wisc.edu": "keep" } },
    "reach me at casey.fictional@wisc.edu please", { keptKind: "email" }],
  ["tier 2 kept", "I moved into Sellery Hall this fall", NAMES, { includeTier2: true, decisions: { "Sellery Hall": "keep" } },
    "I moved into Sellery Hall this fall", { keptKind: "hall" }],
];

function decisionsFor(text, spans, byNeedle) {
  if (!byNeedle) return null;
  const out = {};
  for (const [needle, d] of Object.entries(byNeedle)) {
    const at = text.indexOf(needle);
    if (at < 0) throw new Error(`needle not in text: ${needle}`);
    const span = spans.find((s) => s.start <= at && s.end >= at + needle.length);
    if (!span) throw new Error(`no span covers: ${needle}`);
    out[`${span.start}:${span.end}`] = d;
  }
  return out;
}

for (const [label, text, names, opts, expected, extra] of CASES) {
  check(label, () => {
    const spans = highlightSpans(text, { names });
    const r = fillText(text, spans, {
      names,
      includeTier2: !!opts.includeTier2,
      decisions: decisionsFor(text, spans, opts.decisions),
    });
    if (expected !== null) eq(r.text, expected, "filled text");
    eq(revertText(r.text, r.changes), text, "revert round-trip");
    if (extra.unfilledKind && !r.unfilled.some((u) => u.kind === extra.unfilledKind)) {
      throw new Error(`expected an unfilled ${extra.unfilledKind}, got ${JSON.stringify(r.unfilled)}`);
    }
    if (extra.unfilledText && !r.unfilled.some((u) => u.text === extra.unfilledText)) {
      throw new Error(`expected ${JSON.stringify(extra.unfilledText)} unfilled, got ${JSON.stringify(r.unfilled)}`);
    }
    if (extra.keptKind && !r.kept.some((k) => k.kind === extra.keptKind)) {
      throw new Error(`expected a kept ${extra.keptKind}, got ${JSON.stringify(r.kept)}`);
    }
    if (extra.possibleLeft && !r.possibleLeft.some((p) => p.text === extra.possibleLeft)) {
      throw new Error(`expected ${JSON.stringify(extra.possibleLeft)} in possibleLeft, got ${JSON.stringify(r.possibleLeft)}`);
    }
    if (extra.minChanges !== undefined && r.changes.length < extra.minChanges) {
      throw new Error(`expected at least ${extra.minChanges} changes, got ${r.changes.length}`);
    }
    if (extra.minChanges === 0 && r.changes.length !== 0) throw new Error(`expected no changes, got ${JSON.stringify(r.changes)}`);
  });
}

/* A dense text: many kinds at once, filled together; the original comes back whole. */
check("dense text round-trip", () => {
  const text = "Jordan Rivera (casey@wisc.edu, 608-555-0142) lives in Sellery Hall, room 412, 53703 — my roommate Sarah Kim, born March 3, 2004, 19 years old, alex at wisc dot edu, 4111 1111 1111 1111.";
  const spans = highlightSpans(text, { names: NAMES });
  const r = fillText(text, spans, { names: NAMES, includeTier2: true });
  if (r.changes.length < 5) throw new Error(`expected at least 5 changes, got ${r.changes.length}: ${JSON.stringify(r.changes)}`);
  if (r.text.includes("Jordan Rivera") || r.text.includes("casey@wisc.edu") || r.text.includes("608-555-0142")) {
    throw new Error(`identifiers survived the fill: ${r.text}`);
  }
  eq(revertText(r.text, r.changes), text, "dense revert round-trip");
});

/* Two contact details side by side: both come out, and the original comes back. */
check("adjacent contacts round-trip", () => {
  const text = "mail casey.fictional@wisc.edu, 608-555-0142 today";
  const spans = highlightSpans(text, { names: NAMES });
  const r = fillText(text, spans, { names: NAMES });
  if (r.text.includes("casey.fictional@wisc.edu") || r.text.includes("608-555-0142")) throw new Error(`contacts survived: ${r.text}`);
  eq(revertText(r.text, r.changes), text, "adjacent revert round-trip");
});

/* No spans, no changes; an empty text is safe. */
check("nothing to fill", () => {
  const r = fillText("I have been feeling overwhelmed with classes.", [], { names: NAMES });
  eq(r.text, "I have been feeling overwhelmed with classes.", "unchanged");
  eq(r.changes.length, 0, "no changes");
  eq(fillText("", [], {}).text, "", "empty text");
});

console.log(`screening-autofill battery: ${passed} passed, ${failed} failed`);
for (const f of failures) console.log(`  FAIL ${f}`);
if (failed) process.exit(1);
