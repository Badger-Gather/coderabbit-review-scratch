/* ============================================================================
   COMPONENTS — one implementation of each, and each returns a NODE.
   Badger Supports Intranet, REBUILD wave 1 (IMPLEMENTER B).

   Replaces, measured: 13 card implementations · 12 button variants · 5–6
   dialog mechanisms. Every function below returns a DOM node, never an HTML
   string, so there is no path from data to screen that goes through innerHTML.

   EVERY COMPONENT HAS THE SAME FOUR THINGS
     1 · one options object, documented above the function, with defaults;
     2 · an aria story written down — what a screen reader says, not what the
         markup contains;
     3 · a `key` option, emitted as data-key, which is the edit layer's handle
         on the item (the round pencil for THIS card knows which record it
         edits from it) — separate from `editKey`, which is data-edit and
         belongs to a STRING;
     4 · a target box of at least 44x44 for anything interactive. The ink may be
         smaller. Grow the box, keep the mark.

   NO HELPER TEXT. A sentence under a control is refused here unless Nicholas
   has approved that exact sentence, so no component below takes a `hint` or a
   `sub` on a control. v6 declares .hint and uses it zero times and then carries
   eight <p class="sub"> sentences on its admin screen; none of them comes over.
   Three exceptions exist and each is its own component: an ERROR sentence, a
   LEGAL sentence, and a WIZARD's question.
   ============================================================================ */

