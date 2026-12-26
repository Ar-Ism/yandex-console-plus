// Отправляет собранный архив в магазин Chrome: node scripts/store.mjs [status|send]
// В папке ~/.chrome-store, вне проекта: key.json (ключ служебного аккаунта Google) и publisher.txt (номер издателя).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSign } from 'node:crypto';

const API = 'https://chromewebstore.googleapis.com/';
const home = process.env.CHROME_STORE || path.join(os.homedir(), '.chrome-store'), file = path.join(home, 'key.json'), zip = new URL('../dist/chrome-web-store.zip', import.meta.url);
const stop = (text) => { throw new Error(text); };
process.on('uncaughtException', (e) => { console.error(e.message); process.exitCode = 1; });
if (!fs.existsSync(file)) stop('Нет ключа: ' + file);
const ITEM = `publishers/${fs.readFileSync(path.join(home, 'publisher.txt'), 'utf8').trim()}/items/oilinbimfjogffbklignliahffjbimgn`;

async function token() {
  const key = JSON.parse(fs.readFileSync(file, 'utf8')), now = Math.floor(Date.now() / 1000), enc = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const body = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/chromewebstore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 });
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: body + '.' + createSign('RSA-SHA256').update(body).sign(key.private_key, 'base64url') }) }), j = await res.json();
  if (!j.access_token) stop(`Google не принял ключ: ${j.error} ${j.error_description || ''}`);
  return j.access_token;
}
const auth = { Authorization: 'Bearer ' + await token() };
async function call(method, url, body) {
  const res = await fetch(API + url, { method, headers: auth, body, signal: AbortSignal.timeout(60000) }), text = await res.text();
  if (!res.ok) stop(`Магазин ответил ${res.status}: ${text.slice(0, 600)}`);
  return JSON.parse(text || '{}');
}
const status = () => call('GET', `v2/${ITEM}:fetchStatus`);

if (process.argv[2] === 'send') {
  if (!fs.existsSync(zip)) stop('Сначала npm run build');
  let state = (await call('POST', `upload/v2/${ITEM}:upload`, fs.readFileSync(zip))).uploadState;
  for (let n = 0; /PROGRESS/.test(state) && n < 20; n++) { await new Promise((r) => setTimeout(r, 3000)); state = (await status()).lastAsyncUploadState; }
  if (!/SUCCE/.test(state)) stop('Архив не загрузился: ' + state);
  console.log('Архив загружен, отправляю на проверку');
  console.log(JSON.stringify(await call('POST', `v2/${ITEM}:publish`), null, 2));
} else console.log(JSON.stringify(await status(), null, 2));
