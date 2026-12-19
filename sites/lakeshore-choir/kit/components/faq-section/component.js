/* faq-section — the accordion behaviour, vendored from the accordion
   component (the gallery loads one component's JS per page; a composed
   page loads both files and the guard below keeps it idempotent). */
(function () {
  if (window.__kAccordionWired) return;
  window.__kAccordionWired = true;
  document.querySelectorAll(".k-accordion__btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      document.getElementById(btn.getAttribute("aria-controls")).hidden = open;
    });
  });
})();
