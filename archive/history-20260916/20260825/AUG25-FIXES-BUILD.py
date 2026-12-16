#!/usr/bin/env python3
"""
AUG25-FIXES-BUILD.py — the four changes Nicholas asked for on 25 August 2026.

  1. Add to Calendar downloads the file instead of only saying it did.
  2. The Events page lines up with every other page instead of drawing its own,
     narrower, self-centring container inside #view.
  3. Initiatives goes — the tile, the page behind it, and the Current Initiatives
     rows on Programs, Wellness & Support and Executive. A Workshop Guide tile
     takes the tile's place and the three workshop links on the page are renamed
     to what he called them.
  4. Export roster writes the upload template's own header line, from the field
     registry, so the file it produces uploads again unchanged.

ANCHORED. Every edit asserts its anchor appears exactly once, is idempotent, and
hides behind --apply. --revert undoes them in reverse order.

  python3 AUG25-FIXES-BUILD.py --apply
  python3 AUG25-FIXES-BUILD.py --revert --apply
"""
import sys, os, json, io

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY  = "--apply"  in sys.argv
REVERT = "--revert" in sys.argv

EDITS = []          # (path, before, after, label)

def edit(path, before, after, label):
    EDITS.append((path, before, after, label))

def read(p):
    with io.open(os.path.join(ROOT, p), encoding="utf-8") as f: return f.read()

def write(p, t):
    with io.open(os.path.join(ROOT, p), "w", encoding="utf-8") as f: f.write(t)

# =====================================================================  1. iCal
EV = "repo/assets/js/pages/events.js"

edit(EV,
 'function api(action, payload) { return H().api(action, payload || {}); }\n',
 'function api(action, payload) { return H().api(action, payload || {}); }\n'
 '/* THE CALENDAR FILE. app.js owns the .ics — it is built from the instants the\n'
 '   SERVER computed, which is the only way an event either side of a daylight-saving\n'
 '   change lands on the right hour — and publishes it on the bridge as\n'
 '   addToCalendar. Both buttons on this page used to call toast() and nothing else,\n'
 '   so the screen said "Calendar file downloaded." and no file was ever written.\n'
 '   The toast now happens only after the download has been asked for, and a bridge\n'
 '   without the function says so instead of lying quietly. */\n'
 'function addToCalendar(e) {\n'
 '  var f = H().addToCalendar;\n'
 '  if (typeof f !== "function") { toast("Unable to Download the Calendar File."); return; }\n'
 '  f(e);\n'
 '  toast("Calendar file downloaded.");\n'
 '}\n',
 "events.js — one addToCalendar() through the bridge")

edit(EV,
 '    on: { click: function () { toast("Calendar file downloaded."); } } }));\n',
 '    on: { click: function () { addToCalendar(e); } } }));\n',
 "events.js — the card's Add to Calendar downloads")

edit(EV,
 '      on: { click: function () { toast("Calendar file downloaded."); } } }),\n',
 '      on: { click: function () { addToCalendar(e); } } }),\n',
 "events.js — the pop-up's Add to Calendar downloads")

# ===============================================================  2. the layout
CSS = "repo/assets/css/components.css"

edit(CSS,
 '.ev-page{max-width:var(--maxw);margin:0 auto;padding:var(--gutter)}\n',
 '/* NOT A PAGE CONTAINER. #view already carries max-width:var(--maxw) and the left\n'
 '   and right gutter (base.css .page), so declaring both again here indented the\n'
 '   whole Events page by a second gutter — and `margin:0 auto` on a grid item stops\n'
 '   it stretching, so the page shrank to fit whatever was inside it and then centred\n'
 '   that. MEASURED at 1280 before the change: the content edge sat at 143px on the\n'
 '   list, 104px on the month and 160px on the agenda, against 104px on every other\n'
 '   page on the site. The heading band, the intro and the toolbar all moved with it,\n'
 '   so switching from Calendar to Agenda visibly slid the page sideways.\n'
 '   min-width:0 stays: a grid item defaults to min-width:auto, which is what lets a\n'
 '   wide month grid push the column out instead of scrolling inside it. */\n'
 '.ev-page{min-width:0}\n',
 "components.css — .ev-page stops being a second page container")

