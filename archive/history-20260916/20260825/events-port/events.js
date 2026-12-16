/* ============================================================================
   events.js — Badger Supports intranet · the Events page, the wizard, the
   weekly-meeting view and the Event Settings screen.

   GENERATED from EVENTS-WIZARD-PREVIEW.html, 18 August 2026, by ops/mkport.py.
   THE PREVIEW IS THE SOURCE. Everything below the header is copied out of it
   byte for byte — which is the rule the last events port broke: "built from
   the decisions file plus a written extraction, never from the prototype
   itself — that is why the page does not match", and thirty conformance items
   followed. Re-run the generator; do not retype.

   WHAT THIS FILE REPLACES, in full:
     repo/assets/js/pages/events.js          the whole page
     app.js adminEvents()                    the admin pane
     app.js adminEventTags()                 the taxonomy editor
     app.js adminEventsFile()                the spreadsheet pane
   and the routes #/admin/eventtags and #/admin/eventsfile both redirect to
   #/admin/events.

   WHAT IT NEEDS THAT DOES NOT EXIST YET — all three are specified in
   EVENTS-PORT.md and none is optional:
     adminAddEventType   tier admin, append-only          §4
     adminAddEventRole   tier admin, append-only          §3b
     weekly meetings     a record type of its own         §6
   ============================================================================ */
/* global window, document */
(function (root) {
"use strict";

var BSI = (root.BSI = root.BSI || {});
function D() { return BSI.dom; }
function C() { return BSI.components; }
function H() { return BSI.host || {}; }        /* the bridge app.js publishes */

/* ---------------------------------------------------------------- payload --
   S is what the `events` action returned, plus the two view flags the page
   keeps for itself. `reload()` refetches and repaints; every WRITE method ends
   by calling it, so the screen always shows what the server actually stored
   rather than what the client hoped it would.                               */
var S = {
  view: "list", chip: "all", mview: "cal", weekends: null,
  cur: "", now: "", role: "member", myArea: "",
  events: [], types: [], roles: [], weekly: [], nope: [],
  layers: { events: true, weekly: false },
  host: null, error: false
};

/* The four names the core reads for reference data. Bound to the payload here
   so the core needs no edit at all. */
var DEMO = {
  get teams() { return S.teams || []; },
  get teamLabel() { return C().OWN_LABEL; },
  get people() { return S.people || []; },
  get weekly() { return S.weekly || []; },
  get notInterestedCounts() { return S.notInterestedCounts || {}; }
};

/* stem -> the drawing's URL.
   TWO STEPS, NOT ONE. evLandmarkFile() returns a BARE FILENAME —
   "carillon-red.png" — and dom.imgSrc() is what turns that into a path the
   page can load; the old events.js never touched src itself, it handed the
   name to components.watermark() which called imgSrc for it. Skipping that
   step 404'd every drawing on the ported page, which is what running the fold
   in a browser showed and what reading the code alone did not. */
var LANDMARK = new Proxy({}, {
  get: function (_, stem) {
    var file = (H().landmarkFile && H().landmarkFile(String(stem))) || "";
    if (!file) return "";
    var d = D();
    return (d && d.imgSrc) ? d.imgSrc(file) : file;
  },
  has: function () { return true; }
});

function api(action, payload) { return H().api(action, payload || {}); }
function reload() {
  return Promise.all([api("events", {}), api("directory", {})]).then(function (r) {
    var res = r[0], dir = r[1];
    if (!res || !res.ok) { S.error = true; render(); return; }
    S.error = false;
    S.events = res.events || [];
    S.types = res.types || [];
    S.roles = res.tags || [];
    S.weekly = res.weekly || [];          /* the new record type */
    S.teams = res.teams || [];
    S.nope = res.notInterested || [];
    S.notInterestedCounts = res.notInterestedCounts || null;
    S.now = res.now || new Date().toISOString();
    S.people = (dir && dir.people) || [];
    S.role = H().isSuper && H().isSuper() ? "super" : (H().isAdmin && H().isAdmin() ? "director" : "member");
    S.myArea = (H().myArea && H().myArea()) || "";
    if (!S.cur) S.cur = S.now.slice(0, 7);
    render();
  }, function () { S.error = true; render(); });
}
function said(r) {
  if (r && r.ok) return true;
  C().toast((r && r.error) || "Unable to Save. Try again.");
  return false;
}

/* ---------------------------------------------------------- host bindings --
   The core never looks anything up in the document; it uses these four names.
   The dialog shell is built once, on first use, so the page costs nothing
   until somebody opens something.                                           */
var ROOT = null, DLG = null, DLG_T = null, DLG_B = null, DLG_F = null;
function ensureDialog() {
  if (DLG) return;
  var d = D();
  DLG_T = d.h("h2", { id: "ev-dialog-title", text: "—" });
  DLG_B = d.h("div", { class: "ev-dlg-bd", id: "ev-dialog-body" });
  DLG_F = d.h("div", { class: "ev-dlg-ft", id: "ev-dialog-foot" });
  var x = d.h("button", { class: "ev-x", type: "button", aria: { label: "Close" }, text: "\u2715" });
  x.addEventListener("click", function () { DLG.close(); });
  DLG = d.h("dialog", { class: "ev-dlg", id: "ev-dialog", aria: { labelledby: "ev-dialog-title" } },
    d.h("div", { class: "ev-dlg-hd" }, DLG_T, x), DLG_B, DLG_F);
  document.body.appendChild(DLG);
}

/* ==========================================================================
   WRITE — THE ONE ADAPTER. This object, and only this object, is what differs
   between the approved preview and the live site. Everything below the core
   marker is identical in both.
   ========================================================================== */
var WRITE = {
  saveEvent: function (rec) {
    return api("adminSaveEvent", { event: rec, baseRev: rec.rev || "" })
      .then(function (r) { if (said(r)) reload(); });
  },
  createEvents: function (recs) {
    /* one save per generated date, in order, so a refusal names the date it
       refused rather than failing the whole run silently */
    return recs.reduce(function (chain, rec) {
      return chain.then(function () {
        return api("adminSaveEvent", { event: rec }).then(function (r) { said(r); });
      });
    }, Promise.resolve()).then(reload);
  },
  duplicate: function (e) {
    return api("adminDuplicateEvent", { id: e.id }).then(function (r) { if (said(r)) reload(); });
  },
  setFull: function (e, on) {
    return api("adminSetEventFull", { id: e.id, full: !!on }).then(function (r) { if (said(r)) reload(); });
  },
  setHidden: function (e, on) {
    return (on ? api("adminHideEvent", { id: e.id })
               : api("adminWithdrawEvent", { id: e.id, restore: true }))
      .then(function (r) { if (said(r)) reload(); });
  },
  setInterest: function (id, notInterested) {
    return api("setEventInterest", { id: id, interested: !notInterested })
      .then(function (r) { if (said(r)) { S.nope = r.notInterested || []; render(); } });
  },
  addType: function (rec) {
    return api("adminAddEventType", { type: rec }).then(function (r) { if (said(r)) reload(); });
  },
  addRole: function (rec) {
    return api("adminAddEventRole", { role: rec }).then(function (r) { if (said(r)) reload(); });
  },
  /* RENAME, RECOLOUR, REORDER AND HIDE ARE ONE WHOLE-ARRAY REPLACE at tier
     SUPER, so they are debounced into a single call rather than one per
     keystroke. The refusal to drop an id still in use comes back from here. */
  saveTaxonomies: function () {
    clearTimeout(WRITE._tax);
    WRITE._tax = setTimeout(function () {
      api("adminSaveEventTaxonomies", { types: S.types, tags: S.roles })
        .then(function (r) { if (said(r)) { S.types = r.types || S.types; S.roles = r.tags || S.roles; render(); } });
    }, 400);
  },
  removeType: function (id) {
    S.types = S.types.filter(function (x) { return x.id !== id; });
    WRITE.saveTaxonomies();
  },
  removeRole: function (id) {
    S.roles = S.roles.filter(function (x) { return x.id !== id; });
    WRITE.saveTaxonomies();
  },
  saveWeekly: function (w) {
    return api("adminSaveWeeklyMeeting", { meeting: w }).then(function (r) { if (said(r)) reload(); });
  },

  /* ======================= THE EVENTS FILE, six methods ===================
     Added 18 Aug 2026 with the Bulk Add card. EVERY ONE OF THESE ALREADY
     EXISTS ON THE SERVER — adminEventsCsv, adminImportEvents, eventVersions and
     adminRollbackEvents were all reachable from the pane this port deletes, so
     nothing new is asked of the backend. What was missing was a client that
     called them: the old fileBlock() shipped four buttons and one handler.

     The workbook is built and read IN THE BROWSER in both halves, by the
     functions app.js already owns (evWorkbookBuild / evWorkbookRead /
     evWorkbookToCsv / evWorkbookHelp), reached through H().wb. They stay in
     app.js rather than moving here: they are a generic .xlsx writer, nothing
     about them is events-specific, and the resource list will want them too.
     The preview loads the SAME four functions out of app.js at build time, so
     the file this page downloads is byte-for-byte the file it downloads live.
     ---------------------------------------------------------------------- */
  fileCsv: function () { return api("adminEventsCsv", {}); },
  fileWorkbook: function (r) {
    var wb = H().wb;
    if (!wb || !wb.build) return Promise.resolve(null);
    try {
      var rows = wb.csvRows(r.csv), cols = rows.length ? rows[0] : (r.columns || []);
      /* THE DROP-DOWNS ARE READ AT DOWNLOAD TIME, from the payload this page is
         already holding — a type somebody added last week has to be in the
         file, and a list baked into the builder is wrong by the second
         download. */
      return Promise.resolve(wb.build(cols, rows.slice(1), {
        type: S.types.filter(function (t) { return !t.hidden; }).map(function (t) { return t.id; }),
        status: ["published", "withdrawn"],
        whoFor: ["Anyone on staff or volunteering.", "Trained peer facilitators.",
                 "New volunteers, no training needed."]
      }, wb.help()));
    } catch (e) { return Promise.reject(e); }
  },
  /* A WORKBOOK IS READ HERE, NOT ON THE SERVER, because the address behind a
     hyperlink only exists inside the .xlsx — by the time a sheet has been saved
     as CSV it is gone, and that is the defect this path exists to close. The
     workbook becomes the same CSV text the server has always read, so there is
     one importer and not two. */
  fileRead: function (f) {
    var isWb = /\.xlsx$/i.test(f.name || "");
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error("Unable to read that file. Download a fresh copy and edit that.")); };
      fr.onload = function () {
        if (!isWb) { res(String(fr.result || "")); return; }
        var wb = H().wb;
        if (!wb || !wb.read) { rej(new Error("Unable to read a workbook here. Save it as CSV and upload that.")); return; }
        Promise.resolve(wb.read(fr.result)).then(function (rows) { res(wb.toCsv(rows)); },
          function () { rej(new Error("Unable to read that workbook. Save it as .xlsx from Excel, or upload a CSV.")); });
      };
      if (isWb) fr.readAsArrayBuffer(f); else fr.readAsText(f);
    });
  },
  fileCheck: function (csv) { return api("adminImportEvents", { csv: csv, apply: false }); },
  fileApply: function (csv) {
    return api("adminImportEvents", { csv: csv, apply: true }).then(function (r) {
      if (r && r.ok) reload();
      return r;
    });
  },
  fileVersions: function () { return api("eventVersions", {}); },
  fileRollback: function (v, apply) {
    return api("adminRollbackEvents", { v: v, apply: !!apply }).then(function (r) {
      if (apply && r && r.ok) reload();
      return r;
    });
  }
};


var LANDMARK_OF_TEAM = { ws:"carillon", workshops:"sciencehall", craft:"union",
  eng:"redgym", biz:"capitol", exec:"bascom", training:"observatory", other:"observatory" };

var MONTH = ["January","February","March","April","May","June","July","August","September","October","November","December"];
var DOW   = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
/* The full names, because a weekly meeting stores "Tuesday" and the grid asks
   with an index. Comparing DOW[i] to w.day silently matched nothing and the
   Weekly Meetings layer drew an empty calendar with its chip switched on. */
var DOW_FULL = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
/* Emoji live on the month bar and nowhere else. Decorative; screen readers skip. */
var MONTH_EMOJI = ["❄️","💌","🌱","🌷","🌸","☀️","🎆","🌻","🍂","🎃","🍁","🎄"];

/* -------------------------------------------------------------- tiny dom --- */
function h(tag, attrs) {
  var el = document.createElement(tag), a = attrs || {}, k;
  for (k in a) {
    if (!Object.prototype.hasOwnProperty.call(a, k) || a[k] == null) continue;
    if (k === "text") el.textContent = a[k];
    else if (k === "html") el.innerHTML = a[k];
    else if (k === "class") el.className = a[k];
    else if (k === "on") { for (var e in a.on) el.addEventListener(e, a.on[e]); }
    else if (k === "data") { for (var dk in a.data) if (a.data[dk] != null) el.setAttribute("data-" + dk, a.data[dk]); }
    else el.setAttribute(k, a[k]);
  }
  for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el, c) {
  if (c == null || c === false) return;
  if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
  el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
}
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
function cx() { return Array.prototype.filter.call(arguments, Boolean).join(" "); }

/* ------------------------------------------------------------- lookups ----- */
function isAdmin()  { return S.role === "director" || S.role === "super"; }
function isSuper()  { return S.role === "super"; }
function ownClass(t){ return "own-" + (DEMO.teamLabel[t] ? t : "other"); }
function teamLabel(t){ return DEMO.teamLabel[t] || DEMO.teamLabel.other; }
function typeOf(id) { for (var i=0;i<S.types.length;i++) if (S.types[i].id===id) return S.types[i]; return null; }
function typeLabel(id){ var t=typeOf(id); return t ? t.label : (id||""); }

/* ============================================================ typeTeam ======
   THE COLOUR A TYPE ACTUALLY RESOLVES TO — the client's half of the SAME two
   steps netlify/lib/evteam.mjs `teamOfType()` runs at save.

   THIS IS THE FIX FOR "every event type says Badger Supports". The server's
   DEFAULT_TYPES (netlify/actions/events.mjs) carry NO `team` key at all — the
   field arrived with B2 and the defaults were never rewritten — so on a site
   whose taxonomy has not been saved since, every type record reads `team:
   undefined`. The screen read that key raw and drew grey with the fallback
   label; the SERVER, saving the same event, ran the keyword step and stored
   `craft`. One event, two colours, and the one you were shown was the wrong
   one. Reading the type through here makes the picker show what will be
   stored, which is the whole of "colours behave consistently between event
   creation, editing and event type settings".

   Byte-for-byte the same keyword order as the server. If that list ever moves,
   both halves move — the check in ops/ compares them. */
function typeTeam(t) {
  if (!t) return "";
  if (DEMO.teamLabel[t.team] && t.team !== "other") return t.team;
  if (t.team === "other") return "other";
  var s = (String(t.id || "") + " " + String(t.label || "")).toLowerCase();
  if (!s.trim()) return "";
  if (s.indexOf("craft") >= 0) return "craft";
  if (s.indexOf("workshop") >= 0) return "workshops";
  if (s.indexOf("peer") >= 0 || s.indexOf("training") >= 0 || s.indexOf("wellness") >= 0) return "ws";
  if (s.indexOf("exec") >= 0) return "exec";
  if (s.indexOf("business") >= 0 || s.indexOf("financ") >= 0 || s.indexOf("operation") >= 0) return "biz";
  if (s.indexOf("engagement") >= 0 || s.indexOf("outreach") >= 0) return "eng";
  return "";
}
/* the same answer, but never blank — for anything that has to paint a swatch */
function typeTeamShown(t) { return typeTeam(t) || "other"; }
/* IS IT STORED, or are we showing what the keyword step guessed? The Event
   Types card says so out loud, because a guess that looks identical to a
   stored value is a guess nobody will ever correct. */
function typeTeamIsSet(t) { return !!(t && DEMO.teamLabel[t.team]); }
/* the colour an EVENT will end up with, for a form that has not saved yet:
   an explicit choice, then the type, then grey. Same order as deriveTeam's
   first three rungs; the two the browser cannot know (the contact's area, and
   what the record already had) are the server's and are left to it. */
function draftTeam(s) {
  if (DEMO.teamLabel[s.team]) return s.team;
  return typeTeam(typeOf(s.type)) || "other";
}
function roleLabel(id){ for (var i=0;i<S.roles.length;i++) if (S.roles[i].id===id) return S.roles[i].label; return id; }
function usedByCount(tid){ var n=0; S.events.forEach(function(e){ if(e.type===tid) n++; }); return n; }
function personName(addr){
  for (var i=0;i<DEMO.people.length;i++) if (DEMO.people[i].email===addr) return DEMO.people[i].name;
  return addr || "";
}
function ymd(s){ var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s||"")); return m?{y:+m[1],mo:+m[2],d:+m[3]}:null; }
function dowOf(p){ return p ? new Date(Date.UTC(p.y,p.mo-1,p.d)).getUTCDay() : 0; }
function t12(t){ var m=/^(\d{1,2}):(\d{2})$/.exec(String(t||"")); if(!m) return null;
  var hh=+m[1], ap=hh>=12?"PM":"AM", h12=hh%12; if(!h12) h12=12;
  return { h: h12 + (m[2]==="00"?"":":"+m[2]), ap: ap }; }
/* THE CLOCK COMES FROM THE PAYLOAD. It read DEMO.now, which the preview has
   and the live payload does not — the page threw on its first paint against
   the real backend and rendered nothing. Found by running the ported file
   against the site's own component library, which is the only place a
   fixture-vs-payload divergence can show up. */
function todayYMD(){ return String(S.now || "").slice(0,10); }
function isPast(e){ return String(e.endDate||e.date) < todayYMD(); }
function isNope(id){ return S.nope.indexOf(id) >= 0; }

/* SIGN-UP STATE — read off the record, never recomputed differently in two
   places. The four states the card can draw. */
function signupState(e){
  if (isPast(e)) return "past";
  if (!e.signupUrl) return "none";
  return e.full ? "full" : "open";
}
function signupLabel(s){
  return s==="open" ? "Sign-Ups Open" : s==="full" ? "Sign-Ups Full"
       : s==="none" ? "No Sign-Up Required" : "Past Event";
}
function landmarkOf(e){
  var stem = e.icon || LANDMARK_OF_TEAM[e.team] || "observatory";
  return LANDMARK[stem] || LANDMARK.observatory;
}

/* ==========================================================================
   component: EventCard   ->  repo/assets/js/pages/events.js eventCard()
   ========================================================================== */
