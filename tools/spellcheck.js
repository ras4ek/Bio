#!/usr/bin/env node
/* П.228: проверка орфографии для БиоЛаба.
   Извлекает русские строки из JS/HTML и сверяет со словарём частых опечаток
   (пары «ошибка → правильно»). Запуск: node tools/spellcheck.js
   Словарь пополняй при новых находках — скрипт остаётся в репо для будущих волн. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'index.html', 'app.js', 'engine.js', 'models.js', 'course.js', 'course2.js',
  'learn.js', 'human.js', 'excursions.js', 'animals.js', 'glossary.js',
  'facts13.js', 'quizbank.js', 'nav.js', 'sw.js'
];

/* Границы слова для кириллицы: \b в JS работает только с ASCII,
   поэтому «еще» в слове «еще-то» и «сотре» ловим лукэраундами. */
const NL = '(?<![а-яёА-ЯЁ])';
const NR = '(?![а-яёА-ЯЁ])';
const rx = (s) => new RegExp(NL + s + NR, 'g');

/* Словарь частых опечаток: re — регулярка ошибки, fix — правильное написание
   (fix:null — валидные слова, оставлены как маркеры для ALLOW-логики).
   Конвенция сайта: образовательный контент пишется с «ё» (волна 14, п.220). */
const TYPO_MAP = [
  { re: rx('ее'), fix: 'её' },
  { re: rx('Ее'), fix: 'Её' },
  { re: rx('нее'), fix: 'неё' },
  { re: rx('еще'), fix: 'ещё' },
  { re: rx('Еше'), fix: 'Ещё' },
  { re: rx('черный'), fix: 'чёрный' },
  { re: rx('Черный'), fix: 'Чёрный' },
  { re: rx('черных'), fix: 'чёрных' },
  { re: rx('желтый'), fix: 'жёлтый' },
  { re: rx('зеленый'), fix: 'зелёный' },
  { re: rx('трех'), fix: 'трёх' },
  { re: rx('Трех'), fix: 'Трёх' },
  { re: rx('четырех'), fix: 'четырёх' },
  { re: rx('пчел[аыо]'), fix: 'пчёл…' },
  { re: rx('звезд'), fix: 'звёзд' },
  { re: rx('пошел'), fix: 'пошёл' },
  { re: rx('зашел'), fix: 'зашёл' },
  { re: rx('вошел'), fix: 'вошёл' },
  { re: rx('вышел'), fix: null },
  { re: rx('шл'), fix: 'шёл' },
  { re: rx('жесткий'), fix: 'жёсткий' },
  { re: rx('надежный'), fix: 'надёжный' },
  { re: rx('веселый'), fix: 'весёлый' },
  { re: rx('все еще'), fix: 'всё ещё' },
  { re: rx('Все еще'), fix: 'Всё ещё' },
  { re: rx('все равно'), fix: 'всё равно' },
  { re: rx('все хорошо'), fix: 'всё хорошо' },
  { re: rx('все готово'), fix: 'всё готово' },
  { re: rx('Поверти'), fix: 'Поверни' },
  { re: rx('артеия'), fix: 'артерия' },
  { re: rx('тренажор'), fix: 'тренажёр' },
  { re: rx('зажем'), fix: 'зачем' },
  { re: rx('вобщем'), fix: 'в общем' },
  { re: rx('вообщем'), fix: 'в общем' },
  { re: rx('сдесь'), fix: 'здесь' },
  { re: rx('девлать'), fix: 'делать' },
  { re: rx('сичас'), fix: 'сейчас' },
  { re: rx('щас'), fix: 'сейчас' },
  { re: rx('ваще'), fix: 'вообще' },
  { re: rx('насчет'), fix: 'насчёт' },
  { re: rx('причем'), fix: 'причём' },
  { re: rx('туш'), fix: 'тушь' },
  { re: rx('пользываться'), fix: 'пользоваться' },
  { re: rx('эксперемент'), fix: 'эксперимент' },
  { re: rx('колектив'), fix: 'коллектив' },
  { re: rx('координально'), fix: 'кардинально' },
  { re: rx('превот'), fix: 'перевод' },
  { re: rx('винки'), fix: 'винки?' },
  { re: rx('обезьян'), fix: null },
  { re: rx('желудок'), fix: null },
  { re: rx('железа'), fix: null },
  { re: rx('железы'), fix: null },
  { re: rx('подробности'), fix: null },
  { re: rx('выглядит'), fix: null },
  { re: rx('аккуратный'), fix: null }
];

/* слова-исключения: валидные слова, которые ловят ложные маркеры выше */
const ALLOW = new Set([
  'желудок', 'железа', 'железы', 'подробности', 'выглядит',
  'аккуратный', 'обезьян', 'обезьяна', 'вышел'
]);

/* Русские строковые литералы из JS и текст из HTML */
function extractRuStrings(text, isHtml) {
  const out = [];
  if (isHtml) {
    /* HTML: вырезаем скрипты/стили, проверяем остальной текст */
    const noScriptStyle = text
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ');
    out.push(noScriptStyle);
    return out;
  }
  /* одинарные и шаблонные строки с кириллицей; комментарии отдельно не парсим —
     они видны в коде, но ловятся в основном в строках */
  const reStr = /'([^'\\\n]{2,600})'|`([^`\\]{2,600})`/g;
  let m;
  while ((m = reStr.exec(text))) {
    const s = m[1] || m[2] || '';
    if (/[а-яё]/i.test(s)) out.push(s);
  }
  return out;
}

let findings = 0;
for (const f of FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const text = fs.readFileSync(p, 'utf8');
  const chunks = extractRuStrings(text, f.endsWith('.html'));
  chunks.forEach((chunk, ci) => {
    for (const { re, fix } of TYPO_MAP) {
      if (!fix) continue; /* маркер с fix:null — не ошибка */
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(chunk))) {
        const word = m[0];
        if (ALLOW.has(word.toLowerCase())) continue;
        const line = chunk.slice(0, m.index).split('\n').length;
        const ctx = chunk.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\n/g, ' ');
        console.log(`${f} (chunk ${ci + 1}, строка ${line}): «${word}» → ${fix} | …${ctx}…`);
        findings++;
        if (m.index === re.lastIndex) re.lastIndex++; /* защита от нулевого шага */
      }
    }
  });
}
console.log(findings ? `\n⚠ Найдено потенциальных опечаток: ${findings}` : '\n✓ Опечаток по словарю не найдено');
process.exit(findings ? 1 : 0);
