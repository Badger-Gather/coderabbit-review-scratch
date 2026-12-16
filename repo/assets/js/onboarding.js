/* The Leadership Onboarding form's page. Two doors, one page: a signed-in member
   (onboardingForm) or an applicant on the status page's cookie session
   (applicantOnboardingForm). Which door answered is the page's own business; the
   server never takes a name from the request.
   GAP-FILLING IS THE SHAPE OF THE PAGE: a question the person has answered shows
   its answer as on record, with a Change button; only a question they touch is
   sent back, so leaving a question alone keeps the answer on record — the
   returning leader's skip. Agreements are the exception: they are answered fresh
   each year, so an agreement already given at this version shows its date and is
   not asked again until the form's year turns. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* The page's wording (assets/js/page-text.js, loaded before this script): a wording
     saved in the copy editor wins; the words at each call site are the built-ins it
     falls back to — the same words this page has always printed, moved into the copy
     system by the editability fix of 3 December 2026, never rewritten. This covers the
     form a member or applicant fills in; the directors' form editor further down is
     admin tooling and keeps its words in code, as the audit's other admin tooling
     does. The fallback here is the same rule with no store behind it, so the page
     still paints its own words if that script ever fails to load. */
  var edt = window.edt || function (key, text) { return text == null ? "" : String(text); };
  var edf = window.edf || function (key, tpl, vars) {
    return edt(key, tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
  };
  var textReady = window.PAGE_TEXT && window.PAGE_TEXT.ready || Promise.resolve();
  function stampShell() {
    document.title = edt("onb:heading", "Badger Supports Leadership Onboarding");
    document.querySelector("h1").textContent = edt("onb:heading", "Badger Supports Leadership Onboarding");
    $("onb-message").textContent = edt("onb:loading", "Loading your form…");
    var foot = document.querySelector("p.small");
    foot.childNodes[0].textContent = edt("onb:questions-before", "Please direct your questions to ");
    foot.querySelector("a").textContent = edt("onb:questions-link", "directors@badgersupports.org");
  }
  stampShell();
  var door = null; /* "onboarding" (member) or "applicantOnboarding" (applicant) */
  var state = null;
  var touched = {}; /* question id -> true once the person edits that question */

  function text(tag, words, className) { var n = document.createElement(tag); n.textContent = words; if (className) n.className = className; return n; }
  async function post(action, body) {
    /* WF265-3 — the same 30-second timeout apiReal() carries. */
    var ctl = null;
    try {
      if (typeof AbortController !== "undefined") {
        ctl = new AbortController();
        setTimeout(function () { try { ctl.abort(); } catch (e) { /* already gone */ } }, 30000);
      }
    } catch (e) { ctl = null; }
    var response = await fetch("/api", { method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "text/plain;charset=UTF-8" }, body: JSON.stringify(Object.assign({ action: action }, body || {})), signal: ctl ? ctl.signal : undefined });
    return response.json();
  }
  function day(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  }

  /* ---------------- the person's form ---------------- */

  function questionNode(q) {
    var wrap = document.createElement("div"); wrap.className = "onb-q"; wrap.dataset.qid = q.id;
    var label = text("span", q.label + (q.required ? " *" : ""), "onb-q-label");
    wrap.appendChild(label);
    if (q.help) wrap.appendChild(text("p", q.help, "onb-help"));
    var err = text("p", "", "onb-error"); err.hidden = true;
    /* The id is the field-error helper's convention — <control id>-err — so
       the question's control can point its aria-describedby at this sentence. */
    err.id = "onb-q-" + q.id + "-err";
    wrap.appendChild(err);
    wrap._error = err;

    if (q.kind === "ack") {
      wrap.appendChild(text("p", q.statement || "", "onb-statement"));
      if (q.answered) {
        wrap.appendChild(text("p", edf("onb:agreed-on", "Agreed on {date}.", { date: day(q.acceptedAt) }), "onb-onrecord"));
      } else {
        var row = document.createElement("div"); row.className = "onb-check";
        var box = document.createElement("input"); box.type = "checkbox"; box.id = "onb-q-" + q.id;
        var lab = document.createElement("label"); lab.htmlFor = box.id; lab.textContent = edt("onb:agree", "I agree");
        row.appendChild(box); row.appendChild(lab); wrap.appendChild(row);
        wrap._read = function () { return box.checked ? true : undefined; };
      }
      return wrap;
    }
    if (q.kind === "task") {
      if (q.answered) {
        wrap.appendChild(text("p", edt("onb:done-note", "Done."), "onb-onrecord"));
      } else {
        var trow = document.createElement("div"); trow.className = "onb-check";
        var tbox = document.createElement("input"); tbox.type = "checkbox"; tbox.id = "onb-q-" + q.id;
        var tlab = document.createElement("label"); tlab.htmlFor = tbox.id; tlab.textContent = edt("onb:done", "Done");
        trow.appendChild(tbox); trow.appendChild(tlab); wrap.appendChild(trow);
        wrap._read = function () { return tbox.checked ? true : undefined; };
      }
      return wrap;
    }
    if (q.kind === "photo") {
      if (q.answered) wrap.appendChild(text("p", edt("onb:headshot-on-record", "Your headshot is on your record."), "onb-onrecord"));
      var file = document.createElement("input"); file.type = "file"; file.accept = "image/*"; file.id = "onb-q-" + q.id + "-file";
      var link = document.createElement("input"); link.type = "url"; link.maxLength = 2000; link.id = "onb-q-" + q.id;
      wrap.appendChild(file); wrap.appendChild(link);
      var photoValue = "";
      file.addEventListener("change", function () {
        var f = file.files && file.files[0]; if (!f) { photoValue = ""; return; }
        var img = new Image();
        img.onload = function () {
          /* The headshot becomes the profile photo, so it is held to the profile
             photo's ceiling (PHOTO_MAX_CHARS in netlify/lib/store.mjs), the way
             the account photo picker holds it (encodeFit in app.js): step the
             quality down, then the width, until the result fits. If nothing
             fits, the smallest rendering is sent and the server refuses it. */
          var widths = [1, 0.8, 0.62, 0.48, 0.36];
          var qs = [0.78, 0.68, 0.58, 0.48, 0.38, 0.3];
          var scale = Math.min(1, 1000 / Math.max(img.width, img.height));
          var fullW = Math.max(1, Math.round(img.width * scale));
          var fullH = Math.max(1, Math.round(img.height * scale));
          var best = "";
          for (var i = 0; i < widths.length && !photoValue; i++) {
            var w = Math.max(48, Math.round(fullW * widths[i]));
            var h = Math.max(32, Math.round(fullH * (w / fullW)));
            var c = document.createElement("canvas");
            c.width = w; c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            for (var j = 0; j < qs.length; j++) {
              var d = c.toDataURL("image/jpeg", qs[j]);
              if (!best || d.length < best.length) best = d;
              if (d.length <= 24000) { photoValue = d; break; }
            }
          }
          if (!photoValue) photoValue = best;
          touched[q.id] = true; URL.revokeObjectURL(img.src);
        };
        img.src = URL.createObjectURL(f);
      });
      link.addEventListener("input", function () { touched[q.id] = true; });
      wrap._read = function () {
        if (link.value.trim()) return link.value.trim();
        return photoValue || undefined;
      };
      return wrap;
    }
    /* profile, name and text questions: an answered one shows its answer with a
       Change button; the input exists either way but stays hidden until asked
       for, and only a touched question is sent back. */
    var input;
    if (q.kind === "text" || (q.value && q.value.length > 90)) {
      input = document.createElement("textarea"); input.value = q.value || "";
    } else if (Array.isArray(q.choices) && q.choices.length) {
      input = document.createElement("select");
      var blank = document.createElement("option"); blank.value = ""; blank.textContent = ""; input.appendChild(blank);
      q.choices.forEach(function (c) { var o = document.createElement("option"); o.value = c; o.textContent = c; input.appendChild(o); });
      input.value = q.value || "";
    } else {
      input = document.createElement("input"); input.type = "text"; input.value = q.value || ""; input.maxLength = 2000;
    }
    input.id = "onb-q-" + q.id;
    input.setAttribute("aria-label", q.label);
    if (q.id === "wiscard") { input.inputMode = "numeric"; input.autocomplete = "off"; }
    if (q.answered) {
      var shown = q.id === "wiscard" ? edt("onb:on-record", "On record.") : (q.value || "");
      var rec = text("p", shown, "onb-onrecord"); wrap.appendChild(rec);
      var change = text("button", edt("onb:change", "Change"), "quiet onb-change"); change.type = "button";
      change.addEventListener("click", function () { rec.hidden = true; change.hidden = true; input.hidden = false; input.focus(); });
      wrap.appendChild(change);
      input.hidden = true;
    }
    input.addEventListener("input", function () { touched[q.id] = true; });
    input.addEventListener("change", function () { touched[q.id] = true; });
    wrap.appendChild(input);
    wrap._read = function () { return input.value; };
    return wrap;
  }

  function paintForm(st) {
    state = st; touched = {};
    var record = $("onb-record"), form = $("onb-form");
    record.textContent = ""; record.hidden = false;
    var head = document.createElement("div"); head.className = "onb-box" + (st.complete ? " onb-complete" : "");
    if (st.name) head.appendChild(text("p", st.name, "onb-role"));
    record.appendChild(head);
    form.textContent = ""; form.hidden = false;
    var sectionName = null, box = null;
    st.questions.forEach(function (q) {
      if ((q.section || "") !== sectionName) {
        sectionName = q.section || "";
        box = document.createElement("section"); box.className = "onb-box";
        if (sectionName) box.appendChild(text("h2", sectionName));
        form.appendChild(box);
      }
      box.appendChild(questionNode(q));
    });
    var actions = document.createElement("div"); actions.className = "onb-actions";
    var send = text("button", edt("onb:submit", "Submit"), ""); send.type = "submit"; send.id = "onb-send";
    actions.appendChild(send);
    form.appendChild(actions);
    $("onb-message").textContent = "";
  }

  async function submit(event) {
    event.preventDefault();
    var answers = {};
    document.querySelectorAll("#onb-form .onb-q").forEach(function (node) {
      var id = node.dataset.qid;
      if (!node._read) return;
      var q = state.questions.find(function (x) { return x.id === id; });
      if (!q) return;
      if ((q.kind === "profile" || q.kind === "name" || q.kind === "text") && !touched[id]) return;
      var v = node._read();
      if (v !== undefined) answers[id] = v;
    });
    var send = $("onb-send"); send.disabled = true;
    try {
      var out = await post(door + "Submit", { answers: answers });
      if (!out || !out.ok || !out.filed) { $("onb-message").textContent = (out && out.error) || edt("onb:send-failed", "Unable to Send. Try again."); return; }
      var filed = out.filed;
      await load();
      /* The errors are tied to their questions AFTER the repaint, on the
         fresh nodes: this used to set them before load() repainted the
         form, so the repaint threw the marked nodes away and nobody ever
         saw a per-question error. The tie itself is the portal helper's
         convention (CON-03, 30 November 2026) — aria-invalid on the
         question's control, aria-describedby naming the error sentence —
         set inline here because this page is standalone: the build
         publishes only this page's own script for it (the exit-survey
         and invite pages are built the same way), and the helper module
         ships inside the portal's bundle, which this page never loads.
         Focus moves to the first failed question. */
      var firstBad = null;
      document.querySelectorAll("#onb-form .onb-q").forEach(function (node) {
        var e = filed.errors && filed.errors[node.dataset.qid];
        if (!e) return;
        node._error.textContent = e; node._error.hidden = false;
        var ctl = document.getElementById("onb-q-" + node.dataset.qid);
        if (ctl) {
          ctl.setAttribute("aria-invalid", "true");
          var ids = (ctl.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
          if (ids.indexOf(node._error.id) < 0) ids.push(node._error.id);
          ctl.setAttribute("aria-describedby", ids.join(" "));
          if (!firstBad) firstBad = ctl;
        }
      });
      if (firstBad) firstBad.focus();
      $("onb-message").textContent = filed.complete
        ? edt("onb:filed", "Your form is in.")
        : edf("onb:filed-missing", "Your form is filed. Still missing: {missing}.", { missing: (filed.missing || []).join(", ") });
    } catch (_) {
      $("onb-message").textContent = edt("onb:send-unreachable", "Unable to Send. Check your connection and try again.");
    } finally { send.disabled = false; }
  }
  $("onb-form").addEventListener("submit", submit);

  /* ---------------- the directors' editor ---------------- */

  var KIND_LABELS = { profile: "Profile answer", name: "Preferred name", photo: "Headshot", ack: "Agreement", task: "Task", text: "Open answer" };
  function editorRow(q) {
    var row = document.createElement("div"); row.className = "onb-editor-row"; row._q = Object.assign({}, q);
    var label = document.createElement("input"); label.type = "text"; label.value = q.label || ""; label.maxLength = 200;
    label.setAttribute("aria-label", "Question wording"); label.placeholder = "Question wording";
    var kind = document.createElement("select");
    Object.keys(KIND_LABELS).forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = KIND_LABELS[k]; kind.appendChild(o); });
    kind.value = q.kind || "text";
    var section = document.createElement("input"); section.type = "text"; section.value = q.section || ""; section.maxLength = 80;
    section.setAttribute("aria-label", "Section"); section.placeholder = "Section";
    var help = document.createElement("textarea"); help.value = q.help || ""; help.maxLength = 4000;
    help.setAttribute("aria-label", "Help text"); help.placeholder = "Help text";
    var field = document.createElement("input"); field.type = "text"; field.value = q.field || ""; field.maxLength = 60;
    field.setAttribute("aria-label", "Profile field"); field.placeholder = "Profile field (profile questions only)";
    var statement = document.createElement("textarea"); statement.value = q.statement || ""; statement.maxLength = 2000;
    statement.setAttribute("aria-label", "Agreement statement"); statement.placeholder = "Agreement statement (agreements only)";
    var reqRow = document.createElement("div"); reqRow.className = "onb-check";
    var req = document.createElement("input"); req.type = "checkbox"; req.checked = !!q.required; req.id = "onb-req-" + q.id;
    var reqLab = document.createElement("label"); reqLab.textContent = "Required"; reqLab.htmlFor = req.id;
    reqRow.appendChild(req); reqRow.appendChild(reqLab);
    var tools = document.createElement("div"); tools.className = "onb-row-tools";
    [["Up", -1], ["Down", 1]].forEach(function (pair) {
      var b = text("button", pair[0], "quiet"); b.type = "button";
      b.addEventListener("click", function () {
        var parent = row.parentNode; if (!parent) return;
        if (pair[1] < 0 && row.previousElementSibling) parent.insertBefore(row, row.previousElementSibling);
        if (pair[1] > 0 && row.nextElementSibling) parent.insertBefore(row.nextElementSibling, row);
      });
      tools.appendChild(b);
    });
    var del = text("button", "Remove", "quiet"); del.type = "button";
    del.addEventListener("click", function () { row.remove(); });
    tools.appendChild(del);
    row.appendChild(label); row.appendChild(kind); row.appendChild(section); row.appendChild(help);
    row.appendChild(field); row.appendChild(statement); row.appendChild(reqRow); row.appendChild(tools);
    row._read = function () {
      var out = { id: row._q.id, kind: kind.value, label: label.value.trim(), help: help.value.trim(), required: req.checked };
      if (section.value.trim()) out.section = section.value.trim();
      if (kind.value === "profile") out.field = field.value.trim();
      if (kind.value === "ack") out.statement = statement.value.trim();
      return out;
    };
    return row;
  }
  function slug(s, taken) {
    var base = String(s || "question").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "question";
    var id = base, n = 2;
    while (taken[id]) { id = base + "-" + n; n++; }
    taken[id] = true; return id;
  }
  function paintEditor(data) {
    var ed = $("onb-editor");
    ed.textContent = ""; ed.hidden = false;
    ed.className = "onb-editor";
    ed.appendChild(text("h2", "Form editor"));
    ed.appendChild(text("p", data.form.saved
      ? "This is version " + data.form.version + " of the form, for " + data.form.year + ". Saving makes a new version; answers already filed stay tied to the version they answered."
      : "This form has not been saved yet. It is the built-in first version, for " + data.form.year + ". Saving makes version 2.", ""));
    var year = document.createElement("input"); year.type = "text"; year.value = data.form.year || ""; year.maxLength = 40;
    year.setAttribute("aria-label", "Year label");
    ed.appendChild(text("span", "Year label", "onb-q-label")); ed.appendChild(year);
    var list = document.createElement("div"); list.id = "onb-editor-list";
    (data.form.questions || []).forEach(function (q) { list.appendChild(editorRow(q)); });
    ed.appendChild(list);
    var tools = document.createElement("div"); tools.className = "onb-actions";
    var add = text("button", "Add a question", "quiet"); add.type = "button";
    add.addEventListener("click", function () {
      var taken = {}; list.querySelectorAll(".onb-editor-row").forEach(function (r) { taken[r._q.id] = true; });
      var row = editorRow({ id: slug("question", taken), kind: "text", label: "", help: "", required: false });
      list.appendChild(row);
    });
    var save = text("button", "Save as a new version", ""); save.type = "button";
    var msg = text("p", "", ""); msg.id = "onb-editor-message"; msg.setAttribute("role", "status");
    save.addEventListener("click", async function () {
      save.disabled = true;
      try {
        var questions = [];
        list.querySelectorAll(".onb-editor-row").forEach(function (r) { questions.push(r._read()); });
        var out = await post("adminOnboardingSaveForm", { year: year.value.trim(), questions: questions });
        if (!out || !out.ok) { msg.textContent = (out && out.error) || "Unable to Save. Check the questions and try again."; return; }
        msg.textContent = "Saved as version " + out.form.version + " for " + out.form.year + ".";
        var again = await post("adminOnboardingForm");
        if (again && again.ok) paintEditor(again);
      } catch (_) { msg.textContent = "Unable to Save. Check your connection and try again."; }
      finally { save.disabled = false; }
    });
    tools.appendChild(add); tools.appendChild(save); ed.appendChild(tools); ed.appendChild(msg);
    if (Array.isArray(data.versions) && data.versions.length) {
      ed.appendChild(text("h2", "Versions"));
      var vlist = document.createElement("ul"); vlist.className = "onb-missing";
      data.versions.forEach(function (v) {
        vlist.appendChild(text("li", "Version " + v.version + " · " + v.year + (v.created_at ? " · saved " + day(v.created_at) : "")));
      });
      ed.appendChild(vlist);
    }
    var missing = data.missing || { people: [] };
    ed.appendChild(text("h2", "Not filed yet"));
    ed.appendChild(text("p", missing.people.length
      ? missing.people.length + (missing.people.length === 1 ? " person has" : " people have") + " not finished the form for " + missing.year + "."
      : "Everyone has finished the form for " + missing.year + ".", ""));
    if (missing.people.length) {
      var mlist = document.createElement("ul"); mlist.className = "onb-missing";
      missing.people.forEach(function (p) {
        mlist.appendChild(text("li", p.name + " — missing: " + (p.missing || []).join(", ")));
      });
      ed.appendChild(mlist);
      var rtools = document.createElement("div"); rtools.className = "onb-actions";
      var remind = text("button", "Email everyone on this list", ""); remind.type = "button";
      var rmsg = text("p", "", ""); rmsg.setAttribute("role", "status");
      remind.addEventListener("click", async function () {
        remind.disabled = true;
        try {
          var out = await post("adminOnboardingRemind");
          rmsg.textContent = !out || !out.ok ? ((out && out.error) || "Unable to Send. Try again.")
            : out.queued + " of " + out.considered + " emails queued.";
        } catch (_) { rmsg.textContent = "Unable to Send. Check your connection and try again."; }
        finally { remind.disabled = false; }
      });
      rtools.appendChild(remind); ed.appendChild(rtools); ed.appendChild(rmsg);
    }
  }

  /* ---------------- loading ---------------- */

  async function load() {
    var member = await post("onboardingForm").catch(function () { return null; });
    if (member && member.ok && member.form) {
      door = "onboarding";
      paintForm(member.form);
      var admin = await post("adminOnboardingForm").catch(function () { return null; });
      if (admin && admin.ok) paintEditor(admin);
      return;
    }
    var applicant = await post("applicantOnboardingForm").catch(function () { return null; });
    if (applicant && applicant.ok && applicant.form) { door = "applicantOnboarding"; paintForm(applicant.form); return; }
    if (applicant && applicant.ok && applicant.pending) {
      $("onb-message").textContent = edt("onb:not-ready", "Your Connect account is not ready yet. The form opens when your account is ready — your application status page shows where things stand.");
      return;
    }
    $("onb-message").textContent = edt("onb:unavailable", "This page is not available. Open the form from your application status page or by signing in to Connect.");
  }
  textReady.then(function () { stampShell(); load(); });
})();
