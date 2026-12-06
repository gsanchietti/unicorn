/* bakery-kitchen.js - the bakery's kitchen: the picture recipe, the mixing bowl, the
 * stirring, the pans. Classic script: window.Kitchen. Needs window.Art, window.Core
 * and window.Bakery (js/art-bakery.js) loaded first; js/scenes/bakery.js uses it.
 *
 * The bakery scene keeps the mode machine (st.mode, the timings, Bongo, the oven,
 * the stacked tiers) and calls Kitchen for the kitchen modes. Kitchen keeps the
 * recipe's rules and the kitchen's own state, lays out its pieces and draws them.
 * Nothing here can go wrong for the child: a not-yet ingredient only wiggles, the
 * stir ring fills even for a finger that just holds, and nothing is ever taken.
 * Audio only through Core.snd: 'pour' (flour, sugar, milk land in the bowl; each
 * pan filled), 'crack' (an egg), 'plop' (the butter).
 *
 *   Kitchen.RECIPE = ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter']
 *   Kitchen.KINDS                the shelf's 5 ingredients, in card order
 *   Kitchen.T                    {fly, pour, carry, rise}: seconds for an ingredient's
 *                                flight to the bowl, for the batter to pour into one
 *                                pan, for the pans to go into the oven at the start of
 *                                'bake', and for the bowl to rise at the start of 'pour'
 *   Kitchen.reset(tiers)         a fresh kitchen for a cake of 1..3 tiers
 *   Kitchen.next() -> kind|null  the ingredient that glows now (null when all are in)
 *   Kitchen.add(kind) -> bool    a tap on that shelf ingredient: true when it was the
 *                                next one (it flies to the bowl; the step counts at
 *                                once, so rapid taps never add one twice), false when
 *                                it isn't (the scene then calls wiggle(kind))
 *   Kitchen.wiggle(kind)         that ingredient wiggles and the next one pulses bigger
 *   Kitchen.done() -> 0..6       recipe steps added; Kitchen.allIn() -> bool: all six
 *                                added and landed in the bowl
 *   Kitchen.stirAdd(radians)     adds to the stir ring (the absolute angle swept);
 *                                Kitchen.GOAL = 2.5 turns fills it
 *   Kitchen.stirDone() -> bool, Kitchen.stirP() -> 0..1
 *   Kitchen.spoon(angle)         the spoon follows the finger, angle around the bowl
 *   Kitchen.startPour() -> bool  a tap on the bowl in 'pour': true the first time;
 *                                Kitchen.startedPour() -> bool
 *   Kitchen.pourDone() -> bool   every pan filled (T.pour each, then 0.25 s)
 *   Kitchen.update(dt, mode)     flights, wiggles, the card's slide, the pouring
 *   Kitchen.layout(L)            L = {W, H, M, DPR, u, ctY, cakeX, ovenX, win, reduced,
 *                                bubble, stars, buttons} (the scene's layout, in CSS
 *                                px; win = the window rect; bubble, stars, buttons =
 *                                {x, y, w, h} of the wish bubble with the friend
 *                                sitting, of the star row's 10 slots and of the
 *                                top-right buttons: the card keeps clear of them)
 *   Kitchen.draw(g, mode, mt)    the kitchen on the counter (mt: seconds in the mode):
 *                                tiers: the empty bowl; recipe: the bowl, the shelf
 *                                buttons and flying ingredients; stir: the bowl, the
 *                                spoon, the swirl and the ring; pour: the bowl over the
 *                                pans; bake: the full pans going into the oven (T.carry)
 *   Kitchen.drawWall(g)          the recipe card, hung across the top of the window (recipe, stir)
 *   Kitchen.card() -> 0..1       how far the card has slid down (0 hidden; reset() hides it)
 *   Kitchen.buttons() -> [{id: 'shelf:<kind>', x, y, r}]   the shelf, in card order
 *   Kitchen.rects() -> {bowl, oven, card, shelf: {kind: {x, y, w, h}}}   on screen now
 *   Kitchen.hit(x, y) -> 'shelf:<kind>'|'bowl'|'oven'|null
 *   Kitchen.hintAt(mode) -> {x, y, r}|null   where the idle tap hint shows
 *   Kitchen.carry(i, mt) -> {x, y, k}|null   pan i's flight into the oven in 'bake'
 *
 * Layout (CSS px):
 *   the bowl: Bakery.bowl, bottom center at (cakeX, ctY + 0.015 u); in 'pour' it rises
 *   0.16 u (0.3 s) and, once tapped, moves over each pan in turn, tipped
 *   the shelf: 5 buttons in one row in the band below the counter (ctY + 0.05 u to
 *   H - max(10, 0.03 M)), r = min(0.1 M, (W - 16) / 11.5, band / 2.3) >= 0.06 M
 *   the card: Bakery.recipeCard, hung across the top of the window: centered on it,
 *   min(1.15 win.w, 0.62 u) wide, its bottom at 0.42 of the glass, so the saved cakes
 *   (the lower half of the glass) still show; it moves left and gets smaller (never
 *   under 0.09 u tall) where it would reach the friend's wish bubble, the star row or
 *   the top-right buttons; it slides down when the recipe starts and up after stir
 *   the pans: a row on the counter centered at cakeX, biggest on the left
 *   the stir ring: around the bowl's middle, radius 0.62 max(bowl w, h)
 */
