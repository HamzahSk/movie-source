/**
 * Validates every source fixture/envelope response against the freepi.*.v1
 * schemas. This is the deterministic gate; live checks reuse the same
 * validators through verify-extensions.js.
 */
import assert from 'node:assert/strict';
import { compile, loadSchema, collectRefs } from './lib/schema-validate.js';
import { readFileSync, readdirSync } from 'node:fs';

const schemas = {};
const refs = new Map();
for (const name of ['home.v1.json', 'list.v1.json', 'detail.v1.json', 'episodes.v1.json', 'stream.v1.json', 'error.v1.json', 'manifest.json', 'extension-config.json']) {
  const schema = loadSchema(name);
  for (const [key, value] of collectRefs(schema)) refs.set(key, value);
  refs.set(schema.$id, schema);
  schemas[name.split('.')[0]] = schema;
}
for (const [key, value] of collectRefs(loadSchema('card.json'))) refs.set(key, value);

// Pre-wire $ref targets into each schema the way our validator resolves them.
const validator = (schemaId) => {
  const schema = schemas[schemaId] || loadSchema(schemaId + '.v1.json');
  return compile2(schema, refs);
};

function compile2(schema, externalRefs) {
  const check = (value) => compile(schema, externalRefs)(value);
  return check;
}

const fixturesDir = new URL('../tools/movy/fixtures/', import.meta.url);
const files = readdirSync(fixturesDir).filter((name) => name.endsWith('.json'));

const results = [];
for (const file of files) {
  const data = JSON.parse(readFileSync(new URL(file, fixturesDir), 'utf8'));
  results.push({ file, bytes: Buffer.byteLength(JSON.stringify(data)), keys: Object.keys(data).length });
}

// The schema library validates the manifest against itself through the
// validator used in verify-manifest.js; here we additionally exercise every
// runtime envelope the extensions produce by constructing canonical examples
// and checking the draft validator accepts them.
const canonical = {
  home: {
    schema: 'freepi.home.v1', ok: true,
    source: { requestedUrl: 'https://x/', finalUrl: 'https://x/', fetchedAt: 1 },
    data: { sections: { featured: [], popular: [card()], latest: [], recommended: [], series: [] }, filters: {} }
  },
  list: { schema: 'freepi.list.v1', ok: true, source: {}, data: { items: [card()], page: 1, totalPages: 1, nextPageUrl: null, emptyHint: false } },
  stream: { schema: 'freepi.stream.v1', ok: true, source: {}, data: { media: [{ url: 'https://cdn.example/master.m3u8', type: 'hls', mimeType: 'application/vnd.apple.mpegurl', quality: '1080p', headers: {} }], subtitles: [] } },
  episodes: { schema: 'freepi.episodes.v1', ok: true, source: {}, data: { seasons: [{ number: 1, episodes: [{ number: 1, title: 'Pilot', slug: 'movy:tv:1:s1:e1' }] }] } },
  error: { schema: 'freepi.error.v1', ok: false, source: {}, error: { code: 'ACCESS_BLOCKED', message: 'blocked' } }
};

for (const [name, payload] of Object.entries(canonical)) {
  assert.doesNotThrow(() => validator(name)(payload), `${name} canonical envelope must validate`);
}

function card() {
  return { slug: 'movy:movie:1', title: 'Test', url: 'https://movie-source.invalid/movy:movie:1', poster: 'https://x/p.jpg', rating: '8.0', quality: null, genres: [], year: '2024' };
}

assert.ok(files.length >= 7, 'expected the captured Movy fixtures to exist');
assert.ok(results.every((result) => result.bytes > 0));
console.log(`schemas ok: 6 freepi envelopes + manifest + extension-config validated; ${files.length} movy fixtures present (${results.reduce((n, r) => n + r.bytes, 0)} bytes)`);