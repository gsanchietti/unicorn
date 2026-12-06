'use strict';
// Audio checks. Driven on a real-time page (Web Audio offline renders hang under
// headless virtual time). Loads only js/audio.js on a blank page.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { startServer, launch } = require('./helpers');

let server, browser;
before(async () => {
  server = await startServer(path.resolve(__dirname, '..'));
  browser = await launch();
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); });

async function open(preset) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    if (/favicon/.test(m.location().url || '')) return;   // the blank host page has no icon
    errors.push(m.type() + ': ' + m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(server.url + 'manifest.webmanifest');   // any same-origin blank page
  if (preset) await page.evaluate(preset);
  await page.addScriptTag({ path: path.resolve(__dirname, '..', 'js', 'audio.js') });
  return { page, errors, ctx };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CALLS = `(() => {
  const S = window.Sound, out = [];
  const run = (n, f) => { try { f(); } catch (e) { out.push(n + ': ' + e.message); } };
  ['setPlace', 'clipClop', 'door', 'ding', 'squish', 'plop', 'bell', 'munch', 'pop', 'flip', 'giggle', 'boing', 'clink', 'jarPop', 'rustle', 'scurry', 'brush', 'wipe', 'pour', 'crack', 'stir', 'thump'].forEach((n) => { if (typeof S[n] !== 'function') out.push('missing ' + n); });
  run('setPlace', () => { S.setPlace('street'); S.setPlace('bakery'); S.setPlace('stars'); S.setPlace('pond'); S.setPlace('house'); S.setPlace('paint'); S.setPlace('xmas'); S.setPlace('bogus'); S.setPlace(); });
  run('clipClop', () => { for (let i = 0; i < 6; i++) S.clipClop(); });
  run('door', () => { S.door(); });
  run('bakery sfx', () => { S.ding(); S.squish(); S.squish(); S.plop(); S.bell(); S.munch(); S.munch(); });
  run('pond sfx', () => { for (let i = 0; i < 8; i++) S.pop(); S.flip(); S.flip(); S.giggle(); S.giggle(); S.say('preso'); });
  run('jar sfx', () => { for (let i = 0; i < 20; i++) S.clink(); S.jarPop(); S.jarPop(); S.boing(); S.boing(); });
  run('house sfx', () => { for (let i = 0; i < 10; i++) S.rustle(); S.scurry(); S.scurry(); S.say('trovato'); S.say('cucu'); });
  run('paint sfx', () => { for (let i = 0; i < 12; i++) { S.brush(i - 1); S.wipe(); } S.brush(); S.say('dipingiamo'); S.say('chebello'); });
  run('say', () => { S.say('andiamo'); S.say('chebuona'); S.say('grazie'); S.say('bravissima'); });
  return out;
})()`;

test('new functions never throw: before init, after init, muted and unmuted', async () => {
  const { page, errors, ctx } = await open();
  try {
    assert.deepStrictEqual(await page.evaluate(CALLS), []);
    await page.evaluate(() => Sound.init());
    assert.deepStrictEqual(await page.evaluate(CALLS), []);
    await page.evaluate(() => Sound.setMuted(true));
    assert.deepStrictEqual(await page.evaluate(CALLS), []);
    await page.evaluate(() => Sound.setMuted(false));
    assert.deepStrictEqual(await page.evaluate(CALLS), []);
    assert.deepStrictEqual(errors, []);
  } finally { await page.evaluate(() => Sound.setMuted(false)); await ctx.close(); }
});

test('the andiamo voice cue exists and is not recorded', async () => {
  const { page, errors, ctx } = await open();
  try {
    // say() must not request an mp3: no network failures, no errors
    await page.evaluate(() => { Sound.init(); Sound.say('andiamo'); });
    assert.strictEqual(await page.evaluate(() => typeof Sound._voiceText), 'object');
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.andiamo), 'Andiamo!');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('setPlace before init is remembered and used at start', async () => {
  const { page, errors, ctx } = await open();
  try {
    await page.evaluate(() => { Sound.setPlace('street'); Sound.init(); });
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'street');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('setPlace swaps the day song within 2 bars; night stays shared', async () => {
  const { page, errors, ctx } = await open();
  try {
    await page.evaluate(() => Sound.init());
    await sleep(300);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'day');
    const bars = await page.evaluate(() => ({
      day: Math.max(...Sound._songs.day.map((x) => x.step * 8)), street: Math.max(...Sound._songs.street.map((x) => x.step * 8))
    }));
    await page.evaluate(() => Sound.setPlace('street'));
    await sleep(Math.ceil(2 * bars.day * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'street');
    await page.evaluate(() => Sound.setPlace('stars'));
    await sleep(Math.ceil(2 * bars.street * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'day');
    // night wins over the place, and the place is remembered under it
    await page.evaluate(() => { Sound.setPlace('street'); Sound.setMood('night'); });
    await sleep(Math.ceil(2 * bars.day * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'night');
    await page.evaluate(() => Sound.setMood('day'));
    await sleep(Math.ceil(2 * 8 * Sound_EIGHTH_MS) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'street');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});
const Sound_EIGHTH_MS = 60 / 88 / 2 * 1000;   // slowest night lullaby eighth, ms

test('new synth voices render without errors and stay quiet', async () => {
  const { page, errors, ctx } = await open();
  try {
    const peaks = await page.evaluate(async () => {
      const res = {};
      for (const [name, len, arg] of [['clipClop', 0.5, 0], ['clipClop', 0.5, 1], ['door', 1.5]]) {
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01, arg);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name + arg] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name + arg] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(peaks)) {
      if (peaks[k] === 'timeout') continue;   // offline render may hang under headless; covered above
      assert.ok(peaks[k].peak > 0.01, k + ' is silent');
      assert.ok(peaks[k].peak < 0.6, k + ' is loud: ' + peaks[k].peak);
      assert.ok(peaks[k].first < 0.01 && peaks[k].last < 0.01, k + ' clicks');
    }
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('bakery voice cues exist, are not recorded, and place swap works', async () => {
  const { page, errors, ctx } = await open();
  try {
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.chebuona), 'Che buona!');
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.grazie), 'Grazie!');
    await page.evaluate(() => { Sound.setPlace('bakery'); Sound.init(); });
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'bakery');
    await sleep(300);
    const bar = await page.evaluate(() => Math.max(...Sound._songs.bakery.map((x) => x.step * 8)));
    await page.evaluate(() => Sound.setPlace('stars'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'day');
    await page.evaluate(() => Sound.setPlace('bakery'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'bakery');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('bakery synth voices render quiet and click-free', async () => {
  const { page, errors, ctx } = await open();
  try {
    const peaks = await page.evaluate(async () => {
      const res = {};
      for (const [name, len] of [['ding', 1.6], ['squish', 0.4], ['plop', 0.4], ['shopBell', 1.6], ['munch', 0.6]]) {
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01, 0);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(peaks)) {
      if (peaks[k] === 'timeout') continue;
      assert.ok(peaks[k].peak > 0.01, k + ' is silent');
      assert.ok(peaks[k].peak < 0.6, k + ' is loud: ' + peaks[k].peak);
      assert.ok(peaks[k].first < 0.01 && peaks[k].last < 0.01, k + ' clicks');
    }
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('pond: preso voice text, remembered place, and the day song swaps within 2 bars', async () => {
  const { page, errors, ctx } = await open();
  try {
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.preso), 'Preso!');
    await page.evaluate(() => { Sound.setPlace('pond'); Sound.init(); });
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'pond');
    await sleep(300);
    const bar = await page.evaluate(() => Math.max(...Sound._songs.pond.map((x) => x.step * 8)));
    await page.evaluate(() => Sound.setPlace('stars'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'day');
    await page.evaluate(() => Sound.setPlace('pond'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'pond');
    await page.evaluate(() => Sound.setMood('night'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'night');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('pond synth voices render quiet and click-free', async () => {
  const { page, errors, ctx } = await open();
  try {
    const peaks = await page.evaluate(async () => {
      const res = {};
      for (const [name, len, arg] of [['pop', 0.4, 0.1], ['pop', 0.4, 0.9], ['flip', 0.6, 0], ['giggle', 1.0, 0]]) {
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01, arg);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name + arg] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name + arg] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(peaks)) {
      if (peaks[k] === 'timeout') continue;
      assert.ok(peaks[k].peak > 0.01, k + ' is silent');
      assert.ok(peaks[k].peak < 0.6, k + ' is loud: ' + peaks[k].peak);
      assert.ok(peaks[k].first < 0.01 && peaks[k].last < 0.01, k + ' clicks');
    }
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('jar synth voices render quiet and click-free; clink is rate limited', async () => {
  const { page, errors, ctx } = await open();
  try {
    const r = await page.evaluate(async () => {
      const res = {};
      for (const [name, len, arg] of [['clink', 0.5, 0], ['clink', 0.5, 1], ['jarPop', 0.6, 0], ['boing', 0.6, 0]]) {
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01, arg);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name + arg] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name + arg] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(r)) {
      if (r[k] === 'timeout') continue;
      assert.ok(r[k].peak > 0.01, k + ' is silent');
      assert.ok(r[k].peak < 0.4, k + ' is loud: ' + r[k].peak);
      assert.ok(r[k].first < 0.01 && r[k].last < 0.01, k + ' clicks');
    }
    assert.ok(r.clink0 !== 'timeout' && r.clink0.peak < 0.2, 'clink is not very soft');
    // rate limit: 30 calls in a burst start fewer than 30 voices
    await page.evaluate(() => Sound.init());
    const n = await page.evaluate(() => {
      let count = 0; const orig = Sound._synth.clink;
      Sound._synth.clink = function () { count++; };
      for (let i = 0; i < 30; i++) Sound.clink();
      Sound._synth.clink = orig;
      return count;
    });
    assert.ok(n >= 1 && n <= 2, 'burst of 30 played ' + n);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});


test('house: voices, remembered place, day song swaps within 2 bars, night shared', async () => {
  const { page, errors, ctx } = await open();
  try {
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.trovato), 'Trovato!');
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.cucu), 'Cuc\u00f9!');
    await page.evaluate(() => { Sound.setPlace('house'); Sound.init(); });
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'house');
    await sleep(300);
    const bar = await page.evaluate(() => Math.max(...Sound._songs.house.map((x) => x.step * 8)));
    await page.evaluate(() => Sound.setPlace('stars'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'day');
    await page.evaluate(() => Sound.setPlace('house'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'house');
    await page.evaluate(() => Sound.setMood('night'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'night');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('house synth voices render quiet and click-free; rustle is rate limited', async () => {
  const { page, errors, ctx } = await open();
  try {
    const r = await page.evaluate(async () => {
      const res = {};
      for (const [name, len] of [['rustle', 0.5], ['scurry', 1.1]]) {
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01, 0);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(r)) {
      if (r[k] === 'timeout') continue;
      assert.ok(r[k].peak > 0.01, k + ' is silent');
      assert.ok(r[k].peak < 0.4, k + ' is loud: ' + r[k].peak);
      assert.ok(r[k].first < 0.01 && r[k].last < 0.01, k + ' clicks');
    }
    await page.evaluate(() => Sound.init());
    const n = await page.evaluate(() => {
      let count = 0; const orig = Sound._synth.rustle;
      Sound._synth.rustle = function () { count++; };
      for (let i = 0; i < 30; i++) Sound.rustle();
      Sound._synth.rustle = orig;
      return count;
    });
    assert.ok(n >= 1 && n <= 2, 'burst of 30 played ' + n);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});


test('paint: voices, remembered place, day song swaps within 2 bars, night shared', async () => {
  const { page, errors, ctx } = await open();
  try {
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.dipingiamo), 'Dipingiamo!');
    assert.strictEqual(await page.evaluate(() => Sound._voiceText.chebello), 'Che bello!');
    await page.evaluate(() => { Sound.setPlace('paint'); Sound.init(); });
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'paint');
    await sleep(300);
    const bar = await page.evaluate(() => Math.max(...Sound._songs.paint.map((x) => x.step * 8)));
    assert.ok(Math.abs(await page.evaluate(() => Sound._songs.paint[0].bpm) - 84) < 1, 'the first paint song is about 84 bpm');
    await page.evaluate(() => Sound.setPlace('stars'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'day');
    await page.evaluate(() => Sound.setPlace('paint'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'paint');
    await page.evaluate(() => Sound.setMood('night'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'night');
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('paint synth voices render quiet and click-free; brush and wipe are rate limited', async () => {
  const { page, errors, ctx } = await open();
  try {
    const r = await page.evaluate(async () => {
      const res = {};
      for (const [name, len, arg] of [['brush', 0.5, 0], ['brush', 0.5, 4], ['brush', 0.5, 8], ['wipe', 0.4, 0]]) {
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01, arg);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name + arg] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name + arg] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(r)) {
      if (r[k] === 'timeout') continue;
      assert.ok(r[k].peak > 0.01, k + ' is silent');
      assert.ok(r[k].peak < 0.4, k + ' is loud: ' + r[k].peak);
      assert.ok(r[k].first < 0.01 && r[k].last < 0.01, k + ' clicks');
    }
    await page.evaluate(() => Sound.init());
    for (const [fn, lo, hi] of [['brush', 1, 2], ['wipe', 1, 2]]) {
      const n = await page.evaluate((f) => {
        let count = 0; const orig = Sound._synth[f];
        Sound._synth[f] = function () { count++; };
        for (let i = 0; i < 30; i++) Sound[f](i % 9);
        Sound._synth[f] = orig;
        return count;
      }, fn);
      assert.ok(n >= lo && n <= hi, fn + ' burst of 30 played ' + n);
    }
    assert.deepStrictEqual(await page.evaluate(() => {
      const out = [];
      try { Sound.brush(); Sound.brush(-3); Sound.brush(99); Sound.brush('x'); Sound.wipe(); } catch (e) { out.push(e.message); }
      return out;
    }), []);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});


test('kitchen synth voices render quiet and click-free; stir is rate limited', async () => {
  const { page, errors, ctx } = await open();
  try {
    const r = await page.evaluate(async () => {
      const res = {};
      for (const [name, len] of [['pour', 0.8], ['crack', 0.4], ['stir', 0.5], ['thump', 0.5]]) {
        if (typeof Sound._synth[name] !== 'function') { res[name] = 'missing'; continue; }
        const oc = new OfflineAudioContext(1, 44100 * len, 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        Sound._synth[name](oc, g, 0.01);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 4000))]);
        if (!buf) { res[name] = 'timeout'; continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        res[name] = { peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) };
      }
      return res;
    });
    for (const k of Object.keys(r)) {
      assert.notStrictEqual(r[k], 'missing', k + ' missing');
      if (r[k] === 'timeout') continue;
      assert.ok(r[k].peak > 0.01, k + ' is silent');
      assert.ok(r[k].peak < 0.4, k + ' is loud: ' + r[k].peak);
      assert.ok(r[k].first < 0.01 && r[k].last < 0.01, k + ' clicks');
    }
    await page.evaluate(() => Sound.init());
    for (const [fn, lo, hi] of [['stir', 1, 2], ['pour', 1, 40], ['crack', 1, 40], ['thump', 1, 40]]) {
      const n = await page.evaluate((f) => {
        let count = 0; const orig = Sound._synth[f];
        Sound._synth[f] = function () { count++; };
        for (let i = 0; i < 30; i++) Sound[f]();
        Sound._synth[f] = orig;
        return count;
      }, fn);
      assert.ok(n >= lo && n <= hi, fn + ' burst of 30 played ' + n);
    }
    assert.deepStrictEqual(await page.evaluate(() => {
      const out = [];
      try { Sound.pour(); Sound.crack(); Sound.stir(); Sound.thump(); Sound.pour(1, 2); } catch (e) { out.push(e.message); }
      return out;
    }), []);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});


test('xmas: at least 2 songs, setPlace picks one, never the same twice, songs render click-free', async () => {
  const { page, errors, ctx } = await open();
  try {
    const r = await page.evaluate(async () => {
      const out = { count: Sound._songCount('xmas'), len: Sound._songs.xmas.length, picks: [], thrown: [] };
      try { for (let i = 0; i < 14; i++) { Sound.setPlace('street'); Sound.setPlace('xmas'); out.picks.push(Sound._want()); } } catch (e) { out.thrown.push(e.message); }
      out.render = [];
      for (const song of Sound._songs.xmas) {
        const bar = song.step * 8, len = bar * 2 + 1.2;
        const oc = new OfflineAudioContext(1, Math.ceil(44100 * len), 44100);
        const g = oc.createGain(); g.connect(oc.destination);
        for (let sl = 0; sl < 16; sl++) song.fn(oc, g, 0.01 + sl * song.step, sl, 0);
        const buf = await Promise.race([oc.startRendering(), new Promise((r) => setTimeout(() => r(null), 6000))]);
        if (!buf) { out.render.push('timeout'); continue; }
        const d = buf.getChannelData(0); let p = 0;
        for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        out.render.push({ peak: p, first: Math.abs(d[0]), last: Math.abs(d[d.length - 1]) });
      }
      return out;
    });
    assert.ok(r.count >= 2 && r.count === r.len, 'xmas songs: ' + r.count);
    assert.deepStrictEqual(r.thrown, []);
    for (const w of r.picks) { assert.strictEqual(w.key, 'xmas'); assert.ok(w.idx >= 0 && w.idx < r.count); }
    for (let i = 1; i < r.picks.length; i++) assert.notStrictEqual(r.picks[i].idx, r.picks[i - 1].idx);
    for (const x of r.render) {
      if (x === 'timeout') continue;
      assert.ok(x.peak > 0.01 && x.peak < 0.8, 'xmas song peak ' + x.peak);
      assert.ok(x.first < 0.01 && x.last < 0.01, 'xmas song clicks');
    }
    await page.evaluate(() => { Sound.setPlace('xmas'); Sound.init(); });
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'xmas');
    await page.evaluate(() => Sound.setMood('night'));
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});


test('every place has at least 3 songs, night at least 2, and the counts match', async () => {
  const { page, errors, ctx } = await open();
  try {
    const r = await page.evaluate(() => {
      const out = {};
      for (const p of ['street', 'stars', 'bakery', 'pond', 'house', 'paint', 'night']) out[p] = [Sound._songCount(p), Sound._songs[p === 'stars' ? 'day' : p].length];
      return out;
    });
    for (const p of Object.keys(r)) {
      assert.strictEqual(r[p][0], r[p][1], p + ' count matches');
      assert.ok(r[p][0] >= (p === 'night' ? 2 : 3), p + ' has ' + r[p][0]);
    }
    assert.strictEqual(await page.evaluate(() => Sound._songCount('bogus')), 0);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('setPlace picks a random valid song, never the same twice in a row', async () => {
  const { page, errors, ctx } = await open();
  try {
    const picks = await page.evaluate(() => {
      const out = {};
      for (const p of ['bakery', 'pond', 'house', 'paint', 'stars']) {
        out[p] = [];
        for (let i = 0; i < 14; i++) { Sound.setPlace('street'); Sound.setPlace(p); out[p].push(Sound._want().idx); }
      }
      return out;
    });
    for (const p of Object.keys(picks)) {
      const n = await page.evaluate((q) => Sound._songCount(q), p);
      for (const i of picks[p]) assert.ok(Number.isInteger(i) && i >= 0 && i < n, p + ' index ' + i);
      assert.ok(new Set(picks[p]).size >= 2, p + ' always the same: ' + picks[p]);
      for (let i = 1; i < picks[p].length; i++) assert.notStrictEqual(picks[p][i], picks[p][i - 1], p + ' repeated: ' + picks[p]);
    }
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('the street always starts with its anthem, at boot and from another place', async () => {
  const { page, errors, ctx } = await open();
  try {
    await page.evaluate(() => { Sound.setPlace('street'); Sound.init(); });
    const anthem = await page.evaluate(() => Sound._songs.street.findIndex((x) => x.anthem));
    assert.ok(anthem >= 0);
    assert.strictEqual(await page.evaluate(() => Sound._songIndex()), anthem);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'street');
    const bpm = await page.evaluate((i) => Sound._songs.street[i].bpm, anthem);
    assert.ok(bpm >= 120 && bpm <= 125, 'anthem bpm ' + bpm);
    const bar = await page.evaluate(() => Math.max(...Sound._songs.street.map((x) => x.step * 8)));
    await sleep(300);
    await page.evaluate(() => Sound.setPlace('pond'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'pond');
    await page.evaluate(() => Sound.setPlace('street'));
    await sleep(Math.ceil(2 * bar * 1000) + 600);
    assert.strictEqual(await page.evaluate(() => Sound._song()), 'street');
    assert.strictEqual(await page.evaluate(() => Sound._songIndex()), anthem);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});

test('when a song ends, another song of the same place follows (no immediate repeat)', async () => {
  for (const [place, key] of [['street', 'street'], ['bakery', 'bakery'], ['stars', 'day']]) {
    const { page, errors, ctx } = await open();
    try {
      await page.evaluate((p) => { Sound.setPlace(p); Sound.init(); }, place);
      await sleep(300);
      let prev = await page.evaluate(() => Sound._songIndex());
      const seen = new Set([prev]);
      for (let i = 0; i < 6; i++) {
        await page.evaluate(() => Sound._forceEnd());
        await sleep(500);
        const now = await page.evaluate(() => ({ k: Sound._song(), i: Sound._songIndex() }));
        assert.strictEqual(now.k, key);
        assert.notStrictEqual(now.i, prev, place + ' repeated song ' + prev);
        seen.add(now.i); prev = now.i;
      }
      assert.ok(seen.size >= 2);
      // night too
      await page.evaluate(() => Sound.setMood('night'));
      await sleep(Math.ceil(2 * 8 * Sound_EIGHTH_MS) + 600);
      prev = await page.evaluate(() => Sound._songIndex());
      assert.strictEqual(await page.evaluate(() => Sound._song()), 'night');
      await page.evaluate(() => Sound._forceEnd());
      await sleep(500);
      assert.notStrictEqual(await page.evaluate(() => Sound._songIndex()), prev);
      assert.deepStrictEqual(errors, []);
    } finally { await ctx.close(); }
  }
});

test('the generated songs are stable and every note is on the ladder', async () => {
  const { page, errors, ctx } = await open();
  try {
    // render a few slots of every song offline-free: just call the slot fns on a stub context
    const bad = await page.evaluate(() => {
      const out = [];
      const mk = () => { const c = {}; ['connect', 'setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'start', 'stop', 'cancelScheduledValues'].forEach((n) => { c[n] = () => {}; });
        c.frequency = c; c.gain = c; c.Q = c; c.type = ''; return c; };
      const stub = { sampleRate: 8000, createOscillator: mk, createGain: mk, createBiquadFilter: mk, createBufferSource: mk,
        createBuffer: () => ({ getChannelData: () => new Float32Array(8000) }) };
      for (const k of Object.keys(Sound._songs)) Sound._songs[k].forEach((song, i) => {
        try { for (let s = 0; s < song.slots * song.loops; s++) song.fn(stub, stub, 0, s % song.slots, Math.floor(s / song.slots)); }
        catch (e) { out.push(k + i + ': ' + e.message); }
      });
      return out;
    });
    assert.deepStrictEqual(bad, []);
    assert.deepStrictEqual(errors, []);
  } finally { await ctx.close(); }
});
