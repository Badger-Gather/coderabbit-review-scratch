/* gallery chrome controls: theme (light/dark — dark only by choice),
   "show focus" toggle, and a corporate/choir theme-file switcher. */
(function () {
  var themeBtn = document.querySelector("[data-g-theme]");
  if (themeBtn) themeBtn.addEventListener("click", function () {
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    if (dark) document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", "dark");
    themeBtn.setAttribute("aria-pressed", String(!dark));
  });
  var focusBtn = document.querySelector("[data-g-focus]");
  if (focusBtn) focusBtn.addEventListener("click", function () {
    var on = document.body.classList.toggle("g-show-focus");
    focusBtn.setAttribute("aria-pressed", String(on));
  });
  var brandBtn = document.querySelector("[data-g-brand]");
  if (brandBtn) brandBtn.addEventListener("click", function () {
    var link = document.getElementById("g-brand-theme");
    var choir = link.getAttribute("href").indexOf("choir") === -1;
    link.setAttribute("href", link.getAttribute("href").replace(choir ? "corporate" : "choir", choir ? "choir" : "corporate"));
    brandBtn.setAttribute("aria-pressed", String(choir));
    brandBtn.textContent = choir ? "Brand: Choir theme" : "Brand: Corporate theme";
  });
})();
