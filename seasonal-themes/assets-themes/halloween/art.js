/* ============================================================================
   HALLOWEEN — the art. Original SVG, drawn for this site, no external assets.
   Badger Supports Intranet. Fourth drawing, 5 September 2026.

   THE REFERENCE IS "IT'S THE GREAT PUMPKIN, CHARLIE BROWN" (1966), on his
   instruction, and that reference decides nearly every choice below.

   WHAT THE THREE EARLIER SETS GOT WRONG
   -------------------------------------
   1  Five spokes, four even rings — a radar chart, not a cobweb.
   2  A 29% ring sag — festoon drapery, not silk. It is 4.5% now.
   3  A pumpkin drawn as five overlapping ellipses. That is how you FIND a lobed
      silhouette; left visible it reads as exactly what it is, "a bunch of
      overlapping circles". The gourd is ONE closed contour now.
   4  Everything too small to read, and a skeleton hand that came out as a
      string of beads. The hand is gone; leaves replace it.
   5  No texture and no line. Flat vector shapes with no outline read as clip
      art at any size.

   WHAT THE PEANUTS REFERENCE ACTUALLY GIVES, and each of these is applied:

   THE LINE. Schulz inked with an Esterbrook Radio 914 — a flexible dip nib, so
   his contour swells and tapers rather than running at one width. Every filled
   shape here therefore carries an INK OUTLINE in one colour, and that outline is
   the strongest cohesion device in the set: it is what makes a pumpkin, a ghost
   and a leaf look like they were drawn by the same hand.

   THE WOBBLE, AND ITS LIMIT. His line went shaky after 1981; the Great Pumpkin
   is 1966, when his hand was confident. So the contours here are perturbed by a
   few percent — enough that nothing is machine-perfect, not enough to read as a
   tremor. Points are jittered from a seeded generator, which is also why every
   pumpkin in the patch is a DIFFERENT pumpkin rather than one sticker repeated.

   THE TEXTURE. Schulz did not hatch, cross-hatch or stipple; he used sparse
   single strokes. So the gourd gets four rib lines and five short marks, and
   that is the whole texture budget. A hatch field would be a different
   cartoonist.

   THE COLOUR. Peanuts cels are FLAT, with at most one extra hard-edged flat
   shadow shape — never a gradient. Backgrounds in the special are watercolour
   and do blend, which is exactly the split this theme already has: the ambient
   layer may be soft, every object is flat.

   COLOUR COMES FROM THE SHEET. Every fill and stroke is a var(--sn-*).
   NO id ANYWHERE — not even a clipPath — because a page can carry several
   copies of one shape and ids would collide. The cel shadow is built from the
   gourd's own contour so it is inside it by construction, with nothing to clip.
   ============================================================================ */
