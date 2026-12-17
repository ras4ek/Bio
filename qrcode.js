/* БиоЛаб — минимальный генератор QR-кодов (п.259, волна 16).
   Самодостаточная реализация стандарта QR (ISO/IEC 18004): байтовый режим,
   версии 1–5, уровень коррекции M, автоматический выбор маски.
   Без внешних библиотек — сайт работает офлайн. Экспорт: window.BioQR.encode(text) -> матрица модулей. */
(function (global) {
  'use strict';

  /* ---------- GF(256), примитивный полином 0x11d ---------- */
  var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gmul(a, b) { return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }

  /* ---------- RS-блоки: [число блоков, всего кодовых слов, данных] для уровня M ---------- */
  var RS_M = {
    1: [[1, 26, 16]],
    2: [[1, 44, 28]],
    3: [[1, 70, 44]],
    4: [[2, 50, 32]],
    5: [[2, 67, 43]]
  };
  var ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30] };

  function rsGenerator(nEc) {
    var poly = [1];
    for (var i = 0; i < nEc; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) {
        next[k] = (poly[k] || 0) ^ gmul(poly[k - 1] || 0, EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, nEc) {
    var gen = rsGenerator(nEc);
    var rem = new Array(nEc).fill(0);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ rem[0];
      rem.shift(); rem.push(0);
      for (var j = 0; j < nEc; j++) rem[j] ^= gmul(gen[j + 1] || 0, factor);
    }
    return rem;
  }

  /* ---------- битовый поток ---------- */
  function BitBuffer() { this.bits = []; }
  BitBuffer.prototype.put = function (num, len) {
    for (var i = len - 1; i >= 0; i--) this.bits.push((num >>> i) & 1);
  };
  BitBuffer.prototype.length = function () { return this.bits.length; };

  function toUtf8(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  /* ---------- сборка данных ---------- */
  function buildData(text, version) {
    var bytes = toUtf8(text);
    var buf = new BitBuffer();
    buf.put(4, 4);                       /* режим: байтовый */
    var ccLen = version < 10 ? 8 : 16;
    buf.put(bytes.length, ccLen);
    for (var i = 0; i < bytes.length; i++) buf.put(bytes[i], 8);

    var dataCap = RS_M[version].reduce(function (s, b) { return s + b[0] * b[2]; }, 0) * 8;
    if (buf.length() + 4 > dataCap) return null;   /* не влезает — вызывающий возьмёт версию выше */
    buf.put(0, Math.min(4, dataCap - buf.length()));       /* терминатор */
    while (buf.length() % 8 !== 0) buf.bits.push(0);
    var PAD = [0xec, 0x11], p = 0;
    while (buf.length() < dataCap) buf.put(PAD[p++ % 2], 8);

    var raw = [];
    for (var b = 0; b < buf.length(); b += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | buf.bits[b + k];
      raw.push(v);
    }

    /* разрезаем на блоки, считаем EC для каждого, чередуем */
    var blocks = [], dPos = 0, ecAll = [];
    RS_M[version].forEach(function (spec) {
      for (var n = 0; n < spec[0]; n++) {
        var dCount = spec[2];
        var chunk = raw.slice(dPos, dPos + dCount); dPos += dCount;
        blocks.push(chunk);
        ecAll.push(rsEncode(chunk, spec[1] - dCount));
      }
    });
    var out = [], maxD = 0, maxE = 0;
    blocks.forEach(function (ch) { maxD = Math.max(maxD, ch.length); });
    ecAll.forEach(function (ch) { maxE = Math.max(maxE, ch.length); });
    for (var i2 = 0; i2 < maxD; i2++) blocks.forEach(function (ch) { if (i2 < ch.length) out.push(ch[i2]); });
    for (var j2 = 0; j2 < maxE; j2++) ecAll.forEach(function (ch) { if (j2 < ch.length) out.push(ch[j2]); });
    return out;
  }

  /* ---------- функции-паттерны матрицы ---------- */
  function makeMatrix(version) {
    var size = 17 + version * 4;
    var m = [], i, j;
    for (i = 0; i < size; i++) { m.push(new Array(size).fill(null)); }

    function finder(row, col) {
      for (var r = -1; r <= 7; r++) {
        for (var c = -1; c <= 7; c++) {
          var rr = row + r, cc = col + c;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          var dark = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
                     (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
                     (r >= 2 && r <= 4 && c >= 2 && c <= 4);
          m[rr][cc] = dark ? 1 : 0;
        }
      }
    }
    finder(0, 0); finder(size - 7, 0); finder(0, size - 7);

    for (i = 8; i < size - 8; i++) { m[6][i] = i % 2 === 0 ? 1 : 0; m[i][6] = i % 2 === 0 ? 1 : 0; }

    var ac = ALIGN[version];
    for (i = 0; i < ac.length; i++) {
      for (j = 0; j < ac.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === ac.length - 1) || (i === ac.length - 1 && j === 0)) continue;
        var cy = ac[i], cx = ac[j];
        for (var r2 = -2; r2 <= 2; r2++) for (var c2 = -2; c2 <= 2; c2++) {
          m[cy + r2][cx + c2] = (Math.max(Math.abs(r2), Math.abs(c2)) !== 1) ? 1 : 0;
        }
      }
    }

    /* резерв областей типовой информации (после тайминга: (6,8) и (8,6) остаются метками времени) */
    for (i = 0; i < 9; i++) { m[8][i] = 0; m[i][8] = 0; }
    for (i = 0; i < 8; i++) { m[8][size - 1 - i] = 0; m[size - 1 - i][8] = 0; }
    m[size - 8][8] = 1; /* тёмный модуль */
    m[6][8] = 1; m[8][6] = 1; /* пересечение резерва и меток времени — тайминг продолжается (чётные позиции тёмные) */
    return m;
  }

  function placeData(m, data, maskFn) {
    var size = m.length, bit = 7, idx = 0, dir = -1;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;   /* столбец меток времени не для данных */
      for (var row = dir === -1 ? size - 1 : 0; row >= 0 && row < size; row += dir) {
        for (var c = 0; c < 2; c++) {
          var cc = col - c;
          if (m[row][cc] !== null) continue;
          var v = 0;
          if (idx < data.length * 8) {
            v = ((data[idx] >>> bit) & 1);
            bit--; if (bit < 0) { bit = 7; idx++; }
          }
          /* маска XOR-ит только области данных, служебные паттерны не трогаем */
          m[row][cc] = v ^ (maskFn(row, cc) ? 1 : 0);
        }
      }
      dir = -dir;
    }
  }

  /* ---------- маски и штрафы ---------- */
  var MASKS = [
    function (r, c) { return (r + c) % 2 === 0; },
    function (r) { return r % 2 === 0; },
    function (r, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; },
    function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return ((r * c) % 2) + ((r * c) % 3) === 0; },
    function (r, c) { return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; },
    function (r, c) { return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; }
  ];

  function penalty(m) {
    var size = m.length, score = 0, r, c;
    /* правило 1: серии одинаковых по строкам и столбцам */
    for (r = 0; r < size; r++) {
      var run = 1;
      for (c = 1; c < size; c++) {
        if (m[r][c] === m[r][c - 1]) { run++; if (c === size - 1 && run >= 5) score += run - 2; }
        else { if (run >= 5) score += run - 2; run = 1; }
      }
    }
    for (c = 0; c < size; c++) {
      var run2 = 1;
      for (r = 1; r < size; r++) {
        if (m[r][c] === m[r - 1][c]) { run2++; if (r === size - 1 && run2 >= 5) score += run2 - 2; }
        else { if (run2 >= 5) score += run2 - 2; run2 = 1; }
      }
    }
    /* правило 2: блоки 2×2 */
    for (r = 0; r < size - 1; r++) for (c = 0; c < size - 1; c++) {
      if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
    }
    /* правило 4: доля тёмных модулей */
    var dark = 0;
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) dark += m[r][c] ? 1 : 0;
    score += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    return score;
  }

  function formatBits(version, maskId) {
    /* уровень коррекции M = 00 */
    var d = (0 << 3) | maskId;
    var rem = d << 10, g = 0x537;
    for (var i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= g << (i - 10);
    }
    return (((d << 10) | rem) ^ 0x5412);
  }

  function writeFormat(m, version, maskId) {
    var size = m.length, bits = formatBits(version, maskId), i, mod;
    /* обе копии: вдоль столбца 8 (слева сверху) и вдоль строки 8 (справа сверху) */
    for (i = 0; i < 15; i++) {
      mod = (bits >>> i) & 1;
      if (i < 6) m[i][8] = mod;
      else if (i < 8) m[i + 1][8] = mod;
      else m[size - 15 + i][8] = mod;
      if (i < 8) m[8][size - i - 1] = mod;
      else if (i === 8) m[8][7] = mod;
      else m[8][15 - i - 1] = mod;
    }
    m[size - 8][8] = 1; /* тёмный модуль */
  }

  /* ---------- публичный API ---------- */
  /* opts.mask — форсировать конкретную маску (0–7); без него — авто-выбор */
  function encode(text, opts) {
    var forceMask = opts && typeof opts.mask === 'number' ? opts.mask : null;
    for (var version = 1; version <= 5; version++) {
      var data = buildData(text, version);
      if (!data) continue;
      var base = makeMatrix(version);
      var best = null, bestScore = Infinity, bestMask = 0;
      for (var mk = 0; mk < 8; mk++) {
        if (forceMask !== null && mk !== forceMask) continue;
        var m = base.map(function (row) { return row.slice(); });
        placeData(m, data, MASKS[mk]);
        writeFormat(m, version, mk);
        var sc = penalty(m);
        if (sc < bestScore) { bestScore = sc; best = m; bestMask = mk; }
      }
      return { size: best.length, mask: bestMask, modules: best };
    }
    throw new Error('QR: строка слишком длинная');
  }

  global.BioQR = { encode: encode };
})(window);