function eventCard(e, opts) {
  var o = opts || {}, st = signupState(e), own = e.team || "other";
  var p = ymd(e.date), t1 = t12(e.start), t2 = t12(e.end);
  var card = h("article", {
    class: cx("evr-card", ownClass(own), e.highlight && "is-hl", e.status === "withdrawn" && "is-off", o.flat && "is-flat"),
    data: { key: "events:card", block: e.id }
  });

  /* the item watermark — 100px, grey, 10%, inset 26px, cropped by the card.
     A card with a photograph drops it; the two never share a card. */
  if (!o.noWatermark) add(card, h("img", { class: "evr-wm", src: landmarkOf(e), alt: "", "aria-hidden": "true" }));

  add(card, h("div", { class: "ev-date", "aria-hidden": "true" },
    h("span", { class: "dow", text: p ? DOW[dowOf(p)] : "" }),
    h("span", { class: "dnum", text: p ? String(p.d) : "" }),
    h("span", { class: "mon", text: p ? MONTH[p.mo - 1].slice(0, 3).toUpperCase() : "" }),
    h("span", { class: "tm" },
      t1 ? String(t1.h + " " + t1.ap) : "All Day",
      t2 ? h("small", { text: "to " + t2.h + " " + t2.ap }) : null)));

  var body = h("div", { class: "evr-body" });

  /* Helpers Needed is the HIGHLIGHT and it sits above the title. */
  if (e.highlight) add(body, h("span", { class: "evr-hl", text: e.highlight }));

  /* --------- THE DUPLICATE-LABEL FIX, in one line ---------
     Was:  typeLabel(e.type) + " · " + teamLabel(e.team)
     which rendered "Craft Night · Craft Nights" because the team is derived
     from the type. The dot beside it already carries the team's colour. */
  add(body, h("p", { class: "evr-kind" },
    h("i", { "aria-hidden": "true" }),
    h("span", { text: typeLabel(e.type) })));

  add(body, h("h3", { class: "evr-title" },
    h("a", { href: "#/events/" + e.id, text: e.name,
      on: { click: function (ev) { ev.preventDefault(); openDetails(e); } } })));

  /* the readable date, for a screen reader and for print — the date block is
     aria-hidden because it is a glyph, so this is where the date actually is */
  add(body, h("time", { class: "vh", datetime: e.date,
    text: (p ? DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] + " " + p.y : "") +
          (t1 ? ", " + t1.h + " " + t1.ap : "") }));

  if (e.location)    add(body, h("p", { class: "ev-where", text: e.location }));
  if (e.description) add(body, h("div", { class: "evr-desc", html: e.description }));

  var acts = h("div", { class: "ev-acts" });
  /* Add to Calendar is a SMALL ICON BUTTON in the left corner of the action
     row, never a full-width or emphasised control. Inline SVG rather than an
     emoji: an emoji is a font dependency and it renders as a hollow box
     wherever that font is absent. At port time this is
     c.button({ kind:"icon", icon:"calendar" }) and the sprite supplies it. */
  add(acts, h("button", { class: "ev-ical", type: "button", "aria-label": "Add " + e.name + " to calendar",
    html: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
          'stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/>' +
          '<path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    on: { click: function () { toast("Calendar file downloaded."); } } }));
  add(acts, h("span", { class: cx("pill", "pill-" + st), text: signupLabel(st) }));

  /* ONE emphasised button per card. On an event that is Sign Up. */
  if (st === "open") {
    add(acts, h("a", { class: "btn btn-primary btn-compact", href: e.signupUrl,
      target: "_blank", rel: "noopener", "data-key": "events:act:signup", text: "Sign Up" }));
  }
  add(acts, h("button", { class: "btn btn-secondary btn-compact", type: "button",
    "data-key": "events:act:details", text: "Details",
    on: { click: function () { openDetails(e); } } }));
  if (!isAdmin()) {
    add(acts, h("button", { class: "btn btn-quiet btn-compact", type: "button",
      text: isNope(e.id) ? "Show This Again" : "Not Interested",
      on: { click: function () { toggleNope(e); } } }));
  }

  /* --------- THE COMPACT ADMIN TOGGLES ---------
     Two switch chips at the END of the same row. No second band, no second
     row, and they are the only two switches on the card because they are the
     two changed most often. Everything else is behind the pencil. */
  if (isAdmin() && !o.flat) {
    var quick = h("div", { class: "evr-quick" });
    add(quick, sw("Sign-Ups Full", !!e.full, function (on) { WRITE.setFull(e, on); render(); }));
    add(quick, sw("Hidden From Members", e.status === "withdrawn", function (on) {
      WRITE.setHidden(e, on); render();
    }));
    add(acts, quick);
  }
  add(body, acts);
  add(card, body);

  /* the round pencil, top right, directors only, visible on touch */
  if (isAdmin() && !o.flat) {
    add(card, h("button", { class: "evr-pencil", type: "button", "aria-label": "Edit " + e.name,
      html: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
      on: { click: function () { openWizard(e); } } }));
  }
  return card;
}

/* component: QuickSlider -> components.js quickSlider() */
function sw(label, on, onChange) {
  var b = h("button", { class: "evr-sw", type: "button", "aria-pressed": on ? "true" : "false" },
    h("span", { class: "knob", "aria-hidden": "true" }), h("span", { text: label }));
  b.addEventListener("click", function () {
    var next = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", next ? "true" : "false");
    onChange(next);
  });
  return b;
}

function toggleNope(e) {
  WRITE.setInterest(e.id, !isNope(e.id));
  render();
}

function toast(msg) {
  var t = document.getElementById("ev-toast");
  if (!t) { t = h("div", { id: "ev-toast", role: "status", "aria-live": "polite",
    style: "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--charcoal);color:#fff;padding:12px 18px;border-radius:8px;z-index:99;font-size:14.4px;box-shadow:var(--shadow-lift)" });
    document.body.appendChild(t); }
  t.textContent = msg; t.style.display = "block";
  clearTimeout(t._x); t._x = setTimeout(function () { t.style.display = "none"; }, 2600);
}

/* ==========================================================================
   component: EventsToolbar
   ONE ROW. This is the fix for the button floating in the middle of the page.
   ========================================================================== */
function toolbar() {
  var bar = h("div", { class: "ev-toolbar" });

  var seg = h("div", { class: "ev-seg", role: "group", "aria-label": "View" });
  [["list", "List"], ["month", "Month"]].forEach(function (o) {
    add(seg, h("button", { type: "button", "aria-pressed": S.view === o[0] ? "true" : "false", text: o[1],
      /* Leaving the weekly VIEW is what List and Month do here — otherwise
         pressing either changed a setting nobody could see the effect of. */
      on: { click: function () { S.view = o[0]; if (S.chip === "weekly") S.chip = "all"; render(); } } }));
  });
  add(bar, seg);
  /* the hairline, only when there is a second group to separate from */
  if (S.view === "list") add(bar, h("span", { class: "ev-tbdiv", "aria-hidden": "true" }));

  if (S.view === "list") {
    var chips = h("div", { class: "ev-chips", role: "group", "aria-label": "Filter the list" });
    /* THREE FILTERS. Not Interested is pinned at the foot, because it is a way
       back rather than a way to browse. */
    [["all", "All Events"], ["signup", "Sign-Ups Open"], ["past", "Past Events"]].forEach(function (o) {
      add(chips, h("button", { class: "chip", type: "button", "data-key": "events:chip:" + o[0],
        "aria-pressed": S.chip === o[0] ? "true" : "false", text: o[1],
        on: { click: function () { S.chip = o[0]; render(); } } }));
    });
    /* WEEKLY MEETINGS IS A DESTINATION, NOT A FILTER — his ruling, 18 Aug: its
       own view, reached from beside Past Events, in a different colour so it
       does not read as a fourth way of filtering the same list. Red, because
       that is already the site's "this is a control, not a state" colour and
       it spends no ownership hue. */
    add(chips, h("button", { class: "chip chip-alt", type: "button", "data-key": "events:chip:weekly",
      "aria-pressed": S.chip === "weekly" ? "true" : "false",
      on: { click: function () { S.chip = "weekly"; render(); } } },
      h("span", { "aria-hidden": "true", text: "↻" }), h("span", { text: "Weekly Meetings" })));
    add(bar, chips);
  }
  /* NO EMPTY SPACER IN MONTH VIEW. An empty <div class="ev-chips"> used to sit
     here purely to push the button right; margin-left:auto does that without
     an element, and the empty one was half of the dead space he was seeing. */

  if (isAdmin()) {
    /* THE PRIMARY ACTION. Filled red, glowing, pinned to the right of the row
       it belongs to, and it opens the WIZARD — his ruling, 18 Aug 2026. The
       long form is reachable from inside it and keeps everything typed. */
    add(bar, h("button", { class: "btn btn-primary ev-primary", type: "button", "data-key": "events:act:add",
      on: { click: function () { openWizard(null); } } }, h("span", { "aria-hidden": "true", text: "＋" }), " Add Event"));
  }
  return bar;
}

/* ==========================================================================
   component: EventsList — the next-three rail, the month drop-downs, the foot
   ========================================================================== */
function visible() {
  var out = S.events.filter(function (e) {
    if (!isAdmin() && e.status !== "published") return false;
    if (S.chip !== "nope" && isNope(e.id) && !isAdmin()) return false;
    return true;
  });
  if (S.chip === "past")   return out.filter(isPast);
  if (S.chip === "nope")   return out.filter(function (e) { return isNope(e.id); });
  out = out.filter(function (e) { return !isPast(e); });
  if (S.chip === "signup") return out.filter(function (e) { return signupState(e) === "open"; });
  return out;
}

function rail(list) {
  if (S.chip !== "all" || !list.length) return null;
  var wrap = h("section", { class: "evr-rail" }, h("h2", { text: "Coming Up" }));
  var ul = h("ul");
  list.slice(0, 3).forEach(function (e) {
    var p = ymd(e.date), t1 = t12(e.start);
    add(ul, h("li", { class: ownClass(e.team) },
      h("p", { class: "d", text: (p ? DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1].slice(0, 3) : "") + (t1 ? " · " + t1.h + " " + t1.ap : "") }),
      h("p", { class: "t", text: e.name }),
      e.location ? h("p", { class: "w", text: e.location }) : null));
  });
  add(wrap, ul);
  return wrap;
}

function listView() {
  var list = visible().slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  var frag = document.createDocumentFragment();
  add(frag, rail(list));

  if (!list.length) {
    add(frag, h("div", { class: "ev-empty" },
      h("h3", { text: S.chip === "nope" ? "Nothing Hidden" : "No Events Here Yet" }),
      h("p", { text: S.chip === "nope" ? "Events you hide from your own list will show here."
                                       : "Events show here as soon as a director publishes one." })));
    return frag;
  }

  /* GROUPED BY MONTH in <details>, first open, emoji before the name and a
     count after it. The emoji is decorative and screen readers skip it. */
  var months = [], byMonth = {};
  list.forEach(function (e) {
    var k = e.date.slice(0, 7);
    if (!byMonth[k]) { byMonth[k] = []; months.push(k); }
    byMonth[k].push(e);
  });
  months.forEach(function (k, i) {
    var mo = +k.slice(5, 7), yr = k.slice(0, 4);
    var d = h("details", { class: "ev-month", open: i === 0 ? "" : null });
    add(d, h("summary", {},
      h("span", { class: "car", "aria-hidden": "true", text: "›" }),
      h("span", { class: "em", "aria-hidden": "true", text: MONTH_EMOJI[mo - 1] }),
      h("span", { text: MONTH[mo - 1] + " " + yr }),
      h("span", { class: "n", text: String(byMonth[k].length) })));
    var ul = h("ul");
    byMonth[k].forEach(function (e) { add(ul, h("li", {}, eventCard(e))); });
    add(d, ul);
    add(frag, d);
  });
  return frag;
}

function foot() {
  var n = S.nope.length;
  /* HOW MANY THE DEFAULT VIEW IS HIDING, and it is a director's answer to "I
     made an event and it is not here". visible() drops everything isPast() and
     used to say nothing, so an event whose date landed in the past — a mistyped
     year is the usual way — left the page with no trace and the missing month
     section read as the cause. A count with the chip beside it makes it
     findable. Members get it too: an empty August is not a broken page. */
  var past = S.events.filter(function (e) {
    return isPast(e) && (isAdmin() || e.status === "published");
  }).length;
  return h("div", { class: "ev-foot" },
    (past && S.chip !== "past") ? h("button", { class: "btn btn-quiet btn-compact", type: "button",
      "data-key": "events:chip:pastcount",
      text: past === 1 ? "1 event has already happened" : past + " events have already happened",
      on: { click: function () { S.chip = "past"; render(); } } }) : null,
    h("button", { class: "chip", type: "button", "data-key": "events:chip:nope",
      "aria-pressed": S.chip === "nope" ? "true" : "false",
      on: { click: function () { S.chip = S.chip === "nope" ? "all" : "nope"; render(); } } },
      h("span", { text: "Not Interested" }),
      n ? h("span", { class: "n", text: String(n) }) : null),
    isAdmin() ? h("a", { class: "btn btn-quiet btn-compact", href: "#/admin/events",
      "data-key": "events:one:panel", text: "Events Spreadsheet and History",
      on: { click: function (ev) { ev.preventDefault(); go("types"); } } }) : null);
}

/* ==========================================================================
   component: WeeklyMeetings — REBUILT 18 Aug 2026
   His note: "prominently highlight the meeting that is most relevant to the
   person currently viewing... The user should be able to identify their next
   relevant meeting almost immediately."

   So it is one HERO and a folded list, not a list of six equals. Three things
   make it immediate rather than merely first:
     · it carries the NEXT ACTUAL DATE, not the weekday rule. "Tuesdays" is a
       rule and a rule still has to be worked out; "Tue 25 Aug" is the answer.
     · it is the only thing in the band with the team's fill behind it.
     · everything else is one folded strip, so nothing competes.
   ========================================================================== */
var AREA_TEAM = { programs: "craft", wellness: "ws", engagement: "eng", business: "biz", executive: "exec" };

/* the next date a weekly rule actually falls on, counting from today */
function nextOn(dayName) {
  var want = DOW_FULL.indexOf(dayName);
  if (want < 0) return null;
  var t = ymd(todayYMD());
  var base = new Date(Date.UTC(t.y, t.mo - 1, t.d));
  var delta = (want - base.getUTCDay() + 7) % 7;          /* today counts as today */
  base.setUTCDate(base.getUTCDate() + delta);
  return ymd(base.toISOString().slice(0, 10));
}

function weeklySection() {
  var mine = AREA_TEAM[S.myArea] || "";
  var hero = S.weekly.filter(function (w) { return w.team === mine; })[0] || null;
  var rest = S.weekly.filter(function (w) { return w !== hero; });
  var sec = h("section", { class: "ev-wk" });

  /* ONE LEAD CONTACT, LABELLED. The band used to carry an unlabelled row of
     name pills, which said nothing about what those people were to the
     meeting. It is one field now, it says what it is, and a director can
     change it in place. */
  function leadRow(w) {
    var box = h("div", { class: "ev-lead" });
    add(box, h("span", { class: "k", text: "Lead contact" }));
    var nm = personName(w.lead);
    if (!nm) add(box, h("span", { class: "v none", text: "Not set" }));
    else add(box, h("span", { class: cx("v", !w.leadConfirmed && "guess"),
      text: nm + (w.leadConfirmed ? "" : " · not confirmed") }));
    if (isAdmin()) {
      add(box, h("button", { class: "ev-pencil-sm", type: "button",
        "aria-label": "Change the lead contact for " + w.dir,
        html: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
              'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        on: { click: function () { editLead(w); } } }));
    }
    return box;
  }

  function heroCard(w, kicker, isMine) {
    var p = nextOn(w.day), t1 = t12(w.start), t2 = t12(w.end);
    return h("div", { class: cx("ev-hero", ownClass(w.team), isMine && "is-mine") },
      h("img", { class: "wm", src: LANDMARK[LANDMARK_OF_TEAM[w.team]] || LANDMARK.observatory,
        alt: "", "aria-hidden": "true" }),
      h("div", { class: "ev-hero-when" },
        h("span", { class: "lead", text: "Next" }),
        h("span", { class: "dow", text: p ? DOW[dowOf(p)] : "" }),
        h("span", { class: "dnum", text: p ? String(p.d) : "" }),
        h("span", { class: "mon", text: p ? MONTH[p.mo - 1].slice(0, 3) : "" })),
      h("div", { class: "ev-hero-body" },
        h("p", { class: "ev-hero-kicker" },
          h("span", { "aria-hidden": "true", text: "↻" }),
          h("span", { text: kicker })),
        h("h3", { class: "ev-hero-title", text: w.dir }),
        h("p", { class: "ev-hero-facts" },
          h("b", { text: w.day + "s, " + (t1 ? t1.h + " " + t1.ap : "") + (t2 ? " to " + t2.h + " " + t2.ap : "") }),
          h("span", { text: w.where })),
        leadRow(w),
        h("div", { class: "ev-hero-acts" },
          h("a", { class: "btn btn-secondary btn-compact", href: "#", text: "Open Agendas",
            on: { click: function (e) { e.preventDefault(); toast("The agenda folder link lives on the record, not in the repo."); } } }),
          isAdmin() ? h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Edit Meeting" }) : null)));
  }

  /* YOURS FIRST, and it is the only one under its own heading. On its own view
     there is room to show the rest as real cards rather than a folded strip —
     the hero still leads because it is first and it is the one named. */
  if (hero) {
    add(sec, h("h2", { class: "ev-wk-head", text: hero.dir }));
    add(sec, heroCard(hero, "Your weekly meeting", true));
  }
  if (rest.length) {
    add(sec, h("h2", { class: "ev-wk-head", style: "margin-top:var(--s6)", text: "All Directorates" }));
    var grid = h("div", { class: "ev-wk-grid" });
    rest.forEach(function (w) { add(grid, heroCard(w, w.dir + " meets weekly", false)); });
    add(sec, grid);
  }
  /* AN EMPTY STATE, because on the live site this list starts empty — weekly
     meetings are a new record type and nobody has entered one yet. Without
     this the green chip opened a blank page, which reads as broken rather than
     as new. Found by running the folded site, not the preview: the preview's
     fixtures always have six. */
  if (!hero && !rest.length) {
    add(sec, h("div", { class: "ev-empty" },
      h("h3", { text: "No Weekly Meetings Yet" }),
      h("p", { text: isAdmin()
        ? "Add each team's standing meeting in Event Settings and it will show here, yours first."
        : "Standing team meetings will show here once a director adds them." })));
  }
  return sec;
}

/* Changing the lead is a one-field pop-up, searchable against the roster, and
   choosing somebody CONFIRMS them — an inferred name stops being inferred the
   moment a person says so. */
function editLead(w) {
  var chosen = w.lead;
  var box = h("div", {});
  var q = h("input", { type: "text", placeholder: "Search the roster", "aria-label": "Search the roster" });
  add(box, section("Find a person", q));
  var list = h("div", { class: "ev-choices" });
  add(box, list);
  function paint() {
    clear(list);
    var term = q.value.trim().toLowerCase();
    DEMO.people.filter(function (p) {
      return !term || p.name.toLowerCase().indexOf(term) >= 0 || p.email.toLowerCase().indexOf(term) >= 0;
    }).forEach(function (p) {
      add(list, bigChoice({ class: cx(ownClass(w.team), "mini"), on: chosen === p.email,
        glyph: chosen === p.email ? "✓" : "", title: p.name, sub: p.email,
        onClick: function () { chosen = p.email; paint(); } }));
    });
    add(list, bigChoice({ class: "mini newone", on: chosen === "", glyph: "—", title: "Nobody yet",
      onClick: function () { chosen = ""; paint(); } }));
  }
  q.addEventListener("input", paint);
  paint();
  dialog("Lead contact — " + w.dir, box, [
    h("button", { class: "btn btn-primary", type: "button", text: "Save", on: { click: function () {
      w.lead = chosen;
      w.leadConfirmed = !!chosen;      /* somebody chose it, so it is confirmed */
      WRITE.saveWeekly(w);
      DLG.close(); toast(chosen ? "Lead contact set." : "Lead contact cleared."); render();
    } } }),
    closeBtn("Cancel")], null, { wide: true, roomy: true });
}

/* ==========================================================================
   component: MonthGrid — REBUILT 18 Aug 2026
   His note: "Full event titles inside individual calendar cells create too
   much clutter and are not especially useful... make busy days and event
   categories easy to understand without requiring users to read every event
   title."

   So a cell now answers two questions only — HOW BUSY and WHAT KIND — and the
   name moves into a preview. Three marker styles are built; the port ships one
   and deletes the other two. Which one is his call: use the Marks switch.
   ========================================================================== */
function stepMonth(n) {
  var y = +S.cur.slice(0, 4), m = +S.cur.slice(5, 7) + n;
  while (m < 1) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  S.cur = y + "-" + String(m).padStart(2, "0");
  render();
}

/* ---- the preview a marker opens ---------------------------------------
   HOVER ALONE WOULD NOT DO. A hover-only preview is unreachable from a
   keyboard and does not exist on a phone, and this is the only place the
   event's name now lives. So: pointer, focus and click all open it, Escape
   and blur close it.                                                      */
var PEEK = null;
function closePeek() {
  if (!PEEK) return;
  if (PEEK.btn) PEEK.btn.setAttribute("aria-expanded", "false");
  if (PEEK.el && PEEK.el.parentNode) PEEK.el.parentNode.removeChild(PEEK.el);
  PEEK = null;
}
function openPeek(btn, item) {
  closePeek();
  if (item.w) {                       /* a weekly meeting, not an event */
    var a = t12(item.w.start), b = t12(item.w.end);
    var card = h("div", { class: cx("ev-peek", ownClass(item.w.team)), role: "dialog", "aria-label": item.w.dir },
      h("p", { class: "kind" }, h("i", { "aria-hidden": "true" }), h("span", { text: "Weekly meeting" })),
      h("p", { class: "nm", text: item.w.dir }),
      h("p", { class: "wh", text: item.w.day + "s, " + (a ? a.h + " " + a.ap : "") + (b ? " to " + b.h + " " + b.ap : "") }),
      h("p", { class: "lo", text: item.w.where }));
    place(card, btn);
    return;
  }
  var e = item.e, p = ymd(e.date), t1 = t12(e.start), t2 = t12(e.end), st = signupState(e);
  var peek = h("div", { class: cx("ev-peek", ownClass(e.team)), role: "dialog", "aria-label": e.name },
    h("p", { class: "kind" }, h("i", { "aria-hidden": "true" }), h("span", { text: typeLabel(e.type) })),
    h("p", { class: "nm", text: e.name }),
    h("p", { class: "wh", text: (p ? DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] : "") +
      (t1 ? ", " + t1.h + " " + t1.ap : ", all day") + (t2 ? " to " + t2.h + " " + t2.ap : "") }),
    e.location ? h("p", { class: "lo", text: e.location }) : null,
    e.description ? h("div", { class: "ds", html: e.description }) : null,
    h("div", { class: "ft" },
      h("span", { class: cx("pill", "pill-" + st), text: signupLabel(st) }),
      h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "Open",
        on: { click: function () { closePeek(); openDetails(e); } } })));
  place(peek, btn);

  function place(node, anchor) {
    document.body.appendChild(node);
    var r = anchor.getBoundingClientRect(), n = node.getBoundingClientRect();
    var left = Math.min(Math.max(8, r.left), window.innerWidth - n.width - 8);
    var top = r.bottom + 8;
    if (top + n.height > window.innerHeight - 8) top = Math.max(8, r.top - n.height - 8);
    node.style.left = left + "px"; node.style.top = top + "px";
    anchor.setAttribute("aria-expanded", "true");
    PEEK = { el: node, btn: anchor };
  }
}
document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closePeek(); });
window.addEventListener("scroll", closePeek, true);

/* wire() — pointer, focus and click all open the preview; blur and Escape
   close it. Hover alone would be unreachable from a keyboard and absent on a
   phone. Every marker style below uses this one function. */
function wire(b, item) {
  b.addEventListener("click", function () {
    if (b.getAttribute("aria-expanded") === "true") { closePeek(); return; }
    openPeek(b, item);
  });
  b.addEventListener("mouseenter", function () { openPeek(b, item); });
  b.addEventListener("focus", function () { openPeek(b, item); });
  b.addEventListener("mouseleave", function () { if (document.activeElement !== b) closePeek(); });
}

/* ---- the markers, in four styles ---------------------------------------
   Every one of them is READABLE WITHOUT TOUCHING ANYTHING. The click still
   opens the preview for the description and the sign-up state, but nothing a
   person needs at a glance is behind it.
   ------------------------------------------------------------------------- */
/* ALWAYS A SUFFIX. Dropping the "p" on afternoon times rendered 17:00 as a
   bare "5", which reads as a count in a cell that also carries counts. */
function shortTime(t) {
  var c = t12(t); return c ? c.h + (c.ap === "AM" ? "a" : "p") : "";
}
function itemTime(it) { return it.e ? shortTime(it.e.start) : shortTime(it.w.start); }
function itemType(it) { return it.e ? typeLabel(it.e.type) : it.w.dir; }
function itemTeam(it) { return it.e ? it.e.team : it.w.team; }
function itemName(it) { return it.e ? it.e.name : it.w.dir + " weekly meeting"; }

function markLine(it) {
  var rep = !!it.w;
  var b = h("button", { class: cx("mk-line", ownClass(itemTeam(it)), rep && "rep"), type: "button",
    "aria-expanded": "false",
    "aria-label": (itemTime(it) ? itemTime(it) + ", " : "") + itemType(it) + " — " + itemName(it) +
      (rep ? ", repeats weekly" : "") });
  if (itemTime(it)) add(b, h("span", { class: "tm", text: itemTime(it) }));
  add(b, h("span", { class: "lb", text: itemType(it) }));
  wire(b, it);
  return b;
}

/* ---- the legend. Colour is only information if it decodes. -------------- */
function legend(used) {
  if (!used.length) return null;
  var box = h("div", { class: "ev-legend" });
  used.forEach(function (t) {
    add(box, h("span", { class: cx("k", ownClass(t)) }, h("i", { "aria-hidden": "true" }),
      h("span", { text: teamLabel(t) })));
  });
  add(box, h("span", { class: "k rep" }, h("i", { "aria-hidden": "true" }),
    h("span", { text: "Repeats weekly" })));
  return box;
}

/* ---- gather what falls in the shown month ------------------------------ */
function monthItems(y, mo, days) {
  var byDay = {}, i;
  if (S.layers.events) {
    S.events.forEach(function (e) {
      if (!isAdmin() && e.status !== "published") return;
      if (e.date.slice(0, 7) !== S.cur) return;
      (byDay[+e.date.slice(8, 10)] = byDay[+e.date.slice(8, 10)] || []).push({ e: e });
    });
  }
  if (S.layers.weekly) {
    /* WHOLE-TEAM-ONLY GOVERNS EVENTS, NOT THIS LAYER. Own directorate first. */
    var mine = AREA_TEAM[S.myArea] || "";
    var order = S.weekly.slice().sort(function (a, b) { return (b.team === mine ? 1 : 0) - (a.team === mine ? 1 : 0); });
    for (i = 1; i <= days; i++) {
      var dw = new Date(Date.UTC(y, mo - 1, i)).getUTCDay();
      order.forEach(function (w) { if (DOW_FULL[dw] === w.day) (byDay[i] = byDay[i] || []).push({ w: w }); });
    }
  }
  /* earliest first inside a day, so a cell reads down the clock */
  Object.keys(byDay).forEach(function (k) {
    byDay[k].sort(function (a, b) {
      return String(a.e ? a.e.start : a.w.start).localeCompare(String(b.e ? b.e.start : b.w.start));
    });
  });
  return byDay;
}

/* ---- D · the agenda. The grid is dropped entirely: nothing is hidden and
        nothing needs hovering. ----------------------------------------- */
function agendaView(y, mo, days, byDay) {
  var wrap = h("div", { class: "ev-agenda" });
  var any = false;
  for (var d = 1; d <= days; d++) {
    var items = byDay[d];
    if (!items || !items.length) continue;
    any = true;
    var dw = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    var rows = h("div", { class: "ev-ag-rows" });
    items.forEach(function (it) {
      var t = it.e ? t12(it.e.start) : t12(it.w.start);
      var b = h("button", { class: cx("ev-ag-row", ownClass(itemTeam(it)), it.w && "rep"), type: "button",
        "aria-expanded": "false", "aria-label": itemName(it) },
        h("span", { class: "tm", text: t ? t.h + " " + t.ap : "All day" }),
        h("span", { class: "nm", text: itemName(it) }),
        h("span", { class: "ty", text: itemType(it) }),
        h("span", { class: "lo", text: it.e ? (it.e.location || "") : it.w.where }));
      wire(b, it);
      add(rows, b);
    });
    add(wrap, h("div", { class: cx("ev-ag-day",
      S.cur + "-" + String(d).padStart(2, "0") === todayYMD() && "today") },
      h("div", { class: "ev-ag-when" },
        h("span", { class: "dow", text: DOW[dw] }),
        h("span", { class: "dnum", text: String(d) })),
      rows));
  }
  if (!any) add(wrap, h("div", { class: "ev-empty" },
    h("h3", { text: "Nothing This Month" }),
    h("p", { text: "Use the arrows above to look at another month." })));
  return wrap;
}

function monthView() {
  closePeek();
  var frag = document.createDocumentFragment();
  var y = +S.cur.slice(0, 4), mo = +S.cur.slice(5, 7);

  add(frag, h("div", { class: "ev-mnav" },
    h("button", { class: "ev-nav", type: "button", "aria-label": "Previous month", text: "‹",
      on: { click: function () { stepMonth(-1); } } }),
    h("button", { class: "ev-nav", type: "button", "aria-label": "Next month", text: "›",
      on: { click: function () { stepMonth(1); } } }),
    h("span", { class: "now", "aria-live": "polite", text: MONTH[mo - 1] + " " + y }),
    h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "Today",
      on: { click: function () { S.cur = todayYMD().slice(0, 7); render(); } } }),
    h("span", { class: "sp" })));

  /* CALENDAR OR AGENDA — both ship. A soft pill, the same shape as List/Month,
     because it does the same job one level down. */
  var mseg = h("div", { class: "ev-seg", role: "group", "aria-label": "Month layout" });
  [["cal", "Calendar"], ["agenda", "Agenda"]].forEach(function (o) {
    add(mseg, h("button", { type: "button", "aria-pressed": S.mview === o[0] ? "true" : "false", text: o[1],
      on: { click: function () { S.mview = o[0]; render(); } } }));
  });

  var lay = h("div", { class: "ev-layers", role: "group", "aria-label": "Filter" },
    mseg, h("span", { text: "Filter" }));
  [["events", "Events"], ["weekly", "Weekly Meetings"]].forEach(function (o) {
    add(lay, h("button", { class: "chip", type: "button", "aria-pressed": S.layers[o[0]] ? "true" : "false", text: o[1],
      on: { click: function () { S.layers[o[0]] = !S.layers[o[0]]; render(); } } }));
  });

  var days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  var byDay = monthItems(y, mo, days);

  var usedTeams = [];
  Object.keys(byDay).forEach(function (k) {
    byDay[k].forEach(function (it) { if (usedTeams.indexOf(itemTeam(it)) < 0) usedTeams.push(itemTeam(it)); });
  });

  /* WEEKENDS ARE A TOGGLE — his instruction, 18 Aug. The old behaviour was
     automatic, which is fine until somebody wants Saturday visible on a month
     that has nothing on one, and then there is no way to ask for it.
     `null` means "decide from this month"; once pressed, the answer sticks. */
  var i, weekendHas = false;
  for (i = 1; i <= days; i++) {
    var dW = new Date(Date.UTC(y, mo - 1, i)).getUTCDay();
    if ((dW === 0 || dW === 6) && byDay[i] && byDay[i].length) weekendHas = true;
  }
  var weekendUsed = S.weekends === null ? weekendHas : !!S.weekends;
  /* the toggle belongs to the calendar; the agenda has no columns to hide */
  if (S.mview === "cal") {
    add(lay, h("button", { class: "chip", type: "button", "aria-pressed": weekendUsed ? "true" : "false",
      text: "Weekends",
      on: { click: function () { S.weekends = !weekendUsed; render(); } } }));
  }

  add(frag, lay);
  add(frag, legend(usedTeams));

  if (S.mview === "agenda") { add(frag, agendaView(y, mo, days, byDay)); return frag; }

  /* AND IT SAYS SO WHEN IT COSTS SOMETHING. Hiding weekends while things are
     on one hides real events, so the count is stated rather than dropped. */
  if (!weekendUsed && weekendHas) {
    var lost = 0;
    for (i = 1; i <= days; i++) {
      var dL = new Date(Date.UTC(y, mo - 1, i)).getUTCDay();
      if ((dL === 0 || dL === 6) && byDay[i]) lost += byDay[i].length;
    }
    add(frag, h("p", { class: "msg-warn",
      text: lost + (lost === 1 ? " thing is" : " things are") + " on a weekend and not shown. Press Weekends to see them." }));
  }

  var first = new Date(Date.UTC(y, mo - 1, 1)), lead = first.getUTCDay();
  var cells = [];
  for (i = 0; i < lead; i++) cells.push(null);
  for (i = 1; i <= days; i++) cells.push(i);
  while (cells.length % 7) cells.push(null);

  var grid = h("div", { class: "evr-grid", style: "--ev-cols:" + (weekendUsed ? 7 : 5) });
  (weekendUsed ? DOW : DOW.slice(1, 6)).forEach(function (d) { add(grid, h("div", { class: "hd", text: d })); });

  cells.forEach(function (d, idx) {
    var dw3 = idx % 7;
    if (!weekendUsed && (dw3 === 0 || dw3 === 6)) return;
    var items = d ? (byDay[d] || []) : [];
    var cell = h("div", { class: cx("evr-cell", !d && "out", items.length && "has",
      items.length >= 2 && "busy",
      d && S.cur + "-" + String(d).padStart(2, "0") === todayYMD() && "today") });
    if (d) add(cell, h("span", { class: "dn", text: String(d) }));

    if (items.length) {
      /* TIME + TYPE, LOCKED 18 Aug 2026. "Type only" and "Count" are deleted,
         not hidden behind a flag — a rejected variant left in the file is how a
         transcription pass ships one. */
      items.slice(0, 3).forEach(function (it) { add(cell, markLine(it)); });
      if (items.length > 3) {
        add(cell, h("button", { class: "mk-rest", type: "button",
          text: "+" + (items.length - 3) + " more",
          on: { click: function () { S.mview = "agenda"; render(); } } }));
      }
    }
    add(grid, cell);
  });
  add(frag, grid);
  if (!weekendUsed) add(frag, h("p", { class: "vh", text: "Weekends are not shown this month because nothing is scheduled on one." }));
  return frag;
}

