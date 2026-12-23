// Extract Open P.C.'s built data (corrections already applied) from the pinned submodule.
//   npm run sync-data             write src/data/generated/{openpc,texts}.json
//   npm run sync-data -- --check  fail if those files are stale
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'vendor/OpenPC/OpenPC.html');
const outDir = path.join(root, 'src/data/generated');
const BEGIN = '/* OPC:DATA:BEGIN */', END = '/* OPC:DATA:END */';
const fail = msg => { console.error('sync-openpc: ' + msg); process.exit(1); };

if (!fs.existsSync(src)) fail('vendor/OpenPC is missing. Run: git submodule update --init');
const page = fs.readFileSync(src, 'utf8');
const a = page.indexOf(BEGIN), b = page.indexOf(END);
if (a < 0 || b < a) fail('data markers not found in OpenPC.html');
const data = JSON.parse(page.slice(a + BEGIN.length, b).trim()
  .replace(/^window\.OPC_DATA\s*=\s*/, '').replace(/;\s*$/, ''));

const { offenses, texts, meta } = data;
if (!Array.isArray(offenses) || !texts || !meta) fail('expected offenses, texts and meta');

const yn = v => typeof v === 'string' && /^[YNC]$/.test(v);
const str = v => typeof v === 'string', bool = v => typeof v === 'boolean';
const SHAPE = {
  id: str, code: str, section: str, base: str, severity: v => /^[FMIE]$/.test(v), wobbler: bool, desc: str, sentence: str,
  expMax: v => v === null || ['y', 'm', 'd'].every(k => Number.isInteger(v[k])), pc1170h: bool,
  strike: yn, serious: yn, violent: yn, superStrike: yn, sexReg: yn,
  notes: v => v && typeof v === 'object', cats: Array.isArray, hasText: bool,
};
const ids = new Set();
for (const o of offenses) {
  for (const k in SHAPE) if (!(k in o) || !SHAPE[k](o[k])) fail(`${o.id}: field "${k}" has an unexpected value: ${JSON.stringify(o[k])}`);
  for (const k in o) if (!(k in SHAPE)) fail(`${o.id}: new field "${k}"; decide how to use it, then update this script`);
  if (ids.has(o.id)) fail('duplicate id ' + o.id);
  ids.add(o.id);
}
const count = {};
for (const o of offenses) count[o.severity] = (count[o.severity] || 0) + 1;
if (meta.counts.offenses !== offenses.length || meta.counts.texts !== Object.keys(texts).length) fail('counts disagree with meta');
if (offenses.length < 5000 || !count.F || !count.M || !count.E) fail('far fewer offenses than expected');

// One record per line keeps submodule updates reviewable in a diff.
const files = {
  'openpc.json': `{"meta":${JSON.stringify(meta)},\n"offenses":[\n${offenses.map(o => JSON.stringify(o)).join(',\n')}\n]}\n`,
  'texts.json': `{\n${Object.entries(texts).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n')}\n}\n`,
};
const check = process.argv.includes('--check');
for (const [name, body] of Object.entries(files)) {
  const f = path.join(outDir, name);
  if (check) {
    if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== body) fail(`${name} is stale. Run: npm run sync-data`);
  } else {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(f, body);
  }
}
console.log(`${check ? 'Up to date' : 'Wrote'}: ${offenses.length} offenses (${Object.entries(count).map(([k, n]) => n + ' ' + k).join(', ')}), ` +
  `${Object.keys(texts).length} statute texts, ${meta.counts.corrections} corrections, generated ${meta.generated}`);
