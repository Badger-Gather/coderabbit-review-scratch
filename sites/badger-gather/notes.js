/* notes — the editor-notes store (editing/notes/README.md is the
   contract). A note is an annotation: { id, page, section, text,
   created, done }. It references a page by file name and a section by
   its data-k-section name — identifiers only. Nothing here touches a
   page's DOM: notes render only inside the editing surface that loads
   this module, and public pages never load it.
   Storage in the demonstration: the working copy lives in local
   storage, seeded from the site's content/notes.json — the same
   relationship the demo editor's versions have to a real backend. */
window.BGKNotes = (function () {
  var KEY = "bgk-notes:" + location.pathname.replace(/[^/]*$/, "");
  var notes = null;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch (e) { /* storage unavailable: notes stay in memory */ }
  }
  function load(seed) {
    if (notes) return notes;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { notes = JSON.parse(raw); return notes; }
    } catch (e) { /* fall through to the seed */ }
    notes = Array.isArray(seed) ? seed.slice() : [];
    return notes;
  }
  function all() {
    return load([]).slice().sort(function (a, b) {
      return String(b.created || "").localeCompare(String(a.created || ""));
    });
  }
  function add(page, section, text) {
    var note = {
      id: "n" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
      page: page || "",
      section: section || "",
      text: String(text || "").trim(),
      created: new Date().toISOString(),
      done: false
    };
    if (!note.text) return null;
    load([]);
    notes.unshift(note);
    save();
    return note;
  }
  function toggle(id) {
    load([]);
    notes.forEach(function (n) { if (n.id === id) n.done = !n.done; });
    save();
  }
  return { load: load, all: all, add: add, toggle: toggle };
})();