/* global window, document */
(function (root) {
  "use strict";

  var BSI = (root.BSI = root.BSI || {});
  function D() { return BSI.dom; }                       /* read at call time */

  /* THE EDIT LAYER, REACHED FROM A SHARED SCRIPT (AD4OCT-2, 4 October 2026) — the same two functions
     pages/events.js has, for the same reason: this file cannot import from app.js, and the host
     publishes its edt/edf on BSI.host. Named `edt` and `edf` deliberately, because the copy index and
     the coverage gate find a key by the callee's NAME. Read at call time, so a string drawn after
     boot shows a director's saved wording; with no host (the standalone harness) the built-in
     words come back unchanged. A saved override comes back as the editor wrote it, innerHTML, and
     every sink here is textContent or an attribute — so its entities are decoded first ("&nbsp;",
     "&amp;"), the fix pages/events.js carries for the same reason. */
  var ENT_BOX = null;
  function asText(s) {
    s = String(s == null ? "" : s);
    if (s.indexOf("&") < 0) return s;
    ENT_BOX = ENT_BOX || document.createElement("textarea");
    ENT_BOX.innerHTML = s;
    return ENT_BOX.value;
  }
  function edt(key, text) {
    var t = BSI.host && BSI.host.text;
    return typeof t === "function" ? asText(t(key, text)) : text;
  }
  function edf(key, tpl, vars) {
    var f = BSI.host && BSI.host.fmt;
    if (typeof f === "function") return asText(f(key, tpl, vars));
    return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
      return (vars && vars[k] != null) ? String(vars[k]) : m;
    });
  }

  /* The seven ownership classes. A component takes own:"craft" and gets the
     class; it never gets a hex. Renaming a hue stays one edit in tokens.css. */
  var OWN = {
    ws: "own-ws", workshops: "own-workshops", craft: "own-craft",
    eng: "own-eng", biz: "own-biz", exec: "own-exec",
    training: "own-training", other: "own-other"
  };
  var OWN_LABEL = {
    ws: "Wellness & Support", workshops: "Workshops", craft: "Craft Nights",
    eng: "Engagement", biz: "Business Development", exec: "Executive",
    training: "Student Supporter Training", other: "Badger Supports"
  };
  function ownClass(own) { return OWN[own] || OWN.other; }

  /* ==========================================================================
     CARD
     opts  { key, own, tag:"article", lift:false, flush:false,
             hidden:false, torn:false, watermark:null, bookmark:null,
             pencil:null, class }
     children  anything h() accepts.

     aria: a card is a container, not a landmark. It gets no role. Its heading
     is what a screen reader lands on, which is why headingLevel is a real
     option and not always h3 — a card inside a section that is already under an
     h2 needs an h3, and one on a page with no section needs an h2.
     ========================================================================== */
  /* card(opts, ...children) — variadic like h(), so a caller never has to
     decide between "a child" and "an array of children". */
  function card(opts) {
    var o = opts || {}, d = D();
    var children = Array.prototype.slice.call(arguments, 1);
    var el = d.h(o.tag || "article", {
      class: d.cx("card", o.own && "card-own-set", ownClass(o.own),
        o.lift && "card-lift", o.flush && "card-flush",
        o.hidden && "card-hidden", o.torn && "card-torn", o.class),
      data: { key: o.key || null }
    });
    if (o.watermark) el.appendChild(o.watermark);
    if (o.bookmark) el.appendChild(o.bookmark);
    if (o.pencil) el.appendChild(o.pencil);
    if (o.torn) el.appendChild(d.h("div", { class: "seam", "aria-hidden": "true" }));
    if (o.watermark || o.bookmark) el.classList.add("has-wm");
    appendTo(el, children);
    return el;
  }
  function appendTo(el, children) {
    if (children === undefined || children === null) return el;
    var f = D().frag(children);
    el.appendChild(f);
    return el;
  }

  /* ==========================================================================
     BUTTON — five kinds, one size rule.
     opts { kind:"primary"|"secondary"|"quiet"|"danger"|"icon",
            label, icon, iconLabel, href, type:"button", key,
            compact:false, wide:false, disabled:false, busy:false,
            pressed:null, expanded:null, controls:null, describedBy:null,
            ariaLabel:null, onClick, class, editKey }

     `label` is the visible word. `ariaLabel` replaces the accessible name and
     is REQUIRED for kind:"icon" — an icon button with no name is a button that
     announces "button".

     THE WORD ON A DESTRUCTIVE BUTTON IS "HIDE". Never Withdraw, never Delete.
     Nothing on this site is deleted; it is hidden and it comes back.

     busy:true sets aria-busy and disables the control. The spinner stops under
     prefers-reduced-motion and stays visible as a broken ring, so the loading
     state never depends on movement.

     aria: a real <button> unless href is given, in which case a real <a>. Never
     a div with a role — role="button" does not give you Space, Enter, or the
     form-submit behaviour, and every one of those has to be re-implemented and
     then re-tested.
     ========================================================================== */
  var KIND = { primary: "btn-primary", secondary: "btn-secondary", quiet: "btn-quiet", danger: "btn-danger", icon: "btn-icon" };

  function button(opts) {
    var o = opts || {}, d = D();
    var kind = o.kind || "secondary";
    if (!KIND[kind]) throw new Error('components.button: "' + kind + '" is not a kind.');
    if (kind === "icon" && !o.ariaLabel) {
      throw new Error("components.button: an icon button needs ariaLabel — otherwise it announces \"button\".");
    }
    var isLink = !!o.href;
    var props = {
      class: d.cx("btn", KIND[kind], o.compact && "btn-compact", o.wide && "btn-wide", o.class),
      data: { key: o.key || null },
      aria: {
        label: o.ariaLabel || null,
        pressed: o.pressed === null || o.pressed === undefined ? null : String(!!o.pressed),
        expanded: o.expanded === null || o.expanded === undefined ? null : String(!!o.expanded),
        controls: o.controls || null,
        describedby: o.describedBy || null,
        busy: o.busy ? "true" : null,
        disabled: isLink && o.disabled ? "true" : null
      }
    };
    if (isLink) { props.href = o.href; if (o.target) { props.target = o.target; props.rel = "noopener"; } }
    else { props.type = o.type || "button"; props.disabled = !!(o.disabled || o.busy); }
    if (o.onClick) props.on = { click: o.onClick };

    var el = d.h(isLink ? "a" : "button", props);
    if (kind === "icon") {
      el.appendChild(d.h("span", { class: "ink", "aria-hidden": "true" }, o.icon ? d.icon(o.icon) : null));
    } else {
      if (o.icon) el.appendChild(d.icon(o.icon));
      var lbl = d.h("span", { class: "lbl", text: o.label || "" });
      if (o.editKey) d.edit(lbl, o.editKey);
      el.appendChild(lbl);
    }
    return el;
  }

  /* THE ROUND PENCIL — the edit affordance, sitewide.
     Top right of the item it edits, inside the card, a 28px disc of ink in a
     44px box. It OPENS A POP-UP. Never an inline panel that pushes the page
     down; that was ruled on 11 Aug and it is the one interaction the whole edit
     model rests on.
     opts { name (REQUIRED — the item, so the button says "Edit Pumpkin
            Painting" and not "Edit"), key, onClick, class } */
  function pencil(opts) {
    var o = opts || {};
    if (!o.name) throw new Error('components.pencil: name is required — "Edit" on its own names nothing.');
    return button({
      kind: "icon", icon: "pencil", ariaLabel: edf("ui:pencil:edit", "Edit {name}", { name: o.name }),
      key: o.key, onClick: o.onClick, class: D().cx("btn-pencil", o.class)
    });
  }

  /* ==========================================================================
     DATE-BLOCK — the fixed left column. Weekday · day · month · time.
     opts { dow, day, mon, time, timeEnd, own, iso }

     NOTHING HERE CARRIES OPACITY. v6 fades .dow/.mon with opacity:.88, which
     takes Wellness to 4.17:1, Craft Nights to 3.86 and Engagement to 3.94 —
     three of the seven fail AA and that is exactly why the block was never
     ported. The softening is done with SIZE and TRACKING, which costs nothing.

     11px is the third and last type floor on this site and .dow/.mon are the
     only place it is spent. Nicholas's ruling, 11 Aug 2026.

     aria: the date block is decorative repetition of what the card's own
     machine-readable date already says, so it is aria-hidden and a <time
     datetime> carries the real date to assistive technology. Otherwise a
     screen reader reads "THU 14 AUG 6:00pm to 8:00pm" as five separate
     fragments before it reaches the event's name.
     ========================================================================== */
  function dateBlock(opts) {
    var o = opts || {}, d = D();
    var box = d.h("div", { class: "date-block", "aria-hidden": "true" },
      d.h("span", { class: "dow", text: o.dow || "" }),
      d.h("span", { class: "dnum", text: String(o.day == null ? "" : o.day) }),
      d.h("span", { class: "mon", text: o.mon || "" }),
      o.time ? d.h("span", { class: "time" },
        d.text(o.time.replace(/(am|pm)$/i, "")),
        d.h("em", { text: (o.time.match(/(am|pm)$/i) || [""])[0] }),
        o.timeEnd ? d.h("small", { text: "to " + o.timeEnd }) : null
      ) : null
    );
    return box;
  }

  /* THE DATE-BLOCK CARD — the events card anatomy, from v6's shapes on the
     REFERENCE-PREVIEW measurements.
     opts { key, own, date:{dow,day,mon,time,timeEnd,iso,human},
            title, headingLevel:3, kind, where, desc, status, actions:[],
            pencil:null, href:null, editKeys:{title,desc,where} }

     aria: the card is an <article>; its heading is the event name and is a real
     link when href is given, so the whole card does not have to be one target.
     The date is announced ONCE, from the <time>. The status pill carries its
     state in words as well as colour, because colour never carries meaning
     alone. */
  function dateCard(opts) {
    var o = opts || {}, d = D();
    var dt = o.date || {};
    var hl = "h" + (o.headingLevel || 3);

    var titleNode = o.href
      ? d.h("a", { href: o.href, class: "ev-title-link", text: o.title || "" })
      : d.text(o.title || "");
    var heading = d.h(hl, { class: "ev-title" }, titleNode);
    if (o.editKeys && o.editKeys.title) d.edit(o.href ? heading.firstChild : heading, o.editKeys.title);

    var body = d.h("div", { class: "body flow-tight" },
      o.kind ? d.h("span", { class: "kind" },
        d.h("i", { "aria-hidden": "true" }), d.text(o.kind)) : null,
      heading,
      /* The machine-readable date, said once, in words. */
      dt.human ? d.h("time", { class: "when-said", datetime: dt.iso || null, text: dt.human }) : null,
      o.where ? d.h("p", { class: "where t-sentence t-muted", text: o.where, ref: function (el) {
        if (o.editKeys && o.editKeys.where) d.edit(el, o.editKeys.where);
      } }) : null,
      o.desc ? d.h("p", { class: "desc t-sentence", text: o.desc, ref: function (el) {
        if (o.editKeys && o.editKeys.desc) d.edit(el, o.editKeys.desc);
      } }) : null,
      (o.status || (o.actions && o.actions.length))
        ? d.h("div", { class: "acts" }, o.status || null, o.actions || null) : null
    );

    return card({ key: o.key, own: o.own, flush: true, lift: true, class: "card-dated", pencil: o.pencil },
      dateBlock(Object.assign({ own: o.own }, dt)), body);
  }

  /* ==========================================================================
     STATUS PILL — sign-up state. A <span>, not a control. Words AND colour.
     opts { state:"open"|"full"|"none", label }
     aria: none needed — it is text. It sits FIRST on the action row so the
     state is read before the button that acts on it.
     ========================================================================== */
  var STATUS_CLASS = { open: "is-open", full: "is-full", none: "" };
  function statusPill(opts) {
    var o = opts || {}, d = D();
    var s = o.state || "none";
    return d.h("span", { class: d.cx("chip-status", STATUS_CLASS[s]), data: { state: s }, text: o.label || "" });
  }

  /* ==========================================================================
     COUNT BADGE — A NUMBER, NEVER A WORD, AND IT COUNTS WHAT IS WAITING.
     Not what exists. "3" beside Training means three things are still to do; it
     never means "you have three modules". A badge showing what exists is a
     decoration that looks like a demand.
     opts { n, of (what is waiting, for the accessible name), max:99 }
     Returns null at n<=0 — a zero badge is a badge saying nothing is waiting,
     which is a thing to say in the absence of a badge.

     aria: the digit alone is meaningless out of context, so the accessible name
     is written out — "3 still to do" — and the visible digit is aria-hidden.
     data-nostamp goes on it, reason "count": this is a NUMBER, not copy, and
     the auto-stamper would otherwise offer a director the chance to edit it.
     ========================================================================== */
  function countBadge(opts) {
    var o = opts || {}, d = D();
    var n = Number(o.n) || 0;
    if (n <= 0) return null;
    var max = o.max || 99;
    var shown = n > max ? max + "+" : String(n);
    var el = d.h("span", { class: "count-badge" },
      d.h("span", { class: "vh", text: shown + " " + (o.of || "waiting") }),
      d.h("span", { "aria-hidden": "true", text: shown })
    );
    return d.nostamp(el, "count");
  }

  /* ==========================================================================
     CHIP — a filter, or a layer.
     opts { label, pressed:false, own:null, layer:false, disabled:false,
            key, onToggle, describedBy, class }

     NO ::after TICK ON THE PRESSED STATE. aria-pressed already announces it;
     v6's content:"✓" is read into the accessible name, so its chip says
     "Events ✓, pressed" — the state twice, once as a symbol. The pressed state
     is drawn with ground and weight, and (for a layer) with a MASKED shape,
     which has no text content at all.

     A chip carrying an ownership dot does not invert when pressed: every one of
     the seven hues on charcoal measures between 1.53:1 and 2.18:1, so the dot
     disappears. It takes the outlined treatment instead.

     aria: a real <button> with aria-pressed. Two filter chips at most above a
     list; anything that is a destination rather than a filter is a link at the
     bottom, under a rule.
     ========================================================================== */
  function chip(opts) {
    var o = opts || {}, d = D();
    var el = d.h("button", {
      type: "button",
      class: d.cx("chip", o.layer && "chip-layer", o.own && "chip-own", o.class),
      disabled: !!o.disabled,
      data: { key: o.key || null },
      aria: { pressed: String(!!o.pressed), describedby: o.describedBy || null },
      on: o.onToggle ? { click: function (ev) {
        var next = el.getAttribute("aria-pressed") !== "true";
        el.setAttribute("aria-pressed", String(next));
        o.onToggle(next, ev, el);
      } } : null
    });
    if (o.own) el.appendChild(d.h("i", { class: d.cx("dot", ownClass(o.own)), "aria-hidden": "true" }));
    el.appendChild(d.h("span", { class: "lbl", text: o.label || "" }));
    if (o.count !== undefined && o.count !== null) {
      var b = countBadge({ n: o.count, of: o.countOf || (o.label + " waiting") });
      if (b) el.appendChild(b);
    }
    return el;
  }

  /* A row of chips. group role + a real label, so the set is announced as a set
     rather than as loose buttons. */
  function chips(opts, items) {
    var o = opts || {}, d = D();
    return d.h("div", { class: d.cx("chips", o.class), role: "group", aria: { label: o.label || null } }, items);
  }

  /* ==========================================================================
     SEG — the segmented view switch. A WHITE PILL ON A CREAM TRACK, 999px, on
     --cream-deep. NOT the red split button the site ships today; that is
     retired. Two or three options, never more — a fourth is a filter row.
     opts { label (REQUIRED — the group's name), value, options:[{value,label}],
            onChange, key, class }
     aria: role="group" with a name, and aria-pressed on each button. Not a
     radiogroup: a radiogroup takes over the arrow keys, and this control sits
     in a toolbar where the arrow keys already mean something.
     THE TWO VIEW SWITCHES THAT ARE NOT THIS CONTROL. Events' List/Month and
     Links' Board/List are radiogroups — Nicholas's ruling, 13 September 2026 —
     and neither sits in a toolbar whose arrow keys mean anything else.
     radioKeys() below gives them the keyboard that role promises; seg() itself
     stays a pressed group.
     ========================================================================== */
  function seg(opts) {
    var o = opts || {}, d = D();
    if (!o.label) throw new Error("components.seg: label is required — an unnamed group announces nothing.");
    var options = o.options || [];
    if (options.length > 3) {
      throw new Error("components.seg: " + options.length + " options. Two or three, never more — a fourth is a filter row.");
    }
    var box = d.h("div", { class: d.cx("seg", o.class), role: "group", aria: { label: o.label }, data: { key: o.key || null } });
    options.forEach(function (opt) {
      var b = d.h("button", {
        type: "button",
        aria: { pressed: String(opt.value === o.value) },
        data: { value: opt.value },
        text: opt.label,
        on: { click: function (ev) {
          d.qsa("button", box).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          if (o.onChange) o.onChange(opt.value, ev, b);
        } }
      });
      box.appendChild(b);
    });
    return box;
  }

  /* ==========================================================================
     RADIOKEYS — the keyboard a radiogroup promises. 14 September 2026.
     role="radiogroup" tells a screen reader "1 of 2" and that the arrow keys
     move the choice. Without the keys, the control says that and then does
     nothing when the person does what it said.
     ONE TAB STOP for the group — the checked option, or the first when none is.
     Arrow keys, Home and End move to an option AND CHOOSE IT, by clicking it, so
     a choice made from the keyboard goes through the page's own click handler
     and nothing else. The page redraws on a choice, so putting focus on the new
     option is the page's job; both callers do it. Bind once per render, to the
     group element: the group is rebuilt with the page, so listeners never stack.
     A key typed into editable text inside an option is left alone — in edit
     mode the option's words are a field. So is a key held with Alt, Ctrl or
     Cmd, because Alt+Left and Cmd+Left are Back. An auto-repeated key chooses
     nothing: held down it would choose on every repeat, and on Links every
     choice is a saved preference. Disabled, aria-disabled and hidden options
     are not somewhere to land: the keys skip them and none of them is a Tab stop —
     unless every option is one of them, when the group keeps the tab order the
     page drew.
     ========================================================================== */
  function radioKeys(group) {
    if (!group) return group;
    var all = [].slice.call(group.querySelectorAll('[role="radio"]'));
    var radios = all.filter(function (r) {
      return !r.disabled && r.getAttribute("aria-disabled") !== "true" && !r.hidden;
    });
    if (!radios.length) return group;
    var on = radios.filter(function (r) { return r.getAttribute("aria-checked") === "true"; })[0] || radios[0];
    all.forEach(function (r) { r.tabIndex = r === on ? 0 : -1; });
    group.addEventListener("keydown", function (ev) {
      var t = ev.target;
      if (!t || t.isContentEditable) return;
      var i = radios.indexOf(t.closest ? t.closest('[role="radio"]') : t);
      if (i < 0) return;
      var n = radios.length;
      var j = (ev.key === "ArrowRight" || ev.key === "ArrowDown") ? (i + 1) % n
            : (ev.key === "ArrowLeft" || ev.key === "ArrowUp") ? (i - 1 + n) % n
            : ev.key === "Home" ? 0
            : ev.key === "End" ? n - 1 : -1;
      if (j < 0 || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      ev.preventDefault();
      if (!ev.repeat && j !== i) radios[j].click();
    });
    return group;
  }

  /* ==========================================================================
     FROW — THE ONE-ROW FORM FIELD, and the single most important correction in
     this wave.

     v6's .frow uses a <div> as the label cell. That is why 46 of its form
     controls have no programmatic label at all — every <select class="t">,
     every <input class="t">, every <textarea class="paste"> in the edit pop-up,
     the bulk-add screens and all nine admin settings blocks. It is the largest
     accessibility defect in the prototypes and it sits inside the model the
     whole admin design rests on. THE LABEL CELL HERE IS A <label for>.

     opts { label (REQUIRED), control:"input"|"select"|"textarea"|"switch"|node,
            id, name, value, type:"text", options:[{value,label}], rows,
            placeholder, required, disabled, readOnly, error, key, editKey,
            after (nodes on the same line — a unit, a button), onInput,
            onChange, autocomplete, inputmode, min, max, step }

     `error` is the ONE sentence allowed near a control, and it reads
     failed-action-then-recovery: "Unable to Save. End time must be after start
     time." It is wired with aria-describedby and aria-invalid, so it is
     announced when focus reaches the field rather than only seen.

     There is no `hint`. There is no `sub`. A sentence under a control is
     refused unless Nicholas approved that exact sentence, and then it is a
     legal line or a wizard question, which are their own components.

     aria: label→control by id, always; error by aria-describedby; required by
     the `required` attribute AND a visible mark, because required-by-colour is
     required-by-nothing.
     ========================================================================== */
  function frow(opts) {
    var o = opts || {}, d = D();
    if (!o.label) throw new Error("components.frow: label is required. A frow without one is v6's defect.");
    var id = o.id || d.uid("f");
    var errId = id + "-err";
    var ctl = buildControl(o, id, errId);

    var lab = d.h("label", { class: "k", for: id },
      d.h("span", { class: "lbl", text: o.label, ref: function (el) { if (o.editKey) d.edit(el, o.editKey); } }),
      o.required ? d.h("span", { class: "req", "aria-hidden": "true", text: "*" }) : null
    );

    var line = d.h("div", { class: "line" }, ctl, o.after || null);
    var v = d.h("div", { class: "v" }, line,
      o.error ? d.h("p", { class: "msg msg-error", id: errId, text: o.error }) : null);

    return d.h("div", {
      class: d.cx("frow", o.class), data: { key: o.key || null, field: o.name || null }
    }, lab, v);
  }

  function buildControl(o, id, errId) {
    var d = D();
    var shared = {
      id: id, name: o.name || id, class: d.cx("ctl", o.controlClass),
      disabled: !!o.disabled, required: !!o.required,
      aria: { invalid: o.error ? "true" : null, describedby: o.error ? errId : (o.describedBy || null) }
    };
    if (o.control && o.control.nodeType) {
      /* A caller-supplied node still has to carry the id, or the label points at
         nothing. This is the one place that is enforced rather than trusted. */
      o.control.id = id;
      return o.control;
    }
    if (o.control === "select") {
      var sel = d.h("select", shared);
      (o.options || []).forEach(function (opt) {
        sel.appendChild(d.h("option", { value: opt.value, selected: opt.value === o.value, text: opt.label }));
      });
      if (o.onChange) sel.addEventListener("change", o.onChange);
      return sel;
    }
    if (o.control === "textarea") {
      var ta = d.h("textarea", Object.assign({}, shared, {
        rows: o.rows || 4, placeholder: o.placeholder || null, readonly: o.readOnly || null
      }));
      ta.value = o.value == null ? "" : String(o.value);
      if (o.onInput) ta.addEventListener("input", o.onInput);
      return ta;
    }
    if (o.control === "switch") return quickSlider({ label: o.label, id: id, checked: !!o.value, onChange: o.onChange, hideLabel: true });
    /* control:"combo" — a text input with the one typeahead attached. It is deliberately the
       SAME <input> every other text field is, so everything already true of a field stays
       true: the width cap, the focus ring, the label wiring, the error plumbing. The combobox
       decorates it; it does not replace it. `values` or `load` says where the suggestions come
       from, and `existing` is what stops it offering a duplicate. */
    if (o.control === "combo") {
      var cbi = d.h("input", Object.assign({}, shared, {
        type: "text", value: o.value == null ? "" : String(o.value),
        placeholder: o.placeholder || null, inputmode: o.inputmode || null
      }));
      if (o.onInput) cbi.addEventListener("input", o.onInput);
      if (o.onChange) cbi.addEventListener("change", o.onChange);
      combo({ input: cbi, values: o.values, load: o.load, limit: o.limit,
              existing: o.existing, labelOf: o.labelOf, noteOf: o.noteOf,
              openOnFocus: o.openOnFocus, onPick: o.onPick });
      return cbi;
    }

    var inp = d.h("input", Object.assign({}, shared, {
      type: o.type || "text", value: o.value == null ? "" : String(o.value),
      placeholder: o.placeholder || null, readonly: o.readOnly || null,
      autocomplete: o.autocomplete || null, inputmode: o.inputmode || null,
      min: o.min == null ? null : o.min, max: o.max == null ? null : o.max,
      step: o.step == null ? null : o.step
    }));
    if (o.onInput) inp.addEventListener("input", o.onInput);
    if (o.onChange) inp.addEventListener("change", o.onChange);
    return inp;
  }

  /* A form: a list of frows with one boundary rule between them. */
  function form(opts, rows) {
    var o = opts || {}, d = D();
    return d.h("form", { class: d.cx("form", o.class), novalidate: true, data: { key: o.key || null },
      on: o.onSubmit ? { submit: o.onSubmit } : null }, rows);
  }

  /* THE FORM-LEVEL ERROR — one sentence, above the submit, failed-action then
     recovery. role="alert" so it is announced the moment it appears. */
  function formError(message) {
    var d = D();
    if (!message) return null;
    return d.h("p", { class: "form-error", role: "alert" },
      d.h("span", { class: "ic", "aria-hidden": "true", text: "!" }),
      d.h("span", { text: message }));
  }

  /* ==========================================================================
     FIELD ERRORS — THE ONE WAY A LIVE FORM SAYS WHICH FIELD FAILED.

     frow() wires an error correctly when a form is DRAWN with one (the error
     sentence at <control id>-err, aria-invalid and aria-describedby on the
     control). What nothing had — the CON-03 finding of the 30 November 2026
     accessibility audit — is the same wiring for a form that is already on
     screen when the failure is known: a submit the server refused, a wizard
     step that will not advance, the sign-in form. Those paths each wrote a
     sentence into a box somewhere and left the field itself unmarked, so a
     screen reader was never told which field failed. Every one of them now
     goes through here.

       mark(control, message, opts) — set aria-invalid on the control, put
         the sentence in the error element at <control id>-err (frow's own
         convention, so a drawn error and a marked one are interchangeable),
         and point aria-describedby at it, keeping any id already there (a
         help sentence stays described too). opts.errorEl names an element
         the caller already owns as the sentence's home — sign-in's
         #signin-err — and then mark only wires the aria, never creates or
         removes an element.
       clear(control) — the exact reverse: aria-invalid off, the error id
         out of aria-describedby, and the error element removed when this
         helper created or claimed it (a caller's own element is left).
       clearAll(root) — clear() on every marked control under root, and any
         helper summary under root removed. Run it when a form is tried
         again, so a stale mark never outlives its sentence.
       summary(root, errors) — the error summary the Public site's forms
         already use: a box at the top of the form, role="alert", one link
         per failed field, the link's words naming the field ("Email
         Address: …") and carrying the field's own sentence; pressing a link
         moves focus to the field. errors is [{control, message, label?}] —
         with no label given, the control's own <label for> supplies it.
       report(root, errors, opts) — the one call a submit handler makes:
         clearAll, mark every field, draw the summary, and move focus to it
         (opts.focus: false keeps focus where it is). Returns the summary.

     The words stay the caller's — this helper composes no sentence of its
     own beyond the summary's count line. A field's sentence names what is
     wrong and how to put it right, in the caller's existing words; the
     helper's whole job is that the sentence is TIED to the field.
     ========================================================================== */
  /* Which sentence element a field was tied to, remembered so clear() can
     untie the caller's own element (sign-in's #signin-err) as exactly as
     mark() tied it. Page-lifetime only, which is all a tie ever spans. */
  var fieldErrorTies = typeof WeakMap === "function" ? new WeakMap() : null;

  function fieldErrorMark(control, message, opts) {
    var o = opts || {}, d = D();
    if (!control || !control.nodeType) return null;
    if (!control.id) control.id = d.uid("f");
    var errEl = o.errorEl || document.getElementById(control.id + "-err");
    /* The id tied to the field is the sentence element's OWN id: a caller
       that hands over its element (sign-in's #signin-err, a question's
       .onb-error) keeps that id — pointing describedby at this field's
       <id>-err convention name instead would name an element that does
       not exist, and the tie would announce nothing. */
    var errId = errEl && errEl.id ? errEl.id : control.id + "-err";
    if (!errEl) {
      errEl = d.h("p", { class: "msg msg-error field-err", id: errId, text: message });
      errEl.setAttribute("data-field-err", "1");
      var row = control.closest ? control.closest(".frow") : null;
      var cell = row ? row.querySelector(".v") : null;
      if (cell) cell.appendChild(errEl);
      else if (control.parentNode) control.parentNode.insertBefore(errEl, control.nextSibling);
    } else {
      errEl.textContent = message;
      if (!o.errorEl) { errEl.setAttribute("data-field-err", "1"); errEl.classList.add("field-err"); }
      if (errEl.hidden) errEl.hidden = false;
    }
    if (fieldErrorTies) fieldErrorTies.set(control, errEl);
    control.setAttribute("aria-invalid", "true");
    var ids = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    if (ids.indexOf(errId) < 0) ids.push(errId);
    control.setAttribute("aria-describedby", ids.join(" "));
    return errEl;
  }

  function fieldErrorClear(control) {
    if (!control || !control.id) return;
    var tied = fieldErrorTies ? fieldErrorTies.get(control) : null;
    var tiedId = tied && tied.id ? tied.id : null;
    control.removeAttribute("aria-invalid");
    var ids = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter(function (x) { return x && x !== control.id + "-err" && x !== tiedId; });
    if (ids.length) control.setAttribute("aria-describedby", ids.join(" "));
    else control.removeAttribute("aria-describedby");
    var errEl = document.getElementById(control.id + "-err");
    if (errEl && errEl.hasAttribute("data-field-err")) errEl.remove();
    if (fieldErrorTies) fieldErrorTies.delete(control);
  }

  function fieldErrorClearAll(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.hasAttribute && root.hasAttribute("aria-invalid")) fieldErrorClear(root);
    var marked = root.querySelectorAll("[aria-invalid]");
    for (var i = 0; i < marked.length; i++) fieldErrorClear(marked[i]);
    var sums = root.querySelectorAll(".error-summary[data-field-err]");
    for (var j = 0; j < sums.length; j++) sums[j].remove();
  }

  /* Focus a field the summary named. A control that cannot take focus on its
     own (a group box) is given tabindex -1 for the purpose, the way the
     dialog save errors already do. */
  function fieldErrorFocus(control) {
    if (!control || !control.focus) return;
    var focusable = /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(control.tagName) || control.tabIndex >= 0;
    if (!focusable) control.setAttribute("tabindex", "-1");
    control.focus();
  }

  function fieldErrorSummary(root, errors, opts) {
    var o = opts || {}, d = D();
    var old = root.querySelectorAll(".error-summary[data-field-err]");
    for (var i = 0; i < old.length; i++) old[i].remove();
    if (!errors || !errors.length) return null;
    var head = errors.length === 1
      ? edt("ui:field-error:one", "There is 1 problem.")
      : edf("ui:field-error:many", "There are {n} problems.", { n: errors.length });
    var items = errors.map(function (e) {
      var label = e.label || "";
      if (!label && e.control.id) {
        var lab = document.querySelector('label[for="' + e.control.id + '"]');
        if (lab) label = lab.textContent.replace(/\s*\*\s*$/, "").trim();
      }
      var text = label && String(e.message).indexOf(label) !== 0 ? label + ": " + e.message : e.message;
      var a = d.h("a", { href: "#" + e.control.id, text: text });
      a.addEventListener("click", function (ev) { ev.preventDefault(); fieldErrorFocus(e.control); });
      return d.h("li", {}, a);
    });
    var box = d.h("div", { class: "error-summary", role: "alert", tabindex: "-1", data: { fieldErr: "1" } },
      d.h("p", { class: "error-summary-head", text: head }),
      d.h("ul", { class: "error-summary-list" }, items));
    if (o.before && o.before.parentNode === root) root.insertBefore(box, o.before);
    else if (root.firstChild) root.insertBefore(box, root.firstChild);
    else root.appendChild(box);
    return box;
  }

  function fieldErrorReport(root, errors, opts) {
    var o = opts || {};
    fieldErrorClearAll(root);
    if (!errors || !errors.length) return null;
    errors.forEach(function (e) { fieldErrorMark(e.control, e.message, { errorEl: e.errorEl || null }); });
    var box = fieldErrorSummary(root, errors, o);
    if (box && o.focus !== false) box.focus();
    return box;
  }

  var fieldError = {
    mark: fieldErrorMark, clear: fieldErrorClear, clearAll: fieldErrorClearAll,
    summary: fieldErrorSummary, report: fieldErrorReport, focus: fieldErrorFocus
  };

  /* ==========================================================================
     MATCH — the one ranker. Normalising, prefix and typo tolerance, in one place.
     ==========================================================================
     WHY IT IS HERE AND NOT BESIDE THE FINDER. app.js's resource finder had findNorm(),
     findPreLen() and findFuzzy(), written against the review workbook's search config and
     measured — they are the right implementations and none of them is re-written here. They
     are MOVED here, and app.js now delegates to them, because the admin combobox needs the
     same three and a second fuzzy matcher is exactly the "competing implementation" this
     change was told not to create (CLAUDE.md rule 3).

     THE NUMBERS ARE THE WORKBOOK'S, carried across unchanged: five letters minimum for a
     prefix and for a typo, because four lets "care" reach "career" and "cat" reach "car".

     rank(values, query, opts) -> [{ value, score, why }], best first.
       · containment scores 1.00     — the field actually holds what was typed
       · an exact whole-value match is lifted above every containment, and a value that
         STARTS with the query above every other containment. exact_before_prefix, as
         arithmetic rather than as a second sort.
       · a prefix hit scores at most 0.35, less the shorter the overlap
       · a typo hit scores 0.20
     Ties break on the shorter value, then alphabetically, so the order is stable for one
     query and does not depend on the order the values arrived in.

     NOTHING HERE RECORDS ANYTHING. It takes an array and a string and returns an array.
     Iron rule 5 — no behavioural tracking — is not a rule this file has to remember, because
     there is nowhere for it to write. */
  var MATCH_MIN = 5;
  function mNorm(s) {
    return (s || "").toLowerCase().replace(/['‘’]/g, "")
      .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function mPreLen(hay, word) {
    if (!hay || !word || word.length <= MATCH_MIN) return 0;
    for (var i = word.length - 1; i >= MATCH_MIN; i--) {
      if (hay.indexOf(word.slice(0, i)) >= 0) return i;
    }
    return 0;
  }
  function mFuzzy(word, hay) {
    if (word.length < MATCH_MIN || !hay) return false;
    var i;
    for (i = 0; i < word.length; i++) {                       /* a dropped letter */
      var cut = word.slice(0, i) + word.slice(i + 1);
      if (cut.length >= 3 && hay.indexOf(cut) >= 0) return true;
    }
    for (i = 0; i < word.length - 1; i++) {                   /* a swapped pair */
      var sw = word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2);
      if (sw !== word && hay.indexOf(sw) >= 0) return true;
    }
    return false;
  }
  function mRank(values, query, opts) {
    var o = opts || {}, q = mNorm(query), out = [];
    (values || []).forEach(function (v) {
      var value = v && v.value !== undefined ? v.value : v;
      var hay = mNorm(o.textOf ? o.textOf(v) : value);
      if (!hay) return;
      var score = 0, why = "";
      if (!q) { score = 0.01; why = "all"; }
      else if (hay === q) { score = 1.6; why = "exact"; }
      else if (hay.indexOf(q) === 0) { score = 1.3; why = "starts"; }
      else if (hay.indexOf(q) >= 0) { score = 1; why = "contains"; }
      else {
        var p = mPreLen(hay, q);
        if (p && q.indexOf(" ") < 0) { score = 0.35 * (p / q.length); why = "prefix"; }
        else if (mFuzzy(q, hay)) { score = 0.2; why = "close"; }
      }
      if (score > 0) out.push({ item: v, value: value, score: score, why: why });
    });
    out.sort(function (a, b) {
      return (b.score - a.score) ||
             (String(a.value).length - String(b.value).length) ||
             String(a.value).localeCompare(String(b.value));
    });
    return o.limit ? out.slice(0, o.limit) : out;
  }

  /* ==========================================================================
     COMBO — the one typeahead. A text input a person may type anything into, with
     a ranked list of what the roster already holds underneath it.
     ==========================================================================
     WHEN TO REACH FOR IT, and this list is the rule rather than a hint. A combobox is for a
     field whose answers are a CONTROLLED VOCABULARY THAT GROWS — existing people, roles,
     teams, programmes, titles, slots. It is NOT for:
       · a small closed set — that is a <select>, which says "these and no others" and needs
         no typing at all;
       · free narrative — a description, a note, a reason;
       · an identifier, a credential or a secret — a password, a Workday ID, an address.
     A suggestion list on a password box is a list of other people's passwords.

     WHAT IT DOES NOT DO, on purpose: it stores nothing. No history, no recents, no "you
     searched for". Iron rule 5 — a flag is written when somebody ACTS, never when something
     is merely SHOWN — and a typeahead is the purest example of a control that is shown.

     THE VALUE IS CANONICAL. `values` may be plain strings or { value, label, note }. What is
     written into the input on selection is always `value`; `label` is only what is drawn. A
     field whose display differs from what is stored therefore cannot store the display.

     opts { input (REQUIRED — the control this decorates),
            values | load(cb), limit:8, existing:[], onPick, labelOf, noteOf, id }

     THE FOUR STATES ARE ALL DRAWN, because a list that is silently empty is a list a person
     assumes is broken: loading · no values at all (empty) · values but none match (no result)
     · the load failed (error, and it says so rather than looking like "nothing matches").

     ESCAPE CLOSES THE LIST, NOT THE DIALOG. The keydown handler calls stopPropagation() only
     while the list is open, so the first Escape closes the panel and the second reaches the
     <dialog> and closes it. A combobox that swallowed Escape unconditionally would trap
     somebody inside a pop-up; one that never swallowed it would throw away their work on a
     keystroke meant to dismiss a suggestion list.

     aria: role="combobox" with aria-expanded, aria-controls, aria-autocomplete="list" and
     aria-activedescendant on the INPUT — which is where a screen reader looks — and
     role="listbox"/"option" with real ids on the panel. The panel is position:fixed and
     parented to the nearest <dialog> for the reason .ap-drop already records: .dlg-body
     scrolls, so a panel inside it is clipped near the bottom, and <body> is inert under
     showModal() so a panel there renders behind the backdrop and refuses every click.
     ========================================================================== */
  function combo(opts) {
    var o = opts || {}, d = D();
    var input = o.input;
    if (!input) throw new Error("components.combo: input is required.");
    var id = o.id || d.uid("cb");
    var panel = d.h("div", { class: "ap-drop cb-drop", role: "listbox", id: id + "-list", hidden: "hidden" });
    /* THE PANEL OPENS IN THE TOP LAYER, AND STAYS A CHILD OF THE <dialog>. Measured 23 October
       2026 on Send Them a Link, step 3, in WebKit and Chromium alike: the glass `.dlg` carries
       backdrop-filter, and backdrop-filter makes an element the containing block for every
       `position: fixed` descendant — the same trap the transform note in components.css
       describes. So place()'s screen coordinates were read from the pop-up's corner: the Min
       hours list drew 310px right and 84px down of its field, the dialog clipped it, and a press
       on a row landed on the backdrop. A popover in the top layer is placed against the screen
       whatever its ancestors carry, and is never clipped by them; it stays in the dialog's
       subtree, so showModal() does not make it inert. `manual`, because this file already owns
       every way the list closes. Where the browser has no popover, place() measures where the
       panel landed and takes the difference back off. */
    var TOP = typeof panel.showPopover === "function";
    if (TOP) panel.setAttribute("popover", "manual");
    /* RESOLVED WHEN THE PANEL IS SHOWN, NEVER WHEN IT IS BUILT. Measured 12 September 2026 on
       #/admin/addperson: apControl() builds its <input>, calls combo() on it, and only THEN
       puts it in a frow — so at construction the input has no parent, closest("dialog") is
       null, and host was pinned to document.body for the life of the field. The wizard opens
       with showModal(), which makes everything outside the <dialog> inert and paints it under
       the backdrop, so all twelve field dropdowns rendered behind the scrim and refused every
       click. The paragraph above this function already stated that consequence; what it did
       not say is that the lookup has to happen late, because the input is not in the tree yet.
       app.js's apCombo resolved it inside show() for exactly this reason. */
    function hostFor() {
      return (input.closest && input.closest("dialog")) || document.body;
    }
    var open = false, rows = [], active = -1, values = null, state = "idle", picking = false;
    var txt = Object.assign({
      loading: edt("ui:combo:loading", "Loading…"),
      error: edt("ui:combo:unable-to-load-suggestions-type-the", "Unable to Load Suggestions. Type the value in full."),
      empty: edt("ui:combo:nothing-uses-this-field-yet-anything", "Nothing uses this field yet. Anything you type is accepted."),
      none: edt("ui:combo:nobody-has-that-yet-it-is", "Nobody has that yet. It is still accepted.")
    }, o.text || {});

    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", id + "-list");
    input.setAttribute("aria-autocomplete", "list");
    /* A BROWSER'S OWN AUTOFILL ON TOP OF THIS IS TWO LISTS OVER ONE BOX. */
    input.setAttribute("autocomplete", "off");

    /* FLIPS ABOVE THE BOX WHERE THERE IS MORE ROOM THERE, and follows the box when something
       scrolls (onScroll, below). The flip is lifted from app.js's apCombo, which is the
       implementation this one absorbed — it had the placement right and the semantics wrong,
       and taking the good half is the point of consolidating rather than replacing. */
    function place() {
      var r = input.getBoundingClientRect();
      var below = window.innerHeight - r.bottom, above = r.top;
      var down = below >= 160 || below >= above;
      panel.style.width = Math.max(r.width, 200) + "px";
      panel.style.maxHeight = Math.round(Math.max(120, Math.min(232, (down ? below : above) - 12))) + "px";
      var left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 200) - 8)));
      var edge = down ? Math.round(r.bottom + 4) : Math.round(window.innerHeight - r.top + 4);
      panel.style.left = left + "px";
      if (down) { panel.style.top = edge + "px"; panel.style.bottom = "auto"; }
      else { panel.style.bottom = edge + "px"; panel.style.top = "auto"; }
      /* WHERE IT LANDED, NOT WHERE IT WAS SENT. Zero in the top layer; the containing block's
         offset anywhere an ancestor still re-anchors a fixed box. */
      var got = panel.getBoundingClientRect();
      var dx = got.left - left, dy = down ? got.top - edge : (window.innerHeight - got.bottom) - edge;
      if (Math.abs(dx) >= 1) panel.style.left = Math.round(left - dx) + "px";
      if (Math.abs(dy) >= 1) panel.style[down ? "top" : "bottom"] = Math.round(edge - dy) + "px";
    }
    /* STILL ON SCREEN, AND STILL INSIDE WHATEVER SCROLLS IT. The wizard's step scrolls inside the
       dialog, so a field can leave the pop-up's window while it is still inside the browser's. */
    function inView() {
      var r = input.getBoundingClientRect();
      if (!r.width || r.bottom <= 0 || r.top >= window.innerHeight) return false;
      for (var a = input.parentElement; a && a !== document.body; a = a.parentElement) {
        if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowY)) continue;
        var q = a.getBoundingClientRect();
        if (r.bottom <= q.top || r.top >= q.bottom) return false;
      }
      return true;
    }
    function say(cls, text) {
      d.mount(panel, d.h("p", { class: d.cx("ap-opt-none", cls), role: "status", text: text }));
    }
    function draw() {
      var q = String(input.value || "");
      /* THE FOUR STATE SENTENCES COME FROM THE CALLER, with an editor key attached where the
         caller has one. This file holds no member-facing copy — frow() refuses to build without
         a `label` for the same reason — so a string here would be a string gates/coverage.mjs
         finds rendered with no key, and a director could never re-word it. */
      if (state === "loading") { say("cb-loading", txt.loading); return; }
      if (state === "error") { say("cb-error", txt.error); return; }
      if (!values || !values.length) { say("cb-empty", txt.empty); rows = []; return; }
      /* A VALUE SOMEBODY ALREADY HAS IS NOT OFFERED AGAIN. `existing` is what stops a list of
         people or slots offering a duplicate of something already chosen on this form. */
      var taken = {};
      (o.existing || []).forEach(function (x) { taken[mNorm(x)] = 1; });
      var ranked = mRank(values.filter(function (v) {
        return !taken[mNorm(v && v.value !== undefined ? v.value : v)];
      }), q, { limit: o.limit || 8, textOf: o.labelOf });
      rows = ranked;
      if (!ranked.length) { say("cb-none", txt.none); return; }
      d.mount(panel, d.frag(ranked.map(function (r, i) {
        var label = o.labelOf ? o.labelOf(r.item) : r.value;
        var note = o.noteOf ? o.noteOf(r.item) : (r.item && r.item.note) || "";
        return d.h("button", {
          type: "button", class: "ap-opt", role: "option", id: id + "-o" + i,
          aria: { selected: i === active ? "true" : "false" },
          on: { click: function () { pick(i); } } },
          d.h("span", { class: "ap-opt-v", text: String(label) }),
          note ? d.h("span", { class: "ap-opt-n", text: String(note) }) : null);
      })));
      mark();
    }
    function mark() {
      var opts2 = panel.querySelectorAll(".ap-opt");
      for (var i = 0; i < opts2.length; i++) opts2[i].setAttribute("aria-selected", i === active ? "true" : "false");
      input.setAttribute("aria-activedescendant", active >= 0 ? id + "-o" + active : "");
      if (active >= 0 && opts2[active] && opts2[active].scrollIntoView) {
        opts2[active].scrollIntoView({ block: "nearest" });
      }
    }
    function show() {
      if (open) { place(); draw(); return; }
      var host = hostFor();
      if (panel.parentNode !== host) {
        host.appendChild(panel);
        /* A dialog that closes takes its list with it — a top-layer panel would outlive it. */
        if (host.matches("dialog") && !host._cbClose) {
          host._cbClose = true;
          host.addEventListener("close", function () { host.querySelectorAll(".cb-drop").forEach(function (p) {
            if (p._cbHide) p._cbHide(); }); });
        }
      }
      open = true; active = -1;
      if (panel._kExit) { clearTimeout(panel._kExit); panel._kExit = null; }
      panel.classList.remove("k-motion-out");
      panel.hidden = false;
      if (TOP) { try { panel.showPopover(); } catch (e) { /* already open, or not in the document */ } }
      input.setAttribute("aria-expanded", "true");
      syncChev();
      load(); draw(); place();
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onResize);
      /* A NEW PAGE TAKES THE LIST WITH IT. Measured 25 October 2026 on #/admin/addperson: with
         the field on screen, Back swapped the page without a scroll or a pointer, so neither
         closed the list, and Internal title's suggestions stayed drawn over People's roster with
         their field gone. The panel lives on <body> in the top layer, so the page swap never
         touches it. */
      window.addEventListener("hashchange", hideWrap);
      window.addEventListener("popstate", hideWrap);
    }
    panel._cbHide = function () { hide(true); };
    function hide(instant) {
      if (!open) return;
      open = false; active = -1;
      input.setAttribute("aria-expanded", "false");
      input.setAttribute("aria-activedescendant", "");
      syncChev();
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("hashchange", hideWrap);
      window.removeEventListener("popstate", hideWrap);
      /* Q-1257 EXIT: the drop leaves toward its field over one dropdown-exit
         run before it hides — except on a route change or a dialog teardown
         (instant=true), where lingering over the next page is the defect the
         hashchange listener exists to prevent. Reduced motion hides at once. */
      var finishHide = function () {
        panel.classList.remove("k-motion-out");
        if (TOP) { try { panel.hidePopover(); } catch (e) { /* already closed */ } }
        panel.hidden = true;
      };
      if (instant || toastReduced()) { finishHide(); return; }
      panel.classList.add("k-motion-out");
      panel._kExit = setTimeout(finishHide, 160);
    }
    function hideWrap() { hide(true); }
    function onResize() { if (open) place(); }
    function load() {
      if (values || state === "loading") return;
      if (o.values) { values = o.values.slice(); state = "ready"; return; }
      if (!o.load) { values = []; state = "ready"; return; }
      state = "loading";
      o.load(function (list, err) {
        state = err ? "error" : "ready";
        values = err ? null : (list || []);
        if (open) draw();
      });
    }
    function pick(i) {
      var r = rows[i];
      if (!r) return;
      input.value = String(r.value);
      /* THE FORM HEARS A REAL CHANGE, AND THIS COMBOBOX DOES NOT. Measured 12 September 2026:
         choosing a row filled the box, closed the list, and the list reopened before the frame
         was out. There are TWO doors back in, and guarding one of them is why this had to be
         measured twice: the `input` event dispatched below is the same event that opens the
         list, AND input.focus() re-enters through the focus listener. `picking` now covers the
         whole of pick() — both listeners read it — so a keystroke still opens the list on the
         very next tick and nothing this function does re-opens it. Cleared in a finally around
         everything, because an o.onPick that throws would otherwise leave the combobox
         permanently deaf to typing. */
      picking = true;
      try {
        hide();
        input.focus();
        if (o.onPick) o.onPick(r.value, r.item);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } finally { picking = false; }
    }

    /* THE CHEVRON IS THE COMBO'S, not the caller's. It was the caller's, and its aria-expanded
       was the ONLY expanded state in the markup — the input carried none — so a screen reader
       was told about a button and never about the field the list belongs to. One owner, two
       attributes, updated together. */
    var chev = o.chevron === false ? null : d.h("button", {
      type: "button", class: "ap-chev",
      aria: { label: o.chevronLabel || edt("ui:combo:show-suggestions", "Show suggestions"), expanded: "false", controls: id + "-list" },
      on: { click: function () {
        var wasOpen = open;
        if (wasOpen) { hide(); picking = true; } else { show(); }
        input.focus();
        picking = false;
      } } },
      /* `chev-d`, NOT `chevron`. The sprite has no `i-chevron` and never did: dom.icon() sets
         data-missing on a name it cannot resolve and components.css:1748 draws
         `outline:2px dashed var(--status-danger)` on it — visible, on purpose — so all twelve
         field chevrons on Add an Account painted as red dashed squares beside their inputs.
         That is the Add People screenshot, and it was one misspelled word. `i-chev-d` is the
         down chevron, which `.ap-chev[aria-expanded="true"] .ic{transform:rotate(180deg)}` has
         always assumed. gates/rules.mjs RULE 8 fails on any icon name with no symbol, over every
         shipped script rather than over app.js alone. */
      d.icon("chev-d"));
    function syncChev() { if (chev) chev.setAttribute("aria-expanded", open ? "true" : "false"); }
    /* THE LIST FOLLOWS ITS FIELD, AND CLOSES ONLY WHEN THE FIELD HAS GONE. It used to close on any
       scroll at all, and a capture listener on window hears the LIST's own scroll too: arrowing
       past the sixth row scrolled the list and shut it, and so did a finger scrolling it. On a
       phone, focusing the field scrolls the page to clear the keyboard, which shut the list as it
       opened. One placement per frame. */
    var scrollQueued = false;
    function onScroll(ev) {
      if (!open || scrollQueued) return;
      if (ev && ev.target && ev.target.nodeType === 1 && panel.contains(ev.target)) return;
      scrollQueued = true;
      requestAnimationFrame(function () {
        scrollQueued = false;
        if (!open) return;
        if (inView()) place(); else hide();
      });
    }

    input.addEventListener("input", function () { if (!picking) show(); });
    input.addEventListener("focus", function () { if (!picking && o.openOnFocus !== false) show(); });
    /* A PRESS ON THE LIST OR THE CHEVRON LEAVES THE FOCUS IN THE BOX. Safari, and Firefox on a
       Mac, never focus a pressed <button>: the box blurred on mouse-down, focus went to the body,
       and the blur check below shut the list before the click arrived, so a row held for longer
       than a tap chose nothing and the release landed on whatever was behind. Keeping the focus
       where it is means there is no blur to answer. Keyboard focus still reaches both. */
    function keepFocus(ev) { if (ev.button === 0) ev.preventDefault(); }
    panel.addEventListener("mousedown", keepFocus);
    if (chev) chev.addEventListener("mousedown", keepFocus);
    input.addEventListener("blur", function () { setTimeout(function () {
      if (open && document.activeElement !== input && !panel.contains(document.activeElement)) hide();
    }, 120); });
    input.addEventListener("keydown", onKey, true);
    function onKey(ev) {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        if (!open) { show(); return; }
        if (!rows.length) return;
        ev.preventDefault();
        active = ev.key === "ArrowDown"
          ? (active + 1 >= rows.length ? 0 : active + 1)
          : (active - 1 < 0 ? rows.length - 1 : active - 1);
        mark();
        return;
      }
      if (ev.key === "Enter" && open && active >= 0) { ev.preventDefault(); pick(active); return; }
      /* TAB TAKES THE HIGHLIGHTED ROW AND MOVES ON — it does not cancel. Not preventDefault'd,
         so focus still leaves the field, which is what Tab means. */
      if (ev.key === "Tab" && open) { if (active >= 0) pick(active); hide(); return; }
      if (ev.key === "Escape" && open) {
        /* THE INNER LIST FIRST. stopPropagation ONLY while open, so a second Escape reaches
           the <dialog> and closes it, which is what a person expects the key to do. */
        ev.stopPropagation(); ev.preventDefault(); hide(); input.focus(); return;
      }
    }
    /* A POINTER ANYWHERE ELSE CLOSES IT, in the capture phase so a click on another control
       does not have to wait for blur. Touch and mouse both reach the rows, because they are
       real <button>s inside the panel, a press on one keeps the focus in the box (keepFocus,
       above), and the blur handler waits 120ms to see where focus went. */
    document.addEventListener("pointerdown", function (ev) {
      if (!open) return;
      if (panel.contains(ev.target) || ev.target === input || (chev && chev.contains(ev.target))) return;
      hide();
    }, true);
    /* THE SAME KEY HANDLER ON THE CHEVRON AND THE PANEL, in capture, so Escape closes the list
       from wherever focus is — <dialog> closes itself on Escape and the innermost open thing is
       what the key means. Without this, opening a suggestion list and changing your mind threw
       away every field already filled in on the wizard. */
    if (chev) chev.addEventListener("keydown", onKey, true);
    panel.addEventListener("keydown", onKey, true);
    return { el: panel, chevron: chev, open: show, close: hide, isOpen: function () { return open; },
             setValues: function (list) { values = list || []; state = "ready"; if (open) draw(); } };
  }

  /* ==========================================================================
     QUICK SLIDER — the two-second change, made on the card, without opening a
     form. A real checkbox with a switch skin: it keeps Space, keeps the label
     click target, keeps form submission, and needs no keyboard code.
     opts { label (REQUIRED), checked, id, onChange, disabled, key, hideLabel }
     aria: role="switch" on the input, with aria-checked kept in step. The
     44px LABEL is the target and the 42x24 track is the ink.
     ========================================================================== */
  function quickSlider(opts) {
    var o = opts || {}, d = D();
    if (!o.label) throw new Error("components.quickSlider: label is required.");
    var id = o.id || d.uid("sw");
    var input = d.h("input", {
      type: "checkbox", role: "switch", id: id, class: "sw-in",
      checked: !!o.checked, disabled: !!o.disabled,
      aria: { checked: String(!!o.checked), label: o.hideLabel ? o.label : null },
      data: { key: o.key || null },
      on: { change: function (ev) {
        input.setAttribute("aria-checked", String(input.checked));
        if (o.onChange) o.onChange(input.checked, ev);
      } }
    });
    return d.h("label", { class: d.cx("sw", o.class), for: id }, input,
      o.hideLabel ? null : d.h("span", { class: "lbl", text: o.label }));
  }

  /* ==========================================================================
     DIALOG — THE ONE POP-UP MECHANISM. The site has five today; this is the
     replacement for all of them. The round pencil opens THIS. Never an inline
     panel.

     opts { title (REQUIRED), sub, body, foot, key, size:"md"|"lg",
            onClose, closeLabel:"Close", startNodes,
            initialFocus: a selector string, an element, or a function
            called with the dialog element that returns either — where
            open() puts focus instead of the first field in the body }
     Returns { el, open(opener), close(result), setBody(node), isOpen() }.

     What it does, and each is a thing that used to be re-implemented per
     dialog: showModal() so the background is inert · aria-modal · Escape
     closes · FOCUS RETURNS to whatever opened it · focus is trapped inside
     while open · the page behind does not scroll, and does not jump when the
     scrollbar goes.

     Native <dialog> already gives Escape, inertness and focus return. The trap
     below is a belt for the case native focus containment is not there, and it
     is cheap: one keydown listener while open.

     aria: role=dialog + aria-modal come from <dialog> itself; the title is
     wired with aria-labelledby, and the sub — when there is one — with
     aria-describedby, because a sub that is only visual is a sentence a screen
     reader user is not given.
     ========================================================================== */
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),' +
    'textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

  /* THE SCROLL LOCK COUNTS DEPTH — added 18 August 2026 for the nested pop-up on one person's
     training, where a pencil inside a dialog opens a SECOND dialog over the first.
     Before this, the inner dialog captured window.scrollY while <body> was already fixed at
     top:-Npx — so it read 0 — and its close removed `is-locked` and scrolled the page to the
     top while the OUTER dialog was still open. The parent's state survived; the page under it
     did not. One counter: the first open locks and records the real offset, the last close
     unlocks and restores it. A single dialog behaves exactly as it did. */
  var LOCK_DEPTH = 0, LOCK_Y = 0;
  function lockPage(root) {
    if (LOCK_DEPTH === 0) {
      LOCK_Y = root.scrollY || root.pageYOffset || 0;
      document.body.style.top = -LOCK_Y + "px";
      document.body.classList.add("is-locked");
    }
    LOCK_DEPTH++;
  }
  function unlockPage(root) {
    LOCK_DEPTH = Math.max(0, LOCK_DEPTH - 1);
    if (LOCK_DEPTH > 0) return;
    document.body.classList.remove("is-locked");
    document.body.style.removeProperty("top");
    root.scrollTo(0, LOCK_Y);
  }

  function dialog(opts) {
    var o = opts || {}, d = D();
    if (!o.title) throw new Error("components.dialog: title is required.");
    var id = o.id || d.uid("dlg");
    var titleId = id + "-t", subId = id + "-s";
    var opener = null, locked = false, untrap = null;

    var closeBtn = button({
      kind: "icon", icon: "close", ariaLabel: o.closeLabel || edt("ui:dialog:close", "Close"),
      class: "dlg-x", onClick: function () { userClose("dismiss"); }
    });

    var bodyEl = d.h("div", { class: "dlg-body" }, o.body || null);
    var footEl = d.h("div", { class: "dlg-foot" }, o.startNodes ? d.h("div", { class: "start" }, o.startNodes) : null, o.foot || null);

    var el = d.h("dialog", {
      class: d.cx("dlg", o.size === "lg" && "dlg-lg", o.class),
      id: id, "aria-modal": "true",
      aria: { labelledby: titleId, describedby: o.sub ? subId : null },
      data: { key: o.key || null }
    },
      d.h("div", { class: "dlg-head" },
        d.h("div", { class: "dlg-head-txt" },
          d.h("h2", { class: "dlg-title", id: titleId, text: o.title }),
          o.sub ? d.h("p", { class: "dlg-sub", id: subId, text: o.sub }) : null),
        closeBtn),
      bodyEl,
      (o.foot || o.startNodes) ? footEl : null
    );
    /* THE HEADING (POPUP-STYLE, his ruling of 10 October 2026): the stamp carrying o.icon, in the owner's colour
       and with the owner's drawing when o.own or o.tone names one. Nothing built here is opened by the site on
       arrival, so nothing here carries the ribbon. */
    popDress(el.querySelector(".dlg-head"), { icon: o.icon, own: o.own, tone: o.tone, title: el.querySelector(".dlg-title") });

    /* A click on the backdrop is a click on the <dialog> itself, because the
       backdrop is a pseudo-element of it. Anything inside stops there. */
    el.addEventListener("click", function (ev) { if (ev.target === el) userClose("backdrop"); });
    el.addEventListener("cancel", function (ev) { ev.preventDefault(); userClose("escape"); });
    /* WF265-133: a caller may hold the dialog's own close paths (the wizard while its
       finishing save runs) through opts.beforeClose; programmatic close() is untouched. */
    function userClose(result) {
      if (typeof o.beforeClose === "function" && o.beforeClose(result) === false) return;
      api.close(result);
    }
    el.addEventListener("close", function () { afterClose(); });

    /* INITIAL FOCUS (workflow review 200, item 75). A caller whose first
       field is not the first focusable thing in the body — or whose body is
       mounted after open() — names the target instead of focusing a field
       by hand after opening, as the issue report and the re-auth pop-up
       used to. An unresolvable target falls back to the first field in
       the body, exactly as before. */
    function initialFocusTarget() {
      var t = o.initialFocus;
      if (!t) return null;
      try {
        if (typeof t === "function") t = t(el);
        if (typeof t === "string") t = el.querySelector(t);
      } catch (e) { return null; }
      if (!t || !el.contains(t) || typeof t.focus !== "function") return null;
      return t;
    }

    function trap() {
      return d.on(el, "keydown", function (ev) {
        if (ev.key !== "Tab") return;
        var list = d.qsa(FOCUSABLE, el).filter(function (n) {
          if (n.offsetParent !== null || n === document.activeElement) return true;
          try { return root.getComputedStyle(n).position === "fixed"; } catch (e) { return false; }
        });
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      });
    }

    function afterClose() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      drag = null; setY(0); el.classList.remove("dlg-in"); el.classList.remove("dlg-drag");
      if (untrap) { untrap(); untrap = null; }
      /* SCROLL LOCK OFF. position:fixed on <body> is what freezes the page;
         restoring the exact offset afterwards is what stops the "closing a
         dialog scrolls me to the top" complaint. Depth-counted since 18 August
         2026 — see lockPage/unlockPage above — so a nested dialog's close does
         not unlock the page out from under the dialog that is still open. */
      if (locked) { locked = false; unlockPage(root); }
      if (opener && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (e) { opener.focus(); } }
      opener = null;
      if (o.onClose) o.onClose(el.returnValue || "");
    }

    /* ======================================================================================
       THE POP-UP'S GESTURES — apple-design §2, §3, §5, §6 and §7. Stage 3, 12 September 2026.

       IT IS HERE AND NOT AT THE CALL SITES because this is the one factory every C.dialog goes
       through. app.js's appDialog() and openComingUp() hand-roll their own <dialog> and pin the
       body inline; they are deliberately untouched, so this reaches the factory's call sites
       only — which is the larger half and the one whose close path is already careful.

       THE SLIDER HALF OF STAGE 3 IS STRUCK, on his ruling of 12 September 2026. The plan asks
       the quick slider for grab-offset tracking and notch selection from a projected resting
       point; both implementations are two-state controls with no pointer handlers, and
       intranet.css:6777 records the draggable one being deliberately not ported. So the pop-up
       is §2's, §3's, §5's and §6's only adoption site, and it carries all four.
       ====================================================================================== */

    /* WHERE THE PANEL CAME FROM. The opener's centre, expressed as a percentage of the dialog's
       own box so transform-origin can use it, and clamped: a pencil far outside the panel would
       otherwise scale it from a point so distant that the growth reads as a slide. */
    function setOrigin(rect) {
      if (!rect || !rect.width) { el.style.removeProperty("--dlg-ox"); el.style.removeProperty("--dlg-oy"); return; }
      var box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      var clamp = function (n) { return n < -25 ? -25 : (n > 125 ? 125 : n); };
      var ox = clamp(((rect.left + rect.width / 2) - box.left) / box.width * 100);
      var oy = clamp(((rect.top + rect.height / 2) - box.top) / box.height * 100);
      el.style.setProperty("--dlg-ox", ox.toFixed(2) + "%");
      el.style.setProperty("--dlg-oy", oy.toFixed(2) + "%");
      /* The class is removed when the animation ends so a re-open runs it again. */
      el.classList.add("dlg-in");
    }
    el.addEventListener("animationend", function () { el.classList.remove("dlg-in"); });

    /* THE DRAG. Motion comes from BSI.motion, which Stage 2 wrote and nothing has called until
       now — the spring, the velocity tracker, the momentum projection and the rubber-band. */
    var drag = null, raf = 0;
    function motion() { return (root.BSI && root.BSI.motion) || null; }
    function setY(y) { el.style.setProperty("--dlg-dy", y ? y.toFixed(2) + "px" : "0px"); }
    function reduced() {
      try { return root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches; }
      catch (e) { return false; }
    }

    function settle(fromY, velocity, dismiss) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      var M = motion();
      /* UNDER REDUCED MOTION THE RELEASE SNAPS. The drag itself is direct manipulation and stays
         — a finger moving a panel is not motion the interface started. What goes is the spring
         afterwards, which is. */
      if (!M || reduced()) { setY(0); el.classList.remove("dlg-drag"); if (dismiss) api.close("dismiss"); return; }
      var target = dismiss ? (el.getBoundingClientRect().height + 80) : 0;
      var s = M.spring({ from: fromY, to: target, velocity: velocity, damping: dismiss ? 1 : 0.82, response: 0.34 });
      var t0 = 0;
      var step = function (ts) {
        if (!t0) t0 = ts;
        var t = (ts - t0) / 1000;
        setY(s.at(t));
        if (s.settled(t) || t > 1.2) {
          raf = 0; setY(0); el.classList.remove("dlg-drag");
          if (dismiss) api.close("dismiss");
          return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    function onDown(ev) {
      if (ev.button != null && ev.button !== 0) return;
      if (ev.target && ev.target.closest && ev.target.closest("button, a, input, select, textarea")) return;
      var M = motion();
      /* INTERRUPTIBILITY — §3. A press during the spring-back grabs the panel where it IS, not
         where it started, so the gesture is never waiting for an animation to finish. */
      var current = parseFloat(String(el.style.getPropertyValue("--dlg-dy") || "0")) || 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      el.classList.add("dlg-drag");
      drag = { id: ev.pointerId, y0: ev.clientY, base: current, track: M ? M.tracker(100) : null, moved: false };
      if (drag.track) drag.track.add(current, ev.timeStamp);
      try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch (e) {}
    }
    function onMove(ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var M = motion();
      var dy = drag.base + (ev.clientY - drag.y0);
      /* DOWN IS DISMISSAL, SO UP HAS NOWHERE TO GO — §9. It resists rather than refusing, which
         is what tells a finger the direction exists and is not the one that does anything. */
      if (dy < 0) dy = M ? M.rubberBand(dy, el.getBoundingClientRect().height || 400, 0.55) : dy / 3;
      if (!drag.moved && Math.abs(ev.clientY - drag.y0) > 3) drag.moved = true;
      if (drag.track) drag.track.add(dy, ev.timeStamp);
      setY(dy);
      if (drag.moved && ev.cancelable) ev.preventDefault();
    }
    function onUp(ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      var M = motion();
      var dy = parseFloat(String(el.style.getPropertyValue("--dlg-dy") || "0")) || 0;
      var v = drag.track ? drag.track.velocity() : 0;
      var h = el.getBoundingClientRect().height || 400;
      var moved = drag.moved;
      try { ev.currentTarget.releasePointerCapture(drag.id); } catch (e) {}
      drag = null;
      if (!moved) { setY(0); el.classList.remove("dlg-drag"); return; }
      /* §5 AND §6. Above 250 px/s the SIGN of the velocity decides, because a deliberate flick
         means what it says whatever distance it covered. Below it the decision is made on where
         momentum would have carried the panel, not on where the finger happened to stop. */
      var dismiss = Math.abs(v) > 250
        ? v > 0
        : (dy + (M ? M.project(v) : 0)) > h * 0.4;
      settle(dy, v, dismiss);
    }

    var headEl = d.qs(".dlg-head", el);
    if (headEl && root.PointerEvent) {
      headEl.addEventListener("pointerdown", onDown);
      headEl.addEventListener("pointermove", onMove);
      headEl.addEventListener("pointerup", onUp);
      headEl.addEventListener("pointercancel", onUp);
    }

    var api = {
      el: el,
      isOpen: function () { return el.open; },
      setBody: function (node) {
        d.mount(bodyEl, node);
        /* A body mounted after open() can carry the named first field with
           it. Move focus only when it is still on the dialog's own chrome —
           never pull it away from a field the person has already reached. */
        if (el.open && o.initialFocus) {
          var t = initialFocusTarget();
          if (t && (document.activeElement === closeBtn || document.activeElement === el || document.activeElement === document.body)) t.focus();
        }
      },
      open: function (from) {
        if (el.open) return api;
        if (!document.body.contains(el)) document.body.appendChild(el);
        opener = from || document.activeElement;
        /* THE ORIGIN IS READ BEFORE THE PAGE IS PINNED, and the order is the whole of it.
           lockPage() sets <body> to position:fixed with a negative top, which moves every
           viewport coordinate on the page by the scroll offset — a rect read one line later is
           wrong by exactly scrollY, and the pop-up would grow from a point that far up the
           screen. apple-design §7: a panel arrives from the thing that opened it. */
        var originRect = null;
        try { if (opener && opener.getBoundingClientRect) originRect = opener.getBoundingClientRect(); }
        catch (e) { originRect = null; }
        lockPage(root); locked = true;
        if (el.showModal) el.showModal(); else el.setAttribute("open", "");
        setOrigin(originRect);
        untrap = trap();
        /* WF265-132: a body field first; a body of only words hands focus to the foot's
           first action (the decision the dialog exists for), not the Close X.
           Queried inside bodyEl/footEl themselves: prefixing only the first branch
           of the FOCUSABLE list would leave the other branches matching the head's
           Close X, which stands earlier in the document. An explicit initial-focus
           target still wins over both. */
        var firstField = bodyEl.querySelector("input:not([disabled]), select:not([disabled]), textarea:not([disabled])");
        if (!firstField && el.contains(footEl)) firstField = d.qsa(FOCUSABLE, footEl)[0] || null;
        if (!firstField) firstField = d.qsa(FOCUSABLE, bodyEl)[0] || null;
        (initialFocusTarget() || firstField || closeBtn).focus();
        return api;
      },
      close: function (result) {
        if (!el.open) return api;
        /* Q-1256 EXIT (draft C): the panel leaves toward its origin over
           var(--dur-2) 160ms — 20% shorter than its 200ms entrance — and the
           native close lands when that run ends. Under reduced motion, or if
           the run never reports its end, the close is immediate / backstopped
           by the timer below, so a dialog can never be stranded half-closed.
           _dlgClosing makes a second close during the exit a no-op. */
        if (el._dlgClosing) return api;
        var finishClose = function () {
          el.classList.remove("dlg-out");
          if (el.close) el.close(result || ""); else { el.removeAttribute("open"); afterClose(); }
        };
        if (reduced()) { finishClose(); return api; }
        el._dlgClosing = true;
        el.classList.add("dlg-out");
        var done = false;
        var finish = function () {
          if (done) return; done = true; el._dlgClosing = false; finishClose();
        };
        el.addEventListener("animationend", function h(ev) {
          if (ev.target !== el) return;
          el.removeEventListener("animationend", h); finish();
        });
        setTimeout(finish, 240);
        return api;
      }
    };
    return api;
  }

  /* ==========================================================================
     STICKY NOTE — the paper surface. A shout-out is one; a pinned note is one.
     opts { who, message, by, tone:"red"|"green"|"blue"|"yellow"|"purple"|"grey",
            actions, key, editKeys:{who,message} }
     aria: it is an <article>. The tone is decoration and carries no meaning —
     the words carry it. The tilt is CSS and reverses under reduced motion.
     ========================================================================== */
  var TONE = { red: "tone-red", green: "tone-green", blue: "tone-blue", yellow: "tone-yellow", purple: "tone-purple", grey: "tone-grey" };
  function note(opts) {
    var o = opts || {}, d = D();
    return d.h("article", {
      class: d.cx("note-card", TONE[o.tone] || TONE.red, o.class), data: { key: o.key || null }
    },
      o.who ? d.h("p", { class: "who", text: o.who, ref: function (el) { if (o.editKeys && o.editKeys.who) d.edit(el, o.editKeys.who); } }) : null,
      o.message ? d.h("p", { class: "msg-note", text: o.message, ref: function (el) { if (o.editKeys && o.editKeys.message) d.edit(el, o.editKeys.message); } }) : null,
      (o.by || o.actions) ? d.h("p", { class: "by" }, o.by ? d.text(o.by) : null, o.actions || null) : null
    );
  }

  /* ==========================================================================
     WATERMARK — two, and they are not the same thing.
       item({file, alt})  whose card is this. Grey, 100px, cropped by the card.
       page({file, alt})  where am I. Red, 360px, on the bottom edge of its
                          column, ONLY on a screen with no owner — sign-in, the
                          public legal page, the notice gate.
     A page that already carries ownership colour does not also get a page
     watermark; that is two systems answering the same question.
     aria: decorative. alt="" and aria-hidden, always — a landmark drawing at
     10% opacity is not information, and naming it puts "Bascom Hall" into the
     middle of a sign-in form.
     ========================================================================== */
  function watermark(opts) {
    var o = opts || {}, d = D();
    var page = o.kind === "page";
    return d.h("img", {
      class: d.cx(page ? "wm-page" : "wm", o.class),
      src: d.imgSrc(o.file), alt: "", "aria-hidden": "true", loading: "lazy", decoding: "async"
    });
  }

  /* ==========================================================================
     CORNER BOOKMARK — the ribbon over the top-right edge of a card. It carries
     the year. It is DECORATION and it stays decoration: no browser lets a page
     add itself to bookmarks, so a click handler here would promise something
     that cannot happen. It waves once, 1.5s, 0.45s in, no loop.
     opts { year, wave:true, mark:"bss-hand-cream.png", face:"#346B4F", icon:"i-heart" }
     aria: aria-hidden. The year is already on the page in words wherever it
     matters.
     ========================================================================== */
  function bookmark(opts) {
    var o = opts || {}, d = D();
    var svg = d.h("svg:svg", { viewBox: "0 0 56 74", "aria-hidden": "true" },
      d.h("svg:path", { class: "bm-face", d: "M0 0h56v74L28 60 0 74z" }),
      d.h("svg:path", { class: "bm-notch", d: "M0 74l28-14 28 14-28-6z" })
    );
    var el = d.h("div", { class: d.cx("bm", o.wave !== false && "bm-wave", o.class), "aria-hidden": "true" }, svg);
    /* D11, 11 Aug 2026 — "maybe each place should have a bookmark with an icon". `face` paints
       the ribbon in the owner's hue and `icon` puts that owner's mark on it in place of the
       hand. Both optional; with neither, this renders exactly what it rendered before, so no
       existing bookmark on the site moves.
       STILL DECORATION. It gains a colour and a glyph, not a meaning: the card's own title
       says whose it is, the hue repeats it, the icon repeats it again, and none of the three
       is the only carrier. No click handler here, ever — the reason this shape is allowed at
       all is that it promises nothing a browser cannot do. */
    if (o.face) el.style.setProperty("--bm-face", o.face);
    if (o.icon) {
      el.appendChild(d.h("span", { class: "bm-ic" },
        d.h("svg:svg", { class: "ic", "aria-hidden": "true" }, d.h("svg:use", { href: "#" + o.icon }))));
    } else if (o.mark) {
      el.appendChild(d.h("img", { src: d.imgSrc(o.mark), alt: "" }));
    }
    if (o.year) el.appendChild(d.h("span", { class: "bm-yr", text: String(o.year) }));
    return el;
  }

  /* ==========================================================================
     POP-UP HEADING — POPUP-STYLE, docs/EVENTS-DECISIONS.md addendum I (his
     ruling of 10 October 2026). One heading for every pop-up and for the campus
     map's card: the title in Baloo 2 in its owner's colour on the cream, the
     strong dotted rule under it, the owner's campus drawing at 10%, and ONE mark.
     The ribbon says the site opened this for you when you arrived; the stamp
     says what you opened. The frame says which with one word, `arrives`, and
     nothing else chooses: the mark belongs to the pop-up, not to the moment, so
     the walkthrough keeps its ribbon when Help replays it.
     popDress(head, opts) dresses a heading that already exists, so every frame
     keeps its own markup, its own close button and its own words.
     opts { icon:"i-star", arrives:false, own:"", tone:"", land:"", title:node,
            frame:node, stampBefore:node, wrap:false }
       own    a key of OWN, or any own-* name; "other" or none is brand red
       tone   a resource topic's tone, for a heading outside .rs-dlg-in
       land   a drawing's file name; else the host's popLand(own); else the
              Observatory, the drawing of everything nobody owns
       frame  what the ribbon hangs from — never the heading, which may clip
       wrap   the title is not inside a heading yet: one is made round it
     Calling it again re-dresses: one drawing and one mark, never two.
     aria: everything it adds is aria-hidden. The title is the heading.
     ========================================================================== */
  function popStamp(icon) { var d = D(); return d.h("span", { class: "pop-stamp", "aria-hidden": "true" }, d.icon(icon || "i-star")); }
  /* THE RIBBON IS ALWAYS BRAND RED AND ALWAYS THE HAND — never an icon, never a word, which is the
     corner bookmark's own rule and the reason it is allowed at all. viewBox is set by hand: h() writes
     a camelCase key dashed, as `view-box`, which no browser reads. */
  function popRibbon() {
    var d = D();
    var svg = d.h("svg:svg", { "aria-hidden": "true", focusable: "false" },
      d.h("svg:path", { class: "bm-face", d: "M0 0h56v74L28 60 0 74z" }));
    svg.setAttribute("viewBox", "0 0 56 74");
    return d.h("div", { class: "pop-rib", "aria-hidden": "true" }, svg,
      d.h("img", { src: d.imgSrc("bss-hand-cream.png"), alt: "" }));
  }
  function popLand(file) {
    var d = D();
    return d.h("div", { class: "pop-land-box", "aria-hidden": "true" },
      d.h("img", { class: "pop-land", src: d.imgSrc(file), alt: "", decoding: "async" }));
  }
  /* The owner's drawing comes from the host (app.js popLand), which asks the events page for the
     team's drawing as it stands, so a pop-up and its card draw the same building. */
  function popLandOf(own) {
    var f = own && BSI.host && BSI.host.popLand;
    return (typeof f === "function" && f(own)) || "observatory-red.png";
  }
  function popChildOf(head, n) { while (n && n.parentNode !== head) n = n.parentNode; return n || null; }
  function popDress(head, opts) {
    var o = opts || {}, d = D(), title;
    if (!head || !head.parentNode) return null;
    if (o.wrap) {
      title = head;
      if (head.parentNode.classList && head.parentNode.classList.contains("pop-head")) head = head.parentNode;
      else {
        var made = d.h("div", { class: "pop-head" });
        head.parentNode.insertBefore(made, head);
        made.appendChild(head);
        head = made;
      }
    } else {
      title = o.title || head.querySelector(".pop-t") || head.querySelector("h2, h3, .el-h");
    }
    head.classList.add("pop-head");
    var own = o.own && o.own !== "other" ? String(o.own) : "";
    if (head.__popOwn) { head.classList.remove(head.__popOwn); head.__popOwn = null; }
    if (own) {
      var oc = OWN[own] || "own-" + own;
      if (!head.classList.contains(oc)) { head.classList.add(oc); head.__popOwn = oc; }
    }
    head.classList.toggle("pop-own", !!own);
    if (o.tone) head.setAttribute("data-tone", o.tone); else head.removeAttribute("data-tone");
    if (title) title.classList.add("pop-t");
    var file = o.land || popLandOf(own);
    var box = head.querySelector(":scope > .pop-land-box");
    if (box) { var im = box.querySelector("img"); if (im) im.src = d.imgSrc(file); }
    else { box = popLand(file); head.insertBefore(box, head.firstChild); }
    var frame = o.frame || head.parentNode;
    var stamp = head.querySelector(":scope > .pop-stamp");
    if (stamp) head.removeChild(stamp);
    if (o.arrives) {
      if (!frame.querySelector(":scope > .pop-rib")) frame.appendChild(popRibbon());
      head.classList.add("pop-arrives");
    } else {
      var rib = frame.querySelector(":scope > .pop-rib");
      if (rib) frame.removeChild(rib);
      head.classList.remove("pop-arrives");
      head.insertBefore(popStamp(o.icon), popChildOf(head, o.stampBefore || title) || box.nextSibling);
    }
    return head;
  }

  /* ==========================================================================
     DOTTED EDGE — the dotted look, from one token pair. His 11 Aug note: "I
     love the dotted line look, we should use that elsewhere too."
     ONE SURFACE TREATMENT PER ELEMENT: paper grain, dotted rule, strong dotted
     rule, perforation and ruled paper do not stack.
     rule({strong})   a horizontal divider — <hr>, so it is a real separator
     panel({strong})  a container whose whole edge is soft
     ========================================================================== */
  function dottedRule(opts) {
    var o = opts || {}, d = D();
    return d.h("hr", { class: d.cx(o.strong ? "rule-dot-strong" : "rule-dot", o.class) });
  }
  function dottedPanel(opts) {
    var o = opts || {}, d = D();
    var children = Array.prototype.slice.call(arguments, 1);
    return d.h(o.tag || "div", { class: d.cx("edge-dot", o.class), data: { key: o.key || null } }, children);
  }

  /* ==========================================================================
     EMPTY STATE — a shape, not a sentence. The words belong to bss-intranet-copy
     and no sentence ships from here until Nicholas has seen that exact sentence.
     opts { title (REQUIRED), body, action, icon }
     aria: it is content, not a status — a person who navigated here is not
     being interrupted. No role=status.
     ========================================================================== */
  function emptyState(opts) {
    var o = opts || {}, d = D();
    if (!o.title) throw new Error("components.emptyState: title is required.");
    return d.h("div", { class: d.cx("empty", o.class) },
      o.icon ? d.icon(o.icon, { class: "empty-ic" }) : null,
      d.h("h3", { text: o.title }),
      o.body ? d.h("p", { text: o.body }) : null,
      o.action || null);
  }

  /* ==========================================================================
     ERROR STATE — the whole region failed, as against a field failing.
     ERRORS READ FAILED-ACTION-THEN-RECOVERY AND NOTHING ELSE:
       "Unable to Load Events. Try again."
     opts { title (REQUIRED — the failed action), body (the recovery), onRetry,
            retryLabel:"Try Again" }
     aria: role="alert" — this appeared without the person asking, so it is
     announced. The retry is a real button and it is the first thing focusable.
     ========================================================================== */
  /* AM11-2 — TRY AGAIN NEVER DROPS FOCUS. A retry redraws the region, which takes the pressed button away with it, and
     focus fell to the top of the document (measured 5 Oct 2026 on Events). Before the retry runs, focus moves to the
     region that holds this state — made focusable for the purpose — so it stays where the person was. */
  function errorState(opts) {
    var o = opts || {}, d = D();
    if (!o.title) throw new Error("components.errorState: title is required — it names the failed action.");
    var box = d.h("div", { class: d.cx("empty state-error", o.class), role: "alert" },
      d.h("span", { class: "state-error-ic", "aria-hidden": "true" }, d.icon("shield")),
      d.h("h3", { text: o.title }),
      o.body ? d.h("p", { text: o.body }) : null,
      o.onRetry ? button({ kind: "secondary", label: o.retryLabel || edt("ui:error-state:try-again", "Try Again"), onClick: function (ev) {
        var host = box.parentNode && box.parentNode.nodeType === 1 ? box.parentNode : null;
        if (host) { if (!host.hasAttribute("tabindex")) host.setAttribute("tabindex", "-1"); host.focus({ preventScroll: true }); }
        return o.onRetry(ev);
      } }) : null);
    return box;
  }

  /* ==========================================================================
     SKELETON — one loading treatment. NOTHING ON THIS SITE EVER SHOWS THE WORD
     "LOADING". v6 has zero of these against a standing rule.
     skeleton({kind, lines})   the shimmer itself
     skelSlot(name, {kind, height})  the RESERVED region — the height reservation
       is the half people forget, and without it the page jumps when the answer
       lands. Contract 4 of the eleven is "every async region has a skelSlot AND
       a CSS height reservation".
     aria: the skeleton is aria-hidden — it is a picture of content that is not
     there. The WAIT ENDING is announced once, through the page's single .live
     region, by whoever fills the slot.
     ========================================================================== */
  var SKEL_KIND = {
    line: function (d, i) { return d.h("div", { class: d.cx("sk", "sk-line", i % 3 === 2 ? "w60" : "w100") }); },
    card: function (d) { return d.h("div", { class: "sk sk-block" }); },
    pill: function (d) { return d.h("div", { class: "sk sk-pill" }); },
    note: function (d) { return d.h("div", { class: "sk sk-note" }); }
  };
  function skeleton(opts) {
    var o = opts || {}, d = D();
    var kind = SKEL_KIND[o.kind] ? o.kind : "line";
    var n = o.lines || (kind === "line" ? 3 : 1);
    var box = d.h("div", { class: d.cx("sk-wrap", o.class), "aria-hidden": "true" });
    for (var i = 0; i < n; i++) box.appendChild(SKEL_KIND[kind](d, i));
    return box;
  }
  function skelSlot(name, opts) {
    var o = opts || {}, d = D();
    if (!name) throw new Error("components.skelSlot: a slot needs a name, or nothing can fill it.");
    var el = d.h("div", { class: d.cx("sk-slot", o.class), data: { slot: name }, "aria-busy": "true" },
      skeleton(o));
    if (o.height) el.style.setProperty("min-height", typeof o.height === "number" ? o.height + "px" : o.height);
    return el;
  }

  /* ==========================================================================
     TOAST — the one transient message, and it is ANNOUNCED. v6's toast() writes
     textContent into an element with no aria-live, so a screen reader user is
     never told the thing saved.
     toast(message, {tone, ms:4000})
     aria: it writes into the page's single .live region (role=status,
     aria-live=polite), which is not the visual toast — a live region that is
     also animated in and out is a live region a screen reader may read twice or
     not at all. Two nodes, one message.
     ========================================================================== */
  function ensureLive() {
    var d = D(), live = d.qs("#bsi-live");
    if (!live) {
      live = d.h("div", { id: "bsi-live", class: "live", role: "status", aria: { live: "polite", atomic: "true" } });
      document.body.appendChild(live);
    }
    return live;
  }
  var toastTimer = null;
  /* Q-1256 TOAST EXIT (draft C): hiding runs the .toast-out exit (160ms, 20%
     shorter than the 200ms entrance) before the node hides. Under reduced
     motion no animation exists, so the hide is immediate, as it was. */
  function toastReduced() {
    try { return root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches; }
    catch (e) { return false; }
  }
  function hideToast(host) {
    if (!host || host.hidden) return;
    if (toastReduced()) { host.hidden = true; return; }
    host.classList.add("toast-out");
    setTimeout(function () { host.hidden = true; host.classList.remove("toast-out"); }, 180);
  }
  function toast(message, opts) {
    var o = opts || {}, d = D();
    ensureLive().textContent = message;
    var host = d.qs("#bsi-toast");
    if (!host) { host = d.h("div", { id: "bsi-toast", class: "toast", "aria-hidden": "true" }); document.body.appendChild(host); }
    host.textContent = message;
    host.hidden = false;
    host.classList.remove("toast-out", "toast-in");
    void host.offsetWidth;
    host.classList.add("toast-in");
    if (!host._toastWired) {
      host._toastWired = true;
      host.addEventListener("mouseenter", function () { if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; } });
      host.addEventListener("mouseleave", function () {
        if (!toastTimer && !host.hidden) toastTimer = setTimeout(function () { hideToast(host); }, 4000);
      });
    }
    if (toastTimer) clearTimeout(toastTimer);
    /* ~4 s, not 2.6 (responsiveness audit, recommendation 15, 16 November 2026):
       an outcome line has to live long enough to be read AND for the changed row
       it names to be found while its highlight (flashChange, below) still fades. */
    toastTimer = setTimeout(function () { hideToast(host); }, o.ms || 4000);
    return host;
  }

  /* ==========================================================================
     FLASH CHANGE — the one mark of what an action changed (responsiveness
     audit, recommendation 3; the pattern is §2 of that audit: the Yellow Fade
     Technique). flashChange(elOrList) gives the element the shared pastel-
     yellow class, then fades it back over ~1.2 s on a CSS transition — the
     transition runs the fade, not a timer; its end tidies the classes away.
     Single-row changes only: a bulk or filter-wide change keeps its count
     toast instead (the ag-Grid exception the audit cites). Under
     prefers-reduced-motion the classes paint nothing (components.css), so a
     caller makes the call unconditionally and never branches on the setting.
     ========================================================================== */
  function flashChange(els) {
    var list = !els ? [] : (els.nodeType === 1 ? [els] : Array.prototype.slice.call(els));
    list.forEach(function (el) {
      if (!el || el.nodeType !== 1) return;
      el.classList.remove("bsi-changed", "bsi-changed-fade");
      void el.offsetWidth;            /* a row still marked from the last change restarts its fade */
      el.classList.add("bsi-changed");
      /* Q-1257: the kit pulse (280ms) runs first; the fade class follows its
         animationend. Under reduced motion no animation runs, so a timer
         backstops the fade — and the reduce sheet paints nothing anyway. */
      var faded = false;
      var fade = function () {
        if (faded) return; faded = true;
        el.classList.add("bsi-changed-fade");
      };
      el.addEventListener("animationend", function ae(ev) {
        if (ev.target !== el) return;
        el.removeEventListener("animationend", ae);
        fade();
      });
      setTimeout(fade, 360);
      el.addEventListener("transitionend", function te(ev) {
        if (ev.propertyName !== "background-color") return;
        el.classList.remove("bsi-changed", "bsi-changed-fade");
        el.removeEventListener("transitionend", te);
      });
    });
  }

  /* ==========================================================================
     SPARKLE WIZARD — the ✨ route through a long form. Every screen with a long
     edit form gets one, in the BOTTOM toolbar. Never in the header, never the
     default route, never the only route.
     sparkleButton({label (REQUIRED), onClick, key})
     wizard({title, steps:[{q, render(state), validate(state)->string|{text, field}|null}],
             onFinish, onFullForm})
     ONE QUESTION PER STEP. It REFUSES TO ADVANCE when something is wrong and
     says why on that step — a wizard's question and its error are two of the
     three sentences the no-helper-text rule allows.
     "Use the full form" keeps everything already entered.
     aria: the progress bar is a real progressbar with valuenow/valuemax; the
     step line is announced by the live region on each change, because a person
     who cannot see the bar still has to know they moved.
     ========================================================================== */
  function sparkleButton(opts) {
    var o = opts || {}, d = D();
    if (!o.label) throw new Error("components.sparkleButton: label is required — ✨ names nothing.");
    return d.h("button", {
      type: "button", class: d.cx("spark", o.class), aria: { label: o.label },
      data: { key: o.key || null }, on: o.onClick ? { click: o.onClick } : null
    }, d.h("span", { "aria-hidden": "true", "data-im-key": "direct:sparkle", text: "✨" }));
  }

  /* TWO ADDITIONS, 18 August 2026, and both are OPT-IN so no existing caller changes.
     His instruction that day: "be sure it's able to be quick and easy to edit the options."

       · A STEP RAIL under the progress bar, drawn only when EVERY step carries a `tab`.
         Any step is one click away instead of three Nexts. A wizard whose steps have no
         `tab` gets no rail node at all — not an empty one.
       · APPLY CHANGES, drawn only when `apply` is set. It validates EVERY step and jumps to
         the first that fails rather than making somebody walk to the end to find out.

     THE LEAD BELONGS TO THE WIZARD AND THE CLAUSE BELONGS TO validate(). bss-intranet-copy:
     the operative clause survives verbatim and only the lead changes to match the action, so
     Next says "Unable to Continue. …" and Apply says "Unable to Save Changes. …". A caller
     whose validate() already returns a whole sentence gets it unchanged, because the leads
     are only prepended when `leads` is given.

     `startNodes` replaces the "Use The Full Form" button when the caller passes it — for a
     wizard that IS the only editor, a route to a full form is a route to nothing.

     ONE EXCEPTION, AND IT IS THE RULE THE BUTTON EXISTS FOR: a caller that passes BOTH
     `startNodes` and `onFullForm` gets both. Added 3 September 2026, because the two were
     mutually exclusive and Add An Account had to choose between its Cancel and the route
     back to the form — so the account wizard shipped with no way out that kept what was
     typed, which is the one thing WCAG 3.3.7 (Redundant Entry) asks a flow like this for.
     A caller that names a full form always offers it; nothing changes for a caller that
     does not, so the training and start-of-year wizards are untouched. */
  /* SAVE AND RESUME, 3 September 2026, and it belongs to the primitive rather than to any
     pane. A director filling in a long admin form is interrupted — a member walks in, the
     laptop sleeps, the tab is closed — and everything typed was gone.

     `draft: "<key>"` is the whole of what a caller declares. Where the answers are KEPT is
     not the component's business: it asks BSI.drafts, which app.js publishes over
     savePrefObject, so a draft follows the account rather than the browser and a wizard in a
     preview with no store simply has no draft. One key per pane, and the row is per person
     because a preference row is.

     WHEN IT IS WRITTEN is every time somebody LEAVES a step they have answered — never on
     merely opening the wizard, and never per keystroke. It is deleted the moment the thing is
     made, or when Discard Draft is pressed, so a finished job leaves nothing behind. Nothing
     here records what anybody looked at (site rule 5): a draft is what somebody typed. */
  function draftStore() {
    var s = BSI.drafts;
    return (s && typeof s.get === "function" && typeof s.set === "function") ? s : null;
  }
  /* WHAT THE STORE HAD TO LEAVE OUT, when it can say. `cut()` is optional — a store that does
     not offer it simply has nothing to report — and it answers with one entry per field that
     was shortened. The wizard reads it so that the sentence over a resumed draft describes the
     draft it is actually sitting on. */
  function draftCut(key) {
    var s = draftStore();
    if (!s || typeof s.cut !== "function") return null;
    var c = s.cut(key);
    return (c && typeof c === "object" && Object.keys(c).length) ? c : null;
  }
  function wizard(opts) {
    var o = opts || {}, d = D();
    var steps = o.steps || [];
    /* THE CALLER'S OBJECT, BY REFERENCE, when one is given. This was Object.assign({}, o.state),
       so a caller that held on to its own draft — to redraw a live preview from it, or to wire
       typing into it outside the wizard's own render — was editing a different object from the
       one validate() and render() were handed. Measured 18 August 2026: typing a name into the
       training wizard's step 1 and pressing Next was refused for having no name, because the
       name went onto the draft and validate() read the copy. A caller that passes nothing still
       gets a fresh object of its own. */
    var state = o.state || {};
    var i = 0;
    var leads = o.leads || null;
    var railed = steps.length > 1 && steps.every(function (st) { return !!(st && st.tab); });

    /* THE BLANK THIS WIZARD STARTED FROM, kept so Discard Draft has something to go back to.
       A shallow copy, because a draft holds what a form field holds. */
    var blank = {}, dk;
    for (dk in state) if (Object.prototype.hasOwnProperty.call(state, dk)) blank[dk] = state[dk];
    var draftKey = o.draft || "";
    var restored = false, shortened = null;
    if (draftKey && draftStore()) {
      var saved = draftStore().get(draftKey);
      if (saved && typeof saved === "object") {
        var any = false;
        for (dk in saved) {
          if (!Object.prototype.hasOwnProperty.call(saved, dk)) continue;
          state[dk] = saved[dk]; any = true;
        }
        restored = any;
        /* FINDING 15 — THE BANNER HAS TO KNOW. savePrefObject caps every string at 2,000
           characters in both halves, and the announcement wizard's own write takes 6,000, so a
           long body comes back cut mid-tag. It used to come back under "Your unfinished answers
           are back", which is a positive claim of completeness over exactly the text that is
           missing. Read once, on restore: what is on screen from here on is the shortened copy. */
        if (restored) shortened = draftCut(draftKey);
      }
    }
    function keepDraft() {
      if (!draftKey || !draftStore()) return;
      draftStore().set(draftKey, state);
    }
    function dropDraft() {
      if (!draftKey || !draftStore()) return;
      draftStore().clear(draftKey);
    }
    /* CONTRACT RULE 7 — A SAFETY NET IS DESTROYED ONLY AFTER THE THING IT PROTECTS HAS
       SUCCEEDED. applyAll() and advance()'s Finish branch ran dropDraft() BEFORE handing the
       answers over, so for a wizard whose onApply POSTS rather than filling a pane — announce,
       add-a-person — a refused or unreachable server destroyed exactly the answers the draft
       exists to protect: the dialog was already closed, the pane's own form was empty, and the
       saved row was gone before the reply arrived.

       WHAT THE CALLER HANDS BACK DECIDES, and there is no flag to remember. A PROMISE means
       "wait for me": the draft goes when it resolves to anything but false, and STAYS when it
       resolves false or rejects. Anything else — including nothing — means the caller has
       already put the answers somewhere the person can see them, which is what the three list
       panes do when they hand the row straight to the pane being edited, and the draft goes
       exactly as it did before. A caller that THROWS keeps its draft, for the same reason a
       refusal does. */
    /* THE ENDING, WITH ITS WAIT (responsiveness audit, recommendation 1, 16 November
       2026). Rule 7 above is about the DRAFT; this is about the PERSON. A caller that
       hands back a promise now keeps the wizard OPEN while it runs: the final button
       disables and reads "Saving…" (or the caller's own working word, o.workingLabel),
       Back / Use The Full Form / Discard Draft disable with it, and step navigation is
       held (see go()). The dialog closes only when the promise resolves to anything
       but false — the same moment the draft goes. A resolution of false keeps
       everything: the wizard stays open with the work intact, the button comes back,
       and the caller's own refusal (its toast, or the error it painted) is what the
       person reads. A rejection does the same and adds its reason in the wizard's
       error position when it carries one. A caller that hands back anything else has
       already put the answers somewhere the person can see them, so its ending is
       unchanged: close at once, draft gone. A caller that THROWS keeps its draft and
       hears why in the same error position. */
    var finishing = false;
    function setFinishing(on) {
      finishing = on;
      var btn = applyKeeps ? apply : next;
      if (btn) {
        btn.disabled = on;
        btn.setAttribute("aria-busy", on ? "true" : "false");
        var lbl = btn.querySelector(".lbl");
        if (lbl) {
          if (on) { btn._wizLbl = lbl.textContent; lbl.textContent = o.workingLabel || edt("ui:wizard:saving", "Saving…"); }
          else if (btn._wizLbl != null) { lbl.textContent = btn._wizLbl; btn._wizLbl = null; }
        }
      }
      back.disabled = on || i === 0;
      if (full) full.disabled = on;
      if (discard) discard.disabled = on;
    }
    function finishWith(fn) {
      if (finishing) return;
      if (typeof fn !== "function") { dropDraft(); dlg.close("done"); return; }
      var back_;
      try { back_ = fn(state); } catch (e) { fail(e && e.message ? String(e.message) : String(e)); return; }
      if (back_ && typeof back_.then === "function") {
        setFinishing(true);
        back_.then(function (ok) {
          setFinishing(false);
          if (ok !== false) { dropDraft(); if (dlg.isOpen()) dlg.close("done"); }
        }, function (err) {
          setFinishing(false);
          if (err && err.message) fail(String(err.message));
        });
        return;
      }
      dropDraft();
      dlg.close("done");
    }

    var fill = d.h("div", { class: "wiz-fill" });
    var bar = d.h("div", { class: "wiz-bar", role: "progressbar", aria: { valuemin: "0", valuemax: String(steps.length), valuenow: "1", label: edt("ui:wizard:progress", "Progress") } }, fill);
    var rail = railed ? d.h("nav", { class: "wiz-rail", aria: { label: o.railLabel || edt("ui:wizard:steps", "Steps") } }) : null;
    var body = d.h("div", {});
    var back = button({ kind: "quiet", label: edt("ui:wizard:back", "Back"), onClick: function () { keepDraft(); go(i - 1); } });
    /* ONE ENDING, EVERY WIZARD (Connect add-flows audit, 16 November 2026): the last step's
       button reads Finish and is always the save. A caller that passes `apply` no longer gets
       a second primary button in the footer with Next running out disabled on the last step —
       its apply runs from Finish, through applyAll(). The one exception is a caller that
       hides Next on the last step (hideNextOnLast): its Apply was already the only ending,
       so it keeps its button and Next stays quiet beside it. */
    var applyKeeps = !!(o.apply && o.hideNextOnLast);
    var backWhy = d.h("span", { class: "wiz-back-why" });
    var next = button({ kind: applyKeeps ? "quiet" : "primary", label: edt("ui:wizard:next", "Next"), onClick: function () { advance(); } });
    var apply = applyKeeps
      ? button({ kind: "primary", label: (o.apply.label || edt("ui:wizard:apply-changes", "Apply Changes")), onClick: function () { applyAll(); } })
      : null;
    var full = (o.startNodes && !o.onFullForm) ? null
      : button({ kind: "quiet", label: edt("ui:wizard:use-the-full-form", "Use The Full Form"), onClick: function () { dropDraft(); dlg.close("full"); if (o.onFullForm) o.onFullForm(state); } });
    /* DISCARD DRAFT EXISTS ONLY WHEN THERE IS ONE. A control that is always there, offering
       to throw away nothing, is a control that lies about the state of the screen. */
    var discard = restored
      ? button({ kind: "quiet", label: o.discardLabel || edt("ui:wizard:discard-draft", "Discard Draft"), onClick: function () {
          dropDraft();
          for (var k in state) if (Object.prototype.hasOwnProperty.call(state, k)) delete state[k];
          for (k in blank) if (Object.prototype.hasOwnProperty.call(blank, k)) state[k] = blank[k];
          restored = false; shortened = null;
          if (discard && discard.parentNode) discard.parentNode.removeChild(discard);
          go(0);
          /* WF265-135: the pressed button is gone; land on step 1's first field,
             or its heading when the step has no field. */
          var f1 = body.querySelector("input:not([disabled]), select:not([disabled]), textarea:not([disabled])");
          if (f1) f1.focus();
          else { var h1 = body.querySelector(".wiz-q"); if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus(); } }
        } })
      : null;

    var dlg = dialog({
      beforeClose: function () { return !finishing; },
      title: o.title || edt("ui:wizard:quick-setup", "Quick Setup"), key: o.key, class: o.class,
      icon: o.icon || "i-sliders",                  /* the stamp: each wizard names its own (POPUP-STYLE) */
      body: rail ? D().frag(bar, rail, body) : D().frag(bar, body),
      /* A start area only when there is something to put in it — an empty one is a gap the
         eye reads as a missing button. */
      startNodes: (o.startNodes || full || discard) ? D().frag(o.startNodes || null, full, discard) : null,
      foot: apply ? D().frag(back, backWhy, next, apply) : D().frag(back, backWhy, next)
    });

    function drawRail() {
      if (!rail) return;
      d.mount(rail, d.frag.apply(null, steps.map(function (st, k) {
        return d.h("button", {
          type: "button", text: (k + 1) + ". " + st.tab,
          aria: { current: k === i ? "step" : null },
          on: { click: function () { keepDraft(); go(k); } }
        });
      })));
    }
    function go(n) {
      var prevStep = i;
      var target = Math.max(0, Math.min(steps.length - 1, n));
      /* While the ending's save runs, the wizard stays on its step: navigation is
         held, but a redraw of the step it sits on (a refusal painting its error)
         still lands. */
      if (finishing && target !== i) return;
      /* WF265-134: the rail rebuilds below; if focus was on a rail button, it goes
         back onto the new rail button for the step we land on. */
      var railHadFocus = !!(rail && rail.contains(document.activeElement));
      i = target;
      var step = steps[i];
      fill.style.setProperty("--wiz-p", String((i + 1) / steps.length));
      bar.setAttribute("aria-valuenow", String(i + 1));
      /* A redraw during the ending's wait must not hand Back back: setFinishing
         disabled it, and this line is the only other place that sets it. */
      back.disabled = finishing || i === 0;
      /* A disabled control says why, in one line beside it (add-flows audit item 15). */
      backWhy.textContent = i === 0 ? edt("ui:wizard:first-step", "First step.") : "";
      /* Finish is the save on the last step, for apply callers too — see applyKeeps above.
         A hideNextOnLast caller keeps its Apply as the ending and Next stays hidden there. */
      next.querySelector(".lbl").textContent = (!applyKeeps && i === steps.length - 1) ? edt("ui:wizard-go:finish", "Finish") : edt("ui:wizard-go:next", "Next");
      next.hidden = !!(o.hideNextOnLast && i === steps.length - 1);
      drawRail();
      if (railHadFocus && rail) {
        var railBtns = rail.querySelectorAll("button");
        if (railBtns[i]) railBtns[i].focus();
      }
      /* The restored draft says so, once, on the step somebody lands on — and it is a state
         of the screen rather than helper text under a control. */
      var nCut = shortened ? Object.keys(shortened).length : 0;
      var back_ = restored && i === 0
        ? (nCut
            /* A WARNING, NOT A CONFIRMATION, and it says which way the loss runs so nobody
               posts a paragraph that stops mid-sentence. */
            ? d.h("p", { class: "msg msg-warn", text: nCut === 1
                ? (o.draftCutSayOne || edt("ui:wizard-go:your-unfinished-answers-are-back-but", "Your unfinished answers are back, but one of them was too long to save and is missing its ending. Check it before you finish."))
                : (o.draftCutSay || edt("ui:wizard-go:your-unfinished-answers-are-back-but-2", "Your unfinished answers are back, but {n} of them were too long to save and are missing their endings. Check them before you finish."))
                    .replace("{n}", String(nCut)) })
            : d.h("p", { class: "msg msg-ok", text: o.draftSay || edt("ui:wizard-go:your-unfinished-answers-are-back-discard", "Draft Recovered") }))
        : null;
      d.mount(body, d.frag(
        back_,
        d.h("p", { class: "wiz-step", text: edf("ui:wizard-go:step-of-2", "Step {number} Of {stepsCount}", { number: i + 1, stepsCount: steps.length }) }),
        d.h("h3", { class: "wiz-q", text: step.q }),
        step.render ? step.render(state) : null
      ));
      ensureLive().textContent = edf("ui:wizard-go:step-of", "Step {number} of {stepsCount}. {q}{v}", { number: i + 1, stepsCount: steps.length, q: step.q, v: back_ ? " " + back_.textContent : "" });
      /* Q-1256 DIRECTIONAL SLIDES (extension V6-4): a step that is TRAVELLED
         TO arrives from the side of travel — forward from the right, back
         from the left. A redraw of the step already on screen (target ===
         prevStep) does not slide. Under reduced motion the CSS rules do not
         exist, so adding the class changes nothing and steps swap at once. */
      if (target !== prevStep) {
        body.classList.remove("wiz-slide-fwd", "wiz-slide-back");
        void body.offsetWidth;
        body.classList.add(target > prevStep ? "wiz-slide-fwd" : "wiz-slide-back");
        body.addEventListener("animationend", function h(ev) {
          if (ev.target !== body) return;
          body.classList.remove("wiz-slide-fwd", "wiz-slide-back");
          body.removeEventListener("animationend", h);
        });
      }
    }
    /* A refusal names its field where it has one (CON-03, 30 November 2026).
       validate() may return the plain sentence it always returned, or
       { text, field } with field the control the sentence is about — the
       element itself, or a selector resolved in this step's body. With a
       field, the sentence is tied to it through the one field-error helper
       and focus moves to it, the pattern SPILL's intake already uses; a
       step showing exactly one field control is tied to that control. With
       no field to name, the sentence stands as the step-level alert it has
       always been. A fresh refusal clears the last one's marks first. */
    function fail(text, field) {
      fieldErrorClearAll(body);
      var ctl = null;
      if (field) ctl = typeof field === "string" ? body.querySelector(field) : field;
      if (!ctl) {
        var ctls = body.querySelectorAll("input:not([type='hidden']), select, textarea");
        if (ctls.length === 1) ctl = ctls[0];
      }
      if (ctl) {
        fieldErrorMark(ctl, text);
        fieldErrorFocus(ctl);
        return;
      }
      var msg = body.querySelector(".msg-error");
      if (!msg) { msg = d.h("p", { class: "msg msg-error", role: "alert" }); body.appendChild(msg); }
      msg.textContent = text;
    }
    function failBad(bad, lead) {
      var text = typeof bad === "object" ? bad.text : bad;
      fail(lead ? lead + text : text, typeof bad === "object" ? bad.field : null);
    }
    function advance() {
      var step = steps[i];
      var bad = step.validate ? step.validate(state) : null;
      if (bad) {
        failBad(bad, leads && leads.next ? leads.next : null);
        return;                          /* IT REFUSES TO ADVANCE. */
      }
      if (i === steps.length - 1) {
        /* Finish IS the apply for a caller that passed one: every step is checked, then the
           caller's onApply runs — the same road the old Apply Changes button took. */
        if (o.apply && !applyKeeps) { applyAll(); return; }
        finishWith(o.onFinish); return;
      }
      keepDraft();
      go(i + 1);
    }
    /* EVERY step, then the first that fails — never "the one you happen to be on". */
    function applyAll() {
      for (var k = 0; k < steps.length; k++) {
        var bad = steps[k].validate ? steps[k].validate(state) : null;
        if (bad) {
          go(k);
          failBad(bad, leads && leads.apply ? leads.apply : null);
          return;
        }
      }
      finishWith((o.apply && o.apply.onApply) || o.onFinish);
    }

    go(0);
    return { dialog: dlg, state: state, open: function (from) { go(0); dlg.open(from); }, go: go, fail: fail, redraw: function () { go(i); } };
  }

  /* ==========================================================================
     TOOLBAR / TILE — the two containers everything else sits in.
     ========================================================================== */
  function toolbar(opts) {
    var o = opts || {}, d = D();
    var children = Array.prototype.slice.call(arguments, 1);
    return d.h("div", { class: d.cx("toolbar", o.class), role: "toolbar", aria: { label: o.label || null } }, children);
  }
  function tile(opts) {
    var o = opts || {}, d = D();
    var children = Array.prototype.slice.call(arguments, 1);
    var el = d.h(o.href ? "a" : "div", {
      class: d.cx("tile", ownClass(o.own), o.class), href: o.href || null,
      data: { key: o.key || null }
    },
      o.title ? d.h("h4", { text: o.title }) : null,
      o.body ? d.h("p", { text: o.body }) : null,
      o.count !== undefined ? countBadge({ n: o.count, of: o.countOf || "waiting" }) : null,
      children);
    return el;
  }

  /* ==========================================================================
     READ STATE — the shared read-state piece (3 December 2026, approved by
     Nicholas; the same contract is built in Badger SPILL). ONE component
     renders the three states of a read, distinctly:
       loading  the site's skeleton, never the word "Loading".
       failed   the line "This could not be loaded." with a "Try again"
                button INSIDE the error itself (his rule: errors carry
                their fix). A failed read NEVER renders as the empty state.
       empty    the surface's own plain empty wording, passed in by the
                caller (emptyTitle / emptyBody / emptyIcon) and drawn by
                emptyState above — this component invents no empty words.
     opts { state (REQUIRED: "loading" | "failed" | "empty"), onRetry,
            emptyTitle, emptyBody, emptyIcon, kind, lines }
     aria: failed is role="alert"; empty is content; loading is aria-busy
     with the skeleton aria-hidden inside it.
     ========================================================================== */
  function readState(opts) {
    var o = opts || {}, d = D();
    if (o.state === "loading") {
      return d.h("div", { class: d.cx("read-state", o.class), data: { readState: "loading" }, "aria-busy": "true" },
        skeleton({ kind: o.kind, lines: o.lines }));
    }
    if (o.state === "failed") {
      var box = d.h("div", { class: d.cx("read-state state-error", o.class), role: "alert", data: { readState: "failed" } },
        d.h("span", { class: "state-error-ic", "aria-hidden": "true" }, d.icon("shield")),
        d.h("p", { text: edt("ui:read-state:could-not-load", "This could not be loaded.") }),
        o.onRetry ? button({ kind: "secondary", label: edt("ui:read-state:try-again", "Try again"), onClick: function (ev) {
          var host = box.parentNode && box.parentNode.nodeType === 1 ? box.parentNode : null;
          if (host) { if (!host.hasAttribute("tabindex")) host.setAttribute("tabindex", "-1"); host.focus({ preventScroll: true }); }
          return o.onRetry(ev);
        } }) : null);
      return box;
    }
    if (o.state === "empty") {
      var e = emptyState({ title: o.emptyTitle, body: o.emptyBody, icon: o.emptyIcon, class: o.class });
      e.setAttribute("data-read-state", "empty");
      return e;
    }
    throw new Error("components.readState: state must be \"loading\", \"failed\" or \"empty\".");
  }

  BSI.components = {
    OWN: OWN, OWN_LABEL: OWN_LABEL, ownClass: ownClass,
    card: card, dateCard: dateCard, dateBlock: dateBlock,
    button: button, pencil: pencil, statusPill: statusPill, countBadge: countBadge,
    chip: chip, chips: chips, seg: seg, radioKeys: radioKeys,
    frow: frow, form: form, formError: formError, quickSlider: quickSlider,
    /* THE ONE RANKER AND THE ONE TYPEAHEAD. `match` is exported because app.js's resource
       finder delegates its findNorm/findPreLen/findFuzzy to it — one fuzzy matcher on this
       site, not two that agree until somebody tunes one of them. */
    match: { norm: mNorm, preLen: mPreLen, fuzzy: mFuzzy, rank: mRank }, combo: combo,
    dialog: dialog, note: note, watermark: watermark, bookmark: bookmark,
    popDress: popDress, popStamp: popStamp, popRibbon: popRibbon, popLand: popLand,
    dottedRule: dottedRule, dottedPanel: dottedPanel,
    emptyState: emptyState, errorState: errorState, readState: readState,
    skeleton: skeleton, skelSlot: skelSlot, toast: toast, ensureLive: ensureLive, flashChange: flashChange,
    fieldError: fieldError,
    sparkleButton: sparkleButton, wizard: wizard, toolbar: toolbar, tile: tile
  };

  /* Q-1256 KNOB STRETCH (draft C): one delegated change listener adds
     .knob-run to a switch for a single mid-travel stretch run (components.css
     / a11y.css keyframes). It is added ONLY on a real change event, so a
     switch rendered already on or off never plays; the class removes itself
     when the run ends. No state is read or stored — the class is decoration
     on the control the person just touched. */
  /* Q-1257 TOOLTIP SKIP-DELAY: after a tooltip has been up for its first
     delay, html.tip-warm marks the run as warm for a few seconds, and the
     .ib-tip rules in intranet.css shorten later waits to the skip delay.
     Decoration only — no state is read or stored. */
  var tipWarmT = null, tipIdleT = null;
  function tipWarm() {
    if (tipWarmT) return;
    tipWarmT = setTimeout(function () {
      document.documentElement.classList.add("tip-warm");
      tipWarmT = null;
    }, 600);
    if (tipIdleT) clearTimeout(tipIdleT);
    tipIdleT = setTimeout(function () {
      document.documentElement.classList.remove("tip-warm");
      tipIdleT = null;
    }, 4000);
  }
  document.addEventListener("pointerover", function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest(".ib-btn")) tipWarm();
  });
  document.addEventListener("focusin", function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest(".ib-btn")) tipWarm();
  });

  document.addEventListener("change", function (ev) {
    var el = ev.target;
    if (!el || !el.matches) return;
    if (!el.matches('.sw > input[type="checkbox"], input.a11y-switch')) return;
    el.classList.remove("knob-run");
    void el.offsetWidth;
    el.classList.add("knob-run");
    setTimeout(function () { el.classList.remove("knob-run"); }, 260);
  });
})(typeof window !== "undefined" ? window : globalThis);
