// Расчёты без обращения к странице: метрики, периоды, сравнения, причины, советы.
(function () {
  'use strict';
  const DAY = 864e5;
  const toMs = (d) => Date.parse(d + 'T00:00:00Z');
  const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (d, n) => toIso(toMs(d) + n * DAY);
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const dayList = (a, b) => { const o = []; for (let t = toMs(a); t <= toMs(b); t += DAY) o.push(toIso(t)); return o; };

  // ---------- форматирование ----------
  const nf = (d) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: d });
  const NB = '\u00a0';
  function num(v) {
    if (!isNum(v)) return '—';
    const a = Math.abs(v);
    if (a > 0 && a < 0.005) return '<0,01';
    if (a >= 1e6) return nf(1).format(v / 1e6) + NB + 'млн';
    if (a >= 1e4) return nf(1).format(v / 1e3) + NB + 'тыс.';
    return nf(a >= 100 ? 0 : a >= 10 ? 1 : 2).format(v);
  }
  const fmt = (v, unit) => (!isNum(v) ? '—' : api.hide && unit === '₽' ? '•••' : (unit === '₽' && Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? nf(0).format(v) : num(v)) + (unit === '%' ? '%' : unit ? NB + unit : ''));
  const df = (o) => new Intl.DateTimeFormat('ru-RU', { ...o, timeZone: 'UTC' });
  const f1 = df({ day: 'numeric', month: 'short' }), f2 = df({ weekday: 'short', day: 'numeric', month: 'long' }), f3 = df({ month: 'short' }), f4 = df({ day: 'numeric', month: 'long' });
  const shortDate = (d) => f1.format(toMs(d)).replace('.', '').replace(' ', NB);
  const fullDate = (d) => f2.format(toMs(d));
  const longDate = (d) => f4.format(toMs(d)).replace(' ', NB);
  const monthName = (d) => f3.format(toMs(d)).replace('.', '');
  const monthWord = (d) => df({ month: 'long' }).format(toMs(d));
  const range = (a, b) => (a === b ? shortDate(a) : shortDate(a) + ' – ' + shortDate(b));
  const pct = (r) => nf(Math.abs(r) < 0.0995 ? 1 : 0).format(Math.abs(r) * 100) + '%';
  const times = (r) => {
    const v = r >= 10 ? Math.round(r) : Math.round(r * 10) / 10;
    const few = !Number.isInteger(v) || (v % 10 >= 2 && v % 10 <= 4 && !(v % 100 >= 12 && v % 100 <= 14));
    return 'в' + NB + nf(1).format(v) + NB + (few ? 'раза' : 'раз');
  };
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? b : c);
  const days = (n) => n + NB + plural(n, 'день', 'дня', 'дней');

  // ---------- метрики ----------
  const mapOf = (s) => new Map((s?.points || []).filter((p) => isNum(p.y)).map((p) => [String(p.x).slice(0, 10), p.y]));
  const combine = (a, b, f) => { const o = new Map(); for (const [d, v] of a) if (b.has(d)) { const r = f(v, b.get(d)); if (isNum(r)) o.set(d, r); } return o; };

  // charts: Map(id -> ответ консоли). Возвращает Map(id -> метрика).
  // теги категорий консоль отдаёт как есть, по-английски
  const TAGS = { arcade: 'аркады', for_boys: 'для мальчиков', for_girls: 'для девочек', puzzles: 'головоломки', casual: 'казуальные', simulator: 'симуляторы', simulators: 'симуляторы', racing: 'гонки', sport: 'спорт', sports: 'спорт', action: 'экшен', adventure: 'приключения', strategy: 'стратегии', kids: 'для детей', for_kids: 'для детей', io: '.io', horror: 'хорроры', tycoon: 'тайкуны', educational: 'обучающие', board: 'настольные', cards: 'карточные', quiz: 'викторины', two_players: 'на двоих' };
  const leaderName = (t) => TAGS[String(t).toLowerCase()] || String(t);

  function build(charts) {
    const M = new Map();
    const ser = (cid, sid) => mapOf(charts.get(cid)?.series?.find((s) => s.id === sid));
    const leadersOf = (cid) => (charts.get(cid)?.series || []).filter((s) => s.role === 'leader').map((s) => ({ label: leaderName(s.label), map: mapOf(s) })).filter((l) => l.map.size).sort((a, b) => a.label.localeCompare(b.label));
    // lines[0] — главная линия, по ней считается значение; weight — вес дня при усреднении
    const add = (id, name, lines, o = {}) => {
      lines = lines.filter((l) => l.map.size);
      if (!lines.length) return;
      const ds = [...lines[0].map.keys()].sort();
      M.set(id, { id, name, unit: '', hint: '', leaders: [], ...o, lines, map: lines[0].map, first: ds[0], last: o.last || ds[ds.length - 1] });
    };
    const L = (label, map, on = true) => ({ label, map, on });

    const total = ser('players', 'total'), fresh = ser('players', 'new');
    add('players', 'Игроки', [L('Все игроки', total), L('Новые', fresh)], { hint: 'Сколько разных людей заходит в игру за день.' });
    add('new', 'Новые игроки', [L('Новые игроки', fresh)], { hint: 'Сколько людей за день запускают игру впервые.' });
    add('rating', 'Рейтинг', [L('Россия и СНГ', ser('rating', 'ru_cis')), L('Остальной мир', ser('rating', 'world'))], { level: true, hint: 'Оценка Яндекса от 0 до 99. Зависит от времени в игре, аудитории и возврата игроков.' });
    add('rating_world', 'Рейтинг в остальном мире', [L('Остальной мир', ser('rating', 'world')), L('Россия и СНГ', ser('rating', 'ru_cis'))], { level: true, hint: 'Оценка Яндекса от 0 до 99 для игроков за пределами СНГ.' });
    add('time', 'Среднее время в игре', [L('Все игроки', ser('play_time_for_player', 'total')), L('Новые', ser('play_time_for_player', 'new'))], { unit: 'мин', weight: total, leaders: leadersOf('play_time_for_player'), hint: 'Сколько минут за день проводит в игре один человек.' });

    for (const [key, cid, name] of [['icon', 'ctr_icon_wo_my_games', 'Иконка в каталоге'], ['cover', 'ctr_cover', 'Обложка'], ['my', 'ctr_icon_my_games', 'Блок «Мои игры»']]) {
      const ctr = ser(cid, 'ctr'), shows = ser(cid, 'shows');
      const inName = { icon: 'иконки', cover: 'обложки', my: 'в «Моих играх»' }[key];
      add('shows_' + key, 'Показы ' + inName, [L('Ваша игра', shows)], { source: name, hint: 'Сколько раз за день Яндекс показал игру в этом месте.' });
      add('ctr_' + key, 'CTR ' + inName, [L('Ваша игра', ctr)], { source: name, unit: '%', weight: shows, leaders: leadersOf(cid), hint: 'Сколько показов из ста закончились кликом.' });
      add('clicks_' + key, 'Клики ' + { icon: 'по иконке', cover: 'по обложке', my: 'в «Моих играх»' }[key], [L('Ваша игра', combine(shows, ctr, (s, c) => (s * c) / 100))], { source: name, hint: 'Расчёт: показы × CTR.' });
    }

    const all = new Map();
    for (const k of ['cover', 'icon', 'my']) for (const [d, v] of M.get('clicks_' + k)?.map || []) all.set(d, (all.get(d) || 0) + v);
    // линия, взятая из другой метрики: со своим весом, последней датой и лидерами
    const from = (id, label, on = true) => { const m = M.get(id); return m && !m.absent ? { label: label || m.source || m.short, map: m.map, on, src: id, weight: m.weight || null, last: m.last } : { label, map: new Map(), on }; };
    const places = (p) => ['cover', 'icon', 'my'].map((k) => from(p + k));
    add('places_shows', 'Показы', places('shows_'), { hint: 'Сколько раз за день Яндекс показал игру в каждом месте.' });
    add('places_ctr', 'CTR', places('ctr_'), { unit: '%', hint: 'Сколько показов из ста закончились кликом.' });
    add('clicks', 'Клики', [...places('clicks_'), L('Всего', all)], { hint: 'Сколько людей перешли в игру. Расчёт: показы × CTR.' });

    const conv = [['conv_1min', '1 минуты'], ['conv_3min', '3 минут'], ['conv_5min', '5 минут'], ['conv_10min', '10 минут'], ['conv_30min', '30 минут']];
    conv.forEach(([sid, t]) => add(sid, 'Играют дольше ' + t, [L('Дольше ' + t, ser('playtime_conversions', sid)), ...conv.filter((c) => c[0] !== sid).map((c) => L('Дольше ' + c[1], ser('playtime_conversions', c[0]), false))],
      { unit: '%', short: 'Дольше ' + t, leaders: sid === 'conv_1min' ? leadersOf('conversion_to_play') : [], hint: 'Сколько запусков из ста длятся дольше ' + t + '.' }));

    add('conv_all', 'Доля запусков по длительности', conv.map(([sid, t]) => from(sid, 'Дольше ' + t)), { unit: '%', hint: 'Сколько запусков из ста длятся дольше указанного времени.' });
    const hours = (n) => new Map([...ser('play_time', n)].map(([d, v]) => [d, v / 60]));
    add('play_total', 'Суммарное время', [L('Все игроки', hours('total')), L('Новые', hours('new'))], { unit: 'ч', hint: 'Сколько часов за день проводят в игре все вместе.' });

    for (const [cid, name, short, hint] of [
      ['retention_d1', 'Retention D1', 'На следующий день', 'Сколько новых игроков из ста вернулись на следующий день.'],
      ['retention_d3', 'Retention D3', 'На 3-й день', 'Сколько новых игроков из ста вернулись на 3-й день.'],
      ['retention_d7', 'Retention D7', 'На 7-й день', 'Сколько новых игроков из ста вернулись на 7-й день.'],
      ['retention_d14', 'Retention D14', 'На 14-й день', 'Сколько новых игроков из ста вернулись на 14-й день.'],
      ['retention_w2', 'Retention W2', 'За 2-ю неделю', 'Сколько новых игроков из ста вернулись в течение второй недели.'],
      ['retention_m2', 'Retention M2', 'За 2-й месяц', 'Сколько новых игроков из ста вернулись в течение второго месяца.']
    ]) add(cid, name, [L('Ваша игра', ser(cid, 'retention'))], { short, unit: '%', weight: fresh, leaders: leadersOf(cid), hint });

    add('ret_days', 'Возврат по дням', ['d1', 'd3', 'd7', 'd14'].map((k) => from('retention_' + k)), { unit: '%', noisy: true, hint: 'Сколько новых игроков из ста вернулись в этот день после первого запуска.' });
    add('ret_long', 'Возврат надолго', ['w2', 'm2'].map((k) => from('retention_' + k)), { unit: '%', noisy: true, hint: 'Сколько новых игроков из ста вернулись хотя бы раз за вторую неделю и за второй месяц.' });

    // в дни без покупок консоль не присылает ничего: это ноль, а не пропуск
    const zeros = (own, days) => (own.size ? new Map([...days.keys()].map((d) => [d, own.get(d) || 0])) : own);
    const ads = ser('purchase_amount', 'adv'), inapp = zeros(ser('purchase_amount', 'inapp'), ads);
    const income = new Map(ads);
    for (const [d, v] of inapp) income.set(d, (income.get(d) || 0) + v);
    add('income', 'Доход по дням', [L('Всего', income), L('Реклама', ads, false), L('Покупки', inapp, false)], { unit: '₽', sum: true, hint: 'Реклама и покупки, без вычета налогов.' });
    add('income_1000', 'Доход с 1000 игроков', [L('Ваша игра', combine(income, total, (r, p) => (p ? (r / p) * 1000 : null)))], { unit: '₽', weight: total, hint: 'Расчёт: доход ÷ игроки × 1000. Показывает, сколько приносит аудитория независимо от её размера.' });
    for (const [cid, name, hint] of [['sticky', 'Баннеры на игрока', 'Показы sticky-баннеров на одного игрока за день.'], ['interstitial', 'Полноэкранная реклама на игрока', 'Показы interstitial на одного игрока за день.'], ['rewarded', 'Реклама за награду на игрока', 'Показы rewarded на одного игрока за день.']]) {
      const own = ser(cid, 'per_player'), lead = leadersOf(cid);
      if (own.size) add(cid, name, [L('Ваша игра', own)], { weight: total, leaders: lead, hint, neutral: true });
      else if (lead.length) M.set(cid, { id: cid, name, hint, unit: '', absent: true, leaders: lead, lines: [], map: new Map(), last: [...lead[0].map.keys()].sort().pop() });
    }
    add('paying', 'Доля платящих', [L('Ваша игра', zeros(ser('paying_share', 'share'), total))], { unit: '%', weight: total, leaders: leadersOf('paying_share'), hint: 'Сколько игроков из ста что-то купили. Дни без покупок считаются нулём.' });
    const buyers = ser('paying_share', 'count');   // без числа покупателей считаем обычное среднее по дням с покупками
    add('arppu', 'Доход с платящего', [L('Ваша игра', ser('average_inapp_revenue_per_paying_user', 'avg_receipt'))], { unit: '₽', last: [...total.keys()].sort().pop(), weight: buyers.size ? buyers : null, leaders: leadersOf('average_inapp_revenue_per_paying_user'), hint: 'ARPPU: сколько в среднем за день тратит тот, кто купил.' });

    const perc = (cid, p) => ser(cid, (cid === 'game_ready_api' ? 'gra_' : 'tti_') + p);
    const load = (id, cid, p, name, hint) => add(id, name, [L(name, perc(cid, p)), ...['25', '50', '75', '95'].filter((x) => x !== p).map((x) => L('p' + x, perc(cid, x), false))], { unit: 'сек', lowerBetter: true, hint });
    load('load50', 'game_ready_api', '50', 'Половина загружает игру за', 'Game Ready p50: у половины игроков игра готова быстрее этого времени.');
    load('load75', 'game_ready_api', '75', 'Каждый четвёртый ждёт дольше', 'Game Ready p75: четверть игроков ждёт загрузку дольше этого времени.');
    load('load95', 'game_ready_api', '95', 'Каждый двадцатый ждёт дольше', 'Game Ready p95: 5% игроков ждут загрузку дольше этого времени.');
    load('tti50', 'time_to_interactive', '50', 'Половина начинает играть через', 'TTI p50: половина игроков может начать играть быстрее этого времени.');
    const shares = [['25', '25% игроков'], ['50', '50% игроков'], ['75', '75% игроков'], ['95', '95% игроков']];
    const all4 = (id, cid, name, hint) => {
      const hits = avg(ser(cid, cid === 'game_ready_api' ? 'gra_hits' : 'tti_hits'), [...ser(cid, cid === 'game_ready_api' ? 'gra_hits' : 'tti_hits').keys()].slice(-30));
      add(id, name, shares.map(([p, t]) => L(t, perc(cid, p))), { unit: 'сек', lowerBetter: true, hint, note: hits ? 'Примерно ' + num(hits) + ' измерений в день.' : '' });
    };
    all4('load_all', 'game_ready_api', 'Загрузка игры', 'Game Ready: за сколько секунд игра загрузилась у этой доли игроков.');
    all4('tti_all', 'time_to_interactive', 'Можно начинать играть', 'Time to interactive: через сколько секунд эта доля игроков могла нажимать.');
    return M;
  }
  // отдельная линия как самостоятельная метрика
  const lineStat = (m, l, period) => stat({ ...m, map: l.map, weight: l.weight !== undefined ? l.weight : m.weight, last: l.last || m.last }, period);

  // ---------- период ----------
  // «Этот месяц» и «Прошлый месяц» считаем от последнего дня, который консоль уже посчитала
  function monthSpan(id, last) {
    const first = last.slice(0, 8) + '01';
    if (id === 'month') return { from: first, to: last, month: first };
    const to = addDays(first, -1), from = to.slice(0, 8) + '01';
    return { from, to, month: from };
  }
  // period: число дней или { from, to }
  function windowOf(m, period) {
    let from, to;
    if (typeof period === 'object') { from = period.from; to = period.to < m.last ? period.to : m.last; if (from > to) from = to; }
    else { to = m.last; from = addDays(to, 1 - period); }
    const n = Math.round((toMs(to) - toMs(from)) / DAY) + 1;
    return { from, to, n, prevFrom: addDays(from, -n), prevTo: addDays(from, -1) };
  }
  function avg(map, ds, weight) {
    let s = 0, w = 0;
    for (const d of ds) {
      const v = map.get(d); if (!isNum(v)) continue;
      const k = weight ? weight.get(d) ?? 0 : 1;
      s += v * k; w += k;
    }
    return w > 0 ? s / w : null;
  }
  const spread = (map, ds) => {
    const v = ds.map((d) => map.get(d)).filter(isNum), n = v.length;
    if (n < 2) return null;
    const mean = v.reduce((a, b) => a + b, 0) / n;
    return { n, mean, se2: v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) / n };
  };

  function stat(m, period) {
    const w = windowOf(m, period), cur = dayList(w.from, w.to), old = dayList(w.prevFrom, w.prevTo);
    let now, before;
    if (m.level) { now = m.map.get(w.to) ?? null; before = m.map.get(w.prevTo) ?? null; }
    else {
      now = avg(m.map, cur, m.weight);
      const filled = old.filter((d) => m.map.has(d)).length;
      before = filled >= old.length * 0.7 ? avg(m.map, old, m.weight) : null;
      // деньги складываем за весь период, а не усредняем по дням
      if (m.sum) { if (now !== null) now *= cur.filter((d) => m.map.has(d)).length; if (before !== null) before *= old.length; }
    }
    const diff = isNum(now) && isNum(before) ? now - before : null;
    const rel = diff !== null && before ? diff / Math.abs(before) : null;
    // Разница между периодами меньше обычного разброса по дням — считаем случайной.
    let noise = false;
    if (diff !== null && !m.level) {
      const a = spread(m.map, cur), b = spread(m.map, old);
      if (a && b) noise = Math.abs(a.mean - b.mean) < 2 * Math.sqrt(a.se2 + b.se2);
      if (rel !== null && Math.abs(rel) < 0.02) noise = true;
    }
    const dir = diff === null || diff === 0 || noise ? 0 : Math.sign(diff);
    const sign = rel !== null && !m.level && Math.abs(rel) < 0.0005 ? '' : diff > 0 ? '+' : diff < 0 ? '−' : '';
    return { now, before, diff, rel, noise, dir, tone: m.neutral ? 0 : m.lowerBetter ? -dir : dir, w,
      text: diff === null ? null : m.level ? sign + num(Math.abs(diff)) : rel === null ? null : sign + pct(rel) };
  }

  function leaders(m, period) {
    const w = windowOf(m, period), ds = dayList(w.from, w.to);
    const v = m.leaders.map((l) => ({ label: l.label, v: avg(l.map, ds) })).filter((l) => isNum(l.v));
    if (!v.length) return null;
    const lo = Math.min(...v.map((x) => x.v)), hi = Math.max(...v.map((x) => x.v));
    const short = (x) => (x >= 1 && x < 100 ? new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(x) : num(x));
    const a = short(lo), b = short(hi);
    return { list: v, lo, hi, mid: (lo + hi) / 2, text: (a === b ? a : a + '–' + b) + (m.unit === '%' ? '%' : '') };
  }

  // ---------- группировка для графика ----------
  function buckets(from, to, group) {
    const ds = dayList(from, to);
    if (group === 'month') { const m = new Map(); for (const d of ds) { const k = d.slice(0, 7); if (!m.has(k)) m.set(k, []); m.get(k).push(d); } return [...m.values()]; }
    if (group === 'week') { const o = []; for (let e = ds.length; e > 0; e -= 7) o.unshift(ds.slice(Math.max(0, e - 7), e)); if (o.length > 1 && o[0].length < 7) o.shift(); return o; }
    return ds.map((d) => [d]);
  }
  function ticks(min, max, count) {
    if (max === min) max = min + (Math.abs(min) || 1);
    const raw = (max - min) / count, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p, o = [];
    for (let i = Math.floor(min / step + 1e-9); ; i++) { o.push(+(i * step).toPrecision(12)); if (i * step >= max - step * 1e-9) return o; }
  }

  // ---------- причины и советы ----------
  // День, вокруг которого среднее за 7 дней сильнее всего сдвинулось.
  function turningPoint(m, period, dir) {
    const w = windowOf(m, period);
    let best = null;
    for (const d of dayList(addDays(w.prevFrom, 7), addDays(w.to, -6))) {
      const a = avg(m.map, dayList(addDays(d, -7), addDays(d, -1))), b = avg(m.map, dayList(d, addDays(d, 6)));
      if (!(a > 0) || !(b > 0)) continue;
      const c = Math.log(b / a) * dir;
      if (c > 0.35 && (!best || c > best.c)) best = { c, day: d, from: a, to: b };
    }
    return best;
  }

  function story(M, period) {
    const out = { lead: null, turn: null, sources: [], sourceDir: 0, checks: [] };
    const p = M.get('players'); if (!p) return out;
    const s = stat(p, period);
    if (s.before === null) out.lead = { tone: 0, title: `В среднем ${num(s.now)} ${plural(Math.round(s.now), 'игрок', 'игрока', 'игроков')} в день`, text: 'Для сравнения с прошлым периодом данных не хватает.' };
    else if (!s.dir) out.lead = { tone: 0, title: 'Число игроков держится на том же уровне' };
    else {
      const r = s.dir > 0 ? s.now / s.before : s.before / s.now;
      out.lead = { tone: s.tone, title: 'Игроков стало ' + (s.dir > 0 ? 'больше' : 'меньше') + ' ' + (r >= 1.5 ? times(r) : 'на' + NB + pct(s.rel)) };
      const t = turningPoint(p, period, s.dir);
      if (t) out.turn = { day: t.day, text: `Перелом около ${longDate(t.day)}: было ${num(t.from)} в день, стало ${num(t.to)}.` };
    }
    // Клики из каталога: сколько прибавил или отнял каждый источник
    const src = ['cover', 'icon', 'my'].map((k) => {
      const c = M.get('clicks_' + k), sh = M.get('shows_' + k), ct = M.get('ctr_' + k);
      if (!c || !sh || !ct) return null;
      const a = stat(c, period), b = stat(sh, period), d = stat(ct, period);
      return a.diff === null ? null : { id: 'clicks_' + k, name: c.source, diff: a.diff, now: a.now, before: a.before, shows: b, ctr: d };
    }).filter(Boolean);
    const sum = src.reduce((a, x) => a + x.diff, 0), was = src.reduce((a, x) => a + x.before, 0);
    if (s.dir && was && Math.sign(sum) === s.dir && Math.abs(sum) / was > 0.05) {
      out.sourceDir = s.dir;
      out.sources = src.filter((x) => Math.sign(x.diff) === s.dir).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).map((x) => ({
        id: x.id, name: x.name, diff: x.diff, share: x.diff / sum,
        text: `показы ${x.shows.text}, CTR ${x.ctr.noise ? 'без изменений' : x.ctr.text}`
      }));
    }
    // Что проверить: где отрыв от лидеров категорий больше всего
    const c = [];
    const gap = (id, title, text, nav) => {
      const m = M.get(id); if (!m) return;
      const l = leaders(m, period); if (!l) return;
      if (m.absent) { if (l.lo > 0.5) c.push({ id, nav, gap: 1.2, title: title[1], text: `У лидеров категорий ${l.text} показа на игрока в день.` }); return; }
      const v = stat(m, period).now; if (!isNum(v) || v <= 0) return;
      const g = l.lo / v; if (g < 1.25) return;
      c.push({ id, nav, gap: Math.log(g), title: title[0], text: `${fmt(v, m.unit)} против ${l.text}${m.unit && m.unit !== '%' ? NB + m.unit : ''} у лидеров. ${text}` });
    };
    gap('ctr_cover', ['Обложка собирает мало кликов'], 'Попробуйте другую в A/B-тесте.', 'abt');
    gap('ctr_icon', ['Иконка собирает мало кликов'], 'Попробуйте другую в A/B-тесте.', 'abt');
    gap('time', ['Играют недолго'], 'Посмотрите, на какой минуте уходят.', null);
    gap('retention_d1', ['Мало кто возвращается завтра'], 'Нужен повод зайти ещё раз.', null);
    gap('rewarded', ['Мало рекламы за награду', 'Нет рекламы за награду'], '', null);
    const ld = M.get('load75');
    if (ld) { const v = stat(ld, period).now; if (v > 12) c.push({ id: 'load75', gap: 0.5, title: 'Долгая загрузка', text: `Каждый четвёртый ждёт больше ${fmt(v, 'сек')}.` }); }
    const seen = new Set();
    out.checks = c.sort((a, b) => b.gap - a.gap).filter((x) => !(x.nav && seen.has(x.nav)) && seen.add(x.nav || x.id)).slice(0, 3);
    return out;
  }

  const api = { plural, hide: false, build, monthSpan, windowOf, avg, stat, lineStat, leaders, buckets, ticks, story, turningPoint, dayList, addDays, isNum, num, fmt, pct, times, days, shortDate, fullDate, monthName, monthWord, range };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.defineProperty(window, '__ympCore', { value: api, configurable: true });
})();
