/* demo-editor — the kit's Tier 1/2 editing demonstration (refinement
   Pass 5). Works on a fetched copy of a composed page, in the browser:
   sections can be added, removed, reordered, hidden, re-varianted and
   flipped; text with data-edit-key can be edited; images can be
   replaced from the kit asset set; the theme can be switched; versions
   save to localStorage and restore. Nothing here writes to the site's
   files, and nothing here can reach sign-in, permissions, payment, or
   approval state — the boundary in editing/README.md holds by
   construction: the editor only addresses [data-k-section] wrappers
   and [data-edit-key] text inside them. */
(function () {
  var preview = document.getElementById("ed-preview");
  var listEl = document.getElementById("ed-list");
  var pageSel = document.getElementById("ed-page");
  var themeSel = document.getElementById("ed-theme");
  var addSel = document.getElementById("ed-add");
  var statusEl = document.getElementById("ed-status");
  var selectedBox = document.getElementById("ed-selected");
  var textsEl = document.getElementById("ed-texts");
  var versionsEl = document.getElementById("ed-versions");
  var currentPage = null, selected = null;

  window.ED_PAGES.forEach(function (p) {
    var o = document.createElement("option"); o.value = p; o.textContent = p; pageSel.appendChild(o);
  });
  Object.keys(window.ED_LIBRARY).sort().forEach(function (name) {
    var o = document.createElement("option"); o.value = name; o.textContent = name; addSel.appendChild(o);
  });
  themeSel.value = window.ED_THEME || "none";

  function status(msg) { statusEl.textContent = msg; }
  function sections() { return Array.prototype.slice.call(preview.querySelectorAll("[data-k-section]")); }

  function refreshList() {
    listEl.innerHTML = "";
    sections().forEach(function (sec) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button"; b.className = "ed-listbtn";
      var meta = (window.ED_META || {})[sec.getAttribute("data-k-section")];
      b.textContent = sec.getAttribute("data-k-section") + (meta ? " — " + meta.component : "") + (sec.hidden ? " (hidden)" : "");
      if (sec === selected) b.setAttribute("aria-current", "true");
      b.addEventListener("click", function () { select(sec); });
      li.appendChild(b); listEl.appendChild(li);
    });
  }

  function select(sec) {
    selected = sec;
    sections().forEach(function (s) { s.classList.toggle("ed-current", s === sec); });
    selectedBox.hidden = !sec;
    if (!sec) { refreshList(); return; }
    document.getElementById("ed-selname").textContent = sec.getAttribute("data-k-section");
    document.getElementById("ed-hide").textContent = sec.hidden ? "Show section" : "Hide section";
    textsEl.innerHTML = "";
    sec.querySelectorAll("[data-edit-key]").forEach(function (el) {
      var wrap = document.createElement("div"); wrap.className = "ed-field";
      var lab = document.createElement("label"); lab.textContent = el.getAttribute("data-edit-key");
      var input = document.createElement(el.tagName === "P" || el.textContent.length > 60 ? "textarea" : "input");
      input.value = el.textContent.trim();
      input.addEventListener("input", function () { el.textContent = input.value; });
      wrap.appendChild(lab); wrap.appendChild(input); textsEl.appendChild(wrap);
    });
    refreshList();
    renderNoteTarget();
    sec.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function loadPage(file) {
    currentPage = file; selected = null; selectedBox.hidden = true;
    status("Loading " + file + "…");
    fetch(file).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      var main = doc.querySelector("main");
      preview.innerHTML = "";
      Array.prototype.slice.call(main.childNodes).forEach(function (n) { preview.appendChild(document.importNode(n, true)); });
      applyTheme();
      refreshList();
      renderNoteTarget();
      status("Editing a copy of " + file + ". Changes live in this browser only.");
    }).catch(function () { status("Could not load " + file + " — serve this folder over http (see the site README) and reload."); });
  }

  function applyTheme() {
    var old = document.getElementById("ed-theme-link");
    if (old) old.remove();
    if (themeSel.value !== "none") {
      var l = document.createElement("link");
      l.rel = "stylesheet"; l.id = "ed-theme-link";
      l.href = "kit/tokens/themes/" + themeSel.value + ".css";
      document.head.appendChild(l);
    }
  }

  pageSel.addEventListener("change", function () { loadPage(pageSel.value); });
  themeSel.addEventListener("change", function () { applyTheme(); status("Theme switched to " + themeSel.value + " in the preview."); });

  document.getElementById("ed-add-btn").addEventListener("click", function () {
    var name = addSel.value; if (!name) return;
    var wrap = document.createElement("div");
    wrap.setAttribute("data-k-section", name);
    wrap.innerHTML = window.ED_LIBRARY[name];
    var secs = sections();
    if (selected) selected.after(wrap); else preview.appendChild(wrap);
    select(wrap); status("Section “" + name + "” added.");
  });
  document.getElementById("ed-up").addEventListener("click", function () {
    if (!selected || !selected.previousElementSibling) return;
    selected.parentNode.insertBefore(selected, selected.previousElementSibling);
    select(selected); status("Moved up.");
  });
  document.getElementById("ed-down").addEventListener("click", function () {
    if (!selected || !selected.nextElementSibling) return;
    selected.parentNode.insertBefore(selected.nextElementSibling, selected);
    select(selected); status("Moved down.");
  });
  document.getElementById("ed-hide").addEventListener("click", function () {
    if (!selected) return;
    selected.hidden = !selected.hidden;
    select(selected); status(selected.hidden ? "Section hidden (still in the page)." : "Section shown.");
  });
  document.getElementById("ed-remove").addEventListener("click", function () {
    if (!selected) return;
    var name = selected.getAttribute("data-k-section");
    selected.remove(); selected = null; selectedBox.hidden = true;
    refreshList(); status("Section “" + name + "” removed from this copy. Save a version before removal, or reload the page, to get it back.");
  });
  document.getElementById("ed-variant").addEventListener("click", function () {
    if (!selected) return;
    var blocks = selected.querySelectorAll("[data-k-variant-block]");
    if (!blocks.length) { status("This section has one layout. Variant switching applies to sections built with variant blocks (the heroes)."); return; }
    var idx = 0;
    blocks.forEach(function (b, i) { if (!b.hidden) idx = i; });
    var next = (idx + 1) % blocks.length;
    blocks.forEach(function (b, i) { b.hidden = i !== next; b.style.display = i === next ? "" : "none"; });
    status("Layout variant: " + blocks[next].getAttribute("data-k-variant-block") + ".");
  });
  document.getElementById("ed-flip").addEventListener("click", function () {
    if (!selected) return;
    var rows = selected.querySelectorAll(".k-split");
    if (!rows.length) { status("This section has no image row to flip."); return; }
    rows.forEach(function (r) { r.classList.toggle("k-split--flip"); });
    status("Image side flipped.");
  });
  document.getElementById("ed-image").addEventListener("click", function () {
    if (!selected) return;
    var img = selected.querySelector("img");
    if (!img) { status("This section has no image to replace."); return; }
    var cur = img.getAttribute("src") || "";
    var i = window.ED_ASSETS.findIndex(function (a) { return cur.indexOf(a) !== -1; });
    var next = window.ED_ASSETS[(i + 1) % window.ED_ASSETS.length];
    img.src = next;
    status("Image replaced with " + next.split("/").pop() + " from the kit asset set.");
  });

  var storeKey = function () { return "bgk-editor:" + (location.pathname) + ":" + currentPage; };
  function renderVersions() {
    versionsEl.innerHTML = "";
    var versions = [];
    try { versions = JSON.parse(localStorage.getItem(storeKey()) || "[]"); } catch (e) { versions = []; }
    versions.forEach(function (v, i) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button"; b.className = "k-btn k-btn--secondary"; b.textContent = "Restore " + v.when;
      b.addEventListener("click", function () {
        preview.innerHTML = v.html; selected = null; selectedBox.hidden = true;
        refreshList(); status("Restored the version saved " + v.when + ".");
      });
      li.appendChild(b); versionsEl.appendChild(li);
    });
    if (!versions.length) { var li2 = document.createElement("li"); li2.textContent = "No versions saved yet for this page."; versionsEl.appendChild(li2); }
  }
  document.getElementById("ed-save").addEventListener("click", function () {
    var versions = [];
    try { versions = JSON.parse(localStorage.getItem(storeKey()) || "[]"); } catch (e) { versions = []; }
    versions.unshift({ when: new Date().toLocaleString(), html: preview.innerHTML });
    localStorage.setItem(storeKey(), JSON.stringify(versions.slice(0, 10)));
    renderVersions(); status("Version saved in this browser.");
  });
  pageSel.addEventListener("change", renderVersions);

  /* --- Editor notes (editing/notes/): annotations attached to the
     page being edited, or to the selected section. The list shows
     every note on the site. Notes render only in this panel; the
     store is window.BGKNotes (seeded from content/notes.json). --- */
  var notesEl = document.getElementById("ed-notes");
  var noteTextEl = document.getElementById("ed-note-text");
  var noteTargetEl = document.getElementById("ed-note-target");
  function noteTarget() {
    return {
      page: currentPage || "",
      section: selected ? selected.getAttribute("data-k-section") : ""
    };
  }
  function renderNoteTarget() {
    if (!noteTargetEl) return;
    var t = noteTarget();
    noteTargetEl.textContent = "The note will attach to " + t.page + (t.section ? " · section “" + t.section + "”." : " (the page as a whole — select a section to attach it there).");
  }
  function renderNotes() {
    if (!notesEl || !window.BGKNotes) return;
    var notes = window.BGKNotes.all();
    notesEl.innerHTML = "";
    if (!notes.length) {
      var empty = document.createElement("li");
      empty.className = "ed-notes__empty"; empty.textContent = "No notes yet on this site.";
      notesEl.appendChild(empty);
      return;
    }
    notes.forEach(function (n) {
      var li = document.createElement("li");
      li.setAttribute("data-done", n.done ? "true" : "false");
      var meta = document.createElement("p"); meta.className = "ed-notes__meta";
      var when = n.created ? new Date(n.created).toLocaleDateString() : "";
      meta.textContent = n.page + (n.section ? " · " + n.section : " · page") + (when ? " · " + when : "") + (n.done ? " · done" : "");
      var text = document.createElement("p"); text.className = "ed-notes__text"; text.textContent = n.text;
      var row = document.createElement("div"); row.className = "ed-row";
      var b = document.createElement("button");
      b.type = "button"; b.className = "k-btn k-btn--secondary"; b.textContent = n.done ? "Mark not done" : "Mark done";
      b.addEventListener("click", function () { window.BGKNotes.toggle(n.id); renderNotes(); });
      row.appendChild(b);
      li.appendChild(meta); li.appendChild(text); li.appendChild(row);
      notesEl.appendChild(li);
    });
  }
  if (notesEl && window.BGKNotes) {
    document.getElementById("ed-note-add").addEventListener("click", function () {
      var t = noteTarget();
      var note = window.BGKNotes.add(t.page, t.section, noteTextEl.value);
      if (!note) { status("Write the note first — an empty note annotates nothing."); return; }
      noteTextEl.value = "";
      renderNotes();
      status("Note added to " + note.page + (note.section ? " · " + note.section : "") + ".");
    });
    fetch("content/notes.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      window.BGKNotes.load(data && Array.isArray(data.notes) ? data.notes : []);
      renderNotes();
    }).catch(function () { window.BGKNotes.load([]); renderNotes(); });
    renderNoteTarget();
  }

  var shell = document.querySelector(".ed-shell");
  document.getElementById("ed-previewbtn").addEventListener("click", function () {
    shell.classList.add("ed-shell--preview");
    document.getElementById("ed-show").hidden = false;
    status("Preview: the page as a reader sees it.");
  });
  document.getElementById("ed-show").addEventListener("click", function () {
    shell.classList.remove("ed-shell--preview");
    document.getElementById("ed-show").hidden = true;
  });

  loadPage(window.ED_PAGES[0]);
  renderVersions();
})();
