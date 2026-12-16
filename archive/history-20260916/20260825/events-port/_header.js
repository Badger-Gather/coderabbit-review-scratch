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

