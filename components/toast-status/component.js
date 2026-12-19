/* toast — window.kitToast(message, kind): kind is success | error | info.
   Errors stay until dismissed; success/info clear after 6 seconds.
   Never call this for an operation that has not completed. */
window.kitToast = function (message, kind) {
  var region = document.querySelector(".k-toast-region");
  if (!region) { region = document.createElement("div"); region.className = "k-toast-region"; region.setAttribute("aria-live", "polite"); document.body.appendChild(region); }
  var t = document.createElement("div");
  t.className = "k-toast k-toast--" + (kind || "info");
  var p = document.createElement("p"); p.textContent = message;
  var close = document.createElement("button");
  close.type = "button"; close.className = "k-btn k-btn--quiet k-toast__close"; close.textContent = "Dismiss";
  close.addEventListener("click", function () { t.remove(); });
  t.appendChild(p); t.appendChild(close); region.appendChild(t);
  if (kind !== "error") setTimeout(function () { t.remove(); }, 6000);
};
