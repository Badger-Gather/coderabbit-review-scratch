/* The HTML allow-list.
 *
 * This was a blocklist naming five tags, which therefore permitted <img>, <svg> and <form>.
 * It is an allow-list now, and the list matches sanitizeHTML() in app.js so the two halves
 * agree on what survives an edit.
 *
 * The table tags are load-bearing, not decoration: the compliance training carries a
 * two-column Action Word / Program reference that this would otherwise flatten the first time
 * somebody fixes a typo in it.
 *
 * Attribute policy follows the client's, which is stricter than the old server's: every
 * attribute is dropped except href on <a>, and an href survives only if it is http(s), mailto:
 * or an in-page #/ route — and, LEGAL-B, 9 August 2026, except a `class` on any other allowed
 * tag, and only when the class NAME is on the narrow, explicit allow-list below. The old server
 * kept attributes on allowed tags, which is how a style or an event handler could ride in on a
 * <span>; this is not that. It is not "keep class" — it is a fixed list of literal names, and
 * anything not on it is dropped exactly as any other attribute is.
 */

import { NOTICE_ARRAYS, TOP_LEVEL_SKIP } from "./merge.mjs";

const ALLOWED = new Set([
  "b", "strong", "i", "em", "u", "a", "p", "br", "h3", "h4", "ul", "ol", "li",
  "div", "span", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
  "figure", "figcaption",
]);

/* ---------- LEGAL-B, 9 August 2026 · THE CLASS ALLOW-LIST ----------
 *
 * THE BUG THIS CLOSES. Every attribute except `href` on `<a>` used to be dropped, full stop —
 * this file's own header said so. The AI Use Policy's stepped indentation under "Graphic
 * Design" and "Brainstorming and Research" (added 10 August 2026) is carried by
 * `<div class="ai-sub">`, so the prose survived a save and only the SHAPE silently died. It
 * could not be seen before this task because `adminSaveNotice` took no `docId` and reached the
 * privacy notice alone, which carries no classes at all.
 *
 * DERIVED, NOT GUESSED. This list is exactly the class names a script found by scanning every
 * `html` leaf of every document in the notice registry — repo/modules/legal.json and
 * repo/modules/ai-policy.json — for `class="…"` values. ops/_probe_legalb.mjs carries that same
 * scan and FAILS if it ever finds a class in either document that is not on this list, so the
 * two cannot silently drift apart. Run it (`node ops/_probe_legalb.mjs`) after editing either
 * document to see the scan's own printed findings.
 *
 * ADDING A CLASS TO A DOCUMENT MEANS ADDING IT HERE TOO. This is an allow-list of literal
 * names, not a permission to keep "class" in general — a class not spelled out below is
 * dropped, exactly as any other attribute this file does not name. Multiple classes on one
 * element: the allow-listed ones are kept, the rest dropped, emitted in the order they
 * appeared — see safeClass() below — so the output is deterministic rather than depending on
 * Set iteration order.
 *
 * MIRRORED BYTE FOR BYTE in repo/assets/js/app.js's own `sanitizeHTML()` (DOMParser-based, not
 * regex) — neither half can import the other, the same arrangement this file's header already
 * describes for the tag allow-list itself. */
const ALLOWED_CLASSES = new Set([
  "ai-sub",   // repo/modules/ai-policy.json — the stepped indentation under "2. Graphic Design"
              // and "2. Brainstorming and Research"
]);

/* Removed with their contents, not just unwrapped — the text inside a <script> is the
   payload, so keeping it would defeat the point. */
const KILL_WITH_CONTENTS = ["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "form"];

function safeHref(raw) {
  const v = String(raw || "").trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^mailto:/i.test(v)) return v;
  if (v.startsWith("#/") || v === "#") return v;
  return "";
}

