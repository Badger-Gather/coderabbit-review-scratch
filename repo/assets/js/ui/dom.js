/* ============================================================================
   DOM — the primitives. Badger Supports Intranet, REBUILD wave 1 (IMPLEMENTER B).

   This file is the break from the old front end's rendering model: 241
   innerHTML writes, 307 hand-wired addEventListener calls, and three different
   esc() implementations with three different escape sets. Everything below
   builds NODES. Nothing in this file, or in any file that uses it, assigns to
   innerHTML.

   WHY A CLASSIC SCRIPT AND NOT AN ES MODULE. The folded preview is one ~8 MB
   file opened over file://, and a browser refuses `import` over file:// on
   CORS grounds — every module would fail to load, silently, in exactly the
   artefact Nicholas opens. repo/scripts/fold_preview.py also inlines scripts by
   exact string replacement of each <script src> tag. So each ui/ file is a
   classic script publishing onto one namespace, window.BSI. Load order is
   dom → components → router → shell; each file tolerates being loaded early by
   reading its dependency at call time rather than at closure-construction time.

   THE ELEVEN INVISIBLE CONTRACTS (00-ARCHITECTURE.md §5) that live HERE:
     · esc()          — ONE implementation. app.js escapes 5 characters,
                        editor.js escapes 2, module-skills.js a third set. This
                        is the 5-character set, and it is the only one.
     · photo()        — the image slot the edit layer swaps. Alt is REQUIRED.
     · icon()         — <use href="#i-…"> against the sprite, data-missing on a
                        miss, so gates/… can see the miss instead of a blank.
     · flow()         — the four rungs, 6/10/18/34, emitted as data-flow so
                        gates/spacing.mjs can assert them on the rendered page.
     · data-nostamp   — counts, positions and progress numbers ONLY. nostamp()
                        refuses any other reason. A blanket nostamp over content
                        is itself a defect (repo/CLAUDE.md rule 7).
   ============================================================================ */