(function () {
  "use strict";

  var CAP = 'stroke-linecap="round" stroke-linejoin="round"';

  /* Seeded, so a shape is stable between paints and different between copies. */
  function rng(seed) {
    var s = (seed * 2654435761) >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  /* Catmull-Rom through a point ring, emitted as cubics. This is what lets a
     contour be defined as a handful of jittered points rather than as hand-typed
     Bézier control points — which is what makes a per-seed pumpkin possible. */
  function smooth(P, closed) {
    var n = P.length, i, d;
    function at(k) { return P[((k % n) + n) % n]; }
    d = "M" + at(0)[0].toFixed(1) + " " + at(0)[1].toFixed(1);
    var last = closed === false ? n - 1 : n;
    for (i = 0; i < last; i++) {
      var p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      d += "C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) +
           " " + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) +
           " " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d + (closed === false ? "" : "Z");
  }

  /* EVERY CARVED CORNER IS ROUNDED, and that one change is what makes the face
     endearing rather than sharp. Each vertex is replaced by a quadratic arc of
     radius r, clamped to 42% of the shorter adjoining edge so a short edge
     cannot over-round into a blob. r = 3.2 at the reference size, swept against
     0/2/3/4/5 by eye — 5 starts losing the carve, 2 barely reads. */
  function roundPoly(V, r) {
    var n = V.length, out = [], i;
    for (i = 0; i < n; i++) {
      var p = V[i], a = V[(i - 1 + n) % n], b = V[(i + 1) % n];
      var vax = a[0] - p[0], vay = a[1] - p[1], vbx = b[0] - p[0], vby = b[1] - p[1];
      var la = Math.sqrt(vax * vax + vay * vay), lb = Math.sqrt(vbx * vbx + vby * vby);
      var rr = Math.min(r, la * 0.42, lb * 0.42);
      out.push({ pa: [p[0] + vax / la * rr, p[1] + vay / la * rr], p: p,
                 pb: [p[0] + vbx / lb * rr, p[1] + vby / lb * rr] });
    }
    var d = "M" + out[0].pa[0].toFixed(1) + " " + out[0].pa[1].toFixed(1);
    for (i = 0; i < n; i++) {
      var c = out[i], nx = out[(i + 1) % n];
      d += "Q" + c.p[0].toFixed(1) + " " + c.p[1].toFixed(1) + " " + c.pb[0].toFixed(1) + " " + c.pb[1].toFixed(1);
      d += "L" + nx.pa[0].toFixed(1) + " " + nx.pa[1].toFixed(1);
    }
    return d + "Z";
  }

  /* ==========================================================================
     THE WEB — a fine orb web.

     Sixteen radials with slight jitter, nine rings spaced logarithmically so the
     mesh tightens toward the hub, and a spiral sagging 4.5% between radials.
     Radials stop AT the rim rather than spiking past it. Two segments are gone
     and one thread has come away and hangs.
     ========================================================================== */
  function web(R, opt) {
    opt = opt || {};
    var N = opt.spokes || 16, RINGS = opt.rings || 9;
    var SAG = opt.sag == null ? 0.045 : opt.sag, d2r = Math.PI / 180, i, j;
    var A = [];
    for (i = 0; i < N; i++) {
      var base = 90 * (i / (N - 1));
      A.push(base + (i === 0 || i === N - 1 ? 0 : (((i * 37) % 11) - 5) * 0.42));
    }
    function pt(r, a) { return [(r * Math.cos(a * d2r)).toFixed(2), (r * Math.sin(a * d2r)).toFixed(2)]; }
    var rr = [];
    for (j = 1; j <= RINGS; j++) rr.push(Math.pow(j / RINGS, 1.35));
    var P = [];
    for (i = 0; i < N; i++) { var e = pt(R * rr[RINGS - 1], A[i]); P.push("M0 0L" + e[0] + " " + e[1]); }
    for (j = 0; j < RINGS; j++) {
      var r = R * rr[j], d = "", open = false;
      for (i = 0; i < N - 1; i++) {
        if ((j === RINGS - 1 && i > N - 4) || ((i * 5 + j * 3) % 23 === 0)) { open = false; continue; }
        var p1 = pt(r, A[i]), p2 = pt(r, A[i + 1]), c = pt(r * (1 - SAG), (A[i] + A[i + 1]) / 2);
        if (!open) { d += "M" + p1[0] + " " + p1[1]; open = true; }
        d += "Q" + c[0] + " " + c[1] + " " + p2[0] + " " + p2[1];
      }
      if (d) P.push(d);
    }
    var t = pt(R * 0.98, A[3]);
    P.push("M" + t[0] + " " + t[1] + "q" + (R * .02).toFixed(1) + " " + (R * .10).toFixed(1) +
           " " + (-R * .012).toFixed(1) + " " + (R * .19).toFixed(1));
    var H = Math.round(R * 1.2);
    return '<svg width="' + R + '" height="' + H + '" viewBox="0 0 ' + R + ' ' + H + '" fill="none" ' +
      'focusable="false"><g stroke="var(--sn-web)" stroke-width="' + (R / 190).toFixed(2) +
      '" stroke-linecap="round" opacity=".95"><path d="' + P.join("") + '"/></g></svg>';
  }

  /* ==========================================================================
     THE PUMPKIN — generated, so no two in a patch are the same gourd.

     A lobed contour of eighteen jittered points; one flat cel shadow built from
     that same contour pulled inward, so it is inside the shape by construction
     and needs no clipPath and therefore no id; four rib lines and five short
     marks, which is the entire texture budget; a curled stem; and a carved face
     lit from behind by a brighter offset copy of the cut.
     ========================================================================== */
  /* THE CONTOUR IS A SUPERELLIPSE, AND THAT IS WHAT STOPPED IT BEING A FOOTBALL.

     A lobed contour — radius modulated by cos(4a) at any real amplitude — puts
     cusps at the horizontal extremes, and a shape with points on its sides is a
     football, which is exactly what came back. A pumpkin is ROUND at its widest
     and slightly FLAT at top and bottom, which is a superellipse:

         |x/rx|^n + |y/ry|^n = 1,  n = 2.3

     drawn parametrically. The lobe term stays at 1.4% — barely there, just
     enough to keep the outline off perfect — because the ribbed read comes from
     the four rib lines drawn ON the gourd, never from the silhouette.

     Width:height is about 1.18, not 1.35. Twenty-four points, not eighteen. */
  function gourdRing(cx, cy, rx, ry, seed, n, lobe, jit) {
    var r = rng(seed), P = [], N = 24, e = 2 / (n || 2.3), i;
    for (i = 0; i < N; i++) {
      var a = (i / N) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      var m = 1 + (lobe == null ? 0.014 : lobe) * Math.cos(4 * a);
      var j = 1 + (r() - 0.5) * (jit == null ? 0.024 : jit);
      P.push([cx + rx * (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), e) * m * j,
              cy + ry * (sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), e) * m * j]);
    }
    return P;
  }

  function lantern(seed, face, w) {
    seed = seed || 1; face = face || 0; w = w || 132;
    var H = Math.round(w * 0.96), cx = w / 2, cy = H * 0.60;
    /* a little variety in the proportion itself, so a patch is not one gourd at
       three sizes — some sit squatter than others */
    var v = rng(seed + 500)(), rx = w * 0.41, ry = rx / (1.18 + (v - 0.5) * 0.14);
    var pts = gourdRing(cx, cy, rx, ry, seed);
    var body = smooth(pts);

    /* THE CEL SHADOW, WITHOUT A CLIP PATH. Walk the lower-right arc of the
       gourd's own contour, then return along the same points pulled 22% toward
       the centre. The result is a crescent that lies inside the body because it
       is made of the body, which is why nothing here needs an id. */
    var a0 = 2, a1 = 13, k, sh = [];
    for (k = a0; k <= a1; k++) sh.push(pts[k % pts.length]);
    for (k = a1; k >= a0; k--) {
      var p = pts[k % pts.length];
      sh.push([cx + (p[0] - cx) * 0.66, cy + (p[1] - cy) * 0.62]);
    }
    var shade = smooth(sh);

    var r = rng(seed + 77), i, ribs = "", marks = "";
    [-0.66, -0.26, 0.26, 0.66].forEach(function (t) {
      var x = cx + rx * t * 0.70, bulge = rx * t * 0.26, j = (r() - 0.5) * 1.4;
      ribs += "M" + (x + j).toFixed(1) + " " + (cy - ry * 0.86).toFixed(1) +
              "C" + (x + bulge + j).toFixed(1) + " " + (cy - ry * 0.35).toFixed(1) +
              " " + (x + bulge + j).toFixed(1) + " " + (cy + ry * 0.35).toFixed(1) +
              " " + (x * 0.99 + j).toFixed(1) + " " + (cy + ry * 0.90).toFixed(1);
    });
    /* five short strokes. Sparse marks, never a hatch field — that is the
       Schulz convention and the whole difference from an engraving. */
    for (i = 0; i < 5; i++) {
      var a = -2.5 + i * 0.42 + (r() - 0.5) * 0.2, rr = 0.55 + r() * 0.26;
      var mx = cx + rx * rr * Math.cos(a), my = cy + ry * rr * Math.sin(a), len = 3.2 + r() * 3.2;
      marks += "M" + mx.toFixed(1) + " " + my.toFixed(1) + "q" + (len * .4).toFixed(1) + " " +
               (len * .9).toFixed(1) + " " + (len * .15).toFixed(1) + " " + (len * 1.6).toFixed(1);
    }

    var s = w / 132, sx = cx - w * 0.035, st = cy - ry - H * 0.16;
    var stem = "M" + (sx - w * .045).toFixed(1) + " " + (cy - ry + 2).toFixed(1) +
      "C" + (sx - w * .05).toFixed(1) + " " + (st + H * .06).toFixed(1) +
      " " + (sx - w * .01).toFixed(1) + " " + st.toFixed(1) +
      " " + (sx + w * .06).toFixed(1) + " " + (st - H * .01).toFixed(1) +
      "C" + (sx + w * .12).toFixed(1) + " " + (st - H * .015).toFixed(1) +
      " " + (sx + w * .14).toFixed(1) + " " + (st + H * .05).toFixed(1) +
      " " + (sx + w * .10).toFixed(1) + " " + (st + H * .07).toFixed(1) +
      "C" + (sx + w * .07).toFixed(1) + " " + (st + H * .08).toFixed(1) +
      " " + (sx + w * .055).toFixed(1) + " " + (st + H * .05).toFixed(1) +
      " " + (sx + w * .07).toFixed(1) + " " + (st + H * .035).toFixed(1) +
      "C" + (sx + w * .02).toFixed(1) + " " + (st + H * .045).toFixed(1) +
      " " + (sx + w * .005).toFixed(1) + " " + (st + H * .10).toFixed(1) +
      " " + (sx + w * .02).toFixed(1) + " " + (cy - ry + 2).toFixed(1) + "Z";

    function V(x, y) { return [cx + x * s, cy + y * s]; }
    var CR = 3.2 * s;
    var F = [
      /* the classic: two triangle eyes, a triangle nose, a toothed grin */
      roundPoly([V(-27, -2), V(-15, -24), V(-4, -2)], CR) +
      roundPoly([V(27, -2), V(15, -24), V(4, -2)], CR) +
      roundPoly([V(-6, 11), V(0, -1), V(6, 11)], CR * 0.8) +
      roundPoly([V(-33, 16), V(-26, 31), V(-17, 20), V(-9, 33), V(1, 21),
                 V(10, 33), V(18, 20), V(27, 31), V(33, 16)], CR * 0.85),
      /* crescent eyes, a small round mouth */
      "M" + V(-28, -4)[0].toFixed(1) + " " + V(-28, -4)[1].toFixed(1) +
      "Q" + V(-16, -24)[0].toFixed(1) + " " + V(-16, -24)[1].toFixed(1) +
      " " + V(-4, -4)[0].toFixed(1) + " " + V(-4, -4)[1].toFixed(1) +
      "Q" + V(-16, -9)[0].toFixed(1) + " " + V(-16, -9)[1].toFixed(1) +
      " " + V(-28, -4)[0].toFixed(1) + " " + V(-28, -4)[1].toFixed(1) + "Z" +
      "M" + V(28, -4)[0].toFixed(1) + " " + V(28, -4)[1].toFixed(1) +
      "Q" + V(16, -24)[0].toFixed(1) + " " + V(16, -24)[1].toFixed(1) +
      " " + V(4, -4)[0].toFixed(1) + " " + V(4, -4)[1].toFixed(1) +
      "Q" + V(16, -9)[0].toFixed(1) + " " + V(16, -9)[1].toFixed(1) +
      " " + V(28, -4)[0].toFixed(1) + " " + V(28, -4)[1].toFixed(1) + "Z" +
      roundPoly([V(-5, 11), V(0, 0), V(5, 11)], CR * 0.8) +
      "M" + V(-12, 18)[0].toFixed(1) + " " + V(-12, 18)[1].toFixed(1) +
      "Q" + V(0, 13)[0].toFixed(1) + " " + V(0, 13)[1].toFixed(1) +
      " " + V(12, 18)[0].toFixed(1) + " " + V(12, 18)[1].toFixed(1) +
      "Q" + V(9, 31)[0].toFixed(1) + " " + V(9, 31)[1].toFixed(1) +
      " " + V(0, 31)[0].toFixed(1) + " " + V(0, 31)[1].toFixed(1) +
      "Q" + V(-9, 31)[0].toFixed(1) + " " + V(-9, 31)[1].toFixed(1) +
      " " + V(-12, 18)[0].toFixed(1) + " " + V(-12, 18)[1].toFixed(1) + "Z",
      /* wide eyes, an oval mouth, one tooth */
      "M" + V(-27, -9)[0].toFixed(1) + " " + V(-27, -9)[1].toFixed(1) +
      "Q" + V(-17, -26)[0].toFixed(1) + " " + V(-17, -26)[1].toFixed(1) +
      " " + V(-7, -9)[0].toFixed(1) + " " + V(-7, -9)[1].toFixed(1) +
      "Q" + V(-17, 2)[0].toFixed(1) + " " + V(-17, 2)[1].toFixed(1) +
      " " + V(-27, -9)[0].toFixed(1) + " " + V(-27, -9)[1].toFixed(1) + "Z" +
      "M" + V(27, -9)[0].toFixed(1) + " " + V(27, -9)[1].toFixed(1) +
      "Q" + V(17, -26)[0].toFixed(1) + " " + V(17, -26)[1].toFixed(1) +
      " " + V(7, -9)[0].toFixed(1) + " " + V(7, -9)[1].toFixed(1) +
      "Q" + V(17, 2)[0].toFixed(1) + " " + V(17, 2)[1].toFixed(1) +
      " " + V(27, -9)[0].toFixed(1) + " " + V(27, -9)[1].toFixed(1) + "Z" +
      roundPoly([V(-5, 10), V(0, -1), V(5, 10)], CR * 0.8) +
      "M" + V(-19, 17)[0].toFixed(1) + " " + V(-19, 17)[1].toFixed(1) +
      "Q" + V(0, 10)[0].toFixed(1) + " " + V(0, 10)[1].toFixed(1) +
      " " + V(19, 17)[0].toFixed(1) + " " + V(19, 17)[1].toFixed(1) +
      "Q" + V(16, 34)[0].toFixed(1) + " " + V(16, 34)[1].toFixed(1) +
      " " + V(0, 34)[0].toFixed(1) + " " + V(0, 34)[1].toFixed(1) +
      "Q" + V(-16, 34)[0].toFixed(1) + " " + V(-16, 34)[1].toFixed(1) +
      " " + V(-19, 17)[0].toFixed(1) + " " + V(-19, 17)[1].toFixed(1) + "Z" +
      roundPoly([V(-4, 18), V(0, 25), V(4, 18)], CR * 0.7)
    ][face % 3];

    var LW = (2.4 * s).toFixed(2);
    return '<svg width="' + w + '" height="' + (H + 10) + '" viewBox="0 0 ' + w + " " + (H + 10) +
      '" fill="none" focusable="false">' +
      '<ellipse cx="' + cx + '" cy="' + (cy + ry + 5).toFixed(1) + '" rx="' + (rx * .72).toFixed(1) +
      '" ry="' + (4.6 * s).toFixed(1) + '" fill="var(--sn-contact)"/>' +
      '<path d="' + stem + '" fill="var(--sn-stem)" stroke="var(--sn-line)" stroke-width="' + LW + '" stroke-linejoin="round"/>' +
      '<path d="' + body + '" fill="var(--sn-gourd)"/>' +
      '<path d="' + shade + '" fill="var(--sn-gourd-shade)"/>' +
      '<path d="' + body + '" fill="none" stroke="var(--sn-line)" stroke-width="' + LW + '" stroke-linejoin="round"/>' +
      '<g stroke="var(--sn-line)" stroke-width="' + (1.7 * s).toFixed(2) + '" fill="none" opacity=".78" ' + CAP + '>' +
      '<path d="' + ribs + '"/></g>' +
      '<g stroke="var(--sn-line)" stroke-width="' + (1.3 * s).toFixed(2) + '" fill="none" opacity=".42" ' + CAP + '>' +
      '<path d="' + marks + '"/></g>' +
      '<path d="' + F + '" fill="var(--sn-lit-hot)" transform="translate(0 ' + (1.6 * s).toFixed(1) + ')" opacity=".9"/>' +
      '<path d="' + F + '" fill="var(--sn-lit)" stroke="var(--sn-line)" stroke-width="' +
      (1.6 * s).toFixed(2) + '" stroke-linejoin="round"/></svg>';
  }

  /* ==========================================================================
     THE GHOST — a sheet with two eye holes and a mouth.

     The first version was Charlie Brown's costume with the too-many-eye-holes
     gag, eight scattered holes, which is the iconic image from the special. He
     asked for a normal ghost with two, so that is what this is: a draped sheet,
     a wavy hem, two eyes, one mouth, and one fold line.
     ========================================================================== */
  function ghost(w, mouth) {
    w = w || 100; mouth = mouth || 0;
    var H = Math.round(w * 1.30);
    /* A wavy hem, not the ragged cut of Charlie Brown's costume: he asked for a
       normal ghost with two eye holes, so the too-many-holes gag is out. */
    var body = "M50 5 C71 5 80 21 80 41 C80 58 84 76 88 96 " +
      "Q84 112 78 100 Q72 88 66 102 Q60 116 53 102 Q46 88 40 102 Q34 116 27 102 " +
      "Q21 89 15 100 Q10 111 13 95 C16 76 20 58 20 41 C20 21 29 5 50 5 Z";
    var M = ["M42 68 Q50 78 58 68", "M43 70 Q50 64 57 70"][mouth % 2];
    return '<svg width="' + w + '" height="' + H + '" viewBox="0 0 100 130" fill="none" focusable="false">' +
      '<path d="' + body + '" fill="var(--sn-sheet)" stroke="var(--sn-line)" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M68 34 C73 52 73 72 71 92" stroke="var(--sn-sheet-shade)" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="38" cy="45" rx="6" ry="8" fill="var(--sn-line)"/>' +
      '<ellipse cx="62" cy="45" rx="6" ry="8" fill="var(--sn-line)"/>' +
      '<path d="' + M + '" stroke="var(--sn-line)" stroke-width="3.4" fill="none" stroke-linecap="round"/></svg>';
  }

  /* ==========================================================================
     AUTUMN LEAVES — three species, hand-authored, with a petiole and veins.

     These replace the skeleton hand, which did not make sense on a card and did
     not read as a hand. Leaves are all over the special, they are seasonal
     without being spooky, and they are the right register for a peer-support
     organisation's intranet.
     ========================================================================== */
  var LEAVES = [
    { d: "M32 60 L31 42 C24 46 18 50 12 51 C15 45 17 41 17 38 C11 37 6 35 2 32 C7 29 10 26 11 23 " +
         "C7 20 5 17 3 13 C9 13 14 14 18 15 C17 10 17 6 17 2 C22 5 26 9 29 13 C30 8 31 4 32 0 " +
         "C33 4 34 8 35 13 C38 9 42 5 47 2 C47 6 47 10 46 15 C50 14 55 13 61 13 C59 17 57 20 53 23 " +
         "C54 26 57 29 62 32 C58 35 53 37 47 38 C47 41 49 45 52 51 C46 50 40 46 33 42 Z",
      v: "M32 60V14 M32 30 L16 20 M32 30 L48 20 M32 42 L18 36 M32 42 L46 36" },
    { d: "M32 62 L31 46 C22 50 14 48 9 42 C15 41 18 39 19 36 C10 34 4 28 3 20 C9 23 14 24 18 23 " +
         "C12 18 10 11 13 4 C18 10 23 13 27 13 C26 7 28 3 32 0 C36 3 38 7 37 13 C41 13 46 10 51 4 " +
         "C54 11 52 18 46 23 C50 24 55 23 61 20 C60 28 54 34 45 36 C46 39 49 41 55 42 C50 48 42 50 33 46 Z",
      v: "M32 60V14 M32 26 L18 20 M32 26 L46 20 M32 38 L20 34 M32 38 L44 34" },
    { d: "M32 64 L31 48 C18 46 8 36 6 22 C6 14 9 7 14 2 C20 6 27 8 32 8 C37 8 44 6 50 2 " +
         "C55 7 58 14 58 22 C56 36 46 46 33 48 Z",
      v: "M32 62V10 M32 20 L20 15 M32 20 L44 15 M32 30 L18 26 M32 30 L46 26 M32 40 L21 37 M32 40 L43 37" }
  ];
  function leaf(kind, w) {
    kind = (kind || 0) % 3; w = w || 58;
    var L = LEAVES[kind], H = Math.round(w * 68 / 64);
    return '<svg width="' + w + '" height="' + H + '" viewBox="0 0 64 68" fill="none" focusable="false">' +
      '<path d="M32 60 q3 6 -1 8" stroke="var(--sn-line)" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="' + L.d + '" fill="var(--sn-leaf-' + (kind + 1) + ')" stroke="var(--sn-line)" ' +
      'stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="' + L.v + '" stroke="var(--sn-leaf-' + (kind + 1) + '-vein)" stroke-width="1.5" ' +
      'fill="none" stroke-linecap="round" opacity=".85"/></svg>';
  }

  /* ==========================================================================
     THE BAT — a convex leading edge and a scalloped trailing edge.
     Those two, plus the free thumb-claw, are what separate a bat from a bird.
     A solid black shape needs no outline: in Peanuts, black things are just black.
     ========================================================================== */
  function bat(w) {
    w = w || 120;
    return '<svg width="' + w + '" height="' + Math.round(w * 46 / 120) + '" ' +
      'viewBox="0 0 120 46" fill="var(--sn-ink)" focusable="false">' +
      '<path d="M56 22 C38 10 16 8 2 15 Q13 25 20 34 Q26 25 34 36 Q41 27 48 35 Q52 28 56 31 Z"/>' +
      '<path d="M64 22 C82 10 104 8 118 15 Q107 25 100 34 Q94 25 86 36 Q79 27 72 35 Q68 28 64 31 Z"/>' +
      '<path d="M60 16 C65 16 68 21 68 27 C68 34 64 39 60 39 C56 39 52 34 52 27 C52 21 55 16 60 16 Z"/>' +
      '<path d="M56 16 L53 6 L59 11 Z M64 16 L67 6 L61 11 Z"/>' +
      '<path d="M8 14 L2 9 L4 16 Z M112 14 L118 9 L116 16 Z"/>' +
      '<circle cx="57.4" cy="24" r="1.5" fill="var(--sn-lit)"/>' +
      '<circle cx="62.6" cy="24" r="1.5" fill="var(--sn-lit)"/></svg>';
  }

  var HANGING_ONE =
    '<svg width="56" height="96" viewBox="0 0 56 96" fill="none" focusable="false">' +
    '<path d="M28 0V30" stroke="var(--sn-web)" stroke-width="1.1"/>' +
    '<path d="M22 30v7M34 30v7" stroke="var(--sn-ink)" stroke-width="2.6" ' + CAP + '/>' +
    '<path d="M28 34 C10 40 6 62 12 84 L18 72 L24 88 L28 76 L32 88 L38 72 L44 84 C50 62 46 40 28 34 Z" ' +
    'fill="var(--sn-ink)"/>' +
    '<path d="M23 84 L19 95 L27 89 Z M33 84 L37 95 L29 89 Z" fill="var(--sn-ink)"/>' +
    '<circle cx="25" cy="86" r="1.6" fill="var(--sn-lit)"/>' +
    '<circle cx="31" cy="86" r="1.6" fill="var(--sn-lit)"/></svg>';

  /* ==========================================================================
     THE SPIDER — small cephalothorax, larger tapered abdomen, eight legs of
     three segments fanning out and down, paired by stroke width.
     ========================================================================== */
  var SPIDER =
    '<svg width="72" height="112" viewBox="0 0 72 112" fill="none" focusable="false">' +
    '<path d="M36 0V56" stroke="var(--sn-web)" stroke-width="1.1"/>' +
    '<g stroke="var(--sn-ink)" fill="none" ' + CAP + '>' +
    '<path d="M27 64 C17 60 11 52 6 42 M45 64 C55 60 61 52 66 42" stroke-width="2.4"/>' +
    '<path d="M26 70 C14 68 6 70 1 76 M46 70 C58 68 66 70 71 76" stroke-width="2.2"/>' +
    '<path d="M26 76 C15 78 8 84 5 92 M46 76 C57 78 64 84 67 92" stroke-width="2"/>' +
    '<path d="M28 81 C20 87 16 95 16 104 M44 81 C52 87 56 95 56 104" stroke-width="1.8"/></g>' +
    '<path d="M36 66 C45 66 50 74 50 83 C50 93 44 100 36 100 C28 100 22 93 22 83 C22 74 27 66 36 66 Z" ' +
    'fill="var(--sn-ink)"/>' +
    '<circle cx="36" cy="61" r="7" fill="var(--sn-ink)"/>' +
    '<circle cx="33" cy="59" r="1.6" fill="var(--sn-lit)"/>' +
    '<circle cx="39" cy="59" r="1.6" fill="var(--sn-lit)"/></svg>';

  var TAIL =
    '<svg width="56" height="104" viewBox="0 0 56 104" fill="none" focusable="false">' +
    '<path d="M22 104V60 C22 34 34 24 43 28 C51 32 50 44 42 45" stroke="var(--sn-ink)" ' +
    'stroke-width="13" ' + CAP + '/>' +
    '<path d="M46 32 C50 36 49 43 43 45" stroke="var(--sn-tail-tip)" stroke-width="9.5" ' + CAP + '/></svg>';

  var CANDY =
    '<svg width="52" height="30" viewBox="0 0 52 30" fill="none" focusable="false">' +
    '<path d="M14 15 3 7v16z" fill="var(--sn-candy-wrap)" stroke="var(--sn-line)" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M38 15 49 7v16z" fill="var(--sn-candy-wrap)" stroke="var(--sn-line)" stroke-width="2" stroke-linejoin="round"/>' +
    '<rect x="12" y="4" width="28" height="22" rx="7" fill="var(--sn-candy)" stroke="var(--sn-line)" stroke-width="2"/>' +
    '<path d="M19 9v12M26 7.5v15M33 9v12" stroke="var(--sn-candy-stripe)" stroke-width="2.6" ' + CAP + '/></svg>';

  var EYES =
    '<svg width="72" height="30" viewBox="0 0 72 30" fill="none" focusable="false">' +
    '<g class="sn-eye-l"><path d="M3 15 Q15 1 27 15 Q15 29 3 15 Z" fill="var(--sn-lit)"/>' +
    '<path d="M15 7 L19 15 L15 23 L11 15 Z" fill="var(--sn-ink)"/></g>' +
    '<g class="sn-eye-r"><path d="M45 15 Q57 1 69 15 Q57 29 45 15 Z" fill="var(--sn-lit)"/>' +
    '<path d="M57 7 L61 15 L57 23 L53 15 Z" fill="var(--sn-ink)"/></g></svg>';

  var MOON =
    '<svg width="200" height="200" viewBox="0 0 200 200" fill="none" focusable="false">' +
    '<circle cx="100" cy="100" r="72" fill="var(--sn-moon-halo)"/>' +
    '<circle cx="100" cy="100" r="52" fill="var(--sn-moon)"/>' +
    '<g fill="var(--sn-moon-crater)" opacity=".8">' +
    '<circle cx="82" cy="84" r="10"/><circle cx="120" cy="96" r="6.6"/>' +
    '<circle cx="92" cy="121" r="8"/><circle cx="117" cy="72" r="4.2"/>' +
    '<circle cx="72" cy="112" r="3.6"/></g></svg>';

  function strand(w) {
    var a = (w * .16) | 0, b = (w * .34) | 0, c = (w * .58) | 0, d = (w * .79) | 0;
    return '<svg width="' + w + '" height="30" viewBox="0 0 ' + w + ' 30" fill="none" ' +
      'stroke="var(--sn-web)" stroke-width="1.1" ' + CAP + ' focusable="false">' +
      '<path d="M0 1h' + w + '" opacity=".5"/>' +
      '<path d="M' + a + ' 1v12M' + b + ' 1v21M' + c + ' 1v9M' + d + ' 1v16' +
      'M' + a + ' 13q' + ((b - a) / 2 | 0) + ' 11 ' + (b - a) + ' 9' +
      'M' + c + ' 10q' + ((d - c) / 2 | 0) + ' 10 ' + (d - c) + ' 6"/></svg>';
  }

  window.BSS_HALLOWEEN_ART = {
    web: web, lantern: lantern, ghost: ghost, leaf: leaf, bat: bat, strand: strand,
    HANGING_ONE: HANGING_ONE, TAIL: TAIL, CANDY: CANDY, EYES: EYES, SPIDER: SPIDER, MOON: MOON
  };
})();
