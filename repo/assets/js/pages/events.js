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

/* THE EDIT LAYER, REACHED FROM A PAGE MODULE. 28 August 2026.
   Named `edt` deliberately: repo/scripts/scan_app_strings.mjs matches on the callee's NAME, so
   calls written this way land in the copy sheet with no change to the scanner. The fallback
   returns the built-in, so this file still works if it is ever loaded without the host — which is
   how the standalone preview loads it. */
function edt(key, text) {
  var t = H().text;
  return typeof t === "function" ? asText(t(key, text)) : text;
}
/* A SAVED OVERRIDE COMES BACK AS THE EDITOR WROTE IT — innerHTML, so a trailing space is "&nbsp;" and
   an ampersand is "&amp;" — and every sink in this file is textContent or an attribute, which prints
   an entity literally. Found 4 October 2026 by the AD4OCT-2 proof: "Any questions? " edited in its
   pop-up came back after a reload as "Any questions?&nbsp;". Decoded here, where the words become
   text; a textarea parses entities and never tags, and it is never attached to the page. */
var ENT_BOX = null;
function asText(s) {
  s = String(s == null ? "" : s);
  if (s.indexOf("&") < 0) return s;
  ENT_BOX = ENT_BOX || document.createElement("textarea");
  ENT_BOX.innerHTML = s;
  return ENT_BOX.value;
}

/* A SENTENCE THE SERVER ALSO SENDS. API-15, 16 September 2026 — the twin of fmt() in
   repo/assets/js/app.js, restated here because this file cannot import from it, exactly as
   edt() above is restated. It carries a key for the copy export and takes NO runtime override:
   these words are returned by the backend, so an override applied in the browser would change
   what this page says and nothing a director sees in production. That is fmt()'s whole contract
   and it is why these four sentences may not go through edt(). */
function fmt(key, tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
    return (vars && vars[k] != null) ? String(vars[k]) : m;
  });
}

/* A sentence with a value in it. The whole sentence is one editable template with a named
   placeholder, so a rewrite can move the name or drop it — which is the point of edf() over
   concatenation, and the reason gates/placeholders.mjs can check a rewrite before it ships. */
function edf(key, tpl, vars) {
  var f = H().fmt;
  if (typeof f === "function") return asText(f(key, tpl, vars));
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
    return (vars && vars[k] != null) ? String(vars[k]) : m;
  });
}

/* DATA-006 — ONE PRESS, ONE ROW. A key is minted when the wizard opens and travels with
   every event it creates, so a submit that is repeated writes once. The minting itself has
   one home (newRequestKey in app.js, beside the predicate the router reads); this reaches it
   through the bridge and answers "" when there is no host, which is exactly how this page
   behaved before the key existed. */
function newKey() {
  var f = H().requestKey;
  return typeof f === "function" ? f() : "";
}

/* C-5 — A REPEATING EVENT IS ONE SERIES (audit proposal C-5, approved 13 November 2026).
   A repeat run stamps every event it creates with one id (`series`) and the run's last
   date (`seriesUntil`), minted here at commit in the request keys' shape — `sr` and then
   small letters and digits, which is the shape netlify/lib/evvalid.mjs checks at the
   store. The events carrying one id are the series; there is no other record of it.
   Membership is made by that run and by nothing else: the server takes the pair only on
   a brand-new event, so a later save of any shape leaves an event in the series it was
   created in. */
function mintSeriesId() {
  return "sr" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}
/* The members of a series, in date order, out of the events this page already holds. */
function seriesMembers(id) {
  if (!id) return [];
  return S.events.filter(function (e) { return e.series === id; })
    .slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
}
/* "24 Apr 2027" for a stored date, or "" when it is not one. */
function seriesDayWords(iso) {
  var p = ymd(iso);
  return p ? p.d + " " + MONTH[p.mo - 1].slice(0, 3) + " " + p.y : "";
}

/* ---------------------------------------------------------------- payload --
   S is what the `events` action returned, plus the two view flags the page
   keeps for itself. `reload()` refetches and repaints; every WRITE method ends
   by calling it, so the screen always shows what the server actually stored
   rather than what the client hoped it would.                               */
var S = {
  view: "list", chip: "all", mview: "cal", weekends: null, agPast: false, admPast: false,
  cur: "", now: "", role: "member", myArea: "",
  events: [], types: [], roles: [], weekly: [], nope: [],
  layers: { events: true, weekly: false },
  openMonths: {}, find: "",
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
/* THE CALENDAR FILE. app.js owns the .ics — it is built from the instants the
   SERVER computed, which is the only way an event either side of a daylight-saving
   change lands on the right hour — and publishes it on the bridge as
   addToCalendar. Both buttons on this page used to call toast() and nothing else,
   so the screen said "Calendar file downloaded." and no file was ever written.
   The toast now happens only after the download has been asked for, and a bridge
   without the function says so instead of lying quietly. */
function addToCalendar(e) {
  var f = H().addToCalendar;
  if (typeof f !== "function") { toast(edt("ev:toast:cal-failed", "Unable to Download the Calendar File.")); return; }
  f(e);
  toast(edt("ev:toast:cal-downloaded", "Calendar file downloaded."));
}
function applyLoad(res, dir) {
    if (!res || !res.ok) { S.error = true; render(); return; }
    S.error = false;
    S._dir = dir || S._dir || null;
    S.events = res.events || [];
    S.types = res.types || [];
    S.roles = res.tags || [];
    S.rooms = res.rooms || [];           /* saved rooms (EV-14) — a director's payload only */
    /* THE EVENTS SETTINGS (EV-13) — only what a super admin changed; evSet() gives the default for the rest. The
       choices come with a director's payload only, for the settings screen. */
    S.settings = res.settings || {};
    S.settingChoices = res.settingChoices || null;
    applySettings();
    S.weekly = res.weekly || [];          /* the new record type */
    /* EVW-3 — who is on each peer support group, and every typed slot that reached no group.
       Absent for a member, which is deliberate: the payload does not carry the key at all. */
    S.psgStaff = res.psgStaff || {};
    S.psgUnresolved = res.psgUnresolved || [];
    /* AD4OCT-5 — a peer support group's lead contact comes from Wellness & Support; asked for
       once per load; the two reads it makes are ones every signed-in member may make. */
    if ((res.weekly || []).some(function (w) { return w.kind === "psg"; }) && H().psgContacts) {
      H().psgContacts(dir).then(function (m) { S.psgLead = m || {}; render(); }, function () { S.psgLead = {}; render(); });
    }
    /* PSG-2 — the whole group behind each block, for the pop-up below. Read
       once per load like the lead contact above; nothing repaints on it,
       because only the pop-up reads it, at the moment it opens. */
    if ((res.weekly || []).some(function (w) { return w.kind === "psg"; }) && H().psgDetail) {
      H().psgDetail(dir).then(function (m) { S.psgDetail = m || {}; }, function () { S.psgDetail = {}; });
    }
    /* AD2-3 — a weekly card's Open Agenda falls back to the site's saved Agendas link, which is in the link registry, and
       nothing had fetched that on a cold arrival here. Asked for once per load, and only while it is missing. */
    if (S.weekly.length && H().linksReady && !(H().linkUrl && H().linkUrl("agenda"))) {
      H().linksReady().then(function () { render(); }, function () {});
    }
    S.teams = res.teams || [];
    S.nope = res.notInterested || [];
    S.notInterestedCounts = res.notInterestedCounts || null;
    S.now = res.now || new Date().toISOString();
    S.people = (dir && dir.people) || [];
    S.role = H().isSuper && H().isSuper() ? "super" : (H().isAdmin && H().isAdmin() ? "director" : "member");
    S.myArea = (H().myArea && H().myArea()) || "";
    if (!S.cur) S.cur = S.now.slice(0, 7);
    render();
}
/* WF265-20 — A WRITE'S OWN REPLY IS A LOAD. The save actions answer with the full events
   payload, so a write helper may hand that reply straight here: no events re-read, and the
   directory — which a save does not change — is re-read only when this page has not loaded
   it yet (S._dir, kept from the last full load). reload() with no argument is the full
   two-read load it always was, for first load and genuine external changes. */
function reload(given) {
  if (given && given.ok) {
    if (S._dir) { applyLoad(given, S._dir); return Promise.resolve(); }
    return api("directory", {}).then(function (dir) { applyLoad(given, dir); },
      function () { applyLoad(given, null); });
  }
  return Promise.all([api("events", {}), api("directory", {})]).then(function (r) {
    applyLoad(r[0], r[1]);
  }, function () { S.error = true; render(); });
}
/* show, when given, puts the refusal where the caller's reader is looking (the wizard's own form) instead of a toast. */
function said(r, show) {
  if (r && r.ok) return true;
  var why = (r && r.error) || edt("ev:said:unable-to-save-try-again", "Unable to Save. Try again.");
  if (show) show(why); else C().toast(why);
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
  var x = d.h("button", { class: "ev-x", type: "button", aria: { label: edt("ev:ensure-dialog:close", "Close") }, text: "\u2715" });
  x.addEventListener("click", function () { requestDialogClose(); });
  DLG = d.h("dialog", { class: "ev-dlg", id: "ev-dialog", aria: { labelledby: "ev-dialog-title" } },
    d.h("div", { class: "ev-dlg-hd" }, DLG_T, x), DLG_B, DLG_F);
  document.body.appendChild(DLG);
  /* THE READER'S PLACE IS KEPT (AD4OCT-3). Opening this pop-up sent the page to the top —
     measured 4 Oct 2026, scrollY 400 → 0, for event details and the new day pop-up alike. The
     page is pinned where it was while the pop-up is up (the same body.is-locked components.js
     uses) and put back exactly there when it closes. */
  DLG.addEventListener("click", function (ev) { if (ev.target === DLG && DLG.classList.contains("ev-compact")) requestDialogClose(); });
  DLG.addEventListener("cancel", function (ev) { if (DLG.__guard && DLG.__guard()) { ev.preventDefault(); askCloseWithoutSaving(); } });
  DLG.addEventListener("close", function () {
    var back = DLG.__focusSelector && ROOT ? ROOT.querySelector(DLG.__focusSelector) : null;
    back = back || (DLG.__opener && DLG.__opener.isConnected ? DLG.__opener : null);
    if (!back && DLG.__focusSelector && ROOT) back = ROOT.querySelector(".ev-seg button");
    if (back && back.isConnected) back.focus({ preventScroll: true });
    DLG.__opener = null; DLG.__focusSelector = "";
    if (DLG.__keepY == null) return;
    var y = DLG.__keepY; DLG.__keepY = null;
    document.body.classList.remove("is-locked");
    document.body.style.removeProperty("top");
    window.scrollTo(0, y);
  });
}

/* ==========================================================================
   WRITE — THE ONE ADAPTER. This object, and only this object, is what differs
   between the approved preview and the live site. Everything below the core
   marker is identical in both.
   ========================================================================== */
var WRITE = {
  /* The save resolves true only once the server has answered and the page has
     reloaded with the answer in it (responsiveness audit, recommendation 2):
     commit() below says "Saved." off this promise, never before it. A refusal is
     said() here like every other save and resolves false. */
  saveEvent: function (rec) {
    return api("adminSaveEvent", { event: rec, baseRev: rec.rev || "" })
      .then(function (r) {
        if (!said(r)) return false;
        /* CF-24 — the server's answer names it when this save moved the event into
           cancelled: no cancellation email is sent by this path. */
        if (r.cancelNoEmail && r.cancelNote) toast(r.cancelNote);
        return reload(r).then(function () { return true; });
      });
  },
  /* A SAVE THAT CARRIES THE EVENT'S OWN SIGN-UP (component: Volunteer). It hands back the reply, because a save that
     would move volunteers is asked about rather than made, and the caller shows who would move. A refusal is
     said() here like every other save, through show, so it lands on the wizard's form. */
  saveEventVol: function (rec, vol, key, show) {
    var body = { event: rec };
    if (vol) body.vol = vol;
    if (rec.id) body.baseRev = rec.rev || ""; else if (key) body.requestKey = key;
    return api("adminSaveEvent", body).then(function (r) {
      if (!(r && (r.ok || r.volConfirm))) said(r, show);
      /* CF-24 — as in saveEvent above: a save into cancelled sends no cancellation email,
         and the saver is told in the server's own words. */
      else if (r.cancelNoEmail && r.cancelNote) toast(r.cancelNote);
      return r;
    });
  },
  createEvents: function (recs, key) {
    /* one save per generated date, in order, so a refusal names the date it
       refused rather than failing the whole run silently */
    /* DATA-006 — ONE KEY PER RECORD, not one per run. A repeating event is N
       creates, and N creates sharing a key would be one event: the wizard's key
       is the stem and the position on the run is what makes each date its own
       create. Repeat the whole run and the same N keys arrive, so it stays N. */
    /* Resolves true only when every date saved (recommendation 2): a refusal on
       any date is said() as it happens and the run resolves false, so the wizard
       stays open on its idempotent keys instead of announcing a creation that
       only partly happened. */
    /* WF265-10 — THE RUN REPORTS ITS OWN TALLY. The resolve carries how many dates
       landed and which were refused (with the server's reason), so commit() can end
       the run with one summary instead of leaving the director to re-check the
       calendar; said() above still names each refusal as it happens. */
    var created = [], refused = [], lastReply = null;
    return recs.reduce(function (chain, rec, i) {
      return chain.then(function () {
        return api("adminSaveEvent", { event: rec, requestKey: key ? key + "#" + i : "" })
          .then(function (r) {
            if (r && r.ok) { created.push(rec.date); lastReply = r; }
            else { said(r); refused.push({ date: rec.date, error: (r && r.error) || "" }); }
          }, function () { refused.push({ date: rec.date, error: "" }); });
      });
    }, Promise.resolve()).then(function () {
      return reload(lastReply).then(function () {
        return { ok: !refused.length, created: created, refused: refused };
      });
    });
  },
  duplicate: function (e) {
    return api("adminDuplicateEvent", { id: e.id }).then(function (r) { if (said(r)) reload(r); });
  },
  /* The three quick-settings writes resolve with the answer (true once the
     reload carrying the change has landed), so the pop-up can stay up while the
     write runs and close on the repaint that has the change (recommendation 2).
     Fire-and-forget callers (the details switches, the card menu) are unaffected. */
  setFull: function (e, on) {
    return api("adminSetEventFull", { id: e.id, full: !!on }).then(function (r) { if (!said(r)) return false; return reload(r).then(function () { return true; }); });
  },
  /* MAKE IT STAND OUT, from the card. `word` is what the card was showing before it cleared
     it — see HL_WAS below — so switching off and straight back on restores the word rather
     than replacing a chosen one with the built-in default. The cap refusal comes back through
     said() like every other one and names the three events holding the slots. */
  setHighlight: function (e, on, word) {
    return api("adminSetEventHighlight", { id: e.id, on: !!on, word: word || "" })
      .then(function (r) { if (!said(r)) return false; return reload(r).then(function () { return true; }); });
  },
  setHidden: function (e, on) {
    return (on ? api("adminHideEvent", { id: e.id })
               : api("adminWithdrawEvent", { id: e.id, restore: true }))
      .then(function (r) { if (!said(r)) return false; return reload(r).then(function () { return true; }); });
  },
  /* END / CANCEL — one press beside Hide; the server decides which of the two it is and
     names it in its answer (`closed`, and `emailed` for a cancel), and `done` hears that
     answer, so the page repeats the outcome that happened rather than the one it expected. */
  endCancel: function (e, done) {
    return api("adminEndCancelEvent", { id: e.id }).then(function (r) {
      if (said(r)) { if (done) done(r); reload(); }
    });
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
  /* THE EVENTS SETTINGS (EV-13) — only the settings named in `change`; `done(saved)` runs once the server has answered. */
  saveSettings: function (change, done) {
    return api("adminSaveEventSettings", { settings: change }).then(function (r) {
      var good = said(r);
      if (good) { S.settings = r.settings || {}; applySettings(); }
      if (done) done(good);
    });
  },
  /* SAVED ROOMS (EV-14) — the whole list, as the server keeps it; `done` runs once it has answered. */
  saveRooms: function (rooms, done) {
    return api("adminSaveEventRooms", { rooms: rooms }).then(function (r) {
      if (said(r)) { S.rooms = r.rooms || rooms; if (done) done(); }
    });
  },
  /* RENAME, RECOLOUR, REORDER AND HIDE ARE ONE WHOLE-ARRAY REPLACE at tier
     SUPER, so they are debounced into a single call rather than one per
     keystroke. The refusal to drop an id still in use comes back from here. */
  /* WF265-23 — `onDone(good)` runs once the debounced save settles, for the one caller
     that must know the answer before it speaks: a delete. Other callers pass nothing. */
  saveTaxonomies: function (onDone) {
    clearTimeout(WRITE._tax);
    if (onDone) WRITE._taxDone = onDone;
    WRITE._tax = setTimeout(function () {
      var cb = WRITE._taxDone; WRITE._taxDone = null;
      api("adminSaveEventTaxonomies", { types: S.types, tags: S.roles })
        .then(function (r) {
          var good = said(r);
          if (good) { S.types = r.types || S.types; S.roles = r.tags || S.roles; render(); }
          if (cb) cb(good);
        });
    }, 400);
  },
  removeType: function (id) {
    var snap = S.types.slice();
    S.types = S.types.filter(function (x) { return x.id !== id; });
    render();
    WRITE.saveTaxonomies(function (good) {
      if (good) { toast(edt("ev:toast:deleted", "Deleted.")); return; }
      S.types = snap; render();
    });
  },
  removeRole: function (id) {
    var snap = S.roles.slice();
    S.roles = S.roles.filter(function (x) { return x.id !== id; });
    render();
    WRITE.saveTaxonomies(function (good) {
      if (good) { toast(edt("ev:toast:deleted", "Deleted.")); return; }
      S.roles = snap; render();
    });
  },
  saveWeekly: function (w) {
    return api("adminSaveWeeklyMeeting", { meeting: w }).then(function (r) {
      if (said(r)) {
        /* S4-BUNDLE / F19 — a PSG save's reply carries the fresh mismatch (the server
           recomputes it after the write); say it now, and the reloaded list below shows
           the same names at its foot, as it always has. */
        if (r.psgUnresolved && r.psgUnresolved.length) {
          toast(r.psgUnresolved.length === 1
            ? edf("ev:weekly-block:saved-one-person-s-group-does", "Saved. One person's group does not match any that exist: {name} ({typed}).", { name: r.psgUnresolved[0].name, typed: r.psgUnresolved[0].typed })
            : edf("ev:weekly-block:saved-people-have-a-group-that", "Saved. {n} people have a group that does not match any that exist.", { n: r.psgUnresolved.length }));
        }
        reload();
      }
    });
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
  /* EVW-2 — `r` is the whole adminEventsCsv reply now, events and weekly together. */
  fileWorkbook: function (r) {
    var wb = H().wb;
    if (!wb || !wb.build) return Promise.resolve(null);
    try {
      var rows = wb.csvRows(r.csv), cols = rows.length ? rows[0] : (r.columns || []);
      /* THE DROP-DOWNS ARE READ AT DOWNLOAD TIME, from the payload this page is
         already holding — a type somebody added last week has to be in the
         file, and a list baked into the builder is wrong by the second
         download. */
      /* ===== EVW-2 — the weekly sheets, split on `kind` the way the events sheets split on
         `archived`. The page owns the split because the page is what knows a peer support
         group is a kind of weekly meeting; the builder just writes what it is handed. */
      var hlp = wb.help();
      var wkRows = r.weeklyCsv ? wb.csvRows(r.weeklyCsv) : [];
      var wkCols = wkRows.length ? wkRows[0] : (r.weeklyColumns || []);
      var kindAt = wkCols.indexOf("kind");
      var wkBody = wkRows.slice(1), meetings = [], groups = [];
      wkBody.forEach(function (row) {
        if (kindAt >= 0 && String(row[kindAt] || "").trim().toLowerCase() === "psg") groups.push(row);
        else meetings.push(row);
      });
      hlp.extraSheets = [];
      if (wkCols.length) {
        hlp.extraSheets.push({ name: hlp.weeklyTab || edt("ev:file-workbook:weekly-meetings", "Weekly Meetings"), cols: wkCols, rows: meetings });
        hlp.extraSheets.push({ name: hlp.psgTab || edt("ev:file-workbook:peer-support-groups", "Peer Support Groups"), cols: wkCols, rows: groups });
      }
      /* EVW-4 — the two lists, one sheet each. Small enough that a split would be noise. */
      [["typesCsv", "typesColumns", hlp.typesTab || edt("ev:file-workbook:event-types", "Event Types")],
       ["rolesCsv", "rolesColumns", hlp.rolesTab || edt("ev:file-workbook:event-roles", "Event Roles")]].forEach(function (o) {
        if (!r[o[0]]) return;
        var rws = wb.csvRows(r[o[0]]);
        hlp.extraSheets.push({ name: o[2], cols: rws.length ? rws[0] : (r[o[1]] || []), rows: rws.slice(1) });
      });
      return Promise.resolve(wb.build(cols, rows.slice(1), {
        type: S.types.filter(function (t) { return !t.hidden; }).map(function (t) { return t.id; }),
        status: ["published", "withdrawn"],
        whoFor: [edt("ev:file-workbook:anyone-on-staff-or-volunteering", "Anyone on staff or volunteering."), edt("ev:file-workbook:trained-peer-facilitators", "Trained peer facilitators."),
                 edt("ev:file-workbook:new-volunteers-no-training-needed", "New volunteers, no training needed.")]
      }, hlp));
    } catch (e) { return Promise.reject(e); }
  },
  /* A WORKBOOK IS READ HERE, NOT ON THE SERVER, because the address behind a
     hyperlink only exists inside the .xlsx — by the time a sheet has been saved
     as CSV it is gone, and that is the defect this path exists to close. The
     workbook becomes the same CSV text the server has always read, so there is
     one importer and not two. */
  /* EVW-2 — a file now yields TWO texts: the events sheets and the weekly ones. A plain CSV
     yields only the first, and `weeklyCsv` stays empty — which the server reads as "this file
     does not mention the meetings", never as "delete them all". That distinction is the whole
     reason it is a separate field rather than an empty string. */
  fileRead: function (f) {
    var isWb = /\.xlsx$/i.test(f.name || "");
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error(edt("ev:file-read:unable-to-read-that-file-download", "Unable to read that file. Download a fresh copy and edit that."))); };
      fr.onload = function () {
        if (!isWb) { res({ csv: String(fr.result || ""), weeklyCsv: "", typesCsv: "", rolesCsv: "" }); return; }
        var wb = H().wb;
        if (!wb || !wb.readGroups) { rej(new Error(edt("ev:file-read:unable-to-read-a-workbook-here", "Unable to read a workbook here. Save it as CSV and upload that."))); return; }
        Promise.resolve(wb.readGroups(fr.result)).then(function (groups) {
          var out = { csv: "", weeklyCsv: "", typesCsv: "", rolesCsv: "" };
          (groups || []).forEach(function (g) {
            var head = (g.header || []).map(function (x) { return String(x || "").trim().toLowerCase(); });
            var has = function (c) { return head.indexOf(c) >= 0; };
            if (has("date") && has("name")) out.csv = wb.toCsv(g.rows);
            else if (has("day") && has("kind")) out.weeklyCsv = wb.toCsv(g.rows);
            /* EVW-4 — the two list sheets share id, label and hidden; `tone` is what makes one
               of them the types. Matched on columns rather than on the tab's name, because a
               tab name is copy and copy gets edited. */
            else if (has("id") && has("label") && has("tone")) out.typesCsv = wb.toCsv(g.rows);
            else if (has("id") && has("label") && has("hidden")) out.rolesCsv = wb.toCsv(g.rows);
          });
          if (!out.csv) { rej(new Error(edt("ev:file-read:unable-to-read-that-file-no", "Unable to Read That File. No sheet in it has the events columns. Download a fresh copy and edit that."))); return; }
          res(out);
        }, function () { rej(new Error(edt("ev:file-read:unable-to-read-that-workbook-save", "Unable to read that workbook. Save it as .xlsx from Excel, or upload a CSV."))); });
      };
      if (isWb) fr.readAsArrayBuffer(f); else fr.readAsText(f);
    });
  },
  fileCheck: function (b) { return api("adminImportEvents", { csv: b.csv, weeklyCsv: b.weeklyCsv, typesCsv: b.typesCsv, rolesCsv: b.rolesCsv, apply: false }); },
  fileApply: function (b) {
    return api("adminImportEvents", { csv: b.csv, weeklyCsv: b.weeklyCsv, typesCsv: b.typesCsv, rolesCsv: b.rolesCsv, apply: true }).then(function (r) {
      if (r && r.ok) reload();
      return r;
    });
  },
  /* PASTE ROWS (EV-11) — the add-only way in: the same check step, then the same restore point. */
  pasteCheck: function (text) { return api("adminPasteEvents", { text: text, apply: false }); },
  pasteApply: function (text) {
    return api("adminPasteEvents", { text: text, apply: true }).then(function (r) {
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
/* THE EVENTS SETTINGS (EV-13) — THE DEFAULTS' ONE COPY. The server stores only what a super admin changed
   (netlify/lib/evsettings.mjs), so what a setting is when nobody has chosen is decided here, and LANDMARK_OF_TEAM
   above is each area's drawing by default. evSet() is a setting as it stands; teamStem() an area's drawing as it
   stands. */
var EV_SET_DEFAULT = { cardSize: "compact", highlightStrength: "medium", watermarkStrength: "medium",
  watermarkSize: "medium", watermarkColour: "grey", weeklyMeetingsInMonth: "off", weekends: "auto" };
function evSet(k) { var v = (S.settings || {})[k]; return v || EV_SET_DEFAULT[k]; }
function teamStem(id) {
  var m = (S.settings && S.settings.drawings) || {};
  return (Object.prototype.hasOwnProperty.call(m, id) && m[id]) || LANDMARK_OF_TEAM[id] || "observatory";
}
/* The five that change how a card is drawn are attributes on <html>, read by components.css; a default sets none,
   so a site that never chose draws exactly what it drew before. On <html> rather than the page because the card is
   also drawn inside dialogs, which sit outside .ev-page — the reason the card's sizes are declared on :root. */
var EV_SET_ATTR = { cardSize: "data-ev-size", highlightStrength: "data-ev-hl", watermarkStrength: "data-ev-wm",
  watermarkSize: "data-ev-wm-size", watermarkColour: "data-ev-wm-colour" };
function applySettings() {
  var el = document.documentElement;
  Object.keys(EV_SET_ATTR).forEach(function (k) {
    var v = evSet(k);
    if (v !== EV_SET_DEFAULT[k]) el.setAttribute(EV_SET_ATTR[k], v); else el.removeAttribute(EV_SET_ATTR[k]);
  });
}

var MONTH = ["January","February","March","April","May","June","July","August","September","October","November","December"];
var DOW   = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
/* The full names, because a weekly meeting stores "Tuesday" and the grid asks
   with an index. Comparing DOW[i] to w.day silently matched nothing and the
   Weekly Meetings layer drew an empty calendar with its chip switched on. */
var DOW_FULL = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
/* Emoji live on the month bar and nowhere else. Decorative; screen readers skip. */
var MONTH_EMOJI = ["❄️","💌","🌱","🌷","🌸","☀️","🎆","🌻","🍂","🎃","🍁","🎄"];

/* -------------------------------------------------------------- tiny dom --- */
/* SEC-8, 16 September 2026 — `html` IS NOT A PROPERTY HERE EITHER.
 *
 * This helper took `html: …` and did `el.innerHTML = …`, which is the exact thing
 * repo/assets/js/ui/dom.js throws on — "dom.h: `html` is not a property. This front end does
 * not write innerHTML." Two helpers with the same name in the same front end, one stating the
 * invariant and one quietly doing the opposite, and nothing comparing them. Nothing got through:
 * every write of `description` goes through cleanEvent -> sanitizeHTML in
 * netlify/actions/events.mjs. What was lost is the GUARANTEE — the next field routed through
 * this `h()` inherited no protection and no warning.
 *
 * SO THE EXCEPTIONS ARE NAMED RATHER THAN THE RULE BEING ABSENT, and there are exactly two:
 *
 *   svgIcon        an inline <svg> glyph written as a literal IN THIS FILE. Five call sites, no
 *                  stored value can reach one. It is not ui/dom.js's icon() because that draws
 *                  <use href="#i-…"> against the sprite and these four predate the sprite; that
 *                  is a port, not a security fix, and it is not this change.
 *   sanitizedHtml  the event description, and it is the ONLY field that arrives from the store.
 *                  It is rich text a director wrote in the events editor's richText control, so
 *                  a text node would print their <b> and their paragraph breaks as visible tags.
 *                  It is sanitised on the way IN — netlify/actions/events.mjs:819,
 *                  `set("description", sanitizeHTML(String(inc.description || "")).slice(0, 4000))`
 *                  — by both adminSaveEvent and adminImportEvents.
 *
 * A NEW FIELD GETS NEITHER BY ACCIDENT. `html` now throws ui/dom.js's own sentence, so routing
 * one more stored value through this helper is a decision somebody has to write down. */
function h(tag, attrs) {
  var el = document.createElement(tag), a = attrs || {}, k;
  for (k in a) {
    if (!Object.prototype.hasOwnProperty.call(a, k) || a[k] == null) continue;
    if (k === "text") el.textContent = a[k];
    else if (k === "html") throw new Error("dom.h: `html` is not a property. This front end does not write innerHTML.");
    else if (k === "svgIcon" || k === "sanitizedHtml") el.innerHTML = a[k];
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

/* ---- A PEER SUPPORT GROUP'S LEAD CONTACT (AD4OCT-5, his brief of 4 October 2026) ----------------
   Not a field typed here any more: it is the Wellness & Support director assigned to that group,
   read through the host from the one resolver the Wellness & Support page uses (psgContacts in
   app.js). The group is found by its slot — "M 5:00" — built from the meeting's own day and start,
   the same way netlify/actions/events.mjs wkSlot() builds it. A meeting that is not a group keeps
   its own typed lead. The stored `lead` on a group row is left as it is and no longer read. */
var WK_DAY_CODE = { monday: "M", tuesday: "T", wednesday: "W", thursday: "TH", friday: "F", saturday: "SA", sunday: "SU" };
function wkSlotKey(w) {
  var code = WK_DAY_CODE[String((w && w.day) || "").trim().toLowerCase()];
  var m = /^(\d{1,2}):(\d{2})/.exec(String((w && w.start) || ""));
  if (!code || !m) return "";
  var hh = +m[1] % 12 === 0 ? 12 : +m[1] % 12;
  return (code + hh + m[2]).toUpperCase();
}
function psgLead(w) {
  if (!w || w.kind !== "psg") return null;
  if (!S.psgLead) return { state: "loading" };
  return S.psgLead[wkSlotKey(w)] || { state: "missing" };
}
function psgLeadText(L) {
  if (L.state === "assigned") return L.name;
  if (L.state === "loading") return edt("ev:wk:psg-lead-loading", "Checking Wellness & Support\u2026");
  if (L.state === "ambiguous") return edt("ev:wk:psg-lead-ambiguous", "More than one Wellness & Support director is on this group. Choose one in Wellness & Support.");
  return edt("ev:wk:psg-lead-missing", "No Wellness & Support director is assigned to this group. Assign one in Wellness & Support.");
}
function psgFixLink() {
  return h("a", { class: "ev-lead-fix", href: "#/area/wellness", text: edt("ev:wk:psg-lead-fix", "Open Wellness & Support") });
}
/* THE WORD A CARD JUST CLEARED, for the life of this screen and no longer. Switching a
   stand-out off and back on should give back the word that was on it, not the built-in
   default — but a field on the RECORD to hold it would be a hidden column that only one action
   writes and that the form save drops without telling anybody, and a word that reappears from
   nowhere a week later is worse than typing it again. This is a UI convenience, so it lives in
   the UI and dies with the page. */
var HL_WAS = {};
function isSuper()  { return S.role === "super"; }
function ownClass(t){ return "own-" + (DEMO.teamLabel[t] ? t : "other"); }
function teamLabel(t){ return DEMO.teamLabel[t] || DEMO.teamLabel.other; }
/* ---- THE COLOUR OVERRIDE, 16 September 2026 ---------------------------------
   His instruction: "greater control and override on changing the different colors on the event
   settings, types and roles".

   WHAT WAS WRONG. A type's colour WAS its owning team, so a Workshop owned by Programs could
   only ever be drawn in Workshops' hue — there was no way to say "owned there, painted
   differently". A role had no colour at all. The tone column that used to sit on a type was
   deleted on 19 August 2026 with the right reasoning — "two colour controls on one row, one of
   which does nothing visible" — and this is the half that ruling was missing: a second control
   that DOES something.

   IT PICKS FROM THE SEVEN, NOT FROM A COLOUR WHEEL. The --own-* pairs are the site's whole
   palette and a hex field here would be the seventh copy of the hue table every other file in
   this repo refuses to make. It is stored as `hue`, a team id, and netlify/lib/evteam.mjs's
   teamOfType() reads it before the owning team.

   "FOLLOW THE OWNING TEAM" IS THE EMPTY OPTION AND IT NAMES WHAT IT WOULD DO, because an
   override left unset should read as a decision not to override rather than as a blank. */
/* COLOUR IS A COLOUR, OWNERSHIP IS AN AREA (AD4OCT-6, his brief of 4 October 2026). Controls
   labelled "Colour" listed Wellness & Support, Workshops, Executive… — area names — so a colour
   choice read as an ownership choice. A colour control now names the colour beside its swatch;
   the control that sets `team` (who owns the record, and the colour it follows by default) is
   labelled Owning Area. `hue` changes only how a type or role is painted, never `team`. The
   names describe the palette in tokens.css / components.css (--own-*). */
/* ONE LITERAL KEY PER COLOUR (AD4OCT-2, 4 Oct 2026). The key was built by concatenation —
   edt("ev:colour:" + id, …) — which worked for an override and hid all eight names from the copy
   index and the coverage gate, both of which read a key only where it is written out. The keys are
   the same eight, so any wording already saved under them still applies. */
var COLOUR_IDS = ["ws", "workshops", "craft", "eng", "biz", "exec", "training", "other"];
function colourLabel(id) {
  var k = COLOUR_IDS.indexOf(id) >= 0 ? id : "other";
  if (k === "ws") return edt("ev:colour:ws", "Green");
  if (k === "workshops") return edt("ev:colour:workshops", "Blue");
  if (k === "craft") return edt("ev:colour:craft", "Orange");
  if (k === "eng") return edt("ev:colour:eng", "Gold");
  if (k === "biz") return edt("ev:colour:biz", "Purple");
  if (k === "exec") return edt("ev:colour:exec", "Red");
  if (k === "training") return edt("ev:colour:training", "Navy");
  return edt("ev:colour:other", "Grey");
}
function hueSelect(rec, ownerTeam, what) {
  var sel = h("select", { class: "hue", "aria-label": edf("ev:hue-select:colour-for", "Colour for {label}", { label: rec.label }) });
  var set = !!DEMO.teamLabel[rec.hue];
  add(sel, h("option", { value: "", selected: set ? null : "",
    text: ownerTeam ? edf("ev:hue-select:follow-owning-area", "Follow owning area · {colourLabel}", { colourLabel: colourLabel(ownerTeam) }) : edt("ev:hue-select:no-colour-grey", "No colour · Grey") }));
  DEMO.teams.forEach(function (id) {
    add(sel, h("option", { value: id, selected: set && id === rec.hue ? "" : null, text: colourLabel(id) }));
  });
  sel.addEventListener("change", function () {
    rec.hue = sel.value;
    WRITE.saveTaxonomies();
    toast(sel.value
      ? edf("ev:toast:recoloured", "{name} is {colour} now.", { name: rec.label, colour: colourLabel(sel.value) })
      : edf("ev:toast:recolour-cleared", "{name} follows its owning area's colour again.", { name: rec.label }));
    render();
  });
  void what;
  /* THE SWATCH IS THE DIFFERENCE between this control and the owning-team one beside it — the
     same seven words twice is two controls nobody can tell apart. It is drawn by the wrapper's
     ::before off `--acc`, which the row's own `.own-*` class already sets, so it shows the hue
     the row is CURRENTLY painting rather than a legend somebody has to decode. */
  return h("span", { class: "hue-wrap" }, sel);
}
function typeOf(id) { for (var i=0;i<S.types.length;i++) if (S.types[i].id===id) return S.types[i]; return null; }
/* EVENT TYPE LABELS IN TITLE CASE ON SCREEN (his answer of 7 Oct 2026: "Title Case on screen"). A label is stored as it
   was typed in Admin › Event types and the store never changes; on screen each word starts with a capital, a word that
   already carries a capital after its first letter (SPILL, W&S) stays as typed, and the small words of a title stay
   small unless they lead. Only the cards upper-cased them before, so "Peer support group" and "Craft Night" sat side by
   side everywhere else. */
var SMALL_WORDS = { a: 1, an: 1, and: 1, as: 1, at: 1, but: 1, by: 1, for: 1, in: 1, nor: 1, of: 1, on: 1, or: 1, the: 1, to: 1, with: 1 };
function titleCase(s) {
  return String(s || "").split(/(\s+)/).map(function (w, i) {
    if (!w || /^\s+$/.test(w) || /[A-Z]/.test(w.slice(1))) return w;
    return (i > 0 && SMALL_WORDS[w.toLowerCase()]) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1);
  }).join("");
}
function typeLabel(id){ var t=typeOf(id); return t ? titleCase(t.label) : (id||""); }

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
  /* `hue` FIRST — the twin of the rung teamOfType() gained in netlify/lib/evteam.mjs on
     16 September 2026. This function exists so the picker shows what the SERVER will store;
     leaving the override out of it here would put the two back out of step, which is the exact
     fault the header above this function describes. */
  if (DEMO.teamLabel[t.hue]) return t.hue;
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
function isEmailAddr(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim()); }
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
/* TODAY IS A CHICAGO DATE (AD4OCT-4, his brief of 4 October 2026). `S.now` is the server's clock
   as an ISO instant in UTC, so slicing it gave tomorrow's date from 7 pm Central onwards. The
   instant is read in America/Chicago instead; a malformed or missing value falls back to the
   slice so nothing breaks. */
function todayYMD(){
  var raw = String(S.now || "");
  try {
    var t = new Date(raw);
    if (!isNaN(t)) return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
  } catch (e) {}
  return raw.slice(0,10);
}
function isPast(e){ return String(e.endDate||e.date) < todayYMD(); }
/* A DRAFT WITH A PUBLISH DATE (EV-14, his answer of 7 Oct 2026). Members do not see it until that day
   (memberSeesEvent, netlify/lib/evvalid.mjs); a director sees it with the day it publishes on. */
function isScheduled(e){ return /^\d{4}-\d{2}-\d{2}$/.test(String(e && e.publishAt || "")) && e.publishAt > todayYMD(); }
function publishesLabel(e) {
  var p = ymd(e.publishAt);
  return p ? edf("ev:publishes-label", "Publishes {date}", { date: p.d + "\u00a0" + MONTH[p.mo - 1].slice(0, 3) +
    (String(p.y) !== todayYMD().slice(0, 4) ? "\u00a0" + p.y : "") }) : "";
}
/* the wizard's copy of the two rules in eventProblem(): a date, and not after the event — for a repeat,
   not after its first date, or the first ones would be over before members could see them */
function publishProblem(s) {
  var pa = String(s.publishAt || "").trim();
  if (!pa) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pa)) return edt("ev:publish-problem:shape", "Unable to Continue. Write the publish date as 2026-09-15.");
  var lim = s.repeat && s.repeat !== "none" ? (expand(s)[0] || s.date) : (s.endDate || s.date);
  if (lim && pa > lim) return edt("ev:publish-problem:after", "Unable to Continue. Choose a publish date on or before the event.");
  return null;
}
/* WHO HID IT AND WHEN (EV-10, his answer of 7 Oct 2026). Read off the record's own stamp — hiddenBy and
   hiddenAt, written by the hide on both halves — as a day in Central time, with the year only when it
   is not this one. An event hidden before the stamp existed says Hidden and nothing it cannot know. */
function hiddenNote(e) {
  var who = personName(e.hiddenBy) || String(e.hiddenBy || ""), at = new Date(String(e.hiddenAt || "")), day = "";
  if (!isNaN(at)) {
    try { day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(at); } catch (x) { day = ""; }
  }
  var p = ymd(day);
  if (!who || !p) return edt("ev:all-events-table-paint:hidden", " · Hidden");
  return edf("ev:all-events-table-paint:hidden-by", " · Hidden by {name}, {date}", { name: who,
    date: p.d + "\u00a0" + MONTH[p.mo - 1].slice(0, 3) + (String(p.y) !== todayYMD().slice(0, 4) ? "\u00a0" + p.y : "") });
}
/* WHO ENDED OR CANCELLED IT AND WHEN — the hiddenNote rule in the closed state's words, read
   off the record's own stamp, closedBy and closedAt, written by the close on both halves. */
function closedNote(e) {
  var who = personName(e.closedBy) || String(e.closedBy || ""), at = new Date(String(e.closedAt || "")), day = "";
  if (!isNaN(at)) {
    try { day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(at); } catch (x) { day = ""; }
  }
  var p = ymd(day), cancelled = e.status === "cancelled";
  if (!who || !p) return cancelled ? edt("ev:all-events-table-paint:cancelled", " · Cancelled") : edt("ev:all-events-table-paint:ended", " · Ended");
  var date = p.d + "\u00a0" + MONTH[p.mo - 1].slice(0, 3) + (String(p.y) !== todayYMD().slice(0, 4) ? "\u00a0" + p.y : "");
  return cancelled ? edf("ev:all-events-table-paint:cancelled-by", " · Cancelled by {name}, {date}", { name: who, date: date })
                   : edf("ev:all-events-table-paint:ended-by", " · Ended by {name}, {date}", { name: who, date: date });
}
function isNope(id){ return S.nope.indexOf(id) >= 0; }

/* SIGN-UP STATE — read off the record, never recomputed differently in two
   places. The four states the card can draw. */
/* AM7-6 (amendment 7, 5 Oct 2026): "info" — marked Sign-Ups Full with no sign-up option or link. It used to read as "none"
   (No Sign-Up Required, "Just turn up"), which tells a member the opposite of what a full event means; it now says, in its
   own words under its own key, that the event is information only. */
function signupState(e){
  if (isPast(e)) return "past";
  /* AN EVENT WITH ITS OWN SIGN-UP (component: Volunteer) reads its state off the server's summary of it: open with room,
     full, opening later, or closed — never off a link or a hand-set Full, which such an event does not have. */
  if (e.vol) return e.vol.window === "open" ? (e.vol.room ? "vol" : "full") : e.vol.window === "not-yet" ? "soon" : "closed";
  if (!e.signupUrl) return e.full ? "info" : "none";
  return e.full ? "full" : "open";
}
/* AM12-7 — each state's key, so the pill that says it carries it and a director edits the words where they read them */
function signupKey(s){
  if (s === "vol") return "ev:signup-label:sign-ups-open";
  if (s === "soon") return "ev:signup-label:sign-ups-soon";
  if (s === "closed") return "ev:signup-label:sign-ups-closed";
  return s==="open" ? "ev:signup-label:sign-ups-open" : s==="full" ? "ev:signup-label:sign-ups-full" : s==="info" ? "ev:signup-label:info-only"
       : s==="none" ? "ev:signup-label:no-sign-up-required" : "ev:signup-label:past-event";
}
function signupLabel(s){
  if (s === "vol") return edt("ev:signup-label:sign-ups-open", "Sign-Ups Open");
  if (s === "soon") return edt("ev:signup-label:sign-ups-soon", "Sign-Ups Open Soon");
  if (s === "closed") return edt("ev:signup-label:sign-ups-closed", "Sign-Ups Closed");
  return s==="open" ? edt("ev:signup-label:sign-ups-open", "Sign-Ups Open") : s==="full" ? edt("ev:signup-label:sign-ups-full", "Sign-Ups Full")
       : s==="info" ? edt("ev:signup-label:info-only", "No Sign Ups Available")
       : s==="none" ? edt("ev:signup-label:no-sign-up-required", "No Sign-Up Required") : edt("ev:signup-label:past-event", "Past Event");
}
/* An audience line that invites everyone ("Open to All") contradicts an event with no sign-ups; in the info state it is
   not shown. A narrower audience ("Trained peer facilitators") is still worth knowing and stays. */
function openInvite(s){ return /\b(open to (all|everyone|anyone)|(all|everyone) (are |is )?welcome)\b/i.test(String(s || "")); }
/* ONE COPY for Home's Coming Up pop-up (app.js), which shows the same event */
BSI.eventSignup = { state: signupState, label: signupLabel, openInvite: openInvite };
/* THE CAMPUS DRAWING FOR A POP-UP'S HEADING (POPUP-STYLE, 10 October 2026): an event's chosen drawing, else its
   team's as it stands, else the Observatory — the card's own rule, so a pop-up draws the building its card does.
   A bare file name; components.popDress() makes the address. app.js's popLand() reads it for every owned pop-up. */
BSI.eventLand = function (team, stem) {
  var f = H().landmarkFile;
  return (f && (f(stem || "") || f(teamStem(team)) || f("observatory"))) || "";
};
/* THE SHEET'S BAND IS A HEADING (POPUP-STYLE): the cream, the team's colour in the stamp, the title and the type
   line, and the team's drawing at 10%. The stamp stands ahead of the type line and the name, beside both. It is
   dressed once the band is in its sheet, because popDress() leaves a heading with no frame yet alone. */
function dressSheet(band, team, iconId, stem) {
  if (!C() || !C().popDress) return;
  C().popDress(band, { icon: iconId, own: ownClass(team).slice(4), land: BSI.eventLand(team, stem),
    title: band.querySelector(":scope > h3"), stampBefore: band.querySelector(":scope > .kind") });
}
function landmarkOf(e){
  var stem = e.icon || teamStem(e.team);
  return LANDMARK[stem] || LANDMARK.observatory;
}

/* ==========================================================================
   component: EventCard   ->  repo/assets/js/pages/events.js eventCard()
   ========================================================================== */

/* AD2-2 — HIS DEFAULT PLACE (addendum 2, 4 October 2026): a meeting or an event with no location given meets in the
   Student Mental Health Hub. Drawn wherever a member sees a place, through one key; never stored, so an entered
   place, room or online detail is kept as entered and no room number or address is invented. Admin lists still
   show what is stored. The calendar file (app.js) reads the same key. */
/* A LINK THAT OPENS A NEW TAB SAYS SO (his answer of 7 Oct 2026): to the eye with the site's outside-link arrow, and to
   a screen reader in words, which are editable like any other. Every link on this page that opens a tab carries it. */
function motionSvg(key, svg) {
  if (BSI.iconMotion) { var catalog = {}; catalog[key] = svg; BSI.iconMotion.registerCatalog("direct", catalog); }
  return svg;
}
function newTab() {
  return [h("span", { class: "ev-ext", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-ext"/></svg>' }),
          " ", h("span", { class: "sr-only", data: { edit: "ev:new-tab" }, text: edt("ev:new-tab", "(opens in a new tab)") })];
}
function evPlace(loc) { var s = String(loc || "").trim(); return s || edt("ev:place-default", "Student Mental Health Hub"); }
function eventCard(e, opts) {
  var o = opts || {}, st = signupState(e), own = e.team || "other";
  /* A CLOSED EVENT (cancelled or ended) DRAWS A CLOSED CARD. signupState never looks at
     status, so without this a cancelled event offered a live Sign Up, a Sign-Ups Open pill
     and a You're Signed Up pill beside its Cancelled pill. Closed here means: dimmed like a
     withdrawn card, no sign-up state drawn at all, and the Cancelled/Ended pill in the admin
     settings row left as the card's only state pill — the treatment the Admin > Events table
     has always given a closed row. Details and the admin controls stay. */
  var closed = e.status === "cancelled" || e.status === "ended";
  var p = ymd(e.date), t1 = t12(e.start), t2 = t12(e.end);
  var card = h("article", {
    class: cx("evr-card", ownClass(own), e.highlight && "is-hl", (e.status === "withdrawn" || closed) && "is-off", o.flat && "is-flat"),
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
      t1 ? String(t1.h + " " + t1.ap) : edt("ev:event-card:all-day", "All day"),
      t2 ? h("small", { text: "\u2013 " + t2.h + " " + t2.ap }) : null)));

  var body = h("div", { class: "evr-body" });


  /* --------- THE DUPLICATE-LABEL FIX, in one line ---------
     Was:  typeLabel(e.type) + " · " + teamLabel(e.team)
     which rendered "Craft Night · Craft Nights" because the team is derived
     from the type. The dot beside it already carries the team's colour. */
  add(body, h("p", { class: "evr-kind" },
    h("i", { "aria-hidden": "true" }),
    h("span", { text: typeLabel(e.type) }),
    /* A WORD ON A COLOURED PANEL, never the panel alone — the same rule the mark on a person
       card follows. It sits beside the category rather than above the title, because the
       highlight owns that position and two badges stacked there read as one shouting card. */
    " ", e.spill ? h("span", { data: { edit: "ev:event-card:spill" }, class: "evr-spill", text: edt("ev:event-card:spill", "SPILL") }) : null));

  /* THE STAND-OUT SITS BESIDE THE TITLE, NOT OVER IT — his instruction, 15 September 2026:
     "in events have the highlight word be smaller, and maybe have it be to the right of the
     title instead of on top". It was 20px against a 19px title, so the badge was the largest
     type on the card and the event's own name was the second-largest.
     A ROW RATHER THAN A CHILD OF THE HEADING. Putting the badge inside the <h3> would fold
     "Helpers Needed" into the heading a screen reader announces, and the heading is the event's
     name. The row is a wrapping flex line, so on a narrow card the badge drops under the title
     instead of squeezing it. */
  var titleRow = h("div", { class: "evr-titlerow" });
  add(titleRow, h("h3", { class: "evr-title" },
    h("a", { href: "#/events/" + e.id, text: e.name,
      on: { click: function (ev) { ev.preventDefault(); openDetails(e); } } })));
  if (e.highlight) add(titleRow, [" ", h("span", { class: "evr-hl", text: e.highlight })]);
  add(body, titleRow);

  /* the readable date, for a screen reader and for print — the date block is
     aria-hidden because it is a glyph, so this is where the date actually is */
  add(body, h("time", { class: "vh", datetime: e.date,
    text: (p ? DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] + " " + p.y : "") +
          (t1 ? ", " + t1.h + " " + t1.ap : "") }));

  add(body, h("p", { class: "ev-where", text: evPlace(e.location) }));
  if (e.description) add(body, h("div", { class: "evr-desc", sanitizedHtml: e.description }));

  var acts = h("div", { class: "ev-acts" });
  /* Add to Calendar is a SMALL ICON BUTTON in the left corner of the action
     row, never a full-width or emphasised control. Inline SVG rather than an
     emoji: an emoji is a font dependency and it renders as a hollow box
     wherever that font is absent. At port time this is
     c.button({ kind:"icon", icon:"calendar" }) and the sprite supplies it. */
  add(acts, h("button", { class: "ev-ical", type: "button", "aria-label": edf("ev:event-card:add-to-calendar", "Add {name} to calendar", { name: e.name }),
    svgIcon: motionSvg("calendar", '<svg data-im-key="direct:calendar" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
          'stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/>' +
          '<path d="M3 10h18M8 3v4M16 3v4"/></svg>'),
    on: { click: function () { addToCalendar(e); } } }));
  add(acts, shareBtn(e, function () { return acts; }, "ev:event-card:share"));
  if (!closed) add(acts, [" ", h("span", { class: cx("pill", "pill-" + volPill(st)), data: { edit: signupKey(st) }, text: signupLabel(st) })]);
  /* A SCHEDULED DRAFT says so to the director who can see it; members are not sent it until its day. */
  if (isScheduled(e)) add(acts, [" ", h("span", { class: "pill pill-scheduled", text: publishesLabel(e) })]);

  /* ONE emphasised button per card. On an event that is Sign Up. */
  if (!closed && st === "open") {
    add(acts, h("a", { class: "btn btn-primary btn-compact", href: e.signupUrl,
      target: "_blank", rel: "noopener", "data-key": "events:act:signup", on: { click: signupPressed(e) } },
      h("span", { data: { edit: "ev:event-card:sign-up" }, text: edt("ev:event-card:sign-up", "Sign Up") }), newTab()));
  }
  /* AN EVENT WITH ITS OWN SIGN-UP: the same one emphasised button, opening the pop-up where its roles and times are,
     and a member already on it is told so on the card (component: Volunteer) */
  if (!closed && st === "vol") {
    add(acts, h("button", { class: "btn btn-primary btn-compact", type: "button", "data-key": "events:act:signup",
      on: { click: function () { openDetails(e); } } },
      h("span", { data: { edit: "ev:event-card:sign-up" }, text: edt("ev:event-card:sign-up", "Sign Up") })));
  }
  if (!closed && e.vol && e.vol.mine && st !== "past") add(acts, [" ", h("span", { class: "pill pill-open", data: { edit: "ev:vol:card-mine" },
    text: edt("ev:vol:card-mine", "You're Signed Up") })]);
  /* A LINK SIGN-UP THE MEMBER HAS ALREADY OPENED says so in the same place, in the same
     quiet pill. `signupOpened` is the payload's word for the caller's own press record (the
     reward ledger row the press wrote); it says the sign-up was OPENED, never that the
     member is signed up — an outside form cannot tell Connect that, and the pill does not
     claim it. A past event does not carry it, as the volunteer's pill does not. */
  if (!closed && e.signupOpened && st !== "past") add(acts, [" ", h("span", { class: "pill pill-open", data: { edit: "ev:signup:card-opened" },
    text: edt("ev:signup:card-opened", "Sign-Up Opened") })]);
  add(acts, h("button", { data: { edit: "ev:event-card:details" }, class: "btn btn-secondary btn-compact", type: "button",
    "data-key": "events:act:details", text: edt("ev:event-card:details", "Details"),
    on: { click: function () { openDetails(e); } } }));
  if (!isAdmin()) {
    add(acts, h("button", { class: "btn btn-quiet btn-compact", type: "button",
      text: isNope(e.id) ? edt("ev:card:show-again", "Show This Again") : edt("ev:chip:not-interested", "Not Interested"),
      data: { edit: isNope(e.id) ? "ev:card:show-again" : "ev:chip:not-interested" },
      on: { click: function () { toggleNope(e); } } }));
  }

  /* Secondary settings use the shared modal shell; opening them never changes the card layout. */
  var settingsRow = null;
  if (isAdmin() && !o.flat) {
    settingsRow = h("div", { class: "evr-settings-row" });
    if (e.status === "withdrawn") add(settingsRow, h("span", { class: "pill pill-closed", data: { edit: "ev:event-card:hidden" }, text: edt("ev:event-card:hidden", "Hidden") }));
    if (e.status === "cancelled") add(settingsRow, h("span", { class: "pill pill-closed", data: { edit: "ev:event-card:cancelled" }, text: edt("ev:event-card:cancelled", "Cancelled") }));
    if (e.status === "ended") add(settingsRow, h("span", { class: "pill pill-closed", data: { edit: "ev:event-card:ended" }, text: edt("ev:event-card:ended", "Ended") }));
    var trigger = h("button", { type: "button", class: "evr-settings-trigger", "data-fid": "event-settings:" + e.id,
      "aria-haspopup": "dialog", "aria-label": edf("ev:event-card:settings", "Settings for {name}", { name: e.name }),
      svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-gear"/></svg>',
      on: { click: function (ev) {
        ev.stopPropagation();
        var quick = h("div", { class: "evr-quick", role: "group", "aria-label": edt("ev:event-card:settings-group", "Event Settings") });
        function settingChange(write, leaveList, btn, wasOn) {
          /* When a setting removes its own card, return to the bar that selected that list. */
          if (leaveList) {
            DLG.__focusSelector = ".ev-seg button";
            FOCUS_AFTER = ".ev-seg button"; FOCUS_HASH = location.hash || "";
          }
          /* THE POP-UP STAYS UP UNTIL THE WRITE LANDS (responsiveness audit,
             recommendation 2). The pressed switch is busy meanwhile; the write's own
             reload repaints the page with the change, and only then does the pop-up
             close. A refusal — said() has already toasted it — puts the switch back
             and keeps the pop-up open. */
          if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); }
          Promise.resolve(write()).then(function (ok) {
            if (ok) { DLG.close(); return; }
            if (btn) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.setAttribute("aria-pressed", wasOn ? "true" : "false"); }
          });
        }
        /* Volunteer events keep their capacity-derived Full state. */
        if (!e.vol) add(quick, sw(edt("ev:event-card:sign-ups-full", "Sign-Ups Full"), !!e.full, function (on, btn) {
          settingChange(function () { return WRITE.setFull(e, on); }, on && S.chip === "signup", btn, !on);
        }, "ev:event-card:sign-ups-full"));
        /* A closed event has no Hide switch: ended or cancelled is the plainer state, and
           Hide is not the way back from it (the ⋯ menu on Manage Events says the same). */
        if (e.status !== "cancelled" && e.status !== "ended") add(quick, sw(edt("ev:event-card:hide", "Hide"), e.status === "withdrawn", function (on, btn) {
          settingChange(function () { return WRITE.setHidden(e, on); }, false, btn, !on);
        }, "ev:event-card:hide"));
        add(quick, sw(edt("ev:event-card:highlight", "Highlight"), !!e.highlight, function (on, btn) {
          if (!on && e.highlight) HL_WAS[e.id] = e.highlight;
          settingChange(function () { return WRITE.setHighlight(e, on, on ? HL_WAS[e.id] : ""); }, false, btn, !on);
        }, "ev:event-card:highlight"));
        dialog(edt("ev:event-card:settings-group", "Event Settings"), quick, null, null,
          { compact: true, icon: "i-gear", key: "ev:event-card:settings-group", opener: trigger,
            focusSelector: '[data-fid="event-settings:' + e.id + '"]' });
      } } });
    add(settingsRow, [" ", trigger]);
  }
  if (settingsRow) add(acts, settingsRow);
  add(body, acts);
  add(card, body);

  /* the round pencil, top right, directors only, visible on touch */
  if (isAdmin() && !o.flat) {
    add(card, h("button", { class: "evr-pencil", type: "button", "aria-label": edf("ev:event-card:edit", "Edit {name}", { name: e.name }),
      svgIcon: motionSvg("pencil", '<svg data-im-key="direct:pencil" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>'),
      on: { click: function () { openWizard(e); } } }));
  }
  return card;
}

/* component: QuickSlider -> components.js quickSlider() */
function sw(label, on, onChange, key) {
  var b = h("button", { class: "evr-sw", type: "button", "aria-pressed": on ? "true" : "false" },
    h("span", { class: "knob", "aria-hidden": "true" }), h("span", { text: label, data: { edit: key || null } }));
  b.addEventListener("click", function () {
    var next = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", next ? "true" : "false");
    onChange(next, b);
  });
  return b;
}

function toggleNope(e) {
  var hiding = !isNope(e.id);
  WRITE.setInterest(e.id, hiding);
  render();
  if (hiding) toast(edt("ev:toast:hidden-find-it", "Hidden. Find it under Not Interested at the bottom of this page."));
}

/* SHARE — his request of 20 October 2026: "a share button for all of the events, so you can share a link so that
   people can sign up for an event." The link is the event's own address on the live site, built by the code that
   puts it in every volunteer email (volEventLink, netlify/lib/volcore.mjs), and it survives sign-in. On a phone the
   phone's share sheet opens; anywhere else the link is copied. If the browser will not copy, the link is put on the
   screen, selected, to copy by hand. NOTHING IS RECORDED: who shares what is behaviour (rule 5), and no flag is
   written. A director sharing an event members cannot open yet is told so in the same breath. */
function shareWords(e) {
  var st = signupState(e);
  if (st === "vol") return edf("ev:share:words-vol", "Sign up to volunteer at {name} on Badger Supports Connect.", { name: e.name });
  if (st === "open") return edf("ev:share:words-open", "Sign up for {name} on Badger Supports Connect.", { name: e.name });
  return edf("ev:share:words", "{name} on Badger Supports Connect.", { name: e.name });
}
/* what a director is told when members cannot open the link yet; "" when they can */
function shareCaveat(e) {
  if (e.status !== "published") return edt("ev:share:hidden", "Members cannot open it while the event is hidden.");
  if (isScheduled(e)) return edf("ev:share:scheduled", "Members can open it once it publishes: {when}.", { when: publishesLabel(e) });
  return "";
}
function shareEvent(was, near) {
  /* the record as the page holds it now: a sheet left open while a director pressed Hide still warns */
  var e = (S.events || []).filter(function (x) { return x.id === was.id; })[0] || was;
  var url = eventLink(e), caveat = shareCaveat(e);
  var copied = function () { toast([edt("ev:toast:link-copied", "Link copied."), caveat].filter(Boolean).join(" ")); };
  var byHand = function () {
    var box = near && near.parentNode ? near.parentNode.querySelector(".ev-share-fb") : null;
    if (!near || !near.parentNode) { toast(url); return; }
    if (!box) {
      box = h("p", { class: "ev-share-fb" },
        h("span", { data: { edit: "ev:share:by-hand" }, text: edt("ev:share:by-hand", "Copy this link:") }),
        h("input", { type: "text", readonly: "", value: url, "aria-label": edt("ev:share:by-hand", "Copy this link:"),
          on: { focus: function () { this.select(); } } }));
      near.parentNode.insertBefore(box, near.nextSibling);
    }
    var f = box.querySelector("input");
    if (f) { f.value = url; f.focus(); f.select(); }
  };
  var copy = function () {
    if (!navigator.clipboard || !navigator.clipboard.writeText) { byHand(); return; }
    navigator.clipboard.writeText(url).then(copied, byHand);
  };
  var phone = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  if (phone && navigator.share) {
    navigator.share({ title: e.name, text: shareWords(e), url: url }).then(function () { if (caveat) toast(caveat); },
      function (err) { if (!err || err.name !== "AbortError") copy(); });
    return;
  }
  copy();
}
function shareBtn(e, near, key) {
  return h("button", { class: "ev-share", type: "button", "aria-label": edf(key, "Share {name}", { name: e.name }),
    svgIcon: motionSvg("share", '<svg data-im-key="direct:share" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/>' +
            '<path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>'),
    on: { click: function () { shareEvent(e, near()); } } });
}

function toast(msg) {
  var t = document.getElementById("ev-toast");
  if (!t) { t = h("div", { id: "ev-toast", role: "status", "aria-live": "polite",
    style: "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--charcoal);color:#fff;padding:12px 18px;border-radius:8px;z-index:99;font-size:14.4px;box-shadow:var(--shadow-lift)" });
    document.body.appendChild(t); }
  t.textContent = msg; t.style.display = "block";
  /* ~4 seconds, not 2.6 (responsiveness audit, recommendation 15, 16 November
     2026): this page's own toast is the third one on the site, and "Event
     created." — the audit's own example of a result that vanished before it
     could be read — is one of its lines. The other two toasts moved to ~4 s
     with the same ruling. */
  clearTimeout(t._x); t._x = setTimeout(function () { t.style.display = "none"; }, 4000);
}

/* ==========================================================================
   component: EventsToolbar
   ONE ROW. This is the fix for the button floating in the middle of the page.
   ========================================================================== */
/* ==========================================================================
   TWO DIMENSIONS, AND THAT IS THE WHOLE FIX. 14 September 2026.

   `PENDING` AND `leaveWeekly()` WERE DELETED HERE. What they worked around: page()
   assigned S.chip and S.view to literals on every arrival, so any navigation rebuilt the
   screen from defaults; leaveWeekly() then carried ONE of the two fields across in a
   one-use object. Pressing Month from the Weekly Meetings list therefore landed on the
   ordinary Events month with Weekly Meetings off.

   AND THE MECHANISM WAS NOT WHAT IT LOOKED LIKE — worth writing down, because the fix is
   the same either way and the sentence is not. Nothing was being DESELECTED. The Month
   layer set was a separate object that defaulted off and was PRESERVED across the
   navigation: set the Weekly layer on in Month, go to the weekly list, press Month, and it
   came back on. The chip and the layer were two states that never spoke to each other.
   Verified by running the control, not by reading.

   SCOPE is what you are looking at. VIEW is how it is drawn. A control changes ONE of them
   and the other is carried, because both now live in the ADDRESS and the address is read
   rather than a default assigned.

     #/events                  all events, list          (unchanged)
     #/events/signup           sign-ups open, list       (new — it had no address at all)
     #/events/past             past events, list         (unchanged)
     #/events/weekly           weekly meetings, list     (unchanged)
     #/events/hidden           your Not Interested list  (new — it had no address at all)
     #/events/yours            your sign-ups, list       (new — QOL, 16 Nov 2026)
     #/events/month            all events, month         (new)
     #/events/weekly/month     weekly meetings, month    (new)  <- the acceptance case
     #/events/both/month       both layers, month        (new)

   PATH SEGMENTS, NOT A QUERY STRING. The router parses a hash query (ui/router.js) and
   nothing in the site consumes it — `ctx.query` is written and read nowhere, URLSearchParams
   appears zero times in repo/, and three other parse sites in app.js never strip a query. So
   a `?` grammar would be four changes; this is the grammar the router already matches, and
   literal segments beat `#/events/:id` in its most-literal-first sort, which is already how
   `#/events/weekly` wins today.

   TWO SCOPES ARE ONE-SIDED, AND BOTH ARE STATED RATHER THAN LEFT TO BE NOTICED.
   `both` is MONTH-ONLY: a month grid draws two layers, a list cannot, and his 18 August
   ruling made Weekly Meetings a destination rather than a fourth filter. Pressing List from
   it gives the Events list with the Weekly chip unpressed and one tap away — his ruling,
   13 September 2026.
   `hidden` is LIST-ONLY: a month grid of the events you have hidden from yourself is not a
   thing anybody asked for. Pressing Month from it gives the ordinary month.
   ========================================================================== */
var SCOPES     = { all: 1, signup: 1, past: 1, weekly: 1, hidden: 1, both: 1, yours: 1 };
var MONTH_ONLY = { both: 1 };
/* FOUR SCOPES ARE LIST-ONLY, AND THE REASON IS THE SAME FOR ALL FOUR: the month grid is
   drawn by monthItems(), which reads S.layers and NOTHING ELSE. It never consulted the chip
   and it still does not, which is correct — a layer is "draw this kind of thing", a list
   refinement is "show me these ones". So `#/events/past/month` would have rendered a grid
   identical to `#/events/month`, which is an address that lies. Caught by rendering the two
   and comparing them, not by reading the code.
   `past` is a time window and the grid already pages through months by itself. `signup` is a
   property of an event that a marker cannot show. `hidden` is your own Not Interested list,
   which nobody asked to see as a calendar. `yours` is your own sign-up list, the same kind
   of refinement. Pressing Month from any of the four gives the
   ordinary month, and the chip is one tap away on the way back. */
var LIST_ONLY  = { hidden: 1, past: 1, signup: 1, yours: 1 };

/* Which control to put focus back on after the address changes. A view switch is an
   in-place change as far as the person is concerned — WCAG 3.2 predictable — but it
   rebuilt the page here, and focus was landing on <main>. One module variable, written
   immediately before a press repaints or navigates, and consumed by the render that follows it. */
var FOCUS_AFTER = "";
/* ...and the address it was meant for. A target lands only on the render of that address. Back pressed
   before a Weekly Meetings navigation lands renders the list the press was made on, which draws the
   same chips — but nobody pressed one on that visit, and focus must not move by itself. The in-place
   path records the address actually in the bar after its quiet write, so a write the browser refuses
   costs the address, not focus. */
var FOCUS_HASH = "";

function evLayers(scope) {
  if (scope === "weekly") return { events: false, weekly: true };
  if (scope === "both")   return { events: true,  weekly: true  };
  return { events: true, weekly: false };
}

/* MERGE, NEVER REBUILD. The one rule this whole batch exists to state. */
function evMerge(cur, change) {
  var scope = change.scope || cur.scope;
  var view  = change.view  || cur.view;
  if (MONTH_ONLY[scope] && view !== "month") scope = "all";
  if (LIST_ONLY[scope]  && view !== "list")  scope = "all";
  return { scope: scope, view: view };
}

function evWrite(st) {
  var h = "#/events";
  if (st.scope !== "all") h += "/" + st.scope;
  if (st.view === "month") h += "/month";
  return h;
}

/* Change one dimension. Everything on this page that changes scope or view goes through here,
   so there is one writer and the address can never disagree with the screen — which is the
   defect this same session fixed on Resources from the other direction.

   IN PLACE, EXCEPT ON THE WAY INTO OR OUT OF WEEKLY MEETINGS. 14 September 2026, from the review
   of this batch. It used to navigate on every press, and a navigation is a whole new page: the
   router mounts an empty one, refetches events and the directory, scrolls to the top and adds a
   Back step — for a chip. On the address it was already on it called page() instead, which points
   ROOT at a node nothing ever mounts, so every in-place control after it (the month arrows, Today,
   Not Interested, a director's Save) painted off-screen until something navigated.
   The plan's acceptance item 6 is that the date anchor, focus and scroll survive a transition that
   stays in the same context, and the house pattern for that already exists: setHashQuiet() is
   replaceState, which fires no hashchange and renders nothing — findFilterChanged() on Resources
   makes the same call for the same reason. So a press repaints this page and quietly rewrites the
   address. It NAVIGATES only when the scope crosses into or out of Weekly Meetings on the list —
   the Weekly Meetings chip — because his
   18 August ruling made that list a destination rather than a filter, and a destination is
   somewhere Back returns from. List and Month inside Weekly Meetings stay in the context they
   are in and repaint in place, which is also what keeps a held or
   repeated key from turning into a string of page loads. */
function evCrossesWeekly(cur, next) {
  return (cur.scope === "weekly") !== (next.scope === "weekly") &&
    ((cur.scope === "weekly" && cur.view === "list") || (next.scope === "weekly" && next.view === "list"));
}
function evGo(change, focusSel) {
  var cur = { scope: S.chip, view: S.view };
  var next = evMerge(cur, change);
  var h = evWrite(next);
  FOCUS_AFTER = focusSel || ""; FOCUS_HASH = h;
  if ((location.hash || "") !== h && evCrossesWeekly(cur, next)) { H().go(h); return; }
  S.chip = next.scope;
  S.view = next.view;
  S.layers = evLayers(S.chip);
  if ((location.hash || "") !== h && H().setHashQuiet) H().setHashQuiet(h);
  FOCUS_HASH = location.hash || "";
  render();
}

function toolbar() {
  var bar = h("div", { class: "ev-toolbar" });

  /* RADIOGROUP, NOT A GROUP OF TOGGLES. 14 September 2026. List and Month are one
     mutually exclusive choice about how the same events are drawn, which is the ARIA
     radio pattern; `aria-pressed` says "this button is in a pressed state" and describes
     two independent toggles that happen to look related. A screen reader now announces
     "1 of 2" and arrow keys mean something. Checked before changing it: no gate asserts
     aria-pressed on [data-ev-view] or [data-lview]. gates/roundtrip.mjs names the attribute for
     Training's .item-check and for this page's filter and layer chips — the chips went on
     15 Nov 2026, so that calibration names controls that no longer exist; its
     continuity-view-switch-keys flow proves the keys and the chosen style.
     AND THE TWO WORDS GET KEYS. "List" and "Month" were bare literals: unreachable on the
     page and invisible to the copy sheet, which scans for the key helpers by name. */
  var seg = h("div", { class: "ev-seg seg-v1", role: "radiogroup",
    "aria-label": edt("events:view:label", "How to show the events") });
  [["list", edt("ev:toolbar:list", "List")], ["month", edt("ev:toolbar:month", "Month")]].forEach(function (o) {
    add(seg, h("button", { type: "button", role: "radio",
      "aria-checked": S.view === o[0] ? "true" : "false",
      /* A VIEW SWITCH NEVER NAVIGATES. List and Month change how the same scope is
         drawn — Weekly Meetings included, since #/events/weekly/month exists — so
         they repaint in place and rewrite the address (see evGo). */
      "data-ev-view": o[0],
      /* ONE DIMENSION CHANGES. The scope rides along in the address, which is the whole
         acceptance case: from #/events/weekly this goes to #/events/weekly/month and
         Weekly Meetings is still the only layer drawn. */
      /* EV-13 — a super admin can have the month start with Weekly Meetings drawn: Month pressed from the list then
         opens #/events/both/month. From the Weekly Meetings list it stays on them, and an address typed or followed
         still draws exactly what it names. */
      on: { click: function () {
        var ch = { view: o[0] };
        if (o[0] === "month" && S.view === "list" && S.chip !== "weekly" && evSet("weeklyMeetingsInMonth") === "on") ch.scope = "both";
        evGo(ch, "[data-ev-view='" + o[0] + "']");
      } } },
      h("span", { "data-edit": "events:view:" + o[0], text: edt("events:view:" + o[0], o[1]) })));
  });
  /* THE KEYS THE ROLE PROMISES. components.js radioKeys(), one copy shared with Links' Board/List:
     one Tab stop, and the arrow keys, Home and End choose through the click handler above. */
  if (C().radioKeys) C().radioKeys(seg);
  add(bar, seg);
  if (S.view === "list") {
    var findIn = h("input", { type: "search", class: "ev-find", id: "ev-find", autocomplete: "off",
      value: S.find || "", placeholder: edt("ev:toolbar:find", "Find Events"),
      "aria-label": edt("ev:toolbar:find", "Find Events") });
    findIn.addEventListener("input", function () { S.find = findIn.value; render(); var f = document.getElementById("ev-find"); if (f) { f.focus(); var v = f.value; try { f.setSelectionRange(v.length, v.length); } catch (err) {} } });
    add(bar, findIn);
  }
  /* the hairline, only when there is a second group to separate from */
  if (S.view === "list") add(bar, h("span", { class: "ev-tbdiv", "aria-hidden": "true" }));

  if (S.view === "list") {
    /* THE SCOPE CHIPS ARE GONE — 15 Nov 2026, when he removed the filter chips site-wide.
       The list opens on All Events; Past Events is reached by the foot's Previous Events
       button and by the #/events/past address. Sign-Ups Open kept only its address — no
       control led to it — until 16 Nov 2026, when he ruled it back as a button in the
       foot beside Previous Events (see foot()).
       Not Interested stays pinned at the foot, because it is a way back rather than a way
       to browse. */
    /* WEEKLY MEETINGS IS A DESTINATION, NOT A FILTER — his ruling, 18 Aug: its
       own view, in a different colour so it does not read as a way of filtering
       the same list. Red, because that is already the site's "this is a control,
       not a state" colour and it spends no ownership hue. It sat inside the Filter
       dialog beside the scope chips until the dialog went with them; it is on the bar
       itself now, because it is the only route to the Weekly Meetings list. */
    add(bar, h("button", { class: "chip chip-alt", type: "button", "data-key": "events:chip:weekly",
      "aria-pressed": S.chip === "weekly" ? "true" : "false",
      /* IA-L3 — the chip GOES somewhere now. It is the only control on this bar
         that is a destination rather than a state, which is what his 18 August
         ruling made it. Pressed from another scope it navigates to the Weekly
         Meetings list; pressed again on its own list it navigates back to All
         Events — it is a toggle, as the Month chip and the Not Interested chip
         already are. Until 20 November 2026 the second press only repainted
         this list, so there was no way to unclick it (reported by Nicholas). */
      "data-ev-scope": "weekly",
      /* The close is guarded: DLG stays null until the first event dialog is built
         (ensureDialog), and this chip sits on the page, not in that dialog — the
         unguarded DLG.close() threw on a fresh visit and the press did nothing at
         all (reported by Nicholas, 16 Nov 2026). */
      on: { click: function () { if (DLG) DLG.close(); evGo({ scope: S.chip === "weekly" ? "all" : "weekly" }, "[data-ev-scope='weekly']"); } } },
      h("span", { data: { edit: "ev:toolbar:weekly-meetings" }, text: edt("ev:toolbar:weekly-meetings", "Weekly Meetings") })));
  }
  /* NO EMPTY SPACER IN MONTH VIEW. An empty <div class="ev-chips"> used to sit
     here purely to push the button right; margin-left:auto does that without
     an element, and the empty one was half of the dead space he was seeing. */

  /* ADD EVENT IS NOT ON THIS BAR ANY MORE — see addEventBtn() and the head below.
     §10 R9 is explicit that a single page-level action belongs ON the title row, and
     this one spent its life at the far end of the toolbar held there by margin-left:auto,
     which is the "button floating in the middle of the page" this component was built to
     fix in the first place. It is in the header's actions slot now, where Resources keeps
     its count and Links its pencil, and the toolbar is only controls again. */
  return bar;
}

/* THE PRIMARY ACTION. Filled red, glowing, and it opens the WIZARD — his ruling,
   18 Aug 2026. The long form is reachable from inside it and keeps everything typed. */
function addEventBtn() {
  return h("button", { class: "btn btn-primary ev-primary", type: "button", "data-key": "events:act:add",
    on: { click: function () { openWizard(null); } } },
    h("span", { "data-edit": "events:act:add", text: edt("events:act:add", "Add Event") }));
}

/* ==========================================================================
   component: EventsList — the next-three rail, the month drop-downs, the foot
   ========================================================================== */
function visible() {
  var out = S.events.filter(function (e) {
    if (!isAdmin() && e.status !== "published") return false;
    if (S.chip !== "hidden" && isNope(e.id) && !isAdmin()) return false;
    return true;
  });
  if (S.find && S.find.trim()) {
    var fq = S.find.trim().toLowerCase();
    out = out.filter(function (e) {
      return [e.name, typeLabel(e.type), evPlace(e.location)].join(" ").toLowerCase().indexOf(fq) !== -1;
    });
  }
  if (S.chip === "past")   return out.filter(isPast);
  if (S.chip === "hidden") return out.filter(function (e) { return isNope(e.id); });
  out = out.filter(function (e) { return !isPast(e); });
  /* THE SIGN-UPS OPEN CHIP never carries a closed event, for any role: a cancelled or ended
     event draws no sign-up on its card, so it cannot sit under a filter that promises one. */
  if (S.chip === "signup") return out.filter(function (e) { return signupState(e) === "open" && e.status !== "cancelled" && e.status !== "ended"; });
  /* YOURS READS SIGN-UP RECORDS ONLY — his correction, 16 Nov 2026. e.vol.mine is the
     count of the member's active rows in vol_signups, attached by the server to every
     event in the list payload, and it is the one in-Connect sign-up record there is.
     An event whose sign-up lives on a spreadsheet (signupMode "open") keeps no record
     here — pressing its link is a badge counter, not a sign-up — so it never appears
     in Yours, and no placeholder stands in for it. */
  if (S.chip === "yours") return out.filter(function (e) { return !!(e.vol && e.vol.mine); });
  return out;
}

function rail(list) {
  if (S.chip !== "all" || !list.length) return null;
  /* A TAB HEADING (3 October 2026) — the treatment he chose for every section heading. */
  var wrap = h("section", { class: "evr-rail" }, h("div", { class: "tab-head" }, h("h2", { data: { edit: "ev:rail:coming-up" }, text: edt("ev:rail:coming-up", "Coming Up") })));
  var ul = h("ul");
  /* COMING UP OPENS THE EVENT — his instruction, 16 September 2026. The three cards showed a
     date, a name and a room and did nothing when pressed, which on a rail that looks exactly
     like the cards below it reads as a broken card rather than as a summary.

     IT CALLS openDetails(), THE POP-UP THIS PAGE ALREADY HAS. Not a second dialog and not a
     second list of facts: the same sheet the card below opens, so when a field is added to an
     event there is one place it appears. Home carries its own copy of this shape because app.js
     and this file cannot import each other; here they can, so there is no excuse for a third.

     A BUTTON, NOT A CLICKABLE <li>. A div with a click handler is invisible to a keyboard and
     unnamed to a screen reader; a button is reachable by Tab, fires on Enter and Space for
     free, and carries the accessible name below. `type` matters — a bare button inside anything
     that ever becomes a form submits it.

     THE NAME SAYS WHAT OPENS, not "Coming Up card 1". "Open Student Supporter Training" is the
     sentence somebody needs in order to decide whether to press it.

     AND IT DECLINES WHILE SOMEBODY IS EDITING, the rule Home's copy already follows: these
     words carry edit keys, so in edit mode a press belongs to the editor placing a caret. */
  list.slice(0, 3).forEach(function (e) {
    var p = ymd(e.date), t1 = t12(e.start);
    var btn = h("button", { class: "evr-railbtn", type: "button",
      "aria-label": edf("ev:rail:open", "Open {name}", { name: e.name }),
      on: { click: function () { /* SK3OCT-3 — editing() lives inside app.js and was never in scope here; the edit layer publishes it */ if (window.EDIT_LAYER && EDIT_LAYER.editing()) return; openDetails(e, false, { scroll: true }); } } });
    add(btn, h("p", { class: "d", text: (p ? fmtWhen(e.date) : "") + (t1 ? " \u00b7 " + t1.h + " " + t1.ap : "") }));
    add(btn, h("p", { class: "t", text: e.name }));
    add(btn, h("p", { class: "w", text: evPlace(e.location) }));
    add(ul, h("li", { class: ownClass(e.team) }, btn));
  });
  add(wrap, ul);
  return wrap;
}

function listView() {
  var list = visible().slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  var frag = document.createDocumentFragment();
  add(frag, rail(list));

  if (!list.length) {
    var hk, ht, bk, bt;
    if (S.chip === "hidden") {
      hk = "ev:list-view:nothing-hidden"; ht = edt("ev:list-view:nothing-hidden", "Nothing Hidden");
      bk = "ev:list-view:events-you-hide-from-your-own"; bt = edt("ev:list-view:events-you-hide-from-your-own", "Events you hide from your own list will show here.");
    } else if (S.chip === "yours") {
      hk = "ev:list-view:no-sign-ups-yet"; ht = edt("ev:list-view:no-sign-ups-yet", "No Sign-Ups Yet");
      bk = "ev:list-view:events-you-sign-up-for-in"; bt = edt("ev:list-view:events-you-sign-up-for-in", "Events you sign up for in Connect will show here.");
    } else {
      hk = "ev:list-view:no-events-here-yet"; ht = edt("ev:list-view:no-events-here-yet", "No Events Here Yet");
      bk = "ev:list-view:events-show-here-as-soon-as"; bt = edt("ev:list-view:events-show-here-as-soon-as", "Events show here as soon as a director publishes one.");
    }
    add(frag, h("div", { class: "ev-empty" },
      h("h2", { data: { edit: hk }, text: ht }),
      h("p", { data: { edit: bk }, text: bt })));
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
    var ul = h("ul");
    var seatHere = false;
    byMonth[k].forEach(function (e) {
      var li = h("li", {}, eventCard(e));
      /* THE OPEN PANEL (Treatment A) is re-seated under its card on every redraw, the same node
         each time, so what is in it — a sign-up's answer, a half-finished change — survives the
         reload the redraw came from. Its month fold opens for it. */
      if (INLINE && INLINE.id === e.id) { add(li, INLINE.node); seatHere = true; }
      add(ul, li);
    });
    var d = h("details", { class: "ev-month", open: i === 0 || seatHere || S.openMonths[k] ? "" : null });
    d.addEventListener("toggle", function () { if (d.open) S.openMonths[k] = true; else delete S.openMonths[k]; });
    add(d, h("summary", {},
      h("span", { class: "car", "aria-hidden": "true", text: "›" }),
      h("span", { class: "em", "aria-hidden": "true", text: MONTH_EMOJI[mo - 1] }),
      h("span", { text: MONTH[mo - 1] + " " + yr }),
      h("span", { class: "n", text: String(byMonth[k].length) })));
    add(d, ul);
    add(frag, d);
  });
  return frag;
}

/* THE SPLIT ROW — 8 December 2026, his pick of the three filter-row options
   (Option 2, split row). The four views are four separate chips, each its own
   outline; the Previous Events count rides as a badge inside its chip instead
   of spelled into the label ("Previous Events: 29 events" is gone); and the
   spreadsheet link is set apart at the right as a solid button, behind a
   spacer — it is a destination, not a fifth view, and the row no longer
   dresses it as one. What each control DOES is unchanged from the row it
   replaces: the same scopes, the same data-keys, the same hide rules (a
   view's chip is not drawn on the list it opens, Previous Events is not
   drawn at zero, the spreadsheet stays a director's link). */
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
    /* YOURS — QOL, 16 Nov 2026. The events the signed-in member is signed up for,
       gathered in one list; before this, the only way to check was opening each
       event. It reads sign-up records only (see visible()). Like Previous Events
       it is not drawn on the list it opens, and focus follows that button's rule:
       to the List/Month switch. */
    (S.chip !== "yours") ? h("button", { class: "chip", type: "button",
      "data-key": "events:chip:yours",
      text: edt("ev:foot:yours", "Yours"),
      on: { click: function () { evGo({ scope: "yours" }, ".ev-seg button"); } } }) : null,
    (past && S.chip !== "past") ? h("button", { class: "chip", type: "button",
      "data-key": "events:chip:pastcount",
      /* THE ADDRESS FOLLOWS IT NOW. It used to set the scope in place and re-render, which left
         the address saying #/events while the screen showed past events — the same
         address-disagrees-with-screen defect this session fixed on Resources. Focus goes to the
         List/Month switch, because this button is not drawn on the list it opens. (It went to
         the Past Events chip until the scope chips were removed on 15 Nov 2026.) */
      on: { click: function () { evGo({ scope: "past" }, ".ev-seg button"); } } },
      h("span", { text: edt("ev:foot:previous-events", "Previous Events") }),
      h("span", { class: "n", text: String(past) })) : null,
    /* SIGN-UPS OPEN, BACK AS A BUTTON — 16 Nov 2026, his ruling on the filter-removal
       audit. The scope chips went on 15 Nov 2026 and this one stranded its address:
       #/events/signup still filtered the list and no control anywhere led to it. It sits
       beside Previous Events and follows that button's rules exactly — it is not drawn
       on the list it opens (so focus goes to the List/Month switch, as above), and it
       carries no count: past events are hidden by the default list and need a count to
       be findable, while sign-up-open events are already on it. The label is the removed
       chip's own key, restored with the button. */
    (S.chip !== "signup") ? h("button", { class: "chip", type: "button",
      "data-key": "events:chip:signup",
      text: edt("ev:toolbar:sign-ups-open", "Sign-Ups Open"),
      on: { click: function () { evGo({ scope: "signup" }, ".ev-seg button"); } } }) : null,
    h("button", { class: "chip chip-alt", type: "button", "data-key": "events:chip:nope",
      "aria-pressed": S.chip === "hidden" ? "true" : "false",
      "data-ev-scope": "hidden",
      /* "nope" WAS RENAMED TO "hidden" FOR THE ADDRESS and nowhere else — the address is the
         one place this value is read by a person. Same reasoning as the button above. */
      on: { click: function () { evGo({ scope: S.chip === "hidden" ? "all" : "hidden" }, "[data-ev-scope='hidden']"); } } },
      h("span", { text: edt("ev:chip:not-interested", "Not Interested"), data: { edit: "ev:chip:not-interested" } }),
      n ? h("span", { class: "n", text: String(n) }) : null),
    /* THE SPACER, and behind it the one destination that is not a view, in the
       solid button dress — set apart at the right, 8 December 2026. */
    h("span", { class: "sp" }),
    isAdmin() ? h("a", { data: { edit: "ev:foot:events-spreadsheet-and-history" }, class: "btn btn-secondary btn-compact", href: "#/admin/events",
      "data-key": "events:one:panel", text: edt("ev:foot:events-spreadsheet-and-history", "Events Spreadsheet and History"),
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

/* AD2-3, 5 October 2026 — OPEN AGENDA ON EVERY WEEKLY MEETING, FROM THAT MEETING'S OWN LINK. A weekly meeting
   stores its own `agendas` address (WK_COLS, both halves) and until now no screen read it: every card opened the
   site's one saved Agendas link instead. The reading recorded in the queue: the meeting's own link when it holds one,
   otherwise the site's saved Agendas link (links registry `agenda`, what the card opened before) — neither is a guess.
   Only an https address is ever drawn as a link, whatever a file import stored. With no link a member sees nothing;
   a director, who can set it, sees that it is missing and where to set it. One helper, drawn by every card and by the
   meeting's pop-up, so no entry point copies it. */
function wkAgendaUrl(w) {
  var own = String((w && w.agendas) || "").trim();
  if (/^https:\/\/\S+$/i.test(own)) return own;
  return (H().linkUrl && H().linkUrl("agenda")) || "";
}
function agendaLink(w) {
  var url = wkAgendaUrl(w);
  if (url) return h("div", { class: "ev-hero-acts" },
    h("a", { class: "btn btn-secondary btn-compact", href: url, target: "_blank", rel: "noopener noreferrer" },
      h("span", { data: { edit: "ev:wk:agenda" }, text: edt("ev:wk:agenda", "Open Agenda") }), newTab()));
  if (!isAdmin()) return null;
  return h("p", { class: "ev-wk-noagenda" },
    h("span", { data: { edit: "ev:wk:no-agenda" }, text: edt("ev:wk:no-agenda", "No agenda link set.") }), " ",
    h("a", { href: "#/admin/eventweekly", data: { edit: "ev:wk:set-agenda" }, text: edt("ev:wk:set-agenda", "Set It in Weekly Meetings") }));
}

/* WM-1, points 2 and 3 as built 11 November 2026 (his split ruling): a weekly record may be
   hidden, and may carry an end date (`until`). A hidden meeting is drawn nowhere a member
   looks, and neither is one whose end date has passed its last occurrence. Admin surfaces
   read the record unfiltered — the admin list and the editors are where a hidden or ended
   meeting is found again, restored or extended. */
function wkNextIso(w) {
  var p = nextOn(w.day);
  return p ? (p.y + "-" + String(p.mo).padStart(2, "0") + "-" + String(p.d).padStart(2, "0")) : "";
}
function wkDrawn(w) {
  if (!w || w.hidden) return false;
  if (w.until && wkNextIso(w) > w.until) return false;
  return true;
}
function wkDateShown(iso) {
  var p = String(iso || "").split("-").map(Number);
  if (p.length !== 3 || !p[0]) return String(iso || "");
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString("en-US",
    { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function weeklySection() {
  var mine = AREA_TEAM[S.myArea] || "";
  var live = S.weekly.filter(wkDrawn);
  var hero = live.filter(function (w) { return w.team === mine; })[0] || null;
  var rest = live.filter(function (w) { return w !== hero; });
  var sec = h("section", { class: "ev-wk" });

  /* ONE LEAD CONTACT, LABELLED. The band used to carry an unlabelled row of
     name pills, which said nothing about what those people were to the
     meeting. It is one field now, it says what it is, and a director can
     change it in place. */
  function leadRow(w) {
    var box = h("div", { class: "ev-lead" });
    add(box, h("span", { data: { edit: "ev:lead-row:lead-contact" }, class: "k", text: edt("ev:lead-row:lead-contact", "Lead contact") }));
    var L = psgLead(w);
    if (L) {
      if (L.state === "assigned") add(box, h("span", { class: "v", text: L.name }));
      else if (isAdmin()) { add(box, h("span", { class: "v none", text: psgLeadText(L) })); if (L.state !== "loading") add(box, psgFixLink()); }
      else add(box, h("span", { data: { edit: "ev:lead-row:not-set" }, class: "v none", text: edt("ev:lead-row:not-set", "Not set") }));
      return box;
    }
    var nm = personName(w.lead);
    if (!nm) add(box, h("span", { data: { edit: "ev:lead-row:not-set" }, class: "v none", text: edt("ev:lead-row:not-set", "Not set") }));
    else add(box, h("span", { class: cx("v", !w.leadConfirmed && "guess"),
      text: nm + (w.leadConfirmed ? "" : edt("ev:lead-row:not-confirmed", " · not confirmed")) }));
    if (isAdmin()) {
      add(box, h("button", { class: "ev-pencil-sm", type: "button",
        "aria-label": edf("ev:lead-row:change-the-lead-contact-for", "Change the lead contact for {dir}", { dir: w.dir }),
        svgIcon: motionSvg("pencil", '<svg data-im-key="direct:pencil" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
              'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>'),
        on: { click: function () { editLead(w); } } }));
    }
    return box;
  }

  function heroCard(w, kicker, isMine) {
    var p = nextOn(w.day), t1 = t12(w.start), t2 = t12(w.end);
    return h("div", { class: cx("ev-hero", ownClass(w.team), isMine && "is-mine") },
      h("img", { class: "wm", src: LANDMARK[teamStem(w.team)] || LANDMARK.observatory,
        alt: "", "aria-hidden": "true" }),
      h("div", { class: "ev-hero-when" },
        h("span", { data: { edit: "ev:hero-card:next" }, class: "lead", text: edt("ev:hero-card:next", "Next") }),
        h("span", { class: "dow", text: p ? DOW[dowOf(p)] : "" }),
        h("span", { class: "dnum", text: p ? String(p.d) : "" }),
        h("span", { class: "mon", text: p ? MONTH[p.mo - 1].slice(0, 3) : "" })),
      h("div", { class: "ev-hero-body" },
        h("p", { class: "ev-hero-kicker" },
          h("span", { "aria-hidden": "true", text: "↻" }),
          h("span", { text: kicker })),
        h("h3", { class: "ev-hero-title", text: w.dir }),
        h("p", { class: "ev-hero-facts" },
          h("b", { text: edf("ev:wk:when", "{day}s, {from} to {to}", {
            day: w.day, from: t1 ? t1.h + " " + t1.ap : "", to: t2 ? t2.h + " " + t2.ap : "" }) }),
          h("span", { text: evPlace(w.where) })),
        leadRow(w),
        /* TWO CONTROLS USED TO SIT HERE AND NEITHER OF THEM DID ANYTHING. IA-L3, 3 September
           2026. "Open Agendas" was href="#" with a click handler that raised a toast saying
           the link lived somewhere else; "Edit Meeting" was a <button> with no handler at all,
           because the editor behind it (WM-1 in QUEUE.md) is not built.
           EDIT MEETING IS GONE. A control with nothing behind it is worse than its absence:
           a director presses it, nothing happens, and they cannot tell that from a fault.
           OPEN AGENDAS IS A REAL LINK, resolved through the link registry by id — the same
           `agenda` entry the Links list draws — so the address is stored once, a super admin
           can change or hide it, and no address is typed into this file. If the registry has
           no readable agendas entry the button is not drawn at all. */
        agendaLink(w)));
  }

  /* YOURS FIRST, and it is the only one under its own heading. On its own view
     there is room to show the rest as real cards rather than a folded strip —
     the hero still leads because it is first and it is the one named. */
  if (hero) {
    /* The tab over YOUR meeting wears that directorate's colour, as the card under it does —
       colour is ownership, and this heading names an owner. */
    add(sec, h("div", { class: cx("tab-head tab-own", ownClass(hero.team)) }, h("h2", { class: "ev-wk-head", text: hero.dir })));
    add(sec, heroCard(hero, edt("ev:weekly-section:your-weekly-meeting", "Your weekly meeting"), true));
  }
  if (rest.length) {
    add(sec, h("div", { class: "tab-head", style: "margin-top:var(--s6)" }, h("h2", { data: { edit: "ev:weekly-section:all-directorates" }, class: "ev-wk-head", text: edt("ev:weekly-section:all-directorates", "All Directorates") })));
    var grid = h("div", { class: "ev-wk-grid" });
    /* AM12-7 — a keyed template, so "meets weekly" is a director's words to change (it was three bare words) */
    rest.forEach(function (w) { add(grid, heroCard(w, edf("ev:weekly-section:meets-weekly", "{team} meets weekly", { team: w.dir }), false)); });
    add(sec, grid);
  }
  /* AN EMPTY STATE, because on the live site this list starts empty — weekly
     meetings are a new record type and nobody has entered one yet. Without
     this the green chip opened a blank page, which reads as broken rather than
     as new. Found by running the folded site, not the preview: the preview's
     fixtures always have six. */
  if (!hero && !rest.length) {
    add(sec, h("div", { class: "ev-empty" },
      h("h2", { data: { edit: "ev:weekly-section:no-weekly-meetings-yet" }, text: edt("ev:weekly-section:no-weekly-meetings-yet", "No Weekly Meetings Yet") }),
      h("p", { data: { edit: (isAdmin()) ? "ev:weekly-section:add-each-team-s-standing-meeting" : "ev:weekly-section:standing-team-meetings-will-show-here" }, text: isAdmin()
        ? edt("ev:weekly-section:add-each-team-s-standing-meeting", "Add each team's standing meeting in Admin › Events › Weekly Meetings and it will show here, yours first.")
        : edt("ev:weekly-section:standing-team-meetings-will-show-here", "Standing team meetings will show here once a director adds them.") })));
  }
  return sec;
}

/* Changing the lead is a one-field pop-up, searchable against the roster, and
   choosing somebody CONFIRMS them — an inferred name stops being inferred the
   moment a person says so. */
function editLead(w) {
  var chosen = w.lead;
  var box = h("div", {});
  var q = h("input", { type: "text", placeholder: edt("ev:edit-lead:search-the-roster", "Search the roster"), "aria-label": edt("ev:edit-lead:search-the-roster", "Search the roster") });
  add(box, section(edt("ev:edit-lead:find-a-person", "Find a person"), q, { key: "ev:edit-lead:find-a-person" }));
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
    add(list, bigChoice({ class: "mini newone", on: chosen === "", glyph: "—", title: edt("ev:edit-lead-paint:nobody-yet", "Nobody yet"),
      onClick: function () { chosen = ""; paint(); } }));
  }
  q.addEventListener("input", paint);
  paint();
  dialog(edf("ev:edit-lead:lead-contact", "Lead contact — {dir}", { dir: w.dir }), box, [
    h("button", { data: { edit: "ev:edit-lead:save" }, class: "btn btn-primary", type: "button", text: edt("ev:edit-lead:save", "Save"), on: { click: function () {
      w.lead = chosen;
      w.leadConfirmed = !!chosen;      /* somebody chose it, so it is confirmed */
      WRITE.saveWeekly(w);
      DLG.close(); toast(chosen ? edt("ev:edit-lead-click:lead-contact-set", "Lead contact set.") : edt("ev:edit-lead-click:lead-contact-cleared", "Lead contact cleared.")); render();
    } } }),
    closeBtn(edt("ev:edit-lead:cancel", "Cancel"), "ev:edit-lead:cancel")], null, { wide: true, roomy: true, icon: "i-user" });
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

/* ---- the preview a marker HOVERS ---------------------------------------
   TWO THINGS, NOT ONE, from 20 August 2026 on his instruction: "it should
   appear as a pop up when you click on it, the hover information is fine, but
   the hover information doesn't need the open button, the pop up should have
   sign up button, similar to how it is in the list view."

     HOVER (and keyboard focus) -> this preview. It TELLS and it does not ask:
     what it is, what it is called, when, where, whether sign-ups are open. No
     button. A control inside a card that vanishes when the pointer leaves it
     is a control nobody can reach, which is what the "Open" button here was.

     CLICK (and Enter) -> openItem(), the same pop-up the list view opens, with
     the same full-width Sign Up button. One pop-up for an event everywhere on
     this page, so the month, the agenda and the list cannot drift apart.

   The preview is therefore supplementary, not the only door: everything in it
   is in the pop-up, so it is role="tooltip" and no longer role="dialog", and
   the marker advertises the pop-up with aria-haspopup rather than claiming an
   expanded state it does not have.                                        */
var PEEK = null;
function closePeek() {
  if (!PEEK) return;
  if (PEEK.btn) PEEK.btn.removeAttribute("aria-describedby");
  if (PEEK.el && PEEK.el.parentNode) PEEK.el.parentNode.removeChild(PEEK.el);
  PEEK = null;
}
function openPeek(btn, item) {
  closePeek();
  if (item.w) {                       /* a weekly meeting, not an event */
    var a = t12(item.w.start), b = t12(item.w.end);
    var card = h("div", { class: cx("ev-peek", ownClass(item.w.team)), role: "tooltip", "aria-label": item.w.dir },
      h("p", { class: "kind" }, h("i", { "aria-hidden": "true" }), h("span", { data: { edit: "ev:open-peek:weekly-meeting" }, text: edt("ev:open-peek:weekly-meeting", "Weekly meeting") })),
      h("p", { class: "nm", text: item.w.dir }),
      h("p", { class: "wh", text: edf("ev:wk:when", "{day}s, {from} to {to}", {
        day: item.w.day, from: a ? a.h + " " + a.ap : "", to: b ? b.h + " " + b.ap : "" }) }),
      h("p", { class: "lo", text: evPlace(item.w.where) }));
    place(card, btn);
    return;
  }
  var e = item.e, p = ymd(e.date), t1 = t12(e.start), t2 = t12(e.end), st = signupState(e);
  var peek = h("div", { class: cx("ev-peek", ownClass(e.team)), role: "tooltip", "aria-label": e.name },
    h("p", { class: "kind" }, h("i", { "aria-hidden": "true" }), h("span", { text: typeLabel(e.type) })),
    h("p", { class: "nm", text: e.name }),
    h("p", { class: "wh", text: (p ? DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] : "") +
      (t1 ? ", " + t1.h + " " + t1.ap : edt("ev:open-peek:all-day", ", all day")) + (t2 ? " to " + t2.h + " " + t2.ap : "") }),
    h("p", { class: "lo", text: evPlace(e.location) }),
    e.description ? h("div", { class: "ds", sanitizedHtml: e.description }) : null,
    h("div", { class: "ft" },
      h("span", { class: cx("pill", "pill-" + volPill(st)), data: { edit: signupKey(st) }, text: signupLabel(st) })));
  place(peek, btn);

  function place(node, anchor) {
    document.body.appendChild(node);
    var r = anchor.getBoundingClientRect(), n = node.getBoundingClientRect();
    var left = Math.min(Math.max(8, r.left), window.innerWidth - n.width - 8);
    var top = r.bottom + 8;
    if (top + n.height > window.innerHeight - 8) top = Math.max(8, r.top - n.height - 8);
    node.style.left = left + "px"; node.style.top = top + "px";
    node.id = "ev-peek-live";
    anchor.setAttribute("aria-describedby", "ev-peek-live");
    PEEK = { el: node, btn: anchor };
  }
}
document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closePeek(); });
window.addEventListener("scroll", closePeek, true);

/* wire() — POINTER AND FOCUS PREVIEW, CLICK AND ENTER OPEN. Every marker in
   the month grid and every row in the agenda uses this one function, so the two
   views cannot answer a click differently. A phone has no hover at all: there
   the tap goes straight to the pop-up, which is the whole record, so nothing
   that only lived in the preview is lost. */
function wire(b, item) {
  b.addEventListener("click", function () { closePeek(); openItem(item); });
  b.addEventListener("mouseenter", function () { openPeek(b, item); });
  b.addEventListener("focus", function () { openPeek(b, item); });
  b.addEventListener("mouseleave", function () { if (document.activeElement !== b) closePeek(); });
  b.addEventListener("blur", function () { closePeek(); });
}

/* ONE DOOR FOR BOTH RECORD TYPES. An event opens the pop-up the list view
   opens — same header, same Sign Up button, same director controls. A weekly
   meeting has no such sheet because it is configuration rather than an
   occasion, so it opens the small pop-up below instead of opening nothing. */
function openItem(item) {
  if (item.e) { openDetails(item.e, false, { scroll: true }); return; }
  openWeeklyDetails(item.w);
}

/* THE WEEKLY MEETING POP-UP. Four facts and a close, in the team's colour. It
   carries no Sign Up button because a weekly meeting has nothing to sign up
   to — the pop-up says what it is instead of showing a control switched off. */
function openWeeklyDetails(w) {
  /* PSG-2 — a group's pop-up carries its people, and the people arrive with
     the load above. A press that lands before that read does not get a
     pop-up without them: the read finishes, then the same door opens. */
  if (w.kind === "psg" && !S.psgDetail && H().psgDetail) {
    H().psgDetail().then(function (m) { S.psgDetail = m || {}; openWeeklyDetails(w); },
      function () { S.psgDetail = {}; openWeeklyDetails(w); });
    return;
  }
  var a = t12(w.start), b = t12(w.end);
  var body = h("div", { class: cx("ev-sheet", ownClass(w.team)) });
  var band = h("div", { class: "ev-sheet-band" },
    h("button", { class: "ev-x ev-sheet-close", type: "button", "aria-label": edt("ev:open-weekly-details:close", "Close"), text: "\u2715",
      on: { click: function () { DLG.close(); } } }),
    h("p", { data: { edit: "ev:open-weekly-details:weekly-meeting" }, class: "kind", text: edt("ev:open-weekly-details:weekly-meeting", "Weekly meeting") }),
    h("h3", { text: w.dir }));
  add(band, h("p", { class: "when" },
    h("span", { class: "d", text: edf("ev:open-weekly-details:every", "Every {day}", { day: w.day }) }),
    h("span", { class: "t", text: a ? a.h + " " + a.ap + (b ? " \u2013 " + b.h + " " + b.ap : "") : edt("ev:open-weekly-details:all-day", "All day") })));
  add(band, h("p", { class: "where" },
    h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-pin"/></svg>' }),
    h("span", { text: evPlace(w.where) })));
  add(body, band);
  dressSheet(band, w.team, "i-users", "");
  var main = h("div", { class: "ev-sheet-main" });
  add(main, h("div", { class: "ev-note is-open" },
    h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>' }),
    h("div", { class: "gr" },
      h("p", { class: "t", "data-edit": "ev:weekly:turn-up", text: edt("ev:weekly:turn-up", "Open to All") }),
      h("p", { class: "s", "data-edit": "ev:weekly:turn-up-s", text: edt("ev:weekly:turn-up-s", "Have questions? Ask a Director") }))));
  var ag = agendaLink(w);                              /* AD2-3 — the same Open Agenda the meeting's card carries */
  if (ag) add(main, ag);
  if (w.kind === "psg") addPsgPanels(main, w);
  add(body, main);
  dialog(w.dir, body, [closeBtn(edt("ev:open-weekly-details:close", "Close"), "ev:open-weekly-details:close")], null, { bare: true, wide: true });
}

/* PSG-2 — THE GROUP'S PEOPLE, IN THE POP-UP THE WELLNESS & SUPPORT PAGE OPENS.
   The lead in a bordered panel of its own, then the Wellness & Support
   Contact, then every facilitator with their address — the same facts, from
   the host's one resolver (psgDetail in app.js), in the same classes the
   Wellness & Support pop-up draws, so the two sheets are one component seen
   from two pages rather than two drawings of it. A group nobody facilitates
   shows the unset words in both panels and an empty list, and the panels
   stand either way — the layout does not collapse around a missing name. */
function psgInitials(name) {
  var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
}
function addPsgPanels(main, w) {
  var d = (S.psgDetail || {})[wkSlotKey(w)] || null;
  var lead = d && d.lead, contact = d && d.contact, facs = (d && d.facilitators) || [];
  function person(p) {
    return [h("span", { class: "psg-panel-n", text: p.name }),
            h("span", { class: "psg-panel-t", text: p.title || "" }),
            h("a", { class: "psg-panel-m", href: "mailto:" + p.email, text: p.email })];
  }
  function unset() {
    return [h("span", { class: "psg-panel-n is-unset", data: { edit: "ev:psg:not-set" }, text: edt("ev:psg:not-set", "Not Set") }),
            h("span", { class: "psg-panel-t", data: { edit: "ev:psg:no-facilitator" }, text: edt("ev:psg:no-facilitator", "No facilitator on this group") })];
  }
  add(main, h("div", { class: "psg-panels" },
    h("div", { class: "psg-panel psg-panel-lead" },
      h("span", { class: "psg-panel-k", data: { edit: "ev:psg:lead" }, text: edt("ev:psg:lead", "Lead") }),
      lead ? person(lead) : unset()),
    h("div", { class: "psg-panel" },
      h("span", { class: "psg-panel-k", data: { edit: "ev:psg:wscontact" }, text: edt("ev:psg:wscontact", "Wellness & Support Contact") }),
      contact ? person(contact) : unset())));
  add(main, h("h3", { class: "psg-dlg-h3" },
    h("span", { data: { edit: "ev:psg:facilitators" }, text: edt("ev:psg:facilitators", "Facilitators") }),
    h("span", { class: "psg-dlg-n", text: String(facs.length) })));
  var leadEmail = lead ? lead.email : null;
  add(main, h("ul", { class: "psg-facs-list" }, facs.map(function (p) {
    return h("li", { class: cx("psg-fac-row", leadEmail && p.email === leadEmail && "is-lead") },
      h("span", { class: "psg-av", text: psgInitials(p.name) }),
      h("span", { class: "psg-fac-n", text: p.name }),
      h("span", { class: "psg-fac-t", text: p.title || "" }),
      h("a", { class: "psg-fac-m", href: "mailto:" + p.email, text: p.email }));
  })));
}

/* ---- the markers, in four styles ---------------------------------------
   Every one of them is READABLE WITHOUT TOUCHING ANYTHING. The click still
   opens the preview for the description and the sign-up state, but nothing a
   person needs at a glance is behind it.
   ------------------------------------------------------------------------- */
/* ALWAYS A SUFFIX. Dropping the "p" on afternoon times rendered 17:00 as a
   bare "5", which reads as a count in a cell that also carries counts. */
function shortTime(t) {
  var c = t12(t); return c ? c.h + " " + c.ap : "";
}
function itemTime(it) { return it.e ? shortTime(it.e.start) : shortTime(it.w.start); }
function itemType(it) { return it.e ? typeLabel(it.e.type) : it.w.dir; }
function itemTeam(it) { return it.e ? it.e.team : it.w.team; }
function itemName(it) { return it.e ? it.e.name : it.w.dir + " weekly meeting"; }

function markLine(it) {
  var rep = !!it.w;
  var b = h("button", { class: cx("mk-line", ownClass(itemTeam(it)), rep && "rep"), type: "button",
    "aria-haspopup": "dialog",
    "aria-label": (itemTime(it) ? itemTime(it) + ", " : "") + itemType(it) + " — " + itemName(it) +
      (rep ? edt("ev:mark-line:repeats-weekly", ", repeats weekly") : "") });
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
    h("span", { data: { edit: "ev:legend:repeats-weekly" }, text: edt("ev:legend:repeats-weekly", "Repeats weekly") })));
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
      var iso = y + "-" + String(mo).padStart(2, "0") + "-" + String(i).padStart(2, "0");
      order.forEach(function (w) {
        if (w.hidden) return;
        if (w.until && iso > w.until) return;
        if (DOW_FULL[dw] === w.day) (byDay[i] = byDay[i] || []).push({ w: w });
      });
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

/* ---- ONE DAY, IN A POP-UP (AD4OCT-3, his brief of 4 October 2026). "+N more" used to switch the
        whole month to the Agenda. It now opens that day: the date as the heading, every event that
        day — the three the cell shows and the rest — in time order, each opening its own details.
        Closing it changes nothing behind it: the same month, filters, view and scroll, because
        nothing is redrawn. Focus goes back to "+N more" (the native <dialog> returns it). */
function openDay(y, mo, d, items) {
  var dw = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  var title = DOW_FULL[dw] + " " + d + " " + MONTH[mo - 1];
  var rows = h("div", { class: "ev-ag-rows ev-day-rows" });
  items.forEach(function (it) { add(rows, agRow(it)); });
  dialog(title, rows, closeBtn());
}
function agRow(it) {
  var t = it.e ? t12(it.e.start) : t12(it.w.start);
  var b = h("button", { class: cx("ev-ag-row", ownClass(itemTeam(it)), it.w && "rep"), type: "button",
    "aria-haspopup": "dialog", "aria-label": itemName(it) },
    h("span", { class: "tm", text: t ? t.h + " " + t.ap : edt("ev:ag-row:all-day", "All day") }),
    h("span", { class: "nm", text: itemName(it) }),
    h("span", { class: "ty", text: itemType(it) }),
    h("span", { class: "lo", text: evPlace(it.e ? it.e.location : it.w.where) }));
  wire(b, it);
  return b;
}

/* ---- D · the agenda. The grid is dropped entirely: nothing is hidden and
        nothing needs hovering.
        IT STARTS TODAY (AD4OCT-4). Days before today, Chicago time, are left out by default —
        today stays, even once its events have started. "Show Past Events" lists them in their
        own section above, under its own heading, never mixed into what is coming up. Today's
        day carries the word Today as well as its ring. ----------------------------------- */
function agendaView(y, mo, days, byDay) {
  var wrap = h("div", { class: "ev-agenda" });
  var today = todayYMD();
  var past = h("div", { class: "ev-agenda ev-ag-past" });
  var nPast = 0, any = false;
  for (var d = 1; d <= days; d++) {
    var items = byDay[d];
    var ymdD = S.cur + "-" + String(d).padStart(2, "0");
    /* TODAY IS ALWAYS ON THE AGENDA when it is in the month shown, even with nothing on it, so
       the reader can see where "now" is. */
    if ((!items || !items.length) && ymdD === today) { any = true; add(wrap, agDay(y, mo, d, [], true)); continue; }
    if (!items || !items.length) continue;
    if (ymdD < today) { nPast++; if (S.agPast) add(past, agDay(y, mo, d, items, false)); continue; }
    any = true;
    add(wrap, agDay(y, mo, d, items, ymdD === today));
  }
  var out = h("div", { class: "ev-ag-wrap" });
  if (nPast) {
    add(out, h("div", { class: "ev-ag-pastbar" },
      h("button", { data: { edit: (S.agPast) ? "ev:agenda-view:hide-past-events" : "ev:agenda-view:show-past-events" }, class: "btn btn-quiet btn-compact", type: "button", "aria-expanded": S.agPast ? "true" : "false",
        text: S.agPast ? edt("ev:agenda-view:hide-past-events", "Hide Past Events") : edt("ev:agenda-view:show-past-events", "Show Past Events"),
        on: { click: function () { S.agPast = !S.agPast; render(); } } })));
    if (S.agPast) add(out, h("section", { class: "ev-ag-pastsec", "aria-label": edt("ev:agenda-view:past-events", "Past events") },
      h("div", { class: "tab-head" }, h("h2", { data: { edit: "ev:agenda-view:past-events-2" }, text: edt("ev:agenda-view:past-events-2", "Past Events") })), past));
  }
  if (!any) add(wrap, h("div", { class: "ev-empty" },
    h("h2", { data: { edit: (nPast) ? "ev:agenda-view:nothing-coming-up-this-month" : "ev:agenda-view:nothing-this-month" }, text: nPast ? edt("ev:agenda-view:nothing-coming-up-this-month", "Nothing Coming Up This Month") : edt("ev:agenda-view:nothing-this-month", "Nothing This Month") }),
    h("p", { data: { edit: "ev:agenda-view:use-the-arrows-above-to-look" }, text: edt("ev:agenda-view:use-the-arrows-above-to-look", "Use the arrows above to look at another month.") })));
  if (S.agPast && nPast) add(out, h("div", { class: "tab-head" }, h("h2", { data: { edit: "ev:agenda-view:coming-up" }, text: edt("ev:agenda-view:coming-up", "Coming Up") })));
  add(out, wrap);
  return out;
}
function agDay(y, mo, d, items, isToday) {
    var dw = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    var rows = h("div", { class: "ev-ag-rows" });
    items.forEach(function (it) { add(rows, agRow(it)); });
    if (!items.length) add(rows, h("p", { data: { edit: "ev:ag-day:nothing-scheduled-today" }, class: "ev-ag-none", text: edt("ev:ag-day:nothing-scheduled-today", "Nothing scheduled today.") }));
    var when = h("div", { class: "ev-ag-when" },
        h("span", { class: "dow", text: DOW[dw] }),
        h("span", { class: "dnum", text: String(d) }));
    if (isToday) add(when, h("span", { data: { edit: "ev:ag-day:today" }, class: "ev-ag-today", text: edt("ev:ag-day:today", "Today") }));
    return h("div", { class: cx("ev-ag-day", isToday && "today"), "aria-current": isToday ? "date" : null }, when, rows);
}

function monthView() {
  closePeek();
  var frag = document.createDocumentFragment();
  var y = +S.cur.slice(0, 4), mo = +S.cur.slice(5, 7);

  /* THE MONTH'S CONTROLS SIT IN A CARD, his instruction of 3 October 2026: "I don't like how the
     text is out of the container." The month name was one of the only words on
     this page with cream under them. One card holds both rows; the legend keeps its own box. */
  var mctl = h("section", { class: "card ev-mctl" });
  add(frag, mctl);
  add(mctl, h("div", { class: "ev-mnav" },
    h("button", { class: "ev-nav", type: "button", "aria-label": edt("ev:month-view:previous-month", "Previous month"), text: "‹",
      on: { click: function () { stepMonth(-1); } } }),
    h("button", { class: "ev-nav", type: "button", "aria-label": edt("ev:month-view:next-month", "Next month"), text: "›",
      on: { click: function () { stepMonth(1); } } }),
    h("span", { class: "now", "aria-live": "polite", text: MONTH[mo - 1] + " " + y }),
    h("button", { data: { edit: "ev:month-view:today" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:month-view:today", "Today"),
      on: { click: function () { S.cur = todayYMD().slice(0, 7); render(); } } }),
    h("span", { class: "sp" }),
    /* PRINT THE MONTH (EV-14, his answer of 7 Oct 2026). The page's own print rules take the header,
       the menus and every button off the paper; `ev-printing` turns the sheet sideways for the grid
       (components.css) and comes off again when the print dialog closes. */
    h("button", { data: { edit: "ev:month-view:print" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:month-view:print", "Print"),
      on: { click: function () {
        var root = document.documentElement;
        root.classList.add("ev-printing");
        window.addEventListener("afterprint", function () { root.classList.remove("ev-printing"); }, { once: true });
        window.print();
      } } })));

  /* CALENDAR OR AGENDA — both ship. A soft pill, the same shape as List/Month,
     because it does the same job one level down. */
  var mseg = h("div", { class: "ev-seg", role: "group", "aria-label": edt("ev:month-view:month-layout", "Month layout") });
  [["cal", edt("ev:month-view:calendar", "Calendar")], ["agenda", edt("ev:month-view:agenda", "Agenda")]].forEach(function (o) {
    add(mseg, h("button", { type: "button", "aria-pressed": S.mview === o[0] ? "true" : "false", text: o[1],
      on: { click: function () { S.mview = o[0]; render(); } } }));
  });

  /* THE FILTER CHIPS ARE GONE — 15 Nov 2026, with the rest of the filter chips site-wide,
     and a month draws the scope its address names. THE WEEKLY MEETINGS CHIP IS THE ONE
     CONTROL THAT CAME BACK to this row — 16 Nov 2026, Nicholas: it no longer appeared in
     Month view. Weekly Meetings is a destination, not a filter (his ruling, 18 Aug — the
     same ruling that kept the chip on the List when the filter chips went), so the month
     carries it beside Calendar/Agenda, built exactly as the List chip is built. Here it
     works as a toggle: a press on the plain month goes to the Weekly Meetings month
     (#/events/weekly/month), and a press while the weekly layer is drawn — scope weekly,
     or both, the two-layer month the Weekly Meetings setting opens — returns to the plain
     month, the way pressing List from a both month already collapses to All Events. Both
     presses repaint in place through evGo; only the List crosses into Weekly Meetings by
     navigation (see evCrossesWeekly).
     THE EVENTS CHIP BESIDE IT — also 16 Nov 2026, Nicholas: add an Events toggle to the
     month controls as well. The Weekly chip keeps the behaviour above exactly; the
     Events chip is a plain layer toggle, and the pair between them walks all three
     month scopes by clicks alone: Events pressed on the Weekly Meetings month adds
     the events layer (#/events/both/month), and pressed on the two-layer month takes
     it away again (#/events/weekly/month). NEVER NOTHING: on the plain month the
     events layer is the only one drawn, so a press there leaves the month as it is —
     it repaints in place and focus returns to the chip, as pressing the Weekly
     Meetings chip on its own List repaints. Each chip's aria-pressed follows its own
     layer, so the pair never contradicts what the grid draws. */
  var wkOn = S.chip === "weekly" || S.chip === "both";
  var wchip = h("button", { class: "chip chip-alt", type: "button", "data-key": "events:chip:weekly",
    "aria-pressed": wkOn ? "true" : "false",
    "data-ev-scope": "weekly",
    /* The close is guarded, as on the List chip: DLG stays null until the first event
       dialog is built, and this chip sits on the page, not in that dialog. */
    on: { click: function () { if (DLG) DLG.close(); evGo({ scope: wkOn ? "all" : "weekly" }, "[data-ev-scope='weekly']"); } } },
    h("span", { data: { edit: "ev:toolbar:weekly-meetings" }, text: edt("ev:toolbar:weekly-meetings", "Weekly Meetings") }));
  var evOn = S.chip === "all" || S.chip === "both";
  /* both -> weekly (the events layer comes off), weekly -> both (it goes on), and the
     plain month stays the plain month — see NEVER NOTHING above. */
  var evTgt = S.chip === "both" ? "weekly" : (S.chip === "weekly" ? "both" : "all");
  var echip = h("button", { class: "chip chip-alt", type: "button", "data-key": "events:chip:events",
    "aria-pressed": evOn ? "true" : "false",
    "data-ev-scope": "events",
    /* The close is guarded, as on the Weekly chip beside it. */
    on: { click: function () { if (DLG) DLG.close(); evGo({ scope: evTgt }, "[data-ev-scope='events']"); } } },
    h("span", { data: { edit: "ev:month-view:events" }, text: edt("ev:month-view:events", "Events") }));
  var lay = h("div", { class: "ev-layers" }, mseg, echip, wchip);

  var days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  var byDay = monthItems(y, mo, days);

  var usedTeams = [];
  Object.keys(byDay).forEach(function (k) {
    byDay[k].forEach(function (it) { if (usedTeams.indexOf(itemTeam(it)) < 0) usedTeams.push(itemTeam(it)); });
  });

  /* WEEKENDS ARE A TOGGLE AGAIN — restored 16 Nov 2026, on Nicholas's ruling after the
     filter-removal audit found what the removal had left behind. The chip (his
     instruction, 18 Aug) went with the rest of the filter chips on 15 Nov 2026, and
     for a day the automatic rule decided alone: S.weekends was assigned nowhere, and
     the "not shown" note below could never fire. The toggle is back in its original
     shape — `null` means "decide from this month": the weekend columns are drawn when
     this month has anything on one, or when the admin setting says Always Show; once
     pressed, the answer sticks, and pressing again reverses it. It is not persisted:
     the original kept it in this page's state alone, and so does this. */
  var i, weekendHas = false;
  for (i = 1; i <= days; i++) {
    var dW = new Date(Date.UTC(y, mo - 1, i)).getUTCDay();
    if ((dW === 0 || dW === 6) && byDay[i] && byDay[i].length) weekendHas = true;
  }
  /* EV-13 — "Always Show" draws the weekend columns whether or not anything falls on one. */
  var weekendUsed = S.weekends === null ? (weekendHas || evSet("weekends") === "show") : !!S.weekends;

  /* The toggle belongs to the calendar; the agenda has no columns to hide. It sits in
     the controls row now — the Filter dialog it used to live in went with the chips —
     and focus is put back on it across the repaint, this page's rule for an in-place
     press (see FOCUS_AFTER). */
  if (S.mview === "cal") {
    add(lay, h("button", { data: { edit: "ev:month-view:weekends" }, class: "chip chip-alt", type: "button",
      "data-key": "events:chip:weekends",
      "aria-pressed": weekendUsed ? "true" : "false",
      text: edt("ev:month-view:weekends", "Weekends"),
      on: { click: function () { S.weekends = !weekendUsed; FOCUS_AFTER = "[data-key='events:chip:weekends']"; FOCUS_HASH = location.hash || ""; render(); } } }));
  }

  add(mctl, lay);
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
      text: lost === 1 ? edt("ev:month-view:one-on-a-weekend", "1 thing is on a weekend and not shown. Press Weekends to see them.")
                       : edf("ev:month-view:n-on-a-weekend", "{count} things are on a weekend and not shown. Press Weekends to see them.", { count: lost }) }));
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
        add(cell, h("button", { class: "ev-date-chip more", type: "button",
          text: "+" + (items.length - 3) + " more",
          "aria-haspopup": "dialog",
          "aria-label": edf("ev:month-view:show-all-on", "Show all {itemsCount} on {weekday} {d} {month}", { itemsCount: items.length, weekday: DOW_FULL[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()], d: d, month: MONTH[mo - 1] }),
          on: { click: (function (dd, its) { return function () { openDay(y, mo, dd, its); }; })(d, items) } }));
      }
    }
    add(grid, cell);
  });
  add(frag, grid);
  /* The screen-reader note is only for the month where nothing is scheduled on a
     weekend. When something IS scheduled there and the columns are off, the visible
     note above states the count instead — one statement of the fact, and a true one. */
  if (!weekendUsed && !weekendHas) add(frag, h("p", { data: { edit: "ev:month-view:weekends-are-not-shown-this-month" }, class: "vh", text: edt("ev:month-view:weekends-are-not-shown-this-month", "Weekends are not shown this month because nothing is scheduled on one.") }));
  return frag;
}

/* ==========================================================================
   component: EvDialog  ->  components.js dialog()
   Native <dialog>.showModal(). Escape closes, the background is inert, focus
   returns to whatever opened it.
   ========================================================================== */
/* ITEM 28 (workflow review 200): ONE UNSAVED-CHANGES GUARD for the dialogs that hold a draft —
   the event wizard, the full form and the volunteer editor inside them (all three edit the one
   WIZ draft). Only a member's own close press is guarded: the ✕, Escape and a backdrop press on a
   compact dialog. A programmatic DLG.close() — after a save, or a deliberate jump the editor's own
   buttons already guard — is never intercepted. The ask stands in the dialog body, in the shape
   the staffing pane's asks use, and Keep Editing leaves everything exactly as it was. */
function wizDraftDirty() {
  if (!WIZ || !WIZ.st) return false;
  try { return diffAgainst(WIZ.isEdit && WIZ.orig ? WIZ.orig : blankEvent(), WIZ.st).length > 0; }
  catch (e) { return false; }
}
function requestDialogClose() {
  if (DLG && DLG.__guard && DLG.__guard()) { askCloseWithoutSaving(); return; }
  if (DLG) DLG.close();
}
function askCloseWithoutSaving() {
  if (!DLG_B || DLG_B.querySelector(".ev-close-ask")) return;
  var ask = h("div", { class: "msg-warn vol-ask ev-close-ask", role: "alert" },
    h("p", { data: { edit: "ev:close-ask:q" }, text: edt("ev:close-ask:q", "Close without saving? Changes you have made will be lost.") }),
    h("div", { class: "vol-acts" },
      h("button", { class: "btn btn-secondary btn-compact adm-danger", type: "button", data: { edit: "ev:close-ask:close" }, text: edt("ev:close-ask:close", "Close Without Saving"),
        on: { click: function () { DLG.__guard = null; DLG.close(); } } }),
      h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:close-ask:keep" }, text: edt("ev:close-ask:keep", "Keep Editing"),
        on: { click: function () { ask.remove(); } } })));
  DLG_B.appendChild(ask);
  ask.scrollIntoView({ block: "nearest" });
}
function dialog(title, body, footNodes, startNodes, opts) {
  var o = opts || {};
  /* the production build creates the shell lazily; the preview already has it
     in the markup and defines this as a no-op */
  if (typeof ensureDialog === "function") ensureDialog();
  DLG_T.textContent = title;
  /* the title's key, when the caller has one, so a pop-up's heading edits in place (AD4OCT-2) */
  if (o.key) DLG_T.setAttribute("data-edit", o.key); else DLG_T.removeAttribute("data-edit");
  DLG_T.parentNode.hidden = !!o.bare;          /* the event sheet draws its own header */
  /* THE HEADING (POPUP-STYLE, his ruling of 10 October 2026): the shared heading with the stamp, o.icon or the
     calendar; the event sheet's own band is dressed where it is drawn (dressSheet). */
  if (!o.bare && C() && C().popDress) C().popDress(DLG_T.parentNode, { icon: o.icon || "i-calendar", title: DLG_T });
  DLG.className = cx("ev-dlg", o.wide && "wide", o.compact && "ev-compact");
  DLG.__opener = o.opener || document.activeElement;
  DLG.__guard = o.guard || null;
  DLG.__focusSelector = o.focusSelector || "";
  DLG_B.className = cx("ev-dlg-bd", o.roomy && "roomy");
  clear(DLG_B); add(DLG_B, body);
  clear(DLG_F);
  DLG_F.hidden = !footNodes && !startNodes;
  if (startNodes) add(DLG_F, startNodes);
  add(DLG_F, h("span", { class: "sp" }));
  if (footNodes) add(DLG_F, footNodes);
  var wasOpen = !!DLG.open;
  if (!wasOpen) {
    var keepY = window.pageYOffset || 0;
    if (!document.body.classList.contains("is-locked")) {
      DLG.__keepY = keepY;
      document.body.style.top = -keepY + "px";
      document.body.classList.add("is-locked");
    }
    DLG.showModal();
  }
  DLG_B.scrollTop = 0;
  /* WF265-151: on first open, land on the first field in the body, falling back to
     the first foot action, then the sheet's close button. Redraws of an open
     dialog leave focus where it is (the wizard handles its own step focus). */
  if (!wasOpen) {
    var ff = DLG_B.querySelector("input:not([disabled]), select:not([disabled]), textarea:not([disabled])")
      || DLG_F.querySelector("button:not([disabled])")
      || DLG_B.querySelector("button:not([disabled]), a[href]")
      || DLG.querySelector(".ev-x");
    if (ff) ff.focus();
  }
  return DLG;
}
/* A HELPER THAT DRAWS A LABEL STAMPS ITS KEY (AD4OCT-2, 4 Oct 2026): closeBtn, frow, section,
   advanced, sw and dialog each take the key of the words they are handed, so a label in a pop-up
   is edited where it stands — his instruction, "in a pop-up, use data-edit and edt()". A call
   without a key draws exactly what it drew before. */
function closeBtn(label, key) {
  return h("button", { class: "btn btn-secondary btn-compact", type: "button", text: label || edt("ev:dlg:close", "Close"),
    data: { edit: key || (label ? null : "ev:dlg:close") },
    on: { click: function () { DLG.close(); } } });
}
/* The site's one row markup, `.k` beside `.v` (components.css, FROW). The cell was `div.ctl`, so it took the
   field's own border, padding and background and every event field sat in a box inside a box (SIGNIN-PARITY,
   25 Oct 2026). */
function frow(label, ctl, id, key) {
  return h("div", { class: "frow" },
    h("label", { class: "k", for: id || null, text: label, data: { edit: key || null } }),
    h("div", { class: "v" }, ctl));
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
/* THE EVENT REWARDS, his round-4 rule of 3 October 2026: opening an event's details and opening
   its sign-up link each earn a small reward, once per event — every event, every day since 7 Oct 2026.
   Called on a PRESS only — a card being shown, or the sheet opened by following an address
   (#/events/<id>), records nothing. The server decides whether anything is paid
   (netlify/actions/rewards.mjs, rewardEvent) and app.js's api() shows the small notification. */
function rewardAct(e, act) {
  if (!e || !e.id || !H().api) return;
  api("rewardEvent", { eventId: e.id, act: act });
}
function signupPressed(e) { return function () { rewardAct(e, "signup"); if (e) e.signupOpened = true; }; }
/* ==========================================================================
   TREATMENT A — THE SHEET IN THE PAGE (23 November 2026, his pick).
   An event with its own sign-up opens IN PLACE, under its card in the list:
   no pop-up. One builder (buildSheet) draws the sheet for both homes; only
   the frame differs. The pop-up's footer of utilities stays with the pop-up,
   because the card the panel sits under already carries the calendar, the
   share and the Not Interested controls; the panel's own foot is a Close.
   Every other event — an outside sign-up link, no sign-up, a past event —
   keeps the pop-up exactly as it was, and so does every other pop-up.

   The panel is ONE node, held in INLINE and seated under its card by
   listView() whenever the page is redrawn, so the reload a sign-up ends
   with leaves it standing with its answer still in it. The pop-up survived
   redraws by living on <body>; the panel survives them by being re-seated.
   ========================================================================== */
var INLINE = null;
function closeInline() {
  if (!INLINE) return;
  var it = INLINE; INLINE = null;
  if (it.fromView === "month" && S.view !== "month") evGo({ view: "month" });
  if (it.node.parentNode) it.node.parentNode.removeChild(it.node);
  var back = it.opener && it.opener.isConnected ? it.opener : null;
  if (!back && ROOT) {
    var card = ROOT.querySelector('[data-block="' + it.id + '"]');
    if (card) back = card.querySelector('[data-key="events:act:signup"],[data-key="events:act:details"]');
  }
  if (back && back.focus) back.focus({ preventScroll: true });
}
/* Seat the panel under its card, when the card is on the page. listView()
   seats it during a redraw; this seats it on the press itself. */
function seatInline() {
  if (!INLINE || INLINE.node.isConnected || !ROOT) return;
  var card = ROOT.querySelector('[data-block="' + INLINE.id + '"]');
  if (!card || !card.parentNode) return;
  add(card.parentNode, INLINE.node);
  var fold = card.closest ? card.closest("details.ev-month") : null;
  if (fold) fold.open = true;
}
function openInline(e, o) {
  if (DLG && DLG.open) DLG.close();
  closeInline();
  var node = h("div", { class: "ev-inline" });
  add(node, buildSheet(e, closeInline).body);
  add(node, h("div", { class: "ev-inline-ft" },
    h("button", { class: "btn btn-secondary", type: "button", data: { edit: "ev:open-details:close" },
      text: edt("ev:open-details:close", "Close"), on: { click: function () { closeInline(); } } })));
  INLINE = { id: e.id, node: node, opener: document.activeElement, fromView: S.view };
  if (S.view === "month") evGo({ view: "list" });   /* the month has no cards; its redraw seats the panel in the list */
  seatInline();
  if (!node.isConnected) render();                  /* not drawn yet on this visit: one redraw seats it if it can */
  if (!node.isConnected) { INLINE = null; return false; }
  if (o && o.scroll) node.scrollIntoView({ block: "start" });
  return true;
}
function openDetails(e, viaAddress, opts) {
  if (!viaAddress) rewardAct(e, "details");
  /* An event with its own sign-up opens in the page. The wizard's member preview and the admin
     screens are not the list — their S.screen says so — and keep the pop-up, as does any event
     whose card this list is not showing (openInline answers false and the pop-up opens). */
  if (e.vol && signupState(e) !== "past" && S.screen === "list" && openInline(e, opts)) return;
  openSheet(e);
}
/* THE FACTS PANEL (Development A, chosen by Nicholas 8 December 2026). The four
   facts a member decides on — date, time, place, and the sign-up state — lead
   the body as one raised panel in the event's own tint, each fact under its
   label in the programme colour. The band above carries identity alone, so
   every fact is read exactly once. The panel's four labels are copy keys
   (ev:pop-facts:*) like any other wording. The sign-up cell carries the state
   in the words the site already uses for it; a volunteer event's states come
   from signupLabel, the card's own words. */
function factsStrip(e, st, t1, t2) {
  function cell(icon, key, label, value) {
    return h("div", { class: "ev-fact" },
      h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#' + icon + '"/></svg>' }),
      h("span", { class: "fl", "data-edit": key, text: label }),
      h("span", { class: "fv", text: value }));
  }
  var when = t1 ? t1.h + " " + t1.ap + (t2 ? " – " + t2.h + " " + t2.ap : "") : edt("ev:open-details:all-day", "All day");
  var sign = st === "open" ? edt("ev:signup-block:sign-up", "Sign Up")
    : st === "full" ? edt("ev:signup-block:sign-ups-are-full", "Sign-ups are full")
    : st === "past" ? edt("ev:signup-block:this-event-has-finished", "This event has finished")
    : st === "info" || st === "vol" || st === "soon" || st === "closed" ? signupLabel(st)
    : edt("ev:signup:turn-up", "Open To All");
  return h("div", { class: "ev-facts" },
    cell("i-calendar", "ev:pop-facts:date", edt("ev:pop-facts:date", "Date"), fmtWhen(e.date)),
    cell("i-clock", "ev:pop-facts:time", edt("ev:pop-facts:time", "Time"), when),
    cell("i-pin", "ev:pop-facts:place", edt("ev:pop-facts:place", "Place"), evPlace(e.location)),
    cell("i-check", "ev:pop-facts:sign-up", edt("ev:pop-facts:sign-up", "Sign-up"), sign));
}

/* THE SHEET, drawn once for both homes. `close` is the frame's own: the pop-up's is DLG.close(),
   the panel's is closeInline(). */
function buildSheet(e, close) {
  var st = signupState(e), t1 = t12(e.start), t2 = t12(e.end);
  var body = h("div", { class: cx("ev-sheet", ownClass(e.team)) });

  /* ---- THE HEADER. Stamp, drawing, what it is, what it is called. ------- */
  var band = h("div", { class: "ev-sheet-band" },
    h("button", { class: "ev-x ev-sheet-close", type: "button", "aria-label": edt("ev:open-details:close", "Close"), text: "✕",
      on: { click: function () { close(); } } }),
    e.highlight ? h("span", { class: "hl", text: e.highlight }) : null,
    h("p", { class: "kind", text: typeLabel(e.type) }),
    h("h3", { text: e.name }));
  /* THE BAND CARRIES IDENTITY ALONE — what it is and what it is called. The
     date, time and place it used to carry sit in the facts panel at the head
     of the body (factsStrip), so a member reads each fact exactly once. */
  add(body, band);
  dressSheet(band, e.team, "i-calendar", e.icon);

  var main = h("div", { class: "ev-sheet-main" });

  /* ---- THE FACTS, FIRST: the panel the member decides on. --------------- */
  add(main, factsStrip(e, st, t1, t2));

  /* ---- WHY YOU WOULD COME, first and in its own size. ------------------- */
  if (e.description) add(main, h("div", { class: "lead", sanitizedHtml: e.description }));
  /* WHO IT IS FOR is a sentence about the reader, so it reads as one rather
     than as the value of a field called whoFor. */
  if (e.whoFor && !(st === "info" && openInvite(e.whoFor))) add(main, h("p", { class: "forwho" },
    h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-users"/></svg>' }),
    h("span", { text: e.whoFor })));

  /* ---- WHAT SOMEBODY HELPING DOES. His answer of 7 Oct 2026: "Show them in the event's details pop-up". An event's
         responsibilities (`duties`, up to 20 lines, carried by the events file) were shown nowhere once the 18 Aug
         rebuild took them off the card. Here, before the sign-up, because they are what a person signs up to do. ---- */
  var duties = (e.duties || []).filter(Boolean);
  if (duties.length) add(main, h("div", { class: "ev-sheet-duties" },
    h("p", { class: "lbl", data: { edit: "ev:open-details:responsibilities" }, text: edt("ev:open-details:responsibilities", "Responsibilities") }),
    h("ul", {}, duties.map(function (d) { return h("li", { text: d }); }))));

  /* ---- THE NEXT ACTION, and every state has a real one. ----------------- */
  /* an event with its own sign-up shows its roles and times here, and the member's own sign-ups (component: Volunteer) */
  /* A CLOSED EVENT OFFERS NO SIGN-UP HERE EITHER: where the sign-up block stood, the closed
     note — who cancelled or ended it, and when — in the words the Admin > Events table
     already uses (closedNote, its joining separator dropped now the note stands alone). */
  var closedEv = e.status === "cancelled" || e.status === "ended";
  if (closedEv) add(main, h("div", { class: "ev-note is-past" },
    h("div", { class: "gr" }, h("p", { class: "t", text: closedNote(e).replace(/^\s*\u00b7\s*/, "") }))));
  /* THE NO-SIGN-UP NOTE IS NOT DRAWN: the facts panel's sign-up cell already
     carries its words ("Open To All"), so the note would say the same thing
     twice on one screen. Every other state keeps its block exactly as before. */
  else if (e.vol || st !== "none") add(main, e.vol && st !== "past" ? volBlock(e) : signupBlock(e, st));
  /* A LINK SIGN-UP THE MEMBER HAS ALREADY OPENED says so under its button, as the card
     says it — the same pill, off the same press record. A past event does not carry it. */
  if (!closedEv && !e.vol && e.signupOpened && st !== "past") add(main, h("p", { class: "ev-sheet-opened" },
    h("span", { class: "pill pill-open", data: { edit: "ev:signup:card-opened" },
      text: edt("ev:signup:card-opened", "Sign-Up Opened") })));

  /* ---- QUIET, AND LAST: who to ask. ------------------------------------ */
  if (e.contact) add(main, h("p", { class: "ev-sheet-ask" },
    h("span", { data: { edit: "ev:open-details:questions" }, text: edt("ev:open-details:questions", "Questions? ") }),
    isEmailAddr(e.contact) ? h("a", { class: "nm", href: "mailto:" + e.contact, text: personName(e.contact) || e.contact })
      : h("span", { class: "nm", text: personName(e.contact) || e.contact })));

  /* ---- ADMINISTRATIVE CONTROLS, SEPARATED AND FOLDED. Not on the way to
         signing up, and absent entirely for a member — proven absent by the
         harness, not merely hidden by a class. ------------------------------ */
  if (isAdmin()) {
    var adm = h("div", {});
    add(adm, h("div", { class: "ev-sheet-need", style: "margin-top:0" },
      e.vol ? null : sw(edt("ev:open-details:sign-ups-full", "Sign-Ups Full"), !!e.full, function (on) { WRITE.setFull(e, on); render(); }, "ev:open-details:sign-ups-full"),
      /* The sheet carries the same three switches as the card, for the same reason it already
         carried two: a control that exists in one of the two places an event is looked at is a
         control somebody reports as missing. */
      sw(edt("ev:open-details:highlight", "Highlight"), !!e.highlight, function (on) {
        if (!on && e.highlight) HL_WAS[e.id] = e.highlight;
        WRITE.setHighlight(e, on, on ? HL_WAS[e.id] : "");
        render();
      }, "ev:open-details:highlight"),
      sw(edt("ev:open-details:hide", "Hide"), e.status === "withdrawn", function (on) {
        WRITE.setHidden(e, on); render();
      }, "ev:open-details:hide")));
    var rolesOn = (e.tags || []).filter(Boolean);
    if (rolesOn.length) {
      /* EVENT ROLES ARE AN INTERNAL ROTA, not a thing a member is being told.
         They were above the sign-up button on the member's screen. */
      var need = h("div", { class: "ev-sheet-need" },
        h("span", { data: { edit: "ev:open-details:event-roles" }, style: "font-size:var(--fs-4);color:var(--ink-muted)", text: edt("ev:open-details:event-roles", "Event roles:") }));
      rolesOn.forEach(function (r) { add(need, h("span", { class: "ev-need", text: roleLabel(r) })); });
      add(adm, need);
    }
    add(adm, h("p", { style: "font-size:var(--fs-4);color:var(--ink-muted);margin-top:var(--s3)",
      text: edf("ev:open-details:colour-last-edited-by", "Colour: {team} · Last edited by {editor}", { team: teamLabel(e.team), editor: personName(e.editedBy) || "—" }) +
        (DEMO.notInterestedCounts[e.id]
          ? edf("ev:open-details:hidden-from-their-own-list-by", " · hidden from their own list by {notInterestedCounts} people", { notInterestedCounts: DEMO.notInterestedCounts[e.id] }) : "") }));
    add(adm, h("div", { class: "ev-sheet-need" },
      h("button", { data: { edit: "ev:open-details:edit-this-event" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:open-details:edit-this-event", "Edit This Event"),
        on: { click: function () { close(); openWizard(e); } } }),
      e.vol ? h("button", { data: { edit: "ev:vol:adm-staffing" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:vol:adm-staffing", "Staffing"),
        on: { click: function () { close(); H().go("#/admin/volsignups/" + encodeURIComponent(e.id)); } } }) : null,
      h("button", { data: { edit: "ev:open-details:duplicate" }, class: "btn btn-quiet btn-compact", type: "button", text: edt("ev:open-details:duplicate", "Duplicate"),
        on: { click: function () { WRITE.duplicate(e); close(); toast(edt("ev:toast:copied-update-date", "Copied. Update the date.")); render(); } } })));
    add(main, h("details", { class: "ev-admin" },
      h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
        h("span", { data: { edit: "ev:open-details:director-controls" }, text: edt("ev:open-details:director-controls", "Director controls") })),
      h("div", { class: "ev-admin-body" }, adm)));
  }
  add(body, main);
  return { body: body, main: main };
}
/* THE POP-UP, as it has always been: the same sheet in the dialog, with the utilities footer. */
function openSheet(e) {
  var built = buildSheet(e, function () { DLG.close(); });
  var body = built.body, main = built.main;

  /* ---- THE FOOTER IS UTILITIES ONLY. The action is in the body, where it is
         full width and cannot be mistaken for one of four equal controls. --- */
  var start = [
    h("button", { class: "ev-ical", type: "button", "aria-label": edf("ev:open-details:add-to-calendar", "Add {name} to calendar", { name: e.name }),
      svgIcon: motionSvg("calendar", '<svg data-im-key="direct:calendar" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/>' +
            '<path d="M3 10h18M8 3v4M16 3v4"/></svg>'),
      on: { click: function () { addToCalendar(e); } } }),
    shareBtn(e, function () { return main; }, "ev:open-details:share")];
  var foot = [
    !isAdmin() ? h("button", { data: { edit: (isNope(e.id)) ? "ev:open-details:show-this-again" : "ev:open-details:not-interested" }, class: "btn btn-quiet btn-compact", type: "button",
      text: isNope(e.id) ? edt("ev:open-details:show-this-again", "Show This Again") : edt("ev:open-details:not-interested", "Not Interested"),
      on: { click: function () { toggleNope(e); DLG.close(); } } }) : null,
    closeBtn(edt("ev:open-details:close", "Close"), "ev:open-details:close")
  ];
  dialog(e.name, body, foot, start, { bare: true, wide: true });
}

/* ONE BLOCK PER STATE, and every one of them ends in something to do. The old
   screen put a grey pill in the button's slot for three of the four, which is
   the shape of an action you are not allowed to take. */
function signupBlock(e, st) {
  if (st === "open") {
    return h("a", { class: "btn btn-primary btn-compact", href: e.signupUrl,
      target: "_blank", rel: "noopener", on: { click: signupPressed(e) } },
      h("span", { class: "t" }, h("span", { data: { edit: "ev:signup-block:sign-up" }, text: edt("ev:signup-block:sign-up", "Sign Up") }), newTab()));
  }
  if (st === "full") {
    return h("div", { class: "ev-note is-full" },
      h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-users"/></svg>' }),
      h("div", { class: "gr" },
        h("p", { data: { edit: "ev:signup-block:sign-ups-are-full" }, class: "t", text: edt("ev:signup-block:sign-ups-are-full", "Sign-ups are full") }),
        h("p", { class: "s" }, personName(e.contact)
          ? [h("span", { text: edt("ev:signup-block:message", "Message ") }),
             isEmailAddr(e.contact) ? h("a", { href: "mailto:" + e.contact, text: personName(e.contact) }) : h("span", { text: personName(e.contact) }),
             h("span", { text: edt("ev:signup-block:to-go-on-the-waiting", " to go on the waiting list.") })]
          : h("span", { text: edt("ev:signup-block:ask-a-director-to-go-on", "Ask a director to go on the waiting list.") }))));
  }
  /* AM7-6 — information only: nothing to press, nothing that looks like it */
  if (st === "info") {
    return h("div", { class: "ev-note is-info" },
      h("span", { class: "ico", "aria-hidden": "true", text: "i" }),
      h("div", { class: "gr" },
        h("p", { data: { edit: "ev:signup-label:info-only" }, class: "t", text: signupLabel("info") })));
  }
  if (st === "past") {
    return h("div", { class: "ev-note is-past" },
      h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-clock"/></svg>' }),
      h("div", { class: "gr" },
        h("p", { data: { edit: "ev:signup-block:this-event-has-finished" }, class: "t", text: edt("ev:signup-block:this-event-has-finished", "This event has finished") })));
  }
  /* NO SIGN-UP IS GOOD NEWS AND IT LOOKS LIKE IT. "No Sign-Up Required" set in
     grey, in the slot the button lives in, read as a button somebody had
     switched off. */
  return h("div", { class: "ev-note is-open" },
    h("span", { class: "ico", "aria-hidden": "true", svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>' }),
    h("div", { class: "gr" },
      h("p", { class: "t", "data-edit": "ev:signup:turn-up", text: edt("ev:signup:turn-up", "Open To All") }),
      h("p", { class: "s", "data-edit": "ev:signup:turn-up-s", text: edt("ev:signup:turn-up-s", "No sign-up needed for this event.") })));
}

/* ==========================================================================
   component: Volunteer — VOLUNTEER SIGN-UPS ON CONNECT. 19 October 2026.

   His request of 19 October 2026: "Create a Volunteer Signup" beside the outside link and No Sign Up, in the wizard
   and in the full form; the roles and times on the event's own pop-up, with the people already on each time by name
   and the places left; a member's own sign-ups with Change and Cancel; and, for directors, the staffing view, the
   presets, the records and the volunteer email as panes of Admin › Events.

   THE SERVER DECIDES. Every place is taken by netlify/actions/volunteer.mjs under its lock. What this file shows about
   a time — its places, who is on it, whether it is open — is the server's last answer, and a refusal is shown in the
   server's own words. The schedule, a preset placed on an event's real times, and an email a director previews are
   drawn by the VOLCORE functions app.js publishes on the bridge (H().vol), which are the server's, byte for byte.
   Without the bridge (the standalone preview) the third choice is simply not offered.

   The few sentences below written with fmt("srv:vol:…") are the server's own, said here before a save so the editor
   can stop at the right step; ops/suite_volunteer.mjs fails if one of them differs from netlify/actions/volunteer.mjs.
   ========================================================================== */
function VH() { return H().vol || null; }
/* AN EVENT'S ADDRESS ON THE LIVE SITE, from the code that puts it in every volunteer email (volEventLink, VOLCORE) —
   read by the Share button, shareEvent() above. */
function eventLink(e) {
  var v = VH();
  return v && v.eventLink ? v.eventLink(e.id) : location.href.split("#")[0] + "#/events/" + encodeURIComponent(e.id);
}
/* A press's key: one press, one sign-up, however many times it is sent. */
function volKey() {
  var k = newKey();
  return /^[A-Za-z0-9_-]{8,48}$/.test(k) ? k : "vk" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
/* A role's or a time's id, minted here so a new row keeps its id across edits before it is saved. */
function volMint(p) {
  var x = Math.random().toString(36).slice(2, 10).replace(/[^0-9a-z]/g, "0");
  while (x.length < 8) x += "0";
  return p + x;
}
function volWhenWords(date, start, endDate, end) {
  var v = VH();
  if (!v) return "";
  return v.dateWords(date) + " · " + v.spanWords(date, start, endDate, end);
}
function volShortWhen(date, start, endDate, end) {
  var v = VH();
  return v ? v.shortDate(date) + " · " + v.spanWords(date, start, endDate, end) : "";
}
function volPlacesWords(sh) {
  if (sh.capacity === null) return edt("ev:vol:unlimited", "Unlimited");
  if (!sh.left) return edt("ev:vol:full", "Full");
  if (sh.capacity === 1) return edt("ev:vol:one-place-left", "1 place left");
  return sh.left === 1 ? edf("ev:vol:place-left", "1 of {capacity} places left", { capacity: sh.capacity })
    : edf("ev:vol:places-left", "{left} of {capacity} places left", { left: sh.left, capacity: sh.capacity });
}
function volHoursWords(n) {
  return n === 1 ? edt("ev:vol:one-hour", "1 hour") : edf("ev:vol:hours", "{n} hours", { n: n });
}
/* WHY NOBODY CAN SIGN UP RIGHT NOW, for a window that is not open — the server's sentences, said before anybody presses. */
function volWindowWords(d) {
  var v = VH(), st = d.setup || {};
  if (st.window === "not-yet" && st.opensAt && v) {
    var l = v.local(st.opensAt);
    return fmt("srv:vol:not-yet", "Sign-ups for this event open {when}.", { when: v.dateWords(l.date) + " at " + v.timeWords(l.time) });
  }
  if (st.window === "ended") return fmt("srv:vol:ended", "Sign-ups for this event have closed.");
  if (st.window === "moving") return fmt("srv:vol:moving", "This event's times have just changed. Sign-ups reopen when a director confirms the new schedule.");
  if (st.window === "cancelled") return fmt("srv:vol:cancelled", "This event's volunteer sign-up was cancelled.");
  if (st.window === "off") return fmt("srv:vol:no-signup", "This event does not take sign-ups on Connect.");
  return fmt("srv:vol:closed", "Sign-ups for this event are closed.");
}
/* The pill a volunteer event's card carries, in the card's own four looks. */
function volPill(st) { return st === "vol" ? "open" : st === "soon" || st === "closed" ? "info" : st; }

/* ---------------------------------------------------------------------------------------------------------------
   THE MEMBER'S BLOCK, in the event's pop-up where the Sign Up button is for an outside link. One request when it
   opens (volEvent); every press answers with the whole block again, so what is drawn is always the server's.
   --------------------------------------------------------------------------------------------------------------- */
function volBlock(e) {
  var box = h("section", { class: "vol", "aria-label": edt("ev:vol:head", "Volunteer Sign-Up") });
  var live = h("div", { class: "vol-live sr-only", role: "status", "aria-live": "polite" });
  var V = { data: null, mode: "list", pick: null, cancel: null, note: null, mail: "", busy: false, failed: "" };

  function load() {
    return api("volEvent", { id: e.id }).then(function (r) {
      if (!r || !r.ok) { V.failed = (r && r.error) || edt("ev:vol:load-failed", "Unable to Load the Sign-Up. Close this and try again."); paint(); return; }
      V.failed = ""; V.data = r; paint();
    }, function () { V.failed = edt("ev:vol:load-failed", "Unable to Load the Sign-Up. Close this and try again."); paint(); });
  }
  function say(kind, text, mail) { V.note = text ? { kind: kind, text: text } : null; V.mail = mail || ""; }
  function mailLine(kind, mail) {
    if (mail === "off") return edt("ev:vol:mail-off", "Volunteer emails are switched off, so no email is coming. Your place is saved.");
    if (mail === "error") return edt("ev:vol:mail-error", "Your place is saved. The email about it could not be set up, and the directors can see that.");
    if (mail === "queued" && kind === "new") return edt("ev:vol:mail-new", "A confirmation email will follow, from directors@badgersupports.org.");
    if (mail === "queued" && kind === "change") return edt("ev:vol:mail-change", "An email with the new details will follow.");
    return "";
  }

  function paint() {
    var focusId = "";
    var act = document.activeElement;
    if (act && box.contains(act) && act.id) focusId = act.id;
    clear(box);
    add(box, h("div", { class: "vol-head" },
      h("h4", { data: { edit: "ev:vol:head" }, text: edt("ev:vol:head", "Volunteer Sign-Up") })));
    add(box, live);
    if (V.failed) { add(box, h("p", { class: "msg-error", role: "alert", text: V.failed }));
      add(box, h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:adm-retry" }, text: edt("ev:vol:adm-retry", "Try Again"),
        on: { click: function () { V.failed = ""; paint(); load(); } } }));
      return; }
    /* THE SHIMMER, NOT THE WORD — 15 November 2026. D5’s standing rule reached the versions
       slot in R-16 and stopped there; every other wait in this file still printed the word.
       A skeleton of lines stands where the role rows land, and the failure sentence above
       it is untouched. */
    if (!V.data) { add(box, C().skeleton({ kind: "line", lines: 3 })); return; }
    var d = V.data, st = d.setup || {};
    if (V.note) add(box, h("p", { class: V.note.kind === "ok" ? "msg-ok" : "msg-error", role: V.note.kind === "ok" ? null : "alert", text: V.note.text }));
    if (V.mail) add(box, h("p", { class: "vol-mail", text: V.mail }));
    if (V.mode === "pick" && V.pick) { add(box, pickPanel(d)); return; }
    if (V.mode === "cancel" && V.cancel) { add(box, cancelPanel(d)); return; }
    if (st.window !== "open") add(box, h("div", { class: "ev-note is-info" },
      h("span", { class: "ico", "aria-hidden": "true", text: "i" }),
      h("div", { class: "gr" }, h("p", { class: "t", text: volWindowWords(d) }))));
    /* the words for everybody: what to know, where to meet, who to ask */
    var facts = h("div", { class: "vol-facts" });
    if (st.instructions) add(facts, h("p", { class: "vol-instr", text: st.instructions }));
    if (st.meetAt) add(facts, h("p", { class: "vol-fact" },
      h("b", { data: { edit: "ev:vol:meet-at" }, text: edt("ev:vol:meet-at", "Meet at") }), " ", h("span", { text: st.meetAt })));
    if (st.contactName) add(facts, h("p", { class: "vol-fact" },
      h("b", { data: { edit: "ev:vol:contact" }, text: edt("ev:vol:contact", "Volunteer contact") }), " ",
      st.contactAddress ? h("a", { href: "mailto:" + st.contactAddress, text: st.contactName }) : h("span", { text: st.contactName })));
    if (facts.firstChild) add(box, facts);
    if ((d.mine || []).length) add(box, minePanel(d));
    add(box, daysList(d));
    if (!(d.roles || []).length) add(box, h("p", { class: "vol-muted", text: edt("ev:vol:no-roles", "No roles are open yet.") }));
    if (focusId) { var rf = box.querySelector("#" + focusId); if (rf && rf.focus) rf.focus({ preventScroll: true }); }
  }

  /* ---- what the member is signed up for, with Change and Cancel and when those close ---- */
  function minePanel(d) {
    var st = d.setup || {}, v = VH();
    var wrap = h("div", { class: "vol-mine" },
      h("h5", { data: { edit: "ev:vol:yours" }, text: edt("ev:vol:yours", "You're Signed Up For") }));
    var clash = {};
    (d.overlaps || []).forEach(function (o) { clash[o.a] = 1; clash[o.b] = 1; });
    d.mine.forEach(function (m) {
      var row = h("div", { class: "vol-mine-row" });
      add(row, h("div", { class: "gr" },
        h("p", { class: "t", text: m.roleName + (m.shiftLabel ? " · " + m.shiftLabel : "") }),
        h("p", { class: "s", text: volWhenWords(m.date, m.start, m.endDate, m.end) + " · " + (v ? v.duration(m.minutes) : "") }),
        v && v.clockChanges(m.startsAt, m.endsAt) ? h("p", { class: "s", text: edt("ev:vol:clocks", "The clocks change during this shift.") }) : null,
        clash[m.id] ? h("p", { class: "s vol-warn", text: edt("ev:vol:overlaps-mine", "This overlaps another time you are signed up for.") }) : null));
      var acts = h("div", { class: "vol-acts" });
      if (m.canChange) {
        add(acts, h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:change" }, text: edt("ev:vol:change", "Change"),
          on: { click: function () { startPick(d, m.roleId, m.shiftId, m); } } }));
        add(acts, h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:cancel" }, text: edt("ev:vol:cancel", "Cancel"),
          on: { click: function () { V.mode = "cancel"; V.cancel = m; say("", ""); paint(); } } }));
      }
      add(row, acts);
      add(wrap, row);
    });
    /* WHEN CHANGES CLOSE, said once, in the words the refusal would use */
    var who = st.contactName || edt("ev:vol:the-contact", "the volunteer contact");
    var whoNode = st.contactAddress ? h("a", { href: "mailto:" + st.contactAddress, text: who }) : h("span", { text: who });
    add(wrap, h("p", { class: "vol-muted" },
      h("span", { text: Number(st.cutoffHours || 0) > 0
        ? edf("ev:vol:cutoff-note-pre", "You can change or cancel until {hours} before your shift starts. After that, ask ", { hours: volHoursWords(Number(st.cutoffHours)) })
        : edt("ev:vol:cutoff-none-pre", "You can change or cancel until your shift starts. After that, ask ") }),
      whoNode, h("span", { text: "." })));
    (d.elsewhere || []).forEach(function (x) {
      add(wrap, h("p", { class: "vol-muted vol-warn", text: edf("ev:vol:also-at", "At the same time you are signed up for {role} at {event}, {when}.",
        { role: x.roleName, event: x.eventName, when: v ? v.spanWords(x.date, x.start, x.endDate, x.end) : "" }) }));
    });
    return wrap;
  }

  /* ---- the times, BY DAY (Treatment A, 23 November 2026, his pick) ----
     The roles loop is gone. Every time on the event is gathered across roles and grouped under
     its day: one container per day, headed with the day in the long form, and inside it the day's
     times in time order. The date was repeated on every row ("Midday · Sat Nov 28 · 11:00 AM –
     1:00 PM"); it is now said once, as the heading, and each card states its time range once,
     large. A role's duties, instructions and who it is for ride on each of its times' cards, so
     nothing the role heading carried is lost by the heading going. */
  function daysList(d) {
    var v = VH();
    var wrap = h("div", { class: "vol-days" });
    var days = [], byDay = {};
    (d.roles || []).forEach(function (r) {
      (r.shifts || []).forEach(function (sh) {
        if (sh.problem) return;
        if (!byDay[sh.date]) { byDay[sh.date] = []; days.push(sh.date); }
        byDay[sh.date].push({ role: r, shift: sh });
      });
    });
    days.sort();
    days.forEach(function (date) {
      var day = h("div", { class: "vol-day" });
      add(day, h("h5", { text: v ? v.dateWords(date) : date }));
      byDay[date].slice().sort(function (a, b) {
        return String(a.shift.startsAt || "").localeCompare(String(b.shift.startsAt || ""));
      }).forEach(function (x) { add(day, slotCard(d, x.role, x.shift)); });
      add(wrap, day);
    });
    return wrap;
  }
  /* DOES THIS TIME CLASH with one the member already holds? Worked out here from the instants the
     payload already carries — every time's, the member's on this event, and the member's on other
     events (the `elsewhere` list behind the "At the same time…" line) — the same arithmetic the
     server checks when a press is answered. It colours the card and says the sentence; it decides
     nothing, because the server still decides every place. */
  function slotClash(d, sh) {
    var s = Date.parse(sh.startsAt), en = Date.parse(sh.endsAt);
    if (isNaN(s) || isNaN(en)) return false;
    return (d.mine || []).concat(d.elsewhere || []).some(function (m) {
      var a = Date.parse(m.startsAt), b = Date.parse(m.endsAt);
      return !isNaN(a) && !isNaN(b) && a < en && s < b;
    });
  }
  /* ---- one time, as a card: its range once and large, its role, its length, its places ---- */
  function slotCard(d, r, sh) {
    var v = VH(), st = d.setup || {};
    var mineHere = (d.mine || []).filter(function (m) { return m.shiftId === sh.id; });
    var full = sh.capacity !== null && !sh.left;
    var clash = !mineHere.length && slotClash(d, sh);
    var card = h("div", { class: cx("vol-slot", mineHere.length ? "is-mine" : clash ? "is-clash" : full ? "is-full" : null) });
    add(card, h("p", { class: "vol-slot-time", text: v ? v.spanWords(sh.date, sh.start, sh.endDate, sh.end) : "" }));
    add(card, h("p", { class: "vol-slot-role" },
      h("b", { text: r.name }), sh.label ? h("span", { text: " · " + sh.label }) : null));
    add(card, h("p", { class: "s", text: sh.kind === "flex"
      ? edf("ev:vol:flex-words", "Come for any part of it, at least {stay}.", { stay: v ? v.duration(sh.minStay || 15) : "" })
      : (v ? v.duration(sh.minutes) : "") }));
    if (v && v.clockChanges(sh.startsAt, sh.endsAt)) add(card, h("p", { class: "s", text: edt("ev:vol:clocks", "The clocks change during this shift.") }));
    if (r.duties) add(card, h("p", { class: "vol-duties", text: r.duties }));
    if (r.instructions) add(card, h("p", { class: "vol-muted", text: r.instructions }));
    if (r.eligibility) add(card, h("p", { class: "vol-elig" },
      h("b", { data: { edit: "ev:vol:who-for" }, text: edt("ev:vol:who-for", "Who this role is for") }), " ", h("span", { text: r.eligibility })));
    if (clash) add(card, h("p", { class: "vol-clash", text: edt("ev:vol:overlaps-mine", "This overlaps another time you are signed up for.") }));
    var foot = h("div", { class: "vol-slot-foot" });
    add(foot, h("p", { class: cx("vol-places", full && "is-full"), text: volPlacesWords(sh) }));
    var acts = h("div", { class: "vol-acts" });
    if (mineHere.length && sh.kind === "fixed") {
      add(acts, h("span", { class: "vol-on", data: { edit: "ev:vol:on-this" }, text: edt("ev:vol:on-this", "Signed Up") }));
    } else if (st.window === "open" && sh.room) {
      add(acts, h("button", { class: "btn btn-primary btn-compact", type: "button", disabled: V.busy ? "" : null,
        "aria-label": edf("ev:vol:sign-up-for", "Sign up for {role}, {when}", { role: r.name, when: volShortWhen(sh.date, sh.start, sh.endDate, sh.end) }),
        on: { click: function () {
          /* A FLEXIBLE TIME still opens the picker — a time has to be chosen. A plain fixed time
             signs up on this press (quickSignUp). */
          if (sh.kind === "flex") startPick(d, r.id, sh.id, null);
          else quickSignUp(d, r.id, sh.id);
        } } },
        h("span", { data: { edit: "ev:vol:sign-up" }, text: edt("ev:vol:sign-up", "Sign Up") })));
    }
    add(foot, acts);
    add(card, foot);
    if (sh.kind === "flex" && sh.capacity !== null) add(card, busyBar(sh));
    if (sh.people.length) {
      var who = h("ul", { class: "vol-people", "aria-label": edt("ev:vol:signed-up", "Signed up") });
      sh.people.forEach(function (p) {
        add(who, h("li", { class: p.mine ? "is-me" : null },
          h("span", { class: "nm", text: p.mine ? edt("ev:vol:you", "You") : p.name }),
          sh.kind === "flex" ? h("span", { class: "tm", text: v ? v.spanWords(p.date, p.start, p.endDate, p.end) : "" }) : null));
      });
      add(card, who);
    }
    return card;
  }
  /* ONE PRESS (Treatment A): a plain fixed time signs up on the press itself — the same volSignUp
     request the confirm step sends, under a key minted for this press. The block stays in list
     mode while the answer comes back; if the server answers that the time overlaps one the member
     holds, submit() opens the consent step with the server's words (see its overlap branch). */
  function quickSignUp(d, roleId, shiftId) {
    if (V.busy) return;
    var hit = findShift(d, roleId, shiftId);
    if (!hit) return;
    V.pick = { roleId: roleId, shiftId: shiftId, replace: "", from: hit.shift.startsAt,
               to: hit.shift.endsAt, overlap: null, key: volKey() };
    say("", "");
    submit(false);
  }
  /* A FLEXIBLE WINDOW'S BUSY STRETCHES, drawn as a bar and said as words: which parts are full. */
  function busyBar(sh) {
    var v = VH(), total = Date.parse(sh.endsAt) - Date.parse(sh.startsAt);
    var bar = h("div", { class: "vol-bar", "aria-hidden": "true" });
    var full = [];
    (sh.segments || []).forEach(function (g) {
      var w = (Date.parse(g.to) - Date.parse(g.from)) / total * 100;
      var cls = g.taken >= sh.capacity ? "is-full" : g.taken > 0 ? "is-some" : "";
      add(bar, h("span", { class: cls || null, style: "width:" + w.toFixed(3) + "%" }));
      if (g.taken >= sh.capacity && v) full.push(v.timeWords(v.local(g.from).time) + " – " + v.timeWords(v.local(g.to).time));
    });
    return h("div", { class: "vol-busy" }, bar,
      full.length ? h("p", { class: "vol-muted", text: edf("ev:vol:full-from", "Full {times}.", { times: full.join(", ") }) }) : null);
  }

  /* ---- choosing, reviewing and confirming a time: a new sign-up, or a change to one of the member's own ---- */
  function startPick(d, roleId, shiftId, mine) {
    var sh = findShift(d, roleId, shiftId);
    if (!sh) return;
    V.mode = "pick";
    V.pick = { roleId: roleId, shiftId: shiftId, replace: mine ? mine.id : "", from: mine ? mine.startsAt : sh.shift.startsAt,
               to: mine ? mine.endsAt : sh.shift.endsAt, overlap: null, key: volKey() };
    say("", "");
    paint();
  }
  function findShift(d, roleId, shiftId) {
    for (var i = 0; i < (d.roles || []).length; i++) for (var j = 0; j < d.roles[i].shifts.length; j++) {
      if (d.roles[i].id === roleId && d.roles[i].shifts[j].id === shiftId) return { role: d.roles[i], shift: d.roles[i].shifts[j] };
    }
    return null;
  }
  function pickPanel(d) {
    var v = VH(), P = V.pick, st = d.setup || {};
    var hit = findShift(d, P.roleId, P.shiftId);
    var panel = h("div", { class: "vol-pick" });
    if (!hit) { V.mode = "list"; return panel; }
    var r = hit.role, sh = hit.shift;
    add(panel, h("h5", { text: P.replace ? edf("ev:vol:changing", "Change Your {role} Sign-Up", { role: r.name })
                                          : edf("ev:vol:signing-up", "Sign Up for {role}", { role: r.name }) }));
    /* A CHANGE MAY GO TO ANY TIME OF ANY ROLE ON THIS EVENT that has room; the one it is now is first. */
    if (P.replace) {
      var sel = h("select", { id: "vol-time", "aria-label": edt("ev:vol:which-time", "Which time") });
      (d.roles || []).forEach(function (rr) {
        rr.shifts.forEach(function (ss) {
          if (ss.problem) return;
          var here = rr.id === P.roleId && ss.id === P.shiftId;
          if (!here && !ss.room) return;
          add(sel, h("option", { value: rr.id + "|" + ss.id, selected: here ? "" : null,
            text: rr.name + (ss.label ? " · " + ss.label : "") + " — " + volShortWhen(ss.date, ss.start, ss.endDate, ss.end) }));
        });
      });
      sel.addEventListener("change", function () {
        var parts = sel.value.split("|"), nh = findShift(d, parts[0], parts[1]);
        if (!nh) return;
        P.roleId = parts[0]; P.shiftId = parts[1]; P.from = nh.shift.startsAt; P.to = nh.shift.endsAt; P.overlap = null;
        paint();
      });
      add(panel, frow(edt("ev:vol:time", "Time"), sel, null, "ev:vol:time"));
    }
    if (sh.kind === "flex") add(panel, flexPicker(sh, P));
    else add(panel, h("p", { class: "vol-when", text: volWhenWords(sh.date, sh.start, sh.endDate, sh.end) }));
    var mins = v ? v.minutesBetween(P.from, P.to) : 0;
    add(panel, h("p", { class: "vol-dur", text: edf("ev:vol:length", "Length: {d}", { d: v ? v.duration(mins) : "" }) }));
    if (v && v.clockChanges(P.from, P.to)) add(panel, h("p", { class: "vol-muted", text: edt("ev:vol:clocks", "The clocks change during this shift.") }));
    /* WHAT THEY ARE AGREEING TO, before they press: the role, then the event's instructions, then where to meet */
    var notes = h("div", { class: "vol-facts" });
    if (r.duties) add(notes, h("p", { class: "vol-duties", text: r.duties }));
    if (r.instructions) add(notes, h("p", { class: "vol-instr", text: r.instructions }));
    if (st.instructions) add(notes, h("p", { class: "vol-instr", text: st.instructions }));
    if (r.eligibility) add(notes, h("p", { class: "vol-elig" },
      h("b", { data: { edit: "ev:vol:who-for" }, text: edt("ev:vol:who-for", "Who this role is for") }), " ", h("span", { text: r.eligibility })));
    if (st.meetAt) add(notes, h("p", { class: "vol-fact" },
      h("b", { data: { edit: "ev:vol:meet-at" }, text: edt("ev:vol:meet-at", "Meet at") }), " ", h("span", { text: st.meetAt })));
    if (notes.firstChild) add(panel, notes);
    if (P.overlap) {
      var ol = h("ul", { class: "vol-overlaps" });
      P.overlap.forEach(function (o) {
        add(ol, h("li", { text: (o.eventName ? o.eventName + ": " : "") + o.roleName + ", " + volShortWhen(o.date, o.start, o.endDate, o.end) }));
      });
      add(panel, h("div", { class: "msg-warn" }, h("p", { text: P.overlapWords }), ol));
    }
    var go = h("button", { class: "btn btn-primary btn-compact", type: "button", disabled: V.busy ? "" : null,
      text: P.overlap ? edt("ev:vol:confirm-both", "Sign Up for Both")
        : P.replace ? edt("ev:vol:confirm-change", "Confirm the Change") : edt("ev:vol:confirm", "Confirm Sign-Up"),
      on: { click: function () { submit(!!P.overlap); } } });
    var back = h("button", { class: "btn btn-quiet", type: "button", data: { edit: "ev:vol:back" }, text: edt("ev:vol:back", "Back"),
      on: { click: function () { V.mode = "list"; V.pick = null; paint(); } } });
    add(panel, h("div", { class: "vol-acts vol-confirm" }, go, back));
    return panel;
  }
  /* A FLEXIBLE TIME: a start and an end on the quarter hour inside the window, at least the shortest stay apart. */
  function flexPicker(sh, P) {
    var v = VH(), STEP = (v && v.STEP) || 15, stay = Math.max(sh.minStay || STEP, STEP);
    var s0 = Date.parse(sh.startsAt), e0 = Date.parse(sh.endsAt), q = STEP * 60000;
    var words = function (ms) {
      var l = v.local(new Date(ms).toISOString());
      return v.timeWords(l.time) + (l.date !== sh.date ? " (" + v.shortDate(l.date) + ")" : "");
    };
    var a = h("select", { id: "vol-from" }), b = h("select", { id: "vol-to" });
    var from = Date.parse(P.from), to = Date.parse(P.to);
    if (isNaN(from) || from < s0 || from > e0 - stay * 60000) from = s0;
    if (isNaN(to) || to > e0 || to < from + stay * 60000) to = e0;
    for (var t = s0; t <= e0 - stay * 60000; t += q) add(a, h("option", { value: String(t), selected: t === from ? "" : null, text: words(t) }));
    for (var u = from + stay * 60000; u <= e0; u += q) add(b, h("option", { value: String(u), selected: u === to ? "" : null, text: words(u) }));
    P.from = new Date(from).toISOString(); P.to = new Date(to).toISOString();
    a.addEventListener("change", function () {
      var f = Number(a.value);
      P.from = new Date(f).toISOString();
      if (Date.parse(P.to) < f + stay * 60000) P.to = new Date(Math.min(e0, f + stay * 60000)).toISOString();
      P.overlap = null; paint();
    });
    b.addEventListener("change", function () { P.to = new Date(Number(b.value)).toISOString(); P.overlap = null; paint(); });
    var full = (sh.segments || []).some(function (g) {
      return sh.capacity !== null && g.taken >= sh.capacity && g.from < P.to && g.to > P.from &&
        !(P.replace && (sh.people || []).some(function (p) { return p.mine; }));
    });
    return h("div", { class: "vol-flex" },
      h("p", { class: "vol-muted", text: edf("ev:vol:between", "Any time between {from} and {to}.", { from: words(s0), to: words(e0) }) }),
      h("div", { class: "vol-two" },
        frow(edt("ev:vol:from", "From"), a, "vol-from", "ev:vol:from"),
        frow(edt("ev:vol:until", "Until"), b, "vol-to", "ev:vol:until")),
      full ? h("p", { class: "vol-muted vol-warn", text: edt("ev:vol:part-full", "Part of that time is already full. Choose another time, or press Confirm to check.") }) : null);
  }
  function submit(acceptOverlap) {
    var P = V.pick;
    if (!P || V.busy) return;
    var hit = findShift(V.data, P.roleId, P.shiftId);
    if (!hit) return;
    V.busy = true; paint();
    var body = { id: e.id, roleId: P.roleId, shiftId: P.shiftId, key: P.key };
    if (hit.shift.kind === "flex") { body.startsAt = P.from; body.endsAt = P.to; }
    if (P.replace) body.replaceId = P.replace;
    if (acceptOverlap) body.acceptOverlap = true;
    api("volSignUp", body).then(function (r) {
      V.busy = false;
      if (r && r.ok) {
        /* THE SIGN-UP REWARD, for a place actually taken — the act the outside link's press stands in for */
        if (!P.replace && !r.repeated) rewardAct(e, "signup");
        V.data = r; V.mode = "list"; V.pick = null;
        say("ok", r.repeated ? edt("ev:vol:already", "You were already signed up for that.")
          : P.replace ? edt("ev:vol:changed", "Your sign-up is changed.") : edt("ev:vol:done", "You're signed up. Thank you."),
          r.repeated ? "" : mailLine(P.replace ? "change" : "new", r.mail));
        paint(); live.textContent = V.note ? V.note.text : "";
        reload();
        return;
      }
      if (r && r.needConfirm === "overlap") {
        /* A ONE-PRESS SIGN-UP (Treatment A) reaches here still in list mode: the consent step opens
           now, in place, carrying the server's words — the same panel a press through startPick
           would have met, with the same Sign Up for Both on it. Consent is never skipped. */
        V.mode = "pick";
        P.overlap = r.overlaps || []; P.overlapWords = r.error || ""; say("", ""); paint(); return;
      }
      /* REFUSED: the server's sentence, and the block drawn again from what is true now */
      say("bad", (r && r.error) || edt("ev:vol:failed", "Unable to Sign Up. Try again."));
      if (r && (r.full || /reload/i.test(String(r.error || "")))) { V.mode = "list"; V.pick = null; load(); }
      else paint();
    }, function () {
      V.busy = false; say("bad", edt("ev:vol:failed", "Unable to Sign Up. Try again.")); paint();
    });
  }

  /* ---- giving up a place ---- */
  function cancelPanel(d) {
    var m = V.cancel;
    return h("div", { class: "vol-pick" },
      h("h5", { text: edf("ev:vol:cancel-q", "Cancel your {role} sign-up?", { role: m.roleName }) }),
      h("p", { class: "vol-when", text: volWhenWords(m.date, m.start, m.endDate, m.end) }),
      h("div", { class: "vol-acts vol-confirm" },
        h("button", { class: "btn btn-danger", type: "button", disabled: V.busy ? "" : null, data: { edit: "ev:vol:cancel-yes" },
          text: edt("ev:vol:cancel-yes", "Cancel My Sign-Up"), on: { click: function () {
            if (V.busy) return;
            V.busy = true; paint();
            api("volCancel", { signupId: m.id }).then(function (r) {
              V.busy = false; V.mode = "list"; V.cancel = null;
              if (r && r.ok) {
                say("ok", edt("ev:vol:cancelled", "Your sign-up is cancelled."));
                if (r.roles) { V.data = r; paint(); } else load();
                live.textContent = V.note ? V.note.text : "";
                reload();
                return;
              }
              say("bad", (r && r.error) || edt("ev:vol:cancel-failed", "Unable to Cancel. Try again."));
              load();
            }, function () { V.busy = false; say("bad", edt("ev:vol:cancel-failed", "Unable to Cancel. Try again.")); paint(); });
          } } }),
        h("button", { class: "btn btn-quiet", type: "button", data: { edit: "ev:vol:keep" }, text: edt("ev:vol:keep", "Keep It"),
          on: { click: function () { V.mode = "list"; V.cancel = null; paint(); } } })));
  }

  paint();
  load();
  return box;
}

/* ---------------------------------------------------------------------------------------------------------------
   THE SETUP EDITOR — the third sign-up choice in the wizard and the full form, and the role editor the preset pane
   uses. A director types clock times on a date, and each is stored as the server stores it — so long before or after
   the event's start or end, or a set clock time, on a day of the event — so a preset fits any date and a moved event
   takes its volunteers' times with it. Every time shown is worked out by the server's own function.
   --------------------------------------------------------------------------------------------------------------- */
/* The server's sentence for a problem a save would be refused with (MSG.problem in netlify/actions/volunteer.mjs). */
function volProblemWords(p, roles) {
  var r = roles && p.role !== undefined && roles[p.role] ? String(roles[p.role].name || "").trim() : "";
  var role = r || fmt("srv:vol:a-role", "A role"), L = (VH() && VH().LIM) || { roles: 30, shiftsPerRole: 14, capacity: 500 };
  switch (p.problem) {
    case "too-many-roles": return fmt("srv:vol:p-too-many-roles", "Unable to Save. An event can have at most {n} roles.", { n: L.roles });
    case "role-name": return fmt("srv:vol:p-role-name", "Unable to Save. Every role needs a name.");
    case "duplicate-id": return fmt("srv:vol:p-duplicate-id", "Unable to Save. Two roles or times are the same. Reload the page and try again.");
    case "no-shifts": return fmt("srv:vol:p-no-shifts", "Unable to Save. {role} needs at least one time.", { role: role });
    case "too-many-shifts": return fmt("srv:vol:p-too-many-shifts", "Unable to Save. {role} can have at most {n} times.", { role: role, n: L.shiftsPerRole });
    case "capacity": return fmt("srv:vol:p-capacity", "Unable to Save. {role}: the number of volunteers has to be between 1 and {n}, or Unlimited.", { role: role, n: L.capacity });
    case "min-stay": return fmt("srv:vol:p-min-stay", "Unable to Save. {role}: the shortest stay has to be in quarter hours, up to 8 hours.", { role: role });
    case "min-stay-long": return fmt("srv:vol:p-min-stay-long", "Unable to Save. {role}: the shortest stay is longer than the time offered.", { role: role });
    case "no-roles": return fmt("srv:vol:p-no-roles", "Unable to Save. Add at least one role.");
    case "closes": return fmt("srv:vol:p-closes", "Unable to Save. Choose the date and time sign-ups close.");
    case "remind": return fmt("srv:vol:p-remind", "Unable to Save. Choose one of the reminder times.");
    case "cutoff": return fmt("srv:vol:p-cutoff", "Unable to Save. Choose one of the change deadlines.");
    case "no-date": return fmt("srv:vol:p-no-date", "Unable to Save. Give the event a date before adding volunteer times.");
    case "no-start": return fmt("srv:vol:p-no-start", "Unable to Save. {role} is timed from the event's start, and the event has no start time.", { role: role });
    case "no-end": return fmt("srv:vol:p-no-end", "Unable to Save. {role} is timed from the event's end, and the event has no end time.", { role: role });
    case "clock": return fmt("srv:vol:p-clock", "Unable to Save. {role}: enter a time of day.", { role: role });
    case "time": return fmt("srv:vol:p-time", "Unable to Save. {role}: that time does not exist on that date.", { role: role });
    case "order": return fmt("srv:vol:p-order", "Unable to Save. {role}: a time ends before it starts.", { role: role });
    case "long": return fmt("srv:vol:p-long", "Unable to Save. {role}: one time can be at most 16 hours.", { role: role });
  }
  return fmt("srv:vol:p-other", "Unable to Save. Check the volunteer roles and try again.");
}
/* The same sentence without its opening, for a time drawn in a list rather than refused. */
function volProblemShort(problem) { return volProblemWords({ problem: problem }, null).replace(/^Unable to Save\.\s*/, ""); }
/* The event's times as the save will send them. asRecord() writes the end date as the date (the wizard keeps one
   day), so a time on a later day is a day offset, never the event's own end date. */
function volEvOf(s) {
  return { date: s.date || "", endDate: "", start: s.allDay ? "" : (s.start || ""), end: s.allDay ? "" : (s.end || "") };
}
/* What the server would refuse this setup for, checked by its own two functions: { problem, role, shift } or null. */
function volDraftProblem(setup, ev) {
  var v = VH();
  if (!v || !setup) return null;
  var c = v.cleanSetup(setup, volMint);
  if (c.problem) return c;
  return v.checkAgainst(c.setup.roles, ev);
}
/* WHO THE EMAIL NAMES AS THE CONTACT: the sign-up's own, else the event's — contactOf() in the server, said the same. */
function volContactOf(s) {
  var raw = String((s.volSetup && s.volSetup.contact) || s.contact || "").trim();
  if (!raw) return { name: "", address: "" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return { name: raw, address: "" };
  var n = personName(raw.toLowerCase());
  return { name: n && n !== raw.toLowerCase() ? n : "", address: raw.toLowerCase() };
}
function volEmptySetup() {
  return { instructions: "", meetAt: "", contact: "", opensDate: "", opensTime: "", closeRule: "end", closesDate: "", closesTime: "",
           cutoffHours: 0, reminderHours: null, mailPaused: false, preset: null, roles: [] };
}
/* A NEW TIME starts as the event's own time, from its start to its end; on an event with no start time it is two
   blank clock times to type. */
function volNewShift(kind, ev) {
  var timed = !ev || !!ev.start;
  return { id: volMint("s"), kind: kind || "fixed", label: "", capacity: 2, minStay: kind === "flex" ? 30 : 0,
           from: timed ? { at: "start", min: 0, day: 0, clock: "" } : { at: "clock", min: 0, day: 0, clock: "" },
           to: !timed ? { at: "clock", min: 0, day: 0, clock: "" }
             : !ev || ev.end ? { at: "end", min: 0, day: 0, clock: "" } : { at: "start", min: 60, day: 0, clock: "" } };
}
function volNewRole(ev) {
  return { id: volMint("r"), name: "", duties: "", instructions: "", eligibility: "", shifts: [volNewShift("fixed", ev)] };
}

/* THE EVENT THE EDITOR WORKS TIMES OUT ON: its own, or — before it has a date — the same times on a plain winter
   weekday, so the clock times read right while the date is still blank. */
function volEvFor(ev) {
  var e = ev || {};
  return e.date ? e : { date: volNominal().date, endDate: "", start: e.start || "", end: e.end || "" };
}
/* A point as the clock time it comes to: { d: days after the event's date, hm: "HH:MM" }, or null. */
function volClockOf(pt, ev) {
  var v = VH(), r = v.resolvePoint(pt, ev);
  return r.problem ? null : { d: v.dayGap(ev.date, r.date), hm: r.time };
}
/* A CLOCK TIME TYPED FOR A DAY OF THE EVENT (`d` days after its date), written as the point the server stores. A time
   measured from the event's end stays measured from it and any other is measured from its start, so a moved event
   takes its volunteers' times with it; with no start time to measure from, it is a set clock time. A blank time is a
   blank clock time, which the save refuses by name. null when no point can say it. */
function volPointAt(old, ev, d, hm) {
  var v = VH(), t = v.clockMin(hm), was = v.pointOf(old).at;
  var clock = d >= 0 && d <= v.LIM.days ? { at: "clock", min: 0, day: d, clock: t < 0 ? "" : v.clock(t) } : null;
  if (t < 0) return clock;
  function from(at) {
    var b = volClockOf({ at: at, min: 0, day: 0 }, ev);
    if (!b) return null;
    var off = d * 1440 + t - (b.d * 1440 + v.clockMin(b.hm)), day = off >= 0 ? Math.floor(off / 1440) : 0;
    return off < -1440 || day > v.LIM.days ? null : { at: at, min: off - day * 1440, day: day, clock: "" };
  }
  return (was === "end" || was === "dayEnd" ? from(was) : null) || from("start") || clock;
}
/* A LABEL ABOVE ITS FIELD, the role card's one form row. */
function volField(label, ctl, id, key, cls) {
  return h("div", { class: cx("vol-f", cls) }, h("label", { class: "vol-lab", for: id, data: { edit: key }, text: label }), ctl);
}

/* THE EVENT A PRESET IS CHECKED AND DRAWN ON: two hours on a plain winter evening. None of it is shown — a preset's
   times are said against the start and the end — it only lets the server's own functions check a time and draw it. */
function volNominal() { return { date: "2026-01-07", endDate: "", start: "18:00", end: "20:00" }; }
/* A preset's point as whole minutes from its anchor, and back. */
function volRelMin(p) { return p.min + p.day * 1440; }
function volRelPoint(at, total) {
  var day = total > 1440 ? Math.floor(total / 1440) : 0;
  return { at: at, min: Math.max(-1440, total - day * 1440), day: day, clock: "" };
}
/* "30 min before the start", "at the end": a preset's point in words. */
function volRelWords(pt) {
  var v = VH(), p = v.pointOf(pt), m = volRelMin(p), d = v.duration(Math.abs(m));
  if (p.at === "clock") return edf("ev:vol:rel-clock", "at {time}", { time: v.timeWords(p.clock) || "…" });
  if (p.at === "start") return !m ? edt("ev:vol:rel-at-start", "at the start")
    : m < 0 ? edf("ev:vol:rel-d-before-start", "{d} before the start", { d: d }) : edf("ev:vol:rel-d-after-start", "{d} after the start", { d: d });
  return !m ? edt("ev:vol:rel-at-end", "at the end")
    : m < 0 ? edf("ev:vol:rel-d-before-end", "{d} before the end", { d: d }) : edf("ev:vol:rel-d-after-end", "{d} after the end", { d: d });
}
/* A preset's time in words, and its length when both ends are measured from the same point (from the start to the
   end, its length is the event's). */
function volRelSpan(sh) {
  var v = VH(), f = v.pointOf(sh.from), t = v.pointOf(sh.to);
  if (f.at === "start" && !volRelMin(f) && t.at !== "start" && t.at !== "clock" && !volRelMin(t)) return edt("ev:vol:rel-whole", "The whole event");
  var a = volRelWords(sh.from);
  return edf("ev:vol:rel-span", "{from} to {to}", { from: a.charAt(0).toUpperCase() + a.slice(1), to: volRelWords(sh.to) });
}
function volRelLength(sh) {
  var v = VH(), f = v.pointOf(sh.from), t = v.pointOf(sh.to);
  var g = function (p) { return p.at === "start" ? "s" : p.at === "clock" ? "c" : "e"; };
  return g(f) === g(t) && g(f) !== "c" ? volRelMin(t) - volRelMin(f) : null;
}
/* ONE END OF A PRESET'S TIME: [how long] [before or after the start or the end]. A preset never holds a clock time —
   the event it is used on gives it one — so a point saved at a set time is shown as that, kept, and can be moved onto
   the start or the end. */
function volRelCtl(pt, id, label, onChange) {
  var v = VH(), p = v.pointOf(pt), m = Math.abs(volRelMin(p));
  var cur = p.at === "clock" ? "clock" : (p.at === "start" ? "start" : "end") + (!volRelMin(p) ? "0" : volRelMin(p) < 0 ? "-" : "+");
  var wrap = h("span", { class: "vol-rel", role: "group", "aria-label": label });
  var amt = h("select", { "aria-label": edf("ev:vol:rel-amount", "{label}: how long", { label: label }) });
  var steps = [];
  for (var x = v.STEP; x <= 720; x += v.STEP) steps.push(x);
  if (m && steps.indexOf(m) === -1) { steps.push(m); steps.sort(function (a, b) { return a - b; }); }
  steps.forEach(function (x2) { add(amt, h("option", { value: String(x2), selected: x2 === (m || 30) ? "" : null, text: v.duration(x2) })); });
  var which = h("select", { id: id || null, "aria-label": edf("ev:vol:rel-which", "{label}: before or after", { label: label }) });
  if (cur === "clock") add(which, h("option", { value: "clock", selected: "", text: volRelWords(p) }));
  [["start0", edt("ev:vol:rel-at-start", "at the start")], ["start-", edt("ev:vol:rel-before-start", "before the start")],
   ["start+", edt("ev:vol:rel-after-start", "after the start")], ["end0", edt("ev:vol:rel-at-end", "at the end")],
   ["end-", edt("ev:vol:rel-before-end", "before the end")], ["end+", edt("ev:vol:rel-after-end", "after the end")]].forEach(function (o) {
    add(which, h("option", { value: o[0], selected: o[0] === cur ? "" : null, text: o[1] }));
  });
  function sync() { amt.hidden = /0$|^clock$/.test(which.value); }
  function changed() {
    sync();
    var k = which.value;
    if (k === "clock") return;
    var at = k.indexOf("start") === 0 ? "start" : p.at === "dayEnd" ? "dayEnd" : "end";
    onChange(volRelPoint(at, (/-$/.test(k) ? -1 : /\+$/.test(k) ? 1 : 0) * Number(amt.value)));
  }
  amt.addEventListener("change", changed);
  which.addEventListener("change", changed);
  add(wrap, [amt, which]);
  sync();
  return wrap;
}

/* THE ROLES AND THEIR TIMES, `roles` edited in place. A role shows its name, what its people do and its times; its
   instructions and who it is for are one fold down. A time is a date and two clock times — "5:30 PM to 6:15 PM" —
   stored as points (volPointAt). With `rel` — a preset — each end is said against the event instead ("30 min before
   the start"), since a preset has no time of its own. `onChange(structural)` repaints whatever depends on the roles. */
function volRolesEditor(roles, ev, onChange, bad, rel) {
  var v = VH(), box = h("div", { class: "vol-roles" });
  /* a repaint that keeps the keyboard where it was */
  function again(id) {
    paint(); onChange(true);
    var f = id && document.getElementById(id);
    if (f) f.focus();
  }
  function paint() {
    clear(box);
    roles.forEach(function (r, i) {
      var card = h("div", { class: cx("vol-ed-role", bad && bad.role === i && bad.shift === undefined && "is-bad") });
      var name = h("input", { type: "text", value: r.name, maxlength: String(v.LIM.name), id: "vol-rn-" + r.id });
      name.addEventListener("input", function () { r.name = name.value; onChange(false); });
      var duties = h("textarea", { rows: "2", maxlength: String(v.LIM.duties), id: "vol-rd-" + r.id });
      duties.value = r.duties || "";
      duties.addEventListener("input", function () { r.duties = duties.value; onChange(false); });
      var instr = h("textarea", { rows: "2", maxlength: String(v.LIM.instructions), id: "vol-ri-" + r.id });
      instr.value = r.instructions || "";
      instr.addEventListener("input", function () { r.instructions = instr.value; onChange(false); });
      var elig = h("input", { type: "text", value: r.eligibility || "", maxlength: String(v.LIM.eligibility), id: "vol-re-" + r.id });
      elig.addEventListener("input", function () { r.eligibility = elig.value; onChange(false); });
      var who = r.name || String(i + 1);
      add(card, h("div", { class: "vol-ed-head" },
        h("span", { class: "vol-ed-n", "aria-hidden": "true", text: String(i + 1) }),
        volField(edt("ev:vol:ed-role", "Role"), name, "vol-rn-" + r.id, "ev:vol:ed-role", "vol-ed-name"),
        h("div", { class: "vol-acts" },
          i > 0 ? h("button", { class: "btn btn-quiet btn-compact", type: "button", "aria-label": edf("ev:vol:ed-up", "Move {role} up", { role: who }), text: "↑",
            on: { click: function () { roles.splice(i - 1, 0, roles.splice(i, 1)[0]); again(); } } }) : null,
          h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:ed-copy-role" }, text: edt("ev:vol:ed-copy-role", "Duplicate"),
            on: { click: function () {
              var c = JSON.parse(JSON.stringify(r));
              c.id = volMint("r"); c.shifts.forEach(function (x) { x.id = volMint("s"); });
              roles.splice(i + 1, 0, c); again("vol-rn-" + c.id);
            } } }),
          h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:ed-remove-role" }, text: edt("ev:vol:ed-remove-role", "Remove"),
            on: { click: function () { roles.splice(i, 1); again(); } } }))));
      add(card, volField(edt("ev:vol:ed-duties", "What they do"), duties, "vol-rd-" + r.id, "ev:vol:ed-duties"));
      var times = h("div", { class: "vol-ed-times", role: "group", "aria-label": edf("ev:vol:ed-times-of", "Times for {role}", { role: who }) });
      add(times, h("span", { class: "vol-lab", data: { edit: "ev:vol:ed-when" }, text: edt("ev:vol:ed-when", "When") }));
      r.shifts.forEach(function (sh, j) { add(times, shiftRow(r, sh, j, bad && bad.role === i && bad.shift === j)); });
      add(times, h("div", { class: "vol-acts" },
        h("button", { class: "btn btn-quiet btn-compact", type: "button",
          on: { click: function () { var n = nextTime(r); r.shifts.push(n); again("vol-sf-" + n.id); } } },
          h("span", { "aria-hidden": "true", text: "＋ " }), h("span", { data: { edit: "ev:vol:ed-add-time" }, text: edt("ev:vol:ed-add-time", "Add a Time") }))));
      add(card, times);
      add(card, advanced(edt("ev:vol:ed-more", "Instructions and who it is for"),
        h("div", { class: "vol-set" },
          volField(edt("ev:vol:ed-instructions", "Instructions"), instr, "vol-ri-" + r.id, "ev:vol:ed-instructions"),
          volField(edt("ev:vol:ed-eligibility", "Who it is for"), elig, "vol-re-" + r.id, "ev:vol:ed-eligibility")),
        false, "ev:vol:ed-more"));
      add(box, card);
    });
    add(box, h("button", { class: "btn btn-secondary btn-compact", type: "button",
      on: { click: function () { var n = volNewRole(ev); roles.push(n); again("vol-rn-" + n.id); } } },
      h("span", { "aria-hidden": "true", text: "＋" }), h("span", { data: { edit: "ev:vol:ed-add-role" }, text: edt("ev:vol:ed-add-role", " Add a Role") })));
  }
  /* ANOTHER TIME for a role starts where its last one ends and runs as long, so a run of shifts is one press each. */
  function nextTime(r) {
    var e = volEvFor(ev), last = r.shifts[r.shifts.length - 1];
    if (!last) return volNewShift("fixed", ev);
    var n = JSON.parse(JSON.stringify(last)), res = v.resolveShift(last, e);
    n.id = volMint("s"); n.label = "";
    if (rel) {
      var len = volRelLength(last), t = v.pointOf(last.to);
      if (len > 0) { n.from = t; n.to = volRelPoint(t.at, volRelMin(t) + len); }
      return n;
    }
    if (!res.problem) {
      var d0 = v.dayGap(e.date, res.endDate), a = d0 * 1440 + v.clockMin(res.end);
      var b = a + v.dayGap(res.date, res.endDate) * 1440 + v.clockMin(res.end) - v.clockMin(res.start);
      var p = volPointAt(last.to, e, d0, res.end), q = volPointAt(last.to, e, Math.floor(b / 1440), v.clock(b % 1440));
      if (p && q) { n.from = p; n.to = q; }
    }
    return n;
  }
  /* A PRESET'S TIME: each end said against the event — "30 min before the start" to "15 min after the start". */
  function relWhen(sh) {
    var when = h("div", { class: "vol-ed-when" }), len = h("span", { class: "vol-ed-len" });
    function sync() {
      var m = volRelLength(sh);
      len.textContent = m === null ? "" : m > 0 ? v.duration(m) : volProblemShort("order");
      len.classList.toggle("is-bad", m !== null && m <= 0);
    }
    add(when, [volRelCtl(sh.from, "vol-sf-" + sh.id, edt("ev:vol:ed-from", "From"), function (p) { sh.from = p; sync(); onChange(false); }),
      h("span", { class: "vol-ed-to", data: { edit: "ev:vol:ed-to" }, text: edt("ev:vol:ed-to", "to") }),
      volRelCtl(sh.to, "", edt("ev:vol:ed-until", "Until"), function (p) { sh.to = p; sync(); onChange(false); }), len]);
    sync();
    return when;
  }
  /* AN EVENT'S TIME: a date and two clock times. */
  function clockWhen(sh) {
    var e = volEvFor(ev), a = volClockOf(sh.from, e), b = volClockOf(sh.to, e);
    var dayN = a ? a.d : v.pointOf(sh.from).day;
    var when = h("div", { class: "vol-ed-when" });
    if (ev && ev.date) {
      var day = h("select", { "aria-label": edt("ev:vol:ed-day", "Date") });
      for (var d = Math.min(0, dayN); d <= Math.max(v.LIM.days, dayN); d++) {
        add(day, h("option", { value: String(d), selected: d === dayN ? "" : null, text: v.shortDate(v.addDays(ev.date, d)) }));
      }
      day.addEventListener("change", function () { dayN = Number(day.value); place(); });
      add(when, day);
    }
    var from = h("input", { type: "time", id: "vol-sf-" + sh.id, value: a ? a.hm : "", "aria-label": edt("ev:vol:ed-from", "From") });
    var to = h("input", { type: "time", value: b ? b.hm : "", "aria-label": edt("ev:vol:ed-until", "Until") });
    var len = h("span", { class: "vol-ed-len" });
    add(when, [from, h("span", { class: "vol-ed-to", data: { edit: "ev:vol:ed-to" }, text: edt("ev:vol:ed-to", "to") }), to, len]);
    /* the end is on the start's date, or the next one when its clock time is earlier: 9:00 PM to 1:00 AM is overnight */
    function place() {
      var fm = v.clockMin(from.value), tm = v.clockMin(to.value);
      var p = volPointAt(sh.from, e, dayN, from.value), q = volPointAt(sh.to, e, dayN + (fm >= 0 && tm >= 0 && tm < fm ? 1 : 0), to.value);
      if (p) sh.from = p;
      if (q) sh.to = q;
      sync(); onChange(false);
    }
    function sync() {
      var res = v.resolveShift(sh, e);
      len.textContent = res.problem ? volProblemShort(res.problem)
        : v.duration(res.minutes) + (res.endDate !== res.date ? " · " + edf("ev:vol:ed-ends-on", "ends {date}", { date: v.shortDate(res.endDate) }) : "");
      len.classList.toggle("is-bad", !!res.problem);
    }
    from.addEventListener("change", place);
    to.addEventListener("change", place);
    sync();
    return when;
  }
  function shiftRow(r, sh, j, isBad) {
    var row = h("div", { class: cx("vol-ed-shift", isBad && "is-bad") });
    /* a name only tells one time from another, so it is asked for once a role has two */
    if (r.shifts.length > 1 || sh.label) {
      var label = h("input", { type: "text", value: sh.label || "", maxlength: String(v.LIM.shiftLabel), placeholder: edt("ev:vol:ed-label-ph", "Name (optional)"),
        "aria-label": edt("ev:vol:ed-label", "Name of this time") });
      label.addEventListener("input", function () { sh.label = label.value; onChange(false); });
      add(row, label);
    }
    add(row, rel ? relWhen(sh) : clockWhen(sh));
    var opts = h("div", { class: "vol-ed-opts" });
    var unlimited = sh.capacity === null;
    var cap = h("input", { type: "number", min: "1", max: String(v.LIM.capacity), step: "1", id: "vol-sc-" + sh.id,
      value: unlimited ? "" : String(sh.capacity), disabled: unlimited ? "" : null });
    cap.addEventListener("input", function () { sh.capacity = cap.value === "" ? 0 : Math.round(Number(cap.value)); onChange(false); });
    var unl = h("input", { type: "checkbox", checked: unlimited ? "" : null, id: "vol-un-" + sh.id });
    unl.addEventListener("change", function () { sh.capacity = unl.checked ? null : 2; again("vol-un-" + sh.id); });
    var part = h("input", { type: "checkbox", checked: sh.kind === "flex" ? "" : null, id: "vol-pp-" + sh.id });
    part.addEventListener("change", function () {
      sh.kind = part.checked ? "flex" : "fixed"; sh.minStay = part.checked ? (sh.minStay || 30) : 0; again("vol-pp-" + sh.id);
    });
    add(opts, h("span", { class: "vol-cap" },
      h("label", { for: "vol-sc-" + sh.id, data: { edit: "ev:vol:ed-places" }, text: edt("ev:vol:ed-places", "Places") }), cap));
    add(opts, h("label", { class: "vol-check", for: "vol-un-" + sh.id }, unl,
      h("span", { data: { edit: "ev:vol:unlimited" }, text: edt("ev:vol:unlimited", "Unlimited") })));
    add(opts, h("label", { class: "vol-check", for: "vol-pp-" + sh.id }, part,
      h("span", { data: { edit: "ev:vol:ed-part" }, text: edt("ev:vol:ed-part", "People can come for part of it") })));
    if (sh.kind === "flex") {
      var stay = h("select", { id: "vol-ss-" + sh.id });
      for (var m = v.STEP; m <= v.LIM.minStayMax; m += v.STEP) add(stay, h("option", { value: String(m), selected: m === (sh.minStay || v.STEP) ? "" : null, text: v.duration(m) }));
      stay.addEventListener("change", function () { sh.minStay = Number(stay.value); onChange(false); });
      add(opts, h("span", { class: "vol-cap" },
        h("label", { for: "vol-ss-" + sh.id, data: { edit: "ev:vol:ed-stay" }, text: edt("ev:vol:ed-stay", "Shortest stay") }), stay));
    }
    if (r.shifts.length > 1) add(opts, h("button", { class: "btn btn-quiet btn-compact vol-ed-x", type: "button", "aria-label": edt("ev:vol:ed-remove-time", "Remove this time"), text: "✕",
      on: { click: function () { r.shifts.splice(j, 1); again(); } } }));
    add(row, opts);
    return row;
  }
  paint();
  return { node: box, paint: paint };
}

/* THE SCHEDULE: every time on the event's real date, against the event's own time, as a bar each. The staffing
   window and the public event are two different things, and this is the one place both are drawn. */
function volTimeline(roles, ev, rel) {
  var v = VH(), rows = [], lo = null, hi = null;
  var evS = ev.date && ev.start ? v.instant(ev.date, ev.start) : "";
  var evE = "";
  if (evS && ev.end) { var pe = v.resolvePoint({ at: "end", min: 0 }, ev); evE = pe.problem ? "" : v.instant(pe.date, pe.time); }
  if (evS && evE) { lo = evS; hi = evE; }
  roles.forEach(function (r) {
    (r.shifts || []).forEach(function (sh) {
      var res = v.resolveShift(sh, ev);
      if (res.problem) { rows.push({ r: r, sh: sh, bad: res.problem }); return; }
      rows.push({ r: r, sh: sh, res: res });
      if (!lo || res.startsAt < lo) lo = res.startsAt;
      if (!hi || res.endsAt > hi) hi = res.endsAt;
    });
  });
  var box = h("div", { class: "vol-tl" });
  if (!rows.length) return box;
  var span = lo && hi ? Date.parse(hi) - Date.parse(lo) : 0;
  var place = function (a, b) {
    if (!span) return "";
    var l = (Date.parse(a) - Date.parse(lo)) / span * 100, w = (Date.parse(b) - Date.parse(a)) / span * 100;
    return "left:" + l.toFixed(3) + "%;width:" + Math.max(w, 0.8).toFixed(3) + "%";
  };
  if (evS && evE) {
    add(box, h("div", { class: "vol-tl-row is-event" },
      h("span", { class: "nm", data: { edit: "ev:vol:tl-event" }, text: edt("ev:vol:tl-event", "The event") }),
      h("span", { class: "tm", text: rel ? edt("ev:vol:tl-event-rel", "Its start to its end") : v.spanWords(ev.date, ev.start, v.local(evE).date, ev.end) }),
      h("span", { class: "tr", "aria-hidden": "true" }, h("i", { style: place(evS, evE) }))));
  }
  rows.sort(function (a, b) { return a.res && b.res ? (a.res.startsAt < b.res.startsAt ? -1 : a.res.startsAt > b.res.startsAt ? 1 : 0) : a.res ? -1 : 1; });
  var lastDay = "";
  rows.forEach(function (x) {
    if (!rel && x.res && x.res.date !== lastDay && (ev.endDate || x.res.date !== ev.date)) {
      lastDay = x.res.date;
      add(box, h("p", { class: "vol-tl-day", text: v.dateWords(x.res.date) }));
    }
    var nm = (x.r.name || edt("ev:vol:tl-unnamed", "Unnamed role")) + (x.sh.label ? " · " + x.sh.label : "");
    add(box, h("div", { class: cx("vol-tl-row", x.bad && "is-bad") },
      h("span", { class: "nm", text: nm }),
      h("span", { class: "tm", text: x.bad ? volProblemShort(x.bad)
        : (rel ? volRelSpan(x.sh) + (volRelLength(x.sh) ? " · " + v.duration(volRelLength(x.sh)) : "")
          : v.spanWords(x.res.date, x.res.start, x.res.endDate, x.res.end) + " · " + v.duration(x.res.minutes)) + " · " +
          (x.sh.capacity === null ? edt("ev:vol:unlimited", "Unlimited") : (x.sh.capacity === 1 ? edt("ev:vol:tl-one-place", "1 place") : edf("ev:vol:tl-places", "{n} places", { n: x.sh.capacity }))) +
          (x.sh.kind === "flex" ? " · " + edt("ev:vol:tl-flex", "flexible") : "") }),
      h("span", { class: "tr", "aria-hidden": "true" }, x.res ? h("i", { style: place(x.res.startsAt, x.res.endsAt) }) : null)));
  });
  return box;
}

/* THE PRESETS an editor offers: the server's list once asked for, the built-in five until then. */
var VOLP = { list: null, asked: false };
function volPresets(then) {
  if (VOLP.list) { if (then) then(VOLP.list); return; }
  if (!VOLP.asked && isAdmin()) {
    VOLP.asked = true;
    api("adminVolPresets", {}).then(function (r) {
      VOLP.asked = false;
      if (r && r.ok) { VOLP.list = r.presets || []; VOLP.words = r.words || {}; }
      if (then) then(VOLP.list || (VH() ? VH().presetList([], false) : []));
    }, function () { VOLP.asked = false; if (then) then(VH() ? VH().presetList([], false) : []); });
    return;
  }
  if (then) then(VH() ? VH().presetList([], false) : []);
}

/* AN EXISTING EVENT'S SETUP, read once when its editor opens. Until it arrives the editor says so and saves nothing. */
function volLoadInto(st) {
  st.volMeta = { loading: true, rev: 0, srev: 0, people: 0, state: "" };
  st.volLoad = api("adminVolEvent", { id: st.id }).then(function (r) {
    if (!r || !r.ok) { st.volMeta = { loading: false, failed: (r && r.error) || edt("ev:vol:ed-load-failed", "Unable to Load the Volunteer Sign-Up."), people: 0 }; return; }
    var c = r.setup || {}, n = 0, who = {};
    (r.roles || []).forEach(function (x) { x.shifts.forEach(function (y) { y.people.forEach(function (q) { n++; who[q.username || q.name] = 1; }); }); });
    st.volSetup = { instructions: c.instructions || "", meetAt: c.meetAt || "", contact: c.contact || "", opensDate: c.opensDate || "",
               opensTime: c.opensTime || "", closeRule: c.closeRule || "end", closesDate: c.closesDate || "", closesTime: c.closesTime || "",
               cutoffHours: Number(c.cutoffHours || 0), reminderHours: c.reminderHours === undefined ? null : c.reminderHours,
               mailPaused: !!c.mailPaused, preset: c.preset || null, roles: JSON.parse(JSON.stringify(c.roles || [])) };
    st.volOrig = JSON.stringify(st.volSetup);
    st.volMeta = { loading: false, rev: r.setup.rev, srev: r.setup.srev, people: Object.keys(who).length, signups: n, state: r.setup.state };
  }, function () { st.volMeta = { loading: false, failed: edt("ev:vol:ed-load-failed", "Unable to Load the Volunteer Sign-Up."), people: 0 }; });
  return st.volLoad;
}

/* THE WHOLE EDITOR for one event's draft `s` (the wizard's state). A new sign-up opens on its starting points — each
   preset, and Start from Scratch — and one press makes the roles, their times laid out from the event's own. After
   that it is the schedule, the roles, and one fold for what every role shares. `opts.setTime` takes the director to
   the event's own time, which every role's times follow. */
function volEditor(s, opts) {
  var o = opts || {};
  var box = h("div", { class: "vol-ed" });
  var v = VH();
  function ev() { return volEvOf(s); }
  var problemBox = h("div", {}), tlBox = h("div", {}), presetBox = h("div", {}), rolesBox = h("div", {}), mailBox = h("div", {});
  var showMail = false, choosing = false;
  /* Once anybody has signed up, the roles they hold are changed here one by one: a starting point would replace the
     times they hold, which the server refuses, so none is offered. */
  function signed() { return !!(s.volMeta && s.volMeta.people); }
  function picking() { return !signed() && (choosing || !s.volSetup.roles.length); }
  /* WHAT THE SERVER WOULD REFUSE, said under the schedule once the director has started — never on a setup that has
     not been touched yet. Next and Save say it either way. */
  function check() {
    clear(problemBox);
    var p = s.volSetup ? volDraftProblem(s.volSetup, ev()) : null;
    if (p && s.volTouched && s.volSetup.roles.length) add(problemBox, h("p", { class: "msg-warn", text: volProblemWords(p, s.volSetup.roles) }));
    return p;
  }
  function changed(structural) {
    s.volTouched = true;
    if (!s.volSetup.roles.length) { paintAll(); return; }
    refresh(structural);
  }
  function refresh(structural) {
    var p = check();
    clear(tlBox);
    add(tlBox, volTimeline(s.volSetup.roles, ev()));
    if (structural) paintRoles(s.volTouched ? p : null);
    if (showMail) paintMail();
  }
  function paintRoles(p) {
    clear(rolesBox);
    add(rolesBox, volRolesEditor(s.volSetup.roles, ev(), changed, p || null).node);
  }
  function paintPresets() {
    clear(presetBox);
    if (signed()) return;
    if (!picking()) {
      var from = s.volSetup.preset && s.volSetup.preset.name;
      add(presetBox, h("div", { class: "vol-started" },
        h("span", { tabindex: "-1", id: "vol-started", text: from ? edf("ev:vol:ed-started", "Started from {name}.", { name: from })
          : edt("ev:vol:ed-started-own", "Roles of your own.") }),
        h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:ed-restart" }, text: edt("ev:vol:ed-restart", "Change Starting Point"),
          on: { click: function () { choosing = true; paintAll(); } } })));
      return;
    }
    volPresets(function (list) {
      if (!picking()) return;
      clear(presetBox);
      add(presetBox, h("h4", { class: "vol-ed-h", id: "vol-start-h", data: { edit: "ev:vol:ed-start-h" }, text: edt("ev:vol:ed-start-h", "Choose a Starting Point") }));
      if (s.volSetup.roles.length) add(presetBox, h("p", { class: "msg-warn", data: { edit: "ev:vol:ed-start-replace" },
        text: edt("ev:vol:ed-start-replace", "Choosing one replaces the roles and times you have now.") }));
      var grid = h("div", { class: "vol-starts", role: "group", "aria-labelledby": "vol-start-h" });
      /* a preset is its roles; their times come from this event's own once it is chosen */
      list.filter(function (p) { return !p.retired; }).forEach(function (p) {
        var n = (p.roles || []).length;
        add(grid, startCard(p.name, n === 1 ? edt("ev:vol:one-role", "1 role") : edf("ev:vol:n-roles", "{n} roles", { n: n }),
          (p.roles || []).map(function (r) { return r.name; }).join(", "),
          function () { usePreset(p, list); }));
      });
      add(grid, startCard(edt("ev:vol:ed-scratch", "Start from Scratch"), edt("ev:vol:ed-scratch-sub", "Roles of your own, one at a time"), "", startBlank));
      add(presetBox, grid);
      if (s.volSetup.roles.length) add(presetBox, h("div", { class: "vol-acts" },
        h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:ed-keep" }, text: edt("ev:vol:ed-keep", "Keep What Is Here"),
          on: { click: function () { choosing = false; paintAll(); var f = document.getElementById("vol-started"); if (f) f.focus(); } } })));
    });
  }
  function startCard(title, sub, names, then) {
    return h("button", { class: "vol-start", type: "button", on: { click: then } },
      h("span", { class: "t", text: title }), h("span", { class: "s", text: sub }), names ? h("span", { class: "n", text: names }) : null);
  }
  function startBlank() {
    s.volSetup.roles.splice(0, s.volSetup.roles.length);
    s.volSetup.preset = null;
    s.volSetup.roles.push(volNewRole(ev()));
    choosing = false; paintAll();
    var f = document.getElementById("vol-rn-" + s.volSetup.roles[0].id);
    if (f) f.focus();
  }
  /* THE PRESET BECOMES THIS EVENT'S OWN COPY: its roles and times, and its words where none are typed yet or where the
     words are the last preset's own. The contact, the deadlines and the reminder chosen here are kept. */
  function usePreset(p, list) {
    var fresh = v.fromPreset(p, ev(), volMint);
    var was = s.volSetup.preset ? list.filter(function (x) { return x.id === s.volSetup.preset.id; })[0] : null;
    s.volSetup.roles.splice(0, s.volSetup.roles.length);
    fresh.roles.forEach(function (r) { s.volSetup.roles.push(r); });
    s.volSetup.preset = fresh.preset;
    if (!s.volSetup.instructions || (was && s.volSetup.instructions === was.instructions)) s.volSetup.instructions = fresh.instructions;
    if (!s.volSetup.meetAt || (was && s.volSetup.meetAt === was.meetAt)) s.volSetup.meetAt = fresh.meetAt;
    choosing = false; paintAll();
    var f = document.getElementById("vol-started");
    if (f) f.focus();
  }
  function paintMail() {
    clear(mailBox);
    if (!showMail) return;
    var c = v.cleanSetup(s.volSetup, volMint);
    var roles = c.setup ? c.setup.roles : [];
    var role = roles[0], sh = role ? role.shifts[0] : null, res = sh ? v.resolveShift(sh, ev()) : null;
    if (!role || !res || res.problem) {
      add(mailBox, h("p", { class: "vol-muted", text: edt("ev:vol:ed-mail-need", "Add a role with a time to see the email.") })); return;
    }
    var m = v.render("vol_confirm", { person: { name: "" }, event: { id: s.id || "", name: s.name || "", date: ev().date, location: s.location || "" },
      role: role, slot: { date: res.date, start: res.start, endDate: res.endDate, end: res.end, minutes: res.minutes, startsAt: res.startsAt, endsAt: res.endsAt, label: sh.label },
      setup: { instructions: s.volSetup.instructions, meetAt: s.volSetup.meetAt, contactName: volContactOf(s).name, contactAddress: volContactOf(s).address } }, { words: VOLP.words || {} });
    var f = v.frameEl ? v.frameEl(edt("ev:vol:ed-mail-title", "The confirmation email")) : h("iframe", {});
    add(mailBox, h("div", { class: "vol-mailprev" },
      h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vol:ed-subject" }, text: edt("ev:vol:ed-subject", "Subject") }), " ", h("span", { text: m.subject })),
      h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vol:ed-from-addr" }, text: edt("ev:vol:ed-from-addr", "From") }), " ", h("span", { text: v.SENDER })),
      f));
    if (v.frame) v.frame(f, m.html);
  }
  function settings() {
    var wrap = h("div", { class: "vol-set" });
    var instr = h("textarea", { rows: "3", maxlength: "1500", id: "vol-s-instr" });
    instr.value = s.volSetup.instructions || "";
    instr.addEventListener("input", function () { s.volSetup.instructions = instr.value; if (showMail) paintMail(); });
    var meet = h("input", { type: "text", value: s.volSetup.meetAt || "", maxlength: "160", id: "vol-s-meet" });
    meet.addEventListener("input", function () { s.volSetup.meetAt = meet.value; if (showMail) paintMail(); });
    var who = h("select", { id: "vol-s-contact" });
    add(who, h("option", { value: "", selected: s.volSetup.contact ? null : "", text: edt("ev:vol:ed-contact-same", "The event's primary contact") }));
    DEMO.people.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).forEach(function (p) {
      if (p.email) add(who, h("option", { value: p.email, selected: p.email === s.volSetup.contact ? "" : null, text: p.name || p.email }));
    });
    who.addEventListener("change", function () { s.volSetup.contact = who.value; });
    var opensD = h("input", { type: "date", value: s.volSetup.opensDate || "", id: "vol-s-opens", "aria-label": edt("ev:vol:ed-opens-date", "Date sign-ups open") });
    var opensT = h("input", { type: "time", value: s.volSetup.opensTime || "", step: "900", "aria-label": edt("ev:vol:ed-opens-time", "Time sign-ups open") });
    opensD.addEventListener("change", function () { s.volSetup.opensDate = opensD.value; if (!s.volSetup.opensTime && opensD.value) { s.volSetup.opensTime = "09:00"; opensT.value = "09:00"; } });
    opensT.addEventListener("change", function () { s.volSetup.opensTime = opensT.value; });
    var closeSel = h("select", { id: "vol-s-close" });
    [["end", edt("ev:vol:ed-close-end", "When the event ends")], ["start", edt("ev:vol:ed-close-start", "When the event starts")],
     ["clock", edt("ev:vol:ed-close-clock", "At a set date and time")]].forEach(function (o) {
      add(closeSel, h("option", { value: o[0], selected: s.volSetup.closeRule === o[0] ? "" : null, text: o[1] }));
    });
    var closeD = h("input", { type: "date", value: s.volSetup.closesDate || "", "aria-label": edt("ev:vol:ed-close-date", "Date sign-ups close") });
    var closeT = h("input", { type: "time", value: s.volSetup.closesTime || "", step: "900", "aria-label": edt("ev:vol:ed-close-time", "Time sign-ups close") });
    var closeAt = h("span", { class: "vol-inline" }, closeD, closeT);
    closeAt.hidden = s.volSetup.closeRule !== "clock";
    closeSel.addEventListener("change", function () { s.volSetup.closeRule = closeSel.value; closeAt.hidden = closeSel.value !== "clock"; check(); });
    closeD.addEventListener("change", function () { s.volSetup.closesDate = closeD.value; check(); });
    closeT.addEventListener("change", function () { s.volSetup.closesTime = closeT.value; check(); });
    var cut = h("select", { id: "vol-s-cutoff" });
    (v.CUTOFF || [0]).forEach(function (n) {
      add(cut, h("option", { value: String(n), selected: Number(s.volSetup.cutoffHours || 0) === n ? "" : null,
        text: n === 0 ? edt("ev:vol:ed-cut-start", "Until their shift starts") : edf("ev:vol:ed-cut-before", "Until {hours} before their shift", { hours: volHoursWords(n) }) }));
    });
    cut.addEventListener("change", function () { s.volSetup.cutoffHours = Number(cut.value); });
    var rem = h("select", { id: "vol-s-remind" });
    add(rem, h("option", { value: "", selected: s.volSetup.reminderHours === null || s.volSetup.reminderHours === undefined ? "" : null,
      text: edt("ev:vol:ed-remind-site", "The site's setting") }));
    (v.REMIND || []).forEach(function (n) {
      add(rem, h("option", { value: String(n), selected: s.volSetup.reminderHours === n ? "" : null,
        text: n === 0 ? edt("ev:vol:ed-remind-none", "No reminder") : edf("ev:vol:ed-remind-before", "{hours} before their shift", { hours: volHoursWords(n) }) }));
    });
    rem.addEventListener("change", function () { s.volSetup.reminderHours = rem.value === "" ? null : Number(rem.value); });
    add(wrap, frow(edt("ev:vol:ed-event-instr", "Instructions for everybody"), instr, "vol-s-instr", "ev:vol:ed-event-instr"));
    add(wrap, frow(edt("ev:vol:meet-at", "Meet at"), meet, "vol-s-meet", "ev:vol:meet-at"));
    add(wrap, frow(edt("ev:vol:contact", "Volunteer contact"), who, "vol-s-contact", "ev:vol:contact"));
    add(wrap, frow(edt("ev:vol:ed-opens", "Sign-ups open"), h("span", { class: "vol-inline" }, opensD, opensT,
      h("span", { class: "vol-muted", data: { edit: "ev:vol:ed-opens-blank" }, text: edt("ev:vol:ed-opens-blank", "Blank: as soon as it is saved") })), "vol-s-opens", "ev:vol:ed-opens"));
    add(wrap, frow(edt("ev:vol:ed-closes", "Sign-ups close"), h("span", { class: "vol-inline" }, closeSel, closeAt), "vol-s-close", "ev:vol:ed-closes"));
    add(wrap, frow(edt("ev:vol:ed-cutoff", "Members can change or cancel"), cut, "vol-s-cutoff", "ev:vol:ed-cutoff"));
    add(wrap, frow(edt("ev:vol:ed-remind", "Reminder email"), rem, "vol-s-remind", "ev:vol:ed-remind"));
    return wrap;
  }
  function paintAll() {
    clear(box);
    if (!v) return;
    if (s.volMeta && s.volMeta.loading) {
      add(box, C().skeleton({ kind: "line", lines: 4 }));
      if (s.volLoad) s.volLoad.then(paintAll);
      return;
    }
    if (s.volMeta && s.volMeta.failed) { add(box, h("p", { class: "msg-error", role: "alert", text: s.volMeta.failed })); return; }
    if (!s.volSetup) s.volSetup = volEmptySetup();
    if (signed()) add(box, h("p", { class: "msg-info", text: s.volMeta.people === 1
      ? edt("ev:vol:ed-people-1", "1 person is signed up. A change that moves them is shown to you before it is saved.")
      : edf("ev:vol:ed-people", "{n} people are signed up. A change that moves them is shown to you before it is saved.", { n: s.volMeta.people }) }));
    if (s.volMeta && s.volMeta.state === "cancelled") add(box, h("p", { class: "msg-info", data: { edit: "ev:vol:ed-cancelled" },
      text: edt("ev:vol:ed-cancelled", "This event's volunteer sign-up is cancelled. Open it again from its staffing view.") }));
    if (!ev().date) add(box, h("p", { class: "msg-warn", text: fmt("srv:vol:p-no-date", "Unable to Save. Give the event a date before adding volunteer times.") }));
    var timeBtn = o.setTime ? h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:ed-set-time" },
      text: edt("ev:vol:ed-set-time", "Change the Event's Time"), on: { click: function () { o.setTime(); } } }) : null;
    if (ev().date && !ev().start) add(box, h("div", { class: "msg-warn vol-ask" },
      h("p", { data: { edit: "ev:vol:ed-no-time" }, text: edt("ev:vol:ed-no-time", "Give the event a start and end time, and every role's times are laid out from them.") }),
      timeBtn ? h("div", { class: "vol-acts" }, timeBtn) : null));
    add(box, presetBox);
    paintPresets();
    if (picking()) return;
    add(box, h("div", { class: "vol-ed-hrow" },
      h("h4", { class: "vol-ed-h", data: { edit: "ev:vol:ed-schedule" }, text: edt("ev:vol:ed-schedule", "The Schedule") }),
      ev().start ? timeBtn : null));
    add(box, tlBox);
    add(box, problemBox);
    add(box, h("h4", { class: "vol-ed-h", data: { edit: "ev:vol:ed-roles" }, text: edt("ev:vol:ed-roles", "Roles and Times") }));
    add(box, rolesBox);
    add(box, advanced(edt("ev:vol:ed-settings", "Instructions, contact, deadlines and reminders"), settings(), false, "ev:vol:ed-settings"));
    add(box, h("div", { class: "vol-acts" },
      h("button", { class: "btn btn-quiet btn-compact", type: "button", "aria-expanded": showMail ? "true" : "false",
        text: showMail ? edt("ev:vol:ed-mail-hide", "Hide the Email") : edt("ev:vol:ed-mail-show", "Preview the Confirmation Email"),
        on: { click: function () { showMail = !showMail; paintAll(); } } })));
    add(box, mailBox);
    var p0 = check();
    paintRoles(s.volTouched ? p0 : null); refresh(false);
  }
  paintAll();
  /* The full form changes the date and times beside this editor; it calls this so the clock times follow. */
  box.volRefresh = function () {
    if (!s.volSetup || (s.volMeta && (s.volMeta.loading || s.volMeta.failed))) return;
    if (picking()) paintPresets(); else refresh(true);
  };
  return box;
}

/* ---------------------------------------------------------------------------------------------------------------
   THE EVENT'S OWN SIGN-UP IN THE WIZARD AND THE FULL FORM: choosing it, checking it, and saving it.
   --------------------------------------------------------------------------------------------------------------- */
/* The third choice: the draft starts empty unless an existing setup is loading or loaded. */
function volChoose(s, mode) {
  s.signupMode = mode;
  if (mode === "volunteer" && !s.volSetup && !(s.volMeta && s.volMeta.loading)) s.volSetup = volEmptySetup();
}
/* AN EVENT WITH PEOPLE SIGNED UP cannot be switched to a link or to no sign-up — the server's sentence, said here first. */
function volLeaving(s) {
  if (s.signupMode === "volunteer" || !s.volMeta || !s.volMeta.signups || s.volMeta.state === "cancelled") return "";
  var n = s.volMeta.signups;
  return fmt("srv:vol:off-in-use", "Unable to Save. {n} signed up on Connect. Cancel the event's volunteer sign-up first, or keep it.",
    { n: n === 1 ? "1 person is" : n + " people are" });
}
/* STEP 4's CHECK for the third choice: the setup as the server would clean and place it. */
function vVolunteer(s) {
  if (!VH()) return edt("ev:vol:no-host", "Unable to Continue. Reload the page and try again.");
  if (s.volMeta && s.volMeta.loading) return edt("ev:vol:ed-wait", "Unable to Continue. The volunteer roles are still loading.");
  if (s.volMeta && s.volMeta.failed) return s.volMeta.failed;
  if (!s.volSetup) s.volSetup = volEmptySetup();
  if (!s.volSetup.roles.length) return edt("ev:vol:ed-pick-first", "Unable to Continue. Choose a starting point for the volunteer roles.");
  var p = volDraftProblem(s.volSetup, volEvOf(s));
  if (p) return volProblemWords(p, s.volSetup.roles);
  s.signupUrl = ""; s.full = false;
  return null;
}
function volCountWords(setup) {
  var roles = (setup && setup.roles) || [];
  return (roles.length === 1 ? edt("ev:vol:one-role", "1 role") : edf("ev:vol:n-roles", "{n} roles", { n: roles.length })) + ", " + volTimesWords(setup);
}
function volTimesWords(setup) {
  var t = 0;
  ((setup && setup.roles) || []).forEach(function (r) { t += (r.shifts || []).length; });
  return t === 1 ? edt("ev:vol:one-time", "1 time") : edf("ev:vol:n-times", "{n} times", { n: t });
}
function volModeWord(m) {
  return m === "volunteer" ? edt("ev:vol:mode-volunteer", "Volunteer sign-up on Connect")
    : m === "none" ? edt("ev:step-signup-paint:no-sign-up", "No Sign Up") : edt("ev:step-signup-paint:sign-up-required", "Sign Up Required");
}
/* The review rows for the sign-up's kind and its roles, beside the event's other changes. */
function volDiff(orig, s) {
  var out = [];
  var was = orig.vol ? "volunteer" : orig.signupUrl ? "open" : "none";
  var now = s.signupMode === "volunteer" ? "volunteer" : s.signupMode === "none" ? "none" : "open";
  if (was !== now) out.push({ label: edt("ev:vol:diff-kind", "Sign-ups"), was: volModeWord(was), now: volModeWord(now), step: 3 });
  else if (now === "volunteer" && s.volOrig && s.volSetup && JSON.stringify(s.volSetup) !== s.volOrig) {
    out.push({ label: edt("ev:vol:diff-roles", "Volunteer roles and times"), was: volCountWords(JSON.parse(s.volOrig)), now: volCountWords(s.volSetup), step: 3 });
  }
  return out;
}
/* WHAT THE SAVE CARRIES about the sign-up. Nothing at all when nothing about it changed: the server then keeps the
   setup and follows the event's new date and times, asking first if that moves anybody. */
function volPayload(s, w) {
  var had = !!(w.isEdit && w.orig && w.orig.vol);
  if (s.signupMode === "volunteer") {
    if (!VH() || !s.volSetup || (s.volMeta && (s.volMeta.loading || s.volMeta.failed))) return null;
    if (had && s.volOrig && JSON.stringify(s.volSetup) === s.volOrig) return null;
    return { mode: "volunteer", setup: s.volSetup };
  }
  return had ? { mode: s.signupMode === "none" ? "none" : "link" } : null;
}
function volSaveError(text) {
  var old = DLG_B.querySelector(".msg-error");
  if (old) old.remove();
  var msg = h("p", { class: "msg-error", role: "alert", text: text, tabindex: "-1" });
  DLG_B.appendChild(msg);
  msg.scrollIntoView({ block: "nearest" });
  msg.focus({ preventScroll: true });
}
function volBusy(on) {
  DLG_F.querySelectorAll("button").forEach(function (b) { b.disabled = !!on; });
}
/* THE RUNNING COUNT (responsiveness audit, recommendation 12, 16 November 2026):
   a status line in the dialog body while a save runs — "Saving {i} of {n}…" across
   a repeating run, "Saving…" for a single save. The count is the client's own
   (one save per date, in order), so it counts work actually being done, never an
   estimate. An empty text takes the line away. */
function volStatus(text) {
  var old = DLG_B.querySelector(".vol-status");
  if (!text) { if (old) old.remove(); return; }
  if (!old) { old = h("p", { class: "vol-status muted", role: "status" }); DLG_B.appendChild(old); }
  old.textContent = text;
}
/* BACK TO WHERE THE DIRECTOR WAS, with everything typed still there. */
function volBackToForm() {
  if (WIZ.fromFull) openFullForm(WIZ.st); else drawWizard();
}
/* A SAVE THAT WOULD MOVE OR SQUEEZE VOLUNTEERS, shown before it is made: who, from when to when, and any time left with
   more people than its new limit. Nobody is taken off by a save; that is the staffing view's, one person at a time. */
function volMoveAsk(r, yes) {
  var v = VH(), pv = r.volConfirm || r.preview || { moves: [], over: [] };
  var body = h("div", { class: "vol-move" });
  add(body, h("p", { class: "msg-warn", text: r.error || "" }));
  add(body, volMoveList(pv));
  var go = h("button", { class: "btn btn-primary", type: "button", data: { edit: "ev:vol:move-yes" }, text: edt("ev:vol:move-yes", "Save and Move Them"),
    on: { click: function () { go.disabled = true; yes(); } } });
  var back = h("button", { class: "btn btn-quiet", type: "button", data: { edit: "ev:vol:move-back" }, text: edt("ev:vol:move-back", "Back to the Event"),
    on: { click: function () { volBackToForm(); } } });
  dialog(edt("ev:vol:move-title", "Check Who Moves"), body, [go], back, { wide: true, roomy: true, key: "ev:vol:move-title" });
  if (!v) go.disabled = true;
}
function volMoveList(pv) {
  var wrap = h("div", {});
  if ((pv.moves || []).length) {
    var ul = h("ul", { class: "vol-moves" });
    pv.moves.forEach(function (m) {
      add(ul, h("li", {},
        h("b", { text: m.name || edt("ev:vol:someone", "Someone") }), " ",
        h("span", { text: volMoveWhen(m.from) + "  →  " + volMoveWhen(m.to) }),
        m.squeezed ? h("span", { class: "vol-tag", data: { edit: "ev:vol:shortened" }, text: edt("ev:vol:shortened", "shortened to fit") }) : null));
    });
    add(wrap, ul);
  }
  (pv.over || []).forEach(function (o) {
    add(wrap, h("p", { class: "vol-muted vol-warn", text: edf("ev:vol:over", "{role}: {peak} people on a time with room for {capacity}. Nobody is taken off, and nobody new can sign up until there is room.",
      { role: o.roleName + (o.label ? " · " + o.label : ""), peak: o.peak, capacity: o.capacity }) }));
  });
  return wrap;
}
function volMoveWhen(x) {
  if (!x) return "";
  return (x.roleName ? x.roleName + ", " : "") + volShortWhen(x.date, x.start, x.endDate, x.end);
}
/* THE SAVE, for an event whose sign-up is its own. It waits for the server's answer — a save that would move volunteers
   is asked about, a refusal keeps the form open with what was typed — where the plain save closes at once. A
   repeating event is one save per date, each with its own copy of the roles, in order; a refusal stops the run and
   says how many were made. */
function volCommit(s, dates, vol) {
  var w = WIZ;
  var recs = w.isEdit ? [asRecord(s, s.date)] : dates.map(function (d) { return asRecord(s, d); });
  var bad = vol && vol.setup ? volDraftProblem(vol.setup, volEvOf(s)) : null;
  if (bad) { volSaveError(volProblemWords(bad, vol.setup.roles)); return; }
  volBusy(true);
  var made = 0;
  function send(i, v) {
    volStatus(recs.length > 1
      ? edf("ev:commit:saving-n-of-n", "Saving {i} of {n}…", { i: i + 1, n: recs.length })
      : edt("ev:commit:saving", "Saving…"));
    WRITE.saveEventVol(recs[i], v, w.isEdit ? "" : (w.reqKey ? w.reqKey + "#" + i : ""), function (why) {
      if (!made) { volBackToForm(); volSaveError(why); } else toast(why);
    }).then(function (r) {
      if (r && r.ok) {
        made++;
        if (r.volWarning) toast(r.volWarning);
        if (i + 1 < recs.length) { send(i + 1, vol); return; }
        finish();
        return;
      }
      if (r && r.volConfirm) {
        volMoveAsk(r, function () { send(i, Object.assign({}, v || {}, { confirm: true, baseSrev: r.volConfirm.baseSrev })); });
        return;
      }
      if (made) finish();
    }, function () {
      if (!made) { volBackToForm(); volSaveError(edt("ev:said:unable-to-save-try-again", "Unable to Save. Try again.")); return; }
      finish();
    });
  }
  function finish() {
    volStatus("");
    if (DLG.open) DLG.close();
    /* a staffing view under the wizard would otherwise redraw the figures it loaded before this save */
    volAdminStale();
    /* C-5 — A SCOPED EDIT THROUGH THE SIGN-UP PATH. finish() runs only once the edited
       event itself has saved (an edit sends one record here), so the rest of its series
       follows now, and the series result replaces the plain Saved toast. The other
       events' own sign-ups are guarded by the same per-event rules seriesPropagate's
       saves go through: one whose volunteers would be moved by the new times refuses
       and is named, never silently carried. */
    if (w.isEdit && w.scope && w.scope !== "one" && w.orig && w.orig.series) {
      seriesPropagate(s, w.scope).then(function (res) { seriesResultToast(made, res); reload(); });
      return;
    }
    toast(w.isEdit ? edt("ev:toast:saved", "Saved.")
      : made > 1 ? edf("ev:commit:events-created", "{datesCount} events created.", { datesCount: made }) : edt("ev:commit:event-created", "Event created."));
    reload();
  }
  send(0, vol);
}
/* THE MEMBER PREVIEW on the review step: the card as it will be once saved, with sign-ups open. */
function volPreviewRecord(s, rec) {
  if (s.signupMode === "volunteer") rec.vol = { state: "open", window: "open", room: true, left: null, mine: 0 };
  return rec;
}

/* ---------------------------------------------------------------------------------------------------------------
   ADMIN › EVENTS: FOUR PANES. Volunteer Sign-Ups (every event with its own sign-up, and one event's staffing view at
   #/admin/volsignups/<event id>), Signup Presets, Volunteer Records and Volunteer Email. Each keeps what it last
   loaded here, in VA, because the events page redraws its admin card whenever the events reload.
   --------------------------------------------------------------------------------------------------------------- */
var VA = { at: "", data: null, failed: "", busy: false, note: null, paint: null,
           sel: {}, removing: false, notify: true, cancelling: false, limitAsk: null, applyAsk: false,
           preset: null, rec: null, mailFilter: "", mailShown: 50, rosterMode: false };
function volAdminReset() {
  VA.at = ""; VA.data = null; VA.failed = ""; VA.note = null; VA.sel = {}; VA.removing = false;
  VA.notify = true; VA.cancelling = false; VA.limitAsk = null; VA.applyAsk = false; VA.preset = null;
  VA.rec = null; VA.mailFilter = ""; VA.part = null; VA.rosterMode = false; VOLMSG.fresh = true;
}
/* A message being written to one event's volunteers. It lives for the page load, through every redraw and every
   visit to Staffing or Email Setup; only Send clears it. The guided flow and the Staffing form share the same draft. */
var VOLMSG = { step: 0, eventId: "", drafts: {}, ev: null, evAt: "", evFailed: "", err: "", fresh: false };
function volDraft(id) { return VOLMSG.drafts[id] || (VOLMSG.drafts[id] = { who: "", subject: "", body: "", preview: null, key: "" }); }
function volDraftUsed(M) { return !!(M && (M.subject || M.body)); }
/* Who a message can go to, counted from the people the server listed on each shift. The preview's count is the one
   that sends: a sign-up on a shift no longer in the setup is counted there and not here. */
function volWhoChoices(d) {
  var v = VH(), roles = d.roles || [], every = [];
  function n(shifts) {
    var u = {};
    shifts.forEach(function (sh) { (sh.people || []).forEach(function (p) {
      if (p.username && (!v || !v.isAddress || v.isAddress(p.username))) u[p.username] = 1; }); });
    return Object.keys(u).length;
  }
  roles.forEach(function (r) { every = every.concat(r.shifts || []); });
  var out = [{ value: "", text: edt("ev:vol:adm-msg-all", "Everybody signed up"), n: n(every) }];
  roles.forEach(function (r) {
    out.push({ value: "r|" + r.id, text: r.name, n: n(r.shifts || []) });
    if ((r.shifts || []).length > 1) r.shifts.forEach(function (sh) {
      if (sh.problem) return;
      out.push({ value: "s|" + sh.id, text: "  " + r.name + " · " + (sh.label || volShortWhen(sh.date, sh.start, sh.endDate, sh.end)), n: n([sh]) });
    });
  });
  return out;
}
function volWhoSelect(d, M) {
  var who = h("select", { id: "vol-m-who", class: "adm-w-med" }), cs = volWhoChoices(d);
  if (!cs.some(function (c) { return c.value === M.who; })) M.who = "";
  cs.forEach(function (c) {
    add(who, h("option", { value: c.value, selected: M.who === c.value ? "" : null, disabled: c.n || M.who === c.value ? null : "",
      text: c.text + " (" + c.n + ")" }));
  });
  return who;
}
/* The one request both message screens send: preview with no op, send with op "send" and the preview's key. */
function volMsgBody(id, M, op) {
  var b = { id: id, subject: M.subject, body: M.body, roles: [], shifts: [] };
  if (M.who.charAt(0) === "r") b.roles = [M.who.slice(2)];
  if (M.who.charAt(0) === "s") b.shifts = [M.who.slice(2)];
  if (op) { b.op = op; b.key = M.key; }
  return b;
}
/* When a sent message goes, from the event's staffing view `d`: the server holds a message while the event's emails are
   paused or the event is hidden, and hands it to the sender only while the sender can send. */
function volWhenFact(d) {
  var g = (d && d.gate) || {}, st = (d && d.setup) || {}, ev = (d && d.event) || {};
  var key = st.mailPaused ? "ev:vol:adm-paused-note" : ev.status === "withdrawn" ? "ev:vmsg:when-hidden" : g.sending ? "ev:vmsg:when-next" : null;
  var words = st.mailPaused ? edt("ev:vol:adm-paused-note", "This event's emails are paused. Nothing is lost: they go when you resume them.")
    : ev.status === "withdrawn" ? edt("ev:vmsg:when-hidden", "Waits while this event is hidden.")
    : !g.sending ? g.reason || ""
    : edf("ev:vmsg:when-next", "Email Queued, emails last sent {when}", { when: volStamp(g.lastCheckAt) });
  return h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vmsg:when" }, text: edt("ev:vmsg:when", "When") }), " ", h("span", { data: { edit: key }, text: words }));
}
function volPreviewInto(pv, p, d) {
  var v = VH();
  add(pv, h("p", { class: "vol-fact" }, h("b", { text: p.count === 1 ? edt("ev:vol:adm-goes-1", "Goes to 1 person:") : edf("ev:vol:adm-goes-n", "Goes to {n} people:", { n: p.count }) }),
    " ", h("span", { text: p.names.join(", ") })));
  if (p.blocked) add(pv, h("p", { class: "msg-warn", text: p.blocked }));
  add(pv, h("p", { class: "vol-fact" }, h("b", { text: edt("ev:vol:ed-subject", "Subject") }), " ", h("span", { text: p.sample.subject })));
  if (!p.blocked) add(pv, volWhenFact(d));
  var f = v && v.frameEl ? v.frameEl(p.sample.subject) : h("iframe", {});
  add(pv, f);
  if (v && v.frame) v.frame(f, p.sample.html);
}
function volSplitEvents(events) {
  var today = todayYMD();
  return {
    coming: events.filter(function (x) { return !x.gone && x.date >= today; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }),
    past: events.filter(function (x) { return x.gone || x.date < today; })
  };
}
/* What a pane loaded is out of date: the next paint asks the server again. Notes and choices on the pane stay. */
function volAdminStale() { VA.at = ""; VA.data = null; VA.failed = ""; }
/* One load per pane and address; `then` turns a reply into what the pane keeps. */
function volAdminLoad(key, action, body, then) {
  if (VA.at === key && (VA.data || VA.failed)) return;
  if (VA.at === key && VA.loading) return;
  VA.at = key; VA.data = null; VA.failed = ""; VA.loading = true;
  api(action, body || {}).then(function (r) {
    if (VA.at !== key) return;
    VA.loading = false;
    if (!r || !r.ok) VA.failed = (r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.");
    else VA.data = then ? then(r) : r;
    if (VA.paint) VA.paint();
  }, function () {
    if (VA.at !== key) return;
    VA.loading = false; VA.failed = edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page."); if (VA.paint) VA.paint();
  });
}
/* A press that changes something: the reply replaces what the pane shows, a refusal is said in the server's words. */
function volAdminCall(action, body, done) {
  if (VA.busy) return;
  VA.busy = true; if (VA.paint) VA.paint();
  api(action, body).then(function (r) {
    VA.busy = false;
    if (done(r || { ok: false }) !== false && VA.paint) VA.paint();
  }, function () {
    VA.busy = false; VA.note = { kind: "bad", text: edt("ev:said:unable-to-save-try-again", "Unable to Save. Try again.") };
    if (VA.paint) VA.paint();
  });
}
function volNote() {
  if (!VA.note) return null;
  return h("p", { class: VA.note.kind === "ok" ? "msg-ok" : VA.note.kind === "warn" ? "msg-warn" : "msg-error",
    role: VA.note.kind === "ok" ? "status" : "alert", text: VA.note.text });
}
function volStamp(iso) {
  var v = VH();
  if (!iso || !v) return "";
  var l = v.local(iso);
  return v.shortDate(l.date) + ", " + v.timeWords(l.time);
}
function volKindWord(k) {
  return k === "vol_confirm" ? edt("ev:vol:k-confirm", "Confirmation") : k === "vol_change" ? edt("ev:vol:k-change", "Change")
    : k === "vol_cancel" ? edt("ev:vol:k-cancel", "Cancellation") : k === "vol_remind" ? edt("ev:vol:k-remind", "Reminder")
    : edt("ev:vol:k-message", "Message");
}
function volStatusWord(s) {
  return s === "scheduled" ? edt("ev:vol:st-scheduled", "Scheduled") : s === "queued" ? edt("ev:vol:st-queued", "Waiting to Send")
    : s === "sending" ? edt("ev:vol:st-sending", "Sending") : s === "sent" ? edt("ev:vol:st-sent", "Sent")
    : s === "failed" ? edt("ev:vol:st-failed", "Failed") : s === "uncertain" ? edt("ev:vol:st-uncertain", "Uncertain")
    : edt("ev:vol:st-cancelled", "Not Sent");
}
function volStatusPill(s) {
  return s === "sent" ? "pill-open" : s === "failed" || s === "uncertain" ? "pill-full" : s === "cancelled" ? "pill-past" : "pill-info";
}
function volStateWord(st, win) {
  if (st === "cancelled") return edt("ev:vol:adm-cancelled", "Cancelled");
  if (win === "moving") return edt("ev:vol:adm-moving", "Times Changed");
  if (st === "closed") return edt("ev:vol:adm-closed", "Closed");
  if (win === "not-yet") return edt("ev:signup-label:sign-ups-soon", "Sign-Ups Open Soon");
  if (win === "ended") return edt("ev:vol:adm-ended", "Ended");
  return edt("ev:signup-label:sign-ups-open", "Sign-Ups Open");
}
/* AN EMAIL AS IT WENT, OR WILL GO, in a frame of its own: the server renders it, with the words it holds now. */
function volShowEmail(id) {
  api("adminVolMail", { emailId: id }).then(function (r) {
    if (!r || !r.ok) { toast((r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.")); return; }
    var m = r.email, v = VH();
    var f = v && v.frameEl ? v.frameEl(m.subject) : h("iframe", {});
    var body = h("div", { class: "vol-mailprev" },
      h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vol:ed-subject" }, text: edt("ev:vol:ed-subject", "Subject") }), " ", h("span", { text: m.subject })),
      h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vol:adm-to" }, text: edt("ev:vol:adm-to", "To") }), " ", h("span", { text: m.name || m.to })),
      h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vol:adm-status" }, text: edt("ev:vol:adm-status", "Status") }), " ",
        h("span", { text: volStatusWord(m.status) + (m.error ? " · " + m.error : "") })),
      f);
    dialog(volKindWord(m.kind), body, [closeBtn()], null, { wide: true, icon: "i-mail" });
    if (v && v.frame) v.frame(f, m.html);
  });
}
/* ONE EMAIL'S ROW, the same in the staffing view and on Volunteer Email. */
function volEmailRow(m, withEvent, after) {
  var acts = h("div", { class: "adm-item-acts" },
    h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:adm-view" }, text: edt("ev:vol:adm-view", "View"),
      on: { click: function () { volShowEmail(m.id); } } }),
    m.status === "failed" ? h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:adm-retry" }, text: edt("ev:vol:adm-retry", "Try Again"),
      on: { click: function () { volAdminCall("adminVolMailSet", { op: "retry", ids: [m.id] }, function (r) {
        VA.note = r.ok ? { kind: "ok", text: edt("ev:vol:adm-retried", "It goes again on the sender's next run.") } : { kind: "bad", text: r.error };
        after(); }); } } }) : null,
    m.status === "scheduled" || m.status === "queued" || m.status === "failed"
      ? h("button", { class: "btn btn-quiet btn-compact adm-danger", type: "button", data: { edit: "ev:vol:adm-cancel-email" }, text: edt("ev:vol:adm-cancel-email", "Don't Send"),
        on: { click: function () { volAdminCall("adminVolMailSet", { op: "cancel", ids: [m.id] }, function (r) {
          VA.note = r.ok ? { kind: "ok", text: edt("ev:vol:adm-not-sending", "That email will not be sent.") } : { kind: "bad", text: r.error };
          after(); }); } } }) : null);
  var when = m.status === "sent" ? m.sentAt : m.status === "scheduled" ? m.sendAfter : m.createdAt;
  return h("div", { class: "adm-item" },
    h("div", { class: "adm-item-main" },
      h("div", { class: "adm-item-head" },
        h("span", { class: "adm-item-name", text: volKindWord(m.kind) + " · " + (m.name || edt("ev:vol:someone", "Someone")) }),
        h("span", { class: cx("pill", volStatusPill(m.status)), text: volStatusWord(m.status) })),
      h("p", { class: "adm-item-meta", text: (withEvent && m.eventName ? m.eventName + " · " : "") + m.subject +
        (when ? " · " + (m.status === "scheduled" ? edf("ev:vol:adm-goes", "goes {when}", { when: volStamp(when) }) : volStamp(when)) : "") +
        (m.tries > 1 ? " · " + edf("ev:vol:adm-tries", "{n} tries", { n: m.tries }) : "") }),
      m.error && m.status !== "sent" ? h("p", { class: "adm-item-meta", text: m.error }) : null),
    acts);
}
function volGateNote(gate) {
  if (!gate || gate.sending) return null;
  return h("p", { class: "msg-warn", text: gate.reason || "" });
}

/* ================= ROSTER EMAILS: THE SETTINGS CARD ON THE VOLUNTEERS SCREEN =================
   The roster emails' site-wide settings — the pair's switch, and whether they are on by
   default — are drawn on the Volunteers screen (the combine of December 2026, which
   retired the separate Sign-Ups pane): the same section that pane drew, super admins
   only, over the same version-checked read and save. The read is super-only on the
   server, and the section is drawn only when that read answered. */
var RSET = { settings: null, failed: false, loading: false };
function rosterSettingsLoad() {
  if (!isSuper() || RSET.settings || RSET.failed || RSET.loading) return;
  RSET.loading = true;
  api("adminEventRosterSettings", {}).then(function (r) {
    RSET.loading = false;
    if (r && r.ok) RSET.settings = r.settings; else RSET.failed = true;
    if (VA.paint) VA.paint();
  }, function () { RSET.loading = false; RSET.failed = true; });
}
function rosterSettingsSec() {
  if (!isSuper() || !RSET.settings) return null;
  var st = RSET.settings;
  var sec = h("section", { class: "adm-sec" },
    h("h2", { class: "adm-sec-h", data: { edit: "ev:signups:sec-settings" }, text: edt("ev:signups:sec-settings", "Roster Emails") }));
  add(sec, h("p", { class: "adm-item-meta", data: { edit: "ev:signups:settings-note" },
    text: edt("ev:signups:settings-note", "The contact person for an event is emailed who has signed up, 24 hours before it starts and again 1 hour before. A contact can turn these off in My Account; off here turns them off for everyone.") }));
  var onBox = h("input", { type: "checkbox", id: "sr-set-on", checked: st.on ? "" : null });
  var defBox = h("input", { type: "checkbox", id: "sr-set-def", checked: st.defaultOn ? "" : null });
  add(sec, h("div", { class: "adm-list" },
    h("label", { class: "vol-check", for: "sr-set-on" }, onBox,
      h("span", { data: { edit: "ev:signups:set-on" }, text: edt("ev:signups:set-on", "Roster emails") })),
    h("label", { class: "vol-check", for: "sr-set-def" }, defBox,
      h("span", { data: { edit: "ev:signups:set-default" }, text: edt("ev:signups:set-default", "On by default for contact people") }))));
  var save = h("button", { class: "btn btn-primary btn-compact", type: "button", data: { edit: "ev:signups:set-save" },
    text: edt("ev:signups:set-save", "Save"), on: { click: function () {
      if (save.disabled) return;
      save.disabled = true;
      api("adminSaveEventRosterSettings", {
        on: onBox.checked, defaultOn: defBox.checked, expectedVersion: st.version
      }).then(function (r) {
        save.disabled = false;
        if (r && r.ok) { RSET.settings = r.settings; toast(edt("ev:toast:saved", "Saved.")); }
        else toast((r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page."));
        if (VA.paint) VA.paint();
      }, function () {
        save.disabled = false;
        toast(edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page."));
      });
    } } });
  add(sec, h("div", { class: "adm-bar" }, save));
  return sec;
}
/* One roster line's day and times, Madison time, from the slot's own instants — the
   words the roster table has always used. */
function rosterDayWords(iso) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "long", month: "long", day: "numeric" }).format(new Date(iso));
}
function rosterTimeWords(iso) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/* ================= VOLUNTEERS: sign-ups, assignments and recorded participation, each in its own section =================
   Sign-Ups says whether each event is taking sign-ups and how many came in; Assignments is who is on each event's roles
   and times, with Staffing to change them; Participation is what the record counts, and opens Volunteer Records. Past
   events stay under a fold in the first two. Message Volunteers is drawn only for a person the registry lets open it. */
function volListBlock() {
  var box = h("div", {});
  VA.paint = function () { clear(box); paint(); };
  volAdminLoad("list", "adminVolEvents", {});
  rosterSettingsLoad();
  var mail = H().adminPane ? H().adminPane("volmail") : null;
  var recs = H().adminPane ? H().adminPane("volrecords") : null;
  function paint() {
    if (mail) add(box, h("div", { class: "adm-bar" },
      h("a", { class: "btn btn-secondary btn-compact", href: mail.href, data: { edit: "ev:vol:adm-msg-go" }, text: edt("ev:vol:adm-msg-go", "Message Volunteers") })));
    add(box, volNote());
    add(box, rosterSettingsSec());
    if (VA.failed) { add(box, h("p", { class: "msg-error", text: VA.failed })); return; }
    if (!VA.data) { add(box, C().skeleton({ kind: "line", lines: 4 })); return; }
    var d = VA.data;
    add(box, volGateNote(d.gate));
    var split = volSplitEvents(d.events), coming = split.coming, past = split.past;
    add(box, sec("ev:vol:sec-signups", edt("ev:vol:sec-signups", "Sign-Ups"), coming, past, signRow, "vol-sec-signups"));
    add(box, sec("ev:vol:sec-assign", edt("ev:vol:sec-assign", "Assignments"), coming, past, staffRow, "vol-sec-assign"));
    if (recs) add(box, partSec());
  }
  function sec(key, title, coming, past, row, cls) {
    var s = h("section", { class: cx("adm-sec", cls) }, h("h2", { class: "adm-sec-h", data: { edit: key }, text: title }));
    var list = h("div", { class: "adm-list" });
    coming.forEach(function (x) { add(list, row(x)); });
    if (!coming.length) add(list, h("p", { class: "adm-empty", data: { edit: "ev:vol:adm-none" },
      text: edt("ev:vol:adm-none", "No upcoming event takes its own sign-ups. Choose Create a Volunteer Signup when adding or editing an event.") }));
    add(s, list);
    if (past.length) {
      var pl = h("div", { class: "adm-list" });
      past.forEach(function (x) { add(pl, row(x)); });
      add(s, h("details", { class: "adm-fold" },
        h("summary", { data: { edit: "ev:vol:adm-past" }, text: edt("ev:vol:adm-past", "Past Events") }),
        h("div", { class: "adm-fold-body" }, pl)));
    }
    return s;
  }
  function nameOf(x) { return x.gone ? edt("ev:vol:adm-gone", "An event no longer on the site") : x.name; }
  function hiddenWord(x) { return x.hidden ? edt("ev:tax:hidden-suffix", " · Hidden").replace(/^\s*·\s*/, "") : ""; }
  /* SIGN-UPS: is the event taking them, and how many came in against the places */
  function signRow(x) {
    var v = VH();
    var bits = [x.date && v ? v.dateWords(x.date) : "", volStateWord(x.state, x.window)];
    bits.push(x.places === null
      ? edf("ev:vol:adm-signed-unl", "{n} signed up · Unlimited", { n: x.signups })
      : x.places === 1 ? edf("ev:vol:adm-signed-of-1", "{n} signed up · 1 place", { n: x.signups })
      : edf("ev:vol:adm-signed-of", "{n} signed up · {places} places", { n: x.signups, places: x.places }));
    bits.push(hiddenWord(x));
    return h("div", { class: cx("adm-item", x.hidden && "is-hidden") },
      h("div", { class: "adm-item-main" },
        h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: nameOf(x) })),
        h("p", { class: "adm-item-meta", text: bits.filter(Boolean).join(" · ") })));
  }
  /* ASSIGNMENTS: who is on the event's roles and times, what its emails are doing, and Staffing to change it */
  function staffRow(x) {
    var bits = [x.people === 0 ? edt("ev:vol:as-people-0", "Nobody assigned yet")
      : x.people === 1 ? edt("ev:vol:as-people-1", "1 person assigned") : edf("ev:vol:as-people", "{n} people assigned", { n: x.people })];
    if (x.moving) bits.push(edt("ev:vol:adm-moving", "Times Changed"));
    if (x.mail.failed) bits.push(x.mail.failed === 1 ? edt("ev:vol:adm-mail-failed-1", "1 email failed")
      : edf("ev:vol:adm-mail-failed", "{n} emails failed", { n: x.mail.failed }));
    if (x.paused) bits.push(edt("ev:vol:adm-paused", "Emails paused"));
    bits.push(hiddenWord(x));
    return h("div", { class: cx("adm-item", x.hidden && "is-hidden") },
      h("div", { class: "adm-item-main" },
        h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: nameOf(x) })),
        h("p", { class: "adm-item-meta", text: bits.filter(Boolean).join(" · ") })),
      h("div", { class: "adm-item-acts" },
        h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:adm-staffing" }, text: edt("ev:vol:adm-staffing", "Staffing"),
          "aria-label": edf("ev:vol:adm-staffing-for", "Staffing for {name}", { name: nameOf(x) }),
          on: { click: function () { H().go("#/admin/volsignups/" + encodeURIComponent(x.eventId)); } } })));
  }
  /* PARTICIPATION: the record's totals over every date, read once per visit, and Open to Volunteer Records */
  function partSec() {
    var meta = h("p", { class: "adm-item-meta" });
    function fill() {
      var P = VA.part;
      if (!P || P.loading) { meta.textContent = edt("ev:vol:adm-loading", "Loading…"); return; }
      if (P.failed) { meta.textContent = P.failed; return; }
      var t = P.r.totals || { people: 0, recorded: 0 };
      meta.textContent = [edt("ev:vol:rec-all", "Every date"),
        t.people === 1 ? edt("ev:vol:rec-one-person", "1 person") : edf("ev:vol:rec-n-people", "{n} people", { n: t.people }),
        edf("ev:vol:rec-total-sum", "Recorded, added up: {n}", { n: t.recorded })].join(" · ");
    }
    /* the answer is written into whichever copy of this row is on the screen when it lands */
    function landed() {
      var on = document.querySelector(".vol-sec-part .adm-item-meta");
      if (on && on !== meta) { meta = on; }
      fill();
    }
    if (!VA.part) {
      VA.part = { loading: true };
      api("adminVolRecords", { includeHidden: false }).then(function (r) {
        VA.part = r && r.ok ? { r: r } : { failed: (r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.") };
        landed();
      }, function () { VA.part = { failed: edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.") }; landed(); });
    }
    fill();
    return h("section", { class: "adm-sec vol-sec-part" },
      h("h2", { class: "adm-sec-h", data: { edit: "ev:vol:sec-part" }, text: edt("ev:vol:sec-part", "Participation") }),
      h("div", { class: "adm-list" },
        h("div", { class: "adm-item" },
          h("div", { class: "adm-item-main" },
            h("p", { class: "adm-item-name", data: { edit: "admin:pane:" + recs.id + ":title" }, text: recs.title }),
            meta),
          h("div", { class: "adm-item-acts" },
            h("a", { class: "btn btn-secondary btn-compact", href: recs.href, data: { edit: "ev:wk-sum:open" },
              text: edt("ev:wk-sum:open", "Open"), "aria-label": edf("ev:wk-sum:open-name", "Open {name}", { name: recs.title }) })))));
  }
  paint();
  return box;
}

/* ================= ONE EVENT'S STAFFING VIEW ================= */
function volStaffBlock(id) {
  var box = h("div", { class: "vol-adm" });
  VA.paint = function () { clear(box); paint(); };
  volAdminLoad("staff|" + id, "adminVolEvent", { id: id });
  /* Every change here answers with the whole view again, so the screen is what the server holds. */
  function took(r, okText) {
    if (r.ok) { VA.data = r; VA.sel = {}; VA.removing = false; VA.cancelling = false; VA.limitAsk = null; VA.applyAsk = false;
                VA.note = okText ? { kind: "ok", text: okText } : null; reload(); return; }
    VA.note = { kind: "bad", text: r.error || edt("ev:said:unable-to-save-try-again", "Unable to Save. Try again.") };
    if (r.stale) { VA.at = ""; volAdminLoad("staff|" + id, "adminVolEvent", { id: id }); }
  }
  function paint() {
    if (VA.failed) { add(box, h("p", { class: "msg-error", text: VA.failed })); return; }
    if (!VA.data) { add(box, C().skeleton({ kind: "line", lines: 4 })); return; }
    var d = VA.data, st = d.setup, v = VH(), ev = d.event;
    add(box, h("h3", { class: "adm-sec-h", text: ev.gone ? edt("ev:vol:adm-gone", "An event no longer on the site") : ev.name }));
    if (!ev.gone) add(box, h("p", { class: "adm-item-meta", text: [v ? v.dateWords(ev.date) : ev.date,
      ev.start && v ? v.spanWords(ev.date, ev.start, ev.endDate || ev.date, ev.end) : "", ev.location].filter(Boolean).join(" · ") }));
    add(box, modeBar());
    if (VA.rosterMode) { add(box, rosterSec(d)); return; }
    add(box, bar(d));
    add(box, volNote());
    /* what a member would be told now, and why emails might be waiting */
    var said = st.window === "open"
      ? edf("ev:vol:adm-open-until", "Sign-ups are open until {when}.", { when: volStamp(st.closesAt) })
      : volWindowWords({ setup: st });
    add(box, h("p", { class: st.window === "open" ? "msg-ok" : "msg-info", text: said }));
    add(box, volGateNote(d.gate));
    if (st.mailPaused) add(box, h("p", { class: "msg-warn", data: { edit: "ev:vol:adm-paused-note" },
      text: edt("ev:vol:adm-paused-note", "This event's emails are paused. Nothing is lost: they go when you resume them.") }));
    if (VA.cancelling) add(box, cancelAsk());
    if (d.move) add(box, movePanel(d));
    add(box, h("p", { class: "adm-item-meta", text: [
      st.contactName ? edf("ev:vol:adm-contact", "Contact: {name}", { name: st.contactName }) : "",
      Number(st.cutoffHours) ? edf("ev:vol:adm-cutoff", "Members can change until {hours} before their shift", { hours: volHoursWords(Number(st.cutoffHours)) })
        : edt("ev:vol:adm-cutoff-0", "Members can change until their shift starts"),
      Number(st.reminderEffective) ? edf("ev:vol:adm-remind", "Reminder {hours} before", { hours: volHoursWords(Number(st.reminderEffective)) })
        : edt("ev:vol:adm-remind-0", "No reminder")].filter(Boolean).join(" · ") }));
    (d.roles || []).forEach(function (r) { add(box, roleSec(d, r)); });
    VA._rmSlot = h("div", { class: "vol-rm-slot" });
    add(box, VA._rmSlot);
    fillRemoveSlot();
    add(box, rosterFold(d));
    add(box, endedFold(d));
    add(box, emailsFold(d));
    add(box, messageSec(d));
    add(box, auditFold(d));
  }
  function bar(d) {
    var st = d.setup, b = h("div", { class: "adm-bar" });
    if (st.state === "open") add(b, h("button", { class: "btn btn-secondary btn-compact", type: "button", disabled: VA.busy ? "" : null,
      data: { edit: "ev:vol:adm-close" }, text: edt("ev:vol:adm-close", "Close Sign-Ups"),
      on: { click: function () { volAdminCall("adminVolState", { id: id, state: "closed" }, function (r) { took(r, edt("ev:vol:adm-closed-ok", "Sign-ups are closed. Everybody already on stays on.")); }); } } }));
    else add(b, h("button", { class: "btn btn-primary btn-compact", type: "button", disabled: VA.busy ? "" : null,
      data: { edit: st.state === "cancelled" ? "ev:vol:adm-reopen" : "ev:vol:adm-open" },
      text: st.state === "cancelled" ? edt("ev:vol:adm-reopen", "Open Again") : edt("ev:vol:adm-open", "Open Sign-Ups"),
      on: { click: function () { volAdminCall("adminVolState", { id: id, state: "open" }, function (r) { took(r, edt("ev:vol:adm-opened", "Sign-ups are open.")); }); } } }));
    add(b, h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:adm-csv" }, text: edt("ev:vol:adm-csv", "Download CSV"),
      on: { click: function () {
        api("adminVolCsv", { id: id }).then(function (r) {
          if (!r || !r.ok) { toast((r && r.error) || edt("ev:said:unable-to-save-try-again", "Unable to Save. Try again.")); return; }
          if (VH() && VH().download) VH().download(r.csv, r.filename);
        });
      } } }));
    var e = S.events.filter(function (x) { return x.id === id; })[0];
    if (e) add(b, h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:adm-share" }, text: edt("ev:vol:adm-share", "Share Sign-Up Link"),
      on: { click: function () { shareEvent(e, b); } } }));
    if (e) add(b, h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:adm-edit" }, text: edt("ev:vol:adm-edit", "Edit Roles and Times"),
      on: { click: function () { openWizard(e); WIZ.i = 3; drawWizard(); } } }));
    add(b, h("button", { class: "btn btn-quiet btn-compact", type: "button",
      data: { edit: st.mailPaused ? "ev:vol:adm-resume" : "ev:vol:adm-pause" },
      text: st.mailPaused ? edt("ev:vol:adm-resume", "Resume Emails") : edt("ev:vol:adm-pause", "Pause Emails"),
      on: { click: function () {
        volAdminCall("adminVolMailSet", { op: st.mailPaused ? "resume" : "pause", id: id }, function (r) {
          if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
          VA.note = { kind: "ok", text: r.paused ? edt("ev:vol:adm-paused-ok", "Emails for this event are paused.") : edt("ev:vol:adm-resumed-ok", "Emails for this event are going again.") };
          VA.at = ""; volAdminLoad("staff|" + id, "adminVolEvent", { id: id });
        });
      } } }));
    if (d.canMessage) add(b, h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:adm-msg-go" }, text: edt("ev:vol:adm-msg-go", "Message Volunteers"),
      on: { click: function () { var s = document.getElementById("vol-m-subj"); if (s) { s.scrollIntoView({ block: "center" }); s.focus(); } } } }));
    if (st.state !== "cancelled") add(b, h("span", { class: "adm-bar-end" },
      h("button", { class: "btn btn-quiet btn-compact adm-danger", type: "button", data: { edit: "ev:vol:adm-cancel" }, text: edt("ev:vol:adm-cancel", "Cancel the Sign-Up"),
        on: { click: function () { VA.cancelling = true; VA.paint(); } } })));
    return b;
  }
  /* CANCELLING TAKES EVERYBODY OFF, so it is said, with the count, before it is done. */
  function cancelAsk() {
    var n = 0;
    (VA.data.roles || []).forEach(function (r) { r.shifts.forEach(function (s) { n += s.people.length; }); });
    var tell = h("input", { type: "checkbox", id: "vol-c-notify", checked: VA.notify ? "" : null });
    tell.addEventListener("change", function () { VA.notify = tell.checked; });
    return h("div", { class: "msg-warn vol-ask", role: "alert" },
      h("p", { text: fmt("srv:vol:confirm-cancel", "Confirm to cancel this event's volunteer sign-up. Everybody signed up is taken off.") }),
      n ? h("label", { class: "vol-check", for: "vol-c-notify" }, tell,
        h("span", { text: n === 1 ? edt("ev:vol:adm-email-1", "Email the 1 person signed up") : edf("ev:vol:adm-email-n", "Email the {n} people signed up", { n: n }) })) : null,
      h("div", { class: "vol-acts" },
        h("button", { class: "btn btn-secondary btn-compact adm-danger", type: "button", disabled: VA.busy ? "" : null,
          data: { edit: "ev:vol:adm-cancel" }, text: edt("ev:vol:adm-cancel", "Cancel the Sign-Up"),
          on: { click: function () { volAdminCall("adminVolState", { id: id, state: "cancelled", confirm: true, notify: VA.notify }, function (r) {
            took(r, edt("ev:vol:adm-cancelled-ok", "The sign-up is cancelled. Nobody can sign up until it is opened again.")); }); } } }),
        h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:keep" }, text: edt("ev:vol:keep", "Keep It"),
          on: { click: function () { VA.cancelling = false; VA.paint(); } } })));
  }
  /* THE EVENT MOVED WITHOUT ITS SIGN-UP (a file import, a restore): nobody new can sign up until the new times are
     applied, and applying shows who moves first. */
  function movePanel(d) {
    var m = d.move, wrap = h("div", { class: "msg-warn vol-ask", role: "alert" });
    add(wrap, h("p", { text: fmt("srv:vol:moving", "This event's times have just changed. Sign-ups reopen when a director confirms the new schedule.") }));
    if (m.problem) { add(wrap, h("p", { text: m.problem })); return wrap; }
    add(wrap, volMoveList(m.preview));
    add(wrap, h("div", { class: "vol-acts" },
      h("button", { class: "btn btn-primary btn-compact", type: "button", disabled: VA.busy ? "" : null,
        data: { edit: "ev:vol:adm-apply" }, text: edt("ev:vol:adm-apply", "Apply the New Times"),
        on: { click: function () {
          volAdminCall("adminVolSave", { id: id, applyMove: true, confirm: true, baseSrev: m.preview.baseSrev, baseRev: d.setup.rev }, function (r) {
            if (!r.ok && r.needConfirm) { VA.at = ""; volAdminLoad("staff|" + id, "adminVolEvent", { id: id }); VA.note = { kind: "warn", text: r.error }; return; }
            took(r, edt("ev:vol:adm-applied", "The new times are applied, and everybody who moved is emailed."));
          });
        } } })));
    return wrap;
  }
  /* ITEM 85: the remove panel lives in its own slot, so a tick refills only this slot —
     the pane, its scroll and the ticked box itself are never repainted for a tick. */
  function fillRemoveSlot() {
    if (!VA._rmSlot) return;
    clear(VA._rmSlot);
    if (VA.data && Object.keys(VA.sel).length) add(VA._rmSlot, removePanel(VA.data));
  }
  /* ONE ROLE: each time with its places, its limit, and who is on it. */
  function roleSec(d, r) {
    var v = VH(), sec = h("div", { class: "adm-sec" }, h("h4", { class: "adm-sec-h", text: r.name }));
    var list = h("div", { class: "adm-list" });
    r.shifts.forEach(function (sh) {
      var main = h("div", { class: "adm-item-main" },
        h("div", { class: "adm-item-head" },
          h("span", { class: "adm-item-name", text: (sh.label ? sh.label + " · " : "") + (sh.problem ? volProblemShort(sh.problem)
            : volShortWhen(sh.date, sh.start, sh.endDate, sh.end)) }),
          h("span", { class: "adm-item-meta", text: sh.capacity === null
            ? edf("ev:vol:adm-n-unl", "{n} signed up · Unlimited", { n: sh.people.length })
            : sh.capacity === 1 ? edf("ev:vol:adm-taken-1", "{taken} of 1 place taken", { taken: sh.taken })
            : edf("ev:vol:adm-taken", "{taken} of {capacity} places taken", { taken: sh.taken, capacity: sh.capacity }) })),
        sh.kind === "flex" ? h("p", { class: "adm-item-meta", text: edf("ev:vol:adm-flex", "Flexible, at least {stay}", { stay: v ? v.duration(sh.minStay || 15) : "" }) }) : null);
      var people = h("ul", { class: "vol-people vol-people-adm" });
      sh.people.forEach(function (p) {
        var cb = h("input", { type: "checkbox", id: "vol-sel-" + p.id, checked: VA.sel[p.id] ? "" : null });
        cb.addEventListener("change", function () { if (cb.checked) VA.sel[p.id] = p.name || p.username; else delete VA.sel[p.id]; fillRemoveSlot(); });
        add(people, h("li", {},
          h("label", { class: "vol-check", for: "vol-sel-" + p.id }, cb, h("span", { class: "nm", text: p.name || p.username })),
          h("span", { class: "tm", text: [p.username, sh.kind === "flex" && v ? v.spanWords(p.date, p.start, p.endDate, p.end) : "",
            p.createdAt ? edf("ev:vol:adm-since", "signed up {when}", { when: volStamp(p.createdAt) }) : ""].filter(Boolean).join(" · ") })));
      });
      if (sh.people.length) add(main, people);
      if (VA.limitAsk && VA.limitAsk.shiftId === sh.id) add(main, limitAsk(d));
      add(list, h("div", { class: "adm-item" }, main, h("div", { class: "adm-item-ctl" }, limitCtl(d, r, sh))));
    });
    add(sec, list);
    return sec;
  }
  /* A LIMIT, OR UNLIMITED. A limit below the people already on a time is asked about, and nobody is taken off. */
  function limitCtl(d, r, sh) {
    var unl = h("input", { type: "checkbox", id: "vol-lu-" + sh.id, checked: sh.capacity === null ? "" : null });
    var n = h("input", { type: "number", class: "adm-w-num", min: "1", max: "500", value: sh.capacity === null ? "" : String(sh.capacity),
      disabled: sh.capacity === null ? "" : null, "aria-label": edf("ev:vol:adm-places-for", "Places for {role}", { role: r.name }) });
    unl.addEventListener("change", function () { n.disabled = unl.checked; if (!unl.checked && !n.value) n.value = String(Math.max(1, sh.people.length)); });
    var save = h("button", { class: "btn btn-secondary btn-compact", type: "button", disabled: VA.busy ? "" : null,
      data: { edit: "ev:vol:adm-save-limit" }, text: edt("ev:vol:adm-save-limit", "Save Limit"),
      on: { click: function () {
        var cap = unl.checked ? null : Math.round(Number(n.value));
        if (cap === sh.capacity) return;
        var setup = JSON.parse(JSON.stringify(d.setup));
        setup.roles.forEach(function (rr) { rr.shifts.forEach(function (ss) { if (ss.id === sh.id) ss.capacity = cap; }); });
        sendLimit(setup, sh.id, false, 0);
      } } });
    /* one line — Places, the box, Unlimited, Save — that wraps only when the row is too narrow for it */
    return h("div", { class: "vol-limit" },
      h("span", { class: "adm-pair-l", data: { edit: "ev:vol:ed-places" }, text: edt("ev:vol:ed-places", "Places") }), n,
      h("label", { class: "vol-check", for: "vol-lu-" + sh.id }, unl, h("span", { data: { edit: "ev:vol:unlimited" }, text: edt("ev:vol:unlimited", "Unlimited") })),
      save);
  }
  function sendLimit(setup, shiftId, confirm, baseSrev) {
    var body = { id: id, setup: setup, baseRev: VA.data.setup.rev };
    if (confirm) { body.confirm = true; body.baseSrev = baseSrev; }
    volAdminCall("adminVolSave", body, function (r) {
      if (!r.ok && r.needConfirm === "move") { VA.limitAsk = { shiftId: shiftId, setup: setup, preview: r.preview, error: r.error }; VA.note = null; return; }
      took(r, edt("ev:vol:adm-limit-ok", "The limit is saved."));
    });
  }
  function limitAsk() {
    var a = VA.limitAsk;
    return h("div", { class: "msg-warn vol-ask", role: "alert" },
      h("p", { text: a.error }), volMoveList(a.preview),
      h("div", { class: "vol-acts" },
        h("button", { class: "btn btn-secondary btn-compact", type: "button", disabled: VA.busy ? "" : null,
          data: { edit: "ev:vol:adm-limit-yes" }, text: edt("ev:vol:adm-limit-yes", "Save the Limit"),
          on: { click: function () { sendLimit(a.setup, a.shiftId, true, a.preview.baseSrev); } } }),
        h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:keep" }, text: edt("ev:vol:keep", "Keep It"),
          on: { click: function () { VA.limitAsk = null; VA.paint(); } } })));
  }
  /* TAKING PEOPLE OFF: who, and whether they are emailed. Kept as Removed, never deleted. */
  function removePanel() {
    var ids = Object.keys(VA.sel), names = ids.map(function (k) { return VA.sel[k]; });
    var tell = h("input", { type: "checkbox", id: "vol-rm-tell", checked: VA.notify ? "" : null });
    tell.addEventListener("change", function () { VA.notify = tell.checked; });
    return h("div", { class: "adm-sec vol-remove" },
      h("h4", { class: "adm-sec-h", text: ids.length === 1 ? edf("ev:vol:adm-rm-1", "Remove {name}", { name: names[0] })
        : edf("ev:vol:adm-rm-n", "Remove {n} Sign-Ups", { n: ids.length }) }),
      ids.length > 1 ? h("p", { class: "adm-item-meta", text: names.join(", ") }) : null,
      h("label", { class: "vol-check", for: "vol-rm-tell" }, tell,
        h("span", { data: { edit: "ev:vol:adm-rm-tell" }, text: edt("ev:vol:adm-rm-tell", "Email them that a director took them off") })),
      h("div", { class: "adm-bar" },
        h("button", { class: "btn btn-secondary btn-compact adm-danger", type: "button", disabled: VA.busy ? "" : null,
          text: ids.length === 1 ? edt("ev:vol:adm-rm-go-1", "Remove This Sign-Up") : edf("ev:vol:adm-rm-go", "Remove {n} Sign-Ups", { n: ids.length }),
          on: { click: function () {
            volAdminCall("adminVolRemove", { id: id, signupIds: ids, notify: VA.notify }, function (r) {
              took(r, r.ok ? (r.removed === 1 ? edt("ev:vol:adm-rm-ok-1", "1 sign-up removed. It stays in the record as Removed.")
                : r.removed === 1 ? edt("ev:vol:adm-rm-ok-1", "1 sign-up removed. It stays in the record as Removed.")
                : edf("ev:vol:adm-rm-ok", "{n} sign-ups removed. They stay in the record as Removed.", { n: r.removed })) : "");
            });
          } } }),
        h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:adm-rm-none" }, text: edt("ev:vol:adm-rm-none", "Clear the Selection"),
          on: { click: function () { VA.sel = {}; box.querySelectorAll("input[id^='vol-sel-']").forEach(function (c) { c.checked = false; }); fillRemoveSlot(); } } })));
  }
  /* TWO MODES ON TOP OF ONE LIST (workflow review verdict C1, 3 December 2026): the
     staffing mode above is the working surface, and Roster mode is the event-day
     door check - the same sign-ups read, drawn as the sheet's table only, with no
     assign, remove, message or settings control rendered at all, so nothing on the
     screen can change a sign-up while it is open for checking people in. */
  function modeBar() {
    var b = h("div", { class: "adm-bar", role: "group",
      "aria-label": edt("ev:vol:adm-mode-label", "How this event is shown") });
    function modeBtn(on, key, words, set) {
      return h("button", { class: on ? "btn btn-primary btn-compact" : "btn btn-secondary btn-compact",
        type: "button", "aria-pressed": on ? "true" : "false", data: { edit: key }, text: words,
        on: { click: function () { if (VA.rosterMode !== set) { VA.rosterMode = set; VA.paint(); } } } });
    }
    add(b, modeBtn(!VA.rosterMode, "ev:vol:adm-mode-staffing", edt("ev:vol:adm-mode-staffing", "Staffing"), false));
    add(b, modeBtn(!!VA.rosterMode, "ev:vol:adm-mode-roster", edt("ev:vol:adm-mode-roster", "Roster"), true));
    return b;
  }
  /* THE ROSTER TABLE'S ROWS, from this screen's own read: a shift the layout flags is
     skipped, a shift's people go in name order at their own times, and a fixed shift's
     empty places follow at the shift's times. Shared by the staffing mode's fold and
     by Roster mode, so both modes read the one list the same way. */
  function rosterRows(d) {
    var rows = [];
    (d.roles || []).forEach(function (r) {
      (r.shifts || []).forEach(function (sh) {
        if (sh.problem) return;
        var people = (sh.people || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
        people.forEach(function (p) {
          rows.push({ role: r.name, name: p.name, username: p.username, startsAt: p.startsAt, endsAt: p.endsAt });
        });
        if (sh.kind === "fixed" && sh.left) {
          for (var i = 0; i < sh.left; i++) rows.push({ role: r.name, name: "", username: "", startsAt: sh.startsAt, endsAt: sh.endsAt });
        }
      });
    });
    rows.sort(function (a, b) {
      return String(a.startsAt || "").localeCompare(String(b.startsAt || "")) ||
             String(a.role).localeCompare(String(b.role)) || String(a.name).localeCompare(String(b.name));
    });
    return rows;
  }
  function rosterTable(rows) {
    var t = h("table", { class: "adm-table" },
      h("thead", {}, h("tr", {},
        h("th", { scope: "col", data: { edit: "ev:signups:col-date" }, text: edt("ev:signups:col-date", "Date") }),
        h("th", { scope: "col", data: { edit: "ev:signups:col-time" }, text: edt("ev:signups:col-time", "Time") }),
        h("th", { scope: "col", data: { edit: "ev:signups:col-role" }, text: edt("ev:signups:col-role", "Role") }),
        h("th", { scope: "col", data: { edit: "ev:signups:col-name" }, text: edt("ev:signups:col-name", "Name") }))));
    var tb = h("tbody", {});
    rows.forEach(function (r) {
      add(tb, h("tr", {},
        h("td", { text: rosterDayWords(r.startsAt) }),
        h("td", { text: rosterTimeWords(r.startsAt) + (r.endsAt && r.endsAt !== r.startsAt ? " \u2013 " + rosterTimeWords(r.endsAt) : "") }),
        h("td", { text: r.role }),
        r.name ? h("td", {}, h("a", { href: "#/person/" + encodeURIComponent(r.username || ""), text: r.name }))
               : h("td", { class: "muted", data: { edit: "ev:signups:no-one" }, text: edt("ev:signups:no-one", "No one yet") })));
    });
    if (!rows.length) add(tb, h("tr", {}, h("td", { colspan: "4", class: "adm-empty", data: { edit: "ev:signups:no-slots" },
      text: edt("ev:signups:no-slots", "This event has no sign-up slots.") })));
    add(t, tb);
    return t;
  }
  /* ROSTER MODE: the whole screen in this mode - the mode switch (drawn by paint),
     this section, and nothing else. Read-only: the only links are to people's pages,
     the way the retired Sign-Ups roster linked them. */
  function rosterSec(d) {
    var st = d.setup, rows = rosterRows(d);
    var people = rows.filter(function (r) { return !!r.name; }).length;
    var sec = h("section", { class: "adm-sec" });
    add(sec, h("p", { class: "adm-item-meta", data: { edit: "ev:vol:adm-roster-note" },
      text: edt("ev:vol:adm-roster-note", "Read-only. Sign-ups cannot be changed in this view.") }));
    var bits = [st.contactName ? edf("ev:vol:adm-contact", "Contact: {name}", { name: st.contactName }) : "",
      people === 1 ? edt("ev:signups:one-person", "1 person signed up")
        : edf("ev:signups:n-people", "{n} people signed up", { n: people })];
    add(sec, h("p", { class: "adm-item-meta", text: bits.filter(Boolean).join(" \u00b7 ") }));
    add(sec, h("div", { class: "table-scroll" }, rosterTable(rows)));
    return sec;
  }
  /* THE ROSTER, IN THE SHEET'S ARRANGEMENT: one row per place in date and time order —
     Date | Time | Role | Name — with a fixed slot's empty places left as rows with no
     name. The same arrangement the contact person is emailed (the server's evRosterRows
     over the same layout), derived here from this screen's own read: a shift the layout
     flags is skipped, a shift's people go in name order at their own times, and a fixed
     shift's empty places follow at the shift's times. */
  function rosterFold(d) {
    return h("details", { class: "adm-fold" },
      h("summary", { data: { edit: "ev:vol:adm-roster" }, text: edt("ev:vol:adm-roster", "Roster") }),
      h("div", { class: "adm-fold-body" }, h("div", { class: "table-scroll" }, rosterTable(rosterRows(d)))));
  }
  function endedFold(d) {
    if (!(d.ended || []).length) return null;
    var list = h("div", { class: "adm-list" });
    d.ended.forEach(function (g) {
      add(list, h("div", { class: "adm-item is-hidden" }, h("div", { class: "adm-item-main" },
        h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: g.name || g.username }),
          h("span", { class: "adm-item-meta", text: g.status === "removed" ? edt("ev:vol:adm-removed", "Removed") : edt("ev:vol:adm-self-cancelled", "Cancelled") })),
        h("p", { class: "adm-item-meta", text: [g.roleName, volShortWhen(g.date, g.start, g.endDate, g.end),
          g.endedAt ? volStamp(g.endedAt) : "", g.endedByName && g.status === "removed" ? edf("ev:vol:adm-by", "by {name}", { name: g.endedByName }) : ""].filter(Boolean).join(" · ") }))));
    });
    return h("details", { class: "adm-fold" },
      h("summary", { text: edf("ev:vol:adm-ended-n", "Cancelled and Removed ({n})", { n: d.ended.length }) }),
      h("div", { class: "adm-fold-body" }, list));
  }
  function emailsFold(d) {
    var list = h("div", { class: "adm-list" }), bad = 0;
    (d.emails || []).forEach(function (m) {
      if (m.status === "failed" || m.status === "uncertain") bad++;
      add(list, volEmailRow(m, false, function () { VA.at = ""; volAdminLoad("staff|" + id, "adminVolEvent", { id: id }); }));
    });
    if (!(d.emails || []).length) add(list, h("p", { class: "adm-empty", data: { edit: "ev:vol:adm-no-email" }, text: edt("ev:vol:adm-no-email", "No emails yet.") }));
    return h("details", { class: "adm-fold", open: bad ? "" : null },
      h("summary", { text: edf("ev:vol:adm-emails-n", "Emails ({n})", { n: (d.emails || []).length }) }),
      h("div", { class: "adm-fold-body" }, list));
  }
  /* A MESSAGE TO THIS EVENT'S VOLUNTEERS: written, previewed exactly as the first person gets it, then sent. Any edit
     after the preview asks for a new one, so what is sent is what was seen. No address is shown. */
  function messageSec(d) {
    var M = volDraft(id);
    var sec = h("div", { class: "adm-sec" }, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:adm-msg" }, text: edt("ev:vol:adm-msg", "Message the Volunteers") }));
    if (!d.canMessage) {
      add(sec, h("p", { class: "adm-item-meta", data: { edit: "ev:vol:adm-msg-who-note" },
        text: edt("ev:vol:adm-msg-who-note", "An Email Sender chooses who may message volunteers, in Admin › Events › Volunteer Email › Email Setup and Delivery.") }));
      return sec;
    }
    var who = volWhoSelect(d, M);
    var subj = h("input", { type: "text", id: "vol-m-subj", class: "adm-w-long", maxlength: "150", value: M.subject });
    var text = h("textarea", { id: "vol-m-body", class: "adm-w-long", rows: "6", maxlength: "4000" });
    text.value = M.body;
    function edited() { M.preview = null; M.key = ""; paintPreview(); }
    who.addEventListener("change", function () { M.who = who.value; edited(); });
    subj.addEventListener("input", function () { M.subject = subj.value; edited(); });
    text.addEventListener("input", function () { M.body = text.value; edited(); });
    add(sec, h("div", { class: "adm-field" }, h("label", { for: "vol-m-who", data: { edit: "ev:vol:adm-msg-who" }, text: edt("ev:vol:adm-msg-who", "To") }), who));
    add(sec, h("div", { class: "adm-field" }, h("label", { for: "vol-m-subj", data: { edit: "ev:vol:ed-subject" }, text: edt("ev:vol:ed-subject", "Subject") }), subj));
    add(sec, h("div", { class: "adm-field" }, h("label", { for: "vol-m-body", data: { edit: "ev:vol:adm-msg-body" }, text: edt("ev:vol:adm-msg-body", "Message") }), text));
    var pv = h("div", {});
    function body(op) { return volMsgBody(id, M, op); }
    function paintPreview() {
      clear(pv);
      add(pv, h("div", { class: "adm-bar" },
        h("button", { class: "btn btn-secondary btn-compact", type: "button", disabled: VA.busy ? "" : null,
          data: { edit: "ev:vol:adm-preview" }, text: edt("ev:vol:adm-preview", "Preview"),
          on: { click: function () {
            volAdminCall("adminVolMessage", body(""), function (r) {
              if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
              M.preview = r; M.key = volKey(); VA.note = null;
            });
          } } })));
      if (!M.preview) return;
      var p = M.preview;
      volPreviewInto(pv, p, d);
      var pvBar = h("div", { class: "adm-bar" },
        h("button", { class: "btn btn-primary btn-compact", type: "button", disabled: VA.busy || !p.canSend ? "" : null,
          text: p.count === 1 ? edt("ev:vol:adm-send-1", "Send to 1 Person") : edf("ev:vol:adm-send-n", "Send to {n} People", { n: p.count }),
          on: { click: function () {
            volAdminCall("adminVolMessage", body("send"), function (r) {
              if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
              delete VOLMSG.drafts[id];
              VA.note = { kind: "ok", text: volQueuedWords(r) };
              VA.at = ""; volAdminLoad("staff|" + id, "adminVolEvent", { id: id });
            });
          } } }));
      /* A disabled Send says why, beside the button (add-flows audit item 15). */
      if (!p.canSend) add(pvBar, h("span", { class: "adm-item-note", text: edt("ev:vmsg:send-why", "Only an Email Sender can send this.") }));
      add(pv, pvBar);
    }
    paintPreview();
    add(sec, pv);
    return sec;
  }
  function auditFold(d) {
    if (!(d.audit || []).length) return null;
    var list = h("div", { class: "adm-list" });
    d.audit.forEach(function (a) {
      add(list, h("div", { class: "adm-item" }, h("div", { class: "adm-item-main" },
        h("p", { class: "adm-item-meta", text: volStamp(a.at) + " · " + a.who + " · " + volAuditWords(a) }))));
    });
    return h("details", { class: "adm-fold" },
      h("summary", { data: { edit: "ev:vol:adm-history" }, text: edt("ev:vol:adm-history", "History of This Sign-Up") }),
      h("div", { class: "adm-fold-body" }, list));
  }
  paint();
  return box;
}
function volAuditWords(a) {
  var x = a.detail || {};
  switch (a.action) {
    case "setup": return edt("ev:vol:au-setup", "Saved the roles and times");
    case "limit": return edf("ev:vol:au-limit", "Changed the places for {role} from {from} to {to}", { role: x.roleName || "",
      from: x.from === null ? edt("ev:vol:unlimited", "Unlimited") : x.from, to: x.to === null ? edt("ev:vol:unlimited", "Unlimited") : x.to });
    case "move": return edf("ev:vol:au-move", "Moved a sign-up to {when}", { when: volMoveWhen(x.to) });
    case "signup": return edf("ev:vol:au-signup", "Signed up for {role}", { role: x.roleName || "" });
    case "change": return edf("ev:vol:au-change", "Changed their sign-up to {role}", { role: x.roleName || "" });
    case "cancel": return edt("ev:vol:au-cancel", "Cancelled their sign-up");
    case "remove": return edf("ev:vol:au-remove", "Removed a sign-up for {role}", { role: x.roleName || "" }) + (x.note ? ": " + x.note : "");
    case "state": return x.to === "cancelled" ? edt("ev:vol:au-cancelled", "Cancelled the sign-up")
      : x.to === "closed" ? edt("ev:vol:au-closed", "Closed sign-ups") : x.to === "off" ? edt("ev:vol:au-off", "Switched the sign-up off")
      : edt("ev:vol:au-opened", "Opened sign-ups");
    case "message": return edf("ev:vol:au-message", "Sent “{subject}” to {n}", { subject: x.subject || "", n: x.recipients || 0 });
    case "mail-pause": return edt("ev:vol:au-pause", "Paused the emails");
    case "mail-resume": return edt("ev:vol:au-resume", "Resumed the emails");
  }
  return a.action;
}

/* ================= SIGNUP PRESETS ================= */
function volPresetsBlock() {
  var box = h("div", {});
  VA.paint = function () { clear(box); paint(); };
  volAdminLoad("presets", "adminVolPresets", {});
  function paint() {
    add(box, volNote());
    if (VA.failed) { add(box, h("p", { class: "msg-error", text: VA.failed })); return; }
    if (!VA.data) { add(box, C().skeleton({ kind: "line", lines: 4 })); return; }
    if (VA.preset) { add(box, editor()); return; }
    add(box, h("div", { class: "adm-bar" },
      h("button", { class: "btn btn-primary btn-compact", type: "button", on: { click: function () {
        VA.preset = { id: "", name: "", daily: false, instructions: "", meetAt: "", roles: [volNewRole()], baseVersion: undefined }; VA.note = null; VA.paint();
      } } }, h("span", { data: { edit: "ev:vol:pr-new" }, text: edt("ev:vol:pr-new", "Add Preset") }))));
    var list = h("div", { class: "adm-list" });
    VA.data.presets.forEach(function (p) {
      var n = 0;
      (p.roles || []).forEach(function (r) { n += (r.shifts || []).length; });
      add(list, h("div", { class: cx("adm-item", p.retired && "is-hidden") },
        h("div", { class: "adm-item-main" },
          h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: p.name }),
            h("span", { class: "adm-item-meta", text: [p.builtin ? (p.edited ? edt("ev:vol:pr-built-edited", "Built in, edited here") : edt("ev:vol:pr-built", "Built in"))
              : edt("ev:vol:pr-made", "Made here"), p.retired ? edt("ev:vol:pr-retired", "Retired") : ""].filter(Boolean).join(" · ") })),
          h("p", { class: "adm-item-meta", text: (p.roles || []).map(function (r) { return r.name; }).join(", ") + " · " + volTimesWords(p) })),
        h("div", { class: "adm-item-acts" },
          h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:pr-edit" }, text: edt("ev:vol:pr-edit", "Edit"),
            on: { click: function () { VA.preset = copyOf(p, false); VA.note = null; VA.paint(); } } }),
          h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:pr-dup" }, text: edt("ev:vol:pr-dup", "Duplicate"),
            on: { click: function () { VA.preset = copyOf(p, true); VA.note = null; VA.paint(); } } }),
          h("button", { class: "btn btn-quiet btn-compact", type: "button",
            data: { edit: p.retired ? "ev:vol:pr-restore" : "ev:vol:pr-retire" },
            text: p.retired ? edt("ev:vol:pr-restore", "Restore") : edt("ev:vol:pr-retire", "Retire"),
            on: { click: function () {
              volAdminCall("adminVolPresetSave", { op: p.retired ? "restore" : "retire", id: p.id }, function (r) {
                if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
                VA.data = r; volPresetsChanged();
                VA.note = { kind: "ok", text: p.retired ? edt("ev:vol:pr-restored", "Restored. Editors offer it again.")
                  : edt("ev:vol:pr-retired-ok", "Retired. Editors no longer offer it; events that used it keep their own copy.") };
              });
            } } }))));
    });
    add(box, list);
  }
  function copyOf(p, dup) {
    var c = JSON.parse(JSON.stringify(p));
    var x = { id: dup ? "" : p.id, name: dup ? edf("ev:vol:pr-copy-name", "{name} (copy)", { name: p.name }) : p.name, daily: !!c.daily,
              instructions: c.instructions || "", meetAt: c.meetAt || "", roles: c.roles || [], baseVersion: dup ? undefined : p.version };
    x.roles.forEach(function (r) { r.id = volMint("r"); (r.shifts || []).forEach(function (s) { s.id = volMint("s"); }); });
    return x;
  }
  function editor() {
    var P = VA.preset, wrap = h("div", { class: "vol-ed" });
    var sample = volNominal;
    var name = h("input", { type: "text", id: "vol-p-name", class: "adm-w-med", maxlength: "80", value: P.name });
    name.addEventListener("input", function () { P.name = name.value; });
    var instr = h("textarea", { id: "vol-p-instr", class: "adm-w-long", rows: "3", maxlength: "1500" });
    instr.value = P.instructions;
    instr.addEventListener("input", function () { P.instructions = instr.value; });
    var meet = h("input", { type: "text", id: "vol-p-meet", class: "adm-w-long", maxlength: "160", value: P.meetAt });
    meet.addEventListener("input", function () { P.meetAt = meet.value; });
    var daily = h("input", { type: "checkbox", id: "vol-p-daily", checked: P.daily ? "" : null });
    daily.addEventListener("change", function () { P.daily = daily.checked; });
    add(wrap, h("h3", { class: "adm-sec-h", text: P.id ? edf("ev:vol:pr-editing", "Edit {name}", { name: P.name || "" }) : edt("ev:vol:pr-new-h", "New Preset") }));
    add(wrap, h("div", { class: "adm-field" }, h("label", { for: "vol-p-name", data: { edit: "ev:vol:pr-name" }, text: edt("ev:vol:pr-name", "Name") }), name));
    add(wrap, h("div", { class: "adm-field" }, h("label", { for: "vol-p-instr", data: { edit: "ev:vol:ed-event-instr" }, text: edt("ev:vol:ed-event-instr", "Instructions for everybody") }), instr));
    add(wrap, h("div", { class: "adm-field" }, h("label", { for: "vol-p-meet", data: { edit: "ev:vol:meet-at" }, text: edt("ev:vol:meet-at", "Meet at") }), meet));
    add(wrap, h("label", { class: "vol-check", for: "vol-p-daily" }, daily,
      h("span", { data: { edit: "ev:vol:pr-daily" }, text: edt("ev:vol:pr-daily", "On an event of several days, repeat every time on each day") })));
    var tl = h("div", {}), rolesBox = h("div", {}), prob = h("div", {});
    add(wrap, h("h4", { class: "vol-ed-h", data: { edit: "ev:vol:ed-schedule" }, text: edt("ev:vol:ed-schedule", "The Schedule") }));
    add(wrap, tl); add(wrap, prob);
    add(wrap, h("h4", { class: "vol-ed-h", data: { edit: "ev:vol:ed-roles" }, text: edt("ev:vol:ed-roles", "Roles and Times") }));
    add(wrap, rolesBox);
    function problem() {
      var v = VH(), c = v.cleanSetup({ roles: P.roles }, volMint);
      return c.problem ? c : v.checkAgainst(c.setup.roles, sample());
    }
    function paintTimes(structural) {
      var p = problem();
      clear(tl); add(tl, volTimeline(P.roles, sample(), true));
      clear(prob); if (p) add(prob, h("p", { class: "msg-warn", text: volProblemWords(p, P.roles) }));
      if (structural) { clear(rolesBox); add(rolesBox, volRolesEditor(P.roles, sample(), paintTimes, p, true).node); }
    }
    paintTimes(true);
    add(wrap, h("div", { class: "adm-bar" },
      h("button", { class: "btn btn-primary", type: "button", disabled: VA.busy ? "" : null, data: { edit: "ev:vol:pr-save" }, text: edt("ev:vol:pr-save", "Save Preset"),
        on: { click: function () {
          var p = problem();
          if (!String(P.name || "").trim()) { VA.note = { kind: "bad", text: fmt("srv:vol:preset-name", "Unable to Save. Give the preset a name.") }; VA.paint(); return; }
          if (p) { VA.note = { kind: "bad", text: volProblemWords(p, P.roles) }; VA.paint(); return; }
          var send = { id: P.id, name: P.name, daily: P.daily, instructions: P.instructions, meetAt: P.meetAt, roles: P.roles };
          if (P.baseVersion !== undefined) send.baseVersion = P.baseVersion;
          volAdminCall("adminVolPresetSave", { op: "save", preset: send }, function (r) {
            if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
            VA.data = r; VA.preset = null; volPresetsChanged();
            VA.note = { kind: "ok", text: edt("ev:vol:pr-saved", "Saved. Events that already used it keep their own copy.") };
          });
        } } }),
      h("button", { class: "btn btn-quiet", type: "button", data: { edit: "ev:vol:pr-back" }, text: edt("ev:vol:pr-back", "Close Without Saving"),
        on: { click: function () { VA.preset = null; VA.note = null; VA.paint(); } } })));
    return wrap;
  }
  paint();
  return box;
}
/* the editors' list of presets is asked for again after any change here */
function volPresetsChanged() { VOLP.list = null; }

/* ================= VOLUNTEER RECORDS: how many events each person took part in ================= */
function volRecordsBlock() {
  var box = h("div", {});
  var R = VA.rec || (VA.rec = { year: "", from: "", to: "", hidden: false, person: "", personData: null, entry: null, find: "" });
  VA.paint = function () { clear(box); paint(); };
  /* A school year, two dates, or every date. The first visit asks once to learn this school year, then shows it. */
  function query() {
    var b = { includeHidden: R.hidden };
    if (R.from || R.to) { b.from = R.from; b.to = R.to; } else if (R.year && R.year !== "all") b.year = Number(R.year);
    return b;
  }
  function key() { return "records|" + JSON.stringify(query()); }
  function load() {
    volAdminLoad(key(), "adminVolRecords", query(), function (r) {
      if (!R.year && !R.from && !R.to && r.current) { R.year = String(r.current); setTimeout(function () { load(); VA.paint(); }, 0); }
      return r;
    });
  }
  function loadPerson() {
    R.personData = null;
    api("adminVolRecords", Object.assign(query(), { username: R.person })).then(function (r) {
      R.personData = r && r.ok ? r : { failed: (r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.") };
      VA.paint();
    });
  }
  load();
  function paint() {
    add(box, h("p", { class: "msg-info", data: { edit: "ev:vol:rec-not-proof" },
      text: edt("ev:vol:rec-not-proof", "Signed Up counts sign-ups that were not cancelled. A sign-up is not proof that somebody came.") }));
    add(box, volNote());
    add(box, filters());
    if (VA.failed) { add(box, h("p", { class: "msg-error", text: VA.failed })); return; }
    if (!VA.data) { add(box, C().skeleton({ kind: "line", lines: 4 })); return; }
    if (R.person) { add(box, personView()); return; }
    add(box, table());
  }
  function filters() {
    var d = VA.data, years = (d && d.years) || [];
    var cur = d && d.current;
    if (cur && years.indexOf(cur) === -1) years = [cur].concat(years);
    var ys = h("select", { id: "vol-r-year", class: "adm-w-short" });
    years.forEach(function (y) {
      add(ys, h("option", { value: String(y), selected: !R.from && !R.to && String(R.year) === String(y) ? "" : null,
        text: edf("ev:vol:rec-year", "{a}–{b}", { a: y, b: Number(y) + 1 }) }));
    });
    add(ys, h("option", { value: "all", selected: !R.from && !R.to && R.year === "all" ? "" : null, text: edt("ev:vol:rec-all", "Every date") }));
    add(ys, h("option", { value: "dates", selected: R.from || R.to ? "" : null, text: edt("ev:vol:rec-dates", "Between two dates") }));
    var from = h("input", { type: "date", value: R.from, "aria-label": edt("ev:vol:rec-from", "From") });
    var to = h("input", { type: "date", value: R.to, "aria-label": edt("ev:vol:rec-to", "To") });
    var dates = h("span", { class: "vol-inline" }, from, to);
    dates.hidden = !(R.from || R.to || R.datesOpen);
    ys.addEventListener("change", function () {
      if (ys.value === "dates") { R.datesOpen = true; dates.hidden = false; return; }
      R.datesOpen = false; R.from = ""; R.to = ""; R.year = ys.value; load(); if (R.person) loadPerson(); VA.paint();
    });
    [from, to].forEach(function (x) { x.addEventListener("change", function () {
      R.from = from.value; R.to = to.value; if (!R.from && !R.to) return; load(); if (R.person) loadPerson(); VA.paint(); }); });
    var hid = h("input", { type: "checkbox", id: "vol-r-hidden", checked: R.hidden ? "" : null });
    hid.addEventListener("change", function () { R.hidden = hid.checked; load(); if (R.person) loadPerson(); VA.paint(); });
    /* PASS6-17 placed Add an Entry first in its toolbar row (audit A1); the list-bar
       pattern (3 December 2026) puts a list's actions in the bar's end group, so it
       stands there now — still the pane's Primary, still one button with this name. */
    var addBtn = !R.person ? h("button", { class: "btn btn-primary btn-compact", type: "button", data: { edit: "ev:vol:rec-add" }, text: edt("ev:vol:rec-add", "Add an Entry"),
      on: { click: function () { R.entry = { op: "add", username: "", eventId: "", title: "", date: "", reason: "" }; R.person = ""; VA.paint(); } } }) : null;
    var b = h("div", { class: "adm-bar adm-listbar" },
      h("label", { class: "adm-pair", for: "vol-r-year" }, h("span", { class: "adm-pair-l", data: { edit: "ev:vol:rec-when" }, text: edt("ev:vol:rec-when", "School year") }), ys),
      dates,
      h("label", { class: "vol-check", for: "vol-r-hidden" }, hid, h("span", { data: { edit: "ev:vol:rec-hidden" }, text: edt("ev:vol:rec-hidden", "Count hidden events") })),
      h("span", { class: "adm-bar-end" }, addBtn));
    if (R.entry && !R.person) return h("div", {}, b, entryForm());
    return b;
  }
  function table() {
    var d = VA.data, wrap = h("div", { class: "table-scroll" });
    var find = h("input", { type: "text", class: "adm-find", value: R.find, placeholder: edt("ev:vol:rec-find", "Find a person"), "aria-label": edt("ev:vol:rec-find", "Find a person") });
    var t = h("table", { class: "adm-table" },
      h("thead", {}, h("tr", {},
        h("th", { scope: "col", data: { edit: "ev:vol:rec-name" }, text: edt("ev:vol:rec-name", "Name") }),
        h("th", { scope: "col", class: "num", data: { edit: "ev:vol:rec-signed" }, text: edt("ev:vol:rec-signed", "Signed Up") }),
        h("th", { scope: "col", class: "num", data: { edit: "ev:vol:rec-manual" }, text: edt("ev:vol:rec-manual", "Manually Added") }),
        h("th", { scope: "col", class: "num", data: { edit: "ev:vol:rec-recorded" }, text: edt("ev:vol:rec-recorded", "Recorded Events") }))));
    var tb = h("tbody", {});
    function fill() {
      clear(tb);
      var q = find.value.trim().toLowerCase(), shown = 0;
      d.rows.forEach(function (r) {
        if (q && (r.name + " " + r.username).toLowerCase().indexOf(q) === -1) return;
        shown++;
        add(tb, h("tr", {},
          h("td", {}, h("button", { class: "vol-namebtn", type: "button", text: r.name || r.username,
            on: { click: function () { R.person = r.username; R.entry = null; loadPerson(); VA.paint(); } } })),
          h("td", { class: "num", text: String(r.signedUp) }), h("td", { class: "num", text: String(r.manual) }),
          h("td", { class: "num", text: String(r.recorded) })));
      });
      if (!shown) add(tb, h("tr", {}, h("td", { colspan: "4", class: "adm-empty", text: edt("ev:vol:rec-none", "Nobody is on the record for these dates.") })));
    }
    find.addEventListener("input", function () { R.find = find.value; fill(); });
    fill();
    add(t, tb);
    add(wrap, t);
    return h("div", {}, h("div", { class: "adm-bar adm-listbar" }, h("span", { class: "adm-search" }, D().icon("search"), find),
      h("span", { class: "adm-bar-end" }, h("span", { class: "adm-item-meta", text: /* the Recorded column added up: one event two people worked is 2, so it is never called "events" */
        (d.totals.people === 1 ? edt("ev:vol:rec-one-person", "1 person") : edf("ev:vol:rec-n-people", "{n} people", { n: d.totals.people })) +
        " · " + edf("ev:vol:rec-total-sum", "Recorded, added up: {n}", { n: d.totals.recorded }) }))), wrap);
  }
  /* ONE PERSON: every sign-up in the range and whether it counts, every entry added by hand with who and when, and the
     three figures. Corrections never overwrite: the old entry stays, struck through, with who corrected it and when. */
  function personView() {
    var P = R.personData, wrap = h("div", { class: "adm-sec" });
    if (!P) { add(wrap, C().skeleton({ kind: "line", lines: 3 })); return wrap; }
    if (P.failed) { add(wrap, h("p", { class: "msg-error", text: P.failed })); return wrap; }
    add(wrap, h("div", { class: "adm-bar" },
      h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:rec-everyone" }, text: edt("ev:vol:rec-everyone", "Everybody"),
        on: { click: function () { R.person = ""; R.personData = null; R.entry = null; VA.paint(); } } }),
      h("button", { class: "btn btn-primary btn-compact", type: "button", data: { edit: "ev:vol:rec-add" }, text: edt("ev:vol:rec-add", "Add an Entry"),
        on: { click: function () { R.entry = { op: "add", username: P.person.username, eventId: "", title: "", date: "" }; VA.paint(); } } })));
    add(wrap, h("h3", { class: "adm-sec-h", text: P.person.name || P.person.username }));
    add(wrap, h("p", { class: "adm-item-meta", text: edf("ev:vol:rec-figures", "Signed Up {s} · Manually Added {m} · Recorded {r}",
      { s: P.tally.signedUp, m: P.tally.manual, r: P.tally.recorded }) }));
    if (R.entry) add(wrap, entryForm());
    var sl = h("div", { class: "adm-list" });
    P.signups.forEach(function (g) {
      add(sl, h("div", { class: cx("adm-item", !g.counts && "is-hidden") }, h("div", { class: "adm-item-main" },
        h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: g.eventName || g.eventId }),
          h("span", { class: "adm-item-meta", text: g.counts ? edt("ev:vol:rec-counts", "Counts") : g.cancelled ? edt("ev:vol:rec-ev-cancelled", "Sign-up cancelled for the event")
            : g.status === "removed" ? edt("ev:vol:adm-removed", "Removed") : edt("ev:vol:adm-self-cancelled", "Cancelled") })),
        h("p", { class: "adm-item-meta", text: g.roleName + " · " + volShortWhen(g.date, g.start, g.date, g.end) + " · " + (VH() ? VH().duration(g.minutes) : "") }))));
    });
    if (!P.signups.length) add(sl, h("p", { class: "adm-empty", text: edt("ev:vol:rec-no-signups", "No sign-ups in these dates.") }));
    add(wrap, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:rec-signups" }, text: edt("ev:vol:rec-signups", "Sign-Ups") }));
    add(wrap, sl);
    var cl = h("div", { class: "adm-list" });
    P.credits.forEach(function (c) {
      var live = c.state === "active";
      add(cl, h("div", { class: cx("adm-item", !live && "is-hidden") },
        h("div", { class: "adm-item-main" },
          h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: c.title }),
            h("span", { class: "adm-item-meta", text: VH() ? VH().dateWords(c.date) : c.date })),
          h("p", { class: "adm-item-meta", text: edf("ev:vol:rec-added-by", "Added by {who}, {when}", { who: c.createdBy, when: volStamp(c.createdAt) }) }),
          !live ? h("p", { class: "adm-item-meta", text: edf("ev:vol:rec-voided-by", "Taken off by {who}, {when}", { who: c.voidedBy, when: volStamp(c.voidedAt) }) }) : null),
        live ? h("div", { class: "adm-item-acts" },
          h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:rec-fix" }, text: edt("ev:vol:rec-fix", "Correct"),
            on: { click: function () { R.entry = { op: "fix", id: c.id, username: P.person.username, eventId: c.eventId, title: c.title, date: c.date }; VA.paint(); } } }),
          h("button", { class: "btn btn-quiet btn-compact adm-danger", type: "button", data: { edit: "ev:vol:rec-void" }, text: edt("ev:vol:rec-void", "Take Off"),
            on: { click: function () { R.entry = { op: "void", id: c.id, username: P.person.username, title: c.title, date: c.date }; VA.paint(); } } })) : null));
    });
    if (!P.credits.length) add(cl, h("p", { class: "adm-empty", text: edt("ev:vol:rec-no-entries", "No entries added by hand.") }));
    add(wrap, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:rec-entries" }, text: edt("ev:vol:rec-entries", "Added by Hand") }));
    add(wrap, cl);
    return wrap;
  }
  /* AN ENTRY BY HAND: an event on the site, or a description and a date. It adds to the record only —
     no sign-up, no email, no place taken. */
  function entryForm() {
    var E = R.entry, f = h("div", { class: "adm-sec vol-entry" });
    var whoErr = null, ownErr = h("div", {});
    add(f, h("h4", { class: "adm-sec-h", text: E.op === "void" ? edf("ev:vol:rec-void-h", "Take Off “{title}”", { title: E.title })
      : E.op === "fix" ? edt("ev:vol:rec-fix-h", "Correct the Entry") : edt("ev:vol:rec-add-h", "Add an Entry") }));
    if (E.op === "add" && !R.person) {
      var who = h("input", { type: "text", id: "vol-e-who", class: "adm-w-med", list: "vol-e-people", value: E.username,
        placeholder: edt("ev:step-who:a-name-or-an-email-address", "A name or an email address") });
      var dl = h("datalist", { id: "vol-e-people" });
      DEMO.people.forEach(function (p) { if (p.email) add(dl, h("option", { value: p.email, text: p.name })); });
      whoErr = h("div", {});
      who.addEventListener("input", function () {
        var v = who.value.trim().toLowerCase();
        var hit = DEMO.people.filter(function (p) { return p.email && (p.email.toLowerCase() === v || String(p.name || "").toLowerCase() === v); })[0];
        E.username = hit ? hit.email : v;
        clear(whoErr);
        if (v && !hit) add(whoErr, h("p", { class: "msg-warn", text: edt("ev:vol:rec-unmatched", "Nobody on the roster matches that name or address.") }));
      });
      add(f, h("div", { class: "adm-field" }, h("label", { for: "vol-e-who", data: { edit: "ev:vol:rec-who" }, text: edt("ev:vol:rec-who", "Person") }), h("span", {}, who, dl)));
      add(f, whoErr);
    }
    if (E.op !== "void") {
      var evSel = h("select", { id: "vol-e-ev", class: "adm-w-med" });
      add(evSel, h("option", { value: "", text: edt("ev:vol:rec-not-listed", "Not an event on the site") }));
      S.events.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (e) {
        add(evSel, h("option", { value: e.id, selected: E.eventId === e.id ? "" : null, text: e.name + " · " + e.date }));
      });
      var title = h("input", { type: "text", id: "vol-e-title", class: "adm-w-long", maxlength: "160", value: E.title });
      var date = h("input", { type: "date", id: "vol-e-date", class: "adm-w-short", value: E.date });
      var own = h("div", {},
        h("div", { class: "adm-field" }, h("label", { for: "vol-e-title", data: { edit: "ev:vol:rec-what" }, text: edt("ev:vol:rec-what", "What they took part in") }), title),
        h("div", { class: "adm-field" }, h("label", { for: "vol-e-date", data: { edit: "ev:vol:rec-date" }, text: edt("ev:vol:rec-date", "Date") }), date));
      own.hidden = !!E.eventId;
      evSel.addEventListener("change", function () { E.eventId = evSel.value; own.hidden = !!E.eventId; });
      title.addEventListener("input", function () { E.title = title.value; });
      date.addEventListener("change", function () { E.date = date.value; });
      add(f, h("div", { class: "adm-field" }, h("label", { for: "vol-e-ev", data: { edit: "ev:vol:rec-event" }, text: edt("ev:vol:rec-event", "Event") }), evSel));
      add(f, own);
      add(f, ownErr);
    }
    add(f, h("div", { class: "adm-bar" },
      h("button", { class: cx("btn btn-compact", E.op === "void" ? "btn-secondary adm-danger" : "btn-primary"), type: "button", disabled: VA.busy ? "" : null,
        text: E.op === "void" ? edt("ev:vol:rec-void", "Take Off") : edt("ev:vol:rec-save", "Save Entry"),
        on: { click: function () {
          /* ITEM 58: the checks the server will make, made here first, with the problem named
             beside its field — the server's own sentences (srv:vol:…), as the wizard's person
             step uses them. */
          clear(ownErr); if (whoErr) clear(whoErr);
          if (E.op === "add" && typeof who !== "undefined" && who) {
            var rawWho = who.value.trim().toLowerCase();
            var hitWho = DEMO.people.filter(function (p) { return p.email && (p.email.toLowerCase() === rawWho || String(p.name || "").toLowerCase() === rawWho); })[0];
            if (!hitWho) { if (whoErr) add(whoErr, h("p", { class: "msg-error", role: "alert", text: fmt("srv:vol:person", "Unable to Save. Choose somebody with a Connect account.") })); who.focus(); return; }
            E.username = hitWho.email.toLowerCase();
          }
          if (E.op !== "void" && !E.eventId) {
            if (!String(E.title || "").trim()) { add(ownErr, h("p", { class: "msg-error", role: "alert", text: fmt("srv:vol:credit-title", "Unable to Save. Describe what they took part in.") })); if (typeof title !== "undefined" && title) title.focus(); return; }
            if (!E.date) { add(ownErr, h("p", { class: "msg-error", role: "alert", text: fmt("srv:vol:credit-date", "Unable to Save. Choose the date.") })); if (typeof date !== "undefined" && date) date.focus(); return; }
          }
          var body = { op: E.op };
          if (E.op === "void") body.id = E.id;
          else {
            if (E.op === "fix") body.id = E.id; else body.username = E.username;
            if (E.eventId) body.eventId = E.eventId; else { body.title = E.title; body.date = E.date; }
          }
          volAdminCall("adminVolCredit", body, function (r) {
            if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
            var u = E.username;
            R.entry = null;
            VA.note = { kind: "ok", text: E.op === "void" ? edt("ev:vol:rec-voided", "Taken off. It stays in the history.")
              : E.op === "fix" ? edt("ev:vol:rec-fixed", "Corrected. The old entry stays in the history.") : edt("ev:vol:rec-added", "Added to their record.") };
            VA.at = ""; load();
            if (u) { R.person = u; loadPerson(); }
          });
        } } }),
      h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:vol:keep" }, text: edt("ev:vol:rec-cancel", "Close"),
        on: { click: function () { R.entry = null; VA.paint(); } } })));
    return f;
  }
  paint();
  return box;
}

/* ================= WHAT THE VOLUNTEER EMAILS SAY (super admins) =================
   His request of 20 October 2026: "I need to be able to edit the volunteer emails the same way as the welcome to the
   intranet emails". One row per email, with its subject; Edit opens the welcome email's editor — every part the email
   has, each a press from its default, the fill-ins that part may carry as buttons (Badger SPILL's template editor),
   and the email beside it drawn by the code that sends it (volMailRender on the bridge) from the sample sign-up a test
   is drawn from. The parts every email shares — labels, button, contact line, footer — are one more row. The rules of
   each part (its limit, its fill-ins, the one it must keep) are VOL_TEXT's, read through the bridge, never here. */
function volWordGroups() {
  var v = VH(), seen = {};
  var g = [
    { id: "vol_confirm", keys: ["confirmSubject", "confirmHead", "confirmIntro"] },
    { id: "vol_change", keys: ["changeSubject", "changeHead", "changeIntro", "labelBefore"] },
    { id: "vol_cancel", keys: ["cancelSubject", "cancelHead", "cancelSelf", "cancelDirector", "cancelEvent", "cancelShift", "buttonCancelled"] },
    { id: "vol_remind", keys: ["remindSubject", "remindHead", "remindIntro"] },
    { id: "vol_message", keys: ["messageHead", "footMessage"] },
    { id: "all", keys: ["brand", "labelEvent", "labelDate", "labelTime", "labelLength", "labelRole", "labelDuties", "labelWhere",
                        "labelMeet", "clockChange", "instructionsHead", "eligibility", "button", "contactHead", "contactLine",
                        "contactNoName", "foot"] }
  ];
  if (!v || !v.TEXT) return [];
  /* a part this build's core has and no row names goes with the shared parts; a part it does not have is left out */
  g.forEach(function (x) { x.keys = x.keys.filter(function (k) { seen[k] = true; return !!v.TEXT[k]; }); });
  Object.keys(v.TEXT).forEach(function (k) { if (!seen[k]) g[5].keys.push(k); });
  return g;
}
function volWordTitle(id) {
  switch (id) {
    case "vol_confirm": return edt("ev:vol:mw-confirm", "The Confirmation Email");
    case "vol_change": return edt("ev:vol:mw-change", "The Change Email");
    case "vol_cancel": return edt("ev:vol:mw-cancel", "The Cancellation Email");
    case "vol_remind": return edt("ev:vol:mw-remind", "The Reminder Email");
    case "vol_message": return edt("ev:vol:mw-message", "A Director's Message");
    default: return edt("ev:vol:mw-all", "Every Volunteer Email");
  }
}
function volWordLabel(k) {
  switch (k) {
    case "confirmSubject": case "changeSubject": case "cancelSubject": case "remindSubject":
      return edt("ev:vol:ed-subject", "Subject");
    case "confirmHead": case "changeHead": case "cancelHead": case "remindHead": case "messageHead":
      return edt("ev:vol:mw-l-head", "Heading");
    case "confirmIntro": case "changeIntro": case "remindIntro": return edt("ev:vol:mw-l-intro", "Opening");
    case "cancelSelf": return edt("ev:vol:mw-l-cancel-self", "Opening, When They Cancel");
    case "cancelDirector": return edt("ev:vol:mw-l-cancel-director", "Opening, When a Director Takes Them Off");
    case "cancelEvent": return edt("ev:vol:mw-l-cancel-event", "Opening, When the Event's Sign-Up Is Cancelled");
    case "cancelShift": return edt("ev:vol:mw-l-cancel-shift", "Opening, When the Shift Is Removed");
    case "labelEvent": return edt("ev:vol:mw-l-event", "Event Label");
    case "labelDate": return edt("ev:vol:mw-l-date", "Date Label");
    case "labelTime": return edt("ev:vol:mw-l-time", "Time Label");
    case "labelLength": return edt("ev:vol:mw-l-length", "Length Label");
    case "labelRole": return edt("ev:vol:mw-l-role", "Role Label");
    case "labelDuties": return edt("ev:vol:mw-l-duties", "Duties Label");
    case "labelWhere": return edt("ev:vol:mw-l-where", "Where Label");
    case "labelMeet": return edt("ev:vol:mw-l-meet", "Meet-At Label");
    case "labelBefore": return edt("ev:vol:mw-l-before", "Before Label");
    case "button": case "buttonCancelled": return edt("ev:vol:mw-l-button", "Button");
    case "foot": case "footMessage": return edt("ev:vol:mw-l-foot", "Footer");
    case "brand": return edt("ev:vol:mw-l-brand", "Name at the Top");
    case "clockChange": return edt("ev:vol:mw-l-clock", "Clock-Change Line");
    case "instructionsHead": return edt("ev:vol:mw-l-instructions", "Instructions Heading");
    case "eligibility": return edt("ev:vol:mw-l-eligibility", "Eligibility Heading");
    case "contactHead": return edt("ev:vol:mw-l-contact-head", "Questions Heading");
    case "contactLine": return edt("ev:vol:mw-l-contact", "Contact Line");
    case "contactNoName": return edt("ev:vol:mw-l-contact-none", "Contact Line With No Contact");
    default: return k;
  }
}
/* what each fill-in puts in the email, said on its button */
function volFillWhat(n) {
  return n === "event" ? edt("ev:vol:mw-v-event", "the event's name") : n === "date" ? edt("ev:vol:mw-v-date", "the shift's date")
    : n === "time" ? edt("ev:vol:mw-v-time", "the start time") : n === "name" ? edt("ev:vol:mw-v-name", "the contact's name and address") : n;
}
/* The section on Admin › Events › Volunteer Email. Without the bridge (the standalone preview) there is no email to
   draw, so there is no section. */
function volWordsSec() {
  var v = VH(), d = VA.data;
  if (!v || !v.TEXT || !v.sample || !d) return null;
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var stored = v.cleanWords(d.words || {}), eff = v.effectiveWords(stored);
  var sec = h("div", { class: "adm-sec" });
  add(sec, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:mw-h" }, text: edt("ev:vol:mw-h", "What the Emails Say") }));
  var list = h("div", { class: "adm-list" });
  volWordGroups().forEach(function (g) {
    var title = volWordTitle(g.id);
    var changed = g.keys.some(function (k) { return own(stored, k); });
    var meta = g.id === "all" ? edt("ev:vol:mw-all-meta", "Labels, buttons, contact line and footer")
      : "“" + eff[g.id === "vol_message" ? "messageHead" : g.keys[0]] + "”";
    if (changed) meta += " · " + edt("ev:vol:mw-changed", "Changed from the default");
    var acts = h("div", { class: "adm-item-acts" },
      h("button", { type: "button", class: "btn btn-secondary btn-compact", data: { key: "vol-mw-edit-" + g.id },
        "aria-label": edf("ev:vol:mw-edit-name", "Edit {name}", { name: title }),
        on: { click: function (e) { volWordsEditor(g, e.currentTarget); } } }, edt("ev:vol:mw-edit", "Edit")));
    /* a test goes from the sender's own account, so only its owner may ask for one, as on the switch above */
    if (d.canSwitch && g.id !== "all") {
      add(acts, h("button", { type: "button", class: "btn btn-quiet btn-compact", data: { key: "vol-mw-test-" + g.id },
        disabled: VA.busy ? "" : null, "aria-label": edf("ev:vol:mw-test-name", "Send a Test of {name} to Me", { name: title }),
        on: { click: function () {
          volAdminCall("adminVolWordsTest", { kind: g.id }, function (r) {
            VA.note = r.ok ? { kind: "ok", text: edf("ev:vol:mw-test-ok", "Test prepared for {to}. It goes the next time the sender runs.", { to: r.to }) }
              : { kind: "bad", text: r.error || edt("ev:vol:mw-test-failed", "Unable to Prepare the Test. Try Again.") };
          });
        } } }, edt("ev:vol:mw-test", "Send a Test to Me")));
    }
    add(list, h("div", { class: "adm-item" },
      h("div", { class: "adm-item-main" },
        h("p", { class: "adm-item-name", text: title }),
        h("p", { class: "adm-item-meta", text: meta })),
      acts));
  });
  add(sec, list);
  return sec;
}
/* THE EDITOR, the welcome email's (mlaEditor in app.js) with the fill-in bar added. A save sends only the parts that
   differ from what is stored, null for one put back to its default; the server's volMergeWords decides. */
function volWordsEditor(g, from) {
  var v = VH(), cc = C(), dom = BSI.dom;
  if (!v || !cc || !cc.dialog || !VA.data) return;
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var stored = v.cleanWords(VA.data.words || {}), eff0 = v.effectiveWords(stored);
  var draft = {}, inputs = {}, resets = {}, timer = 0, last = g.keys[0], reason = "self", busy = false;
  var show = g.id === "all" ? "vol_confirm" : g.id;
  var WHY = { cancelSelf: "self", cancelDirector: "director", cancelEvent: "event", cancelShift: "shift" };
  var err = h("p", { class: "form-error", role: "alert" });
  var said = h("div", { role: "status", "aria-live": "polite" });
  var subj = h("span", { "data-nostamp": "" });
  var frame = v.frameEl(edt("ev:vol:mw-preview", "The email as it will read"));
  var bar = h("div", { class: "vol-fillins", role: "group" });
  var fields = h("div", { class: "mla-ed-fields" }, bar);
  function val(k) { return own(draft, k) ? draft[k] : eff0[k]; }
  function collect() {
    var out = {};
    Object.keys(draft).forEach(function (k) {
      var c = v.cleanWord(k, draft[k]), x = c.problem ? draft[k] : c.value;
      var next = (x === "" && !v.TEXT[k].blank) || x === v.WORDS[k] ? null : x;
      var was = own(stored, k) ? stored[k] : null;
      if (next !== was) out[k] = next;
    });
    return out;
  }
  function paintResets() {
    Object.keys(resets).forEach(function (k) { resets[k].hidden = v.cleanWord(k, val(k)).value === v.WORDS[k]; });
  }
  /* a part that cannot be saved, said before Save is pressed, in the server's terms */
  function problem() {
    for (var i = 0; i < g.keys.length; i++) {
      var k = g.keys[i];
      if (!own(draft, k)) continue;
      var c = v.cleanWord(k, draft[k]), part = volWordLabel(k);
      if (!c.problem) continue;
      if (c.problem === "long") return edf("ev:vol:mw-e-long", "{part} can be at most {n} characters.", { part: part, n: v.TEXT[k].max });
      if (c.problem === "var") return edf("ev:vol:mw-e-var", "{part} cannot use {tag}.", { part: part, tag: "{" + c.name + "}" });
      if (c.problem === "need") return edf("ev:vol:mw-e-need", "{part} has to keep {tag}.", { part: part, tag: "{" + c.name + "}" });
      return edf("ev:vol:mw-e-type", "{part} needs words.", { part: part });
    }
    return "";
  }
  function preview() {
    timer = 0;
    var p = problem();
    err.textContent = p;
    if (p) return;
    var ch = collect(), m = Object.keys(ch).length ? v.mergeWords(stored, ch) : { words: stored };
    if (!m.words) return;
    var mail = v.render(show, v.sample(show, todayYMD(), v.me(), reason), { words: m.words });
    subj.textContent = mail.subject;
    v.frame(frame, mail.html);
  }
  function soon() { paintResets(); if (timer) clearTimeout(timer); timer = setTimeout(preview, 250); }
  /* THE FILL-IN BAR: the fill-ins of the part last in focus, each one press from where the cursor is */
  function paintBar() {
    var may = (v.TEXT[last] && v.TEXT[last].vars) || [], part = volWordLabel(last);
    clear(bar);
    bar.setAttribute("aria-label", edf("ev:vol:mw-fill-for", "Fill-Ins for {part}", { part: part }));
    add(bar, h("span", { class: "vol-fillins-h", text: may.length ? edf("ev:vol:mw-fill-for", "Fill-Ins for {part}", { part: part })
      : edf("ev:vol:mw-fill-none", "{part} takes no fill-ins", { part: part }) }));
    may.forEach(function (n) {
      var tag = "{" + n + "}";
      add(bar, h("button", { type: "button", class: "btn btn-quiet btn-compact vol-fillin", title: volFillWhat(n),
        "aria-label": edf("ev:vol:mw-insert", "Insert {tag}, {what}", { tag: tag, what: volFillWhat(n) }),
        on: { mousedown: function (e) { e.preventDefault(); }, click: function () { insert(tag); } } }, tag));
    });
  }
  function insert(tag) {
    var ctl = inputs[last];
    if (!ctl) return;
    var a = ctl.selectionStart == null ? ctl.value.length : ctl.selectionStart, b = ctl.selectionEnd == null ? a : ctl.selectionEnd;
    if (ctl.value.length - (b - a) + tag.length > v.TEXT[last].max) {
      err.textContent = edf("ev:vol:mw-e-long", "{part} can be at most {n} characters.", { part: volWordLabel(last), n: v.TEXT[last].max });
      ctl.focus();
      return;
    }
    ctl.value = ctl.value.slice(0, a) + tag + ctl.value.slice(b);
    ctl.focus();
    ctl.setSelectionRange(a + tag.length, a + tag.length);
    ctl.dispatchEvent(new Event("input", { bubbles: true }));
  }
  g.keys.forEach(function (k) {
    var f = v.TEXT[k], many = f.max > 150, label = volWordLabel(k);
    var ctl = h(many ? "textarea" : "input", { class: "ctl", maxlength: String(f.max), rows: many ? "3" : null,
      type: many ? null : "text", autocomplete: "off" });
    ctl.value = eff0[k];
    ctl.addEventListener("input", function () { draft[k] = ctl.value; soon(); });
    ctl.addEventListener("focus", function () {
      if (last !== k) { last = k; paintBar(); }
      if (WHY[k] && reason !== WHY[k]) { reason = WHY[k]; if (whySel) whySel.value = reason; soon(); }
    });
    inputs[k] = ctl;
    resets[k] = cc.button({ kind: "quiet", compact: true, label: edt("ev:vol:mw-reset", "Reset"),
      ariaLabel: edf("ev:vol:mw-reset-part", "Put {name} back to the default", { name: label }),
      onClick: function () { ctl.value = v.WORDS[k]; draft[k] = v.WORDS[k]; soon(); ctl.focus(); } });
    fields.appendChild(cc.frow({ label: label, control: ctl, after: resets[k] }));
  });
  /* which email the shared parts are seen in, and which cancellation is shown */
  var whySel = null, chooser = null;
  if (g.id === "vol_cancel") {
    chooser = cc.frow({ label: edt("ev:vol:mw-why", "Cancelled Because"), control: "select", value: reason,
      options: [{ value: "self", label: edt("ev:vol:mw-why-self", "They Cancelled") },
                { value: "director", label: edt("ev:vol:mw-why-director", "A Director Took Them Off") },
                { value: "event", label: edt("ev:vol:mw-why-event", "The Event's Sign-Up Was Cancelled") },
                { value: "shift", label: edt("ev:vol:mw-why-shift", "The Shift Was Removed") }],
      onChange: function (e) { reason = e.target.value; preview(); } });
    whySel = chooser.querySelector("select");
  } else if (g.id === "all") {
    chooser = cc.frow({ label: edt("ev:vol:mw-show", "Show"), control: "select", value: show,
      options: ["vol_confirm", "vol_change", "vol_cancel", "vol_remind", "vol_message"].filter(function (k) { return v.KINDS.indexOf(k) !== -1; })
        .map(function (k) { return { value: k, label: volKindWord(k) }; }),
      onChange: function (e) { show = e.target.value; preview(); } });
  }
  var testBtn = VA.data.canSwitch ? cc.button({ kind: "secondary", label: edt("ev:vol:mw-test", "Send a Test to Me"),
    onClick: function (e) { test(e.currentTarget); } }) : null;
  var dlg = cc.dialog({ icon: "i-mail", title: volWordTitle(g.id), size: "lg", class: "mla-dlg",
    body: dom.frag(err, said, h("div", { class: "mla-ed" }, fields,
      h("div", { class: "mla-ed-view" }, chooser,
        h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vol:ed-subject" }, text: edt("ev:vol:ed-subject", "Subject") }), " ", subj),
        frame))),
    startNodes: testBtn,
    foot: dom.frag(
      cc.button({ kind: "quiet", label: edt("ev:vol:mw-cancel-btn", "Cancel"), onClick: function () { dlg.close("cancel"); } }),
      cc.button({ kind: "primary", label: edt("ev:vol:mw-save", "Save"), onClick: function (e) { save(e.currentTarget); } })),
    onClose: function () { if (timer) clearTimeout(timer); dlg.el.remove(); } });
  function save(btn) {
    if (busy) return;
    var p = problem();
    if (p) { err.textContent = p; return; }
    var ch = collect();
    if (!Object.keys(ch).length) { dlg.close("same"); toast(edt("ev:vol:mw-no-edits", "Nothing was changed.")); return; }
    busy = true; btn.disabled = true;
    var failed = function (r) {
      busy = false; btn.disabled = false;
      err.textContent = (r && r.error) || edt("ev:said:unable-to-save-try-again", "Unable to Save. Try again.");
    };
    api("adminVolWords", { words: ch }).then(function (r) {
      if (!r || !r.ok) { failed(r); return; }
      busy = false;
      if (VA.data) VA.data.words = r.stored || {};
      VOLP.words = r.stored || {};
      dlg.close("saved");
      toast(edt("ev:toast:saved", "Saved."));
      if (VA.paint) VA.paint();
      var back = document.querySelector("[data-key='vol-mw-edit-" + g.id + "']");
      if (back) back.focus();
    }, function () { failed(null); });
  }
  /* the toast sits under an open pop-up, so the answer is said in it */
  function test(btn) {
    if (busy) return;
    var p = problem();
    if (p) { err.textContent = p; return; }
    var ch = collect(), body = { kind: show };
    if (Object.keys(ch).length) body.words = ch;
    if (show === "vol_cancel") body.reason = reason;
    busy = true; btn.disabled = true; clear(said);
    var failed = function (r) {
      busy = false; btn.disabled = false;
      err.textContent = (r && r.error) || edt("ev:vol:mw-test-failed", "Unable to Prepare the Test. Try Again.");
    };
    api("adminVolWordsTest", body).then(function (r) {
      if (!r || !r.ok) { failed(r); return; }
      busy = false; btn.disabled = false; err.textContent = "";
      add(said, h("p", { class: "msg-ok", text: edf("ev:vol:mw-test-ok", "Test prepared for {to}. It goes the next time the sender runs.", { to: r.to }) }));
    }, function () { failed(null); });
  }
  paintBar();
  paintResets();
  dlg.open(from);
  preview();
}

/* ================= VOLUNTEER EMAIL (super admins): message one event's volunteers, a step at a time =================
   Event, Recipients, Message, Preview, Send. The address names the event, so browser Back from Staffing or Email Setup
   comes back to the same event and step. Who may message, and every refusal, is the server's answer. */
function volMailBlock(arg) {
  var box = h("div", { class: "vol-adm" }), focusQ = false;
  if (VOLMSG.fresh) {
    VOLMSG.fresh = false; VOLMSG.ev = null; VOLMSG.evAt = ""; VOLMSG.evFailed = ""; VOLMSG.err = "";
    if (!arg) { VOLMSG.step = 0; VOLMSG.eventId = ""; }
    else if (arg !== VOLMSG.eventId || !VOLMSG.step) { VOLMSG.eventId = arg; VOLMSG.step = 1; }
  }
  /* Each step's name and question, written out at the call so the copy index and the export can read them. */
  function steps() {
    return [
      { key: "event", name: edt("ev:vmsg:step-event", "Event"), q: edt("ev:vmsg:step-event-q", "Choose an Event") },
      { key: "who", name: edt("ev:vmsg:step-who", "Recipients"), q: edt("ev:vmsg:step-who-q", "Choose Who Gets It") },
      { key: "write", name: edt("ev:vmsg:step-write", "Message"), q: edt("ev:vmsg:step-write-q", "Write the Message") },
      { key: "preview", name: edt("ev:vmsg:step-preview", "Preview"), q: edt("ev:vmsg:step-preview-q", "Check the Preview") },
      { key: "send", name: edt("ev:vmsg:step-send", "Send"), q: edt("ev:vmsg:step-send-q", "Send the Message") }];
  }
  /* A reply that lands while the step's question has focus redraws the step; focus goes to the new question. */
  VA.paint = function () {
    var a = document.activeElement;
    if (a && box.contains(a) && a.classList.contains("wiz-q")) focusQ = true;
    clear(box); paint();
  };
  function load() {
    volAdminLoad("msg", "adminVolEvents", {}, function (r) {
      api("adminVolMail", {}).then(function (m) { if (VA.at === "msg" && VA.data && m && m.ok) { VA.data.mail = m; VA.paint(); } });
      return r;
    });
  }
  function again() { VA.at = ""; VOLMSG.ev = null; VOLMSG.evAt = ""; load(); }
  load();
  /* the chosen event as the server holds it: its roles, its shifts and who is on them, and whether this person may message */
  function eventNow() {
    var id = VOLMSG.eventId;
    if (VOLMSG.evAt === id) return VOLMSG.ev;
    VOLMSG.evAt = id; VOLMSG.ev = null; VOLMSG.evFailed = "";
    function done(r) {
      if (VOLMSG.evAt !== id) return;
      if (!r || !r.ok) VOLMSG.evFailed = (r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.");
      else VOLMSG.ev = r;
      if (VA.at === "msg" && VA.paint) VA.paint();
    }
    api("adminVolEvent", { id: id }).then(done, function () { done(null); });
    return null;
  }
  function address(id) { H().setHashQuiet("#/admin/volmail" + (id ? "/" + encodeURIComponent(id) : "")); }
  function go(n) { VOLMSG.step = n; VOLMSG.err = ""; focusQ = true; VA.paint(); }
  function choose(id, n) { VOLMSG.eventId = id; address(id); go(n); }
  function stop() { VOLMSG.eventId = ""; address(""); go(0); }
  /* `label` is the caller's edt() of `key`, so every button's words are a literal the copy index reads */
  function btn(cls, key, label, click, off) {
    return h("button", { class: cx("btn", cls, "btn-compact"), type: "button", disabled: off ? "" : null, data: { edit: key }, text: label, on: { click: click } });
  }
  var railNodes = [];
  /* Any edit voids the preview and its key; the rail stops offering Preview and Send without waiting for a redraw. */
  function voidPreview(M) {
    M.preview = null; M.key = "";
    railNodes.forEach(function (b, n) { if (n > 2) b.disabled = true; });
  }
  function setupButton() {
    return btn("btn-secondary", "ev:vmsg:setup", edt("ev:vmsg:setup", "Email Setup and Delivery"), function () { H().go("#/admin/volmail/setup"); });
  }
  function paint() {
    /* A sender that cannot send is a fault with its fix beside it; otherwise the setup is one press away at the top. */
    var fault = !!(VA.data && VA.data.gate && !VA.data.gate.sending);
    if (!fault) add(box, h("div", { class: "adm-bar" }, setupButton()));
    add(box, volNote());
    if (VA.failed) { add(box, h("p", { class: "msg-error", text: VA.failed })); return; }
    if (!VA.data) { add(box, C().skeleton({ kind: "line", lines: 4 })); return; }
    var d = VA.data, id = VOLMSG.eventId, M = id ? volDraft(id) : null, ev = id ? eventNow() : null, cs = ev ? volWhoChoices(ev) : [];
    if (fault) { add(box, volGateNote(d.gate)); add(box, h("div", { class: "adm-bar" }, setupButton())); }
    if (!id) VOLMSG.step = 0;
    if (ev) {
      if (VOLMSG.step >= 2 && !(ev.canMessage && cs[0].n)) VOLMSG.step = 1;
      if (VOLMSG.step >= 3 && !M.preview) VOLMSG.step = 2;
      if (VOLMSG.step === 4 && !M.preview.canSend) VOLMSG.step = 3;
    }
    var at = VOLMSG.step, STEPS = steps();
    function reach(n) {
      if (n === 0) return true;
      if (!id) return false;
      if (n === 1) return true;
      if (!ev || !ev.canMessage || !cs[0].n) return false;
      if (n === 2) return true;
      return !!M.preview && (n === 3 || M.preview.canSend);
    }
    var fill = h("div", { class: "wiz-fill" });
    fill.style.setProperty("--wiz-p", String((at + 1) / STEPS.length));
    add(box, h("div", { class: "wiz-bar", role: "progressbar", "aria-valuemin": "0",
      "aria-valuemax": String(STEPS.length), "aria-valuenow": String(at + 1), "aria-label": edt("ev:wiz:progress", "Progress") }, fill));
    var rail = h("div", { class: "wiz-rail", role: "group", "aria-label": edt("ev:draw-wizard:steps", "Steps") });
    railNodes = [];
    STEPS.forEach(function (sp, n) {
      if (n) add(rail, h("span", { class: "wiz-line", "aria-hidden": "true" }));
      var state = n === at ? "now" : n < at ? "done" : "ahead", can = n === at || reach(n);
      var words = { number: n + 1, total: STEPS.length, name: sp.name };
      var node = h("button", { class: "wiz-node", type: "button", data: { state: state },
        "aria-current": n === at ? "step" : null, disabled: can ? null : "",
        "aria-label": state === "done" ? edf("ev:draw-wizard:step-done", "Step {number} of {total}, {name}, done", words)
          : state === "now" ? edf("ev:draw-wizard:step-now", "Step {number} of {total}, {name}, you are here", words)
          : edf("ev:draw-wizard:step", "Step {number} of {total}, {name}", words),
        on: { click: function () { if (n !== at && reach(n)) go(n); } } },
        h("span", { class: "pip", "aria-hidden": "true", text: state === "done" ? "✓" : String(n + 1) }),
        h("span", { class: "nm", "aria-hidden": "true", text: sp.name, data: { edit: "ev:vmsg:step-" + sp.key, text: sp.name } }));
      railNodes.push(node);
      add(rail, node);
    });
    add(box, rail);
    add(box, h("h3", { class: "wiz-q", tabindex: "-1", text: STEPS[at].q, data: { edit: "ev:vmsg:step-" + STEPS[at].key + "-q" } }));
    var body = h("div", { class: "adm-sec" }), next = null;
    add(box, body);
    if (at === 0) eventStep(body, d);
    else if (!ev) add(body, VOLMSG.evFailed ? h("p", { class: "msg-error", text: VOLMSG.evFailed })
      : C().skeleton({ kind: "line", lines: 3 }));
    else {
      add(body, h("p", { class: "vol-fact" }, h("b", { data: { edit: "ev:vmsg:event" }, text: edt("ev:vmsg:event", "Event") }), " ",
        h("span", { text: ev.event.gone ? edt("ev:vol:adm-gone", "An event no longer on the site") : ev.event.name })));
      if (at === 1) next = whoStep(body, ev, M, cs);
      else if (at === 2) next = writeStep(body, M);
      else if (at === 3) { volPreviewInto(body, M.preview, ev); next = btn("btn-primary", "ev:draw-wizard:next", edt("ev:draw-wizard:next", "Next"), function () { go(4); }, !M.preview.canSend); }
      else sendStep(body, M, ev);
    }
    if (VOLMSG.err) add(body, h("p", { class: "msg-error", role: "alert", text: VOLMSG.err }));
    if (at > 0) add(box, h("div", { class: "adm-bar" },
      btn("btn-quiet", "ev:draw-wizard:back", edt("ev:draw-wizard:back", "Back"), function () { go(at - 1); }), next,
      h("span", { class: "adm-bar-end" }, btn("btn-quiet", "ev:vmsg:cancel", edt("ev:vmsg:cancel", "Cancel"), stop))));
    if (at === 0) attention(d);
    if (focusQ) { focusQ = false; var q = box.querySelector(".wiz-q"); if (q && q.isConnected) q.focus(); }
  }
  function eventStep(body, d) {
    var split = volSplitEvents(d.events), list = h("div", { class: "adm-list" });
    split.coming.forEach(function (x) { add(list, row(x)); });
    if (!split.coming.length) add(list, h("p", { class: "adm-empty", data: { edit: "ev:vol:adm-none" },
      text: edt("ev:vol:adm-none", "No upcoming event takes its own sign-ups. Choose Create a Volunteer Signup when adding or editing an event.") }));
    add(body, list);
    if (split.past.length) {
      var pl = h("div", { class: "adm-list" });
      split.past.forEach(function (x) { add(pl, row(x)); });
      add(body, h("details", { class: "adm-fold" },
        h("summary", { data: { edit: "ev:vol:adm-past" }, text: edt("ev:vol:adm-past", "Past Events") }),
        h("div", { class: "adm-fold-body" }, pl)));
    }
  }
  function row(x) {
    var v = VH(), used = volDraftUsed(VOLMSG.drafts[x.eventId]);
    var bits = [x.date && v ? v.dateWords(x.date) : "",
      x.people === 1 ? edt("ev:vmsg:people-1", "1 person signed up") : edf("ev:vmsg:people", "{n} people signed up", { n: x.people })];
    return h("div", { class: cx("adm-item", x.hidden && "is-hidden") },
      h("div", { class: "adm-item-main" },
        h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: x.gone ? edt("ev:vol:adm-gone", "An event no longer on the site") : x.name })),
        h("p", { class: "adm-item-meta", text: bits.filter(Boolean).join(" · ") })),
      h("div", { class: "adm-item-acts" }, x.gone ? null : used
        ? btn("btn-primary", "ev:vmsg:continue", edt("ev:vmsg:continue", "Continue Your Message"), function () { choose(x.eventId, 2); })
        : btn("btn-secondary", "ev:vmsg:choose", edt("ev:vmsg:choose", "Choose"), function () { choose(x.eventId, 1); })));
  }
  function whoStep(body, ev, M, cs) {
    if (!ev.canMessage) {
      add(body, h("p", { class: "msg-warn", data: { edit: "ev:vmsg:not-allowed" },
        text: edt("ev:vmsg:not-allowed", "Only an Email Sender, or someone an Email Sender chose, can message an event's volunteers.") }));
      add(body, h("div", { class: "adm-bar" },
        btn("btn-secondary", "ev:vmsg:senders", edt("ev:vmsg:senders", "Open Email Senders"), function () { H().go("#/admin/mail/senders"); })));
      return null;
    }
    if (!cs[0].n) {
      var acts = h("div", { class: "adm-bar" }), rec = (S.events || []).filter(function (x) { return x.id === VOLMSG.eventId; })[0];
      add(body, h("p", { class: "adm-empty", data: { edit: "ev:vmsg:nobody" }, text: edt("ev:vmsg:nobody", "Nobody has signed up for this event yet.") }));
      if (rec && !ev.event.gone) add(acts, btn("btn-secondary", "ev:vmsg:share", edt("ev:vmsg:share", "Share Sign-Up Link"), function (e) { shareEvent(rec, e.currentTarget); }));
      add(acts, btn("btn-quiet", "ev:vol:adm-staffing", edt("ev:vol:adm-staffing", "Staffing"), function () { H().go("#/admin/volsignups/" + encodeURIComponent(VOLMSG.eventId)); }));
      add(body, acts);
      return null;
    }
    var who = volWhoSelect(ev, M);
    who.addEventListener("change", function () { M.who = who.value; voidPreview(M); });
    add(body, h("div", { class: "adm-field" }, h("label", { for: "vol-m-who", data: { edit: "ev:vol:adm-msg-who" }, text: edt("ev:vol:adm-msg-who", "To") }), who));
    return btn("btn-primary", "ev:draw-wizard:next", edt("ev:draw-wizard:next", "Next"), function () { go(2); });
  }
  function writeStep(body, M) {
    var subj = h("input", { type: "text", id: "vol-m-subj", class: "adm-w-long", maxlength: "150", value: M.subject });
    var text = h("textarea", { id: "vol-m-body", class: "adm-w-long", rows: "6", maxlength: "4000" });
    text.value = M.body;
    subj.addEventListener("input", function () { M.subject = subj.value; voidPreview(M); });
    text.addEventListener("input", function () { M.body = text.value; voidPreview(M); });
    add(body, h("div", { class: "adm-field" }, h("label", { for: "vol-m-subj", data: { edit: "ev:vol:ed-subject" }, text: edt("ev:vol:ed-subject", "Subject") }), subj));
    add(body, h("div", { class: "adm-field" }, h("label", { for: "vol-m-body", data: { edit: "ev:vol:adm-msg-body" }, text: edt("ev:vol:adm-msg-body", "Message") }), text));
    var id = VOLMSG.eventId;
    return btn("btn-primary", "ev:vol:adm-preview", edt("ev:vol:adm-preview", "Preview"), function () {
      volAdminCall("adminVolMessage", volMsgBody(id, M, ""), function (r) {
        if (!r.ok) { VOLMSG.err = r.error; return; }
        M.preview = r; M.key = volKey(); VOLMSG.step = 3; VOLMSG.err = ""; focusQ = true;
      });
    }, VA.busy);
  }
  /* WF265-27 — THE QUEUED COUNT, NOT THE RECIPIENT COUNT. adminVolMessage answers both:
     `count` is who it was addressed to, `queued` is the rows actually queued after the
     dedupe — a re-send under the same message key queues fewer, and the sentence must
     say what went out, naming the rest as already queued. */
  function volQueuedWords(r) {
    var q = r && typeof r.queued === "number" ? r.queued : (r && r.count) || 0;
    var base = q === 1 ? edt("ev:vol:adm-sent-1", "Queued for 1 person. It goes on the sender's next run.")
      : edf("ev:vol:adm-sent", "Queued for {n} people.", { n: q });
    if (r && typeof r.count === "number" && r.count > q) {
      base += " " + edf("ev:vol:adm-sent-rest", "{n} already had it queued.", { n: r.count - q });
    }
    return base;
  }
  function sendStep(body, M, ev) {
    var p = M.preview, id = VOLMSG.eventId;
    add(body, h("p", { class: "vol-fact" }, h("b", { text: p.count === 1 ? edt("ev:vol:adm-goes-1", "Goes to 1 person:") : edf("ev:vol:adm-goes-n", "Goes to {n} people:", { n: p.count }) }),
      " ", h("span", { text: p.names.join(", ") })));
    add(body, h("p", { class: "vol-fact" }, h("b", { text: edt("ev:vol:ed-subject", "Subject") }), " ", h("span", { text: p.sample.subject })));
    add(body, volWhenFact(ev));
    var sendBar = h("div", { class: "adm-bar" },
      h("button", { class: "btn btn-primary btn-compact", type: "button", id: "vmsg-send", disabled: VA.busy || !p.canSend ? "" : null,
        text: p.count === 1 ? edt("ev:vol:adm-send-1", "Send to 1 Person") : edf("ev:vol:adm-send-n", "Send to {n} People", { n: p.count }),
        on: { click: function () {
          volAdminCall("adminVolMessage", volMsgBody(id, M, "send"), function (r) {
            if (!r.ok) { VOLMSG.err = r.error; return; }
            delete VOLMSG.drafts[id];
            VOLMSG.eventId = ""; VOLMSG.step = 0; VOLMSG.err = ""; address(""); focusQ = true;
            VA.note = { kind: "ok", text: volQueuedWords(r) };
            again();
          });
        } } }));
    /* A disabled Send says why, beside the button (add-flows audit item 15). */
    if (!p.canSend) add(sendBar, h("span", { class: "adm-item-note", text: edt("ev:vmsg:send-why", "Only an Email Sender can send this.") }));
    add(body, sendBar);
  }
  /* emails that did not go, from every event, with the same View, Try Again and Don't Send as Email Setup and Delivery */
  function attention(d) {
    var bad = ((d.mail && d.mail.emails) || []).filter(function (m) { return m.status === "failed" || m.status === "uncertain"; });
    if (!bad.length) return;
    var sec = h("div", { class: "adm-sec" }, h("h4", { class: "adm-sec-h", data: { edit: "ev:vmsg:attention" }, text: edt("ev:vmsg:attention", "Needs Attention") }));
    var list = h("div", { class: "adm-list" });
    bad.forEach(function (m) { add(list, volEmailRow(m, true, again)); });
    add(sec, list);
    add(box, sec);
  }
  paint();
  return box;
}

/* ================= EMAIL SETUP AND DELIVERY (super admins): on or off, the reminder, who may message, and every email ================= */
function volMailSetupBlock() {
  var box = h("div", {});
  VA.paint = function () { clear(box); paint(); };
  VA.mailFailed = "";
  function loadMail() {
    api("adminVolMail", {}).then(function (m) {
      if (m && m.ok) { VA.mailFailed = ""; if (VA.data) { VA.data.mail = m; VA.paint(); } }
      else { VA.mailFailed = (m && m.error) || edt("ev:vol:ml-list-failed", "Unable to Load the Volunteer Emails. Try Again."); if (VA.paint) VA.paint(); }
    }, function () {
      VA.mailFailed = edt("ev:vol:ml-list-failed", "Unable to Load the Volunteer Emails. Try Again."); if (VA.paint) VA.paint();
    });
  }
  volAdminLoad("mail", "adminVolSettings", {}, function (r) { loadMail(); return r; });
  function again() { VA.at = ""; volAdminLoad("mail", "adminVolSettings", {}, function (r) { loadMail(); return r; }); }
  function paint() {
    add(box, h("div", { class: "adm-bar" },
      h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vmsg:go" }, text: edt("ev:vmsg:go", "Message Volunteers"),
        on: { click: function () { H().go("#/admin/volmail" + (VOLMSG.eventId ? "/" + encodeURIComponent(VOLMSG.eventId) : "")); } } })));
    add(box, h("h3", { class: "adm-sec-h", id: "vmsg-setup-h", tabindex: "-1", data: { edit: "ev:vmsg:setup" }, text: edt("ev:vmsg:setup", "Email Setup and Delivery") }));
    add(box, volNote());
    if (VA.failed) {
      add(box, h("p", { class: "msg-error", text: VA.failed }));
      add(box, h("button", { class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:vol:ml-retry", "Try Again"),
        on: { click: function () { again(); } } }));
      return;
    }
    if (!VA.data) { add(box, C().skeleton({ kind: "line", lines: 4 })); return; }
    var d = VA.data, st = d.settings, g = d.gate || {}, b = d.backup || {};
    /* ---- the switch, the reminder, who may message ---- */
    var sec = h("div", { class: "adm-sec" });
    add(sec, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:ml-settings" }, text: edt("ev:vol:ml-settings", "Settings") }));
    var on = h("input", { type: "checkbox", id: "vol-ml-on", checked: st.mailOn ? "" : null, disabled: d.canSwitch ? null : "" });
    on.addEventListener("change", function () {
      volAdminCall("adminVolSettings", { settings: { mailOn: on.checked } }, function (r) {
        if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
        VA.data.settings = r.settings; VA.data.gate = r.gate;
        VA.note = { kind: "ok", text: r.settings.mailOn ? edt("ev:vol:ml-on-ok", "Volunteer email is on.") : edt("ev:vol:ml-off-ok", "Volunteer email is off. Nothing new is queued, and nothing waiting is sent.") };
      });
    });
    add(sec, h("div", { class: "adm-field" }, h("label", { for: "vol-ml-on", data: { edit: "ev:vol:ml-on" }, text: edt("ev:vol:ml-on", "Volunteer email") }),
      h("span", { class: "vol-inline" }, on, h("span", { text: st.mailOn ? edt("app:evset:on", "On") : edt("app:evset:off", "Off") }),
        d.canSwitch ? null : h("span", { class: "adm-item-meta", data: { edit: "ev:vol:ml-owner-note" },
          text: edt("ev:vol:ml-owner-note", "Only an Email Sender can switch this or choose who may message.") }))));
    var rem = h("select", { id: "vol-ml-remind", class: "adm-w-short" });
    (d.choices || []).forEach(function (n) {
      add(rem, h("option", { value: String(n), selected: st.remindHours === n ? "" : null,
        text: n === 0 ? edt("ev:vol:ed-remind-none", "No reminder") : edf("ev:vol:ed-remind-before", "{hours} before their shift", { hours: volHoursWords(n) }) }));
    });
    rem.addEventListener("change", function () {
      volAdminCall("adminVolSettings", { settings: { remindHours: Number(rem.value) } }, function (r) {
        if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
        VA.data.settings = r.settings;
        VA.note = { kind: "ok", text: edt("ev:vol:ml-remind-ok", "Saved. Reminders not yet sent are re-timed; an event with its own reminder time keeps it.") };
      });
    });
    add(sec, h("div", { class: "adm-field" }, h("label", { for: "vol-ml-remind", data: { edit: "ev:vol:ml-remind" }, text: edt("ev:vol:ml-remind", "Reminder, unless the event sets its own") }), rem));
    /* who besides the Email Senders may message an event's volunteers */
    var ml = h("div", { class: "vol-msgers" });
    var mlAsk = h("div", {});
    st.messagers.forEach(function (u) {
      add(ml, h("span", { class: "vol-chip" }, h("span", { text: personName(u) || u }),
        d.canSwitch ? h("button", { class: "btn btn-quiet btn-compact", type: "button", "aria-label": edf("ev:vol:ml-remove", "Remove {name}", { name: personName(u) || u }), text: "✕",
          on: { click: function () { saveMessagers(st.messagers.filter(function (x) { return x !== u; })); } } }) : null));
    });
    if (!st.messagers.length) add(ml, h("span", { class: "adm-item-meta", data: { edit: "ev:vol:ml-only-senders" }, text: edt("ev:vol:ml-only-senders", "Only Who Can Send") }));
    if (d.canSwitch) {
      var pick = h("input", { type: "text", class: "adm-w-med", list: "vol-ml-people", placeholder: edt("ev:step-who:a-name-or-an-email-address", "A name or an email address"),
        "aria-label": edt("ev:vol:ml-add", "Add somebody who may message") });
      var dl = h("datalist", { id: "vol-ml-people" });
      DEMO.people.forEach(function (p) { if (p.email) add(dl, h("option", { value: p.email, text: p.name })); });
      add(ml, h("span", { class: "vol-inline" }, pick, dl,
        h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:ml-add-btn" }, text: edt("ev:vol:ml-add-btn", "Add"),
          on: { click: function () {
            var v = pick.value.trim().toLowerCase();
            var hit = DEMO.people.filter(function (p) { return p.email && (p.email.toLowerCase() === v || String(p.name || "").toLowerCase() === v); })[0];
            if (!v) return;
            clear(mlAsk);
            if (hit) { saveMessagers(st.messagers.concat([hit.email.toLowerCase()])); return; }
            /* ITEM 50: a name that matches nobody is not saved on this press. It is named, and
               saving it as typed takes a second, deliberate press — the event wizard's person
               check, in the same shape. */
            add(mlAsk, h("div", { class: "msg-warn vol-ask", role: "alert" },
              h("p", { text: edf("ev:vol:ml-unmatched", "Nobody on the roster is called \u201c{value}\u201d. Save it as typed?", { value: pick.value.trim() }) }),
              h("div", { class: "vol-acts" },
                h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:ml-save-typed" }, text: edt("ev:vol:ml-save-typed", "Save As Typed"),
                  on: { click: function () { clear(mlAsk); saveMessagers(st.messagers.concat([v])); } } }),
                h("button", { class: "btn btn-quiet btn-compact", type: "button", data: { edit: "ev:close-ask:keep" }, text: edt("ev:close-ask:keep", "Keep Editing"),
                  on: { click: function () { clear(mlAsk); pick.focus(); } } }))));
          } } })));
    }
    add(sec, h("div", { class: "adm-field" }, h("label", { data: { edit: "ev:vol:ml-messagers" }, text: edt("ev:vol:ml-messagers", "May message an event's volunteers") }), ml));
    add(sec, mlAsk);
    add(box, sec);
    /* ---- the sender: which account it runs in, and whether volunteer email can go ---- */
    var snd = h("div", { class: "adm-sec" });
    add(snd, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:ml-sender" }, text: edt("ev:vol:ml-sender", "The Email Sender") }));
    add(snd, h("p", { class: g.sending ? "msg-ok" : "msg-warn", text: g.sending
      ? edf("ev:vol:ml-sending", "Volunteer emails go from {sender}.", { sender: d.sender }) : (g.reason || "") }));
    add(snd, h("p", { class: "adm-item-meta", text: [
      g.account ? edf("ev:vol:ml-account", "Runs as {account}", { account: g.account }) : "",
      g.version ? edf("ev:vol:ml-version", "version {v}", { v: g.version }) : "",
      g.lastCheckAt ? edf("ev:vol:ml-checked", "last checked in {when}", { when: volStamp(g.lastCheckAt) }) : "",
      g.quota !== null && g.quota !== undefined ? (g.quota === 1 ? edt("ev:vol:ml-quota-1", "1 email left today") : edf("ev:vol:ml-quota", "{n} emails left today", { n: g.quota })) : ""].filter(Boolean).join(" · ") }));
    add(box, snd);
    /* ---- the backup workbook ---- */
    var bk = h("div", { class: "adm-sec" });
    add(bk, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:ml-backup" }, text: edt("ev:vol:ml-backup", "The Backup Workbook") }));
    add(bk, h("p", { class: !b.keySet ? "msg-info" : b.lastError ? "msg-warn" : b.behind ? "msg-info" : "msg-ok", text: !b.keySet
      ? edt("ev:vol:ml-backup-off", "Not set up. Sign-ups are saved on Connect either way; the workbook is a copy.")
      : b.lastError ? edf("ev:vol:ml-backup-error", "The workbook last reported a problem ({when}): {error}", { when: volStamp(b.lastErrorAt), error: b.lastError })
      : b.behind ? edf("ev:vol:ml-backup-behind", "Changes are waiting for the workbook's next run. Last confirmed {when}.", { when: b.lastAckAt ? volStamp(b.lastAckAt) : edt("ev:vol:ml-never", "never") })
      : edf("ev:vol:ml-backup-ok", "Up to date. Last confirmed {when}.", { when: volStamp(b.lastAckAt) }) }));
    add(box, bk);
    add(box, volWordsSec());
    /* ---- every volunteer email ---- */
    var em = h("div", { class: "adm-sec" });
    add(em, h("h4", { class: "adm-sec-h", data: { edit: "ev:vol:ml-emails" }, text: edt("ev:vol:ml-emails", "Volunteer Emails") }));
    var m = d.mail;
    if (!m && VA.mailFailed) {
      add(em, h("p", { class: "msg-error", role: "alert", text: VA.mailFailed }));
      add(em, h("button", { class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:vol:ml-retry", "Try Again"),
        on: { click: function () { VA.mailFailed = ""; VA.paint(); loadMail(); } } }));
      add(box, em); return;
    }
    if (!m) { add(em, C().skeleton({ kind: "line", lines: 3 })); add(box, em); return; }
    var chips = h("div", { class: "adm-bar", role: "group", "aria-label": edt("ev:vol:ml-filter", "Show") });
    ["", "scheduled", "queued", "failed", "uncertain", "sent", "cancelled"].forEach(function (k) {
      var n = k ? m.counts[k] || 0 : null;
      if (k && !n) return;
      add(chips, h("button", { class: cx("btn btn-compact", VA.mailFilter === k ? "btn-primary" : "btn-quiet"), type: "button",
        "aria-pressed": VA.mailFilter === k ? "true" : "false",
        text: k ? volStatusWord(k) + " (" + n + ")" : edt("ev:vol:ml-all", "All"),
        on: { click: function () { VA.mailFilter = k; VA.mailShown = 50; VA.paint(); } } }));
    });
    add(em, chips);
    /* ITEM 25: the list is the newest 300 the server holds, and the chip counts come from a
       separate 30-day count, so a count can promise more than the list can show. Both facts
       are stated beside the counts, and the list itself is drawn 50 at a time. */
    add(em, h("p", { class: "adm-item-meta", data: { edit: "ev:vol:ml-cap" },
      text: m.emails.length >= 300
        ? edt("ev:vol:ml-cap", "This list shows the newest 300 emails. The counts cover the last 30 days, so a count can be higher than the list.")
        : edt("ev:vol:ml-cap-under", "The counts cover the last 30 days.") }));
    var list = h("div", { class: "adm-list" }), shown = 0, matched = 0;
    m.emails.forEach(function (x) {
      if (VA.mailFilter && x.status !== VA.mailFilter) return;
      matched++;
      if (matched > VA.mailShown) return;
      shown++;
      add(list, volEmailRow(x, true, again));
    });
    if (!shown) add(list, h("p", { class: "adm-empty", text: edt("ev:vol:adm-no-email", "No emails yet.") }));
    add(em, list);
    if (matched) add(em, h("p", { class: "adm-item-meta", text: edf("ev:vol:ml-showing", "Showing {shown} of {total}", { shown: shown, total: matched }) }));
    if (matched > shown) add(em, h("div", { class: "adm-bar" },
      h("button", { class: "btn btn-secondary btn-compact", type: "button", data: { edit: "ev:vol:ml-more" },
        text: edf("ev:vol:ml-more", "Show More ({n} more)", { n: matched - shown }),
        on: { click: function () { VA.mailShown += 50; VA.paint(); } } })));
    add(box, em);
  }
  function saveMessagers(list) {
    volAdminCall("adminVolSettings", { settings: { messagers: list } }, function (r) {
      if (!r.ok) { VA.note = { kind: "bad", text: r.error }; return; }
      VA.data.settings = r.settings; VA.note = { kind: "ok", text: edt("ev:toast:saved", "Saved.") };
    });
  }
  paint();
  return box;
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
    /* A new event starts with No Sign Up (add-flows audit item 9): most events take none,
       and an event created by accident with sign-ups open collects names nobody planned for. */
    signupMode: "none", signupUrl: "", full: false,
    contact: "", roles: [], whoFor: "", description: "",
    photo: false, imagealt: "", highlight: "", icon: "", publishAt: "",
    /* THE FOURTH MARK AND ITS "somebody chose this" FLAG, the same pair as team/teamPicked
       below. An existing event's stored `spill` overrides this through Object.assign; an
       existing event has no `spillPicked`, so it starts unpicked and the stored value shows. */
    spill: false, spillPicked: false,
    repeat: "none", repeatUntil: "",
    /* C-5 — THE SERIES THIS EVENT BELONGS TO, when it does. An existing member's stored
       pair arrives through the Object.assign in openWizard; a new event starts with none
       and commit() mints the pair when the run repeats. Only the id is state the editor
       reads — the until is carried so asRecord can put it back on the record. */
    series: "", seriesUntil: "",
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
    /* THE THIRD CHOICE, 19 October 2026: an event with its own volunteer sign-up opens on it, and its setup is read from
       the server once (component: Volunteer). Until it arrives the editor says so and Next waits. */
    st.volSetup = null;
    if (existing.vol && VH()) { st.signupMode = "volunteer"; volLoadInto(st); }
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
          /* C-5 — the Review step's scope for a series member's save; "one" is what every
             save did before series existed, and it is where every wizard starts. */
          scope: "one",
          newTypes: [], furthest: isEdit ? 99 : (o.repeat ? 2 : 0), wantRepeat: !!o.repeat,
          /* DATA-006 — minted with the wizard, spent by commit(). An edit sends none: it
             carries an id, and an edit that was replayed instead of applied would discard a
             director's second correction. */
          reqKey: newKey() };
  /* THE FULL FORM, OPENED WITHOUT WALKING THE STEPS FIRST. Admin › Events opens its editor
     this way. It is the same draft, the same checks and the same commit() — only the first
     screen differs — so nothing here is a second write path, and "Back To The Guided Steps"
     on that form still lands on step 1 because WIZ is already made. */
  if (o.full) { openFullForm(WIZ.st); return; }
  drawWizard();
}

var STEPS = [
  { key: "type",   render: stepType,   validate: vType },
  { key: "what",   render: stepWhat,   validate: vWhat },
  { key: "when",   render: stepWhen,   validate: vWhen },
  { key: "signup", render: stepSignup, validate: vSignup },
  { key: "who",    render: stepWho,    validate: vWho },
  { key: "about",  render: stepAbout,  validate: vAbout },
  { key: "review", render: stepReview, validate: null }
];
/* A STEP'S NAME AND HEADING ARE READ WHEN THE WIZARD DRAWS (AD4OCT-2, 4 Oct 2026). They were
   literals in STEPS, which is built when this file loads — before app.js has published the edit
   layer, so a key there would have frozen the built-in words for the whole visit. */
function stepName(k) {
  if (k === "type") return edt("ev:step:type", "Type");
  if (k === "what") return edt("ev:step:what", "Details");
  if (k === "when") return edt("ev:step:when", "When");
  if (k === "signup") return edt("ev:step:signup", "Sign-ups");
  if (k === "who") return edt("ev:step:who", "People");
  if (k === "about") return edt("ev:step:about", "About");
  return edt("ev:step:review", "Review");
}
function stepQ(k) {
  if (k === "type") return edt("ev:step:type-q", "Event Type");
  if (k === "what") return edt("ev:step:what-q", "Details");
  if (k === "when") return edt("ev:step:when-q", "When");
  if (k === "signup") return edt("ev:step:signup-q", "Sign-Ups");
  if (k === "who") return edt("ev:step:who-q", "People");
  if (k === "about") return edt("ev:step:about-q", "About");
  return edt("ev:step:review-q", "Review");
}
function stepKey(k, q) { return "ev:step:" + k + (q ? "-q" : ""); }

function drawWizard() {
  var w = WIZ, step = STEPS[w.i];
  /* DLG is null until the first dialog() call builds it (ensureDialog), and this line
     runs before that call — the unguarded read threw on a fresh visit, so an Add Event
     press that was the first dialog of the visit did nothing at all (reported by
     Nicholas, 8 Dec 2026; the same fault the Weekly Meetings chip comment records). */
  var wizWasOpen = !!(DLG && DLG.open);
  w.fromFull = false;
  if (w.i > w.furthest) w.furthest = w.i;
  var body = h("div", {});

  /* ---- the progress bar ----
     A REAL progressbar, with the same classes the shared component draws, because a rail of
     pips tells you where you are only if you can see it. valuenow/valuemax are read by a
     screen reader and by the probe; the fill is the same one every other wizard on the site
     shows, so the two flows do not look like two products. */
  var fill = h("div", { class: "wiz-fill" });
  fill.style.setProperty("--wiz-p", String((w.i + 1) / STEPS.length));
  add(body, h("div", { class: "wiz-bar", role: "progressbar", "aria-valuemin": "0",
    "aria-valuemax": String(STEPS.length), "aria-valuenow": String(w.i + 1),
    "aria-label": edt("ev:wiz:progress", "Progress") }, fill));

  /* ---- the step rail ---- */
  var rail = h("div", { class: "wiz-rail", role: "group", "aria-label": edt("ev:draw-wizard:steps", "Steps") });
  STEPS.forEach(function (sp, n) {
    if (n) add(rail, h("span", { class: "wiz-line", "aria-hidden": "true" }));
    var state = n === w.i ? "now" : (n < w.furthest || w.isEdit) && stepAnswered(sp.key) ? "done" : "ahead";
    var reachable = w.isEdit || n <= w.furthest;
    add(rail, h("button", { class: "wiz-node", type: "button", data: { state: state },
      "aria-current": n === w.i ? "step" : null, disabled: reachable ? null : "",
      "aria-label": state === "done"
        ? edf("ev:draw-wizard:step-done", "Step {number} of {total}, {name}, done", { number: n + 1, total: STEPS.length, name: stepName(sp.key) })
        : state === "now"
          ? edf("ev:draw-wizard:step-now", "Step {number} of {total}, {name}, you are here", { number: n + 1, total: STEPS.length, name: stepName(sp.key) })
          : edf("ev:draw-wizard:step", "Step {number} of {total}, {name}", { number: n + 1, total: STEPS.length, name: stepName(sp.key) }),
      on: { click: function () { if (reachable) { w.i = n; drawWizard(); } } } },
      h("span", { class: "pip", "aria-hidden": "true", text: state === "done" ? "✓" : String(n + 1) }),
      h("span", { class: "nm", "aria-hidden": "true", text: stepName(sp.key), data: { edit: stepKey(sp.key), text: stepName(sp.key) } })));
  });
  add(body, rail);
  var ctx = volContextBar();
  if (ctx) add(body, ctx);

  add(body, h("h3", { class: "wiz-q", text: stepQ(step.key), data: { edit: stepKey(step.key, true) } }));
  add(body, step.render(w.st));

  var back = h("button", { data: { edit: "ev:draw-wizard:back" }, class: "btn btn-quiet", type: "button", text: edt("ev:draw-wizard:back", "Back"), disabled: w.i === 0 ? "" : null,
    on: { click: function () { if (w.i > 0) { w.i--; drawWizard(); } } } });
  var next = h("button", { class: "btn btn-primary", type: "button",
    text: w.i === STEPS.length - 1 ? (w.isEdit ? edt("ev:draw-wizard:save-changes", "Save Changes") : edt("ev:draw-wizard:create-event", "Create Event")) : edt("ev:draw-wizard:next", "Next"),
    on: { click: advance } });
  var full = h("button", { data: { edit: "ev:draw-wizard:use-the-full-form" }, class: "btn btn-quiet", type: "button", text: edt("ev:draw-wizard:use-the-full-form", "Use The Full Form"),
    on: { click: function () { DLG.close(); openFullForm(w.st); } } });

  /* Back is disabled on the first step, and says why beside it (add-flows audit item 15). */
  var foot = [back];
  if (w.i === 0) foot.push(h("span", { class: "adm-item-note", text: edt("ev:draw-wizard:first-step", "First step.") }));
  foot.push(next);
  dialog(w.isEdit ? edf("ev:draw-wizard:edit", "Edit {name}", { name: w.st.name || edt("ev:draw-wizard:event", "Event") }) : edt("ev:draw-wizard:add-an-event", "Add an Event"), body, foot, full,
    { wide: true, roomy: true, guard: wizDraftDirty });
  /* WF265-152: a step change rebuilds body and foot; land on the new step's
     heading, as the volunteer-message wizard's focusQ already does. */
  if (wizWasOpen) {
    var wq = body.querySelector(".wiz-q");
    if (wq) { wq.setAttribute("tabindex", "-1"); wq.focus({ preventScroll: true }); }
  }

  function advance() {
    var bad = step.validate ? step.validate(w.st) : null;
    if (bad) {
      var old = body.querySelector(".msg-error");
      if (old) old.remove();
      var msg = h("p", { class: "msg-error", role: "alert", text: bad, tabindex: "-1" });
      body.appendChild(msg);
      msg.scrollIntoView({ block: "nearest" });
      msg.focus({ preventScroll: true });
      return;                                       /* IT REFUSES TO ADVANCE. */
    }
    if (w.i === STEPS.length - 1) { commit(); return; }
    w.i++; drawWizard();
  }
}

/* AN EVENT THAT TAKES ITS OWN SIGN-UPS CARRIES ITS STAFFING AND ITS MESSAGES INTO ITS EDITOR, on every step and on the
   full form: Staffing opens that event's staffing view, and Message Volunteers opens the guided message with that
   event chosen, drawn only for a person the registry lets open it. Leaving would drop an unsaved change, so with one
   in the draft the press is refused and says so; nothing is saved or discarded by it. */
function volContextBar() {
  var w = WIZ;
  if (!w || !w.isEdit || !w.orig || !w.orig.vol || !w.orig.id || !H().go) return null;
  var id = w.orig.id, msg = H().adminPane ? H().adminPane("volmail") : null;
  var note = h("div", { class: "ev-ctx-note" });
  function leave(hash) {
    clear(note);
    if (diffAgainst(w.orig, w.st).length) {
      add(note, h("p", { class: "msg-error", role: "alert", data: { edit: "ev:vol:ctx-unsaved" },
        text: edt("ev:vol:ctx-unsaved", "Unable to Open. Save the event first, or close the editor without saving.") }));
      return;
    }
    DLG.close();
    H().go(hash);
  }
  return h("div", { class: "ev-ctx" },
    h("div", { class: "vol-acts" },
      h("button", { class: "btn btn-secondary btn-compact", type: "button", "data-ctx": "staffing", data: { edit: "ev:vol:adm-staffing" },
        text: edt("ev:vol:adm-staffing", "Staffing"),
        on: { click: function () { leave("#/admin/volsignups/" + encodeURIComponent(id)); } } }),
      msg ? h("button", { class: "btn btn-secondary btn-compact", type: "button", "data-ctx": "message", data: { edit: "ev:vol:adm-msg-go" },
        text: edt("ev:vol:adm-msg-go", "Message Volunteers"),
        on: { click: function () { leave("#/admin/volmail/" + encodeURIComponent(id)); } } }) : null),
    note);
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
  if (label) add(sec, h("label", { class: "wiz-lab", for: o.for || null, text: label, data: { edit: o.key || null } }));
  add(sec, h("div", { class: "wiz-field" }, node));
  return sec;
}
/* PROGRESSIVE DISCLOSURE. The summary says what is inside, so nobody has to
   open it to find out whether they need it. */
function advanced(label, node, open, key) {
  return h("details", { class: "wiz-adv", open: open ? "" : null },
    h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }), h("span", { text: label, data: { edit: key || null } })),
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
  return LANDMARK[teamStem(typeTeam(t))] || LANDMARK.observatory;
}

/* ---- STEP 1 · the kind. Big cards carrying the team's colour and drawing,
        a search box above them, and Create New AFTER the results — never
        instead of them. -------------------------------------------------- */
function stepType(s) {
  var box = h("div", {});
  var q = h("input", { type: "text", placeholder: edt("ev:step-type:search-event-types", "Search event types"), "aria-label": edt("ev:step-type:search-event-types", "Search event types") });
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
        class: ownClass(tt || "other"), on: s.type === t.id, img: typeIcon(t), title: titleCase(t.label),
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
      title: term ? edf("ev:step-type-paint:create", "Create “{term}”", { term: term }) : edt("ev:step-type-paint:create-a-new-type", "Create a new type"),
      onClick: function () { newTypeFlow(term, function (t) {
        s.type = t.id; if (!s.teamPicked) s.team = ""; q.value = ""; paint(); paintHue(); }); }
    }));
    if (!hits.length && term) {
      add(note, h("p", { class: "msg-warn", text: edf("ev:step-type-paint:nothing-is-called-yet", "Nothing is called “{term}” yet.", { term: term }) }));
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
      h("span", { data: { edit: "ev:paint-hue:owning-area" }, class: "l", text: edt("ev:paint-hue:owning-area", "Owning Area") }),
      h("span", { class: "v", text: teamLabel(shown) + " · " + colourLabel(shown) }),
      h("span", { class: "src", text: s.teamPicked ? "set on this event"
        : inherited ? "from the event type" : "not set on the type" }));
    var openBtn = h("button", { data: { edit: (s.hueOpen) ? "ev:paint-hue:done" : "ev:paint-hue:change" }, class: "btn btn-quiet btn-compact", type: "button",
      "aria-expanded": s.hueOpen ? "true" : "false",
      text: s.hueOpen ? edt("ev:paint-hue:done", "Done") : edt("ev:paint-hue:change", "Change"),
      on: { click: function () { s.hueOpen = !s.hueOpen; paintHue(); } } });
    add(head, openBtn);
    add(hue, head);
    if (!s.hueOpen) return;

    var pick = h("div", { class: "ev-choices ev-huepick" });
    /* FOLLOW THE TYPE IS A CHOICE, not the absence of one, so it is a card in
       the same row and it can be chosen back. */
    add(pick, bigChoice({
      class: cx(ownClass(inherited || "other"), "mini"), on: !s.teamPicked, glyph: "↳",
      title: edt("ev:paint-hue:follow-the-event-type", "Follow the event type"),
      sub: inherited ? teamLabel(inherited) + " · " + colourLabel(inherited) : edt("ev:paint-hue:no-owning-area-set-on-this", "No owning area set on this type"),
      onClick: function () { s.teamPicked = false; s.team = ""; paintHue(); }
    }));
    DEMO.teams.forEach(function (id) {
      add(pick, bigChoice({ class: cx(ownClass(id), "mini"), on: s.teamPicked && s.team === id,
        img: LANDMARK[teamStem(id)] || LANDMARK.observatory, title: teamLabel(id), sub: colourLabel(id),
        onClick: function () { s.teamPicked = true; s.team = id; paintHue(); } }));
    });
    add(hue, pick);
    if (!s.teamPicked && !inherited) {
      add(hue, h("p", { class: "msg-warn",
        text: edf("ev:paint-hue:has-no-colour-of-its-own", "“{label}” has no colour of its own, so this event will be grey. Pick one here for this event, or give the type a colour in Admin › Events › Event Types and every event of that type follows it.", { label: t ? t.label : "" }) }));
    }
  }
  paintHue();

  q.addEventListener("input", paint);
  paint();
  return box;
}
function vType(s) { return s.type ? null : edt("ev:v-type:unable-to-continue-choose-an-event", "Unable to Continue. Choose an event type."); }

/* INLINE CREATION — search, select, Create New, ask only the minimum, create
   it, select it, carry on. Nested, and it returns exactly where it left. */
function newTypeFlow(seed, done) {
  var body = h("div", {});
  var nameI = h("input", { type: "text", value: seed || "", id: "ev-newtype-name" });
  var team = AREA_TEAM[S.myArea] || "other";
  add(body, section(edt("ev:new-type-flow:name", "Name"), nameI, { key: "ev:new-type-flow:name", for: "ev-newtype-name" }));

  var pick = h("div", { class: "ev-choices" });
  function paintTeams() {
    clear(pick);
    DEMO.teams.forEach(function (id) {
      add(pick, bigChoice({ class: cx(ownClass(id), "mini"), on: team === id,
        img: LANDMARK[teamStem(id)] || LANDMARK.observatory, title: teamLabel(id),
        onClick: function () { team = id; paintTeams(); } }));
    });
  }
  paintTeams();
  add(body, section(edt("ev:new-type-flow:which-team-runs-it", "Which team runs it"), pick, { key: "ev:new-type-flow:which-team-runs-it" }));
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
      text: edf("ev:new-type-flow-check:there-is-already-a-type-called", "There is already a type called {v}.", { v: near.map(function (t) { return t.label; }).join(" and ") }) }));
  }
  nameI.addEventListener("input", check);
  check();

  var create = h("button", { data: { edit: "ev:new-type-flow:create-and-use-it" }, class: "btn btn-primary", type: "button", text: edt("ev:new-type-flow:create-and-use-it", "Create and Use It"),
    on: { click: function () {
      var label = nameI.value.trim();
      clear(msg);
      if (!label) { add(msg, h("p", { class: "msg-error", role: "alert", text: fmt("srv:ev:type-needs-a-name", "Unable to Create. Give the type a name.") })); return; }
      if (S.types.length >= 30) {
        add(msg, h("p", { class: "msg-error", role: "alert",
          text: fmt("srv:ev:type-already-thirty", "Unable to Create. There are already 30 event types. Hide one you no longer use first.") }));
        return;
      }
      var id = label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40) || ("t" + S.types.length);
      var rec = { id: id, label: label, team: team, hidden: false };
      WRITE.addType(rec);
      WIZ.newTypes.push(rec);
      toast(edf("ev:toast:role-added", "“{name}” added. Every director can use it now.", { name: label }));
      drawWizard();
      done(rec);
      wizReturnFocus();
    } } });
  var cancel = h("button", { data: { edit: "ev:new-type-flow:cancel" }, class: "btn btn-quiet", type: "button", text: edt("ev:new-type-flow:cancel", "Cancel"),
    on: { click: function () { drawWizard(); wizReturnFocus(); } } });
  dialog(edt("ev:new-type-flow:new-event-type", "New event type"), body, [cancel, create], null, { key: "ev:new-type-flow:new-event-type", wide: true, roomy: true });
  nameI.focus();
}
function wizReturnFocus() {
  var wq = DLG_B.querySelector(".wiz-q");
  if (wq) { wq.setAttribute("tabindex", "-1"); wq.focus({ preventScroll: true }); }
}

/* ---- STEP 2 · name and place ------------------------------------------- */
function stepWhat(s) {
  var box = h("div", {});
  var n = h("input", { type: "text", value: s.name, id: "ev-w-name", placeholder: edt("ev:step-what:make-a-vision-board", "Make a Vision Board") });
  var l = h("input", { type: "text", value: s.location, id: "ev-w-loc", placeholder: edt("ev:step-what:sac-caucus-room", "SAC Caucus Room") });
  n.addEventListener("input", function () { s.name = n.value; });
  l.addEventListener("input", function () { s.location = l.value; refresh(); paintRooms(); });
  add(box, section(edt("ev:step-what:name", "Name"), n, { key: "ev:step-what:name", for: "ev-w-name" }));
  add(box, section(edt("ev:step-what:where", "Where"), l, { key: "ev:step-what:where", for: "ev-w-loc" }));
  /* SAVED ROOMS (EV-14, his answer of 7 Oct 2026: "saved rooms you pick instead of typing"). The rooms are
     buttons under Where, narrowed to the ones matching what is typed; one press puts a room in the field. A
     room typed that is not on the list is saved with one press. Admin › Event Rooms renames and deletes. */
  var roomsBox = h("div", { class: "ev-rooms" });
  add(box, roomsBox);
  function paintRooms() {
    clear(roomsBox);
    var typed = String(s.location || "").trim(), low = typed.toLowerCase(), rooms = S.rooms || [];
    var exact = rooms.some(function (r) { return r.toLowerCase() === low; });
    var shown = rooms.filter(function (r) { return !low || exact || r.toLowerCase().indexOf(low) >= 0; }).slice(0, 12);
    if (shown.length) {
      var row = h("div", { class: "ev-room-chips", role: "group", "aria-label": edt("ev:step-what:saved-rooms", "Saved Rooms") });
      shown.forEach(function (r) {
        add(row, h("button", { class: "chip", type: "button", "aria-pressed": r.toLowerCase() === low ? "true" : "false", text: r,
          on: { click: function () { s.location = r; l.value = r; paintRooms(); } } }));
      });
      add(roomsBox, row);
    }
    if (typed && !exact) {
      add(roomsBox, h("button", { data: { edit: "ev:step-what:save-room" }, class: "btn btn-quiet btn-compact", type: "button",
        text: edt("ev:step-what:save-room", "Save Room"),
        on: { click: function () {
          WRITE.saveRooms((S.rooms || []).concat([typed]), function () {
            toast(edf("ev:toast:room-saved", "“{room}” saved.", { room: typed }));
            paintRooms();
          });
        } } }));
    }
  }
  paintRooms();

  /* THE BADGER SPILL TICK. In the FIRST step, beside the name and the place, rather than folded
     away with the highlight and the drawing — his instruction was "clear abilities to mark
     someone as a SPILL event", and a mark nobody scrolls to is not clear.
     It fills itself in from the category and stays filled in until somebody touches it, which
     is `spillPicked` — exactly the pair `team` and `teamPicked` already use two steps along.
     Only `spill` is saved; `spillPicked` is form state and asRecord() never carries it. */
  var spillCk = h("input", { type: "checkbox", id: "ev-w-spill" });
  spillCk.checked = draftSpill(s);
  spillCk.addEventListener("change", function () {
    s.spillPicked = true; s.spill = spillCk.checked;
  });
  add(box, section(edt("ev:step-what:badger-spill", "Badger SPILL"), h("label", { class: "ev-tick", for: "ev-w-spill" },
    spillCk, h("span", { data: { edit: "ev:step-what:this-is-a-badger-spill-event" }, text: edt("ev:step-what:this-is-a-badger-spill-event", "This is a Badger SPILL event") })), { key: "ev:step-what:badger-spill" }));
  var w = h("div", {}); add(box, w);
  function refresh() {
    clear(w);
  }
  refresh();
  return box;
}
function vWhat(s) {
  if (!s.name.trim()) return edt("ev:v-what:unable-to-continue-give-the-event", "Unable to Continue. Give the event a name.");
  /* THE FORM'S THIRD REQUIRED FIELD, asked here and not after the wizard has closed (7 Oct 2026). A form
     save with no location is refused by EV_REQUIRED_FORM in netlify/lib/evvalid.mjs and by its twin in the
     Mock, and that refusal arrived as a toast after commit() had shut the wizard — everything typed, and
     every date of a repeat, went with it. A file may still leave the location blank (EV_REQUIRED_FILE);
     such an event reads "Student Mental Health Hub" (evPlace). */
  if (!String(s.location || "").trim()) return edt("ev:v-what:unable-to-continue-add-a-location", "Unable to Continue. Add a location.");
  return null;
}

/* ---- STEP 3 · when. Times side by side, repeats folded away. ----------- */
function stepWhen(s) {
  var box = h("div", {});
  var d  = h("input", { type: "date", value: s.date, id: "ev-w-date" });
  var t1 = h("input", { type: "time", value: s.start, id: "ev-w-start" });
  var t2 = h("input", { type: "time", value: s.end, id: "ev-w-end" });
  add(box, section(edt("ev:step-when:date", "Date"), d, { key: "ev:step-when:date", for: "ev-w-date" }));
  /* said the moment the date is chosen, not discovered a week later */
  var pastNote = h("div", {});
  add(box, pastNote);
  function paintPast() {
    clear(pastNote);
    if (!pastDate(s.date)) return;
    add(pastNote, h("p", { data: { edit: "ev:paint-past:that-date-has-already-passed-the" }, class: "msg-warn",
      text: edt("ev:paint-past:that-date-has-already-passed-the", "That date has already passed. The event saves, but it goes straight to Past Events — members will not see it in the list.") }));
  }

  var lenPick = h("div", { class: "ev-choices" });
  function paintLen() {
    clear(lenPick);
    add(lenPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !s.allDay, glyph: "🕐", title: edt("ev:paint-len:set-a-time", "Set a time"),
      onClick: function () { s.allDay = false; refresh(); } }));
    add(lenPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !!s.allDay, glyph: "☀", title: edt("ev:paint-len:all-day", "All day"),
      onClick: function () { s.allDay = true; s.start = ""; s.end = ""; refresh(); } }));
  }
  add(box, section(edt("ev:step-when:how-long", "How long"), lenPick, { key: "ev:step-when:how-long" }));

  var times = h("div", { class: "wiz-two" },
    h("div", {}, h("label", { data: { edit: "ev:step-when:starts" }, class: "wiz-lab", for: "ev-w-start", text: edt("ev:step-when:starts", "Starts") }), h("div", { class: "wiz-field" }, t1)),
    h("div", {}, h("label", { data: { edit: "ev:step-when:ends" }, class: "wiz-lab", for: "ev-w-end", text: edt("ev:step-when:ends", "Ends") }), h("div", { class: "wiz-field" }, t2)));
  var timesSec = h("div", { class: "wiz-sec" }, times);
  add(box, timesSec);
  var clashBox = h("div", {});
  add(box, clashBox);
  var showAllDates = false;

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
    [["none", edt("ev:paint-rep:does-not-repeat", "Does not repeat")], ["weekly", edt("ev:paint-rep:every-week", "Every week")],
     ["fortnightly", edt("ev:paint-rep:every-other-week", "Every other week")], ["monthly", edt("ev:paint-rep:every-month", "Every month")],
     ["custom", edt("ev:paint-rep:custom", "Custom")]].forEach(function (o) {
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
      h("div", {}, h("label", { data: { edit: "ev:paint-custom:every" }, class: "wiz-lab", for: "ev-w-every", text: edt("ev:paint-custom:every", "Every") }), h("div", { class: "wiz-field" }, every)),
      h("div", {}, h("label", { data: { edit: "ev:paint-custom:of-these" }, class: "wiz-lab", for: "ev-w-unit", text: edt("ev:paint-custom:of-these", "Of these") }), h("div", { class: "wiz-field" }, unit))));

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
      add(custom, section(edt("ev:paint-custom:on-these-days", "On these days"), days, { key: "ev:paint-custom:on-these-days" }));
    }

    var endPick = h("div", { class: "ev-choices" });
    [["date", edt("ev:paint-custom:until-a-date", "Until a date")], ["count", edt("ev:paint-custom:after-a-number-of-times", "After a number of times")]].forEach(function (o) {
      add(endPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: (s.cEnd || "date") === o[0],
        glyph: (s.cEnd || "date") === o[0] ? "✓" : "", title: o[1],
        onClick: function () { s.cEnd = o[0]; refresh(); } }));
    });
    add(custom, section(edt("ev:paint-custom:stops", "Stops"), endPick, { key: "ev:paint-custom:stops" }));
    if ((s.cEnd || "date") === "count") {
      var times2 = h("input", { type: "number", min: "2", max: "60", value: String(s.cTimes || 8), id: "ev-w-times" });
      times2.addEventListener("input", function () { s.cTimes = Math.max(2, Math.min(60, +times2.value || 2)); refresh(); });
      add(custom, section(edt("ev:paint-custom:how-many-times", "How many times"), times2, { key: "ev:paint-custom:how-many-times", for: "ev-w-times" }));
    }
  }

  /* OPEN, NOT FOLDED, WHEN THE WIZARD WAS OPENED TO MAKE A REPEATING EVENT —
     Event Settings has a "New Repeating Event" button now, and sending somebody
     who pressed it to a shut fold called "Repeat this event" is asking them to
     find the thing they just asked for. */
  add(box, advanced(edt("ev:step-when:repeat-this-event", "Repeat this event"), h("div", {},
    section(edt("ev:step-when:how-often", "How often"), repPick, { key: "ev:step-when:how-often" }), custom, untilSec, count), WIZ && WIZ.wantRepeat, "ev:step-when:repeat-this-event"));

  function refresh() {
    paintLen();
    paintRep();
    paintPast();
    paintCustom();
    timesSec.hidden = !!s.allDay;
    clear(untilSec);
    var wantsDate = (s.repeat !== "none" && s.repeat !== "custom") ||
                    (s.repeat === "custom" && (s.cEnd || "date") === "date");
    if (wantsDate) add(untilSec, section(edt("ev:step-when-refresh:last-one-on", "Last one on"), until, { key: "ev:step-when-refresh:last-one-on", for: "ev-w-until" }));
    clear(count);
    /* DATES TO SKIP (EV-10). The rule's dates are buttons: pressing one leaves that date out — a
       holiday, a closure, Thanksgiving week — and pressing it again puts it back. A skip the rule no
       longer produces is dropped the moment the rule changes, so it cannot come back to life on a
       later change of the rule. */
    var all = expandRule(s);
    s.skip = (s.skip || []).filter(function (x) { return all.indexOf(x) >= 0; });
    var dates = expand(s);
    if (s.repeat !== "none" && all.length > 1) {
      /* SHOW THE DATES, not only the count. A rule somebody cannot check is a
         rule somebody does not trust, and this runs before anything is saved. */
      if (dates.length > 1) {
        var p1 = ymd(dates[0]), pN = ymd(dates[dates.length - 1]);
        add(count, h("p", { class: "msg-ok",
          text: edf("ev:step-when-refresh:this-creates-events-through", "This creates {datesCount} events, {weekday} {d} {month} through {weekday2} {d2} {month2}.", { datesCount: dates.length, weekday: DOW[dowOf(p1)], d: p1.d, month: MONTH[p1.mo - 1], weekday2: DOW[dowOf(pN)], d2: pN.d, month2: MONTH[pN.mo - 1] }) }));
      }
      add(count, h("p", { class: "wiz-lab", id: "ev-w-skip", data: { edit: "ev:step-when-refresh:skip-dates" }, text: edt("ev:step-when-refresh:skip-dates", "Skip Dates") }));
      var strip = h("div", { class: "ev-dates", role: "group", "aria-labelledby": "ev-w-skip" });
      (showAllDates ? all : all.slice(0, 14)).forEach(function (dd) {
        var q = ymd(dd), off = s.skip.indexOf(dd) >= 0;
        add(strip, h("button", { class: "ev-date-chip", type: "button", "aria-pressed": off ? "true" : "false", data: { day: dd },
          text: DOW[dowOf(q)] + " " + q.d + " " + MONTH[q.mo - 1].slice(0, 3),
          on: { click: function () {
            var k = s.skip.indexOf(dd);
            if (k >= 0) s.skip.splice(k, 1); else s.skip.push(dd);
            refresh();
            /* the press redraws the strip, so the focus goes back to the same date */
            var again = count.querySelector('[data-day="' + dd + '"]');
            if (again) again.focus();
          } } }));
      });
      if (all.length > 14 && !showAllDates) add(strip, h("button", { class: "ev-date-chip more", type: "button", text: "+" + (all.length - 14) + " more",
        on: { click: function () { showAllDates = true; refresh(); } } }));
      add(count, strip);
    }
    /* SCHEDULING CONFLICT (EV-14), said while the date and the times are being chosen: the first
       date this rule creates that overlaps another event. The review screen names every one. */
    clear(clashBox);
    var hit = null;
    dates.some(function (dd) { var cf = conflictsOn(s, dd); if (cf.length) hit = [dd, cf]; return !!hit; });
    if (hit) add(clashBox, conflictNote(hit[1], s.repeat !== "none" ? hit[0] : ""));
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
/* ============================= SCHEDULING CONFLICT =========================
   EV-14, his answer of 7 Oct 2026: build the five extras. Another event that runs at an overlapping
   time on one of the same days. The words are the two settled on 11 August 2026 — "Scheduling
   Conflict", nothing longer — and which event it is follows them as data. A WARNING, NEVER A REFUSAL:
   two things at once is sometimes the plan. An event with no start time is all day and is compared
   with nothing; one with no end, or an end before its start, is taken to run an hour. Hidden events
   and the event being edited are not compared. */
function clockMins(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "")); return m ? +m[1] * 60 + +m[2] : null; }
function conflictsOn(s, date) {
  var a0 = clockMins(s.start);
  if (a0 === null || !date) return [];
  var a1 = clockMins(s.end); if (a1 === null || a1 <= a0) a1 = a0 + 60;
  return S.events.filter(function (e) {
    if (s.id && e.id === s.id) return false;
    if (e.status === "withdrawn" || !e.date || date < e.date || date > (e.endDate || e.date)) return false;
    var b0 = clockMins(e.start); if (b0 === null) return false;
    var b1 = clockMins(e.end); if (b1 === null || b1 <= b0) b1 = b0 + 60;
    return a0 < b1 && b0 < a1;
  });
}
function conflictNote(list, date) {
  if (!list.length) return null;
  var e = list[0], t = t12(e.start), q = date ? ymd(date) : null;
  return h("p", { class: "msg-warn ev-conflict" },
    h("b", { data: { edit: "ev:conflict-note:scheduling-conflict" }, text: edt("ev:conflict-note:scheduling-conflict", "Scheduling Conflict") }),
    h("span", { text: " · " + (q ? DOW[dowOf(q)] + " " + q.d + " " + MONTH[q.mo - 1].slice(0, 3) + ": " : "") + e.name +
      (t ? ", " + t.h + " " + t.ap : "") + (list.length > 1 ? " +" + (list.length - 1) : "") }));
}
function vWhen(s) {
  if (!s.date) return edt("ev:v-when:unable-to-continue-give-the-event", "Unable to Continue. Give the event a date.");
  if (!s.allDay && s.start && s.end && s.end <= s.start) return edt("ev:v-when:unable-to-continue-end-time-must", "Unable to Continue. End time must be after start time.");
  if (s.repeat === "none") return null;
  var byCount = s.repeat === "custom" && (s.cEnd || "date") === "count";
  if (!byCount && !s.repeatUntil) return edt("ev:v-when:unable-to-continue-say-which-date", "Unable to Continue. Say which date the repeats stop on.");
  if (!byCount && s.repeatUntil < s.date) return edt("ev:v-when:unable-to-continue-the-last-repeat", "Unable to Continue. The last repeat is before the first date.");
  if (s.repeat === "custom" && (s.cUnit || "week") === "week" && !(s.cDays || []).length) {
    return edt("ev:v-when:unable-to-continue-pick-at-least", "Unable to Continue. Pick at least one day of the week.");
  }
  if (expand(s).length < 2) return edt("ev:v-when:unable-to-continue-that-rule-produces", "Unable to Continue. That rule produces only one date. Change it, or choose Does not repeat.");
  return null;
}

/* THE REPEAT EXPANSION. Nothing new is stored — it produces the same list of
   plain event records a director would have typed one at a time, which is why
   a custom rule costs the backend nothing at all. */
/* DATES TO SKIP (EV-10, his answer of 7 Oct 2026: build it). expand() is what every caller reads — the
   When step's count, its check, the review's rows and the save — so a date a director pressed to skip
   is left out here and nowhere else. expandRule() is the rule alone: the dates the When step draws as
   the buttons a date is skipped from. */
function expand(s) {
  var all = expandRule(s), skip = s.repeat === "none" ? [] : (s.skip || []);
  return skip.length ? all.filter(function (d) { return skip.indexOf(d) < 0; }) : all;
}
function expandRule(s) {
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
      title: edt("ev:step-signup-paint:sign-up-required", "Sign Up Required"), sub: null,
      onClick: function () { s.signupMode = "open"; paint(); } }));
    add(pick, bigChoice({ class: ownClass(s.team), on: s.signupMode === "none", glyph: "—",
      title: edt("ev:step-signup-paint:no-sign-up", "No Sign Up"), sub: null,
      onClick: function () { s.signupMode = "none"; paint(); } }));
    /* THE THIRD, 19 October 2026 — his request: "Create a Volunteer Signup" beside the outside link and No Sign Up.
       Offered only where the bridge carries the server's own scheduling functions (component: Volunteer). */
    if (VH()) add(pick, bigChoice({ class: ownClass(s.team), on: s.signupMode === "volunteer", glyph: "♥",
      title: edt("ev:step-signup-paint:volunteer", "Create a Volunteer Signup"), sub: null,
      onClick: function () { volChoose(s, "volunteer"); paint(); } }));
    clear(urlSec);
    if (s.signupMode === "volunteer") add(urlSec, volEditor(s, { setTime: function () { WIZ.i = 2; drawWizard(); } }));
    var leaving = volLeaving(s);
    if (leaving) add(urlSec, h("p", { class: "msg-warn", text: leaving }));
    if (s.signupMode === "open") {
      var u = h("input", { type: "url", value: s.signupUrl, id: "ev-w-url", placeholder: "https://" });
      u.addEventListener("input", function () { s.signupUrl = u.value; });
      /* THE SCHEME GOES ON WHEN THE FIELD IS LEFT, 20 August 2026 — his instruction that a
         link submitted without https:// gets one added "so it stops being on the user". A
         browser bar shows an address without its scheme, so `forms.gle/abc` is the shape
         people paste. It is fixed on the field so the director sees what will be saved. */
      u.addEventListener("blur", function () {
        var f = normWebUrl(u.value);
        if (f.changed && f.url) { u.value = f.url; s.signupUrl = f.url; }
      });
      add(urlSec, section(edt("ev:step-signup-paint:sign-up-link", "Sign-up link"), u, { key: "ev:step-signup-paint:sign-up-link", for: "ev-w-url" }));
    }
  }
  paint();
  return box;
}
/* THE SITE'S ONE ADDRESS RULE, this file's copy. The reasoning is in
   netlify/lib/weburl.mjs; read it before changing this. A scheme the browser would not open
   as a web address is REFUSED and never prefixed — that is the safety argument, and it is
   why this is not a one-line "add https:// if missing". */
function normWebUrl(raw) {
  var t = String(raw == null ? "" : raw).trim();
  if (!t) return { url: "", problem: "", changed: false };
  if (t.charAt(0) === "#" || t.charAt(0) === "/") return { url: "", problem: "not-an-address", changed: false };
  if (/^https?:\/\//i.test(t)) return { url: t, problem: "", changed: false };
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return { url: "", problem: "not-an-address", changed: false };
  if (/^[^\s/@]+\.[a-z]{2,}(?:[:/?#]\S*)?$/i.test(t)) return { url: "https://" + t, problem: "", changed: true };
  return { url: "", problem: "not-an-address", changed: false };
}

function vSignup(s) {
  if (s.signupMode === "volunteer") return vVolunteer(s);
  var leaving = volLeaving(s);
  if (leaving) return leaving;
  if (s.signupMode === "none") { s.signupUrl = ""; s.full = false; return null; }
  var raw = String(s.signupUrl || "").trim();
  if (!raw) return edt("ev:v-signup:unable-to-continue-add-the-sign", "Unable to Continue. Add the sign-up link, or choose No Sign Up.");
  /* THE SCHEME IS ADDED, NOT DEMANDED. A director who pasted the address out of a browser
     bar used to be stopped here and told to retype four characters the site could add. What
     is left to refuse is text that is not an address in any reading. */
  var f = normWebUrl(raw);
  if (!f.url) return edt("ev:v-signup:unable-to-continue-that-does-not", "Unable to Continue. That does not look like a sign-up address.");
  if (f.url.indexOf("https://") !== 0) return edt("ev:v-signup:unable-to-continue-a-sign-up", "Unable to Continue. A sign-up address must begin with https://.");
  s.signupUrl = f.url;
  return null;
}

/* ---- STEP 5 · who is running it. The contact, then the help needed as big
        cards. No sentence explaining what General Help covers — his
        instruction, and rule 0 anyway. ---------------------------------- */
function stepWho(s) {
  var box = h("div", {});
  var c = h("input", { type: "text", value: personName(s.contact) || s.contact, id: "ev-w-contact",
    placeholder: edt("ev:step-who:a-name-or-an-email-address", "A name or an email address") });
  add(box, section(edt("ev:step-who:primary-contact", "Primary contact"), c, { key: "ev:step-who:primary-contact", for: "ev-w-contact" }));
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
    add(chips, bigChoice({ class: "mini newone", glyph: "＋", title: edt("ev:paint-roles:new-event-role", "New event role"),
      onClick: function () {
        newRoleFlow("", function (rec) { s.roles.push(rec.id); paintRoles(); });
      } }));
  }
  paintRoles();
  add(box, section(edt("ev:step-who:event-roles-needed", "Event roles needed"), chips, { key: "ev:step-who:event-roles-needed" }));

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
    if (m.kind === "one") { s.contact = m.p.email; add(note, h("p", { class: "msg-ok", text: edf("ev:step-who-refresh:matched", "Matched {name}.", { name: m.p.name }) })); }
    else if (m.kind === "many") {
      s.contact = c.value;
      add(note, h("p", { class: "msg-error", role: "alert",
        text: edf("ev:step-who-refresh:unable-to-continue-more-than-one", "Unable to Continue. More than one person is called “{value}” — {v}. Use their email address instead.", { value: c.value, v: m.list.map(function (p) { return p.email; }).join(" and ") }) }));
    } else if (m.kind === "none") {
      s.contact = c.value;
      /* WARN AND CARRY ON. Somebody who has given usable information continues. */
      add(note, h("p", { class: "msg-warn", text: edf("ev:step-who-refresh:nobody-on-the-roster-is-called", "Nobody on the roster is called “{value}”. It will show as typed.", { value: c.value }) }));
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
    return edf("ev:v-who:unable-to-continue-more-than-one", "Unable to Continue. More than one person is called “{contact}” — {v}. Use their email address instead.", { contact: s.contact, v: byName.map(function (p) { return p.email; }).join(" and ") });
  }
  return null;
}

/* ---- STEP 6 · what members should know. Two plain fields, and everything
        that makes an event LOOK different folded into one section a
        first-timer can skip entirely. ----------------------------------- */
function stepAbout(s) {
  var box = h("div", {});
  /* WHAT IS IT IS RICH TEXT, 15 September 2026 — his instruction. The field is STORED as HTML
     and drawn with innerHTML on the card, so a plain textarea showed a director their own
     markup: "<p>The weekly group. Two facilitators…</p>", tags and all, in the box they were
     asked to type a sentence into. Seen on screen, not inferred.
     THE EDITOR IS THE SITE'S, NOT A NEW ONE. richText() on the host bridge is the announcement
     pane's toolbar and box, published so this form can compose it — the same Bold, the same
     allow-list, the same sanitizeHTML() on the way in and out. See the note beside it in app.js.
     AND IT FALLS BACK. Without the host — the standalone preview loads this file that way —
     rt is null and the textarea below is exactly what shipped before. */
  var rt = typeof H().richText === "function"
    ? H().richText({ id: "ev-w-desc", value: s.description, max: 4000,
                     label: edt("ev:wiz:what-is-it", "What is it"),
                     onInput: function () { s.description = rt.get(); } })
    : null;
  var d = rt ? rt.node : h("textarea", { id: "ev-w-desc", rows: "3", placeholder: edt("ev:step-about:bring-a-friend-everything-is-provided", "Bring a friend. Everything is provided.") });
  if (!rt) { d.value = s.description; d.addEventListener("input", function () { s.description = d.value; }); }
  var w = h("input", { type: "text", value: s.whoFor, id: "ev-w-who", placeholder: edt("ev:step-about:anyone-on-the-team", "Anyone on the team") });
  w.addEventListener("input", function () { s.whoFor = w.value; });
  /* NO `for` ON A CONTENTEDITABLE. A <label for> points at a form control and a div is not one,
     so the box carries its own aria-label instead and the label above it stays a plain caption.
     Naming it twice would make a screen reader read the field's name twice. */
  add(box, section(edt("ev:step-about:what-is-it", "What is it"), d, rt ? { key: "ev:step-about:what-is-it" } : { key: "ev:step-about:what-is-it", for: "ev-w-desc" }));
  add(box, section(edt("ev:step-about:who-is-it-for", "Who is it for"), w, { key: "ev:step-about:who-is-it-for", for: "ev-w-who" }));

  /* ---- the folded half ---- */
  var inner = h("div", {});

  /* THE HIGHLIGHT FIELD carries the same glow as the primary action, so the
     two read as one family, and the focused state is unmistakable. Below it,
     the badge as it will actually appear. */
  var hl = h("input", { type: "text", value: s.highlight, id: "ev-w-hl", placeholder: edt("ev:step-about:helpers-needed", "Helpers Needed") });
  var hlWrap = h("div", { class: "ev-glowfield" }, hl);
  var hlDemo = h("div", { class: "ev-hl-demo" });
  var hlNote = h("div", {});
  add(inner, section(edt("ev:step-about:highlight-word", "Highlight word"), hlWrap, { key: "ev:step-about:highlight-word", for: "ev-w-hl" }));
  add(inner, hlDemo);
  add(inner, hlNote);

  /* THE ICON GRID SHOWS THE ICONS. His note: "Do not rely on icon names
     alone... Show the icon itself with its label." */
  var icons = h("div", { class: "ev-icons" });
  var STEMS = [["", edt("ev:step-about:pick-one-for-me", "Pick one for me")], ["carillon", edt("ev:step-about:carillon", "Carillon")], ["union", edt("ev:step-about:memorial-union", "Memorial Union")],
    ["sciencehall", edt("ev:step-about:science-hall", "Science Hall")], ["redgym", edt("ev:step-about:red-gym", "Red Gym")], ["capitol", edt("ev:step-about:capitol", "Capitol")],
    ["bascom", edt("ev:step-about:bascom-hall", "Bascom Hall")], ["observatory", edt("ev:step-about:observatory", "Observatory")]];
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
  var iconSec = section(edt("ev:step-about:icon", "Icon"), icons, { key: "ev:step-about:icon" });
  add(inner, iconSec);

  /* NOT A CHECKBOX. A 22px box is a 22px target however big the label beside
     it is, and every other choice in this wizard is a card. */
  var alt = h("input", { type: "text", value: s.imagealt, id: "ev-w-alt", placeholder: edt("ev:step-about:what-is-in-the-picture", "What is in the picture") });
  alt.addEventListener("input", function () { s.imagealt = alt.value; });
  var photoPick = h("div", { class: "ev-choices" });
  function paintPhoto() {
    clear(photoPick);
    add(photoPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !s.photo, glyph: "✎",
      title: edt("ev:paint-photo:use-the-drawing", "Use the drawing"), onClick: function () { s.photo = false; refresh(); } }));
    add(photoPick, bigChoice({ class: cx(ownClass(s.team), "mini"), on: !!s.photo, glyph: "▣",
      title: edt("ev:paint-photo:use-a-photo", "Use a photo"), onClick: function () { s.photo = true; refresh(); } }));
  }
  add(inner, section(edt("ev:step-about:picture-on-the-card", "Picture on the card"), photoPick, { key: "ev:step-about:picture-on-the-card" }));
  var altSec = section(edt("ev:step-about:describe-the-photo", "Describe the photo"), alt, { key: "ev:step-about:describe-the-photo", for: "ev-w-alt" });
  add(inner, altSec);

  /* OPEN, NOT FOLDED — his instruction, 15 September 2026: "make Make it stand out not be
     hidden by default, also give an option to add stand outs in the director controls when
     people go and edit an event". This IS the director control for a stand-out: the pencil on
     the card opens this form, and the highlight box was two clicks inside a closed fold, so a
     director who did not already know the feature existed could not find it. The third
     argument to advanced() has existed since it was written and had no caller. */
  add(box, advanced(edt("ev:step-about:highlight-drawing-photo", "Highlight, drawing, photo"), inner, true, "ev:step-about:highlight-drawing-photo"));
  /* PUBLISH LATER (EV-14, his answer of 7 Oct 2026): a draft members do not see until the day chosen.
     Blank is now. Folded, and open only when a date is already set, because most events publish at once. */
  var pub = h("input", { type: "date", value: s.publishAt || "", id: "ev-w-publish" });
  pub.addEventListener("input", function () { s.publishAt = pub.value; });
  add(box, advanced(edt("ev:step-about:publish-later", "Publish Later"),
    section(edt("ev:step-about:publish-on", "Publish On"), pub, { key: "ev:step-about:publish-on", for: "ev-w-publish" }),
    !!s.publishAt, "ev:step-about:publish-later"));

  function refresh() {
    paintPhoto();
    altSec.hidden = !s.photo;
    /* a photo replaces the drawing; the two never share a card, so hide the
       grid rather than letting somebody set a value that will not be used */
    iconSec.hidden = !!s.photo;
    clear(hlDemo); clear(hlNote);
    var others = S.events.filter(function (e) { return e.highlight && e.id !== s.id; });
    if (s.highlight.trim()) {
      add(hlDemo, h("span", { data: { edit: "ev:step-about-refresh:on-the-card" }, class: "lbl", text: edt("ev:step-about-refresh:on-the-card", "On the card:") }));
      add(hlDemo, h("span", { class: cx("evr-hl", ownClass(s.team)), text: s.highlight.trim() }));
    }
    if (s.highlight.trim() && others.length >= 3) {
      add(hlNote, h("p", { class: "msg-error", role: "alert",
        text: edf("ev:step-about-refresh:unable-to-continue-3-events-already", "Unable to Continue. 3 events already stand out: {v}. Take the highlight off one of them first.", { v: others.slice(0, 3).map(function (e) { return e.name; }).join(", ") }) }));
    }
  }
  hl.addEventListener("input", function () { s.highlight = hl.value; refresh(); });
  refresh();
  return box;
}
function vAbout(s) {
  var pubBad = publishProblem(s);
  if (pubBad) return pubBad;
  if (s.photo && !s.imagealt.trim()) return edt("ev:v-about:unable-to-save-describe-the-photo", "Unable to Save. Describe the photo so it works with a screen reader.");
  var others = S.events.filter(function (e) { return e.highlight && e.id !== s.id; });
  if (s.highlight.trim() && others.length >= 3) {
    return edf("ev:v-about:unable-to-continue-3-events-already", "Unable to Continue. 3 events already stand out: {v}. Take the highlight off one of them first.", { v: others.slice(0, 3).map(function (e) { return e.name; }).join(", ") });
  }
  return null;
}
/* ---- STEP 7 · THE REVIEW SCREEN -----------------------------------------
   It states what the BACKEND will do, not what the person typed. A review
   that only echoes the input is decoration. Warnings sit next to the item they
   concern, and every value is editable from here — clicking a row jumps back
   to the step that owns it.
   ----------------------------------------------------------------------- */
/* C-5 — "SAVE TO", ON THE REVIEW STEP OF AN EDIT whose event belongs to a series: three
   choices, of which the first is what every save did before a series existed. WIZ.scope
   carries the answer to commit(). Nothing here for an event in no series, or for a series
   this page holds only one member of — there is nothing to scope to. */
function seriesScopeRow() {
  var orig = WIZ.orig;
  if (!orig || !orig.series) return null;
  var members = seriesMembers(orig.series);
  if (members.length < 2) return null;
  if (!WIZ.scope) WIZ.scope = "one";
  function choice(value, label) {
    var on = WIZ.scope === value;
    return h("button", { type: "button", "aria-pressed": on ? "true" : "false",
      class: on ? "btn btn-secondary btn-compact" : "btn btn-quiet btn-compact",
      text: label, on: { click: function () { WIZ.scope = value; drawWizard(); } } });
  }
  return h("div", { class: "ev-rrow" },
    h("span", { class: "ev-mark mk-update", data: { edit: "ev:series:mark" }, text: edt("ev:series:mark", "Series") }),
    h("div", { class: "gr" },
      h("p", { class: "t", data: { edit: "ev:series:save-to" }, text: edt("ev:series:save-to", "Save to") }),
      h("p", { class: "s", text: edf("ev:series:ends", "One series of {n} events, ending {date}. Each event keeps its own date.", { n: members.length, date: seriesDayWords(orig.seriesUntil || members[members.length - 1].date) }) })),
    choice("one", edt("ev:series:just-this", "Just this event")),
    choice("following", edt("ev:series:this-and-after", "This event and the ones after it")),
    choice("all", edf("ev:series:all-in-series", "All {n} events in this series", { n: members.length })));
}

function stepReview(s) {
  var box = h("div", {});
  var dates = expand(s);
  var rows = h("div", { class: "ev-review" });

  function rrow(mark, cls, title, sub, warn, jump) {
    var r = h("div", { class: "ev-rrow" },
      h("span", { class: "ev-mark " + cls, text: mark }),
      h("div", { class: "gr" }, h("p", { class: "t", text: title }), sub ? h("p", { class: "s", text: sub }) : null),
      jump != null ? h("button", { data: { edit: "ev:rrow:change" }, class: "btn btn-quiet btn-compact", type: "button", text: edt("ev:rrow:change", "Change"),
        on: { click: function () { WIZ.i = jump; drawWizard(); } } }) : null);
    if (warn) add(r, typeof warn === "string" ? h("p", { class: "msg-warn", text: warn }) : warn);
    return r;
  }

  /* what gets CREATED, one row per record the save will actually write */
  WIZ.newTypes.forEach(function (t) {
    add(rows, rrow(edt("ev:step-review:create", "Create"), "mk-create", edf("ev:step-review:event-type", "Event type “{label}”", { label: t.label }),
      edt("ev:step-review:added-to-the-shared-list-every", "Added to the shared list. Every director can use it from now on."), null, 0));
  });

  if (WIZ.isEdit) {
    var changed = diffAgainst(WIZ.orig, s);
    if (!changed.length) {
      add(rows, rrow(edt("ev:step-review:no-change", "No change"), "mk-nochange", s.name, edt("ev:step-review:nothing-on-this-event-is-different", "Nothing on this event is different."), null, null));
    } else {
      changed.forEach(function (c) {
        add(rows, rrow(edt("ev:step-review:update", "Update"), "mk-update", c.label, c.was + "  →  " + c.now, null, c.step));
      });
    }
    var cfE = conflictsOn(s, s.date);
    if (cfE.length) add(rows, conflictNote(cfE, ""));
    /* C-5 — THE SCOPE OF THIS SAVE, asked here, where the changes are listed, when the
       event belongs to a series. */
    var scopeRow = seriesScopeRow();
    if (scopeRow) add(rows, scopeRow);
  } else {
    dates.forEach(function (d, i) {
      var p = ymd(d);
      var clash = S.events.filter(function (e) { return e.date === d && e.location && e.location === s.location; });
      var cf = conflictsOn(s, d);
      add(rows, rrow(edt("ev:step-review:create", "Create"), "mk-create", s.name + (dates.length > 1 ? " (" + (i + 1) + " of " + dates.length + ")" : ""),
        DOW[dowOf(p)] + " " + p.d + " " + MONTH[p.mo - 1] + " " + p.y +
        (s.allDay ? edt("ev:step-review:all-day", ", all day") : (s.start ? ", " + t12(s.start).h + " " + t12(s.start).ap : "")) +
        (s.location ? " · " + s.location : ""),
        pastDate(d)
          ? edt("ev:step-review:that-date-has-already-passed-it", "That date has already passed. It saves, but it goes straight to Past Events — members will not see it in the list.")
          : cf.length ? conflictNote(cf, "")
          : clash.length ? edf("ev:step-review:is-already-in-that-day-both", "“{name}” is already in {location} that day. Both can go ahead.", { name: clash[0].name, location: s.location }) : null,
        2));
    });
    /* C-5 — A RUN OF DATES IS ONE SERIES, and the Review says so before it is created:
       the dates above are not N separate events that happen to share a name. */
    if (dates.length > 1) {
      add(rows, rrow(edt("ev:series:mark", "Series"), "mk-create",
        edf("ev:series:one-series", "One series of {n} events", { n: dates.length }),
        edf("ev:series:one-series-sub", "Ending {date}. Edit any one of them later and you can apply the change to this one, this one and the ones after it, or all of them.", { date: seriesDayWords(dates[dates.length - 1]) }),
        null, 2));
    }
  }

  /* THE EVENT'S OWN SIGN-UP, on a new event: what it starts with, one copy per date (component: Volunteer) */
  if (!WIZ.isEdit && s.signupMode === "volunteer" && s.volSetup) add(rows, rrow(edt("ev:step-review:create", "Create"), "mk-create",
    edt("ev:vol:mode-volunteer", "Volunteer sign-up on Connect"),
    volCountWords(s.volSetup) + (dates.length > 1 ? edt("ev:vol:review-each", " · each date has its own") : ""), null, 3));
  /* WHEN MEMBERS SEE IT (EV-14) — said only when it is not at once */
  if (!WIZ.isEdit && isScheduled(s)) add(rows, rrow(edt("ev:step-review:set", "Set"), "mk-update", publishesLabel(s), null, null, 5));
  /* what gets LINKED */
  if (s.contact) {
    var known = DEMO.people.filter(function (p) { return p.email === s.contact; })[0];
    add(rows, rrow(known ? edt("ev:step-review:link", "Link") : edt("ev:step-review:keep", "Keep"), known ? "mk-update" : "mk-nochange",
      known ? edf("ev:step-review:primary-contact", "Primary contact: {name}", { name: known.name }) : edf("ev:step-review:primary-contact-typed-as", "Primary contact typed as “{contact}”", { contact: s.contact }),
      known ? known.email : edt("ev:step-review:nobody-on-the-roster-matches-so", "Nobody on the roster matches, so it is stored exactly as typed."),
      null, 4));
  }
  /* what gets NORMALISED — this is the row that makes the screen honest */
  var t = typeOf(s.type), shownTeam = draftTeam(s), inh = typeTeam(t);
  add(rows, rrow(s.teamPicked ? edt("ev:step-review:set", "Set") : edt("ev:step-review:follow", "Follow"), s.teamPicked ? "mk-update" : "mk-nochange",
    edf("ev:step-review:colour", "Colour: {teamLabel}", { teamLabel: teamLabel(shownTeam) }),
    s.teamPicked ? edt("ev:step-review:chosen-on-this-event-stored-on", "Chosen on this event. Stored on the record, so changing the type later will not move it.")
      : inh ? edf("ev:step-review:from-the-event-type-stored-on", "From the event type “{label}”. Stored on the record, so renaming the type later will not recolour this card.", { label: t ? t.label : "" })
      : edf("ev:step-review:has-no-colour-of-its-own", "“{label}” has no colour of its own, so this event will be grey.", { label: t ? t.label : "" }),
    (!s.teamPicked && !inh) ? edt("ev:step-review:give-the-type-a-colour-in", "Give the type a colour in Admin › Events › Event Types, or set one here, and this card will carry it.") : null,
    0));

  add(box, rows);

  /* THE MEMBER PREVIEW. The real card component, rendered from this state —
     not a drawing of one. If the card changes, this changes with it. */
  add(box, h("div", { class: "ev-mp", style: "margin-top:var(--s5)" },
    h("h4", { data: { edit: "ev:step-review:what-a-member-will-see" }, text: edt("ev:step-review:what-a-member-will-see", "What a member will see") }),
    eventCard(volPreviewRecord(s, asRecord(s, dates[0] || s.date)), { flat: true })));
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
/* The client's copy of normaliseSpill's rungs 1 and 3 — an explicit choice, else the
   category — so the tick, the review row and the record that is actually saved cannot
   disagree. Rung 2, "what the record already had", is Object.assign in stateFor(). */
function draftSpill(s) {
  if (s.spillPicked) return !!s.spill;
  /* Rung 3, this half: the CATEGORY'S TEAM, so the tick fills itself in for a category
     called SPILL as readily as for one called Student Supporter Training. draftTeam(s) is
     the same answer the record will be saved with. */
  if (draftTeam(s) === "training") return true;
  return String(s.type || "") === "sstraining";
}
function asRecord(s, date) {
  var rec = {
    status: s.status || "published", type: s.type,
    /* draftTeam() is the client's copy of deriveTeam's first two rungs — an
       explicit choice, then the type — so the review row, the member preview
       and the record that is actually saved cannot disagree. */
    name: s.name || edt("ev:as-record:untitled-event", "Untitled event"), team: draftTeam(s), spill: draftSpill(s),
    date: date || s.date || todayYMD(), endDate: date || s.endDate || s.date || todayYMD(),
    start: s.allDay ? "" : s.start, end: s.allDay ? "" : s.end,
    location: s.location, description: s.description,
    signupUrl: s.signupMode === "none" || s.signupMode === "volunteer" ? "" : s.signupUrl,
    full: s.signupMode === "full", highlight: s.highlight,
    tags: s.roles.slice(), whoFor: s.whoFor, contact: s.contact,
    icon: s.icon, imagealt: s.imagealt, publishAt: String(s.publishAt || "")
  };
  /* ONLY AN EXISTING EVENT CARRIES EITHER. A new one has no id for the server to
     match and no rev to check against. */
  if (s.id) { rec.id = s.id; if (s.rev) rec.rev = s.rev; }
  /* C-5 — THE SERIES PAIR, when this event is in one. commit() has already minted it for
     a new repeating run; an existing member's state carries its stored pair. The server
     takes the pair only off a brand-new record and keeps an existing event's own, so
     sending it either way can neither create membership nor move it. */
  if (s.series) { rec.series = s.series; if (s.seriesUntil) rec.seriesUntil = s.seriesUntil; }
  return rec;
}

function diffAgainst(orig, s) {
  var now = asRecord(s, s.date), out = [];
  var fields = [
    ["type", edt("ev:diff-against:event-type", "Event type"), 0, function (v) { return typeLabel(v); }],
    ["name", edt("ev:diff-against:name", "Name"), 1, null], ["location", edt("ev:diff-against:where", "Where"), 1, null],
    ["date", edt("ev:diff-against:date", "Date"), 2, null], ["start", edt("ev:diff-against:starts", "Starts"), 2, null], ["end", edt("ev:diff-against:ends", "Ends"), 2, null],
    ["signupUrl", edt("ev:diff-against:sign-up-link", "Sign-up link"), 3, null], ["full", edt("ev:diff-against:sign-ups-full", "Sign-ups full"), 3, function (v) { return v ? edt("ev:diff-against:yes", "Yes") : "No"; }],
    ["contact", edt("ev:diff-against:primary-contact", "Primary contact"), 4, function (v) { return personName(v) || v || edt("ev:diff-against:none", "None"); }],
    ["whoFor", edt("ev:diff-against:recommended-for", "Recommended for"), 5, null], ["description", edt("ev:diff-against:description", "Description"), 5, null],
    ["highlight", edt("ev:diff-against:highlight", "Highlight"), 5, null], ["icon", edt("ev:diff-against:icon", "Icon"), 5, null],
    ["publishAt", edt("ev:diff-against:publish-on", "Publish On"), 5, function (v) { return v || edt("ev:diff-against:now", "Now"); }],
    /* THE COLOUR IS A FIELD NOW, so a change to it is reported like any other.
       It was invisible in this list, which is half of why "the edit wizard is
       missing the colour field" was true even before you looked for a control. */
    ["team", edt("ev:diff-against:owning-area", "Owning area"), 0, function (v) { return teamLabel(v || "other"); }]
  ];
  fields.forEach(function (f) {
    var a = orig[f[0]], b = now[f[0]];
    if (String(a || "") === String(b || "")) return;
    var fmt = f[3] || function (v) { return String(v || "—"); };
    out.push({ label: f[1], was: fmt(a) || "—", now: fmt(b) || "—", step: f[2] });
  });
  var wasR = (orig.tags || []).slice().sort().join(","), nowR = now.tags.slice().sort().join(",");
  if (wasR !== nowR) out.push({ label: edt("ev:diff-against:help-needed", "Help needed"), step: 4,
    was: (orig.tags || []).map(roleLabel).join(", ") || edt("ev:diff-against:none", "None"),
    now: now.tags.map(roleLabel).join(", ") || edt("ev:diff-against:none", "None") });
  volDiff(orig, s).forEach(function (r) { out.push(r); });
  return out;
}

/* C-5 — SAVING AN EDIT ACROSS A SERIES. The Review step's scope choice is WIZ.scope:
   "one" (the default, and what every save did before this), "following" or "all". Only
   the fields the editor actually changed travel, and a DATE NEVER TRAVELS — each event
   keeps its own day, so a scoped save cannot collapse a run onto one date; moving a
   whole series to new dates is a different job and is not in this build. Start and end
   times DO travel, guarded per event by the server's own volunteer rules: a save whose
   new times would move an event's signed-up volunteers is refused, that event is left
   exactly as it was, and it is named in the result rather than silently skipped. */
var SERIES_PROP_FIELDS = ["type", "name", "team", "spill", "start", "end", "location",
  "description", "signupUrl", "full", "highlight", "tags", "duties", "whoFor", "contact",
  "icon", "imagealt", "publishAt", "scope"];
function seriesScope() { return (WIZ && WIZ.scope) || "one"; }
/* The OTHER members a scoped save reaches: this one and the ones after it, or all. */
function seriesScopeTargets(scope) {
  var orig = WIZ && WIZ.orig;
  if (!orig || !orig.series || scope === "one") return [];
  return seriesMembers(orig.series).filter(function (e) {
    if (e.id === orig.id) return false;
    return scope === "all" || String(e.date) >= String(orig.date);
  });
}
/* What the editor changed, over the fields a series save may carry — asRecord's record
   against the record the editor opened, so the comparison is between the two shapes the
   server will actually store. */
function seriesChanges(s) {
  var now = asRecord(s, s.date), orig = WIZ.orig || {}, out = {};
  SERIES_PROP_FIELDS.forEach(function (f) {
    var a = orig[f], b = now[f];
    var same = (Array.isArray(a) || Array.isArray(b))
      ? JSON.stringify(a || []) === JSON.stringify(b || [])
      : String(a == null ? "" : a) === String(b == null ? "" : b);
    if (!same) out[f] = b;
  });
  return out;
}
/* One save per target, in date order, each against the rev the page loaded, carrying
   only the changes over the target's own record. Answers what saved and what was
   refused, with the server's own reason for each refusal. */
function seriesPropagate(s, scope) {
  var changes = seriesChanges(s);
  var targets = Object.keys(changes).length ? seriesScopeTargets(scope) : [];
  var saved = [], refused = [];
  return targets.reduce(function (chain, t) {
    return chain.then(function () {
      var rec = Object.assign({}, t, changes);
      return api("adminSaveEvent", { event: rec, baseRev: t.rev || "" }).then(function (r) {
        if (r && r.ok) saved.push(t.date);
        else refused.push({ date: t.date, error: (r && r.error) || "" });
      }, function () { refused.push({ date: t.date, error: "" }); });
    });
  }, Promise.resolve()).then(function () { return { saved: saved, refused: refused }; });
}
/* The result of a scoped save, said once: how many events in the series now carry the
   change, and the dates that do not, with the first reason given. `mine` is how many
   saves the caller itself made (the edited event). */
function seriesResultToast(mine, res) {
  var total = mine + res.saved.length + res.refused.length;
  if (!res.refused.length) {
    toast(edf("ev:series:saved-to", "Saved to {n} events in this series.", { n: total }));
    return;
  }
  toast(edf("ev:series:saved-part", "Saved {saved} of {total} events in this series. Not saved: {dates}. {reason}",
    { saved: mine + res.saved.length, total: total,
      dates: res.refused.map(function (x) { return seriesDayWords(x.date); }).join(", "),
      reason: res.refused[0].error || edt("ev:series:try-again", "Try again.") }));
}
/* C-5 — HIDE OR SHOW ACROSS A SERIES, from Manage Events' ⋯ menu: one narrow action per
   event (the same pair WRITE.setHidden calls — there is no series write), in date order,
   then one reload and one result. Only events not already in the state asked for are
   sent or counted, so the number said is the number that changed. */
function seriesSetHidden(e, scope) {
  var hide = e.status !== "withdrawn";
  var targets = seriesMembers(e.series).filter(function (m) {
    if (scope !== "all" && String(m.date) < String(e.date)) return false;
    return hide ? m.status !== "withdrawn" : m.status === "withdrawn";
  });
  DLG.close();
  var done = 0, savedDates = [], refused = [];
  targets.reduce(function (chain, m) {
    return chain.then(function () {
      var call = hide ? api("adminHideEvent", { id: m.id })
                      : api("adminWithdrawEvent", { id: m.id, restore: true });
      return call.then(function (r) {
        if (r && r.ok) { done++; savedDates.push(m.date); }
        else refused.push({ date: m.date, error: (r && r.error) || "" });
      }, function () { refused.push({ date: m.date, error: "" }); });
    });
  }, Promise.resolve()).then(function () {
    /* WF265-11 — A PARTIAL RUN SAYS SO, in seriesResultToast's shape: the count that
       landed, the dates that did not, and the first reason. A clean run keeps the
       plain count it always said. */
    if (!refused.length) {
      toast(hide ? edf("ev:series:hidden-n", "{n} events hidden.", { n: done })
                 : edf("ev:series:shown-n", "{n} events shown.", { n: done }));
    } else if (hide) {
      toast(edf("ev:series:hidden-part", "Hidden {done} of {total} events in this series. Not hidden: {dates}. {reason}",
        { done: done, total: targets.length,
          dates: refused.map(function (x) { return seriesDayWords(x.date); }).join(", "),
          reason: refused[0].error || edt("ev:series:try-again", "Try again.") }));
    } else {
      toast(edf("ev:series:shown-part", "Shown {done} of {total} events in this series. Not shown: {dates}. {reason}",
        { done: done, total: targets.length,
          dates: refused.map(function (x) { return seriesDayWords(x.date); }).join(", "),
          reason: refused[0].error || edt("ev:series:try-again", "Try again.") }));
    }
    reload();
  });
}

/* The plain save path with a scope on it: the edited event first, on its own rev, and
   only when it saves do the others follow — propagating a change the editor's own event
   refused would put the series in a state nobody chose. */
function seriesSaveEdit(s, scope) {
  var rec = asRecord(s, s.date);
  /* Behind the answer, like commit() below (recommendation 2): the dialog stays
     open and busy until the edited event itself has saved; only then does the
     series follow and the dialog close. */
  volBusy(true);
  api("adminSaveEvent", { event: rec, baseRev: rec.rev || "" }).then(function (r) {
    if (!said(r)) { volBusy(false); return; }
    DLG.close();
    seriesPropagate(s, scope).then(function (res) { seriesResultToast(1, res); reload(); });
  });
  render();
}

function commit() {
  var s = WIZ.st, dates = expand(s);
  /* C-5 — A REPEATING RUN IS ONE SERIES: two or more dates mint one series id here and
     take the last date as the series' end, stamped on the state so asRecord puts the
     pair on every record this commit creates, through either save path below. A single
     date is not a series and is stamped with nothing. */
  if (!WIZ.isEdit && dates.length > 1) { s.series = mintSeriesId(); s.seriesUntil = dates[dates.length - 1]; }
  /* AN EVENT WHOSE SIGN-UP IS ITS OWN saves through volCommit(), which waits for the answer (component: Volunteer) */
  var vol = volPayload(s, WIZ);
  if (vol || (WIZ.isEdit && WIZ.orig && WIZ.orig.vol)) { volCommit(s, dates, vol); return; }
  /* SUCCESS IS SAID ONLY AFTER THE SERVER ANSWERS (responsiveness audit,
     recommendation 2, 16 November 2026) — the volCommit path above is the
     pattern: the dialog's buttons busy (volBusy), the wizard stays open, and the
     toast, the close and the repaint all wait for the save's own promise. A
     refusal is said() by the adapter and the wizard stays open on what was typed. */
  if (WIZ.isEdit) {
    if (seriesScope() !== "one" && WIZ.orig && WIZ.orig.series) { seriesSaveEdit(s, seriesScope()); return; }
    volBusy(true);
    WRITE.saveEvent(asRecord(s, s.date)).then(function (ok) {
      if (ok) { toast(edt("ev:toast:saved", "Saved.")); DLG.close(); render(); }
      else volBusy(false);
    });
  } else {
    /* NO ID. See asRecord above — the server mints it, and sending one it has
       never seen is refused as "somebody took it down while you had it open". */
    volBusy(true);
    WRITE.createEvents(dates.map(function (d) { return asRecord(s, d); }), WIZ.reqKey).then(function (res) {
      var ok = !!(res && res.ok);
      if (ok) {
        toast(dates.length > 1 ? edf("ev:commit:events-created", "{datesCount} events created.", { datesCount: dates.length }) : edt("ev:commit:event-created", "Event created."));
        DLG.close();
        render();
      } else {
        /* WF265-10 — the run's tally, once, naming the dates still to create. */
        if (dates.length > 1 && res && res.refused) {
          toast(edf("ev:commit:events-part", "Created {made} of {total} events. Not created: {dates}. {reason}",
            { made: res.created.length, total: dates.length,
              dates: res.refused.map(function (x) { return seriesDayWords(x.date); }).join(", "),
              reason: res.refused[0].error || edt("ev:series:try-again", "Try again.") }));
        }
        volBusy(false);
      }
    });
  }
}

/* ---- the full form, reachable from every step, keeping everything typed -- */
function openFullForm(s) {
  if (WIZ) WIZ.fromFull = true;
  var box = h("div", {});
  add(box, h("p", { data: { edit: "ev:open-full-form:everything-you-have-already-entered-is" }, class: "msg-ok", text: edt("ev:open-full-form:everything-you-have-already-entered-is", "Everything you have already entered is here.") }));
  var ctx = volContextBar();
  if (ctx) add(box, ctx);
  var find = h("input", { type: "text", placeholder: edt("ev:open-full-form:find-a-setting", "Find a setting"), "aria-label": edt("ev:open-full-form:find-a-setting", "Find a setting") });
  add(box, find);
  var rowsWrap = h("div", { style: "margin-top:14px" });
  add(box, rowsWrap);

  var defs = [
    /* NOTHING CHOSEN LOOKS LIKE NOTHING CHOSEN. Admin › Events opens this form with no type, and the list showed its
       first type as if chosen while the event held none — Save then said "Choose an event type" over a list that
       looked chosen, and choosing the shown type changed nothing (SIGNIN-PARITY, measured 25 Oct 2026). */
    [edt("ev:open-full-form:event-type", "Event type"), function () { var sel = h("select", {});
      if (!s.type) add(sel, h("option", { value: "", selected: "", disabled: "", data: { edit: "ev:open-full-form:choose-an-event-type" }, text: edt("ev:open-full-form:choose-an-event-type", "Choose an event type") }));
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
    [edt("ev:open-full-form:owning-area", "Owning Area"), function () {
      var wrap = h("div", { style: "display:flex;flex-direction:column;gap:4px" });
      var sel = h("select", { data: { huesel: "1" } });
      add(sel, h("option", { data: { edit: "ev:open-full-form:follow-the-event-type" }, value: "", selected: s.teamPicked ? null : "", text: edt("ev:open-full-form:follow-the-event-type", "Follow the event type") }));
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
    [edt("ev:open-full-form:name", "Name"), txt("name")],
    /* SAVED ROOMS (EV-14): the same field, suggesting the saved rooms as it is typed into */
    [edt("ev:open-full-form:where", "Where"), function () {
      var i = txt("location")(), dl = h("datalist", { id: "ev-room-list-full" });
      (S.rooms || []).forEach(function (r) { add(dl, h("option", { value: r })); });
      i.setAttribute("list", "ev-room-list-full");
      return h("div", {}, i, dl);
    }],
    [edt("ev:open-full-form:date", "Date"), txt("date", "date")], [edt("ev:open-full-form:starts", "Starts"), txt("start", "time")], [edt("ev:open-full-form:ends", "Ends"), txt("end", "time")],
    /* SIGN-UPS WAS A DEAD END HERE, found by running the generated file rather
       than by reading it: the long form carried the LINK but not the two-way
       choice, and vSignup() refuses a blank link with "Add the sign-up link, or
       choose No sign-up needed" — naming a control this screen did not have. A
       director who wanted an event with no sign-up could not save one from the
       full form at all. Same two choices as the wizard's step 4, same stored
       shape: "none" clears signupUrl and nothing else is stored. */
    [edt("ev:open-full-form:sign-ups", "Sign-ups"), function () {
      var sel = h("select", { data: { signsel: "1" } });
      var modes = [["open", edt("ev:open-full-form:sign-up-required", "Sign Up Required")], ["none", edt("ev:open-full-form:no-sign-up", "No Sign Up")]];
      /* the third choice, as in the wizard's step (component: Volunteer) */
      if (VH()) modes.push(["volunteer", edt("ev:open-full-form:volunteer", "Create a Volunteer Signup")]);
      modes.forEach(function (o) {
        add(sel, h("option", { value: o[0], selected: s.signupMode === o[0] ? "" : null, text: o[1] }));
      });
      sel.addEventListener("change", function () { volChoose(s, sel.value); syncSignup(); });
      return sel; }],
    [edt("ev:open-full-form:sign-up-link", "Sign-up link"), txt("signupUrl", "url")],
    [edt("ev:open-full-form:primary-contact", "Primary contact"), txt("contact")], [edt("ev:open-full-form:recommended-for", "Recommended for"), txt("whoFor")],
    /* THE SAME EDITOR AS THE GUIDED STEP'S, 15 September 2026. This row was `txt("description")`
       — a one-line <input> over a field that holds paragraphs of HTML — so the full form was the
       worse of the two places to meet the markup. Same fallback: no host, no editor, the input
       it always had. */
    [edt("ev:open-full-form:description", "Description"), function () {
      if (typeof H().richText !== "function") return txt("description")();
      var rt = H().richText({ value: s.description, max: 4000,
                              label: edt("ev:form:description", "Description"),
                              onInput: function () { s.description = rt.get(); } });
      return rt.node;
    }],
    [edt("ev:open-full-form:highlight-word", "Highlight word"), txt("highlight")],
    /* PUBLISH LATER (EV-14) — the same field as the guided step's, blank for now */
    [edt("ev:open-full-form:publish-on", "Publish On"), txt("publishAt", "date")]
  ];
  /* THE LINK ROW FOLLOWS THE CHOICE. Leaving an enabled, empty URL box under
     "No Sign Up" is the same dead interaction the event sheet had. */
  function syncSignup() {
    var r = null;
    rowsWrap.querySelectorAll(".frow").forEach(function (x) {
      /* matched through the label's own key, so a director's rewording of the label cannot unhook it */
      if (x.querySelector("label").textContent.trim() === edt("ev:open-full-form:sign-up-link", "Sign-up link")) r = x;
    });
    volSyncFull();
    if (!r) return;
    var i = r.querySelector("input");
    var off = s.signupMode === "none" || s.signupMode === "volunteer";
    if (off) { s.signupUrl = ""; i.value = ""; }
    i.disabled = off;
    r.style.opacity = off ? ".45" : "1";
  }
  function hueNote() {
    var t = typeOf(s.type);
    if (s.teamPicked) return edf("ev:hue-note:this-event-colour", "This event: {teamLabel} · colour {colourLabel}", { teamLabel: teamLabel(s.team), colourLabel: colourLabel(s.team) });
    /* no type yet, so no type to name: the note read "“” has no owning area" */
    if (!t) return "";
    var inh = typeTeam(t);
    return inh ? edf("ev:hue-note:this-event-colour-from", "This event: {teamLabel} · colour {colourLabel}, from “{label}”", { teamLabel: teamLabel(inh), colourLabel: colourLabel(inh), label: t ? t.label : "" })
               : edf("ev:hue-note:has-no-owning-area-this-event", "“{label}” has no owning area — this event will be grey.", { label: t ? t.label : "" });
  }
  function txt(key, type) { return function () {
    var i = h("input", { type: type || "text", value: s[key] || "" });
    i.addEventListener("input", function () { s[key] = i.value; });
    return i; }; }
  /* THE VOLUNTEER EDITOR, under the rows while the third choice is chosen, and the warning for leaving it with people
     signed up. A change to the date or the times redraws its clock times (component: Volunteer). */
  var volWrap = h("div", { class: "vol-full" });
  add(box, volWrap);
  function volSyncFull() {
    clear(volWrap);
    if (s.signupMode === "volunteer") {
      add(volWrap, h("h3", { class: "wiz-lab", data: { edit: "ev:vol:head" }, text: edt("ev:vol:head", "Volunteer Sign-Up") }));
      add(volWrap, volEditor(s, { setTime: function () {
        var t = rowsWrap.querySelector("input[type=time]");
        if (t) { t.scrollIntoView({ block: "center" }); t.focus(); }
      } }));
    }
    var leaving = volLeaving(s);
    if (leaving) add(volWrap, h("p", { class: "msg-warn", text: leaving }));
  }
  rowsWrap.addEventListener("change", function () {
    var ed = volWrap.querySelector(".vol-ed");
    if (ed && ed.volRefresh) ed.volRefresh();
  });
  defs.forEach(function (d) { add(rowsWrap, frow(d[0], d[1]())); });
  syncSignup();
  /* SCHEDULING CONFLICT (EV-14), under the form, redrawn as the date and the times are typed. */
  var clashBox = h("div", {});
  add(box, clashBox);
  function paintClash() { clear(clashBox); var n = conflictNote(conflictsOn(s, s.date), ""); if (n) add(clashBox, n); }
  rowsWrap.addEventListener("input", paintClash);
  paintClash();

  /* A find-a-setting box above any form with more than about ten fields.
     Typing DIMS every row that does not match. */
  find.addEventListener("input", function () {
    var v = find.value.trim().toLowerCase();
    rowsWrap.querySelectorAll(".frow").forEach(function (r) {
      var hit = !v || r.querySelector("label").textContent.toLowerCase().indexOf(v) >= 0;
      r.style.opacity = hit ? "1" : ".25";
    });
  });

  var save = h("button", { data: { edit: "ev:open-full-form:save" }, class: "btn btn-primary", type: "button", text: edt("ev:open-full-form:save", "Save"), on: { click: function () {
    /* THE SAME CHECKS, IN THE SAME ORDER, AS THE WIZARD'S STEPS. vStand() was
       deleted when "standing out" was folded into the Details step — its two
       rules live in vAbout() now — and this line still called it, so Save
       threw. Found by the static pass over the generated port file, not by
       looking. Keep this list in step with STEPS or the two halves diverge. */
    var bad = vType(s) || vWhat(s) || vWhen(s) || vSignup(s) || vWho(s) || vAbout(s);
    var old = box.querySelector(".msg-error"); if (old) old.remove();
    /* THE SAME SENTENCES. The wizard blocks Next; the form blocks Save. The
       check is written once and both call it. */
    if (bad) { var err = h("p", { class: "msg-error", role: "alert", text: bad }); box.appendChild(err);
      err.scrollIntoView({ block: "center" }); err.tabIndex = -1; err.focus({ preventScroll: true }); return; }
    commit();
  } } });
  var backToWiz = h("button", { data: { edit: "ev:open-full-form:back-to-the-guided-steps" }, class: "btn btn-quiet", type: "button", text: edt("ev:open-full-form:back-to-the-guided-steps", "Back To The Guided Steps"),
    on: { click: function () { DLG.close(); drawWizard(); } } });
  dialog(s.id ? edf("ev:open-full-form:edit", "Edit {name}", { name: s.name || "event" }) : edt("ev:open-full-form:add-an-event-full-form", "Add an event — full form"), box, [save], backToWiz, { wide: true, roomy: true, guard: wizDraftDirty });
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
/* PSG-4 - THE PEER SUPPORT GROUPS' OWN SCREEN, in the events admin group beside
   Weekly Meetings. One section per group: the lead and the Wellness & Support
   Contact (a director's choice where one is set, the worked-out name otherwise),
   the meeting's time and place, a note, and whether the group is hidden. The
   names, the note and the hidden flag are one row in the Wellness & Support
   area's record and are written through the host's psgSaveAdmin, which merges
   one field at a time and reports what the store kept; the screen repaints from
   a fresh read after every save, never from the patch it sent. The meeting's
   time and place are the weekly meeting's own fields, edited in the same pop-up
   editor Weekly Meetings opens (editWeekly) - one editor for one record,
   reached from two panes. A group whose slot matches no weekly meeting shows
   the roster's own day and time and the programme's place, and offers no
   meeting editor: there is no meeting record to save to. Editing controls are
   drawn only when the host says this reader may touch the Wellness & Support
   area (psgAdminData's canEdit); the values stand either way. */
function psgAdminBlock() {
  var box = h("div", { class: "psg-adm" });
  var find = h("input", { type: "search", class: "psg-adm-find",
    "aria-label": edt("ev:psg-admin:find", "Find a Setting"),
    placeholder: edt("ev:psg-admin:find", "Find a Setting") });
  var listBox = h("div", {});
  /* A form this long has a find-a-setting box: typing takes the emphasis off every
     field that does not match, the resources editor's pattern. Every field row
     carries its label as text, so every field on this screen is reachable by it. */
  find.addEventListener("input", function () {
    var want = String(find.value || "").trim().toLowerCase();
    listBox.querySelectorAll(".psg-adm-field").forEach(function (el) {
      el.classList.toggle("frow-dim", !!want && String(el.textContent || "").toLowerCase().indexOf(want) === -1);
    });
  });
  add(box, h("div", { class: "adm-bar" }, find), listBox);
  var wizSlot = h("span", {});
  add(box, h("div", { class: "toolbar", role: "toolbar",
      "aria-label": edt("ev:psg-admin:toolbar", "Peer Support Groups toolbar") },
    h("span", { class: "spacer" }), wizSlot));
  var data = null;
  function load() {
    clear(listBox);
    add(listBox, C().skeleton({ kind: "line", lines: 4 }));
    if (!H().psgAdminData) { fail(); return; }
    H().psgAdminData().then(function (d) {
      if (!d || !d.groups) { fail(); return; }
      data = d; paint();
    }, fail);
  }
  function fail() {
    clear(listBox);
    add(listBox, C().errorState({
      title: edt("ev:psg-admin:failed", "Unable to Load Peer Support Groups"),
      body: edt("ev:psg-admin:failed-body", "Try again."),
      retryLabel: edt("ev:psg-admin:retry", "Try Again"),
      onRetry: load
    }));
  }
  function paint() {
    clear(listBox);
    if (!data.groups.length) {
      add(listBox, h("p", { class: "adm-empty", data: { edit: "ev:psg-admin:none" },
        text: edt("ev:psg-admin:none", "No Peer Support Groups Are Set Up Yet.") }));
      return;
    }
    data.groups.forEach(function (g) { add(listBox, groupSection(g)); });
    if (data.canEdit && C().sparkleButton && !wizSlot.firstChild) {
      add(wizSlot, C().sparkleButton({
        label: edt("ev:psg-wiz:spark", "Set up a peer support group step by step"),
        onClick: function (ev) { psgWizard(data, load, ev && ev.currentTarget); }
      }));
    }
  }
  function labelSpan(key, text) {
    return h("span", { class: "psg-adm-k", data: { edit: key }, text: text });
  }
  function pencil(label, onClick) {
    return h("button", { type: "button", class: "btn btn-icon btn-pencil",
      "aria-label": edt("ev:psg-admin:edit", "Edit") + " " + label, on: { click: onClick } },
      h("span", { svgIcon: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-pencil"/></svg>' }));
  }
  /* One row per field: the label column fixed, the value, and the round pencil.
     editor, when given, is called with the row and swaps its value cell for the
     field's controls; a null editor draws no pencil at all. */
  function field(key, label, valueText, editor) {
    var row = h("div", { class: "psg-adm-field" });
    add(row, labelSpan(key, label), h("span", { class: "psg-adm-v", text: valueText }));
    if (editor && data.canEdit) add(row, pencil(label, function () { editor(row, key, label); }));
    return row;
  }
  function swapToEditor(row, key, label, controls) {
    clear(row);
    add(row, labelSpan(key, label), h("span", { class: "psg-adm-v" }, controls));
  }
  function personEditor(g, which, key, label) {
    return function (row) {
      var sel = h("select", { class: "psg-adm-sel", "aria-label": label },
        h("option", { value: "" }, edt("ev:psg-admin:worked-out", "Worked-Out Name")));
      g.facilitators.forEach(function (q) { add(sel, h("option", { value: q.email }, q.name)); });
      sel.value = which === "lead" ? g.leadSet : g.contactSet;
      var save = h("button", { type: "button", class: "btn btn-primary btn-compact",
        text: edt("ev:psg-admin:save", "Save"),
        on: { click: function () {
          var patch = {}; patch[which] = sel.value;
          H().psgSaveAdmin(g.slot, patch, function () { load(); });
        } } });
      var cancel = h("button", { type: "button", class: "btn btn-secondary btn-compact",
        text: edt("ev:psg-admin:cancel", "Cancel"), on: { click: load } });
      swapToEditor(row, key, label, [sel, " ", save, " ", cancel]);
    };
  }
  function noteEditor(g, key, label) {
    return function (row) {
      var input = h("input", { type: "text", class: "psg-adm-note", "aria-label": label, value: g.note });
      var save = h("button", { type: "button", class: "btn btn-primary btn-compact",
        text: edt("ev:psg-admin:save", "Save"),
        on: { click: function () {
          H().psgSaveAdmin(g.slot, { note: input.value }, function () { load(); });
        } } });
      var cancel = h("button", { type: "button", class: "btn btn-secondary btn-compact",
        text: edt("ev:psg-admin:cancel", "Cancel"), on: { click: load } });
      swapToEditor(row, key, label, [input, " ", save, " ", cancel]);
    };
  }
  function groupSection(g) {
    var sec = h("section", { class: "psg-adm-group" });
    add(sec, h("div", { class: "psg-adm-ghead" },
      h("h3", { class: "psg-adm-gname", text: g.label }),
      g.hidden ? h("span", { class: "psg-adm-tag", data: { edit: "ev:psg-admin:hidden" },
        text: edt("ev:psg-admin:hidden", "Hidden") }) : null));
    var w = (S.weekly || []).filter(function (x) { return x.kind === "psg" && wkSlotKey(x) === g.key; })[0] || null;
    var a = w ? t12(w.start) : null, b = w ? t12(w.end) : null;
    var whenText = w
      ? edf("ev:wk:when", "{day}s, {from} to {to}", { day: w.day, from: a ? a.h + " " + a.ap : "", to: b ? b.h + " " + b.ap : "" })
      : g.label;
    var openMeeting = w ? function () { editWeekly(w); } : null;
    add(sec,
      field("ev:psg-admin:lead", edt("ev:psg-admin:lead", "Lead"),
        g.lead ? g.lead.name : edt("ev:psg-admin:not-set", "Not Set"),
        personEditor(g, "lead", "ev:psg-admin:lead", edt("ev:psg-admin:lead", "Lead"))),
      field("ev:psg-admin:wscontact", edt("ev:psg-admin:wscontact", "Wellness & Support Contact"),
        g.contact ? g.contact.name : edt("ev:psg-admin:not-set", "Not Set"),
        personEditor(g, "contact", "ev:psg-admin:wscontact", edt("ev:psg-admin:wscontact", "Wellness & Support Contact"))),
      field("ev:psg-admin:time", edt("ev:psg-admin:time", "Meeting Time"), whenText,
        openMeeting ? function () { openMeeting(); } : null),
      field("ev:psg-admin:place", edt("ev:psg-admin:place", "Place"),
        w ? (w.where || "") : data.place,
        openMeeting ? function () { openMeeting(); } : null),
      field("ev:psg-admin:note", edt("ev:psg-admin:note", "Note"),
        g.note || edt("ev:psg-admin:no-note", "No Note"),
        noteEditor(g, "ev:psg-admin:note", edt("ev:psg-admin:note", "Note"))));
    var hideRow = h("div", { class: "psg-adm-field" });
    add(hideRow, labelSpan("ev:psg-admin:hidden-k", edt("ev:psg-admin:hidden-k", "Hidden")),
      h("span", { class: "psg-adm-v", text: g.hidden
        ? edt("ev:psg-admin:is-hidden", "Hidden")
        : edt("ev:psg-admin:is-shown", "Shown") }));
    if (data.canEdit) {
      add(hideRow, h("button", { type: "button", class: "btn btn-secondary btn-compact",
        text: g.hidden ? edt("ev:psg-admin:restore", "Restore Group") : edt("ev:psg-admin:hide", "Hide Group"),
        on: { click: function () {
          H().psgSaveAdmin(g.slot, { hidden: !g.hidden }, function () { load(); });
        } } }));
    }
    add(sec, hideRow);
    return sec;
  }
  load();
  return box;
}


/* PSG-5 - THE WIZARD OVER THE PEER SUPPORT GROUPS SCREEN, on the shared component
   (BSI.components.wizard), as WIZ-1's rules settle: the sparkle in the screen's bottom
   toolbar and nowhere else, one question per step, every field the screen has (group,
   lead, Wellness & Support contact, meeting time and place, note, and shown or hidden),
   nothing written until Apply, and the writes themselves the screen's own - psgSaveAdmin
   for the group's row and WRITE.saveWeekly for the meeting's - so the wizard and the
   screen store the same record for the same answers. "Use the full form" keeps what was
   entered: the answers are held, unapplied, and reopening the wizard in this page visit
   starts from them when the group's stored values still match what they were taken from. */
function psgWizard(data, reloadPane, from) {
  var groups = data.groups || [];
  var state = { slot: "", lead: "", contact: "", day: "", start: "", end: "", where: "",
    note: "", hidden: false, hasWeekly: false };
  function group() {
    return groups.filter(function (g) { return g.slot === state.slot; })[0] || null;
  }
  function weeklyOf(g) {
    if (!g) return null;
    return (S.weekly || []).filter(function (x) {
      return x.kind === "psg" && wkSlotKey(x) === g.key;
    })[0] || null;
  }
  function fingerprint(g) {
    var w = weeklyOf(g);
    return JSON.stringify([g.leadSet, g.contactSet, g.note, !!g.hidden,
      w ? [w.day, w.start, w.end, w.where || ""] : null]);
  }
  function fill(g) {
    var w = weeklyOf(g);
    state.slot = g.slot;
    state.lead = g.leadSet; state.contact = g.contactSet;
    state.note = g.note; state.hidden = !!g.hidden;
    state.hasWeekly = !!w;
    state.day = w ? w.day : ""; state.start = w ? w.start : "";
    state.end = w ? w.end : ""; state.where = w ? (w.where || "") : "";
  }
  var kept = psgWizard._keep;
  if (kept) {
    var kg = groups.filter(function (g) { return g.slot === kept.state.slot; })[0] || null;
    if (kg && fingerprint(kg) === kept.fp) {
      Object.keys(state).forEach(function (k) { state[k] = kept.state[k]; });
    }
    psgWizard._keep = null;
  }
  function needGroup() {
    return state.slot ? null : edt("ev:psg-wiz:need-group", "Choose a group.");
  }
  function chooseFirst() {
    return h("p", { class: "muted", text: edt("ev:psg-wiz:choose-first", "Choose a group first.") });
  }
  function personName(email) {
    var g = group(); if (!g) return "";
    var p = g.facilitators.filter(function (q) { return q.email === email; })[0];
    return p ? p.name : "";
  }
  function personStep(which, q) {
    return {
      tab: which === "lead" ? edt("ev:psg-admin:lead", "Lead")
                            : edt("ev:psg-admin:wscontact", "Wellness & Support Contact"),
      q: q,
      render: function () {
        var g = group();
        if (!g) return chooseFirst();
        var sel = h("select", { class: "psg-adm-sel", "aria-label": q },
          h("option", { value: "" }, edt("ev:psg-admin:worked-out", "Worked-Out Name")));
        g.facilitators.forEach(function (p) { add(sel, h("option", { value: p.email }, p.name)); });
        sel.value = state[which];
        sel.addEventListener("change", function () { state[which] = sel.value; });
        return sel;
      },
      validate: needGroup
    };
  }
  var steps = [
    { tab: edt("ev:psg-wiz:tab-group", "Group"),
      q: edt("ev:psg-wiz:q-group", "Which group?"),
      render: function () {
        var sel = h("select", { class: "psg-adm-sel",
            "aria-label": edt("ev:psg-wiz:q-group", "Which group?") },
          h("option", { value: "" }, edt("ev:psg-wiz:choose", "Choose a group")));
        groups.forEach(function (g) { add(sel, h("option", { value: g.slot }, g.label)); });
        sel.value = state.slot;
        sel.addEventListener("change", function () {
          var g = groups.filter(function (x) { return x.slot === sel.value; })[0];
          if (g) fill(g); else state.slot = "";
        });
        return sel;
      },
      validate: needGroup },
    personStep("lead", edt("ev:psg-wiz:q-lead", "Who leads this group?")),
    personStep("contact", edt("ev:psg-wiz:q-contact", "Who is the Wellness & Support Contact for this group?")),
    { tab: edt("ev:psg-wiz:tab-meeting", "Meeting"),
      q: edt("ev:psg-wiz:q-meeting", "When and where does it meet?"),
      render: function () {
        if (!group()) return chooseFirst();
        if (!state.hasWeekly) {
          return h("p", { text: edt("ev:psg-wiz:no-meeting",
            "No weekly meeting is recorded for this group, so there is no time or place to change.") });
        }
        var dayS = h("select", { "aria-label": edt("ev:edit-weekly:day", "Day") });
        DOW_FULL.forEach(function (d) {
          add(dayS, h("option", { value: d, selected: d === state.day ? "" : null, text: d }));
        });
        dayS.addEventListener("change", function () { state.day = dayS.value; });
        var st = h("input", { type: "time", value: state.start,
          "aria-label": edt("ev:edit-weekly:starts", "Starts") });
        st.addEventListener("input", function () { state.start = st.value; });
        var en = h("input", { type: "time", value: state.end,
          "aria-label": edt("ev:edit-weekly:ends", "Ends") });
        en.addEventListener("input", function () { state.end = en.value; });
        var wh = h("input", { type: "text", value: state.where,
          "aria-label": edt("ev:edit-weekly:where", "Where") });
        wh.addEventListener("input", function () { state.where = wh.value; });
        return h("div", {},
          frow(edt("ev:edit-weekly:day", "Day"), dayS, null, "ev:edit-weekly:day"),
          frow(edt("ev:edit-weekly:starts", "Starts"), st, null, "ev:edit-weekly:starts"),
          frow(edt("ev:edit-weekly:ends", "Ends"), en, null, "ev:edit-weekly:ends"),
          frow(edt("ev:edit-weekly:where", "Where"), wh, null, "ev:edit-weekly:where"));
      },
      validate: function () {
        if (!state.slot) return needGroup();
        if (state.hasWeekly && !String(state.where || "").trim()) {
          return edt("ev:psg-wiz:need-where", "Say where it meets.");
        }
        return null;
      } },
    { tab: edt("ev:psg-wiz:tab-note", "Note"),
      q: edt("ev:psg-wiz:q-note", "What note belongs on this group?"),
      render: function () {
        if (!group()) return chooseFirst();
        var input = h("input", { type: "text", class: "psg-adm-note", value: state.note,
          "aria-label": edt("ev:psg-wiz:q-note", "What note belongs on this group?") });
        input.addEventListener("input", function () { state.note = input.value; });
        return input;
      },
      validate: needGroup },
    { tab: edt("ev:psg-wiz:tab-review", "Review"),
      q: edt("ev:psg-wiz:q-review", "Are these settings right?"),
      render: function () {
        var g = group();
        if (!g) return chooseFirst();
        var when = state.hasWeekly
          ? edf("ev:wk:when", "{day}s, {from} to {to}",
              { day: state.day, from: t12(state.start), to: t12(state.end) })
          : g.label;
        var hideIn = h("input", { type: "checkbox", checked: state.hidden ? "" : null });
        hideIn.addEventListener("change", function () { state.hidden = hideIn.checked; });
        return h("div", {},
          h("div", { class: "wiz-rev" },
            h("b", { text: edt("ev:psg-wiz:tab-group", "Group") }),
            h("span", { text: g.label }),
            h("b", { text: edt("ev:psg-admin:lead", "Lead") }),
            h("span", { text: state.lead ? personName(state.lead)
                                          : edt("ev:psg-admin:worked-out", "Worked-Out Name") }),
            h("b", { text: edt("ev:psg-admin:wscontact", "Wellness & Support Contact") }),
            h("span", { text: state.contact ? personName(state.contact)
                                             : edt("ev:psg-admin:worked-out", "Worked-Out Name") }),
            h("b", { text: edt("ev:psg-admin:time", "Meeting Time") }),
            h("span", { text: when }),
            h("b", { text: edt("ev:psg-admin:place", "Place") }),
            h("span", { text: state.hasWeekly ? state.where : data.place }),
            h("b", { text: edt("ev:psg-admin:note", "Note") }),
            h("span", { text: state.note || edt("ev:psg-admin:no-note", "No Note") })),
          h("p", {}, h("label", {}, hideIn, " " + edt("ev:psg-wiz:hide", "Hide this group"))));
      },
      validate: needGroup }
  ];
  var wiz = C().wizard({
    icon: "i-users",
    title: edt("ev:psg-wiz:title", "Peer Support Group Wizard"),
    state: state,
    steps: steps,
    leads: { next: edt("ev:psg-wiz:lead-next", "Unable to Continue. "),
             apply: edt("ev:psg-wiz:lead-apply", "Unable to Save Changes. ") },
    onFullForm: function () {
      var g = group();
      if (g) psgWizard._keep = { state: JSON.parse(JSON.stringify(state)), fp: fingerprint(g) };
    },
    apply: { label: edt("ui:wizard:apply-changes", "Apply Changes"),
      onApply: function () {
        var g = group(); if (!g) return;
        var w = weeklyOf(g);
        if (w && state.hasWeekly && (state.day !== w.day || state.start !== w.start ||
            state.end !== w.end || state.where !== (w.where || ""))) {
          var row = JSON.parse(JSON.stringify(w));
          row.day = state.day; row.start = state.start; row.end = state.end; row.where = state.where;
          WRITE.saveWeekly(row);
        }
        H().psgSaveAdmin(state.slot,
          { lead: state.lead, contact: state.contact, note: state.note, hidden: state.hidden },
          function (ok) {
            if (ok) toast(edt("ev:toast:saved", "Saved."));
            if (reloadPane) reloadPane();
          });
      } }
  });
  wiz.open(from);
}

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
    which === "psg"    ? psgAdminBlock() :
    which === "types"  ? typesBlock()  :
    which === "roles"  ? rolesBlock()  :
    which === "rooms"  ? roomsBlock()  :
    which === "settings" ? settingsBlock() :
    which === "setup"  ? setupBlock()  :
    which === "bulk"   ? bulkCard()    :
    /* VOLUNTEER SIGN-UPS, 19 October 2026 (component: Volunteer) */
    which === "vol"    ? (S.volArg ? volStaffBlock(S.volArg) : volListBlock()) :
    which === "volpresets" ? volPresetsBlock() :
    which === "volrecords" ? volRecordsBlock() :
    which === "volmail" ? (S.volArg === "setup" ? volMailSetupBlock() : volMailBlock(S.volArg)) : allEventsTable());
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
  /* WHAT THE PRIMARY OPENS ON THIS PANE IS THE FORM, and on the Events page it is still the
     wizard. Two screens, two jobs: the Events page is where somebody publishes one craft
     night and is walked through it (his ruling, 18 Aug 2026, untouched); this pane is the
     operator's screen, and the one pane shape the 14 Aug rulings settled ends "a pop-up
     editor, one row per field, with a find-a-setting box above it" — which is exactly what
     openFullForm() is. The step-by-step is one press away, on the ✨ in the bottom toolbar,
     and that ✨ is the only way into it from here. */
  /* AD4OCT-7, 4 Oct 2026 — ONE BAR, and the find box is in it. "← Back To Events" is gone: it did
     not go to the Events page, it set this module's screen to "list" and redrew the members' page
     INSIDE the admin frame under #/admin/events — a second way back beside the crumb, to a place
     that was not where it said. The Events page is one press away on the site's own navigation. */
  /* `--maxw-field`, NOT 340px. This carried the old token's VALUE as an inline style — the one
     place on the site where the field cap was a number written into JavaScript, so it survived
     the token being re-ruled on 12 September and left this box at 340px above a 735px list. A
     value copied out of a token is a token that has stopped being one. (Since AD4OCT-7 the box is
     `.adm-find`, which takes the bar's spare width up to the name width, and has no inline style.) */
  var find = h("input", { type: "text", class: "adm-find", placeholder: edt("ev:all-events-table:find-an-event", "Find an event"), "aria-label": edt("ev:all-events-table:find-an-event", "Find an event") });
  var evEnd = h("span", { class: "adm-bar-end" },
    isAdmin() ? h("button", { class: "btn btn-primary btn-compact", type: "button", "data-key": "events:act:add",
      on: { click: function () { openWizard(null, { full: true }); } } },
      edt("ev:all-events-table:add-event", "Add Event")) : null);
  add(box, h("div", { class: "adm-bar adm-listbar" },
    h("span", { class: "adm-search" }, D().icon("search"), find),
    evEnd));
  /* AD2-6, 5 October 2026 — PAST EVENTS ARE BEHIND A CONTROL HERE TOO. His report: this list made him scroll
     past old events. It opens on today and later, Chicago time — isPast(), the members' own rule — and "Show Past
     Events" lists the rest in their own section above, under its own heading, never mixed into what is coming up:
     the Agenda's control (AD4OCT-4), in the same words. Nothing is removed; the find box searches what is shown,
     and the control is there only when a past event exists. */
  var pastBtn = h("button", { class: "btn btn-quiet btn-compact", type: "button", "aria-expanded": "false",
    on: { click: function () { S.admPast = !S.admPast; paint(); } } });
  add(evEnd, pastBtn);
  var pastHead = h("h3", { data: { edit: "ev:all-events-table:past-events" }, text: edt("ev:all-events-table:past-events", "Past Events") });
  var pastList = h("div", { class: "ev-evlist ev-evlist-past" });
  var comingHead = h("h3", { data: { edit: "ev:all-events-table:coming-up" }, text: edt("ev:all-events-table:coming-up", "Coming Up") });
  add(box, pastHead); add(box, pastList); add(box, comingHead);
  var list = h("div", { class: "ev-evlist" });
  add(box, list);
  /* ITEM 104: the table find tests the same fields the card view's search does — name, place,
     leaders (the primary contact and the help needed), the description's words and the type. */
  function evSearchText(e) {
    var desc = String(e.description || "").replace(/<[^>]*>/g, " ");
    return [e.name || "", e.location || "", personName(e.contact) || e.contact || "",
      (e.tags || []).map(roleLabel).join(" "), typeLabel(e.type), desc].join(" ").toLowerCase();
  }
  function pastSync(nPast, pastShown) {
    var k = S.admPast ? "ev:all-events-table:hide-past-events" : "ev:all-events-table:show-past-events";
    pastBtn.hidden = !nPast;
    pastBtn.setAttribute("data-edit", k);
    pastBtn.setAttribute("aria-expanded", S.admPast ? "true" : "false");
    pastBtn.textContent = S.admPast ? edt("ev:all-events-table:hide-past-events", "Hide Past Events") : edt("ev:all-events-table:show-past-events", "Show Past Events");
    pastHead.hidden = pastList.hidden = comingHead.hidden = !(S.admPast && pastShown);
  }

  /* END / CANCEL, ASKED FIRST: the confirm states the outcome in plain words before anything
     is sent — a cancel emails everyone signed up, an end sends nothing — and which of the two
     it is follows from whether the event has begun.
     CF-23 — THE CONFIRM RE-READS THE EVENT WHEN THE DIALOG OPENS. The page's copy was loaded
     earlier, and an event whose start passed while the page sat open was confirmed as a
     cancellation-with-email and then ended with none. The dialog is built from the fresh
     payload — its event, its start instant and the server's own now — and the server still
     decides again at the press, its answer being what the toast repeats.
     CF-9 — AN EVENT WHOSE SIGN-UPS LIVE OUTSIDE CONNECT (an outside sign-up link and no
     sign-up of its own) holds no list here: the cancellation email reaches only Connect's
     own sign-ups, so for such an event the confirm and the result both say no email will
     be sent, instead of promising one and then reporting that nobody was signed up. */
  function endCancelAsk(e) {
    api("events", {}).then(function (r) {
      var fresh = e;
      if (r && r.ok) {
        S.now = r.now || S.now;
        fresh = (r.events || []).filter(function (x) { return x.id === e.id; })[0] || e;
        S.events = S.events.map(function (x) { return x.id === fresh.id ? fresh : x; });
      }
      endCancelShow(fresh);
    }, function () { endCancelShow(e); });
  }
  function endCancelShow(e) {
    var cancel = !!(e.startUtc && String(e.startUtc) > String(S.now || ""));
    var outside = !!(!e.vol && e.signupUrl);
    var body = h("div", {});
    add(body, h("p", { data: { edit: cancel ? (outside ? "ev:end-cancel:confirm-cancel-outside" : "ev:end-cancel:confirm-cancel") : "ev:end-cancel:confirm-end" },
      text: cancel
        ? (outside
          ? edf("ev:end-cancel:confirm-cancel-outside", "{name} has not started yet. Cancelling it marks it cancelled. Its sign-ups are held outside Connect, so Connect holds no sign-up list for it and no cancellation email will be sent. Tell the people on the outside list yourself. Sign-ups and records are saved — nothing is deleted.", { name: e.name })
          : edf("ev:end-cancel:confirm-cancel", "{name} has not started yet. Cancelling it marks it cancelled, and everyone signed up gets an email saying so. Sign-ups and records are saved — nothing is deleted.", { name: e.name }))
        : edf("ev:end-cancel:confirm-end", "{name} has already started, or is over. Ending it marks it ended, and no email is sent. Sign-ups and records are saved — nothing is deleted.", { name: e.name }) }));
    dialog(cancel ? edt("ev:end-cancel:title-cancel", "Cancel this event?") : edt("ev:end-cancel:title-end", "End this event?"), body, [
      closeBtn(edt("ev:end-cancel:keep", "Keep the event"), "ev:end-cancel:keep"),
      h("button", { class: "btn btn-danger", type: "button", data: { edit: cancel ? "ev:end-cancel:do-cancel" : "ev:end-cancel:do-end" },
        text: cancel ? edt("ev:end-cancel:do-cancel", "Cancel the event") : edt("ev:end-cancel:do-end", "End the event"),
        on: { click: function () {
          DLG.close();
          WRITE.endCancel(e, function (r) {
            if (r.closed === "cancelled") {
              toast(outside
                ? edf("ev:end-cancel:done-cancelled-outside", "{name} is cancelled. No cancellation email was sent — its sign-ups are held outside Connect.", { name: e.name })
                : r.emailed
                ? edf("ev:end-cancel:done-cancelled-mailed", "{name} is cancelled. {n} emails queued.", { name: e.name, n: r.emailed })
                : edf("ev:end-cancel:done-cancelled", "{name} is cancelled. Nobody was signed up, so no email was sent.", { name: e.name }));
            } else {
              toast(edf("ev:end-cancel:done-ended", "{name} is ended.", { name: e.name }));
            }
          });
          render();
        } } })
    ], null, { roomy: true });
  }

  function moreMenu(e, past) {
    var body = h("div", { class: cx("ev-menu", ownClass(e.team)) });
    if (e.vol) add(body, h("button", { data: { edit: "ev:vol:adm-staffing" }, type: "button", text: edt("ev:vol:adm-staffing", "Staffing"),
      on: { click: function () { DLG.close(); H().go("#/admin/volsignups/" + encodeURIComponent(e.id)); } } }));
    if (!past && !e.vol) add(body, h("button", { data: { edit: (e.full) ? "ev:more-menu:reopen-sign-ups" : "ev:more-menu:mark-sign-ups-full" }, type: "button",
      text: (e.full ? edt("ev:more-menu:reopen-sign-ups", "Reopen sign-ups") : edt("ev:more-menu:mark-sign-ups-full", "Mark sign-ups full")),
      on: { click: function () { WRITE.setFull(e, !e.full); DLG.close(); render(); } } }));
    add(body, h("button", { data: { edit: "ev:more-menu:duplicate-this-event" }, type: "button", text: edt("ev:more-menu:duplicate-this-event", "Duplicate this event"),
      on: { click: function () {
        WRITE.duplicate(e); DLG.close(); toast(edt("ev:toast:copied-update-date", "Copied. Update the date.")); render();
      } } }));
    /* the word matches what the backend does: it hides, so it says Hide */
    if (e.status !== "cancelled" && e.status !== "ended") add(body, h("button", { data: { edit: (e.status === "withdrawn") ? "ev:more-menu:show" : "ev:more-menu:hide" }, type: "button", class: e.status === "withdrawn" ? "" : "danger",
      /* "Hide" AND "Show", NOT "Hide from members" — his instruction, 16 September 2026. Who it
         is hidden from was never in question: this is the operator's pane and hiding members out
         is the only thing the backend does. The pair is the terminology already settled for the
         whole intranet — Hide / Hidden, never Withdraw / Withdrawn. */
      text: e.status === "withdrawn" ? edt("ev:more-menu:show", "Show") : edt("ev:more-menu:hide", "Hide"),
      on: { click: function () {
        WRITE.setHidden(e, e.status !== "withdrawn");
        DLG.close(); render();
      } } }));
    /* END / CANCEL — the combined option beside Hide (his ruling of 13 November 2026): one
       control for the two outcomes, and the confirm says which of them it will be before
       anything is sent. A closed event offers neither Hide nor this: its state is said on
       the row, and an edit that publishes it again is the deliberate way back. */
    if (e.status !== "cancelled" && e.status !== "ended") add(body, h("button", { data: { edit: "ev:more-menu:end-cancel" }, type: "button", class: "danger",
      text: edt("ev:more-menu:end-cancel", "End / Cancel"),
      on: { click: function () { endCancelAsk(e); } } }));
    /* C-5 — THE SAME CHOICE FOR THE REST OF THE SERIES, when this event is in one and
       the series has more than this member on the page: hide or show this one and the
       ones after it, or the whole series. The member-page card's Hide stays a
       single-event switch on purpose — the scopes live where the series is visible as
       a set, which is this pane and the edit wizard. */
    if (e.status !== "cancelled" && e.status !== "ended" && e.series && seriesMembers(e.series).length > 1) {
      var menuHiding = e.status !== "withdrawn";
      add(body, h("button", { data: { edit: menuHiding ? "ev:series:hide-after" : "ev:series:show-after" }, type: "button", class: menuHiding ? "danger" : "",
        text: menuHiding ? edt("ev:series:hide-after", "Hide this and the ones after it") : edt("ev:series:show-after", "Show this and the ones after it"),
        on: { click: function () { seriesSetHidden(e, "following"); } } }));
      add(body, h("button", { data: { edit: menuHiding ? "ev:series:hide-all" : "ev:series:show-all" }, type: "button", class: menuHiding ? "danger" : "",
        text: menuHiding ? edt("ev:series:hide-all", "Hide the whole series") : edt("ev:series:show-all", "Show the whole series"),
        on: { click: function () { seriesSetHidden(e, "all"); } } }));
    }
    dialog(e.name, body, [closeBtn(edt("ev:more-menu:cancel", "Cancel"), "ev:more-menu:cancel")], null, { roomy: true });
  }

  function paint() {
    clear(list); clear(pastList);
    var v = find.value.trim().toLowerCase();
    var rows = S.events.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var shown = 0, nPast = 0, pastShown = 0;
    rows.forEach(function (e) {
      if (isPast(e)) { nPast++; if (!S.admPast) return; }
      if (v && evSearchText(e).indexOf(v) < 0) return;
      var p = ymd(e.date), past = isPast(e), st = signupState(e);
      /* C-5 — WHERE THIS EVENT STANDS IN ITS SERIES, said on the operator's list,
         because this is the screen a series is managed from as a set. */
      var seriesNote = "";
      if (e.series) {
        var members = seriesMembers(e.series);
        if (members.length > 1) {
          var pos = 0;
          members.forEach(function (m, ix) { if (m.id === e.id) pos = ix + 1; });
          seriesNote = " · " + edf("ev:series:row", "Series {pos} of {n}", { pos: pos, n: members.length })
            + " · " + edf("ev:series:row-ends", "ends {date}", { date: seriesDayWords(e.seriesUntil || members[members.length - 1].date) });
        }
      }
      if (past) pastShown++; else shown++;
      add(past ? pastList : list, h("div", { class: cx("ev-evrow", ownClass(e.team),
        (e.status === "withdrawn" || e.status === "cancelled" || e.status === "ended") && "is-hidden", past && "is-past") },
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
              (p && String(p.y) !== todayYMD().slice(0, 4) ? " · " + p.y : "") + seriesNote +
              (e.status === "withdrawn" ? hiddenNote(e) : "") +
              (e.status === "cancelled" || e.status === "ended" ? closedNote(e) : "") + (isScheduled(e) ? " · " + publishesLabel(e) : "") }))),
        (e.status === "cancelled" || e.status === "ended")
          ? h("span", { class: "pill pill-closed", data: { edit: e.status === "cancelled" ? "ev:all-events-table-paint:pill-cancelled" : "ev:all-events-table-paint:pill-ended" },
              text: e.status === "cancelled" ? edt("ev:all-events-table-paint:pill-cancelled", "Cancelled") : edt("ev:all-events-table-paint:pill-ended", "Ended") })
          : h("span", { class: cx("pill", "pill-" + volPill(st)), data: { edit: signupKey(st) }, text: signupLabel(st) }),
        h("div", { class: "ev-evacts" },
          h("button", { data: { edit: "ev:all-events-table-paint:edit" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:all-events-table-paint:edit", "Edit"),
            on: { click: function () { openWizard(e); } } }),
          h("button", { class: "ev-more-btn", type: "button", "aria-label": edf("ev:all-events-table-paint:more-for", "More for {name}", { name: e.name }),
            text: "⋯", on: { click: function () { moreMenu(e, past); } } }))));
    });
    pastSync(nPast, pastShown);
    /* with past events left out, an empty list says so — "Nothing matches" would be false of a past event that does */
    if (!shown) add(list, !nPast
      ? h("p", { data: { edit: "ev:all-events-table-paint:nothing-matches" }, class: "adm-empty", text: edt("ev:all-events-table-paint:nothing-matches", "Nothing matches.") })
      : v ? h("p", { data: { edit: "ev:all-events-table-paint:no-upcoming-match" }, class: "adm-empty", text: edt("ev:all-events-table-paint:no-upcoming-match", "No upcoming event matches.") })
      : h("p", { data: { edit: "ev:all-events-table-paint:no-upcoming" }, class: "adm-empty", text: edt("ev:all-events-table-paint:no-upcoming", "No upcoming events.") }));
  }
  /* WEEKLY MEETINGS ARE NOT DATED EVENTS, so they are a section of their own under the list and never rows in it: how
     many there are, and Open to the pane that edits them. The name and the permission are the registry's. */
  var wk = H().adminPane ? H().adminPane("eventweekly") : null;
  if (wk) add(box, weeklySummary(wk));
  /* THE ✨, IN THE PANE'S BOTTOM TOOLBAR, and it is the only way into the step-by-step from
     this screen. components.sparkleButton() writes the character and throws without an
     accessible label, so the mark is never a nameless button. */
  if (isAdmin() && C() && C().sparkleButton) {
    add(box, h("div", { class: "toolbar", role: "toolbar",
        "aria-label": edt("ev:admin:toolbar", "Events") },
      h("span", { class: "spacer" }),
      C().sparkleButton({ label: edt("ev:admin:spark", "Add an event step by step"),
        onClick: function () { openWizard(null); } })));
  }
  find.addEventListener("input", paint);
  paint();
  return box;
}

/* Manage Events' Weekly Meetings section: one row of counts, and Open to the pane `pane` names. */
function weeklySummary(pane) {
  var all = S.weekly || [];
  var groups = all.filter(function (w) { return w.kind === "psg"; }).length, meets = all.length - groups;
  var facts = [];
  if (meets) facts.push(meets === 1 ? edt("ev:wk-sum:meetings-1", "1 weekly meeting") : edf("ev:wk-sum:meetings", "{n} weekly meetings", { n: meets }));
  if (groups) facts.push(groups === 1 ? edt("ev:wk-sum:groups-1", "1 peer support group") : edf("ev:wk-sum:groups", "{n} peer support groups", { n: groups }));
  return h("section", { class: "adm-sec ev-wk-sum" },
    h("h2", { class: "adm-sec-h", data: { edit: "admin:pane:" + pane.id + ":title" }, text: pane.title }),
    h("div", { class: "adm-list" },
      h("div", { class: "adm-item" },
        h("div", { class: "adm-item-main" },
          facts.length ? h("p", { class: "adm-item-meta", text: facts.join(" · ") })
            : h("p", { class: "adm-item-meta", data: { edit: "ev:weekly-block:no-weekly-meetings-yet" },
                text: edt("ev:weekly-block:no-weekly-meetings-yet", "No weekly meetings yet.") })),
        h("div", { class: "adm-item-acts" },
          h("a", { class: "btn btn-secondary btn-compact", href: pane.href, data: { edit: "ev:wk-sum:open" },
            text: edt("ev:wk-sum:open", "Open"), "aria-label": edf("ev:wk-sum:open-name", "Open {name}", { name: pane.title }) })))));
}

/* ---- EVENT SETUP: one summary row for each list or setting events are built from --------------------------------
   Each row names its destination, states one fact about it, and its Edit opens the pane that already owns it, so
   this screen holds no record and no setting of its own. The name and the permission of each row come from the Admin
   registry through H().adminPane(): a pane the person may not open has no row. Event Roles and Signup Presets are two
   rows because they are two things — a role is reusable on any event; a preset is roles with times laid out
   relative to the event it starts. A fact that needs the server is asked for once per visit (SETUP, reset by
   BSI.pages.events.admin) and written into its row when it arrives. */
var SETUP = {};
/* Returns a function that makes the fact and starts its read, so row() calls it only for a row it draws: a row the
   reader may not open sends no request. */
function setupFact(slot, load, words) {
  return function () {
    var span = h("span", {});
    var c = SETUP[slot];
    function fill() { span.textContent = c.failed || words(c.r); }
    if (c && c.done) { fill(); return span; }
    span.textContent = edt("ev:vol:adm-loading", "Loading…");
    if (!c) {
      c = SETUP[slot] = { done: false, waiters: [] };
      var end = function (r) {
        c.done = true;
        if (!r || !r.ok) c.failed = (r && r.error) || edt("ev:vol:adm-load-failed", "Unable to Load. Reload the page.");
        else c.r = r;
        c.waiters.forEach(function (fn) { fn(); }); c.waiters = [];
      };
      load().then(end, function () { end(null); });
    }
    c.waiters.push(fill);
    return span;
  };
}
function setupBlock() {
  var box = h("div", {});
  var list = h("div", { class: "adm-list ev-setup" });
  add(box, list);
  function word(v) { return (H().setWord && H().setWord(v)) || String(v); }
  /* `pane` is the registry's answer; `href` overrides its address; `name` and `nameKey` override its title */
  function row(pane, fact, opt) {
    var o = opt || {};
    if (!pane) return;
    var name = o.name || pane.title;
    add(list, h("div", { class: "adm-item", "data-setup": o.slot || pane.id },
      h("div", { class: "adm-item-main" },
        h("p", { class: "adm-item-name", data: { edit: o.nameKey || ("admin:pane:" + pane.id + ":title") }, text: name }),
        h("p", { class: "adm-item-meta" }, typeof fact === "function" ? fact() : fact)),
      h("div", { class: "adm-item-acts" },
        h("a", { class: "btn btn-secondary btn-compact", href: o.href || pane.href, data: { edit: "ev:setup:edit" },
          text: edt("ev:setup:edit", "Edit"), "aria-label": edf("ev:setup:edit-name", "Edit {name}", { name: name }) }))));
  }
  function P(id) { return H().adminPane ? H().adminPane(id) : null; }
  var hidT = S.types.filter(function (t) { return t.hidden; }).length;
  row(P("eventtypes"), h("span", { text: (S.types.length === 1 ? edt("ev:setup:types-1", "1 event type")
    : edf("ev:setup:types-n", "{n} event types", { n: S.types.length })) +
    (hidT ? edf("ev:setup:n-hidden", " · {n} hidden", { n: hidT }) : "") }));
  var hidR = S.roles.filter(function (r) { return r.hidden; }).length;
  row(P("eventroles"), h("span", { text: (S.roles.length === 1 ? edt("ev:setup:roles-1", "1 reusable role")
    : edf("ev:setup:roles-n", "{n} reusable roles", { n: S.roles.length })) +
    (hidR ? edf("ev:setup:n-hidden", " · {n} hidden", { n: hidR }) : "") }));
  var rooms = (S.rooms || []).length;
  row(P("eventrooms"), h("span", rooms ? { text: rooms === 1 ? edt("ev:setup:rooms-1", "1 saved room") : edf("ev:setup:rooms-n", "{n} saved rooms", { n: rooms }) }
    : { data: { edit: "ev:rooms-block:none" }, text: edt("ev:rooms-block:none", "No Saved Rooms") }));
  row(P("volpresets"), setupFact("presets", function () { return api("adminVolPresets", {}); }, function (r) {
    var all = r.presets || [], ret = all.filter(function (p) { return p.retired; }).length, live = all.length - ret;
    return (live === 1 ? edt("ev:setup:presets-1", "1 preset, its times relative to the event")
      : edf("ev:setup:presets-n", "{n} presets, their times relative to the event", { n: live })) +
      (ret ? edf("ev:setup:n-retired", " · {n} retired", { n: ret }) : "");
  }));
  var changed = Object.keys(EV_SET_DEFAULT).filter(function (k) { return evSet(k) !== EV_SET_DEFAULT[k]; }).length +
    Object.keys((S.settings && S.settings.drawings) || {}).filter(function (k) { return S.settings.drawings[k]; }).length;
  row(P("eventsettings"), h("span", { text: edf("ev:setup:settings-fact", "Card Size: {size} · Weekends: {weekends}",
    { size: word(evSet("cardSize")), weekends: word(evSet("weekends")) }) +
    (changed ? edf("ev:setup:n-changed", " · {n} changed from the default", { n: changed }) : "") }));
  /* THE PUBLIC WEBSITE LIST is Resources' setting, and this row is a way into it, not a second copy: the same
     action reads it and its Edit lands on that card. */
  row(P("resources"), setupFact("public", function () { return api("adminPublicPublication", {}); }, function (r) {
    var n = (r.types || []).filter(function (t) { return t.public; }).length;
    var bits = [n === 0 ? edt("ev:setup:public-none", "No event types") : n === 1 ? edt("ev:setup:public-1", "1 event type")
      : edf("ev:setup:public-n", "{n} event types", { n: n })];
    if (r.weeklyGroups && r.weeklyGroups.on) bits.push(edt("ev:setup:public-weekly", "Weekly Peer Support Groups"));
    return bits.join(" · ");
  }), { name: edt("ev:setup:public-list", "Public Website List"), nameKey: "ev:setup:public-list", href: "#/admin/resources/public", slot: "public" });
  row(P("eventsfile"), setupFact("versions", function () { return WRITE.fileVersions(); }, function (r) {
    var vs = r.versions || [];
    if (!vs.length) return edt("ev:setup:bulk-none", "No imports yet");
    return vs.length === 1 ? edf("ev:setup:bulk-only", "Version {v} in use", { v: vs[0].v })
      : edf("ev:setup:bulk-fact", "Version {v} in use · {n} earlier to restore", { v: vs[0].v, n: vs.length - 1 });
  }));
  return box;
}

/* ONE TAXONOMY ROW OPEN AT A TIME. A row of Event Types, Event Roles or Event Rooms is a summary — its name and its
   facts — until its Edit is pressed; then that row, and only that row, shows its fields. Each field still saves as it
   changes, so Done only closes the row. `S.taxOpen` names the open row and lives until the pane is left. */
function taxIsOpen(k) { return S.taxOpen === k; }
/* PASS 6 (admin button audit A5/P4): DELETE'S TWO STEPS, shared by Event Types and Event Roles so both
   panes carry the same row order — Edit · Hide · Delete, Delete last. The entry is plain Quiet with no
   danger ink; pressing it arms the confirm in the same row, where Cancel (Quiet) sits left and Delete
   takes the one filled Danger style, right — red only at the point of no return. `S.taxDel` names the
   armed row and is cleared when the pane is entered, the confirm is cancelled, or the delete lands. */
function taxDeleteBtns(k, w, onDelete) {
  if (S.taxDel !== k) {
    return [h("button", { data: { edit: w.key }, class: "btn btn-quiet btn-compact", type: "button", text: w.label,
      "data-fid": k + ":delete",
      on: { click: function () { S.taxDel = k; render(); taxFocus(k + ":delete-go"); } } })];
  }
  return [
    h("button", { data: { edit: "ev:restore:cancel" }, class: "btn btn-quiet btn-compact", type: "button", text: w.cancel,
      "data-fid": k + ":delete-no",
      on: { click: function () { S.taxDel = ""; render(); taxFocus(k + ":delete"); } } }),
    h("button", { data: { edit: w.key }, class: "btn btn-danger btn-compact", type: "button", text: w.label,
      "data-fid": k + ":delete-go",
      on: { click: function () { S.taxDel = ""; onDelete(); } } })
  ];
}
function taxEditBtn(k, name) {
  var open = taxIsOpen(k);
  return h("button", { class: "btn btn-secondary btn-compact", type: "button", "data-fid": k + ":edit",
    data: { edit: open ? "ev:tax:done" : "ev:tax:edit" }, "aria-expanded": open ? "true" : "false",
    text: open ? edt("ev:tax:done", "Done") : edt("ev:tax:edit", "Edit"),
    "aria-label": open ? edf("ev:tax:done-name", "Done Editing {name}", { name: name }) : edf("ev:tax:edit-name", "Edit {name}", { name: name }),
    on: { click: function () {
      S.taxOpen = open ? "" : k;
      render();
      taxFocus(open ? k + ":edit" : k + ":name");
    } } });
}
/* Focus the control carrying `data-fid` = fid in the pane, if it is there. */
function taxFocus(fid) {
  if (!ROOT || !fid) return false;
  var all = ROOT.querySelectorAll("[data-fid]");
  for (var i = 0; i < all.length; i++) if (all[i].getAttribute("data-fid") === fid) { all[i].focus(); return true; }
  return false;
}

/* ---- 2 · event types --------------------------------------------------- */
function typesBlock() {
  var box = h("div", {});
  /* AD4OCT-7, 4 October 2026 — THE ADMIN LAYOUT SYSTEM (intranet.css, ADMIN LAYOUT — ONE SYSTEM;
     the rules are in the badger-intranet-design skill, references/admin-layout.md). The bar is the
     card's one row of actions; the list is lead · main · acts rows whose text wraps inside main.
     The two selects carry visible labels now: two unlabelled dropdowns of the same seven words was
     the "unclear grouping" in his brief, whatever their aria-labels said. */
  add(box, h("div", { class: "adm-bar" },
    h("button", { class: "btn btn-primary btn-compact", type: "button",
      on: { click: function () { newTypeFlow("", function () { render(); }); } } },
      edt("ev:types-block:new-event-type", "Add Event Type"))));
  /* THE WARNING PARAGRAPH IS GONE — his instruction, 19 Aug, and it named this
     one by name. It said the same thing the row's own select already says:
     "Not set — showing Craft Nights" is the selected option, on the control that
     fixes it, which is where a fact about a row belongs. A paragraph above the
     table repeating it for six rows was the sentence-under-a-control that
     ruling 12 strikes. */
  var list = h("div", { class: "adm-list" });
  add(box, list);
  /* ITEM 158: the order is worked out locally — presses move a row and repaint this pane only —
     and one Save Order writes the finished order, instead of a save per step. */
  var typeOrderDirty = false, typeOrderSlot = h("div", { class: "adm-bar" });
  add(box, typeOrderSlot);
  function paint() {
    clear(list);
    clear(typeOrderSlot);
    if (typeOrderDirty) add(typeOrderSlot,
      h("span", { class: "adm-item-meta", data: { edit: "ev:tax:order-unsaved" }, text: edt("ev:tax:order-unsaved", "Order not saved yet.") }),
      h("button", { class: "btn btn-primary btn-compact", type: "button", data: { edit: "ev:tax:save-order" }, text: edt("ev:tax:save-order", "Save Order"),
        on: { click: function () { typeOrderDirty = false; WRITE.saveTaxonomies(); paint(); } } }));
    S.types.forEach(function (t, idx) {
      var n = usedByCount(t.id), tt = typeTeam(t), set = typeTeamIsSet(t), k = "t:" + t.id, open = taxIsOpen(k);
      /* THE ROW PAINTS WHAT THE EVENT WILL PAINT. `typeTeam()` reads `hue` first from today, so
         the swatch beside the name IS the answer, not a second one. */
      var row = h("div", { class: cx("adm-item", ownClass(tt || "other"), t.hidden && "is-hidden", open && "is-open") });
      add(row, h("div", { class: "adm-item-lead" },
        h("button", { class: "ev-drag", type: "button", "data-fid": k + ":up", "aria-label": edf("ev:types-block-paint:move-up", "Move {label} up", { label: t.label }),
          on: { click: function () { if (idx > 0) { var x = S.types.splice(idx, 1)[0]; S.types.splice(idx - 1, 0, x); typeOrderDirty = true; paint(); taxFocus(k + ":up"); } } } }, "↕"),
        h("span", { class: "ev-sw-hue", "aria-hidden": "true" })));
      var main = h("div", { class: "adm-item-main" });
      var uses = h("span", { class: "adm-item-meta",
        text: (n === 0 ? edt("ev:tax:not-used-yet", "Not used yet")
                : n === 1 ? edt("ev:tax:one-event", "1 event")
                : edf("ev:tax:n-events", "{n} events", { n: n }))
          + (t.hidden ? edt("ev:tax:hidden-suffix", " · Hidden") : ""),
        data: n === 0 ? { edit: "ev:tax:not-used-yet" } : null });
      if (!open) {
        /* the summary: the name and how many events use it, then what it is owned by and painted */
        add(main, h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: t.label }), uses));
        add(main, h("p", { class: "adm-item-meta" },
          h("span", { text: edf("ev:tax:sum-area", "Owning Area: {area}", { area: set ? teamLabel(t.team)
            : tt ? edf("ev:types-block-paint:not-set", "Not set · {teamLabel}", { teamLabel: teamLabel(tt) })
            : edt("ev:types-block-paint:not-set-grey", "Not set · grey") }) }),
          h("span", { text: edf("ev:tax:sum-colour", "Colour: {colour}", { colour: colourLabel(tt || "other") }) })));
        add(row, main);
      } else {
        var nm = h("input", { class: "nm adm-w-med", type: "text", value: t.label, "data-fid": k + ":name", "aria-label": edf("ev:types-block-paint:name-of", "Name of {label}", { label: t.label }) });
        nm.addEventListener("change", function () {
          t.label = nm.value.trim() || t.label;
          WRITE.saveTaxonomies();
          toast(edt("ev:toast:type-renamed", "Renamed. Events already using it keep their colour."));
          render();
        });
        /* the name and how many events use it share the row's first line */
        add(main, h("div", { class: "adm-item-head" }, nm, uses));
        var team = h("select", { "data-fid": k + ":team", "aria-label": edf("ev:types-block-paint:owning-area-for", "Owning area for {label}", { label: t.label }) });
        /* NOT STORED IS ITS OWN OPTION, and it is selected when the record has no
           `team` — which is every type the server ships, because DEFAULT_TYPES in
           netlify/actions/events.mjs has never carried the field. Showing the
           GUESS as if it were the stored value is what made nine types read
           "Badger Supports" on one screen and paint their real hue on another. */
        add(team, h("option", { value: "", selected: set ? null : "",
          text: tt ? edf("ev:types-block-paint:not-set", "Not set · {teamLabel}", { teamLabel: teamLabel(tt) }) : edt("ev:types-block-paint:not-set-grey", "Not set · grey") }));
        DEMO.teams.forEach(function (id) {
          add(team, h("option", { value: id, selected: set && id === t.team ? "" : null, text: teamLabel(id) }));
        });
        team.addEventListener("change", function () { t.team = team.value; WRITE.saveTaxonomies(); render(); });
        var hue = hueSelect(t, typeTeamIsSet(t) ? t.team : "", "type");
        hue.querySelector("select").setAttribute("data-fid", k + ":hue");
        add(row, main);
        add(row, h("div", { class: "adm-item-ctl" },
          h("label", { class: "adm-pair" },
            h("span", { class: "adm-pair-l", text: edt("ev:tax:owning-area", "Owning Area"), data: { edit: "ev:tax:owning-area" } }),
            team),
          h("label", { class: "adm-pair" },
            h("span", { class: "adm-pair-l", text: edt("ev:tax:colour", "Colour"), data: { edit: "ev:tax:colour" } }),
            hue)));
      }
      var acts = h("div", { class: "adm-item-acts" }, taxEditBtn(k, t.label));
      add(acts, h("button", { data: { edit: (t.hidden) ? "ev:types-block-paint:show-again" : "ev:types-block-paint:hide" }, class: cx("btn", "btn-compact", t.hidden ? "btn-secondary" : "btn-quiet"), type: "button",
        "data-fid": k + ":hide",
        text: t.hidden ? edt("ev:types-block-paint:show-again", "Show Again") : edt("ev:types-block-paint:hide", "Hide"),
        on: { click: function () {
          t.hidden = !t.hidden;
          WRITE.saveTaxonomies();
          if (t.hidden) toast(edt("ev:toast:type-hidden", "Hidden. Events already using it are untouched."));
          render();
          taxFocus(k + ":hide");
        } } }));
      /* Delete only where the backend can actually delete. Anywhere else the
         word would be a lie: adminSaveEventTaxonomies refuses to drop an id an
         event still uses and says "Hide it instead of removing it."
         LAST IN ITS ROW, and two-step (PASS 6, audit A5): the shared taxDeleteBtns() above — plain
         Quiet entry, the filled Danger style only on the in-row confirm. */
      if (n === 0) add(acts, taxDeleteBtns(k, { key: "ev:types-block-paint:delete", label: edt("ev:types-block-paint:delete", "Delete"), cancel: edt("ev:restore:cancel", "Cancel") }, function () { WRITE.removeType(t.id); }));
      add(row, acts);
      add(list, row);
    });
    if (S.types.length >= 28) add(list, h("p", { class: "msg-warn",
      text: edf("ev:types-block-paint:of-30-used-hide-one-you", "{typesCount} of 30 used. Hide one you no longer need before adding more.", { typesCount: S.types.length }) }));
  }
  paint();
  return box;
}

/* ---- 3 · EVENT ROLES. Renamed from "Help You Can Ask For" on his
        instruction — "you can just call them Event Roles" — and you can add
        one, which the first build could not do. ------------------------- */
function rolesBlock() {
  var box = h("div", {});
  /* AD4OCT-7: the same bar and the same lead · main · acts row as Event Types above. */
  add(box, h("div", { class: "adm-bar" },
    h("button", { class: "btn btn-primary btn-compact", type: "button",
      on: { click: function () { newRoleFlow("", function () { render(); }); } } },
      edt("ev:roles-block:new-event-role", "Add Event Role"))));
  var list = h("div", { class: "adm-list" });
  add(box, list);
  var roleOrderDirty = false, roleOrderSlot = h("div", { class: "adm-bar" });
  add(box, roleOrderSlot);
  function paint() {
    clear(list);
    clear(roleOrderSlot);
    if (roleOrderDirty) add(roleOrderSlot,
      h("span", { class: "adm-item-meta", data: { edit: "ev:tax:order-unsaved" }, text: edt("ev:tax:order-unsaved", "Order not saved yet.") }),
      h("button", { class: "btn btn-primary btn-compact", type: "button", data: { edit: "ev:tax:save-order" }, text: edt("ev:tax:save-order", "Save Order"),
        on: { click: function () { roleOrderDirty = false; WRITE.saveTaxonomies(); paint(); } } }));
  S.roles.forEach(function (r, idx) {
    var n = S.events.filter(function (e) { return (e.tags || []).indexOf(r.id) >= 0; }).length;
    var k = "r:" + r.id, open = taxIsOpen(k), hueSet = !!DEMO.teamLabel[r.hue];
    var uses = h("span", { class: "adm-item-meta", text: (n === 1 ? edt("ev:tax:one-event", "1 event")
                                                  : edf("ev:tax:n-events", "{n} events", { n: n }))
      + (r.hidden ? edt("ev:tax:hidden-suffix", " · Hidden") : "") });
    var main = h("div", { class: "adm-item-main" });
    if (!open) {
      add(main, h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: r.label }), uses));
      add(main, h("p", { class: "adm-item-meta" },
        h("span", { text: edf("ev:tax:sum-colour", "Colour: {colour}", { colour: colourLabel(hueSet ? r.hue : "other") }) })));
    } else {
      var nm = h("input", { class: "nm adm-w-med", type: "text", value: r.label, "data-fid": k + ":name", "aria-label": edf("ev:roles-block:name-of", "Name of {label}", { label: r.label }) });
      nm.addEventListener("change", function () { r.label = nm.value.trim() || r.label; WRITE.saveTaxonomies(); render(); });
      add(main, h("div", { class: "adm-item-head" }, nm, uses));
    }
    var hue = open ? hueSelect(r, "", "role") : null;
    if (hue) hue.querySelector("select").setAttribute("data-fid", k + ":hue");
    var acts = h("div", { class: "adm-item-acts" }, taxEditBtn(k, r.label),
      h("button", { data: { edit: (r.hidden) ? "ev:roles-block:show-again" : "ev:roles-block:hide" }, class: cx("btn", "btn-compact", r.hidden ? "btn-secondary" : "btn-quiet"), type: "button",
        "data-fid": k + ":hide",
        text: r.hidden ? edt("ev:roles-block:show-again", "Show Again") : edt("ev:roles-block:hide", "Hide"),
        on: { click: function () {
          r.hidden = !r.hidden;
          WRITE.saveTaxonomies();
          if (r.hidden) toast(edt("ev:toast:role-hidden", "Hidden. Events already asking for it keep the label."));
          render();
          taxFocus(k + ":hide");
        } } }));
    if (n === 0) add(acts, taxDeleteBtns(k, { key: "ev:roles-block:delete", label: edt("ev:roles-block:delete", "Delete"), cancel: edt("ev:restore:cancel", "Cancel") }, function () { WRITE.removeRole(r.id); }));
    add(list, h("div", { class: cx("adm-item", ownClass(hueSet ? r.hue : "other"), r.hidden && "is-hidden", open && "is-open") },
      h("div", { class: "adm-item-lead" },
        h("button", { class: "ev-drag", type: "button", "data-fid": k + ":up", "aria-label": edf("ev:roles-block:move-up", "Move {label} up", { label: r.label }),
          on: { click: function () { if (idx > 0) { var x = S.roles.splice(idx, 1)[0]; S.roles.splice(idx - 1, 0, x); roleOrderDirty = true; paint(); taxFocus(k + ":up"); } } } }, "↕"),
        h("span", { class: "ev-sw-hue", "aria-hidden": "true" })),
      main,
      open ? h("div", { class: "adm-item-ctl" },
        h("label", { class: "adm-pair" },
          h("span", { class: "adm-pair-l", text: edt("ev:tax:colour", "Colour"), data: { edit: "ev:tax:colour" } }),
          hue)) : null,
      acts));
  });
  }
  paint();
  return box;
}

/* ---- the events settings (EV-13) ----------------------------------------------
   His answer of 7 Oct 2026 to the Events queue: build the settings screen, and "Double check to make sure these
   aren't all already done". One was: each event type and each event role already picks its colour, in Event Types
   and Event Roles, so colour is not repeated here. What is here is how a card is drawn, what the month starts with,
   and each area's drawing. Super admins only, decision D60, and the action refuses anybody else whatever this
   screen shows.
   EVERY ROW SAYS ITS DEFAULT, and Reset is there only on a row somebody has changed, so the screen itself answers
   "what have we changed". A choice equal to the default is sent as null, which takes it out of what is stored: the
   default can then move, in EV_SET_DEFAULT, and a site that never chose otherwise follows it. */
function settingsBlock() {
  if (!isSuper()) {
    return h("p", { data: { edit: "ev:settings:super-only" }, class: "msg-warn",
      text: edt("ev:settings:super-only", "Only a super admin can change the event settings.") });
  }
  var box = h("div", {});
  var CH = S.settingChoices || {};
  function word(v) { return (H().setWord && H().setWord(v)) || String(v); }
  function dname(stem) { return (H().landmarkText && H().landmarkText(stem)) || stem; }
  /* the screen is drawn again after a save, so focus goes back to what was pressed — after a Reset, to the choice
     it put back */
  function after(sel) {
    return function (good) {
      if (good) toast(edt("ev:toast:saved", "Saved."));
      render();
      var el = ROOT && ROOT.querySelector(sel);
      if (el) el.focus();
    };
  }
  function save(change, sel) { WRITE.saveSettings(change, after(sel)); }
  function resetBtn(name, defWord, change, sel) {
    return h("button", { data: { edit: "ev:settings:reset" }, class: "btn btn-quiet btn-compact", type: "button",
      text: edt("ev:settings:reset", "Reset"),
      "aria-label": edf("ev:settings:reset-to", "Reset {name} to {choice}", { name: name, choice: defWord }),
      on: { click: function () { save(change, sel); } } });
  }
  function row(k, key, name) {
    if (!CH[k]) return null;
    var cur = evSet(k), def = EV_SET_DEFAULT[k], back = {};
    back[k] = null;
    var seg = C().seg({ label: name, value: cur,
      options: CH[k].map(function (v) { return { value: v, label: word(v) }; }),
      onChange: function (v) {
        if (v === cur) return;
        var ch = {};
        ch[k] = v === def ? null : v;
        save(ch, "[data-ev-set='" + k + "'] [data-value='" + v + "']");
      } });
    seg.setAttribute("data-ev-set", k);
    return h("div", { class: "adm-item" },
      h("div", { class: "adm-item-main" },
        h("p", { class: "adm-item-name", data: { edit: key }, text: name }),
        h("p", { class: "adm-item-meta", text: edf("ev:settings:default", "Default: {choice}", { choice: word(def) }) })),
      h("div", { class: "adm-item-ctl" }, seg),
      cur === def ? null : h("div", { class: "adm-item-acts" },
        resetBtn(name, word(def), back, "[data-ev-set='" + k + "'] [data-value='" + def + "']")));
  }
  function drawingRow(t) {
    var cur = teamStem(t), def = LANDMARK_OF_TEAM[t] || "observatory", area = teamLabel(t);
    var sel = "[data-ev-set='dw:" + t + "']", back = {};
    back[t] = null;
    return h("div", { class: cx("adm-item", ownClass(t)) },
      h("div", { class: "adm-item-lead" },
        h("span", { class: "ev-sw-hue", "aria-hidden": "true" }),
        h("img", { class: "ev-set-mark", src: LANDMARK[cur], alt: dname(cur) })),
      h("div", { class: "adm-item-main" },
        h("p", { class: "adm-item-name", text: area }),
        h("p", { class: "adm-item-meta", text: edf("ev:settings:default", "Default: {choice}", { choice: dname(def) }) })),
      h("div", { class: "adm-item-acts" },
        h("button", { data: { edit: "ev:settings:choose-drawing" }, "data-ev-set": "dw:" + t, class: "btn btn-secondary btn-compact", type: "button",
          text: edt("ev:settings:choose-drawing", "Choose Drawing"),
          "aria-label": edf("ev:settings:choose-drawing-for", "Choose Drawing for {area}", { area: area }),
          on: { click: function () { pickDrawing(t, area, cur, def, sel); } } }),
        cur === def ? null : resetBtn(edf("ev:settings:drawing-for", "Drawing for {area}", { area: area }), dname(def), { drawings: back }, sel)));
  }
  /* THE DRAWINGS AS THE EVENT WIZARD SHOWS THEM — each drawing with its name, in the area's colour, the one in use
     pressed. Picking one saves it and closes the pop-up. */
  function pickDrawing(t, area, cur, def, sel) {
    var title = edf("ev:settings:drawing-for", "Drawing for {area}", { area: area });
    var grid = h("div", { class: "ev-icons", role: "group", "aria-label": title });
    (H().landmarks ? H().landmarks() : []).forEach(function (st) {
      add(grid, h("button", { class: cx("ev-icon", ownClass(t)), type: "button", "aria-pressed": st === cur ? "true" : "false",
        on: { click: function () {
          DLG.close();
          if (st === cur) return;
          var m = {};
          m[t] = st === def ? null : st;
          save({ drawings: m }, sel);
        } } },
        h("img", { src: LANDMARK[st], alt: "", "aria-hidden": "true" }),
        h("span", { class: "nm", text: dname(st) })));
    });
    dialog(title, grid, [closeBtn()], null, { wide: true, icon: "i-image" });
  }
  function sec(key, title, rows) {
    return h("section", { class: "adm-sec" },
      h("h2", { class: "adm-sec-h", data: { edit: key }, text: title }),
      h("div", { class: "adm-list" }, rows));
  }
  /* WHAT A MEMBER WILL SEE — the real card, drawn with the settings as they stand, so a change shows here the moment
     it is saved: the soonest event a member is shown, a highlighted one first so the highlight shows too. */
  var today = todayYMD();
  var shown = (S.events || []).filter(function (e) {
    return e.status === "published" && !(e.publishAt && String(e.publishAt) > today) && String(e.endDate || e.date || "") >= today;
  }).sort(function (a, b) {
    return (b.highlight ? 1 : 0) - (a.highlight ? 1 : 0) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  });
  if (shown.length) {
    add(box, h("section", { class: "adm-sec" },
      h("div", { class: "ev-mp" },
        h("h2", { class: "adm-sec-h", data: { edit: "ev:step-review:what-a-member-will-see" }, text: edt("ev:step-review:what-a-member-will-see", "What a member will see") }),
        eventCard(shown[0], { flat: true }))));
  }
  add(box, sec("ev:settings:cards", edt("ev:settings:cards", "Cards"), [
    row("cardSize", "ev:settings:card-size", edt("ev:settings:card-size", "Card Size")),
    row("highlightStrength", "ev:settings:highlight-strength", edt("ev:settings:highlight-strength", "Highlight Strength")),
    row("watermarkStrength", "ev:settings:watermark-strength", edt("ev:settings:watermark-strength", "Watermark Strength")),
    row("watermarkSize", "ev:settings:watermark-size", edt("ev:settings:watermark-size", "Watermark Size")),
    row("watermarkColour", "ev:settings:watermark-colour", edt("ev:settings:watermark-colour", "Watermark Colour"))]));
  add(box, sec("ev:settings:month", edt("ev:settings:month", "Month"), [
    row("weeklyMeetingsInMonth", "ev:settings:weekly-in-month", edt("ev:settings:weekly-in-month", "Weekly Meetings in the Month")),
    row("weekends", "ev:settings:weekends", edt("ev:settings:weekends", "Weekends"))]));
  add(box, sec("ev:settings:drawings", edt("ev:settings:drawings", "Drawings"), (S.teams || []).map(drawingRow)));
  if (C() && C().sparkleButton) {
    add(box, h("div", { class: "toolbar", role: "toolbar",
        "aria-label": edt("ev:setwiz:toolbar", "Event Settings toolbar") },
      h("span", { class: "spacer" }),
      C().sparkleButton({ label: edt("ev:setwiz:spark", "Event Settings Wizard: change the event settings step by step"),
        onClick: function (ev) { settingsWizard(ev && ev.currentTarget); } })));
  }
  return box;
}


/* RESTORED 3 December 2026 (workflow review verdict C8, UNDO): the combine that deleted
   this wizard and left a link from the screen to itself is reversed. The screen above
   stays the full editor; this wizard is the guided path over the same settings, and
   both write through WRITE.saveSettings. The one change kept from the combine round
   is the worded label on the wizard button above, which now names it as the wizard. */
/* WIZ-4 - THE WIZARD OVER THE EVENT SETTINGS SCREEN (EV-13), on the shared component.
   Every choice the screen has is a step here - the seven settings and one drawing per
   area - with the screen's own choices and defaults, and Reset on a step puts that
   choice back to its default in exactly the shape the screen's Reset saves: the value
   null, which the store reads as the default. Nothing is written until Apply, and Apply
   sends one change through WRITE.saveSettings, the screen's own write, holding only the
   choices that differ from what stands - so finishing the wizard and finishing on the
   screen store the same values for the same answers. */
function settingsWizard(from) {
  var CH = S.settingChoices || {};
  var KEYS = ["cardSize", "highlightStrength", "watermarkStrength", "watermarkSize",
    "watermarkColour", "weeklyMeetingsInMonth", "weekends"];
  var NAMES = {
    cardSize: edt("ev:settings:card-size", "Card Size"),
    highlightStrength: edt("ev:settings:highlight-strength", "Highlight Strength"),
    watermarkStrength: edt("ev:settings:watermark-strength", "Watermark Strength"),
    watermarkSize: edt("ev:settings:watermark-size", "Watermark Size"),
    watermarkColour: edt("ev:settings:watermark-colour", "Watermark Colour"),
    weeklyMeetingsInMonth: edt("ev:settings:weekly-in-month", "Weekly Meetings in the Month"),
    weekends: edt("ev:settings:weekends", "Weekends")
  };
  var QS = {
    cardSize: edt("ev:setwiz:q-card-size", "What size should event cards be?"),
    highlightStrength: edt("ev:setwiz:q-highlight", "How strong should the highlight be on a highlighted event?"),
    watermarkStrength: edt("ev:setwiz:q-wm-strength", "How strong should the watermark be?"),
    watermarkSize: edt("ev:setwiz:q-wm-size", "How big should the watermark be?"),
    watermarkColour: edt("ev:setwiz:q-wm-colour", "What colour should the watermark be?"),
    weeklyMeetingsInMonth: edt("ev:setwiz:q-weekly", "Should weekly meetings appear in the month view?"),
    weekends: edt("ev:setwiz:q-weekends", "How should weekends appear in the month view?")
  };
  function word(v) { return (H().setWord && H().setWord(v)) || String(v); }
  function dname(stem) { return (H().landmarkText && H().landmarkText(stem)) || stem; }
  var state = { drawings: {} };
  KEYS.forEach(function (k) { state[k] = evSet(k); });
  (S.teams || []).forEach(function (t) { state.drawings[t] = teamStem(t); });
  var wiz = null;
  function resetBtn(ariaLabel, fn) {
    return h("button", { data: { edit: "ev:settings:reset" }, class: "btn btn-quiet btn-compact",
      type: "button", text: edt("ev:settings:reset", "Reset"), "aria-label": ariaLabel,
      on: { click: fn } });
  }
  function choiceStep(k) {
    return { tab: NAMES[k], q: QS[k],
      render: function () {
        var seg = C().seg({ label: NAMES[k], value: state[k],
          options: (CH[k] || []).map(function (v) { return { value: v, label: word(v) }; }),
          onChange: function (v) { state[k] = v; } });
        return h("div", {}, seg,
          h("p", { class: "adm-item-meta",
            text: edf("ev:settings:default", "Default: {choice}", { choice: word(EV_SET_DEFAULT[k]) }) }),
          state[k] === EV_SET_DEFAULT[k] ? null : resetBtn(
            edf("ev:settings:reset-to", "Reset {name} to {choice}",
              { name: NAMES[k], choice: word(EV_SET_DEFAULT[k]) }),
            function () { state[k] = EV_SET_DEFAULT[k]; if (wiz) wiz.redraw(); }));
      },
      validate: function () { return null; } };
  }
  var steps = KEYS.filter(function (k) { return CH[k]; }).map(choiceStep);
  steps.push({ tab: edt("ev:settings:drawings", "Drawings"),
    q: edt("ev:setwiz:q-drawings", "Which drawing should stand for each area?"),
    render: function () {
      var box = h("div", {});
      (S.teams || []).forEach(function (t) {
        var def = LANDMARK_OF_TEAM[t] || "observatory";
        var sel = h("select", {
          "aria-label": edf("ev:settings:drawing-for", "Drawing for {area}", { area: teamLabel(t) }) });
        (H().landmarks ? H().landmarks() : []).forEach(function (st) {
          add(sel, h("option", { value: st, selected: st === state.drawings[t] ? "" : null, text: dname(st) }));
        });
        sel.addEventListener("change", function () { state.drawings[t] = sel.value; });
        add(box, h("div", { class: "adm-item" },
          h("div", { class: "adm-item-main" },
            h("p", { class: "adm-item-name", text: teamLabel(t) }),
            h("p", { class: "adm-item-meta",
              text: edf("ev:settings:default", "Default: {choice}", { choice: dname(def) }) })),
          h("div", { class: "adm-item-ctl" }, sel),
          state.drawings[t] === def ? null : h("div", { class: "adm-item-acts" },
            resetBtn(edf("ev:settings:reset-to", "Reset {name} to {choice}",
              { name: edf("ev:settings:drawing-for", "Drawing for {area}", { area: teamLabel(t) }),
                choice: dname(def) }),
              function () { state.drawings[t] = def; if (wiz) wiz.redraw(); }))));
      });
      return box;
    },
    validate: function () { return null; } });
  steps.push({ tab: edt("ev:setwiz:tab-review", "Review"),
    q: edt("ev:setwiz:q-review", "Are these settings right?"),
    render: function () {
      var rows = [];
      KEYS.forEach(function (k) {
        if (!CH[k]) return;
        rows.push(h("b", { text: NAMES[k] }), h("span", { text: word(state[k]) }));
      });
      (S.teams || []).forEach(function (t) {
        rows.push(h("b", { text: edf("ev:settings:drawing-for", "Drawing for {area}", { area: teamLabel(t) }) }),
          h("span", { text: dname(state.drawings[t]) }));
      });
      var box = h("div", {}, h("div", { class: "wiz-rev" }, rows));
      if (!settingsWizardChange(state, CH)) {
        add(box, h("p", { class: "muted", text: edt("ev:setwiz:no-changes", "No Changes Detected") }));
      }
      return box;
    },
    validate: function () { return null; } });
  wiz = C().wizard({
    icon: "i-sliders",
    title: edt("ev:setwiz:title", "Settings Wizard"),
    state: state,
    steps: steps,
    leads: { next: edt("ev:setwiz:lead-next", "Unable to Continue. "),
             apply: edt("ev:setwiz:lead-apply", "Unable to Save Changes. ") },
    onFullForm: function () {},
    apply: { label: edt("ui:wizard:apply-changes", "Apply Changes"),
      onApply: function () {
        var change = settingsWizardChange(state, CH);
        if (!change) return;
        WRITE.saveSettings(change, function (good) {
          if (good) toast(edt("ev:toast:saved", "Saved."));
          render();
        });
      } }
  });
  wiz.open(from);
}
/* The one change object, shared by the wizard's review step (what will change) and its
   Apply (what is sent): every choice that differs from what stands, in the screen's own
   shape - the value, or null where the choice is the default, which is what the screen's
   Reset saves. Null when nothing differs. */
function settingsWizardChange(state, CH) {
  var change = {}, any = false;
  ["cardSize", "highlightStrength", "watermarkStrength", "watermarkSize", "watermarkColour",
   "weeklyMeetingsInMonth", "weekends"].forEach(function (k) {
    if (!CH[k]) return;
    if (state[k] !== evSet(k)) {
      change[k] = state[k] === EV_SET_DEFAULT[k] ? null : state[k];
      any = true;
    }
  });
  var m = {}, mAny = false;
  (S.teams || []).forEach(function (t) {
    var def = LANDMARK_OF_TEAM[t] || "observatory";
    if (state.drawings[t] !== teamStem(t)) {
      m[t] = state.drawings[t] === def ? null : state.drawings[t];
      mAny = true;
    }
  });
  if (mAny) { change.drawings = m; any = true; }
  return any ? change : null;
}

/* ---- saved rooms (EV-14) ------------------------------------------------------
   His answer of 7 Oct 2026: "saved rooms you pick instead of typing". The list a director picks from in the
   Event Wizard. Renaming or deleting a room changes the list, never an event: an event keeps the words it was
   saved with, so the count beside each room is how many events name it today. */
function roomsBlock() {
  var box = h("div", {});
  var nw = h("input", { type: "text", class: "adm-w-med", id: "ev-new-room" });
  function addRoom() {
    var v = nw.value.trim();
    if (!v) return;
    WRITE.saveRooms((S.rooms || []).concat([v]), function () { toast(edf("ev:toast:room-saved", "“{room}” saved.", { room: v })); render(); });
  }
  nw.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addRoom(); } });
  add(box, h("div", { class: "adm-bar" },
    h("button", { class: "btn btn-primary btn-compact", type: "button", on: { click: addRoom } },
      edt("ev:rooms-block:add-room", "Add Room")),
    h("label", { class: "adm-pair", for: "ev-new-room" },
      h("span", { class: "adm-pair-l", data: { edit: "ev:rooms-block:new-room" }, text: edt("ev:rooms-block:new-room", "New Room") }), nw)));
  var list = h("div", { class: "adm-list" });
  add(box, list);
  (S.rooms || []).forEach(function (r, idx) {
    var n = S.events.filter(function (e) { return String(e.location || "").trim().toLowerCase() === r.toLowerCase(); }).length;
    /* a room's row is keyed by its name, so the open row follows the room and not its place in the list */
    var k = "m:" + r.toLowerCase(), open = taxIsOpen(k);
    var uses = h("span", { class: "adm-item-meta", text: n === 1 ? edt("ev:tax:one-event", "1 event") : edf("ev:tax:n-events", "{n} events", { n: n }) });
    var head;
    if (open) {
      var nm = h("input", { class: "nm adm-w-med", type: "text", value: r, "data-fid": k + ":name", "aria-label": edf("ev:rooms-block:name-of", "Name of {room}", { room: r }) });
      nm.addEventListener("change", function () {
        var v = nm.value.trim();
        if (!v || v === r) { nm.value = r; return; }
        var next = S.rooms.slice(); next[idx] = v;
        S.taxOpen = "m:" + v.toLowerCase();
        WRITE.saveRooms(next, function () { render(); taxFocus(S.taxOpen + ":name"); });
      });
      head = h("div", { class: "adm-item-head" }, nm, uses);
    } else head = h("div", { class: "adm-item-head" }, h("span", { class: "adm-item-name", text: r }), uses);
    add(list, h("div", { class: cx("adm-item", open && "is-open") },
      h("div", { class: "adm-item-main" }, head),
      h("div", { class: "adm-item-acts" }, taxEditBtn(k, r),
        h("button", { data: { edit: "ev:rooms-block:delete" }, class: "btn btn-quiet btn-compact adm-danger", type: "button",
          text: edt("ev:rooms-block:delete", "Delete"), "aria-label": edf("ev:rooms-block:delete-room", "Delete {room}", { room: r }),
          on: { click: function () {
            WRITE.saveRooms(S.rooms.filter(function (x, j) { return j !== idx; }), function () { toast(edt("ev:toast:deleted", "Deleted.")); render(); });
          } } }))));
  });
  if (!(S.rooms || []).length) add(list, h("p", { class: "adm-empty", data: { edit: "ev:rooms-block:none" }, text: edt("ev:rooms-block:none", "No Saved Rooms") }));
  return box;
}

function newRoleFlow(seed, done) {
  var body = h("div", {});
  var nameI = h("input", { type: "text", value: seed || "", id: "ev-newrole-name" });
  add(body, section(edt("ev:new-role-flow:name", "Name"), nameI, { key: "ev:new-role-flow:name", for: "ev-newrole-name" }));
  var msg = h("div", {}); add(body, msg);
  function check() {
    clear(msg);
    var v = nameI.value.trim().toLowerCase();
    if (!v) return;
    var near = S.roles.filter(function (r) { return r.label.toLowerCase().indexOf(v) >= 0 || v.indexOf(r.label.toLowerCase()) >= 0; });
    if (near.length) add(msg, h("p", { class: "msg-warn",
      text: edf("ev:new-role-flow-check:there-is-already-a-role-called", "There is already a role called {v}.", { v: near.map(function (r) { return r.label; }).join(" and ") }) }));
  }
  nameI.addEventListener("input", check);
  var create = h("button", { data: { edit: "ev:new-role-flow:create-and-use-it" }, class: "btn btn-primary", type: "button", text: edt("ev:new-role-flow:create-and-use-it", "Create and Use It"),
    on: { click: function () {
      var label = nameI.value.trim();
      clear(msg);
      if (!label) { add(msg, h("p", { class: "msg-error", role: "alert", text: fmt("srv:ev:role-needs-a-name", "Unable to Create. Give the role a name.") })); return; }
      if (S.roles.length >= 30) {
        add(msg, h("p", { class: "msg-error", role: "alert",
          text: fmt("srv:ev:role-already-thirty", "Unable to Create. There are already 30 event roles. Hide one you no longer use first.") }));
        return;
      }
      var id = label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 40) || ("r" + S.roles.length);
      var rec = { id: id, label: label, hidden: false };
      WRITE.addRole(rec);
      toast(edf("ev:toast:type-added", "“{name}” added.", { name: label }));
      if (WIZ) { drawWizard(); done(rec); wizReturnFocus(); } else { DLG.close(); done(rec); }
    } } });
  var cancel = h("button", { data: { edit: "ev:new-role-flow:cancel" }, class: "btn btn-quiet", type: "button", text: edt("ev:new-role-flow:cancel", "Cancel"),
    on: { click: function () { if (WIZ) { drawWizard(); wizReturnFocus(); } else DLG.close(); } } });
  dialog(edt("ev:new-role-flow:new-event-role", "New event role"), body, [cancel, create], null, { key: "ev:new-role-flow:new-event-role", wide: true, roomy: true });
  nameI.focus();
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
  /* AD4OCT-7: the bar, then lead · main · acts rows. The facts are one wrapping line under the
     team's name and a group's lead message is a line of its own inside main, so nothing runs under
     the actions — the old row was a run of nowrap spans and clipped "Open Wellness & Support" to
     "Oper" at the card's edge. */
  add(box, h("div", { class: "adm-bar" },
    h("button", { class: "btn btn-primary btn-compact", type: "button", "data-key": "events:act:addweekly",
      on: { click: function () { editWeekly(null); } } },
      edt("ev:weekly-block:new-weekly-meeting", "Add Weekly Meeting")),
    h("button", { class: "btn btn-secondary btn-compact", type: "button", "data-key": "events:act:addrepeat",
      on: { click: function () { openWizard(null, { repeat: true }); } } },
      edt("ev:weekly-block:new-repeating-event", "Add Repeating Event"))));
  var list = h("div", { class: "adm-list" });
  add(box, list);
  S.weekly.forEach(function (w) {
    var a = t12(w.start), b = t12(w.end);
    var L = psgLead(w);
    var meta = h("p", { class: "adm-item-meta" },
      /* THE THIRD RENDER SITE OF ev:wk:when, and it was the one nobody keyed. The hero card and
         the peek card both went through the template on 29 August; this row assembled the same
         sentence by hand, so the admin screen showed thirteen meetings whose words no route
         could reach. Same words, same meaning, ONE key. */
      h("span", { text: edf("ev:wk:when", "{day}s, {from} to {to}", {
        day: w.day, from: a ? a.h + " " + a.ap : "", to: b ? b.h + " " + b.ap : "" }) }),
      h("span", { text: w.where }),
      w.until ? h("span", { text: edf("ev:weekly-block:ends-on", "Ends {date}", { date: wkDateShown(w.until) }) }) : null,
      L ? (L.state === "assigned" ? h("span", { text: edf("ev:weekly-block:lead", "Lead: {name}", { name: L.name }) }) : null)
        : h("span", {
          text: personName(w.lead)
            ? (w.leadConfirmed ? edf("ev:weekly-block:lead", "Lead: {name}", { name: personName(w.lead) })
                               : edf("ev:weekly-block:lead-not-confirmed", "Lead: {name} · not confirmed", { name: personName(w.lead) }))
            : edt("ev:wk:no-lead", "No lead set"),
          data: personName(w.lead) ? null : { edit: "ev:wk:no-lead" } }),
      /* ===== EVW-3 — WHO IS ON IT, on the group's own row.
         Only for a peer support group, because only a peer support group is staffed from the
         roster. It is a fact, not a control: nothing here is editable, because the person's
         own record is what says it. */
      (w.kind === "psg" ? (function () {
        var on = (S.psgStaff && S.psgStaff[w.id]) || [];
        return h("span", { text: on.length
          ? (on.length + (on.length === 1 ? " person: " : " people: ") + on.map(function (p) { return p.name; }).join(", "))
          : edt("ev:wk:nobody-on-group", "Nobody is on this group"),
          data: on.length ? null : { edit: "ev:wk:nobody-on-group" } });
      })() : null));
    add(list, h("div", { class: cx("adm-item", ownClass(w.team)) },
      h("div", { class: "adm-item-lead" }, h("span", { class: "ev-sw-hue", "aria-hidden": "true" })),
      h("div", { class: "adm-item-main" },
        h("p", { class: "adm-item-name", text: w.dir }),
        w.hidden ? h("span", { class: "wk-adm-tag", data: { edit: "ev:weekly-block:hidden" },
          text: edt("ev:weekly-block:hidden", "Hidden") }) : null,
        meta,
        /* a group's lead contact comes from Wellness & Support (AD4OCT-5); when it cannot be read
           off one director, the message and the way to fix it are a line of their own */
        (L && L.state !== "assigned") ? h("p", { class: cx(L.state !== "loading" && "ev-lead-warn", "adm-item-note") },
          psgLeadText(L), L.state === "loading" ? null : [" ", psgFixLink()]) : null),
      h("div", { class: "adm-item-acts" },
        /* a group's lead contact is set in Wellness & Support (AD4OCT-5), so the button is for meetings only */
        w.kind === "psg" ? null : h("button", { data: { edit: "ev:weekly-block:lead-contact" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:weekly-block:lead-contact", "Lead Contact"),
          on: { click: function () { editLead(w); } } }),
        h("button", { data: { edit: "ev:weekly-block:edit" }, class: "btn btn-quiet btn-compact", type: "button", text: edt("ev:weekly-block:edit", "Edit"),
          on: { click: function () { editWeekly(w); } } }))));
  });
  if (!S.weekly.length) add(list, h("p", { data: { edit: "ev:weekly-block:no-weekly-meetings-yet" }, class: "adm-empty", text: edt("ev:weekly-block:no-weekly-meetings-yet", "No weekly meetings yet.") }));
  /* EVW-3 — WHAT MATCHED NOTHING, BY NAME. Never guessed onto the nearest group: a person
     filed under a group nobody put them on is worse than a person visibly unfiled. */
  if (S.psgUnresolved && S.psgUnresolved.length) {
    add(list, h("p", { class: "msg-warn", text: S.psgUnresolved.length === 1
      ? (edf("ev:weekly-block:one-person-s-group-does-not", "One person's group does not match any that exist: {name} ({typed}).", { name: S.psgUnresolved[0].name, typed: S.psgUnresolved[0].typed }))
      : (edf("ev:weekly-block:people-have-a-group-that-does", "{psgUnresolvedCount} people have a group that does not match any that exist: {v}.", { psgUnresolvedCount: S.psgUnresolved.length, v: S.psgUnresolved.slice(0, 8).map(function (p) { return p.name + " (" + p.typed + ")"; }).join(", ") })) }));
  }
  return box;
}

/* ADD OR EDIT ONE. Same dialog for both — a new meeting is an empty one, which
   is the rule the event wizard already follows. Every field on the record and
   nothing that is not on it. */
function editWeekly(existing) {
  var w = existing ? JSON.parse(JSON.stringify(existing))
    : { id: "", team: AREA_TEAM[S.myArea] || "other", dir: "", day: "Monday",
        start: "", end: "", where: "", lead: "", leadConfirmed: false, agendas: "", hidden: false, until: "" };
  var box = h("div", {});
  var msg = h("div", {});

  var dirI = h("input", { type: "text", value: w.dir || "" });
  dirI.addEventListener("input", function () { w.dir = dirI.value; });
  add(box, frow(edt("ev:edit-weekly:team-name", "Team name"), dirI, null, "ev:edit-weekly:team-name"));

  var teamS = h("select", {});
  DEMO.teams.forEach(function (id) {
    add(teamS, h("option", { value: id, selected: id === w.team ? "" : null, text: teamLabel(id) }));
  });
  teamS.addEventListener("change", function () { w.team = teamS.value; });
  add(box, frow(edt("ev:edit-weekly:owning-area", "Owning Area"), teamS, null, "ev:edit-weekly:owning-area"));

  var dayS = h("select", {});
  DOW_FULL.forEach(function (d) {
    add(dayS, h("option", { value: d, selected: d === w.day ? "" : null, text: d }));
  });
  dayS.addEventListener("change", function () { w.day = dayS.value; });
  add(box, frow(edt("ev:edit-weekly:day", "Day"), dayS, null, "ev:edit-weekly:day"));

  var st = h("input", { type: "time", value: w.start || "" });
  st.addEventListener("input", function () { w.start = st.value; });
  add(box, frow(edt("ev:edit-weekly:starts", "Starts"), st, null, "ev:edit-weekly:starts"));
  var en = h("input", { type: "time", value: w.end || "" });
  en.addEventListener("input", function () { w.end = en.value; });
  add(box, frow(edt("ev:edit-weekly:ends", "Ends"), en, null, "ev:edit-weekly:ends"));

  var wh = h("input", { type: "text", value: w.where || "" });
  wh.addEventListener("input", function () { w.where = wh.value; });
  add(box, frow(edt("ev:edit-weekly:where", "Where"), wh, null, "ev:edit-weekly:where"));

  /* AD2-3 — the meeting's own agenda link, the one its Open Agenda opens. type="url" for the keyboard only: the rule
     is checked in code below, so the approved sentence prints instead of the browser's own. */
  var ag = h("input", { type: "url", inputmode: "url", value: w.agendas || "", placeholder: "https://" });
  ag.addEventListener("input", function () { w.agendas = ag.value.trim(); });
  add(box, frow(edt("ev:edit-weekly:agenda", "Agenda link"), ag, null, "ev:edit-weekly:agenda"));

  /* WM-1 (11 November 2026) — the optional end date. Blank means the meeting runs on;
     a date means it is drawn up to and including that date, and not after. */
  var un = h("input", { type: "date", value: w.until || "" });
  un.addEventListener("input", function () { w.until = un.value; });
  add(box, frow(edt("ev:edit-weekly:ends-on", "Ends on"), un, null, "ev:edit-weekly:ends-on"));

  /* SKIPPED DATES: the days a peer support group does not meet, sent to the public website as `skip`. Each must
     fall on the group's day; the server refuses any other in the same words (skipProblem, netlify/actions/events.mjs). */
  var skipWrong = function (d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
    var t = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
    if (!t || t.toISOString().slice(0, 10) !== m[0]) return edf("ev:edit-weekly:skip-not-date", 'Unable to Save. "{typed}" is not a date. Write it as 2026-11-09.', { typed: String(d || "") });
    var dow = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][t.getUTCDay()];
    return dow === w.day ? "" : edf("ev:edit-weekly:skip-wrong-day", "Unable to Save. {date} is not a {day}. Choose a {day}.", { date: d, day: w.day });
  };
  if (w.kind === "psg") {
    w.skip = Array.isArray(w.skip) ? w.skip.slice() : [];
    var skipList = h("ul", { class: "ev-skip-list" });
    var skipMsg = h("div", {});
    var paintSkips = function () {
      clear(skipList);
      w.skip.slice().sort().forEach(function (d) {
        var p = d.split("-").map(Number);
        var shown = new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
        add(skipList, h("li", {}, h("span", { text: shown }), " ",
          h("button", { type: "button", class: "btn btn-ghost btn-sm", text: edt("ev:edit-weekly:skip-remove", "Remove"),
            "aria-label": edf("ev:edit-weekly:skip-remove-label", "Remove {date}", { date: shown }),
            on: { click: function () { w.skip = w.skip.filter(function (x) { return x !== d; }); paintSkips(); } } })));
      });
    };
    var skipI = h("input", { type: "date" });
    var skipAdd = h("button", { type: "button", class: "btn btn-sm", text: edt("ev:edit-weekly:skip-add", "Add Date"), on: { click: function () {
      clear(skipMsg);
      var d = skipI.value, wrong = skipWrong(d);
      if (wrong) { add(skipMsg, h("p", { class: "msg-error", role: "alert", text: wrong })); return; }
      if (w.skip.indexOf(d) === -1) w.skip.push(d);
      skipI.value = "";
      paintSkips();
    } } });
    add(box, frow(edt("ev:edit-weekly:skipped-dates", "Skipped dates"), h("span", { class: "ev-skip-add" }, skipI, " ", skipAdd), null, "ev:edit-weekly:skipped-dates"));
    add(box, skipMsg);
    add(box, skipList);
    paintSkips();
  }

  if (w.kind === "psg") {
    /* a group's lead contact is not chosen here — it follows Wellness & Support */
    var L = psgLead(w);
    add(box, frow(edt("ev:edit-weekly:lead-contact", "Lead contact"), h("p", { class: "ev-lead-ro" }, psgLeadText(L), " ", psgFixLink()), null, "ev:edit-weekly:lead-contact"));
  } else {
  var leadS = h("select", {});
  add(leadS, h("option", { data: { edit: "ev:edit-weekly:not-set" }, value: "", selected: w.lead ? null : "", text: edt("ev:edit-weekly:not-set", "Not set") }));
  DEMO.people.forEach(function (pp) {
    add(leadS, h("option", { value: pp.email, selected: pp.email === w.lead ? "" : null, text: pp.name }));
  });
  leadS.addEventListener("change", function () { w.lead = leadS.value; w.leadConfirmed = !!leadS.value; });
  add(box, frow(edt("ev:edit-weekly:lead-contact", "Lead contact"), leadS, null, "ev:edit-weekly:lead-contact"));
  }
  /* WM-1 (11 November 2026) — hide and restore, in the editor, under the site's standing
     rule: hidden, never deleted. The choice is part of the edited copy, like every other
     field here, and lands when the meeting is saved. */
  var hideBox = h("span", {});
  function paintHide() {
    clear(hideBox);
    /* the module add() takes one child; several children go through h(), as the skip row does */
    add(hideBox, h("span", {},
      h("span", { text: w.hidden ? edt("ev:edit-weekly:is-hidden", "Hidden") : edt("ev:edit-weekly:is-shown", "Shown") }),
      " ",
      h("button", { type: "button", class: "btn btn-secondary btn-compact",
        text: w.hidden ? edt("ev:edit-weekly:restore", "Restore Meeting") : edt("ev:edit-weekly:hide", "Hide Meeting"),
        on: { click: function () { w.hidden = !w.hidden; paintHide(); } } })));
  }
  paintHide();
  add(box, frow(edt("ev:edit-weekly:visibility", "Visibility"), hideBox, null, "ev:edit-weekly:visibility"));
  add(box, msg);

  var save = h("button", { data: { edit: (existing) ? "ev:edit-weekly:save" : "ev:edit-weekly:create" }, class: "btn btn-primary", type: "button", text: existing ? edt("ev:edit-weekly:save", "Save") : edt("ev:edit-weekly:create", "Create"),
    on: { click: function () {
      clear(msg);
      if (!String(w.dir || "").trim()) {
        add(msg, h("p", { data: { edit: "ev:edit-weekly-click:unable-to-save-give-the-meeting" }, class: "msg-error", role: "alert", text: edt("ev:edit-weekly-click:unable-to-save-give-the-meeting", "Unable to Save. Give the meeting a team name.") }));
        return;
      }
      if (!String(w.where || "").trim()) {
        add(msg, h("p", { data: { edit: "ev:edit-weekly-click:unable-to-save-say-where-it" }, class: "msg-error", role: "alert", text: edt("ev:edit-weekly-click:unable-to-save-say-where-it", "Unable to Save. Say where it meets.") }));
        return;
      }
      if (w.start && w.end && w.end <= w.start) {
        add(msg, h("p", { data: { edit: "ev:edit-weekly-click:end-after-start" }, class: "msg-error", role: "alert", text: edt("ev:edit-weekly-click:end-after-start", "Unable to Save. End time must be after start time.") }));
        en.focus();
        return;
      }
      if (w.agendas && !/^https:\/\/\S+$/i.test(w.agendas)) {
        add(msg, h("p", { data: { edit: "ev:edit-weekly-click:agenda-https" }, class: "msg-error", role: "alert",
          text: edt("ev:edit-weekly-click:agenda-https", "Unable to Save. An agenda link must begin with https://.") }));
        return;
      }
      if (w.until) {
        var um = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w.until);
        var ut = um ? new Date(Date.UTC(Number(um[1]), Number(um[2]) - 1, Number(um[3]))) : null;
        if (!ut || ut.toISOString().slice(0, 10) !== um[0]) {
          add(msg, h("p", { class: "msg-error", role: "alert",
            text: edf("ev:edit-weekly:until-not-date", 'Unable to Save. "{typed}" is not a date. Write it as 2026-12-11.', { typed: w.until }) }));
          return;
        }
      }
      /* only dates added in this dialog are judged: a stored one is the server's to keep (skipProblem's `kept`) */
      var stored = (existing && Array.isArray(existing.skip)) ? existing.skip : [];
      var skipBad = (w.skip || []).filter(function (d) { return stored.indexOf(d) === -1; }).map(skipWrong).filter(Boolean)[0];
      if (skipBad) {
        add(msg, h("p", { class: "msg-error", role: "alert", text: skipBad }));
        return;
      }
      if (!w.id) w.id = "wk" + Math.random().toString(36).slice(2, 8);
      WRITE.saveWeekly(w);
      DLG.close();
      toast(existing ? edt("ev:edit-weekly-click:saved", "Saved.") : edt("ev:edit-weekly-click:weekly-meeting-created", "Weekly meeting created."));
      render();
    } } });
  dialog(existing ? edf("ev:edit-weekly:edit", "Edit {dir}", { dir: w.dir || "weekly meeting" }) : edt("ev:edit-weekly:new-weekly-meeting", "New weekly meeting"),
    box, [save, closeBtn(edt("ev:edit-weekly:cancel", "Cancel"), "ev:edit-weekly:cancel")], null, { roomy: true });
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
/* EVW-2 — `csv` is both sheets now: { csv, weeklyCsv }. */
var BULK = { step: 1, csv: null, name: "", res: null, busy: false, msg: "", bad: false, agreed: false };

function bulkCard() {
  if (!isSuper()) {
    /* GATED, NOT HIDDEN. Every action behind it is tier "admin" on the server
       except adminImportEvents, which is super — so a director who comes
       looking is told where it went rather than finding an empty card. */
    return h("p", { data: { edit: "ev:bulk-card:adding-or-changing-many-events-at" }, class: "msg-warn",
      text: edt("ev:bulk-card:adding-or-changing-many-events-at", "Adding or changing many events at once with a spreadsheet is held with super admins. Ask one of them.") });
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
      state === "done" ? h("button", { data: { edit: "ev:bulk-card-step:change" }, class: "btn btn-quiet btn-compact", type: "button", text: edt("ev:bulk-card-step:change", "Change"),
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
    add(box, step(1, edt("ev:bulk-card-build:download", "Download"), null,
      function () {
        var wrap = h("div", { class: "confirm-actions" });
        add(wrap, h("button", { data: { edit: (BULK.busy) ? "ev:bulk-card-build:preparing" : "ev:bulk-card-build:download-the-workbook" }, class: "btn btn-primary btn-compact", type: "button", "data-key": "events:bulk:dl-xlsx",
          text: BULK.busy ? edt("ev:bulk-card-build:preparing", "Preparing…") : edt("ev:bulk-card-build:download-the-workbook", "Download the workbook"),
          disabled: BULK.busy ? "" : null,
          on: { click: function () { download("xlsx"); } } }));
        add(wrap, h("button", { data: { edit: "ev:bulk-card-build:download-a-csv-instead" }, class: "btn btn-secondary btn-compact", type: "button", "data-key": "events:bulk:dl-csv",
          text: edt("ev:bulk-card-build:download-a-csv-instead", "Download a CSV instead"),
          disabled: BULK.busy ? "" : null,
          on: { click: function () { download("csv"); } } }));
        add(wrap, h("button", { data: { edit: "ev:bulk-card-build:skip-to-upload" }, class: "btn btn-quiet btn-compact", type: "button",
          text: edt("ev:bulk-card-build:skip-to-upload", "Skip to upload"),
          on: { click: function () { BULK.step = 2; paint(); } } }));
        return wrap;
      }));

    /* ---- 2 · UPLOAD ---------------------------------------------------- */
    add(box, step(2, edt("ev:bulk-card-build:upload", "Upload"),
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
          h("span", { data: { edit: (BULK.busy) ? "ev:bulk-card-build:reading" : "ev:bulk-card-build:choose-a-file-or-drop-one" }, class: "t", text: BULK.busy ? edt("ev:bulk-card-build:reading", "Reading…") : edt("ev:bulk-card-build:choose-a-file-or-drop-one", "Choose a file, or drop one here") }),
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
        /* PASTE ROWS (EV-11, his answer of 7 Oct 2026). The second way in, and an add-only one: a pasted row is always
           a new event, never a change to one already on the site, so a few rows are safe here where a file of a few
           rows would replace the whole list. */
        var ta = h("textarea", { id: "ev-bulk-paste", class: "ev-paste", rows: "5", spellcheck: "false" });
        ta.value = BULK.pasteText || "";
        ta.addEventListener("input", function () { BULK.pasteText = ta.value; });
        add(wrap, h("label", { class: "wiz-lab ev-paste-l", for: "ev-bulk-paste", data: { edit: "ev:bulk-card-build:or-paste-rows" },
          text: edt("ev:bulk-card-build:or-paste-rows", "Or Paste Rows") }));
        add(wrap, ta);
        add(wrap, h("div", { class: "confirm-actions" },
          h("button", { data: { edit: "ev:bulk-card-build:check-the-rows" }, class: "btn btn-secondary btn-compact", type: "button",
            text: edt("ev:bulk-card-build:check-the-rows", "Check The Rows"), disabled: BULK.busy ? "" : null,
            on: { click: function () { checkPaste(ta.value); } } })));
        return wrap;
      }));

    /* ---- 3 · CHECK ----------------------------------------------------- */
    add(box, step(3, edt("ev:bulk-card-build:verification", "Verification"), null, function () { return BULK.paste ? pasteReview() : reviewBlock(); }));

    /* ---- 4 · IMPORT ---------------------------------------------------- */
    add(box, step(4, edt("ev:bulk-card-build:import", "Import"), null, function () { return h("div", {}); }));

    if (BULK.msg) add(box, h("p", { class: BULK.bad ? "msg-error" : "msg-ok",
      role: BULK.bad ? "alert" : null, text: BULK.msg }));

    add(box, versionsFold());

    /* WIZ-3 - THE SPARKLE AT THE FOOT, in a bottom toolbar as on the Settings
       screen, and it is the only way into the Bulk Add Wizard from here. The
       card behind it is the full form; the wizard's "Use The Full Form" lands
       back on it. */
    if (C() && C().sparkleButton) {
      add(box, h("div", { class: "toolbar", role: "toolbar",
          "aria-label": edt("ev:bulkwiz:toolbar", "Bulk Add toolbar") },
        h("span", { class: "spacer" }),
        C().sparkleButton({ label: edt("ev:bulkwiz:spark", "Add or change many events step by step"),
          onClick: function (ev) { bulkWizard(ev && ev.currentTarget); } })));
    }
  }

  /* ---- the download, and it produces real bytes ------------------------ */
  function download(kind) {
    BULK.busy = true; say(edt("ev:download:preparing-the-file", "Preparing the file…"));
    return WRITE.fileCsv().then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) { say((r && r.error) || edt("ev:download:unable-to-build-the-file-try", "Unable to build the file. Try again."), true); return; }
      if (kind === "csv") {
        saveBlob("badger-supports-events.csv", r.csv, "text/csv");
        say(r.rows + (r.rows === 1 ? edt("ev:download:row-downloaded", " row downloaded.") : edt("ev:download:rows-downloaded", " rows downloaded.")));
        return;
      }
      /* THE WORKBOOK, or an honest fallback. A browser that cannot build one
         gets told to take the CSV rather than a button that quietly does
         nothing — which is the defect this whole card exists to close. */
      WRITE.fileWorkbook(r).then(function (bytes) {
        if (!bytes) { say(edt("ev:download:unable-to-build-the-workbook-here", "Unable to build the workbook here. Download the CSV instead — it has the same rows."), true); return; }
        saveBlob("badger-supports-events.xlsx", bytes,
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        say(r.rows + (r.rows === 1 ? edt("ev:download:row-downloaded", " row downloaded.") : edt("ev:download:rows-downloaded", " rows downloaded.")));
      }, function () {
        say(edt("ev:download:unable-to-build-the-workbook-here", "Unable to build the workbook here. Download the CSV instead — it has the same rows."), true);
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
    BULK.busy = true; BULK.name = f.name || ""; say(edf("ev:bulk-card-read:reading", "Reading {name}…", { name: BULK.name }));
    return WRITE.fileRead(f).then(function (csv) {
      BULK.csv = csv; BULK.agreed = false;
      say(edt("ev:bulk-card-read:checking-the-rows", "Checking the rows…"));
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
        say((r && r.error) || edt("ev:bulk-card-read:unable-to-read-that-file", "Unable to read that file."), true);
        return;
      }
      BULK.res = r.preview; BULK.paste = null; BULK.step = 3; say("");
    }, function (err) {
      BULK.busy = false; BULK.csv = null; BULK.step = 2;
      say(String((err && err.message) || err) ||
        edt("ev:bulk-card-read:unable-to-read-that-workbook-save", "Unable to read that workbook. Save it as .xlsx from Excel, or upload a CSV."), true);
    });
  }

  /* ---- PASTED ROWS (EV-11): check, show, add -------------------------------- */
  function checkPaste(text) {
    if (!String(text || "").trim()) { say(edt("ev:paste:paste-at-least-one-row", "Unable to Check. Paste at least one row."), true); return; }
    BULK.busy = true; BULK.pasteText = text; say(edt("ev:bulk-card-read:checking-the-rows", "Checking the rows…"));
    return WRITE.pasteCheck(text).then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) { BULK.paste = null; BULK.step = 2; say((r && r.error) || edt("ev:paste:unable-to-check", "Unable to check those rows."), true); return; }
      BULK.paste = { text: text, res: r.preview }; BULK.csv = null; BULK.res = null; BULK.step = 3; say("");
    });
  }
  function pasteReview(inWiz) {
    var pv = BULK.paste.res, wrap = h("div", {}), nAdd = pv.added.length, nSkip = pv.skipped.length;
    var tot = h("div", { class: "ev-bulk-tot" });
    add(tot, h("div", { class: cx("ev-tot", "tot-add", !nAdd && "is-zero") },
      h("span", { class: "n", text: String(nAdd) }),
      h("span", { class: "l", data: { edit: "ev:paste:will-be-added" }, text: edt("ev:paste:will-be-added", "will be added") })));
    add(tot, h("div", { class: cx("ev-tot", "tot-rm", !nSkip && "is-zero") },
      h("span", { class: "n", text: String(nSkip) }),
      h("span", { class: "l", data: { edit: "ev:paste:skipped" }, text: edt("ev:paste:skipped", "skipped") })));
    add(wrap, tot);
    if (nAdd) {
      var ul = h("ul", { class: "ev-blist" });
      pv.added.forEach(function (x) { var q = ymd(x.date); add(ul, h("li", { text: x.name + (q ? " · " + DOW[dowOf(q)] + " " + q.d + " " + MONTH[q.mo - 1].slice(0, 3) : "") })); });
      add(wrap, h("details", { class: "ev-bfold add", open: "" },
        h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
          h("span", { text: nAdd === 1 ? edt("ev:paste:one-to-add", "1 to add") : edf("ev:paste:n-to-add", "{n} to add", { n: nAdd }) })), ul));
    }
    if (nSkip) {
      /* A REASON ON EVERY ROW IT SKIPS, in the server's own words — the sentence the file path would have refused with. */
      var sl = h("ul", { class: "ev-blist ev-skips" });
      pv.skipped.forEach(function (x) { add(sl, h("li", {}, h("b", { text: x.name || "—" }), h("span", { text: " · " + x.reason }))); });
      add(wrap, h("details", { class: "ev-bfold rm", open: "" },
        h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
          h("span", { text: nSkip === 1 ? edt("ev:paste:one-skipped", "1 skipped") : edf("ev:paste:n-skipped", "{n} skipped", { n: nSkip }) })), sl));
    }
    if ((pv.contactsNotFound || []).length) {
      add(wrap, h("p", { class: "msg-warn", text: edf("ev:paste:contacts-kept", "Saved as typed, not on the roster: {list}", {
        list: pv.contactsNotFound.map(function (c) { return c.typed; }).join(", ") }) }));
    }
    var go = h("button", { class: "btn btn-primary ev-primary", type: "button",
      text: BULK.busy ? edt("ev:paste:adding", "Adding…")
        : nAdd === 1 ? edt("ev:paste:add-one", "Add 1 Event") : edf("ev:paste:add-n", "Add {n} Events", { n: nAdd }),
      disabled: (BULK.busy || !nAdd) ? "" : null, on: { click: applyPaste } });
    /* In the Bulk Add Wizard this row stays off: the wizard's Apply is the import. */
    if (!inWiz) add(wrap, h("div", { class: "ev-step-acts" }, go,
      h("button", { data: { edit: "ev:review-block:cancel" }, class: "btn btn-quiet", type: "button", text: edt("ev:review-block:cancel", "Cancel"),
        on: { click: function () { BULK.paste = null; BULK.step = 2; say(edt("ev:paste:nothing-was-added", "Nothing was added.")); } } })));
    return wrap;
  }
  function applyPaste() {
    BULK.busy = true; say(edt("ev:paste:adding", "Adding…"));
    WRITE.pasteApply(BULK.paste.text).then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) { say((r && r.error) || edt("ev:paste:unable-to-add", "Unable to Add. Nothing was changed."), true); return; }
      BULK.paste = null; BULK.pasteText = ""; BULK.step = 4;
      say(edf("ev:paste:added-saved-as-version", "Added {n}.",
        { n: r.added, version: r.version == null ? "—" : r.version }));
      render();
    });
  }

  /* THE PREVIEW'S TOTAL, counted one way. reviewBlock words its Import button
     with it and the Bulk Add Wizard's Verification step refuses an empty import
     with it; two counters would drift apart. */
  function bulkTotal(pv) {
    var n = pv.added.length + pv.changed.length + pv.removed.length;
    var wk = pv.weekly || { added: [], changed: [], removed: [] };
    n += wk.added.length + wk.changed.length + wk.removed.length;
    ["types", "roles"].forEach(function (k) {
      var t = pv[k];
      if (t) n += t.added.length + t.changed.length + t.removed.length + t.hidden.length + t.shown.length;
    });
    return n;
  }

  /* ---- step 4's body: what the file will actually do ------------------- */
  function reviewBlock(inWiz) {
    var pv = BULK.res, wrap = h("div", {});
    if (!pv) { add(wrap, h("p", { data: { edit: "ev:review-block:nothing-has-been-uploaded-yet" }, class: "msg-warn", text: edt("ev:review-block:nothing-has-been-uploaded-yet", "Nothing has been uploaded yet.") })); return wrap; }

    var nAdd = pv.added.length, nCh = pv.changed.length, nRm = pv.removed.length;
    function evwTotal() { return bulkTotal(pv); }
    if (!evwTotal()) {
      add(wrap, h("p", { data: { edit: "ev:review-block:no-changes-detected" }, class: "msg-ok", text: edt("ev:review-block:no-changes-detected", "No Changes Detected.") }));
      add(wrap, h("div", { class: "ev-step-acts" },
        h("button", { data: { edit: "ev:review-block:upload-a-different-file" }, class: "btn btn-secondary", type: "button", text: edt("ev:review-block:upload-a-different-file", "Upload A Different File"),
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
      if (names.length > 200) add(ul, h("li", { class: "more" }, h("button", { class: "ev-date-chip more", type: "button", text: edf("ev:names-fold:more-not-listed", "{number} more not listed.", { number: names.length - 200 }) })));
      add(d, ul);
      return d;
    }
    add(wrap, namesFold("added", "add", pv.added));
    add(wrap, namesFold("changed", "ch", pv.changed, function (c) {
      return c.name + " — " + c.fields.map(colWord).join(", ");
    }));
    add(wrap, namesFold("removed", "rm", pv.removed));

    /* ===== EVW-2 — THE WEEKLY SHEETS GET THEIR OWN THREE FOLDS.
       Not folded into the event counts: "3 removed" meaning two craft nights and a peer
       support group is the kind of number somebody agrees to without reading. */
    var wk = pv.weekly;
    if (wk && (wk.added.length || wk.changed.length || wk.removed.length)) {
      add(wrap, h("h4", { data: { edit: "ev:review-block:weekly-meetings" }, class: "ev-bulk-sub", text: edt("ev:review-block:weekly-meetings", "Weekly meetings") }));
      add(wrap, namesFold("added", "add", wk.added));
      add(wrap, namesFold("changed", "ch", wk.changed, function (c) {
        return c.name + " \u2014 " + c.fields.map(colWord).join(", ");
      }));
      add(wrap, namesFold("removed", "rm", wk.removed));
    }
    /* EVW-4 — renaming a type reaches every event using it, so it is named, never counted. */
    [["types", edt("ev:review-block:event-types", "Event types")], ["roles", edt("ev:review-block:event-roles", "Event roles")]].forEach(function (o) {
      var t = pv[o[0]];
      if (!t || !(t.added.length || t.changed.length || t.removed.length || t.hidden.length || t.shown.length)) return;
      add(wrap, h("h4", { class: "ev-bulk-sub", text: o[1] }));
      add(wrap, namesFold("added", "add", t.added));
      add(wrap, namesFold("renamed", "ch", t.changed));
      add(wrap, namesFold("hidden", "ch", t.hidden));
      add(wrap, namesFold("shown again", "add", t.shown));
      add(wrap, namesFold("removed", "rm", t.removed));
    });
    /* ===== C-6 — WHAT THE FILE DOES TO VOLUNTEER SIGN-UPS, NAMED BEFORE ANYTHING IS APPLIED.
       A replace used to move an event's times and leave its sign-ups behind in Moving without
       a word; the preview now carries the server's own account of it (preview.volunteers):
       whose sign-ups follow to the new times, whose cannot follow on their own and will pause
       until a director applies the new times in Staffing, and whose end with their event. The
       two folds that cost people something open by default, as the removed fold does. */
    var vl = pv.volunteers;
    if (vl && (vl.follows.length || vl.pauses.length || vl.removed.length)) {
      add(wrap, h("h4", { data: { edit: "ev:review-block:volunteer-sign-ups" }, class: "ev-bulk-sub", text: edt("ev:review-block:volunteer-sign-ups", "Volunteer sign-ups") }));
      var signedUp = function (x) { return x.name + " — " + x.people + (x.people === 1 ? " person signed up" : " people signed up"); };
      add(wrap, namesFold("whose sign-ups move to the new times", "ch", vl.follows, signedUp));
      add(wrap, namesFold("whose sign-ups will pause", "rm", vl.pauses, signedUp));
    /* CF-24 — THE FILE'S OWN CANCELLATIONS, NAMED AT THE CHECK STEP: an event this file
       moves into cancelled is closed by the import, and no cancellation email is sent by
       this path — the preview carries their names (preview.cancelledNoEmail) so the limit
       is read before Import is pressed, not discovered afterwards. */
    if (pv.cancelledNoEmail && pv.cancelledNoEmail.length) {
      add(wrap, h("p", { class: "msg-warn",
        text: edf("ev:review-block:cancelled-no-email", "No cancellation email is sent by this import for: {list}. Use End / Cancel on an event to email everyone signed up.", { list: pv.cancelledNoEmail.join(", ") }) }));
    }
      add(wrap, namesFold("whose sign-ups end", "rm", vl.removed, signedUp));
    }
    if (wk && wk.unknownColumns && wk.unknownColumns.length) {
      add(wrap, h("p", { class: "msg-warn",
        text: edf("ev:review-block:columns-ignored-on-the-meetings-sheets", "Columns ignored on the meetings sheets: {v}.", { v: wk.unknownColumns.join(", ") }) }));
    }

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
      add(wrap, h("p", { class: "msg-ok", text: edf("ev:review-block:also-creating", "Also creating {v}.", { v: made.join(" · ") }) }));
    }

    /* ---- the things that are worth saying but do not stop the import ---- */
    if (pv.unknownColumns && pv.unknownColumns.length) {
      add(wrap, h("p", { class: "msg-warn",
        text: edf("ev:review-block:columns-ignored", "Columns ignored: {v}.", { v: pv.unknownColumns.join(", ") }) }));
    }
    if (pv.contactsNotFound && pv.contactsNotFound.length) {
      add(wrap, h("p", { class: "msg-warn",
        text: edf("ev:review-block:contact-not-on-the-roster-row", "Contact not on the roster, row {v}. Saved as typed.", { v: pv.contactsNotFound.map(function (c) { return c.row; }).slice(0, 8).join(", ") }) }));
    }

    /* ---- REMOVAL IS A DECISION, NOT A LINE OF TEXT ---------------------- */
    var nWkRm = (wk && wk.removed.length) || 0;
    if (nWkRm) {
      var wck = h("input", { type: "checkbox", id: "ev-bulk-agree-wk", checked: BULK.agreedWk ? "" : null });
      wck.addEventListener("change", function () { BULK.agreedWk = wck.checked; paint(); });
      add(wrap, h("div", { class: "ev-danger" },
        h("p", { class: "t", text: nWkRm === 1 ? edt("ev:review-block:one-weekly-meeting-is-not-in", "One weekly meeting is not in this file and will be deleted.")
          : edf("ev:review-block:weekly-meetings-are-not-in-this", "{nWkRm} weekly meetings are not in this file and will be deleted.", { nWkRm: nWkRm }) }),
        h("p", { data: { edit: "ev:review-block:this-file-replaces-the-whole-list" }, class: "s", text: edt("ev:review-block:this-file-replaces-the-whole-list", "This file replaces the whole list.") }),
        h("label", { class: "ev-agree", for: "ev-bulk-agree-wk" }, wck,
          h("span", { text: nWkRm === 1 ? edt("ev:review-block:remove-that-meeting", "I mean to remove that meeting.")
                                        : edf("ev:review-block:remove-those-meetings", "I mean to remove those {count} meetings.", { count: nWkRm }) }))));
    }
    if (nRm) {
      var ck = h("input", { type: "checkbox", id: "ev-bulk-agree", checked: BULK.agreed ? "" : null });
      ck.addEventListener("change", function () { BULK.agreed = ck.checked; paint(); });
      add(wrap, h("div", { class: "ev-danger" },
        h("p", { class: "t", text: nRm === 1 ? edt("ev:review-block:one-event-is-not-in-this", "One event is not in this file and will be deleted.")
          : edf("ev:review-block:events-are-not-in-this-file", "{nRm} events are not in this file and will be deleted.", { nRm: nRm }) }),
        /* THE CONSEQUENCE STAYS AND THE EXPLANATION GOES. Ruling 12 strikes a
           sentence that explains a CONTROL; this one states what pressing the
           button will destroy, which is the one thing a tick box cannot say on
           its own. Cut from three sentences to the fact. */
        h("p", { data: { edit: "ev:review-block:this-file-replaces-the-whole-list" }, class: "s", text: edt("ev:review-block:this-file-replaces-the-whole-list", "This file replaces the whole list.") }),
        h("label", { class: "ev-agree", for: "ev-bulk-agree" }, ck,
          h("span", { text: nRm === 1 ? edt("ev:rm:confirm-one", "I mean to remove that event.")
                                       : edf("ev:rm:confirm-many", "I mean to remove those {n} events.", { n: nRm }) }))));
    }

    var go = h("button", { class: "btn btn-primary ev-primary", type: "button",
      text: BULK.busy ? edt("ev:review-block:importing", "Importing…")
        : evwTotal() === 1 ? edt("ev:review-block:import-one", "Import 1 change")
        : edf("ev:review-block:import-n", "Import {count} changes", { count: evwTotal() }),
      disabled: (BULK.busy || (nRm && !BULK.agreed) || (nWkRm && !BULK.agreedWk)) ? "" : null,
      on: { click: apply } });
    /* In the Bulk Add Wizard this row stays off: the wizard's Apply is the import. */
    if (!inWiz) add(wrap, h("div", { class: "ev-step-acts" }, go,
      h("button", { data: { edit: "ev:review-block:cancel" }, class: "btn btn-quiet", type: "button", text: edt("ev:review-block:cancel", "Cancel"),
        on: { click: function () { BULK.csv = null; BULK.res = null; BULK.name = ""; BULK.agreed = false;
          BULK.agreedWk = false; BULK.step = 1; say(edt("ev:review-block-click:nothing-was-imported", "Nothing was imported.")); } } })));
    return wrap;
  }

  function apply() {
    BULK.busy = true; say(edt("ev:bulk-card-apply:importing", "Importing…"));
    WRITE.fileApply(BULK.csv).then(function (r) {
      BULK.busy = false;
      if (!r || !r.ok) { say((r && r.error) || edt("ev:bulk-card-apply:unable-to-import-nothing-was-changed", "Unable to import. Nothing was changed."), true); return; }
      BULK.csv = null; BULK.res = null; BULK.name = ""; BULK.agreed = false; BULK.step = 4;
      say(edf("ev:bulk-card-apply:imported-saved-as-version-which-you", "Imported. Saved as version {version}, which you can roll back to below.", { version: r.version == null ? "—" : r.version })
        + ((r.volunteers && r.volunteers.paused && r.volunteers.paused.length)
          ? " " + edf("ev:bulk-card-apply:vol-paused", "Sign-ups are paused on {names} until a director applies the new times in Staffing.", { names: r.volunteers.paused.map(function (x) { return x.name; }).join(", ") })
          : ""));
      render();
    });
  }

  /* ---- version history, folded, at the foot ---------------------------- */
  function versionsFold() {
    var d = h("details", { class: "ev-bfold vers" },
      h("summary", {}, h("span", { class: "car", "aria-hidden": "true", text: "›" }),
        h("span", { text: edt("ev:vers:earlier", "Earlier versions"), data: { edit: "ev:vers:earlier" } })));
    /* R-16 — THE SHIMMER, NOT THE WORD. This was the last live "Loading…" on the site: a grey
       sentence that stood where three version rows were about to land, so the fold's height
       jumped the moment they did. components.skelSlot() reserves that height and the shimmer
       stands in the shape of what is coming, which is the loading-states plan's own treatment
       and the one every other waiting region here already uses. The slot is aria-hidden and
       carries aria-busy; the wait ENDING is what gets announced, by whoever fills it.
       Three lines, because the fold shows the most recent versions and three is what fits
       without reserving a screenful for a list that is usually shorter. */
    var body = h("div", { class: "ev-vers" },
      C().skelSlot("ev-versions", { kind: "line", lines: 3 }));
    add(d, body);
    d.addEventListener("toggle", function () {
      if (!d.open || d.getAttribute("data-loaded")) return;
      d.setAttribute("data-loaded", "1");
      WRITE.fileVersions().then(function (r) {
        clear(body);
        var vs = (r && r.ok && r.versions) || [];
        if (!vs.length) { add(body, h("p", { data: { edit: "ev:versions-fold:no-imports-yet" }, class: "muted", text: edt("ev:versions-fold:no-imports-yet", "No imports yet.") })); return; }
        vs.forEach(function (v, i) {
          add(body, h("div", { class: cx("ev-vrow", i === 0 && "is-now") },
            h("div", { class: "gr" },
              h("p", { class: "t", text: i === 0 ? edf("ev:versions-fold:version-current", "Version {version} · current", { version: v.v })
                                                 : edf("ev:versions-fold:version", "Version {version}", { version: v.v }) }),
              h("p", { class: "s", text: [fmtWhen(v.at), v.source, v.summary].filter(Boolean).join(" · ") })),
            i === 0 ? null : h("button", { data: { edit: "ev:versions-fold:restore" }, class: "btn btn-secondary btn-compact", type: "button", text: edt("ev:versions-fold:restore", "Restore"),
              on: { click: function () { restore(v.v); } } })));
        });
      });
    });
    return d;
  }

  function restore(v) {
    WRITE.fileRollback(v, false).then(function (r) {
      if (!r || !r.ok) { say((r && r.error) || edt("ev:restore:unable-to-read-that-version", "Unable to read that version."), true); return; }
      var pv = r.preview, body = h("div", {});
      add(body, h("p", { text: edf("ev:restore:going-back-to-version-would-restore", "Going back to version {v} would restore {addedCount}, revert {changedCount} and remove {removedCount}.", { v: v, addedCount: pv.added.length, changedCount: pv.changed.length, removedCount: pv.removed.length }) }));
      /* C-6 — WHAT ROLLING BACK DOES TO VOLUNTEER SIGN-UPS, in the same dialog, before the
         button: whose follow the event back, whose pause for a director in Staffing, and
         whose end with their event. The server's account is preview.volunteers. */
      var vl2 = pv.volunteers;
      if (vl2 && (vl2.follows.length || vl2.pauses.length || vl2.removed.length)) {
        if (vl2.follows.length) add(body, h("p", { text: edf("ev:restore:vol-follows", "Sign-ups on {names} move with the event.", { names: vl2.follows.map(function (x) { return x.name; }).join(", ") }) }));
        if (vl2.pauses.length) add(body, h("p", { class: "msg-warn", text: edf("ev:restore:vol-pauses", "Sign-ups for {names} will pause until a director applies the new times in Staffing.", { names: vl2.pauses.map(function (x) { return x.name; }).join(", ") }) }));
        if (vl2.removed.length) add(body, h("p", { class: "msg-warn", text: edf("ev:restore:vol-removed", "Sign-ups for {names} end with the event.", { names: vl2.removed.map(function (x) { return x.name; }).join(", ") }) }));
      }
      dialog(edf("ev:restore:restore-version", "Restore version {v}?", { v: v }), body, [
        h("button", { class: "btn btn-primary", type: "button", text: edf("ev:restore:restore-version-2", "Restore Version {v}", { v: v }),
          on: { click: function () {
            DLG.close();
            WRITE.fileRollback(v, true).then(function (r2) {
              if (!r2 || !r2.ok) { say((r2 && r2.error) || edt("ev:restore-click:unable-to-restore", "Unable to restore."), true); return; }
              say(edf("ev:restore-click:restored-version", "Restored version {v}.", { v: v })
                + ((r2.volunteers && r2.volunteers.paused && r2.volunteers.paused.length)
                  ? " " + edf("ev:restore-click:vol-paused", "Sign-ups are paused on {names} until a director applies the new times in Staffing.", { names: r2.volunteers.paused.map(function (x) { return x.name; }).join(", ") })
                  : ""));
              render();
            });
          } } }),
        closeBtn(edt("ev:restore:cancel", "Cancel"), "ev:restore:cancel")], null, { icon: "i-clock" });
    });
  }

  /* WIZ-3 - THE BULK ADD WIZARD: EV-11's four routes as five steps, on the shared
     component. A second doorway, never a second implementation: Download calls
     this card's download(), Upload its read(), Paste Rows its checkPaste(), and
     the Verification step renders this card's own preview - reviewBlock and
     pasteReview with their own Import row left off, because the wizard's Apply
     is the import and calls this card's apply / applyPaste. Nothing is saved
     until Apply, exactly as on the card. The last step carries the two routes a
     preview cannot hold: Add One Event hands over to the Event Wizard, and
     Repeat This Event calls the same WRITE.duplicate the event's own Details
     and menus call. BULK is the one state both doorways share, so closing the
     wizard leaves the card standing where the work got to, preview included. */
  function bulkWizard(from) {
    var wiz = null;
    /* The card's flow reports through say(), which repaints the card; the wizard
       redraws itself now (the busy state) and again when the work lands. */
    function again(p) {
      if (wiz) wiz.redraw();
      if (p && p.then) p.then(function () { if (wiz) wiz.redraw(); });
    }
    function status() {
      return BULK.msg ? h("p", { class: BULK.bad ? "msg-error" : "msg-ok",
        role: BULK.bad ? "alert" : null, text: BULK.msg }) : null;
    }
    var steps = [
      { tab: edt("ev:bulk-card-build:download", "Download"),
        q: edt("ev:bulkwiz:q-download", "Do you want a copy of the events file first?"),
        render: function () {
          var wrap = h("div", {});
          add(wrap, h("div", { class: "confirm-actions" },
            h("button", { data: { edit: "ev:bulk-card-build:download-the-workbook" }, class: "btn btn-primary btn-compact", type: "button",
              text: BULK.busy ? edt("ev:bulk-card-build:preparing", "Preparing…") : edt("ev:bulk-card-build:download-the-workbook", "Download the workbook"),
              disabled: BULK.busy ? "" : null,
              on: { click: function () { again(download("xlsx")); } } }),
            h("button", { data: { edit: "ev:bulk-card-build:download-a-csv-instead" }, class: "btn btn-secondary btn-compact", type: "button",
              text: edt("ev:bulk-card-build:download-a-csv-instead", "Download a CSV instead"),
              disabled: BULK.busy ? "" : null,
              on: { click: function () { again(download("csv")); } } })));
          add(wrap, status());
          return wrap;
        },
        validate: function () { return null; } },
      { tab: edt("ev:bulk-card-build:upload", "Upload"),
        q: edt("ev:bulkwiz:q-upload", "Which file should be checked?"),
        render: function () {
          var wrap = h("div", {});
          var input = h("input", { type: "file", id: "ev-bulk-file-wiz", class: "ev-file-in",
            accept: ".xlsx,.csv,text/csv" });
          input.addEventListener("change", function () {
            var f = input.files && input.files[0];
            if (f) again(read(f));
          });
          var drop = h("label", { class: "ev-drop", for: "ev-bulk-file-wiz" },
            h("span", { class: "ico", "aria-hidden": "true", text: "⭳" }),
            h("span", { data: { edit: "ev:bulk-card-build:choose-a-file-or-drop-one" }, class: "t",
              text: BULK.busy ? edt("ev:bulk-card-build:reading", "Reading…") : edt("ev:bulk-card-build:choose-a-file-or-drop-one", "Choose a file, or drop one here") }),
            h("span", { class: "s", text: ".xlsx or .csv" }));
          drop.addEventListener("dragover", function (ev) { ev.preventDefault(); drop.classList.add("is-over"); });
          drop.addEventListener("dragleave", function () { drop.classList.remove("is-over"); });
          drop.addEventListener("drop", function (ev) {
            ev.preventDefault(); drop.classList.remove("is-over");
            var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
            if (f) again(read(f));
          });
          add(wrap, input); add(wrap, drop);
          if (BULK.name) add(wrap, h("p", { class: "adm-item-meta", text: BULK.name }));
          add(wrap, status());
          return wrap;
        },
        validate: function () { return null; } },
      { tab: edt("ev:bulkwiz:tab-paste", "Paste Rows"),
        q: edt("ev:bulkwiz:q-paste", "Or paste rows from a spreadsheet?"),
        render: function () {
          var wrap = h("div", {});
          var ta = h("textarea", { id: "ev-bulk-paste-wiz", class: "ev-paste", rows: "5", spellcheck: "false" });
          ta.value = BULK.pasteText || "";
          ta.addEventListener("input", function () { BULK.pasteText = ta.value; });
          add(wrap, h("label", { class: "wiz-lab ev-paste-l", for: "ev-bulk-paste-wiz",
            data: { edit: "ev:bulk-card-build:or-paste-rows" },
            text: edt("ev:bulk-card-build:or-paste-rows", "Or Paste Rows") }));
          add(wrap, ta);
          add(wrap, h("div", { class: "confirm-actions" },
            h("button", { data: { edit: "ev:bulk-card-build:check-the-rows" }, class: "btn btn-secondary btn-compact", type: "button",
              text: edt("ev:bulk-card-build:check-the-rows", "Check The Rows"), disabled: BULK.busy ? "" : null,
              on: { click: function () { BULK.pasteText = ta.value; again(checkPaste(ta.value)); } } })));
          add(wrap, status());
          return wrap;
        },
        validate: function () { return null; } },
      { tab: edt("ev:bulk-card-build:verification", "Verification"),
        q: edt("ev:bulkwiz:q-verification", "What will this change?"),
        render: function () { return BULK.paste ? pasteReview(true) : reviewBlock(true); },
        validate: function () {
          if (BULK.paste) {
            if (!BULK.paste.res.added.length) {
              return edt("ev:bulkwiz:all-skipped", "Every pasted row was skipped. Fix the rows named in the preview, or paste different ones.");
            }
            return null;
          }
          if (!BULK.res) return edt("ev:bulkwiz:nothing-checked", "Upload a file or check pasted rows first.");
          if (!bulkTotal(BULK.res)) return edt("ev:bulkwiz:nothing-to-import", "This file changes nothing. Upload a different file.");
          var wk = BULK.res.weekly;
          if ((BULK.res.removed.length && !BULK.agreed) || (wk && wk.removed.length && !BULK.agreedWk)) {
            return edt("ev:bulkwiz:confirm-removals", "Confirm the removals in the preview first.");
          }
          return null;
        } },
      { tab: edt("ev:bulkwiz:tab-one", "One Event"),
        q: edt("ev:bulkwiz:q-one", "Adding just one event, or repeating one?"),
        render: function () {
          var wrap = h("div", {});
          add(wrap, h("div", { class: "confirm-actions" },
            h("button", { data: { edit: "ev:bulkwiz:add-one" }, class: "btn btn-primary btn-compact", type: "button",
              text: edt("ev:bulkwiz:add-one", "Add One Event"),
              on: { click: function () { if (wiz) wiz.dialog.close(); openWizard(null); } } })));
          var evs = (S.events || []).slice().sort(function (a, b) {
            return String(b.date || "").localeCompare(String(a.date || ""));
          });
          if (evs.length) {
            var sel = h("select", { id: "ev-bulk-repeat", "aria-label": edt("ev:bulkwiz:repeat-which", "Event to repeat") });
            evs.forEach(function (e) {
              var q = ymd(e.date);
              add(sel, h("option", { value: String(e.id),
                text: e.name + (q ? " · " + DOW[dowOf(q)] + " " + q.d + " " + MONTH[q.mo - 1].slice(0, 3) : "") }));
            });
            add(wrap, h("label", { class: "wiz-lab", for: "ev-bulk-repeat",
              data: { edit: "ev:bulkwiz:repeat-an-existing-event" },
              text: edt("ev:bulkwiz:repeat-an-existing-event", "Repeat An Existing Event") }));
            add(wrap, sel);
            add(wrap, h("div", { class: "confirm-actions" },
              h("button", { data: { edit: "ev:bulkwiz:repeat" }, class: "btn btn-secondary btn-compact", type: "button",
                text: edt("ev:bulkwiz:repeat", "Repeat This Event"),
                on: { click: function () {
                  var e = evs.filter(function (x) { return String(x.id) === String(sel.value); })[0];
                  if (!e) return;
                  if (wiz) wiz.dialog.close();
                  WRITE.duplicate(e); toast(edt("ev:toast:copied-update-date", "Copied. Update the date.")); render();
                } } })));
          }
          return wrap;
        },
        validate: function () { return null; } }
    ];
    wiz = C().wizard({
      icon: "i-upload",
      title: edt("ev:bulkwiz:title", "Bulk Add Wizard"),
      state: {},
      steps: steps,
      leads: { next: edt("ev:bulkwiz:lead-next", "Unable to Continue. "),
               apply: edt("ev:bulkwiz:lead-apply", "Unable to Save Changes. ") },
      onFullForm: function () {},
      apply: { label: edt("ev:bulkwiz:apply", "Import"),
        onApply: function () { if (BULK.paste) applyPaste(); else apply(); } }
    });
    wiz.open(from);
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
  status: "whether members can see it", scope: "who it is shown to", highlight: "highlight",
  spill: "whether it is a Badger SPILL event", archived: "whether it is archived",
  /* The weekly sheet's fields, in the weekly editor's own words (EVENTS-REVIEW-WORDS,
     11 Nov 2026): a changed meeting's fields come back from the diff under their code
     names, and the review printed them raw — "Proof Screen Meeting — dir". A field
     with no label of its own takes the "whether …" form, as `status` above does.
     ops/p11_sixfeatures.mjs holds every field either diff can name to a word here. */
  kind: "whether it is a peer support group", dir: "team name", team: "owning area",
  day: "day", where: "where", lead: "lead contact",
  leadConfirmed: "whether the lead is confirmed", agendas: "agenda link"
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
  /* a control carrying `data-fid` that had focus keeps it across the redraw — a save answered later redraws the pane */
  var had = document.activeElement, fid = had && ROOT && ROOT.contains(had) && had.getAttribute ? had.getAttribute("data-fid") : "";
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
    add(ROOT, adminScreen()); notes();
    if (fid) taxFocus(fid);
    return;
  }

  /* ONE HEAD COMPONENT, AND NOW ACTUALLY ONE. 14 September 2026. Since 20 August this
     was app.js's markup retyped here, with a comment admitting it — "the markup is the
     same three classes". Same by inspection is not the same: change pageHead() and this
     diverges with nothing to say so. app.js publishes it on the bridge as pageHeadNodes()
     and there is one emitter again.
     NO CRUMB, deliberately. Events is a top-level tab, exactly like Resources, and the
     band is one height on every page because the crumb sits above it rather than in it.
     THE INTRO SENTENCE IS CUT — his ruling, 13 September 2026. Resources is the reference
     for this page shape and Resources has none; his 20 August ruling on it was "the only
     helper text should be the resources count". The sentence was also the thing standing
     between the band and the toolbar, so cutting it is what lets intranet.css's
     `.page-head.is-band + .card` rule finally see a card and join the two. */
  add(ROOT, H().pageHeadNodes("",
    H().ed("events:title", "Events", "h1"),
    isAdmin() ? "<!--act-->" : ""));
  if (isAdmin()) {
    /* The button is a NODE with a live handler, so it cannot ride in on the HTML string.
       The sentinel above only reserves the slot pageHead() draws; this fills it. */
    var actSlot = ROOT.querySelector(".page-head-actions");
    if (actSlot) { clear(actSlot); add(actSlot, addEventBtn()); }
  }

  /* THE FETCH FAILED, AND THE PAGE SAYS SO. ERR-001, 3 September 2026.
     reload() has set S.error on a failed `events` call since the page was ported and
     nothing read it, so a member whose request failed was shown the EMPTY state — "No
     Events Here Yet", the site claiming nothing is on when in fact it could not ask.
     The shared component, so this reads like every other failed region on the site, and
     the toolbar and the list are left off: with no payload the chips filter nothing and
     the month grid has nothing to draw. One button, and it retries the same call. */
  if (S.error) {
    /* A PENDING FOCUS TARGET DIES WITH THE CONTROLS. This branch draws no toolbar, so there is
       nothing to put focus back on — and left set, it moved focus on its own at the next render
       that did draw one, on a later visit. */
    FOCUS_AFTER = "";
    add(ROOT, C().readState({
      state: "failed",
      onRetry: function () { reload(); }
    }));
    notes();
    return;
  }

  /* THE CONTROLS LIVE IN THE CARD THE BAND JOINS. The toolbar used to sit loose on cream
     18px below a band that had closed itself into a pill, with its own bottom rule drawn
     1px above nothing. Inside a `section.card` that is the band's ADJACENT sibling, the two
     become one object: intranet.css:2194 squares the card's top corners and zeroes its top
     margin, and the band's own bottom border is already 0. Nothing else may come between
     them — not a paragraph, not a wrapper — which is exactly why the intro sentence went. */
  add(ROOT, h("section", { class: "card" }, h("div", { class: "page-ctl" }, toolbar())));
  /* THE VIEW DECIDES FIRST NOW, AND THAT ORDER IS THE ACCEPTANCE CASE. It used to read
     "if the scope is weekly, draw the weekly section" before it ever looked at the view,
     so weekly had no month at all and pressing Month from it could only mean leaving the
     scope behind. Month draws the grid with whatever layers the scope names — weekly only,
     events only, or both. */
  if (S.view === "month") {
    add(ROOT, monthView());
  } else if (S.chip === "weekly") {
    /* ITS OWN VIEW — his ruling, 18 Aug. Not a band on the list: a destination
       reached by the red chip beside Past Events. The list, the rail and the
       foot group are all absent here, because none of them is about weekly
       meetings. */
    add(ROOT, weeklySection());
  } else {
    add(ROOT, listView());
    add(ROOT, foot());
  }
  notes();
  /* FOCUS STAYS ON THE CONTROL THAT WAS PRESSED. Changing how the same events are drawn is
     an in-place change to the person doing it, whatever it costs this module to rebuild;
     WCAG 3.2 is explicit that focus must not move on its own. Measured before this: it
     landed on <main>, so a keyboard user pressing Month was returned to the top of the
     page. preventScroll because the scroll position is being kept too. */
  if (FOCUS_AFTER) {
    var f = (location.hash || "") === FOCUS_HASH ? ROOT.querySelector(FOCUS_AFTER) : null;
    FOCUS_AFTER = "";
    if (f && f.focus) {
      try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
      /* ...BUT NEVER ONTO SOMETHING A KEYBOARD USER CANNOT SEE. The control can move when the
         list above it changes length — Not Interested sits at the foot, and the list it switches
         to is a different height — and a focus ring nobody can see is a keyboard user lost.
         ONLY FOR THE KEYBOARD: a pointer press leaves the scroll where the person put it, and the
         browser's own :focus-visible is the test for which kind of press it was.
         BY HAND, NOT scrollIntoView. Every #view button carries a scroll-margin-top the height of
         the html element's scroll-padding-top, and scrollIntoView adds the two, which parked the
         control twice the header's height down. This moves exactly far enough to clear the sticky
         header (--sticky-h) or the bottom edge, and not at all when the control is in view. */
      var visibleFocus = true;
      try { visibleFocus = f.matches(":focus-visible"); } catch (e2) { /* no :focus-visible: treat it as the keyboard */ }
      var fr = f.getBoundingClientRect ? f.getBoundingClientRect() : null;
      if (visibleFocus && fr) {
        var docCs = getComputedStyle(document.documentElement);
        var pad = parseFloat(docCs.scrollPaddingTop) || 0;
        var covered = parseFloat(docCs.getPropertyValue("--sticky-h")) || pad;
        var vh = window.innerHeight || document.documentElement.clientHeight;
        if (fr.top < covered) window.scrollBy(0, fr.top - pad);
        else if (fr.bottom > vh) window.scrollBy(0, fr.bottom - vh + (pad - covered));
      }
    }
  } else if (fid && (fid === "event-filters" || fid.indexOf("event-settings:") === 0) && !taxFocus(fid)) {
    /* An asynchronous settings save can remove its card from the selected list. */
    var filterBack = ROOT.querySelector(".ev-seg button");
    if (filterBack) filterBack.focus({ preventScroll: true });
  }
}

/* ---------------------------------------------------------------- routes --- */
/* THE ADDRESS IS THE STATE. page() no longer assigns a default to anything a control can
   change — it reads the two dimensions the route matched and applies the one-sided rules.
   Everything else on this module (the month anchor S.cur, the Calendar/Agenda choice
   S.mview) is deliberately NOT reset here and never was, which is why the month you were
   looking at survives a view switch. */
function page(scope, view, then) {
  var d = D();
  /* RESET THE SCREEN, not the scope. Without this, arriving at #/events
     straight from #/admin/events left S.screen on "types" and render() took
     the admin branch — the events page drew Event Settings. Only reachable in
     one navigation order, which is why it took running the ported file to
     find it. */
  S.screen = "list";
  var st = evMerge({ scope: "all", view: "list" },
    { scope: SCOPES[scope] ? scope : "all", view: view === "month" ? "month" : "list" });
  S.chip = st.scope;
  S.view = st.view;
  /* DERIVED, NEVER STORED TWICE. S.layers used to be its own object with its own defaults
     and its own toggles, which is precisely why it and S.chip never agreed. */
  S.layers = evLayers(S.chip);
  if (H().markEventsSeen) H().markEventsSeen();
  /* A FOCUS TARGET BELONGS TO THE PAGE THAT SET IT. Written just before a Weekly Meetings
     navigation, it is meant for the render that navigation causes — and at that moment the old
     page is still on screen. If it is not, something else was drawn in between (the route gate
     sent the person to sign in, or to the notice), and a target left over from then would move
     focus on this later visit with nobody having pressed anything. */
  if (!(ROOT && ROOT.isConnected)) FOCUS_AFTER = "";
  var host = d.h("div", { class: "ev-page", data: { slot: "events" } });
  ROOT = host;
  var wrap = d.h("div", { class: "flow" }, host);
  /* THE WAIT IS PAINTED, 4 December 2026. This host went up empty and stayed empty until
     reload()'s two calls landed — under a hang, for ever: the page frame with nothing in
     it, the blank the blank-screen audit measured at ten seconds. The head render() itself
     draws is painted now, with a skeleton under it, so the first frame is the page's own
     shape; render() clears the host when the answer lands, so the stand-in never survives
     into the real page, and a failed load replaces it with the error state, as before. */
  add(host, H().pageHeadNodes("", H().ed("events:title", "Events", "h1"), ""));
  add(host, h("section", { class: "card" }, C().skeleton({ kind: "line", lines: 5 })));
  var loaded = reload();
  if (then) loaded.then(then);
  return wrap;
}

BSI.pages = BSI.pages || {};
BSI.pages.events = {
  /* ONE RENDERER FOR TEN ADDRESSES. app.js's routeTable() builds its rows from a list of
     (path, scope, view) triples and calls this for each, so adding an address is one row
     there and nothing here. The three named entries below are kept because app.js's legacy
     fallback branch still refers to them by name. */
  at: function (scope, view) { return function () { return page(scope, view); }; },
  list:   function () { return page("all", "list"); },
  past:   function () { return page("past", "list"); },
  weekly: function () { return page("weekly", "list"); },
  /* #/events/<id> is a real address — a bookmark, a link in a message, the
     thing Copy Link produces — and it opens the sheet over the list rather
     than being a second, differently-shaped page. */
  /* PLAT-C4, 25 October 2026 — ONE LOAD. page() starts the load and the sheet opens on it; this used to call reload()
     again after page() had, and every arrival here read the events, the directory and the area pages twice. */
  one: function (ctx) {
    var id = ctx && ctx.params ? ctx.params.id : "";
    return page("all", "list", function () {
      var e = S.events.filter(function (x) { return x.id === id; })[0];
      if (!e) { C().toast(edt("ev:toast:not-found", "Event Not Found.")); return; }
      openDetails(e, true, { scroll: true });
    });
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
  admin: function (card, arg) {
    var d = D();
    S.screen = "types";
    S.card = card || "events";
    /* #/admin/volsignups/<event id> is one event's staffing view; every pane visit starts from what the server holds */
    S.volArg = arg || "";
    volAdminReset();
    S.taxOpen = ""; S.taxDel = ""; SETUP = {};
    /* No toolbar is drawn here, so a focus target still pending from the page just left could only
       land later, on the wrong visit. page()'s guard cannot see this path: the admin host is on
       screen when Events comes back. */
    FOCUS_AFTER = "";
    var host = d.h("div", {});
    ROOT = host;
    reload();
    return host;
  },
  openEdit: openWizard,
  openDetails: openDetails
};

})(typeof window !== "undefined" ? window : globalThis);
