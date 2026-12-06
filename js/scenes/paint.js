/* scenes/paint.js - the painted wall: six line drawings from the bedroom wall hang
 * as frames; a tap opens one big, in ink lines only. She picks a paint pot and
 * taps (or drags over) a part of the picture: it fills with that color, in
 * colored pencil. Any color goes anywhere: nothing is ever wrong. When every part
 * has a color the picture sways and sparkles and gives 3 stars. Her colors are
 * saved, so the frames show her pictures the next time.
 *
 * Registers the 'paint' scene with window.Core (home: 'street', no day/night
 * cycle, music: 'paint').
 * Uses window.Art, window.Mural (js/art-mural.js) and window.Characters; audio
 * only through Core.snd ('rustle' a picture opens, 'plop' a pot, 'brush' (n: the
 * pot's index 0..8) or 'wipe' (the sponge) when a part changes, 'wipe' and a water
 * splash for the clean button, 'fanfare', 'star', 'say' 'bravissima' / 'chebello'
 * in turn for a finished picture). No Friends are drawn here.
 *
 * Modes (st.mode):
 *   pick   the six frames (thumbnails) on the cream wall, 2 x 3 in portrait, 3 x 2
 *          in landscape; a finished picture has a small star on its frame. A tap
 *          on a frame: 'rustle', the picture opens (open, a 0.4 s zoom from its
 *          frame; instant with reduced motion) -> paint.
 *   open   the zoom; taps are ignored.
 *   paint  the picture S across, the pots, the back button and the clean button.
 *          The tool starts on 'color:mushroom'. A tap on a pot selects it ('plop',
 *          it hops and stays raised).
 *          Only the first finger paints; others are ignored until it lifts.
 *          A pointer down in the picture's box (plus a margin of 60 picture units)
 *          paints Mural.hit(pic, x, y, true) (a tap on a line or just beside a part
 *          colors the nearest part); a move of the same finger paints
 *          Mural.hit(pic, x, y, false), only when the part differs from the last
 *          one this stroke touched. A hit sets colors[id]: the pot's color; for
 *          'rainbow' the next of Mural.RAINBOW (one step per part painted, never
 *          the color the part already has); for 'sponge' it is deleted. Nothing
 *          else happens when the value doesn't change. Otherwise the fill canvas
 *          is recomposed with Mural.paint (st.composes + 1), the new fill spreads
 *          from the finger in a growing circle (0.35 s; instant with reduced
 *          motion), 'brush' or 'wipe', a few sparkles in the color, Bella's horn
 *          glows. When every part has a color and paid is not set -> done.
 *          The clean button (a bucket of water): press and hold 1 s, a ring fills
 *          around it; letting go early does nothing. Then every part fades back to
 *          the wall (0.6 s, 'wipe', a water splash), colors = {} is saved. Stars
 *          already given stay.
 *          After 5 s idle Art.drawTapHint shows on an unpainted part's `at` (on
 *          the back button when the picture is full); any down hides it (st.hint).
 *   done   3 s: the picture sways and pulses a little, sparkles, confetti,
 *          'fanfare', "Bravissima!" or "Che bello!" in turn, Core.addStars(3) once
 *          (paid = true), 3 stars fly to the star row, Bella is happy. Then ->
 *          paint: she can go on recoloring. Taps during done still paint.
 *   back (in paint or done): saves, remakes that thumbnail -> pick.
 *   off    while away. enter() always starts in pick.
 * Stars: 3 per finished picture, once per opening (paid is cleared when a picture
 * is opened from its frame). A picture is finished by the change that leaves
 * every part colored, so a full picture opened again gives its 3 stars on the
 * first change that keeps it full (as every cake is loved in the bakery).
 *
 * Saved: 'bella.paintings', JSON {"<pic>": {"<regionId>": "<colorId>", ...}, ...},
 * only painted regions listed; written on pointer up when something changed, on
 * back, after a clean and in exit(), never per frame or per move. Read in
 * try/catch: unknown pictures, regions and color ids are dropped; anything else
 * (not an object, a parse error) counts as unpainted.
 *
 * Per frame: only drawImage, transforms and one circle clip for the spreading
 * fill (two fill canvases: before and after the change). No path fills of the
 * regions, no grain, no filters.
 *
 * Layout (CSS px; resize()), u = min(M, 0.9 H):
 *   portrait   S = min(0.92 W, 0.5 H) (smaller if the rows wouldn't fit), the
 *              picture's top at max(0.12 H, 86), centered; below it two rows of 6
 *              buttons (9 colors, rainbow, sponge, back), each
 *              max(0.12 M, min(W / 6.4, 0.16 M)) across; the clean button bottom
 *              right; Bella min(0.3 u, 0.2 H) tall at the bottom left.
 *   landscape  (W / H > 1.2) S = min(0.8 H, 0.42 W) centered at 0.4 W, 0.5 H; the
 *              12 buttons in a 4 x 3 grid to its right, below #home and #mute
 *              (y >= 88; buttons and S shrink so each is >= 0.12 M across); the
 *              clean button in the left strip under the star row, Bella under it.
 *   frames     each at least 0.26 M across, Bella at the bottom left (portrait) or
 *              in a strip on the left (landscape).
 *   star row   10 slots at the top left (the stars of this visit), a big star per 10
 *   Bella      drawn from the star game's flying-scale ppu (min(0.42 H, 0.52 W) /
 *              Characters.H * DPR): Characters keeps 2 cached scales.
 *
 * Debug hook window.__bella.paint:
 *   st          {mode, pic, tool, colors, filled, total, paid, finished, composes,
 *               enters, hint} (colors: the open picture's map; finished: pictures
 *               finished since load)
 *   frames()    [{pic, x, y, r, full}] on screen (pick)
 *   buttons()   [{id, x, y, r}] shown now: 'color:*', 'rainbow', 'sponge', 'back',
 *               'clean' (paint and done)
 *   picRect()   {x, y, s} on screen, or null in pick
 *   regions()   [{id, x, y, color}]: each region's `at` on screen, its color or null
 *   hit(x, y)   the region id a tap there would paint (screen coords, loose), or null
 *   open(pic)   same as a tap on that frame, without the zoom
 *   saved()     the parsed bella.paintings as the scene holds it
 */