/* The `class` attribute's value, filtered to ALLOWED_CLASSES and nothing else. Kept in the
   order they appeared in the source — not sorted, not de-duplicated by a Set's own iteration
   order — because two different orderings of the same allowed classes would be two different
   byte strings, and the hard acceptance below is a byte comparison. `<a>` never reaches this:
   see the header above and the call site — an anchor's own attributes are decided entirely by
   the href branch, and adding a class there would be a second, undocumented way an attribute
   could ride in on the one tag this file is strictest about. */
function safeClass(attrs) {
  const m = /\bclass\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs || "");
  const raw = m ? (m[2] ?? m[3] ?? "") : "";
  if (!raw) return "";
  const kept = [];
  for (const name of raw.split(/\s+/)) {
    if (name && ALLOWED_CLASSES.has(name) && !kept.includes(name)) kept.push(name);
  }
  return kept.join(" ");
}

/* ---------- WHAT COUNTS AS A TAG — ONE EXPRESSION, READ BY BOTH FUNCTIONS ----------
 *
 * A1, 20 August 2026. Two separate expressions used to answer "is this a tag": the one inside
 * sanitizeHTML() required a closing bracket, and the one inside droppedTags() did not. Every
 * consequence of that gap ran the same direction — towards saying a thing was removed while
 * keeping it:
 *
 *   sanitizeHTML('<p>hi</p><img src=x onerror="alert(1)"')
 *     -> '<p>hi</p><img src=x onerror="alert(1)"'      the tag SURVIVES, verbatim
 *   droppedTags(same)  ->  ['img']                     the reply says it was removed
 *
 * and because the notice is one document rendered as one string, the NEXT section's markup
 * supplies the bracket the payload is missing. Proved in Chromium on 20 August: the stored
 * bytes above, concatenated with '<p>next</p>' and assigned to innerHTML, fire onerror. The
 * notice is the one page a signed-out visitor may open (app.js, renderNotice), so this is the
 * only sanitizer gap in the file that reaches somebody who is not signed in.
 *
 * TRUNCATED_SRC is the HTML tokenizer's OWN rule and deliberately not one character wider:
 * `<` followed immediately by an optional `/` and an ASCII letter opens a tag; `<` followed by
 * anything else — a space, a digit — is text and the browser leaves it as text. The
 * whitespace-tolerant form `<\s*\/?\s*[a-zA-Z][^>]*$` matches the sentence "a < b" and would
 * delete legitimate prose from the end of a section to close a hole the parser does not have.
 * Assert the rule in the rule's own vocabulary. */
const TAG_SRC = '<\\s*(\\/?)\\s*([a-zA-Z][a-zA-Z0-9]*)\\b([^>]*)>';
const TRUNCATED_SRC = '<(\\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*$';

export function sanitizeHTML(input) {
  let s = String(input == null ? "" : input);

  for (const tag of KILL_WITH_CONTENTS) {
    s = s.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), "");
    s = s.replace(new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi"), "");
  }

  /* Comments can hide a closing bracket, so they go before anything is parsed as a tag. */
  s = s.replace(/<!--[\s\S]*?-->/g, "");

  s = s.replace(new RegExp(TAG_SRC, "g"), (all, slash, rawName, attrs) => {
    const name = rawName.toLowerCase();
    if (!ALLOWED.has(name)) return "";                 // unwrap: the tag goes, its text stays
    if (slash) return `</${name}>`;
    if (name === "a") {
      const m = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs || "");
      const href = safeHref(m ? (m[2] ?? m[3] ?? m[4]) : "");
      return href ? `<a href="${href.replace(/"/g, "&quot;")}" target="_blank" rel="noopener">` : "<a>";
    }
    /* Every attribute is still dropped except this one, narrow exception: a `class` whose name
       (or names) survive ALLOWED_CLASSES. `<br>` has never carried one in a built-in document;
       nothing here stops it from carrying an allow-listed one if it ever does. */
    const cls = safeClass(attrs);
    return cls ? `<${name} class="${cls}">` : `<${name}>`;
  });

  /* LAST, and only once every complete tag above has been resolved: whatever is left hanging
     off the end with no bracket. It is removed rather than escaped, which is the same answer
     the pass above gives a tag it does not allow — the tag goes, and here there is no text to
     keep, because everything after `<` is a tag name and its attributes. */
  s = s.replace(new RegExp(TRUNCATED_SRC), "");

  return s;
}

