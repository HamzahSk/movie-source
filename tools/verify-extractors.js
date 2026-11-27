import assert from 'node:assert/strict';
import { extractP2p } from '../extractor/p2p/index.js';
import { extractHydrax, hydraxApiRequest, parseHydraxResponse } from '../extractor/hydrax/index.js';
import { parseP2pResponse } from '../extractor/p2p/index.js';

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

const videoNodeUrl = 'https://videonode.de/iframe3/hydrax/sample-id';
const request = hydraxApiRequest(videoNodeUrl);
assert.equal(request.method, 'POST');
assert.equal(request.url, 'https://videonode.de/api.php');
assert.equal(request.headers['content-type'], 'application/x-www-form-urlencoded');
assert.equal(request.body, 'host=hydrax&id=sample-id');
assert.equal(parseHydraxResponse({ embedUrl: 'https://embed.example/player' }, videoNodeUrl, request.url).embedUrl,
  'https://embed.example/player');
assert.throws(() => parseHydraxResponse({ embedUrl: 'javascript:alert(1)' }, videoNodeUrl, request.url));
assert.throws(() => parseHydraxResponse({ embedUrl: 'https://embed.example/player' }, videoNodeUrl, 'https://other.example/api.php'));

const p2pVideoNode = 'https://videonode.de/iframe3/p2p/sample-id';
assert.equal(parseP2pResponse({ embedUrl: 'https://player.example/embed' }, p2pVideoNode, 'https://videonode.de/api.php').extractor, 'p2p');
assert.deepEqual(extractHydrax('<video><source src="/master.m3u8" type="application/x-mpegURL"></video><track kind="subtitles" src="/id.vtt" srclang="id">',
  'https://embed.example/watch'), [
  { url: 'https://embed.example/master.m3u8', kind: 'media', type: 'application/x-mpegURL' },
  { url: 'https://embed.example/id.vtt', kind: 'subtitle', label: 'Subtitle', language: 'id' }
]);

console.log('extractors ok: video-node payloads, P2P compatibility, Hydrax player metadata, subtitles, and DRM filtering');

const { readFileSync } = await import('node:fs');
const fixtureNode = readFileSync(new URL('../extractor/hydrax/fixtures/video-node.html', import.meta.url), 'utf8');
assert.match(fixtureNode, /embedUrl/);
const fixtureApi = JSON.parse(readFileSync(new URL('../extractor/hydrax/fixtures/api.json', import.meta.url), 'utf8'));
assert.equal(parseHydraxResponse(fixtureApi, videoNodeUrl, request.url).extractor, 'hydrax');
console.log('Hydrax fixture capture ok: node/API handoff is validated and the embed is treated as provider-owned.');
