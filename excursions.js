/* БиоЛаб — волна 13: разделы-экскурсии «Генетика», «Экология», «Эволюция» (пп. 204–206).
   Аналог раздела «Человек»: текстовая экскурсия + ссылки на уроки, термины, модели и тесты. */
(function () {
  'use strict';

  var SECTIONS = [
    {
      id: 'genetics', name: 'Генетика', accent: '#c084fc', ico: 'dna',
      lead: 'Генетика изучает, как признаки передаются от родителей к потомкам. Её язык — ДНК, гены и хромосомы.',
      intro: [
        'Вся инструкция по сборке организма записана в ДНК — молекуле из четырёх «букв». Участок ДНК, кодирующий белок, называют геном; у человека их около 20 тысяч, упакованных в 46 хромосом.',
        'Правила, по которым признаки переходят через поколения, открыл Грегор Мендель на горохе: доминантные аллели видны у гибридов, рецессивные прячутся до следующего поколения, а при скрещивании гибридов получается расщепление 3:1.',
        'Сегодня генетика умеет читать геномы целиком и редактировать ДНК (CRISPR). Это наука о том, почему ты похож на родителей — и почему всё-таки не копия.'
      ],
      model: { id: 'dna', label: 'Открыть модель ДНК' },
      lessons: ['l2-1', 'l2-2', 'l2-3', 'l5-1', 'l5-2'],
      terms: ['ДНК', 'ген', 'хромосома', 'аллель', 'мейоз', 'геном', 'CRISPR', 'мутация'],
      testLevel: 'l5',
      fact: 'Если растянуть всю ДНК одной клетки человека, получится около 2 метров.'
    },
    {
      id: 'ecology', name: 'Экология', accent: '#4ade80', ico: 'leaf',
      lead: 'Экология изучает, как организмы живут вместе и обмениваются веществами с неживой природой.',
      intro: [
        'Каждый организм — звено в передаче энергии. Растения ловят солнечный свет и строят из него сахар (производители), травоядные едят растения (потребители), хищники едят травоядных, а бактерии и грибы возвращают вещества обратно в круговорот (редуценты).',
        'Последовательность «трава → заяц → лиса» — цепь питания. В реальности цепи переплетаются в пищевую сеть: у каждой мыши несколько врагов, у каждого хищника несколько добыч. Убери одно звено — и сеть перестроится, а иногда и обрушится.',
        'Экосистема — это сообщество вместе со своей неживой средой: пруд, лес, тундра. Вещества в ней ходят по кругу годами, а энергия проходит один раз — от солнца через всех и в тепло.'
      ],
      model: { id: 'plant', label: 'Открыть растительную клетку' },
      lessons: ['l1-3', 'l4-1', 'l5-3'],
      terms: ['экология', 'экосистема', 'цепь питания', 'пищевая сеть', 'редуценты', 'круговорот веществ', 'сукцессия', 'симбиоз'],
      testLevel: 'l4',
      fact: 'В горсти здоровой почвы живых организмов больше, чем людей на Земле.'
    },
    {
      id: 'evolution', name: 'Эволюция', accent: '#fb7185', ico: 'paw',
      lead: 'Эволюция объясняет, почему живой мир такой разнообразный — и почему он продолжает меняться.',
      intro: [
        'Механизм прост: в популяции всегда есть изменчивость, признаки наследуются, а ресурсов не хватает на всех. Особи с полезными в данных условиях признаками чаще выживают и оставляют потомство — так признаки закрепляются. Это естественный отбор, описанный Дарвином.',
        'Доказательства собраны из разных наук: ископаемые переходные формы (киты с ногами), гомологичные органы (рука, крыло и ласта из одних костей), сходство зародышей и общий генетический код всех живых существ.',
        'Отбор можно наблюдать в реальном времени: устойчивость бактерий к антибиотикам — эволюция, которая происходит за считанные годы прямо в больницах.'
      ],
      model: { id: 'bacteria', label: 'Открыть модель бактерии' },
      lessons: ['l5-3', 'l5-4', 'l5-5', 'l3-3'],
      terms: ['эволюция', 'естественный отбор', 'приспособленность', 'вид', 'гомологичные органы', 'популяция', 'изменчивость'],
      testLevel: 'l5',
      fact: 'Геном человека и шимпанзе совпадает примерно на 98%.'
    }
  ];

  /* ---------- рендер ---------- */
  function el(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  var LESSON_TITLES = {
    'l1-3': 'Растительная клетка', 'l2-1': 'ДНК: инструкция жизни', 'l2-2': 'Гены и хромосомы',
    'l2-3': 'От гена к белку', 'l3-3': 'Иммунитет, вакцины и антибиотики', 'l4-1': 'Цветок',
    'l5-1': 'Законы Менделя', 'l5-2': 'Мутации и наследственность', 'l5-3': 'Эволюция и естественный отбор',
    'l5-4': 'Естественный отбор: механизм', 'l5-5': 'Происхождение человека'
  };

  function renderSection(s) {
    var html = '<div class="exc-head" style="--fc:' + s.accent + '">' +
      '<h3>' + esc(s.name) + '</h3>' +
      '<p class="exc-lead">' + esc(s.lead) + '</p></div>' +
      '<div class="exc-intro">' + s.intro.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
      (s.fact ? '<div class="exc-fact"><b>Интересно</b><span>' + esc(s.fact) + '</span></div>' : '') + '</div>' +
      '<div class="exc-actions">' +
      '<button type="button" class="btn btn-primary btn-small" data-exc-model="' + esc(s.model.id) + '">3D: ' + esc(s.model.label) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-small" data-exc-test="' + esc(s.testLevel) + '">Тест темы</button>' +
      '</div>' +
      '<div class="exc-block"><b>Уроки курса</b><div class="exc-chips">' +
      s.lessons.map(function (l) {
        return '<button type="button" class="g-chip g-chip-ls" data-exc-lesson="' + esc(l) + '">' + esc(LESSON_TITLES[l] || l) + '</button>';
      }).join('') + '</div></div>' +
      '<div class="exc-block"><b>Термины словаря</b><div class="exc-chips">' +
      s.terms.map(function (t) {
        return '<button type="button" class="g-chip" data-exc-term="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('') + '</div></div>';
    return '<div class="exc-panel" data-exc="' + esc(s.id) + '">' + html + '</div>';
  }

  var state = { current: 'genetics' };

  function render() {
    var host = el('excursionsBody');
    if (!host) return;
    var s = SECTIONS.filter(function (x) { return x.id === state.current; })[0] || SECTIONS[0];
    host.innerHTML = renderSection(s);
    Array.prototype.forEach.call(host.querySelectorAll('[data-exc-lesson]'), function (btn) {
      btn.addEventListener('click', function () {
        if (window.__bioOpenLesson) window.__bioOpenLesson(btn.getAttribute('data-exc-lesson'));
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-exc-term]'), function (btn) {
      btn.addEventListener('click', function () {
        var t = btn.getAttribute('data-exc-term');
        document.querySelector('#glossary').scrollIntoView({ behavior: 'smooth' });
        if (window.__bioFocusGlossary) window.__bioFocusGlossary(t);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-exc-model]'), function (btn) {
      btn.addEventListener('click', function () {
        if (window.__bioSetModel) window.__bioSetModel(btn.getAttribute('data-exc-model'));
        var lab = document.querySelector('#lab');
        if (lab) lab.scrollIntoView({ behavior: 'smooth' });
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-exc-test]'), function (btn) {
      btn.addEventListener('click', function () {
        if (window.__bioOpenLevel) window.__bioOpenLevel(btn.getAttribute('data-exc-test'));
        else document.querySelector('#course').scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  function init() {
    var host = el('excursionsBody');
    if (!host) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-xtab]'), function (tab) {
      tab.addEventListener('click', function () {
        state.current = tab.getAttribute('data-xtab');
        Array.prototype.forEach.call(document.querySelectorAll('[data-xtab]'), function (t) { t.classList.toggle('is-on', t === tab); });
        render();
      });
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
