/* БиоЛаб — логика интерфейса: лаборатория, прогресс, тест, факты */
(function () {
  'use strict';
  var E = window.BioEngine, MODELS = window.BIO_MODELS || [];
  var STORAGE_KEY = 'biolab.progress.v1';
  var LETTERS = ['А', 'Б', 'В', 'Г'];

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- состояние и прогресс ---------- */
  var state = { modelId: MODELS.length ? MODELS[0].id : null, selectedId: null, studied: {}, quizBest: 0, labels: true, autoRotate: true };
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
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ parts: state.studied, quizBest: state.quizBest })); } catch (e) {}
  }

  /* ---------- сборка моделей ---------- */
  var builtById = {};
  MODELS.forEach(function (m) {
    try { builtById[m.id] = m.build(); }
    catch (err) { console.error('Ошибка сборки модели ' + m.id, err); builtById[m.id] = { parts: [], animate: function () {} }; }
  });
  function currentModel() {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === state.modelId) return MODELS[i];
    return MODELS[0];
  }
  function learnableParts(model) {
    var sc = builtById[model.id];
    return sc ? sc.parts.filter(function (p) { return p.learnable !== false; }) : [];
  }
  var TOTAL = MODELS.reduce(function (s, m) { return s + learnableParts(m).length; }, 0);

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

  var toastTimer = null;
  function showToast(text) {
    var t = $('toast'); if (!t) return;
    t.textContent = text;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2400);
  }

  /* ---------- обновление прогресса ---------- */
  function updateProgressUI() {
    var done = learnedCount();
    var pct = TOTAL ? Math.round(done / TOTAL * 100) : 0;
    var pc = $('progressCount'), pt = $('progressTotal'), ring = $('progressRing'), pill = $('progressPill');
    if (pc) pc.textContent = done;
    if (pt) pt.textContent = TOTAL;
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

  /* ---------- список структур ---------- */
  function renderChips() {
    var m = currentModel(), parts = learnableParts(m);
    var host = $('partsList');
    $('partsCount').textContent = modelLearnedCount(m) + ' / ' + parts.length;
    host.innerHTML = parts.map(function (p) {
      var key = m.id + ':' + p.id;
      var cls = 'part-chip' + (state.studied[key] ? ' is-studied' : '') + (state.selectedId === p.id ? ' is-active' : '');
      return '<button type="button" class="' + cls + '" data-part="' + p.id + '" style="--c:' + p.color + '">' +
        '<span class="chip-dot"></span>' + esc(p.name) + '<span class="chip-check">✓</span></button>';
    }).join('');
  }

  /* ---------- информационная панель ---------- */
  function emptyPanelHTML() {
    return '<div class="panel-empty">' +
      '<div class="empty-ico">👆</div>' +
      '<h4>Выберите структуру</h4>' +
      '<p>Нажмите на часть 3D-модели или на её подпись — здесь появится описание, функция и интересный факт.</p>' +
      '<ul class="empty-steps">' +
      '<li><span>1</span> Покрутите модель пальцем или мышью</li>' +
      '<li><span>2</span> Нажмите на любой органоид или деталь</li>' +
      '<li><span>3</span> Соберите все ' + TOTAL + ' структур</li>' +
      '</ul></div>';
  }
  function renderInfo(part) {
    var host = $('infoScroll');
    if (!part) { host.innerHTML = emptyPanelHTML(); return; }
    var key = state.modelId + ':' + part.id;
    host.innerHTML =
      '<span class="info-kicker" style="--c:' + part.color + '"><i></i>' + esc(part.tag || 'Структура') + '</span>' +
      '<h4 class="info-title">' + esc(part.name) + '</h4>' +
      '<p class="info-desc">' + esc(part.desc) + '</p>' +
      '<div class="info-block"><div class="info-label">Какую работу выполняет</div><div class="info-text">' + esc(part.func) + '</div></div>' +
      '<div class="fact-box"><span class="fact-ico">💡</span><div><b>Это интересно</b>' + esc(part.fact) + '</div></div>' +
      (state.studied[key] ? '<div class="learned-note">✓ Структура добавлена в изученные</div>' : '');
    host.scrollTop = 0;
  }

  /* ---------- выбор структуры ---------- */
  function onSelect(part) {
    if (part && part.learnable !== false) {
      state.selectedId = part.id;
      var key = state.modelId + ':' + part.id;
      var isNew = !state.studied[key];
      if (isNew) {
        state.studied[key] = true;
        saveProgress();
        updateProgressUI();
        var done = learnedCount();
        if (done === TOTAL) showToast('🏆 Все ' + TOTAL + ' структур изучены! Ты прошёл лабораторию полностью.');
        else showToast('✓ ' + part.name + ' — изучено ' + done + ' из ' + TOTAL);
      }
      renderInfo(part);
    } else {
      state.selectedId = null;
      renderInfo(null);
    }
    renderChips();
    updateProgressUI();
  }

  function selectPartById(id) {
    var renderer = window.__bioRenderer;
    if (!renderer || !renderer.gl) return;
    for (var i = 0; i < renderer.parts.length; i++) {
      if (renderer.parts[i].def.id === id) { renderer.select(i, true); return; }
    }
  }

  /* ---------- переключение модели ---------- */
  function renderModelHeader() {
    var m = currentModel();
    $('modelBadge').textContent = m.badge;
    $('modelName').textContent = m.name;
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
    state.modelId = id; state.selectedId = null;
    var renderer = window.__bioRenderer;
    if (renderer && renderer.gl) {
      renderer.setModel(m, builtById[id].parts);
      renderer.setLabelsVisible(state.labels);
    }
    renderModelHeader();
    syncTabs();
    renderChips();
    renderInfo(null);
    updateProgressUI();
  }

  /* ---------- факты ---------- */
  var FACTS = [
    { emoji: '🧬', color: '#7cf29b', title: 'Два метра в каждой клетке', text: 'Если растянуть всю ДНК одной клетки человека, получится около 2 метров. А суммарно ДНК всех клеток тела протянулась бы примерно в 500 раз дальше расстояния от Земли до Солнца.' },
    { emoji: '⚡', color: '#ff9f5a', title: 'Митохондрии — бывшие бактерии', text: 'По симбиотической теории, митохондрии произошли от древних бактерий, которые поселились внутри предка наших клеток. Поэтому у них есть собственная ДНК и свои рибосомы.' },
    { emoji: '🏎️', color: '#22d3ee', title: 'Импульс быстрее автомобиля', text: 'В миелиновых волокнах нервный импульс летит со скоростью до 120 м/с — это больше 400 км/ч. Сигнал от мозга до пальцев ног доходит примерно за 0,02 секунды.' },
    { emoji: '🦠', color: '#a3e635', title: 'Бактерий в нас — как наших клеток', text: 'В теле взрослого человека около 30–40 триллионов бактериальных клеток — примерно столько же, сколько собственных. Большинство из них живёт в кишечнике и помогает переваривать пищу.' },
    { emoji: '🧫', color: '#c084fc', title: 'Вирус без собственного хозяйства', text: 'У бактериофага нет рибосом и обмена веществ: вне клетки он не размножается. Всё необходимое для производства копий он берёт у бактерии-хозяина.' },
    { emoji: '🧠', color: '#fbbf24', title: 'Аксон длиной больше метра', text: 'Некоторые аксоны тянутся от спинного мозга до мышц стопы. Это самые длинные клетки человека — их длина может превышать метр.' },
    { emoji: '🌿', color: '#4ade80', title: 'Хлоропласты когда-то были бактериями', text: 'Как и митохондрии, хлоропласты произошли от древних бактерий, поселившихся внутри клетки-хозяина. У них есть своя кольцевая ДНК и рибосомы, а передаются они потомству только по материнской линии.' },
    { emoji: '🌸', color: '#f472b6', title: 'Цветок — это изменённый побег', text: 'Чашелистики, лепестки, тычинки и пестик — видоизменённые листья. После двойного оплодотворения завязь становится плодом, а семязачатки — семенами. Поэтому яблоко и помидор — разросшиеся части цветка.' },
    { emoji: '🪴', color: '#fb7185', title: 'Самый большой цветок пахнет падалью', text: 'Раффлезия Арнольда раскрывается почти на метр в диаметре и весит до 10 килограммов. Собственных листьев и стебля у неё нет: она паразитирует на лиане, а мух приманивает запахом гниющего мяса.' }
  ];
  function renderFacts() {
    var host = $('factsGrid');
    host.innerHTML = FACTS.map(function (f, i) {
      return '<article class="fact-card" style="--fc:' + f.color + '">' +
        '<span class="fact-num">' + (i < 9 ? '0' : '') + (i + 1) + '</span>' +
        '<span class="fact-emoji">' + f.emoji + '</span>' +
        '<h3>' + esc(f.title) + '</h3><p>' + esc(f.text) + '</p></article>';
    }).join('');
  }

  /* ---------- тест ---------- */
  var QUESTIONS = [
    {
      q: 'Какой органоид называют «энергостанцией» клетки?',
      options: ['Митохондрия', 'Ядро', 'Аппарат Гольджи', 'Лизосома'], correct: 0,
      explain: 'Митохондрии синтезируют АТФ — универсальный источник энергии клетки. Внутренняя мембрана образует кристы, где идёт клеточное дыхание.'
    },
    {
      q: 'С каким основанием в ДНК всегда спаривается аденин?',
      options: ['С гуанином', 'С тимином', 'С цитозином', 'С урацилом'], correct: 1,
      explain: 'Правило комплементарности: аденин соединяется с тимином (две водородные связи), гуанин — с цитозином (три). Урацил встречается в РНК вместо тимина.'
    },
    {
      q: 'Чего нет у бактериальной клетки в отличие от животной?',
      options: ['Клеточной стенки', 'Рибосом', 'Оформленного ядра', 'Цитоплазмы'], correct: 2,
      explain: 'Бактерии — прокариоты: их кольцевая ДНК лежит прямо в цитоплазме, в области нуклеоида, и не окружена ядерной мембраной.'
    },
    {
      q: 'Какую функцию выполняет миелиновая оболочка?',
      options: ['Синтезирует белки', 'Ускоряет проведение нервного импульса', 'Хранит ДНК', 'Переваривает старые органоиды'], correct: 1,
      explain: 'Миелин — жировой изолятор. Импульс «перепрыгивает» между перехватами Ранвье (сальтаторное проведение), поэтому летит в разы быстрее.'
    },
    {
      q: 'Что находится внутри головки бактериофага?',
      options: ['Рибосомы', 'Митохондрии', 'Генетический материал (ДНК)', 'Хлорофилл'], correct: 2,
      explain: 'В капсиде упакована ДНК. Фаг впрыскивает её в бактерию, а головка остаётся снаружи. Своих рибосом и органоидов у вируса нет.'
    },
    {
      q: 'Где собираются рибосомы?',
      options: ['В лизосоме', 'В ядрышке', 'В аппарате Гольджи', 'В митохондрии'], correct: 1,
      explain: 'Ядрышко — плотное тельце внутри ядра, где синтезируются рибосомные РНК и собираются субъединицы рибосом.'
    },
    {
      q: 'Аппарат Гольджи отвечает за…',
      options: ['Упаковку и сортировку белков', 'Расщепление жиров', 'Синтез АТФ', 'Хранение наследственной информации'], correct: 0,
      explain: 'Гольджи дорабатывает белки и липиды, упаковывает их в пузырьки и отправляет к нужным участкам клетки или наружу.'
    }
  ];
  var quiz = { i: 0, score: 0, answered: false, picked: -1, done: false };

  function bestLabel() {
    if (!state.quizBest) return 'Лучший результат: пока нет';
    return 'Лучший результат: ' + state.quizBest + ' из ' + QUESTIONS.length;
  }
  function renderQuiz() {
    var host = $('quizCard');
    if (quiz.done) {
      var total = QUESTIONS.length, pct = Math.round(quiz.score / total * 100);
      var title, text;
      if (quiz.score === total) { title = 'Биолог-легенда! 🧬'; text = 'Идеальный результат — все вопросы закрыты. Попробуй пройти тест ещё раз без подглядываний или помоги другу разобраться в 3D-лаборатории.'; }
      else if (quiz.score >= 5) { title = 'Отличный результат! 🔬'; text = 'Ты уверенно разбираешься в теме. Загляни в 3D-лабораторию, чтобы закрыть оставшиеся пробелы.'; }
      else if (quiz.score >= 3) { title = 'Крепкая база 👍'; text = 'Основное ты усвоил. Пройдись по моделям ещё раз — и следующий результат будет выше.'; }
      else { title = 'Начало положено 🌱'; text = 'Не беда! Открой 3D-лабораторию, изучи структуры и возвращайся за реваншем.'; }
      host.innerHTML =
        '<div class="quiz-result">' +
        '<div class="score-ring" style="--score:' + pct + '"><div class="score-num">' + quiz.score + '/' + total + '<small>правильных</small></div></div>' +
        '<h3>' + title + '</h3><p>' + esc(text) + '</p>' +
        '<div class="result-actions">' +
        '<button type="button" class="btn btn-primary btn-small" id="quizRetry">Пройти ещё раз</button>' +
        '<a class="btn btn-ghost btn-small" href="#lab">В 3D-лабораторию</a>' +
        '</div>' +
        '<div class="quiz-top" style="justify-content:center;margin:18px 0 0"><span class="quiz-best">' + esc(bestLabel()) + '</span></div>' +
        '</div>';
      return;
    }
    var q = QUESTIONS[quiz.i], totalQ = QUESTIONS.length;
    var barPct = (quiz.i + (quiz.answered ? 1 : 0)) / totalQ * 100;
    var opts = q.options.map(function (opt, idx) {
      var cls = 'quiz-opt';
      if (quiz.answered) {
        if (idx === q.correct) cls += ' is-correct';
        else if (idx === quiz.picked) cls += ' is-wrong';
        else cls += ' is-dim';
      }
      return '<button type="button" class="' + cls + '" data-index="' + idx + '"' + (quiz.answered ? ' disabled' : '') + '>' +
        '<span class="opt-key">' + LETTERS[idx] + '</span><span>' + esc(opt) + '</span></button>';
    }).join('');
    var ok = quiz.answered && quiz.picked === q.correct;
    host.innerHTML =
      '<div class="quiz-top"><span class="quiz-step">Вопрос ' + (quiz.i + 1) + ' из ' + totalQ + '</span><span class="quiz-best">' + esc(bestLabel()) + '</span></div>' +
      '<div class="quiz-bar"><i style="width:' + barPct + '%"></i></div>' +
      '<h3 class="quiz-q">' + esc(q.q) + '</h3>' +
      '<div class="quiz-options">' + opts + '</div>' +
      (quiz.answered ?
        '<div class="quiz-explain ' + (ok ? 'is-ok' : 'is-bad') + '"><div><b>' + (ok ? 'Верно!' : 'Не совсем. Правильный ответ: ' + esc(q.options[q.correct])) + '</b>' + esc(q.explain) + '</div></div>' +
        '<div class="quiz-actions"><button type="button" class="btn btn-primary btn-small" id="quizNext">' + (quiz.i === totalQ - 1 ? 'Показать результат' : 'Следующий вопрос →') + '</button></div>'
        : '');
  }
  function quizChoose(idx) {
    if (quiz.answered || quiz.done) return;
    var q = QUESTIONS[quiz.i];
    if (idx < 0 || idx >= q.options.length) return;
    quiz.picked = idx; quiz.answered = true;
    if (idx === q.correct) quiz.score++;
    renderQuiz();
  }
  function quizNext() {
    if (!quiz.answered || quiz.done) return;
    if (quiz.i < QUESTIONS.length - 1) { quiz.i++; quiz.answered = false; quiz.picked = -1; renderQuiz(); }
    else {
      quiz.done = true;
      if (quiz.score > state.quizBest) { state.quizBest = quiz.score; saveProgress(); }
      renderQuiz();
    }
  }
  function quizReset() { quiz = { i: 0, score: 0, answered: false, picked: -1, done: false }; renderQuiz(); }

  /* ---------- запуск ---------- */
  function init() {
    loadProgress();
    renderTabs();
    renderFacts();
    renderQuiz();

    var sm = $('statModels'), ss = $('statStructures');
    if (sm) sm.textContent = MODELS.length;
    if (ss) ss.textContent = TOTAL;

    var hint = $('stageHint');
    if (hint && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      hint.textContent = 'Крути пальцем · щипок — масштаб';
    }

    var glError = $('glError');
    var renderer = null;
    try {
      if (E && E.Renderer) {
        renderer = new E.Renderer($('bioCanvas'), {
          labelsEl: $('labels'),
          onSelect: onSelect,
          onError: function (msg) { if (glError) glError.hidden = false; }
        });
      }
    } catch (err) {
      console.error(err); renderer = null;
      if (glError) glError.hidden = false;
    }
    window.__bioRenderer = renderer || null;

    if (renderer && renderer.gl) {
      renderer.setModel(currentModel(), builtById[state.modelId].parts);
      renderer.setLabelsVisible(true);
      renderer.setAutoRotate(true);
    } else if (glError) {
      glError.hidden = false;
    }

    /* кнопки управления сценой */
    $('btnLabels').addEventListener('click', function () {
      state.labels = !state.labels;
      this.classList.toggle('is-on', state.labels);
      this.setAttribute('aria-pressed', state.labels ? 'true' : 'false');
      if (renderer && renderer.gl) renderer.setLabelsVisible(state.labels);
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
        if (!req) { showToast('Полноэкранный режим не поддерживается браузером.'); return; }
        try {
          var p = req.call(stageCard);
          if (p && p.catch) p.catch(function () { showToast('Не удалось открыть модель на весь экран.'); });
        } catch (err) {
          showToast('Не удалось открыть модель на весь экран.');
        }
      });
      document.addEventListener('fullscreenchange', syncFullscreen);
      document.addEventListener('webkitfullscreenchange', syncFullscreen);
    }

    var range = $('explodeRange');
    function onExplodeInput() {
      var v = Number(range.value) || 0;
      range.style.setProperty('--fill', v + '%');
      $('explodeVal').textContent = v + '%';
      if (renderer && renderer.gl) renderer.setExplode(v / 100);
    }
    range.addEventListener('input', onExplodeInput);
    onExplodeInput();

    /* клики по чипсам структур */
    $('partsList').addEventListener('click', function (e) {
      var b = e.target.closest('.part-chip');
      if (b) selectPartById(b.getAttribute('data-part'));
    });

    /* тест: делегирование */
    $('quizCard').addEventListener('click', function (e) {
      var opt = e.target.closest('.quiz-opt');
      if (opt && !opt.disabled) { quizChoose(Number(opt.getAttribute('data-index'))); return; }
      if (e.target.closest('#quizNext')) { quizNext(); return; }
      if (e.target.closest('#quizRetry')) { quizReset(); return; }
    });

    renderModelHeader();
    syncTabs();
    renderChips();
    renderInfo(null);
    updateProgressUI();

    /* появление блоков при скролле */
    if ('IntersectionObserver' in window && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var els = document.querySelectorAll('.section-head, .quiz-card, .fact-card, .footer-inner');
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
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
