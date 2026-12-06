'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { startServer, launch, openGame, scene, tapPlay, playStars, playBakery, bakeCake, playPond, playHouse, hold } = require('./helpers');

const SIZES = [{ name: 'portrait', w: 390, h: 844 }, { name: 'landscape', w: 844, h: 390 }];
let server, browser;
before(async () => { server = await startServer(path.resolve(__dirname, '..')); browser = await launch(); });
after(async () => { if (browser) await browser.close(); if (server) await server.close(); });

const ev = (page, fn, ...a) => page.evaluate(fn, ...a);
const waitFor = (page, fn, timeout, ...a) => page.waitForFunction(fn, { timeout: timeout || 8000, polling: 50 }, ...a);

function each(name, fn) {
  for (const s of SIZES) {
    test(name + ' [' + s.name + ']', async () => {
      const g = await openGame(browser, { w: s.w, h: s.h, url: server.url });
      try { await fn(g, s); assert.deepStrictEqual(g.errors, []); }
      finally { await g.ctx.close(); }
    });
  }
}

// Tap play and wait out the fade (the start page leads to the street).
async function play(g) {
  await tapPlay(g.page);
  await hold(g.page, 1500);
}

each('start page ignores taps away from play', async ({ page }, s) => {
  await page.mouse.click(0.15 * s.w, 0.9 * s.h);
  await hold(page, 500);
  assert.strictEqual(await scene(page), 'title');
});

each('play goes to the street', async ({ page }) => {
  await tapPlay(page);
  await waitFor(page, () => window.__bella.scene() === 'street');
  const vis = await ev(page, () => { const s = getComputedStyle(document.getElementById('home')); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; });
  assert.strictEqual(vis, true, '#home visible');
  await hold(page, 500);                    // the fade in ignores the home button
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'title');
});

each('hold rises, release floats down', async ({ page }, s) => {
  await playStars(page);
  const y = () => ev(page, () => window.__bella.stars.st.hero.y);
  const y0 = await y();
  await page.mouse.move(s.w / 2, s.h / 2);
  await page.mouse.down();
  await hold(page, 700);
  const y1 = await y();
  assert.ok(y1 < y0, 'rises ' + y0 + ' -> ' + y1);
  await page.mouse.up();
  // Momentum keeps the hero rising for a moment after release, so track the apex.
  let apex = y1;
  for (let i = 0; i < 15; i++) { await hold(page, 100); apex = Math.min(apex, await y()); }
  const y2 = await y();
  assert.ok(y2 > apex, 'floats down from apex ' + apex + ' -> ' + y2);
});

each('mud, wash, clean gives +5', async ({ page }) => {
  await playStars(page);
  await ev(page, () => { window.__bella.stars.st.sinceWash = 15; });
  await waitFor(page, () => !!window.__bella.stars.st.mud);
  // the cloud no longer homes in: keep it level with Bella until it touches her
  await ev(page, () => {
    const st = window.__bella.stars.st;
    const id = setInterval(() => { if (st.mud) st.mud.y = st.hero.y; else clearInterval(id); }, 16);
  });
  await waitFor(page, () => window.__bella.stars.st.mode === 'wash', 8000);
  const before = await ev(page, () => window.__bella.stars.st.score);
  await ev(page, () => window.__bella.stars.cleanAll());
  await waitFor(page, () => window.__bella.stars.st.mode === 'fly', 8000);
  const after = await ev(page, () => window.__bella.stars.st.score);
  assert.strictEqual(after - before, 5);
});

each('level rises every 10 stars and speed is capped', async ({ page }) => {
  await playStars(page);
  const L = () => ev(page, () => [window.__bella.stars.st.level, window.__bella.stars.speedK()]);
  assert.deepStrictEqual(await L(), [1, 1]);
  await ev(page, () => window.__bella.stars.addPoints(9));
  assert.deepStrictEqual(await L(), [1, 1]);
  await ev(page, () => window.__bella.stars.addPoints(5));       // 14: crosses 10 like the wash bonus
  const [l2, k2] = await L();
  assert.strictEqual(l2, 2); assert.ok(Math.abs(k2 - 1.1) < 1e-9, String(k2));
  await ev(page, () => window.__bella.stars.addPoints(200));
  const [l3, k3] = await L();
  assert.strictEqual(l3, 22); assert.strictEqual(k3, 1.8);
});

const innerHeightTol = (s) => s.h * 0.03;   // the gentle bob only
each('mud cloud can be avoided', async ({ page }, s) => {
  await playStars(page);
  await page.mouse.move(s.w / 2, s.h / 2); await page.mouse.down();     // hold: Bella goes to the top
  await hold(page, 1200);
  await ev(page, () => { window.__bella.stars.st.sinceWash = 15; });
  await waitFor(page, () => !!window.__bella.stars.st.mud);
  await ev(page, () => { const st = window.__bella.stars.st; st.mud.y = innerHeight * 0.75; st.stars.length = 0; });   // far below her
  const y0 = await ev(page, () => window.__bella.stars.st.mud.y);
  await hold(page, 300);
  assert.ok(Math.abs(await ev(page, () => window.__bella.stars.st.mud.y) - y0) < innerHeightTol(s), 'no homing');
  await waitFor(page, () => !window.__bella.stars.st.mud, 15000);
  await page.mouse.up();
  const r = await ev(page, () => { const st = window.__bella.stars.st; return { mode: st.mode, since: st.sinceWash, dirty: !!st.splotches }; });
  assert.strictEqual(r.mode, 'fly'); assert.strictEqual(r.dirty, false); assert.strictEqual(r.since, 10);
});

each('new game starts at level 1 without mud', async ({ page }) => {
  await playStars(page);
  await ev(page, () => { window.__bella.stars.addPoints(30); window.__bella.stars.st.sinceWash = 15; });
  await waitFor(page, () => !!window.__bella.stars.st.mud);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  await hold(page, 500);
  await ev(page, () => window.__bella.street.enter('gate'));
  await waitFor(page, () => window.__bella.scene() === 'stars');
  const r = await ev(page, () => ({ level: window.__bella.stars.st.level, mud: window.__bella.stars.st.mud }));
  assert.deepStrictEqual(r, { level: 1, mud: null });
});

each('milestone at 10 shows rainbow', async ({ page }) => {
  await playStars(page);
  await ev(page, () => window.__bella.stars.addPoints(10));
  assert.ok(await ev(page, () => window.__bella.stars.st.rainbow) != null);
});

each('home returns to start, play again works', async ({ page }) => {
  await playStars(page);
  await page.click('#home');
  await hold(page, 1000);   // the scene fade (0.4 s out + 0.4 s in) ignores taps
  assert.strictEqual(await scene(page), 'street');
  await page.click('#home');
  await hold(page, 1000);
  assert.strictEqual(await scene(page), 'title');
  const vis = await ev(page, () => { const s = getComputedStyle(document.getElementById('home')); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; });
  assert.strictEqual(vis, false, '#home hidden');
  await tapPlay(page);
  await hold(page, 1500);
  assert.strictEqual(await scene(page), 'street');
});

