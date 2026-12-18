/* Two-tier highlighting of identifying details in text a person is screening or composing
 * (SPILL screening highlights v2, 15 November 2026 — supersedes the single-tier patterns the
 * screening editor shipped with earlier the same day).
 *
 * Screening asks a human to take identifying details out of a SPILL, and a supporter composing a
 * response can put them back in. Nothing here removes or changes a word — the module only reports
 * the spans an editor backdrop shades (site/assets/js/lib/highlight-editor.js), in two tiers:
 *
 *   tier 1 "matched" — high-confidence identifiers: the shapes that are identifying in themselves
 *     (an email address, a US phone number, an @handle, a link, an SSN-shaped or card-shaped
 *     number, an IP address) and exact matches of names the surface already holds (see below).
 *   tier 2 "might be sensitive" — lower-confidence signals a screener should look at: name-like
 *     capitalised sequences, street addresses and ZIP codes, obfuscated or near-miss forms of the
 *     tier-1 shapes, long digit runs, dates in birth-date contexts, ages, room numbers, UW–Madison
 *     residence halls, the values that disclosure phrases introduce ("my name is …"), a student
 *     number named as one, a written-out password or PIN, and initials standing for a name
 *     (the last three added 15 November 2026 from the tier-2 coverage audit).
 *
 * The taxonomy follows the reference detectors — Microsoft Presidio's entity list, Google Cloud
 * DLP's infoTypes, Amazon Comprehend's PII entity types, and the HIPAA Safe Harbor identifier
 * list — cut down to what an anonymous peer-support message can contain and what a pattern can
 * honestly spot. The full research, including what was rejected and why, is in
 * SPILL-SCREENING-HIGHLIGHTS-V2-HANDOFF-2026-11-15.md. The standing rule between the tiers:
 * an exact match is tier 1; a fuzzy or near match is tier 2 — never dropped, never promoted.
 *
 * Matched names come from the caller: `names` is the list of people's names the surface already
 * legitimately holds in the client (the case's coordinator and assigned supporters on the
 * screening page; the supporter's own name in the response editor). The module never fetches
 * anything; a surface that holds no names simply gets no name matches.
 *
 * Pure and DOM-free so the battery in test/screening-highlights.test.mjs can run it in Node. */

/* ---------------- the curated sets (extend here, in this one place) ---------------- */

/* Disclosure phrases: saying one of these usually means an identifier is the next thing typed.
 * Each entry is [phrase, mode]:
 *   "name"    the value is a person's name — flag the 1–3 tokens that follow.
 *   "contact" the value is a way to reach the writer — flag the contact-shaped tokens that follow.
 *   "place"   the value is a place or organisation — flag the tokens that follow, unless they are
 *             only the context everyone shares (a dorm, Madison, campus).
 *   "relation" the phrase names a relationship to a specific, findable person — flag the name
 *             that follows, or the phrase itself when no name follows.
 *   "secret"  the value is a credential the writer typed out ("my password is …") — flag the
 *             single token that follows, unless it only describes the secret (see
 *             SECRET_DESCRIPTORS below).
 * Matching is case-insensitive and apostrophes are optional ("my name's" / "my names"). */
export const DISCLOSURE_PHRASES = [
  ["my name is", "name"], ["my name's", "name"], ["his name is", "name"], ["her name is", "name"],
  ["their name is", "name"], ["i go by", "name"], ["call me", "name"],
  ["text me at", "contact"], ["call me at", "contact"], ["reach me at", "contact"],
  ["email me at", "contact"], ["message me at", "contact"], ["dm me at", "contact"],
  ["my email is", "contact"], ["my number is", "contact"], ["my phone number is", "contact"],
  ["my phone is", "contact"], ["my cell is", "contact"], ["my snap is", "contact"],
  ["my snapchat is", "contact"], ["my insta is", "contact"], ["my instagram is", "contact"],
  ["my discord is", "contact"], ["my tiktok is", "contact"], ["my venmo is", "contact"],
  ["find me on", "contact"], ["add me on", "contact"],
  ["my password is", "secret"], ["my pin is", "secret"], ["my pin number is", "secret"],
  ["my passcode is", "secret"],
  ["i live at", "place"], ["my address is", "place"], ["i live in", "place"], ["living in", "place"],
  ["i stay at", "place"], ["i go to", "place"], ["i attend", "place"], ["i work at", "place"],
  ["i study at", "place"], ["my school is", "place"], ["my dorm is", "place"],
  ["my roommate", "relation"], ["my suitemate", "relation"], ["my professor", "relation"],
  ["my advisor", "relation"], ["my adviser", "relation"], ["my therapist", "relation"],
  ["my counselor", "relation"], ["my counsellor", "relation"], ["my doctor", "relation"],
  ["my psychiatrist", "relation"], ["my boss", "relation"], ["my manager", "relation"],
  ["my coach", "relation"], ["my instructor", "relation"], ["my lab partner", "relation"],
  ["my case manager", "relation"], ["my research advisor", "relation"], ["my ta", "relation"],
  ["my ra", "relation"],
];

