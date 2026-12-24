// Берёт из CHANGELOG.md название и описание версии для выпуска на GitHub.
// Запуск: node scripts/notes.mjs 4.17.0   Печатает название, описание кладёт в dist/notes.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), version = process.argv[2];
const parts = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n').split(/^## /m).slice(1);
const part = parts.find((x) => x.startsWith(version + ':')), [title, ...text] = (part || '').split('\n'), body = text.join('\n').trim();
if (!version || !body) { console.error(`В CHANGELOG.md нет описания версии ${version}`); process.exit(1); }
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/notes.md'), body + '\n');
console.log(title.trim());
