import { collectMedia } from '../shared.js';

export const id = 'p2p';

export function extractP2p(payload, pageUrl) {
  return collectMedia(payload, pageUrl);
}
