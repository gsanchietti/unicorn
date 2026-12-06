/* art-bakery.js - the painted pieces of the bakery (inside the big pink mushroom
 * house), in the style of the bedroom-wall mural. Classic script: window.Bakery.
 * Needs window.Art (js/art.js) loaded first.
 *
 * Every piece is painted like the mural: pencil fills with a grain (Art.pencil),
 * a lighter spot, the white dotted trim of the mushroom houses and an uneven ink
 * line (Art.ink). The API below, the sizes and the anchors are what
 * js/scenes/bakery.js lays the room out with.
 *
 * Sizes: `u` is the scene's size unit in CSS px, u = min(M, 0.9 H). Everything is
 * pre-rendered into canvases at DPR in build() (the room when first asked for a
 * size); the scene only blits them per frame: no shadowBlur, no filters, no grain
 * per frame. Every {c, w, h} below is a canvas c of (w x h CSS px) x DPR.
 *
 *   Bakery.COUNTER = 0.62       the counter top, as a fraction of the screen height
 *                               (the scene puts it at 0.62 H; room() uses it for the shelf)
 *   Bakery.build(u, DPR)        (re)builds every sprite for this size. The scene calls
 *                               it from its resize().
 *   Bakery.room(W, H, night) -> canvas
 *                               the full-screen back wall (W x H CSS px at DPR), with
 *                               the window (at windowRect(W, H)) and the shelf (on the
 *                               left, above the oven). Cached per size. `night` is
 *                               unused in this step: pass false.
 *   Bakery.windowRect(W, H) -> {x, y, w, h}
 *                               where room() paints the window's glass, in CSS px. The
 *                               scene lines the saved cakes' thumbnails up along its
 *                               inside bottom edge (the sill).
 *   Bakery.sprite(kind) -> {c, w, h}
 *                               ANCHORED AT BOTTOM CENTER: draw it with
 *                               g.drawImage(c, x - w / 2, y - h, w, h). kind:
 *       'counter'     3 u x 1 u. The one exception to the anchor: its TOP edge is the
 *                     counter top. The scene draws its top-center part from the counter
 *                     top down to the bottom of the screen, cropped to the screen
 *                     (stretched only on screens wider than 3 u or taller than 1 u
 *                     below the counter), so it must tile nothing and may be cut anywhere.
 *       'oven'        0.3 u x 0.34 u, stands on the counter top on the left. Its door
 *                     (where the cake comes out) is centered 0.38 h above the anchor;
 *                     the scene lays a warm glow there while it is open.
 *       'stool'       0.22 u x 0.16 u, the friend's stool, behind the counter on the
 *                     right; the scene puts its anchor 0.04 u below the counter top and
 *                     sits the friend on it.
 *       'bell'        0.11 u x 0.11 u, the counter bell, on the counter left of the cake.
 *       'wishBubble'  0.28 u x 0.28 u, a thought bubble with its tail at the anchor
 *                     (pointing down to the friend's head). The scene draws the wished
 *                     topping centered 0.6 h above the anchor, 0.5 h across.
 *       'plate'       0.46 u x 0.1 u, the cake plate on the counter; the bottom tier's
 *                     bottom center sits 0.5 h above its anchor.
 *   Bakery.tier(size, shape) -> {c, w, h, clip(g), top, bot}
 *                               one plain sponge tier seen from the front, size 'big'
 *                               (0.368 u wide), 'mid' (0.288 u), 'small' (0.218 u), shape
 *                               'round' or 'heart' (the scene makes a 1-tier cake a heart).
 *                               Round: 0.208 u, 0.182 u, 0.158 u tall. top and bot are CSS px
 *                               from the canvas top: bot the bottom face's center (it sits
 *                               on the plate, or on the top face of the tier below), top
 *                               the top face's center (where the next tier's bot goes).
 *                               clip(g) begins a path, adds the tier's top and sides in
 *                               the tier's own PIXEL space (0..c.width, 0..c.height) under
 *                               g's current transform, and calls g.clip(). The caller wraps
 *                               it in save()/restore(). The scene copies c into each tier's
 *                               own canvas and stamps the cream there, clipped by it; it
 *                               also hit-tests taps with it (isPointInPath).
 * The kitchen:
 *   Bakery.ingredient(kind) -> {c, w, h}
 *                               CENTERED, 0.13 u square. kind 'flour' (a tied sack with a
 *                               wheat ear and a little cloud of flour), 'sugar' (a jar with
 *                               a pink lid, a heart and a sugar cube), 'egg', 'milk' (a
 *                               bottle with a blue cap), 'butter' (a block on a dish):
 *                               Bakery.INGREDIENTS, in recipe-card order. The card and the
 *                               'shelf:*' button faces are drawn from these sprites.
 *   Bakery.recipeCard(done) -> {c, w, h}
 *                               the picture recipe, 0.62 u x 0.17 u: a wood-framed paper
 *                               held by two pins, 5 slots in a row (flour, sugar, two
 *                               eggs, milk, butter) and under each picture, in clear paper, a
 *                               star; the first `done` (0..6) stars are filled (one per
 *                               step: the egg slot has two). All 7 are cached. Kitchen
 *                               scales it and hangs it across the top of the window.
 *   Bakery.bowl(fill) -> {c, w, h, rim, rx}
 *                               the mixing bowl from the front, 0.3 u x 0.24 u, ANCHORED
 *                               AT BOTTOM CENTER; fill 0..6 (the batter after each step,
 *                               rising above the rim: the white flour, the sugar's
 *                               sparkles, one yolk, two yolks, smooth with the milk,
 *                               golden with the butter; all cached). rim: CSS px from the
 *                               top to the rim's center; rx: the rim's half width.
 *   Bakery.spoon() -> {c, w, h} a wooden spoon standing up, 0.06 u x 0.24 u, its tip at
 *                               the bottom center (the scene turns it around that point).
 *   Bakery.pan(size, full) -> {c, w, h}
 *                               a round cake tin (teal enamel), bottom center, size 'big'
 *                               (0.25 u wide), 'mid' (0.191 u), 'small' (0.14 u): the
 *                               tiers' width ratios; full: batter on top.
 *   Bakery.ovenCake(p) -> {c, w, h}
 *                               the oven's round window with the cake inside, CENTERED on
 *                               the oven door (0.38 h above the oven's anchor), a hair
 *                               smaller than the window so the oven's ink ring shows;
 *                               p 0..1 from batter to risen and golden (6 steps cached).
 *   Bakery.creamStamp(color) -> {c, r}
 *                               a soft round blob of cream, radius r CSS px (c is
 *                               2r x 2r at DPR). color 'pink'|'choc'|'lemon'|'mint'.
 *                               The scene stamps it along the finger's path, about
 *                               every 0.35 r, so it must look good piled up.
 *   Bakery.topping(kind) -> {c, w, h}
 *                               ANCHORED AT THE CENTER, about 0.07 u across. kind
 *                               'strawberry'|'chocdrop'|'sprinkles'|'flower'|'star'|'candle'.
 *   Bakery.icon(id) -> {c, r}
 *                               a round button face of radius r = 0.1 u (c is 2r x 2r at
 *                               DPR, the disc filling it), drawn scaled to the button's
 *                               radius (about 0.06..0.1 min(W, H)). id: 'tiers:1|2|3' (a
 *                               stack of 1, 2 or 3 tiers; one tier is the heart),
 *                               'shelf:<ingredient>', 'cream:<color>', 'top:<kind>', 'bell'.
 *   Bakery.SHAPES ['round', 'heart'], Bakery.TIERS ['big', 'mid', 'small'],
 *   Bakery.INGREDIENTS, Bakery.CREAMS, Bakery.TOPPINGS   the lists above, in button order
 */
