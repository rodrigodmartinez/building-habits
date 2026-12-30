// The quotes are scrambled inside src/quotes.js so nobody reads ahead by accident. To change them:
//   node tools/quotes.mjs out my-quotes.json     writes them out in plain text (spoilers!)
//   node tools/quotes.mjs in my-quotes.json      puts them back, then run node build.mjs
// There must be exactly one for each weekday of 2027, in order. Keep the plain file out of the repository.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const src = join(dirname(fileURLToPath(import.meta.url)), '../src/quotes.js'), [way, file] = process.argv.slice(2);
const days = []; for (let t = Date.UTC(2027, 0, 1); t <= Date.UTC(2027, 11, 31); t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10)); }
const code = readFileSync(src, 'utf8'), pile = /const PILE = `([^`]*)`/;
const xor = (bytes, i) => { let k = (2027 + i * 7919) >>> 0; return bytes.map(b => { k = (Math.imul(k, 1103515245) + 12345) >>> 0; return b ^ (k >>> 16 & 255); }); };
if (way === 'in' && file) {
  const list = JSON.parse(readFileSync(file, 'utf8')), bad = [];
  if (list.length !== days.length) bad.push(`there are ${list.length} quotes and ${days.length} weekdays`);
  list.forEach((q, i) => { if (!q.text || !q.by || !q.from || (q.date && q.date !== days[i])) bad.push(`entry ${i + 1} has something missing or the wrong date`); });
  if (new Set(list.map(q => q.text)).size !== list.length) bad.push('a quote appears twice');
  if (bad.length) { console.error('Nothing changed: ' + bad.join('; ') + '.'); process.exit(1); }
  const rows = list.map((q, i) => Buffer.from(xor(Buffer.from(JSON.stringify([q.text, q.by, q.from, ...(q.original ? [q.original, q.lang || 'pt-BR'] : [])]), 'utf8'), i)).toString('base64'));
  writeFileSync(src, code.replace(pile, () => 'const PILE = `' + rows.join('\n') + '`'));
  console.log(`${rows.length} quotes in place, from ${days[0]} to ${days.at(-1)}.`);
} else if (way === 'out' && file) {
  const list = code.match(pile)[1].trim().split('\n').map((r, i) => { const [text, by, from, original, lang] = JSON.parse(Buffer.from(xor(Buffer.from(r, 'base64'), i)).toString('utf8')); return { date: days[i], text, by, from, ...(original ? { original, lang } : {}) }; });
  writeFileSync(file, JSON.stringify(list, null, 1)); console.log(`${list.length} quotes written to ${file}.`);
} else { console.error('Use: node tools/quotes.mjs out|in <file.json>'); process.exit(1); }
