// Связь консоли с окошком у значка расширения. Настройки живут на странице (main.js), здесь их только передают.
(function () {
  'use strict';
  const MARK = 'ymp-want-1';        // когда применили последнее нажатие в окошке: старые второй раз не применяем
  let state = null;
  const tell = (name, x) => dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(x ?? null) }));
  // расширение обновили, а страница ещё старая: связи больше нет, это не ошибка
  const send = async (m) => { try { return await chrome.runtime.sendMessage(m); } catch { return null; } };
  const mark = (at) => { try { localStorage.setItem(MARK, String(at)); } catch { /* нет места */ } };
  addEventListener('ymp-state', (e) => {
    try { state = { ...JSON.parse(e.detail), home: location.origin }; } catch { return; }
    send({ state });
  });
  chrome.runtime.onMessage.addListener((m, from, reply) => {
    if (m?.set) { mark(m.at); tell('ymp-set', m.set); }
    if (!state) tell('ymp-ask');
    reply(state);
  });
  // что переключили, пока консоль была закрыта
  send({ hello: 1 }).then((want) => {
    let last = 0;
    try { last = +localStorage.getItem(MARK) || 0; } catch { /* недоступно */ }
    const fresh = Object.entries(want || {}).filter(([, x]) => x.at > last);
    if (!fresh.length) return;
    mark(Math.max(...fresh.map(([, x]) => x.at)));
    tell('ymp-set', Object.fromEntries(fresh.map(([k, x]) => [k, x.v])));
  });
})();
