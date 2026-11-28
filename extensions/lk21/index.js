/**
 * LK21 extension (legacy WordPress movie site).
 *
 * The site renders server-side HTML, so this extension walks the real DOM with
 * the shared browser scraping scripts. All HTTP goes through the native bridge
 * (MovieSourceHttp / FreepiRuntime.fetch); HTML is never shown as UI.
 *
 * Bundle source: `npm run build` produces `extension.js` from this file.
 */
import common from './scripts/common.js?raw';
import home from './scripts/home.js?raw';
import list from './scripts/list.js?raw';
import detail from './scripts/detail.js?raw';

const programs = { home, list, detail };

function nativeFetch(url, init = {}) {
  const bridge = globalThis.MovieSourceHttp;
  const runtimeFetch = globalThis.FreepiRuntime && globalThis.FreepiRuntime.fetch;
  if (bridge && typeof bridge.request === 'function') {
    const payload = {
      url: String(url),
      method: String(init.method || 'GET').toUpperCase(),
      headers: init.headers || {},
      body: init.body == null ? null : String(init.body)
    };
    let result;
    try {
      result = JSON.parse(bridge.request(JSON.stringify(payload)));
    } catch (error) {
      return Promise.reject(new Error('LK21 native request failed: ' + (error && error.message || error)));
    }
    if (result.error) return Promise.reject(new Error(result.error));
    const body = String(result.body || '');
    return Promise.resolve({
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      url: result.url || url,
      text: async () => body
    });
  }
  if (typeof runtimeFetch === 'function') return runtimeFetch(url, init);
  if (typeof globalThis.fetch === 'function') return globalThis.fetch(url, init);
  return Promise.reject(new Error('No HTTP transport is available'));
}

const base = 'https://tv13.lk21official.cc';

async function extract(fetchImpl, kind, path) {
  const url = new URL(path, base).href;
  const response = await fetchImpl(url, { headers: { referer: base + '/' } });
  if (!response.ok) {
    throw Object.assign(new Error(`LK21 returned HTTP ${response.status}`), { code: response.status === 403 ? 'ACCESS_BLOCKED' : 'NETWORK' });
  }
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const location = new URL(response.url || url);
  return new Promise((resolve, reject) => {
    const w = {
      location,
      __freepiRequestUrl: url,
      __freepiRequestId: 'runtime',
      FreepiScrapeBridge: {
        postMessage: (_ignore, raw) => {
          const value = JSON.parse(raw);
          if (value.ok) resolve(value);
          else reject(Object.assign(new Error(value.error.message), { code: value.error.code }));
        }
      }
    };
    new Function('window', 'document', 'location', common + '\n' + programs[kind])(w, doc, location);
  });
}

function createLk21(fetchImpl) {
  return {
    home: () => extract(fetchImpl, 'home', '/'),
    list: (args) => extract(fetchImpl, 'list', (args && args.url) || '/'),
    search: (args) => extract(fetchImpl, 'list', '/search?' + new URLSearchParams({ s: (args && args.query) || '' })),
    stream: async () => {
      throw Object.assign(new Error('LK21 playback must be resolved by the dedicated browser stream pipeline.'), { code: 'ACCESS_BLOCKED' });
    },
    detail: async (args) => {
      let url = (args && args.url) || '/';
      for (let i = 0; i < 4; i++) {
        const result = await extract(fetchImpl, 'detail', url);
        if (!result.data.redirectUrl) return result;
        url = new URL(result.data.redirectUrl, url.startsWith('http') ? url : base).href;
      }
      throw new Error('LK21 detail redirected too many times');
    }
  };
}

const lk21 = createLk21(nativeFetch);
globalThis.MovieSources = globalThis.MovieSources || {};
globalThis.MovieSources.lk21 = lk21;