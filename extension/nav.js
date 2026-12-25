// Левое меню игры: те же пункты и группы, но в одну строку каждый и целиком на экране.
// Сами пункты остаются родными: клик здесь нажимает настоящую кнопку консоли.
(function () {
  'use strict';
  if (window.__ympOn) return;
  const T = window.__ympT;
  const GROUP = '__gn-composite-bar__group-header__';
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(Boolean).map((x) => T(x))); return n; };
  const nativeBtn = (id) => document.querySelector(`.game-desktop-menu [data-gn-composite-bar-item-id="${CSS.escape(id)}"]`);

  function read(menu) {
    return [...menu.querySelectorAll('[data-gn-composite-bar-item-id]')].map((b) => {
      const id = b.dataset.gnCompositeBarItemId;
      const badge = (b.querySelector('[data-gn-aside-part="title"] .g-label')?.textContent || '').trim();
      let label = (b.getAttribute('aria-label') || b.textContent).trim();
      if (badge && label.endsWith(badge)) label = label.slice(0, -badge.length).trim();
      if (id.startsWith(GROUP)) return { id, label, group: true, open: /_expanded/.test(b.closest('[data-gn-aside-group]')?.className || '') };
      return {
        id, label, badge,
        nested: b.hasAttribute('data-gn-aside-nested'), current: b.getAttribute('aria-current') === 'page', disabled: b.getAttribute('aria-disabled') === 'true'
      };
    });
  }

  // «Развитие игры» с метриками открывают чаще, чем «Привлечение игроков»: ставим эту группу выше
  function raised(items) {
    const from = items.findIndex((it) => it.id === GROUP + 'development'), to = items.findIndex((it) => it.id === GROUP + 'acquisition');
    if (to < 0 || from < to) return items;
    let end = from + 1;
    while (end < items.length && items[end].nested) end++;
    return [...items.slice(0, to), ...items.slice(from, end), ...items.slice(to, from), ...items.slice(end)];
  }
  // «Страны и регионы» у Яндекса висят отдельно внизу; им место рядом с версиями игры
  function ordered(all) {
    const items = raised(all), at = items.findIndex((it) => it.id === 'regions'), head = items.findIndex((it) => it.group);
    if (at < 0 || head < 0 || at < head) return items;
    const list = items.filter((_, i) => i !== at);
    let end = head + 1;
    while (end < list.length && list[end].nested) end++;
    if (end === head + 1) return list;         // группа свёрнута: пункт прячется вместе с ней
    list.splice(end, 0, { ...items[at], nested: true });
    return list;
  }

  // Плавное появление и уход: блок раздвигает соседей, а не перескакивает
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shut = (n) => ({ height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: -(parseFloat(getComputedStyle(n.parentElement).rowGap) || 0) + 'px' });
  const wide = (n) => { const c = getComputedStyle(n); return { height: n.offsetHeight + 'px', opacity: 1, paddingTop: c.paddingTop, paddingBottom: c.paddingBottom, marginTop: c.marginTop, marginBottom: c.marginBottom }; };
  const MOVE = { duration: 220, easing: 'cubic-bezier(.2, 0, 0, 1)' };
  function move(n, from, to) { n.classList.add('ymp-moving'); const a = n.animate([from, to], MOVE); a.onfinish = a.oncancel = () => n.classList.remove('ymp-moving'); return a; }
  const grow = (n) => { if (!calm()) move(n, shut(n), wide(n)); };
  function drop(n) {
    if (n.dataset.bye) return;
    if (calm()) { n.remove(); return; }
    n.dataset.bye = '1'; n.inert = true;
    move(n, wide(n), shut(n)).onfinish = () => n.remove();
  }

  // Пункты живут вместе с меню: меняем только то, что изменилось, остальное стоит на месте
  let bar = null, now = null;        // bar: { nav, nodes }, now: свежие действия и состояние разделов метрик
  const attr = (n, k, v) => { if (v === null) n.removeAttribute(k); else if (n.getAttribute(k) !== v) n.setAttribute(k, v); };
  function make(it) {
    const b = el('button', it.group ? 'ymp-ngroup' : it.id === 'panel' ? 'ymp-nitem ymp-nhome' : 'ymp-nitem'), n = { b };
    b.type = 'button'; b.dataset.k = 'n' + it.id; b.title = it.label;
    if (it.group) b.append(it.label);
    else b.append(n.icon = el('span', 'ymp-nicon'), el('span', 'ymp-nlabel', it.label));
    if (it.id !== 'metrics' || !now) { b.addEventListener('click', () => nativeBtn(it.id)?.click()); return n; }
    // вся строка «Метрики» нажимается целиком, стрелка стоит у самого слова
    b.append(el('span', 'ymp-nfold', icon('M3.5 6 8 10.5 12.5 6')));
    b.addEventListener('click', () => now.toggle());
    const list = el('div', '');
    n.subs = now.items.map(([id, name]) => {
      const x = el('button', 'ymp-nitem', el('span', 'ymp-nlabel', name));
      x.type = 'button'; x.dataset.k = 'nm' + id;
      x.addEventListener('click', () => now.go(id));
      list.append(x);
      return [id, x];
    });
    n.sub = el('div', 'ymp-nsub', list);
    n.sub.setAttribute('role', 'group'); n.sub.setAttribute('aria-label', T('Разделы метрик'));
    return n;
  }
  function dress(n, it) {
    const { b } = n, open = !!n.sub && now.open;
    if (it.group) { attr(b, 'aria-expanded', String(it.open)); return; }
    if (!n.icon.firstChild) { const pic = nativeBtn(it.id)?.querySelector('[data-gn-aside-part="icon"] svg'); if (pic) n.icon.append(pic.cloneNode(true)); }
    if (!it.badge) { n.badge?.remove(); n.badge = null; } else if (!n.badge) b.append(n.badge = el('span', 'ymp-nbadge', it.badge)); else if (n.badge.textContent !== it.badge) n.badge.textContent = it.badge;
    const fresh = now?.news?.[it.id];           // новые отзывы: число справа, само уходит после открытия раздела
    if (!fresh) { n.fresh?.remove(); n.fresh = null; } else { if (!n.fresh) b.append(n.fresh = el('span', 'ymp-new')); if (n.fresh.textContent !== fresh.text) n.fresh.textContent = fresh.text; }
    b.title = fresh ? fresh.title : it.label;
    b.disabled = !!it.disabled;
    attr(b, 'aria-current', it.current && !open ? 'page' : null);
    if (!n.sub) return;
    b.classList.toggle('ymp-nin', it.current && open);
    attr(b, 'aria-expanded', String(open));
    n.sub.classList.toggle('ymp-open', open); n.sub.inert = !open;
    for (const [id, x] of n.subs) attr(x, 'aria-current', it.current && id === now.now ? 'page' : null);
  }
  function build(items) {
    const fresh = !bar;
    if (fresh) { bar = { nav: el('nav', 'ymp ymp-nav'), nodes: new Map() }; bar.nav.setAttribute('aria-label', T('Разделы игры')); }
    const { nav, nodes } = bar, list = ordered(items), ids = new Set(list.map((it) => it.id)), come = [];
    for (const [id, n] of nodes) if (!ids.has(id)) { nodes.delete(id); for (const x of [n.b, n.sub]) if (x) { if (n.nested && nav.isConnected) drop(x); else x.remove(); } }
    let at = nav.firstElementChild;
    const put = (x) => { while (at?.dataset.bye) at = at.nextElementSibling; if (at === x) at = at.nextElementSibling; else nav.insertBefore(x, at); };
    for (const it of list) {
      let n = nodes.get(it.id);
      if (!n) { nodes.set(it.id, n = make(it)); if (!fresh && it.nested) come.push(n.b, ...(n.sub && now.open ? [n.sub] : [])); }
      n.nested = it.nested;
      put(n.b); if (n.sub) put(n.sub);
      dress(n, it);
    }
    if (nav.isConnected) come.forEach(grow);
    return nav;
  }

  const NS = 'http://www.w3.org/2000/svg';
  function icon(d) {
    const g = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' })) g.setAttribute(k, v);
    p.setAttribute('d', d); g.append(p);
    return g;
  }
  let watched = null, ro = null, lastCurrent = null;
  function sync(on, again, tree) {
    const html = document.documentElement, menu = document.querySelector('.game-desktop-menu');
    const aside = menu?.querySelector('[data-gn-aside-panel]'), holder = menu?.querySelector('[data-gn-aside-current-container]');
    if (aside && aside !== watched) { watched = aside; ro?.disconnect(); ro = new ResizeObserver(again); ro.observe(aside); }
    const items = on && holder && aside.offsetWidth > 160 ? read(menu) : [];   // свёрнутое меню остаётся родным
    html.classList.toggle('ymp-navon', items.length > 0);
    if (!items.length) { bar?.nav.remove(); bar = null; return; }
    now = tree;
    const sig = JSON.stringify([items, tree]);
    if (bar?.nav.dataset.sig === sig && bar.nav.parentElement === holder) return;
    const nav = build(items);
    nav.dataset.sig = sig;
    if (nav.parentElement !== holder) holder.append(nav);
    const cur = nav.querySelector('[aria-current]');
    if (cur && cur.dataset.k !== lastCurrent) {
      lastCurrent = cur.dataset.k;
      const box = menu.querySelector('[data-gn-aside-scrollport]'), a = cur.getBoundingClientRect(), v = box?.getBoundingClientRect();
      if (v && (a.bottom > v.bottom || a.top < v.top)) box.scrollTop += a.top - v.top - v.height / 2;
    }
  }
  // Панель управления: доли стран и платформ списком. Числа берём из подписей родного графика.
  function shares(on) {
    document.querySelectorAll('[data-qa^="distribution-"]').forEach((box) => {
      const old = box.nextElementSibling?.classList.contains('ymp-dist') ? box.nextElementSibling : null;
      const rows = on ? [...box.querySelectorAll('.highcharts-legend-item text')].map((n) => n.textContent.replace(/\u00a0/g, ' ').match(/^(.+?)\s+([\d.,]+)\s*%$/)).filter(Boolean) : [];
      if (!rows.length) { old?.remove(); return; }
      const sig = rows.map((m) => m[0]).join('|');
      if (old && old.dataset.sig === sig) return;
      const list = el('ul', 'ymp ymp-dist');
      list.dataset.sig = sig;
      list.style.gridTemplateRows = `repeat(${rows.length > 5 ? Math.ceil(rows.length / 2) : rows.length}, auto)`;
      for (const [, name, pct] of rows) {
        const bar = el('i');
        bar.style.setProperty('--p', parseFloat(pct.replace(',', '.')) + '%');
        const label = el('span', '', name); label.title = name;
        list.append(el('li', '', label, bar, el('b', '', pct + '%')));
      }
      if (old) old.replaceWith(list); else box.after(list);
    });
  }

  // Рейтинг цветной плашкой в списке игр и на панели управления. С 71 зелёный, как в каталоге Яндекс Игр;
  // до 30 красный: такие игры снимают с публикации (правило 2.13).
  const level = (n) => (n > 80 ? 'top' : n > 70 ? 'good' : n > 30 ? 'mid' : 'low');
  function ratings() {
    document.querySelectorAll('.games-table :is(.game-rating, [data-ymp-col$="Rating"]) .g-label, [data-qa="panel-widget-rating"] .g-label').forEach((label) => {
      const n = parseFloat(label.textContent.replace(',', '.'));
      if (!Number.isFinite(n)) delete label.dataset.ympRate;
      else if (label.dataset.ympRate !== level(n)) label.dataset.ympRate = level(n);
    });
  }
  // Блок игры и «Панель управления» одна плашка: нажатие на картинку или название тоже открывает панель
  document.addEventListener('click', (ev) => {
    if (!document.documentElement.classList.contains('ymp-navon') || !ev.target.closest?.('.game-identity') || ev.target.closest('button, a, .ymp-ids, [data-qa="game-id"]')) return;
    nativeBtn('panel')?.click();
  });

  // Копирование ID и ссылки: две кнопки под названием игры, те же кнопки у картинки в свёрнутом меню
  // и пункт в меню «…» в списке игр. У черновиков страницы в каталоге нет, для них остаётся только ID.
  const LINK = 'M6.6 9.4a2.6 2.6 0 0 0 3.7 0l2.4-2.4a2.6 2.6 0 0 0-3.7-3.7L7.9 4.4M9.4 6.6a2.6 2.6 0 0 0-3.7 0L3.3 9A2.6 2.6 0 0 0 7 12.7l1.1-1.1', COPY = 'M6 6V4.2C6 3.5 6.5 3 7.2 3h4.6c.7 0 1.2.5 1.2 1.2v4.6c0 .7-.5 1.2-1.2 1.2H10M4.2 6h4.6c.7 0 1.2.5 1.2 1.2v4.6c0 .7-.5 1.2-1.2 1.2H4.2C3.5 13 3 12.5 3 11.8V7.2C3 6.5 3.5 6 4.2 6z';
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* пробуем по-старому */ }
    const box = document.createElement('textarea');
    box.value = text; box.className = 'ymp'; box.style.cssText = 'position:fixed;opacity:0';
    document.body.append(box); box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
  // Консоль сама присылает название и разделы игры. По меню это узнать нельзя: в сложенных группах пунктов нет.
  const known = new Map();
  function learn(game, data) {
    if (Array.isArray(data?.sections)) known.set(String(game), { title: data.game?.title || '', live: data.sections.some((x) => x.id === 'published' && x.availability?.enabled !== false) });
  }
  function pair(game, live) {
    const make = (key, text, what, value, path) => {
      const b = el('button', '', el('span', '', text), icon(path));
      b.type = 'button'; b.dataset.k = key; b.title = what;
      let back = 0;
      b.addEventListener('click', async () => {
        const ok = await copy(value);
        b.classList.toggle('ymp-ok', ok); b.replaceChildren(el('span', '', ok ? T('Скопировано') : T('Не вышло')));
        clearTimeout(back);
        back = setTimeout(() => { b.classList.remove('ymp-ok'); b.replaceChildren(el('span', '', text), icon(path)); }, 1400);
      });
      return b;
    };
    const box = el('div', 'ymp ymp-ids', make('cid', 'ID: ' + game, T('Скопировать ID'), game, COPY), live && make('clink', T('Ссылка'), T('Скопировать ссылку на игру'), `https://yandex.${location.hostname.split('.').pop()}/games/app/` + game, LINK));
    box.setAttribute('aria-live', 'polite');
    return box;
  }
  // То же в строке списка игр: ID виден всегда, значки ссылки и каталога появляются по наведению на строку
  const OUT = 'M6.5 3.5H4.7c-.7 0-1.2.5-1.2 1.2v6.6c0 .7.5 1.2 1.2 1.2h6.6c.7 0 1.2-.5 1.2-1.2V9.5M9.5 3.5h3v3M12.5 3.5 7.5 8.5', DONE = 'M3.5 8.5 6.5 11.5 12.5 5';
  function inrow(game, live) {
    const url = `https://yandex.${location.hostname.split('.').pop()}/games/app/` + game, tip = (n, text) => { n.title = text; n.setAttribute('aria-label', text); };
    const make = (cls, what, value, look, done) => {
      const b = el('button', cls, ...look());
      b.type = 'button'; tip(b, what);
      let back = 0;
      b.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const ok = await copy(value);
        // ширина прежняя, чтобы соседние значки не сдвинулись
        if (!b.style.width) b.style.width = b.getBoundingClientRect().width + 'px';
        b.classList.toggle('ymp-ok', ok); b.replaceChildren(...done(ok)); tip(b, ok ? T('Скопировано') : T('Не удалось скопировать'));
        clearTimeout(back);
        back = setTimeout(() => { b.classList.remove('ymp-ok'); b.replaceChildren(...look()); b.style.width = ''; tip(b, what); }, 1400);
      });
      return b;
    };
    const box = el('div', 'ymp ymp-gid', make('ymp-gcopy', T`Скопировать ID ${game}`, game, () => [el('span', '', 'ID ' + game), icon(COPY)], (ok) => [el('span', '', ok ? T('Скопировано') : T('Не вышло'))]));
    if (live) {
      const go = el('a', 'ymp-gopen', icon(OUT));
      go.href = url; go.target = '_blank'; go.rel = 'noopener'; tip(go, T('Открыть в каталоге')); go.addEventListener('click', (ev) => ev.stopPropagation());
      box.append(make('ymp-glink', T('Скопировать ссылку на игру'), url, () => [icon(LINK)], (ok) => [icon(ok ? DONE : LINK)]), go);
    }
    return box;
  }
  // Свёрнутое меню: карточка с названием и кнопками у картинки игры, по наведению, нажатию или с клавиатуры
  let card = null, leave = 0;
  const small = (n) => (document.documentElement.classList.contains('ymp-small') ? n?.closest?.('.game-identity-compact') : null);
  const stay = () => clearTimeout(leave), hide = () => { stay(); card?.remove(); card = null; };
  const later = () => { stay(); leave = setTimeout(hide, 250); };
  function open(at, focus) {
    stay();
    const game = at.dataset.ympGame, info = known.get(game);
    if (!card) {
      card = el('div', 'ymp ymp-idcard', info?.title && el('b', '', info.title), pair(game, info ? info.live : !!nativeBtn('published')));
      card.dataset.game = game;
      card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', T('Скопировать ID или ссылку'));
      const r = at.getBoundingClientRect();
      card.style.left = r.right + 10 + 'px'; card.style.top = r.top - 4 + 'px';
      card.addEventListener('pointerenter', stay); card.addEventListener('pointerleave', later);
      card.addEventListener('focusin', stay); card.addEventListener('focusout', later);
      document.body.append(card);
    }
    if (focus) card.querySelector('button').focus({ preventScroll: true });
  }
  document.addEventListener('pointerover', (ev) => { const at = small(ev.target); if (at) open(at); });
  document.addEventListener('pointerout', (ev) => { if (small(ev.target) && !small(ev.relatedTarget)) later(); });
  document.addEventListener('click', (ev) => { const at = small(ev.target); if (at) open(at); else if (card && !card.contains(ev.target)) hide(); });
  document.addEventListener('keydown', (ev) => {
    const at = small(ev.target);
    if (at && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); open(at, true); }
    else if (ev.key === 'Escape' && card) { const back = card.contains(document.activeElement); hide(); if (back) document.querySelector('.game-identity-compact')?.focus(); }
  });
  function links(on, game) {
    const html = document.documentElement, who = document.querySelector('.game-identity'), compact = !!who?.classList.contains('game-identity-compact');
    const old = document.querySelector('.game-identity > .ymp-ids'), live = known.has(game) ? known.get(game).live : !!nativeBtn('published');
    html.classList.toggle('ymp-small', !!(on && game && compact));
    if (on && game && compact) {
      if (who.dataset.ympGame !== game) { who.dataset.ympGame = game; who.tabIndex = 0; who.setAttribute('role', 'button'); who.setAttribute('aria-label', T('Скопировать ID или ссылку')); }
    } else if (who?.dataset.ympGame) { delete who.dataset.ympGame; for (const k of ['tabindex', 'role', 'aria-label']) who.removeAttribute(k); }
    if (card && (!on || !compact || card.dataset.game !== game)) hide();
    const sig = game + live;
    if (!on || !game || !who || compact || !html.classList.contains('ymp-navon')) old?.remove();
    else if (old?.dataset.sig !== sig || old !== who.lastElementChild) { old?.remove(); const row = pair(game, live); row.dataset.sig = sig; who.append(row); }
    document.querySelectorAll('.g-menu a[href*="/games/app/"]').forEach((a) => {
      const had = a.nextElementSibling?.classList.contains('ymp-copyitem');
      if (had || !on) { if (!on && had) a.nextElementSibling.remove(); return; }
      const b = el('button', a.className.replace('g-list-item-view_hovered_no', '') + ' ymp-copyitem', T('Скопировать ссылку'));
      b.type = 'button'; b.tabIndex = -1; b.setAttribute('role', 'menuitem');
      b.addEventListener('click', async () => {
        b.textContent = await copy(a.href) ? T('Ссылка скопирована') : T('Не удалось скопировать');
        setTimeout(() => b.isConnected && b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })), 900);
      });
      a.after(b);
    });
  }

  Object.defineProperty(window, '__ympNav', { value: { sync, shares, ratings, links, learn, inrow, icon, grow, drop }, configurable: true });
})();
