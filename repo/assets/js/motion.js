/* MOTION — a spring, a velocity tracker, Apple's momentum projection and the rubber-band.
   ============================================================================
   Badger Supports Intranet. Stage 2 of the apple-design port, 12 September 2026 (AD-2).

   NOTHING CALLS THIS YET, and that is the stage. apple-design §4, §5, §6 and §9 each need one
   of these four functions, and Stage 3's gestures need all four at once. Written inside a
   gesture they would be four testable functions buried in an untestable one; written here they
   are ordinary arithmetic with a source check over them (ops/p21_motion.mjs).

   NO THIRD-PARTY LIBRARY. This is the only new "dependency" the port plan has, and it is not a
   dependency: the whole model is the arithmetic below. Adding a package to a site that has none
   is a larger decision than the feature justifies, and it would arrive with a bundler question
   attached.

   WHY A CLASSIC SCRIPT AND NOT AN ES MODULE — the same reason every ui/ file gives. A browser
   refuses `import` over file:// on CORS grounds, and the artefact Nicholas actually opens is one
   ~10 MB folded file:// page, so every module would fail to load silently in exactly that
   artefact. repo/scripts/fold_preview.py also inlines scripts by exact string replacement of the
   `<script src="…" defer><\/script>` tag and exits on a miss — and the backslash in that
   sentence is load-bearing. A literal closing script tag ANYWHERE in this file, comment included,
   closes the inlined block early and silently truncates everything after it. This file did
   exactly that on 12 September 2026 and shipped 1,335 of its 10,774 bytes into the preview.

   IT DEPENDS ON NOTHING and is depended on by nothing until Stage 3, so it loads first among the
   foundation scripts. The last line's `typeof window !== "undefined" ? window : globalThis` is
   what lets ops/p21_motion.mjs require this file in node, with no DOM, and assert the maths.

   DURATIONS ARE READ, NEVER TYPED. gates/motion_tokens.mjs holds every duration in the eight
   stylesheets to a --dur-* token, and it CANNOT SEE JAVASCRIPT — it scopes itself to
   repo/assets/css and filters on .css. So a literal written here is a design-authority breach
   that no check in this package would ever report. ms() below reads the token off the document
   at call time; tokens.css:476 already records what the gap costs, `--dur-slide:220ms` with the
   comment "app.js waits 260ms for it".
   ============================================================================ */

