/* БиоЛаб — 3D-модели: клетка, ДНК, бактерия, нейрон, бактериофаг */
/* П.231: все 13 моделей строятся процедурно — без внешних ассетов (кроме GLB-анатомии).
   Каждый build* собирает MeshBuilder'ом примитивы (сферы, цилиндры, трубки, суперэллипсоиды)
   и возвращает { parts, animate }: parts — кликабельные структуры с описаниями,
   animate — покадровое движение (пульс сердца, дыхание лёгких, ток крови). */
(function () {
  'use strict';
  var E = window.BioEngine, P = E.P, MB = E.MeshBuilder, C = E.C, mixC = E.mixC;

  function mixHex(a, b, t) { return mixC(C(a), C(b), t); }
  function capsuleMB(p1, p2, r, color, seg) {
    seg = seg || 16;
    var mb = new MB();
    mb.add(P.cylinder(p1, p2, r, r, seg, false), color);
    mb.add(P.sphere(r, seg, 10), color, { position: p1 });
    mb.add(P.sphere(r, seg, 10), color, { position: p2 });
    return mb;
  }
  function ringPoints(center, radius, axis, n, squash) {
    var pts = [], ax = axis || [0, 0, 1];
    var a = E.math.norm3(ax);
    var ref = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    var u = E.math.norm3(E.math.cross3(a, ref)), v = E.math.cross3(a, u);
    var sq = squash || 1;
    for (var i = 0; i < n; i++) {
      var t = i / n * Math.PI * 2, cs = Math.cos(t) * radius, sn = Math.sin(t) * radius * sq;
      pts.push([center[0] + u[0] * cs + v[0] * sn, center[1] + u[1] * cs + v[1] * sn, center[2] + u[2] * cs + v[2] * sn]);
    }

    return pts;
  }

  /* ================= ЖИВЫЕ ПРОЦЕССЫ: декоративные частицы ================= */
  /* Плавная точка на ломаной (Catmull-Rom): капли катятся по сосуду без изломов */
  function flowPoint(pts, u, out) {
    var n = pts.length - 1, f = Math.min(u, 0.9999) * n;
    var i = Math.floor(f), t = f - i;
    var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    var t2 = t * t, t3 = t2 * t;
    for (var k = 0; k < 3; k++) {
      out[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
    }
    return out;
  }

  /* Частица-процесс: learnable/pickable/hotspots выключены — счётчик структур и карточки не задеты */
  function flowPart(id, name, owner, path, opts) {
    opts = opts || {};
    var mb = new MB();
    mb.add(P.sphere(opts.size || 0.07, 10, 7), C(opts.color || '#fff7ae'));
    return {
      id: id, name: name, glow: 1.6, learnable: false, pickable: false, hotspots: false,
      flowOwner: owner, flowPath: path, flowSpeed: opts.speed || 0.25, flowPhase: opts.phase || 0,
      explode: (opts.explode || [0, 0, 0]).slice(), position: [0, 0, 0], builder: mb
    };
  }

  /* Общий шаг анимации потока: позиция по кривой, мягкое появление/растворение
     на концах пути; частица остаётся видимой, пока видна «родная» часть
     (изоляция и пресеты прячут её вместе с органом, а не оставляют висеть). */
  function flowAnimate(rts, time) {
    var vis = null;
    for (var i = 0; i < rts.length; i++) {
      var rt = rts[i], def = rt.def;
      if (def.flowOwner) {
        if (rt.visGoal < 1) {
          if (!vis) { vis = {}; for (var v = 0; v < rts.length; v++) vis[rts[v].def.id] = rts[v].visGoal; }
          if (vis[def.flowOwner] > 0.5) rt.visGoal = 1;
        }
        if (!def.flowPath) continue;
      } else if (!def.flowPath) continue;
      var u = ((time * def.flowSpeed + def.flowPhase) % 1 + 1) % 1;
      flowPoint(def.flowPath, u, rt.pos);
      var fade = Math.min(1, Math.min(u, 1 - u) / 0.14);
      var k = 0.4 + 0.6 * fade * fade * (3 - 2 * fade);
      rt.scale[0] = k; rt.scale[1] = k; rt.scale[2] = k;
    }
  }

  /* ================= ЖИВОТНАЯ КЛЕТКА ================= */
  function buildCell() {
    var parts = [];
    var nucC = [-0.5, 0.18, 0.02];

    /* мембрана */
    var b = new MB();
    b.add(P.sphere([2.28, 2.12, 2.28], 44, 28), C('#3ec6ea'));
    for (var k = 0; k < 16; k++) {
      var th = Math.acos(1 - 2 * (k + 0.5) / 16), ph = k * 2.39996;
      var mx = 2.28 * Math.sin(th) * Math.cos(ph), my = 2.12 * Math.cos(th), mz = 2.28 * Math.sin(th) * Math.sin(ph);
      b.add(P.sphere([0.11, 0.07, 0.11], 10, 6), C('#c7f4ff'), { position: [mx, my, mz] });
    }
    parts.push({
      id: 'membrane', name: 'Плазматическая мембрана', label: 'Мембрана', tag: 'Оболочка клетки', color: '#4cc9f0',
      opacity: 0.16, transparent: true, pickable: false, anchor: [1.35, 1.45, 1.05],
      desc: 'Тонкая полупроницаемая оболочка из двойного слоя липидов и белков. Отделяет клетку от внешней среды и избирательно пропускает вещества внутрь и наружу.',
      func: 'Барьер клетки и избирательный транспорт веществ.',
      fact: 'Толщина мембраны всего 7–10 нм — примерно в 10 000 раз тоньше листа бумаги.',
      builder: b
    });

    /* ядро */
    b = new MB();
    b.add(P.sphere(0.92, 32, 22), C('#8b6cf6'));
    parts.push({
      id: 'nucleus', name: 'Ядро', label: 'Ядро', tag: 'Командный центр', color: '#8b6cf6',
      position: nucC.slice(), anchor: [0.05, 0.58, 0.2], opacity: 0.62, transparent: true, pickable: true, explode: [-0.55, 0.85, 0.0],
      desc: 'Главный «командный центр» клетки: хранит хромосомы и регулирует, какие гены работают. Снаружи окружено ядерной оболочкой с порами.',
      func: 'Хранение ДНК и управление работой клетки.',
      fact: 'В ядре каждой клетки человека 46 хромосом, а суммарная длина ДНК в одной клетке — около 2 метров.',
      builder: b
    });

    /* ядрышко */
    b = new MB();
    b.add(P.sphere([0.34, 0.31, 0.34], 22, 16), C('#ff5fa2'));
    b.add(P.sphere(0.12, 12, 8), C('#ff9cc4'), { position: [0.12, 0.08, 0.24] });
    parts.push({
      id: 'nucleolus', name: 'Ядрышко', label: 'Ядрышко', tag: 'Внутри ядра', color: '#ff5fa2',
      position: [nucC[0] + 0.1, nucC[1] + 0.14, nucC[2] + 0.16], anchor: [0.0, 0.25, 0.22], explode: [-0.55, 0.85, 0.0],
      desc: 'Плотное тельце внутри ядра, где синтезируются рибосомные РНК и собираются субъединицы рибосом.',
      func: 'Сборка рибосом — «фабрик белка».',
      fact: 'Ядрышко не окружено собственной мембраной: это сгусток РНК и белков. В микроскопе оно видно как тёмное пятно внутри ядра.',
      builder: b
    });

    /* митохондрии */
    function makeMito() {
      var mb = new MB();
      var orange = C('#ff7a45'), ridge = C('#ffd166');
      mb.add(P.sphere([0.2, 0.19, 0.19], 16, 10), orange, { position: [-0.2, 0, 0] });
      mb.add(P.sphere([0.2, 0.19, 0.19], 16, 10), orange, { position: [0.2, 0, 0] });
      mb.add(P.cylinder([-0.2, 0, 0], [0.2, 0, 0], 0.19, 0.19, 16, false), orange);
      for (var j = -2; j <= 2; j++) {
        var pts = ringPoints([j * 0.085, 0, 0], 0.192, [1, 0, 0], 16);
        pts.push(pts[0]);
        mb.add(P.tube(pts, 0.022, 6, { caps: false }), ridge);
      }
      return mb;
    }
    b = new MB();
    var mitoList = [
      { p: [0.82, 0.95, 0.52], r: [0.3, 0.4, 1.1] },
      { p: [-1.22, -0.55, 0.52], r: [0.5, -0.5, 0.4] },
      { p: [1.08, -0.6, -0.5], r: [-0.3, 0.5, 0.9] },
      { p: [-0.45, -1.12, -0.3], r: [0.9, 0.3, -0.4] },
      { p: [0.5, 0.52, -0.9], r: [0.1, 1.0, 0.7] },
      { p: [-0.95, 0.92, -0.45], r: [0.4, 0.0, -0.8] },
      { p: [1.38, 0.2, 0.38], r: [0.8, 0.6, 0.2] }
    ];
    for (var mi = 0; mi < mitoList.length; mi++) {
      b.append(makeMito(), { position: mitoList[mi].p, rotation: mitoList[mi].r, scale: [0.95, 0.95, 0.95] });
    }
    parts.push({
      id: 'mito', name: 'Митохондрии', label: 'Митохондрии', tag: 'Энергостанции', color: '#ff7a45',
      anchor: [1.2, 1.15, 0.75], explode: [0.75, 1.25, 0.45],
      desc: 'Овальные органоиды с двойной мембраной. Внутренняя мембрана образует складки-кристы, где идёт клеточное дыхание и синтез АТФ.',
      func: 'Синтез АТФ — универсального источника энергии клетки.',
      fact: 'У митохондрий есть собственная кольцевая ДНК и рибосомы. По симбиотической теории, они произошли от древних бактерий.',
      builder: b
    });

    /* ЭПС */
    b = new MB();
    var erA = C('#2fbfa6'), erB = C('#5eead4');
    for (var s = 0; s < 6; s++) {
      var pts = [], baseR = 1.18 + s * 0.075;
      for (var q = 0; q <= 30; q++) {
        var t = q / 30, ang = -0.55 + t * 2.45;
        var rr = baseR + 0.055 * Math.sin(t * 15 + s * 1.7);
        var ex = nucC[0] + Math.cos(ang) * rr;
        var ez = nucC[2] + Math.sin(ang) * rr * 0.95;
        var ey = nucC[1] - 1.05 + t * 2.0 + 0.13 * Math.sin(t * 11 + s * 1.3) + (s - 2.5) * 0.03;
        pts.push([ex, ey, ez]);
      }
      (function (sIdx) {
        b.add(P.tube(pts, 0.058, 8, { caps: true, colorFn: function (tt) { return mixC(erA, erB, 0.25 + 0.5 * tt + 0.1 * Math.sin(sIdx)); } }), null);
      })(s);
    }
    parts.push({
      id: 'er', name: 'Эндоплазматическая сеть (ЭПС)', label: 'ЭПС', tag: 'Синтез и транспорт', color: '#2fbfa6',
      anchor: [0.22, 0.28, 1.22], explode: [0.45, 0.15, -0.6],
      desc: 'Сеть мембранных трубочек и полостей, связанная с ядерной оболочкой. На шероховатой ЭПС сидят рибосомы и синтезируются белки, гладкая ЭПС делает липиды и обезвреживает вещества.',
      func: 'Синтез белков и липидов, транспорт веществ внутри клетки.',
      fact: 'Мембраны ЭПС могут занимать до половины всех мембран клетки — это одна из самых больших «фабрик» организма.',
      builder: b
    });

    /* аппарат Гольджи */
    b = new MB();
    var stack = new MB();
    for (var g = 0; g < 5; g++) {
      var rb = new MB(), R = 0.68 - g * 0.045, arcPts = [];
      for (var a = 0; a <= 26; a++) {
        var aa = -0.45 + (a / 26) * 2.35;
        arcPts.push([R * Math.cos(aa), R * Math.sin(aa), (g - 2) * 0.115]);
      }
      var cG = mixHex('#ffd166', '#ff7b54', g / 4);
      rb.add(P.tube(arcPts, 0.078, 8, { caps: true }), cG);
      stack.append(rb);
    }
    var golgiXf = { position: [0.92, -0.6, 0.55], rotation: [0.35, -0.55, 0.2], scale: [1, 0.95, 0.5] };
    b.append(stack, golgiXf);
    b.add(P.sphere(0.075, 10, 7), C('#ffd166'), { position: [1.42, -0.72, 0.78] });
    b.add(P.sphere(0.06, 10, 7), C('#ffb85c'), { position: [1.58, -0.55, 0.62] });
    b.add(P.sphere(0.055, 10, 7), C('#ffcf80'), { position: [0.62, -1.12, 0.92] });
    parts.push({
      id: 'golgi', name: 'Аппарат Гольджи', label: 'Аппарат Гольджи', tag: 'Сортировочный центр', color: '#ffc857',
      anchor: [1.0, -0.55, 0.86], explode: [1.35, -0.8, 0.75],
      desc: 'Стопка уплощённых мембранных мешочков-цистерн. Дорабатывает белки и липиды, упаковывает их в пузырьки и отправляет по нужному адресу.',
      func: 'Упаковка, сортировка и отправка веществ.',
      fact: 'Открыт в 1898 году итальянским учёным Камилло Гольджи, который первым разглядел его в серебрённых препаратах.',
      builder: b
    });

    /* лизосомы */
    b = new MB();
    var lyso = [
      { p: [0.28, -1.22, 0.72], s: 0.21 },
      { p: [-1.3, -0.82, 0.45], s: 0.18 },
      { p: [1.55, -0.92, -0.05], s: 0.16 },
      { p: [0.95, 1.42, -0.15], s: 0.15 }
    ];
    for (var li = 0; li < lyso.length; li++) {
      var lp = lyso[li].p, ls = lyso[li].s;
      b.add(P.sphere(ls, 18, 12), C('#9be564'), { position: lp });
      b.add(P.sphere(ls * 0.26, 8, 6), C('#d9f99d'), { position: [lp[0] + ls * 0.55, lp[1] + ls * 0.45, lp[2] + ls * 0.55] });
      b.add(P.sphere(ls * 0.2, 8, 6), C('#65c95a'), { position: [lp[0] - ls * 0.45, lp[1] - ls * 0.3, lp[2] + ls * 0.62] });
    }
    parts.push({
      id: 'lysosome', name: 'Лизосомы', label: 'Лизосомы', tag: 'Переваривание', color: '#9be564',
      anchor: [0.28, -1.2, 0.92], explode: [0.4, -1.45, 0.85],
      desc: 'Маленькие пузырьки с пищеварительными ферментами. Расщепляют крупные молекулы, переваривают старые органоиды и попавшие в клетку частицы.',
      func: 'Внутриклеточное переваривание и переработка.',
      fact: 'Внутри лизосом кислая среда (<span lang="en">pH</span> около 4,5–5) — поэтому ферменты активны только там и не разрушают саму клетку.',
      builder: b
    });

    /* рибосомы */
    b = new MB();
    var seed = 20241;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var dots = 0, tries = 0;
    var dotCol1 = C('#ffd166'), dotCol2 = C('#ffe8a3');
    while (dots < 62 && tries < 500) {
      tries++;
      var dx = (rnd() * 2 - 1) * 1.95, dy = (rnd() * 2 - 1) * 1.8, dz = (rnd() * 2 - 1) * 1.95;
      if ((dx * dx) / (1.88 * 1.88) + (dy * dy) / (1.72 * 1.72) + (dz * dz) / (1.88 * 1.88) > 1) continue;
      if (Math.hypot(dx - nucC[0], dy - nucC[1], dz - nucC[2]) < 1.12) continue;
      b.add(P.sphere(0.045 + rnd() * 0.012, 7, 5), dots % 2 ? dotCol2 : dotCol1, { position: [dx, dy, dz] });
      dots++;
    }
    b.add(P.sphere(0.055, 8, 6), dotCol1, { position: [-0.42, -0.15, 1.62] });
    b.add(P.sphere(0.05, 8, 6), dotCol2, { position: [-0.1, -0.32, 1.7] });
    parts.push({
      id: 'ribosome', name: 'Рибосомы', label: 'Рибосомы', tag: 'Белковые фабрики', color: '#ffd166',
      anchor: [-0.38, -0.12, 1.72], explode: [-0.85, -0.35, 0.95],
      desc: 'Мельчайшие немембранные органоиды из рибосомной РНК и белков. Читают матричную РНК и собирают из аминокислот молекулу белка.',
      func: 'Синтез белка по матрице мРНК.',
      fact: 'В одной клетке человека может быть до 10 миллионов рибосом. Диаметр каждой — всего 20–30 нм.',
      builder: b
    });

    /* ---- живой транспорт: везикулы от ЭПС/Гольджи к мембране (декор) ---- */
    var vesPaths = [
      { owner: 'golgi', color: '#ffd166', path: [[1.05, -0.5, 0.65], [1.45, -0.35, 0.85], [1.8, 0.0, 1.0], [2.05, 0.4, 1.05]], size: 0.06, speed: 0.12, phase: 0 },
      { owner: 'er', color: '#5eead4', path: [[-0.3, 0.45, 1.25], [-0.15, 0.85, 1.55], [0.25, 1.25, 1.85], [0.6, 1.5, 2.05]], size: 0.055, speed: 0.11, phase: 0.4 },
      { owner: 'golgi', color: '#ffb85c', path: [[0.95, -0.7, 0.6], [1.3, -0.95, 0.9], [1.7, -1.05, 1.15], [2.0, -0.95, 1.35]], size: 0.05, speed: 0.13, phase: 0.7 }
    ];
    for (var vi = 0; vi < vesPaths.length; vi++) {
      var vp = vesPaths[vi];
      parts.push(flowPart('vesicle' + vi, 'Транспортный пузырёк', vp.owner, vp.path,
        { color: vp.color, size: vp.size, speed: vp.speed, phase: vp.phase }));
    }

    return { parts: parts, animate: flowAnimate };
  }

  /* ================= ДНК ================= */
  function buildDNA() {
    var parts = [];
    var R = 1.12, bp = 26, rise = 0.235, twist = 0.60;
    var y0 = -((bp - 1) * rise) / 2;
    var seq = ['A', 'T', 'G', 'C', 'T', 'A', 'C', 'G', 'A', 'T', 'G', 'C', 'T', 'A', 'G', 'C', 'A', 'T', 'C', 'G', 'G', 'C', 'T', 'A', 'A', 'T'];
    var comp = { A: 'T', T: 'A', G: 'C', C: 'G' };
    var baseNames = { A: 'Аденин (А)', T: 'Тимин (Т)', G: 'Гуанин (Г)', C: 'Цитозин (Ц)' };
    var baseHex = { A: '#ff6b6b', T: '#5aa9ff', G: '#4ade80', C: '#facc15' };
    var baseCol = { A: C('#ff6b6b'), T: C('#5aa9ff'), G: C('#4ade80'), C: C('#facc15') };

    // остов: две цепи
    var bb = new MB();
    var s1 = [], s2 = [], nodes1 = [], nodes2 = [];
    for (var i = 0; i < bp; i++) {
      var a = i * twist, y = y0 + i * rise;
      var x1 = R * Math.cos(a), z1 = R * Math.sin(a);
      var x2 = R * Math.cos(a + Math.PI), z2 = R * Math.sin(a + Math.PI);
      s1.push([x1, y, z1]); s2.push([x2, y, z2]);
      var c1 = mixHex('#67e8f9', '#38bdf8', i / (bp - 1));
      var c2 = mixHex('#c084fc', '#f472b6', i / (bp - 1));
      bb.add(P.sphere(0.128, 10, 7), c1, { position: [x1, y, z1] });
      bb.add(P.sphere(0.128, 10, 7), c2, { position: [x2, y, z2] });
    }
    bb.add(P.tube(s1, 0.098, 10, { caps: true, colorFn: function (t) { return mixHex('#67e8f9', '#3b82f6', t); } }), null);
    bb.add(P.tube(s2, 0.098, 10, { caps: true, colorFn: function (t) { return mixHex('#c084fc', '#ec4899', t); } }), null);
    parts.push({
      id: 'backbone', name: 'Сахарно-фосфатный остов', label: 'Остов спирали', tag: 'Боковые цепи', color: '#67e8f9',
      anchor: [R * Math.cos(4 * twist) + 0.05, y0 + 4 * rise + 0.15, R * Math.sin(4 * twist) + 0.1],
      desc: 'Боковые «перила» двойной спирали из чередующихся остатков дезоксирибозы и фосфатных групп. Две цепи антипараллельны: одна идёт 5′→3′, другая — 3′→5′.',
      func: 'Каркас молекулы; задаёт направление цепи.',
      fact: 'Диаметр спирали ДНК — около 2 нм. На один виток приходится примерно 10 пар нуклеотидов.',
      builder: bb
    });

    var baseBuilders = { A: new MB(), T: new MB(), G: new MB(), C: new MB() };
    var baseAnchors = {};
    for (var j = 0; j < bp; j++) {
      var ang = j * twist, yy = y0 + j * rise;
      var p1 = [R * Math.cos(ang), yy, R * Math.sin(ang)];
      var p2 = [R * Math.cos(ang + Math.PI), yy, R * Math.sin(ang + Math.PI)];
      var mid = [(p1[0] + p2[0]) / 2, yy, (p1[2] + p2[2]) / 2];
      var b1 = seq[j], b2 = comp[b1];
      var h1 = [p1[0] + (mid[0] - p1[0]) * 0.93, yy, p1[2] + (mid[2] - p1[2]) * 0.93];
      var h2 = [p2[0] + (mid[0] - p2[0]) * 0.93, yy, p2[2] + (mid[2] - p2[2]) * 0.93];
      baseBuilders[b1].add(P.cylinder(p1, h1, 0.065, 0.06, 10, true), baseCol[b1]);
      baseBuilders[b2].add(P.cylinder(p2, h2, 0.065, 0.06, 10, true), baseCol[b2]);
      if (!baseAnchors[b1]) baseAnchors[b1] = [(p1[0] + h1[0]) / 2, yy + 0.08, (p1[2] + h1[2]) / 2];
      if (!baseAnchors[b2]) baseAnchors[b2] = [(p2[0] + h2[0]) / 2, yy + 0.08, (p2[2] + h2[2]) / 2];
    }
    var baseInfo = {
      A: {
        tag: 'Пуриновое основание',
        desc: 'Аденин — пуриновое основание из двух колец. В ДНК всегда спаривается с тимином по принципу комплементарности.',
        func: 'Образует две водородные связи с тимином.',
        fact: 'Пара А–Т соединена двумя водородными связями, а Г–Ц — тремя, поэтому богатые Г–Ц участки ДНК прочнее.'
      },
      T: {
        tag: 'Пиримидиновое основание',
        desc: 'Тимин — пиримидиновое основание из одного кольца, комплементарное аденину. В РНК его место занимает урацил.',
        func: 'Образует две водородные связи с аденином.',
        fact: 'Тимин помогает клетке замечать повреждения ДНК: он «помечен» метильной группой.'
      },
      G: {
        tag: 'Пуриновое основание',
        desc: 'Гуанин — пуриновое основание, которое соединяется с цитозином тремя водородными связями. Эта пара прочнее, чем А–Т.',
        func: 'Образует три водородные связи с цитозином.',
        fact: 'Чем больше в участке ДНК пар Г–Ц, тем выше температура, при которой он плавится (расплетается).'
      },
      C: {
        tag: 'Пиримидиновое основание',
        desc: 'Цитозин — пиримидиновое основание, комплементарное гуанину. Может метилироваться — это один из способов эпигенетической регуляции.',
        func: 'Образует три водородные связи с гуанином.',
        fact: 'В геноме человека на пары Г–Ц приходится около 41% всех пар оснований.'
      }
    };
    ['A', 'T', 'G', 'C'].forEach(function (letter) {
      parts.push({
        id: 'base' + letter, name: baseNames[letter], label: baseNames[letter].replace(/ \(.+\)/, ''), tag: baseInfo[letter].tag,
        color: baseHex[letter], anchor: baseAnchors[letter] || [0, 0, 0],
        desc: baseInfo[letter].desc, func: baseInfo[letter].func, fact: baseInfo[letter].fact,
        builder: baseBuilders[letter]
      });
    });

    /* ---- живая репликация: полимераза и локальный «пузырь» расплетания (декор) ---- */
    var axisPts = [];
    for (var fi = 0; fi < bp; fi++) axisPts.push([0, y0 + fi * rise, 0]);
    var forkMB = new MB();
    forkMB.add(P.sphere([0.5, 0.2, 0.5], 14, 10), C('#fff3b0'));
    parts.push({
      id: 'fork', name: 'Вилка репликации', glow: 1.2, opacity: 0.3, transparent: true,
      learnable: false, pickable: false, hotspots: false, flowOwner: 'backbone',
      flowPath: axisPts, flowSpeed: 0.09, flowPhase: 0, position: [0, 0, 0], builder: forkMB
    });
    parts.push(flowPart('polymerase', 'ДНК-полимераза', 'backbone', s1,
      { color: '#fff7ae', size: 0.115, speed: 0.09, phase: 0 }));

    return { parts: parts, animate: flowAnimate };
  }

  /* ================= БАКТЕРИЯ ================= */
  function buildBacteria() {
    var parts = [];

    function shellBuilder(R, color) {
      var mb = new MB();
      mb.add(P.cylinder([-1.2, 0, 0], [1.2, 0, 0], R, R, 36, false), color);
      mb.add(P.sphere(R, 36, 22), color, { position: [-1.2, 0, 0] });
      mb.add(P.sphere(R, 36, 22), color, { position: [1.2, 0, 0] });
      return mb;
    }

    parts.push({
      id: 'capsule', name: 'Капсула', label: 'Капсула', tag: 'Наружный слой', color: '#7ef0c0',
      opacity: 0.11, transparent: true, pickable: false, anchor: [-1.45, 0.82, 0.7],
      desc: 'Слизистый слой из полисахаридов снаружи клеточной стенки. Защищает бактерию от высыхания и от иммунной системы хозяина.',
      func: 'Защита и прикрепление к поверхностям.',
      fact: 'Капсула помогает болезнетворным бактериям ускользать от фагоцитов — клеток-пожирателей иммунитета.',
      builder: shellBuilder(1.23, C('#7ef0c0'))
    });
    parts.push({
      id: 'wall', name: 'Клеточная стенка', label: 'Клеточная стенка', tag: 'Оболочка', color: '#a3e635',
      opacity: 0.17, transparent: true, pickable: false, anchor: [-0.35, 0.98, 0.62],
      desc: 'Прочный слой из муреина (пептидогликана). Придаёт клетке форму и защищает её от разрыва из-за осмотического давления.',
      func: 'Форма и прочность клетки.',
      fact: 'Пенициллин мешает бактериям строить клеточную стенку — и клетка лопается. У человека такой стенки нет.',
      builder: shellBuilder(1.13, C('#a3e635'))
    });
    parts.push({
      id: 'bactMembrane', name: 'Плазматическая мембрана', label: 'Мембрана', tag: 'Мембрана', color: '#22d3ee',
      opacity: 0.26, transparent: true, pickable: false, anchor: [0.65, 0.86, 0.66],
      desc: 'Тонкая полупроницаемая оболочка, которая регулирует поступление веществ в клетку и выведение наружу.',
      func: 'Транспорт веществ и клеточное дыхание.',
      fact: 'Дыхание у бактерий идёт прямо на мембране: митохондрий у них нет.',
      builder: shellBuilder(1.04, C('#22d3ee'))
    });

    /* нуклеоид */
    var b = new MB(), npts = [], N = 110;
    for (var i = 0; i < N; i++) {
      var u = i / N * Math.PI * 2;
      var nx = 0.95 * Math.cos(u) + 0.18 * Math.cos(3 * u + 0.5) - 0.05;
      var ny = 0.42 * Math.sin(u) * (0.8 + 0.35 * Math.cos(2 * u + 0.3)) + 0.16 * Math.sin(3 * u + 1.0);
      var nz = 0.55 * Math.sin(2 * u + 0.4) + 0.18 * Math.sin(3 * u + 1.7);
      npts.push([nx, ny, nz]);
    }
    b.add(P.tube(npts, 0.068, 9, {
      closed: true, colorFn: function (t) { return mixHex('#fb7185', '#f97316', 0.5 + 0.5 * Math.sin(t * Math.PI * 4)); }
    }), null);
    parts.push({
      id: 'nucleoid', name: 'Нуклеоид', label: 'Нуклеоид (ДНК)', tag: 'Наследственный материал', color: '#fb7185',
      anchor: [0.15, 0.28, 0.62],
      desc: 'Кольцевая молекула ДНК, лежащая прямо в цитоплазме. Она не окружена ядерной мембраной — это главное отличие прокариот.',
      func: 'Хранение генетической информации.',
      fact: 'ДНК бактерии обычно представляет собой одну кольцевую молекулу, а не несколько линейных хромосом, как у человека.',
      builder: b
    });

    /* плазмиды */
    b = new MB();
    var plasmids = [
      { c: [-0.85, -0.42, 0.42], r: 0.21, ax: [0.2, 1, 0.3] },
      { c: [0.55, 0.48, -0.42], r: 0.18, ax: [1, 0.3, 0.2] },
      { c: [0.95, -0.35, 0.42], r: 0.16, ax: [0.1, 0.2, 1] }
    ];
    for (var pl = 0; pl < plasmids.length; pl++) {
      var pp = ringPoints(plasmids[pl].c, plasmids[pl].r, plasmids[pl].ax, 36);
      b.add(P.tube(pp, 0.036, 7, { closed: true }), C('#f472b6'));
    }
    parts.push({
      id: 'plasmid', name: 'Плазмиды', label: 'Плазмиды', tag: 'Дополнительная ДНК', color: '#f472b6',
      anchor: [-0.85, -0.24, 0.6],
      desc: 'Небольшие кольцевые молекулы ДНК, не связанные с основным геномом. Часто несут гены устойчивости к антибиотикам.',
      func: 'Обмен полезными генами между бактериями.',
      fact: 'Плазмиды могут передаваться от одной бактерии к другой — так устойчивость к антибиотикам распространяется очень быстро.',
      builder: b
    });

    /* рибосомы */
    b = new MB();
    var seed = 7719;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var cnt = 0, tries = 0, cA = C('#fde047'), cB = C('#fef08a');
    while (cnt < 78 && tries < 700) {
      tries++;
      var rx = (rnd() * 2 - 1) * 1.72, ry = (rnd() * 2 - 1) * 0.86, rz = (rnd() * 2 - 1) * 0.86;
      var lim = 0.86 * (1 - Math.pow(Math.max(0, (Math.abs(rx) - 0.9) / 1.0), 2) * 0.55);
      if (ry * ry + rz * rz > lim * lim) continue;
      b.add(P.sphere(0.042 + rnd() * 0.01, 7, 5), cnt % 2 ? cB : cA, { position: [rx, ry, rz] });
      cnt++;
    }
    parts.push({
      id: 'bactRibo', name: 'Рибосомы', label: 'Рибосомы', tag: 'Синтез белка', color: '#fde047',
      anchor: [-0.55, -0.68, 0.5],
      desc: 'Мелкие рибонуклеопротеидные частицы в цитоплазме, где идёт сборка белков.',
      func: 'Синтез белка.',
      fact: 'Бактериальные рибосомы (70S) отличаются от человеческих (80S) — на этом основано действие многих антибиотиков.',
      builder: b
    });

    /* пили */
    b = new MB();
    var piliAnchor = null;
    for (var pk = 0; pk < 34; pk++) {
      var ang = pk * 2.39996 + 0.4, px = -1.05 + (pk / 33) * 2.1;
      if (pk === 0) { ang = 0.95; px = -0.15; }
      var dxr = 0, dyr = Math.cos(ang), dzr = Math.sin(ang);
      var len = 0.28 + 0.24 * ((pk * 0.618) % 1);
      if (pk === 0) { len = 0.52; }
      var p0 = [px, dyr * 1.18, dzr * 1.18];
      var p1 = [px + len * 0.14 * Math.sin(pk * 1.3), dyr * (1.18 + len * 0.55), dzr * (1.18 + len * 0.55)];
      var p2 = [px + len * 0.28 * Math.sin(pk * 1.3 + 0.5), dyr * (1.18 + len), dzr * (1.18 + len)];
      b.add(P.tube([p0, p1, p2], 0.025, 5, { radiusFn: function (t) { return 0.028 - 0.01 * t; }, caps: false }), C('#c4b5fd'));
      if (pk === 0) piliAnchor = [p2[0], p2[1] + 0.06, p2[2] + 0.06];
    }
    parts.push({
      id: 'pili', name: 'Пили (ворсинки)', label: 'Пили', tag: 'Поверхностные выросты', color: '#c4b5fd',
      anchor: piliAnchor || [-0.1, 1.75, 0.6],
      desc: 'Короткие белковые волоски на поверхности. Помогают прикрепляться к поверхностям и другим клеткам; особые половые пили участвуют в обмене ДНК.',
      func: 'Прикрепление и обмен ДНК.',
      fact: 'Пили помогают бактериям собираться в биоплёнки — устойчивые сообщества, которые трудно уничтожить.',
      builder: b
    });

    /* жгутики */
    b = new MB();
    for (var f = 0; f < 2; f++) {
      var fpts = [], turns = 2.3, flen = 3.0, baseY = f ? -0.15 : 0.15;
      for (var k = 0; k <= 66; k++) {
        var t = k / 66;
        var amp = 0.04 + 0.36 * Math.min(1, t * 2.4);
        var phase = f * Math.PI + t * turns * 2 * Math.PI;
        fpts.push([-2.2 - t * flen, baseY * (1 - 0.55 * t) + amp * Math.sin(phase), amp * Math.cos(phase)]);
      }
      (function (ff) {
        b.add(P.tube(fpts, 0.048, 8, {
          radiusFn: function (t) { return 0.06 - 0.022 * t; }, caps: true,
          colorFn: function (t) { return mixHex('#7dd3fc', '#a78bfa', 0.15 + 0.75 * t + (ff ? 0.1 : 0)); }
        }), null);
      })(f);
    }
    parts.push({
      id: 'flagella', name: 'Жгутики', label: 'Жгутики', tag: 'Движение', color: '#7dd3fc',
      anchor: [-4.15, 0.52, 0.25],
      desc: 'Длинные спиральные выросты из белка флагеллина. Вращаясь, как пропеллер, они двигают бактерию в жидкой среде.',
      func: 'Передвижение в жидкости.',
      fact: 'Жгутик бактерии вращается со скоростью до 100 оборотов в секунду — быстрее многих электромоторов.',
      builder: b
    });

    return {
      parts: parts,
      animate: function (rts, time) {
        for (var i = 0; i < rts.length; i++) if (rts[i].def.id === 'flagella') rts[i].rot[0] = time * 5.2;
      }
    };
  }

  /* ================= НЕЙРОН ================= */
  function buildNeuron() {
    var parts = [];
    var somaX = -2.7;

    /* сома */
    var b = new MB(), scol = C('#38bdf8');
    b.add(P.sphere(0.92, 30, 20), scol, { position: [somaX, 0, 0] });
    var bumps = [[-0.68, 0.48, 0.05, 0.3], [-0.76, -0.36, 0.1, 0.29], [-0.25, 0.78, -0.05, 0.27], [-0.2, -0.76, 0.05, 0.27], [0.78, 0, 0, 0.3]];
    for (var bi = 0; bi < bumps.length; bi++) {
      b.add(P.sphere(bumps[bi][3], 16, 10), scol, { position: [somaX + bumps[bi][0], bumps[bi][1], bumps[bi][2]] });
    }
    parts.push({
      id: 'soma', name: 'Тело нейрона (сома)', label: 'Тело нейрона', tag: 'Центр клетки', color: '#38bdf8',
      opacity: 0.72, transparent: true, pickable: true, anchor: [somaX + 0.1, 0.86, 0.35],
      desc: 'Клеточное тело с ядром и органоидами. Здесь синтезируются белки и вещества, необходимые для передачи сигналов.',
      func: 'Обмен веществ и обработка сигналов.',
      fact: 'На теле и дендритах одного нейрона могут сходиться тысячи синапсов от других клеток.',
      builder: b
    });

    /* ядро */
    b = new MB();
    b.add(P.sphere(0.42, 22, 16), C('#a78bfa'), { position: [somaX + 0.08, 0.05, 0.12] });
    b.add(P.sphere(0.15, 14, 10), C('#f0abfc'), { position: [somaX + 0.16, 0.12, 0.3] });
    parts.push({
      id: 'neurNucleus', name: 'Ядро нейрона', label: 'Ядро', tag: 'Генетический центр', color: '#a78bfa',
      anchor: [somaX + 0.2, 0.25, 0.58],
      desc: 'Хранит ДНК нейрона. У зрелых нейронов оно уже не делится, но активно управляет синтезом белков.',
      func: 'Управление жизнедеятельностью клетки.',
      fact: 'Нейроны — одни из самых долгоживущих клеток: многие живут столько же, сколько человек.',
      builder: b
    });

    /* дендриты */
    b = new MB();
    var dA = C('#67e8f9'), dB = C('#3b82f6');
    function branch(ctrl, r0, r1) {
      var pts = P.smooth(ctrl, 7);
      var cc = mixHex('#67e8f9', '#3b82f6', 0.25);
      b.add(P.tube(pts, 1, 9, {
        caps: true, radiusFn: function (t) { return r0 + (r1 - r0) * t; },
        colorFn: function (t) { return mixC(dA, dB, t); }
      }), null);
    }
    branch([[somaX - 0.65, 0.45, 0.05], [-4.0, 0.95, 0.2], [-4.55, 1.3, 0.15], [-5.05, 1.5, 0.1]], 0.115, 0.03);
    branch([[-4.0, 0.95, 0.2], [-4.25, 1.55, 0.1], [-4.55, 1.95, 0.15], [-4.9, 2.05, 0.1]], 0.07, 0.02);
    branch([[-4.55, 1.3, 0.15], [-4.95, 1.25, 0.05], [-5.28, 1.08, 0.1]], 0.045, 0.018);
    branch([[somaX - 0.76, -0.36, 0.1], [-4.15, -0.65, 0.2], [-4.8, -0.6, 0.15], [-5.35, -0.45, 0.1]], 0.11, 0.03);
    branch([[-4.15, -0.65, 0.2], [-4.55, -1.15, 0.2], [-4.95, -1.35, 0.15], [-5.4, -1.5, 0.1]], 0.065, 0.02);
    branch([[somaX - 0.25, 0.78, -0.05], [-3.15, 1.45, 0.05], [-3.45, 1.95, 0.0], [-3.75, 2.25, 0.05]], 0.09, 0.028);
    branch([[-3.15, 1.45, 0.05], [-2.75, 1.85, 0.1], [-2.55, 2.2, 0.05]], 0.055, 0.02);
    branch([[somaX - 0.2, -0.76, 0.05], [-3.05, -1.35, 0.1], [-3.3, -1.8, 0.05], [-3.6, -2.1, 0.1]], 0.085, 0.025);
    branch([[somaX - 0.4, 0.1, -0.55], [-3.7, 0.35, -1.1], [-4.1, 0.2, -1.55]], 0.075, 0.025);
    branch([[-3.7, 0.35, -1.1], [-4.0, 0.85, -1.35], [-4.3, 0.95, -1.55]], 0.05, 0.018);
    parts.push({
      id: 'dendrites', name: 'Дендриты', label: 'Дендриты', tag: 'Приём сигналов', color: '#22d3ee',
      anchor: [-4.2, 1.42, 0.3],
      desc: 'Ветвящиеся отростки, которые принимают сигналы от других нейронов и передают их к телу клетки.',
      func: 'Приём сигналов и проведение их к соме.',
      fact: 'У некоторых нейронов мозжечка дендритное дерево так разветвлено, что принимает до 200 000 сигналов.',
      builder: b
    });

    function axonY(x) { var t = (x + 1.85) / 6.7; return 0.12 * Math.sin(Math.PI * Math.max(0, Math.min(1, t))); }

    /* аксон */
    b = new MB();
    var apts = [];
    for (var ai = 0; ai <= 18; ai++) {
      var ax = -1.85 + ai / 18 * 6.7;
      apts.push([ax, axonY(ax), 0]);
    }
    b.add(P.tube(apts, 1, 12, {
      caps: true, radiusFn: function (t) { return 0.16 - 0.085 * t; },
      colorFn: function (t) { return mixHex('#93c5fd', '#60a5fa', t); }
    }), null);
    parts.push({
      id: 'axon', name: 'Аксон', label: 'Аксон', tag: 'Передача сигнала', color: '#60a5fa',
      anchor: [-0.72, 0.02, 0.22],
      desc: 'Один длинный отросток, по которому нервный импульс идёт от тела клетки к другим клеткам.',
      func: 'Проведение импульса от сомы к окончаниям.',
      fact: 'Самые длинные аксоны человека тянутся от спинного мозга до мышц стопы — больше метра.',
      builder: b
    });

    /* миелиновая оболочка */
    b = new MB();
    var segs = 7, xStart = -1.45, xEnd = 4.65, pitch = (xEnd - xStart) / segs;
    for (var si = 0; si < segs; si++) {
      var cx = xStart + pitch * (si + 0.5), cy = axonY(cx) + 0.02;
      var mc = mixHex('#fde68a', '#f59e0b', si / (segs - 1));
      b.append(capsuleMB([cx - 0.125, cy, 0], [cx + 0.125, cy, 0], 0.235, mc, 18));
      b.add(P.sphere([0.11, 0.065, 0.085], 10, 7), C('#d97706'), { position: [cx + 0.03, cy + 0.22, 0.06] });
    }
    parts.push({
      id: 'myelin', name: 'Миелиновая оболочка', label: 'Миелиновая оболочка', tag: 'Изоляция', color: '#fbbf24',
      anchor: [1.6, 0.52, 0.25],
      desc: 'Жировые «муфты» из мембран шванновских клеток, покрывающие аксон. Между соседними муфтами остаются открытые участки — перехваты Ранвье.',
      func: 'Изоляция аксона и ускорение импульса.',
      fact: 'Импульс «перепрыгивает» от перехвата к перехвату — это сальтаторное проведение, оно разгоняет сигнал до 120 м/с.',
      builder: b
    });

    /* окончания аксона */
    b = new MB();
    var tA = C('#f472b6'), tB = C('#fb7185');
    function term(ctrl, r0, r1) {
      var pts = P.smooth(ctrl, 6);
      b.add(P.tube(pts, 1, 8, { caps: true, radiusFn: function (t) { return r0 + (r1 - r0) * t; }, colorFn: function (t) { return mixC(tA, tB, t); } }), null);
    }
    function bulb(p, r) {
      b.add(P.sphere(r, 14, 10), C('#fb7185'), { position: p });
      b.add(P.sphere(r * 0.38, 8, 6), C('#fecdd3'), { position: [p[0] + r * 0.35, p[1] + r * 0.35, p[2] + r * 0.45] });
    }
    term([[4.82, axonY(4.82), 0], [5.2, 0.14, 0.08], [5.5, 0.42, 0.12]], 0.085, 0.035); bulb([5.56, 0.48, 0.12], 0.15);
    term([[5.36, 0.32, 0.1], [5.65, 0.28, 0.06], [5.82, 0.27, 0.05]], 0.045, 0.025); bulb([5.86, 0.27, 0.05], 0.095);
    term([[4.82, axonY(4.82), 0], [5.25, 0.02, 0.0], [5.65, 0.07, 0.04]], 0.085, 0.035); bulb([5.72, 0.08, 0.04], 0.14);
    term([[5.5, 0.05, 0.03], [5.72, -0.04, 0.0], [5.9, -0.13, -0.02]], 0.045, 0.025); bulb([5.95, -0.14, -0.02], 0.09);
    term([[4.82, axonY(4.82), 0], [5.2, -0.12, -0.06], [5.48, -0.42, -0.1]], 0.085, 0.035); bulb([5.54, -0.48, -0.1], 0.15);
    term([[5.34, -0.32, -0.08], [5.6, -0.34, -0.1], [5.78, -0.35, -0.12]], 0.045, 0.025); bulb([5.83, -0.35, -0.12], 0.09);
    parts.push({
      id: 'terminals', name: 'Окончания аксона (синапсы)', label: 'Окончания аксона', tag: 'Выход сигнала', color: '#fb7185',
      anchor: [5.56, 0.62, 0.22],
      desc: 'Разветвлённые окончания с пузырьками нейромедиаторов. Здесь электрический сигнал превращается в химический и передаётся следующей клетке.',
      func: 'Передача сигнала другому нейрону или клетке-мишени.',
      fact: 'В синапсе импульс заставляет пузырьки выделить молекулы-нейромедиаторы в щель шириной всего 20–40 нм.',
      builder: b
    });

    /* нервные импульсы (декоративные, не изучаются) */
    for (var pi = 0; pi < 3; pi++) {
      var pb = new MB();
      pb.add(P.sphere(0.105, 16, 10), C('#fff7ae'));
      parts.push({
        id: 'pulse' + pi, name: 'Нервный импульс', pulseIndex: pi, glow: 1.7, learnable: false,
        pickable: false, hotspots: false, position: [-1.3, 0.3, 0.06], builder: pb
      });
    }

    return {
      parts: parts,
      animate: function (rts, time) {
        for (var i = 0; i < rts.length; i++) {
          var rt = rts[i];
          if (rt.def.pulseIndex === undefined) continue;
          var u = ((time * 0.42 + rt.def.pulseIndex / 3) % 1 + 1) % 1;
          var x = -1.35 + u * 6.25;
          rt.pos[0] = x; rt.pos[1] = axonY(Math.min(x, 4.85)) + 0.30; rt.pos[2] = 0.05;
        }
      }
    };
  }

  /* ================= БАКТЕРИОФАГ ================= */
  function icosaPrim(radius, colA, colB) {
    var t = (1 + Math.sqrt(5)) / 2;
    var raw = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    var v = raw.map(function (p) { return E.math.norm3(p).map(function (c) { return c * radius; }); });
    var faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    var pos = [], nor = [], idx = [], colors = [];
    for (var f = 0; f < faces.length; f++) {
      var a = v[faces[f][0]], b = v[faces[f][1]], c = v[faces[f][2]];
      var n = E.math.cross3(E.math.sub3(b, a), E.math.sub3(c, a));
      var cen = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      if (E.math.dot3(n, cen) < 0) { var tmp = b; b = c; c = tmp; n = [-n[0], -n[1], -n[2]]; }
      n = E.math.norm3(n);
      var tt = Math.max(0, Math.min(1, (cen[1] / radius + 1) / 2));
      var base = mixC(colA, colB, 1 - tt);
      var fac = 0.84 + 0.24 * (((f * 7) % 5) / 4);
      var col = [Math.min(1, base[0] * fac), Math.min(1, base[1] * fac), Math.min(1, base[2] * fac)];
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      nor.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
      colors.push(col, col, col);
      var bi = f * 3; idx.push(bi, bi + 1, bi + 2);
    }
    return { pos: pos, nor: nor, idx: idx, colors: colors };
  }

  function buildVirus() {
    var parts = [];

    /* капсид */
    var b = new MB();
    var ico = icosaPrim(1.1, C('#5eead4'), C('#818cf8'));
    b.add(ico, null, { position: [0, 1.35, 0], rotation: [0.25, 0.35, 0.1] });
    parts.push({
      id: 'capsid', name: 'Капсид (головка)', label: 'Капсид', tag: 'Белковая оболочка', color: '#5eead4',
      opacity: 0.62, transparent: true, pickable: true, anchor: [-0.72, 1.82, 0.48],
      desc: 'Икосаэдрическая головка из белковых молекул-капсомеров. Защищает генетический материал и помогает вирусу прикрепиться к бактерии.',
      func: 'Защита генома и доставка его в клетку-хозяина.',
      fact: 'Головка многих фагов устроена как двадцатигранник — икосаэдр: такая форма прочна и экономична.',
      builder: b
    });

    /* геном */
    b = new MB();
    var gpts = [], GN = 80;
    for (var i = 0; i < GN; i++) {
      var u = i / GN * Math.PI * 2;
      gpts.push([
        0.54 * Math.cos(u) + 0.16 * Math.cos(3 * u + 0.4),
        1.35 + 0.42 * Math.sin(u) * (0.7 + 0.3 * Math.cos(2 * u)),
        0.46 * Math.sin(2 * u + 0.5) + 0.14 * Math.sin(3 * u + 0.9)
      ]);
    }
    b.add(P.tube(gpts, 0.06, 8, { closed: true, colorFn: function (t) { return mixHex('#fb923c', '#f43f5e', 0.5 + 0.5 * Math.sin(t * Math.PI * 4)); } }), null);
    parts.push({
      id: 'genome', name: 'Геном (ДНК)', label: 'ДНК', tag: 'Наследственный материал', color: '#fb923c',
      anchor: [0.1, 1.12, 0.58],
      desc: 'Внутри головки плотно упакована молекула ДНК. У бактериофагов она часто линейная и содержит гены, нужные для сборки новых вирусов.',
      func: 'Хранит программу производства новых вирусов.',
      fact: 'Геном фага впрыскивается в бактерию как шприц: головка остаётся снаружи, а ДНК оказывается внутри.',
      builder: b
    });

    /* хвостовой чехол */
    b = new MB();
    b.add(P.cylinder([0, 0.36, 0], [0, 0.2, 0], 0.3, 0.36, 24, true), C('#a78bfa'));
    b.add(P.cylinder([0, 0.2, 0], [0, -1.14, 0], 0.2, 0.2, 24, true), C('#818cf8'));
    var helix = [];
    for (var h = 0; h <= 90; h++) {
      var ht = h / 90, ha = ht * 4 * Math.PI * 2;
      helix.push([Math.cos(ha) * 0.21, 0.13 - ht * 1.2, Math.sin(ha) * 0.21]);
    }
    b.add(P.tube(helix, 0.03, 6, { caps: true }), C('#c7d2fe'));
    parts.push({
      id: 'sheath', name: 'Хвостовой чехол', label: 'Хвостовой чехол', tag: 'Молекулярный шприц', color: '#818cf8',
      anchor: [0.28, -0.42, 0.34],
      desc: 'Полый белковый цилиндр между головкой и базальной пластинкой. При заражении он сокращается и проталкивает ДНК через оболочку бактерии.',
      func: 'Проводит ДНК в клетку бактерии.',
      fact: 'Хвост бактериофага T4 работает как молекулярный шприц: при заражении чехол сжимается почти вдвое.',
      builder: b
    });

    /* базальная пластинка */
    b = new MB();
    b.add(P.cylinder([0, -1.13, 0], [0, -1.29, 0], 0.57, 0.5, 6, true), C('#c084fc'));
    for (var sk = 0; sk < 6; sk++) {
      var sa = sk * Math.PI / 3, sx = Math.cos(sa) * 0.48, sz = Math.sin(sa) * 0.48;
      b.add(P.cylinder([sx, -1.29, sz], [sx * 1.22, -1.46, sz * 1.22], 0.055, 0.015, 8, true), C('#e879f9'));
    }
    parts.push({
      id: 'baseplate', name: 'Базальная пластинка', label: 'Базальная пластинка', tag: 'Якорь и спусковой крючок', color: '#c084fc',
      anchor: [-0.46, -1.2, 0.3],
      desc: 'Шестиугольная площадка внизу хвоста с шипами. Служит якорем и «кнопкой запуска»: после прикрепления запускает сокращение чехла.',
      func: 'Прикрепление к бактерии и запуск заражения.',
      fact: 'Базальная пластинка узнаёт подходящую бактерию по молекулам на её поверхности.',
      builder: b
    });

    /* хвостовые волокна */
    b = new MB();
    for (var lk = 0; lk < 6; lk++) {
      var la = lk * Math.PI / 3 + Math.PI / 6, ca = Math.cos(la), sn = Math.sin(la);
      var ctrl = [
        [ca * 0.42, -1.28, sn * 0.42],
        [ca * 0.8, -1.5, sn * 0.8],
        [ca * 1.02, -1.9, sn * 1.02],
        [ca * 1.32, -2.25, sn * 1.32],
        [ca * 1.52, -2.66, sn * 1.52]
      ];
      var lpts = P.smooth(ctrl, 5);
      b.add(P.tube(lpts, 1, 8, {
        caps: true, radiusFn: function (t) { return 0.06 - 0.028 * t; },
        colorFn: function (t) { return mixHex('#f0abfc', '#67e8f9', t); }
      }), null);
      b.add(P.sphere(0.085, 12, 8), C('#f0abfc'), { position: [ca * 1.02, -1.9, sn * 1.02] });
      b.add(P.sphere(0.078, 12, 8), C('#67e8f9'), { position: [ca * 1.52, -2.66, sn * 1.52] });
    }
    parts.push({
      id: 'fibers', name: 'Хвостовые волокна', label: 'Хвостовые волокна', tag: 'Поиск хозяина', color: '#f0abfc',
      anchor: [0.95, -1.97, 0.62],
      desc: 'Шесть гибких «лапок», которыми фаг сначала касается бактерии и закрепляется на ней.',
      func: 'Поиск и узнавание бактерии-хозяина.',
      fact: 'Волокна распознают рецепторы на поверхности бактерии — поэтому фаг атакует только определённые виды.',
      builder: b
    });

    /* ---- волна 13, п.208: жизненный цикл вируса ----
       Цикл ~9 с: присоединение → внедрение (ДНК уходит вниз) → сборка (новые частицы) → выход.
       Декоративные частицы learnable/pickable выключены — счётчик структур не задет. */

    /* бактерия-хозяин внизу сцены */
    var hostB = new MB();
    hostB.add(P.superellipsoid([1.7, 0.75, 1.25], 0.6, 0.6, 30, 20), C('#a3e635'));
    parts.push({
      id: 'hostcell', name: 'Бактерия-хозяин', label: 'Хозяин', tag: 'Мишень фага', color: '#a3e635',
      position: [0, -3.1, 0], opacity: 0.3, transparent: true, pickable: false, hotspots: false, learnable: false,
      anchor: [0, -3.1, 0.8],
      desc: 'Бактерия, которую атакует фаг. Волокна узнают рецепторы на её поверхности — и запускается заражение.',
      func: 'Поставщик ресурсов для сборки новых вирусов.',
      fact: 'Фаги узкоспецифичны: каждый атакует только «свои» штаммы бактерий — по рецепторам на поверхности.',
      builder: hostB
    });

    /* фазы цикла: 0–0.25 присоединение, 0.25–0.5 внедрение, 0.5–0.75 сборка, 0.75–1 выход */
    var CYCLE = 9; /* секунд на полный цикл */

    /* ДНК, впрыскиваемая в бактерию: растёт вниз во время внедрения */
    var injB = new MB();
    var injPts = [];
    for (var ij = 0; ij <= 24; ij++) {
      var it = ij / 24;
      injPts.push([0.12 * Math.sin(it * 12), -1.3 - it * 1.5, 0.12 * Math.cos(it * 12)]);
    }
    injB.add(P.tube(injPts, 0.05, 6, { caps: true }), C('#fb923c'));
    parts.push({
      id: 'inject', name: 'Внедрение генома', label: 'Внедрение', tag: 'Фаза цикла', color: '#fb923c',
      glow: 1.5, learnable: false, pickable: false, hotspots: false,
      desc: 'Фаза внедрения: чехол сокращается, и ДНК фага впрыскивается внутрь бактерии.',
      func: 'Доставка вирусного генома в клетку-хозяина.',
      builder: injB
    });

    /* собирающиеся новые фаги внутри бактерии */
    var assemB = new MB();
    for (var ai = 0; ai < 3; ai++) {
      var ap = [[-0.7, -3.0, 0.3], [0.5, -3.25, -0.3], [0.05, -2.85, -0.6]][ai];
      assemB.add(icosaPrim(0.3, C('#5eead4'), C('#818cf8')), null, { position: ap });
      assemB.add(P.cylinder([ap[0], ap[1] - 0.3, ap[2]], [ap[0], ap[1] - 0.55, ap[2]], 0.07, 0.07, 10, true), C('#818cf8'));
    }
    parts.push({
      id: 'assemble', name: 'Сборка новых фагов', label: 'Сборка', tag: 'Фаза цикла', color: '#5eead4',
      glow: 1.4, learnable: false, pickable: false, hotspots: false,
      desc: 'Фаза сборки: клетка-хозяин по вирусной инструкции производит детали, из которых собираются новые фаги.',
      func: 'Производство новых вирусных частиц силами клетки.',
      builder: assemB
    });

    /* выходящие фаги — разлетаются от бактерии */
    var exitB = new MB();
    for (var ei = 0; ei < 3; ei++) {
      var ep = [[-1.9, -2.6, 0.9], [1.7, -2.8, -0.8], [0.3, -2.4, -1.4]][ei];
      exitB.add(icosaPrim(0.26, C('#5eead4'), C('#818cf8')), null, { position: ep });
      exitB.add(P.cylinder([ep[0], ep[1] - 0.26, ep[2]], [ep[0], ep[1] - 0.48, ep[2]], 0.06, 0.06, 10, true), C('#818cf8'));
    }
    parts.push({
      id: 'exit', name: 'Выход потомства', label: 'Выход', tag: 'Фаза цикла', color: '#67e8f9',
      glow: 1.4, learnable: false, pickable: false, hotspots: false,
      desc: 'Фаза выхода: клетка разрушается, и новые фаги выходят наружу искать следующих хозяев.',
      func: 'Распространение новых вирусных частиц.',
      builder: exitB
    });

    return {
      parts: parts,
      animate: function (rts, time) {
        var u = (time / CYCLE) % 1; /* фаза цикла 0..1 */
        var vis = {};
        for (var i = 0; i < rts.length; i++) vis[rts[i].def.id] = rts[i];
        /* внедрение: видно во 2-й фазе, ДНК «растёт» вниз */
        if (vis.inject) {
          var inj = vis.inject;
          var kIn = u < 0.25 ? 0 : (u < 0.5 ? (u - 0.25) / 0.25 : 0);
          inj.visGoal = kIn > 0.02 ? 1 : 0;
          var grow = 0.15 + 0.85 * kIn;
          inj.scale[1] = grow;
          inj.pos[1] = -1.3 * (1 - grow) * 0.5;
        }
        /* сборка: 3-я фаза */
        if (vis.assemble) {
          var as = vis.assemble;
          var kAs = u < 0.5 ? 0 : (u < 0.75 ? (u - 0.5) / 0.25 : 0);
          as.visGoal = kAs > 0.05 ? 1 : 0;
          var sAs = 0.3 + 0.7 * kAs;
          as.scale[0] = sAs; as.scale[1] = sAs; as.scale[2] = sAs;
        }
        /* выход: 4-я фаза, частицы разлетаются */
        if (vis.exit) {
          var ex = vis.exit;
          var kEx = u < 0.75 ? 0 : (u - 0.75) / 0.25;
          ex.visGoal = kEx > 0.05 ? 1 : 0;
          var drift = 0.4 * kEx;
          ex.pos[0] = drift; ex.pos[1] = drift * 0.6; ex.pos[2] = -drift * 0.5;
          var sEx = 0.5 + 0.5 * kEx;
          ex.scale[0] = sEx; ex.scale[1] = sEx; ex.scale[2] = sEx;
        }
        /* лёгкое «дыхание» капсида в фазе присоединения — фаг «целятся» */
        if (vis.capsid) {
          var cp = vis.capsid;
          var kAt = u < 0.25 ? 1 - u * 4 : 0; /* 1 → 0 в первой фазе */
          var bob = Math.sin(time * 2.2) * 0.05 * kAt;
          cp.pos[1] = (cp.def.position ? cp.def.position[1] : 0) + bob;
        }
      }
    };
  }

  /* ================= РАСТИТЕЛЬНАЯ КЛЕТКА ================= */
  function buildPlantCell() {
    var parts = [];
    var vacC = [0.15, 0.08, -0.05];

    /* клеточная стенка */
    var wallB = new MB();
    wallB.add(P.superellipsoid([2.2, 2.06, 2.2], 0.42, 0.42, 42, 28), C('#9ccc65'));
    parts.push({
      id: 'pwall', name: 'Клеточная стенка', label: 'Клеточная стенка', tag: 'Жёсткая оболочка', color: '#9ccc65',
      opacity: 0.19, transparent: true, pickable: false, anchor: [1.6, 1.52, 1.3],
      desc: 'Плотный слой из целлюлозы снаружи мембраны. Придаёт клетке форму, защищает её и выдерживает давление изнутри.',
      func: 'Механическая опора и защита клетки.',
      fact: 'Клеточная стенка растений состоит в основном из целлюлозы — самого распространённого органического вещества на Земле.',
      builder: wallB
    });

    /* мембрана */
    var memB = new MB();
    memB.add(P.superellipsoid([2.04, 1.9, 2.04], 0.5, 0.5, 38, 26), C('#2dd4bf'));
    parts.push({
      id: 'pmembrane', name: 'Плазматическая мембрана', label: 'Мембрана', tag: 'Полупроницаемый барьер', color: '#2dd4bf',
      opacity: 0.13, transparent: true, pickable: false, anchor: [-1.45, 1.42, 1.22],
      desc: 'Тонкая липидная оболочка под клеточной стенкой. Избирательно пропускает воду и вещества, поддерживает связь клетки со средой.',
      func: 'Транспорт веществ и граница клетки.',
      fact: 'Мембрана растительной клетки прижата к стенке, а у животной клетки стенки нет вовсе.',
      builder: memB
    });

    /* центральная вакуоль */
    var vacB = new MB();
    vacB.add(P.superellipsoid([1.34, 1.2, 1.34], 0.55, 0.55, 34, 24), C('#38bdf8'));
    parts.push({
      id: 'vacuole', name: 'Центральная вакуоль', label: 'Вакуоль', tag: 'Резервуар клетки', color: '#38bdf8',
      position: vacC.slice(), opacity: 0.22, transparent: true, pickable: false, anchor: [1.0, 0.95, 0.9],
      explode: [0.55, 0.35, 0.35],
      desc: 'Огромный пузырёк с клеточным соком, заполненный водой, сахарами, солями и пигментами. Занимает до 90% объёма зрелой растительной клетки.',
      func: 'Запас воды и веществ, тургорное давление.',
      fact: 'Именно давление вакуоли делает травянистые растения упругими: потеря воды — и клетки теряют тургор, листья вянут.',
      builder: vacB
    });

    /* ядро */
    var nucB = new MB();
    nucB.add(P.sphere(0.54, 26, 18), C('#a78bfa'));
    nucB.add(P.sphere(0.19, 14, 10), C('#f0abfc'), { position: [0.16, 0.12, 0.2] });
    parts.push({
      id: 'pnucleus', name: 'Ядро', label: 'Ядро', tag: 'Управляющий центр', color: '#a78bfa',
      position: [-1.42, -1.02, 0.62], anchor: [0.05, 0.56, 0.16], explode: [-0.65, -0.7, 0.5],
      desc: 'Хранит ДНК и управляет работой клетки. У растительной клетки ядро обычно оттеснено к краю большой вакуолью.',
      func: 'Хранение наследственной информации и регуляция.',
      fact: 'В клетках растений ядро часто выглядит как прозрачный «пузырёк» у стенки — вакуоль занимает почти всё место.',
      builder: nucB
    });

    /* хлоропласты */
    var chB = new MB();
    var lens = new MB();
    lens.add(P.sphere([0.62, 0.24, 0.39], 24, 14), C('#4ade80'));
    for (var gi = -2; gi <= 2; gi++) {
      lens.add(P.sphere([0.11, 0.035, 0.13], 10, 7), C('#15803d'), { position: [gi * 0.2, 0.2, gi % 2 ? 0.1 : -0.08] });
    }
    var chPos = [
      { p: [1.45, 0.95, 0.62], r: [0.2, 0.7, 0.1] },
      { p: [-0.9, 1.38, -0.78], r: [-0.3, -0.4, 0.5] },
      { p: [0.2, -1.38, 1.18], r: [0.5, 0.2, -0.4] },
      { p: [1.5, -0.72, -1.0], r: [0.1, -0.8, 0.6] },
      { p: [-1.62, 0.3, -0.9], r: [0.7, 0.3, 0.2] },
      { p: [0.8, 1.42, -1.08], r: [-0.4, 0.9, -0.2] },
      { p: [-0.6, -1.45, -0.9], r: [0.3, -0.3, 0.8] }
    ];
    for (var ci = 0; ci < chPos.length; ci++) {
      chB.append(lens, { position: chPos[ci].p, rotation: chPos[ci].r });
    }
    parts.push({
      id: 'chloroplast', name: 'Хлоропласты', label: 'Хлоропласты', tag: 'Фотосинтез', color: '#4ade80',
      anchor: [1.35, 1.12, 0.85], explode: [0.7, 0.55, 0.5],
      desc: 'Зелёные органоиды с двойной мембраной и стопками тилакоидов — гран. Здесь идёт фотосинтез: из воды и углекислого газа образуется глюкоза.',
      func: 'Фотосинтез — превращение света в энергию сахаров.',
      fact: 'В одной клетке листа может быть 50 и больше хлоропластов. Зелёный цвет им придаёт хлорофилл.',
      builder: chB
    });

    /* митохондрии */
    var mitB = new MB();
    var mitoPos = [[-0.55, 1.25, 1.1], [1.15, -1.25, 0.72], [-1.3, 0.75, -1.15]];
    for (var mi = 0; mi < mitoPos.length; mi++) {
      mitB.append(capsuleMB([-0.2, 0, 0], [0.2, 0, 0], 0.16, C('#fb923c'), 14), { position: mitoPos[mi], rotation: [mi * 0.8, mi * 1.1, 0.4], scale: [1, 1, 1] });
    }
    parts.push({
      id: 'pmito', name: 'Митохондрии', label: 'Митохондрии', tag: 'Энергия клетки', color: '#fb923c',
      anchor: [1.15, -1.05, 0.9], explode: [0.9, -0.6, 0.4],
      desc: 'Органоиды клеточного дыхания. Как и у животной клетки, они синтезируют АТФ, но у растений работают вместе с хлоропластами.',
      func: 'Синтез АТФ — энергии для реакций клетки.',
      fact: 'Ночью, когда фотосинтез не идёт, растение тоже дышит — поглощает кислород и выделяет углекислый газ.',
      builder: mitB
    });

    /* аппарат Гольджи */
    var golB = new MB(), golStack = new MB();
    for (var g = 0; g < 4; g++) {
      var arc = [], R = 0.42 - g * 0.05;
      for (var a = 0; a <= 20; a++) {
        var aa = -0.5 + (a / 20) * 2.2;
        arc.push([R * Math.cos(aa), R * Math.sin(aa), (g - 1.5) * 0.09]);
      }
      golStack.add(P.tube(arc, 0.055, 8, { caps: true }), mixHex('#fbbf24', '#f97316', g / 3));
    }
    golB.append(golStack, { position: [1.15, -1.1, -0.78], rotation: [0.3, -0.6, 0.2], scale: [1, 0.9, 0.6] });
    golB.add(P.sphere(0.06, 8, 6), C('#fbbf24'), { position: [1.5, -1.2, -0.6] });
    golB.add(P.sphere(0.05, 8, 6), C('#fde68a'), { position: [0.85, -1.3, -0.62] });
    parts.push({
      id: 'pgolgi', name: 'Аппарат Гольджи', label: 'Аппарат Гольджи', tag: 'Сортировка веществ', color: '#fbbf24',
      anchor: [1.15, -0.92, -0.45], explode: [1.1, -0.9, -0.7],
      desc: 'Стопка мембранных цистерн, которая дорабатывает и упаковывает белки. У растений особенно активен при росте клеточной стенки.',
      func: 'Упаковка веществ и сборка компонентов стенки.',
      fact: 'Часть веществ Гольджи у растений идёт на построение целлюлозной стенки — животная клетка этого не делает.',
      builder: golB
    });

    /* ---- волна 13, п.207: лейкопласт, ЭПС, подробная вакуоль (тонопласт + тельца включений) ---- */

    /* лейкопласты — запасающие пластиды без хлорофилла */
    var leuB = new MB();
    var leuPos = [[-0.7, 1.35, 0.9], [1.6, 0.35, -1.1], [-1.5, -0.35, -1.2]];
    for (var li = 0; li < leuPos.length; li++) {
      leuB.add(P.sphere([0.19, 0.13, 0.13], 14, 10), C('#f8fafc'), { position: leuPos[li] });
      leuB.add(P.sphere([0.09, 0.06, 0.06], 10, 7), C('#e2e8f0'), { position: [leuPos[li][0] + 0.06, leuPos[li][1] + 0.04, leuPos[li][2]] });
    }
    parts.push({
      id: 'leucoplast', name: 'Лейкопласты', label: 'Лейкопласты', tag: 'Запасающие пластиды', color: '#f1f5f9',
      anchor: [-0.7, 1.35, 0.9], explode: [-0.8, 0.7, 0.6],
      desc: 'Бесцветные пластиды без хлорофилла. В них растение запасает крахмал: в клубне картофеля лейкопласты заполнены крахмальными зёрнами почти целиком.',
      func: 'Запас питательных веществ — прежде всего крахмала.',
      fact: 'Один и тот же предок пластид даёт хлоропласты на свету и лейкопласты в темноте: картофель на свету зеленеет — лейкопласты превращаются в хлоропласты.',
      builder: leuB
    });

    /* эндоплазматическая сеть — сеть трубочек вокруг ядра */
    var erB = new MB();
    var erCtrl = [
      [-1.42, -1.02, 0.62], [-1.0, -0.6, 0.9], [-0.6, -0.1, 0.7], [-0.9, 0.4, 0.5],
      [-1.3, 0.2, 0.1], [-1.1, -0.5, -0.3], [-0.7, -0.9, -0.1], [-1.0, -1.2, 0.3]
    ];
    var erPts = P.smooth(erCtrl, 6);
    erB.add(P.tube(erPts, 0.07, 8, { closed: true }), C('#2fbfa6'));
    var erCtrl2 = [
      [-1.2, -0.7, 0.8], [-0.75, -0.35, 0.95], [-0.5, 0.15, 0.75], [-0.85, 0.55, 0.4], [-1.25, 0.3, 0.0]
    ];
    erB.add(P.tube(P.smooth(erCtrl2, 6), 0.05, 8, { closed: true }), C('#5eead4'));
    parts.push({
      id: 'per', name: 'Эндоплазматическая сеть (ЭПС)', label: 'ЭПС', tag: 'Синтез и транспорт', color: '#2fbfa6',
      anchor: [-0.75, 0.1, 0.75], explode: [-1.0, 0.3, 0.9],
      desc: 'Сеть мембранных трубочек и полостей вокруг ядра. На шероховатой ЭПС сидят рибосомы и собираются белки, гладкая делает липиды.',
      func: 'Синтез белков и липидов, транспорт веществ по клетке.',
      fact: 'ЭПС связана с оболочкой ядра: её полости продолжаются в пространство вокруг ядерной мембраны.',
      builder: erB
    });

    /* тонопласт — мембрана вакуоли (подробность вакуоли) */
    var tonB = new MB();
    tonB.add(P.superellipsoid([1.38, 1.24, 1.38], 0.55, 0.55, 30, 20), C('#7dd3fc'));
    parts.push({
      id: 'tonoplast', name: 'Тонопласт', label: 'Тонопласт', tag: 'Мембрана вакуоли', color: '#7dd3fc',
      position: vacC.slice(), opacity: 0.32, transparent: true, pickable: false, anchor: [1.0, 0.95, 0.9],
      explode: [0.62, 0.42, 0.42],
      desc: 'Мембрана, окружающая вакуоль. Она держит тургорное давление и пропускает внутрь воду, но удерживает клеточный сок.',
      func: 'Барьер между клеточным соком и цитоплазмой, регуляция тургора.',
      fact: 'Тонопласт — активный транспортёр: он закачивает в вакуоль ионы и сахара, создавая давление изнутри.',
      builder: tonB
    });

    /* кристаллы оксалата кальция в вакуоли — включения */
    var incB = new MB();
    for (var xi = 0; xi < 5; xi++) {
      var xa = xi * 2.4, xr = 0.55 + 0.12 * (xi % 3);
      incB.add(P.sphere([0.075, 0.075, 0.075], 8, 6), C('#e0f2fe'), {
        position: [vacC[0] + Math.cos(xa) * xr, vacC[1] + Math.sin(xa * 1.3) * 0.5, vacC[2] + Math.sin(xa) * xr]
      });
    }
    parts.push({
      id: 'inclusions', name: 'Кристаллы оксалата', label: 'Включения', tag: 'Запас и обмен веществ', color: '#e0f2fe',
      position: vacC.slice(), anchor: [0.6, 0.5, 0.5], explode: [0.7, 0.5, 0.5],
      desc: 'Твёрдые включения в клеточном соке. Растение откладывает в вакуоли избыток кальция в виде нерастворимых кристаллов оксалата.',
      func: 'Запас кальция и защита от поедания — кристаллы колют пастьбу насекомых.',
      fact: 'Игольчатые кристаллы оксалата — причина «жжения» сока щавеля и диффенбахии: так растение защищается.',
      builder: incB
    });

    return { parts: parts, animate: function () {} };
  }

  /* ================= ХЛОРОПЛАСТ ================= */
  function buildChloroplast() {
    var parts = [];

    var envB = new MB();
    envB.add(P.sphere([1.62, 0.74, 1.06], 36, 22), C('#4ade80'));
    envB.add(P.sphere([1.46, 0.62, 0.94], 32, 20), C('#22c55e'));
    parts.push({
      id: 'chenvelope', name: 'Оболочка хлоропласта', label: 'Двойная мембрана', tag: 'Две мембраны', color: '#4ade80',
      opacity: 0.17, transparent: true, pickable: false, anchor: [1.1, 0.6, 0.72],
      desc: 'Хлоропласт окружён двумя мембранами: наружной и внутренней. Внутри находится строма — вязкая среда с ферментами и ДНК.',
      func: 'Отделяет хлоропласт от цитоплазмы и регулирует обмен веществ.',
      fact: 'Двойная мембрана — след симбиотического происхождения хлоропластов от древних цианобактерий.',
      builder: envB
    });

    var stacks = [
      { x: -1.02, z: 0.24 }, { x: -0.48, z: -0.44 }, { x: 0.02, z: 0.42 },
      { x: 0.52, z: -0.22 }, { x: 1.0, z: 0.3 }, { x: 0.22, z: -0.58 }
    ];
    var granaB = new MB();
    var cols = [C('#15803d'), C('#16a34a'), C('#22c55e'), C('#4ade80')];
    for (var s = 0; s < stacks.length; s++) {
      for (var d = 0; d < 5; d++) {
        var y = -0.16 + d * 0.075;
        granaB.add(P.cylinder([stacks[s].x, y, stacks[s].z], [stacks[s].x, y + 0.045, stacks[s].z], 0.165, 0.165, 16, true), cols[(s + d) % 4]);
      }
    }
    parts.push({
      id: 'grana', name: 'Граны (тилакоиды)', label: 'Граны', tag: 'Стопки тилакоидов', color: '#22c55e',
      anchor: [1.0, 0.34, 0.44],
      desc: 'Стопки уплощённых мембранных мешочков — тилакоидов. В их мембранах находятся хлорофилл и белки световой фазы фотосинтеза.',
      func: 'Улавливание света и синтез АТФ и НАДФ·Н.',
      fact: 'Общая площадь тилакоидных мембран в одном хлоропласте может достигать 60 мкм² — это огромная «солнечная батарея».',
      builder: granaB
    });

    var lamB = new MB();
    for (var l = 0; l < stacks.length - 1; l++) {
      var a = stacks[l], b2 = stacks[l + 1];
      var pts = [
        [a.x, -0.02, a.z],
        [(a.x + b2.x) / 2, 0.06, (a.z + b2.z) / 2 + 0.08],
        [b2.x, -0.02, b2.z]
      ];
      lamB.add(P.tube(P.smooth(pts, 5), 0.026, 6, { caps: true }), C('#86efac'));
    }
    lamB.add(P.tube(P.smooth([[stacks[2].x, 0.0, stacks[2].z], [0.3, 0.14, -0.1], [stacks[5].x, 0.0, stacks[5].z]], 5), 0.024, 6, { caps: true }), C('#86efac'));
    parts.push({
      id: 'lamellae', name: 'Ламеллы (тилакоиды стромы)', label: 'Ламеллы', tag: 'Связи гран', color: '#86efac',
      anchor: [0.35, 0.16, 0.02],
      desc: 'Тонкие мембранные трубочки, соединяющие отдельные граны в единую систему. По ним передаются электроны и протоны.',
      func: 'Связывает граны и объединяет внутреннее пространство тилакоидов.',
      fact: 'Ламеллы пронизывают всю строму, поэтому хлоропласт работает как одна большая мембранная сеть.',
      builder: lamB
    });

    var starchB = new MB();
    starchB.add(P.sphere([0.2, 0.15, 0.17], 16, 11), C('#f1f5f9'), { position: [-0.92, -0.22, -0.42] });
    starchB.add(P.sphere([0.16, 0.13, 0.15], 14, 10), C('#e2e8f0'), { position: [0.78, 0.28, -0.5] });
    parts.push({
      id: 'starch', name: 'Крахмальные зёрна', label: 'Крахмал', tag: 'Запас сахара', color: '#f1f5f9',
      anchor: [-0.86, -0.1, -0.34],
      desc: 'В строме откладывается крахмал — запасной углевод, который образуется из глюкозы после фотосинтеза.',
      func: 'Запас энергии и углеводов.',
      fact: 'Днём хлоропласт накапливает крахмал, а ночью растение разбирает его на сахара и разносит по клеткам.',
      builder: starchB
    });

    var dnaB = new MB();
    var loop = [];
    for (var i = 0; i < 34; i++) {
      var u = i / 34 * Math.PI * 2;
      loop.push([0.92 + 0.17 * Math.cos(u), 0.2 + 0.1 * Math.sin(u * 2), -0.34 + 0.13 * Math.sin(u)]);
    }
    dnaB.add(P.tube(loop, 0.022, 6, { closed: true }), C('#f472b6'));
    parts.push({
      id: 'cdna', name: 'ДНК хлоропласта', label: 'ДНК пластиды', tag: 'Собственный геном', color: '#f472b6',
      anchor: [0.92, 0.36, -0.2],
      desc: 'Кольцевая молекула ДНК, лежащая прямо в строме. Хлоропласт частично сам управляет своими белками.',
      func: 'Хранение генов фотосинтеза и белков пластиды.',
      fact: 'ДНК хлоропластов наследуется только по материнской линии — поэтому по ней изучают родство растений.',
      builder: dnaB
    });

    /* ---- живой фотосинтез: падающие фотоны и всплывающие АТФ (декор) ---- */
    for (var pf = 0; pf < 3; pf++) {
      var st = stacks[pf * 2];
      parts.push(flowPart('photon' + pf, 'Фотон', 'grana',
        [[st.x + 0.34, 1.05, st.z + 0.26], [st.x + 0.16, 0.72, st.z + 0.1], [st.x, 0.34, st.z]],
        { color: '#ffe45c', size: 0.05, speed: 0.3, phase: pf / 3 }));
      parts.push(flowPart('atp' + pf, 'Молекула АТФ', 'grana',
        [[st.x, 0.28, st.z], [st.x + 0.16, 0.62, st.z + 0.12], [st.x + 0.3, 0.98, st.z + 0.16]],
        { color: '#4ff0c0', size: 0.048, speed: 0.26, phase: (pf / 3 + 0.5) % 1 }));
    }

    return { parts: parts, animate: flowAnimate };
  }

  /* ================= ЦВЕТОК ================= */
  function buildFlower() {
    var parts = [];

    function petalPoint(cfg, u, v) {
      var uu = Math.max(0, Math.min(1, u));
      var wp = Math.sin(Math.PI * Math.pow(uu, 0.8)) * cfg.halfW;
      var r = cfg.r0 + uu * cfg.len;
      var x = v * wp;
      var y = cfg.baseY + cfg.rise * uu + cfg.curve * uu * uu + cfg.cup * v * v * wp;
      var dx = Math.sin(cfg.angle), dz = Math.cos(cfg.angle);
      var lx = Math.cos(cfg.angle), lz = -Math.sin(cfg.angle);
      return [dx * r + lx * x, y, dz * r + lz * x];
    }

    function addPetalSheet(mb, cfg) {
      var nU = cfg.nU || 14, nV = cfg.nV || 10;
      var pos = [], nor = [], col = [], idx = [];
      var e = 0.004, i, j;
      for (i = 0; i <= nU; i++) {
        var u = i / nU;
        for (j = 0; j <= nV; j++) {
          var v = j / nV * 2 - 1;
          var p = petalPoint(cfg, u, v);
          var pu = petalPoint(cfg, u + e, v), pv = petalPoint(cfg, u, v + e);
          var du = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]];
          var dv = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
          var n = E.math.cross3(du, dv);
          var l = Math.hypot(n[0], n[1], n[2]) || 1;
          n = [n[0] / l, n[1] / l, n[2] / l];
          pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
          var c = mixC(cfg.c0, cfg.c1, Math.min(1, u * 1.1));
          c = mixC(c, cfg.c2, Math.abs(v) * Math.abs(v) * 0.5 + u * u * 0.1);
          col.push(c[0], c[1], c[2]);
        }
      }
      var row = nV + 1, vc = pos.length / 3;
      for (i = 0; i < nU; i++) {
        for (j = 0; j < nV; j++) {
          var a = i * row + j, b = a + 1, cI = a + row, d = cI + 1;
          idx.push(a, b, cI, b, d, cI);
        }
      }
      var base = vc;
      for (i = 0; i < vc * 3; i++) pos.push(pos[i]);
      for (i = 0; i < vc * 3; i++) nor.push(-nor[i]);
      for (i = 0; i < vc; i++) col.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]);
      for (i = 0; i < nU; i++) {
        for (j = 0; j < nV; j++) {
          var a2 = base + i * row + j, b2 = a2 + 1, c2 = a2 + row, d2 = c2 + 1;
          idx.push(a2, c2, b2, b2, c2, d2);
        }
      }
      mb.add({ pos: pos, nor: nor, idx: idx, colors: col }, null);
    }

    /* цветоножка, цветоложе, листья */
    var stemB = new MB();
    stemB.add(P.cylinder([0, -2.5, 0], [0, -0.78, 0], 0.075, 0.1, 16, true), C('#4d7c0f'));
    stemB.add(P.sphere([0.44, 0.24, 0.44], 22, 14), C('#65a30d'), { position: [0, -0.74, 0] });
    addPetalSheet(stemB, {
      angle: 2.2, len: 0.9, halfW: 0.21, r0: 0.05, baseY: -1.5, rise: 0.44, curve: -0.2, cup: 0.1,
      c0: C('#3f6212'), c1: C('#65a30d'), c2: C('#a3e635')
    });
    addPetalSheet(stemB, {
      angle: -2.35, len: 0.72, halfW: 0.18, r0: 0.05, baseY: -1.95, rise: 0.34, curve: -0.16, cup: 0.1,
      c0: C('#3f6212'), c1: C('#4d7c0f'), c2: C('#84cc16')
    });
    parts.push({
      id: 'pedicel', name: 'Цветоножка и цветоложе', label: 'Цветоножка', tag: 'Опора цветка', color: '#84cc16',
      anchor: [0.55, -1.32, 0.16],
      desc: 'Цветоножка — стебелёк, на котором держится цветок. Её расширенный конец — цветоложе — служит основанием, к которому крепятся чашелистики, лепестки, тычинки и пестик.',
      func: 'Держит цветок и подводит к нему воду и питательные вещества.',
      fact: 'Цветок — это укороченный видоизменённый побег, а все его части в процессе эволюции произошли из листьев.',
      builder: stemB
    });

    /* чашелистики */
    var sepalB = new MB();
    for (var s = 0; s < 5; s++) {
      addPetalSheet(sepalB, {
        angle: s / 5 * Math.PI * 2 + 0.3, len: 0.84, halfW: 0.25, r0: 0.22, baseY: -0.7,
        rise: 0.22, curve: -0.5, cup: 0.1,
        c0: C('#365314'), c1: C('#4d7c0f'), c2: C('#84cc16')
      });
    }
    parts.push({
      id: 'sepals', name: 'Чашелистики', label: 'Чашелистики', tag: 'Защита бутона', color: '#65a30d',
      anchor: [0, -1.02, 1.02],
      desc: 'Зелёные листовидные пластинки, образующие чашечку. Пока цветок закрыт, они защищают нераскрывшийся бутон от повреждений и высыхания.',
      func: 'Защита бутона; иногда помогают фотосинтезу.',
      fact: 'У многих растений чашелистики опадают, когда цветок раскрывается, а у некоторых (например, у розы) остаются.',
      builder: sepalB
    });

    /* лепестки */
    var petalB = new MB();
    for (var p = 0; p < 5; p++) {
      addPetalSheet(petalB, {
        angle: p / 5 * Math.PI * 2, len: 1.3, halfW: 0.52, r0: 0.2, baseY: -0.55,
        rise: 0.62, curve: -0.54, cup: 0.26,
        c0: C('#fdf2f8'), c1: C('#ec4899'), c2: C('#f9a8d4')
      });
    }
    parts.push({
      id: 'petals', name: 'Лепестки (венчик)', label: 'Лепестки', tag: 'Привлечение опылителей', color: '#f472b6',
      anchor: [0.9, -0.36, 1.05],
      desc: 'Яркие лепестки вместе образуют венчик. Их цвет, форма и запах привлекают насекомых, птиц и других опылителей, которые переносят пыльцу.',
      func: 'Привлечение опылителей и защита внутренних частей.',
      fact: 'У некоторых цветков на лепестках есть «дорожки» из пятен и полос — они показывают насекомому, куда садиться и где искать нектар.',
      builder: petalB
    });

    /* тычинки */
    var stB = new MB();
    for (var k = 0; k < 8; k++) {
      var ang = k / 8 * Math.PI * 2 + 0.15;
      var sx = Math.sin(ang), sz = Math.cos(ang);
      var ctrl = [
        [sx * 0.16, -0.42, sz * 0.16],
        [sx * 0.3, -0.1, sz * 0.3],
        [sx * 0.46, 0.35, sz * 0.46],
        [sx * 0.52, 0.6, sz * 0.52]
      ];
      stB.add(P.tube(P.smooth(ctrl, 5), 0.022, 6, { caps: true }), C('#eab308'));
      var ax = sx * 0.54, az = sz * 0.54;
      stB.add(P.sphere([0.075, 0.135, 0.075], 14, 10), C('#facc15'), { position: [ax, 0.68, az] });
      for (var pd = 0; pd < 4; pd++) {
        var pa = pd / 4 * Math.PI * 2 + k;
        stB.add(P.sphere(0.028, 7, 5), C('#fef08a'), {
          position: [ax + Math.cos(pa) * 0.06, 0.74, az + Math.sin(pa) * 0.05]
        });
      }
    }
    parts.push({
      id: 'stamens', name: 'Тычинки', label: 'Тычинки', tag: 'Мужская часть цветка', color: '#facc15',
      anchor: [0.48, 0.78, 0.34],
      desc: 'Мужские органы цветка. Каждая тычинка состоит из тонкой нити и пыльника, в котором созревает пыльца — мужские половые клетки.',
      func: 'Производство пыльцы для опыления.',
      fact: 'В одном пыльнике может созревать до нескольких тысяч пыльцевых зёрен, а у некоторых растений — миллионы.',
      builder: stB
    });

    /* пестик: рыльце и столбик */
    var pisB = new MB();
    var stylePts = P.smooth([[0, 0.22, 0], [0.05, 0.5, 0.03], [0.02, 0.78, 0.01], [0, 0.98, 0]], 6);
    pisB.add(P.tube(stylePts, 1, 8, {
      caps: true, radiusFn: function (t) { return 0.058 - 0.016 * t; },
      colorFn: function (t) { return mixC(C('#fb7185'), C('#f472b6'), t); }
    }), null);
    pisB.add(P.sphere([0.14, 0.095, 0.14], 16, 10), C('#fb7185'), { position: [0, 1.0, 0] });
    for (var g = 0; g < 10; g++) {
      var ga = g / 10 * Math.PI * 2;
      pisB.add(P.sphere(0.032, 7, 5), C('#fda4af'), {
        position: [Math.cos(ga) * 0.11, 1.055 + (g % 2) * 0.02, Math.sin(ga) * 0.11]
      });
    }
    parts.push({
      id: 'pistil', name: 'Пестик (рыльце и столбик)', label: 'Пестик', tag: 'Женская часть цветка', color: '#fb7185',
      anchor: [0.16, 1.12, 0.14],
      desc: 'Женский орган цветка. Рыльце ловит пыльцу, столбик соединяет его с завязью и проводит пыльцевую трубку к семязачаткам.',
      func: 'Улавливание пыльцы и проведение её к семязачаткам.',
      fact: 'Рыльце часто покрыто клейкой жидкостью — она удерживает пыльцу и помогает ей прорасти.',
      builder: pisB
    });

    /* завязь */
    var ovB = new MB();
    ovB.add(P.sphere([0.31, 0.34, 0.31], 26, 18), C('#ec4899'), { position: [0, -0.02, 0] });
    parts.push({
      id: 'ovary', name: 'Завязь', label: 'Завязь', tag: 'Будущий плод', color: '#ec4899',
      opacity: 0.34, transparent: true, pickable: true, anchor: [0.33, -0.12, 0.2],
      desc: 'Расширенная нижняя часть пестика, внутри которой находятся семязачатки. После оплодотворения завязь превращается в плод, а семязачатки — в семена.',
      func: 'Защита семязачатков и образование плода.',
      fact: 'Яблоко, помидор, огурец и вишня — всё это разросшиеся завязи цветков. Без опыления плод обычно не завязывается.',
      builder: ovB
    });

    /* семязачатки */
    var ovuleB = new MB();
    for (var o = 0; o < 5; o++) {
      var oa = o / 5 * Math.PI * 2;
      ovuleB.add(P.sphere([0.075, 0.09, 0.075], 12, 8), C('#fde68a'), {
        position: [Math.cos(oa) * 0.13, -0.06 + (o % 2) * 0.11, Math.sin(oa) * 0.13]
      });
      ovuleB.add(P.sphere(0.035, 8, 6), C('#fffbeb'), {
        position: [Math.cos(oa) * 0.2, -0.06 + (o % 2) * 0.11, Math.sin(oa) * 0.2]
      });
    }
    parts.push({
      id: 'ovules', name: 'Семязачатки', label: 'Семязачатки', tag: 'Будущие семена', color: '#fde68a',
      anchor: [0.02, 0.12, 0.04],
      desc: 'Маленькие образования внутри завязи, каждое содержит яйцеклетку. После оплодотворения из семязачатка развивается семя.',
      func: 'Содержат яйцеклетки и дают начало семенам.',
      fact: 'У цветковых растений происходит двойное оплодотворение: один спермий сливается с яйцеклеткой, а второй — с центральной клеткой, образуя запасающую ткань.',
      builder: ovuleB
    });

    return { parts: parts, animate: function () {} };
  }

  /* ================= ТЕЛО ЧЕЛОВЕКА ================= */
  function buildBody() {
    var parts = [];
    var bodyAortaPts, bodyCarotidPts, bodyVeinPts;
    var boneA = '#e9e1cd', boneB = '#cfc3a8';
    var artRed = '#d92b4b', venBlu = '#4a63c8';

    /* капсула-кость между двумя точками */
    function bone(mb, p1, p2, r) {
      mb.append(capsuleMB(p1, p2, r, C(boneA), 12));
    }

    /* п.230: buildBody разбит на подфункции по системам тела; порядок и состав parts не менялись */

    function skinParts() {
      var b;
      /* ---- КОЖА-СИЛУЭТ (полупрозрачная оболочка) ---- */
      b = new MB();
      var skinC = C('#f2c9a8');
      /* торс: грудная клетка шире, талия уже, таз округлый */
      b.add(P.sphere([0.6, 0.82, 0.42], 30, 20), skinC, { position: [0, 0.78, 0] });
      b.add(P.sphere([0.5, 0.6, 0.36], 24, 16), skinC, { position: [0, 0.08, 0] });
      b.add(P.sphere([0.54, 0.6, 0.4], 24, 16), skinC, { position: [0, -0.45, 0] });
      for (var s = -1; s <= 1; s += 2) {
        b.add(P.sphere([0.19, 0.19, 0.19], 14, 10), skinC, { position: [s * 0.52, 1.1, 0] }); /* плечо */
        b.append(capsuleMB([s * 0.52, 1.08, 0], [s * 0.72, 0.35, 0.02], 0.135, skinC, 12));   /* плечо */
        b.add(P.sphere([0.11, 0.11, 0.11], 10, 8), skinC, { position: [s * 0.74, 0.28, 0.03] }); /* локоть */
        b.append(capsuleMB([s * 0.74, 0.28, 0.03], [s * 0.82, -0.62, 0.1], 0.1, skinC, 12));  /* предплечье */
        b.add(P.sphere([0.08, 0.16, 0.05], 10, 8), skinC, { position: [s * 0.84, -0.82, 0.12], rotation: [0.35, 0, 0] }); /* ладонь */
        b.append(capsuleMB([s * 0.84, -0.78, 0.1], [s * 0.88, -0.7, 0.16], 0.03, skinC, 8));  /* большой палец */
        b.append(capsuleMB([s * 0.26, -0.42, 0], [s * 0.3, -1.28, 0.01], 0.17, skinC, 12));   /* бедро */
        b.add(P.sphere([0.12, 0.12, 0.12], 10, 8), skinC, { position: [s * 0.3, -1.32, 0.02] }); /* колено */
        b.append(capsuleMB([s * 0.3, -1.34, 0.01], [s * 0.33, -2.1, -0.02], 0.115, skinC, 12)); /* голень */
        b.add(P.sphere([0.11, 0.16, 0.09], 10, 8), skinC, { position: [s * 0.33, -2.05, -0.03] }); /* икра */
        b.add(P.sphere([0.12, 0.07, 0.3], 12, 8), skinC, { position: [s * 0.34, -2.2, 0.16] }); /* стопа */
      }
      b.add(P.cylinder([0, 1.24, 0], [0, 1.58, 0], 0.16, 0.19, 14, false), skinC); /* шея */
      b.add(P.sphere([0.4, 0.46, 0.44], 28, 20), skinC, { position: [0, 1.98, 0.02] }); /* голова */
          parts.push({
        id: 'skin', name: 'Кожа', label: 'Кожа', tag: 'Самый большой орган', color: '#f2c9a8',
        opacity: 0.055, transparent: true, pickable: false, learnable: false, anchor: [0.66, 0.5, 0.42],
        desc: 'Внешний слой тела — живая броня площадью около 2 квадратных метров.',
        func: 'Защищает от микробов, держит тепло и чувствует прикосновения.',
        fact: 'Каждый день ты теряешь около 500 миллионов клеток кожи.',
        builder: b
      });
    }

    function boneParts() {
      var b;
      /* ---- СКЕЛЕТ ---- */
      /* череп + нижняя челюсть (раздельно) */
      b = new MB();
      b.add(P.sphere([0.36, 0.42, 0.4], 28, 20), C(boneA), { position: [0, 2.0, -0.02] });
      parts.push({
        id: 'skull', name: 'Череп', label: 'Череп', tag: 'Защита мозга', color: '#e9e1cd',
        anchor: [0, 2.35, 0.35], explode: [0.15, 0.9, 0.35],
        desc: 'Прочный костный шлем из 22 костей. У новорождённого кости черепа ещё подвижны, а срастаются к 2 годам.',
        func: 'Защищает мозг и задаёт форму лица.',
        fact: 'Череп выдерживает нагрузку до тонны — но помни, что это не повод проверять.',
        builder: b
      });

      b = new MB();
      b.add(P.sphere([0.26, 0.13, 0.27], 18, 12), C(boneB), { position: [0, 1.7, 0.12] });
      parts.push({
        id: 'mandible', name: 'Челюсть и зубы', label: 'Челюсть', tag: 'Жевательный аппарат', color: '#cfc3a8',
        anchor: [0.3, 1.68, 0.32], explode: [0.1, -0.4, 0.85],
        desc: 'Нижняя челюсть — единственная подвижная кость черепа, а 32 зуба перетирают пищу.',
        func: 'Откусывают и пережёвывают еду, участвуют в речи.',
        fact: 'Эмаль зуба тверже кости — самое прочное вещество тела. Но не восстанавливается.',
        builder: b
      });

      /* позвоночник — S-изгиб из позвонков */
      b = new MB();
      var spinePt = function (y) { return [0, y, 0.07 * Math.sin(y * 1.5) - 0.03]; };
      for (var v = 0; v < 20; v++) {
        var vy = -0.42 + v * 0.102, sp = spinePt(vy);
        b.add(P.sphere([0.105, 0.05, 0.105], 14, 8), C(v % 2 ? boneA : boneB), { position: sp });
      }
      b.add(P.tube([spinePt(-0.45), spinePt(0.2), spinePt(1.0), spinePt(1.52)], 0.035, 8, { caps: false }), C(boneB));
      parts.push({
        id: 'spine', name: 'Позвоночник', label: 'Позвоночник', tag: 'Ось тела', color: '#cfc3a8',
        anchor: [-0.3, 0.65, 0.12], explode: [-0.1, 0.15, -0.9],
        desc: '33 позвонка столбом от черепа до таза, между ними упругие диски-амортизаторы. Внутри — канал со спинным мозгом.',
        func: 'Держит тело, защищает спинной мозг, даёт гибкость.',
        fact: 'Позвоночник не прямой, а S-образный — как рессора: он гасит удары при ходьбе и беге.',
        builder: b
      });

      /* рёбра и грудина (раздельно) */
      b = new MB();
      for (var r = 0; r < 7; r++) {
        var ry = 0.98 - r * 0.16, rr = 0.3 + 0.12 * Math.sin((r + 1) / 8 * Math.PI);
        var rib = [];
        for (var t = 0; t <= 24; t++) {
          var ta = t / 24 * Math.PI * 1.85 + Math.PI * 0.07;
          rib.push([Math.cos(ta) * rr, ry - 0.05 * (1 - Math.cos(ta)), Math.sin(ta) * rr * 0.72 - 0.02]);
        }
        b.add(P.tube(rib, 0.038, 6, { caps: false }), C(r % 2 ? boneA : boneB));
      }
      parts.push({
        id: 'ribs', name: 'Рёбра', label: 'Рёбра', tag: '12 пар', color: '#e9e1cd',
        anchor: [0.55, 0.95, 0.25], explode: [0.9, 0.35, 0.35],
        desc: 'Двенадцать пар изогнутых костей от позвоночника к грудине.',
        func: 'Оберегают сердце и лёгкие, расходятся на вдохе.',
        fact: 'Самые нижние пары — «плавающие»: они крепятся только к позвоночнику.',
        builder: b
      });

      b = new MB();
      b.append(capsuleMB([0, 0.98, 0.26], [0, 0.42, 0.24], 0.05, C(boneA), 10));
      parts.push({
        id: 'sternum', name: 'Грудина', label: 'Грудина', tag: 'Центр груди', color: '#cfc3a8',
        anchor: [0.18, 0.72, 0.34], explode: [0.2, 0.1, 0.95],
        desc: 'Плоская кость посередине груди, к которой крепятся рёбра.',
        func: 'Замыкает грудную клетку спереди и защищает сердце.',
        fact: 'В губчатом веществе грудины, как и в тазу, всю жизнь работает красный костный мозг.',
        builder: b
      });

      /* таз */
      b = new MB();
      for (var pl = -1; pl <= 1; pl += 2) {
        b.add(P.sphere([0.27, 0.3, 0.15], 20, 14), C(boneA), { position: [pl * 0.27, -0.4, -0.02], rotation: [0, pl * 0.3, pl * -0.45] });
      }
      b.append(capsuleMB([-0.22, -0.66, 0.08], [0.22, -0.66, 0.08], 0.05, C(boneB), 10));
      parts.push({
        id: 'pelvis', name: 'Таз', label: 'Таз', tag: 'Опора корпуса', color: '#cfc3a8',
        anchor: [0.5, -0.35, 0.15], explode: [0.1, -0.75, 0.55],
        desc: 'Кольцо из костей, соединяющее позвоночник с ногами. У девушек оно шире — природная подготовка к рождению детей.',
        func: 'Переносит вес тела на ноги и защищает органы малого таза.',
        fact: 'Таз — самая надёжная «розетка» тела: через него проходят сосуды и нервы к ногам.',
        builder: b
      });

      /* кости рук: плечевая, предплечье, кисть, ключицы, лопатки (раздельно) */
      b = new MB();
      for (var ab = -1; ab <= 1; ab += 2) {
        b.add(P.sphere([0.075, 0.075, 0.075], 12, 8), C(boneA), { position: [ab * 0.55, 1.14, 0] }); /* головка плеча */
        bone(b, [ab * 0.56, 1.12, 0], [ab * 0.76, 0.32, 0], 0.065);       /* плечевая */
      }
      parts.push({
        id: 'humerus', name: 'Плечевая кость', label: 'Плечевая кость', tag: 'От плеча до локтя', color: '#e9e1cd',
        anchor: [0.85, 0.75, 0.12], explode: [1.05, 0.55, 0.3],
        desc: 'Длинная кость руки между плечевым и локтевым суставом.',
        func: 'Рычаг для подъёма и броска.',
        fact: 'Головка плечевой кости — самый подвижный «шарнир» тела: рука может вращаться почти во все стороны.',
        builder: b
      });

      b = new MB();
      for (var fb = -1; fb <= 1; fb += 2) {
        b.add(P.sphere([0.06, 0.06, 0.06], 10, 8), C(boneB), { position: [fb * 0.77, 0.27, 0.01] }); /* локоть */
        bone(b, [fb * 0.77, 0.27, 0.01], [fb * 0.83, -0.85, 0.05], 0.05); /* предплечье */
      }
      parts.push({
        id: 'forearm', name: 'Кости предплечья', label: 'Предплечье', tag: 'Локтевая и лучевая', color: '#cfc3a8',
        anchor: [0.9, -0.35, 0.12], explode: [1.1, -0.2, 0.35],
        desc: 'Две параллельные кости от локтя до запястья.',
        func: 'Поворот кисти: кости крест-накрест перекрещиваются при вращении.',
        fact: 'Поверни запястьем ладонь вверх-вниз — это лучевая кость «наматывается» на локтевую.',
        builder: b
      });

      b = new MB();
      for (var hb = -1; hb <= 1; hb += 2) {
        /* пястье и пальцы веером */
        for (var fg = 0; fg < 4; fg++) {
          var fa = -0.3 + fg * 0.2;
          bone(b, [hb * 0.84, -0.92, 0.08], [hb * (0.84 + 0.1 * Math.sin(fa)), -1.14 + 0.02 * fg, 0.1 + 0.06 * Math.cos(fa)], 0.022);
        }
        bone(b, [hb * 0.84, -0.9, 0.1], [hb * 0.9, -0.82, 0.14], 0.025);  /* большой палец */
      }
      parts.push({
        id: 'hands', name: 'Кости кисти', label: 'Кости кисти', tag: '27 костей в каждой', color: '#e9e1cd',
        anchor: [0.92, -1.05, 0.16], explode: [1.15, -0.75, 0.4],
        desc: 'Запястье, пястье и фаланги пальцев — четверть всех костей тела в двух кистях.',
        func: 'Точный захват: от удержания ручки до игры на гитаре.',
        fact: 'Большой палец противоположен остальным — без него рука теряет половину ловкости.',
        builder: b
      });

      b = new MB();
      for (var cb = -1; cb <= 1; cb += 2) {
        bone(b, [cb * 0.57, 1.17, 0.04], [cb * 0.22, 1.3, 0.02], 0.05);   /* ключица */
      }
      parts.push({
        id: 'clavicles', name: 'Ключицы', label: 'Ключицы', tag: 'Распорка плеч', color: '#cfc3a8',
        anchor: [0.45, 1.32, 0.12], explode: [0.55, 0.85, 0.5],
        desc: 'S-образные косточки между грудиной и лопаткой.',
        func: 'Отводят плечи от груди, чтобы руки могли свободно двигаться.',
        fact: 'Ключица ломается чаще любой другой кости — обычно при падении на плечо.',
        builder: b
      });

      b = new MB();
      for (var sb = -1; sb <= 1; sb += 2) {
        b.add(P.sphere([0.14, 0.2, 0.03], 12, 8), C(boneB), { position: [sb * 0.32, 1.02, -0.18], rotation: [0.15, 0.4 * sb, 0.3 * sb] }); /* лопатка */
      }
      parts.push({
        id: 'scapulae', name: 'Лопатки', label: 'Лопатки', tag: 'Платформа плеча', color: '#cfc3a8',
        anchor: [-0.45, 1.05, -0.25], explode: [-0.6, 0.6, -0.85],
        desc: 'Треугольные кости на спине, скользящие по рёбрам.',
        func: 'Крепят руку к корпусу и служат опорой для мышц плеча.',
        fact: 'Лопатка «плавает» на мышцах: она не сочленяется со скелетом суставом напрямую.',
        builder: b
      });

      /* кости ног: бедренная, надколенник, голень, стопа (раздельно) */
      b = new MB();
      for (var lb = -1; lb <= 1; lb += 2) {
        b.add(P.sphere([0.08, 0.08, 0.08], 12, 8), C(boneA), { position: [lb * 0.24, -0.42, 0] }); /* головка бедра */
        bone(b, [lb * 0.26, -0.44, 0], [lb * 0.31, -1.26, 0], 0.085);     /* бедренная */
      }
      parts.push({
        id: 'femur', name: 'Бедренная кость', label: 'Бедренная кость', tag: 'Самая крепкая', color: '#e9e1cd',
        anchor: [0.45, -0.85, 0.12], explode: [0.5, -0.55, 0.6],
        desc: 'Самая длинная и прочная кость тела — от таза до колена.',
        func: 'Держит вес тела и даёт главный толчок при ходьбе и прыжке.',
        fact: 'Бедренная кость выдерживает нагрузку до 30 весов тела — прочнее бетона при том же весе.',
        builder: b
      });

      b = new MB();
      for (var pb2 = -1; pb2 <= 1; pb2 += 2) {
        b.add(P.sphere([0.05, 0.04, 0.05], 10, 8), C(boneA), { position: [pb2 * 0.31, -1.38, 0.09] }); /* надколенник */
        b.add(P.sphere([0.07, 0.07, 0.07], 10, 8), C(boneB), { position: [pb2 * 0.31, -1.32, 0.03] }); /* колено */
      }
      parts.push({
        id: 'patella', name: 'Надколенник', label: 'Надколенник', tag: 'Коленная чашка', color: '#cfc3a8',
        anchor: [0.42, -1.38, 0.28], explode: [0.45, -0.95, 0.85],
        desc: 'Маленькая треугольная кость, «блок» перед коленным суставом.',
        func: 'Увеличивает рычаг мышцы бедра при разгибании колена.',
        fact: 'Это самая крупная сесамовидная кость — такие кости растут внутри сухожилий.',
        builder: b
      });

      b = new MB();
      for (var ll = -1; ll <= 1; ll += 2) {
        bone(b, [ll * 0.31, -1.36, 0], [ll * 0.34, -2.06, 0], 0.065);     /* большая берцовая */
        bone(b, [ll * 0.38, -1.36, 0], [ll * 0.39, -2.06, 0], 0.045);     /* малоберцовая */
      }
      parts.push({
        id: 'lowerleg', name: 'Кости голени', label: 'Голень', tag: 'Большая и малоберцовая', color: '#e9e1cd',
        anchor: [0.48, -1.7, 0.12], explode: [0.55, -1.1, 0.55],
        desc: 'Большая берцовая держит вес, малоберцовая стабилизирует голеностоп.',
        func: 'Передают толчок от бедра к стопе.',
        fact: 'Удар внутренней стороной голени так болезненный, потому что малоберцовая кость лежит прямо под кожей.',
        builder: b
      });

      b = new MB();
      for (var ft = -1; ft <= 1; ft += 2) {
        bone(b, [ft * 0.34, -2.12, -0.04], [ft * 0.34, -2.14, 0.18], 0.05); /* предплюсна */
        for (var tg = 0; tg < 3; tg++) {
          bone(b, [ft * (0.3 + tg * 0.04), -2.15, 0.2], [ft * (0.31 + tg * 0.04), -2.18, 0.32 + tg * 0.005], 0.024); /* пальцы */
        }
      }
      parts.push({
        id: 'feet', name: 'Кости стопы', label: 'Кости стопы', tag: '26 костей в каждой', color: '#cfc3a8',
        anchor: [0.45, -2.2, 0.3], explode: [0.5, -1.55, 0.85],
        desc: 'Свод из костей, связок и мышц, работающий как рессора.',
        func: 'Амортизируют каждый шаг и отталкивают тело вперёд.',
        fact: 'Свод стопы «пружинит»: при беге он поглощает нагрузку в 3 раза больше веса тела.',
        builder: b
      });
    }

    function organParts() {
      var b;
      /* ---- ОРГАНЫ ---- */
      /* мозг */
      b = new MB();
      b.add(P.sphere([0.3, 0.28, 0.32], 24, 16), C('#e0a0a6'));
      for (var bp = 0; bp < 8; bp++) {
        var ba = bp / 8 * Math.PI * 2;
        b.add(P.sphere([0.11, 0.07, 0.13], 12, 8), C('#e8b0b5'), {
          position: [Math.cos(ba) * 0.16, 0.16 + 0.1 * Math.sin(ba * 2), Math.sin(ba) * 0.17], rotation: [ba, ba * 2, 0]
        });
      }
      parts.push({
        id: 'brain', name: 'Мозг', label: 'Мозг', tag: 'Центр управления', color: '#e0a0a6',
        anchor: [0.35, 2.22, 0.3], explode: [0.2, 1.15, 0.2],
        desc: 'Около 86 миллиардов нейронов в складчатом сером веществе. Складки нужны, чтобы больше коры умещалось в маленьком объёме.',
        func: 'Управляет телом, хранит память, рождает мысли.',
        fact: 'Мозг занимает 2% веса тела, но съедает 20% всей энергии — ты буквально думаешь на калориях.',
        builder: b
      });

      /* сердце — компактная версия */
      b = new MB();
      b.add(P.sphere([0.19, 0.26, 0.18], 20, 14), C('#c0392b'), { position: [-0.02, 0, 0.02], rotation: [0.2, 0, -0.25] });
      b.add(P.sphere([0.16, 0.22, 0.16], 18, 12), C('#a8302f'), { position: [0.13, 0.06, 0.0], rotation: [0.2, 0, 0.3] });
      b.add(P.tube([[0.0, 0.22, 0.0], [0.02, 0.4, -0.02], [0.1, 0.5, -0.02]], 0.06, 8, { caps: true }), C('#d92b4b'));
      parts.push({
        id: 'heart', name: 'Сердце', label: 'Сердце', tag: 'Насос', color: '#c0392b',
        anchor: [0.28, 0.67, 0.4], explode: [-0.5, 0.45, 0.9],
        desc: 'Мышечный насос с кулак размером: 4 камеры, которые гонят кровь по двум кругам — к лёгким и по всему телу.',
        func: 'Доставляет кислород и питание каждой клетке тела.',
        fact: 'Около 100 000 ударов в день, без выходных. За жизнь сердце перекачивает кровь для 50 бассейнов.',
        builder: b
      });

      /* лёгкие */
      b = new MB();
      for (var lg = -1; lg <= 1; lg += 2) {
        b.add(P.sphere([0.24, 0.44, 0.22], 22, 16), C('#dd93a4'), { position: [lg * 0.33, 0.68, 0.02], rotation: [0, 0, lg * 0.14] });
        b.add(P.tube([[lg * 0.3, 1.05, 0.0], [lg * 0.1, 1.18, 0.02]], 0.035, 8, { caps: true }), C('#b8d8e8'));
      }
      parts.push({
        id: 'lungs', name: 'Лёгкие', label: 'Лёгкие', tag: 'Обмен газов', color: '#dd93a4',
        anchor: [0.62, 0.83, 0.27], explode: [0.85, 0.5, 0.35],
        desc: 'Пара губчатых мешков, где кровь отдаёт углекислый газ и забирает кислород. Внутри — миллионы пузырьков-альвеол.',
        func: 'Насыщают кровь кислородом и выводят углекислый газ.',
        fact: 'Если расправить все альвеолы на плоскости — выйдет теннисный корт. Всё это упаковано в твоей груди.',
        builder: b
      });

      /* печень */
      b = new MB();
      b.add(P.sphere([0.42, 0.2, 0.28], 24, 16), C('#8f4a3a'), { position: [0.14, 0.26, 0.06], rotation: [0, 0.3, 0.12] });
      b.add(P.sphere([0.16, 0.13, 0.16], 14, 10), C('#9c5745'), { position: [0.4, 0.14, 0.08] });
      parts.push({
        id: 'liver', name: 'Печень', label: 'Печень', tag: 'Химзавод', color: '#8f4a3a',
        anchor: [0.69, 0.11, 0.36], explode: [0.7, -0.1, 0.8],
        desc: 'Самый тяжёлый внутренний орган — около 1,5 кг. Фильтрует кровь, хранит энергию и производит жёлчь для переваривания жиров.',
        func: 'Обезвреживает токсины, запасает глюкозу, строит белки.',
        fact: 'Печень умеет отращивать себя заново: даже из 30% ткани вырастает полноценный орган.',
        builder: b
      });

      /* желудок */
      b = new MB();
      b.add(P.tube([[0.0, 0.55, 0.04], [-0.18, 0.4, 0.1], [-0.3, 0.2, 0.12], [-0.16, 0.08, 0.14], [0.02, 0.1, 0.12]], 0.15, 14, { caps: true }), C('#d98a5a'));
      parts.push({
        id: 'stomach', name: 'Желудок', label: 'Желудок', tag: 'Реактор', color: '#d98a5a',
        anchor: [-0.6, 0.45, 0.43], explode: [-0.85, 0.1, 0.8],
        desc: 'Мешок-реактор, где еда перемешивается с кислотой и ферментами до состояния супа-химуса.',
        func: 'Перемешивает еду, расщепляет белки, убивает микробов кислотой.',
        fact: 'Кислотность желудка такая, что растворяет металл. Слизистая обновляется каждые 3–4 дня — иначе желудок переварил бы сам себя.',
        builder: b
      });

      /* почки */
      b = new MB();
      for (var kd = -1; kd <= 1; kd += 2) {
        b.add(P.sphere([0.11, 0.19, 0.1], 16, 12), C('#a34a3f'), { position: [kd * 0.38, 0.28, -0.24], rotation: [0, 0, kd * 0.2] });
        b.add(P.tube([[kd * 0.38, 0.14, -0.2], [kd * 0.15, -0.1, -0.1]], 0.03, 6, { caps: true }), C('#d9b08a'));
      }
      parts.push({
        id: 'kidneys', name: 'Почки', label: 'Почки', tag: 'Фильтры', color: '#a34a3f',
        anchor: [0.55, 0.38, -0.24], explode: [0.9, 0.15, -0.8],
        desc: 'Пара бобов у задней стенки живота. Прокачивают через себя всю кровь тела 30–40 раз в сутки.',
        func: 'Фильтруют кровь, выводят отходы мочой, держат баланс воды и солей.',
        fact: 'Через почки за день проходит около 180 литров жидкости — и только 1,5 литра выходит мочой.',
        builder: b
      });

      /* кишечник */
      b = new MB();
      var gut = [];
      for (var gi = 0; gi <= 90; gi++) {
        var gt = gi / 90;
        var ang = gt * Math.PI * 2 * 2.6;
        var gr = 0.3 - 0.1 * gt;
        gut.push([Math.cos(ang) * gr, 0.05 - 0.16 * gt - 0.03 * Math.sin(ang * 3), Math.sin(ang) * gr * 0.7 + 0.06]);
      }
      b.add(P.tube(gut, 0.085, 10, { caps: true }), C('#dd9a90'));
      b.add(P.sphere([0.32, 0.1, 0.24], 18, 12), C('#c98a7f'), { position: [0, -0.32, 0.0] });
      parts.push({
        id: 'gut', name: 'Кишечник', label: 'Кишечник', tag: 'Извлечение энергии', color: '#dd9a90',
        anchor: [0.5, -0.25, 0.33], explode: [0.8, -0.35, 0.9],
        desc: '7-метровая лента, закрученная спиралью в животе. Тонкий кишечник всасывает питательные вещества, толстый — воду.',
        func: 'Расщепляет еду до конца и забирает из неё энергию и строительные материалы.',
        fact: 'В кишечнике живёт около 100 триллионов бактерий — их больше, чем твоих собственных клеток.',
        builder: b
      });
    }

    function vesselParts() {
      var b;
      /* ---- СОСУДЫ ---- */
      /* аорта — главная магистраль */
      b = new MB();
      bodyAortaPts = [[0.0, 0.85, 0.0], [0.0, 0.98, -0.04], [0.06, 0.78, -0.1], [0.04, 0.1, -0.12], [-0.02, -0.5, -0.1]];
      b.add(P.tube(bodyAortaPts, 0.055, 8, { caps: true }), C(artRed));
      parts.push({
        id: 'aorta', name: 'Аорта', label: 'Аорта', tag: 'Главная магистраль', color: '#d92b4b',
        anchor: [0.25, 0.6, 0.1], explode: [0.55, 0.1, -0.75],
        desc: 'Самая большая артерия — с садовый шланг в диаметре у выхода из сердца.',
        func: 'Принимает мощный толчок сердца и раздаёт кровь телу.',
        fact: 'Стенка аорты упругая, как камера: она сглаживает толчки в ровный поток.',
        builder: b
      });

      /* сонные артерии — питание мозга */
      b = new MB();
      bodyCarotidPts = [[0.0, 0.95, -0.03], [-0.02, 1.3, -0.04], [-0.03, 1.6, 0.0]];
      b.add(P.tube(bodyCarotidPts, 0.035, 8, { caps: true }), C(artRed));
      parts.push({
        id: 'carotids', name: 'Сонные артерии', label: 'Сонные артерии', tag: 'Питание мозга', color: '#e04a5f',
        anchor: [-0.15, 1.35, 0.08], explode: [0.1, 1.0, 0.4],
        desc: 'Пара артерий на шее, кровоснабжающих голову.',
        func: 'Доставляют мозгу пятую часть всей крови.',
        fact: 'На них есть датчики давления — именно они заставляют «зашуметь в ушах» при резком вставании.',
        builder: b
      });

      /* артерии рук и ног */
      b = new MB();
      for (var av = -1; av <= 1; av += 2) {
        b.add(P.tube([[0.02, 0.9, -0.05], [av * 0.35, 1.1, 0.0], [av * 0.58, 1.15, 0.0]], 0.03, 8, { caps: true }), C(artRed));
        b.add(P.tube([[-0.02, -0.5, -0.1], [av * 0.3, -0.6, 0.0], [av * 0.36, -1.4, 0.02], [av * 0.4, -2.05, 0.02]], 0.04, 8, { caps: true }), C(artRed));
      }
      parts.push({
        id: 'arteries', name: 'Артерии рук и ног', label: 'Артерии', tag: 'Кровь конечностям', color: '#d92b4b',
        anchor: [0.4, -1.2, 0.1], explode: [0.85, -0.6, -0.6],
        desc: 'Сосуды, по которым кровь выходит из сердца под давлением. Стенки толстые и упругие — они держат мощный толчок.',
        func: 'Разносят артериальную кровь с кислородом по рукам и ногам.',
        fact: 'Если выстроить все сосуды тела в одну линию — получится 100 000 км: дважды вокруг Земли.',
        builder: b
      });

      /* полые вены — возврат крови к сердцу */
      b = new MB();
      bodyVeinPts = [[0.14, 0.8, 0.02], [0.12, 0.98, 0.0], [0.1, 0.1, -0.05], [0.06, -0.5, -0.04]];
      b.add(P.tube(bodyVeinPts, 0.055, 8, { caps: true }), C(venBlu));
      b.add(P.tube([[0.12, 0.96, 0.0], [0.08, 1.3, 0.02], [0.06, 1.6, 0.04]], 0.035, 8, { caps: true }), C(venBlu));
      parts.push({
        id: 'venacava', name: 'Полые вены', label: 'Полые вены', tag: 'Возврат крови', color: '#4a63c8',
        anchor: [0.3, 1.2, 0.08], explode: [0.6, 0.75, -0.6],
        desc: 'Две крупнейшие вены — верхняя и нижняя.',
        func: 'Собирают всю венозную кровь тела и несут её к сердцу.',
        fact: 'Через нижнюю полую вену проходит до 4 литров крови в минуту в покое.',
        builder: b
      });

      /* вены рук и ног */
      b = new MB();
      for (var vv = -1; vv <= 1; vv += 2) {
        b.add(P.tube([[0.1, 0.9, 0.0], [vv * 0.3, 1.08, 0.05], [vv * 0.55, 1.13, 0.05]], 0.028, 8, { caps: true }), C(venBlu));
        b.add(P.tube([[0.06, -0.5, -0.04], [vv * 0.34, -0.62, 0.06], [vv * 0.4, -1.42, 0.08], [vv * 0.44, -2.05, 0.06]], 0.038, 8, { caps: true }), C(venBlu));
      }
      parts.push({
        id: 'veins', name: 'Вены рук и ног', label: 'Вены', tag: 'Кровь к сердцу', color: '#4a63c8',
        anchor: [0.5, -1.2, 0.12], explode: [0.95, -0.65, 0.6],
        desc: 'Сосуды, возвращающие кровь к сердцу, — с давлением послабее. Внутри клапаны, которые не дают крови течь назад.',
        func: 'Собирают кровь от рук и ног и возвращают её к сердцу.',
        fact: 'Мышцы ног работают как «второе сердце»: сжимаясь, они выталкивают венозную кровь вверх против гравитации.',
        builder: b
      });
    }

    function flowParts() {
      var b;
      /* ---- живой ток крови по крупным сосудам (декор) ---- */
      var artDrop = '#ff7a86', venDrop = '#8fa2ff';
      parts.push(flowPart('bodyflowAorta0', 'Ток крови — аорта', 'aorta', bodyAortaPts,
        { color: artDrop, size: 0.07, speed: 0.14, phase: 0, explode: [0.55, 0.1, -0.75] }));
      parts.push(flowPart('bodyflowAorta1', 'Ток крови — аорта', 'aorta', bodyAortaPts,
        { color: artDrop, size: 0.07, speed: 0.14, phase: 0.5, explode: [0.55, 0.1, -0.75] }));
      parts.push(flowPart('bodyflowCar0', 'Ток крови — сонная артерия', 'carotids', bodyCarotidPts,
        { color: artDrop, size: 0.045, speed: 0.16, phase: 0.25, explode: [0.1, 1.0, 0.4] }));
      parts.push(flowPart('bodyflowCar1', 'Ток крови — сонная артерия', 'carotids', bodyCarotidPts,
        { color: artDrop, size: 0.045, speed: 0.16, phase: 0.7, explode: [0.1, 1.0, 0.4] }));
      /* вена определена от сердца вниз — венозный поток идёт к сердцу, разворачиваем путь */
      parts.push(flowPart('bodyflowVein0', 'Ток крови — полая вена', 'venacava', bodyVeinPts.slice().reverse(),
        { color: venDrop, size: 0.07, speed: 0.13, phase: 0.1, explode: [0.6, 0.75, -0.6] }));
      parts.push(flowPart('bodyflowVein1', 'Ток крови — полая вена', 'venacava', bodyVeinPts.slice().reverse(),
        { color: venDrop, size: 0.07, speed: 0.13, phase: 0.6, explode: [0.6, 0.75, -0.6] }));
    }

    skinParts(); boneParts(); organParts(); vesselParts(); flowParts();

    return {
      parts: parts,
      animate: function (rts, time) {
        flowAnimate(rts, time);
        /* лёгкое дыхание тела + деликатный пульс сердца и аорты */
        var c = (time * 1.15) % 1;
        var beat = Math.exp(-Math.pow((c - 0.1) / 0.085, 2)) + 0.55 * Math.exp(-Math.pow((c - 0.34) / 0.11, 2));
        var breath = 0.5 - 0.5 * Math.cos(time * Math.PI * 2 / 4); /* вдох-выдох, цикл ~4 с */
        for (var i = 0; i < rts.length; i++) {
          var rt = rts[i], id = rt.def.id;
          if (id === 'heart') { var s = 1 + 0.03 * beat; rt.scale[0] = s; rt.scale[1] = s; rt.scale[2] = s; }
          else if (id === 'lungs') { var l = 1 + 0.035 * breath; rt.scale[0] = l; rt.scale[1] = l; rt.scale[2] = l; }
        }
      }
    };
  }

  /* ================= СЕРДЦЕ ================= */
  function buildHeart() {
    var parts = [];

    /* гладкие нормали по треугольной сетке */
    function smoothNormals(pos, idx) {
      var nor = [], i;
      for (i = 0; i < pos.length; i++) nor.push(0);
      for (i = 0; i < idx.length; i += 3) {
        var a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
        var ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        var vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (var k = 0; k < 3; k++) { var o = idx[i + k] * 3; nor[o] += nx; nor[o + 1] += ny; nor[o + 2] += nz; }
      }
      for (i = 0; i < nor.length; i += 3) { var l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
      return nor;
    }

    /* желудочек: купол сверху, конус-вершина снизу — как настоящий */
    function ventriclePrim(rx, rz, yTop, yBot, colTop, colApex) {
      var seg = 40, rings = 30, pos = [], idx = [];
      for (var i = 0; i <= rings; i++) {
        var h = i / rings, y = yTop + (yBot - yTop) * h;
        var w = Math.pow(Math.max(0, 1 - Math.pow(h, 1.18)), 0.6);
        for (var j = 0; j <= seg; j++) {
          var u = j / seg * 2 * Math.PI;
          pos.push(rx * w * Math.cos(u), y, rz * w * Math.sin(u));
        }
      }
      for (i = 0; i < rings; i++) for (var j2 = 0; j2 < seg; j2++) {
        var a = i * (seg + 1) + j2, b = a + seg + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      var nor = smoothNormals(pos, idx), cT = C(colTop), cA = C(colApex), colors = [];
      for (var p = 0; p < pos.length / 3; p++) {
        var t = Math.max(0, Math.min(1, (pos[3 * p + 1] - yBot) / (yTop - yBot)));
        colors.push(mixC(cA, cT, 0.25 + 0.55 * t));
      }
      return { pos: pos, nor: nor, idx: idx, colors: colors };
    }

    var myoRedA = '#c9503c', myoRedB = '#9c2f2a';
    var myoBluA = '#5b74d4', myoBluB = '#3a4fa8';
    var artRed = '#d92b4b', venBlu = '#4a63c8';

    /* перикард — наружный мешок */
    var b = new MB();
    b.add(P.sphere([1.5, 1.48, 1.26], 40, 26), C('#9fd8e8'), { position: [0, -0.12, 0] });
    parts.push({
      id: 'pericardium', name: 'Околосердечная сумка (перикард)', label: 'Перикард', tag: 'Наружный мешок', color: '#7fc4dd',
      opacity: 0.08, transparent: true, pickable: false, anchor: [1.2, 0.95, 0.6],
      desc: 'Прочная двухслойная оболочка вокруг сердца. Между её листками немного жидкости, чтобы сердце скользило при каждом сокращении.',
      func: 'Защищает сердце, фиксирует его в груди и снижает трение.',
      fact: 'Сердце в перикарде не болтается: он крепится к диафрагме и крупным сосудам, поэтому сердце висит в мешке как в гамаке.',
      builder: b
    });

    /* левый желудочек — самый массивный, apex вниз */
    b = new MB();
    b.add(ventriclePrim(0.78, 0.72, 0.95, -1.02, myoRedA, myoRedB), null, { position: [0.3, -0.5, 0], rotation: [0.12, 0, -0.1] });
    parts.push({
      id: 'lv', name: 'Левый желудочек', label: 'Левый желудочек', tag: 'Насос большого круга', color: '#c0392b',
      position: [0.3, -0.5, 0], anchor: [0.5, -0.5, 0.5], explode: [0.55, -0.85, 0.05],
      desc: 'Самая сильная камера сердца: мышечная стенка толщиной до 1,5 см. Сжимаясь, она выталкивает кровь во весь организм.',
      func: 'Качает артериальную кровь в большой круг кровообращения — от мозга до пальцев ног.',
      fact: 'Левый желудочек за одно сокращение выбрасывает около 70 мл крови — почти полстакана. За сутки это больше 7000 литров.',
      builder: b
    });

    /* правый желудочек — тоньше, обнимает левый полумесяцем */
    b = new MB();
    b.add(ventriclePrim(0.62, 0.6, 0.82, -0.86, myoBluA, myoBluB), null, { position: [-0.44, -0.42, 0.14], rotation: [0.1, 0, 0.22] });
    parts.push({
      id: 'rv', name: 'Правый желудочек', label: 'Правый желудочек', tag: 'Насос малого круга', color: '#4a63c8',
      position: [-0.44, -0.42, 0.14], anchor: [-0.5, -0.35, 0.5], explode: [-0.75, -0.5, 0.3],
      desc: 'Правая нижняя камера. Её стенка тоньше, чем у левого желудочка, — ей не надо толкать кровь далеко, только до лёгких.',
      func: 'Качает венозную кровь в малый круг — к лёгким за кислородом.',
      fact: 'Стенка правого желудочка примерно в 3 раза тоньше левого — путь крови до лёгких в разы короче.',
      builder: b
    });

    /* правое предсердие + полые вены */
    b = new MB();
    b.add(P.sphere([0.52, 0.42, 0.5], 28, 20), C(myoBluA), { position: [-0.72, 0.45, -0.06] });
    b.add(P.sphere([0.26, 0.16, 0.2], 14, 10), C(myoBluA), { position: [-1.08, 0.42, 0.14] });   /* ушко */
    b.add(P.cylinder([-0.78, 0.8, -0.12], [-0.72, 1.24, -0.14], 0.16, 0.17, 14, false), C(venBlu)); /* верхняя полая вена */
    b.add(P.sphere(0.17, 12, 8), venBlu, { position: [-0.72, 1.24, -0.14] });
    b.add(P.cylinder([-0.62, 0.18, 0.12], [-0.66, -0.22, 0.2], 0.15, 0.16, 14, false), C(venBlu));  /* нижняя полая вена */
    parts.push({
      id: 'ra', name: 'Правое предсердие', label: 'Правое предсердие', tag: 'Приём венозной крови', color: '#4a63c8',
      anchor: [-1.15, 0.85, 0.35], explode: [-0.9, 0.8, 0.2],
      desc: 'Правая верхняя камера, к которой подходят верхняя и нижняя полые вены. Она собирает кровь, отдавшую кислород, и передаёт её в правый желудочек.',
      func: 'Собирает венозную кровь со всего тела и передаёт в правый желудочек.',
      fact: 'В стенке правого предсердия живёт синусовый узел — «природный кардиостимулятор», который задаёт ритм всю жизнь без перерыва.',
      builder: b
    });

    /* левое предсердие + лёгочные вены */
    b = new MB();
    b.add(P.sphere([0.48, 0.4, 0.46], 28, 20), C(myoRedA), { position: [0.82, 0.42, -0.24] });
    b.add(P.sphere([0.24, 0.15, 0.18], 14, 10), C(myoRedA), { position: [0.5, 0.5, -0.52] });    /* ушко */
    for (var pv = 0; pv < 4; pv++) {
      var pvy = 0.3 + Math.floor(pv / 2) * 0.24, pvz = -0.42 - (pv % 2) * 0.18;
      b.add(P.cylinder([1.24, pvy, pvz], [0.92, pvy + 0.04, pvz + 0.06], 0.085, 0.085, 10, false), C(artRed));
      b.add(P.sphere(0.085, 8, 6), artRed, { position: [1.24, pvy, pvz] });
    }
    parts.push({
      id: 'la', name: 'Левое предсердие', label: 'Левое предсердие', tag: 'Приём артериальной крови', color: '#e0365f',
      anchor: [1.3, 0.6, -0.35], explode: [0.9, 0.8, -0.25],
      desc: 'Левая верхняя камера: принимает свежую, насыщенную кислородом кровь из лёгочных вен и передаёт её в левый желудочек.',
      func: 'Собирает артериальную кровь из лёгких и передаёт в левый желудочек.',
      fact: 'Лёгочные вены — единственные вены тела, которые несут артериальную, то есть богатую кислородом кровь.',
      builder: b
    });

    /* венечная борозда — жировая полоска между предсердиями и желудочками */
    var groove = [];
    for (var g = 0; g <= 36; g++) {
      var gu = g / 36 * 2 * Math.PI;
      groove.push([-0.02 + Math.cos(gu) * 1.14, 0.16 - 0.1 * Math.cos(gu * 2), Math.sin(gu) * 0.82 - 0.05]);
    }
    b = new MB();
    b.add(P.tube(groove, 0.09, 8, { caps: true }), C('#e6c795'));
    parts.push({
      id: 'groove', name: 'Венечная борозда', label: 'Венечная борозда', tag: 'Граница отделов', color: '#e6c795', learnable: false,
      pickable: false, hotspots: false,
      desc: 'Граница между предсердиями и желудочками, прикрытая полоской жира. Именно в ней лежат венечные сосуды.',
      func: 'Отделяет верхние камеры сердца от нижних.',
      fact: 'Жир в борозде — не лишний вес: он защищает коронарные артерии, проходящие прямо в этой канавке.',
      builder: b
    });

    /* дуга аорты — по центру, с тремя ветвями */
    var aortaPts = [[0.02, 0.1, -0.18], [0.0, 0.55, -0.2], [-0.04, 0.95, -0.16], [0.18, 1.24, -0.02], [0.46, 1.3, 0.1], [0.62, 1.05, 0.16], [0.66, 0.55, 0.18], [0.68, 0.0, 0.18]];
    b = new MB();
    b.add(P.tube(aortaPts, 0.2, 14, { caps: true }), C(artRed));
    var branchBase = [[-0.02, 1.16, -0.06], [0.2, 1.28, 0.02], [0.4, 1.24, 0.08]];
    for (var bi = 0; bi < 3; bi++) {
      var bb = branchBase[bi];
      b.add(P.cylinder(bb, [bb[0] * 0.6, bb[1] + 0.3, bb[2]], 0.06, 0.06, 10, false), C(artRed));
      b.add(P.sphere(0.06, 10, 6), artRed, { position: [bb[0] * 0.6, bb[1] + 0.3, bb[2]] });
    }
    parts.push({
      id: 'aorta', name: 'Аорта', label: 'Аорта', tag: 'Главная артерия', color: '#d92b4b',
      anchor: [0.5, 1.35, 0.25], explode: [0.35, 1.3, 0.1],
      desc: 'Самый крупный сосуд тела — с садовый шланг в диаметре. Выходит из левого желудочка, дугой заворачивает вниз и разветвляется на артерии.',
      func: 'Разносит артериальную кровь от сердца ко всем органам.',
      fact: 'Поток крови в аорте давит на стенки с силой, которой хватило бы поднять столб воды выше метра, — это и есть артериальное давление.',
      builder: b
    });

    /* лёгочный ствол — выходит из правого желудочка, ветвится под дугой аорты */
    var pulmPts = [[-0.3, 0.2, 0.42], [-0.26, 0.6, 0.4], [-0.05, 0.92, 0.34], [0.2, 1.05, 0.26], [0.42, 1.05, 0.18]];
    b = new MB();
    b.add(P.tube(pulmPts, 0.17, 12, { caps: true }), C(venBlu));
    b.add(P.tube([[0.42, 1.05, 0.18], [0.68, 0.98, 0.1], [0.88, 0.85, 0.0]], 0.13, 10, { caps: true }), C(venBlu));
    b.add(P.tube([[0.42, 1.05, 0.18], [0.3, 0.95, -0.15], [0.05, 0.9, -0.35]], 0.13, 10, { caps: true }), C(venBlu));
    parts.push({
      id: 'pulm', name: 'Лёгочный ствол', label: 'Лёгочная артерия', tag: 'В малый круг', color: '#4a63c8',
      anchor: [-0.05, 1.05, 0.5], explode: [0.1, 1.2, 0.55],
      desc: 'Единственная артерия с венозной кровью: выходит из правого желудочка и ветвится на левую и правую лёгочные артерии.',
      func: 'Доставляет кровь без кислорода в лёгкие — на новый заряд кислорода.',
      fact: 'Лёгочный ствол — единственная артерия, по которой кровь бежит от сердца «синим» маршрутом: это норма, а не болезнь.',
      builder: b
    });

    /* венечные сосуды: передняя межжелудочковая ветвь и правая артерия */
    function coronPath(base, wob, n, sag) {
      var pts = [];
      for (var i = 0; i <= n; i++) {
        var t = i / n;
        pts.push([
          base[0] + wob[0] * t + 0.05 * Math.sin(t * 9 + wob[2]),
          base[1] + wob[1] * t + 0.04 * Math.sin(t * 7),
          sag + 0.06 * Math.sin(t * 8 + wob[1]) - (t > 0.7 ? (t - 0.7) * 0.5 : 0)
        ]);
      }
      return pts;
    }
    b = new MB();
    var coronA = coronPath([-0.08, 0.28, 0.72], [0.28, -1.55, 0.4], 24, 0.74);
    var coronV = coronPath([-0.16, 0.2, 0.7], [0.3, -1.4, 1.4], 24, 0.7);
    var coronB = coronPath([-0.95, 0.18, 0.45], [0.1, 0.15, 0.7], 18, 0.5);
    b.add(P.tube(coronA, 0.05, 7, { caps: true }), C('#ff4d4d'));
    b.add(P.tube(coronV, 0.04, 7, { caps: true }), C('#7a5fd0'));
    b.add(P.tube(coronB, 0.045, 7, { caps: true }), C('#ff4d4d'));
    parts.push({
      id: 'coronary', name: 'Венечные сосуды', label: 'Коронарные сосуды', tag: 'Питание сердца', color: '#ff4d4d',
      anchor: [0.2, -0.8, 0.78], explode: [0.3, -0.3, 1.05],
      desc: 'Тонкая сеть артерий и вен прямо на поверхности сердца. Они кормят саму сердечную мышцу — она не берёт кровь из полостей внутри.',
      func: 'Снабжают сердечную мышцу кислородом и питанием.',
      fact: 'Когда коронарная артерия внезапно закупоривается, часть мышцы сердца гибнет — это и есть инфаркт. Поэтому сердце «стучит» и за себя тоже.',
      builder: b
    });

    /* ---- живой ток крови по сосудам (декор): красные сгустки по артериям, синеватые по венам ---- */
    var artDrop = '#ff7a86', venDrop = '#8fa2ff';
    parts.push(flowPart('flowAorta0', 'Ток крови — аорта', 'aorta', aortaPts,
      { color: artDrop, size: 0.25, speed: 0.16, phase: 0, explode: [0.35, 1.3, 0.1] }));
    parts.push(flowPart('flowAorta1', 'Ток крови — аорта', 'aorta', aortaPts,
      { color: artDrop, size: 0.25, speed: 0.16, phase: 0.5, explode: [0.35, 1.3, 0.1] }));
    parts.push(flowPart('flowPulm0', 'Ток крови — лёгочная артерия', 'pulm', pulmPts,
      { color: venDrop, size: 0.21, speed: 0.18, phase: 0.3, explode: [0.1, 1.2, 0.55] }));
    parts.push(flowPart('flowPulm1', 'Ток крови — лёгочная артерия', 'pulm', pulmPts,
      { color: venDrop, size: 0.21, speed: 0.18, phase: 0.75, explode: [0.1, 1.2, 0.55] }));
    parts.push(flowPart('flowCorA0', 'Ток крови — коронарная артерия', 'coronary', coronA,
      { color: artDrop, size: 0.062, speed: 0.3, phase: 0, explode: [0.3, -0.3, 1.05] }));
    parts.push(flowPart('flowCorA1', 'Ток крови — коронарная артерия', 'coronary', coronA,
      { color: artDrop, size: 0.062, speed: 0.3, phase: 0.5, explode: [0.3, -0.3, 1.05] }));
    parts.push(flowPart('flowCorV0', 'Ток крови — коронарная вена', 'coronary', coronV,
      { color: venDrop, size: 0.05, speed: 0.34, phase: 0.6, explode: [0.3, -0.3, 1.05] }));
    parts.push(flowPart('flowCorB0', 'Ток крови — огибающая артерия', 'coronary', coronB,
      { color: artDrop, size: 0.056, speed: 0.3, phase: 0.2, explode: [0.3, -0.3, 1.05] }));

    return {
      parts: parts,
      animate: function (rts, time) {
        flowAnimate(rts, time);
        /* сердцебиение: два удара «люб-дуб» на цикл, деликатная амплитуда */
        var c = (time * 1.15) % 1;
        var beat = Math.exp(-Math.pow((c - 0.1) / 0.085, 2)) + 0.55 * Math.exp(-Math.pow((c - 0.34) / 0.11, 2));
        var s = 1 + 0.028 * beat;
        for (var i = 0; i < rts.length; i++) {
          var rt = rts[i], id = rt.def.id;
          if (id === 'pericardium' || id === 'aorta' || id === 'pulm' || id === 'coronary' || id === 'groove') continue;
          if (rt.def.flowPath) continue; /* капли крови — свой масштаб (появление/растворение) */
          rt.scale[0] = s; rt.scale[1] = s; rt.scale[2] = s;
        }
        for (var j = 0; j < rts.length; j++) {
          if (rts[j].def.id === 'aorta') { var a = 1 + 0.012 * beat; rts[j].scale[0] = a; rts[j].scale[1] = a; rts[j].scale[2] = a; }
        }
      }
    };
  }

  /* ================= ГЛАЗ ================= */
  function buildEye() {
    var parts = [];

    /* склера — белковая оболочка, полупрозрачная, чтобы видеть внутренности */
    var b = new MB();
    b.add(P.sphere([1.0, 0.94, 1.0], 44, 30), C('#f4f1ea'), { position: [0, 0, 0] });
    parts.push({
      id: 'sclera', name: 'Склера', label: 'Склера', tag: 'Наружная оболочка', color: '#e8e4da',
      opacity: 0.18, transparent: true, anchor: [-0.85, 0.55, 0.6],
      desc: 'Плотная белковая оболочка, которая держит форму глаза. Её передняя часть переходит в прозрачную роговицу.',
      func: 'Защищает внутренние структуры и служит местом крепления мышц.',
      fact: 'Склера занимает около 80% поверхности глазного яблока, но снаружи видна только её маленькая передняя часть — «белок глаза».',
      builder: b
    });

    /* роговица — прозрачный купол спереди */
    b = new MB();
    b.add(P.sphere([0.34, 0.34, 0.3], 32, 22), C('#bfe3f0'), { position: [0, 0, 0.82] });
    parts.push({
      id: 'cornea', name: 'Роговица', label: 'Роговица', tag: 'Прозрачное «окно»', color: '#7fc4dd',
      opacity: 0.45, transparent: true, anchor: [0.1, 0.35, 1.05],
      desc: 'Прозрачный купол на передней части глаза. Преломляет свет сильнее, чем хрусталик, — на ней приходится основная фокусировка.',
      func: 'Пропускает и фокусирует свет, защищает радужку и зрачок.',
      fact: 'В роговице нет сосудов — она питается слезой и влагой передней камеры. Поэтому её пересаживают без риска отторжения чаще других тканей.',
      builder: b
    });

    /* радужка и зрачок */
    b = new MB();
    var irisPts = ringPoints([0, 0, 0.86], [0, 0, 1], 40, 0.35);
    b.add(P.tube(irisPts, 0.19, 12, { closed: true }), C('#5b3fa8'), { position: [0, 0, 0] });
    b.add(P.sphere([0.17, 0.17, 0.06], 24, 16), C('#1a1030'), { position: [0, 0, 0.93] });
    parts.push({
      id: 'iris', name: 'Радужка и зрачок', label: 'Радужка', tag: 'Диафрагма глаза', color: '#7d5ff0',
      anchor: [0.3, 0.28, 1.02],
      desc: 'Цветная пластинка с отверстием в центре — зрачком. Мышцы радужки сужают и расширяют зрачок, регулируя поток света.',
      func: 'Регулирует, сколько света попадёт внутрь глаза.',
      fact: 'Цвет глаз задаёт количество меланина: чем его больше, тем темнее радужка. У всех младенцев радужка серо-голубая — пигмент накапливается позже.',
      builder: b
    });

    /* хрусталик */
    b = new MB();
    b.add(P.sphere([0.3, 0.3, 0.18], 32, 22), C('#cfe8f5'), { position: [0, 0, 0.42] });
    parts.push({
      id: 'lens', name: 'Хрусталик', label: 'Хрусталик', tag: 'Линза глаза', color: '#9fd8e8',
      opacity: 0.55, transparent: true, anchor: [-0.25, 0.3, 0.55],
      desc: 'Прозрачная эластичная линза. Цилиарные мышцы меняют её кривизну — глаз фокусируется на близких и далёких предметах.',
      func: 'Фокусирует свет точно на сетчатке.',
      fact: 'С возрастом хрусталик теряет эластичность — после 40 лет труднее читать вблизи. Это пресбиопия, и против неё носят очки.',
      builder: b
    });

    /* стекловидное тело */
    b = new MB();
    b.add(P.sphere([0.86, 0.8, 0.86], 36, 24), C('#dceef8'), { position: [-0.05, 0, -0.08] });
    parts.push({
      id: 'vitreous', name: 'Стекловидное тело', label: 'Стекловидное тело', tag: 'Внутренняя среда', color: '#bfe3f0',
      opacity: 0.22, transparent: true, anchor: [-0.5, -0.45, 0.2],
      desc: 'Прозрачный гель, заполняющий полость глаза между хрусталиком и сетчаткой. Придаёт глазному яблоку упругость.',
      func: 'Держит форму глаза и пропускает свет к сетчатке.',
      fact: 'Стекловидное тело на 99% состоит из воды. Плавающие в нём мельчайшие волоконца мы видим как «мушек» перед глазами.',
      builder: b
    });

    /* сетчатка — внутренняя оболочка сзади */
    b = new MB();
    b.add(P.sphere([0.88, 0.82, 0.84], 40, 26), C('#ff8a45'), { position: [-0.05, 0, -0.1] });
    parts.push({
      id: 'retina', name: 'Сетчатка', label: 'Сетчатка', tag: 'Светочувствительная оболочка', color: '#ff8a45',
      opacity: 0.3, transparent: true, anchor: [0.55, -0.5, -0.7],
      desc: 'Внутренняя оболочка с фоторецепторами — палочками и колбочками. Они превращают свет в нервные импульсы.',
      func: 'Принимает изображение и передаёт его в мозг.',
      fact: 'В сетчатке около 120 миллионов палочек (видят в сумерках) и 6–7 миллионов колбочек (отвечают за цвет).',
      builder: b
    });

    /* зрительный нерв */
    b = new MB();
    b.add(P.cylinder([0, 0, -0.9], [0, -0.1, -1.9], 0.16, 0.2, 20, true), C('#f0d9a8'));
    parts.push({
      id: 'optic', name: 'Зрительный нерв', label: 'Зрительный нерв', tag: 'Кабель в мозг', color: '#fbbf24',
      anchor: [0.35, -0.35, -1.3],
      desc: 'Пучок из более чем миллиона нервных волокон: собирает сигналы со всей сетчатки и несёт их в мозг.',
      func: 'Передаёт готовую нервную картинку в зрительную кору.',
      fact: 'Мозг получает изображение вверх ногами и «переворачивает» его. Место, где нерв выходит из глаза, слепое — там нет рецепторов.',
      builder: b
    });

    /* мышцы — верхняя и нижняя */
    b = new MB();
    b.add(capsuleMB([-0.2, 0.85, -0.3], [0.55, 0.75, 0.55], 0.11, C('#d95f6e'), 12), C('#d95f6e'));
    b.add(capsuleMB([-0.2, -0.85, -0.3], [0.55, -0.75, 0.55], 0.11, C('#c94f5e'), 12), C('#c94f5e'));
    parts.push({
      id: 'muscles', name: 'Глазодвигательные мышцы', label: 'Мышцы', tag: 'Управление взглядом', color: '#e0365f',
      pickable: false, anchor: [0.1, 1.0, 0.2],
      desc: 'Шесть мышц на каждом глазу поворачивают его с точностью до угловых минут — быстрее и точнее любого робота.',
      func: 'Поворачивают глазное яблоко и удерживают его в орбите.',
      fact: 'Быстрые движения глаз — саккады — занимают 20–80 миллисекунд. За день глаз совершает около 100 000 таких микропрыжков.',
      builder: b
    });

    /* ---- живой свет: луч от роговицы к сетчатке и бегущие искорки (декор) ---- */
    var beamMB = new MB();
    beamMB.add(P.cylinder([0.05, 0, 1.75], [-0.05, 0, -0.85], 0.03, 0.024, 12, true), C('#fff3b0'));
    parts.push({
      id: 'lightbeam', name: 'Луч света', glow: 1.3, opacity: 0.4, transparent: true,
      learnable: false, pickable: false, hotspots: false, flowOwner: 'retina', builder: beamMB
    });
    var rayPath = [[0.05, 0, 1.8], [0.03, 0.01, 0.7], [-0.01, 0, -0.3], [-0.05, 0, -0.85]];
    for (var rk = 0; rk < 3; rk++) {
      parts.push(flowPart('sparkle' + rk, 'Световая искра', 'retina', rayPath,
        { color: '#fff9c4', size: 0.045, speed: 0.45 + rk * 0.06, phase: rk / 3 }));
    }

    return { parts: parts, animate: flowAnimate };
  }

  /* ================= ЛЁГКИЕ (волна 13, п.209) ================= */
  function buildLungs() {
    var parts = [];

    /* трахея */
    var b = new MB();
    b.add(P.cylinder([0, 2.6, 0], [0, 1.1, 0], 0.34, 0.4, 20, true), C('#cbd5e1'));
    for (var tr = 0; tr < 7; tr++) {
      var ty = 1.3 + tr * 0.2;
      b.add(P.cylinder([0, ty, 0], [0, ty + 0.06, 0], 0.42, 0.42, 20, true), C('#94a3b8'));
    }
    parts.push({
      id: 'trachea', name: 'Трахея', label: 'Трахея', tag: 'Дыхательное горло', color: '#cbd5e1',
      anchor: [0.3, 2.0, 0.25],
      desc: 'Трубка из хрящевых колец, которая проводит воздух от гортани к бронхам. Изнутри выстлана ресничками, выгоняющими пыль наружу.',
      func: 'Проведение воздуха в лёгкие и защита от пыли.',
      fact: 'Хрящевые кольца держат трахею открытой, а мягкая перемычка между ними позволяет шее двигаться.',
      builder: b
    });

    /* бронхи — развилка */
    b = new MB();
    b.add(P.cylinder([0, 1.1, 0], [0.45, 0.75, 0], 0.34, 0.26, 16, true), C('#7dd3fc'));
    b.add(P.cylinder([0, 1.1, 0], [-0.45, 0.75, 0], 0.34, 0.26, 16, true), C('#7dd3fc'));
    /* бронхиальное дерево внутри лёгких */
    var brCtrlR = [[0.45, 0.75, 0], [0.95, 0.3, 0.15], [1.35, -0.3, 0.2], [1.6, -1.0, 0.1]];
    var brCtrlL = [[-0.45, 0.75, 0], [-0.95, 0.3, 0.15], [-1.35, -0.3, 0.2], [-1.6, -1.0, 0.1]];
    b.add(P.tube(P.smooth(brCtrlR, 6), 0.16, 10, { caps: true }), C('#38bdf8'));
    b.add(P.tube(P.smooth(brCtrlL, 6), 0.16, 10, { caps: true }), C('#38bdf8'));
    parts.push({
      id: 'bronchi', name: 'Бронхи', label: 'Бронхи', tag: 'Ветвление в лёгкие', color: '#38bdf8',
      anchor: [0.5, 0.7, 0.2],
      desc: 'Трахея делится на два бронха — по одному в каждое лёгкое. Внутри они ветвятся всё мельче, до бронхиол.',
      func: 'Разведение воздуха по обоим лёгким.',
      fact: 'Бронхи ветвятся как дерево: от двух главных — до тысяч бронхиол, заканчивающихся альвеолами.',
      builder: b
    });

    /* правое лёгкое — три доли, чуть шире */
    b = new MB();
    b.add(P.superellipsoid([1.35, 2.1, 1.0], 0.72, 0.72, 34, 24), C('#f0b6a8'));
    b.add(P.superellipsoid([1.15, 0.62, 0.85], 0.72, 0.72, 24, 16), C('#e89a8a'), { position: [0, 1.35, 0] });
    parts.push({
      id: 'lungR', name: 'Правое лёгкое', label: 'Правое лёгкое', tag: 'Три доли', color: '#f0b6a8',
      position: [1.05, -0.35, 0], opacity: 0.82, transparent: true,
      anchor: [1.5, 0.4, 0.7],
      desc: 'Правое лёгкое чуть шире и короче левого: место над печенью занимает печень, а долей у него три.',
      func: 'Насыщение крови кислородом и вывод углекислого газа.',
      fact: 'Правое лёгкое состоит из трёх долей и на пару процентов больше левого.',
      builder: b
    });

    /* левое лёгкое — две доли, с вырезкой под сердце */
    b = new MB();
    b.add(P.superellipsoid([1.25, 2.15, 1.0], 0.72, 0.72, 34, 24), C('#f4c4b8'));
    b.add(P.superellipsoid([1.0, 0.6, 0.8], 0.72, 0.72, 24, 16), C('#eaa898'), { position: [0, 1.4, 0] });
    parts.push({
      id: 'lungL', name: 'Левое лёгкое', label: 'Левое лёгкое', tag: 'Две доли', color: '#f4c4b8',
      position: [-1.05, -0.35, 0], opacity: 0.82, transparent: true,
      anchor: [-1.5, 0.4, 0.7],
      desc: 'Левое лёгкое уже: в нём вырезка под сердце. Долей две — верхней и нижней.',
      func: 'Насыщение крови кислородом и вывод углекислого газа.',
      fact: 'Вырезка под сердце делает левое лёгкое меньше правого — сердце «забирает» его место.',
      builder: b
    });

    /* альвеолярные грозди — намёк на альвеолы у концов бронхов */
    b = new MB();
    var alvPos = [[1.6, -1.35, 0.1], [-1.6, -1.35, 0.1], [1.3, -0.6, -0.5], [-1.3, -0.6, -0.5]];
    for (var ai = 0; ai < alvPos.length; ai++) {
      for (var aj = 0; aj < 5; aj++) {
        var aa = aj * 2.51;
        b.add(P.sphere(0.14, 10, 8), C('#fecaca'), {
          position: [alvPos[ai][0] + Math.cos(aa) * 0.2, alvPos[ai][1] + Math.sin(aa * 1.7) * 0.18, alvPos[ai][2] + Math.sin(aa) * 0.2]
        });
      }
    }
    parts.push({
      id: 'alveoli', name: 'Альвеолы', label: 'Альвеолы', tag: 'Газообмен', color: '#fecaca',
      anchor: [1.6, -1.35, 0.1],
      desc: 'Крошечные пузырьки на концах бронхиол, оплетённые капиллярами. Именно здесь кислород переходит в кровь, а углекислый газ — наружу.',
      func: 'Газообмен между воздухом и кровью.',
      fact: 'Все альвеолы обоих лёгких расправляются в поверхность размером с теннисный корт.',
      builder: b
    });

    /* диафрагма — купол под лёгкими */
    b = new MB();
    b.add(P.superellipsoid([1.9, 0.5, 1.4], 0.85, 0.85, 30, 12), C('#d95f6e'));
    parts.push({
      id: 'diaphragm', name: 'Диафрагма', label: 'Диафрагма', tag: 'Дыхательная мышца', color: '#d95f6e',
      position: [0, -2.6, 0], opacity: 0.55, transparent: true, pickable: false, hotspots: false,
      anchor: [1.2, -2.6, 0.6],
      desc: 'Мышечная перегородка под лёгкими. Опускается — происходит вдох, поднимается — выдох.',
      func: 'Главная дыхательная мышца: создаёт поток воздуха.',
      builder: b
    });

    /* ---- анимация дыхания: лёгкие и диафрагма в противофазе, цикл ~4 с ---- */
    return {
      parts: parts,
      animate: function (rts, time) {
        var breath = 0.5 - 0.5 * Math.cos(time * Math.PI * 2 / 4);
        for (var i = 0; i < rts.length; i++) {
          var rt = rts[i], id = rt.def.id;
          if (id === 'lungR' || id === 'lungL') {
            var l = 1 + 0.05 * breath;
            rt.scale[0] = l; rt.scale[1] = l; rt.scale[2] = l;
          } else if (id === 'diaphragm') {
            /* диафрагма опускается на вдохе — противофаза */
            rt.pos[1] = (rt.def.position ? rt.def.position[1] : 0) - 0.22 * breath;
          }
        }
      }
    };
  }

  /* ================= ПОЧКА (волна 13, п.210) ================= */
  function buildKidney() {
    var parts = [];

    /* тело почки — бобовидная форма (два соприкасающихся суперэллипсоида) */
    var b = new MB();
    b.add(P.superellipsoid([1.15, 1.7, 0.85], 0.75, 0.75, 32, 22), C('#b4534b'));
    parts.push({
      id: 'kidneyBody', name: 'Почка (тело)', label: 'Почка', tag: 'Бобовидный орган', color: '#b4534b',
      anchor: [0.9, 0.9, 0.5],
      desc: 'Бобовидный орган размером с компьютерную мышь. Фильтрует кровь около 40 раз в сутки, удаляя отходы с мочой.',
      func: 'Фильтрация крови, баланс воды и солей, регуляция давления.',
      fact: 'В почках около двух миллионов нефронов — микроскопических фильтров. Общая их фильтрующая площадь — с грядку.',
      builder: b
    });

    /* корковое вещество — наружный слой */
    b = new MB();
    b.add(P.superellipsoid([1.0, 1.52, 0.72], 0.75, 0.75, 28, 20), C('#d4756b'));
    parts.push({
      id: 'cortex', name: 'Корковое вещество', label: 'Кора', tag: 'Наружный слой', color: '#d4756b',
      opacity: 0.5, transparent: true, anchor: [-0.8, 1.1, 0.4],
      desc: 'Наружный слой почки, где расположены почечные тельца нефронов — здесь начинается фильтрация крови.',
      func: 'Первичная фильтрация крови в клубочках нефронов.',
      builder: b
    });

    /* почечная лоханка — воронка внутри */
    b = new MB();
    b.add(P.superellipsoid([0.45, 0.6, 0.4], 0.6, 0.6, 20, 14), C('#fcd34d'));
    parts.push({
      id: 'pelvis', name: 'Почечная лоханка', label: 'Лоханка', tag: 'Сбор мочи', color: '#fcd34d',
      opacity: 0.7, transparent: true, anchor: [0.3, 0.1, 0.35],
      desc: 'Воронка внутри почки, куда стекает моча из нефронов. Отсюда она уходит в мочеточник.',
      func: 'Сбор мочи перед отправкой в мочеточник.',
      builder: b
    });

    /* мочеточник — трубка вниз */
    b = new MB();
    var urCtrl = [[0.1, -0.4, 0.1], [0.35, -1.3, 0.15], [0.3, -2.3, 0.1], [0.45, -3.1, 0.05]];
    b.add(P.tube(P.smooth(urCtrl, 6), 0.14, 10, { caps: true }), C('#fbbf24'));
    parts.push({
      id: 'ureter', name: 'Мочеточник', label: 'Мочеточник', tag: 'Путь мочи', color: '#fbbf24',
      anchor: [0.35, -1.6, 0.15],
      desc: 'Мышечная трубка, по которой моча стекает из лоханки в мочевой пузырь. Стенки перистальтикой проталкивают её вниз.',
      func: 'Транспорт мочи в мочевой пузырь.',
      fact: 'Мочеточник работает как пищевод: волнообразное сокращение стенок двигает мочу даже против силы тяжести.',
      builder: b
    });

    /* почечная артерия и вена — ворота почки */
    b = new MB();
    b.add(P.tube(P.smooth([[2.4, 0.9, 0.2], [1.7, 0.6, 0.15], [1.15, 0.35, 0.1]], 5), 0.16, 10, { caps: true }), C('#e0365f'));
    b.add(P.tube(P.smooth([[1.15, 0.05, 0.1], [1.8, -0.2, 0.15], [2.5, -0.35, 0.2]], 5), 0.14, 10, { caps: true }), C('#5b8def'));
    parts.push({
      id: 'vessels', name: 'Почечные сосуды', label: 'Сосуды', tag: 'Артерия и вена', color: '#e0365f',
      anchor: [1.8, 0.6, 0.15],
      desc: 'Почечная артерия приводит кровь на фильтрацию, вена уносит очищенную. Через почки проходит около пятой части всей крови.',
      func: 'Подача крови на фильтрацию и отток очищенной.',
      builder: b
    });

    /* нефроны — намёк на микроскопические фильтры в корковом слое */
    b = new MB();
    for (var ni = 0; ni < 6; ni++) {
      var na = ni * 1.05, nr = 0.85;
      var nx = Math.cos(na) * nr, ny = Math.sin(na) * 1.2, nz = 0.55;
      b.add(P.sphere(0.09, 10, 8), C('#fca5a5'), { position: [nx, ny, nz] });
      b.add(P.tube(P.smooth([[nx, ny, nz], [nx * 0.6, ny * 0.6, 0.3], [0.1, ny * 0.3, 0.1]], 4), 0.035, 6, { caps: true }), C('#fda4af'));
    }
    parts.push({
      id: 'nephrons', name: 'Нефроны', label: 'Нефроны', tag: 'Микроскопические фильтры', color: '#fca5a5',
      anchor: [0.85, 0.85, 0.55],
      desc: 'Миллионы микроскопических фильтров: клубочек с капсулой и извитой каналец. Каждый день они производят около полутора литров мочи из десятков литров фильтрата.',
      func: 'Фильтрация крови и обратное всасывание нужных веществ.',
      fact: 'Из примерно 180 литров первичного фильтрата в сутки в мочу превращается лишь около полутора литров — остальное возвращается в кровь.',
      builder: b
    });

    return { parts: parts, animate: function () {} };
  }

  /* ================= СПИСОК МОДЕЛЕЙ ================= */
  window.BIO_MODELS = [
    {
      id: 'body', name: 'Тело человека', tab: 'Тело', badge: 'Анатомия человека', accent: '#c98a7f', hasExplode: true,
      about: 'Настоящая анатомия человека: кожа, скелет, мышцы, органы, сосуды и нервы — 55 кликабельных структур. Двигай ползунок «Разобрать» — части разъедутся в стороны. Нажми на любую часть, чтобы узнать её.',
      camera: { yaw: 0.35, pitch: 0.14, target: [0, 0.9, 0], fitV: 1.05, fitH: 0.52, margin: 1.05, explodeZoom: 0.62 },
      build: buildBody
    },
    {
      id: 'cell', name: 'Животная клетка', tab: 'Клетка', badge: 'Эукариотическая клетка', accent: '#4cc9f0', hasExplode: true,
      about: 'Клетка человека и животных — без клеточной стенки и хлоропластов. Внутри работают ядро, митохондрии, ЭПС, Гольджи и лизосомы: у каждого своя задача.',
      camera: { yaw: 0.42, pitch: 0.22, target: [0, -0.05, 0], fitV: 2.95, fitH: 2.75, margin: 1.1, explodeZoom: 0.42 },
      build: buildCell
    },
    {
      id: 'plant', name: 'Растительная клетка', tab: 'Растение', badge: 'Фотосинтезирующая клетка', accent: '#86efac', hasExplode: true,
      about: 'Клетка растения: жёсткая стенка из целлюлозы, большая центральная вакуоль и хлоропласты. Найди три отличия от животной клетки.',
      camera: { yaw: 0.46, pitch: 0.24, target: [0, 0, 0], fitV: 2.55, fitH: 2.55, margin: 1.1, explodeZoom: 0.38 },
      build: buildPlantCell
    },
    {
      id: 'dna', name: 'ДНК', tab: 'ДНК', badge: 'Двойная спираль', accent: '#c084fc', hasExplode: false,
      about: 'Двойная спираль ДНК: две цепи и четыре основания. Найди пары А–Т и Г–Ц — комплементарные связи держат спираль.',
      camera: { yaw: 0.25, pitch: 0.06, target: [0, 0, 0], fitV: 3.55, fitH: 1.8, margin: 1.08 },
      build: buildDNA
    },
    {
      id: 'bacteria', name: 'Бактерия', tab: 'Бактерия', badge: 'Прокариотическая клетка', accent: '#a3e635', hasExplode: false,
      about: 'Бактерия — прокариот: оформленного ядра нет, зато есть кольцевая ДНК в нуклеоиде, рибосомы, жгутики и капсула.',
      camera: { yaw: 0.32, pitch: 0.22, target: [-1.15, 0, 0], fitV: 2.0, fitH: 4.45, margin: 1.08 },
      build: buildBacteria
    },
    {
      id: 'neuron', name: 'Нейрон', tab: 'Нейрон', badge: 'Нервная клетка', accent: '#fbbf24', hasExplode: false,
      about: 'Нейрон: тело с ядром, дендриты для приёма сигналов и длинный аксон. По аксону бегут электрические импульсы.',
      camera: { yaw: 0.12, pitch: 0.12, target: [0.22, 0, 0], fitV: 2.45, fitH: 5.55, margin: 1.08 },
      build: buildNeuron
    },
    {
      id: 'virus', name: 'Бактериофаг', tab: 'Вирус', badge: 'Вирус бактерий', accent: '#c084fc', hasExplode: false,
      about: 'Бактериофаг — вирус, который атакует бактерии. Своих органоидов у него нет: только капсид с ДНК, воротничок, хвост и волокна.',
      camera: { yaw: 0.3, pitch: 0.14, target: [0, -0.12, 0], fitV: 2.95, fitH: 1.85, margin: 1.08 },
      build: buildVirus
    },
    {
      id: 'chloroplast', name: 'Хлоропласт', tab: 'Хлоропласт', badge: 'Органоид фотосинтеза', accent: '#4ade80', hasExplode: false,
      about: 'Хлоропласт — органоид фотосинтеза. Внутри лежат стопки тилакоидов с хлорофиллом, а ещё есть собственная ДНК и рибосомы.',
      camera: { yaw: 0.55, pitch: 0.5, target: [0, 0, 0], fitV: 1.2, fitH: 1.75, margin: 1.1 },
      build: buildChloroplast
    },
    {
      id: 'flower', name: 'Цветок', tab: 'Цветок', badge: 'Генеративный орган растения', accent: '#f472b6', hasExplode: false,
      about: 'Цветок — орган размножения растения. Найди тычинки, пестик и завязь: после опыления из завязи получится плод, а из семязачатков — семена.',
      camera: { yaw: 0.35, pitch: 0.2, target: [0, -0.68, 0], fitV: 1.95, fitH: 1.62, margin: 1.1 },
      build: buildFlower
    },
    {
      id: 'eye', name: 'Глаз', tab: 'Глаз', badge: 'Орган зрения', accent: '#5b3fa8', hasExplode: true,
      about: 'Глазное яблоко в разрезе: роговица и радужка спереди, хрусталик, стекловидное тело, сетчатка и зрительный нерв. Нажми на часть — расскажем, как она работает.',
      camera: { yaw: 0.1, pitch: 0.15, target: [0, 0, 0], fitV: 2.6, fitH: 2.6, margin: 1.1, explodeZoom: 0.5 },
      build: buildEye
    },
    {
      id: 'heart', name: 'Сердце', tab: 'Сердце', badge: 'Кровяной насос', accent: '#e0365f', hasExplode: true,
      about: 'Сердце — мышечный насос с четырьмя камерами. Правые отделы качают кровь к лёгким, левые — во весь организм. Смотри, как бьётся: два удара — и снова удар.',
      camera: { yaw: 0.4, pitch: 0.18, target: [0, 0.05, 0], fitV: 2.9, fitH: 3.0, margin: 1.1, explodeZoom: 0.42 },
      build: buildHeart
    },
    {
      id: 'lungs', name: 'Лёгкие', tab: 'Лёгкие', badge: 'Орган дыхания', accent: '#f0b6a8', hasExplode: false,
      about: 'Пара лёгких с трахеей, бронхами и альвеолами. Смотри, как они дышат: лёгкие расширяются на вдохе, диафрагма опускается — и воздух засасывается внутрь.',
      camera: { yaw: 0.25, pitch: 0.1, target: [0, -0.2, 0], fitV: 3.4, fitH: 2.6, margin: 1.1 },
      build: buildLungs
    },
    {
      id: 'kidney', name: 'Почка', tab: 'Почка', badge: 'Фильтр организма', accent: '#b4534b', hasExplode: false,
      about: 'Бобовидный фильтр в разрезе: корковое вещество, лоханка, мочеточник и сосуды. Внутри — миллионы нефронов, которые чистят кровь.',
      camera: { yaw: 0.5, pitch: 0.2, target: [0, -0.3, 0], fitV: 2.6, fitH: 2.4, margin: 1.1 },
      build: buildKidney
    }
  ];
})();
