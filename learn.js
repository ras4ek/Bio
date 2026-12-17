/* БиоЛаб — курс: прогресс, уроки, тесты, финальная проверка, словарь */
(function () {
  'use strict';

  var COURSE = window.BIO_COURSE || { levels: [], final: {} };
  var LEVELS = COURSE.levels || [];
  var GLOSSARY = window.BIO_GLOSSARY || [];
  var BANK = window.BIO_QUESTIONS || [];
  var ICONS = window.BIO_ICONS || {};
  var STORE = 'biolab.course.v1';
  var LETTERS = ['А', 'Б', 'В', 'Г'];

  var LESSONS = [];
  LEVELS.forEach(function (lv) {
    lv.lessons.forEach(function (ls, i) {
      ls._level = lv;
      ls._index = i;
      LESSONS.push(ls);
    });
  });
  var TOTAL_LESSONS = LESSONS.length;
  var TOTAL_TESTS = LEVELS.length;
  var TOTAL_UNITS = TOTAL_LESSONS + TOTAL_TESTS + 1;

  var state = { lessons: {}, tests: {}, exam: null };
  var ui = { openLevel: null, glossaryCat: 'Все', glossaryQ: '' };

  /* ---------- утилиты ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* п.183: определения словаря могут содержать разметку (lang="en" у латинских
     терминов) — экранируем всё, кроме разрешённого <span lang="en">…</span> */
  function escDef(s) {
    var safe = String(s).replace(/<span lang="en">([\s\S]*?)<\/span>/g, '\x00span\x01$1\x00/span\x01');
    safe = esc(safe);
    return safe.replace(/\x00span\x01/g, '<span lang="en">').replace(/\x00\/span\x01/g, '</span>');
  }
  function norm(s) {
    return String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /* ---------- волна 5: хранилище урока (закладки, режим чтения, «Мои факты») ---------- */
  var LEARN_STORE = 'biolab.learn.v1';
  var learn = { bookmarks: {}, reading: false, facts: [] };
  function loadLearn() {
    try {
      var raw = localStorage.getItem(LEARN_STORE);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      if (d.bookmarks && typeof d.bookmarks === 'object') learn.bookmarks = d.bookmarks;
      learn.reading = !!d.reading;
      learn.facts = Array.isArray(d.facts) ? d.facts : [];
    } catch (e) {}
  }
  function saveLearn() {
    /* п.161: запись через общий помощник — квота/приватный режим с тостом */
    window.__bioStoreSet(LEARN_STORE, JSON.stringify(learn));
  }

  /* ---------- волна 5: термины словаря по имени (п.91/102) ---------- */
  var GLOSS_MAP = {};
  GLOSSARY.forEach(function (g) { if (!GLOSS_MAP[norm(g.t)]) GLOSS_MAP[norm(g.t)] = g; });
  var TERM_LIST = GLOSSARY.map(function (g) { return g.t; }).sort(function (a, b) { return b.length - a.length; });

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* Подчёркивает термины словаря пунктиром; плейсхолдеры \u0001 защищают
     уже созданную разметку от повторных замен (термин внутри термина). */
  function wrapTerms(escapedText) {
    var stash = [];
    TERM_LIST.forEach(function (term) {
      var g = GLOSS_MAP[norm(term)];
      if (!g) return;
      var re;
      try {
        re = new RegExp('(?<![\\p{L}\\p{N}])' + escapeRe(term) + '(?![\\p{L}\\p{N}])', 'giu');
      } catch (e) { return; } /* старый браузер — текст просто без подсказок */
      escapedText = escapedText.replace(re, function (m) {
        var idx = stash.push(null) - 1;
        stash[idx] = '<button type="button" class="ls-term" data-term="' + esc(g.t) + '" data-tip="' + esc(g.d) + '" aria-label="Термин: ' + esc(g.t) + '">' + m + '</button>';
        return '\u0001' + idx + '\u0001';
      });
    });
    return escapedText.replace(/\u0001(\d+)\u0001/g, function (_, i) { return stash[Number(i)]; });
  }

  /* ---------- волна 5: оценка времени чтения (п.93) — слова / 150 ---------- */
  function blockText(b) { return b.p || b.h || b.note || (b.list ? b.list.join(' ') : ''); }
  function readingMinutes(ls) {
    if (!ls._min) {
      var text = (ls.lead || '') + ' ' + ls.blocks.map(blockText).join(' ');
      ls._min = Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 150));
    }
    return ls._min;
  }

  function findLevel(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return null;
  }
  function findLesson(id) {
    for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return LESSONS[i];
    return null;
  }
  function levelIndex(lv) { return LEVELS.indexOf(lv); }
  function levelUnlocked(lv) {
    var i = levelIndex(lv);
    if (i <= 0) return true;
    var prev = state.tests[LEVELS[i - 1].id];
    return !!(prev && prev.passed);
  }
  function levelDone(lv) {
    for (var i = 0; i < lv.lessons.length; i++) if (!state.lessons[lv.lessons[i].id]) return false;
    return true;
  }
  function testUnlocked(lv) { return levelUnlocked(lv) && levelDone(lv); }
  function lessonUnlocked(ls) {
    if (!levelUnlocked(ls._level)) return false;
    if (state.lessons[ls.id]) return true;
    if (ls._index === 0) return true;
    return !!state.lessons[ls._level.lessons[ls._index - 1].id];
  }
  function nextLessonOf(ls) {
    var nx = ls._level.lessons[ls._index + 1];
    return nx || null;
  }
  function currentLevel() {
    for (var i = 0; i < LEVELS.length; i++) {
      var t = state.tests[LEVELS[i].id];
      if (!t || !t.passed) return LEVELS[i];
    }
    return LEVELS[LEVELS.length - 1];
  }
  function labStats() {
    var done = 0, total = 0;
    if (window.__bioLabProgress) {
      done = window.__bioLabProgress.done || 0;
      total = window.__bioLabProgress.total || 0;
    }
    if (!total) {
      total = window.__bioTotal || 0;
      try {
        var raw = localStorage.getItem('biolab.progress.v1');
        if (raw) {
          var d = JSON.parse(raw);
          if (d && d.parts) done = Object.keys(d.parts).length;
        }
      } catch (e) {}
    }
    return { done: done, total: total };
  }
  function progressStats() {
    var ld = 0, tp = 0;
    LESSONS.forEach(function (ls) { if (state.lessons[ls.id]) ld++; });
    LEVELS.forEach(function (lv) { var t = state.tests[lv.id]; if (t && t.passed) tp++; });
    var ex = state.exam && state.exam.passed ? 1 : 0;
    var done = ld + tp + ex;
    return { lessons: ld, tests: tp, exam: ex, done: done, pct: Math.round(done / TOTAL_UNITS * 100) };
  }

  /* ---------- сохранение ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      if (d.lessons && typeof d.lessons === 'object') state.lessons = d.lessons;
      if (d.tests && typeof d.tests === 'object') state.tests = d.tests;
      if (d.exam && typeof d.exam === 'object') state.exam = d.exam;
    } catch (e) {}
  }
  function save() {
    /* п.161: запись через общий помощник — квота/приватный режим с тостом */
    window.__bioStoreSet(STORE, JSON.stringify(state));
    /* волна 2: навигация обновляет «X/15 уроков» по этому событию */
    try { document.dispatchEvent(new CustomEvent('biolab:course-progress')); } catch (e) {}
  }

  /* ---------- тост ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2800);
  }

  /* ---------- панель прогресса ---------- */
  function renderDashboard() {
    var st = progressStats();
    var lab = labStats();
    var ring = $('courseRing');
    if (ring) ring.style.setProperty('--p', st.pct);
    if ($('coursePct')) $('coursePct').textContent = st.pct;
    if ($('statLessons')) $('statLessons').textContent = st.lessons + ' / ' + TOTAL_LESSONS;
    if ($('statTests')) $('statTests').textContent = st.tests + ' / ' + TOTAL_TESTS;
    if ($('statLab')) $('statLab').textContent = lab.total ? (lab.done + ' / ' + lab.total) : '—';
    if ($('statExam')) $('statExam').textContent = state.exam ? (state.exam.score + ' / ' + state.exam.total) : '—';

    var title = 'Курс ещё не начат';
    var hint = 'Начни с урока «Живое и неживое» — это займёт около 6 минут.';
    if (state.exam && state.exam.passed) {
      title = 'Финальная проверка пройдена — курс закрыт';
      hint = 'Результат: ' + state.exam.score + ' из ' + state.exam.total + '. Крепкий результат — можно повторить слабые темы или пройти проверку ещё раз.';
    } else if (st.tests === TOTAL_TESTS) {
      title = 'Все тесты сданы — впереди финал';
      hint = 'Финальная проверка: 20 вопросов, нужно 16 правильных. Проверь, что запомнил.';
    } else if (st.lessons > 0) {
      title = 'В процессе: ступень ' + currentLevel().num;
      hint = nextStepHint();
    }
    if ($('courseStatus')) $('courseStatus').textContent = title;
    if ($('courseHint')) $('courseHint').textContent = hint;

    var act = nextCourseAction();
    var cta = $('continueCourse');
    if (cta) cta.textContent = act.label;
    var hl = $('heroStartLabel');
    if (hl) {
      var started = st.lessons > 0 || st.tests > 0 || !!state.exam;
      hl.textContent = started ? 'Продолжить обучение' : 'Начать курс';
    }

    renderNavBadges(st);
    renderContinueCard();
    renderStepsStrip();
    renderNextCard();
  }

  /* ---------- волна 2 ---------- */
  /* п.28: «X/15 уроков» рядом с «Курс» в шапке и в мобильном меню */
  function renderNavBadges(st) {
    var text = st.lessons + ' / ' + TOTAL_LESSONS;
    ['navCourseBadge', 'mmCourseBadge'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.textContent = text;
      el.hidden = false;
    });
  }

  /* п.29: «Продолжить: <урок>» на главной — если курс начат */
  function currentTargetLesson() {
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      if (!levelUnlocked(lv)) break;
      for (var j = 0; j < lv.lessons.length; j++) {
        if (!state.lessons[lv.lessons[j].id]) return { ls: lv.lessons[j], lv: lv };
      }
    }
    return null;
  }
  function renderContinueCard() {
    var host = $('continueCard');
    if (!host) return;
    var st = progressStats();
    var started = st.lessons > 0 || st.tests > 0 || !!state.exam;
    var target = started ? currentTargetLesson() : null;
    if (!target) { host.hidden = true; host.removeAttribute('data-lesson'); return; }
    host.hidden = false;
    host.setAttribute('data-lesson', target.ls.id);
    host.innerHTML = '<span class="cont-ico">' + ICONS.book + '</span>' +
      '<span class="cont-copy"><b>Продолжить: ' + esc(target.ls.title) + '</b>' +
      '<span>Ступень ' + target.lv.num + ' · урок ' + (LESSONS.indexOf(target.ls) + 1) + ' из ' + TOTAL_LESSONS + ' · ~' + readingMinutes(target.ls) + ' мин</span></span>' +
      '<span class="cont-arrow" aria-hidden="true">→</span>';
    host.setAttribute('aria-label', 'Продолжить урок: ' + target.ls.title);
  }

  /* п.37: лента ступеней 1–5 в блоке курса */
  function renderStepsStrip() {
    var host = $('stepsStrip');
    if (!host) return;
    var cur = currentLevel().id;
    host.innerHTML = LEVELS.map(function (lv) {
      var t = state.tests[lv.id];
      var done = !!(t && t.passed);
      return '<button type="button" class="step-chip' + (lv.id === cur ? ' is-current' : '') + (done ? ' is-done' : '') +
        '" data-step="' + lv.id + '" style="--c:' + lv.color + '">' +
        '<span class="step-num">' + (done ? '✓' : lv.num) + '</span>' +
        '<span class="step-name">' + esc(lv.title) + '</span></button>';
    }).join('');
  }

  function lessonAction(ls) {
    var num = LESSONS.indexOf(ls) + 1;
    var started = progressStats().lessons > 0;
    return {
      label: (started ? 'Продолжить урок ' : 'Начать урок ') + num,
      run: function () { openLesson(ls.id); }
    };
  }

  function nextCourseAction() {
    if (state.exam && state.exam.passed) return { label: 'Пройти проверку ещё раз', run: startExam };
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      if (!levelUnlocked(lv)) break;
      var t = state.tests[lv.id];
      if (t && t.passed) continue;
      for (var j = 0; j < lv.lessons.length; j++) {
        if (!state.lessons[lv.lessons[j].id]) return lessonAction(lv.lessons[j]);
      }
      return {
        label: 'Сдать тест ступени ' + lv.num,
        run: (function (level) { return function () { startTest(level); }; })(lv)
      };
    }
    return { label: 'Пройти финальную проверку', run: startExam };
  }

  function nextStepHint() {
    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      if (!levelUnlocked(lv)) break;
      for (var j = 0; j < lv.lessons.length; j++) {
        if (!state.lessons[lv.lessons[j].id]) return 'Следующий шаг: «' + lv.lessons[j].title + '».';
      }
      var t = state.tests[lv.id];
      if (!t || !t.passed) return 'Теория ступени ' + lv.num + ' пройдена. Осталось сдать тест.';
    }
    return 'Все ступени пройдены. Осталась финальная проверка.';
  }

  function renderNextCard() {
    var host = $('dashNext');
    if (!host) return;
    var exam = state.exam;
    var st = progressStats();
    if (exam && exam.passed) {
      host.className = 'dash-next is-done';
      host.innerHTML = '<span class="next-mini">Проверка пройдена</span>' +
        '<h4>Курс закрыт</h4>' +
        '<p>Результат: ' + exam.score + ' из ' + exam.total + '. Это хороший сигнал: база освоена. Повтори темы, где ошибся, и пересдай, если хочешь закрепить.</p>' +
        '<button type="button" class="btn btn-ghost btn-small next-open" data-goto="exam">Пройти ещё раз</button>';
    } else if (st.tests === TOTAL_TESTS) {
      host.className = 'dash-next is-ready';
      host.innerHTML = '<span class="next-mini">Финал открыт</span>' +
        '<h4>Финальная проверка</h4>' +
        '<p>20 вопросов, порог 16. Простая проверка, что запомнил.</p>' +
        '<button type="button" class="btn btn-primary btn-small next-open" data-goto="exam">Начать проверку</button>';
    } else {
      var act = nextCourseAction();
      host.className = 'dash-next';
      host.innerHTML = '<span class="next-lock" aria-hidden="true">' + ICONS.target + '</span>' +
        '<h4>Твой маршрут</h4>' +
        '<p>Пройди пять ступеней и их тесты. Сейчас сдано ' + st.tests + ' из ' + TOTAL_TESTS + '. Впереди — финальная проверка.</p>' +
        '<button type="button" class="btn btn-ghost btn-small next-open" data-goto="continue">' + esc(act.label) + '</button>';
    }
  }

  /* ---------- достижения ---------- */
  function renderAchievements() {
    var host = $('achievements');
    if (!host) return;
    var st = progressStats(), lab = labStats();
    var items = [
      { icon: 'sprout', label: 'Первый шаг', on: st.lessons >= 1, title: 'Прочитан первый урок' },
      { icon: 'book', label: 'Теоретик', on: st.lessons === TOTAL_LESSONS, title: 'Все уроки курса прочитаны' },
      { icon: 'check', label: 'Отличник', on: st.tests === TOTAL_TESTS, title: 'Сданы все тесты ступеней' },
      { icon: 'flask', label: 'Исследователь', on: lab.done >= 25, title: 'Изучено 25 структур в 3D' },
      { icon: 'brain', label: 'Анатом', on: lab.total > 0 && lab.done === lab.total, title: 'Изучены все структуры 3D-моделей' },
      { icon: 'trophy', label: 'Профи', on: !!(state.exam && state.exam.passed), title: 'Финальная проверка пройдена' }
    ];
    host.innerHTML = items.map(function (a) {
      return '<span class="ach' + (a.on ? ' is-on' : '') + '" title="' + esc(a.title) + '">' +
        '<span class="ach-ico">' + (a.on ? ICONS[a.icon] : '·') + '</span>' + esc(a.label) + '</span>';
    }).join('');
  }

  /* ---------- ступени ---------- */
  function renderLevels() {
    var host = $('levels');
    if (!host) return;
    if (!ui.openLevel) ui.openLevel = currentLevel().id;
    var html = LEVELS.map(function (lv) {
      var unlocked = levelUnlocked(lv);
      var doneCount = lv.lessons.filter(function (ls) { return !!state.lessons[ls.id]; }).length;
      var pct = Math.round(doneCount / lv.lessons.length * 100);
      var test = state.tests[lv.id];
      var passed = !!(test && test.passed);
      var open = ui.openLevel === lv.id;
      var isCurrent = currentLevel().id === lv.id;
      var rows = lv.lessons.map(function (ls) {
        var done = !!state.lessons[ls.id];
        var locked = !lessonUnlocked(ls);
        return '<button type="button" class="lesson-row' + (done ? ' is-done' : '') + (locked ? ' is-locked' : '') + '" data-lesson="' + ls.id + '">' +
          '<span class="lesson-ico">' + (done ? '✓' : (locked ? ICONS.lock : (ls._index + 1))) + '</span>' +
          '<span class="lesson-title">' + esc(ls.title) + '</span>' +
          '<span class="lesson-min">~' + readingMinutes(ls) + ' мин</span></button>';
      }).join('');
      var testOpen = testUnlocked(lv);
      var testRow = '<button type="button" class="test-row' + (passed ? ' is-passed' : '') + (testOpen ? '' : ' is-locked') + '" data-test="' + lv.id + '">' +
        '<span class="test-ico">' + (passed ? '✓' : (testOpen ? '▶' : ICONS.lock)) + '</span>' +
        '<span>' + esc(lv.test.title) + '</span>' +
        '<span class="test-badge">' + (passed ? (test.score + ' / ' + test.total) : (testOpen ? lv.test.count + ' вопросов' : 'закрыт')) + '</span></button>';
      var lockNote = unlocked ? '' : '<div class="level-lock-note">' + ICONS.lock + ' Ступень откроется после теста ступени ' + (lv.num - 1) + '.</div>';
      return '<article class="level' + (unlocked ? '' : ' is-locked') + (open ? ' is-open' : '') + (isCurrent ? ' is-current' : '') + '" style="--c:' + lv.color + '">' +
        '<button type="button" class="level-head" data-level="' + lv.id + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<span class="level-num">' + (ICONS[lv.icon] || lv.icon) + '</span>' +
        '<span class="level-titles"><span class="level-rank">Ступень ' + lv.num + ' · ' + esc(lv.rank) + '</span><h3>' + esc(lv.title) + '</h3><p>' + esc(lv.subtitle) + '</p></span>' +
        '<span class="level-side"><span class="level-count">' + doneCount + ' / ' + lv.lessons.length + '</span><span class="level-bar"><i style="width:' + pct + '%"></i></span></span>' +
        '<svg class="level-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '<div class="level-body">' + lockNote + rows + testRow + '</div></article>';
    }).join('');
    host.innerHTML = html;
  }

  /* ---------- модальные окна ---------- */
  var modalEl = null;
  var modalTrap = null;
  function openModalEl(el) {
    if (modalEl) { if (modalEl.parentNode) modalEl.parentNode.removeChild(modalEl); modalEl = null; }
    modalEl = el;
    document.body.appendChild(el);
    document.body.classList.add('modal-lock');
    /* п.177: Tab не выходит наружу, фокус возвращается на кнопку-открыватель */
    if (modalTrap) modalTrap.release();
    modalTrap = window.__bioFocusTrap ? window.__bioFocusTrap(el) : null;
    var card = el.querySelector('.modal-card');
    if (window.__bioFocusDialog && card) window.__bioFocusDialog(card);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeModal();
    });
    requestAnimationFrame(function () { el.classList.add('is-open'); });
  }
  function closeModal() {
    if (!modalEl) { document.body.classList.remove('modal-lock'); return; }
    var el = modalEl; modalEl = null;
    if (modalTrap) { modalTrap.release(); modalTrap = null; }
    el.classList.remove('is-open');
    document.body.classList.remove('modal-lock');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 230);
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- урок ---------- */
  function blockHTML(b, ls, bi) {
    if (b.h) return '<h4>' + esc(b.h) + '</h4>';
    if (b.list) return '<ul>' + b.list.map(function (x) { return '<li>' + wrapTerms(esc(x)) + '</li>'; }).join('') + '</ul>';
    if (b.note) {
      /* п.96: факт из урока можно сохранить в «Мои факты» */
      var fid = ls.id + ':' + bi;
      var saved = learn.facts.some(function (f) { return f.id === fid; });
      return '<div class="lesson-note"><span class="ln-ico">' + ICONS.bulb + '</span>' +
        '<span class="ln-body"><span>' + wrapTerms(esc(b.note)) + '</span>' +
        '<button type="button" class="ls-remember" data-fid="' + esc(fid) + '"' + (saved ? ' disabled' : '') + '>' +
        (saved ? 'Сохранено ✓' : 'Запомнить') + '</button></span></div>';
    }
    return '<p>' + wrapTerms(escDef(b.p)) + '</p>';
  }

  /* п.95: закладка — запоминает позицию скролла урока */
  function toggleBookmark(el, ls, btn) {
    var bodyEl = el.querySelector('.lesson-body');
    if (!bodyEl) return;
    if (learn.bookmarks[ls.id]) {
      delete learn.bookmarks[ls.id];
      btn.classList.remove('is-on');
      btn.textContent = 'Закладка';
      btn.setAttribute('aria-pressed', 'false');
      toast('Закладка убрана');
    } else {
      var max = bodyEl.scrollHeight - bodyEl.clientHeight;
      learn.bookmarks[ls.id] = { pos: bodyEl.scrollTop, max: max, ts: Date.now() };
      btn.classList.add('is-on');
      btn.textContent = 'В закладке';
      btn.setAttribute('aria-pressed', 'true');
      toast('Закладка поставлена');
    }
    saveLearn();
  }
  function restoreBookmark(el, ls) {
    var bm = learn.bookmarks[ls.id];
    var bodyEl = el.querySelector('.lesson-body');
    if (!bm || !bodyEl) return;
    var max = bodyEl.scrollHeight - bodyEl.clientHeight;
    bodyEl.scrollTop = bm.max > 0 ? Math.round(bm.pos / bm.max * max) : 0;
    toast('Вернулись к закладке');
  }

  /* п.96: «запомнить» факт из урока */
  function toggleFact(btn, ls) {
    var fid = btn.getAttribute('data-fid') || '';
    var bi = Number(fid.split(':')[1]);
    var note = ls.blocks[bi] && ls.blocks[bi].note;
    if (!note) return;
    var rest = learn.facts.filter(function (f) { return f.id !== fid; });
    if (rest.length !== learn.facts.length) {
      learn.facts = rest;
      btn.textContent = 'Запомнить';
      btn.disabled = false;
      toast('Факт убран из «Моих фактов»');
    } else {
      learn.facts.push({ id: fid, title: ls.title, text: note });
      btn.textContent = 'Сохранено ✓';
      btn.disabled = true;
      toast('Факт сохранён в разделе «Факты»');
    }
    saveLearn();
    renderSavedFacts();
  }

  function openLesson(id) {
    var ls = findLesson(id);
    if (!ls) return;
    if (!lessonUnlocked(ls)) { toast('Сначала пройди предыдущий урок этой ступени.'); return; }
    var lv = ls._level;
    var done = !!state.lessons[ls.id];
    var next = nextLessonOf(ls);
    var prev = LESSONS[LESSONS.indexOf(ls) - 1] || null;
    var idxGlobal = LESSONS.indexOf(ls) + 1;

    /* п.88: кнопка 3D-модели прямо в тексте урока */
    var blocks = ls.blocks.map(function (b, bi) { return blockHTML(b, ls, bi); });
    var modelBtn = '';
    var modelInline = false;
    if (ls.model) {
      modelBtn = '<button type="button" class="lesson-model-btn" data-model="' + ls.model.id + '" data-part="' + (ls.model.part || '') + '">' +
        '<span class="lmb-ico">' + ICONS.cube + '</span><span>' + esc(ls.model.label) + '</span><span class="lmb-arrow">→</span></button>';
      if (typeof ls.modelAfter === 'number' && ls.modelAfter >= 0 && ls.modelAfter < blocks.length) {
        blocks.splice(ls.modelAfter + 1, 0, modelBtn);
        modelInline = true;
      }
    }

    /* п.89: главные выводы; п.90: практическое задание */
    var takeaways = ls.takeaways && ls.takeaways.length
      ? '<div class="lesson-takeaways"><span class="lt-title">Главные выводы</span><ul>' +
        ls.takeaways.map(function (t) { return '<li>' + escDef(t) + '</li>'; }).join('') + '</ul></div>'
      : '';
    var task = ls.task
      ? '<div class="lesson-task"><span class="lt-title">Практическое задание</span><p>' + esc(ls.task.text) + '</p>' +
        '<button type="button" class="btn btn-ghost btn-small lesson-task-btn" data-task-model="' + ls.task.model + '" data-task-part="' + (ls.task.part || '') + '">' +
        esc(ls.task.label || 'Открыть в лаборатории') + ' →</button></div>'
      : '';

    /* п.95: чип закладки */
    var bm = learn.bookmarks[ls.id];
    var bmChip = bm && bm.max > 0
      ? '<button type="button" class="lesson-bm-chip" id="ltBmGo">Закладка: ' + Math.round(bm.pos / bm.max * 100) + '% — продолжить</button>'
      : '';

    var body = '<p class="lead-p">' + wrapTerms(esc(ls.lead)) + '</p>' + blocks.join('') + takeaways + task +
      '<div class="lesson-terms"><span class="lesson-terms-label">Термины урока</span>' +
      ls.terms.map(function (t) { return '<button type="button" class="term-chip" data-term="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') +
      '</div>' +
      (modelBtn && !modelInline ? modelBtn : '');

    var nextLabel = !done ? 'Изучено — дальше' : (next ? 'Следующий урок' : (state.tests[lv.id] && state.tests[lv.id].passed ? 'К ступеням' : 'К тесту ступени'));

    var el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card' + (learn.reading ? ' is-reading' : '') + '" role="dialog" aria-modal="true" aria-labelledby="lessonTitle">' +
      /* п.85: тонкий прогресс-бар чтения сверху модалки */
      '<div class="lesson-progress" aria-hidden="true"><i id="lessonBar"></i></div>' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="lesson-head" style="--c:' + lv.color + '">' +
      '<span class="lesson-kicker">Ступень ' + lv.num + ' · ' + esc(lv.rank) + '</span>' +
      '<h3 id="lessonTitle">' + esc(ls.title) + '</h3>' +
      /* п.93: оценка времени чтения — слова / 150 */
      '<div class="lesson-meta">Урок ' + idxGlobal + ' из ' + TOTAL_LESSONS + ' · ~' + readingMinutes(ls) + ' мин чтения</div>' +
      bmChip +
      /* п.92/95/100: инструменты урока */
      '<div class="lesson-tools" role="group" aria-label="Инструменты урока">' +
      '<button type="button" class="lesson-tool" id="ltReading" aria-pressed="' + (learn.reading ? 'true' : 'false') + '" title="Режим чтения: крупный шрифт и узкая колонка">Аа</button>' +
      '<button type="button" class="lesson-tool' + (bm ? ' is-on' : '') + '" id="ltBookmark" aria-pressed="' + (bm ? 'true' : 'false') + '" title="Закладка: запомнить место в уроке">' + (bm ? 'В закладке' : 'Закладка') + '</button>' +
      '<button type="button" class="lesson-tool" id="ltPrint" title="Распечатать урок (только текст)">Печать</button>' +
      '</div></div>' +
      '<div class="lesson-body">' + body + '</div>' +
      '<div class="lesson-foot">' +
      '<div class="lesson-pn">' +
      '<button type="button" class="lesson-pn-btn" id="lessonPrev"' + (prev ? '' : ' disabled') + '>← Предыдущий</button>' +
      '<button type="button" class="lesson-pn-btn" id="lessonNextGo"' + (next ? '' : ' disabled') + '>Следующий →</button>' +
      '</div>' +
      '<button type="button" class="btn btn-primary" id="lessonNext">' + nextLabel + '</button>' +
      '<button type="button" class="btn btn-ghost" data-close>Закрыть</button>' +
      '<span class="lesson-foot-note">Прогресс сохраняется автоматически</span></div></div>';
    openModalEl(el);
    /* п.226: карточка урока получает читаемый DOM-id (#lesson-cell-theory) */
    el.id = 'lesson-' + lessonSlug(ls.id);
    buildLessonToc(el, ls.id);
    bindTermTips(el.querySelector('.lesson-body'));
    bindLessonProgress(el, ls);

    el.addEventListener('click', function (e) {
      var remember = e.target.closest('.ls-remember');
      if (remember) { toggleFact(remember, ls); return; }
      var more = e.target.closest('[data-goto-term]');
      if (more) { focusGlossary(more.getAttribute('data-goto-term')); return; }
      var taskBtn = e.target.closest('.lesson-task-btn');
      if (taskBtn) {
        closeModal();
        setTimeout(function () { openModel(taskBtn.getAttribute('data-task-model'), taskBtn.getAttribute('data-task-part')); }, 60);
        return;
      }
      var tool = e.target.closest('.lesson-tool');
      if (tool) {
        if (tool.id === 'ltReading') {
          var card = el.querySelector('.modal-card');
          card.classList.toggle('is-reading');
          learn.reading = card.classList.contains('is-reading');
          tool.setAttribute('aria-pressed', learn.reading ? 'true' : 'false');
          saveLearn();
        } else if (tool.id === 'ltPrint') {
          window.print();
        } else if (tool.id === 'ltBookmark') {
          toggleBookmark(el, ls, tool);
        }
        return;
      }
      if (e.target.closest('#ltBmGo')) { restoreBookmark(el, ls); return; }
      var term = e.target.closest('.term-chip');
      if (term) { focusGlossary(term.getAttribute('data-term')); return; }
      var mb = e.target.closest('.lesson-model-btn');
      if (mb) { closeModal(); setTimeout(function () { openModel(mb.getAttribute('data-model'), mb.getAttribute('data-part')); }, 60); return; }
      if (e.target.closest('#lessonPrev') && prev) { openLesson(prev.id); return; }
      if (e.target.closest('#lessonNextGo') && next) {
        if (!lessonUnlocked(next)) { toast('Сначала пройди текущий урок.'); return; }
        openLesson(next.id);
        return;
      }
      if (e.target.closest('#lessonNext')) {
        var wasDone = !!state.lessons[ls.id];
        if (!wasDone) markLesson(ls);
        if (next) { openLesson(next.id); return; }
        closeModal();
        if (!state.tests[lv.id] || !state.tests[lv.id].passed) {
          if (testUnlocked(lv)) setTimeout(function () { startTest(lv); }, 160);
          else toast('Осталось пройти остальные уроки ступени.');
        } else {
          scrollToLevels();
        }
      }
    });
  }

  /* п.91/102: подсказка к термину с переходом «углубиться» в словарь */
  function bindTermTips(bodyEl) {
    var tip = document.createElement('div');
    tip.className = 'term-tip';
    tip.hidden = true;
    bodyEl.appendChild(tip);
    function hide() { tip.hidden = true; }
    function show(btn) {
      var term = btn.getAttribute('data-term');
      if (!term) return;
      tip.innerHTML = '<b>' + esc(term) + '</b>' + esc(btn.getAttribute('data-tip') || '') +
        '<button type="button" class="term-tip-more" data-goto-term="' + esc(term) + '">Углубиться в словарь →</button>';
      tip.hidden = false;
      var cr = bodyEl.getBoundingClientRect();
      var br = btn.getBoundingClientRect();
      var left = Math.max(12, Math.min(br.left - cr.left, cr.width - tip.offsetWidth - 12));
      var top = bodyEl.scrollTop + br.bottom - cr.top + 8;
      if (top + tip.offsetHeight > bodyEl.scrollTop + cr.height - 12) {
        top = Math.max(8, bodyEl.scrollTop + br.top - cr.top - tip.offsetHeight - 8);
      }
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }
    bodyEl.addEventListener('mouseover', function (e) {
      var t = e.target.closest('.ls-term');
      if (t) { show(t); return; }
      if (!e.target.closest('.term-tip')) hide();
    });
    bodyEl.addEventListener('click', function (e) {
      var t = e.target.closest('.ls-term');
      if (t) show(t);
    });
  }

  /* п.85/86: прогресс чтения + автопометка «пройдено», когда долистал до конца */
  function bindLessonProgress(el, ls) {
    var bodyEl = el.querySelector('.lesson-body');
    var bar = el.querySelector('#lessonBar');
    if (!bodyEl || !bar) return;
    var marked = false;
    function update() {
      var max = bodyEl.scrollHeight - bodyEl.clientHeight;
      var pct = max > 4 ? Math.min(100, Math.round(bodyEl.scrollTop / max * 100)) : 100;
      bar.style.width = pct + '%';
      if (pct >= 96 && !marked) { marked = true; markLesson(ls); }
    }
    bodyEl.addEventListener('scroll', update, { passive: true });
    update();
  }

  /* п.36: оглавление урока — секции: h4-блоки, «Термины урока», «3D-модель» */
  function buildLessonToc(el, lessonId) {
    var bodyEl = el.querySelector('.lesson-body');
    if (!bodyEl) return;
    var targets = [];
    var heads = bodyEl.querySelectorAll('h4');
    for (var i = 0; i < heads.length; i++) {
      var hid = lessonId + '-s' + i;
      heads[i].id = hid;
      targets.push({ id: hid, label: heads[i].textContent, el: heads[i] });
    }
    var terms = bodyEl.querySelector('.lesson-terms');
    if (terms) {
      var tid = lessonId + '-terms';
      terms.id = tid;
      targets.push({ id: tid, label: 'Термины урока', el: terms });
    }
    var modelBtn = bodyEl.querySelector('.lesson-model-btn');
    if (modelBtn) {
      var mid = lessonId + '-model';
      modelBtn.id = mid;
      targets.push({ id: mid, label: '3D-модель', el: modelBtn });
    }
    if (targets.length < 3) return; /* короткий урок — оглавление не нужно */

    var toc = document.createElement('nav');
    toc.className = 'lesson-toc';
    toc.setAttribute('aria-label', 'Оглавление урока');
    toc.innerHTML = '<span class="toc-label">В уроке</span>' + targets.map(function (t) {
      return '<button type="button" class="toc-link" data-toc="' + t.id + '">' + esc(t.label) + '</button>';
    }).join('');
    bodyEl.insertBefore(toc, bodyEl.firstChild);

    var links = toc.querySelectorAll('.toc-link');
    function activate(idx) {
      for (var k = 0; k < links.length; k++) links[k].classList.toggle('is-active', k === idx);
    }
    activate(0);
    toc.addEventListener('click', function (e) {
      var link = e.target.closest('.toc-link');
      if (!link) return;
      var target = document.getElementById(link.getAttribute('data-toc'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if ('IntersectionObserver' in window) {
      var active = 0;
      var io = new IntersectionObserver(function (entries) {
        for (var k = 0; k < entries.length; k++) {
          if (!entries[k].isIntersecting) continue;
          for (var m = 0; m < targets.length; m++) {
            if (targets[m].el === entries[k].target) { active = m; break; }
          }
        }
        activate(active);
      }, { root: bodyEl, rootMargin: '0px 0px -70% 0px' });
      targets.forEach(function (t) { io.observe(t.el); });
    }
  }

  function markLesson(ls) {
    if (state.lessons[ls.id]) return false;
    state.lessons[ls.id] = true;
    save();
    /* волна 15 (пп.238–242): XP за урок, задания дня, стрик, достижения */
    if (window.BioGamify) window.BioGamify.onLesson(ls.id);
    renderDashboard();
    renderLevels();
    renderAchievements();
    if (levelDone(ls._level) && (!state.tests[ls._level.id] || !state.tests[ls._level.id].passed)) {
      toast('Ступень ' + ls._level.num + ': теория пройдена. Теперь тест!');
    } else {
      toast('Урок отмечен как изученный');
    }
    return true;
  }

  function scrollToLevels() {
    var host = $('levels');
    if (host) host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* п.35/37: открыть ступень по id (футер, лента ступеней, поиск) */
  function openLevel(id) {
    var lv = findLevel(id);
    if (!lv) { toast('Ступень не найдена.'); return; }
    if (!levelUnlocked(lv)) { toast('Ступень пока закрыта — пройди предыдущий тест.'); return; }
    ui.openLevel = lv.id;
    renderLevels();
    setTimeout(function () {
      var head = document.querySelector('.level-head[data-level="' + lv.id + '"]');
      if (head) head.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  /* API для nav.js: поиск открывает уроки, ступени и термины */
  window.__bioOpenLesson = openLesson;
  window.__bioOpenLevel = openLevel;
  window.__bioFocusGlossary = focusGlossary;
  window.__bioOpenModel = openModel;
  window.__bioToast = toast;

  /* ---------- п.226: человекочитаемые якоря уроков ----------
     Внутренние id уроков (l1-1) не трогаем: на них завязаны прогресс,
     тесты и экскурсии. Наружу отдаём slug (#lesson-cell-theory):
     он стабилен и его удобно sharing-ать. */
  var LESSON_SLUGS = {
    'l1-1': 'cell-theory', 'l1-2': 'animal-cell', 'l1-3': 'plant-cell',
    'l1-4': 'viruses', 'l1-5': 'cell-division',
    'l2-1': 'dna', 'l2-2': 'genes', 'l2-3': 'gene-to-protein',
    'l2-4': 'enzymes', 'l2-5': 'cell-breathing',
    'l3-1': 'bacteria', 'l3-2': 'phages', 'l3-3': 'immunity',
    'l3-4': 'defense',
    'l4-1': 'flower', 'l4-2': 'neuron', 'l4-3': 'body-plan',
    'l4-4': 'nervous-system',
    'l5-1': 'mendel', 'l5-2': 'mutations', 'l5-3': 'evolution',
    'l5-4': 'natural-selection', 'l5-5': 'human-origins'
  };
  function lessonSlug(id) { return LESSON_SLUGS[id] || id; }
  function lessonBySlug(slug) {
    for (var k in LESSON_SLUGS) if (LESSON_SLUGS[k] === slug) return k;
    return null;
  }
  window.__bioLessonSlug = lessonSlug;
  /* hash вида #lesson-<slug>: открывает урок и ставит DOM-id карточке */
  function openFromHash() {
    var h = location.hash.slice(1);
    if (h.indexOf('lesson-') !== 0) return false;
    var id = lessonBySlug(h.slice(7));
    if (!id) return false;
    openLesson(id);
    return true;
  }
  window.addEventListener('hashchange', openFromHash);

  /* волна 8, п.134: «Мои факты» пополняются из раздела «Факты» — общий мост */
  window.__bioSavedFacts = {
    add: function (id, title, text) {
      if (learn.facts.some(function (f) { return f.id === id; })) return false;
      learn.facts.push({ id: id, title: title, text: text });
      saveLearn();
      renderSavedFacts();
      return true;
    },
    has: function (id) {
      return learn.facts.some(function (f) { return f.id === id; });
    }
  };

  function openModel(modelId, partId) {
    var tab = document.querySelector('.model-tab[data-model="' + modelId + '"]');
    if (tab) tab.click();
    var lab = $('lab');
    if (lab) lab.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(function () {
      var r = window.__bioRenderer;
      if (!r || !r.gl || !partId) return;
      for (var i = 0; i < r.parts.length; i++) {
        if (r.parts[i].def.id === partId) { r.select(i, true); break; }
      }
    }, 250);
  }

  /* ================= ТЕСТЫ СТУПЕНЕЙ ================= */
  function prepareQuestions(list) {
    return list.map(function (q) {
      var order = shuffle(q.options.map(function (_, i) { return i; }));
      return {
        q: q.q,
        options: order.map(function (i) { return q.options[i]; }),
        correct: order.indexOf(q.correct),
        explain: q.explain,
        m: q.m
      };
    });
  }

  function questionsForLevel(lv) {
    var pool = BANK.filter(function (q) { return q.m === lv.num; });
    return prepareQuestions(shuffle(pool).slice(0, Math.min(lv.test.count || 6, pool.length)));
  }

  function startTest(lv) {
    if (!lv) return;
    if (!testUnlocked(lv)) {
      toast(levelUnlocked(lv) ? 'Сначала пройди все уроки этой ступени.' : 'Ступень пока закрыта.');
      return;
    }
    var qs = questionsForLevel(lv);
    if (!qs.length) { toast('Вопросы для этой ступени не загрузились.'); return; }
    var pass = lv.test.pass || 4;

    runQuiz({
      kicker: 'Ступень ' + lv.num + ' · ' + lv.rank,
      title: lv.test.title,
      color: lv.color,
      questions: qs,
      pass: pass,
      onFinish: function (score, total, passed) {
        var prev = state.tests[lv.id];
        if (!prev || !prev.passed || passed) {
          state.tests[lv.id] = {
            passed: !!(passed || (prev && prev.passed)),
            score: Math.max(score, prev ? prev.score : 0),
            total: total,
            date: todayISO()
          };
        }
        save();
        /* волна 15 (пп.238/244): XP за тест ступени и личный рекорд */
        if (window.BioGamify) window.BioGamify.onTest('level-' + lv.id, 'Ступень ' + lv.num + ' — тест', score, total, passed);
        renderAll();

        var nextLv = LEVELS[levelIndex(lv) + 1];
        var actions = [];
        if (passed && nextLv) {
          actions.push({
            label: 'К ступени ' + nextLv.num, primary: true,
            run: function () {
              closeModal();
              ui.openLevel = nextLv.id;
              renderLevels();
              scrollToLevels();
            }
          });
        } else if (passed) {
          actions.push({
            label: 'К финальной проверке', primary: true,
            run: function () {
              closeModal();
              var ex = $('exam');
              if (ex) ex.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
        } else {
          actions.push({
            label: 'Пройти ещё раз', primary: true,
            run: function () {
              closeModal();
              setTimeout(function () { startTest(lv); }, 160);
            }
          });
        }
        actions.push({
          label: 'К ступеням',
          run: function () { closeModal(); scrollToLevels(); }
        });

        return {
          title: passed ? 'Тест сдан!' : 'Пока не хватает',
          text: passed
            ? 'Правильных ответов: ' + score + ' из ' + total + '. Ступень ' + lv.num + ' пройдена' +
              (nextLv ? ', следующая уже открыта.' : ' — все тесты позади, осталась финальная проверка.')
            : 'Правильных ответов: ' + score + ' из ' + total + '. Нужно минимум ' + pass +
              '. Перечитай уроки ступени и попробуй снова — число попыток не ограничено.',
          note: passed ? 'Результат сохранился на этом устройстве.' : 'Подсказка: разбор каждого ответа есть сразу после выбора.',
          actions: actions
        };
      }
    });
  }

  /* ================= ФИНАЛЬНЫЙ ЭКЗАМЕН ================= */
  function allTestsPassed() {
    if (!LEVELS.length) return false;
    for (var i = 0; i < LEVELS.length; i++) {
      var t = state.tests[LEVELS[i].id];
      if (!t || !t.passed) return false;
    }
    return true;
  }

  function startExam() {
    if (!allTestsPassed()) {
      toast('Сначала сдай все пять тестов ступеней.');
      return;
    }
    var want = (COURSE.final && COURSE.final.questions) || 20;
    var qs = prepareQuestions(shuffle(BANK).slice(0, Math.min(want, BANK.length)));
    if (!qs.length) { toast('Банк вопросов не загрузился.'); return; }
    var pass = Math.min((COURSE.final && COURSE.final.pass) || 16, qs.length);

    runQuiz({
      kicker: 'Финальная проверка · весь курс',
      title: 'Проверь себя: от клетки до эволюции',
      color: '#fbbf24',
      questions: qs,
      pass: pass,
      onFinish: function (score, total, passed) {
        var prev = state.exam;
        if (!prev || score > prev.score) {
          state.exam = {
            score: score,
            total: total,
            passed: !!(passed || (prev && prev.passed)),
            date: todayISO()
          };
        }
        save();
        renderAll();

        var actions = [];
        if (passed) {
          actions.push({
            label: 'Вернуться к курсу', primary: true,
            run: function () {
              closeModal();
              scrollToLevels();
            }
          });
          actions.push({
            label: 'Пройти ещё раз',
            run: function () {
              closeModal();
              setTimeout(startExam, 160);
            }
          });
        } else {
          actions.push({
            label: 'Пройти ещё раз', primary: true,
            run: function () {
              closeModal();
              setTimeout(startExam, 160);
            }
          });
          actions.push({
            label: 'К тестам',
            run: function () {
              closeModal();
              scrollToLevels();
            }
          });
        }

        return {
          title: passed ? 'Проверка пройдена!' : 'Ещё немного практики',
          text: passed
            ? 'Правильных ответов: ' + score + ' из ' + total + '. Порог пройден — база у тебя. Повтори темы, где ошибся, чтобы закрепить.'
            : 'Правильных ответов: ' + score + ' из ' + total + '. Для сдачи нужно ' + pass +
              '. Повтори слабые ступени и возвращайся: попытки не ограничены.',
          note: passed ? 'Проверка тренировочная — просто показала, что ты знаешь.' : '',
          actions: actions
        };
      }
    });
  }

  /* ================= ДВИЖОК ТЕСТА ================= */
  function runQuiz(cfg) {
    var qs = cfg.questions || [];
    if (!qs.length) { toast('Вопросы не найдены.'); return; }
    var pass = cfg.pass || Math.ceil(qs.length * 0.7);
    var color = cfg.color || '#7cf29b';
    var st = { i: 0, score: 0, picked: -1, answered: false, result: false, actions: [], answers: [] };

    var el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card quiz-modal-card" role="dialog" aria-modal="true" aria-labelledby="quizTitle">' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="quiz-modal-head" style="--c:' + color + '">' +
      '<div class="qm-top"><h3 class="quiz-kicker" id="quizTitle">' + esc(cfg.kicker || 'Тест') + '</h3>' +
      '<span class="quiz-step-label" id="qStep"></span></div>' +
      '<div class="quiz-progress"><i id="qBar" style="width:0%"></i></div></div>' +
      '<div class="quiz-modal-body" id="qBody"></div>' +
      '<div class="quiz-modal-foot" id="qFoot"></div></div>';
    openModalEl(el);

    var body = el.querySelector('#qBody');
    var foot = el.querySelector('#qFoot');
    var stepEl = el.querySelector('#qStep');
    var barEl = el.querySelector('#qBar');

    function paint() {
      stepEl.textContent = 'Вопрос ' + (st.i + 1) + ' из ' + qs.length;
      barEl.style.width = ((st.i + (st.answered ? 1 : 0)) / qs.length * 100) + '%';
      var q = qs[st.i];
      var opts = q.options.map(function (opt, idx) {
        var cls = 'quiz-opt';
        if (st.answered) {
          if (idx === q.correct) cls += ' is-correct';
          else if (idx === st.picked) cls += ' is-wrong';
          else cls += ' is-dim';
        }
        return '<button type="button" class="' + cls + '" data-opt="' + idx + '"' + (st.answered ? ' disabled' : '') + '>' +
          '<span class="opt-key">' + LETTERS[idx] + '</span><span>' + esc(opt) + '</span></button>';
      }).join('');

      body.innerHTML = '<h3 class="quiz-q">' + esc(q.q) + '</h3>' +
        '<div class="quiz-options">' + opts + '</div>' +
        (st.answered
          ? '<div class="quiz-explain ' + (st.picked === q.correct ? 'is-ok' : 'is-bad') + '"><div><b>' +
            (st.picked === q.correct ? 'Верно!' : 'Не совсем. Правильный ответ: ' + esc(q.options[q.correct])) + '</b>' +
            esc(q.explain || '') + '</div></div>'
          : '');
      body.scrollTop = 0;

      if (st.answered) {
        foot.innerHTML = '<button type="button" class="btn btn-primary" data-next>' +
          (st.i === qs.length - 1 ? 'Показать результат' : 'Следующий вопрос →') + '</button>';
      } else {
        foot.innerHTML = '<span class="quiz-step-label">Выбери один вариант ответа</span>';
      }
    }

    function choose(idx) {
      if (st.answered || st.result) return;
      var q = qs[st.i];
      if (idx < 0 || idx >= q.options.length) return;
      st.picked = idx;
      st.answered = true;
      st.answers[st.i] = { picked: idx };
      if (idx === q.correct) st.score++;
      paint();
    }

    function finish() {
      var total = qs.length;
      var score = st.score;
      var passed = score >= pass;
      var info = cfg.onFinish ? cfg.onFinish(score, total, passed) : {};
      st.result = true;
      st.actions = info.actions || [];
      stepEl.textContent = 'Результат';
      barEl.style.width = '100%';
      var pct = total ? Math.round(score / total * 100) : 0;

      /* п.98: разбор всех вопросов с объяснениями */
      var review = qs.map(function (q, i) {
        var a = st.answers[i] || {};
        var ok = a.picked === q.correct;
        return '<div class="qr-item ' + (ok ? 'is-ok' : 'is-bad') + '">' +
          '<div class="qr-q"><span class="qr-n">' + (i + 1) + '</span>' + esc(q.q) + '</div>' +
          '<div class="qr-a">' + (ok ? 'Верно: ' : 'Твой ответ: ' + esc(q.options[a.picked] || '—') + ' · верно: ') + esc(q.options[q.correct]) + '</div>' +
          (q.explain ? '<div class="qr-e">' + esc(q.explain) + '</div>' : '') +
          '</div>';
      }).join('');

      body.innerHTML = '<div class="quiz-result quiz-result-modal">' +
        '<div class="score-ring" style="--score:' + pct + '"><div class="score-num">' + score + '/' + total +
        '<small>правильных</small></div></div>' +
        '<h3>' + esc(info.title || (passed ? 'Готово!' : 'Почти получилось')) + '</h3>' +
        '<p>' + esc(info.text || '') + '</p>' +
        '<div class="result-actions">' +
        st.actions.map(function (a, i) {
          return '<button type="button" class="btn ' + (a.primary ? 'btn-primary' : 'btn-ghost') +
            ' btn-small" data-act="' + i + '">' + esc(a.label) + '</button>';
        }).join('') +
        '</div>' +
        (info.note ? '<div class="result-note">' + esc(info.note) + '</div>' : '') +
        '</div>' +
        (qs.length ? '<details class="quiz-review"><summary>Разбор всех вопросов</summary>' + review + '</details>' : '');
      foot.innerHTML = '';
      body.scrollTop = 0;
    }

    el.addEventListener('click', function (e) {
      var opt = e.target.closest('[data-opt]');
      if (opt) { choose(Number(opt.getAttribute('data-opt'))); return; }

      if (e.target.closest('[data-next]')) {
        if (!st.answered) return;
        if (st.i < qs.length - 1) {
          st.i++;
          st.answered = false;
          st.picked = -1;
          paint();
        } else {
          finish();
        }
        return;
      }

      var act = e.target.closest('[data-act]');
      if (act) {
        var a = st.actions[Number(act.getAttribute('data-act'))];
        if (a && typeof a.run === 'function') a.run();
      }
    });

    paint();
  }

  /* ================= ЭКЗАМЕН: ПАНЕЛЬ ================= */
  function renderExam() {
    var passedCount = 0;
    LEVELS.forEach(function (lv) {
      var t = state.tests[lv.id];
      if (t && t.passed) passedCount++;
    });
    var all = LEVELS.length > 0 && passedCount === LEVELS.length;

    var reqs = $('examReqs');
    if (reqs) {
      reqs.innerHTML = LEVELS.map(function (lv) {
        var t = state.tests[lv.id];
        var ok = !!(t && t.passed);
        return '<li class="' + (ok ? 'is-ok' : '') + '"><span class="req-ico">' + (ok ? '✓' : lv.num) + '</span>' +
          '<span>Тест ступени ' + lv.num + ': ' + esc(lv.title) + '</span></li>';
      }).join('');
    }

    var start = $('startExam');
    if (start) {
      start.disabled = !all;
      start.textContent = state.exam && state.exam.passed ? 'Пройти ещё раз' : 'Начать проверку';
    }

    var note = $('examNote');
    if (note) {
      if (!all) {
        note.textContent = 'Проверка откроется, когда будут пройдены все пять тестов ступеней. Сейчас сдано ' + passedCount + ' из ' + LEVELS.length + '.';
      } else if (state.exam && state.exam.passed) {
        note.textContent = 'Проверка уже пройдена: ' + state.exam.score + ' из ' + state.exam.total + '. Можно пройти ещё раз в любой момент — попытки не ограничены.';
      } else {
        note.textContent = 'Все тесты сданы. Финальная проверка: ' + ((COURSE.final && COURSE.final.questions) || 20) +
          ' вопросов, порог — ' + ((COURSE.final && COURSE.final.pass) || 16) + ' правильных ответов.';
      }
    }
  }

  /* ================= СЛОВАРЬ ================= */

  /* ---------- волна 7: хранилище словаря (избранное, изученные, термин дня) ---------- */
  var GLOSS_STORE = 'biolab.glossary.v1';
  var gloss = { fav: {}, studied: {}, day: null };
  function loadGloss() {
    gloss = { fav: {}, studied: {}, day: null };
    try {
      var raw = localStorage.getItem(GLOSS_STORE);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        gloss.fav = d.fav || {};
        gloss.studied = d.studied || {};
        gloss.day = d.day || null;
      }
    } catch (err) { /* битый JSON — начинаем с чистого хранилища */ }
  }
  function saveGloss() {
    /* п.161: запись через общий помощник — квота/приватный режим с тостом */
    window.__bioStoreSet(GLOSS_STORE, JSON.stringify(gloss));
  }

  function glossKey(g) { return norm(g.t) + '|' + norm(g.c); }
  var GLOSS_BY_KEY = {};
  GLOSSARY.forEach(function (g) { GLOSS_BY_KEY[glossKey(g)] = g; });

  /* п.132: карта «термин → уроки курса» из списков терминов уроков */
  var TERM_LESSONS = {};
  LESSONS.forEach(function (ls) {
    (ls.terms || []).forEach(function (t) {
      var k = norm(t);
      if (!TERM_LESSONS[k]) TERM_LESSONS[k] = [];
      if (TERM_LESSONS[k].indexOf(ls) < 0) TERM_LESSONS[k].push(ls);
    });
  });
  function termLessons(g) { return TERM_LESSONS[norm(g.t)] || []; }

  /* п.121: расстояние Левенштейна (не больше max) — прощаем опечатки без библиотек */
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  /* Ранг совпадения: 0 — без запроса; 1 — подстрока термина; 2 — подстрока описания; 4 — нечёткое */
  function glossMatchRank(g, q) {
    if (!q) return 0;
    var t = norm(g.t);
    if (t.indexOf(q) >= 0) return 1;
    if (norm(g.d).indexOf(q) >= 0) return 2;
    if (q.length >= 4 && t.length >= 5 && lev(t, q, 2) <= 2) return 4;
    return 99;
  }

  var SPEAK_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.8 6a9 9 0 010 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var STAR_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.6z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';

  function speechOk() { return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined'; }

  /* п.122: озвучка термина русским голосом */
  function speakTerm(g) {
    if (!speechOk()) return;
    var u = new SpeechSynthesisUtterance(g.t);
    u.lang = 'ru-RU';
    u.rate = 0.95;
    var voices = window.speechSynthesis.getVoices();
    for (var i = 0; i < voices.length; i++) {
      if (voices[i].lang && voices[i].lang.toLowerCase().indexOf('ru') === 0) { u.voice = voices[i]; break; }
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  function glossaryCategories() {
    var cats = ['Все'];
    GLOSSARY.forEach(function (g) {
      if (cats.indexOf(g.c) < 0) cats.push(g.c);
    });
    return cats;
  }

  function renderGlossaryCats() {
    var host = $('glossaryCats');
    if (!host) return;
    host.innerHTML = glossaryCategories().map(function (c) {
      return '<button type="button" class="cat-chip' + (ui.glossaryCat === c ? ' is-active' : '') +
        '" data-cat="' + esc(c) + '" role="radio" aria-checked="' + (ui.glossaryCat === c ? 'true' : 'false') + '">' + esc(c) + '</button>';
    }).join('');
  }

  /* п.124/131/132: пример, связанные термины и уроки в раскрытой карточке */
  function glossDetailsHtml(g) {
    var out = '';
    if (g.ex) out += '<p class="g-ex"><b>Например:</b> ' + esc(g.ex) + '</p>';
    if (g.rel && g.rel.length) {
      out += '<div class="g-row"><span class="g-row-label">Связанные:</span><span class="g-chip-list">' +
        g.rel.map(function (r) {
          return '<button type="button" class="g-chip" data-goto-term="' + esc(r) + '">' + esc(r) + '</button>';
        }).join('') + '</span></div>';
    }
    var ls = termLessons(g);
    if (ls.length) {
      out += '<div class="g-row"><span class="g-row-label">Встречается в уроках:</span><span class="g-chip-list">' +
        ls.map(function (l) {
          return '<button type="button" class="g-chip g-chip-ls" data-goto-lesson="' + esc(l.id) + '">' +
            'Ступень ' + l._level.num + ' · ' + esc(l.title) + '</button>';
        }).join('') + '</span></div>';
    }
    return out;
  }

  function glossCardHtml(g) {
    var key = glossKey(g);
    var isFav = !!gloss.fav[key];
    var isStudied = !!gloss.studied[key];
    return '<article class="glossary-card' + (isStudied ? ' is-studied' : '') + (isFav ? ' is-fav' : '') +
      '" data-key="' + esc(key) + '" data-term="' + esc(norm(g.t)) + '" data-letter="' + esc((g.t[0] || '').toUpperCase()) + '">' +
      '<div class="g-head"><b>' + esc(g.t) + '</b><span class="g-actions">' +
      (speechOk() ? '<button type="button" class="g-btn g-speak" aria-label="Озвучить термин">' + SPEAK_SVG + '</button>' : '') +
      '<button type="button" class="g-btn g-fav' + (isFav ? ' is-on' : '') + '" aria-pressed="' + (isFav ? 'true' : 'false') +
      '" aria-label="В избранное">' + STAR_SVG + '</button>' +
      '</span></div>' +
      '<span class="gcat">' + esc(g.c) + '</span>' +
      '<p>' + escDef(g.d) + '</p>' +
      /* волна 16 (п.257): карточка термина картинкой */
      '<button type="button" class="g-save" aria-label="Сохранить карточку термина картинкой">⬇ Сохранить карточку</button>' +
      '<div class="g-more" hidden>' + glossDetailsHtml(g) + '</div>' +
      '<button type="button" class="g-toggle">Подробнее ▾</button>' +
      '</article>';
  }

  /* волна 16 (п.257): карточка термина в PNG — через общий помощник app.js */
  function saveTermCardPng(g) {
    if (!window.__bioSaveCardPng) return;
    window.__bioSaveCardPng({
      file: 'biolab-term-' + norm(g.t).replace(/\s+/g, '-'),
      kicker: 'Словарь · ' + (g.c || ''),
      title: g.t,
      accent: '#2b7a4b',
      sections: [
        ['Определение', stripTags(g.d)],
        ['Например', g.ex || ''],
        ['Связанные термины', (g.rel && g.rel.length) ? g.rel.join(', ') : '']
      ]
    });
    toast('Карточка сохранена картинкой');
  }
  function stripTags(s) { return String(s || '').replace(/<[^>]*>/g, ''); }

  /* волна 16 (п.265): весь словарь в CSV — UTF-8 с BOM, Excel открывает без танцев */
  function csvCell(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }
  function exportGlossaryCsv() {
    var rows = [['Термин', 'Категория', 'Определение', 'Пример', 'Связанные']];
    GLOSSARY.forEach(function (g) {
      rows.push([g.t, g.c, stripTags(g.d), stripTags(g.ex || ''), (g.rel || []).join(', ')]);
    });
    var csv = '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'biolab-glossary-' + GLOSSARY.length + '-terms.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('Словарь сохранён в CSV — ' + GLOSSARY.length + ' терминов');
  }

  function renderGlossary() {
    var host = $('glossaryGrid');
    if (!host) return;
    var q = norm(ui.glossaryQ);
    var list = GLOSSARY.filter(function (g) {
      if (ui.glossaryCat !== 'Все' && g.c !== ui.glossaryCat) return false;
      return q ? glossMatchRank(g, q) < 99 : true;
    });
    if (q) list = list.slice().sort(function (a, b) { return glossMatchRank(a, q) - glossMatchRank(b, q); });

    host.innerHTML = list.map(glossCardHtml).join('');

    var empty = $('glossaryEmpty');
    if (empty) empty.hidden = list.length > 0;
    renderAbcIndex(list);
    renderGlossProgress();
  }

  /* п.128: алфавитный указатель — липкий сбоку, на мобильном сверху */
  function renderAbcIndex(list) {
    var host = $('glossaryAbc');
    if (!host) return;
    var seen = {}, letters = [];
    list.forEach(function (g) {
      var L = (g.t[0] || '').toUpperCase();
      if (!seen[L]) { seen[L] = 1; letters.push(L); }
    });
    letters.sort(function (a, b) { return a.localeCompare(b, 'ru'); });
    if (letters.length < 2) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = letters.map(function (L) {
      return '<button type="button" class="abc-btn" data-letter="' + esc(L) + '">' + esc(L) + '</button>';
    }).join('');
  }

  /* п.127: счётчик изученных — термин изучен, если его карточку открывали */
  function renderGlossProgress() {
    var host = $('glossaryProgress');
    if (!host) return;
    var total = GLOSSARY.length;
    var done = 0, k;
    for (k in gloss.studied) if (gloss.studied[k] && GLOSS_BY_KEY[k]) done++;
    host.innerHTML = '<span class="gp-bar" style="--p:' + Math.round(done / total * 100) + '%"></span>' +
      '<span>Изучено ' + done + ' из ' + total + '</span>';
  }

  function expandCard(card, open) {
    if (!card) return;
    var more = card.querySelector('.g-more');
    var btn = card.querySelector('.g-toggle');
    if (more) more.hidden = !open;
    if (btn) btn.textContent = open ? 'Свернуть ▴' : 'Подробнее ▾';
    card.classList.toggle('is-open', open);
    if (!open) return;
    var g = GLOSS_BY_KEY[card.getAttribute('data-key')];
    if (!g) return;
    var key = glossKey(g);
    if (!gloss.studied[key]) {
      gloss.studied[key] = 1;
      saveGloss();
      card.classList.add('is-studied');
      renderGlossProgress();
    }
  }

  function findGlossCard(term) {
    var target = norm(term);
    var cards = document.querySelectorAll('#glossaryGrid .glossary-card');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].getAttribute('data-term') === target) return cards[i];
    }
    return null;
  }

  /* п.123: строка избранного сверху словаря */
  function renderFavRow() {
    var host = $('glossaryFav');
    if (!host) return;
    var keys = Object.keys(gloss.fav).filter(function (k) { return gloss.fav[k] && GLOSS_BY_KEY[k]; });
    if (!keys.length) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = '<div class="gf-head"><b>⭐ Избранное</b><span>' + keys.length + '</span></div>' +
      '<div class="gf-list">' + keys.map(function (k) {
        var g = GLOSS_BY_KEY[k];
        return '<button type="button" class="gf-chip" data-fav-key="' + esc(k) + '" data-goto-term="' + esc(g.t) + '">' + esc(g.t) + '</button>';
      }).join('') + '</div>';
  }

  /* п.126: термин дня — seed от даты в хранилище, меняется ежедневно.
     п.227: дата — через toLocaleDateString('ru-RU'), без ручного массива месяцев */
  function fmtDateRu(iso) {
    var p = iso.split('-');
    return new Date(+p[0], (+p[1]) - 1, +p[2]).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  }
  function termOfDay() {
    var day = gloss.day || todayISO();
    var h = 0;
    for (var i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) % 99991;
    return GLOSSARY[h % GLOSSARY.length];
  }
  function renderTermDay() {
    var host = $('glossaryTermDay');
    if (!host || !GLOSSARY.length) return;
    var today = todayISO();
    /* seed читаем из хранилища и не перезаписываем: у обычных посетителей
       поле day пустое и термин считается от сегодняшней даты */
    var g = termOfDay();
    host.innerHTML = '<div class="term-day-card" data-key="' + esc(glossKey(g)) + '">' +
      '<div class="td-top"><span class="td-kicker">Термин дня · ' + esc(fmtDateRu(today)) + '</span>' +
      (speechOk() ? '<button type="button" class="g-btn g-speak" aria-label="Озвучить термин">' + SPEAK_SVG + '</button>' : '') +
      '</div>' +
      '<b class="td-term">' + esc(g.t) + '</b><span class="gcat">' + esc(g.c) + '</span>' +
      '<p>' + escDef(g.d) + '</p>' +
      '<button type="button" class="g-chip" data-goto-term="' + esc(g.t) + '">Открыть в словаре →</button>' +
      '</div>';
  }

  function focusGlossary(term) {
    closeModal();
    ui.glossaryCat = 'Все';
    ui.glossaryQ = term;
    var input = $('glossarySearch');
    if (input) input.value = term;
    renderGlossaryCats();
    renderGlossary();

    var card = findGlossCard(term);
    if (card) {
      card.classList.add('is-hit');
      expandCard(card, true);
    }

    var sec = $('glossary');
    if (sec) setTimeout(function () { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }

  /* ================= ВОЛНА 5: КАРТА ДОСТИЖЕНИЙ, ФЛЕШ-КАРТОЧКИ, МОИ ФАКТЫ ================= */
  /* п.99: карта прогресса «путь биолога» — SVG-линия с пятью станциями */
  function renderPathMap() {
    var host = $('pathMap');
    if (!host) return;
    var n = LEVELS.length;
    if (!n) { host.innerHTML = ''; return; }
    var W = 760, H = 152;
    var xs = [];
    for (var i = 0; i < n; i++) xs.push(Math.round(60 + i * (W - 120) / (n - 1)));
    var d = 'M ' + xs[0] + ' 62';
    for (var j = 1; j < n; j++) d += ' Q ' + Math.round((xs[j - 1] + xs[j]) / 2) + ' 22 ' + xs[j] + ' 62';
    var nodes = LEVELS.map(function (lv, i) {
      var t = state.tests[lv.id];
      var passed = !!(t && t.passed);
      var isCur = currentLevel().id === lv.id && !passed;
      var words = esc(lv.title).split(' ');
      var half = Math.ceil(words.length / 2);
      return '<g class="path-node' + (passed ? ' is-done' : '') + (isCur ? ' is-current' : '') +
        (levelUnlocked(lv) ? '' : ' is-locked') + '" data-step="' + lv.id + '" style="--c:' + lv.color + '">' +
        '<circle cx="' + xs[i] + '" cy="62" r="17" class="pn-circle"></circle>' +
        '<text x="' + xs[i] + '" y="67" text-anchor="middle" class="pn-num">' + (passed ? '✓' : lv.num) + '</text>' +
        '<text x="' + xs[i] + '" y="106" text-anchor="middle" class="pn-title">' + words.slice(0, half).join(' ') + '</text>' +
        (words.length > 1 ? '<text x="' + xs[i] + '" y="121" text-anchor="middle" class="pn-title">' + words.slice(half).join(' ') + '</text>' : '') +
        '</g>';
    }).join('');
    host.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Карта прогресса «путь биолога»: пять ступеней">' +
      '<path class="pn-line" d="' + d + '"></path>' + nodes + '</svg>';
  }

  /* п.97/125: флеш-карточки — по терминам пройденных ступеней или по всему словарю */
  function openFlashcards(customCards) {
    var cards = customCards;
    if (!cards) {
      var seen = {}; cards = [];
      LEVELS.filter(function (lv) { return levelDone(lv); }).forEach(function (lv) {
        lv.lessons.forEach(function (ls) {
          ls.terms.forEach(function (t) {
            var g = GLOSS_MAP[norm(t)];
            var key = norm(t);
            if (!g || seen[key]) return;
            seen[key] = 1;
            cards.push({ term: g.t, def: g.d });
          });
        });
      });
      if (!cards.length) {
        toast('Карточки собираются из терминов пройденных ступеней — сначала пройди уроки.');
        return;
      }
    }
    cards = shuffle(cards);
    var fc = { i: 0, known: 0, unknown: 0, flipped: false };

    var el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card fc-modal-card" role="dialog" aria-modal="true" aria-label="Карточки повторения">' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="fc-head"><span class="lesson-kicker" style="--c:#7cf29b">Карточки повторения</span>' +
      '<span class="fc-step" id="fcStep"></span></div>' +
      '<div class="fc-body" id="fcBody"></div>' +
      '<div class="fc-foot"><button type="button" class="btn btn-ghost btn-small" id="fcNo">Не знаю</button>' +
      '<button type="button" class="btn btn-primary btn-small" id="fcYes">Знаю</button></div></div>';
    openModalEl(el);

    var bodyEl = el.querySelector('#fcBody');
    var stepEl = el.querySelector('#fcStep');

    function paint() {
      var c = cards[fc.i];
      stepEl.textContent = 'Карточка ' + (fc.i + 1) + ' из ' + cards.length + ' · знаю: ' + fc.known;
      bodyEl.innerHTML = '<button type="button" class="fc-card' + (fc.flipped ? ' is-flipped' : '') + '" id="fcCard" aria-label="Перевернуть карточку">' +
        '<span class="fc-face fc-term">' + esc(c.term) + '<small>нажми, чтобы увидеть определение</small></span>' +
        '<span class="fc-face fc-def">' + escDef(c.def) + '</span></button>';
    }
    function advance() {
      if (fc.i < cards.length - 1) {
        fc.i++;
        fc.flipped = false;
        paint();
      } else {
        var pct = Math.round(fc.known / cards.length * 100);
        bodyEl.innerHTML = '<div class="fc-done"><div class="score-ring" style="--score:' + pct + '"><div class="score-num">' +
          fc.known + '/' + cards.length + '<small>знаю</small></div></div>' +
          '<p>Не знаю: ' + fc.unknown + '. Повтори эти термины в словаре и возвращайся.</p>' +
          '<div class="result-actions"><button type="button" class="btn btn-primary btn-small" id="fcAgain">Ещё раз</button>' +
          '<button type="button" class="btn btn-ghost btn-small" data-close>Закрыть</button></div></div>';
        stepEl.textContent = 'Готово';
      }
    }

    el.addEventListener('click', function (e) {
      if (e.target.closest('#fcCard')) { fc.flipped = !fc.flipped; paint(); return; }
      if (e.target.closest('#fcAgain')) { closeModal(); setTimeout(openFlashcards, 160); return; }
      if (e.target.closest('#fcYes')) { fc.known++; if (window.BioGamify) window.BioGamify.onTerm(); advance(); return; }
      if (e.target.closest('#fcNo')) { fc.unknown++; advance(); return; }
    });
    paint();
  }

  /* п.96: список «Мои факты» в разделе Факты */
  function renderSavedFacts() {
    var host = $('savedFacts');
    if (!host) return;
    if (!learn.facts.length) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = '<div class="sf-head"><b>Мои факты</b><span>Сохранено из уроков и раздела: ' + learn.facts.length + '</span></div>' +
      '<div class="sf-grid">' + learn.facts.map(function (f) {
        return '<article class="sf-card"><div class="sf-top"><span>' + esc(f.title) + '</span>' +
          '<button type="button" class="sf-del" data-fid="' + esc(f.id) + '" aria-label="Удалить факт">×</button></div>' +
          '<p>' + esc(f.text) + '</p></article>';
      }).join('') + '</div>';
  }

  /* ================= ОБЩЕЕ ОБНОВЛЕНИЕ ================= */
  function renderAll() {
    renderDashboard();
    renderLevels();
    renderAchievements();
    renderPathMap();
    renderSavedFacts();
    renderExam();
  }

  function bind() {
    var levels = $('levels');
    if (levels) {
      levels.addEventListener('click', function (e) {
        var head = e.target.closest('[data-level]');
        if (head) {
          var lv = findLevel(head.getAttribute('data-level'));
          if (lv) {
            ui.openLevel = ui.openLevel === lv.id ? null : lv.id;
            renderLevels();
          }
          return;
        }
        var lesson = e.target.closest('[data-lesson]');
        if (lesson) {
          openLesson(lesson.getAttribute('data-lesson'));
          return;
        }
        var test = e.target.closest('[data-test]');
        if (test) {
          var lv2 = findLevel(test.getAttribute('data-test'));
          if (lv2) {
            if (!testUnlocked(lv2)) {
              toast(levelUnlocked(lv2) ? 'Сначала пройди все уроки этой ступени.' : 'Ступень пока закрыта.');
              return;
            }
            startTest(lv2);
          }
        }
      });
    }

    document.addEventListener('click', function (e) {
      var nextBtn = e.target.closest('[data-goto]');
      if (!nextBtn) return;
      if (nextBtn.getAttribute('data-goto') === 'exam') { startExam(); return; }
      nextCourseAction().run();
    });

    var start = $('startExam');
    if (start) start.addEventListener('click', startExam);

    var cta = $('continueCourse');
    if (cta) cta.addEventListener('click', function () { nextCourseAction().run(); });

    /* волна 2: карточка «Продолжить» и лента ступеней */
    var cont = $('continueCard');
    if (cont) cont.addEventListener('click', function () {
      var id = cont.getAttribute('data-lesson');
      if (id) openLesson(id);
    });
    var strip = $('stepsStrip');
    if (strip) strip.addEventListener('click', function (e) {
      var chip = e.target.closest('.step-chip');
      if (chip) openLevel(chip.getAttribute('data-step'));
    });

    /* волна 5: карта достижений, флеш-карточки, «Мои факты» */
    var map = $('pathMap');
    if (map) map.addEventListener('click', function (e) {
      var node = e.target.closest('.path-node');
      if (node) openLevel(node.getAttribute('data-step'));
    });
    var fcBtn = $('flashcardsBtn');
    if (fcBtn) fcBtn.addEventListener('click', function () { openFlashcards(); });
    var sf = $('savedFacts');
    if (sf) sf.addEventListener('click', function (e) {
      var del = e.target.closest('.sf-del');
      if (!del) return;
      var fid = del.getAttribute('data-fid');
      learn.facts = learn.facts.filter(function (f) { return f.id !== fid; });
      saveLearn();
      renderSavedFacts();
    });

    var search = $('glossarySearch');
    if (search) {
      search.addEventListener('input', function () {
        ui.glossaryQ = search.value;
        renderGlossary();
      });
    }

    var cats = $('glossaryCats');
    if (cats) {
      cats.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-cat]');
        if (!chip) return;
        ui.glossaryCat = chip.getAttribute('data-cat');
        renderGlossaryCats();
        renderGlossary();
      });
    }

    /* волна 7: флеш-карточки словаря, раскрытие карточек, озвучка, избранное, алфавит */
    var gfc = $('glossaryFlashBtn');
    if (gfc) gfc.addEventListener('click', function () {
      var seen = {}, cards = [];
      GLOSSARY.forEach(function (g) {
        var k = norm(g.t);
        if (seen[k]) return;
        seen[k] = 1;
        cards.push({ term: g.t, def: g.d });
      });
      openFlashcards(cards);
    });

    /* волна 16 (п.265): экспорт словаря в CSV (UTF-8 с BOM — для Excel) */
    var csvBtn = $('glossaryCsvBtn');
    if (csvBtn) csvBtn.addEventListener('click', exportGlossaryCsv);

    /* волна 16 (п.257): сохранение карточки термина в PNG */
    var grid = $('glossaryGrid');
    if (grid) grid.addEventListener('click', function (e) {
      var card = e.target.closest('.glossary-card');
      if (!card) return;
      var g = GLOSS_BY_KEY[card.getAttribute('data-key')];

      var saveBtn = e.target.closest('.g-save');
      if (saveBtn) { if (g) saveTermCardPng(g); return; }

      var speak = e.target.closest('.g-speak');
      if (speak) { if (g) speakTerm(g); return; }

      var fav = e.target.closest('.g-fav');
      if (fav && g) {
        var fkey = glossKey(g);
        if (gloss.fav[fkey]) delete gloss.fav[fkey]; else gloss.fav[fkey] = 1;
        saveGloss();
        fav.classList.toggle('is-on', !!gloss.fav[fkey]);
        fav.setAttribute('aria-pressed', gloss.fav[fkey] ? 'true' : 'false');
        card.classList.toggle('is-fav', !!gloss.fav[fkey]);
        renderFavRow();
        return;
      }

      var relChip = e.target.closest('[data-goto-term]');
      if (relChip) {
        var rterm = relChip.getAttribute('data-goto-term');
        var target = findGlossCard(rterm);
        if (target) {
          expandCard(target, true);
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          focusGlossary(rterm);
        }
        return;
      }

      var lsChip = e.target.closest('[data-goto-lesson]');
      if (lsChip) { openLesson(lsChip.getAttribute('data-goto-lesson')); return; }

      if (e.target.closest('.g-toggle') || e.target.closest('.g-head b')) {
        expandCard(card, !card.classList.contains('is-open'));
      }
    });

    var termDay = $('glossaryTermDay');
    if (termDay) termDay.addEventListener('click', function (e) {
      var card = e.target.closest('.term-day-card');
      if (!card) return;
      var g = GLOSS_BY_KEY[card.getAttribute('data-key')];
      if (e.target.closest('.g-speak')) { if (g) speakTerm(g); return; }
      var open = e.target.closest('[data-goto-term]');
      if (open) focusGlossary(open.getAttribute('data-goto-term'));
    });

    var favRow = $('glossaryFav');
    if (favRow) favRow.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-fav-key]');
      if (!chip) return;
      var g = GLOSS_BY_KEY[chip.getAttribute('data-fav-key')];
      if (!g) return;
      var target = findGlossCard(g.t);
      if (target) {
        expandCard(target, true);
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        focusGlossary(g.t);
      }
    });

    var abc = $('glossaryAbc');
    if (abc) abc.addEventListener('click', function (e) {
      var btn = e.target.closest('.abc-btn');
      if (!btn) return;
      var L = btn.getAttribute('data-letter');
      var cards = document.querySelectorAll('#glossaryGrid .glossary-card');
      for (var i = 0; i < cards.length; i++) {
        if ((cards[i].getAttribute('data-letter') || '').toUpperCase() === L) {
          cards[i].scrollIntoView({ behavior: 'smooth', block: 'start' });
          cards[i].classList.add('is-hit');
          (function (c) { setTimeout(function () { c.classList.remove('is-hit'); }, 1400); })(cards[i]);
          return;
        }
      }
    });

    document.addEventListener('biolab:lab-progress', function () {
      renderDashboard();
      renderAchievements();
    });
  }

  function init() {
    load();
    loadLearn();
    loadGloss();
    renderGlossaryCats();
    renderTermDay();
    renderFavRow();
    /* пп.148/157: тяжёлые построения словаря и курса — при приближении секций
       к вьюпорту, в idle-время; поисковые переходы форсируют сборку через renderGlossary */
    window.__bioNearView('glossary', 'словарь (110 карточек)', renderGlossary);
    window.__bioNearView('course', 'курс', renderAll);
    bind();
    /* п.226: ссылка вида #lesson-dna открывает урок сразу после загрузки */
    if (location.hash) setTimeout(openFromHash, 120);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

