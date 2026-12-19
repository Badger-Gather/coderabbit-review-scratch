/* tabs — ARIA tabs pattern: click or arrow keys; activation on focus
   (automatic activation — panels are cheap to show).
   repaint variant — role="group" + aria-pressed: a press repaints the
   whole box; every button stays in the Tab order, no panels are wired. */
(function () {
  document.querySelectorAll(".k-tabs").forEach(function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(tab, false); });
      tab.addEventListener("keydown", function (e) {
        var j = null;
        if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
        if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
        if (e.key === "Home") j = 0;
        if (e.key === "End") j = tabs.length - 1;
        if (j !== null) { e.preventDefault(); select(tabs[j], true); }
      });
    });
  });
  document.querySelectorAll("[data-seg-repaint]").forEach(function (group) {
    var buttons = Array.prototype.slice.call(group.querySelectorAll("[aria-pressed]"));
    var wrap = group.closest(".k-seg-repaint");
    var box = wrap ? wrap.querySelector("[data-seg-box]") : null;
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
        if (box && btn.getAttribute("data-seg-repaint-text")) {
          box.innerHTML = "";
          var p = document.createElement("p");
          p.textContent = btn.getAttribute("data-seg-repaint-text");
          box.appendChild(p);
        }
      });
    });
  });
})();
