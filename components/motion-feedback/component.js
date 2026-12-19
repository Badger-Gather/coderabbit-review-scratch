/* motion-feedback — re-triggerable pulse and shake, plus the gallery
   wiring. Extends window.KitMotion when motion-overlay is also loaded;
   stands alone otherwise. Plain JS, no dependency.

   KitMotion.pulse(el) — one success pulse on the surface
   KitMotion.shake(el) — one error shake, beside the remedy text
   Declarative: data-motion-pulse="<id>", data-motion-shake="<id>",
   data-motion-replay="<id>" (re-runs a stagger/badge entrance).
   Under reduced motion nothing animates and no class or listener is
   left behind; the state change and its text are unaffected. */
(function () {
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var ANIMATION = { "k-motion-pulse": "k-motion-pulse", "k-motion-shake": "k-motion-shake" };
  var pending = new WeakMap(); /* el -> { className: cleanup } */

  function retrigger(el, cls) {
    if (!el) return;
    var mine = pending.get(el) || {};
    if (mine[cls]) mine[cls](); /* cancel the previous run's cleanup */
    el.classList.remove(cls);
    if (reduced.matches) return; /* static: no class, no listener */
    void el.offsetWidth; /* restart the animation from the top */
    el.classList.add(cls);
    var timer = null;
    function cleanup() {
      el.removeEventListener("animationend", done);
      if (timer) clearTimeout(timer);
      var m = pending.get(el);
      if (m && m[cls] === cleanup) delete m[cls];
    }
    function done(e) {
      /* Only this element's own pulse/shake ending removes the class —
         a child's animation ending must not cut it short. */
      if (e.target !== el || e.animationName !== ANIMATION[cls]) return;
      cleanup();
      el.classList.remove(cls);
    }
    mine[cls] = cleanup;
    pending.set(el, mine);
    el.addEventListener("animationend", done);
    /* Backstop: if the animation never runs (a site sets
       animation: none, a zero duration), the class and listener
       still come off instead of accumulating. */
    var secs = parseFloat(getComputedStyle(el).animationDuration) || 0;
    timer = setTimeout(function () { cleanup(); el.classList.remove(cls); },
      secs * 1000 + 80);
  }
  function pulse(el) { retrigger(el, "k-motion-pulse"); }
  function shake(el) { retrigger(el, "k-motion-shake"); }
  function replay(el) {
    if (!el) return;
    /* The entrance classes stay on the element (they are how it renders);
       removing and re-adding restarts the children's animations. An
       element carrying neither entrance class has nothing to replay —
       adding one unasked would change how it renders. */
    var cls = el.classList.contains("k-motion-stagger") ? "k-motion-stagger"
      : el.classList.contains("k-motion-badge-trail") ? "k-motion-badge-trail" : null;
    if (!cls) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  [["data-motion-pulse", pulse], ["data-motion-shake", shake], ["data-motion-replay", replay]]
    .forEach(function (pair) {
      document.querySelectorAll("[" + pair[0] + "]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          pair[1](document.getElementById(btn.getAttribute(pair[0])));
        });
      });
    });

  window.KitMotion = window.KitMotion || {};
  window.KitMotion.pulse = pulse;
  window.KitMotion.shake = shake;
  window.KitMotion.replay = replay;
})();
