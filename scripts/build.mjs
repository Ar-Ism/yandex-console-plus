// Собирает из папки extension три файла: архив, скрипт для Tampermonkey и архив для магазина Chrome.
// Запуск: node scripts/build.mjs   Результат: dist/yandex-console-plus.zip, dist/yandex-console-plus.user.js и dist/chrome-web-store.zip
// В магазине у расширения своё название и значок, они лежат в папке store.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'extension'), out = path.join(root, 'dist');
const read = (f) => fs.readFileSync(path.join(src, f), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('manifest.json'));
const [page] = manifest.content_scripts;
// страж помнит, что сломалось, только для своей версии: номер в нём должен совпадать
if (!read('guard.js').includes(`VERSION = '${manifest.version}'`)) throw new Error('номер версии в guard.js не совпадает с manifest.json');
// адрес репозитория: в GitHub Actions известен сам, на своём компьютере берётся из package.json
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const repo = process.env.GITHUB_REPOSITORY || pkg.config?.repo || '';
const home = repo && `https://github.com/${repo}`;

const shop = path.join(root, 'store'), listing = JSON.parse(fs.readFileSync(path.join(shop, 'listing.json'), 'utf8'));

function userscript() {
  const file = 'yandex-console-plus.user.js';
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(src, 'icons/48.png')).toString('base64');
  const head = [
    ['name', manifest.name], ['name:en', listing.en.name], ['namespace', home || 'yandex-console-plus'], ['version', manifest.version], ['description', manifest.description], ['description:en', listing.en.description],
    ['license', pkg.license], ['icon', icon], ...page.matches.map((m) => ['match', m]),
    ['run-at', 'document-start'], ['grant', 'none'], ['sandbox', 'raw'], ['inject-into', 'page'], ['noframes', ''],
    ...(home ? [['homepageURL', home], ['supportURL', home + '/issues'],
      ['updateURL', `${home}/releases/latest/download/${file}`], ['downloadURL', `${home}/releases/latest/download/${file}`]] : []),
  ];
  const css = page.css.map(read).join('\n').replace(/[\\`]|\$\{/g, '\\$&');
  fs.writeFileSync(path.join(out, file), [
    '// ==UserScript==', ...head.map(([k, v]) => `// @${k.padEnd(12)} ${v}`.trimEnd()), '// ==/UserScript==', '',
    '// Файл собран автоматически, исходный код лежит в папке extension.',
    '(function () {', "  const style = document.createElement('style');", '  style.textContent = `' + css + '`;',
    '  const put = () => document.documentElement && !document.documentElement.append(style);',
    '  if (!put()) new MutationObserver((_, o) => { if (put()) o.disconnect(); }).observe(document, { childList: true });', '})();', '',
    ...page.js.map(read),
  ].join('\n'));
}

const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (b) => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(target, folder, change = (f, data) => data, extra = []) {
  const files = fs.readdirSync(src, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => fs.statSync(path.join(src, f)).isFile()).sort();
  const parts = [], index = [];
  let at = 0;
  for (const [f, data] of [...extra, ...files.map((x) => [x, change(x, fs.readFileSync(path.join(src, x)))])]) {
    const body = zlib.deflateRawSync(data, { level: 9 }), name = Buffer.from(folder + f);
    const meta = Buffer.alloc(26);
    // версия 2.0, имена в UTF-8, сжатие deflate, дата постоянная: одинаковый код даёт одинаковый архив
    [20, 0x800, 8, 0, 0x5c21].forEach((v, i) => meta.writeUInt16LE(v, i * 2));
    [crc32(data), body.length, data.length].forEach((v, i) => meta.writeUInt32LE(v, 10 + i * 4));
    meta.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04'), meta, name, body]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    index.push(Buffer.concat([Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), meta, tail, name]));
    parts.push(local); at += local.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(18);
  end.writeUInt16LE(parts.length, 4); end.writeUInt16LE(parts.length, 6); end.writeUInt32LE(dir.length, 8); end.writeUInt32LE(at, 12);
  fs.writeFileSync(path.join(out, target), Buffer.concat([...parts, dir, Buffer.from('PK\x05\x06'), end]));
}

fs.mkdirSync(out, { recursive: true });
userscript(); zip('yandex-console-plus.zip', 'yandex-console-plus/');
for (const { name, description } of Object.values(listing)) if (name.length > 75 || description.length > 132) throw new Error('название или описание длиннее, чем разрешает магазин');
// магазин сам показывает русскую страницу тем, у кого браузер на русском, остальным английскую
const locales = Object.entries(listing).map(([lang, x]) => [`_locales/${lang}/messages.json`, Buffer.from(JSON.stringify({ name: { message: x.name }, description: { message: x.description } }, null, 2) + '\n')]);
zip('chrome-web-store.zip', '', (f, data) => {
  if (f.startsWith('icons/')) return fs.readFileSync(path.join(shop, f));
  if (f === 'manifest.json') return Buffer.from(JSON.stringify({ ...manifest, name: '__MSG_name__', description: '__MSG_description__', default_locale: 'en' }, null, 2) + '\n');
  return f.endsWith('.js') ? Buffer.from(read(f).replaceAll(manifest.name, listing.en.name)) : data;
}, locales);
for (const f of fs.readdirSync(out).filter((x) => /\.(js|zip)$/.test(x))) console.log(f, Math.round(fs.statSync(path.join(out, f)).size / 1024) + ' КБ');