/* global window, document */
(function (root) {
  "use strict";

  var BSI = (root.BSI = root.BSI || {});
  var TAU = Math.PI * 2;

  /* APPLE'S SCROLL DECELERATION RATE. 0.998 is the "normal" UIScrollView constant; the projection
     below is the closed form of "where would this have stopped", not a simulation of it. */
  var DECELERATION = 0.998;

  /* ------------------------------------------------------------------------------------ ms --
     Read a duration token and return milliseconds. Accepts `160ms` and `0.2s`, the two forms
     tokens.css uses. Returns the fallback with no document (node, and the source check) or when
     the token is undefined — an undefined token must not silently become 0, because a zero
     duration is a real value that reads as "instant" rather than as "missing". */
  function ms(name, fallback) {
    var fb = typeof fallback === "number" ? fallback : 0;
    if (typeof document === "undefined" || !document.documentElement) return fb;
    var raw = "";
    try { raw = getComputedStyle(document.documentElement).getPropertyValue(name); } catch (e) { return fb; }
    raw = String(raw).trim();
    if (!raw) return fb;
    var n = parseFloat(raw);
    if (!isFinite(n)) return fb;
    return /ms\s*$/.test(raw) ? n : n * 1000;
  }

  /* -------------------------------------------------------------------------------- spring --
     PARAMETERISED BY DAMPING RATIO AND RESPONSE, not by stiffness and mass. That is the whole
     point of the parameterisation: stiffness and mass are two numbers with no unit a designer
     can hold, while `response` is the period in seconds and `damping` is 1.0 for "settles
     without passing the target" and below 1.0 for "overshoots once and comes back". They are
     the two SwiftUI exposes, for the same reason.

     This is the ANALYTIC solution, evaluated at a time, not a stepped simulation. A simulation
     has to be advanced every frame and drifts with the frame rate; this answers "where is it at
     t" for any t, which is what an interruptible gesture needs — apple-design §3 is a demand to
     be able to ask that question about a motion already in flight.

         omega = TAU / response      the natural angular frequency
         d0    = from - to           the displacement still to travel
         v0    = velocity            px per second, positive towards increasing value

     AT DAMPING 1.0, RELEASED FROM REST, IT CANNOT PASS ITS TARGET, and the arithmetic says why
     rather than the comment asserting it: the critically damped solution reduces to
     `to + d0 * e^(-omega*t) * (1 + omega*t)`, and `e^(-x)(1+x)` falls from 1 to 0 without ever
     going negative, so the displacement shrinks monotonically and never changes sign.
     ops/p21_motion.mjs asserts it over a grid rather than trusting this paragraph.

     WITH AN INITIAL VELOCITY TOWARDS THE TARGET IT CAN PASS IT, at any damping, and that is
     physics rather than a defect — a finger that flings a sheet at its resting place has put
     energy in that has to go somewhere. The no-overshoot guarantee is about a release from rest,
     and the check states it that way. */
  function spring(opts) {
    var o = opts || {};
    var from = +o.from || 0;
    var to = +o.to || 0;
    var v0 = +o.velocity || 0;
    var zeta = typeof o.damping === "number" ? o.damping : 1;
    var response = +o.response > 0 ? +o.response : 0.4;

    if (zeta < 0) zeta = 0;
    var omega = TAU / response;
    var d0 = from - to;

    var at;
    if (zeta < 1) {
      /* underdamped — it passes the target and comes back */
      var wd = omega * Math.sqrt(1 - zeta * zeta);
      var c2 = (v0 + zeta * omega * d0) / wd;
      at = function (t) {
        return to + Math.exp(-zeta * omega * t) * (d0 * Math.cos(wd * t) + c2 * Math.sin(wd * t));
      };
    } else if (zeta === 1) {
      /* critically damped — the fastest approach that does not pass the target from rest */
      at = function (t) {
        return to + Math.exp(-omega * t) * (d0 + (v0 + omega * d0) * t);
      };
    } else {
      /* overdamped — two real roots, and it crawls in */
      var s = omega * Math.sqrt(zeta * zeta - 1);
      var r1 = -omega * zeta + s;
      var r2 = -omega * zeta - s;
      var b2 = (v0 - r1 * d0) / (r2 - r1);
      var b1 = d0 - b2;
      at = function (t) { return to + b1 * Math.exp(r1 * t) + b2 * Math.exp(r2 * t); };
    }

    /* Settled when it is within a pixel's fortieth of the target AND barely moving. Two
       conditions rather than one: a spring passing THROUGH the target at speed is momentarily
       at zero displacement and is not finished. */
    function settled(t) {
      var x = at(t);
      var vel = (at(t + 1 / 240) - x) * 240;
      return Math.abs(x - to) < 0.025 && Math.abs(vel) < 0.6;
    }

    return { at: at, settled: settled, to: to, from: from, damping: zeta, response: response, omega: omega };
  }

  /* ------------------------------------------------------------------------------- project --
     WHERE MOMENTUM WOULD HAVE CARRIED IT. The closed form of an exponential decay at rate d per
     millisecond: sum over every remaining millisecond of (v/1000)·d^n, which is (v/1000)·d/(1−d).

     At the UIScrollView rate 0.998 that is 499 times the per-millisecond velocity, so 1000 px/s
     projects to 499 px. apple-design §6 wants the RESTING point chosen from this rather than
     from where the finger happened to leave the glass — the difference between a flick that
     lands where it was thrown and one that stops dead under the thumb. */
  function project(velocity, deceleration) {
    var v = +velocity || 0;
    var d = typeof deceleration === "number" ? deceleration : DECELERATION;
    if (!(d > 0 && d < 1)) return 0;
    return (v / 1000) * (d / (1 - d));
  }

  /* ---------------------------------------------------------------------------- rubberBand --
     THE RESISTANCE PAST AN EDGE. Apple's function, and its two properties are the whole reason
     to use this shape rather than a linear damping: it starts at exactly 0 with slope c, so the
     first pixel past the edge tracks the finger almost 1:1 and there is no visible kink at the
     boundary; and it approaches `dimension` without ever reaching it, so the surface can always
     be pulled and can never be pulled off.

         b(x) = (1 − 1/(x·c/d + 1)) · d

     Signed, so a pull past either end is symmetrical. apple-design §9. */
  function rubberBand(offset, dimension, coefficient) {
    var x = +offset || 0;
    var d = +dimension || 0;
    var c = typeof coefficient === "number" ? coefficient : 0.55;
    if (d <= 0 || c <= 0) return 0;
    var sign = x < 0 ? -1 : 1;
    var a = Math.abs(x);
    return sign * (1 - 1 / ((a * c / d) + 1)) * d;
  }

  /* ------------------------------------------------------------------------------- tracker --
     VELOCITY AT THE MOMENT THE FINGER LEFT, which is not the velocity of the whole gesture.
     apple-design §5: the handoff has to use the speed at release, so a long slow drag that ends
     in a flick hands off the flick. It keeps a short window and measures across it.

     A WINDOW RATHER THAN THE LAST TWO SAMPLES, because two consecutive pointermove events can
     arrive a fraction of a millisecond apart and produce a velocity of thousands of pixels a
     second from two pixels of movement. A finger held still reports 0 rather than dividing by
     zero, which is the case that ends a gesture most often — a press, then a release. */
  function tracker(windowMs) {
    var win = +windowMs > 0 ? +windowMs : 100;
    var samples = [];
    return {
      add: function (value, time) {
        var t = typeof time === "number" ? time : (typeof performance !== "undefined" ? performance.now() : Date.now());
        samples.push({ v: +value || 0, t: t });
        while (samples.length > 2 && t - samples[0].t > win) samples.shift();
        return this;
      },
      velocity: function () {
        if (samples.length < 2) return 0;
        var a = samples[0], b = samples[samples.length - 1];
        var dt = b.t - a.t;
        if (!(dt > 0)) return 0;
        return ((b.v - a.v) / dt) * 1000;
      },
      reset: function () { samples.length = 0; return this; },
      get size() { return samples.length; }
    };
  }

  BSI.motion = {
    spring: spring,
    project: project,
    rubberBand: rubberBand,
    tracker: tracker,
    ms: ms,
    DECELERATION: DECELERATION
  };
})(typeof window !== "undefined" ? window : globalThis);
