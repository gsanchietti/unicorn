/* art-mural.js - the pictures of the painted wall (js/scenes/paint.js): six line
 * drawings from the bedroom-wall mural, each a list of named parts (regions) she
 * colors with one finger, plus the paint pots and buttons.
 * Classic script: window.Mural. Needs window.Art (js/art.js) loaded first.
 *
 * The pictures are the mural's own motifs as line art: the moon with its ladder,
 * the mushroom house, the mouse in the hot-air balloon, the house by the river,
 * the fox with his balloons, Pagi and the bee. Unpainted, a picture is ink on the
 * cream wall. Faces, strings, rungs and the white dotted trims are fixed details
 * of the ink layer, so a face never disappears under a dark color.
 *
 * Nothing is ever read back from a canvas (file:// must work): every region is a
 * Path2D in picture space and a tap is tested with isPointInPath.
 *
 * Picture space: a 1000 x 1000 box, y down. A picture is drawn S CSS px across.
 *
 *   Mural.PICS     ['moon', 'mushroom', 'balloon', 'house', 'fox', 'pagi']
 *   Mural.COLORS   [{id, fill, deep}]: the 9 pots, ids 'roof', 'orange', 'moon',
 *                  'leaf', 'river', 'cloud', 'mushroom', 'plum' (Art.PAL) and
 *                  'wood' (#b9772a); deep is the pencil grain's color.
 *   Mural.RAINBOW  ['roof', 'orange', 'moon', 'leaf', 'river', 'plum']: the colors
 *                  the rainbow pot gives, one step per region painted.
 *   Mural.regions(pic) -> [{id, path, at: [x, y], box: {x, y, w, h}}]
 *                  (plus union and details, private to this file)
 *                  in paint order (later ones lie on top). path: a Path2D in
 *                  picture space (it may have several subpaths: all the windows
 *                  are one region). at: a point well inside the visible part of
 *                  the region (the 8 points 35 units around it hit it too): the
 *                  tests and the tap hint use it. box: the path's bounds.
 *                  6 to 12 regions per picture, unique ids. At least one corner
 *                  of the box stays more than 90 units from every region.
 *   Mural.hit(pic, x, y, loose) -> id | null
 *                  in picture space: the topmost region whose path contains the
 *                  point. If none and loose: probe 8 points on rings of radius 30,
 *                  60 and 90; on the first ring with a hit, the region with the
 *                  most hits (ties: the topmost). isPointInPath on one private
 *                  1 x 1 canvas.
 *   Mural.build(S, DPR)
 *                  (re)builds for a picture drawn S CSS px across: drops the ink
 *                  layers, the grain sheets and the pot sprites. A no-op at the
 *                  cached S and DPR.
 *   Mural.ink(pic) -> {c, w, h}
 *                  the ink outlines and the fixed details (eyes, ladder rungs,
 *                  strings, dotted trims) at S (w = h = S CSS px, at DPR),
 *                  transparent elsewhere. Built on first use, cached per picture.
 *   Mural.paint(g, pic, colors, x, y, size)
 *                  draws the wall-cream paper and every colored region into g,
 *                  the picture's top left at (x, y), size px across (any size).
 *                  colors: {regionId: colorId}; a missing or unknown color leaves
 *                  the region unpainted: it is the wall again, also where it lies
 *                  on a painted region. For each region: save, translate/scale,
 *                  clip(path), fill its box with the flat color, then the color's
 *                  grain sheet (or the paper), restore. Call it only when a color
 *                  changes or a thumbnail is made, never per frame.
 *   Mural.thumb(pic, colors, size) -> canvas
 *                  paper, fills and ink, size CSS px across at DPR (.lw = .lh =
 *                  size). The scene caches the six and remakes one only when
 *                  that picture changed.
 *   Mural.pot(id) -> {c, w, h}
 *                  a button's sprite, centered, about 0.28 S across (the scene
 *                  scales it to the button): 'color:<id>' (a paint pot brimming
 *                  with that color), 'rainbow', 'sponge', 'back' (a small frame
 *                  with a picture), 'clean' (a bucket of water).
 *
 * Grain: one sheet per color, S x S CSS px at DPR, covering the whole picture
 * (flat color, then Art.pencil in the deep color), made on first use. A region
 * draws the part of the sheet under its box, clipped to its path, so the grain
 * never shows a seam. The paper is a sheet too.
 */
