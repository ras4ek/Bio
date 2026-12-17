/* БиоЛаб — раздел «Животные»: группы, рекорды, каталог видов (волна 8) */
(function () {
  'use strict';

  /* ---------- иконки (инлайн SVG с градиентами) ----------
     п.184: детерминированные id градиентов + общий скрытый SVG с defs
     (см. human.js) — без дубликатов id в DOM. */
  var GRADS = {};
  function svg(paths, c1, c2, size) {
    var id = 'ag-' + c1.slice(1) + '-' + c2.slice(1);
    GRADS[id] = [c1, c2];
    return '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      paths.replace(/\{g\}/g, 'url(#' + id + ')') + '</svg>';
  }
  /* вставить общий скрытый SVG со всеми градиентами иконок */
  function mountGrads() {
    if (!document.body || !Object.keys(GRADS).length) return;
    var svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.setAttribute('width', '0');
    svgEl.setAttribute('height', '0');
    svgEl.setAttribute('aria-hidden', 'true');
    svgEl.style.position = 'absolute';
    var defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    Object.keys(GRADS).forEach(function (id) {
      var g = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
      g.setAttribute('id', id);
      g.setAttribute('x1', '0'); g.setAttribute('y1', '0'); g.setAttribute('x2', '1'); g.setAttribute('y2', '1');
      var s1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
      s1.setAttribute('offset', '0'); s1.setAttribute('stop-color', GRADS[id][0]);
      var s2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
      s2.setAttribute('offset', '1'); s2.setAttribute('stop-color', GRADS[id][1]);
      g.appendChild(s1); g.appendChild(s2);
      defs.appendChild(g);
    });
    svgEl.appendChild(defs);
    document.body.appendChild(svgEl);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountGrads);
  else mountGrads();
  var ICONS = {
    paw: svg('<circle cx="8" cy="8" r="2.1" fill="{g}"/><circle cx="16" cy="8" r="2.1" fill="{g}"/><circle cx="5" cy="13" r="1.8" fill="{g}"/><circle cx="19" cy="13" r="1.8" fill="{g}"/><path d="M12 11.5c2.5 0 4.5 2 4.5 4.2 0 1.6-1.2 2.8-2.8 2.8-0.7 0-1.2-.2-1.7-.2s-1 .2-1.7.2c-1.6 0-2.8-1.2-2.8-2.8 0-2.2 2-4.2 4.5-4.2z" fill="{g}"/>', '#f59e0b', '#ef4444'),
    bird: svg('<path d="M20.5 6.5c-.6.3-1.2.5-1.9.6A3.3 3.3 0 0 0 20 5.2c-.6.4-1.4.7-2.1.8a3.3 3.3 0 0 0-5.7 3C9.3 8.8 6.7 7.4 5 5.3c-.9 1.6-.5 3.6 1 4.7-.5 0-1-.2-1.5-.4 0 1.6 1.1 3 2.7 3.3-.5.2-1 .2-1.5.1.4 1.4 1.7 2.3 3.2 2.3A6.7 6.7 0 0 1 4 16.7c1.5 1 3.2 1.5 5 1.5 6.1 0 9.4-5 9.4-9.4v-.4c.7-.5 1.2-1.1 1.6-1.9z" fill="{g}"/>', '#38bdf8', '#0ea5e9'),
    fish: svg('<path d="M2.5 12s3.5-5.5 9.5-5.5S21.5 12 21.5 12s-3.5 5.5-9.5 5.5S2.5 12 2.5 12z" stroke="{g}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="16.5" cy="11" r="1.1" fill="{g}"/><path d="M2.5 12l4-2.5M2.5 12l4 2.5" stroke="{g}" stroke-width="1.6" stroke-linecap="round"/>', '#22d3ee', '#0ea5e9'),
    bug: svg('<circle cx="12" cy="9" r="4" stroke="{g}" stroke-width="1.8"/><path d="M9 6.5L7.5 4.5M15 6.5l1.5-2M12 13v7M8 11l-4-1.5M8 14l-3.5 2M16 11l4-1.5M16 14l3.5 2" stroke="{g}" stroke-width="1.6" stroke-linecap="round"/><path d="M9.5 9.5h5" stroke="{g}" stroke-width="1.4" stroke-linecap="round"/>', '#a3e635', '#22c55e'),
    frog: svg('<circle cx="7.5" cy="7" r="3.2" stroke="{g}" stroke-width="1.7"/><circle cx="16.5" cy="7" r="3.2" stroke="{g}" stroke-width="1.7"/><circle cx="7.5" cy="7" r="1.1" fill="{g}"/><circle cx="16.5" cy="7" r="1.1" fill="{g}"/><path d="M6 13c1.5 1.5 3.6 2.5 6 2.5s4.5-1 6-2.5c-1-3-3.3-5-6-5s-5 2-6 5z" stroke="{g}" stroke-width="1.8" stroke-linejoin="round"/>', '#4ade80', '#16a34a'),
    snake: svg('<path d="M3 16c2-4 5-4 7-2s4 2 6-2 3-4 5-3" stroke="{g}" stroke-width="2.2" stroke-linecap="round"/><circle cx="20.2" cy="9.5" r="1.1" fill="{g}"/><path d="M3 16c1 2 3 3 5 2" stroke="{g}" stroke-width="1.8" stroke-linecap="round"/>', '#fbbf24', '#f97316')
  };

  /* ---------- данные: группы животных ---------- */
  var GROUPS = [
    { name: 'Млекопитающие', ico: 'paw', sys: 'Тёлокровные',
      desc: 'Животные, которые выкармливают детёнышей молоком. Внутреннее тепло позволяет жить где угодно — от Арктики до пустыни.',
      funcs: ['Вскармливают детёнышей молоком', 'Держат постоянную температуру тела', 'Рожают живых детёнышей (почти все)'],
      fact: 'Синий кит — самое большое животное в истории Земли: до 30 метров и 150 тонн. Его сердце размером с машину.',
      list: ['Кит', 'Летучая мышь', 'Дельфин', 'Слон'] },
    { name: 'Птицы', ico: 'bird', sys: 'Тёлокровные',
      desc: 'Потомки динозавров с перьями вместо чешуи. Полые кости и мощное сердце делают полёт возможным.',
      funcs: ['Откладывают яйца с твёрдой скорлупой', 'Имеют перья — уникальны среди животных', 'Дышат эффективнее всех — мешки лёгких'],
      fact: 'Колибри машет крыльями до 80 раз в секунду и умеет летать назад. А странствующий альбатрос парит часами, почти не махая крыльями.',
      list: ['Колибри', 'Сокол', 'Пингвин', 'Альбатрос'] },
    { name: 'Рыбы', ico: 'fish', sys: 'Холоднокровные',
      desc: 'Хордовые, живущие в воде: дышат жабрами и плавают с помощью плавников. Самая древняя группа позвоночных.',
      funcs: ['Дышат жабрами — берут кислород из воды', 'Плывут плавниками и хвостом', 'Чувствуют воду боковой линией'],
      fact: 'Рыбы-камбала рождаются симметричными, но с возрастом один глаз переплывает на другую сторону — так они лежат на дне.',
      list: ['Акула', 'Камбала', 'Мурена', 'Скат'] },
    { name: 'Насекомые', ico: 'bug', sys: 'Холоднокровные',
      desc: 'Шесть ног и три части тела. Их больше, чем всех остальных животных вместе — и они пережили пять массовых вымираний.',
      funcs: ['Шесть ног и хитиновый скелет снаружи', 'Развиваются с превращением: гусеница → бабочка', 'Чувствуют мир усиками'],
      fact: 'Жук-щелкун стреляет собой, чтобы перевернуться: щелчок выбрасывает его на 30 сантиметров вверх — в сотни раз больше его роста.',
      list: ['Муравей', 'Бабочка', 'Божья коровка', 'Стрекоза'] },
    { name: 'Земноводные', ico: 'frog', sys: 'Холоднокровные',
      desc: 'Двойная жизнь: икра в воде, взрослая жизнь на суше. Кожа дышит — через неё земноводные получают до половины кислорода.',
      funcs: ['Живут в воде и на суше', 'Дышат лёгкими и кожей', 'Растут с превращением: головастик → лягушка'],
      fact: 'Кожа листолаза выделяет яд, которым индейцы смачивали наконечники стрел. Одна лягушка — до десятка наконечников.',
      list: ['Лягушка', 'Жаба', 'Тритон', 'Аксолотль'] },
    { name: 'Пресмыкающиеся', ico: 'snake', sys: 'Холоднокровные',
      desc: 'Первые наземные позвоночные: сухая чешуйчатая кожа и яйца в оболочке освободили их от воды.',
      funcs: ['Ползают на брюхе или ходят на лапах', 'Откладывают яйца в плотной оболочке', 'Холоднокровны — греваются на солнце'],
      fact: 'Сердце крокодила — четырёхкамерное, как у птиц. А живут крокодилы до 70 лет — дольше многих млекопитающих.',
      list: ['Крокодил', 'Черепаха', 'Ящерица', 'Хамелеон'] }
  ];

  /* ---------- рекорды животного мира ---------- */
  var RECORDS = [
    { title: 'Самое быстрое животное', value: 'Сокол-сапсан', text: 'В пикировании разгоняется до 389 км/ч — быстрее гоночного болида. По горизонтали самое быстрое — гепард, 112 км/ч.' },
    { title: 'Самое громкое', value: 'Кашалот', text: 'Щелчки кашалота достигают 230 децибел — громче взлетающей ракеты. Ими он оглушает кальмаров в темноте глубин.' },
    { title: 'Самый долгожитель', value: 'Гренландский кит', text: 'Живёт больше 200 лет. У некоторых в теле находят наконечники гарпунов XIX века — и они пережили охоту.' },
    { title: 'Самое смертоносное', value: 'Комар', text: 'Не тигр и не акула: комары переносят малярию — около миллиона смертей в год. Акулы — примерно десять.' },
    { title: 'Самый большой полёт', value: 'Странствующий альбатрос', text: 'Облетает Южный океан — за год до 120 000 километров. Практически не касаясь суши.' },
    { title: 'Самое мощное электричество', value: 'Электрический угорь', text: 'Выдаёт разряд до 860 вольт — этого хватает, чтобы оглушить лошадь. Своим телом он как батарейка из тысяч ячеек.' },
    { title: 'Самое удивительное сердце', value: 'Крокодил', text: 'У крокодила четырёхкамерное сердце, как у птиц и млекопитающих, — редкость среди рептилий. А спит он с открытой пастью.' },
    { title: 'Самое долгое сердце', value: 'Гренландская акула', text: 'Живёт до 400 лет — самое долгоживущее позвоночное. И растёт не больше сантиметра в год.' }
  ];

  /* ================= ВОЛНА 8: КАТАЛОГ ВИДОВ ================= */

  /* зоны карты ареала (п.136): код → подпись */
  var REGIONS = {
    eu: 'Евразия', af: 'Африка', na: 'Северная Америка',
    sa: 'Южная Америка', au: 'Австралия', oc: 'Мировой океан'
  };

  /* упрощённая SVG-карта мира: силуэты континентов — схематично */
  function regionMap(active) {
    var zones = [
      { r: 'na', d: 'M12 22 L30 12 L52 16 L58 26 L50 34 L54 42 L44 40 L36 46 L28 38 L16 34 Z' },
      { r: 'sa', d: 'M46 62 L60 58 L68 66 L64 82 L56 98 L50 84 L44 70 Z' },
      { r: 'eu', d: 'M66 14 L84 8 L112 10 L136 14 L152 24 L148 34 L134 32 L122 40 L108 36 L96 42 L84 36 L72 30 L64 22 Z' },
      { r: 'af', d: 'M78 50 L98 48 L106 56 L102 68 L94 84 L86 92 L80 78 L74 62 Z' },
      { r: 'au', d: 'M146 72 L164 68 L178 76 L172 88 L156 90 L146 82 Z' }
    ];
    var body = zones.map(function (z) {
      return '<path class="rmap-zone' + (z.r === active ? ' is-on' : '') + '" data-region="' + z.r + '" d="' + z.d + '"/>';
    }).join('');
    /* зона «Мировой океан» — подсветка всей воды вокруг континентов */
    var ocean = active === 'oc' ? '<rect class="rmap-ocean is-on" x="0" y="0" width="192" height="108" rx="8"/>' : '';
    return '<svg class="rmap" viewBox="0 0 192 108" role="img" aria-label="Карта ареала: ' + esc(REGIONS[active] || '') + '">' +
      '<rect class="rmap-water" x="0" y="0" width="192" height="108" rx="8"/>' + ocean + body + '</svg>';
  }

  /* ---------- силуэты (п.142): простые узнаваемые контуры, один цвет ---------- */
  var SIL_VIEW = '0 0 120 70';
  var SILS = {
  whale: '<path d="M6 36 C8 28 20 22 38 22 C58 22 76 27 88 33 L96 30 C94 34 92 37 90 39 L110 24 C108 32 104 37 100 39 C104 41 108 46 110 52 L92 42 C84 47 64 50 44 49 C24 48 10 43 6 36 Z"/>',
  falcon: '<circle cx="30" cy="14" r="8"/>' +
    '<path d="M23 12 L12 15 L24 19 Z"/>' +
    '<path d="M28 20 C36 20 44 26 47 34 C49 40 49 47 47 53 L58 62 L42 60 C38 52 32 48 26 46 C19 43 17 36 20 31 C21 24 23 20 28 20 Z"/>' +
    '<path d="M30 26 C38 28 43 34 44 42" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".5"/>' +
    '<path d="M34 44 L30 54 M40 45 L38 55" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
  cheetah: '<circle cx="13" cy="29" r="5.4"/>' +
    '<path d="M14 30 C18 25 26 23 34 24 L56 26 C62 27 66 30 68 33 L82 44 L74 52 L64 42 L56 42 L62 54 L54 56 L48 44 L36 42 L26 52 L18 50 L24 40 C16 40 12 36 14 30 Z"/>' +
    '<path d="M68 33 C80 30 90 22 92 12" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>' +
    '<path d="M10 27 L7 22 L13 24 Z"/>',
  elephant: '<path d="M34 22 C46 12 68 12 80 20 L94 18 L100 28 C106 32 108 40 105 48 L96 48 L94 39 C90 42 84 43 78 43 L75 58 L66 58 L64 45 L52 45 L50 58 L41 58 L39 42 C33 40 30 31 34 22 Z" />' +
    '<path d="M32 28 C29 38 34 47 29 56" fill="none" stroke="currentColor" stroke-width="4.6" stroke-linecap="round"/>',
  octopus: '<path d="M58 12 C76 12 90 25 90 37 C90 43 84 46 76 46 C62 49 46 49 38 44 C32 40 32 26 42 17 C47 13 52 12 58 12 Z"/>' +
    '<path d="M40 45 C34 52 26 52 22 58 M50 48 C48 56 40 58 38 64 M62 49 C62 58 56 60 56 66 M74 48 C76 56 84 56 86 63 M85 43 C92 50 100 48 102 55" fill="none" stroke="currentColor" stroke-width="4.6" stroke-linecap="round"/>',
  dragonfly: '<ellipse cx="42" cy="26" rx="23" ry="6.5" transform="rotate(-14 42 26)"/><ellipse cx="44" cy="42" rx="23" ry="6.5" transform="rotate(14 44 42)"/>' +
    '<path d="M16 35 L66 32 L72 28 L100 30 L101 34 L72 36 L66 37 Z"/><circle cx="104" cy="32" r="4.4"/>',
  mosquito: '<ellipse cx="58" cy="34" rx="9" ry="5"/><ellipse cx="62" cy="28" rx="5" ry="6" transform="rotate(24 62 28)"/>' +
    '<path d="M50 33 L26 28" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>' +
    '<path d="M56 39 L38 52 M58 40 L48 56 M62 39 L60 56 M66 38 L74 52" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/>' +
    '<ellipse cx="76" cy="34" rx="11" ry="4" transform="rotate(-8 76 34)" opacity=".55"/>',
  crocodile: '<path d="M6 34 L30 30 C42 25 58 25 70 29 C80 28 88 31 94 35 C102 37 110 34 116 27 C114 36 106 41 96 41 L88 41 L20 42 C11 42 6 38 6 34 Z" />' +
    '<path d="M84 41 L86 52 M70 41 L71 52 M30 42 L28 52" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
    '<path d="M40 30 L41 25 M50 29 L51 24 M60 29 L62 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none" opacity=".5"/>',
  chameleon: '<path d="M30 38 C30 28 42 22 54 24 L70 28 C78 30 82 34 80 39 C76 44 62 46 50 46 C38 46 30 44 30 38 Z" />' +
    '<path d="M32 34 L18 30 L20 36 L30 40 Z"/><circle cx="27" cy="33" r="4.6"/>' +
    '<path d="M78 37 C90 37 96 44 91 50 C87 54 79 52 80 46 C81 43 85 43 86 46" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>' +
    '<path d="M44 46 L42 58 M60 46 L60 58 M8 52 L96 62" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
  shark: '<path d="M6 38 L28 32 C46 25 66 25 82 30 L98 22 C96 30 94 36 90 38 C94 40 97 44 98 49 L84 40 C64 50 34 48 14 43 Z"/>' +
    '<path d="M50 26 L58 11 L68 26 Z"/>',
  hummingbird: '<path d="M60 30 C68 25 78 26 81 32 C79 40 70 45 60 41 C53 38 52 33 57 30 Z" />' +
    '<path d="M80 31 L110 26 L80 37 Z"/><path d="M63 31 C56 18 43 13 32 17 C43 24 52 30 61 33 Z"/>' +
    '<path d="M58 41 L44 54 L64 45 Z"/>',
  tiger: '<path d="M18 30 C24 24 34 22 44 24 L66 24 C76 24 84 28 88 34 L88 44 L78 44 L76 52 L70 52 L70 44 L54 44 L52 52 L46 52 L46 44 L34 44 L32 52 L26 52 L26 42 C20 40 16 35 18 30 Z"/>' +
    '<path d="M16 27 L14 19 L23 24 Z"/>' +
    '<path d="M88 34 C98 34 102 42 96 48 C93 51 88 50 87 46" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>' +
    '<path d="M48 25 L47 33 M56 25 L55 33 M64 25 L63 33" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none" opacity=".45"/>',
  seal: '<circle cx="22" cy="24" r="8.5"/>' +
    '<path d="M26 28 C36 24 50 25 62 29 C74 33 84 37 93 40 L108 36 L98 45 C84 53 56 57 36 53 C24 51 14 47 14 41 C14 35 19 30 26 28 Z"/>' +
    '<path d="M98 44 L110 50 L98 50 Z"/>' +
    '<path d="M30 46 L24 54 L36 50 Z"/>',
  turtle: '<path d="M42 26 C54 17 76 17 88 27 L93 36 L37 36 Z" /><path d="M37 30 L24 27 C19 28 19 34 24 36 L37 36 Z"/>' +
    '<path d="M46 36 L44 48 M76 36 L78 48" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>' +
    '<path d="M26 34 L26 40" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" fill="none"/>',
  sailfish: '<path d="M4 36 L28 33" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
    '<path d="M28 34 C44 28 62 28 76 33 L92 39 L76 45 C58 50 40 48 28 42 C24 39 24 37 28 34 Z"/>' +
    '<path d="M40 30 C48 14 68 10 82 16 C70 20 56 24 46 31 Z"/>' +
    '<path d="M52 46 L46 58 M68 46 L70 58" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>',
  sloth: '<path d="M10 14 L110 16" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
    '<path d="M50 16 C50 32 54 42 62 42 C70 42 74 32 74 16 Z"/>' +
    '<circle cx="46" cy="36" r="6"/>' +
    '<path d="M52 17 L50 14 M72 17 L74 14" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>',
  kangaroo: '<ellipse cx="44" cy="9" rx="2.8" ry="6.5" transform="rotate(-18 44 9)"/><ellipse cx="51" cy="9" rx="2.8" ry="6.5" transform="rotate(16 51 9)"/>' +
    '<circle cx="44" cy="19" r="7.4"/>' +
    '<path d="M38 17 L26 21 L38 23 Z"/>' +
    '<path d="M40 26 C36 31 36 37 41 40 C47 43 53 42 57 40 L84 35 C88 35 88 39 84 41 C74 45 64 47 56 47 C46 47 38 43 34 37 C31 32 33 28 40 26 Z"/>' +
    '<path d="M57 40 C69 40 77 46 81 56" fill="none" stroke="currentColor" stroke-width="5.6" stroke-linecap="round"/>' +
    '<path d="M42 32 L36 40" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>' +
    '<path d="M50 46 L38 52" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" fill="none"/>',
  eagle: '<path d="M10 22 C28 22 46 28 56 34 C57 30 62 28 66 30 L63 33 C66 33 69 34 71 36 C83 30 97 25 110 24 C96 31 82 38 70 42 L72 48 L60 46 L48 48 L50 42 C38 38 24 30 10 22 Z"/>'

  };
  function silhouette(key, cls) {
    return '<svg class="' + (cls || 'sp-sil') + '" viewBox="' + SIL_VIEW + '" fill="currentColor" aria-hidden="true">' +
      (SILS[key] || '') + '</svg>';
  }

  /* ---------- каталог видов: школьный уровень, только общеизвестное ----------
     weight — кг, length — длина тела (м), speed — км/ч, lifespan — лет (до).
     null = надёжных данных нет: показываем «—», в сравнении не участвует. */
  var SPECIES = [
    { name: 'Синий кит', group: 'Млекопитающие', region: 'oc', sil: 'whale',
      weight: 150000, length: 30, speed: 30, lifespan: 90, tags: ['big'],
      desc: 'Самое большое животное планеты за всю историю наблюдений. Живёт во всех океанах, питается рачками-крилем.',
      facts: ['Сердце синего кита весит около 400 килограммов — как большая легковая машина.', 'Язык кита тяжелее слона, а пасть могла бы вместить целую школьную команду по плаванию.', 'Дышит лёгкими и поднимается к поверхности за воздухом каждые 10–20 минут.'],
      model: { id: 'heart', part: '', label: 'Модель сердца' } },
    { name: 'Сокол-сапсан', group: 'Птицы', region: 'eu', sil: 'falcon',
      weight: 1.2, length: 0.5, speed: 389, lifespan: 20, tags: ['fast'],
      desc: 'Самая быстрая птица и самое быстрое существо планеты. Живёт почти на всех континентах, в том числе в городах.',
      facts: ['В пикировании сапсан развивает до 389 км/ч — быстрее гоночного болида.', 'Сапсан бьёт добычу на лету сложенными крыльями — удар сбивает птицу с воздуха.', 'Гнездится даже на карнизах высоток: скалы ему заменяют дома.'],
      model: { id: 'eye', part: '', label: 'Модель глаза' } },
    { name: 'Гепард', group: 'Млекопитающие', region: 'af', sil: 'cheetah',
      weight: 55, length: 1.4, speed: 112, lifespan: 12, tags: ['fast'],
      desc: 'Самое быстрое наземное животное. Обитает в африканских саваннах, охотится днём, когда спят львы и гиены.',
      facts: ['Разгоняется до 112 км/ч — быстрее, чем машина в городе разрешена везде.', 'Бегит рывком всего несколько сотен метров: перегревается, как спортсмен на спринте.', 'Чёрные «слёзки» на морде уменьшают блики солнца — как краска под глазами у футболистов.'],
      model: { id: 'eye', part: '', label: 'Модель глаза' } },
    { name: 'Африканский слон', group: 'Млекопитающие', region: 'af', sil: 'elephant',
      weight: 6000, length: 6, speed: 40, lifespan: 70, tags: ['big'],
      desc: 'Самое крупное наземное животное. Живёт стадами во главе с самой опытной самкой.',
      facts: ['Весит до 6 тонн — как четыре легковые машины.', 'Хобот — сросшиеся нос и верхняя губа: им слон и пьёт, и поднимает брёвна, и здоровается.', 'Слоны узнают друг друга по голосу на расстоянии километров — в инфразвуке, неслышном человеку.'],
      model: { id: 'heart', part: '', label: 'Модель сердца' } },
    { name: 'Осьминог', group: 'Моллюски', region: 'oc', sil: 'octopus',
      weight: 9, length: 1, speed: 25, lifespan: 3, tags: [],
      desc: 'Головоногий моллюск: восемь рук, мягкое тело и разум, необычный для беспозвоночных. Живёт в океанах у берегов.',
      facts: ['У осьминога три сердца: два гонят кровь через жабры, третье — по телу.', 'Кровь осьминога голубая — в ней медь вместо железа.', 'Меняет цвет и текстуру кожи за секунды, чтобы спрятаться или напугать врага.'],
      model: { id: 'heart', part: '', label: 'Модель сердца' } },
    { name: 'Стрекоза', group: 'Насекомые', region: 'eu', sil: 'dragonfly',
      weight: 0.001, length: 0.1, speed: 50, lifespan: 0.5, tags: ['fast'],
      desc: 'Одно из самых быстрых насекомых. Личинки живут в воде, взрослые стрекозы — воздушные хищники.',
      facts: ['Каждый глаз стрекозы собран из десятков тысяч маленьких глазков — она видит почти всё вокруг.', 'Стрекоза — единственное насекомое, которое машет задней и передней парами крыльев вразнобой и потому зависает в воздухе.', 'Её предки летали ещё до динозавров — у некоторых размах крыльев был как у чайки.'],
      model: { id: 'eye', part: '', label: 'Модель глаза' } },
    { name: 'Комар', group: 'Насекомые', region: 'eu', sil: 'mosquito',
      weight: 0.000005, length: 0.007, speed: 2, lifespan: 0.1, tags: [],
      desc: 'Самое опасное для человека животное — не из-за укуса, а из-за болезней, которые переносит.',
      facts: ['Крылья комара машут около 600 раз в секунду — отсюда знакомый писк.', 'Пищат только самки: у самцов вместо них «усы» — они слушают самок, а не звенят.', 'Комары переносят малярию — от неё страдают сотни миллионов людей в год.'],
      model: null },
    { name: 'Нильский крокодил', group: 'Пресмыкающиеся', region: 'af', sil: 'crocodile',
      weight: 400, length: 4, speed: 30, lifespan: 70, tags: ['old'],
      desc: 'Крупнейшая рептилия Африки. Часами лежит в воде, выставив над поверхностью только глаза и ноздри.',
      facts: ['Сердце крокодила четырёхкамерное — как у птиц и млекопитающих, редкость среди рептилий.', 'Живёт до 70 лет — дольше многих млекопитающих.', 'Челюсти смыкаются с огромной силой, но открывать их изнутри можно удержать одной рукой.'],
      model: { id: 'heart', part: '', label: 'Модель сердца' } },
    { name: 'Хамелеон', group: 'Пресмыкающиеся', region: 'af', sil: 'chameleon',
      weight: 0.2, length: 0.4, speed: null, lifespan: 7, tags: [],
      desc: 'Ящерица, известная сменой цвета и глазами-«прожекторами». Живёт на деревьях Мадагаскара и Африки.',
      facts: ['Глаза хамелеона вращаются независимо: один смотрит вперёд, другой — назад.', 'Меняет цвет не для маскировки только: так он показывает настроение и регулирует температуру.', 'Ловит насекомых языком длиннее собственного тела — за 0,07 секунды.'],
      model: { id: 'eye', part: '', label: 'Модель глаза' } },
    { name: 'Гренландская акула', group: 'Рыбы', region: 'oc', sil: 'shark',
      weight: 1000, length: 6, speed: 1, lifespan: 400, tags: ['big', 'old'],
      desc: 'Самое долгоживущее позвоночное. Обитает в холодных арктических водах на глубине.',
      facts: ['Живёт до 400 лет: среди плавающих сейчас акул есть особи, родившиеся ещё в XVII веке.', 'Растёт не больше сантиметра в год и «созревает» к 150 годам.', 'Плывёт медленнее пловца-любителя — меньше 1 км/ч.'],
      model: null },
    { name: 'Колибри', group: 'Птицы', region: 'sa', sil: 'hummingbird',
      weight: 0.002, length: 0.06, speed: null, lifespan: 5, tags: [],
      desc: 'Самая маленькая птица планеты. Живёт в Америке — от Аляски до Чили, чаще всего в тропиках.',
      facts: ['Весит около 2 граммов — как две скрепки.', 'Машет крыльями до 80 раз в секунду и умеет летать назад — как вертолёт.', 'За день прилетает к тысяче цветков, а на ночь впадает в спячку, чтобы не израсходовать силы.'],
      model: null },
    { name: 'Амурский тигр', group: 'Млекопитающие', region: 'eu', sil: 'tiger',
      weight: 200, length: 3, speed: 50, lifespan: 15, tags: ['ru'],
      desc: 'Самая крупная кошка планеты. Живёт на Дальнем Востоке России — в тайге Приморья.',
      facts: ['Длина с хвостом — до трёх метров, вес самца — до 200 килограммов.', 'Полосатый рисунок у каждого тигра свой, как отпечатки пальцев у человека.', 'Охотится тихо: подбирается к добыче на несколько метров, потом — рывок.'],
      model: null },
    { name: 'Байкальская нерпа', group: 'Млекопитающие', region: 'eu', sil: 'seal',
      weight: 90, length: 1.4, speed: null, lifespan: 50, tags: ['ru'],
      desc: 'Единственный в мире тюлень, который живёт только в пресной воде. Обитает в озере Байкал.',
      facts: ['Десятки тысяч лет назад нерпа добралась до Байкала по рекам из Ледовитого океана — и осталась.', 'Детёныш нерпы — белёк: белый пуховый мех прячет его на льду.', 'Может нырять на сотни метров и задерживать дыхание на десятки минут.'],
      model: null },
    { name: 'Галапагосская черепаха', group: 'Пресмыкающиеся', region: 'sa', sil: 'turtle',
      weight: 250, length: 1.3, speed: 0.3, lifespan: 150, tags: ['big', 'old'],
      desc: 'Крупнейшая черепаха суши. Живёт на Галапагосских островах в Тихом океане.',
      facts: ['Живёт больше 100 лет — черепахи, видевшие XIX век, доживали до наших дней.', 'Весит до 250 килограммов и может не есть неделями.', 'Панцирь растёт вместе с черепахой, а кольца на нём — как годичные у дерева.'],
      model: null },
    { name: 'Парусник', group: 'Рыбы', region: 'oc', sil: 'sailfish',
      weight: 60, length: 3, speed: 110, lifespan: null, tags: ['fast'],
      desc: 'Считается самой быстрой рыбой океана. Живёт в тёплых водах Атлантики, Тихого и Индийского океанов.',
      facts: ['Развивает около 110 км/ч — так не ездят скоростные электрички.', 'Большой «парус» — плавник на спине — поднимает и опускает, тормозя и руля.', 'Длинный меч-нос разрезает воду и помогает выхватывать рыбу из косяка.'],
      model: null },
    { name: 'Ленивец', group: 'Млекопитающие', region: 'sa', sil: 'sloth',
      weight: 6, length: 0.6, speed: 0.15, lifespan: 30, tags: [],
      desc: 'Самое медленное млекопитающее. Почти вся жизнь проходит на деревьях тропических лесов Америки.',
      facts: ['По земле передвигается со скоростью 0,15 км/ч — медленнее черепахи.', 'Шерсть ленивца зелёная от водорослей — отличный камуфляж в листве.', 'Спускается с дерева примерно раз в неделю — и это не лучшая часть его дня.'],
      model: null },
    { name: 'Рыжий кенгуру', group: 'Млекопитающие', region: 'au', sil: 'kangaroo',
      weight: 80, length: 1.6, speed: 60, lifespan: 18, tags: [],
      desc: 'Крупнейший сумчатый Австралии. Не умеет ходить задом наперёд, зато прыгает как никто.',
      facts: ['Прыгает до 9 метров в длину — как большая школьная классная доска в длину.', 'На большой скорости прыжки выгоднее бега: хвост работает как балансир.', 'Детёныш рожром с фасолину и первые месяцы растёт в сумке.'],
      model: null },
    { name: 'Белоголовый орлан', group: 'Птицы', region: 'na', sil: 'eagle',
      weight: 6, length: 0.9, speed: 160, lifespan: 20, tags: [],
      desc: 'Крупная хищная птица Северной Америки, символ США. Охотится у больших водоёмов, в основном на рыбу.',
      facts: ['В пикировании развивает до 160 км/ч.', 'Видит рыбу в воде с высоты сотен метров — зрение острее человеческого в разы.', 'Пара орланов строит гнездо до двух метров в ширину и использует его годами.'],
      model: { id: 'eye', part: '', label: 'Модель глаза' } }
  ];

  /* ---------- рекордные чипы (п.140) ---------- */
  var RECORD_CHIPS = [
    { id: 'all', label: 'Все' },
    { id: 'big', label: 'Самое большое' },
    { id: 'fast', label: 'Самое быстрое' },
    { id: 'old', label: 'Самое долгоживущее' },
    { id: 'ru', label: 'Рекорды России' }
  ];

  /* ---------- форматирование величин ---------- */
  function fmtNum(v) { return String(v).replace('.', ','); }
  function fmtWeight(kg) {
    if (kg == null) return '—';
    if (kg < 0.001) return fmtNum(Math.round(kg * 1e6 * 100) / 100) + ' мг';
    if (kg < 1) return fmtNum(Math.round(kg * 1000 * 10) / 10) + ' г';
    if (kg < 10) return fmtNum(Math.round(kg * 10) / 10) + ' кг';
    return Math.round(kg).toLocaleString('ru-RU') + ' кг';
  }
  function fmtLength(m) {
    if (m == null) return '—';
    if (m < 1) { var cm = Math.round(m * 100); return (cm < 10 ? fmtNum(Math.round(m * 1000)) + ' мм' : cm + ' см'); }
    return fmtNum(m) + ' м';
  }
  function fmtSpeed(kmh) {
    if (kmh == null) return '—';
    if (kmh < 1) return fmtNum(Math.round(kmh * 100) / 100) + ' км/ч';
    return (kmh < 10 ? fmtNum(Math.round(kmh * 10) / 10) : Math.round(kmh)) + ' км/ч';
  }
  /* «до N лет» — родительный падеж после «до» всегда требует «лет» */
  function fmtLifespan(years) {
    if (years == null) return '—';
    if (years < 1) return 'до года';
    return 'до ' + Math.round(years) + ' лет';
  }
  function seenCount() {
    var d = loadSeen(), n = 0;
    for (var k in d) if (d[k]) n++;
    return n;
  }
  function loadSeen() {
    try {
      var d = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null');
      if (d && typeof d === 'object' && d.seen && typeof d.seen === 'object') return d.seen;
    } catch (e) {}
    return {};
  }
  function saveSeen(map) {
    /* п.161: запись через общий помощник — квота/приватный режим с тостом */
    window.__bioStoreSet(SEEN_KEY, JSON.stringify({ seen: map }));
  }

  /* ---------- рендер ---------- */
  function el(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  var SEEN_KEY = 'biolab.animals.v1';

  function groupCard(g) {
    return '<article class="h-card h-organ a-card">' +
      '<div class="h-ico">' + ICONS[g.ico] + '</div>' +
      '<span class="h-sys">' + esc(g.sys) + '</span>' +
      '<h3>' + esc(g.name) + '</h3>' +
      '<p>' + esc(g.desc) + '</p>' +
      '<ul class="h-funcs">' + g.funcs.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' +
      '<div class="h-fact"><b>Интересно</b><span>' + esc(g.fact) + '</span></div>' +
      '<div class="a-list">' + g.list.map(function (n) { return '<span class="a-item">' + esc(n) + '</span>'; }).join('') + '</div>' +
      '</article>';
  }

  function recordCard(r) {
    return '<article class="h-card a-record">' +
      '<span class="a-record-kicker">' + esc(r.title) + '</span>' +
      '<h3>' + esc(r.value) + '</h3>' +
      '<p>' + esc(r.text) + '</p>' +
      '</article>';
  }

  /* карточка вида в каталоге (силуэт, статистика, «звуковая волна» — п.139) */
  function speciesCard(s, seen) {
    return '<article class="sp-card' + (seen ? ' is-seen' : '') + '" data-sp="' + esc(s.name) + '" role="button" tabindex="0" ' +
      'aria-label="Открыть карточку: ' + esc(s.name) + '">' +
      '<div class="sp-art">' + silhouette(s.sil) +
      '<span class="sp-wave" title="Звуки животных появятся после добавления аудиозаписей — вместо синтезированных подделок" aria-hidden="true">' +
      '<i></i><i></i><i></i><i></i></span></div>' +
      '<h3>' + esc(s.name) + '</h3>' +
      '<span class="sp-group">' + esc(s.group) + (seen ? ' · осмотрен' : '') + '</span>' +
      '<div class="sp-stats"><span>' + fmtWeight(s.weight) + '</span><span>' + fmtSpeed(s.speed) + '</span><span>' + fmtLifespan(s.lifespan) + '</span></div>' +
      '</article>';
  }

  /* п.141: шкала «от колибри до синего кита» — лог-шкала по длине */
  var SCALE_W = 760; /* внутренняя ширина (px) — согласована с min-width в CSS */
  function sizeScale(list) {
    var withLen = list.filter(function (s) { return s.length != null; });
    if (withLen.length < 2) return '';
    var lo = Math.log10(0.05), hi = Math.log10(31);
    /* жадная раскладка подписей в 6 ярусов: первый свободный без коллизий */
    var slots = []; /* занятые прямоугольники: { x0, x1, tier } */
    function place(p, w) {
      var half = w / 2;
      var x0 = Math.max(0, Math.min(p - half, SCALE_W - w));
      for (var t = 0; t < 6; t++) {
        var free = true;
        for (var i = 0; i < slots.length; i++) {
          if (slots[i].tier === t && x0 < slots[i].x1 && x0 + w > slots[i].x0) { free = false; break; }
        }
        if (free) { slots.push({ x0: x0, x1: x0 + w, tier: t }); return t; }
      }
      slots.push({ x0: x0, x1: x0 + w, tier: 6 });
      return 6;
    }
    var ticks = withLen.map(function (s) {
      var p = (Math.log10(Math.max(s.length, 0.05)) - lo) / (hi - lo) * SCALE_W;
      var w = s.name.length * 8.4 + 18;
      var tier = place(Math.max(0, Math.min(SCALE_W, p)), w);
      var up = tier % 2 === 0, off = 14 + Math.floor(tier / 2) * 20;
      var top = up ? -(off + 14) : off + 10;
      /* left относительно кнопки-точки: x0 считается от подложки, кнопка стоит на p */
      var x0 = Math.max(0, Math.min(p - w / 2, SCALE_W - w));
      return '<button type="button" class="a-tick" data-sp="' + esc(s.name) + '" ' +
        'style="left:' + p.toFixed(0) + 'px" aria-label="Открыть: ' + esc(s.name) + '">' +
        '<span class="a-tick-dot"></span>' +
        '<span class="a-tick-name" style="top:' + top + 'px;' +
        'left:' + (x0 - p).toFixed(0) + 'px;text-align:left;white-space:nowrap">' + esc(s.name) + '</span></button>';
    }).join('');
    return '<div class="a-scale-wrap"><div class="a-scale-head"><b>Шкала размеров</b>' +
      '<span>от колибри до синего кита — нажмите на метку, чтобы открыть карточку</span></div>' +
      '<div class="a-scale"><div class="a-scale-inner"><div class="a-scale-bar"></div>' + ticks + '</div></div></div>';
  }

  var state = { tab: 'groups', chip: 'all', cmpA: 'Синий кит', cmpB: 'Колибри' };
  var quiz = null;

  function speciesList() {
    if (state.chip === 'all') return SPECIES;
    return SPECIES.filter(function (s) { return (s.tags || []).indexOf(state.chip) >= 0; });
  }

  function renderSpecies() {
    var list = speciesList();
    var seen = loadSeen();
    var chips = RECORD_CHIPS.map(function (c) {
      return '<button type="button" class="a-chip' + (state.chip === c.id ? ' is-on' : '') + '" data-chip="' + c.id + '" aria-pressed="' + (state.chip === c.id) + '">' + c.label + '</button>';
    }).join('');
    return '<div class="a-tools">' +
      '<div class="a-chips">' + chips + '</div>' +
      '<span class="a-seen" id="aSeenCounter">Осмотрено ' + seenCount() + ' из ' + SPECIES.length + '</span>' +
      '</div>' + sizeScale(list) +
      '<div class="sp-grid">' + list.map(function (s) { return speciesCard(s, !!seen[s.name]); }).join('') + '</div>';
  }

  /* п.137: сравнение двух животных бок о бок с полосками относительной величины */
  function compareRow(label, fmt, a, b) {
    var va = a[fmt.k], vb = b[fmt.k];
    var fa = fmt.f(va), fb = fmt.f(vb);
    var max = (va == null ? 0 : va) > (vb == null ? 0 : vb) ? va : vb;
    var pa = max ? Math.round((va || 0) / max * 100) : 0;
    var pb = max ? Math.round((vb || 0) / max * 100) : 0;
    return '<div class="a-cmp-row"><div class="a-cmp-label">' + esc(label) + '</div>' +
      '<div class="a-cmp-bars"><div class="a-cmp-bar"><span style="width:' + pa + '%"></span><em>' + fa + '</em></div>' +
      '<div class="a-cmp-bar"><span style="width:' + pb + '%"></span><em>' + fb + '</em></div></div></div>';
  }
  function renderCompare() {
    function opts(sel) {
      return SPECIES.map(function (s) {
        return '<option' + (s.name === sel ? ' selected' : '') + '>' + esc(s.name) + '</option>';
      }).join('');
    }
    var a = SPECIES.filter(function (s) { return s.name === state.cmpA; })[0] || SPECIES[0];
    var b = SPECIES.filter(function (s) { return s.name === state.cmpB; })[0] || SPECIES[1] || SPECIES[0];
    return '<div class="a-cmp-pick"><label>Первое животное <select id="cmpA">' + opts(state.cmpA) + '</select></label>' +
      '<span class="a-cmp-vs">против</span>' +
      '<label>Второе животное <select id="cmpB">' + opts(state.cmpB) + '</select></label></div>' +
      '<div class="a-cmp-grid" id="aCmpGrid">' +
      '<div class="a-cmp-col-head"><div class="a-cmp-side">' + silhouette(a.sil, 'sp-sil sp-sil-sm') + '<b>' + esc(a.name) + '</b></div>' +
      '<div class="a-cmp-side">' + silhouette(b.sil, 'sp-sil sp-sil-sm') + '<b>' + esc(b.name) + '</b></div></div>' +
      compareRow('Вес', { k: 'weight', f: fmtWeight }, a, b) +
      compareRow('Длина', { k: 'length', f: fmtLength }, a, b) +
      compareRow('Скорость', { k: 'speed', f: fmtSpeed }, a, b) +
      compareRow('Продолжительность жизни', { k: 'lifespan', f: fmtLifespan }, a, b) +
      '</div>';
  }

  /* п.138: викторина «угадай животное по факту» — 5 вопросов, 4 варианта */
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function startQuiz() {
    var pool = shuffle(SPECIES.slice()).slice(0, 5);
    quiz = { qs: pool.map(function (s) {
      var wrong = shuffle(SPECIES.filter(function (x) { return x.name !== s.name; })).slice(0, 3);
      var opts = shuffle([s.name].concat(wrong.map(function (w) { return w.name; })));
      return { fact: s.facts[0], correct: s.name, opts: opts, done: false, picked: -1 };
    }), i: 0, score: 0 };
    paintQuiz();
  }
  function paintQuiz() {
    var host = el('animalsBody');
    if (!host || !quiz) return;
    if (quiz.i >= quiz.qs.length) {
      host.innerHTML = '<div class="a-quiz"><div class="a-quiz-result"><b>Результат: ' + quiz.score + ' из 5</b>' +
        '<p>' + (quiz.score === 5 ? 'Все пять — как настоящий зоолог!' : quiz.score >= 3 ? 'Неплохо! Перечитай карточки животных — и будет пятёрка.' : 'Загляни в карточки животных — там всё это написано.') + '</p>' +
        '<button type="button" class="a-btn" id="aQuizAgain">Ещё раз</button></div></div>';
      return;
    }
    var q = quiz.qs[quiz.i];
    host.innerHTML = '<div class="a-quiz">' +
      '<div class="a-quiz-head"><span>Вопрос ' + (quiz.i + 1) + ' из 5</span><span>Счёт: ' + quiz.score + '</span></div>' +
      '<div class="a-quiz-fact">«' + esc(q.fact) + '»</div>' +
      '<div class="a-quiz-q">Кто это?</div>' +
      '<div class="a-quiz-opts">' + q.opts.map(function (o, oi) {
        var cls = 'a-quiz-opt';
        if (q.done && oi === q.correctIdx) cls += ' is-right';
        else if (q.done && oi === q.picked) cls += ' is-wrong';
        return '<button type="button" class="' + cls + '" data-qopt="' + oi + '"' + (q.done ? ' disabled' : '') + '>' + esc(o) + '</button>';
      }).join('') + '</div></div>';
  }
  function bindQuiz(host, e) {
    var opt = e.target.closest('[data-qopt]');
    if (opt && quiz && quiz.i < quiz.qs.length) {
      var q = quiz.qs[quiz.i];
      if (q.done) return;
      q.correctIdx = q.opts.indexOf(q.correct);
      q.picked = Number(opt.getAttribute('data-qopt'));
      q.done = true;
      if (q.picked === q.correctIdx) quiz.score++;
      setTimeout(function () {
        quiz.i++;
        paintQuiz();
      }, 750);
      paintQuiz();
      return;
    }
    var again = e.target.closest('#aQuizAgain');
    if (again) startQuiz();
  }

  function render() {
    var host = el('animalsBody');
    if (!host) return;
    if (state.tab === 'groups') {
      host.innerHTML = '<div class="h-grid h-grid-organs">' + GROUPS.map(groupCard).join('') + '</div>';
    } else if (state.tab === 'records') {
      host.innerHTML = '<div class="h-grid a-grid-records">' + RECORDS.map(recordCard).join('') + '</div>';
    } else if (state.tab === 'species') {
      host.innerHTML = renderSpecies();
    } else if (state.tab === 'compare') {
      host.innerHTML = renderCompare();
    } else if (state.tab === 'quiz') {
      if (!quiz) startQuiz();
      else paintQuiz();
    }
  }

  /* ---------- карточка животного (модалка) ---------- */
  function findSpecies(name) {
    for (var i = 0; i < SPECIES.length; i++) if (SPECIES[i].name === name) return SPECIES[i];
    return null;
  }
  function markSeen(name) {
    var seen = loadSeen();
    if (!seen[name]) {
      seen[name] = Date.now();
      saveSeen(seen);
      var counter = el('aSeenCounter');
      if (counter) counter.textContent = 'Осмотрено ' + seenCount() + ' из ' + SPECIES.length;
      /* перерисовать каталог неспешно: подсветка осмотренных */
      if (state.tab === 'species') render();
    }
  }
  function statChips(s) {
    return '<div class="a-stats">' +
      '<div class="a-stat"><b>' + fmtWeight(s.weight) + '</b><span>вес</span></div>' +
      '<div class="a-stat"><b>' + fmtLength(s.length) + '</b><span>длина</span></div>' +
      '<div class="a-stat"><b>' + fmtSpeed(s.speed) + '</b><span>скорость</span></div>' +
      '<div class="a-stat"><b>' + fmtLifespan(s.lifespan) + '</b><span>век</span></div>' +
      '</div>';
  }
  function openAnimal(name) {
    var s = findSpecies(name);
    if (!s) return;
    markSeen(s.name);
    var modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal-card a-modal" role="dialog" aria-modal="true" aria-label="' + esc(s.name) + '">' +
      '<div class="sheet-grabber" aria-hidden="true"></div>' +
      '<button type="button" class="modal-close" data-close aria-label="Закрыть">×</button>' +
      '<div class="a-modal-head"><div class="a-modal-art">' + silhouette(s.sil, 'sp-sil sp-sil-lg') + '</div>' +
      '<div class="a-modal-title"><span class="sp-group">' + esc(s.group) + '</span>' +
      '<h3>' + esc(s.name) + '</h3>' +
      '<span class="a-region-name">' + esc(REGIONS[s.region] || '') + '</span></div></div>' +
      '<div class="a-modal-body">' +
      '<p class="a-desc">' + esc(s.desc) + '</p>' +
      '<div class="a-map-block"><b>Где обитает</b>' + regionMap(s.region) + '</div>' +
      statChips(s) +
      '<div class="a-facts"><b>Удивительные факты</b><ul>' + s.facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul></div>' +
      /* п.143: ссылка «в лаборатории» для животных со связанной моделью */
      (s.model ? '<button type="button" class="a-btn" data-lab-model="' + esc(s.model.id) + '">' + esc(s.model.label || 'Открыть в лаборатории') + ' →</button>' : '') +
      /* волна 16 (п.257): карточка животного в PNG */
      '<button type="button" class="a-btn a-btn-save" data-save-card>⬇ Сохранить карточку</button>' +
      '</div></div>';
    document.body.appendChild(modal);
    document.body.classList.add('modal-lock');
    /* п.177: фокус-ловушка и возврат фокуса на карточку-открыватель */
    modal.__trap = window.__bioFocusTrap ? window.__bioFocusTrap(modal) : null;
    var card = modal.querySelector('.modal-card');
    if (window.__bioFocusDialog && card) window.__bioFocusDialog(card);
    requestAnimationFrame(function () { modal.classList.add('is-open'); });
    /* п.186: свайп вниз по ручке закрывает модалку животного */
    if (window.__bioSheetSwipe) {
      window.__bioSheetSwipe(modal.querySelector('.modal-card'), function () { closeAnimal(modal); });
    }
    modal.addEventListener('click', function (e) {
      /* волна 16 (п.257): карточка животного в PNG */
      if (e.target.closest('[data-save-card]')) {
        saveAnimalCardPng(s);
        return;
      }
      var lab = e.target.closest('[data-lab-model]');
      if (lab) {
        closeAnimal(modal);
        setTimeout(function () {
          if (window.__bioOpenModel) window.__bioOpenModel(lab.getAttribute('data-lab-model'), '');
        }, 60);
        return;
      }
      if (e.target.closest('[data-close]')) closeAnimal(modal);
    });
    aModal = modal;
  }
  function closeAnimal(modal) {
    if (!modal) return;
    if (aModal === modal) aModal = null;
    if (modal.__trap) { modal.__trap.release(); modal.__trap = null; }
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-lock');
    setTimeout(function () { if (modal.parentNode) modal.parentNode.removeChild(modal); }, 230);
  }

  /* волна 16 (п.257): карточка животного в PNG — через общий помощник app.js */
  function saveAnimalCardPng(s) {
    if (!window.__bioSaveCardPng || !s) return;
    window.__bioSaveCardPng({
      file: 'biolab-animal-' + String(s.name || '').toLowerCase().replace(/\s+/g, '-'),
      kicker: 'Животные · ' + (s.group || ''),
      title: s.name || '',
      accent: '#2b7a4b',
      sections: [
        ['Описание', s.desc || ''],
        ['Где обитает', REGIONS[s.region] || ''],
        ['Удивительные факты', (s.facts || []).map(function (f) { return '• ' + f; }).join('\n')]
      ]
    });
  }
  var aModal = null;

  function bind() {
    var host = el('animalsTabs');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-atab]');
      if (!b) return;
      state.tab = b.getAttribute('data-atab');
      Array.prototype.forEach.call(host.querySelectorAll('.human-tab'), function (t) {
        var on = t.getAttribute('data-atab') === state.tab;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      render();
    });

    var body = el('animalsBody');
    if (!body) return;
    body.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-chip]');
      if (chip) {
        state.chip = chip.getAttribute('data-chip');
        render();
        return;
      }
      var card = e.target.closest('[data-sp]');
      if (card) { openAnimal(card.getAttribute('data-sp')); return; }
      var sel = e.target.closest('select');
      if (sel && (sel.id === 'cmpA' || sel.id === 'cmpB')) return;
      if (state.tab === 'quiz') bindQuiz(body, e);
    });
    /* клавиатура на карточках видов: Enter/Space */
    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('[data-sp]');
      if (card && card.getAttribute('role') === 'button') { e.preventDefault(); openAnimal(card.getAttribute('data-sp')); }
    });
    /* выбор животных в сравнении */
    body.addEventListener('change', function (e) {
      if (e.target.id === 'cmpA') { state.cmpA = e.target.value; renderCompareInto(); }
      else if (e.target.id === 'cmpB') { state.cmpB = e.target.value; renderCompareInto(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && aModal) closeAnimal(aModal);
    });
  }
  function renderCompareInto() {
    var host = el('animalsBody');
    if (host && state.tab === 'compare') {
      host.innerHTML = renderCompare();
      var selA = el('cmpA'), selB = el('cmpB');
      if (selA) selA.value = state.cmpA;
      if (selB) selB.value = state.cmpB;
    }
  }

  /* пп.148/157: каталог животных и шкала размеров строятся при приближении
     раздела к вьюпорту, в idle-время; поиск форсирует сборку через render() */
  function init() { bind(); window.__bioNearView('animals', 'животные (18 видов + шкала)', render); }
  /* волна 2: группы и рекорды доступны поиску по сайту; волна 8: и каталог видов */
  window.__bioAnimals = { groups: GROUPS, records: RECORDS, species: SPECIES };
  /* волна 8: поиск открывает карточку животного */
  window.__bioOpenAnimal = function (name) {
    var modalOpen = document.querySelector('.a-modal');
    if (modalOpen) closeAnimal(modalOpen);
    openAnimal(name);
    var sec = el('animals');
    if (sec) setTimeout(function () { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