each('best score saved, old key read', async (g) => {
  const { page } = g;
  await ev(page, () => { localStorage.removeItem('bella.best'); localStorage.setItem('stella.best', '42'); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  assert.strictEqual(await ev(page, () => window.__bella.stars.st.best), 42);
  await playStars(page);
  await ev(page, () => window.__bella.stars.addPoints(45));
  assert.strictEqual(await ev(page, () => localStorage.getItem('bella.best')), '45');
});

each('mute persists', async ({ page }) => {
  await page.click('#mute');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  assert.strictEqual(await ev(page, () => document.getElementById('mute').getAttribute('aria-pressed')), 'true');
});

test('offline reload works', async () => {
  const g = await openGame(browser, { w: 390, h: 844, url: server.url });
  try {
    await ev(g.page, () => navigator.serviceWorker.ready.then(() => true));
    await g.page.reload({ waitUntil: 'load' });
    await g.page.setOfflineMode(true);
    await g.page.reload({ waitUntil: 'load' });
    assert.strictEqual(await ev(g.page, () => typeof window.Characters), 'object');
    assert.deepStrictEqual(g.errors, []);
  } finally { await g.ctx.close(); }
});

// ---------------------------------------------------------------- scene split
// Review focus 1-4 of the fairy town plan: resize, multi-touch, fades.

const PORTRAIT = { width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const LANDSCAPE = { width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

async function single(fn) {
  const g = await openGame(browser, { w: 390, h: 844, url: server.url });
  try { await fn(g); assert.deepStrictEqual(g.errors, []); }
  finally { await g.ctx.close(); }
}

const heroY = (page) => ev(page, () => ({ y: window.__bella.stars.st.hero.y, h: innerHeight }));

test('resize mid-game and mid-fade keeps hero on screen', () => single(async (g) => {
  const { page } = g;
  await playStars(page);
  await page.setViewport(LANDSCAPE);
  await hold(page, 400);
  let r = await heroY(page);
  assert.ok(r.y >= 0 && r.y <= r.h, 'after turning: y ' + r.y + ' in [0, ' + r.h + ']');
  await page.click('#home');
  await page.setViewport(PORTRAIT);
  await hold(page, 1000);
  r = await heroY(page);
  assert.ok(r.y >= 0 && r.y <= r.h, 'after home: y ' + r.y + ' in [0, ' + r.h + ']');
  assert.strictEqual(await scene(page), 'street');
}));

test('two pointers released in any order clear hold', () => single(async (g) => {
  const { page } = g;
  const cdp = await page.createCDPSession();
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await playStars(page);
  const a = { x: 150, y: 500, id: 1 }, b = { x: 250, y: 600, id: 2 };
  for (const [first, second] of [[a, b], [b, a]]) {
    await touch('touchStart', [a, b]);
    await hold(page, 500);
    assert.strictEqual(await ev(page, () => window.__bella.stars.st.held), true, 'held with two fingers');
    await touch('touchMove', [second]);          // lifts `first`, `second` stays down
    await hold(page, 150);
    assert.strictEqual(await ev(page, () => window.__bella.stars.st.held), true, 'still held by finger ' + second.id);
    await touch('touchEnd', []);                 // lifts `second`
    await hold(page, 50);
    assert.strictEqual(await ev(page, () => window.__bella.stars.st.held), false, 'released ' + first.id + ' then ' + second.id);
    // Momentum keeps the hero rising briefly, so compare with the apex.
    let apex = (await heroY(page)).y;
    for (let i = 0; i < 9; i++) { await hold(page, 100); apex = Math.min(apex, (await heroY(page)).y); }
    const end = (await heroY(page)).y;
    assert.ok(end > apex, 'floats down from apex ' + apex + ' -> ' + end);
  }
}));

test('double tap during fade enters scene once', async () => {
  const g = await openGame(browser, { w: 390, h: 844, url: server.url });
  try {
    const { page } = g;
    // Count enter() calls per scene by wrapping Core.register before the scenes load.
    await page.evaluateOnNewDocument(() => {
      window.__enters = {};
      let core;
      Object.defineProperty(window, 'Core', {
        configurable: true,
        get() { return core; },
        set(v) {
          const reg = v.register;
          v.register = function (name, sc) {
            const en = sc.enter;
            window.__enters[name] = 0;
            sc.enter = function () { window.__enters[name]++; return en.apply(this, arguments); };
            return reg.apply(this, arguments);
          };
          core = v;
        }
      });
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
    const enters = () => ev(page, () => window.__enters);
    await tapPlay(page);
    await hold(page, 100);
    await tapPlay(page);
    await hold(page, 1500);
    assert.strictEqual(await scene(page), 'street');
    assert.strictEqual((await enters()).street, 1);
    await ev(page, () => window.__bella.street.enter('gate'));
    await waitFor(page, () => window.__bella.scene() === 'stars');
    await hold(page, 500);
    await page.click('#home');
    await hold(page, 100);
    await page.click('#home');
    await hold(page, 1500);
    assert.strictEqual(await scene(page), 'street');
    const n = await enters();
    assert.strictEqual(n.stars, 1);
    assert.strictEqual(n.street, 2);
    assert.deepStrictEqual(g.errors, []);
  } finally { await g.ctx.close(); }
});

test('hidden during fade resumes cleanly', () => single(async (g) => {
  const { page } = g;
  await play(g);
  await ev(page, () => {
    window.__resumes = 0;
    const r = window.Sound.resume;
    window.Sound.resume = function () { window.__resumes++; return r.apply(this, arguments); };
  });
  const setHidden = (h) => ev(page, (hh) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hh });
    document.dispatchEvent(new Event('visibilitychange'));
  }, h);
  await page.click('#home');
  await setHidden(true);
  await hold(page, 300);
  await setHidden(false);
  await waitFor(page, () => window.__bella.scene() === 'title', 2000);
  assert.strictEqual(await ev(page, () => window.__resumes), 1, 'audio resumed');
}));

// ---------------------------------------------------------------- the street
// Review focus of the fairy town step 2 plan: two fingers, resize mid-walk,
// double taps, private mode, the ends of the world.

async function toStreet(page) {
  await tapPlay(page);
  await waitFor(page, () => window.__bella.scene() === 'street');
  await hold(page, 500);                    // the fade in ignores taps
}
const streetSt = (page) => ev(page, () => {
  const b = window.__bella.street;
  return { x: b.st.x, camX: b.st.camX, walking: b.st.walking, dir: b.st.dir, ww: b.worldW(), W: innerWidth };
});
const gateOf = (page) => ev(page, () => window.__bella.street.places().find((p) => p.kind === 'gate'));
// The camera has caught up with Bella.
const camSettled = (page) => waitFor(page, () => {
  const b = window.__bella.street, s = b.st, ww = b.worldW();
  const goal = Math.min(Math.max(s.x - innerWidth / 2, 0), ww - innerWidth);
  return Math.abs(s.camX - goal) < 1;
});
// Pan: if the gate is off screen, put Bella next to it and let the camera follow.
async function gateOnScreen(page) {
  await ev(page, () => {
    const b = window.__bella.street, g = b.places().find((p) => p.kind === 'gate');
    if (g.sx - g.r < 0 || g.sx + g.r > innerWidth) b.st.x = g.x - innerWidth * 0.2;
  });
  await camSettled(page);
  const g = await gateOf(page);
  assert.ok(g.sx > 0 && g.sx < (await streetSt(page)).W, 'gate on screen: ' + JSON.stringify(g));
  return g;
}

each('hold right trots right, hold left trots left, release stops', async ({ page }, s) => {
  await toStreet(page);
  for (const [fx, sign] of [[0.85, 1], [0.15, -1]]) {
    const x0 = (await streetSt(page)).x;
    await page.mouse.move(fx * s.w, 0.5 * s.h);
    await page.mouse.down();
    await hold(page, 800);
    const r = await streetSt(page);
    assert.ok(sign * (r.x - x0) > 0, 'side ' + fx + ': x ' + x0 + ' -> ' + r.x);
    assert.strictEqual(r.walking, true, 'walking while held');
    await page.mouse.up();
    await hold(page, 400);
    const a = await streetSt(page);
    assert.strictEqual(a.walking, false, 'stopped after release');
    await hold(page, 300);
    const b = await streetSt(page);
    assert.ok(Math.abs(b.x - a.x) <= 1, 'stays put: ' + a.x + ' -> ' + b.x);
  }
});

each('tap the sky gate: walks there and enters the star game', async ({ page }) => {
  await toStreet(page);
  const g = await gateOnScreen(page);
  await page.mouse.click(g.sx, g.sy);
  await waitFor(page, () => window.__bella.scene() === 'stars', 10000);
  await waitFor(page, () => window.__bella.stars.st.mode === 'fly', 10000);
});

each('home from the star game lands by the sky gate', async ({ page }) => {
  await playStars(page);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const s = await streetSt(page), g = await gateOf(page);
  assert.ok(Math.abs(s.x - g.x) < 0.05 * s.ww, 'x ' + s.x + ' gate ' + g.x);
});

each('home goes back one level', async ({ page }) => {
  await playStars(page);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  await hold(page, 500);                    // a home press during the fade is dropped
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'title');
});

test('stars add to the jar total, seeded from best', () => single(async ({ page }) => {
  await ev(page, () => { localStorage.setItem('bella.best', '23'); localStorage.removeItem('bella.stars'); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  assert.strictEqual(await ev(page, () => window.Core.stars()), 23);
  await playStars(page);
  await ev(page, () => window.__bella.stars.addPoints(5));
  assert.strictEqual(await ev(page, () => localStorage.getItem('bella.stars')), '28');
}));

each('tap the jar: it jiggles and shows the total', async ({ page }) => {
  await toStreet(page);
  await ev(page, () => window.__bella.street.enter('square'));
  await waitFor(page, () => window.__bella.street.st.jarShow > 0 && window.__bella.street.st.jiggle > 0, 10000);
});

each('tap a place while holding cancels the hold walk', async ({ page }, s) => {
  await toStreet(page);
  await gateOnScreen(page);
  const cdp = await page.createCDPSession();
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const a = { x: 0.1 * s.w, y: 0.3 * s.h, id: 1 };
  await touch('touchStart', [a]);           // finger 1 holds the left half
  await hold(page, 300);
  let r = await streetSt(page);
  assert.deepStrictEqual([r.walking, r.dir], [true, -1], 'trots left');
  const g = await gateOf(page);
  const b = { x: g.sx, y: g.sy, id: 2 };
  await touch('touchStart', [a, b]);        // finger 2 taps the gate
  await hold(page, 80);
  await touch('touchMove', [a]);            // finger 2 lifts, finger 1 stays down
  await hold(page, 250);
  r = await streetSt(page);
  assert.strictEqual(r.dir, 1, 'turned toward the gate');
  await waitFor(page, () => window.__bella.scene() === 'stars', 10000);
  await touch('touchEnd', []);
  await hold(page, 100);
  assert.strictEqual((await streetSt(page)).walking, false, 'nothing keeps walking');
});

test('resize mid-walk keeps Bella in the world and on screen', () => single(async ({ page }) => {
  const inside = async (what) => {
    const r = await streetSt(page);
    assert.ok(r.x >= 0 && r.x <= r.ww, what + ': x ' + r.x + ' in [0, ' + r.ww + ']');
    assert.ok(r.x - r.camX >= 0 && r.x - r.camX <= r.W, what + ': screen x ' + (r.x - r.camX) + ' in [0, ' + r.W + ']');
  };
  await toStreet(page);
  await page.mouse.move(0.85 * 390, 0.5 * 844);
  await page.mouse.down();
  await hold(page, 500);
  await page.setViewport(LANDSCAPE);
  await hold(page, 600);
  await inside('turned while held');
  await page.mouse.up();
  await hold(page, 400);
  await inside('released');
  // The target place is still reached after a resize on the way.
  await ev(page, () => window.__bella.street.enter('square'));
  await hold(page, 300);
  await page.setViewport(PORTRAIT);
  await waitFor(page, () => window.__bella.street.st.jarShow > 0, 10000);
  await inside('at the jar');
}));

each('double tap on the gate enters the star game once', async ({ page }) => {
  await toStreet(page);
  const g = await gateOnScreen(page);
  await page.mouse.click(g.sx, g.sy);
  await hold(page, 80);
  await page.mouse.click(g.sx, g.sy);
  await waitFor(page, () => window.__bella.scene() === 'stars' && window.__bella.stars.st.mode === 'fly', 10000);
  await hold(page, 500);
  assert.strictEqual(await ev(page, () => window.__bella.stars.enters), 1);
});

for (const s of SIZES) {
  test('star total works when localStorage throws [' + s.name + ']', async () => {
    const g = await openGame(browser, { w: s.w, h: s.h, url: server.url });
    try {
      const { page } = g;
      await page.evaluateOnNewDocument(() => {
        Storage.prototype.getItem = function () { throw new Error('private mode'); };
        Storage.prototype.setItem = function () { throw new Error('private mode'); };
      });
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
      const n0 = await ev(page, () => window.Core.stars());
      await playStars(page);
      await ev(page, () => window.__bella.stars.addPoints(3));
      assert.strictEqual(await ev(page, () => window.Core.stars()), n0 + 3);
      await ev(page, () => window.__bella.goHome());
      await waitFor(page, () => window.__bella.scene() === 'street');
      await ev(page, () => window.__bella.street.enter('square'));
      await waitFor(page, () => window.__bella.street.st.jarShow > 0, 10000);
      assert.deepStrictEqual(g.errors, []);
    } finally { await g.ctx.close(); }
  });
}

// ---------------------------------------------------------------- the star jar
// Step 5 of the fairy town plan: a Matter.js jar where every earned star drops in.
const jarOf = (page) => ev(page, () => window.__bella.street.jar());
const bigOf = (j) => j.bodies.filter((b) => b.big).length;
const insideJar = (j) => j.bodies.every((b) => b.x >= 0 && b.x <= 1 && b.y >= 0 && b.y <= 1);
async function streetWithTotal(page, n) {
  await ev(page, (n) => localStorage.setItem('bella.stars', String(n)), n);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  await toStreet(page);
}
// Back from the star game with n new stars.
async function homeWithStars(page, n) {
  await ev(page, (n) => window.__bella.stars.addPoints(n), n);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
}

test('the jar fills from the total', () => single(async ({ page }) => {
  await streetWithTotal(page, 37);
  const j = await jarOf(page);
  assert.ok(j.count >= 4 && j.count <= 60, 'count ' + j.count);
  assert.strictEqual(bigOf(j), 3);
  assert.ok(insideJar(j), 'inside: ' + JSON.stringify(j.bodies));
}));

test('stars from a game drop into the jar', () => single(async ({ page }) => {
  await playStars(page);                    // the street was shown on the way
  const n0 = (await jarOf(page)).count;
  await homeWithStars(page, 4);
  assert.ok(await ev(page, () => window.__bella.street.st.jarPop > 0), 'the jar pops up');
  await waitFor(page, (n) => window.__bella.street.jar().count === n + 4, 3000, n0);
}));

each('the after-game jar is big and central, then leaves', async ({ page }, s) => {
  await playStars(page);
  await homeWithStars(page, 4);
  const t0 = Date.now();
  await hold(page, 700);                    // popped in
  const b = await ev(page, () => window.__bella.street.pop());
  assert.ok(b, 'shown');
  const want = Math.min(0.42 * s.h, 0.6 * s.w);
  assert.ok(b.h >= 0.8 * want - 1 && b.h <= want + 1, 'height ' + b.h + ' ~ ' + want);
  assert.ok(Math.abs(b.x - s.w / 2) < 1 && Math.abs(b.s - 1) < 0.05, 'centered, full size: ' + JSON.stringify(b));
  assert.ok(b.y - b.h / 2 >= 0 && b.y <= 0.38 * s.h + 1, 'on screen, its middle at 0.38 H or higher');
  // clear of the top-right buttons (the jar is 0.66 h wide)
  const btn = await ev(page, () => ['home', 'mute'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, b: r.bottom }; }));
  for (const r of btn) assert.ok(b.x + 0.33 * b.h < r.l || b.y - b.h / 2 > r.b, 'clear of a button: ' + JSON.stringify(r));
  await waitFor(page, () => !window.__bella.street.pop(), 7000);
  const shown = (Date.now() - t0) / 1000;
  assert.ok(shown >= 2.9 && shown <= 6, 'shown ' + shown + ' s');
});

test('many new stars drop in without overflowing', () => single(async ({ page }) => {
  await playStars(page);
  const b0 = bigOf(await jarOf(page));
  await homeWithStars(page, 75);
  let most = 0;
  for (let i = 0; i < 40; i++) {
    await hold(page, 200);
    most = Math.max(most, (await jarOf(page)).count);
  }
  const j = await jarOf(page);
  assert.ok(most <= 60, 'at most 60 bodies, saw ' + most);
  assert.ok(bigOf(j) > b0, 'big stars ' + b0 + ' -> ' + bigOf(j));
  assert.ok(insideJar(j), 'inside the jar');
}));

test('a huge total keeps the jar small', () => single(async ({ page }) => {
  for (const v of ['5000', '9'.repeat(400), 'abc']) {
    await streetWithTotal(page, v);
    const j = await jarOf(page);
    assert.ok(j.count <= 60, v.slice(0, 8) + ': count ' + j.count);
    assert.ok(insideJar(j), v.slice(0, 8) + ': inside the jar');
  }
  await streetWithTotal(page, 5000);
  assert.ok(bigOf(await jarOf(page)) === 50, 'past 500 the jar is full of big stars');
  await ev(page, () => window.__bella.street.enter('square'));
  await waitFor(page, () => window.__bella.street.st.jarShow > 0, 10000);
  await hold(page, 2500);
  const ms = await ev(page, () => window.__bella.frameMs());
  assert.ok(ms > 0 && ms < 8, 'render ' + ms.toFixed(2) + ' ms');
}));

test('jar physics sleeps off screen', () => single(async ({ page }) => {
  await streetWithTotal(page, 37);
  await ev(page, () => { const b = window.__bella.street; b.st.x = b.places().find((p) => p.kind === 'square').x; });
  await camSettled(page);
  const a0 = (await jarOf(page)).steps;
  await hold(page, 500);
  assert.ok((await jarOf(page)).steps > a0, 'steps while the jar is on screen');
  await ev(page, () => { const b = window.__bella.street; b.st.x = b.places().find((p) => p.kind === 'pond').x; });
  await camSettled(page);
  const s0 = (await jarOf(page)).steps;
  await hold(page, 1000);
  assert.strictEqual((await jarOf(page)).steps, s0, 'no steps far from the jar');
}));

test('resize keeps the stars inside the jar', () => single(async ({ page }) => {
  await playStars(page);
  await homeWithStars(page, 40);
  for (const vp of [LANDSCAPE, PORTRAIT, LANDSCAPE]) {
    await page.setViewport(vp);
    for (let i = 0; i < 4; i++) {
      await hold(page, 150);
      const j = await jarOf(page);
      assert.ok(insideJar(j), 'inside: ' + JSON.stringify(j.bodies.filter((b) => !(b.x >= 0 && b.x <= 1 && b.y >= 0 && b.y <= 1))));
    }
  }
  await waitFor(page, () => window.__bella.street.jar().count >= 4, 5000);
}));

test('Matter is loaded from file://', async () => {
  const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
  const g = await openGame(browser, { w: 390, h: 844, url });
  try {
    const { page } = g;
    assert.strictEqual(await ev(page, () => typeof Matter), 'object');
    assert.strictEqual(await ev(page, () => typeof window.Phys), 'object');
    await toStreet(page);
    await ev(page, () => window.__bella.street.enter('square'));
    await waitFor(page, () => window.__bella.street.st.jarShow > 0, 10000);
    assert.ok((await jarOf(page)).steps > 0, 'the jar steps');
    // Chrome blocks the font preload and the manifest under file:// (CORS, origin
    // 'null'): those were there before Matter and don't affect play.
    const known = /title\.woff2|manifest\.webmanifest|^console\.error: Failed to load resource: net::ERR_FAILED$/;
    assert.deepStrictEqual(g.errors.filter((e) => !known.test(e)), []);
  } finally { await g.ctx.close(); }
});

// ------------------------------------------------- squishy clouds, bumping bubbles
// Step 5 of the fairy town plan: clouds squash like jelly and bounce Bella into a hop;
// bubbles push each other apart.
const starsSt = (page) => ev(page, () => ({ y: window.__bella.stars.st.hero.y, hops: window.__bella.stars.st.hops, held: window.__bella.stars.st.held }));
// a cloud just in front of Bella's body circle, no stars in the way
const cloudAtHero = (page) => ev(page, () => {
  const s = window.__bella.stars, b = s.body();
  s.st.stars.length = 0;
  s.cloudAt(b.x + b.r * 0.5, b.y);
});

test('touching a cloud makes Bella hop', () => single(async ({ page }) => {
  await playStars(page);
  await hold(page, 300);
  const a = await starsSt(page);
  await cloudAtHero(page);
  const ys = [];
  let last = a;
  for (let i = 0; i < 25; i++) { await hold(page, 80); last = await starsSt(page); ys.push(last.y); }
  assert.ok(last.hops >= a.hops + 1, 'hops ' + a.hops + ' -> ' + last.hops);
  const top = Math.min(...ys), iTop = ys.indexOf(top);
  assert.ok(top < a.y - 5, 'went up: ' + a.y + ' -> ' + top);
  assert.ok(Math.max(...ys.slice(iTop)) > top + 5, 'came back down from ' + top);
}));

test('cloud hop stays on screen while held', () => single(async ({ page }) => {
  await playStars(page);
  await page.mouse.move(195, 422);
  await page.mouse.down();
  await hold(page, 1200);                   // held at the top
  const lim = await ev(page, () => window.__bella.stars.heroLimits());
  const h0 = (await starsSt(page)).hops;
  for (let k = 0; k < 3; k++) {
    await cloudAtHero(page);
    for (let i = 0; i < 8; i++) {
      await hold(page, 50);
      const r = await starsSt(page);
      assert.ok(r.y >= lim.top - 1, 'cloud ' + k + ': y ' + r.y + ' >= top ' + lim.top);
    }
  }
  const r = await starsSt(page);
  assert.ok(r.hops >= h0 + 3, 'three hops: ' + h0 + ' -> ' + r.hops);
  await ev(page, () => { window.__bella.stars.st.clouds.length = 0; });
  await hold(page, 1000);
  const b = await starsSt(page);
  assert.strictEqual(b.held, true, 'still held');
  assert.ok(b.y < lim.top + 0.05 * 844, 'holding still lifts her to the top: ' + b.y);
  await page.mouse.up();
}));

test('pond bubbles push apart', () => single(async ({ page }) => {
  await playPond(page);
  await ev(page, () => { window.__bella.pond.st.spawnT = 1e9; window.__bella.pond.st.octos.length = 0; });
  for (let i = 0; i < 12; i++) { await ev(page, () => window.__bella.pond.shoot()); await hold(page, 20); }
  await hold(page, 500);
  const o = await ev(page, () => window.__bella.pond.overlap());
  assert.ok(o < 4, 'overlap ' + o.toFixed(2) + ' px');
}));

test('wash bubbles push apart', () => single(async ({ page }) => {
  await playStars(page);
  await ev(page, () => { window.__bella.stars.st.sinceWash = 15; });
  await waitFor(page, () => !!window.__bella.stars.st.mud);
  await ev(page, () => {
    const st = window.__bella.stars.st;
    const id = setInterval(() => { if (st.mud) st.mud.y = st.hero.y; else clearInterval(id); }, 16);
  });
  await waitFor(page, () => window.__bella.stars.st.mode === 'wash', 8000);
  await hold(page, 300);
  const t0 = Date.now();
  await page.mouse.move(100, 400);
  await page.mouse.down();
  for (let i = 0; Date.now() - t0 < 1000; i++) await page.mouse.move(100 + 190 * Math.abs(Math.sin(i * 0.3)), 400 + 120 * Math.sin(i * 0.7));
  await page.mouse.up();
  await hold(page, 100);
  const r = await ev(page, () => ({ o: window.__bella.stars.overlap(), n: window.__bella.stars.st.bubbles.length }));
  assert.ok(r.n >= 10, 'bubbles made: ' + r.n);
  assert.ok(r.o < r.n * 0.5, 'overlap ' + r.o.toFixed(2) + ' px for ' + r.n + ' bubbles');
}));

each('tap a street cloud squishes it', async ({ page }, s) => {
  await toStreet(page);
  // a point inside a far cloud, in the upper half, clear of the buttons and the places
  const spot = await waitFor(page, () => {
    const b = window.__bella.street, gy = innerHeight;
    const btn = ['home', 'mute'].map((id) => document.getElementById(id).getBoundingClientRect());
    const cs = window.Backdrop.cloudsOnScreen(b.st.camX * 0.25);
    for (const c of cs) {
      for (const [fx, fy] of [[0, 0], [-0.4, 0], [0.4, 0], [0, 0.3], [0, -0.3]]) {
        const x = c.x + fx * c.r, y = c.y + fy * c.r;
        if (x < 10 || x > innerWidth - 10 || y < 10 || y > Math.min(innerHeight / 2, gy) - 10) continue;
        if (btn.some((r) => x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8)) continue;
        if (b.places().some((p) => Math.hypot(x - p.sx, y - p.sy) < p.r * 1.4)) continue;
        return { i: c.i, x, y };
      }
    }
    return null;
  }, 15000).then((h) => h.jsonValue());
  const x0 = (await streetSt(page)).x;
  await page.mouse.click(spot.x, spot.y);
  await hold(page, 60);
  const c = await ev(page, (i) => window.Backdrop.cloudsOnScreen(window.__bella.street.st.camX * 0.25).find((q) => q.i === i), spot.i);
  assert.ok(c && Math.abs(c.s) > 0.01, 'squished: ' + JSON.stringify(c));
  assert.strictEqual(await scene(page), 'street');
  assert.ok(Math.abs((await streetSt(page)).x - x0) < 0.2 * s.w, 'a tap is not a walk');
});

each('world ends stop Bella and the camera', async ({ page }, s) => {
  await toStreet(page);
  for (const [frac, fx] of [[0.93, 0.85], [0.07, 0.15]]) {
    await ev(page, (f) => { const b = window.__bella.street; b.st.x = b.worldW() * f; }, frac);
    await camSettled(page);
    await page.mouse.move(fx * s.w, 0.5 * s.h);
    await page.mouse.down();
    await hold(page, 1000);
    const r = await streetSt(page);
    await page.mouse.up();
    if (fx > 0.5) {
      assert.ok(r.x <= 0.96 * r.ww + 1, 'right end: x ' + r.x + ' / ' + r.ww);
      assert.ok(r.x >= 0.96 * r.ww - 1, 'reached the right end: x ' + r.x + ' / ' + r.ww);
      assert.ok(r.camX <= r.ww - r.W + 1, 'right camera ' + r.camX);
    } else {
      assert.ok(r.x >= 0.04 * r.ww - 1, 'left end: x ' + r.x + ' / ' + r.ww);
      assert.ok(r.x <= 0.04 * r.ww + 1, 'reached the left end: x ' + r.x + ' / ' + r.ww);
      assert.ok(r.camX >= -1, 'left camera ' + r.camX);
    }
    await hold(page, 300);
  }
});

// ---------------------------------------------------------------- the bakery
// Review focus of the fairy town step 3 plan: rapid taps while serving, long
// decorating, home mid-cake, resize while decorating, corrupt saved cakes.

const TOPS = ['strawberry', 'chocdrop', 'sprinkles', 'flower', 'star', 'candle'];
const bk = (page) => ev(page, () => {
  const s = window.__bella.bakery.st;
  return {
    mode: s.mode, friend: s.friend, wish: s.wish, shape: s.shape, tool: s.tool,
    toppings: s.toppings.map((q) => [q.k, q.x, q.y]), tops: s.toppings.map((q) => q.tier), creamDabs: s.creamDabs,
    served: s.served, enters: s.enters, saved: s.saved, tiers: s.tiers, recipeDone: s.recipeDone,
    stir: s.stir, ovenReady: s.ovenReady, tier: s.tier, tierDabs: s.tierDabs.slice(), hint: s.hint
  };
});
const starTotal = (page) => ev(page, () => window.Core.stars());
const cakeRect = (page) => ev(page, () => window.__bella.bakery.cakeRect());
const friendRect = (page) => ev(page, () => window.__bella.bakery.friendRect());
const clickRect = async (page, r) => page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
const frames = (page, n) => page.evaluate((n) => new Promise((done) => {
  let i = 0;
  (function tick() { if (++i >= n) done(); else requestAnimationFrame(tick); })();
}), n);
async function tapButton(page, id) {
  const b = await ev(page, (id) => window.__bella.bakery.buttons().find((q) => q.id === id), id);
  assert.ok(b, 'button ' + id + ' is shown');
  await page.mouse.click(b.x, b.y);
}
async function toDecorate(page, n) {
  await playBakery(page);
  await bakeCake(page, n);
}
const kitchen = (page) => ev(page, () => window.__bella.bakery.kitchenRects());
const tierRects = (page) => ev(page, () => window.__bella.bakery.tierRects());
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
async function tapShelf(page, kind) {
  const b = await ev(page, (k) => window.__bella.bakery.buttons().find((q) => q.id === 'shelf:' + k), kind);
  assert.ok(b, 'shelf:' + kind + ' is shown');
  await page.mouse.click(b.x, b.y);
}
// tiers: n tapped, through the recipe and the stir, until the bowl waits to pour
async function toPour(page, n) {
  await playBakery(page);
  await tapButton(page, 'tiers:' + n);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'recipe');
  for (const k of ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter']) await tapShelf(page, k);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'stir');
  const c = mid((await kitchen(page)).bowl);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await waitFor(page, () => window.__bella.bakery.st.mode === 'pour', 12000);
  await page.mouse.up();
}
// a finger drag in n steps, from (x0, y0) to (x1, y1)
async function drag(page, x0, y0, x1, y1, n) {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= n; i++) await page.mouse.move(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  await page.mouse.up();
}
// the served cake has been eaten, and the next friend walks in
const nextFriend = (page, served) => waitFor(page, (n) => {
  const s = window.__bella.bakery.st;
  return s.mode === 'arrive' && s.served === n;
}, 15000, served);
const bakeryDoor = (page) => ev(page, () => window.__bella.street.places().find((p) => p.kind === 'bakery'));

each('the bakery door opens the bakery', async ({ page }) => {
  await playBakery(page);
  assert.strictEqual(await scene(page), 'bakery');
  const s = await bk(page);
  assert.strictEqual(s.friend, 'husky');
  assert.ok(TOPS.includes(s.wish), 'wish ' + s.wish);
});

test('pick a cake, decorate it, give it, get stars', () => single(async ({ page }) => {
  await toDecorate(page, 2);
  const r = await cakeRect(page);
  const d0 = (await bk(page)).creamDabs;
  await drag(page, r.x + r.w * 0.1, r.y + r.h * 0.35, r.x + r.w * 0.9, r.y + r.h * 0.4, 12);
  assert.ok((await bk(page)).creamDabs > d0, 'cream spread');
  const wish = (await bk(page)).wish;
  await tapButton(page, 'top:' + wish);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  assert.strictEqual((await bk(page)).toppings.length, 1);
  const s0 = await starTotal(page);
  await tapButton(page, 'serve');
  await nextFriend(page, 1);
  assert.strictEqual(await starTotal(page) - s0, 5);
  assert.strictEqual((await bk(page)).friend, 'pagi');
  const cakes = JSON.parse(await ev(page, () => localStorage.getItem('bella.cakes')));
  assert.strictEqual(cakes.length, 1);
  assert.strictEqual(cakes[0].s, 'round');
  assert.strictEqual(cakes[0].n, 2);
  assert.strictEqual(cakes[0].tiers.length, 2);
}));

each('tap the friend serves the cake', async ({ page }) => {
  await toDecorate(page, 1);
  const s0 = await starTotal(page), n0 = (await bk(page)).served;
  await clickRect(page, await friendRect(page));
  await nextFriend(page, n0 + 1);
  const d = await starTotal(page) - s0;
  assert.ok(d === 3 || d === 5, 'stars +' + d);
  assert.strictEqual((await bk(page)).served, n0 + 1);
});

each('the give button sits by the friend and is big', async ({ page }, s) => {
  await toDecorate(page, 3);
  const o = await ev(page, () => ({ b: window.__bella.bakery.buttons(), f: window.__bella.bakery.friendRect(), c: window.__bella.bakery.cakeRect(), M: Math.min(innerWidth, innerHeight) }));
  const g = o.b.find((q) => q.id === 'serve');
  assert.ok(g, 'serve is shown');
  assert.ok(!o.b.find((q) => q.id === 'bell'), 'no bell button');
  assert.ok(g.r >= 0.08 * o.M, 'big: ' + g.r);
  o.b.filter((q) => /^(cream|top):/.test(q.id)).forEach((q) => assert.ok(g.r > q.r, q.id + ' is smaller'));
  const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  assert.ok(g.x >= o.f.x - g.r && g.x <= o.f.x + o.f.w + g.r, 'under the friend: x ' + g.x);
  assert.ok(g.x > mid(o.c)[0], 'right of the cake center');
  assert.ok(g.x - g.r >= 0 && g.y - g.r >= 0 && g.x + g.r <= s.w && g.y + g.r <= s.h, 'inside the viewport');
  const nx = Math.max(o.c.x, Math.min(g.x, o.c.x + o.c.w)), ny = Math.max(o.c.y, Math.min(g.y, o.c.y + o.c.h));
  assert.ok(Math.hypot(g.x - nx, g.y - ny) >= g.r, 'clear of the cake');
  o.b.filter((q) => q.id !== 'serve').forEach((q) => assert.ok(Math.hypot(g.x - q.x, g.y - q.y) >= g.r + q.r, 'clear of ' + q.id));
});

each('tapping the friend only serves while decorating', async ({ page }) => {
  await playBakery(page);                   // in tiers
  const n0 = (await bk(page)).served;
  const fz = await friendRect(page);
  assert.ok(fz, 'friendRect shown');
  await clickRect(page, fz);
  await hold(page, 300);
  assert.strictEqual((await bk(page)).mode, 'tiers');
  assert.strictEqual((await bk(page)).served, n0);
});

test('tapping the friend while it arrives does nothing', () => single(async ({ page }) => {
  await tapPlay(page);
  await waitFor(page, () => window.__bella.scene() === 'street');
  await ev(page, () => window.__bella.street.enter('bakery'));
  await waitFor(page, () => window.__bella.scene() === 'bakery' && window.__bella.bakery.st.mode === 'arrive', 10000);
  const fz = await friendRect(page);
  assert.ok(fz, 'friendRect shown');
  await page.mouse.click(Math.min(fz.x + fz.w / 2, 380), fz.y + fz.h / 2);
  await hold(page, 200);
  const b = await bk(page);
  assert.ok(b.mode === 'arrive' || b.mode === 'tiers', 'mode ' + b.mode);
  assert.strictEqual(b.served, 0);
}));

test('a cream drag onto the friend does not serve', () => single(async ({ page }) => {
  await toDecorate(page, 1);
  const r = await cakeRect(page), f = await friendRect(page);
  await drag(page, r.x + r.w / 2, r.y + r.h / 2, f.x + f.w / 2, f.y + f.h / 2, 10);
  await hold(page, 300);
  assert.strictEqual((await bk(page)).mode, 'decorate');
}));

each('the hint shows after a pause', async ({ page }) => {
  await toDecorate(page, 1);
  const r = await cakeRect(page);
  await tapButton(page, 'top:star');
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  assert.strictEqual(await ev(page, () => window.__bella.bakery.st.hint), false);
  await hold(page, 4500);
  assert.strictEqual(await ev(page, () => window.__bella.bakery.st.hint), true);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  assert.strictEqual(await ev(page, () => window.__bella.bakery.st.hint), false);
});

each('a plain cake is loved too', async ({ page }) => {
  await toDecorate(page, 2);
  const s0 = await starTotal(page);
  await tapButton(page, 'serve');
  await nextFriend(page, 1);
  assert.strictEqual(await starTotal(page) - s0, 3);
});

each('taps during serving give stars once', async ({ page }, s) => {
  await toDecorate(page, 1);
  const s0 = await starTotal(page), n0 = (await bk(page)).served;
  await tapButton(page, 'serve');
  // through serve (1.5 s) and eat (3.5 s); below the #home and #mute buttons
  const fz = await friendRect(page);
  for (let i = 0; i < 30; i++) {
    if (i % 3 === 0) await clickRect(page, fz);
    else await page.mouse.click(5 + Math.random() * (s.w - 10), 100 + Math.random() * (s.h - 105));
    await hold(page, 120);
  }
  await nextFriend(page, n0 + 1);
  await hold(page, 500);
  const d = await starTotal(page) - s0;
  assert.ok(d === 3 || d === 5, 'stars +' + d);
  assert.strictEqual((await bk(page)).served, n0 + 1);
});

test('long decorating stays within budget', () => single(async ({ page }) => {
  await toDecorate(page, 1);
  const r = await cakeRect(page);
  await tapButton(page, 'top:sprinkles');
  for (let i = 0; i < 200; i++) {
    await page.mouse.click(r.x + r.w * (0.3 + 0.4 * Math.random()), r.y + r.h * (0.35 + 0.3 * Math.random()));
  }
  assert.strictEqual((await bk(page)).toppings.length, 80);
  await tapButton(page, 'cream:choc');
  await page.mouse.move(r.x + r.w * 0.2, r.y + r.h * 0.4);
  await page.mouse.down();
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < 5000; i++) {
    await page.mouse.move(r.x + r.w * (0.5 + 0.4 * Math.sin(i * 0.3)), r.y + r.h * (0.45 + 0.2 * Math.cos(i * 0.21)));
  }
  await page.mouse.up();
  const dabs = (await bk(page)).creamDabs;
  assert.ok(dabs > 100, 'rubbed: ' + dabs + ' dabs');
  await frames(page, 125);
  const cost = await ev(page, () => window.__bella.frameMs());
  console.log('bakery render ms/frame after long decorating:', cost.toFixed(3));
  assert.ok(cost > 0 && cost < 8, 'render ' + cost.toFixed(2) + ' ms');
}));

each('home mid-cake goes to the street door and back starts fresh', async ({ page }) => {
  await toDecorate(page, 1);
  const r = await cakeRect(page);
  await tapButton(page, 'top:star');
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  assert.strictEqual((await bk(page)).toppings.length, 1);
  const s0 = await starTotal(page);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const s = await streetSt(page), door = await bakeryDoor(page);
  assert.ok(Math.abs(s.x - door.x) < 0.05 * s.ww, 'x ' + s.x + ' door ' + door.x);
  assert.strictEqual(await starTotal(page), s0);
  await hold(page, 600);                    // the fade in drops a go()
  await ev(page, () => window.__bella.street.enter('bakery'));
  await waitFor(page, () => window.__bella.scene() === 'bakery', 10000);
  const b = await bk(page);
  assert.ok(b.mode === 'arrive' || b.mode === 'tiers', 'mode ' + b.mode);
  assert.strictEqual(b.toppings.length, 0);
  assert.strictEqual(b.enters, 2);
  assert.strictEqual(await starTotal(page), s0);
});

test('resize while decorating keeps the cake', () => single(async ({ page }) => {
  await toDecorate(page, 1);
  const r = await cakeRect(page);
  await tapButton(page, 'top:strawberry');
  for (const [fx, fy] of [[0.5, 0.45], [0.38, 0.4], [0.62, 0.5]]) await page.mouse.click(r.x + r.w * fx, r.y + r.h * fy);
  const before = (await bk(page)).toppings;
  assert.strictEqual(before.length, 3);
  for (const vp of [LANDSCAPE, PORTRAIT]) {
    await page.setViewport(vp);
    await hold(page, 600);
    const b = await bk(page);
    assert.strictEqual(b.mode, 'decorate');
    assert.deepStrictEqual(b.toppings, before, 'toppings keep their cake-space places at ' + vp.width + 'x' + vp.height);
    const out = await ev(page, () => window.__bella.bakery.buttons().filter((q) =>
      q.x - q.r < 0 || q.y - q.r < 0 || q.x + q.r > innerWidth || q.y + q.r > innerHeight));
    assert.deepStrictEqual(out, [], 'buttons on screen at ' + vp.width + 'x' + vp.height);
    const c = await cakeRect(page);
    assert.ok(c.x >= 0 && c.x + c.w <= vp.width && c.y >= 0 && c.y + c.h <= vp.height, 'cake on screen: ' + JSON.stringify(c));
  }
}));

each('corrupt cakes in storage are ignored', async ({ page }) => {
  const reload = async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  };
  await ev(page, () => localStorage.setItem('bella.cakes', '{oops'));
  await reload();
  await playBakery(page);
  assert.strictEqual((await bk(page)).saved, 0);
  await ev(page, () => localStorage.setItem('bella.cakes', JSON.stringify(Array.from({ length: 50 }, (_, i) =>
    ({ s: ['round', 'heart', 'tall'][i % 3], c: 'pink', t: [['star', 0.5, 0.4], ['candle', 0.3, 0.3]] })))));
  await reload();
  await playBakery(page);
  assert.strictEqual((await bk(page)).saved, 6);
  await bakeCake(page, 1);
  await tapButton(page, 'serve');
  await nextFriend(page, 1);
  assert.strictEqual(await ev(page, () => JSON.parse(localStorage.getItem('bella.cakes')).length), 6);
});

