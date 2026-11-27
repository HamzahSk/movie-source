import { collectMedia } from '../shared.js';
import { parseVideoNodeResponse } from '../shared/video-node.js';

export const id = 'p2p';

export function extractP2p(payload, pageUrl) {
  return collectMedia(payload, pageUrl);
}

export function parseP2pResponse(payload, videoNodeUrl, apiUrl) {
  return parseVideoNodeResponse({ payload, videoNodeUrl, apiUrl, expectedHost: 'p2p' });
}
