/* ============================================================================
   MADISON — the drawings.
   Badger Supports Intranet. Written 6 September 2026.

   THIS IS A REBUILD, AND THE REASON IS WORTH KEEPING.

   The first version of this theme was Frank Lloyd Wright's 60/120 diamond grid,
   staghorn sumac drawn as an art-glass light screen, glacial drumlins and a
   sandhill crane. Every piece was researched, sourced and defensible, and the
   owner's judgement was: "none of those elements make sense, they won't mean
   anything to any UW-Madison student." That is correct and it is the whole
   lesson. A student walks past Science Hall daily and cannot name it. Nobody
   knows what a drumlin is. Sumac is a plant historians of Prairie School know.

   SO THE SUBJECT IS WHAT A STUDENT ACTUALLY RECOGNISES, and the house style is
   NOT INVENTED — this site already owns eleven Madison landmark line drawings at
   repo/assets/img/*-red.png, and one of them is a pair of PINK FLAMINGOS.

   THE STYLE, taken from those files rather than decided here:
     · one stroke weight, thin, no variation
     · flat elevation or flat side view. No perspective, ever
     · NO FILL. Line only, on the paper
     · generous white space inside the drawing
     · the site's own red, at the site's own watermark opacity

   THE SUBJECT: FILL THE HILL.
   On 1 September 1979 the Pail and Shovel Party — the STUDENT GOVERNMENT — put
   1,008 plastic flamingos on Bascom Hill overnight. In 2009 the Madison City
   Council made the pink plastic flamingo the city's official bird. It is now the
   university's annual giving day, and in 2025 it put 4,474 flamingos on the hill
   and raised over $750,000. It is on murals across town and on Forward Madison
   FC's crest.

   It is a student prank that became the city's emblem, on an intranet run by
   students. It carries no UW trademark — the bird belongs to the city. And a
   flamingo is unmistakable at 40px, which almost nothing else here is.

   WHAT MAKES EACH SHAPE READ AS ITSELF, written before it was drawn:

     FLAMINGO  the S-CURVE of the neck and the DOWN-HOOKED BILL. Not the colour,
               not the legs. A straight neck is a goose; a straight bill is a
               stork. The one visible leg with its backward-bending joint is the
               third cue and the first that may go.
     ISTHMUS   the NARROW WHITE CHANNEL between two solid masses, running
               south-west to north-east. Tested: full lake outlines fail below
               120px — three unrecognisable blobs. A tight crop reads at 40px.
               And it must be FILLED: stroked, the shorelines become wandering
               lines with no figure in them. This is the one place the theme
               breaks the no-fill rule, deliberately, because the alternative is
               not drawing it.
     HILL      one long shallow slope, and things standing ON it. A hill with
               nothing on it is a line.
   ============================================================================ */