each('home from the bakery lands at its door', async ({ page }) => {
  await playBakery(page);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const s = await streetSt(page), door = await bakeryDoor(page);
  assert.ok(Math.abs(s.x - door.x) < 0.05 * s.ww, 'x ' + s.x + ' door ' + door.x);
});

// ---------------------------------------------------------------- the bakery kitchen
// Review focus of the bakery recipe plan: the recipe in order, stirring, the oven that
// waits, cream that stays on its tier, old saved cakes.

each('pick tiers, follow the recipe, stir, pour, bake, stack', async ({ page }) => {
  await playBakery(page);
  const tb = (await ev(page, () => window.__bella.bakery.buttons())).map((b) => b.id);
  assert.deepStrictEqual(tb, ['tiers:1', 'tiers:2', 'tiers:3']);
  const M = await ev(page, () => Math.min(innerWidth, innerHeight));
  (await ev(page, () => window.__bella.bakery.buttons())).forEach((b) => assert.ok(2 * b.r >= 0.12 * M - 0.5, b.id + ' big: ' + b.r));
  await tapButton(page, 'tiers:3');
  await waitFor(page, () => window.__bella.bakery.st.mode === 'recipe');
  assert.strictEqual((await bk(page)).tiers, 3);
  const shelf = (await ev(page, () => window.__bella.bakery.buttons())).map((b) => b.id);
  assert.deepStrictEqual(shelf, ['shelf:flour', 'shelf:sugar', 'shelf:egg', 'shelf:milk', 'shelf:butter']);
  (await ev(page, () => window.__bella.bakery.buttons())).forEach((b) => assert.ok(2 * b.r >= 0.12 * M - 0.5, b.id + ' big: ' + b.r));
  const kr = await kitchen(page);
  assert.ok(kr.bowl && kr.oven && kr.shelf.flour && kr.shelf.butter, 'kitchen rects');
  let n = 0;
  for (const k of ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter']) {
    await tapShelf(page, k);
    n++;
    assert.strictEqual((await bk(page)).recipeDone, n, 'after ' + k);
  }
  await waitFor(page, () => window.__bella.bakery.st.mode === 'stir');
  const c = mid((await kitchen(page)).bowl), r = (await kitchen(page)).bowl.w * 0.3;
  await page.mouse.move(c.x + r, c.y);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(c.x + r * Math.cos(i * Math.PI / 6), c.y + r * Math.sin(i * Math.PI / 6));
  const half = (await bk(page)).stir;
  assert.ok(half > 0.5 || (await bk(page)).mode !== 'stir', 'two quick turns stir a lot: ' + half);
  for (let i = 25; i <= 120 && (await bk(page)).mode === 'stir'; i++) await page.mouse.move(c.x + r * Math.cos(i * Math.PI / 6), c.y + r * Math.sin(i * Math.PI / 6));
  await page.mouse.up();
  await waitFor(page, () => window.__bella.bakery.st.mode === 'pour');
  assert.strictEqual((await bk(page)).stir, 1);
  const bw = (await kitchen(page)).bowl;
  await clickRect(page, bw);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'bake', 5000);
  assert.strictEqual((await bk(page)).ovenReady, false);
  await waitFor(page, () => window.__bella.bakery.st.ovenReady, 8000);
  await clickRect(page, (await kitchen(page)).oven);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'stack', 3000);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'decorate', 6000);
  const tr = await tierRects(page);
  assert.strictEqual(tr.length, 3);
  assert.ok(tr[0].w > tr[1].w && tr[1].w > tr[2].w, 'biggest at the bottom');
  assert.ok(tr[0].y > tr[1].y && tr[1].y > tr[2].y, 'stacked up');
});

