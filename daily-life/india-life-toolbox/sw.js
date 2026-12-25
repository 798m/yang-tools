/* 印度生活百宝箱 — offline service worker (cache-first) */
'use strict';

var CACHE_VERSION = 'ilt-v2';

/* App shell: every existing front-end file, precached on install.
   Bump CACHE_VERSION whenever this list or any cached file changes. */
var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './css/style.css',
  './data/dictionary.js',
  './data/phrases.js',
  './js/app.js',
  './js/calendar.js',
  './js/dictionary.js',
  './js/emergency.js',
  './js/money.js',
  './js/phones.js',
  './js/phrases.js',
  './js/shopping.js',
  './js/units.js',
  './js/utils-tools.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          return key === CACHE_VERSION ? null : caches.delete(key);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached; /* cache-first */

      return fetch(request).then(function (response) {
        /* Runtime-cache successful same-origin responses, so files added
           later (not yet in ASSETS) also become available offline. */
        if (response && response.ok &&
            new URL(request.url).origin === self.location.origin) {
          var copy = response.clone();
          caches.open(CACHE_VERSION).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      }).catch(function (err) {
        /* Offline navigation fallback to the app shell. */
        if (request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        throw err;
      });
    })
  );
});
