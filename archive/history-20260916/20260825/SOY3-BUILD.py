#!/usr/bin/env python3
"""
SOY3-BUILD.py — SOY-3: the file. Build the spreadsheet, read it back, refuse a wrong sheet.

Run from the package root:   python3 SOY3-BUILD.py [--check] [--revert]

RULED 26 AUGUST: "if the port isn't successful everything still works." This slice adds, with
ONE exception that is itself defaulted so that nothing existing moves:

  · evxTextAt() — NEW, additive, nothing calls it but the one line below.
  · evWorkbookBuild's extraSheets loop passes `textAt` where before it passed none. With no
    `x.textCols` the map is empty and every existing caller is byte-identical. SOY3-VERIFY.mjs
    proves that by BUILDING THE EVENTS WORKBOOK FROM HEAD's app.js AND FROM THIS ONE AND
    COMPARING THE BYTES. Without that comparison I2 is a claim, not a fact.

WHY THE LINE HAS TO CHANGE AT ALL. evxSheet applies the text format — numFmtId 49, style 2 —
only to the columns named in opts.textAt, and the extraSheets loop passed no opts.textAt at all.
So every column on every EXTRA sheet is written as a general cell, and Excel reformats what it
recognises: an id like 4c1a9f2b70 becomes 4.09e+9, 2026-09-15 becomes a serial, 19:00 becomes a
time value. Start of Year's sheets are almost entirely such columns, so without this the file it
downloads comes back mangled.

WHAT IS NOT DONE HERE, DELIBERATELY. The events workbook's own five extra sheets keep passing no
textCols, so they keep coming out exactly as they do today. Their ids and times have the same
exposure this line fixes, and fixing them would change the events file — a different screen, and
the 26 August ruling says this port does not touch one. Recorded, not fixed.

TWO MORE DECISIONS, MADE HERE AND WRITTEN DOWN RATHER THAN ASKED:
  · The Training sheet carries id, title, required, due, note and NOT `assign`. Who a
    requirement is for is a rule — everyone, a role level, a directorate, plus named
    exceptions — and flattening it into one cell makes the round trip lossy. It stays on the
    Training screen, which is where it is edited today.
  · An uploaded sheet is matched to its area BY HEADER, because readGroups groups by header and
    a group carries no tab name at all. That is the same fact as the refusal SOY-QUEUE asks
    for, and it is how the help sheet excludes itself without being named.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written. If any anchor has
moved, NOTHING is written and the script names the anchor that failed.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ============================================ 1 . the helper, additive
OLD_TC = '  var EV_TEXT_COLS = ["id", "date", "start", "end", "signupUrl", "repeats"];\n'
NEW_TC = OLD_TC + (
    '\n'
    '  /* ===== SOY-3, 26 August 2026 - the same question, asked by any sheet.\n'
    '     EV_TEXT_COLS is the events sheet\'s list of columns Excel would reformat; this turns any\n'
    '     such list into the { columnIndex: true } map evxSheet wants. Names rather than indices\n'
    '     because a caller knows its column NAMES and not their positions - the two drift the\n'
    '     moment a column is inserted, and that drift is silent.\n'
    '     NO NAMES, EMPTY MAP: that is what keeps every existing extraSheets caller byte-identical,\n'
    '     and SOY3-VERIFY.mjs proves it against the events workbook rather than asserting it. */\n'
    '  function evxTextAt(cols, names) {\n'
    '    var at = {};\n'
    '    if (!names || !names.length) return at;\n'
    '    for (var i = 0; i < names.length; i++) {\n'
    '      var k = (cols || []).indexOf(names[i]);\n'
    '      if (k >= 0) at[k] = true;\n'
    '    }\n'
    '    return at;\n'
    '  }\n')
edit(APP, "app.js - evxTextAt(), additive", OLD_TC, NEW_TC)

# ============================================ 2 . THE ONE EDIT to shared code
OLD_LOOP = '      sheets.push({ name: x.name, xml: evxSheet(x.cols, x.rows || [], { width: 20 }) });\n'
NEW_LOOP = ('      /* SOY-3 - `textCols` is the only addition, and it defaults to nothing. An extra sheet\n'
            '         that names none gets an empty map, which is what evxSheet already received here,\n'
            '         so the events workbook comes out byte for byte as it did. */\n'
            '      sheets.push({ name: x.name,\n'
            '        xml: evxSheet(x.cols, x.rows || [], { width: 20, textAt: evxTextAt(x.cols, x.textCols) }) });\n')
edit(APP, "app.js - the extraSheets loop passes textAt (THE one shared-code edit)",
     OLD_LOOP, NEW_LOOP)

# ============================================ 3 . the download button goes live
edit(APP, "app.js - the download button is live",
     "  var SOY_DOWNLOAD_READY = false;\n",
     "  var SOY_DOWNLOAD_READY = true;   /* SOY-3 flipped it. The file is real now. */\n")

# ============================================ 4 . the file itself
SOY_FILE = r'''
  /* ===== SOY-3, 26 August 2026 - THE FILE ====================================================
     One spreadsheet, built in the browser from the shipped workbook bridge, carrying only the ticked areas plus
     `How to Fill This In` first, and read back the same way. Nothing here is a second .xlsx
     implementation: build, readGroups and toCsv are the shipped ones, reached through the
     bridge, which is the ruling evWorkbookBuild's own header states.

     WHY THE HEADER IS THE IDENTITY. readGroups groups sheets BY HEADER, not by tab name - a
     group is { key, header, rows } and carries no name at all. So an uploaded sheet is matched
     back to its area by comparing headers, which is the same fact as the refusal SOY-QUEUE asks
     for: a sheet whose header does not match what that area was downloaded with cannot be read,
     and saying so beats guessing which area it was. It is also how the help sheet excludes
     itself without being named. */

  /* Columns Excel reformats if you let it, for every Start of Year sheet. One list, because
     evxTextAt ignores any name a given sheet does not have - so this does not need to know
     which columns each area carries. */
  var SOY_TEXT_COLS = ["id", "email", "due", "date", "start", "end", "phone", "hidden", "active"];

  /* THE SAME BRIDGE OBJECT THE EVENTS PAGE USES, reached from inside app.js rather than
     rebuilt. `H()` is pages/events.js's own accessor for window.BSI.host and does not exist in
     here - calling it was a real defect, caught by driving the screen in a browser rather than
     by any assertion in the source. publishHost() runs at boot, long before an admin screen
     renders, so this is never null in practice; it is written defensively because a null here
     would be a blank download with no message. */
  function soyWb() { return (window.BSI && window.BSI.host && window.BSI.host.wb) || null; }

  function soyFileName() {
    return "badger-supports-" + yearLabel().replace("–", "-") + ".xlsx";
  }

  /* ---- where each area's current columns and rows come from ----
     Three areas already have a CSV the server builds; three are files the client is holding.
     Nothing here invents a column: the header is whatever that area's own export says it is,
     because the file has to go back in through the importer that wrote it. */
  function soyRowsFor(id) {
    var wb = soyWb();
    if (id === "people") {
      return api("adminRosterExport", {}).then(function (r) {
        return r && r.ok ? wb.csvRows(rosterCSV(r.rows || [])) : null;
      });
    }
    if (id === "resources") {
      return api("adminResourcesCsv", {}).then(function (r) {
        return r && r.ok ? wb.csvRows(r.csv || "") : null;
      });
    }
    if (id === "events") {
      return api("adminEventsCsv", {}).then(function (r) {
        return r && r.ok ? { main: wb.csvRows(r.csv || ""), reply: r } : null;
      });
    }
    if (id === "links") {
      var entries = ((DATA.linkRegistry || {}).entries || []);
      return Promise.resolve([["id", "label", "short", "url", "owner", "hidden"]].concat(
        entries.map(function (e) {
          return [e.id || "", e.label || "", e.short || "", e.url || "", e.owner || "",
                  e.hidden ? "yes" : ""];
        })));
    }
    if (id === "contacts") {
      var list = (((DATA.contacts || {}).contacts) || []);
      return Promise.resolve([["id", "need", "area", "match", "url", "urlLabel", "tone", "role", "kind"]].concat(
        list.map(function (c) {
          return [c.id || "", c.need || "", c.area || "", (c.match || []).join("; "),
                  c.url || "", c.urlLabel || "", c.tone || "", c.role || "", c.kind || ""];
        })));
    }
    if (id === "training") {
      /* THE PLAN, NOT THE COMPLETIONS. adminTrainingCsv exports who has done what; the sheet a
         director fills in at the start of a year is what is REQUIRED and by when, which is what
         adminSaveTrainingPlan merges per id. */
      return api("trainingPlan", {}).then(function (r) {
        if (!r || !r.ok) return null;
        var plan = r.plan || {};
        return [["id", "title", "required", "due", "note"]].concat(
          (r.requirements || []).map(function (d) {
            var pv = plan[d.id] || {};
            return [d.id || "", pv.title || d.title || "", pv.off ? "no" : "yes",
                    pv.due || d.due || "", String(pv.note || d.note || "").replace(/<[^>]*>/g, "")];
          }));
      });
    }
    return Promise.resolve(null);
  }

  /* Drop-downs are read at download time from what the site is holding now, never baked in - a
     type somebody added last week has to be in the file. evxSheet caps a list at 250 characters
     and sets showErrorMessage="0", so a list is a help and never a refusal. */
  function soyDropsFor(id, reply) {
    if (id === "events" && reply) {
      return { status: ["published", "withdrawn"],
               type: (reply.types || []).filter(function (t) { return !t.hidden; })
                       .map(function (t) { return t.id; }) };
    }
    if (id === "links") return { hidden: ["yes", ""] };
    if (id === "training") return { required: ["yes", "no"] };
    return {};
  }

  /* ---- the sheets that go in the file ----
     Each is { id, tab, cols, rows, drops }. Events contributes several: its own, split by the
     builder the way the events page splits it, plus its companions. */
  function soyGather(ids) {
    var wb = soyWb();
    return Promise.all(ids.map(function (id) {
      return soyRowsFor(id).then(function (got) { return { id: id, got: got }; },
                                 function () { return { id: id, got: null }; });
    })).then(function (all) {
      var sheets = [], failed = [], byId = {};
      yearSheets().forEach(function (s) { byId[s.id] = s; });
      all.forEach(function (a) {
        var meta = byId[a.id] || { id: a.id, title: a.id, tab: a.id };
        if (!a.got) { failed.push(meta.title); return; }
        if (a.id === "events") {
          var rws = a.got.main || [], r = a.got.reply || {};
          sheets.push({ id: "events", tab: meta.tab, events: true,
                        cols: rws.length ? rws[0] : (r.columns || []), rows: rws.slice(1),
                        drops: soyDropsFor("events", r) });
          var wk = r.weeklyCsv ? wb.csvRows(r.weeklyCsv) : [];
          var wkCols = wk.length ? wk[0] : (r.weeklyColumns || []);
          var kindAt = wkCols.indexOf("kind"), meet = [], grp = [];
          wk.slice(1).forEach(function (row) {
            if (kindAt >= 0 && String(row[kindAt] || "").trim().toLowerCase() === "psg") grp.push(row);
            else meet.push(row);
          });
          if (wkCols.length) {
            sheets.push({ id: "events:weekly", companion: true, cols: wkCols, rows: meet,
                          tab: edt("app:evfile:tab-weekly", "Weekly Meetings") });
            sheets.push({ id: "events:psg", companion: true, cols: wkCols, rows: grp,
                          tab: edt("app:evfile:tab-psg", "Peer Support Groups") });
          }
          [["typesCsv", "typesColumns", edt("app:evfile:tab-types", "Event Types")],
           ["rolesCsv", "rolesColumns", edt("app:evfile:tab-roles", "Event Roles")]].forEach(function (o) {
            if (!r[o[0]]) return;
            var x = wb.csvRows(r[o[0]]);
            sheets.push({ id: "events:" + o[0], companion: true, tab: o[2],
                          cols: x.length ? x[0] : (r[o[1]] || []), rows: x.slice(1) });
          });
          return;
        }
        var rows = a.got || [];
        sheets.push({ id: a.id, tab: meta.tab, cols: rows.length ? rows[0] : [],
                      rows: rows.slice(1), drops: soyDropsFor(a.id, null) });
      });
      return { sheets: sheets, failed: failed };
    });
  }

  /* ---- the help sheet, generated from the sheets ACTUALLY in the file ----
     A help sheet that could describe a tab that is not there is the defect a hand-written one
     has, so this is built from `sheets` and nothing else: the general rows first, then one
     EVERY COLUMN section per tab naming that tab's own columns. */
  function soyHelpRows(sheets) {
    var rows = [
      [edt("admin:soy:h-add", "TO ADD SOMETHING"),
       edt("admin:soy:h-add-1", "Type in the first empty row at the bottom of the sheet."), "", ""],
      ["", edt("admin:soy:h-add-2", "Leave the id cell EMPTY. An empty id is what makes it new; an id is created for it when you upload."), "", ""],
      [edt("admin:soy:h-change", "TO CHANGE SOMETHING"),
       edt("admin:soy:h-change-1", "Find its row and edit the cells you want to change. Do not touch its id - that is how the row finds its record."), "", ""],
      [edt("admin:soy:h-off", "TO TAKE SOMEBODY OFF"),
       edt("admin:soy:h-off-1", "People sheet: set Active to FALSE. Nobody is ever deleted, and last year's record stays readable."),
       edt("admin:soy:h-off-eg", "FALSE"), ""],
      [edt("admin:soy:h-hide", "TO TAKE SOMETHING OFF A PAGE"),
       edt("admin:soy:h-hide-1", "Links, Resources and Events: put yes in the hidden cell. The record is kept, including who signed up."),
       edt("admin:soy:h-hide-eg", "yes"), ""],
      [edt("admin:soy:h-done", "WHEN YOU ARE DONE"),
       edt("admin:soy:h-done-1", "Save the file, then upload it on the Start of Year page. Nothing is written until you confirm what it will do."), "", ""],
      ["", edt("admin:soy:h-done-2", "Only the sheets in this file can change. Anything you did not tick when you downloaded is untouched on the site."), "", ""],
      [edt("admin:soy:h-cells", "ABOUT THE CELLS"),
       edt("admin:soy:h-cells-1", "Cells with a small arrow have a list to pick from. Dates are written year first. Times use a 24-hour clock."),
       edt("admin:soy:h-cells-eg", "2026-09-15"), ""],
      ["", edt("admin:soy:h-cells-2", "A blank cell keeps what is already there. It does not clear it."), "", ""],
      [edt("admin:soy:h-cols", "EVERY COLUMN"), "", "", ""]
    ];
    sheets.forEach(function (s) {
      rows.push([String(s.tab || "").toUpperCase(), "", "", ""]);
      (s.cols || []).forEach(function (c) { rows.push([c, "", "", ""]); });
    });
    return rows;
  }

  function soyBuildFile(gathered) {
    var wb = soyWb(), sheets = (gathered.sheets || []).slice();
    if (!sheets.length) return null;
    /* The events sheet leads when it is in the file, so the BUILDER does the archived split -
       the same split the events page relies on, in one place rather than two. Otherwise the
       first ticked area leads and nothing is split. */
    var lead = null, i;
    for (i = 0; i < sheets.length; i++) if (sheets[i].events) { lead = sheets.splice(i, 1)[0]; break; }
    if (!lead) lead = sheets.shift();
    var help = {
      dataTab: lead.tab, helpTab: edt("app:evfile:tab-help", "How to Fill This In"),
      archivedTab: lead.events ? edt("app:evfile:tab-archived", "Archived Events") : "",
      header: [edt("app:evfile:h-col", "Column"), edt("app:evfile:h-what", "What it is"),
               edt("app:evfile:h-eg", "Example"), edt("app:evfile:h-need", "Needed?")],
      rows: soyHelpRows([lead].concat(sheets)),
      extraSheets: sheets.map(function (s) {
        return { name: s.tab, cols: s.cols, rows: s.rows, textCols: SOY_TEXT_COLS };
      })
    };
    return wb.build(lead.cols, lead.rows, lead.drops || {}, help);
  }

  function soyDownload() {
    var ids = soyPicked().map(function (s) { return s.id; });
    if (!ids.length) return Promise.resolve(false);
    var btn = document.getElementById("soy-dl");
    if (btn) btn.disabled = true;
    soyErr("soy-st1", "");
    return soyGather(ids).then(function (gathered) {
      if (gathered.failed.length) {
        soyErr("soy-st1", edf("admin:soy:no-area-data",
          "Unable to Download. {areas} could not be read. Try again.",
          { areas: gathered.failed.join(", ") }));
        soyPaint(); return false;
      }
      /* The headers this file went out with. The upload compares against these, which is what
         makes "download the spreadsheet again" a true instruction rather than a guess. */
      SOY.headers = {};
      (gathered.sheets || []).forEach(function (s) {
        if (!s.companion) SOY.headers[s.id] = (s.cols || []).join("");
      });
      var bytes = soyBuildFile(gathered);
      if (!bytes) { soyPaint(); return false; }
      downloadBytes(bytes, soyFileName());
      SOY.downloaded = ids; SOY.file = false; SOY.apply = {}; SOY.result = {};
      soyPaint();
      return true;
    }, function () {
      soyErr("soy-st1", edt("admin:soy:download-failed", "Unable to Download. Try Again."));
      soyPaint(); return false;
    });
  }

  function soyChooseFile(file) {
    if (!file) return Promise.resolve(false);
    soyErr("soy-st2", "");
    return file.arrayBuffer().then(function (buf) {
      return soyWb().readGroups(new Uint8Array(buf));
    }).then(function (groups) {
      var byHeader = {};
      (groups || []).forEach(function (g) { byHeader[(g.header || []).join("")] = g; });
      var missing = [], found = {};
      soyInFile().forEach(function (s) {
        var want = SOY.headers ? SOY.headers[s.id] : null;
        var g = want ? byHeader[want] : null;
        if (!g) { missing.push(s.title); return; }
        found[s.id] = g;
      });
      if (missing.length) {
        soyErr("soy-st2", edf("admin:soy:bad-sheet",
          "Unable to Read the {name} Sheet. Download the spreadsheet again.", { name: missing[0] }));
        SOY.file = false; soyPaint(); return false;
      }
      SOY.csv = {};
      Object.keys(found).forEach(function (id) {
        SOY.csv[id] = soyWb().toCsv(found[id].rows || []);
      });
      SOY.fileName = file.name;
      return soyPreview();
    }, function () {
      soyErr("soy-st2", edt("admin:soy:bad-file",
        "Unable to Read This File. Upload the .xlsx that was downloaded from this page."));
      SOY.file = false; soyPaint(); return false;
    });
  }

  /* THE REVIEW. Every importer that exists already answers a dry run - apply:false returns what
     it WOULD do and writes nothing - so the review is the importers' own answer and never this
     screen's guess about them. An area whose importer SOY-4 has still to build stays
     download-only and is not offered an Apply. */
  function soyPreview() {
    var ids = Object.keys(SOY.csv || {}), byId = {};
    yearSheets().forEach(function (s) { byId[s.id] = s; });
    return Promise.all(ids.map(function (id) {
      var meta = byId[id];
      if (!meta || !meta.exists) return Promise.resolve({ id: id, skip: true });
      return api(meta.action, { csv: SOY.csv[id], apply: false })
        .then(function (r) { return { id: id, r: r }; },
              function () { return { id: id, r: null }; });
    })).then(function (all) {
      SOY.result = SOY.result || {};
      all.forEach(function (a) {
        if (a.skip) return;
        SOY.result[a.id] = soyCounts(a.r);
        SOY.apply[a.id] = !!(SOY.result[a.id].counts || []).length;
      });
      SOY.file = true;
      soyPaint();
      return true;
    });
  }

  /* ONE shape out of every importer's reply, and the shapes genuinely differ - MEASURED by
     calling all three with apply:false rather than read off their source:

       adminImportPeople    { ok, preview:true, rows[], created, updated, unchanged, rejected, ... }
       adminImportEvents    { ok, preview: { added[], changed[], removed[], total, ... }, applied }
       adminImportResources { ok, preview: { added[], changed[], removed[], ... }, applied }

     One is flat counts, two are arrays under `preview`. Reading only the flat names — which is
     what this did first — made a file full of changes report "No Changes Detected" for two of
     the three areas, and the screen would have offered an Apply that ticked nothing. The
     mapping lives here, once, and reads whichever shape the reply carries. */
  function soyCounts(r) {
    if (!r || !r.ok) {
      return { counts: [], err: (r && r.error) ||
        edt("admin:soy:sheet-refused", "Unable to Read This Sheet. Download the spreadsheet again.") };
    }
    var pv = (r.preview && typeof r.preview === "object") ? r.preview : null;
    var len = function (x) { return (x && x.length) || 0; };
    var created   = Number(r.created || 0)   || len(pv && pv.added);
    var updated   = Number(r.updated || 0)   || len(pv && pv.changed);
    var removed   = len(pv && pv.removed);
    var unchanged = Number(r.unchanged || 0);
    var refused   = Number(r.rejected || 0)  || len(r.problems);
    /* "Set to inactive" is not a number any importer returns; it is a fact about the rows the
       roster importer already handed back, so it is counted off its own answer rather than
       guessed at. An area whose reply carries no rows contributes nothing here. */
    var inactive = (r.rows || []).filter(function (row) {
      return row && row.state !== "create" && row.active === false;
    }).length;

    var out = [];
    var add = function (tone, n, key, tpl) { if (n) out.push([tone, edf(key, tpl, { n: n })]); };
    add("new",  created,   "admin:soy:n-created",   "{n} created");
    add("upd",  updated,   "admin:soy:n-updated",   "{n} updated");
    add("same", unchanged, "admin:soy:n-unchanged", "{n} unchanged");
    add("warn", inactive,  "admin:soy:n-inactive",  "{n} set to inactive");
    add("warn", removed,   "admin:soy:n-removed",   "{n} removed");
    add("bad",  refused,   "admin:soy:n-refused",   "{n} refused");
    return { counts: out,
             err: refused && len(r.problems)
               ? String(r.problems[0].message || r.problems[0]) : "" };
  }

  /* A .xlsx is bytes and downloadText() writes text, so this is the bytes twin - the same
     anchor-and-revoke shape downloadICS uses, which is the other thing on this site that hands
     a real file to a person. */
  function downloadBytes(bytes, name) {
    var blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

'''
LEAD = "  /* ===== SOY-2, 26 August 2026 "
edit(APP, "app.js - the file: build, read, refuse", LEAD, SOY_FILE + LEAD)

# ============================================ 5 . the two controls go live
OLD_WIRE = ('    document.getElementById("soy-body").addEventListener("change", soyOnChange);\n'
            '    soyPaint();\n')
NEW_WIRE = ('    document.getElementById("soy-body").addEventListener("change", soyOnChange);\n'
            '    document.getElementById("soy-dl").addEventListener("click", soyDownload);\n'
            '    var fi = document.getElementById("soy-file");\n'
            '    fi.addEventListener("change", function () { soyChooseFile(fi.files && fi.files[0]); });\n'
            '    soyPaint();\n')
edit(APP, "app.js - wire the download button and the file input", OLD_WIRE, NEW_WIRE)

OLD_PICK = ('                \'<button type="button" class="btn btn-secondary btn-compact" id="soy-pick" disabled>\' +\n'
            '                  edb("admin:soy:choose-file", "Choose Completed File") + "</button>" +\n')
NEW_PICK = ('                /* A label wrapping a hidden input - the control the roster import screen\n'
            '                   already uses, so choosing a file looks like every other button here. */\n'
            '                \'<label class="btn btn-secondary btn-compact rt-img" id="soy-pick">\' +\n'
            '                  edb("admin:soy:choose-file", "Choose Completed File") +\n'
            '                  \'<input type="file" id="soy-file" accept=".xlsx" class="sr-only" disabled>\' +\n'
            '                "</label>" +\n')
edit(APP, "app.js - the file input", OLD_PICK, NEW_PICK)

OLD_PAINT = ('    var pick = document.getElementById("soy-pick");\n'
             '    pick.disabled = !SOY.downloaded;\n'
             '    pick.className = "btn btn-compact " + (SOY.downloaded && !SOY.file ? "btn-primary" : "btn-secondary");\n')
NEW_PAINT = ('    /* A <label> has no `disabled`, so step 2 being inert is carried by the step\'s own\n'
             '       is-locked rule (pointer-events: none) and by the input, which does have one. */\n'
             '    var pick = document.getElementById("soy-pick");\n'
             '    var pin = document.getElementById("soy-file");\n'
             '    if (pin) pin.disabled = !SOY.downloaded;\n'
             '    pick.textContent = SOY.file && SOY.fileName\n'
             '      ? SOY.fileName : edt("admin:soy:choose-file", "Choose Completed File");\n'
             '    if (pin) pick.appendChild(pin);\n'
             '    pick.className = "btn btn-compact rt-img " +\n'
             '      (SOY.downloaded && !SOY.file ? "btn-primary" : "btn-secondary");\n')
edit(APP, "app.js - step 2's control is a label", OLD_PAINT, NEW_PAINT)

# ============================================ 6 . the error host, now that something raises one
OLD_LOCK = ('  function soyLock(li, locked) {\n'
            '    li.classList.toggle("is-locked", !!locked);\n'
            '    li.setAttribute("aria-disabled", String(!!locked));\n'
            '  }\n')
NEW_LOCK = OLD_LOCK + (
    '\n'
    '  /* The refusals, in the approved file\'s idiom: the failed action first, then the recovery\n'
    '     step, the same sentence on the page and in the wizard. SOY-2 left this out because\n'
    '     nothing could fail yet; SOY-3 raises two. */\n'
    '  function soyErr(stepId, text) {\n'
    '    var host = document.querySelector("#" + stepId + " .soy-st-in");\n'
    '    if (!host) return;\n'
    '    var m = host.querySelector(".msg-error");\n'
    '    if (!text) { if (m) m.parentNode.removeChild(m); return; }\n'
    '    if (!m) {\n'
    '      m = document.createElement("p");\n'
    '      m.className = "msg msg-error"; m.setAttribute("role", "alert");\n'
    '      host.appendChild(m);\n'
    '    }\n'
    '    m.textContent = text;\n'
    '  }\n')
edit(APP, "app.js - the error host", OLD_LOCK, NEW_LOCK)


def run():
    files, problems = {}, []
    for path, label, old, new in edits:
        if path not in files:
            if not os.path.exists(path):
                problems.append("MISSING FILE  " + path); continue
            files[path] = open(path, encoding="utf-8").read()
        a, b = (new, old) if REVERT else (old, new)
        n = files[path].count(a)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = files[path].replace(a, b, 1)
    if problems:
        print("\n  NOTHING WAS WRITTEN. %d anchor(s) did not match exactly once:\n" % len(problems))
        for p in problems: print("    " + p)
        print("\n  Either SOY-3 is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  SOY-3 %s. Next:  node ops/build_public.mjs   then   node SOY3-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
