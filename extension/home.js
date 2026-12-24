// Страницы вне игры и настройки.
// Шестерёнка в шапке: тема, оформление, показ дохода; есть на каждой странице консоли и в «Виде Яндекса».
// Страница «Игры»: доход из раздела «Финансы» маленьким блоком справа от фильтров и отдельным столбцом у каждой игры, по нажатию раскрываются месяцы.
(function () {
  'use strict';
  if (window.__ympOn) return;
  const NAV = window.__ympNav, TABLE = window.__ympTable, nativeFetch = window.fetch;
  const GEAR = 'M7.2 2h1.6a.2.2 0 0 1 .2.2c0 1.8 2 2.94 3.52 2.03a.2.2 0 0 1 .27.08l.8 1.38a.2.2 0 0 1-.07.27c-1.57.91-1.57 3.17 0 4.08a.2.2 0 0 1 .07.27l-.8 1.38a.2.2 0 0 1-.27.08C10.96 10.86 9 12 9 13.8a.2.2 0 0 1-.2.2H7.2a.2.2 0 0 1-.2-.2c0-1.8-2-2.94-3.52-2.03a.2.2 0 0 1-.27-.08l-.8-1.38a.2.2 0 0 1 .07-.27c1.57-.91 1.57-3.17 0-4.08a.2.2 0 0 1-.07-.27l.8-1.38a.2.2 0 0 1 .27-.08C5.04 5.14 7 4 7 2.2c0-.11.09-.2.2-.2ZM8 9.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8Z';
  const EYE = 'M1.5 8S3.8 3.5 8 3.5 14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8ZM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', EYE_OFF = EYE + 'M2.5 13.5l11-11';
  const SPANS = [[1, 'Месяц'], [3, '3 месяца'], [12, 'Год']];
  const NB = '\u00a0', MASK = '•••';
  let kit = null, h, btn;

  // ---------- доход: тот же адрес, что у раздела «Финансы», только чтение ----------
  let sess = null;                 // адрес и заголовки последнего запроса страницы, без них консоль не отвечает
  let money = blank();
  let pick = null;                 // месяц, выбранный на графике; живёт до перезагрузки
  function blank() { return { state: '', list: [], by: new Map(), busy: new Set(), old: new Set(), at: 0 }; }
  function seen({ q, headers }) {
    const org = q.get('organization');
    if (sess && sess.org !== org) { money = blank(); pick = null; }   // другая организация: чужие суммы убираем
    sess = { org, q, headers };
  }
  // Прошлые месяцы не меняются, поэтому храним их в браузере и показываем сразу. Текущий просим при каждом открытии,
  // недавно закончившийся сверяем раз в день, остальные раз в месяц.
  const STORE = 'ymp-income-1', DAY = 864e5;
  const disk = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
  const keep = (org, rec) => { const all = disk(); if (rec) all[org] = rec; else delete all[org]; try { localStorage.setItem(STORE, JSON.stringify(all)); } catch { /* нет места */ } };
  function recall(m) {
    const rec = disk()[m.org];
    if (!Array.isArray(rec?.list) || !rec.list.length) return;
    m.list = rec.list; m.state = 'ready'; if (rec.days?.day === today()) m.days = rec.days;
    // до версии 4.11 у игры хранилась одна сумма без рекламы и покупок: показываем её и просим месяц заново
    for (const [p, g] of Object.entries(rec.months || {})) m.by.set(p, g.games.some((x) => !Array.isArray(x[1])) ? { ...g, at: 0, games: new Map(g.games.map(([id, v]) => [id, [].concat(v)])) } : { ...g, games: new Map(g.games) });
  }
  function remember(m) {
    const months = {};
    for (const p of m.list) { const g = m.by.get(p); if (g) months[p] = { ...g, games: [...g.games] }; }
    keep(m.org, { list: m.list, months, ...(m.days?.at ? { days: m.days } : {}) });
  }
  function isOld(p, g) {
    const end = Date.UTC(+p.slice(0, 4), +p.slice(5), 1), age = Date.now() - g.at;
    return g.at < end || age > (g.at < end + 10 * DAY ? DAY : 30 * DAY);
  }
  async function ask(extra) {
    const s = sess, u = new URL('/console/api/finance/income', location.origin);
    for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
    for (const k of ['lang', 'context', 'organization']) if (s.q.get(k)) u.searchParams.set(k, s.q.get(k));
    const res = await nativeFetch.call(window, u.href, { headers: s.headers, credentials: 'same-origin' });
    if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
    return res.json();
  }
  async function month(period, first) {
    const j = first || await ask({ period, page: 1 }), inc = j.income || {}, p = inc.pagination || {}, rows = [...(inc.rows || [])];
    for (let page = 2; page <= Math.ceil((p.totalItems || 0) / (p.pageSize || 10)); page++) rows.push(...((await ask({ period, page })).income?.rows || []));
    const add = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
    return { at: Date.now(), total: inc.totalEstimatedIncome?.value ?? add('estimatedIncome'), ads: add('advertising'), iap: add('iap'), games: new Map(rows.map((r) => [String(r.id), [r.estimatedIncome || 0, r.advertising || 0, r.iap || 0]])) };
  }
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function load() {
    const m = money = { ...blank(), org: sess.org, by: money.by, list: money.list, days: money.days, state: money.list.length ? 'ready' : 'wait', at: Date.now() };
    if (!m.list.length) recall(m);
    const again = () => { if (m === money) kit.again(); };
    let first = null, why = 0;
    for (let k = 0; k < 3 && !first; k++) {
      if (k) await wait(1500 * k);
      if (m !== money) return;
      first = await ask({}).catch((e) => { why = e.status; return null; });
      if (why === 403 || why === 404) break;
    }
    if (m !== money) return;
    const list = (first?.filters?.estimatedIncome?.period?.options || []).map((x) => x.value).filter((x) => /^\d{4}-\d\d$/.test(x)).sort().reverse();
    // нет прав или доход не положен: страница остаётся просто списком игр
    if (first ? !list.length : why === 403 || why === 404) keep(m.org, null);
    if (!list.length) { m.stuck = !first; m.state = first || why === 403 || why === 404 ? 'none' : m.list.length ? 'ready' : 'fail'; again(); return; }
    m.by = new Map(m.by); m.list = list; m.state = 'ready';
    m.old = new Set(list.slice(1).filter((p) => m.by.get(p) && isOld(p, m.by.get(p))));
    one(m, first.income?.period || list[0], first);
    again();
  }
  async function one(m, p, first) {
    if (m.busy.has(p)) return;
    m.busy.add(p); m.old.delete(p);
    let got = null;
    for (let k = 0; k < 3 && !got; k++) {      // отдельный месяц консоль иногда не отдаёт с первого раза
      if (k) await wait(1500 * k);
      got = await month(p, k ? null : first).catch(() => null);
    }
    m.busy.delete(p);
    if (got || !m.by.has(p)) m.by.set(p, got);     // null: консоль не ответила
    if (!got && !first && m.by.get(p)) m.stuck ||= p === m.list[0];
    if (got) remember(m);
    if (m === money) kit.again();
  }
  // сначала выбранный месяц, за ним остальные для графика
  function pull(first = chosen()) {
    for (const p of [...first, ...money.list]) if ((!money.by.has(p) || money.old.has(p)) && money.busy.size < 3) one(money, p);
  }

  // Доход по дням «Финансы» не отдают, он есть только в метриках каждой игры: складываем игры, которые что-то приносили в последние месяцы.
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date());
  const back = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * DAY).toISOString().slice(0, 10);
  async function daily(game, from, to) {
    const s = sess, u = new URL('/console/api/game-metrics/charts', location.origin);
    for (const [k, v] of Object.entries({ game, tab: 'adv', dateFrom: from, dateTo: to, device: '__total__', country: '__total__', chartIds: 'purchase_amount' })) u.searchParams.set(k, v);
    for (const k of ['lang', 'context', 'organization']) if (s.q.get(k)) u.searchParams.set(k, s.q.get(k));
    const res = await nativeFetch.call(window, u.href, { headers: s.headers, credentials: 'same-origin' });
    if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
    const chart = (await res.json()).charts.find((c) => c.id === 'purchase_amount'), out = {}; let ad = '';
    for (const l of chart?.series || []) if (['adv', 'inapp'].includes(l.id)) for (const p of l.points || []) if (p.y !== null) { const d = String(p.x).slice(0, 10); out[d] = (out[d] || 0) + p.y; if (l.id === 'adv' && d > ad) ad = d; }
    return Object.defineProperty(out, 'ad', { value: ad });
  }
  // Для столбца «Рост за неделю» хватает сверки раз в три часа, раскрытой панели нужны свежие «Сегодня» и «Вчера»
  async function days(often) {
    const m = money, day = today(), had = m.days;
    if (m.asking || m.busy.size || (had?.day === day && had.v === 2 && Date.now() - had.at < (often || had.lost || !Object.keys(had.sum).length ? 12e5 : 108e5))) return;
    const ids = new Set(m.list.slice(0, 3).flatMap((p) => [...(m.by.get(p)?.games || [])].filter(([, v]) => v[0] > 0).map(([id]) => id)));
    if (!ids.size) return;
    m.asking = true;
    const todo = [...ids], sum = {}, games = {}; let lost = 0, ad = '';
    const work = async () => {
      for (let id; m === money && (id = todo.shift());) {
        let got = null;
        for (let k = 0; k < 2 && !got; k++) { if (k) await wait(1500); got = await daily(id, back(day, 22), day).catch((e) => (e.status === 403 || e.status === 404 ? { none: true } : null)); if (got && !k && !Object.keys(got).length) got = null; }
        // пустой ответ бывает, пока консоль считает: переспросили один раз; снова пусто, значит, данных нет
        if (got?.none) got = {};
        if (got) { games[id] = got; if (got.ad > ad) ad = got.ad; for (const [d, v] of Object.entries(got)) sum[d] = (sum[d] || 0) + v; } else lost++;
      }
    };
    await Promise.all([work(), work(), work()]);
    m.asking = false;
    if (m !== money) return;
    // не ответила ни одна игра: оставляем прежние числа и пробуем снова через 20 минут
    const stale = lost === ids.size && had?.day === day;
    m.days = { v: 2, day, at: Date.now(), sum: stale ? had.sum : sum, games: (stale && had.games) || games, ad: stale ? had.ad : ad, lost };
    if (lost < ids.size) remember(m);
    kit.again();
  }
  // Консоль считает доход по дням с опозданием, обычно дня на три: берём последний день, который у неё уже есть.
  // Смотрим на рекламу: одна свежая покупка не значит, что день посчитан целиком
  const lastDay = (d) => { const now = today(); if (d.ad && d.ad < now) return d.ad; for (let n = 1; n <= 8; n++) if (d.sum[back(now, n)] !== undefined) return back(now, n); return ''; };
  // Последние семь посчитанных дней против семи предыдущих. Сегодняшний день неполный, поэтому не участвует.
  function week(id) {
    const d = money.days?.day === today() ? money.days : null;
    if (!d?.games) return null;
    const end = lastDay(d), g = d.games[id];
    if (!end || !g) return { none: true, lost: !!d.lost };
    const add = (from) => Array.from({ length: 7 }, (_, i) => g[back(end, from + i)] || 0).reduce((a, v) => a + v, 0);
    return { now: add(0), was: add(7), from: back(end, 6), end };
  }
  function daysRow() {
    const d = money.days?.day === today() ? money.days : null;
    if (!d && !money.asking && !money.busy.size) return null;
    const now = today(), end = d ? (d.ad === now ? now : lastDay(d)) : now;
    if (!end) return null;
    const one = (day, hint) => { const v = d?.sum[day], name = !d ? 'По дням' : day === now ? 'Сегодня' : day === back(now, 1) ? 'Вчера' : dm(day); return h('span', { title: v === undefined && d ? 'В этот день дохода не было' : hint + (d?.lost ? '. Часть игр не ответила, сумма неполная' : '') }, name + ' ', !d ? h('span', { class: 'ymp-bone w0' }) : h('b', {}, v === undefined ? '—' : rub(v))); };
    return h('div', { class: 'ymp-mparts ymp-mdays' }, one(end, end === now ? 'Все игры, с начала дня. Число ещё растёт' : 'Все игры. Последний день, который консоль уже посчитала'), d ? one(back(end, 1), 'Все игры, днём раньше') : null);
  }

  // ---------- числа и месяцы ----------
  const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  const rub = (v) => (kit.st.hide ? MASK : v > 0 && v < 1 ? 'меньше 1' : nf.format(v)) + NB + '₽';
  const date = (p) => new Date(p + '-01T00:00:00Z');
  const names = (o) => { const f = new Intl.DateTimeFormat('ru-RU', { ...o, timeZone: 'UTC' }); return (p) => f.format(date(p)).replace(/\sг\.$/, '').replace('.', ''); };
  const long = names({ month: 'long' }), short = names({ month: 'short' });
  const full = (p) => long(p) + NB + p.slice(0, 4);
  const TO = ['январю', 'февралю', 'марту', 'апрелю', 'маю', 'июню', 'июлю', 'августу', 'сентябрю', 'октябрю', 'ноябрю', 'декабрю'];
  const OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const thisMonth = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit' }).format(new Date());
  const big = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });
  function chosen() {
    const { list } = money, n = kit.st.span;
    if (n > 1) return list.slice(0, n);
    return [list.includes(pick) ? pick : list[0]];
  }
  function sumOf(ps) {
    const got = ps.map((p) => money.by.get(p));
    if (got.includes(undefined)) return { wait: true };
    const ok = got.filter(Boolean), games = new Map();
    for (const g of ok) for (const [id, v] of g.games) games.set(id, (games.get(id) || 0) + v[0]);
    const add = (k) => ok.reduce((a, g) => a + g[k], 0);
    return { total: add('total'), ads: add('ads'), iap: add('iap'), games, lost: got.length - ok.length };
  }

  // ---------- панель дохода ----------
  const eye = () => { const off = kit.st.hide, name = off ? 'Показать доход' : 'Скрыть доход';
    return btn({ class: 'ymp-icon ymp-eye', 'aria-label': name, title: off ? name : name + ', например для снимка экрана', 'data-k': 'eye', onclick: () => kit.set({ hide: !off }) }, NAV.icon(off ? EYE_OFF : EYE)); };
  const barsOf = () => { const list = [...money.list].reverse(), max = Math.max(1, ...list.map((p) => money.by.get(p)?.total || 0)); return list.map((p) => ({ p, g: money.by.get(p), part: kit.st.hide ? 0 : (money.by.get(p)?.total || 0) / max })); };
  // свёрнутый вид: стоит справа в строке с фильтрами, вместо подписи к кнопке крошечный график по месяцам
  function chip(ps, s) {
    const { st, set } = kit, turn = () => set({ months: !st.months });
    const box = h('div', { class: 'ymp ymp-money', role: 'group', 'aria-label': 'Доход' });
    if (money.state !== 'ready') {
      box.append(...(money.state === 'fail' ? [h('span', { class: 'ymp-mut' }, 'Доход не загрузился'), btn({ class: 'ymp-link', 'data-k': 'again', onclick: () => { load(); kit.again(); } }, 'Повторить')] : [h('span', { class: 'ymp-mut' }, 'Доход'), h('span', { class: 'ymp-bone w1' })]));
      return box;
    }
    const p = ps[0], when = ps.length > 3 ? 'год' : ps.length > 1 ? '3 месяца' : p.slice(0, 4) === money.list[0].slice(0, 4) ? long(p) : full(p);
    const none = !s.wait && s.lost === ps.length;
    const mini = kit.s('svg', { class: 'ymp-mini', width: 63, height: 18, 'aria-hidden': 'true' }, barsOf().slice(-13).map((x, i) => { const y = Math.max(3, Math.round(x.part * 18)); return kit.s('rect', { x: i * 5, y: 18 - y, width: 3, height: y, rx: 1, class: ps.includes(x.p) ? 'on' : null }); }));
    box.append(h('span', { class: 'ymp-mut' }, 'Доход за ' + when),
      h('b', { class: 'ymp-sum', title: s.lost ? 'Консоль отдала не все месяцы' : null }, s.wait ? h('span', { class: 'ymp-bone w1' }) : none ? '—' : rub(s.total)), eye(), ...(s.lost && !none ? [h('span', { class: 'ymp-mut' }, 'неполный')] : money.stuck ? [h('span', { class: 'ymp-mut', title: 'Консоль сейчас не отвечает, показана сумма с прошлого раза' }, 'не обновлён')] : []),
      btn({ class: 'ymp-fold', 'aria-expanded': String(st.months), 'aria-label': 'Доход по месяцам', title: 'По месяцам', 'data-k': 'fold', onclick: turn }, mini, NAV.icon('M3.5 6 8 10.5 12.5 6')));
    box.addEventListener('click', (e) => { if (!e.target.closest('button')) turn(); });
    return box;
  }
  // строка под суммой: плюс или минус к прошлому месяцу. Незаконченный месяц с целым не сравниваем, показываем долю
  function note(ps, s) {
    const { list, by } = money, p = ps[0], now = thisMonth();
    if (kit.st.hide) return 'Суммы скрыты';
    if (s.lost) return 'Консоль отдала не все месяцы, сумма неполная';
    if (ps.length > 1) {
      const done = ps.filter((x) => x !== now), avg = done.reduce((a, x) => a + (by.get(x)?.total || 0), 0) / (done.length || 1);
      return `В среднем ${rub(avg)} в месяц` + (done.length < ps.length ? `, не считая ${OF[date(now).getUTCMonth()]}` : '');
    }
    const q = list[list.indexOf(p) + 1], old = q && by.get(q);
    if (!old?.total) return p === now ? 'Месяц ещё идёт' : '';
    const k = s.total / old.total, r = Math.round(Math.abs(k - 1) * 100);
    if (p === now) return `Месяц ещё идёт, пока ${nf.format(k * 100)}% от ${OF[date(q).getUTCMonth()]}`;
    return [h('span', { class: 'ymp-d', 'data-tone': r ? Math.sign(k - 1) : 0 }, r ? (k > 1 ? '+' : '−') + nf.format(r) + '%' : 'столько же'), ` к ${TO[date(q).getUTCMonth()]}, было ${rub(old.total)}`];
  }
  // раскрытый вид: выбранный месяц подробно и все месяцы столбиками; выбор действует и на список игр ниже
  function months(ps, s) {
    const { st, set, seg } = kit, at = money.list.indexOf(ps[0]), end = ps[ps.length - 1];
    const step = (d, name, path) => btn({ class: 'ymp-icon', 'aria-label': name, title: name, 'data-k': 'st' + d, disabled: !money.list[at + d], onclick: () => { pick = money.list[at + d]; kit.again(); } }, NAV.icon(path));
    const title = ps.length > 1 ? `${ps[0].slice(0, 4) === end.slice(0, 4) ? long(end) : full(end)} – ${full(ps[0])}` : full(ps[0]);
    return h('section', { class: 'ymp ymp-card ymp-year', 'aria-label': 'Доход по месяцам' },
      h('div', { class: 'ymp-mwhen' }, h('span', {}, 'Доход за ' + title), ps.length > 1 ? null : [step(1, 'Предыдущий месяц', 'M10 3.5 5.5 8l4.5 4.5'), step(-1, 'Следующий месяц', 'M6 3.5 10.5 8 6 12.5')]),
      h('div', { class: 'ymp-mhead' }, btn({ class: 'ymp-link', 'data-k': 'fin', onclick: () => document.querySelector('[data-qa="nav-finance"]')?.click() }, 'Документы и выгрузка'),
        seg('Период', SPANS, (v) => st.span === v, 'sp', (v) => { pick = null; set({ span: v }); })),
      h('div', { class: 'ymp-msum' },
        h('div', { class: 'ymp-mbig' }, s.wait ? h('span', { class: 'ymp-bone w2' }) : s.lost === ps.length ? '—' : rub(s.total)),
        h('p', {}, s.wait ? 'Загружаю остальные месяцы…' : note(ps, s)),
        h('div', { class: 'ymp-mparts' }, s.wait ? null : [h('span', {}, 'Реклама ', h('b', {}, rub(s.ads))), h('span', {}, 'Покупки ', h('b', {}, rub(s.iap)))]),
        daysRow()),
      h('div', { class: 'ymp-months' }, barsOf().map(({ p, g, part }, i) => {
        const bar = h('i'); bar.style.height = `max(3px, ${(part * 100).toFixed(1)}%)`;
        return btn({ class: 'ymp-month', 'aria-pressed': String(ps.includes(p)), 'aria-label': `${full(p)}: ${g ? rub(g.total) : g === null ? 'консоль не ответила' : 'загружается'}`, title: g ? `Весь доход за ${full(p)}: ${rub(g.total)}` : null, 'data-k': 'm' + p, onclick: () => { if (g === null) money.by.delete(p); pick = p; set({ span: 1 }); } },
          h('span', { class: 'ymp-col' }, h('span', { class: 'ymp-mval' }, g ? (st.hide ? '' : g.total >= 1e6 ? big.format(g.total) : nf.format(g.total)) : g === null ? '—' : ''), bar),
          h('span', { class: 'ymp-mname' }, short(p)), h('span', { class: 'ymp-myear' }, !i || p.endsWith('-01') ? p.slice(0, 4) : ''));
      })));
  }

  // ---------- доход одной игры по месяцам: на её панели управления и в разделе «Монетизация» ----------
  const IN = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
  const fresh = () => { if (sess && (!money.state || (money.state === 'ready' && Date.now() - money.at > 18e5))) load(); };
  let mine = {};                   // { game, p }: месяц, выбранный у этой игры
  // true: суммы есть или вот-вот придут; false: консоль их не отдаёт, показываем доход из метрик
  function earning() { return !!sess && !['none', 'fail'].includes(money.state); }
  function earn(slot, game, k, large) {
    kit = k; ({ h, btn } = k);
    fresh();
    if (money.state !== 'ready') { if (slot.dataset.sig !== 'wait') { slot.dataset.sig = 'wait'; slot.replaceChildren(h('span', { class: 'ymp-bone w2' })); } return; }
    const { list, by } = money, p = mine.game === game && list.includes(mine.p) ? mine.p : list[0], i = list.indexOf(p), q = list[i + 1];
    pull([p, q].filter(Boolean));
    const of = (x) => (by.get(x) ? by.get(x).games.get(game) || [0, 0, 0] : by.get(x));   // нет строки: игра в этом месяце ничего не принесла
    const sig = [game, p, kit.st.hide, large, ...list.map((x) => of(x) ?? typeof of(x))].join('|');
    if (slot.dataset.sig === sig) return;
    slot.dataset.sig = sig;
    const focus = slot.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const v = of(p), was = q && of(q), running = p === thisMonth(), choose = (x) => { mine = { game, p: x }; if (by.get(x) === null) by.delete(x); kit.again(); };
    const step = (d, name, path) => btn({ class: 'ymp-icon', 'aria-label': name, title: name, 'data-k': 'es' + d, disabled: !list[i + d], onclick: () => choose(list[i + d]) }, NAV.icon(path));
    const r = v && was?.[0] ? v[0] / was[0] - 1 : null, whole = r === null ? 0 : Math.round(Math.abs(r) * 100);
    const under = !v || !was?.[0] ? '' : running ? `в ${IN[date(q).getUTCMonth()]} ${rub(was[0])}`
      : [kit.st.hide ? null : h('span', { class: 'ymp-d', 'data-tone': whole ? Math.sign(r) : 0 }, whole ? (r > 0 ? '+' : '−') + nf.format(whole) + '%' : 'столько же'), ` в ${IN[date(q).getUTCMonth()]} ${rub(was[0])}`];
    const shown = [...list].reverse(), max = Math.max(1, ...shown.map((x) => of(x)?.[0] || 0));
    slot.classList.toggle('ymp-wide', !!large);
    slot.replaceChildren(
      h('div', { class: 'ymp-esum' },
        h('div', { class: 'ymp-mwhen' }, h('span', {}, 'Доход за ' + (p.slice(0, 4) === list[0].slice(0, 4) ? long(p) : full(p))), step(1, 'Предыдущий месяц', 'M10 3.5 5.5 8l4.5 4.5'), step(-1, 'Следующий месяц', 'M6 3.5 10.5 8 6 12.5')),
        h('div', { class: 'ymp-ebig' }, v ? rub(v[0]) : v === null ? '—' : h('span', { class: 'ymp-bone w1' })),
        h('p', { class: 'ymp-mut' }, v === null ? 'консоль не ответила' : under),
        large && v?.length > 1 ? h('div', { class: 'ymp-mparts' }, h('span', {}, 'Реклама ', h('b', {}, rub(v[1]))), h('span', {}, 'Покупки ', h('b', {}, rub(v[2])))) : null),
      h('div', { class: 'ymp-months' }, shown.map((x, n) => {
        const g = of(x), bar = h('i'), part = kit.st.hide ? 0 : (g?.[0] || 0) / max;
        bar.style.height = `max(3px, ${(part * 100).toFixed(1)}%)`;
        const text = g ? rub(g[0]) : g === null ? 'консоль не ответила' : 'загружается';
        return btn({ class: 'ymp-month', 'aria-pressed': String(x === p), 'aria-label': `${full(x)}: ${text}`, title: large ? null : `${full(x)}: ${text}`, 'data-k': 'e' + x, onclick: () => choose(x) },
          h('span', { class: 'ymp-col' }, large ? h('span', { class: 'ymp-mval' }, g && !kit.st.hide ? (g[0] >= 1e6 ? big.format(g[0]) : nf.format(g[0])) : '') : null, bar),
          h('span', { class: 'ymp-mname' }, large ? short(x) : short(x).slice(0, 1)),
          large ? h('span', { class: 'ymp-myear' }, !n || x.endsWith('-01') ? x.slice(0, 4) : '') : null);
      })));
    if (focus) slot.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  }

  // ---------- столбец дохода в списке игр: сам список собирает table.js ----------
  const dm = (d) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')).replace('.', '');
  const rise = (id) => { const w = week(id); return !w || w.none || (!w.now && !w.was) ? null : w.was ? w.now / w.was - 1 : Infinity; };
  function weekCell(id) {
    const w = week(id), r = rise(id);
    if (!w) return h('span', { class: 'ymp-mut', title: money.asking || money.busy.size ? 'Загружается' : null }, '…');
    if (r === null) return h('span', { class: 'ymp-mut', title: w.none ? 'Консоль не отдала доход по дням' : 'За две недели дохода не было' }, '—');
    const p = Math.round(Math.abs(r) * 100), title = `${dm(w.from)} – ${dm(w.end)}: ${rub(w.now)}, неделей раньше ${rub(w.was)}`;
    if (kit.st.hide) return h('span', { class: 'ymp-mut', title: 'Доход скрыт' }, MASK);
    return h('span', { class: 'ymp-d', 'data-tone': p ? Math.sign(r) : 0, title }, r === Infinity ? '+' + rub(w.now) : r >= 9.995 ? '×' + nf.format(r + 1) : p ? (r > 0 ? '+' : '−') + p + '%' : '0%');
  }
  function cells(s) {
    const sum = s.wait ? 0 : [...s.games.values()].reduce((a, v) => a + v, 0), hide = kit.st.hide, of = (id) => s.games.get(id) || 0;
    return {
      sum: s, week: weekCell, grow: rise, weekSum: (id) => week(id)?.now ?? null, weekWait: !money.days?.games, weekSig: (id) => [kit.st.hide, money.asking, money.days?.at, JSON.stringify(week(id))].join('|'), incomeSig: (id) => [hide, s.wait || [of(id), sum]].join('|'),
      income(id) {
        const v = s.wait ? null : of(id), part = v && sum ? (v / sum) * 100 : 0;
        return v === null ? h('span', { class: 'ymp-mut' }, '…') : [h('span', { class: v ? 'ymp-inc-v' : 'ymp-mut' }, v || hide ? rub(v) : '—'), part && !hide ? h('span', { class: 'ymp-mut' }, part < 1 ? 'меньше 1%' : nf.format(part) + '%') : null];
      }
    };
  }

  // ---------- настройки ----------
  function settings() {
    const { st, set } = kit, G = window.__ympGuard, body = document.body;
    // без кнопки настроек расширение не выключить: если место в шапке не нашлось, она стоит в углу страницы
    const bar = document.querySelector('.topbar .header-actions') || document.querySelector('.topbar') || (performance.now() > 6000 && document.querySelector('body.g-root main') ? body : null);
    if (!bar) { document.querySelector('.ymp-pop')?.remove(); return; }
    const dark = body.classList.contains('g-root_theme_dark');
    const me = bar.querySelector('[data-qa="account-menu"]'), own = me?.parentElement === bar;
    let b = document.querySelector('.ymp-gear');
    if (!b) b = btn({ class: 'ymp ymp-icon ymp-gear', 'aria-label': 'Настройки', title: 'Настройки: тема, оформление, доход', 'data-k': 'gear', popovertarget: 'ymp-pop' }, NAV.icon(GEAR));
    // консоль дорисовывает кнопки позже нас, поэтому место проверяем каждый раз
    if (own ? b.nextElementSibling !== me : bar.lastElementChild !== b) { if (own) me.before(b); else bar.append(b); }
    b.classList.toggle('ymp-corner', bar === body);
    const fell = G.list();
    b.toggleAttribute('data-ymp-fell', fell.length > 0);
    let pop = document.getElementById('ymp-pop');
    if (!pop) {
      pop = h('div', { class: 'ymp ymp-pop', id: 'ymp-pop', popover: 'auto', role: 'dialog', 'aria-label': 'Настройки' });
      pop.addEventListener('beforetoggle', () => {
        const r = document.querySelector('.ymp-gear')?.getBoundingClientRect();
        if (r) { pop.style.top = (r.bottom > innerHeight - 340 ? Math.max(8, r.top - 348) : r.bottom + 8) + 'px'; pop.style.right = Math.max(8, document.body.getBoundingClientRect().right - r.right) + 'px'; }
      });
      body.append(pop);
    }
    const theme = st.theme || (dark ? 'dark' : 'light'), sig = [st.on, dark, theme, st.hide, fell.join()].join('|');
    if (pop.dataset.sig === sig) return;
    pop.dataset.sig = sig;
    const group = (label, key, now, list, fn) => h('div', { class: 'ymp-set', role: 'group', 'aria-label': label }, h('span', { class: 'ymp-setname' }, label), h('div', { class: 'ymp-tiles' }, list.map(([v, name, pic]) =>
      btn({ class: 'ymp-tile', 'aria-pressed': String(v === now), 'data-k': key + v, onclick: () => fn(v) }, h('span', { class: 'ymp-pic' }, pic), h('span', { class: 'ymp-tname' }, name)))));
    pop.replaceChildren(
      group('Тема', 'th', theme, [['auto', 'Как в системе', mini('auto')], ['light', 'Светлая', mini('light')], ['dark', 'Тёмная', mini('dark')]], (v) => set({ theme: v })),
      group('Оформление', 'on', st.on, [[true, 'Новое', look(true, dark)], [false, 'Яндекс', look(false, dark)]], (v) => set({ on: v })),
      group('Доход', 'hd', st.hide, [[false, 'Виден', sum(false)], [true, 'Скрыт', sum(true)]], (v) => set({ hide: v })),
      fell.length ? h('div', { class: 'ymp-fell' }, h('b', {}, 'Яндекс обновил консоль'), h('span', { class: 'ymp-mut' }, 'Пока в его виде: ' + fell.join(', ')), btn({ 'data-k': 'refit', onclick: () => { G.forget(); kit.again(); } }, 'Проверить снова')) : '');
  }
  // Картинки вариантов: уменьшенная страница, чтобы выбор был понятен без чтения.
  const PAINT = { light: { bg: '#fbfbfb', top: '#ffffff', line: '#e2e2e2', card: '#e9e9e9', ink: '#b9b9b9', acc: '#3a74d0' }, dark: { bg: '#191919', top: '#242424', line: '#383838', card: '#333333', ink: '#6e6e6e', acc: '#6a98ee' } };
  const rect = (x, y, width, height, fill, rx, more) => kit.s('rect', { x, y, width, height, fill, rx: rx ?? 1.5, ...more });
  const pic = (kids, box) => kit.s('svg', { viewBox: box || '0 0 96 60', 'aria-hidden': 'true', ...(box ? {} : { width: 96, height: 60 }) }, kids);
  const half = (p) => [rect(0, 0, 96, 60, p.bg, 0), rect(0, 0, 96, 11, p.top, 0), rect(0, 11, 96, 1, p.line, 0), rect(6, 4, 12, 4, p.acc, 2), rect(6, 18, 14, 3, p.acc), rect(6, 25, 11, 3, p.ink), rect(6, 32, 13, 3, p.ink),
    rect(28, 18, 28, 14, p.card, 3), rect(61, 18, 28, 14, p.card, 3), rect(28, 37, 61, 17, p.card, 3), kit.s('path', { d: 'M33 49 42 44l8 3 10-6 9 4 14-3', fill: 'none', stroke: p.acc, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })];
  const mini = (v) => (v !== 'auto' ? pic(half(PAINT[v])) : pic([...half(PAINT.light), kit.s('svg', { x: 48, y: 0, width: 48, height: 60, viewBox: '48 0 48 60' }, half(PAINT.dark))]));
  const look = (fresh, dark) => {
    const p = PAINT[dark ? 'dark' : 'light'], edge = { stroke: p.ink, 'stroke-width': 1 };
    return pic(fresh ? [rect(0, 0, 96, 60, p.bg, 0), rect(0, 0, 96, 11, p.top, 0), rect(0, 11, 96, 1, p.line, 0), rect(34, 3.5, 28, 5, p.ink, 2.5), rect(6, 18, 26, 14, p.card, 4), rect(35, 18, 26, 14, p.card, 4), rect(64, 18, 26, 14, p.card, 4), rect(6, 37, 84, 17, p.card, 4)]
      : [rect(0, 0, 96, 60, p.top, 0), kit.s('circle', { cx: 9, cy: 7, r: 4, fill: '#fc3f1d' }), rect(17, 4, 14, 6, '#8fb8f5', 1), rect(35, 5.5, 12, 3, p.ink), rect(0, 14, 96, 1, p.ink, 0), rect(4, 20, 20, 6, '#8fb8f5', 1), rect(4, 30, 16, 3, p.ink), rect(4, 38, 18, 3, p.ink), rect(4, 46, 14, 3, p.ink),
        rect(30.5, 20.5, 28, 14, 'none', 1, edge), rect(63.5, 20.5, 28, 14, 'none', 1, edge), rect(30.5, 39.5, 61, 15, 'none', 1, edge)]);
  };
  const sum = (off) => h('span', { class: 'ymp-sumpic' }, NAV.icon(off ? EYE_OFF : EYE), h('b', {}, (off ? MASK : '125') + NB + '₽'));

  // Таблице игр даём те же настройки, но включённость у неё своя: её одну можно вернуть в вид Яндекса
  const kits = new WeakMap();
  function tableKit(k) {
    if (!kits.has(k)) kits.set(k, Object.create(k, { st: { value: Object.create(k.st, { on: { get: () => k.st.on && window.__ympGuard.ok('table') } }) } }));
    return kits.get(k);
  }
  function sync(k) {
    kit = k; ({ h, btn } = k);
    const { zone } = window.__ympGuard, tk = tableKit(k);
    zone('настройки', settings);
    const cells = zone('home', income);
    zone('table', () => TABLE.sync(tk, { on: tk.st.on, idle: !['', 'wait'].includes(money.state) && !money.busy.size, ...(cells || {}) }));
    if (cells && (k.st.months || TABLE.wants('week'))) days(k.st.months);
  }
  function income(able) {
    const k = kit, { st } = k;
    // «Финансы»: та же кнопка рядом с общей суммой
    const label = document.querySelector('[data-qa="finance-income-summary"] > .g-flex'), had = document.querySelector('.ymp-fin-eye');
    if (!label || !st.on) had?.remove();
    else if (had?.dataset.sig !== String(st.hide) || had.parentElement !== label) { had?.remove(); const b = eye(); b.classList.add('ymp', 'ymp-fin-eye'); b.dataset.sig = String(st.hide); label.append(b); }

    const page = document.querySelector('main .games-page'), row = page?.querySelector('.games-filters')?.parentElement, old = document.querySelector('.ymp-money');
    const on = !!(able && st.on && row && sess);
    if (on) fresh();
    const show = on && ['wait', 'ready', 'fail'].includes(money.state), got = show && money.state === 'ready';
    if (old && (!show || old.parentElement !== row)) old.remove();
    const year = document.querySelector('.games-page .ymp-year:not([data-bye])');
    if (year && !got) year.remove(); else if (year && !st.months) NAV.drop(year);
    if (got) pull();
    const ps = got ? chosen() : [], s = got ? sumOf(ps) : {};
    // график рисуем целиком, когда пришли все месяцы, чтобы кнопка под курсором не менялась на ходу
    if (show) k.place(row, '.ymp-money', [money.state, money.stuck, money.at, ...ps, s.wait, s.total, s.lost, st.hide, st.months, money.by.size >= money.list.length].join('|'), () => chip(ps, s), (n) => row.append(n));
    if (got && st.months) { document.querySelector('.ymp-year[data-bye]')?.remove(); const node = k.place(row.parentElement, '.ymp-year', [money.at, ...ps, money.by.size, sumOf(money.list.filter((p) => money.by.has(p))).total, st.hide, money.asking, money.days?.at, today()].join('|'), () => months(ps, s), (n) => row.after(n)); if (!year) NAV.grow(node); }
    return got ? cells(s) : null;
  }

  Object.defineProperty(window, '__ympHome', { value: { sync, seen, earn, earning, tableKit }, configurable: true });
})();
