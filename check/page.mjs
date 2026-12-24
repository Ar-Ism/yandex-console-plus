// Открывает настоящую консоль (её открытый код с сайта) в отдельном Chrome, но на все запросы отвечает придуманными данными.
// Ничего из кода Яндекса здесь не хранится: он скачивается на время проверки.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import answer from './api.mjs';

const HOME = 'https://games.yandex.ru/console/';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export async function grab(url, tries = 3) {
  for (let k = 1; ; k++) {
    try {
      const r = await fetch(url, { headers: { 'accept-language': 'ru' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return { body: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' };
    } catch (e) { if (k >= tries) throw e; await pause(2000 * k); }
  }
}
// номер сборки виден в адресах файлов страницы, вход для этого не нужен
export async function look() {
  const page = await grab(HOME + 'games'), build = page.body.toString('utf8').match(/games-console\/[^"']*?\/([0-9a-f]{12,64})\//)?.[1];
  if (!build) throw new Error('На странице консоли не нашёлся номер сборки');
  return { build, page };
}

const chromes = [process.env.CHROME, '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'];
export async function open({ page, extension, patch = (x) => x }) {
  const exe = chromes.find((f) => f && fs.existsSync(f)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ycp-'));
  if (!exe) throw new Error('Chrome не найден, укажите путь в переменной CHROME');
  const chrome = spawn(exe, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${dir}`, '--no-first-run', '--lang=ru', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const wait = new Map(), files = new Map(), logs = [], asked = new Set();
  let n = 0, rest = '', tab = '';
  const raw = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++n, [ok, no, method]); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0'); });
  const send = (method, params) => raw(method, params, tab);
  const die = (e) => { for (const [, no] of wait.values()) no(e); wait.clear(); };
  chrome.on('exit', () => die(new Error('Chrome закрылся'))); chrome.on('error', die); chrome.stdio[3].on('error', () => {});

  // каждый запрос страницы приходит сюда: файлы консоли берём с сайта, ответы придумываем, остальное не пускаем
  async function serve({ requestId, request }) {
    const u = new URL(request.url), give = (code, type, body) => send('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: [{ name: 'content-type', value: type }, { name: 'access-control-allow-origin', value: '*' }], body: Buffer.from(body).toString('base64') });
    if (u.hostname === 'yastatic.net' || u.pathname === '/console/runtime.json') {
      if (!files.has(u.href)) files.set(u.href, grab(u.href));
      const f = await files.get(u.href).catch(() => null);
      return f ? give(200, f.type, /javascript/.test(f.type) ? patch(f.body.toString('utf8')) : f.body) : give(404, 'text/plain', '');
    }
    if (u.hostname !== 'games.yandex.ru') return send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    if (u.pathname.startsWith('/console/api/')) {
      const name = u.pathname.slice(13), json = request.method === 'GET' || name === 'session' ? answer(name, u.searchParams) : null;
      if (!json) asked.add(request.method + ' ' + name);
      return give(json ? 200 : 404, 'application/json; charset=utf-8', JSON.stringify(json || {}));
    }
    return u.pathname.startsWith('/console') ? give(200, 'text/html; charset=utf-8', page.body) : give(404, 'text/plain', '');
  }
  chrome.stdio[4].on('data', (d) => {
    rest += d;
    for (let i = rest.indexOf('\0'); i >= 0; i = rest.indexOf('\0')) {
      const m = JSON.parse(rest.slice(0, i)); rest = rest.slice(i + 1);
      if (m.id) { const [ok, no, method] = wait.get(m.id) || []; wait.delete(m.id); if (m.error) no?.(new Error(`${method}: ${m.error.message}`)); else ok?.(m.result); }
      else if (m.method === 'Fetch.requestPaused') serve(m.params).catch(() => {});
      else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type)) logs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  });
  const close = async () => { chrome.kill(); await pause(700); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* временная папка */ } };
  try {
    if (extension) await raw('Extensions.loadUnpacked', { path: path.resolve(extension) });
    const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
    tab = (await raw('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await Promise.all([send('Runtime.enable'), send('Page.enable'), send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] }), send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false })]);
  } catch (e) { await close(); throw e; }
  const run = async (code) => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const until = async (code, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await pause(100)) if (await run(code).catch(() => false)) return true; return false; };
  const go = async (where) => { await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: HOME + where }); };
  const shot = async (file) => fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  return { run, until, go, shot, close, pause, send, logs, asked };
}
