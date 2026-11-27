import { collectMedia } from '../shared.js';
import { parseVideoNodeResponse } from '../shared/video-node.js';

export const id = 'hydrax';

export function extractHydrax(payload, pageUrl) {
  if (typeof payload === 'string') return extractPlayerHtml(payload, pageUrl);
  return collectMedia(payload, pageUrl);
}

function extractPlayerHtml(html, pageUrl) {
  const output = new Map(collectMedia({ html: [] }, pageUrl).map((item) => [item.url, item]));
  const decode = (value) => value.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'");
  const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
    .map((match) => [match[1].toLowerCase(), decode(match[2] ?? match[3] ?? match[4] ?? '')]));
  const addMedia = (raw, type = '') => {
    const items = collectMedia({ url: raw, type }, pageUrl);
    for (const item of items) output.set(item.url, item);
  };
  const addTrack = (raw, label, language) => {
    const item = collectMedia({ kind: 'subtitles', file: raw, label, language }, pageUrl)[0];
    if (item) output.set(item.url, item);
  };

  for (const match of html.matchAll(/<(?:video|source)\b[^>]*>/gi)) {
    const value = attrs(match[0]);
    addMedia(value.src, value.type || '');
  }
  for (const match of html.matchAll(/<track\b[^>]*>/gi)) {
    const value = attrs(match[0]);
    if (!value.kind || /^(?:subtitles|captions)$/i.test(value.kind)) addTrack(value.src, value.label, value.srclang || value['data-language']);
  }
  // JWPlayer exposes these literal metadata fields in its normal playlist/config
  // structures. This reads only string values and never evaluates provider code.
  const text = html.replaceAll('\\/', '/');
  for (const match of text.matchAll(/["'](?:file|fileUrl|src)["']\s*:\s*["']([^"']+)["']/gi)) addMedia(decode(match[1]));
  for (const match of text.matchAll(/["']kind["']\s*:\s*["'](?:subtitles|captions)["'][^{}]{0,1500}?["'](?:file|src|url)["']\s*:\s*["']([^"']+)["']/gi)) {
    addTrack(decode(match[1]), 'Subtitle', null);
  }
  return [...output.values()];
}

/**
 * The captured video-node page submits this exact same-origin form request.
 * The caller observes its response and passes the payload here; this helper
 * never replays the request or interacts with the player page.
 */
export function hydraxApiRequest(videoNodeUrl) {
  const node = new URL(videoNodeUrl);
  const match = node.pathname.match(/^\/iframe3\/hydrax\/([^/]+)\/?$/i);
  if (!match) throw new TypeError('Unsupported Hydrax video-node URL');
  return {
    method: 'POST',
    url: new URL('/api.php', node.origin).href,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ host: 'hydrax', id: match[1] }).toString()
  };
}

export function parseHydraxResponse(payload, videoNodeUrl, apiUrl) {
  return parseVideoNodeResponse({ payload, videoNodeUrl, apiUrl, expectedHost: 'hydrax' });
}
