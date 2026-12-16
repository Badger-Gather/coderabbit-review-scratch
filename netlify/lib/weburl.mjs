/* ============================================================================
 * netlify/lib/weburl.mjs — PUTTING https:// ON FOR THEM
 *
 * Written 20 August 2026 on his instruction: "implement a thing where any link
 * that is submitted, if it doesn't have an https://, one gets added, so it
 * stops being on the user."
 *
 * The rule this replaces was "type https:// or the save fails". It failed for
 * the person who pasted `forms.gle/abc` out of a browser bar, which is where
 * addresses come from — a browser bar shows an address WITHOUT its scheme, so
 * the shape a person copies is exactly the shape the site refused. The site was
 * asking somebody to retype a prefix it could add itself, and then throwing
 * away the rest of their work to make the point.
 *
 * WHAT IS NOT GUESSED, and this is the whole of the safety argument:
 *
 *   · A scheme that is already there is LEFT ALONE. http:// stays http://; the
 *     caller decides whether to insist on TLS.
 *   · A scheme the browser would not open as a web address — javascript:,
 *     data:, file:, vbscript: — is NEVER prefixed. Sticking https:// on the
 *     front of `javascript:alert(1)` would turn a rejected string into a live
 *     address, so anything carrying a scheme this module does not know comes
 *     back as `problem: "not-an-address"` and the caller refuses it.
 *   · An in-site address (#/module/ai-policy) and a root-relative path (/help)
 *     are ADDRESSES ALREADY. They are returned untouched.
 *   · Something with no dot in it is a LABEL, not a host. `Sign Up` does not
 *     become https://Sign%20Up.
 *
 * The host test and the reasoning behind it come from evfile.mjs, where this
 * logic was written first for spreadsheet imports and has been in production
 * since. That file now imports this one: one rule, one place, so a link typed
 * into a form and a link pasted into a spreadsheet cannot be treated
 * differently by two copies that drifted.
 * ========================================================================== */

/* Something with a dot in it, no spaces, and at least two letters after the last dot. That is
   the shape of a host, and it is what separates `forms.gle/x` (an address somebody forgot to
   put https:// in front of) from `Sign Up` (a label whose address was thrown away). */
