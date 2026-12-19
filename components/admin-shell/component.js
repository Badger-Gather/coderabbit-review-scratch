/* admin-shell — the tool search. Filters tool cards by their title and
   their data-search words; groups with no visible cards hide; an empty
   result gets the composed no-results line, not a blank page. */
(function () {
  var input = document.querySelector("[data-admin-search]");
  if (!input) return;
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-admin-card]"));
  var groups = Array.prototype.slice.call(document.querySelectorAll("[data-admin-group]"));
  var none = document.querySelector("[data-admin-noresults]");
  input.addEventListener("input", function () {
    var q = input.value.trim().toLowerCase();
    var anyVisible = false;
    cards.forEach(function (card) {
      var hay = (card.textContent + " " + (card.getAttribute("data-search") || "")).toLowerCase();
      var show = !q || hay.indexOf(q) !== -1;
      card.hidden = !show;
      if (show) anyVisible = true;
    });
    groups.forEach(function (group) {
      var visible = group.querySelectorAll("[data-admin-card]:not([hidden])").length;
      group.hidden = visible === 0;
    });
    if (none) none.hidden = anyVisible;
  });
})();
