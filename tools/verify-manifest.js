import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
assert.equal(manifest.schemaVersion, 1);
assert.ok(manifest.version);
assert.ok(Array.isArray(manifest.sources) && manifest.sources.length > 0);
assert.ok(Array.isArray(manifest.extractors) && manifest.extractors.length > 0);

const ids = new Set();
for (const item of [...manifest.sources, ...manifest.extractors]) {
  assert.match(item.id, /^[a-z0-9-]+$/);
  assert.ok(!ids.has(item.id), `duplicate registry id: ${item.id}`);
  ids.add(item.id);
  assert.ok(existsSync(new URL(`../${item.entry}`, import.meta.url)), `missing entry: ${item.entry}`);
  for (const path of Object.values(item.scripts || {})) {
    assert.ok(!path.startsWith('/') && !path.includes('..'), `unsafe script path: ${path}`);
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `missing script: ${path}`);
  }
}
console.log(`manifest ok: ${manifest.sources.length} source(s), ${manifest.extractors.length} extractor(s)`);
