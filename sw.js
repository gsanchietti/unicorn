/* sw.js - offline play. Caches every game file on install, then serves them
 * from the cache. Bump VERSION whenever any cached file changes, so phones
 * pick up the new version (it applies on the next launch).
 *
 * The same file serves the live game (scope /unicorn/) and the preview copy in
 * next/ (scope /unicorn/next/). They share one origin, so each uses its own
 * cache series: 'bella-v<N>' for the live game, 'bella-next-<N>' for the
 * preview, and each deletes only its own old caches. The live worker leaves
 * /next/ requests alone. */
'use strict';

var VERSION = 12;
var PREVIEW = self.registration.scope.indexOf('/next/') !== -1;
var PREFIX = PREVIEW ? 'bella-next-' : 'bella-v';
var CACHE = PREFIX + VERSION;
var FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'js/art.js',
  'js/vendor/matter.min.js',
  'js/physics.js',
  'js/art-town.js',
  'js/art-bakery.js',
  'js/art-pond.js',
  'js/art-house.js',
  'js/art-mural.js',
  'js/characters.js',
  'js/friends.js',
  'js/audio.js',
  'js/core.js',
  'js/backdrop.js',
  'js/scenes/title.js',
  'js/scenes/street.js',
  'js/bakery-kitchen.js',
  'js/scenes/bakery.js',
  'js/scenes/pond.js',
  'js/scenes/house.js',
  'js/scenes/paint.js',
  'js/scenes/stars.js',
  'assets/fonts/title.woff2',
  'assets/icons/favicon-16.png',
  'assets/icons/favicon-32.png',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

// Only delete our own old caches: the live game and the preview share one origin.
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) {
      return k !== CACHE && k.indexOf(PREFIX) === 0 && (PREVIEW || k.indexOf('bella-next-') !== 0);
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Cache first, from our own cache only; fall back to the network (and to the
// start page when offline).
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  // The live worker leaves the preview in next/ to its own worker.
  if (!PREVIEW && new URL(e.request.url).pathname.indexOf('/next/') !== -1) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(e.request, { ignoreSearch: true });
  }).then(function (hit) {
    return hit || fetch(e.request).catch(function () {
      if (e.request.mode === 'navigate') return caches.open(CACHE).then(function (c) { return c.match('./'); });
      return Response.error();
    });
  }));
});
