/**
 * Validates manifests and extension configs against schemas, and checks every
 * registered module hash against its on-disk file — mirroring the Android
 * SourceModuleStore checks.
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compile, loadSchema, collectRefs } from './lib/schema-validate.js';
import { loadModuleTree } from './lib/harness.js';

const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));

// 1. manifest shape
const manifestRefs = collectRefs(loadSchema('manifest.json'));
const manifestRefsWithCard = collectRefs(loadSchema('card.json'));
for (const [key, value] of manifestRefsWithCard) manifestRefs.set(key, value);
compile(loadSchema('manifest.json'), manifestRefs)(manifest);

assert.equal(manifest.schemaVersion, 1, 'schemaVersion must be 1');
assert.equal(manifest.runtimeVersion, 1, 'runtimeVersion must stay 1 (Android compatibility)');
assert.ok(manifest.version);

// 2. unique ids, safe paths, existing files
const ids = new Set();
for (const item of [...manifest.sources, ...manifest.extractors]) {
  assert.match(item.id, /^[a-z0-9-]+$/, `invalid id: ${item.id}`);
  assert.ok(!ids.has(item.id), `duplicate registry id: ${item.id}`);
  ids.add(item.id);
  assert.ok(!item.entry.includes('..') && !item.entry.startsWith('/'), `unsafe entry: ${item.entry}`);
  assert.ok(existsSync(new URL(`../${item.entry}`, import.meta.url)), `missing entry: ${item.entry}`);
}

// 3. every source wire-up
for (const source of manifest.sources) {
  assert.ok(source.runtime && source.runtime.version === 1, `source ${source.id} runtime.version`);
  assert.match(source.runtime.export, /^[a-z0-9-]+$/);
  assert.ok(manifest.modules[source.runtime.module], `source ${source.id} references unknown module ${source.runtime.module}`);
  assert.ok(Array.isArray(source.operations) && source.operations.length > 0, `source ${source.id} needs operations`);
  for (const operation of source.operations) {
    assert.ok(['home', 'search', 'list', 'detail', 'episodes', 'stream'].includes(operation), `unknown op ${operation}`);
  }
}

// 4. module hashes, dependency acyclicity, resolvable trees
const moduleFiles = new Map();
for (const [id, module] of Object.entries(manifest.modules)) {
  assert.ok(!module.path.includes('..') && !module.path.startsWith('/'), `unsafe module path: ${module.path}`);
  assert.match(module.sha256, /^[a-f0-9]{64}$/, `bad sha256 for ${id}`);
  const file = new URL(`../${module.path}`, import.meta.url);
  assert.ok(existsSync(file), `missing module file: ${module.path}`);
  const text = readFileSync(file, 'utf8');
  assert.equal(createHash('sha256').update(text).digest('hex'), module.sha256, `hash mismatch for module ${id} (${module.path}): run npm run build`);
  assert.ok(Array.isArray(module.dependencies), `module ${id} needs a dependencies array`);
  moduleFiles.set(id, module);
}

for (const source of manifest.sources) {
  loadModuleTree(moduleFiles, source.runtime.module); // throws on unknown/cyclic deps
}

// 5. extension config aligns with manifest entry
for (const source of manifest.sources) {
  const config = JSON.parse(readFileSync(new URL(`../extensions/${source.id}/config.json`, import.meta.url), 'utf8'));
  compile(loadSchema('extension-config.json'))(config);
  assert.equal(config.id, source.id);
  assert.deepEqual(config.operations, source.operations, `config/manifest operations mismatch for ${source.id}`);
  assert.deepEqual(config.dependencies || [], source.dependencies || [], `config/manifest dependencies mismatch for ${source.id}`);
}

console.log(`manifest ok: ${manifest.sources.length} source(s), ${manifest.extractors.length} extractor(s), ${Object.keys(manifest.modules).length} module(s), schemaVersion=${manifest.schemaVersion} runtimeVersion=${manifest.runtimeVersion}`);
console.log(`sources: ${manifest.sources.map((s) => `${s.id}@${s.version} (${s.operations.join('/')})`).join(' | ')}`);
console.log(`modules: ${Object.keys(manifest.modules).join(', ')}`);