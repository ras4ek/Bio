/* БиоЛаб — волна 2: навигация и поиск (пункты 25–34, 38, 39)
   Поиск по сайту, мобильное меню, горячие клавиши, история посещений,
   плавные якоря с дружелюбной обработкой битых хэшей, шеринг разделов. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function smoothPref() {
    return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth';
  }

  var toastTimer = null;
  function showToast(text, type) {
    var t = $('toast');
    if (!t) return;
    /* не перебиваем «жирные» тосты волны 1 с иконками: пишем в тот же элемент */
    t.innerHTML = '<span class="toast-text"></span>';
    t.querySelector('.toast-text').textContent = text;
    t.className = 'toast is-show is-' + (type || 'info');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('is-show');
      t.classList.add('is-hide');
    }, 3200);
  }

  /* ================= п.39/32: якоря и битые ссылки ================= */
  function initAnchors() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href').slice(1);
      if (!id) return;
      var target = document.getElementById(id);
      if (!target) {
        e.preventDefault();
        showToast('Раздел не найден', 'error');
        return;
      }
      e.preventDefault();
      /* п.198: если для раздела есть сохранённая позиция — возвращаемся сразу
         в неё (без smooth-анимации, чтобы не спорить с якорным скроллом) */
      if (!restoreSectionScroll(id)) {
        target.scrollIntoView({ behavior: smoothPref(), block: 'start' });
      }
      history.pushState(null, '', '#' + id);
    });

    window.addEventListener('hashchange', function () {
      var h = location.hash.slice(1);
      /* п.226: #lesson-* открывает урок, волна 16: #lab/... — модель и структура (app.js) */
      if (h && h.indexOf('lesson-') !== 0 && h.indexOf('lab/') !== 0 && !document.getElementById(h)) {
        showToast('Раздел не найден', 'error');
        history.replaceState(null, '', location.pathname + location.search);
      }
    });

    /* битый хэш при первом открытии ссылки (п.226: #lesson-* обслуживает learn.js, #lab/... — app.js) */
    var initial = location.hash.slice(1);
    if (initial && initial.indexOf('lesson-') !== 0 && initial.indexOf('lab/') !== 0 && !document.getElementById(initial)) {
      showToast('Раздел не найден', 'error');
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  /* ================= п.33: история посещений ================= */
  var HISTORY_KEY = 'biolab.history.v1';
  var SECTIONS = [
    { id: 'course', name: 'Курс' },
    { id: 'lab', name: '3D-лаборатория' },
    { id: 'human', name: 'Человек' },
    { id: 'excursions', name: 'Экскурсии' },
    { id: 'animals', name: 'Животные' },
    { id: 'quiz', name: 'Быстрая проверка' },
    { id: 'exam', name: 'Проверь себя' },
    { id: 'glossary', name: 'Словарь' },
    { id: 'facts', name: 'Факты' },
    { id: 'howto', name: 'Как учиться' }
  ];
  function sectionName(id) {
    for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].id === id) return SECTIONS[i].name;
    return id;
  }
  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveHistory(list) {
    /* п.161: запись через общий помощник — квота/приватный режим с тостом */
    window.__bioStoreSet(HISTORY_KEY, JSON.stringify(list));
  }
  function recordVisit(id, name) {
    var list = loadHistory();
    if (list.length && list[0].id === id) return;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { list.splice(i, 1); break; }
    list.unshift({ id: id, name: name || sectionName(id) });
    saveHistory(list.slice(0, 5));
    renderRecent();
  }
  function initVisitTracking() {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      for (var k = 0; k < entries.length; k++) {
        if (entries[k].isIntersecting) recordVisit(entries[k].target.id);
      }
    }, { rootMargin: '-40% 0px -40% 0px' });
    SECTIONS.forEach(function (s) {
      var el = document.getElementById(s.id);
      if (el) io.observe(el);
    });
    /* выбор модели — тоже посещение: «Модель: …» */
    document.addEventListener('click', function (e) {
      var tab = e.target.closest('.model-tab');
      if (!tab) return;
      var mid = tab.getAttribute('data-model');
      var m = (window.BIO_MODELS || []).filter(function (x) { return x.id === mid; })[0];
      if (m) recordVisit('lab:' + mid, 'Модель: ' + m.name);
    });
  }
  function navigateEntry(entryId) {
    if (entryId.indexOf('lab:') === 0) {
      var mid = entryId.slice(4);
      var tab = document.querySelector('.model-tab[data-model="' + mid + '"]');
      if (tab) tab.click();
      var lab = $('lab');
      if (lab) lab.scrollIntoView({ behavior: smoothPref(), block: 'start' });
      history.pushState(null, '', '#lab');
      return;
    }
    var el = document.getElementById(entryId);
    if (!el) { showToast('Раздел не найден', 'error'); return; }
    el.scrollIntoView({ behavior: smoothPref(), block: 'start' });
    history.pushState(null, '', '#' + entryId);
  }
  function renderRecent() {
    var host = $('mmRecent');
    if (!host) return;
    var list = loadHistory();
    if (!list.length) {
      host.innerHTML = '<span class="mm-empty">Пока пусто — открой любой раздел</span>';
      return;
    }
    host.innerHTML = list.map(function (r) {
      return '<button type="button" class="mm-item" data-recent="' + esc(r.id) + '">' + esc(r.name) + '</button>';
    }).join('');
  }

  /* ================= п.27: мобильное меню ================= */
  function initMobileMenu() {
    var menu = $('mobileMenu');
    var btn = $('burgerBtn');
    if (!menu || !btn) return;
    var panel = menu.querySelector('.mm-panel');

    function isOpen() { return !menu.hidden && menu.classList.contains('is-open'); }
    function open() {
      renderRecent();
      menu.hidden = false;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { menu.classList.add('is-open'); });
      });
      btn.setAttribute('aria-expanded', 'true');
      document.body.classList.add('modal-lock');
      /* п.177: Tab не выходит из меню, при закрытии фокус возвращается на бургер */
      menu.__trap = window.__bioFocusTrap ? window.__bioFocusTrap(menu) : null;
      var card = menu.querySelector('.mm-panel');
      if (window.__bioFocusDialog && card) window.__bioFocusDialog(card);
    }
    function close() {
      if (menu.hidden) return;
      menu.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('modal-lock');
      if (menu.__trap) { menu.__trap.release(); menu.__trap = null; }
      setTimeout(function () { menu.hidden = true; }, 320);
    }
    function toggle() { if (isOpen()) close(); else open(); }

    btn.addEventListener('click', toggle);
    menu.addEventListener('click', function (e) {
      if (e.target.closest('[data-mm-close]')) { close(); return; }
      var item = e.target.closest('.mm-link, .mm-item');
      if (item) {
        var recent = item.getAttribute('data-recent');
        /* даём обработчику якорей отработать — закрываем следом */
        if (recent) setTimeout(function () { navigateEntry(recent); }, 30);
        close();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) close();
    });
    /* закрытие свайпом влево */
    var startX = null, startY = null;
    if (panel) {
      panel.addEventListener('pointerdown', function (e) { startX = e.clientX; startY = e.clientY; });
      panel.addEventListener('pointerup', function (e) {
        if (startX === null) return;
        var dx = e.clientX - startX, dy = e.clientY - startY;
        if (dx < -48 && Math.abs(dy) < 60) close();
        startX = startY = null;
      });
      panel.addEventListener('pointercancel', function () { startX = startY = null; });
    }
  }

  /* ================= п.34: горячие клавиши ================= */
  function overlayOpen() {
    var s = $('searchOverlay'), m = $('mobileMenu');
    if (s && !s.hidden) return true;
    if (m && !m.hidden) return true;
    /* модалки уроков/тестов learn.js */
    return !!document.querySelector('.modal.is-open');
  }
  function initHotkeys() {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') return; /* оверлеи закрывают свои обработчики */
      var t = e.target, tag = (t && t.tagName || '').toLowerCase();
      var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable);
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        openSearch();
        return;
      }
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= 9 && !overlayOpen()) {
        var s = SECTIONS[n - 1];
        if (s) navigateEntry(s.id);
      }
    });
  }

  /* ================= пп.25–26: поиск по всему сайту ================= */
  var searchIndex = null;
  var GROUP_ORDER = ['Модели', 'Структуры', 'Уроки', 'Термины', 'Факты', 'Животные'];
  var GROUP_LIMIT = 5;

  function stemRu(w) {
    /* мягкая морфология: отрезаем частые окончания, чтобы «митохондрия»
       находила «Митохондрии», а «сердце» — «Сердца» */
    return w.replace(/(ами|ями|ов|ев|ий|ый|ой|ая|яя|ое|ее|ые|ие|ах|ях|ам|ям|ом|ем|ой|ей|у|ю|а|я|ы|и|е|ь|о)$/i, '');
  }
  function matches(needle, hay) {
    if (!needle) return true;
    if (hay.indexOf(needle) >= 0) return true;
    var nw = needle.split(/\s+/).map(stemRu).filter(Boolean);
    if (!nw.length) return false;
    var hw = hay.split(/[^a-zа-яё0-9]+/i);
    return nw.every(function (n) {
      return hw.some(function (h) { return h.toLowerCase().indexOf(n) === 0; });
    });
  }
  function scoreItem(q, item) {
    var title = item.title.toLowerCase();
    var sub = (item.sub || '').toLowerCase();
    var text = (item.text || '').toLowerCase();
    if (title.indexOf(q) === 0) return 4;
    if (title.indexOf(q) >= 0) return 3;
    if (sub.indexOf(q) >= 0) return 2;
    if (text.indexOf(q) >= 0) return 1;
    if (matches(q, title)) return 2.5;
    if (matches(q, sub)) return 1.5;
    if (matches(q, text)) return 0.5;
    return 0;
  }

  function buildIndex() {
    searchIndex = [];
    var models = window.BIO_MODELS || [];
    var partsByModel = window.__bioModelParts || {};
    var spec = (window.BIO_ANATOMY && window.BIO_ANATOMY.spec) || [];

    models.forEach(function (m) {
      searchIndex.push({
        type: 'Модели', title: m.name, sub: m.badge || '', text: m.about || '',
        model: m.id
      });
      if (m.id === 'body') {
        /* 50 структур анатомии — из SPEC anatomy.js */
        spec.forEach(function (s) {
          if (s.learnable === false || !s.name) return;
          searchIndex.push({
            type: 'Структуры', title: s.name, sub: 'Тело человека · ' + (s.tag || ''),
            text: (s.desc || '') + ' ' + (s.func || '') + ' ' + (s.fact || ''),
            model: 'body', part: s.id
          });
        });
      } else {
        var built = partsByModel[m.id];
        ((built && built.parts) || []).forEach(function (p) {
          if (p.learnable === false) return;
          searchIndex.push({
            type: 'Структуры', title: p.name, sub: m.name + ' · ' + (p.tag || ''),
            text: ((p.desc || '') + ' ' + (p.func || '') + ' ' + (p.fact || '')),
            model: m.id, part: p.id
          });
        });
      }
    });

    var course = window.BIO_COURSE || {};
    (course.levels || []).forEach(function (lv) {
      (lv.lessons || []).forEach(function (ls) {
        var txt = (ls.blocks || []).map(function (b) { return b.p || b.h || b.note || (b.list || []).join(' '); }).join(' ');
        searchIndex.push({
          type: 'Уроки', title: ls.title, sub: 'Ступень ' + lv.num + ' · ' + ls.minutes + ' мин',
          text: (ls.lead || '') + ' ' + txt, lesson: ls.id
        });
      });
    });

    (window.BIO_GLOSSARY || []).forEach(function (g) {
      searchIndex.push({ type: 'Термины', title: g.t, sub: g.c, text: g.d });
    });

    (window.__bioFacts || []).forEach(function (f, i) {
      searchIndex.push({ type: 'Факты', title: f.title, sub: 'Факт ' + (i + 1), text: f.text });
    });

    var animals = window.__bioAnimals || {};
    (animals.groups || []).forEach(function (g) {
      searchIndex.push({
        type: 'Животные', title: g.name, sub: g.sys || '',
        text: (g.desc || '') + ' ' + (g.fact || '') + ' ' + (g.list || []).join(' ')
      });
    });
    (animals.records || []).forEach(function (r) {
      searchIndex.push({ type: 'Животные', title: r.title || r.name || '', sub: 'Рекорд · ' + (r.value || ''), text: r.text || '' });
    });
    /* волна 8: каталог видов — поиск находит животное и открывает его карточку */
    (animals.species || []).forEach(function (s) {
      searchIndex.push({
        type: 'Животные', title: s.name, sub: 'Каталог · ' + (s.group || ''),
        text: (s.desc || '') + ' ' + (s.facts || []).join(' '),
        animal: s.name
      });
    });
  }

  function hl(text, q) {
    var idx = text.toLowerCase().indexOf(q);
    if (idx >= 0) {
      return esc(text.slice(0, idx)) + '<mark>' + esc(text.slice(idx, idx + q.length)) + '</mark>' + esc(text.slice(idx + q.length));
    }
    /* морфологический вариант: «митохондрия» → подсветить «митохондрии» */
    var stems = q.split(/\s+/).map(stemRu).filter(Boolean);
    for (var i = 0; i < stems.length; i++) {
      var re = new RegExp('(' + stems[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[а-яёa-z]*)', 'i');
      var m = re.exec(text);
      if (m && m[1]) {
        return esc(text.slice(0, m.index)) + '<mark>' + esc(m[1]) + '</mark>' + esc(text.slice(m.index + m[1].length));
      }
    }
    return esc(text);
  }
  function snippet(text, q) {
    if (!text) return '';
    var lower = text.toLowerCase(), idx = lower.indexOf(q);
    if (idx < 0) {
      var words = lower.split(/\s+/).map(stemRu).filter(Boolean);
      for (var i = 0; i < words.length; i++) {
        idx = lower.indexOf(words[i]);
        if (idx >= 0) break;
      }
    }
    if (idx < 0) idx = 0;
    var from = Math.max(0, idx - 50);
    var piece = (from > 0 ? '…' : '') + text.slice(from, from + 120).trim() + (from + 120 < text.length ? '…' : '');
    return '<p class="sr-text">' + hl(piece, q) + '</p>';
  }

  function runSearch(q) {
    var host = $('searchResults');
    if (!host) return;
    var query = q.trim().toLowerCase();
    if (!query) { renderSearchHome(host); return; }
    var hits = [];
    for (var i = 0; i < searchIndex.length; i++) {
      var sc = scoreItem(query, searchIndex[i]);
      if (sc > 0) hits.push({ item: searchIndex[i], score: sc });
    }
    hits.sort(function (a, b) { return b.score - a.score; });
    if (!hits.length) {
      host.innerHTML = '<div class="search-empty"><b>Ничего не нашлось</b><span>Попробуй другое слово: «клетка», «ДНК», «сердце»…</span></div>';
      return;
    }
    var byType = {};
    hits.forEach(function (h) { (byType[h.item.type] = byType[h.item.type] || []).push(h.item); });
    var html = '';
    GROUP_ORDER.forEach(function (type) {
      var list = byType[type];
      if (!list) return;
      html += '<div class="sr-group"><div class="sr-group-title">' + esc(type) +
        ' <span>' + list.length + '</span></div>';
      list.slice(0, GROUP_LIMIT).forEach(function (item) {
        html += '<button type="button" class="sr-item" data-sr="' + searchIndex.indexOf(item) + '">' +
          '<span class="sr-main"><span class="sr-title">' + hl(item.title, query) + '</span>' +
          (item.sub ? '<span class="sr-sub">' + hl(item.sub, query) + '</span>' : '') + '</span>' +
          '</button>';
      });
      if (list.length > GROUP_LIMIT) html += '<div class="sr-more">…и ещё ' + (list.length - GROUP_LIMIT) + '</div>';
      html += '</div>';
    });
    /* сниппеты: текст показываем у первого результата каждой группы */
    host.innerHTML = html;
    attachSnippet(host, query);
  }
  function attachSnippet(host, query) {
    var items = host.querySelectorAll('.sr-item');
    for (var i = 0; i < items.length; i++) {
      var item = searchIndex[Number(items[i].getAttribute('data-sr'))];
      if (!item || !item.text) continue;
      var g = items[i].closest('.sr-group');
      if (g.getAttribute('data-snipped')) continue;
      g.setAttribute('data-snipped', '1');
      items[i].insertAdjacentHTML('beforeend', snippet(item.text, query));
    }
  }
  function renderSearchHome(host) {
    var html = '<div class="sr-group"><div class="sr-group-title">Разделы <span>' + SECTIONS.length + '</span></div>';
    SECTIONS.slice(0, 8).forEach(function (s, i) {
      html += '<button type="button" class="sr-item" data-goto-section="' + s.id + '">' +
        '<span class="sr-main"><span class="sr-title">' + esc(s.name) + '</span>' +
        '<span class="sr-sub">клавиша ' + (i + 1) + '</span></span></button>';
    });
    host.innerHTML = html + '</div>';
  }

  function openSearch() {
    var overlay = $('searchOverlay');
    var input = $('siteSearch');
    if (!overlay) return;
    if (!searchIndex) buildIndex();
    overlay.hidden = false;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { overlay.classList.add('is-open'); });
    });
    document.body.classList.add('modal-lock');
    /* п.177: Tab не выходит из поиска, при закрытии фокус возвращается на открывателя */
    overlay.__trap = window.__bioFocusTrap ? window.__bioFocusTrap(overlay) : null;
    if (input) { input.value = ''; input.focus(); }
    runSearch('');
    input.addEventListener('input', function () { runSearch(input.value); });
  }
  function closeSearch() {
    var overlay = $('searchOverlay');
    if (!overlay || overlay.hidden) return;
    overlay.classList.remove('is-open');
    document.body.classList.remove('modal-lock');
    if (overlay.__trap) { overlay.__trap.release(); overlay.__trap = null; }
    setTimeout(function () { overlay.hidden = true; }, 260);
  }
  function searchAction(item) {
    closeSearch();
    if (item.model) {
      window.__bioSetModel(item.model);
      setTimeout(function () {
        var r = window.__bioRenderer;
        if (item.part && r && r.gl) {
          for (var i = 0; i < r.parts.length; i++) {
            if (r.parts[i].def.id === item.part) { r.select(i, true); break; }
          }
        }
        var lab = $('lab');
        if (lab) lab.scrollIntoView({ behavior: smoothPref(), block: 'start' });
        history.pushState(null, '', '#lab');
      }, 220);
      return;
    }
    if (item.lesson && window.__bioOpenLesson) { window.__bioOpenLesson(item.lesson); return; }
    if (item.animal && window.__bioOpenAnimal) { window.__bioOpenAnimal(item.animal); return; }
    if (item.type === 'Термины' && window.__bioFocusGlossary) { window.__bioFocusGlossary(item.title); return; }
    if (item.type === 'Факты') { navigateEntry('facts'); return; }
    if (item.type === 'Животные') { navigateEntry('animals'); return; }
  }
  function initSearch() {
    var overlay = $('searchOverlay');
    if (!overlay) return;
    var toggle = $('searchToggle');
    if (toggle) toggle.addEventListener('click', openSearch);
    var input = $('siteSearch');
    if (input) input.addEventListener('input', function () { runSearch(input.value); });
    overlay.addEventListener('click', function (e) {
      if (e.target.closest('[data-search-close]')) closeSearch();
      var btn = e.target.closest('.sr-item');
      if (!btn) return;
      if (btn.getAttribute('data-goto-section')) { closeSearch(); navigateEntry(btn.getAttribute('data-goto-section')); return; }
      var idx = Number(btn.getAttribute('data-sr'));
      if (searchIndex && searchIndex[idx]) searchAction(searchIndex[idx]);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!overlay.hidden) { closeSearch(); return; }
    });
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-search-open]');
      if (btn) openSearch();
    });
  }

  /* ================= п.38: шеринг ================= */
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    if (ok) done();
    else showToast('Не удалось скопировать ссылку', 'error');
  }
  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  /* общий помощник копирования для других модулей (app.js: ссылка на структуру, п.254) */
  window.__bioCopy = copyText;
  function shareLink(title, hash) {
    var url = location.href.split('#')[0] + '#' + hash;
    if (navigator.share) {
      navigator.share({ title: 'БиоЛаб — ' + title, url: url }).catch(function () {});
      return;
    }
    copyText(url, function () { showToast('Ссылка скопирована', 'success'); });
  }
  var SHARE_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="18" cy="5" r="2.6" stroke="currentColor" stroke-width="1.8"/><circle cx="6" cy="12" r="2.6" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="19" r="2.6" stroke="currentColor" stroke-width="1.8"/><path d="M8.3 10.7l7.4-4.4M8.3 13.3l7.4 4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var QR_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="3" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="14" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.8"/><path d="M14 14h3v3h-3zM19 14h2M14 19h2M19 19h2M21 21h-2" stroke="currentColor" stroke-width="1.8"/></svg>';
  var TEACHER_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 5.5A1.5 1.5 0 014.5 4H11v15H4.5A1.5 1.5 0 013 17.5v-12zM13 4h6.5A1.5 1.5 0 0121 5.5v12a1.5 1.5 0 01-1.5 1.5H13V4z" stroke="currentColor" stroke-width="1.8"/></svg>';

  /* п.259: модалка с QR-кодом текущей ссылки раздела */
  function openQrModal(title, url) {
    closeQrModal();
    var wrap = document.createElement('div');
    wrap.className = 'modal qr-modal';
    wrap.id = 'qrModal';
    wrap.innerHTML = '<div class="modal-backdrop" data-qr-close></div>' +
      '<div class="modal-card qr-card" role="dialog" aria-modal="true" aria-label="QR-код ссылки">' +
      '<button type="button" class="modal-close" data-qr-close aria-label="Закрыть">×</button>' +
      '<h3>QR-код</h3><p class="qr-title">' + esc(title) + '</p>' +
      '<canvas class="qr-canvas" width="240" height="240" aria-label="QR-код ссылки на раздел «' + esc(title) + '»"></canvas>' +
      '<p class="qr-hint">Отсканируй, чтобы открыть на телефоне</p>' +
      '</div>';
    document.body.appendChild(wrap);
    document.body.classList.add('modal-lock');
    wrap.__trap = window.__bioFocusTrap ? window.__bioFocusTrap(wrap) : null;
    requestAnimationFrame(function () { wrap.classList.add('is-open'); });
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-qr-close]')) closeQrModal();
    });
    document.addEventListener('keydown', qrEscClose);
    var canvas = wrap.querySelector('canvas');
    try {
      var qr = window.BioQR.encode(url);
      if (qr.size > 90) throw new Error('too long');
      var ctx = canvas.getContext('2d');
      var quiet = 2, cell = Math.floor(240 / (qr.size + quiet * 2)), off = (240 - cell * qr.size) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 240, 240);
      ctx.fillStyle = '#101418';
      for (var r = 0; r < qr.size; r++) {
        for (var c = 0; c < qr.size; c++) {
          if (qr.modules[r][c]) ctx.fillRect(off + c * cell, off + r * cell, cell, cell);
        }
      }
    } catch (err) {
      var hint = wrap.querySelector('.qr-hint');
      if (hint) hint.textContent = 'Не удалось построить QR для этой ссылки — слишком длинный адрес.';
    }
  }
  function closeQrModal() {
    var wrap = $('qrModal');
    if (!wrap) return;
    if (wrap.__trap) { wrap.__trap.release(); wrap.__trap = null; }
    document.removeEventListener('keydown', qrEscClose);
    wrap.classList.remove('is-open');
    document.body.classList.remove('modal-lock');
    setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 230);
  }
  function qrEscClose(e) {
    if (e.key === 'Escape') closeQrModal();
  }

  function initShare() {
    /* кнопка в шапке каждого раздела */
    document.querySelectorAll('.section-head').forEach(function (head) {
      var section = head.closest('section[id]');
      if (!section) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'share-btn';
      btn.setAttribute('data-tip', 'Поделиться ссылкой на раздел');
      btn.setAttribute('aria-label', 'Поделиться ссылкой на раздел «' + sectionName(section.id) + '»');
      btn.innerHTML = SHARE_SVG;
      btn.addEventListener('click', function () { shareLink(sectionName(section.id), section.id); });
      head.appendChild(btn);
      /* п.259: QR-код ссылки — открыть на телефоне */
      var qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'share-btn';
      qrBtn.setAttribute('data-tip', 'QR-код ссылки для телефона');
      qrBtn.setAttribute('aria-label', 'Показать QR-код ссылки на раздел «' + sectionName(section.id) + '»');
      qrBtn.innerHTML = QR_SVG;
      qrBtn.addEventListener('click', function () {
        openQrModal(sectionName(section.id), location.href.split('#')[0] + '#' + section.id);
      });
      head.appendChild(qrBtn);
      /* п.261: ссылка для урока — тот же адрес с пометкой ?from=lesson (без трекинга) */
      var tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.className = 'share-btn';
      tBtn.setAttribute('data-tip', 'Скопировать ссылку для урока (с пометкой from=lesson)');
      tBtn.setAttribute('aria-label', 'Скопировать ссылку на раздел «' + sectionName(section.id) + '» для урока');
      tBtn.innerHTML = TEACHER_SVG;
      tBtn.addEventListener('click', function () {
        var base = location.href.split('#')[0].split('?')[0];
        var url = base + '?from=lesson#' + section.id;
        copyText(url, function () { showToast('Ссылка для урока скопирована', 'success'); });
      });
      head.appendChild(tBtn);
    });
    /* кнопка у активной 3D-модели */
    var modelBtn = $('btnShareModel');
    if (modelBtn) {
      modelBtn.addEventListener('click', function () {
        var name = $('modelName') ? $('modelName').textContent : '3D-модель';
        shareLink('модель «' + name + '»', 'lab');
      });
    }
  }

  /* ================= п.35: подразделы в футере ================= */
  function initFooterLinks() {
    document.addEventListener('click', function (e) {
      var modelLink = e.target.closest('a[data-model]');
      if (modelLink) {
        var tab = document.querySelector('.model-tab[data-model="' + modelLink.getAttribute('data-model') + '"]');
        if (tab) tab.click();
        return; /* якорный обработчик сам доскроллит до #lab */
      }
      var levelLink = e.target.closest('[data-level-link]');
      if (levelLink && window.__bioOpenLevel) {
        window.__bioOpenLevel(levelLink.getAttribute('data-level-link'));
        /* якорь ведёт на #course */
      }
    });
    /* п.266: кнопка «Отзыв» — модалка без сервера: mailto или буфер обмена */
    var fbBtn = $('feedbackBtn');
    if (fbBtn) fbBtn.addEventListener('click', openFeedbackModal);
  }

  var FEEDBACK_EMAIL = 'rastekmadreymov@gmail.com';
  var FEEDBACK_ISSUES = 'https://github.com/ras4ek/Bio/issues';
  function feedbackText(kind, text) {
    var names = { error: 'Ошибка', idea: 'Идея', other: 'Другое' };
    return 'Отзыв — ' + (names[kind] || 'Другое') + '\n\n' + text +
      '\n\n— БиоЛаб, ' + new Date().toLocaleDateString('ru-RU');
  }
  function openFeedbackModal() {
    if ($('feedbackModal')) return;
    var wrap = document.createElement('div');
    wrap.className = 'modal feedback-modal';
    wrap.id = 'feedbackModal';
    wrap.innerHTML = '<div class="modal-backdrop" data-fb-close></div>' +
      '<div class="modal-card fb-card" role="dialog" aria-modal="true" aria-label="Отправить отзыв">' +
      '<button type="button" class="modal-close" data-fb-close aria-label="Закрыть">×</button>' +
      '<h3>Отзыв о БиоЛабе</h3>' +
      '<label class="fb-label" for="fbKind">Что это?</label>' +
      '<select id="fbKind" class="fb-kind">' +
      '<option value="error">Ошибка</option><option value="idea">Идея</option><option value="other">Другое</option>' +
      '</select>' +
      '<label class="fb-label" for="fbText">Расскажи подробнее</label>' +
      '<textarea id="fbText" class="fb-text" rows="5" maxlength="2000" placeholder="Например: на телефоне не открывается модель сердца…"></textarea>' +
      '<div class="fb-actions">' +
      '<button type="button" class="btn btn-small" id="fbMail">Через почту</button>' +
      '<button type="button" class="btn btn-ghost btn-small" id="fbCopy">Скопировать текст</button>' +
      '</div>' +
      '<p class="fb-hint">Нет почты под рукой? Текст можно скопировать и прислать в <a href="' + FEEDBACK_ISSUES + '" target="_blank" rel="noopener">задачи GitHub</a>.</p>' +
      '</div>';
    document.body.appendChild(wrap);
    document.body.classList.add('modal-lock');
    wrap.__trap = window.__bioFocusTrap ? window.__bioFocusTrap(wrap) : null;
    var card = wrap.querySelector('.modal-card');
    if (window.__bioFocusDialog && card) window.__bioFocusDialog(card);
    requestAnimationFrame(function () { wrap.classList.add('is-open'); });
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-fb-close]')) closeFeedbackModal();
    });
    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeFeedbackModal();
    });
    wrap.querySelector('#fbMail').addEventListener('click', function () {
      var kind = wrap.querySelector('#fbKind').value;
      var text = wrap.querySelector('#fbText').value.trim();
      if (!text) { showToast('Сначала напиши пару слов — что понравилось или что сломалось', 'error'); return; }
      var subject = 'БиоЛаб: отзыв — ' + (kind === 'error' ? 'ошибка' : kind === 'idea' ? 'идея' : 'другое');
      location.href = 'mailto:' + FEEDBACK_EMAIL + '?subject=' + encodeURIComponent(subject) +
        '&body=' + encodeURIComponent(feedbackText(kind, text));
      closeFeedbackModal();
    });
    wrap.querySelector('#fbCopy').addEventListener('click', function () {
      var kind = wrap.querySelector('#fbKind').value;
      var text = wrap.querySelector('#fbText').value.trim();
      if (!text) { showToast('Сначала напиши пару слов — что понравилось или что сломалось', 'error'); return; }
      copyText(feedbackText(kind, text), function () {
        showToast('Текст отзыва скопирован — пришли его в задачи GitHub', 'success');
        closeFeedbackModal();
      });
    });
  }
  function closeFeedbackModal() {
    var wrap = $('feedbackModal');
    if (!wrap) return;
    if (wrap.__trap) { wrap.__trap.release(); wrap.__trap = null; }
    wrap.classList.remove('is-open');
    document.body.classList.remove('modal-lock');
    setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 230);
  }

  /* ================= п.187: свайп «назад» от левого края =================
     Свайп от левого края экрана возвращает к предыдущему разделу.
     Пороги подобраны так, чтобы не конфликтовать с системным жестом «назад»
     (п.195: системный край приоритетнее — стартуем не от самого края, а от 20px). */
  function initEdgeSwipeBack() {
    if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) return;
    var SECT_ORDER = ['course', 'lab', 'human', 'animals', 'quiz', 'exam', 'glossary', 'facts'];
    var startX = null, startY = null, valid = false;
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { startX = null; return; }
      var t = e.touches[0];
      /* 20px от края — оставляем системную зону жеста системой */
      if (t.clientX > 34) { startX = null; return; }
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') { startX = null; return; }
      startX = t.clientX; startY = t.clientY; valid = true;
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (startX === null || !valid) { startX = null; return; }
      var t = e.changedTouches[0];
      var sx = startX;
      startX = null;
      if (!t) return;
      var dx = t.clientX - sx, dy = t.clientY - startY;
      if (dx < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (overlayOpen()) return;
      /* текущий раздел — по позиции скролла: ближайший к верху экрана */
      var current = null;
      for (var i = 0; i < SECT_ORDER.length; i++) {
        var el = document.getElementById(SECT_ORDER[i]);
        if (!el) continue;
        var r = el.getBoundingClientRect();
        if (r.top <= window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.2) { current = SECT_ORDER[i]; break; }
      }
      if (!current) return;
      var idx = SECT_ORDER.indexOf(current);
      if (idx <= 0) return;
      navigateEntry(SECT_ORDER[idx - 1]);
      showToast('Назад: ' + sectionName(SECT_ORDER[idx - 1]), 'info');
    }, { passive: true });
  }

  /* ================= п.198: сохранение позиции скролла раздела =================
     Перед уходом из раздела (урок/животное/переход) — запоминаем scrollY раздела
     в sessionStorage; при возврате по якорю — восстанавливаем. */
  var SCROLL_KEY = 'biolab.scrollpos.v1';
  function saveSectionScrolls() {
    try {
      var d = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || '{}');
      var secs = document.querySelectorAll('section.section[id]');
      for (var i = 0; i < secs.length; i++) {
        var r = secs[i].getBoundingClientRect();
        /* раздел в кадре — фиксируем его текущую позицию.
           Сдвиг внутри секции = scrollY - topAbs = -r.top (r.top viewport-relative) */
        if (r.top < window.innerHeight * 0.5 && r.bottom > window.innerHeight * 0.2) {
          d[secs[i].id] = Math.max(0, -Math.round(r.top));
        }
      }
      sessionStorage.setItem(SCROLL_KEY, JSON.stringify(d));
    } catch (e) {}
  }
  function restoreSectionScroll(id) {
    try {
      var d = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || '{}');
      if (typeof d[id] !== 'number') return false;
      var el = document.getElementById(id);
      if (!el) return false;
      var top = el.getBoundingClientRect().top + window.pageYOffset;
      window.scrollTo({ top: top + d[id], behavior: 'auto' });
      return true;
    } catch (e) { return false; }
  }
  function initScrollRestore() {
    /* сохраняем позицию перед любым переходом по якорю и при уходе со страницы */
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (a) saveSectionScrolls();
    }, true);
    window.addEventListener('pagehide', saveSectionScrolls);
    /* восстановление: после перехода по хэшу даём якорю отработать, потом доскролливаем */
    window.addEventListener('hashchange', function () {
      var h = location.hash.slice(1);
      if (!h || !document.getElementById(h)) return;
      setTimeout(function () { restoreSectionScroll(h); }, 450);
    });
  }

  /* ================= запуск ================= */
  function init() {
    initAnchors();
    initVisitTracking();
    initMobileMenu();
    initHotkeys();
    initSearch();
    initShare();
    initFooterLinks();
    renderRecent();
    initEdgeSwipeBack(); /* п.187 */
    initScrollRestore(); /* п.198 */
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
