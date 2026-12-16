/* Badger Supports intranet fork of edit-layer/assets/editor.js.
   Three adaptations, all additive:
     1. SPA support — window.EDIT_LAYER.rescan() re-snapshots and re-applies after
        each route render, and arming is idempotent so listeners never double-add.
     2. A backend tier — CFG.saveFn/loadFn persist the v2 overrides through the
        intranet's own API instead of a Cloudflare Worker, so no second sign-in.
     3. CFG.ownButton — the intranet supplies its own Edit control in the header,
        and exiting re-renders the route rather than reloading a 2MB file:// page.
   Everything else is upstream. Re-sync from the skill before editing further.

   31 JULY 2026 — the caret, link, unsaved-work and draft-key fixes in this file were PORTED
   BACK to the skill's assets/editor.js the same day, and the skill now exposes busy(), rescan(),
   dirty() and confirmLeave() for exactly this SPA host. A defect found here is almost always
   upstream too; fix both in the same session or the next site built from the skill ships the bug
   this one just paid for. This fork should shrink at the next re-sync, not grow. */
/* Edit Layer — drop-in runtime + on-page editor for maximum editability.
 *
 * Two jobs, one file:
 *  1) ALWAYS (every visitor): load saved overrides and apply them over the
 *     built page. Built page is the fallback — missing file/keys = no-op.
 *  2) EDITORS: an Edit button opens a full editing surface — text (rich),
 *     links, images (+alt), icons, per-element formatting, block operations
 *     (duplicate / reorder / hide), and site-wide theme tokens.
 *
 * Persistence tiers, auto-detected:
 *   T1 localStorage draft (always, debounced autosave)
 *   T2 Export/Import overrides JSON + "Download edited HTML" (no backend)
 *   T3 Publish via Cloudflare Worker -> GitHub (deploy-editable-static-site
 *      rig) when EDIT_CONFIG.workerUrl is set. Sign-in required for T3 only.
 *
 * Page hooks (stamped at build time — see scripts/stamp_editable.py):
 *   data-edit / data-cms           editable text (dual namespace: cms.js compat)
 *   data-edit-img / data-cms-img   swappable image
 *   data-edit-icon                 icon slot (inline SVG or small <img>)
 *   data-block                     structural block (section/card/li)
 *   data-block-list                container whose children are blocks
 *
 * Optional globals set by the build BEFORE this script:
 *   window.EDIT_CONFIG = { workerUrl:"", file:"content.json", requireQuery:false }
 *   window.EDIT_TOKENS = { colors:[{name,value}], fonts:[..], sizeSteps:[..] }
 *   window.EDIT_ICONS  = { name: "<svg .../>", ... }
 * Inline overrides (single-file pages): a script tag with
 * type="application/json" and id="edit-overrides" containing the JSON.
 * NOTE: this file is often inlined into HTML — never write a literal
 * closing script tag anywhere in it (comments included).
 */