edit(CSS,
 '@media (max-width:400px){\n  .ev-page{padding:var(--s2)}\n  .evr-quick{margin-left:0;width:100%}\n',
 '@media (max-width:400px){\n  .evr-quick{margin-left:0;width:100%}\n',
 "components.css — and its phone padding goes with it")

# ==========================================  3. Initiatives out, Workshop Guide in
APP = "repo/assets/js/app.js"

edit(APP,
 '      dpModuleList(id) + dpInitiatives(id) + dpRrrCard() + dpFeatured(id) +\n',
 '      dpModuleList(id) + dpRrrCard() + dpFeatured(id) +\n',
 "app.js — Wellness & Support drops Current Initiatives")

edit(APP,
 '      dpWorkshops(id) + dpInitiatives(id) + dpModuleList(id) +\n',
 '      dpWorkshops(id) + dpModuleList(id) +\n',
 "app.js — Programs drops Current Initiatives")

edit(APP,
 '      dpApply(id) + dpInitPicture(id) + dpModuleList(id) +\n',
 '      dpApply(id) + dpModuleList(id) +\n',
 "app.js — Executive drops Current Initiatives")

DP_INIT_OLD = (
'  /* --- component: InitiativeCards (SHARED shell, area content) ----------------------------- */\n'
'  function dpInitiatives(id) {\n'
'    var items = (((DATA.modules.initiatives || {}).items) || []).filter(function (x) { return x.area === id; });\n'
'    if (!items.length) return "";\n'
'    return \'<section class="dp-sec"><div class="dp-sech">\' +\n'
'      ed("area:" + id + ":initTitle", "Current Initiatives", "h2") + "</div>" +\n'
'      \'<div class="dp-init">\' + items.map(function (x) {\n'
'        return \'<a class="dp-initc" href="\' + esc(x.url) + \'" target="_blank" rel="noopener">\' +\n'
'          "<b>" + edt("init:" + x.id + ":title", x.title) + "</b>" +\n'
'          "<p>" + edt("init:" + x.id + ":lede", x.lede || "") + "</p></a>";\n'
'      }).join("") + "</div></section>";\n'
'  }\n\n')

DP_INIT_NEW = (
'  /* dpInitiatives() WAS HERE and is gone, 25 August 2026, with its twin dpInitPicture()\n'
'     below and the three calls to the pair. His instruction was "all of it, everywhere" — the\n'
'     Initiatives tile, the page behind it, and the Current Initiatives row on Programs,\n'
'     Wellness & Support and Executive. Deleted rather than left uncalled: an uncalled renderer\n'
'     is a thing the next person has to work out is dead.\n'
'     repo/modules/initiatives.json STAYS, and its registry entry stays with `hidden` set. The\n'
'     six initiatives are still written down and one flag brings the page back. */\n\n')

edit(APP, DP_INIT_OLD, DP_INIT_NEW, "app.js — dpInitiatives() deleted")

DP_PIC_OLD = (
'  function dpInitPicture(id) {\n'
'    var items = (((DATA.modules.initiatives || {}).items) || []).filter(function (x) {\n'
'      return x.area === id;\n'
'    });\n'
'    if (!items.length) return "";\n'
'    return \'<section class="dp-sec dp-rise"><div class="dp-sech">\' +\n'
'      edbh("area:" + id + ":initTitle", "Current Initiatives") + "</div>" +\n'
'      \'<div class="dp-initpics" data-block-list="initiatives-executive">\' +\n'
'      items.map(function (x) {\n'
'        return \'<a class="dp-initpic" href="\' + esc(x.url) + \'" target="_blank" rel="noopener"\' +\n'
'          \' data-block="init:\' + esc(x.id) + \'">\' +\n'
'          photo("init:" + x.id + ":photo", "work-openhouse.jpg", "",\n'
'                edt("init:" + x.id + ":alt", x.title)) +\n'
'          \'<span class="dp-initpic-scrim"></span>\' +\n'
'          \'<span class="dp-initpic-b"><span class="dp-initpic-t">\' +\n'
'          edt("init:" + x.id + ":title", x.title) + "</span></span></a>";\n'
'      }).join("") + "</div></section>";\n'
'  }\n')

