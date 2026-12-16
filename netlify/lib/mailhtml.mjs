/* mailhtml.mjs — AN EMAIL, MADE SAFE TO SHOW, AND READ FOR ITS MAIN POINTS. 3 October 2026.
 *
 * The leaders mailing list is archived on Announcements & Newsletters. Each message arrives as
 * the HTML its author's mail program wrote (netlify/actions/newsletters.mjs, `ingestNewsletter`)
 * and leaves this file as three things:
 *
 *   html        the message, still looking like itself — colours, fonts, spacing, headings,
 *               lists, buttons, links, pictures — with everything that could act removed.
 *   summary     one line naming the main items, in the email's own words.
 *   highlights  the items, each with the lines in it that carry a date, a deadline, an action
 *               or a link — copied, never written.
 *
 * TWO LOCKS ON THE HTML, AND THIS FILE IS THE SECOND. The page shows it inside an <iframe
 * sandbox> with no `allow-scripts`, so a script that survived this file still could not run,
 * and the frame is its own document, so the email's styles cannot reach the site around it
 * (repo/assets/js/app.js, nlFrame()). This file removes the parts that would act anyway —
 * scripts, frames, forms, event handlers, `javascript:` addresses — because a lock that depends
 * on one browser behaviour is worth doubling (the SEC-CSRF reasoning in api.mjs).
 *
 * PICTURES ON GOOGLE DRIVE ONLY. The Apps Script feeder (tools/apps-script/newsletter-import.gs)
 * copies every picture into the Intranet Images folder and rewrites its address to the
 * lh3.googleusercontent.com/d/<id> form his 17 August ruling made the site standard. A picture
 * still pointing anywhere else is DROPPED here, and counted, for two reasons: a third-party
 * address loads from somebody else's server every time a member opens the page — which is how
 * mailing-list tracking pixels work, and iron rule 9 forbids recording what anybody opened — and
 * the site's content policy lists Drive as the picture host. The count goes back to the feeder
 * and onto the admin pane, so a lost picture is reported rather than silent.
 *
 * NEVER INVENT. The summary and highlights are made of the email's own lines, cut at a word
 * boundary when long. Nothing is paraphrased, so nothing can be wrong in a way the email was
 * not. A director corrects them on the site (`adminEditNewsletter`), and an edited entry is
 * never overwritten by a re-import.
 *
 * NO DEPENDENCY. A small tokenizer below rather than an HTML library: the job is a whitelist,
 * and a whitelist needs tags and attributes, not a DOM. Every rule is in this file. */

/* ---------- tokens ---------- */

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr"]);
const RAW = new Set(["style", "script", "title", "textarea", "xmp", "noscript"]);

export function tokenize(src) {
  const s = String(src == null ? "" : src);
  const out = [];
  let i = 0;
  const pushText = (t) => { if (t) out.push({ t: "text", v: t }); };
  while (i < s.length) {
    const lt = s.indexOf("<", i);
    if (lt < 0) { pushText(s.slice(i)); break; }
    pushText(s.slice(i, lt));
    if (s.startsWith("<!--", lt)) {
      const end = s.indexOf("-->", lt + 4);
      i = end < 0 ? s.length : end + 3;            // comments, conditional comments included, go
      continue;
    }
    if (s[lt + 1] === "!" || s[lt + 1] === "?") {   // doctype, CDATA, processing instruction
      const end = s.indexOf(">", lt);
      i = end < 0 ? s.length : end + 1;
      continue;
    }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/.exec(s.slice(lt, lt + 20000));
    if (!m) { pushText("&lt;"); i = lt + 1; continue; }
    const name = m[2].toLowerCase();
    if (m[1]) { out.push({ t: "close", n: name }); i = lt + m[0].length; continue; }
    const attrs = parseAttrs(m[3]);
    i = lt + m[0].length;
    if (RAW.has(name)) {
      const close = s.toLowerCase().indexOf("</" + name, i);
      const body = close < 0 ? s.slice(i) : s.slice(i, close);
      out.push({ t: "open", n: name, a: attrs, raw: body });
      out.push({ t: "close", n: name });
      if (close < 0) break;
      const gt = s.indexOf(">", close);
      i = gt < 0 ? s.length : gt + 1;
      continue;
    }
    out.push({ t: VOID.has(name) || /\/\s*$/.test(m[3]) ? "void" : "open", n: name, a: attrs });
  }
  return out;
}

