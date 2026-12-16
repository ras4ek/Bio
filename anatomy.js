/* anatomy.js — реалистичная модель тела человека.
   Источник: Open Anatomy 3D (github.com/MervinR07/open-anatomy-3d),
   построено на Z-Anatomy (CC BY-SA 4.0) и BodyParts3D (CC BY-SA 2.1 JP).
   GLB декодируется в браузере официальным meshopt-декодером (MIT). */
(function () {
  'use strict';

  /* ---------- разбор GLB ---------- */
  function parseGLB(buf) {
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Не GLB');
    var off = 12, json = null, bin = null;
    while (off < buf.byteLength) {
      var len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      var chunk = new Uint8Array(buf, off + 8, len);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(chunk));
      else if (type === 0x004E4942) bin = chunk;
      off += 8 + len; if (len % 4) off += 4 - (len % 4);
    }
    if (!json || !bin) throw new Error('GLB без JSON или BIN');
    return { json: json, bin: bin };
  }

  var NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  var CSIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

  /* буфер-вью с учётом meshopt-сжатия (декодируем каждый блок один раз) */
  var bvCache = {};
  function viewData(g, bvi) {
    if (bvCache[bvi]) return bvCache[bvi];
    var bv = g.json.bufferViews[bvi];
    var out;
    if (!bv.extensions || !bv.extensions.EXT_meshopt_compression) {
      out = g.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    } else {
      var ext = bv.extensions.EXT_meshopt_compression;
      var src = g.bin.subarray(ext.byteOffset || 0, (ext.byteOffset || 0) + ext.byteLength);
      out = new Uint8Array(bv.byteLength);
      window.MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride || bv.byteStride || 0, src, ext.mode, ext.filter);
    }
    bvCache[bvi] = out;
    return out;
  }

  /* данные аксессора в виде обычного массива чисел (с учётом квантования) */
  function readAccessor(g, ai) {
    var a = g.json.accessors[ai];
    var n = NCOMP[a.type], cs = CSIZE[a.componentType];
    var raw = viewData(g, a.bufferView);
    var stride = g.json.bufferViews[a.bufferView].byteStride || (n * cs);
    var aoff = a.byteOffset || 0;
    var out = new Float32Array(a.count * n);
    var dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    for (var i = 0; i < a.count; i++) {
      var base = aoff + i * stride;
      for (var k = 0; k < n; k++) {
        var p = base + k * cs, v;
        switch (a.componentType) {
          case 5120: v = dv.getInt8(p); break;
          case 5121: v = dv.getUint8(p); break;
          case 5122: v = dv.getInt16(p, true); break;
          case 5123: v = dv.getUint16(p, true); break;
          case 5125: v = dv.getUint32(p, true); break;
          default: v = dv.getFloat32(p, true);
        }
        if (a.normalized) v = v / (a.componentType === 5120 ? 127 : (a.componentType === 5121 ? 255 : 32767));
        out[i * n + k] = v;
      }
    }
    a._decoded = out;
    return out;
  }

  function readIndices(g, ai) {
    var a = g.json.accessors[ai];
    var cs = CSIZE[a.componentType];
    var raw = viewData(g, a.bufferView);
    var stride = g.json.bufferViews[a.bufferView].byteStride || cs;
    var aoff = a.byteOffset || 0;
    var out = new Uint32Array(a.count);
    var dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    for (var i = 0; i < a.count; i++) {
      var p = aoff + i * stride;
      switch (a.componentType) {
        case 5121: out[i] = dv.getUint8(p); break;
        case 5123: out[i] = dv.getUint16(p, true); break;
        case 5125: out[i] = dv.getUint32(p, true); break;
        default: out[i] = dv.getInt16(p, true);
      }
    }
    return out;
  }

  /* применяем трансформ ноды: масштаб, поворот-кватернион, перенос */
  function xform(node, x, y, z, isNormal) {
    var s = node.scale || [1, 1, 1];
    var q = node.rotation;
    var vx = x * s[0], vy = y * s[1], vz = z * s[2];
    if (q) {
      var qx = q[0], qy = q[1], qz = q[2], qw = q[3];
      /* поворот вектора кватернионом */
      var ix = qw * vx + qy * vz - qz * vy, iy = qw * vy + qz * vx - qx * vz, iz = qw * vz + qx * vy - qy * vx, iw = -qx * vx - qy * vy - qz * vz;
      vx = ix * qw + iw * -qx + iy * -qz - iz * -qy;
      vy = iy * qw + iw * -qy + iz * -qx - ix * -qz;
      vz = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    }
    var t = node.translation;
    if (t && !isNormal) return [vx + t[0], vy + t[1], vz + t[2]];
    return [vx, vy, vz];
  }

  /* все меши GLB по именам нод */
  function extractMeshes(g) {
    var out = {};
    var nodes = g.json.nodes;
    var walk = function (ni, parent) {
      var n = nodes[ni];
      var world = parent;
      if (n.mesh === undefined) {
        (n.children || []).forEach(function (c) { walk(c, parent); });
        return;
      }
      var mesh = g.json.meshes[n.mesh];
      var acc = { pos: null, nor: null, idx: null };
      mesh.primitives.forEach(function (pr) {
        if (pr.attributes.POSITION !== undefined) acc.pos = readAccessor(g, pr.attributes.POSITION);
        if (pr.attributes.NORMAL !== undefined) acc.nor = readAccessor(g, pr.attributes.NORMAL);
        if (pr.indices !== undefined) acc.idx = readIndices(g, pr.indices);
      });
      if (!acc.pos) return;
      var count = acc.pos.length / 3;
      var pos = new Float32Array(count * 3), nor = acc.nor ? new Float32Array(count * 3) : null;
      for (var i = 0; i < count; i++) {
        var p = xform(n, acc.pos[i * 3], acc.pos[i * 3 + 1], acc.pos[i * 3 + 2], false);
        pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2];
        if (nor) {
          var nn = xform(n, acc.nor[i * 3], acc.nor[i * 3 + 1], acc.nor[i * 3 + 2], true);
          var ln = Math.hypot(nn[0], nn[1], nn[2]) || 1;
          nor[i * 3] = nn[0] / ln; nor[i * 3 + 1] = nn[1] / ln; nor[i * 3 + 2] = nn[2] / ln;
        }
      }
      out[n.name] = { pos: pos, nor: nor, idx: acc.idx };
      (n.children || []).forEach(function (c) { walk(c, world); });
    };
    (g.json.scenes[0].nodes || []).forEach(function (ni) {
      var n = nodes[ni];
      /* у групп нет меша — спускаемся без трансформа (он единичный) */
      walk(ni, null);
    });
    return out;
  }

  /* ---------- карта частей ---------- */
  var C = { bone: '#e9e1cd', bone2: '#cfc3a8', nerve: '#b9a0e8', muscle: '#c9576a', organ: '#d98a8a', art: '#d9404b', ven: '#4a63c8', resp: '#dd93a4', gut: '#dd9a90', skin: '#f2c9a8' };

  /* каждая запись: meshes — имена мешей GLB, сливаемых в одну часть */
  var SPEC = [
    /* кожа — прозрачный силуэт */
    { id: 'skin', meshes: ['skin'], learnable: false, pickable: false, opacity: 0.05, transparent: true, color: C.skin, name: 'Кожа', tag: 'Самый большой орган' },

    /* опорно-двигательная: кости */
    { id: 'skull', meshes: ['skull'], color: C.bone, name: 'Череп', tag: 'Костный шлем', desc: '22 кости, соединённые швами, образуют самый прочный «шлем» тела.', func: 'Защищает мозг и задаёт форму лица.', fact: 'У новорождённого кости черепа ещё подвижны — поэтому головка малыша может проходить по родовым путям.' },
    { id: 'mandible', meshes: ['mandible', 'teeth'], color: C.bone2, name: 'Челюсть и зубы', tag: 'Жевательный аппарат', desc: 'Нижняя челюсть — единственная подвижная кость черепа, а 32 зуба перетирают пищу.', func: 'Откусывают и пережёвывают еду, участвуют в речи.', fact: 'Эмаль зуба тверже кости — самое прочное вещество тела. Но не восстанавливается.' },
    { id: 'spine', meshes: ['spine_cervical', 'spine_thoracic', 'spine_lumbar'], color: C.bone2, name: 'Позвоночник', tag: 'Ось тела', desc: '33 позвонка с упругими дисками между ними. Внутри — канал со спинным мозгом.', func: 'Держит тело, защищает спинной мозг, даёт гибкость.', fact: 'Позвоночник S-образный, как рессора: он гасит удары при каждом шаге.' },
    { id: 'sternum', meshes: ['sternum'], color: C.bone, name: 'Грудина', tag: 'Центр груди', desc: 'Плоская кость посередине груди, к которой крепятся рёбра.', func: 'Замыкает грудную клетку спереди и защищает сердце.', fact: 'В губчатом веществе грудины, как и в тазу, всю жизнь работает красный костный мозг.' },
    { id: 'ribs', meshes: ['ribs_l', 'ribs_r'], color: C.bone, name: 'Рёбра', tag: '12 пар', desc: 'Двенадцать пар изогнутых костей от позвоночника к грудине.', func: 'Оберегают сердце и лёгкие, расходятся на вдохе.', fact: 'Самые нижние пары — «плавающие»: они крепятся только к позвоночнику.' },
    { id: 'clavicles', meshes: ['clavicle_l', 'clavicle_r'], color: C.bone2, name: 'Ключицы', tag: 'Распорка плеч', desc: 'S-образные косточки между грудиной и лопаткой.', func: 'Отводят плечи от груди, чтобы руки могли свободно двигаться.', fact: 'Ключица ломается чаще любой другой кости — обычно при падении на плечо.' },
    { id: 'scapulae', meshes: ['scapula_l', 'scapula_r'], color: C.bone2, name: 'Лопатки', tag: 'Платформа плеча', desc: 'Треугольные кости на спине, скользящие по рёбрам.', func: 'Крепят руку к корпусу и служат опорой для мышц плеча.', fact: 'Лопатка «плавает» на мышцах: она не сочленяется со скелетом суставом напрямую.' },
    { id: 'pelvis', meshes: ['pelvis'], color: C.bone2, name: 'Таз', tag: 'Опора корпуса', desc: 'Костное кольцо, соединяющее позвоночник с ногами.', func: 'Переносит вес тела на ноги, защищает органы малого таза.', fact: 'Через таз к ногам идут мощные сосуды и нервы — его называют «розеткой» тела.' },
    { id: 'humerus', meshes: ['humerus_l', 'humerus_r'], color: C.bone, name: 'Плечевая кость', tag: 'От плеча до локтя', desc: 'Длинная кость руки между плечевым и локтевым суставом.', func: 'Рычаг для подъёма и броска.', fact: 'Головка плечевой кости — самый подвижный «шарнир» тела: рука может вращаться почти во все стороны.' },
    { id: 'forearm', meshes: ['forearm_l', 'forearm_r'], color: C.bone, name: 'Кости предплечья', tag: 'Локтевая и лучевая', desc: 'Две параллельные кости от локтя до запястья.', func: 'Поворот кисти: кости крест-накрест перекрещиваются при вращении.', fact: 'Поверти запястьем ладонью вверх-вниз — это лучевая кость «наматывается» на локтевую.' },
    { id: 'hands', meshes: ['hand_l', 'hand_r'], color: C.bone2, name: 'Кости кисти', tag: '27 костей в каждой', desc: 'Запястье, пястье и фаланги пальцев — четверть всех костей тела в двух кистях.', func: 'Точный захват: от удержания ручки до игры на гитаре.', fact: 'Большой палец противоположен остальным — без него рука теряет половину ловкости.' },
    { id: 'femur', meshes: ['femur_l', 'femur_r'], color: C.bone, name: 'Бедренная кость', tag: 'Самая крепкая', desc: 'Самая длинная и прочная кость тела — от таза до колена.', func: 'Держит вес тела и даёт главный толчок при ходьбе и прыжке.', fact: 'Бедренная кость выдерживает нагрузку до 30 весов тела — прочнее бетона при том же весе.' },
    { id: 'patella', meshes: ['patella_l', 'patella_r'], color: C.bone2, name: 'Надколенник', tag: 'Коленная чашка', desc: 'Маленькая треугольная кость, «блок» перед коленным суставом.', func: 'Увеличивает рычаг мышцы бедра при разгибании колена.', fact: 'Это самая крупная сесамовидная кость — такие кости растут внутри сухожилий.' },
    { id: 'lowerleg', meshes: ['lower_leg_l', 'lower_leg_r'], color: C.bone, name: 'Кости голени', tag: 'Большая и малоберцовая', desc: 'Большая берцовая держит вес, малоберцовая стабилизирует голеностоп.', func: 'Передают толчок от бедра к стопе.', fact: 'Удар внутренней стороной голени так болезненный, потому что малоберцовая кость лежит прямо под кожей.' },
    { id: 'feet', meshes: ['foot_l', 'foot_r'], color: C.bone2, name: 'Кости стопы', tag: '26 костей в каждой', desc: 'Свод из костей, связок и мышц, работающий как рессора.', func: 'Амортизируют каждый шаг и отталкивают тело вперёд.', fact: 'Свод стопы «пружинит»: при беге он поглощает нагрузку в 3 раза больше веса тела.' },

    /* нервная система */
    { id: 'brain', meshes: ['brain'], color: C.nerve, name: 'Большой мозг', tag: '86 миллиардов нейронов', desc: 'Складчатая кора из серого вещества — центр мышления и памяти.', func: 'Управляет телом, хранит память, рождает мысли.', fact: '2% веса тела потребляют 20% всей энергии — ты буквально думаешь на калориях.' },
    { id: 'cerebellum', meshes: ['cerebellum'], color: '#a98fd8', name: 'Мозжечок', tag: 'Координация', desc: 'Маленький «второй мозг» под затылком с половиной всех нейронов тела.', func: 'Держит равновесие и точность движений — от ходьбы до письма.', fact: 'Мозжечок опережает движения: он «предсказывает», куда попадёт рука, и успевает поправить.' },
    { id: 'brainstem', meshes: ['brainstem'], color: '#a98fd8', name: 'Ствол мозга', tag: 'Автоматика жизни', desc: 'Кабель между мозгом и спинным мозгом.', func: 'Управляет дыханием, сердцебиением и пробуждением — не выключаясь никогда.', fact: 'Повреждение ствола мозга опаснее повреждения коры: без его «автоматики» дыхание останавливается.' },
    { id: 'spinalcord', meshes: ['spinal_cord'], color: '#a98fd8', name: 'Спинной мозг', tag: 'Главный кабель', desc: 'Нервный тяж в канале позвоночника, толщиной с палец.', func: 'Передаёт команды мозга телу и обратно, сам управляет рефлексами.', fact: 'Дёрнул ногу при ударе молоточка — это спинной мозг среагировал быстрее, чем мозг понял.' },
    { id: 'nerves', meshes: ['cranial_nerves'], color: C.nerve, name: 'Черепные нервы', tag: '12 пар', desc: 'Нервы, выходящие прямо из мозга к лицу и органам чувств.', func: 'Несут зрение, вкус, слух и управляют мимикой.', fact: 'Блуждающий нерв (X пара) тянется до живота и замедляет сердце после еды.' },
    { id: 'pituitary', meshes: ['pituitary'], color: '#a98fd8', name: 'Гипофиз', tag: 'Гормональный дирижёр', desc: 'Горошина размером с горошину под мозгом.', func: 'Выпускает гормоны роста и командует другими железами.', fact: 'Гормон роста выделяется именно во сне — недосыпающие подростки буквально растут медленнее.' },
    { id: 'eyes', meshes: ['eye_l', 'eye_r'], color: '#7fb8d8', name: 'Глаза', tag: 'Оптика тела', desc: 'Шар с линзой и «фотоплёнкой» — сетчаткой из миллионов палочек и колбочек.', func: 'Превращают свет в нервные сигналы — 80% информации о мире.', fact: 'Глаз различает около 10 миллионов оттенков, а «фотографирует» 10 кадров в секунду непрерывно.' },

    /* дыхание и речь */
    { id: 'lungs', meshes: ['lung_l', 'lung_r'], color: C.resp, name: 'Лёгкие', tag: 'Обмен газов', desc: 'Пара губчатых мешков с миллионами пузырьков-альвеол.', func: 'Отдают в кровь кислород и забирают углекислый газ.', fact: 'Расправь все альвеолы — получится теннисный корт. Всё упаковано в твоей груди.' },
    { id: 'trachea', meshes: ['trachea', 'bronchi'], color: '#b8d8e8', name: 'Трахея и бронхи', tag: 'Дыхательное дерево', desc: 'Хрящевые трубки, по которым воздух идёт к лёгким.', func: 'Проводят и согревают воздух, реснички вычищают пыль.', fact: 'Бронхи ветвятся 23 раза — до тоньше волоса, заканчиваясь альвеолами.' },
    { id: 'larynx', meshes: ['larynx'], color: C.resp, name: 'Гортань', tag: 'Голосовой аппарат', desc: 'Коробка с голосовыми связками между глоткой и трахеей.', func: 'Создаёт голос: связки вибрируют, как струны.', fact: 'У мужчин связки длиннее — голос ниже. У альта-скрипки частота «струн» совпадает со связками ребёнка.' },
    { id: 'pharynx', meshes: ['pharynx'], color: C.resp, name: 'Глотка', tag: 'Перекрёсток', desc: 'Мышечная воронка, где пересекаются пути еды и воздуха.', func: 'Проводит еду в пищевод, воздух — в гортань.', fact: 'Надгортанник — «стрелка-переключатель»: он закрывает вход в трахею при каждом глотке.' },

    /* сердце и сосуды */
    { id: 'heart', meshes: ['heart', 'coronary_arteries'], color: '#c0392b', name: 'Сердце', tag: 'Насос', desc: 'Мышечный насос с четырьмя камерами, гонящий кровь по двум кругам.', func: 'Доставляет кислород и питание каждой клетке.', fact: 'Около 100 000 ударов в день, без выходных.' },
    { id: 'pulmonary', meshes: ['pulmonary_vessels'], color: '#7a8fd0', name: 'Лёгочные сосуды', tag: 'Малый круг', desc: 'Артерии и вены между сердцем и лёгкими.', func: 'Несут кровь на «заправку» кислородом в лёгкие.', fact: 'Это единственные артерии, несущие венозную кровь, — и наоборот у вен.' },
    { id: 'aorta', meshes: ['aorta'], color: C.art, name: 'Аорта', tag: 'Главная магистраль', desc: 'Самая большая артерия — с садовый шланг в диаметре у выхода из сердца.', func: 'Принимает мощный толчок сердца и раздаёт кровь телу.', fact: 'Стенка аорты упругая, как камера: она сглаживает толчки в ровный поток.' },
    { id: 'carotids', meshes: ['carotid_l', 'carotid_r'], color: C.art, name: 'Сонные артерии', tag: 'Питание мозга', desc: 'Пара артерий на шее, кровоснабжающих голову.', func: 'Доставляют мозгу пятую часть всей крови.', fact: 'На них есть датчики давления — именно они заставляют «зашуметь в ушах» при резком вставании.' },
    { id: 'venacava', meshes: ['vena_cava_superior', 'vena_cava_inferior'], color: C.ven, name: 'Полые вены', tag: 'Возврат крови', desc: 'Две крупнейшие вены — верхняя и нижняя.', func: 'Собирают всю венозную кровь тела и несут её к сердцу.', fact: 'Через нижнюю полую вену проходит до 4 литров крови в минуту в покое.' },
    { id: 'arteries', meshes: ['arteries_head', 'arteries_thorax', 'arteries_abdomen', 'arteries_pelvis', 'arteries_arm_l', 'arteries_arm_r', 'arteries_leg_l', 'arteries_leg_r'], color: C.art, name: 'Артерии', tag: 'Кровь от сердца', desc: 'Сеть толстых упругих сосудов от аорты до кончиков пальцев.', func: 'Разносят артериальную кровь с кислородом.', fact: 'Все сосуды тела в одну линию — 100 000 км: дважды вокруг Земли.' },
    { id: 'veins', meshes: ['veins_thorax', 'veins_abdomen', 'veins_pelvis', 'veins_arm_l', 'veins_arm_r', 'veins_leg_l', 'veins_leg_r'], color: C.ven, name: 'Вены', tag: 'Кровь к сердцу', desc: 'Сеть возвратных сосудов с клапанами против обратного тока.', func: 'Собирают кровь от органов и несут к сердцу.', fact: 'Мышцы ног — «второе сердце»: сжимаясь, они выталкивают венозную кровь вверх.' },

    /* пищеварение */
    { id: 'esophagus', meshes: ['esophagus'], color: C.gut, name: 'Пищевод', tag: 'Мускульный лифт', desc: 'Мускульная трубка длиной 25 см от глотки до желудка.', func: 'Проталкивает еду волной сокращений — даже вверх головой.', fact: 'Перистальтика работает против гравитации: космонавты едят без проблем.' },
    { id: 'stomach', meshes: ['stomach'], color: '#d98a5a', name: 'Желудок', tag: 'Реактор', desc: 'Мешок, где еда перемешивается с кислотой и ферментами.', func: 'Расщепляет белки, убивает микробов кислотой.', fact: 'Кислота желудка растворяет металл — слизистая обновляется каждые 3–4 дня, чтобы не переварить саму себя.' },
    { id: 'liver', meshes: ['liver'], color: '#8f4a3a', name: 'Печень', tag: 'Химзавод', desc: 'Самый тяжёлый орган — 1,5 кг химических реакций.', func: 'Фильтрует кровь, запасает глюкозу, строит белки и жёлчь.', fact: 'Даже из 30% печени вырастает полноценный орган — уникальная регенерация.' },
    { id: 'gallbladder', meshes: ['gallbladder'], color: '#7ca85a', name: 'Жёлчный пузырь', tag: 'Жёлчь', desc: 'Мешочек под печенью объёмом с яйцо.', func: 'Копит жёлчь и выдаёт её в кишечник при еде.', fact: 'Камни в нём — затвердевшая жёлчь: до 80% холестерина.' },
    { id: 'pancreas', meshes: ['pancreas'], color: '#d8b87a', name: 'Поджелудочная железа', tag: 'Двойной агент', desc: 'Железа за желудком: внешняя часть даёт ферменты, внутренняя — гормоны.', func: 'Инсулин управляет сахаром крови, ферменты переваривают еду.', fact: 'Её ферменты настолько агрессивны, что при воспалении железа переваривает саму себя.' },
    { id: 'intestines', meshes: ['small_intestine'], color: C.gut, name: 'Тонкий кишечник', tag: '7 метров', desc: 'Самая длинная часть пищеварения — свёрнута в животе в петли.', func: 'Всасывает питательные вещества в кровь.', fact: 'Его ворсинки увеличивают площадь всасывания до 30 м² — как теннисный корт.' },
    { id: 'colon', meshes: ['colon', 'appendix'], color: '#c98a7f', name: 'Толстый кишечник', tag: 'Вода и микробы', desc: 'Широкая лента вокруг живота с аппендиксом в начале.', func: 'Забирает воду, копит 100 триллионов полезных бактерий.', fact: 'Бактерии толстой кишки производят витамины K и B — бесплатно, каждый день.' },

    /* прочие органы */
    { id: 'kidneys', meshes: ['kidney_l', 'kidney_r'], color: '#a34a3f', name: 'Почки', tag: 'Фильтры', desc: 'Пара бобов у задней стенки живота.', func: 'Фильтруют кровь, выводят отходы, держат баланс воды и солей.', fact: 'Через почки проходит 180 литров жидкости в сутки — на выходе 1,5 литра мочи.' },
    { id: 'adrenals', meshes: ['adrenal_l', 'adrenal_r'], color: '#e8c05a', name: 'Надпочечники', tag: 'Гормоны стресса', desc: 'Две «шапочки» на верхушках почек.', func: 'Выпускают адреналин и кортизол — реакцию «бей или беги».', fact: 'Адреналин в крови действует секунды, но эффект держится минуты — «гормон-ракета».' },
    { id: 'ureters', meshes: ['ureter_l', 'ureter_r'], color: '#d9b08a', name: 'Мочеточники', tag: 'Трубки оттока', desc: 'Пара мышечных трубок от почек к пузырю.', func: 'Перекачивают мочу волной сокращений — тоже против гравитации.', fact: 'В них есть клапан, не пускающий мочу обратно в почки.' },
    { id: 'bladder', meshes: ['bladder'], color: '#d8c05a', name: 'Мочевой пузырь', tag: 'Резервуар', desc: 'Мускульный мешок, растягивающийся от 300 до 600 мл.', func: 'Копит мочу и командует позывом через нервы.', fact: 'Стенки из особого переходного эпителия — единственная ткань, которая умеет так растягиваться.' },
    { id: 'spleen', meshes: ['spleen'], color: '#8a4a8a', name: 'Селезёнка', tag: 'Фильтр крови', desc: 'Мягкий орган слева под рёбрами.', func: 'Ловит старые эритроциты и хранит запас иммунных клеток.', fact: 'При необходимости селезёнка выжимает в кровь запас эритроцитов — «допинг» самого тела.' },
    { id: 'thymus', meshes: ['thymus'], color: '#e8a87a', name: 'Тимус', tag: 'Академия иммунитета', desc: 'Железа за грудиной, большая в детстве.', func: 'Обучает Т-лимфоцитов не атаковать своё тело.', fact: 'После полового созревания тимус постепенно заменяется жиром — школа иммунитета выпускается.' },
    { id: 'tongue', meshes: ['tongue'], color: '#d87a7a', name: 'Язык', tag: 'Мышца-миллионер', desc: 'Пучок из восьми мышц с 10 000 вкусовых сосочков.', func: 'Перемешивает еду, тестирует вкус и делает речь возможной.', fact: 'Язык — самая гибкая мышца тела: он работает во всех направлениях без устали.' },
    { id: 'salivary', meshes: ['salivary_glands'], color: '#e8b8a0', name: 'Слюнные железы', tag: 'Три пары', desc: 'Железы у ушей, под челюстью и под языком.', func: 'Выпускают 1–1,5 литра слюны в день — смачивают еду и убивают микробов.', fact: 'Слюна начинает переваривать крах ещё во рту: долго жуёшь хлеб — он сладкий.' },
    { id: 'diaphragm', meshes: ['diaphragm'], color: '#c07070', name: 'Диафрагма', tag: 'Мышца дыхания', desc: 'Купол из мышц, разделяющий грудь и живот.', func: 'Работает насосом дыхания: опускается — вдох, поднимается — выдох.', fact: 'Диафрагма сокращается 20 000 раз в сутки. Икота — это её судорога.' },
    { id: 'pelvicfloor', meshes: ['pelvic_floor'], color: '#c08a9a', name: 'Тазовое дно', tag: 'Мускульный гамак', desc: 'Мускульная мембрана на дне таза.', func: 'Держит органы малого таза и участвует в опорожнении.', fact: 'Оно работает как гамак для мочевого пузыря и кишечника — и тренируется, как любая мышца.' },
    { id: 'reproductive', meshes: ['reproductive', 'prostate'], color: '#c090a0', name: 'Репродуктивные органы', tag: 'Продолжение рода', desc: 'Органы половой системы — гормоны и клетки размножения.', func: 'Производят половые клетки и гормоны полового созревания.', fact: 'Половые гормоны управляют не только размножением, но и ростом костей и мышц в подростковом возрасте.' },

    /* мышцы — сгруппированы по зонам */
    { id: 'm_torso', meshes: ['chest_muscles_l', 'chest_muscles_r', 'trapezius_l', 'trapezius_r', 'abdominal_muscles', 'back_muscles_l', 'back_muscles_r', 'intercostals_l', 'intercostals_r'], color: C.muscle, name: 'Мышцы туловища', tag: 'Корпус', desc: 'Грудные, спинные, трапеции, пресс и межрёберные мышцы.', func: 'Держат позвоночник, двигают плечи и рёбра, помогают дыханию.', fact: 'Мышцы кора — «естественный корсет»: тренированный пресс снимает нагрузку со спины.' },
    { id: 'm_arm', meshes: ['deltoid_l', 'deltoid_r', 'shoulder_muscles_l', 'shoulder_muscles_r', 'rotator_cuff_l', 'rotator_cuff_r', 'upper_arm_muscles_l', 'upper_arm_muscles_r', 'forearm_muscles_l', 'forearm_muscles_r', 'hand_muscles_l', 'hand_muscles_r'], color: '#b84a5e', name: 'Мышцы рук', tag: 'Дельты и хваты', desc: 'От дельтовидной мышцы на плече до мелких мышц кисти.', func: 'Поднимают, тянут, хватают и дают точность пальцам.', fact: 'Двуглавая мышца — сгибатель, трёхглавая — разгибатель: они работают в паре «антагонистов».' },
    { id: 'm_leg', meshes: ['gluteal_l', 'gluteal_r', 'iliopsoas_l', 'iliopsoas_r', 'adductors_l', 'adductors_r', 'quadriceps_l', 'quadriceps_r', 'hamstrings_l', 'hamstrings_r', 'calf_l', 'calf_r', 'shin_muscles_l', 'shin_muscles_r'], color: '#d06a7a', name: 'Мышцы ног', tag: 'Крупнейшие мышцы', desc: 'Ягодичные, четырёхглавая, задней поверхности бедра, икры.', func: 'Ходьба, бег, прыжки — и «второе сердце» для венозной крови.', fact: 'Икроножная мышца сжимает вены при каждом шаге, качая кровь к сердцу.' },
    { id: 'm_neck', meshes: ['neck_muscles_l', 'neck_muscles_r'], color: '#b86a7a', name: 'Мышцы шеи', tag: 'Держатели головы', desc: 'Глубокие и поверхностные мышцы между головой и туловищем.', func: 'Поворачивают и наклоняют голову, помогают дыханию и глотанию.', fact: 'Голова весит 5 кг — «компьютер на шее». Опущенные к телефону 45° нагружают шею как 22-килограммовый рюкзак.' }
  ];

  /* ---------- сборка частей из мешей GLB ---------- */
  function hexToRGB(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  function buildBodyFromGLB(meshes) {
    var parts = [];
    var cBody = [0, 0.95, 0];
    SPEC.forEach(function (sp) {
      var list = sp.meshes.filter(function (n) { return meshes[n]; });
      if (!list.length) return;
      /* объём */
      var vCount = 0, iCount = 0;
      list.forEach(function (n) { vCount += meshes[n].pos.length / 3; iCount += meshes[n].idx.length; });
      var pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), idx = new Uint32Array(iCount), col = new Float32Array(vCount * 3);
      var rgb = hexToRGB(sp.color || C.organ);
      var vo = 0, io = 0, min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
      list.forEach(function (n) {
        var m = meshes[n];
        pos.set(m.pos, vo * 3);
        if (m.nor) nor.set(m.nor, vo * 3);
        var vc = m.pos.length / 3;
        for (var v = vo; v < vo + vc; v++) {
          col[v * 3] = rgb[0]; col[v * 3 + 1] = rgb[1]; col[v * 3 + 2] = rgb[2];
        }
        for (var i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo;
        io += m.idx.length; vo += vc;
        for (var v = 0; v < vc; v++) {
          for (var k = 0; k < 3; k++) {
            var val = m.pos[v * 3 + k];
            if (val < min[k]) min[k] = val;
            if (val > max[k]) max[k] = val;
          }
        }
      });
      var center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      /* якорь — у края детали, подальше от центра тела */
      var ax = center[0] + (center[0] >= 0 ? 1 : -1) * Math.max((max[0] - min[0]) / 2 * 0.55, 0.1);
      var az = center[2] + (center[2] >= 0 ? 1 : -1) * Math.max((max[2] - min[2]) / 2 * 0.55, 0.08);
      /* вектор разборки — от центра тела наружу, слой зависит от группы */
      var dx = center[0] - cBody[0], dy = center[1] - cBody[1], dz = center[2] - cBody[2];
      var ln = Math.hypot(dx, dy, dz) || 1;
      var power = sp.id === 'skin' ? 0 : (sp.id.indexOf('m_') === 0 ? 0.5 : 0.72);
      var ez = sp.id === 'skin' ? 0 : (sp.id === 'heart' || sp.id === 'stomach' || sp.id === 'intestines' || sp.id === 'liver' || sp.id === 'colon' || sp.id === 'lungs' ? 0.55 : 0.12);
      parts.push({
        id: sp.id, name: sp.name, label: sp.name, tag: sp.tag || '', color: sp.color,
        opacity: sp.opacity, transparent: !!sp.transparent, pickable: sp.pickable !== false,
        learnable: sp.learnable !== false,
        anchor: [ax, center[1], az],
        explode: sp.id === 'skin' ? [0, 0, 0] : [dx / ln * power, dy / ln * power * 0.7, dz / ln * power * 0.5 + ez],
        /* прямые буферы — MeshBuilder не нужен, createPartBuffers читает pos/nor/col/idx */
        pos: pos, nor: nor, col: col, idx: idx,
        builder: null,
        desc: sp.desc || '', func: sp.func || '', fact: sp.fact || ''
      });
    });
    /* parts идут с прямыми массивами — но engine ожидает def.builder; адаптер ниже */
    parts.forEach(function (p) {
      var raw = { pos: p.pos, nor: p.nor, col: p.col, idx: p.idx };
      p.builder = { add: function () {}, append: function () {}, pos: raw.pos, nor: raw.nor, col: raw.col, idx: raw.idx };
      delete p.pos; delete p.nor; delete p.col; delete p.idx;
    });
    return {
      parts: parts,
      animate: function (rts, time) {
        var c = (time * 1.15) % 1;
        var beat = Math.exp(-Math.pow((c - 0.1) / 0.085, 2)) + 0.55 * Math.exp(-Math.pow((c - 0.34) / 0.11, 2));
        for (var i = 0; i < rts.length; i++) {
          if (rts[i].def.id === 'heart') {
            var s = 1 + 0.028 * beat;
            rts[i].scale[0] = s; rts[i].scale[1] = s; rts[i].scale[2] = s;
          }
        }
      }
    };
  }

  /* ---------- публичный ленивый загрузчик ---------- */
  var started = false;
  function start(onDone, onState) {
    if (started) return;
    started = true;
    if (!window.MeshoptDecoder || typeof window.MeshoptDecoder.decodeGltfBuffer !== 'function') {
      onState && onState('fail'); return;
    }
    onState && onState('fetch');
    window.MeshoptDecoder.ready.then(function () {
      onState && onState('fetch');
      return fetch('assets/anatomy-male.glb');
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then(function (buf) {
        onState && onState('decode');
        /* отдадим поток декодирования через setTimeout, чтобы не морозить интерфейс */
        return new Promise(function (res) {
          setTimeout(function () {
            var g = parseGLB(buf);
            var meshes = extractMeshes(g);
            res(buildBodyFromGLB(meshes));
          }, 30);
        });
      })
      .then(function (built) { onState && onState('done'); onDone && onDone(built); })
      .catch(function (err) {
        console.error('Не удалось загрузить анатомию', err);
        onState && onState('fail');
      });
  }

  window.BIO_ANATOMY = { start: start, reset: function () { started = false; }, specCount: SPEC.length, spec: SPEC };
})();