DP_PIC_NEW = '  /* dpInitPicture() WAS HERE — see the note where dpInitiatives() was. */\n'

edit(APP, DP_PIC_OLD, DP_PIC_NEW, "app.js — dpInitPicture() deleted")

edit(APP,
 '      if (!DATA.modules.resources) want("resources");\n'
 '      if (!DATA.modules.initiatives) want("initiatives");\n'
 '      if (!DATA.modules.competencies) want("competencies");\n',
 '      if (!DATA.modules.resources) want("resources");\n'
 '      if (!DATA.modules.competencies) want("competencies");\n',
 "app.js — Wellness stops fetching the initiatives file")

edit(APP,
 '      if (!DATA.workshops) want("workshops");\n'
 '      if (!DATA.modules.initiatives) want("initiatives");\n'
 '      if (!DATA.linkRegistry) want("link-registry");\n',
 '      if (!DATA.workshops) want("workshops");\n'
 '      if (!DATA.linkRegistry) want("link-registry");\n',
 "app.js — Programs stops fetching the initiatives file")

edit(APP,
 '    if (page === "area" && parts[1] === "executive") {\n'
 '      if (!DATA.modules.initiatives) want("initiatives");\n'
 '      if (!DATA.linkRegistry) want("link-registry");\n'
 '    }\n',
 '    if (page === "area" && parts[1] === "executive") {\n'
 '      if (!DATA.linkRegistry) want("link-registry");\n'
 '    }\n',
 "app.js — Executive stops fetching the initiatives file")

REG = "repo/modules/registry.json"

edit(REG,
 '  {\n'
 '   "id": "initiatives",\n'
 '   "area": "programs",\n'
 '   "title": "Initiatives",\n'
 '   "desc": "Information on Referral Cards, the Housing Hub, Colors of Support, Dogs on Call, Little Hearts, and the open house.",\n'
 '   "type": "initiatives",\n'
 '   "status": "live",\n'
 '   "data": "modules/initiatives.json"\n'
 '  },\n',
 '  {\n'
 '   "id": "workshop-guide",\n'
 '   "area": "programs",\n'
 '   "title": "Workshop Guide",\n'
 '   "desc": "The workshop planning sheet: what each workshop covers, who runs it, and what it needs.",\n'
 '   "type": "external",\n'
 '   "status": "live",\n'
 '   "url": "https://docs.google.com/spreadsheets/d/1SK5wPi7mp3hO4k8s4r3lxJ_RV28ehQXzqmvhWps9H4g/edit"\n'
 '  },\n'
 '  {\n'
 '   "id": "initiatives",\n'
 '   "area": "programs",\n'
 '   "title": "Initiatives",\n'
 '   "desc": "Information on Referral Cards, the Housing Hub, Colors of Support, Dogs on Call, Little Hearts, and the open house.",\n'
 '   "type": "initiatives",\n'
 '   "status": "live",\n'
 '   "data": "modules/initiatives.json",\n'
 '   "hidden": true\n'
 '  },\n',
 "registry.json — Workshop Guide in, Initiatives hidden")

LREG = "repo/modules/link-registry.json"

edit(LREG,
 '   "id": "bss-request-workshop",\n   "label": "Request a Workshop",\n',
 '   "id": "bss-request-workshop",\n   "label": "View Workshops",\n',
 "link-registry — the public page is View Workshops")

edit(LREG,
 '   "id": "workshops",\n   "label": "Workshops Request",\n',
 '   "id": "workshops",\n   "label": "Request a Workshop",\n',
 "link-registry — the short link is Request a Workshop")

# ==============================================  4. the roster export round-trips
PEOPLE = "netlify/actions/people.mjs"