each('wrong and rapid ingredient taps keep the recipe in order', async ({ page }) => {
  await playBakery(page);
  await tapButton(page, 'tiers:2');
  await waitFor(page, () => window.__bella.bakery.st.mode === 'recipe');
  const s0 = await starTotal(page);
  for (const k of ['butter', 'milk', 'egg', 'sugar', 'butter', 'butter']) await tapShelf(page, k);
  assert.strictEqual((await bk(page)).recipeDone, 0, 'wrong taps add nothing');
  assert.strictEqual(await ev(page, () => window.Kitchen.next()), 'flour');
  // rapid: each ingredient twice or more, without waiting for the flight to the bowl
  const tapFast = async (k, times) => { for (let i = 0; i < times; i++) await tapShelf(page, k); };
  await tapFast('flour', 3);
  assert.strictEqual((await bk(page)).recipeDone, 1);
  await tapFast('sugar', 2);
  assert.strictEqual((await bk(page)).recipeDone, 2);
  await tapFast('egg', 4);
  assert.strictEqual((await bk(page)).recipeDone, 4, 'the egg takes two taps, no more');
  await tapFast('flour', 2);
  assert.strictEqual((await bk(page)).recipeDone, 4);
  await tapFast('milk', 3);
  const butter = await ev(page, () => window.__bella.bakery.buttons().find((q) => q.id === 'shelf:butter'));
  await tapFast('butter', 3);
  assert.strictEqual((await bk(page)).recipeDone, 6);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'stir');
  assert.deepStrictEqual(await ev(page, () => window.__bella.bakery.buttons()), [], 'the shelf has gone');
  for (let i = 0; i < 2; i++) await page.mouse.click(butter.x, butter.y);
  assert.strictEqual((await bk(page)).recipeDone, 6);
  assert.strictEqual(await starTotal(page), s0, 'no stars taken or given');
});

each('holding still in stir still finishes', async ({ page }) => {
  await playBakery(page);
  await tapButton(page, 'tiers:1');
  await waitFor(page, () => window.__bella.bakery.st.mode === 'recipe');
  for (const k of ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter']) await tapShelf(page, k);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'stir');
  const c = mid((await kitchen(page)).bowl);
  for (let i = 0; i < 3; i++) { await page.mouse.click(c.x, c.y); await hold(page, 80); }
  const tapped = (await bk(page)).stir;
  assert.ok(tapped > 0 && tapped < 0.5, 'taps count a little: ' + tapped);
  const t0 = Date.now();
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await waitFor(page, () => window.__bella.bakery.st.mode === 'pour', 9000);
  await page.mouse.up();
  const s = (Date.now() - t0) / 1000;
  assert.ok(s <= 8.5, 'held still: done in ' + s.toFixed(1) + ' s');
});

each('a finger held from the butter tap stirs', async ({ page }) => {
  await playBakery(page);
  await tapButton(page, 'tiers:1');
  await waitFor(page, () => window.__bella.bakery.st.mode === 'recipe');
  for (const k of ['flour', 'sugar', 'egg', 'egg', 'milk']) await tapShelf(page, k);
  const b = await ev(page, () => window.__bella.bakery.buttons().find((q) => q.id === 'shelf:butter'));
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();                  // tap the butter and keep holding
  await waitFor(page, () => window.__bella.bakery.st.mode === 'stir', 5000);
  await hold(page, 1500);
  const s = (await bk(page)).stir;
  assert.ok(s > 0.1, 'the held finger stirs: ' + s);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'pour', 9000);
  await page.mouse.up();
});

each('the recipe card starts hidden after leaving mid-recipe', async ({ page }) => {
  await playBakery(page);
  await tapButton(page, 'tiers:2');
  await waitFor(page, () => window.__bella.bakery.st.mode === 'recipe');
  await hold(page, 600);                    // the card is down
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  await hold(page, 600);
  await ev(page, () => window.__bella.street.enter('bakery'));
  await waitFor(page, () => window.__bella.scene() === 'bakery' && window.__bella.bakery.st.mode === 'arrive', 10000);
  assert.strictEqual(await ev(page, () => window.Kitchen.card()), 0);
});

each('the oven waits and never burns', async ({ page }) => {
  await toPour(page, 2);
  const s0 = await starTotal(page);
  await clickRect(page, (await kitchen(page)).bowl);
  await waitFor(page, () => window.__bella.bakery.st.mode === 'bake' && window.__bella.bakery.st.ovenReady, 9000);
  await hold(page, 15000);
  const b = await bk(page);
  assert.strictEqual(b.mode, 'bake');
  assert.strictEqual(b.ovenReady, true);
  assert.strictEqual(b.hint, true, 'the tap hint shows over the oven');
  assert.strictEqual(await starTotal(page), s0);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  await hold(page, 600);
  await ev(page, () => window.__bella.street.enter('bakery'));
  await waitFor(page, () => window.__bella.scene() === 'bakery' && window.__bella.bakery.st.mode === 'tiers', 10000);
  const f = await bk(page);
  assert.strictEqual(f.recipeDone, 0);
  assert.strictEqual(f.ovenReady, false);
  assert.strictEqual(f.stir, 0);
  assert.strictEqual(await starTotal(page), s0);
});

each('a cream stroke stays on its tier', async ({ page }) => {
  await toDecorate(page, 3);
  const tr = await tierRects(page);
  const a = mid(tr[0]), z = mid(tr[2]);
  const d0 = (await bk(page)).tierDabs;
  assert.deepStrictEqual(d0, [0, 0, 0]);
  await page.mouse.move(a.x, tr[0].y + tr[0].h * 0.7);
  await page.mouse.down();
  assert.strictEqual((await bk(page)).tier, 0);
  for (let i = 1; i <= 12; i++) await page.mouse.move(a.x + (z.x - a.x) * i / 12, tr[0].y + tr[0].h * 0.7 + (z.y - tr[0].y - tr[0].h * 0.7) * i / 12);
  assert.strictEqual((await bk(page)).tier, 0, 'still on the bottom tier over the top one');
  await page.mouse.up();
  const d1 = (await bk(page)).tierDabs;
  assert.ok(d1[0] > 0, 'cream on tier 0');
  assert.strictEqual(d1[1], 0);
  assert.strictEqual(d1[2], 0);
  // a topping where tier 1's front rim overlaps tier 0's top goes to tier 1, the one in front
  await tapButton(page, 'top:star');
  const r1 = (await tierRects(page))[1];
  const bx = r1.x + r1.w / 2, by = r1.y + r1.h * 0.86;
  assert.ok(by >= tr[0].y && by <= tr[0].y + tr[0].h, 'the point is inside both boxes');
  await page.mouse.click(bx, by);
  assert.deepStrictEqual((await bk(page)).tops, [1]);
  await page.mouse.click(z.x, z.y);
  assert.deepStrictEqual((await bk(page)).tops, [1, 2]);
  // the cap of 80 is for the whole cake
  for (let i = 0; i < 90; i++) {
    const r = tr[i % 3], p = mid(r);
    await page.mouse.click(p.x + r.w * 0.15 * Math.sin(i), p.y);
  }
  const tops = (await bk(page)).tops;
  assert.strictEqual(tops.length, 80);
  [0, 1, 2].forEach((k) => assert.ok(tops.includes(k), 'toppings on tier ' + k));
});

each('old and corrupt saved cakes', async ({ page }) => {
  const reload = async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  };
  await ev(page, () => localStorage.setItem('bella.cakes', JSON.stringify([
    { s: 'tall', c: 'pink', t: [['star', 0.5, 0.4]] },                     // old: a 1-tier cake
    { s: 'heart', c: '', t: [['candle', 0.3, 0.3], ['nope', 0.2, 0.2]] },  // old, one junk topping
    { n: 3, s: 'round', tiers: [{ c: 'mint', t: [['flower', 0.4, 0.5]] }, { c: 'choc', t: [] }, { c: '', t: [['star', 0.5, 0.5]] }] },
    null, 7, 'cake', { n: 9, s: 'round', tiers: [] }, { n: 2, s: 'round', tiers: 'x' }, { n: 2, s: 'cube', tiers: [{}, {}] },
    { n: 2, s: 'round', tiers: [{ c: 'pink', t: [] }] }
  ])));
  await reload();
  await playBakery(page);
  assert.strictEqual((await bk(page)).saved, 3, 'two old cakes and one new one');
  await bakeCake(page, 1);
  await tapButton(page, 'serve');
  await nextFriend(page, 1);
  const cakes = JSON.parse(await ev(page, () => localStorage.getItem('bella.cakes')));
  assert.strictEqual(cakes.length, 4);
  cakes.forEach((ck) => {
    assert.ok(ck.n >= 1 && ck.n <= 3 && ck.tiers.length === ck.n, JSON.stringify(ck));
    assert.ok(['round', 'heart'].includes(ck.s), ck.s);
  });
  assert.deepStrictEqual(cakes[0].tiers[0].t, [['star', 0.5, 0.4]]);
  assert.deepStrictEqual(cakes[1].tiers[0].t, [['candle', 0.3, 0.3]]);
  assert.strictEqual(cakes[1].s, 'heart');
  assert.strictEqual(cakes[3].n, 1);
  assert.strictEqual(cakes[3].s, 'heart', 'a 1-tier cake is a heart');
});

each('a 3-tier cake with the wish on any tier gives 5 stars', async ({ page }) => {
  await toDecorate(page, 3);
  const wish = (await bk(page)).wish, top = mid((await tierRects(page))[2]);
  await tapButton(page, 'top:' + wish);
  await page.mouse.click(top.x, top.y);
  assert.deepStrictEqual((await bk(page)).tops, [2]);
  const s0 = await starTotal(page);
  await tapButton(page, 'serve');
  await nextFriend(page, 1);
  assert.strictEqual(await starTotal(page) - s0, 5);
  const cakes = JSON.parse(await ev(page, () => localStorage.getItem('bella.cakes')));
  assert.strictEqual(cakes[0].n, 3);
  assert.strictEqual(cakes[0].tiers[2].t[0][0], wish);
});

each('a plain 1-tier cake gives 3', async ({ page }) => {
  await toDecorate(page, 1);
  assert.strictEqual((await tierRects(page)).length, 1);
  assert.strictEqual((await bk(page)).shape, 'heart');
  const s0 = await starTotal(page);
  await tapButton(page, 'serve');
  await nextFriend(page, 1);
  assert.strictEqual(await starTotal(page) - s0, 3);
});