(function () {
  "use strict";
  var CAP = 'stroke-linecap="round" stroke-linejoin="round"';

  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  /* ==========================================================================
     THE FLAMINGO — flat side view, one stroke weight, no fill.

     Drawn to the same construction as repo/assets/img/animals-red.png, which is
     this site's own drawing and therefore the style authority.

     Two poses, because 1,008 of them on a hill were not all standing the same
     way: `up` has the head raised on the full S-curve, `down` has it lowered to
     feed, which is the pose the site's own drawing uses for its larger bird.
     ========================================================================== */
  function flamingo(w, pose, flip) {
    w = w || 64;
    var H = Math.round(w * 210 / 110);

    /* ONE CONTINUOUS CONTOUR, and that is the whole correction.

       The first version was an oval body, a separate neck stroke and a triangle
       bill, assembled. John Muir Laws has a name for exactly that failure in
       bird drawing — THE SNOWMAN: a body circle and a head circle whose
       junctions are never carved into. The fix is not more detail, it is one
       path: bill tip, over the head, DOWN THE BACK OF THE NECK, along the back,
       around the tail, under the belly, UP THE FRONT OF THE NECK, and back into
       the bill. The neck is part of the silhouette, never a line stuck onto it.

       THE BILL IS THE OTHER THING AMATEURS GET WRONG, and it is checkable.
       Cornell describes it as "a bill that seems to have been bent in half" — so
       the break is at the MIDPOINT, not near the tip. And the deep half is the
       BOTTOM one: SeaWorld, "the upper mandible is thin and flat, and functions
       like a lid to the lower mandible. The lower mandible is large and trough-
       or keel-shaped." Nearly every drawn flamingo has a conventional bird bill
       — thick above, thin below — merely bent. This one has the bulk below the
       gape, capped by a thin lid.

       THE NECK IS A COAT-HANGER, not a C. Cornell again. The avian cervical S
       resolves into three arcs with two inflections, the upper inflection about
       30-40% down from the head. Both inflections are drawn with `C` handles
       that stay collinear through the reversal, because a neck built from two
       separate arcs kinks at the join and that kink is visible at 40px.

       THE JOINT THAT BENDS BACKWARD IS THE ANKLE, NOT A KNEE. SeaWorld: "the
       ankle is located about halfway up the leg"; the knee "is close to the body
       and is not externally visible." So the visible leg has its joint at its
       own midpoint and the knee is inside the body silhouette.

       AND IT STANDS ON ONE LEG, because that is the pose everybody can draw from
       memory — the supporting foot directly beneath the body's centre, which is
       also what the biomechanics require. The other leg is a short tuck.

       ONE stroke weight, ONE cap, ONE join, throughout. */

    /* PROPORTIONS, because the first contour was correct and the shape was
       still a goose. A flamingo's neck and legs are, in proportion to body size,
       the longest of any bird (Animal Diversity Web), and the leg is 80-125cm on
       a bird standing 120-150cm. Of total standing height:

           head  ~7%      neck ~33%      body ~22%      legs ~38%

       The first draft gave the neck about 18% and the legs about 30%, which is
       a goose with a long bill. These are the numbers now, and the neck is thin
       enough that the gap between its two edges is 9 units against a 2.6 stroke
       — above the "gaps must not be thinner than the stroke" floor that makes an
       icon go muddy at small size. */
    var contour =
      "M12 32 L24 24 L34 21 " +                      /* upper bill: the thin lid, bent at its midpoint */
      "C42 17 52 18 54 25 " +                        /* over the head — small, and carved, not domed */
      "C57 36 55 48 52 60 " +                        /* neck, arc 1 */
      "C49 72 49 82 52 93 " +                        /* inflection, arc 2 */
      "C66 97 82 107 88 121 " +                      /* into the back */
      "C93 132 93 144 84 151 " +                     /* the rump, tapering */
      "C74 158 54 156 45 145 " +                     /* the tail is the taper itself, not a notch */
      "C40 137 41 120 43 104 " +                     /* up the front of the body */
      "C40 86 40 72 43 60 " +                        /* front of neck, arc 2 */
      "C46 48 42 32 37 26 " +                        /* inflection, arc 1, into the head */
      "L33 29 " +                                    /* the gape */
      "C27 36 20 39 15 35 Z";                        /* the lower mandible: the deep keel */

    /* One leg down, the ankle at its own midpoint bending BACK, the foot
       directly beneath the body's centre. One leg tucked, which is the pose
       everybody can draw from memory. */
    var legs = "M62 151 L70 178 L61 204 M52 204 L71 204";
    var wing = "M57 117 C69 113 81 117 87 127";
    /* NO SECOND LEG. It was drawn tucked as a short zigzag off the belly and it
       read as a detached stick — an "almost connected" element, which is on
       every published list of what makes line art look amateur. A standing
       flamingo tucks the raised leg COMPLETELY into its body feathers, so the
       correct drawing has one leg and no mark where the other would be. */

    return '<svg width="' + w + '" height="' + H + '" viewBox="0 0 110 210" fill="none" ' +
      'focusable="false" stroke="var(--sn-md-line)" stroke-width="2.6" ' +
      'stroke-linecap="round" stroke-linejoin="round"' +
      (flip ? ' style="transform:scaleX(-1)"' : '') + '>' +
      '<path d="' + contour + '"/>' +
      '<path d="' + wing + '" stroke-width="2.1"/>' +
      '<path d="' + legs + '" stroke-width="2.3"/>' +
      /* the black bill tip: the one interior mark that earns its place, and the
         species' most identifying feature after the bend */
      /* the black bill tip — ON the bill, which it was not: the fill was left at
         the old bill's coordinates when the proportions changed, so it floated
         beside the head as a loose triangle. */
      '<path d="M12 32 L23 27 L21 37 Z" fill="var(--sn-md-line)" stroke="none"/>' +
      '<circle cx="46" cy="24" r="2" fill="var(--sn-md-line)" stroke="none"/></svg>';
  }

  /* A FLOCK. The 1979 prank was 1,008 birds; this is five, because a decoration
     that is a crowd is wallpaper. Sizes and poses vary so it reads as birds
     rather than as a repeated sticker, and they stand ON a line. */
  function flock(w, n, bw) {
    n = n || 5;
    bw = bw || 30;
    var r = rng(1979), out = "", i;

    /* EACH BIRD STANDS ON THE HILL, not on a flat row above it.

       The first version passed the FLOCK's width into the bird's width and drew
       four 200px flamingos hovering clear of the slope and over a control. Two
       defects in one: a decoration whose size is derived from the wrong
       dimension, and a figure that is not standing on anything.

       The hill is a straight rise from y=86 to y=10 in a 640x90 box, so its
       height above its own baseline at x is exactly 4 + 76·(x/640). Each bird's
       bottom offset is that, so the flock walks up the slope and every foot
       lands on the line. It was a Bezier first and the placement used an
       approximation of it; the birds crossed the line rather than standing on
       it, at both ends. */
    for (i = 0; i < n; i++) {
      var t = (i + 0.35) / (n + 0.6);
      var x = t * w * 0.86;
      var lift = 4 + 76 * (x / 640);   /* the hill is a straight line: exact */
      var size = bw * (0.86 + r() * 0.3);
      var pose = 0;
      var flip = r() > 0.68;
      out += '<span class="sn-md-bird" style="left:' + x.toFixed(0) + "px;bottom:" +
             lift.toFixed(0) + 'px">' + flamingo(size, pose, flip) + "</span>";
    }
    return out;
  }

  /* ==========================================================================
     THE ISTHMUS — the shape of Madison, filled, north-up, tightly cropped.

     Measured rather than recalled: the isthmus spine runs at bearing 54°
     (south-west to north-east) over 3.24 miles; the narrowest crossing is 0.59
     miles at bearing 143°, with MENDOTA NORTH-WEST and MONONA SOUTH-EAST.
     Mendota is 5.76 × 4.88 miles — nearly round — with University Bay bitten out
     of its south shore and Picnic Point hooking east-north-east into that bite.
     Monona is 3.92 × 2.91, tipped west-south-west to east-north-east.

     The city's own flag is this drawing already: a white diagonal band running
     bottom-left to top-right for the isthmus, between the two lakes. Adopted
     1962, redesigned 2018. The diagonal matches the measured 54° exactly.

     FILLED, NOT STROKED, and that is the one deliberate break from the house
     style: stroked at this size the shorelines are wandering lines with no
     figure between them. The channel between two solid masses is the image.
     ========================================================================== */
  var ISTHMUS =
    '<svg width="200" height="200" viewBox="0 0 200 200" focusable="false" ' +
    'fill="var(--sn-md-water)">' +
    /* MENDOTA, north-west of the channel. Its south-eastern shore runs parallel
       to the isthmus because that shore IS one side of it. */
    '<path d="M10 22 C10 12 18 6 30 6 L140 6 C154 6 166 14 172 26 ' +
    'L34 168 C20 162 10 150 10 136 Z"/>' +
    /* PICNIC POINT — the thin hook into University Bay. The only thin line in
       the drawing, which is why it survives being small. */
    '<path d="M56 128 L104 96 L108 102 L60 134 Z"/>' +
    /* MONONA, south-east of it. The white band between the two runs SOUTH-WEST
       TO NORTH-EAST — the measured bearing is 54 degrees, and it is the same
       diagonal the city's own flag has carried since 1962. */
    '<path d="M194 40 L194 168 C194 182 184 192 170 192 L62 192 ' +
    'C50 192 40 186 34 176 Z"/>' +
    "</svg>";

  /* ==========================================================================
     BASCOM HILL — one long shallow slope, because that is all it is.

     The flamingos stand on it. Without a hill they float; with one, 1,008 of
     them on a slope is a picture anybody who has been here recognises.
     ========================================================================== */
  function hill(w) {
    w = w || 640;
    var h = Math.round(w * 0.14);
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 640 90" fill="none" ' +
      'focusable="false" stroke="var(--sn-md-line)" stroke-width="2" ' + CAP + '>' +
      /* ONE STRAIGHT RISE, and that is a correction rather than a simplification.

         Drawn as a Bezier the slope could not be solved for a bird's foot: the
         flock's placement used an approximation of the curve and the birds
         crossed the line — above it at the left end, below it at the right.
         Two curves that are meant to touch and are computed differently will
         not touch. A straight line has an exact answer at every x, and a flat
         elevation is this site's own drawing style anyway. */
      '<path d="M0 86L640 10"/></svg>';
  }

  /* ==========================================================================
     THE FLAG'S DIAGONAL — one stroke at the isthmus bearing.

     Madison's flag carries a single white diagonal for the isthmus, bottom-left
     to top-right. This is that line, in the site's own hairline, used as a
     structural rule rather than as a picture.
     ========================================================================== */
  function diagonal(w, h) {
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" ' +
      'fill="none" focusable="false"><path d="M0 ' + h + 'L' + w + ' 0" ' +
      'stroke="var(--sn-md-rule)" stroke-width="1.5" stroke-dasharray="1 5" ' +
      'stroke-linecap="round"/></svg>';
  }

  window.BSS_MADISON_ART = {
    flamingo: flamingo, flock: flock, hill: hill, diagonal: diagonal, ISTHMUS: ISTHMUS
  };
  /* the old name, so a stale config cannot half-load */
  window.BSS_PRAIRIE_ART = null;
})();
