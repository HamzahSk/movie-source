/**
 * MovieBox extension.
 *
 * Catalog/search/detail/episodes and web playback go through the MovieBox h5
 * API. Playback is resolved as playable `.m3u8/.mpd/.mp4` media straight from
 * the API (no shared extractor handshake needed). All requests go through the
 * native bridge or FreepiRuntime.fetch.
 *
 * Bundle source: `npm run build` produces `extension.js` from this file.
 */
import { MovieBoxWebClient } from './web-client.js';

function nativeFetch(url, init = {}) {
  const runtime = globalThis.FreepiRuntime;
  const bridge = globalThis.MovieSourceHttp;
  if (runtime && typeof runtime.fetch === 'function' && bridge && typeof bridge.request === 'function') {
    return runtime.fetch(url, init);
  }
  if (typeof globalThis.fetch === 'function') return globalThis.fetch(url, init);
  return Promise.reject(new Error('No HTTP transport is available'));
}

const moviebox = new MovieBoxWebClient(nativeFetch, globalThis.localStorage);

globalThis.MovieSources = globalThis.MovieSources || {};
globalThis.MovieSources.moviebox = {
  home: () => moviebox.home(),
  search: (args) => moviebox.search((args && args.query) || '', (args && args.page) || 1, (args && args.perPage) || 24),
  list: (args) => moviebox.list(args || {}),
  detail: (args) => moviebox.detail((args && args.url) || ''),
  episodes: (args) => moviebox.episodes((args && args.url) || ''),
  stream: (args) => moviebox.stream((args && args.url) || '')
};