/* Plain text: no markup at all, for fields that are never rich.
 *
 * WHOLE TAGS FIRST, THEN ANY ANGLE BRACKET LEFT STANDING — 31 August 2026, the same second
 * half SEC1 put on the browser's plainOnly() and for the same reason. `/<[^>]*>/` needs a
 * closing `>` to match, so a value stored as `Pantry<img src=x onerror=alert(1) ` — no `>` in
 * it anywhere — survived a whole-tags rule intact and became a live element the moment a
 * renderer's own closing tag supplied the bracket. SEC1 §8 named this and left it standing
 * because it is a different helper on different stores; it is closed here.
 *
 * WHAT IT COSTS, counted rather than guessed: a lone `<` or `>` typed into one of these fields
 * disappears instead of being stored. Of the 2,546 values this repository ships into the
 * twenty-four field names the 66 call sites write, ZERO come back different — measured in
 * archive/audit-20260916/2026-08-28/cleanup/plain-census.mjs. Every other character survives, the
 * ampersand included.
 *
 * THE MOCK RESTATES THIS RULE THREE TIMES, in repo/assets/js/app.js: reqPlainCap() (which says
 * so in its own comment), the notice section heading, and the areas-import heading. All three
 * carry the same second half and all four are run over one corpus by
 * ops/p18_templatetext.mjs — a rule written four times and checked in one place is exactly
 * what gates/parity.mjs cannot see through. */
export function plain(input, max = 400) {
  return String(input == null ? "" : input).replace(/<[^>]*>/g, "").replace(/[<>]/g, "").trim().slice(0, max);
}

/* ---------- WHICH TAGS THIS WOULD REMOVE ----------
 *
 * sanitizeHTML() answers "what survives". This answers "what did not", which is a different
 * question and the one a person needs: a save path that quietly drops part of what somebody
 * typed and still answers ok costs them their work and reads as the tool being broken.
 *
 * Distinct NAMES, sorted, never a count of occurrences — the reply is read by a human, and
 * "img was removed" is actionable where "6 things were removed" is not. Only tags are reported;
 * an attribute the allow-list drops (a style, an event handler) leaves the words on the page,
 * so it is not lost work and does not belong in a sentence about lost work. */
export function droppedTags(input) {
  const out = new Set();
  const text = String(input == null ? "" : input);
  /* THE SAME TWO EXPRESSIONS sanitizeHTML() REMOVES BY, and nothing else. This used to carry a
     third, looser one of its own, so it answered about text sanitizeHTML() never touched and
     stayed silent about text sanitizeHTML() kept. A save reply that says "I removed this" and
     did not is worse than no report at all: it is the reassurance, printed over the payload. */
  const re = new RegExp(TAG_SRC, "g");
  let m;
  while ((m = re.exec(text))) {
    const name = m[2].toLowerCase();
    if (!ALLOWED.has(name)) out.add(name);
  }
  const t = new RegExp(TRUNCATED_SRC).exec(text);
  /* A truncated tag is reported whatever its name, because it is removed whatever its name —
     `<b` at the end of a section takes no visible words with it, but it did not survive, and
     the two lists have to agree or this function is back to guessing. */
  if (t) out.add(t[2].toLowerCase());
  return [...out].sort();
}

