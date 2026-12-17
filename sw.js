/* БиоЛаб — service worker: офлайн-режим.
   Три кэша (п.169/170):
   • biolab-v25      — оболочка сайта: precache при установке + навигация;
   • biolab-glb-v25  — GLB-модели: строго «сначала кэш», кэшируются после первой загрузки;
   • biolab-rt-v25   — прочие same-origin ресурсы: stale-while-revalidate, LRU ≤ 20 записей.
   Активация удаляет кэши прошлых версий и сообщает странице об обновлении (п.162).
   П.221: VERSION — единственная точка правды о версии; футер сайта читает её
   через fetch meta (app.js, initFooterVersion), поэтому бейдж не отстаёт от кэша. */
var VERSION = 'v25';
var CACHE = 'biolab-' + VERSION;
var GLB_CACHE = 'biolab-glb-' + VERSION;
var RT_CACHE = 'biolab-rt-' + VERSION;
var CURRENT = [CACHE, GLB_CACHE, RT_CACHE];
var RT_LIMIT = 20; /* п.169: лимит динамических ресурсов, чтобы кэш не раздувался */

var CORE = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'gamify.js',
  'engine.js',
  'models.js',
  'anatomy.js',
  'meshopt_decoder.js',
  'course.js',
  'course2.js',
  'learn.js',
  'human.js',
  'excursions.js',
  'facts13.js',
  'glossary.js',
  'quizbank.js',
  'qrcode.js',
  'embed.html',
  'nav.js',
  'manifest.json',
  'favicon.svg',
  'icon.svg',
  'icon-maskable.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-192-maskable.png',
  'icon-512-maskable.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      /* п.170: удаляем все кэши не текущей версии.
         п.162: если кэши biolab-* прошлой версии существовали — это обновление,
         а не первый визит: сообщаем страницам, чтобы показали тост. */
      var stale = keys.filter(function (k) { return CURRENT.indexOf(k) < 0; });
      var isUpdate = stale.some(function (k) { return k.indexOf('biolab-') === 0; });
      return Promise.all(stale.map(function (k) { return caches.delete(k); }))
        .then(function () { return self.clients.claim(); })
        .then(function () {
          if (!isUpdate) return;
          return self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then(function (cs) {
            cs.forEach(function (c) { c.postMessage({ type: 'BIOLAB_UPDATE' }); });
          });
        });
    })
  );
});

/* п.169: LRU-подрезка динамического кэша — держим не больше RT_LIMIT записей */
function trimRT(c) {
  return c.keys().then(function (ks) {
    if (ks.length <= RT_LIMIT) return;
    return Promise.all(ks.slice(0, ks.length - RT_LIMIT).map(function (k) { return c.delete(k); }));
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  /* П.231, стратегия «сеть → кэш» для навигации: свежий HTML всегда из сети
     (чтобы обновление разошлось сразу), кэш — только офлайн-фолбэк. */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('./', copy); c.put('index.html', res.clone()); });
        /* волна 16 (п.264): embed.html тоже кэшируем по своему адресу — офлайн-iframe */
        if (/embed\.html($|\?)/.test(url.pathname + url.search)) {
          caches.open(CACHE).then(function (c) { c.put(req, res.clone()); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (own) {
          return own || caches.match('./').then(function (r) { return r || caches.match('index.html'); });
        });
      })
    );
    return;
  }

  // Тяжёлые ассеты (GLB-модель) — строго «сначала кэш»: отдаём из кэша
  // сразу и НЕ перезагружаем в фоне, иначе 8 МБ качаются при каждом открытии.
  // Отдельный кэш с версией в имени: старые GLB не копятся — прошлая версия
  // целиком удаляется при активации (пп.169/170).
  if (/\.glb($|\?)/.test(url.pathname)) {
    e.respondWith(
      caches.open(GLB_CACHE).then(function (c) {
        return c.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res.ok) c.put(req, res.clone());
            return res;
          });
        });
      })
    );
    return;
  }

  /* П.231, стратегия stale-while-revalidate для файлов оболочки и прочих ресурсов:
     мгновенно отдаём из кэша (если есть), параллельно обновляем из сети;
     так офлайн-старт мгновенный, а онлайн через одно обновление становится свежим. */
  var isCore = CORE.indexOf(url.pathname.replace(/^\//, '')) >= 0;
  e.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          caches.open(isCore ? CACHE : RT_CACHE).then(function (c) {
            c.put(req, copy);
            if (!isCore) trimRT(c);
          });
        }
        return res;
      }).catch(function () {
        return hit || new Response('', { status: 504, statusText: 'Offline' });
      });
      return hit || network;
    })
  );
});
