/* БиоЛаб — курс: прогресс, уроки, тесты, экзамен, сертификат, словарь */
(function () {
  'use strict';

  var COURSE = window.BIO_COURSE || { levels: [], final: {} };
  var LEVELS = COURSE.levels || [];
  var GLOSSARY = window.BIO_GLOSSARY || [];
  var BANK = window.BIO_QUESTIONS || [];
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

  var state = { lessons: {}, tests: {}, exam: null, cert: null };
  var ui = { openLevel: null, glossaryCat: 'Все', glossaryQ: '' };

  /* ---------- утилиты ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function prettyDate(iso) {
    var d = new Date();
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (isNaN(d.getTime())) d = new Date();
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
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
      if (d.cert && typeof d.cert === 'object') state.cert = d.cert;
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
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
    if (state.cert) {
      title = 'Курс пройден — сертификат получен';
      hint = 'Сертификат на имя ' + (state.cert.name || 'выпускника') + '. Можно скачать PNG ещё раз или пересдать экзамен.';
    } else if (state.exam && state.exam.passed) {
      title = 'Экзамен сдан — остался сертификат';
      hint = 'Впиши имя и скачай сертификат в разделе «Экзамен».';
    } else if (st.tests === TOTAL_TESTS) {
      title = 'Все тесты сданы — впереди финал';
      hint = 'Финальный экзамен: 20 вопросов, нужно 16 правильных. Удачи!';
    } else if (st.lessons > 0) {
      title = 'В процессе: ступень ' + currentLevel().num;
      hint = nextStepHint();
    }
    if ($('courseStatus')) $('courseStatus').textContent = title;
    if ($('courseHint')) $('courseHint').textContent = hint;

    renderCertCard();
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
    return 'Все ступени пройдены. Открой финальный экзамен.';
  }

  function renderCertCard() {
    var host = $('dashCert');
    if (!host) return;
    var exam = state.exam;
    if (state.cert) {
      host.className = 'dash-cert is-earned';
      host.innerHTML = '<span class="cert-mini">Сертификат · ' + esc(state.cert.id || 'БиоЛаб') + '</span>' +
        '<h4>' + esc(state.cert.name || 'Выпускник «БиоЛаба»') + '</h4>' +
        '<p>Курс «Биология: от клетки до эволюции» · ' + esc(prettyDate(state.cert.date)) + '</p>' +
        '<button type="button" class="btn btn-ghost btn-small cert-open" data-cert="open">Открыть сертификат</button>';
    } else if (exam && exam.passed) {
      host.className = 'dash-cert is-earned';
      host.innerHTML = '<span class="cert-mini">Экзамен сдан</span>' +
        '<h4>Пора оформить сертификат</h4>' +
        '<p>Результат: ' + exam.score + ' из ' + exam.total + '. Впиши имя и скачай PNG.</p>' +
        '<button type="button" class="btn btn-primary btn-small cert-open" data-cert="open">Оформить</button>';
    } else {
      host.className = 'dash-cert';
      var st = progressStats();
      host.innerHTML = '<span class="cert-lock" aria-hidden="true">🔒</span>' +
        '<h4>Сертификат пока закрыт</h4>' +
        '<p>Сдай пять тестов ступеней и финальный экзамен. Сейчас пройдено ' + st.tests + ' из ' + TOTAL_TESTS + ' тестов.</p>';
    }
  }

  /* ---------- достижения ---------- */
  function renderAchievements() {
    var host = $('achievements');
    if (!host) return;
    var st = progressStats(), lab = labStats();
    var items = [
      { icon: '🌱', label: 'Первый шаг', on: st.lessons >= 1, title: 'Прочитан первый урок' },
      { icon: '📚', label: 'Теоретик', on: st.lessons === TOTAL_LESSONS, title: 'Все уроки курса прочитаны' },
      { icon: '✅', label: 'Отличник', on: st.tests === TOTAL_TESTS, title: 'Сданы все тесты ступеней' },
      { icon: '🔬', label: 'Исследователь', on: lab.done >= 25, title: 'Изучено 25 структур в 3D' },
      { icon: '🧠', label: 'Анатом', on: lab.total > 0 && lab.done === lab.total, title: 'Изучены все структуры 3D-моделей' },
      { icon: '🎓', label: 'Профи', on: !!(state.exam && state.exam.passed), title: 'Сдан финальный экзамен' }
    ];
    host.innerHTML = items.map(function (a) {
      return '<span class="ach' + (a.on ? ' is-on' : '') + '" title="' + esc(a.title) + '">' +
        '<span class="ach-ico">' + (a.on ? a.icon : '·') + '</span>' + esc(a.label) + '</span>';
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
          '<span class="lesson-ico">' + (done ? '✓' : (locked ? '🔒' : (ls._index + 1))) + '</span>' +
          '<span class="lesson-title">' + esc(ls.title) + '</span>' +
          '<span class="lesson-min">' + ls.minutes + ' мин</span></button>';
      }).join('');
      var testOpen = testUnlocked(lv);
      var testRow = '<button type="button" class="test-row' + (passed ? ' is-passed' : '') + (testOpen ? '' : ' is-locked') + '" data-test="' + lv.id + '">' +
        '<span class="test-ico">' + (passed ? '✓' : (testOpen ? '▶' : '🔒')) + '</span>' +
        '<span>' + esc(lv.test.title) + '</span>' +
        '<span class="test-badge">' + (passed ? (test.score + ' / ' + test.total) : (testOpen ? lv.test.count + ' вопросов' : 'закрыт')) + '</span></button>';
      return '<article class="level' + (unlocked ? '' : ' is-locked') + (open ? ' is-open' : '') + (isCurrent ? ' is-current' : '') + '" style="--c:' + lv.color + '">' +
        '<button type="button" class="level-head" data-level="' + lv.id + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<span class="level-num">' + lv.icon + '</span>' +
        '<span class="level-titles"><span class="level-rank">Ступень ' + lv.num + ' · ' + esc(lv.rank) + '</span><h3>' + esc(lv.title) + '</h3><p>' + esc(lv.subtitle) + '</p></span>' +
        '<span class="level-side"><span class="level-count">' + doneCount + ' / ' + lv.lessons.length + '</span><span class="level-bar"><i style="width:' + pct + '%"></i></span></span>' +
        '<svg class="level-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '<div class="level-body">' + rows + testRow + '</div></article>';
    }).join('');
    host.innerHTML = html;
  }

  /* ---------- модальные окна ---------- */
  var modalEl = null;
  function openModalEl(el) {
    if (modalEl) { if (modalEl.parentNode) modalEl.parentNode.removeChild(modalEl); modalEl = null; }
    modalEl = el;
    document.body.appendChild(el);
    document.body.classList.add('modal-lock');
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeModal();
    });
    requestAnimationFrame(function () { el.classList.add('is-open'); });
  }
  function closeModal() {
    if (!modalEl) { document.body.classList.remove('modal-lock'); return; }
    var el = modalEl; modalEl = null;
    el.classList.remove('is-open');
    document.body.classList.remove('modal-lock');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 230);
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- урок ---------- */
  function blockHTML(b) {
    if (b.h) return '<h4>' + esc(b.h) + '</h4>';
    if (b.list) return '<ul>' + b.list.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (b.note) return '<div class="lesson-note"><span class="ln-ico">💡</span><span>' + esc(b.note) + '</span></div>';
    return '<p>' + esc(b.p) + '</p>';
  }

  function openLesson(id) {
    var ls = findLesson(id);
    if (!ls) return;
    if (!lessonUnlocked(ls)) { toast('Сначала пройди предыдущий урок этой ступени.'); return; }
    var lv = ls._level;
    var done = !!state.lessons[ls.id];
    var next = nextLessonOf(ls);
    var idxGlobal = LESSONS.indexOf(ls) + 1;
    var body = '<p class="lead-p">' + esc(ls.lead) + '</p>' +
      ls.blocks.map(blockHTML).join('') +
      '<div class="lesson-terms"><span class="lesson-terms-label">Термины урока</span>' +
      ls.terms.map(function (t) { return '<button type="button" class="term-chip" data-term="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') +
      '</div>' +
      (ls.model ? '<button type="button" class="lesson-model-btn" data-model="' + ls.model.id + '" data-part="' + (ls.model.part || '') + '">' +
        '<span class="lmb-ico">🧊</span><span>' + esc(ls.model.label) + '</span><span class="lmb-arrow">→</span></button>' : '');

    var nextLabel = !done ? 'Изучено — дальше' : (next ? 'Следующий урок' : (state.tests[lv.id] && state.tests[lv.id].passed ? 'К ступеням' : 'К тесту ступени'));

    var el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="lessonTitle">' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="lesson-head" style="--c:' + lv.color + '">' +
      '<span class="lesson-kicker">Ступень ' + lv.num + ' · ' + esc(lv.rank) + '</span>' +
      '<h3 id="lessonTitle">' + esc(ls.title) + '</h3>' +
      '<div class="lesson-meta">Урок ' + idxGlobal + ' из ' + TOTAL_LESSONS + ' · примерно ' + ls.minutes + ' минут</div></div>' +
      '<div class="lesson-body">' + body + '</div>' +
      '<div class="lesson-foot">' +
      '<button type="button" class="btn btn-primary" id="lessonNext">' + nextLabel + '</button>' +
      '<button type="button" class="btn btn-ghost" data-close>Закрыть</button>' +
      '<span class="lesson-foot-note">Прогресс сохраняется автоматически</span></div></div>';
    openModalEl(el);

    el.addEventListener('click', function (e) {
      var term = e.target.closest('.term-chip');
      if (term) { focusGlossary(term.getAttribute('data-term')); return; }
      var mb = e.target.closest('.lesson-model-btn');
      if (mb) { closeModal(); setTimeout(function () { openModel(mb.getAttribute('data-model'), mb.getAttribute('data-part')); }, 60); return; }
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

  function markLesson(ls) {
    if (state.lessons[ls.id]) return false;
    state.lessons[ls.id] = true;
    save();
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
            label: 'К экзамену', primary: true,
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
          title: passed ? 'Тест сдан! 🎉' : 'Пока не хватает',
          text: passed
            ? 'Правильных ответов: ' + score + ' из ' + total + '. Ступень ' + lv.num + ' пройдена' +
              (nextLv ? ', следующая уже открыта.' : ' — все тесты позади, впереди финальный экзамен.')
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
      kicker: 'Финальный экзамен · весь курс',
      title: 'Экзамен «Биология: от клетки до эволюции»',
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
            label: 'Оформить сертификат', primary: true,
            run: function () {
              closeModal();
              setTimeout(openCertificate, 150);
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
        }
        actions.push({
          label: state.cert ? 'Мой сертификат' : 'К тестам',
          run: function () {
            closeModal();
            if (state.cert) { setTimeout(openCertificate, 120); return; }
            scrollToLevels();
          }
        });

        return {
          title: passed ? 'Экзамен сдан! 🎓' : 'Ещё немного практики',
          text: passed
            ? 'Правильных ответов: ' + score + ' из ' + total + '. Порог пройден — теперь можно вписать имя и скачать сертификат.'
            : 'Правильных ответов: ' + score + ' из ' + total + '. Для сдачи нужно ' + pass +
              '. Повтори слабые ступени и возвращайся: попытки не ограничены.',
          note: passed ? 'Сертификат проекта «БиоЛаб» — не государственный документ об образовании.' : '',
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
    var st = { i: 0, score: 0, picked: -1, answered: false, result: false, actions: [] };

    var el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card quiz-modal-card" role="dialog" aria-modal="true" aria-labelledby="quizTitle">' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="quiz-modal-head" style="--c:' + color + '">' +
      '<div class="qm-top"><span class="quiz-kicker" id="quizTitle">' + esc(cfg.kicker || 'Тест') + '</span>' +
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
        '</div>';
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

  /* ================= СЕРТИФИКАТ ================= */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function makeCertId() {
    var d = new Date();
    var ymd = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var code = '';
    for (var i = 0; i < 4; i++) code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    return 'BL-' + ymd + '-' + code;
  }

  function setFittedFont(ctx, text, maxWidth, startSize, weight, style, family) {
    var size = startSize;
    do {
      ctx.font = (style ? style + ' ' : '') + weight + ' ' + size + 'px ' + family;
      size -= 2;
    } while (ctx.measureText(text).width > maxWidth && size > 24);
  }

  function drawCertificate(canvas, name, id, dateISO) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var W = canvas.width, H = canvas.height;
    var serif = 'Georgia, "Times New Roman", serif';
    var sans = '"Segoe UI", Roboto, Arial, sans-serif';

    ctx.clearRect(0, 0, W, H);

    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#fffdf5');
    bg.addColorStop(0.55, '#f8f2e1');
    bg.addColorStop(1, '#ece0c6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* декоративные круги */
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.strokeStyle = '#8a7a50';
    ctx.lineWidth = 2;
    for (var i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(W - 120, H - 120, 50 + i * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(120, 120, 50 + i * 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    /* рамки */
    ctx.strokeStyle = '#b08d3f';
    ctx.lineWidth = 4;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(62, 62, W - 124, H - 124);
    ctx.strokeStyle = 'rgba(176, 141, 63, .45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(76, 76, W - 152, H - 152);

    /* угловые ромбы */
    function diamond(x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y);
      ctx.closePath();
      ctx.fillStyle = '#c9b26a';
      ctx.fill();
    }
    diamond(76, 76, 9); diamond(W - 76, 76, 9); diamond(76, H - 76, 9); diamond(W - 76, H - 76, 9);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    /* шапка */
    ctx.fillStyle = '#7c6a3e';
    ctx.font = '700 27px ' + sans;
    ctx.fillText('Б И О Л А Б', W / 2, 158);

    ctx.strokeStyle = '#c9b26a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 130, 180);
    ctx.lineTo(W / 2 + 130, 180);
    ctx.stroke();

    ctx.fillStyle = '#143b34';
    ctx.font = '700 92px ' + serif;
    ctx.fillText('СЕРТИФИКАТ', W / 2, 292);

    ctx.fillStyle = '#8a7a50';
    ctx.font = 'italic 400 28px ' + serif;
    ctx.fillText('о прохождении курса биологии', W / 2, 338);

    /* имя */
    ctx.fillStyle = '#5d6b5f';
    ctx.font = '400 26px ' + sans;
    ctx.fillText('Настоящим подтверждается, что', W / 2, 432);

    var display = name || 'Имя Фамилия';
    ctx.fillStyle = name ? '#143b34' : 'rgba(20, 59, 52, .28)';
    setFittedFont(ctx, display, 760, 72, '700', 'italic', serif);
    ctx.fillText(display, W / 2, 532);

    ctx.strokeStyle = '#c9b26a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 380, 566);
    ctx.lineTo(W / 2 + 380, 566);
    ctx.stroke();

    /* текст сертификата */
    ctx.fillStyle = '#3f5a52';
    ctx.font = '400 28px ' + sans;
    ctx.fillText('успешно завершил(а) полный курс', W / 2, 636);

    ctx.fillStyle = '#143b34';
    ctx.font = 'italic 700 33px ' + serif;
    ctx.fillText('«Биология: от клетки до эволюции»', W / 2, 686);

    ctx.fillStyle = '#6f7f6f';
    ctx.font = '400 23px ' + sans;
    ctx.fillText('15 уроков · 5 тестов ступеней · финальный экзамен', W / 2, 730);

    var scoreLine = (state.exam && state.exam.total)
      ? 'Результат экзамена: ' + state.exam.score + ' из ' + state.exam.total
      : 'Курс пройден полностью';
    ctx.fillStyle = '#8a7a50';
    ctx.font = '700 22px ' + sans;
    ctx.fillText(scoreLine, W / 2, 772);

    /* печать */
    var sx = W / 2, sy = 892, sr = 76;
    ctx.save();
    var seal = ctx.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, 4, sx, sy, sr);
    seal.addColorStop(0, '#f7e8b0');
    seal.addColorStop(0.6, '#e2c56f');
    seal.addColorStop(1, '#bf9b3f');
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = seal;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#a9852f';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, sr - 10, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(90, 70, 20, .55)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5c4a16';
    ctx.font = '700 34px ' + serif;
    ctx.fillText('БЛ', sx, sy - 6);
    ctx.font = '700 12px ' + sans;
    ctx.fillText('БИОЛАБ', sx, sy + 30);
    ctx.restore();

    /* дата и номер */
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a7a50';
    ctx.font = '700 13px ' + sans;
    ctx.fillText('ДАТА ВЫДАЧИ', 170, 872);
    ctx.fillStyle = '#143b34';
    ctx.font = '400 24px ' + serif;
    ctx.fillText(prettyDate(dateISO), 170, 906);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8a7a50';
    ctx.font = '700 13px ' + sans;
    ctx.fillText('ID СЕРТИФИКАТА', W - 170, 872);
    ctx.fillStyle = '#143b34';
    ctx.font = '400 24px ' + serif;
    ctx.fillText(id, W - 170, 906);

    /* подпись и дисклеймер */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3f5a52';
    ctx.font = 'italic 400 25px ' + serif;
    ctx.fillText('Команда «БиоЛаб»', W / 2, 1012);

    ctx.strokeStyle = 'rgba(176, 141, 63, .4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 320, 1042);
    ctx.lineTo(W / 2 + 320, 1042);
    ctx.stroke();

    ctx.fillStyle = 'rgba(93, 107, 95, .85)';
    ctx.font = '400 16px ' + sans;
    ctx.fillText('Сертификат проекта «БиоЛаб» не является государственным документом об образовании.', W / 2, 1072);
  }

  function exportCanvas(canvas, filename) {
    function grab(url, revoke) {
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        if (revoke && window.URL && URL.revokeObjectURL) URL.revokeObjectURL(url);
      }, 1600);
    }
    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob && window.URL && URL.createObjectURL) grab(URL.createObjectURL(blob), true);
          else grab(canvas.toDataURL('image/png'), false);
        }, 'image/png');
      } else {
        grab(canvas.toDataURL('image/png'), false);
      }
    } catch (e) {
      try { grab(canvas.toDataURL('image/png'), false); }
      catch (e2) { toast('Не удалось сохранить файл. Попробуй другой браузер.'); }
    }
  }

  function openCertificate() {
    if (!state.cert && !(state.exam && state.exam.passed)) {
      toast('Сертификат станет доступен после сдачи экзамена.');
      return;
    }
    var draftId = state.cert ? state.cert.id : makeCertId();
    var draftDate = state.cert ? state.cert.date : todayISO();

    var el = document.createElement('div');
    el.className = 'modal';
    el.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card cert-modal-card" role="dialog" aria-modal="true" aria-labelledby="certTitle">' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="cert-modal-body">' +
      '<h3 id="certTitle">Сертификат о прохождении курса</h3>' +
      '<p>Впиши имя и фамилию — они сразу появятся на сертификате. Кнопка «Скачать PNG» сохранит файл на устройство.</p>' +
      '<div class="cert-form"><input id="certName" type="text" maxlength="48" autocomplete="name" placeholder="Например, Анна Смирнова" aria-label="Имя для сертификата"></div>' +
      '<div class="cert-canvas-wrap"><canvas id="certCanvas" width="1600" height="1130" aria-label="Предпросмотр сертификата"></canvas></div>' +
      '</div>' +
      '<div class="cert-actions">' +
      '<button type="button" class="btn btn-primary" id="certDownload">Скачать PNG</button>' +
      '<button type="button" class="btn btn-ghost" data-close>Закрыть</button>' +
      '<span class="cert-hint">PNG откроется на любом телефоне</span>' +
      '</div></div>';
    openModalEl(el);

    var input = el.querySelector('#certName');
    var canvas = el.querySelector('#certCanvas');
    input.value = state.cert && state.cert.name ? state.cert.name : '';
    drawCertificate(canvas, input.value.trim(), draftId, draftDate);

    input.addEventListener('input', function () {
      drawCertificate(canvas, input.value.trim(), draftId, draftDate);
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); download(); }
    });

    function download() {
      var name = input.value.replace(/\s+/g, ' ').trim();
      if (name.length < 2) {
        toast('Впиши имя и фамилию для сертификата.');
        input.focus();
        return;
      }
      if (name.length > 48) name = name.slice(0, 48);
      if (!state.cert) state.cert = { name: name, id: draftId, date: draftDate };
      else state.cert.name = name;
      save();
      renderDashboard();
      renderExam();
      drawCertificate(canvas, name, draftId, draftDate);
      exportCanvas(canvas, 'biolab-certificate-' + draftId + '.png');
      toast('Сертификат сохранён: ' + name);
    }

    el.querySelector('#certDownload').addEventListener('click', download);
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
      start.textContent = state.exam && state.exam.passed ? 'Пересдать экзамен' : 'Начать экзамен';
    }

    var vc = $('viewCert');
    if (vc) vc.hidden = !(state.cert || (state.exam && state.exam.passed));

    var note = $('examNote');
    if (note) {
      if (!all) {
        note.textContent = 'Экзамен откроется, когда будут сданы все пять тестов ступеней. Сейчас сдано ' + passedCount + ' из ' + LEVELS.length + '.';
      } else if (state.cert) {
        note.textContent = 'Сертификат оформлен на имя ' + (state.cert.name || 'выпускника') + '. Можно открыть его снова или пересдать экзамен.';
      } else if (state.exam && state.exam.passed) {
        note.textContent = 'Экзамен сдан: ' + state.exam.score + ' из ' + state.exam.total + '. Оформи сертификат — имя можно изменить.';
      } else {
        note.textContent = 'Все тесты сданы. Экзамен: ' + ((COURSE.final && COURSE.final.questions) || 20) +
          ' вопросов, порог — ' + ((COURSE.final && COURSE.final.pass) || 16) + ' правильных ответов.';
      }
    }
  }

  /* ================= СЛОВАРЬ ================= */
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
        '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
  }

  function renderGlossary() {
    var host = $('glossaryGrid');
    if (!host) return;
    var q = norm(ui.glossaryQ);
    var list = GLOSSARY.filter(function (g) {
      if (ui.glossaryCat !== 'Все' && g.c !== ui.glossaryCat) return false;
      if (!q) return true;
      return norm(g.t).indexOf(q) >= 0 || norm(g.d).indexOf(q) >= 0;
    });

    host.innerHTML = list.map(function (g) {
      return '<article class="glossary-card" data-term="' + esc(norm(g.t)) + '">' +
        '<div class="g-head"><b>' + esc(g.t) + '</b><span class="gcat">' + esc(g.c) + '</span></div>' +
        '<p>' + esc(g.d) + '</p></article>';
    }).join('');

    var empty = $('glossaryEmpty');
    if (empty) empty.hidden = list.length > 0;
  }

  function focusGlossary(term) {
    closeModal();
    ui.glossaryCat = 'Все';
    ui.glossaryQ = term;
    var input = $('glossarySearch');
    if (input) input.value = term;
    renderGlossaryCats();
    renderGlossary();

    var cards = document.querySelectorAll('.glossary-card');
    var target = norm(term);
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.remove('is-hit');
      if (cards[i].getAttribute('data-term') === target) cards[i].classList.add('is-hit');
    }

    var sec = $('glossary');
    if (sec) setTimeout(function () { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }

  /* ================= ОБЩЕЕ ОБНОВЛЕНИЕ ================= */
  function renderAll() {
    renderDashboard();
    renderLevels();
    renderAchievements();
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
      var certBtn = e.target.closest('[data-cert="open"]');
      if (certBtn) openCertificate();
    });

    var start = $('startExam');
    if (start) start.addEventListener('click', startExam);
    var vc = $('viewCert');
    if (vc) vc.addEventListener('click', openCertificate);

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

    document.addEventListener('biolab:lab-progress', function () {
      renderDashboard();
      renderAchievements();
    });
  }

  function init() {
    load();
    renderGlossaryCats();
    renderGlossary();
    renderAll();
    bind();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