/* UW–Madison residence halls. `distinctive` names are not ordinary English words or common
 * surnames, so a bare mention in a living context ("in Sellery", "over at Witte") is worth a
 * look; the rest only shade with "Hall" after them, because as bare words they are people's
 * names at least as often as buildings. */
export const RESIDENCE_HALLS = {
  distinctive: ["Sellery", "Witte", "Ogg", "Chadbourne", "Dejope", "Leopold", "Kronshage",
    "Lichstein", "Slichter", "Jorns", "Humphrey", "Barnard", "Tripp"],
  withHall: ["Adams", "Bradley", "Cole", "Davis", "Doyle", "Mack", "Merit", "Phillips",
    "Rust-Schreiner", "Showerman", "Smith", "Sullivan", "Waters"],
};

/* Name parts that are also ordinary English words: they match only inside a full name, never
 * alone — "will" the verb is not Will the person. */
const COMMON_WORD_NAME_PARTS = new Set(["will", "mark", "bill", "rich", "grace", "hope", "faith",
  "may", "june", "april", "summer", "autumn", "ray", "guy", "art", "gene", "miles", "chase",
  "hunter", "fisher", "mason", "page", "lane", "reed", "cole", "dale", "brook", "stone"]);

/* Words that end a phrase's value: "my name is Alex and I…" captures "Alex", not "Alex and I". */
const VALUE_STOPWORDS = new Set(["and", "the", "a", "an", "is", "was", "are", "were", "has",
  "have", "had", "said", "says", "told", "who", "that", "this", "it", "its", "but", "so",
  "then", "when", "because", "about", "again", "today", "tonight", "yesterday", "please",
  "just", "really", "very", "not", "no", "in", "on", "at", "to", "for", "with", "from", "by",
  "if", "or", "as", "am", "i", "we", "you", "he", "she", "they", "my", "me", "im", "i'm"]);

/* Words that describe a secret rather than being one: "my password is strong" states a
 * property, it does not write the password out, so a secret phrase followed by one of these
 * flags nothing. A password that happens to be one of these words is missed — the accepted
 * cost of not shading ordinary prose. */
const SECRET_DESCRIPTORS = new Set(["strong", "secure", "long", "short", "unique", "complex",
  "complicated", "simple", "easy", "hard", "weak", "good", "bad", "safe", "different", "same",
  "new", "old", "private", "personal", "random", "memorable"]);

/* Capitalised sequences that are the shared context, not an identifier: the university and the
 * service itself are named in ordinary SPILLs and responses without identifying anyone. */
const SHARED_CONTEXT = ["badger supports", "university of wisconsin", "uw madison", "uw-madison", "uw–madison"];

/* First words of a sentence that are not names, so a capitalised pair opening a sentence is not
 * mistaken for one ("Thank You" is a sentence start, not a person). */
const SENTENCE_STARTERS = new Set(["the", "this", "that", "it", "i", "my", "we", "you", "they",
  "he", "she", "but", "and", "so", "then", "when", "if", "in", "on", "at", "for", "with", "as",
  "a", "an", "thank", "thanks", "please", "dear", "hello", "hi", "hey", "yes", "no", "well",
  "now", "after", "before", "during", "one", "two", "first", "last", "every", "each", "there",
  "here", "what", "how", "why", "who", "also", "just", "even", "still", "not", "do", "does",
  "did", "can", "could", "would", "should", "maybe", "honestly", "sometimes", "often",
  "lately", "recently", "today", "tonight", "yesterday", "tomorrow", "being", "feeling"]);

/* Place-phrase values that are only the shared context: "I live in a dorm" names no place. */
const GENERIC_PLACES = new Set(["dorm", "town", "city", "apartment", "house", "home", "campus",
  "wisconsin", "madison", "residence", "building", "small", "big", "quiet", "loud", "double",
  "single", "triple", "suite", "room"]);