/* ==========================================================================
   component: EvDialog  ->  components.js dialog()
   Native <dialog>.showModal(). Escape closes, the background is inert, focus
   returns to whatever opened it.
   ========================================================================== */
function dialog(title, body, footNodes, startNodes, opts) {
  var o = opts || {};
  /* the production build creates the shell lazily; the preview already has it
     in the markup and defines this as a no-op */
  if (typeof ensureDialog === "function") ensureDialog();
  DLG_T.textContent = title;
  DLG_T.parentNode.hidden = !!o.bare;          /* the event sheet draws its own header */
  DLG.className = cx("ev-dlg", o.wide && "wide");
  DLG_B.className = cx("ev-dlg-bd", o.roomy && "roomy");
  clear(DLG_B); add(DLG_B, body);
  clear(DLG_F);
  DLG_F.hidden = !footNodes && !startNodes;
  if (startNodes) add(DLG_F, startNodes);
  add(DLG_F, h("span", { class: "sp" }));
  if (footNodes) add(DLG_F, footNodes);
  if (!DLG.open) DLG.showModal();
  DLG_B.scrollTop = 0;
  return DLG;
}
function closeBtn(label) {
  return h("button", { class: "btn btn-secondary", type: "button", text: label || "Close",
    on: { click: function () { DLG.close(); } } });
}
function frow(label, ctl, id) {
  return h("div", { class: "frow" },
    h("label", { for: id || null, text: label }),
    h("div", { class: "ctl" }, ctl));
}

/* ==========================================================================
   component: EventSheet — REBUILT AGAIN, 18 Aug 2026 (second pass)

   His note: "The event details experience is still incorrectly designed... It
   should be member-facing, welcoming, and provide an obvious next action...
   The goal is not to add lots of helper text. Use layout, hierarchy, spacing,
   and clear actions instead."

   WHAT WAS STILL WRONG, and none of it was the amount of text:

   · THE THREE FACTS WERE A TABLE. "When / Where / Who it is for" over three
     values in a grid is the shape of a record, and no amount of styling makes
     a key-value pair read like an invitation. The date is now IN THE BAND,
     under the name, at the size the name deserves — one glance gets you what
     it is and when — and the place sits beside it with a glyph instead of the
     word "Where".
   · WHY YOU WOULD GO WAS FOURTH. The description sat under the fact table,
     below the fold on a short window. It is now the first thing under the
     header, because it is the only part of the screen that answers the
     question a member actually has.
   · THE ACTION WAS IN THE FOOTER, in a row with the calendar icon, Not
     Interested and Close — four controls of three different weights sharing
     one strip, with the one that matters not visibly first. Sign Up is now a
     full-width bar in the body, directly under the description. The footer
     keeps only what it should have had: the utilities.
   · A NO-SIGNUP EVENT GOT A DEAD GREY PILL. "No Sign-Up Required" set in the
     same slot the button lives in reads as a disabled button — a member sees
     the shape of an action and cannot press it. Each of the four states now
     gets its own block that SAYS what to do: turn up, or it is full and here
     is who to ask, or it has finished.
   · EVENT ROLES AND "LAST EDITED BY" WERE MEMBER-FACING. Both are internal.
     They are behind the director fold, which a member does not render.

   Nothing here is a new sentence explaining the screen. It is the same facts,
   ordered by what somebody wants first and sized accordingly.
   ========================================================================== */
function openDetails(e) {
  var st = signupState(e), p = ymd(e.date), t1 = t12(e.start), t2 = t12(e.end);
  var body = h("div", { class: cx("ev-sheet", ownClass(e.team)) });

  /* ---- THE HEADER. Colour, drawing, what it is, what it is called, when. -- */
  var band = h("div", { class: "ev-sheet-band" },
    h("img", { class: "wm", src: landmarkOf(e), alt: "", "aria-hidden": "true" }),
    h("button", { class: "ev-x ev-sheet-close", type: "button", "aria-label": "Close", text: "✕",
      on: { click: function () { DLG.close(); } } }),
    e.highlight ? h("span", { class: "hl", text: e.highlight }) : null,
    h("p", { class: "kind", text: typeLabel(e.type) }),
    h("h3", { text: e.name }));
  /* THE DATE BELONGS WITH THE NAME. It was three rows down in a labelled grid;
     a member reading a poster gets the name and the date in one look. */
  add(band, h("p", { class: "when" },
    h("span", { class: "d", text: p ? DOW_FULL[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] : "" }),
    h("span", { class: "t", text: t1 ? t1.h + " " + t1.ap + (t2 ? " – " + t2.h + " " + t2.ap : "") : "All day" })));
  add(band, h("p", { class: "where" },
    h("span", { class: "ico", "aria-hidden": "true", text: "◎" }),
    h("span", { text: e.location || "Place to be confirmed" })));
  add(body, band);

  var main = h("div", { class: "ev-sheet-main" });

  /* ---- WHY YOU WOULD COME, first and in its own size. ------------------- */
  if (e.description) add(main, h("div", { class: "lead", html: e.description }));
  /* WHO IT IS FOR is a sentence about the reader, so it reads as one rather
     than as the value of a field called whoFor. */
  if (e.whoFor) add(main, h("p", { class: "forwho" },
    h("span", { class: "ico", "aria-hidden": "true", text: "◇" }),
    h("span", { text: e.whoFor })));

  /* ---- THE NEXT ACTION, and every state has a real one. ----------------- */
  add(main, signupBlock(e, st));

  /* ---- QUIET, AND LAST: who to ask. ------------------------------------ */
  if (e.contact) add(main, h("p", { class: "ev-sheet-ask" },
    h("span", { text: "Questions? " }),
    h("span", { class: "nm", text: personName(e.contact) || e.contact })));

  /* ---- ADMINISTRATIVE CONTROLS, SEPARATED AND FOLDED. Not on the way to
         signing up, and absent entirely for a member — proven absent by the
         harness, not merely hidden by a class. ------------------------------ */
  if (isAdmin()) {
    var adm = h("div", {});
    add(adm, h("div", { class: "ev-sheet-need", style: "margin-top:0" },
      sw("Sign-Ups Full", !!e.full, function (on) { WRITE.setFull(e, on); render(); }),
      sw("Hidden From Members", e.status === "withdrawn", function (on) {
        WRITE.setHidden(e, on); render();
      })));
    var rolesOn = (e.tags || []).filter(Boolean);
    if (rolesOn.length) {
      /* EVENT ROLES ARE AN INTERNAL ROTA, not a thing a member is being told.
         They were above the sign-up button on the member's screen. */
      var need = h("div", { class: "ev-sheet-need" },
        h("span", { style: "font-size:var(--fs-4);color:var(--ink-muted)", text: "Event roles:" }));
      rolesOn.forEach(function (r) { add(need, h("span", { class: "ev-need", text: roleLabel(r) })); });
      add(adm, need);
    }
    add(adm, h("p", { style: "font-size:var(--fs-4);color:var(--ink-muted);margin-top:var(--s3)",
      text: "Colour: " + teamLabel(e.team) + " · Last edited by " + (personName(e.editedBy) || "—") +
        (DEMO.notInterestedCounts[e.id]
          ? " · hidden from their own list by " + DEMO.notInterestedCounts[e.id] + " people" : "") }));
    add(adm, h("div", { class: "ev-sheet-need" },
      h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "Edit This Event",
        on: { click: function () { DLG.close(); openWizard(e); } } }),
      h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Duplicate",
        on: { click: function () { WRITE.duplicate(e); DLG.close(); toast("Copied. Update the date."); render(); } } }),
      h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Copy Link",
        on: { click: function () { toast("Link copied."); } } })));
    add(main, h("details", { class: "ev-admin" },
      h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
        h("span", { text: "Director controls" })),
      h("div", { class: "ev-admin-body" }, adm)));
  }
  add(body, main);

  /* ---- THE FOOTER IS UTILITIES ONLY. The action is in the body, where it is
         full width and cannot be mistaken for one of four equal controls. --- */
  var foot = [
    h("button", { class: "ev-ical", type: "button", "aria-label": "Add " + e.name + " to calendar",
      html: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/>' +
            '<path d="M3 10h18M8 3v4M16 3v4"/></svg>',
      on: { click: function () { toast("Calendar file downloaded."); } } }),
    !isAdmin() ? h("button", { class: "btn btn-quiet btn-compact", type: "button",
      text: isNope(e.id) ? "Show This Again" : "Not Interested",
      on: { click: function () { toggleNope(e); DLG.close(); } } }) : null,
    closeBtn("Close")
  ];
  dialog(e.name, body, foot, null, { bare: true, wide: true });
}

