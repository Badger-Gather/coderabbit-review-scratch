/* dialog — open with showModal (focus goes to the dialog), close returns
   focus to the opener. Confirm fires a "k-dialog-confirm" event on the
   dialog; the page's own code performs the action — the component never does. */
(function () {
  var lastOpener = null;
  document.querySelectorAll("[data-dialog-open]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var d = document.getElementById(btn.getAttribute("data-dialog-open"));
      if (d && typeof d.showModal === "function") { lastOpener = btn; d.showModal(); }
    });
  });
  document.querySelectorAll(".k-dialog").forEach(function (d) {
    d.querySelectorAll("[data-dialog-close]").forEach(function (b) {
      b.addEventListener("click", function () { d.close("cancel"); });
    });
    d.querySelectorAll("[data-dialog-confirm]").forEach(function (b) {
      b.addEventListener("click", function () { d.dispatchEvent(new CustomEvent("k-dialog-confirm", { bubbles: true })); d.close("confirm"); });
    });
    d.addEventListener("close", function () { if (lastOpener) lastOpener.focus(); });
  });
})();