function parseAttrs(src) {
  const a = [];
  const re = /([^\s=/"'>]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(src || ""))) {
    a.push([m[1].toLowerCase(), m[3] ?? m[4] ?? m[5] ?? ""]);
  }
  return a;
}

const attr = (tok, k) => { const hit = (tok.a || []).find((p) => p[0] === k); return hit ? hit[1] : null; };

/* The index of the token that closes the element opened at `at`, counting only that tag name. */
function matchClose(toks, at) {
  const name = toks[at].n;
  let depth = 0;
  for (let j = at; j < toks.length; j++) {
    const t = toks[j];
    if (t.n !== name) continue;
    if (t.t === "open") depth++;
    else if (t.t === "close") { depth--; if (depth === 0) return j; }
  }
  return toks.length - 1;
}

/* ---------- entities ---------- */

const NAMED = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", middot: "·", copy: "©",
  reg: "®", trade: "™", zwnj: "", zwj: "", shy: "" };
export function decode(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; } catch { return ""; }
    }
    const v = NAMED[e.toLowerCase()];
    return v === undefined ? all : v;
  });
}
const escAttr = (v) => String(v).replace(/&(?!(#\d+|#x[0-9a-f]+|[a-z]+);)/gi, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/* ---------- what may stay ---------- */

/* Kept as written. Anything else is UNWRAPPED — the tag goes and its text stays — except the
   KILL list, which goes with everything inside it. */
const KEEP = new Set(["a", "abbr", "address", "article", "b", "big", "blockquote", "br", "caption",
  "center", "cite", "code", "col", "colgroup", "dd", "del", "div", "dl", "dt", "em", "figcaption",
  "figure", "font", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "i", "img", "ins",
  "kbd", "label", "li", "main", "mark", "ol", "p", "pre", "q", "s", "section", "small", "span",
  "strike", "strong", "style", "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr",
  "tt", "u", "ul", "wbr"]);
const KILL = new Set(["script", "noscript", "iframe", "frame", "frameset", "object", "embed", "applet",
  "template", "svg", "math", "title", "textarea", "select", "xmp", "audio", "video", "canvas",
  "head", "map", "picture"]);
/* Attributes allowed on any kept tag. `href` and `src` are decided separately, below. */
const ATTRS = new Set(["style", "class", "id", "align", "valign", "width", "height", "bgcolor", "border",
  "cellpadding", "cellspacing", "color", "face", "size", "dir", "lang", "title", "colspan", "rowspan",
  "role", "span", "start", "type", "alt", "summary", "nowrap", "abbr", "headers", "scope"]);

export const DRIVE_PICTURE = /^https:\/\/lh3\.googleusercontent\.com\/d\/[-\w]{20,}(=[-\w]*)?$/;

function safeHref(v) {
  const s = decode(v).trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(mailto|tel):/i.test(s)) return s;
  return "";
}

/* CSS that can reach outside the frame or run anything is cut out of both style attributes
   and <style> blocks. A url() is kept only on Drive, for the same reason a picture is. */
export function safeCss(css) {
  let s = String(css || "");
  s = s.replace(/\/\*[\s\S]*?\*\//g, "");
  s = s.replace(/@import[^;]*;?/gi, "");
  s = s.replace(/expression\s*\(/gi, "x(");
  s = s.replace(/(javascript|vbscript)\s*:/gi, "x:");
  s = s.replace(/-moz-binding|behavior\s*:/gi, "x:");
  s = s.replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (all, q, u) => (DRIVE_PICTURE.test(u.trim()) ? `url("${u.trim()}")` : "none"));
  s = s.replace(/<\/?\s*style/gi, "");
  return s;
}

/* ---------- the quoted copy inside a reply ----------
 *
 * A reply carries the message it answers. Shown in full, the archive would hold the same
 * newsletter twice — once as itself and once inside every "Re:" — so a reply keeps only what
 * its author wrote. A FORWARD keeps what it carries, because what it carries is the point of
 * forwarding it (the 10 Sept forward of the ASM vacancies is all forwarded text).
 *
 * The three shapes, each the mail program's own marker:
 *   Gmail     <div class="gmail_quote"> … </div>, attribution line included
 *   Outlook   <div id="appendonsend">, then <hr>, then <div id="divRplyFwdMsg"> and the rest
 *   Apple     <blockquote type="cite"> … </blockquote>                                        */
function dropQuoted(toks) {
  let removed = false;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t !== "open") continue;
    const cls = (attr(t, "class") || "").split(/\s+/);
    const id = attr(t, "id") || "";
    if (cls.includes("gmail_quote") || (t.n === "blockquote" && (attr(t, "type") || "").toLowerCase() === "cite")) {
      const j = matchClose(toks, i);
      toks.splice(i, j - i + 1);
      removed = true; i--;
      continue;
    }
    if (id === "appendonsend" || id === "divRplyFwdMsg" || id === "mail-editor-reference-message-container") {
      toks.splice(i);
      removed = true;
      break;
    }
  }
  return removed;
}

/* The list's own footer — "You received this message because you are subscribed to the Google
   Groups …" — is the group's, not the author's, and differs between the copy the sender kept
   and the copy members received. Cut from the "--" line above it to the end. */
const GROUP_FOOTER = /You received this message because you are subscribed to the Google Groups|To unsubscribe from this group and stop receiving emails from it/i;
function dropGroupFooter(toks) {
  const at = toks.findIndex((t) => t.t === "text" && GROUP_FOOTER.test(decode(t.v)));
  if (at < 0) return;
  let cut = at;
  for (let j = at - 1; j >= Math.max(0, at - 12); j--) {
    if (toks[j].t === "text" && /^\s*--\s*$/.test(decode(toks[j].v))) { cut = j; break; }
  }
  toks.splice(cut);
}

/* ---------- sanitise ---------- */

export function sanitizeEmail(input, { reply = false } = {}) {
  let toks = tokenize(input);
  /* <head> carries <style> blocks worth keeping and nothing else worth keeping. */
  const styles = [];
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].t === "open" && toks[i].n === "head") {
      const j = matchClose(toks, i);
      for (let k = i; k <= j; k++) if (toks[k].t === "open" && toks[k].n === "style") styles.push(toks[k].raw);
      toks.splice(i, j - i + 1); i--;
    }
  }
  const quoted = reply ? dropQuoted(toks) : false;
  dropGroupFooter(toks);

  const out = [];
  const dropped = { pictures: 0 };
  let kept = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === "text") { out.push(t.v.replace(/</g, "&lt;")); continue; }
    if (KILL.has(t.n)) {
      if (t.t === "open") i = matchClose(toks, i);
      continue;
    }
    if (!KEEP.has(t.n)) continue;                                       // unwrap
    if (t.t === "close") { if (!VOID.has(t.n)) out.push(`</${t.n}>`); continue; }
    if (t.n === "style") { out.push(`<style>${safeCss(t.raw)}</style>`); continue; }
    if (t.n === "img") {
      const src = decode(attr(t, "src") || "").trim();
      if (!DRIVE_PICTURE.test(src)) { dropped.pictures++; continue; }
      kept++;
    }
    let tag = `<${t.n}`;
    for (const [k, v] of t.a || []) {
      if (k === "href" && t.n === "a") { const h = safeHref(v); if (h) tag += ` href="${escAttr(h)}"`; continue; }
      if (k === "src" && t.n === "img") { tag += ` src="${escAttr(decode(v).trim())}"`; continue; }
      if (k.startsWith("aria-") || ATTRS.has(k)) {
        tag += ` ${k}="${escAttr(k === "style" ? safeCss(decode(v)) : v)}"`;
      }
    }
    if (t.n === "a") tag += ` target="_blank" rel="noopener noreferrer"`;
    if (t.n === "img") tag += ` loading="lazy"`;
    out.push(tag + ">");
  }
  const head = styles.length ? `<style>${styles.map(safeCss).join("\n")}</style>` : "";
  return { html: head + out.join(""), quoted, dropped, pictures: kept };
}