/* ONE BLOCK PER STATE, and every one of them ends in something to do. The old
   screen put a grey pill in the button's slot for three of the four, which is
   the shape of an action you are not allowed to take. */
function signupBlock(e, st) {
  if (st === "open") {
    return h("a", { class: "btn btn-primary ev-primary evr-signup", href: e.signupUrl,
      target: "_blank", rel: "noopener" },
      h("span", { class: "t", text: "Sign Up" }),
      h("span", { class: "s", text: "Opens the sign-up form" }));
  }
  if (st === "full") {
    return h("div", { class: "ev-note is-full" },
      h("span", { class: "ico", "aria-hidden": "true", text: "●" }),
      h("div", { class: "gr" },
        h("p", { class: "t", text: "Sign-ups are full" }),
        h("p", { class: "s", text: personName(e.contact)
          ? "Message " + personName(e.contact) + " to go on the waiting list."
          : "Ask a director to go on the waiting list." })));
  }
  if (st === "past") {
    return h("div", { class: "ev-note is-past" },
      h("span", { class: "ico", "aria-hidden": "true", text: "◌" }),
      h("div", { class: "gr" },
        h("p", { class: "t", text: "This event has finished" })));
  }
  /* NO SIGN-UP IS GOOD NEWS AND IT LOOKS LIKE IT. "No Sign-Up Required" set in
     grey, in the slot the button lives in, read as a button somebody had
     switched off. */
  return h("div", { class: "ev-note is-open" },
    h("span", { class: "ico", "aria-hidden": "true", text: "✓" }),
    h("div", { class: "gr" },
      h("p", { class: "t", text: "Just turn up" }),
      h("p", { class: "s", text: "No sign-up needed for this one." })));
}

/* ==========================================================================
   component: EvWizard — REBUILT 18 Aug 2026
   His note: "too compact, text-heavy and confusing... should feel approachable
   to a student staff member using it for the first time without requiring
   separate instructions."

   What changed, and each one is a rule he gave:
     · A STEP RAIL, not a sentence. Seven pips with names: done is green and
       ticked, now is red and ringed, ahead is grey. The current step and what
       remains are both visible without counting.
     · EIGHT STEPS BECAME SEVEN. "Standing out" was a whole step for two
       optional settings; it is now a folded section on the About step.
     · ONE DECISION PER SCREEN, and the question is the biggest thing on it.
     · BIG CHOICES. A 96px card with a swatch or a drawing, not a select.
     · ADVANCED FOLDED. Repeats, photo and drawing are behind a summary that
       says what is inside it, so a first-timer never meets them.
     · HELPER TEXT CUT to what a field cannot be completed without. A wizard
       step's question is one of rule 0's three named exceptions; the sentences
       under fields are not, and most of them are gone.
   ========================================================================== */
var WIZ = null;

function blankEvent() {
  return { id: "", status: "published", type: "", name: "", team: "", location: "",
    date: "", endDate: "", start: "", end: "", allDay: false,
    signupMode: "open", signupUrl: "", full: false,
    contact: "", roles: [], whoFor: "", description: "",
    photo: false, imagealt: "", highlight: "", icon: "",
    repeat: "none", repeatUntil: "",
    /* THE COLOUR FIELD'S TWO PIECES. `team` is the stored value the server
       honours; `teamPicked` is "somebody chose this on purpose", which is what
       tells a deliberate Wellness-coloured craft night apart from a colour that
       merely arrived with the type. Only `team` is saved — `teamPicked` and
       `hueOpen` are form state and are stripped on the way out. */
    teamPicked: false, hueOpen: false,
    /* the custom rule's own fields. They never reach the server — expand()
       turns them into dates and the dates are what get saved. */
    cEvery: 1, cUnit: "week", cDays: [], cEnd: "date", cTimes: 8,
    rev: "" };
}

function openWizard(existing, opts) {
  var isEdit = !!existing;
  var o = opts || {};
  var st = existing ? Object.assign(blankEvent(), JSON.parse(JSON.stringify(existing))) : blankEvent();
  if (existing) {
    /* TWO SIGN-UP CHOICES, his ruling of 18 Aug: "just 2 options, sign ups, or
       no signups". Full is NOT a third — it is a day-to-day state a director
       flips on the card, not a decision made while setting the event up. */
    st.signupMode = existing.signupUrl ? "open" : "none";
    st.allDay = !existing.start;
    st.roles = (existing.tags || []).slice();
    /* AN EDIT OPENS WITH THE COLOUR IT IS ACTUALLY CARRYING, and it counts as
       chosen when it differs from what the type would give — otherwise the
       first re-save of a hand-coloured event would quietly hand the colour back
       to the type and nobody would be told. */
    st.team = existing.team || "";
    st.teamPicked = !!(st.team && st.team !== typeTeam(typeOf(st.type)));
    st.hueOpen = false;
  }
  /* OPENED TO MAKE A REPEATING EVENT. Event Settings' Weekly Meetings pane has a
     button for it, so the wizard starts on the When step with the repeat rule
     already chosen and its fold open, rather than on step 1 with the thing you
     asked for three screens away behind a summary. */
  if (o.repeat) { st.repeat = "weekly"; }
  WIZ = { st: st, i: o.repeat ? 2 : 0, isEdit: isEdit, orig: existing || null,
          newTypes: [], furthest: isEdit ? 99 : (o.repeat ? 2 : 0), wantRepeat: !!o.repeat };
  drawWizard();
}

var STEPS = [
  { key: "type",   nm: "Type",     q: "Event Type",                render: stepType,   validate: vType },
  { key: "what",   nm: "Details",  q: "Details",   render: stepWhat,   validate: vWhat },
  { key: "when",   nm: "When",     q: "When",                           render: stepWhen,   validate: vWhen },
  { key: "signup", nm: "Sign-ups", q: "Sign-Ups",                  render: stepSignup, validate: vSignup },
  { key: "who",    nm: "People",   q: "People",                    render: stepWho,    validate: vWho },
  { key: "about",  nm: "About",    q: "About",                     render: stepAbout,  validate: vAbout },
  { key: "review", nm: "Review",   q: "Review",                    render: stepReview, validate: null }
];

function drawWizard() {
  var w = WIZ, step = STEPS[w.i];
  if (w.i > w.furthest) w.furthest = w.i;
  var body = h("div", {});

  /* ---- the step rail ---- */
  var rail = h("div", { class: "wiz-rail", role: "group", "aria-label": "Steps" });
  STEPS.forEach(function (sp, n) {
    if (n) add(rail, h("span", { class: "wiz-line", "aria-hidden": "true" }));
    var state = n === w.i ? "now" : (n < w.furthest || w.isEdit) && stepAnswered(sp.key) ? "done" : "ahead";
    var reachable = w.isEdit || n <= w.furthest;
    add(rail, h("button", { class: "wiz-node", type: "button", data: { state: state },
      "aria-current": n === w.i ? "step" : null, disabled: reachable ? null : "",
      "aria-label": "Step " + (n + 1) + " of " + STEPS.length + ", " + sp.nm +
        (state === "done" ? ", done" : state === "now" ? ", you are here" : ""),
      on: { click: function () { if (reachable) { w.i = n; drawWizard(); } } } },
      h("span", { class: "pip", "aria-hidden": "true", text: state === "done" ? "✓" : String(n + 1) }),
      h("span", { class: "nm", "aria-hidden": "true", text: sp.nm })));
  });
  add(body, rail);

  add(body, h("h3", { class: "wiz-q", text: step.q }));
  add(body, step.render(w.st));

  var back = h("button", { class: "btn btn-quiet", type: "button", text: "Back", disabled: w.i === 0 ? "" : null,
    on: { click: function () { if (w.i > 0) { w.i--; drawWizard(); } } } });
  var next = h("button", { class: "btn btn-primary", type: "button",
    text: w.i === STEPS.length - 1 ? (w.isEdit ? "Save Changes" : "Create Event") : "Next",
    on: { click: advance } });
  var full = h("button", { class: "btn btn-quiet", type: "button", text: "Use The Full Form",
    on: { click: function () { DLG.close(); openFullForm(w.st); } } });

  dialog(w.isEdit ? "Edit " + (w.st.name || "Event") : "Add an Event", body, [back, next], full,
    { wide: true, roomy: true });

  function advance() {
    var bad = step.validate ? step.validate(w.st) : null;
    if (bad) {
      var old = body.querySelector(".msg-error");
      if (old) old.remove();
      var msg = h("p", { class: "msg-error", role: "alert", text: bad });
      body.appendChild(msg);
      msg.scrollIntoView({ block: "nearest" });
      return;                                       /* IT REFUSES TO ADVANCE. */
    }
    if (w.i === STEPS.length - 1) { commit(); return; }
    w.i++; drawWizard();
  }
}

function stepAnswered(k) {
  var s = WIZ.st;
  return { type: !!s.type, what: !!s.name, when: !!s.date, signup: true,
           who: true, about: true, review: false }[k];
}

/* ---- the two shapes every step is built from --------------------------- */
function section(label, node, opts) {
  var o = opts || {};
  var sec = h("div", { class: "wiz-sec" });
  if (label) add(sec, h("label", { class: "wiz-lab", for: o.for || null, text: label }));
  add(sec, h("div", { class: "wiz-field" }, node));
  return sec;
}
/* PROGRESSIVE DISCLOSURE. The summary says what is inside, so nobody has to
   open it to find out whether they need it. */
function advanced(label, node, open) {
  return h("details", { class: "wiz-adv", open: open ? "" : null },
    h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }), h("span", { text: label })),
    h("div", { style: "padding:var(--s2) var(--s3) var(--s4)" }, node));
}
function bigChoice(opts) {
  var o = opts || {};
  var b = h("button", { class: cx("ev-choice", o.class), type: "button",
    "aria-pressed": o.on ? "true" : "false", on: { click: o.onClick } });
  add(b, h("span", { class: "mark", "aria-hidden": "true" },
    o.img ? h("img", { src: o.img, alt: "" }) : h("span", { text: o.glyph || "" })));
  var txt = h("span", { class: "txt" }, h("span", { class: "t", text: o.title }));
  if (o.sub) add(txt, h("span", { class: "s", text: o.sub }));
  add(b, txt);
  return b;
}

/* Two labels are "the same word" when they differ only by a plural or by
   case — the exact shape of CRAFT NIGHT · CRAFT NIGHTS. */
function sameWord(a, b) {
  function norm(x) { return String(x || "").toLowerCase().replace(/[^a-z]/g, "").replace(/s$/, ""); }
  return norm(a) === norm(b);
}
function typeIcon(t) {
  /* through typeTeam, not t.team — a type with no stored team drew the generic
     observatory for every one of the nine, which is the identical-grey-cards
     screen he photographed. */
  return LANDMARK[LANDMARK_OF_TEAM[typeTeam(t)] || "observatory"] || LANDMARK.observatory;
}

/* ---- STEP 1 · the kind. Big cards carrying the team's colour and drawing,
        a search box above them, and Create New AFTER the results — never
        instead of them. -------------------------------------------------- */
function stepType(s) {
  var box = h("div", {});
  var q = h("input", { type: "text", placeholder: "Search event types", "aria-label": "Search event types" });
  add(box, section(null, q));
  var grid = h("div", { class: "ev-choices" });
  add(box, grid);
  var note = h("div", {});
  add(box, note);

  function paint() {
    clear(grid); clear(note);
    var term = q.value.trim().toLowerCase();
    var live = S.types.filter(function (t) { return !t.hidden; });
    var hits = live.filter(function (t) { return !term || t.label.toLowerCase().indexOf(term) >= 0; });
    hits.forEach(function (t) {
      var tt = typeTeam(t);
      add(grid, bigChoice({
        class: ownClass(tt || "other"), on: s.type === t.id, img: typeIcon(t), title: t.label,
        /* the sub-line is only worth a line when it SAYS something. A type with
           no team resolved said "Badger Supports" on all nine cards, which is
           nine lines of nothing. */
        sub: (!tt || sameWord(t.label, teamLabel(tt))) ? null : teamLabel(tt),
        onClick: function () {
          s.type = t.id;
          /* CHANGING THE TYPE RE-ASKS THE COLOUR QUESTION unless the colour was
             set by hand. Same rule as deriveTeam's previousType rung, on the
             same side of the wire, so the picker cannot promise one colour and
             the save store another. */
          if (!s.teamPicked) s.team = "";
          if (!s.icon) s.icon = "";
          paint(); paintHue();
        }
      }));
    });
    add(grid, bigChoice({
      class: "newone", glyph: "＋",
      title: term ? "Create “" + term + "”" : "Create a new type",
      onClick: function () { newTypeFlow(term, function (t) {
        s.type = t.id; if (!s.teamPicked) s.team = ""; q.value = ""; paint(); paintHue(); }); }
    }));
    if (!hits.length && term) {
      add(note, h("p", { class: "msg-warn", text: "Nothing is called “" + term + "” yet." }));
    }
  }

  /* ==================== THE COLOUR FIELD, back and in both paths ===========
     His note, 18 Aug 2026: "The Edit Event wizard is missing the event color
     field. Add it back and ensure it behaves consistently with event creation
     and event type settings."

     It was never in EITHER path. Colour was set once, silently, by the type
     card's click handler, so a director who wanted a Craft Night in Wellness's
     hue had nowhere to say so — and on edit the control that had made the
     choice was the same control, meaning re-opening an event showed no trace of
     the colour it was carrying. Both halves are fixed by the same block: it
     sits under the type grid on step 1 of the wizard AND in the long form,
     it SHOWS what the colour currently is and where that came from, and it is
     collapsed until you want it, because most events want the type's colour.

     WHAT IT WRITES: `team`, the one field the server honours from the client
     (evteam.mjs deriveTeam, rung 1, checked against the closed set of eight).
     "Follow the event type" writes "" and hands the question back to the
     server, which is what an unset colour has always meant.
     ====================================================================== */
  var hue = h("div", { class: "ev-huefield" });
  add(box, hue);

  function paintHue() {
    clear(hue);
    if (!s.type) return;
    var t = typeOf(s.type), inherited = typeTeam(t), shown = draftTeam(s);
    var head = h("div", { class: "ev-huehead" },
      h("span", { class: cx("ev-huedot", ownClass(shown)), "aria-hidden": "true" }),
      h("span", { class: "l", text: "Colour" }),
      h("span", { class: "v", text: teamLabel(shown) }),
      h("span", { class: "src", text: s.teamPicked ? "set on this event"
        : inherited ? "from the event type" : "not set on the type" }));
    var openBtn = h("button", { class: "btn btn-quiet btn-compact", type: "button",
      "aria-expanded": s.hueOpen ? "true" : "false",
      text: s.hueOpen ? "Done" : "Change",
      on: { click: function () { s.hueOpen = !s.hueOpen; paintHue(); } } });
    add(head, openBtn);
    add(hue, head);
    if (!s.hueOpen) return;

    var pick = h("div", { class: "ev-choices ev-huepick" });
    /* FOLLOW THE TYPE IS A CHOICE, not the absence of one, so it is a card in
       the same row and it can be chosen back. */
    add(pick, bigChoice({
      class: cx(ownClass(inherited || "other"), "mini"), on: !s.teamPicked, glyph: "↳",
      title: "Follow the event type",
      sub: inherited ? teamLabel(inherited) : "No colour set on this type",
      onClick: function () { s.teamPicked = false; s.team = ""; paintHue(); }
    }));
    DEMO.teams.forEach(function (id) {
      add(pick, bigChoice({ class: cx(ownClass(id), "mini"), on: s.teamPicked && s.team === id,
        img: LANDMARK[LANDMARK_OF_TEAM[id]] || LANDMARK.observatory, title: teamLabel(id),
        onClick: function () { s.teamPicked = true; s.team = id; paintHue(); } }));
    });
    add(hue, pick);
    if (!s.teamPicked && !inherited) {
      add(hue, h("p", { class: "msg-warn",
        text: "“" + (t ? t.label : "") + "” has no colour of its own, so this event will be grey. " +
              "Pick one here for this event, or give the type a colour in Event Settings and every event of that type follows it." }));
    }
  }
  paintHue();

  q.addEventListener("input", paint);
  paint();
  return box;
}
function vType(s) { return s.type ? null : "Unable to Continue. Choose an event type."; }

/* INLINE CREATION — search, select, Create New, ask only the minimum, create
   it, select it, carry on. Nested, and it returns exactly where it left. */
function newTypeFlow(seed, done) {
  var body = h("div", {});
  var nameI = h("input", { type: "text", value: seed || "", id: "ev-newtype-name" });
  var team = AREA_TEAM[S.myArea] || "other";
  add(body, section("Name", nameI, { for: "ev-newtype-name" }));

  var pick = h("div", { class: "ev-choices" });
  function paintTeams() {
    clear(pick);
    DEMO.teams.forEach(function (id) {
      add(pick, bigChoice({ class: cx(ownClass(id), "mini"), on: team === id,
        img: LANDMARK[LANDMARK_OF_TEAM[id]] || LANDMARK.observatory, title: teamLabel(id),
        onClick: function () { team = id; paintTeams(); } }));
    });
  }
  paintTeams();
  add(body, section("Which team runs it", pick));
  var msg = h("div", {}); add(body, msg);

  function check() {
    clear(msg);
    var v = nameI.value.trim().toLowerCase();
    if (!v) return;
    /* THE NEAR-MATCH WARNING — a warning, not a block. Near-duplicates are the
       accepted cost of the 14 Aug ruling and search is what holds them down. */
    var near = S.types.filter(function (t) {
      var l = t.label.toLowerCase();
      return l === v || l.indexOf(v) >= 0 || v.indexOf(l) >= 0;
    });
    if (near.length) add(msg, h("p", { class: "msg-warn",
      text: "There is already a type called " + near.map(function (t) { return t.label; }).join(" and ") + "." }));
  }
  nameI.addEventListener("input", check);
  check();

  var create = h("button", { class: "btn btn-primary", type: "button", text: "Create and Use It",
    on: { click: function () {
      var label = nameI.value.trim();
      clear(msg);
      if (!label) { add(msg, h("p", { class: "msg-error", role: "alert", text: "Unable to Create. Give the type a name." })); return; }
      if (S.types.length >= 30) {
        add(msg, h("p", { class: "msg-error", role: "alert",
          text: "Unable to Create. There are already 30 event types. Hide one you no longer use first." }));
        return;
      }
      var id = label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40) || ("t" + S.types.length);
      var rec = { id: id, label: label, team: team, hidden: false };
      WRITE.addType(rec);
      WIZ.newTypes.push(rec);
      toast("“" + label + "” added. Every director can use it now.");
      drawWizard();
      done(rec);
    } } });
  var cancel = h("button", { class: "btn btn-quiet", type: "button", text: "Cancel",
    on: { click: function () { drawWizard(); } } });
  dialog("New event type", body, [cancel, create], null, { wide: true, roomy: true });
}

/* ---- STEP 2 · name and place ------------------------------------------- */
function stepWhat(s) {
  var box = h("div", {});
  var n = h("input", { type: "text", value: s.name, id: "ev-w-name", placeholder: "Make a Vision Board" });
  var l = h("input", { type: "text", value: s.location, id: "ev-w-loc", placeholder: "SAC Caucus Room" });
  n.addEventListener("input", function () { s.name = n.value; });
  l.addEventListener("input", function () { s.location = l.value; refresh(); });
  add(box, section("Name", n, { for: "ev-w-name" }));
  add(box, section("Where", l, { for: "ev-w-loc" }));
  var w = h("div", {}); add(box, w);
  function refresh() {
    clear(w);
  }
  refresh();
  return box;
}
function vWhat(s) { return s.name.trim() ? null : "Unable to Continue. Give the event a name."; }

