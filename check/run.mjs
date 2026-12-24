// Проверка расширения на консоли, которая прямо сейчас лежит на сайте.
//   node check/run.mjs --build    только показать номер сборки
//   node check/run.mjs            проверить все страницы
//   node check/run.mjs папка      проверить расширение из другой папки
// Итог: 0 всё в порядке, 1 что-то сломалось, 2 проверить не вышло (нет связи, не открылся Chrome)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { look, open } from './page.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = path.join(root, 'dist', 'check');
const extension = process.argv.slice(2).find((x) => !x.startsWith('--')) || path.join(root, 'extension');
if (process.argv.includes('--build')) { try { console.log((await look()).build); process.exit(0); } catch (e) { console.error(e.message); process.exit(2); } }

const has = (s) => `!!document.querySelector(${JSON.stringify(s)})?.getClientRects().length`;
const says = (t) => `document.querySelector('main')?.innerText.includes(${JSON.stringify(t)})`;
// страница, что на ней показывает сам Яндекс и что должны добавить мы
const PAGES = [
  ['Список игр', 'games', says('Пекарня у моря'), [
    ['меню «Фильтр»', has('.ymp-only')], ['доход за месяц', `/\\d/.test(document.querySelector('.ymp-money .ymp-sum')?.textContent)`],
    ['наши столбцы', `['Доход', 'Рейтинг в мире', 'Отзывы'].every((t) => [...document.querySelectorAll('main thead th')].some((x) => x.getClientRects().length && x.innerText.replace(/\\s+/g, ' ').trim() === t))`],
    ['доход у игр', `[...document.querySelectorAll('main tbody tr')].filter((x) => /₽/.test(x.innerText)).length > 5`],
    ['наша таблица', `document.documentElement.classList.contains('ymp-tbl') && !!document.querySelector('main thead .ymp-cfg')`],
    ['столбцы стоят ровно', `(() => { const at = (tr) => [...tr.children].filter((x) => x.getClientRects().length).map((x) => x.getBoundingClientRect()), t = document.querySelector('main table'), h = at(t.querySelector('thead tr')); return h.every((r) => r.top < h[0].bottom) && [...t.querySelectorAll('tbody tr')].every((tr) => { const c = at(tr); return c.length === h.length && c.every((r, i) => Math.abs(r.left - h[i].left) < 3 && r.top < c[0].bottom); }); })()`]]],
  ['Панель управления', 'games/1002#panel', has('[data-qa="panel-widget-players"]'), [['наше меню игры', has('.ymp-nav button')], ['графики под плитками', has('.ymp-pulse')]]],
  ['Метрики', 'games/1002#metrics', says('Метрики'), [['наши метрики', has('.ymp-dash')], ['цифры в них', `/\\d/.test(document.querySelector('.ymp-dash')?.innerText)`], ['графики в них', has('.ymp-dash svg')]]],
  ['Опубликованная версия', 'games/1002#published', says('Первая публикация'), [['наше меню игры', has('.ymp-nav button')]]],
  ['Отзывы игроков', 'games/1002#reviews', says('Хорошая игра'), [['наше меню игры', has('.ymp-nav button')]]]
];
const SHELL = [['шапка', `document.documentElement.classList.contains('ymp-top')`], ['кнопка настроек', has('.topbar .ymp-gear')]];
const NATIVE = `localStorage.setItem('ymp-settings-3', JSON.stringify({ on: false }))`, OURS = `localStorage.removeItem('ymp-settings-3')`;

let site;
try { site = await look(); } catch (e) { console.error('Консоль не открылась:', e.message); process.exit(2); }
console.log('Сборка консоли', site.build);
fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });

async function check([name, url, native, ours], i) {
  const bad = [], p = await open({ page: site.page, extension });
  try {
    // сначала сама консоль без нашего оформления: понимает ли она наши придуманные ответы
    await p.go(url); await p.run(NATIVE); await p.go(url);
    if (!await p.until(native)) {
      await p.shot(path.join(shots, i + '-yandex.png'));
      return [`консоль иначе принимает данные, проверку надо обновить${p.asked.size ? ' (новые запросы: ' + [...p.asked].join(', ') + ')' : ''}`];
    }
    p.logs.length = 0;
    await p.run(OURS); await p.go(url);
    if (!await p.until(native)) bad.push('с расширением страница не открылась');
    for (const [what, code] of [...SHELL, ...ours]) if (!await p.until(code, 12000)) bad.push('не видно: ' + what);
    await p.pause(3000);                 // страж ждёт, пока страница успокоится, и перепроверяет
    const fell = await p.run(`window.__ympGuard ? Object.entries(window.__ympGuard.bad).map(([k, x]) => k + ': ' + x.why) : []`);
    bad.push(...fell.map((x) => 'вернули вид Яндекса, ' + x), ...p.logs.filter((x) => /Яндекс Консоль Плюс|chrome-extension:/.test(x)).map((x) => 'ошибка: ' + x.slice(0, 300)));
    await p.shot(path.join(shots, i + '.png'));
    return bad;
  } finally { await p.close(); }
}

let broken = 0, blind = 0;
const queue = PAGES.map((x, i) => [x, i]), done = [];
await Promise.all([1, 2, 3].map(async () => { while (queue.length) { const [x, i] = queue.shift(); done[i] = await check(x, i).catch((e) => e); } }));
PAGES.forEach(([name], i) => {
  const r = done[i];
  if (r instanceof Error) { blind++; console.log(`??  ${name}: ${r.message}`); return; }
  if (r.length) broken++;
  console.log(r.length ? `НЕТ ${name}` : `ок  ${name}`); r.forEach((x) => { console.log('      ' + x); if (process.env.CI) console.log(`::error title=${name}::${x.replace(/\s+/g, ' ')}`); });
});
process.exit(broken ? 1 : blind ? 2 : 0);