/* ---------- L3-C · the privacy notice and terms, on the way into the store ----------
 *
 * THE NOTICE BODY IS A JSON DOCUMENT, NOT A STRING OF HTML, so it cannot simply be handed to
 * sanitizeHTML() — that would escape the braces and store a document nobody can read back.
 * Each section's `html` is the rich part and is cleaned; each section's `h` is a heading and is
 * never rich, so it goes through plain(). Everything else is left exactly as it arrived: the
 * store keeps bytes, and re-shaping a document here would make it disagree with the one the
 * build seeds.
 *
 * WHY IT IS CLEANED AT ALL. `noticeDocHTML()` in repo/assets/js/app.js writes `x.html` into the
 * page unescaped — it has to, that is what makes the notice a formatted document — so whatever
 * reaches this store is executed in every member's browser. The client sanitises on paste; this
 * is the gate, and the two halves share one allow-list on purpose.
 *
 * BYTES OUT ARE BYTES IN WHEN NOTHING WAS DROPPED. JSON.parse -> JSON.stringify preserves key
 * order, and ops/publish.mjs's cleanJson() produces the same compact form, so a director who
 * saves the document without changing a character produces the digest that is already stored
 * and mints nothing. Measured: the shipped document is unchanged by this function.
 *
 * A BODY THAT IS NOT THE DOCUMENT IS LEFT ALONE. If it will not parse, or carries neither
 * sections nor terms, it is stored as given and nothing is claimed about it — the store is a
 * byte store, and a caller who is not sending this document is not this function's business.
 *
 * THE ARRAY LIST COMES FROM merge.mjs, NOT A SECOND COPY HERE. LEGAL-A, 9 August 2026 — added
 * `access` (the Accessibility Statement, its own titled part per His Ruling of 11 August 2026)
 * by importing NOTICE_ARRAYS rather than writing a third literal ["sections","terms","access"]
 * beside merge.mjs's. Neither this file nor merge.mjs imports the other's default; this one
 * import is safe because merge.mjs imports nothing itself. */
export function sanitizeNoticeBody(input) {
  const text = String(input == null ? "" : input);
  let doc = null;
  try { doc = JSON.parse(text); } catch (e) { doc = null; }
  if (!doc || typeof doc !== "object" || !(Array.isArray(doc.sections) || Array.isArray(doc.terms))) {
    return { body: text, stripped: [], cleaned: false };
  }
  const gone = new Set();
  for (const key of NOTICE_ARRAYS) {
    if (!Array.isArray(doc[key])) continue;
    doc[key] = doc[key].map((sec) => {
      if (!sec || typeof sec !== "object") return sec;
      const out = { ...sec };
      if (out.h != null) out.h = plain(out.h, 200);
      if (out.html != null) {
        droppedTags(out.html).forEach((t) => gone.add(t));
        out.html = sanitizeHTML(out.html);
      }
      return out;
    });
  }
  /* EVERY OTHER STRING IN THE DOCUMENT, WHICH THIS FUNCTION USED TO RETURN EXACTLY AS IT
     ARRIVED. The walk above only enters the three arrays, so `updated`, `reviewNote`,
     `termsTitle` and `accessTitle` — all four director-editable, all four stored — went in
     raw. renderNotice() and noticeDocHTML() do escape those four today, so nothing reaches a
     browser through them right now; that is one renderer's habit standing between the store
     and script execution, and the habit is not written down anywhere. The store is the place
     to decide it. The array list is imported rather than retyped, and so is the set of keys
     that are NOT plain strings, so a fourth part added to this document is covered by
     whichever half is edited.

     NO LENGTH CAP. plain()'s default clips at 400 characters, which for a heading is a
     sensible ceiling and for a stored field is a silent truncation — the write path would
     drop somebody's words and still answer ok. Markup removal is the job here; length is not,
     and nothing upstream got shorter today. */
  for (const k of Object.keys(doc)) {
    if (TOP_LEVEL_SKIP.has(k)) continue;
    if (typeof doc[k] === "string") doc[k] = plain(doc[k], Infinity);
  }

  const body = JSON.stringify(doc);
  return { body, stripped: [...gone].sort(), cleaned: body !== text };
}