edit(PEOPLE,
 '  adminSetActive: {\n    tier: "admin",\n',
 '''  /* ------------------------------------------- the roster, in the shape the upload wants it --
     Added 25 August 2026. Export roster wrote nine headers typed by hand — name, roster_name,
     email, title, directorate, role_level, active, admin, last_sign_in — and three of those
     match no column the importer knows. A role level edited in the exported file was dropped in
     silence on the way back in, and eighteen fields never left the site at all. His instruction:
     "make it compatible with import the roster."

     WHY IT IS ITS OWN ACTION RATHER THAN A WIDER adminRoster. adminRoster returns four profile
     fields and runs on every visit to the People pane; the other seventeen include phone
     numbers and payroll numbers. Those travel when somebody presses Export, and at no other
     time. Same tier as adminRoster, and nothing here is new to the tier — adminPerson already
     shows a director every one of these fields, one person at a time.

     IT RETURNS ROWS, NOT A FILE. The browser writes the CSV from its own copy of the field
     registry, which is the same list the importer matches its header against, so the two
     halves of the round trip cannot drift into two ideas of what a column is called.

     `name` IS THE STORED NAME, brackets and all. shownName() would hand back "Katie Bell" for
     "Katherine (Katie) Bell", and re-importing that file would then erase the real name — the
     exact class of loss this action exists to close. */
  adminRosterExport: {
    tier: "admin",
    async run() {
      const rows = await sql`SELECT username, name, tier, active, profile FROM people`;
      const out = rows.map((p) => {
        const prof = p.profile || {};
        const row = { username: p.username, name: p.name || "", tier: p.tier, active: p.active };
        for (const f of FIELDS) if (!f.core) row[f.key] = prof[f.key] == null ? "" : String(prof[f.key]);
        return row;
      });
      out.sort((a, b) => nameKey(rosterNameOf(a.name || a.username)).localeCompare(nameKey(rosterNameOf(b.name || b.username))));
      return ok({ rows: out });
    },
  },

  adminSetActive: {\n    tier: "admin",\n''',
 "people.mjs — adminRosterExport")

edit(APP,
 '        return done({ ok: true, year: acadYear(), roster: rows });\n      }\n',
 '''        return done({ ok: true, year: acadYear(), roster: rows });
      }
      /* MIRRORS netlify/actions/people.mjs's adminRosterExport, field for field. Read the note
         there. Same tier, same shape, same stored `name` — a Mock that handed back the shown
         name would make the preview prove a round trip the live site does not have. */
      if (action === "adminRosterExport") {
        var exRows = Object.keys(s.users).map(function (k) {
          var r = s.users[k], prof = r.profile || {};
          var row = { username: k, name: r.name || "", tier: r.tier || (r.admin ? "director" : "member"), active: r.active };
          FIELD_REGISTRY.fields.forEach(function (f) {
            if (f.core) return;
            row[f.key] = prof[f.key] == null ? "" : String(prof[f.key]);
          });
          return row;
        });
        exRows.sort(function (a, b) {
          return nameKey(rosterNameOf(a.name || a.username)).localeCompare(nameKey(rosterNameOf(b.name || b.username)));
        });
        return done({ ok: true, rows: exRows });
      }
''',
 "app.js — the Mock's adminRosterExport")

ROSTER_CSV_OLD = (
'  function rosterCSV(roster) {\n'
'    /* BOTH names, always. An exported roster ends up beside payroll or a university\n'
'       record, and a file that carries only "Lilly Martin" cannot be reconciled against one\n'
'       that says "Lillian Martin". The roster column repeats the shown name when there is no\n'
'       nickname, so the column is never empty and never needs interpreting. */\n'
'    var head = ["name", "roster_name", "email", "title", "directorate", "role_level", "active", "admin", "last_sign_in"];\n'
'    return [head.join(",")].concat(roster.map(function (r) {\n'
'      return [\'"\' + r.name.replace(/"/g, \'""\') + \'"\',\n'
'        \'"\' + String(r.rosterName || r.name).replace(/"/g, \'""\') + \'"\', r.username,\n'
'        \'"\' + String(r.title || "").replace(/"/g, \'""\') + \'"\',\n'
'        \'"\' + String(r.directorate || "").replace(/"/g, \'""\') + \'"\',\n'
'        \'"\' + String(r.roleLevel || "").replace(/"/g, \'""\') + \'"\',\n'
'        r.active, r.admin, r.lastSignin || ""].join(",");\n'
'    })).join("\\n");\n'
'  }\n')

