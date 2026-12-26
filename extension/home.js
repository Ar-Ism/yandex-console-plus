// Страницы вне игры и настройки.
// Шестерёнка в шапке: тема, оформление, показ дохода; есть на каждой странице консоли и в «Виде Яндекса».
// Страница «Игры»: доход из раздела «Финансы» маленьким блоком справа от фильтров и отдельным столбцом у каждой игры, по нажатию раскрываются месяцы.
(function () {
  'use strict';
  if (window.__ympOn) return;
  const T = window.__ympT, NAV = window.__ympNav, TABLE = window.__ympTable, C = window.__ympCore, nativeFetch = window.fetch;
  const GEAR = 'M7.2 2h1.6a.2.2 0 0 1 .2.2c0 1.8 2 2.94 3.52 2.03a.2.2 0 0 1 .27.08l.8 1.38a.2.2 0 0 1-.07.27c-1.57.91-1.57 3.17 0 4.08a.2.2 0 0 1 .07.27l-.8 1.38a.2.2 0 0 1-.27.08C10.96 10.86 9 12 9 13.8a.2.2 0 0 1-.2.2H7.2a.2.2 0 0 1-.2-.2c0-1.8-2-2.94-3.52-2.03a.2.2 0 0 1-.27-.08l-.8-1.38a.2.2 0 0 1 .07-.27c1.57-.91 1.57-3.17 0-4.08a.2.2 0 0 1-.07-.27l.8-1.38a.2.2 0 0 1 .27-.08C5.04 5.14 7 4 7 2.2c0-.11.09-.2.2-.2ZM8 9.9a1.9 1.9 0 1 0 0-3.8 1.9 1.9 0 0 0 0 3.8Z';
  const EYE = 'M1.5 8S3.8 3.5 8 3.5 14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8ZM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', EYE_OFF = EYE + 'M2.5 13.5l11-11';
  const SPANS = [[1, T('Месяц')], [3, T('3 месяца')], [12, T('Год')]];
  const DAYS = [[1, T('Последний день')], [7, T('7 дней')], [14, T('14 дней')], [30, T('30 дней')], [90, T('90 дней')], ['month', T('Этот месяц')], ['last', T('Прошлый месяц')]];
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
    const chart = (await res.json()).charts.find((c) => c.id === 'purchase_amount'), out = {}, buy = {}; let ad = '';
    for (const l of chart?.series || []) if (['adv', 'inapp'].includes(l.id)) for (const p of l.points || []) if (p.y !== null) { const d = String(p.x).slice(0, 10); out[d] = (out[d] || 0) + p.y; if (l.id === 'inapp') buy[d] = p.y; else if (d > ad) ad = d; }
    return Object.defineProperties(out, { ad: { value: ad }, buy: { value: buy } });
  }
  // Для столбца «Рост за неделю» хватает сверки раз в три часа, раскрытой панели нужны свежие «Сегодня» и «Вчера»
  async function days(often) {
    const m = money, day = today(), had = m.days;
    if (m.asking || m.busy.size || (had?.day === day && had.v === 3 && Date.now() - had.at < (often || had.lost || !Object.keys(had.sum).length ? 12e5 : 108e5))) return;
    const ids = new Set(m.list.slice(0, 3).flatMap((p) => [...(m.by.get(p)?.games || [])].filter(([, v]) => v[0] > 0).map(([id]) => id)));
    if (!ids.size) return;
    m.asking = true;
    const todo = [...ids], sum = {}, games = {}, buys = {}; let lost = 0, ad = '';
    const work = async () => {
      for (let id; m === money && (id = todo.shift());) {
        let got = null;
        for (let k = 0; k < 2 && !got; k++) { if (k) await wait(1500); got = await daily(id, back(day, 22), day).catch((e) => (e.status === 403 || e.status === 404 ? { none: true } : null)); if (got && !k && !Object.keys(got).length) got = null; }
        // пустой ответ бывает, пока консоль считает: переспросили один раз; снова пусто, значит, данных нет
        if (got?.none) got = {};
        if (got) { games[id] = got; if (got.buy && Object.keys(got.buy).length) buys[id] = got.buy; if (got.ad > ad) ad = got.ad; for (const [d, v] of Object.entries(got)) sum[d] = (sum[d] || 0) + v; } else lost++;
      }
    };
    await Promise.all([work(), work(), work()]);
    m.asking = false;
    if (m !== money) return;
    // не ответила ни одна игра: оставляем прежние числа и пробуем снова через 20 минут
    const stale = lost === ids.size && had?.day === day;
    m.days = { v: 3, buys: (stale && had.buys) || buys, day, at: Date.now(), sum: stale ? had.sum : sum, games: (stale && had.games) || games, ad: stale ? had.ad : ad, lost };
    if (lost < ids.size) remember(m);
    kit.again();
  }
  // Консоль считает доход по дням с опозданием, обычно дня на три: берём последний день, который у неё уже есть.
  // Смотрим на рекламу: одна свежая покупка не значит, что день посчитан целиком
  const lastDay = (d) => { const now = today(); if (d.ad && d.ad < now) return d.ad; for (let n = 1; n <= 8; n++) if (d.sum[back(now, n)] !== undefined) return back(now, n); return ''; };
  // ---------- доход по дням за любой период ----------
  // Последние три недели уже есть у столбца «Рост за неделю». Более старые дни просим, только когда их хотят видеть, и только у игр,
  // которые в те месяцы что-то приносили. Прошлое не меняется, поэтому храним его в браузере и второй раз не спрашиваем.
  let hist = null, filling = null;       // hist: { org, g: { игра: { from, to, d: { день: [реклама, покупки] } } }, miss }
  const soft = () => { if (soft.on) return; soft.on = setTimeout(() => { soft.on = 0; kit.again(); }, 400); };
  function past() {
    if (hist?.org === money.org) return hist;
    const H = hist = { org: money.org, g: {}, miss: new Map(), ready: false, at: 0 };
    kit.store('readonly', (s) => s.get('days|' + H.org)).catch(() => null).then((x) => { if (x?.v === 1 && x.g) H.g = x.g; H.ready = true; if (H === hist) kit.again(); });
    return H;
  }
  const hoard = (H) => kit.store('readwrite', (s) => s.put({ v: 1, g: H.g }, 'days|' + H.org)).catch(() => {});
  function absorb(H, D) {
    if (H.at === D.at) return;
    H.at = D.at;
    const first = back(D.day, 22);
    for (const [id, got] of Object.entries(D.games)) {
      const had = H.g[id], joins = had && had.to >= back(first, 1), d = joins ? Object.fromEntries(Object.entries(had.d).filter(([x]) => x < first)) : {};
      for (const [x, v] of Object.entries(got)) { const buy = D.buys?.[id]?.[x] || 0; d[x] = [v - buy, buy]; }
      H.g[id] = { from: joins && had.from < first ? had.from : first, to: D.day, d };
    }
    hoard(H);
  }
  const monthsIn = (a, b) => money.list.filter((p) => p >= a.slice(0, 7) && p <= b.slice(0, 7));
  const earned = (id, a, b) => monthsIn(a, b).some((p) => money.by.get(p)?.games.get(id)?.[0] > 0);
  // каких дней каких игр не хватает: [игра, куски по порядку от уже известных дней]
  function gaps(H, from, to) {
    const out = [], ids = new Set(monthsIn(from, to).flatMap((p) => [...(money.by.get(p)?.games || [])].filter(([, v]) => v[0] > 0).map(([id]) => id)));
    for (const id of ids) {
      const e = H.g[id], parts = [];
      if (e && to > e.to && earned(id, back(e.to, -1), to)) parts.push([back(e.to, -1), to]);
      const top = e ? back(e.from, 1) : to;
      if (from <= top && earned(id, from, top)) for (let z = top; z >= from; z = back(z, 90)) parts.push([back(z, 89) < from ? from : back(z, 89), z]);
      if (parts.length) out.push([id, parts]);
    }
    return out;
  }
  async function dig(H, jobs) {
    const run = filling = { all: jobs.length, done: 0 }, here = () => run === filling && H === hist && kit.st.daily && !!document.querySelector('main .games-page');
    const work = async () => {
      for (let job; here() && (job = jobs.shift());) {
        const [id, parts] = job;
        for (const [a, b] of parts) {
          let got = null, blank = null;
          for (let k = 0; k < 3 && !got; k++) {
            if (k) await wait(1500 * k);
            const x = await daily(id, a, b).catch((e) => (e.status === 403 || e.status === 404 ? { none: true } : null));
            if (x?.none) { blank = {}; break; }
            if (x && Object.keys(x).length) got = x; else if (x) blank = x;     // пусто бывает, пока консоль считает
          }
          got ||= blank;
          if (!got) { H.miss.set(id, Date.now()); break; }
          const e = H.g[id] ||= { from: a, to: b, d: {} };
          for (const [x, v] of Object.entries(got)) if (x !== 'none') { const buy = got.buy?.[x] || 0; e.d[x] = [v - buy, buy]; }
          if (a < e.from) e.from = a;
          if (b > e.to) e.to = b;
        }
        run.done++; soft();
      }
    };
    await Promise.all([work(), work(), work()]);
    if (run === filling) filling = null;
    if (H === hist) { if (run.done) hoard(H); kit.again(); }
  }
  // выбранные дни: { from, to }; undefined, пока неизвестно, какой день посчитан последним
  function spanDays() {
    const D = money.days?.day === today() && money.days.v === 3 ? money.days : null, end = D && lastDay(D), v = kit.st.days, min = money.list[money.list.length - 1] + '-01';
    if (!end) return undefined;
    const w = typeof v === 'number' ? { from: back(end, v - 1), to: end } : typeof v === 'string' ? C.monthSpan(v, end) : { from: v.from, to: v.to > end ? end : v.to };
    if (w.from < min) w.from = min;
    if (w.from > w.to) w.from = w.to;
    return w;
  }
  const dayName = (w) => { const v = kit.st.days; return w?.month ? C.monthWord(w.month) : typeof v === 'number' && v > 1 ? v + T(' дней') : w ? C.range(w.from, w.to) : T('день'); };
  function dayView() {
    const w = spanDays(), out = { days: true, w, name: dayName(w), wait: true, total: 0, ads: 0, iap: 0, games: new Map(), by: {}, lost: 0 };
    if (!w) return out;
    const H = past(), n = (Date.parse(w.to) - Date.parse(w.from)) / DAY + 1, old = { from: back(w.from, n), to: back(w.from, 1) }, see = n < 7 ? back(w.to, 13) : w.from;
    if (!H.ready) return out;
    absorb(H, money.days);
    const known = (a, b) => monthsIn(a, b).every((p) => money.by.has(p)), skip = (list) => list.filter(([id]) => !(Date.now() - H.miss.get(id) < 6e5));
    const start = see < money.list[money.list.length - 1] + '-01' ? w.from : see, need = gaps(H, start, w.to), ask = skip(need), can = old.from >= money.list[money.list.length - 1] + '-01';
    const older = can && !ask.length ? gaps(H, old.from, old.to) : [], later = skip(older);
    if (!filling && known(start, w.to)) { if (ask.length) dig(H, ask); else if (later.length && known(old.from, old.to)) dig(H, later); }
    out.wait = !known(start, w.to) || ask.length > 0; out.lost = need.length - ask.length; out.start = start;
    out.left = out.wait && filling ? Math.round((filling.done / filling.all) * 100) : null;
    let before = 0;
    for (const [id, e] of Object.entries(H.g)) for (const [d, [ad, buy]] of Object.entries(e.d)) {
      if (d >= start && d <= w.to) { const x = out.by[d] ||= [0, 0]; x[0] += ad; x[1] += buy; }
      if (d >= w.from && d <= w.to) { out.ads += ad; out.iap += buy; out.games.set(id, (out.games.get(id) || 0) + ad + buy); }
      if (d >= old.from && d <= old.to) before += ad + buy;
    }
    out.total = out.ads + out.iap; out.old = old;
    out.before = can && !out.wait && known(old.from, old.to) && !older.length ? before : null;
    out.soon = can && !out.wait && (!known(old.from, old.to) || later.length > 0);
    return out;
  }
  const dayNote = (s) => {
    if (kit.st.hide) return T('Суммы скрыты');
    if (s.lost) return [T('Часть игр не ответила, сумма неполная. '), btn({ class: 'ymp-link', 'data-k': 'dagain', onclick: () => { hist?.miss.clear(); kit.again(); } }, T('Повторить'))];
    if (!s.before) return s.soon ? T('Сравниваю с прошлым…') : '';
    const k = s.total / s.before - 1, r = Math.round(Math.abs(k) * 100);
    return [h('span', { class: 'ymp-d', 'data-tone': r ? Math.sign(k) : 0 }, r ? (k > 0 ? '+' : '−') + nf.format(r) + '%' : T('столько же')), T` к ${C.range(s.old.from, s.old.to)}, было ${rub(s.before)}`];
  };
  // столбик на каждый день, под курсором день и его суммы
  function dayBars(s) {
    if (!s.w || s.wait) return h('div', { class: 'ymp-days', 'aria-hidden': 'true' }, h('span', { class: 'ymp-bone plot' }));
    const ds = C.dayList(s.start, s.w.to), sum = (d) => (s.by[d] ? s.by[d][0] + s.by[d][1] : 0), max = Math.max(1, ...ds.map(sum)), n = ds.length, step = Math.max(1, Math.ceil(n / 10)), hide = kit.st.hide, few = n <= 14;
    const tip = h('div', { class: 'ymp-tip', hidden: true }), box = h('div', { class: 'ymp-days', tabindex: 0, role: 'img', 'data-k': 'dchart', 'data-few': few, 'aria-label': T`Доход по дням, ${C.range(s.w.from, s.w.to)}: ${rub(s.total)}. Стрелками влево и вправо можно читать дни.` },
      ds.map((d, i) => { const v = sum(d), bar = h('i'); bar.style.height = hide ? '3px' : `max(${v ? 3 : 1}px, ${((v / max) * 100).toFixed(1)}%)`;
        return h('span', { class: 'ymp-day', 'data-on': d >= s.w.from }, h('span', { class: 'ymp-col' }, few ? h('span', { class: 'ymp-mval' }, hide ? '' : big1(v)) : null, bar), h('span', { class: 'ymp-mname' }, (n - 1 - i) % step ? '' : h('span', {}, dm(d)))); }), tip);
    let at = -1;
    const show = (i) => {
      const cols = box.querySelectorAll('.ymp-day');
      if (i === at) return;
      cols[at]?.removeAttribute('data-now'); at = i; tip.hidden = i < 0;
      if (i < 0) return;
      const d = ds[i], [ad, buy] = s.by[d] || [0, 0], c = cols[i], line = (t, v) => h('div', { class: 'ymp-tr' }, h('span', { class: 'ymp-mut' }, t), h('b', {}, rub(v)));
      c.setAttribute('data-now', '');
      tip.replaceChildren(h('div', { class: 'ymp-mut' }, C.fullDate(d)), h('b', {}, rub(ad + buy)), ...(hide ? [] : [line(T('Реклама'), ad), line(T('Покупки'), buy)]));
      const x = c.offsetLeft + c.offsetWidth / 2, right = x > box.clientWidth / 2;
      tip.style.left = right ? 'auto' : x + 14 + 'px'; tip.style.right = right ? box.clientWidth - x + 14 + 'px' : 'auto';
    };
    const near = (e) => { const r = box.getBoundingClientRect(); show(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))); };
    box.addEventListener('pointermove', near); box.addEventListener('pointerdown', near); box.addEventListener('pointerleave', () => show(-1)); box.addEventListener('blur', () => show(-1));
    box.addEventListener('keydown', (e) => { const go = { ArrowLeft: at < 0 ? n - 1 : at - 1, ArrowRight: at + 1, Home: 0, End: n - 1 }[e.key]; if (go === undefined) return; e.preventDefault(); show(Math.max(0, Math.min(n - 1, go))); });
    return box;
  }
  const big1 = (v) => (v >= 1e5 ? big.format(v) : nf.format(v));
  // меню «По дням»: готовые периоды и свои даты
  function dayMenu() {
    if (!document.querySelector('.ymp-year [popovertarget="ymp-days"]')) { document.getElementById('ymp-days')?.remove(); return; }
    const { st, set } = kit, own = typeof st.days === 'object', D = money.days?.day === today() ? money.days : null, end = (D && lastDay(D)) || back(today(), 1), min = money.list[money.list.length - 1] + '-01', w = (st.daily && spanDays()) || { from: back(end, 29), to: end };
    const hint = (id) => (typeof id === 'string' ? C.monthWord(C.monthSpan(id, end).from) : id === 1 ? dm(end) : null);
    kit.pop('ymp-days', T('Доход по дням'), [st.daily, JSON.stringify(st.days), end, min].join('|'), 'right', (n) => {
      const put = (v) => { n.hidePopover(); set({ daily: true, days: v }); };
      const field = (k, name, v) => { const i = h('input', { type: 'date', 'data-k': 'dd' + k, 'aria-label': name, min, max: end }); i.value = v; i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') apply(); }); return i; };
      const a = field('a', T('С какого дня'), w.from), b = field('b', T('По какой день'), w.to);
      const apply = () => { if (!a.value || !b.value) return; const [from, to] = [a.value, b.value].sort(); put({ from: from < min ? min : from, to: to > end ? end : to }); };
      return [...DAYS.map(([id, name]) => btn({ class: 'ymp-opt', 'aria-pressed': String(!!st.daily && st.days === id), 'data-k': 'dy' + id, onclick: () => put(id) }, name, hint(id) ? h('span', { class: 'ymp-mut' }, hint(id)) : null)),
        h('span', { class: 'ymp-setname' }, T('Свой период')),
        h('div', { class: 'ymp-dates' }, a, h('span', { class: 'ymp-mut' }, '–'), b),
        h('div', { class: 'ymp-packrow' }, btn({ class: 'ymp-packsave', 'data-k': 'dyok', onclick: apply }, own && st.daily ? T('Изменить') : T('Показать')))];
    });
  }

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
    const one = (day, hint) => { const v = d?.sum[day], name = !d ? T('По дням') : day === now ? T('Сегодня') : day === back(now, 1) ? T('Вчера') : dm(day); return h('span', { title: v === undefined && d ? T('В этот день дохода не было') : hint + (d?.lost ? T('. Часть игр не ответила, сумма неполная') : '') }, name + ' ', !d ? h('span', { class: 'ymp-bone w0' }) : h('b', {}, v === undefined ? '—' : rub(v))); };
    return h('div', { class: 'ymp-mparts ymp-mdays' }, one(end, end === now ? T('Все игры, с начала дня. Число ещё растёт') : T('Все игры. Последний день, который консоль уже посчитала')), d ? one(back(end, 1), T('Все игры, днём раньше')) : null);
  }

  // ---------- числа и месяцы ----------
  const nf = T.nf({ maximumFractionDigits: 0 });
  const rub = (v) => (kit.st.hide ? MASK : v > 0 && v < 1 ? T('меньше 1') : nf.format(v)) + NB + '₽';
  const date = (p) => new Date(p + '-01T00:00:00Z');
  const names = (o) => { const f = T.df({ ...o, timeZone: 'UTC' }); return (p) => f.format(date(p)).replace(/\sг\.$/, '').replace('.', ''); };
  const long = names({ month: 'long' }), short = names({ month: 'short' });
  const full = (p) => long(p) + NB + p.slice(0, 4);
  const TO = [T('январю'), T('февралю'), T('марту'), T('апрелю'), T('маю'), T('июню'), T('июлю'), T('августу'), T('сентябрю'), T('октябрю'), T('ноябрю'), T('декабрю')];
  const OF = [T('января'), T('февраля'), T('марта'), T('апреля'), T('мая'), T('июня'), T('июля'), T('августа'), T('сентября'), T('октября'), T('ноября'), T('декабря')];
  const thisMonth = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit' }).format(new Date());
  const big = T.nf({ notation: 'compact', maximumFractionDigits: 1 });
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
  const eye = () => { const off = kit.st.hide, name = off ? T('Показать доход') : T('Скрыть доход');
    return btn({ class: 'ymp-icon ymp-eye', 'aria-label': name, title: off ? name : name + T(', например для снимка экрана'), 'data-k': 'eye', onclick: () => kit.set({ hide: !off }) }, NAV.icon(off ? EYE_OFF : EYE)); };
  const barsOf = () => { const list = [...money.list].reverse(), max = Math.max(1, ...list.map((p) => money.by.get(p)?.total || 0)); return list.map((p) => ({ p, g: money.by.get(p), part: kit.st.hide ? 0 : (money.by.get(p)?.total || 0) / max })); };
  // свёрнутый вид: стоит справа в строке с фильтрами, вместо подписи к кнопке крошечный график по месяцам
  function chip(ps, s) {
    const { st, set } = kit, turn = () => set({ months: !st.months });
    const box = h('div', { class: 'ymp ymp-money', role: 'group', 'aria-label': T('Доход') });
    if (money.state !== 'ready') {
      box.append(...(money.state === 'fail' ? [h('span', { class: 'ymp-mut' }, T('Доход не загрузился')), btn({ class: 'ymp-link', 'data-k': 'again', onclick: () => { load(); kit.again(); } }, T('Повторить'))] : [h('span', { class: 'ymp-mut' }, T('Доход')), h('span', { class: 'ymp-bone w1' })]));
      return box;
    }
    const p = ps[0], when = s.days ? s.name : ps.length > 3 ? T('год') : ps.length > 1 ? T('3 месяца') : p.slice(0, 4) === money.list[0].slice(0, 4) ? long(p) : full(p);
    const none = !s.wait && !s.days && s.lost === ps.length;
    const mini = kit.s('svg', { class: 'ymp-mini', width: 63, height: 18, 'aria-hidden': 'true' }, (s.days ? dayMini(s) : barsOf()).slice(-13).map((x, i) => { const y = Math.max(3, Math.round(x.part * 18)); return kit.s('rect', { x: i * 5, y: 18 - y, width: 3, height: y, rx: 1, class: x.on ?? ps.includes(x.p) ? 'on' : null }); }));
    box.append(h('span', { class: 'ymp-mut' }, T('Доход за ') + when),
      h('b', { class: 'ymp-sum', title: !s.lost ? null : s.days ? T('Часть игр не ответила') : T('Консоль отдала не все месяцы') }, s.wait ? h('span', { class: 'ymp-bone w1' }) : none ? '—' : rub(s.total)), eye(), ...(s.lost && !none ? [h('span', { class: 'ymp-mut' }, T('неполный'))] : money.stuck ? [h('span', { class: 'ymp-mut', title: T('Консоль сейчас не отвечает, показана сумма с прошлого раза') }, T('не обновлён'))] : []),
      btn({ class: 'ymp-fold', 'aria-expanded': String(st.months), 'aria-label': T('Доход по месяцам'), title: T('По месяцам'), 'data-k': 'fold', onclick: turn }, mini, NAV.icon('M3.5 6 8 10.5 12.5 6')));
    box.addEventListener('click', (e) => { if (!e.target.closest('button')) turn(); });
    return box;
  }
  const dayMini = (s) => { const ds = s.w ? C.dayList(back(s.w.to, 12), s.w.to) : Array(13).fill(''), v = ds.map((d) => (s.wait || !s.by[d] ? 0 : s.by[d][0] + s.by[d][1])), max = Math.max(1, ...v); return ds.map((d, i) => ({ on: !!s.w && d >= s.w.from, part: kit.st.hide ? 0 : v[i] / max })); };
  // строка под суммой: плюс или минус к прошлому месяцу. Незаконченный месяц с целым не сравниваем, показываем долю
  function note(ps, s) {
    const { list, by } = money, p = ps[0], now = thisMonth();
    if (kit.st.hide) return T('Суммы скрыты');
    if (s.lost) return T('Консоль отдала не все месяцы, сумма неполная');
    if (ps.length > 1) {
      const done = ps.filter((x) => x !== now), avg = done.reduce((a, x) => a + (by.get(x)?.total || 0), 0) / (done.length || 1);
      return T`В среднем ${rub(avg)} в месяц` + (done.length < ps.length ? T`, не считая ${OF[date(now).getUTCMonth()]}` : '');
    }
    const q = list[list.indexOf(p) + 1], old = q && by.get(q);
    if (!old?.total) return p === now ? T('Месяц ещё идёт') : '';
    const k = s.total / old.total, r = Math.round(Math.abs(k - 1) * 100);
    if (p === now) return T`Месяц ещё идёт, пока ${nf.format(k * 100)}% от ${OF[date(q).getUTCMonth()]}`;
    return [h('span', { class: 'ymp-d', 'data-tone': r ? Math.sign(k - 1) : 0 }, r ? (k > 1 ? '+' : '−') + nf.format(r) + '%' : T('столько же')), T` к ${TO[date(q).getUTCMonth()]}, было ${rub(old.total)}`];
  }
  // раскрытый вид: выбранный месяц подробно и все месяцы столбиками; выбор действует и на список игр ниже
  function months(ps, s) {
    const { st, set, seg } = kit, at = money.list.indexOf(ps[0]), end = ps[ps.length - 1];
    const step = (d, name, path) => btn({ class: 'ymp-icon', 'aria-label': name, title: name, 'data-k': 'st' + d, disabled: !money.list[at + d], onclick: () => { pick = money.list[at + d]; kit.again(); } }, NAV.icon(path));
    const pickDays = btn({ class: 'ymp-more-p', 'aria-pressed': String(!!s.days), 'data-k': 'spdays', popovertarget: 'ymp-days', title: T('Доход по дням') }, s.days ? (typeof st.days === 'object' ? T('Свой период') : DAYS.find((x) => x[0] === st.days)[1]) : T('По дням'), NAV.icon('M4.5 6.5 8 10l3.5-3.5')), spans = seg(T('Период'), SPANS, (v) => !s.days && st.span === v, 'sp', (v) => { pick = null; set({ span: v, daily: false }); });
    spans.append(pickDays);
    const title = s.days ? s.name : ps.length > 1 ? `${ps[0].slice(0, 4) === end.slice(0, 4) ? long(end) : full(end)} – ${full(ps[0])}` : full(ps[0]);
    return h('section', { class: 'ymp ymp-card ymp-year', 'aria-label': T('Доход по месяцам') },
      h('div', { class: 'ymp-mwhen' }, h('span', {}, T('Доход за ') + title), s.days || ps.length > 1 ? null : [step(1, T('Предыдущий месяц'), 'M10 3.5 5.5 8l4.5 4.5'), step(-1, T('Следующий месяц'), 'M6 3.5 10.5 8 6 12.5')]),
      h('div', { class: 'ymp-mhead' }, btn({ class: 'ymp-link', 'data-k': 'fin', onclick: () => document.querySelector('[data-qa="nav-finance"]')?.click() }, T('Документы и выгрузка')),
        spans),
      h('div', { class: 'ymp-msum' },
        h('div', { class: 'ymp-mbig' }, s.wait ? h('span', { class: 'ymp-bone w2' }) : !s.days && s.lost === ps.length ? '—' : rub(s.total)),
        h('p', {}, s.wait ? (s.days ? T('Загружаю дни…') + (s.left ? ` ${s.left}%` : '') : T('Загружаю остальные месяцы…')) : s.days ? dayNote(s) : note(ps, s)),
        h('div', { class: 'ymp-mparts' }, s.wait ? null : [h('span', {}, T('Реклама '), h('b', {}, rub(s.ads))), h('span', {}, T('Покупки '), h('b', {}, rub(s.iap)))]),
        daysRow()),
      s.days ? dayBars(s) : h('div', { class: 'ymp-months' }, barsOf().map(({ p, g, part }, i) => {
        const bar = h('i'); bar.style.height = `max(3px, ${(part * 100).toFixed(1)}%)`;
        return btn({ class: 'ymp-month', 'aria-pressed': String(ps.includes(p)), 'aria-label': `${full(p)}: ${g ? rub(g.total) : g === null ? T('консоль не ответила') : T('загружается')}`, title: g ? T`Весь доход за ${full(p)}: ${rub(g.total)}` : null, 'data-k': 'm' + p, onclick: () => { if (g === null) money.by.delete(p); pick = p; set({ span: 1 }); } },
          h('span', { class: 'ymp-col' }, h('span', { class: 'ymp-mval' }, g ? (st.hide ? '' : g.total >= 1e6 ? big.format(g.total) : nf.format(g.total)) : g === null ? '—' : ''), bar),
          h('span', { class: 'ymp-mname' }, short(p)), h('span', { class: 'ymp-myear' }, !i || p.endsWith('-01') ? p.slice(0, 4) : ''));
      })));
  }

  // ---------- доход одной игры по месяцам: на её панели управления и в разделе «Монетизация» ----------
  const IN = [T('январе'), T('феврале'), T('марте'), T('апреле'), T('мае'), T('июне'), T('июле'), T('августе'), T('сентябре'), T('октябре'), T('ноябре'), T('декабре')];
  const fresh = () => { if (sess && (!money.state || (money.state === 'ready' && Date.now() - money.at > 18e5))) load(); };
  let mine = {};                   // { game, p }: месяц, выбранный у этой игры
  // true: суммы есть или вот-вот придут; false: консоль их не отдаёт, показываем доход из метрик
  function earning() { return !!sess && !['none', 'fail'].includes(money.state); }
  function earn(slot, game, k, large) {
    kit = k; ({ h, btn } = k);
    fresh();
    if (money.state !== 'ready') { if (slot.dataset.sig !== 'wait') { slot.dataset.sig = 'wait'; slot.replaceChildren(h('span', { class: 'ymp-bone w2' })); } return; }
    const { list, by } = money, p = mine.game === game && list.includes(mine.p) ? mine.p : (k.st.period === 'last' && list[1]) || list[0], i = list.indexOf(p), q = list[i + 1];
    pull([p, q].filter(Boolean));
    const of = (x) => (by.get(x) ? by.get(x).games.get(game) || [0, 0, 0] : by.get(x));   // нет строки: игра в этом месяце ничего не принесла
    const sig = [game, p, kit.st.hide, large, ...list.map((x) => of(x) ?? typeof of(x))].join('|');
    if (slot.dataset.sig === sig) return;
    slot.dataset.sig = sig;
    const focus = slot.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const v = of(p), was = q && of(q), running = p === thisMonth(), choose = (x) => { mine = { game, p: x }; if (by.get(x) === null) by.delete(x); kit.again(); };
    const step = (d, name, path) => btn({ class: 'ymp-icon', 'aria-label': name, title: name, 'data-k': 'es' + d, disabled: !list[i + d], onclick: () => choose(list[i + d]) }, NAV.icon(path));
    const r = v && was?.[0] ? v[0] / was[0] - 1 : null, whole = r === null ? 0 : Math.round(Math.abs(r) * 100);
    const under = !v || !was?.[0] ? '' : running ? T`в ${IN[date(q).getUTCMonth()]} ${rub(was[0])}`
      : [kit.st.hide ? null : h('span', { class: 'ymp-d', 'data-tone': whole ? Math.sign(r) : 0 }, whole ? (r > 0 ? '+' : '−') + nf.format(whole) + '%' : T('столько же')), T` в ${IN[date(q).getUTCMonth()]} ${rub(was[0])}`];
    const shown = [...list].reverse(), max = Math.max(1, ...shown.map((x) => of(x)?.[0] || 0));
    slot.classList.toggle('ymp-wide', !!large);
    slot.replaceChildren(
      h('div', { class: 'ymp-esum' },
        h('div', { class: 'ymp-mwhen' }, h('span', {}, T('Доход за ') + (p.slice(0, 4) === list[0].slice(0, 4) ? long(p) : full(p))), step(1, T('Предыдущий месяц'), 'M10 3.5 5.5 8l4.5 4.5'), step(-1, T('Следующий месяц'), 'M6 3.5 10.5 8 6 12.5')),
        h('div', { class: 'ymp-ebig' }, v ? rub(v[0]) : v === null ? '—' : h('span', { class: 'ymp-bone w1' })),
        h('p', { class: 'ymp-mut' }, v === null ? T('консоль не ответила') : under),
        large && v?.length > 1 ? h('div', { class: 'ymp-mparts' }, h('span', {}, T('Реклама '), h('b', {}, rub(v[1]))), h('span', {}, T('Покупки '), h('b', {}, rub(v[2])))) : null),
      h('div', { class: 'ymp-months' }, shown.map((x, n) => {
        const g = of(x), bar = h('i'), part = kit.st.hide ? 0 : (g?.[0] || 0) / max;
        bar.style.height = `max(3px, ${(part * 100).toFixed(1)}%)`;
        const text = g ? rub(g[0]) : g === null ? T('консоль не ответила') : T('загружается');
        return btn({ class: 'ymp-month', 'aria-pressed': String(x === p), 'aria-label': `${full(x)}: ${text}`, title: large ? null : `${full(x)}: ${text}`, 'data-k': 'e' + x, onclick: () => choose(x) },
          h('span', { class: 'ymp-col' }, large ? h('span', { class: 'ymp-mval' }, g && !kit.st.hide ? (g[0] >= 1e6 ? big.format(g[0]) : nf.format(g[0])) : '') : null, bar),
          h('span', { class: 'ymp-mname' }, large ? short(x) : short(x).slice(0, 1)),
          large ? h('span', { class: 'ymp-myear' }, !n || x.endsWith('-01') ? x.slice(0, 4) : '') : null);
      })));
    if (focus) slot.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  }

  // ---------- столбец дохода в списке игр: сам список собирает table.js ----------
  const dm = (d) => T.df({ day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z')).replace('.', '');
  const rise = (id) => { const w = week(id); return !w || w.none || (!w.now && !w.was) ? null : w.was ? w.now / w.was - 1 : Infinity; };
  function weekCell(id) {
    const w = week(id), r = rise(id);
    if (!w) return h('span', { class: 'ymp-mut', title: money.asking || money.busy.size ? T('Загружается') : null }, '…');
    if (r === null) return h('span', { class: 'ymp-mut', title: w.none ? T('Консоль не отдала доход по дням') : T('За две недели дохода не было') }, '—');
    const p = Math.round(Math.abs(r) * 100), title = T`${dm(w.from)} – ${dm(w.end)}: ${rub(w.now)}, неделей раньше ${rub(w.was)}`;
    if (kit.st.hide) return h('span', { class: 'ymp-mut', title: T('Доход скрыт') }, MASK);
    return h('span', { class: 'ymp-d', 'data-tone': p ? Math.sign(r) : 0, title }, r === Infinity ? '+' + rub(w.now) : r >= 9.995 ? '×' + nf.format(r + 1) : p ? (r > 0 ? '+' : '−') + p + '%' : '0%');
  }
  function cells(s) {
    const sum = s.wait ? 0 : [...s.games.values()].reduce((a, v) => a + v, 0), hide = kit.st.hide, of = (id) => s.games.get(id) || 0;
    return {
      sum: s, week: weekCell, grow: rise, weekSum: (id) => week(id)?.now ?? null, weekWait: !money.days?.games, weekSig: (id) => [kit.st.hide, money.asking, money.days?.at, JSON.stringify(week(id))].join('|'), incomeSig: (id) => [hide, s.wait || [of(id), sum]].join('|'),
      income(id) {
        const v = s.wait ? null : of(id), part = v && sum ? (v / sum) * 100 : 0;
        return v === null ? h('span', { class: 'ymp-mut' }, '…') : [h('span', { class: v ? 'ymp-inc-v' : 'ymp-mut' }, v || hide ? rub(v) : '—'), part && !hide ? h('span', { class: 'ymp-mut' }, part < 1 ? T('меньше 1%') : nf.format(part) + '%') : null];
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
    if (!b) b = btn({ class: 'ymp ymp-icon ymp-gear', 'aria-label': T('Настройки'), title: T('Настройки: тема, оформление, доход'), 'data-k': 'gear', popovertarget: 'ymp-pop' }, NAV.icon(GEAR));
    // консоль дорисовывает кнопки позже нас, поэтому место проверяем каждый раз
    if (own ? b.nextElementSibling !== me : bar.lastElementChild !== b) { if (own) me.before(b); else bar.append(b); }
    b.classList.toggle('ymp-corner', bar === body);
    const fell = G.list();
    b.toggleAttribute('data-ymp-fell', fell.length > 0);
    let pop = document.getElementById('ymp-pop');
    if (!pop) {
      pop = h('div', { class: 'ymp ymp-pop', id: 'ymp-pop', popover: 'auto', role: 'dialog', 'aria-label': T('Настройки') });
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
      group(T('Тема'), 'th', theme, [['auto', T('Как в системе'), mini('auto')], ['light', T('Светлая'), mini('light')], ['dark', T('Тёмная'), mini('dark')]], (v) => set({ theme: v })),
      group(T('Оформление'), 'on', st.on, [[true, T('Новое'), look(true, dark)], [false, T('Яндекс'), look(false, dark)]], (v) => set({ on: v })),
      group(T('Доход'), 'hd', st.hide, [[false, T('Виден'), sum(false)], [true, T('Скрыт'), sum(true)]], (v) => set({ hide: v })),
      fell.length ? h('div', { class: 'ymp-fell' }, h('b', {}, T('Яндекс обновил консоль')), h('span', { class: 'ymp-mut' }, T('Пока в его виде: ') + fell.join(', ')), btn({ 'data-k': 'refit', onclick: () => { G.forget(); kit.again(); } }, T('Проверить снова'))) : '');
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
    if (cells && (k.st.months || k.st.daily || TABLE.wants('week'))) days(k.st.months);
    zone('дни', dayMenu);
    zone('уведомления', () => TABLE.bell(k));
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
    // виджет можно убрать совсем, столбцам таблицы доход всё равно нужен
    const got = on && money.state === 'ready', show = on && st.money !== false && ['wait', 'ready', 'fail'].includes(money.state), wide = got && show && st.months;
    if (old && (!show || old.parentElement !== row)) old.remove();
    const year = document.querySelector('.games-page .ymp-year:not([data-bye])');
    if (year && !got) year.remove(); else if (year && !wide) NAV.drop(year);
    if (got) pull();
    const ps = got ? chosen() : [], s = !got ? {} : st.daily ? dayView() : sumOf(ps), more = s.days ? [s.name, s.left, s.before, s.soon, JSON.stringify(st.days)].join() : '';
    // график рисуем целиком, когда пришли все месяцы, чтобы кнопка под курсором не менялась на ходу
    if (show) k.place(row, '.ymp-money', [money.state, more, money.stuck, money.at, ...ps, s.wait, s.total, s.lost, st.hide, st.months, money.by.size >= money.list.length].join('|'), () => chip(ps, s), (n) => row.append(n));
    if (wide) { document.querySelector('.ymp-year[data-bye]')?.remove(); const node = k.place(row.parentElement, '.ymp-year', [money.at, more, s.wait, s.total, s.lost, ...ps, money.by.size, sumOf(money.list.filter((p) => money.by.has(p))).total, st.hide, money.asking, money.days?.at, today()].join('|'), () => months(ps, s), (n) => row.after(n)); if (!year) NAV.grow(node); }
    return got ? cells(s) : null;
  }

  Object.defineProperty(window, '__ympHome', { value: { sync, seen, earn, earning, tableKit }, configurable: true });
})();