/* ---------- read it for its lines ---------- */

const BLOCK = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "tr", "table", "br", "hr",
  "blockquote", "ul", "ol", "center", "section", "header", "footer", "pre", "dd", "dt", "td", "th",
  "article", "main", "figure", "figcaption", "address"]);
const BOLD_TAG = new Set(["b", "strong", "h1", "h2", "h3", "h4", "h5", "h6", "th"]);
const boldStyle = (st) => /font-weight\s*:\s*(bold|bolder|[6-9]00)/i.test(st || "");
const bigStyle = (st) => { const m = /font-size\s*:\s*(\d+(?:\.\d+)?)px/i.exec(st || ""); return !!m && Number(m[1]) >= 18; };

/* Lines in reading order: { text, href, label, strong, rule }. `rule` marks an <hr>, which is how
   the internal newsletter separates its items. A line is `strong` when every visible character in
   it is bold or heading-sized — which is what a section title looks like in every mail program. */
export function readLines(html) {
  const toks = tokenize(html);
  const lines = [];
  let cur = null;
  const stack = [];
  const flush = () => {
    if (cur && cur.text.replace(/\s+/g, " ").trim()) {
      cur.text = cur.text.replace(/\s+/g, " ").trim();
      cur.strong = cur.strongChars > 0 && cur.plainChars === 0;
      delete cur.strongChars; delete cur.plainChars;
      lines.push(cur);
    }
    cur = null;
  };
  const inBold = () => stack.some((f) => f.bold);
  const linkHere = () => { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].href) return stack[k]; return null; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === "open" && (t.n === "style" || KILL.has(t.n))) { if (t.raw == null) i = matchClose(toks, i); continue; }
    if (t.t === "text") {
      const txt = decode(t.v);
      if (!txt.trim()) { if (cur) cur.text += " "; continue; }
      if (!cur) cur = { text: "", href: "", label: "", strongChars: 0, plainChars: 0 };
      cur.text += txt;
      const vis = txt.replace(/\s/g, "").length;
      if (inBold()) cur.strongChars += vis; else cur.plainChars += vis;
      const l = linkHere();
      if (l && !cur.href) { cur.href = l.href; cur.label = txt.trim(); }
      else if (l && cur.href === l.href) cur.label = (cur.label + " " + txt.trim()).trim();
      continue;
    }
    if (t.n === "hr") { flush(); lines.push({ rule: true }); continue; }
    if (BLOCK.has(t.n)) flush();
    if (t.t === "open") {
      const st = attr(t, "style") || "";
      const size = Number(attr(t, "size") || 0);
      stack.push({ n: t.n, bold: BOLD_TAG.has(t.n) || boldStyle(st) || bigStyle(st) || (t.n === "font" && size >= 4),
                   href: t.n === "a" ? safeHref(attr(t, "href") || "") : "" });
    } else if (t.t === "close") {
      for (let k = stack.length - 1; k >= 0; k--) if (stack[k].n === t.n) { stack.splice(k); break; }
    }
  }
  flush();
  return lines;
}