(function () {
  'use strict';

  var Art = window.Art, Core = window.Core, CHR = window.Characters, Mural = window.Mural;
  var TAU = Math.PI * 2;
  var snd = Core.snd;

  var PICS = Mural.PICS, RAINBOW = Mural.RAINBOW;
  var COLOR_IDS = Mural.COLORS.map(function (c) { return c.id; });
  var BTN_IDS = COLOR_IDS.map(function (c) { return 'color:' + c; }).concat(['rainbow', 'sponge', 'back']);
  var KEY = 'bella.paintings';
  var T = { zoom: 0.4, spread: 0.35, wipe: 0.6, done: 3, hold: 1, idle: 5 };
  var MARGIN = 60;          // picture units around the picture's box where a tap still paints
  var FOOT = 1050;          // rig y of Bella's hooves at rest (Characters.H = 1100)

  var W = 0, H = 0, M = 0, DPR = 1, reduced = false;
  function sync() { W = Core.W; H = Core.H; M = Core.M; DPR = Core.DPR; reduced = Core.reduced; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(p) { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // ------------------------------------------------------------------ state
  var st = {
    mode: 'off', mt: 0, pic: null, tool: 'color:mushroom', colors: {}, filled: 0, total: 0,
    paid: false, finished: 0, composes: 0, enters: 0, hint: false
  };
  var paintings = {};       // {pic: {regionId: colorId}}, as saved
  var thumbs = {};          // pic -> canvas
  var t = 0, idle = 0, hap = 0, glowK = 0, rbi = 0, sayK = 0, dirty = false;
  var active = null;        // the finger that paints now, or null
  var stroke = null;        // {last}: the last part this finger touched
  var hold = null;          // the clean button held: {id, t}
  var fx = null;            // {kind: 'spread'|'wipe', x, y, r, t}: x, y in picture px
  var zoom = null;          // {from: {x, y, s}, t}
  var pops = {};            // button id -> seconds since it was tapped
  var parts = [], flying = [];
  var visit = 0, shown = 0, slotPop = [];
  var fillA = null, fillB = null;   // the fill before and after the last change (S at DPR)
  var L = { u: 1, S: 1, px: 0, py: 0, btns: [], clean: null, frames: [], fs: 1 };
  var S = {};
  var bpose = { t: 0, run: 0, walk: 0, stride: 0, wave: 0, happy: 0, look: 0, glow: 0.5, face: undefined };

  // ---------------------------------------------------------------- storage
  function cleanPic(pic, v) {
    var out = {};
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    Mural.regions(pic).forEach(function (r) {
      if (own(v, r.id) && typeof v[r.id] === 'string' && COLOR_IDS.indexOf(v[r.id]) >= 0) out[r.id] = v[r.id];
    });
    return out;
  }
  function loadPaintings() {
    var data = null, out = {};
    try { data = JSON.parse(Core.load(KEY) || 'null'); } catch (e) { data = null; }
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      PICS.forEach(function (p) { if (own(data, p)) out[p] = cleanPic(p, data[p]); });
    }
    return out;
  }
  function save() {
    if (st.pic) paintings[st.pic] = copy(st.colors);
    dirty = false;
    try { Core.store(KEY, JSON.stringify(paintings)); } catch (e) { /* never break the game */ }
  }
  function copy(o) { var r = {}; for (var k in o) if (own(o, k)) r[k] = o[k]; return r; }
  function countFilled(pic, colors) {
    var n = 0;
    Mural.regions(pic).forEach(function (r) { if (colors[r.id]) n++; });
    return n;
  }
  function isFull(pic) {
    var c = paintings[pic] || {};
    return countFilled(pic, c) === Mural.regions(pic).length;
  }

  // ----------------------------------------------------------------- layout
  function layoutPaint() {
    var u = L.u, land = W / H > 1.2;
    var bsMin = 0.12 * M, bsPref = Math.max(bsMin, Math.min(W / 6.4, 0.16 * M));
    var Sz, bs, step, i, k;
    L.btns = [];
    L.land = land;
    if (!land) {
      var top = Math.max(0.12 * H, 86), gap = 0.02 * H, rowsBottom = 0, below = 0, side = false;
      Sz = Math.min(0.92 * W, 0.5 * H);
      bs = bsPref; step = Math.min((W - 8) / 6, bs * 1.15); bs = Math.min(bs, step);
      // the clean button and Bella go below the rows; on squarish screens, where
      // there is no room for them there, beside the picture
      for (k = 0; k < 16; k++) {
        rowsBottom = top + Sz + gap + 2 * step;
        below = H - rowsBottom - 8;
        if (below >= 0.13 * M + 12) break;
        if (below >= 0 && (W - Sz) / 2 >= 0.13 * M + 16) { side = true; break; }
        if (Sz < 0.3 * M) break;
        Sz *= 0.95;
      }
      L.S = Sz; L.px = (W - Sz) / 2; L.py = top;
      var y1 = top + Sz + gap + step / 2;
      for (i = 0; i < 12; i++) {
        L.btns.push({ id: BTN_IDS[i], x: W / 2 + ((i % 6) - 2.5) * step, y: y1 + Math.floor(i / 6) * step, r: bs / 2 });
      }
      var want = Math.min(Math.max(0.1 * M, 0.7 * bs), 0.16 * M), cr, hh;
      if (!side) {
        // the clean button below the rows, on the right, never touching them
        cr = Math.max(0.065 * M, Math.min(want, (below - 12) / 2));
        L.clean = {
          id: 'clean', x: W - Math.max(0.04 * W, 8) - cr,
          y: clamp(rowsBottom + below / 2 + 4, rowsBottom + 6 + cr, H - 8 - cr), r: cr
        };
        hh = Math.min(0.3 * u, 0.2 * H, Math.max(0.08 * H, below - 4));
        L.hero = { x: Math.max(0.04 * W, 8) + 0.45 * hh, y: H - Math.max(6, 0.03 * H), h: hh };
      } else {
        var sw = L.px;                      // the strips left and right of the picture
        cr = Math.max(0.065 * M, Math.min(want, (sw - 16) / 2));
        L.clean = { id: 'clean', x: L.px + Sz + sw / 2, y: top + Sz - cr, r: cr };
        hh = Math.min(0.3 * u, 0.2 * H, (sw - 8) / 0.85, 0.7 * Sz);
        L.hero = { x: sw / 2, y: top + Sz, h: hh };
      }
    } else {
      var gtop = 88, cx = 0.4 * W;
      Sz = Math.min(0.8 * H, 0.42 * W);
      bs = bsPref;
      var x0, aw, ah = H - 8 - gtop;
      for (k = 0; k < 12; k++) {
        x0 = cx + Sz / 2 + 0.02 * W; aw = W - 8 - x0;
        step = Math.min(aw / 4, ah / 3, bsPref * 1.15);
        bs = Math.min(bsPref, step);
        if (bs >= bsMin - 0.01 || Sz < 0.35 * M) break;
        Sz *= 0.94;
      }
      L.S = Sz; L.px = cx - Sz / 2; L.py = (H - Sz) / 2;
      var gx = x0 + (aw - 4 * step) / 2 + step / 2, gy = gtop + (ah - 3 * step) / 2 + step / 2;
      for (i = 0; i < 12; i++) {
        L.btns.push({ id: BTN_IDS[i], x: gx + (i % 4) * step, y: gy + Math.floor(i / 4) * step, r: bs / 2 });
      }
      var strip = L.px, rowBottom = 14 + 2 * S.slotR + 6 + 2 * S.bigR;
      var cr2 = clamp(Math.min(Math.max(0.1 * M, 0.7 * bs), strip / 2 - 8), 0.065 * M, 0.16 * M);
      L.clean = { id: 'clean', x: Math.max(strip / 2, cr2 + 8), y: rowBottom + 10 + cr2, r: cr2 };
      var foot = H - Math.max(6, 0.03 * H);
      var hh2 = Math.min(0.3 * u, foot - (L.clean.y + cr2) - 10, 1.1 * Math.max(40, strip - 16));
      L.hero = { x: Math.max(strip / 2, 0.45 * hh2 + 8), y: foot, h: Math.max(0.06 * H, hh2) };
    }
  }
  // The six frames: 2 x 3 with Bella below them in portrait, 3 x 2 with Bella in a
  // strip on the left in landscape; on screens where that leaves the frames under
  // 0.26 M across, the grid that gives the biggest frames, and Bella in what is left.
  function layoutFrames() {
    var u = L.u, land = W / H > 1.2, gx = 12, gy = land ? 12 : 0.025 * H;
    var top = land ? 88 : Math.max(0.12 * H, 86), bottom = H - 8, foot = H - Math.max(6, 0.03 * H);
    var hb = land ? Math.min(0.3 * u, 0.35 * H) : Math.min(0.3 * u, 0.2 * H), strip = 0.8 * hb + 16;
    function fit(cols, rows, x0, y1) {
      return Math.min((W - 8 - x0 - (cols - 1) * gx) / cols, (y1 - top - (rows - 1) * gy) / rows);
    }
    var opts = [
      { cols: 2, rows: 3, x0: 8, f: fit(2, 3, 8, bottom - hb - 4), bella: 'below' },
      { cols: 3, rows: 2, x0: strip, f: fit(3, 2, strip, bottom), bella: 'strip' }
    ];
    var pick = land ? (opts[1].f >= 0.26 * M ? opts[1] : null) : (opts[0].f >= 0.26 * M ? opts[0] : null);
    if (!pick) {
      var a = { cols: 2, rows: 3, x0: 8, f: fit(2, 3, 8, bottom), bella: 'left' };
      var b = { cols: 3, rows: 2, x0: 8, f: fit(3, 2, 8, bottom), bella: 'left' };
      pick = [opts[0], opts[1], a, b].reduce(function (m, o) { return o.f > m.f ? o : m; });
    }
    var f = pick.f, gw = pick.cols * f + (pick.cols - 1) * gx, i;
    var x0 = pick.x0 + (W - 8 - pick.x0 - gw) / 2 + f / 2;
    L.frames = [];
    for (i = 0; i < 6; i++) {
      L.frames.push({ pic: PICS[i], x: x0 + (i % pick.cols) * (f + gx), y: top + f / 2 + Math.floor(i / pick.cols) * (f + gy), r: f / 2 });
    }
    var fb = top + pick.rows * f + (pick.rows - 1) * gy, side = x0 - f / 2 - 8;
    if (pick.bella === 'strip') L.heroPick = { x: pick.x0 / 2, y: foot, h: hb };
    else {
      if (pick.bella === 'left') hb = clamp(Math.max(foot - fb - 6, side / 0.8), 0.1 * H, hb);
      L.heroPick = { x: Math.max(0.04 * W, 8) + 0.45 * hb, y: foot, h: hb };
    }
    L.fs = f;
    L.thumb = Math.round(f * 0.8);
  }

  // ------------------------------------------------------------- fill canvases
  function mkFill() {
    var c = Art.makeCanvas(L.S * DPR, L.S * DPR);
    return { c: c, g: c.getContext('2d') };
  }
  function compose() {
    if (!fillB || !st.pic) return;
    var g = fillB.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, fillB.c.width, fillB.c.height);
    g.setTransform(fillB.c.width / L.S, 0, 0, fillB.c.height / L.S, 0, 0);
    Mural.paint(g, st.pic, st.colors, 0, 0, L.S);
    st.composes++;
  }
  function keepBefore() {          // fillA = what fillB shows now
    var g = fillA.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, fillA.c.width, fillA.c.height);
    g.drawImage(fillB.c, 0, 0);
  }
  function rebuildFills() {
    fillA = mkFill(); fillB = mkFill();
    fx = null;
    if (st.pic) { compose(); keepBefore(); }
  }
  function remakeThumb(pic) {
    thumbs[pic] = Mural.thumb(pic, paintings[pic] || {}, L.thumb);
  }

  // ------------------------------------------------------------------ flow
  function setMode(m) { st.mode = m; st.mt = 0; }
  function openPic(pic, animate) {
    var fr = null;
    for (var i = 0; i < L.frames.length; i++) if (L.frames[i].pic === pic) fr = L.frames[i];
    if (!fr) return;
    st.pic = pic;
    st.colors = copy(paintings[pic] || {});
    st.total = Mural.regions(pic).length;
    st.filled = countFilled(pic, st.colors);
    st.paid = false;
    st.tool = 'color:mushroom';
    st.hint = false;
    idle = 0; rbi = 0; hold = null; stroke = null; dirty = false;
    pops = {};
    compose(); keepBefore();
    fx = null;
    snd('rustle');
    if (animate && !reduced) {
      zoom = { from: { x: fr.x - L.thumb / 2, y: fr.y - L.thumb / 2, s: L.thumb }, t: 0 };
      setMode('open');
    } else { zoom = null; setMode('paint'); }
  }
  function back() {
    save();
    if (st.pic) remakeThumb(st.pic);
    st.pic = null; st.colors = {}; st.filled = 0; st.total = 0;
    hold = null; stroke = null; fx = null; st.hint = false; idle = 0;
    snd('plop');
    setMode('pick');
  }
  function selectTool(id) {
    st.tool = id;
    pops[id] = 0;
    snd('plop');
  }
  // Paints part `id` with the tool, from screen point (x, y). true when it changed.
  function apply(id, x, y) {
    var cur = st.colors[id], nv;
    if (st.tool === 'sponge') nv = undefined;
    else if (st.tool === 'rainbow') {
      nv = RAINBOW[rbi % RAINBOW.length];
      if (nv === cur) { rbi++; nv = RAINBOW[rbi % RAINBOW.length]; }
    } else nv = st.tool.slice(6);
    if (nv === cur) return false;
    if (st.tool === 'rainbow') rbi++;
    if (nv) st.colors[id] = nv; else delete st.colors[id];
    dirty = true;
    st.filled = countFilled(st.pic, st.colors);
    keepBefore();
    compose();
    var lx = x - L.px, ly = y - L.py, reg = regionById(id), k = L.S / 1000, rr = 0;
    if (reg) {
      var b = reg.box;
      [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].forEach(function (q) {
        rr = Math.max(rr, Math.hypot(q[0] * k - lx, q[1] * k - ly));
      });
    }
    fx = reduced ? null : { kind: 'spread', x: lx, y: ly, r: rr + 4, t: 0 };
    if (nv) {
      snd('brush', COLOR_IDS.indexOf(nv));
      sparkle(x, y, 5, nv);
    } else {
      snd('wipe');
      splash(x, y, 4);
    }
    glowK = 1;
    if (st.filled === st.total && !st.paid) done();
    return true;
  }
  function regionById(id) {
    var rs = Mural.regions(st.pic);
    for (var i = 0; i < rs.length; i++) if (rs[i].id === id) return rs[i];
    return null;
  }
  function wipeAll() {
    hold = null;
    var had = st.filled > 0;
    st.colors = {};
    st.filled = 0;
    if (had) {
      keepBefore();
      compose();
      fx = reduced ? null : { kind: 'wipe', x: 0, y: 0, r: 0, t: 0 };
    }
    save();
    snd('wipe');
    for (var i = 0; i < 4; i++) splash(L.px + L.S * rnd(0.15, 0.85), L.py + L.S * rnd(0.15, 0.85), 5);
    splash(L.clean.x, L.clean.y, 6);
  }
  function done() {
    setMode('done');
    st.paid = true;
    st.finished++;
    Core.addStars(3);
    var cx = L.px + L.S / 2, cy = L.py + L.S / 2;
    for (var i = 0; i < 3; i++) flying.push({ x0: cx + (i - 1) * L.S * 0.25, y0: cy, t: -0.2 - i * 0.15, dur: 0.8, slot: visit++ });
    hap = 1;
    confetti();
    for (i = 0; i < 4; i++) sparkle(L.px + L.S * rnd(0.1, 0.9), L.py + L.S * rnd(0.1, 0.9), 4);
    snd('fanfare');
    var word = sayK++ % 2 ? 'chebello' : 'bravissima';
    Core.after(0.8, function () { snd('say', word); });
  }

  // ------------------------------------------------------------------ input
  function buttonAt(x, y) {
    var list = buttons(), best = null, bd = Infinity;
    for (var i = 0; i < list.length; i++) {
      var b = list[i], d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r * 1.1 && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function inPic(x, y, margin) {
    var m = (margin || 0) * L.S / 1000;
    return x >= L.px - m && x <= L.px + L.S + m && y >= L.py - m && y <= L.py + L.S + m;
  }
  function toPic(x, y) { return [(x - L.px) / L.S * 1000, (y - L.py) / L.S * 1000]; }
  function frameAt(x, y) {
    for (var i = 0; i < L.frames.length; i++) {
      var f = L.frames[i];
      if (Math.abs(x - f.x) <= f.r && Math.abs(y - f.y) <= f.r) return f;
    }
    return null;
  }
  function pointer(type, p) {
    if (st.mode === 'off') return;
    if (type === 'down') {
      if (active !== null) return;               // one finger paints
      idle = 0; st.hint = false;
      if (st.mode === 'pick') {
        var f = frameAt(p.x, p.y);
        if (f) openPic(f.pic, true);
        return;
      }
      if (st.mode !== 'paint' && st.mode !== 'done') return;
      active = p.id;
      var b = buttonAt(p.x, p.y);
      if (b) {
        if (b.id === 'clean') { hold = { id: p.id, t: 0 }; pops.clean = 0; }
        else if (b.id === 'back') back();
        else selectTool(b.id);
        return;
      }
      if (inPic(p.x, p.y, MARGIN)) {
        var q = toPic(p.x, p.y), id = Mural.hit(st.pic, q[0], q[1], true);
        stroke = { last: id };
        if (id) apply(id, p.x, p.y);
        else sparkle(p.x, p.y, 3);
      }
    } else if (type === 'move') {
      if (p.id !== active) return;
      if (hold) {
        if (Math.hypot(p.x - L.clean.x, p.y - L.clean.y) > L.clean.r * 1.6) hold = null;
        return;
      }
      if (!stroke || !st.pic || !inPic(p.x, p.y, 0)) return;
      var m = toPic(p.x, p.y), mid = Mural.hit(st.pic, m[0], m[1], false);
      if (mid && mid !== stroke.last) { stroke.last = mid; apply(mid, p.x, p.y); }
    } else if (type === 'up') {
      if (p.id !== active) return;
      active = null; stroke = null; hold = null;
      if (dirty) save();
    }
  }

  // ------------------------------------------------------------- particles
  function addPart(q) {
    if (parts.length > 200) parts.shift();
    parts.push(q);
  }
  function sparkle(x, y, n, color) {
    if (reduced) n = Math.ceil(n / 2);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = L.u * rnd(0.1, 0.3);
      addPart({ k: 's', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rnd(0.4, 0.7), c: color || null });
    }
  }
  function splash(x, y, n) {
    if (reduced) n = Math.ceil(n / 2);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + rnd(-1.1, 1.1), v = L.u * rnd(0.25, 0.55);
      addPart({ k: 'd', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rnd(0.5, 0.8) });
    }
  }
  function confetti() {
    var n = reduced ? 8 : 60, cols = Art.PAL.confetti;
    for (var i = 0; i < n; i++) {
      addPart({ k: 'c', x: rnd(0, W), y: rnd(-0.25 * H, -10), vx: 0, vy: rnd(0.12, 0.26) * H, life: 0, max: 7, w: rnd(4, 8) * (M / 400 + 0.5), h: rnd(2.5, 5) * (M / 400 + 0.5), rot: rnd(0, TAU), vr: rnd(-3, 3), ph: rnd(0, TAU), c: cols[(Math.random() * cols.length) | 0], sw: rnd(0.02, 0.06) * W });
    }
  }
  function updateParts(dt) {
    var n = 0, i;
    for (i = 0; i < parts.length; i++) {
      var q = parts[i];
      q.life += dt;
      if (q.life >= q.max) continue;
      if (q.k === 'c') {
        q.y += q.vy * dt; q.rot += q.vr * dt; q.ph += dt * 3;
        q.x += Math.sin(q.ph) * q.sw * dt * 3;
        if (q.y > H + 20) continue;
      } else {
        if (q.k === 'd') q.vy += L.u * 1.6 * dt;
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
  function update(dt) {
    t += dt;
    st.mt += dt;
    hap = Math.max(0, hap - dt / 2.5);
    glowK = Math.max(0, glowK - dt / 0.8);
    for (var k in pops) if (own(pops, k)) pops[k] += dt;
    if (st.mode === 'open') {
      if (zoom) zoom.t += dt;
      if (!zoom || zoom.t >= T.zoom) { zoom = null; setMode('paint'); }
    } else if (st.mode === 'done') {
      if (st.mt >= T.done) setMode('paint');
    }
    if (fx) {
      fx.t += dt;
      if (fx.t >= (fx.kind === 'wipe' ? T.wipe : T.spread)) fx = null;
    }
    if (hold) {
      hold.t += dt;
      if (hold.t >= T.hold) wipeAll();
    }
    if (st.mode === 'paint' || st.mode === 'pick') {
      if (active === null) idle += dt;
      if (idle >= T.idle) st.hint = true;
    } else st.hint = false;
    updateParts(dt);
  }

  // ------------------------------------------------------------------ render
  function drawHero(g, hp) {
    var k = hp.h / CHR.H;
    bpose.t = t; bpose.happy = Math.min(1, hap * 1.5);
    bpose.glow = 0.5 + 0.5 * glowK;
    bpose.face = reduced ? 0 : undefined;
    g.save();
    g.translate(hp.x, hp.y);
    g.scale(k, k);
    g.translate(-CHR.W / 2, -FOOT);
    CHR.draw(g, bpose, L.ppu);
    g.restore();
  }
  function drawFrames(g) {
    var fs = L.fs, th = L.thumb;
    for (var i = 0; i < L.frames.length; i++) {
      var f = L.frames[i], tb = thumbs[f.pic];
      if (tb) g.drawImage(tb, f.x - th / 2, f.y - th / 2, th, th);
      g.drawImage(S.frame, f.x - fs / 2, f.y - fs / 2, fs, fs);
      if (isFull(f.pic)) Art.drawSprite(g, S.frameStar, f.x + fs * 0.4, f.y - fs * 0.4, 1, 1, 0);
    }
  }
  function drawPicture(g) {
    var s = L.S, x = L.px, y = L.py;
    g.save();
    if (st.mode === 'done') {
      var a = Math.min(1, st.mt / 0.3) * Math.min(1, (T.done - st.mt) / 0.5), k = reduced ? 0.3 : 1;
      g.translate(x + s / 2, y + s / 2);
      g.rotate(Math.sin(st.mt * 5) * 0.025 * a * k);
      var sc = 1 + 0.025 * a * k * (0.5 + 0.5 * Math.sin(st.mt * 9));
      g.scale(sc, sc);
      g.translate(-x - s / 2, -y - s / 2);
    }
    var b = S.picFrame;
    g.drawImage(b.c, x - b.pad, y - b.pad, s + 2 * b.pad, s + 2 * b.pad);
    if (fx && fx.kind === 'spread') {
      g.drawImage(fillA.c, x, y, s, s);
      g.save();
      g.beginPath();
      g.arc(x + fx.x, y + fx.y, Math.max(1, fx.r * smooth(fx.t / T.spread)), 0, TAU);
      g.clip();
      g.drawImage(fillB.c, x, y, s, s);
      g.restore();
    } else if (fx && fx.kind === 'wipe') {
      g.drawImage(fillB.c, x, y, s, s);
      g.globalAlpha = 1 - smooth(fx.t / T.wipe);
      g.drawImage(fillA.c, x, y, s, s);
      g.globalAlpha = 1;
    } else g.drawImage(fillB.c, x, y, s, s);
    var ik = Mural.ink(st.pic);
    g.drawImage(ik.c, x, y, s, s);
    g.restore();
  }
  function drawZoom(g) {
    var p = smooth(zoom.t / T.zoom), a = zoom.from;
    var x = lerp(a.x, L.px, p), y = lerp(a.y, L.py, p), s = lerp(a.s, L.S, p);
    var tb = thumbs[st.pic];
    if (tb) g.drawImage(tb, x, y, s, s);
  }
  function drawButtons(g) {
    var list = L.btns;
    for (var i = 0; i < list.length; i++) {
      var b = list[i], sel = b.id === st.tool, r = b.r, y = b.y;
      var pp = pops[b.id];
      var hop = pp !== undefined && pp < 0.35 ? Math.sin(Math.PI * pp / 0.35) : 0;
      if (sel) {
        y -= r * 0.14 + hop * r * (reduced ? 0.1 : 0.3);
        Art.drawSprite(g, S.ring, b.x, b.y, r / S.ringR, 1, 0);
      }
      var spr = Mural.pot(b.id), k = 2 * r / spr.w;
      if (sel) k *= 1.06;
      g.drawImage(spr.c, b.x - spr.w * k / 2, y - spr.h * k / 2, spr.w * k, spr.h * k);
    }
    var c = L.clean, cs = Mural.pot('clean'), ck = 2 * c.r / cs.w;
    if (hold) {
      var p = clamp(hold.t / T.hold, 0, 1);
      Art.drawSprite(g, S.ring, c.x, c.y, c.r / S.ringR * 1.05, 1, 0);
      g.beginPath();
      g.arc(c.x, c.y, c.r * 1.12, -Math.PI / 2, -Math.PI / 2 + TAU * p);
      g.lineWidth = Math.max(4, c.r * 0.16); g.lineCap = 'round';
      g.strokeStyle = Art.PAL.river; g.stroke();
      ck *= 1 + 0.06 * p;
    }
    g.drawImage(cs.c, c.x - cs.w * ck / 2, c.y - cs.h * ck / 2, cs.w * ck, cs.h * ck);
  }
  function hintPoint() {
    if (st.mode === 'pick') {
      for (var i = 0; i < L.frames.length; i++) if (!isFull(L.frames[i].pic)) return L.frames[i];
      return L.frames[0];
    }
    var rs = Mural.regions(st.pic);
    for (var j = 0; j < rs.length; j++) {
      if (!st.colors[rs[j].id]) return { x: L.px + rs[j].at[0] * L.S / 1000, y: L.py + rs[j].at[1] * L.S / 1000 };
    }
    for (j = 0; j < L.btns.length; j++) if (L.btns[j].id === 'back') return L.btns[j];
    return null;
  }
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
        Art.drawSprite(g, q.c ? S.dots[q.c] : S.spark, q.x, q.y, 0.5 + 0.7 * (1 - f), 1 - f, q.life * 4);
      } else if (q.k === 'd') {
        Art.drawSprite(g, S.drop, q.x, q.y, 1 - 0.4 * f, 1 - f * f, 0);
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
  function render(g) {
    g.drawImage(S.room, 0, 0, W, H);
    if (st.mode === 'pick') {
      drawFrames(g);
      drawHero(g, L.heroPick);
    } else if (st.mode === 'open') {
      drawFrames(g);
      if (zoom) drawZoom(g);
      drawHero(g, L.heroPick);
    } else {
      drawPicture(g);
      drawButtons(g);
      drawHero(g, L.hero);
    }
    drawParts(g);
    drawStarRow(g);
    if (st.hint) {
      var hp = hintPoint();
      if (hp) Art.drawTapHint(g, hp.x, hp.y, Math.max(0.09 * M, 30), t);
    }
  }

  // ------------------------------------------------------------------ resize
  function mkSprite(w, h) {
    var c = Art.makeCanvas(w * DPR, h * DPR);
    c.lw = w; c.lh = h;
    var g = c.getContext('2d');
    g.scale(DPR, DPR);
    g.lineJoin = 'round'; g.lineCap = 'round';
    return { c: c, g: g };
  }
  function roundRect(g, x, y, w, h, r) {
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  // A wooden frame size px across with a hole of `hole` px in the middle.
  function frameSprite(size, hole) {
    var s = mkSprite(size, size), g = s.g, b = (size - hole) / 2, iw = Math.max(1.6, size * 0.012);
    g.beginPath(); roundRect(g, iw, iw, size - 2 * iw, size - 2 * iw, b * 0.6);
    g.fillStyle = '#c98d5e'; g.fill();
    Art.pencil(s.c, '#8d5a36', 5, 0.9);
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(b, b, hole, hole);
    g.restore();
    Art.ink(g, iw);
    g.beginPath(); roundRect(g, iw, iw, size - 2 * iw, size - 2 * iw, b * 0.6); g.stroke();
    g.strokeRect(b, b, hole, hole);
    return s.c;
  }
  function room() {
    var s = mkSprite(W, H), g = s.g;
    g.fillStyle = Art.PAL.wall; g.fillRect(0, 0, W, H);
    Art.pencil(s.c, '#eadfca', 17, 0.5);
    // a soft painted baseboard
    g.fillStyle = 'rgba(234,132,147,0.18)';
    g.fillRect(0, H - Math.max(10, 0.03 * H), W, Math.max(10, 0.03 * H));
    return s.c;
  }
  function dotSprite(fill, r) {
    var s = mkSprite(r * 2.6, r * 2.6), g = s.g, c = r * 1.3;
    g.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * TAU / 8 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r;
      if (i) g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); else g.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
    g.closePath();
    g.fillStyle = fill; g.fill();
    Art.ink(g, Math.max(1, r * 0.16)); g.stroke();
    return s.c;
  }
  function resize() {
    sync();
    L.u = Math.min(M, 0.9 * H);
    S.starR = clamp(M * 0.05, 16, 34);
    S.star = Art.starSprite(S.starR, DPR, { face: true });
    S.spark = Art.starSprite(Math.max(5, L.u * 0.02), DPR, { glow: false });
    var rowW = Math.max(100, W - 12 - 170);           // left of #home and #mute
    S.slotStep = Math.min(clamp(M * 0.03, 10, 17) * 2.5, rowW / 10);
    S.slotR = S.slotStep / 2.5;
    S.bigR = clamp(M * 0.035, 12, 22);
    S.bigMax = Math.max(1, Math.floor(rowW / (2.2 * S.bigR)));
    S.bigStar = Art.starSprite(S.bigR, DPR, { glow: false });
    S.slotFull = Art.starSprite(S.slotR, DPR, { glow: false });
    S.slotEmpty = Art.starSprite(S.slotR, DPR, { empty: true, glow: false });
    layoutPaint();
    layoutFrames();
    Mural.build(L.S, DPR);
    S.room = room();
    S.frame = frameSprite(L.fs, L.thumb);
    S.frameStar = Art.starSprite(Math.max(10, L.fs * 0.09), DPR, { glow: false });
    var pad = Math.max(6, L.S * 0.035);
    S.picFrame = { c: frameSprite(L.S + 2 * pad, L.S), pad: pad };
    var rr = 0;
    L.btns.concat([L.clean]).forEach(function (b) { rr = Math.max(rr, b.r); });
    S.ringR = rr;
    var rs = mkSprite(rr * 2.6, rr * 2.6), c = rr * 1.3;
    rs.g.beginPath(); rs.g.arc(c, c, rr * 1.12, 0, TAU);
    rs.g.fillStyle = 'rgba(249,233,142,0.8)'; rs.g.fill();
    Art.ink(rs.g, Math.max(2, rr * 0.07)); rs.g.stroke();
    S.ring = rs.c;
    var dr = Math.max(4, L.u * 0.018);
    S.dots = {};
    Mural.COLORS.forEach(function (col) { S.dots[col.id] = dotSprite(col.fill, dr); });
    S.drop = Art.bubbleSprite(Math.max(4, L.u * 0.016), DPR);
    // the star game's flying scale, as js/scenes/street.js: no third Characters scale
    L.ppu = Math.min(H * 0.42, W * 0.52) / CHR.H * DPR;
    CHR.prerender(L.ppu);
    rebuildFills();
    if (st.mode !== 'off') PICS.forEach(remakeThumb);
  }

  // ------------------------------------------------------------------- hook
  function buttons() {
    if (st.mode !== 'paint' && st.mode !== 'done') return [];
    return L.btns.concat([L.clean]).map(function (b) { return { id: b.id, x: b.x, y: b.y, r: b.r }; });
  }

  Core.register('paint', {
    home: 'street',
    clock: false,
    music: 'paint',
    enter: function () {
      sync();
      st.enters++;
      paintings = loadPaintings();
      PICS.forEach(remakeThumb);
      t = 0; hap = 0; glowK = 0; idle = 0;
      parts.length = 0; flying.length = 0;
      visit = 0; shown = 0;
      for (var i = 0; i < 10; i++) slotPop[i] = 9;
      active = null; stroke = null; hold = null; fx = null; zoom = null; pops = {};
      st.pic = null; st.colors = {}; st.filled = 0; st.total = 0; st.paid = false; st.hint = false;
      st.tool = 'color:mushroom';
      setMode('pick');
    },
    exit: function () {
      if (st.pic && dirty) save();
      parts.length = 0; flying.length = 0;
      active = null; stroke = null; hold = null; fx = null; zoom = null;
      st.hint = false;
      setMode('off');
    },
    update: function (dt) { sync(); update(dt); },
    render: function (g) { sync(); render(g); },
    pointer: function (type, p) { sync(); pointer(type, p); },
    resize: resize
  });

  if (window.__bella === undefined) window.__bella = {};
  window.__bella.paint = {
    st: st,
    frames: function () {
      return L.frames.map(function (f) { return { pic: f.pic, x: f.x, y: f.y, r: f.r, full: isFull(f.pic) }; });
    },
    buttons: buttons,
    picRect: function () { return st.mode === 'pick' || st.mode === 'off' || !st.pic ? null : { x: L.px, y: L.py, s: L.S }; },
    regions: function () {
      if (!st.pic) return [];
      return Mural.regions(st.pic).map(function (r) {
        return { id: r.id, x: L.px + r.at[0] * L.S / 1000, y: L.py + r.at[1] * L.S / 1000, color: st.colors[r.id] || null };
      });
    },
    hit: function (x, y) {
      if (!st.pic || !inPic(x, y, MARGIN)) return null;
      var q = toPic(x, y);
      return Mural.hit(st.pic, q[0], q[1], true);
    },
    open: function (pic) { if (st.mode === 'pick' && PICS.indexOf(pic) >= 0) openPic(pic, false); },
    saved: function () { return JSON.parse(JSON.stringify(paintings)); }
  };
})();