ROSTER_CSV_NEW = (
'  /* THE EXPORT IS THE TEMPLATE, FILLED IN. Rebuilt 25 August 2026 on his instruction:\n'
'     "make it compatible with import the roster."\n'
'\n'
'     WHAT IT WAS. Nine headers typed by hand — name, roster_name, email, title, directorate,\n'
'     role_level, active, admin, last_sign_in. Three of them match nothing the importer knows:\n'
'     `roster_name` and `role_level` are not aliases of anything (the importer lowercases and\n'
'     trims a header, it does not strip underscores) and `last_sign_in` is not a field. So a\n'
'     role level edited in the exported file was thrown away on the way back in without a word,\n'
'     and eighteen fields were never in the file to edit.\n'
'\n'
'     WHAT IT IS. The header line IS FIELD_REG.templateCsv — the same line Download the\n'
'     template writes, built from the same registry the importer matches against — so a file\n'
'     that comes out of here goes back in unchanged. Both names are still carried: `name` is\n'
'     the stored name with its brackets, which is what a nickname lives in, so nothing about\n'
'     "Katherine (Katie) Bell" is lost on the round trip.\n'
'\n'
'     Starting password is a COLUMN AND IT IS ALWAYS BLANK. The site scrambles a starting\n'
'     password the moment it arrives and cannot read one back; a blank cell never replaces what\n'
'     is stored. The column keeps the two files the same shape and does nothing else. */\n'
'  function rosterCSV(rows) {\n'
'    var fields = (FIELD_REG.fields || []);\n'
'    var cell = function (v) {\n'
'      var t = String(v == null ? "" : v);\n'
'      return /[",\\n\\r]/.test(t) ? \'"\' + t.replace(/"/g, \'""\') + \'"\' : t;\n'
'    };\n'
'    var head = fields.map(function (f) { return cell(f.label); }).join(",");\n'
'    return [head].concat((rows || []).map(function (r) {\n'
'      return fields.map(function (f) {\n'
'        if (f.key === "startingPassword") return "";\n'
'        if (f.key === "active") return r.active ? "TRUE" : "FALSE";\n'
'        return cell(r[f.key]);\n'
'      }).join(",");\n'
'    })).join("\\n") + "\\n";\n'
'  }\n')

edit(APP, ROSTER_CSV_OLD, ROSTER_CSV_NEW, "app.js — rosterCSV writes the template's header")

CSV_BTN_OLD = (
'        csvBtn.addEventListener("click", function () {\n'
'          var blob = new Blob([rosterCSV(ROSTER_CACHE || res.roster)], { type: "text/csv" });\n'
'          var a = document.createElement("a");\n'
'          a.href = URL.createObjectURL(blob);\n'
'          a.download = "intranet-roster-" + yearLabel().replace("\\u2013", "-") + ".csv";\n'
'          document.body.appendChild(a); a.click(); a.remove();\n'
'          toast(edt("app:adminHome:csv-downloaded", "CSV downloaded."));\n'
'        });\n')

CSV_BTN_NEW = (
'        csvBtn.addEventListener("click", function () { downloadRosterCsv(); });\n')

edit(APP, CSV_BTN_OLD, CSV_BTN_NEW, "app.js — Export roster CSV goes through the one downloader")

DL_FN = (
'  /* ONE DOWNLOAD, TWO BUTTONS. Export roster CSV on the People pane and Download the current\n'
'     roster on the Import screen write the same file from the same call — his instruction,\n'
'     25 August 2026: "import the roster should also have the option to download the current\n'
'     roster". A second copy of this would be a second idea of what the export is, which is the\n'
'     defect it was just rebuilt to close.\n'
'     It calls adminRosterExport rather than reusing the roster already on the page: the People\n'
'     pane holds four profile fields and the file needs twenty-two. */\n'
'  function downloadRosterCsv() {\n'
'    return api("adminRosterExport", {}).then(function (r) {\n'
'      if (!r || !r.ok) { toast(edt("app:adminHome:csv-failed", "Unable to Download the Roster.")); return false; }\n'
'      downloadText(rosterCSV(r.rows || []), "intranet-roster-" + yearLabel().replace("\\u2013", "-") + ".csv");\n'
'      toast(edt("app:adminHome:csv-downloaded", "CSV downloaded."));\n'
'      return true;\n'
'    });\n'
'  }\n\n'
'  function adminImport(p) {\n')