/* ---- STEP 3 · when. Times side by side, repeats folded away. ----------- */
function stepWhen(s) {
  var box = h("div", {});
  var d  = h("input", { type: "date", value: s.date, id: "ev-w-date" });
  var t1 = h("input", { type: "time", value: s.start, id: "ev-w-start" });
  var t2 = h("input", { type: "time", value: s.end, id: "ev-w-end" });
  add(box, section("Date", d, { for: "ev-w-date" }));
  /* said the moment the date is chosen, not discovered a week later */
  var pastNote = h("div", {});
  add(box, pastNote);
  function paintPast() {
    clear(pastNote);
    if (!pastDate(s.date)) return;
    add(pastNote, h("p", { class: "msg-warn",
      text: "That date has already passed. The event saves, but it goes straight to Past Events — members will not see it in the list." }));
  }

  var lenPick = h("div", { class: "ev-choices" });
  function paintLen() {
    clear(lenPick);
    add(lenPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !s.allDay, glyph: "🕐", title: "Set a time",
      onClick: function () { s.allDay = false; refresh(); } }));
    add(lenPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !!s.allDay, glyph: "☀", title: "All day",
      onClick: function () { s.allDay = true; s.start = ""; s.end = ""; refresh(); } }));
  }
  add(box, section("How long", lenPick));

  var times = h("div", { class: "wiz-two" },
    h("div", {}, h("label", { class: "wiz-lab", for: "ev-w-start", text: "Starts" }), h("div", { class: "wiz-field" }, t1)),
    h("div", {}, h("label", { class: "wiz-lab", for: "ev-w-end", text: "Ends" }), h("div", { class: "wiz-field" }, t2)));
  var timesSec = h("div", { class: "wiz-sec" }, times);
  add(box, timesSec);

  /* THE REPEAT RULE. Four presets and a CUSTOM — his instruction, 18 Aug.
     Custom is every N weeks or months, on chosen weekdays, ending on a date or
     after a number of times. It is still only an EXPANSION: the wizard turns
     it into N ordinary events at the review screen, so nothing new is stored
     and no backend has to keep a recurrence rule in step with the cards. */
  var repPick = h("div", { class: "ev-choices" });
  var custom = h("div", {});
  var untilSec = h("div", {});
  var count = h("div", {});
  var until = h("input", { type: "date", value: s.repeatUntil, id: "ev-w-until" });
  until.addEventListener("input", function () { s.repeatUntil = until.value; refresh(); });

  function paintRep() {
    clear(repPick);
    [["none", "Does not repeat"], ["weekly", "Every week"],
     ["fortnightly", "Every other week"], ["monthly", "Every month"],
     ["custom", "Custom"]].forEach(function (o) {
      add(repPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: s.repeat === o[0],
        glyph: s.repeat === o[0] ? "✓" : (o[0] === "none" ? "—" : "↻"), title: o[1],
        onClick: function () { s.repeat = o[0]; refresh(); } }));
    });
  }

  function paintCustom() {
    clear(custom);
    if (s.repeat !== "custom") return;
    var every = h("input", { type: "number", min: "1", max: "12", value: String(s.cEvery || 1), id: "ev-w-every" });
    var unit = h("select", { id: "ev-w-unit" });
    [["week", "weeks"], ["month", "months"]].forEach(function (o) {
      add(unit, h("option", { value: o[0], selected: (s.cUnit || "week") === o[0] ? "" : null, text: o[1] }));
    });
    every.addEventListener("input", function () { s.cEvery = Math.max(1, Math.min(12, +every.value || 1)); refresh(); });
    unit.addEventListener("change", function () { s.cUnit = unit.value; refresh(); });
    add(custom, h("div", { class: "wiz-two" },
      h("div", {}, h("label", { class: "wiz-lab", for: "ev-w-every", text: "Every" }), h("div", { class: "wiz-field" }, every)),
      h("div", {}, h("label", { class: "wiz-lab", for: "ev-w-unit", text: "Of these" }), h("div", { class: "wiz-field" }, unit))));

    if ((s.cUnit || "week") === "week") {
      var days = h("div", { class: "ev-days" });
      DOW.forEach(function (dn, i) {
        var on = (s.cDays || []).indexOf(i) >= 0;
        add(days, h("button", { class: "ev-day", type: "button", "aria-pressed": on ? "true" : "false",
          "aria-label": DOW_FULL[i], text: dn.slice(0, 2),
          on: { click: function () {
            s.cDays = s.cDays || [];
            var k = s.cDays.indexOf(i);
            if (k >= 0) s.cDays.splice(k, 1); else s.cDays.push(i);
            refresh();
          } } }));
      });
      add(custom, section("On these days", days));
    }

    var endPick = h("div", { class: "ev-choices" });
    [["date", "Until a date"], ["count", "After a number of times"]].forEach(function (o) {
      add(endPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: (s.cEnd || "date") === o[0],
        glyph: (s.cEnd || "date") === o[0] ? "✓" : "", title: o[1],
        onClick: function () { s.cEnd = o[0]; refresh(); } }));
    });
    add(custom, section("Stops", endPick));
    if ((s.cEnd || "date") === "count") {
      var times2 = h("input", { type: "number", min: "2", max: "60", value: String(s.cTimes || 8), id: "ev-w-times" });
      times2.addEventListener("input", function () { s.cTimes = Math.max(2, Math.min(60, +times2.value || 2)); refresh(); });
      add(custom, section("How many times", times2, { for: "ev-w-times" }));
    }
  }

  /* OPEN, NOT FOLDED, WHEN THE WIZARD WAS OPENED TO MAKE A REPEATING EVENT —
     Event Settings has a "New Repeating Event" button now, and sending somebody
     who pressed it to a shut fold called "Repeat this event" is asking them to
     find the thing they just asked for. */
  add(box, advanced("Repeat this event", h("div", {},
    section("How often", repPick), custom, untilSec, count), WIZ && WIZ.wantRepeat));

  function refresh() {
    paintLen();
    paintRep();
    paintPast();
    paintCustom();
    timesSec.hidden = !!s.allDay;
    clear(untilSec);
    var wantsDate = (s.repeat !== "none" && s.repeat !== "custom") ||
                    (s.repeat === "custom" && (s.cEnd || "date") === "date");
    if (wantsDate) add(untilSec, section("Last one on", until, { for: "ev-w-until" }));
    clear(count);
    var dates = expand(s);
    if (s.repeat !== "none" && dates.length > 1) {
      /* SHOW THE DATES, not only the count. A rule somebody cannot check is a
         rule somebody does not trust, and this runs before anything is saved. */
      var p1 = ymd(dates[0]), pN = ymd(dates[dates.length - 1]);
      add(count, h("p", { class: "msg-ok",
        text: "This creates " + dates.length + " events, " +
          DOW[dowOf(p1)] + " " + p1.d + " " + MONTH[p1.mo - 1] + " through " +
          DOW[dowOf(pN)] + " " + pN.d + " " + MONTH[pN.mo - 1] + "." }));
      var strip = h("div", { class: "ev-dates" });
      dates.slice(0, 14).forEach(function (dd) {
        var q = ymd(dd);
        add(strip, h("span", { class: "ev-date-chip", text: DOW[dowOf(q)] + " " + q.d + " " + MONTH[q.mo - 1].slice(0, 3) }));
      });
      if (dates.length > 14) add(strip, h("span", { class: "ev-date-chip more", text: "+" + (dates.length - 14) + " more" }));
      add(count, strip);
    }
  }
  d.addEventListener("input", function () { s.date = d.value; s.endDate = d.value; refresh(); });
  t1.addEventListener("input", function () { s.start = t1.value; refresh(); });
  t2.addEventListener("input", function () { s.end = t2.value; refresh(); });
  refresh();
  return box;
}
/* ============================= THE PAST-DATE WARNING ======================
   19 August 2026, from a real report: a director created an event, could not
   find it, and concluded the page was "missing an August section".

   IT WAS NOT. Month sections are GENERATED from the events that survive the
   filter — there is no list of months anywhere to add one to — and the list is
   date-sorted with the first group open, so an August event would have been the
   first thing on the screen. What actually happens is visible() drops anything
   isPast() and says nothing, so a date that landed in the past (a mistyped year
   is the usual way) removes the event from the page with no trace. The record is
   fine, the save worked, and the screen shows no sign of either.

   Two places say so now: here, while the date is still being chosen, and at the
   foot of the list, where a count makes the hidden ones findable. NOT AN ERROR —
   a past date is legal and backfilling one is a real thing people do. It is
   said, not refused. */
function pastDate(d) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) && String(d) < todayYMD();
}
function vWhen(s) {
  if (!s.date) return "Unable to Continue. Give the event a date.";
  if (!s.allDay && s.start && s.end && s.end <= s.start) return "Unable to Continue. End time must be after start time.";
  if (s.repeat === "none") return null;
  var byCount = s.repeat === "custom" && (s.cEnd || "date") === "count";
  if (!byCount && !s.repeatUntil) return "Unable to Continue. Say which date the repeats stop on.";
  if (!byCount && s.repeatUntil < s.date) return "Unable to Continue. The last repeat is before the first date.";
  if (s.repeat === "custom" && (s.cUnit || "week") === "week" && !(s.cDays || []).length) {
    return "Unable to Continue. Pick at least one day of the week.";
  }
  if (expand(s).length < 2) return "Unable to Continue. That rule produces only one date. Change it, or choose Does not repeat.";
  return null;
}

/* THE REPEAT EXPANSION. Nothing new is stored — it produces the same list of
   plain event records a director would have typed one at a time, which is why
   a custom rule costs the backend nothing at all. */
function expand(s) {
  if (!s.date) return [];
  if (s.repeat === "none") return [s.date];

  var out = [], guard = 0, p = ymd(s.date);
  if (!p) return [];
  var cur = new Date(Date.UTC(p.y, p.mo - 1, p.d));
  var iso = function (dt) { return dt.toISOString().slice(0, 10); };

  if (s.repeat === "custom") {
    var every = Math.max(1, s.cEvery || 1);
    var unit = s.cUnit || "week";
    var byCount = (s.cEnd || "date") === "count";
    var want = byCount ? Math.max(2, s.cTimes || 8) : 0;
    var stop = s.repeatUntil || "";
    if (!byCount && !stop) return [s.date];

    if (unit === "month") {
      while (guard++ < 200) {
        out.push(iso(cur));
        if (byCount ? out.length >= want : false) break;
        cur.setUTCMonth(cur.getUTCMonth() + every);
        if (!byCount && iso(cur) > stop) break;
      }
      return out;
    }
    /* WEEKS, ON CHOSEN DAYS. Walk week by week from the start date's week,
       stepping `every` weeks, and take each ticked weekday in that week that
       is not before the start date. */
    var days = (s.cDays || []).slice().sort(function (a, b) { return a - b; });
    if (!days.length) days = [cur.getUTCDay()];
    var weekStart = new Date(cur.getTime());
    weekStart.setUTCDate(weekStart.getUTCDate() - weekStart.getUTCDay());   /* back to Sunday */
    while (guard++ < 200) {
      for (var k = 0; k < days.length; k++) {
        var d2 = new Date(weekStart.getTime());
        d2.setUTCDate(d2.getUTCDate() + days[k]);
        var v = iso(d2);
        if (v < s.date) continue;
        if (!byCount && v > stop) { guard = 999; break; }
        out.push(v);
        if (byCount && out.length >= want) { guard = 999; break; }
      }
      if (guard === 999) break;
      weekStart.setUTCDate(weekStart.getUTCDate() + 7 * every);
    }
    return out;
  }

  var stop2 = s.repeatUntil;
  if (!stop2) return [s.date];
  while (iso(cur) <= stop2 && guard++ < 200) {
    out.push(iso(cur));
    if (s.repeat === "weekly") cur.setUTCDate(cur.getUTCDate() + 7);
    else if (s.repeat === "fortnightly") cur.setUTCDate(cur.getUTCDate() + 14);
    else cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return out;
}

/* ---- STEP 4 · sign-ups. TWO CHOICES, his ruling: "just 2 options, sign ups,
        or no signups." Sign-Ups Full is deliberately NOT here — it is a
        day-to-day state a director flips on the card, not a decision made
        while setting an event up, and putting it here would be the third
        unrelated toggle he asked to be rid of. ------------------------ */
function stepSignup(s) {
  var box = h("div", {});
  var pick = h("div", { class: "ev-choices" });
  add(box, pick);
  var urlSec = h("div", {});
  add(box, urlSec);

  function paint() {
    clear(pick);
    add(pick, bigChoice({ class: ownClass(s.team), on: s.signupMode === "open", glyph: "✓",
      title: "Sign Up Required", sub: null,
      onClick: function () { s.signupMode = "open"; paint(); } }));
    add(pick, bigChoice({ class: ownClass(s.team), on: s.signupMode === "none", glyph: "—",
      title: "No Sign Up", sub: null,
      onClick: function () { s.signupMode = "none"; paint(); } }));
    clear(urlSec);
    if (s.signupMode === "open") {
      var u = h("input", { type: "url", value: s.signupUrl, id: "ev-w-url", placeholder: "https://" });
      u.addEventListener("input", function () { s.signupUrl = u.value; });
      add(urlSec, section("Sign-up link", u, { for: "ev-w-url" }));
    }
  }
  paint();
  return box;
}
function vSignup(s) {
  if (s.signupMode === "none") { s.signupUrl = ""; s.full = false; return null; }
  var u = s.signupUrl.trim();
  if (!u) return "Unable to Continue. Add the sign-up link, or choose No Sign Up.";
  if (u.indexOf("https://") !== 0) return "Unable to Continue. A sign-up address must begin with https://.";
  return null;
}

/* ---- STEP 5 · who is running it. The contact, then the help needed as big
        cards. No sentence explaining what General Help covers — his
        instruction, and rule 0 anyway. ---------------------------------- */
function stepWho(s) {
  var box = h("div", {});
  var c = h("input", { type: "text", value: personName(s.contact) || s.contact, id: "ev-w-contact",
    placeholder: "A name or an email address" });
  add(box, section("Primary contact", c, { for: "ev-w-contact" }));
  var note = h("div", { style: "margin-top:calc(var(--s4) * -1);margin-bottom:var(--s6)" });
  add(box, note);

  var chips = h("div", { class: "ev-choices" });
  function paintRoles() {
    clear(chips);
    S.roles.filter(function (r) { return !r.hidden; }).forEach(function (r) {
      add(chips, bigChoice({ class: cx(ownClass(s.team), "mini"), on: s.roles.indexOf(r.id) >= 0,
        glyph: s.roles.indexOf(r.id) >= 0 ? "✓" : "", title: r.label,
        onClick: function () {
          var i = s.roles.indexOf(r.id);
          if (i >= 0) s.roles.splice(i, 1); else s.roles.push(r.id);
          paintRoles();
        } }));
    });
    /* INLINE CREATION, the same seven steps a missing event type gets: search
       what exists, select it if it fits, offer Create New if nothing does, ask
       only the minimum, create it, select it, carry on. Nobody leaves the
       workflow to go and maintain a lookup table. */
    add(chips, bigChoice({ class: "mini newone", glyph: "＋", title: "New event role",
      onClick: function () {
        newRoleFlow("", function (rec) { s.roles.push(rec.id); paintRoles(); });
      } }));
  }
  paintRoles();
  add(box, section("Event roles needed", chips));

  function match(txt) {
    var v = String(txt || "").trim().toLowerCase();
    if (!v) return { kind: "empty" };
    var byMail = DEMO.people.filter(function (p) { return p.email.toLowerCase() === v; });
    if (byMail.length === 1) return { kind: "one", p: byMail[0] };
    var byName = DEMO.people.filter(function (p) { return p.name.toLowerCase() === v; });
    if (byName.length === 1) return { kind: "one", p: byName[0] };
    if (byName.length > 1) return { kind: "many", list: byName };
    return { kind: "none" };
  }
  function refresh() {
    clear(note);
    var m = match(c.value);
    if (m.kind === "one") { s.contact = m.p.email; add(note, h("p", { class: "msg-ok", text: "Matched " + m.p.name + "." })); }
    else if (m.kind === "many") {
      s.contact = c.value;
      add(note, h("p", { class: "msg-error", role: "alert",
        text: "Unable to Continue. More than one person is called “" + c.value + "” — " +
              m.list.map(function (p) { return p.email; }).join(" and ") + ". Use their email address instead." }));
    } else if (m.kind === "none") {
      s.contact = c.value;
      /* WARN AND CARRY ON. Somebody who has given usable information continues. */
      add(note, h("p", { class: "msg-warn", text: "Nobody on the roster is called “" + c.value + "”. It will show as typed." }));
    } else { s.contact = ""; }
  }
  c.addEventListener("input", refresh);
  refresh();
  return box;
}
function vWho(s) {
  var v = String(s.contact || "").trim().toLowerCase();
  if (!v) return null;                                  /* blank is a warning, not a block */
  var byName = DEMO.people.filter(function (p) { return p.name.toLowerCase() === v; });
  if (byName.length > 1) {
    /* THE ONE THING THE BACKEND CANNOT RESOLVE — guessing puts a real event in
       front of the wrong person. Block, naming both. */
    return "Unable to Continue. More than one person is called “" + s.contact + "” — " +
           byName.map(function (p) { return p.email; }).join(" and ") + ". Use their email address instead.";
  }
  return null;
}

/* ---- STEP 6 · what members should know. Two plain fields, and everything
        that makes an event LOOK different folded into one section a
        first-timer can skip entirely. ----------------------------------- */
function stepAbout(s) {
  var box = h("div", {});
  var d = h("textarea", { id: "ev-w-desc", rows: "3", placeholder: "Bring a friend. Everything is provided." });
  d.value = s.description;
  var w = h("input", { type: "text", value: s.whoFor, id: "ev-w-who", placeholder: "Anyone on the team" });
  d.addEventListener("input", function () { s.description = d.value; });
  w.addEventListener("input", function () { s.whoFor = w.value; });
  add(box, section("What is it", d, { for: "ev-w-desc" }));
  add(box, section("Who is it for", w, { for: "ev-w-who" }));

  /* ---- the folded half ---- */
  var inner = h("div", {});

  /* THE HIGHLIGHT FIELD carries the same glow as the primary action, so the
     two read as one family, and the focused state is unmistakable. Below it,
     the badge as it will actually appear. */
  var hl = h("input", { type: "text", value: s.highlight, id: "ev-w-hl", placeholder: "Helpers Needed" });
  var hlWrap = h("div", { class: "ev-glowfield" }, hl);
  var hlDemo = h("div", { class: "ev-hl-demo" });
  var hlNote = h("div", {});
  add(inner, section("Highlight word", hlWrap, { for: "ev-w-hl" }));
  add(inner, hlDemo);
  add(inner, hlNote);

  /* THE ICON GRID SHOWS THE ICONS. His note: "Do not rely on icon names
     alone... Show the icon itself with its label." */
  var icons = h("div", { class: "ev-icons" });
  var STEMS = [["", "Pick one for me"], ["carillon", "Carillon"], ["union", "Memorial Union"],
    ["sciencehall", "Science Hall"], ["redgym", "Red Gym"], ["capitol", "Capitol"],
    ["bascom", "Bascom Hall"], ["observatory", "Observatory"]];
  function paintIcons() {
    clear(icons);
    STEMS.forEach(function (st) {
      var b = h("button", { class: cx("ev-icon", ownClass(s.team)), type: "button",
        "aria-pressed": (s.icon || "") === st[0] ? "true" : "false",
        on: { click: function () { s.icon = st[0]; paintIcons(); } } });
      add(b, st[0] ? h("img", { src: LANDMARK[st[0]], alt: "", "aria-hidden": "true" })
                   : h("span", { class: "rand", "aria-hidden": "true", text: "?" }));
      add(b, h("span", { class: "nm", text: st[1] }));
      add(icons, b);
    });
  }
  paintIcons();
  var iconSec = section("Icon", icons);
  add(inner, iconSec);

  /* NOT A CHECKBOX. A 22px box is a 22px target however big the label beside
     it is, and every other choice in this wizard is a card. */
  var alt = h("input", { type: "text", value: s.imagealt, id: "ev-w-alt", placeholder: "What is in the picture" });
  alt.addEventListener("input", function () { s.imagealt = alt.value; });
  var photoPick = h("div", { class: "ev-choices" });
  function paintPhoto() {
    clear(photoPick);
    add(photoPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !s.photo, glyph: "✎",
      title: "Use the drawing", onClick: function () { s.photo = false; refresh(); } }));
    add(photoPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !!s.photo, glyph: "▣",
      title: "Use a photo", onClick: function () { s.photo = true; refresh(); } }));
  }
  add(inner, section("Picture on the card", photoPick));
  var altSec = section("Describe the photo", alt, { for: "ev-w-alt" });
  add(inner, altSec);

  add(box, advanced("Make it stand out — highlight, drawing, photo", inner));

  function refresh() {
    paintPhoto();
    altSec.hidden = !s.photo;
    /* a photo replaces the drawing; the two never share a card, so hide the
       grid rather than letting somebody set a value that will not be used */
    iconSec.hidden = !!s.photo;
    clear(hlDemo); clear(hlNote);
    var others = S.events.filter(function (e) { return e.highlight && e.id !== s.id; });
    if (s.highlight.trim()) {
      add(hlDemo, h("span", { class: "lbl", text: "On the card:" }));
      add(hlDemo, h("span", { class: cx("evr-hl", ownClass(s.team)), text: s.highlight.trim() }));
    }
    if (s.highlight.trim() && others.length >= 3) {
      add(hlNote, h("p", { class: "msg-error", role: "alert",
        text: "Unable to Continue. 3 events already stand out: " +
              others.slice(0, 3).map(function (e) { return e.name; }).join(", ") +
              ". Take the highlight off one of them first." }));
    }
  }
  hl.addEventListener("input", function () { s.highlight = hl.value; refresh(); });
  refresh();
  return box;
}
function vAbout(s) {
  if (s.photo && !s.imagealt.trim()) return "Unable to Save. Describe the photo so it works with a screen reader.";
  var others = S.events.filter(function (e) { return e.highlight && e.id !== s.id; });
  if (s.highlight.trim() && others.length >= 3) {
    return "Unable to Continue. 3 events already stand out: " +
      others.slice(0, 3).map(function (e) { return e.name; }).join(", ") +
      ". Take the highlight off one of them first.";
  }
  return null;
}
/* ---- STEP 7 · THE REVIEW SCREEN -----------------------------------------
   It states what the BACKEND will do, not what the person typed. A review
   that only echoes the input is decoration. Warnings sit next to the item they
   concern, and every value is editable from here — clicking a row jumps back
   to the step that owns it.
   ----------------------------------------------------------------------- */
