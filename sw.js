/* БиоЛаб — service worker: офлайн-режим.
   Стратегия: кэш-приоритет для оболочки сайта (первыми — при установке),
   кэш-с-обновлением для остальных запросов; GLB-модель кэшируется
   после первой загрузки, чтобы анатомия работала и без сети. */
var CACHE = 'biolab-v15';
var CORE = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'engine.js',
  'models.js',
  'anatomy.js',
  'meshopt_decoder.js',
  'course.js',
  'course2.js',
  'learn.js',
  'human.js',
  'glossary.js',
  'quizbank.js',
  'nav.js',
  'manifest.json',
  'favicon.svg',
  'icon.svg',
  'icon-maskable.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Навигация: сеть с фолбэком на index.html из кэша.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('./', copy); c.put('index.html', res.clone()); });
        return res;
      }).catch(function () {
        return caches.match('./').then(function (r) { return r || caches.match('index.html'); });
      })
    );
    return;
  }

  // Ресурсы: stale-while-revalidate — мгновенно из кэша, фоном обновляем.
  // Тяжёлые ассеты (GLB-модель) — строго «сначала кэш»: отдаём из кэша
  // сразу и НЕ перезагружаем в фоне, иначе 8 МБ качаются при каждом открытии.
  if (/\.glb($|\?)/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return hit || new Response('', { status: 504, statusText: 'Offline' });
      });
      return hit || network;
    })
  );
});