edit(APP, '  function adminImport(p) {\n', DL_FN, "app.js — downloadRosterCsv()")

edit(APP,
 '      ed("admin:importHow", "Download the template, complete it, and upload the file. Similar column names are matched automatically. Review and select changes before applying them.", "p", "muted") +\n',
 '      ed("admin:importHow", "Download the template to add people, or the current roster to change people already on it. Complete the file and upload it. Similar column names are matched automatically. Review and select changes before applying them.", "p", "muted") +\n',
 "app.js — the Import screen says there are two files to start from")

edit(APP,
 '      icon("i-download") + edb("admin:importSample", "Download the template") + "</button>" +\n',
 '      icon("i-download") + edb("admin:importSample", "Download the template") + "</button>" +\n'
 '      \'<button type="button" class="btn btn-secondary btn-compact" id="imp-roster">\' +\n'
 '      icon("i-download") + edb("admin:importRoster", "Download the current roster") + "</button>" +\n',
 "app.js — the Import screen gets the roster download")

edit(APP,
 '      downloadText(FIELD_REG.templateCsv || "", "badger-supports-roster-template.csv");\n    });\n',
 '      downloadText(FIELD_REG.templateCsv || "", "badger-supports-roster-template.csv");\n    });\n'
 '    document.getElementById("imp-roster").addEventListener("click", function () { downloadRosterCsv(); });\n',
 "app.js — and its handler")

# -------------------------------------- the CSS the two deleted renderers left behind
ICSS = "repo/assets/css/intranet.css"

edit(ICSS,
 '.dp-area .dp-initc{color:var(--ink)}\n.dp-area .dp-list a .ic{width:17px;height:17px;flex:0 0 auto}\n',
 '.dp-area .dp-list a .ic{width:17px;height:17px;flex:0 0 auto}\n',
 "intranet.css — the initiative card's ink rule goes")

edit(ICSS,
 '.dp-area .dp-init{display:grid;gap:var(--s4);grid-template-columns:repeat(auto-fit,minmax(256px,1fr))}\n'
 '.dp-area .dp-initc{padding:var(--dp-pad);background:var(--acc-tint);border-radius:var(--radius);\n'
 '  border:1px solid var(--acc);display:block;text-decoration:none;color:inherit}\n'
 '.dp-area .dp-initc:hover{background:var(--surface-card)}\n'
 '.dp-area .dp-initc b{display:block;font-family:var(--font-display);font-size:var(--fs-6);\n'
 '  line-height:var(--lh-heading);color:var(--acc-ink)}\n'
 '.dp-area .dp-initc p{margin:4px 0 0;font-size:var(--fs-4);line-height:var(--lh-body);\n'
 '  color:var(--ink-strong)}\n',
 '/* .dp-init / .dp-initc WERE HERE. Gone with dpInitiatives() on 25 August 2026 — a rule\n'
 '   nothing can match is dead weight the next person has to prove is dead. */\n',
 "intranet.css — the initiative card block goes")

