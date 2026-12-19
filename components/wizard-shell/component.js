/* wizard-shell — step movement only. Validation belongs to the flow:
   set wizard.dataset.valid = "false" to hold Continue on the current step.
   The final step confirms before anything is committed (SPILL pattern). */
(function () {
  document.querySelectorAll("[data-wizard-open]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var w = document.getElementById(btn.getAttribute("data-wizard-open"));
      if (w) { w.hidden = false; btn.hidden = true; var h = w.querySelector(".k-wizard__panel:not([hidden]) h2, .k-wizard__panel:not([hidden])"); if (h) { h.setAttribute("tabindex", "-1"); h.focus(); } }
    });
  });
  document.querySelectorAll(".k-wizard").forEach(function (w) {
    var panels = Array.prototype.slice.call(w.querySelectorAll(".k-wizard__panel"));
    var steps = Array.prototype.slice.call(w.querySelectorAll(".k-wizard__steps li"));
    var back = w.querySelector("[data-wizard-back]"), next = w.querySelector("[data-wizard-next]"), fin = w.querySelector("[data-wizard-finish]");
    var i = 0;
    function show(j) {
      i = j;
      panels.forEach(function (p, k) { p.hidden = k !== j; });
      steps.forEach(function (s, k) { if (k === j) s.setAttribute("aria-current", "step"); else s.removeAttribute("aria-current"); });
      back.disabled = j === 0;
      next.hidden = j === panels.length - 1;
      fin.hidden = j !== panels.length - 1;
    }
    back.addEventListener("click", function () { show(Math.max(0, i - 1)); });
    next.addEventListener("click", function () { if (w.dataset.valid !== "false") show(Math.min(panels.length - 1, i + 1)); });
  });
})();
