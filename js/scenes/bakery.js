/* scenes/bakery.js - the bakery: friends come in one at a time with a wish; Bella
 * and Bongo bake a cake from a picture recipe (1, 2 or 3 stacked tiers), the child
 * decorates every tier with cream and toppings, gives it (taps the friend or the big
 * give button), and the friend eats it happily and gives stars. Every cake is loved:
 * there is no wrong cake, no wrong tap and no timer. The loop repeats until home.
 *
 * Registers the 'bakery' scene with window.Core (home: 'street', no day/night
 * cycle: the room has its own lamp light, music: 'bakery').
 * Uses window.Art, window.Bakery (js/art-bakery.js), window.Kitchen
 * (js/bakery-kitchen.js: the recipe, the bowl, the stirring, the pans), window.Friends
 * (js/friends.js) and window.Characters (Characters.drawBongo when it exists, else a
 * placeholder teddy); audio only through Core.snd ('ding', 'door', 'thump', 'stir',
 * 'rustle', 'squish', 'plop', 'bell', 'munch', 'bubble', 'star', 'fanfare', 'say'
 * 'chebuona' / 'bravissima' / 'grazie'; Kitchen plays 'pour', 'crack', 'plop').
 *
 * Modes (st.mode), one friend visit:
 *   arrive    the friend walks in from the right (2 s) to the stool and sits; the
 *             wish bubble pops up with one random topping (0.4 s) -> tiers
 *   tiers     three buttons tiers:1|2|3 (a stack of 1, 2 or 3 round cakes; one tier is
 *             a heart); a tap sets st.tiers -> recipe
 *   recipe    the picture card hangs over the window; the shelf (5 buttons below the
 *             counter) glows on Kitchen.next(). The glowing one flies into the bowl
 *             (Kitchen.add); another one wiggles while the right one pulses ('rustle').
 *             When all six are in -> stir
 *   stir      the spoon follows a finger circling the bowl; the ring fills with the
 *             angle swept (Kitchen.GOAL, 2.5 turns), a held finger fills it in 7 s
 *             (HOLD_S), each down adds 5 % (STIR_TAP); a finger still down from the
 *             last shelf tap counts too. 'stir' at most every 0.3 s -> pour
 *   pour      the pans pop up on the counter and the bowl rises; a tap on the bowl
 *             pours into each pan in turn (Kitchen.T.pour each) -> bake
 *   bake      Bongo puts the pans in the oven (Kitchen.T.carry), the cake rises and
 *             turns golden in the oven's window (T.rise, a happy oven wiggle), then
 *             'ding' and st.ovenReady: the oven glows and bobs. It waits forever: it
 *             never burns. A tap on the oven -> stack
 *   stack     the tiers come out of the oven (T.takeOut, 'door') and drop onto the plate,
 *             biggest first, T.stackEach apart, each with a bounce and 'thump'; T.settle
 *             later -> decorate
 *   decorate  4 creams, 6 toppings and the give button. The selected tool is ringed; it
 *             starts on cream:pink. Each tier has its own canvas (Bakery.tier).
 *               cream:   a stroke stays on the tier it went down on (st.tier; a stroke
 *                        that goes down off the cake takes the first tier it crosses),
 *                        stamping Bakery.creamStamp into that tier's canvas (on the
 *                        input event, never per frame), clipped by its clip();
 *                        'squish' at most every 0.15 s
 *               topping: a tap on a tier drops it there (that tier's space 0..1; where
 *                        two tiers overlap, the one in front, i.e. the upper one; bounce
 *                        0.3 s, 'plop', sparkle). Off the cake: nothing. Past 80
 *                        toppings on the whole cake a tap only sparkles.
 *               give:    the 'serve' button (a cream disk: the cake, three dots, the
 *                        friend's head) or a pointer DOWN on the friend (friendRect) ->
 *                        'bell', the bell sprite rings -> serve. Only 'down' serves; a drag
 *                        or an up never does; a down on the cake itself decorates. A plain
 *                        cake is loved too. From the first decoration the button pulses
 *                        (1 +- 0.05 at 1.5 Hz; a still glow ring with reduced motion) and the
 *                        friend hops softly (about 1 Hz, transforms only).
 *   serve     Bongo carries the stacked cake on a tray to the friend (1.5 s) -> eat
 *   eat       the friend eats (2.5 s, crumbs, 'munch', "Che buona!"), then is happy
 *             (1 s wiggle): 3 stars fly to the star row and Core.addStars(3); with
 *             the wish topping on any tier +2, confetti and "Bravissima!"; "Grazie!";
 *             the cake is saved -> leave. Stars are given exactly once per cake.
 *   leave     the friend walks out to the right (1.5 s); the next friend in
 *             Friends.KINDS order comes -> arrive
 *   off       while another scene runs. Leaving mid-cake gives no stars and loses
 *             nothing; coming back starts a fresh visit (the unserved friend again).
 * Hint: in every step that waits for a tap (tiers, recipe, stir, pour, bake once the
 * cake is golden, decorate) the tap hint (Art.drawTapHint) shows after 4 s without a
 * pointer down (decorate: 10 s with nothing on the cake, and it alternates every 1.5 s
 * between the friend and the give button); any pointer down hides it (st.hint).
 *
 * Layout (CSS px; resize()):
 *   u = min(M, 0.9 H), the size unit; Bakery.build(u, DPR); Kitchen.layout(...)
 *   counter top ctY = Bakery.COUNTER * H = 0.62 H; the counter fills the screen below
 *   oven at x = max(0.1 W, 0.15 u) on the counter; Bongo stands at max(0.3 W, oven
 *   + 0.2 u) behind the counter, 0.34 u tall, feet 0.06 u below the counter top
 *   the bowl, then the cake, at cakeX = max(0.56 W, Bongo + 0.28 u) on the counter;
 *   the plate's anchor at ctY + 0.03 u, the bottom tier's bottom center 0.5 plate h
 *   above it, each tier's bottom center on the top center of the one below
 *   the bell sprite 0.21 u left of the cake (only a picture)
 *   stool and friend (0.34 u tall) at W - max(0.14 W, 0.14 u), the friend sitting
 *   0.1 u above the counter top; the cake is served at stool - 0.14 u, in front of
 *   the friend, and eaten from the friend's side
 *   the wish bubble's tail 0.04 u below the friend's head, 0.12 u left of it (moved
 *   left, clear of #home and #mute, when it reaches the top 90 px)
 *   buttons: the band between ctY + 0.05 u and H - max(10, 0.03 M); tiers: 3 buttons
 *   r <= 0.1 M; recipe: the shelf (Kitchen); decorate: the give button first, R = min(0.105 M,
 *   room right of the cake) >= 0.08 M, centered at x = stool x (pushed right, clear of the
 *   cake, in portrait), y = friend's feet + R; then the tools below it: one row (creams |
 *   toppings) or two rows (creams / toppings), whichever gives the bigger radius,
 *   r <= min(0.09 M, 0.92 R); aimed at r >= 0.06 M (0.12 M across)
 *   star row (the stars of this visit, 10 slots, a big star per 10) at the top left
 *   the window (Bakery.windowRect) shows the last 6 saved cakes as thumbnails in one
 *   cached canvas, built on enter, on resize and when a cake is saved
 * Friends.build(0.34 u) runs in enter() too (a no-op at the cached size): the house
 * and the pond cache their own friend sizes.
 * Bongo and the friends are drawn at the star game's flying-scale ppu
 * (min(0.42 H, 0.52 W) / Characters.H * DPR): Characters keeps 2 cached scales.
 * Characters.drawBongo(g, pose, ppu): bottom center at the origin, facing right;
 * the scene scales the context by 0.34 u / Characters.BONGO_H (mirrored to walk
 * left). pose = {t, walk, stride, carry, face}.
 *
 * Save data: 'bella.cakes', the last 6 served cakes as JSON [{n, s, tiers: [{c, t}]}]:
 * n tiers (1..3), s the top tier's shape ('heart' for 1 tier, else 'round'), per tier
 * c the cream used most on it ('' for none) and t up to 40 toppings [[kind, x, y], ...]
 * with x, y in that tier's space 0..1. The old format {s, c, t} is still read, as a
 * 1-tier cake ('tall' shows as 'round'). Read in try/catch; corrupt data counts as [],
 * junk entries are dropped.
 *
 * Debug hook window.__bella.bakery:
 *   st          {mode, mt, friend, wish, shape, tiers, recipeDone, stir, ovenReady, tier,
 *               tierDabs, tool, toppings: [{k, x, y, a, tier}], creamDabs, served,
 *               enters, saved, hint} (mt: seconds in this mode; shape: the top tier's;
 *               tiers: 0 until picked; recipeDone: steps added (0..6); stir: the ring
 *               0..1; ovenReady: the golden cake waits; tier: the tier of the current
 *               cream stroke, -1 for none; tierDabs: cream stamps per tier; x, y in
 *               the tier's space; served: cakes served since the page loaded; enters:
 *               enter() calls; saved: cakes in the window; hint: the tap hint shows)
 *   buttons()   [{id, x, y, r}] of the buttons shown now: tiers:* in tiers; shelf:* in
 *               recipe; cream:*, top:* and serve in decorate; none otherwise
 *   kitchenRects() {bowl, oven, card, shelf: {kind: rect}}: {x, y, w, h} on screen now
 *   tierRects() [{x, y, w, h}] of each tier on screen, bottom first ([] before stack)
 *   friendRect() {x, y, w, h} of the friend on screen, or null while away (off)
 *   cakeRect()  {x, y, w, h} around the stacked tiers on screen (null without tiers)
 *   friendH()   the friend height Friends has cached now (0.34 u while here)
 */
