/* Auto-fill for the screening editor (SPILL screening auto-fill, 15 November 2026 — the proposal
 * is SPILL-AUTOFILL-PROPOSAL-2026-11-15.md; D1–D4 ruled there). A coordinator presses one
 * button and the draft's highlighted identifying details are replaced by plain stand-ins that
 * keep the sentence saying the same thing, minus the identity. Optional tool only: nothing
 * here runs unless the editor asks it to.
 *
 * The contract, from the proposal:
 *   - Only spans site/shared/highlight.mjs reports may change; every other character is
 *     identical to the original. The one widening allowed is D1: a contact detail comes out
 *     together with the phrase that introduces it ("text me at 608-…"), where the matcher
 *     knows the phrase — and only when the sentence still reads cleanly afterwards.
 *   - A detail with no clean stand-in is left exactly as written and reported in `unfilled`,
 *     still highlighted for the human. A missed fill is never a distorted sentence.
 *   - Contact details (email, phone, handle, link) are deleted (D1), never bracketed.
 *   - Tier 2 "might be" details are filled only when the caller includes them or the
 *     coordinator chose that one detail (D2). A detail the coordinator marked Keep is never
 *     touched, in either tier (D3).
 *   - One person, one stand-in, throughout the message; reverting the changes returns the
 *     original byte for byte (revertText, proven by the battery).
 *
 * Pure and DOM-free, like the matcher, so test/screening-autofill.test.mjs can run it in Node.
 * Deterministic patterns and the matcher's own curated lists only — no model, and the text
 * never leaves the page. */

import { DISCLOSURE_PHRASES, RESIDENCE_HALLS, editDistanceAtMost } from "./highlight.mjs";

