/* ============================================================================
   MADISON — registration. Where each thing goes, and why there.
   Badger Supports Intranet. Written 6 September 2026.

   THE OWNER'S SECOND CORRECTION WAS "DON'T JUST SLAP ELEMENTS EVERYWHERE AND
   CALL IT A DAY", and this file is the answer to it. There are FOUR placements,
   not nine, and each one is somewhere the site already has a device for:

     the isthmus  is a PAGE WATERMARK, which is a thing this design system
                  already defines — "red, 360px, unfiltered, centred on the
                  bottom edge of its column, only on a screen with no owner"
     the hill     runs along the FOOTER'S OWN DOTTED TOP RULE, which the site
                  already draws
     the flock    stands ON that hill, because the picture is birds on a slope
     the diagonal replaces nothing and adds one dotted line at the isthmus
                  bearing, in the hairline the site already uses for its rules

   Nothing sits in a gutter for want of anywhere better. Nothing is on a card, a
   control, a status pill, a form row, a table cell or the header.

   AND THERE IS ONE SURPRISE, NOT TWO, and it is a flash. A permanent look that
   is on every working day for a year cannot afford a creature appearing in it.
   ============================================================================ */
(function () {
  "use strict";

  var A = window.BSS_MADISON_ART;
  var SEASON = window.BSS_SEASON;
  if (!A || !SEASON) return;

  /* ==========================================================================
     1 · AMBIENT — the map, and nothing else.

     THERE IS NO AMBIENT LAYER AT ALL, and that is the answer to "don't just slap
     elements everywhere". The isthmus was here first — fixed to the bottom of
     the window, at the page-watermark opacity — and on Home it was completely
     invisible, because the viewport layer sits behind #view and this site's
     cards are opaque. A watermark nobody can see is not restraint, it is a
     decoration that failed.

     So the map moved into the ONE composition this theme has: the footer, where
     the hill and the flock already are. Three things in one place beats three
     things in three places, and the foot of the page is where a permanent
     identity belongs — it is what the site's own page watermark does.
     ========================================================================== */
  var AIR = "";   /* nothing in the viewport layer: see DECORATIONS */

  /* ==========================================================================
     2 · STANDING
     ========================================================================== */
  var DECORATIONS = [

    /* THE ISTHMUS, behind the hill and the flock, at the page-watermark opacity.
       The shape of the city, and the only filled thing in the theme: tested,
       stroked shorelines at this size are wandering lines with no figure
       between them, and the white channel between two solid masses IS the
       image. It does not move — a map that drifts is not a map. */
    { id: "map", sel: ".site-footer", at: "top-left", layer: "deco", max: 1,
      art: A.ISTHMUS },

    /* THE HILL AND THE FLOCK WERE HERE AND THEY ARE GONE.

       Five flamingos walking up Bascom Hill along the footer's rule. The owner's
       judgement: "the flamingos on the line don't really make sense, that just
       seems out of place." Correct, and the reason is worth keeping: it was a
       SCENE — a little picture with its own ground plane and its own narrative —
       parked at the bottom of an interface. A scene has nothing to do with the
       page it sits on, so wherever you put it, it is pasted on.

       What survives is the opposite: marks that use a device the site ALREADY
       HAS. The isthmus is a page watermark, which this design system defines and
       uses. A single bird at an empty state is where the site already puts one
       figure. Neither is a picture of somewhere else.
       ========================================================================== */

    /* THE FLAG'S DIAGONAL down the left gutter, at the isthmus bearing, in the
       site's own dotted hairline. It is a rule, not a picture, which is why it
       can live in a gutter without floating. */
    { id: "diag", sel: "#view", at: "top-left", layer: "deco", max: 1,
      art: A.diagonal(64, 520) },

    /* ONE FLAMINGO beside an empty state. An empty state on this site is a
       sentence alone in the middle of a page — the one place a single small
       figure reads as intentional rather than stray. */
    { id: "bird1", sel: "#view .rs-relax:not(.hide), #view .empty, #view .none",
      at: "top-right", layer: "fore", max: 1, avoid: true,
      art: A.flamingo(56, 0, false) }
  ];

  /* ==========================================================================
     3 · ONE SURPRISE, and it is a flash.

     A flash changes something already on the page rather than mounting a
     figure: it cannot be occluded, cannot leak a node, and cannot appear
     anywhere unexpected. The flock on the footer brightens for a moment — the
     thing somebody has walked past all week.
     ========================================================================== */
  var SURPRISES = [
    { id: "flock", mode: "flash", ms: 2400, target: ".sn-flock",
      fits: function () { return !!document.querySelector(".sn-flock"); } }
  ];

  /* ==========================================================================
     4 · THE LIMITS — far below a season's, because this is on every day.
     Halloween: 7% per click, 90s cooldown, cap 8. This: 2%, 270s, cap 3.
     ========================================================================== */
  var LIMITS = {
    quietMs: 30000, cooldownMs: 270000, probability: 0.02,
    perPageCap: 3, concurrent: 1, maxDecorations: 6
  };

  SEASON.register({
    id: "prairie",
    label: "Madison",
    air: AIR,
    decorations: DECORATIONS,
    surprises: SURPRISES,
    limits: LIMITS
  });
})();
