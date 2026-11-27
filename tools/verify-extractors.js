import assert from 'node:assert/strict';
import { extractP2p } from '../extractor/p2p/index.js';
import { extractHydrax } from '../extractor/hydrax/index.js';

const payload = {
  sources: [{ file: '//media.example/master.m3u8', type: 'hls' }],
  tracks: [{ kind: 'captions', file: '/subtitles/id.vtt', srclang: 'id', label: 'Indonesia' }],
  drm: { file: 'https://media.example/protected.mpd', type: 'dash' }
};

for (const extract of [extractP2p, extractHydrax]) {
  const items = extract(payload, 'https://provider.example/embed');
  assert.equal(items.length, 2);
  assert.deepEqual(items.map(item => item.kind).sort(), ['media', 'subtitle']);
  assert.ok(items.some(item => item.url === 'https://media.example/master.m3u8'));
  assert.ok(items.some(item => item.url === 'https://provider.example/subtitles/id.vtt' && item.language === 'id'));
  assert.ok(items.every(item => !item.url.includes('protected')));
  assert.deepEqual(extract({ file: 'javascript:alert(1)' }, 'https://provider.example/'), []);
}

console.log('extractors ok: P2P and Hydrax media, subtitle, and DRM handling');
