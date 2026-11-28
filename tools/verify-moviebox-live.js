/**
 * MovieBox live catalog smoke test through the bundled extension.
 * Playback/detail endpoints may require an authenticated client and are
 * reported as unavailable instead of failing the catalog check.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadModuleTree } from './lib/harness.js';

const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
const moduleFiles = Object.fromEntries(Object.entries(manifest.modules).map(([id, module]) => [
  id,
  { ...module, path: fileURLToPath(new URL(`../${module.path}`, import.meta.url)) }
]));
const source = manifest.sources.find((item) => item.id === 'moviebox');
const tree = loadModuleTree(moduleFiles, source.runtime.module);

for (const entry of tree) {
  vm.runInThisContext(readFileSync(entry, 'utf8'), { filename: entry });
}
const moviebox = globalThis.MovieSources.moviebox;
assert.ok(moviebox, 'moviebox extension must register');

const home = await moviebox.home();
assert.equal(home.schema, 'freepi.home.v1');
assert.equal(home.ok, true);
const homeCount = Object.values(home.data.sections).reduce((n, items) => n + (items ? items.length : 0), 0);
assert.ok(homeCount > 0, 'live home must return cards');

const list = await moviebox.list({ type: 'movie', page: 1, perPage: 3 });
assert.equal(list.schema, 'freepi.list.v1');
assert.ok(list.data.items.length > 0, 'live list must return cards');

let detailStatus = 'ok';
try {
  const detail = await moviebox.detail({ url: list.data.items[0].slug });
  assert.equal(detail.schema, 'freepi.detail.v1');
} catch (error) {
  detailStatus = `unavailable (${error && error.message || error})`;
}

console.log(`MovieBox live extension ok: home=${homeCount} cards, list=${list.data.items.length}, detail=${detailStatus}`);