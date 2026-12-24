// Список игр как таблица: какие столбцы видны, сортировка по любому из них, фильтр по тестам и акциям.
// Тесты, акции и даты лежат в разделах каждой игры: читаем их там же, храним в браузере и изредка обновляем.
(function () {
  'use strict';
  if (window.__ympOn) return;
  const NAV = window.__ympNav, nativeFetch = window.fetch;
  const HOUR = 36e5, STORE = 'ymp-games-1';
  let kit = null, h, btn, ctx = {}, any = false, stuck = false, blocked = false;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOVE = { duration: 220, easing: 'cubic-bezier(.2, 0, 0, 1)' };

  // ---------- что и откуда берём ----------
  const DRAFT = /чернов|draft/i, LIVE = ['active', 'published', 'scheduled', 'checking'];
  const list = (x) => { if (!Array.isArray(x)) throw new Error('незнакомый ответ'); return x; };
  const KINDS = {
    media: {
      name: 'Креативы', one: 'A/B-тест креативов', tone: 1, hash: 'abt', api: 'ab-media', ask: { page: 1, copyEnglish: true },
      icon: 'M3.5 3h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM2.5 11l3-3 2.3 2.3 1.9-1.9 3.8 3.8M10.6 6h.01',
      read(j) {
        const open = new Set((j.audiences || []).map((a) => String(a.experimentId)));
        return list(j.experiments).filter((e) => !e.stopped && (e.started || open.has(String(e.id))) && !DRAFT.test(e.status)).map((e) => ['', e.status || '', e.started ? 'с ' + e.started : '']);
      }
    },
    build: {
      name: 'Сборки', one: 'A/B-тест сборки', tone: 3, hash: 'build-exp', api: 'ab-build', ask: { presentation: 'admin-actions', page: 1 },
      icon: 'M8 1.8 13.5 4.9v6.2L8 14.2 2.5 11.1V4.9ZM2.5 4.9 8 8l5.5-3.1M8 8v6.2',
      read(j) {
        const all = list(j.experiments), e = j.activeId ? all.find((x) => String(x.id) === String(j.activeId)) || {} : null;
        return e && !DRAFT.test(e.status) ? [[e.title || '', e.status || '', '']] : [];
      }
    },
    promo: {
      name: 'Акции', one: 'Акция', tone: 5, hash: 'promos', api: 'game-promos', ask: { pageSize: 50 },
      icon: 'M8.4 2.5h4.1a1 1 0 0 1 1 1v4.1L7.7 13.4a1 1 0 0 1-1.4 0L2.6 9.7a1 1 0 0 1 0-1.4ZM10.8 5.2h.01',
      read: (j) => list(j.rows).filter((r) => LIVE.includes(r.status)).map((r) => [r.title || '', r.statusLabel || '', '', r.endTime || 0])
    },
    dates: {
      read(j) {
        const all = Array.isArray(j.summary) ? j.summary : [], of = (re) => iso(all.find((x) => re.test(x.id + ' ' + x.label))?.value);
        return [of(/перв|first/i), of(/измен|обнов|last|chang|updat|modif/i)];
      }
    }
  };
  const RUN = ['media', 'build', 'promo'];
  function iso(v) {
    const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(v || ''), t = m ? 0 : Date.parse(v);
    return m ? [m[3], m[2].padStart(2, 0), m[1].padStart(2, 0)].join('-') : t ? new Intl.DateTimeFormat('sv-SE').format(t) : '';
  }

  // ---------- запросы и память ----------
  let sess = null;
  let own = blank();                // что знаем об играх этой организации
  const rows = new Map();           // игра -> её строка из ответа консоли
  const lists = new Map();          // поиск и статус -> все игры в порядке Яндекса
  const pages = new Map();          // какие игры на странице -> каким запросом они получены
  // фильтр, живёт до перезагрузки: отмеченные тесты и акции (пусто: неважно) и отмеченные статусы, когда их несколько
  let must = new Set(), mix = null, stat = { all: [], away: null }, cats = null;
  function blank(org) { return { org, by: {}, busy: false, halt: 0, bad: 0 }; }
  const disk = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } };
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify({ ...disk(), [own.org]: own.by })); } catch { /* нет места */ } };
  function seen({ q, headers }) {
    const org = q.get('organization');
    if (own.org !== org) { own = blank(org); own.by = disk()[org] || {}; rows.clear(); lists.clear(); pages.clear(); must = new Set(); mix = cats = null; }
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
  const note = (o, id, k, items) => { (o.by[id] ||= {})[k] = [Date.now(), items]; };
  let timer = 0;
  const again = () => { timer ||= setTimeout(() => { timer = 0; kit?.again(); }, 150); };
  // Игры на экране первыми. Где что-то идёт, сверяем раз в час, остальные тесты и акции раз в три часа, даты два раза в день.
  function pull(ids) {
    const o = own, now = Date.now(), todo = [], need = [...(shown('upd') || shown('add') ? ['dates'] : []), ...RUN];
    if (o.busy || now < o.halt || !ctx.idle) return;
    for (const id of ids) if (rows.get(id)?.canOpen !== false) for (const k of need) { const x = o.by[id]?.[k]; if (!x || now - x[0] > (k === 'dates' ? 12 : x[1].length ? 1 : 3) * HOUR) todo.push([id, k]); }
    if (!todo.length) return;
    o.busy = true;
    let done = 0;
    const work = async () => {
      for (let x; o === own && o.bad < 3 && document.querySelector('main .games-page') && (x = todo.shift());) {
        const [id, k] = x, K = KINDS[k];
        try {
          note(o, id, k, K.read(await (K.api ? get(K.api, { game: id, ...K.ask }) : get(`games/${id}/published`, {}, { 'X-Console-Version-Layout': '1', 'X-Console-Archive-Actions': '1' }))));
        } catch (e) {
          if (e.status === 403 || e.status === 404) note(o, id, k, k === 'dates' ? ['', ''] : []); else o.bad++;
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
    try { note(own, game, k, KINDS[k].read(j)); keep(); } catch { /* незнакомый ответ */ }
  }
  const listKey = (q) => [q.get('q') || '', q.get('filter') || ''].join('|');
  async function roster(q, total) {
    const key = listKey(q), had = lists.get(key);
    if (had && Date.now() - had.at < 6e4 && had.ids.length === total) return had.ids;
    const ids = [];
    for (let n = 0; n * 50 < total; n++) for (const r of list((await get('games', { pageNumber: n, pageSize: 50, q: q.get('q'), filter: q.get('filter') })).rows)) { rows.set(String(r.id), r); ids.push(String(r.id)); }
    const all = [...new Set(ids)];
    lists.set(key, { at: Date.now(), ids: all });
    return all;
  }
  // Яндекс отдаёт список по страницам. Когда включены сортировка или фильтр, страница получает те же строки,
  // но выбранные из всего списка: переключатель страниц, меню и переходы остаются родными.
  async function page(p, q) {
    const res = await p;
    if (!res.ok) return res;
    try {
      const j = await res.clone().json(), plain = list(j.rows).map((r) => String(r.id)), key = listKey(q);
      if (q.get('organization') !== own.org) return res;
      j.rows.forEach((r) => rows.set(String(r.id), r));
      const at = { q, key, no: j.pageNumber, size: j.pageSize, total: j.totalItems, paged: j.totalItems > plain.length };
      if (!at.paged) lists.set(key, { at: Date.now(), ids: plain });
      if (!at.paged || stuck || !arranged()) { pages.set(plain.join(), at); return res; }
      if (mix) await sorted();
      const all = arrange(await roster(q, j.totalItems)), part = all.slice(at.no * at.size, (at.no + 1) * at.size), headers = new Headers(res.headers);
      headers.delete('content-length'); headers.delete('content-encoding');
      pages.set(part.join(), { ...at, made: true });
      return new Response(JSON.stringify({ ...j, rows: part.map((id) => rows.get(id)), totalItems: all.length }), { status: res.status, headers });
    } catch { return res; }
  }
  function wire(url, p, k) {
    kit ||= k;
    const name = url.pathname.split('/console/api/')[1] || '';
    if (name === 'games') return page(p, url.searchParams);
    if (/^(ab-media|ab-build|game-promos|games\/\d+\/published)$/.test(name)) p.then((x) => (x.ok ? x.clone().json() : null)).then((j) => { if (j) learn(name, url.searchParams, j); }).catch(() => {});
    return p;
  }
  // Просим консоль перечитать список: порядок для других страниц знает только её собственный запрос
  function refetch() {
    const node = document.querySelector('main .games-page'), key = node && Object.keys(node).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key && node[key]; f; f = f.return) {
      const c = f.memoizedProps?.client;
      if (typeof c?.refetchQueries !== 'function') continue;
      const predicate = (x) => Array.isArray(x.queryKey) && x.queryKey[x.queryKey.length - 1] === 'games';
      c.removeQueries({ predicate, type: 'inactive' }); c.refetchQueries({ predicate, type: 'active' });
      return true;
    }
    return false;
  }

  // ---------- столбцы, порядок и фильтр ----------
  const COLS = { inc: 'Доход', ruCisRating: 'Рейтинг в РФ и СНГ', worldRating: 'Рейтинг в мире', upd: 'Обновлена', add: 'Добавлена', run: 'Тесты и акции', status: 'Статус' };
  const WIDE = { inc: 'minmax(92px, 1fr)', ruCisRating: 'minmax(74px, .95fr)', worldRating: 'minmax(74px, .95fr)', upd: 'minmax(100px, 1fr)', add: 'minmax(100px, 1fr)', run: 'minmax(88px, 1fr)', status: 'minmax(128px, 1.9fr)' };
  const HINT = { name: ['От А до Я', 'От Я до А'], upd: ['Сначала новые', 'Сначала старые'], add: ['Сначала новые', 'Сначала старые'], run: ['Сначала с тестами', 'Сначала без тестов'], status: ['По алфавиту', 'В обратном порядке'] };
  const now = () => Date.now() / 1000;
  const items = (id, k) => (own.by[id]?.[k]?.[1] || []).filter((x) => !x[3] || x[3] > now());
  const kinds = (id) => RUN.filter((k) => items(id, k).length);
  const known = (id) => rows.get(id)?.canOpen === false || RUN.every((k) => own.by[id]?.[k]);
  const SHOW = { media: 'A/B-тест креативов', build: 'A/B-тест сборки', promo: 'Акция' };
  // Консоль отдаёт список только по одному статусу. Когда отмечено несколько, берём «Все игры» и сверяем их со списками каждого статуса.
  function sorted() {
    if (cats && Date.now() - cats.at < 6e5) return cats.ready;
    const c = cats = { at: Date.now(), by: null };
    const whole = async (filter) => { const ids = new Set(); for (let n = 0, total = 1; n * 50 < total; n++) { const j = await get('games', { pageNumber: n, pageSize: 50, filter }); total = j.totalItems; for (const r of list(j.rows)) ids.add(String(r.id)); } return ids; };
    return c.ready = Promise.all(stat.all.map(async (v) => [v, await whole(v)])).then((x) => { c.by = new Map(x); }, () => { if (cats === c) { cats = null; mix = null; } }).then(again);
  }
  // Снятая с публикации игра подчиняется только своей галочке, даже если у неё есть черновик
  function inMix(id) {
    if (!mix || !cats?.by || mix.length === stat.all.length) return true;
    if (cats.by.get(stat.away)?.has(id)) return mix.includes(stat.away);
    const at = stat.all.filter((v) => v !== stat.away && cats.by.get(v)?.has(id));
    return at.length ? at.some((v) => mix.includes(v)) : stat.all.every((v) => mix.includes(v) !== (v === stat.away));
  }
  const picked = () => !!(mix || must.size), fits = (id) => (!must.size || kinds(id).some((k) => must.has(k))) && inMix(id);
  // «Тесты и акции» показываем сами, только когда где-то что-то идёт
  const shown = (id) => (id === 'inc' && !ctx.sum ? false : kit.st.cols[id] ?? (id === 'run' ? any : id !== 'add'));
  const up = (by) => (by === 'name' || by === 'status' ? 1 : -1);      // куда сортирует первое нажатие
  const order = () => { const s = blocked ? null : kit?.st.sort; return s && (s.by === 'name' || shown(s.by)) ? s : null; };
  const arranged = () => !!(kit?.st.on && (picked() || order()));
  function value(id, by) {
    const r = rows.get(id);
    if (by === 'name') return r?.title || null;
    if (by === 'inc') return ctx.sum && !ctx.sum.wait ? ctx.sum.games.get(id) || 0 : null;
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
  const native = (tr, id) => tr.querySelector(`:scope > [class*="_id_${id}"]`);
  const day = (v) => { const y = v.slice(0, 4) === String(new Date().getFullYear()); return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', ...(y ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(v)).replace(/\sг\.$/, ''); };
  function sorter(id, name) {
    const s = order(), on = s?.by === id, turn = up(id), step = !on ? 0 : s.dir === turn ? 1 : 2, hint = [...(HINT[id] || ['Сначала больше', 'Сначала меньше']), 'Порядок Яндекса'][step];
    const next = [{ by: id, dir: turn }, { by: id, dir: -turn }, null][step];
    const b = btn({ class: 'ymp ymp-sort', 'data-k': 's' + id, 'aria-label': `${name}: ${hint.toLowerCase()}`, title: hint, onclick: () => kit.set({ sort: next }) }, NAV.icon(ARROW));
    b.dataset.sig = [step, on && s.dir].join('|');
    if (on) b.dataset.dir = s.dir > 0 ? 'up' : 'down';
    return b;
  }
  function head(tr, cols) {
    const one = (th, id, name) => {
      const old = th.querySelector(':scope > .ymp-sort'), b = blocked ? null : sorter(id, name), s = order();
      if (old?.dataset.sig !== b?.dataset.sig) { old?.remove(); if (b) th.append(b); }
      if (s?.by === id) th.setAttribute('aria-sort', s.dir > 0 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
    };
    if (tr.firstElementChild) one(tr.firstElementChild, 'name', 'Игра');
    for (const id of cols) { const th = tr.querySelector(`:scope > .ymp-c-${id}`) || native(tr, id); if (th) one(th, id, COLS[id]); }
    const end = tr.lastElementChild;
    if (end && !end.querySelector('.ymp-cfg')) end.append(btn({ class: 'ymp ymp-icon ymp-cfg', 'data-k': 'cfg', 'aria-label': 'Столбцы', title: 'Столбцы', popovertarget: 'ymp-cols' }, NAV.icon(SLIDERS)));
  }
  // Раздел игры открываем через родную ссылку в этой же строке, чтобы страница не загружалась заново
  function jump(e, id, hash) {
    e.stopPropagation();
    const a = e.currentTarget.closest('tr')?.querySelector('.game-open'), url = e.currentTarget.href;
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); a.click();
    let n = 0;
    const go = () => { if (location.pathname.endsWith('/games/' + id)) location.replace('#' + hash); else if (++n < 60) setTimeout(go, 25); else location.assign(url); };
    go();
  }
  const tell = (id, k) => items(id, k).map(([title, status, more, end]) => [KINDS[k].one + (title ? ` «${title}»` : ''), [status, more, end ? 'до ' + day(new Date(end * 1000).toISOString()) : ''].filter(Boolean).join(', ')].filter(Boolean).join(': ')).join('\n');
  function cell(id, k) {
    if (!id) return h('span', { class: 'ymp-bone w0' });
    if (k === 'inc') return ctx.income(id);
    if (k === 'run' && !kinds(id).length) return h('span', { class: 'ymp-mut', title: known(id) ? 'Сейчас ничего не идёт' : 'Загружается' }, known(id) ? '—' : '…');
    if (k === 'run') return h('div', { class: 'ymp-runs' }, kinds(id).map((x) => h('a', { class: `ymp-run ymp-t${KINDS[x].tone}`, href: `/console/games/${id}#${KINDS[x].hash}`, title: tell(id, x), 'aria-label': tell(id, x), 'data-k': x + id, onclick: (e) => jump(e, id, KINDS[x].hash) }, NAV.icon(KINDS[x].icon))));
    const d = own.by[id]?.dates?.[1], v = d?.[k === 'add' ? 0 : 1];
    return v ? h('span', { title: k === 'add' ? 'Первая публикация' : 'Последнее изменение' }, day(v)) : h('span', { class: 'ymp-mut' }, d ? '—' : '…');
  }
  const sigOf = (id, k) => (!id ? 'x' : k === 'inc' ? ctx.incomeSig(id) : k === 'run' ? known(id) + RUN.map((x) => tell(id, x)).join('|') : String(own.by[id]?.dates?.[1]));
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
  // Строки переезжают на новое место, а не перескакивают
  function glide(trs, change) {
    const top = (r) => (r.getClientRects().length ? r.getBoundingClientRect().top : null), was = calm() ? null : trs.map(top);
    change();
    if (was) trs.forEach((r, i) => {
      const t = top(r);
      if (t === null || t === was[i]) return;
      r.animate(was[i] === null ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateY(${was[i] - t}px)` }, { transform: 'none' }], MOVE);
    });
  }
  let last = '', asked = '', before = [];
  function sync(k, c) {
    kit = k; ({ h, btn } = k); ctx = c;
    const html = document.documentElement, root = document.querySelector('main .games-page'), table = root?.querySelector('.games-table');
    if (!root || !c.on || !sess) {
      root?.querySelectorAll('.ymp-gcell, .ymp-sort, .ymp-cfg, .ymp-only').forEach((n) => n.remove());
      root?.querySelectorAll('.games-filters [data-ymp-off]').forEach((n) => n.removeAttribute('data-ymp-off'));
      root?.querySelector('.games-filters')?.removeAttribute('data-ymp-mix');
      root?.querySelectorAll('tbody > tr').forEach((r) => { r.style.removeProperty('order'); r.removeAttribute('data-ymp-off'); });
      html.style.removeProperty('--ymp-gt');
      if (!root) document.querySelectorAll('#ymp-cols, #ymp-only').forEach((n) => n.remove());
      for (const id of Object.keys(COLS)) html.classList.remove('ymp-no-' + id);
      // вид Яндекса: если показана собранная нами страница, просим консоль вернуть свою
      const now = root && !c.on ? [...root.querySelectorAll('.games-table tbody > tr')].map(idOf).filter(Boolean).join() : '';
      if (!now) asked = ''; else if (pages.get(now)?.made && asked !== 'off' + now) { asked = 'off' + now; refetch(); }
      return;
    }
    const trs = [...(table?.querySelectorAll('tbody > tr') || [])], ids = trs.map(idOf), real = ids.filter(Boolean), at = pages.get(real.join()), all = (at && lists.get(at.key)?.ids) || (real.length ? real : before);
    before = all; blocked = !!at?.paged && stuck;
    if (blocked) { must.clear(); mix = null; }
    if (mix && !cats?.by) sorted();
    const chosen = [...must].join() + '/' + (mix ? mix.join() + !!cats?.by : '');
    any = must.size > 0 || all.some((id) => kinds(id).length);
    const cols = Object.keys(COLS).filter(shown);
    for (const id of Object.keys(COLS)) html.classList.toggle('ymp-no-' + id, !shown(id));
    html.style.setProperty('--ymp-gt', ['minmax(136px, 3fr)', ...cols.map((id) => WIDE[id]), '52px'].join(' '));
    const tr = table?.querySelector('thead > tr');
    if (tr) { fill(tr, cols, 'th'); if (real.length) head(tr, cols); }
    trs.forEach((r) => fill(r, cols, 'td'));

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

    filter(root, all); columns();
    if (at?.paged && !lists.get(at.key)) { if (!at.sent) { at.sent = true; roster(at.q, at.total).then(again, () => {}); } }
    if (real.length) pull([...new Set([...real, ...all])]);
    // список разбит на страницы: проверяем, те ли игры показаны, и если нет, просим страницу перечитать его
    const s = order(), raw = s && (s.by === 'inc' ? ctx.sum?.wait : ['upd', 'add', 'run'].includes(s.by) && own.busy);
    if (!at?.paged || raw || stuck || (mix && !cats?.by)) return;
    const full = arranged() ? lists.get(at.key)?.ids : null, need = full ? arrange(full).slice(at.no * at.size, (at.no + 1) * at.size).join() : '';
    if (arranged() ? !full || need === real.join() : !at.made) { asked = ''; return; }
    const what = [real.join(), need, JSON.stringify(s), chosen].join('|');
    if (asked === what) return;
    asked = what;
    if (!refetch()) { stuck = true; again(); }
  }

  // ---------- окошки: столбцы и фильтр ----------
  function pop(id, label, sig, side, make) {
    let n = document.getElementById(id);
    if (!n) {
      n = h('div', { class: 'ymp ymp-pop ymp-menu', id, popover: 'auto', role: 'dialog', 'aria-label': label });
      const hide = () => n.hidePopover();
      n.addEventListener('beforetoggle', (e) => {
        const r = document.querySelector(`[popovertarget="${id}"]`)?.getBoundingClientRect(), wide = document.body.getBoundingClientRect().right;
        if (r) { n.style.top = r.bottom + 6 + 'px'; n.style[side] = Math.max(8, side === 'left' ? r.left : wide - r.right) + 'px'; }
        if (e.newState === 'open') addEventListener('scroll', hide, { once: true, passive: true }); else removeEventListener('scroll', hide);
      });
      document.body.append(n);
    }
    if (n.dataset.sig !== sig) { n.dataset.sig = sig; n.replaceChildren(...make(n)); }
  }
  function columns() {
    const list = Object.keys(COLS).filter((id) => id !== 'inc' || ctx.sum), on = list.map(shown);
    pop('ymp-cols', 'Столбцы', on.join() + list.length, 'right', () => list.map((id, i) => btn({ class: 'ymp-opt', role: 'checkbox', 'aria-checked': String(on[i]), 'data-k': 'c' + id, onclick: () => {
      const { st, set } = kit, cols = { ...st.cols, [id]: !on[i] };
      set({ cols, ...(on[i] && st.sort?.by === id ? { sort: null } : {}) });
    } }, h('span', { class: 'ymp-tick' }, NAV.icon(TICK)), COLS[id])));
  }
  // Кнопка в начале строки, левее статусов. В меню, как в фильтрах магазинов: ничего не отмечено — видно всё, отмечено — видно только отмеченное.
  // Общая строка статусов остаётся простым переключателем, редкий «Сняты с публикации» живёт только в меню.
  const FUNNEL = 'M2.5 3.5h11L9.4 8.4v4.1l-2.8 1.3V8.4Z';
  let usual = 'published';          // последний обычный статус: к нему возвращает сброс
  function filter(root, all) {
    const bar = root.querySelector('.games-filters'), row = bar?.parentElement;
    if (!row) { document.getElementById('ymp-only')?.remove(); return; }
    const segs = [...bar.querySelectorAll('input[type=radio]')].map((el) => ({ el, v: el.value, box: el.closest('label'), name: el.closest('label')?.textContent.trim() || '' }));
    const one = segs.filter((x) => x.v), gone = one.find((x) => /снят|unpublish|withdrawn/i.test(x.name)), cur = segs.find((x) => x.el.checked)?.v ?? '', away = !!gone && cur === gone.v;
    stat = { all: one.map((x) => x.v), away: gone?.v ?? null };
    gone?.box.setAttribute('data-ymp-off', '');
    bar.toggleAttribute('data-ymp-mix', !!mix);
    if (!bar.ympTap) { bar.ympTap = true; bar.addEventListener('click', (e) => { if (e.isTrusted && mix) { mix = null; kit.again(); } }); }
    if (!away && !mix) usual = cur;
    const on = mix || (cur ? [cur] : []), set = (list) => {
      const v = !list.length ? '' : list.length === 1 ? list[0] : null;
      mix = v === null ? list : null;
      const to = segs.find((x) => x.v === (v ?? ''));
      if (to && !to.el.checked) to.el.click();
      kit.again();
    };
    const keys = blocked ? [] : Object.keys(SHOW), count = Object.fromEntries(keys.map((k) => [k, all.filter((id) => items(id, k).length).length])), ready = all.every(known), fail = !ready && Date.now() < own.halt;
    const active = !!(mix || away || must.size), names = [...(mix || away ? one.filter((x) => on.includes(x.v)).map((x) => x.name) : []), ...keys.filter((k) => must.has(k)).map((k) => SHOW[k])];
    kit.place(row, '.ymp-only', names.join(), () => btn({ class: 'ymp ymp-only', 'data-k': 'only', popovertarget: 'ymp-only', 'aria-label': 'Фильтр', title: active ? 'Показаны: ' + names.join(', ') : 'Какие игры показывать', 'aria-pressed': String(active) }, NAV.icon(FUNNEL), 'Фильтр'), (n) => bar.before(n));
    const line = (k, name, yes, off, n, toggle) => btn({ class: 'ymp-opt', role: 'checkbox', 'aria-checked': String(yes), 'data-k': 'o' + k, disabled: off, onclick: toggle }, h('span', { class: 'ymp-tick' }, NAV.icon(TICK)), name, n === null ? null : h('span', { class: 'ymp-mut' }, n));
    pop('ymp-only', 'Какие игры показывать', [JSON.stringify(count), [...must], on, one.map((x) => x.name), ready, fail, active, blocked].join('|'), 'left', () => [
      ...(one.length ? [h('span', { class: 'ymp-setname' }, 'Статус'), ...one.map((x) => line('s' + x.v, x.name, on.includes(x.v), false, null, () => set(blocked ? [x.v] : stat.all.filter((v) => (v === x.v ? !on.includes(v) : on.includes(v))))))] : []),
      ...(keys.length ? [h('span', { class: 'ymp-setname' }, 'Где сейчас идёт'), ...keys.map((k) => line(k, SHOW[k], must.has(k), !count[k] && !must.has(k), count[k] || ready ? count[k] : fail ? '—' : '…', () => { must.delete(k) || must.add(k); kit.again(); }))] : []),
      ...(fail ? [btn({ class: 'ymp-opt', 'data-k': 'oagain', onclick: () => { own.halt = 0; kit.again(); } }, 'Загрузилось не всё, повторить')] : []),
      btn({ class: 'ymp-opt ymp-clear', 'data-k': 'oclear', disabled: !active, onclick: () => { must.clear(); set(mix || away ? (usual ? [usual] : []) : cur ? [cur] : []); } }, 'Сбросить')]);
  }

  Object.defineProperty(window, '__ympTable', { value: { sync, seen, wire }, configurable: true });
})();
