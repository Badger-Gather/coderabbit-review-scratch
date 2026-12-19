/* accordion — toggle aria-expanded + panel visibility. */
(function () {
  document.querySelectorAll(".k-accordion__btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      document.getElementById(btn.getAttribute("aria-controls")).hidden = open;
    });
  });
})();
