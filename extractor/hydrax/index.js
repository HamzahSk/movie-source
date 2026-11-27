import { collectMedia } from '../shared.js';

export const id = 'hydrax';

export function extractHydrax(payload, pageUrl) {
  return collectMedia(payload, pageUrl);
}