(function () {
  'use strict';

  var Art = window.Art, PAL = Art.PAL;
  var TAU = Math.PI * 2;

  var PICS = ['moon', 'mushroom', 'balloon', 'house', 'fox', 'pagi'];
  var COLORS = [
    { id: 'roof', fill: PAL.roof, deep: '#9c2a40' },
    { id: 'orange', fill: PAL.orange, deep: '#c25e1c' },
    { id: 'moon', fill: PAL.moon, deep: '#d9b84a' },
    { id: 'leaf', fill: PAL.leaf, deep: PAL.leafDeep },
    { id: 'river', fill: PAL.river, deep: PAL.riverDeep },
    { id: 'cloud', fill: PAL.cloud, deep: PAL.cloudDeep },
    { id: 'mushroom', fill: PAL.mushroom, deep: PAL.mushroomDeep },
    { id: 'plum', fill: PAL.plum, deep: '#5f2a5c' },
    { id: 'wood', fill: '#b9772a', deep: '#7a4a1c' }
  ];
  var RAINBOW = ['roof', 'orange', 'moon', 'leaf', 'river', 'plum'];
  var COLOR = {};
  COLORS.forEach(function (c) { COLOR[c.id] = c; });

  // ------------------------------------------------------------- shape makers
  // A shape is a function sh(p) that adds ONE closed subpath to p: a Path2D, a
  // canvas context, or the bounds recorder below. Every shape runs clockwise on
  // screen, so the overlapping subpaths of a union region never cut a hole.
  function Rec() { this.b = [Infinity, Infinity, -Infinity, -Infinity]; }
  Rec.prototype = {
    pt: function (x, y) {
      var b = this.b;
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    },
    moveTo: function (x, y) { this.pt(x, y); },
    lineTo: function (x, y) { this.pt(x, y); },
    quadraticCurveTo: function (a, b, x, y) { this.pt(a, b); this.pt(x, y); },
    bezierCurveTo: function (a, b, c, d, x, y) { this.pt(a, b); this.pt(c, d); this.pt(x, y); },
    arcTo: function (a, b, x, y) { this.pt(a, b); this.pt(x, y); },
    arc: function (x, y, r) { this.pt(x - r, y - r); this.pt(x + r, y + r); },
    ellipse: function (x, y, rx, ry, rot) {
      var c = Math.cos(rot || 0), s = Math.sin(rot || 0);
      var ex = Math.sqrt(rx * rx * c * c + ry * ry * s * s), ey = Math.sqrt(rx * rx * s * s + ry * ry * c * c);
      this.pt(x - ex, y - ey); this.pt(x + ex, y + ey);
    },
    closePath: function () {}
  };
  // clockwise on screen (y down): the shoelace sum is positive
  function cw(pts) {
    var a = 0, n = pts.length, i;
    for (i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
    return a < 0 ? pts.slice().reverse() : pts;
  }
  function circ(x, y, r) { return function (p) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); p.closePath(); }; }
  function ell(x, y, rx, ry, rot) {
    rot = rot || 0;
    return function (p) { p.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); p.ellipse(x, y, rx, ry, rot, 0, TAU); p.closePath(); };
  }
  // a smooth closed curve through the points
  function blob(pts) {
    pts = cw(pts);
    var n = pts.length;
    return function (p) {
      p.moveTo(pts[0][0], pts[0][1]);
      for (var i = 0; i < n; i++) {
        var a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
        p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
      }
      p.closePath();
    };
  }
  // a cloud: a round bump outward between each two points (clockwise). A point's
  // third value is the bump of the stretch that starts there (default k).
  function puff(pts, k) {
    k = k === undefined ? 0.5 : k;
    var n = pts.length;
    return function (p) {
      p.moveTo(pts[0][0], pts[0][1]);
      for (var i = 0; i < n; i++) {
        var a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
        var kk = a[2] === undefined ? k : a[2], s = kk > 0.2 ? 0.12 : 0;
        p.bezierCurveTo(a[0] + dy * kk - dx * s, a[1] - dx * kk - dy * s, b[0] + dy * kk + dx * s, b[1] - dx * kk + dy * s, b[0], b[1]);
      }
      p.closePath();
    };
  }
  // points along a smooth open curve: [x, y, nx, ny] (the normal points left of the way)
  function spline(pts, m) {
    var out = [], n = pts.length, i, j;
    m = m || 10;
    function at(i, t) {
      var a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)], t2 = t * t, t3 = t2 * t;
      function f(k) {
        return 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
      }
      return [f(0), f(1)];
    }
    for (i = 0; i < n - 1; i++) for (j = 0; j < m; j++) out.push(at(i, j / m));
    out.push(pts[n - 1].slice(0, 2));
    for (i = 0; i < out.length; i++) {
      var p0 = out[Math.max(0, i - 1)], p1 = out[Math.min(out.length - 1, i + 1)];
      var dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1;
      out[i][2] = dy / l; out[i][3] = -dx / l;
    }
    return out;
  }
  // a fat band along a sampled curve, hw to each side (hw1 at its end)
  function band(s, hw, hw1) {
    var L = [], Rr = [], n = s.length, i;
    hw1 = hw1 === undefined ? hw : hw1;
    for (i = 0; i < n; i++) {
      var h = hw + (hw1 - hw) * i / (n - 1);
      L.push([s[i][0] + s[i][2] * h, s[i][1] + s[i][3] * h]);
      Rr.unshift([s[i][0] - s[i][2] * h, s[i][1] - s[i][3] * h]);
    }
    var pts = cw(L.concat(Rr));
    return function (p) {
      p.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
      p.closePath();
    };
  }
  // a chubby star with rounded points
  function star(x, y, R, r, rot) {
    var pts = [], i;
    rot = rot === undefined ? -Math.PI / 2 : rot;
    for (i = 0; i < 10; i++) {
      var a = rot + i * Math.PI / 5, q = i % 2 ? r : R;
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
    }
    return function (p) {
      var l = pts[9], f = pts[0];
      p.moveTo((l[0] + f[0]) / 2, (l[1] + f[1]) / 2);
      for (var i = 0; i < 10; i++) {
        var v = pts[i], nx = pts[(i + 1) % 10];
        p.arcTo(v[0], v[1], (v[0] + nx[0]) / 2, (v[1] + nx[1]) / 2, i % 2 ? R * 0.04 : R * 0.13);
      }
      p.closePath();
    };
  }
  // a door or window with a round top: the box (x, y, w, h)
  function arch(x, y, w, h) {
    return function (p) {
      p.moveTo(x, y + h); p.lineTo(x, y + w / 2);
      p.arc(x + w / 2, y + w / 2, w / 2, Math.PI, TAU);
      p.lineTo(x + w, y + h); p.closePath();
    };
  }
  // the circle (x, y, R) minus the circle (ox, oy, r): a crescent
  function cres(X, Y, R, OX, OY, rr) {
    function sweeps(a, b, c) {
      var d = ((b - a) % TAU + TAU) % TAU, e = ((c - a) % TAU + TAU) % TAU;
      return e < d;
    }
    return function (p) {
      var dx = OX - X, dy = OY - Y, d = Math.hypot(dx, dy);
      var a = (d * d + R * R - rr * rr) / (2 * d), hgt = Math.sqrt(Math.max(0, R * R - a * a));
      var mx = X + dx * a / d, my = Y + dy * a / d;
      var p1 = [mx + dy * hgt / d, my - dx * hgt / d], p2 = [mx - dy * hgt / d, my + dx * hgt / d];
      var a1 = Math.atan2(p1[1] - Y, p1[0] - X), a2 = Math.atan2(p2[1] - Y, p2[0] - X);
      var b1 = Math.atan2(p1[1] - OY, p1[0] - OX), b2 = Math.atan2(p2[1] - OY, p2[0] - OX);
      var far = Math.atan2(Y - OY, X - OX);
      p.moveTo(p1[0], p1[1]);
      p.arc(X, Y, R, a1, a2, !sweeps(a1, a2, far));
      p.arc(OX, OY, rr, b2, b1, !sweeps(b2, b1, far));
      p.closePath();
    };
  }
  // 'M x,y L x,y Q a,b x,y C a,b c,d x,y Z' with absolute numbers
  function run(p, d) {
    var t = d.match(/[MLQCZ]|-?[\d.]+/g), i = 0;
    function n() { return +t[i++]; }
    while (i < t.length) {
      var c = t[i++];
      if (c === 'M') p.moveTo(n(), n());
      else if (c === 'L') p.lineTo(n(), n());
      else if (c === 'Q') p.quadraticCurveTo(n(), n(), n(), n());
      else if (c === 'C') p.bezierCurveTo(n(), n(), n(), n(), n(), n());
      else if (c === 'Z') p.closePath();
    }
  }
  function svg(d) { return function (p) { run(p, d); p.closePath(); }; }

  // ------------------------------------------------------------- ink helpers
  // Fixed details, drawn in picture space on the ink layer. w: the outline's width.
  var WHITE = '#fffdf6';
  function line(g, w, d) {                 // d: a path string, or a function that adds to the path
    Art.ink(g, w);
    g.beginPath();
    if (typeof d === 'string') run(g, d); else d(g);
    g.stroke();
  }
  function shape(g, w, sh, fill) {         // a small filled, inked shape
    g.beginPath(); sh(g);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { Art.ink(g, w); g.stroke(); }
  }
  function dotAt(g, x, y, r, fill) { g.fillStyle = fill || PAL.ink; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  // a white eye with a dark pupil at (dx, dy) from its middle
  function eye(g, w, x, y, rx, ry, dx, dy, pr) {
    shape(g, w * 0.75, ell(x, y, rx, ry), '#ffffff');
    dotAt(g, x + dx, y + dy, pr);
    dotAt(g, x + dx - pr * 0.3, y + dy - pr * 0.35, pr * 0.32, '#ffffff');
  }
  // a dark button eye with a glint
  function bead(g, x, y, r) {
    g.fillStyle = PAL.ink; g.beginPath(); g.ellipse(x, y, r, r * 1.15, 0, 0, TAU); g.fill();
    dotAt(g, x - r * 0.3, y - r * 0.4, r * 0.36, '#ffffff');
  }
  function blush(g, x, y, r) {
    g.fillStyle = 'rgba(234,110,135,0.5)'; g.beginPath(); g.ellipse(x, y, r, r * 0.65, 0, 0, TAU); g.fill();
  }
  // the mural's white dotted trim along a path
  function trim(g, w, d) {
    g.save();
    g.strokeStyle = WHITE; g.lineWidth = w * 1.05; g.lineCap = 'round';
    g.setLineDash([0.01, w * 2.7]);
    g.beginPath();
    if (typeof d === 'string') run(g, d); else d(g);
    g.stroke();
    g.restore();
  }
  // short curls inside a cloud or a tree crown: [x, y, r, from, to]
  function curls(g, w, list) {
    line(g, w * 0.62, function (g) {
      list.forEach(function (c) {
        g.moveTo(c[0] + Math.cos(c[3]) * c[2], c[1] + Math.sin(c[3]) * c[2]);
        g.arc(c[0], c[1], c[2], c[3], c[4]);
      });
    });
  }
  function smile(g, w, x, y, r, a0, a1) {
    line(g, w, function (g) { g.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r); g.arc(x, y, r, a0, a1, a0 > a1); });
  }
  // a balloon's knot and the highlight on its skin
  function knot(g, w, x, y) {
    shape(g, w * 0.7, svg('M ' + (x - 3) + ',' + (y - 4) + ' L ' + (x + 12) + ',' + (y + 13) + ' L ' + (x - 13) + ',' + (y + 12)), WHITE);
  }
  function shine(g, w, x, y, r) {
    line(g, w * 0.6, function (g) { g.moveTo(x + Math.cos(3.5) * r, y + Math.sin(3.5) * r); g.arc(x, y, r, 3.5, 4.3); });
  }

  // ------------------------------------------------------------ the pictures
  // A picture: { under(g, w), regs: [[id, [atX, atY], [shapes], ink(g, w), union]], over(g, w) }.
  // The ink layer is built region by region, in paint order: a region wipes the
  // lines below it, then its outline and its own details go on. `under` (strings)
  // is drawn first and so runs behind everything; `over` (faces) is drawn last.
  // A union region (several overlapping shapes) gets only its outer outline.
  var LAD = spline([[532, 468], [494, 560], [480, 660], [452, 805]], 8);
  var TAILP = spline([[712, 765], [772, 748], [798, 668], [780, 585]], 6);

  var PIC = {
    // The moon with its ladder, the clouds and the stars.
    moon: {
      under: function (g, w) {
        line(g, w * 0.55, 'M 108,700 Q 120,760 165,812 M 204,726 Q 200,770 165,812');
      },
      regs: [
        ['cloudTop', [650, 285], [puff([[440, 292], [520, 232], [640, 215], [760, 240], [860, 275], [932, 310], [860, 346, 0.3], [740, 352, 0.3], [610, 354, 0.3], [500, 346, 0.3]])],
          function (g, w) { curls(g, w, [[585, 290, 42, 3.6, 5.2], [705, 300, 40, 3.7, 5.3], [815, 318, 30, 3.8, 5.3]]); }],
        ['crescent', [166, 365], [cres(330, 330, 270, 470, 300, 210)], function (g, w) {
          smile(g, w * 0.8, 200, 300, 24, 0.35, Math.PI - 0.35);       // a sleeping eye
          line(g, w * 0.5, 'M 178,312 L 168,322 M 190,322 L 184,335 M 204,326 L 204,340');
          smile(g, w * 0.8, 222, 372, 40, 0.5, 2.2);
          blush(g, 168, 392, 26);
        }],
        ['ladder', LAD[12].slice(0, 2), [band(LAD, 54)], function (g, w) {
          line(g, w * 0.9, function (g) {
            for (var i = 3; i < LAD.length - 2; i += 4) {
              var s = LAD[i];
              g.moveTo(s[0] + s[2] * 54, s[1] + s[3] * 54); g.lineTo(s[0] - s[2] * 54, s[1] - s[3] * 54);
            }
          });
        }],
        ['stars', [722, 116], [star(722, 116, 76, 43, -1.4), star(652, 462, 54, 30, -1.75), star(345, 702, 58, 32, -1.3)]],
        ['starBig', [856, 528], [star(856, 528, 104, 58, -1.5)], function (g, w) {
          bead(g, 834, 520, 9); bead(g, 878, 520, 9);
          smile(g, w * 0.7, 856, 536, 22, 0.5, Math.PI - 0.5);
        }],
        ['balloons', [105, 640], [ell(105, 640, 52, 62, -0.15), ell(207, 668, 49, 59, 0.15)], function (g, w) {
          knot(g, w, 110, 702); knot(g, w, 204, 728);
          shine(g, w, 105, 640, 36); shine(g, w, 207, 668, 34);
        }],
        ['cloudLeft', [165, 872], [puff([[42, 885], [78, 818], [165, 792], [252, 818], [300, 885], [240, 936, 0.3], [130, 946, 0.3], [60, 928, 0.3]])],
          function (g, w) { curls(g, w, [[130, 868, 36, 3.6, 5.2], [222, 880, 30, 3.8, 5.3]]); }],
        ['cloudBig', [655, 862], [puff([[345, 872], [395, 792], [500, 752], [620, 768], [722, 738], [842, 762], [932, 812], [956, 882], [880, 936, 0.3], [760, 950, 0.3], [620, 956, 0.3], [480, 950, 0.3], [390, 930, 0.3]])],
          function (g, w) { curls(g, w, [[470, 850, 52, 3.6, 5.2], [600, 846, 44, 3.7, 5.3], [760, 838, 56, 3.6, 5.2], [880, 872, 34, 3.8, 5.4]]); }]
      ]
    },

    // The mushroom house with its little neighbor and the bell flower.
    mushroom: {
      regs: [
        ['path', [520, 958], [svg('M -20,900 Q 250,852 500,882 Q 800,912 1020,862 L 1020,1020 L -20,1020')], function (g, w) {
          line(g, w * 0.6, 'M 60,950 C 160,915 300,925 330,960 C 345,985 290,995 280,972 M 700,950 C 780,925 900,930 950,958 M 600,985 Q 680,965 770,985');
        }],
        ['leaves', [118, 848], [ell(118, 848, 74, 46, -0.5), ell(246, 876, 58, 36, 0.35), svg('M 418,112 C 425,36 575,36 582,112 Q 500,92 418,112')], function (g, w) {
          line(g, w * 0.6, 'M 72,878 Q 120,850 160,812 M 205,862 Q 250,878 288,892 M 500,48 Q 508,20 532,14');
        }],
        ['stem', [388, 815], [svg('M 420,520 C 425,650 325,700 330,810 C 332,880 380,906 440,906 L 560,906 C 620,906 668,880 670,810 C 675,700 575,650 580,520')], function (g, w) {
          line(g, w * 0.55, 'M 452,560 Q 448,600 432,640 M 548,560 Q 552,600 568,640 M 612,760 Q 640,800 630,850');
          line(g, w * 0.5, 'M 350,905 L 345,888 M 366,908 L 368,886 M 640,908 L 646,888 M 660,905 L 668,890');
        }],
        ['gills', [500, 522], [ell(500, 450, 330, 127)], function (g, w) {
          line(g, w * 0.55, 'M 500,480 L 500,574 M 440,484 Q 425,530 415,568 M 560,484 Q 575,530 585,568 M 370,486 Q 340,520 318,552 M 630,486 Q 660,520 682,552 M 300,482 Q 262,505 232,528 M 700,482 Q 738,505 768,528');
          trim(g, w, 'M 196,505 Q 500,620 804,505');
        }],
        ['cap', [500, 250], [svg('M 85,440 C 38,430 48,368 105,372 C 120,180 320,95 500,95 C 680,95 880,180 895,372 C 952,368 962,430 915,440 Q 800,500 700,456 Q 600,500 500,460 Q 400,500 300,456 Q 200,500 85,440')], function (g, w) {
          var pl = 'M 500,100 L 500,455 M 420,106 C 350,200 310,330 300,450 M 580,106 C 650,200 690,330 700,450 M 345,128 C 230,210 150,320 118,385 M 655,128 C 770,210 850,320 882,385';
          line(g, w * 0.55, pl);
          g.save(); g.translate(13, 4); trim(g, w, pl); g.restore();
          trim(g, w, 'M 100,425 Q 200,478 300,438 Q 400,480 500,442 Q 600,480 700,438 Q 800,478 900,425');
          line(g, w * 0.6, 'M 92,408 C 78,402 80,388 96,392 M 908,408 C 922,402 920,388 904,392');
        }],
        ['door', [500, 828], [arch(445, 738, 110, 168)], function (g, w) {
          line(g, w * 0.55, 'M 500,740 L 500,904');
          dotAt(g, 520, 838, 8); dotAt(g, 480, 838, 8);
        }],
        ['windows', [500, 640], [circ(500, 640, 46), circ(810, 772, 27)], function (g, w) {
          line(g, w * 0.55, 'M 500,596 L 500,684 M 456,640 L 544,640 M 810,746 L 810,798 M 784,772 L 836,772');
        }],
        ['littleStem', [810, 854], [svg('M 765,725 C 760,790 745,850 750,880 Q 752,906 780,906 L 842,906 Q 868,906 870,880 C 875,850 860,790 855,725')]],
        ['littleCap', [810, 648], [svg('M 690,725 C 658,715 666,668 700,668 C 705,590 760,546 810,546 C 860,546 915,590 920,668 C 954,668 962,715 930,725 Q 870,752 810,728 Q 750,752 690,725')], function (g, w) {
          var pl = 'M 810,550 L 810,724 M 772,560 C 745,610 735,670 738,722 M 848,560 C 875,610 885,670 882,722';
          line(g, w * 0.55, pl);
          g.save(); g.translate(11, 4); trim(g, w, pl); g.restore();
          trim(g, w, 'M 705,708 Q 760,732 810,712 Q 860,732 915,708');
        }],
        ['bell', [226, 645], [svg('M 215,555 C 262,560 282,610 292,690 Q 302,716 275,712 Q 250,736 228,712 Q 205,736 180,712 Q 152,720 160,690 C 164,610 170,560 215,555')], function (g, w) {
          line(g, w * 0.55, 'M 226,562 L 228,708 M 250,572 Q 268,640 274,708 M 196,572 Q 184,640 182,708');
          trim(g, w, 'M 172,694 Q 228,716 282,694');
          // the curled stalk it hangs from
          line(g, w * 0.9, 'M 215,553 C 212,500 170,470 150,500 C 138,520 160,538 172,522');
          shape(g, w * 0.6, svg('M 190,560 Q 215,530 240,560 Q 215,572 190,560'), WHITE);
        }]
      ]
    },

    // The mouse in the hot-air balloon.
    balloon: {
      under: function (g, w) {
        line(g, w * 0.5, 'M 432,405 L 452,800 M 505,428 L 505,800 M 585,428 L 590,800 M 652,402 L 640,800');
        line(g, w * 0.55, 'M 452,870 C 380,880 360,820 400,800 C 425,790 430,820 412,826');       // his tail
      },
      regs: [
        ['sun', [165, 170], [circ(165, 170, 90)], function (g, w) {
          line(g, w * 0.8, function (g) {
            for (var i = 0; i < 12; i++) {
              var a = i * TAU / 12 + 0.15, r0 = 112, r1 = i % 2 ? 136 : 150;
              g.moveTo(165 + Math.cos(a) * r0, 170 + Math.sin(a) * r0); g.lineTo(165 + Math.cos(a) * r1, 170 + Math.sin(a) * r1);
            }
          });
          bead(g, 138, 158, 10); bead(g, 192, 158, 10);
          smile(g, w * 0.75, 165, 172, 34, 0.45, Math.PI - 0.45);
          blush(g, 112, 186, 15); blush(g, 218, 186, 15);
        }],
        ['cloud', [195, 842], [puff([[60, 852], [100, 782], [190, 752], [290, 782], [345, 852], [280, 906, 0.3], [170, 916, 0.3], [90, 900, 0.3]]),
          puff([[790, 590], [825, 530], [890, 520], [948, 562], [925, 612, 0.3], [845, 618, 0.3]])],
          function (g, w) { curls(g, w, [[150, 838, 38, 3.6, 5.2], [255, 850, 32, 3.8, 5.3], [868, 578, 26, 3.7, 5.3]]); }],
        ['envelope', [440, 180], [blob([[540, 28], [685, 76], [742, 218], [695, 358], [540, 432], [385, 358], [338, 218], [395, 76]])], function (g, w) {
          line(g, w * 0.6, 'M 702,310 C 700,356 670,392 630,406');
        }],
        ['patch', [613, 285], [svg('M 530,235 Q 610,220 695,228 Q 688,285 698,335 Q 610,346 535,341 Q 541,285 530,235')], function (g, w) {
          line(g, w * 0.7, 'M 552,216 L 556,256 M 574,214 L 577,254 M 676,318 L 680,358 M 654,322 L 657,362 M 512,270 L 552,266 M 512,292 L 553,288 M 678,262 L 716,258 M 680,284 L 718,281');
        }],
        ['basket', [545, 892], [svg('M 445,802 C 440,776 645,776 645,802 C 652,842 692,900 652,950 Q 545,980 440,950 C 398,900 438,842 445,802')], function (g, w) {
          line(g, w * 0.5, 'M 432,862 Q 545,888 660,862 M 426,905 Q 545,934 666,905 M 480,828 Q 468,900 482,962 M 530,832 Q 524,900 532,970 M 580,832 Q 590,900 584,968 M 624,826 Q 640,900 628,958');
        }],
        ['ears', [410, 540], [ell(425, 552, 70, 76, -0.3), ell(606, 520, 40, 44, 0.3)], function (g, w) {
          line(g, w * 0.55, function (g) { g.moveTo(455, 590); g.ellipse(425, 556, 43, 50, -0.3, 0.9, 5.2); });
        }],
        ['mouse', [552, 650], [blob([[478, 625], [508, 565], [580, 548], [645, 585], [724, 632], [655, 678], [604, 712], [602, 800], [488, 800], [466, 690]])]],
        ['scarf', [545, 760], [svg('M 618,695 L 634,776 Q 545,832 470,794 C 420,786 365,814 315,792 L 328,712 C 370,738 420,705 462,702 Q 540,735 618,695')], function (g, w) {
          line(g, w * 0.5, 'M 372,728 L 364,800 M 420,714 L 416,790 M 500,722 L 502,806 M 574,716 L 582,800');
        }]
      ],
      over: function (g, w) {
        eye(g, w, 588, 588, 30, 34, 9, -3, 12);
        eye(g, w, 640, 596, 27, 31, 8, -3, 11);
        shape(g, w * 0.7, circ(724, 632, 15), PAL.mushroom);
        line(g, w * 0.7, 'M 706,654 C 690,676 655,684 632,668');
        blush(g, 606, 668, 16);
      }
    },

    // The house by the river, with its tower and the tree.
    house: {
      regs: [
        ['grass', [245, 843], [svg('M -20,790 Q 250,755 500,775 Q 800,800 1020,765 L 1020,1020 L -20,1020')], function (g, w) {
          line(g, w * 0.5, 'M 300,820 L 296,798 M 312,822 L 318,800 M 640,850 L 636,828 M 652,852 L 660,832 M 940,830 L 936,810 M 952,832 L 958,812 M 60,850 L 56,830 M 72,852 L 78,832');
        }],
        ['river', [560, 962], [svg('M -20,905 Q 200,880 420,905 Q 700,935 1020,895 L 1020,1020 L -20,1020')], function (g, w) {
          line(g, w * 0.55, 'M 90,945 Q 120,930 150,945 Q 180,960 210,945 M 340,972 Q 370,957 400,972 Q 430,987 460,972 M 700,958 Q 730,943 760,958 Q 790,973 820,958');
        }],
        ['trunk', [853, 690], [svg('M 800,500 C 815,600 805,720 780,806 L 930,806 C 905,720 898,600 912,500')], function (g, w) {
          line(g, w * 0.5, 'M 840,600 Q 850,680 835,760 M 880,620 Q 885,700 895,770');
        }],
        ['crown', [855, 410], [puff([[750, 470], [760, 385], [815, 315], [895, 300], [950, 355], [962, 445], [910, 515, 0.35], [815, 522, 0.35]])],
          function (g, w) { curls(g, w, [[810, 400, 40, 3.6, 5.2], [900, 380, 36, 3.9, 5.5], [870, 470, 34, 3.6, 5.2]]); }],
        ['bush', [130, 752], [puff([[35, 792], [55, 722], [125, 692], [200, 722], [226, 792], [130, 800, 0.04]])],
          function (g, w) { curls(g, w, [[95, 760, 30, 3.6, 5.2], [165, 762, 28, 3.8, 5.4]]); }],
        ['tower', [680, 640], [svg('M 612,350 C 606,500 606,650 608,802 L 752,802 C 754,650 754,500 748,350')], function (g, w) {
          line(g, w * 0.5, 'M 630,560 L 660,560 M 700,600 L 734,600 M 628,700 L 656,700 M 696,744 L 732,744');
        }],
        ['towerRoof', [680, 298], [svg('M 658,178 Q 680,140 702,178 C 730,240 765,312 790,352 Q 806,376 778,370 Q 680,348 582,370 Q 554,376 570,352 C 595,312 630,240 658,178')], function (g, w) {
          trim(g, w, 'M 588,352 Q 680,328 772,352');
          line(g, w * 0.7, 'M 680,156 L 680,112');
          shape(g, w * 0.6, circ(680, 100, 14), WHITE);
        }],
        ['wall', [322, 705], [svg('M 262,450 C 255,600 262,700 270,800 Q 430,812 592,800 C 600,700 606,600 598,450')], function (g, w) {
          line(g, w * 0.5, 'M 290,640 L 326,640 M 300,760 L 340,760 M 520,640 L 560,640 M 506,740 L 548,740 M 372,806 L 362,826 L 490,826 L 480,806');
        }],
        ['roof', [425, 370], [svg('M 400,236 Q 425,200 450,236 C 510,315 590,405 646,450 Q 670,474 638,470 Q 430,432 218,470 Q 184,474 206,450 C 262,405 340,315 400,236')], function (g, w) {
          trim(g, w, 'M 222,452 Q 430,412 632,450');
          line(g, w * 0.5, 'M 390,290 Q 425,310 460,290 M 345,350 Q 385,372 425,352 Q 465,372 505,350');
        }],
        ['door', [425, 735], [arch(372, 655, 106, 150)], function (g, w) {
          line(g, w * 0.5, 'M 425,658 L 425,804');
          dotAt(g, 443, 738, 8);
        }],
        ['windows', [425, 545], [circ(425, 545, 48), arch(292, 520, 58, 78), arch(505, 520, 58, 78), circ(690, 437, 32)], function (g, w) {
          line(g, w * 0.5, 'M 425,499 L 425,591 M 379,545 L 471,545 M 321,522 L 321,596 M 292,562 L 350,562 M 534,522 L 534,596 M 505,562 L 563,562 M 690,407 L 690,467 M 660,437 L 720,437');
        }]
      ]
    },

    // The fox on his cloud, with three balloons.
    fox: {
      under: function (g, w) {
        line(g, w * 0.5, 'M 232,282 Q 330,350 462,430 M 480,246 L 472,430 M 728,282 Q 620,350 482,430');
      },
      regs: [
        ['cloud', [480, 920], [puff([[175, 905], [215, 845], [320, 822], [440, 836], [560, 830], [680, 822], [770, 850], [800, 910], [730, 955, 0.3], [600, 966, 0.3], [470, 968, 0.3], [340, 962, 0.3], [225, 950, 0.3]])],
          function (g, w) { curls(g, w, [[270, 900, 40, 3.6, 5.2], [700, 900, 44, 3.7, 5.3], [590, 925, 30, 3.8, 5.3]]); }],
        ['balloonA', [225, 165], [ell(225, 165, 90, 107, -0.12)], function (g, w) { knot(g, w, 234, 272); shine(g, w, 225, 165, 66); }],
        ['balloonB', [480, 128], [ell(480, 128, 94, 110, 0)], function (g, w) { knot(g, w, 480, 238); shine(g, w, 480, 128, 70); }],
        ['balloonC', [735, 165], [ell(735, 165, 90, 107, 0.12)], function (g, w) { knot(g, w, 726, 272); shine(g, w, 735, 165, 66); }],
        ['tail', [765, 680], [blob([[540, 810], [640, 832], [752, 792], [828, 690], [832, 590], [776, 520], [706, 556], [702, 640], [650, 700], [560, 722]])], function (g, w) {
          line(g, w * 0.6, 'M 704,600 Q 730,628 752,596 Q 776,630 800,600 Q 815,618 830,606');
        }],
        ['ears', [352, 335], [blob([[285, 415], [298, 310], [345, 262], [402, 300], [430, 400]]), blob([[510, 400], [538, 300], [595, 262], [642, 310], [655, 415]])], function (g, w) {
          line(g, w * 0.5, 'M 322,372 Q 330,320 348,300 Q 372,322 384,362 M 556,362 Q 568,322 592,300 Q 610,320 618,372');
        }],
        ['body', [470, 452], [
          blob([[470, 385], [570, 405], [640, 470], [662, 542], [590, 590], [470, 615], [350, 590], [278, 542], [300, 470], [370, 405]]),
          ell(470, 725, 114, 134), ell(402, 852, 50, 30), ell(538, 852, 50, 30), ell(370, 700, 34, 64, 0.35), ell(570, 700, 34, 64, -0.35)
        ], function (g, w) {
          line(g, w * 0.6, 'M 394,660 Q 404,712 386,752 M 546,660 Q 536,712 554,752 M 402,838 L 402,860 M 386,842 L 384,862 M 538,838 L 538,860 M 554,842 L 556,862');
        }, true],
        ['chest', [455, 762], [ell(470, 745, 66, 90)]],
        ['scarf', [470, 626], [ell(470, 626, 114, 45), svg('M 540,640 C 582,650 604,700 594,764 L 536,768 C 546,712 530,672 500,656')], function (g, w) {
          line(g, w * 0.5, 'M 400,600 L 396,654 M 470,584 L 470,668 M 540,600 L 544,650 M 548,740 L 590,736');
        }, true]
      ],
      over: function (g, w) {
        bead(g, 412, 498, 17); bead(g, 528, 498, 17);
        shape(g, 0, ell(470, 542, 20, 15), PAL.ink);
        dotAt(g, 464, 537, 5, '#ffffff');
        line(g, w * 0.7, 'M 432,562 Q 452,584 470,560 Q 488,584 508,562');
        blush(g, 348, 540, 22); blush(g, 592, 540, 22);
        line(g, w * 0.5, 'M 300,560 L 278,572 M 304,578 L 286,594 M 640,560 L 662,572 M 636,578 L 654,594');
      }
    },

    // Pagi and the bee.
    pagi: {
      under: function (g, w) {
        // the bee's way through the air, and the flower's stalk
        g.save(); g.setLineDash([w * 1.6, w * 2.6]);
        line(g, w * 0.5, 'M 138,360 C 60,380 30,300 80,270 C 120,250 130,300 96,306');
        g.restore();
      },
      regs: [
        ['hill', [300, 950], [svg('M -20,892 Q 300,882 560,826 Q 800,776 1020,700 L 1020,1020 L -20,1020')], function (g, w) {
          line(g, w * 0.5, 'M 60,960 Q 200,935 340,950 M 620,900 Q 760,865 900,830 M 430,985 Q 600,960 760,930');
        }],
        ['flower', [140, 640], [circ(140, 594, 41), circ(184, 626, 41), circ(167, 677, 41), circ(113, 677, 41), circ(96, 626, 41), circ(140, 640, 32)], function (g, w) {
          line(g, w * 0.9, 'M 142,722 Q 156,800 148,886');
          shape(g, w * 0.6, svg('M 150,820 C 180,780 222,790 232,812 C 205,836 172,836 150,820'), WHITE);
          shape(g, w * 0.6, svg('M 150,852 C 120,815 80,822 68,842 C 92,866 126,868 150,852'), WHITE);
          shape(g, w * 0.6, circ(140, 640, 30), WHITE);
          dotAt(g, 130, 634, 5); dotAt(g, 150, 634, 5);
          smile(g, w * 0.55, 140, 640, 14, 0.5, Math.PI - 0.5);
        }, true],
        ['ball', [884, 672], [circ(884, 672, 74)], function (g, w) {
          line(g, w * 0.6, 'M 831,622 Q 889,650 951,642 M 819,700 Q 879,730 949,704');
          shine(g, w, 884, 672, 54);
        }],
        ['ears', [785, 165], [blob([[665, 255], [715, 150], [790, 85], [850, 85], [868, 130], [850, 190], [775, 270], [715, 310]]),
          blob([[540, 240], [500, 190], [450, 150], [415, 160], [420, 200], [470, 255], [515, 275]])], function (g, w) {
          line(g, w * 0.5, 'M 740,235 Q 780,170 822,128');
        }],
        ['body', [618, 655], [
          ell(600, 330, 126, 113),
          blob([[530, 470], [680, 470], [730, 600], [736, 740], [690, 816], [540, 816], [500, 740], [500, 600]]),
          ell(518, 816, 54, 28), ell(652, 822, 56, 28), band(TAILP, 25, 19), circ(780, 585, 19)
        ], function (g, w) {
          line(g, w * 0.6, 'M 556,560 Q 540,690 548,800 M 606,600 Q 596,710 604,806 M 690,640 Q 726,720 690,800');
          line(g, w * 0.5, 'M 500,806 L 498,826 M 520,810 L 520,830 M 636,814 L 634,834 M 656,816 L 656,836');
          line(g, w * 0.5, 'M 588,222 L 580,196 M 602,220 L 604,192 M 616,222 L 628,200');       // a tuft of hair
        }, true],
        ['collar', [618, 466], [ell(600, 462, 102, 45, 0.05)], function (g, w) {
          shape(g, w * 0.6, circ(588, 512, 17), WHITE);
          smile(g, w * 0.4, 588, 510, 8, 0.4, Math.PI - 0.4);
        }],
        ['muzzle', [492, 388], [ell(480, 385, 106, 73, 0.1)], function (g, w) {
          line(g, w * 0.75, 'M 430,444 C 480,466 545,452 572,412 M 562,400 Q 580,404 584,420');
        }],
        ['wings', [170, 238], [ell(170, 245, 52, 64, -0.3), ell(264, 238, 52, 64, 0.25)], function (g, w) {
          line(g, w * 0.45, 'M 166,292 Q 160,240 150,205 M 262,288 Q 268,236 278,200');
        }],
        ['bee', [215, 350], [ell(215, 348, 80, 61, 0.15)], function (g, w) {
          g.save();
          g.beginPath(); ell(215, 348, 80, 61, 0.15)(g); g.clip();
          g.fillStyle = PAL.ink;
          g.beginPath(); run(g, 'M 148,280 Q 170,348 150,420 L 180,420 Q 200,348 178,280 Z M 204,280 Q 226,348 206,420 L 236,420 Q 256,348 234,280 Z'); g.fill();
          g.restore();
          line(g, w * 0.55, 'M 270,300 Q 280,262 304,256 M 284,308 Q 300,276 326,278');
          dotAt(g, 306, 255, 7); dotAt(g, 328, 278, 7);
        }]
      ],
      over: function (g, w) {
        // the bee's face
        eye(g, w * 0.8, 268, 340, 15, 17, 5, 0, 7);
        smile(g, w * 0.55, 270, 366, 13, 0.3, 2.3);
        // Pagi's big eyes, the nose and the smile
        eye(g, w, 548, 290, 38, 50, -13, 10, 14);
        eye(g, w, 620, 286, 38, 50, -13, 10, 14);
        line(g, w * 0.6, 'M 512,236 Q 545,216 580,232 M 590,230 Q 626,212 660,236');
        g.save(); g.translate(394, 368); g.rotate(-0.25);
        shape(g, 0, ell(0, 0, 52, 41), PAL.ink);
        g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(-14, -16, 17, 9, -0.2, 0, TAU); g.fill();
        g.restore();
        blush(g, 548, 400, 17);
      }
    }
  };

  var regCache = {};
  function regions(pic) {
    if (regCache[pic]) return regCache[pic];
    var def = PIC[pic];
    if (!def) return [];
    return (regCache[pic] = def.regs.map(function (d) {
      var p = new Path2D(), rec = new Rec();
      d[2].forEach(function (sh) { sh(p); sh(rec); });
      var b = rec.b;
      return { id: d[0], path: p, at: d[1], box: { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }, union: !!d[4], details: d[3] || null };
    }));
  }

  // -------------------------------------------------------------------- hit
  var hitG = null;
  function hitCtx() {
    if (!hitG) hitG = Art.makeCanvas(1, 1).getContext('2d');
    return hitG;
  }
  function topAt(rs, g, x, y) {
    for (var i = rs.length - 1; i >= 0; i--) if (g.isPointInPath(rs[i].path, x, y)) return i;
    return -1;
  }
  function hit(pic, x, y, loose) {
    var rs = regions(pic), g = hitCtx();
    if (!rs.length || !(isFinite(x) && isFinite(y))) return null;
    var i = topAt(rs, g, x, y);
    if (i >= 0) return rs[i].id;
    if (!loose) return null;
    for (var ring = 1; ring <= 3; ring++) {
      var R = 30 * ring, n = {}, any = false;
      for (var k = 0; k < 8; k++) {
        var a = k * TAU / 8, j = topAt(rs, g, x + Math.cos(a) * R, y + Math.sin(a) * R);
        if (j >= 0) { n[j] = (n[j] || 0) + 1; any = true; }
      }
      if (!any) continue;
      var best = -1, bn = 0;
      for (var q in n) {
        var jj = +q;
        if (n[q] > bn || (n[q] === bn && jj > best)) { best = jj; bn = n[q]; }
      }
      return rs[best].id;
    }
    return null;
  }

  // ------------------------------------------------------------------ build
  var S = 0, DPR = 1;
  var inks = {}, sheets = {}, pots = {}, paper = null;
  function build(s, dpr) {
    s = Math.max(16, Math.round(s));
    if (s === S && dpr === DPR) return;
    S = s; DPR = dpr;
    inks = {}; sheets = {}; pots = {}; paper = null;
  }
  function mk(w, h) {
    var c = Art.makeCanvas(w * DPR, h * DPR);
    c.lw = w; c.lh = h;
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    g.lineJoin = 'round'; g.lineCap = 'round';
    return { c: c, g: g };
  }
  // the ink width in picture units, for a picture drawn size px across
  function inkW(size) { return Math.max(1.4, size * 0.007) * 1000 / size; }

  // the hand-drawn line: the path stroked twice, the second pass thinner and a hair off
  function outline(g, path, w, rand) {
    Art.ink(g, w); g.stroke(path);
    g.save();
    g.translate((rand() - 0.5) * w * 0.5, (rand() - 0.5) * w * 0.5);
    g.lineWidth = w * 0.6; g.stroke(path);
    g.restore();
  }
  function ink(pic) {
    if (inks[pic]) return inks[pic];
    var s = mk(S, S), g = s.g, k = S / 1000, w = inkW(S), rand = Art.rng(PICS.indexOf(pic) + 5), def = PIC[pic];
    g.scale(k, k);
    if (def.under) def.under(g, w);
    regions(pic).forEach(function (r) {
      // a union shows only its outer line: the wide line first, then its inside wiped
      if (r.union) outline(g, r.path, w * 2, rand);
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000'; g.fill(r.path);
      g.restore();
      if (!r.union) outline(g, r.path, w, rand);
      if (r.details) r.details(g, w);
      g.setLineDash([]);
    });
    if (def.over) def.over(g, w);
    return (inks[pic] = { c: s.c, w: S, h: S });
  }

  // a grain sheet: the whole picture in one color (flat, then the pencil)
  function sheet(id) {
    if (sheets[id]) return sheets[id];
    var c = COLOR[id], s = mk(S, S);
    s.g.fillStyle = c.fill; s.g.fillRect(0, 0, S, S);
    Art.pencil(s.c, c.deep, COLORS.indexOf(c) * 7 + 3, 0.9);
    return (sheets[id] = s.c);
  }
  function paperSheet() {
    if (paper) return paper;
    var s = mk(S, S);
    s.g.fillStyle = PAL.wall; s.g.fillRect(0, 0, S, S);
    Art.pencil(s.c, '#e6d8c0', 11, 0.45);
    return (paper = s.c);
  }

  function paint(g, pic, colors, x, y, size) {
    if (!S) build(size, 1);
    var k = size / 1000, pp = paperSheet();
    g.drawImage(pp, x, y, size, size);
    colors = colors || {};
    var rs = regions(pic);
    for (var i = 0; i < rs.length; i++) {
      // an unpainted part is the wall again, also where it lies on a painted one
      var r = rs[i], c = COLOR[colors[r.id]];
      var b = r.box, sh = c ? sheet(c.id) : pp, f = sh.width / 1000;
      var bx = Math.max(0, b.x), by = Math.max(0, b.y);
      var bw = Math.min(1000, b.x + b.w) - bx, bh = Math.min(1000, b.y + b.h) - by;
      if (bw <= 0 || bh <= 0) continue;
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.clip(r.path);
      g.fillStyle = c ? c.fill : PAL.wall;
      g.fillRect(bx, by, bw, bh);
      g.drawImage(sh, bx * f, by * f, bw * f, bh * f, bx, by, bw, bh);
      if (c && !r.union) {
        // a little lighter toward the edge, as a pencil lifts there
        g.strokeStyle = 'rgba(255,250,238,0.16)'; g.lineJoin = 'round';
        g.lineWidth = 46; g.stroke(r.path);
        g.lineWidth = 22; g.stroke(r.path);
      }
      g.restore();
    }
  }

  function thumb(pic, colors, size) {
    var s = mk(size, size);
    paint(s.g, pic, colors, 0, 0, size);
    var ik = ink(pic);
    s.g.drawImage(ik.c, 0, 0, size, size);
    return s.c;
  }

  // ------------------------------------------------------------------- pots
  // The buttons, authored on a 100 x 100 box.
  var POT = 'M 17,45 C 12,70 24,91 50,91 C 76,91 88,70 83,45';
  function pot(id) {
    if (pots[id]) return pots[id];
    var P = Math.max(40, Math.round(0.28 * S)), s = mk(P, P), g = s.g, k = P / 100, w = 3.2, i;
    var rand = Art.rng(id.length * 7 + 3);
    g.scale(k, k);
    function inked(fill, sh, iw) {
      g.beginPath(); sh(g);
      if (fill) { g.fillStyle = fill; g.fill(); }
      Art.ink(g, iw || w); g.stroke();
      g.save(); g.translate((rand() - 0.5) * 1.2, (rand() - 0.5) * 1.2); g.lineWidth = (iw || w) * 0.55; g.stroke(); g.restore();
    }
    // paint: the shape in flat color with the pencil grain, laid on the sprite
    function grained(fill, deep, seed, draw) {
      var l = mk(P, P);
      l.g.scale(k, k);
      l.g.fillStyle = fill;
      draw(l.g);
      Art.pencil(l.c, deep, seed, 0.9);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(l.c, 0, 0); g.restore();
    }
    // the round pot, with a soft shade down its right side
    function jar() {
      inked('#fffaf0', svg(POT));
      g.save();
      g.beginPath(); svg(POT)(g); g.clip();
      g.fillStyle = 'rgba(190,160,120,0.28)';
      g.beginPath(); g.ellipse(88, 66, 22, 34, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath(); g.ellipse(27, 68, 3.2, 9, 0.25, 0, TAU); g.fill();
      g.restore();
      inked(null, svg(POT));
    }
    // the paint heaped over the brim, and two drips down the pot
    var HEAP = 'M 13,45 C 11,34 28,25 50,25 C 72,25 89,34 87,45 C 86,52 78,55 72,53 C 71,64 62,65 62,54 C 52,56 44,56 38,55 C 39,72 27,72 28,53 C 20,53 14,51 13,45';
    function shineOn() {
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(26, 37); g.quadraticCurveTo(34, 31, 46, 30); g.stroke();
    }
    var cid = id.indexOf('color:') === 0 ? id.slice(6) : null;
    if (cid && COLOR[cid]) {
      var c = COLOR[cid];
      jar();
      grained(c.fill, c.deep, COLORS.indexOf(c) * 5 + 2, function (lg) { lg.beginPath(); run(lg, HEAP); lg.fill(); });
      shineOn();
      inked(null, svg(HEAP));
    } else if (id === 'rainbow') {
      jar();
      for (i = 0; i < RAINBOW.length; i++) {
        (function (c, i) {
          grained(c.fill, c.deep, i * 5 + 1, function (lg) {
            lg.save();
            lg.beginPath(); run(lg, HEAP); lg.clip();
            lg.beginPath();
            lg.moveTo(11 + i * 13, 20); lg.quadraticCurveTo(17 + i * 13, 50, 11 + i * 13, 80);
            lg.lineTo(25 + i * 13, 80); lg.quadraticCurveTo(31 + i * 13, 50, 25 + i * 13, 20);
            lg.closePath(); lg.fill();
            lg.restore();
          });
        })(COLOR[RAINBOW[i]], i);
      }
      shineOn();
      inked(null, svg(HEAP));
    } else if (id === 'sponge') {
      g.save(); g.scale(1 / k, 1 / k);
      Art.drawSponge(g, P / 2, P / 2, P * 0.36, 1);
      g.restore();
    } else if (id === 'back') {
      // a small frame with a picture: the moon and a star
      var frame = function (p) { p.moveTo(22, 14); p.arcTo(88, 14, 88, 86, 9); p.arcTo(88, 86, 12, 86, 9); p.arcTo(12, 86, 12, 14, 9); p.arcTo(12, 14, 88, 14, 9); p.closePath(); };
      grained('#c98d5e', '#8d5a36', 4, function (lg) { lg.beginPath(); frame(lg); lg.fill(); });
      inked(null, frame);
      inked(PAL.wall, function (p) { p.rect(24, 26, 52, 48); }, w * 0.8);
      grained(PAL.moon, '#d9b84a', 6, function (lg) {
        lg.beginPath(); cres(44, 50, 15, 52, 46, 12)(lg); lg.fill();
        lg.beginPath(); star(63, 60, 8, 4.4, -1.4)(lg); lg.fill();
      });
      inked(null, cres(44, 50, 15, 52, 46, 12), w * 0.6);
      inked(null, star(63, 60, 8, 4.4, -1.4), w * 0.5);
      inked('#f6dc6e', circ(50, 12, 4.5), w * 0.6);
    } else if (id === 'clean') {
      // a big bucket of water with a splash
      var BUCKET = 'M 17,44 L 25,88 Q 50,96 75,88 L 83,44';
      Art.ink(g, w * 0.9); g.beginPath(); g.moveTo(17, 46); g.bezierCurveTo(14, 8, 86, 8, 83, 46); g.stroke();      // the handle
      grained(PAL.cloud, PAL.cloudDeep, 9, function (lg) { lg.beginPath(); run(lg, BUCKET); lg.closePath(); lg.fill(); });
      g.save();
      g.beginPath(); run(g, BUCKET); g.closePath(); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(32, 68, 4, 16, 0.12, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(60,110,150,0.45)'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(20, 60); g.quadraticCurveTo(50, 68, 80, 60); g.moveTo(23, 76); g.quadraticCurveTo(50, 84, 77, 76); g.stroke();
      g.restore();
      inked(null, svg(BUCKET));
      var WATER = 'M 14,44 C 14,36 30,33 38,36 C 44,28 56,28 62,36 C 70,33 86,36 86,44 C 86,52 68,54 50,54 C 32,54 14,52 14,44';
      grained(PAL.river, PAL.riverDeep, 5, function (lg) {
        lg.beginPath(); run(lg, WATER); lg.fill();
        [[30, 20, 5.5], [52, 13, 6.5], [72, 22, 5]].forEach(function (d) {
          lg.beginPath(); lg.moveTo(d[0], d[1] - d[2] * 1.7); lg.quadraticCurveTo(d[0] + d[2] * 1.3, d[1] + d[2] * 0.2, d[0], d[1] + d[2]);
          lg.quadraticCurveTo(d[0] - d[2] * 1.3, d[1] + d[2] * 0.2, d[0], d[1] - d[2] * 1.7); lg.fill();
        });
      });
      inked(null, svg(WATER));
      [[30, 20, 5.5], [52, 13, 6.5], [72, 22, 5]].forEach(function (d) {
        inked(null, function (p) {
          p.moveTo(d[0], d[1] - d[2] * 1.7); p.quadraticCurveTo(d[0] + d[2] * 1.3, d[1] + d[2] * 0.2, d[0], d[1] + d[2]);
          p.quadraticCurveTo(d[0] - d[2] * 1.3, d[1] + d[2] * 0.2, d[0], d[1] - d[2] * 1.7);
        }, w * 0.7);
      });
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(26, 42); g.quadraticCurveTo(34, 39, 42, 41); g.stroke();
    }
    return (pots[id] = { c: s.c, w: P, h: P });
  }

  window.Mural = {
    PICS: PICS, COLORS: COLORS, RAINBOW: RAINBOW,
    regions: regions, hit: hit, build: build, ink: ink, paint: paint, thumb: thumb, pot: pot
  };
})();
