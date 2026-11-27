import assert from 'node:assert/strict';
import { hydraxApiRequest, parseHydraxResponse, extractHydrax } from '../extractor/hydrax/index.js';

const nodeUrl = 'https://videonode.de/iframe3/hydrax/a9rCpj6LGAx-CefoBJ7rkg';
const nodeResponse = await fetch(nodeUrl, { headers: { 'user-agent': 'Mozilla/5.0' } });
assert.equal(nodeResponse.status, 200, 'captured Hydrax video-node page must be reachable');
const html = await nodeResponse.text();
assert.match(html, /xhr\.open\("POST",\s*"\/api\.php"/);
assert.match(html, /var host = "hydrax"/);
assert.match(html, /response\.embedUrl/);

const request = hydraxApiRequest(nodeUrl);
const apiResponse = await fetch(request.url, {
  method: request.method,
  headers: {
    ...request.headers,
    'user-agent': 'Mozilla/5.0',
    referer: nodeUrl,
    origin: new URL(nodeUrl).origin,
    accept: '*/*'
  },
  body: request.body
});
assert.equal(apiResponse.status, 200, 'captured Hydrax API POST must succeed');
const payload = await apiResponse.json();
const resolved = parseHydraxResponse(payload, nodeUrl, request.url);
assert.equal(resolved.extractor, 'hydrax');

const embedResponse = await fetch(resolved.embedUrl, {
  headers: { 'user-agent': 'Mozilla/5.0', referer: nodeUrl }
});
assert.equal(embedResponse.status, 200, 'Hydrax embed page must be reachable');
const embedHtml = await embedResponse.text();
assert.match(embedHtml, /jwplayer/i, 'captured embed should expose the JWPlayer player structure');
const streams = extractHydrax(embedHtml, resolved.embedUrl);
assert.ok(Array.isArray(streams));
console.log(`Hydrax live flow ok: video-node HTTP ${nodeResponse.status}, PHP API HTTP ${apiResponse.status}, embed HTTP ${embedResponse.status}, ${streams.length} public media/subtitle candidates.`);