function stepReview(s) {
  var box = h("div", {});
  var dates = expand(s);
  var rows = h("div", { class: "ev-review" });

  function rrow(mark, cls, title, sub, warn, jump) {
    var r = h("div", { class: "ev-rrow" },
      h("span", { class: "ev-mark " + cls, text: mark }),
      h("div", { class: "gr" }, h("p", { class: "t", text: title }), sub ? h("p", { class: "s", text: sub }) : null),
      jump != null ? h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Change",
        on: { click: function () { WIZ.i = jump; drawWizard(); } } }) : null);
    if (warn) add(r, h("p", { class: "msg-warn", text: warn }));
    return r;
  }

  /* what gets CREATED, one row per record the save will actually write */
  WIZ.newTypes.forEach(function (t) {
    add(rows, rrow("Create", "mk-create", "Event type “" + t.label + "”",
      "Added to the shared list. Every director can use it from now on.", null, 0));
  });

  if (WIZ.isEdit) {
    var changed = diffAgainst(WIZ.orig, s);
    if (!changed.length) {
      add(rows, rrow("No change", "mk-nochange", s.name, "Nothing on this event is different.", null, null));
    } else {
      changed.forEach(function (c) {
        add(rows, rrow("Update", "mk-update", c.label, c.was + "  →  " + c.now, null, c.step));
      });
    }
  } else {
    dates.forEach(function (d, i) {
      var p = ymd(d);
      var clash = S.events.filter(function (e) { return e.date === d && e.location && e.location === s.location; });
      add(rows, rrow("Create", "mk-create", s.name + (dates.length > 1 ? " (" + (i + 1) + " of " + dates.length + ")" : ""),
        DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] + " " + p.y +
        (s.allDay ? ", all day" : (s.start ? ", " + t12(s.start).h + " " + t12(s.start).ap : "")) +
        (s.location ? " · " + s.location : ""),
        pastDate(d)
          ? "That date has already passed. It saves, but it goes straight to Past Events — members will not see it in the list."
          : clash.length ? "“" + clash[0].name + "” is already in " + s.location + " that day. Both can go ahead." : null,
        2));
    });
  }

  /* what gets LINKED */
  if (s.contact) {
    var known = DEMO.people.filter(function (p) { return p.email === s.contact; })[0];
    add(rows, rrow(known ? "Link" : "Keep", known ? "mk-update" : "mk-nochange",
      known ? "Primary contact: " + known.name : "Primary contact typed as “" + s.contact + "”",
      known ? known.email : "Nobody on the roster matches, so it is stored exactly as typed.",
      null, 4));
  }
  /* what gets NORMALISED — this is the row that makes the screen honest */
  var t = typeOf(s.type), shownTeam = draftTeam(s), inh = typeTeam(t);
  add(rows, rrow(s.teamPicked ? "Set" : "Follow", s.teamPicked ? "mk-update" : "mk-nochange",
    "Colour: " + teamLabel(shownTeam),
    s.teamPicked ? "Chosen on this event. Stored on the record, so changing the type later will not move it."
      : inh ? "From the event type “" + (t ? t.label : "") + "”. Stored on the record, so renaming the type later will not recolour this card."
      : "“" + (t ? t.label : "") + "” has no colour of its own, so this event will be grey.",
    (!s.teamPicked && !inh) ? "Give the type a colour in Event Settings, or set one here, and this card will carry it." : null,
    0));

  add(box, rows);

  /* THE MEMBER PREVIEW. The real card component, rendered from this state —
     not a drawing of one. If the card changes, this changes with it. */
  add(box, h("div", { class: "ev-mp", style: "margin-top:var(--s5)" },
    h("h4", { text: "What a member will see" }),
    eventCard(asRecord(s, dates[0] || s.date), { flat: true })));
  return box;
}

/* the wizard's state -> the record adminSaveEvent stores. ONE mapping, used by
   the review screen, the member preview and the save. */
/* ============================ THE ID IS THE SERVER'S ======================
   19 August 2026, and this was a SHIPPING BUG, not a tidy-up.

   This function minted `id: s.id || "ev-preview"` and commit() then overwrote it
   with `"ev" + Math.random()` for every new event. Against the preview's WRITE —
   which just pushes onto an array — that works. Against the real
   `adminSaveEvent` it does not:

       const current = inc.id ? list.find((e) => e.id === inc.id) || null : null;
       if (inc.id && !current) return no("That event is no longer on the site —
         somebody took it down while you had it open. Nothing has been saved.");

   A client-minted id matches nothing, so EVERY event created through the wizard
   would have been refused on the live site, with a message about somebody else
   deleting it. The same comment in events.mjs says what to do instead: "A save
   with NO id is a new event and is untouched by this" — cleanEvent mints
   `ev${shortId(10)}` itself, along with createdBy and createdAt.

   `editedBy` and `rev` went the same way and for the same reason. The server
   sets `e.editedBy = who` from the session and ignores whatever arrives, so the
   fixture address this used to send never landed — but a fixture identity in
   shipped code is one refactor away from being trusted, and `rev: "r1"` was
   riding out as a baseRev for a record that has no rev yet.

   WHY NO CHECK CAUGHT IT: the rig's stand-in server accepted any id. A stand-in
   more permissive than the real thing is a check that agrees with you. It
   implements the refusal now.
   ========================================================================== */
function asRecord(s, date) {
  var rec = {
    status: s.status || "published", type: s.type,
    /* draftTeam() is the client's copy of deriveTeam's first two rungs — an
       explicit choice, then the type — so the review row, the member preview
       and the record that is actually saved cannot disagree. */
    name: s.name || "Untitled event", team: draftTeam(s),
    date: date || s.date || todayYMD(), endDate: date || s.endDate || s.date || todayYMD(),
    start: s.allDay ? "" : s.start, end: s.allDay ? "" : s.end,
    location: s.location, description: s.description,
    signupUrl: s.signupMode === "none" ? "" : s.signupUrl,
    full: s.signupMode === "full", highlight: s.highlight,
    tags: s.roles.slice(), whoFor: s.whoFor, contact: s.contact,
    icon: s.icon, imagealt: s.imagealt
  };
  /* ONLY AN EXISTING EVENT CARRIES EITHER. A new one has no id for the server to
     match and no rev to check against. */
  if (s.id) { rec.id = s.id; if (s.rev) rec.rev = s.rev; }
  return rec;
}

function diffAgainst(orig, s) {
  var now = asRecord(s, s.date), out = [];
  var fields = [
    ["type", "Event type", 0, function (v) { return typeLabel(v); }],
    ["name", "Name", 1, null], ["location", "Where", 1, null],
    ["date", "Date", 2, null], ["start", "Starts", 2, null], ["end", "Ends", 2, null],
    ["signupUrl", "Sign-up link", 3, null], ["full", "Sign-ups full", 3, function (v) { return v ? "Yes" : "No"; }],
    ["contact", "Primary contact", 4, function (v) { return personName(v) || v || "None"; }],
    ["whoFor", "Recommended for", 5, null], ["description", "Description", 5, null],
    ["highlight", "Highlight", 5, null], ["icon", "Icon", 5, null],
    /* THE COLOUR IS A FIELD NOW, so a change to it is reported like any other.
       It was invisible in this list, which is half of why "the edit wizard is
       missing the colour field" was true even before you looked for a control. */
    ["team", "Colour", 0, function (v) { return teamLabel(v || "other"); }]
  ];
  fields.forEach(function (f) {
    var a = orig[f[0]], b = now[f[0]];
    if (String(a || "") === String(b || "")) return;
    var fmt = f[3] || function (v) { return String(v || "—"); };
    out.push({ label: f[1], was: fmt(a) || "—", now: fmt(b) || "—", step: f[2] });
  });
  var wasR = (orig.tags || []).slice().sort().join(","), nowR = now.tags.slice().sort().join(",");
  if (wasR !== nowR) out.push({ label: "Help needed", step: 4,
    was: (orig.tags || []).map(roleLabel).join(", ") || "None",
    now: now.tags.map(roleLabel).join(", ") || "None" });
  return out;
}

function commit() {
  var s = WIZ.st, dates = expand(s);
  if (WIZ.isEdit) {
    WRITE.saveEvent(asRecord(s, s.date));
    toast("Saved.");
  } else {
    /* NO ID. See asRecord above — the server mints it, and sending one it has
       never seen is refused as "somebody took it down while you had it open". */
    WRITE.createEvents(dates.map(function (d) { return asRecord(s, d); }));
    toast(dates.length > 1 ? dates.length + " events created." : "Event created.");
  }
  DLG.close();
  render();
}

/* ---- the full form, reachable from every step, keeping everything typed -- */
function openFullForm(s) {
  var box = h("div", {});
  add(box, h("p", { class: "msg-ok", text: "Everything you have already entered is here." }));
  var find = h("input", { type: "text", placeholder: "Find a setting", "aria-label": "Find a setting" });
  add(box, find);
  var rowsWrap = h("div", { style: "margin-top:14px" });
  add(box, rowsWrap);

  var defs = [
    ["Event type", function () { var sel = h("select", {});
      S.types.filter(function (t) { return !t.hidden; }).forEach(function (t) {
        add(sel, h("option", { value: t.id, selected: t.id === s.type ? "" : null, text: t.label })); });
      sel.addEventListener("change", function () {
        s.type = sel.value;
        if (!s.teamPicked) s.team = "";
        var hue = rowsWrap.querySelector("[data-huesel]"); if (hue) hue.value = s.teamPicked ? s.team : "";
        var note = rowsWrap.querySelector("[data-huenote]");
        if (note) note.textContent = hueNote();
      });
      return sel; }],
    /* THE SAME FIELD AS THE WIZARD'S, in the shape a long form uses: one
       select, "Follow the event type" first and selected by default. Same
       value written, same meaning for blank. */
    ["Colour", function () {
      var wrap = h("div", { style: "display:flex;flex-direction:column;gap:4px" });
      var sel = h("select", { data: { huesel: "1" } });
      add(sel, h("option", { value: "", selected: s.teamPicked ? null : "", text: "Follow the event type" }));
      DEMO.teams.forEach(function (id) {
        add(sel, h("option", { value: id, selected: s.teamPicked && s.team === id ? "" : null, text: teamLabel(id) }));
      });
      sel.addEventListener("change", function () {
        s.teamPicked = !!sel.value; s.team = sel.value;
        var note = wrap.querySelector("[data-huenote]"); if (note) note.textContent = hueNote();
      });
      add(wrap, sel);
      add(wrap, h("span", { class: "frow-note", data: { huenote: "1" }, text: hueNote() }));
      return wrap; }],
    ["Name", txt("name")], ["Where", txt("location")],
    ["Date", txt("date", "date")], ["Starts", txt("start", "time")], ["Ends", txt("end", "time")],
    /* SIGN-UPS WAS A DEAD END HERE, found by running the generated file rather
       than by reading it: the long form carried the LINK but not the two-way
       choice, and vSignup() refuses a blank link with "Add the sign-up link, or
       choose No sign-up needed" — naming a control this screen did not have. A
       director who wanted an event with no sign-up could not save one from the
       full form at all. Same two choices as the wizard's step 4, same stored
       shape: "none" clears signupUrl and nothing else is stored. */
    ["Sign-ups", function () {
      var sel = h("select", { data: { signsel: "1" } });
      [["open", "Sign Up Required"], ["none", "No Sign Up"]].forEach(function (o) {
        add(sel, h("option", { value: o[0], selected: s.signupMode === o[0] ? "" : null, text: o[1] }));
      });
      sel.addEventListener("change", function () { s.signupMode = sel.value; syncSignup(); });
      return sel; }],
    ["Sign-up link", txt("signupUrl", "url")],
    ["Primary contact", txt("contact")], ["Recommended for", txt("whoFor")],
    ["Description", txt("description")], ["Highlight word", txt("highlight")]
  ];
  /* THE LINK ROW FOLLOWS THE CHOICE. Leaving an enabled, empty URL box under
     "No Sign Up" is the same dead interaction the event sheet had. */
  function syncSignup() {
    var r = null;
    rowsWrap.querySelectorAll(".frow").forEach(function (x) {
      if (x.querySelector("label").textContent.trim() === "Sign-up link") r = x;
    });
    if (!r) return;
    var i = r.querySelector("input");
    var off = s.signupMode === "none";
    if (off) { s.signupUrl = ""; i.value = ""; }
    i.disabled = off;
    r.style.opacity = off ? ".45" : "1";
  }
  function hueNote() {
    var t = typeOf(s.type);
    if (s.teamPicked) return "This event: " + teamLabel(s.team);
    var inh = typeTeam(t);
    return inh ? "This event: " + teamLabel(inh) + ", from “" + (t ? t.label : "") + "”"
               : "“" + (t ? t.label : "") + "” has no colour of its own — this event will be grey.";
  }
  function txt(key, type) { return function () {
    var i = h("input", { type: type || "text", value: s[key] || "" });
    i.addEventListener("input", function () { s[key] = i.value; });
    return i; }; }
  defs.forEach(function (d) { add(rowsWrap, frow(d[0], d[1]())); });
  syncSignup();

  /* A find-a-setting box above any form with more than about ten fields.
     Typing DIMS every row that does not match. */
  find.addEventListener("input", function () {
    var v = find.value.trim().toLowerCase();
    rowsWrap.querySelectorAll(".frow").forEach(function (r) {
      var hit = !v || r.querySelector("label").textContent.toLowerCase().indexOf(v) >= 0;
      r.style.opacity = hit ? "1" : ".25";
    });
  });

  var save = h("button", { class: "btn btn-primary", type: "button", text: "Save", on: { click: function () {
    /* THE SAME CHECKS, IN THE SAME ORDER, AS THE WIZARD'S STEPS. vStand() was
       deleted when "standing out" was folded into the Details step — its two
       rules live in vAbout() now — and this line still called it, so Save
       threw. Found by the static pass over the generated port file, not by
       looking. Keep this list in step with STEPS or the two halves diverge. */
    var bad = vType(s) || vWhat(s) || vWhen(s) || vSignup(s) || vWho(s) || vAbout(s);
    var old = box.querySelector(".msg-error"); if (old) old.remove();
    /* THE SAME SENTENCES. The wizard blocks Next; the form blocks Save. The
       check is written once and both call it. */
    if (bad) { box.appendChild(h("p", { class: "msg-error", role: "alert", text: bad })); return; }
    commit();
  } } });
  var backToWiz = h("button", { class: "btn btn-quiet", type: "button", text: "Back To The Guided Steps",
    on: { click: function () { DLG.close(); drawWizard(); } } });
  dialog(s.id ? "Edit " + (s.name || "event") : "Add an event — full form", box, [save], backToWiz, { wide: true, roomy: true });
}

/* ==========================================================================
   component: TypeManager — "make event-type management much easier"
   One row per type, everything on that row, nothing behind a second click.
   The hue is SHOWN, not chosen: colour follows the team, so choosing the team
   is choosing the colour and there is only one control to get wrong.
   A type in use cannot be removed. The control says HIDE, because the backend
   hides — never a Delete label over a hide.
   ========================================================================== */
/* ==========================================================================
   component: EventAdmin — ONE COHESIVE OFFERING, 18 Aug 2026
   His instruction: "see what settings you can move into the admin screen, some
   of the admin functions will be replaced by this build... I want to keep the
   wizard options and edit/add an event on the events page itself."

   READ OFF THE LIVE CODE BEFORE DECIDING, not designed around it:
     app.js adminEvents()      ~25374  Add Event · the whole table (Edit, Mark
                                       as Full, Duplicate, Unpublish/Restore) ·
                                       the image-purge line · a folded taxonomy
                                       editor, super-only
     app.js adminEventTags()   ~25512  two tables (Event types, Roles), a tone
                                       column on types, one Save for the lot,
                                       an Add box under each
     app.js adminEventsFile()  ~26716  Download the workbook · Download a CSV ·
                                       Upload · preview · version history.
                                       superOnly:true in the pane list, but
                                       every action it calls is tier "admin"
     #/admin/eventtags         :24262  already redirects here

   WHAT MOVES, AND WHY

   STAYS ON THE EVENTS PAGE — his instruction, and it is where the work happens:
     Add Event (the wizard) · the pencil on a card · the two quick toggles.

   COMES INTO THIS SCREEN:
     · The whole-list table. It is the only place bulk work is possible.
     · Event types and Event roles, as row managers rather than two tables and
       one Save button.
     · The events file. It was its own pane, reached from Maintenance, for
       historical reasons — it belongs where you run events. R5 keeps it
       super-only, so the section is present and gated, not hidden.
     · Weekly meetings. They are configuration — which team meets when, where,
       and who leads it — and nothing owns them today.
     · The image-purge line, which had nowhere sensible to live.

   REPLACED AND DELETED:
     · adminEventTags()'s two tables and its single Save.
     · The tone column. `tone` is DECORATION — app.js says so beside EV_TONES,
       "reuses the sticky tints, which carry no state meaning anywhere else" —
       and the CARD's colour comes from `team` via evteam.mjs. Two colour
       controls on one row, one of which does nothing visible, is the thing
       this screen exists to stop. The field is left in the payload untouched.
     · adminEventsFile()'s separate pane. Its route redirects here.
     · The helper paragraph under the taxonomy heading. Rule 0.
   ========================================================================== */
/* ==========================================================================
   component: EventAdmin — FIVE PANES, THE SITE'S OWN SHAPE. 19 August 2026.

   His note: "the spacing and layout for the admin events area is totally off
   and not at all how it looks with the other areas, map out the other areas and
   rebuild the events admin area to better match."

   MAPPED FIRST, then built — repo/assets/js/app.js and the intranet.css folded
   into preview/Badger_Supports_Intranet_PREVIEW.html:

     admShellOpen()      .adm-cards > .adm-header (title + search)
                         > .adm-shell (grid: .adm-crumbrow · nav.adm-sidecards
                           · .adm-main), 860px and up. --adm-side-w 268px,
                           --adm-gap var(--s4), --adm-row 80px,
                           --adm-rowgap var(--s2). ONE row step across both
                           columns — the "staircase spacing" fix of 15 Aug.
     adminSection()      .adm-toolgrid of .adm-toolcard, one per PANE in the
                         group. This is the site's answer to "several things
                         under one heading".
     a pane renderer     adminHead(p) + '<div class="card">…</div>', written as
                         SIBLINGS of the shell and moved into .adm-main by
                         admShellFill().
     inside a pane       .card · .confirm-actions (flex, gap --s2, margin-top
                         --s3) · .table-scroll + table.admin · .muted ·
                         .form-error · .btn .btn-compact.

   WHAT I HAD BUILT, AND WHY IT LOOKED WRONG. One pane containing a deck of five
   custom tiles and a bordered `.ev-panel`. Two faults, and the second is the one
   he could see: it REINVENTED the section screen inside a pane, so the real side
   cards and my tiles competed to be the navigation; and none of its spacing came
   from --adm-row / --adm-rowgap / --adm-gap, so nothing lined up with the column
   beside it. A bordered box inside .adm-main is a shape this admin does not have
   anywhere else.

   WHAT IT IS NOW. Five real PANES in the events group. The site's own section
   screen at #/admin/section/events is the five-card menu — right tones, right
   icons, right row step, hover, stagger, back-crumb — for free, and identical to
   People, Training, Content and Maintenance because it IS them. Each pane
   renders one `.card`. `.ev-deck`, `.evr-card` and `.ev-panel` are deleted, not
   restyled.

   ONE ARGUMENT, `card`, comes in from the pane dispatch in app.js. It defaults
   to "events" so a direct call still works.
   ========================================================================== */