/* ---------- summary and highlights ---------- */

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DAYS = "mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?";
const DATE_RE = new RegExp(`\\b(?:(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|(?:${DAYS})\\b|\\d{1,2}(?::\\d{2})?\\s*(?:-|–|to)?\\s*\\d{0,2}(?::\\d{2})?\\s*(?:am|pm)\\b|today|tonight|tomorrow|this week|next week|deadline|due\\b)`, "i");
const ACTION_RE = /\b(action item|attn|required|required for|sign[ -]?up|register|rsvp|apply|fill (?:it )?out|complete|submit|input your|respond|reply by|vote|join us|deadline|due by)\b/i;
const GREETING = /^(hi|hello|hey|dear|good (morning|afternoon|evening)|happy \w+day)\b[^.!?]{0,60}[,!:.]?$/i;
const SIGNOFF = /^(all the best|best( regards)?|thanks|thank you|sincerely|warmly|cheers|with appreciation( and support)?|gratefully)[,!.]?$/i;
/* Lines that belong to every issue rather than to this one: the standing disclaimer and contact
   block at the foot of the newsletter, and the list's own footer. A section made of them is not
   one of this email's items. */
const STANDING = /not a substitute for professional counseling|crisis text line|suicide prevention (hotline|lifeline)|please email us at|^resources$|^website:|unsubscribe/i;