test('the whole cake fits in about 90 s with quick taps', () => single(async ({ page }) => {
  await playBakery(page);                   // the friend has sat down
  const t0 = await ev(page, () => performance.now());
  const btn = async (id) => (await ev(page, (id) => window.__bella.bakery.buttons().find((q) => q.id === id), id));
  const tap = async (b) => { assert.ok(b, 'shown'); await page.mouse.click(b.x, b.y); await hold(page, 250); };
  const until = async (fn, ms) => waitFor(page, fn, ms || 15000);
  await tap(await btn('tiers:2'));
  await until(() => window.__bella.bakery.st.mode === 'recipe');
  for (const k of ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter']) await tap(await btn('shelf:' + k));
  await until(() => window.__bella.bakery.st.mode === 'stir');
  const c = mid((await kitchen(page)).bowl), r = (await kitchen(page)).bowl.w * 0.3;
  await page.mouse.move(c.x + r, c.y);
  await page.mouse.down();
  for (let i = 1; (await bk(page)).mode === 'stir' && i < 400; i++) {
    await page.mouse.move(c.x + r * Math.cos(i * Math.PI / 8), c.y + r * Math.sin(i * Math.PI / 8));
    await hold(page, 30);
  }
  await page.mouse.up();
  await until(() => window.__bella.bakery.st.mode === 'pour');
  await clickRect(page, (await kitchen(page)).bowl);
  await until(() => window.__bella.bakery.st.ovenReady);
  await clickRect(page, (await kitchen(page)).oven);
  await until(() => window.__bella.bakery.st.mode === 'decorate');
  const tr = await tierRects(page);
  for (const t of tr) await drag(page, t.x + t.w * 0.2, t.y + t.h * 0.5, t.x + t.w * 0.8, t.y + t.h * 0.5, 8);
  await tap(await btn('top:' + (await bk(page)).wish));
  await page.mouse.click(mid(tr[1]).x, mid(tr[1]).y);
  await tap(await btn('serve'));
  const s = (await ev(page, () => performance.now()) - t0) / 1000;
  console.log('a quick 2-tier cake, sitting to serving:', s.toFixed(1), 's');
  assert.strictEqual((await bk(page)).mode, 'serve');
  assert.ok(s < 90, 'took ' + s.toFixed(1) + ' s');
}));

// ---------------------------------------------------------------- the bubble pond
const pd = (page) => ev(page, () => {
  const s = window.__bella.pond.st;
  return {
    mode: s.mode, caught: s.caught, party: s.party, enters: s.enters, held: s.held,
    bubbles: s.bubbles.map((b) => ({ x: b.x, y: b.y, r: b.r })),
    octos: s.octos.map((o) => ({ x: o.x, y: o.y, r: o.r, side: o.side, flip: o.flip, age: o.age, state: o.state }))
  };
});
// No new octopus comes by itself and the ones there go: the test places its own.
const quietPond = (page) => ev(page, () => { const s = window.__bella.pond.st; s.spawnT = 1e9; s.octos.length = 0; });
// An octopus right in front of the horn, and a bubble shot at it.
const catchOne = (page) => ev(page, () => {
  const p = window.__bella.pond, h = p.horn();
  p.spawnOcto(h.x + innerWidth * 0.2, h.y);
  p.shoot();
});
const pondPlace = (page) => ev(page, () => window.__bella.street.places().find((p) => p.kind === 'pond'));

each('the pond opens from the street', async ({ page }) => {
  await playPond(page);
  assert.strictEqual(await scene(page), 'pond');
  const vis = await ev(page, () => { const s = getComputedStyle(document.getElementById('home')); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; });
  assert.strictEqual(vis, true, '#home visible');
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const s = await streetSt(page), p = await pondPlace(page);
  assert.ok(Math.abs(s.x - p.x) < 0.05 * s.ww, 'x ' + s.x + ' pond ' + p.x);
});

each('no bubbles without a tap', async ({ page }) => {
  await playPond(page);
  await hold(page, 2000);
  assert.strictEqual((await pd(page)).bubbles.length, 0);
});

each('a tap blows one bubble', async ({ page }, s) => {
  await playPond(page);
  await hold(page, 300);
  await page.mouse.click(s.w / 2, s.h / 2);
  assert.strictEqual((await pd(page)).bubbles.length, 1);
});

each('the hint shows after 4 s without taps', async ({ page }, s) => {
  await playPond(page);
  await ev(page, () => { const p = window.__bella.pond; p.st.spawnT = 1e9; p.spawnOcto(); });
  await hold(page, 1500);
  assert.strictEqual(await ev(page, () => window.__bella.pond.st.hint), false);
  await hold(page, 3500);
  assert.strictEqual(await ev(page, () => window.__bella.pond.st.hint), true);
  await page.mouse.click(s.w / 2, s.h / 2);
  assert.strictEqual(await ev(page, () => window.__bella.pond.st.hint), false);
});

each('a bubble flips an octopus and gives a star', async ({ page }) => {
  await playPond(page);
  await quietPond(page);
  const s0 = await starTotal(page), c0 = (await pd(page)).caught;
  await catchOne(page);
  await waitFor(page, (c) => window.__bella.pond.st.caught === c + 1, 3000, c0);
  assert.strictEqual(await starTotal(page), s0 + 1);
  await waitFor(page, () => window.__bella.pond.st.octos.some((o) => o.side === 'red'), 1500);
});

each('each octopus gives one star', async ({ page }) => {
  await playPond(page);
  await quietPond(page);
  const s0 = await starTotal(page), c0 = (await pd(page)).caught;
  await ev(page, () => { const p = window.__bella.pond, h = p.horn(); p.spawnOcto(h.x + innerWidth * 0.2, h.y); });
  for (let i = 0; i < 10; i++) { await ev(page, () => window.__bella.pond.shoot()); await hold(page, 30); }
  await hold(page, 2500);
  assert.strictEqual((await pd(page)).caught, c0 + 1);
  assert.strictEqual(await starTotal(page), s0 + 1);
});

test('a grumpy octopus flips by itself after 20 s', () => single(async ({ page }) => {
  await playPond(page);
  await quietPond(page);
  const s0 = await starTotal(page);
  await ev(page, () => { const o = window.__bella.pond.spawnOcto(); o.age = 19.5; });
  await waitFor(page, () => window.__bella.pond.st.octos.some((o) => o.side === 'red'), 1000);
  assert.strictEqual(await starTotal(page), s0 + 1);
}));

each('every 10 caught gives confetti and bravissima', async ({ page }) => {
  await playPond(page);
  await quietPond(page);
  await ev(page, () => { window.__bella.pond.st.caught = 9; });
  assert.strictEqual((await pd(page)).party, 0);
  await catchOne(page);
  await waitFor(page, () => window.__bella.pond.st.caught === 10, 3000);
  assert.ok((await pd(page)).party > 0, 'party');
});

each('tapping while flying catches octopuses', async ({ page }, s) => {
  await playPond(page);
  await ev(page, () => { const p = window.__bella.pond; p.spawnOcto(innerWidth * 0.5); });
  const t0 = Date.now();
  while (Date.now() - t0 < 8000 && (await pd(page)).caught < 1) {
    await page.mouse.click(s.w / 2, s.h / 2);
    await hold(page, 300);
  }
  const r = await pd(page);
  assert.ok(r.caught >= 1, 'caught ' + r.caught);
});

each('holding all the time stays safe and octopuses still flip by themselves', async ({ page }, s) => {
  await playPond(page);
  await quietPond(page);
  await ev(page, () => { const o = window.__bella.pond.spawnOcto(); o.age = 19; });
  const s0 = await starTotal(page);
  await page.mouse.move(s.w / 2, s.h / 2);
  await page.mouse.down();
  await hold(page, 3000);
  const r = await pd(page);
  await page.mouse.up();
  assert.strictEqual(r.held, true);
  assert.ok(r.bubbles.length <= 1, 'only the first down shot');
  assert.ok(r.octos.some((o) => o.side === 'red') || r.caught >= 1, 'flipped');
  assert.strictEqual(await starTotal(page), s0 + 1);
});

test('rapid taps stay within budget', () => single(async ({ page }) => {
  await playPond(page);
  let maxB = 0, maxO = 0;
  for (let i = 0; i < 60; i++) {
    await page.mouse.click(390 * (0.2 + 0.6 * Math.random()), 844 * (0.3 + 0.5 * Math.random()));
    await hold(page, 100);
    const r = await pd(page);
    maxB = Math.max(maxB, r.bubbles.length); maxO = Math.max(maxO, r.octos.length);
  }
  assert.ok(maxB <= 24, 'bubbles ' + maxB);
  assert.ok(maxO <= 6, 'octopuses ' + maxO);
  assert.ok(maxB > 6, 'the taps shot bubbles: ' + maxB);
  await frames(page, 125);
  const cost = await ev(page, () => window.__bella.frameMs());
  console.log('pond render ms/frame after rapid taps:', cost.toFixed(3));
  assert.ok(cost > 0 && cost < 8, 'render ' + cost.toFixed(2) + ' ms');
}));

each('home goes to the pond on the street and back starts fresh', async ({ page }) => {
  await playPond(page);
  await quietPond(page);
  await catchOne(page);
  await waitFor(page, () => window.__bella.pond.st.caught === 1, 3000);
  const s1 = await starTotal(page);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const s = await streetSt(page), p = await pondPlace(page);
  assert.ok(Math.abs(s.x - p.x) < 0.05 * s.ww, 'x ' + s.x + ' pond ' + p.x);
  await hold(page, 600);                    // the fade in drops a go()
  await ev(page, () => window.__bella.street.enter('pond'));
  await waitFor(page, () => window.__bella.scene() === 'pond' && window.__bella.pond.st.mode === 'fly', 10000);
  const r = await pd(page);
  assert.strictEqual(r.caught, 0);
  assert.strictEqual(r.enters, 2);
  assert.strictEqual(await starTotal(page), s1);
});

test('resize mid-game keeps everything on screen', () => single(async ({ page }) => {
  await playPond(page);
  await hold(page, 3000);                   // bubbles out, octopuses swimming
  for (const vp of [LANDSCAPE, PORTRAIT, LANDSCAPE]) {
    await page.setViewport(vp);
    await ev(page, () => window.__bella.pond.shoot());
    await hold(page, 700);
    const r = await ev(page, () => {
      const p = window.__bella.pond, s = p.st, n = p.nursery();
      return {
        W: innerWidth, H: innerHeight, nb: n.y + n.h, hero: { x: s.hero.x, y: s.hero.y },
        bubbles: s.bubbles.map((b) => [b.x, b.y]),
        octos: s.octos.map((o) => [o.x, o.y, o.state])
      };
    });
    const at = vp.width + 'x' + vp.height;
    const inside = (x, y) => x >= 0 && x <= r.W && y >= 0 && y <= r.H;
    assert.ok(inside(r.hero.x, r.hero.y), 'Bella on screen at ' + at + ': ' + JSON.stringify(r.hero));
    assert.deepStrictEqual(r.bubbles.filter(([x, y]) => !inside(x, y)), [], 'bubbles on screen at ' + at);
    assert.deepStrictEqual(r.octos.filter(([x, y]) => !inside(x, y)), [], 'octopuses on screen at ' + at);
    assert.deepStrictEqual(r.octos.filter(([, y, state]) => state === 'swim' && y < r.nb), [], 'swimming octopuses below the nursery at ' + at);
    assert.ok(r.octos.length > 0 && r.bubbles.length > 0, 'something to check at ' + at + ': ' + JSON.stringify(r));
  }
}));

// ---------------------------------------------------------------- the house
// Hide and seek. Review focus of the fairy town step 6 plan: a tap at the very start
// of a scurry, rapid taps, home mid-round, resize, friend sizes across scenes.

const hs = (page) => ev(page, () => {
  const s = window.__bella.house.st;
  return { mode: s.mode, found: s.found, inRow: s.inRow, wait: s.wait, round: s.round, enters: s.enters, scurrying: s.scurrying };
});
const spotsOf = (page) => ev(page, () => window.__bella.house.spots());
const housePlace = (page) => ev(page, () => window.__bella.street.places().find((p) => p.kind === 'house'));
// a spot where a friend hides now (peeking or not)
const hiderSpot = async (page, notPeeking) => (await spotsOf(page)).find((q) => q.friend &&
  (q.state === 'hidden' || (!notPeeking && q.state === 'peek')) && !(notPeeking && q.peek));
async function findOne(page) {
  const f0 = (await hs(page)).found;
  const sp = await hiderSpot(page);
  assert.ok(sp, 'a friend hides somewhere');
  await page.mouse.click(sp.x, sp.y);
  await waitFor(page, (n) => window.__bella.house.st.found === n, 2000, f0 + 1);
  return sp;
}
// the size unit of the bakery, the pond and the house
const unitOf = (page) => ev(page, () => Math.min(Math.min(innerWidth, innerHeight), 0.9 * innerHeight));
const near = (a, b) => Math.abs(a - b) < 0.01;

each('the house opens from the street', async ({ page }, s) => {
  await playHouse(page);
  assert.strictEqual(await scene(page), 'house');
  const vis = await ev(page, () => { const s = getComputedStyle(document.getElementById('home')); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; });
  assert.strictEqual(vis, true, '#home visible');
  const spots = await spotsOf(page), M = Math.min(s.w, s.h);
  assert.strictEqual(spots.length, 8);
  assert.strictEqual(spots.filter((q) => q.friend).length, 5, 'five friends hide');
  for (const q of spots) {
    assert.ok(2 * q.r >= 0.14 * M - 0.01, 'spot ' + q.kind + ' is big enough: r ' + q.r);
    assert.ok(q.x - q.r >= 0 && q.x + q.r <= s.w && q.y - q.r >= 0 && q.y + q.r <= s.h, 'spot on screen: ' + JSON.stringify(q));
  }
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const st = await streetSt(page), p = await housePlace(page);
  assert.ok(Math.abs(st.x - p.x) < 0.05 * st.ww, 'x ' + st.x + ' house ' + p.x);
});

each('tap a peeking friend finds it and gives a star', async ({ page }) => {
  await playHouse(page);
  const sp = await hiderSpot(page);
  assert.ok(await ev(page, (id) => window.__bella.house.peek(id), sp.id), 'peek() took');
  assert.strictEqual((await spotsOf(page))[sp.id].peek, true, 'it peeks');
  const s0 = await starTotal(page), f0 = (await hs(page)).found;
  await page.mouse.click(sp.x, sp.y);
  await hold(page, 100);
  assert.strictEqual((await hs(page)).found, f0 + 1);
  assert.strictEqual(await starTotal(page), s0 + 1);
});

each('tap a hidden friend also finds it', async ({ page }) => {
  await playHouse(page);
  const sp = await hiderSpot(page, true);
  assert.ok(sp, 'a friend hides without peeking');
  const s0 = await starTotal(page), f0 = (await hs(page)).found;
  await page.mouse.click(sp.x, sp.y);
  await hold(page, 100);
  assert.strictEqual((await hs(page)).found, f0 + 1);
  assert.strictEqual(await starTotal(page), s0 + 1);
});

each('an empty spot just wiggles', async ({ page }) => {
  await playHouse(page);
  const sp = (await spotsOf(page)).find((q) => !q.friend);
  const s0 = await starTotal(page), f0 = (await hs(page)).found;
  await page.mouse.click(sp.x, sp.y);
  const wig = await ev(page, (id) => window.__bella.house.spots()[id].wig, sp.id);
  assert.ok(wig > 0, 'it wiggles: ' + wig);
  await hold(page, 300);
  assert.strictEqual((await hs(page)).found, f0);
  assert.strictEqual(await starTotal(page), s0);
});

each('a slow tap lets the friend scurry', async ({ page }) => {
  await playHouse(page);
  const sp = await hiderSpot(page);
  await ev(page, (id) => window.__bella.house.peek(id), sp.id);
  const w = (await hs(page)).wait, s0 = await starTotal(page);
  await hold(page, (w + 1.2) * 1000);
  const now = (await spotsOf(page)).find((q) => q.friend === sp.friend);
  assert.ok(now && now.id !== sp.id, sp.friend + ' moved from ' + sp.id + ' to ' + (now && now.id));
  await page.mouse.click(sp.x, sp.y);       // the slow tap: the spot is empty now
  await hold(page, 100);
  const h = await hs(page);
  assert.strictEqual(h.inRow, 0);
  assert.strictEqual(h.found, 0);
  assert.strictEqual(await starTotal(page), s0);
});

each('quick finds shorten the wait, never below 2.5 s', async ({ page }) => {
  await playHouse(page);
  assert.strictEqual((await hs(page)).wait, 5);
  for (let i = 0; i < 4; i++) await findOne(page);
  let h = await hs(page);
  assert.strictEqual(h.inRow, 4);
  assert.strictEqual(h.wait, 3);
  await ev(page, () => { window.__bella.house.st.inRow = 10; });
  await findOne(page);
  h = await hs(page);
  assert.strictEqual(h.wait, 2.5);
});

test('finding all five makes a party and a new round', () => single(async ({ page }) => {
  await playHouse(page);
  const s0 = await starTotal(page), r0 = (await hs(page)).round;
  for (let i = 0; i < 5; i++) await findOne(page);
  assert.strictEqual((await hs(page)).mode, 'party');
  assert.strictEqual(await starTotal(page), s0 + 7);
  // the party lasts 3 s, then the friends run off and hide (0.7 s)
  await waitFor(page, (r) => window.__bella.house.st.mode === 'seek' && window.__bella.house.st.round === r, 5000, r0 + 1);
  const h = await hs(page);
  assert.strictEqual(h.wait, 5);
  assert.strictEqual(h.inRow, 0);
  assert.strictEqual(h.found, 0);
  assert.strictEqual((await spotsOf(page)).filter((q) => q.friend).length, 5, 'all five hide again');
  assert.strictEqual(await starTotal(page), s0 + 7);
}));

// Review focus 1: the tap lands in the very frame the peeking friend starts to run.
test('a tap during the scurry start finds once', () => single(async ({ page }) => {
  await playHouse(page);
  const sp = await hiderSpot(page);
  await ev(page, (id) => { const h = window.__bella.house; h.peek(id); h.st.wait = 0.6; }, sp.id);
  const s0 = await starTotal(page);
  const r = await ev(page, (sp) => new Promise((done) => {
    const h = window.__bella.house, cv = document.getElementById('game');
    const tap = (id) => {
      const o = { pointerId: id, clientX: sp.x, clientY: sp.y, bubbles: true, pointerType: 'touch', isPrimary: true };
      cv.dispatchEvent(new PointerEvent('pointerdown', o));
      cv.dispatchEvent(new PointerEvent('pointerup', o));
    };
    let n = 0;
    (function tick() {
      if (h.st.scurrying === 1) {       // it has just started to run: tap now and next frame
        tap(51);
        requestAnimationFrame(() => { tap(52); requestAnimationFrame(() => done({ ok: true })); });
        return;
      }
      if (++n > 300) return done({ ok: false });
      requestAnimationFrame(tick);
    })();
  }), sp);
  assert.ok(r.ok, 'the scurry started');
  await hold(page, 1200);
  const h = await hs(page);
  assert.strictEqual(h.found, 1, 'found once');
  assert.strictEqual(await starTotal(page), s0 + 1, 'one star');
  assert.strictEqual(h.scurrying, 0, 'not running any more');
  assert.strictEqual((await spotsOf(page)).filter((q) => q.friend === sp.friend).length, 0, sp.friend + ' hides nowhere: it was found');
}));

// Review focus 2: every spot tapped fast, again and again.
each('rapid taps on every spot', async ({ page }) => {
  await playHouse(page);
  await ev(page, () => {
    const st = window.__bella.house.st;
    window.__maxRun = 0;
    window.__runSampler = setInterval(() => { window.__maxRun = Math.max(window.__maxRun, st.scurrying); }, 5);
  });
  const s0 = await starTotal(page);
  const spots = await spotsOf(page);
  for (let pass = 0; pass < 3; pass++) {
    for (const q of spots) await page.mouse.click(q.x, q.y);
    const wig = await ev(page, () => window.__bella.house.spots().map((q) => q.wig));
    assert.ok(wig.every((w) => w > 0), 'every spot wiggles: ' + wig);
  }
  const h = await hs(page);
  const bonus = h.mode === 'party' ? 2 : 0;
  assert.strictEqual(await starTotal(page) - s0, h.found + bonus, 'one star per friend found (+2 for all five)');
  await hold(page, 4500);
  assert.ok(await ev(page, () => window.__maxRun) <= 1, 'never more than one runs');
  await ev(page, () => clearInterval(window.__runSampler));
  assert.strictEqual(await starTotal(page) - s0, h.found + bonus, 'nothing more given later');
});

// Review focus 3: leaving mid-round and coming back.
each('home mid-round and back starts fresh', async ({ page }) => {
  await playHouse(page);
  await findOne(page);
  const s1 = await starTotal(page);
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const st = await streetSt(page), p = await housePlace(page);
  assert.ok(Math.abs(st.x - p.x) < 0.05 * st.ww, 'x ' + st.x + ' house ' + p.x);
  assert.strictEqual(await starTotal(page), s1);
  await hold(page, 600);                    // the fade in drops a go()
  await ev(page, () => window.__bella.street.enter('house'));
  await waitFor(page, () => window.__bella.scene() === 'house' && window.__bella.house.st.mode === 'seek', 10000);
  const h = await hs(page);
  assert.strictEqual(h.found, 0);
  assert.strictEqual(h.enters, 2);
  assert.strictEqual(h.wait, 5);
  assert.strictEqual(h.inRow, 0);
  assert.strictEqual((await spotsOf(page)).filter((q) => q.friend).length, 5, 'all five hide');
  assert.strictEqual(await starTotal(page), s1);
});

// Review focus 4: resize or rotation mid-round.
test('resize keeps spots and friends', () => single(async ({ page }) => {
  await playHouse(page);
  await ev(page, () => { window.__bella.house.st.wait = 1e9; });    // nobody scurries away
  await findOne(page);
  const map = (spots) => spots.map((q) => q.friend);
  const before = map(await spotsOf(page));
  for (const vp of [LANDSCAPE, PORTRAIT, LANDSCAPE]) {
    await page.setViewport(vp);
    await hold(page, 600);
    const at = vp.width + 'x' + vp.height, spots = await spotsOf(page), M = Math.min(vp.width, vp.height);
    assert.deepStrictEqual(map(spots), before, 'every friend keeps its spot at ' + at);
    for (const q of spots) {
      assert.ok(q.x - q.r >= 0 && q.x + q.r <= vp.width && q.y - q.r >= 0 && q.y + q.r <= vp.height, 'spot on screen at ' + at + ': ' + JSON.stringify(q));
      assert.ok(2 * q.r >= 0.14 * M - 0.01, 'spot big enough at ' + at);
    }
    assert.strictEqual((await hs(page)).found, 1);
  }
  // a tap still finds after the resize
  await findOne(page);
}));

// Review focus 5: each place shows its own friend size, whatever was visited before.
test('friend sizes stay right across scenes', () => single(async ({ page }) => {
  const u = await unitOf(page);
  await playHouse(page);
  assert.ok(near(await ev(page, () => window.__bella.house.friendH()), 0.22 * u), 'house friends 0.22 u');
  assert.ok(near(await ev(page, () => window.__bella.house.octoH()), 0.22 * u), 'house octopus 0.22 u');
  const back = async () => {
    await ev(page, () => window.__bella.goHome());
    await waitFor(page, () => window.__bella.scene() === 'street');
    await hold(page, 600);
  };
  const go = async (kind, ready) => {
    await ev(page, (kind) => {
      const b = window.__bella.street, p = b.places().find((q) => q.kind === kind);
      b.st.x = p.x;
      b.enter(kind);
    }, kind);
    await waitFor(page, ready, 10000);
  };
  await back();
  await go('bakery', () => window.__bella.scene() === 'bakery' && window.__bella.bakery.st.mode === 'tiers');
  assert.ok(near(await ev(page, () => window.__bella.bakery.friendH()), 0.34 * u), 'bakery friends 0.34 u');
  await back();
  await go('house', () => window.__bella.scene() === 'house' && window.__bella.house.st.mode === 'seek');
  await back();
  await go('pond', () => window.__bella.scene() === 'pond' && window.__bella.pond.st.mode === 'fly');
  assert.ok(near(await ev(page, () => window.__bella.pond.friendH()), 0.34 * u), 'pond lizard 0.34 u');
  assert.ok(near(await ev(page, () => window.__bella.pond.octoH()), 0.14 * u), 'pond octopus 0.14 u');
  await back();
  await go('house', () => window.__bella.scene() === 'house' && window.__bella.house.st.mode === 'seek');
  assert.ok(near(await ev(page, () => window.__bella.house.friendH()), 0.22 * u), 'house friends 0.22 u again');
  assert.ok(near(await ev(page, () => window.__bella.house.octoH()), 0.22 * u), 'house octopus 0.22 u again');
}));

// ---------------------------------------------------------------- preview next to the live game
// The live game (main) and the preview (main's next/) share one origin. Each must keep
// its own service worker and cache, and the preview must not touch the live save data.
// The test builds that site in a temp folder (the game at the root, next/ by publish-preview.sh).

test('the old preview retires and the live game upgrades', async () => {
  // The old site: the game at the root and a preview copy in next/, both with
  // the OLD worker (from git HEAD~ of this change: scope picks the cache
  // series). A phone has the old live cache 'bella-v4', the old preview, and a
  // saved best score. Then main is swapped for the new site: the new sw.js at
  // the root and next/ = retired-next/.
  const fs = require('fs'), os = require('os');
  const ROOT = path.resolve(__dirname, '..');
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'bella-site-'));
  const GAME = ['index.html', 'style.css', 'manifest.webmanifest', 'js', 'assets/icons', 'assets/fonts'];
  const OLD_SW = `'use strict';
var VERSION = 12;
var PREVIEW = self.registration.scope.indexOf('/next/') !== -1;
var PREFIX = PREVIEW ? 'bella-next-' : 'bella-v';
var CACHE = PREFIX + VERSION;
var FILES = __FILES__;
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) {
      return k !== CACHE && k.indexOf(PREFIX) === 0 && (PREVIEW || k.indexOf('bella-next-') !== 0);
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (!PREVIEW && new URL(e.request.url).pathname.indexOf('/next/') !== -1) return;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(e.request, { ignoreSearch: true }); })
    .then(function (hit) { return hit || fetch(e.request); }));
});
`;
  const files = JSON.stringify(eval(/var FILES = (\[[^\]]*\])/.exec(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'))[1]));
  const oldSw = OLD_SW.replace('__FILES__', files);
  for (const f of GAME) {
    fs.cpSync(path.join(ROOT, f), path.join(site, f), { recursive: true });
    fs.cpSync(path.join(ROOT, f), path.join(site, 'next', f), { recursive: true });
  }
  fs.writeFileSync(path.join(site, 'sw.js'), oldSw);
  fs.writeFileSync(path.join(site, 'next', 'sw.js'), oldSw);
  const n = /VERSION = (\d+)/.exec(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'))[1];
  const srv = await startServer(site);
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console.' + m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const ready = () => ev(page, () => navigator.serviceWorker.ready.then(() => true));
  try {
    // The old phone: live game, old caches, best score, then the old preview.
    await page.goto(srv.url, { waitUntil: 'load' });
    await ready();
    await ev(page, () => caches.open('bella-v4').then(() => localStorage.setItem('bella.best', '77')));
    await page.goto(srv.url + 'next/', { waitUntil: 'load' });
    await ready();
    const before = await ev(page, () => caches.keys());
    assert.ok(before.includes('bella-v12') && before.includes('bella-next-12'), 'old caches: ' + before);

    // Swap in the new site.
    fs.cpSync(path.join(ROOT, 'sw.js'), path.join(site, 'sw.js'));
    fs.rmSync(path.join(site, 'next'), { recursive: true, force: true });
    fs.cpSync(path.join(ROOT, 'retired-next'), path.join(site, 'next'), { recursive: true });

    // The old preview URL ends on the main game.
    await page.goto(srv.url + 'next/', { waitUntil: 'load' });
    await page.waitForFunction(() => location.pathname.indexOf('/next/') === -1, { timeout: 10000 });
    await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 10000 });
    assert.strictEqual(new URL(page.url()).pathname, '/', 'ended at ' + page.url());
    assert.strictEqual(await ev(page, () => typeof window.Core), 'object');

    // The /next/ worker goes away; the preview caches too.
    await waitFor(page, () => navigator.serviceWorker.getRegistrations().then((r) => !r.some((x) => x.scope.indexOf('/next/') !== -1)), 10000);
    // The root worker upgrades to the new cache, older ones are deleted.
    await ready();
    await waitFor(page, (n) => caches.keys().then((k) => k.length === 1 && k[0] === 'bella-v' + n), 10000, n);
    const keys = await ev(page, () => caches.keys());
    assert.deepStrictEqual(keys, ['bella-v' + n], 'caches: ' + keys);
    assert.strictEqual(await ev(page, () => localStorage.getItem('bella.best')), '77');
    assert.strictEqual(await ev(page, () => window.Core.stars()), 77);

    // Offline the root still loads.
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => navigator.serviceWorker.controller, { timeout: 5000 });
    await page.setOfflineMode(true);
    await page.goto(srv.url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 5000 });
    assert.strictEqual(await ev(page, () => localStorage.getItem('bella.best')), '77');
    assert.deepStrictEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []);
  } finally {
    await ctx.close(); await srv.close();
    fs.rmSync(site, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- the painted wall
// Fairy town step 7: the paint scene, its picture model and the street's wall.

const { playPaint } = require('./helpers');
const pst = (page) => ev(page, () => {
  const s = window.__bella.paint.st;
  return {
    mode: s.mode, pic: s.pic, tool: s.tool, colors: Object.assign({}, s.colors), filled: s.filled, total: s.total,
    paid: s.paid, finished: s.finished, composes: s.composes, enters: s.enters, hint: s.hint
  };
});
const pRegions = (page) => ev(page, () => window.__bella.paint.regions());
const pButtons = (page) => ev(page, () => window.__bella.paint.buttons());
async function tapPot(page, id) {
  const b = (await pButtons(page)).find((q) => q.id === id);
  assert.ok(b, 'button ' + id + ' is shown');
  await page.mouse.click(b.x, b.y);
}
async function tapRegion(page, id) {
  const r = (await pRegions(page)).find((q) => q.id === id);
  assert.ok(r, 'region ' + id);
  await page.mouse.click(r.x, r.y);
}
// a synthetic pointer event on the canvas (for a second finger, or many fast ones)
const ptr = (page, type, x, y, id) => ev(page, (type, x, y, id) => {
  document.getElementById('game').dispatchEvent(new PointerEvent(type, {
    pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: false
  }));
}, type, x, y, id);
const wallPlace = (page) => ev(page, () => window.__bella.street.places().find((p) => p.kind === 'wall'));
const savedPaintings = (page) => ev(page, () => JSON.parse(localStorage.getItem('bella.paintings')));
const onScreen = (b, w, h) => b.x - b.r >= -0.5 && b.x + b.r <= w + 0.5 && b.y - b.r >= -0.5 && b.y + b.r <= h + 0.5;

each('the painted wall opens from the street', async ({ page }, s) => {
  await playPaint(page);
  assert.strictEqual(await scene(page), 'paint');
  const vis = await ev(page, () => { const s = getComputedStyle(document.getElementById('home')); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; });
  assert.strictEqual(vis, true, '#home visible');
  const fr = await ev(page, () => window.__bella.paint.frames()), M = Math.min(s.w, s.h);
  assert.strictEqual(fr.length, 6);
  assert.deepStrictEqual(fr.map((f) => f.pic), ['moon', 'mushroom', 'balloon', 'house', 'fox', 'pagi']);
  for (const f of fr) {
    assert.ok(f.r >= 0.13 * M - 0.01, f.pic + ' frame is big enough: r ' + f.r);
    assert.ok(onScreen(f, s.w, s.h), f.pic + ' frame on screen: ' + JSON.stringify(f));
  }
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  const st = await streetSt(page), p = await wallPlace(page);
  assert.ok(Math.abs(st.x - p.x) < 0.05 * st.ww, 'x ' + st.x + ' wall ' + p.x);
});

each('a tap on a frame opens the picture, back returns', async ({ page }, s) => {
  await playPaint(page);
  const f = (await ev(page, () => window.__bella.paint.frames()))[0];
  await page.mouse.click(f.x, f.y);
  await waitFor(page, () => window.__bella.paint.st.mode === 'paint', 3000);
  assert.strictEqual((await pst(page)).pic, f.pic);
  const r = await ev(page, () => window.__bella.paint.picRect()), M = Math.min(s.w, s.h);
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.s <= s.w && r.y + r.s <= s.h, 'picture on screen: ' + JSON.stringify(r));
  const bs = await pButtons(page);
  const grid = bs.filter((b) => b.id !== 'clean'), clean = bs.find((b) => b.id === 'clean');
  assert.strictEqual(grid.length, 12);
  assert.ok(clean, 'the clean button is shown');
  const html = await ev(page, () => ['home', 'mute'].map((id) => { const q = document.getElementById(id).getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom }; }));
  for (const b of bs) {
    assert.ok(b.r >= 0.06 * M - 0.01, b.id + ' is big enough: r ' + b.r);
    assert.ok(onScreen(b, s.w, s.h), b.id + ' on screen: ' + JSON.stringify(b));
    assert.ok(!(b.x + b.r > r.x && b.x - b.r < r.x + r.s && b.y + b.r > r.y && b.y - b.r < r.y + r.s), b.id + ' clear of the picture');
    for (const q of html) assert.ok(b.x + b.r < q.l || b.x - b.r > q.r || b.y + b.r < q.t || b.y - b.r > q.b, b.id + ' clear of the page buttons');
    for (const o of bs) if (o !== b) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) >= o.r + b.r - 1, b.id + ' and ' + o.id + ' overlap');
  }
  await tapPot(page, 'back');
  assert.strictEqual((await pst(page)).mode, 'pick');
});

