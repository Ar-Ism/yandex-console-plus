// Нажатие на значок расширения: показываем окошко с переключателями (panel.js) поверх открытой страницы.
// Родное окно Chrome у значка всегда с прямыми углами и чужой рамкой, поэтому берём его только там, где рисовать нельзя: новая вкладка, настройки Chrome, магазин.

// Память о последних положениях: нужна, когда консоль не открыта. IndexedDB разрешений не просит.
const base = () => new Promise((ok, no) => {
  const r = indexedDB.open('ymp-memo', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('all');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function memo(k, v) {
  const db = await base(), t = db.transaction('all', v === undefined ? 'readonly' : 'readwrite'), s = t.objectStore('all'), q = v === undefined ? s.get(k) : s.put(v, k);
  return new Promise((ok, no) => { t.oncomplete = () => { db.close(); ok(q.result); }; t.onabort = t.onerror = () => { db.close(); no(t.error); }; });
}

// вкладки без консоли отвечают отказом сразу, уснувшая может молчать, её не ждём
const ask = (tab, m) => Promise.race([chrome.tabs.sendMessage(tab.id, m, { frameId: 0 }).catch(() => null), new Promise((r) => setTimeout(r, 250, null))]);
async function consoles(m) {
  const list = await chrome.tabs.query({}), found = await Promise.all(list.map(async (tab) => ({ tab, state: await ask(tab, m) })));
  return found.filter((x) => x.state).sort((a, b) => (b.tab.lastAccessed || 0) - (a.tab.lastAccessed || 0));
}
async function icon() {
  const bytes = new Uint8Array(await (await fetch(chrome.runtime.getURL('icons/48.png'))).arrayBuffer());
  return btoa(String.fromCharCode(...bytes));
}

let turn = Promise.resolve();       // нажатия записываем по очереди
const JOBS = {
  state: (state) => memo('last', state),
  hello: () => memo('want'),
  async get(_, from) {
    const state = (from.tab && await ask(from.tab, {})) || (await consoles({}))[0]?.state || await memo('last').catch(() => null);
    return { state, name: chrome.runtime.getManifest().name, icon: await icon().catch(() => '') };
  },
  set(patch) {
    const at = Date.now();
    consoles({ set: patch, at });
    return turn = turn.catch(() => {}).then(async () => {
      await memo('want', { ...await memo('want'), ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, { v, at }])) });
      await memo('last', { ...await memo('last'), ...patch });
    });
  },
  async open(_, from) {
    const [last] = (await consoles({})).filter((x) => x.tab.id !== from.tab?.id), home = last?.state.home || (await memo('last').catch(() => null))?.home || 'https://games.yandex.ru';
    if (!last || (from.tab && await ask(from.tab, {}))) { await chrome.tabs.create({ url: home + '/console/games' }); return; }
    await chrome.tabs.update(last.tab.id, { active: true });
    await chrome.windows.update(last.tab.windowId, { focused: true });
  }
};
chrome.runtime.onMessage.addListener((m, from, reply) => {
  const [job] = Object.keys(m || {}).filter((k) => JOBS[k]);
  if (!job) return false;
  Promise.resolve(JOBS[job](m[job], from)).then((x) => reply(x ?? null), () => reply(null));
  return true;
});

chrome.action.onClicked.addListener(async (tab) => {
  try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['panel.js'] }); } catch {
    await chrome.action.setPopup({ tabId: tab.id, popup: 'panel.html' });
    await chrome.action.openPopup({ windowId: tab.windowId }).catch(() => {});
    await chrome.action.setPopup({ tabId: tab.id, popup: '' }).catch(() => {});
  }
});