function adminScreen(card) {
  var which = card || S.card || "events";
  S.card = which;
  /* THE PANE'S OWN CARD, and nothing else. No head, no toolbar, no deck:
     adminHead() upstream already drew the title, the crumb and the side cards,
     and drawing a second title under it is the duplication the 14 Aug ruling
     named. */
  var box = h("div", { class: "card" });
  add(box,
    which === "weekly" ? weeklyBlock() :
    which === "types"  ? typesBlock()  :
    which === "roles"  ? rolesBlock()  :
    which === "bulk"   ? bulkCard()    : allEventsTable());
  return box;
}

/* ---- 1 · every event, with the bulk actions ----------------------------
   The card language one level quieter: a team edge, the date as a block, the
   name over its type and place, the state, ONE emphasised action and a "⋯"
   for the three rarer ones. Four equal ghost buttons per row was the mess.
   ------------------------------------------------------------------------- */
function allEventsTable() {
  var box = h("div", {});
  /* THE PRIMARY ACTION IS BACK ON THIS PANE. Deleting the screen-wide toolbar
     with the five-tile deck took Add Event with it, and app.js's adminEvents()
     — the pane this replaces — had one. R23 says add and edit STAY on the
     Events page; it does not say they leave this one. Top of the card, in
     .confirm-actions, which is where every other pane puts its action. */
  if (isAdmin()) add(box, h("div", { class: "confirm-actions", style: "margin-bottom:var(--s3)" },
    h("button", { class: "btn btn-primary btn-compact", type: "button", "data-key": "events:act:add",
      on: { click: function () { openWizard(null); } } },
      h("span", { "aria-hidden": "true", text: "＋" }), " Add Event"),
    h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "← Back To Events",
      on: { click: function () { go("list"); } } })));
  var find = h("input", { type: "text", placeholder: "Find an event", "aria-label": "Find an event",
    style: "max-width:340px;margin-bottom:var(--s4)" });
  add(box, find);
  var list = h("div", { class: "ev-evlist" });
  add(box, list);

  function moreMenu(e, past) {
    var body = h("div", { class: cx("ev-menu", ownClass(e.team)) });
    if (!past) add(body, h("button", { type: "button",
      text: (e.full ? "Reopen sign-ups" : "Mark sign-ups full"),
      on: { click: function () { WRITE.setFull(e, !e.full); DLG.close(); render(); } } }));
    add(body, h("button", { type: "button", text: "Duplicate this event",
      on: { click: function () {
        WRITE.duplicate(e); DLG.close(); toast("Copied. Update the date."); render();
      } } }));
    /* the word matches what the backend does: it hides, so it says Hide */
    add(body, h("button", { type: "button", class: e.status === "withdrawn" ? "" : "danger",
      text: e.status === "withdrawn" ? "Show to members again" : "Hide from members",
      on: { click: function () {
        WRITE.setHidden(e, e.status !== "withdrawn");
        DLG.close(); render();
      } } }));
    dialog(e.name, body, [closeBtn("Cancel")], null, { roomy: true });
  }

  function paint() {
    clear(list);
    var v = find.value.trim().toLowerCase();
    var rows = S.events.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var shown = 0;
    rows.forEach(function (e) {
      if (v && e.name.toLowerCase().indexOf(v) < 0) return;
      shown++;
      var p = ymd(e.date), past = isPast(e), st = signupState(e);
      add(list, h("div", { class: cx("ev-evrow", ownClass(e.team),
        e.status === "withdrawn" && "is-hidden", past && "is-past") },
        h("div", { class: "ev-evdate", "aria-hidden": "true" },
          h("span", { class: "dow", text: p ? DOW[dowOf(p)] : "" }),
          h("span", { class: "dnum", text: p ? String(p.d) : "" }),
          h("span", { class: "mon", text: p ? MONTH[p.mo - 1].slice(0, 3).toUpperCase() : "" })),
        h("div", { class: "ev-evmain" },
          h("span", { class: "nm", title: e.name, text: e.name }),
          h("span", { class: "sub" },
            h("b", { text: typeLabel(e.type) }),
            /* the year only when it is not this one — the date block already
               carries the day and the month, and "· 2026" on every row is
               noise that reads as information */
            h("span", { text: (e.location ? " · " + e.location : "") +
              (p && String(p.y) !== todayYMD().slice(0, 4) ? " · " + p.y : "") +
              (e.status === "withdrawn" ? " · hidden from members" : "") }))),
        h("span", { class: cx("pill", "pill-" + st), text: signupLabel(st) }),
        h("div", { class: "ev-evacts" },
          h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "Edit",
            on: { click: function () { openWizard(e); } } }),
          h("button", { class: "ev-more-btn", type: "button", "aria-label": "More for " + e.name,
            text: "⋯", on: { click: function () { moreMenu(e, past); } } }))));
    });
    if (!shown) add(list, h("p", { style: "padding:var(--s5);color:var(--ink-muted);text-align:center", text: "Nothing matches." }));
  }
  find.addEventListener("input", paint);
  paint();
  return box;
}

/* ---- 2 · event types --------------------------------------------------- */
function typesBlock() {
  var box = h("div", {});
  add(box, h("div", { style: "display:flex;gap:var(--s2);flex-wrap:wrap;margin-bottom:var(--s3)" },
    h("button", { class: "btn btn-primary", type: "button",
      on: { click: function () { newTypeFlow("", function () { render(); }); } } },
      h("span", { "aria-hidden": "true", text: "＋" }), " New Event Type")));
  /* THE WARNING PARAGRAPH IS GONE — his instruction, 19 Aug, and it named this
     one by name. It said the same thing the row's own select already says:
     "Not set — showing Craft Nights" is the selected option, on the control that
     fixes it, which is where a fact about a row belongs. A paragraph above the
     table repeating it for six rows was the sentence-under-a-control that
     ruling 12 strikes. */
  var list = h("div", { class: "ev-types" });
  add(box, list);
  function paint() {
    clear(list);
    S.types.forEach(function (t, idx) {
      var n = usedByCount(t.id), tt = typeTeam(t), set = typeTeamIsSet(t);
      var row = h("div", { class: cx("ev-trow", ownClass(tt || "other"), t.hidden && "is-hidden") });
      add(row, h("button", { class: "ev-drag", type: "button", "aria-label": "Move " + t.label + " up",
        on: { click: function () { if (idx > 0) { var x = S.types.splice(idx, 1)[0]; S.types.splice(idx - 1, 0, x); WRITE.saveTaxonomies(); paint(); } } } }, "↕"));
      add(row, h("span", { class: "ev-sw-hue", "aria-hidden": "true" }));
      var nm = h("input", { class: "nm", type: "text", value: t.label, "aria-label": "Name of " + t.label });
      nm.addEventListener("change", function () {
        t.label = nm.value.trim() || t.label;
        WRITE.saveTaxonomies();
        toast("Renamed. Events already using it keep their colour.");
        render();
      });
      add(row, nm);
      var team = h("select", { "aria-label": "Colour and owning team for " + t.label });
      /* NOT STORED IS ITS OWN OPTION, and it is selected when the record has no
         `team` — which is every type the server ships, because DEFAULT_TYPES in
         netlify/actions/events.mjs has never carried the field. Showing the
         GUESS as if it were the stored value is what made nine types read
         "Badger Supports" on one screen and paint their real hue on another. */
      add(team, h("option", { value: "", selected: set ? null : "",
        text: tt ? "Not set · " + teamLabel(tt) : "Not set · grey" }));
      DEMO.teams.forEach(function (id) {
        add(team, h("option", { value: id, selected: set && id === t.team ? "" : null, text: teamLabel(id) }));
      });
      team.addEventListener("change", function () { t.team = team.value; WRITE.saveTaxonomies(); render(); });
      add(row, team);
      add(row, h("span", { class: "used",
        text: (n === 0 ? "Not used yet" : n === 1 ? "1 event" : n + " events") + (t.hidden ? " · Hidden" : "") }));
      var acts = h("div", { class: "acts" });
      add(acts, h("button", { class: cx("btn", "btn-compact", t.hidden ? "btn-secondary" : "btn-quiet"), type: "button",
        text: t.hidden ? "Show Again" : "Hide",
        on: { click: function () {
          t.hidden = !t.hidden;
          WRITE.saveTaxonomies();
          if (t.hidden) toast("Hidden. Events already using it are untouched.");
          render();
        } } }));
      /* Delete only where the backend can actually delete. Anywhere else the
         word would be a lie: adminSaveEventTaxonomies refuses to drop an id an
         event still uses and says "Hide it instead of removing it." */
      if (n === 0) add(acts, h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Delete",
        on: { click: function () { WRITE.removeType(t.id); toast("Deleted."); render(); } } }));
      add(row, acts);
      add(list, row);
    });
    if (S.types.length >= 28) add(list, h("p", { class: "msg-warn",
      text: S.types.length + " of 30 used. Hide one you no longer need before adding more." }));
  }
  paint();
  return box;
}

/* ---- 3 · EVENT ROLES. Renamed from "Help You Can Ask For" on his
        instruction — "you can just call them Event Roles" — and you can add
        one, which the first build could not do. ------------------------- */
function rolesBlock() {
  var box = h("div", {});
  add(box, h("div", { style: "display:flex;gap:var(--s2);flex-wrap:wrap;margin-bottom:var(--s3)" },
    h("button", { class: "btn btn-primary", type: "button",
      on: { click: function () { newRoleFlow("", function () { render(); }); } } },
      h("span", { "aria-hidden": "true", text: "＋" }), " New Event Role")));
  var list = h("div", { class: "ev-types" });
  add(box, list);
  S.roles.forEach(function (r, idx) {
    var n = S.events.filter(function (e) { return (e.tags || []).indexOf(r.id) >= 0; }).length;
    var nm = h("input", { class: "nm", type: "text", value: r.label, "aria-label": "Name of " + r.label });
    nm.addEventListener("change", function () { r.label = nm.value.trim() || r.label; WRITE.saveTaxonomies(); render(); });
    var acts = h("div", { class: "acts" },
      h("button", { class: cx("btn", "btn-compact", r.hidden ? "btn-secondary" : "btn-quiet"), type: "button",
        text: r.hidden ? "Show Again" : "Hide",
        on: { click: function () {
          r.hidden = !r.hidden;
          WRITE.saveTaxonomies();
          if (r.hidden) toast("Hidden. Events already asking for it keep the label.");
          render();
        } } }));
    if (n === 0) add(acts, h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Delete",
      on: { click: function () { WRITE.removeRole(r.id); toast("Deleted."); render(); } } }));
    add(list, h("div", { class: cx("ev-trow", "own-other", r.hidden && "is-hidden") },
      h("button", { class: "ev-drag", type: "button", "aria-label": "Move " + r.label + " up",
        on: { click: function () { if (idx > 0) { var x = S.roles.splice(idx, 1)[0]; S.roles.splice(idx - 1, 0, x); WRITE.saveTaxonomies(); render(); } } } }, "↕"),
      nm,
      h("span", { class: "used", text: (n === 1 ? "1 event" : n + " events") + (r.hidden ? " · Hidden" : "") }),
      acts));
  });
  return box;
}

function newRoleFlow(seed, done) {
  var body = h("div", {});
  var nameI = h("input", { type: "text", value: seed || "", id: "ev-newrole-name" });
  add(body, section("Name", nameI, { for: "ev-newrole-name" }));
  var msg = h("div", {}); add(body, msg);
  function check() {
    clear(msg);
    var v = nameI.value.trim().toLowerCase();
    if (!v) return;
    var near = S.roles.filter(function (r) { return r.label.toLowerCase().indexOf(v) >= 0 || v.indexOf(r.label.toLowerCase()) >= 0; });
    if (near.length) add(msg, h("p", { class: "msg-warn",
      text: "There is already a role called " + near.map(function (r) { return r.label; }).join(" and ") + "." }));
  }
  nameI.addEventListener("input", check);
  var create = h("button", { class: "btn btn-primary", type: "button", text: "Create and Use It",
    on: { click: function () {
      var label = nameI.value.trim();
      clear(msg);
      if (!label) { add(msg, h("p", { class: "msg-error", role: "alert", text: "Unable to Create. Give the role a name." })); return; }
      if (S.roles.length >= 30) {
        add(msg, h("p", { class: "msg-error", role: "alert",
          text: "Unable to Create. There are already 30 event roles. Hide one you no longer use first." }));
        return;
      }
      var id = label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40) || ("r" + S.roles.length);
      var rec = { id: id, label: label, hidden: false };
      WRITE.addRole(rec);
      toast("“" + label + "” added.");
      if (WIZ) drawWizard(); else DLG.close();
      done(rec);
    } } });
  var cancel = h("button", { class: "btn btn-quiet", type: "button", text: "Cancel",
    on: { click: function () { if (WIZ) drawWizard(); else DLG.close(); } } });
  dialog("New event role", body, [cancel, create], null, { wide: true, roomy: true });
}

/* ---- 4 · weekly meetings, as records ---------------------------------- */
/* ---- 2 · weekly meetings -------------------------------------------------
   ADDING ONE WAS MISSING ENTIRELY — his note, 19 Aug: "There's also no option to
   add recurring events, or weekly events?" He was right twice over. This block
   could only edit the meetings that already existed, and there was nowhere on
   the whole screen that said the wizard can repeat an event. Both are here now,
   and they are two different things kept apart on purpose:

     A WEEKLY MEETING is a standing arrangement — this team meets Tuesdays at
     five in the SAC Caucus Room. One record, no dates, shown in its own view.

     A REPEATING EVENT is a run of real events made at once. The wizard's When
     step already builds them (every N weeks or months, on chosen weekdays,
     ending on a date or after a count) and each one is a separate record you can
     move or cancel on its own. It was reachable only by starting Add Event and
     opening a fold, so nobody browsing this screen knew it existed.
   ------------------------------------------------------------------------- */
function weeklyBlock() {
  var box = h("div", {});
  add(box, h("div", { class: "confirm-actions" },
    h("button", { class: "btn btn-primary btn-compact", type: "button", "data-key": "events:act:addweekly",
      on: { click: function () { editWeekly(null); } } },
      h("span", { "aria-hidden": "true", text: "＋" }), " New Weekly Meeting"),
    h("button", { class: "btn btn-secondary btn-compact", type: "button", "data-key": "events:act:addrepeat",
      on: { click: function () { openWizard(null, { repeat: true }); } } },
      h("span", { "aria-hidden": "true", text: "＋" }), " New Repeating Event")));
  var list = h("div", { class: "ev-types" });
  add(box, list);
  S.weekly.forEach(function (w) {
    var a = t12(w.start), b = t12(w.end);
    add(list, h("div", { class: cx("ev-trow", ownClass(w.team)) },
      h("span", { class: "ev-sw-hue", "aria-hidden": "true" }),
      h("span", { style: "font-weight:var(--fw-medium);min-width:170px", text: w.dir }),
      h("span", { class: "used", text: w.day + "s, " + (a ? a.h + " " + a.ap : "") + (b ? " to " + b.h + " " + b.ap : "") }),
      h("span", { class: "used", text: w.where }),
      h("span", { class: "used", text: personName(w.lead) ? ("Lead: " + personName(w.lead) + (w.leadConfirmed ? "" : " · not confirmed")) : "No lead set" }),
      h("div", { class: "acts" },
        h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "Lead Contact",
          on: { click: function () { editLead(w); } } }),
        h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Edit",
          on: { click: function () { editWeekly(w); } } }))));
  });
  if (!S.weekly.length) add(list, h("p", { class: "muted", text: "No weekly meetings yet." }));
  return box;
}

/* ADD OR EDIT ONE. Same dialog for both — a new meeting is an empty one, which
   is the rule the event wizard already follows. Every field on the record and
   nothing that is not on it. */
function editWeekly(existing) {
  var w = existing ? JSON.parse(JSON.stringify(existing))
    : { id: "", team: AREA_TEAM[S.myArea] || "other", dir: "", day: "Monday",
        start: "", end: "", where: "", lead: "", leadConfirmed: false, agendas: "" };
  var box = h("div", {});
  var msg = h("div", {});

  var dirI = h("input", { type: "text", value: w.dir || "" });
  dirI.addEventListener("input", function () { w.dir = dirI.value; });
  add(box, frow("Team name", dirI));

  var teamS = h("select", {});
  DEMO.teams.forEach(function (id) {
    add(teamS, h("option", { value: id, selected: id === w.team ? "" : null, text: teamLabel(id) }));
  });
  teamS.addEventListener("change", function () { w.team = teamS.value; });
  add(box, frow("Colour", teamS));

  var dayS = h("select", {});
  DOW_FULL.forEach(function (d) {
    add(dayS, h("option", { value: d, selected: d === w.day ? "" : null, text: d }));
  });
  dayS.addEventListener("change", function () { w.day = dayS.value; });
  add(box, frow("Day", dayS));

  var st = h("input", { type: "time", value: w.start || "" });
  st.addEventListener("input", function () { w.start = st.value; });
  add(box, frow("Starts", st));
  var en = h("input", { type: "time", value: w.end || "" });
  en.addEventListener("input", function () { w.end = en.value; });
  add(box, frow("Ends", en));

  var wh = h("input", { type: "text", value: w.where || "" });
  wh.addEventListener("input", function () { w.where = wh.value; });
  add(box, frow("Where", wh));

  var leadS = h("select", {});
  add(leadS, h("option", { value: "", selected: w.lead ? null : "", text: "Not set" }));
  DEMO.people.forEach(function (pp) {
    add(leadS, h("option", { value: pp.email, selected: pp.email === w.lead ? "" : null, text: pp.name }));
  });
  leadS.addEventListener("change", function () { w.lead = leadS.value; w.leadConfirmed = !!leadS.value; });
  add(box, frow("Lead contact", leadS));
  add(box, msg);

  var save = h("button", { class: "btn btn-primary", type: "button", text: existing ? "Save" : "Create",
    on: { click: function () {
      clear(msg);
      if (!String(w.dir || "").trim()) {
        add(msg, h("p", { class: "msg-error", role: "alert", text: "Unable to Save. Give the meeting a team name." }));
        return;
      }
      if (!String(w.where || "").trim()) {
        add(msg, h("p", { class: "msg-error", role: "alert", text: "Unable to Save. Say where it meets." }));
        return;
      }
      if (!w.id) w.id = "wk" + Math.random().toString(36).slice(2, 8);
      WRITE.saveWeekly(w);
      DLG.close();
      toast(existing ? "Saved." : "Weekly meeting created.");
      render();
    } } });
  dialog(existing ? "Edit " + (w.dir || "weekly meeting") : "New weekly meeting",
    box, [save, closeBtn("Cancel")], null, { roomy: true });
}

/* ==========================================================================
   component: BulkAdd — THE REAL WORKFLOW, 18 Aug 2026

   His note: "The Bulk Add workflow is incomplete. Download Workbook does not
   work. Download CSV does not work. Upload a Corrected File is still an example
   rather than a real workflow... Make the flow from download → edit → upload →
   validation → import clear. Validation problems must be understandable and
   actionable, not technical dumps."

   ALL THREE WERE TRUE AND ALL THREE HAD THE SAME CAUSE: the block shipped four
   buttons and one handler. Download The Workbook and Download A CSV Instead had
   no `on:` at all — they were labels — and Upload A Corrected File opened a
   dialog of six hardcoded rows about pumpkin painting.

   WHAT IT IS NOW. Five numbered steps on one card, and every one of them does
   the thing it says:
     1  Download   real bytes, from adminEventsCsv, as .xlsx or .csv
     2  Edit       the one rule that matters, stated once
     3  Upload     a real file input; .xlsx is read in the browser, because the
                   address behind a hyperlink only exists inside the workbook
     4  Check      adminImportEvents with apply:false — the server's own answer
     5  Import     the same call with apply:true, and the version it wrote

   THE STEP YOU ARE ON IS THE ONLY ONE THAT IS OPEN, so the card is never a wall
   of five panels; the ones behind you are ticked and the ones ahead are quiet.

   WHY THE REMOVALS BLOCK IS AS LOUD AS IT IS. This file is a WHOLE-LIST REPLACE
   on the server — csvToEvents merges rows over the current list and anything the
   file leaves out is gone (netlify/actions/events.mjs). On a card called Bulk
   Add, somebody will upload a file of four new rows and expect four new events.
   Saying so quietly is not enough, so a file that removes anything cannot be
   imported until that box is ticked on purpose.
   ========================================================================== */