const CUT = 220;
function clip(s, n = CUT) {
  const t = String(s || "").trim();
  if (t.length <= n) return t;
  const sp = t.lastIndexOf(" ", n - 1);
  return t.slice(0, sp > n * 0.6 ? sp : n - 1).replace(/[\s,;:–—-]+$/, "") + "…";
}

function sectionsOf(lines) {
  const secs = [[]];
  for (const l of lines) {
    if (l.rule) { if (secs[secs.length - 1].length) secs.push([]); continue; }
    secs[secs.length - 1].push(l);
  }
  if (!secs[secs.length - 1].length) secs.pop();
  if (secs.length > 1) return { secs, ruled: true };
  /* No rules: an ordinary email. If it has two or more bold lines, those are its sections. */
  const one = secs[0] || [];
  const heads = one.filter((l) => l.strong && l.text.length <= 140);
  if (heads.length < 2) return { secs: one.length ? [one] : [], ruled: false };
  const out = [];
  for (const l of one) {
    if (l.strong && l.text.length <= 140) out.push([l]);
    else if (out.length) out[out.length - 1].push(l);
    else out.push([l]);
  }
  return { secs: out, ruled: false };
}

function keyLines(body, max) {
  const picked = body.filter((l) => DATE_RE.test(l.text) || ACTION_RE.test(l.text) || (l.href && l.label));
  return (picked.length ? picked : body.slice(0, 1)).slice(0, max);
}

const lineOut = (l) => {
  const o = { text: clip(l.text) };
  if (l.href) o.href = l.href;
  return o;
};

export function highlightsOf(html, subject = "") {
  const all = readLines(html);
  /* WF265-69: the standing-block filter applies only in the footer position — after
     the last rule, or in the trailing run at the end — so a genuine item whose key
     line mentions unsubscribing keeps that line in its highlights. */
  let lastRule = -1;
  all.forEach((l, i) => { if (l.rule) lastRule = i; });
  let trailStart = all.length;
  while (trailStart > 0 && (STANDING.test(all[trailStart - 1].text) || all[trailStart - 1].rule)) trailStart--;
  const footerAt = lastRule >= 0 ? lastRule + 1 : trailStart;
  const lines = all.filter((l, i) => l.rule || !STANDING.test(l.text) || i < footerAt);
  const { secs, ruled } = sectionsOf(lines);
  let items = secs.map((sec) => {
    const headAt = sec.findIndex((l) => l.strong && l.text.length <= 160);
    const useHead = headAt >= 0 && headAt <= 1;
    const head = useHead ? sec[headAt] : null;
    const body = sec.filter((l, k) => !(useHead && k === headAt));
    return { head, body, sec };
  });
  /* The masthead — the newsletter's own title block above its first rule — repeats the subject
     and carries no item. Dropped when it has no link and is short. */
  if (ruled && items.length > 1) {
    const first = items[0];
    if (first.sec.length <= 3 && !first.sec.some((l) => l.href)) items = items.slice(1);
  }
  items = items.filter((it) => it.sec.some((l) => !STANDING.test(l.text)));

  const sectioned = items.length >= 2 && items.filter((it) => it.head).length >= 2;
  if (!sectioned) {
    /* An ordinary email: read it sentence by sentence. The summary is its first real sentence —
       not the greeting, not the sign-off — and the highlights are the later sentences that carry
       a date, an action or a link. */
    const sents = [];
    for (const it of items) for (const l of it.sec) {
      for (const piece of l.text.split(/(?<=[.!?])\s+/)) {
        const text = piece.trim();
        if (!text || GREETING.test(text) || SIGNOFF.test(text)) continue;
        sents.push({ text, href: l.href && l.label && text.includes(l.label) ? l.href : "", label: l.label });
      }
    }
    const firstAt = sents.findIndex((x) => x.text.length > 25);
    const first = firstAt >= 0 ? sents[firstAt] : sents[0];
    let summary = first ? first.text : subject;
    const next = firstAt >= 0 ? sents[firstAt + 1] : null;
    if (next && summary.length < 110 && summary.length + next.text.length < 240 && !DATE_RE.test(next.text)) summary += " " + next.text;
    const rest = sents.filter((x) => x !== first && !summary.includes(x.text));
    const keys = keyLines(rest, 5).filter((x) => DATE_RE.test(x.text) || ACTION_RE.test(x.text) || x.href);
    return { summary: clip(summary, 240), highlights: keys.length ? [{ head: "", lines: keys.map(lineOut) }] : [] };
  }
  const heads = items.filter((it) => it.head).map((it) => it.head.text.replace(/\s+/g, " ").trim());
  let summary = "";
  for (const h of heads) {
    const next = summary ? summary + " · " + h : h;
    if (next.length > 240) break;
    summary = next;
  }
  if (!summary) summary = clip(heads[0] || subject, 240);
  const highlights = items.slice(0, 8).map((it) => ({
    head: clip(it.head ? it.head.text : it.sec[0].text, 160),
    lines: keyLines(it.head ? it.body : it.sec.slice(1), 3).map(lineOut),
  }));
  return { summary, highlights };
}


