/* БиоЛаб — волна 15: геймификация (пп. 237–252 каталога).
   XP и уровни (п.239), значки-достижения (п.238), задания дня (п.240),
   стрик дней (п.242), профиль с аватаром (п.250), рекорды (п.244),
   «Большая проверка» (п.243), загадки (п.245), альбом структур (п.241),
   квест кровообращения (п.247), награда 110/110 (п.248), «уровень вверх» (п.249),
   сезонные эффекты (п.251) и пасхалки (п.252).
   Всё локально, прогресс — в localStorage (biolab.gamify.v1). Модуль самодостаточен:
   данные других разделов читает напрямую из их ключей localStorage, поэтому
   animals.js и glossary.js не трогаем. */
(function () {
  'use strict';

  var KEY = 'biolab.gamify.v1';
  /* волна 16 (п.260): локальный журнал активности по дням — для графика в профиле */
  var ACTIVITY_KEY = 'biolab.activity.v1';
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  /* seed от даты — задания дня у всех одинаковые в этот день (как «пятёрка дня», п.117) */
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
  function shuffleSeeded(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function motionOk() {
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  /* чтение чужих хранилищ: битый JSON — пустое состояние, как и у них */
  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }

  /* ---------- иконки в стиле сайта: те же градиенты из #bio-svg-defs ---------- */
  function ico(paths, grad, fill) {
    var attrs = fill
      ? ' fill="url(#' + grad + ')"'
      : ' fill="none" stroke="url(#' + grad + ')" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico-svg"><g' + attrs + '>' + paths + '</g></svg>';
  }
  var I = {
    book: ico('<path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5v-15zM4 18a2.5 2.5 0 012.5-2.5H20"/>', 'ig-bio'),
    cube: ico('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5"/>', 'ig-violet'),
    target: ico('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2"/>', 'ig-bio'),
    check: ico('<path d="M4.5 12.5l5 5L20 7"/>', 'ig-bio'),
    flag: ico('<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>', 'ig-warm'),
    bolt: ico('<path d="M13 2L5 13h5l-1 9 8-11h-5l1-9z"/>', 'ig-warm'),
    flame: ico('<path d="M12 3.5s5.5 4.6 5.5 9.3a5.5 5.5 0 01-11 0c0-2 1-3.9 2.2-5.4.3 1.3 1 2.3 2 2.6C10.4 8 11 5.6 12 3.5z"/>', 'ig-warm'),
    brain: ico('<path d="M12 4a3.2 3.2 0 00-3.2 3.2A3.4 3.4 0 006 10.5 3.3 3.3 0 007 16a3.1 3.1 0 005 2.4V4zM12 4a3.2 3.2 0 013.2 3.2A3.4 3.4 0 0118 10.5 3.3 3.3 0 0117 16a3.1 3.1 0 01-5 2.4"/>', 'ig-gold'),
    paw: ico('<circle cx="8" cy="8" r="2"/><circle cx="16" cy="8" r="2"/><circle cx="5" cy="13" r="1.7"/><circle cx="19" cy="13" r="1.7"/><path d="M12 11.5c2.5 0 4.5 2 4.5 4.2 0 1.6-1.2 2.8-2.8 2.8h-3.4c-1.6 0-2.8-1.2-2.8-2.8 0-2.2 2-4.2 4.5-4.2z"/>', 'ig-warm'),
    bulb: ico('<path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 013.6 10.8c-.7.5-1.1 1.3-1.1 2.2h-5c0-.9-.4-1.7-1.1-2.2A6 6 0 0112 3z"/>', 'ig-gold'),
    speed: ico('<path d="M4 17a8 8 0 1116 0M12 17l4-6"/><circle cx="12" cy="17" r="1.6"/>', 'ig-warm'),
    heart: ico('<path d="M12 20s-7-4.3-7-9.5C5 7.5 7 5.5 9.2 5.5c1.2 0 2.2.6 2.8 1.5.6-.9 1.6-1.5 2.8-1.5C17 5.5 19 7.5 19 10.5c0 5.2-7 9.5-7 9.5z"/>', 'ig-warm'),
    trophy: ico('<path d="M8 4h8v5a4 4 0 01-8 0V4zM8 5H5a3 3 0 003 4M16 5h3a3 3 0 01-3 4M12 13v4M9 21h6M10 17h4"/>', 'ig-gold'),
    star: ico('<path d="M12 3l2.7 5.8 6.3.7-4.7 4.2 1.3 6.2-5.6-3.2-5.6 3.2 1.3-6.2L3 9.5l6.3-.7L12 3z"/>', 'ig-gold'),
    puzzle: ico('<path d="M10 4h4v3a1.7 1.7 0 102.6 1.4c0-.5-.2-1-.6-1.4H20v4h-3a1.7 1.7 0 100 2.6c.5 0 1-.2 1.4-.6H20v4h-4v-3a1.7 1.7 0 10-2.6 1.4c.5 0 1-.2 1.4-.6H10v3H6v-4H5.6a1.7 1.7 0 111.4-2.6H10V8H8.6A1.7 1.7 0 1110 5.4V4z"/>', 'ig-violet'),
    scroll: ico('<path d="M6 4h11a2 2 0 012 2v12a2 2 0 01-2 2H8a3 3 0 01-3-3V6a2 2 0 012-2zM8 8h7M8 12h7M8 16h4"/>', 'ig-gold'),
    gift: ico('<rect x="4" y="10" width="16" height="10" rx="1.5"/><path d="M4 10h16M12 10v10M12 10s-1-4-4-4a2 2 0 000 4M12 10s1-4 4-4a2 2 0 010 4"/>', 'ig-violet'),
    snow: ico('<path d="M12 3v18M4.5 7.5l15 9M4.5 16.5l15-9M12 6l2-2M12 6l-2-2M12 18l2 2M12 18l-2 2"/>', 'ig-bio'),
    lock: ico('<path d="M7 11V8a5 5 0 0110 0v3M6 11h12v9H6v-9z"/>', 'ig-gold'),
    album: ico('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16M9 5v15M12 13.5c1.8-1.5 3.2-1.2 4.5-.4"/>', 'ig-bio'),
    quest: ico('<path d="M6 4h12v5a6 6 0 01-12 0V4zM6 20h12M12 15v5M9 20l3-2 3 2"/>', 'ig-bio'),
    camera: ico('<path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.2"/>', 'ig-bio')
  };

  /* ---------- состояние ---------- */
  var LEVEL_XP = [0, 25, 60, 110, 180, 270, 390, 540, 730, 960]; /* пороги уровней 1–10 (п.239) */
  var MAX_LEVEL = LEVEL_XP.length;

  var state = {
    name: '', avatar: 0, xp: 0, effects: true,
    unlocked: {},        /* id достижения -> дата открытия */
    terms: 0,            /* «знаю» в карточках повторения */
    awardedLessons: {},  /* урок -> 1 (XP за урок начисляется один раз) */
    daily: { date: '', counters: {}, bonus: false },
    animalBase: 0,       /* сколько животных было осмотрено на начало дня */
    streak: { count: 0, last: '' },
    records: {},         /* ключ -> { label, score, total, points, date } */
    riddles: {},         /* id -> дата разгадки */
    questDone: false,
    rewardShown: false,
    bigPlayed: false
  };

  function load() {
    var d = readJSON(KEY);
    if (!d || typeof d !== 'object') return;
    for (var k in state) {
      if (d[k] !== undefined) state[k] = d[k];
    }
    if (!state.daily || typeof state.daily !== 'object') state.daily = { date: '', counters: {}, bonus: false };
    if (!state.streak || typeof state.streak !== 'object') state.streak = { count: 0, last: '' };
    if (typeof state.animalBase !== 'number') state.animalBase = 0;
  }
  function save() {
    if (window.__bioStoreSet) window.__bioStoreSet(KEY, JSON.stringify(state));
    else { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  }

  /* ---------- чужие данные (без правок их модулей) ---------- */
  function courseStore() { return readJSON('biolab.course.v1') || {}; }
  function labStore() { return readJSON('biolab.progress.v1') || {}; }
  function learnedStructs() {
    /* считаем как сам сайт (app.js learnedCount): изученные среди текущих
       структур моделей — в хранилище могут оставаться ключи прошлых билдов */
    var MODELS = window.BIO_MODELS || [];
    var n = 0;
    var parts = labStore().parts;
    if (!parts) return 0;
    MODELS.forEach(function (m) {
      modelParts(m).forEach(function (p) { if (parts[m.id + ':' + p.id]) n++; });
    });
    return n;
  }
  function animalsSeen() {
    var d = readJSON('biolab.animals.v1');
    return (d && d.seen) ? Object.keys(d.seen).length : 0;
  }
  function factsSaved() {
    var d = readJSON('biolab.learn.v1');
    return (d && Array.isArray(d.facts)) ? d.facts.length : 0;
  }
  function stageTestsPassed() {
    var t = courseStore().tests, n = 0;
    if (t) for (var k in t) { if (t[k] && t[k].passed) n++; }
    return n;
  }
  /* живой подсчёт изучаемых структур — как в app.js: билд может меняться между волнами */
  function totalStructs() {
    var MODELS = window.BIO_MODELS || [];
    var n = 0;
    MODELS.forEach(function (m) { n += modelParts(m).length; });
    return n || 110;
  }

  /* ---------- тост: тот же элемент #toast, что и в app.js ---------- */
  var toastTimer = null;
  function showToast(text, type) {
    var t = $('toast');
    if (!t) return;
    var icoPath = type === 'success'
      ? '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8.5 12.5l2.5 2.5 4.5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
      : '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 8h.01M12 11.5v4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
    t.innerHTML = '<span class="toast-ico"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + icoPath + '</svg></span>' +
      '<span class="toast-text">' + esc(text) + '</span>';
    t.className = 'toast is-show is-' + (type || 'info');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('is-show');
      t.classList.add('is-hide');
    }, 4000);
  }

  /* ---------- XP и уровни (п.239) ---------- */
  function levelOf(xp) {
    for (var i = MAX_LEVEL - 1; i >= 0; i--) if (xp >= LEVEL_XP[i]) return i + 1;
    return 1;
  }
  function levelFloor(lv) { return LEVEL_XP[lv - 1] || 0; }
  function levelCeil(lv) { return lv >= MAX_LEVEL ? levelFloor(MAX_LEVEL) : LEVEL_XP[lv]; }

  function addXp(n, silent) {
    var before = levelOf(state.xp);
    state.xp += n;
    var after = levelOf(state.xp);
    logActivity('xp', n); /* волна 16 (п.260): XP в дневной журнал для графика */
    save();
    if (after > before) levelUpFx(after);
    if (!silent) refreshAll();
  }
  function levelUpFx(lv) {
    /* п.249: короткая ненавязчивая вспышка, уважает prefers-reduced-motion */
    if (!motionOk()) { showToast('Новый уровень: ' + lv, 'success'); return; }
    var el = document.createElement('div');
    el.className = 'levelup-fx';
    el.setAttribute('role', 'status');
    el.innerHTML = '<div class="levelup-card"><span class="levelup-ring" aria-hidden="true"></span>' +
      '<b>Уровень ' + lv + '</b><span>Так держать!</span></div>';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1800);
  }

  /* ---------- стрик дней (п.242): честно, без жалости ---------- */
  function yesterdayISO() {
    var d = new Date(); d.setDate(d.getDate() - 1);
    return todayISO(d);
  }
  function touchStreak() {
    var today = todayISO();
    if (state.streak.last === today) return;
    state.streak.count = (state.streak.last === yesterdayISO()) ? state.streak.count + 1 : 1;
    state.streak.last = today;
    if (state.streak.count === 3) showToast('Стрик: 3 дня подряд — так и держать', 'success');
    if (state.streak.count === 7) showToast('Стрик: неделя без пропусков!', 'success');
  }
  function streakBadgeText() {
    return state.streak.count > 0 && state.streak.last ? String(state.streak.count) : '0';
  }

  /* ---------- достижения (п.238) ---------- */
  var ACHIEVEMENTS = [
    { id: 'first-lesson', title: 'Первый шаг', desc: 'Пройден первый урок', icon: 'book', check: function () { var l = courseStore().lessons; return l && Object.keys(l).length >= 1; } },
    { id: 'perfect', title: 'Без ошибок', desc: '100% в тесте из 5+ вопросов', icon: 'check', check: function () { return !!state.flags.perfect; } },
    { id: 'streak3', title: 'Три дня подряд', desc: 'Занимайся 3 дня подряд', icon: 'bolt', check: function () { return state.streak.count >= 3; } },
    { id: 'streak7', title: 'Неделя силы', desc: '7 дней без пропусков', icon: 'flame', check: function () { return state.streak.count >= 7; } },
    { id: 'terms50', title: 'Словарный запас', desc: '50 терминов «знаю» в карточках', icon: 'brain', check: function () { return state.terms >= 50; } },
    { id: 'animals10', title: 'Зоолог', desc: '10 животных осмотрено', icon: 'paw', check: function () { return animalsSeen() >= 10; } },
    { id: 'facts25', title: 'Копилка фактов', desc: '25 фактов сохранено', icon: 'bulb', check: function () { return factsSaved() >= 25; } },
    { id: 'structs100', title: 'Сотня', desc: 'Изучи 100 структур лаборатории', icon: 'cube', check: function () { return learnedStructs() >= 100; } },
    { id: 'lab-all', title: 'Юный анатом', desc: 'Все структуры лаборатории', icon: 'target', check: function () { return learnedStructs() >= totalStructs(); } },
    { id: 'all-stages', title: 'Пять ступеней', desc: 'Сдай тесты всех ступеней', icon: 'flag', check: function () { return stageTestsPassed() >= 5; } },
    { id: 'big-first', title: 'Большая проверка', desc: 'Сыграй в «Большую проверку»', icon: 'speed', check: function () { return !!state.bigPlayed; } },
    { id: 'quest-heart', title: 'Круги кровообращения', desc: 'Собери путь крови', icon: 'heart', check: function () { return !!state.questDone; } }
  ];
  /* флаги событий, которые нельзя вычислить из хранилищ (100% в тесте и т.п.) */
  state.flags = state.flags || {};

  function unlock(a) {
    state.unlocked[a.id] = todayISO();
    save();
    showToast('Достижение: «' + a.title + '»', 'success');
    playChime();
  }
  function checkAchievements() {
    for (var i = 0; i < ACHIEVEMENTS.length; i++) {
      var a = ACHIEVEMENTS[i];
      if (!state.unlocked[a.id]) {
        var ok = false;
        try { ok = a.check(); } catch (e) { ok = false; }
        if (ok) unlock(a);
      }
    }
  }

  /* мягкий «дзынь» — те же осцилляторы, что в лаборатории; звук по умолчанию выключен */
  function playChime() {
    try {
      var prefs = readJSON('biolab.lab3.v1') || {};
      if (!prefs.sound) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ac = new AC();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.05, ac.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.4);
    } catch (e) { /* звук — необязательная часть, тишина лучше падения */ }
  }

  /* ---------- задания дня (п.240) ---------- */
  var DAILY_POOL = [
    { id: 'lesson1', title: 'Пройди 1 урок', target: 1, counter: 'lesson' },
    { id: 'struct5', title: 'Изучи 5 новых структур', target: 5, counter: 'struct' },
    { id: 'quizgood', title: 'Сдай любой тест на 80%+', target: 1, counter: 'quizGood' },
    { id: 'quizany', title: 'Пройди любой тест', target: 1, counter: 'quiz' },
    { id: 'daily5', title: 'Пройди «Пятёрку дня»', target: 1, counter: 'daily5' },
    { id: 'term3', title: 'Отметь 3 термина «знаю» в карточках', target: 3, counter: 'term' },
    { id: 'animal1', title: 'Осмотри одно животное', target: 1, counter: 'animal' }
  ];
  var DAILY_BONUS_XP = 15;

  function ensureDay() {
    var today = todayISO();
    if (state.daily.date === today) return;
    state.daily = { date: today, counters: {}, bonus: false };
    state.animalBase = animalsSeen();
    save();
  }
  function dailyTasks() {
    ensureDay();
    var rnd = mulberry32(dateSeed(state.daily.date + ':gamify'));
    var idx = shuffleSeeded(DAILY_POOL.map(function (_, i) { return i; }), rnd);
    return idx.slice(0, 3).map(function (i) { return DAILY_POOL[i]; });
  }
  function bumpCounter(name, n) {
    ensureDay();
    var c = state.daily.counters;
    c[name] = (c[name] || 0) + (n || 1);
    logActivity('a', n || 1); /* волна 16 (п.260): действие в дневной журнал */
    save();
    checkDailyBonus();
  }

  /* волна 16 (пп.255/256/260): журнал активности, экспорт и импорт прогресса */
  function logActivity(field, n) {
    var d = readJSON(ACTIVITY_KEY) || {};
    var today = todayISO();
    if (!d[today] || typeof d[today] !== 'object') d[today] = { a: 0, xp: 0 };
    d[today][field] = (d[today][field] || 0) + (n || 1);
    var keys = Object.keys(d).sort();
    while (keys.length > 60) delete d[keys.shift()]; /* журнал не растёт бесконечно */
    try { localStorage.setItem(ACTIVITY_KEY, JSON.stringify(d)); } catch (e) {}
  }
  function collectProgress() {
    var data = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('biolab.') === 0) data[k] = localStorage.getItem(k);
    }
    return data;
  }
  function exportProgress() {
    var payload = { app: 'biolab', v: 1, exported: new Date().toISOString(), data: collectProgress() };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'biolab-progress-' + todayISO() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    showToast('Прогресс сохранён в файл', 'success');
  }
  /* валидация: только настоящий файл БиоЛаба и только biolab.* ключи внутри */
  function validateProgressPayload(raw) {
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return { ok: false, reason: 'parse' }; }
    if (!parsed || typeof parsed !== 'object' || parsed.app !== 'biolab' || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, reason: 'shape' };
    }
    var keys = Object.keys(parsed.data);
    if (!keys.length) return { ok: false, reason: 'empty' };
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('biolab.') !== 0) return { ok: false, reason: 'keys' };
    }
    return { ok: true, data: parsed.data };
  }
  function importProgress(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var res = validateProgressPayload(String(reader.result));
      if (!res.ok) {
        showToast('Это не файл прогресса БиоЛаба — выбери файл, сохранённый кнопкой «Экспорт прогресса»', 'error');
        return;
      }
      try {
        for (var k in res.data) {
          if (k.indexOf('biolab.') === 0) localStorage.setItem(k, String(res.data[k]));
        }
        /* тост показываем уже после перезагрузки */
        try { sessionStorage.setItem('biolab.imported.v1', '1'); } catch (e2) {}
        location.reload();
      } catch (e) {
        showToast('Не удалось записать прогресс — попробуй ещё раз', 'error');
      }
    };
    reader.onerror = function () { showToast('Файл не читается — попробуй ещё раз', 'error'); };
    reader.readAsText(file);
  }
  function showImportedToastIfAny() {
    var flag = null;
    try { flag = sessionStorage.getItem('biolab.imported.v1'); } catch (e) {}
    if (!flag) return;
    try { sessionStorage.removeItem('biolab.imported.v1'); } catch (e2) {}
    showToast('Прогресс восстановлен', 'success');
  }
  /* волна 16 (п.262): режим «проектор» — тумблер в профиле (применение класса — в head-скрипте и CSS) */
  var PROJECTOR_KEY = 'biolab.projector.v1';
  function projectorOn() {
    return document.documentElement.classList.contains('projector');
  }
  function setProjector(on) {
    try { storageSetRaw(PROJECTOR_KEY, on ? '1' : ''); } catch (e) {}
    document.documentElement.classList.toggle('projector', !!on);
  }
  function storageSetRaw(key, val) {
    if (window.__bioStoreSet) { window.__bioStoreSet(key, val); return; }
    localStorage.setItem(key, val);
  }
  function checkDailyBonus() {
    if (state.daily.bonus) return;
    var all = dailyTasks().every(function (t) { return (state.daily.counters[t.counter] || 0) >= t.target; });
    if (all) {
      state.daily.bonus = true;
      save();
      addXp(DAILY_BONUS_XP, true);
      showToast('Все задания дня выполнены — бонус +' + DAILY_BONUS_XP + ' XP', 'success');
    }
  }
  function syncAnimalSeen() {
    /* осмотр животного ловим по счётчику раздела (animals.js не правим) */
    ensureDay();
    var seen = animalsSeen();
    if (seen > state.animalBase) {
      bumpCounter('animal', Math.min(seen - state.animalBase, 5));
      state.animalBase = seen;
      save();
    }
  }

  /* ---------- рекорды против себя (п.244) ---------- */
  function setRecord(key, label, score, total, points) {
    var cur = state.records[key];
    var better = !cur || (points !== undefined ? (points || 0) > (cur.points || 0) : score > cur.score);
    if (better) {
      state.records[key] = { label: label, score: score, total: total || 0, points: points, date: todayISO() };
      save();
    }
    return better;
  }
  function recordValue(r) {
    if (r.points !== undefined) return r.points + ' очк.';
    return r.total ? r.score + ' из ' + r.total : String(r.score);
  }

  /* ---------- «Пятёрка дня» пройдена — событие из app.js ---------- */
  function onQuiz(id, score, asked, pct) {
    ensureDay();
    var labels = { full: 'Тест по всему курсу', daily: 'Пятёрка дня', mistakes: 'Тренировка ошибок' };
    var label = labels[id] || (id && id.indexOf('topic-') === 0 ? 'Тест по теме' : 'Тест');
    var newRec = setRecord(id, label, score, asked);
    bumpCounter('quiz');
    if (pct >= 80) bumpCounter('quizGood');
    if (id === 'daily') bumpCounter('daily5');
    if (pct === 100 && asked >= 5) state.flags.perfect = true;
    addXp(pct >= 80 ? 20 : pct >= 60 ? 15 : pct >= 40 ? 10 : 5, true);
    touchStreak();
    checkAchievements();
    if (newRec && score > 0) showToast('Личный рекорд: ' + score + ' из ' + asked, 'success');
    refreshAll();
  }
  /* тест ступени из learn.js */
  function onTest(key, label, score, total, passed) {
    ensureDay();
    setRecord(key, label, score, total);
    var pct = total ? Math.round(score / total * 100) : 0;
    bumpCounter('quiz');
    if (pct >= 80) bumpCounter('quizGood');
    if (pct === 100 && total >= 4) state.flags.perfect = true;
    addXp(pct >= 80 ? 20 : pct >= 60 ? 15 : pct >= 40 ? 10 : 5, true);
    touchStreak();
    checkAchievements();
    refreshAll();
  }
  /* урок отмечен изученным (learn.js вызывает только для новых уроков) */
  function onLesson(lessonId) {
    ensureDay();
    if (!state.awardedLessons[lessonId]) {
      state.awardedLessons[lessonId] = 1;
      addXp(10, true);
    }
    bumpCounter('lesson');
    touchStreak();
    checkAchievements();
    refreshAll();
  }
  /* термин «знаю» в карточках */
  function onTerm() {
    ensureDay();
    state.terms++;
    bumpCounter('term');
    addXp(1, true);
    touchStreak();
    checkAchievements();
    refreshAll();
  }
  /* клик по части модели: пасхалки (п.252) + мини-игра (п.246) */
  var eggs = { heart: 0, dna: 0, heartShown: false, dnaShown: false };
  function onPartClick(modelId) {
    if (modelId === 'heart') {
      eggs.dna = 0;
      eggs.heart++;
      if (eggs.heart >= 5 && !eggs.heartShown) {
        eggs.heartShown = true;
        showToast('Сердце любит внимание ♥', 'info');
      }
    } else if (modelId === 'dna') {
      eggs.heart = 0;
      eggs.dna++;
      if (eggs.dna >= 3 && !eggs.dnaShown) {
        eggs.dnaShown = true;
        showToast('Двойная спираль — как ты ♥', 'info');
      }
    } else {
      eggs.heart = 0; eggs.dna = 0;
    }
  }

  /* ---------- конфетти (п.114-стиль, лёгкие CSS-частицы) ---------- */
  var CONFETTI_COLORS = ['#7aa5f8', '#a78bfa', '#fbbf24', '#fb7185', '#7cf29b'];
  function confettiBurst(host, n) {
    if (!host || !motionOk()) return;
    var box = document.createElement('div');
    box.className = 'gc-confetti';
    var count = n || 40;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100).toFixed(1) + '%';
      p.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      p.style.animationDelay = (Math.random() * 1.1).toFixed(2) + 's';
      p.style.animationDuration = (1.3 + Math.random() * 0.9).toFixed(2) + 's';
      p.style.setProperty('--cx', Math.round(Math.random() * 90 - 45) + 'px');
      p.style.setProperty('--rot', Math.round(Math.random() * 540 - 270) + 'deg');
      box.appendChild(p);
    }
    host.appendChild(box);
    setTimeout(function () { box.remove(); }, 3800);
  }

  /* ================= ПРОФИЛЬ (пп. 250, 238, 239, 240, 242, 244) ================= */

  var AVATARS = [
    { n: 'Клетка', d: '<circle cx="12" cy="12" r="8"/><circle cx="10" cy="10" r="2.4"/><circle cx="15" cy="14" r="1.3"/>' },
    { n: 'ДНК', d: '<path d="M9 3c2.5 2 2.5 5 0 7s-2.5 5 0 7M15 3c-2.5 2-2.5 5 0 7s2.5 5 0 7M8 7h8M8 15h8"/>' },
    { n: 'Сердце', d: '<path d="M12 19s-6-3.7-6-8C6 8 7.8 6.5 9.6 6.5c1 0 1.9.5 2.4 1.3.5-.8 1.4-1.3 2.4-1.3C16.2 6.5 18 8 18 11c0 4.3-6 8-6 8z"/>' },
    { n: 'Лист', d: '<path d="M5 19C5 10 11 5 19 5c0 8-5 13-12 13M5 19c1.8-4.2 4.4-7 8.6-8.8"/>' },
    { n: 'Микроб', d: '<circle cx="12" cy="12" r="6"/><path d="M12 6V4M12 20v-2M6 12H4M20 12h-2M7.8 7.8L6.4 6.4M16.2 16.2l1.4 1.4"/><circle cx="10.5" cy="11" r="1"/><circle cx="13.5" cy="13" r="1"/>' },
    { n: 'Мозг', d: '<path d="M12 4a3 3 0 00-3 3 3.2 3.2 0 00-2.5 3.2A3 3 0 007.5 15 3 3 0 0012 17.5V4zM12 4a3 3 0 013 3 3.2 3.2 0 012.5 3.2A3 3 0 0116.5 15 3 3 0 0112 17.5"/>' },
    { n: 'Микроскоп', d: '<path d="M9 4l4 4-5 5-4-4 5-5zM8.5 13.5l2 2M13 12c3 1 5 3.5 5 7M6 19h14"/>' },
    { n: 'Звезда', d: '<path d="M12 3l2.7 5.8 6.3.7-4.7 4.2 1.3 6.2-5.6-3.2-5.6 3.2 1.3-6.2L3 9.5l6.3-.7L12 3z"/>' }
  ];
  function avatarSvg(i, size) {
    var a = AVATARS[i % AVATARS.length];
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="url(#ig-bio)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + a.d + '</svg>';
  }

  function nameOrGuest() { return state.name.trim() || 'Гость'; }

  function xpBarHtml() {
    var lv = levelOf(state.xp);
    var floor = levelFloor(lv), ceil = levelCeil(lv);
    var pct = lv >= MAX_LEVEL ? 100 : Math.round((state.xp - floor) / (ceil - floor) * 100);
    var next = lv >= MAX_LEVEL ? 'Максимальный уровень' : 'До уровня ' + (lv + 1) + ': ' + (ceil - state.xp) + ' XP';
    return '<div class="ga-level"><div class="ga-level-top"><b>Уровень ' + lv + '</b><span>' + state.xp + ' XP · ' + esc(next) + '</span></div>' +
      '<div class="ga-xpbar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Прогресс уровня"><i style="--p:' + pct + '%"></i></div></div>';
  }

  function achievementsHtml() {
    var unlockedN = ACHIEVEMENTS.filter(function (a) { return state.unlocked[a.id]; }).length;
    var cards = ACHIEVEMENTS.map(function (a) {
      var got = state.unlocked[a.id];
      return '<div class="ga-ach' + (got ? ' is-got' : '') + '" title="' + esc(a.desc) + '">' +
        '<span class="ga-ach-ico">' + (got ? I[a.icon] : I.lock) + '</span>' +
        '<b>' + esc(a.title) + '</b><span>' + esc(got ? got : a.desc) + '</span></div>';
    }).join('');
    return '<div class="ga-card ga-card-wide"><div class="ga-card-head">' + I.trophy + '<b>Достижения</b><span>' + unlockedN + ' из ' + ACHIEVEMENTS.length + '</span></div>' +
      '<div class="ga-ach-grid">' + cards + '</div></div>';
  }

  function dailyHtml() {
    var tasks = dailyTasks();
    var rows = tasks.map(function (t) {
      var cur = Math.min(state.daily.counters[t.counter] || 0, t.target);
      var done = cur >= t.target;
      return '<li class="ga-task' + (done ? ' is-done' : '') + '"><span class="ga-task-mark" aria-hidden="true">' + (done ? I.check : '') + '</span>' +
        esc(t.title) + '<small>' + cur + '/' + t.target + '</small></li>';
    }).join('');
    var bonus = state.daily.bonus
      ? '<span class="ga-daily-bonus is-done">Бонус +' + DAILY_BONUS_XP + ' XP получен</span>'
      : '<span class="ga-daily-bonus">Все три — бонус +' + DAILY_BONUS_XP + ' XP</span>';
    return '<div class="ga-card"><div class="ga-card-head">' + I.flag + '<b>Задания дня</b><span>' + esc(state.daily.date) + '</span></div>' +
      '<ul class="ga-daily">' + rows + '</ul>' + bonus + '</div>';
  }

  function recordsHtml() {
    var keys = Object.keys(state.records);
    var body;
    if (!keys.length) {
      body = '<p class="ga-empty">Рекордов пока нет — пройди любой тест или сыграй в «Большую проверку», и первый появится здесь.</p>';
    } else {
      var rows = keys.map(function (k) {
        var r = state.records[k];
        return '<tr><td>' + esc(r.label) + '</td><td><b>' + recordValue(r) + '</b></td><td>' + esc(r.date) + '</td></tr>';
      }).join('');
      body = '<table class="ga-records"><thead><tr><th>Испытание</th><th>Лучший результат</th><th>Дата</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    return '<div class="ga-card"><div class="ga-card-head">' + I.star + '<b>Рекорды против себя</b></div>' + body + '</div>';
  }

  /* волна 16 (п.260): SVG-график активности за 14 дней */
  function graphHtml() {
    var act = readJSON(ACTIVITY_KEY) || {};
    var days = [];
    for (var i = 13; i >= 0; i--) {
      var d = new Date(); d.setDate(d.getDate() - i);
      var iso = todayISO(d);
      var e = act[iso] || {};
      days.push({ iso: iso, a: e.a || 0, xp: e.xp || 0 });
    }
    var any = days.some(function (d) { return d.a > 0 || d.xp > 0; });
    if (!any) {
      return '<div class="ga-card ga-graph-card"><div class="ga-card-head">' + I.bolt + '<b>Прогресс за 14 дней</b></div>' +
        '<p class="ga-graph-empty">Статистика появится по мере занятий — каждый день с делами добавит свой столбик.</p></div>';
    }
    var max = 1;
    days.forEach(function (d) { if (d.a > max) max = d.a; });
    var W = 280, H = 90, bw = W / 14;
    var bars = days.map(function (d, i) {
      var h = Math.round((d.a / max) * (H - 24));
      return '<rect x="' + (i * bw + 3).toFixed(1) + '" y="' + (H - 14 - h) + '" width="' + (bw - 6).toFixed(1) +
        '" height="' + h + '" rx="3" class="ga-bar"><title>' + d.iso + ': ' + d.a + ' действ.' + (d.xp ? ', ' + d.xp + ' XP' : '') + '</title></rect>';
    }).join('');
    var today = days[days.length - 1];
    return '<div class="ga-card ga-graph-card"><div class="ga-card-head">' + I.bolt + '<b>Прогресс за 14 дней</b>' +
      '<span class="ga-graph-today">сегодня: ' + today.a + ' действ. · ' + today.xp + ' XP</span></div>' +
      '<svg class="ga-graph" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="График активности за 14 дней">' +
      '<line x1="0" y1="' + (H - 14) + '" x2="' + W + '" y2="' + (H - 14) + '" class="ga-graph-axis"/>' + bars + '</svg></div>';
  }

  function profileHtml() {
    var structs = learnedStructs();
    var total = totalStructs();
    var lv = levelOf(state.xp);
    var gotAch = ACHIEVEMENTS.filter(function (a) { return state.unlocked[a.id]; }).length;
    var avatars = AVATARS.map(function (a, i) {
      return '<button type="button" class="ga-avatar' + (i === state.avatar ? ' is-on' : '') + '" data-ga="avatar" data-i="' + i + '" aria-label="Аватар: ' + esc(a.n) + '" aria-pressed="' + (i === state.avatar) + '">' + avatarSvg(i, 30) + '</button>';
    }).join('');
    var canReward = structs >= totalStructs();

    return '<div class="ga-grid">' +
      /* аватар + имя */
      '<div class="ga-card ga-card-user">' +
        '<span class="ga-avatar-big" aria-hidden="true">' + avatarSvg(state.avatar, 56) + '</span>' +
        '<div class="ga-user-main"><label class="ga-label" for="gaName">Имя (необязательно)</label>' +
        '<input type="text" id="gaName" class="ga-name" maxlength="24" placeholder="Гость" value="' + esc(state.name) + '" autocomplete="off">' +
        '<div class="ga-avatars" role="group" aria-label="Выбери аватар">' + avatars + '</div></div>' +
      '</div>' +
      /* уровень + счётчики */
      '<div class="ga-card"><div class="ga-card-head">' + I.bolt + '<b>Уровень</b></div>' + xpBarHtml() +
        '<div class="ga-stats">' +
        '<div class="ga-stat"><b>' + state.streak.count + '</b><span>стрик, дней</span></div>' +
        '<div class="ga-stat"><b>' + structs + '/' + total + '</b><span>структур</span></div>' +
        '<div class="ga-stat"><b>' + state.terms + '</b><span>терминов</span></div>' +
        '<div class="ga-stat"><b>' + animalsSeen() + '</b><span>животных</span></div>' +
        '<div class="ga-stat"><b>' + factsSaved() + '</b><span>фактов</span></div>' +
        '<div class="ga-stat"><b>' + gotAch + '</b><span>достижений</span></div>' +
        '</div></div>' +
      dailyHtml() +
      graphHtml() +
      achievementsHtml() +
      recordsHtml() +
      /* настройки и входы */
      '<div class="ga-card"><div class="ga-card-head">' + I.gift + '<b>Игры и настройки</b></div>' +
        '<div class="ga-actions">' +
        '<button type="button" class="btn btn-ghost btn-small" data-ga="album">' + I.album + 'Альбом структур <small>' + structs + '/' + total + '</small></button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-ga="quest">' + I.quest + 'Квест: круги кровообращения</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-ga="reward"' + (canReward ? '' : ' disabled') + '>' + I.scroll + 'Грамота «Юный анатом»</button>' +
        '<label class="ga-toggle"><input type="checkbox" id="gaEffects"' + (state.effects ? ' checked' : '') + '> Сезонные эффекты (снежинки)</label>' +
        '<label class="ga-toggle"><input type="checkbox" id="gaProjector"' + (projectorOn() ? ' checked' : '') + '> Режим «проектор»: крупнее шрифт для доски</label>' +
        /* волна 16 (пп.255/256): резервная копия прогресса */
        '<button type="button" class="btn btn-ghost btn-small" data-ga="exportProgress">' + I.flag + 'Экспорт прогресса (файл .json)</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-ga="importProgress">' + I.book + 'Импорт прогресса из файла</button>' +
        '</div></div>' +
      '</div>';
  }

  function renderProfile() {
    var host = $('profileHost');
    if (!host) return;
    host.innerHTML = profileHtml();
  }

  function refreshAll() {
    renderProfile();
    renderStreakBadge();
    renderMapAch();
  }

  /* делегированные обработчики профиля */
  function initProfileEvents() {
    var host = $('profileHost');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var av = e.target.closest('[data-ga="avatar"]');
      if (av) {
        state.avatar = Number(av.getAttribute('data-i')) || 0;
        save(); refreshAll();
        return;
      }
      var act = e.target.closest('[data-ga]');
      if (!act) return;
      var kind = act.getAttribute('data-ga');
      if (kind === 'album') openAlbum();
      if (kind === 'quest') openQuest();
      if (kind === 'reward' && !act.disabled) showReward();
      /* волна 16 (пп.255/256): экспорт и импорт прогресса */
      if (kind === 'exportProgress') exportProgress();
      if (kind === 'importProgress') {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json,.json';
        inp.addEventListener('change', function () { importProgress(inp.files && inp.files[0]); });
        inp.click();
      }
    });
    host.addEventListener('input', function (e) {
      if (e.target.id === 'gaName') {
        state.name = e.target.value.slice(0, 24);
        save(); /* без перерисовки — чтобы не терять фокус ввода */
      }
    });
    host.addEventListener('change', function (e) {
      if (e.target.id === 'gaEffects') {
        state.effects = e.target.checked;
        save();
        applySeason();
      }
      /* волна 16 (п.262): тумблер режима «проектор» */
      if (e.target.id === 'gaProjector') {
        setProjector(e.target.checked);
        showToast(e.target.checked ? 'Режим «проектор» включён: шрифт крупнее, лишние мелочи скрыты' : 'Режим «проектор» выключен');
      }
    });
  }

  /* ================= БЕЙДЖ СТРИКА В ШАПКЕ (п.242) ================= */
  function renderStreakBadge() {
    var pill = $('progressPill');
    if (!pill || !pill.parentNode) return;
    var badge = $('streakPill');
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'streakPill';
      badge.className = 'streak-pill';
      badge.setAttribute('role', 'img');
      pill.parentNode.insertBefore(badge, pill);
    }
    badge.setAttribute('aria-label', 'Стрик: ' + state.streak.count + ' дней подряд');
    badge.title = 'Стрик: ' + state.streak.count + ' дней подряд (действие — урок, тест или структура)';
    badge.innerHTML = I.flame + '<b>' + esc(streakBadgeText()) + '</b>';
  }

  /* ================= ОТМЕТКИ ДОСТИЖЕНИЙ НА КАРТЕ (п.237, дополнение) ================= */
  function renderMapAch() {
    var map = $('pathMap');
    if (!map || !map.parentNode) return;
    var strip = $('mapAch');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'mapAch';
      strip.className = 'map-ach';
      map.parentNode.insertBefore(strip, map.nextSibling);
    }
    var dots = ACHIEVEMENTS.map(function (a) {
      var got = !!state.unlocked[a.id];
      return '<span class="map-ach-dot' + (got ? ' is-got' : '') + '" title="' + esc(a.title + ' — ' + a.desc) + '">' + I[a.icon] + '</span>';
    }).join('');
    var gotN = ACHIEVEMENTS.filter(function (a) { return state.unlocked[a.id]; }).length;
    strip.innerHTML = '<span class="map-ach-label">Достижения · ' + gotN + ' из ' + ACHIEVEMENTS.length + '</span>' + dots;
  }

  /* ================= АЛЬБОМ СТРУКТУР (п.241) ================= */
  var album = { open: false, filter: 'all' };
  function modelParts(m) {
    var built = window.__bioModelParts && window.__bioModelParts[m.id];
    if (!built || !built.parts) return [];
    return built.parts.filter(function (p) { return p.learnable !== false; });
  }
  function albumHtml() {
    var MODELS = window.BIO_MODELS || [];
    var partsByKey = labStore().parts || {};
    var chips = '<button type="button" class="album-chip' + (album.filter === 'all' ? ' is-on' : '') + '" data-album="all">Все</button>' +
      MODELS.map(function (m) {
        return '<button type="button" class="album-chip' + (album.filter === m.id ? ' is-on' : '') + '" data-album="' + esc(m.id) + '">' + esc(m.tab || m.name) + '</button>';
      }).join('');
    var cards = '';
    var total = 0, got = 0;
    MODELS.forEach(function (m) {
      if (album.filter !== 'all' && album.filter !== m.id) return;
      var ps = modelParts(m);
      total += ps.length;
      cards += '<div class="album-group"><span class="album-group-name">' + esc(m.name) + '</span><div class="album-grid">';
      ps.forEach(function (p) {
        var key = m.id + ':' + p.id;
        var studied = !!partsByKey[key];
        if (studied) got++;
        cards += '<div class="album-card' + (studied ? ' is-studied' : ' is-silhouette') + '">' +
          '<span class="album-ico" style="--c:' + (m.accent || '#4a72d9') + '" aria-hidden="true">' + I.cube + '</span>' +
          '<b>' + (studied ? esc(p.name) : '???' ) + '</b>' +
          '<span>' + (studied ? esc(p.tag || 'изучено') : 'ещё не изучено') + '</span>' +
          '<i class="sr-only">' + (studied ? 'изучено' : 'не изучено') + '</i></div>';
      });
      cards += '</div></div>';
    });
    return '<div class="album-tools">' + chips + '</div>' +
      '<p class="album-count">Изучено ' + got + ' из ' + (album.filter === 'all' ? totalStructs() : total) + '</p>' + cards;
  }
  function openAlbum() {
    album.open = true; album.filter = 'all';
    var host = modalShell('Альбом структур', 'albumModal');
    host.querySelector('.modal-body').innerHTML = '<div id="albumBody">' + albumHtml() + '</div>';
    host.querySelector('.modal-body').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-album]');
      if (!chip) return;
      album.filter = chip.getAttribute('data-album');
      var body = $('albumBody');
      if (body) body.innerHTML = albumHtml();
    });
  }

  /* ---------- общая модальная оболочка (как флеш-карточки в learn.js) ---------- */
  function modalShell(title, id) {
    var old = $(id);
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'modal';
    el.id = id;
    el.innerHTML = '<div class="modal-backdrop" data-modal-close></div>' +
      '<div class="modal-card ' + id + '-card" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<button type="button" class="modal-close" data-modal-close aria-label="Закрыть">×</button>' +
      '<div class="' + id + '-head ga-modal-head"><span class="lesson-kicker">' + esc(title) + '</span></div>' +
      '<div class="modal-body"></div></div>';
    document.body.appendChild(el);
    if (window.__bioFocusTrap) el.__trap = window.__bioFocusTrap(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-open'); }); });
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-modal-close]')) closeModal(el);
    });
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape' && el.parentNode) { closeModal(el); }
      if (!el.parentNode) document.removeEventListener('keydown', onEsc);
    });
    return el;
  }
  function closeModal(el) {
    if (el.__trap) { el.__trap.release(); el.__trap = null; }
    el.classList.remove('is-open');
    setTimeout(function () { el.remove(); }, 260);
  }

  /* ================= КВЕСТ «СОБЕРИ СИСТЕМУ» (п.247) ================= */
  var QUEST_STEPS = [
    { id: 'ra', name: 'Правое предсердие', hint: 'сюда приходит кровь от тела' },
    { id: 'rv', name: 'Правый желудочек', hint: 'отправляет кровь к лёгким' },
    { id: 'pulm', name: 'Лёгочный ствол', hint: 'единственная артерия с венозной кровью' },
    { id: 'lungs', name: 'Лёгкие', hint: 'здесь кровь получает кислород' },
    { id: 'la', name: 'Левое предсердие', hint: 'принимает кровь от лёгких' },
    { id: 'lv', name: 'Левый желудочек', hint: 'самая сильная камера — качает в аорту' },
    { id: 'aorta', name: 'Аорта', hint: 'главная магистраль организма' },
    { id: 'body', name: 'Тело и обратно', hint: 'кислород уходит клеткам, кровь возвращается' }
  ];
  var quest = { placed: [], wrong: null };
  function questHtml() {
    var placed = quest.placed.map(function (s, i) {
      return '<li class="quest-step is-done"><span class="quest-num">' + (i + 1) + '</span>' + esc(s.name) + '</li>';
    });
    var next = QUEST_STEPS[quest.placed.length];
    var pool = QUEST_STEPS.filter(function (s) { return quest.placed.indexOf(s) === -1; });
    var rnd = mulberry32(dateSeed('quest' + quest.placed.length));
    shuffleSeeded(pool, rnd);
    var chips = pool.map(function (s) {
      var isWrong = quest.wrong === s.id;
      return '<button type="button" class="quest-chip' + (isWrong ? ' is-wrong' : '') + '" data-quest="' + esc(s.id) + '">' + esc(s.name) + '</button>';
    }).join('');
    var done = quest.placed.length >= QUEST_STEPS.length;
    var hint = done
      ? '<p class="quest-ok">Верно! Кровь проходит два круга: малый — до лёгких, большой — по всему телу.</p>' +
        '<button type="button" class="btn btn-primary btn-small" data-questshow>Показать путь на сердце</button>'
      : '<p class="quest-hint">Следующий этап: ' + esc(next.hint) + '</p>';
    return '<ol class="quest-line">' + placed.join('') + '</ol>' +
      '<div class="quest-chips" role="group" aria-label="Этапы кровообращения">' + chips + '</div>' + hint;
  }
  function openQuest() {
    quest.placed = []; quest.wrong = null;
    var host = modalShell('Квест: собери круги кровообращения', 'questModal');
    var body = host.querySelector('.modal-body');
    body.innerHTML = '<p class="quest-lead">Расставь по порядку, как кровь проходит через сердце: кликай этапы от первого к последнему.</p>' +
      '<div id="questBody">' + questHtml() + '</div>';
    body.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-quest]');
      if (chip) {
        var id = chip.getAttribute('data-quest');
        var need = QUEST_STEPS[quest.placed.length];
        if (id === need.id) {
          quest.placed.push(need);
          quest.wrong = null;
          playToneSafe(720);
        } else {
          quest.wrong = id;
          playToneSafe(196);
        }
        $('questBody').innerHTML = questHtml();
        if (quest.placed.length >= QUEST_STEPS.length) questComplete();
        return;
      }
      if (e.target.closest('[data-questshow]')) {
        closeModal(host);
        showQuestOnHeart();
      }
    });
  }
  function questComplete() {
    state.questDone = true;
    save();
    addXp(15, true);
    touchStreak();
    checkAchievements();
    showToast('Квест пройден: +15 XP', 'success');
    refreshAll();
  }
  function showQuestOnHeart() {
    /* анимация пути по модели сердца: последовательная подсветка частей */
    if (window.__bioSetModel) window.__bioSetModel('heart');
    var lab = $('lab');
    if (lab) lab.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'start' });
    var seq = ['ra', 'rv', 'pulm', 'la', 'lv', 'aorta'];
    if (!motionOk()) { if (window.__bioSelectPart) window.__bioSelectPart(seq[0], true); return; }
    var i = 0;
    var t = setInterval(function () {
      if (i >= seq.length || !window.__bioSelectPart) { clearInterval(t); return; }
      window.__bioSelectPart(seq[i], true);
      i++;
    }, 1500);
  }
  function playToneSafe(freq) {
    /* в квесте звук не критичен — тихий клик, если звук лаборатории включён */
    try {
      var prefs = readJSON('biolab.lab3.v1') || {};
      if (!prefs.sound) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ac = new AC();
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.04, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.15);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.2);
    } catch (e) { /* без звука тоже играбельно */ }
  }

  /* ================= БОЛЬШАЯ ПРОВЕРКА (п.243) ================= */
  var BIG = { COUNT: 20, LIVES: 3, TIME: 20 };
  var big = {
    screen: 'intro', run: [], i: 0, correct: 0, asked: 0, points: 0,
    lives: BIG.LIVES, picked: -1, answered: false, lastOk: false,
    timeLeft: BIG.TIME, timerInt: null, record: null
  };
  function bigQuestions() {
    var bank = (window.BIO_QUESTIONS || []).filter(function (q) {
      return q.options && typeof q.correct === 'number';
    });
    for (var i = bank.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = bank[i]; bank[i] = bank[j]; bank[j] = t;
    }
    return bank.slice(0, Math.min(BIG.COUNT, bank.length));
  }
  function renderBig() {
    var host = $('bigCheckCard');
    if (!host) return;
    if (big.screen === 'intro') {
      var best = state.records.bigcheck;
      host.innerHTML = '<div class="gc-head">' + I.speed + '<b>Большая проверка</b></div>' +
        '<p class="gc-lead">Игра вместо экзамена: ' + BIG.COUNT + ' случайных вопросов из всего банка, ' + BIG.LIVES + ' жизни и ' + BIG.TIME + ' секунд на вопрос. Чем быстрее ответ — тем больше очков.</p>' +
        (best ? '<p class="gc-record">Личный рекорд: <b>' + best.points + ' очк.</b> (' + esc(best.date) + ')</p>' : '') +
        '<button type="button" class="btn btn-primary" data-big="start">Играть</button>';
      return;
    }
    if (big.screen === 'run') {
      var q = big.run[big.i];
      var pctTime = Math.max(0, Math.round(big.timeLeft / BIG.TIME * 100));
      var lives = '';
      for (var li = 0; li < BIG.LIVES; li++) lives += '<span class="gc-life' + (li < big.lives ? '' : ' is-lost') + '" aria-hidden="true">♥</span>';
      var opts = q.options.map(function (o, oi) {
        var cls = 'gc-opt';
        if (big.answered) {
          if (oi === q.correct) cls += ' is-ok';
          else if (oi === big.picked) cls += ' is-bad';
        }
        return '<button type="button" class="' + cls + '" data-bigopt="' + oi + '"' + (big.answered ? ' disabled' : '') + '>' +
          '<span>' + esc(o) + '</span></button>';
      }).join('');
      host.innerHTML = '<div class="gc-head">' + I.speed + '<b>Большая проверка</b>' +
        '<span class="gc-meta">Вопрос ' + (big.i + 1) + '/' + big.run.length + ' · ' + big.points + ' очк.</span>' +
        '<span class="gc-lives" role="img" aria-label="Жизни: ' + big.lives + ' из ' + BIG.LIVES + '">' + lives + '</span></div>' +
        '<div class="gc-timer" aria-hidden="true"><i style="--p:' + pctTime + '%"></i><span>' + big.timeLeft + ' с</span></div>' +
        '<p class="gc-q">' + esc(q.q) + '</p>' +
        '<div class="gc-opts">' + opts + '</div>' +
        (big.answered
          ? '<div class="gc-fb ' + (big.lastOk ? 'is-ok' : 'is-bad') + '">' +
            (big.lastOk ? '<b>Верно!</b> +' + big.lastPoints + ' очк.' : '<b>Мимо.</b> Правильный ответ: ' + esc(q.options[q.correct]) + '.') +
            ' ' + esc(q.explain || '') + '</div>' +
            '<button type="button" class="btn btn-primary btn-small" data-big="next">Дальше</button>'
          : '');
      return;
    }
    /* done */
    var rec = state.records.bigcheck;
    host.innerHTML = '<div class="gc-head">' + I.trophy + '<b>Большая проверка — итог</b></div>' +
      '<div class="gc-final"><b>' + big.points + '</b><span>очков</span><i>' + big.correct + ' из ' + big.asked + ' верных</i></div>' +
      (big.record ? '<p class="gc-record is-new">Новый личный рекорд!</p>' : (rec ? '<p class="gc-record">Рекорд: ' + rec.points + ' очк.</p>' : '')) +
      '<div class="gc-actions"><button type="button" class="btn btn-primary btn-small" data-big="again">Ещё раз</button>' +
      '<button type="button" class="btn btn-ghost btn-small" data-big="intro">К описанию</button></div>';
  }
  function bigStart() {
    big.run = bigQuestions();
    if (big.run.length < 5) { showToast('Вопросы не загрузились — обнови страницу.', 'error'); return; }
    big.screen = 'run'; big.i = 0; big.correct = 0; big.asked = 0; big.points = 0;
    big.lives = BIG.LIVES; big.picked = -1; big.answered = false; big.lastOk = false; big.record = false;
    big.timeLeft = BIG.TIME;
    renderBig();
    bigArmTimer();
  }
  function bigArmTimer() {
    clearInterval(big.timerInt);
    big.timeLeft = BIG.TIME;
    var tick = 0;
    big.timerInt = setInterval(function () {
      if (big.answered) return;
      tick++;
      /* уменьшаем раз в секунду; каждые 10 тиков = 1 с */
      if (tick % 10 !== 0) return;
      big.timeLeft--;
      var tEl = document.querySelector('#bigCheckCard .gc-timer');
      if (tEl) {
        var pctTime = Math.max(0, Math.round(big.timeLeft / BIG.TIME * 100));
        tEl.innerHTML = '<i style="--p:' + pctTime + '%"></i><span>' + big.timeLeft + ' с</span>';
      }
      if (big.timeLeft <= 0) bigGrade(-1);
    }, 100);
  }
  function bigGrade(idx) {
    if (big.answered) return;
    var q = big.run[big.i];
    big.answered = true;
    big.asked++;
    var ok = idx === q.correct;
    big.lastOk = ok;
    big.picked = idx;
    if (ok) {
      big.correct++;
      /* множитель за скорость: до +10 очков сверху базовых 10 */
      var speed = Math.round(10 * Math.max(0, big.timeLeft) / BIG.TIME);
      big.lastPoints = 10 + speed;
      big.points += big.lastPoints;
    } else {
      big.lastPoints = 0;
      big.lives--;
    }
    renderBig();
  }
  function bigNext() {
    clearInterval(big.timerInt);
    if (big.lives <= 0 || big.i >= big.run.length - 1) { bigFinish(); return; }
    big.i++;
    big.answered = false; big.picked = -1; big.lastOk = false;
    renderBig();
    bigArmTimer();
  }
  function bigFinish() {
    clearInterval(big.timerInt);
    big.screen = 'done';
    big.record = setRecord('bigcheck', 'Большая проверка', big.correct, 0, big.points);
    state.bigPlayed = true;
    if (big.asked > 0 && big.correct === big.asked) state.flags.perfect = true;
    var pct = big.asked ? Math.round(big.correct / big.asked * 100) : 0;
    addXp(pct >= 80 ? 20 : pct >= 60 ? 15 : pct >= 40 ? 10 : 5, true);
    bumpCounter('quiz');
    if (pct >= 80) bumpCounter('quizGood');
    touchStreak();
    checkAchievements();
    save();
    renderBig();
    if (big.record && big.points > 0) showToast('Новый рекорд «Большой проверки»: ' + big.points + ' очк.', 'success');
    refreshAll();
  }
  function initBigCheck() {
    var host = $('bigCheckCard');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var act = e.target.closest('[data-big]');
      if (act) {
        var a = act.getAttribute('data-big');
        if (a === 'start' || a === 'again') bigStart();
        if (a === 'next') bigNext();
        if (a === 'intro') { clearInterval(big.timerInt); big.screen = 'intro'; renderBig(); }
        return;
      }
      var opt = e.target.closest('[data-bigopt]');
      if (opt) bigGrade(Number(opt.getAttribute('data-bigopt')));
    });
    renderBig();
  }

  /* ================= ЗАГАДКИ (п.245) ================= */
  var RIDDLES = [
    { id: 'r1', q: 'Я работаю 24/7 и никогда не устаю: качаю жидкость по трубам целыми сутками. Кто я?', options: ['Сердце', 'Мозг', 'Желудок', 'Лёгкие'], correct: 0, explain: 'Сердце — мышечный насос: около 100 000 сокращений в день, без выходных.' },
    { id: 'r2', q: 'Во мне хранятся инструкции для всего организма — как книга рецептов в шкафчике. Что я?', options: ['ДНК', 'АТФ', 'Глюкоза', 'Вода'], correct: 0, explain: 'ДНК хранит гены — рецепты всех белков организма.' },
    { id: 'r3', q: 'Я — электростанция клетки: превращаю сахар в энергию. Кто я?', options: ['Митохондрия', 'Рибосома', 'Лизосома', 'Ядро'], correct: 0, explain: 'В митохондриях идёт клеточное дыхание и синтезируется АТФ.' },
    { id: 'r4', q: 'Я ловлю солнечный свет и готовлю из него еду для растения. Кто я?', options: ['Хлоропласт', 'Вакуоль', 'Ядро', 'ЭПС'], correct: 0, explain: 'Хлоропласт проводит фотосинтез: свет + вода + CO₂ → глюкоза и кислород.' },
    { id: 'r5', q: 'Я — каркас, на котором держится всё тело, но сам с места не двигаюсь. Кто я?', options: ['Скелет', 'Мышцы', 'Кожа', 'Кровь'], correct: 0, explain: 'Скелет — опора и защита, а двигают его мышцы.' },
    { id: 'r6', q: 'Во мне переваривается обед, а мои стенки защищены от собственной кислоты. Что я?', options: ['Желудок', 'Печень', 'Почка', 'Трахея'], correct: 0, explain: 'Соляная кислота желудка работает по белкам, а слизь защищает его стенки.' },
    { id: 'r7', q: 'Я — фильтр организма: пропускаю кровь и отправляю лишнее дальше по тонкой трубке. Кто я?', options: ['Почка', 'Сердце', 'Лёгкое', 'Желудок'], correct: 0, explain: 'Почка фильтрует кровь миллионами нефронов; лишнее уходит мочеточником.' },
    { id: 'r8', q: 'Я передаю сигналы со скоростью до 400 км/ч, но у меня нет ни колёс, ни мотора. Что я?', options: ['Нервный импульс', 'Кровоток', 'Воздух в лёгких', 'Лимфа'], correct: 0, explain: 'По миелинизированным аксонам импульс бежит до 120 м/с — это больше 400 км/ч.' },
    { id: 'r9', q: 'Мы — близнецы в спирали: А всегда встаёт напротив Т, а Г — напротив Ц. Кто мы?', options: ['Пары оснований ДНК', 'Аминокислоты', 'Жиры', 'Сахара'], correct: 0, explain: 'Комплементарность А–Т и Г–Ц держит две цепи ДНК вместе.' },
    { id: 'r10', q: 'Я стою на страже: как только враг прорвался внутрь, я кидаюсь на него первым. Кто я?', options: ['Лейкоцит', 'Эритроцит', 'Тромбоцит', 'Спермий'], correct: 0, explain: 'Лейкоциты — клетки иммунитета: находят и уничтожают микробов.' }
  ];
  var riddlePicked = {};
  function renderRiddles() {
    var host = $('riddlesCard');
    if (!host) return;
    var solved = RIDDLES.filter(function (r) { return state.riddles[r.id]; }).length;
    var cards = RIDDLES.map(function (r) {
      var picked = riddlePicked[r.id];
      var answered = picked !== undefined;
      var opts = r.options.map(function (o, oi) {
        var cls = 'riddle-opt';
        if (answered) {
          if (oi === r.correct) cls += ' is-ok';
          else if (oi === picked) cls += ' is-bad';
        }
        return '<button type="button" class="' + cls + '" data-riddle="' + r.id + '" data-i="' + oi + '"' + (answered ? ' disabled' : '') + '>' + esc(o) + '</button>';
      }).join('');
      var mark = state.riddles[r.id] ? ' <span class="riddle-solved">разгадано ' + esc(state.riddles[r.id]) + '</span>' : '';
      return '<div class="riddle-card"><p class="riddle-q">' + esc(r.q) + '</p>' +
        '<div class="riddle-opts" role="group" aria-label="Варианты ответа">' + opts + '</div>' +
        (answered ? '<p class="riddle-explain ' + (picked === r.correct ? 'is-ok' : 'is-bad') + '">' + (picked === r.correct ? 'Верно! ' : 'Разбор: ') + esc(r.explain) + '</p>' : '') + mark + '</div>';
    }).join('');
    host.innerHTML = '<div class="gc-head">' + I.puzzle + '<b>Загадки по темам</b><span>разгадано ' + solved + ' из ' + RIDDLES.length + '</span></div>' +
      '<p class="gc-lead">Биологические загадки с разбором: выбери ответ — и узнаешь, почему он верный.</p>' +
      '<div class="riddle-list">' + cards + '</div>';
  }
  function initRiddles() {
    var host = $('riddlesCard');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-riddle]');
      if (!btn) return;
      var id = btn.getAttribute('data-riddle');
      if (riddlePicked[id] !== undefined) return;
      var idx = Number(btn.getAttribute('data-i'));
      riddlePicked[id] = idx;
      var r = RIDDLES.filter(function (x) { return x.id === id; })[0];
      var firstSolve = !state.riddles[id];
      if (firstSolve && idx === r.correct) {
        state.riddles[id] = todayISO();
        save();
        addXp(5, true);
        showToast('Загадка разгадана: +5 XP', 'success');
      }
      if (idx === r.correct) playChime();
      renderRiddles();
      refreshAll();
    });
    renderRiddles();
  }

  /* ================= НАГРАДА 110/110 (п.248) ================= */
  function showReward() {
    var old = $('rewardOverlay');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'reward-overlay';
    el.id = 'rewardOverlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Награда: грамота «Юный анатом»');
    var dateStr = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    el.innerHTML = '<div class="reward-backdrop" data-reward-close></div>' +
      '<div class="reward-card">' +
      '<div class="reward-cert">' +
      '<span class="reward-lab">БиоЛаб · 3D-лаборатория</span>' +
      '<b class="reward-title">ГРАМОТА</b>' +
      '<span class="reward-name">«Юный анатом»</span>' +
      '<p class="reward-body">вручается <b>' + esc(nameOrGuest()) + '</b> за изучение всех ' + totalStructs() + ' структур лаборатории — от клетки до организма.</p>' +
      '<span class="reward-date">' + esc(dateStr) + '</span>' +
      '</div>' +
      '<div class="reward-actions">' +
      '<button type="button" class="btn btn-primary btn-small" data-reward-png>Сохранить как PNG</button>' +
      '<button type="button" class="btn btn-ghost btn-small" data-reward-close>Закрыть</button>' +
      '</div></div>';
    document.body.appendChild(el);
    if (window.__bioFocusTrap) el.__trap = window.__bioFocusTrap(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-open'); }); });
    confettiBurst(el.querySelector('.reward-card'), 60);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-reward-close]')) {
        if (el.__trap) { el.__trap.release(); el.__trap = null; }
        el.classList.remove('is-open');
        setTimeout(function () { el.remove(); }, 260);
      }
      if (e.target.closest('[data-reward-png]')) downloadDiploma(dateStr);
    });
  }
  function downloadDiploma(dateStr) {
    try {
      var c = document.createElement('canvas');
      c.width = 1200; c.height = 800;
      var x = c.getContext('2d');
      if (!x) { showToast('Браузер не разрешил создать изображение', 'error'); return; }
      x.fillStyle = '#f6f8ff'; x.fillRect(0, 0, 1200, 800);
      x.strokeStyle = '#4a72d9'; x.lineWidth = 10;
      x.strokeRect(50, 50, 1100, 700);
      x.lineWidth = 2;
      x.strokeRect(72, 72, 1056, 656);
      x.fillStyle = '#4a72d9';
      x.font = '600 28px Georgia, serif';
      x.textAlign = 'center';
      x.fillText('БиоЛаб · 3D-лаборатория', 600, 150);
      x.font = '700 72px Georgia, serif';
      x.fillStyle = '#2b3f8f';
      x.fillText('ГРАМОТА', 600, 260);
      x.font = '600 44px Georgia, serif';
      x.fillStyle = '#e0365f';
      x.fillText('«Юный анатом»', 600, 340);
      x.font = '28px Georgia, serif';
      x.fillStyle = '#3a4466';
      x.fillText('вручается ' + nameOrGuest(), 600, 430);
      x.fillText('за изучение всех ' + totalStructs() + ' структур лаборатории', 600, 480);
      x.font = '24px Georgia, serif';
      x.fillStyle = '#7a86ab';
      x.fillText(dateStr, 600, 650);
      var a = document.createElement('a');
      a.download = 'biolab-diploma.png';
      a.href = c.toDataURL('image/png');
      a.click();
    } catch (e) {
      showToast('Не получилось сохранить PNG в этом браузере', 'error');
    }
  }
  /* вызов из app.js при изучении последней структуры */
  function onLabComplete() {
    touchStreak();
    checkAchievements();
    save();
    refreshAll();
    showReward();
    state.rewardShown = true;
    save();
  }

  /* ================= УГАДАЙ ЧАСТЬ ПО ОПИСАНИЮ (п.246) ================= */
  var guess = { active: false, phase: 'idle', rounds: [], i: 0, score: 0, lastOk: false, pickedName: '', nextTimer: null };
  function guessStart() {
    var m = currentModelDef();
    if (!m) { showToast('Сначала открой модель в лаборатории', 'error'); return; }
    var ps = modelParts(m).filter(function (p) { return p.desc || p.func; });
    if (ps.length < 3) { showToast('У этой модели мало описанных структур', 'error'); return; }
    for (var i = ps.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = ps[i]; ps[i] = ps[j]; ps[j] = t;
    }
    guess.rounds = ps.slice(0, Math.min(5, ps.length));
    guess.active = true; guess.phase = 'ask';
    guess.i = 0; guess.score = 0; guess.lastOk = false; guess.pickedName = '';
    openGuessPanel();
  }
  function currentModelDef() {
    var MODELS = window.BIO_MODELS || [];
    /* текущая модель хранится в app.js; читаем её косвенно — по активной вкладке */
    var on = document.querySelector('.model-tab[aria-selected="true"]');
    var mid = on ? on.getAttribute('data-model') : (MODELS[0] && MODELS[0].id);
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === mid) return MODELS[i];
    return MODELS[0] || null;
  }
  function guessHtml() {
    if (guess.phase === 'done') {
      var n = guess.rounds.length;
      return '<div class="guess-result"><b>' + guess.score + ' из ' + n + '</b>' +
        '<p>' + (guess.score === n ? 'Все верно — ты знаешь эту модель!' : 'Хороший ход. Заглядывай в карточки структур — и будет 5 из 5.') + '</p>' +
        '<button type="button" class="btn btn-primary btn-small" data-guess="again">Ещё раз</button></div>';
    }
    var target = guess.rounds[guess.i];
    return '<div class="guess-step">Раунд ' + (guess.i + 1) + ' из ' + guess.rounds.length + ' · счёт ' + guess.score + '</div>' +
      '<p class="guess-desc">«' + esc(target.desc || target.func) + '»</p>' +
      '<p class="guess-hint">Кликни эту структуру на модели</p>' +
      (guess.phase === 'feedback'
        ? '<p class="guess-fb ' + (guess.lastOk ? 'is-ok' : 'is-bad') + '">' +
          (guess.lastOk ? 'Верно!' : 'Это ' + esc(guess.pickedName) + '. Правильная структура подсвечена.') + '</p>'
        : '<button type="button" class="btn btn-ghost btn-small" data-guess="skip">Пропустить</button>');
  }
  function openGuessPanel() {
    var old = $('guessPanel');
    if (old) old.remove();
    var el = document.createElement('div');
    el.className = 'guess-panel';
    el.id = 'guessPanel';
    el.innerHTML = '<div class="guess-head"><b>Угадай часть по описанию</b>' +
      '<button type="button" class="guess-close" data-guess="close" aria-label="Закрыть игру">×</button></div>' +
      '<div id="guessBody">' + guessHtml() + '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      var act = e.target.closest('[data-guess]');
      if (!act) return;
      var a = act.getAttribute('data-guess');
      if (a === 'close') guessStop();
      if (a === 'skip') guessAdvance(false);
      if (a === 'again') guessStart();
    });
  }
  function guessRender() {
    var body = $('guessBody');
    if (body) body.innerHTML = guessHtml();
  }
  function guessAdvance(ok) {
    if (ok) guess.score++;
    if (guess.i < guess.rounds.length - 1) {
      guess.i++;
      guess.phase = 'ask'; guess.lastOk = false; guess.pickedName = '';
      guessRender();
    } else {
      guess.phase = 'done'; guess.active = false;
      addXp(guess.score * 2, true);
      touchStreak();
      checkAchievements();
      save();
      guessRender();
      refreshAll();
      showToast('Мини-игра: ' + guess.score + ' из ' + guess.rounds.length, guess.score === guess.rounds.length ? 'success' : 'info');
    }
  }
  /* вызов из app.js: клик по модели во время игры — это ответ */
  function interceptPick(modelId, part) {
    if (!guess.active || guess.phase !== 'ask' || !part) return false;
    var target = guess.rounds[guess.i];
    guess.phase = 'feedback';
    guess.lastOk = part.id === target.id;
    guess.pickedName = part.name || part.id;
    if (window.__bioSelectPart) window.__bioSelectPart(target.id, true);
    guessRender();
    guess.nextTimer = setTimeout(function () { guessAdvance(guess.lastOk); }, 1900);
    return true; /* клик съеден: обычный выбор части не делаем */
  }
  function guessStop() {
    clearTimeout(guess.nextTimer);
    guess.active = false; guess.phase = 'idle';
    var el = $('guessPanel');
    if (el) el.remove();
  }
  /* кнопка входа в лаборатории */
  function initGuessButton() {
    var tools = document.querySelector('#stageCard .stage-tools');
    if (!tools) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool-btn';
    b.id = 'btnGuess';
    b.title = 'Мини-игра: угадай часть по описанию';
    b.setAttribute('aria-label', 'Мини-игра: угадай часть по описанию');
    b.setAttribute('data-tip', 'Угадай часть');
    b.innerHTML = I.puzzle + '<span>Угадай</span>';
    b.addEventListener('click', function () { guessStop(); guessStart(); });
    tools.appendChild(b);
  }

  /* ================= СЕЗОННЫЕ ЭФФЕКТЫ (п.251) ================= */
  /* механизм расширяемый: добавляй диапазоны дней (месяц 0–11) — остальное сделает applySeason */
  var SEASONS = [
    { id: 'newyear', month: 11, dayFrom: 20, dayTo: 31, snow: true, greet: 'С наступающим Новым годом — отличное время для открытий!', greetExact: 'С Новым годом! Пусть год будет полон открытий.' }
  ];
  var seasonForce = null; /* QA: подменённая дата для проверки сезонных эффектов */
  function seasonOf(d) {
    d = seasonForce || d || new Date();
    for (var i = 0; i < SEASONS.length; i++) {
      var s = SEASONS[i];
      if (d.getMonth() === s.month && d.getDate() >= s.dayFrom && d.getDate() <= s.dayTo) return s;
    }
    return null;
  }
  function applySeason() {
    var layer = $('seasonLayer');
    var s = seasonOf();
    if (!s || !state.effects || !motionOk()) {
      if (layer) layer.remove();
    } else {
      if (!layer) {
        layer = document.createElement('div');
        layer.id = 'seasonLayer';
        layer.className = 'season-layer';
        layer.setAttribute('aria-hidden', 'true');
        for (var i = 0; i < 16; i++) {
          var f = document.createElement('i');
          f.style.left = (Math.random() * 100).toFixed(1) + '%';
          f.style.animationDelay = (Math.random() * 12).toFixed(1) + 's';
          f.style.animationDuration = (9 + Math.random() * 7).toFixed(1) + 's';
          f.style.opacity = (0.35 + Math.random() * 0.4).toFixed(2);
          f.style.transform = 'scale(' + (0.6 + Math.random() * 0.8).toFixed(2) + ')';
          layer.appendChild(f);
        }
        document.body.appendChild(layer);
      }
    }
    /* приветствие в приветственном окне (оно показывается один раз) */
    var card = document.querySelector('#welcome .welcome-card');
    if (card && !$('seasonGreet')) {
      var p = document.createElement('p');
      p.className = 'welcome-season';
      p.id = 'seasonGreet';
      var today = new Date();
      p.textContent = (s && today.getDate() === s.dayTo) ? s.greetExact : (s ? s.greet : '');
      if (p.textContent) card.insertBefore(p, card.querySelector('.btn, button'));
    }
  }

  /* ================= ПАСХАЛКИ: KONAMI (п.252) ================= */
  var KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  var konamiIdx = 0;
  function initKonami() {
    document.addEventListener('keydown', function (e) {
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      konamiIdx = (k === KONAMI[konamiIdx]) ? konamiIdx + 1 : (k === KONAMI[0] ? 1 : 0);
      if (konamiIdx === KONAMI.length) {
        konamiIdx = 0;
        confettiBurst(document.body, 60);
        showToast('Секретный код найден!', 'success');
      }
    });
  }

  /* ---------- викторина животных: рекорд по счётчику раздела (без правок animals.js) ---------- */
  function initAnimalsObserver() {
    var sec = $('animals');
    if (!sec || !('MutationObserver' in window)) return;
    var obs = new MutationObserver(function () {
      /* осмотр животных */
      syncAnimalSeen();
      /* итог викторины: «Результат: X из 5» */
      var res = sec.querySelector('.a-quiz-result b');
      if (res && !res.__counted) {
        var m = /Результат:\s*(\d+)\s*из\s*(\d+)/.exec(res.textContent);
        if (m) {
          res.__counted = true;
          var score = Number(m[1]), total = Number(m[2]);
          setRecord('animals-quiz', 'Викторина животных', score, total);
          bumpCounter('quiz');
          addXp(score * 2, true);
          touchStreak();
          checkAchievements();
          refreshAll();
        }
      }
    });
    obs.observe(sec, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- переход по датам во время открытой страницы (полночь) ---------- */
  function initMidnightCheck() {
    setInterval(function () {
      if (state.daily.date !== todayISO()) { ensureDay(); refreshAll(); }
    }, 60000);
  }

  /* ================= СБОРКА ================= */
  function init() {
    load();
    ensureDay();
    initProfileEvents();
    showImportedToastIfAny(); /* волна 16 (п.256): тост «Прогресс восстановлен» после перезагрузки */
    initBigCheck();
    initRiddles();
    initGuessButton();
    initKonami();
    initAnimalsObserver();
    initMidnightCheck();
    renderProfile();
    renderStreakBadge();
    renderMapAch();
    /* карта «путь биолога» перерисовывается learn.js — обновляем полосу после её сборки */
    window.__bioIdle(function () { renderMapAch(); });
    /* части тела появляются асинхронно после сборки GLB (app.js onBuilt → setTotal):
       пока их нет, счётчики профиля и альбома показывают неполный итог —
       перерисовываем, когда лаборатория сообщит финальный total */
    document.addEventListener('biolab:lab-progress', function (e) {
      if (e.detail && e.detail.total) refreshAll();
    });
    window.addEventListener('load', function () {
      renderMapAch();
      applySeason();
      setTimeout(refreshAll, 1500); /* страховка, если событие уже прошло */
    });
    applySeason();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* публичный API: точки интеграции из app.js / learn.js и отладки */
  window.BioGamify = {
    onStructure: function (modelId, partId) {
      ensureDay();
      bumpCounter('struct');
      addXp(1, true);
      touchStreak();
      checkAchievements();
      refreshAll();
    },
    onLabComplete: onLabComplete,
    onLesson: onLesson,
    onTerm: onTerm,
    onTest: onTest,
    onQuiz: onQuiz,
    onPartClick: onPartClick,
    interceptPick: interceptPick,
    guessStop: guessStop,
    openAlbum: openAlbum,
    openQuest: openQuest,
    showReward: showReward,
    /* отладка/QA: подставить XP или форсировать сезон без правки кода */
    debug: {
      setXp: function (n) { state.xp = Number(n) || 0; save(); refreshAll(); },
      addStructs: function (n) {
        /* подставить N изученных структур: дополняем parts тестовыми ключами */
        var key = 'biolab.progress.v1';
        var d = readJSON(key) || { parts: {} };
        var MODELS = window.BIO_MODELS || [];
        var all = [];
        MODELS.forEach(function (m) { modelParts(m).forEach(function (p) { all.push(m.id + ':' + p.id); }); });
        var added = 0;
        for (var i = 0; i < all.length && added < (Number(n) || 0); i++) {
          if (!d.parts[all[i]]) { d.parts[all[i]] = true; added++; }
        }
        try { localStorage.setItem(key, JSON.stringify(d)); } catch (e) {}
        refreshAll();
      },
      setStreak: function (count, daysAgo) {
        var d = new Date(); d.setDate(d.getDate() - (Number(daysAgo) || 0));
        state.streak = { count: Number(count) || 0, last: todayISO(d) };
        save(); refreshAll();
      },
      season: function (month, day) {
        /* форс сезона для проверки: месяц 0–11; null — вернуть как было */
        seasonForce = (month === null) ? null : new Date(new Date().getFullYear(), month, day || 20, 12);
        applySeason();
        return !!seasonOf();
      },
      importFromFile: function (file) { importProgress(file); }, /* QA: проверка импорта без файлового диалога */
      state: function () { return state; },
      save: save
    }
  };
})();