var BULK = { step: 1, csv: null, name: "", res: null, busy: false, msg: "", bad: false, agreed: false };

function bulkCard() {
  if (!isSuper()) {
    /* GATED, NOT HIDDEN. Every action behind it is tier "admin" on the server
       except adminImportEvents, which is super — so a director who comes
       looking is told where it went rather than finding an empty card. */
    return h("p", { class: "msg-warn",
      text: "Adding or changing many events at once with a spreadsheet is held with super admins. Ask one of them." });
  }
  var box = h("div", { class: "ev-bulk" });

  function paint() { clear(box); build(); }
  function say(t, bad) { BULK.msg = t || ""; BULK.bad = !!bad; paint(); }

  /* ---- one step ------------------------------------------------------- */
  function step(n, title, sub, bodyFn) {
    var state = BULK.step === n ? "now" : BULK.step > n ? "done" : "ahead";
    var d = h("div", { class: "ev-step is-" + state });
    add(d, h("div", { class: "ev-step-hd" },
      h("span", { class: "num", "aria-hidden": "true", text: state === "done" ? "✓" : String(n) }),
      h("div", { class: "gr" },
        h("p", { class: "t", text: title }),
        sub ? h("p", { class: "s", text: sub }) : null),
      state === "done" ? h("button", { class: "btn btn-quiet btn-compact", type: "button", text: "Change",
        on: { click: function () { BULK.step = n; paint(); } } }) : null));
    if (state === "now") add(d, h("div", { class: "ev-step-bd" }, bodyFn()));
    return d;
  }

  function build() {
    /* ---- 1 · DOWNLOAD -------------------------------------------------
       NO SENTENCE UNDER A CONTROL. His instruction, 19 Aug, and the site's own
       ruling 12 — "strike every sentence under a control in Admin". Everything
       the note used to say is now on the workbook's own How To Fill This In
       sheet, where somebody editing the file can actually read it. The Edit step
       went with it: a whole step whose only content was instructions is a step
       that exists to be read, not done. Five steps became four. -------------- */
    add(box, step(1, "Download", null,
      function () {
        var wrap = h("div", { class: "confirm-actions" });
        add(wrap, h("button", { class: "btn btn-primary btn-compact", type: "button", "data-key": "events:bulk:dl-xlsx",
          text: BULK.busy ? "Preparing…" : "Download The Workbook",
          disabled: BULK.busy ? "" : null,
          on: { click: function () { download("xlsx"); } } }));
        add(wrap, h("button", { class: "btn btn-secondary btn-compact", type: "button", "data-key": "events:bulk:dl-csv",
          text: "Download A CSV Instead",
          disabled: BULK.busy ? "" : null,
          on: { click: function () { download("csv"); } } }));
        add(wrap, h("button", { class: "btn btn-quiet btn-compact", type: "button",
          text: "Skip To Upload",
          on: { click: function () { BULK.step = 2; paint(); } } }));
        return wrap;
      }));

    /* ---- 2 · UPLOAD ---------------------------------------------------- */
    add(box, step(2, "Upload",
      BULK.name ? BULK.name : null,
      function () {
        var wrap = h("div", {});
        var input = h("input", { type: "file", id: "ev-bulk-file", class: "ev-file-in",
          accept: ".xlsx,.csv,text/csv" });
        input.addEventListener("change", function () {
          var f = input.files && input.files[0];
          if (f) read(f);
        });
        var drop = h("label", { class: "ev-drop", for: "ev-bulk-file" },
          h("span", { class: "ico", "aria-hidden": "true", text: "⭳" }),
          h("span", { class: "t", text: BULK.busy ? "Reading…" : "Choose a file, or drop one here" }),
          h("span", { class: "s", text: ".xlsx or .csv" }));
        /* A DROP TARGET THAT ACTUALLY TAKES A DROP. A label that only opens the
           picker, dressed as a drop zone, is a lie somebody finds out by
           dragging a file onto it and watching nothing happen. */
        drop.addEventListener("dragover", function (ev) { ev.preventDefault(); drop.classList.add("is-over"); });
        drop.addEventListener("dragleave", function () { drop.classList.remove("is-over"); });
        drop.addEventListener("drop", function (ev) {
          ev.preventDefault(); drop.classList.remove("is-over");
          var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
          if (f) read(f);
        });
        add(wrap, input); add(wrap, drop);
        return wrap;
      }));

    /* ---- 3 · CHECK ----------------------------------------------------- */
    add(box, step(3, "Verification", null, function () { return reviewBlock(); }));

    /* ---- 4 · IMPORT ---------------------------------------------------- */
    add(box, step(4, "Import", null, function () { return h("div", {}); }));

    if (BULK.msg) add(box, h("p", { class: BULK.bad ? "msg-error" : "msg-ok",
      role: BULK.bad ? "alert" : null, text: BULK.msg }));

    add(box, versionsFold());
  }

  /* ---- the download, and it produces real bytes ------------------------ */
  function download(kind) {
    BULK.busy = true; say("Preparing the file…");
    WRITE.fileCsv().then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) { say((r && r.error) || "Unable to build the file. Try again.", true); return; }
      if (kind === "csv") {
        saveBlob("badger-supports-events.csv", r.csv, "text/csv");
        say(r.rows + (r.rows === 1 ? " row downloaded." : " rows downloaded."));
        return;
      }
      /* THE WORKBOOK, or an honest fallback. A browser that cannot build one
         gets told to take the CSV rather than a button that quietly does
         nothing — which is the defect this whole card exists to close. */
      WRITE.fileWorkbook(r).then(function (bytes) {
        if (!bytes) { say("Unable to build the workbook here. Download the CSV instead — it has the same rows.", true); return; }
        saveBlob("badger-supports-events.xlsx", bytes,
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        say(r.rows + (r.rows === 1 ? " row downloaded." : " rows downloaded."));
      }, function () {
        say("Unable to build the workbook here. Download the CSV instead — it has the same rows.", true);
      });
    });
  }

  function saveBlob(name, data, mime) {
    var blob = new Blob([data], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ---- the upload ------------------------------------------------------ */
  function read(f) {
    BULK.busy = true; BULK.name = f.name || ""; say("Reading " + BULK.name + "…");
    WRITE.fileRead(f).then(function (csv) {
      BULK.csv = csv; BULK.agreed = false;
      say("Checking the rows…");
      return WRITE.fileCheck(csv);
    }).then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) {
        BULK.csv = null; BULK.res = null; BULK.step = 2;
        /* THE SERVER'S REFUSAL, VERBATIM AND NOTHING ELSE. Every one of them is
           already written as a sentence a person can act on — "Unable to Read
           Row 12. Give the row a date in the Date column." — by
           netlify/lib/evvalid.mjs. Wrapping it in "Import failed (400):" is how
           a readable sentence becomes a technical dump. */
        say((r && r.error) || "Unable to read that file.", true);
        return;
      }
      BULK.res = r.preview; BULK.step = 3; say("");
    }, function (err) {
      BULK.busy = false; BULK.csv = null; BULK.step = 2;
      say(String((err && err.message) || err) ||
        "Unable to read that workbook. Save it as .xlsx from Excel, or upload a CSV.", true);
    });
  }

  /* ---- step 4's body: what the file will actually do ------------------- */
  function reviewBlock() {
    var pv = BULK.res, wrap = h("div", {});
    if (!pv) { add(wrap, h("p", { class: "msg-warn", text: "Nothing has been uploaded yet." })); return wrap; }

    var nAdd = pv.added.length, nCh = pv.changed.length, nRm = pv.removed.length;
    if (!nAdd && !nCh && !nRm) {
      add(wrap, h("p", { class: "msg-ok", text: "No Changes Detected." }));
      add(wrap, h("div", { class: "ev-step-acts" },
        h("button", { class: "btn btn-secondary", type: "button", text: "Upload A Different File",
          on: { click: function () { BULK.csv = null; BULK.res = null; BULK.step = 2; paint(); } } })));
      return wrap;
    }

    /* THE THREE COUNTS AS THREE THINGS, not one sentence to parse. */
    var tot = h("div", { class: "ev-bulk-tot" });
    [["add", nAdd, "will be added"], ["ch", nCh, "will be changed"], ["rm", nRm, "will be removed"]]
      .forEach(function (o) {
        add(tot, h("div", { class: cx("ev-tot", "tot-" + o[0], !o[1] && "is-zero") },
          h("span", { class: "n", text: String(o[1]) }),
          h("span", { class: "l", text: o[2] })));
      });
    add(wrap, tot);

    function namesFold(label, cls, names, fmt) {
      if (!names.length) return null;
      var d = h("details", { class: cx("ev-bfold", cls), open: cls === "rm" ? "" : null },
        h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
          h("span", { text: names.length + " " + label })));
      var ul = h("ul", { class: "ev-blist" });
      names.slice(0, 200).forEach(function (x) { add(ul, h("li", { text: fmt ? fmt(x) : String(x) })); });
      if (names.length > 200) add(ul, h("li", { class: "more", text: (names.length - 200) + " more not listed." }));
      add(d, ul);
      return d;
    }
    add(wrap, namesFold("added", "add", pv.added));
    add(wrap, namesFold("changed", "ch", pv.changed, function (c) {
      return c.name + " — " + c.fields.map(colWord).join(", ");
    }));
    add(wrap, namesFold("removed", "rm", pv.removed));

    /* WHAT THE FILE INVENTS. The import creates a type or a role the file names
       rather than refusing the row — his ruling, 19 Aug — so the check step has
       to name them, or a misspelling becomes a permanent taxonomy entry nobody
       saw arrive. Green, because creating one is the point, not a warning. */
    if ((pv.newTypes && pv.newTypes.length) || (pv.newTags && pv.newTags.length)) {
      var made = [];
      if (pv.newTypes && pv.newTypes.length) {
        made.push((pv.newTypes.length === 1 ? "1 new event type" : pv.newTypes.length + " new event types") +
          ": " + pv.newTypes.join(", "));
      }
      if (pv.newTags && pv.newTags.length) {
        made.push((pv.newTags.length === 1 ? "1 new event role" : pv.newTags.length + " new event roles") +
          ": " + pv.newTags.join(", "));
      }
      add(wrap, h("p", { class: "msg-ok", text: "Also creating " + made.join(" · ") + "." }));
    }

    /* ---- the things that are worth saying but do not stop the import ---- */
    if (pv.unknownColumns && pv.unknownColumns.length) {
      add(wrap, h("p", { class: "msg-warn",
        text: "Columns ignored: " + pv.unknownColumns.join(", ") + "." }));
    }
    if (pv.contactsNotFound && pv.contactsNotFound.length) {
      add(wrap, h("p", { class: "msg-warn",
        text: "Contact not on the roster, row " +
          pv.contactsNotFound.map(function (c) { return c.row; }).slice(0, 8).join(", ") +
          ". Kept as typed." }));
    }

    /* ---- REMOVAL IS A DECISION, NOT A LINE OF TEXT ---------------------- */
    if (nRm) {
      var ck = h("input", { type: "checkbox", id: "ev-bulk-agree", checked: BULK.agreed ? "" : null });
      ck.addEventListener("change", function () { BULK.agreed = ck.checked; paint(); });
      add(wrap, h("div", { class: "ev-danger" },
        h("p", { class: "t", text: nRm === 1 ? "One event is not in this file and will be deleted."
          : nRm + " events are not in this file and will be deleted." }),
        /* THE CONSEQUENCE STAYS AND THE EXPLANATION GOES. Ruling 12 strikes a
           sentence that explains a CONTROL; this one states what pressing the
           button will destroy, which is the one thing a tick box cannot say on
           its own. Cut from three sentences to the fact. */
        h("p", { class: "s", text: "This file replaces the whole list." }),
        h("label", { class: "ev-agree", for: "ev-bulk-agree" }, ck,
          h("span", { text: "I mean to remove " + (nRm === 1 ? "that event" : "those " + nRm + " events") + "." }))));
    }

    var go = h("button", { class: "btn btn-primary ev-primary", type: "button",
      text: BULK.busy ? "Importing…" : "Import " + (nAdd + nCh + nRm) + " " + ((nAdd + nCh + nRm) === 1 ? "change" : "changes"),
      disabled: (BULK.busy || (nRm && !BULK.agreed)) ? "" : null,
      on: { click: apply } });
    add(wrap, h("div", { class: "ev-step-acts" }, go,
      h("button", { class: "btn btn-quiet", type: "button", text: "Cancel",
        on: { click: function () { BULK.csv = null; BULK.res = null; BULK.name = ""; BULK.step = 1; say("Nothing was imported."); } } })));
    return wrap;
  }

  function apply() {
    BULK.busy = true; say("Importing…");
    WRITE.fileApply(BULK.csv).then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) { say((r && r.error) || "Unable to import. Nothing was changed.", true); return; }
      BULK.csv = null; BULK.res = null; BULK.name = ""; BULK.agreed = false; BULK.step = 4;
      say("Imported. Saved as version " + (r.version == null ? "—" : r.version) + ", which you can roll back to below.");
      render();
    });
  }

  /* ---- version history, folded, at the foot ---------------------------- */
  function versionsFold() {
    var d = h("details", { class: "ev-bfold vers" },
      h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
        h("span", { text: "Earlier versions" })));
    var body = h("div", { class: "ev-vers" },
      h("p", { class: "muted", text: "Loading…" }));
    add(d, body);
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-loaded")) return;
      d.setAttribute("data-loaded", "1");
      WRITE.fileVersions().then(function (r) {
        clear(body);
        var vs = (r && r.ok && r.versions) || [];
        if (!vs.length) { add(body, h("p", { class: "muted", text: "No imports yet." })); return; }
        vs.forEach(function (v, i) {
          add(body, h("div", { class: cx("ev-vrow", i === 0 && "is-now") },
            h("div", { class: "gr" },
              h("p", { class: "t", text: "Version " + v.v + (i === 0 ? " · current" : "") }),
              h("p", { class: "s", text: [fmtWhen(v.at), v.source, v.summary].filter(Boolean).join(" · ") })),
            i === 0 ? null : h("button", { class: "btn btn-secondary btn-compact", type: "button", text: "Restore",
              on: { click: function () { restore(v.v); } } })));
        });
      });
    });
    return d;
  }

  function restore(v) {
    WRITE.fileRollback(v, false).then(function (r) {
      if (!r || !r.ok) { say((r && r.error) || "Unable to read that version.", true); return; }
      var pv = r.preview, body = h("div", {});
      add(body, h("p", { text: "Going back to version " + v + " would restore " + pv.added.length +
        ", revert " + pv.changed.length + " and remove " + pv.removed.length + "." }));
      dialog("Restore version " + v + "?", body, [
        h("button", { class: "btn btn-primary", type: "button", text: "Restore Version " + v,
          on: { click: function () {
            DLG.close();
            WRITE.fileRollback(v, true).then(function (r2) {
              if (!r2 || !r2.ok) { say((r2 && r2.error) || "Unable to restore.", true); return; }
              say("Restored version " + v + "."); render();
            });
          } } }),
        closeBtn("Cancel")]);
    });
  }

  build();
  return box;
}

/* A COLUMN NAME A PERSON RECOGNISES. The diff comes back keyed by the record's
   own field names — `whoFor`, `signupUrl`, `imagealt` — and printing those is
   the technical dump he asked me to stop printing. */
var COL_WORD = {
  name: "name", type: "event type", date: "date", endDate: "end date",
  start: "start time", end: "end time", location: "where", whoFor: "who it is for",
  contact: "primary contact", signupUrl: "sign-up link", tags: "event roles",
  duties: "duties", description: "description", imagealt: "photo description",
  status: "whether members can see it", scope: "who it is shown to", highlight: "highlight"
};
function colWord(c) { return COL_WORD[c] || String(c); }
function fmtWhen(iso) {
  var p = ymd(String(iso || "").slice(0, 10));
  if (!p) return "";
  return DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] + " " + p.y;
}

/* ==========================================================================
   render — the page
   ========================================================================== */
function go(screen) { S.screen = screen; render(); }
/* the preview's explanation panel. A no-op wherever it does not exist, which
   is everywhere except the preview — and it is a FUNCTION rather than a bare
   `typeof` guard at each call site, because one of those call sites was missed
   and the ported page threw on its first admin render. */
function notes() { if (typeof paintNotes === "function") paintNotes(); }

function render() {
  clear(ROOT);
  /* .ev-page IS THE PAGE'S LAYOUT AND THE ADMIN PANE IS NOT A PAGE. It carries
     the reading measure and the section rhythm, which fought .adm-main's own
     padding and left the pane indented differently from every other admin
     screen. Set per branch, not once at the top — the footer's admin() already
     hands back an unclassed node and this line was putting the class back on.
     Found by the rig, not by looking at it. */
  ROOT.className = (S.screen === "types" || S.screen === "section") ? "" : "ev-page";
  if (S.screen === "section" && typeof admSection === "function") { admSection(ROOT); notes(); return; }
  if (S.screen === "types") {
    /* THE PREVIEW DRAWS THE ADMIN SHELL AROUND IT; the live site's adminHead()
       draws the same one. admShell() is preview-only and lives in the harness —
       a no-op guard, like notes(), so the ported file never looks for it. */
    if (typeof admShell === "function") { admShell(ROOT, adminScreen()); notes(); return; }
    add(ROOT, adminScreen()); notes(); return;
  }

  add(ROOT, h("div", { class: "ev-head" },
    h("h1", { text: "Events", "data-edit": "events:title" }),
    h("p", { text: "Upcoming events and the Badger Supports calendar. Central Time Zone.",
      "data-edit": "events:intro" })));
  add(ROOT, toolbar());
  if (S.chip === "weekly") {
    /* ITS OWN VIEW — his ruling, 18 Aug. Not a band on the list: a destination
       reached by the red chip beside Past Events. The list, the rail and the
       foot group are all absent here, because none of them is about weekly
       meetings. */
    add(ROOT, weeklySection());
  } else if (S.view === "list") {
    add(ROOT, listView());
    add(ROOT, foot());
  } else {
    add(ROOT, monthView());
  }
  notes();
}

/* ---------------------------------------------------------------- routes --- */
function page(which) {
  var d = D();
  /* RESET THE SCREEN, not just the chip. Without this, arriving at #/events
     straight from #/admin/events left S.screen on "types" and render() took
     the admin branch — the events page drew Event Settings. Only reachable in
     one navigation order, which is why it took running the ported file to
     find it. */
  S.screen = "list";
  S.chip = which === "past" ? "past" : which === "weekly" ? "weekly" : "all";
  S.view = "list";
  if (H().markEventsSeen) H().markEventsSeen();
  var host = d.h("div", { class: "ev-page", data: { slot: "events" } });
  ROOT = host;
  var wrap = d.h("div", { class: "flow" }, host);
  reload();
  return wrap;
}

BSI.pages = BSI.pages || {};
BSI.pages.events = {
  list:   function () { return page("all"); },
  past:   function () { return page("past"); },
  weekly: function () { return page("weekly"); },
  /* #/events/<id> is a real address — a bookmark, a link in a message, the
     thing Copy Link produces — and it opens the sheet over the list rather
     than being a second, differently-shaped page. */
  one: function (ctx) {
    var wrap = page("all");
    var id = ctx && ctx.params ? ctx.params.id : "";
    reload().then(function () {
      var e = S.events.filter(function (x) { return x.id === id; })[0];
      if (!e) { C().toast("Event Not Found."); return; }
      openDetails(e);
    });
    return wrap;
  },
  /* the admin pane at #/admin/events, and the two hooks app.js still calls */
  /* FIVE PANES, ONE RENDERER. app.js dispatches #/admin/events,
     #/admin/eventweekly, #/admin/eventtypes, #/admin/eventroles and
     #/admin/eventsfile here with the card id; the shell, the crumb and the side
     cards are already drawn by adminHead() and this returns the pane's ONE
     .card, which admShellFill() moves into .adm-main.
     NO .ev-page CLASS ON THIS NODE — it carries page-level layout (the reading
     measure, the section rhythm) that fought .adm-main's own padding and left
     the pane sitting at a different indent from every other admin screen. */
  admin: function (card) {
    var d = D();
    S.screen = "types";
    S.card = card || "events";
    var host = d.h("div", {});
    ROOT = host;
    reload();
    return host;
  },
  openEdit: openWizard,
  openDetails: openDetails
};

})(typeof window !== "undefined" ? window : globalThis);
