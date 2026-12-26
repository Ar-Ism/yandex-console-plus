// Окошко у значка расширения: вход в консоль и те же настройки, что под шестерёнкой в ней.
// Рисуется поверх любой страницы в закрытом теневом дереве: ни страница не меняет его вид, ни оно её. Закрылось, и от него ничего не осталось.
(async function () {
  'use strict';
  if (globalThis.ympPanel) { globalThis.ympPanel(); return; }      // второе нажатие закрывает
  const own = location.protocol === 'chrome-extension:';           // родное окно Chrome (panel.html)
  let gone = false;
  globalThis.ympPanel = () => { gone = true; delete globalThis.ympPanel; };
  const send = async (m) => { try { return await chrome.runtime.sendMessage(m); } catch { return null; } };
  const got = await send({ get: 1 });
  if (gone || !got) { delete globalThis.ympPanel; return; }
  const now = { on: true, money: true, bell: true, theme: null, ...got.state };
  const night = matchMedia('(prefers-color-scheme: dark)'), ru = now.lang ? now.lang === 'ru' : /^(ru|be|kk|uk)/.test(navigator.language);
  const say = (a, b) => (ru ? a : b);

  const CSS = `
:host { all: initial !important; position: fixed !important; inset: 0 0 auto auto !important; z-index: 2147483647 !important; }
:host(.own) { display: block !important; position: static !important; }
.box { --card: #ffffff; --ctl: #efefef; --pick: #ffffff; --line: #e9e9e9; --hover: #f4f4f4; --text: #262626; --sub: #696969; --acc: #2d6bc9; --off: #cfcfcf; --edge: #00000017;
  color-scheme: light; box-sizing: border-box; position: fixed; inset: 8px 16px auto auto; width: 300px; margin: 0; padding: 8px; border: 0; border-radius: 14px; overflow: hidden; background: var(--card); color: var(--text);
  box-shadow: 0 0 0 1px var(--edge), 0 14px 40px #00000040; font: 14px/20px "YS Text", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; user-select: none; transition: opacity .14s, translate .14s; }
.box.dark { --card: #242424; --ctl: #2e2e2e; --pick: #474747; --line: #303030; --hover: #2c2c2c; --text: #e6e6e6; --sub: #a3a3a3; --acc: #3d70c6; --off: #4a4a4a; --edge: #ffffff17; color-scheme: dark; box-shadow: 0 0 0 1px var(--edge), 0 14px 40px #00000066; }
.box::backdrop { display: none; }
@starting-style { .box:popover-open { opacity: 0; translate: 0 -6px; } }
.box.own { position: static; border-radius: 0; box-shadow: none; }
* { box-sizing: border-box; }
header { display: flex; align-items: center; gap: 10px; padding: 8px 10px 10px; font-size: 15px; font-weight: 600; }
canvas { width: 24px; height: 24px; }
button { margin: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; outline: 0; }
hr { height: 1px; margin: 8px 10px; border: 0; background: var(--line); }
.row { display: flex; align-items: center; gap: 12px; width: 100%; height: 40px; padding: 0 10px; border-radius: 9px; text-align: start; transition: background-color .16s; }
.row:is(:hover, :focus-visible) { background: var(--hover); }
.row span { flex: 1; }
svg { flex: none; width: 18px; height: 18px; fill: none; stroke: var(--sub); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.row i { flex: none; position: relative; width: 34px; height: 20px; border-radius: 10px; background: var(--off); transition: background-color .16s; }
.row i::after { content: ""; position: absolute; left: 3px; top: 3px; width: 14px; height: 14px; border-radius: 50%; background: #ffffff; transition: transform .16s; }
[aria-checked="true"] i { background: var(--acc); }
[aria-checked="true"] i::after { transform: translateX(14px); }
.row:disabled { background: none; cursor: default; }
.row:disabled > * { opacity: .4; }
.seg { position: relative; display: flex; margin: 2px; padding: 3px; border-radius: 10px; background: var(--ctl); }
.seg::before { content: ""; position: absolute; left: 0; top: 3px; bottom: 3px; width: var(--w, 0); border-radius: 8px; background: var(--pick); box-shadow: 0 1px 2px #00000020; transform: translateX(var(--x, 0)); }
.seg.live::before { transition: transform .18s, width .18s; }
.seg button { flex: 1 1 auto; position: relative; padding: 0 6px; border-radius: 8px; color: var(--sub); font-size: 13px; line-height: 28px; text-align: center; white-space: nowrap; }
.seg button::after { content: attr(data-t); display: block; height: 0; overflow: hidden; visibility: hidden; font-weight: 500; }
.seg button:is(:hover, :focus-visible) { color: var(--text); }
.seg [aria-pressed="true"] { color: var(--text); font-weight: 500; }
@media (prefers-reduced-motion: reduce) { .box, .box *, .box *::before, .box *::after { transition: none !important; } }`;

  const el = (tag, at, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(at || {})) if (k === 'click') n.addEventListener(k, v); else n.setAttribute(k, v); n.append(...kids); return n; };
  const pic = (d) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 16 16'); p.setAttribute('d', d); s.append(p); return s; };
  const GO = 'M9.5 2.7h3.8v3.8M13 3 7.7 8.3M12 9.7v2.1a1.5 1.5 0 0 1-1.5 1.5H4.2a1.5 1.5 0 0 1-1.5-1.5V5.5A1.5 1.5 0 0 1 4.2 4h2.1', COIN = 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM6.6 11.4V4.6h2a1.9 1.9 0 0 1 0 3.8h-3M5.6 9.9h3',
    BELL = 'M4 11.5V7a4 4 0 0 1 8 0v4.5M2.5 11.5h11M6.7 13.8h2.6', PAGE = 'M4.2 2.7h7.6A2.2 2.2 0 0 1 14 4.9v6.2a2.2 2.2 0 0 1-2.2 2.2H4.2A2.2 2.2 0 0 1 2 11.1V4.9A2.2 2.2 0 0 1 4.2 2.7ZM2 6h12M6 6v7.3';

  function set(patch) { Object.assign(now, patch); draw(); send({ set: patch }); }
  const row = (k, d, name, click) => el('button', { class: 'row', role: 'switch', 'data-k': k, click }, pic(d), el('span', {}, name), el('i'));
  const money = row('money', COIN, say('Виджет дохода', 'Revenue widget'), () => set({ money: !now.money })), bell = row('bell', BELL, say('Уведомления', 'Notifications'), () => set({ bell: !now.bell })), look = row('on', PAGE, say('Новое оформление', 'New look'), () => set({ on: !now.on }));
  const themes = [['auto', say('Как в системе', 'System')], ['light', say('Светлая', 'Light')], ['dark', say('Тёмная', 'Dark')]].map(([v, name]) => el('button', { 'data-k': v, 'data-t': name, click: () => { if (now.theme !== v) set({ theme: v }); } }, name));
  const seg = el('div', { class: 'seg', role: 'group', 'aria-label': say('Тема', 'Theme') }, ...themes), face = el('canvas', { width: 48, height: 48 });
  const box = el('div', { class: own ? 'box own' : 'box', role: 'dialog', 'aria-label': got.name, ...(own ? {} : { popover: 'auto' }) },
    el('header', {}, face, el('span', {}, got.name)),
    el('button', { class: 'row', 'data-k': 'open', click: () => { send({ open: 1 }); shut(); } }, pic(GO), el('span', {}, say('Открыть консоль', 'Open console'))),
    el('hr'), money, bell, look, el('hr'), seg);

  function draw() {
    box.classList.toggle('dark', (now.theme || 'auto') === 'auto' ? night.matches : now.theme === 'dark');
    money.setAttribute('aria-checked', String(now.money)); bell.setAttribute('aria-checked', String(now.bell)); look.setAttribute('aria-checked', String(now.on));
    money.disabled = bell.disabled = !now.on;        // в виде Яндекса их нет
    for (const n of themes) n.setAttribute('aria-pressed', String(n.dataset.k === now.theme));
    const on = themes.find((n) => n.dataset.k === now.theme);
    if (on?.offsetWidth) { seg.style.setProperty('--x', on.offsetLeft + 'px'); seg.style.setProperty('--w', on.offsetWidth + 'px'); }
  }

  const host = el('ymp-panel', own ? { class: 'own' } : {}), root = host.attachShadow({ mode: 'closed' }), sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet]; root.append(box);
  const hidden = () => { if (document.hidden) shut(); };
  function shut() {
    if (own) { close(); return; }
    delete globalThis.ympPanel; night.removeEventListener('change', draw); document.removeEventListener('visibilitychange', hidden);
    host.remove();
  }
  // значок рисуем на холсте: картинку по ссылке чужая страница может запретить
  if (got.icon) createImageBitmap(new Blob([Uint8Array.from(atob(got.icon), (c) => c.charCodeAt(0))])).then((b) => face.getContext('2d').drawImage(b, 0, 0, 48, 48), () => {});
  (own ? document.body : document.documentElement).append(host);
  night.addEventListener('change', draw);
  if (!own) {
    globalThis.ympPanel = shut;
    document.addEventListener('visibilitychange', hidden);
    box.addEventListener('toggle', (e) => { if (e.newState === 'closed') shut(); });
    box.showPopover();
  }
  draw();
  requestAnimationFrame(() => seg.classList.add('live'));
})();
