/* ============================================================================
   HALLOWEEN — the theme definition. What is placed, what can happen, how often.
   Badger Supports Intranet. Written 5 September 2026.

   This file is DATA plus the two predicates that need the live page to answer.
   It contains no engine: the placement, the scheduling, the cooldowns, the
   teardown and the accessibility refusals all live in ../season.js, which every
   season shares. If a rule here looks like it needed new machinery, it did not —
   it needed a field.

   THE DESIGN LANGUAGE, in the order somebody actually meets it:

     ARRIVING   the page is a little warmer and a little darker at the edges.
                A moon sits high on the right. That is the whole first
                impression, and it is meant to read as "something is different"
                rather than "this is a Halloween website".
     LOOKING    webs in the corners of the page and of about one card in four,
                at the weight of the site's own hairline. Lanterns tucked into
                the two places this site has genuinely empty space — the footer
                and an empty state. Bats asleep in one corner.
     STAYING    every so often, and not often, something comes out from behind a
                card and goes back again.

   The order is the point. Nothing in the first two tiers moves after the page
   settles, so somebody who never notices tier three still gets a coherent
   season, and somebody who works here all week gets eight small things over
   several days rather than a jump-scare per click.

   WHERE THINGS ARE NOT PLACED, and this is a design decision rather than an
   omission: nothing is attached to the header, the sub-nav, a button, a status
   pill, a form row, a table cell or a dialog. The rule is that a decoration may
   sit on the PAGE and behind a CARD, and may never sit on a control or on
   anything that carries state. A member scanning a status pill in October is
   looking at exactly what they looked at in March.
   ============================================================================ */
