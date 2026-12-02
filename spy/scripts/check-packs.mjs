// Checks all packs (locations and words): format, roles/hints and duplicates (also across packs of the same kind).
// Usage:  node scripts/check-packs.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packs = [];
const ctx = { Spy: { pack: (p) => packs.push(p) }, window: {} };
ctx.window.Spy = ctx.Spy;
vm.createContext(ctx);

vm.runInContext(readFileSync(join(root, 'packs/_list.js'), 'utf8'), ctx);
const list = ctx.window.SPY_PACKS || ctx.SPY_PACKS;
for (const id of list) {
  vm.runInContext(readFileSync(join(root, `packs/${id}.js`), 'utf8'), ctx, { filename: `${id}.js` });
}
vm.runInContext(readFileSync(join(root, 'js/parse.js'), 'utf8'), ctx);
const parse = ctx.window.SpyParse || ctx.SpyParse;

let errors = 0;
const seen = new Map();
let total = 0;
for (const p of packs) {
  const { places, problems } = parse(p.words || p.places);
  const isWords = p.kind === 'words';
  problems.forEach((m) => { console.log(`✗ ${p.id}: ${m}`); errors++; });
  for (const pl of places) {
    total++;
    const key = `${p.kind || 'places'}:` + pl.name.toLowerCase().replace(/[^a-zäöüß0-9]/g, '');
    if (seen.has(key)) { console.log(`✗ Duplicate: "${pl.name}" in ${p.id} and ${seen.get(key)}`); errors++; }
    else seen.set(key, p.id);
    if (!pl.emoji) { console.log(`✗ ${p.id}: "${pl.name}" has no emoji`); errors++; }
    if (pl.roles.length < 3) { console.log(`✗ ${p.id}: "${pl.name}" has only ${pl.roles.length} ${isWords ? 'hints' : 'roles'}`); errors++; }
    if (isWords) {   // a hint must not give the word away
      const parts = pl.name.toLowerCase().split(/[\s-]+/).filter((w) => w.length >= 4);
      pl.roles.forEach((h) => { if (parts.some((w) => h.toLowerCase().includes(w))) { console.log(`✗ ${p.id}: hint "${h}" gives away "${pl.name}"`); errors++; } });
    }
  }
  console.log(`  ${p.icon} ${p.name.padEnd(24)} ${places.length} ${isWords ? 'words' : 'locations'}`);
}
console.log(`\n${packs.length} packs, ${total} entries, ${errors} problems`);
process.exit(errors ? 1 : 0);