(function () {
  'use strict';

  var Art = window.Art, Core = window.Core, CHR = window.Characters, Bakery = window.Bakery, Friends = window.Friends;
  var Kitchen = window.Kitchen;
  var TAU = Math.PI * 2;
  var snd = Core.snd;

  var SHAPES = Bakery.SHAPES, SIZES = Bakery.TIERS, CREAMS = Bakery.CREAMS, TOPS = Bakery.TOPPINGS;
  var MAX_TOPS = 80, KEEP_CAKES = 6, KEEP_TOPS = 40;
  var T = {
    arrive: 2, sit: 0.4, rise: 3.5, takeOut: 0.5, stackEach: 0.5, fall: 0.35, settle: 0.3,
    serve: 1.5, eat: 2.5, happy: 1, leave: 1.5
  };
  var HOLD_S = 7, STIR_TAP = 0.05, HINT_S = 4;
  var BONGO_H = 480;          // Bongo's rig height until Characters.BONGO_H exists

  var W = 0, H = 0, M = 0, DPR = 1, reduced = false;
  function sync() { W = Core.W; H = Core.H; M = Core.M; DPR = Core.DPR; reduced = Core.reduced; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function backOut(p) { p = clamp(p, 0, 1) - 1; return 1 + p * p * (2.6 * p + 1.6); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ------------------------------------------------------------------ state
  var st = {
    mode: 'off', mt: 0, friend: Friends.KINDS[0], wish: null, shape: null, tool: 'cream:pink',
    tiers: 0, recipeDone: 0, stir: 0, ovenReady: false, tier: -1, tierDabs: [],
    toppings: [], creamDabs: 0, served: 0, enters: 0, saved: 0, hint: false
  };
  var idle = 0;                // seconds without a pointer down in a step that waits for one
  var friendI = 0, t = 0;
  var fr = { x: 0, stride: 0, dir: -1, state: 'walk', p: 0, sit: 0 };    // the friend
  var bo = { x: 0, dir: 1, walk: 0, stride: 0, carry: 0 };               // Bongo
  var bpose = { t: 0, walk: 0, stride: 0, carry: 0, face: undefined };
  var fpose = { t: 0, state: 'walk', p: 0 };
  var cake = { x: 0, lift: 0, scale: 1, eat: 0 };
  var tiers = [];              // [{size, shape, base, cv, g, dabs: {color: n}}], bottom first
  var hitG = Art.makeCanvas(1, 1).getContext('2d');
  var cues = {};               // things that happen once per cake: ding, chebuona, paid
  var strokes = new Map();     // pointer id -> {x, y, color, tier}
  var stirring = new Map();    // pointer id -> its angle around the bowl (or null)
  var fingers = new Map();     // pointer id -> {x, y} of every finger down now
  var spoonA = -Math.PI / 2, lastStir = -1;
  var lastSquish = -1, munchT = 0, crumbT = 0;
  var ovenOpen = 0, bellRing = 0, wishK = 0;
  var parts = [], flying = [];
  var visit = 0, shown = 0, slotPop = [];
  var pops = {};               // button id -> age of its tap pop
  var cakes = [], thumbs = null;
  var L = { u: 1, ctY: 0 };
  var S = {};

  // ------------------------------------------------------------------ cakes
  function validTop(q) {
    return Array.isArray(q) && TOPS.indexOf(q[0]) >= 0 && isFinite(q[1]) && isFinite(q[2]) &&
      q[1] >= 0 && q[1] <= 1 && q[2] >= 0 && q[2] <= 1;
  }
  function cleanTier(c, t) {
    return {
      c: CREAMS.indexOf(c) >= 0 ? c : '',
      t: (Array.isArray(t) ? t.filter(validTop) : []).slice(0, KEEP_TOPS).map(function (q) { return [q[0], +q[1], +q[2]]; })
    };
  }
  // one saved cake, new {n, s, tiers} or old {s, c, t} (a 1-tier cake); null for junk
  function cleanCake(o) {
    if (!o || typeof o !== 'object') return null;
    if (o.n !== undefined || o.tiers !== undefined) {
      var n = o.n;
      if (!(n === 1 || n === 2 || n === 3) || SHAPES.indexOf(o.s) < 0 || !Array.isArray(o.tiers) || o.tiers.length !== n) return null;
      var list = [];
      for (var i = 0; i < n; i++) {
        var q = o.tiers[i];
        if (!q || typeof q !== 'object') return null;
        list.push(cleanTier(q.c, q.t));
      }
      return { n: n, s: o.s, tiers: list };
    }
    if (['round', 'heart', 'tall'].indexOf(o.s) < 0) return null;
    return { n: 1, s: o.s === 'heart' ? 'heart' : 'round', tiers: [cleanTier(o.c, o.t)] };
  }
  function loadCakes() {
    var list = [];
    try {
      var raw = Core.load('bella.cakes');
      var v = raw ? JSON.parse(raw) : [];
      if (Array.isArray(v)) list = v;
    } catch (e) { list = []; }
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var ck = cleanCake(list[i]);
      if (ck) out.push(ck);
    }
    cakes = out.slice(-KEEP_CAKES);
    st.saved = cakes.length;
  }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function saveCake() {
    var list = tiers.map(function (tr, i) {
      var best = '', most = 0;
      CREAMS.forEach(function (c) { if ((tr.dabs[c] || 0) > most) { most = tr.dabs[c]; best = c; } });
      return {
        c: best,
        t: st.toppings.filter(function (q) { return q.tier === i; }).slice(0, KEEP_TOPS).map(function (q) { return [q.k, r3(q.x), r3(q.y)]; })
      };
    });
    cakes.push({ n: tiers.length, s: st.shape, tiers: list });
    if (cakes.length > KEEP_CAKES) cakes = cakes.slice(-KEEP_CAKES);
    Core.store('bella.cakes', JSON.stringify(cakes));
    st.saved = cakes.length;
    buildThumbs();
  }
  // The bases of a stack of n tiers, the top one in shape s.
  function stackBases(n, s) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(Bakery.tier(SIZES[i], i === n - 1 ? s : 'round'));
    return out;
  }
  // Each tier's box {x, y, w, h} for a stack of these bases with the plate's anchor
  // (bottom center) at (cx, py), scaled by k.
  function stackBoxes(bases, cx, py, k) {
    var pl = Bakery.sprite('plate'), y = py - pl.h * 0.5 * k, out = [];
    for (var i = 0; i < bases.length; i++) {
      var b = bases[i];
      out.push({ x: cx - b.w * k / 2, y: y - b.bot * k, w: b.w * k, h: b.h * k });
      y -= (b.bot - b.top) * k;
    }
    return out;
  }
  function unionBox(list) {
    if (!list.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach(function (r) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // The window's thumbnails: every saved cake drawn small into one cached canvas.
  function buildThumbs() {
    var r = L.win;
    thumbs = null;
    if (!r || !cakes.length) return;
    var c = Art.makeCanvas(r.w * DPR, r.h * DPR), g = c.getContext('2d');
    g.scale(DPR, DPR);
    var slot = r.w / KEEP_CAKES, maxW = slot * 0.82, maxH = r.h * 0.5, n = cakes.length, pl = Bakery.sprite('plate');
    for (var i = 0; i < n; i++) {
      var ck = cakes[i], bases = stackBases(ck.n, ck.s), raw = stackBoxes(bases, 0, 0, 1).concat([{ x: -pl.w / 2, y: -pl.h, w: pl.w, h: pl.h }]);
      var box = unionBox(raw), k = Math.min(maxW / box.w, maxH / box.h);
      var cx = r.w / 2 + (i - (n - 1) / 2) * slot, py = r.h * 0.96;
      g.drawImage(pl.c, cx - pl.w * k / 2, py - pl.h * k, pl.w * k, pl.h * k);
      var boxes = stackBoxes(bases, cx, py, k);
      for (var j = 0; j < bases.length; j++) {
        var b = bases[j], bx = boxes[j], tr = ck.tiers[j];
        g.drawImage(b.c, bx.x, bx.y, bx.w, bx.h);
        if (tr.c) {
          g.save();
          g.translate(bx.x, bx.y);
          var px = bx.w / b.c.width;           // base pixel -> thumbnail CSS px
          g.scale(px, px);
          b.clip(g);
          var cs = Bakery.creamStamp(tr.c), d = 2 * cs.r * b.c.width / b.w;
          for (var sx = 0; sx < b.c.width; sx += d * 0.4) {
            for (var sy = 0; sy < b.c.height * 0.5; sy += d * 0.4) g.drawImage(cs.c, sx - d / 2, sy - d / 2, d, d);
          }
          g.restore();
        }
        for (var q = 0; q < tr.t.length; q++) {
          var tp = Bakery.topping(tr.t[q][0]);
          g.drawImage(tp.c, bx.x + tr.t[q][1] * bx.w - tp.w * k / 2, bx.y + tr.t[q][2] * bx.h - tp.h * k / 2, tp.w * k, tp.h * k);
        }
      }
    }
    thumbs = c;
  }

  // the cake's tiers, each with its own canvas: the base, then cream stamped into it
  function newCake(n) {
    st.tiers = n;
    st.shape = n === 1 ? 'heart' : 'round';
    st.toppings = [];
    st.creamDabs = 0;
    st.tierDabs = [];
    st.tier = -1;
    st.tool = 'cream:pink';
    tiers = stackBases(n, st.shape).map(function (b, i) {
      var cv = Art.makeCanvas(b.c.width, b.c.height), g = cv.getContext('2d');
      g.drawImage(b.c, 0, 0);
      st.tierDabs.push(0);
      return { size: SIZES[i], shape: i === n - 1 ? st.shape : 'round', base: b, cv: cv, g: g, dabs: {} };
    });
  }
  // after a resize: new bases at the new size, each tier (cream and all) scaled into it
  function refitCake() {
    tiers.forEach(function (tr) {
      tr.base = Bakery.tier(tr.size, tr.shape);
      var c = Art.makeCanvas(tr.base.c.width, tr.base.c.height), g = c.getContext('2d');
      g.drawImage(tr.cv, 0, 0, c.width, c.height);
      tr.cv = c; tr.g = g;
    });
  }

  // ----------------------------------------------------------------- layout
  function plateY() { return L.ctY + L.u * 0.03; }
  // each tier's box on screen now (the cake at cake.x, lifted, scaled), bottom first
  function tierBoxes() {
    return stackBoxes(tiers.map(function (tr) { return tr.base; }), cake.x, plateY() - cake.lift, cake.scale);
  }
  function cakeScreen() { return tiers.length ? unionBox(tierBoxes()) : null; }
  function friendBottom(sit) { return L.ctY + lerp(L.u * 0.08, -L.u * 0.1, sit === undefined ? fr.sit : sit); }
  // sit: the friend's sit (0..1) to place it for; none: as the friend sits now
  function bubblePos(sit) {
    var bs = Bakery.sprite('wishBubble'), top = friendBottom(sit) - L.friendH;
    var x = L.stoolX - L.u * 0.12, y = top + L.u * 0.04;
    if (y - bs.h < 90) x = Math.min(x, W - 170 - bs.w / 2);
    var k = clamp((y - 6) / bs.h, 0.5, 1);
    return { x: x, y: y, k: k, w: bs.w * k, h: bs.h * k };
  }

  function rowLayout(rows, r, top) {
    // rows: [[id or null (a gap)], ...]; returns buttons centered in the band
    var out = [], A = top === undefined ? L.ctY + L.u * 0.05 : top, B = H - Math.max(10, M * 0.03);
    var gapY = r * 2.45, mid = (A + B) / 2;
    rows.forEach(function (row, ri) {
      var wRow = 0;
      row.forEach(function (id) { wRow += id ? 2.3 * r : 0.7 * r; });
      var x = W / 2 - wRow / 2, y = mid + (ri - (rows.length - 1) / 2) * gapY;
      row.forEach(function (id) {
        if (!id) { x += 0.7 * r; return; }
        out.push({ id: id, x: x + 1.15 * r, y: y, r: r });
        x += 2.3 * r;
      });
    });
    return out;
  }
  function rowsFit(rows, rMax, top) {
    var A = top === undefined ? L.ctY + L.u * 0.05 : top, B = H - Math.max(10, M * 0.03), pad = 8;
    var widest = 0;
    rows.forEach(function (row) {
      var w = 0;
      row.forEach(function (id) { w += id ? 2.3 : 0.7; });
      widest = Math.max(widest, w);
    });
    var tall = rows.length * 2.3 + (rows.length - 1) * 0.15;
    return Math.min(rMax, (W - 2 * pad) / widest, (B - A) / tall);
  }
  function layoutButtons() {
    var creams = CREAMS.map(function (c) { return 'cream:' + c; });
    var tops = TOPS.map(function (k) { return 'top:' + k; });
    var pick = [['tiers:1', 'tiers:2', 'tiers:3']];
    L.pick = rowLayout(pick, rowsFit(pick, M * 0.1));
    // The give button ('serve') sits by the friend, on the counter's edge in front of
    // the stool, clear of the cake (in portrait it is pushed right, to the screen edge).
    // The tool rows go below it.
    var cakeRight = L.cakeX + 0.19 * L.u, A = L.ctY + L.u * 0.05;
    var one = [creams.concat([null], tops)], two = [creams, tops], R, gx, gy, top, rMax, r1, r2, rows;
    function tools() {
      r1 = rowsFit(one, rMax, top); r2 = rowsFit(two, rMax, top);
      return r1 >= r2 ? rowLayout(one, r1, top) : rowLayout(two, r2, top);
    }
    if (H > W) {
      // Portrait: the give button sits in the open band between the counter's cloth edge
      // and the first tool row, under the friend, as big as the band allows.
      R = M * 0.12;
      top = A + 2 * R + 0.02 * H; rMax = M * 0.09;
      rows = tools();
      var rowTop = Infinity;
      rows.forEach(function (b) { rowTop = Math.min(rowTop, b.y - b.r); });
      var band = rowTop - A;
      R = Math.min(M * 0.12, band / 2 - 0.01 * H);
      gx = clamp(L.stoolX, R + 0.03 * W, W - R - 0.03 * W);
      gy = A + band / 2;
      rMax = Math.min(M * 0.09, R * 0.92);
      if (rMax < r1 || rMax < r2) { top = gy + R + 6; rows = tools(); }
    } else {
      // Landscape: by the friend, on the counter's edge in front of the stool; the tools go below it.
      R = Math.max(Math.min(M * 0.105, (W - 10 - cakeRight - 4) / 2), M * 0.08);
      gx = Math.min(Math.max(cakeRight + 4 + R, Math.min(L.stoolX, W - R - 6)), W - R - 6);
      gy = Math.min(L.ctY - 0.08 * L.u + R, H - R - 10);
      top = Math.max(A, gy + R + 6); rMax = Math.min(M * 0.09, R * 0.92);
      rows = tools();
    }
    L.give = { id: 'serve', x: gx, y: gy, r: R };
    L.deco = rows.concat([L.give]);
    buildGiveArt();
  }
  function buttons() {
    if (st.mode === 'tiers') return L.pick;
    if (st.mode === 'recipe') return Kitchen.buttons();
    if (st.mode === 'decorate') return L.deco;
    return [];
  }
  function buttonAt(x, y) {
    var list = buttons(), best = null, bd = Infinity;
    for (var i = 0; i < list.length; i++) {
      var b = list[i], d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r * 1.15 && d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ------------------------------------------------------------------ flow
  function setMode(m) { st.mode = m; st.mt = 0; idle = 0; st.hint = false; }
  function pickWish() {
    var w;
    do { w = TOPS[(Math.random() * TOPS.length) | 0]; } while (w === st.wish && TOPS.length > 1);
    return w;
  }
  function startVisit() {
    st.friend = Friends.KINDS[friendI % Friends.KINDS.length];
    st.wish = pickWish();
    st.shape = null; st.toppings = []; st.creamDabs = 0; st.tool = 'cream:pink';
    st.tiers = 0; st.recipeDone = 0; st.stir = 0; st.ovenReady = false; st.tier = -1; st.tierDabs = [];
    tiers = [];
    Kitchen.reset(1);
    cues = {}; strokes.clear(); stirring.clear();
    fr.x = W + L.friendH; fr.dir = -1; fr.state = 'walk'; fr.sit = 0; fr.stride = 0;
    cake.x = L.cakeX; cake.lift = 0; cake.scale = 1; cake.eat = 0;
    wishK = 0; ovenOpen = 0;
    setMode('arrive');
  }
  function press(b) {
    pops[b.id] = 0;
    var id = b.id.split(':');
    if (st.mode === 'tiers') {
      newCake(+id[1]);
      Kitchen.reset(st.tiers);
      cake.x = L.cakeX;
      setMode('recipe');
      snd('bubble');
    } else if (st.mode === 'recipe') {
      if (Kitchen.add(id[1])) st.recipeDone = Kitchen.done();
      else { Kitchen.wiggle(id[1]); snd('rustle'); }
    } else if (st.mode === 'decorate') {
      if (b.id === 'serve') {
        giveCake();
      } else {
        st.tool = b.id;
        snd('bubble');
      }
    }
  }
  // The cake goes to the friend: from the give button or a tap on the friend.
  function giveCake() {
    if (st.mode !== 'decorate') return;
    strokes.clear();
    bellRing = 1;
    snd('bell');
    st.hint = false;
    setMode('serve');
  }
  // the golden cake comes out of the oven
  function takeOut() {
    st.ovenReady = false;
    snd('door');
    setMode('stack');
  }
  function decorated() { return st.creamDabs > 0 || st.toppings.length > 0; }
  function friendRect() {
    if (st.mode === 'off') return null;
    var w = L.friendH * 0.75, h = L.friendH, x0 = fr.x - w / 2, cs = st.mode === 'decorate' ? cakeScreen() : null;
    if (cs && x0 < cs.x + cs.w + 2) x0 = Math.min(cs.x + cs.w + 2, fr.x);   // a cake tap always decorates
    return { x: x0, y: friendBottom() - h, w: fr.x + w / 2 - x0, h: h };
  }
  function wishOn() {
    for (var i = 0; i < st.toppings.length; i++) if (st.toppings[i].k === st.wish) return true;
    return false;
  }
  // The friend is happy: stars (once per cake), the wish bonus, thanks, the cake saved.
  function reward() {
    if (cues.paid) return;
    cues.paid = true;
    var bonus = wishOn(), n = bonus ? 5 : 3;
    Core.addStars(n);
    st.served++;
    var head = { x: L.stoolX, y: friendBottom() - L.friendH * 0.7 };
    for (var i = 0; i < n; i++) {
      flying.push({ x0: head.x + rnd(-1, 1) * L.u * 0.05, y0: head.y, t: -i * 0.15, dur: 0.8, slot: visit + i });
    }
    visit += n;
    sparkle(head.x, head.y, 8);
    if (bonus) {
      confetti();
      snd('fanfare');
      Core.after(0.8, function () { snd('say', 'bravissima'); });
    }
    Core.after(bonus ? 1.9 : 0.7, function () { snd('say', 'grazie'); });
    saveCake();
  }

  // ---------------------------------------------------------------- input
  // pixel space of tier i's canvas for a screen point, and whether it is on the tier
  function onTier(i, box, x, y) {
    var tr = tiers[i], px = (x - box.x) / box.w, py = (y - box.y) / box.h;
    if (px < 0 || px > 1 || py < 0 || py > 1) return false;
    hitG.save();
    tr.base.clip(hitG);
    var inside = hitG.isPointInPath(px * tr.base.c.width, py * tr.base.c.height);
    hitG.restore();
    return inside;
  }
  // the tier under a screen point: the front one, i.e. the upper one where they overlap
  function tierAt(x, y) {
    var boxes = tierBoxes();
    for (var i = boxes.length - 1; i >= 0; i--) if (onTier(i, boxes[i], x, y)) return i;
    return -1;
  }
  function creamAt(s, x1, y1) {
    if (s.tier < 0) {                       // went down off the cake: take the first tier crossed
      s.tier = tierAt(x1, y1);
      if (s.tier < 0) return;
      s.x = x1; s.y = y1;
    }
    st.tier = s.tier;
    var tr = tiers[s.tier], r = tierBoxes()[s.tier];
    if (!tr || !r) return;
    var stamp = Bakery.creamStamp(s.color), sr = stamp.r, k = tr.cv.width / r.w;
    var d = Math.hypot(x1 - s.x, y1 - s.y), step = Math.max(1, sr * 0.35);
    var n = Math.min(40, Math.max(1, Math.ceil(d / step))), made = 0;
    tr.g.save();
    tr.base.clip(tr.g);
    for (var i = 1; i <= n; i++) {
      var x = s.x + (x1 - s.x) * i / n, y = s.y + (y1 - s.y) * i / n;
      if (x < r.x - sr || x > r.x + r.w + sr || y < r.y - sr || y > r.y + r.h + sr) continue;
      tr.g.drawImage(stamp.c, (x - r.x - sr) * k, (y - r.y - sr) * k, 2 * sr * k, 2 * sr * k);
      made++;
    }
    tr.g.restore();
    if (!made) return;
    st.creamDabs += made;
    st.tierDabs[s.tier] += made;
    tr.dabs[s.color] = (tr.dabs[s.color] || 0) + made;
    if (t - lastSquish >= 0.15) { lastSquish = t; snd('squish'); }
  }
  function dropTopping(x, y) {
    var i = tierAt(x, y);
    if (i < 0) return;
    if (st.toppings.length >= MAX_TOPS) { sparkle(x, y, 3); return; }
    var r = tierBoxes()[i];
    st.toppings.push({ k: st.tool.split(':')[1], x: (x - r.x) / r.w, y: (y - r.y) / r.h, a: 0, tier: i });
    snd('plop');
    sparkle(x, y, 3);
  }
  // the finger's angle around the bowl's middle (null too near the middle)
  function bowlAngle(x, y) {
    var b = Kitchen.rects().bowl, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (Math.hypot(x - cx, y - cy) < L.u * 0.03) return null;
    return Math.atan2(y - cy, x - cx);
  }
  function stirSound() { if (t - lastStir >= 0.3) { lastStir = t; snd('stir'); } }
  function pointer(type, p) {
    if (type === 'up') fingers.delete(p.id);
    else if (type === 'down' || fingers.has(p.id)) fingers.set(p.id, { x: p.x, y: p.y });
    if (type === 'down') {
      idle = 0; st.hint = false;
      var b = buttonAt(p.x, p.y);
      if (b) { press(b); return; }
      if (st.mode === 'stir') {
        var a0 = bowlAngle(p.x, p.y);
        stirring.set(p.id, a0);
        if (a0 !== null) { spoonA = a0; Kitchen.spoon(a0); }
        Kitchen.stirAdd(Kitchen.GOAL * STIR_TAP);
        stirSound();
        return;
      }
      if (st.mode === 'pour') {
        if (Kitchen.hit(p.x, p.y) === 'bowl') Kitchen.startPour();
        return;
      }
      if (st.mode === 'bake') {
        if (st.ovenReady && Kitchen.hit(p.x, p.y) === 'oven') takeOut();
        return;
      }
      if (st.mode !== 'decorate') return;
      var on = tierAt(p.x, p.y);
      if (on < 0) {                            // a tap on the friend gives the cake
        var fz = friendRect();
        if (fz && p.x >= fz.x && p.x <= fz.x + fz.w && p.y >= fz.y && p.y <= fz.y + fz.h) { giveCake(); return; }
      }
      if (st.tool.indexOf('cream:') === 0) {
        var s = { x: p.x, y: p.y, color: st.tool.split(':')[1], tier: on };
        strokes.set(p.id, s);
        creamAt(s, p.x, p.y);
      } else dropTopping(p.x, p.y);
    } else if (type === 'move') {
      if (stirring.has(p.id)) {
        idle = 0;
        if (st.mode !== 'stir') { stirring.delete(p.id); return; }
        var a = bowlAngle(p.x, p.y), prev = stirring.get(p.id);
        if (a !== null && prev !== null) {
          var d = a - prev;
          while (d > Math.PI) d -= 2 * Math.PI;
          while (d < -Math.PI) d += 2 * Math.PI;
          d = clamp(d, -0.8, 0.8);
          Kitchen.stirAdd(d);
          if (Math.abs(d) > 0.02) stirSound();
        }
        if (a !== null) { spoonA = a; Kitchen.spoon(a); }
        stirring.set(p.id, a);
        return;
      }
      var sk = strokes.get(p.id);
      if (!sk) return;
      idle = 0; st.hint = false;
      if (st.mode !== 'decorate') { strokes.delete(p.id); return; }
      creamAt(sk, p.x, p.y);
      sk.x = p.x; sk.y = p.y;
    } else if (type === 'up') {
      strokes.delete(p.id);
      stirring.delete(p.id);
      if (!strokes.size) st.tier = -1;
    }
  }

  // ------------------------------------------------------------ particles
  function addPart(q) {
    if (parts.length > 200) parts.shift();
    parts.push(q);
  }
  function sparkle(x, y, n) {
    if (reduced) n = Math.ceil(n / 2);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = L.u * rnd(0.1, 0.35);
      addPart({ k: 's', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rnd(0.4, 0.7), g: 0 });
    }
  }
  function crumbs(x, y) {
    var cols = ['#f6d79e', '#d9a865', '#ef8fa8'];
    for (var i = 0; i < (reduced ? 1 : 3); i++) {
      addPart({ k: 'k', x: x + rnd(-1, 1) * L.u * 0.03, y: y, vx: rnd(-0.3, 0.3) * L.u, vy: -rnd(0.1, 0.4) * L.u, life: 0, max: rnd(0.5, 0.9), g: L.u * 2.4, r: L.u * rnd(0.006, 0.012), c: cols[i % 3] });
    }
  }
  function confetti() {
    var n = reduced ? 8 : 60, cols = Art.PAL.confetti;
    for (var i = 0; i < n; i++) {
      addPart({ k: 'c', x: rnd(0, W), y: rnd(-0.25 * H, -10), vx: 0, vy: rnd(0.12, 0.26) * H, life: 0, max: 7, w: rnd(4, 8) * (M / 400 + 0.5), h: rnd(2.5, 5) * (M / 400 + 0.5), rot: rnd(0, TAU), vr: rnd(-3, 3), ph: rnd(0, TAU), c: cols[(Math.random() * cols.length) | 0], sw: rnd(0.02, 0.06) * W });
    }
  }
  function updateParts(dt) {
    var n = 0;
    for (var i = 0; i < parts.length; i++) {
      var q = parts[i];
      q.life += dt;
      if (q.life >= q.max) continue;
      if (q.k === 'c') {
        q.y += q.vy * dt; q.rot += q.vr * dt; q.ph += dt * 3;
        q.x += Math.sin(q.ph) * q.sw * dt * 3;
        if (q.y > H + 20) continue;
      } else {
        q.vy += q.g * dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
      }
      parts[n++] = q;
    }
    parts.length = n;
    for (i = flying.length - 1; i >= 0; i--) {
      var f = flying[i];
      f.t += dt;
      if (f.t >= f.dur) {
        flying.splice(i, 1);
        shown = Math.max(shown, f.slot + 1);
        slotPop[f.slot % 10] = 0;
        snd('star', f.slot % 10);
      }
    }
    for (i = 0; i < 10; i++) if (slotPop[i] < 9) slotPop[i] += dt;
  }

  // ------------------------------------------------------------------ update
  function walkBongo(dt, to) {
    var v = L.u * 0.9 * dt, dx = to - bo.x;
    if (Math.abs(dx) <= v) { bo.x = to; bo.walk = Math.max(0, bo.walk - dt * 5); return; }
    bo.dir = dx > 0 ? 1 : -1;
    bo.x += bo.dir * v;
    bo.stride += v / (L.bongoH * 0.8);
    bo.walk = Math.min(1, bo.walk + dt * 5);
  }
  function update(dt) {
    t += dt;
    st.mt += dt;
    var mt = st.mt, i;
    for (i = 0; i < st.toppings.length; i++) if (st.toppings[i].a < 1) st.toppings[i].a += dt;
    for (var id in pops) if (pops[id] < 1) pops[id] += dt;
    bellRing = Math.max(0, bellRing - dt / 0.8);
    Kitchen.update(dt, st.mode);
    var wait = hintSpot();
    if (wait) {
      idle += dt;
      st.hint = st.mode === 'decorate' ? idle >= (decorated() ? HINT_S : 10) : idle >= HINT_S;
    } else { idle = 0; st.hint = false; }
    bo.carry = 0;
    fr.state = fr.sit > 0.99 ? 'sit' : 'walk';
    var fx0 = fr.x;

    if (st.mode === 'arrive') {
      var pa = clamp(mt / T.arrive, 0, 1);
      fr.x = lerp(W + L.friendH, L.stoolX, 1 - (1 - pa) * (1 - pa));
      fr.dir = -1;
      if (mt > T.arrive) { fr.sit = smooth((mt - T.arrive) / 0.3); wishK = Math.min(1, wishK + dt / 0.3); }
      walkBongo(dt, L.bongoX);
      if (mt >= T.arrive + T.sit) { fr.sit = 1; setMode('tiers'); }
    } else if (st.mode === 'tiers' || st.mode === 'recipe') {
      wishK = Math.min(1, wishK + dt / 0.3);
      walkBongo(dt, L.bongoX);
      if (st.mode === 'recipe' && Kitchen.allIn()) {
        setMode('stir');
        // a finger still down (the butter tap, held) stirs too: it holds, and circles if it moves
        fingers.forEach(function (q, id) { stirring.set(id, bowlAngle(q.x, q.y)); });
      }
    } else if (st.mode === 'stir') {
      walkBongo(dt, L.bongoX);
      if (stirring.size) {                    // a held finger stirs too, slowly
        Kitchen.stirAdd(Kitchen.GOAL / HOLD_S * dt);
        if (!reduced) { spoonA += dt * 2.5; Kitchen.spoon(spoonA); }
      }
      st.stir = Kitchen.stirP();
      if (Kitchen.stirDone()) { st.stir = 1; stirring.clear(); setMode('pour'); }
    } else if (st.mode === 'pour') {
      walkBongo(dt, L.bongoX);
      if (Kitchen.pourDone()) setMode('bake');
    } else if (st.mode === 'bake') {
      walkBongo(dt, L.bongoX);
      var carry = Kitchen.T.carry;
      bo.carry = mt < carry ? 1 : 0;
      ovenOpen = mt < carry ? Math.sin(Math.PI * clamp(mt / carry, 0, 1)) : 0;
      if (!st.ovenReady && mt >= carry + T.rise) {
        st.ovenReady = true;
        snd('ding');
      }
    } else if (st.mode === 'stack') {
      walkBongo(dt, L.bongoX);
      var n = tiers.length;
      bo.carry = mt < T.takeOut + n * T.stackEach ? 0.6 : 0;
      ovenOpen = mt < T.takeOut + 0.3 ? smooth(mt / 0.25) * (1 - smooth((mt - T.takeOut) / 0.3)) : 0;
      for (i = 0; i < n; i++) {
        if (!cues['thump' + i] && mt >= T.takeOut + i * T.stackEach + T.fall) {
          cues['thump' + i] = true;
          snd('thump');
          var bx = tierBoxes()[i];
          sparkle(bx.x + bx.w / 2, bx.y + bx.h * 0.4, 3);
        }
      }
      if (mt >= T.takeOut + n * T.stackEach + T.settle) { ovenOpen = 0; setMode('decorate'); }
    } else if (st.mode === 'decorate') {
      walkBongo(dt, L.bongoX);
    } else if (st.mode === 'serve') {
      var ps = smooth(mt / T.serve);
      var x0 = cake.x;
      cake.x = lerp(L.cakeX, L.serveX, ps);
      cake.lift = Math.sin(Math.PI * clamp(mt / T.serve, 0, 1)) * L.u * 0.1;
      bo.carry = 1;
      bo.dir = 1;
      var bx = cake.x - L.u * 0.16;
      bo.stride += Math.abs(cake.x - x0) / (L.bongoH * 0.8);
      bo.walk = Math.min(1, bo.walk + dt * 5);
      bo.x = bx;
      if (mt >= T.serve) { cake.x = L.serveX; cake.lift = 0; setMode('eat'); }
    } else if (st.mode === 'eat') {
      walkBongo(dt, L.bongoX);
      if (mt < T.eat) {
        fr.state = 'eat'; fr.p = mt / T.eat;
        cake.eat = smooth(mt / T.eat);
        munchT -= dt; crumbT -= dt;
        if (munchT <= 0) { munchT = 0.45; snd('munch'); }
        if (crumbT <= 0) {
          crumbT = 0.08;
          var cr = cakeScreen();
          if (cr) crumbs(cr.x + cr.w * (1 - cake.eat), cr.y + cr.h * rnd(0.2, 0.8));
        }
        if (!cues.yum && mt >= 1.2) { cues.yum = true; snd('say', 'chebuona'); }
      } else {
        cake.eat = 1;
        reward();
        fr.state = 'happy'; fr.p = clamp((mt - T.eat) / T.happy, 0, 1);
        if (mt >= T.eat + T.happy) {
          setMode('leave');
          tiers = [];
        }
      }
    } else if (st.mode === 'leave') {
      walkBongo(dt, L.bongoX);
      wishK = Math.max(0, wishK - dt / 0.3);
      fr.sit = 1 - smooth(mt / 0.25);
      fr.state = 'walk'; fr.dir = 1;
      var pl = clamp(mt / T.leave, 0, 1);
      fr.x = lerp(L.stoolX, W + L.friendH, pl * pl);
      if (mt >= T.leave) { friendI++; startVisit(); }
    }
    if (fr.state === 'walk') { fr.stride += Math.abs(fr.x - fx0) / (L.friendH * 0.5); fr.p = fr.stride % 1; }
    updateParts(dt);
  }

  // ------------------------------------------------------------------ render
  function drawSpr(g, s, x, y) { g.drawImage(s.c, x - s.w / 2, y - s.h, s.w, s.h); }
  function drawBongo(g) {
    var y = L.ctY + L.u * 0.06;
    bpose.t = t; bpose.walk = bo.walk; bpose.stride = bo.stride; bpose.carry = bo.carry;
    bpose.face = reduced ? 0 : (st.mode === 'decorate' ? undefined : 0);
    if (CHR.drawBongo) {
      var k = L.bongoH / (CHR.BONGO_H || BONGO_H);
      g.save();
      g.translate(bo.x, y);
      g.scale(bo.dir * k, k);
      CHR.drawBongo(g, bpose, L.ppu);
      g.restore();
      return;
    }
    var s = S.bongo, bob = Math.abs(Math.sin(bo.stride * Math.PI * 2)) * L.bongoH * 0.03 * bo.walk;
    g.save();
    g.translate(bo.x, y - bob);
    g.scale(bo.dir, 1);
    g.drawImage(s, -s.lw / 2, -s.lh, s.lw, s.lh);
    if (bo.carry > 0) {              // arms out, toward the cake
      Art.ink(g, Math.max(1.5, L.u * 0.008));
      g.fillStyle = '#f8eed8';
      g.beginPath(); g.ellipse(s.lw * 0.32, -s.lh * 0.55, s.lw * 0.16, s.lh * 0.06, -0.3 * bo.carry, 0, TAU); g.fill(); g.stroke();
    }
    g.restore();
  }
  function drawFriend(g) {
    if (fr.x - L.friendH > W) return;
    fpose.t = t; fpose.state = fr.state; fpose.p = fr.p;
    g.save();
    var hop = 0, sq = 1;
    if (st.mode === 'decorate' && decorated() && !reduced) {       // eager: a soft hop
      var ph = Math.abs(Math.sin(Math.PI * st.mt * 1.0));
      hop = ph * L.friendH * 0.04;
      sq = 1 + 0.03 * (1 - ph) - 0.015;
    }
    g.translate(fr.x, friendBottom() - hop);
    if (fr.dir > 0) g.scale(-1, 1);
    if (sq !== 1) g.scale(1 / sq, sq);
    Friends.draw(g, st.friend, 0, 0, fpose);
    g.restore();
  }
  // tier i while the tiers come out of the oven and drop onto the plate: null while
  // still in the oven, else {x, y} offset of its box, k its scale, sq its squash
  function stackAnim(i, box) {
    if (st.mode !== 'stack') return { x: 0, y: 0, k: 1, sq: 0 };
    var s0 = T.takeOut + i * T.stackEach, f = (st.mt - s0) / T.fall;
    if (f < 0) return null;
    if (f < 1) {
      var ov = Bakery.sprite('oven'), ox = L.ovenX, oy = L.ctY - 0.38 * ov.h, e = smooth(f);
      var cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      return { x: lerp(ox - cx, 0, e), y: lerp(oy - cy, 0, e) - Math.sin(Math.PI * f) * L.u * 0.15, k: lerp(0.45, 1, e), sq: 0 };
    }
    var a = (st.mt - s0 - T.fall) / 0.25;
    return { x: 0, y: 0, k: 1, sq: a < 1 && !reduced ? Math.sin(Math.PI * a) * 0.12 * (1 - a) : 0 };
  }
  function drawCake(g) {
    if (!tiers.length || ['stack', 'decorate', 'serve', 'eat'].indexOf(st.mode) < 0) return;
    var boxes = tierBoxes(), all = unionBox(boxes), i, pl = Bakery.sprite('plate'), k = cake.scale, py = plateY() - cake.lift;
    if (bo.carry >= 1 && st.mode === 'serve') {       // the tray
      g.fillStyle = '#dfe6ef';
      g.beginPath(); g.ellipse(cake.x, py - pl.h * 0.45 * k, pl.w * 0.62 * k, L.u * 0.03, 0, 0, TAU); g.fill();
      Art.ink(g, Math.max(1.5, L.u * 0.008)); g.stroke();
    }
    g.drawImage(pl.c, cake.x - pl.w * k / 2, py - pl.h * k, pl.w * k, pl.h * k);
    var clipped = cake.eat > 0;
    if (clipped) {
      if (cake.eat >= 1) return;
      g.save();
      g.beginPath();
      g.rect(all.x - all.w, all.y - all.h, all.w * (2 - cake.eat), all.h * 3);
      g.clip();
    }
    for (i = 0; i < tiers.length; i++) {
      var r = boxes[i], an = stackAnim(i, r);
      if (!an) continue;
      if (an.k !== 1 || an.x || an.y || an.sq) {
        g.save();
        g.translate(r.x + r.w / 2 + an.x, r.y + r.h + an.y);
        g.scale(an.k * (1 + an.sq), an.k * (1 - an.sq));
        g.drawImage(tiers[i].cv, -r.w / 2, -r.h, r.w, r.h);
        g.restore();
      } else g.drawImage(tiers[i].cv, r.x, r.y, r.w, r.h);
    }
    for (i = 0; i < st.toppings.length; i++) {
      var q = st.toppings[i], tb = boxes[q.tier], tp = Bakery.topping(q.k), b = q.a < 0.3 ? backOut(q.a / 0.3) : 1;
      if (!tb) continue;
      var w = tp.w * k * b, h = tp.h * k * b;
      g.drawImage(tp.c, tb.x + q.x * tb.w - w / 2, tb.y + q.y * tb.h - h / 2, w, h);
    }
    if (clipped) g.restore();
  }
  function drawBubble(g) {
    if (wishK <= 0.01 || !st.wish) return;
    var b = bubblePos(), s = Bakery.sprite('wishBubble'), sc = backOut(wishK) * b.k;
    var happy = wishOn() && st.mode === 'decorate' ? Math.sin(t * 6) * 0.06 : 0;
    g.save();
    g.translate(b.x, b.y);
    g.scale(sc, sc);
    if (happy) g.rotate(happy);
    g.drawImage(s.c, -s.w / 2, -s.h, s.w, s.h);
    var tp = Bakery.topping(st.wish), kk = 0.5 * s.h / Math.max(tp.w, tp.h);
    g.drawImage(tp.c, -tp.w * kk / 2, -0.6 * s.h - tp.h * kk / 2, tp.w * kk, tp.h * kk);
    g.restore();
  }
  function drawButtons(g) {
    var list = buttons();
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.id === 'serve') { drawGive(g, b); continue; }
      var ic = Bakery.icon(b.id), sel = b.id === st.tool, r = b.r;
      var pop = pops[b.id] !== undefined && pops[b.id] < 0.3 ? 1 + 0.15 * Math.sin(Math.PI * pops[b.id] / 0.3) : 1;
      if (st.mode === 'tiers' && !reduced) r *= 1 + 0.04 * Math.sin(t * 3 + i);
      if (sel) {
        r *= 1.06;
        g.fillStyle = 'rgba(249,233,142,0.75)';
        g.beginPath(); g.arc(b.x, b.y, r * 1.2, 0, TAU); g.fill();
        g.lineWidth = Math.max(2, r * 0.08); g.strokeStyle = Art.PAL.ink; g.stroke();
      }
      r *= pop;
      g.drawImage(ic.c, b.x - r, b.y - r, 2 * r, 2 * r);
    }
  }
  // The give button: a cream disk, the cake on the left, three dots toward the
  // friend's head on the right. Static parts are cached (buildGiveArt).
  function drawGive(g, b) {
    var ga = S.give, r = b.r, pop = pops.serve !== undefined && pops.serve < 0.3 ? 1 + 0.15 * Math.sin(Math.PI * pops.serve / 0.3) : 1;
    var on = decorated(), pulse = on && !reduced ? 1 + 0.05 * Math.sin(t * TAU * 1.5) : 1;
    var k = pulse * pop;
    g.save();
    g.translate(b.x, b.y);
    g.scale(k, k);
    if (on) g.drawImage(ga.ring, -ga.ringR, -ga.ringR, 2 * ga.ringR, 2 * ga.ringR);
    g.drawImage(ga.disk, -r, -r, 2 * r, 2 * r);
    if (tiers.length) {                            // the cake, small, on the left
      var bases = tiers.map(function (tr) { return tr.base; }), box = unionBox(stackBoxes(bases, 0, 0, 1));
      var ck = Math.min(r * 0.78 / box.w, r * 0.9 / box.h), gx = -r * 0.46, gy = r * 0.1 + box.h * ck / 2 - (box.y + box.h) * ck;
      var bx = stackBoxes(bases, gx, gy, ck), i;
      for (i = 0; i < tiers.length; i++) g.drawImage(tiers[i].cv, bx[i].x, bx[i].y, bx[i].w, bx[i].h);
      var n = Math.min(st.toppings.length, 40);
      for (i = 0; i < n; i++) {
        var q = st.toppings[i], tp = Bakery.topping(q.k), tb = bx[q.tier];
        if (tb) g.drawImage(tp.c, tb.x + q.x * tb.w - tp.w * ck / 2, tb.y + q.y * tb.h - tp.h * ck / 2, tp.w * ck, tp.h * ck);
      }
    }
    g.drawImage(ga.dots, -r, -r, 2 * r, 2 * r);
    g.save();                                       // the friend's head, in a small round window on the right
    g.beginPath(); g.arc(r * 0.5, r * 0.02, r * 0.43, 0, TAU); g.clip();
    var fk = r * 1.85 / L.friendH;
    g.translate(r * 0.5, r * 1.1);
    g.scale(-fk, fk);
    fpose.t = t; fpose.state = 'sit'; fpose.p = 0;
    Friends.draw(g, st.friend, 0, 0, fpose);
    g.restore();
    g.drawImage(ga.rim, -r, -r, 2 * r, 2 * r);
    g.restore();
  }
  // where the idle tap hint goes in a step that waits for a tap, or null
  function hintSpot() {
    var m = st.mode;
    if (m === 'tiers') { var b = L.pick[1]; return b && { x: b.x, y: b.y, r: b.r }; }
    if (m === 'recipe') return Kitchen.next() ? Kitchen.hintAt(m) : null;
    if (m === 'stir') return stirring.size ? null : Kitchen.hintAt(m);
    if (m === 'pour') return Kitchen.startedPour() ? null : Kitchen.hintAt(m);
    if (m === 'bake') {
      if (!st.ovenReady) return null;
      var o = Kitchen.rects().oven;
      return { x: o.x + o.w / 2, y: o.y + o.h * 0.6, r: o.w * 0.45 };
    }
    if (m === 'decorate') return L.give;
    return null;
  }
  function drawHint(g) {
    if (!st.hint) return;
    if (st.mode !== 'decorate') {
      var h = hintSpot();
      if (h) Art.drawTapHint(g, h.x, h.y, h.r, t);
      return;
    }
    var ph = Math.floor((idle - (decorated() ? 4 : 10)) / 1.5) % 2, fz = friendRect();
    if (ph === 0 && fz) Art.drawTapHint(g, fz.x + fz.w / 2, fz.y + fz.h * 0.6, L.friendH * 0.4, t);
    else Art.drawTapHint(g, L.give.x, L.give.y, L.give.r * 0.9, t);
  }
  function buildGiveArt() {
    var r = L.give.r, c, g;
    var ring = Art.makeCanvas(2 * r * 1.5 * DPR, 2 * r * 1.5 * DPR);
    g = ring.getContext('2d'); g.scale(DPR, DPR);
    var gr = g.createRadialGradient(r * 1.5, r * 1.5, r * 0.8, r * 1.5, r * 1.5, r * 1.5);
    gr.addColorStop(0, 'rgba(255,214,120,0.9)'); gr.addColorStop(0.55, 'rgba(249,200,90,0.45)'); gr.addColorStop(1, 'rgba(249,200,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 3 * r, 3 * r);
    function layer() { c = Art.makeCanvas(2 * r * DPR, 2 * r * DPR); g = c.getContext('2d'); g.scale(DPR, DPR); g.translate(r, r); return c; }
    var disk = layer();
    g.beginPath(); g.arc(0, 0, r * 0.94, 0, TAU);
    g.fillStyle = '#fff6df'; g.fill();
    disk.lw = 2 * r;
    Art.pencil(disk, '#f3cf8e', 5, 0.55);
    var dots = layer();
    g.fillStyle = Art.PAL.orange || '#f08a3c';
    for (var i = 0; i < 3; i++) { g.beginPath(); g.arc(-r * 0.08 + i * r * 0.17, r * 0.1, r * (0.045 + 0.012 * i), 0, TAU); g.fill(); }
    var rim = layer();
    g.beginPath(); g.arc(0, 0, r * 0.94, 0, TAU);
    Art.ink(g, Math.max(2, r * 0.07)); g.stroke();
    S.give = { disk: disk, dots: dots, rim: rim, ring: ring, ringR: r * 1.5 };
  }
  // the star row: 10 slots at the top left (clear of #home and #mute), and under
  // them one big star per 10
  function slotPos(i) { return { x: 12 + S.slotStep * (i + 0.5), y: 14 + S.slotR }; }
  function drawStarRow(g) {
    var big = Math.min(Math.floor(shown / 10), S.bigMax), filled = shown % 10, i;
    var by = 14 + 2 * S.slotR + 6 + S.bigR;
    for (i = 0; i < big; i++) Art.drawSprite(g, S.bigStar, 12 + S.bigR * (1.1 + 2.2 * i), by, 1, 1, 0);
    for (i = 0; i < 10; i++) {
      var p = slotPos(i), pop = slotPop[i] < 0.4 ? 1 + 0.5 * Math.sin(Math.PI * slotPop[i] / 0.4) : 1;
      Art.drawSprite(g, i < filled ? S.slotFull : S.slotEmpty, p.x, p.y, pop, 1, 0);
    }
  }
  function drawParts(g) {
    for (var i = 0; i < parts.length; i++) {
      var q = parts[i], f = q.life / q.max;
      if (q.k === 's') {
        Art.drawSprite(g, S.spark, q.x, q.y, 0.5 + 0.7 * (1 - f), 1 - f, q.life * 4);
      } else if (q.k === 'k') {
        g.fillStyle = q.c;
        g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.fill();
      } else {
        g.globalAlpha = f > 0.85 ? (1 - f) / 0.15 : 1;
        g.fillStyle = q.c;
        g.save(); g.translate(q.x, q.y); g.rotate(q.rot);
        g.scale(1, Math.abs(Math.cos(q.ph * 0.8)) * 0.8 + 0.2);
        g.beginPath(); g.ellipse(0, 0, q.w, q.h, 0, 0, TAU); g.fill();
        g.restore(); g.globalAlpha = 1;
      }
    }
    for (i = 0; i < flying.length; i++) {
      var fl = flying[i];
      if (fl.t < 0) continue;
      var p = smooth(fl.t / fl.dur), to = slotPos(fl.slot % 10);
      var x = lerp(fl.x0, to.x, p), y = lerp(fl.y0, to.y, p) - Math.sin(Math.PI * p) * L.u * 0.25;
      Art.drawSprite(g, S.star, x, y, lerp(1, S.slotR / S.starR, p), 1, 0);
    }
  }
  // The oven: it squashes as its door opens, wiggles happily while the cake rises,
  // and glows and bobs once the cake is golden. Its window shows the cake baking.
  function drawOven(g) {
    var ov = Bakery.sprite('oven'), sq = ovenOpen * (reduced ? 0.01 : 0.04), rot = 0, bob = 0, glowK = ovenOpen;
    var bake = st.mode === 'bake', carry = Kitchen.T.carry, rising = bake && !st.ovenReady && st.mt > carry;
    if (rising && !reduced) rot = Math.sin(t * 9) * 0.025;
    if (bake && st.ovenReady) {
      bob = reduced ? 0 : Math.abs(Math.sin(t * 4)) * L.u * 0.02;
      glowK = Math.max(glowK, reduced ? 0.8 : 0.65 + 0.3 * Math.sin(t * 4));
    }
    g.save();
    g.translate(L.ovenX, L.ctY + L.u * 0.01 - bob);
    if (rot) g.rotate(rot);
    g.scale(1 + sq, 1 - sq);
    drawSpr(g, ov, 0, 0);
    var p = bake && st.mt > carry ? clamp((st.mt - carry) / T.rise, 0, 1) : st.mode === 'stack' && st.mt < T.takeOut ? 1 : -1;
    if (p >= 0) {
      var oc = Bakery.ovenCake(p);
      g.drawImage(oc.c, -oc.w / 2, -0.38 * ov.h - oc.h / 2, oc.w, oc.h);
    }
    if (glowK > 0.01) Art.drawSprite(g, S.glow, 0, -0.38 * ov.h, 0.6 + 0.4 * glowK, glowK, 0);
    g.restore();
  }
  function render(g) {
    g.drawImage(L.room, 0, 0, W, H);
    if (thumbs) g.drawImage(thumbs, L.win.x, L.win.y, L.win.w, L.win.h);
    Kitchen.drawWall(g);
    drawSpr(g, Bakery.sprite('stool'), L.stoolX, L.ctY + L.u * 0.04);
    drawBongo(g);
    drawFriend(g);
    var ct = Bakery.sprite('counter'), cw = Math.min(W, ct.w), ch = Math.min(H - L.ctY, ct.h);
    g.drawImage(ct.c, (ct.w - cw) / 2 * DPR, 0, cw * DPR, ch * DPR, 0, L.ctY, W, H - L.ctY);
    drawOven(g);
    var bl = Bakery.sprite('bell');
    g.save();
    g.translate(L.bellX, L.ctY + L.u * 0.015);
    if (bellRing > 0) g.rotate(Math.sin(bellRing * 30) * 0.2 * bellRing);
    drawSpr(g, bl, 0, 0);
    g.restore();
    Kitchen.draw(g, st.mode, st.mt);
    drawCake(g);
    drawBubble(g);
    drawButtons(g);
    drawHint(g);
    drawParts(g);
    drawStarRow(g);
  }

  // ------------------------------------------------------------------ resize
  function glowSprite(r) {
    var c = Art.makeCanvas(2 * r * DPR, 2 * r * DPR), g = c.getContext('2d');
    c.lw = 2 * r; c.lh = 2 * r;
    g.scale(DPR, DPR);
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,214,120,0.95)'); gr.addColorStop(0.5, 'rgba(249,166,70,0.5)'); gr.addColorStop(1, 'rgba(249,166,70,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 2 * r, 2 * r);
    return c;
  }
  // Bongo until Characters.drawBongo exists: a round cream teddy in blue overalls.
  function placeholderBongo(h) {
    var w = h * 0.7, c = Art.makeCanvas(w * DPR, h * DPR), g = c.getContext('2d');
    c.lw = w; c.lh = h;
    g.scale(DPR, DPR);
    var lw = Math.max(1.2, h * 0.016), fur = '#f8eed8', blue = '#2b6cb0';
    function blob(x, y, rx, ry, col) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = col; g.fill(); Art.ink(g, lw); g.stroke(); }
    blob(w * 0.36, h * 0.93, w * 0.13, h * 0.06, fur);
    blob(w * 0.64, h * 0.93, w * 0.13, h * 0.06, fur);
    blob(w * 0.5, h * 0.7, w * 0.3, h * 0.22, blue);
    blob(w * 0.22, h * 0.15, w * 0.1, w * 0.1, fur);
    blob(w * 0.78, h * 0.15, w * 0.1, w * 0.1, fur);
    blob(w * 0.5, h * 0.3, w * 0.33, h * 0.22, fur);
    blob(w * 0.56, h * 0.37, w * 0.13, h * 0.07, '#fffaf0');
    g.fillStyle = Art.PAL.ink;
    g.beginPath(); g.arc(w * 0.4, h * 0.27, h * 0.022, 0, TAU); g.fill();
    g.beginPath(); g.arc(w * 0.66, h * 0.27, h * 0.022, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(w * 0.57, h * 0.34, h * 0.025, h * 0.017, 0, 0, TAU); g.fill();
    g.beginPath(); g.arc(w * 0.56, h * 0.37, h * 0.035, 0.3, Math.PI - 0.3); Art.ink(g, lw * 0.8); g.stroke();
    return c;
  }
  function resize() {
    var oldW = W || 1;
    sync();
    var u = L.u = Math.min(M, 0.9 * H);
    L.ctY = Bakery.COUNTER * H;
    Bakery.build(u, DPR);
    L.room = Bakery.room(W, H, false);
    L.win = Bakery.windowRect(W, H);
    // Left to right: oven, Bongo, cake, friend. On narrow screens (portrait) they
    // overlap a little: Bongo stands just off the oven's door, the cake just off
    // Bongo, and the friend sits partly behind the cake (the head stays clear).
    L.ovenX = Math.max(0.1 * W, 0.15 * u);
    L.bongoX = Math.max(0.3 * W, L.ovenX + 0.2 * u);
    L.cakeX = Math.max(0.56 * W, L.bongoX + 0.28 * u);
    L.bellX = L.cakeX - 0.21 * u;      // clear of Bongo's belly in portrait
    L.stoolX = W - Math.max(0.14 * W, 0.14 * u);
    L.serveX = L.stoolX - 0.14 * u;
    L.friendH = 0.34 * u;
    L.bongoH = 0.34 * u;
    // the star game's flying scale, as js/scenes/street.js: no third Characters scale
    L.ppu = Math.min(H * 0.42, W * 0.52) / CHR.H * DPR;
    CHR.prerender(L.ppu);
    Friends.build(L.friendH, DPR);
    S.bongo = placeholderBongo(L.bongoH);
    S.glow = glowSprite(u * 0.12);
    S.starR = clamp(M * 0.05, 16, 34);
    S.star = Art.starSprite(S.starR, DPR, { face: true });
    S.spark = Art.starSprite(Math.max(5, u * 0.02), DPR, { glow: false });
    var rowW = Math.max(100, W - 12 - 170);           // left of #home and #mute
    S.slotStep = Math.min(clamp(M * 0.03, 10, 17) * 2.5, rowW / 10);
    S.slotR = S.slotStep / 2.5;
    S.bigR = clamp(M * 0.035, 12, 22);
    S.bigMax = Math.max(1, Math.floor(rowW / (2.2 * S.bigR)));
    S.bigStar = Art.starSprite(S.bigR, DPR, { glow: false });
    S.slotFull = Art.starSprite(S.slotR, DPR, { glow: false });
    S.slotEmpty = Art.starSprite(S.slotR, DPR, { empty: true, glow: false });
    layoutButtons();
    // the recipe card's neighbours: the wish bubble (the friend sitting), the star
    // row's 10 slots, and #fullscreen, #home and #mute at the top right (style.css)
    var wb = bubblePos(1);
    Kitchen.layout({
      W: W, H: H, M: M, DPR: DPR, u: u, ctY: L.ctY, cakeX: L.cakeX, ovenX: L.ovenX, win: L.win, reduced: reduced,
      bubble: { x: wb.x - wb.w / 2, y: wb.y - wb.h, w: wb.w, h: wb.h },
      stars: { x: 12, y: 14, w: 10 * S.slotStep, h: 2 * S.slotR },
      buttons: { x: W - 216, y: 0, w: 216, h: 84 }
    });
    bo.x = bo.x ? bo.x * W / oldW : L.bongoX;
    if (st.mode !== 'serve' && st.mode !== 'eat') cake.x = L.cakeX;
    if (st.mode === 'eat') cake.x = L.serveX;
    refitCake();
    buildThumbs();
  }

  Core.register('bakery', {
    home: 'street',
    clock: false,
    music: 'bakery',
    enter: function () {
      sync();
      st.enters++;
      Friends.build(L.friendH, DPR);     // another place may have cached its own friend size
      t = 0;
      parts.length = 0; flying.length = 0;
      visit = 0; shown = 0;
      for (var i = 0; i < 10; i++) slotPop[i] = 9;
      pops = {};
      bo.x = L.bongoX; bo.dir = 1; bo.walk = 0; bo.carry = 0;
      idle = 0; st.hint = false;
      loadCakes();
      buildThumbs();
      startVisit();
    },
    exit: function () {
      strokes.clear(); stirring.clear(); fingers.clear();
      parts.length = 0; flying.length = 0;
      tiers = [];
      st.shape = null; st.toppings = []; st.tiers = 0; st.ovenReady = false;
      Kitchen.reset(1);
      setMode('off');
    },
    update: function (dt) { sync(); update(dt); },
    render: function (g) { sync(); render(g); },
    pointer: function (type, p) { sync(); pointer(type, p); },
    resize: resize
  });

  if (window.__bella === undefined) window.__bella = {};
  window.__bella.bakery = {
    st: st,
    buttons: function () {
      return buttons().map(function (b) { return { id: b.id, x: b.x, y: b.y, r: b.r }; });
    },
    friendRect: function () { return friendRect(); },
    friendH: function () { return Friends.built().h; },
    cakeRect: function () {
      var r = cakeScreen();
      return r && { x: r.x, y: r.y, w: r.w, h: r.h };
    },
    kitchenRects: function () { return Kitchen.rects(); },
    tierRects: function () {
      if (['stack', 'decorate', 'serve', 'eat'].indexOf(st.mode) < 0) return [];
      return tierBoxes().map(function (r) { return { x: r.x, y: r.y, w: r.w, h: r.h }; });
    }
  };
})();