(function () {
  'use strict';

  var Art = window.Art, PAL = Art.PAL;
  var TAU = Math.PI * 2;

  var SHAPES = ['round', 'heart'];
  var CREAMS = ['pink', 'choc', 'lemon', 'mint'];
  var TOPPINGS = ['strawberry', 'chocdrop', 'sprinkles', 'flower', 'star', 'candle'];
  var COUNTER = 0.62;
  var C = {
    wall: '#fdeee6', wallDeep: '#f6cfd3', rib: '#eea9b7',
    wood: '#dba06f', woodDeep: '#a9693f', woodTop: '#f3cfa6',
    cloth: PAL.mushroom, clothDeep: PAL.mushroomDeep,
    sponge: '#f7dba3', spongeTop: '#fcebc6', spongeDeep: '#d9a865', jam: '#ef8fa8', filling: '#fff6e4',
    plate: '#fdfcf8', plateDeep: '#b9c4d6',
    oven: '#f39a58', ovenDeep: '#c9642c', ovenDark: '#5a2f2a', ovenGlow: '#ffc76a',
    gold: '#f8dd6c', goldDeep: '#d9a326',
    sky: '#bfe4f4', button: '#fffaf0'
  };
  // [fill, deep, light]
  var CREAM = {
    pink: ['#fbb4cf', '#ee7fa9', '#ffe1ec'], choc: ['#b07850', '#7f4d30', '#d8a67e'],
    lemon: ['#fbe98c', '#eac544', '#fff7c8'], mint: ['#b5e8cf', '#74c79e', '#e2f8ec']
  };

  var u = 100, dpr = 1, S = null;
  var roomKey = '', roomC = null;
  var seed = 1;

  // ---------------------------------------------------------------- helpers
  // a canvas of w x h CSS px at dpr, with its context scaled to CSS px
  function paint(w, h) {
    var c = Art.makeCanvas(w * dpr, h * dpr);
    c.lw = w; c.lh = h;
    var g = c.getContext('2d');
    g.scale(c.width / w, c.height / h);
    g.lineJoin = 'round'; g.lineCap = 'round';
    return { c: c, g: g, w: w, h: h };
  }
  function lw(k) { return Math.max(1, u * 0.008 * (k || 1)); }
  // Paints on a transparent layer the size of s, then lays it on s: a piece can
  // grain its own fill and ink its own outline without touching the others.
  function layer(s, fn) {
    var c = Art.makeCanvas(s.c.width, s.c.height);
    c.lw = s.w; c.lh = s.h;
    var g = c.getContext('2d');
    g.setTransform(s.g.getTransform());
    g.lineJoin = 'round'; g.lineCap = 'round';
    fn(g, c);
    s.g.save(); s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.drawImage(c, 0, 0); s.g.restore();
  }
  // the hand-drawn ink line: stroked twice, the second pass thinner and a hair off
  function inkPath(g, path, w) {
    Art.ink(g, w);
    path(g); g.stroke();
    g.save();
    g.translate(w * 0.22, -w * 0.18);
    g.lineWidth = w * 0.6;
    path(g); g.stroke();
    g.restore();
  }
  // One painted piece: pencil fill, lighter spots, grain, ink outline.
  // path(g) begins its own path. o: {ink (line width factor, 0 for none), grain,
  // around (true for a union of sub-paths: the line goes around all of them),
  // inside(g) (clipped, under the grain), over(g) (clipped, over the grain), top(g)}
  function piece(s, path, fill, deep, o) {
    o = o || {};
    layer(s, function (g, c) {
      path(g); g.fillStyle = fill; g.fill();
      if (o.inside) { g.save(); path(g); g.clip(); o.inside(g); g.restore(); }
      if (deep) Art.pencil(c, deep, seed++, o.grain === undefined ? 0.8 : o.grain);
      if (o.over) { g.save(); path(g); g.clip(); o.over(g); g.restore(); }
      if (o.ink !== 0) {
        if (o.around) {
          g.save();
          g.globalCompositeOperation = 'destination-over';
          Art.ink(g, lw(o.ink || 1) * 2);
          path(g); g.stroke();
          g.restore();
        } else inkPath(g, path, lw(o.ink || 1));
      }
      if (o.top) o.top(g);
    });
  }
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
  function dot(g, x, y, r, fill) { circle(g, x, y, r); g.fillStyle = fill; g.fill(); }
  function rrect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  // a window like the mushroom houses': round on top (radius R), soft corners below
  function archPath(g, x, y, w, h, R, rb) {
    R = Math.min(R, w / 2, h); rb = Math.min(rb, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x, y + R);
    g.arcTo(x, y, x + R, y, R);
    g.arcTo(x + w, y, x + w, y + R, R);
    g.arcTo(x + w, y + h, x + w - rb, y + h, rb);
    g.arcTo(x, y + h, x, y + h - rb, rb);
    g.closePath();
  }
  function starPath(g, x, y, R, rot) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = rot - Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.52 : R;
      if (i) g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  }
  // adds a heart to the current path (no beginPath)
  function heartSub(g, cx, top, w, h) {
    g.moveTo(cx, top + h * 0.24);
    g.bezierCurveTo(cx - w * 0.06, top - h * 0.04, cx - w * 0.5, top - h * 0.04, cx - w * 0.5, top + h * 0.3);
    g.bezierCurveTo(cx - w * 0.5, top + h * 0.6, cx - w * 0.14, top + h * 0.8, cx, top + h);
    g.bezierCurveTo(cx + w * 0.14, top + h * 0.8, cx + w * 0.5, top + h * 0.6, cx + w * 0.5, top + h * 0.3);
    g.bezierCurveTo(cx + w * 0.5, top - h * 0.04, cx + w * 0.06, top - h * 0.04, cx, top + h * 0.24);
    g.closePath();
  }
  // a soft light (or tinted) spot
  function spot(g, x, y, r, rgb, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function light(g, x, y, r, a) { spot(g, x, y, r, '255,255,255', a === undefined ? 0.4 : a); }
  // the mural's white dotted trim: n dots along pt(t), t 0..1
  function dotsAlong(g, pt, n, r, fill) {
    g.fillStyle = fill || 'rgba(255,255,255,0.92)';
    for (var i = 0; i < n; i++) {
      var p = pt(n > 1 ? i / (n - 1) : 0.5);
      g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.fill();
    }
  }
  function quadPt(a, b, c) {
    return function (t) { var m = 1 - t; return [m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c[1]]; };
  }
  function shine(g, x, y, r, rot) {
    ell(g, x, y, r, r * 0.55, rot === undefined ? -0.6 : rot);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
  }

  // ------------------------------------------------------------------- room
  function windowRect(W, H) {
    // in portrait the frame clears #home and #mute (about 80 px tall at the top right)
    var top = H > W ? Math.max(0.12 * H, 100) : Math.max(0.07 * H, 60), ct = COUNTER * H;
    var w = Math.min(0.56 * W, 0.9 * u);
    var h = Math.max(u * 0.12, Math.min(0.22 * H, 0.4 * u, ct - 0.36 * u - top));
    return { x: W / 2 - w / 2, y: top, w: w, h: h };
  }
  // The window: the mushroom house's round-topped window, a gold frame with the
  // white dotted trim, the sky outside, and a sill the saved cakes stand on.
  function windowSprite(r) {
    var f = u * 0.032, m = f * 3.2, s = paint(r.w + 2 * m, r.h + 2 * m), g = s.g;
    var R = Math.min(r.w / 2, r.h * 0.62), tall = r.h > u * 0.25;
    g.translate(m, m);
    piece(s, function (g) { archPath(g, -f, -f, r.w + 2 * f, r.h + 2 * f, R + f, u * 0.035 + f); }, C.gold, C.goldDeep, {
      ink: 1.3,
      inside: function (g) { light(g, r.w * 0.3, 0, r.w * 0.5, 0.35); }
    });
    piece(s, function (g) { archPath(g, 0, 0, r.w, r.h, R, u * 0.035); }, C.sky, PAL.cloudDeep, {
      grain: 0.45,
      inside: function (g) {
        var sky = g.createLinearGradient(0, 0, 0, r.h);
        sky.addColorStop(0, '#a9daf0'); sky.addColorStop(1, '#eaf6fb');
        g.fillStyle = sky; g.fillRect(-f, -f, r.w + 2 * f, r.h + 2 * f);
        // puffy clouds
        var cr = Math.min(r.h * 0.16, r.w * 0.07);
        [[0.24, 0.3, 1], [0.74, 0.2, 0.75]].forEach(function (q) {
          var x = r.w * q[0], y = r.h * q[1], k = cr * q[2];
          g.fillStyle = 'rgba(255,255,255,0.95)';
          [[-1.1, 0.25, 0.75], [-0.25, -0.3, 1], [0.7, 0, 0.85], [1.4, 0.3, 0.6]].forEach(function (b) {
            g.beginPath(); g.arc(x + b[0] * k, y + b[1] * k, b[2] * k, 0, TAU); g.fill();
          });
          g.fillRect(x - 1.5 * k, y + 0.2 * k, 3.2 * k, 0.7 * k);
        });
        // a green hill and the pink cap of the next mushroom house
        g.fillStyle = PAL.leaf;
        g.beginPath(); g.ellipse(r.w * 0.3, r.h * 1.16, r.w * 0.62, r.h * 0.42, 0, 0, TAU); g.fill();
        g.fillStyle = '#9bd68f';
        g.beginPath(); g.ellipse(r.w * 0.85, r.h * 1.2, r.w * 0.5, r.h * 0.4, 0, 0, TAU); g.fill();
      },
      over: function (g) {
        // the sun's light on the glass
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = lw(2.2);
        g.beginPath(); g.moveTo(r.w * 0.08, r.h * 0.55); g.lineTo(r.w * 0.08 + r.h * 0.22, r.h * 0.2); g.stroke();
      }
    });
    // the cross bars of the mural's windows, above the cakes
    if (tall) {
      piece(s, function (g) {
        var b = f * 0.5, y = r.h * 0.36;
        g.beginPath();
        g.rect(0, y - b / 2, r.w, b);
        g.rect(r.w / 2 - b / 2, 0, b, y);
      }, C.gold, C.goldDeep, {});
    }
    // white dotted trim around the frame
    var n = Math.max(8, Math.round((r.w + 2 * r.h) / (u * 0.045)));
    var per = [];             // the frame's middle line, sampled
    (function () {
      var x0 = -f / 2, y0 = -f / 2, w = r.w + f, h = r.h + f, Rr = Math.min(R + f / 2, w / 2), i, a;
      for (i = 0; i <= 8; i++) per.push([x0, y0 + h - (h - Rr) * i / 8]);
      for (i = 1; i <= 10; i++) { a = Math.PI + (Math.PI / 2) * i / 10; per.push([x0 + Rr + Math.cos(a) * Rr, y0 + Rr + Math.sin(a) * Rr]); }
      for (i = 1; i <= 8; i++) per.push([x0 + Rr + (w - 2 * Rr) * i / 8, y0]);
      for (i = 1; i <= 10; i++) { a = -Math.PI / 2 + (Math.PI / 2) * i / 10; per.push([x0 + w - Rr + Math.cos(a) * Rr, y0 + Rr + Math.sin(a) * Rr]); }
      for (i = 1; i <= 8; i++) per.push([x0 + w, y0 + Rr + (h - Rr) * i / 8]);
    })();
    var len = [0], i;
    for (i = 1; i < per.length; i++) len.push(len[i - 1] + Math.hypot(per[i][0] - per[i - 1][0], per[i][1] - per[i - 1][1]));
    dotsAlong(g, function (t) {
      var d = t * len[len.length - 1], k = 1;
      while (k < len.length - 1 && len[k] < d) k++;
      var q = (d - len[k - 1]) / ((len[k] - len[k - 1]) || 1);
      return [per[k - 1][0] + (per[k][0] - per[k - 1][0]) * q, per[k - 1][1] + (per[k][1] - per[k - 1][1]) * q];
    }, n, f * 0.17);
    // the sill
    piece(s, function (g) { rrect(g, -f * 2.2, r.h + f * 0.35, r.w + f * 4.4, f * 1.25, f * 0.6); }, C.wood, C.woodDeep, {
      ink: 1.2,
      inside: function (g) { g.fillStyle = C.woodTop; g.fillRect(-f * 3, r.h, r.w + f * 6, f * 0.8); }
    });
    return { s: s, m: m };
  }
  // the shelf with three jars of sprinkles
  function shelfSprite(sw) {
    var jh = u * 0.085, p = u * 0.02, s = paint(sw + 2 * p, jh + u * 0.07 + 2 * p), g = s.g, i;
    g.translate(p, p + jh + u * 0.012);
    var cols = [[CREAM.pink[0], CREAM.pink[1]], [CREAM.lemon[0], CREAM.lemon[1]], [CREAM.mint[0], CREAM.mint[1]]];
    var lids = [PAL.roof, PAL.orange, PAL.river];
    for (i = 0; i < 3; i++) {
      (function (i) {
        var x = sw * (0.2 + i * 0.3), jw = Math.min(u * 0.06, sw * 0.24);
        piece(s, function (g) { rrect(g, x - jw / 2, -jh * 0.82, jw, jh * 0.82, jw * 0.3); }, '#f8fbfc', PAL.cloudDeep, {
          grain: 0.3,
          inside: function (g) {
            g.fillStyle = cols[i][0]; g.fillRect(x - jw, -jh * 0.55, 2 * jw, jh);
            var rnd = Art.rng(31 + i);
            for (var k = 0; k < 14; k++) dot(g, x + (rnd() - 0.5) * jw, -rnd() * jh * 0.5, jw * 0.07, k % 2 ? cols[i][1] : '#ffffff');
          },
          over: function (g) {
            g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = lw(1);
            g.beginPath(); g.moveTo(x - jw * 0.28, -jh * 0.66); g.lineTo(x - jw * 0.28, -jh * 0.3); g.stroke();
          }
        });
        piece(s, function (g) { rrect(g, x - jw * 0.58, -jh, jw * 1.16, jh * 0.24, jh * 0.08); }, lids[i], null, { ink: 0.9 });
      })(i);
    }
    piece(s, function (g) { rrect(g, 0, 0, sw, u * 0.03, u * 0.012); }, C.wood, C.woodDeep, {
      ink: 1.1,
      inside: function (g) { g.fillStyle = C.woodTop; g.fillRect(0, 0, sw, u * 0.01); }
    });
    // two round brackets
    [0.16, 0.84].forEach(function (k) {
      piece(s, function (g) { g.beginPath(); g.arc(sw * k, u * 0.03, u * 0.022, 0, Math.PI); g.closePath(); }, C.wood, C.woodDeep, { ink: 0.9 });
    });
    return { s: s, p: p, dy: p + jh + u * 0.012 };
  }
  function room(W, H) {
    var key = W + 'x' + H + 'x' + u + 'x' + dpr;
    if (roomC && roomKey === key) return roomC;
    var s = paint(W, H), g = s.g, i, ct = COUNTER * H;
    // the inside of the pink mushroom cap: a cream-pink wall, lighter in the middle
    var gr = g.createLinearGradient(0, 0, 0, ct);
    gr.addColorStop(0, C.wallDeep); gr.addColorStop(0.45, C.wall); gr.addColorStop(1, '#fbe1e0');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    light(g, W / 2, ct * 0.5, Math.max(W, ct) * 0.6, 0.45);
    var side = g.createLinearGradient(0, 0, W, 0);
    side.addColorStop(0, 'rgba(234,132,147,0.3)'); side.addColorStop(0.22, 'rgba(234,132,147,0)');
    side.addColorStop(0.78, 'rgba(234,132,147,0)'); side.addColorStop(1, 'rgba(234,132,147,0.3)');
    g.fillStyle = side; g.fillRect(0, 0, W, H);
    // the cap's ribs curve down the wall from the top, as on the mural's mushroom
    var ribs = [], nr = W > H ? 9 : 5;
    for (i = 0; i < nr; i++) {
      var k = (i - (nr - 1) / 2) / ((nr - 1) / 2);
      ribs.push(quadPt([W / 2 + k * W * 0.2, -ct * 0.15], [W / 2 + k * W * 0.52, ct * 0.3], [W / 2 + k * W * 0.6, ct * 1.05]));
    }
    g.strokeStyle = 'rgba(232,150,168,0.55)'; g.lineWidth = lw(1.3);
    ribs.forEach(function (pt) {
      g.beginPath();
      for (var q = 0; q <= 24; q++) { var p = pt(q / 24); if (q) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
      g.stroke();
    });
    Art.pencil(s.c, '#e9a3b3', 7, 0.55);
    // white dotted trims beside the ribs
    ribs.forEach(function (pt) {
      dotsAlong(g, function (t) { var p = pt(t); return [p[0] + u * 0.016, p[1]]; }, Math.round(ct * 1.2 / (u * 0.05)), u * 0.006, 'rgba(255,255,255,0.85)');
    });
    // the window
    var r = windowRect(W, H), win = windowSprite(r);
    g.drawImage(win.s.c, r.x - win.m, r.y - win.m, win.s.w, win.s.h);
    // shelf on the left, above the oven
    var sy = Math.min(0.4 * H, ct - 0.38 * u), sx = Math.max(0.02 * W, 4), sw = Math.min(0.22 * W, 0.4 * u);
    var sh = shelfSprite(sw);
    g.drawImage(sh.s.c, sx - sh.p, sy - sh.dy, sh.s.w, sh.s.h);
    roomKey = key; roomC = s.c;
    return roomC;
  }

  // ---------------------------------------------------------------- sprites
  // The wooden counter with a pink cloth along its edge. Its top edge is the counter top.
  function counter() {
    var s = paint(3 * u, u), g = s.g, w = s.w, h = s.h, i;
    var topH = u * 0.036, hang = u * 0.03, sc = u * 0.075, sd = u * 0.034;
    // the wooden front: planks
    g.fillStyle = C.wood; g.fillRect(0, 0, w, h);
    var sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(169,105,63,0.45)'); sh.addColorStop(0.25, 'rgba(169,105,63,0)'); sh.addColorStop(1, 'rgba(169,105,63,0.25)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    var rnd = Art.rng(5);
    for (i = 0; i < 14; i++) light(g, rnd() * w, u * 0.2 + rnd() * h, u * (0.12 + rnd() * 0.12), 0.16);
    Art.pencil(s.c, C.woodDeep, 3, 0.75);
    g.strokeStyle = 'rgba(122,72,40,0.55)'; g.lineWidth = lw(0.9);
    var step = u * 0.2;
    for (i = 0; i * step < w; i++) {
      var x = (i + 0.5) * step + (rnd() - 0.5) * u * 0.01;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * u * 0.01, h); g.stroke();
      // a little wood grain: a knot or a wavy line on some planks
      if (i % 3 === 1) {
        var ky = u * (0.3 + rnd() * 0.55), kx = x + step * 0.5;
        g.beginPath(); g.ellipse(kx, ky, u * 0.012, u * 0.02, 0, 0, TAU); g.stroke();
        g.beginPath(); g.ellipse(kx, ky, u * 0.026, u * 0.045, 0, 0, TAU); g.stroke();
      } else if (i % 3 === 2) {
        var wy = u * (0.25 + rnd() * 0.5);
        g.beginPath(); g.moveTo(x + step * 0.3, wy); g.quadraticCurveTo(x + step * 0.42, wy + u * 0.08, x + step * 0.36, wy + u * 0.17); g.stroke();
      }
    }
    // the pink cloth: a band with a scalloped hem and the white dotted trim
    function cloth(g) {
      g.beginPath();
      g.moveTo(-sc, topH - 1);
      g.lineTo(w + sc, topH - 1);
      g.lineTo(w + sc, topH + hang);
      for (var x = w + sc; x > -sc; x -= sc) g.quadraticCurveTo(x - sc / 2, topH + hang + sd * 2, x - sc, topH + hang);
      g.closePath();
    }
    piece(s, cloth, C.cloth, C.clothDeep, {
      ink: 1.2,
      inside: function (g) { for (var x = 0; x < w + sc; x += sc) light(g, x + sc * 0.5 - (w + sc) % sc, topH + hang * 0.9, sc * 0.5, 0.35); },
      over: function (g) {
        g.fillStyle = 'rgba(255,255,255,0.92)';
        for (var x = w + sc; x > -sc; x -= sc) {
          var pt = quadPt([x, topH + hang - sd * 0.42], [x - sc / 2, topH + hang + sd * 1.25], [x - sc, topH + hang - sd * 0.42]);
          for (var q = 0; q < 5; q++) { var p = pt((q + 0.5) / 5); g.beginPath(); g.arc(p[0], p[1], u * 0.0055, 0, TAU); g.fill(); }
        }
      }
    });
    // the counter top
    piece(s, function (g) { g.beginPath(); g.rect(-u, 0, w + 2 * u, topH); }, C.woodTop, C.wood, {
      ink: 1.2, grain: 0.6,
      inside: function (g) { g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, 0, w, topH * 0.4); }
    });
    return s;
  }
  // A round, friendly oven: a warm-orange dome on little feet, a round door with
  // a window (centered 0.38 h above the bottom), two knobs and a short chimney.
  // Its measures, shared with ovenCake(): the sprite's size in u, the door's center
  // (from the top, of h) and radius (of w), the glass's radius (of the door's).
  var OVEN = { w: 0.3, h: 0.34, doorY: 0.62, doorR: 0.27, glass: 0.7 };
  function oven() {
    var s = paint(OVEN.w * u, OVEN.h * u), w = s.w, h = s.h;
    var cx = w / 2, dy = h * OVEN.doorY, dr = w * OVEN.doorR;
    // chimney
    piece(s, function (g) { rrect(g, cx - w * 0.09, h * 0.02, w * 0.18, h * 0.14, w * 0.03); }, '#c98a6a', C.ovenDeep, {});
    piece(s, function (g) { rrect(g, cx - w * 0.13, h * 0.012, w * 0.26, h * 0.055, w * 0.03); }, C.ovenDark, null, { ink: 0.9 });
    // feet
    [0.2, 0.8].forEach(function (k) {
      piece(s, function (g) { rrect(g, w * k - w * 0.07, h * 0.9, w * 0.14, h * 0.09, w * 0.04); }, C.ovenDark, null, { ink: 0.9 });
    });
    // the dome
    function dome(g) {
      g.beginPath();
      g.moveTo(w * 0.07, h * 0.95);
      g.bezierCurveTo(w * 0.0, h * 0.72, w * 0.02, h * 0.1, cx, h * 0.1);
      g.bezierCurveTo(w * 0.98, h * 0.1, w * 1.0, h * 0.72, w * 0.93, h * 0.95);
      g.quadraticCurveTo(cx, h * 0.985, w * 0.07, h * 0.95);
      g.closePath();
    }
    piece(s, dome, C.oven, C.ovenDeep, {
      ink: 1.3,
      inside: function (g) {
        light(g, w * 0.32, h * 0.3, w * 0.36, 0.45);
        spot(g, w * 0.8, h * 0.9, w * 0.5, '201,100,44', 0.5);
      },
      over: function (g) {
        // white dotted trim around the door and along the base
        dotsAlong(g, function (t) { var a = t * TAU; return [cx + Math.cos(a) * dr * 1.24, dy + Math.sin(a) * dr * 1.24]; }, 23, w * 0.014);
      }
    });
    // the door: a dark ring, the warm window
    piece(s, function (g) { circle(g, cx, dy, dr); }, C.ovenDark, null, { ink: 1.1 });
    piece(s, function (g) { circle(g, cx, dy, dr * OVEN.glass); }, '#f7a94e', '#d9742c', {
      ink: 0.9, grain: 0.5,
      inside: function (g) {
        spot(g, cx, dy + dr * 0.25, dr * 0.75, '255,232,150', 0.95);
      },
      over: function (g) {
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = lw(1.1);
        g.beginPath(); g.arc(cx, dy, dr * 0.5, Math.PI * 1.05, Math.PI * 1.4); g.stroke();
      }
    });
    // the handle, on top of the door
    piece(s, function (g) { rrect(g, cx - dr * 0.5, dy - dr * 1.02, dr, dr * 0.2, dr * 0.1); }, '#fbf3e4', '#c9aa78', { ink: 0.9 });
    // two knobs
    [-1, 1].forEach(function (sd) {
      piece(s, function (g) { circle(g, cx + sd * w * 0.2, h * 0.24, w * 0.045); }, sd < 0 ? '#fbf3e4' : C.gold, null, { ink: 0.9 });
    });
    return s;
  }
  // The friend's stool: a little mushroom, pink cap with white dots.
  function stool() {
    var s = paint(0.22 * u, 0.16 * u), w = s.w, h = s.h;
    piece(s, function (g) {
      g.beginPath();
      g.moveTo(w * 0.36, h * 0.4);
      g.bezierCurveTo(w * 0.38, h * 0.7, w * 0.26, h * 0.86, w * 0.26, h * 0.97);
      g.lineTo(w * 0.74, h * 0.97);
      g.bezierCurveTo(w * 0.74, h * 0.86, w * 0.62, h * 0.7, w * 0.64, h * 0.4);
      g.closePath();
    }, '#f6d9b8', '#c98a5c', {});
    piece(s, function (g) {
      g.beginPath();
      g.moveTo(w * 0.04, h * 0.42);
      g.bezierCurveTo(w * 0.02, h * 0.02, w * 0.98, h * 0.02, w * 0.96, h * 0.42);
      g.quadraticCurveTo(w * 0.5, h * 0.62, w * 0.04, h * 0.42);
      g.closePath();
    }, PAL.mushroom, PAL.mushroomDeep, {
      ink: 1.1,
      inside: function (g) { light(g, w * 0.35, h * 0.15, w * 0.3, 0.4); },
      over: function (g) {
        dotsAlong(g, quadPt([w * 0.1, h * 0.39], [w * 0.5, h * 0.56], [w * 0.9, h * 0.39]), 13, w * 0.016);
        [[0.3, 0.2, 0.05], [0.55, 0.14, 0.04], [0.74, 0.25, 0.045]].forEach(function (q) { dot(g, w * q[0], h * q[1], w * q[2], 'rgba(255,255,255,0.9)'); });
      }
    });
    return s;
  }
  // The counter bell: small and golden, so it never hides who stands behind it.
  function bell() {
    var s = paint(0.11 * u, 0.11 * u), w = s.w, h = s.h;
    piece(s, function (g) { ell(g, w / 2, h * 0.9, w * 0.4, h * 0.08); }, '#c98a5c', C.woodDeep, { ink: 0.9 });
    piece(s, function (g) { circle(g, w / 2, h * 0.33, w * 0.075); }, C.gold, null, { ink: 0.8 });
    piece(s, function (g) {
      g.beginPath();
      g.moveTo(w * 0.17, h * 0.86);
      g.bezierCurveTo(w * 0.17, h * 0.3, w * 0.83, h * 0.3, w * 0.83, h * 0.86);
      g.closePath();
    }, C.gold, C.goldDeep, {
      ink: 0.9,
      inside: function (g) { spot(g, w * 0.75, h * 0.85, w * 0.4, '217,163,38', 0.7); },
      over: function (g) {
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = lw(1.2);
        g.beginPath(); g.arc(w * 0.5, h * 0.84, w * 0.26, Math.PI * 1.12, Math.PI * 1.4); g.stroke();
      }
    });
    return s;
  }
  // A thought cloud; two small puffs lead down to the anchor at the bottom center.
  function wishBubble() {
    var s = paint(0.28 * u, 0.28 * u), w = s.w, h = s.h;
    var cx = w * 0.5, cy = h * 0.4, R = h * 0.3, n = 9;
    function cloud(g) {
      g.beginPath();
      g.moveTo(cx + R, cy); g.arc(cx, cy, R, 0, TAU);
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU + 0.3, r = R * (0.3 + 0.05 * (i % 3));
        g.moveTo(cx + Math.cos(a) * R * 0.92 + r, cy + Math.sin(a) * R * 0.92);
        g.arc(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92, r, 0, TAU);
      }
    }
    piece(s, cloud, '#ffffff', PAL.cloud, {
      around: true, ink: 1.1, grain: 0.5,
      inside: function (g) {
        var gr = g.createRadialGradient(cx, cy, R * 0.75, cx, cy, R * 1.35);
        gr.addColorStop(0, 'rgba(166,214,238,0)'); gr.addColorStop(1, 'rgba(166,214,238,0.75)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
    });
    piece(s, function (g) { circle(g, w * 0.6, h * 0.83, h * 0.05); }, '#ffffff', PAL.cloud, { ink: 0.9, grain: 0.4 });
    piece(s, function (g) { circle(g, w * 0.53, h * 0.945, h * 0.03); }, '#ffffff', PAL.cloud, { ink: 0.8, grain: 0.4 });
    return s;
  }

  // ------------------------------------------------------------------ tiers
  // [rx, ry, side] in u: the half width, the half height of the top and bottom
  // ellipses and the side's height of a round tier seen from the front
  var TIER = { big: [0.17, 0.04, 0.1], mid: [0.13, 0.032, 0.09], small: [0.095, 0.025, 0.08] };
  var TIERS = ['big', 'mid', 'small'];
  // one round tier seen from the front: adds its outline to the current path
  function tierSub(g, cx, top, bot, rx, ry) {
    g.moveTo(cx - rx, top);
    g.ellipse(cx, top, rx, ry, 0, Math.PI, TAU);
    g.lineTo(cx + rx, bot);
    g.ellipse(cx, bot, rx, ry, 0, 0, Math.PI);
    g.closePath();
  }
  // The measures of a tier, in CSS px of its canvas.
  function tierGeom(size, shape) {
    var q = TIER[size], m = u * 0.014, rx = q[0] * u, ry = q[1] * u, sd = q[2] * u;
    if (shape === 'heart') {
      var hw = 2 * rx, hh = hw * 0.66, dep = sd * 0.5;
      return { heart: true, m: m, w: hw + 2 * m, h: hh + dep + 2 * m, cx: m + rx, hw: hw, hh: hh, dep: dep,
        top: m + hh * 0.45, bot: m + dep + hh * 0.62 };
    }
    return { m: m, w: 2 * rx + 2 * m, h: 2 * ry + sd + 2 * m, cx: m + rx, rx: rx, ry: ry, top: m + ry, bot: m + ry + sd };
  }
  // the tier's outline (top and sides) in CSS px, scaled by k
  function tierPath(g, G, k) {
    g.save(); g.scale(k, k);
    if (G.heart) {
      heartSub(g, G.cx, G.m, G.hw, G.hh);
      heartSub(g, G.cx, G.m + G.dep, G.hw, G.hh);
    } else tierSub(g, G.cx, G.top, G.bot, G.rx, G.ry);
    g.restore();
  }
  function tier(size, shape) {
    var G = tierGeom(size, shape), s = paint(G.w, G.h), w = s.w, h = s.h;
    function all(g) { g.beginPath(); tierPath(g, G, 1); }
    piece(s, all, C.sponge, C.spongeDeep, {
      around: true, ink: 1,
      inside: function (g) {
        if (G.heart) {
          g.fillStyle = '#eec483'; g.fillRect(0, 0, w, h);                  // the side
          g.fillStyle = C.filling;
          g.beginPath(); heartSub(g, G.cx, G.m + G.dep * 0.62, G.hw, G.hh); g.fill();
          g.fillStyle = '#eec483';
          g.beginPath(); heartSub(g, G.cx, G.m + G.dep * 0.36, G.hw, G.hh); g.fill();
          g.fillStyle = C.spongeTop;
          g.beginPath(); heartSub(g, G.cx, G.m, G.hw, G.hh); g.fill();
          light(g, w * 0.3, h * 0.25, w * 0.3, 0.45);
          return;
        }
        var sd = g.createLinearGradient(G.cx - G.rx, 0, G.cx + G.rx, 0);
        sd.addColorStop(0, '#f1cb8c'); sd.addColorStop(0.35, C.sponge); sd.addColorStop(1, '#eec483');
        g.fillStyle = sd; g.fillRect(0, 0, w, h);
        // the filling: a band of cream with a line of jam, around the middle
        var my = (G.top + G.bot) / 2 + G.ry * 0.5, bh = Math.max(2, u * 0.014);
        g.beginPath();
        g.ellipse(G.cx, my - bh / 2, G.rx, G.ry, 0, 0, Math.PI);
        g.ellipse(G.cx, my + bh / 2, G.rx, G.ry, 0, Math.PI, 0, true);
        g.closePath();
        g.fillStyle = C.filling; g.fill();
        g.strokeStyle = C.jam; g.lineWidth = bh * 0.4;
        g.beginPath(); g.ellipse(G.cx, my, G.rx, G.ry, 0, 0, Math.PI); g.stroke();
        g.fillStyle = C.spongeTop;
        g.beginPath(); g.ellipse(G.cx, G.top, G.rx, G.ry, 0, 0, TAU); g.fill();
        light(g, G.cx - G.rx * 0.4, G.top, G.rx * 0.6, 0.4);
      },
      over: function (g) {
        Art.ink(g, lw(0.6));
        g.globalAlpha = 0.75;
        g.beginPath();
        if (G.heart) heartSub(g, G.cx, G.m, G.hw, G.hh);
        else g.ellipse(G.cx, G.top, G.rx, G.ry, 0, 0, Math.PI);
        g.stroke();
        g.globalAlpha = 1;
      }
    });
    var out = { c: s.c, w: w, h: h, top: G.top, bot: G.bot };
    out.clip = function (cg) { cg.beginPath(); tierPath(cg, G, s.c.width / w); cg.clip(); };
    return out;
  }
  // The cake plate: white, a blue line inside its rim.
  function plate() {
    var s = paint(0.46 * u, 0.1 * u), w = s.w, h = s.h;
    piece(s, function (g) { ell(g, w / 2, h * 0.5, w * 0.48, h * 0.36); }, C.plate, C.plateDeep, {
      ink: 0.9, grain: 0.5,
      over: function (g) {
        g.strokeStyle = 'rgba(98,174,214,0.7)'; g.lineWidth = lw(0.6);
        g.beginPath(); g.ellipse(w / 2, h * 0.5, w * 0.43, h * 0.29, 0, 0, TAU); g.stroke();
      }
    });
    return s;
  }

  // ---------------------------------------------------------------- kitchen
  var INGREDIENTS = ['flour', 'sugar', 'egg', 'milk', 'butter'];
  // the batter's color after each recipe step (1..6): flour, sugar, the two eggs,
  // milk, butter
  var BATTER = ['#fffdf6', '#fffdf6', '#fff6d8', '#fdeeb4', '#fbe9b0', '#f8dc8c'];
  var BATTER_DEEP = ['#d9cdb4', '#d9cdb4', '#e3c98a', '#e2bf6a', '#e0bb62', '#d9a326'];
  // a closed polygon with soft corners (radius r): begins its own path
  function roundPoly(g, pts, r) {
    var n = pts.length, a = pts[n - 1], b = pts[0];
    g.beginPath();
    g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (var i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      g.arcTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, r);
    }
    g.closePath();
  }
  // The five ingredients, each painted once in a d x d sprite (pencil, grain, ink).
  var ING = {
    // a plump tied sack with a wheat ear on it, and a little cloud of flour
    flour: function (s, d) {
      var sack = '#f6ead2', deep = '#d3b684';
      piece(s, function (g) {
        g.beginPath();
        g.moveTo(d * 0.38, d * 0.3);
        g.bezierCurveTo(d * 0.28, d * 0.2, d * 0.22, d * 0.12, d * 0.3, d * 0.085);
        g.bezierCurveTo(d * 0.36, d * 0.06, d * 0.4, d * 0.1, d * 0.42, d * 0.105);
        g.bezierCurveTo(d * 0.44, d * 0.035, d * 0.52, d * 0.035, d * 0.54, d * 0.105);
        g.bezierCurveTo(d * 0.58, d * 0.07, d * 0.64, d * 0.07, d * 0.67, d * 0.1);
        g.bezierCurveTo(d * 0.72, d * 0.14, d * 0.66, d * 0.22, d * 0.58, d * 0.3);
        g.closePath();
      }, sack, deep, { ink: 0.75, inside: function (g) { spot(g, d * 0.48, d * 0.26, d * 0.16, '169,125,70', 0.45); } });
      piece(s, function (g) {
        g.beginPath();
        g.moveTo(d * 0.36, d * 0.27);
        g.bezierCurveTo(d * 0.17, d * 0.36, d * 0.06, d * 0.62, d * 0.12, d * 0.8);
        g.bezierCurveTo(d * 0.15, d * 0.92, d * 0.3, d * 0.935, d * 0.48, d * 0.935);
        g.bezierCurveTo(d * 0.66, d * 0.935, d * 0.81, d * 0.92, d * 0.84, d * 0.8);
        g.bezierCurveTo(d * 0.9, d * 0.62, d * 0.79, d * 0.36, d * 0.6, d * 0.27);
        g.closePath();
      }, sack, deep, {
        ink: 0.85,
        inside: function (g) {
          spot(g, d * 0.8, d * 0.86, d * 0.4, '169,125,70', 0.4);
          light(g, d * 0.32, d * 0.5, d * 0.26, 0.7);
        },
        over: function (g) {
          // the wheat ear
          var col = '#cf8a2e';
          g.strokeStyle = col; g.lineWidth = Math.max(1, d * 0.03); g.lineCap = 'round';
          g.beginPath(); g.moveTo(d * 0.48, d * 0.86); g.quadraticCurveTo(d * 0.5, d * 0.7, d * 0.48, d * 0.52); g.stroke();
          g.fillStyle = col;
          [0.74, 0.64, 0.54].forEach(function (y) {
            [-1, 1].forEach(function (sd) { ell(g, d * (0.485 + sd * 0.075), d * y, d * 0.036, d * 0.062, sd * 0.6); g.fill(); });
          });
          ell(g, d * 0.48, d * 0.455, d * 0.036, d * 0.062, 0); g.fill();
        }
      });
      // the string
      piece(s, function (g) { rrect(g, d * 0.33, d * 0.235, d * 0.3, d * 0.085, d * 0.04); }, PAL.orange, '#c9642c', { ink: 0.65, grain: 0.5 });
      // the cloud of flour
      piece(s, function (g) {
        g.beginPath();
        [[0.7, 0.87, 0.075], [0.8, 0.8, 0.095], [0.9, 0.86, 0.075]].forEach(function (q) { g.moveTo(d * (q[0] + q[2]), d * q[1]); g.arc(d * q[0], d * q[1], d * q[2], 0, TAU); });
      }, '#ffffff', PAL.cloud, { around: true, ink: 0.6, grain: 0.35 });
      [[0.9, 0.64, 0.03], [0.77, 0.62, 0.022], [0.95, 0.5, 0.02]].forEach(function (q) {
        piece(s, function (g) { circle(g, d * q[0], d * q[1], d * q[2]); }, '#ffffff', null, { ink: 0.4 });
      });
    },
    // a glass jar of sugar with a pink lid, a heart on it, and a sugar cube
    sugar: function (s, d) {
      piece(s, function (g) { circle(g, d * 0.46, d * 0.115, d * 0.07); }, PAL.mushroom, PAL.mushroomDeep, { ink: 0.7 });
      piece(s, function (g) { rrect(g, d * 0.14, d * 0.3, d * 0.64, d * 0.63, d * 0.16); }, '#dff1f8', PAL.cloud, {
        ink: 0.85, grain: 0.3,
        inside: function (g) {
          g.fillStyle = '#fffefa';
          g.beginPath();
          g.moveTo(0, d * 0.5);
          g.bezierCurveTo(d * 0.3, d * 0.4, d * 0.5, d * 0.52, d * 0.8, d * 0.44);
          g.lineTo(d, d); g.lineTo(0, d); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(98,174,214,0.75)'; g.lineWidth = Math.max(1, d * 0.02);
          g.beginPath(); g.moveTo(0, d * 0.5); g.bezierCurveTo(d * 0.3, d * 0.4, d * 0.5, d * 0.52, d * 0.8, d * 0.44); g.stroke();
          spot(g, d * 0.74, d * 0.9, d * 0.3, '98,174,214', 0.4);
        },
        over: function (g) {
          [[0.24, 0.6], [0.66, 0.56], [0.3, 0.84], [0.6, 0.84], [0.7, 0.7]].forEach(function (q) { dot(g, d * q[0], d * q[1], d * 0.016, 'rgba(98,174,214,0.7)'); });
          g.fillStyle = 'rgba(255,255,255,0.85)';
          rrect(g, d * 0.2, d * 0.38, d * 0.05, d * 0.36, d * 0.025); g.fill();
        }
      });
      piece(s, function (g) { g.beginPath(); heartSub(g, d * 0.46, d * 0.57, d * 0.24, d * 0.22); }, PAL.roof, '#a8324a', { ink: 0.55, grain: 0.5 });
      piece(s, function (g) { rrect(g, d * 0.09, d * 0.17, d * 0.74, d * 0.17, d * 0.07); }, PAL.mushroom, PAL.mushroomDeep, {
        ink: 0.8,
        over: function (g) { [0.24, 0.46, 0.68].forEach(function (x) { dot(g, d * x, d * 0.255, d * 0.028, 'rgba(255,255,255,0.92)'); }); }
      });
      piece(s, function (g) {
        g.save(); g.translate(d * 0.8, d * 0.82); g.rotate(-0.22);
        rrect(g, -d * 0.12, -d * 0.11, d * 0.24, d * 0.22, d * 0.055);
        g.restore();
      }, '#ffffff', PAL.cloud, {
        ink: 0.65, grain: 0.4,
        over: function (g) { dot(g, d * 0.77, d * 0.78, d * 0.02, 'rgba(98,174,214,0.7)'); dot(g, d * 0.84, d * 0.86, d * 0.016, 'rgba(98,174,214,0.7)'); }
      });
    },
    // a round egg, a little tilted
    egg: function (s, d) {
      piece(s, function (g) {
        g.save(); g.translate(d * 0.5, d * 0.52); g.rotate(0.14);
        g.beginPath();
        g.moveTo(0, -d * 0.42);
        g.bezierCurveTo(d * 0.22, -d * 0.42, d * 0.34, -d * 0.08, d * 0.34, d * 0.1);
        g.bezierCurveTo(d * 0.34, d * 0.3, d * 0.18, d * 0.41, 0, d * 0.41);
        g.bezierCurveTo(-d * 0.18, d * 0.41, -d * 0.34, d * 0.3, -d * 0.34, d * 0.1);
        g.bezierCurveTo(-d * 0.34, -d * 0.08, -d * 0.22, -d * 0.42, 0, -d * 0.42);
        g.closePath();
        g.restore();
      }, '#fde9cf', '#e0b184', {
        ink: 0.85, grain: 0.6,
        inside: function (g) {
          spot(g, d * 0.72, d * 0.84, d * 0.42, '214,150,96', 0.5);
          light(g, d * 0.4, d * 0.36, d * 0.3, 0.75);
        },
        over: function (g) {
          shine(g, d * 0.38, d * 0.32, d * 0.07);
          [[0.6, 0.5], [0.52, 0.7], [0.68, 0.66]].forEach(function (q) { dot(g, d * q[0], d * q[1], d * 0.016, 'rgba(190,120,70,0.45)'); });
        }
      });
    },
    // a glass bottle of milk with a blue cap and a dotted label
    milk: function (s, d) {
      piece(s, function (g) {
        g.beginPath();
        g.moveTo(d * 0.39, d * 0.15);
        g.lineTo(d * 0.61, d * 0.15);
        g.lineTo(d * 0.61, d * 0.3);
        g.bezierCurveTo(d * 0.61, d * 0.4, d * 0.78, d * 0.42, d * 0.78, d * 0.57);
        g.lineTo(d * 0.78, d * 0.83);
        g.quadraticCurveTo(d * 0.78, d * 0.94, d * 0.67, d * 0.94);
        g.lineTo(d * 0.33, d * 0.94);
        g.quadraticCurveTo(d * 0.22, d * 0.94, d * 0.22, d * 0.83);
        g.lineTo(d * 0.22, d * 0.57);
        g.bezierCurveTo(d * 0.22, d * 0.42, d * 0.39, d * 0.4, d * 0.39, d * 0.3);
        g.closePath();
      }, '#ffffff', PAL.cloud, {
        ink: 0.85, grain: 0.3,
        inside: function (g) {
          g.fillStyle = '#d3ebf5'; g.fillRect(0, 0, d, d * 0.3);          // the empty neck
          g.fillStyle = PAL.cloud; g.fillRect(0, d * 0.56, d, d * 0.24);   // the label
          spot(g, d * 0.8, d * 0.9, d * 0.3, '98,120,170', 0.3);
        },
        over: function (g) {
          g.strokeStyle = 'rgba(98,174,214,0.8)'; g.lineWidth = Math.max(1, d * 0.02);
          g.beginPath(); g.moveTo(d * 0.36, d * 0.3); g.quadraticCurveTo(d * 0.5, d * 0.33, d * 0.64, d * 0.3); g.stroke();
          [0.34, 0.5, 0.66].forEach(function (x) { dot(g, d * x, d * 0.68, d * 0.045, 'rgba(255,255,255,0.95)'); });
          g.fillStyle = 'rgba(255,255,255,0.9)';
          rrect(g, d * 0.275, d * 0.46, d * 0.045, d * 0.08, d * 0.02); g.fill();
        }
      });
      piece(s, function (g) { rrect(g, d * 0.34, d * 0.055, d * 0.32, d * 0.13, d * 0.05); }, PAL.cloudDeep, '#3f86b4', {
        ink: 0.75, over: function (g) { shine(g, d * 0.43, d * 0.1, d * 0.04, 0); }
      });
    },
    // a block of butter on a little dish
    butter: function (s, d) {
      piece(s, function (g) { ell(g, d * 0.5, d * 0.78, d * 0.46, d * 0.14); }, C.plate, C.plateDeep, {
        ink: 0.75, grain: 0.5,
        over: function (g) {
          g.strokeStyle = 'rgba(69,195,193,0.8)'; g.lineWidth = Math.max(1, d * 0.022);
          g.beginPath(); g.ellipse(d * 0.5, d * 0.78, d * 0.4, d * 0.1, 0, 0, TAU); g.stroke();
        }
      });
      var P = [[0.16, 0.44], [0.3, 0.27], [0.84, 0.27], [0.84, 0.58], [0.7, 0.76], [0.16, 0.76]].map(function (q) { return [q[0] * d, q[1] * d]; });
      piece(s, function (g) { roundPoly(g, P, d * 0.06); }, '#f9de6e', '#dba92e', {
        ink: 0.85,
        inside: function (g) {
          g.fillStyle = '#fdf1ae';                                         // the top
          g.beginPath(); g.moveTo(d * 0.16, d * 0.44); g.lineTo(d * 0.3, d * 0.27); g.lineTo(d * 0.84, d * 0.27); g.lineTo(d * 0.7, d * 0.44); g.closePath(); g.fill();
          g.fillStyle = '#efc54c';                                         // the short side
          g.beginPath(); g.moveTo(d * 0.7, d * 0.44); g.lineTo(d * 0.84, d * 0.27); g.lineTo(d * 0.84, d * 0.58); g.lineTo(d * 0.7, d * 0.76); g.closePath(); g.fill();
          light(g, d * 0.36, d * 0.36, d * 0.22, 0.6);
        },
        over: function (g) {
          Art.ink(g, lw(0.5)); g.globalAlpha = 0.6;
          g.beginPath(); g.moveTo(d * 0.19, d * 0.44); g.lineTo(d * 0.7, d * 0.44); g.lineTo(d * 0.82, d * 0.3); g.moveTo(d * 0.7, d * 0.44); g.lineTo(d * 0.7, d * 0.73); g.stroke();
          g.globalAlpha = 1;
          shine(g, d * 0.3, d * 0.55, d * 0.045, -0.2);
        }
      });
    }
  };
  function ingredient(kind) {
    var d = u * 0.13, s = paint(d, d);
    ING[kind](s, d);
    return s;
  }
  // an ingredient drawn on g, centered at (x, y), d across (from its sprite)
  function drawIngredient(g, kind, x, y, d) {
    g.drawImage(S.ing[kind].c, x - d / 2, y - d / 2, d, d);
  }
  // The recipe card: a little wood-framed paper held by two pins. 5 picture slots in
  // a row (the egg slot is wider and holds two eggs), each picture on a soft colored
  // spot, and under each picture, in clear paper, a star, filled as its step is done.
  var CARD = [0.62, 0.17];
  var CARD_TINT = ['#dcf0f8', '#fde0e8', '#fdf2c0', '#dcf0f8', '#e2f4dc'];
  // the slots: [center x, width] of each, and the picture's size
  function cardSlots(w, h) {
    var pad = h * 0.16, wt = [1, 1, 1.55, 1, 1], sum = 5.55, x = pad, out = [];
    for (var i = 0; i < 5; i++) { var sw = (w - 2 * pad) * wt[i] / sum; out.push([x + sw / 2, sw]); x += sw; }
    return out;
  }
  // [x, y] of the picture(s) of each of the 6 steps, the pictures' size d
  function cardPics(w, h) {
    var sl = cardSlots(w, h), d = h * 0.52, y = h * 0.37, e = d * 0.42;
    return { d: d, pts: [[sl[0][0], y], [sl[1][0], y], [sl[2][0] - e, y], [sl[2][0] + e, y], [sl[3][0], y], [sl[4][0], y]] };
  }
  function recipeCardBase() {
    var s = paint(CARD[0] * u, CARD[1] * u), w = s.w, h = s.h, g = s.g, fr = h * 0.085, m = h * 0.03, i;
    piece(s, function (g) { rrect(g, m, m, w - 2 * m, h - 2 * m, h * 0.2); }, C.wood, C.woodDeep, {
      ink: 1, inside: function (g) { g.fillStyle = 'rgba(243,207,166,0.8)'; g.fillRect(0, 0, w, h * 0.12); }
    });
    var P = cardPics(w, h), sl = cardSlots(w, h), d = P.d;
    piece(s, function (g) { rrect(g, m + fr, m + fr, w - 2 * (m + fr), h - 2 * (m + fr), h * 0.13); }, '#fffaf0', '#e8cfa8', {
      ink: 0.6, grain: 0.35,
      inside: function (g) {
        for (i = 0; i < 5; i++) {
          g.fillStyle = CARD_TINT[i];
          var rw = i === 2 ? sl[i][1] * 0.92 : d * 1.08;
          rrect(g, sl[i][0] - rw / 2, P.pts[0][1] - d * 0.54, rw, d * 1.08, d * 0.54); g.fill();
        }
      }
    });
    drawIngredient(g, 'flour', P.pts[0][0], P.pts[0][1], d);
    drawIngredient(g, 'sugar', P.pts[1][0], P.pts[1][1], d);
    drawIngredient(g, 'egg', P.pts[2][0], P.pts[2][1], d * 0.86);
    drawIngredient(g, 'egg', P.pts[3][0], P.pts[3][1], d * 0.86);
    drawIngredient(g, 'milk', P.pts[4][0], P.pts[4][1], d);
    drawIngredient(g, 'butter', P.pts[5][0], P.pts[5][1], d);
    // the two pins
    [0.07, 0.93].forEach(function (k) {
      piece(s, function (g) { circle(g, w * k, m + fr * 0.75, h * 0.062); }, PAL.roof, '#a8324a', {
        ink: 0.6, grain: 0.4, over: function (g) { shine(g, w * k - h * 0.018, m + fr * 0.75 - h * 0.02, h * 0.02); }
      });
    });
    return s;
  }
  function recipeCard(base, done) {
    var s = paint(base.w, base.h), g = s.g, h = base.h, P = cardPics(base.w, h);
    g.drawImage(base.c, 0, 0, base.w, base.h);
    P.pts.forEach(function (p, i) {
      var x = p[0], y = h * 0.765, R = h * 0.095;      // under its picture, in clear paper
      if (i < done) {
        Art.ink(g, lw(0.55) * 2);
        starPath(g, x, y, R * 1.2, 0.12); g.stroke();
        g.fillStyle = '#f8d648'; g.fill();
        dot(g, x - R * 0.3, y - R * 0.3, R * 0.2, 'rgba(255,255,255,0.9)');
      } else {
        starPath(g, x, y, R, 0.12);
        g.fillStyle = 'rgba(255,250,240,0.92)'; g.fill();
        g.strokeStyle = 'rgba(169,105,63,0.6)'; g.lineWidth = lw(0.5); g.stroke();
      }
    });
    return { c: s.c, w: s.w, h: s.h };
  }
  // The mixing bowl, seen from the front: cream-colored, a teal band with the white
  // dotted trim, a little foot. The rim's center is at `rim` (CSS px from the top),
  // its half width `rx`. The batter rises above the rim as it fills.
  var BOWL = [0.3, 0.24];
  function bowlParts() {
    var w = BOWL[0] * u, h = BOWL[1] * u, rim = h * 0.42, rx = w * 0.46, ry = h * 0.08, cx = w / 2;
    var back = paint(w, h), front = paint(w, h);
    // the inside, behind the batter
    piece(back, function (g) { ell(g, cx, rim, rx, ry); }, '#e4d2ae', '#b89a6c', {
      ink: 0.9, grain: 0.5, inside: function (g) { light(g, cx - rx * 0.3, rim + ry, rx * 0.6, 0.45); }
    });
    // the foot
    piece(front, function (g) { rrect(g, cx - w * 0.17, h * 0.89, w * 0.34, h * 0.08, h * 0.035); }, '#f1e2c4', '#c9ad7c', { ink: 0.9 });
    function body(g) {
      g.beginPath();
      g.moveTo(cx - rx, rim);
      g.ellipse(cx, rim, rx, ry, 0, Math.PI, 0, true);
      g.bezierCurveTo(cx + rx, h * 0.78, w * 0.74, h * 0.93, cx, h * 0.93);
      g.bezierCurveTo(w * 0.26, h * 0.93, cx - rx, h * 0.78, cx - rx, rim);
      g.closePath();
    }
    function band(k) { return quadPt([cx - rx, h * k - h * 0.05], [cx, h * k + h * 0.09], [cx + rx, h * k - h * 0.05]); }
    piece(front, body, '#fdf3dc', '#d8bd8c', {
      ink: 1.1, grain: 0.6,
      inside: function (g) {
        // the band follows the bowl's roundness
        var a = band(0.6), b = band(0.72), q;
        g.beginPath();
        for (q = 0; q <= 16; q++) { var p = a(q / 16); if (q) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
        for (q = 16; q >= 0; q--) { p = b(q / 16); g.lineTo(p[0], p[1]); }
        g.closePath();
        g.fillStyle = PAL.river; g.fill();
        spot(g, w * 0.8, h * 0.9, w * 0.4, '169,125,70', 0.4);
        light(g, w * 0.26, h * 0.6, w * 0.22, 0.7);
      },
      over: function (g) {
        dotsAlong(g, function (t) { return band(0.66)(0.06 + 0.88 * t); }, 11, h * 0.017);
        // the rim's lip
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(1.5, h * 0.022);
        g.beginPath(); g.ellipse(cx, rim + h * 0.022, rx * 0.97, ry, 0, 0.25, Math.PI - 0.25); g.stroke();
      }
    });
    return { back: back, front: front, w: w, h: h, rim: rim, rx: rx, ry: ry };
  }
  function bowl(P, fill) {
    var s = paint(P.w, P.h), g = s.g, w = P.w, cx = w / 2;
    g.drawImage(P.back.c, 0, 0, P.w, P.h);
    if (fill > 0) {
      var up = P.h * (0.03 + 0.03 * fill), rx = P.rx * 0.95, ry = P.ry * 0.9, top = P.rim - ry - up;
      piece(s, function (g) {
        g.beginPath();
        g.ellipse(cx, P.rim, rx, ry, 0, 0, Math.PI);
        g.ellipse(cx, P.rim, rx, ry + up, 0, Math.PI, TAU);
        g.closePath();
      }, BATTER[fill - 1], BATTER_DEEP[fill - 1], {
        ink: 0.7, grain: fill < 3 ? 0.3 : 0.45,
        inside: function (g) {
          spot(g, cx + rx * 0.6, P.rim, rx * 0.6, fill < 3 ? '160,150,130' : '217,163,38', 0.3);
          light(g, cx - rx * 0.3, top + up * 0.5, rx * 0.5, 0.6);
        },
        over: function (g) {
          var i;
          if (fill === 2) {                 // the sugar sparkles on the flour
            for (i = 0; i < 9; i++) dot(g, cx + rx * (-0.7 + 0.17 * i), P.rim - up * (0.25 + 0.5 * ((i * 7) % 5) / 5), P.h * 0.011, 'rgba(98,174,214,0.75)');
          }
          if (fill === 3 || fill === 4) {   // the yolks
            for (i = 0; i < fill - 2; i++) {
              var yx = cx + rx * (i ? 0.3 : -0.22), yy = P.rim - up * (i ? 0.5 : 0.62);
              ell(g, yx, yy, rx * 0.2, P.h * 0.05); g.fillStyle = '#f7b93c'; g.fill();
              Art.ink(g, lw(0.45)); g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1;
              shine(g, yx - rx * 0.07, yy - P.h * 0.018, rx * 0.045, 0);
            }
          }
          if (fill >= 5) {                  // smooth batter: a soft swirl
            g.strokeStyle = fill === 5 ? 'rgba(255,255,255,0.8)' : 'rgba(217,163,38,0.5)';
            g.lineWidth = Math.max(1.2, P.h * 0.016); g.lineCap = 'round';
            g.beginPath(); g.ellipse(cx, P.rim - up * 0.55, rx * 0.5, up * 0.2, 0, 0.5, 3.9); g.stroke();
            g.beginPath(); g.ellipse(cx + rx * 0.05, P.rim - up * 0.6, rx * 0.2, up * 0.08, 0, 3.4, 6.8); g.stroke();
            shine(g, cx - rx * 0.5, P.rim - up * 0.55, rx * 0.07, -0.3);
          }
        }
      });
    }
    g.drawImage(P.front.c, 0, 0, P.w, P.h);
    return { c: s.c, w: s.w, h: s.h, rim: P.rim, rx: P.rx };
  }
  // A wooden spoon, standing up: its tip at the bottom center.
  function spoon() {
    var s = paint(0.06 * u, 0.24 * u), w = s.w, h = s.h, cx = w / 2;
    piece(s, function (g) {
      g.beginPath();
      g.ellipse(cx, h * 0.86, w * 0.4, h * 0.125, 0, 0, TAU);
      g.moveTo(cx - w * 0.1, h * 0.78);
      g.lineTo(cx - w * 0.17, h * 0.07);
      g.arc(cx, h * 0.07, w * 0.17, Math.PI, TAU);
      g.lineTo(cx + w * 0.1, h * 0.78);
      g.closePath();
    }, '#e3ab78', C.woodDeep, {
      around: true, ink: 0.9,
      inside: function (g) {
        light(g, cx - w * 0.1, h * 0.3, w * 0.5, 0.45);
        ell(g, cx, h * 0.865, w * 0.25, h * 0.085); g.fillStyle = 'rgba(169,105,63,0.45)'; g.fill();
        ell(g, cx - w * 0.04, h * 0.85, w * 0.2, h * 0.07); g.fillStyle = 'rgba(243,207,166,0.9)'; g.fill();
      },
      over: function (g) { dot(g, cx, h * 0.075, w * 0.06, 'rgba(110,62,34,0.7)'); }
    });
    return s;
  }
  // A round cake tin from the front, bottom centered: teal enamel with a cream rim
  // and the white dotted trim. full: the batter shows on top. The three widths have
  // the tiers' ratios, so each cake comes out of its own tin.
  var PAN = { big: 0.25, mid: 0.25 * 0.13 / 0.17, small: 0.25 * 0.095 / 0.17 };
  function pan(size, full) {
    var w = PAN[size] * u, m = u * 0.012, ry = w * 0.12, hh = u * 0.06, s = paint(w + 2 * m, hh + 2 * ry + 2 * m);
    var cx = s.w / 2, top = m + ry, bot = top + hh, rb = w / 2 * 0.9;
    function side(k) { return function (t) { var a = Math.PI * (0.94 - 0.88 * t), r = w / 2 * (1 - 0.1 * k); return [cx + Math.cos(a) * r, top + hh * k + Math.sin(a) * ry * 0.92]; }; }
    piece(s, function (g) {
      g.beginPath();
      g.moveTo(cx - w / 2, top);
      g.ellipse(cx, top, w / 2, ry, 0, Math.PI, TAU);
      g.lineTo(cx + rb, bot);
      g.ellipse(cx, bot, rb, ry * 0.9, 0, 0, Math.PI);
      g.closePath();
    }, '#7fd3cf', PAL.riverDeep, {
      ink: 1, grain: 0.6,
      inside: function (g) {
        spot(g, cx + w * 0.4, bot, w * 0.4, '20,110,115', 0.45);
        light(g, cx - w * 0.25, top + hh * 0.7, w * 0.28, 0.6);
        ell(g, cx, top, w / 2, ry); g.fillStyle = '#fdf6e6'; g.fill();          // the rim
      },
      over: function (g) {
        dotsAlong(g, side(0.6), Math.max(5, Math.round(w / (u * 0.027))), Math.max(1, u * 0.0055));
        Art.ink(g, lw(0.6)); g.globalAlpha = 0.75;
        g.beginPath(); g.ellipse(cx, top, w / 2, ry, 0, 0, Math.PI); g.stroke();
        g.globalAlpha = 1;
      }
    });
    piece(s, function (g) { ell(g, cx, top, w / 2 * 0.88, ry * 0.76); }, full ? BATTER[5] : '#2f9a9c', full ? BATTER_DEEP[5] : '#1b6f76', {
      ink: 0.6, grain: 0.5,
      inside: function (g) {
        if (full) { light(g, cx - w * 0.15, top - ry * 0.2, w * 0.25, 0.7); return; }
        ell(g, cx, top + ry * 0.55, w / 2 * 0.8, ry * 0.7); g.fillStyle = '#55bdbb'; g.fill();   // the bottom, seen inside
      },
      over: function (g) { if (full) shine(g, cx - w * 0.2, top - ry * 0.15, w * 0.05, -0.2); }
    });
    return { c: s.c, w: s.w, h: s.h };
  }
  // The oven's round window with the cake inside: p 0 batter in its tin, 1 risen
  // and golden. Its center goes on the oven door's center (0.38 h above the oven's anchor);
  // its radius is the glass's (OVEN), a hair smaller.
  function ovenCake(p) {
    var r = OVEN.w * u * OVEN.doorR * OVEN.glass * 0.95, s = paint(2 * r, 2 * r), g = s.g;
    function mix(a, b) { return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * p); }).join(',') + ')'; }
    g.save();
    circle(g, r, r, r); g.clip();
    g.fillStyle = '#e8853a'; g.fillRect(0, 0, 2 * r, 2 * r);
    spot(g, r, r * 1.25, r * 1.25, '255,226,130', 0.75 + 0.25 * p);
    // the rack
    g.strokeStyle = 'rgba(90,47,42,0.55)'; g.lineWidth = Math.max(1, r * 0.07);
    g.beginPath(); g.moveTo(0, r * 1.6); g.lineTo(2 * r, r * 1.6); g.stroke();
    // the cake: a dome that rises out of the tin and turns golden
    var cw = r * 0.6, base = r * 1.2, top = base - r * (0.06 + 0.7 * p);
    function dome() {
      g.beginPath();
      g.moveTo(r - cw, base + r * 0.1);
      g.lineTo(r - cw, base);
      g.bezierCurveTo(r - cw * 1.12, top - r * 0.02, r + cw * 1.12, top - r * 0.02, r + cw, base);
      g.lineTo(r + cw, base + r * 0.1);
      g.closePath();
    }
    Art.ink(g, lw(0.5) * 2); dome(); g.stroke();
    g.fillStyle = mix([251, 236, 190], [240, 176, 84]); g.fill();
    g.save(); dome(); g.clip();
    spot(g, r + cw * 0.5, base, cw, mix([226, 196, 130], [196, 112, 40]).slice(4, -1), 0.6);
    light(g, r - cw * 0.35, top + (base - top) * 0.35, cw * 0.6, 0.55);
    g.restore();
    // the tin
    function tin() { rrect(g, r - cw * 1.12, base, cw * 2.24, r * 0.4, r * 0.1); }
    Art.ink(g, lw(0.5) * 2); tin(); g.stroke();
    g.fillStyle = '#7fd3cf'; g.fill();
    g.fillStyle = '#fdf6e6'; g.fillRect(r - cw * 1.12, base, cw * 2.24, r * 0.09);
    dotsAlong(g, function (t) { return [r - cw * 0.85 + cw * 1.7 * t, base + r * 0.25]; }, 5, Math.max(0.8, r * 0.035));
    Art.pencil(s.c, '#c9642c', 31, 0.35);
    // the glass
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = r * 0.1; g.lineCap = 'round';
    g.beginPath(); g.arc(r, r, r * 0.78, Math.PI * 1.1, Math.PI * 1.4); g.stroke();
    g.restore();
    return { c: s.c, w: s.w, h: s.h };
  }

  // A dab of piped cream: a round rosette, a deeper edge, a pencil swirl and a
  // gloss. Piled up along a stroke the edges make a piped rope.
  function creamStamp(color) {
    var r = u * 0.032, s = paint(2 * r, 2 * r), g = s.g, col = CREAM[color];
    circle(g, r, r, r * 0.9);
    var gr = g.createRadialGradient(r * 0.75, r * 0.7, r * 0.1, r, r, r * 0.9);
    gr.addColorStop(0, col[2]); gr.addColorStop(0.45, col[0]); gr.addColorStop(1, col[0]);
    g.fillStyle = gr; g.fill();
    Art.pencil(s.c, col[1], CREAMS.indexOf(color) + 11, 0.7);
    g.strokeStyle = col[1]; g.globalAlpha = 0.55; g.lineWidth = Math.max(1, r * 0.11);
    circle(g, r, r, r * 0.86); g.stroke();
    // the swirl of the piping tip
    g.globalAlpha = 0.5; g.lineWidth = Math.max(0.8, r * 0.09);
    g.beginPath();
    for (var i = 0; i <= 20; i++) {
      var a = i / 20 * TAU * 1.25 + 0.8, rr = r * (0.12 + 0.5 * i / 20);
      if (i) g.lineTo(r + Math.cos(a) * rr, r + Math.sin(a) * rr); else g.moveTo(r + Math.cos(a) * rr, r + Math.sin(a) * rr);
    }
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath(); g.ellipse(r * 0.68, r * 0.6, r * 0.2, r * 0.11, -0.6, 0, TAU); g.fill();
    return { c: s.c, r: r };
  }

  // --------------------------------------------------------------- toppings
  // Drawn straight on g (a topping sprite or a button face): each shape is
  // stroked in ink first and filled over it, so unions show no inner lines.
  function inked(g, path, fill, k) {
    Art.ink(g, lw(k) * 2);
    path(); g.stroke();
    path(); g.fillStyle = fill; g.fill();
  }
  function drawTopping(g, kind, x, y, d) {
    var i;
    if (kind === 'strawberry') {
      inked(g, function () {
        g.beginPath();
        g.moveTo(x, y + d * 0.46);
        g.bezierCurveTo(x - d * 0.52, y + d * 0.1, x - d * 0.46, y - d * 0.36, x, y - d * 0.26);
        g.bezierCurveTo(x + d * 0.46, y - d * 0.36, x + d * 0.52, y + d * 0.1, x, y + d * 0.46);
        g.closePath();
      }, '#ee4f64', 0.6);
      g.fillStyle = '#fff3a8';
      [[-0.2, -0.04], [0.02, -0.08], [0.22, -0.02], [-0.1, 0.12], [0.12, 0.14], [0, 0.29]].forEach(function (q) {
        g.beginPath(); g.ellipse(x + q[0] * d, y + q[1] * d, d * 0.03, d * 0.045, 0, 0, TAU); g.fill();
      });
      shine(g, x - d * 0.21, y - d * 0.15, d * 0.08);
      inked(g, function () {
        g.beginPath();
        for (i = 0; i < 3; i++) {
          var a = -Math.PI / 2 + (i - 1) * 0.95;
          g.moveTo(x, y - d * 0.24);
          g.ellipse(x + Math.cos(a) * d * 0.14, y - d * 0.26 + Math.sin(a) * d * 0.1, d * 0.17, d * 0.085, a, 0, TAU);
        }
      }, PAL.leaf, 0.45);
    } else if (kind === 'chocdrop') {
      // a round chocolate praline: a light drizzle across it and a clear shine
      inked(g, function () { circle(g, x, y, d * 0.42); }, '#9a623e', 0.6);
      g.save();
      circle(g, x, y, d * 0.42); g.clip();
      dot(g, x - d * 0.1, y - d * 0.12, d * 0.42, '#b47a50');
      g.strokeStyle = '#f6e3c5'; g.lineWidth = d * 0.085; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - d * 0.5, y + d * 0.02);
      for (i = 0; i < 5; i++) g.lineTo(x - d * 0.34 + i * d * 0.17, y + (i % 2 ? d * 0.2 : -d * 0.06));
      g.lineTo(x + d * 0.5, y + d * 0.2);
      g.stroke();
      g.restore();
      shine(g, x - d * 0.16, y - d * 0.22, d * 0.11);
      dot(g, x + d * 0.02, y - d * 0.29, d * 0.03, 'rgba(255,255,255,0.85)');
    } else if (kind === 'sprinkles') {
      var cols = ['#ea5f7a', '#f8c93c', '#4fb4e6', '#a56cc6', '#f39a4f', '#6cc46a', '#ea5f7a'];
      var rods = [[-0.26, -0.2, 0.5], [0.2, -0.26, 2.2], [0.02, 0.0, 1.2], [-0.27, 0.2, 2.6], [0.28, 0.14, 0.2], [0.0, 0.33, 1.7], [-0.02, -0.34, 0.1]];
      for (i = 0; i < rods.length; i++) {
        var q = rods[i], dx = Math.cos(q[2]) * d * 0.11, dy = Math.sin(q[2]) * d * 0.11;
        g.beginPath(); g.moveTo(x + q[0] * d - dx, y + q[1] * d - dy); g.lineTo(x + q[0] * d + dx, y + q[1] * d + dy);
        Art.ink(g, d * 0.13 + lw(0.4) * 2); g.stroke();
        g.strokeStyle = cols[i]; g.lineWidth = d * 0.13; g.stroke();
      }
    } else if (kind === 'flower') {
      inked(g, function () {
        g.beginPath();
        for (i = 0; i < 5; i++) {
          var b = i * TAU / 5 - Math.PI / 2, px = x + Math.cos(b) * d * 0.25, py = y + Math.sin(b) * d * 0.25;
          g.moveTo(px + d * 0.2, py); g.arc(px, py, d * 0.2, 0, TAU);
        }
      }, '#ffd3e6', 0.5);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (i = 0; i < 5; i++) {
        var c = i * TAU / 5 - Math.PI / 2;
        g.beginPath(); g.arc(x + Math.cos(c) * d * 0.29, y + Math.sin(c) * d * 0.29, d * 0.09, 0, TAU); g.fill();
      }
      inked(g, function () { circle(g, x, y, d * 0.14); }, '#f8c93c', 0.4);
    } else if (kind === 'star') {
      inked(g, function () { starPath(g, x, y + d * 0.02, d * 0.46, 0); }, '#f8d648', 0.6);
      g.save(); g.lineJoin = 'round';
      starPath(g, x, y + d * 0.02, d * 0.3, 0); g.fillStyle = '#fbe98c'; g.fill();
      g.restore();
      shine(g, x - d * 0.1, y - d * 0.1, d * 0.07);
    } else if (kind === 'candle') {
      spot(g, x, y - d * 0.42, d * 0.4, '255,214,110', 0.85);
      function body() { rrect(g, x - d * 0.13, y - d * 0.22, d * 0.26, d * 0.72, d * 0.06); }
      inked(g, body, '#ffffff', 0.5);
      g.save(); body(); g.clip();
      g.strokeStyle = '#ee7fa9'; g.lineWidth = d * 0.09;
      for (i = -1; i < 5; i++) { g.beginPath(); g.moveTo(x - d * 0.2, y - d * 0.18 + i * d * 0.2); g.lineTo(x + d * 0.2, y - d * 0.3 + i * d * 0.2); g.stroke(); }
      g.restore();
      inked(g, function () {
        g.beginPath();
        g.moveTo(x, y - d * 0.66);
        g.bezierCurveTo(x + d * 0.2, y - d * 0.46, x + d * 0.12, y - d * 0.27, x, y - d * 0.27);
        g.bezierCurveTo(x - d * 0.12, y - d * 0.27, x - d * 0.2, y - d * 0.46, x, y - d * 0.66);
        g.closePath();
      }, '#f9a13c', 0.45);
      g.beginPath(); g.ellipse(x, y - d * 0.38, d * 0.05, d * 0.08, 0, 0, TAU); g.fillStyle = '#fff3a8'; g.fill();
    }
  }
  function topping(kind) {
    var d = u * 0.07, s = paint(d * 1.3, d * 1.4);
    drawTopping(s.g, kind, s.w / 2, s.h / 2 + (kind === 'candle' ? d * 0.06 : 0), d);
    return s;
  }

  // ------------------------------------------------------------------ icons
  // A cream button: a bowl of whipped cream in that color. The chocolate one is
  // milk-chocolate brown with a rolled wafer stuck in it.
  function drawCreamPot(g, r, color) {
    var col = CREAM[color];
    if (color === 'choc') {
      g.save();
      g.translate(r * 1.3, r * 0.72); g.rotate(0.5);
      inked(g, function () { rrect(g, -r * 0.09, -r * 0.6, r * 0.18, r * 0.9, r * 0.06); }, '#f3cf8e', 0.6);
      g.strokeStyle = '#c98a4a'; g.lineWidth = r * 0.035;
      for (var i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-r * 0.08, -r * 0.5 + i * r * 0.15); g.lineTo(r * 0.08, -r * 0.42 + i * r * 0.15); g.stroke(); }
      g.restore();
    }
    // the cream: a wide soft mound with one little curl
    inked(g, function () {
      g.beginPath();
      g.moveTo(r * 0.46, r * 1.12);
      g.bezierCurveTo(r * 0.28, r * 0.8, r * 0.6, r * 0.62, r * 0.74, r * 0.72);
      g.bezierCurveTo(r * 0.7, r * 0.4, r * 1.12, r * 0.3, r * 1.2, r * 0.52);
      g.bezierCurveTo(r * 1.26, r * 0.42, r * 1.2, r * 0.36, r * 1.12, r * 0.37);
      g.bezierCurveTo(r * 1.34, r * 0.3, r * 1.42, r * 0.56, r * 1.28, r * 0.7);
      g.bezierCurveTo(r * 1.5, r * 0.62, r * 1.72, r * 0.84, r * 1.54, r * 1.12);
      g.closePath();
    }, col[0], 0.8);
    g.strokeStyle = col[1]; g.lineWidth = r * 0.05; g.globalAlpha = 0.7;
    g.beginPath(); g.moveTo(r * 0.74, r * 0.72); g.quadraticCurveTo(r * 0.86, r * 0.84, r * 1.0, r * 0.82); g.stroke();
    g.beginPath(); g.moveTo(r * 1.28, r * 0.7); g.quadraticCurveTo(r * 1.2, r * 0.86, r * 1.1, r * 0.9); g.stroke();
    g.globalAlpha = 1;
    shine(g, r * 0.86, r * 0.55, r * 0.09);
    shine(g, r * 0.6, r * 0.85, r * 0.06);
    // the bowl
    function bowl() {
      g.beginPath();
      g.moveTo(r * 0.36, r * 1.06);
      g.lineTo(r * 1.64, r * 1.06);
      g.bezierCurveTo(r * 1.62, r * 1.5, r * 1.36, r * 1.66, r, r * 1.66);
      g.bezierCurveTo(r * 0.64, r * 1.66, r * 0.38, r * 1.5, r * 0.36, r * 1.06);
      g.closePath();
    }
    inked(g, bowl, '#fdfcf8', 0.8);
    g.save(); bowl(); g.clip();
    g.fillStyle = col[0]; g.fillRect(0, r * 1.22, 2 * r, r * 0.14);
    g.fillStyle = 'rgba(98,120,160,0.16)'; g.fillRect(r * 1.3, r, r, r);
    g.restore();
  }
  function icon(id) {
    var r = u * 0.1, s = paint(2 * r, 2 * r), g = s.g, p = id.split(':');
    piece(s, function (g) { circle(g, r, r, r * 0.94); }, C.button, '#e8cfa8', {
      ink: 1.1, grain: 0.35,
      inside: function (g) { spot(g, r * 1.3, r * 1.5, r * 1.1, '246,207,211', 0.5); }
    });
    if (p[0] === 'tiers') {
      // a stack of 1, 2 or 3 tiers (one tier is the heart)
      var n = +p[1], list = [], i, H = 0, Wd = 0;
      for (i = 0; i < n; i++) list.push(S.tier[(n === 1 ? 'heart' : 'round') + ':' + TIERS[i]]);
      for (i = 0; i < n; i++) { Wd = Math.max(Wd, list[i].w); H += i < n - 1 ? list[i].bot - list[i].top : list[i].bot; }
      H += list[0].h - list[0].bot;
      var k = (r * 1.3) / Math.max(Wd, H), y = r + H * k / 2 - (list[0].h - list[0].bot) * k;
      for (i = 0; i < n; i++) {
        var t = list[i];
        g.drawImage(t.c, r - t.w * k / 2, y - t.bot * k, t.w * k, t.h * k);
        y -= (t.bot - t.top) * k;
      }
    } else if (p[0] === 'shelf') {
      drawIngredient(g, p[1], r, r, r * 1.25);
    } else if (p[0] === 'cream') {
      drawCreamPot(g, r, p[1]);
    } else if (p[0] === 'top') {
      drawTopping(g, p[1], r, r + (p[1] === 'candle' ? r * 0.1 : 0), r * 1.1);
    } else if (id === 'bell') {
      var bs = S.sprite.bell, kb = (r * 1.5) / bs.h;
      g.drawImage(bs.c, r - bs.w * kb / 2, r * 0.96 - bs.h * kb / 2, bs.w * kb, bs.h * kb);
    }
    return { c: s.c, r: r };
  }

  // ------------------------------------------------------------------ build
  function build(size, ratio) {
    u = size; dpr = ratio; seed = 1;
    S = { sprite: {}, tier: {}, cream: {}, top: {}, icon: {}, ing: {}, card: [], bowl: [], pan: {}, oven: [] };
    S.sprite.counter = counter();
    S.sprite.oven = oven();
    S.sprite.stool = stool();
    S.sprite.bell = bell();
    S.sprite.wishBubble = wishBubble();
    S.sprite.plate = plate();
    SHAPES.forEach(function (sh) { TIERS.forEach(function (k) { S.tier[sh + ':' + k] = tier(k, sh); }); });
    CREAMS.forEach(function (k) { S.cream[k] = creamStamp(k); });
    TOPPINGS.forEach(function (k) { S.top[k] = topping(k); });
    INGREDIENTS.forEach(function (k) { S.ing[k] = ingredient(k); });
    var cb = recipeCardBase(), bp = bowlParts(), i;
    for (i = 0; i <= 6; i++) S.card.push(recipeCard(cb, i));
    for (i = 0; i <= 6; i++) S.bowl.push(bowl(bp, i));
    S.spoon = spoon();
    TIERS.forEach(function (k) { S.pan[k] = pan(k, false); S.pan[k + ':full'] = pan(k, true); });
    for (i = 0; i < 6; i++) S.oven.push(ovenCake(i / 5));
    [1, 2, 3].forEach(function (n) { S.icon['tiers:' + n] = icon('tiers:' + n); });
    INGREDIENTS.forEach(function (k) { S.icon['shelf:' + k] = icon('shelf:' + k); });
    CREAMS.forEach(function (k) { S.icon['cream:' + k] = icon('cream:' + k); });
    TOPPINGS.forEach(function (k) { S.icon['top:' + k] = icon('top:' + k); });
    S.icon.bell = icon('bell');
    roomKey = '';
  }
  function need() { if (!S) build(u, Math.min(2, window.devicePixelRatio || 1)); return S; }

  window.Bakery = {
    COUNTER: COUNTER, SHAPES: SHAPES, TIERS: TIERS, INGREDIENTS: INGREDIENTS, CREAMS: CREAMS, TOPPINGS: TOPPINGS,
    build: build,
    room: function (W, H) { need(); return room(W, H); },
    windowRect: windowRect,
    sprite: function (kind) { return need().sprite[kind]; },
    tier: function (size, shape) { return need().tier[(shape || 'round') + ':' + size]; },
    ingredient: function (kind) { return need().ing[kind]; },
    recipeCard: function (done) { return need().card[Math.max(0, Math.min(6, done | 0))]; },
    bowl: function (fill) { return need().bowl[Math.max(0, Math.min(6, fill | 0))]; },
    spoon: function () { return need().spoon; },
    pan: function (size, full) { return need().pan[size + (full ? ':full' : '')]; },
    ovenCake: function (p) { return need().oven[Math.max(0, Math.min(5, Math.round(p * 5)))]; },
    creamStamp: function (color) { return need().cream[color]; },
    topping: function (kind) { return need().top[kind]; },
    icon: function (id) { return need().icon[id]; }
  };
})();
