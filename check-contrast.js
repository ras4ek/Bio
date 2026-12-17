#!/usr/bin/env node
/* п.181: проверка контраста ключевых пар цветов по WCAG 2.1 AA (4.5:1 текст, 3:1 крупный).
   Читает токены из styles.css (светлая и тёмная темы + режим высокой контрастности),
   считает контраст пар «текст/фон» и печатает провалы. Запуск: node check-contrast.js */
'use strict';
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');

/* --- разбор токенов --- */
function parseBlock(name, body) {
  const vars = {};
  const re = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(body))) vars[m[1]] = m[2].trim();
  return { name, vars };
}
const blocks = [];
/* :root — светлая тема; [data-theme=dark] — тёмная; high-contrast переопределения */
const rootMatch = css.match(/:root\s*\{([^}]*)\}/);
if (rootMatch) blocks.push(parseBlock('light', rootMatch[1]));
const darkMatch = css.match(/^\[data-theme="dark"\]\s*\{([^}]*)\}/m);
if (darkMatch) blocks.push(parseBlock('dark', darkMatch[1]));
/* высокая контрастность: берём поверх каждой темы */
const hcLight = css.match(/html\.high-contrast\s*\{([^}]*)\}/);
const hcDark = css.match(/html\.high-contrast\[data-theme="dark"\]\s*\{([^}]*)\}/);

function resolve(block, token, depth) {
  depth = depth || 0;
  if (depth > 8) return null;
  let v = block.vars[token];
  if (v === undefined) return null;
  const ref = v.match(/^var\(--([a-z0-9-]+)\)$/);
  if (ref) return resolve(block, ref[1], depth + 1);
  return v;
}

/* --- парсинг цвета в [r,g,b] --- */
function parseColor(str) {
  if (!str) return null;
  if (Array.isArray(str)) return str.length >= 3 ? [str[0], str[1], str[2], str[3] === undefined ? 1 : str[3]] : null;
  str = String(str).trim();
  let m = str.match(/^#([0-9a-f]{6})$/i);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
  m = str.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(',').map(s => s.trim());
    return [Math.round(parseFloat(p[0])), Math.round(parseFloat(p[1])), Math.round(parseFloat(p[2])), p[3] !== undefined ? parseFloat(p[3]) : 1];
  }
  return null;
}
function blend(fg, bg) { /* полупрозрачный цвет поверх фона */
  const a = fg[3] === undefined ? 1 : fg[3];
  return [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a));
}
function luminance(rgb) {
  const c = rgb.map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(fg, bg) {
  const l1 = luminance(fg), l2 = luminance(bg);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/* --- проверяемые пары: [имя, токен текста, токен фона, порог] --- */
function pairsFor(block) {
  const bg = parseColor(resolve(block, 'bg')) || [255, 255, 255];
  const surface = parseColor(resolve(block, 'surface-solid')) || bg;
  return [
    ['основной текст / фон страницы', 'text', null, bg, 4.5],
    ['приглушённый текст / фон страницы', 'muted', null, bg, 4.5],
    ['основной текст / карточка', 'text', null, surface, 4.5],
    ['приглушённый текст / карточка', 'muted', null, surface, 4.5],
    ['акцентный текст / фон страницы', 'accent-deep', null, bg, 4.5],
    ['текст на акцентной кнопке', 'on-accent', null, [91, 141, 239], 4.5],
  ];
}

let failures = 0, checked = 0;
function checkTheme(block, overrides) {
  if (overrides) {
    const re = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi;
    let m;
    while ((m = re.exec(overrides))) block.vars[m[1]] = m[2].trim();
  }
  console.log('\n=== ' + block.name + ' ===');
  for (const [label, fgTok, , bgTok, min] of pairsFor(block)) {
    const fg = parseColor(resolve(block, fgTok));
    const bgc = parseColor(bgTok);
    if (!fg || !bgc) { console.log('  ? ' + label + ': токен не разобран'); continue; }
    const ratio = contrast(fg, bgc);
    checked++;
    const ok = ratio >= min;
    if (!ok) failures++;
    console.log('  ' + (ok ? 'OK ' : 'FAIL') + ' ' + label + ': ' + ratio.toFixed(2) + ':1 (нужно ≥ ' + min + ':1)');
  }
}

if (!blocks.length) { console.error('Не нашёл токены в styles.css'); process.exit(1); }
checkTheme({ name: 'светлая тема', vars: Object.assign({}, blocks[0].vars) }, null);
checkTheme({ name: 'тёмная тема', vars: Object.assign({}, (blocks[1] || blocks[0]).vars) }, null);
if (hcLight) checkTheme({ name: 'светлая + высокая контрастность', vars: Object.assign({}, blocks[0].vars) }, hcLight[1]);
if (hcDark) checkTheme({ name: 'тёмная + высокая контрастность', vars: Object.assign({}, (blocks[1] || blocks[0]).vars) }, hcDark[1]);

console.log('\nПроверено пар: ' + checked + ', провалов: ' + failures);
process.exit(failures ? 2 : 0);
