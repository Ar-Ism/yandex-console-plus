// Страница метрик Консоли Яндекс Игр: короткий обзор и отдельные разделы с подробностями.
// Данные: те же адреса, что запрашивает сама страница, только чтение, в той же сессии.
(function () {
  'use strict';
  if (window.__ympOn) return;   // расширение и скрипт для Tampermonkey стоят вместе: работает первая копия
  Object.defineProperty(window, '__ympOn', { value: true });
  const T = window.__ympT, C = window.__ympCore, NAV = window.__ympNav, HOME = window.__ympHome, TABLE = window.__ympTable, GUARD = window.__ympGuard;
  const KEY = 'ymp-settings-3';
  const PERIODS = [[7, T('7 дней')], [30, T('30 дней')], [90, T('90 дней')], [365, T('Год')]];
  const EXTRA = [[1, T('Последний день')], [14, T('14 дней')], ['month', T('Этот месяц')], ['last', T('Прошлый месяц')]];   // в меню рядом
  const GROUPS = [['day', T('Дни')], ['week', T('Недели')], ['month', T('Месяцы')]];
  const VIEWS = { overview: T('Обзор'), game: T('Игровые'), performance: T('Технические'), adv: T('Монетизация') };
  const TREE = [...Object.entries(VIEWS), ['purchases', T('Покупки')]];   // подпункты «Метрик» в левом меню
  const SALES = ['purchases', 'purchase-report', 'transactions'];   // родные вкладки, где одни суммы
  const OWN_TABS = ['game', 'performance', 'adv'];   // родные вкладки, вместо содержимого которых показываем своё
  let st = { on: true, theme: null, hide: false, money: true, bell: true, months: false, span: 1, sort: null, cols: {}, pack: 'base', packs: {}, mine: [], prior: null, pick: null, daily: false, days: 30, period: 30, view: 'overview', metric: 'players', prev: true, smooth: null, marks: true, tree: true };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* пусто */ }
  if (st.dark) st.theme = 'dark';   // так тема хранилась до версии 4.2
  if (st.rank) st.sort = { by: 'inc', dir: -1 };   // до версии 4.13 сортировать можно было только по доходу
  delete st.dark; delete st.open; delete st.rank;
  st.mine = Array.isArray(st.mine) ? st.mine.filter((x) => x?.id && x.name && x.cols).map((x) => (x.show?.st && x.show.run ? x : { ...x, sort: st.sort || null, show: { st: ['published'], run: [] } })) : [];
  if (!Array.isArray(st.pick?.st) || !Array.isArray(st.pick.run)) st.pick = null;
  for (const k of ['cols', 'packs']) if (!st[k] || typeof st[k] !== 'object') st[k] = {};
  if (![...PERIODS, ...EXTRA].some((p) => p[0] === st.period)) st.period = 30;
  if (!VIEWS[st.view]) st.view = 'overview';
  // «Новое оформление включено» и «сейчас его можно показывать» разные вещи: пока консоль сломана целиком, показываем вид Яндекса, а выбор помним
  let wish = st.on;
  Object.defineProperty(st, 'on', { enumerable: true, get: () => wish && GUARD.ok('all'), set: (v) => { wish = v; } });
  Object.defineProperty(st, 'toJSON', { value: () => ({ ...st, on: wish }) });
  let custom = null, group = null; // живут до перезагрузки страницы
  let zoom = null;                 // метрика, открытая в большом окне
  const chips = {};                // метрика -> { подпись линии: показана ли }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* недоступно */ } };
  const set = (patch) => { if (patch.on) GUARD.forget(); Object.assign(st, patch); save(); render(); };
  const gameId = () => (location.pathname.match(/games\/(\d+)/) || [])[1];
  // классы ставим сразу, чтобы старое оформление и суммы не мелькали при загрузке
  const shell = () => {
    const c = document.documentElement?.classList;
    c?.toggle('ymp-shell', st.on);
    c?.toggle('ymp-acct', st.on && !gameId());   // страницы вне игры: Игры, Финансы, Организация
    c?.toggle('ymp-hide', st.hide);
    // шапку, таблицу игр и раскладку раздела можно по отдельности вернуть в вид Яндекса
    c?.toggle('ymp-top', st.on && GUARD.ok('head'));
    c?.toggle('ymp-tbl', st.on && GUARD.ok('table'));
    c?.toggle('ymp-sec', st.on && GUARD.ok(GUARD.place()));
    C.hide = st.hide;
    // консоль измеряет шапку один раз при загрузке; в «Виде Яндекса» шапка снова выше, возвращаем ей настоящую высоту
    const bar = !(st.on && GUARD.ok('head')) && document.querySelector('.gn-top-alert__wrapper')?.offsetHeight;
    if (bar && document.body.style.getPropertyValue('--gn-top-alert-height') !== bar + 'px') document.body.style.setProperty('--gn-top-alert-height', bar + 'px');
  };
  shell();

  // Разделы: группа -> карточки [метрика, ширина в долях из 12]
  const SECTIONS = {
    game: [
      ['aud', T('Аудитория'), [['players', 6], ['rating', 6]]],
      ['catalog', T('Каталог: откуда приходят'), [['places_shows', 4], ['places_ctr', 4], ['clicks', 4]]],
      ['play', T('Время в игре'), [['time', 4], ['play_total', 4], ['conv_all', 4]]],
      ['back', T('Возврат игроков'), [['ret_days', 6], ['ret_long', 6]]]
    ],
    performance: [['load', T('Скорость загрузки'), [['load_all', 6], ['tti_all', 6]]]],
    adv: [
      ['money', T('Доход'), [['income', 6], ['income_1000', 6]]],
      ['ads', T('Показы рекламы на игрока'), [['sticky', 4], ['interstitial', 4], ['rewarded', 4]]],
      ['buy', T('Покупки'), [['paying', 6], ['arppu', 6]]]
    ]
  };
  // где искать подробности к показателю из обзора
  const MORE = { players: ['game', 'aud'], new: ['game', 'aud'], rating: ['game', 'aud'], income: ['adv', 'money'], time: ['game', 'play'], retention_d1: ['game', 'back'], rewarded: ['adv', 'ads'], load75: ['performance', 'load'], ctr_cover: ['game', 'catalog'], ctr_icon: ['game', 'catalog'], clicks_cover: ['game', 'catalog'], clicks_icon: ['game', 'catalog'], clicks_my: ['game', 'catalog'] };

  // ---------- данные ----------
  // третье число: сколько дней добавить к периоду, потому что консоль досчитывает эти показатели с опозданием
  const JOBS = [
    ['game', ['players', 'rating', 'play_time_for_player', 'ctr_icon_wo_my_games', 'ctr_cover', 'ctr_icon_my_games'], 24],
    ['game', ['retention_d1', 'conversion_to_play', 'playtime_conversions', 'retention_d3', 'retention_d7', 'retention_d14'], 24],
    ['performance', ['game_ready_api', 'time_to_interactive'], 24],
    ['adv', ['paying_share', 'average_inapp_revenue_per_paying_user', 'sticky', 'interstitial', 'rewarded'], 24],
    ['game', ['retention_w2', 'retention_m2', 'play_time'], 76]
  ];
  const nativeFetch = window.fetch;
  let req = null;            // запрос страницы, который соответствует выбранным фильтрам: адрес, заголовки, фильтры
  let last = null;           // самый свежий запрос страницы
  const seen = new Map();    // что написано в фильтрах -> запрос с этими фильтрами
  const dates = {};          // игра и вкладка -> даты, которые там видели
  const cache = new Map();   // игра|устройство|страна -> { state, M, at }
  const keyOf = (r) => [r.game, r.device, r.country].join('|');
  const sameAs = (r) => (x) => keyOf(x) === keyOf(r) && x.from === r.from && x.to === r.to;

  window.fetch = function (input, init) {
    let p = nativeFetch.apply(this, arguments);
    try {
      const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
      if (url.pathname.startsWith('/console/api/') && url.searchParams.get('organization')) {
        sess = { q: url.searchParams, headers: Object.fromEntries(new Headers(init?.headers || input.headers || {})) };
        HOME?.seen(sess); TABLE?.seen(sess);
        if ((init?.method || input.method || 'GET') === 'GET') p = TABLE?.wire(url, p, HOME.tableKit(kit)) || p;
        if (/^#(metrics|panel)/.test(location.hash) || url.pathname.endsWith('/api/game-metrics')) early();
      }
      if (url.pathname.endsWith('/api/game-context')) p.then((x) => (x.ok ? x.clone().json() : null)).then((j) => { if (j) { NAV?.learn(url.searchParams.get('game'), j); schedule(); } }).catch(() => {});
      if (url.pathname.endsWith('/api/game-metrics/details') && ['game', 'adv', 'performance'].includes(url.searchParams.get('tab'))) {
        const q = url.searchParams;
        const r = last = { url, headers: Object.fromEntries(new Headers(init?.headers || input.headers || {})), game: q.get('game'), device: q.get('device'), country: q.get('country'), from: q.get('dateFrom'), to: q.get('dateTo') };
        p.then((x) => (x.ok ? x.clone().json() : null)).then((j) => { if (j) onDetails(r, j); }).catch(() => {});
      }
    } catch { /* чужой запрос */ }
    return p;
  };

  // Не ждём, пока страница пройдёт свою цепочку запросов: первые графики просим вместе с ней, с фильтрами по умолчанию.
  let sess = null;
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date());
  function early(deep) {
    const game = gameId();
    if (!st.on || !game || !sess) return;
    const r = { headers: sess.headers, game, device: '__total__', country: '__total__', to: today(), max: today() };
    const e = cache.get(keyOf(r));
    // на панели управления год не догружаем, поэтому при более длинном периоде просим заново
    if (e && Date.now() - e.at < 18e5 && (!deep || e.full || e.state === 'error' || e.days >= nearDays())) return;
    r.url = new URL('/console/api/game-metrics/details', location.origin);
    for (const [k, v] of Object.entries({ game, device: r.device, country: r.country })) r.url.searchParams.set(k, v);
    for (const k of ['lang', 'context', 'organization']) if (sess.q.get(k)) r.url.searchParams.set(k, sess.q.get(k));
    load(r);
  }
  // Отметки под графиками: обновления и акции консоль присылает вместе с метриками, тесты берём из их разделов.
  // Просим один раз на игру и после всех графиков, чтобы ничего не задерживать.
  const events = new Map();          // игра -> { at, list }
  const plain = (list) => (Array.isArray(list) ? list : []).filter((x) => x.start && x.label).map((x) => ({ start: String(x.start).slice(0, 10), end: String(x.end || '').slice(0, 10), label: [x.label, x.description].filter(Boolean).join(': ') }));
  function addEvents(game, list) {
    const had = events.get(game) || { at: 0, list: [] }, keys = new Set(had.list.map((x) => x.start + x.label)), more = list.filter((x) => !keys.has(x.start + x.label) && keys.add(x.start + x.label));
    events.set(game, { ...had, list: [...had.list, ...more].sort((a, b) => (a.start < b.start ? -1 : 1)) });
    if (more.length && st.marks && game === gameId()) redraw();
  }
  async function askEvents(r, min) {
    const had = events.get(r.game);
    if (had && Date.now() - had.at < 18e5) return;
    events.set(r.game, { list: had?.list || [], at: Date.now() });
    const u = new URL(r.url);
    for (const [k, v] of Object.entries({ tab: 'performance', dateFrom: min, dateTo: r.max })) u.searchParams.set(k, v);
    const [own, tests] = await Promise.all([
      nativeFetch.call(window, u.href, { headers: r.headers, credentials: 'same-origin' }).then((x) => (x.ok ? x.json() : null)).then((j) => plain(j?.events)).catch(() => []),
      TABLE?.tests(r.game).catch(() => []) || []]);
    addEvents(r.game, [...own, ...tests]);
  }
  const redraw = () => { const M = req && cache.get(keyOf(req))?.M; if (M) document.querySelectorAll('.ymp-dash .ymp-plot, dialog.ymp-zoom .ymp-plot').forEach((p) => drawChart(p, M)); };
  function onDetails(r, j) {
    addEvents(r.game, plain(j.events));
    r.min = j.dateRange?.min || r.from; r.max = j.dateRange?.max || r.to;
    for (const [k, x] of seen) if (sameAs(r)(x)) seen.set(k, r);
    const e = cache.get(keyOf(r));
    // ранний запрос знает только сегодняшнюю дату: если консоль отдаёт данные по вчера, перезапрашивать незачем
    const old = e && (e.r.min ? e.r.max !== r.max : e.r.max < r.max);
    if (!e || e.state === 'error' || old || Date.now() - e.at > 18e5) load(r); else e.learn(r);
    render();
  }
  // Уже открытые фильтры консоль берёт из своей памяти и второй раз не запрашивает, поэтому сверяемся с самими фильтрами на странице.
  // При новом выборе она сначала убирает фильтры, отправляет запрос и только потом показывает их снова: такому выбору отдаём свежий запрос.
  let picked = '';
  function follow(row, text, tab) {
    const key = [gameId(), text, ...[...row.querySelectorAll('.g-select-control__button')].map((b) => b.textContent.trim())].join('|');
    if (!seen.has(key) && last && ![...seen.values()].some(sameAs(last))) seen.set(key, last);
    if (key !== picked) { picked = key; since = Date.now(); }
    if (req && req.game !== gameId()) custom = null;
    req = seen.get(key) || null;
    if (!req?.max) return;
    const slot = req.game + tab;
    if (dates[slot] && dates[slot] !== text) { custom = { from: req.from, to: req.to }; group = null; stamp++; }
    dates[slot] = text;
  }
  async function charts(r, tab, ids, from, to) {
    const u = new URL(r.url);
    u.pathname = u.pathname.replace(/details$/, 'charts');
    for (const [k, v] of Object.entries({ tab, dateFrom: from, dateTo: to, chartIds: ids.join(',') })) u.searchParams.set(k, v);
    const res = await nativeFetch.call(window, u.href, { headers: r.headers, credentials: 'same-origin' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return (await res.json()).charts || [];
  }
  // Порядок загрузки: сначала дни, нужные выбранному периоду и сравнению с прошлым, и каждая часть сразу идёт на экран.
  // Остальной год догружается следом и перерисовывает страницу, только если он сейчас виден.
  const reach = () => ({ month: 31, last: 47 })[st.period] || Math.max(st.period, 14);   // на сколько дней назад смотрит период; «прошлый месяц» вместе со сравнением уходит на три месяца
  const nearDays = () => Math.min(2 * reach(), 180);
  const covered = (e) => !custom && 2 * reach() <= e.days;
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const later = () => { stamp++; schedule(); };
  function merge(all, c) {            // дни до уже загруженных приписываем спереди
    const had = all.get(c.id);
    if (!had) { all.set(c.id, c); return; }
    const by = new Map(had.series.map((l) => [l.id, l]));
    for (const l of c.series || []) by.set(l.id, by.has(l.id) ? { ...by.get(l.id), points: [...(l.points || []), ...(by.get(l.id).points || [])] } : l);
    all.set(c.id, { ...had, series: [...by.values()] });
  }
  // Доход консоль считает долго, а на длинный период отвечает пустотой: берём частями, пустую часть переспрашиваем.
  async function moneyPart(r, e, from, to) {
    let failed = false;
    for (let k = 0; k < 3; k++) {
      if (k) await pause(1500 * k);
      failed = false;
      const c = (await charts(r, 'adv', ['purchase_amount'], from, to).catch(() => { failed = true; return []; })).find((x) => x.id === 'purchase_amount' && x.series?.some((l) => l.points?.length));
      if (c) return c;
    }
    if (failed) e.hole = true;        // не пусто, а ошибка: такой доход в браузере не сохраняем
    return null;
  }
  async function loadMoney(r, e) {
    e.money = 'wait';
    const from = C.addDays(r.max, -(e.days + 24)), c = await moneyPart(r, e, from, r.max);
    e.money = c ? 'ready' : 'fail';
    if (c) { merge(e.all, c); e.paid = from; }
    if (e.M && (!e.keep || e.state === 'ready')) { if (c) e.M = C.build(joined(e)); later(); }
  }
  async function moneyRest(r, e, min) {
    const spans = [], parts = [];
    for (let to = C.addDays(e.paid, -1); to >= min; to = C.addDays(to, -90)) spans.push([C.addDays(to, -89) < min ? min : C.addDays(to, -89), to]);
    while (spans.length) {
      const got = (await Promise.all(spans.splice(0, 2).map(([from, to]) => moneyPart(r, e, from, to)))).filter(Boolean);
      if (!got.length) break;         // раньше дохода не было или консоль его не отдаёт
      parts.push(...got);
    }
    return parts;
  }
  async function moneyAgain(r, e) {
    const done = loadMoney(r, e); render(); await done;
    if (!e.paid || !e.full) return;
    e.paidAll = false;
    (await moneyRest(r, e, e.r.min)).forEach((c) => merge(e.all, c));
    e.M = C.build(e.all); e.paidAll = true;
    if (!covered(e)) render();
  }
  // Старые дни не меняются: храним их в браузере, показываем сразу и сверяем раз в неделю. Последние недели всегда просим заново.
  const base = () => new Promise((ok, no) => { const q = indexedDB.open('ymp-metrics', 1); q.onupgradeneeded = () => q.result.createObjectStore('games'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const store = async (mode, fn) => { const db = await base(); try { return await new Promise((ok, no) => { const q = fn(db.transaction('games', mode).objectStore('games')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { db.close(); } };
  const lagOf = (id) => JOBS.find((j) => j[1].includes(id))?.[2] ?? 24;
  const cut = (c, from, to) => ({ ...c, series: (c.series || []).map((l) => ({ ...l, points: (l.points || []).filter((p) => { const d = String(p.x).slice(0, 10); return d >= from && d < to; }) })) });
  // дни из браузера вместе с тем, что уже пришло
  function joined(e) {
    if (!e.disk) return e.all;
    const all = new Map(e.all);
    for (const c of e.disk.charts) merge(all, all.has(c.id) ? cut(c, '', e.start(lagOf(c.id))) : c);
    return all;
  }
  async function load(r) {
    const key = keyOf(r), old = cache.get(key), e = { state: 'loading', keep: !!old?.M, M: old?.M || null, at: Date.now(), all: new Map(), r, days: nearDays(), full: false };
    const known = new Promise((ok) => { e.learn = (x) => { e.r = x; ok(x); }; });
    if (r.min) e.learn(r);
    cache.set(key, e);
    const start = (lag) => C.addDays(r.max, -(e.days + lag));
    e.start = start;
    const read = store('readonly', (s) => s.get(key)).catch(() => null).then((d) => {
      // между сохранёнными днями и свежими не должно быть дыры
      if (d?.v !== 2 || !d.charts?.length || d.max < C.addDays(start(0), -1) || Date.now() - d.at > 7 * 864e5) return;
      e.disk = d;
      if (e.M || e.state !== 'loading') return;
      e.M = C.build(joined(e)); e.keep = e.quiet = e.full = true; e.paidAll = d.paid; later();
    });
    const cash = loadMoney(r, e);
    await Promise.all(JOBS.map(([tab, ids, lag]) => charts(r, tab, ids, start(lag), r.max).then((list) => {
      list.forEach((c) => merge(e.all, c));
      if (e.keep || !e.all.has('players')) return;   // при обновлении старые графики стоят на месте; без игроков не посчитать средние
      e.M = C.build(e.all); later();
    }).catch(() => {})));
    if (e.keep && !e.quiet) await cash;
    if (e.all.has('players')) { e.M = C.build(joined(e)); e.state = 'ready'; } else e.state = 'error';
    if (e.state === 'error' && !r.min && e.r.min && cache.get(key) === e) return load(e.r);   // ранний запрос не прошёл, повторяем как сама страница
    render();
    if (e.state === 'error') return;

    const { min } = await known;
    askEvents(e.r, min);
    let lost = JOBS.some(([, ids]) => !ids.some((id) => e.all.has(id)));
    await read;
    if (e.disk) {                     // старые дни уже есть, просить их незачем
      const d = e.disk; await cash; e.disk = null;
      for (const c of d.charts) merge(e.all, cut(c, min, start(lagOf(c.id))));
      e.M = C.build(e.all); e.full = true; e.paidAll = d.paid;
      if (!d.paid && e.paid) { (await moneyRest(r, e, min)).forEach((c) => merge(e.all, c)); e.M = C.build(e.all); }
      e.paidAll = true; render();
      return archive(key, e, r, d.at);
    }
    const queue = JOBS.map(([tab, ids, lag]) => async () => {
      for (let k = 0; k < 3; k++) {
        if (k) await pause(1500 * k);
        const list = min < start(lag) ? await charts(r, tab, ids, min, C.addDays(start(lag), -1)).catch(() => null) : [];
        if (list) return list;
      }
      lost = true;                    // неполный год не сохраняем
      return [];
    });
    const add = (list) => { list.forEach((c) => merge(e.all, c)); e.M = C.build(e.all); if (!covered(e)) later(); };
    await Promise.all([1, 2].map(async () => { while (queue.length) add(await queue.shift()()); }));
    e.full = true;
    if (!covered(e)) render();
    await cash;
    if (e.paid) add(await moneyRest(r, e, min));
    e.paidAll = true;
    if (!covered(e)) render();
    if (!lost) archive(key, e, r, Date.now());
  }
  const archive = (key, e, r, at) => {
    const paid = e.money === 'ready' && !e.hole;
    return store('readwrite', (s) => s.put({ v: 2, at, max: r.max, paid, charts: [...e.all.values()].filter((c) => paid || c.id !== 'purchase_amount') }, key)).catch(() => {});
  };

  // ---------- DOM ----------
  const SVG = 'http://www.w3.org/2000/svg';
  const SAID = new Set(['title', 'aria-label', 'placeholder']);
  const fill = (n, attrs, kids) => {
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'onclick') n.addEventListener('click', v);
      else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : SAID.has(k) ? T(v) : v);
    }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false).map((x) => T(x)));
    return n;
  };
  const h = (tag, attrs, ...kids) => fill(document.createElement(tag), attrs, kids);
  const s = (tag, attrs, ...kids) => fill(document.createElementNS(SVG, tag), attrs, kids);
  const btn = (attrs, ...kids) => h('button', { type: 'button', ...attrs }, ...kids);
  const goNav = (id) => document.querySelector(`[data-gn-composite-bar-item-id="${id}"]`)?.click();
  const nativeTab = (id) => document.querySelector(`.metrics > .g-tab-list .g-tab[data-tab="${id}"]`);
  const activeTab = () => document.querySelector('.metrics > .g-tab-list .g-tab_active')?.dataset.tab;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const onMetrics = () => !!document.querySelector('.metrics > .g-tab-list')?.getClientRects().length;
  let jump = null;                   // куда попасть, когда «Метрики» откроются: раздел с нужным местом или родная вкладка
  function open(to) {
    jump = { ...to, at: Date.now() };
    const b = document.querySelector('.game-desktop-menu [data-gn-composite-bar-item-id="metrics"]');
    if (b) b.click(); else location.hash = '#metrics';   // в свёрнутом меню и сложенной группе пункта нет
  }
  const goTab = (id) => (onMetrics() ? nativeTab(id)?.click() : open({ tab: id }));
  function go(view, part) {
    if (!onMetrics()) { zoom = null; Object.assign(st, { view }); save(); open({ part }); return; }
    if (!OWN_TABS.includes(activeTab())) nativeTab('game')?.click();
    zoom = null;
    set({ view });
    const to = part && document.getElementById('ymp-' + part);
    if (to) to.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); else window.scrollTo(0, 0);
  }

  const lastDay = () => { const e = (req && cache.get(keyOf(req))) || home(); return e?.M?.get('players')?.last || C.addDays(today(), -1); };
  const period = () => custom || (typeof st.period === 'string' ? C.monthSpan(st.period, lastDay()) : st.period);
  const around = () => { const p = period(); return p === 1 ? 14 : p; };   // график одного дня: сам день и две недели рядом
  const periodDays = () => { const p = around(); return typeof p === 'object' ? C.dayList(p.from, p.to).length : p; };
  const groupNow = () => group || (periodDays() > 200 ? 'week' : 'day');

  const secret = (m) => st.hide && m.unit === '₽';
  function delta(r, m) {
    if (!r || r.text === null || secret(m)) return h('span', { class: 'ymp-d' });
    return h('span', { class: 'ymp-d', 'data-tone': r.tone, title: r.noise ? T('Изменение в пределах обычных колебаний по дням') : null }, r.text);
  }
  // пояснение не висит на странице: значок «?» у заголовка, текст по наведению или с клавиатуры
  const why = (text) => btn({ class: 'ymp-q', 'aria-label': text, 'data-tip': text }, '?');
  const tipOf = (m, r) => `${m.hint}\n${C.range(r.w.from, r.w.to)}: ${C.fmt(r.now, m.unit)}` + (r.before !== null ? `\n${C.range(r.w.prevFrom, r.w.prevTo)}: ${C.fmt(r.before, m.unit)}` : '');
  const seg = (label, list, on, key, pick) => h('div', { class: 'ymp-seg', role: 'group', 'aria-label': label }, list.map(([v, t]) =>
    btn({ 'aria-pressed': String(on(v)), 'data-k': key + v, onclick: () => pick(v) }, t)));

  // ---------- вкладки и фильтры ----------
  function buildHead(tab, on) {
    const box = h('div', { class: 'ymp ymp-head' });
    if (!on) { if (!st.on) box.append(h('span', { class: 'ymp-grow' }), btn({ class: 'ymp-link', onclick: () => set({ on: true }) }, T('Вернуть новый вид'))); return box; }
    const now = OWN_TABS.includes(tab) ? st.view : tab;
    const one = (id, text, fn, off) => btn({ class: 'ymp-tab', role: 'tab', 'aria-selected': String(id === now), 'data-k': 't' + id, disabled: off, onclick: fn }, text);
    const rest = [...document.querySelectorAll('.metrics > .g-tab-list .g-tab[data-tab]')].filter((t) => !OWN_TABS.includes(t.dataset.tab));
    box.append(h('div', { class: 'ymp-tabs', role: 'tablist', 'aria-label': T('Разделы метрик') },
      Object.entries(VIEWS).map(([id, text]) => one(id, text, () => go(id))),
      rest.map((t) => one(t.dataset.tab, t.textContent.trim(), () => nativeTab(t.dataset.tab)?.click(), t.disabled))));
    return box;
  }
  // Частые периоды кнопками, остальные в меню рядом. Ширина кнопки меню постоянная, чтобы соседи не сдвигались.
  const take = (v) => { custom = null; group = null; set({ period: v }); };
  function periods(list, key) {
    const now = custom ? null : EXTRA.find((p) => p[0] === st.period), n = seg(T('Период'), list, (v) => !custom && st.period === v, key, take);
    n.append(btn({ class: 'ymp-more-p', 'aria-pressed': String(!!now), 'data-k': key + 'more', popovertarget: 'ymp-per' }, h('span', { 'data-short': now ? null : T('Ещё') }, now ? now[1] : T('Ещё периоды')), NAV.icon('M4.5 6.5 8 10l3.5-3.5')));
    return n;
  }
  function periodMenu() {
    if (!document.querySelector('[popovertarget="ymp-per"]')) { document.getElementById('ymp-per')?.remove(); return; }
    const last = lastDay(), hint = (id) => (typeof id === 'string' ? C.monthWord(C.monthSpan(id, last).from) : id === 1 ? C.shortDate(last) : null);
    pop('ymp-per', T('Ещё периоды'), [st.period, !!custom, last].join('|'), 'left', (n) => EXTRA.map(([id, name]) => btn({ class: 'ymp-opt', 'aria-pressed': String(!custom && st.period === id), 'data-k': 'pe' + id, onclick: () => { n.hidePopover(); take(id); } }, name, hint(id) ? h('span', { class: 'ymp-mut' }, hint(id)) : null)));
  }
  const buildPeriods = () => { const n = periods(PERIODS, 'p'); n.classList.add('ymp', 'ymp-periods'); return n; };
  function buildTools(M) {
    const box = h('div', { class: 'ymp ymp-tools' }, seg(T('Разбивка'), GROUPS, (v) => groupNow() === v, 'g', (v) => { group = v; render(); }));
    const p = M?.get('players');
    if (p) {
      const r = C.stat(p, period());
      if (!whole()) box.append(h('span', { class: 'ymp-mut ymp-more' }, T('Догружаю остальные дни…')));
      box.append(h('span', { class: 'ymp-mut ymp-span', title: r.before !== null ? T`Сейчас ${C.range(r.w.from, r.w.to)}, пунктиром ${C.range(r.w.prevFrom, r.w.prevTo)}` : null },
        h('span', { class: r.before !== null ? 'ymp-now' : null }, C.range(r.w.from, r.w.to)), r.before !== null ? [lineKey('ymp-pv'), C.range(r.w.prevFrom, r.w.prevTo)] : null));
    }
    return box;
  }

  // ---------- значки: одни и те же у показателя на панели, в обзоре и у раздела метрик ----------
  const PICS = {
    coin: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM6.7 11.4V4.9h1.9a1.8 1.8 0 0 1 0 3.6H5.6M5.6 10h3',
    people: 'M6 7.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8ZM1.6 13.2c0-2.3 2-3.6 4.4-3.6s4.4 1.3 4.4 3.6M10.8 2.9a2.3 2.3 0 0 1 0 4.2M12.3 9.9c1.4.5 2.2 1.6 2.2 3.3',
    fresh: 'M6.5 7.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8ZM2 13.2c0-2.3 2-3.6 4.5-3.6.9 0 1.7.2 2.4.5M12 9.4v4M10 11.4h4',
    back: 'M3 8a5 5 0 1 0 1.6-3.7M4.4 1.7v2.8h2.8',
    calendar: 'M3.5 3.5h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM2.5 6.6h11M5.5 2v2.6M10.5 2v2.6',
    clock: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 4.8V8l2.2 1.6',
    grid: 'M2.5 2.5H7V7H2.5ZM9 2.5h4.5V7H9ZM2.5 9H7v4.5H2.5ZM9 9h4.5v4.5H9Z',
    image: 'M3 3h10a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM2.3 11.4 6 8l2.6 2.4 2-1.8 3.1 2.8M10.6 6.2h.01',
    cursor: 'M3 3l4 10 1.7-4.3L13 7Z',
    app: 'M4.5 2.5h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM6.8 5.8v4.4L10.3 8Z',
    bolt: 'M8.8 1.8 3.4 9h3.9l-.6 5.2L12.6 7H8.4Z',
    sand: 'M4 2h8M4 14h8M4.8 2v2.3C4.8 5.9 8 6.9 8 8s-3.2 2.1-3.2 3.7V14M11.2 2v2.3C11.2 5.9 8 6.9 8 8s3.2 2.1 3.2 3.7V14',
    play: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM6.7 5.6v4.8L10.5 8Z',
    screen: 'M2.5 3h11v8h-11ZM5.5 13.5h5M6.8 5.2v3.6l3-1.8Z',
    gift: 'M2.5 5.5h11V8h-11ZM3.5 8v5.5h9V8M8 5.5v8M8 5.5C5 5.5 4.6 2.5 6.3 2.5 7.6 2.5 8 4.2 8 5.5ZM8 5.5c3 0 3.4-3 1.7-3C8.4 2.5 8 4.2 8 5.5Z',
    star: 'M8 2.2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6Z',
    bag: 'M3.5 5.5h9l.6 8H2.9ZM5.8 7V4.4a2.2 2.2 0 0 1 4.4 0V7'
  };
  const glyph = (id) => { const n = NAV.icon(PICS[id]); n.setAttribute('class', 'ymp-glyph'); return n; };
  const tile = (id) => h('span', { class: 'ymp-tilei' }, glyph(id));
  const SPOT = { aud: ['people', 1], catalog: ['grid', 4], play: ['clock', 5], back: ['back', 1], load: ['bolt', 2], money: ['coin', 3], ads: ['screen', 4], buy: ['bag', 5] };
  const spanName = (per) => (per.month ? T('за ') + C.monthWord(per.month) : typeof per === 'object' ? T('за период') : per === 365 ? T('за год') : per === 1 ? T('за день') : T`за ${per} дней`);

  // ---------- обзор ----------
  const KPIS = [['players', T('Игроки в день'), 'people'], ['new', T('Новые в день'), 'fresh'], ['income', T('Доход'), 'coin'], ['time', T('Среднее время'), 'clock'], ['retention_d1', 'Retention D1', 'back'], ['rating', T('Рейтинг, СНГ'), 'star']];

  const moneyNow = () => cache.get(keyOf(req))?.money;
  const isCash = (id) => /^income/.test(id);
  // все ли дни выбранного периода уже здесь; доход догружается отдельно и последним
  const whole = (cash) => { const e = cache.get(keyOf(req)); return !e || covered(e) || !!(cash ? e.paidAll : e.full); };
  const bone = (cls) => h('span', { class: 'ymp-bone ' + (cls || ''), 'aria-hidden': 'true' });
  // wait: часть показателей ещё в пути, их места уже стоят на странице
  function buildOverview(M, wait) {
    const per = period(), usable = (id) => M.get(id) && !M.get(id).absent, pend = (id) => (M.has(id) ? !whole(isCash(id)) : isCash(id) ? moneyNow() === 'wait' || !M.has('players') : wait), cur = usable(st.metric) || pend(st.metric) ? st.metric : 'players', m = M.get(cur);
    const kpis = h('div', { class: 'ymp-kpis' }, KPIS.map(([id, word, pic]) => {
      const name = [glyph(pic), id === 'income' ? T(word) + ' ' + spanName(per) : word];
      if (pend(id)) return h('div', { class: 'ymp-card ymp-kpi' }, h('span', { class: 'ymp-mut' }, name), h('span', { class: 'ymp-kv' }, bone('w1')), h('span', { class: 'ymp-mut ymp-was' }, bone('w2')));
      if (!usable(id)) return id === 'income' ? h('div', { class: 'ymp-card ymp-kpi ymp-off' }, h('span', { class: 'ymp-mut' }, name), h('span', { class: 'ymp-kv' }, h('b', {}, '—')), h('span', { class: 'ymp-mut ymp-was' }, T('консоль не отдала'))) : null;
      const x = M.get(id), r = C.stat(x, per);
      return btn({ class: 'ymp-card ymp-kpi', 'aria-pressed': String(id === cur), 'data-k': 'k' + id, title: tipOf(x, r), onclick: () => set({ metric: id }) },
        h('span', { class: 'ymp-mut' }, name),
        h('span', { class: 'ymp-kv' }, h('b', {}, C.fmt(r.now, x.unit))),
        h('span', { class: 'ymp-mut ymp-was' }, delta(r, x), secret(x) ? T('доход скрыт') : r.before !== null ? T('было ') + C.fmt(r.before, x.unit) : ''));
    }));
    const more = MORE[cur], t = wait || !whole() ? null : C.story(M, per);
    return h('div', { class: 'ymp ymp-dash' }, kpis, h('div', { class: 'ymp-over' },
      h('section', { class: 'ymp-card ymp-main' },
        h('div', { class: 'ymp-chead' }, h('div', { class: 'ymp-grow' }, h('h2', {}, m ? m.name : bone('w2')), m ? why(m.hint) : null),
          m && more ? btn({ class: 'ymp-link', 'data-k': 'more', onclick: () => go(...more) }, T('Подробнее')) : null),
        m ? h('div', { class: 'ymp-plot', 'data-m': cur, 'data-big': '1' }) : h('div', { class: 'ymp-plot' }, bone('plot')), h('div', { class: 'ymp-chips' })),
      t ? buildStory(t) : h('aside', { class: 'ymp-card ymp-story' }, h('div', { class: 'ymp-bones' }, ['w2', 'w3', 'w3', 'w1'].map(bone)), h('div', { class: 'ymp-bones' }, ['w3', 'w3', 'w2'].map(bone)))), t ? buildChecks(t) : null);
  }

  // ---------- панель управления: блок «Метрики» под родными карточками ----------
  // Только то, чего на панели Яндекса нет: рейтинг, игроки, среднее время и Game Ready у половины игроков там уже стоят.
  // группа: название, раздел, место в нём, значок, цвет, главное число, строки [метрика, подпись, значок, место в разделе, линия]
  const PULSE = [
    [T('Монетизация'), 'adv', 'money', 'coin', 3, ['income', T('Доход')], [['income_1000', T('Доход с 1000 игроков'), 'people'], ['interstitial', T('Полноэкранная реклама на игрока'), 'screen', 'ads'], ['rewarded', T('Реклама за награду на игрока'), 'gift', 'ads']]],
    [T('Новые и возврат'), 'game', 'back', 'people', 1, ['new', T('Новые игроки в день'), 'aud'], [['retention_d1', 'Retention D1', 'back'], ['retention_d7', 'Retention D7', 'calendar'], ['conv_10min', T('Играют дольше 10 минут'), 'clock', 'play']]],
    [T('Каталог'), 'game', 'catalog', 'grid', 4, ['shows_cover', T('Показы обложки в день')], [['ctr_cover', T('CTR обложки'), 'image'], ['clicks_cover', T('Клики по обложке в день'), 'cursor'], ['ctr_icon', T('CTR иконки'), 'app']]],
    [T('Технические'), 'performance', 'load', 'bolt', 2, ['load75', T('Загрузка у 75% игроков')], [['load95', T('Загрузка у 95% игроков'), 'sand'], ['tti_all', T('Можно играть, 50% игроков'), 'play', null, T('50% игроков')], ['tti_all', T('Можно играть, 75% игроков'), 'play', null, T('75% игроков')]]]
  ];
  const home = () => cache.get(keyOf({ game: gameId(), device: '__total__', country: '__total__' }));
  const near = () => (typeof st.period === 'string' ? C.monthSpan(st.period, lastDay()) : Math.min(st.period, 90));
  // график главного числа: одна линия с заливкой в цвете группы
  function spark(m, per) {
    const w = C.windowOf(m, per), ds = C.dayList(w.from, w.to), n = Math.ceil(ds.length / 45), pts = [];
    for (let i = 0; i < ds.length; i += n) { const v = ds.slice(i, i + n).map((d) => m.map.get(d)).filter(C.isNum); if (v.length) pts.push([i, v.reduce((a, b) => a + b, 0) / v.length]); }
    if (pts.length < 3) return null;
    const ys = pts.map((p) => p[1]), top = Math.max(...ys), low = Math.min(...ys), pad = Math.max(0, top * 0.15 - (top - low)) / 2, lo = low - pad, span = top + pad - lo || 1, end = pts[pts.length - 1][0] || 1;
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${((x / end) * 300).toFixed(1)} ${(58 - ((y - lo) / span) * 54).toFixed(1)}`).join('');
    return s('svg', { class: 'ymp-spark', viewBox: '0 0 300 64', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { class: 'ymp-fill', d: d + 'V64H0Z' }), s('path', { d }));
  }
  function buildPulse(e) {
    const M = e.M || new Map(), per = near(), far = NAV.icon('M6 3.5 10.5 8 6 12.5');
    const top = h('header', {}, h('h2', {}, T('Метрики')),
      periods(PERIODS.slice(0, 3), 'pp'));
    if (e.state === 'error') return h('section', { class: 'ymp ymp-pulse' }, h('header', {}, h('h2', {}, T('Метрики'))), h('div', { class: 'ymp-card ymp-wait ymp-hold' }, h('div', {}, h('p', {}, T('Консоль не отдала метрики.')), h('span', { class: 'ymp-acts' }, btn({ class: 'ymp-link', 'data-k': 'pagain', onclick: () => { load(e.r); render(); } }, T('Повторить'))))));
    const read = (id, label) => {
      const m = M.get(id), line = label && m?.lines.find((l) => l.label === label), x = line ? { ...m, map: line.map } : m;
      const wait = !x && (isCash(id) ? e.money === 'wait' || !M.has('players') : e.state === 'loading');
      return !x || x.absent ? { none: wait ? bone('w1') : h('b', { class: 'ymp-mut' }, x ? T('нет показов') : '—') } : { x, r: C.stat(x, per) };
    };
    const main = (view, spot, [id, name, part]) => {
      const { x, r, none } = read(id), text = id === 'income' ? T('Доход ') + spanName(per) : name;
      return btn({ class: 'ymp-phero', 'data-k': 'q' + id, title: x ? tipOf(x, r) : null, onclick: () => go(view, part || spot) },
        h('span', { class: 'ymp-esum' }, h('span', { class: 'ymp-mwhen' }, text), h('span', { class: 'ymp-ebig' }, none || C.fmt(r.now, x.unit)),
          h('span', { class: 'ymp-mut' }, x ? delta(r, x) : null, x && r.before !== null && !secret(x) ? T(' было ') + C.fmt(r.before, x.unit) : '')),
        h('span', { class: 'ymp-parea' }, x && !secret(x) ? spark(x, per) : null));
    };
    const row = (view, spot) => ([id, name, pic, part, label]) => {
      const { x, r, none } = read(id, label);
      return btn({ class: 'ymp-prow', 'data-k': 'q' + id + (label ? label.slice(0, 2) : ''), title: x ? tipOf(x, r) : null, onclick: () => go(view, part || spot) },
        glyph(pic), h('span', {}, name), none || h('b', {}, C.fmt(r.now, x.unit)), x ? delta(r, x) : h('span', { class: 'ymp-d' }));
    };
    return h('section', { class: 'ymp ymp-pulse', 'aria-label': T('Метрики') }, top, h('div', { class: 'ymp-pgrid' }, PULSE.map(([title, view, spot, pic, tone, hero, rows]) =>
      h('div', { class: 'ymp-card ymp-pcard ymp-t' + tone }, btn({ class: 'ymp-phead', 'data-k': 'qh' + spot, title: T('Открыть раздел метрик'), onclick: () => go(view, spot) }, tile(pic), title, far.cloneNode(true)),
        spot === 'money' && HOME?.earning() ? h('div', { class: 'ymp-earn' }) : main(view, spot, hero), rows.map(row(view, spot))))));
  }
  function syncPanel(on) {
    const grid = document.querySelector('.panel-grid'), seen = !!(on && st.on && gameId() && grid?.getClientRects().length);
    if (seen) early(true);
    const e = seen ? home() : null, box = grid?.parentElement;
    if (!e) { document.querySelector('.ymp-pulse')?.remove(); return; }
    place(box, '.ymp-pulse', [stamp, e.at, e.state, e.money, JSON.stringify(near()), HOME?.earning()].join('|'), () => buildPulse(e), (n) => grid.after(n));
    earnings();
  }
  // родные карточки ведут в те же разделы метрик
  const NATIVE = { 'panel-link-playTimePerPlayer': ['game', 'play'], 'panel-link-gameReady': ['performance', 'load'] };
  document.addEventListener('click', (ev) => {
    const a = st.on && ev.target.closest?.('.panel-widget-link');
    if (!a) return;
    const [view, part] = NATIVE[a.dataset.qa] || ['game', 'aud'];
    zoom = null; Object.assign(st, { view }); save(); jump = { part, at: Date.now() };
  }, true);

  function buildStory(t) {
    const box = h('aside', { class: 'ymp-card ymp-story', 'aria-label': T('Главное') });
    if (t.lead) box.append(h('div', {}, h('h2', { class: 'ymp-lead' }, t.lead.title), t.lead.text ? h('p', {}, t.lead.text) : null, t.turn ? h('p', {}, t.turn.text) : null));
    if (t.sources.length) {
      const max = Math.max(...t.sources.map((x) => Math.abs(x.diff)));
      box.append(h('div', {}, h('h3', {}, t.sourceDir < 0 ? T('Где потеряли клики') : T('Откуда выросли клики')), h('div', { class: 'ymp-src' }, t.sources.map((x) => {
        const b = h('i', { class: 'ymp-bar ' + (t.sourceDir < 0 ? 'neg' : 'pos') });
        b.style.width = Math.max(1, (Math.abs(x.diff) / max) * 100) + '%';
        return btn({ 'data-k': 's' + x.id, 'aria-pressed': String(st.metric === x.id), title: T('Показать на графике'), onclick: () => set({ metric: x.id }) },
          h('span', { class: 'ymp-row' }, h('span', {}, x.name), h('b', {}, (x.diff > 0 ? '+' : '−') + C.num(Math.abs(x.diff)) + T(' в день'))),
          h('span', { class: 'ymp-track' }, b), h('span', { class: 'ymp-mut' }, x.text));
      }))));
    }
    return box;
  }
  const buildChecks = (t) => (!t.checks.length ? null : h('section', { class: 'ymp-next' }, h('h2', {}, T('Что проверить')), h('ul', { class: 'ymp-checks' }, t.checks.map((x) => {
    const to = MORE[x.id];
    return h('li', { class: 'ymp-card' }, h('b', {}, x.title), h('span', { class: 'ymp-mut' }, x.text), h('span', { class: 'ymp-acts' },
      to ? btn({ class: 'ymp-link', onclick: () => go(...to) }, T('Смотреть графики')) : null,
      x.nav ? btn({ class: 'ymp-link', onclick: () => goNav(x.nav) }, T('Открыть A/B-тесты')) : null));
  }))));

  // ---------- разделы ----------
  const lineKey = (cls) => s('svg', { width: 16, height: 8, 'aria-hidden': 'true' }, s('path', { d: 'M1 4H15', class: 'ymp-ln ' + cls }));
  const flip = (id, label, on) => { (chips[id] ??= {})[label] = !on; render(); };
  // лидеров рисуем сразу, только если они не сплющат линию самой игры
  function leadsOn(m) {
    const l = C.leaders(m, period());
    if (!l) return false;
    if (m.absent) return true;
    const own = C.stat(m, period()).now;
    return C.isNum(own) && own > 0 && l.hi / own < 3 && l.lo / own > 1 / 3;
  }
  const shownNow = (m, label, def) => chips[m.id]?.[label] ?? def;

  const boneCard = (w) => { const c = h('article', { class: 'ymp-card ymp-chart' }, h('header', {}, bone('w2')), h('div', { class: 'ymp-bones' }, ['w3', 'w3', 'w3'].map(bone)), h('div', { class: 'ymp-plot' }, bone('plot'))); c.style.setProperty('--w', w); return c; };
  function buildSection(M, view, wait) {
    const base = M.get('players')?.last;
    return h('div', { class: 'ymp ymp-dash ymp-sect' }, SECTIONS[view].map(([id, title, cards]) => {
      const cash = id === 'money' && moneyNow() === 'wait', list = cards.filter(([mid]) => M.has(mid) || cash || (wait && id !== 'money'));
      if (!list.length && id !== 'money') return null;
      return h('section', { class: 'ymp-group', id: 'ymp-' + id }, h('h2', { class: 'ymp-t' + SPOT[id][1] }, tile(SPOT[id][0]), title), id === 'money' && HOME?.earning() ? h('div', { class: 'ymp-card ymp-earn' }) : null, list.length
        ? h('div', { class: 'ymp-cards' }, list.map(([mid, w]) => (M.has(mid) && base ? buildCard(M, M.get(mid), w, base) : boneCard(w))))
        : h('div', { class: 'ymp-card ymp-wait ymp-hold' }, h('div', {}, h('p', {}, T('Консоль не отдала доход.')), h('span', { class: 'ymp-acts' }, btn({ class: 'ymp-link', onclick: () => moneyAgain(req, cache.get(keyOf(req))) }, T('Повторить'))))));
    }));
  }

  function buildCard(M, m, width, base) {
    const per = period(), lines = m.lines.filter((l) => l.map.size), byLine = lines.map((l) => (l.src ? C.leaders(M.get(l.src), per) : null));
    const withLead = byLine.some(Boolean), dl = leadsOn(m);
    const lag = (d) => d && Date.parse(base) - Date.parse(d) >= 3 * 864e5;
    const row = (label, key, on, cells, till) => btn({ class: 'ymp-lg', 'aria-pressed': String(on), 'data-k': `l${m.id}|${label}`, title: on ? T('Скрыть линию') : T('Показать линию'), onclick: () => flip(m.id, label, on) }, key, h('span', { class: 'ymp-lname' }, label, till ? h('span', { class: 'ymp-mut' }, T(' по ') + C.shortDate(till)) : null), cells);
    const rows = lines.map((l, i) => {
      const r = C.lineStat(m, l, per);
      return row(l.label, lineKey('ymp-c' + (i % 5 + 1)), shownNow(m, l.label, l.on),
        [h('span', { class: 'ymp-mut' }, byLine[i]?.text || ''), h('b', {}, C.fmt(r.now, m.unit)), delta(r, m)], l.src && lag(l.last) ? l.last : null);
    });
    if (m.absent) rows.push(h('div', { class: 'ymp-lg' }, h('span'), h('span', { class: 'ymp-lname' }, T('Ваша игра')), h('span'), h('b', { class: 'ymp-none' }, T('нет показов')), h('span')));
    const leads = C.leaders(m, per);
    m.leaders.forEach((l, i) => rows.push(row(T('Лидеры: ') + l.label, lineKey('ymp-l' + (i % 2 + 1)), shownNow(m, T('Лидеры: ') + l.label, dl),
      [h('span'), h('b', { class: 'ymp-soft' }, C.fmt(leads?.list.find((x) => x.label === l.label)?.v ?? null, m.unit)), h('span')])));
    const notes = [m.hint, m.noisy && periodDays() >= 21 && groupNow() === 'day' ? T('Линии сглажены за 7 дней.') : '', m.note || '', lines.some((l) => l.src && lag(l.last)) ? T('Свежие дни появляются с задержкой.') : lag(m.last) ? T`Данные есть по ${C.shortDate(m.last)}.` : '',
      m.first && C.windowOf(m, per).from < C.addDays(m.first, -3) ? (whole(isCash(m.id)) ? T`Данные есть с ${C.shortDate(m.first)}.` : T('Остальные дни ещё загружаются.')) : ''].filter(Boolean).join(' ');
    const card = h('article', { class: 'ymp-card ymp-chart' },
      h('header', {}, h('h3', {}, m.name), why(notes), btn({ class: 'ymp-icon', 'aria-label': T('Увеличить график: ') + m.name, title: T('Увеличить'), 'data-k': 'z' + m.id, onclick: () => { zoom = m.id; render(); } },
        s('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { d: 'M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5l-4.5 4.5M2.5 13.5l4.5-4.5' })))),
      h('div', { class: 'ymp-legend' }, withLead || m.sum ? h('div', { class: 'ymp-lg ymp-lhead' }, h('span'), h('span'), h('span', { class: 'ymp-mut' }, withLead ? T('у лидеров') : ''), h('span', { class: 'ymp-mut' }, m.sum ? spanName(per) : ''), h('span')) : null, rows),
      h('div', { class: 'ymp-plot', 'data-m': m.id }));
    card.style.setProperty('--w', width);
    return card;
  }

  // ---------- большое окно ----------
  function syncZoom(M) {
    let dlg = document.querySelector('dialog.ymp-zoom');
    const m = zoom && M?.get(zoom);
    if (!m) { if (dlg) { dlg.remove(); } return null; }
    if (!dlg) {
      dlg = h('dialog', { class: 'ymp ymp-zoom', autofocus: true, tabindex: '-1' });
      const close = () => { if (!zoom) return; const id = zoom; zoom = null; render(); document.querySelector(`[data-k="z${id}"]`)?.focus({ preventScroll: true }); };
      dlg.addEventListener('close', close);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
      document.body.append(dlg);
    }
    dlg.replaceChildren(h('div', { class: 'ymp-zbody' },
      h('div', { class: 'ymp-chead' }, h('div', { class: 'ymp-grow' }, h('h2', {}, m.name), why(m.hint)),
        seg(T('Разбивка'), GROUPS, (v) => groupNow() === v, 'zg', (v) => { group = v; render(); }),
        btn({ class: 'ymp-link', 'data-k': 'csv', onclick: () => csv(m) }, T('Скачать CSV')),
        btn({ class: 'ymp-icon', 'aria-label': T('Закрыть'), title: T('Закрыть'), 'data-k': 'zx', onclick: () => dlg.close() }, s('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { d: 'M3 3l10 10M13 3L3 13' })))),
      h('div', { class: 'ymp-plot', 'data-m': m.id, 'data-big': '1' }), h('div', { class: 'ymp-chips' })));
    if (!dlg.open) dlg.showModal();
    return dlg;
  }
  function csv(m) {
    const w = C.windowOf(m, period()), cols = [...m.lines, ...m.leaders.map((l) => ({ ...l, label: T('Лидеры: ') + l.label }))];
    const esc = (v) => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [[T('Дата'), ...cols.map((c) => c.label)].map(esc).join(';'), ...C.dayList(w.from, w.to).map((d) => [d, ...cols.map((c) => (C.isNum(c.map.get(d)) ? String(c.map.get(d)).replace('.', ',') : ''))].join(';'))];
    const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' })), download: `${m.name} ${w.from} ${w.to}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ---------- график ----------
  let peers = [];                    // графики раздела: наведение на один отмечает тот же день на остальных
  function drawChart(box, M) {
    const m = M.get(box.dataset.m), big = !!box.dataset.big;
    const W = Math.floor(box.clientWidth), H = Math.floor(box.clientHeight);
    if (!m || W < 150 || H < 80) return;
    if (secret(m)) { box.replaceChildren(h('p', { class: 'ymp-mut ymp-empty' }, h('span', {}, T('Доход скрыт. '), btn({ class: 'ymp-link', 'data-k': 'unhide', onclick: () => set({ hide: false }) }, T('Показать'))))); return; }
    const w = C.windowOf(m, around()), g = groupNow(), bs = C.buckets(w.from, w.to, g), n = bs.length;
    const canSmooth = g === 'day' && n >= 21 && !m.level, smooth = canSmooth && ((big ? st.smooth : null) ?? (m.noisy || n > 45));
    const val = (map, b, weight) => (m.level ? map.get(b[b.length - 1]) ?? null : C.avg(map, b, weight));
    const roll = (map, d, weight) => (map.has(d) ? C.avg(map, C.dayList(C.addDays(d, -6), d), weight) : null);
    const lines = m.lines.map((l, i) => ({ ...l, w: l.weight !== undefined ? l.weight : m.weight, cls: 'ymp-c' + (i % 5 + 1), show: shownNow(m, l.label, l.on) })).filter((l) => l.map.size)
      .map((l) => ({ ...l, raw: bs.map((b) => val(l.map, b, l.w)) })).map((l) => ({ ...l, v: smooth ? bs.map((b) => roll(l.map, b[0], l.w)) : l.raw }));
    const shift = (d) => C.addDays(d, -w.n), one = lines[0];
    const prevV = one ? bs.map((b) => (smooth ? roll(one.map, shift(b[0]), one.w) : val(one.map, b.map(shift), one.w))) : [];
    const hasPrev = !!one && prevV.filter(C.isNum).length >= n * 0.7, multi = lines.filter((l) => l.show).length > 2;
    const prev = hasPrev && st.prev && one.show && !multi, dl = leadsOn(m);
    const leads = m.leaders.map((l, i) => ({ ...l, label: T('Лидеры: ') + l.label, cls: 'ymp-l' + (i % 2 + 1), v: bs.map((b) => val(l.map, b)) })).map((l) => ({ ...l, show: shownNow(m, l.label, dl) }));

    const faint = smooth && big;
    const shown = lines.filter((l) => l.show);
    const vals = [...shown.flatMap((l) => (faint ? [...l.raw, ...l.v] : l.v)), ...(prev ? prevV : []), ...leads.filter((l) => l.show).flatMap((l) => l.v)].filter(C.isNum);
    let min = vals.length ? Math.min(...vals) : 0;
    const max = vals.length ? Math.max(...vals) : 1;
    if (min < max * 0.6 || m.absent) min = 0;
    const tk = C.ticks(min, max, big ? 4 : 3), lo = tk[0], hi = tk[tk.length - 1], tickText = (t) => C.num(t) + (m.unit === '%' ? '%' : '');
    const L = Math.max(36, Math.max(...tk.map((t) => tickText(t).length)) * 6.6 + 14), R = 20, TOP = 10, B = 24, iw = W - L - R, ih = H - TOP - B;
    const x = (i) => (n === 1 ? L + iw / 2 : L + (i * iw) / (n - 1)), y = (v) => TOP + ih - ((v - lo) / (hi - lo)) * ih;
    if (!vals.length) { box.replaceChildren(h('p', { class: 'ymp-mut ymp-empty' }, m.id === 'arppu' ? T('За этот период никто ничего не купил.') : T('За этот период данных нет.'))); return; }
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, tabindex: 0, role: 'img', 'data-k': 'c' + m.id, 'aria-label': T`${m.name}. Стрелками влево и вправо можно читать значения.` });

    if (g === 'day' && n > 7 && n <= 100) bs.forEach((b, i) => {
      const wd = new Date(b[0] + 'T00:00:00Z').getUTCDay(), step = iw / (n - 1);
      if (wd === 0 || wd === 6) { const a = Math.max(L, x(i) - step / 2), z = Math.min(L + iw, x(i) + step / 2); svg.append(s('rect', { class: 'ymp-we', x: a, y: TOP, width: z - a, height: ih })); }
    });
    const text = (t, a) => { const e = s('text', { class: 'ymp-ax', ...a }); e.textContent = T(t); return e; };
    for (const t of tk) svg.append(s('path', { class: 'ymp-gr', d: `M${L} ${Math.round(y(t)) + 0.5}H${L + iw}` }), text(tickText(t), { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }));
    // подписи через равное число точек, отсчёт от последней
    const step = Math.max(1, Math.ceil((n - 1) / Math.max(1, Math.floor(iw / 80))));
    for (let i = n - 1; i >= 0; i -= step)
      svg.append(text(g === 'month' ? C.monthName(bs[i][0]) : C.shortDate(bs[i][bs[i].length - 1]), { x: x(i), y: H - 6, 'text-anchor': 'middle' }));

    const path = (v) => { let d = '', open = false; v.forEach((a, i) => { if (!C.isNum(a)) { open = false; return; } d += (open ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(a).toFixed(1); open = true; }); return d; };
    const draw = (v, cls) => {
      const d = path(v);
      if (d) svg.append(s('path', { class: 'ymp-ln ' + cls, d }));
      v.forEach((a, i) => { if (C.isNum(a) && (n <= 8 || (!C.isNum(v[i - 1]) && !C.isNum(v[i + 1])))) svg.append(s('circle', { class: 'ymp-dt ' + cls, cx: x(i), cy: y(a), r: 3.5 })); });
    };
    leads.filter((l) => l.show).forEach((l) => draw(l.v, l.cls));
    if (prev) draw(prevV, 'ymp-pv');
    if (!multi && shown[0] && !shown[0].v.includes(null) && n > 1 && lo === 0) svg.append(s('path', { class: 'ymp-wash ' + shown[0].cls, d: path(shown[0].v) + `L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z` }));
    if (faint) shown.forEach((l) => draw(l.raw, l.cls + ' ymp-faint'));
    [...shown].reverse().forEach((l) => draw(l.v, l.cls));

    // точка под графиком: в этот день что-то началось; черта от неё: сколько длилось
    const near = (events.get(gameId())?.list || []).filter((x) => x.start <= w.to && (x.end > x.start ? x.end : x.start) >= w.from), spot = (d) => bs.findIndex((b) => d <= b[b.length - 1]);
    if (st.marks && near.length) {
      const base = TOP + ih, at = new Set();
      for (const v of near) if (v.end > v.start) { const a = v.start < w.from ? 0 : spot(v.start), z = v.end > w.to ? n - 1 : spot(v.end); if (z > a) svg.append(s('path', { class: 'ymp-dur', d: `M${x(a)} ${base}H${x(z)}` })); }
      for (const v of near) if (v.start >= w.from) at.add(spot(v.start));
      for (const i of at) svg.append(s('circle', { class: 'ymp-mark', cx: x(i), cy: base, r: 4 }));
    }
    const going = (b) => near.filter((x) => (x.end > x.start ? x.start <= b[b.length - 1] && x.end >= b[0] : b[0] <= x.start && x.start <= b[b.length - 1]));

    const cross = s('path', { class: 'ymp-cross', d: '' }), tip = h('div', { class: 'ymp-tip', hidden: true });
    svg.append(cross);
    let cur = -1;
    const mark = (i) => cross.setAttribute('d', i >= 0 && i < n ? `M${x(i)} ${TOP}V${TOP + ih}` : '');
    const me = { box, big, at: (day) => mark(bs.findIndex((b) => b[0] <= day && day <= b[b.length - 1])), off: () => { tip.hidden = true; mark(-1); } };
    const others = () => (big ? [] : peers.filter((p) => p !== me && !p.big));
    const show = (i) => {
      cur = Math.max(0, Math.min(n - 1, i));
      const b = bs[cur], row = (cls, v, label) => h('div', { class: 'ymp-tr' }, lineKey(cls), h('b', {}, C.fmt(v, m.unit)), h('span', {}, label));
      mark(cur);
      others().forEach((p) => p.at(b[b.length - 1]));
      tip.replaceChildren(h('div', { class: 'ymp-mut' }, b.length > 1 ? C.range(b[0], b[b.length - 1]) + T(', в среднем за день') : C.fullDate(b[0])),
        ...shown.map((l) => row(l.cls, l.raw[cur], l.label)),
        ...(faint && shown[0] ? [row(shown[0].cls, shown[0].v[cur], T('среднее за 7 дней'))] : []),
        ...(prev ? [row('ymp-pv', val(one.map, b.map(shift), one.w), C.range(shift(b[0]), shift(b[b.length - 1])))] : []),
        ...leads.filter((l) => l.show || big).map((l) => row(l.cls, l.v[cur], l.label)), ...happened(b));
      tip.hidden = false;
      const right = x(cur) > W / 2;
      tip.style.left = right ? 'auto' : x(cur) + 12 + 'px';
      tip.style.right = right ? W - x(cur) + 12 + 'px' : 'auto';
    };
    const happened = (b) => {
      const all = st.marks ? going(b) : [], line = (t) => h('div', { class: 'ymp-tr ymp-ev' }, h('i'), h('span', {}, t.length > 64 ? t.slice(0, 62) + '…' : t));
      return all.length ? [...all.slice(0, 4).map((x) => line(x.label)), ...(all.length > 4 ? [h('div', { class: 'ymp-mut' }, T`и ещё ${all.length - 4}`)] : [])] : [];
    };
    const hide = () => { me.off(); others().forEach((p) => p.off()); };
    svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); show(n === 1 ? 0 : Math.round((((e.clientX - r.left) * W) / r.width - L) / (iw / (n - 1)))); });
    svg.addEventListener('pointerleave', hide);
    svg.addEventListener('blur', hide);
    svg.addEventListener('focus', () => { if (svg.matches(':focus-visible') && !document.documentElement.classList.contains('ymp-mouse')) show(n - 1); });
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === 'ArrowRight') show(cur + 1); else return;
      e.preventDefault();
    });
    box.replaceChildren(svg, tip);
    peers = peers.filter((p) => p.box !== box && p.box.isConnected);
    peers.push(me);

    const chipBox = big && box.parentElement.querySelector('.ymp-chips');
    if (!chipBox) return;
    const chip = (label, on, cls, fn) => btn({ class: 'ymp-chip', 'aria-pressed': String(on), 'data-k': 'h' + label, onclick: fn }, cls ? lineKey(cls) : null, label);
    chipBox.replaceChildren(
      ...(lines.length > 1 ? lines.map((l) => chip(l.label, l.show, l.cls, () => flip(m.id, l.label, l.show))) : []),
      ...(hasPrev && !multi ? [chip(T('Прошлый период'), prev, 'ymp-pv', () => set({ prev: !st.prev }))] : []),
      ...(near.length ? [chip(T('События'), st.marks, null, () => set({ marks: !st.marks }))] : []),
      ...(canSmooth ? [chip(T('Среднее за 7 дней'), smooth, null, () => set({ smooth: !smooth }))] : []),
      ...leads.map((l) => chip(l.label, l.show, l.cls, () => flip(m.id, l.label, l.show))));
  }

  // ---------- встраивание ----------
  const night = matchMedia('(prefers-color-scheme: dark)');
  night.addEventListener('change', () => { theme(); schedule(); });
  function theme() {
    const b = document.body;
    if (!b?.classList.contains('g-root')) return;
    const now = b.classList.contains('g-root_theme_dark') ? 'dark' : 'light';
    if (now !== b.dataset.ympTheme) b.dataset.ympWas = now;   // тему поставила сама консоль, а не мы
    const own = b.dataset.ympWas, want = st.theme === 'auto' ? (night.matches ? 'dark' : 'light') : st.theme || own;
    if (want !== now) {
      const html = document.documentElement;
      html.classList.add('ymp-flip');   // без плавного перехода: иначе надписи и значки задерживаются в цветах прошлой темы
      for (const c of ['g-root_theme_', 'console-theme--']) b.classList.replace(c + now, c + want);
      void b.offsetHeight;
      html.classList.remove('ymp-flip');
    }
    if (want !== own) b.dataset.ympTheme = want; else delete b.dataset.ympTheme;
  }
  function place(parent, sel, sig, make, insert) {
    const old = parent.querySelector(':scope > ' + sel);
    if (old && old.dataset.sig === sig) return old;
    const node = make(); node.dataset.sig = sig;
    if (old) old.replaceWith(node); else insert(node);
    return node;
  }
  const failed = (e) => h('div', { class: 'ymp ymp-dash ymp-wait' }, h('div', {}, h('p', {}, T('Консоль не отдала данные для графиков.')), h('span', { class: 'ymp-acts' },
    e ? btn({ class: 'ymp-link', onclick: () => load(req) }, T('Повторить')) : null, btn({ class: 'ymp-link', onclick: () => set({ on: false }) }, T('Открыть вид Яндекса')))));
  let shown = '', stamp = 0, since = 0;          // stamp растёт при каждом явном изменении состояния
  const render = () => { stamp++; safeSync(); };
  const safeSync = () => { GUARD.zone('sync', sync); GUARD.watch(); share(); };

  // окошко у значка расширения (panel.js) показывает и меняет эти же настройки, передаёт их bridge.js
  let told = '';
  function share(force) {
    const c = document.body?.classList, x = JSON.stringify({ on: st.on, money: st.money !== false, bell: st.bell !== false, theme: st.theme || (!c?.contains('g-root') ? null : c.contains('g-root_theme_dark') ? 'dark' : 'light'), lang: T.en ? 'en' : 'ru' });
    if (x !== told || force) dispatchEvent(new CustomEvent('ymp-state', { detail: told = x }));
  }
  addEventListener('ymp-ask', () => share(true));
  addEventListener('ymp-set', (e) => {
    let x = {};
    try { x = JSON.parse(e.detail) || {}; } catch { return; }
    const patch = Object.fromEntries(['on', 'money', 'bell'].filter((k) => typeof x[k] === 'boolean').map((k) => [k, x[k]]));
    if (['auto', 'light', 'dark'].includes(x.theme)) patch.theme = x.theme;
    if (Object.keys(patch).length) set(patch);
  });

  // окошко под кнопкой: одно на всех, у каждого списка своё содержимое
  function pop(id, label, sig, side, make) {
    let n = document.getElementById(id);
    if (!n) {
      n = h('div', { class: 'ymp ymp-pop ymp-menu', id, popover: 'auto', role: 'dialog', 'aria-label': label });
      const hide = () => n.hidePopover();
      n.addEventListener('beforetoggle', (e) => {
        const r = [...document.querySelectorAll(`[popovertarget="${id}"]`)].find((b) => b.getClientRects().length)?.getBoundingClientRect(), wide = document.body.getBoundingClientRect().right;
        if (r) { n.style.top = r.bottom + 6 + 'px'; n.style[side] = `max(8px, min(${side === 'left' ? r.left : wide - r.right}px, 100vw - var(--ymp-w, 0px) - 8px))`; n.style.setProperty('--ymp-top', r.bottom + 14 + 'px'); }
        if (e.newState === 'open') addEventListener('scroll', hide, { once: true, passive: true }); else removeEventListener('scroll', hide);
      });
      document.body.append(n);
    }
    if (n.dataset.sig !== sig) { const at = n.querySelector('.ymp-colset, .ymp-feed')?.scrollTop; n.dataset.sig = sig; n.replaceChildren(...make(n)); if (at) n.querySelector('.ymp-colset, .ymp-feed').scrollTop = at; }
    return n;
  }
  const kit = { st, set, h, s, btn, seg, place, pop, store, again: () => safeSync() };
  const earnings = () => document.querySelectorAll('.ymp-earn').forEach((n) => HOME?.earn(n, gameId(), kit, !!n.closest('.ymp-dash')));
  // «Метрики» в меню: с другой страницы открывают обзор вместе со списком разделов, внутри метрик сворачивают и разворачивают список
  function fold() {
    const away = !onMetrics();
    st.tree = away || !st.tree; save(); side();
    if (away) go('overview');
  }
  const news = () => { const n = st.on && gameId() ? TABLE?.reviews(gameId()) : 0; return n ? { reviews: { text: TABLE.plus(n), title: TABLE.newRev(n) } } : null; };
  // меню обновляем отдельно: раскрытие списка не трогает саму страницу
  const side = () => GUARD.zone('menu', (on) => NAV?.sync(on && st.on, schedule, { open: st.tree, now: OWN_TABS.includes(activeTab()) ? st.view : 'purchases', items: TREE, news: news(), toggle: fold, go: (id) => (id === 'purchases' ? goTab(id) : go(id)) }));
  // Плашка родных переключателей: одна на всех, переезжает к выбранному. Появляясь заново, сразу встаёт на место.
  const pills = new WeakMap();
  function pill(g) {
    const on = g.querySelector('input:checked')?.closest('.g-segmented-radio-group__option'), w = on && !g.closest('[data-ymp-mix]') ? on.offsetWidth : 0;
    let p = pills.get(g);
    if (!p) { pills.set(g, p = { at: 0, x: null, w: null, on: null }); new ResizeObserver(() => { p.at = performance.now(); if (g.isConnected) pill(g); }).observe(g); }
    const show = w > 0, x = show ? on.offsetLeft + 2 : p.x, wide = show ? w - 4 : p.w;
    if (p.on === show && p.x === x && p.w === wide) return;
    if (show && !p.on) p.at = performance.now();
    const jump = show && performance.now() - p.at < 60;
    Object.assign(p, { x, w: wide, on: show });
    g.toggleAttribute('data-ymp-jump', jump);
    if (show) { g.style.setProperty('--ymp-x', x + 'px'); g.style.setProperty('--ymp-w', wide + 'px'); }
    if (jump) { getComputedStyle(g, '::before').transform; g.removeAttribute('data-ymp-jump'); }
    g.dataset.ympPill = show ? '1' : '0';
  }
  const slide = () => { if (st.on) document.querySelectorAll('main .g-segmented-radio-group').forEach(pill); };
  document.addEventListener('change', (e) => { const g = st.on && e.target.closest?.('main .g-segmented-radio-group'); if (g) pill(g); }, true);

  function sync() {
    const { zone, ok } = GUARD;
    zone('метки', GUARD.adapt);
    zone('тема', theme);
    shell();
    const active = document.activeElement?.closest?.('.ymp') ? document.activeElement.dataset.k : null;
    side();
    zone('panel', syncPanel);
    zone('списки', () => HOME?.sync(kit));
    zone('переключатели', slide);
    zone('panel', (on) => NAV?.shares(on && st.on && !!gameId()));
    if (st.on) zone('рейтинг', () => NAV?.ratings());
    zone('menu', (on) => NAV?.links(on && st.on, gameId()));
    zone('dash', (on) => metrics(on && st.on, active));
    zone('периоды', periodMenu);
    // столбцам не хватило мест: рисуем обычной таблицей сразу, не дожидаясь проверки
    if (ok('table') && GUARD.uneven()) document.documentElement.classList.remove('ymp-tbl');
  }
  function metrics(on, active) {
    const html = document.documentElement, list = document.querySelector('.metrics > .g-tab-list'), tab = activeTab();
    // разделы консоль тоже прячет, а не удаляет: на других страницах «Метрики» остаются в документе
    const page = list?.parentElement.getClientRects().length ? list.parentElement : null;
    // консоль не удаляет закрытые вкладки, а прячет: живая та, где есть кнопка периода
    const dateBtn = document.querySelector('[data-qa="metrics-date-range"]'), root = dateBtn?.closest('[data-qa="game-metrics"]');
    const game = gameId();
    const live = !!(page && root && on && OWN_TABS.includes(tab));
    if (jump && Date.now() - jump.at > 1e4) jump = null;
    if (jump && page && tab) {
      const want = jump.tab || (OWN_TABS.includes(tab) ? tab : 'game');
      if (tab !== want && !jump.sent) { jump.sent = true; nativeTab(want)?.click(); }
      if (jump.tab || !jump.part) jump = null;
    }
    if (live) follow(dateBtn.parentElement, dateBtn.textContent.trim(), tab);
    const e = req && req.game === game ? cache.get(keyOf(req)) : null;
    html.classList.toggle('ymp-on', !!page && on);
    html.classList.toggle('ymp-live', live);
    html.classList.toggle('ymp-custom', live && !!custom);
    if (page) place(page, '.ymp-head', [on, st.view, tab, list.querySelectorAll('.g-tab').length].join('|'), () => buildHead(tab, on), (n) => list.before(n));
    // доход скрыт, а вкладка целиком из сумм самой консоли: закрываем её всю
    const closed = !!page && st.hide && (SALES.includes(tab) || (!on && tab === 'adv'));
    html.classList.toggle('ymp-closed', closed);
    if (closed) place(page, '.ymp-sales', 'x', () => h('div', { class: 'ymp ymp-card ymp-wait ymp-sales' }, h('span', {}, T('Доход скрыт. '), btn({ class: 'ymp-link', 'data-k': 'open', onclick: () => set({ hide: false }) }, T('Показать')))), (n) => list.after(n));
    else document.querySelector('.ymp-sales')?.remove();
    document.querySelectorAll('.ymp-dash,.ymp-periods,.ymp-tools').forEach((n) => { if (!live || !root.contains(n)) n.remove(); });
    if (!live) { since = 0; syncZoom(null); return refocus(active); }

    since ||= Date.now();
    const late = !e && Date.now() - since > 15000;
    if (!e && !late) setTimeout(schedule, 15500);
    const row = dateBtn.parentElement, state = [e?.at, e?.state].join('|');
    row.parentElement.classList.add('ymp-bar-wrap');
    place(row, '.ymp-periods', st.period + '|' + JSON.stringify(custom), buildPeriods, (n) => row.append(n));
    place(row, '.ymp-tools', stamp + '|' + state, () => buildTools(e?.M), (n) => row.append(n));
    const old = root.querySelector(':scope > .ymp-dash');
    const dash = place(root, '.ymp-dash', [stamp, state, late].join('|'), () => (e?.state === 'error' || late ? failed(e)
      : (st.view === 'overview' ? buildOverview : (M, w) => buildSection(M, st.view, w))(e?.M || new Map(), !e || (e.state === 'loading' && !e.keep))), (n) => root.append(n));
    dash.classList.toggle('ymp-busy', e?.state === 'loading' && e.keep && !e.quiet);
    earnings();
    if (dash !== old) {
      if (shown && shown !== st.view) dash.classList.add('ymp-in');   // другой раздел проявляется плавно, обновление чисел без мигания
      shown = st.view;
      ro.disconnect(); sizes = new WeakMap(); peers = [];
      const dlg = syncZoom(e?.M);
      if (e?.M) for (const p of [...dash.querySelectorAll('.ymp-plot'), ...(dlg?.querySelectorAll('.ymp-plot') || [])]) { drawChart(p, e.M); sizes.set(p, sizeOf(p)); ro.observe(p); }
    }
    const spot = jump?.part && e?.M && document.getElementById('ymp-' + jump.part);
    if (spot) { jump = null; spot.scrollIntoView({ block: 'start' }); }
    refocus(active);
  }
  function refocus(key) {
    if (!key || document.activeElement?.closest?.('.ymp')) return;
    (document.querySelector(`dialog.ymp [data-k="${CSS.escape(key)}"]`) || document.querySelector(`.ymp [data-k="${CSS.escape(key)}"]`))?.focus({ preventScroll: true });
  }

  let timer = 0, sizes = new WeakMap();
  const schedule = () => { if (!timer) timer = setTimeout(() => { timer = 0; safeSync(); }, 60); };
  const sizeOf = (p) => p.clientWidth + 'x' + p.clientHeight;
  const ro = new ResizeObserver((list) => {
    const M = req && cache.get(keyOf(req))?.M;
    if (M) for (const { target: p } of list) if (sizes.get(p) !== sizeOf(p)) { sizes.set(p, sizeOf(p)); drawChart(p, M); }
  });
  // рамка фокуса нужна только тем, кто ходит по странице с клавиатуры
  const byMouse = (on) => document.documentElement.classList.toggle('ymp-mouse', on);
  addEventListener('pointerdown', () => byMouse(true), true);
  addEventListener('keydown', (e) => { if (/^(Tab|Arrow|Home|End|Page)/.test(e.key)) byMouse(false); }, true);
  // навели на «Метрики» в меню: пока открывается страница, первые графики уже в пути
  addEventListener('pointerover', (e) => { if (e.target.closest?.('.ymp-nav [data-k="nmetrics"]')) early(); }, true);
  addEventListener('hashchange', () => schedule());
  const ours = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest?.('.ymp');
  GUARD.start(() => GUARD.zone('sync', sync));
  addEventListener('resize', () => GUARD.watch(700));
  const start = () => {
    new MutationObserver((ms) => { if (ms.some((x) => !ours(x.target))) schedule(); }).observe(document, { childList: true, subtree: true });
    new MutationObserver((ms) => { if (ms.some((x) => !ours(x.target))) schedule(); }).observe(document.body, { attributes: true, attributeFilter: ['aria-current', 'aria-selected'], subtree: true });
    new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    schedule();
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
