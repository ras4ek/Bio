/* БиоЛаб — логика интерфейса: лаборатория, прогресс, тест, факты */
(function () {
  'use strict';
  var E = window.BioEngine, MODELS = window.BIO_MODELS || [];
  var STORAGE_KEY = 'biolab.progress.v1';
  var LETTERS = ['А', 'Б', 'В', 'Г'];

  function $(id) { return document.getElementById(id); }

  /* ---------- п.161: надёжная запись в localStorage ----------
   Все записи прогресса идут через один помощник: приватный режим и переполнение
   квоты не роняют страницу и не глотают ошибку молча — показываем тост (один раз
   за сессию), а факт ошибки остаётся в консоли. Чтение остаётся в try/catch
   по месту: битый JSON просто означает «начинаем с пустого состояния». */
  var quotaWarned = false;
  function storageSet(key, value) {
    try { localStorage.setItem(key, value); }
    catch (err) {
      if (window.console) console.warn('localStorage: запись не удалась (' + key + ')', err);
      if (!quotaWarned) {
        quotaWarned = true;
        showToast('Память устройства заполнена — прогресс может не сохраниться', 'error');
      }
    }
  }
  /* модули без своего помощника (learn.js, nav.js, animals.js) пишут через него же */
  window.__bioStoreSet = storageSet;

  /* ---------- пп.148/155/157: idle-построения и отложенная гидрация секций ---------- */
  var PERF_DEBUG = location.search.indexOf('debug=perf') >= 0;
  window.__bioPerfMarks = [];
  /* Замер фазы построения — попадает в ?debug=perf (п.155) */
  function timedPhase(name, fn) {
    var t0 = performance.now();
    fn();
    window.__bioPerfMarks.push({ phase: name, ms: Math.round((performance.now() - t0) * 10) / 10 });
  }
  /* Тяжёлые построения — в свободное время браузера (п.148) */
  window.__bioIdle = function (fn) {
    if (window.requestIdleCallback) return window.requestIdleCallback(fn, { timeout: 1600 });
    return setTimeout(fn, 120);
  };
  /* п.157: построение секции при приближении к вьюпорту (или сразу — если она рядом).
     Наблюдатели регистрируются после load (styles.css уже применён, макет стабилен —
     иначе IO ловит «несобранный» макет и строит всё подряд на загрузке).
     Возвращает форс-функцию: поисковые переходы вызывают её, чтобы собрать секцию до скролла. */
  window.__bioNearView = function (sectionId, name, fn) {
    var ran = false;
    var registered = false;
    var run = function () {
      if (ran) return;
      ran = true;
      window.__bioIdle(function () { timedPhase(name, fn); });
    };
    function register() {
      if (registered) return;
      registered = true;
      var sec = document.getElementById(sectionId);
      if (!sec || !('IntersectionObserver' in window)) { window.__bioIdle(run); return; }
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) { io.disconnect(); run(); return; }
        }
      }, { rootMargin: '35% 0px' });
      io.observe(sec);
    }
    if (document.readyState === 'complete') register();
    else { window.addEventListener('load', register, { once: true }); setTimeout(register, 2500); }
    return run;
  };

  /* ---------- градиентные SVG-иконки (вместо декоративных эмодзи) ----------
     п.184: градиенты объявлены один раз в глобальном скрытом SVG (#bio-svg-defs),
     а не в каждой иконке — дубликаты id в DOM ломают aria-аудит и раздувают разметку. */
  var SVG_DEFS = '';
  function ico(paths, grad, opts) {
    opts = opts || {};
    var attrs = opts.fill
      ? ' fill="url(#' + grad + ')"'
      : ' fill="none" stroke="url(#' + grad + ')" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico-svg">' + SVG_DEFS +
      '<g' + attrs + '>' + paths + '</g></svg>';
  }
  var ICONS = {
    dna: ico('<path d="M8 3c3 2.5 3 6.5 0 9s-3 6.5 0 9M16 3c-3 2.5-3 6.5 0 9s3 6.5 0 9M6.5 8h11M6.5 16h11"/>', 'ig-bio'),
    bolt: ico('<path d="M13 2L5 13h5l-1 9 8-11h-5l1-9z"/>', 'ig-warm'),
    speed: ico('<path d="M4 17a8 8 0 1116 0M12 17l4-6"/><circle cx="12" cy="17" r="1.6"/>', 'ig-warm'),
    microbe: ico('<circle cx="12" cy="12" r="6.5"/><path d="M12 5.5V3M12 21v-2.5M5.5 12H3M21 12h-2.5M7.4 7.4L5.6 5.6M18.4 18.4l-1.8-1.8M16.6 7.4l1.8-1.8M5.6 18.4l1.8-1.8"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="13.5" r="1"/>', 'ig-lime'),
    flask: ico('<path d="M9.5 3h5M10 3v6l-5.2 9a1.6 1.6 0 001.4 2.4h11.6a1.6 1.6 0 001.4-2.4L14 9V3M7.5 14.5h9"/>', 'ig-violet'),
    brain: ico('<path d="M12 4a3.2 3.2 0 00-3.2 3.2A3.4 3.4 0 006 10.5 3.3 3.3 0 007 16a3.1 3.1 0 005 2.4V4zM12 4a3.2 3.2 0 013.2 3.2A3.4 3.4 0 0118 10.5 3.3 3.3 0 0117 16a3.1 3.1 0 01-5 2.4"/>', 'ig-gold'),
    leaf: ico('<path d="M5 19C5 9 12 4 20 4c0 9-5 15-13 15M5 19c2-5 5-8 10-10"/>', 'ig-bio'),
    flower: ico('<circle cx="12" cy="12" r="2.4"/><path d="M12 9.6C12 6 10 4 12 3.4 14 4 12 6 12 9.6M14.1 13.2c3.1 1.8 5.9 1.4 5.6 3.3-1.9.7-2.5-1.5-5.6-3.3M9.9 13.2c-3.1 1.8-3.7 4-5.6 3.3-.3-1.9 2.5-1.5 5.6-3.3"/>', 'ig-violet'),
    sprout: ico('<path d="M12 21v-8M12 13c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6zM12 11c0-3 2-5 5.5-5 0 3-2 5-5.5 5"/>', 'ig-warm'),
    bulb: ico('<path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 013.6 10.8c-.7.5-1.1 1.3-1.1 2.2h-5c0-.9-.4-1.7-1.1-2.2A6 6 0 0112 3z"/>', 'ig-gold'),
    target: ico('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2"/>', 'ig-bio'),
    trophy: ico('<path d="M8 4h8v5a4 4 0 01-8 0V4zM8 5H5a3 3 0 003 4M16 5h3a3 3 0 01-3 4M12 13v4M9 21h6M10 17h4"/>', 'ig-gold'),
    hand: ico('<path d="M8 12V6.5a1.5 1.5 0 013 0V11m0-5.5v-1a1.5 1.5 0 013 0V11m0-4.5a1.5 1.5 0 013 0V13m-9-1l-1.8-1.8a1.4 1.4 0 00-2 2L9 17.5A5.5 5.5 0 0014.5 21h1a4.5 4.5 0 004.5-4.5V13"/>', 'ig-bio'),
    tap: ico('<path d="M10 11V5.5a1.5 1.5 0 013 0V11m0-1.5a1.5 1.5 0 013 0V12m0-1a1.5 1.5 0 013 0v4a5.5 5.5 0 01-5.5 5.5h-1A5.5 5.5 0 017 17l-1.6-2.7a1.4 1.4 0 012.3-1.6L10 15"/>', 'ig-bio'),
    puzzle: ico('<path d="M10 4h4v3a1.7 1.7 0 102.6 1.4c0-.5-.2-1-.6-1.4H20v4h-3a1.7 1.7 0 100 2.6c.5 0 1-.2 1.4-.6H20v4h-4v-3a1.7 1.7 0 10-2.6 1.4c.5 0 1-.2 1.4-.6H10v3H6v-4H5.6a1.7 1.7 0 111.4-2.6H10V8H8.6A1.7 1.7 0 1110 5.4V4z"/>', 'ig-violet'),
    cube: ico('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5"/>', 'ig-bio'),
    lock: ico('<path d="M7 11V8a5 5 0 0110 0v3M6 11h12v9H6v-9z"/>', 'ig-gold'),
    check: ico('<path d="M4.5 12.5l5 5L20 7"/>', 'ig-bio'),
    book: ico('<path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5v-15zM4 18a2.5 2.5 0 012.5-2.5H20"/>', 'ig-bio'),
    flag: ico('<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>', 'ig-warm'),
    /* волна 13: иконки для новых фактов (п.213) */
    membrane: ico('<circle cx="12" cy="12" r="8.5"/><path d="M6 8.5c2-1.6 4-1.6 6 0s4 1.6 6 0M6 15.5c2-1.6 4-1.6 6 0s4 1.6 6 0"/>', 'ig-bio'),
    recycle: ico('<path d="M7 8l2-3h6l2 3M7 8l-3 5 2.5 3M7 8h5M17 8l3 5-2 4M17 8l-2.5 4M6.5 16l-1 3h5l1.5-2.5M17 17l2-4-3-1M17 17h-5"/>', 'ig-lime'),
    bridge: ico('<path d="M3 14c3-5 15-5 18 0M3 14v6M21 14v6M8 11v9M16 11v9"/>', 'ig-bio'),
    net: ico('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 2.5 3 14.5 0 17M12 3.5c-3 2.5-3 14.5 0 17"/>', 'ig-bio'),
    shield: ico('<path d="M12 3.5 19 6v5.5c0 4.6-3 8-7 9.5-4-1.5-7-4.9-7-9.5V6l7-2.5z"/><path d="M9.5 12l2 2 3.5-3.8"/>', 'ig-lime'),
    factory: ico('<path d="M4 20V9l5 3V9l5 3V9l5 3v8H4zM4 20h16M7 17h2M12 17h2M17 17h2"/>', 'ig-warm'),
    box: ico('<path d="M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8"/>', 'ig-bio'),
    egg: ico('<path d="M12 3.5s6 6.5 6 10.5a6 6 0 01-12 0C6 10 12 3.5 12 3.5z"/>', 'ig-gold'),
    virus: ico('<circle cx="12" cy="12" r="5.5"/><path d="M12 6.5V3M12 21v-3.5M6.5 12H3M21 12h-3.5M8 8L5.5 5.5M18.5 18.5L16 16M16 8l2.5-2.5M5.5 18.5L8 16"/><circle cx="10.5" cy="11" r="1"/><circle cx="14" cy="13.5" r="1"/>', 'ig-violet'),
    potato: ico('<ellipse cx="12" cy="12" rx="8" ry="6.5" transform="rotate(-20 12 12)"/><circle cx="9" cy="10" r=".8"/><circle cx="14" cy="13" r=".8"/><circle cx="12" cy="15" r=".8"/>', 'ig-gold'),
    paw: ico('<circle cx="8" cy="8" r="2"/><circle cx="16" cy="8" r="2"/><circle cx="5" cy="13" r="1.7"/><circle cx="19" cy="13" r="1.7"/><path d="M12 11.5c2.5 0 4.5 2 4.5 4.2 0 1.6-1.2 2.8-2.8 2.8h-3.4c-1.6 0-2.8-1.2-2.8-2.8 0-2.2 2-4.2 4.5-4.2z"/>', 'ig-warm'),
    switch: ico('<rect x="4" y="7" width="16" height="10" rx="5"/><circle cx="15" cy="12" r="2.6"/>', 'ig-gold'),
    shuffle: ico('<path d="M4 7h4l8 10h4M4 17h4l2.5-3M14.5 10L16 7h4M18 4l3 3-3 3M18 14l3 3-3 3"/>', 'ig-violet'),
    copy: ico('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>', 'ig-bio'),
    search: ico('<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>', 'ig-bio'),
    dice: ico('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.3"/><circle cx="15" cy="15" r="1.3"/><circle cx="15" cy="9" r="1.3"/><circle cx="9" cy="15" r="1.3"/>', 'ig-violet'),
    off: ico('<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>', 'ig-violet'),
    clock: ico('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>', 'ig-bio'),
    syringe: ico('<path d="M17 3l4 4M19 5l-9.5 9.5-4 1 1-4L16 2M6 14l-3 3 4 4 3-3M9 11l4 4"/>', 'ig-lime'),
    scissors: ico('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8.2 7.6L20 19M8.2 16.4L20 5"/>', 'ig-violet'),
    twins: ico('<circle cx="8" cy="7" r="3"/><circle cx="16" cy="7" r="3"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M11 20c0-3 2.2-5 5-5s5 2 5 5"/>', 'ig-bio'),
    coin: ico('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.5c0-1.1 1.1-2 2.5-2s2.5.9 2.5 2-1 1.8-2.5 2.2-2.5 1.1-2.5 2.3 1.1 2 2.5 2 2.5-.9 2.5-2"/>', 'ig-gold'),
    hourglass: ico('<path d="M6 3h12M6 21h12M8 3v3c0 3 8 3 8 6s-8 3-8 6v3M16 3v3c0 3-8 3-8 6s8 3 8 6v3"/>', 'ig-gold'),
    fire: ico('<path d="M12 3.5s5.5 5 5.5 9.5a5.5 5.5 0 01-11 0c0-2 1-3.8 2.2-5.2.3 1.2 1 2.2 2 2.7-.3-2.4.3-5 1.3-7z"/>', 'ig-warm'),
    bread: ico('<path d="M4 12a4 4 0 014-7c1.5 0 2.5.7 4 .7S14.5 5 16 5a4 4 0 014 7v7H4v-7z"/><path d="M8 12v4M12 12v4M16 12v4"/>', 'ig-gold'),
    pill: ico('<rect x="4" y="10" width="10" height="10" rx="2.5" transform="rotate(-45 9 15)"/><path d="M6.5 11.5l5 5"/>', 'ig-lime'),
    cup: ico('<path d="M6 4h12v6a6 6 0 01-12 0V4zM6 6H3.5a2.5 2.5 0 000 5H6M18 6h2.5a2.5 2.5 0 010 5H18M8 20h8M10 16v4M14 16v4"/>', 'ig-gold'),
    cheese: ico('<path d="M3 16a9 5 0 0118 0v2H3v-2z"/><circle cx="8" cy="15" r="1"/><circle cx="14" cy="14" r="1.3"/><circle cx="18" cy="15.5" r=".8"/>', 'ig-gold'),
    wave: ico('<path d="M2 12c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2 5 0M2 17c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2 5 0"/>', 'ig-bio'),
    root: ico('<path d="M12 3v7M12 10c-4 1-7 4-7 9M12 10c4 1 7 4 7 9M12 10c-1.5 3-1.5 6 0 9M12 10c1.5 3 1.5 6 0 9"/>', 'ig-lime'),
    bubbles: ico('<circle cx="8" cy="9" r="4"/><circle cx="16" cy="15" r="3"/><circle cx="13" cy="6" r="1.6"/>', 'ig-bio'),
    choco: ico('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16M15 4v16"/>', 'ig-warm'),
    snow: ico('<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M12 3l-2 2M12 3l2 2M12 21l-2-2M12 21l2-2"/>', 'ig-bio'),
    nose: ico('<path d="M12 4c0 5-3 7-3 10a3.5 3.5 0 007 0c0-1.5-1-2.5-1-4M9 18h6"/>', 'ig-warm'),
    heart: ico('<path d="M12 20.5S4 15.3 4 9.9C4 7 6.2 5 8.7 5c1.4 0 2.6.7 3.3 1.8C12.7 5.7 13.9 5 15.3 5 17.8 5 20 7 20 9.9c0 5.4-8 10.6-8 10.6z"/>', 'ig-warm'),
    drop: ico('<path d="M12 3.5s6 6.2 6 10.4a6 6 0 01-12 0C6 9.7 12 3.5 12 3.5z"/>', 'ig-bio'),
    bone: ico('<path d="M7.2 4a2.8 2.8 0 00-2.7 3.5c.2.6.6 1.1 1.1 1.4-.5.6-.7 1.3-.7 2.1A2.8 2.8 0 009.3 12l7.5-7.5A2.8 2.8 0 0121 7.2c0 1.5-1.2 2.8-2.7 2.8-.3 0-.7-.1-1-.2L9.8 17.3c.1.3.2.7.2 1A2.8 2.8 0 017.2 21a2.8 2.8 0 01-2.8-2.8c0-.3 0-.7.1-1-.4.1-.7.1-1 .1A2.8 2.8 0 01.8 14.5"/>', 'ig-gold'),
    moon: ico('<path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/>', 'ig-violet'),
    skin: ico('<path d="M5.5 4.5h13v9c0 3.3-2.9 6-6.5 6s-6.5-2.7-6.5-6v-9z"/><path d="M8.5 9.5c.8-.8 1.7-.8 2.4 0 .8.8 1.7.8 2.4 0 .8-.8 1.7-.8 2.4 0"/>', 'ig-warm'),
    stomach: ico('<path d="M8 3.5v3c0 2.6 1.4 4 4 4.5 3.2.6 5.5 2.6 5.5 5.5 0 2.8-2.3 4.5-5 4.5-4.5 0-8.5-3.5-8.5-8.5V3.5h4z"/>', 'ig-warm'),
    liver: ico('<path d="M3.5 8.5C3.5 6 6 4.5 9 4.5h5.5c3.4 0 6 2 6 4.8 0 1.2-.6 2.3-1.7 2.8-3.6 1.7-5.3 3.4-6.3 5.9-.4.9-1.3 1.5-2.3 1.5-2 0-3.2-2-3.7-4.2C5.5 14 3.5 11 3.5 8.5z"/>', 'ig-warm'),
    kidney: ico('<path d="M12 4.5c4.5 0 7.5 2.8 7.5 6.7 0 2.4-1.5 3.8-3.4 3.8-1.6 0-2.4-1-3-2-.4.9-1 1.5-1.1 2.5-.3 2.2-1.5 4-3.5 4C6 19.5 4.5 17 4.5 13.5c0-5 3.4-9 7.5-9z"/><path d="M12 7.5v4"/>', 'ig-bio'),
    smile: ico('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/>', 'ig-gold'),
    bubble: ico('<path d="M4 6h16v10H9l-4 4v-4H4V6z"/>', 'ig-violet'),
    eye: ico('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/><circle cx="13.1" cy="10.9" r="1"/>', 'ig-violet'),
    ear: ico('<path d="M9 20c0-2-2-3-2-6a5.5 5.5 0 0111 0c0 2-1.5 3-2.5 4.5S14 21 12 21M9.5 9.5a3.5 3.5 0 017 0c0 1.5-1.5 2-2.5 3"/>', 'ig-gold'),
    bug: ico('<circle cx="12" cy="9" r="4"/><path d="M9 6.5L7.5 4.5M15 6.5l1.5-2M12 13v7M8 11l-4-1.5M8 14l-3.5 2M16 11l4-1.5M16 14l3.5 2"/><path d="M9.5 9.5h5"/>', 'ig-lime'),
    bird: ico('<path d="M20.5 6.5c-.6.3-1.2.5-1.9.6A3.3 3.3 0 0020 5.2c-.6.4-1.4.7-2.1.8a3.3 3.3 0 00-5.7 3C9.3 8.8 6.7 7.4 5 5.3c-.9 1.6-.5 3.6 1 4.7-.5 0-1-.2-1.5-.4 0 1.6 1.1 3 2.7 3.3-.5.2-1 .2-1.5.1.4 1.4 1.7 2.3 3.2 2.3A6.7 6.7 0 014 16.7c1.5 1 3.2 1.5 5 1.5 6.1 0 9.4-5 9.4-9.4v-.4c.7-.5 1.2-1.1 1.6-1.9z"/>', 'ig-bio')
  };
  window.BIO_ICONS = ICONS;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* п.183: тексты моделей могут нести <span lang="en"> у латинских терминов —
     экранируем всё, кроме разрешённого <span lang="en">…</span> */
  function escLang(s) {
    var safe = String(s).replace(/<span lang="en">([\s\S]*?)<\/span>/g, '\x00span\x01$1\x00/span\x01');
    safe = esc(safe);
    return safe.replace(/\x00span\x01/g, '<span lang="en">').replace(/\x00\/span\x01/g, '</span>');
  }

  /* ---------- пустое состояние с SVG-иллюстрацией (п.13) ---------- */
  function emptyState(title, text) {
    return '<div class="empty-state">' +
      '<svg viewBox="0 0 96 96" fill="none" aria-hidden="true">' +
      '<circle cx="44" cy="44" r="24" stroke="var(--mint)" stroke-width="3" opacity=".55"/>' +
      '<path d="M61 61l14 14" stroke="var(--mint)" stroke-width="4" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M36 44c2-6 8-10 14-10" stroke="var(--cyan)" stroke-width="3" stroke-linecap="round" opacity=".8"/>' +
      '<circle cx="74" cy="22" r="3" fill="var(--violet)" opacity=".6"/>' +
      '<circle cx="20" cy="68" r="2.5" fill="var(--violet)" opacity=".5"/>' +
      '</svg><b>' + esc(title) + '</b><span>' + esc(text) + '</span></div>';
  }

  /* ---------- блок ошибки с кнопкой «Повторить» (п.14) ---------- */
  function removeLoadError() {
    var old = document.querySelector('.load-error');
    if (old) old.remove();
  }
  function showLoadError(title, text, onRetry) {
    removeLoadError();
    var host = $('canvasWrap');
    if (!host) return;
    var card = document.createElement('div');
    card.className = 'load-error';
    card.innerHTML = '<b>' + esc(title) + '</b><p>' + esc(text) + '</p>' +
      '<button type="button" class="btn btn-ghost btn-small" data-retry>Повторить</button>';
    card.addEventListener('click', function (e) {
      if (e.target.closest('[data-retry]')) { removeLoadError(); if (onRetry) onRetry(); }
    });
    host.appendChild(card);
  }

  /* ---------- тема: авто / светлая / тёмная (пп. 2–3) ---------- */
  var THEME_KEY = 'biolab.theme.v1';
  var themeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function getThemeMode() {
    try {
      var m = localStorage.getItem(THEME_KEY);
      if (m === 'light' || m === 'dark') return m;
    } catch (e) {}
    return 'auto';
  }
  function resolvedTheme() {
    var mode = getThemeMode();
    if (mode !== 'auto') return mode;
    return themeMedia && themeMedia.matches ? 'dark' : 'light';
  }
  var THEME_TIPS = { auto: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная' };
  function applyTheme() {
    var mode = getThemeMode();
    var eff = resolvedTheme();
    document.documentElement.setAttribute('data-theme', eff);
    var btn = $('themeToggle');
    if (btn) {
      btn.setAttribute('data-mode', mode);
      btn.setAttribute('data-tip', THEME_TIPS[mode]);
      btn.setAttribute('aria-label', 'Переключить тему. ' + THEME_TIPS[mode]);
    }
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].removeAttribute('media');
    if (metas[0]) metas[0].setAttribute('content', eff === 'dark' ? '#0b1220' : '#fbfcfe');
  }
  function initTheme() {
    applyTheme();
    var btn = $('themeToggle');
    if (btn) btn.addEventListener('click', function () {
      var order = ['auto', 'light', 'dark'];
      var cur = getThemeMode();
      var next = order[(order.indexOf(cur) + 1) % order.length];
      try {
        if (next === 'auto') localStorage.removeItem(THEME_KEY);
        else storageSet(THEME_KEY, next);
      } catch (e) {}
      applyTheme();
      showToast(next === 'auto' ? 'Тема следит за настройками системы' :
        (next === 'dark' ? 'Включена тёмная тема' : 'Включена светлая тема'));
    });
    if (themeMedia) {
      var onChange = function () { if (getThemeMode() === 'auto') applyTheme(); };
      if (themeMedia.addEventListener) themeMedia.addEventListener('change', onChange);
      else if (themeMedia.addListener) themeMedia.addListener(onChange);
    }
  }

  /* ---------- пп.174/175: режимы доступности — крупный шрифт и высокая контрастность.
     Классы на html поверх токенов темы; persist в biolab.a11y.v1 (строка флагов через запятую).
     Применение до первой отрисовки — в инлайн-скрипте в head; здесь только тумблеры. ---------- */
  var A11Y_KEY = 'biolab.a11y.v1';
  function getA11yFlags() {
    try { return (localStorage.getItem(A11Y_KEY) || '').split(',').filter(Boolean); }
    catch (e) { return []; }
  }
  function setA11yFlag(flag, on) {
    var flags = getA11yFlags();
    var idx = flags.indexOf(flag);
    if (on && idx < 0) flags.push(flag);
    if (!on && idx >= 0) flags.splice(idx, 1);
    try { storageSet(A11Y_KEY, flags.join(',')); } catch (e) {}
    document.documentElement.classList.toggle(flag, !!on);
  }
  function initA11yToggles() {
    var fontBtn = $('fontToggle'), contrastBtn = $('contrastToggle');
    if (fontBtn) {
      var syncFont = function () {
        var on = document.documentElement.classList.contains('font-large');
        fontBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      };
      syncFont();
      fontBtn.addEventListener('click', function () {
        var on = !document.documentElement.classList.contains('font-large');
        setA11yFlag('font-large', on);
        syncFont();
        showToast(on ? 'Крупный шрифт включён' : 'Обычный шрифт');
      });
    }
    if (contrastBtn) {
      var syncContrast = function () {
        var on = document.documentElement.classList.contains('high-contrast');
        contrastBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      };
      syncContrast();
      contrastBtn.addEventListener('click', function () {
        var on = !document.documentElement.classList.contains('high-contrast');
        setA11yFlag('high-contrast', on);
        syncContrast();
        showToast(on ? 'Высокая контрастность включена' : 'Обычная контрастность');
      });
    }
  }

  /* ---------- п.177: фокус-ловушка для диалогов ----------
     Tab ходит по кругу внутри контейнера и не выходит наружу;
     при закрытии фокус возвращается на кнопку-открыватель.
     Esc закрывают собственные обработчики диалогов (они уже есть).
     Возвращает { release }: снять ловушку и вернуть фокус. */
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  window.__bioFocusTrap = function (container) {
    var opener = document.activeElement;
    function onKeydown(e) {
      if (e.key !== 'Tab') return;
      var items = container.querySelectorAll(FOCUSABLE);
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    container.addEventListener('keydown', onKeydown);
    return {
      release: function () {
        container.removeEventListener('keydown', onKeydown);
        if (opener && opener.focus && document.contains(opener)) opener.focus();
      }
    };
  };
  /* фокус внутрь диалога: сама карточка (tabindex=-1), чтобы скринридер прочитал заголовок */
  window.__bioFocusDialog = function (card) {
    if (!card) return;
    card.setAttribute('tabindex', '-1');
    card.focus({ preventScroll: true });
  };

  /* ---------- скролл-эффекты: компактная шапка (п.9), прогресс чтения (п.10), кольцо «наверх» (п.15) ---------- */
  function initScrollFx() {
    var header = document.querySelector('.site-header');
    var bar = $('readProgressBar');
    var toTop = $('toTop');
    var ring = $('toTopRing');
    var pending = false;
    function update() {
      pending = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (header) header.classList.toggle('is-scrolled', y > 8);
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, y / max) : 0;
      if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
      if (toTop) toTop.classList.toggle('is-show', y > 480);
      if (ring) ring.style.setProperty('--ring', (113.1 * (1 - p)).toFixed(1));
    }
    window.addEventListener('scroll', function () {
      if (!pending) { pending = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
    if (toTop) toTop.addEventListener('click', function () {
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    });
  }

  /* ---------- экран приветствия (п.24): один раз, флаг в localStorage ---------- */
  var WELCOME_KEY = 'biolab.welcome.v1';
  function initWelcome() {
    var wl = $('welcome');
    if (!wl) return;
    var seen = false;
    try { seen = localStorage.getItem(WELCOME_KEY) === '1'; } catch (e) {}
    if (seen) return;
    function close() {
      wl.classList.remove('is-open');
      storageSet(WELCOME_KEY, '1');
      if (wl.__trap) { wl.__trap.release(); wl.__trap = null; }
      setTimeout(function () { wl.hidden = true; }, 320);
    }
    wl.hidden = false;
    /* п.177: фокус-ловушка в приветствии */
    wl.__trap = window.__bioFocusTrap ? window.__bioFocusTrap(wl) : null;
    var wlCard = wl.querySelector('.welcome-card');
    if (window.__bioFocusDialog && wlCard) window.__bioFocusDialog(wlCard);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { wl.classList.add('is-open'); });
    });
    wl.addEventListener('click', function (e) {
      if (e.target.closest('#welcomeGo') || e.target.closest('[data-welcome-close]')) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && wl.classList.contains('is-open')) close();
    });
  }

  /* ---------- состояние и прогресс ---------- */
  /* п.176: при системном запрете анимаций автовращение не включается вовсе */
  var state = { modelId: MODELS.length ? MODELS[0].id : null, selectedId: null, selectedIdx: -1, studied: {}, quizBest: 0, labels: false, autoRotate: motionOk(), isolateId: null, preset: 'all' };
  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        state.studied = (d.parts && typeof d.parts === 'object') ? d.parts : {};
        state.quizBest = Number(d.quizBest) || 0;
      }
    } catch (e) {}
  }
  function saveProgress() {
    storageSet(STORAGE_KEY, JSON.stringify({ parts: state.studied, quizBest: state.quizBest }));
  }

  /* ---------- сборка моделей ---------- */
  var builtById = {};
  MODELS.forEach(function (m) {
    try { builtById[m.id] = m.build(); }
    catch (err) { console.error('Ошибка сборки модели ' + m.id, err); builtById[m.id] = { parts: [], animate: function () {} }; }
    if (builtById[m.id] && builtById[m.id].animate && !m.animate) m.animate = builtById[m.id].animate;
  });
  /* волна 2: индекс поиска читает части моделей отсюда */
  window.__bioModelParts = builtById;

  /* ---------- п.224: анимированный фавикон во время загрузки GLB ----------
     Chrome не анимирует SVG-фавиконы, поэтому рисуем 2 кадра на canvas
     (дуга на разных углах) и переключаем их интервалом; после загрузки
     возвращаем обычный favicon.svg. */
  var faviconTimer = null;
  function setFaviconFrame(angle) {
    try {
      var c = document.createElement('canvas'); c.width = 64; c.height = 64;
      var x = c.getContext('2d'); if (!x) return;
      x.clearRect(0, 0, 64, 64);
      x.strokeStyle = '#5b8def'; x.lineWidth = 7; x.lineCap = 'round';
      x.beginPath(); x.arc(32, 32, 22, angle, angle + Math.PI * 1.35); x.stroke();
      x.fillStyle = '#a78bfa';
      x.beginPath(); x.arc(32, 32, 9, 0, Math.PI * 2); x.fill();
      var link = document.querySelector('link[rel="icon"]');
      if (link) link.href = c.toDataURL('image/png');
    } catch (e) { /* canvas может быть запрещён политикой — просто не анимируем */ }
  }
  function faviconLoading(on) {
    var link = document.querySelector('link[rel="icon"]');
    if (!link) return;
    if (on) {
      if (faviconTimer) return;
      var frame = 0;
      setFaviconFrame(0);
      faviconTimer = setInterval(function () {
        frame = 1 - frame;
        setFaviconFrame(frame ? Math.PI * 0.65 : 0);
      }, 260);
    } else {
      if (!faviconTimer) return;
      clearInterval(faviconTimer); faviconTimer = null;
      link.href = 'favicon.svg';
    }
  }

  /* ---------- реалистичная анатомия: ленивая загрузка GLB ---------- */
  (function () {
    if (!window.BIO_ANATOMY) return;
    var wrap = $('canvasWrap');
    var skel = null;
    function setState(st, pct, loaded) {
      if (st === 'fetch' || st === 'decode') {
        faviconLoading(true); /* п.224: пока качается/распаковывается — фавикон крутится */
        if (!skel) {
          skel = document.createElement('div');
          skel.className = 'glb-skeleton';
          skel.innerHTML = '<span class="glb-skel-text"></span>' +
            '<span class="glb-skel-bar"><i></i></span>' +
            '<span class="skel w80"></span><span class="skel w60"></span><span class="skel w40"></span>';
          wrap.appendChild(skel);
        }
        var bar = skel.querySelector('.glb-skel-bar i');
        var barWrap = skel.querySelector('.glb-skel-bar');
        if (st === 'fetch') {
          var txt;
          if (typeof pct === 'number' && pct >= 0) {
            txt = 'Загружаю реальную анатомию… ' + pct + '%'; /* п.83: проценты из Content-Length */
            if (bar) bar.style.width = pct + '%';
            if (barWrap) barWrap.classList.remove('is-unknown');
          } else {
            txt = loaded ? 'Загружаю реальную анатомию… ' + (loaded / 1048576).toFixed(1) + ' МБ'
                         : 'Загружаю реальную анатомию…';
            if (barWrap) barWrap.classList.add('is-unknown');
          }
          skel.querySelector('.glb-skel-text').textContent = txt;
        } else {
          skel.querySelector('.glb-skel-text').textContent = 'Распаковываю…';
          if (bar) bar.style.width = '100%';
          if (barWrap) barWrap.classList.remove('is-unknown');
        }
        return;
      }
      if (st === 'done') {
        faviconLoading(false); /* п.224: загрузка закончилась — возвращаем статичный фавикон */
        if (skel) { skel.remove(); skel = null; }
        removeLoadError();
        return;
      }
      if (st === 'fail') {
        faviconLoading(false); /* п.224: при ошибке тоже гасим анимацию */
        if (skel) { skel.remove(); skel = null; }
        /* п.223: дружелюбная формулировка без технических деталей, кнопка «Повторить» уже в showLoadError */
        showLoadError('Не получилось загрузить модель',
          'Проверь интернет и попробуй ещё раз. Пока показываем упрощённую версию — с ней можно учиться.',
          retryAnatomy);
      }
    }
    function onBuilt(built) {
      builtById.body = built;
      var bodyDef = null;
      for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === 'body') bodyDef = MODELS[i];
      if (bodyDef && built.animate) bodyDef.animate = built.animate;
      setTotal(MODELS.reduce(function (s, m) { return s + learnableParts(m).length; }, 0));
      if (state.modelId === 'body' && window.__bioRenderer && window.__bioRenderer.gl) {
        window.__bioRenderer.setModel(bodyDef, built.parts);
      }
      renderChips(); renderModelHeader(); updateProgressUI(); renderFilterChips();
    }
    function loadAnatomy() {
      window.BIO_ANATOMY.start(onBuilt, setState);
    }
    function retryAnatomy() {
      if (window.BIO_ANATOMY.reset) window.BIO_ANATOMY.reset();
      loadAnatomy();
    }
    /* пп.153/158: GLB больше не качается при старте страницы. Настоящая загрузка —
       когда раздел «Человек» или лаборатория приближается к вьюпорту; наведение на
       пункт «Человек» в навигации запускает prefetch (ответ оседает в кэше SW). */
    var prefetched = false;
    function prefetchGLB() {
      if (prefetched) return;
      prefetched = true;
      if (window.__bioPerfMarks) window.__bioPerfMarks.push({ phase: 'prefetch GLB (hover)', ms: 0 });
      try {
        /* priority может игнорироваться браузером — это мягкая подсказка */
        fetch('assets/anatomy-male.glb', { priority: 'low' }).then(function (r) {
          if (window.__bioPerfMarks) window.__bioPerfMarks.push({ phase: 'prefetch GLB готов', ms: r.status });
        }).catch(function () {});
      } catch (e) {}
    }
    var humanLinks = document.querySelectorAll('a[href="#human"]');
    for (var pi = 0; pi < humanLinks.length; pi++) {
      humanLinks[pi].addEventListener('pointerenter', prefetchGLB);
      humanLinks[pi].addEventListener('pointerdown', prefetchGLB);
    }
    /* первый вызов победит — anatomy.js защищён флагом started */
    window.__bioNearView('human', 'запуск анатомии', loadAnatomy);
    window.__bioNearView('lab', 'запуск анатомии (лаборатория)', loadAnatomy);
  })();
  function currentModel() {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === state.modelId) return MODELS[i];
    return MODELS[0];
  }
  function learnableParts(model) {
    var sc = builtById[model.id];
    return sc ? sc.parts.filter(function (p) { return p.learnable !== false; }) : [];
  }
  var TOTAL = MODELS.reduce(function (s, m) { return s + learnableParts(m).length; }, 0);
  /* счётчики «догоняют» значение за 600мс (п.19) */
  function animateValue(el, to) {
    if (!el) return;
    var from = parseInt(el.textContent, 10) || 0;
    if (from === to) { el.textContent = to; return; }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to; return; }
    var start = null;
    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      el.textContent = to;
    }
    /* мобильный fallback: если rAF не тикает (троттлинг вкладки, фоновый
       запуск, прерванный первый кадр), через 1.2с ставим финальное значение —
       счётчик не может застрять на нуле */
    var guard = setTimeout(finish, 1200);
    function step(ts) {
      if (finished) return;
      if (start === null) start = ts;
      var k = Math.min(1, (ts - start) / 600);
      var eased = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * eased);
      if (k < 1) requestAnimationFrame(step);
      else { finished = true; clearTimeout(guard); }
    }
    requestAnimationFrame(step);
  }
  function updateHeroStats() {
    /* волна 13: число уроков берём из курса, а не из константы */
    var TOTAL_LESSONS_HERO = 0;
    try {
      (window.BIO_COURSE && window.BIO_COURSE.levels || []).forEach(function (lv) { TOTAL_LESSONS_HERO += (lv.lessons || []).length; });
    } catch (e) {}
    if (!TOTAL_LESSONS_HERO) TOTAL_LESSONS_HERO = 23;
    animateValue($('statSteps'), 5);
    animateValue($('statLessonsHero'), TOTAL_LESSONS_HERO);
    animateValue($('statModels'), MODELS.length);
    animateValue($('statStructures'), TOTAL);
  }
  function setTotal(n) { TOTAL = n; updateHeroStats(); }

  function learnedCount() {
    var n = 0;
    MODELS.forEach(function (m) {
      learnableParts(m).forEach(function (p) { if (state.studied[m.id + ':' + p.id]) n++; });
    });
    return n;
  }
  function modelLearnedCount(model) {
    var n = 0;
    learnableParts(model).forEach(function (p) { if (state.studied[model.id + ':' + p.id]) n++; });
    return n;
  }

  /* ---------- тосты (п.11): иконка статуса, автоскрытие 4с, закрытие кликом/свайпом ---------- */
  var toastTimer = null;
  var TOAST_ICONS = {
    info: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 8h.01M12 11.5v4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    success: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8.5 12.5l2.5 2.5 4.5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 7.5v5.5M12 16.5h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  function hideToast() {
    var t = $('toast');
    if (!t) return;
    t.classList.remove('is-show');
    t.classList.add('is-hide');
    clearTimeout(toastTimer);
  }
  function showToast(text, type) {
    var t = $('toast');
    if (!t) return;
    type = TOAST_ICONS[type] ? type : 'info';
    t.innerHTML = '<span class="toast-ico">' + TOAST_ICONS[type] + '</span><span class="toast-text">' + esc(text) + '</span>';
    t.className = 'toast is-show is-' + type;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4000);
  }
  function initToast() {
    var t = $('toast');
    if (!t) return;
    /* закрытие кликом */
    t.addEventListener('click', hideToast);
    /* закрытие свайпом */
    var startY = null;
    t.addEventListener('pointerdown', function (e) { startY = e.clientY; });
    t.addEventListener('pointermove', function (e) {
      if (startY === null) return;
      if (Math.abs(e.clientY - startY) > 24) { startY = null; hideToast(); }
    });
    t.addEventListener('pointerup', function () { startY = null; });
    t.addEventListener('pointercancel', function () { startY = null; });
  }

  /* ---------- звук процессов (п.63): чистые осцилляторы, без аудиофайлов, по умолчанию выкл ---------- */
  var labPrefs = { bg: 'sky', speed: 1, sound: false };
  function loadLabPrefs() {
    try {
      var d = JSON.parse(localStorage.getItem('biolab.lab3.v1') || '{}');
      if (d && typeof d === 'object') {
        if (d.bg === 'sky' || d.bg === 'rose' || d.bg === 'graphite') labPrefs.bg = d.bg;
        if (d.speed >= 0.25 && d.speed <= 2) labPrefs.speed = d.speed;
        labPrefs.sound = !!d.sound;
      }
    } catch (e) {}
  }
  function saveLabPrefs() {
    storageSet('biolab.lab3.v1', JSON.stringify(labPrefs));
  }
  function audioCtx() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!sndCtx) { try { sndCtx = new AC(); } catch (e) { return null; } }
    if (sndCtx.state === 'suspended') { try { sndCtx.resume(); } catch (e) {} }
    return sndCtx;
  }
  var sndCtx = null;
  function playTone(freq, dur, vol, delay, gate) {
    if (gate === undefined) gate = labPrefs.sound;
    if (!gate) return;
    var ac = audioCtx(); if (!ac) return;
    var t0 = ac.currentTime + (delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  /* тихий «тук-тук» сердца в ритме биения модели (цикл 1/1.15 с — из animate тела/сердца) */
  (function heartLoop() {
    var r = window.__bioRenderer;
    var playing = labPrefs.sound && r && r.gl && state.modelId === 'heart' && !r.paused;
    if (playing) {
      playTone(72, 0.12, 0.05, 0);
      playTone(58, 0.14, 0.04, 0.22);
      setTimeout(heartLoop, 870);
    } else setTimeout(heartLoop, 400);
  })();

  /* ---------- обновление прогресса ---------- */
  function updateProgressUI() {
    var done = learnedCount();
    var pct = TOTAL ? Math.round(done / TOTAL * 100) : 0;
    var pc = $('progressCount'), pt = $('progressTotal'), ring = $('progressRing'), pill = $('progressPill');
    animateValue(pc, done);
    animateValue(pt, TOTAL);
    if (ring) ring.style.setProperty('--p', pct);
    if (pill) pill.setAttribute('aria-label', 'Изучено ' + done + ' из ' + TOTAL + ' структур');

    window.__bioTotal = TOTAL;
    window.__bioLabProgress = { done: done, total: TOTAL };
    try {
      document.dispatchEvent(new CustomEvent('biolab:lab-progress', { detail: { done: done, total: TOTAL } }));
    } catch (err) {}
    var tabs = $('modelTabs');
    if (tabs) {
      var btns = tabs.querySelectorAll('.model-tab');
      for (var i = 0; i < btns.length; i++) {
        var m = MODELS[i];
        var all = learnableParts(m).length > 0 && modelLearnedCount(m) === learnableParts(m).length;
        btns[i].classList.toggle('is-done', all);
      }
    }
  }

  /* ---------- вкладки моделей ---------- */
  function renderTabs() {
    var host = $('modelTabs');
    host.innerHTML = MODELS.map(function (m) {
      return '<button type="button" class="model-tab" role="tab" data-model="' + m.id + '" style="--c:' + m.accent + '" aria-selected="false">' +
        '<span class="tab-dot"></span>' + esc(m.tab) + '<span class="tab-check">✓</span></button>';
    }).join('');
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.model-tab');
      if (b) setModel(b.getAttribute('data-model'));
    });
  }
  function syncTabs() {
    var btns = $('modelTabs').querySelectorAll('.model-tab');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-model') === state.modelId;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  /* ---------- п.185: свайп по ленте вкладок листает модели + стрелки ‹ › ----------
     Канвас не трогаем: его горизонтальный свайп вращает модель. Слушаем только ленту. */
  function tabStep(dir) {
    var idx = -1;
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === state.modelId) { idx = i; break; }
    if (idx < 0) return;
    var next = (idx + dir + MODELS.length) % MODELS.length;
    setModel(MODELS[next].id);
    /* активную вкладку — в зону видимости ленты */
    var strip = $('modelTabs');
    var btn = strip && strip.querySelectorAll('.model-tab')[next];
    if (btn && btn.scrollIntoView) btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
  function initTabSwipe() {
    var strip = $('modelTabs');
    if (!strip) return;
    var prev = $('tabPrev'), next = $('tabNext');
    if (prev) prev.addEventListener('click', function () { tabStep(-1); });
    if (next) next.addEventListener('click', function () { tabStep(1); });
    /* свайп по ленте: короткий быстрый жест — перелистнуть модель;
       длинный медленный — обычная прокрутка ленты (не мешаем) */
    var startX = 0, startY = 0, startT = 0, tracking = false;
    strip.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { tracking = false; return; }
      tracking = true;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY; startT = Date.now();
    }, { passive: true });
    strip.addEventListener('touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - startX, dy = t.clientY - startY, dt = Date.now() - startT;
      /* порог: 48px по горизонтали, вертикаль < 40px, быстрее 500мс */
      if (dt < 500 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        tabStep(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  /* ---------- список структур ---------- */
  var partsQuery = '';
  function renderChips() {
    var m = currentModel(), parts = learnableParts(m);
    var host = $('partsList');
    $('partsCount').textContent = modelLearnedCount(m) + ' / ' + parts.length;
    var q = partsQuery.toLowerCase();
    var shown = q ? parts.filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0; }) : parts;
    host.innerHTML = shown.map(function (p) {
      var key = m.id + ':' + p.id;
      var cls = 'part-chip' + (state.studied[key] ? ' is-studied' : '') + (state.selectedId === p.id ? ' is-active' : '');
      return '<button type="button" class="' + cls + '" data-part="' + p.id + '" style="--c:' + p.color + '">' +
        '<span class="chip-dot"></span>' + esc(p.name) + '<span class="chip-check">✓</span></button>';
    }).join('') || emptyState('Ничего не нашлось', 'Попробуй другое слово или очисти поиск.');
  }

  /* ---------- карточка структуры ---------- */
  var sheetTimer = null;
  var cardFollowRaf = null;

  /* позиция карточки у выбранной части: якорь проецируется в экранные
     координаты канваса, карточка ставится рядом с clamp-ом внутрь канваса */
  function placeCardAtPart() {
    var sheet = $('partSheet');
    var wrap = $('canvasWrap');
    if (!sheet || !wrap) return;
    var renderer = window.__bioRenderer;
    var idx = state.selectedIdx;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var cw = sheet.offsetWidth || 380, ch = sheet.offsetHeight || 300;

    if (!renderer || !renderer.gl || idx < 0) { placeCardDefault(sheet, w, h); return; }
    var a = renderer.getAnchorScreen(idx);
    if (!a) { placeCardDefault(sheet, w, h); return; }

    var margin = 14, gap = 18;
    /* ставим карточку слева или справа от точки — где больше места */
    var left;
    if (a.x + gap + cw + margin <= w) left = a.x + gap;
    else if (a.x - gap - cw - margin >= 0) left = a.x - gap - cw;
    else left = Math.max(margin, Math.min(a.x - cw / 2, w - cw - margin));
    var top = Math.max(margin, Math.min(a.y - ch / 2, h - ch - margin));
    sheet.style.left = Math.round(left) + 'px';
    sheet.style.top = Math.round(top) + 'px';
    sheet.style.bottom = 'auto';
  }

  function placeCardDefault(sheet, w, h) {
    /* фолбэк без 3D: у правого края, как раньше — снизу слева */
    sheet.style.left = '14px';
    sheet.style.top = 'auto';
    sheet.style.bottom = '14px';
  }

  /* карточка следует за вращающейся частью — плавно, без дёрганья */
  function startCardFollow() {
    if (cardFollowRaf) return;
    var last = 0;
    function step(now) {
      cardFollowRaf = null;
      if (!$('partSheet') || !$('partSheet').classList.contains('is-open')) return;
      if (now - last > 66) { last = now; placeCardAtPart(); }
      cardFollowRaf = requestAnimationFrame(step);
    }
    cardFollowRaf = requestAnimationFrame(step);
  }

  function stopCardFollow() {
    if (cardFollowRaf) { cancelAnimationFrame(cardFollowRaf); cardFollowRaf = null; }
  }

  function sheetHide() {
    var sheet = $('partSheet');
    var wrap = $('canvasWrap');
    if (!sheet) return;
    sheet.classList.remove('is-open');
    sheet.setAttribute('aria-hidden', 'true');
    if (wrap) wrap.classList.remove('sheet-open');
    stopCardFollow();
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(function () { sheet.hidden = true; }, 320);
  }

  /* ---------- п.186: свайп вниз по ручке закрывает шторку (порог ~60px) ---------- */
  function bindSheetSwipe(sheetEl, onClose) {
    if (!sheetEl) return;
    var startY = 0, startX = 0, active = false;
    var grab = sheetEl.querySelector('.sheet-grabber') || sheetEl;
    grab.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { active = false; return; }
      active = true;
      startY = e.touches[0].clientY; startX = e.touches[0].clientX;
    }, { passive: true });
    grab.addEventListener('touchmove', function (e) {
      if (!active) return;
      var dy = e.touches[0].clientY - startY;
      if (dy > 0) sheetEl.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    grab.addEventListener('touchend', function (e) {
      if (!active) return;
      active = false;
      var t = e.changedTouches[0];
      var dy = t ? t.clientY - startY : 0;
      var dx = t ? t.clientX - startX : 0;
      sheetEl.style.transform = '';
      /* вниз ≥60px и без большого горизонтального увода */
      if (dy >= 60 && dy > Math.abs(dx) * 1.5) onClose();
    }, { passive: true });
    grab.addEventListener('touchcancel', function () { active = false; sheetEl.style.transform = ''; }, { passive: true });
  }

  function sheetShow() {
    var sheet = $('partSheet');
    var wrap = $('canvasWrap');
    if (!sheet) return;
    clearTimeout(sheetTimer);
    sheet.hidden = false;
    sheet.setAttribute('aria-hidden', 'false');
    if (wrap) wrap.classList.add('sheet-open');
    placeCardAtPart();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        sheet.classList.add('is-open');
        placeCardAtPart();
        startCardFollow();
      });
    });
  }

  function ensureStageInView() {
    var wrap = $('canvasWrap');
    if (!wrap) return;
    var r = wrap.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight + 20) {
      wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  /* п.79: миниатюра «до» — кадр перед изоляцией; клик возвращает всё */
  var isoShotUrl = null;
  function captureIsoBefore() {
    var r = window.__bioRenderer, thumb = $('isoThumb');
    if (!r || !r.gl || !thumb) return;
    r.snapshot(function (blob) {
      if (!blob || !state.isolateId) return; /* изоляцию уже сняли — кадр не нужен */
      if (isoShotUrl) URL.revokeObjectURL(isoShotUrl);
      isoShotUrl = URL.createObjectURL(blob);
      thumb.src = isoShotUrl;
      thumb.hidden = false;
    });
  }
  function hideIsoBefore() {
    var thumb = $('isoThumb');
    if (thumb) thumb.hidden = true;
    if (isoShotUrl) { URL.revokeObjectURL(isoShotUrl); isoShotUrl = null; }
  }
  function reRenderSelectedCard() {
    if (!state.selectedId) return;
    var m = currentModel(), parts = learnableParts(m);
    for (var i = 0; i < parts.length; i++) if (parts[i].id === state.selectedId) { renderInfo(parts[i]); break; }
  }

  /* п.77: «учить в курсе» — только там, где в курсе есть реально подходящий урок
     (l4-2 «Нейрон: электричество внутри нас», l4-3 «От клетки к организму»);
     остальным структурам ссылка не показывается */
  var COURSE_MAP = {
    brain: 'l4-2', cerebellum: 'l4-2', brainstem: 'l4-2', spinalcord: 'l4-2', nerves: 'l4-2',
    heart: 'l4-3', aorta: 'l4-3', carotids: 'l4-3', venacava: 'l4-3', lungs: 'l4-3', trachea: 'l4-3',
    stomach: 'l4-3', liver: 'l4-3', intestines: 'l4-3', kidneys: 'l4-3', spine: 'l4-3', femur: 'l4-3'
  };
  var COURSE_TITLES = { 'l4-2': 'Нейрон: электричество внутри нас', 'l4-3': 'От клетки к организму' };

  function renderInfo(part) {
    var body = $('partSheetBody');
    if (!body) return;
    if (!part) { sheetHide(); return; }
    /* п.173: скринридер объявляет выбранную структуру */
    var live = $('partA11yLive');
    if (live) live.textContent = 'Выбрана структура: ' + part.name + (part.tag ? ' — ' + part.tag : '');
    var m = currentModel(), parts = learnableParts(m);
    var idx = -1;
    for (var i = 0; i < parts.length; i++) if (parts[i].id === part.id) { idx = i; break; }
    var studied = !!state.studied[state.modelId + ':' + part.id];
    var sheet = $('partSheet');
    if (sheet) sheet.style.setProperty('--pc', part.color || '#7cf29b');
    var courseId = state.modelId === 'body' ? COURSE_MAP[part.id] : null;
    var shotIco = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="13" r="3" stroke="currentColor" stroke-width="2"/></svg>';
    body.innerHTML =
      '<img class="ps-shot" id="psShot" alt="Кадр текущего ракурса" hidden>' +
      '<div class="ps-head">' +
        '<span class="info-kicker" style="--c:' + part.color + '"><i></i>' + esc(part.tag || 'Структура') + '</span>' +
        '<span class="ps-count">' + (studied ? '✓ ' : '') + (idx + 1) + ' / ' + parts.length + '</span>' +
      '</div>' +
      '<h4 class="info-title">' + esc(part.name) + '</h4>' +
      '<p class="info-desc">' + esc(part.desc) + '</p>' +
      '<div class="info-block"><div class="info-label">Какую работу выполняет</div><div class="info-text">' + esc(part.func) + '</div></div>' +
      '<div class="fact-box"><span class="fact-ico">' + ICONS.bulb + '</span><div><b>Это интересно</b>' + escLang(part.fact) + '</div></div>' +
      '<div class="ps-actions">' +
        '<button type="button" class="ps-nav ps-isolate" data-ps-isolate>Показать отдельно</button>' +
        '<button type="button" class="ps-nav ps-showall" data-ps-showall hidden>Показать всё</button>' +
        '<button type="button" class="ps-nav ps-target" data-ps-target title="Центрировать камеру на структуре">' + shotIco + ' Центр</button>' +
        /* волна 16 (п.254): hash-ссылка на модель и структуру */
        '<button type="button" class="ps-nav ps-link" data-ps-copylink title="Скопировать ссылку — откроет эту модель и структуру">🔗 Ссылка на структуру</button>' +
        /* волна 16 (п.257): карточка структуры в PNG */
        '<button type="button" class="ps-nav ps-save" data-ps-savecard title="Сохранить карточку структуры картинкой">⬇ Сохранить карточку</button>' +
      '</div>' +
      (courseId ? '<button type="button" class="ps-course" data-ps-course="' + courseId + '" title="' + esc(COURSE_TITLES[courseId] || '') + '">Учить в курсе →</button>' : '') +
      '<div class="ps-foot">' +
        '<button type="button" class="ps-nav ps-prev" data-ps-prev aria-label="Предыдущая структура">←</button>' +
        '<button type="button" class="ps-nav ps-next" data-ps-next>Следующая структура →</button>' +
      '</div>';
    var r = window.__bioRenderer;
    var isoBtn = body.querySelector('[data-ps-isolate]');
    var allBtn = body.querySelector('[data-ps-showall]');
    if (isoBtn && allBtn) {
      var iso = state.isolateId === part.id;
      isoBtn.hidden = iso || !(r && r.gl);
      allBtn.hidden = !iso;
    }
    body.scrollTop = 0;
    sheetShow();
    /* п.76: маленький кадр текущего ракурса сверху карточки */
    var r3 = window.__bioRenderer;
    var shot = body.querySelector('#psShot');
    if (shot && r3 && r3.gl) {
      var token = part.id;
      r3.snapshot(function (blob) {
        if (!blob || state.selectedId !== token) return;
        if (shot._url) URL.revokeObjectURL(shot._url);
        shot._url = URL.createObjectURL(blob);
        shot.src = shot._url;
        shot.hidden = false;
      });
    }
  }

  function partStep(dir) {
    var m = currentModel(), parts = learnableParts(m);
    if (!parts.length) return;
    var idx = -1;
    for (var i = 0; i < parts.length; i++) if (parts[i].id === state.selectedId) { idx = i; break; }
    if (idx < 0) idx = 0;
    else idx = (idx + dir + parts.length) % parts.length;
    selectPartById(parts[idx].id);
  }

  /* ================= волна 16: шаринг и режимы ================= */

  /* ---------- п.254: hash-ссылки на модель и структуру (#lab/heart/aorta) ---------- */
  var labHashApplying = false; /* применение ссылки не должно само создавать записи истории */
  var demoActive = false;      /* демо-режим переключает модели без засорения истории */

  function parseLabHash(hash) {
    if (!hash || hash.indexOf('lab/') !== 0) return null;
    var seg = hash.slice(4).split('/');
    return { model: seg[0] || null, part: seg[1] || null };
  }
  function labHashSync() {
    if (labHashApplying || demoActive || !state.modelId) return;
    var h = 'lab/' + state.modelId + (state.selectedId ? '/' + state.selectedId : '');
    if (location.hash.slice(1) === h) return;
    history.pushState(null, '', '#' + h);
  }
  function findModelById(id) {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i];
    return null;
  }
  function findPartDef(modelId, partId) {
    var m = findModelById(modelId);
    if (!m || !partId) return null;
    var parts = learnableParts(m);
    for (var i = 0; i < parts.length; i++) if (parts[i].id === partId) return parts[i];
    return null;
  }
  function applyLabHash() {
    var link = parseLabHash(location.hash.slice(1));
    if (!link || !findModelById(link.model)) return false;
    if (link.part && !findPartDef(link.model, link.part)) {
      showToast('Структура «' + link.part + '» не найдена — открываю модель', 'error');
      link.part = null;
    }
    labHashApplying = true;
    try { if (state.modelId !== link.model) setModel(link.model); }
    finally { labHashApplying = false; }
    /* камера должна успеть: движок стартует лениво, при появлении #lab на экране */
    if (link.part) {
      var tries = 0;
      (function trySelect() {
        tries++;
        var r = window.__bioRenderer;
        if (r && r.gl) {
          labHashApplying = true;
          try { selectPartById(link.part, true); } finally { labHashApplying = false; }
        } else if (tries < 40) {
          setTimeout(trySelect, 150);
        }
      })();
    } else if (state.selectedId) {
      labHashApplying = true;
      try { onSelect(null); } finally { labHashApplying = false; }
    }
    var lab = document.getElementById('lab');
    if (lab) {
      var rect = lab.getBoundingClientRect();
      if (rect.top < -40 || rect.top > window.innerHeight * 0.5) {
        lab.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    return true;
  }
  function copyStructureLink(modelId, partId) {
    if (!partId) return;
    var url = location.href.split('#')[0].split('?')[0] + '#lab/' + modelId + '/' + partId;
    if (window.__bioCopy) window.__bioCopy(url, function () { showToast('Ссылка на структуру скопирована', 'success'); });
  }

  /* ---------- п.257: карточки в PNG — общий помощник для структур, животных и терминов ---------- */
  function wrapCardText(x, text, left, top, maxW, lineH, font) {
    x.font = font;
    var y = top;
    /* абзацы: строки, разделённые \n, каждая переносится по словам */
    String(text || '').split(/\n/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean);
      var line = '';
      for (var i = 0; i < words.length; i++) {
        var probe = line ? line + ' ' + words[i] : words[i];
        if (x.measureText(probe).width > maxW && line) {
          x.fillText(line, left, y); y += lineH; line = words[i];
        } else line = probe;
      }
      if (line) { x.fillText(line, left, y); y += lineH; }
      y += 6; /* небольшой отступ между абзацами */
    });
    return y;
  }
  window.__bioSaveCardPng = function (opts) {
    if (!opts || !opts.title) return;
    var W = 900, H = 1240, pad = 64;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var x = canvas.getContext('2d');
    /* стиль сайта: светлый фон, акцентная полоса, логотип в шапке */
    x.fillStyle = '#f4f7fb'; x.fillRect(0, 0, W, H);
    x.fillStyle = opts.accent || '#2f9e63';
    x.fillRect(0, 0, W, 10);
    x.fillRect(pad, 210, 56, 6);
    x.fillStyle = '#2b7a4b';
    x.font = '800 34px system-ui, sans-serif';
    x.fillText('Био', pad, 76);
    x.fillStyle = '#17303f';
    x.font = '800 34px system-ui, sans-serif';
    x.fillText('Лаб', pad + 78, 76);
    x.fillStyle = '#5c7286';
    x.font = '600 20px system-ui, sans-serif';
    x.fillText(opts.kicker || '', pad, 120);
    x.fillStyle = '#17303f';
    x.font = '800 52px system-ui, sans-serif';
    var y = wrapCardText(x, opts.title, pad, 182, W - pad * 2, 58, x.font);
    y = Math.max(y, 236);
    y += 8;
    (opts.sections || []).forEach(function (s) {
      if (!s[1]) return;
      x.fillStyle = '#2b7a4b';
      x.font = '700 19px system-ui, sans-serif';
      x.fillText(s[0].toUpperCase(), pad, y + 24);
      y += 42;
      x.fillStyle = '#25404f';
      x.font = '400 23px system-ui, sans-serif';
      y = wrapCardText(x, s[1], pad, y + 24, W - pad * 2, 32, x.font) + 18;
    });
    x.fillStyle = '#5c7286';
    x.font = '500 19px system-ui, sans-serif';
    x.fillText(new Date().toLocaleDateString('ru-RU'), pad, H - 46);
    x.fillText('biolab — интерактивная биология', W - pad - 350, H - 46);
    canvas.toBlob(function (blob) {
      if (!blob) { showToast('Не удалось сохранить карточку', 'error'); return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (opts.file || 'biolab-card') + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    });
  };
  function saveStructureCardPng() {
    var part = findPartDef(state.modelId, state.selectedId);
    if (!part) return;
    var m = findModelById(state.modelId) || {};
    window.__bioSaveCardPng({
      file: 'biolab-card-' + m.id + '-' + part.id,
      kicker: (m.name || '') + ' · ' + (part.tag || 'Структура'),
      title: part.name,
      accent: part.color || '#2f9e63',
      sections: [
        ['Описание', part.desc],
        ['Какую работу выполняет', part.func],
        ['Это интересно', part.fact]
      ]
    });
    showToast('Карточка сохранена картинкой', 'success');
  }

  /* ---------- п.263: демо-режим ?demo=1 — автопоказ моделей для доски ---------- */
  var demoTimer = null;
  function startDemoMode() {
    if (demoTimer) return;
    demoActive = true;
    var stop = document.createElement('button');
    stop.type = 'button';
    stop.className = 'demo-stop';
    stop.id = 'demoStop';
    stop.textContent = '⏹ Стоп';
    stop.setAttribute('aria-label', 'Остановить демо-режим');
    stop.addEventListener('click', stopDemoMode);
    document.body.appendChild(stop);
    demoTimer = setInterval(function () { tabStep(1); }, 12000);
    showToast('Демо-режим: модели меняются каждые 12 секунд', 'success');
  }
  function stopDemoMode() {
    demoActive = false;
    if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
    var stop = document.getElementById('demoStop');
    if (stop) stop.remove();
    if (location.search.indexOf('demo=1') >= 0) {
      history.replaceState(null, '', location.pathname + location.search.replace(/([?&])demo=1(&|$)/, '$1').replace(/[?&]$/, ''));
    }
    showToast('Демо-режим остановлен');
  }

  /* ---------- изоляция части: «показать отдельно» ---------- */
  function isolatePartById(id, skipInfo) {
    var r = window.__bioRenderer;
    if (!r || !r.gl || !id) return;
    captureIsoBefore(); /* п.79: кадр «до» — до сокрытия остальных частей */
    r.showOnlyPartIds([id]);
    for (var i = 0; i < r.parts.length; i++) {
      if (r.parts[i].def.id === id) { r.fitToPart(i); break; }
    }
    state.isolateId = id;
    state.preset = null;
    renderFilterChips();
    if (!skipInfo) {
      var m = currentModel(), parts = learnableParts(m);
      for (var j = 0; j < parts.length; j++) if (parts[j].id === id) { renderInfo(parts[j]); return; }
    }
  }
  function exitIsolation(restoreCamera) {
    var r = window.__bioRenderer;
    state.isolateId = null;
    state.preset = 'all';
    hideIsoBefore();
    if (r && r.gl) {
      r.showAllParts();
      if (restoreCamera) r.resetView();
    }
    renderFilterChips();
  }

  /* ---------- пресеты-фильтров над канвасом (только для тела человека) ---------- */
  /* группы собраны по реальным id частей из anatomy.js (SPEC), ничего выдуманного */
  var ANATOMY_FILTERS = [
    { id: 'all', name: 'Всё', ids: null },
    { id: 'skin', name: 'Кожа', ids: ['skin'] },
    { id: 'organs', name: 'Органы', ids: [
      'brain', 'cerebellum', 'brainstem', 'spinalcord', 'nerves', 'pituitary', 'eyes',
      'lungs', 'trachea', 'larynx', 'pharynx', 'heart',
      'esophagus', 'stomach', 'liver', 'gallbladder', 'pancreas', 'intestines', 'colon',
      'kidneys', 'adrenals', 'ureters', 'bladder', 'spleen', 'thymus', 'tongue', 'salivary',
      'diaphragm', 'pelvicfloor', 'reproductive'
    ] },
    { id: 'skeleton', name: 'Скелет', ids: [
      'skull', 'mandible', 'spine', 'sternum', 'ribs', 'clavicles', 'scapulae', 'pelvis',
      'humerus', 'forearm', 'hands', 'femur', 'patella', 'lowerleg', 'feet'
    ] },
    { id: 'vessels', name: 'Сосуды', ids: ['pulmonary', 'aorta', 'carotids', 'venacava', 'arteries', 'veins'] },
    { id: 'muscles', name: 'Мышцы', ids: ['m_torso', 'm_arm', 'm_leg', 'm_neck'] }
  ];
  function renderFilterChips() {
    var host = $('filterChips');
    if (!host) return;
    /* пресеты имеют смысл только у полной модели тела из GLB */
    var isBody = state.modelId === 'body';
    host.hidden = !isBody;
    if (!isBody) { host.innerHTML = ''; renderFilterLegend(); return; }
    host.innerHTML = ANATOMY_FILTERS.map(function (f) {
      var active = f.id === 'all' ? (state.preset === 'all' && state.isolateId === null) : (state.isolateId === null && state.preset === f.id);
      return '<button type="button" class="filter-chip' + (active ? ' is-on' : '') + '" data-filter="' + f.id + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">' + esc(f.name) + '</button>';
    }).join('') +
      '<button type="button" class="filter-chip' + (xrayOn ? ' is-on' : '') + '" data-xray="1" aria-pressed="' + (xrayOn ? 'true' : 'false') + '" title="Полупрозрачная кожа — органы видны сквозь тело">Рентген</button>' +
      '<button type="button" class="filter-chip" data-structs="1" title="Все структуры: поиск, избранное, история, тест" aria-label="Все структуры: поиск, избранное, история, тест">Все структуры</button>';
    renderFilterLegend();
  }

  /* ---------- легенда цветов (п.54): те же группы, что и чипы, точка — цвет первой части группы ---------- */
  function renderFilterLegend() {
    var legend = $('filterLegend');
    if (!legend) return;
    var isBody = state.modelId === 'body';
    legend.hidden = !isBody;
    if (!isBody) { legend.innerHTML = ''; return; }
    var allParts = builtById[state.modelId] ? builtById[state.modelId].parts : [];
    legend.innerHTML = ANATOMY_FILTERS.map(function (f) {
      var color = '#7cf29b';
      for (var i = 0; i < allParts.length; i++) {
        if ((f.id === 'all' || (f.ids && f.ids.indexOf(allParts[i].id) >= 0)) && allParts[i].color) { color = allParts[i].color; break; }
      }
      var active = f.id === 'all' ? (state.preset === 'all' && state.isolateId === null) : (state.isolateId === null && state.preset === f.id);
      return '<button type="button" class="legend-chip' + (active ? ' is-on' : '') + '" data-filter="' + f.id + '" style="--c:' + color + '"><span class="legend-dot"></span>' + esc(f.name) + '</button>';
    }).join('');
  }

  /* применить пресет-фильтр (общий для чипов над канвасом и легенды) */
  function applyFilterPreset(fid) {
    var r = window.__bioRenderer;
    if (!r || !r.gl) return;
    state.isolateId = null;
    state.preset = fid;
    for (var i = 0; i < ANATOMY_FILTERS.length; i++) {
      if (ANATOMY_FILTERS[i].id === fid) {
        if (ANATOMY_FILTERS[i].ids) r.showOnlyPartIds(ANATOMY_FILTERS[i].ids);
        else r.showAllParts();
        break;
      }
    }
    renderFilterChips();
  }

  /* ---------- п.69–71, 78/81: шторка «Все структуры» ---------- */
  var STRUCT_KEY = 'biolab.structs.v1';
  var structData = { fav: [], hist: [] };
  function loadStructData() {
    try {
      var d = JSON.parse(localStorage.getItem(STRUCT_KEY) || '{}');
      if (d && typeof d === 'object') {
        if (Array.isArray(d.fav)) structData.fav = d.fav.filter(function (x) { return typeof x === 'string'; });
        if (Array.isArray(d.hist)) structData.hist = d.hist.filter(function (x) { return typeof x === 'string'; });
      }
    } catch (e) {}
  }
  function saveStructData() {
    storageSet(STRUCT_KEY, JSON.stringify(structData));
  }
  function toggleFav(id) {
    var i = structData.fav.indexOf(id);
    if (i >= 0) structData.fav.splice(i, 1);
    else structData.fav.unshift(id);
    saveStructData();
    renderDrawerBody();
    showToast(structData.fav.indexOf(id) >= 0 ? 'Добавлено в избранное' : 'Убрано из избранного', 'success');
  }
  /* п.71: последние 10 просмотренных структур тела */
  function addHistory(id) {
    var i = structData.hist.indexOf(id);
    if (i >= 0) structData.hist.splice(i, 1);
    structData.hist.unshift(id);
    if (structData.hist.length > 10) structData.hist.length = 10;
    saveStructData();
    var sd = $('structDrawer');
    if (sd && !sd.hidden && drawerTab === 'hist') renderDrawerBody();
  }
  function bodyPartsAll() {
    var sc = builtById['body'];
    return sc ? sc.parts.filter(function (p) { return p.learnable !== false; }) : [];
  }
  function findBodyPart(id) {
    var arr = bodyPartsAll();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  var drawerTab = 'all';
  var drawerQuery = '';
  function toggleDrawer(open) {
    var d = $('structDrawer');
    if (!d) return;
    var willOpen = (open === undefined) ? d.hidden : !!open;
    d.hidden = !willOpen;
    d.setAttribute('aria-hidden', willOpen ? 'false' : 'true');
    var b = document.querySelector('[data-structs]');
    if (b) b.classList.toggle('is-on', willOpen);
    if (willOpen) {
      renderDrawerBody();
      var inp = $('sdSearch');
      if (inp && willOpen) setTimeout(function () { inp.focus(); }, 120);
    }
  }
  function renderDrawerBody() {
    var host = $('sdBody'), drawer = $('structDrawer');
    if (!host || !drawer || drawer.hidden) return;
    var parts = bodyPartsAll();
    var cnt = $('sdCount');
    if (cnt) cnt.textContent = parts.length + ' структур';
    if (drawerTab === 'quiz') { renderQuizFind(host); return; }
    var q = drawerQuery.toLowerCase();
    var rows;
    if (drawerTab === 'fav') rows = structData.fav.map(findBodyPart).filter(Boolean);
    else if (drawerTab === 'hist') rows = structData.hist.map(findBodyPart).filter(Boolean);
    else rows = parts;
    if (q) {
      rows = rows.filter(function (p) {
        return p.name.toLowerCase().indexOf(q) >= 0 || (p.tag || '').toLowerCase().indexOf(q) >= 0;
      });
    }
    if (!rows.length) {
      var msg = drawerTab === 'fav' ? 'Пока нет избранного — нажми ☆ у структуры.'
        : (drawerTab === 'hist' ? 'История пуста — открой пару структур на модели.'
        : 'Ничего не нашлось. Попробуй другое слово.');
      host.innerHTML = '<div class="sd-empty">' + esc(msg) + '</div>';
      return;
    }
    host.innerHTML = rows.map(function (p) {
      var fav = structData.fav.indexOf(p.id) >= 0;
      return '<div class="sd-row" data-id="' + p.id + '" role="button" tabindex="0">' +
        '<span class="sd-dot" style="--c:' + p.color + '"></span>' +
        '<span class="sd-name">' + esc(p.name) + '</span>' +
        (p.tag ? '<span class="sd-tag">' + esc(p.tag) + '</span>' : '') +
        '<button type="button" class="sd-ico sd-star' + (fav ? ' is-on' : '') + '" data-star="' + p.id + '" aria-label="' + (fav ? 'Убрать из избранного' : 'В избранное') + '" title="В избранное">' + (fav ? '★' : '☆') + '</button>' +
        '<button type="button" class="sd-ico sd-iso" data-iso="' + p.id + '" aria-label="Показать отдельно" title="Показать отдельно (п.67: работает и для групп мышц)">⤢</button>' +
        '</div>';
    }).join('');
  }

  /* ---------- п.72: рентген — кожа становится полупрозрачной (0.05 → 0.25), плавно ---------- */
  var xrayOn = false;
  var SKIN_BASE_OPACITY = 0.05;
  function toggleXray() {
    xrayOn = !xrayOn;
    var r = window.__bioRenderer;
    if (r && r.gl) r.setPartOpacityGoal('skin', xrayOn ? 0.25 : SKIN_BASE_OPACITY);
    renderFilterChips();
  }

  /* ---------- выбор структуры ---------- */
  function onSelect(part, index) {
    /* волна 15 (п.252): пасхалки считают клики по моделям, не мешая основному выбору */
    if (window.BioGamify) window.BioGamify.onPartClick(state.modelId);
    /* п.78/81: во время теста клик по модели — ответ на вопрос, обычный выбор не делаем
       (иначе клики по телу отмечали бы структуры изученными) */
    if (quizFind.active && quizFind.phase === 'ask' && state.modelId === 'body') {
      handleQuizPick(part);
      return;
    }
    /* волна 15 (п.246): мини-игра «угадай часть по описанию» съедает клик как ответ */
    if (window.BioGamify && window.BioGamify.interceptPick(state.modelId, part)) {
      renderChips();
      return;
    }
    if (part && part.learnable !== false) {
      /* вибро-отклик при выборе части (п.62) + мягкий бип, если звук включён */
      if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
      playTone(720, 0.09, 0.045);
      state.selectedId = part.id;
      state.selectedIdx = (typeof index === 'number') ? index : -1;
      var key = state.modelId + ':' + part.id;
      var isNew = !state.studied[key];
      if (isNew) {
        state.studied[key] = true;
        saveProgress();
        updateProgressUI();
        var done = learnedCount();
        if (done === TOTAL) {
          showToast('Все ' + TOTAL + ' структур изучены — лаборатория пройдена полностью!', 'success');
          /* волна 15 (п.248): экран-награда «Юный анатом» */
          if (window.BioGamify) window.BioGamify.onLabComplete();
        }
        else if (done % 10 === 0) showToast('Изучено ' + done + ' из ' + TOTAL + ' структур', 'success');
        /* волна 15 (пп.238–242): XP, задания дня, стрик, достижения */
        if (window.BioGamify) window.BioGamify.onStructure(state.modelId, part.id);
      }
      renderInfo(part);
      /* п.71: история последних просмотренных структур тела */
      if (state.modelId === 'body') addHistory(part.id);
      /* листаем структуры в режиме изоляции — изолируем новую часть */
      if (state.isolateId !== null && state.isolateId !== part.id) isolatePartById(part.id, true);
    } else {
      state.selectedId = null;
      renderInfo(null);
    }
    renderChips();
    updateProgressUI();
  }

  function selectPartById(id, fly) {
    var renderer = window.__bioRenderer;
    if (renderer && renderer.gl) {
      for (var i = 0; i < renderer.parts.length; i++) {
        if (renderer.parts[i].def.id === id) {
          renderer.select(i, true);
          /* п.68/84: плавный подлёт камеры к структуре */
          if (fly) renderer.fitToPart(i);
          ensureStageInView();
          labHashSync(); /* п.254: hash следует за выбором структуры */
          return;
        }
      }
      return;
    }
    var parts = learnableParts(currentModel());
    for (var j = 0; j < parts.length; j++) {
      if (parts[j].id === id) { onSelect(parts[j]); labHashSync(); ensureStageInView(); return; }
    }
  }

  /* ---------- переключение модели ---------- */
  function renderModelHeader() {
    var m = currentModel();
    $('modelBadge').textContent = m.badge;
    $('modelName').textContent = m.name;
    var gb = $('guideBadge'), ga = $('guideAbout');
    if (gb) gb.textContent = m.badge;
    if (ga) ga.textContent = m.about || '';
    /* п.173: текстовое описание модели для скринридеров — обновляется при смене вкладки */
    var desc = $('modelA11yDesc');
    if (desc) desc.textContent = 'Интерактивная 3D-модель: ' + (m.name || '') + '. ' + (m.about || '');
    document.querySelector('.stage-card').style.setProperty('--accent', m.accent);
    var hasEx = !!m.hasExplode;
    $('explodeRow').hidden = !hasEx;
    if (!hasEx) {
      $('explodeRange').value = 0;
      $('explodeRange').style.setProperty('--fill', '0%');
      $('explodeVal').textContent = '0%';
    }
  }

  function setModel(id) {
    if (!id || id === state.modelId) return;
    var m = null;
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) m = MODELS[i];
    if (!m) return;
    state.modelId = id; state.selectedId = null; state.selectedIdx = -1;
    state.isolateId = null; state.preset = 'all';
    /* шторка и тест живут только у тела; рентген и кадр «до» сбрасываем */
    toggleDrawer(false);
    stopQuizFind();
    xrayOn = false;
    hideIsoBefore();
    renderFilterChips();
    /* разрез сбрасывается при смене модели (диапазон X у каждой свой) */
    var clipEl = $('clipRange'), clipV = $('clipVal');
    if (clipEl) { clipEl.value = 0; clipEl.style.setProperty('--fill', '0%'); }
    if (clipV) clipV.textContent = 'выкл';
    var renderer = window.__bioRenderer;
    var wrap = $('canvasWrap');
    if (renderer && renderer.gl) {
      /* плавная смена модели: лёгкий fade канваса на время пересборки сцены */
      var doSwitch = function () {
        renderer.setModel(m, builtById[id].parts);
        renderer.setLabelsVisible(state.labels);
        if (wrap) wrap.classList.remove('is-fading');
      };
      if (wrap) {
        wrap.classList.add('is-fading');
        setTimeout(doSwitch, 190);
      } else doSwitch();
    }
    renderModelHeader();
    syncTabs();
    renderChips();
    renderInfo(null);
    updateProgressUI();
    labHashSync(); /* п.254: hash следует за сменой модели */
  }

  /* ---------- факты ---------- */
  var FACTS = [
    { icon: 'dna', color: '#4a72d9', title: 'Два метра в каждой клетке', text: 'Если растянуть всю ДНК одной клетки человека, получится около 2 метров. А суммарно ДНК всех клеток тела протянулась бы примерно в 500 раз дальше расстояния от Земли до Солнца.' },
    { icon: 'bolt', color: '#ff9f5a', title: 'Митохондрии — бывшие бактерии', text: 'По симбиотической теории, митохондрии произошли от древних бактерий, которые поселились внутри предка наших клеток. Поэтому у них есть собственная ДНК и свои рибосомы.' },
    { icon: 'speed', color: '#5b8def', title: 'Импульс быстрее автомобиля', text: 'В миелиновых волокнах нервный импульс летит со скоростью до 120 м/с — это больше 400 км/ч. Сигнал от мозга до пальцев ног доходит примерно за 0,02 секунды.' },
    { icon: 'microbe', color: '#8b7cf6', title: 'Бактерий в нас — как наших клеток', text: 'В теле взрослого человека около 30–40 триллионов бактериальных клеток — примерно столько же, сколько собственных. Большинство из них живёт в кишечнике и помогает переваривать пищу.' },
    { icon: 'flask', color: '#c084fc', title: 'Вирус без собственного хозяйства', text: 'У бактериофага нет рибосом и обмена веществ: вне клетки он не размножается. Всё необходимое для производства копий он берёт у бактерии-хозяина.' },
    { icon: 'brain', color: '#fbbf24', title: 'Аксон длиной больше метра', text: 'Некоторые аксоны тянутся от спинного мозга до мышц стопы. Это самые длинные клетки человека — их длина может превышать метр.' },
    { icon: 'leaf', color: '#15803d', title: 'Хлоропласты когда-то были бактериями', text: 'Как и митохондрии, хлоропласты произошли от древних бактерий, поселившихся внутри клетки-хозяина. У них есть своя кольцевая ДНК и рибосомы, а передаются они потомству только по материнской линии.' },
    { icon: 'flower', color: '#f472b6', title: 'Цветок — это изменённый побег', text: 'Чашелистики, лепестки, тычинки и пестик — видоизменённые листья. После двойного оплодотворения завязь становится плодом, а семязачатки — семенами. Поэтому яблоко и помидор — разросшиеся части цветка.' },
    { icon: 'sprout', color: '#fb7185', title: 'Самый большой цветок пахнет падалью', text: 'Раффлезия Арнольда раскрывается почти на метр в диаметре и весит до 10 килограммов. Собственных листьев и стебля у неё нет: она паразитирует на лиане, а мух приманивает запахом гниющего мяса.' }
  ];
  /* волна 13, пп.205/213/218: дополнительные факты из facts13.js — с категорией и источником */
  var FACTS_EXTRA = window.BIO_FACTS_EXTRA || [];
  FACTS_EXTRA.forEach(function (f) { FACTS.push(f); });
  /* п.218: источники у исходных фактов — задним числом, группами по теме */
  var BASE_SOURCES = ['Википедия', 'Википедия', 'Википедия', 'Википедия', 'Википедия', 'Википедия', 'Википедия', 'Наука и жизнь', 'Наука и жизнь'];
  FACTS.forEach(function (f, i) { if (!f.src) f.src = BASE_SOURCES[i] || 'Википедия'; if (!f.cat) f.cat = 'Основы'; });
  /* волна 13, п.205: фильтр фактов по категориям + п.218: источник в карточке */
  var factCat = 'Все';
  function factCats() {
    var cats = ['Все'];
    FACTS.forEach(function (f) { if (cats.indexOf(f.cat) < 0) cats.push(f.cat); });
    return cats;
  }
  function renderFactFilters() {
    var host = $('factFilters');
    if (!host) return;
    host.innerHTML = factCats().map(function (c) {
      var n = c === 'Все' ? FACTS.length : FACTS.filter(function (f) { return f.cat === c; }).length;
      return '<button type="button" class="cat-chip' + (factCat === c ? ' is-active' : '') + '" data-fcat="' + esc(c) + '">' + esc(c) + ' <i>' + n + '</i></button>';
    }).join('');
  }
  function renderFacts() {
    var host = $('factsGrid');
    var list = factCat === 'Все' ? FACTS : FACTS.filter(function (f) { return f.cat === factCat; });
    host.innerHTML = list.map(function (f) {
      var i = FACTS.indexOf(f);
      var saved = bioSavedFacts().has('fact:' + i);
      return '<article class="fact-card" style="--fc:' + f.color + '">' +
        '<span class="fact-num">' + (i < 9 ? '0' : '') + (i + 1) + '</span>' +
        '<span class="fact-emoji">' + ICONS[f.icon] + '</span>' +
        '<h3>' + esc(f.title) + '</h3><p>' + esc(f.text) + '</p>' +
        (f.src ? '<span class="fact-src">Источник: ' + esc(f.src) + '</span>' : '') +
        /* п.134: факт из раздела можно сохранить в «Мои факты» */
        '<button type="button" class="fact-save" data-fact-save="' + i + '"' + (saved ? ' disabled' : '') + '>' +
        (saved ? 'Сохранено ✓' : 'Сохранить в «Мои факты»') + '</button></article>';
    }).join('');
  }
  /* волна 8, п.133: факт дня — seed от даты, как термин дня (п.131) */
  var FACT_DAY_KEY = 'biolab.factday.v1';
  function factDayISO() {
    /* подменяемая дата для проверки: {'day':'ГГГГ-ММ-ДД'} в localStorage */
    try {
      var d = JSON.parse(localStorage.getItem(FACT_DAY_KEY) || 'null');
      if (d && typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day)) return d.day;
    } catch (e) {}
    var now = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
  }
  function renderFactDay() {
    var host = $('factDay');
    if (!host || !FACTS.length) return;
    var day = factDayISO();
    var h = 0;
    for (var i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 99991;
    var f = FACTS[h % FACTS.length];
    var idx = FACTS.indexOf(f);
    var saved = bioSavedFacts().has('fact:' + idx);
    /* п.227: даты — через Intl/toLocaleDateString, чтобы не держать ручные массивы месяцев */
    var dp = day.split('-');
    var nice = new Date(dp[0] + '-' + dp[1] + '-' + dp[2] + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    host.innerHTML = '<article class="fact-day-card" style="--fc:' + f.color + '">' +
      '<div class="fd-top"><span class="fd-kicker">Факт дня · ' + esc(nice) + '</span>' +
      '<span class="fact-emoji">' + ICONS[f.icon] + '</span></div>' +
      '<h3>' + esc(f.title) + '</h3><p>' + esc(f.text) + '</p>' +
      '<button type="button" class="fact-save" data-fact-save="' + idx + '"' + (saved ? ' disabled' : '') + '>' +
      (saved ? 'Сохранено ✓' : 'Сохранить в «Мои факты»') + '</button></article>';
  }
  function bioSavedFacts() { return window.__bioSavedFacts || { add: function () { return false; }, has: function () { return false; } }; }

  /* ---------- волна 13, п.216: календарь научных дат ----------
     Ближайшая дата показывается сверху, остальные — по порядку года. */
  function renderScienceCalendar() {
    var host = $('scienceCalendar');
    if (!host) return;
    var DATES = window.BIO_SCIENCE_DATES || [];
    if (!DATES.length) { host.hidden = true; return; }
    var now = new Date();
    var todayNum = (now.getMonth() + 1) * 100 + now.getDate();
    /* ближайшая: по модулю года — с учётом перехода через Новый год */
    var nearest = null, nearestDist = 99999;
    DATES.forEach(function (d) {
      var dn = d.m * 100 + d.d;
      var dist = dn - todayNum;
      if (dist < 0) dist += 1300; /* перенос через конец года */
      if (dist < nearestDist) { nearestDist = dist; nearest = d; }
    });
    /* п.227: месяца — из Intl, без ручного массива; полная форма для «ближайшей даты» */
    var fullDate = function (m, d) { return d + ' ' + new Date(2026, m - 1, 15).toLocaleDateString('ru-RU', { month: 'long' }); };
    var sorted = DATES.slice().sort(function (a, b) { return (a.m * 100 + a.d) - (b.m * 100 + b.d); });
    host.innerHTML =
      '<div class="cal-nearest" style="--fc:#4a72d9">' +
      '<span class="cal-kicker">Ближайшая дата</span>' +
      '<b>' + esc(nearest.title) + '</b>' +
      '<span class="cal-when">' + fullDate(nearest.m, nearest.d) + '</span>' +
      '<p>' + esc(nearest.text) + '</p></div>' +
      '<div class="cal-list">' + sorted.map(function (d) {
        /* короткая форма месяца — как было: «12 ян» */
        var short = new Date(2026, d.m - 1, 15).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');
        return '<div class="cal-item"><span class="cal-date">' + d.d + ' ' + short + '</span>' +
          '<div><b>' + esc(d.title) + '</b><p>' + esc(d.text) + '</p></div></div>';
      }).join('') + '</div>';
  }

  /* ---------- волна 13, п.217: цитаты учёных ---------- */
  function renderQuotes() {
    var host = $('quotesBlock');
    if (!host) return;
    var QUOTES = window.BIO_QUOTES || [];
    if (!QUOTES.length) { host.hidden = true; return; }
    /* ротация: цитата дня по дате + все остальные списком */
    var day = factDayISO();
    var h = 0;
    for (var i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 99991;
    var q = QUOTES[h % QUOTES.length];
    host.innerHTML =
      '<div class="quote-day" style="--fc:#8b7cf6">' +
      '<span class="cal-kicker">Цитата дня</span>' +
      '<blockquote>«' + esc(q.q) + '»</blockquote>' +
      '<span class="quote-author">' + esc(q.a) + '</span>' +
      (q.note ? '<p class="quote-note">' + esc(q.note) + '</p>' : '') +
      '</div>' +
      '<div class="quote-list">' + QUOTES.map(function (qq) {
        return '<div class="quote-item"><blockquote>«' + esc(qq.q) + '»</blockquote>' +
          '<span class="quote-author">' + esc(qq.a) + '</span></div>';
      }).join('') + '</div>';
  }

  /* ---------- волна 13, п.214: истории открытий ---------- */
  function renderDiscoveries() {
    var host = $('discoveries');
    if (!host) return;
    var DISC = window.BIO_DISCOVERIES || [];
    if (!DISC.length) { host.hidden = true; return; }
    host.innerHTML = DISC.map(function (d) {
      return '<article class="disc-card" style="--fc:#c084fc">' +
        '<div class="disc-head"><span class="disc-year">' + esc(d.year) + '</span><h3>' + esc(d.title) + '</h3></div>' +
        '<span class="disc-who">' + esc(d.who) + '</span>' +
        '<p>' + esc(d.text) + '</p></article>';
    }).join('');
  }
  function bindFactSaves() {
    var host = $('facts');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-fact-save]');
      if (!btn || btn.disabled) return;
      var i = Number(btn.getAttribute('data-fact-save'));
      var f = FACTS[i];
      if (!f) return;
      if (bioSavedFacts().add('fact:' + i, f.title, f.text)) {
        if (window.__bioToast) window.__bioToast('Факт сохранён в разделе «Факты»');
      } else if (window.__bioToast) {
        window.__bioToast('Этот факт уже в «Моих фактах»');
      }
      Array.prototype.forEach.call(document.querySelectorAll('[data-fact-save="' + i + '"]'), function (b) {
        b.textContent = 'Сохранено ✓';
        b.disabled = true;
      });
    });
  }
  /* волна 2: факты доступны поиску по сайту */
  window.__bioFacts = FACTS;

  /* ---------- тест: тренировочный по всему курсу (волна 6, пп. 103–120) ---------- */
  var BANK = window.BIO_QUESTIONS || [];
  var OPEN_BANK = window.BIO_OPEN_QUESTIONS || [];
  var TOPIC_NAMES = { 1: 'Клетка', 2: 'ДНК и РНК', 3: 'Микромир', 4: 'Организмы', 5: 'Генетика и эволюция' };
  var LESSON_TITLES = {
    'l1-1': 'Живое и неживое. Клеточная теория', 'l1-2': 'Животная клетка: устройство фабрики', 'l1-3': 'Растительная клетка: стенка, вакуоль, фотосинтез',
    'l1-4': 'Вирусы — не совсем живые', 'l1-5': 'Деление клетки',
    'l2-1': 'ДНК: инструкция жизни', 'l2-2': 'Гены и хромосомы', 'l2-3': 'От гена к белку: транскрипция и трансляция',
    'l2-4': 'Ферменты — катализаторы жизни', 'l2-5': 'Дыхание клетки',
    'l3-1': 'Бактерии — древнейшие жители Земли', 'l3-2': 'Вирусы и бактериофаги', 'l3-3': 'Иммунитет, вакцины и антибиотики',
    'l3-4': 'Иммунитет: как организм защищается',
    'l4-1': 'Цветок: как растения размножаются', 'l4-2': 'Нейрон: электричество внутри нас', 'l4-3': 'От клетки к организму',
    'l4-4': 'Нервная система: управление телом',
    'l5-1': 'Законы Менделя', 'l5-2': 'Мутации и наследственность', 'l5-3': 'Эволюция и естественный отбор',
    'l5-4': 'Естественный отбор: механизм эволюции', 'l5-5': 'Происхождение человека'
  };
  var QUIZ_KEY = 'biolab.quiz.v2';
  var QUIZ_MAX_HISTORY = 10, QUIZ_MAX_MISTAKES = 30, QUIZ_LIVES = 3;

  /* хранилище тестов: настройки, рекорды, история, ошибки, точность по темам, «пятёрка дня» */
  var quizStore = {
    settings: { timer: true, sound: false },
    records: {},   /* testId -> лучший % */
    history: {},   /* testId -> последние % */
    mistakes: [],  /* снимки неправильно отвеченных вопросов */
    topicStats: {},/* m -> { ok, n } */
    daily: null    /* { date, score, total } */
  };
  function loadQuizStore() {
    try {
      var d = JSON.parse(localStorage.getItem(QUIZ_KEY) || 'null');
      if (!d || typeof d !== 'object') return;
      if (d.settings && typeof d.settings === 'object') {
        quizStore.settings.timer = d.settings.timer !== false;
        quizStore.settings.sound = !!d.settings.sound;
      }
      if (d.records && typeof d.records === 'object') quizStore.records = d.records;
      if (d.history && typeof d.history === 'object') quizStore.history = d.history;
      if (Array.isArray(d.mistakes)) quizStore.mistakes = d.mistakes;
      if (d.topicStats && typeof d.topicStats === 'object') quizStore.topicStats = d.topicStats;
      if (d.daily && typeof d.daily === 'object') quizStore.daily = d.daily;
    } catch (e) {}
  }
  function saveQuizStore() {
    storageSet(QUIZ_KEY, JSON.stringify(quizStore));
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function shuffleQ(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function motionOk() {
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* п.117: «пятёрка дня» — seed от даты, поэтому у всех в этот день одни и те же 5 вопросов */
  function dateSeed(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function dailyIndexes() {
    var rnd = mulberry32(dateSeed('biolab-' + todayISO())), idx = [];
    for (var i = 0; i < BANK.length; i++) idx.push(i);
    for (var j = idx.length - 1; j > 0; j--) {
      var k = Math.floor(rnd() * (j + 1)), t = idx[j]; idx[j] = idx[k]; idx[k] = t;
    }
    return idx.slice(0, Math.min(5, BANK.length));
  }

  function buildRun(kind, topic) {
    if (kind === 'daily') return dailyIndexes().map(function (i) { return BANK[i]; });
    if (kind === 'mistakes') return quizStore.mistakes.slice();
    var pool = BANK.filter(function (q) { return !topic || q.m === topic; });
    var open = OPEN_BANK.filter(function (q) { return !topic || q.m === topic; });
    return shuffleQ(pool.slice()).concat(shuffleQ(open.slice()));
  }
  function quizTestId() {
    if (quiz.kind === 'daily') return 'daily';
    if (quiz.kind === 'mistakes') return 'mistakes';
    return quiz.topic ? 'topic-' + quiz.topic : 'full';
  }
  function testTitle(kind) {
    if (kind === 'daily') return 'Пятёрка дня';
    if (kind === 'mistakes') return 'Тренировка ошибок';
    return quiz.topic ? 'Тест: ' + (TOPIC_NAMES[quiz.topic] || 'тема') : 'Тест по всему курсу';
  }

  var quiz = {
    screen: 'intro', kind: 'full', topic: 0, livesMode: false,
    run: [], i: 0, score: 0, asked: 0, picked: -1, answered: false, lastOk: false,
    selfState: 'input', openText: '',
    streak: 0, lives: 0, hidden: [], fiftyUsed: false,
    wrong: [], topicAcc: {},
    elapsed: 0, startAt: 0, timerInt: null,
    pct: 0, newRecord: false, doneReason: ''
  };

  function startQuiz(kind) {
    var run = buildRun(kind, kind === 'full' ? quiz.topic : 0);
    if (!run.length) { showToast('Вопросы не загрузились — обнови страницу.', 'error'); return; }
    stopQuizTimer();
    quiz.screen = 'run'; quiz.kind = kind; quiz.run = run;
    quiz.i = 0; quiz.score = 0; quiz.asked = 0; quiz.picked = -1; quiz.answered = false; quiz.lastOk = false;
    quiz.selfState = 'input'; quiz.openText = '';
    quiz.streak = 0;
    quiz.lives = (kind === 'full' && quiz.livesMode) ? QUIZ_LIVES : 0;
    quiz.hidden = []; quiz.fiftyUsed = false;
    quiz.wrong = []; quiz.topicAcc = {};
    quiz.elapsed = 0; quiz.doneReason = ''; quiz.newRecord = false;
    startQuizTimer();
    renderQuiz();
    var card = $('quizCard');
    if (card) card.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'start' });
  }
  function quizReset() {
    stopQuizTimer();
    quiz.screen = 'intro';
    renderQuiz();
  }

  /* п.103: мягкий таймер — просто показывает прошедшее время, без отсчёта */
  function fmtTime(sec) { return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60); }
  function startQuizTimer() {
    stopQuizTimer();
    quiz.startAt = Date.now();
    quiz.timerInt = setInterval(function () {
      quiz.elapsed = Math.floor((Date.now() - quiz.startAt) / 1000);
      var el = document.getElementById('quizTimer');
      if (el) el.textContent = fmtTime(quiz.elapsed);
    }, 1000);
  }
  function stopQuizTimer() {
    if (quiz.timerInt) { clearInterval(quiz.timerInt); quiz.timerInt = null; }
    /* стартовое время считаем только от валидного startAt — иначе
       сюда попадает время от начала эпохи (startAt = 0) */
    if (quiz.startAt) quiz.elapsed = Math.max(0, Math.floor((Date.now() - quiz.startAt) / 1000));
  }

  /* п.113: звуки верно/неверно — те же мягкие осцилляторы, что у лаборатории,
     но со своим переключателем (по умолчанию выключены) */
  function quizTone(ok) {
    if (!quizStore.settings.sound) return;
    if (ok) { playTone(740, 0.09, 0.05, 0, true); playTone(988, 0.12, 0.05, 0.09, true); }
    else playTone(196, 0.22, 0.05, 0, true);
  }

  function correctText(q) {
    return (q.options && typeof q.correct === 'number') ? q.options[q.correct] : q.sample;
  }
  function isGraded() { return quiz.answered; }
  function currentQuestion() { return quiz.run[quiz.i]; }

  function grade(ok) {
    var q = currentQuestion();
    quiz.asked++;
    quiz.answered = true;
    quiz.lastOk = ok;
    if (ok) { quiz.score++; quiz.streak++; }
    else {
      quiz.streak = 0;
      quiz.wrong.push(q);
      if (quiz.lives) quiz.lives--;
      /* п.197: вибрация при неверном ответе — только там, где есть vibrate (мобильные) */
      if (navigator.vibrate) { try { navigator.vibrate(80); } catch (e) {} }
    }
    if (q.m) {
      var acc = quiz.topicAcc[q.m] || (quiz.topicAcc[q.m] = { ok: 0, n: 0 });
      acc.n++; if (ok) acc.ok++;
    }
    quizTone(ok);
    /* п.104: жизни кончились — тест заканчивается с результатом до этой ошибки */
    if (!ok && quiz.lives === 0 && quiz.livesMode) { finishQuiz('lives'); return; }
    renderQuiz();
  }
  function quizChoose(idx) {
    if (quiz.answered || quiz.screen !== 'run') return;
    var q = currentQuestion();
    if (!q.options || idx < 0 || idx >= q.options.length) return;
    quiz.picked = idx;
    grade(idx === q.correct);
  }
  function quizSelf(ok) {
    if (quiz.selfState !== 'reveal') return;
    quiz.selfState = 'graded';
    grade(ok);
  }
  function quizOpenCheck() {
    if (quiz.selfState !== 'input') return;
    var ta = document.getElementById('quizOpenText');
    var val = ta ? ta.value.trim() : quiz.openText;
    if (!val) { showToast('Сначала напиши свой ответ.', 'error'); return; }
    quiz.openText = val;
    quiz.selfState = 'reveal';
    renderQuiz();
  }
  function quizNext() {
    if (!quiz.answered || quiz.screen !== 'run') return;
    if (quiz.i < quiz.run.length - 1) {
      quiz.i++;
      quiz.answered = false; quiz.picked = -1;
      quiz.selfState = 'input'; quiz.openText = '';
      quiz.hidden = []; quiz.fiftyUsed = false;
      renderQuiz();
    } else finishQuiz('done');
  }
  /* п.112: пропуск — без балла, вопрос возвращается в конце */
  function quizSkip() {
    if (quiz.answered || quiz.screen !== 'run') return;
    if (quiz.i >= quiz.run.length - 1) return;
    var q = quiz.run.splice(quiz.i, 1)[0];
    quiz.run.push(q);
    renderQuiz();
  }
  /* п.111: 50/50 — прячет два неверных варианта, один раз на вопрос */
  function quizFifty() {
    if (quiz.fiftyUsed || quiz.answered) return;
    var q = currentQuestion();
    if (!q.options) return;
    var wrongs = [];
    for (var i = 0; i < q.options.length; i++) if (i !== q.correct) wrongs.push(i);
    if (wrongs.length < 2) return;
    shuffleQ(wrongs);
    var kill = Math.max(1, Math.min(2, q.options.length - 2));
    quiz.hidden = wrongs.slice(0, kill);
    quiz.fiftyUsed = true;
    renderQuiz();
  }

  function addMistake(q) {
    for (var i = 0; i < quizStore.mistakes.length; i++) {
      if (quizStore.mistakes[i].q === q.q) { quizStore.mistakes[i] = q; return; }
    }
    quizStore.mistakes.push(q);
  }

  function finishQuiz(reason) {
    stopQuizTimer();
    quiz.doneReason = reason;
    quiz.screen = 'done';
    var id = quizTestId();
    var pct = quiz.asked ? Math.round(quiz.score / quiz.asked * 100) : 0;
    quiz.pct = pct;
    /* пп. 108–109: рекорд и история по каждому тесту */
    quiz.newRecord = quiz.asked > 0 && pct > (quizStore.records[id] || 0);
    if (quiz.asked > 0) {
      quizStore.records[id] = Math.max(pct, quizStore.records[id] || 0);
      var h = quizStore.history[id] || (quizStore.history[id] = []);
      h.push(pct);
      if (h.length > QUIZ_MAX_HISTORY) h.shift();
    }
    /* п.120: накопленная точность по темам */
    for (var m in quiz.topicAcc) {
      var acc = quiz.topicAcc[m], st = quizStore.topicStats[m] || (quizStore.topicStats[m] = { ok: 0, n: 0 });
      st.ok += acc.ok; st.n += acc.n;
    }
    /* пп. 107, 110: копим ошибки; в тренировке ошибок остаются только не закрытые сейчас */
    if (quiz.kind === 'mistakes') quizStore.mistakes = quiz.wrong.slice(0, QUIZ_MAX_MISTAKES);
    else if (quiz.wrong.length) {
      quiz.wrong.forEach(addMistake);
      if (quizStore.mistakes.length > QUIZ_MAX_MISTAKES) quizStore.mistakes = quizStore.mistakes.slice(-QUIZ_MAX_MISTAKES);
    }
    /* п.117: отметка «пятёрка дня» */
    if (quiz.kind === 'daily') quizStore.daily = { date: todayISO(), score: quiz.score, total: quiz.asked };
    saveQuizStore();
    /* волна 15 (пп.238–244): XP, задания дня, достижения, личные рекорды */
    if (window.BioGamify) window.BioGamify.onQuiz(id, quiz.score, quiz.asked, pct);
    renderQuiz();
    /* п.114: конфетти за идеальный результат */
    if (pct === 100 && quiz.asked >= 5 && motionOk()) confetti();
  }

  /* п.109: маленький SVG-график последних результатов этого теста */
  function quizChartSvg(id) {
    var h = quizStore.history[id] || [];
    if (!h.length) return '';
    var w = 280, ht = 76, pad = 10;
    var pts = h.slice(-QUIZ_MAX_HISTORY);
    var step = pts.length > 1 ? (w - pad * 2) / (pts.length - 1) : 0;
    var xy = pts.map(function (p, i) {
      return [pad + step * i, ht - pad - (ht - pad * 2) * p / 100];
    });
    var line = xy.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    var dots = xy.map(function (p) {
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="var(--mint)"/>';
    }).join('');
    var midY = (ht - pad - (ht - pad * 2) / 2).toFixed(1);
    return '<svg class="quiz-chart" viewBox="0 0 ' + w + ' ' + ht + '" role="img" aria-label="График последних результатов">' +
      '<line x1="' + pad + '" y1="' + midY + '" x2="' + (w - pad) + '" y2="' + midY + '" stroke="var(--line)" stroke-dasharray="3 4"/>' +
      '<polyline points="' + line + '" fill="none" stroke="var(--mint)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      dots + '</svg>';
  }
  function chartWrap(id, caption) {
    var svg = quizChartSvg(id);
    if (!svg) return '';
    return '<div class="quiz-chart-wrap">' + svg + '<span class="quiz-chart-cap">' + esc(caption) + '</span></div>';
  }

  /* п.114: лёгкие CSS-частицы без библиотек, ~40 штук, ~1.5с */
  var CONFETTI_COLORS = ['#7aa5f8', '#a78bfa', '#fbbf24', '#fb7185', '#7cf29b'];
  function confetti() {
    var host = $('quizCard');
    if (!host) return;
    var box = document.createElement('div');
    box.className = 'quiz-confetti';
    for (var i = 0; i < 40; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100).toFixed(1) + '%';
      p.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      p.style.animationDelay = (Math.random() * 1.1).toFixed(2) + 's';
      p.style.animationDuration = (1.3 + Math.random() * 0.8).toFixed(2) + 's';
      p.style.setProperty('--cx', Math.round(Math.random() * 80 - 40) + 'px');
      p.style.setProperty('--rot', Math.round(Math.random() * 540 - 270) + 'deg');
      box.appendChild(p);
    }
    host.appendChild(box);
    setTimeout(function () { box.remove(); }, 3600);
  }

  /* п.106: ссылка на связанный урок в разборе */
  function lessonLinkHtml(q) {
    if (!q.lesson || !LESSON_TITLES[q.lesson]) return '';
    return '<button type="button" class="quiz-lesson" data-qa="lesson" data-lesson="' + q.lesson + '">' +
      'Повторить урок: ' + esc(LESSON_TITLES[q.lesson]) + ' →</button>';
  }
  function openLinkedLesson(id) {
    if (window.__bioOpenLesson) window.__bioOpenLesson(id);
    else {
      var c = document.getElementById('course');
      if (c) c.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'start' });
    }
  }

  function heartsHtml() {
    var s = '';
    for (var i = 0; i < QUIZ_LIVES; i++) s += '<span class="heart' + (i < quiz.lives ? '' : ' is-lost') + '" aria-hidden="true">♥</span>';
    return '<span class="quiz-hearts" role="img" aria-label="Жизни: ' + quiz.lives + ' из ' + QUIZ_LIVES + '">' + s + '</span>';
  }

  function renderQuiz() {
    var host = $('quizCard');
    if (!host) return;
    if (quiz.screen === 'run') renderQuizRun(host);
    else if (quiz.screen === 'done') renderQuizDone(host);
    else renderQuizIntro(host);
  }

  /* ---------- стартовый экран: режим, темы, рекорд, график, «пятёрка дня», тренировка ошибок ---------- */
  function renderQuizIntro(host) {
    var tid = quiz.topic ? 'topic-' + quiz.topic : 'full';
    var rec = quizStore.records[tid] || 0;
    var run = buildRun('full', quiz.topic);
    var dailyDone = quizStore.daily && quizStore.daily.date === todayISO();
    var mistakesN = quizStore.mistakes.length;
    var chips = ['<button type="button" class="filter-chip' + (quiz.topic === 0 ? ' is-on' : '') + '" data-qa="topic" data-topic="0" role="radio" aria-checked="' + (quiz.topic === 0 ? 'true' : 'false') + '">Все темы <i>' + BANK.length + '</i></button>'];
    for (var m = 1; m <= 5; m++) {
      var n = BANK.filter(function (q) { return q.m === m; }).length;
      if (!n) continue;
      chips.push('<button type="button" class="filter-chip' + (quiz.topic === m ? ' is-on' : '') + '" data-qa="topic" data-topic="' + m + '" role="radio" aria-checked="' + (quiz.topic === m ? 'true' : 'false') + '">' +
        esc(TOPIC_NAMES[m]) + ' <i>' + n + '</i></button>');
    }
    host.innerHTML =
      '<div class="quiz-intro">' +
      '<div class="quiz-settings" role="group" aria-label="Настройки теста">' +
        '<button type="button" class="quiz-set-chip' + (quizStore.settings.timer ? ' is-on' : '') + '" data-qa="timer" aria-pressed="' + quizStore.settings.timer + '">⏱ Время: ' + (quizStore.settings.timer ? 'вкл' : 'выкл') + '</button>' +
        '<button type="button" class="quiz-set-chip' + (quizStore.settings.sound ? ' is-on' : '') + '" data-qa="sound" aria-pressed="' + quizStore.settings.sound + '">♪ Звуки: ' + (quizStore.settings.sound ? 'вкл' : 'выкл') + '</button>' +
      '</div>' +
      /* п.104: переключатель режима перед стартом */
      '<div class="quiz-modes" role="radiogroup" aria-label="Режим теста">' +
        '<button type="button" class="quiz-mode' + (!quiz.livesMode ? ' is-on' : '') + '" data-qa="mode-normal" role="radio" aria-checked="' + !quiz.livesMode + '"><b>Обычный режим</b><span>Спокойно пройти все вопросы</span></button>' +
        '<button type="button" class="quiz-mode' + (quiz.livesMode ? ' is-on' : '') + '" data-qa="mode-lives" role="radio" aria-checked="' + !!quiz.livesMode + '"><b>Без ошибок</b><span>' + QUIZ_LIVES + ' жизни · ошибка отнимает жизнь</span></button>' +
      '</div>' +
      /* п.116: фильтр вопросов по темам */
      '<div class="topic-chips" role="group" aria-label="Темы">' + chips.join('') + '</div>' +
      /* пп. 108–109: рекорд и график этого теста */
      '<div class="quiz-meta">' +
        '<span class="quiz-best">' + (rec ? '🏆 Рекорд: ' + rec + '%' : '🏆 Рекорда пока нет') + '</span>' +
        '<span class="quiz-best">' + run.length + ' вопросов</span>' +
      '</div>' +
      chartWrap(tid, 'Последние результаты') +
      '<div class="quiz-start"><button type="button" class="btn btn-primary" data-qa="start-full">Начать тест</button></div>' +
      /* пп. 117, 110: «пятёрка дня» и тренировка ошибок */
      '<div class="quiz-extras">' +
        '<div class="quiz-extra"><b>Пятёрка дня</b><span>' +
          (dailyDone ? 'Сегодня пройдена: ' + quizStore.daily.score + ' из ' + quizStore.daily.total : '5 вопросов дня — одинаковые для всех сегодня') +
        '</span><button type="button" class="btn btn-ghost btn-small" data-qa="start-daily"' + (dailyDone ? ' disabled' : '') + '>Пройти пятёрку</button></div>' +
        '<div class="quiz-extra"><b>Тренировка ошибок</b><span>' +
          (mistakesN ? 'Собрано ошибок: ' + mistakesN : 'Ошибок пока нет — пройди тест') +
        '</span><button type="button" class="btn btn-ghost btn-small" data-qa="start-mistakes"' + (mistakesN ? '' : ' disabled') + '>Повторить ошибки</button></div>' +
      '</div>' +
      '</div>';
  }

  /* ---------- вопрос ---------- */
  function renderQuizRun(host) {
    var q = currentQuestion();
    if (!q) { quizReset(); return; }
    var totalQ = quiz.run.length;
    var isChoice = !!(q.options && typeof q.correct === 'number');
    var graded = isGraded();
    var barPct = Math.min(100, quiz.asked / totalQ * 100);
    var top =
      '<div class="quiz-top">' +
        '<span class="quiz-step">Вопрос ' + (quiz.i + 1) + ' из ' + totalQ + '</span>' +
        '<span class="quiz-tools">' +
          (quizStore.settings.timer ? '<span class="quiz-timer" id="quizTimer" role="timer" aria-label="Прошло времени">' + fmtTime(quiz.elapsed) + '</span>' : '') +
          (quiz.streak >= 2 ? '<span class="quiz-streak is-pop">🔥 ' + quiz.streak + ' подряд</span>' : '') +
          (quiz.lives ? heartsHtml() : '') +
          '<button type="button" class="quiz-snd' + (quizStore.settings.sound ? ' is-on' : '') + '" data-qa="sound" aria-pressed="' + quizStore.settings.sound + '" title="Звуки ответов" aria-label="Звуки ответов">♪</button>' +
        '</span>' +
      '</div>' +
      '<div class="quiz-bar"><i style="width:' + barPct.toFixed(1) + '%"></i></div>';
    var opts = '';
    if (isChoice) {
      opts = '<div class="quiz-options">' + q.options.map(function (opt, idx) {
        var cls = 'quiz-opt', dis = '';
        if (graded) {
          if (idx === q.correct) cls += ' is-correct';
          else if (idx === quiz.picked) cls += ' is-wrong';
          else cls += ' is-dim';
          dis = ' disabled';
        } else if (quiz.hidden.indexOf(idx) >= 0) { cls += ' is-dim'; dis = ' disabled'; }
        return '<button type="button" class="' + cls + '" data-index="' + idx + '"' + dis + '>' +
          '<span class="opt-key">' + LETTERS[idx] + '</span><span>' + esc(opt) + '</span></button>';
      }).join('') + '</div>';
    } else {
      /* п.119: открытый вопрос с самопроверкой */
      if (quiz.selfState === 'input') {
        opts = '<div class="quiz-open">' +
          '<textarea id="quizOpenText" rows="2" placeholder="Напиши короткий ответ" aria-label="Свой ответ">' + esc(quiz.openText) + '</textarea>' +
          '<div class="quiz-actions"><button type="button" class="btn btn-primary btn-small" data-qa="check-open">Сравнить с образцом</button></div>' +
          '</div>';
      } else {
        opts = '<div class="quiz-open is-revealed">' +
          '<div class="quiz-open-sample"><b>Твой ответ:</b>' + esc(quiz.openText) + '</div>' +
          '<div class="quiz-open-sample is-sample"><b>Образец:</b>' + esc(q.sample) + '</div>' +
          (quiz.selfState === 'reveal'
            ? '<div class="quiz-self"><span>Сам оцени свой ответ:</span>' +
              '<button type="button" class="btn btn-primary btn-small" data-qa="self-yes">Мой ответ верен</button>' +
              '<button type="button" class="btn btn-ghost btn-small" data-qa="self-no">Мой ответ нет</button></div>'
            : '') +
          '</div>';
      }
    }
    var tail = graded
      ? explainHtml(q, quiz.lastOk) +
        '<div class="quiz-actions"><button type="button" class="btn btn-primary btn-small" data-qa="next">' +
        (quiz.i === totalQ - 1 ? 'Показать результат' : 'Следующий вопрос →') + '</button></div>'
      : '<div class="quiz-tools-row">' +
        (isChoice && !quiz.fiftyUsed ? '<button type="button" class="btn btn-ghost btn-small" data-qa="fifty">50/50</button>' : '') +
        (quiz.i < totalQ - 1 ? '<button type="button" class="btn btn-ghost btn-small" data-qa="skip">Пропустить →</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-small quiz-exit" data-qa="exit">Выйти</button>' +
        '</div>';
    host.innerHTML = '<div class="quiz-run">' + top +
      '<h3 class="quiz-q">' + esc(q.q) + '</h3>' +
      (q.svg || '') + opts + tail + '</div>';
  }

  function explainHtml(q, ok) {
    return '<div class="quiz-explain ' + (ok ? 'is-ok' : 'is-bad') + '"><div>' +
      '<b>' + (ok ? 'Верно!' : 'Правильный ответ: ' + esc(correctText(q))) + '</b>' +
      esc(q.explain) + lessonLinkHtml(q) + '</div></div>';
  }

  /* ---------- результат ---------- */
  function renderQuizDone(host) {
    var id = quizTestId();
    var pct = quiz.pct, title, text;
    if (quiz.doneReason === 'lives') {
      title = 'Жизни кончились';
      text = 'Ноль сердечек — тест завершён. Результат до ошибки сохранён: закрой ошибки в «Тренировке ошибок» и возвращайся.';
    } else if (pct === 100) { title = 'Идеальный результат!'; text = 'Все вопросы закрыты — так держать! Попробуй «Пятёрку дня» завтра или помоги другу разобраться.'; }
    else if (pct >= 80) { title = 'Отличный результат!'; text = 'Ты уверенно разбираешься в теме. Осталось добить ошибки — и будет 100%.'; }
    else if (pct >= 50) { title = 'Крепкая база'; text = 'Основное ты усвоил. Разбери ошибки ниже и пройди тест ещё раз — результат будет выше.'; }
    else { title = 'Начало положено'; text = 'Не беда! Разбери ошибки ниже, повтори уроки по ссылкам — и возвращайся за реваншем.'; }
    host.innerHTML =
      '<div class="quiz-result">' +
      '<div class="score-ring" style="--score:' + pct + '"><div class="score-num">' + quiz.score + '/' + quiz.asked + '<small>правильных</small></div></div>' +
      '<h3>' + title + '</h3><p>' + esc(text) + '</p>' +
      '<div class="quiz-meta" style="justify-content:center">' +
        '<span class="quiz-best">' + esc(testTitle(quiz.kind)) + '</span>' +
        (quiz.newRecord ? '<span class="quiz-best is-record">🏆 Новый личный рекорд!</span>' : '<span class="quiz-best">Рекорд: ' + (quizStore.records[id] || pct) + '%</span>') +
        (quizStore.settings.timer ? '<span class="quiz-best">Время: ' + fmtTime(quiz.elapsed) + '</span>' : '') +
      '</div>' +
      '<div class="result-actions">' +
        '<button type="button" class="btn btn-primary btn-small" data-qa="retry">Пройти ещё раз</button>' +
        /* п.115: шеринг результата текстом */
        '<button type="button" class="btn btn-ghost btn-small" data-qa="share">Поделиться результатом</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-qa="home">К настройкам теста</button>' +
      '</div>' +
      chartWrap(id, 'Результаты этого теста') +
      reviewHtml() +
      weakTopicsHtml() +
      '</div>';
  }

  /* п.107: повтор ошибок в конце теста */
  function reviewHtml() {
    if (!quiz.wrong.length) return '';
    return '<div class="quiz-review"><b>Разберём ошибки (' + quiz.wrong.length + ')</b>' +
      quiz.wrong.map(function (q, i) {
        return '<div class="qr-item"><span class="qr-num">' + (i + 1) + '</span><div>' +
          '<b>' + esc(q.q) + '</b>' +
          (q.svg || '') +
          '<span class="qr-ok">Верный ответ: ' + esc(correctText(q)) + '</span>' +
          '<span class="qr-explain">' + esc(q.explain) + '</span>' +
          lessonLinkHtml(q) +
          '</div></div>';
      }).join('') + '</div>';
  }

  /* п.120: темы, где стоит повторить */
  function weakTopicsHtml() {
    var rows = [];
    for (var key in quizStore.topicStats) {
      var st = quizStore.topicStats[key];
      if (st && st.n) rows.push({ name: TOPIC_NAMES[key] || ('Тема ' + key), pct: Math.round(st.ok / st.n * 100) });
    }
    if (!rows.length) return '';
    rows.sort(function (a, b) { return a.pct - b.pct; });
    var weak = rows.filter(function (r) { return r.pct < 80; });
    if (!weak.length) return '';
    return '<div class="quiz-weak"><b>Темы, где стоит повторить</b>' +
      weak.map(function (r) {
        return '<div class="weak-row"><span class="weak-name">' + esc(r.name) + '</span>' +
          '<span class="weak-bar"><i style="width:' + r.pct + '%"></i></span>' +
          '<span class="weak-pct">' + r.pct + '%</span></div>';
      }).join('') + '</div>';
  }

  /* п.115: текст результата через navigator.share или буфер обмена */
  function shareResult() {
    var text = 'Я набрал ' + quiz.pct + '% в тесте БиоЛаб!';
    if (navigator.share) {
      var p = navigator.share({ text: text });
      if (p && p.catch) p.catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { showToast('Скопировано: ' + text, 'success'); },
        function () { showToast('Не удалось скопировать результат.', 'error'); }
      );
    } else showToast('Браузер не поддерживает шеринг.', 'error');
  }

  function toggleTimer() {
    quizStore.settings.timer = !quizStore.settings.timer;
    saveQuizStore();
    renderQuiz();
  }
  function toggleSound() {
    quizStore.settings.sound = !quizStore.settings.sound;
    saveQuizStore();
    showToast(quizStore.settings.sound ? 'Звуки ответов включены' : 'Звуки ответов выключены');
    renderQuiz();
  }


  /* ---------- п.78/81: тест «найди структуру на теле» (с категориями) ---------- */
  var QUIZ_CATS = [
    { id: 'mix', name: 'Все' },
    { id: 'skeleton', name: 'Кости' },
    { id: 'organs', name: 'Органы' },
    { id: 'vessels', name: 'Сосуды' },
    { id: 'muscles', name: 'Мышцы' }
  ];
  function quizPool(catId) {
    var parts = bodyPartsAll();
    if (catId === 'mix') return parts;
    var f = null;
    for (var i = 0; i < ANATOMY_FILTERS.length; i++) if (ANATOMY_FILTERS[i].id === catId) f = ANATOMY_FILTERS[i];
    if (!f || !f.ids) return parts;
    return parts.filter(function (p) { return f.ids.indexOf(p.id) >= 0; });
  }
  var quizFind = { active: false, cat: 'mix', order: [], i: 0, score: 0, phase: 'idle', lastOk: false, pickedName: '', timer: null };
  function startQuizFind(cat) {
    var pool = quizPool(cat).slice();
    /* перемешать и взять до 5 вопросов (в «Мышцах» их всего 4 — честно берём сколько есть) */
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = pool[i];
      pool[i] = pool[j]; pool[j] = t;
    }
    quizFind.order = pool.slice(0, Math.min(5, pool.length)).map(function (p) { return p.id; });
    if (!quizFind.order.length) return;
    quizFind.active = true; quizFind.cat = cat;
    quizFind.i = 0; quizFind.score = 0; quizFind.phase = 'ask';
    renderDrawerBody();
  }
  function stopQuizFind() {
    clearTimeout(quizFind.timer);
    quizFind.active = false; quizFind.phase = 'idle';
    var host = $('sdBody');
    if (host && !$('structDrawer').hidden && drawerTab === 'quiz') renderDrawerBody();
  }
  function handleQuizPick(part) {
    if (!part || part.learnable === false) return;
    var target = quizFind.order[quizFind.i];
    var ok = part.id === target;
    if (ok) quizFind.score++;
    else if (navigator.vibrate) { try { navigator.vibrate(80); } catch (e) {} } /* п.197 */
    quizFind.phase = 'feedback';
    quizFind.lastOk = ok;
    quizFind.pickedName = part.name;
    /* при промахе подсвечиваем правильную часть (без открытия карточки) */
    var r = window.__bioRenderer;
    if (!ok && r && r.gl) {
      for (var i = 0; i < r.parts.length; i++) {
        if (r.parts[i].def.id === target) { r.select(i, false); break; }
      }
    }
    renderDrawerBody();
    quizFind.timer = setTimeout(function () {
      if (quizFind.i < quizFind.order.length - 1) {
        quizFind.i++; quizFind.phase = 'ask';
        renderDrawerBody();
      } else {
        quizFind.phase = 'done'; quizFind.active = false;
        var n = quizFind.order.length;
        showToast('Тест «найди структуру»: ' + quizFind.score + ' из ' + n + (quizFind.score === n ? ' — все верно!' : ''), quizFind.score === n ? 'success' : 'info');
        renderDrawerBody();
      }
    }, 1500);
  }
  function renderQuizFind(host) {
    /* интро: старт с категориями */
    if (!quizFind.active && quizFind.phase !== 'done') {
      host.innerHTML = '<div class="sd-quiz-intro"><b>Найди структуру на теле</b>' +
        '<p>Показываем название — ты кликаешь её на 3D-модели. До 5 вопросов, результат — в тосте.</p>' +
        '<div class="sd-cats">' + QUIZ_CATS.map(function (c) {
          var n = quizPool(c.id).length;
          return '<button type="button" class="filter-chip" data-qcat="' + c.id + '"' + (n < 3 ? ' disabled title="Мало структур"' : '') + ' aria-label="' + esc(c.name) + ': ' + n + ' структур">' +
            esc(c.name) + ' <i>' + n + '</i></button>';
        }).join('') + '</div></div>';
      return;
    }
    if (quizFind.phase === 'done') {
      var n = quizFind.order.length, pct = Math.round(quizFind.score / n * 100);
      host.innerHTML = '<div class="sd-quiz-intro"><b>Результат: ' + quizFind.score + ' из ' + n + '</b>' +
        '<div class="quiz-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="sd-cats">' +
        '<button type="button" class="filter-chip" data-qagain="1" aria-label="Пройти тест ещё раз">Ещё раз</button>' +
        '<button type="button" class="filter-chip" data-qstop="1" aria-label="Закрыть тест">Закрыть тест</button>' +
        '</div></div>';
      return;
    }
    /* вопрос / фидбек */
    var target = findBodyPart(quizFind.order[quizFind.i]);
    host.innerHTML = '<div class="sd-quiz-run">' +
      '<div class="sd-quiz-step">Вопрос ' + (quizFind.i + 1) + ' из ' + quizFind.order.length + ' · счёт ' + quizFind.score + '</div>' +
      '<div class="sd-quiz-target">Найди на теле: <b>' + esc(target ? target.name : '') + '</b></div>' +
      (quizFind.phase === 'feedback'
        ? '<div class="sd-quiz-fb ' + (quizFind.lastOk ? 'is-ok' : 'is-bad') + '">' +
          (quizFind.lastOk ? 'Верно!' : 'Это ' + esc(quizFind.pickedName) + '. Правильная структура подсвечена на модели.') + '</div>'
        : '<div class="sd-quiz-hint">Кликни эту структуру на 3D-модели</div>') +
      '<div class="sd-cats">' +
      '<button type="button" class="filter-chip" data-qskip="1" aria-label="Пропустить вопрос">Пропустить</button>' +
      '<button type="button" class="filter-chip" data-qstop="1" aria-label="Выйти из теста">Выйти из теста</button>' +
      '</div></div>';
  }

  /* ---------- запуск ---------- */
  function init() {
    loadProgress();
    loadQuizStore();
    loadStructData();
    renderTabs();
    renderFactDay();
    /* волна 16 (п.254): hash-ссылки на модель и структуру + назад/вперёд */
    window.addEventListener('hashchange', function () {
      if (parseLabHash(location.hash.slice(1))) applyLabHash();
    });
    if (location.hash) applyLabHash(); /* ссылка с моделью/структурой при первом открытии */
    /* волна 16 (п.263): демо-режим ?demo=1 — автопоказ моделей для доски */
    if (new URLSearchParams(location.search).get('demo') === '1') {
      startDemoMode();
      var demoLab = document.getElementById('lab');
      if (demoLab) demoLab.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
    /* QA: форсировать переход и остановить демо без ожидания 12с */
    window.__bioDemo = {
      next: function () { tabStep(1); },
      stop: stopDemoMode,
      start: startDemoMode,
      isActive: function () { return !!demoTimer; }
    };
    /* пп.148/157: сетка фактов — при приближении раздела «Факты» к вьюпорту, в idle */
    var buildFacts = window.__bioNearView('facts', 'раздел «Факты»', function () {
      renderFactFilters();
      renderFacts();
      renderScienceCalendar();
      renderQuotes();
      renderDiscoveries();
    });
    window.__bioEnsureFacts = buildFacts;
    bindFactSaves();
    /* волна 13, п.205: фильтр фактов по категориям */
    var factFilterHost = $('factFilters');
    if (factFilterHost) factFilterHost.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-fcat]');
      if (!chip) return;
      factCat = chip.getAttribute('data-fcat');
      renderFactFilters();
      renderFacts();
    });
    renderQuiz();

    updateHeroStats();

    var hint = $('stageHint');
    if (hint && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      hint.textContent = 'Крути пальцем · щипок — масштаб';
    }

    /* ---------- ленивая инициализация 3D-движка ----------
       Движок создаётся при первом появлении лаборатории на экране,
       а не при загрузке страницы — чтобы hero и курс открывались мгновенно. */
    var renderer = null;
    var labSection = $('lab');
    var engineStarted = false;
    var GL_ERR = function () {
      /* п.223: без «Error» и технических подробностей — просто что делать.
         п.234: вместо только тоста — статичная SVG-схема-заглушка в лаборатории,
         чтобы раздел оставался полезным: остальные разделы работают как обычно. */
      showLabFallbackSchema();
      showLoadError('Не получилось включить 3D',
        'Похоже, этот браузер не умеет WebGL. Попробуй свежий Chrome — и всё получится.',
        retryEngine);
    };

    /* ---------- п.234: статичная SVG-схема вместо 3D при отсутствии WebGL ----------
       Простая схема животной клетки: стенки-органоиды подписаны, схема кликабельно-неинтерактивна,
       но раздел лаборатории не выглядит сломанным. */
    function showLabFallbackSchema() {
      var wrap = $('canvasWrap');
      if (!wrap || wrap.querySelector('.lab-fallback')) return;
      var fb = document.createElement('div');
      fb.className = 'lab-fallback';
      fb.setAttribute('role', 'img');
      fb.setAttribute('aria-label', 'Схема животной клетки: ядро, митохондрия, ЭПС, аппарат Гольджи, рибосомы, лизосома');
      fb.innerHTML =
        '<p class="lab-fallback-note">3D недоступно на этом устройстве — вот схема. Остальные разделы сайта работают как обычно.</p>' +
        '<svg viewBox="0 0 560 340" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="fb-cell" cx="0.5" cy="0.45" r="0.75">' +
        '<stop offset="0" stop-color="#e7effc"/><stop offset="1" stop-color="#c9dcf6"/></radialGradient></defs>' +
        '<path d="M70 170c0-75 90-115 210-115s210 45 210 115-85 120-210 120S70 245 70 170Z" fill="url(#fb-cell)" stroke="#5b8def" stroke-width="5"/>' +
        '<ellipse cx="255" cy="168" rx="62" ry="56" fill="#c084fc" opacity="0.55" stroke="#7d5ff0" stroke-width="3"/>' +
        '<circle cx="255" cy="168" r="16" fill="#7d5ff0" opacity="0.7"/>' +
        '<text x="255" y="255" text-anchor="middle" font-size="15" fill="#34549e" font-family="sans-serif">ядро</text>' +
        '<g transform="translate(400,110) rotate(25)"><rect x="-34" y="-17" width="68" height="34" rx="17" fill="#4cc9f0" opacity="0.5" stroke="#2a9fc9" stroke-width="2.5"/>' +
        '<path d="M-26 0h8m6 0h8m6 0h8m6 0h8" stroke="#2a9fc9" stroke-width="2.5"/></g>' +
        '<text x="408" y="160" text-anchor="middle" font-size="15" fill="#1c6a8c" font-family="sans-serif">митохондрия</text>' +
        '<path d="M120 90c40 10 30 34 70 42" fill="none" stroke="#7aa5f8" stroke-width="4"/><path d="M128 76c44 12 34 40 76 50" fill="none" stroke="#7aa5f8" stroke-width="4" opacity="0.6"/>' +
        '<text x="118" y="66" font-size="15" fill="#34549e" font-family="sans-serif">ЭПС</text>' +
        '<g fill="#4a72d9"><circle cx="330" cy="240" r="5"/><circle cx="348" cy="232" r="5"/><circle cx="344" cy="250" r="5"/><circle cx="362" cy="242" r="5"/></g>' +
        '<text x="348" y="274" text-anchor="middle" font-size="15" fill="#34549e" font-family="sans-serif">рибосомы</text>' +
        '<g transform="translate(150,235)"><path d="M-32 -14h18v-8h18v8h18v8h-18v8h-18v-8h-18Z" fill="#fbbf24" opacity="0.6" stroke="#b45309" stroke-width="2.5"/></g>' +
        '<text x="150" y="272" text-anchor="middle" font-size="15" fill="#8a5a06" font-family="sans-serif">Гольджи</text>' +
        '<circle cx="452" cy="212" r="17" fill="#e0365f" opacity="0.45" stroke="#c22748" stroke-width="2.5"/>' +
        '<text x="452" y="252" text-anchor="middle" font-size="15" fill="#8a2a12" font-family="sans-serif">лизосома</text>' +
        '</svg>';
      wrap.appendChild(fb);
    }

    function startEngine() {
      if (engineStarted) return;
      engineStarted = true;
      try {
        if (E && E.Renderer) {
          renderer = new E.Renderer($('bioCanvas'), {
            labelsEl: $('labels'),
            onSelect: onSelect,
            onError: GL_ERR
          });
        }
      } catch (err) {
        console.error(err); renderer = null;
      }
      window.__bioRenderer = renderer || null;

      if (renderer && renderer.gl) {
        renderer.setModel(currentModel(), builtById[state.modelId].parts);
        renderer.setAutoRotate(state.autoRotate);
        applyLabPrefs();
        applyLabelsMode();
        restoreCam(state.modelId); /* п.82: мягкий возврат к последнему ракурсу */
      } else {
        GL_ERR();
      }
    }
    function retryEngine() {
      engineStarted = false;
      renderer = null;
      removeLoadError();
      /* п.234: при удачном ретрае заглушка больше не нужна */
      var oldFb = document.querySelector('.lab-fallback');
      if (oldFb) oldFb.remove();
      startEngine();
    }

    if ('IntersectionObserver' in window && labSection) {
      var labIO = new IntersectionObserver(function (entries) {
        for (var k = 0; k < entries.length; k++) {
          if (entries[k].isIntersecting) {
            labIO.disconnect();
            startEngine();
            break;
          }
        }
      }, { rootMargin: '300px 0px' });
      labIO.observe(labSection);
    } else {
      startEngine();
    }

    /* ---------- режим подписей: единственный источник истины — тумблер «Подписи» ----------
       Никакого автопоказа: если пользователь выключил подписи — они не
       появляются ни при вращении, ни при наведении; включил — видны постоянно. */
    function applyLabelsMode() {
      if (!renderer || !renderer.gl) return;
      renderer.setLabelsVisible(state.labels);
      var layer = $('labels');
      if (layer) layer.classList.toggle('is-visible', state.labels);
    }
    window.__bioLabelsPeek = null; /* старый auto-show при вращении/наведении удалён */

    /* API для других разделов: открыть модель в лаборатории по id */
    window.__bioSetModel = setModel;
    /* волна 15 (пп.246/247): подсветка конкретной части из мини-игры и квеста */
    window.__bioSelectPart = selectPartById;
    /* п.186: общий свайп-закрыватель шторок (использует animals.js для модалки животного) */
    window.__bioSheetSwipe = bindSheetSwipe;

    /* кнопка «Подписи» — постоянный режим; её состояние — единственный флаг */
    var btnLabels = $('btnLabels');
    btnLabels.classList.toggle('is-on', state.labels);
    btnLabels.setAttribute('aria-pressed', state.labels ? 'true' : 'false');
    btnLabels.addEventListener('click', function () {
      state.labels = !state.labels;
      this.classList.toggle('is-on', state.labels);
      this.setAttribute('aria-pressed', state.labels ? 'true' : 'false');
      applyLabelsMode();
    });
    $('btnRotate').addEventListener('click', function () {
      state.autoRotate = !state.autoRotate;
      this.classList.toggle('is-on', state.autoRotate);
      this.setAttribute('aria-pressed', state.autoRotate ? 'true' : 'false');
      if (renderer && renderer.gl) renderer.setAutoRotate(state.autoRotate);
    });
    $('btnReset').addEventListener('click', function () {
      if (renderer && renderer.gl) renderer.resetView();
    });
    $('zoomIn').addEventListener('click', function () { if (renderer && renderer.gl) renderer.zoomBy(0.85); });
    $('zoomOut').addEventListener('click', function () { if (renderer && renderer.gl) renderer.zoomBy(1.18); });

    /* ---------- п.189: липкая нижняя панель (мобильный) — дубли главных кнопок ---------- */
    (function initBottomBar() {
      var bar = $('labBottomBar');
      if (!bar) return;
      function mirror(btnId, lbId) {
        var src = $(btnId), dst = $(lbId);
        if (!src || !dst) return;
        dst.addEventListener('click', function () { src.click(); });
        /* держим aria-pressed нижней панели в согласии с верхней */
        src.addEventListener('click', function () {
          var on = src.getAttribute('aria-pressed');
          if (on !== null) dst.setAttribute('aria-pressed', on);
        });
      }
      mirror('btnReset', 'lbReset');
      mirror('btnSound', 'lbSound');
      mirror('btnEcg', 'lbEcg');
      $('lbXray').addEventListener('click', function () { toggleXray(); });
      $('lbShot').addEventListener('click', function () { $('btnShot').click(); });
    })();

    /* ---------- п.171: управление 3D с клавиатуры ----------
       Канвас — фокусируемая зона (tabindex=0, роль application): стрелки/WASD
       вращают, +/− и =/− зумят, 0 сбрасывает ракурс. Слушатель висит на канвасе,
       а не на документе — лишней работы, когда фокус вне лаборатории, нет. */
    var bioCanvas = $('bioCanvas');
    if (bioCanvas) {
      bioCanvas.addEventListener('keydown', function (e) {
        var r = window.__bioRenderer;
        if (!r || !r.gl) return;
        var k = e.key;
        var handled = true;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ф' || k === 'Ф') r.nudgeYaw(-0.14);
        else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'в' || k === 'В') r.nudgeYaw(0.14);
        else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'ц' || k === 'Ц') r.nudgePitch(0.1);
        else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === 'ы' || k === 'Ы') r.nudgePitch(-0.1);
        else if (k === '+' || k === '=') r.zoomBy(0.85);
        else if (k === '-' || k === '_') r.zoomBy(1.18);
        else if (k === '0') r.resetView();
        else handled = false;
        if (handled) e.preventDefault();
      });
    }
    /* та же клавиатурная схема у второй модели в режиме сравнения */
    var cmpCanvas = $('compareCanvas');
    if (cmpCanvas && window.__bioCompareRenderer) {
      cmpCanvas.addEventListener('keydown', function (e) {
        var cr = window.__bioCompareRenderer;
        if (!cr || !cr.gl) return;
        var k = e.key, handled = true;
        if (k === 'ArrowLeft') cr.nudgeYaw(-0.14);
        else if (k === 'ArrowRight') cr.nudgeYaw(0.14);
        else if (k === 'ArrowUp') cr.nudgePitch(0.1);
        else if (k === 'ArrowDown') cr.nudgePitch(-0.1);
        else if (k === '+' || k === '=') cr.zoomBy(0.85);
        else if (k === '-' || k === '_') cr.zoomBy(1.18);
        else handled = false;
        if (handled) e.preventDefault();
      });
    }

    /* полноэкранный режим 3D */
    var fsBtn = $('btnFullscreen');
    var stageCard = $('stageCard');
    function syncFullscreen() {
      var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!fsBtn) return;
      var span = fsBtn.querySelector('span');
      if (span) span.textContent = on ? 'Выйти' : 'Экран';
      fsBtn.classList.toggle('is-on', on);
    }
    if (fsBtn && stageCard) {
      fsBtn.addEventListener('click', function () {
        var isFull = !!(document.fullscreenElement || document.webkitFullscreenElement);
        if (isFull) {
          var exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit) exit.call(document);
          return;
        }
        var req = stageCard.requestFullscreen || stageCard.webkitRequestFullscreen;
        if (!req) { showToast('Полноэкранный режим не поддерживается браузером.', 'error'); return; }
        try {
          var p = req.call(stageCard);
          if (p && p.catch) p.catch(function () { showToast('Не удалось открыть модель на весь экран.', 'error'); });
        } catch (err) {
          showToast('Не удалось открыть модель на весь экран.', 'error');
        }
      });
      document.addEventListener('fullscreenchange', syncFullscreen);
      document.addEventListener('webkitfullscreenchange', syncFullscreen);
    }

    /* ---------- волна 3: инструменты лаборатории (пункты 41–64) ---------- */
    function applyLabPrefs() {
      applyBg();
      applySpeed();
      applySound();
      if (renderer && renderer.gl) renderer.setSpeed(labPrefs.speed);
    }

    /* пресеты ракурса (п.41): от «домашнего» кадра модели */
    function flyPreset(name) {
      var r = window.__bioRenderer;
      if (!r || !r.gl) return;
      var d = r.defGoal;
      if (name === 'front') r.flyTo({ yaw: d.yaw, pitch: 0.05, zoom: d.zoom });
      else if (name === 'top') r.flyTo({ yaw: d.yaw, pitch: 1.05, zoom: d.zoom });
      else r.flyTo({ yaw: d.yaw + Math.PI / 2, pitch: d.pitch, zoom: d.zoom });
    }
    $('btnViewFront').addEventListener('click', function () { flyPreset('front'); });
    $('btnViewTop').addEventListener('click', function () { flyPreset('top'); });
    $('btnViewSide').addEventListener('click', function () { flyPreset('side'); });

    /* скриншот (п.44) */
    function downloadBlob(blob, name) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    }
    $('btnShot').addEventListener('click', function () {
      var r = window.__bioRenderer;
      if (!r || !r.gl) return;
      r.snapshot(function (blob) {
        if (!blob) { showToast('Не удалось снять скриншот', 'error'); return; }
        downloadBlob(blob, 'biolab-' + state.modelId + '.png');
        showToast('Скриншот сохранён', 'success');
      });
    });

    /* запись WebM (п.45): MediaRecorder от captureStream, до 8с или до повторного клика */
    var recBtn = $('btnRecord'), recorder = null, recChunks = [], recTimer = null;
    (function () {
      try {
        var testCanvas = document.createElement('canvas');
        var ok = window.MediaRecorder && testCanvas.captureStream &&
          (MediaRecorder.isTypeSupported('video/webm;codecs=vp9') || MediaRecorder.isTypeSupported('video/webm;codecs=vp8') || MediaRecorder.isTypeSupported('video/webm'));
        if (ok) recBtn.hidden = false;
      } catch (e) { /* без записи — кнопка остаётся скрытой */ }
    })();
    recBtn.addEventListener('click', function () {
      var r = window.__bioRenderer;
      if (!r || !r.gl) return;
      if (recorder) { recorder.stop(); return; }
      var stream = r.canvas.captureStream(30);
      var mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0];
      try { recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
      catch (err) { recorder = null; showToast('Запись видео недоступна в этом браузере', 'error'); return; }
      recChunks = [];
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      recorder.onstop = function () {
        clearTimeout(recTimer);
        recBtn.classList.remove('is-on');
        var sp = recBtn.querySelector('span'); if (sp) sp.textContent = 'Видео';
        var blob = new Blob(recChunks, { type: 'video/webm' }); recChunks = [];
        var st = recorder.stream;
        recorder = null;
        if (st) st.getTracks().forEach(function (t) { t.stop(); });
        if (!blob.size) { showToast('Запись не удалась', 'error'); return; }
        downloadBlob(blob, 'biolab-' + state.modelId + '.webm');
        showToast('Видео сохранено', 'success');
      };
      recorder.start();
      recBtn.classList.add('is-on');
      var sp = recBtn.querySelector('span'); if (sp) sp.textContent = 'Стоп';
      recTimer = setTimeout(function () { if (recorder) recorder.stop(); }, 8000);
    });

    /* каркас (п.46) */
    $('btnWire').addEventListener('click', function () {
      var r = window.__bioRenderer;
      if (!r || !r.gl) return;
      var on = !r.wireframe;
      r.setWireframe(on);
      this.classList.toggle('is-on', on);
      this.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    /* сравнение двух моделей (п.56): вторая сцена в отдельном канвасе */
    var compareRenderer = null, compareOpen = false;
    var compareModelId = MODELS.length > 1 ? MODELS[1].id : (MODELS[0] ? MODELS[0].id : null);
    function compareSetModel(id) {
      var m = null;
      for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) m = MODELS[i];
      if (!m || !compareRenderer || !compareRenderer.gl) return;
      compareModelId = id;
      compareRenderer.setModel(m, builtById[id].parts);
    }
    function toggleCompare(open) {
      var pane = $('comparePane');
      if (!pane) return;
      compareOpen = open;
      pane.hidden = !open;
      var b = $('btnCompare');
      b.classList.toggle('is-on', open);
      b.setAttribute('aria-pressed', open ? 'true' : 'false');
      if (!open) return;
      if (!compareRenderer) {
        try { compareRenderer = new E.Renderer($('compareCanvas'), { labelsEl: null }); }
        catch (err) { console.error(err); compareRenderer = null; }
        window.__bioCompareRenderer = compareRenderer || null;
        if (!compareRenderer || !compareRenderer.gl) {
          showToast('Не удалось открыть вторую 3D-сцену', 'error');
          pane.hidden = true; compareOpen = false; b.classList.remove('is-on');
          return;
        }
      }
      compareRenderer.resize();
      compareSetModel(compareModelId);
    }
    $('btnCompare').addEventListener('click', function () { toggleCompare(!compareOpen); });
    $('compareClose').addEventListener('click', function () { toggleCompare(false); });
    var cmpSel = $('compareSelect');
    if (cmpSel) {
      cmpSel.innerHTML = MODELS.map(function (m) { return '<option value="' + m.id + '">' + esc(m.name) + '</option>'; }).join('');
      cmpSel.value = compareModelId;
      cmpSel.addEventListener('change', function () { compareSetModel(cmpSel.value); });
    }

    /* звук процессов (п.63) */
    var soundBtn = $('btnSound');
    function applySound() {
      soundBtn.classList.toggle('is-on', labPrefs.sound);
      soundBtn.setAttribute('aria-pressed', labPrefs.sound ? 'true' : 'false');
      soundBtn.dataset.tip = 'Звук: ' + (labPrefs.sound ? 'вкл' : 'выкл');
      soundBtn.title = 'Звуки процессов: ' + (labPrefs.sound ? 'вкл' : 'выкл');
      if (labPrefs.sound) audioCtx();
    }
    soundBtn.addEventListener('click', function () {
      labPrefs.sound = !labPrefs.sound;
      saveLabPrefs();
      applySound();
    });

    /* фон сцены (п.50) */
    var BG_CLASSES = ['bg-sky', 'bg-rose', 'bg-graphite'];
    function applyBg() {
      var wrap = $('canvasWrap');
      if (wrap) { for (var i = 0; i < BG_CLASSES.length; i++) wrap.classList.remove(BG_CLASSES[i]); wrap.classList.add('bg-' + labPrefs.bg); }
      var chips = document.querySelectorAll('#bgChips .bg-chip');
      for (var j = 0; j < chips.length; j++) chips[j].classList.toggle('is-on', chips[j].getAttribute('data-bg') === labPrefs.bg);
    }
    var bgHost = $('bgChips');
    if (bgHost) bgHost.addEventListener('click', function (e) {
      var b = e.target.closest('.bg-chip');
      if (!b) return;
      labPrefs.bg = b.getAttribute('data-bg');
      saveLabPrefs();
      applyBg();
    });

    /* скорость анимаций (п.51) */
    var speedRange = $('speedRange'), speedVal = $('speedVal');
    function applySpeed() {
      if (speedRange) {
        speedRange.value = labPrefs.speed;
        speedRange.style.setProperty('--fill', ((labPrefs.speed - 0.25) / 1.75 * 100) + '%');
      }
      if (speedVal) speedVal.textContent = (Math.round(labPrefs.speed * 100) / 100) + '×';
      if (renderer && renderer.gl) renderer.setSpeed(labPrefs.speed);
    }
    if (speedRange) speedRange.addEventListener('input', function () {
      labPrefs.speed = Number(speedRange.value) || 1;
      saveLabPrefs();
      applySpeed();
    });

    /* пауза и шаги (п.52–53) */
    var labPaused = false;
    var pauseBtn = $('btnPause'), stepBackBtn = $('btnStepBack'), stepFwdBtn = $('btnStepFwd');
    function applyPaused() {
      var r = window.__bioRenderer;
      if (r && r.gl) r.setPaused(labPaused);
      if (pauseBtn) {
        pauseBtn.classList.toggle('is-on', labPaused);
        pauseBtn.setAttribute('aria-pressed', labPaused ? 'true' : 'false');
        var sp = pauseBtn.querySelector('span'); if (sp) sp.textContent = labPaused ? 'Пуск' : 'Пауза';
      }
      if (stepBackBtn) stepBackBtn.hidden = !labPaused;
      if (stepFwdBtn) stepFwdBtn.hidden = !labPaused;
    }
    if (pauseBtn) pauseBtn.addEventListener('click', function () { labPaused = !labPaused; applyPaused(); });
    if (stepBackBtn) stepBackBtn.addEventListener('click', function () { var r = window.__bioRenderer; if (r && r.gl) r.stepTime(-0.15); });
    if (stepFwdBtn) stepFwdBtn.addEventListener('click', function () { var r = window.__bioRenderer; if (r && r.gl) r.stepTime(0.15); });

    /* разрез (п.47) */
    var clipRange = $('clipRange'), clipVal = $('clipVal');
    function applyClip() {
      var v = Number(clipRange.value) || 0;
      clipRange.style.setProperty('--fill', v + '%');
      if (clipVal) clipVal.textContent = v > 0 ? Math.round(v) + '%' : 'выкл';
      var r = window.__bioRenderer;
      if (r && r.gl) r.setClip(v / 100);
    }
    if (clipRange) clipRange.addEventListener('input', applyClip);

    loadLabPrefs();
    applyBg();
    applySpeed();
    applySound();
    applyPaused();
    applyClip();

    var range = $('explodeRange');
    function onExplodeInput() {
      var v = Number(range.value) || 0;
      range.style.setProperty('--fill', v + '%');
      $('explodeVal').textContent = v + '%';
      if (renderer && renderer.gl) renderer.setExplode(v / 100);
    }
    range.addEventListener('input', onExplodeInput);
    onExplodeInput();

    /* клики по чипсам структур: если активен поиск — камера подлетает к структуре (п.68) */
    $('partsList').addEventListener('click', function (e) {
      var b = e.target.closest('.part-chip');
      if (b) selectPartById(b.getAttribute('data-part'), !!partsQuery);
    });

    /* поиск по структурам */
    var psInput = $('partsSearch');
    if (psInput) psInput.addEventListener('input', function () {
      partsQuery = psInput.value.trim();
      renderChips();
    });

    /* карточка структуры: закрыть, следующая, предыдущая */
    var sheetEl = $('partSheet');
    if (sheetEl) {
      /* п.186: свайп вниз по ручке закрывает карточку */
      bindSheetSwipe(sheetEl, function () {
        var r = window.__bioRenderer;
        state.selectedIdx = -1;
        if (state.isolateId !== null) exitIsolation(true);
        if (r && r.gl) r.select(-1, true);
        else onSelect(null);
      });
      sheetEl.addEventListener('click', function (e) {
        if (e.target.closest('[data-ps-close]')) {
          var r = window.__bioRenderer;
          state.selectedIdx = -1;
          if (state.isolateId !== null) exitIsolation(true); /* при выходе из изоляции возвращаем камеру */
          if (r && r.gl) r.select(-1, true);
          else onSelect(null);
          return;
        }
        if (e.target.closest('[data-ps-isolate]')) {
          if (state.selectedId) isolatePartById(state.selectedId);
          return;
        }
        if (e.target.closest('[data-ps-showall]')) {
          exitIsolation(true);
          if (state.selectedId) {
            var m = currentModel(), parts = learnableParts(m);
            for (var i = 0; i < parts.length; i++) if (parts[i].id === state.selectedId) { renderInfo(parts[i]); break; }
          }
          return;
        }
        if (e.target.closest('[data-ps-next]')) { partStep(1); return; }
        if (e.target.closest('[data-ps-prev]')) { partStep(-1); return; }
        /* п.84: центрировать камеру на структуре из карточки */
        if (e.target.closest('[data-ps-target]')) {
          if (state.selectedId) selectPartById(state.selectedId, true);
          return;
        }
        /* волна 16 (п.254): скопировать hash-ссылку на модель и структуру */
        if (e.target.closest('[data-ps-copylink]')) {
          if (state.selectedId) copyStructureLink(state.modelId, state.selectedId);
          return;
        }
        /* волна 16 (п.257): сохранить карточку структуры в PNG */
        if (e.target.closest('[data-ps-savecard]')) {
          saveStructureCardPng();
          return;
        }
        /* п.77: переход к связанному уроку курса */
        var pc = e.target.closest('[data-ps-course]');
        if (pc) {
          if (window.__bioOpenLesson) window.__bioOpenLesson(pc.getAttribute('data-ps-course'));
          return;
        }
      });
    }

    /* пресеты-фильтры над канвасом + легенда цветов + рентген/шторка — один обработчик */
    var chipsEl = $('filterChips');
    if (chipsEl) {
      chipsEl.addEventListener('click', function (e) {
        var b = e.target.closest('.filter-chip');
        if (!b) return;
        if (b.getAttribute('data-xray')) { toggleXray(); return; }
        if (b.getAttribute('data-structs')) { toggleDrawer(); return; }
        applyFilterPreset(b.getAttribute('data-filter'));
      });
    }
    var legendEl = $('filterLegend');
    if (legendEl) {
      legendEl.addEventListener('click', function (e) {
        var b = e.target.closest('.legend-chip');
        if (b) applyFilterPreset(b.getAttribute('data-filter'));
      });
    }

    /* ---------- волна 4: шторка «Все структуры» (п.69–71, 78/81) ---------- */
    var sdEl = $('structDrawer');
    if (sdEl) {
      /* п.186: свайп вниз по ручке закрывает шторку */
      bindSheetSwipe(sdEl, function () {
        toggleDrawer(false);
        stopQuizFind();
      });
      $('sdClose').addEventListener('click', function () {
        toggleDrawer(false);
        stopQuizFind();
      });
      $('sdSearch').addEventListener('input', function () {
        drawerQuery = this.value.trim();
        renderDrawerBody();
      });
      $('sdTabs').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-tab]');
        if (!b) return;
        drawerTab = b.getAttribute('data-tab');
        var btns = $('sdTabs').querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('is-on', btns[i] === b);
        renderDrawerBody();
      });
      $('sdBody').addEventListener('click', function (e) {
        var qc = e.target.closest('[data-qcat]');
        if (qc) { startQuizFind(qc.getAttribute('data-qcat')); return; }
        if (e.target.closest('[data-qagain]')) { startQuizFind(quizFind.cat); return; }
        if (e.target.closest('[data-qstop]')) { stopQuizFind(); return; }
        if (e.target.closest('[data-qskip]')) {
          quizFind.lastOk = false; quizFind.pickedName = '—'; quizFind.phase = 'feedback';
          renderDrawerBody();
          clearTimeout(quizFind.timer);
          quizFind.timer = setTimeout(function () {
            if (quizFind.i < quizFind.order.length - 1) { quizFind.i++; quizFind.phase = 'ask'; renderDrawerBody(); }
            else { quizFind.phase = 'done'; quizFind.active = false; renderDrawerBody(); }
          }, 900);
          return;
        }
        var star = e.target.closest('[data-star]');
        if (star) { e.stopPropagation(); toggleFav(star.getAttribute('data-star')); return; }
        var iso = e.target.closest('[data-iso]');
        if (iso) { e.stopPropagation(); isolatePartById(iso.getAttribute('data-iso')); return; }
        var row = e.target.closest('.sd-row');
        if (row) {
          if (state.modelId !== 'body') { setModel('body'); }
          selectPartById(row.getAttribute('data-id'), true);
        }
      });
      /* миниатюра «до» (п.79): клик — вернуть полную модель */
      var isoThumb = $('isoThumb');
      if (isoThumb) isoThumb.addEventListener('click', function () {
        exitIsolation(false);
        reRenderSelectedCard();
      });
    }

    /* ---------- волна 4: ЭКГ-кривая (п.80) ---------- */
    var ecgBtn = $('btnEcg'), ecgCanvas = $('ecgCanvas'), ecgRaf = 0, ecgOn = false, ecgColor = '';
    function ecgWave(p) {
      function g(c, w) { var d = (p - c) / w; return Math.exp(-d * d); }
      /* PQRST; зубец R чуть раньше пика сокращения (тот же такт 1/1,15 с) */
      return 0.16 * g(0.02, 0.030) - 0.12 * g(0.062, 0.012) + g(0.075, 0.013) - 0.28 * g(0.095, 0.014) + 0.30 * g(0.24, 0.050);
    }
    function drawEcg() {
      ecgRaf = 0;
      if (!ecgOn) return;
      var r = window.__bioRenderer;
      var dpr = window.devicePixelRatio || 1;
      var w = ecgCanvas.clientWidth, h = ecgCanvas.clientHeight;
      if (w && h && (ecgCanvas.width !== Math.round(w * dpr) || ecgCanvas.height !== Math.round(h * dpr))) {
        ecgCanvas.width = Math.round(w * dpr); ecgCanvas.height = Math.round(h * dpr);
      }
      var ctx = ecgCanvas.getContext('2d');
      if (!ctx || !w || !h) { ecgRaf = requestAnimationFrame(drawEcg); return; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!ecgColor) ecgColor = getComputedStyle(ecgCanvas).getPropertyValue('--ecg-line').trim() || '#e0526e';
      var t = (r && r.time !== undefined) ? r.time : performance.now() / 1000;
      var span = 2.6, mid = h * 0.62, amp = h * 0.42;
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = ecgColor;
      ctx.beginPath();
      for (var x = 0; x <= w; x += 2) {
        var p = ((t * 1.15 - (w - x) / w * span) % 1 + 1) % 1;
        var y = mid - ecgWave(p) * amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      var pHead = ((t * 1.15) % 1 + 1) % 1;
      ctx.fillStyle = ecgColor;
      ctx.beginPath(); ctx.arc(w - 2, mid - ecgWave(pHead) * amp, 2.6, 0, Math.PI * 2); ctx.fill();
      ecgRaf = requestAnimationFrame(drawEcg);
    }
    if (ecgBtn && ecgCanvas) {
      ecgBtn.addEventListener('click', function () {
        ecgOn = !ecgOn;
        ecgCanvas.hidden = !ecgOn;
        ecgBtn.classList.toggle('is-on', ecgOn);
        ecgBtn.setAttribute('aria-pressed', ecgOn ? 'true' : 'false');
        if (ecgOn) { ecgColor = ''; ecgRaf = requestAnimationFrame(drawEcg); }
        else if (ecgRaf) { cancelAnimationFrame(ecgRaf); ecgRaf = 0; }
      });
    }

    /* ---------- волна 4: размер подписей (п.75) ---------- */
    var LS_KEY = 'biolab.labelsize.v1';
    var labelSize = '1';
    try { labelSize = localStorage.getItem(LS_KEY) || '1'; } catch (e) {}
    function applyLabelSize() {
      var layer = $('labels');
      if (layer) layer.style.setProperty('--label-scale', labelSize);
      var group = $('labelSize');
      if (!group) return;
      var btns = group.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-ls') === labelSize;
        btns[i].classList.toggle('is-on', on);
        btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    var labelSizeEl = $('labelSize');
    if (labelSizeEl) {
      labelSizeEl.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-ls]');
        if (!b) return;
        labelSize = b.getAttribute('data-ls');
        storageSet(LS_KEY, labelSize);
        applyLabelSize();
      });
      applyLabelSize();
    }

    /* ---------- волна 4: ракурс между сессиями (п.82) ---------- */
    var CAM_KEY = 'biolab.cam.v1';
    function saveCam() {
      try {
        var r = window.__bioRenderer;
        if (!r || !r.gl || !r.model) return;
        storageSet(CAM_KEY, JSON.stringify({
          modelId: state.modelId,
          yaw: r.goal.yaw, pitch: r.goal.pitch, zoom: r.goal.zoom,
          target: r.goalTarget.slice()
        }));
      } catch (e) {}
    }
    function restoreCam(modelId) {
      var r = window.__bioRenderer;
      if (!r || !r.gl) return;
      var d = null;
      try { d = JSON.parse(localStorage.getItem(CAM_KEY) || 'null'); } catch (e) {}
      if (!d || d.modelId !== modelId) return;
      if (d.target && d.target.length === 3) r.flyTo({ yaw: d.yaw, pitch: d.pitch, zoom: d.zoom, target: d.target });
      else if (typeof d.yaw === 'number') r.flyTo({ yaw: d.yaw, pitch: d.pitch, zoom: d.zoom });
    }
    window.addEventListener('pagehide', saveCam);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') saveCam();
    });

    /* тест: делегирование (вопросы, настройки и режимы — через data-qa) */
    $('quizCard').addEventListener('click', function (e) {
      var opt = e.target.closest('.quiz-opt');
      if (opt && !opt.disabled) { quizChoose(Number(opt.getAttribute('data-index'))); return; }
      var act = e.target.closest('[data-qa]');
      if (!act || act.disabled) return;
      var qa = act.getAttribute('data-qa');
      if (qa === 'lesson') openLinkedLesson(act.getAttribute('data-lesson'));
      else if (qa === 'next') quizNext();
      else if (qa === 'skip') quizSkip();
      else if (qa === 'exit') quizReset();
      else if (qa === 'fifty') quizFifty();
      else if (qa === 'check-open') quizOpenCheck();
      else if (qa === 'self-yes') quizSelf(true);
      else if (qa === 'self-no') quizSelf(false);
      else if (qa === 'start-full') startQuiz('full');
      else if (qa === 'start-daily') startQuiz('daily');
      else if (qa === 'start-mistakes') startQuiz('mistakes');
      else if (qa === 'mode-normal') { quiz.livesMode = false; renderQuiz(); }
      else if (qa === 'mode-lives') { quiz.livesMode = true; renderQuiz(); }
      else if (qa === 'topic') { quiz.topic = Number(act.getAttribute('data-topic')) || 0; renderQuiz(); }
      else if (qa === 'timer') toggleTimer();
      else if (qa === 'sound') toggleSound();
      else if (qa === 'retry') startQuiz(quiz.kind);
      else if (qa === 'share') shareResult();
      else if (qa === 'home') quizReset();
    });

    renderModelHeader();
    syncTabs();
    renderChips();
    renderFilterChips();
    renderInfo(null);
    updateProgressUI();
    initTabSwipe(); /* п.185: свайп ленты вкладок + стрелки */

    /* онбординг 3D-лаборатории: один раз, флаг в localStorage */
    initOnboarding();

    /* волна 1: тема, скролл-эффекты, тосты, приветствие */
    initTheme();
    /* волна 11: режимы доступности (пп.174/175) */
    initA11yToggles();
    initScrollFx();
    initToast();
    initWelcome();

    /* подсветка текущего раздела в меню */
    var navLinks = document.querySelectorAll('.main-nav a');
    var navMap = {};
    for (var ni = 0; ni < navLinks.length; ni++) {
      var href = navLinks[ni].getAttribute('href') || '';
      if (href.charAt(0) === '#' && href.length > 1) {
        var secId = href.slice(1);
        if (document.getElementById(secId)) navMap[secId] = navLinks[ni];
      }
    }
    if ('IntersectionObserver' in window) {
      var navSpy = new IntersectionObserver(function (entries) {
        for (var k = 0; k < entries.length; k++) {
          var entry = entries[k];
          var link = navMap[entry.target.id];
          if (!link) continue;
          if (entry.isIntersecting) {
            for (var key in navMap) navMap[key].classList.remove('is-active', 'is-current');
            link.classList.add('is-active', 'is-current');
          } else {
            link.classList.remove('is-active', 'is-current');
          }
        }
      }, { rootMargin: '-38% 0px -55% 0px', threshold: 0 });
      for (var key2 in navMap) navSpy.observe(document.getElementById(key2));
    }

    /* появление блоков при скролле (п.5) */
    if ('IntersectionObserver' in window && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var els = document.querySelectorAll('.section-head, .quiz-card, .fact-card, .course-dash, .levels, .glossary-tools, .route-inner');
      var arr = Array.prototype.slice.call(els);
      arr.forEach(function (el) { el.classList.add('reveal'); });
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
        });
      }, { threshold: 0.06, rootMargin: '0px 0px -24px 0px' });
      arr.forEach(function (el) { io.observe(el); });
      /* если блок уже в зоне видимости при загрузке — показываем сразу */
      requestAnimationFrame(function () {
        arr.forEach(function (el) {
          var r = el.getBoundingClientRect();
          if (r.top < window.innerHeight * 0.95) el.classList.add('is-in');
        });
      });
    }

    /* скрытый счётчик FPS (п.64): тройной клик по версии в футере */
    (function initFpsBadge() {
      var ver = document.querySelector('.footer-version');
      if (!ver) return;
      var clicks = 0, timer = null, badge = null, raf = 0;
      function stop() {
        cancelAnimationFrame(raf); raf = 0;
        if (badge) { badge.remove(); badge = null; }
      }
      function toggle() {
        if (badge) { stop(); return; }
        badge = document.createElement('div');
        badge.id = 'fpsBadge';
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = '— fps';
        document.body.appendChild(badge);
        var frames = 0, last = performance.now();
        (function loop(now) {
          frames++;
          if (now - last >= 500) {
            badge.textContent = Math.round(frames * 1000 / (now - last)) + ' fps';
            frames = 0; last = now;
          }
          raf = requestAnimationFrame(loop);
        })(last);
      }
      ver.style.cursor = 'pointer';
      ver.addEventListener('click', function () {
        clicks++;
        clearTimeout(timer);
        timer = setTimeout(function () { clicks = 0; }, 600);
        if (clicks >= 3) { clicks = 0; toggle(); }
      });
    })();
  }

  /* ---------- онбординг 3D-лаборатории ---------- */
  var ONBOARD_KEY = 'biolab.onboard.v1';
  var ONBOARD_STEPS = [
    { ico: 'hand', title: 'Покрути модель', text: 'Потяни мышкой или пальцем — модель вращается. Колесо или щипок меняют масштаб.' },
    { ico: 'tap', title: 'Тапни на часть', text: 'Нажми на любую часть модели или её подпись — откроется карточка с описанием.' },
    { ico: 'puzzle', title: 'Разобрать по частям', text: 'Ползунок «Разобрать по частям» раздвигает модель — видно, что внутри.' }
  ];
  function initOnboarding() {
    var wrap = $('canvasWrap');
    if (!wrap) return;
    var seen = false;
    try { seen = localStorage.getItem(ONBOARD_KEY) === '1'; } catch (e) {}
    if (seen) return;
    var tip = document.createElement('div');
    tip.className = 'lab-onboard';
    tip.setAttribute('role', 'dialog');
    tip.setAttribute('aria-label', 'Как пользоваться 3D-лабораторией');
    var stepsHtml = ONBOARD_STEPS.map(function (s, i) {
      return '<div class="onb-step"><span class="onb-num">' + (i + 1) + '</span>' +
        '<span class="onb-ico">' + ICONS[s.ico] + '</span>' +
        '<span class="onb-copy"><b>' + esc(s.title) + '</b>' + esc(s.text) + '</span></div>';
    }).join('');
    tip.innerHTML = '<div class="onb-card">' + stepsHtml +
      '<button type="button" class="btn btn-primary btn-small onb-ok">Понятно</button></div>';
    wrap.appendChild(tip);
    requestAnimationFrame(function () { requestAnimationFrame(function () { tip.classList.add('is-show'); }); });
    tip.addEventListener('click', function (e) {
      if (!e.target.closest('.onb-ok')) return;
      tip.classList.remove('is-show');
      storageSet(ONBOARD_KEY, '1');
      setTimeout(function () { tip.remove(); }, 380);
    });
  }

  /* ---------- «С чего начать»: подсветка активного шага ---------- */
  function highlightNextRouteStep() {
    var cards = document.querySelectorAll('.route-card');
    if (cards.length < 3) return;
    var course = null, lab = null;
    try {
      var rawCourse = localStorage.getItem('biolab.course.v1');
      if (rawCourse) course = JSON.parse(rawCourse);
      var rawLab = localStorage.getItem('biolab.progress.v1');
      if (rawLab) lab = JSON.parse(rawLab);
    } catch (e) {}
    var lessonsDone = course && course.lessons && Object.keys(course.lessons).length > 0;
    var labDone = lab && lab.parts && Object.keys(lab.parts).length > 0;
    var examDone = !!(course && course.exam && course.exam.passed);
    var active = examDone ? 2 : (labDone ? 2 : (lessonsDone ? 1 : 0));
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('is-next', i === active);
      if (i < active) cards[i].classList.add('is-done');
    }
  }

  /* ---------- п.154: оффлайн-индикатор — бейдж при потере сети, тост при восстановлении ---------- */
  function initNetBadge() {
    var b = $('netBadge');
    if (!b) return;
    window.addEventListener('offline', function () { b.hidden = false; });
    window.addEventListener('online', function () {
      b.hidden = true;
      showToast('Сеть вернулась — работаем онлайн', 'success');
    });
    /* стартовое состояние — на случай загрузки уже без сети */
    if (!navigator.onLine) b.hidden = false;
  }

  /* ---------- п.156: тост о включении режима производительности (решение принимает engine.js) ---------- */
  window.addEventListener('biolab:perfmode', function (e) {
    showToast('Включён режим производительности', 'info');
  });

  /* ---------- п.162: тост «доступна новая версия» ----------
   SW при активации новой версии (это не первый визит — были кэши biolab-*)
   шлёт BIOLAB_UPDATE; страница показывает небыстрый тост с кнопкой «Обновить».
   Клик — перезагрузка: новый SW уже активен (skipWaiting в install). */
  window.__bioShowUpdateToast = function () {
    if ($('updateToast')) return;
    var el = document.createElement('div');
    el.className = 'update-toast';
    el.id = 'updateToast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="update-toast-text">Доступна новая версия БиоЛаб</span>' +
      '<button type="button" class="btn btn-small btn-primary" id="updateReload">Обновить</button>';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('is-show'); });
    el.addEventListener('click', function (e) {
      if (!e.target.closest('#updateReload')) return;
      el.classList.remove('is-show');
      window.location.reload();
    });
  };
  if (window.__bioPendingUpdate) window.__bioShowUpdateToast();

  /* ---------- п.163: кнопка «Установить БиоЛаб» ----------
   Кнопка появляется только когда браузер прислал beforeinstallprompt; после
   установки (appinstalled) или в standalone-режиме скрыта. На iOS события нет —
   показываем подсказку про «Поделиться → На экран Домой». */
  function initInstallButton() {
    var btn = $('installBtn');
    var hint = $('installIosHint');
    if (!btn && !hint) return;
    var standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    if (standalone || navigator.standalone) return; /* уже установлено */
    var deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      if (btn) { btn.hidden = false; if (hint) hint.hidden = true; }
    });
    if (btn) btn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function (res) {
        if (res && res.outcome === 'accepted') showToast('БиоЛаб установлен — ищи на экране приложений', 'success');
        deferred = null;
        btn.hidden = true;
      }).catch(function () { /* пользователь закрыл системный диалог — кнопка остаётся */ });
    });
    window.addEventListener('appinstalled', function () {
      deferred = null;
      if (btn) btn.hidden = true;
    });
    var isIOS = /iphone|ipad/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && hint) hint.hidden = false; /* до прихода события — но его на iOS не будет */
  }

  /* ---------- п.155: метрики в консоли при ?debug=perf — один раз после загрузки ---------- */
  if (PERF_DEBUG) {
    window.addEventListener('load', function () {
      var nav = performance.getEntriesByType('navigation')[0];
      var glb = null;
      performance.getEntriesByType('resource').forEach(function (r) {
        if (/anatomy-male\.glb/.test(r.name)) {
          glb = { start: Math.round(r.startTime), dur: Math.round(r.duration), size: r.transferSize || 0 };
        }
      });
      setTimeout(function () {
        var frames = 0, t0 = performance.now();
        function loop() {
          frames++;
          if (performance.now() - t0 < 3000) requestAnimationFrame(loop);
          else {
            console.log('%c[perf] БиоЛаб — метрики загрузки', 'font-weight:700');
            if (nav) {
              console.log('TTFB: ' + Math.round(nav.responseStart - nav.startTime) + ' мс · ' +
                'DOMContentLoaded: ' + Math.round(nav.domContentLoadedEventEnd) + ' мс · ' +
                'load: ' + Math.round(nav.loadEventEnd) + ' мс');
            }
            console.log('FPS (замер за 3 с после загрузки): ' + Math.round(frames / 3) +
              (navigator.webdriver ? ' (headless: rAF-ритм не показывает реальный FPS)' : ''));
            if (glb) console.log('GLB: старт через ' + glb.start + ' мс, загрузка ' + glb.dur + ' мс' +
              (glb.size ? ', ' + Math.round(glb.size / 1048576 * 10) / 10 + ' МБ по сети' : ' (из кэша)'));
            (window.__bioPerfMarks || []).forEach(function (m) {
              console.log('Фаза «' + m.phase + '»: ' + m.ms + ' мс');
            });
          }
        }
        requestAnimationFrame(loop);
      }, 1200);
    }, { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initNetBadge);
  else initNetBadge();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initInstallButton);
  else initInstallButton();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', highlightNextRouteStep);
  else highlightNextRouteStep();

  /* футер: текущий год (п.22) */
  var fy = document.getElementById('footerYear');
  if (fy) fy.textContent = new Date().getFullYear();
})();