(function () {
  "use strict";

  var CFG = assign({ workerUrl: "", file: "content.json", requireQuery: false, maxImgWidth: 1600,
                     saveFn: null, loadFn: null, ownButton: false, onExit: null, chromeHost: null,
                     draftUserFn: null, draftSchema: "2", pasteFn: null, routesFn: null }, window.EDIT_CONFIG || {});
  var TOKENS = window.EDIT_TOKENS || null;
  var ICONS = window.EDIT_ICONS || {};

  /* A draft belongs to ONE person and ONE content schema, and the key has to say so.
     It used to be the path alone, so on a shared machine the recovery path would offer one
     director's unsaved sentence to whoever signed in next. The key now carries both, and a
     draft found under any other key for this page is DELETED rather than shown — the rule is
     discard, not offer. The sweep only runs once somebody is actually signed in, because at
     boot the answer to "who is this" is legitimately blank. */
  var LS_BASE = "editlayer:" + location.pathname;
  var swept = "";
  function draftUser() {
    try { return (CFG.draftUserFn && CFG.draftUserFn()) || ""; } catch (e) { return ""; }
  }
  function lsKey() {
    var u = draftUser();
    var k = LS_BASE + "|u=" + (u || "-") + "|s=" + (CFG.draftSchema || "2");
    if (u && swept !== k) { swept = k; forgetForeignDrafts(k); }
    return k;
  }
  function forgetForeignDrafts(keep) {
    try {
      var kill = [], i, k;
      for (i = 0; i < localStorage.length; i++) {
        k = localStorage.key(i);
        if (!k || k.indexOf(LS_BASE) !== 0) continue;
        if (k.replace(/:ctx$/, "") !== keep) kill.push(k);
      }
      for (i = 0; i < kill.length; i++) localStorage.removeItem(kill[i]);
    } catch (e) {}
  }
  function dropDraft() { try { localStorage.removeItem(lsKey()); localStorage.removeItem(lsKey() + ":removed"); } catch (e) {} }
  /* DEF-8 N-20 — a draft is the data AND the image removals recorded against it. The
     removals ride in their own key beside the draft: state.data's shape is the saved shape
     and gains no field, but a removal made before a crash has to come back with the draft
     that carries it, or the recovered save quietly keeps a picture its editor removed (the
     server deletes only the keys it is sent — see this file's imagesRemoved note). Every
     writer of the draft goes through writeDraft, every reader that installs a draft calls
     applyDraftRemoved, and dropDraft drops both keys — so a stored list can never outlive
     the snapshot it was recorded against. */
  function writeDraft() {
    try {
      localStorage.setItem(lsKey(), JSON.stringify(state.data));
      if (state.imagesRemoved.length) localStorage.setItem(lsKey() + ":removed", JSON.stringify(state.imagesRemoved));
      else localStorage.removeItem(lsKey() + ":removed");
      state.draftFailed = false;
    } catch (e) {
      if (!state.draftFailed) {
        state.draftFailed = true;
        var n = q(".el-savestate");
        if (n) { n.setAttribute("data-state", "failed"); n.textContent = "Draft could not be saved on this computer"; }
      }
    }
  }
  function readDraftRemoved() {
    try {
      var r = JSON.parse(localStorage.getItem(lsKey() + ":removed") || "[]");
      return Array.isArray(r) ? r.filter(function (k) { return typeof k === "string"; }) : [];
    } catch (e) { return []; }
  }
  function applyDraftRemoved() {
    readDraftRemoved().forEach(function (k) { if (state.imagesRemoved.indexOf(k) < 0) state.imagesRemoved.push(k); });
  }

  var TEXT_SEL = "[data-edit],[data-cms]";
  var IMG_SEL = "[data-edit-img],[data-cms-img]";
  var ICON_SEL = "[data-edit-icon]";
  var BLOCK_SEL = "[data-block]";
  var LIST_SEL = "[data-block-list]";

  var state = {
    ctx: {},
    data: emptyData(),      // the overrides being displayed/edited
    /* C5-1 · THE LAST STATE KNOWN TO MATCH THE SERVER — text/links/icons/styles/blocks as they
       stood the moment this session last synced (boot load, a discard-reload, or a save that
       landed), never touched by a local, unsaved keystroke. This is the "base" half of the
       save-time delta: a changed key's outgoing base is read from here, and it is what makes
       the difference between "I am changing this" and "this happens to already be different
       from the built-in default". See buildChangesDelta()/absorbSaveResult() below and
       netlify/lib/merge.mjs's own header for why. images/theme keep their existing SAVE
       paths — the whole bucket is read and sent every save, never a per-key delta — but
       images is no longer inert here after one lands: SDD IMAGES, 9 August 2026, added its
       own reconciliation for it in absorbSaveResult() (see that function's own comment), so
       this half of state.base stops drifting from the server too. theme is untouched by that
       fix and is still never read out of this object. */
    base: emptyData(),
    orig: { text: {}, images: {}, icons: {} }, // pre-override snapshot (per-element Reset)
    /* SDD IMAGES, 9 August 2026 — the override-image keys THIS SESSION explicitly removed:
       the image toolbar's Reset (buildImgToolbar) and removing a duplicated block that
       carried one (removeClone). Sent to the host as `imagesRemoved` on the next save
       (sendData()) so the server can delete exactly those keys instead of inferring a
       deletion from a key's mere absence from `images` — see netlify/actions/content.mjs's
       adminSaveOverrides for the fault that let an omission silently delete someone else's
       image. Cleared once a save that included it lands (absorbSaveResult()) and whenever
       state.data is thrown away and reloaded fresh (exitNow(), the Discard button, setData())
       — a removal tracked against a snapshot that no longer exists must not be replayed
       against the one that replaces it. Persisted beside the draft (writeDraft above) so a
       crash-recovery replays it — DEF-8 N-20. */
    imagesRemoved: [],
    editing: false, dirty: false, advanced: (function () { try { return localStorage.getItem("el-advanced") === "1"; } catch (e) { return false; } })(), creds: null,
    /* Everything below is about ONE question the host has to be able to ask: is somebody
       part-way through a keystroke right now? A rescan that lands mid-keystroke is the
       whole typing defect. */
    composing: false, syncing: false, typingAt: 0, saveState: "clean",
    toolbarEl: null, chipsEl: null, curEl: null,
    /* WF265 — per-element style history (item 170), the icon an iconPanel press replaced
       (item 188), and the placeholders a templated element held when it was focused
       (item 172). Session-only: none of it is an override and none of it is saved. */
    styleHist: {}, iconPrev: {}, tplFocus: {}
  };
  function now() { return +new Date(); }
  function busy() {
    if (!state.editing) return false;
    if (state.syncing || state.composing) return true;
    var a = document.activeElement;
    if (a && a.isContentEditable) return true;
    return (now() - state.typingAt) < 400;
  }

  function emptyData() {
    return { version: 2, text: {}, links: {}, images: {}, icons: {}, styles: {},
             blocks: { hidden: [], order: {}, clones: [], nseq: 0 }, theme: {} };
  }

  /* ============================ BOOT ============================ */

  ready(function () {
    populateIcons();
    loadCtx();
    snapshotOriginals();
    var inline = readInlineOverrides();
    if (inline) { mergeData(inline); syncBase(inline); applyAll(); afterLoad(); return; }
    if (CFG.loadFn) {                       /* backend tier: the host owns persistence */
      CFG.loadFn(function (d) { if (d) { mergeData(d); syncBase(d); applyAll(); } afterLoad(); });
      return;
    }
    fetch(CFG.file + (CFG.file.indexOf("?") < 0 ? "?ts=" : "&ts=") + Date.now())
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) { mergeData(d); syncBase(d); applyAll(); } })
      .catch(function () {})
      .then(afterLoad, afterLoad);
  });

  function afterLoad() {
    // Local tiers: a saved draft IS the working copy — apply it.
    // Worker tier: drafts only surface once an editor signs in.
    var draft = readDraft();
    if (draft && !CFG.workerUrl && !CFG.saveFn) { state.data = draft; applyDraftRemoved(); applyAll(); }
    maybeShowButton();
  }

  // An icon slot may declare data-icon="<name>" — rendered from the bundled
  // set at load, so builds reference icons by name instead of pasting SVG.
  function populateIcons() {
    qa(ICON_SEL).forEach(function (slot) {
      if (slot.firstChild) return;
      var name = slot.getAttribute("data-icon");
      if (name && ICONS[name]) slot.innerHTML = sanitizeSvg(ICONS[name]);
    });
  }

  function readInlineOverrides() {
    var tag = document.getElementById("edit-overrides");
    if (!tag) return null;
    try { return JSON.parse(tag.textContent); } catch (e) { return null; }
  }
  function readDraft() {
    try { var raw = localStorage.getItem(lsKey()); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  /* The one place an incoming `d` (a load response, a discard-reload, a restored draft) is
     normalized into the full v2 shape. Extracted from mergeData() so the SAME normalization
     can also stamp state.base (see syncBase() below) without duplicating it — a second copy
     of "how to read a loaded object" is exactly the kind of drift this codebase's own
     comments keep warning about. */
  function normalizeData(d) {
    var out = emptyData();
    ["text", "links", "images", "icons", "styles", "theme"].forEach(function (k) {
      assign(out[k], (d && d[k]) || {});
    });
    var b = (d && d.blocks) || {};
    out.blocks.hidden = (b.hidden || []).slice();
    out.blocks.order = assign({}, b.order || {});
    out.blocks.clones = (b.clones || []).slice();
    out.blocks.nseq = b.nseq || 0;
    return out;
  }
  function mergeData(d) { state.data = normalizeData(d); }
  /* C5-1 · Call this ONLY where `d` is known to already match the server — a fresh load, a
     discard-and-reload, or the merged result hostSave() just returned — never where `d` is a
     locally-restored, unsaved draft (offerDraft()'s "Put them back" calls mergeData() alone,
     deliberately, so a restored draft still reads as a pending CHANGE against the last real
     sync rather than becoming the new baseline). */
  function syncBase(d) { state.base = normalizeData(d); }
  function routeNow() {
    var h = (location.hash || "#/home").replace(/^#\//, "");
    return h || "home";
  }
  /* Context for the readable export: where a key was seen, what it said before, and what
     kind of thing it is. Kept out of state.data so it is never sent to the server. */
  function noteCtx(key, el) {
    if (!key) return;
    var c = state.ctx[key] || {};
    if (!c.route) c.route = routeNow();
    if (c.orig == null) c.orig = el ? semanticHtml(el) : "";
    if (!c.kind && el) {
      c.kind = el.tagName === "H1" ? "page title"
        : /^H[2-4]$/.test(el.tagName) ? "heading"
        : el.tagName === "BUTTON" || (el.className || "").indexOf("btn") !== -1 ? "button"
        : el.tagName === "LABEL" ? "form label"
        : el.tagName === "SUMMARY" ? "disclosure"
        : el.tagName === "TH" ? "table header"
        : el.tagName === "LI" ? "list item"
        : "text";
    }
    state.ctx[key] = c;
    ctxDirty = true;
  }
  /* MEASURED 30 July 2026: this used to be called from noteCtx(), i.e. once per stamped
     element. snapshotOriginals() walks every [data-edit] on the page, so a page with 934 of
     them serialised the whole context map and wrote it to localStorage 934 times — and the
     map holds a copy of each element's HTML, so it grows as the walk proceeds. That is
     quadratic, and it was costing 2.4 SECONDS per rescan. The Skills Guide rescans six times
     while it mounts, which is where its twenty-second load came from: 14.7 s of the 17 s was
     this one line.
     Nothing about WHAT is stored has changed — only when. The walk marks the map dirty and
     one write happens at the end of it. */
  var ctxDirty = false;
  function saveCtx(force) {
    if (!ctxDirty && !force) return;
    ctxDirty = false;
    try { localStorage.setItem(lsKey() + ":ctx", JSON.stringify(state.ctx)); } catch (e) {}
  }
  function loadCtx() {
    try {
      var raw = localStorage.getItem(lsKey() + ":ctx");
      if (raw) state.ctx = assign(JSON.parse(raw) || {}, state.ctx);
    } catch (e) {}
  }

  /* Q33 · SKILL-COPY DEFECT, fixed 2 August 2026 — REPRODUCED against ops/dev.mjs, the
     published path: edit a field, Save, then Reset — the on-screen text never changed, and
     a Reset+Save+reload came back still showing the EDITED text, not the true original.
     Root cause: this function used to overwrite state.orig on every call, with no guard.
     rescan() (below) calls this before applyAll() on the assumption that a rescan always
     follows a fresh raw re-render — true for the paint()-triggered rescans, but NOT for the
     ones the host's MutationObserver fires after a live text edit (watchView() in app.js):
     once the edited element stops being "busy" (loses focus — e.g. because a real click on
     the Save button moves focus there), the deferred rescan finally runs, and at that moment
     the DOM is still showing the just-typed, unsaved text — which this function then adopted
     as the new "original", permanently, for the rest of the page's session. Reset then had
     nothing correct left to restore: it silently reset to the last edit instead of the true
     original, with no error and no visible sign anything was wrong.
     The fix: a key's true original is fixed at the moment it is FIRST seen (row()/ed()/edb()
     always render straight from source data, never from an override, so the first sighting
     IS the pristine value) and never revisited after that — a later rescan mid-edit or
     post-apply must not be allowed to relearn "original" from whatever happens to be on
     screen right now. */
  function semanticClone(el) { return window.BSI && window.BSI.iconMotion ? window.BSI.iconMotion.cleanClone(el) : el.cloneNode(true); }
  function semanticHtml(el) { return el.querySelector("[data-im-whole],.im-logo-stage,.im-logo-play,.im-logo-original") ? semanticClone(el).innerHTML : el.innerHTML; }
  function snapshotOriginals() {
    qa(TEXT_SEL).forEach(function (el) {
      var k = keyOf(el);
      /* the built-in for a templated block is its TEMPLATE, or Reset restores a sentence with
         yesterday's values baked into it */
      /* AM4-1: a word the host stamped AFTER drawing it already shows its saved wording, so the host hands
         the built-in one over in data-edit-orig, and Reset restores that rather than the saved edit */
      if (state.orig.text[k] == null) state.orig.text[k] = el.hasAttribute("data-edit-orig") ? el.getAttribute("data-edit-orig") : isTpl(el) ? el.getAttribute("data-edit-tpl") : semanticHtml(el);
      noteCtx(k, el);
    });
    qa(IMG_SEL).forEach(function (el) {
      var k = imgKeyOf(el);
      if (state.orig.images[k] == null) state.orig.images[k] = { src: el.getAttribute("src"), alt: el.getAttribute("alt") || "" };
    });
    qa(ICON_SEL).forEach(function (el) {
      var k = el.getAttribute("data-edit-icon");
      if (state.orig.icons[k] == null) state.orig.icons[k] = semanticClone(el).innerHTML;
    });
    saveCtx();                 /* once, after the whole walk — see the note on saveCtx */
  }

  /* ============================ APPLY ============================ */

  /* ---------------------- PERMANENT KEY ALIASES ----------------------
     A director's saved wording is stored under the key the MARKUP carried when they saved it.
     Rebuild a screen and its keys change, and every edit saved under an old key silently stops
     applying — the words revert, with no message anywhere. `assets/js/key-aliases.js` is the
     permanent, append-only record of old key -> new key that makes a re-key lossless.

     RESOLUTION HAPPENS HERE, AT APPLY TIME, AND NOT IN normalizeData(). Canonicalising on load
     would rewrite `state.base` as well, and a later save posts { value, base: digest(base) };
     mergeBucket() (netlify/lib/merge.mjs) would then compare that digest against a key the
     server has never held, get a null current digest, and file the director's edit as a
     CONFLICT. Apply-time resolution has no such failure mode, because it never touches what
     was loaded — it only decides which element a stored row paints.

     Three states, all of them correct:
       old markup + old row -> the old key is in the DOM, so it is used directly.
       new markup + old row -> the old key is not in the DOM, so the alias is used. THE POINT.
       new markup + new row -> the new key is stored, so the old row stands down.
     The third line is load-bearing: applyAll() walks the store in insertion order, so without
     it a store holding both keys would apply whichever happened to come first.

     ONE resolver, seven call sites, because there is one rule here and it should exist once.
     `bucket` is the store this key lives in, so "is the new key also stored" is asked of the
     right half; `inDom` is how THIS kind of key is found on the page, because a text key, an
     image key and a block id are looked up three different ways.

     Reversal, if a director reports a lost edit: delete that row from key-aliases.js and push.
     The old key resumes applying to whatever markup still carries it. Nothing is ever deleted
     from the store, so the words are still there either way. */
  function aliasOf(k) { var m = window.KEY_ALIASES; return (m && Object.prototype.hasOwnProperty.call(m, k)) ? m[k] : null; }
  /* Returns the key to paint with, or null meaning "stand down, the new key is stored too". */
  function keyFor(key, bucket, inDom) {
    var alias = aliasOf(key);
    if (!alias) return key;
    if (hasKey(bucket, alias)) return null;
    return inDom(key) ? key : alias;
  }
  function inDomText(k) { return findAllText(k).length > 0; }
  function inDomImg(k) { return !!findImg(k); }
  function inDomIcon(k) { return !!q('[data-edit-icon="' + cssEsc(k) + '"]'); }
  function inDomList(k) { return !!q('[data-block-list="' + cssEsc(k) + '"]'); }
  function inDomBlock(k) { return !!findBlock(k); }

  function applyAll() {
    var d = state.data;
    applyClones(d);                       // clones first, so their keys exist
    each(d.text, applyText);
    each(d.links, applyLink);
    each(d.images, applyImage);
    each(d.icons, applyIcon);
    each(d.styles, applyStyles);
    each(d.blocks.order, applyOrder);
    applyHidden(d.blocks.hidden);
    each(d.theme, function (k, v) { document.documentElement.style.setProperty(k, v); });
  }

  /* A templated block stores its sentence with {placeholders} and renders it substituted.
     Two rules follow, and missing either one breaks it in a way nobody notices until a value
     changes: the OVERRIDE that is stored is always the template, and the DOM always shows the
     substituted result. So an override arriving here is written to data-edit-tpl and rendered
     through fillTpl, never assigned raw — assigning raw puts the literal text "{source}" on
     the page. Entering edit mode swaps the braces back in, because somebody editing a sentence
     with a value in it has to be able to see where the value goes. */
  function fillTpl(tpl, varsJson) {
    var vars = {};
    try { vars = JSON.parse(varsJson || "{}"); } catch (e) { vars = {}; }
    return String(tpl).replace(/\{(\w+)\}/g, function (m, n) {
      return (vars[n] != null) ? String(vars[n]) : m;
    });
  }
  function isTpl(el) { return el && el.hasAttribute && el.hasAttribute("data-edit-tpl"); }
  function tplNames(tpl) {
    var out = [], m, re = /\{(\w+)\}/g;
    while ((m = re.exec(String(tpl || "")))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
    return out;
  }
  /* REPRODUCED 31 July 2026, and this is the far end of it: typing "abcdef" into text that
     appears twice produced "fedcba". A keystroke syncs the second copy, a sibling write is a
     childList mutation, the host answers that with a full rescan 60 ms later, and the rescan
     ended HERE — replacing the innerHTML of the element holding the caret. Replacing the
     innerHTML under a caret collapses it to offset 0, so the next letter lands at the front.
     Two rules, and both are load-bearing: never rewrite the element that owns the caret, and
     never rewrite an element whose HTML already matches. The second rule is what keeps the
     observer quiet instead of merely surviving it. */
  function ownsCaret(el) {
    if (!el || !el.contains) return false;
    var a = document.activeElement;
    if (a && (a === el || el.contains(a)) && (el.isContentEditable || (a.isContentEditable))) return true;
    var s = window.getSelection();
    return !!(s && s.anchorNode && el.contains(s.anchorNode) && el.isContentEditable);
  }
  function setHtml(el, html) { if (semanticHtml(el) !== html) el.innerHTML = html; }
  function applyText(key, html) {
    key = keyFor(key, state.data.text, inDomText); if (key === null) return;
    findAllText(key).forEach(function (el) {
      if (ownsCaret(el)) return;
      if (isTpl(el)) {
        el.setAttribute("data-edit-tpl", html);
        setHtml(el, state.editing ? html : fillTpl(html, el.getAttribute("data-edit-vars")));
      } else {
        setHtml(el, html);
      }
    });
  }
  /* findAllText, not findText. A key stamped on three buttons had its destination changed on
     the first one only, which looks exactly like it worked. */
  /* An editable is a link three different ways: it IS the anchor (a.btn), it CONTAINS one
     (a paragraph with a link in it), or it SITS INSIDE one (every nav label, and every card
     button on this site). Only the first two were ever resolved, so a link override on a nav
     label wrote nothing and read as saved. One resolution, three call sites. */
  function anchorFor(el) {
    if (!el) return null;
    if (el.tagName === "A" && el.hasAttribute("href")) return el;
    return el.querySelector("a[href]") || (el.closest ? el.closest("a[href]") : null);
  }
  /* SEC-2, 16 September 2026 — THE APPLY IS THE SINK, AND IT RUNS FOR EVERYONE. applyAll()
     is called on LOAD, not on entering edit mode, so this line puts a stored value into an
     anchor's href on every member's page. The only scheme test in this file guarded the
     editor's own input box (UNSAFE_URL at linkRow's check(), below) — the deterrent — and
     the apply had none. The server refuses these schemes now too; this is the other end,
     for a value already in the store. Refused, not blanked: the anchor keeps the href the
     built page gave it, which is an address that works, rather than losing its link. */
  function applyLink(key, href) {
    key = keyFor(key, state.data.links, inDomText); if (key === null) return;
    if (unsafeUrl(href)) return;
    findAllText(key).forEach(function (el) {
      var a = anchorFor(el);
      if (a) a.setAttribute("href", href);
    });
  }
  function applyImage(key, v) {
    key = keyFor(key, state.data.images, inDomImg); if (key === null) return;
    var img = findImg(key); if (!img) return;
    /* HERO FALLBACK, 28 November 2026 \u2014 photo() (app.js) gives every stamped picture a
       ONE-SHOT onerror fallback to the shipped photo, guarded by dataset.fb so a missing
       fallback cannot loop. applyAll() re-runs on every rescan, and app.js's watchView()
       rescans after any change inside #view, so without this line a picture whose linked
       copy has died is re-applied over its own fallback: the second error finds the guard
       spent and the broken-image icon stays. An element that has already fallen back is
       left on the shipped photo for the life of this view; a fresh render rebuilds it. */
    if (img.dataset && img.dataset.fb) return;
    var pic = img.closest("picture");
    if (pic) qa("source", pic).forEach(function (s) { s.remove(); });
    img.src = v.src || v.path || img.src;
    if (v.alt != null) img.alt = v.alt;
    img.removeAttribute("srcset");
  }
  function applyIcon(key, svg) {
    key = keyFor(key, state.data.icons, inDomIcon); if (key === null) return;
    var slot = q('[data-edit-icon="' + cssEsc(key) + '"]'); if (!slot) return;
    var clean = sanitizeSvg(svg), expected = slot.cloneNode(false);
    expected.innerHTML = clean;
    if (semanticHtml(slot) !== expected.innerHTML) slot.innerHTML = clean;
  }
  function applyStyleTo(el, map) { if (el) each(map, function (prop, v) { el.style.setProperty(prop, v); }); }
  function applyStylesOne(key, map) {
    var el = findText(key) || findBlock(key) || findImg(key); if (!el) return;
    each(map, function (prop, v) { el.style.setProperty(prop, v); });
  }
  function applyStyles(key, map) {
    key = keyFor(key, state.data.styles, inDomText); if (key === null) return;
    findAllText(key).forEach(function (el) { applyStyleTo(el, map); });
  }
  function applyClones(d) {
    d.blocks.clones.forEach(function (c) {
      if (findBlock(c.id)) return;                    // already in DOM
      var src = findBlock(c.of); if (!src) return;
      var n = semanticClone(src);
      var sfx = c.id.slice(c.of.length);              // "~1"
      rekey(n, sfx);
      n.setAttribute("data-block", c.id);
      src.parentNode.insertBefore(n, src.nextSibling);
    });
  }
  function applyOrder(listKey, ids) {
    listKey = keyFor(listKey, state.data.blocks.order, inDomList); if (listKey === null) return;
    var list = q('[data-block-list="' + cssEsc(listKey) + '"]'); if (!list) return;
    /* A block id inside a stored order can have moved too — resolve each one the same way, and
       against the DOM rather than against a bucket, since an order is a list of ids and not a
       keyed store. */
    ids.forEach(function (id) {
      var el = findBlock(id) || (aliasOf(id) ? findBlock(aliasOf(id)) : null);
      if (el && el.parentNode === list) list.appendChild(el);
    });
  }
  function applyHidden(ids) {
    qa("[data-edit-hidden]").forEach(function (el) { el.removeAttribute("data-edit-hidden"); });
    ids.forEach(function (id) {
      var el = findBlock(id) || (aliasOf(id) ? findBlock(aliasOf(id)) : null);
      if (el) el.setAttribute("data-edit-hidden", "1");
    });
  }
  function rekey(node, sfx) {
    var attrs = ["data-edit", "data-cms", "data-edit-img", "data-cms-img", "data-edit-icon", "data-block", "data-block-list"];
    [node].concat(qa("*", node)).forEach(function (el) {
      attrs.forEach(function (a) {
        var v = el.getAttribute && el.getAttribute(a);
        if (v) el.setAttribute(a, v + sfx);
      });
    });
  }

  /* ====================== EDIT MODE: ENTRY ====================== */

  function maybeShowButton() {
    if (CFG.requireQuery && !/[?&]edit(=|&|$)/.test(location.search)) return;
    injectCss();
    if (CFG.ownButton) return;              /* the host renders its own Edit control */
    var btn = mk("button", "el-ui el-editbtn", "Edit");
    btn.type = "button"; btn.setAttribute("aria-label", "Edit this page");
    btn.addEventListener("click", function () { CFG.workerUrl && !state.creds ? signIn() : enterEditMode(); });
    document.body.appendChild(btn);
  }

  function signIn() {
    overlay(function (box, close) {
      box.innerHTML =
        '<p class="el-h">Sign in to edit</p>' +
        '<form id="el-si"><input id="el-em" type="email" placeholder="you@example.org" aria-label="Email">' +
        '<input id="el-pw" type="password" placeholder="Password" aria-label="Password">' +
        '<button type="submit" class="el-primary">Sign in</button></form>' +
        '<p id="el-msg" aria-live="polite" class="el-err"></p>';
      box.querySelector("#el-si").addEventListener("submit", function (e) {
        e.preventDefault();
        var email = box.querySelector("#el-em").value.trim(), pass = box.querySelector("#el-pw").value;
        box.querySelector("#el-msg").textContent = "Checking…";
        post({ action: "verify", email: email, password: pass }).then(function (res) {
          if (res && res.ok) {
            state.creds = { email: email, password: pass }; close();
            var draft = readDraft();
            if (draft) { state.data = draft; applyDraftRemoved(); applyAll(); toast("Local draft loaded — Publish to make it live."); }
            enterEditMode();
          } else box.querySelector("#el-msg").textContent = "Incorrect email or password.";
        }).catch(function () { box.querySelector("#el-msg").textContent = "Unable to Reach the Save Service. Try Again."; });
      });
    }, { icon: "i-key" });
  }

  /* Arming is idempotent: a single-page app re-renders under the editor, so this runs
     again after every route change and must not double-add listeners. */
  /* One place that binds an editable's listeners, so the clone path and the first-arm path
     cannot drift apart. `input` and `focus` were the only two events bound here; an accented
     or CJK input session produced no usable text and a paste arrived unsanitised. */
  function armText(el) {
    el.addEventListener("input", onTextInput);
    el.addEventListener("focus", onFocusText);
    el.addEventListener("beforeinput", onBeforeInput);
    el.addEventListener("compositionstart", onCompStart);
    el.addEventListener("compositionend", onCompEnd);
    el.addEventListener("paste", onPasteText);
    el.addEventListener("blur", onBlurText);
    el.addEventListener("keydown", onKeyText);
  }
  function armAll() {
    qa(TEXT_SEL).forEach(function (el) {
      if (isTpl(el) && !ownsCaret(el)) setHtml(el, el.getAttribute("data-edit-tpl"));
      el.setAttribute("contenteditable", "true");
      if (!el.hasAttribute("data-el-armed")) {
        el.setAttribute("data-el-armed", "1");
        armText(el);
      }
      var n = findAllText(keyOf(el)).length, sp = sharedPlaces(keyOf(el));
      if ((n > 1 || sp > 1) && !el.hasAttribute("data-el-saved-title")) el.setAttribute("data-el-saved-title", el.hasAttribute("title") ? el.getAttribute("title") : "");
      if (n > 1) { el.setAttribute("data-edit-linked", n); el.title = "This text appears in " + n + " places and changes in all of them."; }
      /* AM4-1 — shared beyond this screen too: the copy index counts the places in the code that draw this key */
      if (sp > 1) { el.setAttribute("data-edit-shared", sp); el.title = "Shared wording: used in " + sp + " places on the site. Changing it here changes all of them."; }
    });
    qa(IMG_SEL).forEach(function (el) {
      if (el.hasAttribute("data-el-armed")) return;
      el.setAttribute("data-el-armed", "1"); el.addEventListener("click", onClickImg);
      addImgPencil(el);
    });
    qa(ICON_SEL).forEach(function (el) {
      if (el.hasAttribute("data-el-armed")) return;
      el.setAttribute("data-el-armed", "1"); el.addEventListener("click", onClickIcon);
    });
  }
  /* ONE PENCIL PER STAMPED IMAGE, AND ONLY WHILE EDIT MODE IS ON.
     It carries `el-ui`, which is what makes it disappear on the way out without a second
     mechanism: finishExit() already sweeps every .el-ui node that is not the Edit button. The
     class on the PARENT is removed in disarmAll(), because a class is not a node and the sweep
     cannot see it.

     THE PARENT IS WHATEVER THE PARENT IS. Measured across all 94 picture slots on this site:
     21 sit in `.img-slot` and 73 sit in a <figure>, and 34 of the 94 parents are
     position:static — inside which an absolutely positioned button escapes to a distant
     positioned ancestor and lands in the corner of the page. So the parent is given the class
     that positions it, rather than the rule being written against one wrapper's name. */
  function imgPencilName(img) {
    var alt = String(img.getAttribute("alt") || "").trim();
    /* The alt is a description of the picture, which is what a person recognises it by. */
    if (alt) return "Change picture \u2014 " + alt;
    /* NO DESCRIPTION WRITTEN, SO COUNTING IS WHAT IS LEFT — and the count is a real answer,
       not a placeholder. The first version of this fell back to imgKeyOf(), which meant a
       screen reader spoke "Change picture, area colon engagement colon photo colon five" on
       6 of the 8 pictures of the Engagement strip: a filing key read aloud to a member. A
       position in a row is something a person can hold; a key is not. Nicholas ruled on it,
       17 August 2026. Document order is the order the strip is read in, so the two agree. */
    var all = qa(IMG_SEL), i = all.indexOf(img);
    if (i > -1 && all.length > 1) return "Change picture " + (i + 1) + " of " + all.length;
    return "Change picture";
  }
  function addImgPencil(img) {
    var par = img.parentElement;
    if (!par || par.querySelector(":scope > .el-imgpencil")) return;
    /* ONLY A STATIC PARENT GETS THE CLASS, AND THIS COST A BANNER. The class sets
       position:relative, and the first version of this set it unconditionally. Four of the
       94 picture parents are position:ABSOLUTE with inset:0 — they stretch to fill a taller
       box — and overwriting that with relative takes them out of flow: measured on Home,
       span.img-slot went 250px tall to 0px tall the moment edit mode opened, so the front
       page's banner photograph disappeared for exactly the people allowed to change it.
       A parent that already has a position is already a containing block and needs nothing
       from us. Only `static` does. */
    if (getComputedStyle(par).position === "static") par.classList.add("el-imgwrap");
    var b = mk("button", "el-ui el-imgpencil");
    b.type = "button";
    b.setAttribute("aria-label", imgPencilName(img));
    b.title = imgPencilName(img);
    /* ONE SIZE, ON EVERY PICTURE, INCLUDING THE SMALL ONES — and that is a decision rather
       than an oversight. 44px is 40% of the width of the six 110x110 gallery thumbnails on the
       Engagement page, which is a lot of thumbnail to cover. A stepped-down variant was written
       for them, and then DELETED: with the class demonstrably on the element and its rule
       demonstrably in the stylesheet, the computed width stayed 44px through a doubled selector
       and a raised threshold, and a branch that cannot be shown working is worse than no branch.
       The floor is the reason not to miss it much: 44px is --target-min, the size below which
       this repo's own editable gate reports a control, and edit mode is not the place to go
       under it. */
    /* THE PICTURE GLYPH, NOT A PENCIL. Copied path-for-path from the site's own sprite —
       index.html's <symbol id="i-image"> — because a control that changes a picture should
       say picture, and because this file cannot reach the sprite: it is built to run on a
       page that has no sprite in it. The pencil this replaced was itself a copy of the
       sprite's i-pencil, so the practice is the file's own, not a new one. */
    b.innerHTML = '<span class="el-imgpencil-d" aria-hidden="true">' +
      '<svg data-im-key="direct:image" viewBox="0 0 24 24" width="16" height="16">' +
      '<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<circle cx="8.5" cy="9.5" r="1.6" fill="currentColor"/>' +
      '<path d="M4 18l5.5-5.5L14 17l3-3 3 3" fill="none" stroke="currentColor" stroke-width="2"' +
      ' stroke-linecap="round"/></svg></span>';
    if (window.BSI && window.BSI.iconMotion) window.BSI.iconMotion.registerCatalog("direct", { image: b.querySelector("svg").outerHTML });
    /* THE SAME TOOLBAR THE CLICK ALREADY OPENED. Not a second panel — one behaviour, and the
       pencil is the way a keyboard reaches it. stopPropagation, or onDocClick closes the
       toolbar this just opened. */
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      showToolbar(img, "img");
    });
    par.appendChild(b);
  }
  function disarmAll() {
    qa(TEXT_SEL).forEach(function (el) {
      el.removeAttribute("contenteditable");
      if (el.hasAttribute("data-el-saved-title")) {
        var priorTitle = el.getAttribute("data-el-saved-title");
        if (priorTitle) el.setAttribute("title", priorTitle); else el.removeAttribute("title");
        el.removeAttribute("data-el-saved-title");
      }
      el.removeAttribute("data-edit-linked");
      el.removeAttribute("data-edit-shared");
      if (isTpl(el)) el.innerHTML = fillTpl(el.getAttribute("data-edit-tpl"), el.getAttribute("data-edit-vars"));
    });
    qa("[data-el-armed]").forEach(function (el) { el.removeAttribute("data-el-armed"); });
    /* finishExit() removes the pencils, because they are .el-ui nodes. It cannot remove the
       class that positioned their parents, because that is an attribute rather than a node —
       and a page left with position:relative on 94 elements after edit mode ends is a layout
       changed by having been edited. */
    qa(".el-imgwrap").forEach(function (el) { el.classList.remove("el-imgwrap"); });
  }

  function enterEditMode() {
    if (state.editing) return;
    state.editing = true;
    document.body.classList.add("el-editing");
    var eb = q(".el-editbtn"); if (eb) eb.style.display = "none";
    armAll();
    document.addEventListener("mouseover", onHoverBlock);
    document.addEventListener("focusin", onFocusBlock);
    document.addEventListener("click", onDocClick, true);
    saveBar();
    setSaveState(state.dirty ? "dirty" : "clean");
    if (typeof CFG.notesFn === "function" && notesPref()) notesSetOn(true);
    /* Who is signed in is only known by now, so the person-scoped context map and their own
       parked draft are both read here rather than at boot. */
    loadCtx();
    offerDraft();
    /* COPY-INDEX-SPAN: the copy index is not on the page until somebody edits; the host loads it (EDIT_CONFIG.indexFn)
       and the hidden-text count is redrawn when it lands. */
    if (!window.__COPY_INDEX__ && typeof CFG.indexFn === "function") {
      CFG.indexFn(function () { if (state.editing) refreshHiddenText(); });
    }
  }

  /* Reloading a folded single-file page leaves it blank on file://, so on the backend
     tier the host re-renders the route instead. */
  /* REPRODUCED 31 July 2026: "Done" with unsaved changes closed edit mode and dropped the
     override, one click, no question — while "Discard", 14 px away, was two-step and asked
     "Discard everything?". The innocent-looking button was the destructive one.
     Every way out now runs through here: Done, Escape, Sign out, a route change, Back and
     Forward, a reload and closing the tab. Three doors, and the destructive one asks twice. */
  function confirmLeave(onLeave, opts) {
    if (!state.editing || !state.dirty) { onLeave(); return; }
    var why = (opts && opts.why) || "Nothing here is saved for anyone else yet.";
    overlay(function (box, close) {
      box.innerHTML = '<p class="el-h">You have unsaved changes</p><p class="el-dim">' + esc(why) + "</p>";
      var save = bigBtn(CFG.saveFn ? "Save changes and finish" : "Keep the draft and finish", function () {
        if (!CFG.saveFn) { close(); onLeave(); return; }
        close();
        setSaveState("saving");
        publishNow().then(function (good) {
          if (good) onLeave();
          else toast("Unable to Save Changes. Nothing was changed. Your draft is still here.");
        });
      });
      save.classList.add("el-primary");
      var keep = bigBtn("Keep editing", function () { close(); });
      var armed = false, armT = null;
      var drop = bigBtn("Discard unsaved changes", function () {
        if (!armed) {
          armed = true;
          drop.textContent = "Discard them for good?";
          drop.classList.add("el-danger");
          clearTimeout(armT);
          armT = setTimeout(function () { armed = false; drop.textContent = "Discard unsaved changes"; drop.classList.remove("el-danger"); }, 4000);
          return;
        }
        clearTimeout(armT);
        dropDraft();
        close();
        onLeave();
      });
      box.appendChild(save); box.appendChild(keep); box.appendChild(drop);
      save.focus();
    }, { label: "You have unsaved changes", icon: "i-pencil" });
  }
  function exitEditMode() { confirmLeave(exitNow); }
  /* The old exitEditMode body, unchanged in what it does — it is now only reachable once
     somebody has been asked. On the backend tier the server copy is canonical, so leaving
     after a deliberate discard re-reads it rather than carrying a personal draft forward. */
  function exitNow() {
    if (CFG.saveFn && CFG.loadFn && state.dirty) {
      state.dirty = false;
      dropDraft();
      /* state.imagesRemoved resets with state.data here too — see that field's own comment:
         a removal tracked against the snapshot being thrown away must not be replayed
         against the fresh one this load is about to install. */
      CFG.loadFn(function (d) { state.data = emptyData(); state.imagesRemoved = []; if (d) { mergeData(d); syncBase(d); } finishExit(); });
      return;
    }
    finishExit();
  }
  /* An expired session cannot save, so the work is parked rather than lost: the draft is
     written under this person's own key and offered back the next time they edit. */
  function parkAndExit() {
    if (state.editing && state.dirty) {
      writeDraft();
    }
    state.dirty = false;
    finishExit();
  }
  function finishExit() {
    notesTeardown();
    if (CFG.onExit) {
      state.editing = false;
      document.body.classList.remove("el-editing");
      closeToolbar();
      qa(".el-ui").forEach(function (n) { if (!n.classList.contains("el-editbtn")) n.remove(); });
      qa(".el-chips").forEach(function (n) { n.remove(); });
      /* The bar just went with the .el-ui sweep above; the reference to its button must go too,
         or the next rescan writes a count into a detached node and the new bar shows 0. */
      hiddenTextBtn = null;
      disarmAll();
      var eb = q(".el-editbtn"); if (eb) eb.style.display = "";
      document.removeEventListener("mouseover", onHoverBlock);
      document.removeEventListener("focusin", onFocusBlock);
      document.removeEventListener("click", onDocClick, true);
      CFG.onExit();
      return;
    }
    location.reload();
  }

  /* ====================== TEXT + FORMATTING ====================== */

  var warnedLinked = {};
  function onTextInput(e) {
    var el = e.currentTarget;
    if (state.composing) return;        /* an unfinished IME session is not text yet */
    state.typingAt = now();
    var k = keyOf(el);
    var sibs = findAllText(k);
    if (sibs.length > 1 && !warnedLinked[k]) {
      warnedLinked[k] = 1;
      toast("This text appears in " + sibs.length + " places. You are changing all of them.");
    }
    state.data.text[k] = semanticHtml(el);
    syncSiblings(k, el);
    markDirty();
  }
  /* The sibling write is the mutation that wakes the host's observer, so it is flagged while
     it runs and skipped outright when the copy already says the same thing. */
  function syncSiblings(k, el) {
    var html = semanticHtml(el);
    state.syncing = true;
    try {
      findAllText(k).forEach(function (o) { if (o !== el && semanticHtml(o) !== html) o.innerHTML = html; });
    } finally { state.syncing = false; }
  }
  function onBeforeInput(e) {
    state.typingAt = now();
    /* Undo and redo must reach the DOM untouched; we record what they produced afterwards. */
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      var el = e.currentTarget;
      setTimeout(function () { state.data.text[keyOf(el)] = semanticHtml(el); syncSiblings(keyOf(el), el); markDirty(); }, 0);
    }
  }
  function onCompStart() { state.composing = true; state.typingAt = now(); }
  function onCompEnd(e) {
    state.composing = false;
    onTextInput({ currentTarget: e.currentTarget });
  }
  /* One sanitiser, the host's — app.js already owns a working clipboard cleaner wired to the
     announcements composer. A second one here is the duplicated-rule defect this repo has
     been bitten by four times. */
  function onPasteText(e) {
    state.typingAt = now();
    if (CFG.pasteFn) CFG.pasteFn(e);
  }
  function onBlurText(e) {
    var el = e.currentTarget;
    if (state.composing) return;
    var k = keyOf(el);
    if (state.data.text[k] != null && state.data.text[k] !== semanticHtml(el)) {
      state.data.text[k] = semanticHtml(el);
      syncSiblings(k, el);
      markDirty();
    }
    /* WF265 item 172 — a placeholder that was there at focus and is gone now is named,
       never blocked: placeholders stay optional, but a sentence whose value vanished
       should not go quietly. */
    if (isTpl(el) && state.tplFocus[k]) {
      var before = state.tplFocus[k]; delete state.tplFocus[k];
      var nowNames = tplNames(semanticHtml(el));
      var missing = before.filter(function (n) { return nowNames.indexOf(n) < 0; });
      if (missing.length) toast("This wording had " + missing.map(function (n) { return "{" + n + "}"; }).join(", ") +
        " in it, which " + (missing.length === 1 ? "is" : "are") + " no longer there. It will print as typed unless you put it back.");
    }
  }
  function onKeyText(e) {
    state.typingAt = now();
    /* WF265 item 171 — Enter in a one-line editable ends the edit instead of inserting
       a <br> into a heading, button label or form label, where the break would be saved
       as part of the wording. Paragraphs and list items keep their line breaks. */
    if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      var tag = e.currentTarget.tagName;
      if (tag !== "P" && tag !== "LI") { e.preventDefault(); e.currentTarget.blur(); return; }
    }
    /* Select All inside a field is a field gesture, never the document's. */
    if ((e.metaKey || e.ctrlKey) && (e.key === "a" || e.key === "A")) {
      var el = e.currentTarget;
      e.preventDefault();
      var r = document.createRange(); r.selectNodeContents(el);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }
  }
  /* AM4-2, 4 October 2026 — ONLY WHILE EDITING, like the picture and icon handlers below. disarmAll()
     takes the attribute off and leaves the listener on, so focus arriving on a once-armed button after
     edit mode ended — a pop-up handing focus back to its opener as it closes — opened a text toolbar in
     a mode nobody was in, inside the pop-up that was closing (am4_2 probe: event pop-up, Escape). */
  function onFocusText(e) {
    if (!state.editing) return;
    var el = e.currentTarget;
    if (isTpl(el)) state.tplFocus[keyOf(el)] = tplNames(semanticHtml(el));
    showToolbar(el, "text");
  }
  function onClickImg(e) {
    if (!state.editing) return;
    e.preventDefault(); e.stopPropagation();
    showToolbar(e.currentTarget, "img");
  }
  function onClickIcon(e) {
    if (!state.editing) return;
    e.preventDefault(); e.stopPropagation();
    iconPanel(e.currentTarget);
  }
  /* REPRODUCED 31 July 2026: in edit mode, one click on a button whose label is editable
     navigated away instead of placing the caret (#/home -> #/module/links). Nothing here ever
     called preventDefault. A nav label happens to survive because a contenteditable child
     swallows the click, but a `.btn` anchor does not — so the behaviour was inconsistent as
     well as wrong.
     The rule: one click edits, and following the link is a deliberate act — a double-click,
     or the Open link button, which is a real button and therefore keyboard-reachable. */
  function editableLink(el) {
    var a = el && el.closest && el.closest("a[href]");
    if (!a || (a.closest(".el-ui"))) return null;
    return (a.matches(TEXT_SEL) || a.querySelector(TEXT_SEL)) ? a : null;
  }
  function onDocClick(e) {
    if (!state.editing) return;
    if (notes.on) {
      var nt = e.target;
      if (nt && nt.closest && nt.closest(".el-pin")) return; /* the pin's own handler opens its editor */
      if (nt && nt.closest && nt.closest(".el-ui,.el-chips,.el-toolbar,.el-overlay")) return; /* the editor's own chrome acts as normal */
      e.preventDefault();
      e.stopPropagation();
      notesPlaceAt(e);
      return;
    }
    /* AM4-1, 4 October 2026 — A WORD INSIDE A <label>. The label's own click hands focus to its field (or ticks
       its box), so the caret never reached the word and the typing went into the field: the challenge dialog's
       "Title" could not be edited (am4_1 walk). In edit mode a press on the word edits the word. */
    var lab = e.target && e.target.closest && e.target.closest("label");
    if (lab && !lab.closest(".el-ui")) {
      var lw = e.target.closest(TEXT_SEL);
      if (lw && lab.contains(lw)) { e.preventDefault(); if (document.activeElement !== lw) lw.focus(); return; }
    }
    var a = editableLink(e.target);
    /* THE NAVIGATION LOCK (AD4OCT-10). While navigation is not allowed, a link or button that
       carries editable words is selected for editing, a press on any other link goes nowhere, and
       the editor's own controls and every button without editable words (a pop-up's Close, say)
       work as normal. Allowed: everything acts, and nothing here intercepts. */
    if (!state.navAllowed) {
      var ctl = e.target && e.target.closest && e.target.closest("a[href],button,[role='button'],summary,input[type='submit']");
      if (ctl && !ctl.closest(".el-ui") && !ctl.closest(".el-editbtn") && ctl.id !== "btn-edit") {
        var words = ctl.matches(TEXT_SEL) ? ctl : ctl.querySelector(TEXT_SEL);
        if (words || ctl.matches("a[href]")) {
          e.preventDefault();
          e.stopPropagation();
          if (words) { if (document.activeElement !== words) words.focus(); showToolbar(words, "text"); }
          else toast("Navigation is locked while editing. Switch on \u201CAllow navigation while editing\u201D to follow links.");
          return;
        }
      }
    } else if (a) {
      return;   /* allowed: the link acts */
    }
    if (a && e.detail < 2) {
      e.preventDefault();
      e.stopPropagation();
      var t = a.matches(TEXT_SEL) ? a : a.querySelector(TEXT_SEL);
      if (t) { t.focus(); showToolbar(t, "text"); }
      return;
    }
    if (state.toolbarEl && !state.toolbarEl.contains(e.target) && e.target !== state.curEl &&
        !(state.curEl && state.curEl.contains(e.target))) closeToolbar();
  }

  function showToolbar(el, kind) {
    closeToolbar();
    state.curEl = el;
    var tb = mk("div", "el-ui el-toolbar");
    if (kind === "text") buildTextToolbar(tb, el);
    if (kind === "img") buildImgToolbar(tb, el);
    chromeHost().appendChild(tb);
    state.toolbarEl = tb;
    positionNear(tb, el);
    /* WF265 item 174 — the toolbar follows its element: re-measure on scroll and resize
       while it is open, the way the save bar already re-measures itself. */
    state._repos = function () { if (state.toolbarEl === tb && state.curEl === el) positionNear(tb, el); };
    window.addEventListener("scroll", state._repos, true);
    window.addEventListener("resize", state._repos);
    /* WF265 item 169 — any other toolbar action closes an open swatch popover. */
    tb.addEventListener("mousedown", function (e) {
      qa(".el-swatches", tb).forEach(function (pop) {
        if (pop.parentNode && !pop.parentNode.contains(e.target)) {
          if (pop._esc) document.removeEventListener("keydown", pop._esc, true);
          pop.remove();
        }
      });
    });
  }
  function closeToolbar() {
    if (state._repos) {
      window.removeEventListener("scroll", state._repos, true);
      window.removeEventListener("resize", state._repos);
      state._repos = null;
    }
    if (state.toolbarEl) { state.toolbarEl.remove(); state.toolbarEl = null; }
    state.curEl = null;
  }

  /* AM4-1, his fourth addendum (4 October 2026): "Where a string really is shared, the editor says so." The
     copy index (repo/scripts/fold_preview.py) counts the places in the code that draw each key; 0 when it
     is drawn from one place, or when there is no index. */
  function sharedPlaces(k) {
    var ci = window.__COPY_INDEX__;
    return (ci && ci.shared && ci.shared[k]) || 0;
  }
  /* WF265-220 — table shape from the text toolbar, when the caret sits in a table. */
  function editorTableOp(el, td, op) {
    var table = td.closest("table"); if (!table) return;
    var row = td.parentNode;
    var idx = Array.prototype.indexOf.call(row.children, td);
    if (op === "row+") {
      var nr = row.cloneNode(true);
      Array.prototype.forEach.call(nr.children, function (c) { c.textContent = ""; });
      row.parentNode.insertBefore(nr, row.nextSibling);
    } else if (op === "row-") { if (table.rows.length > 1) row.remove(); }
    else if (op === "col+") {
      Array.prototype.forEach.call(table.rows, function (r) {
        var c = r.children[Math.min(idx, r.children.length - 1)];
        if (c) { var nc = c.cloneNode(true); nc.textContent = ""; r.insertBefore(nc, c.nextSibling); }
      });
    } else if (op === "col-") {
      if (row.children.length > 1) Array.prototype.forEach.call(table.rows, function (r) { if (r.children[idx]) r.children[idx].remove(); });
    }
    recordText(el);
  }
  /* WF265 items 164/165 — the toolbar states the formatting at the caret: B/I/U from
     queryCommandState, alignment from the element's computed text-align. Called when
     the toolbar opens and after each command that can change either. */
  function refreshFmt(tb, el) {
    if (!tb) return;
    if (tb._fmtBtns) ["bold", "italic", "underline"].forEach(function (cmd) {
      var on = false;
      try { on = !!document.queryCommandState(cmd); } catch (e) { on = false; }
      tb._fmtBtns[cmd].setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (tb._alignBtns) {
      var ta = (getComputedStyle(el).textAlign || "left").replace("start", "left").replace("end", "right");
      ["left", "center", "right"].forEach(function (a) {
        tb._alignBtns[a].setAttribute("aria-pressed", ta === a ? "true" : "false");
      });
    }
  }
  function syncSizeReadout(tb, el) {
    if (tb && tb._sizeOut) tb._sizeOut.textContent = px(getComputedStyle(el).fontSize) + " px";
  }
  /* The colour a swatch popover compares against (item 168): the element's own
     override first, then its computed colour, as a hex. */
  function currentColor(el, prop) {
    var key = keyOf(el) || imgKeyOf(el);
    var m = key && state.data.styles[key];
    var v = (m && typeof m === "object" && !Array.isArray(m) && m[prop]) || getComputedStyle(el).getPropertyValue(prop);
    try { return v ? toHex(v) : ""; } catch (e) { return ""; }
  }
  function buildTextToolbar(tb, el) {
    var key = keyOf(el);
    var spl = sharedPlaces(key);
    if (spl > 1) {
      var note = mk("span", "el-shared", "Shared · " + spl + " places");
      note.title = "This wording is used in " + spl + " places on the site. Changing it here changes all of them.";
      tb.appendChild(note);
    }
    /* WF265 item 172 — a templated element names its placeholders in the toolbar while
       it is focused, so the editor sees which {names} the sentence carries. */
    if (isTpl(el)) {
      var names = tplNames(el.getAttribute("data-edit-tpl") || semanticHtml(el));
      if (names.length) {
        var legend = mk("span", "el-shared", "Values: " + names.map(function (n) { return "{" + n + "}"; }).join("  "));
        legend.title = "These names are filled in with real values when the page is shown. Keep them as they are to keep the values.";
        tb.appendChild(legend);
      }
    }
    // inline formatting (selection-based)
    var fmtBtns = {};
    ["bold", "italic", "underline"].forEach(function (cmd, i) {
      var fb = cmdBtn(["B", "I", "U"][i], function () { document.execCommand(cmd); recordText(el); refreshFmt(tb, el); }, ["Bold", "Italic", "Underline"][i]);
      fmtBtns[cmd] = fb;
      tb.appendChild(fb);
    });
    tb._fmtBtns = fmtBtns;
    /* Two controls, not one glyph. A mouse can double-click the link to follow it; a keyboard
       cannot, so following it has to be a real button that Tab reaches — otherwise the
       double-click rule quietly makes the link keyboard-only-broken. */
    var anchor = anchorFor(el);
    tb.appendChild(cmdBtn(anchor ? "Edit link" : "Add link", function () { linkRow(tb, el); },
      anchor ? "Change where this link goes" : "Turn this into a link"));
    if (anchor) {
      var openBtn = cmdBtn("Open link", function () {
        var href = anchor.getAttribute("href") || "";
        if (!href || unsafeUrl(href)) return;
        if (href.charAt(0) === "#") location.hash = href;
        else window.open(resolveUrl(href), "_blank", "noopener");
      }, "Follow this link");
      openBtn.className += " el-openlink";
      openBtn.setAttribute("data-el-openlink", "1");
      tb.appendChild(openBtn);
    }
    var tblCell = (function () {
      var sn = window.getSelection();
      if (!sn || !sn.rangeCount) return null;
      var nd = sn.getRangeAt(0).commonAncestorContainer;
      var e2 = nd && (nd.nodeType === 1 ? nd : nd.parentNode);
      return e2 && e2.closest ? e2.closest("td,th") : null;
    })();
    if (tblCell) {
      tb.appendChild(sep());
      [["Row +", "row+"], ["Row \u2212", "row-"], ["Col +", "col+"], ["Col \u2212", "col-"]].forEach(function (pr) {
        tb.appendChild(cmdBtn(pr[0], function () { editorTableOp(el, tblCell, pr[1]); }, pr[0]));
      });
    }
    tb.appendChild(sep());
    // alignment (element-level)
    var alignBtns = {};
    [["⯇", "left"], ["≡", "center"], ["⯈", "right"]].forEach(function (p) {
      var ab = cmdBtn(p[0], function () { setStyle(el, "text-align", p[1]); refreshFmt(tb, el); }, "Align " + p[1]);
      alignBtns[p[1]] = ab;
      tb.appendChild(ab);
    });
    tb._alignBtns = alignBtns;
    tb.appendChild(sep());
    // size steps
    tb.appendChild(cmdBtn("A−", function () { stepSize(el, -1); syncSizeReadout(tb, el); }, "Smaller"));
    tb.appendChild(cmdBtn("A+", function () { stepSize(el, +1); syncSizeReadout(tb, el); }, "Larger"));
    /* WF265 item 166 — the current size is printed beside A−/A+ always, not only in
       Advanced, and updates with every press, so a press at the top or bottom step
       reads as "at the limit" instead of silently doing nothing. */
    var sizeOut = mk("span", "el-sizeread", px(getComputedStyle(el).fontSize) + " px");
    sizeOut.title = "Current size";
    tb.appendChild(sizeOut);
    tb._sizeOut = sizeOut;
    if (state.advanced) tb.appendChild(numInput(px(getComputedStyle(el).fontSize), function (v) { setStyle(el, "font-size", v + "px"); syncSizeReadout(tb, el); }));
    tb.appendChild(sep());
    /* WF265 item 170 — one Undo for the last style change on this element (alignment,
       size, colour, font), which the browser's own undo stack never sees. */
    tb.appendChild(cmdBtn("Undo style", function () { undoStyle(el); refreshFmt(tb, el); syncSizeReadout(tb, el); }, "Undo the last alignment, size, colour or font change"));
    // color + background — token swatches; advanced adds free pickers
    tb.appendChild(swatchBtn("A", "Text color", function (color) {
      if (hasSelectionIn(el)) { document.execCommand("foreColor", false, color); recordText(el); }
      else setStyle(el, "color", color);
    }, function () { return currentColor(el, "color"); }));
    tb.appendChild(swatchBtn("▩", "Background", function (color) { setStyle(el, "background-color", color); }, function () { return currentColor(el, "background-color"); }));
    // font
    if (TOKENS && TOKENS.fonts && TOKENS.fonts.length) tb.appendChild(fontSelect(el));
    if (state.advanced) tb.appendChild(textInputBtn("Font…", "font-family e.g. Georgia, serif", function (v) { setStyle(el, "font-family", v); }));
    tb.appendChild(sep());
    /* WF265 item 173 — list controls, on the same execCommand pattern the announcement
       editors use; the sanitiser already allows UL/OL/LI. */
    tb.appendChild(cmdBtn("• List", function () { document.execCommand("insertUnorderedList"); recordText(el); }, "Bulleted list"));
    tb.appendChild(cmdBtn("1. List", function () { document.execCommand("insertOrderedList"); recordText(el); }, "Numbered list"));
    tb.appendChild(cmdBtn("⌫ fmt", function () { document.execCommand("removeFormat"); recordText(el); }, "Clear selection formatting"));
    var rstB = mk("button", "el-tbtn", "↺"); rstB.type = "button"; rstB.title = "Reset to original";
    rstB.addEventListener("mousedown", function (e) { e.preventDefault(); });
    armReset(rstB, function () { resetElement(el, key); });
    tb.appendChild(rstB);
    refreshFmt(tb, el);
  }

  /* THE PICTURE ADDRESS PANEL, 17 August 2026.
     The override store has accepted a URL since it was written: content.mjs runs
     normalizeImageUrl() over whatever arrives and stores {src}. What was missing was a way to
     type one, so every picture on this site could only ever be an upload — 60 KB of base64 per
     photograph, in the database, sent on every read.

     THE RULES ARE NOT COPIED. window.BSS_IMG is app.js's own IMG_HOSTS, imageHostOk and
     normalizeImageUrl, named so this file can reach them; a third copy is the rule-3 defect
     this repo has already paid for three times. Without the host the panel says so and refuses
     rather than guessing — this file can run outside the intranet, where that global is absent.

     Same panel shape as linkRow() below it: .el-linkrow, .el-lbl, .el-linkurl, .el-dim,
     .el-err. No new CSS. */
  function imgUrlPanel(tb, img) {
    var existing = tb.querySelector(".el-imgpanel"); if (existing) { existing.remove(); return; }
    var RULES = window.BSS_IMG;
    var key = imgKeyOf(img);
    var panel = mk("div", "el-linkrow el-imgpanel");
    var lbl = mk("label", "el-lbl", "Picture address");
    var inp = mk("input", "el-linkurl"); inp.type = "text";
    inp.placeholder = "https://drive.google.com/file/d/…/view?usp=sharing";
    inp.id = "el-imgurl-" + Math.abs(hashStr(String(key)));
    lbl.setAttribute("for", inp.id);
    inp.value = (imgData(key) || {}).src || "";
    var res = mk("p", "el-dim");
    var msg = mk("p", "el-err"); msg.setAttribute("aria-live", "polite");
    /* WF265 item 183 — with no override the box used to open blank, hiding the address
       the shipped picture already uses. Show it, labelled as the built-in address. */
    if (!inp.value && img.src) {
      inp.value = img.src;
      res.textContent = "This is the built-in address the picture ships with.";
    }
    var go = cmdBtn("Use", function () { use(); }, "Point this picture at the address");
    function use() {
      var raw = String(inp.value || "").trim();
      msg.textContent = ""; res.textContent = "";
      if (!raw) { msg.textContent = "Paste an address first."; return; }
      if (!RULES) { msg.textContent = "The address rules are not loaded on this page."; return; }
      if (!/^https:\/\//i.test(raw)) {
        msg.textContent = "An address has to start with https://";
        return;
      }
      if (!RULES.ok(raw)) {
        msg.textContent = "That host is not allowed, so the site would drop it. Allowed: " +
          RULES.hosts.join(", ");
        return;
      }
      var url = RULES.normalize(raw, 1200);
      res.textContent = "Converted to " + url + " — loading…";
      /* A HANG IS NOT AN ERROR, and neither handler fires for one. An <img> whose host is
         unreachable simply never settles, so a probe with no clock waits forever and reports
         nothing — and a picture that hangs never triggers photo()'s fallback either, so the
         space stays empty rather than showing the file that ships with the site. Eight
         seconds, the same clock wireIgViewer() already carries for its iframe. */
      var settled = false;
      var giveUp = setTimeout(function () {
        if (settled) return; settled = true;
        res.textContent = "";
        msg.textContent = "No answer after 8 seconds. Nothing came back at all, which is a " +
          "hang rather than a refusal.";
      }, 8000);
      var probe = new Image();
      probe.onload = function () {
        if (settled) return; settled = true; clearTimeout(giveUp);
        /* WF265 item 184 — clear the <picture> sources and the srcset the way
           applyImage does, or the preview can keep showing the old picture while
           the message says the new one loaded. */
        var pic = img.closest("picture");
        if (pic) qa("source", pic).forEach(function (s) { s.remove(); });
        img.removeAttribute("srcset");
        img.src = url;
        var d = imgData(key) || {};
        state.data.images[key] = { src: url, alt: d.alt || img.alt || "" };
        markDirty();
        res.textContent = "Loaded, " + probe.naturalWidth + "\u00d7" + probe.naturalHeight +
          ". Save to keep it.";
      };
      probe.onerror = function () {
        if (settled) return; settled = true; clearTimeout(giveUp);
        res.textContent = "";
        msg.textContent = "That address did not load. Usually the file is not shared with " +
          "anyone who has the link.";
      };
      probe.src = url;
    }
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); use(); } });
    /* WF265 item 179 — the panel names its own way out. */
    var clsBtn2 = cmdBtn("Close", function () { panel.remove(); }, "Close this panel");
    panel.appendChild(lbl); panel.appendChild(inp); panel.appendChild(go); panel.appendChild(clsBtn2);
    panel.appendChild(res); panel.appendChild(msg);
    tb.appendChild(panel);
    inp.focus();
  }

  function buildImgToolbar(tb, img) {
    var key = imgKeyOf(img);
    /* NO UPLOAD BUTTON. Nicholas's ruling, 17 August 2026: a picture is changed by giving
       its address, not by pushing a file into the page. That keeps every photograph in one
       place a director can see and re-use, instead of a base64 copy welded into the site's
       stored overrides — which is the same reason the address route was built in the first
       place (see the note above pickImage about 60 KB of base64 per picture).
       pickImage() and storeImage() are deliberately LEFT IN PLACE: overrides uploaded before
       today still exist in stored data, and the Download-the-replaced-photos path in the
       Export menu is how they come back out. Nothing in the toolbar reaches them now. */
    tb.appendChild(cmdBtn("Address…", function () { imgUrlPanel(tb, img); },
                          "Point this picture at a web address"));
    tb.appendChild(textInputBtn("Alt", (imgData(key).alt || img.alt || ""), function (v) {
      var d = imgData(key); d.alt = v; img.alt = v; state.data.images[key] = d; markDirty();
    }, true));
    /* WF265 item 182 — start from the RENDERED width against its container (a picture
       sized by a stylesheet used to open at "100" whatever it showed, and the first
       drag jumped it) and print the percentage beside the slider as it moves. */
    var wrapEl = img.parentElement;
    var startPct = 100;
    if (wrapEl && wrapEl.getBoundingClientRect().width) {
      startPct = Math.max(25, Math.min(100, Math.round(img.getBoundingClientRect().width / wrapEl.getBoundingClientRect().width * 100)));
    }
    var widthOut = mk("span", "el-sizeread", startPct + "%");
    widthOut.title = "Current width";
    tb.appendChild(rangeInput(startPct, 25, 100, function (v) {
      widthOut.textContent = v + "%";
      setStyle(img, "width", v + "%"); setStyle(img, "height", "auto");
    }));
    tb.appendChild(widthOut);
    var imgRst = mk("button", "el-tbtn", "↺"); imgRst.type = "button"; imgRst.title = "Reset to original";
    imgRst.addEventListener("mousedown", function (e) { e.preventDefault(); });
    armReset(imgRst, function () {
      /* SDD IMAGES, 9 August 2026 — an override actually being removed, tracked BEFORE the
         delete so there is something to check: a Reset clicked on an image that already
         showed the built-in photo (no override present) removes nothing and names nothing. */
      if (hasKey(state.data.images, key) && state.imagesRemoved.indexOf(key) < 0) state.imagesRemoved.push(key);
      /* WF265 item 190 — dirty only when an override was actually present to remove. */
      var hadOverride = hasKey(state.data.images, key) || hasKey(state.data.styles, key);
      delete state.data.images[key]; delete state.data.styles[key];
      /* A shared edit key can have a different shipped picture on another route.
         Reset this element's declared default, retaining the legacy snapshot fallback. */
      var o = img.hasAttribute("data-edit-img-default-src")
        ? { src: img.getAttribute("data-edit-img-default-src"), alt: img.getAttribute("data-edit-img-default-alt") || "" }
        : state.orig.images[key];
      if (o) { img.src = o.src; img.alt = o.alt; }
      img.removeAttribute("style"); if (hadOverride) markDirty(); closeToolbar();
    });
    tb.appendChild(imgRst);
  }

  /* Anything that can execute rather than navigate. A destination is refused, not silently
     stripped — a link that quietly did nothing is worse than one that says no. */
  var UNSAFE_URL = /^\s*(javascript|vbscript|data)\s*:/i;
  /* AND IT IS TESTED ON WHAT THE BROWSER WILL SEE, not on what was typed — 16 September 2026.
     The URL parser REMOVES tab, newline and carriage return from anywhere in an address and
     strips leading C0 controls before it reads the scheme, so `java<TAB>script:alert(1)` and
     `<NUL>javascript:alert(1)` both parse as `javascript:` — measured in Chromium, where both
     ran on click — while `UNSAFE_URL` on the raw text matched neither. `\s` does not cover NUL
     and the tab is not at the front, which is the whole of the miss.

     THIS IS THE ONLY DENY-LIST ADDRESS TEST ON THE SITE and it is what applyLink() asks; every
     other one is an allow-list (`safeCardHref` in repo/assets/js/app.js, `safeHref` in
     netlify/lib/sanitize.mjs, `normalizeWebUrl` in netlify/lib/weburl.mjs) and none of those
     can be fooled this way, because an obfuscated scheme is simply not on their list. Kept as
     ONE predicate for all three call sites — the editor's input box, the Open-link button and
     applyLink, which is the sink that runs on every member's page at LOAD. */
  function unsafeUrl(v) {
    return UNSAFE_URL.test(String(v == null ? "" : v)
      .replace(/[\t\n\r]/g, "").replace(/^[\u0000-\u0020]+/, ""));
  }
  function resolveUrl(u) {
    try { return new URL(u, location.href).href; } catch (e) { return ""; }
  }
  /* The wording and the destination are two different things and now have two different
     fields. The panel shows where the link actually resolves to BEFORE anything is applied,
     because "#/module/hepl" and "#/module/help" look identical at a glance. */
  function linkRow(tb, el) {
    var existing = tb.querySelector(".el-linkpanel"); if (existing) { existing.remove(); return; }
    var key = keyOf(el);
    var a = anchorFor(el);
    var panel = mk("div", "el-linkrow el-linkpanel");
    var lbl = mk("label", "el-lbl", "Where this link goes");
    var inp = mk("input", "el-linkurl"); inp.type = "text";
    inp.placeholder = "https://…  or  #/module/help";
    inp.id = "el-linkurl-" + Math.abs(hashStr(String(key)));
    lbl.setAttribute("for", inp.id);
    inp.value = (state.data.links[key] != null) ? state.data.links[key] : (a ? a.getAttribute("href") || "" : "");
    var res = mk("p", "el-dim el-linkres");
    var msg = mk("p", "el-err el-linkmsg"); msg.setAttribute("aria-live", "polite");
    /* WF265 item 180 — with no anchor and no selection, Apply links the WHOLE element
       (the fallback branch below); the panel says so before it happens. */
    var wholeNote = null;
    if (!a && !hasSelectionIn(el)) wholeNote = mk("p", "el-dim", "No text is selected, so the whole block will become the link.");
    function check() {
      var v = inp.value.trim();
      if (!v) { res.textContent = ""; msg.textContent = ""; return false; }
      if (unsafeUrl(v)) { res.textContent = ""; msg.textContent = "That kind of address is not allowed."; return false; }
      msg.textContent = "";
      res.textContent = "Goes to: " + (resolveUrl(v) || v);
      /* WF265 item 181 — an internal #/ address whose first segment matches none of the
         routes the host knows is warned about in the panel, never refused: a new route
         is legitimate, a typo is commoner. */
      if (v.charAt(0) === "#" && v.charAt(1) === "/") {
        var seg = v.slice(2).split("/")[0].split("?")[0];
        var routes = null;
        try { routes = CFG.routesFn ? CFG.routesFn() : null; } catch (e) { routes = null; }
        if (routes && seg && routes.indexOf(seg) < 0) {
          msg.textContent = "No page on this site starts with #/" + seg + " \u2014 check the address. You can still apply it.";
        }
      }
      return true;
    }
    inp.addEventListener("input", check);
    function applyLinkFromPanel() {
      /* WF200-149 - an empty Apply said nothing at all; check() clears the
         note on empty because typing should not scold. The press names it. */
      if (!inp.value.trim()) { res.textContent = ""; msg.textContent = "Enter an address first."; inp.focus(); return; }
      if (!check()) return;
      var url = inp.value.trim();
      if (!url) { msg.textContent = "Type an address first."; return; }
      if (a) { state.data.links[key] = url; applyLink(key, url); markDirty(); }
      else if (hasSelectionIn(el)) { document.execCommand("createLink", false, url); recordText(el); }
      else {
        var r = document.createRange(); r.selectNodeContents(el);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        document.execCommand("createLink", false, url); recordText(el);
      }
      panel.remove();
      /* WF265 item 178 — focus was on the removed Apply button and fell to the page
         body; the edit finishes where it started. */
      try { el.focus(); } catch (e) {}
    }
    var go = mk("button", null, "Apply"); go.type = "button";
    go.addEventListener("click", applyLinkFromPanel);
    /* WF265 item 177 — Enter applies the link, matching the picture-address panel. */
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); applyLinkFromPanel(); } });
    /* WF265 item 176 — a link can be removed on its own, without Resetting the whole
       element: only the link override (or a link made inside the wording) goes. */
    var remBtn = null;
    if (a) {
      remBtn = mk("button", null, "Remove link"); remBtn.type = "button";
      remBtn.addEventListener("click", function () {
        if (state.data.links[key] != null) {
          delete state.data.links[key];
          markDirty();
          toast("Link override removed. The built-in address, if there was one, returns on the next load.");
        } else if (a !== el && el.contains(a)) {
          var r2 = document.createRange(); r2.selectNodeContents(a);
          var s2 = window.getSelection(); s2.removeAllRanges(); s2.addRange(r2);
          document.execCommand("unlink", false, null); recordText(el);
        } else {
          toast("This link is built into the page and cannot be removed here.");
          return;
        }
        panel.remove();
        try { el.focus(); } catch (e) {}
      });
    }
    /* WF265 item 179 — the panel names its own way out. */
    var clsBtn = mk("button", null, "Close"); clsBtn.type = "button";
    clsBtn.addEventListener("click", function () { panel.remove(); try { el.focus(); } catch (e) {} });
    var open = mk("button", "el-openlink", "Open link"); open.type = "button";
    open.setAttribute("data-el-openlink", "1");
    open.title = "Follow this link (a double-click on the link does the same)";
    open.addEventListener("click", function () {
      if (!check()) return;
      var url = inp.value.trim();
      if (url.charAt(0) === "#") location.hash = url;
      else window.open(resolveUrl(url), "_blank", "noopener");
    });
    var row = mk("div", "el-linkrow");
    row.appendChild(inp); row.appendChild(go); row.appendChild(open);
    if (remBtn) row.appendChild(remBtn);
    row.appendChild(clsBtn);
    panel.appendChild(lbl); panel.appendChild(row);
    if (wholeNote) panel.appendChild(wholeNote);
    panel.appendChild(res); panel.appendChild(msg);
    tb.appendChild(panel);
    check(); inp.focus(); inp.select();
  }
  function hashStr(s) { var h = 0, i; for (i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return h; }

  function stepSize(el, dir) {
    var steps = (TOKENS && TOKENS.sizeSteps) || [12, 13, 14, 15, 17, 19, 22, 26, 32, 40, 52, 64];
    var cur = px(getComputedStyle(el).fontSize), best = 0, bd = 1e9;
    steps.forEach(function (s, i) { var d = Math.abs(s - cur); if (d < bd) { bd = d; best = i; } });
    var next = steps[Math.max(0, Math.min(steps.length - 1, best + dir))];
    setStyle(el, "font-size", next + "px");
  }
  function setStyle(el, prop, v) {
    var key = keyOf(el) || el.getAttribute("data-block") || imgKeyOf(el);
    if (!key) return;
    /* WF265 item 170 — style changes write state.data.styles, which the browser's undo
       stack never sees, so the toolbar keeps its own per-element history and its Undo
       steps through them in order. */
    var prevMap = state.data.styles[key];
    var prevVal = (prevMap && typeof prevMap === "object" && !Array.isArray(prevMap)) ? prevMap[prop] : undefined;
    (state.styleHist[key] = state.styleHist[key] || []).push({ prop: prop, prev: prevVal });
    el.style.setProperty(prop, v);
    /* DATA-001, 29 August 2026 — WHAT IS THERE MIGHT NOT BE A MAP. This was
       `state.data.styles[key] || {}`, and until 28 August every style the site
       stored was the eight characters `[object Object]`; three rows in the live
       database still are. This file is "use strict", so `m[prop] = v` over a
       string threw `TypeError: Cannot create property 'color' on string
       '[object Object]'` — uncaught, so markDirty() below never ran. The colour
       showed until the next render and then reverted, and the super admin who
       clicked was told nothing.
       The server and the demo now both replace a non-map style with an empty one
       before it is ever sent (styleMapsOnly in netlify/actions/content.mjs), so
       this is the second lock: a browser holding a page loaded before that fix
       has the old value in memory and must not throw on it either.
       Array.isArray, because `typeof [] === "object"` and an array has no
       business being a style map. */
    var cur = state.data.styles[key];
    var m = (cur !== null && typeof cur === "object" && !Array.isArray(cur)) ? cur : {};
    m[prop] = v; state.data.styles[key] = m;
    markDirty();
  }
  function undoStyle(el) {
    var key = keyOf(el) || el.getAttribute("data-block") || imgKeyOf(el);
    var hist = key && state.styleHist[key];
    if (!hist || !hist.length) { toast("No style change to undo on this element."); return; }
    var last = hist.pop();
    var m = state.data.styles[key];
    if (m && typeof m === "object" && !Array.isArray(m)) {
      if (last.prev == null) { delete m[last.prop]; el.style.removeProperty(last.prop); }
      else { m[last.prop] = last.prev; el.style.setProperty(last.prop, last.prev); }
      if (!Object.keys(m).length) delete state.data.styles[key];
    } else if (last.prev == null) {
      el.style.removeProperty(last.prop);
    } else {
      el.style.setProperty(last.prop, last.prev);
    }
    markDirty();
  }
  function recordText(el) { var k = keyOf(el); noteCtx(k, null); saveCtx(); state.data.text[k] = semanticHtml(el); markDirty(); }
  function resetElementOne(el, key) {
    /* WF265 item 190 — Reset on an element carrying no override changes nothing, so
       it must not mark the page dirty or arm the leave prompt. */
    var had = hasKey(state.data.text, key) || hasKey(state.data.styles, key) || hasKey(state.data.links, key);
    delete state.data.text[key]; delete state.data.styles[key]; delete state.data.links[key];
    if (state.orig.text[key] != null) el.innerHTML = state.orig.text[key];
    el.removeAttribute("style");
    if (had) markDirty(); closeToolbar();
  }
  function resetElement(el) {
    /* Upstream passed no key here, so the deletes hit state.data.text[undefined] and the
       override survived a Reset. Every call now carries the key. */
    var k = keyOf(el);
    resetElementOne(el, k);
    findAllText(k).forEach(function (o) { if (o !== el) resetElementOne(o, k); });
  }
  function hasSelectionIn(el) {
    var s = window.getSelection();
    return s && !s.isCollapsed && el.contains(s.anchorNode);
  }

  /* ====================== IMAGES + ICONS ====================== */

  function pickImage(img) {
    /* The host can supply its own picker — the intranet's offers a crop step and
       compresses until the result fits its storage budget, so an upload never
       dead-ends on "too large". */
    if (CFG.pickImageFn) { CFG.pickImageFn(img, function (dataUrl) { if (dataUrl) storeImage(img, dataUrl); }); return; }
    filePick("image/*", function (file) {
      resizeToDataUrl(file, CFG.maxImgWidth, function (dataUrl) { storeImage(img, dataUrl); });
    });
  }
  function storeImage(img, dataUrl) {
    (function () {
        img.src = dataUrl;
        var key = imgKeyOf(img);
        if (CFG.workerUrl) {
          var path = "images/" + key.replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".jpg";
          state.data.images[key] = { path: path, dataB64: dataUrl.split(",")[1], alt: img.alt || "" };
        } else {
          state.data.images[key] = { src: dataUrl, alt: img.alt || "" };
        }
        markDirty();
    })();
  }

  function iconPanel(slot) {
    var key = slot.getAttribute("data-edit-icon");
    overlay(function (box, close) {
      box.innerHTML = '<p class="el-h">Choose an icon</p>' +
        '<input type="text" class="el-iconfind" placeholder="Find an icon" aria-label="Find an icon">' +
        '<div class="el-icongrid"></div><p class="el-dim el-iconnone" style="display:none">No icons match.</p>' +
        '<div class="el-iconrow"><button type="button" class="el-primary" id="el-icup">Upload SVG/PNG…</button>' +
        '<button type="button" id="el-icreset">Reset</button></div>';
      var grid = box.querySelector(".el-icongrid");
      /* WF265 item 187 — each icon is named in words under its glyph, and the icon the
         slot currently shows is marked, instead of a hover title and guesswork. */
      var curIcon = state.data.icons[key] != null ? sanitizeSvg(state.data.icons[key]) : semanticHtml(slot);
      each(ICONS, function (name, svg) {
        var b = mk("button", "el-icbtn"); b.type = "button"; b.title = name;
        b.setAttribute("data-icon-name", name);
        b.innerHTML = sanitizeSvg(svg) + '<span class="el-icname">' + esc(name) + "</span>";
        if (sanitizeSvg(svg) === curIcon) b.setAttribute("aria-pressed", "true");
        b.addEventListener("click", function () { setIcon(slot, key, svg); close(); });
        grid.appendChild(b);
      });
      /* WF265 item 188 - the override an earlier press this session replaced stays
         reachable until the next save: one press puts it back. */
      if (state.iconPrev[key]) {
        var backBtn = mk("button", "el-mini", "Back to the icon you replaced"); backBtn.type = "button";
        backBtn.addEventListener("click", function () {
          var prevSvg = state.iconPrev[key]; delete state.iconPrev[key];
          setIcon(slot, key, prevSvg); close();
        });
        box.querySelector(".el-iconrow").appendChild(backBtn);
      }
      /* WF200-110 - the grid is every bundled icon at once; the find box
         narrows it by name as you type, the way the Fields search filters. */
      var iconFind = box.querySelector(".el-iconfind");
      if (iconFind) iconFind.addEventListener("input", function () {
        var needle = iconFind.value.trim().toLowerCase(), shown = 0;
        qa(".el-icbtn", grid).forEach(function (b) {
          var hit = !needle || (b.getAttribute("data-icon-name") || "").toLowerCase().indexOf(needle) > -1;
          b.style.display = hit ? "" : "none";
          if (hit) shown++;
        });
        var none = box.querySelector(".el-iconnone");
        if (none) none.style.display = shown ? "none" : "";
      });
      if (!Object.keys(ICONS).length) grid.innerHTML = '<p class="el-dim">No bundled icon set on this page — upload instead.</p>';
      box.querySelector("#el-icup").addEventListener("click", function () {
        filePick(".svg,image/svg+xml,image/png", function (file) {
          if (/svg/.test(file.type) || /\.svg$/i.test(file.name)) {
            var rd = new FileReader();
            rd.onload = function () { setIcon(slot, key, String(rd.result)); close(); };
            rd.readAsText(file);
          } else {
            resizeToDataUrl(file, 128, function (dataUrl) {
              setIcon(slot, key, '<img src="' + dataUrl + '" alt="" style="width:1em;height:1em;vertical-align:-0.125em">');
              close();
            });
          }
        });
      });
      armReset(box.querySelector("#el-icreset"), function () {
        /* WF265 item 190 — dirty only when an override was actually present to remove. */
        var had = hasKey(state.data.icons, key);
        delete state.data.icons[key];
        if (state.orig.icons[key] != null) slot.innerHTML = state.orig.icons[key];
        if (had) markDirty(); close();
      });
    }, { icon: "i-grid" });
  }
  function setIcon(slot, key, svg) {
    var clean = sanitizeSvg(svg);
    /* WF265 item 188 — keep the override being replaced for the panel's "Back to the
       icon you replaced"; the built-in original is Reset's job, so only a stored
       override is kept. */
    if (state.data.icons[key] != null && state.data.icons[key] !== clean) state.iconPrev[key] = state.data.icons[key];
    slot.innerHTML = clean;
    state.data.icons[key] = clean;
    markDirty();
  }

  /* ====================== BLOCK OPERATIONS ====================== */

  function onHoverBlock(e) {
    if (!state.editing) return;
    var block = e.target.closest && e.target.closest(BLOCK_SEL);
    if (!block) return;
    drawChips(block);
  }
  /* WF200-94 — the block chips were hover-only, so a keyboard editor tabbing
     through a block never met them, and touch has no hover to raise them.
     Focus landing inside a block draws the same chips for that block; they
     stay while focus moves between the block and the chips themselves. */
  function onFocusBlock(e) {
    if (!state.editing) return;
    if (e.target.closest && e.target.closest(".el-chips")) return;
    var block = e.target.closest && e.target.closest(BLOCK_SEL);
    if (!block) return;
    drawChips(block);
  }
  function drawChips(block) {
    if (state.chipsEl && state.chipsEl._for === block) return;
    if (state.chipsEl) { state.chipsEl.remove(); state.chipsEl = null; }
    var chips = mk("div", "el-ui el-chips");
    chips._for = block;
    var id = block.getAttribute("data-block");
    var isClone = id.indexOf("~") > -1;
    /* WF265 item 191 — an arrow that cannot move is disabled and labelled, instead of
       a press that silently does nothing; ⤒/⤓ jump across a long list. */
    var upBtn = chipBtn("↑", prevBlock(block) ? "Move up" : "Already first", function () { moveBlock(block, -1); });
    if (!prevBlock(block)) { upBtn.disabled = true; upBtn.setAttribute("aria-disabled", "true"); }
    chips.appendChild(upBtn);
    var dnBtn = chipBtn("↓", nextBlock(block) ? "Move down" : "Already last", function () { moveBlock(block, +1); });
    if (!nextBlock(block)) { dnBtn.disabled = true; dnBtn.setAttribute("aria-disabled", "true"); }
    chips.appendChild(dnBtn);
    chips.appendChild(chipBtn("⤒", "Move to top", function () { moveBlockTo(block, false); }));
    chips.appendChild(chipBtn("⤓", "Move to bottom", function () { moveBlockTo(block, true); }));
    chips.appendChild(chipBtn("⧉", "Duplicate", function () { duplicateBlock(block); }));
    if (block.getAttribute("data-edit-hidden")) chips.appendChild(chipBtn("👁", "Show again", function () { unhideBlock(id); }));
    else if (isClone) {
      /* WF265 item 194 — the editor's most destructive block action arms on the first
         press ("Remove this copy?"), like Discard, instead of deleting on one click.
         The confirmation step itself is kept, only armed. */
      var rmBtn = chipBtn("✕", "Remove this copy", function () {
        if (!rmBtn._armed) {
          rmBtn._armed = true; rmBtn.textContent = "Remove this copy?"; rmBtn.classList.add("el-danger");
          setTimeout(function () { rmBtn._armed = false; rmBtn.textContent = "✕"; rmBtn.classList.remove("el-danger"); }, 4000);
          return;
        }
        removeClone(id, block);
      });
      chips.appendChild(rmBtn);
    }
    else chips.appendChild(chipBtn("🚫", "Hide (restorable)", function () { hideBlock(id, block); }));
    document.body.appendChild(chips);
    // Inside the block's top-right corner — the mouse path from anywhere in
    // the block to the chips never crosses a neighboring block (which would
    // swap the chips out from under the cursor).
    var r = block.getBoundingClientRect();
    chips.style.top = (window.scrollY + r.top + 6) + "px";
    chips.style.left = (window.scrollX + Math.max(8, r.right - chips.offsetWidth - 6)) + "px";
    state.chipsEl = chips;
  }

  function listOf(block) { return block.closest(LIST_SEL) || block.parentElement; }
  function listKeyOf(list) { return list.getAttribute("data-block-list") || null; }

  function prevBlock(block) { var s = block.previousElementSibling; while (s && !s.matches(BLOCK_SEL)) s = s.previousElementSibling; return s; }
  function nextBlock(block) { var s = block.nextElementSibling; while (s && !s.matches(BLOCK_SEL)) s = s.nextElementSibling; return s; }
  function moveBlock(block, dir) {
    var list = listOf(block);
    /* WF265 item 192 — the list key is checked BEFORE the move: an order the site
       cannot save must not be shown on screen as if it had been kept. */
    if (!listKeyOf(list)) { toast("This container has no data-block-list key — order can't be saved."); return; }
    var sib = dir < 0 ? prevBlock(block) : nextBlock(block);
    if (!sib) return;
    dir < 0 ? list.insertBefore(block, sib) : list.insertBefore(sib, block);
    recordOrder(list);
    refreshChips(block);
  }
  function moveBlockTo(block, toEnd) {
    var list = listOf(block);
    if (!listKeyOf(list)) { toast("This container has no data-block-list key — order can't be saved."); return; }
    var blocks = qa(BLOCK_SEL, list).filter(function (b) { return b.parentElement === list; });
    if (!blocks.length) return;
    var target = toEnd ? blocks[blocks.length - 1] : blocks[0];
    if (target === block) return;
    if (toEnd) list.insertBefore(block, target.nextSibling); else list.insertBefore(block, target);
    recordOrder(list);
    refreshChips(block);
  }
  function recordOrder(list) {
    var lk = listKeyOf(list);
    if (!lk) { toast("This container has no data-block-list key — order can't be saved."); return; }
    state.data.blocks.order[lk] = qa(BLOCK_SEL, list).filter(function (b) { return b.parentElement === list; })
      .map(function (b) { return b.getAttribute("data-block"); });
    markDirty();
  }
  function duplicateBlock(block) {
    // `of` is the block actually duplicated (may itself be a clone); the
    // suffix counter is GLOBAL so every clone's "~n" is unique — child keys
    // can be attributed to exactly one clone.
    var of = block.getAttribute("data-block");
    var n = ++state.data.blocks.nseq;
    var sfx = "~" + n, id = of + sfx;
    var copy = semanticClone(block);
    rekey(copy, sfx);
    copy.setAttribute("data-block", id);
    copy.removeAttribute("data-edit-hidden");
    block.parentNode.insertBefore(copy, block.nextSibling);
    state.data.blocks.clones.push({ of: of, id: id });
    // Persist the copy verbatim: text as innerHTML; carry over the source's
    // image/icon/style/link overrides onto the suffixed keys.
    qa(TEXT_SEL, copy).concat(copy.matches(TEXT_SEL) ? [copy] : []).forEach(function (el) { state.data.text[keyOf(el)] = semanticHtml(el); });
    ["images", "icons", "styles", "links"].forEach(function (mapName) {
      var map = state.data[mapName];
      Object.keys(map).forEach(function (srcKey) {
        // does this key live inside the duplicated block?
        var inCopy = qa("[data-edit-img],[data-cms-img],[data-edit-icon],[data-edit],[data-cms],[data-block]", copy)
          .concat([copy]).some(function (el) {
            return (keyOf(el) || imgKeyOf(el) || el.getAttribute("data-edit-icon") || el.getAttribute("data-block")) === srcKey + sfx;
          });
        if (inCopy) map[srcKey + sfx] = JSON.parse(JSON.stringify(map[srcKey]));
      });
    });
    wireBlock(copy);
    recordOrder(listOf(copy));
    markDirty();
    copy.scrollIntoView({ block: "center" });
    /* WF265 item 193 — take the editor to the copy: focus its first editable and open
       its toolbar (the hidden-text finder's revealAndArm pattern), so duplicate-then-edit
       is one continuous act instead of hunting for which twin is new. */
    var firstEd = copy.matches(TEXT_SEL) ? copy : q(TEXT_SEL, copy);
    if (firstEd) { try { firstEd.focus(); } catch (e) {} showToolbar(firstEd, "text"); }
  }
  function wireBlock(root) {
    qa(TEXT_SEL, root).concat(root.matches && root.matches(TEXT_SEL) ? [root] : []).forEach(function (el) {
      el.setAttribute("contenteditable", "true");
      el.setAttribute("data-el-armed", "1");
      armText(el);
    });
    qa(IMG_SEL, root).forEach(function (el) { el.addEventListener("click", onClickImg); });
    qa(ICON_SEL, root).forEach(function (el) { el.addEventListener("click", onClickIcon); });
  }
  function hideBlock(id, block) {
    if (state.data.blocks.hidden.indexOf(id) < 0) state.data.blocks.hidden.push(id);
    block.setAttribute("data-edit-hidden", "1");
    markDirty(); refreshChips(block);
  }
  function unhideBlock(id) {
    state.data.blocks.hidden = state.data.blocks.hidden.filter(function (x) { return x !== id; });
    var el = findBlock(id); if (el) { el.removeAttribute("data-edit-hidden"); refreshChips(el); }
    markDirty();
  }
  function removeClone(id, block) {
    var sfx = id.slice(id.lastIndexOf("~")); // globally unique per clone
    state.data.blocks.clones = state.data.blocks.clones.filter(function (c) { return c.id !== id; });
    ["text", "links", "images", "icons", "styles"].forEach(function (k) {
      Object.keys(state.data[k]).forEach(function (key) {
        if (key.slice(-sfx.length) !== sfx) return;
        /* SDD IMAGES, 9 August 2026 — the clone's own override images go with it; name each
           one so the save that follows deletes its stored row instead of leaving it orphaned
           under a key nothing on the page can reach any more. */
        if (k === "images" && state.imagesRemoved.indexOf(key) < 0) state.imagesRemoved.push(key);
        delete state.data[k][key];
      });
    });
    var list = listOf(block);
    block.remove();
    if (state.chipsEl) { state.chipsEl.remove(); state.chipsEl = null; }
    recordOrder(list);
    markDirty();
  }
  function refreshChips(block) {
    if (state.chipsEl) { state.chipsEl.remove(); state.chipsEl = null; }
    onHoverBlock({ target: block });
  }

  /* Two-step Reset (WF265-200): the first press arms, a second within 4 seconds runs;
     the arm drops away on the same clock the editor's other two-step controls use. */
  function armReset(btn, fn) {
    var armed = false, t = null, orig = btn.textContent;
    btn.addEventListener("click", function () {
      if (!armed) {
        armed = true; btn.textContent = "Reset this one?"; btn.classList.add("el-danger");
        clearTimeout(t);
        t = setTimeout(function () { armed = false; btn.textContent = orig; btn.classList.remove("el-danger"); }, 4000);
        return;
      }
      clearTimeout(t); armed = false; btn.textContent = orig; btn.classList.remove("el-danger");
      fn();
    });
  }

  /* ====================== THEME PANEL ====================== */

  function themePanel() {
    overlay(function (box, close) {
      box.innerHTML = '<p class="el-h">Theme — site-wide colors</p><div class="el-themerows"></div>' +
        '<p class="el-dim">Changes apply everywhere this token is used.</p>';
      var rows = box.querySelector(".el-themerows");
      var tokens = (TOKENS && TOKENS.colors) || [];
      if (!tokens.length) { rows.innerHTML = '<p class="el-dim">No token manifest on this page (window.EDIT_TOKENS). Add one at build time to enable theme editing.</p>'; return; }
      tokens.forEach(function (t) {
        if (!t.var) return;
        var row = mk("div", "el-themerow");
        var cur = state.data.theme[t.var] || getComputedStyle(document.documentElement).getPropertyValue(t.var).trim() || t.value || "#000000";
        row.innerHTML = '<span class="el-dot" style="background:' + esc(cur) + '"></span>' +
          '<span class="el-tname">' + esc(t.name || t.var) + '</span>' +
          '<code class="el-thex">' + esc(cur) + "</code>";
        var dot = row.querySelector(".el-dot"), hex = row.querySelector(".el-thex");
        var inp = mk("input"); inp.type = "color"; try { inp.value = toHex(cur); } catch (e) {}
        inp.addEventListener("input", function () {
          state.data.theme[t.var] = inp.value;
          document.documentElement.style.setProperty(t.var, inp.value);
          dot.style.background = inp.value; hex.textContent = inp.value;
          markDirty();
        });
        var rst = mk("button", "el-mini", "↺"); rst.type = "button"; rst.title = "Reset";
        armReset(rst, function () {
          /* WF265 item 190 — dirty only when an override was actually present. */
          var had = hasKey(state.data.theme, t.var);
          delete state.data.theme[t.var];
          document.documentElement.style.removeProperty(t.var);
          inp.value = toHex(getComputedStyle(document.documentElement).getPropertyValue(t.var).trim() || t.value || "#000000");
          dot.style.background = inp.value; hex.textContent = inp.value;
          if (had) markDirty();
        });
        row.appendChild(inp); row.appendChild(rst); rows.appendChild(row);
      });
      /* WF265 item 195 — one "Reset all colours" for the whole panel (HEAD implementation kept: bigBtn armed through armReset, panel reopens refreshed); item 190 — dirty only when a colour override was actually present. */
      var allRst = bigBtn("Reset all colours", function () {});
      armReset(allRst, function () {
        var hadAny = Object.keys(state.data.theme).length > 0;
        Object.keys(state.data.theme).forEach(function (v) {
          delete state.data.theme[v];
          document.documentElement.style.removeProperty(v);
        });
        if (hadAny) markDirty(); close(); themePanel();
      });
      box.appendChild(allRst);
    }, { icon: "i-sliders" });
  }

  /* ====================== SAVE BAR + TIERS ====================== */

  /* THE BAR, SIMPLIFIED — his brief of 4 October 2026, 00:31 (AD4OCT-11). Ten controls sat at
     one level. Up front now: what state the edits are in, the navigation lock (AD4OCT-10), Save
     and Done. Theme, hidden blocks, hidden text and Advanced go under View; export and import
     under More. Discard stands apart at the end, in the danger style, still two presses. No
     bare count on the bar: the hidden-text count lives inside the View menu, as a sentence.
     Search all text (EDIT-SEARCH, 10 October 2026) sits beside Hidden text: one finds what this page
     hides, the other finds words on every page. Since 11 October it opens a page of its own, Admin ›
     Search All Text, which the host opens (CFG.searchFn) and nothing downloads until then. */
  function saveBar() {
    var b = mk("div", "el-ui el-bar");
    b.setAttribute("role", "toolbar");
    b.setAttribute("aria-label", "Editing");
    b.innerHTML = '<span class="el-barlabel">Editing</span>' +
      '<span class="el-savestate" role="status" aria-live="polite" data-state="clean">No changes yet</span>';
    b.appendChild(navLockSwitch());
    if (typeof CFG.notesFn === "function") {
      /* Notes and Copy notes stand on ONE line, in one group the bar's wrapping cannot
         split apart (Nicholas, 15 November 2026), and Copy notes is an icon alone: the
         sprite's i-copy, copied path-for-path as this file copies its glyphs, because
         it cannot reach the sprite. "Copy notes" survives whole as the button's title
         and accessible name; the count rides the name, as it rode the label. */
      var nctl = mk("span", "el-notesctl");
      nctl.appendChild(notesSwitch());
      notesCopyBtn = barBtn("", function () { notesCopyAll(); }, "el-copybtn");
      notesCopyBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
        '<rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
      notesCopyBtn.title = "Copy notes";
      notesCopyBtn.setAttribute("aria-label", "Copy notes");
      notesCopyBtn.style.display = "none";
      nctl.appendChild(notesCopyBtn);
      b.appendChild(nctl);
      notesCountBtn = barBtn("0 cleared", function () { notesOpenList(); });
      notesCountBtn.style.display = "none";
      b.appendChild(notesCountBtn);
    }
    var adv = barBtn("Advanced formatting: " + (state.advanced ? "on" : "off"), function () {
      state.advanced = !state.advanced;
      try { localStorage.setItem("el-advanced", state.advanced ? "1" : "0"); } catch (e) {}
      adv.textContent = "Advanced formatting: " + (state.advanced ? "on" : "off");
      var wasEl = state.curEl, wasKind = wasEl && wasEl.tagName === "IMG" ? "img" : "text";
      closeToolbar();
      if (wasEl && wasEl.isConnected) showToolbar(wasEl, wasKind);
      toast(state.advanced ? "Advanced formatting unlocked — free colors, sizes, fonts." : "Back to brand-safe controls.");
    }, "el-menuitem");
    hiddenTextBtn = barBtn("Hidden text on this page", hiddenTextPanel, "el-menuitem");
    var view = [barBtn("Theme", themePanel, "el-menuitem"), barBtn("Hidden blocks", hiddenPanel, "el-menuitem"), hiddenTextBtn];
    if (typeof CFG.searchFn === "function") view.push(barBtn("Search all text", function () { CFG.searchFn(); }, "el-menuitem"));
    view.push(adv);
    b.appendChild(barMenu("View", view));
    b.appendChild(barMenu("More", [barBtn("Export or import edits", function () { exportMenu(b); }, "el-menuitem")]));
    if (CFG.workerUrl || CFG.saveFn) {
      var sv = barBtn(CFG.saveFn ? "Save for everyone" : "Publish", publish, "el-primary");
      sv.setAttribute("data-short", "Save");
      b.appendChild(sv);
    }
    b.appendChild(barBtn("Done", exitEditMode));
    b.appendChild(mk("span", "el-barsep"));
    /* two-step rather than a native confirm: a modal dialog blocks the page (and any
       automation). */
    var armed = false, disT = null;
    var dis = barBtn("Discard", function () {
      if (!armed) {
        armed = true; var dn = changesSummary().total; dis.textContent = "Discard everything? — " + dn + (dn === 1 ? " change" : " changes"); dis.classList.add("el-danger");
        clearTimeout(disT);
        disT = setTimeout(function () { armed = false; dis.textContent = "Discard"; dis.classList.remove("el-danger"); }, 4000);
        toast("Click again to throw away every edit in this browser.");
        return;
      }
      try { dropDraft(); } catch (e) {}
      if (CFG.loadFn) { CFG.loadFn(function (d) { state.data = emptyData(); state.imagesRemoved = []; if (d) { mergeData(d); syncBase(d); } exitEditMode(); }); }
      else location.reload();
    }, "el-discard");
    b.appendChild(dis);
    chromeHost().appendChild(b);
    refreshHiddenText();
    measureBar(b);
  }

  /* A MENU ON THE BAR: a button that opens a short list of the bar's less frequent controls. It
     opens away from the edge the bar sits on, closes on Escape, on a choice and on a click
     elsewhere, and gives focus back to its button. */
  function barMenu(label, items) {
    var btn = barBtn(label + " \u25BE", function () { open ? shut() : show(); });
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    var menu = null, open = false;
    function onAway(e) { if (menu && !menu.contains(e.target) && e.target !== btn) shut(); }
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut(); btn.focus(); } }
    function show() {
      menu = mk("div", "el-ui el-menu");
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", label);
      items.forEach(function (it) {
        it.setAttribute("role", "menuitem");
        if (!it.__elMenu) { it.__elMenu = true; it.addEventListener("click", function () { shut(); }); }
        menu.appendChild(it);
      });
      chromeHost().appendChild(menu);
      var r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth;
      menu.style.left = Math.max(8, Math.min(r.left, vw - menu.offsetWidth - 8)) + "px";
      if (r.top > window.innerHeight / 2) menu.style.top = Math.max(8, r.top - menu.offsetHeight - 6) + "px";
      else menu.style.top = (r.bottom + 6) + "px";
      open = true; btn.setAttribute("aria-expanded", "true");
      refreshHiddenText();
      document.addEventListener("click", onAway, true);
      document.addEventListener("keydown", onKey, true);
      var first = menu.querySelector("button"); if (first) first.focus();
    }
    function shut() {
      /* WF265-157: choosing an item removes the menu that holds focus; give it
         back to the menu's button, as the Escape path already does. */
      var heldFocus = !!(menu && menu.contains(document.activeElement));
      if (menu) { menu.remove(); menu = null; }
      if (heldFocus) btn.focus();
      open = false; btn.setAttribute("aria-expanded", "false");
      document.removeEventListener("click", onAway, true);
      document.removeEventListener("keydown", onKey, true);
    }
    return btn;
  }

  /* ALLOW NAVIGATION WHILE EDITING — his brief of 4 October 2026, 00:31 (AD4OCT-10). Off by
     default: a link or a button that carries editable words is selected for editing instead of
     acting, and any other link stays where it is. On: links and buttons work as normal and the
     edits made so far stay. It is a per-browser convenience, kept in localStorage; when storage
     is unavailable it simply starts off. Leaving a page with unsaved edits still asks, as before. */
  var NAV_KEY = "el-allow-nav";
  function navAllowed() { try { return localStorage.getItem(NAV_KEY) === "1"; } catch (e) { return false; } }
  function navLockSwitch() {
    var lab = mk("label", "el-navlock");
    var box = document.createElement("input");
    box.type = "checkbox"; box.setAttribute("role", "switch");
    box.checked = navAllowed();
    box.setAttribute("aria-checked", String(box.checked));
    box.addEventListener("change", function () {
      try { localStorage.setItem(NAV_KEY, box.checked ? "1" : "0"); } catch (e) {}
      box.setAttribute("aria-checked", String(box.checked));
      state.navAllowed = box.checked;
      toast(box.checked ? "Links and buttons work as normal. Your edits stay." : "Links and buttons are selected for editing instead of opening.");
    });
    state.navAllowed = box.checked;
    lab.appendChild(box);
    /* the full words for a screen reader and a wide bar; the short ones only where the bar is narrow */
    lab.appendChild(mk("span", "el-long", "Allow navigation while editing"));
    lab.setAttribute("data-short", "Allow navigation");
    return lab;
  }

  /* ============================ NOTES MODE ============================
     15 November 2026 — built to NOTES-MODE-SPEC-2026-11-15.md §3.1/§5/§6/§7, with Nicholas's
     seven rulings of the same day. A second switch in the bar, beside the navigation lock.
     While it is on, a click anywhere on the page is taken by Notes mode before it can select
     a word or follow a link: the click resolves its anchor, a numbered pin drops at the
     click point inside the anchor's box, and the note editor opens. Pins are drawn ON the
     anchor element, so they follow it through reflow and re-renders; rescan() re-draws them
     after every route render.

     THE ANCHOR IS LAYERED, strongest first (spec §2.2): the editor's own edit key on the
     nearest stamped ancestor (data-edit / data-cms / data-edit-img / data-cms-img /
     data-edit-icon / data-block-list), a CSS selector path as the way back, and the click
     point as fractions of the anchor's box. A click that lands on nothing stamped anchors
     to the nearest block, or to the nearest block-level element above the click.

     THE FINGERPRINT (ruling 7, broadened past the spec's §2.3) covers the anchored
     element's NORMALISED TEXT, its LINK DESTINATIONS (its own href, every descendant
     link's in document order, and the enclosing link's when the element is a link's
     text), its IMAGES (src + alt, its own and descendants'), and its
     STYLING-RELEVANT STATE: the class attribute (this file's own el-notehost marker
     stripped), the inline style attribute, and a fixed set of computed properties (colour,
     background, font family/size/weight/style, alignment, text decoration). A fix that
     changes only styling, a link's destination, or an image therefore clears the note
     exactly as a wording fix does. The digest is the site's own ovDigest algorithm
     (FNV/murmur pair, 16 hex characters), recomputed here because app.js keeps its copy
     inside its own closure. Pins are stripped from the cloned element before its text is
     read, so a pin's own number is never part of what it pins to.

     THE CLEARING (spec §6, ruling 1): once per route, when the page is drawn with Notes
     on, every open note for THIS page is checked. A fingerprint that no longer matches
     marks the note cleared on the server — the pin leaves the page, the bar shows
     "{n} cleared", and the note leaves Copy notes but is NOT deleted. An anchor that no
     longer resolves proves nothing (the page may have been restructured), so the note
     stays open and stands in the list's "Not on this page" group. Nothing here runs
     outside edit mode, and edit mode is a super admin's alone (AUTH-003): no toggle, no
     pin and no note text ever reaches a signed-out or non-editor page. */

  var NOTES_KEY = "el-notes";
  var notes = { on: false, loaded: false, busy: false, version: 0, items: [], copied: {},
                popEl: null, listEl: null, draft: null, draftPin: null, checkedRoute: null,
                listLoading: false };
  var notesCopyBtn = null, notesCountBtn = null;
  var NOTE_ANCHOR_SEL = TEXT_SEL + "," + IMG_SEL + "," + ICON_SEL + "," + LIST_SEL;
  var NOTE_STYLE_PROPS = ["color", "background-color", "font-family", "font-size",
                          "font-weight", "font-style", "text-align", "text-decoration-line"];

  function notesPref() { try { return localStorage.getItem(NOTES_KEY) === "1"; } catch (e) { return false; } }
  function notesSetPref(on) { try { localStorage.setItem(NOTES_KEY, on ? "1" : "0"); } catch (e) {} }

  function notesSwitch() {
    var lab = mk("label", "el-navlock");
    var box = document.createElement("input");
    box.type = "checkbox"; box.setAttribute("role", "switch");
    box.checked = notesPref();
    box.setAttribute("aria-checked", String(box.checked));
    box.addEventListener("change", function () {
      box.setAttribute("aria-checked", String(box.checked));
      notesSetOn(box.checked);
    });
    lab.appendChild(box);
    lab.appendChild(mk("span", null, "Notes"));
    return lab;
  }

  /* While Notes mode is on, a press on page content places a note (onDocClick) — but the
     press would first focus an armed text element, and onFocusText answers focus with the
     formatting toolbar, which then stands over the page beside the note. Swallow the
     press's default (focus, selection) for page content only; the click itself still
     arrives, and the editor's chrome — the bar, the popovers, the pins — is untouched. */
  document.addEventListener("mousedown", function (e) {
    if (!state.editing || !notes.on) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest(".el-pin")) return;
    if (t.closest(".el-ui,.el-chips,.el-toolbar,.el-overlay")) return;
    e.preventDefault();
  }, true);

  function notesSetOn(on) {
    notes.on = !!on;
    notesSetPref(notes.on);
    if (notesCopyBtn) notesCopyBtn.style.display = notes.on ? "" : "none";
    if (notesCountBtn) notesCountBtn.style.display = notes.on ? "" : "none";
    if (!notes.on) { notesClosePop(true); notesCloseList(); notesClearPins(); return; }
    notesLoad(function () { notesSyncBar(); notesAfterRender(); });
  }

  /* Leaving edit mode ends Notes mode too (spec §5): pins and popovers go, and the
     preference is written off, so the next edit session starts with Notes off. */
  function notesTeardown() {
    notes.on = false;
    notesSetPref(false);
    notesClosePop(true); notesCloseList(); notesClearPins();
    notes.checkedRoute = null;
    notesCopyBtn = null; notesCountBtn = null;
  }

  function notesLoad(cb) {
    if (typeof CFG.notesFn !== "function") { if (cb) cb(); return; }
    CFG.notesFn("notesList", {}).then(function (res) {
      if (res && res.ok) {
        notes.version = Number(res.version) || 0;
        notes.items = Array.isArray(res.notes) ? res.notes : [];
        if (res.copied && typeof res.copied === "object") notes.copied = res.copied;
        notes.loaded = true;
        notes.loadFailed = false;
      } else { notes.loadFailed = true; toast("Notes could not be loaded."); }
      if (cb) cb();
    }, function () { notes.loadFailed = true; toast("Notes could not be loaded."); if (cb) cb(); });
  }

  /* Every write carries the version this browser last read; the server (and the Mock)
     refuse a write whose version has moved, and a refusal reloads the list rather than
     arguing — two editors noting at once keep both sets of notes. */
  function notesWrite(action, payload, done) {
    payload = payload || {};
    payload.version = notes.version;
    CFG.notesFn(action, payload).then(function (res) {
      if (res && res.ok) {
        if (typeof res.version === "number") notes.version = res.version;
        if (Array.isArray(res.notes)) notes.items = res.notes;
        notesSyncBar();
        if (done) done(res);
      } else {
        toast((res && res.error) || "Unable to save the note.");
        notesLoad(function () { notesRenderPins(); });
        if (done) done(null);
      }
    }, function () { toast("Unable to save the note."); if (done) done(null); });
  }

  function notesOpen() { return notes.items.filter(function (n) { return n && n.state !== "cleared"; }); }
  function notesClearedCount() { return notes.items.filter(function (n) { return n && n.state === "cleared"; }).length; }
  function notesNumber(n) {
    var o = notesOpen();
    for (var i = 0; i < o.length; i++) if (o[i].id === n.id) return i + 1;
    return 0;
  }
  /* NEW SINCE THE LAST COPY (17 November 2026, Nicholas's ruling): an open note counts
     as new for the signed-in editor when another editor wrote it and it was not in the
     block that editor last copied — its id is missing from the copy marker the server
     keeps for them, or its words have moved since the copy (the marker holds a hash of
     each copied note's text, because an edit preserves a note's creation time, so only
     the wording can tell). The editor's own notes never count: the name the copy block
     credits (CFG.notesNameFn) is the name the server stamps as a note's author, so the
     comparison is against the same string on both sides. Cleared notes never count —
     they have already left the copied list on their own. */
  function noteIsNew(n) {
    if (!n || n.state === "cleared" || !n.id) return false;
    var me = typeof CFG.notesNameFn === "function" ? CFG.notesNameFn() : "";
    if (me && n.author === me) return false;
    return notes.copied[n.id] !== noteDigest(n.text || "");
  }
  function notesNewCount() { return notesOpen().filter(noteIsNew).length; }
  function notesSyncBar() {
    if (notesCopyBtn) notesCopyBtn.setAttribute("aria-label", "Copy notes (" + notesOpen().length + ")");
    if (notesCountBtn) {
      var fresh = notesNewCount();
      notesCountBtn.textContent = notes.loadFailed ? "" : (fresh ? fresh + " new" + " · " : "") + notesClearedCount() + " cleared";
    }
  }

  /* ---------- the fingerprint ---------- */

  function noteNormText(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function noteDigest(str) {
    var h1 = 0x811c9dc5, h2 = 0x1000193, i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193);
      h2 = (h2 + c) | 0; h2 = Math.imul(h2 ^ (h2 >>> 15), 0x85ebca6b);
    }
    function hex(n) { var o = (n >>> 0).toString(16); while (o.length < 8) o = "0" + o; return o; }
    return hex(h1) + hex(h2);
  }
  function noteTextOf(el) {
    var clone = el.cloneNode(true);
    qa(".el-pin", clone).forEach(function (p) { p.remove(); });
    return noteNormText(clone.textContent);
  }
  function noteFingerprint(el) {
    var parts = ["tag:" + el.tagName, "text:" + noteTextOf(el)];
    var links = [];
    if (el.tagName === "A" && el.getAttribute("href")) links.push(el.getAttribute("href"));
    qa("a[href]", el).slice(0, 20).forEach(function (a) { links.push(a.getAttribute("href")); });
    parts.push("href:" + links.join("|"));
    /* A stamped span inside a link is the link's text: its destination is the enclosing
       link's, the same anchor the editor's own link editing retargets (anchorFor). */
    var hostLink = el.closest ? el.closest("a[href]") : null;
    if (hostLink && hostLink !== el) parts.push("host:" + hostLink.getAttribute("href"));
    var imgs = [];
    if (el.tagName === "IMG") imgs.push((el.getAttribute("src") || "") + "¦" + (el.getAttribute("alt") || ""));
    qa("img", el).slice(0, 20).forEach(function (im) { imgs.push((im.getAttribute("src") || "") + "¦" + (im.getAttribute("alt") || "")); });
    parts.push("img:" + imgs.join("|"));
    var cls = (el.getAttribute("class") || "").split(/\s+/).filter(function (c) { return c && c !== "el-notehost"; }).join(" ");
    parts.push("class:" + cls);
    parts.push("style:" + (el.getAttribute("style") || ""));
    var cs = null;
    try { cs = window.getComputedStyle(el); } catch (e) {}
    if (cs) parts.push("css:" + NOTE_STYLE_PROPS.map(function (p) { return cs.getPropertyValue(p); }).join("|"));
    return noteDigest(parts.join("\n"));
  }

  /* ---------- the anchor ---------- */

  function noteAnchorElFor(target) {
    if (!target || !target.closest) return null;
    var el = target.closest(NOTE_ANCHOR_SEL);
    if (el) return el;
    el = target.closest(BLOCK_SEL);
    if (el) return el;
    el = target;
    while (el && el !== document.body &&
           !/^(DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|P|LI|UL|OL|TABLE|FORM|FIGURE|FIGCAPTION|BLOCKQUOTE|H[1-6])$/.test(el.tagName)) {
      el = el.parentElement;
    }
    if (el && el !== document.body) return el;
    return target.nodeType === 1 ? target : null;
  }
  function noteAnchorOf(el) {
    var pairs = [["data-edit", "data-cms"], ["data-edit-img", "data-cms-img"],
                 ["data-edit-icon", null], ["data-block-list", null]];
    for (var i = 0; i < pairs.length; i++) {
      var v = el.getAttribute(pairs[i][0]) || (pairs[i][1] ? el.getAttribute(pairs[i][1]) : null);
      if (v) return { kind: "edit-key", id: v, text: noteTextOf(el).slice(0, 80) };
    }
    return { kind: "selector", id: "", text: noteTextOf(el).slice(0, 80) };
  }
  function noteSelectorFor(el) {
    var parts = [], node = el, guard = 0;
    while (node && node !== document.body && guard++ < 7) {
      var seg = node.tagName.toLowerCase();
      if (node.id) { parts.unshift(seg + "#" + node.id); break; }
      var cls = (node.getAttribute("class") || "").split(/\s+/)
        .filter(function (c) { return c && c !== "el-notehost"; }).slice(0, 2);
      if (cls.length) seg += "." + cls.join(".");
      var parent = node.parentElement;
      if (parent) {
        var same = qa(":scope > " + node.tagName, parent);
        if (same.length > 1) seg += ":nth-of-type(" + (same.indexOf(node) + 1) + ")";
      }
      parts.unshift(seg);
      node = parent;
    }
    return parts.join(" > ");
  }
  function noteResolve(n) {
    if (n.anchor && n.anchor.kind === "edit-key" && n.anchor.id) {
      var id = n.anchor.id;
      var sels = ['[data-edit="' + cssEsc(id) + '"]', '[data-cms="' + cssEsc(id) + '"]',
                  '[data-edit-img="' + cssEsc(id) + '"]', '[data-cms-img="' + cssEsc(id) + '"]',
                  '[data-edit-icon="' + cssEsc(id) + '"]', '[data-block-list="' + cssEsc(id) + '"]'];
      for (var i = 0; i < sels.length; i++) { var hit = q(sels[i]); if (hit) return hit; }
    }
    if (n.selector) { try { return q(n.selector); } catch (e) { return null; } }
    return null;
  }
  function notesPage() {
    var name = String(document.title || "").replace(/\s*[·|—-]\s*Badger Supports.*$/, "").trim();
    return { name: name || routeNow(), route: location.hash || "#/home" };
  }
  function noteOnThisPage(n) {
    return !!n.page && n.page.route === (location.hash || "#/home");
  }
  function noteKindWord(el) {
    if (!el) return "text";
    var t = el.tagName;
    if (/^H[1-6]$/.test(t)) return "heading";
    if (t === "IMG") return "image";
    if (t === "A") return "link";
    if (t === "BUTTON") return "button";
    if (t === "FORM") return "form";
    if (t === "LI") return "list item";
    if (el.closest && el.closest(BLOCK_SEL)) return "card";
    return "text";
  }
  function noteKindFromSelector(sel) {
    var last = String(sel || "").split(">").pop().trim();
    var tag = (last.match(/^[a-z0-9]+/i) || [""])[0].toLowerCase();
    if (/^h[1-6]$/.test(tag)) return "heading";
    if (tag === "img") return "image";
    if (tag === "a") return "link";
    if (tag === "button") return "button";
    if (tag === "form") return "form";
    if (tag === "li") return "list item";
    return "text";
  }
  function notePositionSentence(n) {
    var kw = noteKindFromSelector(n.selector);
    var dx = n.pos ? Number(n.pos.dx) : 0.5, dy = n.pos ? Number(n.pos.dy) : 0.5;
    if (dx <= 0.12) return "Left edge of the " + kw;
    if (dx >= 0.88) return "Right edge of the " + kw;
    var v = dy < 0.34 ? ", upper" : (dy > 0.66 ? ", lower" : "");
    var h = dx < 0.4 ? " left" : (dx > 0.6 ? " right" : " centre");
    return "On the " + kw + v + h;
  }

  /* ---------- pins ---------- */

  function notesClearPins() { qa(".el-pin").forEach(function (p) { p.remove(); }); }
  function notesDrawPin(el, n, num) {
    try { if (window.getComputedStyle(el).position === "static") el.classList.add("el-notehost"); } catch (e) {}
    var pin = mk("button", "el-pin", String(num));
    pin.type = "button";
    pin.setAttribute("data-note-id", n.id || "");
    pin.setAttribute("aria-label", "Note " + num);
    pin.style.left = (((n.pos ? n.pos.dx : 0.5) || 0) * 100) + "%";
    pin.style.top = (((n.pos ? n.pos.dy : 0.5) || 0) * 100) + "%";
    pin.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      notesOpenEditor(n, el, pin);
    });
    el.appendChild(pin);
    return pin;
  }
  /* SEPARATION (15 November 2026 — Nicholas's ruling, the same fix SPILL took the same
     day). A pin is seated on its click point inside its anchor, and nothing in that
     seating keeps two discs apart: two notes pinned within a disc's width of each other
     merge into one blob, and a click near an existing pin lands on its disc and opens
     it instead of placing a note. After every draw, this pass walks the page's pins in
     reading order and moves any pin that would touch an earlier one straight down in
     steps until it is clear — or up when the foot of the document is in the way. Only
     the drawing moves: the shift is a transform laid over the pin's own translate, the
     stored position and anchor are never touched, and a moved pin still opens its own
     note (its editor is positioned from the pin's drawn box).
     THE STEP IS MEASURED FROM THE DISC AS IT RENDERS: the pin's own rule locks it at
     44px (base.css's --target-min target size; the pin rule carries the same 44 as its
     minimum and maximum so no axis can be stretched past it). The step is that disc
     plus a 4px gap; the foot allowance is its half. */
  var NOTE_PIN_STEP = 48;
  function notesSeparatePins() {
    var items = [];
    qa(".el-pin").forEach(function (pin) {
      var num = parseInt(pin.textContent, 10) || 0;
      pin.style.zIndex = String(60 + num); /* stacking order by number, on the pin layer's own 60 */
      pin.style.transform = ""; /* back to the stylesheet's translate(-50%,-50%) before measuring */
      var r = pin.getBoundingClientRect();
      if (!r.width) return; /* an anchor in a hidden fold draws no disc to separate */
      items.push({ pin: pin, x: r.left + window.scrollX + r.width / 2,
                   y: r.top + window.scrollY + r.height / 2 });
    });
    items.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); }); /* reading order */
    var placed = [];
    items.forEach(function (it) {
      var touches = function (cy) {
        return placed.some(function (p) {
          return Math.abs(p.x - it.x) < NOTE_PIN_STEP && Math.abs(p.y - cy) < NOTE_PIN_STEP;
        });
      };
      var y = it.y;
      if (touches(y)) {
        var moved = y, i;
        for (i = 0; i < 8 && touches(moved); i++) moved += NOTE_PIN_STEP;
        if (touches(moved) || moved + 22 > document.documentElement.scrollHeight) {
          moved = y;
          for (i = 0; i < 8 && touches(moved); i++) moved -= NOTE_PIN_STEP;
          moved = Math.max(23, moved);
        }
        if (moved !== y) it.pin.style.transform = "translate(-50%,-50%) translateY(" + (moved - y) + "px)";
        y = moved;
      }
      placed.push({ x: it.x, y: y });
    });
  }
  function notesRenderPins() {
    notesClearPins();
    if (!notes.on) return;
    notesOpen().forEach(function (n) {
      if (!noteOnThisPage(n)) return;
      var el = noteResolve(n);
      if (el) notesDrawPin(el, n, notesNumber(n));
    });
    notesSeparatePins();
  }

  /* The load-time check (spec §6.1), once per route: a note whose fingerprint moved is
     marked cleared on the server and its pin leaves; a note whose anchor is gone is left
     open, for the list's "Not on this page" group. */
  function notesAfterRender() {
    notesRenderPins();
    if (notes.busy) return;
    var route = location.hash || "#/home";
    if (notes.checkedRoute === route) return;
    notes.checkedRoute = route;
    var changed = [];
    notesOpen().forEach(function (n) {
      if (!noteOnThisPage(n)) return;
      var el = noteResolve(n);
      if (!el) return;
      if (noteFingerprint(el) !== n.fingerprint) changed.push(n);
    });
    if (!changed.length) return;
    notes.busy = true;
    var step = function (i) {
      if (i >= changed.length) { notes.busy = false; notesRenderPins(); notesSyncBar(); return; }
      notesWrite("notesSave", { note: { id: changed[i].id, text: changed[i].text, state: "cleared" } },
                 function () { step(i + 1); });
    };
    step(0);
  }

  /* ---------- placing and editing ---------- */

  function notesPlaceAt(e) {
    var el = noteAnchorElFor(e.target);
    if (!el) return;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var pos = { dx: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
                dy: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    var draft = { id: "", page: notesPage(), anchor: noteAnchorOf(el), selector: noteSelectorFor(el),
                  pos: pos, text: "", fingerprint: noteFingerprint(el), state: "open" };
    notes.draft = draft;
    notes.draftPin = notesDrawPin(el, draft, notesOpen().length + 1);
    notesSeparatePins(); /* the draft pin takes its place among the drawn pins, as SPILL's does */
    notesOpenEditor(draft, el, notes.draftPin);
  }

  function notesPopAway(e) {
    if (notes.popEl && !notes.popEl.contains(e.target) &&
        !(e.target.closest && e.target.closest(".el-pin"))) notesClosePop();
  }
  function notesClosePop(force) {
    if (!force && notes.popGuard && !notes.popGuard()) return;
    notes.popGuard = null;
    document.removeEventListener("mousedown", notesPopAway, true);
    if (notes.popEl) { notes.popEl.remove(); notes.popEl = null; }
    if (notes.draftPin) { notes.draftPin.remove(); notes.draftPin = null; }
    notes.draft = null;
  }

  function notesOpenEditor(n, el, pin) {
    notesClosePop(); notesCloseList();
    if (notes.popEl) return;   /* an unsaved note is still open — its guard said so */
    var isNew = !n.id;
    var num = isNew ? notesOpen().length + 1 : notesNumber(n);
    var pop = mk("div", "el-ui el-notepop");
    pop.appendChild(mk("p", "el-h", "Note " + num));
    pop.appendChild(mk("p", "el-noteon", "On: \"" + ((n.page && n.page.name) || "") + "\" — " + noteKindWord(el)));
    var ta = mk("textarea", "el-noteta");
    ta.value = n.text || "";
    ta.setAttribute("aria-label", "Note");
    pop.appendChild(ta);
    var row = mk("div", "el-notebtns");
    var save = mk("button", "el-mini el-notebtn-primary", "Save"); save.type = "button";
    var doneB = mk("button", "el-mini", "Done"); doneB.type = "button";
    row.appendChild(save); row.appendChild(doneB);
    if (!isNew) {
      var rem = mk("button", "el-mini el-danger", "Remove"); rem.type = "button";
      rem.addEventListener("click", function () {
        notes.popGuard = null;
        notesWrite("notesRemove", { id: n.id }, function () { notesClosePop(); notesRenderPins(); });
      });
      row.appendChild(rem);
    }
    pop.appendChild(row);
    notes.popGuard = function () {
      var t = ta.value.trim();
      var unsaved = isNew ? !!t : (t && t !== String(n.text || "").trim());
      if (unsaved) { toast("Your note is not saved yet — press Save to keep it."); return false; }
      return true;
    };
    save.addEventListener("click", function () {
      var text = ta.value.trim();
      if (!text || (!isNew && text === n.text)) { notesClosePop(); return; }
      notes.popGuard = null;
      if (isNew) {
        notesWrite("notesSave", { note: { page: n.page, anchor: n.anchor, selector: n.selector,
                                          pos: n.pos, text: text, fingerprint: n.fingerprint } },
                   function () { notesClosePop(); notesRenderPins(); });
      } else {
        notesWrite("notesSave", { note: { id: n.id, text: text } },
                   function () { notesClosePop(); });
      }
    });
    doneB.addEventListener("click", function () { notesClosePop(); });
    pop.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); notesClosePop(); }
    });
    chromeHost().appendChild(pop);
    notes.popEl = pop;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    if (vw < 640) {
      pop.classList.add("el-notepop-wide");
    } else if (pin) {
      var r = pin.getBoundingClientRect();
      pop.style.left = Math.max(8, Math.min(r.left - 20, vw - 336)) + "px";
      var top = r.bottom + 10;
      if (top + 250 > vh) top = Math.max(8, r.top - 260);
      pop.style.top = top + "px";
    }
    document.addEventListener("mousedown", notesPopAway, true);
    ta.focus();
  }

  /* ---------- the notes list ---------- */

  function notesCloseList() { if (notes.listEl) { notes.listEl.remove(); notes.listEl = null; } }
  function notesOpenList() {
    if (notes.listEl) { notesCloseList(); return; }
    if (notes.listLoading) return;
    notesClosePop();
    /* RE-FETCHED ON OPEN (17 November 2026): a note another editor added while this
       page sat open is caught here, without a reload — and the load also brings the
       copy marker back, so what flags as new is judged against the server's record
       for this editor, not this tab's memory of it. The writes below build from the
       reply they already carry, so they rebuild through notesBuildList() directly. */
    notes.listLoading = true;
    notesLoad(function () {
      notes.listLoading = false;
      if (!notes.on || notes.listEl) return;
      notesBuildList();
    });
  }
  function notesBuildList() {
    var pop = mk("div", "el-ui el-notepop el-noteslist");
    var here = location.hash || "#/home";
    function row(n, num) {
      var b = mk("button", "el-noterow");
      b.type = "button";
      var head = mk("span", null, "Note " + num + (n.author ? " — " + n.author : ""));
      head.style.fontWeight = "700";
      b.appendChild(head);
      if (noteIsNew(n)) b.appendChild(mk("span", "el-notenew", "New"));
      b.appendChild(mk("span", "el-noterowtext", n.text || ""));
      b.addEventListener("click", function () {
        if (noteOnThisPage(n)) {
          var el = noteResolve(n);
          notesCloseList();
          if (el) {
            el.scrollIntoView({ block: "center" });
            el.classList.add("el-found");
            setTimeout(function () { el.classList.remove("el-found"); }, 1600);
            notesOpenEditor(n, el, q('.el-pin[data-note-id="' + cssEsc(n.id) + '"]'));
          }
        } else {
          location.hash = n.page.route;
          notesCloseList();
          var tries = 0;
          (function pollNote() {
            if (!notes.on) return;
            var el2 = noteOnThisPage(n) ? noteResolve(n) : null;
            if (el2) {
              el2.scrollIntoView({ block: "center" });
              notesOpenEditor(n, el2, q('.el-pin[data-note-id="' + cssEsc(n.id) + '"]'));
              return;
            }
            if (++tries > 20) return;
            setTimeout(pollNote, 150);
          })();
        }
      });
      return b;
    }
    /* open notes, grouped by page, pages in the order they were first noted */
    var pages = [], byPage = {};
    notesOpen().forEach(function (n) {
      var key = (n.page && n.page.route) || "";
      if (!byPage[key]) { byPage[key] = []; pages.push(key); }
      byPage[key].push(n);
    });
    pages.forEach(function (key) {
      var group = byPage[key];
      pop.appendChild(mk("p", "el-notegroup", (group[0].page && group[0].page.name) || key));
      group.forEach(function (n) {
        if (key === here && !noteResolve(n)) return; /* stands in Not on this page instead */
        pop.appendChild(row(n, notesNumber(n)));
      });
    });
    var gone = notesOpen().filter(function (n) { return noteOnThisPage(n) && !noteResolve(n); });
    if (gone.length) {
      pop.appendChild(mk("p", "el-notegroup", "Not on this page"));
      gone.forEach(function (n) {
        /* No pin to open its editor from — the removal the note waits for (spec §6.3)
           is offered here, on the row itself. */
        var r = mk("div", "el-noterow");
        var head = mk("span", null, "Note " + notesNumber(n) + (n.author ? " — " + n.author : ""));
        head.style.fontWeight = "700";
        r.appendChild(head);
        if (noteIsNew(n)) r.appendChild(mk("span", "el-notenew", "New"));
        r.appendChild(mk("span", "el-noterowtext", n.text || ""));
        var rem = mk("button", "el-mini el-danger", "Remove"); rem.type = "button";
        rem.style.marginTop = "6px";
        rem.addEventListener("click", function () {
          notesWrite("notesRemove", { id: n.id }, function () { notesCloseList(); notesBuildList(); notesRenderPins(); });
        });
        r.appendChild(rem);
        pop.appendChild(r);
      });
    }
    var cleared = notes.items.filter(function (n) { return n && n.state === "cleared"; });
    if (cleared.length) {
      pop.appendChild(mk("p", "el-notegroup", "Cleared"));
      cleared.forEach(function (n) {
        var r = mk("div", "el-noterow el-notecleared");
        var head = mk("span", null, (n.author || "") + (n.page && n.page.name ? " · " + n.page.name : ""));
        head.style.fontWeight = "700";
        r.appendChild(head);
        r.appendChild(mk("span", "el-noterowtext", n.text || ""));
        pop.appendChild(r);
      });
    }
    var foot = mk("div", "el-notefoot");
    var copy = mk("button", "el-mini el-notebtn-primary", "Copy notes"); copy.type = "button";
    copy.addEventListener("click", function () { notesCopyAll(); });
    foot.appendChild(copy);
    var armed = false, armT = null;
    var clear = mk("button", "el-mini el-danger", "Clear all"); clear.type = "button";
    clear.addEventListener("click", function () {
      if (!armed) {
        armed = true; clear.textContent = "Clear all?";
        clearTimeout(armT);
        armT = setTimeout(function () { armed = false; clear.textContent = "Clear all"; }, 4000);
        return;
      }
      clearTimeout(armT);
      notesWrite("notesClear", { scope: "all" }, function () { notesCloseList(); notesRenderPins(); });
    });
    foot.appendChild(clear);
    pop.appendChild(foot);
    chromeHost().appendChild(pop);
    notes.listEl = pop;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight;
    if (vw < 640) pop.classList.add("el-notepop-wide");
    else {
      var r = notesCountBtn ? notesCountBtn.getBoundingClientRect() : { left: vw / 2, top: vh - 80 };
      pop.style.left = Math.max(8, Math.min(r.left - 40, vw - 396)) + "px";
      pop.style.bottom = (vh - r.top + 8) + "px";
    }
  }

  /* ---------- copy all (spec §7 — the format is the same on all three sites) ---------- */

  function notesCopyAll() {
    var open = notesOpen();
    var lines = [];
    lines.push("NOTES — Badger Supports Connect — " + open.length + (open.length === 1 ? " open note" : " open notes"));
    var dateStr = "", timeStr = "";
    try {
      dateStr = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", day: "numeric", month: "short", year: "numeric" }).format(new Date());
      timeStr = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date());
    } catch (e) {}
    var by = typeof CFG.notesNameFn === "function" ? CFG.notesNameFn() : "";
    lines.push("Copied " + dateStr + ", " + timeStr + " CT" + (by ? " by " + by : ""));
    lines.push("Fix each note at the location given, then the note clears itself.");
    var pages = [], byPage = {};
    open.forEach(function (n) {
      var key = (n.page && n.page.route) || "";
      if (!byPage[key]) { byPage[key] = []; pages.push(key); }
      byPage[key].push(n);
    });
    var num = 0;
    pages.forEach(function (key) {
      byPage[key].forEach(function (n) {
        num++;
        lines.push("");
        lines.push(num + ". Page: " + ((n.page && n.page.name) || "") + " — " +
                   location.origin + location.pathname + ((n.page && n.page.route) || ""));
        var gone = noteOnThisPage(n) && !noteResolve(n);
        if (gone) {
          lines.push("   Location: not found on the page any more");
        } else {
          if (n.anchor && n.anchor.kind === "edit-key" && n.anchor.id) {
            lines.push("   Where: \"" + (n.anchor.text || "") + "\" [edit-key: " + n.anchor.id + "]");
          } else {
            lines.push("   Where: \"" + ((n.anchor && n.anchor.text) || "") + "\" [selector: " + (n.selector || "") + "]");
          }
          lines.push("   Position: " + notePositionSentence(n));
        }
        lines.push("   Note: " + (n.text || ""));
      });
    });
    var text = lines.join("\n");
    /* THE CONFIRMATION, 15 November 2026 (Nicholas's live report: copying the notes
       said nothing, so there was no way to tell it had worked). The site's own pattern
       for a copy is the toast — app.js's copyText answers "Copied.", its suggestions
       copy-all answers with the count — so a successful copy here answers the same
       way, with the count of open notes, on either path that can succeed. The words
       copied do not change by a character. */
    function said() {
      toast("Copied " + open.length + (open.length === 1 ? " open note." : " open notes."));
      notesMarkCopied(open);
    }
    function fallback() {
      var ta = mk("textarea");
      ta.value = text;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var okCopy = false;
      try { okCopy = document.execCommand("copy"); } catch (e) { okCopy = false; }
      ta.remove();
      if (okCopy) said(); else toast("Unable to copy the notes.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(said, fallback);
    } else fallback();
    notesSyncBar();
  }

  /* THE MARKER IS WRITTEN AT THE COPY (17 November 2026): the ids and text hashes of
     exactly the notes this copy carried — the copier's own included, though their own
     never flag — replace their marker whole, on the server, so the next device they
     open judges newness against this copy too. The local marker moves at once, so the
     bar and an open list answer without waiting on the round trip; the server's
     cleaned set is adopted when it answers. A failed write is not announced: the
     toast has already confirmed the copy itself, and a marker that did not land costs
     one note flagging as new at the next load — where a second message here would
     cost the confirmation its meaning. */
  function notesMarkCopied(open) {
    var copied = {};
    open.forEach(function (n) { if (n && n.id) copied[n.id] = noteDigest(n.text || ""); });
    notes.copied = copied;
    notesSyncBar();
    if (notes.listEl) { notesCloseList(); notesBuildList(); }
    if (typeof CFG.notesFn !== "function") return;
    CFG.notesFn("notesMarkCopied", { copied: copied }).then(function (res) {
      if (res && res.ok && res.copied && typeof res.copied === "object") {
        notes.copied = res.copied;
        notesSyncBar();
        if (notes.listEl) { notesCloseList(); notesBuildList(); }
      }
    }, function () {});
  }


  /* THE BAR'S OWN CLEARANCE, MEASURED, NOT GUESSED. The bar is position:fixed at the bottom,
     so whatever it covers is unreachable — measured 2 August 2026 on the intranet, 80px of
     the footer at 1440 and 128px at 390, because the host's clearance rule was a number
     (three of them, in two stylesheets, and the smallest one happened to be last). The bar
     knows its own height; publish it and let the padding read it, so a wrap to a third line,
     a longer label or a new button can never leave the page short again. --el-bar-h is set
     on <html>, and the injected rule below reads it, which puts this stylesheet last in the
     cascade and therefore ahead of any host rule at the same specificity.
     ResizeObserver where it exists (it catches a wrap caused by a label change as well as by
     a viewport change); a resize listener is the fallback. */
  function measureBar(bar) {
    if (!bar) return;
    var put = function () {
      var h = Math.ceil(bar.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty("--el-bar-h", (h + 16) + "px");
    };
    put();
    if (window.ResizeObserver) { try { new ResizeObserver(put).observe(bar); } catch (e) {} }
    window.addEventListener("resize", put);
  }
  /* WF200-148 — a hidden block's name as the canvas shows it: a declared
     label first, then its heading, then its opening words. The raw id is
     the fallback, not the label. */
  function blockName(id) {
    var el = findBlock(id);
    if (!el) return id;
    var name = el.getAttribute("data-block-label") || el.getAttribute("aria-label") || "";
    if (!name) {
      var head = el.querySelector("h1,h2,h3,h4,h5,h6");
      name = String((head ? head.textContent : el.textContent) || "").replace(/\s+/g, " ").trim().slice(0, 60);
    }
    return name || id;
  }
  function hiddenPanel() {
    overlay(function (box, close) {
      var ids = state.data.blocks.hidden;
      box.innerHTML = '<p class="el-h">Hidden blocks</p>' + (ids.length ? '' : '<p class="el-dim">Nothing hidden.</p>');
      ids.slice().forEach(function (id) {
        var row = mk("div", "el-themerow");
        row.innerHTML = '<span class="el-tname">' + esc(blockName(id)) + '</span>';
        var r = mk("button", "el-mini", "Show"); r.type = "button";
        r.addEventListener("click", function () { unhideBlock(id); row.remove(); });
        row.appendChild(r); box.appendChild(row);
      });
    }, { icon: "i-eye-off" });
  }

  /* ================= THE HIDDEN-TEXT FINDER, 10 August 2026 =================
     THE RULING WAS "every word a person reads must be editable", and editability was only ever
     half of it. The other half is REACHABILITY. Unlocking the page arms [data-edit] elements —
     so a sentence that only renders inside appDialog(), a toast, an empty state, an error
     branch, a collapsed <details class="card fold"> or a title="" attribute has no element to
     click, and no amount of unlocking reaches it. It is not that those strings refuse an
     override: `edt`/`edf`/`edth` already read ovText(key), so an override written against one
     of their keys ALREADY takes effect the next time the page draws. They are overridable and
     unreachable at the same time, and that gap is what this panel closes.

     WHAT IT LISTS: every key window.__COPY_INDEX__ files against this route (generated at fold
     time — see repo/scripts/fold_preview.py's build_index) that is not, right now, a visible
     element. Two row behaviours follow from the one question "is there an element?":
       · THERE IS ONE, and it is out of sight — reveal it (open the fold, take the .hide off),
         scroll to it and arm it. The element is the editor; this is a way of finding it.
       · THERE IS NONE — open a plain editor for the key and write through the SAME channel
         recordText() uses, state.data.text[key]. There is no second override store here and
         there must never be one: ovText() reads state.data.text and nothing else, so anything
         written anywhere else would look saved and change nothing.

     EDIT MODE ONLY, by construction rather than by a check: the button lives on saveBar(),
     which exists only between enterEditMode() and finishExit(). A member who is not editing has
     no bar, so there is nothing to hide from them. */
  var hiddenTextBtn = null;
  function routeIdsNow() {
    var parts = (location.hash || "#/home").replace(/^#\//, "").split("/");
    var p = parts[0] || "home";
    var ids = [p];
    /* A module and an area page are one renderer each but many addresses, and their CONTENT
       file is per-address. Both ids are offered so the app.js strings (filed under "module")
       and this module's own JSON (filed under "module/<id>") both match. */
    if ((p === "module" || p === "area") && parts[1]) ids.push(p + "/" + parts[1]);
    return ids;
  }
  /* Visible means a member could read it without doing anything. A closed <details> is asked
     about by name rather than inferred, because the answer is also the REASON, and the reason
     is what the panel groups by. A <summary> inside a closed fold is on screen and is not
     hidden — missing that would list every fold's own heading as unreachable. */
  function foldShut(el) {
    var d = el.closest ? el.closest("details:not([open])") : null;
    if (!d) return null;
    var s = el.closest("summary");
    return (s && d.contains(s)) ? null : d;
  }
  function whyHidden(el) {
    if (!el || !el.isConnected) return "gone";
    if (foldShut(el)) return "fold";
    if (!el.getClientRects().length) {
      return (el.closest && el.closest('.hide,[hidden],[aria-hidden="true"]')) ? "hidden" : "offpage";
    }
    var cs = window.getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0") return "hidden";
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return "offpage";     /* clipped, or a visually-hidden node */
    /* AM4-1 — ON SCREEN AND STILL OUT OF REACH: a switched-off control swallows every click, so the words on
       a quiz's Check before an answer is picked could be seen and not edited, and this list skipped them for
       being on screen (am4_1 walk, 4 October 2026). */
    if (el.closest && el.closest("button:disabled, input:disabled, select:disabled, fieldset:disabled, [aria-disabled='true']")) return "disabled";
    return null;                                            /* on screen — not this panel's business */
  }
  var KIND_NAME = { e: "body text", b: "button label", B: "button heading",
                    F: "sentence with values", t: "label or attribute", f: "sentence template",
                    T: "attribute heading", "?": "text" };
  /* GROUPED BY WHERE THE WORDS APPEAR — his ask of 4 October 2026 (AD4OCT-2): "pop-up, message,
     tooltip, empty state". The copy index carries a where-character per key since v2, read off the
     call site by repo/scripts/scan_app_strings.mjs; a string that is on the page with an element
     keeps the older reason it cannot be seen (folded, hidden, off the page). */
  var GROUPS = [
    ["popup", "In a pop-up"],
    ["message", "In a message"],
    ["tooltip", "In a tooltip or label"],
    ["empty", "In an empty state"],
    ["fold", "Inside a section that is folded shut"],
    ["hidden", "Inside a block that is hidden right now"],
    ["offpage", "On the page but not showing"],
    ["disabled", "On a button that is switched off right now"],
    ["other", "Elsewhere on this page"],
    ["stored", "Saved wording not showing on this page"]
  ];
  var WHERE_GROUP = { p: "popup", m: "message", t: "tooltip", e: "empty" };
  /* An element that IS on the page answers the same question by where it sits. */
  function whereOfEl(el) {
    if (!el || !el.closest) return "";
    if (el.closest("dialog, [role=dialog]")) return "popup";
    if (el.closest('.toast, [role="status"], [role="alert"], .msg-error, .msg-warn, .form-error, #ev-toast')) return "message";
    if (el.closest('[class*="empty"]')) return "empty";
    return "";
  }

  /* The whole answer for this route, computed once and handed to both the count and the panel
     so the number on the button and the number of rows behind it can never disagree.

     THREE SOURCES, and which one is authoritative depends on whether there is an element.
       · THE DOM decides for anything that HAS one. That is deliberate and it is what makes the
         module content reachable: a module string's real key is built at render time out of its
         own id (help:hours:h), it is in no build-time list, and the element in front of us is
         carrying it. The walk below finds those without being told they exist, which is also
         why a key the index has never heard of is listed rather than skipped.
       · THE INDEX decides for anything that has NO element — a dialog body nobody has opened, a
         toast, an error branch, an edt() attribute. Nothing in the DOM can speak for those,
         which is the whole reason the index is generated.
       · THE SAVED WORDS decide for a positional key this page's rebuild has left behind (12 November
         2026): the words are in the store, the element is gone, and the index never knew the key, so
         neither source above can list them — and until they were listed here they could not be read,
         corrected or cleared from anywhere on the site. */
  function hiddenTextScan() {
    var ci = window.__COPY_INDEX__;
    var seen = {}, rows = [];
    qa(TEXT_SEL).forEach(function (el) {
      var k = keyOf(el); if (!k) return;
      var why = whyHidden(el);
      /* One key, many elements: visible anywhere wins, and the element remembered is the one
         that is actually hidden — otherwise "reveal it" would scroll to the copy already on
         screen and look like it did nothing. */
      if (!seen[k] || (seen[k].why && !why)) seen[k] = { el: el, why: why };
    });
    var kindOf = {};
    if (ci && typeof ci.onRoute === "function") {
      ci.onRoute(routeIdsNow()).forEach(function (e) {
        kindOf[e.key] = e.kind;
        if (seen[e.key]) return;                                 /* the DOM answers below */
        rows.push({ key: e.key, kind: e.kind, el: null,
                    group: WHERE_GROUP[e.where] || "other",
                    text: state.data.text[e.key] != null ? plainText(state.data.text[e.key]) : e.text });
      });
    }
    each(seen, function (k, got) {
      if (!got.why || got.why === "gone") return;                /* on screen — nothing to find */
      rows.push({ key: k, kind: kindOf[k] || "?", group: got.why === "disabled" ? "disabled" : (whereOfEl(got.el) || got.why), el: got.el,
                  text: plainText(got.el.innerHTML) });
    });
    /* THE SAVED WORDS, 12 November 2026. A saved change under a positional key of THIS page that no element
       carries any more and nothing above has rowed: listed so it can be read, corrected or reset from the page
       it was saved on, the way Admin › Search All Text now lists every saved key. The live case was a saved
       "ASM Professional Staff " on Business Development, whose trailing space no tool could reach. */
    var rowed = {};
    rows.forEach(function (r) { rowed[r.key] = 1; });
    each(state.data.text, function (k, v) {
      var m = /^auto:([^:]*):/.exec(k);
      if (!m || seen[k] || rowed[k]) return;
      if (routeIdsNow().indexOf(m[1]) < 0) return;
      rows.push({ key: k, kind: "?", el: null, group: "stored", text: plainText(v), unplaced: true });
    });
    return { rows: rows, noIndex: !(ci && typeof ci.onRoute === "function") };
  }
  function plainText(h) {
    return String(h == null ? "" : h).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ").trim();
  }
  function refreshHiddenText() {
    if (!state.editing || !hiddenTextBtn) return;
    var n = hiddenTextScan().rows.length;
    hiddenTextBtn.textContent = n ? "Hidden text on this page (" + n + ")" : "Hidden text on this page (none)";
    hiddenTextBtn.title = n
      ? n + " editable strings on this page you cannot see right now."
      : "Everything editable on this page is already on screen.";
  }

  /* Reveal, then arm. Opening the fold is a real change to the page, and it is the right one:
     the person asked to be taken to this string, and edit mode re-renders the route on the way
     in and on the way out, so nothing survives the session. */
  function revealAndArm(el, close) {
    var d = el.closest ? el.closest("details:not([open])") : null;
    while (d) { d.open = true; d = el.closest("details:not([open])"); }
    var h = el.closest ? el.closest('.hide,[hidden],[aria-hidden="true"]') : null;
    if (h) { h.classList.remove("hide"); h.removeAttribute("hidden"); h.removeAttribute("aria-hidden"); }
    if (close) close();
    armAll();
    try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { el.scrollIntoView(); }
    try { el.focus(); } catch (e) {}
    showToolbar(el, "text");
    el.classList.add("el-found");
    setTimeout(function () { el.classList.remove("el-found"); }, 2400);
  }

  /* The copy index's preview rule, read back: 59 characters and an ellipsis means the wording went on. Lent to
     Admin › Search All Text through EDIT_LAYER.kit(), so the rule is written once. */
  function isCut(t) { return typeof t === "string" && t.length === 60 && t.charAt(59) === "…"; }
  /* THE ELEMENTLESS EDITOR. One textarea, and it writes exactly where recordText() writes.
     Plain text rather than rich text on purpose: edt() and edf() both strip tags out of the
     override before they use it, so anything else here would be silently thrown away. */
  function verbatimText(h) {
    return String(h == null ? "" : h).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "");
  }
  function keyEditor(row, after) {
    /* EDIT-SEARCH, 10 October 2026: never start the box from the copy index's preview of a long string. The
       index keeps 60 characters, so saving that preview untouched cut the string short for everyone. The whole
       wording comes from copy-text.js: wait for it, and if it cannot load, say so instead of offering the cut.
       Round 2, 11 October 2026: the loader went with the search to its own file, so the host fetches the wording
       (CFG.wholeTextFn), and a host without one refuses rather than offering the cut. */
    if (state.data.text[row.key] == null && isCut(row.text) && !row.whole) {
      if (row.wholeTried || typeof CFG.wholeTextFn !== "function") {
        toast("Unable to open this text. Its full wording did not load. Reload the page and try again.");
        return;
      }
      CFG.wholeTextFn(row.key, row.text, function (whole) {
        keyEditor(assign(assign({}, row), whole == null ? { wholeTried: true } : { text: whole, whole: true }), after);
      });
      return;
    }
    var kGuard = { ta: null, orig: null };
    overlay(function (box, close) {
      var cur = state.data.text[row.key];
      box.innerHTML = '<p class="el-h">Edit hidden text</p>' +
        '<p class="el-dim">' + esc(KIND_NAME[row.kind] || "text") + ' · <code>' + esc(row.key) + '</code></p>' +
        (row.unplaced
          ? '<p class="el-dim">No page is using this key right now, so these saved words are not showing anywhere. ' +
            'Editing them changes the saved words only. Reset below takes them away altogether.</p>'
          : '<p class="el-dim">This string has no element on this page right now, so there is nothing to click. ' +
            'What you type here is saved against its key and appears wherever it is used.</p>');
      var ta = mk("textarea", "el-keytext");
      ta.value = cur != null ? verbatimText(cur) : (row.text || "");
      ta.setAttribute("aria-label", "Text for " + row.key);
      box.appendChild(ta);
      kGuard.ta = ta; kGuard.orig = ta.value;
      if (/^\s|\s$/.test(ta.value)) box.appendChild(mk("p", "el-dim", "This wording begins or ends with a space."));
      var save = bigBtn("Save this wording", function () {
        kGuard.orig = ta.value;
        setKeyText(row.key, ta.value);
        close(); toast("Saved. It appears the next time this page draws.");
        if (after) after();
      });
      save.classList.add("el-primary");
      box.appendChild(save);
      if (cur != null) {
        var krst = bigBtn("Reset to the built-in wording", function () {});
        armReset(krst, function () {
          delete state.data.text[row.key];
          markDirty(); close(); toast("Back to the built-in wording.");
          if (after) after();
        });
        box.appendChild(krst);
      }
      box.appendChild(bigBtn("Cancel", function () { kGuard.ta = null; close(); }));
      ta.focus();
    }, { label: "Edit hidden text", icon: "i-pencil",
         onBeforeClose: function () {
           if (kGuard.ta && kGuard.orig != null && kGuard.ta.value !== kGuard.orig) {
             toast("Your wording is still in the box — Save it, or press Cancel to leave it behind.");
             return false;
           }
         } });
  }
  /* The one write. Same three lines as recordText(), for a key with no element to read from. */
  function setKeyText(key, value) {
    noteCtx(key, null); saveCtx();
    state.data.text[key] = value;
    applyText(key, value);        /* no-op today by definition; correct the moment one appears */
    markDirty();
  }

  /* Opened before the copy index has landed, the finder waits for it rather than reporting a short list. */
  function hiddenTextPanel() {
    if (!window.__COPY_INDEX__ && typeof CFG.indexFn === "function") { CFG.indexFn(function () { hiddenTextPanelNow(); }); return; }
    hiddenTextPanelNow();
  }
  function hiddenTextPanelNow() {
    overlay(function (box, close) {
      var scan = hiddenTextScan();
      var rows = scan.rows;
      var head = mk("p", "el-h", "Hidden text on this page (" + rows.length + ")");
      box.appendChild(head);
      box.appendChild(mk("p", "el-dim",
        "Editable copy this page can show but is not showing right now, and wording saved on this page "
        + "that nothing is showing any more. Click a row to go to it, or to edit it where it has nothing to click."));
      /* Said out loud rather than shown as a short list. Without the index this panel can still
         find everything with an element — but nothing that has none, which is most of what it
         exists for, and a quietly halved list reads exactly like a page with less hidden on it. */
      if (scan.noIndex) {
        box.appendChild(mk("p", "el-dim",
          "The copy index did not load, so this is only showing what is already on the page. "
          + "Strings that live in a dialog, a toast or an attribute are missing from this list."));
      }
      if (!rows.length) {
        box.appendChild(mk("p", "el-dim", "Nothing hidden — everything editable on this page is on screen."));
        return;
      }
      /* A FILTER, because the honest number is a big one. Home carries 600-odd strings a member
         can reach and cannot see, and a list that long with no way to narrow it is a list nobody
         reads to the bottom of — the strings past the fold would be exactly as unreachable as
         they were before this panel existed. Matches on the key AND on the words, so "close" and
         "find:more" both land. */
      var filter = mk("input", "el-hidfind");
      filter.type = "search";
      filter.placeholder = "Filter by word or key…";
      filter.setAttribute("aria-label", "Filter the hidden text on this page");
      box.appendChild(filter);
      var list = mk("div", "el-hidlist");
      box.appendChild(list);
      var CAP = 200;
      function draw() {
        var q = filter.value.trim().toLowerCase();
        var keep = !q ? rows : rows.filter(function (r) {
          return r.key.toLowerCase().indexOf(q) >= 0 || (r.text || "").toLowerCase().indexOf(q) >= 0;
        });
        list.innerHTML = "";
        head.textContent = "Hidden text on this page (" + rows.length + ")" +
          (q ? " · " + keep.length + " matching" : "");
        if (!keep.length) { list.appendChild(mk("p", "el-dim", "Nothing here matches that.")); return; }
        GROUPS.forEach(function (g) {
          var mine = keep.filter(function (r) { return r.group === g[0]; });
          if (!mine.length) return;
          list.appendChild(mk("p", "el-hidgroup", g[1] + " · " + mine.length));
          /* A capped RENDER, never a capped count. The number on the button and in the heading
             above is always the true one; the filter is how you reach past the cap. */
          mine.slice(0, CAP).forEach(function (r) {
            var b = mk("button", "el-hidrow"); b.type = "button";
            b.setAttribute("data-el-hidkey", r.key);
            b.innerHTML = '<span class="el-hidkey">' + esc(r.key) + '</span>' +
              '<span class="el-hidkind">' + esc(KIND_NAME[r.kind] || "text") + '</span>' +
              (r.text ? '<span class="el-hidtext">' + esc(r.text.slice(0, 120)) + '</span>' : '');
            b.addEventListener("click", function () {
              /* a word on a switched-off control cannot take a click, so it gets the plain editor, which writes
                 the same override and repaints the word where it stands */
              if (r.el && r.el.isConnected && r.group !== "disabled") revealAndArm(r.el, close);
              else keyEditor(r, function () { close(); refreshHiddenText(); });
            });
            list.appendChild(b);
          });
          if (mine.length > CAP) {
            list.appendChild(mk("p", "el-dim", "…and " + (mine.length - CAP) +
              " more in this group. Type a word above to narrow it."));
          }
        });
      }
      filter.addEventListener("input", draw);
      draw();
      filter.focus();
    }, { label: "Hidden text on this page", icon: "i-eye-off" });
  }

  function exportMenu(bar) {
    overlay(function (box, close) {
      box.innerHTML = '<p class="el-h">Export / import</p>';
      box.appendChild(bigBtn("Download overrides JSON", function () {
        download(CFG.file.replace(/[^a-z0-9.]+/gi, "-"), JSON.stringify(state.data, null, 2), "application/json"); close();
      }));
      box.appendChild(bigBtn("Download my edits as a copy-edit list (.md)", function () { downloadEdits(); close(); }));
      box.appendChild(bigBtn("Download the replaced photos", function () { downloadReplacedImages(); close(); }));
      box.appendChild(bigBtn("Download edited HTML (single file)", function () { downloadHtml(); close(); }));
      box.appendChild(bigBtn("Import overrides JSON…", function () {
        filePick("application/json,.json", function (file) {
          var rd = new FileReader();
          rd.onload = function () {
            var d;
            try { d = JSON.parse(String(rd.result)); } catch (e) { toast("That file isn't valid JSON."); return; }
            var buckets = ["text", "links", "images", "icons", "styles", "theme", "blocks"];
            var present = (d && typeof d === "object" && !Array.isArray(d))
              ? buckets.filter(function (b) { return d[b] != null; }) : [];
            var okShape = present.length > 0 && present.every(function (b) {
              return typeof d[b] === "object" && !Array.isArray(d[b]);
            });
            if (!okShape) { toast("That file is not an overrides file. Nothing was imported."); return; }
            mergeData(d); applyAll(); armAll(); markDirty(); writeDraft();
            close(); toast("Imported. Save to make the edits live.");
          };
          rd.readAsText(file);
        });
      }));
      var note = mk("p", "el-dim", CFG.workerUrl ?
        "Publish commits to the live site. Exports are for backup/handoff." :
        "No save service is wired to this page, so exports (or the local draft) ARE the save. Keep the JSON with the site files, or use the edited HTML as the new page.");
      box.appendChild(note);
    }, { icon: "i-download" });
  }
  /* Just the strings that changed, with enough context to read and to hand back:
     which page, what kind of element, the original wording, the new wording. The keys are
     included so a build can apply the file without guessing. */
  function downloadEdits() {
    var t = state.data.text || {}, keys = Object.keys(t).sort();
    var imgs = Object.keys(state.data.images || {});
    var styles = Object.keys(state.data.styles || {});
    var theme = state.data.theme || {};
    if (!keys.length && !imgs.length && !styles.length && !Object.keys(theme).length) {
      toast("Nothing edited yet, so there is nothing to export.");
      return;
    }
    var byRoute = {};
    keys.forEach(function (k) {
      var c = state.ctx[k] || {};
      var r = c.route || (k.indexOf("auto:") === 0 ? k.split(":")[1] : "site-wide");
      (byRoute[r] = byRoute[r] || []).push({ key: k, kind: c.kind || "text", orig: c.orig || "", now: t[k] });
    });
    var plain = function (h) { return String(h || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(); };
    var out = ["# Copy edits — " + document.title,
               "",
               "Only the strings that were changed. " + keys.length + (keys.length === 1 ? " edit" : " edits") +
               " across " + Object.keys(byRoute).length + (Object.keys(byRoute).length === 1 ? " page" : " pages") + ".",
               "Leave the key lines alone; edit the **Now** lines and send this back.",
               ""];
    Object.keys(byRoute).sort().forEach(function (r) {
      out.push("## " + r, "");
      byRoute[r].forEach(function (e) {
        out.push("### " + e.kind + " · `" + e.key + "`");
        if (e.orig) out.push("- Was: " + plain(e.orig));
        out.push("- Now: " + plain(e.now));
        out.push("");
      });
    });
    if (imgs.length) {
      out.push("## Photos replaced", "");
      imgs.forEach(function (k) {
        var alt = (state.data.images[k] || {}).alt || "";
        out.push("- `" + k + "`" + (alt ? " — alt text: " + alt : ""));
      });
      out.push("");
    }
    if (styles.length) {
      out.push("## Per-element styling", "");
      styles.forEach(function (k) {
        out.push("- `" + k + "` — " + JSON.stringify(state.data.styles[k]));
      });
      out.push("");
    }
    if (Object.keys(theme).length) {
      out.push("## Theme tokens", "");
      each(theme, function (k, v) { out.push("- `" + k + "` → " + v); });
      out.push("");
    }
    out.push("---", "", "Machine-readable copy of the same edits:", "", "```json",
             JSON.stringify({ version: 2, text: t, styles: state.data.styles, theme: theme }, null, 2), "```", "");
    download("copy-edits.md", out.join("\n"), "text/markdown");
    toast("Copy-edit list downloaded.");
  }

  /* THE EXPORT THAT GETS A PHOTO OUT OF THE DATABASE — item 3, SDD IMAGES, 9 August 2026.
     Nicholas's ruling, in his own words: "I need the photos to be in the public repo."

     Reads ONLY state.data.images — the override image store this file already owns end to
     end (storeImage()/buildImgToolbar() above populate it; nothing else in this file writes
     to it). THE BOUNDARY IS STRUCTURAL, NOT A PROMISE: the member profile-photo actions and
     their own store (a different tier, a different size ceiling, a `photo:`-prefixed row
     server-side and a separate map in the Mock — see netlify/actions/content.mjs and app.js
     for both by their own names) are not imported, not called and not read by this file —
     grep it for those two action names or that map's name and nothing answers. There is no
     variable in this function, or reachable from it, that a profile photo could ever be
     sitting in. The one line below that reads the export's entire input says so on its own:
     `var imgs = state.data.images || {};` — there is no second source to have gotten wrong.

     One JSON file, one entry per override image — key, alt text, a suggested filename derived
     from the key (repo/scripts/unpack_override_images.py writes it under that name on the way
     back in), and the data URL. Nothing else.

     THIS DOES NOT PUT A PHOTO IN THE REPOSITORY BY ITSELF. The real, production photos live
     only in the database this container cannot reach; this produces the file a person still
     has to download from the live site and hand to a later session to unpack and commit —
     see ops/sdd/IMAGES-report.yml's own last-mile note. */
  function downloadReplacedImages() {
    var imgs = state.data.images || {};
    var keys = Object.keys(imgs);
    if (!keys.length) { toast("No replaced photos to export yet."); return; }
    var used = {};
    var out = keys.map(function (k) {
      var d = imgs[k] || {};
      var dataUrl = d.src || (d.dataB64 ? "data:image/jpeg;base64," + d.dataB64 : "");
      var ext = /^data:image\/png;base64,/i.test(dataUrl) ? "png" : "jpg";
      var base = String(k).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "image";
      var filename = base + "." + ext;
      var n = used[filename] || 0; used[filename] = n + 1;
      if (n) { filename = base + "-" + (n + 1) + "." + ext; used[filename] = 1; }
      return { key: k, alt: d.alt || "", filename: filename, dataUrl: dataUrl };
    });
    download("replaced-photos.json", JSON.stringify({ version: 1, images: out }, null, 2), "application/json");
    toast(out.length === 1 ? "1 replaced photo downloaded." : out.length + " replaced photos downloaded.");
  }

  function downloadHtml() {
    var root = semanticClone(document.documentElement);
    qa(".el-ui", root).forEach(function (n) { n.remove(); });
    qa("#el-css", root).forEach(function (n) { n.remove(); });
    qa("[contenteditable]", root).forEach(function (n) { n.removeAttribute("contenteditable"); });
    root.querySelector("body").classList.remove("el-editing");
    var tag = root.querySelector("#edit-overrides");
    if (!tag) {
      tag = document.createElement("script");
      tag.id = "edit-overrides"; tag.type = "application/json";
      var body = root.querySelector("body"); body.insertBefore(tag, body.firstChild);
    }
    tag.textContent = JSON.stringify(state.data);
    download((location.pathname.split("/").pop() || "index.html").replace(/\.html?$/i, "") + "-edited.html",
      "<!DOCTYPE html>\n" + root.outerHTML, "text/html");
  }
  /* Saving no longer closes edit mode. It used to, because on the worker tier the only way to
     see the result was a reload — but on this deployment it meant a director who saved
     half-way through a page was thrown out of editing and had to find their place again, and
     the "saved" confirmation they were owed vanished with the bar it was written on. Save
     says saved and stays; Done is the way out. */
  function flashEdited(el) {
    if (!el || !el.isConnected) return;
    try { el.scrollIntoView({ block: "center" }); } catch (e) { el.scrollIntoView(); }
    el.classList.add("el-found");
    setTimeout(function () { el.classList.remove("el-found"); }, 2400);
  }
  function publish(e) {
    var btn = e && e.target;
    if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
    setSaveState("saving");
    var edited = state.curEl;
    return sendData().then(function (good) {
      if (btn) { btn.disabled = false; btn.textContent = CFG.saveFn ? "Save for everyone" : "Publish"; }
      if (good && !CFG.onExit) flashEdited(edited);
      return good;
    });
  }
  /* Used by the unsaved-changes prompt, which needs the answer rather than the side effects. */
  function publishNow() { return sendData(); }
  /* Resolved when it is needed, not frozen at load: the host owns persistence and is entitled
     to re-point it — an offline queue, a different endpoint, a deliberately failing stub. */
  function hostSave() { return (window.EDIT_CONFIG && window.EDIT_CONFIG.saveFn) || CFG.saveFn; }
  /* C5-1 · the buckets a delta covers. `blocks` is handled alongside these but separately —
     see buildChangesDelta() — because it is one atomic structure, not a key->value map. */
  var CHANGE_BUCKETS = ["text", "links", "icons", "styles"];
  function hasKey(o, k) { return Object.prototype.hasOwnProperty.call(o || {}, k); }
  function sameValue(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if (typeof a === "object" || typeof b === "object") {
      try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
    }
    return false;
  }
  /* THE DELTA. What actually changed THIS session, relative to state.base — the last state
     known to match the server — never the whole bucket. Each entry carries the new value (or
     null, for a deletion the server must round-trip as a deletion, not an empty string) and
     the RAW value this key held in state.base. Raw, not a digest: this file stays
     digest-agnostic on purpose, the same way it already stays backend-agnostic — the host's
     saveFn (repo/assets/js/app.js) turns a raw base into the short digest that actually goes
     on the wire, using the same algorithm netlify/lib/merge.mjs's digest() uses, so the two
     sides are comparing the same thing. A key neither side ever mentions here never reaches
     the host at all, which is what keeps an untouched key untouched end to end. */
  function buildChangesDelta() {
    var out = {};
    CHANGE_BUCKETS.forEach(function (bucket) {
      var cur = state.data[bucket] || {}, base = state.base[bucket] || {};
      var seen = {}, bd = {};
      Object.keys(cur).concat(Object.keys(base)).forEach(function (k) { seen[k] = 1; });
      Object.keys(seen).forEach(function (k) {
        var curV = hasKey(cur, k) ? cur[k] : undefined;
        var baseV = hasKey(base, k) ? base[k] : undefined;
        if (sameValue(curV, baseV)) return;
        bd[k] = { value: curV === undefined ? null : curV, base: baseV === undefined ? null : baseV };
      });
      if (Object.keys(bd).length) out[bucket] = bd;
    });
    /* blocks: one pseudo-key ("state") standing for the whole hidden/order/clones/nseq
       structure — hide, reorder and duplicate can touch several of those in one go, and
       merging them independently could recombine two people's edits into a state neither of
       them chose. Sent only when something under it actually changed. */
    if (!sameValue(state.data.blocks, state.base.blocks)) {
      out.blocks = { state: { value: state.data.blocks, base: state.base.blocks } };
    }
    return out;
  }
  /* { bucket: { key: currentValue } } -> a flat list, for the conflict dialog and for
     counting whether this save was fully clean. */
  function flattenConflicts(conflicts) {
    var list = [];
    each(conflicts || {}, function (bucket, byKey) {
      each(byKey || {}, function (key, current) { list.push({ bucket: bucket, key: key, current: current }); });
    });
    return list;
  }
  /* Requirement 5 — THE STALE SNAPSHOT, closed. `res.overrides` is the server's FULL current
     truth, returned from the very save that just ran (the chosen mechanism — the alternative
     the brief allows, a second read, would be one more round trip for no benefit here). Every
     key any of these buckets know about — applied, conflicted, or never touched by this
     client at all — is folded back into state.base, so the NEXT save's delta is computed
     against reality instead of whatever was true when this tab last loaded. A CONFLICTED key's
     state.data is left exactly as the person typed it — that is the point of showing them the
     conflict — but its base moves to the current server value, so "Replace with mine" only
     has to resend; the base it needs is already sitting there waiting. A key this client never
     touched but somebody else changed is adopted into both state.base AND state.data, which is
     the other half of requirement 5: this tab's own display catches up too, not just its
     bookkeeping. */
  function absorbSaveResult(res) {
    var srv = res && res.overrides; if (!srv) return;
    var fresh = normalizeData(srv);
    var conflicts = (res && res.conflicts) || {};
    CHANGE_BUCKETS.forEach(function (bucket) {
      var confl = conflicts[bucket] || {};
      var seen = {};
      Object.keys(state.base[bucket] || {}).forEach(function (k) { seen[k] = 1; });
      Object.keys(fresh[bucket] || {}).forEach(function (k) { seen[k] = 1; });
      Object.keys(state.data[bucket] || {}).forEach(function (k) { seen[k] = 1; });
      Object.keys(seen).forEach(function (k) {
        var has = hasKey(fresh[bucket], k);
        if (hasKey(confl, k)) {
          if (has) state.base[bucket][k] = fresh[bucket][k]; else delete state.base[bucket][k];
          return;                                  // state.data stays exactly what the person typed
        }
        if (has) { state.base[bucket][k] = fresh[bucket][k]; state.data[bucket][k] = fresh[bucket][k]; }
        else { delete state.base[bucket][k]; delete state.data[bucket][k]; }
      });
    });
    /* SDD IMAGES, 9 August 2026 — images reconciles too, same "adopt what the server still
       has, drop what it no longer has" rule as the four buckets above, but run on its own
       rather than folded into CHANGE_BUCKETS: that array is also what buildChangesDelta()
       reads to decide what counts as a pending per-key edit, and images has never gone
       through that digest/base path — it is read and sent as one whole snapshot, unchanged by
       this fix (see saveFn in app.js) — so folding it in there would start diffing image
       bytes on every keystroke for no reader of the result. images never appears in
       `conflicts` either (it has never gone through mergeBucket()), so every key here takes
       the plain adopt-or-drop rule with nothing to special-case. This is the fix for the
       drift FACT 1 named: this tab's own copy of `images` now catches up to the server's
       truth after every save instead of staying stuck at whatever it was when this tab last
       loaded — which is what let a later save from this same tab silently omit a key someone
       else had added. */
    var freshImages = fresh.images || {};
    var seenImages = {};
    Object.keys(state.base.images || {}).forEach(function (k) { seenImages[k] = 1; });
    Object.keys(freshImages).forEach(function (k) { seenImages[k] = 1; });
    Object.keys(state.data.images || {}).forEach(function (k) { seenImages[k] = 1; });
    Object.keys(seenImages).forEach(function (k) {
      if (hasKey(freshImages, k)) { state.base.images[k] = freshImages[k]; state.data.images[k] = freshImages[k]; }
      else { delete state.base.images[k]; delete state.data.images[k]; }
    });
    /* The removals this save reported are now applied server-side (unconditionally — images
       never conflicts), so the local list that produced them is spent; keeping it around
       would only resend already-actioned keys on the next save (harmless — kvDel on a key
       that is already gone is a no-op — but stale bookkeeping all the same). */
    state.imagesRemoved = [];
    var blocksConflict = conflicts.blocks && hasKey(conflicts.blocks, "state");
    state.base.blocks = fresh.blocks;
    if (!blocksConflict) state.data.blocks = fresh.blocks;
    applyAll();
  }
  /* Recomputes state.dirty/the save-state label from what is ACTUALLY still pending, rather
     than toggling a flag by hand — used after a conflict is resolved, when some keys may now
     match state.base again and others may not. */
  function refreshDirtyState() {
    var d = buildChangesDelta();
    var pending = Object.keys(d).some(function (b) { return Object.keys(d[b]).length; });
    state.dirty = pending;
    setSaveState(pending ? "dirty" : "clean");
  }
  var bucketLabel = { text: "Text", links: "Link destination", icons: "Icon", styles: "Style", blocks: "Layout" };
  function conflictValueHtml(bucket, v) {
    if (v == null) return "<em>Removed</em>";
    if (bucket === "text") return String(v);        // already sanitizeHTML'd server-side — safe to render
    if (bucket === "styles" && v && typeof v === "object" && !Array.isArray(v)) {
      var lines = Object.keys(v).map(function (p) {
        var val = String(v[p]);
        var sw = /^\s*(#|rgb|hsl)/i.test(val) ? ' <span style="display:inline-block;width:12px;height:12px;border:1px solid #999;border-radius:3px;background:' + esc(val) + ';vertical-align:-1px"></span>' : "";
        return esc(p) + ": " + esc(val) + sw;
      });
      return lines.length ? lines.join("<br>") : "<em>Nothing set</em>";
    }
    if (bucket === "icons" && typeof v === "string") return sanitizeSvg(v);
    try { return esc(typeof v === "string" ? v : JSON.stringify(v)); } catch (e) { return esc(String(v)); }
  }
  /* THE ONE CONFLICT DIALOG — C5-2, 7 August 2026. REQUIREMENT 5: the Notice document editor
     (repo/assets/js/app.js, a separate closure that can only reach this file through
     window.EDIT_LAYER) stops on a real clash exactly the way this one already does, and reuses
     THIS rendering rather than growing a second dialog. renderConflictDialog() below is the
     generic half — the overlay, the heading, the one fixed body sentence, the per-row layout
     and the two buttons — parameterised over `rows` so it knows nothing about buckets, keys,
     sections or ids; showConflicts() just underneath it is now a thin wrapper supplying the
     override editor's own rows, and is BYTE-FOR-BYTE the same dialog it always rendered (see
     that function's own comment for why the label stays identical after the split).

     REQUIREMENT 6, THE ONE COPY CORRECTION IN THIS TASK, LANDS HERE, WHICH IS WHY IT LANDS FOR
     BOTH CALLERS AT ONCE: the body used to read, in two forms —
         "One change landed on top of someone else's edit to the exact same thing."
         "{n} changes each landed on top of someone else's edit to the exact same thing."
     — and that was wrong the dangerous way: nothing landed on top of anything, the save was
     STOPPED, which is the whole point, and a director reading it would think they had already
     clobbered a colleague. It is now the ONE sentence the brief gives verbatim, with no
     singular/plural branch — "change nothing else about the dialog's wording" is read here as
     meaning the conditional itself goes, not just the words inside it. CONFLICT_MSG — the
     banner text, and the dialog's aria-label — is UNCHANGED. */
  function renderConflictDialog(rows, onDone) {
    var resend = false;
    overlay(function (box, close) {
      box.appendChild(mk("p", "el-h", CONFLICT_MSG));
      box.appendChild(mk("p", "el-dim",
        "Someone else changed this same wording while you had it open. Nothing has been overwritten — pick the version to keep."));
      function finishIfDone() {
        if (box.querySelector(".el-conflictrow")) return;
        close();
        if (onDone) onDone(resend);
      }
      if (rows.length > 1) {
        box.appendChild(bigBtn("Keep theirs for all", function () {
          rows.forEach(function (c) { if (c.onKeep) c.onKeep(); });
          qa(".el-conflictrow", box).forEach(function (r) { r.remove(); });
          finishIfDone();
        }));
        box.appendChild(bigBtn("Replace with mine for all", function () {
          rows.forEach(function (c) { if (c.onReplace) c.onReplace(); });
          resend = true;
          qa(".el-conflictrow", box).forEach(function (r) { r.remove(); });
          finishIfDone();
        }));
      }
      rows.forEach(function (c) {
        var row = mk("div", "el-conflictrow");
        var info = mk("div");
        info.innerHTML =
          '<p class="el-lbl">' + esc(c.label) + '</p>' +
          (c.subLabel ? '<p class="el-dim" style="margin:0 0 6px"><code>' + esc(c.subLabel) + '</code></p>' : '') +
          '<p class="el-lbl" style="font-weight:400">Now stored</p>' +
          '<div class="el-conflictval">' + c.theirsHtml + '</div>' +
          '<p class="el-lbl" style="font-weight:400">What you typed</p>' +
          '<div class="el-conflictval">' + c.mineHtml + '</div>';
        row.appendChild(info);
        row.appendChild(bigBtn("Keep theirs", function () {
          if (c.onKeep) c.onKeep();
          row.remove();
          finishIfDone();
        }));
        row.appendChild(bigBtn("Replace with mine", function () {
          if (c.onReplace) c.onReplace();
          resend = true;
          row.remove();
          finishIfDone();
        }));
        box.appendChild(row);
      });
    }, { label: CONFLICT_MSG, icon: "i-copy" });
  }
  /* list is flattenConflicts()'s output — usually one entry, but every conflicting key in this
     save gets its own row so nothing is silently dropped. Two choices, per key, exactly as the
     brief rules: "Keep theirs" adopts the current stored value (and nothing is sent for that
     key again); "Replace with mine" moves this key's base to the current stored value and
     resends — landing on the second attempt, because the base now matches what the server
     holds. No attribution anywhere in this dialog, by the same ruling that keeps it off the
     page the rest of the time. */
  function showConflicts(list) {
    var rows = list.map(function (c) {
      var mine = (state.data[c.bucket] || {})[c.key];
      return {
        label: (bucketLabel[c.bucket] || c.bucket) + " — " + ((state.ctx[c.key] || {}).kind || "text") +
               (((state.ctx[c.key] || {}).route) ? " · " + (state.ctx[c.key] || {}).route : ""),
        subLabel: c.key,
        theirsHtml: conflictValueHtml(c.bucket, c.current),
        mineHtml: conflictValueHtml(c.bucket, mine),
        onKeep: function () {
          if (c.current == null) delete state.data[c.bucket][c.key]; else state.data[c.bucket][c.key] = c.current;
          state.base[c.bucket][c.key] = c.current;
          applyAll();
        },
        onReplace: function () {
          state.base[c.bucket][c.key] = c.current;
        }
      };
    });
    renderConflictDialog(rows, function (resend) {
      refreshDirtyState();
      if (resend) { setSaveState("saving"); sendData(); }
    });
  }
  function sendData() {
    var fn = hostSave();
    var delta = buildChangesDelta();
    /* SDD IMAGES, 9 August 2026 — a key can be tracked as removed and then replaced with a
       fresh address before the next save (Reset, then Address…, on the same image, in
       the same session): state.data.images is the truth of what should exist NOW, so a key it
       still holds is dropped from the outgoing removal list here rather than trusted to
       server-side ordering — this client is the one place both lists are known together. */
    var imagesRemoved = state.imagesRemoved.filter(function (k) { return !hasKey(state.data.images, k); });
    var send = fn
      ? fn(state.data, delta, imagesRemoved)
      : post({ action: "save", email: state.creds.email, password: state.creds.password, changes: state.data });
    return send
      .then(function (res) {
        if (res && res.ok) {
          var droppedList = (res.dropped || []).filter(Boolean);
          if (droppedList.length) {
            var keepTyped = [];
            droppedList.forEach(function (dEnt) {
              var ci = String(dEnt).indexOf(":");
              if (ci < 0) return;
              var kind = String(dEnt).slice(0, ci), dk = String(dEnt).slice(ci + 1);
              var bk = kind === "text" ? "text" : kind === "linkaddr" ? "links" : kind === "image" ? "images" :
                       kind === "theme" ? "theme" : kind === "styles" ? "styles" : kind === "icons" ? "icons" : null;
              if (bk && state.data[bk] && hasKey(state.data[bk], dk)) keepTyped.push([bk, dk, state.data[bk][dk]]);
            });
            absorbSaveResult(res);
            keepTyped.forEach(function (t) { state.data[t[0]][t[1]] = t[2]; });
            state.dirty = true;
            writeDraft();
            setSaveState("failed");
            toast(droppedList.length + (droppedList.length === 1 ? " edit was" : " edits were") + " not saved. Your draft is saved.");
            return false;
          }
          absorbSaveResult(res);
          var confl = flattenConflicts(res.conflicts);
          if (confl.length) {
            setSaveState("conflict");
            showConflicts(confl);
            return false;
          }
          state.dirty = false;
          dropDraft();
          setSaveState("saved");
          toast(CFG.saveFn ? "Saved. Everyone sees this now." : "Published. The live site updates in about a minute.");
          return true;
        }
        /* A refusal is not a lost draft, and the label has to say so or the next thing
           somebody does is close the tab. */
        setSaveState("failed");
        toast(((res && res.error) || "Unable to Save. Nothing was changed.") + " Your draft is saved.");
        return false;
      })
      .catch(function (e) {
        setSaveState("failed");
        toast("Unable to Save. Nothing was changed. Your draft is saved on this computer.");
        return false;
      });
  }
  /* The editor never guessed out loud what state the work was in — there was a "· draft
     saved" flicker and nothing else, so "did that save?" had no answer on screen. */
  function clock() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }
  /* C5-1 · Written once, 31 July 2026 or earlier, and never wired to anything that set
     data-state="conflict" until this task — see showConflicts() below, the one place that
     now sets it. One string, read by both, so the banner and the dialog it opens never say
     it two different ways. */
  var CONFLICT_MSG = "Someone else saved first — review before saving";
  var DELTA_LABEL = { text: "text", links: "links", icons: "icons", styles: "styles", blocks: "layout" };
  function changesSummary() {
    var d = buildChangesDelta(), parts = [], total = 0;
    Object.keys(d).forEach(function (b) {
      var n = Object.keys(d[b]).length;
      if (!n) return;
      total += n;
      parts.push(n + " " + (DELTA_LABEL[b] || b));
    });
    return { total: total, text: parts.join(", ") };
  }
  function dirtyLabel() {
    var s = changesSummary();
    return s.total ? "Unsaved changes — " + s.text : "Unsaved changes";
  }
  function setSaveState(kind) {
    state.saveState = kind;
    var n = q(".el-savestate");
    if (!n) return;
    n.setAttribute("data-state", kind);
    n.textContent =
      kind === "saving" ? "Saving…" :
      kind === "saved" ? "Saved for everyone · " + clock() :
      kind === "failed" ? "Save failed — your draft is saved" :
      kind === "conflict" ? CONFLICT_MSG :
      kind === "dirty" ? dirtyLabel() : "No changes yet";
  }
  /* NOTHING DIRTY, NOTHING PARKED (4 October 2026). The write is debounced by 400ms, and a save that
     succeeds inside that window drops the draft FIRST and is then followed by this write, which
     parks the just-saved edit again — so the next visit offered "Unsaved changes from earlier" for
     work that was saved. Found by the AD4OCT-2 proof: type a label, press Save for everyone at
     once, reload. A successful save clears `state.dirty`, so the late write now does nothing. */
  var saveDraft = debounce(function () {
    if (!state.dirty) return;
    writeDraft();
  }, 400);
  function markDirty() { state.dirty = true; setSaveState("dirty"); saveDraft(); }

  /* The recovery path existed and was switched off on this deployment: afterLoad() only
     restores a draft when there is no saveFn, and there always is one here. It is back on,
     as an OFFER rather than a silent restore — a draft applied without asking looks like the
     site changed on its own. */
  function offerDraft() {
    if (!(CFG.saveFn && CFG.loadFn)) return;
    var d = readDraft();
    if (!d) return;
    if (state.dirty) return;
    var nd = normalizeData(d);
    var n = 0;
    ["text", "links", "images", "icons", "styles", "theme"].forEach(function (b) { n += Object.keys(nd[b] || {}).length; });
    if (nd.blocks && (nd.blocks.hidden.length || Object.keys(nd.blocks.order).length || nd.blocks.clones.length)) n += 1;
    if (!n) return;
    overlay(function (box, close) {
      box.innerHTML = '<p class="el-h">Unsaved changes from earlier</p>' +
        '<p class="el-dim">This computer still holds ' + n + (n === 1 ? " change" : " changes") +
        ' you made on this page and never saved.</p>';
      box.appendChild(bigBtn("Put them back", function () {
        mergeData(d); applyDraftRemoved(); applyAll(); armAll(); state.dirty = true; setSaveState("dirty"); close();
      }));
      box.appendChild(bigBtn("Throw them away", function () { dropDraft(); close(); }));
    }, { label: "Unsaved changes from earlier", icon: "i-clock" });
  }

  /* Closing the tab, reloading, or following an external link used to lose the draft in
     silence — grep for beforeunload returned zero. */
  window.__EL_UNLOAD_GUARD__ = true;
  window.addEventListener("beforeunload", function (e) {
    if (!state.editing || !state.dirty) return;
    e.preventDefault();
    e.returnValue = "";
    return "";
  });

  /* ====================== UI WIDGETS + CSS ====================== */

  function cmdBtn(label, fn, title) {
    var b = mk("button", "el-tbtn", label); b.type = "button"; b.title = title || label;
    b.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keep text selection
    b.addEventListener("click", function (e) { e.preventDefault(); fn(); });
    return b;
  }
  function chipBtn(label, title, fn) {
    var b = mk("button", "el-chip", label); b.type = "button"; b.title = title;
    b.addEventListener("click", function (e) { e.stopPropagation(); fn(); });
    return b;
  }
  function barBtn(label, fn, cls) {
    var b = mk("button", "el-barbtn" + (cls ? " " + cls : ""), label); b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function bigBtn(label, fn) {
    var b = mk("button", "el-big", label); b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function sep() { return mk("span", "el-sep"); }
  function swatchBtn(label, title, apply, currentFn) {
    var wrap = mk("span", "el-swatchwrap");
    var b = cmdBtn(label, function () {
      var pop = wrap.querySelector(".el-swatches");
      if (pop) { closePop(pop); return; }
      pop = mk("div", "el-swatches");
      function closePop(p2) {
        if (p2._esc) document.removeEventListener("keydown", p2._esc, true);
        p2.remove();
      }
      /* WF265 item 168 — the swatch already in use carries a ring and its token name,
         so "already brand red" is read instead of re-applied blind. */
      var curHex = "";
      if (currentFn) { try { curHex = currentFn(); } catch (e) { curHex = ""; } }
      var colors = (TOKENS && TOKENS.colors || []).filter(function (t) { return t.value; });
      if (!colors.length) colors = ["#111111", "#555555", "#ffffff", "#b60000", "#0479a8", "#346b4f"];
      colors.forEach(function (c) {
        var s = mk("button", "el-swatch"); s.type = "button";
        s.style.background = c.value || c; s.title = (c.name ? c.name + " — " : "") + (c.value || c);
        if (curHex) {
          var hx = ""; try { hx = toHex(c.value || c); } catch (e) { hx = ""; }
          if (hx && hx.toLowerCase() === curHex.toLowerCase()) { s.setAttribute("aria-pressed", "true"); s.title += " (in use)"; }
        }
        s.addEventListener("mousedown", function (e) { e.preventDefault(); });
        s.addEventListener("click", function () { apply(c.value || c); closePop(pop); });
        pop.appendChild(s);
      });
      if (state.advanced) {
        var free = mk("input"); free.type = "color"; free.title = "Any color";
        free.addEventListener("input", function () { apply(free.value); });
        pop.appendChild(free);
      }
      var clear = mk("button", "el-swatch el-swclear", "✕"); clear.type = "button"; clear.title = "Clear";
      clear.addEventListener("click", function () { apply(""); closePop(pop); });
      pop.appendChild(clear);
      wrap.appendChild(pop);
      /* WF265 item 169 — Escape closes the popover and returns focus to its button
         (any other toolbar action closes it too — see showToolbar). */
      pop._esc = function (e) {
        if (e.key !== "Escape") return;
        e.preventDefault(); e.stopPropagation();
        closePop(pop); b.focus();
      };
      document.addEventListener("keydown", pop._esc, true);
    }, title);
    wrap.appendChild(b);
    return wrap;
  }
  function fontSelect(el) {
    var s = mk("select", "el-font");
    var opt0 = document.createElement("option"); opt0.textContent = "Font (default)"; opt0.value = ""; s.appendChild(opt0);
    (TOKENS.fonts || []).forEach(function (f) {
      var o = document.createElement("option"); o.value = f.stack || f.value || f; o.textContent = f.name || f;
      s.appendChild(o);
    });
    /* WF265 item 167 — the picker opens on the font the element already carries, and
       the blank option clears the font-family override on its own (it used to do
       nothing, so the only way back was a full-element Reset). */
    var key = keyOf(el);
    var sm = key && state.data.styles[key];
    var override = (sm && typeof sm === "object" && !Array.isArray(sm)) ? sm["font-family"] : null;
    var cur = override || getComputedStyle(el).fontFamily || "";
    var matched = "";
    Array.prototype.forEach.call(s.options, function (o) { if (o.value && cur && cur.indexOf(o.value) === 0) matched = o.value; });
    if (matched) s.value = matched;
    else if (cur) opt0.textContent = "Font — " + cur.split(",")[0].replace(/["']/g, "");
    s.addEventListener("change", function () {
      if (s.value) { setStyle(el, "font-family", s.value); return; }
      if (key && state.data.styles[key] && typeof state.data.styles[key] === "object") {
        (state.styleHist[key] = state.styleHist[key] || []).push({ prop: "font-family", prev: state.data.styles[key]["font-family"] });
        delete state.data.styles[key]["font-family"];
        if (!Object.keys(state.data.styles[key]).length) delete state.data.styles[key];
      }
      el.style.removeProperty("font-family");
      markDirty();
    });
    return s;
  }
  function numInput(val, fn) {
    var i = mk("input", "el-num"); i.type = "number"; i.min = 8; i.max = 200; i.value = val;
    i.addEventListener("change", function () { fn(parseFloat(i.value) || val); });
    return i;
  }
  function textInputBtn(label, placeholder, fn, prefill) {
    var b = cmdBtn(label, function () {
      var row = state.toolbarEl.querySelector(".el-linkrow");
      if (row) row.remove();
      row = mk("div", "el-linkrow");
      var inp = mk("input"); inp.type = "text"; inp.placeholder = prefill ? "" : placeholder;
      if (prefill) inp.value = placeholder;
      var go = mk("button", null, "Apply"); go.type = "button";
      go.addEventListener("click", function () { fn(inp.value); row.remove(); });
      /* WF265 item 185 — Enter applies, as the picture-address panel's box already does. */
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); fn(inp.value); row.remove(); } });
      row.appendChild(inp); row.appendChild(go);
      state.toolbarEl.appendChild(row); inp.focus();
    }, label);
    return b;
  }
  function rangeInput(val, min, max, fn) {
    var i = mk("input", "el-range"); i.type = "range"; i.min = min; i.max = max; i.value = val; i.title = "Width %";
    i.addEventListener("input", function () { fn(i.value); });
    return i;
  }
  function positionNear(tb, el) {
    var r = el.getBoundingClientRect();
    /* INSIDE A DIALOG THE TOOLBAR IS FIXED, in viewport coordinates. A modal <dialog> is itself
       position:fixed, so an absolute child would be placed against the dialog's box rather than
       the page — and the page behind it is pinned, so window.scrollY is not the offset it was. */
    if (tb.parentNode && tb.parentNode !== document.body) {
      tb.style.position = "fixed";
      var vw = document.documentElement.clientWidth;
      /* The save bar rides the TOP of a dialog (intranet.css says why) and wraps to several rows
         on a phone, so the floor is its lower edge, not the viewport's — otherwise the toolbar
         covers Done. */
      var bar = tb.parentNode.querySelector(".el-bar");   /* a docked bar sits inside the pop-up's frame (AD4OCT-1) */
      var floor = bar ? bar.getBoundingClientRect().bottom + 4 : 4;
      var ft = r.top - tb.offsetHeight - 10;
      if (ft < floor) ft = r.bottom + 10;
      tb.style.top = ft + "px";
      tb.style.left = Math.max(8, Math.min(r.left, vw - tb.offsetWidth - 8)) + "px";
      return;
    }
    var top = window.scrollY + r.top - tb.offsetHeight - 10;
    if (top < window.scrollY + 4) top = window.scrollY + r.bottom + 10;
    tb.style.top = top + "px";
    tb.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - tb.offsetWidth - 8)) + "px";
  }
  function injectCss() {
    if (document.getElementById("el-css")) return;
    var s = document.createElement("style"); s.id = "el-css";
    s.textContent =
      "[data-edit-hidden='1']{display:none!important}" +
      "body.el-editing [data-edit-hidden='1']{display:revert!important;opacity:.35;filter:grayscale(.8)}" +
      "body.el-editing [data-edit],body.el-editing [data-cms]{outline:2px dashed var(--edit-accent,#c46);outline-offset:2px;min-height:1em}" +
      "body.el-editing [data-edit-img],body.el-editing [data-cms-img],body.el-editing [data-edit-icon]{outline:2px dashed var(--edit-accent,#c46);outline-offset:2px;cursor:pointer}" +
      "body.el-editing [data-edit-icon]:empty{display:inline-block;min-width:24px;min-height:24px;background:rgba(0,0,0,.07)}" +
      "body.el-editing [data-block]{position:relative}" +
      /* THE PICTURE PENCIL. Numbers copied from components.css — a 28px disc inside a 44px
         target — but the rules are this file's own, because it is built to run on a page that
         has never heard of that stylesheet.
         `position:relative` on the parent is not cosmetic: 34 of the 94 picture parents on
         this site are position:static, and an absolute child of a static parent resolves
         against a distant ancestor and lands in the corner of the page.
         The offset is INSIDE the edge and the focus ring is inset, because all 94 of those
         parents compute overflow:hidden — anything overhanging is clipped away, and a focus
         ring that is clipped away is a keyboard user with no idea where they are.

         A BOTTOM CORNER, NOT A TOP ONE, AND THE REASON IS THE EDIT LAYER'S OWN CHROME.
         onHoverBlock() draws .el-chips — move up, move down, duplicate, hide — inside the
         block's TOP-right corner, on document.body, at z-index 99986. MEASURED, by hovering
         each picture the way a person does before reaching for it, then asking the document
         what is actually under that point:

             top-right     1 of 14 pencils reachable by mouse
             top-left      7 of 14
             bottom-left  13 of 14
             bottom-right 13 of 14

         Top-right is the placement this patch shipped with and it is the worst of the four.
         Top-left is not the fix either: the pill MEASURES 149x40 and the six gallery
         thumbnails are 110x110 blocks, so the pill is wider than the picture and blankets
         both top corners at once. Raising z-index does not rescue a top corner — the pencil
         sits under a transformed ancestor, so its z-index cannot compete with a body-level
         node however large the number, which was tried at 99987 and measured no different.
         Between the two bottom corners, both reach 13 of 14 and the last one is a sub-nav
         bar over one picture's lower edge; bottom-right is the one Nicholas chose, 17 August
         2026, because bottom-left lands against the description text on the wide pictures.

         AND NOTE WHY NONE OF THIS SHOWED UP: the keyboard reaches all 14 in every placement,
         and verify_image_pencil.mjs reads the pencils without a mouse ever crossing them, so
         it reported clickableOnScreen 2/2 on a control that was dead to a mouse in 13 places.
         A hover-drawn overlay is invisible to a probe that never hovers. */
      "body.el-editing .el-imgwrap{position:relative}" +
      ".el-imgpencil{position:absolute;bottom:4px;right:4px;z-index:40;width:44px;height:44px;" +
        "padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}" +
      ".el-imgpencil-d{width:28px;height:28px;display:grid;place-items:center;border-radius:50%;" +
        "background:#fff;border:1px solid rgba(20,18,18,.22);color:#1f1f1f;" +
        "box-shadow:0 1px 3px rgba(20,18,18,.28)}" +
      ".el-imgpencil:hover .el-imgpencil-d{background:var(--edit-accent,#c46);border-color:var(--edit-accent,#c46);color:#fff}" +
      ".el-imgpencil:focus-visible{outline:0}" +
      ".el-imgpencil:focus-visible .el-imgpencil-d{outline:3px solid #1f1f1f;outline-offset:2px}" +

      ".el-editbtn{position:fixed;right:16px;bottom:16px;z-index:99990;min-height:48px;padding:0 22px;border:0;border-radius:999px;background:var(--edit-ui,#1f1f1f);color:#fff;font:700 15px/1 var(--font-body);cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.3)}" +
      ".el-bar{position:fixed;left:0;right:0;bottom:0;z-index:99980;background:var(--edit-ui,#1f1f1f);color:#fff;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:10px;font:14px/1.2 var(--font-body)}" +
      ".el-barlabel{font-weight:800}" +
      ".el-navlock{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 6px;font:600 13px/1.2 var(--font-body);cursor:pointer}" +
      ".el-navlock input{appearance:none;-webkit-appearance:none;width:42px;height:24px;border-radius:999px;background:var(--status-warn-ink);border:1px solid var(--status-warn-ink);position:relative;cursor:pointer;flex:none;margin:0;box-sizing:border-box}" +
      ".el-navlock input::after{content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff}" +
      ".el-navlock input:checked{background:var(--status-ok);border-color:var(--status-ok)}" +
      ".el-navlock input:checked::after{left:20px}" +
      ".el-barsep{width:1px;align-self:stretch;margin:4px 2px;background:rgba(255,255,255,.3)}" +

      /* A PHONE-WIDTH BAR IN TWO ROWS, not four: the status pill says it is editing, so the word
         goes; the switch keeps its short name on screen and its full name for a screen reader. */
      "@media (max-width:600px){.el-bar{gap:6px;padding:8px}.el-barlabel,.el-barsep{display:none}.el-savestate{min-width:0}" +
      ".el-navlock[data-short] .el-long{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
      ".el-navlock[data-short]::after{content:attr(data-short)}" +
      /* the button keeps its full words as its name; only what is painted is shortened */
      ".el-barbtn[data-short]{font-size:0!important}.el-barbtn[data-short]::after{content:attr(data-short);font:700 13px/1 var(--font-body)}" +
      ".el-barbtn,.el-barbtn.el-primary{padding:0 10px}}" +
      ".el-barbtn.el-discard{border-color:rgba(255,160,140,.7);color:#ffd8cf}" +
      ".el-barbtn.el-discard.el-danger{background:#B1380B;border-color:#B1380B;color:#fff}" +
      ".el-menu{position:fixed;z-index:99989;display:flex;flex-direction:column;gap:2px;min-width:220px;padding:6px;background:#fff;color:#111;border:1px solid #ddd;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.22)}" +
      ".el-menu .el-barbtn.el-menuitem{width:100%;text-align:left;color:#111;border:0;border-radius:7px;min-height:40px;padding:0 12px;background:transparent}" +
      ".el-menu .el-barbtn.el-menuitem:hover,.el-menu .el-barbtn.el-menuitem:focus-visible{background:#f0f0f0;outline:none}" +
      ".el-savestate{min-width:150px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.14);font:600 12px/1.6 var(--font-body)}" +
      ".el-savestate[data-state='dirty']{background:var(--status-warn-bg);color:var(--status-warn-ink)}" +
      ".el-savestate[data-state='saving']{background:rgba(255,255,255,.3)}" +
      ".el-savestate[data-state='saved']{background:var(--status-ok-bg);color:var(--status-ok-dark)}" +
      ".el-savestate[data-state='failed'],.el-savestate[data-state='conflict']{background:var(--status-danger-bg);color:var(--status-danger-ink)}" +
      ".el-linkpanel{display:block}.el-lbl{display:block;font:700 12px var(--font-body);margin:2px 0 4px}" +
      ".el-linkres{margin:5px 0 0;word-break:break-all}.el-linkmsg{margin:3px 0 0}" +
      ".el-openlink{background:#fff!important;color:#111!important;border:1px solid #ddd!important}" +
      ".el-barbtn{min-height:40px;padding:0 14px;border:1px solid rgba(255,255,255,.4);border-radius:8px;background:transparent;color:#fff;font:700 13px/1 var(--font-body);cursor:pointer}" +
      /* The save control is a PILL LIKE ITS NEIGHBOURS. It carries .el-primary so it reads as
         the primary action, but .el-primary is also the full-width block button used inside
         the panels and overlays (width:100%, 44px tall, 18px padding, no border) — and that
         width won here, because .el-barbtn declares none. Measured 2 August 2026: 1420px wide
         in a 1440px bar, an unstyled slab across a row of 68-131px pills. The two-class
         selector is the one place that knows the button is in the BAR, so it restates the
         pill's own metrics. Same collision the .el-iconrow line further down already patches
         for the icon panel; this is the second container to need it. */
      ".el-barbtn.el-primary{background:#fff;color:#111;border:1px solid #fff;width:auto;min-height:40px;padding:0 14px;font:700 13px/1 var(--font-body)}" +
      /* Clearance for the fixed bar, from the bar's own measured height (see measureBar).
         The fallback is a wrapped three-line bar, so a browser without the measurement still
         reaches the footer. */
      "body.el-editing{padding-bottom:var(--el-bar-h,224px)}" +
      ".el-toolbar{position:absolute;z-index:99985;display:flex;flex-wrap:wrap;gap:4px;align-items:center;background:#fff;color:#111;border:1px solid #ddd;border-radius:10px;padding:6px;box-shadow:0 8px 28px rgba(0,0,0,.18);max-width:min(94vw,560px);font:13px/1 var(--font-body)}" +
      ".el-tbtn{min-width:44px;min-height:44px;padding:0 8px;border:1px solid #e3e3e3;border-radius:7px;background:#fafafa;cursor:pointer;font:700 13px/1 var(--font-body)}" +
      ".el-tbtn:hover{background:#efefef}.el-sep{width:1px;height:22px;background:#e3e3e3;margin:0 3px}" +
      ".el-tbtn[aria-pressed='true']{background:#d7e3f8;border-color:#8fb0e8}" +
      ".el-sizeread{font:600 12px system-ui,sans-serif;color:#555;padding:0 2px}" +
      ".el-swatch[aria-pressed='true']{box-shadow:0 0 0 2px #fff,0 0 0 4px #111}" +
      ".el-chip[disabled]{opacity:.45;cursor:default}" +
      ".el-font,.el-num{min-height:44px;border:1px solid #e3e3e3;border-radius:7px;font:13px var(--font-body);padding:0 6px}.el-num{width:64px}" +
      ".el-range{width:110px}" +
      ".el-swatchwrap{position:relative;display:inline-block}" +
      ".el-swatches{position:absolute;top:38px;left:0;z-index:99987;display:flex;gap:5px;flex-wrap:wrap;background:#fff;border:1px solid #ddd;border-radius:9px;padding:7px;box-shadow:0 8px 24px rgba(0,0,0,.18);width:172px}" +
      ".el-swatch{width:26px;height:26px;border-radius:6px;border:1px solid rgba(0,0,0,.15);cursor:pointer}.el-swclear{background:#fff;font:700 12px var(--font-body)}" +
      ".el-chips{position:absolute;z-index:99986;display:flex;gap:5px;background:var(--edit-ui,#1f1f1f);border-radius:999px;padding:5px 7px;box-shadow:0 4px 14px rgba(0,0,0,.3)}" +
      ".el-chip{min-width:40px;min-height:40px;border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;cursor:pointer;font:700 14px/1 var(--font-body)}" +
      ".el-chip:hover{background:rgba(255,255,255,.3)}" +
      ".el-overlay{position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:24px}" +
      ".el-box{background:#fff;color:#111;border-radius:12px;padding:22px;max-width:420px;width:100%;max-height:82vh;overflow:auto;font:15px/1.5 var(--font-body)}" +
      ".el-box input[type=email],.el-box input[type=password],.el-box input[type=text]{width:100%;min-height:44px;padding:0 12px;border:1.5px solid #ddd;border-radius:8px;font:inherit;box-sizing:border-box;margin-bottom:10px}" +
      ".el-h{font-weight:800;font-size:17px;margin:0 0 12px}.el-err{min-height:18px;color:#b3261e;font-size:13px;margin:8px 0 0}" +
      ".el-primary{min-height:44px;padding:0 18px;border:0;border-radius:8px;background:#1f1f1f;color:#fff;font:700 14px var(--font-body);cursor:pointer;width:100%}" +
      ".el-big{display:block;width:100%;min-height:44px;margin:0 0 9px;border:1.5px solid #ddd;border-radius:9px;background:#fafafa;font:700 14px var(--font-body);cursor:pointer}" +
      /* WHITE ON #fafafa, AND IT WAS A CASCADE ACCIDENT. 16 September 2026, his screenshot of
         "Save changes and finish": that button is `.el-big.el-primary`. `.el-primary` sets
         background #1f1f1f and color #fff; `.el-big` sets background #fafafa and no colour at
         all; they are one class each, so specificity ties and SOURCE ORDER decides — `.el-big`
         is the next line down, so it takes the dark fill away and leaves the white text behind
         it. Measured 1.03:1 against a 4.5:1 floor, on the primary action of the dialog that
         decides whether an editor's work is kept. Every other `.el-big` in the file is a plain
         secondary and was always correct, which is why this survived: the pair only ever occurs
         on the one button that matters.
         Two classes, so it beats both sides of the tie rather than depending on order. */
      ".el-big.el-primary{background:#1f1f1f;color:#fff;border:1.5px solid #1f1f1f}" +
      ".el-big.el-primary:hover,.el-big.el-primary:focus-visible{background:#000;border-color:#000}" +
      ".el-dim{color:#777;font-size:13px}.el-mini{min-height:40px;padding:0 10px;border:1px solid #ddd;border-radius:7px;background:#fafafa;cursor:pointer}" +
      "body.el-editing [data-edit-linked]{outline-color:#7A5AF8!important}" +
"body.el-editing [data-edit-linked]:after{content:\"x\" attr(data-edit-linked);position:absolute;transform:translate(4px,-14px);background:#7A5AF8;color:#fff;font:700 10px var(--font-body);border-radius:5px;padding:1px 5px;pointer-events:none;z-index:99979}" +
"body.el-editing [data-edit-linked]{position:relative}" +
".el-danger{color:#B3261E!important;border-color:#F0C4C0!important}" +
".el-themerow{display:flex;align-items:center;gap:10px;margin:0 0 9px}.el-tname{flex:1;font-size:14px}" +
      ".el-dot{width:20px;height:20px;border-radius:6px;border:1px solid rgba(0,0,0,.18);flex:none}" +
      ".el-thex{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:#666;letter-spacing:.02em}" +
      ".el-themerow input[type=color]{width:44px;height:32px;border:1px solid #ddd;border-radius:7px;padding:2px;background:#fff}" +
      ".el-icongrid{display:grid;grid-template-columns:repeat(6,1fr);gap:7px;margin:0 0 14px}" +
      ".el-icbtn{aspect-ratio:1;border:1px solid #ddd;border-radius:9px;background:#fafafa;cursor:pointer;display:flex;align-items:center;justify-content:center}" +
      ".el-icbtn svg{width:22px;height:22px}.el-iconrow{display:flex;gap:8px}.el-iconrow .el-primary{width:auto;flex:1}" +
      ".el-icbtn{flex-direction:column;gap:3px;padding:5px 2px;aspect-ratio:auto;min-height:54px}" +
      ".el-icname{font:600 10px system-ui,sans-serif;color:#444;text-align:center;word-break:break-word}" +
      ".el-icbtn[aria-pressed='true']{outline:2px solid #111;outline-offset:1px;background:#eef3fd}" +
      /* C5-1 · one row per clashing key inside the "someone else saved first" dialog — a
         border between rows when there is more than one, and a shaded block so "now stored"
         reads as clearly separate from "what you typed" instead of running together. */
      ".el-conflictrow{border-top:1px solid #eee;margin-top:12px;padding-top:12px}" +
      ".el-conflictrow:first-of-type{border-top:0;margin-top:2px;padding-top:0}" +
      ".el-conflictval{background:#fafafa;border:1px solid #e3e3e3;border-radius:8px;padding:8px 10px;margin:0 0 10px;font-size:14px;line-height:1.4;word-break:break-word}" +
      ".el-linkrow{display:flex;gap:6px;width:100%;margin-top:6px}.el-linkrow input{flex:1;min-height:34px;border:1px solid #ddd;border-radius:7px;padding:0 8px;font:13px var(--font-body)}" +
      ".el-linkrow button{min-height:34px;padding:0 12px;border:0;border-radius:7px;background:#1f1f1f;color:#fff;font:700 13px var(--font-body);cursor:pointer}" +
      ".el-toast{position:fixed;left:50%;bottom:74px;transform:translateX(-50%);z-index:99996;background:#1f1f1f;color:#fff;border-radius:9px;padding:11px 18px;font:14px var(--font-body);box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:90vw}" +
      /* The hidden-text finder. Its rules live here rather than in the site's stylesheet for
         the same reason every other .el- rule does: the panel is part of the editor, and the
         editor has to look the same on a page whose CSS it has never seen. */
      ".el-hidfind{display:block;width:100%;min-height:38px;margin:8px 0 2px;border:1px solid #ccc;border-radius:8px;padding:0 10px;font:14px var(--font-body);box-sizing:border-box}" +
      ".el-hidlist{max-height:52vh;overflow:auto;margin:6px 0 2px;border-top:1px solid #eee}" +
      ".el-hidgroup{margin:12px 0 4px;font:700 12px var(--font-body);letter-spacing:.02em;text-transform:uppercase;color:#666}" +
      ".el-hidrow{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #f0f0f0;background:none;padding:8px 6px;cursor:pointer;font:14px var(--font-body)}" +
      ".el-hidrow:hover,.el-hidrow:focus{background:#f5f7fb}" +
      ".el-hidkey{display:block;font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:#26527a;word-break:break-all}" +
      ".el-hidkind{display:inline-block;margin:2px 8px 0 0;font-size:12px;color:#777}" +
      ".el-hidtext{display:inline;font-size:13px;color:#222}" +
      ".el-keytext{display:block;width:100%;min-height:96px;margin:8px 0;border:1px solid #ccc;border-radius:8px;padding:8px 10px;font:14px/1.45 var(--font-body);box-sizing:border-box}" +
      /* A ring on the thing you were just taken to, so "it opened the fold" is visible rather
         than inferred from the scroll position. */
      ".el-found{outline:3px solid #b60000!important;outline-offset:3px;border-radius:4px}" +
      ".el-shared{font:600 14px/1.2 var(--font-body);color:#7a4b00;background:#fbf1dc;border-radius:6px;padding:4px 8px;white-space:nowrap}" +
      /* NOTES MODE, 15 November 2026 — the pin is a numbered disc in the site's primary
         colour (ruling 6); the popovers are the bar's own white-card pattern.
         THE HOST RULE AND THE DISC'S OWN SIZE, 15 November 2026 (Nicholas's live report:
         a pin stood as a tall oval in a random spot under a Help heading). Two holes
         met here. notesDrawPin() marks a static anchor .el-notehost so the pin can seat
         on it, but no rule ever gave the class its position — the pin seated instead on
         the nearest positioned ancestor (the fold's card), at the click's fractions of
         THAT box, and drifted when the fold opened. And the disc's 26px was overridden
         axis by axis by base.css's 44px target rule (min-width/min-height on every
         button), so the rendered shape was whatever each axis's rules happened to
         produce — a square in one browser, an oval in another. The pin now locks its
         own 44px on both axes, the size the target rule and the separation step
         (NOTE_PIN_STEP) already assume. */
      ".el-notehost{position:relative}" +
      ".el-pin{position:absolute;z-index:60;width:44px;height:44px;min-width:44px;min-height:44px;max-width:44px;max-height:44px;box-sizing:border-box;margin:0;padding:0;border:2px solid #fff;border-radius:50%;background:#b60000;color:#fff;font:700 12px/1 var(--font-body);display:grid;place-items:center;cursor:pointer;transform:translate(-50%,-50%);box-shadow:0 1px 4px rgba(0,0,0,.35)}" +
      ".el-pin:hover,.el-pin:focus-visible{background:#8f0000;outline:none}" +
      ".el-notesctl{display:inline-flex;align-items:center;gap:8px}" +
      ".el-barbtn.el-copybtn{display:inline-flex;align-items:center;justify-content:center;padding:0 10px}" +
      ".el-notepop{position:fixed;z-index:99988;width:min(320px,92vw);background:#fff;color:#111;border:1px solid #ddd;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.22);padding:6px;font:14px/1.4 var(--font-body)}" +
      ".el-notepop .el-h{margin:0 0 4px}" +
      ".el-noteon{margin:0 0 8px;color:#555;font-size:13px}" +
      ".el-noteta{display:block;width:100%;min-height:84px;border:1px solid #ccc;border-radius:8px;padding:8px 10px;font:14px/1.45 var(--font-body);box-sizing:border-box;margin:0 0 10px}" +
      ".el-notebtns{display:flex;gap:8px;align-items:center}" +
      ".el-notebtns .el-mini,.el-notefoot .el-mini{min-height:40px;padding:0 14px}" +
      ".el-notebtn-primary{background:#1f1f1f!important;color:#fff;border-color:#1f1f1f!important}" +
      ".el-notepop-wide{left:8px!important;right:8px;top:auto!important;bottom:calc(var(--el-bar-h,224px) + 8px);width:auto}" +
      ".el-noteslist{max-height:70vh;overflow:auto;width:min(380px,94vw)}" +
      ".el-notegroup{margin:10px 0 4px;font:700 12px var(--font-body);letter-spacing:.02em;text-transform:uppercase;color:#666}" +
      ".el-noterow{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #f0f0f0;background:none;padding:8px 6px;cursor:pointer;font:14px var(--font-body);color:#111}" +
      "button.el-noterow:hover,button.el-noterow:focus{background:#f5f7fb}" +
      ".el-noterowtext{display:block;color:#333;font-size:13px;margin-top:2px;white-space:pre-wrap;word-break:break-word}" +
      ".el-notenew{display:inline-block;margin-left:8px;padding:1px 7px;border-radius:999px;background:#b60000;color:#fff;font:700 11px system-ui,sans-serif;vertical-align:2px}" +
      ".el-notefoot{display:flex;gap:8px;margin-top:12px}"
;
    document.head.appendChild(s);
  }

  /* The host app re-renders #view on every route change; rescan re-snapshots the new
     DOM, re-applies overrides, and re-arms if an editor is mid-session. */
  window.EDIT_LAYER = {
    rescan: function () {
      /* WF265 item 175 — a toolbar or block chips aimed at an element the re-render
         removed are closed here, not left acting on a detached node. */
      if (state.curEl && !state.curEl.isConnected) closeToolbar();
      if (state.chipsEl && state.chipsEl._for && !state.chipsEl._for.isConnected) { state.chipsEl.remove(); state.chipsEl = null; }
      populateIcons();
      snapshotOriginals();
      applyAll();
      if (state.editing) { armAll(); refreshHiddenText(); if (notes.on) notesAfterRender(); }
    },
    enter: enterEditMode,
    exit: exitEditMode,
    /* The host needs three things this file used to keep to itself: whether somebody is
       mid-keystroke (so its observer can stay out of the way), whether there is unsaved work,
       and a way to ask the leave question from a route change or a sign-out. */
    busy: busy,
    dirty: function () { return !!(state.editing && state.dirty); },
    confirmLeave: confirmLeave,
    exitNow: exitNow,
    park: parkAndExit,
    editing: function () { return !!state.editing; },
    /* AM4-2 — the host closes the formatting toolbar when the layer it was drawn in goes away (a
       pop-up closing or being removed): what it formatted went with it. */
    closeToolbar: function () { closeToolbar(); },
    data: function () { return state.data; },
    setData: function (d) { state.data = emptyData(); state.imagesRemoved = []; if (d) { mergeData(d); syncBase(d); } applyAll(); },
    /* EDIT-SEARCH round 2, 11 October 2026 — what Admin › Search All Text (assets/js/edit-search.js) reads and calls
       in here. That file is loaded only when its page opens, so these pieces are lent to it rather than the search
       being kept in this file, which every page downloads. */
    kit: function () {
      return { state: state, plainText: plainText, TEXT_SEL: TEXT_SEL, keyOf: keyOf, routeNow: routeNow,
               routeIdsNow: routeIdsNow, findAllText: findAllText, whyHidden: whyHidden, revealAndArm: revealAndArm,
               keyEditor: keyEditor, refreshHiddenText: refreshHiddenText, isCut: isCut, toast: toast };
    },
    /* C5-2, requirement 5 — THE ONE CONFLICT DIALOG, reached from outside this closure. The
       Notice document editor (repo/assets/js/app.js) has its own state and its own save path
       and cannot see showConflicts()'s override-specific machinery, but it can see this: the
       same overlay, the same CONFLICT_MSG, the same one fixed body sentence (requirement 6),
       parameterised over rows the caller builds from ITS OWN conflict shape. See
       renderConflictDialog()'s own comment above for the full account. */
    conflictDialog: function (rows, onDone) { return renderConflictDialog(rows, onDone); }
  };

  /* ====================== SMALL HELPERS ====================== */

  function ready(fn) { document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn(); }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  /* WHERE THE EDITOR'S OWN CONTROLS GO. 3 October 2026: on a page with a modal <dialog> open,
     everything outside that dialog is inert and painted under its backdrop — so a toolbar, a
     save bar or an "unsaved changes" prompt appended to <body> could be seen and not pressed.
     The host page knows which dialog is on top (it opens them); this file does not, so it asks.
     No host function means <body>, which is what every page that never opens a dialog gets. */
  function chromeHost() {
    var h = null;
    try { h = CFG.chromeHost ? CFG.chromeHost() : null; } catch (e) { h = null; }
    return (h && h.appendChild) ? h : document.body;
  }
  function mk(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function each(obj, fn) { for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) fn(k, obj[k]); }
  function assign(t, s) { for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k]; return t; }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function cssEsc(s) { return String(s).replace(/["\\]/g, "\\$&"); }
  function px(v) { return Math.round(parseFloat(v) || 16); }
  function keyOf(el) { return el.getAttribute("data-edit") || el.getAttribute("data-cms"); }
  function imgKeyOf(el) { return el.getAttribute("data-edit-img") || el.getAttribute("data-cms-img"); }
  function findText(key) { return q('[data-edit="' + cssEsc(key) + '"]') || q('[data-cms="' + cssEsc(key) + '"]'); }
  /* Linked text: the same key may be stamped on several elements. Editing any one of
     them updates all of them, because they are one piece of content, not three copies. */
  function findAllText(key) {
    return qa('[data-edit="' + cssEsc(key) + '"]').concat(qa('[data-cms="' + cssEsc(key) + '"]'));
  }
  function findImg(key) { return q('[data-edit-img="' + cssEsc(key) + '"]') || q('[data-cms-img="' + cssEsc(key) + '"]'); }
  function findBlock(key) { return q('[data-block="' + cssEsc(key) + '"]'); }
  function imgData(key) { return state.data.images[key] || {}; }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function toast(msg) {
    var host = chromeHost();
    var t = host.querySelector ? host.querySelector(".el-toast") : null;
    if (!t) { t = mk("div", "el-ui el-toast"); host.appendChild(t); }
    t.textContent = msg;
    if (t._elToastT) clearTimeout(t._elToastT);
    t._elToastT = setTimeout(function () { t.remove(); }, 3200);
  }
  /* A dialog, not a box that happens to sit on top: it names itself, traps Tab, closes on
     Escape and hands focus back where it came from. The unsaved-changes prompt is the first
     thing here a keyboard-only editor must be able to answer. */
  function overlay(fill, opts) {
    var prev = document.activeElement;
    var wrap = mk("div", "el-ui el-overlay");
    var box = mk("div", "el-box");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("tabindex", "-1");
    if (opts && opts.label) box.setAttribute("aria-label", opts.label);
    wrap.appendChild(box); chromeHost().appendChild(wrap);
    var close = function () {
      if (opts && typeof opts.onBeforeClose === "function" && opts.onBeforeClose() === false) return;
      document.removeEventListener("keydown", onKey, true);
      wrap.remove();
      if (prev && prev.focus) { try { prev.focus(); } catch (e) {} }
    };
    function focusables() {
      return qa('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', box)
        .filter(function (n) { return !n.disabled && n.offsetParent !== null; });
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== "Tab") return;
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey, true);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    fill(box, close);
    var doneBtn = mk("button", "el-big", (opts && opts.closeLabel) || "Done");
    doneBtn.type = "button";
    doneBtn.addEventListener("click", function () { close(); });
    box.appendChild(doneBtn);
    /* The host dresses the title as the site's pop-up heading (POPUP-STYLE, 10 October 2026), with the icon the
       overlay names. A host without the hook, or one that throws, leaves the plain title standing. */
    if (typeof CFG.overlayHead === "function") {
      var hd = box.querySelector(":scope > .el-h");
      if (hd) { try { CFG.overlayHead(hd, box, opts || {}); } catch (e) { /* the plain title stands */ } }
    }
    /* WF265-158: if the filler left focus on the box (or outside it), start on the
       first real control instead of the labelled container. */
    if (!box.contains(document.activeElement) || document.activeElement === box) {
      var f158 = focusables();
      if (f158.length) f158[0].focus(); else box.focus();
    }
    return close;
  }
  function filePick(accept, fn) {
    var input = mk("input"); input.type = "file"; input.accept = accept;
    input.addEventListener("change", function () { if (input.files[0]) fn(input.files[0]); });
    input.click();
  }
  function resizeToDataUrl(file, maxW, cb) {
    var img = new Image();
    /* WF265 item 189 — a corrupt or undecodable file used to fail silently: neither
       handler ever fired, so the upload appeared to do nothing at all. */
    img.onerror = function () { toast("That file could not be read as a picture."); };
    img.onload = function () {
      var scale = Math.min(1, maxW / img.width);
      var c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.85));
    };
    img.src = URL.createObjectURL(file);
  }
  function sanitizeSvg(s) {
    s = String(s).replace(/<script[\s\S]*?<\/script>/gi, "")
                 .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
                 .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
                 .replace(/javascript:/gi, "");
    return s;
  }
  function toHex(c) {
    c = c.trim();
    if (/^#([0-9a-f]{6})$/i.test(c)) return c;
    if (/^#([0-9a-f]{3})$/i.test(c)) return "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    var m = c.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (m) return "#" + [m[1], m[2], m[3]].map(function (n) { return ("0" + (+n).toString(16)).slice(-2); }).join("");
    // resolve named/other colors via a probe
    var probe = document.createElement("span"); probe.style.color = c; document.body.appendChild(probe);
    var rgb = getComputedStyle(probe).color; probe.remove();
    var m2 = rgb.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    return m2 ? "#" + [m2[1], m2[2], m2[3]].map(function (n) { return ("0" + (+n).toString(16)).slice(-2); }).join("") : "#000000";
  }
  function post(payload) {
    return fetch(CFG.workerUrl, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json().catch(function () { return { error: "bad response" }; }); });
  }
  function download(name, content, type) {
    var a = document.createElement("a"); a.className = "el-ui";
    a.href = URL.createObjectURL(new Blob([content], { type: type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
})();
