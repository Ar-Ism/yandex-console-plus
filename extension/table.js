// Список игр как таблица: какие столбцы видны, сортировка по любому из них, фильтр по тестам и акциям.
// Тесты, акции и даты лежат в разделах каждой игры: читаем их там же, храним в браузере и изредка обновляем.
(function () {
  'use strict';
  if (window.__ympOn) return;
  const T = window.__ympT, NAV = window.__ympNav, C = window.__ympCore, nativeFetch = window.fetch;
  const HOUR = 36e5, STORE = 'ymp-games-1';
  let kit = null, h, btn, ctx = {}, any = false, stuck = false, blocked = false;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOVE = { duration: 220, easing: 'cubic-bezier(.2, 0, 0, 1)' };

  // ---------- что и откуда берём ----------
  const DRAFT = /чернов|draft/i, LIVE = ['active', 'published', 'scheduled', 'checking'];
  const list = (x) => { if (!Array.isArray(x)) throw new Error('незнакомый ответ'); return x; };
  // Как дела у теста или акции: bad не приняли, wait ждёт проверки, soon ещё не началось, run идёт. Слова точнее цвета: у «Ожидает запуска» и «Ожидает проверки» он один.
  const MOODS = ['bad', 'wait', 'run', 'soon'];
  const moodOf = (text, tone) => (/отклон|отказ|не\s?принят|не прош|reject|declin/i.test(text) ? 'bad' : /заплан|ожида\S* (запуск|начал|старт)|schedul/i.test(text) ? 'soon' : /провер|модерац|ожида|рассм|review|moderat|check|pending|wait/i.test(text) ? 'wait' : tone === 'danger' ? 'bad' : tone === 'warning' ? 'wait' : 'run');
  // Цвет как у самой консоли, она присылает его вместе со статусом: идущий тест синий, законченный зелёный, у акций идущая зелёная, запланированная синяя.
  // Не прислала или это запись прошлой версии: узнаём по словам.
  const HUES = { danger: 'bad', warning: 'wait', info: 'info', success: 'good' }, PROMO = { active: 'success', published: 'success', scheduled: 'info', checking: 'warning', rejected: 'danger' };
  const hueOf = (k, text, mood, tone) => (mood === 'bad' ? 'bad' : HUES[tone] || (/больше не|останов|no longer|stopp/i.test(text) ? 'soon' : /заверш[её]н|законч|finish|ended|complet/i.test(text) ? (k === 'promo' ? 'soon' : 'good') : mood === 'run' ? (k === 'promo' ? 'good' : 'info') : k === 'promo' && mood === 'soon' ? 'info' : mood));
  // Отказ показываем, только если тест на наших глазах был живым: старые отказы из истории не всплывают.
  // Открыли раздел с этим тестом: ответ читается без прошлого (old), и отметка об отказе уходит.
  const lost = (all, old) => all.filter((x) => x.mood === 'bad' && old?.some((o) => o[4] === x.id));
  const when = (word, v) => { const d = iso(v); return d ? word + ' ' + day(d) : ''; };
  // У идущего теста креативов в stopped уже стоит дата, когда он закончится: закончился он, только если день прошёл или так сказано в статусе.
  const DONE = /заверш[её]н|законч|останов|отмен|принят|finish|ended|complet|stopp|cancel|accept/i;
  const over = (e) => !!e.stopped && (DONE.test(e.status) || !(iso(e.stopped) >= iso(Date.now())));
  const KINDS = {
    media: {
      name: T('Креативы'), one: T('A/B-тест креативов'), hash: 'abt', api: 'ab-media', ask: { page: 1, copyEnglish: true },
      icon: 'M3.5 3h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM2.5 11l3-3 2.3 2.3 1.9-1.9 3.8 3.8M10.6 6h.01',
      all: (j) => list(j.experiments).map((e) => ({ e, id: String(e.id), title: '', text: e.status || '', mood: moodOf(e.status || '', e.statusTone), tone: e.statusTone })),
      read(j, old) {
        const open = new Set((j.audiences || []).map((a) => String(a.experimentId))), all = this.all(j);
        const live = all.filter(({ e, id }) => !over(e) && (e.started || open.has(id)) && !DRAFT.test(e.status));
        return [...new Set([...live, ...lost(all, old)])].map((x) => ['', x.text, x.mood === 'wait' ? when(T('подан'), x.e.created) : x.mood === 'bad' ? '' : when(T('с'), x.e.started), x.mood !== 'bad' && x.e.stopped ? Date.parse(iso(x.e.stopped)) / 1000 + 86399 : 0, x.id, x.mood, hueOf('media', x.text, x.mood, x.tone)]);
      }
    },
    build: {
      name: T('Сборки'), one: T('A/B-тест сборки'), hash: 'build-exp', api: 'ab-build', ask: { presentation: 'admin-actions', page: 1 },
      icon: 'M8 1.8 13.5 4.9v6.2L8 14.2 2.5 11.1V4.9ZM2.5 4.9 8 8l5.5-3.1M8 8v6.2',
      all: (j) => list(j.experiments).map((e) => ({ e, id: String(e.id), title: e.title || '', text: e.status || '', mood: moodOf(e.status || '', e.tone), tone: e.tone })),
      read(j, old) {
        const all = this.all(j), id = j.activeId ? String(j.activeId) : '', on = id ? all.find((x) => x.id === id) || { e: {}, id, title: '', text: '', mood: 'run' } : null;
        return [...new Set([...(on && !DRAFT.test(on.text) ? [on] : []), ...lost(all, old)])].map((x) => [x.title, x.text, x.mood === 'wait' ? when(T('подан'), x.e.created) : '', 0, x.id, x.mood, hueOf('build', x.text, x.mood, x.tone)]);
      }
    },
    promo: {
      name: T('Акции'), one: T('Акция'), hash: 'promos', api: 'game-promos', ask: { pageSize: 50 },
      icon: 'M8.4 2.5h4.1a1 1 0 0 1 1 1v4.1L7.7 13.4a1 1 0 0 1-1.4 0L2.6 9.7a1 1 0 0 1 0-1.4ZM10.8 5.2h.01',
      all: (j) => list(j.rows).map((e) => ({ e, id: String(e.id), title: e.title || '', text: e.statusLabel || '', mood: { rejected: 'bad', checking: 'wait' }[e.status] || (e.status === 'scheduled' || e.startTime > now() ? 'soon' : 'run'), tone: PROMO[e.status] })),
      read(j, old) {
        const all = this.all(j);
        return [...new Set([...all.filter((x) => LIVE.includes(x.e.status)), ...lost(all, old)])].map((x) => [x.title, x.text, x.mood === 'soon' && x.e.startTime ? T('с ') + day(new Date(x.e.startTime * 1000).toISOString()) : '', x.mood === 'bad' ? 0 : x.e.endTime || 0, x.id, x.mood, hueOf('promo', x.text, x.mood, x.tone)]);
      }
    },
    dates: {
      read(j) {
        const all = Array.isArray(j.summary) ? j.summary : [], of = (re) => iso(all.find((x) => re.test(x.id + ' ' + x.label))?.value);
        return [of(/перв|first/i), of(/измен|обнов|last|chang|updat|modif/i)];
      }
    },
    // Какие отзывы уже были, помним сами: последние двадцать на тот момент, когда раздел открывали в прошлый раз.
    // При первом знакомстве новых нет. Более старый отзыв, всплывший после удаления другого, новым не считаем.
    rev: {
      hash: 'reviews', api: 'game-reviews', ask: { sort: 'by_time', limit: 20 },
      read(j, old) {
        const all = list(j.reviews).map((r) => [String(r.id), +new Date(r.time ?? 0) || 0, r]), ids = all.map((x) => x[0]), floor = ids.length < 20 ? 0 : Math.min(...all.map((x) => x[1]));
        const total = j.reviewCount ?? j.listControls?.matchedCount ?? null;
        if (!old?.ids) return { ids, floor, n: 0, total };
        // сами новые отзывы храним для общего списка, last станет отметкой «прочитано»
        const got = all.filter(([id, t]) => !old.ids.includes(id) && t >= old.floor);
        return { ids: old.ids, floor: old.floor, n: got.length, total, ...(got.length ? { last: { ids, floor }, fresh: got.map(([, t, r]) => [t, r.rating?.value ?? null, String(r.text || '').slice(0, 400)]) } : {}) };
      }
    },
    // Метрики: в среднем за последние семь посчитанных дней и за семь до них. Консоль отстаёт на несколько дней, поэтому просим с запасом.
    met: {
      api: 'game-metrics/charts', get ask() { const to = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date()); return { tab: 'game', dateFrom: C.addDays(to, -26), dateTo: to, device: '__total__', country: '__total__', chartIds: 'players,play_time_for_player,retention_d1' }; },
      read(j) {
        const line = (chart, id) => new Map((list(j.charts).find((c) => c.id === chart)?.series?.find((s) => s.id === id)?.points || []).filter((p) => p.y !== null && !p.partial).map((p) => [String(p.x).slice(0, 10), p.y]));
        const all = line('players', 'total'), fresh = line('players', 'new');
        const mean = (map, by) => {
          const end = [...map.keys()].sort().pop();
          if (!end) return null;
          const week = (from) => { let sum = 0, w = 0; for (let i = 0; i < 7; i++) { const d = C.addDays(end, -from - i), k = by ? by.get(d) || 0 : 1; if (map.has(d)) { sum += map.get(d) * k; w += k; } } return w ? sum / w : null; };
          return [week(0), week(7)];
        };
        return { all: mean(all), fresh: mean(fresh), time: mean(line('play_time_for_player', 'total'), all), d1: mean(line('retention_d1', 'retention'), fresh) };
      }
    }
  };
  const RUN = ['media', 'build', 'promo'];
  function iso(v) {
    const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(v || ''), t = m ? 0 : +new Date(v ?? NaN);
    return m ? [m[3], m[2].padStart(2, 0), m[1].padStart(2, 0)].join('-') : t ? new Intl.DateTimeFormat('sv-SE').format(t) : '';
  }

  // ---------- запросы и память ----------
  let sess = null;
  let own = blank();                // что знаем об играх этой организации
  const GONE = /удал[её]н|deleted|removed/i;
  const rows = new Map();           // игра -> её строка из ответа консоли
  const totals = new Map();         // поиск и статус -> сколько там игр
  const lists = new Map();          // поиск и статус -> все игры в порядке Яндекса
  const pages = new Map();          // какие игры на странице -> каким запросом они получены
  // фильтр, живёт до перезагрузки: отмеченные тесты и акции (пусто: неважно) и отмеченные статусы, когда их несколько
  let must = new Set(), mix = null, stat = { all: [], away: null }, cats = null;
  function blank(org) { return { org, by: {}, busy: false, halt: 0, bad: 0 }; }
  const disk = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify({ ...disk(), [own.org]: own.by })); } catch { /* нет места */ } };
  function seen({ q, headers }) {
    const org = q.get('organization');
    if (own.org !== org) { own = blank(org); own.by = disk()[org] || {}; news = recall(org); rows.clear(); lists.clear(); totals.clear(); asks.clear(); told = {}; counted = 0; pages.clear(); must = new Set(); mix = cats = aimed = null; }
    sess = { q, headers };
  }
  async function get(path, extra, more) {
    const s = sess, u = new URL('/console/api/' + path, location.origin);
    for (const [k, v] of Object.entries(extra || {})) if (v !== null && v !== undefined && v !== '') u.searchParams.set(k, v);
    for (const k of ['lang', 'context', 'organization', 'iam']) if (s.q.get(k)) u.searchParams.set(k, s.q.get(k));
    const res = await nativeFetch.call(window, u.href, { headers: { ...s.headers, ...more }, credentials: 'same-origin' });
    if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
    return res.json();
  }
  const FORM = 2;                   // как разобраны тесты и акции: записанное по-старому сразу перечитываем
  const note = (o, id, k, items) => { (o.by[id] ||= {})[k] = [Date.now(), items, FORM]; };

  // ---------- что изменилось с прошлого раза ----------
  // Сравниваем свежие ответы с тем, что запомнили раньше: рейтинг, статус, тесты и акции. Записи живут две недели.
  const NEWS = 'ymp-news-1', RATE = [['ruCis', T('Рейтинг в РФ и СНГ')], ['world', T('Рейтинг в мире')]];
  let news = recall(''), saving = 0;
  function recall(org) {
    let n = {};
    try { n = JSON.parse(localStorage.getItem(NEWS))?.[org] || {}; } catch { /* пусто */ }
    return { org, read: n.read || 0, base: n.base || {}, log: (Array.isArray(n.log) ? n.log : []).map((x) => ({ ...x, r: x.r ?? (x.at <= (n.read || 0) ? 1 : 0) })).filter((x) => !x.r || Date.now() - x.at < 336 * HOUR) };
  }
  function save() {
    saving ||= setTimeout(() => {
      saving = 0;
      try { const { org, read, base, log } = news; localStorage.setItem(NEWS, JSON.stringify({ ...JSON.parse(localStorage.getItem(NEWS) || '{}'), [org]: { read, base, log } })); } catch { /* нет места */ }
    }, 300);
  }
  const say = (id, hash, text, tone, read, hue) => { news.log = [{ at: Date.now(), id, hash, text, tone, r: read || kit?.st.bell === false ? 1 : 0, ...(hue ? { hue } : {}) }, ...news.log].slice(0, 150); save(); };
  function meet(r) {
    const id = String(r.id), had = news.base[id], s = (r.statuses || []).map((x) => x.label).join(', ');
    rows.set(id, r);
    const rate = RATE.map(([k]) => { const v = parseFloat(String(r.ratings?.find((x) => x.id === k)?.value ?? '').replace(',', '.')); return Number.isNaN(v) ? null : v; });
    if (!had) { news.base[id] = { s, rate, t: r.title }; save(); return; }
    if (had.t !== r.title) { had.t = r.title; save(); }      // название нужно ленте и там, где списка игр нет
    if (had.s !== s) { if (s) say(id, 'panel', T('Статус: ') + s); had.s = s; save(); }
    // рейтинг каждый день ходит на единицу туда-сюда, сообщаем со сдвига в три
    RATE.forEach(([, name], i) => {
      const a = had.rate[i], b = rate[i];
      if (b === null || (a !== null && Math.abs(b - a) < 3)) return;
      if (a !== null) say(id, 'panel', T`${name}: был ${a}, стал ${b}`, Math.sign(b - a));
      had.rate[i] = b; save();
    });
  }
  // here: раздел открыт у пользователя. Свою же отправку на проверку он там и так видит, она новостью не считается.
  function compare(id, k, old, fresh, j, here) {
    if (!RUN.includes(k) || !old) return;
    // записи до версии 4.20 были без номера, их узнаём по названию
    const name = (x) => KINDS[k].one + (x[0] ? ` «${x[0]}»` : ''), twin = (all, x) => all.find((y) => (x[4] && y[4] ? y[4] === x[4] : y[0] === x[0]));
    const tell1 = (x, text, mood, tone) => say(id, KINDS[k].hash, name(x) + ': ' + text.toLowerCase().replace(/^тест /, ''), mood === 'bad' ? -1 : mood === 'run' ? 1 : 0, here && mood === 'wait', hueOf(k, text, mood, tone));
    for (const x of fresh) { const was = twin(old, x); if (!was || was[1] !== x[1]) tell1(x, x[1] || T('идёт'), x[5], { bad: 'danger', wait: 'warning', info: 'info', good: 'success' }[x[6]]); }
    for (const x of old) if (!twin(fresh, x) && x[5] !== 'bad') { const end = x[4] && KINDS[k].all(j).find((y) => y.id === x[4]); tell1(x, end && end.text && end.text !== x[1] ? end.text : T('больше не идёт'), end?.mood === 'bad' ? 'bad' : '', end?.text !== x[1] ? end?.tone : ''); }
  }
  let timer = 0;
  const again = () => { timer ||= setTimeout(() => { timer = 0; kit?.again(); }, 150); };
  // Список открыт долго: время от времени смотрим, не пора ли что-то сверить, и сразу, когда к вкладке вернулись.
  const wake = () => { if (!document.hidden && document.querySelector('main .games-page')) again(); };
  setInterval(() => { if (kit?.st.bell !== false) wake(); }, HOUR / 12); document.addEventListener('visibilitychange', wake);
  // Игры на экране первыми. Что ждёт проверки, сверяем раз в четверть часа, где что-то идёт, раз в час, остальные тесты и акции раз в три часа, даты два раза в день.
  function pull(ids) {
    const o = own, now = Date.now(), todo = [], need = [...(shown('upd') || shown('add') ? ['dates'] : []), ...RUN, ...(MET.some(shown) ? ['met'] : []), 'rev'];
    if (o.busy || now < o.halt || !ctx.idle) return;
    // у удалённой игры спрашивать нечего
    for (const id of ids) if (dead(id)) for (const [k, x] of [['dates', ['', '']], ['rev', { n: 0, total: null }], ['met', {}], ...RUN.map((r) => [r, []])]) (o.by[id] ||= {})[k] ||= [0, x];
    for (const id of ids) if (rows.get(id)?.canOpen !== false && !dead(id)) for (const k of need) { const x = o.by[id]?.[k]; if (!x || (k === 'rev' && (x[1].total === undefined || (x[1].n && !x[1].fresh))) || (k === 'media' && x[2] !== FORM) || (RUN.includes(k) && x[1].some((y) => !y[5])) || now - x[0] > (k === 'dates' ? 12 : RUN.includes(k) && x[1].some((y) => y[5] === 'wait') ? 0.25 : k === 'rev' || x[1].length ? 1 : 3) * HOUR) todo.push([id, k]); }
    if (!todo.length) return;
    const late = (k) => (k === 'rev' ? 2 : k === 'met' ? 1 : 0);
    todo.sort((a, b) => late(a[1]) - late(b[1]));      // метрики и отзывы последними, чтобы не задерживать тесты и даты
    o.busy = true;
    let done = 0;
    const work = async () => {
      for (let x; o === own && o.bad < 3 && document.querySelector('main .games-page') && (x = todo.shift());) {
        const [id, k] = x, K = KINDS[k];
        try {
          const j = await (K.api ? get(K.api, { game: id, ...K.ask }) : get(`games/${id}/published`, {}, { 'X-Console-Version-Layout': '1', 'X-Console-Archive-Actions': '1' })), old = o.by[id]?.[k]?.[1], fresh = K.read(j, old);
          if (o === own) compare(id, k, old, fresh, j);
          note(o, id, k, fresh);
        } catch (e) {
          if (e.status === 403 || e.status === 404) note(o, id, k, k === 'dates' ? ['', ''] : k === 'rev' ? { n: 0, total: null } : k === 'met' ? {} : []);
          else if (k === 'met') (o.by[id] ||= {}).met = [Date.now() - 2.7 * HOUR, o.by[id].met?.[1] || {}];      // метрики считаются долго: спросим через двадцать минут
          else o.bad++;
        }
        if (++done % 12 === 0 && o === own) keep();
        again();
      }
    };
    Promise.all([work(), work(), work()]).then(() => {
      if (o.bad >= 3) o.halt = Date.now() + HOUR / 6;      // консоль не отвечает: не настаиваем
      o.bad = 0; o.busy = false;
      if (o === own) { keep(); again(); }
    });
  }
  // Ответы, которые страница и так запрашивает в разделах игры, обновляют таблицу без лишних запросов
  function learn(name, q, j) {
    const id = name.match(/^games\/(\d+)\/published$/)?.[1], k = id ? 'dates' : RUN.find((x) => KINDS[x].api === name), game = id || q.get('game');
    if (!k || !game || q.get('organization') !== own.org) return;
    if (['experiment', 'history', 'audience', 'region', 'command', 'creating'].some((x) => q.get(x)) || +(q.get('page') || 1) > 1) return;
    if (j.pagination?.totalItems > j.rows?.length) { if (own.by[game]) delete own.by[game][k]; return; }
    try { const old = own.by[game]?.[k]?.[1], fresh = KINDS[k].read(j); compare(game, k, old, fresh, j, true); note(own, game, k, fresh); keep(); again(); } catch { /* незнакомый ответ */ }
  }
  // Новые отзывы одной игры для её меню. Открыли раздел: всё, что в нём есть, больше не новое.
  const tried = new Map();
  const askRev = (id, old) => { const o = own; tried.set(id, Date.now()); return get('game-reviews', { game: id, ...KINDS.rev.ask }).then((j) => { note(o, id, 'rev', KINDS.rev.read(j, old ? o.by[id]?.rev?.[1] : null)); if (o === own) { keep(); again(); } }).catch(() => {}); };
  const atReviews = () => /^#reviews\b/.test(location.hash);
  function reviews(id) {
    if (!sess || !id || atReviews()) return 0;
    const x = own.by[id]?.rev;
    if ((!x || Date.now() - x[0] > HOUR / 6) && !(Date.now() - tried.get(id) < HOUR / 6)) askRev(id, true);
    return x?.[1].n || 0;
  }
  let opened = '';
  function read(id) {
    const key = id + '|' + Math.floor(Date.now() / 6e4), x = own.by[id]?.rev;
    if (!id || opened === key) return;
    opened = key;
    if (x) x[1].n = 0;
    askRev(id, false);
  }
  const plus = (n) => '+' + (n >= 20 ? '20' : n);
  const newRev = (n) => (n >= 20 ? T('Новых отзывов 20 или больше') : T('Новых отзывов: ') + n);
  const listKey = (q) => [q.get('q') || '', q.get('filter') || ''].join('|');
  async function roster(q, total) {
    const key = listKey(q), had = lists.get(key);
    if (had && Date.now() - had.at < 6e4 && had.ids.length === total) return had.ids;
    const ids = [];
    for (let n = 0; n * 50 < total; n++) for (const r of list((await get('games', { pageNumber: n, pageSize: 50, q: q.get('q'), filter: q.get('filter') })).rows)) { meet(r); ids.push(String(r.id)); }
    const all = [...new Set(ids)];
    lists.set(key, { at: Date.now(), ids: all });
    return all;
  }
  // «Архив» консоль в «Все игры» не включает. Если он отмечен вместе с другими статусами, добавляем его игры в конец сами.
  const buried = () => !!(stat.away && mix?.includes(stat.away));
  async function grave(q = '') {
    const key = q + '|' + stat.away, had = lists.get(key), o = own;
    if (had && Date.now() - had.at < 6e4) return had.ids;
    const ids = new Set();
    for (let n = 0, total = 1; n * 50 < total; n++) { const j = await get('games', { pageNumber: n, pageSize: 50, q, filter: key.slice(q.length + 1) }); if (o !== own) return []; total = j.totalItems; for (const r of list(j.rows)) { meet(r); ids.add(String(r.id)); } }
    lists.set(key, { at: Date.now(), ids: [...ids] });
    return [...ids];
  }
  // все игры списка; undefined: ещё не загрузились
  function crew(q, f) {
    const ids = lists.get(q + '|' + f)?.ids;
    if (!ids || f || !buried()) return ids;
    const more = lists.get(q + '|' + stat.away)?.ids;
    return more && [...new Set([...ids, ...more])];
  }
  // Яндекс отдаёт список по страницам. Когда включены сортировка или фильтр, страница получает те же строки,
  // но выбранные из всего списка: переключатель страниц, меню и переходы остаются родными.
  async function page(p, q) {
    const res = await p;
    if (!res.ok) return res;
    try {
      const j = await res.clone().json(), plain = list(j.rows).map((r) => String(r.id)), key = listKey(q);
      if (q.get('organization') !== own.org) return res;
      j.rows.forEach(meet);
      const at = { q, key, no: j.pageNumber, size: j.pageSize, total: j.totalItems, paged: j.totalItems > plain.length };
      totals.set(key, at.total);
      const f = q.get('filter') === 'default' ? j.defaultFilter || '' : q.get('filter') || '';
      totals.set([q.get('q') || '', f].join('|'), at.total);
      // список стал другой длины: запомненные числа остальных статусов тоже могли устареть
      if (!q.get('q') && told[f] !== undefined && told[f] !== at.total) { told.at = counted = 0; if (cats && !mix) cats.at = 0; }
      if (!at.paged) lists.set(key, { at: Date.now(), ids: plain });
      if (mix && kit?.st.on && !stuck) await sorted();        // сначала узнаём, что показывать: лишние игры не мелькают
      const ask = q.get('q') || '';
      if (!q.get('filter') && buried() && kit?.st.on && !stuck) {
        const ids = await roster(q, j.totalItems), all = new Set([...ids, ...await grave(ask)]);
        if (all.size > ids.length) at.paged = true;
      }
      if (!at.paged || stuck || !arranged()) { pages.set(plain.join(), at); return res; }
      const base = await roster(q, j.totalItems), all = arrange(crew(ask, q.get('filter') || '') || base), part = all.slice(at.no * at.size, (at.no + 1) * at.size), headers = new Headers(res.headers);
      headers.delete('content-length'); headers.delete('content-encoding');
      pages.set(part.join(), { ...at, made: true });
      return new Response(JSON.stringify({ ...j, rows: part.map((id) => rows.get(id)), totalItems: all.length }), { status: res.status, headers });
    } catch { return res; }
  }
  // Список остаётся таким, каким его оставили: статус, поиск, страница, отмеченное в «Фильтре» и прокрутка.
  // Консоль держит это только в памяти и каждый раз начинает заново (её первый запрос помечен filter=default), поэтому
  // запоминаем сами и передаём ей сразу, пока первый ответ ещё в пути: лишнего списка на экране не видно.
  const VIEW = 'ymp-list-1', INIT = { f: 'default', q: '', no: 0, size: 10 };
  let seat = null, pos = { ...INIT }, scrolled = 0, aimY = null, kept = false, checking = false, wrote = '';
  const views0 = () => { try { return JSON.parse(localStorage.getItem(VIEW)) || {}; } catch { return {}; } };
  function hookOf() {      // состояние самой страницы «Игры»: { pageNumber, pageSize, filter, q }
    const main = document.querySelector('main'), key = main && Object.keys(main).find((k) => k.startsWith('__reactFiber$')), todo = key ? [main[key].child] : [];
    for (let n = 0; todo.length && n < 5000; n++) {
      const f = todo.pop();
      if (!f) continue;
      // каким по счёту оно лежит, Яндекс уже менял: смотрим первые несколько
      for (let x = typeof f.type === 'function' ? f.memoizedState : null, i = 0; x && i < 12; x = x.next, i++) {
        const s = x.queue?.dispatch && x.queue.lastRenderedState;
        if (s && typeof s === 'object' && 'pageNumber' in s && 'pageSize' in s && 'filter' in s) return x.queue;
      }
      todo.push(f.sibling, f.child);
    }
    return null;
  }
  function turnTo(v, any) {
    const s = hookOf();
    if (!s) return false;
    if (any || s.lastRenderedState.filter === 'default') s.dispatch({ pageNumber: v.no, pageSize: v.size, q: v.q || undefined, filter: v.f || undefined });
    return true;
  }
  function enter() {
    const v = kit?.st.on && !stuck && views0()[own.org];
    kept = !!v; pos = { ...INIT };
    if (!v) return false;
    pos = { f: v.f, q: v.q, no: v.no, size: v.size };
    stat = v.stat; mix = v.mix; must = new Set(v.must.filter((k) => SHOW[k])); usual = v.usual; scrolled = v.y; aimY = v.y || null; told = v.told || {};
    if (v.f === 'default') return true;
    checking = true;
    let n = 0;
    const go = () => { if (turnTo(pos)) return; if (n++ < 40) setTimeout(go, 50); else { pos = { ...INIT }; mix = null; must.clear(); again(); } };
    queueMicrotask(go);
    return true;
  }
  // Страница открылась: оформляем первые строки до того, как их нарисует браузер
  function greet() {
    const eye = new MutationObserver(() => { if (document.querySelector('main .games-page tbody .game-open')) { eye.disconnect(); if (kit.st.on) kit.again(); } });
    eye.observe(document, { childList: true, subtree: true });
    setTimeout(() => eye.disconnect(), 15e3);
  }
  // уже открытый раньше список консоль берёт из своей памяти без запроса, поэтому спрашиваем саму страницу
  function where() {
    if (seat?.bar !== aimed || !seat.hook) seat = { bar: aimed, hook: hookOf() };
    const s = seat.hook?.lastRenderedState;
    // сортировка Яндекса, оставшаяся с его вида: управляем порядком сами, поэтому снимаем её
    if (s?.sort && !blocked && kit.st.on) seat.hook.dispatch({ ...s, sort: undefined, pageNumber: 0 });
    if (s && s.filter !== 'default') pos = { f: s.filter || '', q: s.q || '', no: s.pageNumber, size: s.pageSize };
  }
  function remember() {
    if (!aimed || blocked || !kit.st.on) return;
    where();
    const text = JSON.stringify({ ...pos, mix, must: [...must], stat, usual, y: Math.round(aimY ?? scrolled), told });
    if (text === wrote) return;
    wrote = text;
    try { localStorage.setItem(VIEW, JSON.stringify({ ...views0(), [own.org]: JSON.parse(text) })); } catch { /* нет места */ }
  }
  const onList = () => !!(kit?.st.on && aimed?.isConnected && /\/console\/(games\/?)?$/.test(location.pathname) && document.querySelector('main .games-page tbody .game-open'));
  let calmed = 0;
  const track = () => { if (aimY === null && onList() && !busy(boxOf())) { scrolled = scrollY; remember(); } };
  addEventListener('scroll', () => { clearTimeout(calmed); calmed = setTimeout(track, 150); }, { passive: true });
  addEventListener('click', track, true);
  addEventListener('pagehide', track);
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { aimY = null; }, { capture: true, passive: true });
  // Прокрутку возвращаем, когда нужные строки уже на экране; консоль, открывая страницу, может ещё раз уйти наверх
  function land(at) {
    if (aimY === null || !at || at.landed || at.no !== pos.no || at.key !== [pos.q, pos.f].join('|')) return;
    at.landed = true;
    const to = aimY, go = () => { if (aimY === to && onList() && Math.abs(scrollY - to) > 1) scrollTo({ top: to, behavior: 'instant' }); };
    go();
    for (const ms of [60, 200, 450]) setTimeout(go, ms);
    setTimeout(() => { if (aimY === to) { aimY = null; track(); } }, 700);
  }
  function wire(url, p, k) {
    kit ||= k;
    const name = url.pathname.split('/console/api/')[1] || '';
    if (name === 'games') {
      const q = url.searchParams, f = q.get('filter') || '';
      if (f === 'default') { greet(); if (enter() && pos.f !== 'default') return p; } else {
        pos = { f, q: q.get('q') || '', no: +q.get('pageNumber') || 0, size: +q.get('pageSize') || 10 };
        // запомненное консоль больше не принимает: забываем его и открываем обычный список
        if (checking) { checking = false; p.then((x) => { if (![400, 404, 422].includes(x.status)) return; try { localStorage.removeItem(VIEW); } catch { /* не вышло */ } pos = { ...INIT }; mix = null; must.clear(); turnTo(pos, true); }, () => {}); }
      }
      return page(p, q);
    }
    if (name === 'game-reviews' && atReviews()) read(url.searchParams.get('game'));
    if (/^(ab-media|ab-build|game-promos|games\/\d+\/published)$/.test(name)) p.then((x) => (x.ok ? x.clone().json() : null)).then((j) => { if (j) learn(name, url.searchParams, j); }).catch(() => {});
    return p;
  }
  // Просим консоль перечитать список: порядок для других страниц знает только её собственный запрос
  function refetch() {
    const node = document.querySelector('main .games-page'), key = node && Object.keys(node).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key && node[key]; f; f = f.return) {
      const c = f.memoizedProps?.client;
      if (typeof c?.refetchQueries !== 'function') continue;
      const predicate = (x) => Array.isArray(x.queryKey) && x.queryKey[x.queryKey.length - 1] === 'games' && !x.queryKey.includes('table-controls');
      hold();
      c.removeQueries({ predicate, type: 'inactive' }); c.refetchQueries({ predicate, type: 'active' });
      return true;
    }
    return false;
  }

  // ---------- столбцы, порядок и фильтр ----------
  const COLS = { inc: T('Доход'), week: T('Рост за неделю'), all: T('Игроки в день'), fresh: T('Новые в день'), time: T('Время в игре'), d1: 'Retention D1', per: T('Доход с 1000 игроков'), ruCisRating: T('Рейтинг'), worldRating: T('Рейтинг в мире'), upd: T('Обновлена'), add: T('Добавлена'), run: T('Тесты и акции'), rev: T('Отзывы'), status: T('Статус') };
  const MET = ['all', 'fresh', 'time', 'd1', 'per'], UNIT = { time: T('мин'), d1: '%', per: '₽' };
  const WIDE = { ...Object.fromEntries(MET.map((k) => [k, 'minmax(84px, .9fr)'])), inc: 'minmax(92px, 1fr)', week: 'minmax(80px, .9fr)', rev: 'minmax(84px, .8fr)', ruCisRating: 'minmax(74px, .95fr)', worldRating: 'minmax(74px, .95fr)', upd: 'minmax(100px, 1fr)', add: 'minmax(100px, 1fr)', run: 'minmax(88px, 1fr)', status: 'minmax(86px, .9fr)' };
  const HINT = { name: [T('От А до Я'), T('От Я до А')], week: [T('Сначала выросли'), T('Сначала упали')], upd: [T('Сначала новые'), T('Сначала старые')], add: [T('Сначала новые'), T('Сначала старые')], run: [T('Сначала с тестами'), T('Сначала без тестов')], rev: [T('Сначала с новыми'), T('Сначала без новых')], status: [T('По алфавиту'), T('В обратном порядке')] };
  const now = () => Date.now() / 1000;
  const items = (id, k) => (own.by[id]?.[k]?.[1] || []).filter((x) => !x[3] || x[3] > now());
  const kinds = (id) => RUN.filter((k) => items(id, k).length);
  const dead = (id) => (rows.get(id)?.statuses || []).some((x) => GONE.test(x.label));
  const known = (id) => rows.get(id)?.canOpen === false || RUN.every((k) => own.by[id]?.[k]);
  const SHOW = { media: T('A/B-тест креативов'), build: T('A/B-тест сборки'), promo: T('Акция') };
  // Консоль отдаёт список только по одному статусу. Когда отмечено несколько, берём «Все игры» и сверяем их со списками каждого статуса.
  // «Нужны исправления» консоль показывает только среди всех игр, своего списка у статуса нет: узнаём его по самим играм.
  const FIX = 'ymp-fix', needs = (id) => (rows.get(id)?.statuses || []).some((x) => x.tone === 'danger' || /исправл|отклон|отказ|reject|declin/i.test(x.label));
  const asks = new Map();       // поиск -> когда для него перечитан полный список, без отбора по статусу
  function everyone(q = '') {
    if (Date.now() - asks.get(q) < 6e5) return;
    asks.set(q, Date.now());
    const o = own, ids = new Set();
    (async () => {
      for (let n = 0, total = 1; n * 50 < total; n++) { const j = await get('games', { pageNumber: n, pageSize: 50, q }); if (o !== own) return; total = j.totalItems; for (const r of list(j.rows)) { meet(r); ids.add(String(r.id)); } }
      lists.set(q + '|', { at: Date.now(), ids: [...ids] }); again();
    })().catch(() => {});
  }
  // Сколько игр у каждого статуса и сколько видно при нынешнем выборе. Пока не загрузилось, числа нет.
  let told = {}, counted = 0;      // числа с прошлого раза: видны сразу, пока грузятся свежие
  function tally(cur) {
    const crowd = lists.get(pos.q + '|')?.ids, by = cats?.by, has = (v, id) => (v === FIX ? needs(id) : by.get(v)?.has(id));
    const of = {};
    for (const v of ['', ...stat.all]) { const n = totals.get(pos.q + '|' + v) ?? (!v ? crowd?.length : v === stat.away ? lists.get(pos.q + '|' + v)?.ids.length ?? (pos.q ? undefined : by?.get(v)?.size) : crowd && (v === FIX || by) ? crowd.filter((id) => has(v, id)).length : undefined) ?? (pos.q ? undefined : told[v]); if (n !== undefined) of[v] = n; }
    if (!pos.q) told = { ...told, ...of };
    if (cur && cur === stat.away && !mix) { const ids = lists.get(pos.q + '|' + cur)?.ids, n = ids?.length ?? totals.get(pos.q + '|' + cur) ?? null; return { of, now: ids ? ids.filter(fits).length : null, all: n }; }
    const full = crew(pos.q, '');
    if (!crowd || !full) return { of, now: null, all: null };
    const now = mix ? (by ? full.filter(fits) : null) : !cur || by ? crowd.filter((id) => (!cur || has(cur, id)) && fits(id)) : null;
    return { of, now: now && now.length, all: full.length };
  }
  function sorted() {
    if (cats && Date.now() - cats.at < 6e5) return cats.ready;
    const c = cats = { at: Date.now(), by: null };
    const whole = async (filter) => { const ids = new Set(); for (let n = 0, total = 1; n * 50 < total; n++) { const j = await get('games', { pageNumber: n, pageSize: 50, filter }); total = j.totalItems; for (const r of list(j.rows)) ids.add(String(r.id)); } return ids; };
    return c.ready = Promise.all(stat.all.filter((v) => v !== FIX).map(async (v) => [v, await whole(v)])).then((x) => { c.by = new Map(x); told.at = Date.now(); }, () => { if (cats === c) { cats = null; mix = null; } }).then(again);
  }
  // Снятая с публикации игра подчиняется только своей галочке, даже если у неё есть черновик
  function inMix(id) {
    if (!mix || !cats?.by || mix.length === stat.all.length) return true;
    if (cats.by.get(stat.away)?.has(id)) return mix.includes(stat.away);
    const at = stat.all.filter((v) => v !== stat.away && (v === FIX ? needs(id) : cats.by.get(v)?.has(id)));
    return at.length ? at.some((v) => mix.includes(v)) : stat.all.every((v) => mix.includes(v) !== (v === stat.away));
  }
  // [сейчас, неделей раньше]; undefined: ещё не загрузилось
  function measure(id, k) {
    const m = own.by[id]?.met?.[1];
    if (!m) return undefined;
    if (k !== 'per') return m[k] || null;
    const sum = ctx.weekSum?.(id), n = m.all?.[0];
    return n && sum !== null && sum !== undefined ? [(sum / (n * 7)) * 1000] : null;
  }
  const WHAT = { all: T('Игроков в день'), fresh: T('Новых игроков в день'), time: T('Среднее время в игре за день'), d1: T('Доля новых игроков, вернувшихся на следующий день'), per: T('Доход на 1000 игроков в день'), ruCisRating: RATE[0][1] };
  function metric(id, k) {
    const v = measure(id, k), hide = k === 'per' && kit.st.hide;
    if (!v || v[0] === null) return h('span', { class: 'ymp-mut', title: v === undefined ? T('Загружается') : T('Консоль не отдала данные') }, v === undefined ? '…' : '—');
    const say = (x) => C.fmt(['all', 'fresh'].includes(k) && x >= 10 ? Math.round(x) : x, UNIT[k] || ''), r = v[1] ? v[0] / v[1] - 1 : null, p = r === null ? 0 : Math.round(Math.abs(r) * 100);
    return [h('span', { class: 'ymp-inc-v', title: T`${WHAT[k]}, в среднем за последние 7 дней` + (v[1] ? T`. Неделей раньше ${say(v[1])}` : '') }, hide ? '•••' : say(v[0])),
      r === null ? null : h('span', { class: 'ymp-d', 'data-tone': p ? Math.sign(r) : 0 }, r >= 9.995 ? '×' + Math.round(r + 1) : p ? (r > 0 ? '+' : '−') + p + '%' : '0%')];
  }
  const picked = () => !!(mix || must.size), fits = (id) => (!must.size || kinds(id).some((k) => must.has(k))) && inMix(id);
  // «Тесты и акции» показываем сами, только когда где-то что-то идёт
  // Новые столбцы сами появляются только на широком экране, остальные включают в «Столбцах»
  const MONEY = ['inc', 'week', 'per'], roomy = matchMedia('(min-width: 1240px)');
  const vast = matchMedia('(min-width: 1400px)');
  for (const m of [roomy, vast]) m.addEventListener('change', () => kit?.again());
  const AUTO = { rev: roomy, week: roomy, all: vast, time: vast };
  const see = (cols, id) => (MONEY.includes(id) && !ctx.sum ? false : cols?.[id] ?? (id === 'run' ? any : AUTO[id] ? AUTO[id].matches : id !== 'add' && !MET.includes(id)));
  const shown = (id) => see(kit?.st.cols, id);
  const up = (by) => (by === 'name' || by === 'status' ? 1 : -1);      // куда сортирует первое нажатие
  const order = () => { const s = blocked ? null : kit?.st.sort; return s && (s.by === 'name' || shown(s.by)) ? s : null; };
  const arranged = () => !!(kit?.st.on && (picked() || order()));
  function value(id, by) {
    const r = rows.get(id);
    if (by === 'name') return r?.title || null;
    if (by === 'inc') return ctx.sum && !ctx.sum.wait ? ctx.sum.games.get(id) || 0 : null;
    if (by === 'week') return ctx.grow?.(id) ?? null;
    if (by === 'rev') { const x = own.by[id]?.rev?.[1]; return x ? x.n * 1e8 + (x.total || 0) : null; }
    if (MET.includes(by)) return measure(id, by)?.[0] ?? null;
    if (by === 'upd' || by === 'add') return own.by[id]?.dates?.[1][by === 'add' ? 0 : 1] || null;
    if (by === 'run') return kinds(id).reduce((a, k) => a + 8 + (4 >> RUN.indexOf(k)), 0);   // сначала где идёт больше, одинаковые рядом
    if (by === 'status') return (r?.statuses || []).map((s) => s.label).join(' ') || null;
    const n = parseFloat(String(r?.ratings?.find((x) => x.id + 'Rating' === by)?.value ?? '').replace(',', '.'));
    return Number.isNaN(n) ? null : n;
  }
  function arrange(ids) {
    const s = order(), out = picked() ? ids.filter(fits) : [...ids];
    if (!s) return out;
    const v = new Map(out.map((id) => [id, value(id, s.by)]));
    return out.sort((a, b) => {          // игры без значения всегда в конце
      const x = v.get(a), y = v.get(b);
      return x === y ? 0 : x === null ? 1 : y === null ? -1 : s.dir * (typeof x === 'string' ? x.localeCompare(y, 'ru', { numeric: true }) : x - y);
    });
  }

  // ---------- таблица ----------
  const ARROW = 'M8 3v10M4.5 9.5 8 13l3.5-3.5', SLIDERS = 'M2 4.5h6.5M12.5 4.5H14M2 11.5h1.5M7.5 11.5H14M10.5 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5.5 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', TICK = 'M3.5 8.5 6.5 11.5 12.5 5';
  const idOf = (tr) => tr.querySelector('.game-open')?.getAttribute('href')?.match(/games\/(\d+)/)?.[1];
  // Родные столбцы. Яндекс уже переименовывал их (ruCisRating стал ruCis), поэтому узнаём по имени или по заголовку,
  // помним, какой он по счёту, и метим ячейки сами: дальше все ищут только нашу метку.
  const THEIRS = ['ruCisRating', 'worldRating', 'status'], KNOW = [[/_id_ruCis/, /РФ|СНГ|\bCIS\b/], [/_id_world/, /в мире|world/i], [/_id_status/, /^(статус|status)/i]];
  const plainCells = (tr) => [...tr.children].filter((n) => !n.classList.contains('ymp-gcell'));
  let spot = {}, wideOf = 0;
  function learnCols(tr) {
    const all = plainCells(tr), mid = all.slice(1, -1);
    spot = {}; wideOf = all.length;
    for (const by of [(th, i) => KNOW[i][0].test(th.className), (th, i) => KNOW[i][1].test((th.ympName || th.textContent).trim())])
      THEIRS.forEach((id, i) => { if (!(id in spot)) { const at = mid.findIndex((th, n) => !Object.values(spot).includes(n + 1) && by(th, i)); if (at >= 0) spot[id] = at + 1; } });
  }
  const native = (tr, id) => { if (!(id in spot)) return null; const all = plainCells(tr); return all.length === wideOf ? all[spot[id]] : null; };
  const label = (tr) => { for (const id of Object.keys(spot)) { const n = native(tr, id); if (n && n.dataset.ympCol !== id) n.dataset.ympCol = id; } };
  const day = (v) => { const y = v.slice(0, 4) === String(new Date().getFullYear()); return T.df({ day: 'numeric', month: 'short', ...(y ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(v)).replace(/\sг\.$/, ''); };
  function sorter(id, name) {
    const s = order(), on = s?.by === id, turn = up(id), step = !on ? 0 : s.dir === turn ? 1 : 2, hint = [...(HINT[id] || [T('Сначала больше'), T('Сначала меньше')]), T('Порядок Яндекса')][step];
    const next = [{ by: id, dir: turn }, { by: id, dir: -turn }, null][step];
    const b = btn({ class: 'ymp ymp-sort', 'data-k': 's' + id, 'aria-label': `${name}: ${hint.toLowerCase()}`, title: (id === 'ruCisRating' ? WHAT[id] + '. ' : '') + hint, onclick: () => kit.set({ sort: next }) }, NAV.icon(ARROW));
    b.dataset.sig = [step, on && s.dir].join('|');
    if (on) b.dataset.dir = s.dir > 0 ? 'up' : 'down';
    return b;
  }
  // Длинный родной заголовок занимал две строки. Полное название осталось в подсказке; в вид Яндекса возвращаем его собственное.
  function shorten(tr, on) {
    const th = tr && native(tr, 'ruCisRating'), t = th && document.createTreeWalker(th, NodeFilter.SHOW_TEXT).nextNode();
    if (!t) return;
    if (on && /РФ|\bCIS\b/.test(t.data)) { th.ympName = t.data; t.data = T(COLS.ruCisRating); } else if (!on && th.ympName) { t.data = th.ympName; delete th.ympName; }
  }
  // У Яндекса своя сортировка по рейтингу, но она знает только два столбца. Пока работает наша, его кнопка не мешает ни мыши, ни клавиатуре.
  const quiet = (th, on) => { const b = th.querySelector('[role=button]:not(.ymp)'), v = on ? -1 : 0; if (b && b.tabIndex !== v) b.tabIndex = v; };
  function head(tr, cols) {
    const one = (th, id, name) => {
      const old = th.querySelector(':scope > .ymp-sort'), b = blocked ? null : sorter(id, name), s = order();
      if (old?.dataset.sig !== b?.dataset.sig) { old?.remove(); if (b) th.append(b); }
      quiet(th, !!b);
      if (s?.by === id) th.setAttribute('aria-sort', s.dir > 0 ? 'ascending' : 'descending'); else if (b) th.removeAttribute('aria-sort');
    };
    if (tr.firstElementChild) one(tr.firstElementChild, 'name', T('Игра'));
    for (const id of cols) { const th = tr.querySelector(`:scope > .ymp-c-${id}`) || native(tr, id); if (th) one(th, id, COLS[id]); }
    const end = tr.lastElementChild;
    if (end && !end.querySelector('.ymp-cfg')) end.append(btn({ class: 'ymp ymp-icon ymp-cfg', 'data-k': 'cfg', 'aria-label': T('Столбцы'), title: T('Столбцы'), popovertarget: 'ymp-cols' }, NAV.icon(SLIDERS)));
  }
  // Раздел игры открываем через родную ссылку в этой же строке, чтобы страница не загружалась заново
  function jump(e, id, hash) {
    e.stopPropagation();
    const a = document.querySelector(`.games-table .game-open[href$="/games/${id}"], .games-table .game-open[href*="/games/${id}?"], .games-table .game-open[href*="/games/${id}#"]`), url = e.currentTarget.href;
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); a.click();
    let n = 0;
    const go = () => { if (location.pathname.endsWith('/games/' + id)) location.replace('#' + hash); else if (++n < 60) setTimeout(go, 25); else location.assign(url); };
    go();
  }
  const tell = (id, k) => items(id, k).map(([title, status, more, end]) => [KINDS[k].one + (title ? ` «${title}»` : ''), [status, more, end ? T('до ') + day(new Date(end * 1000).toISOString()) : ''].filter(Boolean).join(', ')].filter(Boolean).join(': ')).join('\n');
  // Цвет значка: важнее то, что требует внимания
  const mood = (x) => x[5] || moodOf(x[1] || ''), hue = (k, x) => x[6] || hueOf(k, x[1] || '', mood(x)), worst = (id, k) => { const all = items(id, k); return hue(k, MOODS.map((m) => all.find((x) => mood(x) === m)).find(Boolean) || all[0]); };
  // Карточка у значков: всё, что идёт у игры, словами. Появляется по наведению и с клавиатуры, сама мышь не ловит.
  let hint = null, soon = 0;
  function shut() { clearTimeout(soon); soon = 0; hint?.remove(); hint = null; }
  function show(at) {
    const id = at.dataset.id, all = kinds(id).flatMap((k) => items(id, k).map((x) => [k, x]));
    if (!at.isConnected || !all.length) return;
    shut();
    hint = h('div', { class: 'ymp ymp-runcard', role: 'tooltip' }, all.slice(0, 6).map(([k, x]) => h('div', { class: 'ymp-s-' + hue(k, x) }, h('span', { class: 'ymp-run' }, NAV.icon(KINDS[k].icon)),
      h('span', {}, h('b', {}, KINDS[k].one + (x[0] ? ` «${x[0]}»` : '')), h('span', { class: 'ymp-mut' }, h('i', {}, x[1] || T('Идёт')), [x[2], x[3] ? T('до ') + day(new Date(x[3] * 1000).toISOString()) : ''].filter(Boolean).map((v) => ', ' + v).join(''))))));
    hint.ympAt = at;
    document.body.append(hint);
    const r = at.getBoundingClientRect(), w = hint.offsetWidth, tall = hint.offsetHeight, low = r.bottom + 8;
    hint.style.left = Math.max(8, Math.min(r.left - 8, document.documentElement.clientWidth - w - 8)) + 'px';
    hint.style.top = (low + tall > innerHeight - 8 ? Math.max(8, r.top - 8 - tall) : low) + 'px';
  }
  const runsAt = (n) => (kit?.st.on ? n?.closest?.('.games-table .ymp-runs') : null);
  document.addEventListener('pointerover', (e) => { const at = runsAt(e.target); if (at && e.pointerType !== 'touch' && !at.contains(e.relatedTarget)) { clearTimeout(soon); soon = setTimeout(show, hint ? 0 : 120, at); } });
  document.addEventListener('pointerout', (e) => { const at = runsAt(e.target); if (at && !at.contains(e.relatedTarget)) shut(); });
  document.addEventListener('focusin', (e) => { const at = runsAt(e.target); if (at && e.target.matches(':focus-visible')) show(at); });
  document.addEventListener('focusout', (e) => { if (runsAt(e.target)) shut(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hint) shut(); });
  addEventListener('scroll', () => { if (hint) shut(); }, { capture: true, passive: true });
  function cell(id, k) {
    if (!id) return h('span', { class: 'ymp-bone w0' });
    if (k === 'inc') return ctx.income(id);
    if (k === 'week') return ctx.week(id);
    if (MET.includes(k)) return metric(id, k);
    if (k === 'rev') {
      const x = own.by[id]?.rev?.[1];
      if (!x || (!x.n && !x.total)) return h('span', { class: 'ymp-mut', title: x ? T('Отзывов нет') : T('Загружается') }, x ? '—' : '…');
      const title = [x.total ? T('Всего отзывов: ') + C.num(x.total) : '', x.n ? newRev(x.n) : T('Новых нет')].filter(Boolean).join('. ');
      return h('a', { class: 'ymp-revs', href: `/console/games/${id}#reviews`, title, 'aria-label': title, 'data-k': 'rev' + id, onclick: (e) => jump(e, id, 'reviews') }, x.total ? h('span', {}, C.num(x.total)) : null, x.n ? h('span', { class: 'ymp-new' }, plus(x.n)) : null);
    }
    if (k === 'run' && !kinds(id).length) return h('span', { class: 'ymp-mut', title: known(id) ? T('Сейчас ничего не идёт') : T('Загружается') }, known(id) ? '—' : '…');
    if (k === 'run') return h('div', { class: 'ymp-runs', 'data-id': id }, kinds(id).map((x) => h('a', { class: `ymp-run ymp-s-${worst(id, x)}`, href: `/console/games/${id}#${KINDS[x].hash}`, 'aria-label': tell(id, x), 'data-k': x + id, onclick: (e) => { shut(); jump(e, id, KINDS[x].hash); } }, NAV.icon(KINDS[x].icon))));
    const d = own.by[id]?.dates?.[1], v = d?.[k === 'add' ? 0 : 1];
    return v ? h('span', { title: k === 'add' ? T('Первая публикация') : T('Последнее изменение') }, day(v)) : h('span', { class: 'ymp-mut' }, d ? '—' : '…');
  }
  const sigOf = (id, k) => (!id ? 'x' : k === 'inc' ? ctx.incomeSig(id) : k === 'week' ? ctx.weekSig(id) : k === 'rev' ? [own.by[id]?.rev?.[1].n, own.by[id]?.rev?.[1].total].join() : MET.includes(k) ? [String(measure(id, k)), measure(id, k) === undefined, kit.st.hide].join('|') : k === 'run' ? known(id) + RUN.map((x) => tell(id, x) + (items(id, x).length ? worst(id, x) : '')).join('|') : String(own.by[id]?.dates?.[1]));
  function fill(tr, cols, tag) {
    const id = tag === 'td' ? idOf(tr) : 'head', kind = tag === 'th' ? 'header-cell' : 'cell';
    for (const old of tr.querySelectorAll(':scope > .ymp-gcell')) if (!cols.includes(old.dataset.c)) old.remove();
    let prev = tr.firstElementChild;
    for (const k of cols) {
      const own = native(tr, k);
      if (own) { prev = own; continue; }
      const sig = tag === 'th' ? k : [id, sigOf(id, k)].join('|');
      let td = tr.querySelector(`:scope > .ymp-c-${k}`);
      if (td?.dataset.sig !== sig) {
        const made = h(tag, { class: `ymp ymp-gcell ymp-c-${k} gt-table__${kind} gt-styled-table__${kind}`, 'data-c': k }, tag === 'th' ? COLS[k] : cell(id, k));
        made.dataset.sig = sig;
        if (td) td.replaceWith(made); else prev?.after(made);
        td = made;
      } else if (td.previousElementSibling !== prev) prev.after(td);
      prev = td;
    }
  }
  // Статусы значками, чтобы игра занимала одну строку. Сами плашки родные: текст остаётся в них и виден по наведению, незнакомый статус показываем словами.
  const STATE = [['gone', GONE], ['away', /снят|архив|unpublish|withdrawn|archiv/i], ['fix', /исправл/i], ['no', /отклон|отказ|reject|declin/i], ['wait', /провер|модерац|review|moderat|check/i], ['draft', /чернов|draft/i], ['live', /опублик|publish/i]];
  // Места хватает: статус словами. Ширину берём по самой длинной подписи среди всех игр, чтобы вид не менялся от страницы к странице.
  const LONG = (r) => (r.statuses || []).reduce((a, x) => a + x.label.length * 8 + 24, 0);
  // Заголовки тоже: если всем столбцам хватает места на одну строку, даём каждому столько, сколько нужно его названию.
  const title1 = (k) => Math.max(parseInt(WIDE[k].slice(7), 10), Math.round(COLS[k].length * 7.2) + 44);
  let wordy = 0, single = false;
  function measureWords(table, cols) {
    const w = table?.clientWidth;
    if (!w) return;
    const need = (told.w = Math.max(86, told.w || 0, ...[...rows.values()].map(LONG))) + 26, rest = cols.filter((k) => k !== 'status').reduce((a, k) => a + parseInt(WIDE[k].slice(7), 10) * 1.08, 240 + 52);
    wordy = cols.includes('status') && cols.length <= 10 && need < 420 && rest + need <= w ? need : 0;
    single = cols.reduce((a, k) => a + (k === 'status' && wordy ? wordy : title1(k)), 240 + 52) <= w;
    if (!table.ympWide) { table.ympWide = new ResizeObserver(() => { if (table.isConnected && kit?.st.on && Math.abs(table.clientWidth - table.ympWas) > 1) kit.again(); }); table.ympWide.observe(table); }
    table.ympWas = w;
  }
  // Под названием: ID, ссылка и переход в каталог. Родную подпись с ID не трогаем, её прячет оформление.
  function under(tr) {
    const id = idOf(tr), at = id && tr.querySelector('.game-title'), old = tr.querySelector('.ymp-gid');
    if (!at) { old?.remove(); return; }
    const words = rows.get(id)?.statuses?.map((x) => x.label) || [...tr.querySelectorAll('.game-status-label, [data-ymp-col="status"] .g-label')].map((n) => n.textContent.trim());
    const live = words.some((x) => STATE.find(([, re]) => re.test(x))?.[0] === 'live' && !/не\s?опублик|not publish/i.test(x)), sig = id + live;
    if (old?.dataset.sig === sig && old.parentElement === at) return;
    old?.remove();
    const box = NAV.inrow(id, live); box.dataset.sig = sig; at.append(box);
  }
  function badge(tr) {
    for (const n of tr.querySelectorAll('.game-status-label, [data-ymp-col="status"] .g-label')) {
      const text = n.textContent.trim(), k = !wordy && STATE.find((x) => x[1].test(text))?.[0];
      if (!k) { if (n.dataset.ympSt) { delete n.dataset.ympSt; n.removeAttribute('title'); } } else { if (n.dataset.ympSt !== k) n.dataset.ympSt = k; if (n.title !== text) n.title = text; }
    }
  }
  // Пока консоль загружает другой список, она стирает строки и мигает серыми заглушками. Вместо них оставляем прежние строки,
  // а новые показываем, когда готовы и столбцы, и иконки: игры переезжают на свои места, таблица плавно меняет высоту.
  let held = null;
  const boxOf = () => { const t = document.querySelector('main .games-page .games-table'); return t?.closest('.games-page > *') || null; };
  const seenRows = (box) => [...box.querySelectorAll('tbody > tr')].filter((r) => idOf(r) && r.getClientRects().length);
  const busy = (box) => box.classList.contains('games-results-loading');
  const rowsOf = (box) => [...box.querySelectorAll('tbody > tr')].map(idOf).filter(Boolean).join();
  function drop() {
    if (!held) return;
    held.eye.disconnect(); clearTimeout(held.timer); held.ghost.remove();
    held.box.removeAttribute('data-ymp-held'); held.box.style.removeProperty('--ymp-hold');
    held = null;
  }
  function hold() {
    const box = kit?.st.on && boxOf(), trs = box && !box.dataset.ympHeld ? seenRows(box) : [];
    if (held?.shown || !box || busy(box) || !rowsOf(box)) return;
    drop();
    const r = box.getBoundingClientRect(), ghost = box.cloneNode(true);
    for (const n of [ghost, ...ghost.querySelectorAll('*')]) for (const a of ['id', 'data-k', 'data-qa', 'popovertarget', 'name']) n.removeAttribute(a);
    ghost.classList.add('ymp-ghost'); ghost.inert = true; ghost.style.height = r.height + 'px'; ghost.style.overflow = 'hidden'; ghost.setAttribute('aria-hidden', 'true');
    const me = held = { box, ghost, ids: rowsOf(box), high: r.height, wide: r.width, tops: new Map(trs.map((x) => [idOf(x), x.getBoundingClientRect().top - r.top])), shown: false, timer: setTimeout(drop, 1500) };
    me.eye = new MutationObserver(() => {
      if (held !== me) return;
      if (!box.isConnected) return drop();
      if (busy(box)) {
        if (me.shown) return;
        me.shown = true; clearTimeout(me.timer); me.timer = setTimeout(drop, 8000);
        box.style.setProperty('--ymp-hold', me.wide + 'px'); box.dataset.ympHeld = '1'; box.after(ghost);
      } else if (!me.ready && (me.shown || rowsOf(box) !== me.ids)) { me.ready = true; swap(me); }
    });
    me.eye.observe(box.parentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  async function swap(me) {
    kit.again();
    const pics = me.shown ? [...me.box.querySelectorAll('tbody img')].filter((x) => !x.complete) : [];
    if (pics.length) await Promise.race([Promise.allSettled(pics.map((x) => x.decode())), new Promise((ok) => setTimeout(ok, 300))]);
    if (held !== me) return;
    if (busy(me.box)) { me.ready = false; return; }       // список уже просят заново: ждём его
    const { box, tops, high } = me;
    drop(); still(box);
    if (calm()) return;
    const r = box.getBoundingClientRect(), moves = seenRows(box).map((x) => [x, tops.get(idOf(x)), x.getBoundingClientRect().top - r.top]);
    stretch(box, high, r.height);
    for (const [x, was, now] of moves) if (was === undefined) x.animate([{ opacity: 0 }, { opacity: 1 }], { ...MOVE, id: 'ymp' }); else if (was !== now) x.animate([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], { ...MOVE, id: 'ymp' });
  }
  // Нажали ещё раз, не дождавшись: продолжаем с той высоты и тех мест, что видны сейчас
  const still = (box) => { for (const n of [box, ...box.querySelectorAll('tbody > tr')]) for (const a of n.getAnimations()) if (a.id === 'ymp') a.cancel(); };
  const stretch = (box, a, b) => { if (Math.abs(a - b) > 1) box.animate([{ height: a + 'px', overflow: 'hidden' }, { height: b + 'px', overflow: 'hidden' }], { ...MOVE, id: 'ymp' }); };
  document.addEventListener('click', (e) => { if (e.target.closest?.('.games-filters, .games-pagination')) hold(); }, true);
  document.addEventListener('input', (e) => { if (e.target.closest?.('.games-search')) hold(); }, true);
  // Строки переезжают на новое место, а не перескакивают
  function glide(trs, change) {
    const box = calm() ? null : boxOf(), high = box?.getBoundingClientRect().height;
    slide(trs, () => { if (box) still(box); change(); });
    if (box) stretch(box, high, box.getBoundingClientRect().height);
  }
  function slide(trs, change) {
    const top = (r) => (r.getClientRects().length ? r.getBoundingClientRect().top : null), was = calm() ? null : trs.map(top);
    change();
    if (was) trs.forEach((r, i) => {
      const t = top(r);
      if (t === null || t === was[i]) return;
      r.animate(was[i] === null ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateY(${was[i] - t}px)` }, { transform: 'none' }], { ...MOVE, id: 'ymp' });
    });
  }
  // Включили или выключили столбец: остальные плавно разъезжаются, новый проявляется
  const place = (td, i, all) => td.dataset.c || td.dataset.ympCol || (!i ? 'name' : i === all.length - 1 ? 'menu' : '');
  const spots = (tr) => new Map([...tr.children].map((td, i, all) => [place(td, i, all), td]).filter(([k, td]) => k && td.getClientRects().length));
  function part(tr, trs, change) {
    const was = new Map([...spots(tr)].map(([k, th]) => [k, th.getBoundingClientRect().left]));
    change();
    const now = new Map([...spots(tr)].map(([k, th]) => [k, th.getBoundingClientRect().left]));
    for (const r of [tr, ...trs.filter((x) => x.getClientRects().length).slice(0, 30)]) for (const [k, td] of spots(r)) {
      const by = was.has(k) ? was.get(k) - now.get(k) : null;
      if (by) td.animate([{ transform: `translateX(${by}px)` }, { transform: 'none' }], MOVE); else if (by === null) td.animate([{ opacity: 0 }, { opacity: 1 }], MOVE);
    }
  }
  let lined = '';
  let last = '', asked = '', before = [];
  function sync(k, c) {
    kit = k; ({ h, btn } = k); ctx = c;
    const html = document.documentElement, root = document.querySelector('main .games-page'), table = root?.querySelector('.games-table');
    if (!root || !c.on || !sess) {
      drop(); shut();
      root?.querySelectorAll('.ymp-gcell, .ymp-gid, .ymp-sort, .ymp-cfg, .ymp-only, .ymp-view').forEach((n) => n.remove());
      root?.querySelector('.games-table')?.removeAttribute('data-ymp-dense'); shorten(table?.querySelector('thead > tr'), false); table?.querySelectorAll('thead th').forEach((th) => quiet(th, false));
      root?.querySelectorAll('[data-ymp-st]').forEach((n) => { delete n.dataset.ympSt; n.removeAttribute('title'); });
      root?.querySelectorAll('.games-filters [data-ymp-off]').forEach((n) => n.removeAttribute('data-ymp-off'));
      root?.querySelector('.games-filters')?.removeAttribute('data-ymp-mix');
      root?.querySelectorAll('tbody > tr').forEach((r) => { r.style.removeProperty('order'); r.removeAttribute('data-ymp-off'); });
      html.style.removeProperty('--ymp-gt'); lined = '';
      if (!root) document.querySelectorAll('#ymp-cols, #ymp-only, #ymp-view').forEach((n) => n.remove());
      for (const id of Object.keys(COLS)) html.classList.remove('ymp-no-' + id);
      // вид Яндекса: если показана собранная нами страница, просим консоль вернуть свою
      const now = root && !c.on ? [...root.querySelectorAll('.games-table tbody > tr')].map(idOf).filter(Boolean).join() : '';
      if (!now) asked = ''; else if (!window.__ympGuard.trying && pages.get(now)?.made && asked !== 'off' + now) { asked = 'off' + now; refetch(); }
      return;
    }
    const trs = [...(table?.querySelectorAll('tbody > tr') || [])], ids = trs.map(idOf), real = ids.filter(Boolean), at = pages.get(real.join()), all = (at && crew(...at.key.split(/\|(?=[^|]*$)/))) || (real.length ? real : before);
    before = all; blocked = !!at?.paged && stuck;
    if (blocked) { must.clear(); mix = null; }
    if (mix && !cats?.by) sorted();
    const chosen = [...must].join() + '/' + (mix ? mix.join() + !!cats?.by : '');
    any = must.size > 0 || all.some((id) => kinds(id).length);
    const tr = table?.querySelector('thead > tr');
    if (tr) { learnCols(tr); [tr, ...trs].forEach(label); }
    const cols = Object.keys(COLS).filter((k) => shown(k) && (!tr || !THEIRS.includes(k) || native(tr, k)));
    measureWords(table, cols);
    const look = cols.join() + (wordy ? '+' : '') + (single ? '1' : ''), lay = () => {
      for (const id of Object.keys(COLS)) html.classList.toggle('ymp-no-' + id, !shown(id));
      // включено много столбцов: отступы меньше, а название игры не сжимаем
      const dense = cols.length > 10;
      table?.toggleAttribute('data-ymp-dense', dense);
      shorten(tr, true);
      if (tr) { fill(tr, cols, 'th'); if (real.length) head(tr, cols); }
      // ширину раздаём по тем столбцам, что есть на самом деле: незнакомый столбец Яндекса получает своё место, а не сдвигает остальные
      const wide = (id) => (id === 'status' && wordy ? `minmax(${wordy}px, .9fr)` : single ? WIDE[id].replace(/\d+/, title1(id)) : dense ? WIDE[id].replace(/\d+/, (n) => n - 8) : WIDE[id]);
      const mid = tr ? [...tr.children].slice(1, -1).map((th) => th.dataset.c || THEIRS.find((k) => native(tr, k) === th) || '').filter((k) => !k || cols.includes(k)) : cols;
      html.style.setProperty('--ymp-gt', [dense ? 'minmax(196px, 3fr)' : 'minmax(136px, 3fr)', ...mid.map((k) => (k ? wide(k) : 'minmax(84px, 1fr)')), '52px'].join(' '));
      trs.forEach((r) => { fill(r, cols, 'td'); badge(r); under(r); });
    };
    const cap = tr?.getBoundingClientRect().height;
    if (tr && lined && real.length && lined !== look && !calm()) part(tr, trs, lay); else lay();
    // заголовкам стало нужно больше или меньше строк: шапка плавно меняет высоту
    if (tr && lined && real.length && !calm()) {
      const old = tr.getAnimations().find((a) => a.id === 'ymp-h'), end = () => tr.getBoundingClientRect().height;
      if (old && lined !== look) old.cancel();
      const next = !old || lined !== look ? end() : cap;
      if (Math.abs(next - cap) > 1) tr.animate([{ height: cap + 'px', minHeight: 0 }, { height: next + 'px', minHeight: 0 }], { ...MOVE, id: 'ymp-h' });
    }
    lined = real.length ? look : lined;

    // порядок и фильтр на этой странице
    const want = arranged() ? arrange(real) : real, sig = [real.join(), order() ? want.join() : '', chosen].join('|');
    const settle = () => trs.forEach((r, i) => {
      if (!ids[i]) return;
      if (order()) r.style.order = String(want.indexOf(ids[i])); else r.style.removeProperty('order');
      r.toggleAttribute('data-ymp-off', picked() && !want.includes(ids[i]));
    });
    table?.toggleAttribute('data-ymp-none', real.length > 0 && picked() && !want.length);
    if (sig === last || last.split('|')[0] !== real.join()) settle(); else glide(trs, settle);
    last = sig;

    root.querySelectorAll('article[data-qa^="game-"]').forEach(under);   // на телефоне вместо строк карточки
    if (hint && !hint.ympAt.isConnected) shut();   // строку перерисовали
    filter(root, all); columns(root); remember(); if (real.length) land(at);
    const [askQ, askF] = at ? at.key.split(/\|(?=[^|]*$)/) : ['', ''], deep = !!at && !askF && buried();
    if (deep && !crew(askQ, '') && lists.get(at.key) && !at.dug) { at.dug = true; grave(askQ).then(again, () => {}); }
    if (at?.paged && !lists.get(at.key)) { if (!at.sent) { at.sent = true; roster(at.q, at.total).then(again, () => {}); } }
    if (real.length) pull([...new Set([...real, ...all])]);
    // список разбит на страницы: проверяем, те ли игры показаны, и если нет, просим страницу перечитать его
    const s = order(), raw = s && (s.by === 'inc' ? ctx.sum?.wait : s.by === 'week' ? ctx.weekWait : ['upd', 'add', 'run', 'rev', ...MET].includes(s.by) && own.busy);
    if (!(at?.paged || deep) || raw || stuck || (mix && !cats?.by)) return;
    const full = arranged() ? crew(askQ, askF) : null, need = full ? arrange(full).slice(at.no * at.size, (at.no + 1) * at.size).join() : '';
    if (arranged() ? !full || need === real.join() : !at.made) { asked = ''; return; }
    const what = [real.join(), need, JSON.stringify(s), chosen].join('|');
    if (asked === what) return;
    asked = what;
    if (!refetch()) { stuck = true; again(); }
  }

  // ---------- окошки: столбцы и фильтр ----------
  const pop = (...a) => kit.pop(...a);
  // Заготовки: готовые наборы столбцов. Галочки меняют таблицу сразу, но в заготовке остаются только после «Сохранить»;
  // выбрали другую, не сохранив: прежняя осталась какой была.
  const only = (...ids) => Object.fromEntries(Object.keys(COLS).map((id) => [id, ids.includes(id)]));
  const PACKS = {
    base: [T('Обычный'), {}],
    money: [T('Доход'), only('inc', 'week', 'per', 'all', 'run', 'status')],
    crowd: [T('Игроки'), only('all', 'fresh', 'time', 'd1', 'ruCisRating', 'worldRating', 'rev', 'status')],
    full: [T('Все'), only(...Object.keys(COLS))]
  };
  const GROUPS = [[T('Доход'), ['inc', 'week', 'per']], [T('Игроки'), ['all', 'fresh', 'time', 'd1']], [T('Оценки'), ['ruCisRating', 'worldRating', 'rev']], [T('Об игре'), ['status', 'run', 'upd', 'add']]];
  let naming = null, doomed = '';      // имя новой заготовки, пока его вводят; своя заготовка, удаление которой ждёт второго нажатия
  // Своя заготовка помнит весь вид: столбцы, фильтр и сортировку. Готовые меняют только столбцы.
  // Ушли из своей в готовую: фильтр и порядок возвращаются к тем, что были до неё (st.prior), чтобы игры не остались скрытыми.
  let showing = null, aim = null, aimed = null, called = new Map();      // что показывает фильтр сейчас; как его поменять; для какой страницы он уже выставлен; названия статусов
  const PLAIN = { st: ['published'], run: [] };
  const flat = (x) => [...x.st].sort().join() + '/' + [...x.run].sort().join();
  const fit = (s, cols) => (s && (s.by === 'name' || see(cols, s.by)) ? { by: s.by, dir: s.dir } : null);
  const reach = (x) => { must = new Set(x.run.filter((k) => SHOW[k])); const l = x.st.filter((v) => stat.all.includes(v) && !(blocked && v === FIX)); aim?.(blocked && l.length > 1 ? [] : l); };
  // «Фильтр» помнит отмеченное (st.pick). Кнопки статусов рядом показывают просто статус и набор не стирают: открыли «Фильтр» снова, и он вернулся.
  const plain = (x) => !x.run.length && x.st.length < 2 && (!stat.away || x.st[0] !== stat.away) && x.st[0] !== FIX;
  const picking = (x) => (plain(x) ? null : { st: x.st, run: x.run, on: true });
  const revive = () => { const p = kit?.st.pick; if (!p || plain(p) || !showing || !plain(showing)) return; reach(p); kit.set({ pick: { ...p, on: true } }); };
  function columns(root) {
    const { st, set } = kit, list = Object.keys(COLS).filter((id) => !MONEY.includes(id) || ctx.sum), on = Object.fromEntries(list.map((id) => [id, shown(id)]));
    const packs = [...Object.keys(PACKS).filter((k) => k !== 'money' || ctx.sum).map((k) => ({ id: k, name: PACKS[k][0], cols: st.packs[k] || PACKS[k][1], old: !!st.packs[k] })), ...st.mine.map((x) => ({ ...x, mine: true }))];
    const pack = packs.find((x) => x.id === st.pack) || packs[0];
    const dirty = list.some((id) => see(pack.cols, id) !== on[id]) || !!pack.mine && (JSON.stringify(fit(st.sort, st.cols)) !== JSON.stringify(fit(pack.sort, pack.cols)) || !!showing && flat(showing) !== flat(pack.show));
    const wear = (x, more) => {
      naming = null; doomed = '';
      const back = !x.mine && pack.mine ? st.prior || { sort: st.sort, show: PLAIN } : null;
      set({ pack: x.id, cols: { ...x.cols }, sort: fit(x.mine ? x.sort : back ? back.sort : st.sort, x.cols), ...(x.mine ? (pack.mine ? {} : { prior: { sort: st.sort, show: showing || PLAIN, pick: st.pick } }) : { prior: null }), ...(x.mine ? { pick: picking(x.show) } : back ? { pick: back.pick || null } : {}), ...more });
      if (x.mine || back) reach(x.mine ? x.show : back.show);
    };
    const snap = () => Object.fromEntries(Object.keys(COLS).map((id) => [id, on[id] ?? see(pack.cols, id)]));
    const whole = () => ({ cols: snap(), sort: fit(st.sort, st.cols), show: showing || pack.show || PLAIN });
    const save = () => set(pack.mine ? { mine: st.mine.map((x) => (x.id === pack.id ? { ...x, ...whole() } : x)) } : { packs: { ...st.packs, [pack.id]: snap() } });
    const create = () => {
      const name = (naming || '').trim().slice(0, 24), x = { id: 'my' + Date.now(), name, ...whole() };
      if (!name) { document.querySelector('#ymp-cols input')?.focus(); return; }
      // фильтр уже включён ради новой заготовки, поэтому «до неё» считаем обычный список
      wear({ ...x, mine: true }, { mine: [...st.mine, x], ...(pack.mine ? {} : { prior: { sort: st.sort, show: PLAIN } }) });
    };
    const ask = (v) => { naming = v; doomed = ''; kit.again(); (v === null ? document.querySelector('#ymp-cols [data-k=pnew]') : document.querySelector('#ymp-cols input'))?.focus(); };
    const back = () => {
      if (dirty) return wear(pack);
      if (!pack.mine) { const { [pack.id]: gone, ...rest } = st.packs; return wear({ id: pack.id, cols: PACKS[pack.id][1] }, { packs: rest }); }
      if (doomed !== pack.id) { doomed = pack.id; return kit.again(); }
      wear(packs[0], { mine: st.mine.filter((x) => x.id !== pack.id) });
    };
    const sure = doomed === pack.id && !dirty;
    pop('ymp-cols', T('Столбцы'), [JSON.stringify(on), packs.map((x) => x.id + x.name), pack.id, dirty, pack.old, naming !== null, sure].join('|'), 'right', (n) => {
      if (!n.ympTap) { n.ympTap = true; n.addEventListener('toggle', (e) => { if (e.newState === 'closed' && (naming !== null || doomed)) { naming = null; doomed = ''; kit.again(); } }); }
      const field = naming === null ? null : h('input', { type: 'text', class: 'ymp-packname', 'data-k': 'pname', placeholder: T('Название заготовки'), maxlength: 24, 'aria-label': T('Название заготовки'), autocomplete: 'off' });
      if (field) {
        field.value = naming;
        field.addEventListener('input', () => { naming = field.value; });
        field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') create(); else if (e.key === 'Escape') { e.preventDefault(); ask(null); } });
      }
      return [
        h('div', { class: 'ymp-packs', role: 'group', 'aria-label': T('Заготовки') }, packs.map((x) => btn({ 'aria-pressed': String(x.id === pack.id), 'data-k': 'pk' + x.id, onclick: () => { if (x.id !== pack.id) wear(x); } }, x.name)),
          btn({ class: 'ymp-packnew', 'data-k': 'pnew', 'aria-pressed': String(naming !== null), title: T('Новая заготовка: запомнит столбцы, фильтр и сортировку'), 'aria-label': T('Новая заготовка'), onclick: () => ask(naming === null ? '' : null) }, NAV.icon('M8 3.5v9M3.5 8h9'))),
        h('div', { class: 'ymp-colset' }, GROUPS.map(([title, ids]) => [title, ids.filter((id) => id in on)]).filter((x) => x[1].length).map(([title, ids]) => h('div', { role: 'group', 'aria-label': title }, h('span', { class: 'ymp-setname' }, title),
          ids.map((id) => btn({ class: 'ymp-opt', role: 'checkbox', 'aria-checked': String(on[id]), 'data-k': 'c' + id, title: WHAT[id] || null, onclick: () => { doomed = ''; set({ cols: { ...st.cols, [id]: !on[id] }, ...(on[id] && st.sort?.by === id ? { sort: null } : {}) }); } }, h('span', { class: 'ymp-tick' }, NAV.icon(TICK)), COLS[id]))))),
        h('div', { class: 'ymp-packrow' }, field ? [field, btn({ class: 'ymp-packsave', 'data-k': 'pmake', onclick: create }, T('Создать'))] : [
          btn({ class: sure ? 'ymp-packgone' : null, 'data-k': 'pback', disabled: !dirty && !pack.old && !pack.mine, title: dirty ? T`Вернуть «${pack.name}», как было сохранено` : pack.mine ? T`Удалить заготовку «${pack.name}»` : pack.old ? T`Вернуть исходный набор «${pack.name}»` : null, onclick: back }, dirty ? T('Отменить') : sure ? T('Точно удалить?') : pack.mine ? T('Удалить') : T('Сбросить')),
          btn({ class: 'ymp-packsave', 'data-k': 'psave', disabled: !dirty, title: dirty ? T`Запомнить ${pack.mine ? T('столбцы, фильтр и сортировку') : T('эти столбцы')} в «${pack.name}»` : null, onclick: save }, T('Сохранить'))])];
    });
    views(root, packs, pack, dirty, wear, save);
  }
  // Переключатель рядом с «Фильтром»: появляется, когда есть хотя бы одна своя заготовка
  function views(root, packs, pack, dirty, wear, save) {
    const by = root.querySelector('.ymp-only'), mine = packs.filter((x) => x.mine);
    if (!by || !mine.length) { root.querySelector('.ymp-view')?.remove(); document.getElementById('ymp-view')?.remove(); return; }
    const tell = (x) => [...x.show.st.map((v) => called.get(v) || v), ...x.show.run.map((k) => SHOW[k] || k)].join(', ') || T('Все игры');
    const say = (x) => (x.mine ? tell(x) + (x.sort ? T`. Порядок: ${(x.sort.by === 'name' ? T('Игра') : COLS[x.sort.by]).toLowerCase()} ${x.sort.dir > 0 ? '↑' : '↓'}` : '') : null);
    kit.place(by.parentElement, '.ymp-view', pack.id + pack.name, () => btn({ class: 'ymp ymp-view', 'data-k': 'view', popovertarget: 'ymp-view', title: T('Вид таблицы'), 'aria-label': T('Вид таблицы: ') + pack.name }, NAV.icon('M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6'), h('span', {}, pack.name), NAV.icon('M4.5 6.5 8 10l3.5-3.5')), (n) => by.after(n));
    const one = (x) => btn({ class: 'ymp-opt', 'aria-pressed': String(x.id === pack.id), 'data-k': 'v' + x.id, title: say(x), onclick: () => { document.getElementById('ymp-view').hidePopover(); if (x.id !== pack.id) wear(x); } }, h('span', {}, x.name));
    pop('ymp-view', T('Вид таблицы'), [packs.map((x) => [x.id, x.name, say(x)]), pack.id, dirty && pack.mine].join('|'), 'left', () => [h('span', { class: 'ymp-setname' }, T('Мои: игры и столбцы')), ...mine.map(one), h('span', { class: 'ymp-setname' }, T('Готовые: только столбцы')), ...packs.filter((x) => !x.mine).map(one),
      dirty && pack.mine ? h('div', { class: 'ymp-packrow' }, btn({ 'data-k': 'vback', title: T`Вернуть «${pack.name}», как было сохранено`, onclick: () => wear(pack) }, T('Отменить')), btn({ class: 'ymp-packsave', 'data-k': 'vsave', title: T`Запомнить столбцы, фильтр и сортировку в «${pack.name}»`, onclick: save }, T('Сохранить'))) : null].filter(Boolean));
  }
  const BELL = 'M4 11.5V7a4 4 0 0 1 8 0v4.5M2.5 11.5h11M6.7 13.8h2.6';
  // ---------- уведомления ----------
  // Один колокольчик в шапке, рядом с названием студии, на всех страницах. В ленте перемены из news.log и новые отзывы.
  // Прочитанное остаётся в ленте две недели, отметка r хранится у каждой записи.
  const TALK = 'M8 2.8c3.2 0 5.7 2 5.7 4.7S11.2 12.2 8 12.2c-.7 0-1.3-.1-1.9-.3L3 13.2l.8-2.5C2.8 9.9 2.3 8.8 2.3 7.5 2.3 4.8 4.8 2.8 8 2.8Z', STAR = 'M8 2.3l1.7 3.6 3.9.5-2.9 2.7.8 3.9L8 11.1 4.5 13l.8-3.9L2.4 6.4l3.9-.5Z', PAPER = 'M4.5 2.5h4.7l2.8 2.8v7.2a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM6 8h4M6 10.5h3';
  const FEED = [['', T('Все')], ['rev', T('Отзывы')], ['run', T('Тесты и акции')], ['rate', T('Рейтинг')], ['stat', T('Статус')]];
  const feedOf = (x) => (x.hash === 'reviews' ? 'rev' : x.hash !== 'panel' ? 'run' : /^(Рейтинг|Rating|Global rating)/.test(x.text) ? 'rate' : 'stat');
  const nameOf = (id) => rows.get(id)?.title || news.base[id]?.t || '';
  const lookOf = (x) => {
    const kind = feedOf(x), text = x.text.slice(x.text.indexOf(': ') + 2);
    if (kind === 'rev') return [TALK, 'soon'];
    if (kind === 'run') { const k = RUN.find((v) => KINDS[v].hash === x.hash); return [KINDS[k]?.icon || PAPER, x.hue || hueOf(k, text, x.tone < 0 ? 'bad' : x.tone > 0 ? 'run' : moodOf(text))]; }
    const mood = x.tone > 0 ? 'good' : x.tone < 0 || /исправл|changes needed/i.test(text) ? 'bad' : kind === 'rate' || /больше не|заверш|законч|останов|снят|архив|удал|чернов|no longer|finish|ended|stopp|unpublish|archiv|delet|draft/i.test(text) ? 'soon' : moodOf(text);
    return [kind === 'rate' ? STAR : PAPER, mood === 'run' ? 'good' : mood];
  };
  // Открыли ленту: всё прочитано, число сразу уходит. Точки у нового (glow) остаются, пока лента открыта.
  let kindNow = '', gameNow = '', took = new Set(), glow = new Set();
  // новые отзывы переносим в ленту; раздел отзывов открыли: они прочитаны и здесь
  function gather() {
    let moved = false;
    for (const [id, x] of Object.entries(own.by)) {
      const rev = x.rev?.[1];
      if (!rev) continue;
      if (!rev.n) { for (const y of news.log) if (y.id === id && y.hash === 'reviews' && !y.r) { y.r = 1; moved = true; } continue; }
      for (const [t, stars, text] of rev.fresh || []) {
        const key = [id, t, text.slice(0, 24)].join('|');
        if (took.has(key)) continue;
        took.add(key);
        if (news.log.some((y) => y.key === key)) continue;
        news.log.push({ at: t || Date.now(), id, hash: 'reviews', text, stars, key, r: 0 }); moved = true;
      }
    }
    if (moved) { news.log.sort((a, b) => b.at - a.at); news.log = news.log.slice(0, 150); save(); }
  }
  function seenAll() {
    const list = news.log.filter((x) => !x.r && nameOf(x.id));
    if (!list.length) return;
    for (const x of list) { x.r = 1; glow.add(x); }
    for (const id of new Set(list.filter((x) => x.hash === 'reviews').map((x) => x.id))) { const v = own.by[id]?.rev?.[1]; if (v?.last) own.by[id].rev[1] = { ...v.last, n: 0, total: v.total }; else if (v) v.n = 0; }
    save(); keep(); kit.again();
  }
  function bell(k) {
    const context = document.querySelector('.topbar .header-context'), gear = document.querySelector('.topbar .ymp-gear'), had = document.querySelector('.ymp-bell');
    const old = () => { had?.remove(); document.querySelectorAll('#ymp-bell, #ymp-bellgame').forEach((n) => n.remove()); };
    kit ||= k; ({ h, btn } = k);
    if (!k.st.on || k.st.bell === false || !sess || !(context?.getClientRects().length || gear)) { old(); return; }
    gather();
    const all = news.log.filter((x) => nameOf(x.id)), fresh = all.filter((x) => !x.r).length, name = T('Уведомления') + (fresh ? T(', новых: ') + fresh : '');
    // без названия студии (на телефоне) колокольчик стоит у шестерёнки
    const beside = context?.getClientRects().length ? [context, context.firstElementChild === had ? had?.nextElementSibling : context.firstElementChild] : [gear.parentElement, gear];
    let b = had;
    if (b?.dataset.n !== String(fresh)) { b = btn({ class: 'ymp ymp-icon ymp-bell', 'data-k': 'bell', 'data-n': String(fresh), popovertarget: 'ymp-bell', title: T('Уведомления'), 'aria-label': name }, NAV.icon(BELL), fresh ? h('span', { class: 'ymp-bellnum' }, fresh > 99 ? '99+' : String(fresh)) : null); if (had) had.replaceWith(b); }
    if (b.parentElement !== beside[0] || b.nextElementSibling !== beside[1]) beside[0].insertBefore(b, beside[1]);
    const games = [...new Set(all.map((x) => x.id))].map((id) => [id, nameOf(id)]).sort((x, y) => x[1].localeCompare(y[1], 'ru'));
    if (gameNow && !games.some(([id]) => id === gameNow)) gameNow = '';
    const mine = all.filter((x) => !gameNow || x.id === gameNow), list = mine.filter((x) => !kindNow || feedOf(x) === kindNow), hot = (x) => !x.r || glow.has(x);
    const pick = (f) => {
      const at = () => document.querySelector('#ymp-bell .ymp-feed'), was = at()?.offsetHeight;
      f(); if (at()) at().scrollTop = 0;
      bell(k);
      const next = at()?.offsetHeight;      // список короче или длиннее: окно плавно меняет высоту
      if (was && next && was !== next && !calm()) at().animate([{ height: was + 'px' }, { height: next + 'px' }], MOVE);
    };
    const dated = (at) => { const d = new Intl.DateTimeFormat('sv-SE'), v = d.format(at); return v === d.format(Date.now()) ? T('Сегодня') : v === d.format(Date.now() - 864e5) ? T('Вчера') : day(v).replace(/\.$/, ''); };
    const clock = T.df({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const n = k.pop('ymp-bell', T('Уведомления'), JSON.stringify([kindNow, gameNow, dated(Date.now() - 1728e5), games.length, all.map((x) => [x.at, x.id, hot(x), x.text])]), 'left', (box) => {
      let last = '';
      return [
        h('div', { class: 'ymp-bellhead' }, h('b', {}, T('Уведомления')),
          games.length > 1 ? btn({ class: 'ymp-link ymp-bellgame', 'data-k': 'bgame', popovertarget: 'ymp-bellgame' }, h('span', {}, gameNow ? nameOf(gameNow) : T('Все игры')), NAV.icon('M4.5 6.5 8 10l3.5-3.5')) : null),
        h('div', { class: 'ymp-bellkinds', role: 'group', 'aria-label': T('Что показать') }, FEED.map(([id, label]) => { const c = mine.filter((x) => hot(x) && (!id || feedOf(x) === id)).length; return btn({ 'aria-pressed': String(kindNow === id), 'data-k': 'bk' + id, onclick: () => pick(() => { kindNow = id; }) }, label, c ? h('span', {}, String(c)) : null); })),
        h('div', { class: 'ymp-feed' }, list.length ? list.flatMap((x) => {
          const when = dated(x.at), [path, mood] = lookOf(x), rev = x.hash === 'reviews', stars = Math.round(x.stars || 0);
          const row = h('a', { class: 'ymp-note ymp-s-' + mood, 'data-new': hot(x) ? '' : null, href: `/console/games/${x.id}#${x.hash}`, onclick: (e) => { box.hidePopover(); jump(e, x.id, x.hash); } },
            h('span', { class: 'ymp-run' }, NAV.icon(path)),
            h('span', { class: 'ymp-notetext' }, h('b', {}, nameOf(x.id)), h('span', { class: 'ymp-mut' }, rev && stars ? h('span', { class: 'ymp-stars', role: 'img', 'aria-label': T`Оценка ${stars} из 5` }, '★'.repeat(stars), h('i', {}, '★'.repeat(Math.max(0, 5 - stars)))) : null, rev && x.text ? document.createTextNode(x.text) : x.text || T('Без текста'))),
            h('span', { class: 'ymp-mut ymp-notetime' }, clock.format(x.at)));
          const head = when !== last ? h('div', { class: 'ymp-noteday' }, when) : null;
          last = when;
          return head ? [head, row] : [row];
        }) : h('p', { class: 'ymp-mut ymp-feednone' }, all.length ? T('Здесь ничего нет') : T('Пока ничего нового')))];
    });
    if (!n.ympTap) {
      n.ympTap = true;
      // открывается всегда со всем списком
      n.addEventListener('beforetoggle', (e) => { if (e.newState === 'open' && (kindNow || gameNow)) { kindNow = gameNow = ''; bell(k); } });
      n.addEventListener('toggle', (e) => { seenAll(); if (e.newState !== 'open') { glow.clear(); k.again(); } });
    }
    k.pop('ymp-bellgame', T('Игра'), JSON.stringify([gameNow, games]), 'left', (box) => [['', T('Все игры')], ...games].map(([id, title]) => btn({ class: 'ymp-opt', 'aria-pressed': String(gameNow === id), 'data-k': 'bg' + id, onclick: () => { box.hidePopover(); pick(() => { gameNow = id; }); } }, h('span', {}, title))));
  }
  // Кнопка в начале строки, левее статусов. В меню, как в фильтрах магазинов: ничего не отмечено — видно всё, отмечено — видно только отмеченное.
  // Общая строка статусов остаётся простым переключателем, редкий «Архив» (раньше «Сняты с публикации») живёт только в меню.
  const FUNNEL = 'M2.5 3.5h11L9.4 8.4v4.1l-2.8 1.3V8.4Z';
  let usual = 'published';          // последний обычный статус: к нему возвращает сброс
  function filter(root, all) {
    const bar = root.querySelector('.games-filters'), row = bar?.parentElement;
    if (!row) { document.getElementById('ymp-only')?.remove(); return; }
    const segs = [...bar.querySelectorAll('input[type=radio]')].map((el) => ({ el, v: el.value, box: el.closest('label'), name: el.closest('label')?.textContent.trim() || '' }));
    const one = segs.filter((x) => x.v), gone = one.find((x) => /снят|архив|unpublish|withdrawn|archiv/i.test(x.name)), cur = segs.find((x) => x.el.checked)?.v ?? '', away = !!gone && cur === gone.v;
    const broken = [...rows.keys()].filter(needs).length;
    const lately = Date.now() - told.at < 6e5; if (one.length) { if (!lately || mix) everyone(); one.splice(gone ? one.indexOf(gone) : one.length, 0, { v: FIX, name: T('Нужны исправления') }); }
    if (one.length) stat = { all: one.map((x) => x.v), away: gone?.v ?? null };      // пока список грузится, кнопок ещё нет: помним прежние
    gone?.box.setAttribute('data-ymp-off', '');
    bar.toggleAttribute('data-ymp-mix', !!mix);
    if (!bar.ympTap) { bar.ympTap = true; bar.addEventListener('click', (e) => { if (!e.isTrusted || !showing || plain(showing)) return; const pick = { ...showing, on: false }; mix = null; must.clear(); kit.set({ pick }); }); }
    if (!away && !mix && !must.size) usual = cur;
    const on = mix || (cur ? [cur] : []), remember = () => kit.set({ pick: showing && picking(showing) }), set = (list) => {
      const v = !list.length ? '' : list.length === 1 && list[0] !== FIX ? list[0] : null;
      mix = v === null ? list : null;
      const to = segs.find((x) => x.v === (v ?? ''));
      if (to && !to.el.checked) to.el.click();
      kit.again();
    };
    called = new Map(one.map((x) => [x.v, x.name])); showing = segs.length ? { st: [...on], run: [...must] } : null; aim = set;
    // список открыли заново, а консоль фильтр не помнит: включаем тот, что в своей заготовке, или последний отмеченный
    if (one.length && aimed !== bar) { aimed = bar; const had = kept, was = had || (hookOf()?.lastRenderedState.filter === 'default' && enter()); if (was && !had) again(); if (!was) { const back = kit.st.mine.find((x) => x.id === kit.st.pack)?.show || (kit.st.pick?.on ? kit.st.pick : null); if (back && flat(showing) !== flat(back)) queueMicrotask(() => { if (bar.isConnected && kit.st.on) reach(back); }); } kept = false; }
    const keys = blocked ? [] : Object.keys(SHOW), count = Object.fromEntries(keys.map((k) => [k, all.filter((id) => items(id, k).length).length])), ready = all.every(known), fail = !ready && Date.now() < own.halt;
    const active = !!(mix || away || must.size), names = [...(mix || away ? one.filter((x) => on.includes(x.v)).map((x) => x.name) : []), ...keys.filter((k) => must.has(k)).map((k) => SHOW[k])];
    const past = !active && kit.st.pick && !plain(kit.st.pick) ? [...kit.st.pick.st.map((v) => called.get(v)), ...kit.st.pick.run.map((k) => SHOW[k])].filter(Boolean).join(', ') : '';
    const tap = kit.place(row, '.ymp-only', '', () => btn({ class: 'ymp ymp-only', 'data-k': 'only', popovertarget: 'ymp-only', 'aria-label': T('Фильтр') }, NAV.icon(FUNNEL), T('Фильтр')), (n) => bar.before(n));
    for (const [k, v] of [['title', active ? T('Показаны: ') + names.join(', ') : past ? T('Вернуть: ') + past : T('Какие игры показывать')], ['aria-pressed', String(active)]]) if (tap.getAttribute(k) !== v) tap.setAttribute(k, v);
    const line = (k, name, yes, off, n, toggle) => btn({ class: 'ymp-opt', role: 'checkbox', 'aria-checked': String(yes), 'data-k': 'o' + k, disabled: off, onclick: toggle }, h('span', { class: 'ymp-tick' }, NAV.icon(TICK)), name, n === null ? null : h('span', { class: 'ymp-mut' }, n));
    where();
    const open = !!document.getElementById('ymp-only')?.matches(':popover-open');
    if (pos.q || open) everyone(pos.q);
    // числа остальных статусов узнаём после самой таблицы, не мешая ей открыться
    if (all.length && !lately && Date.now() - counted > 6e5) { counted = Date.now(); const o = own; setTimeout(() => { if (o === own && kit.st.on) sorted(); }, 400); }
    const sum = tally(cur), some = (v) => sum.of[v] ?? (open ? '…' : null);
    // число игр: на каждом статусе своё, а когда работает «Фильтр», ещё и внутри него
    const key = [pos.q, pos.f].join('|'), whole = crew(pos.q, pos.f), much = active && whole && (!mix || cats?.by) ? whole.filter(fits).length : undefined;
    const mark = (n, k, v) => { if (n && n.dataset[k] !== v) n.dataset[k] = v; };
    // ширину плашки задаёт число без поиска: пока ищут, кнопки стоят на месте
    const digits = (n) => String(Math.min(3, String(n ?? 10).length));
    for (const x of segs) { const n = sum.of[x.v]; if (n !== undefined || pos.q) mark(x.box, 'ympN', String(n ?? '')); mark(x.box, 'ympD', digits(told[x.v] ?? n)); }
    mark(tap, 'ympD', digits(told[''] ?? sum.of['']));
    if (much !== undefined) mark(tap, 'ympN', String(much));
    mark(tap, 'ympDot', much === undefined ? '0' : '1');
    pop('ymp-only', T('Какие игры показывать'), [JSON.stringify([count, sum]), open, broken, [...must], on, one.map((x) => x.name), ready, fail, active, blocked].join('|'), 'left', () => [
      h('div', { class: 'ymp-found', role: 'status' }, h('b', {}, sum.now ?? '…'), sum.all === null ? null : T`из ${sum.all} ${C.plural(sum.all, T('игры'), T('игр'), T('игр'))}`),
      ...(one.length ? [h('span', { class: 'ymp-setname' }, T('Статус')), ...one.filter((x) => x.v !== FIX || (!blocked && (broken || sum.of[FIX] || on.includes(FIX)))).map((x) => line('s' + x.v, x.name, on.includes(x.v), false, some(x.v), () => { set(blocked ? [x.v] : stat.all.filter((v) => (v === x.v ? !on.includes(v) : on.includes(v)))); remember(); }))] : []),
      ...(keys.length ? [h('span', { class: 'ymp-setname' }, T('Где сейчас идёт')), ...keys.map((k) => line(k, SHOW[k], must.has(k), !count[k] && !must.has(k), count[k] || ready ? count[k] : fail ? '—' : '…', () => { must.delete(k) || must.add(k); kit.again(); remember(); }))] : []),
      ...(fail ? [btn({ class: 'ymp-opt', 'data-k': 'oagain', onclick: () => { own.halt = 0; kit.again(); } }, T('Загрузилось не всё, повторить'))] : []),
      btn({ class: 'ymp-opt ymp-clear', 'data-k': 'oclear', disabled: !active, onclick: () => { must.clear(); set(usual ? [usual] : []); kit.set({ pick: null }); } }, T('Сбросить'))]);
    const menu = document.getElementById('ymp-only');
    if (!menu.ympTap) { menu.ympTap = true; menu.addEventListener('toggle', (e) => { if (e.newState === 'open') { sorted(); revive(); again(); } }); }
  }

  // ---------- тесты для отметок на графиках ----------
  async function tests(id) {
    const ask = (k) => get(KINDS[k].api, { game: id, ...KINDS[k].ask }).then((j) => list(j.experiments)).catch(() => []), [media, build] = await Promise.all([ask('media'), ask('build')]);
    return [...media.filter((e) => e.started).map((e) => ({ start: iso(e.started), end: iso(e.stopped), label: T('A/B-тест креативов') })),
      ...build.filter((e) => e.created && !DRAFT.test(e.status)).map((e) => ({ start: iso(e.created), end: '', label: T`Создан A/B-тест сборки${e.title ? ` «${e.title}»` : ''}` }))].filter((e) => e.start);
  }

  Object.defineProperty(window, '__ympTable', { value: { sync, bell, seen, wire, tests, reviews, plus, newRev, wants: (id) => shown(id) }, configurable: true });
})();