edit(ICSS,
 '/* --- component: InitiativePicture (EXECUTIVE) -----------------------------------------------\n'
 '   The name sits ON the card rather than under it, so the thing is one object rather than a\n'
 '   picture with a caption — and on a SOLID band rather than a gradient, because this card\'s\n'
 '   picture is a poster whose own words run top to bottom (see dpInitPicture\'s comment for the\n'
 '   four crops that were rendered and rejected). An opaque band cannot collide with anything.\n'
 '\n'
 '   264px, not 210px. The 210 was the height of the PICTURE on a card whose title floated over\n'
 '   it; the band takes 54px, so holding 210 would have shrunk the picture by a quarter to pay\n'
 '   for a change that was meant to add. */\n'
 '.dp-area .dp-initpics{display:grid;gap:var(--s3);grid-template-columns:1fr}\n'
 '.dp-area .dp-initpic{position:relative;display:flex;flex-direction:column;justify-content:flex-end;\n'
 '  border-radius:var(--radius);overflow:hidden;min-height:264px;text-decoration:none;\n'
 '  color:inherit;background:var(--charcoal)}\n'
 '/* THIS LINE IS WHY THE PICTURE DRAWS. photo() wraps every image in `.img-slot`, and\n'
 '   components.css gives that span position:relative — so an img inside it with inset:0 and\n'
 '   height:100% sizes against the SPAN, which holds nothing but that absolute child and is\n'
 '   therefore 0px tall. The picture loaded, threw nothing, passed every class check, and\n'
 '   rendered as a black rectangle for a whole build. The repo already answers this for .hero,\n'
 '   .area-hero, .home-ban, .dp-head and .dp-lead; this is the sixth, in the same form. */\n'
 '.dp-area .dp-initpic > .img-slot{position:absolute;inset:0}\n'
 '.dp-area .dp-initpic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n'
 '.dp-area .dp-initpic-scrim{position:absolute;inset:0;\n'
 '  background:linear-gradient(180deg,rgba(182,0,0,.10) 0%,rgba(182,0,0,.34) 62%,rgba(182,0,0,.52) 100%)}\n'
 '.dp-area .dp-initpic-b{position:relative;display:flex;align-items:flex-end;\n'
 '  padding:var(--s3) var(--pad-card);background:var(--own-exec)}\n'
 '/* --fs-h2 (26px), not --fs-h3 (20px). The next step up is --fs-h1, which is the PAGE title\'s\n'
 '   size — a card heading that matches the h1 above it stops reading as a card. */\n'
 '.dp-area .dp-initpic-t{font-family:var(--font-display);font-size:var(--fs-h2);\n'
 '  line-height:var(--lh-heading);color:var(--white)}\n'
 '.dp-area a.dp-initpic:focus-visible{outline:3px solid var(--charcoal);outline-offset:2px}\n',
 '/* component: InitiativePicture (EXECUTIVE) WAS HERE, and went with dpInitPicture() on\n'
 '   25 August 2026. The .img-slot lesson it carried is not lost: .hero, .area-hero, .home-ban,\n'
 '   .dp-head and .dp-lead all still answer it, and this was the sixth copy of that answer. */\n',
 "intranet.css — the executive initiative picture block goes")

# =====================================================================  the runner
def run():
    """A plan per edit, all validated before anything is written.

    THE TEST IS NOT `does the source text appear`. An INSERTION keeps its own anchor inside
    the result — `function adminImport(p) {` is the last line of the block that replaces it —
    so an applied insertion still matches its own source and applies a second time. That is
    not hypothetical: it duplicated downloadRosterCsv() on the first run of this script.
    A DELETION has the opposite shape: the result is a substring of the source, so the result
    already "appears" before anything has been done.
    So the rule is decided by which one contains which, and never by a bare count."""
    order = list(reversed(EDITS)) if REVERT else EDITS
    plans = []
    for path, before, after, label in order:
        src, dst = (after, before) if REVERT else (before, after)
        if not src or not dst:
            print("BAD EDIT (an empty side cannot be found or undone): %s" % label); sys.exit(1)
        txt = read(path)
        n, m = txt.count(src), txt.count(dst)
        if src in dst:                       # insertion: the result carries the anchor
            done = m >= 1
        elif dst in src:                     # deletion: the source carries the result
            done = n == 0 and m >= 1
        else:
            done = n == 0 and m >= 1
        if done:
            plans.append((path, None, None, label, "already")); continue
        if n != 1:
            print("ANCHOR FAILED (%d source match(es), %d result match(es)): %s\n  in %s"
                  % (n, m, label, path))
            sys.exit(1)
        plans.append((path, src, dst, label, "ok"))

    for path, src, dst, label, state in plans:
        if state == "already":
            print("  = %s" % label); continue
        if not APPLY:
            print("  \u00b7 %s" % label); continue
        write(path, read(path).replace(src, dst, 1))
        print("  %s %s" % ("<" if REVERT else ">", label))

    if not APPLY:
        print("\ndry run — nothing written. add --apply")
    else:
        print("\n%s %d edit(s)" % ("reverted" if REVERT else "applied", len(plans)))

run()