/* ---------- the header fields ---------- */

/* "'Lucy Heideman' via Badger Supports Leaders <list@…>" is how the list rewrites a member's
   From line; the author is the quoted name. "Badger Supports <directors@…>" is a sender's own
   copy. A bare address keeps its local part only — a person's address is not shown to members. */
export function authorOf(from) {
  const f = String(from || "").trim();
  const via = /^"?'?([^'"<]+?)'?"?\s+via\s+/i.exec(f);
  if (via) return via[1].trim().replace(/^'+|'+$/g, "");
  const named = /^"?([^"<]+?)"?\s*</.exec(f);
  if (named && named[1].trim()) return named[1].trim();
  const bare = /([^<\s@]+)@/.exec(f);
  return bare ? bare[1] : "";
}

export function kindOf(subject) {
  const s = String(subject || "").trim();
  if (/^(re|aw|sv)\s*:/i.test(s)) return "reply";
  if (/^(fw|fwd)\s*:/i.test(s)) return "forward";
  return "message";
}

/* Automatic notices are left out, by his ruling of 3 October 2026: calendar invitations and the
   "shared with you" mail Google Drive, Docs, Sheets, Slides and Forms send. */
export function isAutomaticNotice({ from = "", hasCalendar = false } = {}) {
  if (hasCalendar) return true;
  return /\(via Google (Drive|Docs|Sheets|Slides|Forms)\)|calendar-notification@google\.com|comments-noreply@docs\.google\.com|drive-shares-[a-z-]*noreply@google\.com/i.test(String(from));
}

/* ---------- one call for the importer ---------- */

export function prepareEmail({ html, plain = "", subject = "", from = "" }) {
  const kind = kindOf(subject);
  /* WF265-68: in the plain-text fallback, linkify http(s) URLs before sanitising, so an
     archived plain-text-only email carries working links like its HTML twin. The line
     is escaped first; the URL pattern cannot match an escaped quote or bracket. */
  const plainLine = (l) => l.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
    .replace(/https?:\/\/[^\s&<]+/g, (u) => '<a href="' + u + '">' + u + "</a>");
  const source = String(html || "").trim()
    ? String(html)
    : "<div>" + String(plain || "").split(/\r?\n/).map(plainLine).join("<br>") + "</div>";
  const clean = sanitizeEmail(source, { reply: kind === "reply" });
  const { summary, highlights } = highlightsOf(clean.html, subject);
  return { kind, author: authorOf(from), html: clean.html, summary, highlights,
           quoted: clean.quoted, pictures: clean.pictures, dropped: clean.dropped };
}
