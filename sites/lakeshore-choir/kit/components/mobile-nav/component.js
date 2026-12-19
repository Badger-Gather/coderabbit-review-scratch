/* mobile-nav — progressive enhancement: without JS the toggle does nothing
   and the panel stays hidden; desktop nav remains available at width.
   Behaviour: toggle aria-expanded + panel visibility; Escape closes and
   returns focus to the toggle. */
(function () {
  var toggle = document.querySelector("[data-mnav-toggle]");
  if (!toggle) return;
  var panel = document.getElementById(toggle.getAttribute("aria-controls"));
  if (!panel) return;
  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    panel.dataset.open = String(open);
    panel.hidden = !open;
  }
  toggle.addEventListener("click", function () {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });
  panel.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { setOpen(false); toggle.focus(); }
  });
  /* Escape must also work while focus is on the toggle itself — after a
     click, focus sits there, not in the panel (caught by the kit's
     Playwright journey, 3 Dec 2026). */
  toggle.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") setOpen(false);
  });
})();
