/* edit-layer engine (Tier 2 front end) — kit pattern, no backend.
   Inert unless the page's backend has set <html data-editing="on"> for a
   signed-in, permission-holding editor. Saves go to the endpoint named by
   <html data-edit-endpoint>; the engine owns no URL and no credentials. */
(function () {
  var root = document.documentElement;
  if (root.dataset.editing !== "on") return;
  var endpoint = root.dataset.editEndpoint;
  if (!endpoint) { console.warn("edit-layer: data-editing is on but no data-edit-endpoint is set — editing disabled."); return; }

  var style = document.createElement("link");
  style.rel = "stylesheet"; style.href = document.currentScript ? new URL("edit-layer.css", document.currentScript.src).href : "edit-layer.css";
  document.head.appendChild(style);

  document.querySelectorAll("[data-edit-key]").forEach(function (el) {
    el.classList.add("k-editable");
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", "Edit: " + (el.textContent || el.dataset.editKey).trim().slice(0, 60));
    function open() {
      if (el.dataset.editingNow) return;
      el.dataset.editingNow = "1";
      var original = el.textContent;
      var input = document.createElement(el.tagName === "P" || el.textContent.length > 80 ? "textarea" : "input");
      input.value = original; input.className = "k-edit-input";
      var save = document.createElement("button"); save.type = "button"; save.className = "k-btn"; save.textContent = "Save";
      var cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "k-btn k-btn--quiet"; cancel.textContent = "Cancel";
      var bar = document.createElement("span"); bar.className = "k-edit-bar"; bar.append(save, cancel);
      el.replaceChildren(input, bar); input.focus(); input.select();
      cancel.addEventListener("click", function () { el.textContent = original; delete el.dataset.editingNow; el.focus(); });
      save.addEventListener("click", function () {
        save.disabled = true; save.textContent = "Saving…";
        fetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: el.dataset.editKey, value: input.value, baseVersion: el.dataset.editVersion || null }),
        }).then(function (r) {
          if (r.status === 409) throw new Error("conflict");
          if (!r.ok) throw new Error("save failed");
          return r.json().catch(function () { return {}; });
        }).then(function (res) {
          el.textContent = input.value;
          if (res.version) el.dataset.editVersion = res.version;
          delete el.dataset.editingNow; el.focus();
          if (window.kitToast) window.kitToast("Saved. Your change is live.", "success");
        }).catch(function (err) {
          save.disabled = false; save.textContent = "Save";
          if (window.kitToast) window.kitToast(err.message === "conflict"
            ? "Someone else saved this first. Your text is still in the box — reload to see the current text before saving again."
            : "That did not save. Your text is still in the box; try again.", "error");
        });
      });
    }
    el.addEventListener("click", open);
    el.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && !el.dataset.editingNow) { e.preventDefault(); open(); } });
  });
})();