each('a pot and a tap color a part', async ({ page }) => {
  await playPaint(page, 'house');
  const rg = (await pRegions(page))[2], s0 = await starTotal(page);
  await tapPot(page, 'color:river');
  assert.strictEqual((await pst(page)).tool, 'color:river');
  const c0 = (await pst(page)).composes;
  await tapRegion(page, rg.id);
  let p = await pst(page);
  assert.strictEqual((await pRegions(page)).find((q) => q.id === rg.id).color, 'river');
  assert.strictEqual(p.composes, c0 + 1);
  assert.strictEqual(p.filled, 1);
  assert.strictEqual(await starTotal(page), s0);
  await tapRegion(page, rg.id);
  p = await pst(page);
  assert.strictEqual(p.composes, c0 + 1, 'the same color again changes nothing');
});

each('any color goes anywhere', async ({ page }) => {
  await playPaint(page, 'fox');
  const ids = await ev(page, () => window.Mural.COLORS.map((c) => c.id));
  assert.strictEqual(ids.length, 9);
  const rg = (await pRegions(page))[5];
  for (const c of ids) {
    await tapPot(page, 'color:' + c);
    await tapRegion(page, rg.id);
    assert.strictEqual((await pRegions(page)).find((q) => q.id === rg.id).color, c);
  }
});

