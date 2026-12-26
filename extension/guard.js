// Страж: консоль чужая и меняется без предупреждения. Здесь три вещи.
// 1. Метки. Элемент Яндекса ищем не по одному имени: если класс переименовали, узнаём его по служебной метке и ставим прежний класс сами.
// 2. Ошибки. Каждая часть страницы работает отдельно: сломалась одна, остальные продолжают.
// 3. Проверка глазами. Когда страница успокоилась, смотрим, не налезает ли текст на текст и стоят ли столбцы под своими заголовками.
//    Если с нашим оформлением плохо, а без него хорошо, эту часть показываем в виде Яндекса, пока не выйдет новая версия консоли или расширения.
(function () {
  'use strict';
  if (window.__ympOn) return;
  const VERSION = '4.22.0', STORE = 'ymp-guard-1', DAY = 864e5;
  const NAMES = { all: 'вся консоль', head: 'шапка', menu: 'левое меню', table: 'список игр', home: 'доход в списке игр', panel: 'панель управления', dash: 'метрики' };
  const html = document.documentElement;

  // ---------- что показываем в виде Яндекса ----------
  let mem = { b: '', v: VERSION, bad: {} }, trial = '', build = '', apply = () => {};
  try { const x = JSON.parse(localStorage.getItem(STORE)); if (x?.v === VERSION && x.bad) mem = x; } catch { /* пусто */ }
  for (const [k, x] of Object.entries(mem.bad)) if (!(Date.now() - x.at < DAY)) delete mem.bad[k];     // раз в сутки пробуем снова
  const save = () => { try { if (Object.keys(mem.bad).length) localStorage.setItem(STORE, JSON.stringify(mem)); else localStorage.removeItem(STORE); } catch { /* нет места */ } };
  const ok = (k) => trial !== k && !mem.bad[k];
  // номер сборки консоли стоит в адресах её файлов: новая сборка, значит, прошлые выводы больше не годятся
  function fresh() {
    if (build) return;
    const n = document.querySelector('script[src*="/games-console/"], link[href*="/games-console/"]');
    build = (n?.src || n?.href || '').match(/\/([0-9a-f]{12,64})\//)?.[1] || '';
    if (build && mem.b !== build) { mem.b = build; if (Object.keys(mem.bad).length) { mem.bad = {}; save(); } }
  }
  function fail(k, why) {
    if (mem.bad[k]) return;
    mem.bad[k] = { at: Date.now(), why: String(why).slice(0, 200) };
    console.warn(`[Яндекс Консоль Плюс] ${NAMES[k] || k}: показываем вид Яндекса (${why})`);
    save();
  }
  const forget = () => { if (!Object.keys(mem.bad).length) return; mem.bad = {}; errs.clear(); innocent.clear(); save(); };
  const list = () => Object.keys(mem.bad).map((k) => window.__ympT(NAMES[k] || (k.startsWith('s:') ? 'открытый раздел' : k)));

  // ---------- части работают порознь ----------
  const errs = new Map();
  function zone(k, fn) {
    try { return fn(ok(k)); } catch (e) {
      console.error('[Яндекс Консоль Плюс]', k, e);
      const n = (errs.get(k) || 0) + 1;
      errs.set(k, n);
      // одна случайная ошибка не повод сдаваться, вторая подряд уже повод
      if (n < 2 || !NAMES[k] || !ok(k)) return undefined;
      fail(k, e.message);
      try { return fn(false); } catch { return undefined; }
    }
  }

  // ---------- метки ----------
  const $ = (s) => document.querySelector(s);
  const SIGNS = [
    ['topbar', () => $('[data-qa="nav-games"]')?.closest('header')],
    ['header-actions', () => { const t = $('.topbar'), me = $('.topbar [data-qa="account-menu"], .topbar [data-qa="session-logout"]'); return t && ([...t.children].find((x) => x !== me && x.contains(me)) || t.lastElementChild); }],
    ['game-desktop-menu', () => $('[data-qa="game-sidebar"]')?.parentElement],
    ['panel-grid', () => $('[data-qa^="panel-widget-"]')?.parentElement],
    ['games-table', () => $('[data-qa="games-table"]')],
    ['games-filters', () => { const g = $('[data-qa="games-filters"]'); return g?.parentElement.childElementCount === 1 ? g.parentElement : g; }],
    ['games-search', () => $('[data-qa="games-search"]')],
    ['games-page', () => { let n = $('.games-filters')?.parentElement; const t = $('.games-table'); while (n && t && !n.contains(t)) n = n.parentElement; return t && n?.closest('main') && n.localName !== 'main' ? n : null; }]
  ];
  const ROWS = [['game-open', 'a[data-qa^="game-open-"]'], ['game-name', 'td:first-child [data-qa^="game-"]:not(a, button)'], ['game-icon', '.game-name > :first-child'], ['game-title', '.game-name > :last-child']];
  function adapt() {
    fresh();
    for (const [cls, find] of SIGNS) if (!$('.' + cls)) find()?.classList.add(cls);
    const t = $('.games-table tbody');
    if (t?.querySelector('[data-qa^="game-"]')) for (const [cls, sel] of ROWS) if (!t.querySelector('.' + cls)) t.querySelectorAll(sel).forEach((n) => n.classList.add(cls));
    if (!$('[data-gn-composite-bar-item-id]')) document.querySelectorAll('.game-desktop-menu [data-qa^="game-section-"]').forEach((n) => { n.dataset.gnCompositeBarItemId = n.dataset.qa.slice(13); });
  }

  // ---------- проверка глазами ----------
  const SKIP = 'svg, .ymp-ghost, [popover], dialog, .g-popup, textarea, select, script, style, noscript, iframe';
  // Куда попадает текст на экране: прямоугольники строк, обрезанные так же, как их обрезает страница
  function lines(root) {
    const seen = new Map(), out = [], low = innerHeight * 2;
    const box = (n) => {                       // null: не показан или живёт отдельным слоем
      if (n === root.parentElement || !n) return { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 };
      if (seen.has(n)) return seen.get(n);
      let r = null;
      const up = n.matches(SKIP) ? null : box(n.parentElement), c = up && getComputedStyle(n);
      if (c && c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > .05 && !(n !== root && /fixed|sticky/.test(c.position))) {
        r = up;
        if (c.overflowX !== 'visible' || c.overflowY !== 'visible') { const b = n.getBoundingClientRect(); r = { x0: Math.max(up.x0, b.left), y0: Math.max(up.y0, b.top), x1: Math.min(up.x1, b.right), y1: Math.min(up.y1, b.bottom) }; }
      }
      seen.set(n, r);
      return r;
    };
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let t = walk.nextNode(); t && out.length < 500; t = walk.nextNode()) {
      if (!t.data.trim()) continue;
      const clip = box(t.parentElement);
      if (!clip) continue;
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) {
        const x0 = Math.max(r.left, clip.x0), y0 = Math.max(r.top, clip.y0), x1 = Math.min(r.right, clip.x1), y1 = Math.min(r.bottom, clip.y1);
        if (x1 - x0 > 6 && y1 - y0 > 6 && y0 < low) out.push({ x0, y0, x1, y1, t });
      }
    }
    return out.sort((a, b) => a.y0 - b.y0);
  }
  function clash(root) {
    const all = lines(root), bad = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j].y0 < all[i].y1; j++) {
      const a = all[i], b = all[j], w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), v = Math.min(a.y1, b.y1) - b.y0;
      if (a.t !== b.t && w > 6 && v > .4 * Math.min(a.y1 - a.y0, b.y1 - b.y0)) bad.push(`«${a.t.data.trim().slice(0, 24)}» и «${b.t.data.trim().slice(0, 24)}»`);
    }
    return bad;
  }
  const shown = (tr) => [...tr.children].filter((n) => n.getClientRects().length);
  // столбцов, мест под них и ячеек в строках должно быть поровну
  function uneven() {
    const c = html.classList, had = c.contains('ymp-tbl');
    if (!had) c.add('ymp-tbl');       // меряем с нашей раскладкой, даже если её только что сняли; на экран это не попадает
    const why = count();
    if (!had) c.remove('ymp-tbl');
    return why;
  }
  function count() {
    const table = $('.games-table table'), top = table?.querySelector('thead > tr');
    if (!top || !table.getClientRects().length) return '';
    const n = shown(top).length, tracks = getComputedStyle(table).gridTemplateColumns.split(' ').length, tr = [...table.querySelectorAll('tbody > tr')].find((x) => x.childElementCount > 2 && x.getClientRects().length);
    if (tracks !== n) return `столбцов ${n}, мест ${tracks}`;
    return tr && shown(tr).length !== n ? `столбцов ${n}, ячеек ${shown(tr).length}` : '';
  }
  function crooked() {
    const table = $('.games-table table'), top = table?.querySelector('thead > tr');
    if (!top || !table.getClientRects().length) return [];
    const bad = [], at = (tr) => shown(tr).map((n) => Math.round(n.getBoundingClientRect().left)), want = at(top), h = shown(top).map((n) => n.getBoundingClientRect());
    if (h.some((r) => r.top >= h[0].bottom)) bad.push('заголовки в два ряда');
    for (const tr of [...table.querySelectorAll('tbody > tr')].slice(0, 12)) if (tr.childElementCount > 2 && tr.getClientRects().length && at(tr).some((x, i) => Math.abs(x - want[i]) > 2)) { bad.push('ячейки не под своими заголовками'); break; }
    return bad;
  }
  const troubles = (part) => [...(part.root().matches?.('main') ? crooked() : []), ...clash(part.root())];

  const place = () => { const g = /\/games\/\d+/.test(location.pathname); return 's:' + (g ? location.hash.slice(1).split(/[/?&]/)[0] || 'panel' : location.pathname.split('/')[2] || 'games'); };
  // части страницы и подозреваемые: сначала самое узкое, в конце всё оформление целиком
  const PARTS = [
    { root: () => $('.topbar'), who: () => ['head'] },
    { root: () => $('.game-desktop-menu [data-gn-aside-panel]') || $('.game-desktop-menu'), who: () => ['menu'] },
    { root: () => $('main'), who: () => [...($('.games-table')?.getClientRects().length ? ['table', 'home'] : []), ...($('.ymp-dash') ? ['dash'] : []), ...($('.ymp-pulse, .ymp-dist') ? ['panel'] : []), place()] }
  ];
  const innocent = new Set();         // проверили: и без нас так же, больше не трогаем
  let timer = 0, twice = '', busy = false;
  const moving = () => $('.ymp-moving, [data-ymp-held], [data-bye], .games-results-loading, :popover-open, dialog[open]') || document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
  function inspect() {
    timer = 0;
    if (busy || document.hidden || !html.classList.contains('ymp-shell')) return;
    if (moving()) return watch(500);
    const ill = [];
    for (const part of PARTS) {
      const root = part.root();
      if (!root?.getClientRects().length) continue;
      const bad = troubles(part), key = place() + part.who()[0];
      if (bad.length && !innocent.has(key)) ill.push({ part, bad, key });
    }
    const odd = ok('table') ? uneven() : '', sig = ill.map((x) => x.key).join() + (odd && '|столбцы');
    if (!sig) { twice = ''; return; }
    if (twice !== sig) { twice = sig; return watch(400); }          // показалось один раз: перепроверяем
    twice = '';
    busy = true;
    try {
      if (odd) { fail('table', odd); apply(); }
      for (const { part, bad, key } of ill) {
        if (odd && part.who().includes('table') && !troubles(part).length) continue;
        let guilty = '';
        for (const k of [...part.who().filter(ok), 'all']) {
          trial = k; apply();
          const left = part.root() ? troubles(part).length : bad.length;
          trial = '';
          if (left * 2 < bad.length || !left) { guilty = k; break; }
          apply();
        }
        if (guilty) fail(guilty, bad[0]); else innocent.add(key);
        apply();
      }
    } finally { trial = ''; busy = false; }
  }
  function watch(ms = 450) { if (busy) return; clearTimeout(timer); timer = setTimeout(inspect, ms); }

  Object.defineProperty(window, '__ympGuard', { value: { VERSION, ok, zone, adapt, uneven, watch, place, fail, forget, list, get trying() { return !!trial; }, get bad() { return { ...mem.bad }; }, start(fn) { apply = fn; } }, configurable: true });
})();