(function () {
  "use strict";

  var A = window.BSS_HALLOWEEN_ART;
  var SEASON = window.BSS_SEASON;
  if (!A || !SEASON) return;   /* art or engine missing: register nothing, draw nothing */

  var space = SEASON.space;

  /* ==========================================================================
     1 · THE AMBIENT LAYER — viewport space, four flat gradient planes.

     No canvas, no particle system, no library, no timers. Four absolutely
     positioned divs with gradient backgrounds; the two that move are moved by a
     CSS keyframe on `transform` alone, which the compositor handles without a
     paint. The moon is the only SVG in here.

     The drift is the only looping motion in the whole theme and it is why the
     pause control exists.
     ========================================================================== */
  var AIR =
    '<div class="sn-air-warm"></div>' +
    '<div class="sn-air-cool"></div>' +
    '<div class="sn-moon">' + A.MOON + "</div>" +
    '<div class="sn-fog sn-fog-a"></div>' +
    '<div class="sn-fog sn-fog-b"></div>';

  /* ==========================================================================
     2 · DECORATIONS — placed against measured rectangles, deterministic per
     element index so nothing jumps when a list re-renders.

     EVERY ONE OF THESE IS `layer: "fore"`, and that is the design language, not
     an implementation detail: a web, a lantern and a sleeping bat are marks ON
     the page, so they are drawn in front of it. Nothing in section 3 is — a
     creature is BEHIND the page and can only be seen where the page is not.
     ========================================================================== */
  var DECORATIONS = [
    /* FEWER, LARGER, BETTER PLACED — the third pass at this, and the change is
       as much subtraction as redrawing.

       There were seven rules here and the page read as scattered. There are five
       now, everything is between 1.6x and 3x its old size, and every one names
       the compositional rule it is using:

         CORNER-ANCHORED   hub on a vertex, touching both edges
         HANGING           on a visible thread, from something the page draws
         GROUNDED          standing on a surface, with a contact shadow
         TUCKED-BEHIND     content overlaps and clips it, so it sits IN the page

       The per-card web is gone (there is no empty corner on a card — measured,
       twice) and so is the second page corner: one large well-drawn web reads as
       intent, two read as a pattern nobody chose. */

    /* CORNER-ANCHORED and TUCKED-BEHIND. The hub lands on #view's top-left
       vertex and the web opens into the page across the 90° sector. At 190px it
       is nearly three times the first version and it is meant to be seen. */
    { id: "page-web-tl", sel: "#view", at: "top-left", layer: "fore", max: 1, avoid: true,
      art: A.web(190) },

    /* HANGING, off the web above it. The thread runs up out of the drawing and
       placement finishes it under the web's outer edge, so the two are one
       vignette rather than two decorations that happen to be near each other. */
    { id: "bats", sel: "#view", at: "top-left", layer: "fore", max: 1, avoid: true,
      art: A.HANGING_ONE },

    /* GROUNDED. The lantern stands on the footer's own dotted top rule, on its
       own contact shadow, at 118px — nearly twice its first size.

       It is anchored to .site-footer, which is full-bleed, rather than to the
       inner column: the column's left edge is where the wordmark and the
       copyright line start, and a 118px lantern there sat on top of both. The
       page gutter beside the column is the one strip in that row with nothing
       in it. (The clash guard did not catch this because images are deliberately
       unprotected — a web over the corner of a photo is wanted — and the
       wordmark is an image.) */
    { id: "lantern-foot", sel: ".site-footer", at: "top-left", layer: "fore", max: 1,
      avoid: true, art: A.lantern(3, 0, 118) },

    /* GROUNDED, in the one other place this site leaves genuinely empty: an
       empty state, which is a sentence on its own in the middle of a page. A
       different face, so two on a screen are not one sticker twice. */
    { id: "lantern-empty", sel: "#view .rs-relax:not(.hide), #view .empty, #view .none",
      at: "bottom-right", layer: "fore", max: 1,
      art: function (i) { return A.lantern(17 + i * 5, 1, 108); } },

    /* CORNER-ANCHORED, and the reward for opening something. A dialog's top-left
       has real padding — the one corner on this site with room in it. */
    { id: "dlg-web", sel: ".rs-dlg-in, .popup-box", at: "top-left", layer: "fore",
      max: 1, avoid: true, art: A.web(92, { spokes: 13, rings: 7 }) }
  ];

  /* ==========================================================================
     3 · SURPRISES

     Eight, each with a spatial precondition it has to pass on the live page
     before it will play. The preconditions are not politeness — a figure behind
     an opaque card is invisible, so a surprise with nowhere to stand is a
     surprise nobody sees, fired against the cooldown, wasting the one event the
     scheduler was saving up for.

     Every one of them is under three seconds, plays once, removes itself, and
     is drawn in the layer BEHIND the page. None of them can be clicked, tabbed
     to, or read by a screen reader.
     ========================================================================== */
  var SURPRISES = [
    /* THE THRESHOLDS BELOW ARE MEASURED, NOT CHOSEN, and the first set was wrong.

       Written from taste they were 26 to 52 pixels. Driven against the rendered
       site on 5 September 2026, the real gap between two cards in a grid is
       FOURTEEN pixels — median across Resources (20 cards), People (61) and Home
       — with 24 to 48 on Events and an area page. Five of the eight surprises
       could therefore never fire on five of six routes, and the repertoire the
       whole scheduler exists to rotate through was three.

       So each one now asks for the room IT needs, and the numbers are per figure
       rather than shared, because they are not the same question. A spider's
       body is 14px across and reads in a 14px gap; a skeleton hand showing 12px
       of wrist reads as a beige smudge, which is what the screenshots showed. A
       decoration nobody can resolve is not restraint, it is a defect that looks
       like restraint — so the wider figures wait for a wider gap, and on a page
       that has none, one of the other seven plays instead.

       `room` names the side the engine should measure and publish to the
       animation as --sn-show. */

    /* LEAVES, blowing out from under a card and away.

       This replaces the skeleton hand, which was two things at once: a shape
       that read as a string of beads, and — his verdict — a thing that "doesn't
       make sense" attached to a card. Leaves are all over the Great Pumpkin,
       they are seasonal without being spooky, and they are the right register
       for a peer-support organisation's intranet. Three species, so the same
       leaf never blows past twice.

       THEY LEAVE SIDEWAYS, AND THEY ARE THE ONE SURPRISE DRAWN IN FRONT OF THE
       PAGE. Blown downward out of a card and drawn behind it they had a 20px gap
       to live in and a row of filter chips underneath — invisible, twice, on the
       screenshots. The physical test settles both: a bat, a ghost, a spider and
       a cat are behind the furniture; leaves are in the air. So they go in the
       fore host, out of the card's right edge, across the gutter beside it. */
    { id: "leaves", at: "bottom-right", ms: 2600, room: "right", layer: "fore",
      art: function () {
        return '<span class="sn-lf sn-lf-a">' + A.leaf(0, 34) + '</span>' +
               '<span class="sn-lf sn-lf-b">' + A.leaf(1, 28) + '</span>' +
               '<span class="sn-lf sn-lf-c">' + A.leaf(2, 24) + '</span>';
      },
      fits: function (el) { return space(el, "right") > 44; } },

    /* A ghost rises behind the top edge, waves — on the org's own wave angles,
       the same 1500ms the bookmark uses — and sinks.

       IN FRONT OF THE PAGE, AT FULL SIZE. It was drawn small and gated hard for
       one reason: behind an opaque card, only the measured gap showed, and this
       site's gaps are 12–44px, so the eyes — 44px down an 109px drawing — fell
       under the reveal line and the ghost was a blank white dome. Moving the
       arrivals to the FORE host removes the constraint rather than working
       around it: the card no longer occludes anything, so the whole figure is
       seen wherever it fires, at the size it was drawn. */
    { id: "ghost", at: "top-right", ms: 2900, art: A.ghost(84, 0), room: "above",
      layer: "fore", fits: function (el) { return space(el, "above") > 20; } },

    /* One bat leaves from behind the card's top edge and crosses the gap. Not a
       swarm; one.

       IT TRAVELS SIDEWAYS, NOT UPWARD, and that is a correction rather than a
       preference. It used to fly up and away over the page — and everything in
       this host is BEHIND the page, so the moment it cleared the gap it went
       behind whatever was above, and was invisible for four fifths of its
       flight. Measured 5 September 2026: 0% of it unoccluded on three routes of
       four. It now stays in the horizontal band it emerged into, which is clear
       by definition, and leaves at the side.

       IN FRONT, at full size, for the same reason as the ghost: 26px of a 46px
       bat is two ear tips, and everything that separates a bat from a bird is in
       its lower half. In the fore host the whole wing is seen. */
    { id: "bat", at: "top-center", ms: 2200, art: A.bat(), room: "above",
      layer: "fore", fits: function (el) { return space(el, "above") > 11; } },

    /* A cat's tail slides out of the right-hand edge and withdraws. The cat is
       never shown, which is the joke. */
    { id: "tail", at: "bottom-right", ms: 2400, art: A.TAIL, room: "right",
      layer: "fore", fits: function (el) { return space(el, "right") > 26; } },

    /* A sweet drops out of the bottom edge, bounces once, and is gone. */
    { id: "candy", at: "bottom-right", ms: 2000, art: A.CANDY, room: "below",
      layer: "fore", fits: function (el) { return space(el, "below") > 16; } },

    /* Two eyes open in the dark beside the card, look, and close. The widest of
       the eight at 46px, so it is the one that genuinely needs a gutter. */
    { id: "eyes", at: "bottom-left", ms: 2300, art: A.EYES, room: "left",
      layer: "fore", fits: function (el) { return space(el, "left") > 34; } },

    /* A spider comes down a thread from above the card, thinks better of it, and
       climbs back up. The thread is drawn above the spider, so it pays out of
       whatever gap there is. */
    { id: "spider", at: "top-center", ms: 2900, art: A.SPIDER, room: "above",
      layer: "fore", fits: function (el) { return space(el, "above") > 13; } },

    /* THE LANTERN IN THE CORNER FLARES — and this one is a `flash`, not an
       arrival: it changes a thing that is already on the page instead of
       mounting a new one.

       It drew a second lantern behind a card at first, which was wrong twice
       over: it was a duplicate of an object the page already had, and it was in
       the layer behind the page, so it was 0% visible on every route measured.
       The best easter eggs are the ones you were already looking at. */
    { id: "flare", mode: "flash", ms: 1800,
      target: ".sn-lantern-foot, .sn-lantern-empty",
      fits: function () { return !!document.querySelector(".sn-lantern-foot, .sn-lantern-empty"); } }
  ];

  /* ==========================================================================
     4 · THE LIMITS — the numbers that decide "occasional".

     THE ARITHMETIC, written down so it can be argued with rather than felt.
     A member who clicks inert card surface twenty times in an hour-long session
     sees, on average, 20 x 0.07 = 1.4 attempts — of which the ninety-second
     cooldown and the twenty-second quiet period will refuse some. The realistic
     answer is one or two surprises an hour, from a repertoire of eight, with the
     same one never twice running. That is the "wait, did a skeleton just come
     out of that card?" rate the brief asked for, and it is deliberately NOT a
     rate anybody can reproduce on demand.

     WHY THE CAP IS PER PAGE-LIFE AND NOT PER SESSION: a per-session cap has to
     be persisted, and a counter of how many decorations somebody has been shown
     is a record of what they were shown. CLAUDE.md rule 5 forbids exactly that.
     So the counter lives in memory and dies with the tab, which costs a little
     precision in exchange for storing nothing.
     ========================================================================== */
  var LIMITS = {
    quietMs:        20000,   /* nothing at all for the first twenty seconds */
    cooldownMs:     90000,   /* and never two inside ninety */
    probability:    0.07,    /* per eligible click */
    perPageCap:     8,       /* per page-life, in memory, never written down */
    concurrent:     1,       /* one at a time, always */
    maxDecorations: 12       /* the standing decorations on any one screen */
  };

  SEASON.register({
    id: "halloween",
    label: "Halloween",
    air: AIR,
    decorations: DECORATIONS,
    surprises: SURPRISES,
    limits: LIMITS
    /* No teardown() — this theme changes nothing outside the two hosts and the
       root attribute, so the engine's own removal is complete. A season that
       ever patches a site element must add one here. */
  });
})();