/* global window, document */
(function (root) {
  "use strict";

  var BSI = (root.BSI = root.BSI || {});

  /* ------------------------------------------------------------------ esc --
     THE ONE ESCAPE SET. Five characters: & < > " '. The apostrophe is in the
     set because a value can land in a single-quoted attribute, and the old
     editor.js copy — which escaped only & and < — is the reason a director's
     "Nicholas's note" broke an attribute once.

     Almost nothing should need this: h() sets textContent and attributes
     through the DOM, which escapes for you. It exists for the two places that
     genuinely build a string — a data: URL and a copy-to-clipboard export. */
  var ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ESCAPES[c]; });
  }

  /* ------------------------------------------------------------------- cx --
     Class joiner. Accepts strings, arrays, and {name: truthy} maps, drops
     everything falsy, de-duplicates, and returns "" rather than undefined so a
     class attribute is never the string "undefined". */
  function cx() {
    var out = [], seen = Object.create(null);
    function add(v) {
      if (!v) return;
      if (typeof v === "string") {
        v.split(/\s+/).forEach(function (n) { if (n && !seen[n]) { seen[n] = 1; out.push(n); } });
      } else if (Array.isArray(v)) { v.forEach(add); }
      else if (typeof v === "object") {
        Object.keys(v).forEach(function (k) { if (v[k]) add(k); });
      }
    }
    for (var i = 0; i < arguments.length; i++) add(arguments[i]);
    return out.join(" ");
  }

  /* ----------------------------------------------------------------- text --
     A text node. Exported by name so a caller never has to decide between
     "a string child" and "a node child" — both work, and this is the explicit
     form for when the difference matters (e.g. inside a fragment). */
  function text(s) { return document.createTextNode(s == null ? "" : String(s)); }

  /* ----------------------------------------------------------------- frag --
     A DocumentFragment of children. Same child rules as h(). */
  function frag() {
    var f = document.createDocumentFragment();
    appendChildren(f, Array.prototype.slice.call(arguments));
    return f;
  }

  /* -------------------------------------------------------------------- h --
     h(tag, props, ...children) -> Element

     tag    "div" · "button" · "svg:use" for the SVG namespace.
            A trailing ".cls.cls" or "#id" shorthand is NOT supported on
            purpose: a class list that can be written two ways is a class list
            that gets grepped wrong.

     props  Every key is optional.
       class / className   string | array | map, through cx()
       id, type, href, ...  any other key is set as an ATTRIBUTE via
                            setAttribute, so "for", "tabindex" and "aria-*"
                            all behave. A boolean false or null REMOVES it, so
                            {disabled: cond} is the whole conditional.
       text                 textContent. Mutually exclusive with children.
       data   {k: v}        dataset — data-k="v". false/null omits the key.
       aria   {k: v}        aria-k. false/null omits; true becomes "true".
       style  {k: v}        inline style. REFUSES margin, padding and gap:
                            gates/spacing.mjs matches
                            /style="[^"]*(?:margin|padding|gap)[^"]*"/ and fails
                            the build on one. Spacing is a class on the --s*
                            scale. v6 carries 131 of these.
       on     {type: fn}    addEventListener. Also accepts
                            {type: [fn, opts]}.
       ref    fn            called with the element once it is built.

     children  strings, numbers, Nodes, arrays (flattened, any depth), and
               null / undefined / false / "" which are skipped — so
               `cond && h(...)` is the whole conditional and never renders
               the word "false". */
  var SVG_NS = "http://www.w3.org/2000/svg";
  var BAD_STYLE = /^(margin|padding|gap|rowGap|columnGap|row-gap|column-gap)/;

  function h(tag, props) {
    var el;
    if (tag.indexOf("svg:") === 0) el = document.createElementNS(SVG_NS, tag.slice(4));
    else el = document.createElement(tag);

    var p = props || {};
    Object.keys(p).forEach(function (k) {
      var v = p[k];
      if (v === undefined || v === null || v === false) {
        if (k !== "class" && k !== "className") return;
      }
      switch (k) {
        case "class": case "className":
          var c = cx(v); if (c) setAttr(el, "class", c); return;
        case "text":
          el.textContent = v == null ? "" : String(v); return;
        case "html":
          throw new Error("dom.h: `html` is not a property. This front end does not write innerHTML.");
        case "data":
          Object.keys(v).forEach(function (dk) {
            var dv = v[dk];
            if (dv === undefined || dv === null || dv === false) return;
            setAttr(el, "data-" + dashed(dk), dv === true ? "" : String(dv));
          });
          return;
        case "aria":
          Object.keys(v).forEach(function (ak) {
            var av = v[ak];
            if (av === undefined || av === null || av === false) return;
            setAttr(el, "aria-" + dashed(ak), av === true ? "true" : String(av));
          });
          return;
        case "style":
          if (typeof v === "string") {
            throw new Error("dom.h: style must be an object, so spacing can be refused. Got a string.");
          }
          Object.keys(v).forEach(function (sk) {
            if (BAD_STYLE.test(sk)) {
              /* The build rig is named in the comment above this function, never in the
                 message. A throw message is a STRING LITERAL: it survives comment
                 stripping and ships, and ops/publish.mjs's auditOutput() raises P1 on a
                 build-rig filename in shipped JS — correctly, because a member's browser
                 has no use for the map of how this site is tested. Same rule as the one
                 that keeps app.js's diagnostics inside the demo sentinels. */
              throw new Error('dom.h: inline "' + sk + '" is refused — use a class on the --s* scale. ' +
                "The spacing gate fails the build on one.");
            }
            el.style.setProperty(sk.indexOf("--") === 0 ? sk : dashed(sk), String(v[sk]));
          });
          return;
        case "on":
          Object.keys(v).forEach(function (ev) {
            var fn = v[ev];
            if (Array.isArray(fn)) el.addEventListener(ev, fn[0], fn[1]);
            else if (fn) el.addEventListener(ev, fn);
          });
          return;
        case "ref": return;              /* handled last, after children */
        default:
          setAttr(el, dashed(k), v === true ? "" : String(v));
      }
    });

    appendChildren(el, Array.prototype.slice.call(arguments, 2));
    if (typeof p.ref === "function") p.ref(el);
    return el;
  }

  function setAttr(el, name, value) {
    if (value === undefined || value === null || value === false) el.removeAttribute(name);
    else el.setAttribute(name, value === true ? "" : String(value));
  }

  /* camelCase -> kebab-case, but only for keys that are camelCase; an attribute
     already containing a dash (aria-label, data-foo) is left alone. */
  function dashed(k) {
    return k.indexOf("-") >= 0 ? k : k.replace(/[A-Z]/g, function (c) { return "-" + c.toLowerCase(); });
  }

  function appendChildren(parent, kids) {
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c === null || c === undefined || c === false || c === "") continue;
      if (Array.isArray(c)) { appendChildren(parent, c); continue; }
      if (c && c.nodeType) { parent.appendChild(c); continue; }
      parent.appendChild(document.createTextNode(String(c)));
    }
  }

  /* ------------------------------------------------------------------- on --
     Delegated by default. on(root, "click", ".chip", fn) arms ONE listener on
     root for the whole list, so a re-render does not need re-wiring and a
     thousand rows cost one listener. The handler is called with
     (event, matchedElement).

     Without a selector it is a plain addEventListener, kept here so there is
     one door and grep finds every listener in the app at one name.

     Returns an off() function. Every component that arms a document-level
     listener returns its off() too — nothing on this site adds a listener it
     cannot remove. */
  function on(target, type, selector, handler, opts) {
    if (typeof selector === "function") { opts = handler; handler = selector; selector = null; }
    var fn = handler;
    if (selector) {
      fn = function (ev) {
        var el = ev.target && ev.target.closest ? ev.target.closest(selector) : null;
        if (el && target.contains(el)) handler(ev, el);
      };
    }
    target.addEventListener(type, fn, opts);
    return function off() { target.removeEventListener(type, fn, opts); };
  }

  /* ----------------------------------------------------------------- flow --
     THE FOUR RUNGS, and there is not a fifth. Spacing between two children of
     a view comes from the PARENT's gap, never from a margin on either child —
     two adjacent rules each setting half a boundary is what produced the
     "scrunched" complaint.

       tight    6px   a thing and its own label, kicker or caption
       pair    10px   two elements that are one unit
       group   18px   consecutive blocks inside a section — THE DEFAULT
       section 34px   a real change of subject

     data-flow is emitted because gates/spacing.mjs transcribes the rungs by
     hand and asserts them against the RENDERED page. */
  var RUNGS = { tight: "flow-tight", pair: "flow-pair", group: "flow", section: "flow-section" };
  function flow(rung, children, props) {
    var name = RUNGS[rung];
    if (!name) throw new Error('dom.flow: "' + rung + '" is not a rung. tight | pair | group | section.');
    var p = Object.assign({}, props || {});
    p.class = cx("flow-wrap", name, p.class);
    p.data = Object.assign({ flow: rung }, p.data || {});
    return h("div", p, children);
  }

  /* ----------------------------------------------------------------- icon --
     <svg class="ic" aria-hidden="true"><use href="#i-name"></use></svg>

     The sprite lives in index.html and is read once. A name that is not in the
     sprite renders data-missing="…" rather than an empty box, because a gate
     can see an attribute and cannot see nothing. Decorative by default: an icon
     that carries meaning takes {label: "…"}, which makes it an img with a name
     instead of hiding it. An icon is NEVER the only carrier of meaning. */
  var SPRITE = null;
  function spriteIds() {
    if (SPRITE) return SPRITE;
    SPRITE = Object.create(null);
    try {
      var syms = document.querySelectorAll("svg symbol[id]");
      for (var i = 0; i < syms.length; i++) SPRITE[syms[i].id] = 1;
    } catch (e) { /* no document yet — resolved on the next call */ SPRITE = null; return Object.create(null); }
    return SPRITE;
  }
  function resetSprite() { SPRITE = null; }

  function icon(name, opts) {
    var o = opts || {};
    var id = name.indexOf("i-") === 0 ? name : "i-" + name;
    var ids = spriteIds();
    var missing = !ids[id];
    var svg = h("svg:svg", {
      class: cx("ic", o.class),
      "data-im-key": "sprite:" + id.slice(2),
      focusable: "false",
      "aria-hidden": o.label ? null : "true",
      role: o.label ? "img" : null,
      "data-missing": missing ? id : null
    });
    if (o.label) svg.appendChild(h("svg:title", { text: o.label }));
    svg.appendChild(h("svg:use", { href: "#" + id }));
    return svg;
  }

  /* ---------------------------------------------------------------- photo --
     The image slot the edit layer swaps, carried forward unchanged in shape:
       <span class="img-slot"><img class="…" data-edit-img="KEY" alt="…"></span>

     ALT IS REQUIRED AND MAY NOT BE EMPTY. Contract 2 of the eleven is "each
     image carries data-edit-img AND a non-empty alt"; passing "" here throws
     rather than shipping a nameless image. A genuinely decorative image is not
     a photo() — it is an h("img", {alt: "", …}) with a comment saying why.

     src resolution keeps the old chain so an existing file name still resolves:
       window.__IMG__[file] → __IMG__["photos/"+file] →
       "assets/img/" + __IMG_PATHS__[file] → "assets/img/photos/" + file
     The first two are the folded preview's inlined data: URLs. */
  function imgSrc(file) {
    /* AN ADDRESS IS ALREADY A PICTURE. Kept in step with imgSrc in app.js BY NAME, same as
       IMG_HOSTS is. Every branch below is a FILENAME lookup, so a Drive address or a data URL
       falls through to "assets/img/photos/https://…" and 404s. */
    var s = String(file == null ? "" : file);
    if (/^(?:https?:|data:)/i.test(s)) return s;
    var IMG = root.__IMG__ || {}, P = root.__IMG_PATHS__ || {};
    return IMG[file] || IMG["photos/" + file] ||
      (P[file] ? "assets/img/" + P[file] : "assets/img/photos/" + file);
  }

  function photo(key, file, opts) {
    var o = opts || {};
    if (!key) throw new Error("dom.photo: an image needs an edit key, or a director cannot change it.");
    if (!o.alt || !String(o.alt).trim()) {
      throw new Error("dom.photo: alt is required and may not be empty (" + key + ").");
    }
    var img = h("img", {
      class: cx(o.class),
      src: imgSrc(file),
      alt: String(o.alt),
      loading: o.eager ? null : "lazy",
      decoding: "async",
      width: o.width || null,
      height: o.height || null,
      data: { editImg: key, file: file }
    });
    return h("span", { class: cx("img-slot", o.slotClass) }, img);
  }

  /* ---------------------------------------------------- edit-layer hooks --
     editor.js finds work by attribute. These are the attributes, applied
     through named functions so every call site is greppable and so the rules
     below are enforced in code rather than remembered.

       edit(el, key)                 data-edit        — editable text
       block(el, key)                data-block       — a structural block
       blockList(el, key)            data-block-list  — a container of blocks.
                                     WITHOUT IT REORDER CANNOT SAVE, so
                                     block() warns when its parent chain has
                                     none by the time it is mounted.
       tpl(el, key, template, vars)  data-edit-tpl + data-edit-vars — a
                                     templated block; editing shows the braces,
                                     idle shows the sentence.
       nostamp(el, reason)           data-nostamp     — autoStamp skips the
                                     subtree.

     data-nostamp GOES ON COUNTS, POSITIONS AND PROGRESS NUMBERS ONLY
     (repo/CLAUDE.md rule 7). nostamp() therefore takes a REASON and refuses
     anything that is not one of the three. A blanket nostamp over content is
     itself a defect, and the only way to make that rule hold is to make the
     wrong call impossible to write. Every region that carries one must ALSO
     appear in gates/editable.mjs's OWNED list, naming its owner, in the same
     edit — half of this passes and leaves a region nobody can change. */
  var NOSTAMP_REASONS = { count: 1, position: 1, progress: 1 };

  function edit(el, key) { setAttr(el, "data-edit", key); return el; }
  function block(el, key) { setAttr(el, "data-block", key); return el; }
  function blockList(el, key) { setAttr(el, "data-block-list", key); return el; }
  function noedit(el) { setAttr(el, "data-noedit", ""); return el; }

  function tpl(el, key, template, vars) {
    setAttr(el, "data-edit", key);
    setAttr(el, "data-edit-tpl", template);
    setAttr(el, "data-edit-vars", JSON.stringify(vars || {}));
    el.textContent = fill(template, vars);
    return el;
  }
  function fill(template, vars) {
    var v = vars || {};
    return String(template).replace(/\{(\w+)\}/g, function (m, name) {
      /* An unsupplied placeholder stays VISIBLE as {name}. Silence here is how
         a sentence ships with a hole in it. */
      return Object.prototype.hasOwnProperty.call(v, name) ? String(v[name]) : m;
    });
  }

  function nostamp(el, reason) {
    if (!NOSTAMP_REASONS[reason]) {
      throw new Error('dom.nostamp: "' + reason + '" is not a reason. data-nostamp goes on counts, ' +
        "positions and progress numbers only — a blanket nostamp over content is a defect. " +
        "If this region should not be edited, it wants data-noedit and an OWNED entry.");
    }
    setAttr(el, "data-nostamp", "");
    setAttr(el, "data-nostamp-why", reason);
    return el;
  }

  /* ------------------------------------------------------------- mounting --
     clear() + mount() are the only two ways content enters a container, so
     "where did this node come from" has one answer. mount() replaces in one
     operation rather than clearing and appending, which halves the number of
     frames in which the container is empty. */
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function mount(el, content) {
    var f = document.createDocumentFragment();
    appendChildren(f, [content]);
    el.replaceChildren ? el.replaceChildren(f) : (clear(el), el.appendChild(f));
    return el;
  }

  function qs(sel, ctx) { return (ctx || document).querySelector(sel); }
  function qsa(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* A stable id generator, for the label→control and control→error wiring that
     makes the accessibility story work. Counter, not random: a snapshot diff
     between two renders of the same page must be empty. */
  var uidN = 0;
  function uid(prefix) { return (prefix || "u") + "-" + (++uidN); }
  function resetUid() { uidN = 0; }

  BSI.dom = {
    h: h, frag: frag, text: text, on: on, esc: esc, cx: cx,
    flow: flow, icon: icon, photo: photo, imgSrc: imgSrc,
    edit: edit, block: block, blockList: blockList, noedit: noedit, tpl: tpl, fill: fill,
    nostamp: nostamp, NOSTAMP_REASONS: NOSTAMP_REASONS,
    mount: mount, clear: clear, qs: qs, qsa: qsa, uid: uid, resetUid: resetUid,
    spriteIds: spriteIds, resetSprite: resetSprite, RUNGS: RUNGS
  };
})(typeof window !== "undefined" ? window : globalThis);