export const BARE_HOST_RE = /^[^\s/@]+\.[a-z]{2,}(?:[:/?#]\S*)?$/i;

/* The schemes this site actually renders as a destination. Anything else with a
   colon before its first slash is refused rather than prefixed. */
const KNOWN_SCHEME_RE = /^(?:https?:\/\/|mailto:|tel:)/i;

/* WHAT A LINK-REGISTRY ADDRESS MAY BE, 31 August 2026. `adminSaveLinks` judges every row
   against this AFTER normalizeWebUrl has put the scheme on. `https://` specifically and not
   `http://` — these are the organisation's own addresses — plus `mailto:`, because the SPILL
   response coordinator's row IS an e-mail address and an https-only rule refused the whole
   save, not just that row: every director pressing Save on the Links editor was told "Row 75
   needs an id, a label, and an address starting with https://." The row shipped 24 August in
   861b3a4 and nobody had saved that screen since, so the refusal sat unnoticed on the live
   site. Confirmed against the published registry on 31 August: 75 entries, exactly one not
   https, and it is that one.

   THIS WIDENS THE SAVE RULE TO WHAT THE RENDER RULE ALREADY ACCEPTED. `safeCardHref` in
   repo/assets/js/app.js has allowed `mailto:` since SEC-007, so a mailto row already paints
   as a link; only storing one was refused. It does NOT admit `javascript:` or any other
   scheme — that is the whole point of naming two rather than loosening to "not empty".

   ITS TWIN IS STATED IN THIS HALF'S WORDS in repo/assets/js/app.js's Mock `adminSaveLinks`,
   which cannot import from netlify/lib. gates/parity.mjs compares action names, shapes and
   tiers and CANNOT see a predicate that differs between the halves — the arrangement that let
   SEC-007 survive — so the two are written to be greppable together: search LINK_ADDR_RE. */
export const LINK_ADDR_RE = /^(?:https:\/\/|mailto:)/i;
const ANY_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

/**
 * normalizeWebUrl(raw, opts) -> { url, problem, changed }
 *
 *   url      the address to store, "" when there is nothing storable
 *   problem  "" when fine, otherwise "not-an-address"
 *   changed  true when https:// was added, so a caller can say so
 *
 * opts.allowInSite  (default true)  keep #/... and /... as written
 */
export function normalizeWebUrl(raw, opts) {
  const o = opts || {};
  const allowInSite = o.allowInSite !== false;
  const s = String(raw == null ? "" : raw).trim();
  if (!s) return { url: "", problem: "", changed: false };

  /* An address inside this site. It is already an address; it has no scheme by
     design and adding one would break it.

     SEC-4, 16 September 2026 — AND IN-SITE IS EXACTLY ONE SLASH. This branch
     returned ANY value beginning with a slash, so `//evil.example/phish` — which
     a browser reads as another host on the current protocol — was stored as "an
     address inside this site" and painted as a live off-site link on the
     members' resource list and on three directorate pages. `/\evil.example` is
     the same door: browsers fold the backslash to a second slash.

     THIS IS THE SAME SENTENCE `safeCardHref` ALREADY SAYS in
     repo/assets/js/app.js, and its W01-6 comment of 29 August 2026 is the one
     that explains it — that render rule was narrowed then and this store rule
     was not, so the demo refused what the server stored. A lone `/` is refused
     too: it names no page, and the two callers that want the site root write
     `#/`.

     `#` is untouched — an in-site route (`#/module/ai-policy`) and the
     do-nothing anchor the editor writes (`#`) are both addresses already.

     Its twin is `normWebUrl` in repo/assets/js/app.js; ops/p17_storedtext.mjs
     runs both over one corpus. */
  if (s.charAt(0) === "#" || s.charAt(0) === "/") {
    const inSite = s.charAt(0) === "#"
      || (s.length > 1 && s.charAt(1) !== "/" && s.charAt(1) !== "\\");
    return allowInSite && inSite
      ? { url: s, problem: "", changed: false }
      : { url: "", problem: "not-an-address", changed: false };
  }

  if (KNOWN_SCHEME_RE.test(s)) return { url: s, problem: "", changed: false };

  /* A scheme the browser would not open as a web address is not a web address,
     and prefixing it would make it one. */
  if (ANY_SCHEME_RE.test(s)) return { url: "", problem: "not-an-address", changed: false };

  if (BARE_HOST_RE.test(s)) return { url: `https://${s}`, problem: "", changed: true };

  return { url: "", problem: "not-an-address", changed: false };
}

/** The one-line form, for a caller that only wants the string. */
export function withHttps(raw, opts) {
  return normalizeWebUrl(raw, opts).url;
}

/* AM7-16 — A PROFILE LINK, ONE OF TWO KINDS, OR NOTHING. An Instagram handle or address becomes the profile's address
   at instagram.com; a LinkedIn profile address becomes its address at linkedin.com/in/. Anything else — another host, a
   page that is not a profile, a script — is not a link and comes back as "". Twin: socialUrlOf in repo/assets/js/app.js. */
export function socialUrlOf(kind, raw) {
  var t = String(raw == null ? "" : raw).trim();
  if (!t) return "";
  if (kind === "instagram") {
    var h = /^@?([A-Za-z0-9._]{1,30})$/.exec(t) || /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?(?:[?#].*)?$/i.exec(t);
    return h && !/^\.|\.\.|\.$/.test(h[1]) ? "https://www.instagram.com/" + h[1] : "";
  }
  if (kind === "linkedin") {
    var m = /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:www\.)?linkedin\.com\/(?:in|pub)\/([A-Za-z0-9\-_%]{2,100})\/?(?:[?#].*)?$/i.exec(t);
    return m ? "https://www.linkedin.com/in/" + m[1] : "";
  }
  return "";
}

/* MY ACCOUNT TREATMENT B, 15 November 2026 — THE HANDLE INSIDE AN INSTAGRAM ADDRESS, OR "".
   Nicholas's ruling: on My Account the member types only their handle (the field carries the
   "@"), and what is stored is the handle — the shape the roster has always held ("Their
   handle, if they chose to give one", netlify/lib/fields.mjs) and the shape an upload keeps
   as typed. Derived from socialUrlOf itself, so the two can never disagree about what a
   handle is: anything socialUrlOf refuses has no handle. Every reader of the stored value
   (the directory, the person page, the public team payload) passes it through socialUrlOf,
   which reads a bare handle exactly as it reads the full address, so the two stored shapes
   are interchangeable everywhere the value is shown. Twin: instagramHandleOf in
   repo/assets/js/app.js. */
export function instagramHandleOf(raw) {
  var url = socialUrlOf("instagram", raw);
  return url ? url.slice("https://www.instagram.com/".length) : "";
}
