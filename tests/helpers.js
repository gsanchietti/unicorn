'use strict';
// Test helpers: static server + headless Chrome page that collects errors.
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.txt': 'text/plain'
};

function startServer(root) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, path.normalize(p));
      if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: 'http://127.0.0.1:' + server.address().port + '/',
        close: () => new Promise((r) => server.close(r))
      });
    });
  });
}

function launch() {
  return puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required']
  });
}

// opts: {w, h, mobile, url, init}; init runs in the page before any game script
// (page.evaluateOnNewDocument), e.g. to stub a browser API.
async function openGame(browser, opts) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  if (opts.init) await page.evaluateOnNewDocument(opts.init);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console.' + m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)));
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  await page.setViewport({ width: opts.w, height: opts.h, deviceScaleFactor: 2, hasTouch: true, isMobile: opts.mobile !== false });
  await page.goto(opts.url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__bella && window.__bella.scene, { timeout: 3000 });
  return { page, errors, ctx };
}

const scene = (page) => page.evaluate(() => window.__bella.scene());

async function tapPlay(page) {
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  await page.mouse.click(w / 2, 0.65 * h);
}

const hold = (page, ms) => new Promise((r) => setTimeout(r, ms));

// Start page -> street -> through the sky gate into the star game, flying.
async function playStars(page) {
  const wait = (fn) => page.waitForFunction(fn, { timeout: 15000, polling: 50 });
  await tapPlay(page);
  await wait(() => window.__bella.scene() === 'street');
  await page.evaluate(() => window.__bella.street.enter('gate'));
  await wait(() => window.__bella.scene() === 'stars' && window.__bella.stars.st.mode === 'fly');
}

// Start page -> street -> through the bakery door, until the first friend has sat
// down and the shape buttons are up (mode 'pick'). Bella is put at the bakery door
// first, so the test doesn't wait for the long walk (the street's fade-in must be
// over, or Core.go() would be dropped).
async function playBakery(page) {
  const wait = (fn) => page.waitForFunction(fn, { timeout: 15000, polling: 50 });
  await tapPlay(page);
  await wait(() => window.__bella.scene() === 'street');
  await hold(page, 600);
  await page.evaluate(() => {
    const b = window.__bella.street, p = b.places().find((q) => q.kind === 'bakery');
    b.st.x = p.x;
    b.enter('bakery');
  });
  await wait(() => window.__bella.scene() === 'bakery' && window.__bella.bakery.st.mode === 'pick');
}

// Start page -> street -> into the bubble pond, flying (mode 'fly'). Bella is put at
// the pond first, as in playBakery.
async function playPond(page) {
  const wait = (fn) => page.waitForFunction(fn, { timeout: 15000, polling: 50 });
  await tapPlay(page);
  await wait(() => window.__bella.scene() === 'street');
  await hold(page, 600);
  await page.evaluate(() => {
    const b = window.__bella.street, p = b.places().find((q) => q.kind === 'pond');
    b.st.x = p.x;
    b.enter('pond');
  });
  await wait(() => window.__bella.scene() === 'pond' && window.__bella.pond.st.mode === 'fly');
}

// Start page -> street -> through the house door, until the friends have hidden and
// the seeking starts (mode 'seek'). Bella is put at the house first, as in playBakery.
async function playHouse(page) {
  const wait = (fn) => page.waitForFunction(fn, { timeout: 15000, polling: 50 });
  await tapPlay(page);
  await wait(() => window.__bella.scene() === 'street');
  await hold(page, 600);
  await page.evaluate(() => {
    const b = window.__bella.street, p = b.places().find((q) => q.kind === 'house');
    b.st.x = p.x;
    b.enter('house');
  });
  await wait(() => window.__bella.scene() === 'house' && window.__bella.house.st.mode === 'seek');
}

// Start page -> street -> through the painted wall, until the frames are up (mode
// 'pick') and the fade in is over. With pic: that picture is opened (mode 'paint').
// Bella is put at the wall first, as in playBakery.
async function playPaint(page, pic) {
  const wait = (fn) => page.waitForFunction(fn, { timeout: 15000, polling: 50 });
  await tapPlay(page);
  await wait(() => window.__bella.scene() === 'street');
  await hold(page, 600);
  await page.evaluate(() => {
    const b = window.__bella.street, p = b.places().find((q) => q.kind === 'wall');
    b.st.x = p.x;
    b.enter('wall');
  });
  await wait(() => window.__bella.scene() === 'paint' && window.__bella.paint.st.mode === 'pick');
  await hold(page, 500);                    // the fade in ignores taps
  if (pic) {
    await page.evaluate((pic) => window.__bella.paint.open(pic), pic);
    await wait(() => window.__bella.paint.st.mode === 'paint');
  }
}

module.exports = { startServer, launch, openGame, scene, tapPlay, playStars, playBakery, playPond, playHouse, playPaint, hold };