/* Ordinary prose words that sit where an obfuscated email's local part would: in the
 * half-obfuscated form ("classes at wisc.edu") they mean the sentence is prose, not an address. */
const COMMON_PROSE = new Set(["classes", "students", "people", "office", "courses", "staff",
  "team", "everyone", "someone", "anyone", "somebody", "anybody", "nobody", "everything",
  "something", "anything", "nothing", "work", "school", "home", "back", "night", "morning",
  "day", "week", "year", "time", "place", "point", "end", "start", "least", "most", "more",
  "less", "once", "twice", "heart", "large", "small", "group", "members", "friends"]);

/* Titles that stand in front of a name after a relation phrase ("my professor Dr. Reyes"):
 * the value is the name behind the title, not the title. */
const TITLES = new Set(["dr", "mr", "mrs", "ms", "miss", "prof"]);

/* ---------------- small helpers ---------------- */

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* Damerau–Levenshtein distance, giving up as soon as it provably exceeds `max` (returns max + 1).
 * Used for the fuzzy tier: a misspelt name or hall is a near match, and a near match is tier 2. */
export function editDistanceAtMost(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length, n = b.length;
  let prev2 = null, prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev; prev = cur; cur = new Array(n + 1);
  }
  return prev[n];
}

const luhnOk = (digits) => {
  let sum = 0, dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return digits.length >= 13 && sum % 10 === 0;
};

/* ---------------- the matcher ---------------- */