(function () {
  'use strict';

  var Art = window.Art, Core = window.Core, Bakery = window.Bakery;
  var TAU = Math.PI * 2;
  var RECIPE = ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter'];
  var KINDS = ['flour', 'sugar', 'egg', 'milk', 'butter'];
  var SIZES = ['big', 'mid', 'small'];
  var GOAL = 2.5 * TAU;
  var T = { fly: 0.45, pour: 0.6, carry: 1, rise: 0.3 };
  var SOUND = { flour: 'pour', sugar: 'pour', egg: 'crack', milk: 'pour', butter: 'plop' };

  var L = { W: 1, H: 1, M: 1, DPR: 1, u: 1, ctY: 0, cakeX: 0, ovenX: 0, win: { x: 0, y: 0, w: 1, h: 1 }, reduced: false, bubble: null, stars: null, buttons: null };
  var K = { tiers: 1, done: 0, landed: 0, stir: 0, spin: 0, spoonA: -Math.PI / 2, flyers: [], wig: {}, pulse: 9, pour: -1, poured: 0, card: 0, clock: 0, rise: 0, pops: [] };
  var lay = { shelf: [], card: null, pans: [] };
  var glow = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function backOut(p) { p = clamp(p, 0, 1) - 1; return 1 + p * p * (2.6 * p + 1.6); }
  function snd() { Core.snd.apply(Core, arguments); }

  // ------------------------------------------------------------------ rules
  function reset(tiers) {
    K.tiers = clamp(tiers | 0, 1, 3);
    K.done = 0; K.landed = 0; K.stir = 0; K.spin = 0; K.spoonA = -Math.PI / 2;
    K.flyers = []; K.wig = {}; K.pulse = 9; K.pour = -1; K.poured = 0; K.rise = 0; K.pops = []; K.card = 0;
    layPans();
  }
  function next() { return K.done < RECIPE.length ? RECIPE[K.done] : null; }
  function add(kind) {
    if (!kind || kind !== next()) return false;
    var b = shelfButton(kind);
    K.flyers.push({ kind: kind, x0: b ? b.x : L.cakeX, y0: b ? b.y : L.ctY, t: 0 });
    K.done++;
    return true;
  }
  function wiggle(kind) { K.wig[kind] = 0; K.pulse = 0; }
  function allIn() { return K.landed >= RECIPE.length && !K.flyers.length; }
  function stirAdd(rad) {
    if (!isFinite(rad)) return;
    K.stir = Math.min(GOAL, K.stir + Math.abs(rad));
    K.spin += rad;
  }
  function stirDone() { return K.stir >= GOAL - 1e-9; }
  function stirP() { return stirDone() ? 1 : K.stir / GOAL; }
  function startPour() {
    if (K.pour >= 0) return false;
    K.pour = 0;
    return true;
  }
  function pourDone() { return K.pour >= K.tiers * T.pour + 0.25; }

  // ------------------------------------------------------------------ update
  function update(dt, mode) {
    K.clock += dt;
    for (var i = K.flyers.length - 1; i >= 0; i--) {
      var f = K.flyers[i];
      f.t += dt;
      if (f.t >= T.fly) {
        K.flyers.splice(i, 1);
        K.landed++;
        snd(SOUND[f.kind] || 'plop');
        var bw = bowlBox();
        for (var j = 0; j < (L.reduced ? 2 : 5); j++) K.pops.push({ x: bw.x + bw.w / 2 + (Math.random() - 0.5) * bw.w * 0.5, y: bw.y + bw.h * 0.3, vx: (Math.random() - 0.5) * L.u * 0.4, vy: -L.u * (0.2 + Math.random() * 0.3), t: 0 });
      }
    }
    for (i = K.pops.length - 1; i >= 0; i--) {
      var q = K.pops[i];
      q.t += dt; q.vy += L.u * 2 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.t > 0.5) K.pops.splice(i, 1);
    }
    for (var k in K.wig) if (K.wig[k] < 9) K.wig[k] += dt;
    if (K.pulse < 9) K.pulse += dt;
    var want = mode === 'recipe' || mode === 'stir' ? 1 : 0;
    K.card = want ? Math.min(1, K.card + dt / 0.4) : Math.max(0, K.card - dt / 0.35);
    K.rise = mode === 'pour' ? Math.min(1, K.rise + dt / T.rise) : 0;
    if (mode === 'pour' && K.pour >= 0) {
      K.pour += dt;
      var now = Math.floor(K.pour / T.pour);
      while (K.poured <= now && K.poured < K.tiers) { K.poured++; snd('pour'); }
    }
  }

  // ------------------------------------------------------------------ layout
  function layout(l) {
    for (var k in l) L[k] = l[k];
    var u = L.u, A = L.ctY + u * 0.05, B = L.H - Math.max(10, L.M * 0.03);
    var r = Math.min(L.M * 0.1, (L.W - 16) / 11.5, (B - A) / 2.3), row = 2.3 * r * KINDS.length;
    lay.shelf = KINDS.map(function (kind, i) {
      return { id: 'shelf:' + kind, kind: kind, x: L.W / 2 - row / 2 + 2.3 * r * (i + 0.5), y: (A + B) / 2, r: r };
    });
    // The card hangs across the top of the window, above the saved cakes (they stand
    // in the lower half of the glass). Its neighbours come from the scene: L.bubble
    // (the friend's wish bubble), L.stars (the star row) and L.buttons (#fullscreen,
    // #home, #mute). It never crosses the bubble: it moves left, at most a quarter of
    // the window, then shrinks. Where it stands under the star row or the buttons it
    // shrinks to fit below them, down to 0.09 u tall, and only then moves down.
    var card = Bakery.recipeCard(0), ar = card.h / card.w, cw = Math.min(L.win.w * 1.15, card.w), ch = cw * ar;
    var bottom = L.win.y + L.win.h * 0.42, x0 = L.win.x + L.win.w / 2 - cw / 2;
    var right = Infinity;          // the card's right edge may not pass this x
    if (L.bubble && bottom > L.bubble.y && bottom - ch < L.bubble.y + L.bubble.h) right = L.bubble.x - 0.015 * u;
    if (x0 + cw > right) {
      x0 = Math.max(8, L.win.x - 0.25 * L.win.w, right - cw);
      cw = Math.min(cw, right - x0); ch = cw * ar;
    }
    var minTop = 4;                // the card's top edge may not rise above this y
    if (L.buttons && x0 + cw > L.buttons.x) minTop = L.buttons.y + L.buttons.h;
    if (L.stars && x0 < L.stars.x + L.stars.w + 6) minTop = Math.max(minTop, L.stars.y + L.stars.h + 4);
    if (bottom - ch < minTop) {
      var ch2 = Math.max(u * 0.09, bottom - minTop), cw2 = ch2 / ar;
      if (cw2 < cw) { x0 += (cw - cw2) * (right < Infinity ? 1 : 0.5); cw = cw2; ch = ch2; }
    }
    lay.card = { x: x0, y: Math.max(minTop, bottom - ch), w: cw, h: ch };
    var gr = Math.round(r * 1.5);
    glow = Art.makeCanvas(2 * gr * L.DPR, 2 * gr * L.DPR);
    var g = glow.getContext('2d');
    g.scale(L.DPR, L.DPR);
    var rg = g.createRadialGradient(gr, gr, gr * 0.5, gr, gr, gr);
    rg.addColorStop(0, 'rgba(255,226,120,0.95)'); rg.addColorStop(0.6, 'rgba(255,214,110,0.5)'); rg.addColorStop(1, 'rgba(255,214,110,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 2 * gr, 2 * gr);
    glow.lr = gr;
    layPans();
  }
  function layPans() {
    var n = K.tiers, list = [], gap = L.u * 0.03, wsum = 0, i;
    for (i = 0; i < n; i++) { var p = Bakery.pan(SIZES[i]); list.push(p); wsum += p.w; }
    wsum += gap * (n - 1);
    var x = L.cakeX - wsum / 2;
    lay.pans = list.map(function (p) { var o = { x: x + p.w / 2, y: L.ctY + L.u * 0.015, w: p.w, h: p.h }; x += p.w + gap; return o; });
  }
  function shelfButton(kind) {
    for (var i = 0; i < lay.shelf.length; i++) if (lay.shelf[i].kind === kind) return lay.shelf[i];
    return null;
  }
  // the bowl's place now: bottom center, tilt
  function bowlPos() {
    var x = L.cakeX, y = L.ctY + L.u * 0.015, a = 0;
    if (K.rise > 0) {
      var up = smooth(K.rise) * L.u * 0.16;
      y -= up;
      if (K.pour >= 0) {
        var i = Math.min(K.tiers - 1, Math.floor(K.pour / T.pour)), f = K.pour / T.pour - i;
        var px = lay.pans[i] ? lay.pans[i].x - L.u * 0.08 : x, from = i ? lay.pans[i - 1].x - L.u * 0.08 : x;
        var done = K.pour >= K.tiers * T.pour;
        x = done ? lerp(lay.pans[K.tiers - 1].x - L.u * 0.08, x, smooth((K.pour - K.tiers * T.pour) / 0.25)) : lerp(from, px, smooth(f / 0.25));
        a = done ? 0 : 0.9 * smooth(f / 0.25) * (1 - smooth((f - 0.8) / 0.2));
      }
    }
    return { x: x, y: y, a: a };
  }
  function bowlBox() {
    var b = Bakery.bowl(0), p = bowlPos();
    return { x: p.x - b.w / 2, y: p.y - b.h, w: b.w, h: b.h };
  }
  function ovenBox() {
    var ov = Bakery.sprite('oven'), y = L.ctY + L.u * 0.01;
    return { x: L.ovenX - ov.w / 2, y: y - ov.h, w: ov.w, h: ov.h };
  }
  function rects() {
    var shelf = {};
    lay.shelf.forEach(function (b) { shelf[b.kind] = { x: b.x - b.r, y: b.y - b.r, w: 2 * b.r, h: 2 * b.r }; });
    return { bowl: bowlBox(), oven: ovenBox(), card: lay.card, shelf: shelf };
  }
  function buttons() { return lay.shelf.map(function (b) { return { id: b.id, x: b.x, y: b.y, r: b.r }; }); }
  function inBox(r, x, y, pad) { return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad; }
  function hit(x, y) {
    var best = null, bd = Infinity;
    lay.shelf.forEach(function (b) {
      var d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r * 1.15 && d < bd) { bd = d; best = b.id; }
    });
    if (best) return best;
    var pad = L.M * 0.02;
    if (inBox(bowlBox(), x, y, pad)) return 'bowl';
    if (inBox(ovenBox(), x, y, pad)) return 'oven';
    return null;
  }
  function hintAt(mode) {
    if (mode === 'recipe') { var b = shelfButton(next()); return b ? { x: b.x, y: b.y, r: b.r } : null; }
    if (mode === 'stir' || mode === 'pour') { var w = bowlBox(); return { x: w.x + w.w / 2, y: w.y + w.h * 0.55, r: w.w * 0.4 }; }
    return null;
  }
  // pan i flying from the counter into the oven door during the first T.carry s of 'bake'
  function carry(i, mt) {
    var p = lay.pans[i];
    if (!p) return null;
    var f = clamp((mt - i * 0.15) / (T.carry - 0.3), 0, 1);
    if (f >= 1) return null;
    var ov = ovenBox(), tx = L.ovenX, ty = ov.y + ov.h * 0.62 + p.h * 0.4, e = smooth(f);
    return { x: lerp(p.x, tx, e), y: lerp(p.y, ty, e) - Math.sin(Math.PI * f) * L.u * 0.12, k: lerp(1, 0.45, e) };
  }

  // ------------------------------------------------------------------ draw
  function blit(g, s, x, y, k) { g.drawImage(s.c, x - s.w * k / 2, y - s.h * k, s.w * k, s.h * k); }
  function drawBowl(g, fill, mode) {
    var b = Bakery.bowl(fill), p = bowlPos();
    g.save();
    g.translate(p.x, p.y - b.h / 2);
    if (p.a) g.rotate(p.a);
    g.drawImage(b.c, -b.w / 2, -b.h / 2, b.w, b.h);
    var rimY = b.rim - b.h / 2;
    if (mode === 'stir') {
      // the swirl in the batter, turning with the stirring
      g.strokeStyle = 'rgba(217,163,38,0.55)';
      g.lineWidth = Math.max(1.5, L.u * 0.007);
      g.lineCap = 'round';
      for (var i = 0; i < 2; i++) {
        g.beginPath();
        g.ellipse(0, rimY - b.h * 0.08, b.rx * (0.3 + 0.25 * i), b.h * (0.035 + 0.025 * i), 0, K.spin + i * 2, K.spin + i * 2 + 2.2);
        g.stroke();
      }
      // the spoon: its tip in the batter, going round with the finger
      var sp = Bakery.spoon(), a = K.spoonA;
      g.save();
      g.translate(Math.cos(a) * b.rx * 0.45, rimY - b.h * 0.06 + Math.sin(a) * b.h * 0.05);
      g.rotate(Math.cos(a) * 0.35);
      g.drawImage(sp.c, -sp.w / 2, -sp.h, sp.w, sp.h);
      g.restore();
    }
    g.restore();
    if (mode === 'pour' && K.pour >= 0 && K.pour < K.tiers * T.pour) {
      // the batter's stream from the bowl's lip into the pan
      var i2 = Math.floor(K.pour / T.pour), f = K.pour / T.pour - i2, pan = lay.pans[i2];
      if (pan && f > 0.2 && f < 0.85) {
        var lipX = p.x + b.rx * 0.8, lipY = p.y - b.h * 0.55;
        g.strokeStyle = '#f8dc8c';
        g.lineWidth = L.u * 0.025;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(lipX, lipY); g.quadraticCurveTo(pan.x + L.u * 0.02, lipY, pan.x, pan.y - pan.h * 0.6); g.stroke();
      }
    }
  }
  function drawShelf(g) {
    var nx = next(), t = K.clock;
    for (var i = 0; i < lay.shelf.length; i++) {
      var b = lay.shelf[i], ic = Bakery.icon(b.id), r = b.r, x = b.x, y = b.y;
      if (b.kind === nx) {
        var pulse = K.pulse < 0.6 ? 1 + 0.22 * Math.sin(Math.PI * K.pulse / 0.6) : 1;
        var bob = L.reduced ? 0 : Math.sin(t * 4) * r * 0.06;
        y += bob;
        r *= (L.reduced ? 1.04 : 1.04 + 0.03 * Math.sin(t * 3)) * pulse;
        var gk = (r * 1.5) / glow.lr;
        g.globalAlpha = L.reduced ? 0.85 : 0.7 + 0.25 * Math.sin(t * 3);
        g.drawImage(glow, x - glow.lr * gk, y - glow.lr * gk, 2 * glow.lr * gk, 2 * glow.lr * gk);
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(249,233,142,0.8)';           // a gold ring, like the chosen tool's
        g.beginPath(); g.arc(x, y, r * 1.16, 0, TAU); g.fill();
        g.lineWidth = Math.max(2, r * 0.08); g.strokeStyle = Art.PAL.ink; g.stroke();
      } else {
        var w = K.wig[b.kind];
        if (w !== undefined && w < 0.5) x += Math.sin(w * 40) * r * (L.reduced ? 0.04 : 0.12) * (1 - w / 0.5);
        if (!nx) g.globalAlpha = 0.6;
      }
      g.drawImage(ic.c, x - r, y - r, 2 * r, 2 * r);
      g.globalAlpha = 1;
    }
  }
  function drawFlyers(g) {
    var bw = bowlBox(), tx = bw.x + bw.w / 2, ty = bw.y + bw.h * 0.25;
    for (var i = 0; i < K.flyers.length; i++) {
      var f = K.flyers[i], p = clamp(f.t / T.fly, 0, 1), e = smooth(p), s = Bakery.ingredient(f.kind);
      var x = lerp(f.x0, tx, e), y = lerp(f.y0, ty, e) - Math.sin(Math.PI * p) * L.u * 0.18, k = lerp(1, 0.7, e);
      g.save();
      g.translate(x, y);
      if (!L.reduced && f.kind !== 'egg') g.rotate(-0.9 * smooth((p - 0.6) / 0.4));
      g.drawImage(s.c, -s.w * k / 2, -s.h * k / 2, s.w * k, s.h * k);
      g.restore();
    }
    g.fillStyle = 'rgba(255,248,230,0.95)';
    for (i = 0; i < K.pops.length; i++) {
      var q = K.pops[i];
      g.beginPath(); g.arc(q.x, q.y, L.u * 0.01 * (1 - q.t / 0.5), 0, TAU); g.fill();
    }
  }
  function drawRing(g) {
    var bw = bowlBox(), cx = bw.x + bw.w / 2, cy = bw.y + bw.h / 2, R = Math.max(bw.w, bw.h) * 0.62, lw = Math.max(4, L.u * 0.022);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = lw;
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    var p = stirP();
    if (p > 0.005) {
      g.strokeStyle = Art.PAL.star || '#f8d648'; g.lineWidth = lw * 0.8;
      g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + p * TAU); g.stroke();
    }
  }
  function drawPans(g, mode, mt) {
    for (var i = 0; i < lay.pans.length; i++) {
      var p = lay.pans[i], full = K.pour >= (i + 0.85) * T.pour || mode === 'bake', s = Bakery.pan(SIZES[i], full);
      if (mode === 'bake') {
        var c = carry(i, mt);
        if (c) blit(g, s, c.x, c.y, c.k);
        continue;
      }
      blit(g, s, p.x, p.y, backOut(K.rise * 1.6 - i * 0.2));
    }
  }
  function draw(g, mode, mt) {
    if (mode === 'tiers') drawBowl(g, 0, mode);
    else if (mode === 'recipe') { drawBowl(g, K.landed, mode); drawShelf(g); drawFlyers(g); }
    else if (mode === 'stir') { drawRing(g); drawBowl(g, 6, mode); }
    else if (mode === 'pour') { drawPans(g, mode, mt); drawBowl(g, K.pour >= K.tiers * T.pour ? 0 : 6, mode); }
    else if (mode === 'bake') drawPans(g, mode, mt);
  }
  function drawWall(g) {
    if (K.card < 0.01 || !lay.card) return;
    var c = lay.card, s = Bakery.recipeCard(K.landed), e = smooth(K.card), y = c.y - (1 - e) * (c.y + c.h);
    g.drawImage(s.c, c.x, y, c.w, c.h);
  }

  window.Kitchen = {
    RECIPE: RECIPE, KINDS: KINDS, T: T, GOAL: GOAL,
    reset: reset, next: next, add: add, wiggle: wiggle,
    done: function () { return K.done; }, allIn: allIn, card: function () { return K.card; },
    stirAdd: stirAdd, stirDone: stirDone, stirP: stirP,
    spoon: function (a) { K.spoonA = a; },
    startPour: startPour, startedPour: function () { return K.pour >= 0; }, pourDone: pourDone,
    update: update, layout: layout, draw: draw, drawWall: drawWall,
    buttons: buttons, rects: rects, hit: hit, hintAt: hintAt, carry: carry
  };
})();