each('the rainbow pot steps through its colors', async ({ page }) => {
  await playPaint(page, 'mushroom');
  const rainbow = await ev(page, () => window.Mural.RAINBOW);
  await tapPot(page, 'rainbow');
  const rs = (await pRegions(page)).slice(0, 3);
  for (const r of rs) await page.mouse.click(r.x, r.y);
  const got = (await pRegions(page)).slice(0, 3).map((q) => q.color);
  assert.strictEqual(new Set(got).size, 3, 'three different colors: ' + got);
  got.forEach((c) => assert.ok(rainbow.includes(c), c + ' is a rainbow color'));
});

each('holding the clean button wipes the picture', async ({ page }) => {
  await playPaint(page, 'balloon');
  const rs = await pRegions(page), s0 = await starTotal(page);
  for (const r of rs.slice(0, 3)) await page.mouse.click(r.x, r.y);
  const before = (await pst(page)).colors;
  assert.strictEqual(Object.keys(before).length, 3);
  const c = (await pButtons(page)).find((b) => b.id === 'clean');
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await hold(page, 500);
  await page.mouse.up();
  await hold(page, 100);
  assert.deepStrictEqual((await pst(page)).colors, before, 'a short press does nothing');
  await page.mouse.down();
  await hold(page, 1200);
  await page.mouse.up();
  (await pRegions(page)).forEach((q) => assert.strictEqual(q.color, null, q.id + ' wiped'));
  assert.strictEqual((await pst(page)).filled, 0);
  assert.deepStrictEqual((await savedPaintings(page)).balloon, {});
  assert.strictEqual(await starTotal(page), s0);
});

each('the sponge cleans a part', async ({ page }) => {
  await playPaint(page, 'pagi');
  const rs = await pRegions(page), s0 = await starTotal(page);
  await tapPot(page, 'color:plum');
  await page.mouse.click(rs[0].x, rs[0].y);
  await page.mouse.click(rs[1].x, rs[1].y);
  const f0 = (await pst(page)).filled;
  await tapPot(page, 'sponge');
  await page.mouse.click(rs[1].x, rs[1].y);
  assert.strictEqual((await pRegions(page))[1].color, null);
  assert.strictEqual((await pRegions(page))[0].color, 'plum');
  assert.strictEqual((await pst(page)).filled, f0 - 1);
  assert.strictEqual(await starTotal(page), s0);
});

each('a drag paints the parts it crosses', async ({ page }) => {
  await playPaint(page, 'moon');
  const rs = await pRegions(page), c0 = (await pst(page)).composes;
  const [a, b, c] = [rs[2], rs[5], rs[7]];
  await tapPot(page, 'color:orange');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y);
  await page.mouse.move(c.x, c.y);
  await page.mouse.up();
  const now = await pRegions(page);
  for (const r of [a, b, c]) assert.strictEqual(now.find((q) => q.id === r.id).color, 'orange', r.id);
  assert.strictEqual((await pst(page)).composes, c0 + 3);
});

each('a second finger does nothing', async ({ page }) => {
  await playPaint(page, 'house');
  const rs = await pRegions(page);
  await ptr(page, 'pointerdown', rs[3].x, rs[3].y, 11);
  await ptr(page, 'pointerdown', rs[6].x, rs[6].y, 12);
  await ptr(page, 'pointermove', rs[8].x, rs[8].y, 12);
  await ptr(page, 'pointerup', rs[8].x, rs[8].y, 12);
  await ptr(page, 'pointerup', rs[3].x, rs[3].y, 11);
  const now = await pRegions(page);
  assert.strictEqual(now[3].color, 'mushroom');
  assert.strictEqual(now[6].color, null);
  assert.strictEqual(now[8].color, null);
});

test('a full picture gives three stars once', () => single(async ({ page }) => {
  await playPaint(page, 'moon');
  const s0 = await starTotal(page), rs = await pRegions(page);
  for (const r of rs) await page.mouse.click(r.x, r.y);
  let p = await pst(page);
  assert.strictEqual(p.mode, 'done');
  assert.strictEqual(p.filled, p.total);
  assert.strictEqual(p.finished, 1);
  assert.strictEqual(await starTotal(page), s0 + 3);
  await waitFor(page, () => window.__bella.paint.st.mode === 'paint', 4000);
  await tapPot(page, 'color:river');
  await page.mouse.click(rs[0].x, rs[0].y);
  await tapPot(page, 'sponge');
  await page.mouse.click(rs[1].x, rs[1].y);
  await tapPot(page, 'color:leaf');
  await page.mouse.click(rs[1].x, rs[1].y);
  p = await pst(page);
  assert.strictEqual(p.filled, p.total);
  assert.strictEqual(p.mode, 'paint');
  assert.strictEqual(await starTotal(page), s0 + 3, 'no more stars in this opening');
  assert.strictEqual((await ev(page, () => window.__bella.paint.frames())).length, 6);
}));

each('the pictures are saved and come back', async ({ page }) => {
  await playPaint(page, 'fox');
  const rs = await pRegions(page);
  await tapPot(page, 'color:river');
  await page.mouse.click(rs[1].x, rs[1].y);
  await tapPot(page, 'color:wood');
  await page.mouse.click(rs[4].x, rs[4].y);
  const want = { [rs[1].id]: 'river', [rs[4].id]: 'wood' };
  await ev(page, () => window.__bella.goHome());
  await waitFor(page, () => window.__bella.scene() === 'street');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  await playPaint(page, 'fox');
  assert.deepStrictEqual((await pst(page)).colors, want);
  const now = await pRegions(page);
  assert.strictEqual(now[1].color, 'river');
  assert.strictEqual(now[4].color, 'wood');
  assert.deepStrictEqual((await ev(page, () => window.__bella.paint.saved())).fox, want);
});

test('every part can be hit', () => single(async ({ page }) => {
  const bad = await ev(page, () => {
    const M = window.Mural, out = [];
    if (M.PICS.join() !== 'moon,mushroom,balloon,house,fox,pagi') out.push('PICS ' + M.PICS);
    for (const pic of M.PICS) {
      const rs = M.regions(pic), ids = rs.map((r) => r.id);
      if (rs.length < 6 || rs.length > 12) out.push(pic + ': ' + rs.length + ' regions');
      if (new Set(ids).size !== ids.length) out.push(pic + ': ids not unique');
      for (const r of rs) {
        if (!(r.path instanceof Path2D)) out.push(pic + '.' + r.id + ': no Path2D');
        const [x, y] = r.at;
        if (M.hit(pic, x, y, false) !== r.id) out.push(pic + '.' + r.id + ' at ' + r.at + ' hits ' + M.hit(pic, x, y, false));
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4, px = x + Math.cos(a) * 35, py = y + Math.sin(a) * 35;
          const h = M.hit(pic, px, py, false);
          if (h !== r.id) out.push(pic + '.' + r.id + ' ring ' + k + ' hits ' + h);
        }
        const b = r.box;
        if (!(x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)) out.push(pic + '.' + r.id + ': at outside its box');
      }
    }
    return out;
  });
  assert.deepStrictEqual(bad, []);
}));

// Review focus 1: rapid taps and drags on parts and pots.
test('rapid taps and drags paint once each', () => single(async ({ page }) => {
  await playPaint(page, 'mushroom');
  const s0 = await starTotal(page);
  const res = await ev(page, () => new Promise((done) => {
    const P = window.__bella.paint, cv = document.getElementById('game');
    const rs = P.regions(), bs = P.buttons(), st = P.st;
    const btn = (id) => bs.find((b) => b.id === id);
    const pots = ['color:roof', 'color:leaf', 'sponge', 'color:river', 'color:plum', 'color:moon', 'sponge', 'color:wood'];
    const evs = [];
    pots.forEach((pot, i) => {
      const b = btn(pot), a = rs[(i * 3) % rs.length], c = rs[(i * 3 + 4) % rs.length];
      evs.push(['pointerdown', b.x, b.y, { pot }], ['pointerup', b.x, b.y]);
      evs.push(['pointerdown', a.x, a.y, { region: a.id }], ['pointermove', c.x, c.y, { region: c.id }], ['pointerup', c.x, c.y]);
    });
    // the model: what each part should end up with, and how many changes
    let tool = 'color:mushroom', last = null, changes = 0;
    const want = Object.assign({}, st.colors);
    const touch = (id) => {
      const v = tool === 'sponge' ? undefined : tool.slice(6);
      if (want[id] !== v) { changes++; if (v) want[id] = v; else delete want[id]; }
    };
    const c0 = st.composes;
    let i = 0;
    const id = setInterval(() => {
      const e = evs[i++];
      if (e[3] && e[3].pot) tool = e[3].pot;
      if (e[3] && e[3].region && e[3].region !== last) { touch(e[3].region); last = e[3].region; }
      if (e[0] === 'pointerup') last = null;
      cv.dispatchEvent(new PointerEvent(e[0], { pointerId: 21, clientX: e[1], clientY: e[2], bubbles: true, cancelable: true, pointerType: 'touch' }));
      if (i >= evs.length) {
        clearInterval(id);
        done({ n: evs.length, want, changes, composes: st.composes - c0, colors: Object.assign({}, st.colors) });
      }
    }, 1000 / evs.length);
  }));
  assert.strictEqual(res.n, 40);
  assert.deepStrictEqual(res.colors, res.want, 'each part has the color of its last touch');
  assert.ok(res.composes <= res.changes, 'composes ' + res.composes + ' <= changes ' + res.changes);
  assert.strictEqual(await starTotal(page), s0 + ((await pst(page)).paid ? 3 : 0));
  // finish the picture
  await tapPot(page, 'color:leaf');
  for (const r of await pRegions(page)) if (!r.color) await page.mouse.click(r.x, r.y);
  const p = await pst(page);
  assert.strictEqual(p.filled, p.total);
  assert.strictEqual(await starTotal(page), s0 + 3, 'three stars, once');
}));

// Review focus 2: taps on lines, between parts and just outside the picture.
test('a tap on a line colors the nearest part', () => single(async ({ page }) => {
  await playPaint(page, 'house');
  const spot = await ev(page, () => {
    const M = window.Mural, pic = 'house', rs = M.regions(pic), cands = [];
    for (let i = 0; i < rs.length; i++) {
      for (let j = i + 1; j < rs.length; j++) cands.push([(rs[i].at[0] + rs[j].at[0]) / 2, (rs[i].at[1] + rs[j].at[1]) / 2]);
    }
    rs.forEach((r) => {
      const b = r.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      cands.push([b.x - 8, cy], [b.x + b.w + 8, cy], [cx, b.y - 8], [cx, b.y + b.h + 8]);
    });
    const line = cands.find((c) => c[0] > 0 && c[0] < 1000 && c[1] > 0 && c[1] < 1000 && M.hit(pic, c[0], c[1], false) === null && M.hit(pic, c[0], c[1], true));
    const free = [[5, 5], [995, 5], [5, 995], [995, 995], [-40, -40], [1040, -40], [-40, 1040], [1040, 1040]]
      .find((c) => M.hit(pic, c[0], c[1], true) === null);
    return { line, want: line && M.hit(pic, line[0], line[1], true), free };
  });
  assert.ok(spot.line, 'a point between parts');
  assert.ok(spot.free, 'a corner clear of every part');
  const r = await ev(page, () => window.__bella.paint.picRect());
  const scr = (q) => [r.x + q[0] * r.s / 1000, r.y + q[1] * r.s / 1000];
  const p0 = await pst(page);
  const [lx, ly] = scr(spot.line);
  assert.strictEqual(await ev(page, (x, y) => window.__bella.paint.hit(x, y), lx, ly), spot.want);
  await page.mouse.click(lx, ly);
  const p1 = await pst(page);
  assert.deepStrictEqual(Object.keys(p1.colors), [spot.want], 'exactly the nearest part: ' + JSON.stringify(p1.colors));
  assert.strictEqual(p1.composes, p0.composes + 1);
  const [fx, fy] = scr(spot.free);
  await page.mouse.click(fx, fy);
  const p2 = await pst(page);
  assert.deepStrictEqual(p2.colors, p1.colors, 'far from every part nothing changes');
  assert.strictEqual(p2.composes, p1.composes);
}));

// Review focus 3: resize or rotation mid-picture.
test('resize keeps the colors', () => single(async ({ page }) => {
  await playPaint(page, 'pagi');
  let rs = await pRegions(page);
  await tapPot(page, 'color:roof');
  for (const r of rs.slice(0, 3)) await page.mouse.click(r.x, r.y);
  const before = (await pst(page)).colors;
  let n = 3;
  for (const vp of [LANDSCAPE, PORTRAIT]) {
    await page.setViewport(vp);
    await hold(page, 500);                  // the resize debounce
    assert.deepStrictEqual((await pst(page)).colors, Object.assign({}, before, ...rs.slice(3, n).map((q) => ({ [q.id]: 'roof' }))));
    const pr = await ev(page, () => window.__bella.paint.picRect());
    assert.ok(pr.x >= 0 && pr.y >= 0 && pr.x + pr.s <= vp.width && pr.y + pr.s <= vp.height, 'picture on screen: ' + JSON.stringify(pr));
    for (const b of await pButtons(page)) assert.ok(onScreen(b, vp.width, vp.height), b.id + ' on screen ' + JSON.stringify(b));
    rs = await pRegions(page);
    const q = rs[n];
    assert.strictEqual(await ev(page, (x, y) => window.__bella.paint.hit(x, y), q.x, q.y), q.id);
    await page.mouse.click(q.x, q.y);
    assert.strictEqual((await pRegions(page))[n].color, 'roof', q.id + ' painted after the resize');
    n++;
  }
}));

// Review focus 4: corrupt or old saved data.
test('corrupt saved paintings are ignored', () => single(async ({ page }) => {
  const BAD = ['x{', '{"moon":5}', '{"zzz":{"a":"roof"}}', '[1,2]', 'null', '"moon"',
    '{"moon":{"nope":"roof","crescent":"blue","ladder":7}}', 'a'.repeat(1 << 20)];
  for (const v of BAD) {
    await ev(page, (v) => localStorage.setItem('bella.paintings', v), v);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
    await playPaint(page);
    const saved = await ev(page, () => window.__bella.paint.saved());
    for (const pic of Object.keys(saved)) assert.deepStrictEqual(saved[pic], {}, v.slice(0, 40) + ': ' + pic);
    (await ev(page, () => window.__bella.paint.frames())).forEach((f) => assert.strictEqual(f.full, false));
  }
  // a valid part survives among bad ones
  await ev(page, () => localStorage.setItem('bella.paintings', JSON.stringify({
    house: { wall: 'river', nope: 'river', roof: 'blue', door: 5 }, unknown: { a: 'b' }, fox: 'x'
  })));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  await playPaint(page, 'house');
  assert.deepStrictEqual((await ev(page, () => window.__bella.paint.saved())).house, { wall: 'river' });
  assert.deepStrictEqual((await pst(page)).colors, { wall: 'river' });
  const rs = await pRegions(page), door = rs.find((q) => q.id === 'door');
  await page.mouse.click(door.x, door.y);
  const after = await savedPaintings(page);
  assert.deepStrictEqual(after.house, { wall: 'river', door: 'mushroom' });
  assert.ok(!('unknown' in after), 'unknown pictures are dropped');
}));