export function highlightSpans(text, { names = [] } = {}) {
  if (!text) return [];
  const spans = [];            // {start, end, tier}
  const claimed = [];          // [start, end) already taken, either tier
  const overlaps = (a, b) => claimed.some(([x, y]) => a < y && x < b);
  const add = (tier, start, end) => {
    /* A sentence's trailing punctuation is not part of what it follows. */
    while (end > start && /[.,;:!?]/.test(text[end - 1])) end--;
    if (end > start && text[end - 1] === ")" && !text.slice(start, end).includes("(")) end--;
    if (end <= start || overlaps(start, end)) return;
    spans.push({ start, end, tier });
    claimed.push([start, end]);
  };
  const run = (tier, re, check) => {
    for (const m of text.matchAll(re)) {
      const g = check ? check(m) : [m.index, m.index + m[0].length];
      if (g) add(tier, g[0], g[1]);
    }
  };

  /* ---------- tier 1: shapes that are identifying in themselves ---------- */

  run(1, /https?:\/\/[^\s<]+/g);                                            // a link, with its scheme
  run(1, /www\.[^\s<]+/g);                                                  // a link starting www.
  run(1, /\b(?:[a-z0-9-]+\.)+(?:com|edu|org|net|io|gov|us|co|me)\/[^\s<]*/gi); // a bare domain with a path
  run(1, /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi);                   // an email address
  run(1, /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g);         // an SSN, separators and all
  /* A card number: 13–19 digits, in groups or in a run, that passes the Luhn checksum — the
   * checksum is what separates a card from any other long number (Presidio does the same). */
  run(1, /(?:\d[ -]?){12,18}\d/g, (m) => {
    const digits = m[0].replace(/\D/g, "");
    return luhnOk(digits) ? [m.index, m.index + m[0].length] : null;
  });
  run(1, /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g); // an IPv4 address
  run(1, /(?<!\d)(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-]?)\d{3}[\s.-]?\d{4}(?!\d)/g);         // a US phone number
  run(1, /@[a-z0-9._]{2,}/gi);                                              // an @handle

  /* ---------- tier 1: names matched against the names this surface holds ---------- */

  const nameParts = new Set();
  for (const raw of names) {
    const name = String(raw || "").trim().replace(/\s+/g, " ");
    if (!name) continue;
    const full = new RegExp(`(?<![A-Za-z])${escapeRe(name).replace(/ /g, "\\s+")}(?![A-Za-z])`, "gi");
    run(1, full);
    for (const part of name.split(" ")) {
      const p = part.replace(/[^A-Za-z'-]/g, "");
      if (p.length >= 3 && !COMMON_WORD_NAME_PARTS.has(p.toLowerCase())) nameParts.add(p.toLowerCase());
    }
  }
  /* A part does not match inside a longer token ("casey" inside "casey.fictional99" is a
   * handle being built, not the name standing alone). */
  for (const p of nameParts) run(1, new RegExp(`(?<![A-Za-z])${escapeRe(p)}(?![A-Za-z]|\\.[A-Za-z0-9])`, "gi"));

  /* ---------- tier 2: obfuscated and near-miss forms of the tier-1 shapes ---------- */

  /* An email with the @ or the dots spelled or bracketed: "alex at wisc dot edu",
   * "alex(at)wisc(dot)edu", "alex [at] wisc.edu". The exact form is tier 1 above; this is the
   * same identifier typed defensively, so it lands here, never dropped. The half-obfuscated
   * form (a bare "at" and real dots) is also how prose reads — "classes at wisc.edu" — so that
   * form is refused when the word before "at" is an ordinary prose word. */
  run(2, /[a-z0-9._%+-]+\s*(?:@|\(\s*at\s*\)|\[\s*at\s*\]|\bat\b)\s*(?:[a-z0-9-]+\s*(?:\(\s*dot\s*\)|\[\s*dot\s*\]|\bdot\b|\.)\s*)+(?:edu|com|org|net|io|gov|us|me|co)\b/gi,
    (m) => {
      if (!/\bat\b|dot/i.test(m[0])) return null;
      const spelledOut = /\(\s*(at|dot)\s*\)|\[\s*(at|dot)\s*\]|\bdot\b/i.test(m[0]);
      if (!spelledOut) {
        const local = m[0].split(/\s+at\s+/i)[0].toLowerCase();
        if (COMMON_PROSE.has(local)) return null;
      }
      return [m.index, m.index + m[0].length];
    });

  /* A phone number typed a digit at a time ("6 0 8 5 5 5 0 1 4 2"), or with a letter standing
   * in for a digit ("608-555-O142", zero spelled as the letter O). Normalise and count digits. */
  run(2, /(?:\d\s+){9}\d(?!\d)/g);
  run(2, /[+()0-9OoIl][0-9OoIl\s.()-]{8,}[0-9OoIl]/g, (m) => {
    if (!/[OoIl]/.test(m[0])) return null;
    const digits = m[0].replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/\D/g, "");
    return digits.length === 10 || (digits.length === 11 && digits.startsWith("1"))
      ? [m.index, m.index + m[0].length] : null;
  });
  /* A phone number with doubled spaces where the separators go. */
  run(2, /(?<!\d)(?:\+?1\s+)?(?:\(\d{3}\)\s*|\d{3}\s{2,})\d{3}\s{2,}\d{4}(?!\d)/g);

  /* ---------- tier 2: disclosure phrases and the values they introduce ---------- */

  const phraseRes = DISCLOSURE_PHRASES.map(([phrase, mode]) => ({
    mode,
    re: new RegExp(`(?<![A-Za-z])${escapeRe(phrase).replace(/'/g, "'?").replace(/ /g, "\\s+")}(?![A-Za-z])`, "gi"),
  }));
  const wordAt = (from) => {
    const m = /^[A-Za-z0-9][A-Za-z0-9.'@_%+-]*/.exec(text.slice(from));
    return m ? { word: m[0], end: from + m[0].length } : null;
  };
  /* The tokens following position `from`: up to `max`, stopping at punctuation and stopwords.
   * A leading title ("Dr.", "Prof.") is stepped over — the value is the name behind it. */
  const valueAfter = (from, max, { contact = false } = {}) => {
    let pos = from, first = -1, last = -1, taken = 0;
    while (taken < max) {
      const gap = /^\s+/.exec(text.slice(pos));
      const start = pos + (gap ? gap[0].length : 0);
      if (start >= text.length || /[.,;:!?\n]/.test(text[start])) break;
      const w = wordAt(start);
      if (!w) break;
      const bare = w.word.replace(/[.'']+$/, "").toLowerCase();
      if (!contact && VALUE_STOPWORDS.has(bare)) break;
      if (contact && !/[\d@]/.test(w.word) && !/^(at|dot)$/i.test(bare) && taken > 0) break;
      if (first < 0 && TITLES.has(bare)) { pos = w.end; continue; }
      if (first < 0) first = start;
      last = w.end; pos = w.end; taken++;
    }
    return first < 0 ? null : [first, last];
  };
  for (const { mode, re } of phraseRes) {
    for (const m of text.matchAll(re)) {
      const after = m.index + m[0].length;
      if (mode === "contact") {
        const v = valueAfter(after, 6, { contact: true });
        if (v) add(2, v[0], v[1]);
      } else if (mode === "place") {
        const v = valueAfter(after, 4);
        if (v) {
          const words = text.slice(v[0], v[1]).toLowerCase().split(/\s+/);
          if (!words.every((w) => GENERIC_PLACES.has(w))) add(2, v[0], v[1]);
        }
      } else if (mode === "name") {
        const v = valueAfter(after, 3);
        if (v) add(2, v[0], v[1]); else add(2, m.index, after);
      } else if (mode === "secret") {
        /* A written-out password or PIN: the single token that follows is the credential
         * (a colon or equals sign may sit between the phrase and the value). A word that
         * only describes the secret flags nothing, and with no value after it the phrase
         * alone leaks nothing — so unlike "name" mode there is no phrase-itself fallback. */
        const colon = /^\s*[:=]/.exec(text.slice(after));
        const v = valueAfter(colon ? after + colon[0].length : after, 1);
        if (v && !SECRET_DESCRIPTORS.has(text.slice(v[0], v[1]).replace(/[.'']+$/, "").toLowerCase())) add(2, v[0], v[1]);
      } else { /* relation: the name if one follows, else the phrase itself */
        const isGap = /^\s+(?:is|was)\s+/i.exec(text.slice(after));
        const v = valueAfter(isGap ? after + isGap[0].length : after, 2);
        if (v && /^[A-Z]/.test(text[v[0]])) add(2, v[0], v[1]); else add(2, m.index, after);
      }
    }
  }

  /* ---------- tier 2: a student number, named as one ---------- */

  /* FERPA names the student number outright, and the coverage audit found the gap: the
   * digit-run rules below catch a bare run only at nine digits, and a shorter or lettered
   * number escapes entirely. The label is what makes a shorter run identifying — an
   * unlabelled seven-digit number stays clean by design — so the pattern is the words
   * "student"/"campus" + ID/number, then the value: 6–10 digits, dashes or spaces allowed
   * between them, one leading letter allowed. A value that runs longer is left whole to
   * the digit-run rules rather than shaded in part. This block runs before those rules so
   * a student number is one highlight, not two overlapping ones; a value in phone shape
   * was already claimed at tier 1 above and keeps that tier. */
  for (const m of text.matchAll(/(?<![A-Za-z])(?:student|campus)\s+(?:id|number|no\.?|#)(?![A-Za-z])\s*(?:is\s+)?[:#]?\s*/gi)) {
    const from = m.index + m[0].length;
    const v = /^[A-Za-z]?\d(?:[\s-]?\d){5,9}(?!\d)(?![\s-]\d)/.exec(text.slice(from));
    if (v) add(2, from, from + v[0].length);
  }

  /* ---------- tier 2: places, addresses and numbers with no certain shape ---------- */

  const hallAlt = [...RESIDENCE_HALLS.distinctive, ...RESIDENCE_HALLS.withHall].map(escapeRe).join("|");
  run(2, new RegExp(`\\b(?:${hallAlt})\\s+Hall\\b`, "gi"));                 // any hall, named in full
  const distAlt = RESIDENCE_HALLS.distinctive.map(escapeRe).join("|");
  run(2, new RegExp(`\\b(?:in|at|from|near|into)\\s+(?:${distAlt})\\b`, "gi"),
    (m) => { const at = m[0].search(/[A-Z]/); return [m.index + at, m.index + m[0].length]; });
  run(2, /\b\d{1,6}\s+(?:[A-Za-z][A-Za-z.'-]*\s+){0,3}(?:Street|St|Avenue|Ave|Boulevard|Blvd|Drive|Dr|Road|Rd|Lane|Ln|Court|Ct|Way|Place|Pl|Terrace|Ter|Circle|Cir|Trail|Trl|Parkway|Pkwy)\b/gi); // a street address
  run(2, /\bP\.?\s?O\.?\s+Box\s+\d+\b/gi);                                  // a PO box
  run(2, /\b\d{5}(?:-\d{4})?\b/g, (m) => (/-/.test(m[0]) || !/00$/.test(m[0]) ? [m.index, m.index + m[0].length] : null)); // a ZIP code (a round number is likelier a count)
  run(2, /\b\d{3}\s\d{2}\s\d{4}\b/g);                                       // an SSN's shape, spaces for dashes
  run(2, /\b\d{9}\b/g);                                                     // nine digits in a run: an SSN or ID number without separators
  run(2, /\b\d{12,19}\b/g);                                                 // a longer run: an account or card number that failed the checksum
  run(2, /(?:\d{4}\s){2,}\d{2,4}\b/g);                                      // grouped digits: a card or account number, spaced out
  run(2, /\b(?:room|rm)\s*#?\s*\d{2,4}\b/gi);                               // a room number
  run(2, /\b(?:apt|apartment|suite|ste|unit)\s*#?\s*\d{1,4}[a-z]?\b/gi);    // an apartment or suite
  run(2, /-?\b\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}\b/g);                 // map coordinates
  run(2, /\b\d{1,2}\s*(?:years?\s*old|yrs?\.?\s*old|y\.?o\.?)\b/gi);       // an age, stated as one
  run(2, /\baged?\s+\d{1,2}\b/gi);

  /* A date is only flagged with a birth context near it: ordinary dates are how people talk
   * about their week, and shading them all would train everyone to ignore the shading (Google's
   * DLP guidance makes the same call — DATE_OF_BIRTH, not DATE). */
  const DATE = /\b(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})\b/g;
  for (const m of text.matchAll(DATE)) {
    const around = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 24);
    if (/\b(born|birthday|d\.?o\.?b\.?|date of birth)\b/i.test(around)) add(2, m.index, m.index + m[0].length);
  }

  /* ---------- tier 2: name-like capitalised sequences ---------- */

  const words = [];
  let prevEnd = 0;
  for (const m of text.matchAll(/[A-Za-z][A-Za-z'-]*/g)) {
    const gap = text.slice(prevEnd, m.index);
    words.push({
      word: m[0], start: m.index, end: m.index + m[0].length,
      cap: /^[A-Z]/.test(m[0]),
      sentenceStart: words.length === 0 ? !/\S/.test(gap) : /[.!?]\s*$/.test(gap) || gap.includes("\n"),
    });
    prevEnd = m.index + m[0].length;
  }
  for (let i = 0; i < words.length; i++) {
    if (!words[i].cap) continue;
    let j = i;
    while (j + 1 < words.length && words[j + 1].cap
      && /^\s+$/.test(text.slice(words[j].end, words[j + 1].start)) && j - i < 2) j++;
    if (j === i) continue;                       // a lone capitalised word is not enough
    let from = i;
    if (words[i].sentenceStart && SENTENCE_STARTERS.has(words[i].word.toLowerCase())) from = i + 1;
    if (j - from < 1) { i = j; continue; }
    const slice = words.slice(from, j + 1);
    const joined = slice.map((w) => w.word).join(" ").toLowerCase();
    if (SHARED_CONTEXT.some((s) => joined === s || joined.startsWith(`${s} `))) { i = j; continue; }
    add(2, slice[0].start, slice[slice.length - 1].end);
    i = j;
  }

  /* ---------- tier 2: initials standing for a name ---------- */

  /* "J.R. told me…" — the dotted form is the bounded one: two or three capital-and-period
   * pairs are initials in prose, while a bare pair of capitals is an acronym at least as
   * often (CS, UW, TA), so the bare form is left alone unless another rule catches it (a
   * relation phrase's value, or a capitalised pair with a surname after it). The dotted
   * forms that are places, not people — U.S., U.S.A., D.C. — are refused. Initials of a
   * held name are still tier 2: they are not the name itself, only a near form of it. */
  run(2, /(?<![A-Za-z])(?:[A-Z]\.){2,3}(?![A-Za-z])/g, (m) => {
    const bare = m[0].replace(/\./g, "").toLowerCase();
    return ["us", "usa", "dc"].includes(bare) ? null : [m.index, m.index + m[0].length];
  });

  /* ---------- tier 2: fuzzy near-misses of the matched names and the halls ---------- */

  const fuzzyTargets = [
    ...[...nameParts].map((p) => ({ key: p, min: 4 })),
    ...RESIDENCE_HALLS.distinctive.map((hh) => ({ key: hh.toLowerCase(), min: 5 })),
  ];
  if (fuzzyTargets.length) {
    for (const w of words) {
      const lw = w.word.toLowerCase();
      if (lw.length < 4 || overlaps(w.start, w.end)) continue;
      for (const tg of fuzzyTargets) {
        if (tg.key.length < tg.min || lw[0] !== tg.key[0]) continue;
        const max = tg.key.length >= 8 ? 2 : 1;
        if (Math.abs(lw.length - tg.key.length) > max) continue;
        if (editDistanceAtMost(lw, tg.key, max) <= max) { add(2, w.start, w.end); break; }
      }
    }
  }

  return spans.sort((a, b) => a.start - b.start);
}