/* ---------------- small text helpers ---------------- */

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD = /[A-Za-z0-9][A-Za-z0-9.'@_%+-]*/g;

/* The word tokens in text[0..end), as {word, start, end}. */
function tokensBefore(text, end) {
  const out = [];
  for (const m of text.slice(0, end).matchAll(WORD)) out.push({ word: m[0], start: m.index, end: m.index + m[0].length });
  return out;
}
const wordBefore = (text, start) => {
  const ts = tokensBefore(text, start);
  return ts.length ? ts[ts.length - 1] : null;
};
const wordAfter = (text, end) => {
  const rest = text.slice(end);
  const lead = /^\s*/.exec(rest)[0].length;
  const m = /^[A-Za-z0-9][A-Za-z0-9.'@_%+-]*/.exec(rest.slice(lead));
  if (!m) return null;
  return { word: m[0], start: end + lead, end: end + lead + m[0].length };
};
/* The last non-space character before pos ("" at the start). */
const charBefore = (text, pos) => {
  let i = pos - 1;
  while (i >= 0 && text[i] === " ") i--;
  return i >= 0 ? text[i] : "";
};
/* Does pos begin a sentence (start of text, or after . ! ? or a newline)? */
function sentenceStart(text, pos) {
  const before = text.slice(0, pos).replace(/\s+$/, "");
  if (!before) return true;
  return /[.!?]$/.test(before) || before.endsWith("\n");
}

const TITLES = new Set(["dr", "mr", "mrs", "ms", "miss", "prof"]);
const MODALS = new Set(["can", "could", "will", "would", "shall", "should", "may", "might", "must"]);
const COPULAS = new Set(["is", "are", "was", "were", "be", "been", "am"]);
/* Words that can absorb the loss of their object when a digit run after them is deleted. */
const ABSORBABLE = new Set(["in", "at", "on", "to", "for", "from", "by", "like", "near", "into", "over", "with", "without"]);
/* A word that starts a new clause: a digit run deleted in front of one leaves its verb stranded. */
const CLAUSE_STARTERS = new Set(["if", "and", "but", "or", "i", "you", "he", "she", "they", "we", "it",
  "the", "a", "an", "my", "his", "her", "their", "this", "that", "when", "because", "so", "then"]);
const POSSESSIVES = new Set(["my", "his", "her", "their", "our", "your"]);

/* Role nouns: "my <role> <Name>" — the relationship word is already in the text, so the name
 * after it is simply deleted. The first block is the matcher's own relation phrases; the rest
 * are the same kind of word a writer uses the same way. */
const ROLE_NOUNS = new Set([
  ...DISCLOSURE_PHRASES.filter(([, m]) => m === "relation").map(([p]) => p.replace(/^my\s+/, "")),
  "supporter", "friend", "partner", "boyfriend", "girlfriend", "wife", "husband", "mother",
  "father", "mom", "dad", "sister", "brother", "teacher", "mentor", "supervisor", "coworker",
  "colleague", "classmate", "teammate", "aunt", "uncle", "cousin", "grandma", "grandpa",
  "grandmother", "grandfather", "niece", "nephew", "daughter", "son", "tutor", "therapist",
]);

/* Disclosure phrases that end just before `start`, longest first. The matcher's value window
 * allows an "is/was" and a title between a relation phrase and its value; both are allowed
 * here too. Returns {phrase, mode, start} — start is where the phrase begins. */
function phraseBefore(text, start, modes) {
  const from = Math.max(0, start - 90);
  const before = text.slice(from, start);
  let best = null;
  for (const [phrase, mode] of DISCLOSURE_PHRASES) {
    if (modes && !modes.includes(mode)) continue;
    const re = new RegExp(`(?<![A-Za-z])${esc(phrase).replace(/'/g, "'?").replace(/ /g, "\\s+")}(?:\\s+(?:is|was))?(?:\\s+(?:dr|mr|mrs|ms|miss|prof)\\.?)?\\s*$`, "i");
    const m = re.exec(before);
    if (m && (!best || phrase.length > best.phrase.length)) best = { phrase, mode, start: from + m.index };
  }
  return best;
}
/* The disclosure phrase this span IS (the matcher flags a bare relation/name phrase when no
 * value follows it). */
function phraseItself(text, span) {
  const mine = text.slice(span.start, span.end).trim().toLowerCase().replace(/\s+/g, " ");
  for (const [phrase, mode] of DISCLOSURE_PHRASES) {
    if (mine === phrase.replace(/'/g, "'?") || mine === phrase) return { phrase, mode };
  }
  return null;
}

/* ---------------- the people and places the matcher knows ---------------- */

function nameIndex(names) {
  const held = [];
  for (const raw of names || []) {
    const full = String(raw || "").trim().replace(/\s+/g, " ");
    if (!full) continue;
    held.push({ full, key: full.toLowerCase(), parts: full.split(" ").map((p) => p.replace(/[^A-Za-z'-]/g, "").toLowerCase()).filter(Boolean) });
  }
  return held;
}
/* Which held person a span's text names: the full name, one of its parts, or a fuzzy
 * near-miss of a part. {key} is the consistency key — the held name itself. */
function personFor(spanText, held) {
  const lt = spanText.trim().toLowerCase().replace(/\s+/g, " ");
  for (const p of held) if (lt === p.key) return { key: p.key };
  if (!lt.includes(" ")) {
    const owners = held.filter((p) => p.parts.includes(lt));
    if (owners.length === 1) return { key: owners[0].key };
    if (owners.length > 1) return { key: lt };
    for (const p of held) for (const part of p.parts) {
      if (part.length < 4 || lt.length < 4 || lt[0] !== part[0]) continue;
      const max = part.length >= 8 ? 2 : 1;
      if (Math.abs(lt.length - part.length) <= max && editDistanceAtMost(lt, part, max) <= max) return { key: p.key };
    }
  }
  return null;
}
function hallFor(spanText) {
  const lt = spanText.trim().toLowerCase();
  const bare = lt.replace(/\s+hall$/, "");
  if (RESIDENCE_HALLS.distinctive.some((x) => x.toLowerCase() === bare)) return true;
  if (lt.endsWith(" hall") && [...RESIDENCE_HALLS.distinctive, ...RESIDENCE_HALLS.withHall].some((x) => x.toLowerCase() === bare)) return true;
  if (!lt.includes(" ")) {
    for (const hh of RESIDENCE_HALLS.distinctive) {
      const key = hh.toLowerCase();
      if (key.length < 5 || lt.length < 4 || lt[0] !== key[0]) continue;
      const max = key.length >= 8 ? 2 : 1;
      if (Math.abs(lt.length - key.length) <= max && editDistanceAtMost(lt, key, max) <= max) return true;
    }
  }
  return false;
}

/* ---------------- shapes (the span's own text, classified intrinsically) ---------------- */

const luhnOk = (digits) => {
  let sum = 0, dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return digits.length >= 13 && sum % 10 === 0;
};

function shapeKind(s) {
  const v = s.trim();
  if (/^https?:\/\//i.test(v) || /^www\./i.test(v) || /^(?:[a-z0-9-]+\.)+(?:com|edu|org|net|io|gov|us|co|me)\//i.test(v)) return "link";
  if (/^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(v)) return "email";
  if (/^@/.test(v)) return "handle";
  if (/^\d{3}-\d{2}-\d{4}$/.test(v) || /^\d{3}\s\d{2}\s\d{4}$/.test(v)) return "ssn";
  if (/^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(v)) return "ip";
  if (/^-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}$/.test(v)) return "coordinates";
  if (/^\d{5}(-\d{4})?$/.test(v)) return "zip";
  const digits = v.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/\D/g, "");
  const digitChars = v.replace(/[^\dOoIl]/g, "").length;
  if (digitChars >= 7 && digits.length >= 9 && digitChars / v.replace(/\s/g, "").length > 0.6) {
    if (digits.length === 10 || (digits.length === 11 && digits.startsWith("1"))) return "phone";
    if (luhnOk(v.replace(/\D/g, ""))) return "card";
    return "digits";
  }
  if (/^P\.?\s?O\.?\s+Box\s+\d+$/i.test(v)) return "pobox";
  if (/^\d{1,6}\s+(?:[A-Za-z][A-Za-z.'-]*\s+){0,3}(?:Street|St|Avenue|Ave|Boulevard|Blvd|Drive|Dr|Road|Rd|Lane|Ln|Court|Ct|Way|Place|Pl|Terrace|Ter|Circle|Cir|Trail|Trl|Parkway|Pkwy)$/i.test(v)) return "address";
  if (/^(?:room|rm|apt|apartment|suite|ste|unit)\s*#?\s*\d/i.test(v)) return "room";
  if (/^\d{1,2}\s*(?:years?\s*old|yrs?\.?\s*old|y\.?o\.?)|^(?:aged?)\s+\d{1,2}$/i.test(v)) return "age";
  if (/^(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})$/.test(v)) return "date";
  /* An obfuscated email: the @ or the dots spelled or bracketed. */
  if (/(?:@|\(\s*at\s*\)|\[\s*at\s*\]|\bat\b)/i.test(v) && /(?:\(\s*dot\s*\)|\[\s*dot\s*\]|\bdot\b|\.)/i.test(v)
    && /(?:edu|com|org|net|io|gov|us|me|co)\b/i.test(v) && !/\s{3,}/.test(v)) return "email";
  return null;
}

/* ---------------- stand-ins ---------------- */

const capIfStart = (text, start, replacement) =>
  replacement && sentenceStart(text, start) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;

function addressStandIn(text, span) {
  const toks = tokensBefore(text, span.start);
  const wb = toks.length ? toks[toks.length - 1].word.toLowerCase() : "";
  const wb2 = toks.length > 1 ? toks[toks.length - 2].word.toLowerCase() : "";
  if (wb === "at" && ["live", "lives", "living", "stay", "staying", "stayed"].includes(wb2)) return "my building";
  if (wb === "to" || wb === "from") return "where I live";
  if (["in", "at", "on", "near"].includes(wb)) return "my building";
  return "where I live";
}

function roomStandIn(text, span) {
  const wb = wordBefore(text, span.start);
  if (wb && (POSSESSIVES.has(wb.word.toLowerCase()) || ["the", "a", "an"].includes(wb.word.toLowerCase()))) return "room";
  /* Whose room? The last pronoun in the sentence so far decides; a SPILL is the writer's
   * own story unless the sentence says otherwise. */
  const sentStart = Math.max(text.lastIndexOf(".", span.start), text.lastIndexOf("!", span.start),
    text.lastIndexOf("?", span.start), text.lastIndexOf("\n", span.start)) + 1;
  const pronouns = [...text.slice(sentStart, span.start).matchAll(/\b(i|we|she|he|they)\b/gi)].map((m) => m[1].toLowerCase());
  const last = pronouns[pronouns.length - 1];
  return last && ["she", "he", "they"].includes(last) ? "their room" : "my room";
}

/* Is the span immediately preceded by "<possessive> <role noun>" (a title may sit between
 * the role and the name)? Then the relationship word is already in the text. */
function roleContext(text, span) {
  const toks = tokensBefore(text, span.start);
  let i = toks.length - 1;
  if (i >= 0 && TITLES.has(toks[i].word.toLowerCase().replace(/\.$/, ""))) i--;
  if (i < 0) return false;
  const two = i >= 1 ? `${toks[i - 1].word} ${toks[i].word}`.toLowerCase() : "";
  const one = toks[i].word.toLowerCase();
  const roleLen = ROLE_NOUNS.has(two) ? 2 : ROLE_NOUNS.has(one) ? 1 : 0;
  if (!roleLen) return false;
  const poss = toks[i - roleLen];
  return !!(poss && POSSESSIVES.has(poss.word.toLowerCase()));
}

/* A name. Relation context (a relation phrase, or "my <role>" right before) means the
 * relationship word is already in the text: the name is deleted and nothing is put back.
 * A possessive becomes "their". Anything else becomes the person's one stand-in. */
function namePlan(text, span, ctx, { relation = false, person = null } = {}) {
  const toks = tokensBefore(text, span.start);
  const prev = toks[toks.length - 1] || null;
  const prevWord = prev ? prev.word.toLowerCase().replace(/\.$/, "") : "";
  /* Partial capture: a lone surname whose first name stands right before it, unspanned
   * ("my professor Dr. Alan Reyes" — the span is "Reyes"). Filling it would leave the
   * first name behind, so it is the human's. A title or role word before is not this. */
  if (!relation && !text.slice(span.start, span.end).includes(" ") && prev && /^[A-Z]/.test(prev.word)
    && !TITLES.has(prevWord) && !ROLE_NOUNS.has(prevWord) && !sentenceStart(text, prev.start)) return null;
  const after = text.slice(span.end, span.end + 2);
  const poss = /^['’]s/.test(after) ? 2 : /^['’]/.test(after) ? 1 : 0;
  /* A possessive suffix can also sit inside the span itself ("Sarah Kim's"): for a relation
   * it belongs to the role word and stays in the text; for any other name it is part of
   * what "their" replaces. */
  const spanText = text.slice(span.start, span.end);
  const inPoss = /['’]s$/.test(spanText) ? 2 : /s['’]$/.test(spanText) ? 1 : 0;
  if (relation) {
    /* A short title directly before the name ("Dr. Reyes") goes with it; a role word
     * ("Professor Reyes") can stand alone and stays. */
    const start = prev && TITLES.has(prevWord) && /^\s*$/.test(text.slice(prev.end, span.start)) ? prev.start : span.start;
    return { start, end: span.end - inPoss, replacement: "" };
  }
  if (poss) return { start: span.start, end: span.end + poss, replacement: capIfStart(text, span.start, "their") };
  if (inPoss) return { start: span.start, end: span.end, replacement: capIfStart(text, span.start, "their") };
  const key = person ? person.key : text.slice(span.start, span.end).trim().toLowerCase().replace(/\s+/g, " ");
  if (!ctx.standins.has(key)) ctx.standins.set(key, "someone");
  return { start: span.start, end: span.end, replacement: capIfStart(text, span.start, ctx.standins.get(key)) };
}

/* ---------------- deletion ranges ----------------
 * A deletion is finalised against the original text around it, so the recorded range and
 * replacement describe the filled text exactly and revertText can rebuild the original.
 * The rules only ever touch the seam: a stranded space, a duplicated comma, an emptied
 * sentence's end mark, a possessive looking for its owner. */

/* A contact detail (D1): out with its introducing phrase where the matcher knows one and
 * the sentence survives it; else out with a trailing preposition; else out alone. */
function contactRange(text, span, phraseValue) {
  const pb = phraseBefore(text, span.start, ["contact"]);
  if (pb) {
    const wb = wordBefore(text, pb.start);
    const wbw = wb ? wb.word.toLowerCase() : "";
    const cb = charBefore(text, pb.start);
    const ok = phraseValue || sentenceStart(text, pb.start) || ",;:([".includes(cb) || ["and", "but", "or"].includes(wbw);
    if (ok && !MODALS.has(wbw) && !COPULAS.has(wbw)) return { start: pb.start, end: span.end };
  }
  const wb = wordBefore(text, span.start);
  if (wb && ["at", "on", "to"].includes(wb.word.toLowerCase()) && /^\s*$/.test(text.slice(wb.end, span.start))) {
    const b2 = wordBefore(text, wb.start);
    const b2w = b2 ? b2.word.toLowerCase() : "";
    if (!MODALS.has(b2w)) return { start: wb.start, end: span.end };
  }
  if (!(wb && COPULAS.has(wb.word.toLowerCase()))) return { start: span.start, end: span.end };
  return null;
}

/* A digit-shaped detail (SSN, card, IP, ZIP, coordinates, a bare run): out alone, taking a
 * preposition with it when the preposition would be left governing nothing. A number that
 * is a verb's complement ("the id was 123456789 i think") cannot come out cleanly. */
const ADVERBS = new Set(["today", "tonight", "yesterday", "tomorrow", "now", "please", "sometime",
  "sometimes", "exactly", "again", "later", "soon", "here", "there", "during", "before", "after", "until"]);
function digitRange(text, span) {
  const wb = wordBefore(text, span.start);
  const wa = wordAfter(text, span.end);
  const wbw = wb ? wb.word.toLowerCase() : "";
  const waw = wa ? wa.word.toLowerCase() : "";
  if (wb && COPULAS.has(wbw)) {
    if (!wa || CLAUSE_STARTERS.has(waw)) return null;
    return { start: span.start, end: span.end };
  }
  if (wb && ABSORBABLE.has(wbw) && /^\s*$/.test(text.slice(wb.end, span.start))
    && (!wa || CLAUSE_STARTERS.has(waw) || ABSORBABLE.has(waw) || ADVERBS.has(waw))) {
    return { start: wb.start, end: span.end };
  }
  return { start: span.start, end: span.end };
}

/* A birth-context date comes out only with the preposition that carries it
 * ("born on 2004-05-17 in spring" → "born in spring"); "my birthday is March 3" cannot. */
function dateRange(text, span) {
  const wb = wordBefore(text, span.start);
  if (wb && ["on", "in", "at"].includes(wb.word.toLowerCase()) && /^\s*$/.test(text.slice(wb.end, span.start))) {
    return { start: wb.start, end: span.end };
  }
  return null;
}

function finalizeDeletion(text, change, prevEnd, nextStart) {
  let { start, end } = change;
  const replacement = "";
  const before = text.slice(prevEnd, start);
  const after = text.slice(end, nextStart);
  const trail = / *$/.exec(before)[0].length;
  const beforeTrim = before.replace(/ +$/, "");
  const lastChar = beforeTrim.slice(-1);
  if (/^['’]s\b/.test(text.slice(end)) && trail) {
    start -= trail;                                    // "my roommate " + "'s" reattaches
  } else if (/[.!?]/.test(lastChar) && /^[.!?]/.test(text.slice(end))) {
    end += 1;                                          // an emptied sentence's end mark goes too
    if (!text.slice(end).trim()) start -= trail;
  } else if (/[,;:]$/.test(beforeTrim) && /^\s*[,;:]/.test(text.slice(end))) {
    end += /^\s*[,;:] ?/.exec(text.slice(end))[0].length;   // "left, " + ", and" → "left, and"
  } else if (trail && /^[.,;:!?)\]]/.test(text.slice(end))) {
    start -= trail;                                    // the space before punctuation goes
  } else if (trail && /^ /.test(text.slice(end))) {
    start -= trail;
    end += /^ +/.exec(text.slice(end))[0].length;      // exactly one space survives the seam
    return { ...change, start, end, replacement: " " };
  } else if (!before && /^ /.test(text.slice(end))) {
    end += /^ +/.exec(text.slice(end))[0].length;      // a deletion at the very start leaves no leading space
  } else if (!text.slice(end) && trail) {
    start -= trail;                                    // nothing after: trailing space goes,
    if (/[,;:]$/.test(text.slice(prevEnd, start).replace(/ +$/, ""))) {
      start -= 1;                                      // and a trailing comma with it
      start -= / *$/.exec(text.slice(prevEnd, start))[0].length;
    }
  }
  return { ...change, start, end, replacement };
}

/* ---------------- classification → a plan per span ---------------- */

const ORG_LAST = new Set(["union", "center", "centre", "library", "hospital", "school", "university",
  "college", "stadium", "arena", "museum", "theater", "theatre", "church", "station", "airport",
  "mall", "institute", "academy", "clinic", "commons", "pavilion", "plaza", "hotel"]);
const PLACE_PREPS = new Set(["at", "in", "near", "from", "inside", "outside"]);
const unfilled = (kind) => ({ kind, unfilled: true });

function planFor(text, span, ctx) {
  const s = text.slice(span.start, span.end);
  const shape = shapeKind(s);
  if (shape) {
    switch (shape) {
      case "link": case "email": case "handle": case "phone": {
        const r = contactRange(text, span, false);
        return r ? { kind: shape, ...r, replacement: "" } : unfilled(shape);
      }
      case "ssn": case "card": case "digits": case "ip": case "zip": case "coordinates": {
        const r = digitRange(text, span);
        return r ? { kind: shape, ...r, replacement: "" } : unfilled(shape);
      }
      case "date": {
        const r = dateRange(text, span);
        return r ? { kind: "date", ...r, replacement: "" } : unfilled("date");
      }
      case "age": return unfilled("age");
      case "address": return { kind: "address", start: span.start, end: span.end, replacement: capIfStart(text, span.start, addressStandIn(text, span)) };
      case "pobox": {
        const wb = wordBefore(text, span.start);
        if (wb && (POSSESSIVES.has(wb.word.toLowerCase()) || ["the", "a", "an"].includes(wb.word.toLowerCase()))) return unfilled("pobox");
        return { kind: "pobox", start: span.start, end: span.end, replacement: capIfStart(text, span.start, "a PO Box") };
      }
      case "room": return { kind: "room", start: span.start, end: span.end, replacement: capIfStart(text, span.start, roomStandIn(text, span)) };
      default: return unfilled(shape);
    }
  }
  const itself = phraseItself(text, span);
  if (itself) return unfilled(itself.mode === "place" ? "place" : itself.mode === "contact" ? "contact" : "name");
  if (hallFor(s)) {
    const wb = wordBefore(text, span.start);
    const base = wb && (POSSESSIVES.has(wb.word.toLowerCase()) || ["the", "a", "an"].includes(wb.word.toLowerCase())) ? "residence hall" : "my residence hall";
    return { kind: "hall", start: span.start, end: span.end, replacement: capIfStart(text, span.start, base) };
  }
  /* A place phrase's value can run long ("i live at 433 Park Street now" — the value takes
   * the time word too). If the span's leading words are a street address, fill just those
   * and leave the rest of the span exactly as written. */
  {
    const words = [...s.matchAll(/\S+/g)];
    for (let n = words.length - 1; n >= 2; n--) {
      const cut = words[n - 1].index + words[n - 1][0].length;
      if (shapeKind(s.slice(0, cut)) === "address") {
        const sub = { start: span.start, end: span.start + cut };
        return { kind: "address", ...sub, replacement: capIfStart(text, sub.start, addressStandIn(text, sub)) };
      }
    }
  }
  const pb = phraseBefore(text, span.start, null);
  if (pb) {
    if (pb.mode === "contact") {
      const r = contactRange(text, span, true);
      return r ? { kind: "contact", ...r, replacement: "" } : unfilled("contact");
    }
    if (pb.mode === "name") return unfilled("name");
    /* A written-out password or PIN (the matcher's "secret" phrases, added with the tier-2
     * additions): there is no stand-in for a credential and deletion was ruled only for
     * contact details, so the filler leaves it exactly as written, counted could-not-fill. */
    if (pb.mode === "secret") return unfilled("other");
    if (pb.mode === "relation") {
      const plan = namePlan(text, span, ctx, { relation: true });
      return plan ? { kind: "name", ...plan } : unfilled("name");
    }
    return unfilled("place");
  }
  const person = personFor(s, ctx.held);
  if (person) {
    const plan = namePlan(text, span, ctx, { person, relation: roleContext(text, span) });
    return plan ? { kind: "name", ...plan } : unfilled("name");
  }
  if (/^[A-Z][A-Za-z'-]*(\s+[A-Z][A-Za-z'-]*){1,2}$/.test(s.trim())) {
    const wb = wordBefore(text, span.start);
    const lastWord = s.trim().split(/\s+/).pop().toLowerCase();
    if (ORG_LAST.has(lastWord) || (wb && PLACE_PREPS.has(wb.word.toLowerCase()))) return unfilled("place");
    const plan = namePlan(text, span, ctx, { person: { key: s.trim().toLowerCase().replace(/\s+/g, " ") }, relation: roleContext(text, span) });
    return plan ? { kind: "name", ...plan } : unfilled("name");
  }
  return unfilled("other");
}

/* The kind of a span, for the audit's kept list — classification without planning. */
function kindOf(text, span, held) {
  const s = text.slice(span.start, span.end);
  const shape = shapeKind(s);
  if (shape) return shape;
  const itself = phraseItself(text, span);
  if (itself) return itself.mode === "place" ? "place" : itself.mode === "contact" ? "contact" : "name";
  if (hallFor(s)) return "hall";
  const pb = phraseBefore(text, span.start, null);
  if (pb) return pb.mode === "place" ? "place" : pb.mode === "contact" ? "contact" : pb.mode === "secret" ? "other" : "name";
  if (personFor(s, held)) return "name";
  if (/^[A-Z]/.test(s.trim())) return "name";
  return "other";
}

/* ---------------- the fill itself ---------------- */

/* fillText(text, spans, { names, decisions, includeTier2 })
 *   spans: highlightSpans output for `text`. decisions: a Map or plain object keyed
 *   "start:end" → "keep" | "fill". Returns { text, changes, kept, possibleLeft, unfilled }.
 *   changes carry the ORIGINAL coordinates and the exact replacement, so revertText
 *   rebuilds the original byte for byte. */
export function fillText(text, spans, { names = [], decisions = null, includeTier2 = false } = {}) {
  const dec = (span) => {
    if (!decisions) return null;
    const key = `${span.start}:${span.end}`;
    return decisions instanceof Map ? decisions.get(key) : decisions[key];
  };
  const ctx = { held: nameIndex(names), standins: new Map() };
  const changes = [], kept = [], possibleLeft = [], noFill = [];
  for (const span of spans || []) {
    const d = dec(span);
    const mine = text.slice(span.start, span.end);
    if (d === "keep") { kept.push({ start: span.start, end: span.end, tier: span.tier, kind: kindOf(text, span, ctx.held), text: mine }); continue; }
    const want = d === "fill" || span.tier === 1 || includeTier2;
    if (!want) { possibleLeft.push({ start: span.start, end: span.end, tier: span.tier, kind: kindOf(text, span, ctx.held), text: mine }); continue; }
    /* A span that cuts a word in two (a near-miss pattern that ran long, e.g. a ZIP code
     * whose trailing "on" was read as a letter-O phone number) has no clean fill: filling
     * it would eat half a word. It stays highlighted for the human. */
    const midWord = (span.end < text.length && /[A-Za-z]/.test(text[span.end]) && /[A-Za-z0-9]/.test(text[span.end - 1]))
      || (span.start > 0 && /[A-Za-z]/.test(text[span.start - 1]) && /[A-Za-z0-9]/.test(text[span.start]));
    if (midWord) { noFill.push({ start: span.start, end: span.end, tier: span.tier, kind: kindOf(text, span, ctx.held), text: mine }); continue; }
    const plan = planFor(text, span, ctx);
    if (!plan || plan.unfilled) { noFill.push({ start: span.start, end: span.end, tier: span.tier, kind: plan ? plan.kind : "other", text: mine }); continue; }
    /* A stand-in after "an" must start with a vowel, or the sentence breaks. */
    if (plan.replacement) {
      const wb = wordBefore(text, plan.start);
      if (wb && wb.word.toLowerCase() === "an" && !/^[aeiou]/i.test(plan.replacement)) {
        noFill.push({ start: span.start, end: span.end, tier: span.tier, kind: plan.kind, text: mine });
        continue;
      }
    }
    changes.push({ start: plan.start, end: plan.end, tier: span.tier, kind: plan.kind, original: text.slice(plan.start, plan.end), replacement: plan.replacement, spanStart: span.start, spanEnd: span.end });
  }
  /* Finalise deletions against their neighbours, in order, never crossing another change. */
  const ordered = changes.sort((a, b) => a.start - b.start);
  const final = [];
  for (let i = 0; i < ordered.length; i++) {
    const c = ordered[i];
    const prevEnd = final.length ? final[final.length - 1].end : 0;
    const nextStart = i + 1 < ordered.length ? ordered[i + 1].spanStart : text.length;
    const done = c.replacement === "" ? finalizeDeletion(text, c, prevEnd, nextStart) : c;
    if (done.start < prevEnd || done.end < done.start || done.start > done.end) { noFill.push({ start: c.spanStart, end: c.spanEnd, tier: c.tier, kind: c.kind, text: text.slice(c.spanStart, c.spanEnd) }); continue; }
    done.original = text.slice(done.start, done.end);   // the final range is the record revertText trusts
    final.push(done);
  }
  let out = "";
  let pos = 0;
  for (const c of final) { out += text.slice(pos, c.start) + c.replacement; pos = c.end; }
  out += text.slice(pos);
  return {
    text: out,
    changes: final.map(({ spanStart, spanEnd, ...c }) => c),
    kept, possibleLeft, unfilled: noFill,
  };
}

/* The audit kind of one span ("email", "name", "hall", …), for the kept-detail record. */
export function spanKind(text, span, { names = [] } = {}) {
  const ctx = buildCtx(text, names);
  return kindOf(text, span, ctx.held);
}

/* Rebuild the original from a filled text and its change map — byte for byte. */
export function revertText(filled, changes) {
  let delta = 0;
  const mapped = (changes || []).map((c) => {
    const filledStart = c.start + delta;
    delta += c.replacement.length - (c.end - c.start);
    return { ...c, filledStart };
  });
  let out = filled;
  for (const c of mapped.sort((a, b) => b.filledStart - a.filledStart)) {
    out = out.slice(0, c.filledStart) + c.original + out.slice(c.filledStart + c.replacement.length);
  }
  return out;
}
