/* art-mural.js - the pictures of the painted wall (js/scenes/paint.js): six line
 * drawings from the bedroom-wall mural, each a list of named parts (regions) she
 * colors with one finger, plus the paint pots and buttons.
 * Classic script: window.Mural. Needs window.Art (js/art.js) loaded first.
 *
 * PLACEHOLDER DRAWINGS: simple round shapes with the right region ids, until the
 * designer paints the pictures. The API below is fixed; only the bodies change.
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
 *                  the region unpainted. For each region: save, translate/scale,
 *                  clip(path), fill its box with the flat color, then the color's
 *                  grain sheet, restore. Call it only when a color changes or a
 *                  thumbnail is made, never per frame.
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

  // ------------------------------------------------------- placeholder shapes
  // A region is a list of shapes (subpaths of one Path2D):
  //   ['c', x, y, r]               circle
  //   ['e', x, y, rx, ry, rot]     ellipse
  //   ['r', x, y, w, h, rad]       rounded rect (top left, size, corner radius)
  //   ['rr', cx, cy, w, h, rot]    rect turned around its center
  //   ['dome', cx, cy, rx, ry]     the top half of an ellipse, flat side down at cy
  //   ['cres', x, y, R, ox, oy, r] the circle (x, y, R) minus the circle (ox, oy, r)
  var DEF = {
    moon: [
      ['crescent', [260, 510], [['cres', 380, 420, 240, 500, 330, 210]]],
      ['ladder', [640, 760], [['rr', 640, 760, 100, 380, 0.25]]],
      ['cloudTop', [800, 150], [['c', 800, 150, 70], ['c', 870, 140, 60], ['c', 740, 170, 50]]],
      ['cloudBig', [320, 850], [['c', 200, 860, 90], ['c', 320, 850, 100], ['c', 430, 880, 70], ['c', 110, 890, 60]]],
      ['cloudLeft', [190, 165], [['c', 120, 180, 60], ['c', 190, 160, 70], ['c', 250, 190, 50]]],
      ['stars', [600, 110], [['c', 600, 110, 45], ['c', 950, 300, 40], ['c', 960, 780, 40]]],
      ['starBig', [870, 470], [['c', 870, 470, 75]]],
      ['balloons', [200, 600], [['c', 120, 520, 55], ['c', 200, 600, 60], ['c', 110, 660, 50]]]
    ],
    mushroom: [
      ['path', [500, 920], [['e', 500, 920, 380, 60, 0]]],
      ['leaves', [130, 820], [['c', 130, 820, 70], ['c', 870, 820, 70]]],
      ['stem', [500, 580], [['r', 400, 450, 200, 420, 40]]],
      ['gills', [380, 470], [['e', 500, 460, 300, 55, 0]]],
      ['cap', [500, 220], [['dome', 500, 420, 330, 300]]],
      ['door', [500, 775], [['r', 455, 680, 90, 170, 45]]],
      ['windows', [380, 300], [['c', 380, 300, 45], ['c', 620, 300, 45]]],
      ['littleStem', [835, 760], [['r', 790, 640, 90, 200, 30]]],
      ['littleCap', [835, 590], [['dome', 835, 640, 130, 120]]],
      ['bell', [250, 620], [['c', 250, 620, 55]]]
    ],
    balloon: [
      ['sun', [150, 150], [['c', 150, 150, 90]]],
      ['cloud', [760, 820], [['c', 760, 820, 90], ['c', 870, 800, 80], ['c', 660, 850, 60]]],
      ['envelope', [400, 300], [['c', 520, 360, 270]]],
      ['patch', [625, 435], [['r', 560, 380, 130, 110, 30]]],
      ['basket', [520, 835], [['r', 430, 730, 180, 160, 30]]],
      ['mouse', [520, 660], [['c', 520, 680, 70]]],
      ['ears', [455, 615], [['c', 455, 615, 40], ['c', 585, 615, 40]]],
      ['scarf', [520, 750], [['e', 520, 750, 90, 40, 0]]]
    ],
    house: [
      ['grass', [450, 820], [['r', 0, 760, 1000, 120, 0]]],
      ['river', [300, 930], [['r', 0, 880, 1000, 100, 40]]],
      ['wall', [270, 670], [['r', 180, 420, 440, 340, 10]]],
      ['roof', [400, 330], [['dome', 400, 430, 250, 200]]],
      ['tower', [720, 560], [['r', 640, 300, 160, 460, 20]]],
      ['towerRoof', [720, 240], [['dome', 720, 300, 110, 160]]],
      ['door', [420, 690], [['r', 370, 600, 100, 160, 50]]],
      ['windows', [260, 520], [['c', 260, 520, 45], ['c', 560, 520, 45], ['c', 720, 420, 40]]],
      ['trunk', [890, 700], [['r', 845, 580, 90, 180, 20]]],
      ['crown', [890, 450], [['c', 890, 470, 100], ['c', 830, 520, 60], ['c', 950, 520, 60]]],
      ['bush', [100, 720], [['c', 100, 720, 70], ['c', 170, 740, 50]]]
    ],
    fox: [
      ['cloud', [420, 860], [['c', 300, 880, 80], ['c', 420, 860, 100], ['c', 540, 880, 80], ['c', 650, 890, 60]]],
      ['balloonA', [250, 180], [['c', 250, 180, 90]]],
      ['balloonB', [420, 130], [['c', 420, 130, 95]]],
      ['balloonC', [590, 190], [['c', 590, 190, 85]]],
      ['tail', [680, 640], [['e', 680, 640, 160, 70, -0.6]]],
      ['body', [360, 560], [['e', 450, 620, 150, 190, 0]]],
      ['chest', [450, 660], [['e', 450, 650, 70, 100, 0]]],
      ['ears', [380, 380], [['c', 380, 380, 45], ['c', 520, 380, 45]]],
      ['scarf', [450, 470], [['e', 450, 470, 120, 40, 0]]]
    ],
    pagi: [
      ['hill', [180, 930], [['dome', 500, 1000, 600, 260]]],
      ['flower', [120, 640], [['c', 120, 640, 60]]],
      ['ball', [820, 800], [['c', 820, 800, 75]]],
      ['body', [430, 780], [['e', 500, 640, 200, 230, 0]]],
      ['collar', [500, 588], [['r', 370, 550, 260, 76, 38]]],
      ['ears', [320, 520], [['e', 330, 520, 60, 120, 0], ['e', 670, 520, 60, 120, 0]]],
      ['muzzle', [500, 480], [['e', 500, 480, 90, 60, 0]]],
      ['wings', [760, 210], [['c', 760, 210, 45], ['c', 840, 210, 45]]],
      ['bee', [800, 300], [['e', 800, 300, 70, 50, 0]]]
    ]
  };

  // Fixed ink details of the placeholders (eyes, rungs, strings), in picture space.
  function details(g, pic, w) {
    g.beginPath();
    if (pic === 'moon') {
      for (var i = 0; i < 6; i++) {              // the ladder's rungs
        var t = -150 + i * 60, a = 0.25;
        var cx = 640 - Math.sin(a) * t, cy = 760 + Math.cos(a) * t;
        g.moveTo(cx - Math.cos(a) * 50, cy - Math.sin(a) * 50); g.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
      }
      [[120, 575], [200, 660], [110, 710]].forEach(function (p) { g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] + 20, p[1] + 60, 160, 780); });
    } else if (pic === 'balloon') {
      g.moveTo(330, 560); g.lineTo(440, 730); g.moveTo(710, 560); g.lineTo(600, 730);
    } else if (pic === 'fox') {
      [[250, 270], [420, 225], [590, 275]].forEach(function (p) { g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0], 380, 470, 520); });
    } else if (pic === 'pagi') {
      g.moveTo(120, 700); g.quadraticCurveTo(140, 760, 120, 820);
    }
    Art.ink(g, w * 0.7);
    g.stroke();
    var eyes = { balloon: [[497, 655], [543, 655]], fox: [[420, 540], [480, 540]], pagi: [[455, 430], [545, 430]], mushroom: [] };
    (eyes[pic] || []).forEach(function (e) {
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(e[0], e[1], 16, 0, TAU); g.fill();
      Art.ink(g, w * 0.6); g.stroke();
      g.fillStyle = PAL.ink; g.beginPath(); g.arc(e[0] + 3, e[1] + 2, 8, 0, TAU); g.fill();
    });
  }

  // ------------------------------------------------------------------ paths
  function addShape(p, s) {
    var k = s[0];
    if (k === 'c') { p.moveTo(s[1] + s[3], s[2]); p.arc(s[1], s[2], s[3], 0, TAU); }
    else if (k === 'e') { p.moveTo(s[1] + s[3] * Math.cos(s[5]), s[2] + s[3] * Math.sin(s[5])); p.ellipse(s[1], s[2], s[3], s[4], s[5], 0, TAU); }
    else if (k === 'r') {
      var x = s[1], y = s[2], w = s[3], h = s[4], r = Math.min(s[5], w / 2, h / 2);
      p.moveTo(x + r, y);
      p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r);
      p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r);
      p.closePath();
    } else if (k === 'rr') {
      var c = Math.cos(s[5]), sn = Math.sin(s[5]), hw = s[3] / 2, hh = s[4] / 2;
      [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(function (q, i) {
        var px = s[1] + q[0] * c - q[1] * sn, py = s[2] + q[0] * sn + q[1] * c;
        if (i) p.lineTo(px, py); else p.moveTo(px, py);
      });
      p.closePath();
    } else if (k === 'dome') {
      p.moveTo(s[1] - s[3], s[2]);
      p.ellipse(s[1], s[2], s[3], s[4], 0, Math.PI, TAU);
      p.closePath();
    } else if (k === 'cres') {
      // the circle (x, y, R) minus the circle (ox, oy, r): the outer arc away from
      // the inner circle, then the inner arc back between the two crossings
      var X = s[1], Y = s[2], R = s[3], OX = s[4], OY = s[5], rr = s[6];
      var dx = OX - X, dy = OY - Y, d = Math.hypot(dx, dy);
      var a = (d * d + R * R - rr * rr) / (2 * d), hgt = Math.sqrt(Math.max(0, R * R - a * a));
      var mx = X + dx * a / d, my = Y + dy * a / d;
      var p1 = [mx + dy * hgt / d, my - dx * hgt / d], p2 = [mx - dy * hgt / d, my + dx * hgt / d];
      var a1 = Math.atan2(p1[1] - Y, p1[0] - X), a2 = Math.atan2(p2[1] - Y, p2[0] - X);
      var b1 = Math.atan2(p1[1] - OY, p1[0] - OX), b2 = Math.atan2(p2[1] - OY, p2[0] - OX);
      // each arc goes the way that passes the far side (away from the inner center)
      var far = Math.atan2(Y - OY, X - OX);
      p.moveTo(p1[0], p1[1]);
      p.arc(X, Y, R, a1, a2, !sweeps(a1, a2, far));
      p.arc(OX, OY, rr, b2, b1, !sweeps(b2, b1, far));
      p.closePath();
    }
  }
  // whether going clockwise (angles growing) from a to b passes angle c
  function sweeps(a, b, c) {
    var d = ((b - a) % TAU + TAU) % TAU, e = ((c - a) % TAU + TAU) % TAU;
    return e < d;
  }
  function shapeBox(s) {
    var k = s[0], r;
    if (k === 'c') return [s[1] - s[3], s[2] - s[3], s[1] + s[3], s[2] + s[3]];
    if (k === 'e' || k === 'rr') {
      r = k === 'e' ? Math.max(s[3], s[4]) : Math.hypot(s[3], s[4]) / 2;
      if (k === 'e' && !s[5]) return [s[1] - s[3], s[2] - s[4], s[1] + s[3], s[2] + s[4]];
      return [s[1] - r, s[2] - r, s[1] + r, s[2] + r];
    }
    if (k === 'r') return [s[1], s[2], s[1] + s[3], s[2] + s[4]];
    if (k === 'dome') return [s[1] - s[3], s[2] - s[4], s[1] + s[3], s[2]];
    if (k === 'cres') return [s[1] - s[3], s[2] - s[3], s[1] + s[3], s[2] + s[3]];
    return [0, 0, 1000, 1000];
  }

  var regCache = {};
  function regions(pic) {
    if (regCache[pic]) return regCache[pic];
    var def = DEF[pic];
    if (!def) return [];
    return (regCache[pic] = def.map(function (d) {
      var p = new Path2D(), bb = [Infinity, Infinity, -Infinity, -Infinity];
      d[2].forEach(function (s) {
        addShape(p, s);
        var b = shapeBox(s);
        bb = [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])];
      });
      return { id: d[0], path: p, at: d[1], box: { x: bb[0], y: bb[1], w: bb[2] - bb[0], h: bb[3] - bb[1] } };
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

  function ink(pic) {
    if (inks[pic]) return inks[pic];
    var s = mk(S, S), g = s.g, k = S / 1000, w = inkW(S), rand = Art.rng(PICS.indexOf(pic) + 5);
    g.scale(k, k);
    regions(pic).forEach(function (r) {
      Art.ink(g, w); g.stroke(r.path);
      g.save();
      g.translate((rand() - 0.5) * w * 0.7, (rand() - 0.5) * w * 0.7);
      g.lineWidth = w * 0.55; g.stroke(r.path);
      g.restore();
    });
    details(g, pic, w);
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
      var r = rs[i], c = COLOR[colors[r.id]];
      if (!c) continue;
      var b = r.box, sh = sheet(c.id), f = sh.width / 1000;
      var bx = Math.max(0, b.x), by = Math.max(0, b.y);
      var bw = Math.min(1000, b.x + b.w) - bx, bh = Math.min(1000, b.y + b.h) - by;
      if (bw <= 0 || bh <= 0) continue;
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.clip(r.path);
      g.fillStyle = c.fill;
      g.fillRect(bx, by, bw, bh);
      g.drawImage(sh, bx * f, by * f, bw * f, bh * f, bx, by, bw, bh);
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
  // Placeholder buttons, authored on a 100 x 100 box.
  function pot(id) {
    if (pots[id]) return pots[id];
    var P = Math.max(40, Math.round(0.28 * S)), s = mk(P, P), g = s.g, k = P / 100, w = 3.2, i;
    g.scale(k, k);
    function inked(fill, deep, path) {
      g.fillStyle = fill; path(); g.fill();
      Art.ink(g, w); path(); g.stroke();
    }
    var cid = id.indexOf('color:') === 0 ? id.slice(6) : null;
    if (cid && COLOR[cid]) {
      var c = COLOR[cid];
      inked('#fffaf0', '#e3cfae', function () { g.beginPath(); g.ellipse(50, 60, 34, 30, 0, 0, TAU); });
      inked(c.fill, c.deep, function () { g.beginPath(); g.ellipse(50, 42, 34, 16, 0, 0, TAU); });
      inked(c.fill, c.deep, function () { g.beginPath(); g.ellipse(36, 58, 7, 12, 0, 0, TAU); });
    } else if (id === 'rainbow') {
      inked('#fffaf0', '#e3cfae', function () { g.beginPath(); g.ellipse(50, 60, 34, 30, 0, 0, TAU); });
      for (i = 0; i < RAINBOW.length; i++) {
        g.fillStyle = COLOR[RAINBOW[i]].fill;
        g.beginPath(); g.ellipse(50, 42, 34 - i * 5, 16 - i * 2.4, 0, 0, TAU); g.fill();
      }
      Art.ink(g, w); g.beginPath(); g.ellipse(50, 42, 34, 16, 0, 0, TAU); g.stroke();
    } else if (id === 'sponge') {
      g.save(); g.scale(1 / k, 1 / k);
      Art.drawSponge(g, P / 2, P / 2, P * 0.36, 1);
      g.restore();
    } else if (id === 'back') {
      inked('#c98d5e', '#8d5a36', function () { g.beginPath(); g.roundRect ? g.roundRect(16, 20, 68, 60, 10) : g.rect(16, 20, 68, 60); });
      inked(PAL.wall, '#e3cfae', function () { g.beginPath(); g.rect(26, 30, 48, 40); });
      inked(PAL.moon, '#d9b84a', function () { g.beginPath(); g.arc(50, 50, 11, 0, TAU); });
    } else if (id === 'clean') {
      inked(PAL.cloud, PAL.cloudDeep, function () { g.beginPath(); g.moveTo(20, 38); g.lineTo(80, 38); g.lineTo(72, 88); g.lineTo(28, 88); g.closePath(); });
      inked(PAL.river, PAL.riverDeep, function () { g.beginPath(); g.ellipse(50, 38, 30, 9, 0, 0, TAU); });
      Art.ink(g, w); g.beginPath(); g.arc(50, 38, 32, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      [[30, 18, 5], [50, 12, 6], [68, 20, 4.5]].forEach(function (d) { inked(PAL.river, PAL.riverDeep, function () { g.beginPath(); g.arc(d[0], d[1], d[2], 0, TAU); }); });
    }
    return (pots[id] = { c: s.c, w: P, h: P });
  }

  window.Mural = {
    PICS: PICS, COLORS: COLORS, RAINBOW: RAINBOW,
    regions: regions, hit: hit, build: build, ink: ink, paint: paint, thumb: thumb, pot: pot
  };
})();