test('every game script is cached by the service worker', () => {
  const fs = require('fs'), root = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.includes('js/art-mural.js') && scripts.includes('js/scenes/paint.js'));
  assert.ok(scripts.indexOf('js/art-mural.js') === scripts.indexOf('js/art-house.js') + 1, 'art-mural.js after art-house.js');
  assert.ok(scripts.indexOf('js/scenes/paint.js') === scripts.indexOf('js/scenes/house.js') + 1, 'paint.js after house.js');
  for (const s of scripts) assert.ok(sw.includes("'" + s + "'"), s + ' is in FILES');
});

// ---------------------------------------------------------------- owner tweaks (2026-12-06)
// A quick tap jumps on the street, the house sign, shuffled furniture, quicker hiding,
// the full-screen button.

// A free point in the sky (no place, no backdrop cloud) for a quick tap.
const freeSkyPoint = (page) => ev(page, () => {
  const b = window.__bella.street, W = innerWidth, H = innerHeight;
  const cs = window.Backdrop.cloudsOnScreen(b.st.camX * 0.25), ps = b.places();
  for (const fy of [0.3, 0.2, 0.35, 0.25])
    for (const fx of [0.5, 0.6, 0.4, 0.7, 0.3, 0.8]) {
      const x = fx * W, y = fy * H;
      if (cs.some((c) => Math.hypot(x - c.x, y - c.y) <= c.r * 1.3)) continue;
      if (ps.some((p) => Math.hypot(x - p.sx, y - p.sy) <= p.r * 1.3)) continue;
      return { x, y };
    }
  return null;
});
// Bella's screen y over `ms` ms, one sample per frame (start it before the tap).
const sampleHeroY = (page, ms) => ev(page, (ms) => new Promise((done) => {
  const ys = [], t0 = performance.now();
  (function tick() {
    ys.push(window.__bella.street.hero().y);
    if (performance.now() - t0 < ms) requestAnimationFrame(tick); else done(ys);
  })();
}), ms);

each('a quick tap makes Bella jump', async ({ page }) => {
  await toStreet(page);
  await camSettled(page);
  const pt = await freeSkyPoint(page);
  assert.ok(pt, 'a free point in the sky');
  const j0 = await ev(page, () => window.__bella.street.st.jumps);
  const y0 = await ev(page, () => window.__bella.street.hero().y);
  const ys = sampleHeroY(page, 1100);
  await hold(page, 50);
  await page.mouse.click(pt.x, pt.y);
  const s = await ys;
  assert.strictEqual(await ev(page, () => window.__bella.street.st.jumps), j0 + 1, 'one jump');
  const top = Math.min(...s), h = await ev(page, () => window.__bella.street.hero().h);
  assert.ok(top < y0 - 0.2 * h, 'went up: ' + y0 + ' -> ' + top);
  assert.ok(Math.abs(s[s.length - 1] - y0) < 1, 'came back down: ' + s[s.length - 1] + ' vs ' + y0);
  assert.strictEqual(await ev(page, () => window.__bella.street.st.jumpT), 0, 'on the ground');
});

each('jump while walking', async ({ page }, s) => {
  await toStreet(page);
  await ev(page, () => { const b = window.__bella.street; b.st.x = b.worldW() * 0.3; });
  await camSettled(page);
  // synthetic pointers: CDP touch events don't lift one finger of two
  const ptr = (type, id, x, y) => ev(page, (type, id, x, y) => {
    document.getElementById('game').dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 61 }));
  }, type, id, x, y);
  const a = { x: 0.9 * s.w, y: 0.4 * s.h };
  await ptr('pointerdown', 61, a.x, a.y);   // finger 1 holds the right half
  await hold(page, 300);
  const j0 = await ev(page, () => window.__bella.street.st.jumps);
  const x0 = (await streetSt(page)).x;
  const pt = await freeSkyPoint(page);
  await ptr('pointerdown', 62, pt.x, pt.y); // finger 2 taps quickly
  await hold(page, 60);
  await ptr('pointerup', 62, pt.x, pt.y);
  await hold(page, 50);
  assert.strictEqual(await ev(page, () => window.__bella.street.st.jumps), j0 + 1, 'one jump');
  assert.ok(await ev(page, () => window.__bella.street.st.jumpT) > 0, 'in the air');
  await hold(page, 400);
  const r = await streetSt(page);
  assert.ok(r.x > x0, 'still walks right: ' + x0 + ' -> ' + r.x);
  assert.strictEqual(r.walking, true, 'walking');
  assert.strictEqual(r.dir, 1, 'still facing right');
  await ptr('pointerup', 61, a.x, a.y);
  await hold(page, 300);
  assert.strictEqual((await streetSt(page)).walking, false, 'stops on release');
  assert.strictEqual(await ev(page, () => window.__bella.street.st.jumps), j0 + 1, 'the long hold did not jump');
});

each('a tap on a place still walks there, no jump', async ({ page }) => {
  await toStreet(page);
  const g = await gateOnScreen(page);
  const j0 = await ev(page, () => window.__bella.street.st.jumps);
  await page.mouse.click(g.sx, g.sy);
  await hold(page, 50);
  const r = await ev(page, () => ({ target: window.__bella.street.st.target, jumps: window.__bella.street.st.jumps, scene: window.__bella.scene() }));
  assert.ok(r.target === 'gate' || r.scene !== 'street', 'walks to the gate: ' + JSON.stringify(r));
  assert.strictEqual(r.jumps, j0, 'no jump');
});

each('a long press does not jump', async ({ page }) => {
  await toStreet(page);
  await camSettled(page);
  const pt = await freeSkyPoint(page);
  const j0 = await ev(page, () => window.__bella.street.st.jumps);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await hold(page, 500);
  await page.mouse.up();
  await hold(page, 50);
  assert.strictEqual(await ev(page, () => window.__bella.street.st.jumps), j0, 'no jump');
});

// Christmas: only in December (window.__bellaMonth is the tests' month). The house
// gets the tree and the fireplace and asks for the 'xmas' music; hide and seek goes on.
for (const s of SIZES) {
  test('Christmas shows only in December [' + s.name + ']', async () => {
    for (const month of [11, 5]) {
      const dec = month === 11;
      const g = await openGame(browser, { w: s.w, h: s.h, url: server.url, init: 'window.__bellaMonth = ' + month + ';' });
      try {
        const page = g.page;
        assert.strictEqual(await ev(page, () => window.Core.xmas()), dec, 'Core.xmas() in month ' + month);
        await playHouse(page);
        assert.strictEqual(await ev(page, () => window.__bella.house.music()), dec ? 'xmas' : 'house');
        const x = await ev(page, () => window.__bella.house.xmas());
        if (!dec) assert.strictEqual(x, null, 'no Christmas in June');
        else {
          // the tree and the fireplace: on screen, below every hiding place, clear of the buttons
          const spots = await spotsOf(page), b = x.box;
          assert.ok(b.x >= 0 && b.x + b.w <= s.w && b.y + b.h <= s.h, 'decor on screen ' + JSON.stringify(b));
          for (const sp of spots) assert.ok(b.y >= sp.y + sp.r - 1, 'decor below spot ' + sp.kind + ': ' + b.y + ' < ' + (sp.y + sp.r));
          assert.ok(b.y > 100, 'decor clear of the top buttons');
          assert.ok(x.lights >= 6 && x.fire.w > 10 && x.fire.h > 10, 'fire and lights ' + JSON.stringify(x));
          assert.ok(x.fire.x >= b.x && x.fire.x + x.fire.w <= b.x + b.w && x.fire.y >= b.y, 'the fire is in the box');
        }
        // hide and seek still works: every place can be tapped, a friend is found, one star
        await ev(page, () => { window.__bella.house.st.wait = 1e9; });
        const stars0 = await starTotal(page);
        const empty = (await spotsOf(page)).find((q) => !q.friend);
        await page.mouse.click(empty.x, empty.y);
        await waitFor(page, (id) => window.__bella.house.spots()[id].wig > 0, 2000, empty.id);
        await findOne(page);
        await findOne(page);
        assert.strictEqual(await starTotal(page), stars0 + 2);
        await frames(page, 30);               // the fire and the lights run
        // back on the street (its December look) and home again: nothing breaks
        await ev(page, () => window.__bella.goHome());
        await waitFor(page, () => window.__bella.scene() === 'street');
        await hold(page, 600);
        assert.deepStrictEqual(g.errors, [], 'month ' + month);
      } finally { await g.ctx.close(); }
    }
  });
}

test('the house sign is there', () => single(async ({ page }) => {
  await toStreet(page);
  const ps = await ev(page, () => window.__bella.street.places());
  const house = ps.find((p) => p.kind === 'house');
  assert.strictEqual(house.sign, 'hide');
  assert.deepStrictEqual(ps.filter((p) => p.sign).map((p) => p.kind + ':' + p.sign).sort(),
    ['bakery:cake', 'gate:star', 'house:hide', 'pond:octopus', 'wall:brush']);
}));

test('furniture is shuffled each visit and round', () => single(async ({ page }) => {
  const layout = () => ev(page, () => window.__bella.house.layout().join(','));
  await playHouse(page);
  const seen = [await layout()];
  const kinds = (await layout()).split(',');
  assert.strictEqual(kinds.length, 8);
  assert.strictEqual(new Set(kinds).size, 8, 'every piece once: ' + kinds);
  for (let i = 0; i < 4; i++) {
    await ev(page, () => window.__bella.goHome());
    await waitFor(page, () => window.__bella.scene() === 'street');
    await hold(page, 600);
    await ev(page, () => window.__bella.street.enter('house'));
    await waitFor(page, () => window.__bella.scene() === 'house' && window.__bella.house.st.mode === 'seek', 10000);
    seen.push(await layout());
  }
  assert.ok(new Set(seen).size >= 2, 'at least two orders in 5 visits: ' + seen.join(' | '));
  // a new round after the party shuffles again
  await ev(page, () => { window.__bella.house.st.wait = 1e9; });
  const before = await layout(), r0 = (await hs(page)).round;
  for (let i = 0; i < 5; i++) await findOne(page);
  assert.strictEqual((await hs(page)).mode, 'party');
  await waitFor(page, (r) => window.__bella.house.st.mode === 'seek' && window.__bella.house.st.round === r, 6000, r0 + 1);
  assert.notStrictEqual(await layout(), before, 'the furniture moved');
  const spots = await spotsOf(page), M = Math.min(390, 844);
  assert.strictEqual(spots.filter((q) => q.friend).length, 5, 'all five hide again');
  for (const q of spots) {
    assert.ok(q.x - q.r >= 0 && q.x + q.r <= 390 && q.y - q.r >= 0 && q.y + q.r <= 844, 'spot on screen: ' + JSON.stringify(q));
    assert.ok(2 * q.r >= 0.14 * M - 0.01, 'spot big enough');
  }
  await findOne(page);                      // a tap still finds in the new layout
}));

each('friends hide quicker', async ({ page }) => {
  // the longest hide phase, in game time (st.mt), from the scene's enter
  const hideT = ev(page, () => new Promise((done) => {
    let max = 0, seen = false, n = 0;
    (function tick() {
      const b = window.__bella, st = b.house && b.house.st;
      if (b.scene() === 'house' && st.mode === 'hide') { seen = true; max = Math.max(max, st.mt); }
      else if (seen && st.mode === 'seek') return done(max);
      if (++n > 1500) return done(-1);
      requestAnimationFrame(tick);
    })();
  }));
  await playHouse(page);
  const t = await hideT;
  assert.ok(t > 0, 'the hide phase was seen');
  assert.ok(t <= 0.8, 'hide phase ' + t.toFixed(3) + ' s <= 0.8 s');
  // a scurry finishes within 0.7 s (game time)
  const sp = await hiderSpot(page);
  const run = ev(page, () => new Promise((done) => {
    const st = window.__bella.house.st;
    let t0 = -1, n = 0;
    (function tick() {
      if (t0 < 0 && st.scurrying === 1) t0 = st.mt;
      else if (t0 >= 0 && st.scurrying === 0) return done(st.mt - t0);
      if (++n > 600) return done(-1);
      requestAnimationFrame(tick);
    })();
  }));
  await ev(page, (id) => { const h = window.__bella.house; h.peek(id); h.st.wait = 0.3; }, sp.id);
  const r = await run;
  assert.ok(r > 0, 'the scurry was seen');
  assert.ok(r <= 0.7, 'scurry ' + r.toFixed(3) + ' s <= 0.7 s');
});

// The Fullscreen API stubbed: requestFullscreen counts its calls, and the test sets
// the full-screen element and sends 'fullscreenchange' itself.
function stubFullscreen() {
  window.__fs = { calls: 0, el: null };
  Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => true });
  Object.defineProperty(Document.prototype, 'fullscreenElement', { configurable: true, get: () => window.__fs.el });
  Element.prototype.requestFullscreen = function () { window.__fs.calls++; return Promise.resolve(); };
}
const fsVisible = (page) => ev(page, () => {
  const b = document.getElementById('fullscreen');
  if (!b) return false;
  const s = getComputedStyle(b), r = b.getBoundingClientRect();
  return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && r.width >= 44 && r.height >= 44;
});
const overlaps = (page, a, b) => ev(page, (a, b) => {
  const p = document.getElementById(a).getBoundingClientRect(), q = document.getElementById(b).getBoundingClientRect();
  return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
}, a, b);

for (const s of SIZES) {
  test('the full-screen button shows and enters full screen [' + s.name + ']', async () => {
    const g = await openGame(browser, { w: s.w, h: s.h, url: server.url, init: stubFullscreen });
    const { page } = g;
    try {
      assert.strictEqual(await ev(page, () => document.getElementById('fullscreen').getAttribute('aria-label')), 'Schermo intero');
      assert.strictEqual(await fsVisible(page), true, 'visible on the start page');
      assert.strictEqual(await overlaps(page, 'fullscreen', 'mute'), false, 'clear of #mute');
      await page.click('#fullscreen');
      await hold(page, 500);
      assert.strictEqual(await ev(page, () => window.__fs.calls), 1, 'requestFullscreen called');
      assert.strictEqual(await scene(page), 'title', 'still on the start page');
      await tapPlay(page);                  // play asks for full screen too
      await waitFor(page, () => window.__bella.scene() === 'street');
      await hold(page, 600);
      const c0 = await ev(page, () => window.__fs.calls);
      assert.strictEqual(await fsVisible(page), true, 'visible on the street');
      assert.strictEqual(await overlaps(page, 'fullscreen', 'home'), false, 'clear of #home');
      assert.strictEqual(await overlaps(page, 'fullscreen', 'mute'), false, 'clear of #mute');
      await page.click('#fullscreen');
      await hold(page, 500);
      assert.strictEqual(await ev(page, () => window.__fs.calls), c0 + 1, 'requestFullscreen called again');
      assert.strictEqual(await scene(page), 'street', 'still on the street');
      await ev(page, () => { window.__fs.el = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); });
      await hold(page, 100);
      assert.strictEqual(await fsVisible(page), false, 'hidden in full screen');
      assert.strictEqual(await scene(page), 'street', 'entering full screen keeps the scene');
      // leaving full screen still goes to the start page, and the button comes back
      await ev(page, () => { window.__fs.el = null; document.dispatchEvent(new Event('fullscreenchange')); });
      await waitFor(page, () => window.__bella.scene() === 'title', 3000);
      assert.strictEqual(await fsVisible(page), true, 'back after leaving full screen');
      assert.deepStrictEqual(g.errors, []);
    } finally { await g.ctx.close(); }
  });
}

test('no full-screen button without the Fullscreen API', async () => {
  const g = await openGame(browser, {
    w: 390, h: 844, url: server.url,
    init: () => { Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false }); }
  });
  try {
    assert.strictEqual(await fsVisible(g.page), false, 'hidden');
    assert.deepStrictEqual(g.errors, []);
  } finally { await g.ctx.close(); }
});
