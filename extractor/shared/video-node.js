import { mediaUrl } from '../shared.js';

const SUPPORTED = new Set(['p2p', 'hydrax']);

/** Parse a completed, same-origin video-node PHP response without following its embed. */
export function parseVideoNodeResponse({ payload, videoNodeUrl, apiUrl, expectedHost }) {
  const node = new URL(videoNodeUrl);
  const api = new URL(apiUrl, node);
  const match = node.pathname.match(/^\/iframe3\/(p2p|hydrax)\/([^/]+)\/?$/i);
  if (!match) throw new TypeError('Unsupported video-node URL');
  if (api.origin !== node.origin || api.pathname !== '/api.php') throw new TypeError('Unexpected video-node API URL');
  const kind = String(expectedHost || match[1]).toLowerCase();
  if (!SUPPORTED.has(kind) || kind !== match[1].toLowerCase()) throw new TypeError('Video-node extractor does not match its URL');

  let response = payload;
  if (typeof response === 'string') {
    try { response = JSON.parse(response); } catch { throw new TypeError('Video-node API response is not valid JSON'); }
  }
  if (!response || typeof response !== 'object' || Array.isArray(response)) {
    throw new TypeError('Video-node API response must be a JSON object');
  }
  const embedUrl = mediaUrl(response.embedUrl, api.href);
  if (!embedUrl) throw new TypeError('Video-node API response has no valid embedUrl');
  return {
    extractor: kind,
    videoNodeUrl: node.href,
    apiUrl: api.href,
    host: kind,
    id: match[2],
    responsePayload: response,
    embedUrl
  };
}
