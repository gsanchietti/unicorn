/* retired-next/sw.js - the old /next/ preview worker's replacement. Published
 * as next/sw.js on main. It deletes the old preview caches, unregisters itself
 * and sends every open window to the main game. It has no fetch handler. */
'use strict';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      await Promise.all(keys.filter(function (k) { return k.indexOf('bella-next-') === 0; })
        .map(function (k) { return caches.delete(k); }));
    } catch (err) { /* ignore */ }
    var scope = self.registration.scope;
    try { await self.registration.unregister(); } catch (err) { /* ignore */ }
    try {
      var list = await self.clients.matchAll({ type: 'window' });
      var home = new URL('../', scope).href;
      await Promise.all(list.map(function (c) {
        try { return c.navigate(home); } catch (err) { return null; }
      }));
    } catch (err) { /* ignore */ }
  })());
});
